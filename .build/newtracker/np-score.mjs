/* ====================================================================
   NEXT EXPECTED POLLS – the calibration log

   The projection (assets/np-project.js) makes a falsifiable claim every day:
   this house's next wave lands on that date ± that window. This script is
   the scoreboard for those claims. It has no opinions of its own about
   cadence; it watches the SHIPPED projection the same way the sim does -
   eval'd against the built data asset - and writes two artifacts:

     data/np-calibration.jsonl - one line per DISTINCT live prediction
     data/np-report.md         - the resolved ledger, regenerated

   What counts as a prediction: each house's FIRST projected row (ahead ===
   0) - the slot the panel and ticker are actually showing. Later rows of a
   house's walk are the same bet extended, not new ones. A prediction's
   identity is the tuple (pollster, anchorField, release, winHalf, rolled) -
   crucially, a new wave triggers a new live bet even when the following
   window has exactly the old shape. The anchor uses fieldwork end because
   News24's canonical byline can be restamped; an eveningBefore bet also
   records the availability basis it will be graded on. Everything time-
   relative (inDays, overdue, missed) ticks with the clock and must NOT
   trigger a log line, so append-if-changed never compares the row. A new
   line means a wave landed and re-projected the anchor, a skip rolled the
   slot, or the cadence estimate was re-measured.

   How a tuple resolves, oldest to newest per house:

     skip   - the slot it named was confirmed ABSENT at the publisher
              (pollsterRules.skippedSlots for a dated slot day, or
              skippedMonths for a calendar-month slot). Not a failure of the
              claim and not a success of it: it is excluded from the hit
              rate's numerator AND denominator, by agreement.
     hit    - the house's next recorded wave (the first wave after the
              tuple's anchor) was PUBLISHED inside [release-winHalf,
              release+winHalf], the window the ± claims.
     miss   - that wave was published outside the window. The report note
              says early or late and by how much.
     void   - the tuple was superseded without publisher evidence: no wave
              landed and no skip covers the slot (a data correction, a
              cadence re-measurement, a house dropping out of the cadence
              table, or the resolution wave carrying no recorded published
              date). Excluded like a skip, but listed with its reason -
              silent exclusions are how a scoreboard lies.
     pending- the house's latest tuple: the live open bet.

   Rolled tuples (the slot a confirmed skip moved the bet onto) are real
   predictions and resolve on the same rules, but they are tallied in their
   own bucket: they start life inside special circumstances, and mixing
   them with primary slots would grade two different tests as one.

   The report carries hit-rate BESIDE the median midpoint error per house
   (days from the window's centre to the wave's publication). Rate alone
   rewards wider windows - a ±0-day house and a ±9-day house are not
   sitting the same test - so midpoint error is the number that's
   comparable across houses, and the one worth tuning cadence constants
   against. The log stores claims only; both measures derive at report
   time, so a scoring change is retroactive across the whole record.

   Missed bets. A tuple is only seen if the scorer runs while its slot is
   open, and runs do get missed (12 of 14 cancelled in Sep 2026, before
   np-score left the main-writers queue): Roy Morgan's 14 Sep slot never
   entered the ledger. So when a house's new live tuple is anchored more
   than one release past its previous tuple, each release in between gets
   its bet RECONSTRUCTED - np-replay.mjs rebuilds the data as it stood the
   morning after that release and runs the shipped projection on it - and
   logged with `reconstructed: true`, timestamped that morning. Today's
   code, not the code that was live then, so the ledger marks them.

   Usage:   node .build/newtracker/np-score.mjs            append new tuples
            node .build/newtracker/np-score.mjs --backfill reconstruct every gap already in the log
            node .build/newtracker/np-score.mjs --report   rewrite the report
   Both are idempotent and exit 0 on the happy path (1 = internal error).
   Scheduled daily by .github/workflows/np-score.yml. Env seams for testing:
   NP_SCORE_JSONL / NP_SCORE_REPORT / NP_SCORE_POLLS override the three
   artifact/source paths.
   ==================================================================== */

import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cleanup, replayAsOf, scoredPublicationDay } from "./np-replay.mjs";

/* fileURLToPath, not URL.pathname: the working copy's path may carry spaces,
   and pathname leaves them percent-encoded */
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const JSONL = process.env.NP_SCORE_JSONL || ROOT + "data/np-calibration.jsonl";
const REPORT = process.env.NP_SCORE_REPORT || ROOT + "data/np-report.md";
const POLLS = process.env.NP_SCORE_POLLS || ROOT + "data/polls.json";
const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

