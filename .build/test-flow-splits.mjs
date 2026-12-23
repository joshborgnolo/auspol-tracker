/* test-flow-splits.mjs – pins the preference-flows data and its renderer in
   the All-polls Respondent-allocated preference flows section (the forced-choice answers moved
   2026-10-10 from the old /preference-flows/ satellite's #forced section –
   which itself retired 2026-10-15 to a redirect stub when the explainer
   joined the main build as /flows-explained/).
   The data: gen-data's D.flowForced (§7db) carries RedBridge/Accent's waves
   read straight off polls.json's tpp_split/tpp_split_on rows verbatim, the
   June-2026 Coalition est derivation rides exactly one cohort of one wave,
   DemosAU's MRP carriers (demos/demosOn/lnpOn) carry its printed figures
   (the One Nation contests by region), the 2025 election's counted flows
   are elec2025r: ALL FOUR carriers the AEC's counted flows in the 115
   classic seats (inner/outer/regional the seat classes, `all` the same
   115 seats whole — the constants typed from
   .build/aec-2025-region-tpp-flows.mjs's output over the vendored
   HouseTcpFlowByDivision file, user call 2026-10-13: "the 2025 election
   flows are based on seat classification, which she worked out already";
   the estimator's all-150-seat constants stay in flows.mjs and ride
   `all.nat` for the footnote only), and the counts where the Labor-v-One-
   Nation choice was measured directly (bys: Hunter 2025 — the AEC's
   HouseTcpFlowByDivision read over its one ALP-v-ON classic seat, added
   2026-10-20 when the explainer's election chart gained the pairing flip;
   SA2026 Bonham estimates, Secret Harbour — on the days of the elections;
   Farrer's pair dropped 2026-10-13, those counts measured independent
   contests, not One Nation voters' choices).
   The renderer was REBUILT 2026-10-13 (evening; the user: "an ill-conceived
   and disordered hodgepodge - especially on small screens"): the three
   charts and the flows tables gave way to design B - contest tabs over a
   ledger (one row per voter group: the assumed flow, RedBridge/Accent's and
   DemosAU's latest answers, a line of RedBridge's answers against the
   assumption, DemosAU's triangles apart from it), then the contest's drift
   chart. A named region drops every national mark (the user: "there should
   be no RedBridge/Accent polls" in a region's view) and rekeys the election
   column to the class's seat count.
   Runs after the build in npm test's chain (the data asset only reflects the
   current dataset post-build). */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { FLOW as FLOW_PIN } from "./newtracker/flows.mjs";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ---- the data-asset contract ----------------------------------------------------------
const assetSrc = fs.readFileSync(
  path.join(ROOT, ".build", "newtracker", "assets", "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8");
const sandbox = { window: {} };
vm.runInNewContext(assetSrc, sandbox, { filename: "9f09dca2.js" });
const FF = sandbox.window.AUSPOL && sandbox.window.AUSPOL.flowForced;
assert.ok(FF && typeof FF === "object", "flowForced is emitted on the data asset");
assert.equal(FF.house, "RedBridge/Accent", "the forced pair is credited to its one house");
assert.ok(Array.isArray(FF.vsOn) && Array.isArray(FF.vsCoal) && FF.vsOn.length >= 6 && FF.vsCoal.length >= 6,
  "both question series carry the run of waves");

/* every cohort cell is RedBridge's own polls.json row, verbatim: vsOn maps
   tpp_split_on's lnp→coal/grn/oth, vsCoal maps tpp_split's grn/onp/oth */
const polls = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "polls.json"), "utf8"));
const src = polls.polls.filter((r) => r.pollster === "RedBridge/Accent");
const byDate = new Map(src.map((r) => [r.date, r]));
const has = (r, f, ck) => r[f] && r[f][ck] != null;
assert.equal(FF.vsOn.length, src.filter((r) => ["lnp", "grn", "oth"].some((ck) => has(r, "tpp_split_on", ck))).length,
  "vsOn waves = the rows with any tpp_split_on cohort");
assert.equal(FF.vsCoal.length, src.filter((r) => ["grn", "onp", "oth"].some((ck) => has(r, "tpp_split", ck))).length,
  "vsCoal waves = the rows with any tpp_split cohort");
const COHORTS = [[FF.vsOn, "coal", (r) => has(r, "tpp_split_on", "lnp"), (r) => r.tpp_split_on.lnp],
                 [FF.vsOn, "grn", (r) => has(r, "tpp_split_on", "grn"), (r) => r.tpp_split_on.grn],
                 [FF.vsOn, "oth", (r) => has(r, "tpp_split_on", "oth"), (r) => r.tpp_split_on.oth],
                 [FF.vsCoal, "grn", (r) => has(r, "tpp_split", "grn"), (r) => r.tpp_split.grn],
                 [FF.vsCoal, "onp", (r) => has(r, "tpp_split", "onp"), (r) => r.tpp_split.onp],
                 [FF.vsCoal, "oth", (r) => has(r, "tpp_split", "oth"), (r) => r.tpp_split.oth]];
