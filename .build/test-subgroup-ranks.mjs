import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { primaryRank } from "./newtracker/primary-model.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PK = ["alp", "lnp", "grn", "onp", "oth"];
const mean = (a) => a.reduce((sum, value) => sum + value, 0) / a.length;
const pairedChance = (cols, a, b) => {
  let ahead = 0;
  for (let i = 0; i < cols[a].length; i++) if (cols[a][i] > cols[b][i]) ahead++;
  return Math.round(100 * ahead / cols[a].length) / 100;
};

const cols = PK.map(() => new Float64Array(400));
for (let i = 0; i < 400; i++) {
  cols[0][i] = 26.3;
  cols[1][i] = 16.2;
  cols[2][i] = i < 389 ? 34.2 : 20;
  cols[3][i] = 12.5;
  cols[4][i] = 10.9;
}
const tied = primaryRank(cols.map(mean), (a, b) => pairedChance(cols, a, b));
assert.equal(tied[PK.indexOf("grn")], -1, "a leader whose party runs ahead in fewer than 97.5% of the model draws is marked tied");
assert.equal(tied[PK.indexOf("alp")], -1, "the other member of the tied pair has the same signed rank");
assert.equal(tied[PK.indexOf("lnp")], 3, "the next party follows the tied group by group length, exactly as in the national ranking");
assert.equal(tied[PK.indexOf("onp")], 4, "ties are compared against their group leader, not the immediately preceding party");

for (let i = 0; i < 400; i++) cols[2][i] = 34.2;
const clear = primaryRank(cols.map(mean), (a, b) => pairedChance(cols, a, b));
assert.deepEqual(clear, [2, 3, 1, 4, 5], "clear paired-draw leads give ordinary unsigned ranks");

const template = fs.readFileSync(path.join(ROOT, ".build/dawn/template.html"), "utf8");
const body = template.match(/function ranks\(i\)\{[\s\S]*?\n\}/);
assert.ok(body, "the header's ranking function is available");
const groups = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/dawn-groups.json"), "utf8"));
const genZ = groups.tabs.flatMap((tab) => tab.sets.flatMap((set) => set.groups)).find((group) => group.label === "Gen Z");
assert.ok(genZ, "the Gen Z group exists in the model data");
assert.equal(genZ.ranksNow.length, PK.length, "the live subgroup has a rank for every displayed party");
assert.equal(genZ.monthly.length, genZ.ranks.length, "each displayed subgroup month has a paired-draw rank behind it");

const ctx = vm.createContext({
  PK,
  LAST: 0,
  GX: [0],
  ELX: 0,
  GIDX: { "Gen Z": genZ, Retired: { ranksNow: [-1, 3, -1, -3, -3] } },
  DATA: { rank: [[-1, 2, 3, -4, 5]] },
  heroGroup: "Gen Z",
});
vm.runInContext(body[0], ctx);
const actual = ctx.ranks(0);
for (let j = 0; j < PK.length; j++) {
  assert.equal(actual[PK[j]].r, Math.abs(genZ.ranksNow[j]), `${PK[j]}: the live rank is the group model's, not an interval approximation`);
  assert.equal(actual[PK[j]].eq, genZ.ranksNow[j] < 0, `${PK[j]}: the live tie marker preserves the model's signed rank, including a tied first-listed party`);
}
ctx.heroGroup = "Retired";
const tiedExample = ctx.ranks(0);
assert.ok(tiedExample.grn.eq && tiedExample.alp.eq, "both members of the tied Greens–Labor example display =1, even with Greens first: " + JSON.stringify(tiedExample));
assert.ok(!tiedExample.lnp.eq && tiedExample.onp.eq && tiedExample.oth.eq, "each tie group's members retain its signed rank");
ctx.heroGroup = "";
assert.ok(ctx.ranks(0).alp.eq, "the all-voters view uses its own existing signed rank, including a tied leader");
console.log("PASS: shared paired-draw primary ranking, subgroup metadata and equal markers on leading and following parties");
console.log("Gen Z model ranks, party order " + PK.join(", ") + ":", genZ.ranksNow);
