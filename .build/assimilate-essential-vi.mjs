// Add Essential's voting-intention waves (CSV primary "Primary Vote+" and
// 2pp "2PP+") to the Essential rows in data/polls.json, its leader-approval
// Trend series (Q-codes, currently Q37 Albanese / Q56 Taylor) to the
// "approval" array, and its "National mood (Trend)" series to the
// "direction" array. Runs in the wrapper after the CSV changes, so only
// genuinely new waves are candidates:
//   - a wave becomes a tracker row dated csvDate - 1 day: the CSV dates the
//     wave by publication day, curated rows by fieldwork end (a 1-5 day
//     gap in recent waves; -1 is the dominant recent offset);
//   - waves at/before the earliest existing Essential poll row are ignored
//     (no backfill of pre-curation history);
//   - a wave is skipped when an existing row sits within +/-2 days of the
//     computed date, OR when a row within +/-10 days carries identical
//     figures (the publication->fieldwork gap can exceed the date
//     tolerance — csv 2026-01-28 is the row curated at 2026-01-23 — while
//     two real distinct waves rarely share all figures). Together those
//     rules mean re-runs are no-ops and curated rows are never duplicated.
// Poll row shape matches the curated rows: ind = Independent or Other
// Party as printed, undecidedIn = the printed Undecided share (Essential
// keeps its undecided in the base, so the six add to 100; the build rescales
// the parties to 100 for pooling - gen-data's poolPrim), oth null,
// tpp as published undecided-inclusive (pollsterRules.Essential
// .tppIncludesUndecided reads the shortfall as undecided-after-
// preferences). The CSV carries no sample/url/fieldwork window, but the
// curated Essential convention is recoverable: published = the synthesised
// Guardian embargo stamp (csvDate + 1 day, 01:00 Sydney — a PROVISIONAL
// guess that the Guardian retro-correct below replaces with the article's
// own datePublished once a Guardian url is on the row) and dateStart =
// date - 5 days (the curated fieldwork window), so both are set on
// inserted rows.
// The wave's own release page is resolved from .build/essential-src/
// report-index.json (written by the extractor) and lands in releaseUrl —
// the WP record date can lag the wave date by a day (UTC post timestamps
// vs Sydney wave labels), so the lookup allows +/-1 day. Essential
// publishes the report page AFTER the charts update in place, so a new
// wave often has no indexed page yet; the retro-fill below completes the
// row on a later run. The Guardian write-up URL is DISCOVERED off the
// Guardian's essential-poll hub (below) when exactly one essential-poll
// article surrounds the wave day; a NOTE still asks for a hand-set url
// when it can't be.
// Rows are flagged `assimilated: true`, which records where they came from
// and exempts them from the validator's sample-size rule.
//
// Retro-fill: existing assimilated rows are incomplete by construction
// (2PP lands after primaries; releaseUrl after the report page goes up;
// published/dateStart were originally omitted). Before inserting anything
// new, every Essential assimilated row is completed from the CSV and
// report index: tpp_alp/tpp_lnp from the 2PP+ wave, published, dateStart,
// releaseUrl. Rows are rebuilt in canonical curated key order. This is the
// pass that keeps the pipeline self-repairing for late-arriving data.
//
// Approval/direction: only the datasets named in LEADER_APPROVAL are
// mapped. Leadership changes spin up a new dataset id, so every OTHER
// approval_of_* dataset with a Trend/Overall series logs a WARNING each
// run — extend LEADER_APPROVAL when one of them is a new leader series.
// Dry-run by default; --apply writes data/polls.json and a provenance file,
// both only when something changed (a no-op --apply writes nothing, so the
// updater can run it on index drift without dirtying the working tree).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { writeAtomic } from "./atomic-write.mjs";
import { guardianMetadataOf } from "./essential-guardian-parse.mjs";

const APPLY = process.argv.includes("--apply");
const DAY = 86400000;

// full CSV parser (question text can contain commas)
const parseCsv = (text) => {
  const rows = [];
  let row = [], cell = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') inQ = false;
      else cell += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
};

const csv = parseCsv(readFileSync("data/essential-report.csv", "utf8").trim());
const [header, ...lines] = csv;
const col = Object.fromEntries(header.map((h, i) => [h, i]));
const rows = lines.map((l) => ({
  dataset: l[col.dataset],
  question_id: l[col.question_id],
  question: l[col.question],
  visual: l[col.visual],
  answer: l[col.answer],
  date: l[col.date],
  value: l[col.value_pct] === "" ? null : Number(l[col.value_pct]),
}));

