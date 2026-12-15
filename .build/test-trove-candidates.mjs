import assert from "node:assert/strict";
import { FIGURES, normaliseTroveSearchText, pollsterFor, supplementalTroveIds, troveRecordText } from "./trove-candidates.mjs";

const markedUp = troveRecordText({
  title: "POLL WATCH",
  abstrct: "The latest&nbsp;<em>AGB</em> survey",
  snippets: ["shows &quot;national voting intention&quot;"],
});
assert.equal(markedUp, 'POLL WATCH The latest AGB survey shows "national voting intention"');
assert.equal(pollsterFor(markedUp), "AGB McNair");
assert.ok(FIGURES.test(markedUp));
assert.equal(troveRecordText({ snippets: ["gall<em>u</em>p poll"] }), "gallup poll", "highlight tags inside a word are removed, not replaced by a space");
assert.equal(pollsterFor(troveRecordText({ snippets: ["Morgan Gall<em>u</em>p poll"] })), "Morgan");
assert.equal(troveRecordText({ snippets: ["<em>Gallup</em> poll"] }), "Gallup poll", "ordinary tag boundaries still separate words");

assert.equal(normaliseTroveSearchText("Morgan&#x20;Gallup &amp; APOP"), "Morgan Gallup & APOP");
assert.equal(pollsterFor("Morgan&#x20;Gallup"), null, "callers normalise metadata before matching");
assert.equal(pollsterFor(troveRecordText({ title: "Morgan&#x20;Gallup" })), "Morgan");

for (const [text, house] of [
  ["The Gallup poll", "Gallup"],
  ["Australian Public Opinion Polls", "Gallup"],
  ["McNair Anderson", "Gallup"],
  ["AC Nielsen poll", "Nielsen"],
  ["Nielson poll", "Nielsen"],
  ["Irving Saulwick", "Saulwick"],
  ["Age Poll", "Saulwick"],
  ["Herald Survey", "Saulwick"],
  ["Spectrum poll", "Spectrum"],
  ["Australian National Opinion Poll", "ANOP"],
  ["AGB:McNair", "AGB McNair"],
  ["A.G.B. survey", "AGB McNair"],
  ["McNair poll", "AGB McNair"],
  ["Quadrant poll", "Quadrant"],
  ["Australian Sales Research Bureau", "ASRB"],
  ["Keating in the Bulletin poll", "Unbranded"],
  ["Herald Poll: federal voting intention", "Unbranded"],
]) assert.equal(pollsterFor(text), house, text);

for (const text of [
  "Morgan is named in a crime report",
  "The spectrum of political opinion",
  "Quadrant magazine",
  "A public opinion survey without a named pollster",
  "Poll Watch Shorthorn cattle sale",
  "Herald poll of Adelaide citizens in 1866",
]) assert.equal(pollsterFor(text), null, text);

assert.equal(pollsterFor("Roy Morgan and AGB McNair"), "Morgan", "poll-rule order remains deterministic");
assert.ok(FIGURES.test(troveRecordText({ snippets: ["<em>primary vote</em>"] })));
const supplement = supplementalTroveIds();
assert.equal(supplement.size, 258, "the three completed metadata-review ledgers stay fully represented");
for (const id of ["9811877", "110854436", "292260868"]) assert.ok(supplement.has(id), `missing reviewed supplement ${id}`);
console.log("Trove candidate normalisation, pollster aliases and supplemental review reconciliation ok");
