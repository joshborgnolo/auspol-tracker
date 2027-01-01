import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";
import { replayHistoricalEvidence, publicSources } from "./replay-historical-poll-evidence.mjs";
import { cycleBoundaries } from "./historical-wave.mjs";
import { writeAtomic } from "../atomic-write.mjs";
import { NEWSBANK_REVIEWED_UPGRADES, NEWSBANK_CORROBORATIVE_UPGRADES } from "./newsbank-1986-1994-upgrades.mjs";
import { newsBankExclusions } from "./newsbank-1995-1999-holdings.mjs";

export const MANIFEST_PATH = "data/historical-poll-waves.json";
export const CYCLES = [1972, 1974, 1975, 1977, 1980, 1983, 1984, 1987, 1990, 1993, 1996, 1998, 2001, 2004];
const SOURCE_UPGRADES = new Map([["historical:1987:1987-03-22:Spectrum", {
  before: {
    date: "1987-03-22", firm: "Spectrum", dateStart: "1987-03-21", alp: 43, lnp: 49, grn: null, onp: null, dem: null, dlp: null, oth: null,
    sample: 2000, primaryOnly: true, url: "https://trove.nla.gov.au/newspaper/article/136297561",
    sourceId: "historical:1987:1987-03-22:Spectrum", sum: 92,
    sourceNote: "Coalition support ignores reality, The Canberra Times, 1987-03-29; the displayed national voting intention and the figures quoted by that report. Only 92% of the vote is assigned to printed party shares; the unprinted remainder is not assigned to Other or undecided. Saved evidence and hashes are recorded in data/historical-poll-waves.json.",
  },
  after: {
    date: "1987-03-22", firm: "Spectrum", dateStart: "1987-03-21", published: "1987-03-28", alp: 43, lnp: 49, grn: null, onp: null, dem: 3, dlp: null, oth: 5,
    sample: 2000, tppEra: "1984", tpp_alp: 47.1, tpp_lnp: 52.9,
    url: "https://auspoltracker.com/poll-articles/Spectrum_SMH_1987-03-28_page-2.pdf",
    sourceId: "historical:1987:1987-03-22:Spectrum",
    sourceNote: "COALITION A WINNER, POLL SHOWS, Sydney Morning Herald, 1987-03-28; the displayed national voting intention and the figures quoted by that report. The respondents were not offered named party choices. The article does not state a sampling mode, an undecided share or a published 2PP. Any displayed 2PP is the standard opening-election-flows model, not a published figure. Saved evidence and hashes are recorded in data/historical-poll-waves.json.",
  },
}], ["historical:2001:2001-09-23:Newspoll", {
  remove: ["primaryOnly"],
  before: {
    date: "2001-09-23", firm: "Newspoll", lnp: 50, alp: 35, grn: 3, onp: 3, oth: 9, tpp_lnp: null, tpp_alp: null,
    sourceNote: "Primary shares as stored from the archive series; no printed page for this wave has been found in the Age or Sydney Morning Herald (24–27 Sep 2001, searched on newspapers.com; The Australian is not indexed there), so the two-party split is not filed.",
  },
  after: {
    date: "2001-09-23", firm: "Newspoll", dateStart: "2001-09-21", published: "2001-09-25",
    alp: 35, lnp: 50, grn: 3, onp: 3, dem: 5, dlp: null, oth: 4,
    raw: { alp: 35, lnp: 50, grn: 3, onp: 3, dem: 5, oth: 4 },
    url: "https://auspoltracker.com/data/historical-polls/tables/Newspoll_Federal_Archive.json",
    sourceId: "historical:2001:2001-09-23:Newspoll",
    sourceNote: "Newspoll/The Australian primary-vote archive, dated 2001-09-23; only its printed party cells and published 2PP (where present) are used. The contemporaneous Australian reports of 25 and 26 September 2001 establish the 21–23 September fieldwork window and the primary and leadership figures. Neither article prints a sample size or a published 2PP. Saved evidence and hashes are recorded in data/historical-poll-waves.json.",
  },
}]]);
/* A report that printed only the two main parties, finished from the pollster's own table (review of
   25 December 2026). The evidence for the added figures is in .build/later-gallup-voting-sources.json. */
