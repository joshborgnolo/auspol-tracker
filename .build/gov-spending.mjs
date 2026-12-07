/* gov-spending.mjs – builds data/gov-spending.json, behind the spending chart on Dawn's economy page.
   Never hand-entered. All from the IMF's DataMapper API (imf.org/external/datamapper/api/v1):
     long   – Australia's government expenditure as a % of GDP, yearly from 1901 (indicator `exp`,
              Public Finances in Modern History). What it counts changes: between 1959 and 1960 it
              nearly doubles (11.2% to 21.8%) with no matching change in what governments did, so
              the chart draws the years before SPEND_BREAK apart from those after. Its later years
              don't match the Fiscal Monitor's either (about six points higher in 1990).
     recent – general government total expenditure, % of GDP, every OECD member and the IMF's
              advanced economies, yearly from 1990 where they have it (Fiscal Monitor,
              G_X_G01_GDP_PT): every level of government, one definition throughout.
     federal – the Australian Government's own general government sector payments, % of GDP, by
              financial year from 1970–71 (Treasury's historical table "receipts, payments, net
              Future Fund earnings and underlying cash balance", in the Budget, the Final Budget
              Outcome and MYEFO: see mergeFederal), its estimates included, from `est`; `by` names
              the outlook (budget or myefo). A year is the financial year's end: 2026 is 2025–26.
              It is cash, not the accrual expenses the ABS's finance statistics count.
   recent runs on past the present: the IMF's figures from its vintage's own year are projections
   (`projectFrom`, the year its file was last changed), drawn dashed for Australia; the other
   countries stop at the year before.
   Every series is { from, v }: its first year and a value for every year after it, an unbroken run
   to its newest.

   Run by the daily crosstabs pass (.build/crosstabs-updater.sh). The IMF revises whole histories,
   so every run reads them whole and writes only on a change.
   - exit 0 success; last line `GOVSPEND_STATUS {json}`; exit 1 fetch/parse; exit 2 guard
   - Treasury's sites failing leaves the filed federal figures standing, with a warning
   - --check never writes; --fixture-dir <dir> reads exp.json, recent.json, indicators.json,
     budget.xml and, when there, fbo.xml and myefo.xml (each document's word/document.xml) */
