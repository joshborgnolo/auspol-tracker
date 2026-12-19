/* the polls page's election reference row (dawn/election-refs.mjs): a past term's closing election,
   from the site's own records, pinned above the term's polls in the Primary and 2PP facets */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { electionRefs } from "./dawn/election-refs.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assets = path.join(ROOT, ".build", "newtracker", "assets");
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(assets, "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8"), ctx);
const cycles = ctx.window.AUSPOL.cycles, source = read(path.join(assets, "cycle-source.json"));
const elections = read(path.join(ROOT, "data", "polls.json")).elections, ph = read(path.join(ROOT, "data", "primary-history.json"));
const refs = electionRefs(source, cycles, ph);
const years = cycles.map((c) => c.year).sort((a, b) => a - b), current = cycles.find((c) => c.current).year;

/* every past term gets the election that closed it, labelled as the cycle menu labels the term */
for (let i = 0; i < years.length - 1; i++) {
  const open = years[i], close = years[i + 1], r = refs[open];
  if (!source[String(open)]) continue;
  assert.ok(r, `term opened ${open}: a reference row`);
  assert.equal(r.year, close, `term opened ${open}: the closing election, ${close}`);
  const e = elections["e" + close];
  if (e) {
    assert.equal(r.date, e.date, `${close}: the election's own date`);
    assert.ok(Math.abs(r.tpp - e.tpp_alp) < 0.051, `${close}: Labor's 2PP is the site's record (${r.tpp} v ${e.tpp_alp})`);
    /* the primaries are the past-cycle record's own (below); data/polls.json's elections block differs from it
       for a few elections (1974, 1977, 1987, 1996, 1998, 2016), which is the data's to settle, not this row's */
  }
  /* the shares still sum as the record's do: a split party leaves Others by the same amount */
  const src = source[String(open)].polls.find((p) => p.firm === "Election" && p.date === r.date);
  for (const k of ["alp", "lnp"]) assert.equal(r.p[k], src[k], `${close}: ${k} is the past-cycle record's`);
  const sum = (o) => Object.values(o).reduce((a, v) => a + (typeof v === "number" ? v : 0), 0);
  assert.ok(Math.abs(sum(r.p) - sum({ alp: src.alp, lnp: src.lnp, grn: src.grn, onp: src.onp, oth: src.oth })) < 0.11, `${close}: shares sum as the record's`);
  for (const k of r.folded) assert.equal(r.p[k] ?? null, null, `${close}: a folded party has no figure of its own`);
  if (r.url) assert.match(r.url, /^https:\/\/results\.aec\.gov\.au\//, `${close}: the link is the AEC's`);
}
assert.equal(refs[current], undefined, "the current term has no reference row");

/* 2013 and 2016 carry both elections in their source: the closing one is the row */
assert.equal(refs[2013].year, 2016);
assert.equal(refs[2022].date, elections.e2025.date);
/* a party the term's polls report, split out of Others where the AEC-derived history records it, else named as folded */
assert.equal(refs[1987].p.dem, Math.round(ph.fed.dem[ph.fed.years.indexOf(1990)] * 10) / 10, "1990: the Democrats from primary-history");
assert.ok(refs[1955].folded.includes("dlp"), "1958: the DLP has no national figure in the site's records, so Others carries it");

/* the page draws it only on a past term, only in Primary (not consideration) and 2PP, and never as a poll */
const page = fs.readFileSync(path.join(ROOT, "polls", "index.html"), "utf8");
assert.match(page, /"electionRefs":\{/, "the polls page carries the reference rows");
assert.match(page, /const electionRef=\(\)=>CYCLE!=='current'&&CYCLE!=='all'&&\(\(F==='primary'&&!consideration\)\|\|F==='twopp'\)/, "past terms, Primary and 2PP only");
assert.match(page, /<tr class="ref-row">/, "the row is not a tr.poll, so nothing that reads polls (opening, sorting, tests) takes it for one");
assert.ok(!/electionRef|ref-row/.test(page.match(/const FACETS=\{[\s\S]*?\n\};/)[0]), "no facet's rows, sort or search read it");
console.log("election reference rows: ok");