for (const [series, ck, test, pull] of COHORTS) {
  assert.equal(series.filter((w) => w[ck] != null).length, src.filter(test).length,
    `${ck}: dot count = the row count for its cohort`);
  for (const w of series.filter((w) => w[ck] != null)) {
    const row = byDate.get(w.date);
    assert.ok(row, `${w.date}: ${ck} wave resolves to a polls.json row`);
    assert.equal(w[ck], pull(row), `${w.date}: ${ck} is the row's published split figure`);
    const ym = (row.dateStart || row.date).slice(0, 7);
    assert.equal(w.ym, ym, `${w.date}: ym is the FIELDWORK month (dateStart || date)`);
    assert.ok(w[ck] >= 0 && w[ck] <= 100, `${w.date}: ${ck} share in range`);
  }
}
/* the June-2026 Coalition split is the ONE hand-derived cell (CLP/LNP/Nat 34
   + Liberal 37 combined → 36; schema documents the derivation). estCohort
   rides exactly it, on the vsOn series alone — every other cell is printed */
const estMarks = [...FF.vsOn, ...FF.vsCoal].flatMap((w) => (w.estCohort ? [{ date: w.date, cohort: w.estCohort }] : []));
assert.deepEqual(estMarks, [{ date: "2026-06-26", cohort: "coal" }],
  "exactly one cohort of one wave carries the est derivation, and it is June's Coalition split");
const jun = byDate.get("2026-06-26");
assert.equal(jun.tpp_split_on.lnp, 36, "June's derived Coalition split is 36/64 on the row");

/* the 2025 election rings: ALL FOUR carriers are the AEC's counted
   flows in the seats that finished Labor v Coalition, summed from its
   HouseTcpFlowByDivision file (the constants typed from
   .build/aec-2025-region-tpp-flows.mjs's output — rerun it to re-derive;
   the user, 2026-10-13: "the 2025 election flows are based on seat
   classification, which she worked out already") — `all` the same 115
   seats as the three region views partition, so the parts ballot-weight
   to the whole (2026-10-19 reader report). Until 2026-10-19 these were a
   replay of the distribution of preferences that blended origins in
   cascaded piles (GRN 80.45, ON 33.02); the closeness pins below keep it
   from coming back. The estimator's all-150-seat constants (flows.mjs's
   FLOW) ride `all.nat` for the footnote, never the cells */
assert.ok(FF.elec2025r && FF.elec2025r.all, "elec2025r carries the national rings carrier");
assert.deepEqual(Object.keys(FF.elec2025r).sort(), ["all", "inner", "outer", "regional"],
  "elec2025r carries the all-seats carrier plus the three seat-classification carriers");
assert.ok(!FF.elec2025, "the old single elec2025 carrier is gone — the rings ride elec2025r.all");
const COUNTED = { all: { grn: 87.46, onp: 25.86, oth: 48.33, cl: "115 of 150", of: "every seat that finished Labor v Coalition" },
                  inner: { grn: 90.29, onp: 25.99, oth: 51.57, cl: "25 of 43", of: "inner metro" },
                  outer: { grn: 86.95, onp: 27.65, oth: 48.88, cl: "40 of 45", of: "outer metro" },
                  regional: { grn: 85.76, onp: 24.76, oth: 47.19, cl: "50 of 62", of: "regional or rural" } };
assert.ok(Math.abs(FF.elec2025r.all.xm - (2025 * 12 + 4 + 2 / 31)) < 1e-3,
  `the carrier rides 3 May 2025 on the month-index scale (xm ${FF.elec2025r.all.xm})`);
assert.equal(JSON.stringify(FF.elec2025r.all.nat),
  JSON.stringify(Object.fromEntries(["grn", "onp", "oth"].map((k) => [k, Math.round(FLOW_PIN[k] * 1e4) / 100]))),
  "all.nat quotes the estimator's all-150-seat constants, to the hundredth");
assert.ok(Math.abs(FF.elec2025r.all.grn - FF.elec2025r.all.nat.grn) < 1.5 && Math.abs(FF.elec2025r.all.onp - FF.elec2025r.all.nat.onp) < 1.5,
  "the classic-seat GRN and ON flows sit within 1.5 points of the AEC's all-seat figures — the blended replay (80.45/33.02) missed by 7");
