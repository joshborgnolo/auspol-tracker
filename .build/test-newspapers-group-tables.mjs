import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const f = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "newspapers-group-tables.json"), "utf8"));
assert.ok(f.tables.length >= 7, "group tables present");
const ids = new Set();
const existsInData = (relative) => {
  const stored = relative.startsWith("data/") && !relative.startsWith("data/data/") ? path.join(ROOT, relative) : path.join(ROOT, "data", relative);
  return fs.existsSync(stored);
};
const adjustedSum = (t, row) => row.reduce((a, v, i) => a + (v !== null && !(t.parties[i] === "coalition" && t.parties.includes("liberal") && (row[t.parties.indexOf("liberal")] !== null || row[t.parties.indexOf("national")] !== null)) ? v : 0), 0);
for (const t of f.tables) {
  assert.ok(!ids.has(t.id), `${t.id} unique`); ids.add(t.id);
  const trove = Boolean(t.troveId);
  const required = trove ? ["pollster", "paper", "published", "page", "troveId", "pdf", "html", "fieldwork", "question", "measure", "base"] : ["pollster", "paper", "published", "page", "newspapersId", "pdf", "fieldwork", "sample", "question"];
  for (const k of required) assert.ok(t[k], `${t.id} cites ${k}`);
  assert.match(t.published, /^\d{4}-\d{2}-\d{2}$/, `${t.id} date`);
  assert.ok(existsInData(t.pdf), `${t.id} hosted page ${t.pdf} exists`);
  if (trove) {
    assert.match(t.troveId, /^\d+$/, `${t.id} numeric Trove id`);
    assert.equal(t.url, `https://trove.nla.gov.au/newspaper/article/${t.troveId}`, `${t.id} original Trove source URL`);
    assert.ok(existsInData(t.html), `${t.id} cached OCR ${t.html} exists`);
    assert.ok(Array.isArray(t.sourceQuotes) && t.sourceQuotes.length, `${t.id} has source quote anchors`);
    assert.deepEqual(Object.keys(t.overall).sort(), [...t.parties].sort(), `${t.id} overall matches party columns`);
  }
  const labels = Object.values(t.dims).flat();
  assert.deepEqual(Object.keys(t.groups).sort(), [...labels].sort(), `${t.id} groups match dims`);
  for (const [g, row] of Object.entries(t.groups)) {
    assert.equal(row.length, t.parties.length, `${t.id} ${g} has a value per party`);
    for (const v of row) assert.ok(v === null || ((Number.isInteger(v) || ((t.published < "1980" || t.decimals === true) && Math.abs(v * 10 - Math.round(v * 10)) < 1e-9) || (t.decimalDigits === 2 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-9)) && v >= 0 && v <= 100), `${t.id} ${g} value`);
    const s = adjustedSum(t, row);
    if (trove) assert.ok(s <= 104, `${t.id} ${g} printed cells do not exceed a rounded full table (got ${s})`);
    else assert.ok(Math.abs(s - 100) <= 4, `${t.id} ${g} sums to ~100 (got ${s})`);
  }
}
console.log(`newspapers group tables: ${f.tables.length} tables ok (${f.tables.filter((t) => t.troveId).length} Trove)`);

function checkLeaderRows(t, dimension, strictCompleteSums) {
  for (const [option, groups] of Object.entries(t[dimension] || {})) {
    if (option === "n") {
      for (const value of Object.values(groups)) assert.ok(value === null || (Number.isInteger(value) && value >= 0), `${t.id} ${dimension} subgroup n`);
      continue;
    }
    for (const [group, row] of Object.entries(groups)) {
      assert.ok(Array.isArray(row) && row.length === t.cols.length, `${t.id} ${dimension}.${option}.${group} has one cell per response column`);
      for (const value of row) assert.ok(value === null || (Number.isFinite(value) && value >= 0 && value <= 100), `${t.id} ${dimension}.${option}.${group} value or null`);
      if (strictCompleteSums && t.cols.length > 1 && row.every((value) => value !== null)) {
        const sum = row.reduce((a, x) => a + x, 0);
        assert.ok(Math.abs(sum - 100) <= 3, `${t.id} ${dimension}.${option}.${group} sums to ~100 (got ${sum})`);
      }
    }
  }
}

