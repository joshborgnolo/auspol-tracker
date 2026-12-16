// Extract every polling chart from essentialreport.com.au report + question
// pages into data/essential-report.csv.
//
// Data flow (discovered 2026-08):
//   0. The site sits behind Sucuri CloudProxy, which answers cache misses
//      with a JS-cookie interstitial (and 403s when rate-limiting); getText
//      solves the challenge once per run and retries 403/429 with backoff.
//   1. WP REST API /wp-json/wp/v2/reports lists all reports (99 at discovery,
//      spanning Oct 2021 -> latest; the site was rebuilt in 2021 so earlier
//      waves exist only inside chart history); /wp-json/wp/v2/questions lists
//      ~950 standalone question pages.
//   2. Each report page (/reports/<slug>) holds an accordion of question
//      "cards": card-header text = question title; panels labelled by
//      .btn-question buttons ("Overall", "State", ...) embed Flourish iframes
//      (flo.uri.sh/visualisation/<id>/embed).
//   3. /wp-json/wp/v2/questions lists standalone question pages
//      (essentialreport.com.au/questions/<slug>) which embed Flourish charts
//      directly, some of which never appear on a report page.
//   4. public.flourish.studio/visualisation/<id>/visualisation.json returns
//      the chart spec with the data embedded inline in `data` sheets.
//      Long-running trackers carry their FULL history in one chart (e.g.
//      "Q3. Approval of Scott Morrison" 2019-01 -> 2022-05), so the union of
//      all charts is the complete machine-readable archive.
//
// Two sheet layouts exist (all observed charts are @flourish/line-bar-pie):
//   - time series: row labels are wave dates ("Jan'19", "9-22 Nov", ...),
//     columns are answers -> rows: dimension="", key="", date=row label.
//   - cross-tab (per-wave bars): row labels are items or segments, columns
//     are answers -> rows: dimension from the chart-name "(By ...)" suffix
//     (else "item"), key=row label, date=wave (chart subtitle, else report
//     publish date).
//
// CSV schema mirrors data/resolve-political-monitor.csv exactly
// (dataset,question_id,question,visual,answer,dimension,key,date,value_pct,
// parties) so downstream tooling can treat the archives identically.
//   dataset     slug of the question title (report card title, else chart
//               layout.title)
//   question_id Essential question code from the chart name ("Q3", "E924"),
//               else the flourish visualisation id
//   question    full wording from the chart's layout.header_text (html
//               stripped), else the cleaned chart name
//   visual      report panel / chart-name suffix: "", "By state", "By age"...
//   answer      sheet column header ("Total approve", "NSW", ...)
//   dimension   "(By x)" suffix normalised (state, gender, age,
//               voting_intention, ...); "item" for unsuffixed cross-tabs;
//               "" for time series
//   key         cross-tab row label (item/segment); "" for time series
//   date        ISO date. Month-only labels ("Jan'19") are stored as the
//               first of the month. Labels that don't parse are kept verbatim
//               (upstream formats vary; never guess).
//   value_pct   numeric, parsed from "33%" cells. Cells that are not
//               percentages ("<1%", "-", blanks) are skipped and counted.
//   parties     always empty (schema parity with the Resolve CSV).
//
// Chart-level metadata NOT captured (deliberately, to keep the resolve
// schema): sample-size footer notes (uniformly ~n=1,000-1,100), chart
// colours, card category tags.
//
// Usage: node .build/extract-essential-report.mjs [--check] [--force]
//        node .build/extract-essential-report.mjs --question-index-only [--check]
//
// Automation contract (same as extract-resolve-rpm.mjs):
//   - idempotent: re-running with unchanged upstream data writes nothing and
//     produces byte-identical output; a no-change run skips the write
//   - exit 0 = success; final stdout line is `ESSENTIAL_STATUS {json}`
//   - exit 1 = fetch/parse error; exit 2 = safety guard tripped (merge would
//     shrink the committed row set — re-run with --force after review)
//   - --check computes everything, prints status, never writes
//   - the CSV write is atomic (write to .tmp + rename over it)
//
// Side output: .build/essential-src/report-index.json maps each report's
// publish date to its wave page link. The CSV has no room for URLs, so
// .build/assimilate-essential-vi.mjs resolves a new tracker row's
// `releaseUrl` against that index instead. A second sidecar,
// .build/essential-src/question-index.json, records standalone question posts
// newer than the latest report, with the dataset/question_id keys observed in
// their own extracted Flourish rows. --question-index-only refreshes just that
// sidecar from those pages; it never writes the vote CSV or site fingerprint.
//
// PREFLIGHT (2026-09-22): the full crawl (~1,050 WordPress pages + every
// Flourish chart, ~10 minutes, and 10 minutes holding the serialised
// writers queue — what got np-score cancelled) runs only when there is a
// reason to. The two REST listings the crawl starts from carry `modified`
// for every report and question page; their (id, modified) pairs are
// hashed into .build/essential-src/site-fingerprint.json (committed by the
// wrapper). A run whose fingerprint matches the saved one SKIPS the crawl —
// unless the newest report post is under RECENT_REPORT_DAYS old, because a
// report page can be published before its Flourish charts carry the wave,
// and `modified` on the post would not move when the chart data does.
// --force always crawls. A skipped run still refreshes the report index
// and reports latest_report_date, which the skip-confirm agent needs, and
// says `crawl: "skipped"` in its status.
//
// INCREMENTAL CRAWL (2026-10-05): the fingerprint also keeps every page's
// `modified`, so a run with a reason to crawl re-reads only the pages whose
// stamp moved plus the reports inside RECENT_REPORT_DAYS (whose Flourish
// charts can fill after the post) — the merge below is a union with the
// existing CSV, so rows from pages not re-read stay as they were. Until
// then nearly every run was a full ~10-minute crawl (one question page's
// `modified` moving was enough), holding the serialised writers queue and
// getting RedBridge's runs cancelled behind it. A full crawl still runs on
// --force, with no per-page record, or when the last one is FULL_EVERY_DAYS
// old — the net for a chart updated in Flourish on a page whose `modified`
// never moved. Status: crawl "full" | "incremental" | "skipped".
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { shouldCrawlReport } from "./essential-series.mjs";