const COMPLETED = new Map([["historical:1984:1984-11-04:Morgan", {
  figures: { alp: 52, lnp: 38 }, remove: ["primaryOnly", "sum"],
  add: { dem: 8, oth: 2, raw: { alp: 52, lnp: 38, dem: 8, oth: 2 }, tppEra: "1983", tpp_alp: 57.6, tpp_lnp: 42.4,
    sourceNote: "1,109 voters, 3–4 November 1984. The Canberra Times of 15 November printed Labor 52 and the Coalition 38; Democrats 8 and others 2 are from The Bulletin's own table." },
}]]);
const completed = (wave) => {
  const c = COMPLETED.get(wave.poll.sourceId);
  if (!c) return wave;
  for (const [k, v] of Object.entries(c.figures)) assert.equal(wave.poll[k], v, `${wave.poll.sourceId}: the report's ${k}`);
  const poll = { ...wave.poll, ...c.add };
  for (const k of c.remove) delete poll[k];
  return { ...wave, poll };
};
/* The date on these rows was that of a later report quoting the figures. The first report, where one has since
   been read, gives the publication date; where none has, the wave carries none. */
const REDATED_PUBLICATION = new Map([
  // the Sun-Herald of 21 October 1973 released it; the Canberra Times quoted it the next day
  ["historical:1974:1973-10-15:McNair Anderson", { was: "1973-10-22", now: "1973-10-21" }],
  // a July poll, quoted in October
  ["historical:1974:1973-07-15:McNair Anderson", { was: "1973-10-22", now: null }],
  // the Herald's own release came three days before the Canberra Times quoted it
  ["historical:1990:1989-10-09:Saulwick", { was: "1989-10-14", now: "1989-10-11" }],
]);
// details a later-read report states that the wave's first evidence did not
const ADDED_DETAIL = new Map([
  ["historical:1990:1989-10-09:Saulwick", { dateStart: "1989-10-02" }],
  ["historical:1996:1993-09-01:Saulwick", { sample: 1000 }],
  ["historical:1984:1984-10-28:Saulwick", { fieldDays: ["1984-10-20", "1984-10-21", "1984-10-27", "1984-10-28"] }],
  ["historical:1990:1989-09-24:Morgan", { fieldDays: ["1989-09-16", "1989-09-17", "1989-09-23", "1989-09-24"] }],
  ["historical:1990:1989-10-22:Morgan", { fieldDays: ["1989-10-14", "1989-10-15", "1989-10-21", "1989-10-22"] }],
  ["historical:1990:1990-01-28:Morgan", { fieldDays: ["1990-01-20", "1990-01-21", "1990-01-27", "1990-01-28"] }],
  ["historical:1990:1990-02-07:Saulwick", { fieldDays: ["1990-02-05", "1990-02-07"] }],
  ["historical:1993:1991-12-21:Quadrant", { dateStart: "1991-12-20", sample: 1234, cycleScope: "capital-cities" }],
]);
const detailed = (wave) => {
  const add = ADDED_DETAIL.get(wave.poll.sourceId);
  if (!add) return wave;
  for (const [key, value] of Object.entries(add)) assert.ok(wave.poll[key] == null || isDeepStrictEqual(wave.poll[key], value), `${wave.poll.sourceId}: ${key}`);
  return { ...wave, poll: { ...wave.poll, ...add } };
};
const redated = (wave) => {
  const r = REDATED_PUBLICATION.get(wave.poll.sourceId);
  if (!r) return wave;
  assert.equal(wave.poll.published, r.was, `${wave.poll.sourceId}: the later report's date`);
  const poll = { ...wave.poll };
  if (r.now) poll.published = r.now; else delete poll.published;
  return { ...wave, poll };
};
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const rowKey = (p) => `${p.date}|${p.firm}`;
export const RE_IDENTIFIED_WAVES = new Map([
  ["historical:1972:1971-08-08:ANOP", "historical:1972:1971-03-07:ANOP"],
  ["historical:1993:1991-12-22:Quadrant", "historical:1993:1991-12-21:Quadrant"],
]);
const identified = (wave) => {
  const sourceId = RE_IDENTIFIED_WAVES.get(wave.poll.sourceId);
  if (!sourceId) return wave;
  return { ...wave, poll: { ...wave.poll, date: sourceId.split(":")[2], sourceId } };
};

function addsOnlyVerifiedMetadata(prior, proposed, sourceId) {
  const reviewed = ADDED_DETAIL.get(sourceId) || {}, allowed = new Set(["published", "dateStart", ...Object.keys(reviewed)]);
  for (const key of new Set([...Object.keys(prior), ...Object.keys(proposed)])) {
    if (!allowed.has(key) && !isDeepStrictEqual(prior[key], proposed[key])) return false;
  }
  return [...allowed].every((key) => prior[key] == null || isDeepStrictEqual(prior[key], proposed[key]))
    && Object.entries(reviewed).every(([key, value]) => isDeepStrictEqual(proposed[key], value));
}

