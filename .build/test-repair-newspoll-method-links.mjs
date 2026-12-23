import assert from "node:assert/strict";
import fs from "node:fs";
import { repairMethodLinks, NEWSPOLL_METHOD_LINKS } from "./imports/repair-newspoll-method-links.mjs";

const data = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const targets = Object.keys(NEWSPOLL_METHOD_LINKS);
assert.equal(targets.length, 7);
assert.deepEqual(repairMethodLinks(data), [], "current links are already the exact per-wave PDF targets");
const damaged = structuredClone(data);
for (const date of targets) damaged.polls.find((p) => p.pollster === "Newspoll" && p.date === date).methodUrl = "https://pyxispolling.com/methodology-statement/newspoll-9-10-2023";
const changes = repairMethodLinks(damaged);
assert.deepEqual(changes.map((c) => c.date).sort(), [...targets].sort());
assert.deepEqual(repairMethodLinks(damaged), [], "the correction is idempotent");
for (const [date, statement] of Object.entries(NEWSPOLL_METHOD_LINKS)) {
  const p = data.polls.find((r) => r.pollster === "Newspoll" && r.date === date);
  const q = damaged.polls.find((r) => r.pollster === "Newspoll" && r.date === date);
  assert.equal(q.methodUrl, statement.url);
  assert.equal(p.url, q.url, `${date}: the primary Australian article URL is untouched`);
  assert.equal(p.dateStart, q.dateStart, `${date}: fieldwork start is untouched`);
  assert.equal(p.sample, q.sample, `${date}: raw sample is untouched`);
  assert.equal(p.sampleEff, q.sampleEff, `${date}: effective sample is untouched`);
  assert.equal(p.published, q.published, `${date}: publication is untouched`);
}
console.log("PASS: seven exact methodology PDF links replace stale 2023 targets; no figure, date or article link changes");
