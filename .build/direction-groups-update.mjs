#!/usr/bin/env node
/* National direction by group, brought up to date, and the alarm for a poll whose tables by group never arrived. Run every
   day by crosstabs-updater.sh. .build/docs/direction-groups.md says where each pollster's tables come from.

     Essential, RedBridge/Accent, Roy Morgan   filed by their own updaters as the poll goes up
     Freshwater Strategy                       read here from its workbooks (freshwater-direction-groups.mjs)

   Last line DIRGROUPS_STATUS {json}:
     changed    a store or a saved workbook moved
     added      the new polls
     problems   what threw; what was on file stays. The run fails.
     unknown    a heading the reader doesn't know and left out: someone maps it
     stale      a poll on the site whose tables by group are still not on file `lag` days after fieldwork
   NONE_PRINTED holds the polls checked by hand that printed no tables by group, and WAITING those a person has to fetch. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { run as freshwater } from "./freshwater-direction-groups.mjs";
import { pollsOf, strangeVotes } from "./newtracker/direction-groups.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIB_MODE = !process.argv[1] || path.resolve(process.argv[1]) !== fileURLToPath(import.meta.url);
const DAY = 864e5;
/* the houses that print the question by group with every poll, and their stores. Roy Morgan's releases give men and women
   only now and then, so one without them is not late */
export const EVERY_POLL = { Essential: { store: "essential", lag: 10 }, Freshwater: { store: "freshwater", lag: 14 }, "RedBridge/Accent": { store: "redbridge", lag: 14 } };
export const NONE_PRINTED = new Set([
  "RedBridge/Accent|2025-06-30",   // read off the trend line of the November 2025 report, which gives all voters alone
]);
/* polls known to be waiting on a person: the daily run still tries for them and says so, without failing every day.
   Freshwater's site answers the updater's machine with a web page in place of this workbook (28 Dec 2026), though the link
   opens. Saved from a browser as .build/freshwater-direction-src/2026-08-26-workbook.xlsx, it is read and filed the next day */
export const WAITING = new Set(["Freshwater|2026-08-26"]);
export function overdue({ direction, stores, now, from = "2025-05-04" }) {
  const today = Date.parse(new Date(now).toISOString().slice(0, 10));
  return direction.filter((r) => {
    const spec = EVERY_POLL[r.pollster];
    if (!spec || r.date < from || (today - Date.parse(r.date)) / DAY < spec.lag || NONE_PRINTED.has(`${r.pollster}|${r.date}`) || WAITING.has(`${r.pollster}|${r.date}`)) return false;
    return !Object.entries(stores[spec.store].waves).some(([date, w]) => (w.dirRow || date) === r.date);
  }).map((r) => `${r.pollster} ${r.date} national direction by group`);
}

export async function run({ now = Date.now(), root = ROOT, job = freshwater } = {}) {
  const out = { changed: false, added: [], problems: [], unknown: [], stale: [], warnings: [] };
  try { const { store, ...r } = await job(); out.changed = r.changed; out.added = r.added.map((d) => `Freshwater ${d}`); for (const k of ["problems", "unknown", "warnings"]) out[k].push(...r[k]); }
  catch (e) { out.problems.push(`Freshwater: ${String(e?.message || e).slice(0, 240)}`); }
  const read = (file) => JSON.parse(fs.readFileSync(path.join(root, "data", file), "utf8"));
  const stores = Object.fromEntries(Object.values(EVERY_POLL).map(({ store }) => [store, read(`${store}-direction-groups.json`)]));
  out.stale = overdue({ direction: read("polls.json").direction, stores, now });
  /* a party row under a name nobody has placed would leave that party's voters out without a word */
  for (const p of pollsOf({ ...stores, roymorgan: read("roymorgan-direction-groups.json") })) out.unknown.push(...strangeVotes(p.vote).map((l) => `${p.house} ${p.date}, by vote: ${l}`));
  return out;
}

if (!LIB_MODE) run().then((r) => {
  for (const x of [...r.warnings, ...r.problems]) console.log(`warning ${x}`);
  // the wrapper reads these lists up to their closing bracket
  const plain = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Array.isArray(v) ? v.map((x) => x.replace(/[[\]"]/g, "'")) : v]));
  console.log(`DIRGROUPS_STATUS ${JSON.stringify(plain)}`);
}).catch((e) => { console.error(e); process.exit(1); });
