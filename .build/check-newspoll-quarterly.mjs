#!/usr/bin/env node
/* Newspoll's quarterly breakdowns: is one out that the site doesn't have? Like check-newspoll-release.mjs, its
   FAILURE is the message (the `quarterly` job of newspoll-watch.yml), and it writes nothing.

   The Australian prints a quarter's vote and leader ratings by state, age and so on in charts inside a subscriber
   story, about four times a year. newspoll-updater.sh files them by itself when the quarter's tables PDF is up, or
   when the laptop's own signed-in run can read the story. When neither happens this says so on the day the story is
   listed, with what to do. Two cases fail:
     unread    a quarterly story newer than the last quarter on file, which nothing here could read
     no leaders   a quarter whose vote by group is filed and whose leader ratings by group are not
   A search page that won't load passes, with a line saying so. */
import { run as quarterly } from "./extract-newspoll-quarterly.mjs";
import { run as leadership } from "./newspoll-quarterly-leadership.mjs";

/* stories read by a person and found not to be a federal quarterly breakdown: their address goes here, or they are
   reported every day until they drop out of the search */
const NOT_ONE = new Set([]);

const HOW = `  To file it: on the laptop, signed in to The Australian, run  bash .build/newspoll-updater.sh
  (it opens the story in Chrome and reads its charts). Or note the addresses of the story's Infogram charts and add
  the quarter by hand: vote by group as .build/docs/polls.md says, leaders in SOURCES in
  .build/newspoll-quarterly-leadership.mjs, then run  node .build/leader-groups-update.mjs  and the build.`;

export async function check(jobs = { quarterly, leadership }) {
  let unread = [], missing = [], soft = null;
  try { unread = (await jobs.quarterly({ writeFiles: false })).unread?.filter((u) => /newspoll/i.test(`${u.title} ${u.url}`) && !NOT_ONE.has(u.url)) ?? []; }
  catch (e) { soft = `the search for quarterly stories didn't finish: ${String(e?.message || e).slice(0, 160)}`; }
  try { const r = await jobs.leadership({ writeFiles: false }); missing = [...r.waiting, ...r.problems]; }
  catch (e) { missing = [String(e?.message || e).slice(0, 200)]; }
  return { fired: unread.length > 0 || missing.length > 0, unread, missing, soft };
}

if (process.argv[1]?.endsWith("check-newspoll-quarterly.mjs")) {
  const r = await check();
  if (r.soft) console.error(r.soft);
  for (const u of r.unread) console.error(`::error::Newspoll's new quarterly breakdown is out and isn't on the site: "${u.title}" (${u.day})\n  ${u.url}`);
  for (const m of r.missing) console.error(`::error::${m}`);
  if (r.fired) console.error(`${HOW}\n  A story that turns out not to be a federal quarterly goes in NOT_ONE in .build/check-newspoll-quarterly.mjs.`);
  console.log(`NPQ_WATCH ${JSON.stringify(r)}`);
  process.exit(r.fired ? 1 : 0);
}
