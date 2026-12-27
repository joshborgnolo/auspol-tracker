import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { bodyCheck, run } from "./resolve-quarterly-year-review.mjs";

const text = [
  "starting with a preferred-PM rating of 31 per cent in the March 2026 quarter poll – four points behind Albanese",
  "In the June quarter, Taylor was one percentage point ahead of Albanese, leading 33-32 as preferred prime minister, but with 36 per cent of voters undecided.",
  "in the September quarter, only 20 per cent of Australians wanted him to be prime minister, while Hanson was the preferred leader of Australia for 26 per cent of respondents",
  "By the December quarter, as Labor's economic woes increased, Taylor recovered 4 percentage points to end the year on 24 per cent.",
].join(" ");
assert.equal(bodyCheck(text), undefined);
assert.throws(() => bodyCheck(text.replace("33-32", "34-31")), /year-review evidence phrase missing/);
console.log("1. all three year-review evidence snippets are required: OK");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "resolve-year-review-test-"));
const pollsPath = path.join(dir, "polls.json"), outPath = path.join(dir, "quarterly.json");
const originalPolls = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
originalPolls.polls = originalPolls.polls.filter((p) => p.pollster !== "Resolve (pooled)" || p.date === "2026-12-05");
originalPolls.ppm = originalPolls.ppm.filter((p) => p.firm !== "Resolve (pooled)" || p.date === "2026-12-05");
fs.writeFileSync(pollsPath, JSON.stringify(originalPolls));
const originalStore = JSON.parse(fs.readFileSync("data/resolve-quarterly.json", "utf8"));
originalStore.waves = originalStore.waves.filter((w) => w.date === "2026-12-05");
fs.writeFileSync(outPath, JSON.stringify(originalStore));
const ctx = { pollsPath, outPath, fetchText: async () => text };
const first = await run(ctx);
assert.equal(first.changed, true);
assert.deepEqual(first.waves, ["2026-q1", "2026-q2", "2026-q3"]);
const doc = JSON.parse(fs.readFileSync(pollsPath, "utf8"));
const store = JSON.parse(fs.readFileSync(outPath, "utf8"));
assert.equal(doc.polls.filter((p) => p.pollster === "Resolve (pooled)").length, 4);
assert.equal(doc.ppm.filter((p) => p.firm === "Resolve (pooled)").length, 4);
assert.equal(store.waves.length, 4);
const q1 = store.waves.find((w) => w.id === "2026-q1");
assert.equal(q1.dateStart, "2026-01-12");
assert.equal(q1.date, "2026-03-14");
assert.equal(q1.sample, 5400);
assert.equal(q1.moe, 1.3);
assert.equal(q1.parts.reduce((n, p) => n + p.sample, 0), 5403);
assert.equal(q1.total.alp, null);
assert.equal(q1.total.lnp, 23);
assert.equal(q1.total.grn, null);
assert.equal(q1.total.onp, null);
assert.equal(q1.preferredPm.alb, null);
assert.equal(q1.preferredPm.opp, 31);
assert.equal(q1.proseCuts.gender.Women.lnp, 22);
assert.equal(q1.proseCuts.gender.Women.alp, undefined);
const q2 = store.waves.find((w) => w.id === "2026-q2");
assert.equal(q2.dateStart, "2026-04-13");
assert.equal(q2.date, "2026-06-13");
assert.equal(q2.parts.reduce((n, p) => n + p.sample, 0), 5408);
assert.deepEqual(q2.total, { alp: null, lnp: null, onp: null, grn: null, ind: null, oth: null });
assert.equal(q2.preferredPm.alb, 32);
assert.equal(q2.preferredPm.opp, 33);
assert.equal(q2.preferredPm.han, null);
assert.equal(q2.preferredPm.und, 36);
const q3 = store.waves.find((w) => w.id === "2026-q3");
assert.equal(q3.dateStart, "2026-07-06");
assert.equal(q3.date, "2026-09-12");
assert.equal(q3.parts.reduce((n, p) => n + p.sample, 0), 6758);
assert.equal(q3.preferredPm.alb, null);
assert.equal(q3.preferredPm.opp, 20);
assert.equal(q3.preferredPm.han, 26);
assert.equal(store.waves.find((w) => w.date === "2026-12-05").preferredPm.han, null);
assert.equal(await run(ctx).then((r) => r.changed), false);
fs.rmSync(dir, { recursive: true, force: true });
console.log("2. quarter records, exact component spans, null fidelity and idempotence: OK");
