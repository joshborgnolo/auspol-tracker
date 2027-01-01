// The polls table's Seats view in past terms: the MRPs of 2019–22 and 2022–25 (data/past-seat-estimates.json), as
// the past terms' polls carry them. Four join a poll the term already holds; the rest are seat models alone, with no
// vote figures, counted in no average and drawn by no vote line. A count simulated from swings in one ordinary
// poll is labelled as that, not as an MRP.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const json = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
const source = json(".build/newtracker/assets/cycle-source.json"), est = json("data/past-seat-estimates.json"), polls = json("data/polls.json");

const seated = (term) => (source[term]?.polls || []).filter((p) => p.seats);
assert.deepEqual(seated("2019").map((p) => [p.firm, p.date]), [["YouGov MRP", "2022-05-07"]], "the 2019–22 term has YouGov's MRP for The Australian alone");
assert.equal(seated("2022").length, 7, "the 2022–25 term has seven MRPs: four from RedBridge/Accent, three from YouGov");
for (const term of Object.keys(source)) if (!["2019", "2022"].includes(term)) assert.equal(seated(term).length, 0, `${term}: no seats before 2022 or outside these terms`);

for (const [src, rows] of Object.entries(est).filter(([k]) => k !== "$comment")) for (const e of rows) {
  const where = `${src} ${e.firm} ${e.date}`;
  for (const [k, s] of Object.entries(e.seats.p)) {
    if (e.seats.rangeOnly) assert.ok(s.est == null && s.lo != null && s.hi != null, `${where}: a range-only source keeps ranges, no central figure (${k})`);
    if (s.lo != null) assert.ok(s.lo <= s.hi && (s.est == null || (s.lo <= s.est && s.est <= s.hi)), `${where}: ${k}'s figure sits in its range`);
  }
  const known = polls.cyclePolls[src].some((p) => p.firm === e.firm && p.date === e.date);
  assert.equal(known, !!e.match, `${where}: matches a stored poll exactly when it says it does`);
}

const termOf = { "2025": "2022", "2022": "2019" };
for (const [src, term] of Object.entries(termOf)) for (const p of seated(term).filter((p) => p.seatsOnly)) {
  assert.ok(["alp", "lnp", "grn", "onp", "oth", "tpp_alp", "imp_alp"].every((k) => p[k] == null), `${p.firm} ${p.date}: no vote figures`);
  assert.ok(p.noAgg && /no average/.test(p.noAggWhy), `${p.firm} ${p.date}: counted in no average, and says so`);
}
const hist = json(".build/newtracker/assets/dawn-hist.json");
assert.ok(!Object.values(hist.polls).flat().some(([, firm, , ...v]) => /\(MRP\)/.test(firm) && v.every((x) => x == null)), "no seat-only model reaches the home page's past-term dots");

/* the Basis cell: MRP, unless the seats were simulated from swings in an ordinary poll */
const template = fs.readFileSync(path.join(ROOT, ".build/dawn/template-polls.html"), "utf8");
const def = template.match(/const seatsMrp=[^;]+;/)[0];
const seatsMrp = vm.runInNewContext(def + "seatsMrp");
const swing = polls.polls.find((p) => p.pollster === "DemosAU" && p.date === "2026-08-20");
assert.equal(seatsMrp(swing), false, "DemosAU's August 2026 uniform-swing simulation is not labelled MRP");
for (const p of polls.polls.filter((p) => p.seats && /\(MRP\)$/.test(p.pollster))) assert.equal(seatsMrp(p), true, `${p.pollster} ${p.date} stays MRP`);
for (const p of [...seated("2019"), ...seated("2022")]) assert.equal(seatsMrp(p), true, `${p.firm} ${p.date} is an MRP`);
/* the Seats view's election row: in the two terms with MRPs alone, the seats each family won (the map's AEC count) */
const page = fs.readFileSync(path.join(ROOT, "polls/index.html"), "utf8");
const refs = JSON.parse(page.match(/"electionRefs":(\{.*?\}),"openingRefs"/s)?.[1] ?? "null");
assert.ok(refs, "the polls page carries its election rows");
assert.deepEqual(refs["2022"].seats, { p: { lnp: 43, alp: 94, grn: 1, oth: 12 }, total: 150 }, "2025 election: L/NP 43, ALP 94, GRN 1, others 12");
assert.deepEqual(refs["2019"].seats, { p: { lnp: 58, alp: 77, grn: 4, oth: 12 }, total: 151 }, "2022 election: L/NP 58, ALP 77, GRN 4, others 12");
for (const [term, e] of Object.entries(refs)) if (!["2019", "2022"].includes(term)) assert.equal(e.seats, undefined, `${term}: no seats row without an MRP to read it against`);
assert.match(template, /refFacet=e=>[^;]*F==='seats'&&!!e\?\.seats/, "the result row joins Seats only where it holds seats");
console.log("PASS: past terms' Seats view holds only the eight MRPs of 2019–25, seat-only models count nowhere, a swing simulation isn't called an MRP, and the 2022 and 2025 results stand above their MRPs");
