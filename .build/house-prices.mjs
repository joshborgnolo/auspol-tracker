/* house-prices.mjs – builds data/house-prices.json, behind the house prices chart on Dawn's economy
   page. Never hand-entered.
     incomes – OECD analytical house price indicators, Australia's price-to-income ratio (nominal
               house prices over nominal disposable income per head), quarterly index from 1970.
     real    – Bank for International Settlements, selected residential property prices (WS_SPP):
               each economy's house price index less consumer price inflation, quarterly, 2010 = 100.
               Every economy in AREAS, and the euro area; the BIS's other aggregates are left out. A
               code not in AREAS is reported (`unknown`) and left out until it is named.
   Both are indexes: they say how prices have moved, never what a home costs in one place beside
   another.

   Run by the daily crosstabs pass (.build/crosstabs-updater.sh). Both series are revised, so every
   run reads them whole and writes only on a change.
   - Either server fails at times: the figures on file stand (incomes may be null before their first
     read, leaving that chart view out), with a `warning` line. Stale fails the daily pass, so a
     series never yet read isn't stale until FIRST_READ_BY.
   - exit 0 success; last line `HOUSEPRICES_STATUS {json}`; exit 1 fetch/parse; exit 2 guard
   - --check never writes; --fixture-dir <dir> reads oecd.xml and bis.csv there instead */
import { readFileSync, existsSync } from "node:fs";
import { TRACKER_UA, FETCH_TRIES, writeAtomic } from "./extract-common.mjs";

const OUT = "data/house-prices.json";
export const URLS = {
  oecd: "https://sdmx.oecd.org/public/rest/data/OECD.ECO.MPD,DSD_AN_HOUSE_PRICES@DF_HOUSE_PRICES,1.0/AUS.Q.HPI_YDH.IX/all",
  bis: "https://stats.bis.org/api/v1/data/WS_SPP/Q..R.628?format=csv",
};
/* the BIS's code for each, and the name drawn */
export const AREAS = { AE: "United Arab Emirates", AT: "Austria", AU: "Australia", BE: "Belgium", BG: "Bulgaria", BR: "Brazil",
  CA: "Canada", CH: "Switzerland", CL: "Chile", CN: "China", CO: "Colombia", CY: "Cyprus", CZ: "Czechia", DE: "Germany",
  DK: "Denmark", EE: "Estonia", ES: "Spain", FI: "Finland", FR: "France", GB: "United Kingdom", GR: "Greece",
  HK: "Hong Kong", HR: "Croatia", HU: "Hungary", ID: "Indonesia", IE: "Ireland", IL: "Israel", IN: "India", IS: "Iceland",
  IT: "Italy", JP: "Japan", KR: "South Korea", LT: "Lithuania", LU: "Luxembourg", LV: "Latvia", MA: "Morocco",
  MK: "North Macedonia", MT: "Malta", MX: "Mexico", MY: "Malaysia", NL: "Netherlands", NO: "Norway", NZ: "New Zealand",
  PE: "Peru", PH: "Philippines", PL: "Poland", PT: "Portugal", RO: "Romania", RS: "Serbia", RU: "Russia",
  SA: "Saudi Arabia", SE: "Sweden", SG: "Singapore", SI: "Slovenia", SK: "Slovakia", TH: "Thailand", TR: "Turkey",
  US: "United States", XM: "Euro area", ZA: "South Africa" };
const AGGREGATES = new Set(["XW", "4T", "5R"]);
const END = { Q1: "03-31", Q2: "06-30", Q3: "09-30", Q4: "12-31" };
/* the newest quarter is published within about seven months of its end */
const STALE_DAYS = 250;
/* the OECD's server was failing when the chart was built: unread after this day, it is stale */
export const FIRST_READ_BY = "2026-12-14";
export const staleSeries = (newest, now = Date.now()) => Object.entries(newest)
  .filter(([, d]) => (d ? (now - Date.parse(d)) / 864e5 > STALE_DAYS : now > Date.parse(FIRST_READ_BY))).map(([k]) => k);

