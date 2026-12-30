import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const template = fs.readFileSync(path.join(ROOT, ".build/dawn/template-polls.html"), "utf8");
const block = template.match(/const tpLeanInk=[\s\S]*?const tpCells=\(p,c\)=>\{[\s\S]*?\n\};/);
assert.ok(block, "both lean-cell builders are present");
const ctx = vm.createContext({
  BASIS: "imp", compact: { matches: false }, tpKeyOf: (c) => c, ydKeyOf: (c) => c,
  num: (v) => String(v), f1: (v) => (Math.round(v * 10) / 10).toFixed(1),
});
vm.runInContext(block[0], ctx);
vm.runInContext("globalThis.tpLeanInk = tpLeanInk; globalThis.tpCells = tpCells;", ctx);
for (const [v, party, colour] of [[0.7, "lnp", "alp"], [-0.7, "lnp", "lnp"], [-0.7, "on", "on"], [0, "lnp", "ink2"], [null, "lnp", "ink2"]]) {
  assert.equal(ctx.tpLeanInk(v, party), `var(--${colour})`, `${v} on ${party} maps to ${colour}`);
}
for (const [contest, he, colour] of [["lnp", 0.7, "alp"], ["lnp", -0.7, "lnp"], ["on", -0.7, "on"], ["lnp", 0, "ink2"], ["lnp", null, "ink2"]]) {
  const cells = ctx.tpCells({ [contest]: 51.5, yd: { [contest]: he === null ? null : [52, he] } }, contest);
  assert.ok(he === null ? cells[3].includes("–") && !cells[3].includes("<b") : cells[3].includes(`<b style="--c:var(--${colour})">`), `${contest}'s house lean ${he} is coloured ${colour}, rather than unconditionally inked`);
  assert.ok(cells[0].includes(">51.5</b>") && cells[0].includes(">48.5</b>"), "the actual two-party figures remain unchanged");
}
console.log("PASS: house lean uses the favoured party's colour, with neutral zero and unknown values and unchanged two-party figures");
