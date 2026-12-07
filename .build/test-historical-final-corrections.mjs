import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyHistoricalFinalCorrections, correctOtherUpstream } from "./historical-final-corrections.mjs";

const canonical = JSON.parse(readFileSync("data/polls.json", "utf8"));
const auxiliary = JSON.parse(readFileSync("data/history-polls-2004-2025.json", "utf8"));
const lonergan = canonical.cyclePolls["2013"].find((p) => p.firm === "Lonergan" && p.date === "2013-09-05");
assert.equal(lonergan.alp, 34, "Lonergan's primary is Labor 34, matching the original Guardian report and graphic");
assert.equal(lonergan.lnp, 42);
assert.equal(lonergan.grn, 14);
assert.equal(lonergan.oth, 10);
assert.equal(lonergan.tpp_alp, 49.2);
assert.equal(lonergan.tpp_lnp, 50.8);
assert.equal(canonical.cyclePolls["2013"].filter((p) => p.firm === "Lonergan" && p.date === "2013-09-05").length, 1);
const reach = canonical.cyclePolls["2013"].find((p) => p.firm === "ReachTEL" && p.date === "2013-09-05");
assert.equal(reach.oth, 12.7, "ReachTEL's Other preserves PUP 7 + Katter 1.1 + explicit Other 4.6");
assert.ok(Math.abs(reach.alp + reach.lnp + reach.grn + reach.oth - 100.1) < 1e-9, "ReachTEL's rounding note is not silently erased");
const amr = canonical.cyclePolls["2013"].find((p) => p.firm === "AMR" && p.date === "2013-09-01");
assert.equal(amr.tpp_alp, 47, "AMR accepts two corroborating contemporaneous Labor 2PP reports");
assert.equal(amr.tpp_lnp, 53, "AMR's published Coalition 2PP matches ANU and Bonham");
assert.equal(amr.lnp, 44);
assert.equal(amr.alp, 34);
assert.equal(JSON.parse(readFileSync("data/final-poll-sizes.json", "utf8")).polls.find((p) => p.year === 2016 && p.firm === "Galaxy").n, 1768, "Galaxy 2016 retains the contemporaneous 1,768 sample while the report itself is unavailable");

const aux = auxiliary.polls.find((p) => p.house === "Roy Morgan" && p.method === "phone-live" && p.start === "2010-08-21" && p.end === "2010-08-21");
assert.deepEqual({ alp: aux.alp, lnp: aux.lnp, grn: aux.grn }, { alp: 38.5, lnp: 41.5, grn: 13 }, "auxiliary export matches Morgan's 21 August Finding 4571, not the 20 August recontact set");
assert.equal(aux.n, 1220);

const changed = structuredClone(canonical), auxChanged = structuredClone(auxiliary);
for (const row of changed.cyclePolls["2013"]) {
  if (row.firm === "Lonergan" && row.date === "2013-09-05") { row.date = "2013-09-03"; row.alp = 35; }
  if (row.firm === "ReachTEL" && row.date === "2013-09-05") row.oth = 12.6;
  if (row.firm === "AMR" && row.date === "2013-09-01") { row.tpp_alp = 48; row.tpp_lnp = 52; }
}
for (const p of auxChanged.polls) if (p.start === "2010-08-21" && p.house === "Roy Morgan" && p.method === "phone-live") Object.assign(p, { alp: 39, lnp: 42.5, grn: 11.5 });
assert.equal(applyHistoricalFinalCorrections(changed, auxChanged).length, 4);
assert.deepEqual(applyHistoricalFinalCorrections(canonical, auxiliary), [], "all final corrections are idempotent");
assert.equal(correctOtherUpstream({ date: "2013-09-03", remote: "Lonergan", alp: 35 }).date, "2013-09-05");
assert.equal(correctOtherUpstream({ date: "2013-09-03", remote: "Lonergan", alp: 35 }).alp, 34);
assert.equal(correctOtherUpstream({ date: "2013-09-05", remote: "ReachTEL", oth: 12.6 }).oth, 12.7);
assert.equal(correctOtherUpstream({ date: "2013-09-01", remote: "AMR", tpp_alp: 48 }).tpp_alp, 47, "importer does not reinstate superseded AMR 2PP");
console.log("PASS: Lonergan, AMR and ReachTEL corrections, auxiliary Morgan 2010 and Galaxy's chosen sample, all idempotent");
