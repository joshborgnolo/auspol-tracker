/* Pins the primaries' past terms on the model (data/vote-history-model.json,
   .build/build-vote-history.mjs): current with its inputs (data/polls.json's
   elections, cyclePolls and cyclePollBases – gen-data falls back to monthly
   averages when it is not), no share below zero, and both calibrated and
   unadjusted uncertainty bands that stop at zero.
   Run: node .build/test-vote-history-model.mjs */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { undecidedWaves, voteHistoryStamp, undInBase, undReadings } from "./past-undecided.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const D = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "polls.json"), "utf8"));
const M = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "vote-history-model.json"), "utf8"));
const input = voteHistoryStamp(D, ROOT);
assert.equal(M.input, input, "data/vote-history-model.json is stale: run node .build/build-vote-history.mjs");
assert.ok(M.terms.length >= 30, "every past term since 1943");
let pts = 0;
for (const t of M.terms) {
  assert.ok(t.a < t.b && t.year < t.src, `term ${t.year}: opening before closing`);
  for (const k of t.lanes) {
    assert.ok(t.open[k] != null && t.close[k] != null, `term ${t.year} ${k}: both counts`);
    for (const [x, v, raw, ci, n, rawCi] of t.series[k]) {
      pts++;
      assert.ok(x > t.a && x < t.b, `term ${t.year} ${k} ${x}: inside the term`);
      assert.ok(v >= 0 && raw >= 0, `term ${t.year} ${k} ${x}: no share below zero (${v})`);
      assert.ok(ci >= 0 && ci <= v + 1e-9, `term ${t.year} ${k} ${x}: the calibrated band stops at zero`);
      assert.ok(Number.isFinite(rawCi) && rawCi >= 0 && rawCi <= raw + 1e-9, `term ${t.year} ${k} ${x}: the unadjusted band is present and stops at zero`);
      assert.ok(n > 0, `term ${t.year} ${k} ${x}: the month's poll count survives the interval field`);
    }
  }
}
/* the polls whose undecided the lines take out of their figures beyond the declared
   bases (past-undecided.mjs, the dots' rule): a share printed beside the raw intentions,
   or a reading the shares fall short by. A share set aside or allocated stays as printed. */
{
  const LN = ["alp", "lnp", "grn", "onp", "oth", "dem", "dlp"], B = D.cyclePollBases || {};
  const rows = Object.entries(D.cyclePolls).filter(([k, v]) => k !== "current" && Array.isArray(v)).flatMap(([y, v]) => v.map((p) => [y, p])).filter(([, p]) => p.firm !== "Election");
  const R = undReadings(rows.map(([, p]) => p), undecidedWaves(ROOT)), got = [];
  for (const [y, p] of rows) {
    const s = LN.reduce((a, k) => a + (p[k] ?? 0), 0), b = B[y + "|" + p.firm], decl = Math.abs(s - 100) > 2 && b && b.undecided && s < 100 ? 100 - s : null;
    const u = undInBase(p, decl, R.get(p));
    if (u != null && decl == null) got.push(`${p.firm} ${p.date} ${u}`);
  }
  assert.deepEqual(got, ["Morgan 1951-03-15 6", "Morgan 1954-05-23 5", "Morgan 1960-02-15 13", "Morgan 1969-10-05 5", "Spectrum 1983-02-07 17", "Spectrum 1983-02-10 15", "AGB McNair 1990-02-17 11"],
    "the lines rebase the seven polls whose undecided sit in their printed figures, as the dots do");
  const mar51 = M.terms.find((t) => t.year === 1949).series.oth.find((r) => Math.abs(r[0] - 1951.21) < 0.02);
  assert.ok(mar51 && mar51[1] < 4, "March 1951's others no longer carry the 6% undecided of Gallup's raw table");
}
console.log(`PASS: vote history model – ${M.terms.length} past terms, ${pts} month points, none below zero, both intervals present and current with its inputs`);
