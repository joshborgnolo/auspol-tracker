import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { insertHistoricalManifest, generateHistoricalManifest, CYCLES } from "./assimilate-historical-poll-waves.mjs";
import { validate } from "./newtracker/validate.mjs";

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
const auditDoc = JSON.parse(fs.readFileSync(".build/historical-poll-src/native-cell-quote-audit.json", "utf8"));
const hashOf = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
assert.equal(actualManifest.schema, 1);
assert.equal(actualManifest.waves.length, 66);
assert.equal(currentPolls.cyclePolls["1972"].filter(p => p.sourceId === "historical:1972:1971-08-08:ANOP").length, 1);
for (const wave of actualManifest.waves) {
  const p = wave.poll, key = Number(p.sourceId.split(":")[1]);
  assert(CYCLES.includes(key), `${p.sourceId}: outside the requested fourteen cycles`);
  assert(p.date < currentPolls.cyclePolls[key].find(r => r.firm === "Election").date, `${p.sourceId}: excluded response wave`);
  const row = currentPolls.cyclePolls[key].find(r => r.sourceId === p.sourceId);
  assert.deepStrictEqual(row, p, `${p.sourceId}: canonical row differs from its verified manifest`);
  if (p.raw?.und != null) assert.equal(p.und, p.raw.und, `${p.sourceId}: raw undecided lost`);
  if (p.dateApprox) {
    assert.equal(p.dateApprox, "month");
    assert(p.tppEra, `${p.sourceId}: approximate date used as exact without a supported era vector`);
  }
}
const agb = actualManifest.waves.find(w => w.poll.date === "1990-02-17" && w.poll.firm === "AGB McNair");
assert(agb, "the separate AGB McNair wave is retained");
const agbSource = actualManifest.sources.find(s => s.id === agb.evidence.primary);
assert.match(agbSource?.title || "", /AGB McNair/, "the AGB paragraph is not captioned as the distinct Morgan wave");
assert(agb.poll.sourceNote.startsWith("Verified native-report excerpts — AGB McNair, 1990-02-17"));
assert.match(agb.poll.url, /AGB-McNair|AGB_McNair/);
assert.equal(agb.poll.oth, null, "no residual Other for the AGB wave");
assert.equal(agb.poll.primaryOnly, true, "the partial AGB primary never acquires an inferred two-party share");
const required = new Set(actualManifest.waves.flatMap(w => [w.evidence.primary, ...w.evidence.supplementary || []]));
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
const recreated = generateHistoricalManifest(currentPolls, { writeNativeProofs: false });
assert.deepStrictEqual(recreated, actualManifest, "deterministic replay must reproduce the exact current manifest");
const replay = insertHistoricalManifest(currentPolls, actualManifest);
assert.deepEqual(replay.changed, []);
assert.equal(replay.identical.length, actualManifest.waves.length);
assert(actualManifest.excluded.some(e => e.date === "2004-09-07" && /publication/.test(e.reason)), "publication-only Galaxy 7 September must remain excluded");
assert(actualManifest.excluded.some(e => e.date === "1974-04-25" && /Senate/.test(e.reason)), "House/Senate duplicate conflict must remain held");
console.log("Historical manifest: insertion idempotency, legacy preservation, partial rows, undecided and date guards passed.");
console.log(`Live proof: ${actualManifest.waves.length} rows, ${actualManifest.sources.length} retained source groups, exact deterministic replay`);
