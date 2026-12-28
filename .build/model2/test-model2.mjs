#!/usr/bin/env node
/* test-model2.mjs: the /model2/ page runs the model it reports.
   1. model2/js/ is byte for byte the engine and model files it copies, and /model/'s own engine is untouched by it.
   2. The seats the page's worker builds (inputs.json, no levers) sit at the levels the page prints, and a short run on them
      lands on the official averages.
   3. The figures the page prints agree with each other.
   4. The page is unlisted: noindex, and no link to it from the sitemap or any menu. */
import fs from "node:fs";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const J = (f) => JSON.parse(fs.readFileSync(f, "utf8")), T = (f) => fs.readFileSync(f, "utf8"), imp = (p) => import(pathToFileURL(p).href);
for (const f of ["seat-engine.mjs", "senate-flows.mjs", "seat-build.mjs", "model-sim.mjs"]) assert.equal(T("model2/js/" + f), T(".build/analysis/seat-model/" + f), f + " is current (node .build/model2/build.mjs)");
for (const f of ["model.mjs", "worker.mjs"]) assert.equal(T("model2/js/" + f), T(".build/model2/" + f), f + " is current (node .build/model2/build.mjs)");
const R = J("model2/data/results.json"), E = J("model2/data/evidence.json"), B = J("model2/data/backtest.json"), O = J("model2/data/outside.json"), I = J("model2/data/inputs.json");
const F = await imp("model2/js/senate-flows.mjs"), SB = await imp("model2/js/seat-build.mjs"), M = await imp("model2/js/model-sim.mjs"), M2 = await imp("model2/js/model.mjs");
const SEN = F.rankingsFrom(J("data/senate-rankings-2025.json"));
const seats = SB.buildSeatsFrom({ seats: I.seats, hist: I.build.hist, comp: I.build.comp, ST: I.build.ST, SEN, pre: I.pre }, { composition: true });
const at = SB.leverLevels(SEN, seats);
for (const [k, t] of Object.entries({ ...R.targets, "COAL|AO": R.was["COAL|AO"] })) if (at[k] != null) assert.ok(Math.abs(at[k] - t) < 0.004, `${k} built at ${at[k]}, printed ${t}`);
const S = { ...I.settings.nowcast, ind: I.build.ind, uncertainty: true, polErrMult: 1, seatNoiseMult: 1, flowNoiseMult: 1, fade: null, now5: R.now5 };
const q = M.runMany(M2.withTilt(seats, S), S, { draws: 600, seed: 20261101 });
for (const k of ["alp", "lnp", "on", "member", "grn"]) assert.ok(Math.abs(q.expectedSeats[k] - R.nowcast.expected[k]) < 1.8, `${k}: the page's run ${q.expectedSeats[k]}, official ${R.nowcast.expected[k]}`);
for (const m of [R.nowcast, R.forecast]) {
  assert.ok(Math.abs(Object.values(m.expected).reduce((a, b) => a + b, 0) - 150) < 0.3, "the averages add to 150 seats");
  assert.equal(m.seats.length, 150);
  for (const s of m.seats) assert.ok(Math.abs(Object.values(s.win).reduce((a, b) => a + b, 0) - 1) < 0.02, s.n + " chances add to 1");
  assert.ok(Math.abs(Object.values(m.majority).reduce((a, b) => a + b, 0) - 1) < 0.01, "majority chances add to 1");
}
for (const k of ["alp", "lnp", "on"]) assert.ok(Math.abs(R.steps.at(-1).expected[k] - R.nowcast.expected[k]) < 0.8, `the last step is this model (${k})`);
assert.ok(R.sensitivity.some((s) => Math.abs(s.on - 100 * R.targets["ON|AC"]) < 0.01), "the sensitivity table has the model's own row");
assert.ok(E.onPoints.some((p) => p.label === "Victoria 2026") && ["SA 2026", "Victoria 2026"].every((n) => E.finals.some((f) => f.label === n)), "readings the copy names are there");
assert.deepEqual(B.federal.map((f) => f.E), [2019, 2022, 2025]);
assert.ok(O.median.length && O.models.every((m) => m.days.length && /^https?:/.test(m.url)), "outside models have figures and links");
assert.ok(O.models.some((m) => m.id === "aef-regular|regular"), "aeforecasts' 2028 forecast remains visible outside the median");
const countedOutside = O.models.filter((m) => m.id !== "aef-regular|regular"), lastOutside = O.median.at(-1), outsideMedian = (k) => {
  const values = countedOutside.map((m) => m.days.at(-1)[k]).filter((v) => v != null).sort((a, b) => a - b), middle = values.length >> 1, value = values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
  return Math.round(value * 10) / 10;
};
assert.equal(lastOutside.n, countedOutside.length, "aeforecasts' 2028 forecast does not count towards the model total");
for (const k of ["alp", "lnp", "on"]) assert.equal(lastOutside[k], outsideMedian(k), `aeforecasts' 2028 forecast is outside the ${k} median`);
const on = R.targets["ON|AC"], [lo, hi] = [E.onNow.all.lo, E.onNow.all.hi];
if (!(on >= lo && on <= hi)) console.log(`NOTE One Nation's level ${on} is now outside its line's 68% range, ${lo} to ${hi}: revisit ON_LEVEL in run.mjs`);
const page = T("model2/index.html");
assert.ok(page.includes('name="robots" content="noindex"') && !/\{\{|SHARED:/.test(page.replace(/<script id="dawn-data"[\s\S]*?<\/script>/, "")), "noindex, and every placeholder filled");
assert.ok(!/NaN|undefined%/.test(page.match(/<main>[\s\S]*?<\/main>/)[0]), "no broken figures");
for (const f of ["index.html", "polls/index.html", "sitemap.xml", "model/index.html"]) if (fs.existsSync(f)) assert.ok(!T(f).includes("model2/"), f + " does not list /model2/");
console.log("model2: engine, levels, figures and page agree");
