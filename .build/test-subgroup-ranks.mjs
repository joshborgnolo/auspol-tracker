import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const template = fs.readFileSync(path.join(ROOT, ".build/dawn/template.html"), "utf8");
const body = template.match(/function ranks\(i\)\{[\s\S]*?\n\}/);
assert.ok(body, "the subgroup ranking function is available for verification");
const PK = ["grn", "lnp", "alp", "onp", "oth"];
const ctx = vm.createContext({ PK, GX: [0, 1, 2], heroGroup: "Retired", DATA: { rank: [] }, readingAt(group, x) {
  assert.equal(group, "Retired");
  return ctx.model[x];
} });
ctx.model = {
  1: {
    val: { grn: 30, lnp: 20, alp: 20, onp: 15, oth: 5 },
    ci: { grn: 3, lnp: 7, alp: 5, onp: 6, oth: 4 },
  },
  2: {
    val: { grn: 30, lnp: 10, alp: 5, onp: 2, oth: 1 },
    ci: { grn: 0.5, lnp: 0.5, alp: 0.5, onp: 0.5, oth: 0.5 },
  },
};
vm.runInContext(body[0], ctx);
const ranked = ctx.ranks(1);
assert.deepEqual(Object.values(ranked).map((p) => p.r), [1, 1, 1, 1, 1], "uncertain subsequent parties retain rank 1 rather than count as confirmed lead gains");
assert.equal(ranked.grn.eq, false, "a first-place rank alone never carries an equals prefix");
for (const k of ["lnp", "alp", "onp", "oth"]) assert.equal(ranked[k].eq, true, `${k}: an overlapping confidence interval preserves the tie`);
const confident = ctx.ranks(2);
assert.deepEqual(Object.values(confident).map((p) => p.r), [1, 2, 3, 4, 4], "clear interval-separated leaders advance, but adjacent parties with overlapping intervals remain tied");
assert.ok(Object.values(confident).slice(0, 4).every((p) => !p.eq), "distinct interval-separated leads use plain numeric ranks");
assert.ok(confident.oth.eq, "the last party's share isn't confidently lower than the one above it");
ctx.model = { 1: { val: { grn: 25, lnp: 25, alp: 20, onp: 15, oth: 5 }, ci: { grn: 5, lnp: 5, alp: 5, onp: 5, oth: 4 } } };
const equalShares = ctx.ranks(1);
assert.ok(!equalShares.grn.eq && equalShares.lnp.eq && equalShares.grn.r === 1 && equalShares.lnp.r === 1, "the lower of two equal top shares gets =1, rather than advancing to rank 2 by list order");
console.log("PASS: subgroup ranks use estimated leads against one another's 95% intervals, with = ties retained where lead confidence is below 97.5%");
