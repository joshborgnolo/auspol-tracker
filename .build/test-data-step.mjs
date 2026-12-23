/* test-data-step.mjs: gen-data.mjs lists every file in .build/data-step/ once, and each file imports
   only from ones above it in that list, so the order it is written in is the order it runs in.
   Run: node .build/test-data-step.mjs */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const HERE = import.meta.dirname, DIR = path.join(HERE, "data-step");
const entry = fs.readFileSync(path.join(HERE, "newtracker", "gen-data.mjs"), "utf8");
const order = [...entry.matchAll(/^import "\.\.\/data-step\/([\w-]+)\.mjs";/gm)].map((m) => m[1]);
const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".mjs")).map((f) => f.slice(0, -4));
assert.ok(order.length > 1, "gen-data.mjs lists the topic files");
assert.deepEqual([...order].sort(), files.sort(), "gen-data.mjs lists every file in data-step/ once");
order.forEach((name, i) => {
  const src = fs.readFileSync(path.join(DIR, name + ".mjs"), "utf8");
  for (const [, from] of src.matchAll(/from "\.\/([\w-]+)\.mjs"/g)) {
    const at = order.indexOf(from);
    assert.ok(at >= 0 && at < i, `data-step/${name}.mjs imports from ${from}.mjs, which runs after it`);
  }
});
console.log(`PASS: data-step – ${order.length} topic files, each drawing only on the ones above it`);
