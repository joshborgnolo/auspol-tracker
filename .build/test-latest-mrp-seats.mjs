import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataFile = fs.readdirSync(path.join(ROOT, ".build/newtracker/assets")).find((f) => /^9f09dca2-.*\.js$/.test(f));
const w = {};
new Function("window", fs.readFileSync(path.join(ROOT, ".build/newtracker/assets", dataFile), "utf8"))(w);
const rows = w.AUSPOL.individualPolls.filter((p) => / \(MRP\)$/.test(p.pollster) && p.seats);
assert.ok(rows.length > 2, "several houses' MRPs are covered");
const dawnTemplate = fs.readFileSync(path.join(ROOT, ".build/dawn/template-polls.html"), "utf8");
assert.ok(dawnTemplate.includes(".poll-col{width:17%}"), "the pollster column has the requested laptop width");
assert.ok(dawnTemplate.includes("class=\"seat-proj\"") && dawnTemplate.includes("<strong>Seats:"), "the projection renders prominently");
assert.ok(dawnTemplate.includes("if(p.seats)sec.push(['seats',seatChart(p)]);"), "the composition chart belongs in the dedicated Seats ledger section");
assert.ok(!dawnTemplate.includes("if(p.seats)s+=seatChart(p);"), "no duplicate chart remains in Primary's inline detail");
assert.ok(!dawnTemplate.includes("class=\"seat-note\""), "no in-row pollster-column label is added");
const dawnCtx = vm.createContext({ ORDER: ["alp", "lnp", "grn", "onp", "oth"], ABBR: { alp: "ALP", lnp: "L/NP", grn: "GRN", onp: "ON", oth: "OTH" } });
vm.runInContext(dawnTemplate.match(/function seatSummary\(p\)\{[\s\S]*?\n\}/)[0], dawnCtx);
const dawnPolls = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/dawn-polls.json"), "utf8")).polls;
for (const p of dawnPolls.filter((p) => / \(MRP\)$/.test(p.h))) {
  const out = dawnCtx.seatSummary(p);
  if (!p.seats) { assert.equal(out, "", `${p.h}: no projection, so no seat attribution is invented`); continue; }
  for (const [id, s] of Object.entries(p.seats.p)) {
    assert.ok(out.includes(String(s.est)), `${p.h}: /polls/ prints ${id}'s seat total`);
    if (s.lo != null && s.hi != null) assert.ok(out.includes(`(${s.lo}–${s.hi})`), `${p.h}: /polls/ keeps the range for ${id}`);
  }
}
const nov2025 = dawnPolls.find((p) => p.h === "DemosAU (MRP)" && p.d === "2025-11-11");
assert.equal(Object.values(nov2025.seats.p).reduce((sum, p) => sum + p.est, 0), 150, "November 2025's projection seats all 150, Others included");
console.log(`PASS: /polls/ carries all ${rows.length} MRP seat projections and the wider pollster column`);
