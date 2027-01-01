import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { insertHistoricalManifest, generateHistoricalManifest, CYCLES } from "./imports/assimilate-historical-poll-waves.mjs";
import { validate } from "./newtracker/validate.mjs";
import { curateCandidate } from "./imports/historical-curation.mjs";

const base = () => {
  const out = { cyclePolls: { 1969: [{ date: "1969-10-25", firm: "Election" }] } };
  for (const year of CYCLES) out.cyclePolls[year] = [
    { date: `${year - 2}-03-01`, firm: "Legacy poll", alp: 45, lnp: 45, grn: null, onp: null, dem: null, dlp: null, oth: 10, tpp_alp: 50, tpp_lnp: 50, sourceNote: "keep this legacy row verbatim" },
    { date: `${year}-03-01`, firm: "Election", alp: 48, lnp: 48, grn: 0, onp: 0, dem: 0, dlp: 0, oth: 4, tpp_alp: 50, tpp_lnp: 50 },
  ];
  return out;
};
const poll = (year, overrides = {}) => ({ date: `${year - 1}-06-15`, firm: "Morgan", alp: 43, lnp: 49, grn: null, onp: null, dem: 4, dlp: null, oth: 4, tpp_alp: 47, tpp_lnp: 53, raw: { alp: 43, lnp: 48, dem: 3, oth: 2, und: 4 }, und: 4, undBasis: "raw", sample: 2000, sourceId: `historical:${year}:${year - 1}-06-15:Morgan`, sourceNote: "verified test fixture", url: "https://example.test/evidence", ...overrides });
const manifest = D => ({ schema: 1, sources: [], waves: CYCLES.map(year => ({ poll: poll(year), evidence: { primary: "test-proof" } })) });

for (const mode of [0, 1]) {
  const d = base(), original = structuredClone(d);
  const report = insertHistoricalManifest(d, manifest());
  assert.equal(report.changed.length, 14);
  for (const [year, rows] of Object.entries(original.cyclePolls))
    for (const row of rows) {
      const preserved = d.cyclePolls[year].find(p => p.date === row.date && p.firm === row.firm);
      assert.deepStrictEqual(preserved, row, `${year}: pre-existing ${row.date}|${row.firm} was changed`);
    }
  if (!mode) {
    const unchanged = structuredClone(d);
    assert.deepStrictEqual(insertHistoricalManifest(d, manifest()).changed, []);
    assert.equal(insertHistoricalManifest(d, manifest()).identical.length, 14);
    assert.deepStrictEqual(d, unchanged);
    const again = structuredClone(d);
    assert.deepStrictEqual(insertHistoricalManifest(d, manifest()).changed, []);
    assert.deepStrictEqual(d, again);
  }
}

const legacy = base();
legacy.cyclePolls[1972][0].date = "1971-06-15";
assert.throws(() => insertHistoricalManifest(legacy, { schema: 1, sources: [], waves: [{ poll: poll(1972, { firm: "Legacy poll", alp: 99, sourceId: `historical:1972:1971-06-15:Legacy poll` }) }] }), /preserve the different existing legacy row/);
assert.equal(legacy.cyclePolls[1972][0].sourceNote, "keep this legacy row verbatim");

const early = poll(1972, { date: "1970-01-10", sourceId: "historical:1972:1970-01-10:Morgan" });
const earlyCycle = base();
assert.doesNotThrow(() => insertHistoricalManifest(earlyCycle, { schema: 1, sources: [], waves: [{ poll: early }] }));
assert.equal(earlyCycle.cyclePolls[1972][0].sourceId, early.sourceId, "a wave before the first legacy row but after the opening election is valid");

