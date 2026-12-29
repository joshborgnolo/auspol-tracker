// Extract DemosAU federal polls and federal MRPs from the methodology-statements
// index (https://demosau.com/methodology-statements/) and append their rows to
// data/polls.json (the tracker's canonical current-cycle dataset).
//
// The index is an Elementor bulleted list of linked PDFs. Each release's figures
// live in the PDF, not the page, so candidates are downloaded and mined with
// poppler's `pdftotext -layout` (installed at /opt/homebrew/bin — the launchd
// plist's PATH includes it). Releases qualify by TITLE (matching the user's
// spec of "federal poll" and "MRP" releases), with two title-format exceptions
// that are the same product ("Capital Brief/DemosAU April 2026 Poll" and
// "MRP Feb/March 2026"), and state-poll titles are excluded:
//   federal poll : /federal.?poll/i, or (/capital brief/i && /poll/i)
//   federal MRP  : /\bMRP\b/i
//   excluded     : state terms (Victoria, Tasmania, WA, NSW, SA, Queensland,
//                  Sydney, Melbourne, Brisbane, Greyhound…) — these are state
//                  products even when they mention "federal" or "MRP"
// Waves ending on/before the 2025-05-03 election are out of cycle and skipped.
//
// Parsing targets in the layout text (verified against the seven in-cycle
// federal releases, 2025-10 → 2026-08):
//   - cover/methodology: "Fieldwork Dates: D[-D] Month YYYY" (also
//     "D Month - D Month YYYY" and DD/MM/YY pairs), "Total Sample Size: N"
//     duplicated as "Sample size  N" in the methodology table (MRP Feb/Mar 26
//     prints 8,424 on the cover yet 8,484 in the table — the cover figure is
//     authoritative, and the clash is reported as a note), and
//     "Client commissioning the research  X" (Self-initiated → client "—"; no such line → null).
//   - primary votes: the trend table whose first data row is the
//     "May 25 Election" anchor (34.6/31.8/12.2/6.4/15.0 — the actual 2025
//     results). Column ORDER VARIES between releases (Aug 2026 is
//     ALP GRN OTH ONP L/NP, Jun 2026 is ONP ALP L/NP GRN Oth, the MRPs are
//     ALP LNP GRN ONP OTH), so columns are calibrated from the election row's
//     VALUES (±0.7 of the known results) and each wave row's percentages are
//     assigned to parties by nearest x-position. The current wave is the LAST
//     wave row in the table. OTH maps to the tracker's `ind` (oth:null).
//   - undecidedLeaner: the "…N% of (respondents|voters) who were undecided"
//     footer (after the leaner, excluded from final figures; one release
//     misspells it "Excludeds", so the match stays loose).
//   - 2PP: "2PP calculation method" is "N/A"/"No 2PP calculated"/"No National
//     TPP calculated" for the regular polls → tpp null/null. A national 2PP
//     exists only when published as prose ("On a two party preferred basis
//     Labor leads the Coalition 56-44%" — Oct/Nov 25 MRP); a descriptive
//     method with no topline figure (Feb/Mar 26 MRP) stays null and is noted.
//   - MRP seats (demosau-seats.mjs): the "Projection: Seats Won" table (MRP
//     Estimate / 2025 Seats / Change), or from May–Jul 2026 the "Central
//     Seat Projection" (Projection / Seat Change), merged with the "Seat
//     Classifications" party ranges (lo–hi), mapped Labor→alp, One
//     Nation→onp, Coalition→lnp, Green(s)→grn, Other→oth (until 2026-10-12
//     `ind`; CA/KAP sub-splits are not published as tables and stay out).
//     An MRP report can miss the index (May–Jul 2026's was linked only from
//     a news post), so while an MRP row filed from the Capital Brief article
//     awaits its report, the site's WordPress media library is asked for MRP
//     PDFs too; those only ever complete or verify that row.
// Jan-2026-style releases put the topline table in an image — no anchor row
// is found — which is fine while that wave already exists in polls.json.
//
// Existing (date, pollster) rows are NEVER overwritten. A parsed candidate is
// matched to an existing row (same pollster, sample equal within 60d, else
// date within 14d) and VERIFIED: any difference in dates, sample, primaries,
// published 2PP or MRP seats is reported in DEMOSAU_STATUS.mismatches as a
// warning (the hand-curated file stays authoritative), while wave-level parse
// failures on an existing wave are notes, not failures. Rows are inserted in
// date order (validate.mjs demands a globally sorted array) and the row shape
// mirrors the hand-entered DemosAU entries, url = the PDF.
//
//   candidates are NEVER re-fetched: parsed metrics cache to
//   .build/demosau-src/<slug>.json (schema-versioned via cacheV — a version
//   bump re-derives from the committed <slug>.txt instead of downloading);
//   --force re-downloads everything. A wave row whose release has rolled
//   OFF the index page (July 2026, Feb 2026) is refetched by the curated
//   row's own url so verification coverage never silently drops.
//   - leadership (federal polls): the Preferred-PM three-choice chart
//     (name order varies per release; values are the bar rows in the same
//     order), the Head-to-Head pair vs the Liberal leader (committed as
//     ppm.extra), and the "Leader Ratings" table (Positive / Neutral /
//     Negative / Net Positive / Change %) → approval nets + app/dis detail.
//     A new wave's ppm and approval rows are inserted alongside its VI row;
//     Jan-2026-style releases with leadership charts as images fail the
//     new-wave guard. Existing ppm/approval rows are verified with the same
//     file-is-authoritative semantics (missing rows surface in
//     DEMOSAU_STATUS.missing_rows).
//
// CAPITAL BRIEF FILING (2026-10-05, user call: "file from the article as
// soon as it appears, verified the same way as newspoll"; "if there's no
// fieldwork in the article, just say fieldwork TBC"): the watch below now
// FILES the wave from the article when Matilda's citations verify
// (.build/demosau-read.mjs — all five primaries, each reconciling with the
// previous wave's figure through the change the article states). The row
// carries `fieldworkPending: true` with a provisional window (ending
// CB_FIELD_LAG days before publication, CB_FIELD_SPAN days long — the
// recent waves ran 3–5 days to publication) that places it on the chart
// and in the headline; the site shows "TBC" linked to the
// methodology statements. `samplePending` likewise when the article states
// no sample. When the PDF lands, the match below writes the PDF's dates
// and sample over the provisional ones and clears both flags. A reading
// that doesn't verify files nothing: exit 3 and the hand-entry prompt, as
// before.
//
// MRPs AND FOLLOW-UPS (2026-10-12): Capital Brief runs DemosAU's quarterly
// MRP in the same section, its changes on the previous MRP; the 12 Oct MRP
// was checked against the September poll, rejected, and turned every run
// red. An article that says it is an MRP now reconciles with the previous
// `DemosAU (MRP)` row and files as one, its window the months the article
// states (so gen-data's reusesWaves keeps it out of the aggregates, like
// the May–Jul model); the report PDF later fills the dates and the seats.
// Pieces Capital Brief runs on a poll in the days after it, stating no
// figures or only figures on file, are set aside (status.cb_followups)
// rather than prompting. The rules are planCapitalBrief's, demosau-read.mjs.
//
// SECONDARY WATCH — Capital Brief publishes the federal poll article (free
// lead carries the full VI set + sample; the rest is paywalled) a few hours
// to a day BEFORE the methodology PDF lands on the DemosAU index above
// (Sep-2026: ~18h, the article alone greyed the cycle). After the PDF
// pipeline, the extractor walks https://www.capitalbrief.com/topic/polling/
// (JSON-LD ItemList, newest-first) and reads every article sectioned
// "Capital Brief / Demos AU Poll" that is newer than every DemosAU row's
// date/published stamp, oldest first: filed, set aside, or — when its
// figures don't verify — DEMOSAU_STATUS.cb_ahead, exit 3, for hand-entry
// per demosau-repair-prompt.md. Once the PDF lands, the normal
// verify/backfill paths reconcile the article's row automatically.
// Watch failures degrade to a status note, never an extraction error.
//
// Usage: node .build/extract-demosau.mjs [--check] [--force] [index-url]
//
// Automation contract (safe to schedule in launchd):
//   - idempotent: re-running with unchanged upstream data writes nothing
//   - exit 0 = success (changed or not); final stdout line is
//     `DEMOSAU_STATUS {json}` — machine-greppable
//   - exit 1 = fetch/parse error; exit 2 = a safety guard tripped (a new
//     wave's figure missing, sums off 100, implausible values, bad fieldwork
//     span, trend table unparseable) — the upstream format changed or the
//     parse went wrong; nothing is written
//   - exit 3 = Capital Brief watch flagged an article ahead of every
//     dataset row whose figures didn't verify (status.cb_ahead carries
//     {title, url, published}, the notes say why); nothing written — see
//     the watch comment
//   - --check computes everything, prints DEMOSAU_STATUS, never writes
//   - writes are atomic (.tmp + rename)
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchBuffer, passSgCaptcha, FETCH_TRIES } from "./demosau-fetch.mjs";
import { readDemosau, planCapitalBrief } from "./demosau-read.mjs";
import { parseSeats } from "./demosau-seats.mjs";
import { statementClient } from "./poll-client.mjs";
import { loadInteractive, interactiveFacts, interactiveApproval } from "./demosau-trends.mjs";
import { matildaCli } from "./matilda-json.mjs";

