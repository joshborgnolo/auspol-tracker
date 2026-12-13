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
    for (const v of row) assert.ok(v === null || (Number.isInteger(v) && v >= 0 && v <= 100), `${t.id} ${g} value`);
    const s = row.reduce((a, v, i) => a + (v !== null && !(t.parties[i] === "coalition" && t.parties.includes("liberal")) ? v : 0), 0);
    assert.ok(Math.abs(s - 100) <= 4, `${t.id} ${g} sums to ~100 (got ${s})`);
  }
}
console.log(`newspapers group tables: ${f.tables.length} tables ok`);
