import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { demographicCharts } from "./dawn/demographics.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const template = fs.readFileSync(path.join(ROOT, ".build/dawn/template-polls.html"), "utf8");
const start = template.indexOf("  demographics:{label:'Demographics'");
const end = template.indexOf("  confidence:{label:'Confidence'");
assert.ok(start >= 0 && end > start, "the Demographics facet definition is findable");
const ctx = vm.createContext({
  archiveRows: () => [], ORDER: ["alp", "lnp", "grn", "onp", "oth"],
  ABBR: { alp: "ALP", lnp: "L/NP", grn: "GRN", onp: "ON", oth: "OTH" },
  CV: { alp: "alp", lnp: "lnp", grn: "grn", onp: "on", oth: "oth" },
  F: "demographics", SPLIT: "age", pairOf: (p) => ({ lab: p.lab, gap: p.gap }),
  esc: (s) => String(s), sg: (v) => (v < 0 ? "−" : v > 0 ? "+" : "") + Math.abs(v),
  pm: () => "", gapMoe: () => null,
});
vm.runInContext("FACETS = { demographics: " + template.slice(start + "  demographics:".length, template.lastIndexOf(",", end)) + " };", ctx);
const gap = { alp: -5, lnp: 12, grn: 2, onp: 7, oth: -1 };
const cells = ctx.FACETS.demographics.fig({ lab: "18–34 v 50+", gap });
assert.ok(Array.isArray(cells), "the facet returns complete cells, not a joined string");
assert.equal(cells.length, 6, "five party figures and one basis cell");
assert.equal(cells.filter((c) => c.startsWith("<td")).length, 6, "all six values are full table cells");
assert.ok(cells.every((c) => !c.includes("<td class=\"value other-cell\"><td")), "no nested-cell markup");
assert.equal(cells.at(-1), '<td class="basis"><span class="basis-short">18–34 v 50+</span><span class="basis-long">18–34 v 50+, in points</span></td>',
  "the comparison label uses Primary's basis cell");
for (const c of cells.slice(0, 5)) assert.ok(c.includes('<b class="number">'), "every figure uses Primary's bold numeric treatment");
vm.runInContext(template.match(/function resultCells\(p\)\{[\s\S]*?\n\}/)[0], ctx);
assert.ok(!ctx.resultCells({ gap }).includes('<td class="value other-cell"><td'), "the shared cell wrapper never nests cells");
const dataFile = fs.readdirSync(path.join(ROOT, ".build/newtracker/assets")).find((f) => /^9f09dca2-.*\.js$/.test(f));
const w = {};
new Function("window", fs.readFileSync(path.join(ROOT, ".build/newtracker/assets", dataFile), "utf8"))(w);
const charts = demographicCharts(w.AUSPOL.demographics), gender = charts.find((c) => c.id === "gender");
assert.ok(gender, "the dedicated demographics page has a Gender panel");
assert.deepEqual(gender.groups, ["Women", "Men"]);
assert.equal(gender.subject, "women");
assert.equal(gender.baseline, "men");
assert.ok(gender.reference && gender.frames.length > 1, "Gender gets the same interactive line-and-replay view as the others");
assert.equal(gender.of, charts.length, "the rank includes every facet, including Gender");
assert.ok(fs.readFileSync(path.join(ROOT, "demographics/index.html"), "utf8").includes('id="finding-gender"'), "the built page contains Gender's finding");
console.log("PASS: Demographics rows share Primary's full-cell format and Gender joins the standalone facet grid interactively");