for (const [change, match] of [
  [{ date: "1972-03-01" }, /cannot overwrite or overtake the final result/],
  [{ sample: 0 }, /malformed sample/],
  [{ raw: { alp: 52, lnp: 56, und: 9 }, und: null }, /independently/],
  [{ alp: null, lnp: null, oth: null, tpp_alp: null, tpp_lnp: null, primaryOnly: true, published2pp: null }, null],
]) {
  const d = base(), p = poll(1972, change);
  if (change.primaryOnly) {
    p.firm = "Morgan-primary";
    p.sourceId = `historical:1972:${p.date}:Morgan-primary`;
  } else p.sourceId = `historical:1972:${p.date}:Morgan`;
  if (match) assert.throws(() => insertHistoricalManifest(d, { schema: 1, sources: [], waves: [{ poll: p }] }), match);
  else {
    assert.doesNotThrow(() => insertHistoricalManifest(d, { schema: 1, sources: [], waves: [{ poll: p }] }));
    const restored = d.cyclePolls[1972].find((row) => row.sourceId === p.sourceId);
    assert.equal(restored.oth, null);
    assert.equal(restored.tpp_alp, null);
  }
}

const removed = base();
assert.throws(() => insertHistoricalManifest(removed, { schema: 1, sources: [], waves: [{ poll: poll(1972, { lnp: NaN }) }] }), /invalid lnp/);

