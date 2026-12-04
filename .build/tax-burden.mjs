/* tax-burden.mjs – builds data/tax-burden.json, behind the tax chart on Dawn's economy page. Never
   hand-entered. All three are the OECD's (sdmx.oecd.org), read whole every run:
     share – total tax revenue of general government (all levels, social security contributions
             included) as a % of GDP, every member country, the OECD's unweighted average
             (Revenue Statistics, DF_RSOECD: S13, total tax, PT_B1GQ), yearly from 1965.
     kinds – Australia's total split by what is taxed, as a % of GDP: incomes and profits, goods and
             services, payroll, property, social security (the same flow, 1000/5000/3000/4000/2000
             and other taxes 6000).
     wedge – Taxing Wages, the average tax wedge of a single worker on the average wage with no
             children (income tax and both sides' social security contributions, less cash benefits,
             over the whole labour cost; DF_TW_COMP: AV_TW, S_C0, AW100), yearly from 2000.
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
     and 2024 for most members, Taxing Wages 2.1 to 2024. Pin the version, check for a newer one
     when a series goes stale (…/dataflow/OECD.CTP.TPS/<flow>/all lists them). A version's
     figures are revised against the one before, so the events' quoted figures move with it.
   - --check never writes; --fixture-dir <dir> reads share.csv, wedge.csv there instead */
import { readFileSync, existsSync } from "node:fs";
import { TRACKER_UA, FETCH_TRIES, writeAtomic } from "./extract-common.mjs";

const OUT = "data/tax-burden.json";
const RS = "https://sdmx.oecd.org/public/rest/data/OECD.CTP.TPS,DSD_REV_COMP_OECD@DF_RSOECD,2.0/";
export const URLS = {
  share: RS + ".TAX_REV.S13._T._T.PT_B1GQ.A?format=csvfilewithlabels",
  kinds: RS + "AUS.TAX_REV.S13.T_1000+T_2000+T_3000+T_4000+T_5000+T_6000._T.PT_B1GQ.A?format=csvfilewithlabels",
  wedge: "https://sdmx.oecd.org/public/rest/data/OECD.CTP.TPS,DSD_TAX_WAGES_COMP@DF_TW_COMP,2.1/.AV_TW.PT_COS_LB.S_C0.AW100._Z.A?format=csvfilewithlabels",
};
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
  return bad;
}

async function pull(id) {
  const i = process.argv.indexOf("--fixture-dir");
  if (i >= 0) return readFileSync(process.argv[i + 1] + "/" + id + ".csv", "utf8");
  let last;
  for (let n = 0; n < Math.max(FETCH_TRIES, 5); n++) {
    try {
      const res = await fetch(URLS[id], { headers: { "user-agent": TRACKER_UA }, signal: AbortSignal.timeout(120000) });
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
  let unknown = [], next;
  try {
    const share = yearly(await pull("share"), "REF_AREA");
    const kinds = yearly(await pull("kinds"), "STANDARD_REVENUE", { REF_AREA: "AUS", SECTOR: "S13" });
    const wedge = yearly(await pull("wedge"), "REF_AREA");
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
  const bad = guard(next, old);
  if (bad.length) { console.error(bad.slice(0, 8).join("\n")); process.exit(2); }
  const about = "Behind the tax chart on Dawn’s economy page, all from the OECD. Each series: from, its first year, and v, a value for every year after. share: total tax revenue of general government as a % of GDP, by OECD country code, and OECD_REP, the OECD’s unweighted average (Revenue Statistics, DF_RSOECD). kinds: Australia’s share split by income, goods, social, payroll, property and other taxes, as a % of GDP. wedge: Taxing Wages’ average tax wedge for a single worker on the average wage, % of labour cost (DF_TW_COMP, AV_TW). Built by .build/tax-burden.mjs, never hand-edit.";
  const block = (o) => "{\n  " + Object.entries(o).map(([k, s]) => JSON.stringify(k) + ": " + JSON.stringify(s)).join(",\n  ") + "\n }";
  const text = '{\n "_about": ' + JSON.stringify(about) + ',\n "share": ' + block(next.share) + ',\n "kinds": ' + block(next.kinds) + ',\n "wedge": ' + block(next.wedge) + "\n}\n";
  const changed = !old || JSON.stringify([old.share, old.kinds, old.wedge]) !== JSON.stringify([next.share, next.kinds, next.wedge]);
  if (changed && !process.argv.includes("--check")) writeAtomic(OUT, text);
  const newest = { share: newestYear(next.share.AUS), wedge: newestYear(next.wedge.AUS) };
  console.log("TAXBURDEN_STATUS " + JSON.stringify({ changed, newest, unknown, stale: staleSeries(newest) }));
}
if (process.argv[1] && process.argv[1].endsWith("tax-burden.mjs")) main().catch((e) => { console.error(e.message); process.exit(1); });
