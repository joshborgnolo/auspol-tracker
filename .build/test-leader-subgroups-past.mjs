#!/usr/bin/env node
/* The past terms' leader tables by group, read from Nielsen's printed tables, the Essential Report's archive and Newspoll's quarters
   (.build/leader-subgroups-src/), held to rules the pages themselves obey and to the national figures the site has. */
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  essentialArchivePreferredWaves, essentialArchiveRatingWaves, newspollPastPreferredWaves, newspollPastRatingWaves, nielsenPreferredWaves, nielsenRatingWaves, pmOn, readEssentialArchive, readNewspoll, readNielsen,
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

/* Newspoll's quarters: every table read, each group's answers coming to 100, and everybody between the groups. */
const quarters = newspollPastRatingWaves(), better = newspollPastPreferredWaves();
assert.deepEqual([quarters, better].map(count), [[17, 34, 572], [19, 19, 345]]);
const near = (x) => x === "gender" || x === "age" || x === "location" || x === "housing" || x === "education" || x === "religion";
for (const w of [...quarters, ...better]) for (const l of w.leaders ?? [w]) {
  const where = `Newspoll ${w.date} ${l.leader ?? "better PM"}`;
  assert.ok(!l.withheld, `${where}: no misprinted column`);
  assert.match(l.source.url, /^https:\/\/(web\.archive\.org\/web\/\d{14}\/|e\.infogram\.com\/)/, `${where}: the table's own address`);
  for (const k of Object.keys(l.total)) for (const [dim, groups] of Object.entries(l.dims)) if (near(dim)) {
    const v = Object.values(groups).map((c) => c[k]);
    assert.ok(Math.min(...v) - 1 <= l.total[k] && l.total[k] <= Math.max(...v) + 1, `${where} ${dim} ${k}: ${v} around ${l.total[k]}`);
  }
}
for (const w of quarters) assert.ok(w.leaders[0].leader === pmOn(w.date) || w.date === "2015-09-20", `Newspoll ${w.date}: the prime minister of the day`);
/* a quarter's national figure is the average of the fortnightly polls it pools */
let pooled = 0;
for (const w of [...quarters, ...better]) {
  const from = w.dateStart ?? `${w.date.slice(0, 4)}-${w.date.slice(5, 7) === "03" ? "02" : "10"}-01`;
  const own = past.filter((r) => r.firm === "Newspoll" && r.metric == null && r.date >= from && days(r.date, w.date) <= 200 && Date.parse(r.date) <= Date.parse(w.date) + 2 * 864e5);
  const check = (key, v, what) => {
    const seen = own.map((r) => r[key]).filter((x) => x != null);
    if (!seen.length) return;
    const mean = seen.reduce((a, b) => a + b, 0) / seen.length;
    assert.ok(Math.abs(mean - v) <= 3.2, `Newspoll ${w.date} ${what}: the quarter says ${v}, its ${seen.length} polls average ${mean.toFixed(1)}`);
    pooled++;
  };
  if (w.leaders) { if (w.date !== "2015-09-20") for (const l of w.leaders) check(l.roleAtWave === "Prime Minister" ? "pmNet" : "oppNet", l.total.satisfied - l.total.dissatisfied, l.leader); }
  else if (w.date !== "2015-09-20") w.options.forEach((o, i) => check(i ? "oppPpm" : "pmPpm", w.total[o.leader], `better PM ${o.leader}`));
}
assert.ok(pooled >= 60, `${pooled} quarterly figures checked against the site's polls`);
assert.throws(() => readNewspoll("@2015-06-14|2015-06-20|1|abbott|shorten|old|https://x.y/z"), /bad poll line/);
assert.throws(() => newspollPastRatingWaves(readNewspoll("@2015-06-14|-|-|abbott|shorten|old|https://x.y/z\npma 1 2 3")), /missing/);
console.log(`5. Newspoll's quarters: ${quarters.length} ratings tables, ${better.length} of better prime minister, ${pooled} figures near the average of the polls they pool: OK`);
