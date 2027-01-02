import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { applyEarlyGallup, applyEarlyGallupFinalSources, applyEarlyGallupFinalMethods } from "./imports/assimilate-early-gallup.mjs";
import { verifyEarlyGallupEvidence } from "./imports/verify-early-gallup-evidence.mjs";
import { bootstrap1940Cycle } from "./imports/bootstrap-1940-cycle.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "./newtracker/flows.mjs";

const originalD = JSON.parse(readFileSync("data/polls.json", "utf8"));
const originalE = JSON.parse(readFileSync("data/early-gallup-waves.json", "utf8"));
const originalL = JSON.parse(readFileSync("data/final-poll-links.json", "utf8"));
const clone = (x) => structuredClone(x);

assert.deepEqual(FLOW_ERAS[1940], { oth: 0.6302, bt: 4.08 });
assert.equal(Math.round((100 - 0.6302 * (100 - 43.75 - 40.16) - 40.16) * 100) / 100, 49.7, "opening 1940 flow reproduces the published Coalition estimate");
assert.equal(Math.round((49.93 + FLOW_ERAS[1940].oth * 19.6 - 58.2) * 100) / 100, 4.08, "the documented 1940 right-edge miss is reproducible");
const structure = clone(originalD);
bootstrap1940Cycle(structure);
bootstrap1940Cycle(structure);
assert.equal(structure.cyclePolls["1943"].filter((p) => p.firm === "Election").length, 1, "one closing 1943 sentinel, no duplicate on rerun");

