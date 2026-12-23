/* test-steady-json.mjs – generated files carry no figure past nine significant
   digits, so the Mac and the cloud write the same ones (steady-json.mjs).
   A new page that writes a raw figure fails here, not as a dozen stray changes
   in someone else's commit. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { steady } from "./steady-json.mjs";
import { PAGE_DESC } from "./dawn/build.mjs";

assert.equal(steady({ a: 0.1 + 0.2, b: 19.74107157477188, c: 1234567890123, d: null, e: "0.12345678901234", f: [NaN, -0.000012345678912] }),
  '{"a":0.3,"b":19.7410716,"c":1234567890123,"d":null,"e":"0.12345678901234","f":[null,-0.0000123456789]}');
/* the same sum done two ways differs in its last digit, as two machines' exp() does */
assert.equal(steady(47.70476241372218), steady(47.704762413722186));
assert.equal(steady({ a: 1.23456789012 }, { space: 2 }), '{\n  "a": 1.23456789\n}');

const ROOT = path.resolve(import.meta.dirname, ".."), A = ".build/newtracker/assets/";
const files = [...fs.readdirSync(path.join(ROOT, A)).filter((f) => /^(?:dawn-.*|cycle-source|group-history|issues-history|oneoffs-source)\.json$|^9f09dca2-.*\.js$/.test(f)).map((f) => A + f),
  "data/demographic-loss-rankings.json", ...Object.keys(PAGE_DESC).map((d) => path.posix.join(d, "index.html"))];
/* a figure standing as a JSON value; a run of digits inside a string or a path is none of ours */
const FIGURE = /(?<=[:,[]\s?)-?\d+\.\d+(?:e[-+]?\d+)?(?=\s*[,\]}])/g;
const sig = (s) => s.replace(/e.*/, "").replace(/[-.]/g, "").replace(/^0+/, "").length;
/* a page's data blocks; its scripts may hold a constant to as many places as they need */
const data = (f) => { const s = fs.readFileSync(path.join(ROOT, f), "utf8"); return f.endsWith(".html") ? [...s.matchAll(/<script\b[^>]*application\/json[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n") : s; };
let seen = 0;
for (const f of files) {
  const long = (data(f).match(FIGURE) || []).filter((s) => { seen++; return sig(s) > 9; });
  assert.deepEqual(long.slice(0, 3), [], `${f}: ${long.length} figures past nine digits – write them with steady() (.build/steady-json.mjs)`);
}
assert.ok(files.length > 30 && seen > 300000, "the check reads the site's real files");
console.log(`PASS: steady figures – ${seen} in ${files.length} generated files, none past nine digits`);
