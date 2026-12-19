/* vote-switching.mjs – builds data/vote-switching.json: for each poll wave
   that publishes it, how voters in each 2025-vote group say they would vote
   now (the rows of a vote-switching table). The Snapshot panel "Where One
   Nation's new voters came from" and its Info entry are drawn from this file.

   Runs itself: the News24 and DemosAU updaters call it after every new wave
   (non-fatal), and the weekly crosstabs-update workflow
   (.build/crosstabs-updater.sh) runs it too; it finds the waves the file
   doesn't hold yet. Sources (read through
   .build/crosstab-sources.mjs, shared with .build/demographics.mjs):
     YouGov   – the 2025-vote columns of each Pulse wave's crosstab chart.
     DemosAU  – the poll-trends page (capital-brief-poll-trends-2026.html),
                the house's standing release form for every table since
                January 2026: the past-election rows as exact figures
                (.build/demosau-trends.mjs, provenance cache beside the
                extractor's own). The report PDF stays the fallback for a
                wave the page doesn't carry – measured there from the
                "Voting Intention: Past Election Vote" chart by
                .build/demosau-charts.mjs, since the PDF prints small
                segments without a label.
     DemosAU (MRP) – the MRP report's "By 2025 Election Result" (Feb–Mar
                2026) or "Past Federal Vote" chart (May–Jul 2026 on, the
                report's own model beside the previous one), measured the
                same way (measureMrp). Q4 2026's native dashboard supplies
                its pastvote group rows as exact figures instead, read through
                loadMrpInteractive / mrpInteractiveSwitches in demosau-trends,
                with the canonical topline and respondents checked against the row.
                The model reuses the monthly waves' respondents, so gen-data
                keeps it out of the One Nation sources panel, as the headline
                keeps it out of the aggregates; it reaches the CSV export.
   Nothing is saved on a guess: each row must sum to about 100, a YouGov
   table's all-voters column must match the wave's published primaries
   (crosstab-parse.mjs), and a DemosAU chart must measure close to whole
   percentages (FIT_LIMIT, demosau-charts.mjs). A wave that fails, or whose
   source isn't reachable yet, stays pending and is retried every run; only
   KNOWN_SKIP below – each entry checked by hand – marks a wave as having no
   table. A wave still pending STALE_DAYS after its fieldwork closed is
   listed as `stale`, and the weekly run fails on it so a person (or
   agent-repair) looks. Newspoll publishes only Labor's row (retention and
   where its losses went), which cannot place One Nation's gains, so it isn't
   read. Neither house published the table before February 2026.

   Hand-entered waves from a house this script doesn't read (the
   RedBridge/Accent 2026-03-19 "shifts" super-poll wave, measured by hand from the
   report's Figure 9 chart) are carried forward verbatim every run, since
   their pollster isn't in HOUSES.

   Weights: each group's share of the 2025 formal vote (AEC event 31496, the
   TPP flow file cached in .build/aec-flow-src/tpp-2025.txt: first
   preferences, with independents split from other minor parties because
   YouGov splits them).

   Usage: node .build/vote-switching.mjs [--refresh]
     --refresh  re-read every wave, not just the new ones
   Last line: VS_STATUS {"changed":…,"added":[…],"pending":[…],"stale":[…],"skipped":[…]} */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT, youGovSource, youGovCrosstab, demosauReport } from "./crosstab-sources.mjs";
import { switchingOf, sharesProblem, totalProblem } from "./crosstab-parse.mjs";
import { measure as demosauMeasure, measureMrp, FIT_LIMIT } from "./demosau-charts.mjs";
import { loadTrends, pollOf as trendsPollOf, trendSwitches, loadMrpInteractive, mrpInteractiveSwitches, TRENDS_URL } from "./demosau-trends.mjs";

const OUT = path.join(ROOT, "data", "vote-switching.json");
const FIRST_TABLE = "2026-02-01";
const HOUSES = ["YouGov", "DemosAU", "DemosAU (MRP)"];

/* The poll-trends page's parsed data, once per run (re-fetched, and the
   committed copy rewritten, while the network will allow it; never blocks
   the build) */