const wavesFor = (dataset, question, visual = "Overall") => {
  const byDate = new Map();
  for (const r of rows) {
    if (r.dataset !== dataset || r.question !== question || r.visual !== visual) continue;
    if (!byDate.has(r.date)) byDate.set(r.date, {});
    byDate.get(r.date)[r.answer] = r.value;
  }
  return byDate;
};

// like wavesFor but indifferent to the question label (Essential retitles
// the leader-approval chart when leadership changes, e.g. "Approval of
// Sussan Ley / Angus Taylor")
const datasetWaves = (dataset, visual) => {
  const byDate = new Map();
  for (const r of rows) {
    if (r.dataset !== dataset || r.visual !== visual) continue;
    if (!byDate.has(r.date)) byDate.set(r.date, {});
    byDate.get(r.date)[r.answer] = r.value;
  }
  return byDate;
};

const vi = wavesFor("primary", "Primary Vote+");
const tpp = wavesFor("2pp", "2PP+");
const tppDates = [...tpp.keys()].sort();

// Leader-approval Trend datasets -> which leadership slot they feed.
// Deliberately explicit: a leadership change creates a new dataset id and
// the WARNING below must fire so a human extends this map.
const LEADER_APPROVAL = {
  approval_of_anthony_albanese: { who: "alb", surname: "Albanese" },
  approval_of_angus_taylor: { who: "opp", surname: "Taylor" },
};
const OPP_SURNAME = Object.values(LEADER_APPROVAL).find((m) => m.who === "opp").surname;
const appWaves = {};
for (const [ds, m] of Object.entries(LEADER_APPROVAL)) appWaves[m.who] = datasetWaves(ds, "Trend");
const mood = wavesFor("national_mood", "National mood (Trend)", "Trend");

// Loud self-repair trigger, flooding-free: only standing Q-code approval
// questions are warned on (one-off E-code/policy questions are out of
// scope), and standing non-PM/LO leader series are listed in
// KNOWN_OTHER_APPROVALS. Anything else new (e.g. a replacement opposition
// leader's fresh dataset id) fires one WARNING line per run.
const KNOWN_OTHER_APPROVALS = new Set([
  "approval_of_pauline_hanson",
  "approval_of_adam_bandt",
  "approval_of_barnaby_joyce",
  "approval_of_peter_dutton",
  "approval_of_scott_morrison",
  "approval_of_jim_chalmers",
  "approval_of_chris_minns",
  "approval_of_dominic_perrottet",
  "approval_of_jacinta_allan",
  "approval_of_brad_battin",
  "approval_of_king_charles",
]);
const knownApprovalDs = new Set(Object.keys(LEADER_APPROVAL));
const unknownApproval = [];
for (const r of rows) {
  if (!r.dataset.startsWith("approval_of_") || knownApprovalDs.has(r.dataset)) continue;
  if (KNOWN_OTHER_APPROVALS.has(r.dataset)) continue;
  if (!/^Q\d+$/.test(r.question_id ?? "")) continue;
  if (r.visual !== "Trend" && r.visual !== "Overall") continue;
  if (unknownApproval.some((u) => u.dataset === r.dataset)) continue;
  unknownApproval.push({ dataset: r.dataset, question: r.question });
}

const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const near = (dates, targetIso) => {
  const t = Date.parse(targetIso);
  const hit = dates.find((d) => d === targetIso)
    || dates.filter((d) => Math.abs(Date.parse(d) - t) / DAY <= 2)
      .sort((a, b) => Math.abs(Date.parse(a) - t) - Math.abs(Date.parse(b) - t))[0];
  return hit || null;
};

const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const existing = D.polls.filter((p) => p.pollster === "Essential");
const horizon = existing.reduce((m, p) => (p.date < m ? p.date : m), "9999");
// Warnings that must reach the wrapper (status-warn.mjs): they fail the run
// after anything landable is committed and pushed, so a logged WARNING like
// an unmapped leader series can no longer sit unread in the log for weeks.
const statusWarnings = [];

// WP record date = publish day on UTC, wave date = publish day on Sydney;
// the record can sit a day behind, never ahead of its wave.
const reportIndex = existsSync(".build/essential-src/report-index.json")
  ? JSON.parse(readFileSync(".build/essential-src/report-index.json", "utf8"))
  : null;
