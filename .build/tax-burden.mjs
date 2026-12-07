/* tax-burden.mjs – builds data/tax-burden.json, behind the tax chart on Dawn's economy page. Never
   hand-entered. The first three are the OECD's (sdmx.oecd.org), the last the ABS's, read whole every run:
     share – total tax revenue of general government (all levels, social security contributions
             included) as a % of GDP, every member country, the OECD's unweighted average
             (Revenue Statistics, DF_RSOECD: S13, total tax, PT_B1GQ), yearly from 1965.
     kinds – Australia's total split by what is taxed, as a % of GDP: incomes and profits, goods and
             services, payroll, property, social security (the same flow, 1000/5000/3000/4000/2000
             and other taxes 6000).
     wedge – Taxing Wages, the average tax wedge of a single worker on the average wage with no
             children (income tax and both sides' social security contributions, less cash benefits,
             over the whole labour cost; DF_TW_COMP: AV_TW, S_C0, AW100), yearly from 2000.
     abs   – the ABS's own count, Taxation Revenue, Australia (its Key Tables, Table 6): tax
             collected by all levels of government, and by the Commonwealth, the states and local
             government each, as a % of GDP, by financial year. Keyed like the OECD's Australian
             years, by the year a financial year starts (2024 is 2024–25), so the two sit together.
             It reaches a year past the OECD's. The release carries ten years: a year that leaves
             its window stays filed as it was last printed.
   Every series is { from, v }: its first year and a value for every year after it, an unbroken run
   to its newest. A year is the OECD's label for it: Australia's tax year ends in June.
   Not the whole of what people pay: compulsory superannuation isn't a tax in these counts.

   Run by the daily crosstabs pass (.build/crosstabs-updater.sh). The series are revised, so every
   run reads them whole and writes only on a change.
   - exit 0 success; last line `TAXBURDEN_STATUS {json}`; exit 1 fetch/parse; exit 2 guard
   - The OECD's server fails at times: a fetch failure leaves the filed figures standing with a
     warning, and the stale check still applies
   - The OECD keeps old editions of each dataflow beside the newest, and the unversioned URLs and
     version 1.0 are old ones: Revenue Statistics 2.0 (the 2025 edition) runs to 2023 for Australia
     and 2024 for most members, Taxing Wages 2.1 to 2024. Each run asks for the versions on file
     (…/dataflow/OECD.CTP.TPS/<flow>/all) and reads the highest, so a new edition is picked up the
     day it appears; if the list can't be read, the versions pinned in FLOWS stand. A version's
     figures are revised against the one before, so the events' quoted figures move with it
     (test-dawn pins them, and fails when they move).
   - The ABS's release page failing leaves its filed years standing, with a warning
   - --check never writes; --fixture-dir <dir> reads share.csv, wedge.csv there instead */
