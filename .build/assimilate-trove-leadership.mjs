#!/usr/bin/env node
/* Assimilate source-verified, national all-voter Trove leadership readings
   into the 1940–96 cycleApproval series. Raw archives remain the provenance
   home; partial ratings, other measures and subgroup bases never assimilate. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { writeJsonAtomic } from "./atomic-write.mjs";
import { buildLeadership, parseCsv, cycleExclusionKey } from "./build-trove-leadership.mjs";

const OUT = "data/polls.json";
const TERMS = ["1940", "1951", "1987", "1990", "1993", "1996"];
const ELECTIONS = ["1940-09-21", "1943-08-21", "1951-04-28", "1954-05-29", "1984-12-01", "1987-07-11", "1990-03-24", "1993-03-13", "1996-03-02", "1998-10-03"];
const KEYS = ["pmNet", "oppNet", "pmPpm", "oppPpm"];
const termOf = (date) => {
  for (let i = 0; i < ELECTIONS.length - 1; i++) if (date >= ELECTIONS[i] && date < ELECTIONS[i + 1]) return ELECTIONS[i].slice(0, 4);
  return null;
};
const numeric = (value) => value === "" || value == null ? null : Number(value);
const RAW_ONLY_COLLISIONS = new Set(["1987|1989-08-06|Morgan Gallup", "1990|1992-07-15|AGB McNair"]);
const COLLIDING_ARTICLES = new Set(["122276562", "126935593"]);
const CYCLE_POLLSTER = {
  "AGB Australia (Bulletin)": "AGB McNair", "AGB McNair (Bulletin)": "AGB McNair", "AGB McNair": "AGB McNair",
  "AGB-Bulletin": "AGB McNair", "Morgan (Time magazine)": "Morgan Gallup",
};
const ownerOf = (rawName) => {
  const name = rawName || "unknown";
  return /unknown|not named/i.test(name) ? null : CYCLE_POLLSTER[name] || name;
};

function csvRows(file) {
  const rows = parseCsv(readFileSync(file, "utf8"));
  assert(rows.length > 1, `${file}: empty`);
  const header = rows.shift();
  return rows.map(cells => {
    assert.equal(cells.length, header.length, `${file}: schema`);
    return Object.fromEntries(header.map((key, i) => [key, cells[i]]));
  });
}

export function plannedTroveApproval(input, includePublications = false) {
  const { failures, cycleExcludedKeys } = buildLeadership({ write: false });
  assert.deepEqual(failures, [], "raw Trove leadership stores are not current");
  const excluded = new Set(cycleExcludedKeys);
  const candidates = new Map(), publications = new Map();
  const skipped = { preCycle: 0, measureOrBase: 0, incomplete: 0, rawOnlyCollision: 0, unknownHouse: 0, ineligiblePpm: 0, identicalPpm: 0, cycleExcluded: 0 };
  for (const row of csvRows("data/trove-leader-approval.csv")) {
    if (excluded.has(cycleExclusionKey("approval", row))) { skipped.cycleExcluded++; continue; }
    if (row.measure !== "job-rating" || row.base !== "all" || !["pm", "opposition"].includes(row.role)) { skipped.measureOrBase++; continue; }
    if (row.approve === "" || row.disapprove === "") { skipped.incomplete++; continue; }
    const term = termOf(row.date);
    if (!TERMS.includes(term)) { skipped.preCycle++; continue; }
    const firm = ownerOf(row.pollster);
    if (!firm) { skipped.unknownHouse++; continue; }
    const key = `${term}|${row.date}|${firm}`;
    if (RAW_ONLY_COLLISIONS.has(key) && COLLIDING_ARTICLES.has(row.article_id)) { skipped.rawOnlyCollision++; continue; }
    const wave = candidates.get(key) || { date: row.date, firm, pmNet: null, oppNet: null, pmPpm: null, oppPpm: null };
    const field = row.role === "pm" ? "pmNet" : "oppNet";
    const net = Number(row.approve) - Number(row.disapprove);
    assert(Number.isFinite(net), `${key}: invalid net rating`);
    assert.equal(wave[field], null, `${key}: duplicate ${field}`);
    wave[field] = net;
    if (includePublications && row.article_id) {
      const publicationKey = `${row.date}|${firm}`;
      publications.set(publicationKey, [...(publications.get(publicationKey) || []), { role: row.role, articleId: row.article_id, url: row.url }]);
    }
    candidates.set(key, wave);
  }
  for (const row of csvRows("data/trove-preferred-pm.csv")) {
    if (row.share_pm === "" || row.share_opposition === "") continue;
    if (excluded.has(cycleExclusionKey("ppm", row)) || row.cycleEligible === false || row.measure === "alternative-pm-matchup" || row.note?.includes("measure=alternative-pm-matchup")) { skipped.ineligiblePpm++; continue; }
    const term = termOf(row.date);
    if (!TERMS.includes(term)) continue;
    const firm = ownerOf(row.pollster);
    if (!firm) { skipped.unknownHouse++; continue; }
    const key = `${term}|${row.date}|${firm}`;
    if (RAW_ONLY_COLLISIONS.has(key) && COLLIDING_ARTICLES.has(row.article_id)) { skipped.rawOnlyCollision++; continue; }
    const wave = candidates.get(key) || { date: row.date, firm, pmNet: null, oppNet: null, pmPpm: null, oppPpm: null };
    const pm = numeric(row.share_pm), opp = numeric(row.share_opposition);
    assert(Number.isFinite(pm) && Number.isFinite(opp), `${key}: invalid PPM shares`);
    if (wave.pmPpm != null && wave.oppPpm != null && wave.pmPpm === pm && wave.oppPpm === opp) {
      skipped.identicalPpm++;
      continue;
    }
    if (wave.pmPpm !== pm || wave.oppPpm !== opp) {
      assert.equal(wave.pmPpm, null, `${key}: duplicate pmPpm`);
    }
    assert.equal(wave.oppPpm, null, `${key}: duplicate oppPpm`);
    wave.pmPpm = pm;
    wave.oppPpm = opp;
    if (includePublications && row.article_id) {
      const publicationKey = `${row.date}|${firm}`;
      publications.set(publicationKey, [...(publications.get(publicationKey) || []), { role: "ppm", articleId: row.article_id, url: row.url }]);
    }
    candidates.set(key, wave);
  }
  return { candidates, skipped, ...(includePublications ? { publications } : {}) };
}

export function assimilateTroveApproval(input, planned = plannedTroveApproval()) {
  const output = { ...input, cycleApproval: Object.fromEntries(Object.entries(input.cycleApproval).map(([year, rows]) => [year, [...rows]])) };
  const review = { skipped: planned.skipped, added: [], identical: [] };
  for (const [key, wave] of [...planned.candidates].sort(([a], [b]) => a.localeCompare(b))) {
    const [term] = key.split("|");
    const rows = output.cycleApproval[term] || (output.cycleApproval[term] = []);
    const duplicates = rows.filter(row => row.date === wave.date && row.firm === wave.firm);
    if (duplicates.length) {
      assert.equal(duplicates.length, 1, `${key}: duplicate cycleApproval key`);
      for (const field of KEYS) if (wave[field] != null && duplicates[0][field] != null)
        assert.equal(wave[field], duplicates[0][field], `${key}: ${field} conflicts with existing cycleApproval`);
      if (KEYS.some(field => wave[field] != null && duplicates[0][field] == null)) {
        Object.assign(duplicates[0], Object.fromEntries(KEYS.filter(field => wave[field] != null).map(field => [field, wave[field]])));
        review.added.push({ ...wave, mergedIntoExisting: true });
      } else review.identical.push(wave);
    } else {
      rows.push(wave);
      review.added.push(wave);
    }
    rows.sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));
  }
  return { output, review };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const apply = process.argv.includes("--apply");
  const input = JSON.parse(readFileSync(OUT, "utf8"));
  const { output, review } = assimilateTroveApproval(input);
  console.log(JSON.stringify({ apply, addedOrMerged: review.added.length, identical: review.identical.length, skipped: review.skipped,
    byTerm: Object.fromEntries(TERMS.map(term => [term, review.added.filter(row => termOf(row.date) === term).length])) }, null, 2));
  if (apply) writeJsonAtomic(OUT, output);
}