function sameLegacyRowShape(a, b) {
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if ((a[key] == null) !== (b[key] == null)) return false;
    if (a[key] != null && !isDeepStrictEqual(a[key], b[key])) return false;
  }
  return true;
}

function reviewedChangeRows(prior, reviewed, sourceId) {
  const after = { ...prior, ...Object.fromEntries(Object.entries(reviewed.allow || {}).filter(([field]) => !["remove", "rekeyFrom", "requireAbsentTarget", "sourceNoteAppend", "receiptOnly"].includes(field))) };
  for (const field of reviewed.allow?.remove || []) delete after[field];
  if (reviewed.sourceNote) after.sourceNote = reviewed.sourceNote;
  after.sourceId = sourceId;
  return { before: prior, after, changedKeys: Object.keys(after).filter((key) => !isDeepStrictEqual(prior[key], after[key]) || (reviewed.allow?.remove || []).includes(key)) };
}

function withoutOurRows(D) {
  // A reviewed source upgrade is admitted only where the complete prior row
  // matches its recorded before-state. Every other pre-existing row remains
  // a hard conflict in assembleHistoricalWaves; this does not relax them.
  const pending = [...SOURCE_UPGRADES.values(),
    ...[...NEWSBANK_REVIEWED_UPGRADES.values(), ...NEWSBANK_CORROBORATIVE_UPGRADES.values()].map(review => ({ before: review.expectedBefore }))];
  return { ...D, cyclePolls: Object.fromEntries(Object.entries(D.cyclePolls).map(([year, rows]) => [year, CYCLES.includes(Number(year))
    ? rows.filter(r => !r.sourceId?.startsWith("historical:")
      && !pending.some(({ before }) => isDeepStrictEqual(r, before))) : rows])) };
}

