/* gov-spending.mjs – builds data/gov-spending.json, behind the fiscal charts on Dawn's economy page.
   Never hand-entered. The long/recent spending series are the IMF's DataMapper API
   (imf.org/external/datamapper/api/v1); the federal series are Treasury's printed Appendix-E tables:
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
     fiscal – the same Australian Government general government sector, with paired printed AUD $m
              (m) and % of GDP (pct): payments and underlying cash balance (E.1), net debt (E.4), and
              face-value AGS on issue (E.5). Null means the source cell is blank/na, never zero.
   recent runs on past the present: the IMF's figures from its vintage's own year are projections
   (`projectFrom`, the year its file was last changed), drawn dashed for Australia; the other
   countries stop at the year before.
   IMF series and federal are { from, v }; each fiscal measure is { m, pct } under their shared
   financial-year from/est metadata, each an unbroken run to its newest.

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

/* Treasury's paired presentations of one printed figure: source dollars are AUD $m, not converted
   or recomputed from the share; pct is the table's own % of GDP. A null is an unavailable cell, not
   zero. These four measures are complete in Appendix E, so a null anywhere is a corrupt row. */
export const FISCAL_MEASURES = {
  payments: { m: 2_000_000, pct: 100, signed: false },
  cashBalance: { m: 2_000_000, pct: 100, signed: true },
  netDebt: { m: 3_000_000, pct: 200, signed: true },
  agsFaceValue: { m: 3_000_000, pct: 300, signed: false },
};
export function fiscalGuard(f, before, now = new Date().getUTCFullYear()) {
  const bad = [];
  if (!f || !Number.isInteger(f.from)) return ["fiscal: no figures"];
  if (f.from !== 1971) bad.push("fiscal: starts in " + f.from);
  if (!["budget", "myefo"].includes(f.by)) bad.push("fiscal: from " + f.by);
  if (!(Number.isInteger(f.est) && f.est > f.from && f.est >= now - 1 && f.est <= now + 1)) bad.push("fiscal: estimates from " + f.est);
  const rows = f.payments?.m?.length;
  if (Number.isInteger(f.est) && Number.isInteger(rows) && f.est >= f.from + rows) bad.push("fiscal: estimates start after the last row");
  for (const [key, lim] of Object.entries(FISCAL_MEASURES)) {
    const s = f[key];
    if (!s || !Array.isArray(s.m) || !Array.isArray(s.pct)) { bad.push("fiscal " + key + ": missing paired series"); continue; }
    const n = Math.max(f.est, now) - f.from + 1;
    if (s.m.length !== s.pct.length || s.m.length < n || (rows != null && s.m.length !== rows)) bad.push(`fiscal ${key}: ${s.m.length}/${s.pct.length} rows, needs ${n}` + (rows != null ? ` and ${rows} across the tables` : ""));
    if (before?.[key] && s.m.length < before[key].m.length) bad.push(`fiscal ${key}: ends earlier than before`);
    for (let i = 0; i < s.m.length; i++) {
      const y = f.from + i, m = s.m[i], p = s.pct[i];
      if (m == null || p == null) { bad.push(`fiscal ${key} ${y}: missing printed figure`); continue; }
      if (typeof m !== "number" || typeof p !== "number" || !Number.isFinite(m) || !Number.isFinite(p)) { bad.push(`fiscal ${key} ${y}: non-numeric figure`); continue; }
      if (Math.abs(m) > lim.m || Math.abs(p) > lim.pct || (!lim.signed && (m < 0 || p < 0))) bad.push(`fiscal ${key} ${y}: figure out of range`);
      if (y >= f.est && (!Number.isFinite(m) || !Number.isFinite(p))) bad.push(`fiscal ${key} ${y}: corrupt forward row`);
    }
  }
  return bad;
}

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
  bad.push(...fiscalGuard(next.fiscal, before?.fiscal, now));
  if (F && next.fiscal) {
    if (next.fiscal.from !== F.from || next.fiscal.est !== F.est || next.fiscal.by !== F.by) bad.push("fiscal: metadata differs from federal payments");
    if (next.fiscal.payments?.pct?.some((v, i) => v !== F.v[i]) || next.fiscal.payments?.pct?.length !== F.v.length) bad.push("fiscal payments: differs from the federal payments series");
  }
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

const xmlText = (s) => s.replace(/&(?:amp|lt|gt|quot|apos);/g, (x) => ({ "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" })[x])
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
const textOf = (xml) => xmlText([...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((t) => t[1]).join("").replace(/\u00a0/g, " ").trim());
const rowCells = (row) => [...row.matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)].map((c) => textOf(c[0]));
/* the statement's Word XML → { from, v, est }: each financial-year row's payments as a % of GDP,
   the seventh cell (year, receipts $m and %, a spacer, payments $m, real growth, payments %) */