import { readFileSync, existsSync, writeFileSync, unlinkSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { TRACKER_UA, FETCH_TRIES, writeAtomic } from "./extract-common.mjs";
import { AREAS } from "./tax-burden.mjs";
import { series, newestYear } from "./public-debt.mjs";

const OUT = "data/gov-spending.json";
const API = "https://www.imf.org/external/datamapper/api/v1/";
export const CODES = { long: "exp", recent: "G_X_G01_GDP_PT" };
export const URLS = { exp: API + CODES.long, recent: API + CODES.recent, indicators: API + "indicators" };
export const AVERAGE = "ADVEC";
export const BUDGET = "https://budget.gov.au/content/bp1/index.htm";
const TABLE = /general government sector receipts, payments/;
export { AREAS };
/* the first year of the long record's wider count: the guard refuses a file where the jump has moved */
export const SPEND_BREAK = 1960;
/* the Budget's estimates run four years on, so its last row is never behind the present */
const STALE_YEARS = { long: 3, recent: 0, federal: 0 };
export const staleSeries = (newest, now = new Date().getUTCFullYear()) => Object.entries(newest).filter(([k, y]) => !y || now - y > STALE_YEARS[k]).map(([k]) => k);

export function guard(next, before, now = new Date().getUTCFullYear()) {
  const bad = [];
  const check = (name, s, was, first, lastBy) => {
    if (!s || !s.v.length) { bad.push(name + ": no figures"); return; }
    if (first && s.from > first) bad.push(`${name}: now starts in ${s.from}`);
    if (lastBy && newestYear(s) < lastBy) bad.push(`${name}: ends in ${newestYear(s)}`);
    if (was && newestYear(s) < newestYear(was)) bad.push(`${name}: ends earlier than before`);
    if (was && s.v.length < was.v.length - 2) bad.push(`${name}: ${s.v.length} years (had ${was.v.length})`);
    if (!s.v.every((v) => v > 0 && v < 100)) bad.push(name + ": a figure out of range");
  };
  check("long AUS", next.long.AUS, before?.long.AUS, 1901, now - 3);
  check("recent AUS", next.recent.AUS, before?.recent.AUS, 1990, now);
  check("recent average", next.recent[AVERAGE], before?.recent[AVERAGE], 2001, now);
  if (Object.keys(next.recent).length < 32) bad.push("recent: only " + Object.keys(next.recent).length + " countries");
  /* the long record's change of count: a jump of half again at SPEND_BREAK and none like it in the
     ten years either side, so a revision that moves or removes it is read before it is drawn */
  const L = next.long.AUS, at = (y) => L && L.v[y - L.from];
  if (L && L.from < SPEND_BREAK) {
    if (!(at(SPEND_BREAK) / at(SPEND_BREAK - 1) > 1.5)) bad.push(`long AUS: no break at ${SPEND_BREAK} (${at(SPEND_BREAK - 1)} to ${at(SPEND_BREAK)})`);
    for (let y = SPEND_BREAK - 10; y <= SPEND_BREAK + 10; y++) if (y !== SPEND_BREAK && at(y) / at(y - 1) > 1.5) { bad.push(`long AUS: another jump in ${y}`); break; }
  }
  const F = next.federal;
  check("federal", F, before?.federal, 1971, now);
  if (F && !["budget", "myefo"].includes(F.by)) bad.push("federal: from " + F.by);
  if (F && !(Number.isInteger(F.est) && F.est > F.from && F.est <= newestYear(F) && F.est >= now - 1 && F.est <= now + 1)) bad.push("federal: estimates from " + F?.est);
  if (F && next.recent.AUS) for (let y = Math.max(F.from, next.recent.AUS.from); y < Math.min(F.est, newestYear(next.recent.AUS)); y++) if (F.v[y - F.from] >= next.recent.AUS.v[y - next.recent.AUS.from]) { bad.push(`federal ${y}: not below all governments`); break; }
  if (!Number.isInteger(next.projectFrom) || next.projectFrom < now - 1 || next.projectFrom > now + 1) bad.push("projectFrom " + next.projectFrom);
  return bad;
}

async function pull(id) {
  const i = process.argv.indexOf("--fixture-dir");
  if (i >= 0) return readFileSync(process.argv[i + 1] + "/" + id + ".json", "utf8");
  let last;
  for (let n = 0; n < FETCH_TRIES; n++) {
    try {
      const res = await fetch(URLS[id], { headers: { "user-agent": TRACKER_UA }, signal: AbortSignal.timeout(90000) });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.text();
    } catch (e) { last = e; await new Promise((r) => setTimeout(r, 5000 * (n + 1))); }
  }
  throw new Error(id + ": " + last.message);
}

/* the statement's Word XML → { from, v, est }: each financial-year row's payments as a % of GDP,
   the seventh cell (year, receipts $m and %, a spacer, payments $m, real growth, payments %) */
export function federalRows(xml) {
  const cells = (row) => [...row.matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)].map((c) => [...c[0].matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((t) => t[1]).join("").replace(/\u00a0/g, " ").trim());
  const at = xml.search(TABLE);
  if (at < 0) throw new Error("no payments table");
  const out = new Map();
  let est = null;
  /* the table and its continuation, until the next table's caption */
  const stop = xml.slice(at + 200).search(/Table\s*(<[^>]+>\s*)*(\d+|[A-Z])\s*(<[^>]+>\s*)*\.\s*(<[^>]+>\s*)*2\b/);
  const body = xml.slice(at, stop < 0 ? undefined : at + 200 + stop);
  for (const r of body.matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)) {
    const c = cells(r[0]), m = /^(\d{4})[–-](\d{2})(\s*\(e\))?$/.exec(c[0] || "");
    if (!m) continue;
    const y = +m[1] + 1, pct = c[6] === "" ? NaN : Number(c[6]);
    if ((+m[1] + 1) % 100 !== +m[2]) throw new Error("not a financial year: " + c[0]);
    if (!Number.isFinite(pct)) throw new Error(c[0] + ": payments % of GDP is " + JSON.stringify(c[6]));
    if (out.has(y)) { if (out.get(y) !== pct) throw new Error(c[0] + " twice"); continue; }
    out.set(y, pct);
    if (m[3] && est == null) est = y;
  }
  const ys = [...out.keys()].sort((a, b) => a - b);
  if (!ys.length) throw new Error("no rows in the payments table");
  for (let i = 1; i < ys.length; i++) if (ys[i] !== ys[i - 1] + 1) throw new Error("a gap after " + ys[i - 1]);
  return { from: ys[0], v: ys.map((y) => out.get(y)), est };
}
const docXml = (buf) => {
  const p = `${tmpdir()}/gov-spending-${process.pid}.docx`;
  writeFileSync(p, buf);
  try { return execFileSync("unzip", ["-p", p, "word/document.xml"], { encoding: "utf8", maxBuffer: 64 << 20 }); } finally { try { unlinkSync(p); } catch { /* best effort */ } }
};
async function get(url) {
  let last;
  for (let n = 0; n < FETCH_TRIES; n++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": TRACKER_UA }, signal: AbortSignal.timeout(90000) });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) { last = e; await new Promise((r) => setTimeout(r, 5000 * (n + 1))); }
  }
  throw new Error(url + ": " + last.message);
}
/* Three Treasury documents carry the same historical table, each newer than the last:
     budget – the Budget (May), Budget Paper No. 1's last statement: actuals to two years back, an
              estimate for the year ending, the budget year and three forward years;
     fbo    – the Final Budget Outcome (September): actuals to the year just ended, no estimates;
     myefo  – the Mid-Year Economic and Fiscal Outlook (December), its last appendix: actuals as the
              FBO's, then the current year and three on, re-estimated.
   releaseKey orders them by release, from what each table holds, so no title or date is read: a
   Budget whose first estimate is year e is for e+1; a MYEFO's first estimate is its own year; an
   FBO's last row is the year it closes, released in the Budget year after. */
