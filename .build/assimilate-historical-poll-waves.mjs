import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { replayHistoricalEvidence, publicSources } from "./replay-historical-poll-evidence.mjs";
import { cycleBoundaries } from "./historical-wave.mjs";
import { writeAtomic } from "./atomic-write.mjs";

export const MANIFEST_PATH = "data/historical-poll-waves.json";
export const CYCLES = [1972, 1974, 1975, 1977, 1980, 1983, 1984, 1987, 1990, 1993, 1996, 1998, 2001, 2004];
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const rowKey = (p) => `${p.date}|${p.firm}`;
export const RE_IDENTIFIED_WAVES = new Map([
  ["historical:1972:1971-08-08:ANOP", "historical:1972:1971-03-07:ANOP"],
]);

function withoutOurRows(D) {
  return { ...D, cyclePolls: Object.fromEntries(Object.entries(D.cyclePolls).map(([year, rows]) => [year, CYCLES.includes(Number(year)) ? rows.filter(r => !r.sourceId?.startsWith("historical:")) : rows])) };
}

export function generateHistoricalManifest(D, { writeNativeProofs = false } = {}) {
  const result = replayHistoricalEvidence(withoutOurRows(D), { writeNativeProofs });
  const waves = [...result.assembly.waves].sort((a, b) => a.poll.date.localeCompare(b.poll.date) || a.poll.firm.localeCompare(b.poll.firm));
  const keys = new Set();
  for (const wave of waves) {
    const key = `${Number(wave.poll.sourceId.split(":")[1])}|${rowKey(wave.poll)}`;
    assert(!keys.has(key), `${key}: duplicate accepted row`);
    keys.add(key);
    assert(CYCLES.includes(Number(wave.poll.sourceId.split(":")[1])), `${key}: out-of-scope cycle`);
  }
  return {
    schema: 1,
    scope: "Non-final national House voting-intention polls, 1970–2004, in their existing past-cycle collections",
    canonicalYears: CYCLES,
    sourceAudit: { file: ".build/historical-poll-src/native-cell-quote-audit.json", sha256: sha256(fs.readFileSync(".build/historical-poll-src/native-cell-quote-audit.json")) },
    sources: publicSources(result.capture, [...waves, ...result.assembly.enrichments]),
    waves,
    enrichments: result.assembly.enrichments,
    excluded: result.exclusions,
  };
}

