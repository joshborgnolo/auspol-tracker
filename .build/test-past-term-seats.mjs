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
console.log("PASS: past terms' Seats view holds only the eight MRPs of 2019–25, seat-only models count nowhere, and a swing simulation isn't called an MRP");