/* one line of CSV → its fields, quoted or not */
const fields = (line) => [...line.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)].map((m) => m[1].replace(/^"|"$/g, "").replace(/""/g, '"'));
/* SDMX CSV → { area: [[quarter end, value]] }, oldest first, of the rows matching `want` */
export function quarterly(csv, want = {}) {
  const [head, ...lines] = csv.replace(/^﻿/, "").trim().split(/\r?\n/);
  const col = fields(head);
  const at = (n) => { const i = col.indexOf(n); if (i < 0) throw new Error("no column " + n); return i; };
  const [a, t, v] = ["REF_AREA", "TIME_PERIOD", "OBS_VALUE"].map(at);
  const keys = Object.entries(want).map(([k, w]) => [at(k), w]);
  const by = {};
  for (const line of lines) {
    const c = fields(line);
    if (c[v] === "" || c[v] === "NaN" || keys.some(([i, w]) => c[i] !== w)) continue;
    const q = /^(\d{4})-(Q[1-4])$/.exec(c[t]);
    if (!q) throw new Error("not a quarter: " + c[t]);
    const date = q[1] + "-" + END[q[2]];
    (by[c[a]] ||= new Map());
    if (by[c[a]].has(date)) throw new Error("two series for " + c[a] + " at " + date);
    by[c[a]].set(date, Math.round(Number(c[v]) * 100) / 100);
  }
  return Object.fromEntries(Object.entries(by).map(([k, m]) => [k, [...m.keys()].sort().map((d) => [d, m.get(d)])]));
}

/* the OECD's native GenericData form, for when its CSV conversion fails */
export function quarterlyXml(xml, want = {}) {
  const by = {};
  for (const [, series] of xml.matchAll(/<generic:Series\b([\s\S]*?)<\/generic:Series>/g)) {
    const keyText = series.split("</generic:SeriesKey>")[0];
    const key = Object.fromEntries([...keyText.matchAll(/<generic:Value\b[^>]*\bid="([^"]+)"[^>]*\bvalue="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    if (Object.entries(want).some(([k, w]) => key[k] !== w)) continue;
    for (const [, obs] of series.matchAll(/<generic:Obs\b([\s\S]*?)<\/generic:Obs>/g)) {
      const t = /<generic:ObsDimension\b[^>]*\bvalue="([^"]+)"/.exec(obs)?.[1];
      const v = /<generic:ObsValue\b[^>]*\bvalue="([^"]+)"/.exec(obs)?.[1];
      if (v === undefined || v === "" || v === "NaN") continue;
      const q = /^(\d{4})-(Q[1-4])$/.exec(t || "");
      if (!q) throw new Error("not a quarter: " + t);
      const date = q[1] + "-" + END[q[2]];
      const a = key.REF_AREA;
      (by[a] ||= new Map());
      if (by[a].has(date)) throw new Error("two series for " + a + " at " + date);
      by[a].set(date, Math.round(Number(v) * 100) / 100);
    }
  }
  return Object.fromEntries(Object.entries(by).map(([k, m]) => [k, [...m.keys()].sort().map((d) => [d, m.get(d)])]));
}

const quarterNo = (d) => +d.slice(0, 4) * 4 + Math.ceil(+d.slice(5, 7) / 3) - 1;
/* a series as it is filed: its first quarter and a value a quarter after it. A gap ends it: only
   the unbroken run up to the newest quarter is kept */
export function run(rows) {
  let from = rows.length - 1;
  while (from > 0 && quarterNo(rows[from][0]) - quarterNo(rows[from - 1][0]) === 1) from--;
  return { from: rows[from][0], v: rows.slice(from).map((r) => r[1]) };
}
export const quarterEnd = (from, i) => {
  const n = quarterNo(from) + i;
  return Math.floor(n / 4) + "-" + END["Q" + (n % 4 + 1)];
};
export const rowsOf = (s) => s.v.map((v, i) => [quarterEnd(s.from, i), v]);

export function guard(next, before) {
  const bad = [];
  const check = (name, s, was, first) => {
    if (!s || !s.v.length) { bad.push(name + ": no figures"); return; }
    if (first && s.from > first) bad.push(`${name}: now starts at ${s.from}`);
    if (was && quarterEnd(s.from, s.v.length - 1) < quarterEnd(was.from, was.v.length - 1)) bad.push(`${name}: ends earlier than before`);
    if (was && s.v.length < was.v.length - 4) bad.push(`${name}: ${s.v.length} quarters (had ${was.v.length})`);
    if (!s.v.every((v) => v > 0 && v < 2000)) bad.push(name + ": a figure out of range");
  };
  /* once read, it may not be lost */
  if (next.incomes || before?.incomes) check("incomes", next.incomes, before?.incomes, "1970-03-31");
  check("real AU", next.real.AU, before?.real.AU, "1970-03-31");
  if (Object.keys(next.real).length < Math.max(50, Object.keys(before?.real || {}).length - 2)) bad.push(`real: only ${Object.keys(next.real).length} economies`);
  for (const [k, was] of Object.entries(before?.real || {})) if (next.real[k]) check("real " + k, next.real[k], was);
  return bad;
}