let _trendsData = null;
async function trendsData() {
  if (_trendsData) return _trendsData;
  let data = null;
  try { data = await loadTrends({ net: true }); }
  catch { try { data = await loadTrends(); } catch {} }
  if (data) console.log(`DemosAU: poll-trends page read (${data.polls.length} waves)`);
  return (_trendsData = { data });
}
async function trendsWaveFor(p) {
  const t = await trendsData();
  if (!t.data) return null;
  const w = trendsPollOf(t.data, p.date);
  return w ? { data: t.data, poll: w } : null;
}
const STALE_DAYS = 16;                 // a week to publish, then a weekly retry, then someone looks

const WEIGHTS_2025 = { alp: 34.56, lnp: 31.82, grn: 12.20, onp: 6.40, ind: 7.27, oth: 7.74,
  source: "AEC 2025 federal election, first preferences (event 31496; independents split from other minor parties)" };

/* Waves checked by hand and found to carry no table: recorded as skipped,
   never fetched. Nothing else is ever skipped. */
const KNOWN_SKIP = {
  "YouGov|2026-03-19": "an Australia Institute poll – no 2025-vote crosstab published",
  "YouGov|2026-06-16": "the wave's article carries no 2025-vote table",
  "DemosAU|2026-11-22": "the four-page November report is methodology and questionnaire only; no Past Election Vote chart, and the trends page has no wave",
};

