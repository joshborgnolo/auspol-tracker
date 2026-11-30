/* .build/abs-releases.mjs: reading the ABS pages' coming releases, and the file on disk */
import assert from "node:assert/strict";
import fs from "node:fs";
import { PUBLICATIONS, nextReleases } from "./abs-releases.mjs";

const li = (d, t) => `<li class="list-item future-release"><span class="list-item-inner">Next Release ${d}<br><span class="future-release">${t}</span></span></li>`;
assert.deepEqual(nextReleases(li("8/12/2026", "Approvals, October 2026") + li("1/12/2026", "Approvals, October 2026") + li("11/01/2027", "Approvals, November 2026")),
  [{ date: "2026-12-01", title: "Approvals, October 2026" }, { date: "2027-01-11", title: "Approvals, November 2026" }],
  "soonest first, one date a period");
assert.deepEqual(nextReleases("<p>Next Release to be advised</p>"), [], "no date, no release");
assert.throws(() => nextReleases(li("31/02/2027", "X")), /not a date/);
const file = JSON.parse(fs.readFileSync(new URL("../data/abs-releases.json", import.meta.url), "utf8"));
assert.deepEqual(file.publications.map((p) => p.id), PUBLICATIONS.map((p) => p.id), "every publication on file");
for (const p of file.publications) assert.ok(p.releases.length && p.releases.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.title), p.id + " has dated releases");
console.log("PASS: ABS release dates");
