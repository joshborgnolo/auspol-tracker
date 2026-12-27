#!/usr/bin/env node
/* The past terms' leader tables by group, read by hand from Nielsen's printed tables and the Essential Report's archive
   (.build/leader-subgroups-src/), held to rules the pages themselves obey and to the national figures the site has. */
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  essentialArchivePreferredWaves, essentialArchiveRatingWaves, nielsenPreferredWaves, nielsenRatingWaves, pmOn, readEssentialArchive, readNielsen,
} from "./leader-subgroups-past.mjs";

const cells = (x) => Object.values(x.dims).reduce((n, g) => n + Object.keys(g).length, 0);
const nielsen = nielsenRatingWaves(), essential = essentialArchiveRatingWaves(), nPref = nielsenPreferredWaves(), ePref = essentialArchivePreferredWaves();
const count = (waves) => [waves.length, waves.flatMap((w) => w.leaders ?? [w]).length, waves.flatMap((w) => w.leaders ?? [w]).reduce((n, x) => n + cells(x), 0)];
assert.deepEqual([nielsen, nPref, essential, ePref].map(count), [[35, 69, 896], [35, 35, 453], [92, 182, 733], [143, 143, 523]]);
console.log("1. every table read: OK");

for (const w of [...nielsen, ...essential]) for (const l of w.leaders) {
  assert.ok(l.source.url?.startsWith("https://") || l.source.path, `${w.house} ${w.date} ${l.leader}: a page to check it on`);
  assert.equal(l.roleAtWave === "Prime Minister", l.leader === pmOn(w.date), `${w.house} ${w.date} ${l.leader}: the office held that day`);
  const { approve, disapprove, dontKnow } = l.total;
  assert.ok(Math.abs(approve + disapprove + dontKnow - 100) <= 2, `${w.house} ${w.date} ${l.leader}: the national answers come to 100`);
  /* men and women, and the age groups, can't both sit on one side of everybody */
  for (const [dim, groups] of Object.entries(l.dims)) if (["gender", "age", "location"].includes(dim)) {
    const v = Object.values(groups).map((c) => c.approve).filter((x) => x != null);
    if (v.length >= 2) assert.ok(Math.min(...v) - 1 <= approve && approve <= Math.max(...v) + 1, `${w.house} ${w.date} ${l.leader} ${dim}: ${v} around ${approve}`);
  }
}
console.log("2. offices, sources, sums and averages: OK");

/* the national line of each table is the poll the site holds */
const P = JSON.parse(fs.readFileSync(new URL("../data/polls.json", import.meta.url), "utf8")), past = Object.values(P.cycleApproval).flat();
const days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
const held = (w) => past.filter((r) => (w.house === "Nielsen" ? /Nielsen$/ : /^Essential$/).test(r.firm) && r.metric == null && days(r.date, w.date) <= 2).sort((a, b) => days(a.date, w.date) - days(b.date, w.date))[0];
let checked = 0;
for (const w of [...nielsen, ...essential]) for (const l of w.leaders) {
  const v = held(w)?.[l.roleAtWave === "Prime Minister" ? "pmNet" : "oppNet"];
  assert.ok(v != null, `${w.house} ${w.date} ${l.leader}: the site holds the national rating`);
  assert.ok(Math.abs(v - (l.total.approve - l.total.disapprove)) <= 2, `${w.house} ${w.date} ${l.leader}: ${l.total.approve}-${l.total.disapprove}, the site has ${v}`);
  checked++;
}
for (const w of nPref) { const r = held(w), [a, b] = w.options.map((o) => w.total[o.leader]); assert.ok(Math.abs(r.pmPpm - a) <= 1 && Math.abs(r.oppPpm - b) <= 1, `Nielsen ${w.date}: preferred PM ${a}-${b}, the site has ${r.pmPpm}-${r.oppPpm}`); checked++; }
console.log(`3. ${checked} national figures agree with data/polls.json: OK`);

const withheld = [...nielsen, ...essential].flatMap((w) => w.leaders).concat(nPref, ePref).filter((x) => x.withheld);
for (const x of withheld) for (const note of x.withheld) { const g = note.split(":")[0]; assert.ok(!Object.values(x.dims).some((d) => g in d), `${g}: a misprinted column is left out`); }
assert.throws(() => readNielsen("@2010-01-01|2010-01-02|1400|https://x.y/z|rudd|abbott"), /bad poll line/);
assert.throws(() => readNielsen("@2010-01-02|2010-01-01|1400|https://x.y/z|rudd|abbott\npma 50 fifty"), /not a printed percentage/);
assert.throws(() => readEssentialArchive("2010-01-01|approval|rudd|page|hair|1 / 2 / 3|"), /bad line/);
assert.throws(() => essentialArchiveRatingWaves(readEssentialArchive("2020-01-11|approval|morrison|page|gender|40 40 40 / 52 52 52 / 30 - -|")), /answers add|no national figure/);
console.log(`4. ${withheld.length} tables with a misprinted column withheld, bad lines refused: OK`);