const actualManifest = JSON.parse(fs.readFileSync("data/historical-poll-waves.json", "utf8"));
const currentPolls = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const rawTarget = currentPolls.cyclePolls["1974"].find(p => p.undBasis === "raw");
assert(rawTarget, "a valid printed raw basis is present for validator regression fixtures");
const changedRawBasis = (raw) => ({ ...currentPolls, cyclePolls: { ...currentPolls.cyclePolls, 1974: currentPolls.cyclePolls["1974"].map(p => p === rawTarget ? { ...p, raw, und: raw?.und } : p) } });
const missingRawErrors = validate(changedRawBasis(undefined)).errors;
assert(missingRawErrors.some(e => e.type === "und-basis" && /raw undecided share/.test(e.detail)), "missing raw evidence returns a basis error, not an exception");
const missingRawMajorErrors = validate(changedRawBasis({ alp: 50, oth: 40, und: 10 })).errors;
assert(missingRawMajorErrors.some(e => e.type === "und-basis" && /both reported raw major-party shares/.test(e.detail)), "a raw basis cannot borrow a missing major from the allocated row");
const chronologyCandidate = {
  date: "1971-03-07", dateStart: null,
  source: { quote: "separate poll-specific timing" },
};
const anopChronology = curateCandidate({ ...chronologyCandidate, firm: "ANOP" }, "trove-The-Canberra-Times-1971-08-31-110671548");
assert.equal(anopChronology.date, "1971-03-07", "the ANOP report's March dismissal comparison must not inherit the Gallup re-dating");
assert.equal(anopChronology.dateStart, null);
const gallupChronology = curateCandidate({ ...chronologyCandidate, firm: "Gallup" }, "trove-The-Canberra-Times-1971-08-31-110671548");
assert.equal(gallupChronology.date, "1971-08-08");
assert.equal(gallupChronology.dateStart, "1971-08-07");
const auditDoc = JSON.parse(fs.readFileSync(".build/historical-poll-src/native-cell-quote-audit.json", "utf8"));
const hashOf = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
assert.equal(actualManifest.schema, 1);
assert.equal(actualManifest.waves.length, 73, "upstream's 71 verified waves plus the three NewsBank restorations, less the December 1985 Gallup copy (20 Dec 2026)");
assert(currentPolls.cyclePolls["1990"].some(row => row.sourceId === "historical:1990:1989-10-08:Morgan"), "recovered 1989 wave is actually present in the live cycle");
assert.equal(currentPolls.cyclePolls["1972"].filter(p => p.sourceId === "historical:1972:1971-03-07:ANOP").length, 1);
assert.equal(currentPolls.cyclePolls["1972"].filter(p => p.sourceId === "historical:1972:1971-08-08:ANOP").length, 0);
const recoveredWaveIds = new Set([
  "historical:1990:1989-09-24:Morgan",
  "historical:1990:1989-10-22:Morgan",
  "historical:1993:1992-01-05:Morgan",
]);
for (const [id, dateStart, published, sample] of [
  ["historical:1990:1988-03-09:Saulwick", "1988-03-07", "1988-03-12", 1000],
  ["historical:1990:1990-02-07:Saulwick", "1990-02-05", "1990-02-09", 1000],
  ["historical:2001:2001-09-23:Newspoll", "2001-09-21", "2001-09-25", null],
]) {
  const wave = actualManifest.waves.find(w => w.poll.sourceId === id);
  assert(wave, `${id}: reviewed legacy restoration is retained`);
  assert.equal(wave.poll.dateStart, dateStart, `${id}: printed fieldwork start`);
  assert.equal(wave.poll.published, published, `${id}: earliest contemporaneous publication`);
  assert.equal(wave.poll.sample ?? null, sample, `${id}: sample stays null where the report prints none`);
  assert.match(wave.poll.url, /newsbank|\/poll-articles\/|Newspoll_Federal_Archive/, `${id}: linked retained evidence`);
}
for (const wave of actualManifest.waves) {
  const p = wave.poll, key = Number(p.sourceId.split(":")[1]);
  assert(CYCLES.includes(key), `${p.sourceId}: outside the requested fourteen cycles`);
  assert(p.date < currentPolls.cyclePolls[key].find(r => r.firm === "Election").date, `${p.sourceId}: excluded response wave`);
  const row = currentPolls.cyclePolls[key].find(r => r.sourceId === p.sourceId);
  if (!row) {
    assert(recoveredWaveIds.has(p.sourceId), `${p.sourceId}: only the source-verified recovered wave may await insertion`);
    continue;
  }
  // "the report prints no sample" is marked on the row alone (apply-newspoll-native-updates.mjs)
  const { sampleUnreported, ...published } = row;
  if (sampleUnreported) assert.equal(p.sample ?? null, null, `${p.sourceId}: marked unreported, yet its manifest has a sample`);
  // our own copy of the article is linked after the manifest was verified (owner's call, 27 Dec 2026)
  if (published.sources) {
    const kept = published.sources.filter(s => s.label !== "Self-hosted article PDF" || (p.sources || []).some(o => o.url === s.url));
    if (kept.length || p.sources) published.sources = kept; else delete published.sources;
  }
  /* the page found since prints all four shares (The Sydney Morning Herald, 23 February 1983, page 1); the manifest's
     Canberra Times story quoted two of them */
  if (p.sourceId === "historical:1983:1983-02-20:Morgan") { assert.deepEqual([published.alp, published.lnp, published.dem, published.oth], [p.alp, p.lnp, 4, 2]); continue; }
  assert.deepStrictEqual(published, p, `${p.sourceId}: canonical row differs from its verified manifest`);
  if (p.raw?.und != null) assert.equal(p.und, p.raw.und, `${p.sourceId}: raw undecided lost`);
  if (p.dateApprox) {
    assert.equal(p.dateApprox, "month");
    assert(p.tppEra, `${p.sourceId}: approximate date used as exact without a supported era vector`);
  }
}
const waveAt = (sourceId) => {
  const wave = actualManifest.waves.find((entry) => entry.poll.sourceId === sourceId);
  assert(wave, `${sourceId}: exact recovered wave present`);
  return wave;
};
const anopWave = waveAt("historical:1972:1971-03-07:ANOP");
const beforeAnopCorrection = structuredClone(currentPolls);
const anopIndex = beforeAnopCorrection.cyclePolls["1972"].findIndex(p => p.sourceId === anopWave.poll.sourceId);
assert(anopIndex >= 0, "the corrected ANOP wave is present in the live cycle");
Object.assign(beforeAnopCorrection.cyclePolls["1972"][anopIndex], {
  date: "1971-08-08", dateStart: "1971-08-07",
  sourceId: "historical:1972:1971-08-08:ANOP",
});
const numericChangeFixture = structuredClone(beforeAnopCorrection);
const identityReport = insertHistoricalManifest(beforeAnopCorrection, actualManifest);
assert.deepEqual(identityReport.reidentified, [{ from: "historical:1972:1971-08-08:ANOP", to: anopWave.poll.sourceId }]);
assert.equal(beforeAnopCorrection.cyclePolls["1972"].filter(p => p.firm === "ANOP" && p.date < "1972-01-01").length, 1);
assert.deepStrictEqual(beforeAnopCorrection.cyclePolls["1972"].find(p => p.firm === "ANOP"), anopWave.poll);
const alteredAnop = structuredClone(actualManifest);
alteredAnop.waves.find(w => w.poll.sourceId === anopWave.poll.sourceId).poll.alp += 1;
assert.throws(() => insertHistoricalManifest(numericChangeFixture, alteredAnop), /identity correction cannot change any vote, sample or raw figure/);
const imageWave = waveAt("historical:1993:1992-01-05:Morgan");
assert.equal(imageWave.evidence.primary, "trove-The-Canberra-Times-1992-01-15-118164139", "the wave retains its primary Trove article evidence");
assert.deepEqual([imageWave.poll.date, imageWave.poll.dateStart, imageWave.poll.alp, imageWave.poll.lnp, imageWave.poll.dem, imageWave.poll.oth, imageWave.poll.sample ?? null], ["1992-01-05", "1992-01-03", 35, 49, 7, 9, null]);
assert.equal(imageWave.raw?.und, undefined, "the illustrated table has no undecided value");
assert.equal(hashOf(".build/poll-articles/Trove articles/trove-118164139-native.pdf"), "00e14837e4425650237e297456403ca25e335114c37a5ad05d16b9edd9fe9dd3");
// The Canberra Times' December 1985 "Gallup" report is McNair Anderson's December poll (the SMH of 27 Dec 1985 names
// it), already its own row: held, never re-admitted, and the McNair Anderson row carries the two-weekend fieldwork.
assert(!actualManifest.waves.some(w => w.poll.sourceId === "historical:1987:1985-12-15:Gallup"), "the December 1985 Gallup copy is not a wave");
assert(actualManifest.excluded.some(e => e.date === "1985-12-15" && e.firm === "Gallup" && /McNair Anderson/.test(e.reason)), "the December 1985 Gallup copy is held as McNair Anderson's poll");
const decemberMcNair = currentPolls.cyclePolls["1987"].filter(p => p.firm === "McNair Anderson" && p.date.startsWith("1985-12"));
assert.deepEqual(decemberMcNair.map(p => [p.date, p.dateStart, p.alp, p.lnp]), [["1985-12-15", "1985-12-07", 50, 40]], "McNair Anderson's December 1985 poll ends on the second weekend");
assert(!currentPolls.cyclePolls["1987"].some(p => p.firm === "Gallup"), "no Gallup copy remains in the 1984–87 term");
const septemberMorgan = waveAt("historical:1990:1989-09-24:Morgan").poll;
assert.deepEqual(
  { date: septemberMorgan.date, start: septemberMorgan.dateStart, alp: septemberMorgan.alp, lnp: septemberMorgan.lnp, dem: septemberMorgan.dem, oth: septemberMorgan.oth, sample: septemberMorgan.sample, raw: septemberMorgan.raw },
  { date: "1989-09-24", start: "1989-09-16", alp: 43.5, lnp: 42.5, dem: 10, oth: 4, sample: 2266, raw: { alp: 43.5, lnp: 42.5, dem: 10, oth: 4 } },
);
assert.match(septemberMorgan.sourceNote, /16–17 and 23–24 September.*not a continuous nine-day interviewing claim/);
const octoberMorgan = waveAt("historical:1990:1989-10-22:Morgan").poll;
assert.deepEqual(
  { date: octoberMorgan.date, start: octoberMorgan.dateStart, alp: octoberMorgan.alp, lnp: octoberMorgan.lnp, dem: octoberMorgan.dem, oth: octoberMorgan.oth, sample: octoberMorgan.sample, raw: octoberMorgan.raw },
  { date: "1989-10-22", start: "1989-10-14", alp: 41, lnp: 46, dem: 9, oth: 4, sample: 2614, raw: { alp: 41, lnp: 46, dem: 9, oth: 4 } },
);
assert.match(octoberMorgan.sourceNote, /14–15 and 21–22 October.*Queensland and British tables.*not national inputs/);
const agb = actualManifest.waves.find(w => w.poll.date === "1990-02-17" && w.poll.firm === "AGB McNair");
assert(agb, "the separate AGB McNair wave is retained");
const agbSource = actualManifest.sources.find(s => s.id === agb.evidence.primary);
assert.match(agbSource?.title || "", /AGB McNair/, "the AGB paragraph is not captioned as the distinct Morgan wave");
assert(agb.poll.sourceNote.startsWith("Verified native-report excerpts — AGB McNair, 1990-02-17"));
assert.match(agb.poll.url, /AGB-McNair|AGB_McNair/);
assert.equal(agb.poll.oth, null, "no residual Other for the AGB wave");
assert.equal(agb.poll.primaryOnly, true, "the partial AGB primary never acquires an inferred two-party share");
const required = new Set([...actualManifest.waves, ...actualManifest.enrichments].flatMap(w => [w.evidence.primary, ...w.evidence.supplementary || []]));
assert.deepStrictEqual(actualManifest.sources.map(s => s.id).sort(), [...required].sort());
for (const source of actualManifest.sources) {
  assert.equal(hashOf(source.local), source.sha256, `${source.id}: self-hosted source hash`);
  for (const kind of ["pdf", "ocr", "json"]) if (source[kind]) assert.equal(hashOf(source[kind].file), source[kind].sha256, `${source.id}: ${kind} hash`);
  for (const receipt of source.nativeReceipts || []) {
    assert.equal(hashOf(receipt.file), receipt.sha256, `${source.id}: receipt hash`);
    if (receipt.originalSha256) {
      const original = auditDoc.evidenceFiles.find(r => r.sha256 === receipt.originalSha256 && r.file.endsWith(".html"));
      assert(original, `${source.id}: original HTML receipt is not retained`);
      assert.equal(hashOf(`.build/historical-poll-src/native-input/${original.file}`), receipt.originalSha256);
    }
  }
}
assert.equal(actualManifest.enrichments.length, 13);
assert.equal(new Set(actualManifest.enrichments.map(e => e.sourceId)).size, 13);
const enrichmentAt = (date, firm = "Morgan") => {
  const result = actualManifest.enrichments.find(e => e.date === date && e.firm === firm);
  assert(result, `${date}|${firm}: recovered enrichment present`);
  return result;
};
assert.deepEqual(enrichmentAt("1971-11-15").responseBasis, { answeredBallots: 94, unansweredBallots: 6, undecidedFiled: false, note: "94% of ballots were answered; the unanswered residue is not relabelled as a printed undecided share" });
assert.equal(enrichmentAt("1972-02-15").responseBasis.answeredBallots, 92);
// The Sun-Herald's report has since filed the same 1,770 sample on the row, so the enrichment no longer adds it
assert.deepEqual(enrichmentAt("1973-02-15").changes, { und: 4, undBasis: "decided" });
assert.equal(currentPolls.cyclePolls["1974"].find(p => p.date === "1973-02-15" && p.firm === "Morgan").sample, 1770);
assert.deepEqual(enrichmentAt("1973-02-15").sampleScope, { interviewedPeople: 2073, electors: 1770 });
assert.equal(enrichmentAt("1989-08-06").changes.sample, 1144);
assert.deepEqual(enrichmentAt("1989-08-06").fieldwork, { start: "1989-08-05", end: "1989-08-06", basis: "printed 5–6 August single weekend" });
assert.match(enrichmentAt("1989-08-06").sourceNote, /Liberal 38 and National 7/);
assert.equal(enrichmentAt("1989-09-06").changes.alp, 43.5);
assert.deepEqual(enrichmentAt("1989-09-06").fieldwork.days, ["1989-09-02", "1989-09-09"]);
assert.equal(enrichmentAt("1989-11-01").changes.sample, 2499);
assert.equal(enrichmentAt("1989-11-01").detailOnly[0], "dem");
assert.deepEqual(enrichmentAt("1989-11-01").fieldwork.days, ["1989-10-28", "1989-10-29", "1989-11-04", "1989-11-05"]);
assert.equal(enrichmentAt("1989-11-01").raw.oth, undefined, "OCR-damaged Other is left unfilled");
assert.match(enrichmentAt("1989-11-01").sourceNote, /Others is retained as OCR 'S per cent', unresolved and null/);
assert.equal(enrichmentAt("1989-11-15").changes.sample, 2167);
assert.equal(enrichmentAt("1989-11-15").detailOnly[0], "dem");
assert.equal(enrichmentAt("1989-11-15").raw.oth, undefined, "unprinted Other is not inferred as a residual");
assert.deepEqual(enrichmentAt("1992-08-26").published2pp, { alp: 51, lnp: 49 });
assert.deepEqual(enrichmentAt("1992-10-07").published2pp, { alp: 49, lnp: 51 });
assert.deepEqual(enrichmentAt("1992-11-18").published2pp, { alp: 53, lnp: 47 });
assert.equal(enrichmentAt("1992-11-18").changes.sample, 3245);
assert.deepEqual(enrichmentAt("1992-11-18").fieldwork, { start: "1992-11-14", end: "1992-11-22", basis: "printed 14–15 and 21–22 November weekends" });
assert.deepEqual(enrichmentAt("1993-01-09").published2pp, { alp: 51, lnp: 49 });
assert.deepEqual(enrichmentAt("1993-01-27").published2pp, { alp: 52.5, lnp: 47.5 });
assert.equal(enrichmentAt("1993-01-27").changes.sample, 2513);
const anopPublished = enrichmentAt("1977-12-02", "ANOP");
assert.deepEqual(anopPublished.published2pp, { alp: 49, lnp: 51 }, "National Times preferred vote is Coalition 51/Labor 49, never reversed");
const anopTarget = currentPolls.cyclePolls["1977"].find(p => p.date === "1977-12-02" && p.firm === "ANOP");
assert.equal(anopTarget.tpp_alp, 49.6, "existing model-implied ANOP value remains separately stored");
assert.equal(anopTarget.tppEra, "1975");
for (const id of ["102003260", "102007983", "110879239", "102185897", "102188641", "110576294", "110620248", "102003633", "118149112", "127198931"]) {
  const held = actualManifest.excluded.find(e => (e.sources || []).some(s => s.endsWith(id)));
  assert(held, `${id}: deliberate source-backed hold present`);
  assert(held.reason.length > 40, `${id}: hold explains the unresolved source/date/scope dimension`);
}
const recreated = generateHistoricalManifest(currentPolls, { writeNativeProofs: false });
assert.deepStrictEqual(recreated, actualManifest, "deterministic replay must reproduce the exact current manifest");
const pollsBytesBefore = fs.readFileSync("data/polls.json");
// Admit the new rows to a copy without them, independently of replay against
// the live store, which may already contain all four.
const beforeRecovery = structuredClone(currentPolls);
for (const [year, rows] of Object.entries(beforeRecovery.cyclePolls))
  beforeRecovery.cyclePolls[year] = rows.filter(row => !recoveredWaveIds.has(row.sourceId));
