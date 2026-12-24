#!/usr/bin/env node
/* Build and verify the inert Trove demographic evidence layer.

   Offline capture (never falls through to the live Trove wall):
   TROVE_OFFLINE=1 TROVE_CACHE_DIR=.matilda/trove-harvest/text \
     node .build/imports/build-trove-demographics.mjs --capture --apply

   Verify generated rows and cached-source quotes without writing:
   node .build/imports/build-trove-demographics.mjs --check
*/
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { votingTables } from "../trove-demographics-src/voting.mjs";
import { leadershipTables } from "../trove-demographics-src/leadership.mjs";
import { retrospectiveTables } from "../trove-demographics-src/retrospective.mjs";
import { bulletinAgeTables } from "../trove-demographics-src/bulletin-age.mjs";
import { extensionVotingTables, extensionLeaderTables } from "../trove-demographics-src/extension-2026-12-15.mjs";
import { censusVotingTables } from "../trove-demographics-src/census-2026-12-15.mjs";
import { censusLeaderTables } from "../trove-demographics-src/census-leadership-2026-12-15.mjs";
import { alternativeLeaderTables } from "../trove-demographics-src/alternative-ppm-1994.mjs";
import { supplementVotingTables, supplementLeaderTables, supplementRawTables } from "../trove-demographics-src/supplement-expanded-census.mjs";
import { switchTables } from "../trove-demographics-src/switching-2026-12-15.mjs";
import { omissionVotingTables, omissionLeaderTables, omissionSwitchTables, omissionRawTables } from "../trove-demographics-src/omissions-2026-12-15.mjs";
import { residueRawTables } from "../trove-demographics-src/residue-2026-12-15.mjs";
import { remainingARawTables, remainingALeaderTables } from "../trove-demographics-src/remaining-a.mjs";
import { remainingBRawTables } from "../trove-demographics-src/remaining-b.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const STORE = path.join(ROOT, "data", "newspapers-group-tables.json");
export const UNRESOLVED = path.join(ROOT, ".build", "trove-demographics-src", "unresolved.json");
const CACHE = process.env.TROVE_CACHE_DIR ? path.resolve(ROOT, process.env.TROVE_CACHE_DIR) : path.join(ROOT, ".matilda", "trove-harvest", "text");
const args = new Set(process.argv.slice(2));
const cacheDirArg = args.values().find((arg) => arg.startsWith("--cache="));
const cacheDir = cacheDirArg ? path.resolve(ROOT, cacheDirArg.slice(8)) : CACHE;

