/* data/abs-releases.json — when the ABS next publishes each series on /dawn/economy/, for the
   countdown in that page's top bar. The dates are the Bureau's own: every publication's
   latest-release page lists its coming releases ("Next Release 17/12/2026" over the title).
   Nothing is projected. Run daily by .build/crosstabs-updater.sh.

   - A page that won't load keeps the dates on file (a warning); a page that loads and lists no
     date is a changed page, and fails the run.
   - One release a period: building approvals lists a second, later release of the same month.
   - The file is rewritten only when a date or a title moves, so a quiet day leaves the tree clean.
   - stale: a publication whose dates on file have all passed.
   - exit 0 success; last line `ABSREL_STATUS {json}`; exit 1 a page with no dates.
     --check reads without writing. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TRACKER_UA, FETCH_TRIES, FETCH_TIMEOUT_MS, writeAtomic } from "./extract-common.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "data", "abs-releases.json");
const BASE = "https://www.abs.gov.au/statistics/";

/* the publications the economy page charts, each under the name the bar gives it */
export const PUBLICATIONS = [
  ["cpi", "ABS inflation", "economy/price-indexes-and-inflation/consumer-price-index-australia"],
  ["labour", "ABS jobs", "labour/employment-and-unemployment/labour-force-australia"],
  ["accounts", "ABS national accounts", "economy/national-accounts/australian-national-accounts-national-income-expenditure-and-product"],
  ["earnings", "ABS earnings", "labour/earnings-and-working-conditions/average-weekly-earnings-australia"],
  ["population", "ABS population", "people/population/national-state-and-territory-population"],
  ["completions", "ABS homes completed", "industry/building-and-construction/building-activity-australia"],
  ["approvals", "ABS home approvals", "industry/building-and-construction/building-approvals-australia"],
].map(([id, name, slug]) => ({ id, name, url: BASE + slug + "/latest-release" }));

const text = (s) => s.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;|&#x27;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/* a latest-release page → [{date, title}], soonest first, the first date of each title */
export function nextReleases(html) {
  const out = [], seen = new Set();
  const re = /Next Release\s+(\d{1,2})\/(\d{1,2})\/(\d{4})\s*<br\s*\/?>\s*<span class="future-release">([\s\S]*?)<\/span>/g;
  for (const m of html.matchAll(re)) {
    const [d, mo, y] = [+m[1], +m[2], +m[3]], iso = new Date(Date.UTC(y, mo - 1, d)).toISOString().slice(0, 10);
    if (+iso.slice(8) !== d || +iso.slice(5, 7) !== mo) throw new Error("not a date: " + m[0]);
    out.push({ date: iso, title: text(m[4]) });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .filter((r) => !seen.has(r.title) && !!seen.add(r.title));
}

async function pull(url) {
  let last;
  for (let i = 0; i < FETCH_TRIES; i++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": TRACKER_UA }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.text();
    } catch (e) { last = e; }
  }
  throw last;
}

async function main() {
  const old = fs.existsSync(OUT) ? fs.readFileSync(OUT, "utf8") : "";
  const had = new Map((old ? JSON.parse(old).publications : []).map((p) => [p.id, p.releases]));
  const bad = [], publications = [];
  for (const p of PUBLICATIONS) {
    let releases = had.get(p.id) || [];
    try {
      const html = await pull(p.url), found = nextReleases(html);
      if (found.length) releases = found;
      else bad.push(p.id);
    } catch (e) {
      console.log(`warning ${p.id}: ${e.message}; the dates on file are kept`);
    }
    publications.push({ ...p, releases });
  }
  const next = JSON.stringify({ source: "Australian Bureau of Statistics, each publication's latest-release page", publications }, null, 2) + "\n";
  const changed = next !== old;
  if (changed && !process.argv.includes("--check")) writeAtomic(OUT, next);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
  const stale = publications.filter((p) => !p.releases.some((r) => r.date >= today)).map((p) => p.id);
  if (bad.length) {
    console.error("Error: no \"Next Release\" date read from: " + bad.join(", "));
    process.exitCode = 1;
  }
  console.log("ABSREL_STATUS " + JSON.stringify({ changed, stale }));
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
