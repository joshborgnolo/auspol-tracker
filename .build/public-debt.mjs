/* public-debt.mjs – builds data/public-debt.json, behind the debt chart on Dawn's economy page.
   Never hand-entered. All from the IMF's DataMapper API (imf.org/external/datamapper/api/v1):
     long  – Australia's gross public debt as a % of GDP, yearly from 1861 (indicator `d`, Public
             Finances in Modern History). What it counts changes over the century: it is the
             nearest long record, not a series with one definition.
     gross – general government gross debt, % of GDP, every OECD member and the IMF's advanced
             economies, yearly from 1990 where they have it (Fiscal Monitor, G_XWDG_G01_GDP_PT).
     net   – general government net debt (gross debt less its financial assets), same set where
             the IMF has it (GGXWDN_G01_GDP_PT). Fewer countries and years than gross.
   gross and net run on past the present: the IMF's figures from its vintage's own year are
   projections (`projectFrom`), the year its newest file was last changed. The chart draws them
   dashed for Australia and stops the other countries at the year before.
   Every series is { from, v }: its first year and a value for every year after it, an unbroken
   run to its newest.

   Run by the daily crosstabs pass (.build/crosstabs-updater.sh). The IMF revises whole histories,
   so every run reads them whole and writes only on a change.
   - exit 0 success; last line `PUBLICDEBT_STATUS {json}`; exit 1 fetch/parse; exit 2 guard
   - --check never writes; --fixture-dir <dir> reads d.json, gross.json, net.json, indicators.json */
import { readFileSync, existsSync } from "node:fs";
import { TRACKER_UA, FETCH_TRIES, writeAtomic } from "./extract-common.mjs";
import { AREAS } from "./tax-burden.mjs";

const OUT = "data/public-debt.json";
const API = "https://www.imf.org/external/datamapper/api/v1/";
export const CODES = { long: "d", gross: "G_XWDG_G01_GDP_PT", net: "GGXWDN_G01_GDP_PT" };
export const URLS = { d: API + CODES.long, gross: API + CODES.gross, net: API + CODES.net, indicators: API + "indicators" };
/* the IMF's group for the comparison line */
export const AVERAGE = "ADVEC";
export { AREAS };
/* the long record is updated once a year (December); the Fiscal Monitor twice, so it reaches the present */
const STALE_YEARS = { long: 3, gross: 0, net: 0 };
export const staleSeries = (newest, now = new Date().getUTCFullYear()) => Object.entries(newest).filter(([k, y]) => !y || now - y > STALE_YEARS[k]).map(([k]) => k);

/* the DataMapper's { values: { code: { COUNTRY: { "1990": v } } } } → { COUNTRY: { from, v } } of the countries asked for */
export function series(json, code, keep) {
  const all = json?.values?.[code];
  if (!all) throw new Error("no values for " + code);
  const out = {};
  for (const k of keep) {
    const m = all[k];
    if (!m) continue;
    const ys = Object.keys(m).map(Number).filter((y) => Number.isFinite(m[y])).sort((a, b) => a - b);
    if (!ys.length) continue;
    let from = ys.length - 1;
    while (from > 0 && ys[from] - ys[from - 1] === 1) from--;
    out[k] = { from: ys[from], v: ys.slice(from).map((y) => Math.round(m[y] * 10) / 10) };
  }
  return out;
}
export const newestYear = (s) => s.from + s.v.length - 1;

export function guard(next, before, now = new Date().getUTCFullYear()) {
  const bad = [];
  const check = (name, s, was, first, lastBy) => {
    if (!s || !s.v.length) { bad.push(name + ": no figures"); return; }
    if (first && s.from > first) bad.push(`${name}: now starts in ${s.from}`);
    if (lastBy && newestYear(s) < lastBy) bad.push(`${name}: ends in ${newestYear(s)}`);
    if (was && newestYear(s) < newestYear(was)) bad.push(`${name}: ends earlier than before`);
    if (was && s.v.length < was.v.length - 2) bad.push(`${name}: ${s.v.length} years (had ${was.v.length})`);
    if (!s.v.every((v) => v > -300 && v < 600)) bad.push(name + ": a figure out of range");
  };
  check("long AUS", next.long.AUS, before?.long.AUS, 1861, now - 3);
  check("gross AUS", next.gross.AUS, before?.gross.AUS, 1990, now);
  check("net AUS", next.net.AUS, before?.net.AUS, 1990, now);
  check("gross average", next.gross[AVERAGE], before?.gross[AVERAGE], 2001, now);
  if (Object.keys(next.gross).length < 32) bad.push("gross: only " + Object.keys(next.gross).length + " countries");
  if (Object.keys(next.net).length < 25) bad.push("net: only " + Object.keys(next.net).length + " countries");
  /* net debt can't exceed gross by more than the assets it nets off going negative */
  const g = next.gross.AUS, n = next.net.AUS;
  if (g && n) for (let y = Math.max(g.from, n.from); y <= Math.min(newestYear(g), newestYear(n)); y++) if (n.v[y - n.from] > g.v[y - g.from] + 0.05) { bad.push(`AUS ${y}: net debt above gross`); break; }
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

async function main() {
  const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
  const [d, gross, net, ind] = await Promise.all(["d", "gross", "net", "indicators"].map(async (id) => JSON.parse(await pull(id))));
  const keep = [...Object.keys(AREAS), AVERAGE];
  const src = (k) => ind.indicators?.[CODES[k]];
  const stamp = src("gross")?.["last-modified"];
  const projectFrom = stamp ? +stamp.slice(0, 4) : NaN;
  const next = { long: series(d, CODES.long, ["AUS"]), gross: series(gross, CODES.gross, keep), net: series(net, CODES.net, keep), projectFrom };
  const bad = guard(next, old);
  if (bad.length) { console.error(bad.slice(0, 8).join("\n")); process.exit(2); }
  const sources = { long: src("long")?.source, gross: src("gross")?.source, net: src("net")?.source };
  const about = "Behind the debt chart on Dawn’s economy page, all from the IMF DataMapper. Each series: from, its first year, and v, a value for every year after, as a % of GDP. long: Australia’s gross public debt (Public Finances in Modern History). gross: general government gross debt (Fiscal Monitor), by ISO code, and ADVEC, the IMF’s advanced economies. net: general government net debt. projectFrom: the first year the IMF’s Fiscal Monitor figures are projections (the year of its vintage). Built by .build/public-debt.mjs, never hand-edit.";
  const block = (o) => "{\n  " + Object.entries(o).map(([k, s]) => JSON.stringify(k) + ": " + JSON.stringify(s)).join(",\n  ") + "\n }";
  const text = '{\n "_about": ' + JSON.stringify(about) + ',\n "sources": ' + JSON.stringify(sources) + ',\n "projectFrom": ' + projectFrom + ',\n "long": ' + block(next.long) + ',\n "gross": ' + block(next.gross) + ',\n "net": ' + block(next.net) + "\n}\n";
  const cmp = (o) => JSON.stringify([o.long, o.gross, o.net, o.projectFrom, o.sources]);
  const changed = !old || cmp(old) !== cmp({ ...next, sources });
  if (changed && !process.argv.includes("--check")) writeAtomic(OUT, text);
  const newest = { long: newestYear(next.long.AUS), gross: newestYear(next.gross.AUS), net: newestYear(next.net.AUS) };
  console.log("PUBLICDEBT_STATUS " + JSON.stringify({ changed, newest, stale: staleSeries(newest) }));
}
if (process.argv[1] && process.argv[1].endsWith("public-debt.mjs")) main().catch((e) => { console.error(e.message); process.exit(1); });