export function generateHistoricalManifest(D, { writeNativeProofs = false } = {}) {
  const result = replayHistoricalEvidence(withoutOurRows(D), { writeNativeProofs });
  const waves = result.assembly.waves.map(completed).map(redated).map(identified).map(detailed).sort((a, b) => a.poll.date.localeCompare(b.poll.date) || a.poll.firm.localeCompare(b.poll.firm));
  const keys = new Set();
  for (const wave of waves) {
    const key = `${Number(wave.poll.sourceId.split(":")[1])}|${rowKey(wave.poll)}`;
    assert(!keys.has(key), `${key}: duplicate accepted row`);
    keys.add(key);
    assert(CYCLES.includes(Number(wave.poll.sourceId.split(":")[1])), `${key}: out-of-scope cycle`);
  }
  const excluded = [...result.exclusions];
  const excludedIds = new Set(excluded.map(item => item.sourceId));
  for (const held of newsBankExclusions()) {
    assert(!excludedIds.has(held.sourceId), `${held.sourceId}: duplicate held reading`);
    excludedIds.add(held.sourceId);
    excluded.push(held);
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
  const changed = [], retained = [], addedByCycle = {}, identical = [], basisCorrections = [], sourceCorrections = [], rekeys = [], reidentified = [];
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
        // the "report prints no sample" mark is the row's own, not the manifest's (apply-newspoll-native-updates.mjs)
        const { sampleUnreported, ...prior } = duplicate[0];
        // our own copy of the article is linked after the manifest was verified (owner's call, 27 Dec 2026)
        if (prior.sources) {
          const kept = prior.sources.filter(s => s.label !== "Self-hosted article PDF" || (p.sources || []).some(o => o.url === s.url));
          if (kept.length || p.sources) prior.sources = kept; else delete prior.sources;
        }
        if (SOURCE_UPGRADES.has(sourceId)) {
          if (isDeepStrictEqual(prior, p)) {
            identical.push(sourceId);
            continue;
          }
          const upgrade = SOURCE_UPGRADES.get(sourceId);
          const reviewedPrior = { ...prior };
          for (const field of upgrade.remove || []) delete reviewedPrior[field];
          assert.ok(isDeepStrictEqual(reviewedPrior, upgrade.before) || isDeepStrictEqual(reviewedPrior, upgrade.after) || addsOnlyVerifiedMetadata(prior, p, sourceId), `${sourceId}: the reviewed source upgrade's prior row differs`);
          assert.deepStrictEqual(p, upgrade.after, `${sourceId}: the reviewed source upgrade's evidence-derived row differs`);
          corrections.set(rowKey(prior), p);
          sourceCorrections.push(sourceId);
          continue;
        }
        if (NEWSBANK_REVIEWED_UPGRADES.has(sourceId)) {
          if (sameLegacyRowShape(prior, p)) {
            identical.push(sourceId);
            continue;
          }
          const reviewed = NEWSBANK_REVIEWED_UPGRADES.get(sourceId);
          const { before, after } = reviewedChangeRows(prior, reviewed, sourceId);
          assert.ok(sameLegacyRowShape(before, reviewed.expectedBefore), `${sourceId}: the declared NewsBank pre-admission row changed independently; reconcile it before applying this upgrade`);
          assert.ok(sameLegacyRowShape(p, after), `${sourceId}: evidence-derived row includes a field outside its reviewed declaration`);
          corrections.set(rowKey(prior), p);
          sourceCorrections.push(sourceId);
          continue;
        }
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
        if (NEWSBANK_CORROBORATIVE_UPGRADES.has(sourceId)) {
          if (isDeepStrictEqual(prior, p)) identical.push(sourceId);
          else {
            corrections.set(rowKey(prior), p);
            sourceCorrections.push(sourceId);
          }
          continue;
        }
        if (addsOnlyVerifiedMetadata(prior, p, sourceId)) {
          if (isDeepStrictEqual(prior, p)) identical.push(sourceId);
          else {
            corrections.set(rowKey(prior), p);
            sourceCorrections.push(sourceId);
          }
          continue;
        }
        /* corrected since from a page that prints all four shares (The Sydney Morning Herald, 23 February 1983) */
        if (sourceId === "historical:1983:1983-02-20:Morgan" && prior.dem != null) { identical.push(sourceId); continue; }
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
      const reviewedRekey = NEWSBANK_REVIEWED_UPGRADES.get(sourceId);
      const oldKey = reviewedRekey?.allow.rekeyFrom;
      if (!duplicate.length && oldKey) {
        const previousDate = reviewedRekey.expectedBefore?.date;
        assert(previousDate, `${sourceId}: a rekey needs an exact dated before-state`);
        const legacy = rows.filter((row) => row.firm === reviewedRekey.expectedBefore.firm && row.date === previousDate);
        assert.equal(legacy.length, 1, `${sourceId}: the reviewed legacy row must exist exactly once`);
        assert.ok(sameLegacyRowShape(legacy[0], reviewedRekey.expectedBefore), `${sourceId}: the legacy row differs from its reviewed rekey target`);
        corrections.set(rowKey(legacy[0]), null);
        rekeys.push({ from: oldKey, to: sourceId });
      }
      if (NEWSBANK_CORROBORATIVE_UPGRADES.has(sourceId)) {
        const review = NEWSBANK_CORROBORATIVE_UPGRADES.get(sourceId);
        if (isDeepStrictEqual(prior, p)) identical.push(sourceId);
        else {
          corrections.set(rowKey(prior), p);
          sourceCorrections.push(sourceId);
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
    D.cyclePolls[year] = [...rows.map(r => corrections.get(rowKey(r)) === null ? null : (corrections.get(rowKey(r)) || r)).filter(Boolean), ...insertion].sort((a, b) => a.date.localeCompare(b.date) || (a.firm === "Election") - (b.firm === "Election"));
    if (insertion.length) {
      changed.push(...insertion.map(p => p.sourceId));
      addedByCycle[year] = insertion.length;
    }
    retained.push(...wanted.keys().filter(k => !insertion.some(p => rowKey(p) === k)).map(k => `${year}:${k}`));
  }
  const selections = manifest.waves.map(w => w.poll.sourceId).sort();
  const accepted = [...changed, ...identical, ...basisCorrections, ...sourceCorrections].sort();
  assert.deepStrictEqual(accepted, selections, "approval/insertion manifest mismatch");
  for (const year of CYCLES) assert(D.cyclePolls[year].filter(p => p.firm === "Election").length >= 1, `${year}: closing sentinel lost`);
  return { changed, identical, basisCorrections, sourceCorrections, rekeys, reidentified, addedByCycle };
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
  console.log(JSON.stringify({ apply, writeManifestOnly, baseline: ref || "working tree", newRows: report.changed.length, identical: report.identical.length, basisCorrections: report.basisCorrections?.length || 0, sourceCorrections: report.sourceCorrections, reidentified: report.reidentified, rekeys: report.rekeys, enrichments: manifest.enrichments.length, byCycle: report.addedByCycle, excluded: manifest.excluded.length, retainedSourceProofs: manifest.sources.length }, null, 2));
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