const KIND_RANK = { budget: 0, fbo: 1, myefo: 2 };
const lastYear = (d) => d.from + d.v.length - 1;
export function releaseKey(d) {
  if (d.kind === "fbo") { if (d.est != null) throw new Error("an FBO with estimates"); return [lastYear(d) + 1, 1]; }
  if (d.est == null) throw new Error("a " + d.kind + " table without estimates");
  return [d.kind === "budget" ? d.est + 1 : d.est, KIND_RANK[d.kind]];
}
const keyCmp = (a, b) => { const x = releaseKey(a), y = releaseKey(b); return x[0] - y[0] || x[1] - y[1]; };
/* the newest outlook's series (Budget or MYEFO), with the actuals of any Final Budget Outcome
   released after it laid over its years: so from September the year just ended is a result, and the
   estimates start at the year after */
export function mergeFederal(docs) {
  const sorted = [...docs].sort(keyCmp), outlooks = sorted.filter((d) => d.kind !== "fbo");
  if (!outlooks.length) throw new Error("no Budget or MYEFO table");
  const o = outlooks.at(-1), after = sorted.slice(sorted.indexOf(o) + 1).filter((d) => d.kind === "fbo"), fbo = after.at(-1);
  const out = { from: o.from, v: [...o.v], est: o.est, by: o.kind, urls: { outlook: o.url } };
  if (fbo) {
    if (fbo.from > o.from) throw new Error("the FBO starts after the outlook");
    for (let y = fbo.from; y <= lastYear(fbo); y++) out.v[y - out.from] = fbo.v[y - fbo.from];
    out.est = Math.max(out.est, lastYear(fbo) + 1);
    out.urls.outcome = fbo.url;
    for (let k = 0; k < out.v.length; k++) if (out.v[k] == null) throw new Error("a gap after the FBO's years");
  }
  return out;
}
const isDocx = (buf) => buf.subarray(0, 2).equals(Buffer.from("PK"));
const docNum = (u) => +(/\/(?:bp1_bs-)?(\d+)[^/]*\.docx$/.exec(u)?.[1] ?? -1);
/* a set of Word documents, the highest-numbered first (the historical data close each one), until one
   holds the table; null when none does is an error, as the table moved */
async function tableFrom(kind, urls) {
  for (const url of [...urls].sort((a, b) => docNum(b) - docNum(a))) {
    const buf = await get(url);
    if (!isDocx(buf)) throw new Error(url + " is not a Word file");
    const xml = docXml(buf);
    if (TABLE.test(xml)) return { kind, ...federalRows(xml), url };
  }
  throw new Error(kind + ": no document holds the payments table");
}
const linked = (html, base, re) => [...new Set([...html.matchAll(re)].map((m) => new URL(m[1], base).href))];
export const PAGES = { budget: BUDGET, fbo: "https://budget.gov.au/content/fbo/index.htm", myefo: "https://budget.gov.au/content/myefo/index.htm" };
/* The FBO and MYEFO pages link their documents directly while they are current and point to the
   Budget archive (archive.budget.gov.au/YYYY-YY/) once filed: both places are read, the archive's
   newest year linked, so an edition is found either way. A page that links none is no error (there
   may be no edition yet); a page that can't be read is. */