assert(beforeRecovery.cyclePolls["1993"].every(p => p.sourceId !== "historical:1993:1992-01-05:Morgan"), "image-backed wave is absent from the replay baseline");
const replay = insertHistoricalManifest(beforeRecovery, actualManifest);
assert.deepEqual(replay.changed, [...recoveredWaveIds].sort(), "only the three source-verified recovered waves join the otherwise historical baseline");
assert.equal(replay.identical.length, actualManifest.waves.length - recoveredWaveIds.size, "all remaining historical rows are byte-identical before applying the three source-verified recoveries");
assert.deepEqual(insertHistoricalManifest(currentPolls, actualManifest).changed, [], "live insertion is idempotent after the recovered waves land in memory");
assert.equal(insertHistoricalManifest(currentPolls, actualManifest).identical.length, actualManifest.waves.length);
assert(actualManifest.excluded.some(e => e.date === "2004-09-07" && /publication/.test(e.reason)), "publication-only Galaxy 7 September must remain excluded");
assert(actualManifest.excluded.some(e => e.date === "1974-04-25" && /Senate/.test(e.reason)), "House/Senate duplicate conflict must remain held");
assert(fs.readFileSync("data/polls.json").equals(pollsBytesBefore), "verifier never applies recovered rows to data/polls.json");
console.log("Historical manifest: insertion idempotency, legacy preservation, partial rows, undecided and date guards passed.");
console.log(`Live proof: ${actualManifest.waves.length} rows, ${actualManifest.enrichments.length} enrichments, ${actualManifest.sources.length} retained source groups, exact deterministic replay`);
