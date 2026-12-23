#!/usr/bin/env node
/* The margin on the gap between two groups (newtracker/group-gaps.mjs, dawn-group-gaps.json) and the one test every
   demographics chart, head and reading takes from it. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { gapMargins, partCorr } from "./newtracker/group-gaps.mjs";
import { NEST_Q, nestCoords } from "./newtracker/group-span.mjs";
import { apart, demographicCharts, pairAt } from "./dawn/demographics.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), A = path.join(HERE, "newtracker", "assets");
/* the correlation: two halves of one sample mirror each other, two small parts hardly do */
assert.ok(Math.abs(partCorr(0.49, 0.51) + 1) < 1e-9);
assert.ok(Math.abs(partCorr(0.25, 0.28) + 0.36) < 0.01);
assert.ok(partCorr(0.07, 0.049) > -0.07);

/* the draws: the nation's own uncertainty cancels, the correlation widens the gap as it should, and each kept
   setting counts by its weight (a day listed twice once doubled the weights and dropped the second setting) */
const nat = Array.from({ length: 500 }, () => nestCoords([0.3, 0.25, 0.13, 0.22, 0.1]));
const mix = (sd, w = 1) => ({ w, m: new Float64Array(4), C: NEST_Q.map((v) => v * sd * sd) });
const at = (a, b, rho, n = nat) => gapMargins(a, b, n, rho, { seed: 7, n: 20000 });
const alone = at([mix(0.05)], [mix(0.05)], 0), mirrored = at([mix(0.05)], [mix(0.05)], -1);
for (const p of [0, 1, 2, 3, 4]) assert.ok(Math.abs(mirrored[p] / alone[p] - Math.SQRT2) < 0.05, "mirrored groups' gap is √2 wider");
const swing = nat.map((c, i) => c.map((v) => v + 0.3 * Math.sin(i)));
const shaken = at([mix(0.05)], [mix(0.05)], 0, swing);
for (const p of [0, 1, 2, 3, 4]) assert.ok(shaken[p] < alone[p] * 1.4, "a nation that moves by a third barely touches the gap");
const both = at([mix(0.03, 0.6), mix(0.12, 0.4)], [mix(0.03, 0.6), mix(0.12, 0.4)], 0), first = at([mix(0.03)], [mix(0.03)], 0);
assert.ok(both[3] > 2 * first[3], "the wider setting's share of the draws is kept");
assert.throws(() => at([mix(0.03, 0.6), mix(0.03, 0.6)], [mix(0.03, 0.6), mix(0.03, 0.6)], 0), /settings/);

/* the file: every pair of every chart, by month and today */
const G = JSON.parse(fs.readFileSync(path.join(A, "dawn-group-gaps.json"), "utf8"));
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(A, "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8"), ctx);
const { demographics, demoIncome } = ctx.window.AUSPOL;
const charts = demographicCharts(demographics, null, demoIncome, G);
assert.equal(charts.length, 10);
let pairs = 0;
for (const c of charts) {
  const n = c.groups.length;
  let k = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++, k++) { assert.equal(pairAt(n, i, j), k); assert.equal(pairAt(n, j, i), k); }
  pairs += k;
  for (const f of c.frames) assert.ok(f.gap.length === 5 && f.gap.every((r) => r.length === k && r.every((m) => m > 0 && m < 15)), `${c.id} ${f.ym}: a margin for every pair and party`);
  assert.deepEqual(c.frames.at(-1).gap, c.gaps, `${c.id}: the replay ends on today's margins`);
  /* the printed gap against the printed margin is the verdict */
  for (let p = 0; p < 5; p++) for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++)
    assert.equal(apart(c, p, i, j), Math.abs(c.votes[p][i] - c.votes[p][j]) > c.gaps[p][pairAt(n, i, j)]);
}
assert.equal(pairs, 42);
const lost = structuredClone(G);
delete lost.sets.generation["Gen X|Boomers"];
assert.throws(() => demographicCharts(demographics, null, demoIncome, lost), /Gen X and Boomers/, "a missing pair stops the build");
console.log(`PASS: group gaps — ${pairs} pairs, ${charts.reduce((t, c) => t + c.frames.length, 0)} chart-months, one test for heads, dots and readings`);
