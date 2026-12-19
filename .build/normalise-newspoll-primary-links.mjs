import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { NEWSPOLL_2016_CHANGES } from "./newspoll-2016-cycle-changes.mjs";
import { NEWSPOLL_2019_PRIMARY_SOURCES } from "./backfill-newspoll-2019-metadata.mjs";
import { writeAtomic } from "./atomic-write.mjs";

const RECOVERED = new Map(Object.entries(NEWSPOLL_2019_PRIMARY_SOURCES));
for (const change of NEWSPOLL_2016_CHANGES) if (change.primary) RECOVERED.set(change.date, change.primary);
RECOVERED.set("2017-03-19", "https://www.theaustralian.com.au/national-affairs/newspoll/newspoll-coalition-wins-back-deserters-to-regain-ground-against-labor/news-story/eee9458a078b96ca9d7b3368efec3096");
RECOVERED.set("2017-06-18", "https://theaustralianatnewscorpau.files.wordpress.com/2017/06/web_newspoll_leaders.pdf");
RECOVERED.set("2018-02-03", "https://www.theaustralian.com.au/news/malcolm-turnbull-extends-lead-as-preferred-pm-as-coalition-hit-back-in-polls/news-story/72975538619bedb61b0b508371b34ab7");

const SCOPED_CYCLES = new Set(["2016", "2019", "2022", "2025", "current"]);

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
        if (pb) { changes.push({ cycle, date: p.date, key: "releaseUrl", before: p.releaseUrl, after: pb }); p.releaseUrl = pb; }
      } else {
        if (pb) { changes.push({ cycle, date: p.date, key: "releaseUrl", before: p.releaseUrl, after: pb }); p.releaseUrl = pb; }
        if (original !== null) changes.push({ cycle, date: p.date, key: "url", before: original, after: null });
        p.url = null;
        unresolved.push({ cycle, date: p.date, pollBludgerWitness: p.releaseUrl, reason: "no verified Australian primary article URL" });
      }
    }
  }
  return { changes, unresolved };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "polls.json");
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const result = normaliseNewspollPrimaryLinks(data);
  console.log(JSON.stringify({ apply: process.argv.includes("--apply"), result }, null, 2));
  if (process.argv.includes("--apply") && result.changes.length) writeAtomic(file, JSON.stringify(data, null, 2) + "\n");
}
