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

const saulwick1980 = canonical.cyclePolls["1980"].find((p) => p.firm === "Saulwick" && p.date === "1980-10-15");
assert.ok(saulwick1980, "one Age Poll record is filed for 1980");
assert.deepEqual({ alp: saulwick1980.alp, lnp: saulwick1980.lnp, dem: saulwick1980.dem, oth: saulwick1980.oth }, { alp: 49.6, lnp: 40.8, dem: 9, oth: 0.6 });
assert.deepEqual({ alp: saulwick1980.tpp_alp, lnp: saulwick1980.tpp_lnp }, { alp: 54.2, lnp: 45.8 }, "retain The Age's printed 2PP; McNair's 53/47 is a different wave");
assert.equal(saulwick1980.sample, 2000, "the valid cycle-row sample field holds the printed 2,000, not an inference from 229 and an approximate rate");
assert.equal(saulwick1980.n, undefined, "n is the Dawn source-record field, not a cycle-poll vote-row key");
assert.equal(saulwick1980.nApprox, undefined);
assert.equal(saulwick1980.grn, null, "Australian Democrats do not become Greens");
assert.equal(saulwick1980.dlp, null, "Australian Democrats do not become DLP");
const mcnair1980 = canonical.cyclePolls["1980"].filter((p) => p.firm === "McNair Anderson" && p.date === "1980-10-17");
assert.equal(mcnair1980.length, 1, "the Sun News-Pictorial McNair Gallup poll is its own wave, not the Age Poll repeated");
assert.deepEqual({ date: mcnair1980[0].date, alp: mcnair1980[0].alp, lnp: mcnair1980[0].lnp, oth: mcnair1980[0].oth, tpp_alp: mcnair1980[0].tpp_alp, tpp_lnp: mcnair1980[0].tpp_lnp }, { date: "1980-10-17", alp: 49, lnp: 43, oth: 8, tpp_alp: 53, tpp_lnp: 47 }, "McNair Gallup: 49/43 primaries and the printed 53/47 two-party, dated by publication");
assert.equal(mcnair1980[0].dem, null, "no Democrat figure is printed for McNair Gallup");
assert.equal(mcnair1980[0].sample, undefined, "no sample size is printed for McNair Gallup");
assert.notEqual(mcnair1980[0].tpp_alp, saulwick1980.tpp_alp, "McNair's 53 and the Age Poll's 54.2 are different readings");
assert.ok(canonical.cyclePollBases["1980|McNair Anderson"].includes("no fieldwork dates"), "the basis note says the fieldwork dates are not reported");
assert.ok(canonical.cyclePollBases["1980|Saulwick"].includes("redistributes don't-knows in line with the preferences"), "the source's stated redistribution is recorded separately from its unknown share");
assert.equal(saulwick1980.tppEra, "1977", "the cycle's comparison-flow marker matches Morgan; it does not replace the Age's own published 54.2");