export function federalRows(xml) {
  const cells = rowCells;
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

/* Appendix E's three historical tables, captions included so an extractor cannot wander into the
   real-per-capita versions later in the same statement. The Budget and FBO use other appendix
   letters/numbers, hence the title match as well as E.1/E.4/E.5 in the current MYEFO. */
const FISCAL_TABLES = {
  1: { title: "receipts, payments, net Future Fund earnings and underlying cash balance", words: ["receipts", "payments", "netfuture", "fund", "earnings", "underlying", "cash", "balance"], dollars: [1, 4, 8, 10], pcts: [2, 6, 11], cols: 12 },
  4: { title: "net debt and net interest payments", words: ["netdebt", "netinterestpayments"], dollars: [1, 4], pcts: [2, 5], cols: 6 },
  5: { title: "face value of Australian Government Securities (AGS) on issue and interest paid", words: ["facevalueofagsonissue", "totalagsonissue"], dollars: [1, 4, 7], pcts: [2, 5, 8], cols: 9 },
};
const compactWords = (s) => s.toLowerCase().replace(/[^a-z]/g, "");
function fiscalTables(xml) {
  const out = { 1: [], 4: [], 5: [] }, token = /<w:(p|tbl)(?:\s[^>]*)?>[\s\S]*?<\/w:\1>/g;
  let caption = "";
  for (const m of xml.matchAll(token)) {
    if (m[1] === "p") { const t = textOf(m[0]); if (t) caption = t; continue; }
    const title = caption.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    for (const [n, spec] of Object.entries(FISCAL_TABLES)) if (new RegExp("^Table (?:[A-Z]|\\d+)\\." + n + ": ").test(title) && title.includes(spec.title)) out[n].push(m[0]);
    caption = "";
  }
  return out;
}
function printedNumber(s, label, integer = false) {
  const raw = String(s ?? "").trim().replace(/[−–]/g, "-").replace(/\s+/g, "");
  if (["", "-", "na", "n.a.", "n/a", "..", "…"].includes(raw.toLowerCase())) return null;
  const shape = integer ? /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)$/ : /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/;
  if (!shape.test(raw)) throw new Error(label + ": not a printed number: " + JSON.stringify(s));
  const v = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(v)) throw new Error(label + ": non-finite number");
  return v;
}
function checkFiscalHeader(kind, rows) {
  const spec = FISCAL_TABLES[kind], cells = rows.flat().map(compactWords);
  for (const w of spec.words) if (!cells.some((c) => c.includes(w))) throw new Error(`Table E.${kind}: header no longer names ${w}`);
  const units = rows.at(-1) || [];
  for (const i of spec.dollars) if (units[i] !== "$m") throw new Error(`Table E.${kind}: column ${i + 1} no longer AUD $m`);
  for (const i of spec.pcts) if (!compactWords(units[i]).includes("ofgdp")) throw new Error(`Table E.${kind}: column ${i + 1} no longer % of GDP`);
}
function fiscalPart(kind, table) {
  const spec = FISCAL_TABLES[kind], rows = [...table.matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)].map((r) => rowCells(r[0]));
  const first = rows.findIndex((c) => /^\d{4}[–-]\d{2}(?:\s*\(e\))?$/.test(c[0] || ""));
  if (first < 0) throw new Error(`Table E.${kind}: no financial-year rows`);
  checkFiscalHeader(kind, rows.slice(0, first));
  const out = [];
  for (const c of rows.slice(first)) {
    const m = /^(\d{4})[–-](\d{2})(\s*\(e\))?$/.exec(c[0] || "");
    if (!m) { if (c.some(Boolean)) throw new Error(`Table E.${kind}: unexpected row after the figures: ` + c.join(" | ")); continue; }
    if (c.length !== spec.cols) throw new Error(`Table E.${kind} ${c[0]}: ${c.length} columns, expected ${spec.cols}`);
    const y = +m[1] + 1;
    if (y % 100 !== +m[2]) throw new Error(`Table E.${kind}: not a financial year: ` + c[0]);
    const num = (i, integer = true) => printedNumber(c[i], `Table E.${kind} ${c[0]} column ${i + 1}`, integer);
    if (+kind === 1) out.push({ y, est: !!m[3], receipts: { m: num(1), pct: num(2, false) }, payments: { m: num(4), pct: num(6, false) }, futureFund: { m: num(8) }, cashBalance: { m: num(10), pct: num(11, false) } });
    if (+kind === 4) out.push({ y, est: !!m[3], netDebt: { m: num(1), pct: num(2, false) } });
    if (+kind === 5) out.push({ y, est: !!m[3], agsFaceValue: { m: num(1), pct: num(2, false) } });
  }
  return out;
}
function collapseFiscalRows(kind, rows) {
  const out = new Map(); let est = null;
  for (const r of rows) {
    if (out.has(r.y)) { if (JSON.stringify(out.get(r.y)) !== JSON.stringify(r)) throw new Error(`Table E.${kind} ${r.y}: conflicting repeat`); continue; }
    out.set(r.y, r); if (r.est && est == null) est = r.y;
  }
  const ys = [...out.keys()].sort((a, b) => a - b);
  if (ys[0] !== 1971) throw new Error(`Table E.${kind}: starts in ${ys[0]}, expected 1971`);
  for (let i = 1; i < ys.length; i++) if (ys[i] !== ys[i - 1] + 1) throw new Error(`Table E.${kind}: a gap after ${ys[i - 1]}`);
  return { rows: ys.map((y) => out.get(y)), est };
}
const fiscalPair = (rows, key) => ({ m: rows.map((r) => r[key].m), pct: rows.map((r) => r[key].pct) });
/* The table's own identity, including its era rule and printed-rounding tolerance. From 2005–06 to
   2019–20 underlying cash excludes net Future Fund earnings; before and after it does not. */