const argv = process.argv.slice(2);
const CHECK = argv.includes("--check");
const FORCE = argv.includes("--force");
const QUESTION_INDEX_ONLY = argv.includes("--question-index-only");
const OUT = "data/essential-report.csv";
const FINGERPRINT = ".build/essential-src/site-fingerprint.json";
const QUESTION_INDEX = process.env.ESSENTIAL_QUESTION_INDEX_OUT || ".build/essential-src/question-index.json";
const RECENT_REPORT_DAYS = 3; // always crawl this long after a new report post
const FULL_EVERY_DAYS = 7;    // a full crawl at least this often (see INCREMENTAL CRAWL)
const FETCH_TIMEOUT_MS = 30_000;
const FETCH_TRIES = 24;     // generous: sucuri throttles bursts, we wait it out
// ...but a 403/429 that outlasts this is a wall, not a burst throttle. On
// 15–18 Sep 2026 the site refused GitHub's runners outright and every run
// spent ~18 minutes (24 tries, 4s × attempt) before failing; five minutes
// still rides out a burst (11 retries) and the failure — "HTTP 403" —
// reads as transient to classify-failure.mjs, so the next slot retries.
const REFUSED_GIVE_UP_MS = 5 * 60_000;
const CONCURRENCY = 3;      // wordpress pages
const PAGE_MIN_GAP_MS = 350; // per-worker gap between wordpress page fetches
const FLOURISH_CONCURRENCY = 8; // flourish cdn reads
// 2026-09-15: Sucuri started hard-403ing the old identifying UA
// ("Mozilla/5.0 (compatible; auspol-tracker data collector; +...)" got an
// "Access Denied" block page, no challenge marker) while the plain
// canonical tracker UA from extract-common.mjs passes — adopt that string.
const H = { "user-agent": "Mozilla/5.0 (auspol-tracker data update)" };

// The site sits behind Sucuri CloudProxy, which answers cache misses with a
// 307 interstitial whose inline script sets a `sucuri_cloudproxy_uuid_*`
// cookie and reloads (a browser silently passes). We solve the challenge
// once per run and send the cookie on subsequent requests.
let sucuriCookie = "";
let sucuriSolving = null;
async function sucuriSolve(body, u) {
  const m = body.match(/S='([A-Za-z0-9+/=]+)'/);
  if (!m) throw new Error(`sucuri interstitial at ${u} but no challenge payload`);
  const code = Buffer.from(m[1], "base64").toString("utf8");
  // The decoded payload is REMOTE JavaScript, so never eval it in this
  // process: under the old new Function(...) runner it could read
  // process.env (tokens in CI) or exfiltrate over the network. Run it in a
  // dedicated vm realm instead — the realm gets fresh ECMAScript intrinsics
  // but no process/require/Buffer/fetch — with only the three host objects
  // the challenge legitimately touches. 1s timeout caps a hostile (or
  // newly-broken) payload that loops forever.
  let pair = "";
  const doc = {};
  Object.defineProperty(doc, "cookie", {
    set(v) { if (!pair) pair = String(v).split(";")[0]; },
    get() { return ""; },
  });
  const ctx = vm.createContext({
    document: doc,
    location: { reload() {} },
    // atob/btoa are pure string functions the payload may use; Buffer is
    // deliberately NOT provided — a payload reaching for it is not a cookie
    // challenge.
    atob: (s) => Buffer.from(String(s), "base64").toString("binary"),
    btoa: (s) => Buffer.from(String(s), "binary").toString("base64"),
  });
  vm.runInContext("globalThis.window = globalThis", ctx);
  try {
    vm.runInContext(code, ctx, { timeout: 1000 });
  } catch (err) {
    throw new Error(`sucuri challenge at ${u} failed to execute in the sandbox: ${err.message}`);
  }
  if (!pair.startsWith("sucuri_cloudproxy_")) throw new Error(`sucuri challenge at ${u} solved to unexpected cookie: ${pair.slice(0, 60)}`);
  return pair;
}

const retryable = (msg) => !/HTTP (4(?!03|29)\d\d)/.test(msg); // 4xx other than 403/429 is fatal

