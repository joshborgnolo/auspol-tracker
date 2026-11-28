import assert from "node:assert/strict";
import fs from "node:fs";
import { sameLeadEvidence } from "./vic-watch.mjs";

const url = "https://www.theaustralian.com.au/nation/politics/jess-wilson-opens-15point-newspoll-lead-as-victorian-labor-collapses/news-story/b8962613a919752e3d789fd8f1bec001";
const november = {
  series: "approval", date: "2026-11-25", firm: "newspoll", pair: "carroll-vs-wilson-vs-pickering", sourceUrl: url,
  sample: 1506, leader: "carroll", pos: 29, neg: 64, dk: 7, net: -35,
};
const staleDate = { ...november, date: "2026-10-25", sourceUrl: null, urls: [url] };
assert.equal(sameLeadEvidence(november, staleDate), true, "same release URL, sample and all figures cover a stale date in the witness table");
assert.equal(sameLeadEvidence(november, { ...staleDate, sample: 1017 }), false, "a different sample is not driven out by the duplicate rule");
assert.equal(sameLeadEvidence(november, { ...staleDate, pos: 30, net: -34 }), false, "a changed figure is not driven out by the duplicate rule");
assert.equal(sameLeadEvidence(november, { ...staleDate, urls: ["https://example.com/other"] }), false, "a different release is not a duplicate solely because its figures happen to match");
assert.equal(sameLeadEvidence(november, { ...staleDate, urls: [] }), false, "the rule needs a release URL as well as matching figures");

const data = JSON.parse(fs.readFileSync("data/vic-polls.json", "utf8"));
if (data.leadership.some(l => l.sourceUrl === url)) {
  const canonical = data.leadership.find(l => l.sourceUrl === url && l.leader === "carroll");
  assert.ok(canonical, "the canonical November approval row is present");
  assert.equal(sameLeadEvidence(canonical, staleDate), true, "the live watchdog's Newspoll October date is a duplicate witness, not a new reading");
}
for (const date of ["2026-11-08", "2026-11-22"]) {
  const row = data.polls.find(p => p.firm === "lighthouse-growth-intelligence-centre" && p.fwEnd === date);
  assert.ok(row, `${date}: the missing Lighthouse wave is filed`);
  const total = Object.values(row.primary).reduce((sum, value) => sum + (value || 0), 0);
  assert.ok(total >= 99 && total <= 101, `${date}: published first preferences reconcile (${total})`);
}
console.log("PASS: Victorian leadership duplicates are evidence-matched and the missing Lighthouse waves reconcile");
