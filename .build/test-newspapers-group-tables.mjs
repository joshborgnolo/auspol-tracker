import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const f = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "newspapers-group-tables.json"), "utf8"));
assert.ok(f.tables.length >= 7, "group tables present");
const ids = new Set();
for (const t of f.tables) {
  assert.ok(!ids.has(t.id), `${t.id} unique`); ids.add(t.id);
  for (const k of ["pollster", "paper", "published", "page", "newspapersId", "pdf", "fieldwork", "sample", "question"]) assert.ok(t[k], `${t.id} cites ${k}`);
  assert.match(t.published, /^\d{4}-\d{2}-\d{2}$/, `${t.id} date`);
  assert.ok(fs.existsSync(path.join(ROOT, "data", t.pdf)), `${t.id} hosted page ${t.pdf} exists`);
  const labels = Object.values(t.dims).flat();
  assert.deepEqual(Object.keys(t.groups).sort(), [...labels].sort(), `${t.id} groups match dims`);
  for (const [g, row] of Object.entries(t.groups)) {
    assert.equal(row.length, t.parties.length, `${t.id} ${g} has a value per party`);
    for (const v of row) assert.ok(v === null || ((Number.isInteger(v) || ((t.published < "1980" || t.decimals === true) && Math.abs(v * 10 - Math.round(v * 10)) < 1e-9)) && v >= 0 && v <= 100), `${t.id} ${g} value`);
    const s = row.reduce((a, v, i) => a + (v !== null && !(t.parties[i] === "coalition" && t.parties.includes("liberal") && (row[t.parties.indexOf("liberal")] !== null || row[t.parties.indexOf("national")] !== null)) ? v : 0), 0);
    assert.ok(Math.abs(s - 100) <= 4, `${t.id} ${g} sums to ~100 (got ${s})`);
  }
}
console.log(`newspapers group tables: ${f.tables.length} tables ok`);
/* leader-popularity tables: each cites a hosted page, rows are four shares of ~100 */
for (const t of f.leaderTables || []) {
  assert.ok(t.id && t.published && t.page && t.pdf && fs.existsSync(path.join(ROOT, "data", t.pdf)), `${t.id} cites a hosted page`);
  for (const [k, v] of Object.entries(t.bySex)) if (k !== "n") for (const [g, row] of Object.entries(v)) {
    const s = row.reduce((a, x) => a + x, 0); assert.ok(Math.abs(s - 100) <= 3, `${t.id} ${k} ${g} sums to ~100 (got ${s})`);
  }
}
/* every Saulwick row filed into data/group-history-waves.json carries the men/women figures of a table here */
const ghw = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "group-history-waves.json"), "utf8")).waves.filter((w) => w.date < "2006");
for (const w of ghw) {
  const t = f.tables.find((x) => w.source.endsWith(x.pdf));
  assert.ok(t, `${w.date}: filed row cites a table in the evidence file`);
  if (w.dims.gender) {
    assert.equal(w.dims.gender.Men.alp, t.groups.Men[t.parties.indexOf("alp")], `${w.date} men ALP`);
    assert.equal(w.dims.gender.Women.lnp, t.groups.Women[t.parties.indexOf("coalition")], `${w.date} women coalition`);
  } else assert.equal(w.dims.state.NSW.alp, t.groups.NSW[t.parties.indexOf("alp")], `${w.date} NSW ALP (no sex columns printed)`);
  assert.equal(w.total.alp, t.overall.alp, `${w.date} total ALP`);
}
console.log(`leader tables ${(f.leaderTables || []).length}, filed pre-2006 group rows ${ghw.length} ok`);