export function insertHistoricalManifest(D, manifest) {
  assert.equal(manifest.schema, 1);
  const bounds = cycleBoundaries(D);
  const changed = [], retained = [], addedByCycle = {}, identical = [], basisCorrections = [], reidentified = [];
  for (const year of CYCLES) {
    const rows = D.cyclePolls[year];
    assert(Array.isArray(rows), `${year}: missing cycle`);
    const wanted = new Map();
    for (const wave of manifest.waves.filter(w => Number(w.poll.sourceId.split(":")[1]) === year)) {
      const p = wave.poll;
      assert.equal(`${p.date}:${p.firm}`, p.sourceId.split(":").slice(2).join(":"), `${year}: key/source mismatch`);
      assert(!wanted.has(rowKey(p)), `${year}: duplicate proposed row ${rowKey(p)}`);
      wanted.set(rowKey(p), p);
    }
    const insertion = [], corrections = new Map();
    for (const p of wanted.values()) {
      const sourceId = p.sourceId;
      const duplicate = rows.filter(r => (r.date === p.date && r.firm === p.firm) || RE_IDENTIFIED_WAVES.get(r.sourceId) === sourceId);
      if (duplicate.length) {
        assert.equal(duplicate.length, 1, `${year} ${rowKey(p)}: existing house/date duplicates need adjudication`);
        const prior = duplicate[0];
        if (prior.sourceId !== sourceId) {
          assert.equal(RE_IDENTIFIED_WAVES.get(prior.sourceId), sourceId, `${year} ${rowKey(p)}: preserve the different existing legacy row`);
          const withoutIdentity = (row) => Object.fromEntries(Object.entries(row).filter(([key]) => !["date", "dateStart", "sourceId", "sourceNote"].includes(key)));
          assert.deepStrictEqual(withoutIdentity(prior), withoutIdentity(p), `${year} ${rowKey(p)}: identity correction cannot change any vote, sample or raw figure`);
          corrections.set(rowKey(prior), p);
          reidentified.push({ from: prior.sourceId, to: sourceId });
          identical.push(sourceId);
          continue;
        }
        assert(duplicate[0].sourceId === sourceId, `${year} ${rowKey(p)}: preserve the different existing legacy row`);
        const basisOnly = (prior.undBasis === "raw" || prior.undBasis == null) && ["decided", "partial"].includes(p.undBasis) && p.und === prior.und;
        const incompleteSumOnly = prior.undBasis == null && p.undBasis == null && p.primaryOnly && p.oth == null && prior.sum == null && Number.isFinite(p.sum) && p.sum < 98;
        if (basisOnly || incompleteSumOnly) {
          const unchanged = (row) => Object.fromEntries(Object.entries(row).filter(([key]) => !["undBasis", "sum", "sourceNote"].includes(key)));
          assert.deepStrictEqual(unchanged(prior), unchanged(p), `${year} ${rowKey(p)}: only basis or explicit partial-sum metadata may change an existing wave`);
          corrections.set(rowKey(p), p);
          basisCorrections.push(sourceId);
        } else {
          assert.deepStrictEqual(prior, p, `${year} ${rowKey(p)}: a different already-restored wave requires explicit review`);
          identical.push(sourceId);
        }
        continue;
      }
      for (const [key, value] of ["alp", "lnp", "dem", "dlp", "onp", "grn", "oth", "tpp_alp", "tpp_lnp"].map(k => [k, p[k]])) {
        if (value != null) assert(Number.isFinite(value) && value >= 0 && value <= 100, `${sourceId}: invalid ${key}`);
      }
      for (const key of ["alp", "lnp", "dem", "dlp", "onp", "grn", "oth", "ap", "und"]) if (p.raw?.[key] != null)
        assert(Number.isFinite(p.raw[key]) && p.raw[key] >= 0 && p.raw[key] <= 100, `${sourceId}: invalid raw.${key}`);
      assert(p.date > bounds[year].start, `${sourceId}: must be after the cycle's opening election`);
      assert(p.date < bounds[year].end, `${sourceId}: cannot overwrite or overtake the final result`);
      assert(p.sample == null || (Number.isInteger(p.sample) && p.sample > 0), `${sourceId}: malformed sample`);
      assert(p.raw?.und == null || p.und === p.raw.und, `${sourceId}: printed undecided must survive independently`);
      insertion.push(p);
    }
    assert.deepStrictEqual(D.cyclePolls[year], rows, `${year}: row set changed during duplicate adjudication`);
    D.cyclePolls[year] = [...rows.map(r => corrections.get(rowKey(r)) ?? r), ...insertion].sort((a, b) => a.date.localeCompare(b.date) || (a.firm === "Election") - (b.firm === "Election"));
    if (insertion.length) {
      changed.push(...insertion.map(p => p.sourceId));
      addedByCycle[year] = insertion.length;
    }
    retained.push(...wanted.keys().filter(k => !insertion.some(p => rowKey(p) === k)).map(k => `${year}:${k}`));
  }
  const selections = manifest.waves.map(w => w.poll.sourceId).sort();
  const accepted = [...changed, ...identical, ...basisCorrections].sort();
  assert.deepStrictEqual(accepted, selections, "approval/insertion manifest mismatch");
  for (const year of CYCLES) assert(D.cyclePolls[year].filter(p => p.firm === "Election").length >= 1, `${year}: closing sentinel lost`);
  return { changed, identical, basisCorrections, addedByCycle, reidentified };
}

export function readManifest(file = MANIFEST_PATH) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const apply = process.argv.includes("--apply");
  const writeManifestOnly = process.argv.includes("--write-manifest");
  assert(!(apply && writeManifestOnly), "--write-manifest is a check-only alternative to --apply");
  const ref = process.argv.find((arg) => arg.startsWith("--baseline-ref="))?.split("=")[1];
  if (ref && !/^[\w/.:-]+$/.test(ref)) throw new Error(`invalid baseline ref ${ref}`);
  const D = ref ? JSON.parse(execFileSync("git", ["show", `${ref}:data/polls.json`], { encoding: "utf8", maxBuffer: 100 * 1024 * 1024 })) : JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
  const before = new Map([MANIFEST_PATH, "data/polls.json"].map(file => [file, fs.existsSync(file) ? fs.readFileSync(file) : null]));
  const manifest = generateHistoricalManifest(D, { writeNativeProofs: apply });
  const report = insertHistoricalManifest(D, manifest);
  console.log(JSON.stringify({ apply, writeManifestOnly, baseline: ref || "working tree", newRows: report.changed.length, identical: report.identical.length, basisCorrections: report.basisCorrections?.length || 0, reidentified: report.reidentified, enrichments: manifest.enrichments.length, byCycle: report.addedByCycle, excluded: manifest.excluded.length, retainedSourceProofs: manifest.sources.length }, null, 2));
  if (apply || writeManifestOnly) writeAtomic(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n");
  if (apply) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  for (const [file, expected] of before) {
    if (file === MANIFEST_PATH && (apply || writeManifestOnly)) continue;
    const actual = fs.existsSync(file) ? fs.readFileSync(file) : null;
    if (apply && file === "data/polls.json") {
      assert(actual?.equals(Buffer.from(JSON.stringify(D, null, 2) + "\n")), "applied result differs from the planned result");
      continue;
    }
    if (expected == null) assert.equal(actual, null, `dry run unexpectedly created ${file}`);
    else assert(actual?.equals(expected), `dry run changed ${file}`);
  }
}
