import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { NEWSPOLL_2016_CHANGES } from "./newspoll-2016-cycle-changes.mjs";
import { NEWSPOLL_2019_PRIMARY_SOURCES } from "./backfill-newspoll-2019-metadata.mjs";
import { writeAtomic } from "../atomic-write.mjs";

const RECOVERED = new Map(Object.entries(NEWSPOLL_2019_PRIMARY_SOURCES));
for (const change of NEWSPOLL_2016_CHANGES) if (change.primary) RECOVERED.set(change.date, change.primary);
RECOVERED.set("2017-03-19", "https://www.theaustralian.com.au/national-affairs/newspoll/newspoll-coalition-wins-back-deserters-to-regain-ground-against-labor/news-story/eee9458a078b96ca9d7b3368efec3096");
RECOVERED.set("2017-06-18", "https://theaustralianatnewscorpau.files.wordpress.com/2017/06/web_newspoll_leaders.pdf");
RECOVERED.set("2018-02-04", "https://www.theaustralian.com.au/news/malcolm-turnbull-extends-lead-as-preferred-pm-as-coalition-hit-back-in-polls/news-story/72975538619bedb61b0b508371b34ab7");

export const NEWSPOLL_SUPPLIED_PRIMARY_URLS = new Map([
  ["2017-04-02", "https://www.theaustralian.com.au/national-affairs/newspoll/newspoll-labor-gains-ground-against-coalition/news-story/ea2f0e137364713c87fc32c5489f3d3e"],
  ["2017-04-23", "https://www.theaustralian.com.au/national-affairs/newspoll/newspoll-malcolm-turnbulls-satisfaction-rating-on-the-rise/news-story/5b647895b7dbffb81caccf50ead2aae6"],
  ["2017-09-03", "https://www.theaustralian.com.au/national-affairs/newspoll-the-coalition-regains-ground-with-voters/news-story/9d063e090849d7f5ac54e704e4b61437"],
  ["2017-10-29", "https://www.theaustralian.com.au/national-affairs/turnbull-sinks-as-week-of-turmoil-takes-its-toll/news-story/ebdca78cce2b18f8a925dd2f2afb7c70"],
  ["2018-07-01", "https://www.theaustralian.com.au/national-affairs/newspoll-coalition-closes-gap-on-labor/news-story/ae47bf2bdba00dae52c6757fdee16c8f"],
  ["2022-10-30", "https://www.theaustralian.com.au/nation/newspoll-budget-fails-to-touch-the-hip-pocket/news-story/3798e8afdd185518c613fd6f08d87241"],
  ["2022-12-03", "https://www.theaustralian.com.au/nation/anthony-albanese-on-a-high-after-year-of-success-newspoll/news-story/62b116c4ad5c0cb60cf04457eb79f618"],
  ["2023-03-04", "https://www.theaustralian.com.au/nation/politics/newspoll-superannuation-a-win-with-voters-but-anthony-albanese-made-to-pay/news-story/ec2e5fb3a180bb527f8712011ac6cad8"],
  ["2023-05-13", "https://www.theaustralian.com.au/nation/politics/deflated-voters-arent-buying-treasurers-spin-on-budget/news-story/36fdc118056b6b0ca8f4ea0006501752"],
  ["2023-10-06", "https://www.theaustralian.com.au/nation/politics/labors-stocks-fall-as-support-for-the-indigenous-voice-hits-new-low/news-story/598ba848d91a9954766affb18fedee2c"],
  ["2023-11-03", "https://www.theaustralian.com.au/nation/politics/coalition-leading-on-primary-vote-as-dutton-closes-in-on-albanese/news-story/9e2c3b2e95123cbcfc8ad1604239b39a"],
  ["2024-02-23", "https://www.theaustralian.com.au/nation/politics/second-newspoll-in-a-row-shows-no-net-gain-for-labor-after-its-tax-reset/news-story/67814b9a43e96d1151f062fe5a79ce82"],
  ["2024-06-28", "https://www.theaustralian.com.au/nation/politics/newspoll-support-for-coalition-and-labor-falls-as-nuclear-debate-divides-along-party-lines/news-story/43111960c045c2df0c74c74bb08a7cf0"],
  ["2024-08-09", "https://www.theaustralian.com.au/nation/politics/newspoll-minority-rule-feared-as-coalition-rises-and-labor-falls/news-story/896ff7aceeb35fc9f84dffbd6c19a9f7"],
]);
for (const [date, url] of NEWSPOLL_SUPPLIED_PRIMARY_URLS) RECOVERED.set(date, url);

const SCOPED_CYCLES = new Set(["2013", "2016", "2019", "2022", "2025", "current"]);

export function isAustralianSource(url) {
  if (!url) return false;
  const host = new URL(url).hostname;
  return host === "theaustralian.com.au" || host.endsWith(".theaustralian.com.au") || host.endsWith("news.com.au") || host === "theaustralianatnewscorpau.files.wordpress.com";
}
const isBludger = (url) => /(^|\.)pollbludger\.net$/.test(new URL(url).hostname);

export function normaliseNewspollPrimaryLinks(data) {
  const changes = [], unresolved = [];
  const previous = JSON.parse(execFileSync("git", ["show", "HEAD:data/polls.json"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
  for (const [cycle, rows] of [...Object.entries(data.cyclePolls), ["current", data.polls]]) {
    if (!SCOPED_CYCLES.has(cycle)) {
      data.cyclePolls[cycle] = previous.cyclePolls[cycle];
      continue;
    }
    for (const p of rows) {
      const firm = cycle === "current" ? p.pollster : p.firm;
      if (firm !== "Newspoll" && firm !== "Newspoll-YouGov") continue;
      const original = p.url;
      const primary = RECOVERED.get(p.date) || (isAustralianSource(p.releaseUrl) ? p.releaseUrl : null);
      const pb = original && isBludger(original) ? original : p.releaseUrl && isBludger(p.releaseUrl) ? p.releaseUrl : null;
      if (isAustralianSource(original) && !/pollbludger\.net/.test(original)) continue;
      if (primary) {
        if (p.url !== primary) changes.push({ cycle, date: p.date, key: "url", before: original, after: primary });
        p.url = primary;
        if (pb && p.releaseUrl !== pb) { changes.push({ cycle, date: p.date, key: "releaseUrl", before: p.releaseUrl, after: pb }); p.releaseUrl = pb; }
      } else {
        if (pb && p.releaseUrl !== pb) { changes.push({ cycle, date: p.date, key: "releaseUrl", before: p.releaseUrl, after: pb }); p.releaseUrl = pb; }
        if (original !== null) changes.push({ cycle, date: p.date, key: "url", before: original, after: null });
        p.url = null;
        unresolved.push({ cycle, date: p.date, pollBludgerWitness: p.releaseUrl, reason: "no verified Australian primary article URL" });
      }
    }
  }
  return { changes, unresolved };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..", "data", "polls.json");
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const result = normaliseNewspollPrimaryLinks(data);
  console.log(JSON.stringify({ apply: process.argv.includes("--apply"), result }, null, 2));
  if (process.argv.includes("--apply") && result.changes.length) writeAtomic(file, JSON.stringify(data, null, 2) + "\n");
}
