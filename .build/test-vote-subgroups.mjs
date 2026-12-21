#!/usr/bin/env node
/* Pins "The vote by subgroup": a poll's own crossed cuts (demographics.json
   `subgroups`), shown under "The vote by group" in the opened poll on Dawn's
   polls page (template-polls.html subgroupMarkup) and in the legacy All-polls
   drawer (rd-allpolls.jsx RdApSubgroups).

   The one wave carrying them is RedBridge/Accent's 26 Nov 2025 large-sample
   poll (fieldwork 7–26 Nov, n=4,775): Accent's 1 Dec 2025 report for it
   prints Table 2, generation by gender (p. 15), Table 3, generation by home
   ownership (p. 17), and Table 4, generation by financial stress (p. 19).
   The cells below were read off that report. Runs after the build (npm test
   builds first): it reads the built Dawn polls data and page. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { subgroupsProblem, sharesProblem } from "./crosstab-parse.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

// ---- the data: the wave's two crossings, as the report printed them --------
const demo = JSON.parse(read("data/demographics.json"));
const w = demo.waves.find((x) => x.pollster === "RedBridge/Accent" && x.date === "2025-11-26");
assert.ok(w, "the 26 Nov 2025 RedBridge/Accent wave is on file");
assert.equal(subgroupsProblem(w.subgroups), null, "every subgroup cell passes the gate");
assert.match(w.subgroupSource, /b86980_59aef60e2d644fc38ed58658564239b1\.pdf$/, "the subgroups cite the poll's own 1 Dec 2025 report");
assert.deepEqual(w.subgroups.map((s) => [s.by, s.table]), [[["generation", "gender"], "Table 2"], [["generation", "housing"], "Table 3"], [["generation", "stress"], "Table 4"]]);
const GENS = ["Boomers", "Gen X", "Millennials", "Gen Z"];
const P = ["alp", "lnp", "onp", "grn", "oth"];   // the report's column order
const row = (c) => P.map((k) => c[k]);
const t2 = w.subgroups[0].cells, t3 = w.subgroups[1].cells;
assert.deepEqual(Object.keys(t2), GENS);
assert.deepEqual(Object.keys(t3), GENS);
assert.deepEqual(GENS.map((g) => Object.keys(t2[g])), GENS.map(() => ["Men", "Women"]));
assert.deepEqual(GENS.map((g) => Object.keys(t3[g])), GENS.map(() => ["Own outright", "Mortgage", "Renting and other"]));
const TABLE2 = {
  Boomers: [[33, 34, 22, 2, 9], [34, 30, 22, 2, 12]],
  "Gen X": [[35, 24, 26, 6, 9], [31, 30, 17, 9, 13]],
  Millennials: [[38, 23, 16, 11, 12], [36, 22, 15, 16, 11]],
  "Gen Z": [[44, 20, 9, 18, 9], [31, 16, 6, 37, 10]],
};
const TABLE3 = {
  Boomers: [[32, 34, 22, 2, 10], [35, 33, 18, 3, 11], [40, 17, 26, 2, 15]],
  "Gen X": [[32, 35, 19, 6, 8], [35, 26, 20, 7, 12], [31, 20, 27, 10, 12]],
  Millennials: [[34, 24, 19, 10, 13], [39, 25, 15, 11, 10], [34, 18, 15, 19, 14]],
  "Gen Z": [[35, 26, 6, 23, 10], [39, 26, 5, 24, 6], [38, 13, 9, 29, 11]],
};
for (const g of GENS) {
  assert.deepEqual([row(t2[g].Men), row(t2[g].Women)], TABLE2[g], `Table 2 ${g}`);
  assert.deepEqual([row(t3[g]["Own outright"]), row(t3[g].Mortgage), row(t3[g]["Renting and other"])], TABLE3[g], `Table 3 ${g}`);
  for (const r of [...TABLE2[g], ...TABLE3[g]]) assert.equal(r.reduce((a, b) => a + b, 0), 100, `${g}: each printed row sums to 100`);
}
const TABLE4 = {
  Boomers: [[29, 21, 31, 2, 17], [31, 33, 23, 3, 10], [37, 31, 20, 2, 10], [36, 37, 17, 1, 9]],
  "Gen X": [[27, 17, 30, 10, 16], [34, 27, 21, 8, 10], [32, 33, 19, 7, 9], [47, 34, 8, 3, 8]],
  Millennials: [[29, 24, 18, 16, 13], [38, 20, 16, 14, 12], [42, 26, 9, 14, 9], [38, 29, 17, 5, 11]],
  "Gen Z": [[32, 17, 13, 28, 10], [39, 18, 5, 28, 10], [41, 18, 8, 25, 8], [49, 6, 13, 26, 6]],
};
const STRESS = ["A great deal of stress", "Some stress", "Not much stress", "No stress at all"];
const t4 = w.subgroups[2].cells;
assert.deepEqual(Object.keys(t4), GENS);
for (const g of GENS) {
  assert.deepEqual(Object.keys(t4[g]), STRESS);
  assert.deepEqual(STRESS.map((lab) => row(t4[g][lab])), TABLE4[g], `Table 4 ${g}`);
  for (const r of TABLE4[g]) assert.equal(r.reduce((a, b) => a + b, 0), 100, `${g}: each stress row sums to 100`);
}
assert.equal(w.subgroups.reduce((n, sg) => n + Object.values(sg.cells).reduce((m, rows) => m + Object.keys(rows).length, 0), 0), 36, "all three printed tables are on file in full");
// the gate catches a misread cell
assert.match(subgroupsProblem([{ by: ["generation", "gender"], cells: { Boomers: { Men: { alp: 33, lnp: 34, grn: 2, onp: 82, oth: 9 } } } }]), /sum to 160/);
assert.match(subgroupsProblem([{ by: ["generation"], cells: {} }]), /two dims/);
assert.equal(subgroupsProblem(undefined), null);
assert.equal(sharesProblem(t2.Boomers), null);
// the cut stays facet-only: no other wave carries subgroups
assert.deepEqual(demo.waves.filter((x) => x.subgroups).map((x) => x.pollster + "|" + x.date), ["RedBridge/Accent|2025-11-26"]);

// ---- the built Dawn polls data carries them to the opened poll -------------
const dawn = JSON.parse(read(".build/newtracker/assets/dawn-polls.json"));
const withSg = dawn.polls.filter((p) => p.grp && p.grp.sg);
assert.deepEqual(withSg.map((p) => p.h + "|" + p.d), ["RedBridge/Accent|2025-11-26"], "only the 26 Nov poll opens with subgroup tables");
const sg = withSg[0].grp.sg;
assert.equal(sg.src, w.subgroupSource);
assert.deepEqual(sg.c.map((c) => c.rows.length), [8, 12, 16]);
assert.deepEqual(sg.c[1].rows[2], ["Boomers", "Renting and other", [40, 17, 2, 26, 15]], "rows keep the data's alp/lnp/grn/onp/oth order");
assert.ok(sg.c[2].rows.some((r) => r[0] === "Gen Z" && r[1] === "No stress at all" && r[2].join(",") === "49,6,26,13,6"), "the generation-and-stress rows reach Dawn intact");
assert.ok(withSg[0].grp.d && withSg[0].grp.d.generation, "the vote by group's own table is still there");

// ---- the page renders them under "The vote by group" -----------------------
const page = read("polls/index.html");
const fnStart = page.indexOf("const SG_DIM=");
const fnEnd = page.indexOf("\n}\n", page.indexOf("function subgroupMarkup(p)")) + 3;
assert.ok(fnStart > 0 && fnEnd > fnStart, "the built polls page carries subgroupMarkup");
const ctx = {
  ORDER: ["alp", "lnp", "onp", "grn", "oth"], PK: ["alp", "lnp", "grn", "onp", "oth"],
  ABBR: { alp: "ALP", lnp: "L/NP", grn: "GRN", onp: "ON", oth: "OTH" },
  num: (v) => (v == null ? "–" : String(v)),
  esc: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
  houseName: (h) => h,
};
vm.runInNewContext(page.slice(fnStart, fnEnd) + "\nthis.subgroupMarkup=subgroupMarkup;", ctx);
const html = ctx.subgroupMarkup(withSg[0]);
assert.ok(html.startsWith("<h4>The vote by subgroup</h4>"), "the subhead reads The vote by subgroup");
assert.ok(!/measured\)/.test(html), "no (measured) in the subhead");
assert.ok(html.includes("<caption>Generation by gender</caption>") && html.includes("<caption>Generation by home ownership</caption>") && html.includes("<caption>Generation by financial stress</caption>"), "all three joint cuts are titled");
assert.equal((html.match(/<tr class="sgg">/g) || []).length, 12, "each generation heads its rows in all three tables");
assert.ok(html.includes('<tr><td title="Renting and other">Renting and other</td><td>40</td><td>17</td><td>26</td><td>2</td><td>15</td></tr>'), "cells follow the page's party order and long labels retain a full-text tooltip");
assert.ok(html.includes("Table 2 and Table 3 and Table 4") && html.includes(sg.src), "the note names the tables and links the report");
assert.equal(ctx.subgroupMarkup({ grp: { d: {} } }), "", "a poll without crossed cuts shows nothing extra");
const tpl = read(".build/dawn/template-polls.html");
assert.ok(/s\+=subgroupMarkup\(p\);\s*sec\.push\(\['demographics',s\]\)/.test(tpl), "the subgroup tables sit inside the vote by group section, after its table");

// ---- the legacy drawer mirrors it -------------------------------------------
const jsx = read(".build/newtracker/assets/rd-allpolls.jsx");
assert.ok(jsx.includes("function RdApSubgroups(") && jsx.includes('<span className="rd-apd-h">The vote by subgroup</span>'));
assert.ok(jsx.indexOf("<RdApSubgroups sg={p.grp.sg}") < jsx.indexOf("<RdApOnp2025 data={p.grp.onp2025} />"), "the drawer's subgroup tables follow the vote by group table");

console.log("PASS: the vote by subgroup – RedBridge/Accent's 26 Nov 2025 generation × gender, housing tenure and financial stress, gated and rendered under The vote by group on both ledgers");