const releaseFor = (waveDate) => {
  if (!reportIndex) return null;
  const t = Date.parse(waveDate);
  return reportIndex[waveDate] ?? reportIndex[iso(t - DAY)] ?? null;
};

const close = (a, b) => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) <= 0.5);
const sameFigures = (p, r) =>
  ["alp", "lnp", "grn", "onp", "ind", "undecidedIn", "tpp_alp", "tpp_lnp"].every((k) => close(p[k], r[k]));
/* The CSV wave a row came from. A new row is filed a day before its label, but the disclosure statement can
   then put the end of fieldwork earlier (2026-12-16's wave ended on 14 Dec), so past the exact day the wave is
   the first one labelled within the next five days: waves are weeks apart. */
const csvWaveOf = (rowDate, labels) => {
  const usual = iso(Date.parse(rowDate) + DAY);
  if (labels.has(usual)) return usual;
  return [...labels.keys()].sort().find((d) => d >= rowDate && Date.parse(d) - Date.parse(rowDate) <= 5 * DAY) ?? usual;
};
const daysApart = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY;
const publishedFor = (csvWave) => iso(Date.parse(csvWave) + DAY) + "T01:00";
// the validator refuses `published` stamps in the future (its TOMORROW is
// now+24h, UTC). When a wave's charts go live ahead of the Guardian embargo,
// csvDate + 1 is still a day away — defer the stamp rather than clamp it;
// retro-fill files it on a later run, as it does for releaseUrl
const embargoed = (stamp) => stamp.slice(0, 10) <= iso(Date.now() + DAY);
const fieldworkStart = (date) => iso(Date.parse(date) - 5 * DAY);

/* publishedFor is a PROVISIONAL guess: Essential's label date used to sit a
   day ahead of the Guardian embargo day, but the 2026-09 wave's label landed
   ON the embargo day, and the guess displayed a publication time a full day
   late. Once a Guardian write-up URL is on the row (discovered off the
   Guardian's essential-poll hub, else hand-set — a NOTE logs in the
   retro-fill until then), the article's own datePublished is the truth and
   retro-correct rewrites the guess from it. */
const GUARDIAN_RE = /^https?:\/\/(www\.)?theguardian\.com\//;
const sydneyStamp = (utcIso) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en", {
    timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(utcIso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};
