/* population.mjs – builds data/population.json: Australia's estimated resident population each
   quarter with its two sources of growth, and the new homes completed and approved, behind the two
   population charts on Dawn's economy page. Three pulls of the ABS data API, never hand-entered:
     population – ERP_COMP_Q (National, state and territory population, cat 3101.0), from the June
                  quarter 1981; before that the ABS publishes annual figures only.
     completed  – BUILDING_ACTIVITY (cat 8752.0), dwelling units completed in new building work,
                  all sectors, Australia, original, quarterly from 1955.
     approved   – BA_GCCSA (Building Approvals, cat 8731.0), dwelling units approved in new building
                  work, all sectors, Australia, original, monthly from 1956, added into quarters
                  (only whole ones file).
     apartments – the flats, units and apartments among the approved (building type 130, so not
                  townhouses), from the September quarter 1991, the first the data API splits out.
                  Its completions split houses from all other homes only.
     privateCompleted – the completed homes built for private-sector owners (sector 1), from the
                  September quarter 1955. The rest were built for the public sector. It is taken as
                  total less private because the API's own public series (sector 5) prints 0 up to the
                  June quarter 1969, when the two others show the public homes were there.
     stock      – RES_DWELL_ST (Total value of dwellings, cat 6432.0), the number of residential
                  dwellings standing at each quarter's end, Australia, from the September quarter
                  2011, the first it is published for. Filed in thousands, as printed.
   "New" building work is the one basis both run on back to the 1950s; it leaves out the dwellings
   made by altering or converting a building (under 1% in recent years). Neither counts demolitions.

   Natural increase (births less deaths) and net overseas migration do NOT add up to the change in
   the population in every quarter. Between censuses the ABS spreads the intercensal difference (the
   gap between its running estimate and the next census) back over the quarters, so up to the last
   census applied the published change holds it too. The one-off arrivals in the count of the other
   territories (September 1993) and Norfolk Island (June 2016) also sit in that gap. Nothing here
   fills or shares it out: the three published series are filed as printed.

   Run by the daily crosstabs pass (.build/crosstabs-updater.sh). Every run re-reads the whole series
   (the ABS revises it) and writes only on a change.
   - exit 0 success; last line `POPULATION_STATUS {json}`; exit 1 fetch/parse; exit 2 guard
   - --check never writes; --fixture-dir <dir> reads population.csv, completed.csv, approved.csv,
     apartments.csv, privateCompleted.csv and stock.csv there instead of the API */
import { readFileSync, existsSync } from "node:fs";
import { TRACKER_UA, FETCH_TRIES, FETCH_TIMEOUT_MS, writeAtomic } from "./extract-common.mjs";

const OUT = "data/population.json";
const API = "https://data.api.abs.gov.au/rest/data/ABS,";
const URLS = {
  population: API + "ERP_COMP_Q,1.0.0/3+9+10.AUS.Q",
  completed: API + "BUILDING_ACTIVITY/M7.AUS..1.9.100.10.Q",
  approved: API + "BA_GCCSA/1.1.9.1.100.10.AUS.M",
  apartments: API + "BA_GCCSA/1.1.9.1.130.10.AUS.M",
  privateCompleted: API + "BUILDING_ACTIVITY/M7.AUS..1.1.100.10.Q",
};
/* each homes series: where it starts, the fewest quarters it may have, a plausible quarter, and how
   old its newest quarter may grow (completions come a quarter and a half after it ends, approvals
   a month after its last month) */
export const HOMES = {
  completed: { first: "1955-03-31", min: 280, lo: 10000, hi: 80000, stale: 220 },
  approved: { first: "1956-03-31", min: 280, lo: 10000, hi: 90000, stale: 160 },
  apartments: { first: "1991-09-30", min: 135, lo: 1000, hi: 45000, stale: 160 },
  privateCompleted: { first: "1955-09-30", min: 280, lo: 9000, hi: 80000, stale: 220 },
};
const FIRST = "1981-06-30";
const STOCK_URL = API + "RES_DWELL_ST/4.AUS.Q";
export const STOCK = { first: "2011-09-30", min: 60, lo: 8500, hi: 20000, stale: 250 };
/* the June quarter's figures arrive in mid-December, about five and a half months on */
const STALE_DAYS = 290;
const END = { Q1: "03-31", Q2: "06-30", Q3: "09-30", Q4: "12-31" };

