#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applyAdmissions, assertAdmissionReceipts, csvRows, PATHS, ROOT } from "./imports/admit-2005-2010-newsbank.mjs";
import { outOfNationalScope } from "./cycle-scope.mjs";

// Source receipts are local only. This test must fail if a cited article is
// removed, truncated or fails to print the exact figures it purportedly proves.
assertAdmissionReceipts();
const get = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const polls = get("data/polls.json");
const history = get("data/history-polls-2004-2025.json").polls;
const groups = get("data/group-history-waves.json").waves;

// The 24 June McCrindle wave is enriched in place, not duplicated or assigned
// a start, method or base that the receipt did not print.
const mcHistory = history.filter((r) => r.house === "McCrindle" && r.end === "2010-06-24");
assert.equal(mcHistory.length, 1);
assert.equal(mcHistory[0].n, 1258);
assert.equal(mcHistory[0].end, "2010-06-24");
assert.equal(mcHistory[0].method, "online");
assert.equal(mcHistory[0].base, undefined, "no undecided/base treatment was printed by this article");
const mcPpm = polls.cycleApproval["2007"].filter((r) => r.date === "2010-06-24" && r.firm === "McCrindle");
assert.equal(mcPpm.length, 1);
assert.deepEqual(mcPpm[0], { date: "2010-06-24", firm: "McCrindle", pmNet: null, oppNet: null, pmPpm: 64.8, oppPpm: 35.2 }, "McCrindle carries the preferred-PM pair, not a fabricated approval rating");

// Only the two sex/major-party cells in the exact mid-July wave are known.
const np = groups.filter((r) => r.pollster === "Newspoll" && r.date === "2010-07-18");
assert.equal(np.length, 1);
assert.equal(np[0].dateStart, "2010-07-16");
assert.equal(np[0].sample, 1140);
assert.equal(np[0].partial, true);
assert.deepEqual(np[0].total, { alp: 42, lnp: 38, grn: 12, oth: 8, onp: null });
assert.deepEqual(np[0].dims.gender, {
  Men: { alp: 39, lnp: 42, grn: null, oth: null, onp: null },
  Women: { alp: 44, lnp: 33, grn: null, oth: null, onp: null },
});
for (const v of Object.values(np[0].dims.gender)) for (const key of ["grn", "oth", "onp"]) assert.strictEqual(v[key], null, `${key} remains unknown rather than derived from overall totals`);
assert(!("Men" in (np[0].dims.age || {})));
assert(!groups.some((r) => r.pollster === "Newspoll" && r.date === "2010-04-18"), "the internally inconsistent April sex table is not admitted");

// The selected-seat aggregate remains a real source row, never a national
// probability sample, equal 54×400 allocation or manufactured national 2PP.
const scopeActual = polls.cyclePolls["2010"].filter((r) => r.firm === "JWS" && r.date === "2010-08-15");
assert.equal(scopeActual.length, 1);
const jws = scopeActual[0];
assert.equal(jws.cycleScope, "selected-seat-54");
assert.equal(jws.seatCount, 54);
assert.equal(jws.sample, undefined, "JWS n comes from its exact metadata join, not invented as 54×400");
assert.equal(jws.tpp_alp, null);
assert.equal(jws.tpp_lnp, null);
const jwsHistory = history.find((r) => r.house === "JWS" && r.end === "2010-08-15");
assert.equal(jwsHistory.n, 28000);
assert.equal(jwsHistory.start, "2010-08-14");
assert.equal(jwsHistory.method, "phone-robo");
assert.equal(jwsHistory.cycleScope, "selected-seat-54");
assert.equal(jwsHistory.weighting, "age and gender");
assert(jwsHistory.sourceNote.includes("not an unqualified national poll"));
assert(jwsHistory.sourceNote.includes("not an authorised 54×400 allocation"));
assert(jwsHistory.sourceNote.includes("Do not invent"));
assert.equal(outOfNationalScope(jws), true);
assert.equal(outOfNationalScope(jwsHistory), true);
assert.equal(outOfNationalScope({ firm: "JWS", cycleScope: undefined }), false);
assert.equal(outOfNationalScope({ cycleScope: "selected-seat-54" }), true);

