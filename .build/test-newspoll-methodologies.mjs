import assert from "node:assert/strict";
import fs from "node:fs";
import { NEWSPOLL_METHOD_SOURCES } from "./imports/newspoll-method-sources.mjs";
import { fieldPeriodOf, sampleEvidenceOf } from "./imports/cycle-sample-evidence.mjs";
import { backfillNewspollMethodologies } from "./imports/backfill-newspoll-methodologies.mjs";

const history = JSON.parse(fs.readFileSync("data/history-polls-2004-2025.json", "utf8"));
const facts = JSON.parse(fs.readFileSync("data/poll-wave-facts.json", "utf8"));
const research = JSON.parse(fs.readFileSync(".build/analysis/csv-fill/research/newspoll.json", "utf8"));
assert.equal(NEWSPOLL_METHOD_SOURCES.length, 62);
assert.equal(new Set(NEWSPOLL_METHOD_SOURCES.map((s) => s.end)).size, 62);

for (const source of NEWSPOLL_METHOD_SOURCES) {
  const h = history.polls.find((r) => r.house === "Newspoll" && r.end === (source.correctEnd || source.end));
  assert(h, `${source.end}: exact history match`);
  assert.equal(h.n, source.n, `${source.end}: raw sample matches its statement`);
  assert.equal(h.nEff, source.eff, `${source.end}: effective sample matches its statement and is not derived`);
  assert.ok(h.start <= h.end && h.nEff <= h.n);
  assert.equal(h.methodUrl, source.url, `${source.end}: methodology statement is linked`);
  assert.equal(h.sampleEff, undefined, `${source.end}: auxiliary effective sample is separate from the live sampleEff slot`);
  if (source.published) assert.equal(h.published, source.published);
  const method = facts.waves.find((w) => w.house === "Newspoll" && w.end === source.end && w.field === "method_url");
  assert(method, `${source.end}: source-fact methodology link present`);
  assert.equal(method.value, source.url, `${source.end}: source-fact link is the recovered statement PDF`);
  if (source.correctStart) assert.equal(h.start, source.correctStart, `${source.end}: single reviewed start correction`);
  const text = fs.readFileSync(`.build/newspoll-methodology-src/${source.end}.txt`, "utf8");
  const period = fieldPeriodOf(text), evidence = sampleEvidenceOf(text);
  const researchMethod = research.waves.find((w) => w.house === "Newspoll" && w.end === source.end && w.field === "method_url");
  assert(researchMethod, `${source.end}: CSV research retains the recovered methodology link`);
  assert.equal(researchMethod.value, source.url, `${source.end}: a research rebuild cannot restore the stale link`);
  assert.equal(researchMethod.source, source.url, `${source.end}: research cites the primary methodology statement`);
  assert(researchMethod.quote, `${source.end}: research keeps its statement quotation`);
  assert.equal(period.end, source.correctEnd || source.end);
  assert.equal(period.start, h.start, `${source.end}: fieldwork start reproduces from the cached statement text`);
  if (source.end === "2022-05-07") {
    assert.equal(evidence.sample, 1523, "May 2022 raw sample is stated by the statement");
    assert.equal(evidence.sampleEff, 1092, "May 2022 effective sample is stated, not inferred from margin of error");
    assert.equal(h.published, "2022-05-08", "article publication stays independent of the statement's 9 May publication date");
  }
}
const dec = history.polls.find((r) => r.house === "Newspoll" && r.end === "2021-12-04");
assert.equal(dec.nEff, 998, "the primary 2021 statement supersedes the prior effective sample 990");
assert.equal(dec.published, "2021-12-05", "story publication remains independent from the 6 December method publication");

assert.deepEqual(facts.waves, [...facts.waves].sort((a, b) =>
  a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field)),
"wave facts retain the shared CSV merge order");
assert.equal(fs.readFileSync("data/poll-wave-facts.json", "utf8"), JSON.stringify(facts, null, 2) + "\n",
  "wave facts retain the committed store's serialisation");

const idle = await backfillNewspollMethodologies();
assert.equal(idle.changes.length, 0, "fully applied source metadata is idempotent offline");
console.log("PASS: 62 primary method statements, exact fieldwork and both sample measures, complete URL joins and offline idempotency");