const D = clone(structure), E = clone(originalE), L = clone(originalL);
L.polls = L.polls.filter((r) => ![1943, 1955].includes(r.year));
const first = applyEarlyGallup(D, E);
assert.equal(first.inserted.length + first.moved.length + first.corrected.length + first.unchanged.length, E.waves.length, "every curated wave is applied, corrected where already owned, or accounted for");
assert.equal(first.inserted.filter((x) => x.cycle === "1943").length + first.corrected.filter((x) => x.id.startsWith("1943-")).length + first.unchanged.filter((id) => id.startsWith("1943-")).length, 4);
assert.equal(first.inserted.filter((x) => x.cycle === "1943" && x.date === "1943-08-14").length + D.cyclePolls["1943"].filter((p) => p.date === "1943-08-14" && p.firm === "Morgan").length >= 1, true);
const lastMorgan1943 = D.cyclePolls["1943"].filter((p) => p.firm === "Morgan").at(-1);
assert.equal(lastMorgan1943.date, "1943-08-20", "the true 20 Aug final, not the 14 Aug non-final wave, is the cycle's right edge");
assert.equal(lastMorgan1943.alp, 45);
assert.equal(D.cyclePolls["1943"].find((p) => p.sourceId === "early-gallup:1943-08-14Morgan").dateStart, "1943-07-31", "interviewing explicitly began on 31 July, not inferred from today or an interviewer count");
assert.equal(D.cyclePolls["1946"].find((p) => p.sourceId === "early-gallup:1946-09-07Morgan").alp, 54);
assert.deepEqual(["sample", "sampleApprox"].map((key) => D.cyclePolls["1946"].find((p) => p.sourceId === "early-gallup:1946-09-07Morgan")[key]), [2000, true], "nearly 2,000 is retained as an approximate penultimate sample");
assert.equal(D.cyclePolls["1946"].find((p) => p.sourceId === "early-gallup:1946-09-07Morgan").dateStart, "1946-09-07", "the contemporary table's Saturday identification is retained");
assert.equal(D.cyclePolls["1946"].find((p) => p.sourceId === "early-gallup:1946-09-07Morgan").dateEnd, "1946-09-08", "last weekend completes on Sunday without replacing the printed identification day");
assert.deepEqual(D.cyclePolls["1946"].find((p) => p.sourceId === "early-gallup:1946-09-07Morgan").fieldDays, ["1946-09-07", "1946-09-08"], "both days of the 7–8 September weekend are filed");
assert.equal(D.cyclePolls["1955"].find((p) => p.date === "1955-10-15").sample, 2000, "the corroborated October sample reaches the canonical row");
assert.equal(D.cyclePolls["1949"].find((p) => p.date === "1949-11-13").dateStart, "1949-11-11", "the explicit Nov. 11–13 table supports the start without borrowing December's sample or weekend");
assert.equal(D.cyclePolls["1955"].find((p) => p.date === "1955-10-15").dateStart, "1955-10-15", "the report names the exact day interviewing began");
assert.equal(D.cyclePolls["1969"].find((p) => p.date === "1969-10-05").dateStart, "1969-10-04", "weekend-before-last yields the exact 4–5 October weekend");
assert.match(D.cyclePolls["1969"].find((p) => p.date === "1969-10-05").sourceNote, /published 13 October/, "the publication note agrees with the retained page header");
assert.equal(D.cyclePolls["1949"].find((p) => p.date === "1949-11-13").alp, 46, ".row uses allocated Labor 46");
assert.equal(D.cyclePolls["1949"].find((p) => p.date === "1949-11-13").raw.alp, 43, "raw Labor43 survives distinctly");
assert.equal(D.cyclePolls["1949"].find((p) => p.date === "1949-11-13").und, 5);
assert.equal(D.cyclePolls["1954"].filter((p) => p.firm === "Morgan" && p.date > "1953-12-15" && p.date < "1954-03-01").length, 1, "the survey some printings call January and the Herald calls February is filed once");
assert.deepEqual(["1955-02-15", "1955-10-15"].map((d) => D.cyclePolls["1955"].find((p) => p.date === d).alp), [44, 46], "February and October 1955 are separate surveys with their own figures");
assert.equal(D.cyclePolls["1955"].find((p) => p.date === "1955-10-15").dlp, null, "ALP + Anti-Communist Labour is not an invented DLP split");
const dec = D.cyclePolls["1955"].find((p) => p.date === "1955-12-09");
assert.deepEqual({ alp: dec.alp, lnp: dec.lnp, dlp: dec.dlp, oth: dec.oth, sample: dec.sample, und: dec.und, tppEra: dec.tppEra }, { alp: 45, lnp: 50, dlp: null, oth: 5, sample: 2160, und: 7, tppEra: "1954" }, "December rekeys and folds the pre-DLP-era printed anti-Communist Labor into OTH, never a zero flow");
assert.equal(dec.tpp_alp, 46.2, "OTH5 is measured by the 1954-era constant");
assert.deepEqual(dec.raw, { alp: 41, lnp: 47, dlp: 4, oth: 1 }, "the printed lane split survives raw evidence");
assert.equal(D.cyclePolls["1955"].every((p) => !(p.sourceId === "early-gallup:1955-12-09Morgan" && p.dlp != null && FLOW_ERAS[p.tppEra].dlp == null)), true, "no row gives a silent zero coefficient to a printed minor-party lane");
assert.equal(D.cyclePolls["1958"].some((p) => p.date === "1955-12-15"), false, "December placeholder is not duplicated in the next term");
assert.equal(D.cyclePolls["1969"].find((p) => p.date === "1969-10-05").und, 5, "no-answer stays undecided");
assert.equal(D.cyclePolls["1969"].find((p) => p.date === "1969-10-05").oth, 3, "Other is only No State Aid 1 + Independent 2");
assert.equal(D.cyclePolls["1969"].find((p) => p.date === "1969-10-15").alp, 42, "inherited mirror placeholder is not silently rewritten");
assert.equal(D.cyclePolls["1969"].find((p) => p.date === "1969-10-18").alp, 46, "existing exact final is unchanged");