export function cashIdentityBad(r) {
  if (r.receipts.m == null || r.payments.m == null || r.cashBalance.m == null) return r.y + ": missing cash-balance identity component";
  const era = r.y >= 2006 && r.y <= 2020;
  if (era && r.futureFund.m == null) return r.y + ": missing net Future Fund earnings";
  const expected = r.receipts.m - r.payments.m - (era ? r.futureFund.m : 0);
  return Math.abs(r.cashBalance.m - expected) > 2 ? r.y + `: cash ${r.cashBalance.m} does not reconcile with receipts − payments${era ? " − net Future Fund earnings" : ""}` : null;
}
export function appendixERows(xml) {
  const tables = fiscalTables(xml), parsed = {};
  for (const k of [1, 4, 5]) {
    if (!tables[k].length) throw new Error(`no Table E.${k} for the fiscal series`);
    parsed[k] = collapseFiscalRows(k, tables[k].flatMap((t) => fiscalPart(k, t)));
  }
  for (const r of parsed[1].rows) { const bad = cashIdentityBad(r); if (bad) throw new Error("Table E.1 " + bad); }
  const [a, b, c] = [parsed[1], parsed[4], parsed[5]].map((p) => ({ from: p.rows[0].y, last: p.rows.at(-1).y, est: p.est }));
  if (a.from !== b.from || a.from !== c.from || a.last !== b.last || a.last !== c.last || a.est !== b.est || a.est !== c.est) throw new Error("the fiscal tables' years or estimate starts disagree");
  const fiscal = { from: a.from, est: a.est, payments: fiscalPair(parsed[1].rows, "payments"), cashBalance: fiscalPair(parsed[1].rows, "cashBalance"), netDebt: fiscalPair(parsed[4].rows, "netDebt"), agsFaceValue: fiscalPair(parsed[5].rows, "agsFaceValue") };
  return { from: a.from, v: fiscal.payments.pct, est: a.est, fiscal };
}

export const docXml = (buf) => {
  const p = `${tmpdir()}/gov-spending-${process.pid}.docx`;
  writeFileSync(p, buf);
  try { return execFileSync("unzip", ["-p", p, "word/document.xml"], { encoding: "utf8", maxBuffer: 64 << 20 }); } finally { try { unlinkSync(p); } catch { /* best effort */ } }
};
export async function get(url) {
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
  const cloneFiscal = (d) => !d.fiscal ? null : { from: d.from, est: d.est, by: d.kind,
    ...Object.fromEntries(Object.keys(FISCAL_MEASURES).map((k) => [k, { m: [...d.fiscal[k].m], pct: [...d.fiscal[k].pct] }])) };
  const out = { from: o.from, v: [...o.v], est: o.est, by: o.kind, urls: { outlook: o.url }, ...(o.fiscal ? { fiscal: cloneFiscal(o) } : {}) };
  if (fbo) {
    if (fbo.from > o.from) throw new Error("the FBO starts after the outlook");
    for (let y = fbo.from; y <= lastYear(fbo); y++) out.v[y - out.from] = fbo.v[y - fbo.from];
    out.est = Math.max(out.est, lastYear(fbo) + 1);
    out.urls.outcome = fbo.url;
    if (out.fiscal) {
      if (!fbo.fiscal) throw new Error("the FBO is missing the fiscal tables");
      for (const k of Object.keys(FISCAL_MEASURES)) for (let y = fbo.from; y <= lastYear(fbo); y++) {
        const at = y - out.from, from = y - fbo.from;
        out.fiscal[k].m[at] = fbo.fiscal[k].m[from]; out.fiscal[k].pct[at] = fbo.fiscal[k].pct[from];
      }
      out.fiscal.est = out.est;
    }
    for (let k = 0; k < out.v.length; k++) if (out.v[k] == null) throw new Error("a gap after the FBO's years");
  }
  return out;
}
export const isDocx = (buf) => buf.subarray(0, 2).equals(Buffer.from("PK"));
const docNum = (u) => +(/\/(?:bp1_bs-)?(\d+)[^/]*\.docx$/.exec(u)?.[1] ?? -1);
/* a set of Word documents, the highest-numbered first (the historical data close each one), until one
   holds the table; null when none does is an error, as the table moved */