const changed = structuredClone(canonical), auxChanged = structuredClone(auxiliary);
for (const row of changed.cyclePolls["2013"]) {
  if (row.firm === "Lonergan" && row.date === "2013-09-05") { row.date = "2013-09-03"; row.alp = 35; }
  if (row.firm === "ReachTEL" && row.date === "2013-09-05") row.oth = 12.6;
  if (row.firm === "AMR" && row.date === "2013-09-01") { row.tpp_alp = 48; row.tpp_lnp = 52; }
}
changed.cyclePolls["1980"] = changed.cyclePolls["1980"].filter((p) => !(p.firm === "Saulwick" && p.date === "1980-10-15") && p.firm !== "McNair Anderson");
delete changed.cyclePollBases["1980|Saulwick"];
delete changed.cyclePollBases["1980|McNair Anderson"];
for (const p of auxChanged.polls) if (p.start === "2010-08-21" && p.house === "Roy Morgan" && p.method === "phone-live") Object.assign(p, { alp: 39, lnp: 42.5, grn: 11.5 });
const repaired = applyHistoricalFinalCorrections(changed, auxChanged);
assert.equal(repaired.length, 6, "four corrections plus the missing 1980 Age Poll and McNair Gallup");
assert.equal(repaired.filter((c) => c.target === "1980-10-17|McNair Anderson").length, 1);
assert.equal(repaired.filter((c) => c.target === "1980-10-15|Saulwick").length, 1);
assert.deepEqual(applyHistoricalFinalCorrections(canonical, auxiliary), [], "all final corrections, including the 1980 addition, are idempotent");
const legacyN = structuredClone(canonical);
const legacyRow = legacyN.cyclePolls["1980"].find((p) => p.firm === "Saulwick" && p.date === "1980-10-15");
legacyRow.n = legacyRow.sample;
delete legacyRow.sample;
const migrated = applyHistoricalFinalCorrections(legacyN, auxiliary);
assert.equal(migrated.length, 1, "only the n/sample schema migration is needed on a one-time legacy row");
assert.equal(migrated[0].target, "1980-10-15|Saulwick");
assert.equal(legacyRow.sample, 2000);
assert.equal(legacyRow.n, undefined);
assert.deepEqual(applyHistoricalFinalCorrections(legacyN, auxiliary), [], "the schema migration is also idempotent");
assert.equal(correctOtherUpstream({ date: "2013-09-03", remote: "Lonergan", alp: 35 }).date, "2013-09-05");
assert.equal(correctOtherUpstream({ date: "2013-09-03", remote: "Lonergan", alp: 35 }).alp, 34);
assert.equal(correctOtherUpstream({ date: "2013-09-05", remote: "ReachTEL", oth: 12.6 }).oth, 12.7);
assert.equal(correctOtherUpstream({ date: "2013-09-01", remote: "AMR", tpp_alp: 48 }).tpp_alp, 47, "importer does not reinstate superseded AMR 2PP");
console.log("PASS: Lonergan, AMR and ReachTEL corrections, Morgan 2010, Galaxy 2016 and the sourced 1980 Age Poll, all idempotent");

/* the mis-keyed upstream "F2F Morgan" waves (now labelled Morgan (second series)): copies of filed Morgan waves with an unsupported Coalition share are held out, not filed */
{
  const { classify } = await import("./quarantine-morgan-f2f-copies.mjs");
  const quarantine = JSON.parse(readFileSync("data/morgan-f2f-quarantine.json", "utf8")).rows;
  assert.ok(quarantine.length > 150 && quarantine.every((q) => q.row.firm === "Morgan (second series)" && (q.upstreamFirm === "F2F Morgan" || q.evidence?.length) && (q.why === "copy" || q.why === "sum")), "quarantine file holds the removed F2F waves with their reason");
  for (const y of ["2001", "2004"]) assert.equal(canonical.cyclePolls[y].filter((p) => p.firm === "Morgan (second series)").length, 0, `${y}: no second-series copy of a filed Morgan wave is left in cyclePolls`);
  for (const [y, rows] of Object.entries(canonical.cyclePolls)) {
    if (y < "1987" || y > "2004") continue;
    const main = rows.filter((p) => p.firm === "Morgan");
    for (const r of rows.filter((p) => p.firm === "Morgan (second series)")) assert.equal(classify(r, main), null, `${y} ${r.firm} ${r.date}: a kept second-series wave is neither a copy nor off 98-102`);
  }
  /* 1998: Morgan's last face-to-face poll before the election was 26-27 September (Finding 3134). The "final" the Age printed
     on 5 October is the 19-20 September poll again, so it is held out with its evidence and no row is dated after the 27th */
  const last98 = canonical.cyclePolls["1998"].filter((p) => p.firm === "Morgan (second series)").at(-1);
  assert.deepEqual([last98.date, last98.lnp, last98.alp, last98.tpp_alp], ["1998-09-27", 39, 42.5, 52]);
  const q1998 = quarantine.find((q) => q.row.date === "1998-10-03");
  assert.deepEqual([q1998.why, q1998.filedMorgan.date, q1998.row.alp - q1998.filedMorgan.alp, q1998.evidence.length], ["copy", "1998-09-20", 0, 4]);
  const q2001 = quarantine.find((q) => q.bucket === "2001" && q.row.date === "2001-11-04");
  assert.equal(q2001.filedMorgan.lnp, 38.5, "2001 final: the filed Morgan row is Finding 3467's L-NP 38.5; the upstream F2F 42.5 is the held-out one");
  assert.equal(q2001.row.lnp, 42.5);
  const { houseOf } = await import("./build-vote-history.mjs");
  assert.deepEqual(["Morgan (second series)", "Morgan", "Roy Morgan (SMS)", "Newspoll"].map(houseOf), ["Morgan", "Morgan", "Roy Morgan (SMS)", "Newspoll"], "Morgan's two series are one house in the history model");
}