/* SDMX CSV → [[quarter end, population, natural increase, net overseas migration]], thousands */
export function populationRows(csv) {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  const col = head.split(",");
  const at = (n) => { const i = col.indexOf(n); if (i < 0) throw new Error("no column " + n); return i; };
  const [m, r, t, v, u] = ["MEASURE", "REGION", "TIME_PERIOD", "OBS_VALUE", "UNIT_MULT"].map(at);
  const by = new Map();
  for (const line of lines) {
    const c = line.split(",");
    if (c[r] !== "AUS" || c[v] === "") continue;
    if (c[u] !== "3") throw new Error("not in thousands: " + line);
    const q = /^(\d{4})-(Q[1-4])$/.exec(c[t]);
    if (!q) throw new Error("not a quarter: " + c[t]);
    const date = q[1] + "-" + END[q[2]];
    if (!by.has(date)) by.set(date, {});
    by.get(date)[c[m]] = Number(c[v]);
  }
  return [...by.keys()].sort().map((date) => {
    const q = by.get(date), row = [date, q["10"], q["3"], q["9"]];
    if (!row.slice(1).every(Number.isFinite)) throw new Error(date + " is missing a series");
    return row;
  });
}

/* SDMX CSV of one homes series → [[quarter end, dwellings]]; months are added into whole quarters */
export function homeRows(csv) {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  const col = head.split(",");
  const at = (n) => { const i = col.indexOf(n); if (i < 0) throw new Error("no column " + n); return i; };
  const [t, v, u] = ["TIME_PERIOD", "OBS_VALUE", "UNIT_MULT"].map(at);
  const by = new Map(), seen = new Set();
  for (const line of lines) {
    const c = line.split(",");
    if (c[v] === "") continue;
    if (c[u] !== "" && c[u] !== "0") throw new Error("not a count of dwellings: " + line);
    if (seen.has(c[t])) throw new Error("two series in one pull at " + c[t]);
    seen.add(c[t]);
    const q = /^(\d{4})-(Q[1-4])$/.exec(c[t]), m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(c[t]);
    if (!q && !m) throw new Error("not a quarter or a month: " + c[t]);
    const date = q ? q[1] + "-" + END[q[2]] : m[1] + "-" + END["Q" + Math.ceil(+m[2] / 3)];
    const have = by.get(date) || { n: 0, parts: 0, want: q ? 1 : 3 };
    have.n += Number(c[v]);
    have.parts += 1;
    by.set(date, have);
  }
  return [...by.keys()].sort().filter((d) => by.get(d).parts === by.get(d).want).map((d) => [d, by.get(d).n]);
}

/* SDMX CSV of the standing stock → [[quarter end, dwellings in thousands]] */
export function stockRows(csv) {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  const col = head.split(",");
  const at = (n) => { const i = col.indexOf(n); if (i < 0) throw new Error("no column " + n); return i; };
  const [m, r, t, v, u] = ["MEASURE", "REGION", "TIME_PERIOD", "OBS_VALUE", "UNIT_MULT"].map(at);
  return lines.map((l) => l.split(",")).filter((c) => c[v] !== "").map((c) => {
    const q = /^(\d{4})-(Q[1-4])$/.exec(c[t]);
    if (!q || c[m] !== "4" || c[r] !== "AUS" || c[u] !== "3") throw new Error("not Australia's dwellings in thousands: " + c.join(","));
    return [q[1] + "-" + END[q[2]], Number(c[v])];
  }).sort((a, b) => a[0].localeCompare(b[0]));
}
export function stockGuard(rows, before = []) {
  const bad = [];
  if (!rows.length || rows[0][0] !== STOCK.first) bad.push("stock: no longer starts at " + STOCK.first);
  if (rows.length < Math.max(STOCK.min, before.length)) bad.push(`stock: only ${rows.length} quarters (had ${before.length})`);
  rows.forEach(([date, n], i) => {
    if (!(n > STOCK.lo && n < STOCK.hi)) bad.push(`stock ${date}: ${n} thousand dwellings`);
    if (i && !nextQuarter(rows[i - 1][0], date)) bad.push(`stock ${rows[i - 1][0]} → ${date}: not the next quarter`);
  });
  return bad;
}

const nextQuarter = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + +b.slice(5, 7) - +a.slice(5, 7) === 3;
export function homesGuard(id, rows, before = []) {
  const s = HOMES[id], bad = [];
  if (!rows.length || rows[0][0] !== s.first) bad.push(`${id}: no longer starts at ${s.first}`);
  if (rows.length < Math.max(s.min, before.length)) bad.push(`${id}: only ${rows.length} quarters (had ${before.length})`);
  rows.forEach(([date, n], i) => {
    if (!(n > s.lo && n < s.hi)) bad.push(`${id} ${date}: ${n} dwellings`);
    if (i && !nextQuarter(rows[i - 1][0], date)) bad.push(`${id} ${rows[i - 1][0]} → ${date}: not the next quarter`);
  });
  return bad;
}