import { readFileSync, existsSync, writeFileSync, unlinkSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { TRACKER_UA, FETCH_TRIES, writeAtomic } from "./extract-common.mjs";

const OUT = "data/tax-burden.json";
const SDMX = "https://sdmx.oecd.org/public/rest/";
/* each dataflow and the version read when the list of versions can't be */
export const FLOWS = { rs: ["DSD_REV_COMP_OECD@DF_RSOECD", "2.0"], tw: ["DSD_TAX_WAGES_COMP@DF_TW_COMP", "2.1"] };
const QUERY = {
  share: ["rs", ".TAX_REV.S13._T._T.PT_B1GQ.A"],
  kinds: ["rs", "AUS.TAX_REV.S13.T_1000+T_2000+T_3000+T_4000+T_5000+T_6000._T.PT_B1GQ.A"],
  wedge: ["tw", ".AV_TW.PT_COS_LB.S_C0.AW100._Z.A"],
};
export const urlFor = (id, versions = {}) => { const [f, key] = QUERY[id], [flow, pin] = FLOWS[f]; return SDMX + "data/OECD.CTP.TPS," + flow + "," + (versions[f] || pin) + "/" + key + "?format=csvfilewithlabels"; };
/* the highest version in a dataflow listing ("2.10" above "2.9") */
export function newestVersion(xml) {
  const vs = [...new Set([...String(xml).matchAll(/<structure:Dataflow\b[^>]*\bversion="(\d+(?:\.\d+)*)"/g)].map((m) => m[1]))];
  if (!vs.length) return null;
  const key = (v) => v.split(".").map(Number);
  return vs.sort((a, b) => { const p = key(a), q = key(b); for (let i = 0; i < Math.max(p.length, q.length); i++) if ((p[i] || 0) !== (q[i] || 0)) return (p[i] || 0) - (q[i] || 0); return 0; }).at(-1);
}
export const ABS_PAGE = "https://www.abs.gov.au/statistics/economy/government/taxation-revenue-australia/latest-release";
/* Table 6's sections → the series filed */
const ABS_LEVELS = { "Commonwealth government": "federal", "Total state government": "state", "Total local government": "local", "Total all levels of government": "all" };
/* the OECD's code → the name drawn. The OECD's average is a line of its own */
export const AREAS = { AUS: "Australia", AUT: "Austria", BEL: "Belgium", CAN: "Canada", CHE: "Switzerland", CHL: "Chile", COL: "Colombia",
  CRI: "Costa Rica", CZE: "Czechia", DEU: "Germany", DNK: "Denmark", ESP: "Spain", EST: "Estonia", FIN: "Finland", FRA: "France",
  GBR: "United Kingdom", GRC: "Greece", HUN: "Hungary", IRL: "Ireland", ISL: "Iceland", ISR: "Israel", ITA: "Italy", JPN: "Japan",
  KOR: "South Korea", LTU: "Lithuania", LUX: "Luxembourg", LVA: "Latvia", MEX: "Mexico", NLD: "Netherlands", NOR: "Norway",
  NZL: "New Zealand", POL: "Poland", PRT: "Portugal", SVK: "Slovakia", SVN: "Slovenia", SWE: "Sweden", TUR: "Türkiye", USA: "United States" };
export const AVERAGE = "OECD_REP";
export const KINDS = { T_1000: "income", T_5000: "goods", T_2000: "social", T_3000: "payroll", T_4000: "property", T_6000: "other" };
const FIRST = { share: 1965, wedge: 2000 };
/* a series that stops this many years before the present is stale: the OECD publishes about two years on */
const STALE_YEARS = 6;
export const staleSeries = (newest, now = new Date().getUTCFullYear()) => Object.entries(newest).filter(([, y]) => !y || now - y > STALE_YEARS).map(([k]) => k);

/* one line of CSV → its fields, quoted or not */
const fields = (line) => [...line.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)].map((m) => m[1].replace(/^"|"$/g, "").replace(/""/g, '"'));
/* SDMX CSV → { key: Map(year → value) }, the rows matching `want`, keyed by `by` (a column name) */
export function yearly(csv, by, want = {}) {
  const [head, ...lines] = csv.replace(/^﻿/, "").trim().split(/\r?\n/);
  const col = fields(head);
  const at = (n) => { const i = col.indexOf(n); if (i < 0) throw new Error("no column " + n); return i; };
  const [k, t, v] = [by, "TIME_PERIOD", "OBS_VALUE"].map(at);
  const keys = Object.entries(want).map(([c, w]) => [at(c), w]);
  const out = {};
  for (const line of lines) {
    const c = fields(line);
    if (c[v] === "" || c[v] === "NaN" || keys.some(([i, w]) => c[i] !== w)) continue;
    if (!/^\d{4}$/.test(c[t])) throw new Error("not a year: " + c[t]);
    const m = (out[c[k]] ||= new Map());
    if (m.has(+c[t])) throw new Error("two series for " + c[k] + " in " + c[t]);
    m.set(+c[t], Math.round(Number(c[v]) * 100) / 100);
  }
  return out;
}
/* a series as it is filed: its first year and a value for each year after, the unbroken run to the newest */
export function run(m) {
  const ys = [...m.keys()].sort((a, b) => a - b);
  let from = ys.length - 1;
  while (from > 0 && ys[from] - ys[from - 1] === 1) from--;
  return { from: ys[from], v: ys.slice(from).map((y) => m.get(y)) };
}
export const yearsOf = (s) => s.v.map((v, i) => [s.from + i, v]);
export const newestYear = (s) => s.from + s.v.length - 1;