// ---- assemble -----------------------------------------------------------------
const refresh = process.argv.includes("--refresh");
const polls = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "polls.json"), "utf8")).polls;
const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : { waves: [], skipped: [] };
const key = (w) => w.pollster + "|" + w.date;
const have = new Map((prev.waves || []).map((w) => [key(w), w]));
const candidates = polls.filter((p) => HOUSES.includes(p.pollster) && p.date >= FIRST_TABLE);
const waves = [], skipped = [], added = [], pending = [];
const push = (w) => { waves.push(w); if (!have.has(key(w))) added.push(key(w)); };
// not readable this run: retried next run, and a wave already on file stays
const pend = (k, why) => { pending.push(`${k}: ${why}`); if (have.has(k)) waves.push(have.get(k)); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vote-switching-"));
try {
  for (const p of candidates) {
    const k = key({ pollster: p.pollster, date: p.date });
    if (KNOWN_SKIP[k]) { skipped.push({ pollster: p.pollster, date: p.date, reason: KNOWN_SKIP[k] }); continue; }
    if (!refresh && have.has(k)) { waves.push(have.get(k)); continue; }
    const base = { pollster: p.pollster, date: p.date, dateStart: p.dateStart ?? null, sample: p.sample ?? null,
                   article: p.url ?? null, onp: p.onp ?? null };
    try {
      if (p.pollster === "YouGov") {
        const src = youGovSource(p.date);
        if (src.pending) { pend(k, src.pending); continue; }
        const t = await youGovCrosstab(src.ids);
        if (!t) { pend(k, "no 2025-vote crosstab among the wave's charts (none published? add it to KNOWN_SKIP once checked)"); continue; }
        const s = switchingOf(t);
        const bad = (Object.keys(s.rows).length ? sharesProblem(s.rows) : "no 2025-vote columns") || totalProblem(s.total, p);
        if (bad) { pend(k, `the crosstab didn't read cleanly – ${bad}`); continue; }
        push({ ...base, source: t.source, read: "published table", rows: s.rows, total: s.total });
        console.log(`${k}: ${Object.keys(s.rows).join(",")} (ON total ${s.total.onp}, poll ${p.onp})`);
      } else {
        // an MRP filed from Capital Brief has no report until DemosAU posts it
        if (p.fieldworkPending) { pend(k, "the report isn't out yet (fieldwork TBC)"); continue; }
        /* DemosAU's poll-trends page is its standing release form for the
           past-election rows (the same table the report PDF's chart gave,
           exact figures). Read it first; the report lane stays as the
           fallback for a wave the page doesn't carry. Only the plain
           pollster – the MRP models have no trends lane (their reports
           remain the source). */
        if (p.pollster === "DemosAU") {
          const td = await trendsWaveFor(p);
          if (td) {
            const { rows, unknown } = trendSwitches(td.data, td.poll.poll);
            const bad = Object.keys(rows).length ? sharesProblem(rows) : `no past-vote rows for wave ${td.poll.poll}`;
            if (!bad) {
              if (unknown.length) console.log(`${k}: trends page gaps (${unknown.slice(0, 3).join("; ")})`);
              push({ ...base, source: TRENDS_URL, read: "published table", rows });
              console.log(`${k}: ${Object.keys(rows).join(",")} (the trends page)`);
              continue;
            }
            console.log(`${k}: the trends page's rows didn't read cleanly – ${bad}; falling back to the report PDF`);
          }
        }
        if (p.pollster === "DemosAU (MRP)") {
          const interactive = p.interactiveUrl || (p.releaseUrl && /\.html(?:$|\?)/i.test(p.releaseUrl) ? p.releaseUrl : null);
          if (interactive) {
            const read = await loadMrpInteractive(interactive, { net: true });
            const { rows, total } = mrpInteractiveSwitches(read.data, read.wave);
            const bad = sharesProblem(rows) || totalProblem(total, p) ||
              (p.sample != null && read.survey.respondents !== p.sample ? `dashboard n=${read.survey.respondents} against canonical ${p.sample}` : null);
            if (bad) { pend(k, `the MRP dashboard's recalled-vote table didn't read cleanly – ${bad}`); continue; }
            push({ ...base, source: interactive, read: "published table", rows, total });
            console.log(`${k}: ${Object.keys(rows).join(",")} (the MRP dashboard)`);
            continue;
          }
        }
        const rep = await demosauReport(p, tmp);
        if (!rep) { pend(k, "the report PDF isn't reachable yet (not on record, the site's captcha, or not up)"); continue; }
        const t = p.pollster === "DemosAU (MRP)" ? measureMrp(rep.file) : demosauMeasure(rep.file);
        const bad = t.error ? `${t.error} (no chart? add it to KNOWN_SKIP once checked)`
          : t.maxOffInteger > FIT_LIMIT ? `the chart read ${t.maxOffInteger} off whole percentages – a layout the measurer doesn't know?`
          : sharesProblem(t.rows);
        if (bad) { pend(k, bad); continue; }
        push({ ...base, source: rep.url, page: t.page, read: "measured from the chart", rows: t.rows, fit: t.maxOffInteger });
        console.log(`${k}: ${Object.keys(t.rows).join(",")} (page ${t.page}, max off-integer ${t.maxOffInteger})`);
      }
    } catch (e) {
      // a fetch that failed this run is retried next run, never recorded as skipped
      pend(k, String(e.message || e).slice(0, 160));
    }
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
// hand-entered waves (a pollster this script doesn't read) are kept as-is
for (const w of prev.waves || []) if (!HOUSES.includes(w.pollster)) waves.push(w);
waves.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.pollster.localeCompare(b.pollster)));
skipped.sort((a, b) => (a.date < b.date ? -1 : 1));

// stale: a wave of a house read here, older than STALE_DAYS, still not on file
const daysAgo = (d) => (Date.now() - Date.parse(d + "T00:00:00Z")) / 864e5;
const onFile = new Set(waves.map(key)), skippedKeys = new Set(skipped.map(key));
const stale = candidates.filter((p) => daysAgo(p.date) > STALE_DAYS && !onFile.has(key(p)) && !skippedKeys.has(key(p))).map(key);

const doc = {
  _about: "How voters in each 2025-vote group say they would vote now, per poll wave (rows[2025 group][current vote], % of that group). Built by .build/vote-switching.mjs – see its header for sources and method. Keys: alp, lnp, grn, onp, ind (independents), oth (other parties; DemosAU's and RedBridge's oth includes independents), dnr (didn't remember / didn't vote – DemosAU and RedBridge only), und (undecided / won't vote – RedBridge's chart prints it as a current-vote cell; other houses don't). `skipped` lists waves checked by hand and found to carry no usable table.",
  weights2025: WEIGHTS_2025,
  waves,
  skipped,
};
const next = JSON.stringify(doc, null, 1) + "\n";
const changed = !fs.existsSync(OUT) || fs.readFileSync(OUT, "utf8") !== next;
if (changed) { fs.writeFileSync(OUT + ".tmp", next); fs.renameSync(OUT + ".tmp", OUT); }
for (const m of pending) console.log("pending", m);
console.log("VS_STATUS " + JSON.stringify({ changed, added, pending: pending.map((m) => m.split(":")[0]), stale, skipped: skipped.map(key) }));
