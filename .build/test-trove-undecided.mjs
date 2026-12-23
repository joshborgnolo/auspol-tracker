/* Raw Gallup undecided history: the verified Trove readings, their model
   eligibility and the raw-dot range. Run after the importer and model build. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const W = JSON.parse(readFileSync("data/undecided-history.json", "utf8"));
const M = JSON.parse(readFileSync("data/undecided-history-model.json", "utf8"));
const troveRecords = W.waves.filter((w) => ["APOP Gallup", "Gallup", "Morgan Gallup", "Ramis Corporation"].includes(w.house) && w.src.startsWith("data/trove-primary-vote.csv"));
assert.equal(troveRecords.length, 39, "all and only the eligible explicit undecided cells, including literal 1948 and 1962 tens");
for (const w of troveRecords) {
  assert.equal(w.basis, "first", `${w.end}: raw first-preference question`);
  if (w.house === "Ramis Corporation") {
    assert.equal(w.dateBasis, "publication-only", "Ramis keeps its explicit publication-only basis, not a fabricated fieldwork date");
  } else if (w.end === "1955-10-15") assert.equal(w.dateBasis, "fieldwork-start", "October 1955 uses its documented fieldwork start");
  else assert.ok(["printed-month", "publication-week", "fieldwork-end"].includes(w.dateBasis), `${w.end}: its field/publication date convention is declared`);
  const articleId = w.end === "1973-02-15" ? "110698809" : w.house === "Ramis Corporation" ? "127198931" : w.house === "Gallup" ? "294828231" : w.house === "Morgan Gallup" ? "110622456" : null;
  assert.ok(w.src.includes(articleId ? `article/${articleId}` : "trove.nla.gov.au/newspaper/article/"), `${w.end}: its actual primary Trove citation`);
  assert.ok(w.und > 0 && w.und < 30, `${w.end}: a real printed value, not a missing/residual cell`);
}
for (const id of ["110618796", "110623074", "110623133"])
  assert.ok(!W.waves.some(w => w.src.includes(id)), `${id}: a 25-marginal-seat raw reading never becomes a national undecided wave`);
for (const [date, und] of [
  ["1946-02-15", 16], ["1946-04-15", 16], ["1946-05-15", 15],
  ["1946-06-15", 11], ["1946-07-15", 14], ["1947-07-15", 8], ["1947-11-15", 8], ["1948-05-15", 10], ["1949-05-15", 16],
  ["1951-04-22", 7], ["1953-07-15", 10], ["1953-09-15", 8],
  ["1954-03-15", 9], ["1954-05-15", 6], ["1954-05-23", 5], ["1955-10-15", 10],
  ["1962-09-15", 10], ["1972-11-15", 6], ["1973-02-15", 4], ["1993-03-01", 16],
]) {
  const w = troveRecords.find((w) => w.end === date);
  assert.ok(w, `${date}: Trove wave present`);
  assert.equal(w.und, und, `${date}: Trove value`);
}
const troveTerms = M.terms.filter((t) => t.year < 1960);
assert.deepEqual(troveTerms.map((t) => [t.year, t.series.first.n]), [[1946, 5], [1949, 8], [1954, 14], [1955, 5]],
  "only the stronger runs meet the model's four-wave threshold, with the early observations assigned to the 1949 term and the raw 1953/54 readings added to their correct term");
for (const t of troveTerms) {
  assert.deepEqual(t.series.first.houses, ["APOP Gallup"]);
  assert.ok(!t.series.leaner, "raw first-preference readings are not relabelled as after-leaner values");
}
const out = execFileSync(process.execPath, [".build/imports/assimilate-trove-undecided.mjs"], { encoding: "utf8" });
assert.ok(out.includes("39 verified Trove undecided waves, 0 new, 39 already present"), "rerunning the importer is an idempotent no-op");
const renderer = readFileSync(".build/newtracker/assets/rd-panels.jsx", "utf8");
assert.ok(renderer.includes(".concat(H ? H.polls.map((p) => p.x) : [])"),
  "isolated dots before the oldest fitted line stay reachable in the history range");

console.log(`test-trove-undecided: OK (${troveRecords.length} raw Trove waves, new model terms ${troveTerms.map((t) => t.year).join(", ")})`);