const argv = process.argv.slice(2);
const CHECK = argv.includes("--check");
const FORCE = argv.includes("--force");
const INDEX_URL = argv.find((a) => !a.startsWith("--")) || "https://demosau.com/methodology-statements/";
// the site's WordPress media library, newest MRP uploads first (an MRP
// report the index never lists: see the media check in main)
const POSTS_URL = "https://demosau.com/wp-json/wp/v2/posts?per_page=10&_fields=date,link,content";
const MEDIA_URL = "https://demosau.com/wp-json/wp/v2/media?search=MRP&per_page=20&orderby=date&order=desc&_fields=date,source_url,title,mime_type";
const OUT = "data/polls.json";
const SRC_DIR = ".build/demosau-src";
const CYCLE_START = "2025-05-04";

// canon 2025 federal election results — the trend table's calibration anchor
const ELEC_2025 = { alp: 34.6, lnp: 31.8, grn: 12.2, onp: 6.4, ind: 15.0 };

// ---------------------------------------------------------------- fetching
// fetchBuffer (retries, timeout, the shared cookie jar) and the SiteGround
// wall's solver live in demosau-fetch.mjs, shared with crosstab-sources.mjs.

function pdfToText(buf, slug) {
  const pdfPath = join(tmpdir(), `demosau-${slug}.pdf`);
  writeFileSync(pdfPath, buf);
  const bins = ["pdftotext", "/opt/homebrew/bin/pdftotext", "/usr/local/bin/pdftotext"];
  let lastErr;
  for (const bin of bins) {
    try {
      return execFileSync(bin, ["-layout", pdfPath, "-"], { encoding: "utf8", maxBuffer: 1 << 26 });
    } catch (err) {
      if (err.code === "ENOENT") { lastErr = err; continue; }
      throw new Error(`pdftotext failed on ${slug}: ${err.message.slice(0, 200)}`);
    }
  }
  throw lastErr;
}

// ------------------------------------------------------------ text helpers
const MONTHS = { january: 0, jan: 0, february: 1, feb: 1, march: 2, mar: 2, april: 3, apr: 3,
  may: 4, june: 5, jun: 5, july: 6, jul: 6, august: 7, aug: 7, september: 8, sep: 8, sept: 8,
  october: 9, oct: 9, november: 10, nov: 10, december: 11, dec: 11 };

const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const DAY = 86400000;
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / DAY);

// "18-20 August 2026" | "5 October-11 November 2025" | "13 January - 3 March
// 2026" | "13/01/26 -03/03/26" → { dateStart, date } or null
function parsePeriod(raw) {
  const s = raw.replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
  let m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{2})\s*-\s*(\d{1,2})\/(\d{1,2})\/(\d{2})/);
  if (m) {
    const y1 = 2000 + +m[3], y2 = 2000 + +m[6];
    return { dateStart: iso(y1, +m[2] - 1, +m[1]), date: iso(y2, +m[5] - 1, +m[4]) };
  }
  m = s.match(/(\d{1,2})\s+([A-Za-z]+)\.?\s*-\s*(\d{1,2})\s+([A-Za-z]+)\.?,?\s+(\d{4})/);
  if (m) {
    const [, d1, mo1, d2, mo2, y] = m;
    const M1 = MONTHS[mo1.toLowerCase()], M2 = MONTHS[mo2.toLowerCase()];
    if (M1 != null && M2 != null)
      return { dateStart: iso(+y, M1, +d1), date: M2 < M1 ? iso(+y + 1, M2, +d2) : iso(+y, M2, +d2) };
  }
  m = s.match(/(\d{1,2})\s*-\s*(\d{1,2})\s+([A-Za-z]+)\.?,?\s+(\d{4})/);
  if (m) {
    const [, d1, d2, mo, y] = m;
    const M = MONTHS[mo.toLowerCase()];
    if (M != null) return { dateStart: iso(+y, M, +d1), date: iso(+y, M, +d2) };
  }
  return null;
}

const pctTokens = (line) => {
  const out = [];
  const re = /(-?\d+(?:\.\d+)?)\s*%/g;
  let m;
  while ((m = re.exec(line))) out.push({ x: m.index, v: parseFloat(m[1]) });
  return out;
};