const guardianArticleFacts = async (url) => {
  try {
    const res = await fetch(url, {
      headers: { "user-agent": "Mozilla/5.0 (auspol-tracker essential assimilator)" },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const facts = guardianMetadataOf(html);
    return { published: facts.publishedAt ? sydneyStamp(facts.publishedAt) : null, sample: facts.sample };
  } catch (e) {
    console.log(`WARNING: could not read the Guardian publication and sample metadata from ${url} (${e.message}); keeping the recorded stamp`);
    return null;
  }
};

/* url discovery: a Guardian write-up URL is never derivable from the wave,
   but the Guardian keeps its recent essential-poll articles on one hub page,
   linked as RELATIVE hrefs whose slugs contain guardian-essential-poll (one
   wave even carries the phrase mid-slug). A URL-less assimilated row asks
   the hub (fetched once a run) for such an article whose PATH day is the
   wave's csvDate or one of the two days before it (the Sydney embargo reads
   past path conventions both ways — oct/28 and sep/29 each carried their
   wave's 01:00 AEDT article); exactly one candidate files the url, none or
   several leaves the hand-set NOTE standing (wired 2026-10-28, user call:
   "publication date/time should always come from the Guardian article"). */
const GUARDIAN_HUB = "https://www.theguardian.com/australia-news/essential-poll";
const HUB_MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
let hubCache = null;
const guardianHubArticles = () => hubCache ??= (async () => {
  try {
    const res = await fetch(GUARDIAN_HUB, {
      headers: { "user-agent": "Mozilla/5.0 (auspol-tracker essential assimilator)" },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const found = new Map();
    for (const m of html.matchAll(/\/australia-news\/(\d{4})\/([a-z]{3})\/(\d{2})\/([-\w]*guardian-essential-poll[-\w]*)/g)) {
      const day = `${m[1]}-${String(HUB_MON[m[2]]).padStart(2, "0")}-${m[3]}`;
      const url = `https://www.theguardian.com/australia-news/${m[1]}/${m[2]}/${m[3]}/${m[4]}`;
      if (!found.has(url)) found.set(url, day);
    }
    return [...found].map(([url, day]) => ({ url, day }));
  } catch (e) {
    console.log(`WARNING: could not read the Guardian essential-poll hub (${e.message}); url stays hand-set`);
    return [];
  }
})();
const guardianArticleFor = async (csvWave) => {
  const lag = (day) => Math.round((Date.parse(csvWave) - Date.parse(day)) / DAY);
  const hits = (await guardianHubArticles()).filter((a) => lag(a.day) >= 0 && lag(a.day) <= 2);
  return hits.length === 1 ? hits[0].url : null;
};

// canonical curated poll-row key order, used to rebuild retro-filled rows
const POLL_KEY_ORDER = ["date", "published", "dateStart", "pollster", "client", "sample",
  "alp", "lnp", "grn", "onp", "ind", "undecidedIn", "oth", "tpp_alp", "tpp_lnp",
  "url", "sumNote", "releaseUrl", "assimilated"];
const reorderPollRow = (p) => {
  const out = {};
  for (const k of [...POLL_KEY_ORDER, ...Object.keys(p)]) if (k in p && !(k in out)) out[k] = p[k];
  return out;
};

// --- retro-fill: complete rows the insert pass originally wrote partial ---
const retro = [];
const truthByWave = new Map();
for (let i = 0; i < D.polls.length; i++) {
  const p = D.polls[i];
  if (p.pollster !== "Essential" || p.assimilated !== true) continue;
  const csvWave = csvWaveOf(p.date, vi);
  const fixes = [];
  const notes = [];
  if (!vi.has(csvWave)) {
    console.log(`WARNING: assimilated row ${p.date} has no matching CSV wave ${csvWave}; retro-fill skipped`);
    continue;
  }
  if (p.url == null) {
    const found = await guardianArticleFor(csvWave);
    if (found) { p.url = found; fixes.push(`url ${found}`); }
  }
  if (p.url != null) truthByWave.set(csvWave, p);
  if (p.published == null && embargoed(publishedFor(csvWave))) {
    p.published = publishedFor(csvWave);
    fixes.push(`published ${p.published}`);
  }
  // a stamp still equal to the synthetic guess (or still missing) is replaced
  // by the Guardian article's own datePublished; corrected and hand-set
  // stamps differ from the guess, so each URL is fetched at most once
  const syn = publishedFor(csvWave);
  if (GUARDIAN_RE.test(p.url ?? "") && (p.sample == null || p.published == null || p.published === syn)) {
    const facts = await guardianArticleFacts(p.url);
    if (facts?.published && facts.published !== p.published) {
      fixes.push(`published ${facts.published} (Guardian's datePublished; replaces synthetic ${p.published ?? "–"})`);
      p.published = facts.published;
    }
    if (p.sample == null && facts?.sample != null) {
      p.sample = facts.sample;
      fixes.push(`sample ${facts.sample} (Guardian's reported n)`);
    }
  }
  if (p.dateStart == null) { p.dateStart = fieldworkStart(p.date); fixes.push(`dateStart ${p.dateStart}`); }
  if (p.tpp_alp == null || p.tpp_lnp == null) {
    const tDate = near(tppDates, p.date);
    if (tDate) {
      const t = tpp.get(tDate);
      p.tpp_alp = t["Labor"] ?? p.tpp_alp;
      p.tpp_lnp = t["TOTAL: Coalition"] ?? p.tpp_lnp;
      fixes.push(`tpp ${p.tpp_alp}/${p.tpp_lnp} (csv ${tDate})`);
    }
  }
  if (p.releaseUrl == null) {
    const rel = releaseFor(csvWave);
    if (rel) { p.releaseUrl = rel; fixes.push(`releaseUrl ${rel}`); }
    else notes.push("releaseUrl still unavailable (report page not indexed yet)");
  }
  if (p.url == null) notes.push("url still unset — hand-set the Guardian write-up URL");
  if (fixes.length) {
    D.polls[i] = reorderPollRow(p);
    retro.push({ date: p.date, fixes: [...fixes, ...notes] });
  } else if (notes.length) {
    // informational only: pending items hurt nothing and must not mark the
    // run "changed", or every slot between wave and release-page publication
    // would rewrite polls.json and the proof file
    console.log(`  · ${p.date}: ${notes.join("; ")}`);
  }
}

// --- insert pass: voting intention + 2PP ---
const added = [], skippedDateDup = [], skippedFigureDup = [], skippedPreHorizon = [], skippedNullCore = [];
for (const waveDate of [...vi.keys()].sort()) {
  const a = vi.get(waveDate);
  const date = iso(Date.parse(waveDate) - DAY);
  if (date <= horizon) { skippedPreHorizon.push(waveDate); continue; }
  if (existing.some((p) => daysApart(p.date, date) <= 2)) { skippedDateDup.push(waveDate); continue; }
  const tDate = near(tppDates, date);
  const t = tDate ? tpp.get(tDate) : null;
  const indep = a["Independent or Other Party"], und = a["Undecided"];
  const stamp = publishedFor(waveDate);
  const row = {
    date,
    ...(embargoed(stamp) ? { published: stamp } : {}),
    dateStart: fieldworkStart(date),
    pollster: "Essential",
    // its APC statements: "End client/Commissioned by n/a". The Guardian publishes it
    client: "—", publisher: "The Guardian",
    sample: null,
    alp: a["Labor"] ?? null,
    lnp: a["TOTAL: Coalition"] ?? null,
    grn: a["Greens"] ?? null,
    onp: a["One Nation"] ?? null,
    ind: indep ?? null,
    undecidedIn: und ?? null,
    oth: null,
    tpp_alp: t?.["Labor"] ?? null,
    tpp_lnp: t?.["TOTAL: Coalition"] ?? null,
    ...(releaseFor(waveDate) ? { releaseUrl: releaseFor(waveDate) } : {}),
    assimilated: true,
  };
  // A wave whose CORE primaries are null (chart answered "–") is a parse gap,
  // not a poll: refuse to file a thin row and page instead. tpp can be null
  // legitimately early (the 2PP chart lands after the primaries).
  const nullCore = ["alp", "lnp", "grn", "onp"].filter((k) => row[k] == null);
  if (nullCore.length) {
    skippedNullCore.push({ csvWave: waveDate, missing: nullCore });
    statusWarnings.push(`csv wave ${waveDate} has null core primaries (${nullCore.join(", ")}); wave not filed`);
    continue;
  }
  const figDup = existing.find((p) => daysApart(p.date, row.date) <= 10 && sameFigures(p, row));
  if (figDup) { skippedFigureDup.push({ csvWave: waveDate, matchesRow: figDup.date }); continue; }
  const at = D.polls.findIndex((p) => p.date > row.date);
  D.polls.splice(at === -1 ? D.polls.length : at, 0, row);
  existing.push(row);
  added.push({ csvWave: waveDate, tppWave: tDate, row });
}

// --- insert pass: leader approval -> "approval" array (nets like curated) ---
// Approval and mood reports can stand alone, without a voting-intention chart.
const existingAppr = D.approval.filter((r) => r.firm === "Essential");
const addedAppr = [], skippedApprDateDup = [], skippedApprFigureDup = [];
const approvalDates = new Set([...appWaves.alb.keys(), ...appWaves.opp.keys()]);
for (const waveDate of [...approvalDates].sort()) {
  const date = iso(Date.parse(waveDate) - DAY);
  if (date <= horizon) continue;
  const parts = {};
  let ok = true;
  for (const who of ["alb", "opp"]) {
    const wDate = near([...appWaves[who].keys()], waveDate);
    const w = wDate ? appWaves[who].get(wDate) : null;
    const app = w?.["TOTAL: Approve"], dis = w?.["TOTAL: Disapprove"];
    if (app == null || dis == null) { ok = false; break; }
    parts[who] = { app, dis };
  }
  if (!ok) continue; // wave predates the approval series (or partial chart)
  const row = {
    date,
    firm: "Essential",
    alb: parts.alb.app - parts.alb.dis,
    opp: parts.opp.app - parts.opp.dis,
    oppName: OPP_SURNAME,
    han: null,
    detail: { alb: parts.alb, opp: parts.opp },
  };
  if (existingAppr.some((r) => daysApart(r.date, date) <= 2)) { skippedApprDateDup.push(waveDate); continue; }
  const figDup = existingAppr.find((r) => daysApart(r.date, date) <= 10
    && r.alb === row.alb && r.opp === row.opp
    && r.detail?.alb?.app === row.detail.alb.app && r.detail?.alb?.dis === row.detail.alb.dis
    && r.detail?.opp?.app === row.detail.opp.app && r.detail?.opp?.dis === row.detail.opp.dis);
  if (figDup) { skippedApprFigureDup.push({ csvWave: waveDate, matchesRow: figDup.date }); continue; }
  const at = D.approval.findIndex((r) => r.date > row.date);
  D.approval.splice(at === -1 ? D.approval.length : at, 0, row);
  existingAppr.push(row);
  addedAppr.push({ csvWave: waveDate, row });
}

// --- insert pass: national mood -> "direction" array ---
const existingDir = D.direction.filter((r) => r.pollster === "Essential");
const addedDir = [], skippedDirDateDup = [], skippedDirFigureDup = [];
for (const waveDate of [...mood.keys()].sort()) {
  const date = iso(Date.parse(waveDate) - DAY);
  if (date <= horizon) continue;
  const mDate = near([...mood.keys()], waveDate);
  const m = mDate ? mood.get(mDate) : null;
  const right = m?.["Right direction"], wrong = m?.["Wrong track"], unsure = m?.["Unsure"];
  if (right == null || wrong == null || unsure == null) continue;
  /* the report page is the release a direction row links out to (there's no
     Guardian write-up for a mood-only wave), and the publish stamp is the
     same UTC-record-dating rule the poll rows carry; both wait for the
     page to be indexed, which the heal below completes on a later run.
     The stamp defers past the embargo day exactly as the poll rows do. */
  const rel = releaseFor(waveDate);
  const stamp = publishedFor(waveDate);
  const row = { date, dateStart: fieldworkStart(date), pollster: "Essential", right, wrong, unsure,
    ...(rel ? { url: rel } : {}),
    ...(rel && embargoed(stamp) ? { published: stamp } : {}) };
  if (existingDir.some((r) => daysApart(r.date, date) <= 2)) { skippedDirDateDup.push(waveDate); continue; }
  const figDup = existingDir.find((r) => daysApart(r.date, date) <= 10
    && r.right === row.right && r.wrong === row.wrong && r.unsure === row.unsure);
  if (figDup) { skippedDirFigureDup.push({ csvWave: waveDate, matchesRow: figDup.date }); continue; }
  const at = D.direction.findIndex((r) => r.date > row.date);
  D.direction.splice(at === -1 ? D.direction.length : at, 0, row);
  existingDir.push(row);
  addedDir.push({ csvWave: waveDate, row });
}
/* heal: file the report-page link and publish stamp onto direction rows
   written before either existed, as the report index catches up (the three
   2025 mood-only waves among them). The stamp defers past the embargo day,
   so the link can land a run before its stamp */
const healedDir = [];
for (const r of D.direction.filter((r) => r.pollster === "Essential" && (r.url == null || r.published == null))) {
  const csvWave = iso(Date.parse(r.date) + DAY);
  const rel = releaseFor(csvWave);
  if (!rel) continue;
  let touchedRow = false;
  if (r.url == null) { r.url = rel; touchedRow = true; }
  const stamp = publishedFor(csvWave);
  if (r.published == null && embargoed(stamp)) { r.published = stamp; touchedRow = true; }
  if (touchedRow) healedDir.push(r.date);
}
/* direction rows for a wave share the poll wave's publish moment, and their
   stamps were synthesised from the same label rule — carry the Guardian
   truth across wherever the poll row established it this run or a past one */
const correctedDir = [];
for (const r of D.direction.filter((r) => r.pollster === "Essential")) {
  const truth = truthByWave.get(csvWaveOf(r.date, vi))?.published;
  if (truth && truth !== r.published) { r.published = truth; correctedDir.push(r.date); }
}
// Standalone ratings need their own provenance too; they cannot borrow a
// VI row's release or publication date that this wave never had.
const healedApproval = [];
for (const r of D.approval.filter((r) => r.firm === "Essential" && (r.url == null || r.published == null))) {
  const csvWave = iso(Date.parse(r.date) + DAY);
  if (near([...vi.keys()], csvWave)) continue;
  const rel = releaseFor(csvWave);
  if (!rel) continue;
  let touchedRow = false;
  if (r.url == null) { r.url = rel; touchedRow = true; }
  const stamp = publishedFor(csvWave);
  if (r.published == null && embargoed(stamp)) { r.published = stamp; touchedRow = true; }
  if (touchedRow) healedApproval.push(r.date);
}

console.log(`mode: ${APPLY ? "APPLY" : "dry-run"}`);
console.log(`VI waves in CSV: ${vi.size} (2PP waves: ${tppDates.length} · approval waves: alb ${appWaves.alb.size} / opp ${appWaves.opp.size} · mood waves: ${mood.size})`);
unknownApproval.forEach((u) => console.log(`WARNING: unmapped approval dataset "${u.dataset}" ("${u.question}") — if it is a new leader series, extend LEADER_APPROVAL in .build/assimilate-essential-vi.mjs`));
unknownApproval.forEach((u) => statusWarnings.push(`unmapped approval dataset ${u.dataset} ("${u.question}")`));
console.log(`retro-filled rows: ${retro.length}`);
retro.forEach((x) => console.log(`  ~ ${x.date}: ${x.fixes.join("; ")}`));
console.log(`added rows: ${added.length}`);
added.forEach((x) => console.log(`  + ${x.row.date} (csv ${x.csvWave}): alp ${x.row.alp} lnp ${x.row.lnp} grn ${x.row.grn} onp ${x.row.onp} ind ${x.row.ind} | tpp ${x.row.tpp_alp}/${x.row.tpp_lnp} | rel ${x.row.releaseUrl ?? "–"}`));
addedAppr.forEach((x) => console.log(`  + approval ${x.row.date} (csv ${x.csvWave}): alb ${x.row.alb} (${x.row.detail.alb.app}/${x.row.detail.alb.dis}) · ${x.row.oppName} ${x.row.opp} (${x.row.detail.opp.app}/${x.row.detail.opp.dis})`));
addedDir.forEach((x) => console.log(`  + direction ${x.row.date} (csv ${x.csvWave}): right ${x.row.right} wrong ${x.row.wrong} unsure ${x.row.unsure}`));
healedDir.forEach((d) => console.log(`  ~ direction ${d}: url + published`));
correctedDir.forEach((d) => console.log(`  ~ direction ${d}: published corrected to the wave's Guardian stamp`));
healedApproval.forEach((d) => console.log(`  ~ approval ${d}: url + published`));
skippedFigureDup.forEach((x) => console.log(`  = csv ${x.csvWave} duplicates curated row ${x.matchesRow} (same figures)`));
skippedApprFigureDup.forEach((x) => console.log(`  = csv ${x.csvWave} approval duplicates ${x.matchesRow} (same figures)`));
skippedDirFigureDup.forEach((x) => console.log(`  = csv ${x.csvWave} direction duplicates ${x.matchesRow} (same figures)`));
skippedNullCore.forEach((x) => console.log(`  ! csv ${x.csvWave}: null core primaries (${x.missing.join(", ")}) — wave NOT filed`));
console.log(`skipped: ${skippedDateDup.length} date-dup, ${skippedFigureDup.length} figure-dup, ${skippedPreHorizon.length} at/before horizon ${horizon}, ${skippedNullCore.length} null-core refused`);
console.log(`skipped approval: ${skippedApprDateDup.length} date-dup, ${skippedApprFigureDup.length} figure-dup · direction: ${skippedDirDateDup.length} date-dup, ${skippedDirFigureDup.length} figure-dup`);

const touched = added.length + retro.length + addedAppr.length + addedDir.length + healedDir.length + correctedDir.length + healedApproval.length;
if (APPLY && touched) {
  const out = JSON.stringify(D, null, 2) + "\n";
  writeAtomic("data/polls.json", out);
  console.log(`wrote data/polls.json (${(out.length / 1e6).toFixed(2)} MB)`);
}
if (APPLY && touched) {
  mkdirSync(".build/essential-src", { recursive: true });
  writeFileSync(".build/essential-src/assimilate-vi-proof.json", JSON.stringify({
    generatedAt: new Date().toISOString(), horizon, retro, added,
    addedAppr, addedDir, healedApproval, skippedDateDup, skippedFigureDup, skippedPreHorizon, skippedNullCore,
    skippedApprDateDup, skippedApprFigureDup, skippedDirDateDup, skippedDirFigureDup,
  }, null, 2) + "\n");
}
console.log(`ASSIMILATE_STATUS ${JSON.stringify({
  pollster: "Essential", added: added.length, retro: retro.length,
  approval: addedAppr.length, direction: addedDir.length, changed: touched > 0,
  null_core_refused: skippedNullCore.length, warnings: statusWarnings,
})}`);