/* Leader-popularity/choice tables: hosted evidence, declared response columns and nullable unprinted cells. */
for (const t of f.leaderTables || []) {
  assert.ok(t.id && t.published && t.page && t.pdf && existsInData(t.pdf), `${t.id} cites a hosted page`);
  assert.ok(t.question && t.cols && t.leaders, `${t.id} question, response columns and leaders`);
  if (t.troveId) {
    for (const k of ["paper", "troveId", "html", "fieldwork", "measure", "base", "url"]) assert.ok(t[k], `${t.id} cites ${k}`);
    assert.equal(t.url, `https://trove.nla.gov.au/newspaper/article/${t.troveId}`, `${t.id} original Trove source URL`);
    assert.ok(existsInData(t.html), `${t.id} cached OCR exists`);
    assert.ok(t.measure && t.base && Array.isArray(t.sourceQuotes) && t.sourceQuotes.length, `${t.id} has measure/base/source anchors`);
    for (const dimension of Object.keys(t).filter((key) => /^by[A-Z]/.test(key))) checkLeaderRows(t, dimension, true);
  } else {
    /* Preserve the original ASRB/Newspapers.com validation contract verbatim. */
    for (const [k, v] of Object.entries(t.bySex)) if (k !== "n") for (const [g, row] of Object.entries(v)) {
      const s = row.reduce((a, x) => a + x, 0); assert.ok(Math.abs(s - 100) <= 3, `${t.id} ${k} ${g} sums to ~100 (got ${s})`);
    }
  }
}
console.log(`leader tables ${(f.leaderTables || []).length} ok (${(f.leaderTables || []).filter((t) => t.troveId).length} Trove)`);

/* Vote recall is not a primary-vote facet: no national total, dims or party vector is permitted. */
for (const [index, t] of (f.switchTables || []).entries()) {
  assert.ok(t.id && t.troveId && t.published && t.paper && t.page, `${t.id}: complete source identity`);
  assert.equal(t.url, `https://trove.nla.gov.au/newspaper/article/${t.troveId}`, `${t.id}: original Trove source URL`);
  assert.equal(t.measure, "vote-switch-recalled-1940-to-current-choice", `${t.id}: switch measure, not a primary vote`);
  assert.ok(t.question && t.base && Array.isArray(t.sourceQuotes) && t.sourceQuotes.length, `${t.id}: question/base and quote anchors`);
  for (const key of ["overall", "dims", "parties", "groups"]) assert.ok(!(key in t), `${t.id}: no ${key}/primary vector`);
  for (const file of ["html", "pdf"]) assert.ok(t[file] && existsInData(t[file]), `${t.id}: saved ${file} present`);
  assert.ok(t.recallRows.length > 0, `${t.id}: recalled-vote base rows`);
  for (const row of t.recallRows) {
    assert.ok(row.recalledVote && row.cells.length > 0, `${t.id}: recalled-vote base label and destination cells`);
    assert.ok(row.cells.some((cell) => cell.kind === "retention"), `${t.id}: retention stays explicit`);
    for (const cell of row.cells) {
      assert.ok(cell.currentChoice && cell.kind, `${t.id} ${row.recalledVote}: named current choice and switch/retention kind`);
      assert.ok(cell.share === null || (Number.isInteger(cell.share) && cell.share >= 0 && cell.share <= 100), `${t.id} ${row.recalledVote} ${cell.currentChoice}: printed share or null`);
    }
  }
}
console.log(`switch tables ${(f.switchTables || []).length} ok, no totals/dims/primary vectors`);

/* Conditional/counterfactual/multi-period evidence stays raw and inert, with the same source-file contract. */
for (const t of f.rawTables || []) {
  for (const key of ["id", "troveId", "pollster", "paper", "published", "page", "fieldwork", "question", "measure", "base", "url"]) assert.ok(t[key], `${t.id}: raw evidence cites ${key}`);
  assert.equal(t.url, `https://trove.nla.gov.au/newspaper/article/${t.troveId}`, `${t.id}: original Trove source URL`);
  for (const file of ["html", "pdf"]) assert.ok(t[file] && existsInData(t[file]), `${t.id}: saved ${file} present`);
  assert.ok(Array.isArray(t.sourceQuotes) && t.sourceQuotes.length, `${t.id}: raw source quote anchors`);
  assert.ok(Array.isArray(t.columns) && t.columns.length > 0, `${t.id}: declared raw columns`);
  for (const forbidden of ["overall", "dims", "parties", "groups", "byVote", "bySex"]) assert.ok(!(forbidden in t), `${t.id}: no ordinary ${forbidden} vector`);
  for (const row of t.rows) {
    assert.equal(row.cells.length, t.columns.length, `${t.id}: ${row.label} cell count`);
    for (const value of row.cells) {
      if (value !== null && typeof value === "object" && !Array.isArray(value)) {
        assert.deepEqual(Object.keys(value), ["printedToken"], `${t.id}: damaged token is a literal recorded token, not an inferred percentage`);
        assert.equal(typeof value.printedToken, "string");
        assert.ok(t.sourceQuotes.some(quote => quote.quote.includes(value.printedToken)), `${t.id}: damaged token appears in its named literal source quotation`);
      } else {
        assert.ok(value === null || (Number.isFinite(value) && value >= 0 && value <= 100), `${t.id}: ${row.label} nullable percentage cell`);
      }
    }
  }
  if (t.sample !== null && t.sample !== undefined) assert.ok(Number.isInteger(t.sample) && t.sample >= 0, `${t.id}: nullable sample count`);
  for (const value of Object.values(t.sampleByPeriod || {})) assert.ok(Number.isInteger(value) && value >= 0, `${t.id}: period sample count`);
}
console.log(`raw inert tables ${(f.rawTables || []).length} ok, no ordinary facet or aggregate vectors`);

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
console.log(`filed pre-2006 group rows ${ghw.length} ok`);