for (const [rk, want] of Object.entries(COUNTED)) {
  const r = FF.elec2025r[rk];
  assert.deepEqual(Object.fromEntries(["grn", "onp", "oth"].map((k) => [k, r[k]])),
    Object.fromEntries(["grn", "onp", "oth"].map((k) => [k, want[k]])),
    `the ${rk} carrier rides the script's own constants (${want.grn}/${want.onp}/${want.oth} — rerun .build/aec-2025-region-tpp-flows.mjs to re-derive)`);
  assert.ok(r.der === true && r.cov === want.cl && r.scopeTtl && r.scopeNote.includes(want.of) && r.scopeNote.includes(want.cl),
    `the ${rk} carrier is starred and names its seats + coverage`);
  assert.ok(Math.abs(r.xm - FF.elec2025r.all.xm) < 1e-9, `the ${rk} carrier rides the same election day`);
  if (rk !== "all") {
    const all = FF.elec2025r.all;
    assert.ok(Math.abs(r.grn - all.grn) > 0.5 || Math.abs(r.onp - all.onp) > 0.5 || Math.abs(r.oth - all.oth) > 0.5,
      `the ${rk} carrier visibly differs from the all-seats one — a rekey that shows`);
  }
}

/* the crosses (user 2026-10-13; Hunter 2025 joined them 2026-10-20 with
   the explainer chart's Labor-v-One-Nation pairing flip): the counts that
   measured the Labor-v-One-Nation choice directly — Hunter (the AEC's
   count of the full distribution in its one ALP-v-ON classic seat),
   SA 2026 (Bonham's estimates) and Secret Harbour's early-voting-centre
   count. Each on its election DAY, none joined to any line. Farrer's pair
   is GONE (2026-10-13): its counts measured a Liberal-v-Nationals contest
   and One-Nation-independent races, nothing to do with One Nation voters'
   preferences */
assert.ok(Array.isArray(FF.bys) && FF.bys.length === 3, "bys carries the three measured-contest crosses");
assert.deepEqual([...FF.bys.map((d) => d.key)].sort(), ["harbour", "hunter", "sa2026"],
  "the crosses are Hunter 2025, SA 2026 and Secret Harbour — no Farrer reading survives (its counts were an independent national contest's)");
const byKey = new Map((FF.bys || []).map((d) => [d.key, d]));
assert.deepEqual(Object.fromEntries(["coal", "grn", "oth"].map((k) => [k, byKey.get("hunter")[k]])), { coal: 17.06, grn: 87.39, oth: 40.25 },
  "Hunter 2025: the AEC's counted flows (Nationals 17.06 / Greens 87.39 / five minor parties 40.25 to Labor)");
assert.equal(byKey.get("hunter").date, "2025-05-03", "Hunter rides its election day");
assert.equal(byKey.get("hunter").lbl.coal, "Nationals", "Hunter's Coalition cohort names the partner — no Liberal stood");
/* SA 2026 is THIS SITE's estimate (user 2026-10-21 review: a cross with no
   range hid that it and Bonham's differ), with its tested 90% misses */
const SAC = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "state-flows-backtest.json"), "utf8")).contests["sa-2026-alp-onp"];
const sa = byKey.get("sa2026");
assert.deepEqual(Object.fromEntries(["coal", "grn", "oth"].map((k) => [k, sa[k]])),
  { coal: Math.round(SAC.model.lib * 10) / 10, grn: Math.round(SAC.model.grn * 10) / 10, oth: Math.round(SAC.model.oth * 10) / 10 },
  "SA 2026: the estimator's Liberal / Greens / all-others flows to Labor");
assert.equal(sa.kind, "est", "SA 2026 is an estimate");
assert.deepEqual({ ...sa.err }, { coal: SAC.err90.lib, grn: SAC.err90.grn, oth: SAC.err90.oth }, "SA 2026 carries the estimator's tested 90% misses");
assert.ok(["coal", "grn", "oth"].every((k) => sa.err[k] > 0 && sa.err[k] < 6), "each SA error is a real, bounded figure");
assert.ok(/Bonham 33\.9/.test(sa.alt.coal) && /Bonham 84\.8/.test(sa.alt.grn), "Bonham's figures ride beside the site's");
assert.equal(byKey.get("hunter").kind, "count", "Hunter is a count");

assert.equal(byKey.get("sa2026").date, "2026-03-21", "SA 2026 rides its election day");
assert.equal(byKey.get("sa2026").lbl.coal, "Liberal", "SA's Coalition cohort names the partner");
/* Secret Harbour (user 2026-10-22): the whole-seat estimate from the early
   voting centre's count sheets plus the rest of the seat's totals
   (.build/secret-harbour-flows.py), its bars the range over ways of
   dividing the rest's known total */