// ------------------------------------------------------------- leadership
// Preferred-PM (three-choice) chart: a names row ("Anthony Albanese (Labor)
// Angus Taylor (Liberal)  Pauline Hanson (One Nation)  Don't Know") whose
// NAME order varies per release (May/Jun 2026 put Hanson second), then one
// value line per name in the same order (value first on the line; the
// "Change from …%" column sits further right). Row order = bar order.
// Head-to-Head: two side-by-side sub-charts (Albanese vs Hanson one side,
// Albanese vs Liberal leader the other), bars top-to-bottom in name order
// (Albanese, other, Don't Know). The committed `extra` pair is the
// Albanese-vs-Liberal-leader one. Leader Ratings is a real table: "Prime
// Minister X / Opposition Leader Y / One Nation Leader Z" rows with
// Positive, Neutral, Negative, Net Positive, Change % columns (the net and
// change can wrap to a continuation line of lone signed tokens).
// Jan-2026-style releases render all of this as images: nothing parses —
// a note on an existing wave, a guard fail on a new one.
const ROLE_RE = /([A-Z][A-Za-z'.-]+(?: [A-Z][A-Za-z'.-]+){0,2}) \((Labor|Liberal|One Nation)\)|(Don't Know)\b/g;

function leaderRoles(line) {
  const roles = [];
  let m;
  ROLE_RE.lastIndex = 0;
  while ((m = ROLE_RE.exec(line))) {
    if (m[3]) roles.push({ role: "dk", x: m.index });
    else roles.push({ role: m[2] === "Labor" ? "alb" : m[2] === "Liberal" ? "opp" : "han", name: m[1].trim(), x: m.index });
  }
  return roles;
}

const surname = (full) => full.trim().split(/\s+/).pop();

function parsePreferredPM(lines) {
  const namesIdx = lines.findIndex((l) => {
    if (/^\s*Q\./.test(l)) return false;
    const got = new Set(leaderRoles(l).map((r) => r.role));
    return got.has("alb") && got.has("opp") && got.has("han") && got.has("dk");
  });
  if (namesIdx === -1) return { error: "no preferred-PM names row (leadership charts may be images)" };
  const roles = leaderRoles(lines[namesIdx]);
  const values = [];
  for (let i = namesIdx + 1; i < lines.length && values.length < roles.length; i++) {
    const l = lines[i];
    if (/^\s*0%(?:\s|$)/.test(l) || /^\s*(Head to Head|Second Choices|Leader Ratings|Personal Ratings|Q\.)/i.test(l)) break;
    const m = l.match(/(-?\d+(?:\.\d+)?)\s*%/);
    if (m) values.push(parseFloat(m[1]));
  }
  if (values.length !== roles.length) return { error: `preferred-PM values ${values.length}/${roles.length} parsed` };
  const ppm = {};
  let oppName = null;
  roles.forEach((r, i) => {
    if (r.role === "alb") ppm.alb = values[i];
    else if (r.role === "opp") { ppm.opp = values[i]; oppName = surname(r.name); }
    else if (r.role === "han") ppm.han = values[i];
  });
  const total = ppm.alb + ppm.opp + ppm.han;
  if (!(total > 65 && total <= 100)) return { error: `preferred-PM three-choice total ${total} implausible` };
  return { ppm, oppName, namesIdx };
}

function parseHeadToHead(lines, afterIdx) {
  const hIdx = lines.findIndex((l, i) => i > afterIdx && /^\s*Head to Head\s*$/i.test(l));
  if (hIdx === -1) return null;
  let endIdx = lines.length;
  for (let i = hIdx + 1; i < lines.length; i++) {
    if (/^\s*(Second Choices|Leader Ratings|Personal Ratings|Q\. What is your opinion)/i.test(lines[i])) { endIdx = i; break; }
  }
  const block = lines.slice(hIdx, endIdx);
  const pairIdx = block.findIndex((l) => l.includes("(Labor)") && l.includes("(Liberal)"));
  if (pairIdx === -1) return { error: "head-to-head: no Labor+Liberal names line" };
  const toks = [];
  block.forEach((l, li) => {
    if (/^\s*0%(?:\s|$)/.test(l)) return;
    for (const t of pctTokens(l)) toks.push({ ...t, li });
  });
  if (toks.length < 4) return { error: `head-to-head: only ${toks.length} value tokens` };
  const xs = toks.map((t) => t.x);
  const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
  const byLine = (a, b) => a.li - b.li || a.x - b.x;
  const right = toks.filter((t) => t.x > mid).sort(byLine);
  const left = toks.filter((t) => t.x <= mid).sort(byLine);
  // the Liberal-leader pair is whichever cluster shares the pair line's side
  const pairLine = block[pairIdx];
  const albX = pairLine.indexOf("(Labor)");
  const cluster = (albX > mid ? right : left);
  if (cluster.length < 2) return { error: "head-to-head: Liberal pair cluster has <2 values" };
  const [alb, opp] = cluster.map((t) => t.v);
  if (cluster.length >= 3 && Math.abs(alb + opp + cluster[2].v - 100) > 3)
    return { error: `head-to-head pair ${alb}/${opp}/${cluster[2].v} sums off 100` };
  return { alb, opp };
}

function parseLeaderRatings(lines) {
  const pats = [
    ["alb", /^\s*Prime Minister ([A-Z][A-Za-z'.-]+(?: [A-Z][A-Za-z'.-]+){1,2})\s{2,}/],
    ["opp", /^\s*Opposition Leader ([A-Z][A-Za-z'.-]+(?: [A-Z][A-Za-z'.-]+){1,2})\s{2,}/],
    ["han", /^\s*One Nation Leader ([A-Z][A-Za-z'.-]+(?: [A-Z][A-Za-z'.-]+){1,2})\s{2,}/],
  ];
  const out = {};
  let oppName = null;
  for (const [role, pat] of pats) {
    let found = null;
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(pat);
      if (!m) continue;
      let vals = pctTokens(lines[i]).filter((t) => t.x > m[0].length - 2).map((t) => t.v);
      if (vals.length === 3) {
        // net/change wrapped to a continuation line of lone signed tokens
        for (let j = i + 1; j <= Math.min(i + 3, lines.length - 1); j++) {
          const t2 = pctTokens(lines[j]);
          if (t2.length === 2 && lines[i + 1] && /^-?\d/.test(lines[j].trim())) { vals = [...vals, ...t2.map((t) => t.v)]; break; }
        }
      }
      if (vals.length >= 3) {
        found = { app: vals[0], dis: vals[2], net: vals.length >= 4 ? vals[3] : vals[0] - vals[2] };
        if (role === "opp") oppName = surname(m[1]);
        break;
      }
    }
    if (!found) return { error: `leader ratings: ${role} row unparsed` };
    out[role === "alb" ? "alb" : role === "opp" ? "opp" : "han"] = found;
  }
  return { ratings: out, oppName };
}

function parseLeadership(lines) {
  const out = {};
  const pm = parsePreferredPM(lines);
  if (pm.error) out.ppmError = pm.error;
  else {
    out.ppm = pm.ppm;
    if (pm.oppName) out.oppName = pm.oppName;
    const h2h = parseHeadToHead(lines, pm.namesIdx);
    if (h2h && !h2h.error) out.ppmExtra = h2h;
  }
  const rat = parseLeaderRatings(lines);
  if (rat.error) out.ratingsError = rat.error;
  else {
    out.approval = rat.ratings;
    if (!out.oppName && rat.oppName) out.oppName = rat.oppName;
  }
  if (!out.ppm && !out.approval) out.leadershipError = out.ppmError || out.ratingsError || "leadership sections unparsed";
  return out;
}

const r1 = (v) => Math.round(v * 10) / 10;

// ------------------------------------------------------------ trend table
// Locate the "May 25 Election" row and calibrate party COLUMN ORDER from the
// known 2025 results; then zip the LAST wave row's tokens positionally
// (columns are non-overlapping and ordered identically in every row, so
// left-to-right zip is exact where nearest-x collides).
function parseTrendTable(lines) {
  const anchorIdx = lines.findIndex((l) => /May\s*25\s*Election/i.test(l));
  if (anchorIdx === -1) return { error: "no 'May 25 Election' anchor row (topline table may be an image)" };

  const calib = pctTokens(lines[anchorIdx]);
  if (calib.length !== 5)
    return { error: `election anchor row has ${calib.length} percentage tokens, expected 5` };
  const order = [];
  for (const t of calib) {
    let best = null;
    for (const [party, target] of Object.entries(ELEC_2025)) {
      if (order.includes(party)) continue;
      const diff = Math.abs(t.v - target);
      if (diff <= 0.7 && (!best || diff < best.diff)) best = { party, diff };
    }
    if (!best) return { error: `election token ${t.v}% matches no 2025 result (±0.7)` };
    order.push(best.party);
  }
  if (order.length !== 5) return { error: "could not calibrate all five party columns" };

  let lastWave = null;
  for (let i = anchorIdx + 1; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*0%\s+/.test(l)) break; // chart axis row ends the table
    const toks = pctTokens(l);
    if (toks.length >= 4 && toks.length <= 8) lastWave = { line: l, toks };
  }
  if (!lastWave) return { error: "no wave row found below the election anchor" };
  if (lastWave.toks.length !== 5)
    return { error: `wave row "${lastWave.line.trim().slice(0, 40)}…" has ${lastWave.toks.length} tokens, expected 5` };

  const vote = {};
  lastWave.toks.forEach((t, i) => { vote[order[i]] = t.v; });
  return { vote };
}

// ------------------------------------------------------------- seat tables
// seat projections: parseSeats, demosau-seats.mjs