const ENTITIES = {
  quot: '"', apos: "'", amp: "&", lt: "<", gt: ">", mdash: "—", ndash: "–",
  pound: "£", laquo: "«", raquo: "»", bdquo: "„", ccedil: "ç", eacute: "é", nbsp: " ",
};
export function visibleText(html) {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#0?39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z]+);/gi, (whole, name) => ENTITIES[name] ?? whole)
    .replace(/\s+/g, " ")
    .trim();
}
const UNITS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twentynine: 29 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const smallWordNumber = (word) => {
  if (word in UNITS) return UNITS[word];
  if (word in TENS) return TENS[word];
  const [tens, unit] = word.split("-");
  return unit && tens in TENS && unit in UNITS && UNITS[unit] < 10 ? TENS[tens] + UNITS[unit] : 0;
};
function numericTokens(text) {
  const expanded = text.toLowerCase()
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine) hundred(?:\s+and\s+([a-z]+(?:-[a-z]+)?))?\b/g, (_, unit, tail = "") => ` ${UNITS[unit] * 100 + (tail ? smallWordNumber(tail) : 0)} `)
    .replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\s+(one|two|three|four|five|six|seven|eight|nine)\b/g, (_, tens, unit) => ` ${TENS[tens] + UNITS[unit]} `)
    .replace(new RegExp(String.raw`\b(${Object.keys(UNITS).join("|")})\s+thousand(?:\s+(?:and\s+)?([a-z]+(?:-[a-z]+)?))?\b`, "g"), (_, unit, tail = "") => ` ${UNITS[unit] * 1000 + (tail ? smallWordNumber(tail) : 0)} `);
  const digits = (expanded.match(/\d+(?:[.,]\d+)*/g) || []).map((token) => {
    if (/^\d{1,3}(?:[.,]\d{3})+$/.test(token)) return Number(token.replace(/[.,]/g, ""));
    if (/^\d+,\d{1,2}$/.test(token)) return Number(token.replace(",", "."));
    return Number(token.replace(/,(?=\d{3}\b)/g, ""));
  });
  const words = (text.toLowerCase().match(/[a-z]+(?:-[a-z]+)?/g) || []).flatMap((word) => {
    if (word in UNITS) return [UNITS[word]];
    if (word in TENS) return [TENS[word]];
    const [tens, unit] = word.split("-");
    return unit && tens in TENS && unit in UNITS && UNITS[unit] < 10 ? [TENS[tens] + UNITS[unit]] : [];
  });
  return [...digits, ...words];
}
function numericLeaves(value, prefix, out = []) {
  if (typeof value === "number") {
    assert.ok(Number.isFinite(value) && value >= 0 && value <= 100 || prefix.startsWith("sample") || prefix.startsWith("groupN"), `${prefix}: finite percentage or count`);
    out.push({ path: prefix, value });
  } else if (Array.isArray(value)) {
    value.forEach((cell, index) => numericLeaves(cell, `${prefix}.${index}`, out));
  } else if (value && typeof value === "object") {
    for (const [key, cell] of Object.entries(value)) numericLeaves(cell, prefix ? `${prefix}.${key}` : key, out);
  }
  return out;
}
function coversPath(cover, cellPath) {
  return cellPath === cover || cellPath.startsWith(`${cover}.`);
}
const BY_DIMENSION = /^by[A-Z]/;
function evidenceScopes(record) {
  const scopes = ["overall", "groups", "groupN", "sample", "sampleByPeriod", "rows", "recallRows", ...Object.keys(record).filter((key) => BY_DIMENSION.test(key))];
  return numericLeaves(Object.fromEntries(scopes.filter((key) => record[key] !== undefined).map((key) => [key, record[key]])), "");
}
function sourceText(id) {
  const captured = path.join(ROOT, ".build", "poll-articles", "Trove articles", `trove-demographics-${id}.html`);
  const remainingB = path.join(ROOT, ".build", "poll-articles", "Trove articles", `trove-remaining-b-${id}.html`);
  const cached = path.join(cacheDir, `${id}.txt`);
  const file = fs.existsSync(remainingB) ? remainingB : fs.existsSync(captured) ? captured : cached;
  assert.ok(fs.existsSync(file), `${id}: cached source exists at ${cached}`);
  return visibleText(fs.readFileSync(file, "utf8"));
}
function assertValidOptions(record) {
  if (!/(?:choice|preferred-prime-minister)/.test(record.measure)) return;
  const allowed = new Set(record.responseOptions || record.leaders);
  for (const dimension of Object.keys(record).filter((key) => BY_DIMENSION.test(key))) {
    for (const option of Object.keys(record[dimension] || {})) {
      if (option !== "n") assert.ok(allowed.has(option), `${record.id}: ${dimension}.${option} is declared in leaders/responseOptions`);
    }
  }
}
export function verifyRecord(record) {
  assert.ok(record.id && record.troveId && /^\d+$/.test(record.troveId), `${record.id}: numeric Trove id`);
  assert.ok(record.question && record.measure && record.base, `${record.id}: explicit question, measure and base`);
  const switching = record.measure.startsWith("vote-switch-");
  if (switching) assert.ok(!["overall", "dims", "parties", "groups"].some((key) => key in record), `${record.id}: switching must not have a total, dims or primary-vote vector`);
  else assert.ok(Array.isArray(record.leaders) ? record.leaders.length > 0 : true, `${record.id}: leader structure when applicable`);
  assert.ok(Array.isArray(record.sourceQuotes) && record.sourceQuotes.length > 0, `${record.id}: quote anchors`);
  if (switching) {
    assert.ok(record.sourceQuotes.some((quote) => quote.semanticAnchors?.base), `${record.id}: recalled-vote base quote anchor required`);
    assert.ok(record.sourceQuotes.some((quote) => quote.semanticAnchors?.question), `${record.id}: switching-question quote anchor required`);
  }
  assertValidOptions(record);
  const leaves = evidenceScopes(record);
  assert.ok(leaves.length > 0, `${record.id}: at least one numeric demographic cell`);
  const covered = new Set();
  for (const quote of record.sourceQuotes) {
    assert.ok(quote.troveId && /^\d+$/.test(quote.troveId), `${record.id}: quote source id`);
    assert.ok(typeof quote.quote === "string" && quote.quote.length > 0, `${record.id}: verbatim quote must be nonempty`);
    assert.ok(quote.semanticAnchors || (Array.isArray(quote.covers) && quote.covers.length > 0), `${record.id}: quote has cell or semantic coverage`);
    const text = sourceText(quote.troveId);
    assert.ok(text.includes(quote.quote), `${record.id}: verbatim quote missing from ${quote.troveId}: ${quote.quote}`);
    if (quote.semanticAnchors) {
      for (const [path, anchor] of Object.entries(quote.semanticAnchors)) {
        assert.ok(["base", "question"].includes(path), `${record.id}: unsupported semantic anchor ${path}`);
        assert.ok(record[path].includes(anchor.record), `${record.id}: ${path} anchor is absent from the stored ${path}`);
        assert.ok(quote.quote.includes(anchor.quote), `${record.id}: ${path} quote anchor is not verbatim in ${quote.troveId}`);
      }
      continue;
    }
    const tokens = numericTokens(quote.quote);
    for (const cover of quote.covers) {
      const matches = leaves.filter((leaf) => coversPath(cover, leaf.path));
      assert.ok(matches.length > 0, `${record.id}: quote covers a present numeric cell (${cover})`);
      for (const leaf of matches) {
        covered.add(leaf.path); // A leaf may have a corroborating second quote.
        const spacingBinding = (record.decimalSpacingCells || []).find(binding => binding.path === leaf.path && binding.value === leaf.value);
        const spacingAllowed = spacingBinding
          && spacingBinding.token?.replace(/\s+/g, "") === String(leaf.value)
          && quote.quote.includes(spacingBinding.token);
        assert.ok(tokens.includes(leaf.value) || spacingAllowed, `${record.id}: ${leaf.path}=${leaf.value} is not printed in its ${quote.troveId} quote`);
      }
    }
  }
  const missing = leaves.filter((leaf) => !covered.has(leaf.path));
  assert.deepEqual(missing, [], `${record.id}: every numeric demographic value has a quote`);
  for (const leaf of leaves) {
    const claims = record.sourceQuotes.filter((quote) => (quote.covers || []).some((cover) => coversPath(cover, leaf.path)));
    assert.ok(claims.every((quote) => quote.troveId === record.troveId || (record.corroboratingTroveIds || []).includes(quote.troveId)), `${record.id}: ${leaf.path} evidence is from declared source/corroboration`);
  }
  return leaves.length;
}
export function verifyEvidence() {
  const tables = [...votingTables, ...extensionVotingTables, ...censusVotingTables, ...omissionVotingTables, ...supplementVotingTables];
  const leaderTables = [...leadershipTables, ...bulletinAgeTables, ...retrospectiveTables, ...extensionLeaderTables, ...censusLeaderTables, ...alternativeLeaderTables, ...omissionLeaderTables, ...supplementLeaderTables, ...remainingALeaderTables];
  const transitions = [...switchTables, ...omissionSwitchTables];
  const rawTables = [...omissionRawTables, ...supplementRawTables, ...residueRawTables, ...remainingARawTables, ...remainingBRawTables];
  const all = [...tables, ...leaderTables, ...transitions, ...rawTables];
  const ids = new Set();
  let numericCells = 0;
  for (const record of all) {
    assert.ok(!ids.has(record.id), `${record.id}: duplicate generated id`);
    ids.add(record.id);
    numericCells += verifyRecord(record);
  }
  const unresolvedIds = new Set(JSON.parse(fs.readFileSync(UNRESOLVED, "utf8")).map((item) => item.troveId));
  for (const required of ["122526447", "133931123", "107899001", "110881704", "116451408", "127231079", "127203077"]) {
    assert.ok(unresolvedIds.has(required), `${required}: explicit rejection/ambiguity recorded`);
  }
  return { tables, leaderTables, switchTables: transitions, rawTables, numericCells, unresolved: unresolvedIds.size };
}
const withSourceUrl = (record) => ({ ...record, url: `https://trove.nla.gov.au/newspaper/article/${record.troveId}` });
export function expectedStore() {
  const current = JSON.parse(fs.readFileSync(STORE, "utf8"));
  const { tables, leaderTables, switchTables, rawTables } = verifyEvidence();
  const generatedIds = new Set([...tables, ...leaderTables, ...switchTables, ...rawTables].map((record) => record.id));
  const troveAbout = " Trove additions (15 Dec 2026) are an inert raw-evidence layer generated by .build/imports/build-trove-demographics.mjs from cached Trove OCR and text-rendition HTML/PDF captures under data/historical-polls/reports. Every numeric demographic cell has a verbatim sourceQuotes anchor and cell-coverage map; null means no printed cell. Senate-only, ACL, 2PP and partial-party tables are explicitly labelled and are not rebased, allocated or arithmetically completed. vote-switch-recalled-1940-to-current-choice lives only in switchTables, with recalled-party bases and no total, dims or primary-party vector. Conditional, counterfactual and multi-period matrices with no ordinary facet home live only in rawTables and never feed group-history or national models. Unresolved and rejected candidates are documented in .build/trove-demographics-src/unresolved.json.";
  const aboutBase = current._about.split(" Trove additions")[0];
  return {
    ...current,
    _about: `${aboutBase}${troveAbout}`,
    tables: [...current.tables.filter((record) => !generatedIds.has(record.id)), ...tables.map(withSourceUrl)],
    leaderTables: [...(current.leaderTables || []).filter((record) => !generatedIds.has(record.id)), ...leaderTables.map(withSourceUrl)],
    switchTables: [...(current.switchTables || []).filter((record) => !generatedIds.has(record.id)), ...switchTables.map(withSourceUrl)],
    rawTables: [...(current.rawTables || []).filter((record) => !generatedIds.has(record.id)), ...rawTables.map(withSourceUrl)],
  };
}
async function capture(records) {
  assert.equal(process.env.TROVE_OFFLINE, "1", "--capture requires TROVE_OFFLINE=1; live fetching is forbidden");
  assert.ok(process.env.TROVE_CACHE_DIR, "--capture requires TROVE_CACHE_DIR");
  const { fetchTroveSource } = await import("../fetch-trove-source.mjs");
  const ids = new Set();
  for (const record of records) {
    ids.add(record.troveId);
    for (const id of record.corroboratingTroveIds || []) ids.add(id);
    for (const id of record.reviewedTroveIds || []) ids.add(id);
    for (const quote of record.sourceQuotes) ids.add(quote.troveId);
  }
  for (const id of [...ids].sort()) {
    const outputBase = path.join(ROOT, ".build", "poll-articles", "Trove articles", `trove-demographics-${id}`);
    const result = await fetchTroveSource(id, outputBase);
    console.log(`captured ${id}: ${path.relative(ROOT, result.html)}, ${path.relative(ROOT, result.pdf)} (${result.pdfKind || "existing"})`);
  }
  return ids.size;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const evidence = verifyEvidence();
  const records = [...evidence.tables, ...evidence.leaderTables, ...evidence.switchTables, ...evidence.rawTables];
  if (args.has("--capture")) console.log(`capture sources: ${await capture(records)}`);
  const next = expectedStore();
  if (args.has("--apply")) {
    // Re-check after capture so the immutable captured renditions are used if present.
    verifyEvidence();
    fs.writeFileSync(STORE, `${JSON.stringify(next, null, 1)}\n`);
    console.log("applied generated Trove records to data/newspapers-group-tables.json");
  } else if (args.has("--check")) {
    assert.deepEqual(JSON.parse(fs.readFileSync(STORE, "utf8")), next, "stored Trove records match generator");
    console.log("stored rows match offline generator");
  }
  console.log(JSON.stringify({ acceptedTables: evidence.tables.length, acceptedLeaderTables: evidence.leaderTables.length, acceptedSwitchTables: evidence.switchTables.length, acceptedRawTables: evidence.rawTables.length, verifiedNumericCells: evidence.numericCells, unresolvedEntries: evidence.unresolved }, null, 2));
}
