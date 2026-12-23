// Exit polls remain in the archive, but are not ordinary campaign waves:
// keep them out of historical monthly aggregates and per-wave yardsticks.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dataStepText } from "../shared/read.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..", "..");
const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "polls.json"), "utf8"));
const history = JSON.parse(fs.readFileSync(path.join(HERE, "assets", "cycle-source.json"), "utf8"));
const expected = [
  ["2019", "2016", "2019-05-18", "YouGov Galaxy Exit", "YouGov Galaxy (exit)"],
  ["2022", "2019", "2022-05-25", "Dynata Exit", "Dynata (exit)"],
];
for (const [src, year, date, sourceFirm, displayFirm] of expected) {
  assert(raw.cyclePolls[src].some((p) => p.date === date && p.firm === sourceFirm), `${sourceFirm} remains in the canonical historical data`);
  const row = history[year].polls.find((p) => p.date === date && p.firm === displayFirm);
  assert(row, `${displayFirm} remains visible in the built cycle archive`);
  assert.equal(row.yd, undefined, `${displayFirm} has no aggregate yardstick`);
  assert.equal(row.noAgg, true, `${displayFirm} is marked outside the aggregates`);
  assert.match(row.noAggWhy, /voters leaving a booth/, `${displayFirm} carries the exclusion reason`);
}
assert(history["2016"].notes["YouGov Galaxy (exit)"], "the 2019 poll keeps its primary-sum note beside its display label");

const generator = dataStepText();
const cycleDefs = generator.slice(generator.indexOf("const CYCLE_DEFS = "), generator.indexOf("/* The sitting term's latest point", generator.indexOf("const CYCLE_DEFS = ")));
const historicalRows = cycleDefs.match(/const ps = \(cyclePolls\[c\.src\] \|\| \[\]\)[^\n]+/);
assert(historicalRows, "the historical term-series input is identifiable");
assert.match(historicalRows[0], /\/exit\/i\.test\(p\.firm \|\| ""\)/, "historical term series exclude exit polls");

const yardStart = generator.indexOf("const withCycleYard = ");
const yard = generator.slice(yardStart, generator.indexOf("const CYC_LANES", yardStart));
const yardRows = yard.match(/const rows = polls\.filter[^\n]+/);
assert(yardRows, "the yardstick input is identifiable");
assert.match(yardRows[0], /\/exit\/i\.test\(p\.firm \|\| ""\)/, "yardstick calculations exclude exit polls");

console.log("PASS: two historical exit polls remain displayed but outside aggregates and yardsticks");