// ------------------------------------------------------------ pdf → metrics
function parsePdf(txt, slug, notes) {
  const lines = txt.split("\n");
  const out = { slug };

  const periods = [];
  for (const l of lines) {
    const m = l.match(/fieldwork dates?:?\s*(.{2,60})/i);
    if (!m) continue;
    const pr = parsePeriod(m[1]);
    if (pr) periods.push(pr);
    if (periods.length >= 3) break;
  }
  if (periods.length) {
    out.dateStart = periods[0].dateStart;
    out.date = periods[0].date;
    if (periods.some((p) => p.date !== out.date || p.dateStart !== out.dateStart))
      notes.push(`${slug}: fieldwork lines disagree (${periods.map((p) => `${p.dateStart}→${p.date}`).join(" | ")}); using first`);
  }

  const samples = [];
  const tm = txt.match(/total sample size:?\s*([\d,]+)/i);
  if (tm) samples.push(+tm[1].replace(/,/g, ""));
  const tblRe = /^\s*sample size\s+([\d,]+)\s*$/gim;
  let sm;
  while ((sm = tblRe.exec(txt))) samples.push(+sm[1].replace(/,/g, ""));
  const distinct = [...new Set(samples)];
  if (distinct.length) {
    out.sample = distinct[0]; // cover "Total Sample Size" sorts first; table value only when no cover
    if (distinct.length > 1) notes.push(`${slug}: conflicting sample sizes ${distinct.join(" vs ")}; using ${out.sample}`);
  }

  const cm = txt.match(/client commissioning the research\s+(.{1,60})/i);
  out.client = statementClient(cm && cm[1], "DemosAU");

  const um = txt.match(/(\d+)%\s*of (?:respondents|voters) who were undecided/i);
  if (um) out.undecidedLeaner = +um[1];

  const methIdx = txt.search(/2PP calculation method/i);
  const methLine = methIdx === -1 ? "" : txt.slice(methIdx, methIdx + 200).replace(/\s+/g, " ");
  out.tppNote = methLine.slice(0, 120);
  if (/N\/A|No (National )?(2PP|TPP) calculated/i.test(methLine)) {
    out.tpp_alp = null; out.tpp_lnp = null;
  } else {
    const pm = txt.match(/two[- ]party preferred basis[\s\S]{0,80}?labor leads the coalition\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)/i);
    if (pm) { out.tpp_alp = parseFloat(pm[1]); out.tpp_lnp = parseFloat(pm[2]); }
    else {
      out.tpp_alp = null; out.tpp_lnp = null;
      if (methLine) notes.push(`${slug}: 2PP method described but no national topline parsed — storing null`);
    }
  }

  const tr = parseTrendTable(lines, notes);
  if (tr.error) out.trendError = tr.error;
  else Object.assign(out, { alp: tr.vote.alp, lnp: tr.vote.lnp, grn: tr.vote.grn, onp: tr.vote.onp, ind: tr.vote.ind });

  return out;
}

// ------------------------------------------------------------------ guards
function guardNewWave(w, isMRP) {
  const errs = [];
  const need = (name, v) => { if (v == null) errs.push(`${name} missing`); };
  need("date", w.date); need("dateStart", w.dateStart); need("sample", w.sample);
  if (w.trendError) errs.push(`trend table: ${w.trendError}`);
  for (const k of ["alp", "lnp", "grn", "onp", "ind"]) need(k, w[k]);
  if (!isMRP) {
    if (!w.ppm) errs.push(`leadership: ${w.ppmError || w.leadershipError || "preferred-PM unparsed"}`);
    if (!w.approval) errs.push(`leadership: ${w.ratingsError || w.leadershipError || "leader ratings unparsed"}`);
    if ((w.ppm || w.approval) && !w.oppName) errs.push("opposition leader name unresolved");
    else if (w.ppm) for (const k of ["alb", "opp", "han"]) {
      if (w.ppm[k] == null || w.ppm[k] < 2 || w.ppm[k] > 75) errs.push(`ppm.${k}=${w.ppm[k]} implausible`);
    }
    if (w.approval) for (const k of ["alb", "opp", "han"]) {
      if (Math.abs(w.approval[k].net) > 85) errs.push(`approval net ${k}=${w.approval[k].net} implausible`);
    }
  }
  if (w.date && w.dateStart) {
    const span = daysBetween(w.dateStart, w.date);
    const max = isMRP ? 120 : 15;
    if (span < 1 || span > max) errs.push(`field span ${span}d outside 1–${max}d`);
  }
  if (w.sample != null && (w.sample < 500 || w.sample > 20000)) errs.push(`sample=${w.sample} implausible`);
  for (const k of ["alp", "lnp", "grn", "onp", "ind"])
    if (w[k] != null && (w[k] < 1 || w[k] > 60)) errs.push(`${k}=${w[k]} outside 1–60`);
  if (["alp", "lnp", "grn", "onp", "ind"].every((k) => w[k] != null)) {
    const sum = w.alp + w.lnp + w.grn + w.onp + w.ind;
    if (Math.abs(sum - 100) > 1.5) errs.push(`primaries Σ=${sum} not ~100`);
  }
  if (w.tpp_alp != null && w.tpp_lnp != null && Math.abs(w.tpp_alp + w.tpp_lnp - 100) > 1)
    errs.push(`2pp Σ=${w.tpp_alp + w.tpp_lnp} not ~100`);
  if (isMRP) {
    if (!w.seats) errs.push(`MRP seats table: ${w.seatsError || "unparsed"}`);
    else {
      const s = Object.values(w.seats.p).reduce((a, b) => a + b.est, 0);
      if (Math.abs(s - 150) > 2) errs.push(`seat estimates Σ=${s}, expected 150`);
    }
  }
  return errs;
}

// ------------------------------------------------------------------- diff
// Difference of everything parseable against an existing curated row set for
// the same wave. The hand-curated file stays authoritative: differences are
// reported, never imposed. Returns { diffs, missingRows }.
function leadershipDiffs(date, w, D, isMRP = false) {
  const diffs = [], missingRows = [];
  const near = (arr) => arr.find((r) => r.firm === "DemosAU" && Math.abs(daysBetween(r.date, date)) <= 10);
  const pm = near(D.ppm);
  if (!pm && !isMRP) missingRows.push("ppm");
  else if (w.ppm) {
    if (pm.alb !== w.ppm.alb) diffs.push(`ppm.alb: pdf=${w.ppm.alb} vs file=${pm.alb}`);
    if (pm.opp !== w.ppm.opp) diffs.push(`ppm.opp: pdf=${w.ppm.opp} vs file=${pm.opp}`);
    if (pm.han !== w.ppm.han) diffs.push(`ppm.han: pdf=${w.ppm.han} vs file=${pm.han}`);
    if (pm.oppName && w.oppName && pm.oppName !== w.oppName) diffs.push(`ppm.oppName: pdf=${w.oppName} vs file=${pm.oppName}`);
    const xe = Array.isArray(pm.extra) && pm.extra[0];
    if (w.ppmExtra && (!xe || xe.alb !== w.ppmExtra.alb || xe.opp !== w.ppmExtra.opp))
      diffs.push(`ppm.extra: pdf=${JSON.stringify(w.ppmExtra)} vs file=${JSON.stringify(xe || null)}`);
  }
  const ap = near(D.approval);
  if (!ap && !isMRP) missingRows.push("approval");
  else if (w.approval) {
    for (const [k, role] of [["alb", "alb"], ["opp", "opp"], ["han", "han"]]) {
      if (ap[k] !== w.approval[role].net) diffs.push(`approval.${k}: pdf=${w.approval[role].net} vs file=${ap[k]}`);
      const d = ap.detail?.[role];
      if (d) {
        if (d.app !== w.approval[role].app) diffs.push(`approval.detail.${role}.app: pdf=${w.approval[role].app} vs file=${d.app}`);
        if (d.dis !== w.approval[role].dis) diffs.push(`approval.detail.${role}.dis: pdf=${w.approval[role].dis} vs file=${d.dis}`);
      }
    }
  }
  return { diffs, missingRows };
}

