// The census each measure on the map says it's from, held to the stores the figures were built from.
// An election between two censuses blends them, but a measure only one of the two published is that one's
// alone (the build falls back to it), and the card has to say so. Reads data/booth-demo-*.json and
// data/booth-seifa-voter-*.json, one at a time (about 5 seconds).
// Run: node .build/test-map-census-sources.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = fs.readFileSync(path.join(ROOT, ".build/map/app/app-1-base.js"), "utf8");
const from = base.indexOf("const ONE_CENSUS = "), to = base.indexOf("// a year carries the income lanes only when", from);
assert.ok(from > 0 && to > from, "the census-source block is where this test looks for it");
const box = vm.createContext({});
vm.runInContext(`let shown = ""; const isCob = () => false; ${base.slice(from, to).replace("function demoFrom(m, key = demoKey())", "function demoFrom(m, key)")}; this.demoFrom = demoFrom; this.ONE_CENSUS = ONE_CENSUS; this.venueCensus = venueCensus;`, box);
const { demoFrom, ONE_CENSUS, venueCensus } = box;

// a store's lane -> the measures it feeds on the page
const MEASURES = (lane, option) => {
  if (["loinc", "hiqinc", "incMed"].includes(lane)) return ["inc"];
  if (["occ", "anc", "cob"].includes(lane)) return [lane];
  if (["ind", "ten", "rel"].includes(lane)) return [`${lane}:${option}`];
  if (lane === "arrv") return ["arrmed", "arr10"];
  if (lane === "prof") return option === "limited" ? ["engpoor"] : [];
  if (lane === "langOther") return ["lang"];
  return ["hiinc", "y12less", "age", "mar"].includes(lane) ? [] : [lane];
};
const YEARS = [1993, 1996, 1998, 2004, 2007, 2010, 2013, 2016, 2019];
for (const y of YEARS) {
  const core = JSON.parse(fs.readFileSync(path.join(ROOT, `map/data/core-${y}.json`), "utf8"));
  const m = { year: y, demoBasis: core.demoBasis, demoInterp: core.demoInterp, demoYear: core.demoYear };
  const store = JSON.parse(fs.readFileSync(path.join(ROOT, `data/${core.demoBasis === "venue" ? "booth-demo" : "booth-seifa-voter"}-${y}.json`), "utf8"));
  // each measure: at how many places it's measured, and at how many it's blended
  const seen = new Map(); let n = 0;
  for (const b of store.booths) {
    if (!b.demo && !b.demoI) continue;
    n++;
    for (const [side, d] of [[0, b.demo], [1, b.demoI]]) for (const [lane, v] of Object.entries(d || {})) {
      if (lane === "persons" || lane === "cov" || v == null) continue;
      for (const [option, x] of typeof v === "object" ? Object.entries(v) : [["", v]]) if (x != null) for (const k of MEASURES(lane, option)) {
        const c = seen.get(k) || seen.set(k, [new Set(), new Set()]).get(k); c[side].add(n);
      }
    }
  }
  const alone = [];
  for (const [k, [measured, blended]] of seen) if (k !== "cob" && measured.size > 0.3 * n && blended.size < 0.5 * n) alone.push(k);
  // (the 1996 census printed no incomes, so 1993's and 1996's rest on 1991's: the 1993 store repeats that median on its blended side)
  if (y === 1993 && !alone.includes("inc")) alone.push("inc");
  assert.deepEqual(alone.sort(), [...(ONE_CENSUS[y] || [])].sort(), `${y}: the measures read from one census`);
  const measured = demoFrom(m, "cob");
  assert.equal(measured.length, 1, `${y}: birthplaces are one census's`);
  for (const k of alone) assert.deepEqual([...demoFrom(m, k)], [...measured], `${y}: ${k} is the measured census's`);
  assert.deepEqual([...demoFrom(m, "lang")], [core.demoInterp.c0, core.demoInterp.c1], `${y}: language is blended between the two`);
  if (core.demoInterp.incomeBlock) assert.deepEqual([...demoFrom(m, "inc")], [core.demoInterp.incomeBlock.c0, core.demoInterp.incomeBlock.c1], `${y}: incomes are blended across the wider pair`);
  if (core.demoBasis === "venue") assert.equal(venueCensus(y), core.demoInterp.c0, `${y}: the census measured is the earlier of the pair`);
}
// the elections read from one census throughout
assert.deepEqual([...demoFrom({ year: 2001, demoBasis: "venue" }, "lang")], [2001]);
assert.deepEqual([...demoFrom({ year: 2025, demoBasis: "voter" }, "occ")], [2021]);
assert.deepEqual([...demoFrom({ year: "sa18", demoBasis: "sa1", demoYear: 2016 }, "lang")], [2016]);
console.log("map census sources: every measure names the census its figures are from");