const SHF = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "secret-harbour-flows.json"), "utf8"));
const hb = byKey.get("harbour");
assert.deepEqual([hb.coal, hb.grn, hb.oth], ["lib", "grn", "oth"].map((g) => Math.round(SHF.estimate[g] * 10) / 10),
  "Secret Harbour: the whole-seat estimate");
assert.equal(hb.kind, "est", "Secret Harbour is an estimate now, not a partial count");
for (const [ck, g] of [["coal", "lib"], ["grn", "grn"], ["oth", "oth"]]) {
  assert.deepEqual([...hb.range[ck]], SHF.range[g], `Secret Harbour ${g}: its range`);
  assert.ok(hb.range[ck][0] <= hb[ck] && hb[ck] <= hb.range[ck][1], `Secret Harbour ${g}: the estimate sits in its range`);
}
assert.equal(SHF.early_polling_place.lib, 29.83, "the early voting centre's counted Liberal flow (Green's 70.2% to One Nation)");
assert.equal(byKey.get("harbour").date, "2026-08-29", "Secret Harbour rides 29 Aug 2026");
for (const d of FF.bys) {
  const [y, mo, dy] = d.date.split("-").map(Number);
  const dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  assert.ok(Math.abs(d.xm - (y * 12 + mo - 1 + (dy - 1) / dim)) < 1e-3,
    `${d.key}: xm is its own election day on the month-index scale`);
  assert.ok(d.label && d.win && d.sub, `${d.key}: the mark names its count, day and provenance`);
}

/* the MRP carriers: DemosAU's regional tables for the two One Nation
   contests (the ledger's region menu rekeys them) */
assert.ok(Array.isArray(FF.demosOn) && FF.demosOn.length >= 2, "demosOn carries the MRP's Labor-v-One-Nation regional carriers");
assert.ok(Array.isArray(FF.lnpOn) && FF.lnpOn.length >= 2, "lnpOn carries the MRP's Coalition-v-One-Nation carriers");
const q4Demos = FF.demos.find((w) => w.date === "2026-12-02");
assert.deepEqual({ grn: q4Demos.grn, onp: q4Demos.onp, oth: q4Demos.oth }, { grn: 85, onp: 15, oth: 45 },
  "Q4's three national respondent-allocated flows to Labor ride the Labor-v-Coalition carrier");
assert.equal(FF.demos.filter((w) => w.grn != null || w.oth != null).length, 1,
  "earlier reports' One Nation-only figures are not backfilled by analogy");
const q4AlpOn = FF.demosOn.find((w) => w.date === "2026-12-02");
assert.deepEqual({ ...q4AlpOn.inner }, { coal: 44, grn: 93, oth: 73 });
assert.deepEqual({ ...q4AlpOn.outer }, { coal: 34, grn: 82, oth: 64 });
assert.deepEqual({ ...q4AlpOn.regional }, { coal: 34, grn: 82, oth: 53 });
assert.deepEqual({ ...q4AlpOn.all }, { coal: 37, grn: 86, oth: 61 }, "Q4's all-regions weighting uses its own location tables");
const q4LnpOn = FF.lnpOn.find((w) => w.date === "2026-12-02");
assert.deepEqual({ ...q4LnpOn.inner }, { alp: 86, grn: 89, oth: 68 });
assert.deepEqual({ ...q4LnpOn.outer }, { alp: 81, grn: 85, oth: 66 });
assert.deepEqual({ ...q4LnpOn.regional }, { alp: 82, grn: 89, oth: 66 });
assert.deepEqual({ ...q4LnpOn.all }, { alp: 83, grn: 88, oth: 67 });

// ---- the explainer's old address is a redirect stub ----------------------------------------
/* the explainer lives in the old site's /old/flows-explained/ tab page (build.mjs 5a +
   explained-article.html); the address it had at the root keeps answering, section
   anchors and all. (/preference-flows/, its address before that, is a page of the new site.) */
const page = fs.readFileSync(path.join(ROOT, "flows-explained", "index.html"), "utf8");
assert.ok(page.includes('<meta http-equiv="refresh" content="0; url=/old/flows-explained/">'),
  "the stub's meta refresh points at /old/flows-explained/");
assert.ok(page.includes('location.replace("/old/flows-explained/" + location.search + location.hash)'),
  "the script redirect preserves the hash (the page's section anchors survive as ids)");
assert.ok(page.includes('<link rel="canonical" href="https://auspoltracker.com/old/flows-explained/">'),
  "the stub cedes the canonical to the page's new address");
assert.ok(!fs.existsSync(path.join(ROOT, "assets", "flow-splits.json")),
  "the retired flow-splits.json asset is gone");
console.log("test-flow-splits: ok");
