import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { buildArchive } from "./extract-trove-issues.mjs";
import { adaptIssueSources, issueCycleFor } from "./newtracker/issue-source-waves.mjs";

const records = fs.readFileSync(new URL("../data/trove-text.jsonl", import.meta.url), "utf8")
  .split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
const store = buildArchive(records);
const checks = spawnSync(process.execPath, [".build/extract-trove-issues.mjs", "--check"], { encoding: "utf8" });
assert.equal(checks.status, 0, checks.stdout + checks.stderr);
assert.match(checks.stdout, /3 waves, 23 printed cells/);
assert.equal(store.waves.length, 3);
const gallup = store.waves.find((w) => w.firm === "Gallup Poll");
assert.deepEqual(gallup.battery.rows.map((r) => [r.issue, r.share]), [
  ["Unemployment", 46], ["Free hospital and medical services", 46], ["Education", 43], ["Pensions", 43],
  ["Inflation", 33], ["Overseas ownership of Australian industries", 25], ["Industrial unrest", 23],
  ["Defence", 14], ["Revaluation of our dollar", 9], ["Recognition of China", 6], ["Some other issue", 2], ["Could not say", 2],
]);
assert.equal(gallup.battery.rows.reduce((sum, r) => sum + r.share, 0), 292, "no invented balance to 300 for up to three responses");
assert.equal(gallup.sample, 1000);
assert.equal(gallup.battery.rows.find((r) => r.issue === "Education").sourceIssue, "' Education");
assert.equal(gallup.battery.rows.find((r) => r.issue.startsWith("Overseas ownership")).sourceIssue, "Overseas ownership of Aus tralian industries");
assert.equal(new Set(gallup.battery.rows.map((r) => r.issue)).size, 12);
const asrb = store.waves.find((w) => w.id === "asrb-1972-pre-election");
assert.equal(asrb.sample, 2500);
assert.match(asrb.notes.join(" "), /25 marginal electorates/);
assert.match(asrb.notes.join(" "), /Equal first choices were allowed/);
assert.equal(asrb.battery.rows.reduce((sum, r) => sum + r.share, 0), 112, "tied first choices are not renormalised");
assert.equal(asrb.battery.rows.find((r) => r.issue === "Economic growth").share, 14, "current-wave 14, not the later comparison's 38");
assert(store.waves.every((w) => /^\d{4}-\d{2}-\d{2}$/.test(w.published) && w.battery.rows.length >= 3));
assert.throws(() => buildArchive(records.filter((r) => String(r.id) !== "110620473")), /110620473: required cached source is present/);
const altered = records.map((r) => String(r.id) === "110623349" ? { ...r, text: r.text.replace("economic growth (14%)", "economic growth (38%)") } : r);
assert.throws(() => buildArchive(altered), /1972-12-01: first-priority figures/);
assert.throws(() => buildArchive(records.map((r) => String(r.id) === "110620473" ? { ...r, text: r.text.replace("economic growth (12%)", "economic growth (14%)") } : r)), /1972-11-15: first-priority figures/);

const result = adaptIssueSources({ "trove-issues.json": store });
assert.deepEqual(result.counts, { trove: 3 });
assert.equal(result.conflicts.length, 0);
assert.equal(result.waves[0].id, "trove|gallup-1972-pre-election|1972-11-07");
assert.equal(result.waves[0].firm, "Gallup Poll");
assert.equal(result.waves[0].sourceRefs[0].ocrTextSha256, gallup.source.ocrTextSha256);
assert.equal(result.waves[0].links[0].href, gallup.source.url);
assert.equal(result.waves[0].links[0].href.includes("110619148"), true);
for (const w of result.waves) {
  assert.equal(w.date, null, `${w.id}: publication never becomes a fieldwork end`);
  assert.equal(w.dateStart ?? null, null);
  assert.equal(w.period.basis, "publication");
  assert.equal(w.published, w.period.sort);
  assert.equal(w.batteries[0].kind, "salience");
}
assert.deepEqual(result.waves.map((w) => issueCycleFor(w, [
  { year: 1969, src: 1972, eDate: "1969-10-25" },
  { year: 1972, src: 1974, eDate: "1972-12-02" },
  { year: 1974, src: 1975, eDate: "1974-05-18" },
])), [1969, 1969, 1969]);
assert.equal(result.waves.at(-1).sample, 2500);
assert.equal(result.waves[1].sample, null, "November's unknown sample stays unknown");
assert(result.waves.every((w) => !w.undecided && !w.tpp_alp && !w.own), "issue-only imports do not invent vote or ownership measures");
console.log("test-trove-issues: source anchors, printed labels/figures, tied choices, publication dates, scopes and 1969-term joins all OK");
