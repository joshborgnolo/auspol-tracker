// Lowy and Ipsos Australia's own readings belong on the main national-direction
// chart; Ipsos' Global Average is a reference there, not a duplicate chart.
// Run after the normal site build.
import assert from "node:assert/strict";
import fs from "node:fs";
import { dataBundle } from "./shared/read.mjs";

const doc = JSON.parse(fs.readFileSync("data/lowy-direction.json", "utf8"));
const plain = (s) => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const reports = {
  2017: plain(fs.readFileSync(".build/direction-history-src/lowy-australia-methodology.txt", "utf8")),
  2018: plain(fs.readFileSync(".build/direction-history-src/lowy-2018-publication.html", "utf8")),
};
assert.equal(doc.lastAsked, 2018);
assert.deepEqual(doc.waves.map((w) => [w.year, w.satisfied, w.dissatisfied, w.other, w.sample, w.net]), [
  [2017, 47, 48, 5, 1200, -1],
  [2018, 49, 46, 5, 1200, 3],
]);
for (const w of doc.waves) {
  const caption = "Overall, are you satisfied or dissatisfied with the way things are going in Australia today?";
  assert.ok(reports[w.year].includes(caption), "Australia-specific question is in the primary report");
  assert.ok(Number.isInteger(w.sample) && w.sample === 1200);
  assert.equal(w.other, 100 - w.satisfied - w.dissatisfied);
  assert.equal(w.otherDerived, true, "the combined-other remainder is not claimed as printed neutral");
  assert.equal(w.net, w.satisfied - w.dissatisfied);
  assert.equal(w.otherLabel, "Don’t know / no view / neither");
  assert.ok(w.question.includes("going in Australia today"));
  if (w.year === 2018) {
    assert.ok(reports[w.year].includes("Around half (49%) are satisfied with the way things are going in Australia today"), "49% satisfied in primary narrative");
    assert.ok(reports[w.year].includes("46% are dissatisfied"), "46% dissatisfied in primary narrative");
  } else {
    const context = reports[w.year].slice(reports[w.year].indexOf(caption), reports[w.year].indexOf(caption) + 20000);
    for (const [label, value] of [["Dissatisfied", w.dissatisfied], ["Satisfied", w.satisfied]]) {
      assert.ok(new RegExp(`${label} ${value}%`).test(context), `${w.year} ${label} ${value}% primary value present`);
    }
  }
}
assert.equal(doc.waves[0].modeChange, false);
assert.equal(doc.waves[1].modeChange, true);
assert.ok(doc.waves[1].method.includes("600 online") && doc.waves[1].method.includes("600 telephone"));

const { directionLowy: payload, directionWorld: world, directionPre: dirPre } = dataBundle();
assert.equal(payload.waves.length, 2);
assert.equal(payload.waves[0].x > 2017 && payload.waves[0].x < 2018, true);
assert.equal(world.waves.length, 92, "the series includes Ipsos's December 2026 wave");
const latestAustralia = world.waves.at(-1);
assert.equal(latestAustralia.ym, "2026-12", "December's Ipsos wave is the latest entry");
assert.deepEqual([latestAustralia.auRight, latestAustralia.auWrong], [33, 67]);
assert.notEqual(latestAustralia.auRight, latestAustralia.worldRight,
  "the main chart's Australia reading is never filled by the global average");
/* since 2026-11-22 every pollster is an input to the model (gen-data §5m):
   Ipsos asked through March 2022 – April 2025, so it is in that stretch's
   roster; Lowy (2017–18) and McKinnon (2025–26) fall outside it */
assert.ok(dirPre.model && dirPre.houses.includes("Ipsos"), "Ipsos enters the model");
assert.ok(!dirPre.houses.includes("Lowy Institute") && !dirPre.houses.includes("McKinnon"), "the pre-term roster is March 2022 – April 2025 only");

console.log("test-lowy-direction: OK (Lowy 47/48, 49/46; Ipsos Australia's 92 waves; exact fields, and never the global average in Australia's place)");
