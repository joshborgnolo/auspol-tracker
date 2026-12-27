#!/usr/bin/env node
/* The leaders' ratings and preferred prime minister by group, brought up to date in one go, and the alarm for a
   poll whose tables by group never arrived. Run every day by crosstabs-updater.sh, after the updaters have saved
   each new poll's own tables:

     Resolve, DemosAU, RedBridge/Accent, Essential   from what their updaters have saved
     Freshwater Strategy   its workbooks, looked for here (freshwater-workbooks.mjs)
     Newspoll              each quarter's tables, where newspoll-updater.sh could find them

   Last line LEADERGROUPS_STATUS {json}:
     changed    a store or a saved source moved
     added      the new readings
     problems   what threw; that house keeps what it had and the others carry on. The run fails.
     unknown    a person, group or question a reader doesn't know and left out: someone maps it
     stale      a poll the site shows whose tables by group are still not on file LAG days after fieldwork
     reminders  a Newspoll quarter filed without its leader tables
   NONE_PRINTED holds the polls checked by hand that printed no tables by group. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { run as freshwater } from "./freshwater-workbooks.mjs";
import { run as newspollQuarterly } from "./newspoll-quarterly-leadership.mjs";
import { run as ratings } from "./leader-rating-subgroups.mjs";
import { run as questions } from "./leader-questions-by-group.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIB_MODE = !process.argv[1] || path.resolve(process.argv[1]) !== fileURLToPath(import.meta.url);
const DAY = 864e5, apart = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY;

/* the houses that print the leaders by group with every poll, as polls.json and the stores name them. Essential
   has done it only now and then, so a poll of its without them is not late. */
export const EVERY_POLL = { Resolve: { house: "Resolve", lag: 10 }, DemosAU: { house: "DemosAU", lag: 10 }, "RedBridge/Accent": { house: "RedBridge/Accent", lag: 14 }, Freshwater: { house: "Freshwater Strategy", lag: 14 } };
export const NONE_PRINTED = new Set([
  "ratings|DemosAU|2026-01-06",            // national figures only
  "ratings|RedBridge/Accent|2026-03-27",   // no report by group: national figures in later reports
  "ratings|RedBridge/Accent|2026-12-03",   // reported by the AFR alone; Accent put out no report
  "preferred|RedBridge/Accent|2026-03-27",
  "preferred|RedBridge/Accent|2026-12-03",
]);
/* polls since the 2025 election with no tables by group on file, once `lag` days have passed */
export function overdue({ polls, ratingWaves, preferredWaves, now, from = "2025-05-04" }) {
  const out = [], today = new Date(now).toISOString().slice(0, 10);
  const byGroup = (w) => (w.leaders ? w.leaders.some((l) => Object.keys(l.dims).length) : Object.keys(w.dims).length);
  for (const [kind, rows, waves] of [["ratings", polls.approval, ratingWaves], ["preferred", polls.ppm, preferredWaves]])
    for (const r of rows) {
      const spec = EVERY_POLL[r.firm];
      if (!spec || r.date < from || (Date.parse(today) - Date.parse(r.date)) / DAY < spec.lag || NONE_PRINTED.has(`${kind}|${r.firm}|${r.date}`)) continue;
      if (!waves.some((w) => w.house === spec.house && apart(w.date, r.date) <= 3 && byGroup(w))) out.push(`${r.firm} ${r.date} ${kind === "ratings" ? "leader ratings" : "preferred prime minister"} by group`);
    }
  return [...new Set(out)];
}

export async function run({ now = Date.now(), root = ROOT, jobs = { freshwater, newspollQuarterly, ratings, questions } } = {}) {
  const out = { changed: false, added: [], problems: [], unknown: [], stale: [], reminders: [], waiting: [], warnings: [] };
  const step = async (name, job, take) => {
    try { const r = await job(); out.changed ||= !!r.changed; take(r); }
    catch (e) { out.problems.push(`${name}: ${String(e?.message || e).slice(0, 240)}`); }
  };
  const each = (key, list = []) => { for (const x of list) if (!out[key].includes(x)) out[key].push(x); };
  // Freshwater's site being down is no news: a poll of theirs that stays unread is caught by `stale`
  try { const r = await jobs.freshwater(); out.changed ||= !!r.changed; each("problems", r.problems); each("warnings", r.warnings); }
  catch (e) { each("warnings", [`Freshwater's page of polls: ${String(e?.message || e).slice(0, 200)}`]); }
  await step("Newspoll's quarters", jobs.newspollQuarterly, (r) => { each("problems", r.problems); each("reminders", r.waiting); each("added", r.added.map((d) => `Newspoll (quarterly) ${d}`)); });
  for (const [name, job] of [["leader ratings", jobs.ratings], ["leader questions", jobs.questions]])
    await step(name, job, (r) => { for (const k of ["added", "problems", "unknown", "waiting"]) each(k, r[k]); });
  const read = (file) => JSON.parse(fs.readFileSync(path.join(root, "data", file), "utf8"));
  out.stale = overdue({ polls: read("polls.json"), ratingWaves: read("leader-rating-subgroups.json").waves, preferredWaves: read("preferred-pm-subgroups.json").waves, now });
  return out;
}

if (!LIB_MODE) run().then((r) => {
  for (const [word, list] of [["warning", [...r.warnings, ...r.problems]], ["pending", r.waiting], ["reminder", r.reminders]]) for (const x of list) console.log(`${word} ${x}`);
  // the wrapper reads these lists up to their closing bracket
  const plain = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Array.isArray(v) ? v.map((x) => x.replace(/[[\]"]/g, "'")) : v]));
  console.log(`LEADERGROUPS_STATUS ${JSON.stringify(plain)}`);
}).catch((e) => { console.error(e); process.exit(1); });