for (const [cycle, rows] of Object.entries(D.cyclePolls)) {
  assert.deepEqual(rows.map((p) => p.date), [...rows.map((p) => p.date)].sort(), `${cycle}: chronological after insertion/rekey`);
  assert.equal(new Set(rows.map((p) => p.date + "|" + p.firm)).size, rows.length, `${cycle}: no date+firm duplicates`);
}
for (const w of E.waves) {
  const p = D.cyclePolls[w.cycle].find((r) => r.sourceId === `early-gallup:${w.id}`);
  assert(p, `${w.id}: filed with its evidence identity`);
  const undIn = w.raw?.und != null && w.raw.alp === w.alp && w.raw.lnp === w.lnp ? w.raw.und : 0;
  assert.equal(p.tpp_alp, Math.round(impliedEraAlp2pp(FLOW_ERAS[p.tppEra], p) / (1 - undIn / 100) * 10) / 10, `${w.id}: implied opening-era 2PP, any undecided left in the shares taken out`);
  if (w.raw?.und != null) assert.equal(p.undBasis, "raw", `${w.id}: raw undecided never masquerades as a residual of allocated primaries`);
}
for (const [cycle, sourceId] of [["1943", "Mackerras_Julia2010_ch26.pdf"], ["1946", "26357517"], ["1949", "230739836"], ["1951", "50096714"], ["1954", "27211202"], ["1955", "266354012"], ["1969", "107897499"]]) {
  assert(D.cyclePollBases[`${cycle}|Morgan`].includes(sourceId), `${cycle}: basis note includes its new source evidence`);
}
const mirrorD = clone(D);
const expectedMirror = E.waves.find(w => w.id === "1947-11Morgan").expectedExisting;
mirrorD.cyclePolls["1949"] = mirrorD.cyclePolls["1949"].filter(p => !(p.date === expectedMirror.date && p.firm === expectedMirror.firm));
mirrorD.cyclePolls["1949"].push(structuredClone(expectedMirror));
const mirrorApplication = applyEarlyGallup(mirrorD, clone(E));
const novemberSupplement = mirrorApplication.corrected.find(({ id }) => id === "1947-11Morgan");
assert(novemberSupplement, "the contemporaneous source enriches, rather than replaces, the adjusted November mirror");
for (const key of ["alp", "lnp", "dlp", "oth", "tppEra", "tpp_alp", "tpp_lnp", "dateApprox"])
  assert.equal(novemberSupplement.after[key], novemberSupplement.before[key], `mirror supplementation cannot alter ${key}`);
assert.equal(novemberSupplement.after.sourceId, "early-gallup:1947-11Morgan");
assert.equal(novemberSupplement.after.url, "https://trove.nla.gov.au/newspaper/article/103713636");
assert.deepEqual(novemberSupplement.after.raw, { alp: 44, lnp: 45, dlp: null, oth: 3 });
assert.equal(novemberSupplement.after.und, 8);
assert.equal(novemberSupplement.after.undBasis, "raw");
assert.deepEqual(E.waves.find(w => w.id === "1947-11Morgan").originalAllocation, { alp: 49, lnp: 48, oth: 3 },
  "the original recall allocation remains a distinct documented basis, not an additional aggregate wave");
const changedPrimary = clone(mirrorD);
changedPrimary.cyclePolls["1949"].find(p => p.date === "1947-11-15" && p.firm === "Morgan").alp = 47;
assert.throws(() => applyEarlyGallup(changedPrimary, clone(E)), /mirror supplement must match/, "mirror supplementation cannot change an existing primary value");
const alreadySourced = clone(mirrorD);
alreadySourced.cyclePolls["1949"].find(p => p.date === "1947-11-15" && p.firm === "Morgan").sourceNote = "existing source identity which must be preserved";
assert.throws(() => applyEarlyGallup(alreadySourced, clone(E)), /existing source identity cannot be replaced/, "mirror supplementation cannot displace an existing citation");

const second = applyEarlyGallup(D, E);
assert.equal(first.notes.length, 0, "already documented source markers do not append duplicate basis notes");
assert.equal(second.inserted.length, 0, "second application inserts nothing");
assert.equal(second.moved.length, 0, "second application rekeys nothing");
assert.equal(second.unchanged.length, E.waves.length, "second application is wholly idempotent");
assert.equal(second.notes.length, 0, "basis notes are not repeated");
assert.equal(Object.values(E.sources).filter((s) => s.htmlSha256 && s.pdfSha256).length, Object.keys(E.sources).length, "every source's HTML and PDF hashes are committed");

const finalSources = applyEarlyGallupFinalSources(L, E);
assert.deepEqual(finalSources.map((r) => r.year).sort(), [1943, 1955]);
assert.equal(finalSources.find((r) => r.year === 1955).n, 2160);
assert.equal(finalSources.find((r) => r.year === 1943).n, undefined, "unreported sample is absent, not invented");
assert.equal(applyEarlyGallupFinalSources(L, E).length, 0, "final-source insertion is idempotent");
for (const e of E.waves) assert.ok(E.sources[e.source].url === E.sources[e.source].articleUrl, `${e.id} links to its article on Trove`);

