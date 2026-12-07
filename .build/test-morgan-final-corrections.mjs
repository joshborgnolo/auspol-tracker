import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyMorganFinalCorrections, correctMorganUpstream, MORGAN_FINAL_CORRECTIONS } from "./morgan-final-corrections.mjs";

const row = (bucket, date, lnp, alp, dlp, oth, tppEra) => ({ date, firm: "Morgan", lnp, alp, grn: null, onp: null, dem: null, dlp, oth, tppEra });
const fixture = () => ({ cyclePolls: {
  "1974": [row("1974", "1974-05-15", 44, 47, 4, 5, "1972")],
  "1975": [row("1975", "1975-12-06", 57, 41, 1, 1, "1974")],
  "1996": [row("1996", "1996-02-29", 43, 42, null, 12.5, null)],
  "2013": [row("2013", "2013-09-06", 45, 31.5, null, 14, null)],
} });
const D = fixture();
const changes = applyMorganFinalCorrections(D);
assert.equal(changes.length, 7);
assert.equal(changes[0].sources.length, 2);
assert.equal(changes[1].before.lnp, 57);
assert.equal(changes[1].before.dlp, 1);
assert.equal(changes.find((c) => c.target.startsWith("1984-")).restored, true, "1984's actual final wave is restored when the mirror deduper omitted it");
assert.equal(changes.find((c) => c.target.startsWith("1987-")).restored, true, "1987's actual final wave is restored independently of the previous weekend");
assert.equal(D.cyclePolls["1984"][0].tpp_alp, 56);
assert.equal(D.cyclePolls["1987"][0].tpp_alp, 52.9);
assert.equal(D.cyclePolls["1996"][0].lnp, 45, "1996's 28–29 February archive row follows Morgan's own primary table");
assert.equal(D.cyclePolls["1996"][1].date, "1996-03-01", "1996's later pre-election phone wave is restored and sorted before polling day");
assert.equal(D.cyclePolls["1996"][1].tpp_alp, 47.5);
assert.equal(D.cyclePolls["1996"][1].tpp_lnp, 52.5);

const actual = JSON.parse(readFileSync("data/polls.json", "utf8"));
for (const [target, fix] of Object.entries(MORGAN_FINAL_CORRECTIONS)) {
  const date = target.split("|")[0];
  for (const data of [D, actual]) {
    const p = data.cyclePolls[fix.bucket].find((q) => q.firm === "Morgan" && q.date === date);
    assert.equal(p.alp, fix.alp, target + " ALP");
    assert.equal(p.lnp, fix.lnp, target + " Coalition");
    assert.equal(p.dlp ?? null, fix.dlp ?? null, target + " DLP");
    assert.equal(p.oth, fix.oth, target + " residual minors");
    if (fix.grn !== undefined) assert.equal(p.grn, fix.grn, target + " Greens");
    const total = p.alp + p.lnp + (p.dem ?? 0) + (p.dlp ?? 0) + p.oth + p.grn + p.onp;
    assert.equal(total, target.startsWith("1996-02-29") ? 102 : 100, target + " source-printed total, with no minor-party double count");
  }
}
assert.equal(D.cyclePolls["2013"][0].grn, 10.5, "2013 Greens corrected to the official final table");
assert.equal(D.cyclePolls["2013"][0].tpp_alp, 46.5, "2013 uses respondent allocation as the published Morgan 2PP");
assert.equal(D.cyclePolls["2013"][0].tpp_lnp, 53.5, "2013's last-election-flows 54.5 no longer occupies the published pair");
assert.equal(D.cyclePolls["1974"][0].tpp_alp, 51.1, "1974's implied ALP share is recomputed from corrected primaries");
assert.equal(D.cyclePolls["1974"][0].tpp_lnp, 48.9);
assert.equal(D.cyclePolls["1975"][0].tpp_alp, 42.5, "1975's implied ALP share includes DLP 2 and residual minors 2");
assert.equal(D.cyclePolls["1975"][0].tpp_lnp, 57.5);
assert.deepEqual(applyMorganFinalCorrections(D), [], "correction is idempotent");
assert.deepEqual(applyMorganFinalCorrections(actual), [], "the applied data stays a no-op");

for (const [target, expected] of Object.entries(MORGAN_FINAL_CORRECTIONS)) {
  const date = target.split("|")[0];
  const c = correctMorganUpstream({ date, remote: target.split("|")[1], alp: 0, lnp: 0 });
  assert.equal(c.alp, expected.alp, target + " importer ALP override");
  assert.equal(c.lnp, expected.lnp, target + " importer Coalition override");
  assert.equal(c.rawDlp ?? null, expected.dlp ?? null);
  assert.equal(c.rawOth, expected.oth);
  assert.equal(c.oth, (expected.dlp ?? 0) + (expected.oth ?? 0), "the non-era candidate fold contains its itemised DLP once");
}
console.log("PASS: Morgan corrections and 1984/1987/1996 final-wave restoration, published/implied 2PP and importer idempotence");