/* ---------- the ABS ---------- */
const xmlText = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
/* one worksheet of an .xlsx, by its tab name → rows of cell values, columns in order (A=0) */
export function sheetRows(parts, name) {
  const ss = [...(parts["xl/sharedStrings.xml"] || "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => xmlText([...m[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((t) => t[1]).join("")));
  const tab = new RegExp('<sheet [^>]*name="' + name + '"[^>]*r:id="([^"]+)"').exec(parts["xl/workbook.xml"] || "");
  if (!tab) throw new Error("no sheet " + name);
  const rel = new RegExp('<Relationship [^>]*Id="' + tab[1] + '"[^>]*Target="([^"]+)"').exec(parts["xl/_rels/workbook.xml.rels"]) || new RegExp('<Relationship [^>]*Target="([^"]+)"[^>]*Id="' + tab[1] + '"').exec(parts["xl/_rels/workbook.xml.rels"]);
  const at = rel[1].replace(/^\/?(xl\/)?/, "xl/"), xml = parts[at];
  if (!xml) throw new Error("no " + at);
  const col = (ref) => [...ref].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  return [...xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((r) => {
    const out = [];
    for (const c of r[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const v = /<v>([^<]*)<\/v>/.exec(c[3] || ""), is = /<is>[\s\S]*?<t[^>]*>([^<]*)<\/t>/.exec(c[3] || "");
      out[col(c[1])] = / t="s"/.test(c[2]) && v ? ss[+v[1]] : is ? xmlText(is[1]) : v ? xmlText(v[1]) : null;
    }
    return out;
  });
}
/* Key Tables' Table 6 → { federal, state, local, all }: each a Map(financial year's first year →
   tax collected as a % of GDP, 2dp), the first "As % of GDP" under each level's heading (tax
   collected, before grants between governments) */
export function absTable6(rows) {
  const head = rows.find((r) => r.some((v) => /^\d{4}-\d{2}$/.test(String(v || "").trim())));
  if (!head) throw new Error("Table 6: no years");
  const cols = head.map((v, i) => [i, /^(\d{4})-(\d{2})$/.exec(String(v || "").trim())]).filter(([, m]) => m);
  for (const [, m] of cols) if ((+m[1] + 1) % 100 !== +m[2]) throw new Error("Table 6: not a financial year " + m[0]);
  const out = {};
  let level = null;
  for (const r of rows) {
    const label = String(r[0] || "").trim();
    if (label in ABS_LEVELS) { level = ABS_LEVELS[label]; continue; }
    if (level && !out[level] && /^As % of GDP$/.test(label)) {
      out[level] = new Map(cols.map(([i, m]) => { const v = Number(r[i]); if (!(v > 0 && v < 1)) throw new Error(`Table 6 ${level} ${m[0]}: ${r[i]}`); return [+m[1], Math.round(v * 10000) / 100]; }));
    }
  }
  for (const k of Object.values(ABS_LEVELS)) if (!out[k]) throw new Error("Table 6: no " + k);
  return out;
}
/* the filed years, then the release's over them: a year the release no longer prints stays */
export function mergeYears(filed, fresh) {
  const m = new Map(filed ? filed.v.map((v, i) => [filed.from + i, v]) : []);
  for (const [y, v] of fresh) m.set(y, v);
  return run(m);
}
const unzipParts = (buf) => {
  const p = `${tmpdir()}/tax-burden-${process.pid}.xlsx`;
  writeFileSync(p, buf);
  try {
    const names = execFileSync("unzip", ["-Z1", p], { encoding: "utf8" }).split("\n").filter((n) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(n));
    return Object.fromEntries(names.map((n) => [n, execFileSync("unzip", ["-p", p, n], { encoding: "utf8", maxBuffer: 64 << 20 })]));
  } finally { try { unlinkSync(p); } catch { /* best effort */ } }
};
async function getBuf(url) {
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
async function readAbs() {
  const i = process.argv.indexOf("--fixture-dir");
  if (i >= 0) { const f = process.argv[i + 1] + "/abs.xlsx"; return existsSync(f) ? { table: absTable6(sheetRows(unzipParts(readFileSync(f)), "Table_6")), url: "fixture" } : null; }
  const page = (await getBuf(ABS_PAGE)).toString("utf8");
  const href = /href="([^"]*55060DO002_\d+\.xlsx)"/.exec(page);
  if (!href) throw new Error("the ABS release links no Key Tables");
  const url = new URL(href[1], ABS_PAGE).href, buf = await getBuf(url);
  if (!buf.subarray(0, 2).equals(Buffer.from("PK"))) throw new Error(url + " is not a workbook");
  return { table: absTable6(sheetRows(unzipParts(buf), "Table_6")), url };
}

export function guard(next, before) {
  const bad = [];
  const check = (name, s, was, first, floor = 0) => {
    if (!s || !s.v.length) { bad.push(name + ": no figures"); return; }
    if (first && s.from > first) bad.push(`${name}: now starts in ${s.from}`);
    if (was && newestYear(s) < newestYear(was)) bad.push(`${name}: ends earlier than before`);
    if (was && s.v.length < was.v.length - 2) bad.push(`${name}: ${s.v.length} years (had ${was.v.length})`);
    if (!s.v.every((v) => v >= floor && v < 70)) bad.push(name + ": a figure out of range");
  };
  check("share AUS", next.share.AUS, before?.share.AUS, FIRST.share);
  check("share average", next.share[AVERAGE], before?.share[AVERAGE], FIRST.share);
  check("wedge AUS", next.wedge.AUS, before?.wedge.AUS, FIRST.wedge);
  check("wedge average", next.wedge[AVERAGE], before?.wedge[AVERAGE], FIRST.wedge);
  for (const k of ["share", "wedge"]) if (Object.keys(next[k]).length < Math.max(30, Object.keys(before?.[k] || {}).length - 2)) bad.push(`${k}: only ${Object.keys(next[k]).length} countries`);
  for (const k of Object.values(KINDS)) check("kinds " + k, next.kinds[k], before?.kinds[k], FIRST.share, 0);
  /* Australia's kinds are the whole of its total */
  const sum = yearsOf(next.share.AUS).map(([y]) => [y, Object.values(next.kinds).reduce((t, s) => t + (s.v[y - s.from] ?? NaN), 0)]);
  for (const [y, t] of sum) { const tot = next.share.AUS.v[y - next.share.AUS.from]; if (!(Math.abs(t - tot) < 0.3)) { bad.push(`kinds: ${y} sum ${t.toFixed(2)} v total ${tot}`); break; } }
  /* the ABS's: every level there; the levels add to the whole, less what governments tax one another
     (a few hundredths); the whole within a point of the OECD's for each year both have; and never
     behind the OECD's newest */
  const A = next.abs;
  if (A) {
    for (const k of ["all", "federal", "state", "local"]) check("abs " + k, A[k], before?.abs?.[k], 2015, 0);
    if (A.all && A.federal && A.state && A.local) {
      for (const [y, t] of yearsOf(A.all)) {
        const parts = ["federal", "state", "local"].map((k) => A[k].v[y - A[k].from]);
        if (parts.every((v) => v != null) && !(Math.abs(parts.reduce((x, v) => x + v, 0) - t) < 0.3)) { bad.push(`abs ${y}: levels sum to ${parts.reduce((x, v) => x + v, 0).toFixed(2)} v ${t}`); break; }
        const o = next.share.AUS && next.share.AUS.v[y - next.share.AUS.from];
        if (o != null && !(Math.abs(o - t) < 1)) { bad.push(`abs ${y}: ${t} v the OECD's ${o}`); break; }
      }
      if (next.share.AUS && newestYear(A.all) < newestYear(next.share.AUS)) bad.push("abs: ends before the OECD's Australia");
    }
  }
  return bad;
}

async function pull(id, versions) {
  const i = process.argv.indexOf("--fixture-dir");
  if (i >= 0) return readFileSync(process.argv[i + 1] + "/" + id + ".csv", "utf8");
  const url = urlFor(id, versions);
  let last;
  for (let n = 0; n < Math.max(FETCH_TRIES, 5); n++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": TRACKER_UA }, signal: AbortSignal.timeout(120000) });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.text();
    } catch (e) { last = e; await new Promise((r) => setTimeout(r, 8000 * (n + 1))); }
  }
  const err = new Error(id + ": " + last.message);
  err.fetchFailed = true;
  throw err;
}

export async function main() {
  const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
  const names = new Set([...Object.keys(AREAS), AVERAGE]);
  let unknown = [], next, versions = {};
  if (!process.argv.includes("--fixture-dir")) for (const [f, [flow, pin]] of Object.entries(FLOWS)) {
    try {
      const res = await fetch(SDMX + "dataflow/OECD.CTP.TPS/" + flow + "/all", { headers: { "user-agent": TRACKER_UA }, signal: AbortSignal.timeout(60000) });
      if (!res.ok) throw new Error("HTTP " + res.status);
      versions[f] = newestVersion(await res.text()) || pin;
    } catch (e) { console.log("warning " + flow + " versions not read (" + e.message + "); reading " + pin); versions[f] = pin; }
  }
  try {
    const share = yearly(await pull("share", versions), "REF_AREA");
    const kinds = yearly(await pull("kinds", versions), "STANDARD_REVENUE", { REF_AREA: "AUS", SECTOR: "S13" });
    const wedge = yearly(await pull("wedge", versions), "REF_AREA");
    unknown = [...new Set([...Object.keys(share), ...Object.keys(wedge)])].filter((k) => !names.has(k) && !/OECD/.test(k) && !["EU27_2020", "EA20"].includes(k));
    const pick = (all, ks) => Object.fromEntries(ks.filter((k) => all[k]?.size).map((k) => [k, run(all[k])]));
    next = {
      share: pick(share, [...Object.keys(AREAS), AVERAGE]),
      kinds: Object.fromEntries(Object.entries(KINDS).filter(([c]) => kinds[c]?.size).map(([c, n]) => [n, run(kinds[c])])),
      wedge: pick(wedge, [...Object.keys(AREAS), AVERAGE]),
    };
  } catch (e) {
    if (!old || !e.fetchFailed) throw e;
    console.log("warning OECD not read (" + e.message + "); the figures on file stand");
    next = { share: old.share, kinds: old.kinds, wedge: old.wedge };
  }
  let absUrl = old?.sources?.abs;
  try {
    const a = await readAbs();
    if (a) { absUrl = a.url; next.abs = Object.fromEntries(Object.entries(a.table).map(([k, m]) => [k, mergeYears(old?.abs?.[k], m)])); }
    else if (old?.abs) next.abs = old.abs;
  } catch (e) {
    if (!old?.abs) throw e;
    console.log("warning ABS not read (" + e.message + "); its filed years stand");
    next.abs = old.abs;
  }
  const bad = guard(next, old);
  if (bad.length) { console.error(bad.slice(0, 8).join("\n")); process.exit(2); }
  const about = "Behind the tax chart on Dawn’s economy page, from the OECD, and abs from the ABS. Each series: from, its first year, and v, a value for every year after. share: total tax revenue of general government as a % of GDP, by OECD country code, and OECD_REP, the OECD’s unweighted average (Revenue Statistics, DF_RSOECD). kinds: Australia’s share split by income, goods, social, payroll, property and other taxes, as a % of GDP. wedge: Taxing Wages’ average tax wedge for a single worker on the average wage, % of labour cost (DF_TW_COMP, AV_TW). abs: the ABS’s Taxation Revenue, Australia, Table 6: tax collected as a % of GDP by all levels of government and by the Commonwealth, states and local government, each year keyed by the year its financial year starts, as the OECD’s Australian years are. sources: the OECD editions and the ABS workbook read. Built by .build/tax-burden.mjs, never hand-edit.";
  const block = (o) => "{\n  " + Object.entries(o).map(([k, s]) => JSON.stringify(k) + ": " + JSON.stringify(s)).join(",\n  ") + "\n }";
  const sources = { rs: versions.rs || old?.sources?.rs || FLOWS.rs[1], tw: versions.tw || old?.sources?.tw || FLOWS.tw[1], abs: absUrl || null };
  const text = '{\n "_about": ' + JSON.stringify(about) + ',\n "sources": ' + JSON.stringify(sources) + ',\n "share": ' + block(next.share) + ',\n "kinds": ' + block(next.kinds) + ',\n "wedge": ' + block(next.wedge) + (next.abs ? ',\n "abs": ' + block(next.abs) : "") + "\n}\n";
  const changed = !old || JSON.stringify([old.share, old.kinds, old.wedge, old.abs, old.sources]) !== JSON.stringify([next.share, next.kinds, next.wedge, next.abs, sources]);
  if (changed && !process.argv.includes("--check")) writeAtomic(OUT, text);
  const newest = { share: newestYear(next.share.AUS), wedge: newestYear(next.wedge.AUS), ...(next.abs ? { abs: newestYear(next.abs.all) } : {}) };
  console.log("TAXBURDEN_STATUS " + JSON.stringify({ changed, newest, unknown, stale: staleSeries(newest) }));
}
if (process.argv[1] && process.argv[1].endsWith("tax-burden.mjs")) main().catch((e) => { console.error(e.message); process.exit(1); });