async function tableFrom(kind, urls) {
  for (const url of [...urls].sort((a, b) => docNum(b) - docNum(a))) {
    const buf = await get(url);
    if (!isDocx(buf)) throw new Error(url + " is not a Word file");
    const xml = docXml(buf);
    if (TABLE.test(xml)) return { kind, ...appendixERows(xml), url };
  }
  throw new Error(kind + ": no document holds the payments table");
}
export const linked = (html, base, re) => [...new Set([...html.matchAll(re)].map((m) => new URL(m[1], base).href))];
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
    for (const kind of ["budget", "fbo", "myefo"]) if (existsSync(dir + "/" + kind + ".xml")) docs.push({ kind, ...appendixERows(readFileSync(dir + "/" + kind + ".xml", "utf8")), url: "fixture:" + kind });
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
  let federal, fiscal, federalUrl;
  try { const f = await readFederal(); federalUrl = f.urls; federal = { from: f.from, v: f.v, est: f.est, by: f.by }; fiscal = f.fiscal; } catch (e) {
    if (!old?.federal || !old?.fiscal) throw e;
    console.log("warning Treasury's tables not read (" + e.message + "); the filed federal figures stand");
    federal = old.federal; fiscal = old.fiscal; federalUrl = old.sources?.federal;
  }
  const next = { long: series(exp, CODES.long, ["AUS"]), recent: series(recent, CODES.recent, [...Object.keys(AREAS), AVERAGE]), federal, fiscal, projectFrom };
  const bad = guard(next, old);
  if (bad.length) { console.error(bad.slice(0, 8).join("\n")); process.exit(2); }
  const sources = { long: src("long")?.source, recent: src("recent")?.source, federal: federalUrl };
  const about = "Behind the spending and debt charts on Dawn’s economy page. long and recent are IMF DataMapper series: from, the first year, and v, a % of GDP for every year after. long: Australia's government expenditure (Public Finances in Modern History); its count widens in 1960. recent: general government total expenditure (Fiscal Monitor), by ISO code, and ADVEC, the IMF’s advanced economies. federal: Australian Government general government sector payments (cash) as a % of GDP. fiscal: the same Treasury tables' printed AUD $m (m) and printed % of GDP (pct) for payments, underlying cash balance, net debt and the face value of Australian Government Securities on issue. Treasury years are financial years labelled by their end; est is the first estimated end-year and by the newest Budget or MYEFO, with a later Final Budget Outcome's actuals laid over it. projectFrom: the first Fiscal Monitor projection year. Built by .build/gov-spending.mjs, never hand-edit.";
  const block = (o) => "{\n  " + Object.entries(o).map(([k, s]) => JSON.stringify(k) + ": " + JSON.stringify(s)).join(",\n  ") + "\n }";
  const text = '{\n "_about": ' + JSON.stringify(about) + ',\n "sources": ' + JSON.stringify(sources) + ',\n "projectFrom": ' + projectFrom + ',\n "long": ' + block(next.long) + ',\n "recent": ' + block(next.recent) + ',\n "federal": ' + JSON.stringify(next.federal) + ',\n "fiscal": ' + JSON.stringify(next.fiscal) + "\n}\n";
  const cmp = (o) => JSON.stringify([o.long, o.recent, o.federal, o.fiscal, o.projectFrom, o.sources]);
  const changed = !old || cmp(old) !== cmp({ ...next, sources });
  if (changed && !process.argv.includes("--check")) writeAtomic(OUT, text);
  const newest = { long: newestYear(next.long.AUS), recent: newestYear(next.recent.AUS), federal: newestYear(next.federal) };
  console.log("GOVSPEND_STATUS " + JSON.stringify({ changed, newest, stale: staleSeries(newest) }));
}
if (process.argv[1] && process.argv[1].endsWith("gov-spending.mjs")) main().catch((e) => { console.error(e.message); process.exit(1); });
