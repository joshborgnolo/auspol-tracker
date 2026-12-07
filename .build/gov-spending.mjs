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
   recent runs on past the present: the IMF's figures from its vintage's own year are projections
   (`projectFrom`, the year its file was last changed), drawn dashed for Australia; the other
   countries stop at the year before.
   Every series is { from, v }: its first year and a value for every year after it, an unbroken run
   to its newest.

   Run by the daily crosstabs pass (.build/crosstabs-updater.sh). The IMF revises whole histories,
   so every run reads them whole and writes only on a change.
   - exit 0 success; last line `GOVSPEND_STATUS {json}`; exit 1 fetch/parse; exit 2 guard
   - --check never writes; --fixture-dir <dir> reads exp.json, recent.json, indicators.json */
import { readFileSync, existsSync } from "node:fs";
import { TRACKER_UA, FETCH_TRIES, writeAtomic } from "./extract-common.mjs";
import { AREAS } from "./tax-burden.mjs";
import { series, newestYear } from "./public-debt.mjs";

const OUT = "data/gov-spending.json";
const API = "https://www.imf.org/external/datamapper/api/v1/";
export const CODES = { long: "exp", recent: "G_X_G01_GDP_PT" };
export const URLS = { exp: API + CODES.long, recent: API + CODES.recent, indicators: API + "indicators" };
export const AVERAGE = "ADVEC";
export { AREAS };
/* the first year of the long record's wider count: the guard refuses a file where the jump has moved */
export const SPEND_BREAK = 1960;
const STALE_YEARS = { long: 3, recent: 0 };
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
  const [exp, recent, ind] = await Promise.all(["exp", "recent", "indicators"].map(async (id) => JSON.parse(await pull(id))));
  const src = (k) => ind.indicators?.[CODES[k]];
  const stamp = src("recent")?.["last-modified"];
  const projectFrom = stamp ? +stamp.slice(0, 4) : NaN;
  const next = { long: series(exp, CODES.long, ["AUS"]), recent: series(recent, CODES.recent, [...Object.keys(AREAS), AVERAGE]), projectFrom };
  const bad = guard(next, old);
  if (bad.length) { console.error(bad.slice(0, 8).join("\n")); process.exit(2); }
  const sources = { long: src("long")?.source, recent: src("recent")?.source };
  const about = "Behind the spending chart on Dawn’s economy page, all from the IMF DataMapper. Each series: from, its first year, and v, a value for every year after, as a % of GDP. long: Australia’s government expenditure (Public Finances in Modern History); its count widens in 1960. recent: general government total expenditure (Fiscal Monitor), by ISO code, and ADVEC, the IMF’s advanced economies. projectFrom: the first year the Fiscal Monitor figures are projections (the year of its vintage). Built by .build/gov-spending.mjs, never hand-edit.";
  const block = (o) => "{\n  " + Object.entries(o).map(([k, s]) => JSON.stringify(k) + ": " + JSON.stringify(s)).join(",\n  ") + "\n }";
  const text = '{\n "_about": ' + JSON.stringify(about) + ',\n "sources": ' + JSON.stringify(sources) + ',\n "projectFrom": ' + projectFrom + ',\n "long": ' + block(next.long) + ',\n "recent": ' + block(next.recent) + "\n}\n";
  const cmp = (o) => JSON.stringify([o.long, o.recent, o.projectFrom, o.sources]);
  const changed = !old || cmp(old) !== cmp({ ...next, sources });
  if (changed && !process.argv.includes("--check")) writeAtomic(OUT, text);
  const newest = { long: newestYear(next.long.AUS), recent: newestYear(next.recent.AUS) };
  console.log("GOVSPEND_STATUS " + JSON.stringify({ changed, newest, stale: staleSeries(newest) }));
}
if (process.argv[1] && process.argv[1].endsWith("gov-spending.mjs")) main().catch((e) => { console.error(e.message); process.exit(1); });