/* The projection exactly as the page runs it: the built data asset, then the
   shipped np-project.js, eval'd - the same harness as sim-next-polls.mjs. */
const assetSrc = readFileSync(new URL("./assets/9f09dca2-bd46-49a8-8ae1-51847608cf92.js", import.meta.url), "utf8");
global.window = {};
eval(assetSrc);
const D = window.AUSPOL;
window.AP = { D };
eval(readFileSync(new URL("../shared/np-project.js", import.meta.url), "utf8"));

const sydNow = () => {
  try {
    const p = {};
    for (const x of new Intl.DateTimeFormat("en-AU", {
      timeZone: "Australia/Sydney", year: "numeric", month: "2-digit",
      day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date())) p[x.type] = x.value;
    return `${p.year}-${p.month}-${p.day} ${String(+p.hour % 24).padStart(2, "0")}:${p.minute}`;
  } catch (e) {
    return new Date().toISOString().replace("T", " ").slice(0, 16);
  }
};

/* one tuple per house from a projection's rows: its FIRST projected slot */
function tuplesOf(rows, ts, syd) {
  const out = {};
  for (const r of rows) {
    if (r.ahead !== 0 || out[r.pollster]) continue;
    /* anchored on a provisional wave's estimated publication: not a bet
       worth logging - the house's real row replaces it within a day, and
       the tuple it then yields is the one the ledger can resolve */
    if (r.lastProvisional) continue;
    /* loose rows key their own window differently (release is the window's
       midpoint), but [release-winHalf, release+winHalf] recovers open/close
       for every form - dated, loose, calMonth - so one shape serves all. */
    out[r.pollster] = {
      ts,
      syd,
      pollster: r.pollster,
      kind: r.calMonth ? "calMonth" : r.summer ? "summer" : r.loose ? "loose" : "dated",
      anchor: r.last,
      // fieldwork end is immutable when News24 rewrites its byline overnight
      anchorField: r.recent?.[r.recent.length - 1]?.field || r.last,
      ...(r.eveningBeforeMins != null ? { availability: "eveningBefore" } : {}),
      release: iso(r.release),
      open: iso(r.release - (r.winHalf || 0) * DAY),
      close: iso(r.release + (r.winHalf || 0) * DAY),
      winHalf: r.winHalf || 0,
      rolled: !!r.rolled,
      ahead: 0,
    };
  }
  return out;
}

const liveTuples = () => tuplesOf(window.AP.nextPolls().rows, new Date().toISOString(), sydNow());

function wavesOf(polls, house) {
  return (polls.polls || []).filter((p) => p.pollster === house)
    .map((p) => ({ date: p.date, published: p.published || null, pub: (p.published || "").slice(0, 10) || null }))
    // polls.json follows fieldwork, not necessarily publication: an extra
    // commissioned wave can precede the regular release it was filed after.
    .sort((a, b) => (a.pub || a.date).localeCompare(b.pub || b.date));
}

const pubKey = (w) => w.pub || w.date;
const anchorIndex = (waves, anchor) =>
  waves.findLastIndex((w) => w.date === anchor || pubKey(w) === anchor);

/* Old entries carried only the publication-basis anchor. Map it back to the
   wave's fieldwork end so a byline restamp cannot resemble a new wave. */
function stableAnchor(e, polls, house) {
  if (e.anchorField) return e.anchorField;
  const waves = wavesOf(polls, house);
  return waves[anchorIndex(waves, e.anchor)]?.date || e.anchor;
}

/* the bets for every release strictly between two logged anchors, replayed
   as of the morning after each (06:00 Sydney ~ 20:00Z the day before is
   close enough for ordering; the stamp says which morning) */
function reconstructGap(srcText, polls, house, fromAnchor, toAnchor) {
  const waves = wavesOf(polls, house);
  const a = anchorIndex(waves, fromAnchor), b = anchorIndex(waves, toAnchor);
  if (a < 0 || b <= a + 1) return [];
  const out = [];
  for (const wave of waves.slice(a + 1, b)) {
    const key = pubKey(wave);
    const morning = new Date(Date.parse(key) + DAY);
    const stamp = iso(morning.getTime());
    let rows;
    try { ({ rows } = replayAsOf(srcText, key)); } catch (e) { continue; }
    const t = tuplesOf(rows, `${stamp}T06:00:00+10:00`, `${stamp} 06:00`)[house];
    // only a bet anchored on THIS release is the one that went unlogged
    if (t && (t.anchorField === wave.date || t.anchor === key))
      out.push({ ...t, ts: new Date(t.ts).toISOString(), reconstructed: true });
  }
  return out;
}

function readLog() {
  if (!existsSync(JSONL)) return [];
  return readFileSync(JSONL, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

/* each house's newest tuple by timestamp - not by file order, since
   reconstructed tuples are appended after the live ones they precede */
function latestByHouse(log) {
  const last = {};
  for (const rec of log) if (!last[rec.pollster] || rec.ts > last[rec.pollster].ts) last[rec.pollster] = rec;
  return last;
}

function cmdLog() {
  const last = latestByHouse(readLog());
  const live = liveTuples();
  const srcText = readFileSync(POLLS, "utf8");
  const polls = JSON.parse(srcText);
  let appended = 0, rebuilt = 0;
  const names = [];
  for (const [pollster, t] of Object.entries(live)) {
    const prev = last[pollster];
    const prevAnchor = prev && stableAnchor(prev, polls, pollster);
    const changed = !prev || prevAnchor !== t.anchorField || prev.release !== t.release ||
      prev.winHalf !== t.winHalf || prev.rolled !== t.rolled;
    if (!changed) continue;
    if (prev) for (const g of reconstructGap(srcText, polls, pollster, prevAnchor, t.anchorField)) {
      appendFileSync(JSONL, JSON.stringify(g) + "\n");
      rebuilt++;
    }
    appendFileSync(JSONL, JSON.stringify(t) + "\n");
    appended++;
    names.push(pollster);
  }
  cleanup();
  if (rebuilt) console.log(`np-score: reconstructed ${rebuilt} missed bet(s) by replay`);
  console.log(appended
    ? `np-score: appended ${appended} tuple(s) [${names.join(", ")}] to ${JSONL}`
    : `np-score: no tuple changes across ${Object.keys(live).length} houses`);
}

/* One-off repair: reconstruct every gap already in the log - consecutive
   tuples of a house whose anchors skip a release. Idempotent: a bet that is
   already logged (same house and anchor) is never added twice. */
function cmdBackfill() {
  const log = readLog();
  const srcText = readFileSync(POLLS, "utf8");
  const polls = JSON.parse(srcText);
  const anchorOf = (e) => stableAnchor(e, polls, e.pollster);
  const have = new Set(log.map((e) => `${e.pollster}|${anchorOf(e)}`));
  const byHouse = {};
  for (const e of log) (byHouse[e.pollster] ||= []).push(e);
  let rebuilt = 0;
  for (const [house, list] of Object.entries(byHouse)) {
    list.sort((a, b) => (a.ts < b.ts ? -1 : 1));
    for (let i = 0; i + 1 < list.length; i++) {
      for (const g of reconstructGap(srcText, polls, house, anchorOf(list[i]), anchorOf(list[i + 1]))) {
        if (have.has(`${house}|${g.anchorField || g.anchor}`)) continue;
        appendFileSync(JSONL, JSON.stringify(g) + "\n");
        have.add(`${house}|${g.anchorField || g.anchor}`);
        rebuilt++;
      }
    }
  }
  cleanup();
  console.log(`np-score: backfill reconstructed ${rebuilt} missed bet(s)`);
}

/* --- resolution -------------------------------------------------------- */

function cmdReport() {
  const polls = JSON.parse(readFileSync(POLLS, "utf8"));
  const rules = polls.pollsterRules || {};
  const cadenceNames = new Set((D.pollCadence || []).map((c) => c.pollster));

  const entries = readLog();
  const byHouse = {};
  for (const e of entries) (byHouse[e.pollster] ||= []).push(e);
  for (const list of Object.values(byHouse)) list.sort((a, b) => (a.ts < b.ts ? -1 : 1));

  const fmt = (isoDate) => {
    const d = new Date(isoDate + "T00:00:00Z");
    return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()]} ${d.getUTCDate()} ` +
      `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`;
  };
  const availabilityOf = (e, house) => {
    if (e.availability) return e.availability;
    // Legacy eve tuples predate the availability field. Dated ones sit a
    // weekday before the canonical habit; YouGov summer rows all postdate
    // the eveningBefore declaration.
    const c = (D.pollCadence || []).find((row) => row.pollster === house);
    if (!c?.eveningBeforeMins) return "published";
    if (e.kind === "summer") return "eveningBefore";
    return c.releaseDow != null && new Date(e.release).getUTCDay() !== c.releaseDow
      ? "eveningBefore" : "published";
  };

  const resolved = [];
  for (const [house, list] of Object.entries(byHouse)) {
    const waves = wavesOf(polls, house);
    const skips = rules[house]?.skippedSlots || [];
    const skipMonths = rules[house]?.skippedMonths || [];
    list.forEach((e, i) => {
      const next = list[i + 1];
      const r = { ...e, house };
      /* a slot the agent confirmed absent never was a contestable miss */
      const slotYm = e.release.slice(0, 7);
      if (skips.includes(e.release) || skipMonths.includes(slotYm)) {
        resolved.push({ ...r, verdict: "skip", note: `confirmed absent at the publisher${e.kind === "calMonth" ? ` (${slotYm})` : ""}` });
        return;
      }
      /* Anchor on the immutable wave row, matching either its fieldwork end
         or its publication-basis key so legacy entries survive restamps. */
      const thisAnchor = stableAnchor(e, polls, house);
      const anchorIdx = anchorIndex(waves, e.anchorField || e.anchor);
      const wave = anchorIdx >= 0 ? waves[anchorIdx + 1] : null;
      /* A re-measure on the SAME anchor supersedes the old estimate; it is
         not another prediction resolved by the same arriving wave. */
      if (next && stableAnchor(next, polls, house) === thisAnchor) {
        resolved.push({ ...r, verdict: "void", note: "superseded with no wave and no skip - estimate re-measured?" });
        return;
      }
      if (!wave) {
        if (!next) {
          resolved.push(cadenceNames.has(house)
            ? { ...r, verdict: "pending", note: `open; window closes ${fmt(r.close)}` }
            : { ...r, verdict: "void", note: "house left the cadence table (stopped?)" });
        } else {
          resolved.push({
            ...r, verdict: "void",
            note: anchorIdx < 0
              ? `anchor ${e.anchor} matches no recorded wave - data corrected?`
              : "superseded with no wave and no skip - estimate re-measured?",
          });
        }
        return;
      }
      if (!wave.pub) {
        resolved.push({ ...r, verdict: "void", note: `resolving wave (fieldwork end ${fmt(wave.date)}) has no recorded publication date` });
        return;
      }
      // The arriving wave resolves this bet even when it is still the latest
      // tuple: a same-shaped next forecast used to leave it pending forever.
      const published = scoredPublicationDay(wave, rules[house]?.release || {}, availabilityOf(e, house));
      const inWin = published >= e.open && published <= e.close;
      const off = Math.round((Date.parse(published) - Date.parse(e.release)) / DAY);
      resolved.push({
        ...r, verdict: inWin ? "hit" : "miss", wave: { ...wave, pub: published }, off,
        note: inWin ? `published ${fmt(published)}` : `published ${fmt(published)} (${off > 0 ? `${off}d late` : `${-off}d early`})`,
      });
    });
  }

  /* --- tallies ---------------------------------------------------------- */
  const tally = (rows) => {
    const h = rows.filter((r) => r.verdict === "hit").length;
    const m = rows.filter((r) => r.verdict === "miss").length;
    return { h, m, rate: h + m ? Math.round((100 * h) / (h + m)) : null };
  };
  /* Hit-rate alone can't be compared ACROSS houses: an exact-day house
     (winHalf 0) and a ±9-day house are sitting different tests, and tuning
     the CAD_* constants to raise hit-rate would only reward wider windows.
     The comparable number is the midpoint error - how far the window's
     CENTRE was from the wave's publication, whatever the window's width. */
  const medErr = (rows) => {
    const errs = rows.filter((r) => (r.verdict === "hit" || r.verdict === "miss") && r.off != null)
      .map((r) => Math.abs(r.off)).sort((a, b) => a - b);
    if (!errs.length) return null;
    const mid = errs.length >> 1;
    return errs.length % 2 ? errs[mid] : (errs[mid - 1] + errs[mid]) / 2;
  };
  const fmtErr = (v) => (v == null ? "–" : `${v % 1 ? v.toFixed(1) : v}d`);
  const primary = resolved.filter((r) => !r.rolled);
  const rolled = resolved.filter((r) => r.rolled);
  const houses = [...new Set(resolved.map((r) => r.house))];
  const counts = (v) => resolved.filter((r) => r.verdict === v).length;

  const rateCell = (rows) => {
    const { h, m, rate } = tally(rows);
    return rate == null ? "–" : `${h}/${h + m} (${rate}%)`;
  };
  const line = [];
  line.push("# Next expected polls - calibration");
  line.push("");
  line.push("Regenerated by `.build/newtracker/np-score.mjs --report` from `data/np-calibration.jsonl` - do not edit by hand.");
  line.push("");
  line.push("Each house's first projected slot is logged when its identity changes (release, window, rolled). " +
    "A **hit** published inside the window, a **miss** outside it; a publisher-confirmed absence (**skip**) and a " +
    "data-side supersede (**void**) count neither for nor against. Rolled slots (moved by a confirmed skip) tally separately. " +
    "The newest unresolved entry per house is the live **pending** bet. " +
    "A bet the daily run missed is **reconstructed** by replaying the data as it stood the morning after the release before it " +
    "(today's code, not the code live then) and marked so in the ledger. " +
    "Hit-rate is not comparable across houses on its own - an exact-day house and a ±9-day house face different tests - " +
    "so the table also carries each house's **median midpoint error**: days from the window's centre to the wave's " +
    "publication, the like-for-like accuracy number (lower is better).");
  line.push("");
  line.push(`Last run: ${new Date().toISOString().slice(0, 16).replace("T", " ")}Z (${sydNow()} Sydney)`);
  line.push("");
  line.push("## Hit rate");
  line.push("");
  line.push("| house | primary slots | primary midpoint err | rolled slots | skip | void |");
  line.push("|---|---|---|---|---|---|");
  for (const h of houses) {
    const rows = resolved.filter((r) => r.house === h);
    line.push(`| ${h} | ${rateCell(rows.filter((r) => !r.rolled))} | ${fmtErr(medErr(rows.filter((r) => !r.rolled)))} | ${rateCell(rows.filter((r) => r.rolled))} | ${rows.filter((r) => r.verdict === "skip").length || "–"} | ${rows.filter((r) => r.verdict === "void").length || "–"} |`);
  }
  const P = tally(primary), R = tally(rolled), PE = medErr(primary);
  line.push("");
  line.push(`**Overall: ${P.h + P.m ? `${P.h}/${P.h + P.m} (${P.rate}%)` : "no resolved predictions yet"} primary` +
    `${PE != null ? ` · median midpoint error ${fmtErr(PE)}` : ""}` +
    `${R.h + R.m ? ` · ${R.h}/${R.h + R.m} rolled` : ""}` +
    `${counts("skip") ? ` · ${counts("skip")} skip` : ""}${counts("void") ? ` · ${counts("void")} void` : ""}` +
    ` · ${counts("pending")} pending**` +
    `${resolved.some((r) => r.reconstructed) ? ` (${resolved.filter((r) => r.reconstructed).length} reconstructed)` : ""}`);
  line.push("");
  line.push("## Ledger");
  line.push("");
  line.push("| logged (Sydney) | house | slot | window | rolled | verdict |");
  line.push("|---|---|---|---|---|---|");
  for (const r of resolved) {
    line.push(`| ${r.syd}${r.reconstructed ? " (reconstructed)" : ""} | ${r.house} | ${r.kind === "calMonth" ? r.release.slice(0, 7) + " (month)" : fmt(r.release)} | ${fmt(r.open)} - ${fmt(r.close)} | ${r.rolled ? "yes" : ""} | ${r.verdict}${r.note ? ` - ${r.note}` : ""} |`);
  }
  line.push("");
  writeFileSync(REPORT, line.join("\n"));
  console.log(`np-score: wrote ${REPORT} (${resolved.length} tuples; ${P.h}/${P.h + P.m} primary, ${counts("pending")} pending)`);
}

try {
  if (process.argv[2] === "--report") cmdReport();
  else if (process.argv[2] === "--backfill") cmdBackfill();
  else cmdLog();
} catch (e) {
  console.error("np-score: " + (e && e.message ? e.message : e));
  process.exit(1);
}