/* what the pull must look like before it may replace the file */
export function populationGuard(rows, before = []) {
  const bad = [];
  if (!rows.length || rows[0][0] !== FIRST) bad.push("series no longer starts at " + FIRST);
  if (rows.length < Math.max(180, before.length)) bad.push(`only ${rows.length} quarters (had ${before.length})`);
  rows.forEach(([date, pop, ni, nom], i) => {
    if (!(pop > 14000 && pop < 45000)) bad.push(`${date}: population ${pop}`);
    if (!(ni > 0 && ni < 80)) bad.push(`${date}: natural increase ${ni}`);
    if (!(nom > -150 && nom < 300)) bad.push(`${date}: migration ${nom}`);
    if (!i) return;
    const p = rows[i - 1];
    if (!nextQuarter(p[0], date)) bad.push(`${p[0]} → ${date}: not the next quarter`);
    /* the widest gap on record is 7,000 (2010–11) */
    if (Math.abs(pop - p[1] - ni - nom) > 12) bad.push(`${date}: the change is ${(pop - p[1]).toFixed(1)}k, its two sources ${(ni + nom).toFixed(1)}k`);
  });
  return bad;
}

async function pull(id) {
  const i = process.argv.indexOf("--fixture-dir");
  if (i >= 0) return readFileSync(process.argv[i + 1] + "/" + id + ".csv", "utf8");
  let last;
  for (let n = 0; n < FETCH_TRIES; n++) {
    try {
      const res = await fetch(URLS[id] || STOCK_URL, { headers: { "user-agent": TRACKER_UA, accept: "application/vnd.sdmx.data+csv" }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.text();
    } catch (e) { last = e; }
  }
  throw new Error("ABS " + id + ": " + last.message);
}

const block = (key, rows) => ' "' + key + '": [\n  ' + rows.map((r) => JSON.stringify(r)).join(",\n  ") + "\n ]";

async function main() {
  const rows = populationRows(await pull("population"));
  const homes = {};
  for (const id of Object.keys(HOMES)) homes[id] = homeRows(await pull(id));
  const stock = stockRows(await pull("stock"));
  const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
  const bad = [...populationGuard(rows, old?.rows || []), ...Object.keys(HOMES).flatMap((id) => homesGuard(id, homes[id], old?.[id] || []))];
  bad.push(...stockGuard(stock, old?.stock || []));
  const all = new Map(homes.approved);
  bad.push(...homes.apartments.filter(([d, n]) => !(n < all.get(d))).map(([d]) => `apartments ${d}: not fewer than all homes approved`));
  const total = new Map(homes.completed);
  bad.push(...homes.privateCompleted.filter(([d, n]) => !(n <= total.get(d) && n > total.get(d) * 0.6)).map(([d]) => `privateCompleted ${d}: not 60–100% of all homes completed`));
  if (bad.length) { console.error(bad.slice(0, 8).join("\n")); process.exit(2); }
  const about = "Behind Dawn’s two population charts. rows: Australia’s estimated resident population by quarter, [quarter end, population, natural increase in the quarter, net overseas migration in the quarter], thousands of people as printed (ABS cat 3101.0, data API ERP_COMP_Q measures 10, 3 and 9); the two sources do not add up to the change where it also holds an intercensal difference. completed and approved: [quarter end, dwellings] in new building work, all sectors, original (ABS cat 8752.0, data API BUILDING_ACTIVITY M7; cat 8731.0, BA_GCCSA, its months added into whole quarters). apartments: the flats, units and apartments among approved (BA_GCCSA building type 130). privateCompleted: the completed built for private-sector owners (BUILDING_ACTIVITY sector 1); the rest are public sector. stock: [quarter end, residential dwellings standing, thousands] (cat 6432.0, RES_DWELL_ST measure 4). Built by .build/population.mjs, never hand-edit.";
  const next = '{\n "_about": ' + JSON.stringify(about) + ",\n" + [block("rows", rows), ...Object.keys(HOMES).map((id) => block(id, homes[id])), block("stock", stock)].join(",\n") + "\n}\n";
  const series = { population: [rows, STALE_DAYS, old?.rows], stock: [stock, STOCK.stale, old?.stock], ...Object.fromEntries(Object.keys(HOMES).map((id) => [id, [homes[id], HOMES[id].stale, old?.[id]]])) };
  const changed = !old || Object.values(series).some(([now, , was]) => JSON.stringify(was) !== JSON.stringify(now));
  if (changed && !process.argv.includes("--check")) writeAtomic(OUT, next);
  console.log("POPULATION_STATUS " + JSON.stringify({ changed,
    newest: Object.fromEntries(Object.entries(series).map(([k, [now]]) => [k, now.at(-1)[0]])),
    stale: Object.entries(series).filter(([, [now, days]]) => (Date.now() - Date.parse(now.at(-1)[0])) / 864e5 > days).map(([k]) => k) }));
}
if (process.argv[1] && process.argv[1].endsWith("population.mjs")) main().catch((e) => { console.error(e.message); process.exit(1); });
