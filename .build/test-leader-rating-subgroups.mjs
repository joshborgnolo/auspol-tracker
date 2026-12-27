import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildStore, guardAgainstDrift, recordId, run, subgroupCount } from "./leader-rating-subgroups.mjs";

const store = await buildStore();
const summary = Object.fromEntries(store.houses.map((h) => [h.house, h]));
const expected = {
  "Resolve": { waves: 67, leaders: 134, subgroupObservations: 1206, people: 5 },
  "DemosAU": { waves: 11, leaders: 34, subgroupObservations: 698, people: 5 },
  "Essential": { waves: 120, leaders: 227, subgroupObservations: 1083, people: 12 },
  "Freshwater Strategy": { waves: 5, leaders: 64, subgroupObservations: 1198, people: 15 },
  "RedBridge/Accent": { waves: 13, leaders: 98, subgroupObservations: 2483, people: 28 },
  "Nielsen": { waves: 35, leaders: 69, subgroupObservations: 896, people: 5 },
};
for (const [house, counts] of Object.entries(expected)) {
  /* at least: a new poll from an updater adds to them (the full build rebuilds this store) */
  for (const [key, value] of Object.entries(counts)) assert.ok(summary[house][key] >= value, `${house} ${key}`);
}
assert.ok(store.waves.length >= 251);
assert.ok(store.houses.reduce((n, h) => n + h.leaders, 0) >= 626);
assert.ok(store.houses.reduce((n, h) => n + h.subgroupObservations, 0) >= 7564);
const ids = store.waves.flatMap((w) => w.leaders.map((l) => recordId(w, l)));
assert.equal(new Set(ids).size, ids.length);
assert.ok(ids.filter((id) => id.includes("morrison")).length >= 59);
console.log("1. unified corpus inventory and unique IDs: OK");

const resolveFirst = store.waves.find((w) => w.house === "Resolve" && w.date === "2021-04-16");
assert.deepEqual(resolveFirst.leaders.map((l) => [l.leader, l.roleAtWave]), [["morrison", "Prime Minister"], ["albanese", "Leader of the Opposition"]]);
assert.equal(resolveFirst.leaders.find((l) => l.leader === "albanese").total.totalGood, 35);
assert.equal(resolveFirst.leaders.find((l) => l.leader === "morrison").total.totalGood, 51);
const essentialMorrison = store.waves.find((w) => w.house === "Essential" && w.measure === "approval" && w.date === "2021-04-01");
assert.equal(essentialMorrison.leaders.length, 1);
assert.equal(subgroupCount(essentialMorrison.leaders[0]), 5);
const redbridgeDecember = store.waves.find((w) => w.house === "RedBridge/Accent" && w.date === "2025-12-12");
for (const l of redbridgeDecember.leaders.filter((x) => x.kind === "current-table")) {
  assert.deepEqual(Object.keys(l.dims.Gender).sort(), ["Men", "Women"], "December 2025's men and women are a gender table");
  assert.ok(!("Men" in l.dims.Generation), "and not a generation");
}
const freshwaterMarch = store.waves.find((w) => w.house === "Freshwater Strategy" && w.date === "2026-03-29");
assert.ok(Object.values(freshwaterMarch.leaders[0].dims).some((g) => Object.keys(g).length === 3));
console.log("2. corrected leader identities and formerly missing coverage: OK");

const exemplar = store.waves[0];
for (const mutation of [
  (w) => { w.sample = 999; },
  (w) => { w.dateStart = "not-the-source-window"; },
  (w) => { w.question = "changed question"; },
  (w) => { w.article = "https://example.test/changed"; },
  (w) => { w.pollster = "changed source"; },
  (w) => { w.notes = ["changed note"]; },
  (w) => { w.leaders[0].total.totalGood += 1; },
]) {
  const previous = { waves: [structuredClone(exemplar)] };
  mutation(previous.waves[0]);
  assert.throws(() => guardAgainstDrift(store, previous), /drifted/);
}
const disappeared = structuredClone(store);
disappeared.waves[0].leaders.pop();
assert.throws(() => guardAgainstDrift(disappeared, store), /disappeared/);
console.log("3. wave metadata, figures and disappearance guards: OK");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "leader-subgroups-test-"));
const outPath = path.join(dir, "store.json");
const first = await run({ outPath });
assert.equal(first.changed, true);
const bytes = fs.readFileSync(outPath, "utf8");
const second = await run({ outPath });
assert.equal(second.changed, false);
assert.equal(fs.readFileSync(outPath, "utf8"), bytes);
const uncheckedPath = path.join(dir, "unchecked.json");
const check = await run({ outPath: uncheckedPath, writeFiles: false });
assert.equal(check.changed, true);
assert.equal(fs.existsSync(uncheckedPath), false);
fs.rmSync(dir, { recursive: true, force: true });
console.log("4. deterministic write, idempotence and no-write check: OK");