async function getText(u) {
  const started = Date.now();
  for (let attempt = 1, sucuriTries = 0; ; attempt++) {
    try {
      const res = await fetch(u, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: sucuriCookie ? { ...H, cookie: sucuriCookie } : H,
      });
      if (res.status === 403 || res.status === 429) {
        // Sucuri rate-limiting: drop back, discard the (possibly stale) cookie
        // so a fresh challenge gets solved next pass, and wait longer.
        sucuriCookie = ""; sucuriSolving = null;
        if (attempt >= FETCH_TRIES) throw new Error(`HTTP ${res.status}`);
        if (Date.now() - started + 4000 * attempt > REFUSED_GIVE_UP_MS) {
          const e = new Error(`HTTP ${res.status} (still refused after ${Math.round((Date.now() - started) / 1000)}s)`);
          e.giveUp = true; // past the catch below without another retry
          throw e;
        }
        await new Promise((r) => setTimeout(r, 4000 * attempt));
        continue;
      }
      const text = await res.text();
      if (text.includes("sucuri_cloudproxy_js")) {
        if (++sucuriTries > 3) throw new Error(`sucuri challenge keeps recurring at ${u}`);
        // Solve in series: concurrent fetches share the one challenge solve.
        sucuriSolving ??= sucuriSolve(text, u)
          .then((pair) => { sucuriCookie = pair; console.log(`sucuri: challenge solved (${pair.split("=")[0]})`); })
          .finally(() => { sucuriSolving = null; });
        await sucuriSolving;
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { text, headers: res.headers };
    } catch (err) {
      if (attempt >= FETCH_TRIES || err.giveUp || !retryable(err.message)) throw new Error(`fetch ${u} failed after ${attempt} tries: ${err.message}`);
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
}

// Run tasks over items with a fixed-size pool. With minGapMs set, each worker
// also waits that long between its tasks (politeness pacing).
async function pool(items, size, fn, minGapMs = 0) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
      if (minGapMs && next < items.length) await new Promise((r) => setTimeout(r, minGapMs));
    }
  }));
  return out;
}

// ---------------------------------------------------------------- site crawl

async function listPosts(type) {
  const all = [];
  for (let page = 1; ; page++) {
    const { text, headers } = await getText(`https://essentialreport.com.au/wp-json/wp/v2/${type}?per_page=100&page=${page}&_fields=id,date,modified,link,title`);
    all.push(...JSON.parse(text));
    if (page >= Number(headers.get("x-wp-totalpages") || 1)) return all;
  }
}

// Report pages: question cards with labelled panels, each panel holding one
// or more flourish embeds. Question pages: bare embeds.
function parseReportPage(html, report) {
  const out = [];
  out.skipped = 0;
  const cards = html.split(/<div class="card report-list"/).slice(1);
  for (const cardHtml of cards) {
    const head = cardHtml.match(/<a class="collapsed card-link"[^>]*>([\s\S]*?)<\/a>/);
    const title = head ? clean(head[1]).replace(/<[^>]*>/g, "").trim() : "";
    const labels = new Map();
    for (const m of cardHtml.matchAll(/<div class="btn btn-question[^"]*" data-q="(\d+)">([^<]*)<\/div>/g)) labels.set(m[1], clean(m[2]));
    const content = [...cardHtml.matchAll(/<div class="question-show[^"]*" data-q="(\d+)">([\s\S]*?)(?=<div class="question-show|<\/div>\s*<\/div>\s*<\/div>\s*<\/div>|$)/g)];
    const ids = [...new Set([...cardHtml.matchAll(/visualisation\/(\d+)/g)].map(m => +m[1]))];
      if (!ids.length) { out.skipped++; continue; }
    // Iframes live in question-show panels; panel ordering aligns with the
    // button ordering, so pair each ids group with its label by data-q.
    const idsByPanel = new Map();
    for (const m of content) idsByPanel.set(m[1], [...new Set([...m[2].matchAll(/visualisation\/(\d+)/g)].map(x => +x[1]))]);
    for (const id of ids) {
      let label = "";
      for (const [q, qids] of idsByPanel) if (qids.includes(id)) { label = labels.get(q) || ""; break; }
      out.push({ id, cardTitle: title, panel: label, reportDate: report.date, reportLink: report.link });
    }
  }
  return { cards: out, anyEmbed: /visualisation\/\d+/.test(html) };
}

function parseQuestionPage(html, report) {
  const ids = [...new Set([...html.matchAll(/visualisation\/(\d+)/g)].map(m => +m[1]))];
  return ids.map(id => ({ id, cardTitle: "", panel: "", reportDate: report.date, reportLink: report.link }));
}

// ------------------------------------------------------------------- flourishes

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const stripTags = (s) => clean(s.replace(/<[^>]*>/g, ""));