async function pull(id) {
  const i = process.argv.indexOf("--fixture-dir");
  if (i >= 0) return readFileSync(process.argv[i + 1] + "/" + id + (id === "oecd" ? ".xml" : ".csv"), "utf8");
  let last;
  for (let n = 0; n < FETCH_TRIES; n++) {
    try {
      const res = await fetch(URLS[id], { headers: { "user-agent": TRACKER_UA }, signal: AbortSignal.timeout(90000) });
      if (!res.ok) throw Object.assign(new Error("HTTP " + res.status), { httpStatus: res.status, sourceUrl: URLS[id] });
      return await res.text();
    } catch (e) { last = e; }
  }
  throw Object.assign(new Error(id + ": " + last.message), { httpStatus: last?.httpStatus, sourceUrl: last?.sourceUrl });
}

export function bisOutageError(e) {
  return e?.sourceUrl === URLS.bis && e.httpStatus >= 500 && e.httpStatus < 600;
}

async function main() {
  const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
  let oecd = null;
  try { oecd = quarterlyXml(await pull("oecd"), { MEASURE: "HPI_YDH" }).AUS; }
  catch (e) { console.log("warning OECD not read (" + e.message + "); the figures on file stand"); }
  const bis = quarterly(await pull("bis"));
  const unknown = Object.keys(bis).filter((k) => !AREAS[k] && !AGGREGATES.has(k));
  const real = Object.fromEntries(Object.keys(AREAS).filter((k) => bis[k]?.length).map((k) => [k, run(bis[k])]));
  const next = { incomes: oecd ? (oecd.length ? run(oecd) : null) : old?.incomes || null, real };
  const bad = guard(next, old);
  if (bad.length) { console.error(bad.slice(0, 8).join("\n")); process.exit(2); }
  const about = "Behind the house prices chart on Dawn’s economy page. Each series: from, its first quarter’s end, and v, a value for every quarter after. incomes: Australia’s house price-to-income ratio, an index (OECD, DSD_AN_HOUSE_PRICES, HPI_YDH). real: by BIS area code, house prices less consumer price inflation, 2010 = 100 (BIS WS_SPP, quarterly, real, index). Built by .build/house-prices.mjs, never hand-edit.";
  const text = '{\n "_about": ' + JSON.stringify(about) + ',\n "incomes": ' + JSON.stringify(next.incomes) + ',\n "real": {\n  '
    + Object.entries(real).map(([k, s]) => JSON.stringify(k) + ": " + JSON.stringify(s)).join(",\n  ") + "\n }\n}\n";
  const changed = !old || JSON.stringify([old.incomes, old.real]) !== JSON.stringify([next.incomes, real]);
  if (changed && !process.argv.includes("--check")) writeAtomic(OUT, text);
  const end = (s) => (s ? quarterEnd(s.from, s.v.length - 1) : null);
  const newest = { incomes: end(next.incomes), real: end(real.AU) };
  console.log("HOUSEPRICES_STATUS " + JSON.stringify({ changed, newest, unknown,
    stale: staleSeries(newest) }));
}
if (process.argv[1] && process.argv[1].endsWith("house-prices.mjs")) main().catch((e) => {
  if (bisOutageError(e) && existsSync(OUT)) {
    const old = JSON.parse(readFileSync(OUT, "utf8"));
    const end = (s) => (s ? quarterEnd(s.from, s.v.length - 1) : null);
    const newest = { incomes: end(old.incomes), real: end(old.real.AU) };
    console.log(`warning BIS: ${e.message}; the filed house-price rows stand`);
    console.log("HOUSEPRICES_STATUS " + JSON.stringify({ changed: false, newest, unknown: [], stale: staleSeries(newest), blocked: ["bis"] }));
    return;
  }
  console.error(e.message);
  process.exit(1);
});