// Sections with a committed row this release cannot re-verify because the PDF
// renders that chart as an image. Silent ok:true would be a lie, so these get
// flagged on the wave's verified entry rather than swallowed.
function unverifiableSections(w, D, date) {
  const un = [];
  if (!w.ppm && D.ppm.some((r) => r.firm === "DemosAU" && Math.abs(daysBetween(r.date, date)) <= 10)) un.push("ppm");
  if (!w.approval && D.approval.some((r) => r.firm === "DemosAU" && Math.abs(daysBetween(r.date, date)) <= 10)) un.push("approval");
  return un;
}

// wave date + leadership data → one ppm row and one approval row, shaped
// exactly like the hand-entered DemosAU leadership entries
function leadershipRows(w) {
  const rows = { ppm: null, approval: null };
  if (w.ppm) {
    rows.ppm = {
      date: w.date,
      firm: "DemosAU",
      alb: r1(w.ppm.alb),
      opp: r1(w.ppm.opp),
      ...(w.oppName ? { oppName: w.oppName } : {}),
      han: r1(w.ppm.han),
      extra: w.ppmExtra ? [{ alb: r1(w.ppmExtra.alb), opp: r1(w.ppmExtra.opp) }] : null,
    };
  }
  if (w.approval) {
    rows.approval = {
      date: w.date,
      firm: "DemosAU",
      alb: r1(w.approval.alb.net),
      opp: r1(w.approval.opp.net),
      ...(w.oppName ? { oppName: w.oppName } : {}),
      han: r1(w.approval.han.net),
      detail: {
        alb: { app: r1(w.approval.alb.app), dis: r1(w.approval.alb.dis) },
        opp: { app: r1(w.approval.opp.app), dis: r1(w.approval.opp.dis) },
        han: { app: r1(w.approval.han.app), dis: r1(w.approval.han.dis) },
      },
    };
  }
  return rows;
}

// ---------------------------------------------------------------- pipelines
// Human rulings that the COMMITTED value is authoritative over the PDF
// parse: keyed "<date> <pollster>" → set of viDiffs field names. Each entry
// must cite its evidence inline. An entry silences exactly that field for
// that wave — every other field is still verified on every run.
const ADJUDICATED = new Map([
  // The PDF disagrees with itself: cover and the About This Research blurb
  // say 8,424 surveyed, the filed methodology statement table says 8,484.
  // sample=8484 by 0a280d6's align-with-filed-statements policy (the same
  // ruling applied to 12 other waves that day); filed statement wins.
  ["2026-03-03 DemosAU (MRP)", new Set(["sample"])],
]);

// Wave-level comparison of VI inputs (sample/dates/primaries/2pp/MRP seats).
function viDiffs(e, w) {
  const diffs = [];
  const skip = ADJUDICATED.get(`${e.date} ${e.pollster}`);
  const cmp = (k, got, exp) => { if (got != null && exp !== got && !skip?.has(k)) diffs.push(`${k}: pdf=${got} vs file=${exp}`); };
  cmp("sample", w.sample, e.sample);
  cmp("date", w.date, e.date);
  cmp("dateStart", w.dateStart, e.dateStart);
  for (const k of ["alp", "lnp", "grn", "onp", "ind"]) cmp(k, w[k], e[k]);
  if (w.tpp_alp != null) cmp("tpp_alp", w.tpp_alp, e.tpp_alp);
  if (w.tpp_lnp != null) cmp("tpp_lnp", w.tpp_lnp, e.tpp_lnp);
  if (w.seats && e.seats?.p)
    for (const [k, v] of Object.entries(w.seats.p)) {
      // the rows filed before May–Jul 2026 keep the report's Other as `ind`
      const h = e.seats.p[k] ?? (k === "oth" ? e.seats.p.ind : undefined);
      if (!h) continue;
      if (h.est != null && h.est !== v.est) diffs.push(`seats.${k}.est: pdf=${v.est} vs file=${h.est}`);
      if (h.lo != null && v.lo != null && h.lo !== v.lo) diffs.push(`seats.${k}.lo: pdf=${v.lo} vs file=${h.lo}`);
      if (h.hi != null && v.hi != null && v.hi !== h.hi) diffs.push(`seats.${k}.hi: pdf=${v.hi} vs file=${h.hi}`);
    }
  return diffs;
}

function parseWave(txt, slug, isMRP) {
  const w = parsePdf(txt, slug, status.notes);
  if (isMRP) {
    const st = parseSeats(txt);
    if (st.error) w.seatsError = st.error; else w.seats = st.seats;
  } else {
    Object.assign(w, parseLeadership(txt.split("\n")));
  }
  return w;
}

// load → cache → (re)parse one wave PDF. Cached metrics carry CACHE_V; a
// stale schema is re-derived from the cached pdftotext (committed alongside)
// without re-downloading, fetch only when the txt is missing too.
const CACHE_VER = 4; // 4: the method statement's remaining undecided is after its leaner
async function loadWave(url, slug, isMRP) {
  const cachePath = `${SRC_DIR}/${slug}.json`;
  const txtPath = `${SRC_DIR}/${slug}.txt`;
  let w = null;
  if (!FORCE && existsSync(cachePath)) w = JSON.parse(readFileSync(cachePath, "utf8"));
  if (FORCE || !w || w.cacheV !== CACHE_VER) {
    let txt;
    if (!FORCE && existsSync(txtPath)) txt = readFileSync(txtPath, "utf8");
    else { txt = pdfToText(await fetchBuffer(url), slug); writeFileSync(txtPath, txt); }
    const prev = w?.extractedAt;
    w = parseWave(txt, slug, isMRP);
    w.extractedAt = prev || new Date().toISOString();
    w.cacheV = CACHE_VER;
    writeFileSync(cachePath, JSON.stringify(w, null, 2) + "\n");
  }
  return w;
}

// ------------------------------------------- Capital Brief watch (secondary)
// capitalbrief.com runs the federal poll article (VI figures in the free
// lead, body paywalled) hours-to-a-day before the methodology PDF lands on
// the DemosAU index above. Watch the publisher directly so that gap can't
// silence the tracker: every article newer than every DemosAU row is read
// (demosau-read.mjs) and either FILED — a monthly poll, or since 2026-10-12
// a quarterly MRP — or set aside as a follow-up on a release already on
// file, or flagged in DEMOSAU_STATUS.cb_ahead with exit 3: a prompt to
// hand-enter what didn't verify (demosau-repair-prompt.md).
const STATE_RE = /victoria|tasmania|queensland|\bWA\b|western australia|\bNSW\b|new south wales|south australia|\bSA\b|sydney|melbourne|brisbane|greyhound/i;
const CB_TOPIC_URL = "https://www.capitalbrief.com/topic/polling/";
const CB_SECTION_RE = /demos\s*au\s*poll/i; // articleSection of a wave release
const CB_MAX_ARTICLES = 5; // fetch cap per run; the topic list is newest-first
const sydneyMinute = (isoStr) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(isoStr)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};

// What to do with one article ahead of every row — { row } | { followUp } |
// { prompt } (planCapitalBrief), or { note } when it can't be read at all.
function capitalBriefPlan(a, D, notes) {
  if (!matildaCli()) return { note: "capital brief article not read: no Matilda CLI or key" };
  const { reading, paras } = readDemosau({ url: a.url, html: a.html, textKey: a.art.articleBody,
    cacheDir: `${SRC_DIR}/readings`, onNote: (n) => notes.push(n) });
  if (/\breport card\b/i.test(a.title) && reading?.scope !== "demosau")
    return { followUp: "not a DemosAU poll article (year-end report card)" };
  return planCapitalBrief({ reading, paras, rows: D.polls, lastDay: latestDemosauStamp(D),
    art: { url: a.url, published: sydneyMinute(a.art.datePublished), freeText: String(a.art.articleBody || "") } });
}