const may1943 = E.waves.find((w) => w.id === "1943-05Morgan");
assert.equal(may1943.source, "278573908", "May 1943 links its contemporary report");
assert.equal(E.sources[may1943.source].published, "1943-06-07");
assert.equal(may1943.oth, 27);
assert.equal(may1943.evidence[0].tokens.oth, "three per cent. ! selected the Communist Party, and j 24 per cent", "Other 27 stays explicitly tied to the printed 3 Communist plus 24 other parties");

const methods = JSON.parse(readFileSync("data/final-poll-methods.json", "utf8"));
methods.polls = methods.polls.filter((r) => !([1943, 1955].includes(r.year) && r.firm === "Roy Morgan"));
const addedMethods = applyEarlyGallupFinalMethods(methods, E);
assert.deepEqual(addedMethods.map((r) => r.year).sort(), [1943, 1955]);
for (const m of addedMethods) {
  assert.equal(m.mode, "Face-to-face");
  assert.equal(m.modeTier, "era");
  assert.equal(m.samplingTier, "era");
  assert.equal(m.weighting, null, "no stock weighting claim is invented");
  assert.ok(m.methodUrl.startsWith("https://trove.nla.gov.au/newspaper/article/"));
  assert.ok(m.sources.some((s) => s.url.endsWith("Morgan_1975_method-review.pdf")), "self-hosted historical method review is cited");
}
assert.equal(applyEarlyGallupFinalMethods(methods, E).length, 0, "final methods are inserted once");
assert.equal(readFileSync(".build/poll-articles/Morgan Gallup articles/Morgan_1975_method-review.pdf").subarray(0, 5).toString(), "%PDF-", "the saved method review is a real PDF");

const sidecar = ".build/newtracker/assets/cycle-source.json";
assert.ok(existsSync(sidecar), "cycle-source.json is generated before the export test runs");
const cycleSource = JSON.parse(readFileSync(sidecar, "utf8"));
assert.equal(cycleSource["1940"].polls.find((p) => p.date === "1943-08-14").alp, 46, "the new term exports its penultimate wave");
assert.equal(cycleSource["1940"].polls.find((p) => p.date === "1943-08-14").dateStart, "1943-07-31", "the exact printed start reaches the source payload");
assert.equal(cycleSource["1946"].polls.find((p) => p.date === "1949-11-13").dateStart, "1949-11-11", "November's printed span survives independently of December's fieldwork");
assert.deepEqual(["sample", "sampleApprox"].map((key) => cycleSource["1943"].polls.find((p) => p.date === "1946-09-07")[key]), [2000, true], "the approximate penultimate sample reaches the source payload");
assert.equal(cycleSource["1943"].polls.find((p) => p.date === "1946-09-07").dateEnd, "1946-09-08", "the full 7–8 September fieldwork span reaches the source payload");
assert.deepEqual(cycleSource["1943"].polls.find((p) => p.date === "1946-09-07").fieldDays, ["1946-09-07", "1946-09-08"], "both interviewing days survive the fieldwork export");
assert.equal(cycleSource["1954"].polls.find((p) => p.date === "1955-10-15").und, 10, "the raw October 1955 undecided share reaches the source payload");
assert.equal(cycleSource["1954"].polls.find((p) => p.date === "1955-10-15").sample, 2000, "the corroborated October sample reaches the source payload");
assert.equal(cycleSource["1966"].polls.find((p) => p.date === "1969-10-05").und, 5);
assert.equal(cycleSource["1966"].polls.find((p) => p.date === "1969-10-05").dateStart, "1969-10-04", "the exact weekend start reaches the source payload");
const bad = clone(originalE);
bad.waves[0].evidence[0].quote = "not an actual quote in the source";
assert.throws(() => verifyEarlyGallupEvidence(bad), /verbatim quotation/, "an edited fabricated quote cannot file");
const changedSource = clone(originalE);
changedSource.sources["46765952"].htmlSha256 = "0".repeat(64);
changedSource.sources["46765952"].pdfSha256 = "0".repeat(64);
assert.throws(() => verifyEarlyGallupEvidence(changedSource, { digest: true }), /html.*hash|pdf.*hash/i, "stored drift in an evidence file cannot pass unnoticed");
console.log("PASS: 1940–70 curated Gallup sources, insertion/rekey, raw bases, final sources, hashes and idempotence");
