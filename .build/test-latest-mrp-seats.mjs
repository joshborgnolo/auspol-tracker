import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const Babel = createRequire(import.meta.url)("./newtracker/vendor/babel-standalone.js");
let source = fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/rd-polls.jsx"), "utf8");
const seatBody = source.split("  const seatLine = (e) => {")[1].split("  /* the Next column:")[0];
source += "\n;window.__rdPollRow = rdPollRow;";
const ctx = vm.createContext({
  console,
  React: { createElement: (type, props, ...children) => ({ type, props: { ...props, children } }) },
  inkOf: (x) => x,
  plParties: [["alp", "ALP"], ["lnp", "L/NP"], ["grn", "GRN"], ["onp", "ON"], ["oth", "OTH"]],
  window: { AUSPOL: { monthName: () => "Dec" } },
});
ctx.rdLgPrims = () => ctx.plParties.map(([id, lab]) => ({ id, lab }));
ctx.RD_AP_PRIM_META = {};
const component = sourceOfSeat => sourceOfSeat.split("function RdMRPSeatChart({ seats, heading })")[1].split("\nfunction rdLgLines(")[0];
const componentSource = component(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/rd-allpolls.jsx"), "utf8"));
vm.runInContext(Babel.transform("function RdMRPSeatChart({ seats, heading })" + componentSource + "\nglobalThis.RdMRPSeatChart=RdMRPSeatChart;", { presets: ["react"] }).code, ctx);
vm.runInContext(Babel.transform(source, { presets: ["react"] }).code, ctx);
vm.runInContext(Babel.transform("window.__rdSeatLine = function(e) {" + seatBody, { presets: ["react"] }).code, ctx);
const dataFile = fs.readdirSync(path.join(ROOT, ".build/newtracker/assets")).find((f) => /^9f09dca2-.*\.js$/.test(f));
const w = {};
new Function("window", fs.readFileSync(path.join(ROOT, ".build/newtracker/assets", dataFile), "utf8"))(w);
const rows = w.AUSPOL.individualPolls.filter((p) => / \(MRP\)$/.test(p.pollster) && p.seats);
assert.ok(rows.length > 2, "several houses' MRPs are covered");
const text = (node) => {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(text).join(" ");
  return text(node.props?.children);
};
for (const p of rows) {
  const row = ctx.window.__rdPollRow(p);
  assert.deepEqual(row.seats, p.seats, `${p.pollster}: rdPollRow forwards the projection`);
  const display = ctx.window.__rdSeatLine({ poll: row });
  assert.equal(display.props.children?.[0]?.props?.className, "rd-mrp-chart", `${p.pollster}: takes the shared composition-chart branch`);
  const out = text(display);
  assert.ok(out.includes("Seats"), `${p.pollster}: the Latest seats heading remains`);
  for (const [id, s] of Object.entries(p.seats.p)) {
    const val = s.est != null ? s.est : s.lo + "–" + s.hi;
    assert.ok(out.includes(String(val)), `${p.pollster}: ${id} seat figure is visible`);
  }
}
assert.equal(ctx.window.__rdSeatLine({ poll: { pollster: "Essential", seats: undefined } }), null,
  "ordinary polls get no seat line");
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
console.log(`PASS: Latest polls carries and renders all ${rows.length} MRP seat projections; /polls/ carries the same rows and wider pollster column`);