const sydneyDay = (isoStr) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(isoStr));

// every object node of every ld+json block on a page (handles @graph arrays)
function jsonLdNodes(html) {
  const nodes = [];
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    let doc;
    try { doc = JSON.parse(m[1].replace(/<!\[CDATA\[|\]\]>/g, "")); } catch { continue; }
    for (const n of [doc, ...[].concat(doc?.["@graph"] || [])])
      if (n && typeof n === "object") nodes.push(n);
  }
  return nodes;
}

// every federal-poll article on the topic page post-dating every dataset
// row, newest first (a poll's own article, then any follow-ups, can all be
// ahead). ItemList is newest-first, so the first article at or below the
// anchor ends the walk.
async function capitalBriefAheadOf(anchorDay) {
  const topic = (await fetchBuffer(CB_TOPIC_URL)).toString("utf8");
  const list = jsonLdNodes(topic).find((n) => [].concat(n["@type"]).includes("ItemList"));
  if (!list) throw new Error("capitalbrief topic page: no ItemList (site restructured?)");
  const urls = [].concat(list.itemListElement || [])
    .map((el) => (typeof el === "string" ? el : el.url || el.item?.url || el.item?.["@id"] || el["@id"]))
    // CB articles have lived under both /newsletter/ and /article/ (the 1 Nov
    // 2026 wave's piece was /article/-pathed and the watch walked past it)
    .filter((u) => typeof u === "string" && (u.includes("/newsletter/") || u.includes("/article/")));
  const ahead = [];
  let fetched = 0;
  for (const url of urls) {
    if (fetched >= CB_MAX_ARTICLES) break;
    fetched++;
    const html = (await fetchBuffer(url)).toString("utf8");
    const art = jsonLdNodes(html).find((n) => [].concat(n["@type"]).includes("NewsArticle"));
    if (!art?.datePublished) continue;
    const day = sydneyDay(art.datePublished);
    if (day <= anchorDay) break;
    const sections = [].concat(art.articleSection || []).concat(art.keywords || []).join(" ");
    if (!CB_SECTION_RE.test(sections)) continue;
    if (STATE_RE.test(String(art.headline || ""))) continue;
    ahead.push({ title: String(art.headline || "").trim(), url, published: day, html, art });
  }
  return ahead;
}

// latest field-end/published day across the committed DemosAU rows
function latestDemosauStamp(D) {
  let best = "";
  for (const r of D.polls) {
    if (r.pollster !== "DemosAU" && r.pollster !== "DemosAU (MRP)") continue;
    if (r.date && r.date > best) best = r.date;
    const pub = typeof r.published === "string" ? r.published.slice(0, 10) : "";
    if (pub && pub > best) best = pub;
  }
  return best;
}