export function editionLinks(kind, page, pageUrl) {
  const direct = linked(page, pageUrl, kind === "budget" ? /href="([^"]*bp1_bs-\d+\.docx)"/g : /href="([^"]*download\/[^"/]+\.docx)"/g).filter((u) => !/\/\.docx$/.test(u));
  const years = [...new Set([...page.matchAll(/href="(https:\/\/archive\.budget\.gov\.au\/(\d{4})-\d{2}\/?)"/g)].map((m) => m[1].replace(/\/?$/, "/")))].sort();
  return { direct, archive: kind === "budget" ? null : years.at(-1) || null };
}
async function readFederal() {
  const i = process.argv.indexOf("--fixture-dir");
  if (i >= 0) {
    const dir = process.argv[i + 1], docs = [];
    for (const kind of ["budget", "fbo", "myefo"]) if (existsSync(dir + "/" + kind + ".xml")) docs.push({ kind, ...federalRows(readFileSync(dir + "/" + kind + ".xml", "utf8")), url: "fixture:" + kind });
    return mergeFederal(docs);
  }
  const docs = [];
  for (const kind of ["budget", "fbo", "myefo"]) {
    const page = (await get(PAGES[kind])).toString("utf8"), { direct, archive } = editionLinks(kind, page, PAGES[kind]);
    if (kind === "budget" && !direct.length) throw new Error("the Budget page links no statements");
    const sets = direct.length ? [direct] : [];
    if (archive) {
      const filed = linked((await get(archive)).toString("utf8"), archive, new RegExp('href="(' + kind + '/download/[^"/]+\\.docx)"', "g"));
      if (filed.length) sets.push(filed);
    }
    for (const set of sets) docs.push(await tableFrom(kind, set));
  }
  /* the same edition read twice (its page and the archive) counts once */
  const seen = new Set();
  return mergeFederal(docs.filter((d) => { const k = releaseKey(d).join(); return !seen.has(k) && seen.add(k); }));
}

async function main() {
  const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
  const [exp, recent, ind] = await Promise.all(["exp", "recent", "indicators"].map(async (id) => JSON.parse(await pull(id))));
  const src = (k) => ind.indicators?.[CODES[k]];
  const stamp = src("recent")?.["last-modified"];
  const projectFrom = stamp ? +stamp.slice(0, 4) : NaN;
  let federal, federalUrl;
  try { const f = await readFederal(); federalUrl = f.urls; federal = { from: f.from, v: f.v, est: f.est, by: f.by }; } catch (e) {
    if (!old?.federal) throw e;
    console.log("warning Treasury's tables not read (" + e.message + "); the filed federal figures stand");
    federal = old.federal; federalUrl = old.sources?.federal;
  }
  const next = { long: series(exp, CODES.long, ["AUS"]), recent: series(recent, CODES.recent, [...Object.keys(AREAS), AVERAGE]), federal, projectFrom };
  const bad = guard(next, old);
  if (bad.length) { console.error(bad.slice(0, 8).join("\n")); process.exit(2); }
  const sources = { long: src("long")?.source, recent: src("recent")?.source, federal: federalUrl };
  const about = "Behind the spending chart on Dawn’s economy page, all from the IMF DataMapper. Each series: from, its first year, and v, a value for every year after, as a % of GDP. long: Australia’s government expenditure (Public Finances in Modern History); its count widens in 1960. recent: general government total expenditure (Fiscal Monitor), by ISO code, and ADVEC, the IMF’s advanced economies. federal: the Australian Government general government sector's payments (cash) by financial year, labelled by the year it ends, from Treasury's historical table: the newest Budget or MYEFO (by: which), with a later Final Budget Outcome's actuals over it; est: the first year that is an estimate. projectFrom: the first year the Fiscal Monitor figures are projections (the year of its vintage). Built by .build/gov-spending.mjs, never hand-edit.";
  const block = (o) => "{\n  " + Object.entries(o).map(([k, s]) => JSON.stringify(k) + ": " + JSON.stringify(s)).join(",\n  ") + "\n }";
  const text = '{\n "_about": ' + JSON.stringify(about) + ',\n "sources": ' + JSON.stringify(sources) + ',\n "projectFrom": ' + projectFrom + ',\n "long": ' + block(next.long) + ',\n "recent": ' + block(next.recent) + ',\n "federal": ' + JSON.stringify(next.federal) + "\n}\n";
  const cmp = (o) => JSON.stringify([o.long, o.recent, o.federal, o.projectFrom, o.sources]);
  const changed = !old || cmp(old) !== cmp({ ...next, sources });
  if (changed && !process.argv.includes("--check")) writeAtomic(OUT, text);
  const newest = { long: newestYear(next.long.AUS), recent: newestYear(next.recent.AUS), federal: newestYear(next.federal) };
  console.log("GOVSPEND_STATUS " + JSON.stringify({ changed, newest, stale: staleSeries(newest) }));
}
if (process.argv[1] && process.argv[1].endsWith("gov-spending.mjs")) main().catch((e) => { console.error(e.message); process.exit(1); });