// All 27 source-attributed ACNielsen columns: primary and flow basis pairs
// remain distinct. Never store the two under the 2025-flows `tpp_flows` name.
const rows = csvRows("data/acnielsen-polls.csv"), headers = rows.shift();
const wanted = headers.indexOf.bind(headers);
const acnDates = [];
for (const c of rows) {
  const end = c[0];
  if (end < "2008-01-01" || end > "2010-08-19" || c[1] === "1") continue;
  acnDates.push(end);
  const r = polls.cyclePolls["2010"].find((p) => p.date === end && p.firm === "ACNielsen");
  assert(r, `Nielsen wave ${end} has its exact cyclePolls row`);
  assert.equal(r.alp, Number(c[wanted("alp")]), `${end} ALP`);
  assert.equal(r.lnp, Number(c[wanted("coalition")]), `${end} Coalition`);
  assert.equal(r.grn, Number(c[wanted("greens")]), `${end} Greens`);
  assert.equal(r.tpp_alp, Number(c[wanted("tpp_alp")]), `${end} respondent-allocated ALP`);
  assert.equal(r.tpp_lnp, Number(c[wanted("tpp_coalition")]), `${end} respondent-allocated Coalition`);
  assert.equal(r.tpp_alp_flow, Number(c[wanted("tpp_flow_alp")]), `${end} previous-election-flow ALP`);
  assert.equal(r.tpp_lnp_flow, Number(c[wanted("tpp_flow_coalition")]), `${end} previous-election-flow Coalition`);
  assert.equal(r.tpp_flows, undefined, "the alternate 2007-flow pair must not masquerade as the current-term 2025-flows lane");
  assert.equal(r.tpp_alt_basis, "preferences as they flowed at the 2007 election");
  assert.equal(r.sample, Number(c[wanted("sample")]), `${end} has that exact printed n`);
  assert.equal(r.sampleBase, "R");
  assert.equal(r.dateStart, history.find((h) => h.house === "Nielsen" && h.end === end).start, `${end}'s printed start is retained`);
  assert.equal(r.onp, null, "unprinted One Nation is unknown, not invented zero");
  const othComponents = [c[wanted("democrats")], c[wanted("independents")], c[wanted("family_first")], c[wanted("other")]];
  const oth = othComponents.reduce((a, cell) => a + (/^\d+(?:\.\d+)?$/.test(cell) ? Number(cell) : 0), 0);
  assert.equal(r.oth, oth, `${end} OTH is the summed printed components without guessing <0.5`);
  const sub = othComponents.filter((cell) => cell.startsWith("<"));
  if (sub.length) {
    assert.deepEqual(r.othSubthreshold, { democrats: "<0.5" });
    assert(!r.sourceNote.includes("Democrat =<0.5"), "no undesired placeholder or coerced share in the source note");
  } else assert.equal(r.othSubthreshold, undefined);
  const hr = history.find((h) => h.house === "Nielsen" && h.end === end);
  assert.equal(hr.oth, r.oth);
  assert.equal(hr.base, "R");
  assert.equal(hr.method, "phone-live");
  if (r.othSubthreshold) assert.deepEqual(hr.othSubthreshold, r.othSubthreshold);
}
assert.equal(acnDates.length, 27);
assert.deepEqual([...new Set(acnDates)].length, 27, new Error("no duplicate wave identity"));
assert.equal(polls.cyclePolls["2010"].filter((r) => r.firm === "ACNielsen" && r.date >= "2008-01-01" && r.date <= "2010-08-19").length, 27);
assert.equal(polls.cyclePolls["2010"].filter((r) => r.firm === "ACNielsen" && r.date.startsWith("2008")).length, 7);
assert.equal(polls.cyclePolls["2010"].filter((r) => r.firm === "ACNielsen" && r.date.startsWith("2009")).length, 8);
assert.equal(polls.cyclePolls["2010"].filter((r) => r.firm === "ACNielsen" && r.date.startsWith("2010")).length, 12);
const feb = polls.cyclePolls["2010"].find((p) => p.date === "2010-02-06" && p.firm === "ACNielsen");
assert.equal(feb.oth, 9);
assert.equal(feb.alp + feb.lnp + feb.grn + feb.oth, 102, "preserve the annual table's rounded component total, never force Σ100");
assert.equal(feb.othSubthreshold, undefined);
const june = polls.cyclePolls["2010"].find((p) => p.date === "2010-06-25" && p.firm === "ACNielsen");
assert.equal(june.oth, 4);
assert.deepEqual(june.othSubthreshold, { democrats: "<0.5" });
assert.equal(polls.cyclePolls["2010"].some((r) => r.firm === "ACNielsen" && r.mode === "phone"), false, "mode is the exact history's phone-live factor joined by sample metadata");
assert.equal(polls.cyclePolls["2010"].count, undefined);

// Idempotent transformation is read-only in dry-run and proves source receipts
// before its deep comparison. It does not mutate the checked-in stores.
const dry = applyAdmissions({ apply: false });
assert.equal(dry.nielsenWaves, undefined);
assert.equal(dry.summary.nielsenWaves, 27);
console.log(`PASS: 2005–2010 admissions — ${acnDates.length} Nielsen waves, McCrindle n/PPM, partial July sex splits and selected-seat JWS classification`);