// -------------------------------------------------------------------- main
const status = { changed: false, check: CHECK, added: [], backfilled: [], verified: [], mismatches: [], notes: [], skipped_titles: [], out_of_cycle: [], missing_rows: [], fieldworkFilled: [] };
let touched = false; // an existing row was edited in place (fieldwork/sample from the PDF)
try {
  const orig = readFileSync(OUT, "utf8");
  const D = JSON.parse(orig);
  const existing = D.polls.filter((p) => p.pollster === "DemosAU" || p.pollster === "DemosAU (MRP)");

  const linkRe = /<a[^>]+href="(https:\/\/demosau\.com\/wp-content\/uploads\/[^"]+\.pdf)"[\s\S]{0,400}?icon-list-text">([^<]+)</g;
  const links = [];
  // the index page intermittently serves a linkless body (observed 2026-09-01);
  // retry with fetchBuffer's backoff before declaring a restructure
  for (let t = 1; ; t++) {
    const indexHtml = (await fetchBuffer(INDEX_URL)).toString("utf8");
    links.length = 0;
    let lm;
    while ((lm = linkRe.exec(indexHtml))) links.push({ url: lm[1], title: lm[2].replace(/&amp;/g, "&").trim() });
    if (links.length) break;
    // SiteGround bot wall (since 2026-09-02): solve its PoW once, the pass
    // cookie lands in fetchBuffer's jar and the refetch serves the real page
    if (indexHtml.includes("sgcaptcha") && (await passSgCaptcha(indexHtml, INDEX_URL))) continue;
    if (t >= FETCH_TRIES) throw new Error("no PDF links found on index page (site restructure?)");
    await new Promise((r) => setTimeout(r, 1500 * t));
  }

  const candidates = [];
  for (const l of links) {
    const title = l.title;
    const isMRP = /\bMRP\b/i.test(title);
    const isFed = /federal.?poll/i.test(title) || (/capital brief/i.test(title) && /poll/i.test(title));
    if (!(isMRP || isFed) || STATE_RE.test(title)) { status.skipped_titles.push(title); continue; }
    candidates.push({ ...l, pollster: isMRP ? "DemosAU (MRP)" : "DemosAU", isMRP });
  }

  // An MRP's report doesn't always reach the index above: May–Jul 2026's
  // was linked only from DemosAU's news post. While an MRP row filed from
  // the article awaits its report (fieldwork TBC, or no seats), or any MRP
  // row has no report linked (the 2026-07-11 row, entered by hand from the
  // news post – demographics.mjs reads the MRP's breakdowns from the report),
  // ask the site's media library for MRP PDFs uploaded since that row's
  // fieldwork began. Such a PDF may only complete or verify a row
  // (matchOnly), never add one, and the library is asked only while a row is
  // waiting.
  const awaiting = existing.filter((e) => e.pollster === "DemosAU (MRP)" && (e.fieldworkPending || !e.seats || !e.methodUrl));
  // DemosAU's own write-up of an MRP (12 Oct 2026: on its site 44 minutes
  // before Capital Brief) is the row's release link, "DemosAU's release"
  // (user 2026-10-12). Found through the site's posts API: published within
  // three days of the row, it must name the MRP and state the row's Labor,
  // Coalition and One Nation primaries. Linked only, never read for figures.
  // (a row whose url is already DemosAU's own post needs no second link)
  const unlinked = awaiting.filter((x) => !x.releaseUrl && x.published && !/^https:\/\/demosau\.com\/news\//.test(x.url || ""));
  if (unlinked.length) {
    try {
      const posts = JSON.parse((await fetchBuffer(POSTS_URL)).toString("utf8"));
      for (const e of unlinked) {
        const pubMs = Date.parse(e.published.slice(0, 10));
        const hit = [].concat(posts).find((po) => {
          const text = String(po?.content?.rendered ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#8211;/g, " ");
          return typeof po?.link === "string" && /^https:\/\/demosau\.com\/news\//.test(po.link)
            && Math.abs(Date.parse(String(po.date).slice(0, 10)) - pubMs) <= 3 * DAY
            && /\bMRP\b/.test(text) && [e.alp, e.lnp, e.onp].every((v) => new RegExp(`\\b${v}%`).test(text));
        });
        if (hit) { e.releaseUrl = hit.link; touched = true; status.fieldworkFilled.push({ releaseUrl: hit.link, date: e.date }); }
      }
    } catch (err) {
      status.notes.push(`DemosAU posts check for an MRP write-up failed: ${err?.message || err}`);
    }
  }
  if (awaiting.length) {
    try {
      const since = awaiting.map((e) => e.dateStart || e.date).sort()[0];
      const media = JSON.parse((await fetchBuffer(MEDIA_URL)).toString("utf8"));
      for (const m of [].concat(media)) {
        const url = m?.source_url, title = String(m?.title?.rendered ?? "").replace(/&#8211;/g, "–").replace(/&amp;/g, "&").trim();
        if (m?.mime_type !== "application/pdf" || typeof url !== "string" || !/^https:\/\/demosau\.com\/wp-content\/uploads\//.test(url)) continue;
        if (String(m.date || "").slice(0, 10) < since || !/\bMRP\b/i.test(title + " " + url) || STATE_RE.test(title)) continue;
        if (candidates.some((c) => c.url === url)) continue;
        candidates.push({ url, title, pollster: "DemosAU (MRP)", isMRP: true, matchOnly: true });
      }
    } catch (err) {
      status.notes.push(`media library check for an awaited MRP report failed: ${err?.message || err}`);
    }
  }
  status.candidates = candidates.map((c) => c.title);

  mkdirSync(SRC_DIR, { recursive: true });
  const guardFails = [];
  const newRows = [];
  const newPpmRows = [];
  const newApprovalRows = [];
  const matched = new Set();
  const interactiveWaves = new Map();

  /* The per-wave interactive publishes all-voters undecided, cohort tables
     and leader ratings. Its own news post is discovery only: the interactive
     then has to reconcile with the canonical wave before supplying any fact. */
  const supplement = existing.filter((e) => e.pollster === "DemosAU" &&
    (e.undecidedLeaner == null || !D.approval.some((r) => r.firm === "DemosAU" && Math.abs(daysBetween(r.date, e.date)) <= 10)))
    .sort((a, b) => a.date.localeCompare(b.date)).slice(-2);
  if (supplement.length) {
    let posts = null;
    try { posts = JSON.parse((await fetchBuffer(POSTS_URL)).toString("utf8")); }
    catch (e) { status.notes.push(`DemosAU interactive discovery failed: ${e?.message || e}`); }
    for (const e of supplement) {
      let interactive = /^https:\/\/demosau\.com\/wp-content\/uploads\/DemosAU\/.+\.html$/i.test(e.releaseUrl || "") ? e.releaseUrl : null;
      if (!interactive && posts && e.published) {
        for (const po of [].concat(posts)) {
          const text = String(po?.content?.rendered || "").replace(/<[^>]+>/g, " ");
          if (Math.abs(Date.parse(String(po?.date || "").slice(0, 10)) - Date.parse(e.published.slice(0, 10))) > 4 * DAY) continue;
          if (![e.alp, e.lnp, e.onp].every((v) => new RegExp(`\\b${v}%`).test(text))) continue;
          const match = text.match(/href="(https:\/\/demosau\.com\/wp-content\/uploads\/DemosAU\/[^"]+\.html)"/i);
          if (match) { interactive = match[1]; break; }
        }
      }
      if (!interactive) continue;
      try {
        const previous = existing.filter((p) => p.pollster === "DemosAU" && p.date < e.date)
          .sort((a, b) => b.date.localeCompare(a.date))[0];
        const previousApproval = D.approval.filter((r) => r.firm === "DemosAU" && r.date < e.date)
          .sort((a, b) => b.date.localeCompare(a.date))[0];
        const read = await loadInteractive(interactive, { net: true, writeCache: !CHECK });
        const facts = interactiveFacts(read, { row: e, previous });
        interactiveWaves.set(e, { url: interactive, ...interactiveApproval(read, previousApproval) });
        if (facts.undecidedLeaner == null || e.undecidedLeaner != null) continue;
        if (!e.releaseUrl || !/\.html$/i.test(e.releaseUrl)) { e.releaseUrl = interactive; status.fieldworkFilled.push({ releaseUrl: interactive, date: e.date }); }
        e.undecidedLeaner = facts.undecidedLeaner;
        touched = true;
        status.backfilled.push({ date: e.date, section: "undecidedLeaner", value: facts.undecidedLeaner, via: interactive });
      } catch (err) {
        guardFails.push(`${interactive}: ${err?.message || err}`);
      }
    }
  }

  for (const c of candidates) {
    const slug = decodeURIComponent(c.url.split("/").pop().replace(/\.pdf$/i, ""));
    const w = await loadWave(c.url, slug, c.isMRP);

    if (w.date && w.date < CYCLE_START) { status.out_of_cycle.push({ title: c.title, date: w.date }); continue; }

    const match = existing.find((e) =>
      e.pollster === c.pollster &&
      ((w.sample != null && e.sample === w.sample && Math.abs(daysBetween(w.date ?? e.date, e.date)) <= 60) ||
        (w.date && Math.abs(daysBetween(e.date, w.date)) <= 14)));

    if (match) {
      matched.add(match);
      // a wave filed from the Capital Brief article: the PDF's fieldwork and
      // sample replace the provisional ones (CAPITAL BRIEF FILING)
      if (match.fieldworkPending && w.date && w.dateStart) {
        status.fieldworkFilled.push({ from: `${match.dateStart}..${match.date}`, to: `${w.dateStart}..${w.date}`, slug });
        match.date = w.date;
        match.dateStart = w.dateStart;
        delete match.fieldworkPending;
        // and its statement says who the poll was for, which the article only implied
        match.client = statementClient(w.client, "DemosAU") ?? match.client;
        /* the report itself is now linked (user 2026-10-12: "pdf should also
           be linked to when uploaded"): as the methodology statement, and as
           the release where the row has none yet – the hand reconciliation's
           releaseUrl/methodUrl pair, done here */
        if (!match.methodUrl) match.methodUrl = c.url;
        if (!match.releaseUrl) match.releaseUrl = c.url;
        status.fieldworkFilled.push({ linked: c.url, slug });
        touched = true;
      }
      if (match.samplePending && w.sample != null) {
        match.sample = w.sample;
        delete match.samplePending;
        status.fieldworkFilled.push({ sample: w.sample, slug });
        touched = true;
      }
      // an MRP row with no report linked links the one it matched (the media
      // library lists newest uploads first, so a re-upload wins)
      if (c.isMRP && !match.methodUrl) {
        match.methodUrl = c.url;
        status.fieldworkFilled.push({ linked: c.url, slug });
        touched = true;
      }
      // an MRP filed from the article (whose free lead gives one party's
      // seat range at most) takes the report's whole projection
      if (c.isMRP && !match.seats && w.seats && Math.abs(Object.values(w.seats.p).reduce((a, b) => a + b.est, 0) - 150) <= 2) {
        match.seats = w.seats;
        status.fieldworkFilled.push({ seats: true, slug });
        touched = true;
      }
      const interactive = interactiveWaves.get(match);
      if (!w.approval && interactive?.approval) {
        w.approval = interactive.approval;
        if (!w.oppName) w.oppName = interactive.oppName;
        status.notes.push(`${slug}: leader ratings read from ${interactive.url}`);
      }
      const led = leadershipDiffs(match.date, w, D, c.isMRP);
      const diffs = [...viDiffs(match, w), ...led.diffs];
      // parseable leadership data for a wave whose section row is absent is
      // backfilled (same rows the new-wave branch would have written);
      // genuinely absent chart data (image-only releases) stays missing
      const rows = leadershipRows(w);
      for (const sec of led.missingRows) {
        if (!rows[sec]) { status.missing_rows.push({ date: match.date, missing: [sec] }); continue; }
        const bucket = sec === "ppm" ? newPpmRows : newApprovalRows;
        const file = sec === "ppm" ? D.ppm : D.approval;
        if (bucket.some((r) => r.date === match.date) || file.some((r) => r.firm === "DemosAU" && Math.abs(daysBetween(r.date, match.date)) <= 10)) continue;
        bucket.push(rows[sec]);
        status.backfilled.push({ date: match.date, section: sec, slug });
      }
      const unver = unverifiableSections(w, D, match.date);
      status.verified.push({ date: match.date, pollster: match.pollster, slug, ok: diffs.length === 0,
        ...(w.trendError ? { note: w.trendError } : {}), ...(unver.length ? { unverifiable: unver } : {}) });
      if (diffs.length) status.mismatches.push({ date: match.date, slug, diffs });
      continue;
    }

    if (c.matchOnly) {
      status.notes.push(`${slug}: an MRP report from the media library that matches no row; not filed from there`);
      continue;
    }
    const errs = guardNewWave(w, c.isMRP);
    if (errs.length) { guardFails.push(...errs.map((e) => `${slug}: ${e}`)); continue; }

    const row = {
      date: w.date,
      dateStart: w.dateStart,
      pollster: c.pollster,
      client: statementClient(w.client, "DemosAU"),
      sample: w.sample,
      ...(w.undecidedLeaner != null ? { undecidedLeaner: w.undecidedLeaner } : {}),
      alp: w.alp, lnp: w.lnp, grn: w.grn, onp: w.onp, ind: w.ind, oth: null,
      tpp_alp: w.tpp_alp, tpp_lnp: w.tpp_lnp,
      ...(w.seats ? { seats: w.seats } : {}),
      url: c.url,
    };
    if (newRows.some((r) => r.date === row.date && r.pollster === row.pollster) ||
        D.polls.some((r) => r.date === row.date && r.pollster === row.pollster)) {
      guardFails.push(`${slug}: duplicate wave ${row.date} ${row.pollster}`);
      continue;
    }
    newRows.push(row);

    const lead = leadershipRows(w);
    if (lead.ppm && !newPpmRows.some((r) => r.date === row.date) &&
        !D.ppm.some((r) => r.firm === "DemosAU" && Math.abs(daysBetween(r.date, row.date)) <= 10))
      newPpmRows.push(lead.ppm);
    if (lead.approval && !newApprovalRows.some((r) => r.date === row.date) &&
        !D.approval.some((r) => r.firm === "DemosAU" && Math.abs(daysBetween(r.date, row.date)) <= 10))
      newApprovalRows.push(lead.approval);

    status.added.push({ date: row.date, pollster: row.pollster, slug, alp: row.alp, lnp: row.lnp, onp: row.onp,
      ...(lead.ppm ? { ppm: true } : {}), ...(lead.approval ? { approval: true } : {}) });
  }

  // waves whose release has rolled off the index page are refetched via the
  // curated row's own url so verify coverage never silently drops
  for (const e of existing) {
    if (matched.has(e)) continue;
    const url = typeof e.url === "string" ? e.url : "";
    if (!/^https:\/\/demosau\.com\/wp-content\/uploads\/.*\.pdf$/i.test(url)) continue;
    const slug = decodeURIComponent(url.split("/").pop().replace(/\.pdf$/i, ""));
    const w = await loadWave(url, slug, e.pollster === "DemosAU (MRP)");
    const led = leadershipDiffs(e.date, w, D);
    const diffs = [...viDiffs(e, w), ...led.diffs];
    const rows = leadershipRows(w);
    for (const sec of led.missingRows) {
      if (!rows[sec]) { status.missing_rows.push({ date: e.date, missing: [sec] }); continue; }
      const bucket = sec === "ppm" ? newPpmRows : newApprovalRows;
      const file = sec === "ppm" ? D.ppm : D.approval;
      if (bucket.some((r) => r.date === e.date) || file.some((r) => r.firm === "DemosAU" && Math.abs(daysBetween(r.date, e.date)) <= 10)) continue;
      bucket.push(rows[sec]);
      status.backfilled.push({ date: e.date, section: sec, slug, via: "row-url" });
    }
    const unver = unverifiableSections(w, D, e.date);
    status.verified.push({ date: e.date, pollster: e.pollster, slug, ok: diffs.length === 0, via: "row-url",
      ...(w.trendError ? { note: w.trendError } : {}), ...(unver.length ? { unverifiable: unver } : {}) });
    if (diffs.length) status.mismatches.push({ date: e.date, slug, diffs });
  }

  if (guardFails.length) {
    console.error("DEMOSAU_GUARD " + guardFails.join(" | "));
    status.guard = guardFails;
    console.log("DEMOSAU_STATUS " + JSON.stringify(status));
    process.exit(2);
  }

  let wrote = false;
  if (newRows.length || newPpmRows.length || newApprovalRows.length || touched) {
    const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    D.polls = [...D.polls, ...newRows].sort(byDate);
    D.ppm = [...D.ppm, ...newPpmRows].sort(byDate);
    D.approval = [...D.approval, ...newApprovalRows].sort(byDate);
    const trailingNl = orig.endsWith("\n") ? "\n" : "";
    const next = JSON.stringify(D, null, 2) + trailingNl;
    status.changed = next !== orig;
    if (status.changed && !CHECK) {
      writeFileSync(OUT + ".tmp", next);
      renameSync(OUT + ".tmp", OUT);
      wrote = true;
      console.log(`wrote ${OUT}: +${newRows.length} DemosAU wave(s): ${status.added.map((a) => `${a.date} (${a.pollster})`).join(", ")}`);
    }
  }

  // Capital Brief watch (see header): every publisher article ahead of every
  // dataset row, oldest first — a poll's own article files before its
  // follow-ups are judged against it. Runs LAST because "ahead" is measured
  // on the post-write content of D. A slot that already wrote rows still
  // exits 0 so the wrapper commits this run's data — the flag rides the
  // status line either way. Watch failure is a note only.
  try {
    const ahead = await capitalBriefAheadOf(latestDemosauStamp(D));
    const filed = [];
    for (const a of ahead.reverse()) {
      if (a.published <= latestDemosauStamp(D)) continue; // a row this run filed covers its day
      const card = { title: a.title, url: a.url, published: a.published };
      let plan;
      try { plan = capitalBriefPlan(a, D, status.notes); }
      catch (err) { plan = { note: `capital brief watch failed: ${err?.message || err}` }; }
      if (plan.row) {
        D.polls = [...D.polls, plan.row].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
        filed.push(plan.row);
        const r = plan.row;
        status.added.push({ date: r.date, pollster: r.pollster, via: "capital-brief", ...(r.fieldworkPending ? { fieldworkPending: true } : {}),
          ...(r.samplePending ? { samplePending: true } : {}), alp: r.alp, lnp: r.lnp, onp: r.onp, url: r.url });
      } else if (plan.followUp) {
        (status.cb_followups ??= []).push({ ...card, why: plan.followUp });
      } else {
        status.notes.push(plan.note ?? `capital brief article not filed: ${plan.prompt}`);
        status.cb_ahead ??= card; // the oldest article that needs a hand
      }
    }
    if (filed.length) {
      const next = JSON.stringify(D, null, 2) + (orig.endsWith("\n") ? "\n" : "");
      status.changed = next !== orig;
      if (!CHECK) {
        writeFileSync(OUT + ".tmp", next);
        renameSync(OUT + ".tmp", OUT);
        wrote = true;
        for (const r of filed)
          console.log(`wrote ${OUT}: ${r.pollster} from Capital Brief (${r.fieldworkPending ? `fieldwork TBC, provisional ${r.dateStart}..${r.date}` : `fieldwork ${r.dateStart}..${r.date}`})`);
      }
    }
  } catch (err) {
    status.notes.push(`capital brief watch failed: ${err?.message || err}`);
  }
  console.log("DEMOSAU_STATUS " + JSON.stringify(status));
  if (status.cb_ahead && !wrote && !(CHECK && status.added.some((a) => a.via === "capital-brief"))) process.exit(3);
} catch (err) {
  console.error("DEMOSAU_ERROR " + (err?.message || err));
  status.error = String(err?.message || err);
  console.log("DEMOSAU_STATUS " + JSON.stringify(status));
  process.exit(1);
}
