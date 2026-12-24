#!/usr/bin/env node
/* check-election-called.mjs – has the next federal election been called while
   the site still counts to the latest legal date?

   The site's one setting is NEXT_ELECTION_FED in .build/data-step/polls.mjs
   ({ date, announced }). Setting it is a manual edit, made once a term, so a
   wrong automatic flip can never put a false date on the masthead. This check
   is the reminder: the AEC adds each federal election to its list,
   https://www.aec.gov.au/Elections/federal_elections/, as
   "2028 federal election – Saturday 20 May 2028", once it is called.

   Exit 0  nothing to do: no election newer than the last one held is listed and
           the setting says announced: false, or the listed date is the one set.
   Exit 2  the AEC lists a newer election that the setting does not match
           (announced still false, or a different date). The workflow files a
           ci-alert issue.
   Exit 1  blind: the page no longer lists the last election held (a redesign
           would otherwise read as "not called" for ever).
   Exit 3  no answer: every try got an HTTP error or no connection. The AEC answers
           GitHub's servers 404 on some days (12, 15, 18, 19 and 22-24 Dec 2026)
           while the page is up for everyone else. A campaign runs at least 33 days,
           so the workflow lets this pass for a week, then goes red.

   --html <file> reads a saved copy of the page instead of fetching it (tests). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FETCH_TRIES, fetchText } from "./extract-common.mjs";
import { dataStepText } from "./shared/read.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const AEC = "https://www.aec.gov.au/Elections/federal_elections/";
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

export function readSetting(src) {
  const m = /const NEXT_ELECTION_FED = \{\s*date:\s*"(\d{4}-\d{2}-\d{2})",\s*announced:\s*(true|false)\s*\}/.exec(src);
  if (!m) throw new Error("data-step/polls.mjs: NEXT_ELECTION_FED not found in its expected form");
  return { date: m[1], announced: m[2] === "true" };
}

/* every "<year> federal election – <weekday> <d> <Month>[ <year>]" entry, as ISO dates */
export function listedElections(html) {
  const text = html.replace(/&ndash;|&#8211;|–/g, "-").replace(/&nbsp;|\s+/g, " ");
  const out = [];
  const re = /(\d{4}) federal election ?- ?(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) (\d{1,2}) ([A-Za-z]+)(?: (\d{4}))?/g;
  for (let m; (m = re.exec(text)); ) {
    const mo = MONTHS.indexOf(m[3].toLowerCase());
    if (mo < 0) continue;
    const y = m[4] || m[1];
    out.push({ year: +m[1], date: `${y}-${String(mo + 1).padStart(2, "0")}-${String(+m[2]).padStart(2, "0")}` });
  }
  return out;
}

export function verdict(setting, listed, lastHeld) {
  if (!listed.some((e) => e.date === lastHeld)) return { code: 1, msg: `the AEC list no longer shows the last election held (${lastHeld}); the check is blind` };
  const next = listed.filter((e) => e.date > lastHeld).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  if (!next) return { code: 0, msg: setting.announced ? `set as announced for ${setting.date}, but the AEC lists no election after ${lastHeld} yet` : `not called: the AEC lists no election after ${lastHeld}` };
  if (setting.announced && setting.date === next.date) return { code: 0, msg: `called for ${next.date}, and the site counts down to it` };
  return { code: 2, next, msg: `the AEC lists the ${next.year} federal election for ${next.date}, but NEXT_ELECTION_FED says ${JSON.stringify(setting)}. Set it to { date: "${next.date}", announced: true } in .build/data-step/polls.mjs and rebuild.` };
}

export async function officialElectionList(lastHeld, { tries = FETCH_TRIES } = {}) {
  let last;
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const { text } = await fetchText(AEC, { tries: 1, ua: "Mozilla/5.0 (auspol tracker election check)", fatalStatuses: [] });
      const listed = listedElections(text);
      // A 200 response can also be a denial page; only a trusted election anchor clears that read.
      if (listed.some((e) => e.date === lastHeld)) return listed;
      throw Object.assign(new Error(`no ${lastHeld} anchor in the AEC response`), { answered: true });
    } catch (e) { if (!last?.answered) last = e; }
    if (attempt < tries) await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
  }
  throw last;
}

async function main() {
  const arg = process.argv.indexOf("--html");
  const P = JSON.parse(fs.readFileSync(path.join(HERE, "..", "data", "polls.json"), "utf8"));
  const lastHeld = Object.values(P.elections).map((e) => e.date).sort().pop();
  let listed;
  try {
    listed = arg > 0 ? listedElections(fs.readFileSync(process.argv[arg + 1], "utf8"))
      : await officialElectionList(lastHeld);
  } catch (e) {
    console.log(`${e.answered ? "blind" : "no answer"}: could not read ${AEC}: ${e.message}`);
    process.exit(e.answered || arg > 0 ? 1 : 3);
  }
  const setting = readSetting(dataStepText());
  const v = verdict(setting, listed, lastHeld);
  console.log(v.msg);
  process.exit(v.code);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