const slug = (s) => clean(s.toLowerCase()
  .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
  .replace(/&amp;/g, " and ").replace(/&[^;]+;/g, " ")
  .replace(/['"]/g, ""))
  .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

// "Q3. Approval of Scott Morrison" / "E924 - Using a scale of..." -> code
const parseName = (name) => {
  const s = clean(stripTags(name).replace(/^copy of /i, ""));
  const m = s.match(/^([A-Z]{0,3}\d+[a-zA-Z]?)[\.-]\s*(.*)$/);
  if (m) return { code: m[1], rest: m[2] };
  return { code: "", rest: s };
};

const SUFFIX = /\((by [^)]+)\)\s*$/i;
const dimensions = (suffix) => {
  const key = suffix.toLowerCase().replace(/\s+/g, "_");
  return { voting_intention: "voting_intention" }[key] || key;
};

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

// Wave labels observed in sheets/subtitles: "Jan'19", "Apr’21", "July'26",
// "18-May-22", "9 June 2021", "9-22 Nov", "Nov 9-22", "1-7 Aug'22". Returns
// ISO (month-only -> first of month) or the label verbatim when it cannot be
// resolved to a full date.
function waveDate(label) {
  const s = clean(String(label ?? "").replace(/[\u2018\u2019]/g, "'").replace(/(\d+)(?:st|nd|rd|th)/gi, "$1"));
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return s;
  // "18-May-22" / "9 June 2021" — day-precision wave labels.
  m = s.match(/^(\d{1,2})\s*[-\u2013]\s*([A-Za-z]{3,})\.?\s*[-\u2013]?\s*'?(\d{2,4})$/);
  if (m && MONTHS[m[2].slice(0, 3).toLowerCase()]) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return `${y}-${String(MONTHS[m[2].slice(0, 3).toLowerCase()]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
  }
  m = s.match(/^([A-Za-z]+)\.?\s*'?(\d{2,4})$/);
  if (m && MONTHS[m[1].slice(0, 3).toLowerCase()]) {
    const y = m[2].length === 2 ? 2000 + +m[2] : +m[2];
    return `${y}-${String(MONTHS[m[1].slice(0, 3).toLowerCase()]).padStart(2, "0")}-01`;
  }
  // "9-22 Nov", "Nov 9-22", "1-7 Aug 2022", "7-13 Jul'26": use the range end.
  m = s.match(/^(\d{1,2})\s*[-–]\s*(\d{1,2})\s+([A-Za-z]+)\.?\s*'?(\d{2,4})?$/) ||
      s.match(/^([A-Za-z]+)\.?\s+(\d{1,2})\s*[-–]\s*(\d{1,2})\s*'?(\d{2,4})?$/);
  if (m) {
    const [a, b, c, d] = m.slice(1);
    const month = MONTHS[(isNaN(+a) ? a : c).slice(0, 3).toLowerCase()];
    const day = isNaN(+a) ? c : b;
    if (month) {
      const yr = d ? (d.length === 2 ? 2000 + +d : +d) : null;
      if (yr) return `${yr}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  m = s.match(/^(\d{1,2})\s+([A-Za-z]+)\.?\s*'?(\d{2,4})?$/);
  if (m && MONTHS[m[2].slice(0, 3).toLowerCase()] && m[3]) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return `${y}-${String(MONTHS[m[2].slice(0, 3).toLowerCase()]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
  }
  return s;
}

const num = (v) => {
  const n = parseFloat(String(v ?? "").replace(/[%\s]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : "";
};

const csvCell = (x) => {
  const s = String(x ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const ROW_KEYS = ["dataset", "question_id", "question", "visual", "answer", "dimension", "key", "date", "value_pct", "parties"];
const rowToLine = (r) => ROW_KEYS.map(k => csvCell(r[k] ?? "")).join(",");
const parseLine = (line) => {
  const cells = [];
  let cell = "", inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQ) {
      if (c === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') inQ = false;
      else cell += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { cells.push(cell); cell = ""; }
    else cell += c;
  }
  cells.push(cell);
  return Object.fromEntries(cells.map((v, i) => [ROW_KEYS[i], v]));
};

// A sheet row label "looks like a date" if waveDate resolves it to ISO.
const isIsoDateRow = (label) => /^\d{4}-\d{2}-\d{2}$/.test(waveDate(label));

const counters = { nonNumericCells: 0, verbatimDates: new Set(), emptySheets: 0, charts: 0, cards: 0 };

function rowsFromChart(viz, card) {
  const { code, rest } = parseName(viz.name || "");
  const sfx = (viz.name || "").match(SUFFIX)?.[1] || "";
  const visual = card.panel || (sfx ? sfx[0].toUpperCase() + sfx.slice(1) : "");
  const dimension = sfx ? dimensions(sfx.toLowerCase().trim().replace(/^by\s+/, "")) : "";
  const dataset = slug(card.cardTitle || viz.layout?.title || rest);
  const question = stripTags(viz.layout?.header_text || "") || rest;
  const question_id = code || String(card.id);
  const reportDate = card.reportDate ? card.reportDate.slice(0, 10) : "";
  const subDate = viz.layout?.subtitle ? waveDate(stripTags(viz.layout.subtitle)) : "";
  const fallbackDate = /^\d{4}-\d{2}-\d{2}$/.test(subDate) ? subDate : reportDate;
  const rows = [];
  const sheets = Object.entries(viz.data || {}).filter(([, v]) => Array.isArray(v) && v.length > 1);
  if (!sheets.length) { counters.emptySheets++; return rows; }
  counters.charts++;
  for (const [, sheet] of sheets) {
    const header = sheet[0].map(h => clean(h));
    for (const row of sheet.slice(1)) {
      const label = clean(row[0]);
      if (!label) continue;
      const dated = isIsoDateRow(label);
      const date = dated ? waveDate(label) : fallbackDate;
      const dim = dated ? (dimension || "") : (dimension || "item");
      const key = dated ? "" : label;
      if (dated && date === label) counters.verbatimDates.add(label);
      for (let c = 1; c < header.length; c++) {
        const answer = header[c];
        if (!answer) continue;
        const value = num(row[c]);
        if (value === "") { if (clean(row[c]) !== "" && clean(row[c]) !== "0%") counters.nonNumericCells++; continue; }
        rows.push({ dataset, question_id, question, visual, answer, dimension: dim, key, date, value_pct: value, parties: "" });
      }
    }
  }
  return rows;
}

/* Report index for the assimilator: publish date -> wave page link. A
   companion of the CSV rather than a column in it (the CSV schema stays
   byte-compatible with the Resolve one), written whenever the index drifts
   rather than only when the CSV did — a renamed slug otherwise never lands.
   Raw `modified` isn't in the index, so date+link pairs are the comparison;
   that's all the assimilator consumes. Needs only the listing, so it runs
   before the crawl decision. */
function writeReportIndex(reports) {
  const INDEX = ".build/essential-src/report-index.json";
  const indexJson = JSON.stringify(
    Object.fromEntries(
      reports.map((r) => [r.date.slice(0, 10), r.link]).sort(([a], [b]) => a[0].localeCompare(b[0])),
    ),
    null, 2,
  ) + "\n";
  const indexChanged = !existsSync(INDEX) || readFileSync(INDEX, "utf8") !== indexJson;
  if (CHECK) {
    if (indexChanged) console.log(`--check: ${INDEX} would be updated`);
  } else if (indexChanged) {
    mkdirSync(".build/essential-src", { recursive: true });
    writeFileSync(INDEX + ".tmp", indexJson);
    renameSync(INDEX + ".tmp", INDEX);
    console.log(`updated ${INDEX}: ${reports.length} reports`);
  } else console.log(`no change: ${INDEX} unchanged (${reports.length} reports)`);
}

/* Question-only releases need the same provenance as report releases, but a
   WordPress title is NOT a dataset id (December 2026's "Concerns in 2027"
   holds the E1213 battery). Build each anchor from the chart rows actually
   extracted from that post: its WP identity/date/link/title plus every exact
   CSV dataset and question_id observed. No figure values enter the index. */
export function questionAnchorFromRows(post, rows) {
  if (!Number.isInteger(post?.id) || !/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(post?.date || "") || !post?.link)
    throw new Error(`question post has incomplete anchor metadata: ${JSON.stringify({ id: post?.id, date: post?.date, link: post?.link })}`);
  const datasets = new Map();
  for (const r of rows) {
    if (!r.dataset || !r.question_id) throw new Error(`question post ${post.id} produced a row without dataset/question_id`);
    let qids = datasets.get(r.dataset);
    if (!qids) datasets.set(r.dataset, (qids = new Set()));
    qids.add(String(r.question_id));
  }
  if (!datasets.size) throw new Error(`question post ${post.id} produced no extracted rows`);
  return {
    id: post.id,
    date: post.date.slice(0, 10),
    modified: post.modified || null,
    link: post.link,
    title: stripTags(post.title?.rendered ?? post.title ?? ""),
    datasets: [...datasets].map(([dataset, qids]) => ({ dataset, questionIds: [...qids].sort() }))
      .sort((a, b) => a.dataset.localeCompare(b.dataset)),
  };
}

export function questionPostsNeedingAnchor(questions, latestReport) {
  const reportDay = latestReport?.date?.slice(0, 10) || "";
  // A question-only release and the full report can share a publication day.
  // Keep the question's own anchors for its own datasets: the later wave's
  // report is not evidence for them, and excluding same-day posts erases all
  // ten December anchors when the December report catches up.
  return questions.filter((q) => q.date?.slice(0, 10) >= reportDay)
    .sort((a, b) => a.id - b.id);
}

function questionIndexJson(records, latestReport) {
  return JSON.stringify({
    latestReportDate: latestReport?.date?.slice(0, 10) || null,
    questionPosts: records,
  }, null, 2) + "\n";
}

function writeQuestionIndex(records, latestReport) {
  const json = questionIndexJson(records, latestReport);
  const changed = !existsSync(QUESTION_INDEX) || readFileSync(QUESTION_INDEX, "utf8") !== json;
  if (CHECK) {
    console.log(`--check: ${QUESTION_INDEX} ${changed ? "would be updated" : "is already up to date"} (${records.length} question posts)`);
  } else if (changed) {
    mkdirSync(".build/essential-src", { recursive: true });
    writeFileSync(QUESTION_INDEX + ".tmp", json);
    renameSync(QUESTION_INDEX + ".tmp", QUESTION_INDEX);
    console.log(`updated ${QUESTION_INDEX}: ${records.length} question posts`);
  } else console.log(`no change: ${QUESTION_INDEX} unchanged (${records.length} question posts)`);
  return { changed, datasets: records.reduce((n, r) => n + r.datasets.length, 0) };
}

function preservedQuestionAnchors(posts, rowsByPost) {
  let previous = [];
  try { previous = JSON.parse(readFileSync(QUESTION_INDEX, "utf8")).questionPosts || []; } catch { /* first index */ }
  const oldById = new Map(previous.map((p) => [p.id, p]));
  return posts.map((q) => {
    if (rowsByPost.has(q.id)) return questionAnchorFromRows(q, rowsByPost.get(q.id));
    const old = oldById.get(q.id);
    // An unchanged post keeps its extracted evidence through an incremental
    // crawl. A moved post with no fresh rows is omitted: never stale-proof it.
    if (old && old.modified === q.modified && old.link === q.link) return old;
    console.warn(`question anchor unavailable for q${q.id}; it will fail closed in the one-offs builder`);
    return null;
  }).filter(Boolean);
}

async function extractedRowsForQuestion(post) {
  const { text } = await getText(post.link);
  const cards = parseQuestionPage(text, post);
  const rows = [];
  await pool(cards, FLOURISH_CONCURRENCY, async (card) => {
    const { text: spec } = await getText(`https://public.flourish.studio/visualisation/${card.id}/visualisation.json`);
    rows.push(...rowsFromChart(JSON.parse(spec), card));
  });
  return rows;
}

// Newest report post by publish date — the skip-confirm agent
// (.build/essential-confirm-skip.mjs) reads this as positive evidence that
// the index was fetched and holds no release newer than a skipped slot.
function latestReportOf(reports) {
  const latest = reports.reduce((a, r) => (a && Date.parse(a.date) > Date.parse(r.date) ? a : r), null);
  return latest ? { date: latest.date, title: stripTags(latest.title?.rendered ?? latest.title ?? "") } : null;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
try {
  const [reports, questions] = await Promise.all([listPosts("reports"), listPosts("questions")]);
  console.log(`site: ${reports.length} reports, ${questions.length} question pages`);
  writeReportIndex(reports);
  const latestReport = latestReportOf(reports);
  const anchorPosts = questionPostsNeedingAnchor(questions, latestReport);

  // Focused, ordinary extraction for a question-only release: read only the
  // posts after the newest report and their own Flourish specs, then stop.
  // A run without --check may write the sidecar, but never the vote CSV or
  // site fingerprint; there is no synthetic report/poll wave behind it.
  if (QUESTION_INDEX_ONLY) {
    console.log(`question index: ${anchorPosts.length} post(s) after newest report ${latestReport?.date || "none"}`);
    const rowsByPost = new Map();
    await pool(anchorPosts, CONCURRENCY, async (q) => {
      rowsByPost.set(q.id, await extractedRowsForQuestion(q));
    }, PAGE_MIN_GAP_MS);
    const records = anchorPosts.map((q) => questionAnchorFromRows(q, rowsByPost.get(q.id)));
    const indexResult = writeQuestionIndex(records, latestReport);
    console.log(`ESSENTIAL_STATUS ${JSON.stringify({ changed: indexResult.changed && !CHECK, check: CHECK, crawl: "question-index", question_posts: records.length, anchor_datasets: indexResult.datasets, latest_report_date: latestReport?.date || null })}`);
    process.exit(0);
  }

  // ---- preflight: is there any reason to crawl? -------------------------
  const fingerprint = createHash("sha256").update(JSON.stringify({
    reports: reports.map((r) => [r.id, r.modified]).sort((a, b) => a[0] - b[0]),
    questions: questions.map((q) => [q.id, q.modified]).sort((a, b) => a[0] - b[0]),
  })).digest("hex");
  const saved = existsSync(FINGERPRINT) ? JSON.parse(readFileSync(FINGERPRINT, "utf8")) : null;
  const latestAgeDays = latestReport ? (Date.now() - Date.parse(latestReport.date)) / 86400000 : Infinity;
  const pagesNow = Object.fromEntries([...reports.map((r) => [`r${r.id}`, r.modified]), ...questions.map((q) => [`q${q.id}`, q.modified])]);
  const fullAgeDays = saved?.fullAt ? (Date.now() - Date.parse(saved.fullAt)) / 86400000 : Infinity;
  const reason = FORCE ? "--force"
    : !existsSync(OUT) ? "no CSV yet"
    : !saved ? "no saved fingerprint"
    : saved.fingerprint !== fingerprint ? "site listing changed (a post added or modified)"
    : latestAgeDays <= RECENT_REPORT_DAYS ? `newest report is ${latestAgeDays.toFixed(1)}d old (release window)`
    : null;
  if (!reason) {
    const existingCount = readFileSync(OUT, "utf8").trim().split("\n").length - 1;
    console.log(`preflight: site listing unchanged since ${saved.at} and newest report ${latestAgeDays.toFixed(1)}d old — crawl skipped`);
    console.log(`ESSENTIAL_STATUS ${JSON.stringify({
      changed: false,
      check: CHECK,
      crawl: "skipped",
      reports: reports.length,
      question_pages: questions.length,
      rows_kept: existingCount,
      rows_total: existingCount,
      new_dates: [],
      warnings: [],
      fingerprint_at: saved.at,
      latest_report_date: latestReport ? latestReport.date : null,
      latest_report_title: latestReport ? latestReport.title : null,
    })}`);
    process.exit(0);
  }
  // Which pages: all of them, or only those that moved (see INCREMENTAL CRAWL).
  const fullWhy = FORCE ? "--force" : !existsSync(OUT) ? "no CSV yet" : !saved?.pages ? "no per-page record yet"
    : fullAgeDays > FULL_EVERY_DAYS ? `last full crawl ${Number.isFinite(fullAgeDays) ? fullAgeDays.toFixed(1) + "d" : "never"} ago` : null;
  const recent = (r) => (Date.now() - Date.parse(r.date)) / 86400000 <= RECENT_REPORT_DAYS;
  const crawlReports = fullWhy ? reports : reports.filter((r) => shouldCrawlReport(r, saved.pages, recent));
  const crawlQuestions = fullWhy ? questions : questions.filter((q) => saved.pages[`q${q.id}`] !== q.modified);
  const mode = fullWhy ? "full" : "incremental";
  console.log(`preflight: crawling — ${reason}; ${mode}${fullWhy ? ` (${fullWhy})` : ""}: ${crawlReports.length}/${reports.length} reports, ${crawlQuestions.length}/${questions.length} question pages`);

  // Crawl report pages (card structure) and question pages (bare embeds).
  // Individual page failures are tolerated (logged + counted in the status);
  // losing fresh rows would trip the merge-shrink guard on write.
  const reportCards = [];
  const zeroCard = [];
  const zeroCardEmbed = []; // zero-card pages that DID carry embeds — extraction gap
  const failedPages = [];
  const reportResults = await pool(crawlReports, CONCURRENCY, async (r) => {
    try {
      const { text } = await getText(r.link);
      return { report: r, parsed: parseReportPage(text, r) };
    } catch (err) {
      failedPages.push(`${r.link} (${err.message.split(":").pop().trim()})`);
      return { report: r, parsed: { cards: [], anyEmbed: false } };
    }
  }, PAGE_MIN_GAP_MS);
  const cardHistogram = new Map();
  for (const { report, parsed } of reportResults) {
    cardHistogram.set(parsed.cards.length, (cardHistogram.get(parsed.cards.length) || 0) + 1);
    if (parsed.cards.length === 0) {
      zeroCard.push(report.link);
      if (parsed.anyEmbed) zeroCardEmbed.push(report.link);
    }
    reportCards.push(...parsed.cards);
  }
  console.log("cards per report:", [...cardHistogram.entries()].sort((a, b) => a[0] - b[0]).map(([n, c]) => `${n}x${c}`).join(" "));
  if (zeroCard.length) console.warn(`reports with no parsed cards (${zeroCard.length}): ${zeroCard.join(" ; ")}`);
  const qCards = [];
  await pool(crawlQuestions, CONCURRENCY, async (q) => {
    try {
      const { text } = await getText(q.link);
      qCards.push(...parseQuestionPage(text, q));
    } catch (err) {
      failedPages.push(`${q.link} (${err.message.split(":").pop().trim()})`);
    }
  }, PAGE_MIN_GAP_MS);
  if (failedPages.length) console.warn(`failed pages (${failedPages.length}): ${failedPages.slice(0, 10).join(" ; ")}${failedPages.length > 10 ? " ..." : ""}`);

  const byId = new Map();
  for (const c of [...reportCards, ...qCards]) {
    if (!byId.has(c.id)) byId.set(c.id, c);
  }
  const cards = [...byId.values()];
  console.log(`embeds: ${reportCards.length} report-panel, ${qCards.length} question-page, ${cards.length} unique`);

  const failedFlourishes = [];
  const flourishes = (await pool(cards, FLOURISH_CONCURRENCY, async (c) => {
    try {
      const { text } = await getText(`https://public.flourish.studio/visualisation/${c.id}/visualisation.json`);
      return { card: c, viz: JSON.parse(text) };
    } catch (err) {
      failedFlourishes.push(`${c.id} (${err.message.split(":").pop().trim().slice(0, 80)})`);
      return null;
    }
  })).filter(Boolean);
  if (failedFlourishes.length) console.warn(`failed flourishes (${failedFlourishes.length}): ${failedFlourishes.slice(0, 10).join(" ; ")}${failedFlourishes.length > 10 ? " ..." : ""}`);

  const rowsOut = [];
  const questionRowsByPost = new Map();
  const anchorPostByLink = new Map(anchorPosts.map((q) => [q.link, q]));
  for (const { card, viz } of flourishes) {
    const rows = rowsFromChart(viz, card);
    rowsOut.push(...rows);
    const q = anchorPostByLink.get(card.reportLink);
    if (q) {
      let qr = questionRowsByPost.get(q.id);
      if (!qr) questionRowsByPost.set(q.id, (qr = []));
      qr.push(...rows);
    }
  }
  const questionAnchors = preservedQuestionAnchors(anchorPosts, questionRowsByPost);
  const anchorDatasets = writeQuestionIndex(questionAnchors, latestReport).datasets;

  // Merge: existing CSV rows (previous extractions) stay on top, new beneath.
  const header = ROW_KEYS.join(",");
  const existing = existsSync(OUT) ? readFileSync(OUT, "utf8").trim().split("\n") : [];
  const existingBody = existing[0] && existing[0].startsWith("dataset,") ? existing.slice(1) : [];
  const existingRows = existingBody.filter(Boolean).map(parseLine);

  const seen = new Set();
  const merged = [];
  for (const r of [...existingRows, ...rowsOut]) {
    const line = rowToLine(r);
    if (seen.has(line)) continue;
    seen.add(line);
    merged.push(r);
  }

  const output = [header, ...merged.map(rowToLine)].join("\n") + "\n";
  const previous = existsSync(OUT) ? readFileSync(OUT, "utf8") : null;
  const changed = previous !== output;

  if (changed && merged.length < existingRows.length && !FORCE) {
    console.error(`ESSENTIAL_GUARD merge would shrink ${OUT}: ${existingRows.length} -> ${merged.length} rows. Aborting (re-run with --force after review).`);
    process.exit(2);
  }

  if (CHECK) console.log(`--check: ${OUT} ${changed ? "would be updated" : "is already up to date"}`);
  else if (changed) {
    writeFileSync(OUT + ".tmp", output);
    renameSync(OUT + ".tmp", OUT);
    console.log(`updated ${OUT}: kept ${existingRows.length} existing rows, added ${rowsOut.length}, wrote ${merged.length} total (${existingRows.length + rowsOut.length - merged.length} dupes)`);
  } else console.log(`no change: ${OUT} unchanged (${merged.length} rows)`);

  const dates = [...new Set(rowsOut.map(r => r.date).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
  console.log(`datasets: ${new Set(rowsOut.map(r => r.dataset)).size} | charts: ${counters.charts} | empty sheets skipped: ${counters.emptySheets} | non-numeric cells skipped: ${counters.nonNumericCells}`);
  console.log(`date labels kept verbatim (unparseable): ${counters.verbatimDates.size ? [...counters.verbatimDates].slice(0, 20).join("; ") : "none"}`);
  console.log("fresh dates:", dates[0], "->", dates.at(-1));

  // The crawl ran against this listing: remember it, so the next run can
  // skip unless something on the site moves. Not on --check (never writes)
  // and not after a run that lost pages — a partial crawl must not stamp
  // the site as fully read.
  if (!CHECK && !failedPages.length && !failedFlourishes.length) {
    mkdirSync(".build/essential-src", { recursive: true });
    const at = new Date().toISOString();
    const fpJson = JSON.stringify({ fingerprint, at, reports: reports.length, questions: questions.length, newest_report: latestReport?.date ?? null,
      fullAt: mode === "full" ? at : saved?.fullAt ?? null, pages: pagesNow }, null, 2) + "\n";
    if (!saved || saved.fingerprint !== fingerprint || mode === "full") {
      writeFileSync(FINGERPRINT + ".tmp", fpJson);
      renameSync(FINGERPRINT + ".tmp", FINGERPRINT);
      console.log(`updated ${FINGERPRINT}`);
    }
  }

  // Wrapper warn→fatal surfaces (see .build/status-warn.mjs). A zero-card
  // report only warns when the page carried embeds — chart-free posts are
  // normal. Failed pages/flourishes stay fetch-time tolerant above but must
  // page: a persistent one means a wave is being missed silently.
  const cap = (list) => list.slice(0, 5).join(" ; ") + (list.length > 5 ? ` … +${list.length - 5} more` : "");
  const warnings = [];
  if (zeroCardEmbed.length) warnings.push(`${zeroCardEmbed.length} report page(s) parsed zero cards despite embeds (extraction gap): ${cap(zeroCardEmbed)}`);
  if (failedPages.length) warnings.push(`${failedPages.length} page(s) failed to load this crawl: ${cap(failedPages)}`);
  if (failedFlourishes.length) warnings.push(`${failedFlourishes.length} flourish visualisation(s) failed to load: ${cap(failedFlourishes)}`);

  console.log(`ESSENTIAL_STATUS ${JSON.stringify({
    changed: changed && !CHECK,
    check: CHECK,
    crawl: mode,
    crawl_reason: reason + (fullWhy ? ` (full: ${fullWhy})` : ""),
    pages_crawled: crawlReports.length + crawlQuestions.length,
    reports: reports.length,
    question_pages: questions.length,
    failed_pages: failedPages.length,
    failed_flourishes: failedFlourishes.length,
    warnings,
    charts: counters.charts,
    rows_kept: existingRows.length,
    rows_fresh: rowsOut.length,
    rows_total: merged.length,
    datasets: new Set(rowsOut.map(r => r.dataset)).size,
    question_anchors: questionAnchors.length,
    anchor_datasets: anchorDatasets,
    non_numeric_skipped: counters.nonNumericCells,
    verbatim_dates: counters.verbatimDates.size,
    new_dates: previous === null ? dates : dates.filter(d => !existingBody.some(l => l.includes(`,${d},`))),
    latest_report_date: latestReport ? latestReport.date : null,
    latest_report_title: latestReport ? latestReport.title : null,
  })}`);
} catch (err) {
  console.error(`ESSENTIAL_ERROR ${err.message}`);
  process.exit(1);
}
}
