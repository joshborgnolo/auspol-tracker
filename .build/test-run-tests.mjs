/* test-run-tests.mjs – `npm test` itself: it goes on past a failure and a hang,
   says at the end what failed, and notices a test nobody listed. */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { gist, listProblems, parseList, pick, scripts } from "./run-tests.mjs";

const list = parseList("# note\na.mjs --tree HEAD\n\ntest-b.mjs\nskip test-c.mjs  # needs the Mac\n");
assert.deepEqual(list, { run: [{ file: "a.mjs", args: ["--tree", "HEAD"], name: "a.mjs --tree HEAD", area: "" }, { file: "test-b.mjs", args: [], name: "test-b.mjs", area: "" }], skip: [{ file: "test-c.mjs", why: "needs the Mac" }], areas: [] });
assert.deepEqual(listProblems(list, ["a.mjs", "test-b.mjs", "test-c.mjs", "helper.mjs"]), []);
assert.equal(listProblems(list, ["a.mjs", "test-b.mjs", "test-c.mjs", "sub/test-new.mjs"]).length, 1, "an unlisted test is a problem");
assert.equal(listProblems(list, ["a.mjs", "test-c.mjs"]).length, 1, "a line with no file is a problem");
assert.equal(listProblems(parseList("test-b.mjs\ntest-b.mjs\nskip test-c.mjs"), ["test-b.mjs", "test-c.mjs"]).length, 2, "a repeat, and a skip with no reason");
assert.equal(gist("noise\n    at x\nAssertionError [ERR]: the reason\nmore"), "AssertionError [ERR]: the reason");

const byArea = parseList("[map]  # the map\ntest-sea.mjs\n[mood]\ntest-map-mood.mjs\ntest-b.mjs\n");
assert.deepEqual(byArea.areas, ["map", "mood"]);
assert.deepEqual(pick(byArea.run, ["map"]).map((t) => t.name), ["test-sea.mjs", "test-map-mood.mjs"], "a word is an area or part of a name");
assert.deepEqual(pick(byArea.run, ["area:map"]).map((t) => t.name), ["test-sea.mjs"], "area: is the area alone");
assert.equal(pick(byArea.run, []).length, 3);
assert.equal(listProblems(parseList("test-a.mjs\n[map]\n[mood]\ntest-b.mjs"), ["test-a.mjs", "test-b.mjs"]).length, 2, "an empty area, and a test in none");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "run-tests-"));
try {
  const put = (f, s) => fs.writeFileSync(path.join(dir, f), s);
  put("test-one.mjs", "console.log('one ran')"); put("test-two.mjs", "throw new Error('two broke')");
  put("test-hang.mjs", "setInterval(() => {}, 1000)"); put("test-last.mjs", "console.log('last ran')"); put("test-stray.mjs", "");
  put("tests.txt", "test-one.mjs\ntest-two.mjs\ntest-hang.mjs\ntest-last.mjs\n");
  const run = (...a) => spawnSync(process.execPath, [path.join(import.meta.dirname, "run-tests.mjs"), ...a],
    { encoding: "utf8", env: { ...process.env, TEST_LIST: path.join(dir, "tests.txt"), TEST_LIMIT_MIN: "0.02", GITHUB_ACTIONS: "", GITHUB_STEP_SUMMARY: "" } });
  const all = run();
  assert.equal(all.status, 1);
  assert.match(all.stdout, /last ran/, "the tests after a failure still run");
  assert.match(all.stdout, /2 passed, 3 failed/);
  assert.match(all.stdout, /FAILED {2}test-two\.mjs \(exit 1\): Error: two broke/);
  assert.match(all.stdout, /FAILED {2}test-hang\.mjs \(stopped after/);
  assert.match(all.stdout, /test-stray\.mjs is not in/);
  const some = run("one", "last");
  assert.equal(some.status, 0); assert.match(some.stdout, /2 passed, 0 failed/);
  assert.equal(run("nothing-like-this").status, 1);
  assert.match(run("area:nowhere", "one").stderr, /has no area:nowhere/, "a mistyped area is an error, not a shorter run");
} finally { fs.rmSync(dir, { recursive: true, force: true }); }

/* the real list matches the folder, and between them the workflow's jobs run every area once */
const real = parseList(fs.readFileSync(path.join(import.meta.dirname, "tests.txt"), "utf8"));
assert.deepEqual(listProblems(real, scripts(import.meta.dirname)), []);
for (const name of ["tests.yml", "factory-check.yml"]) {
  const flow = fs.readFileSync(path.join(import.meta.dirname, "../.github/workflows", name), "utf8");
  const jobs = JSON.parse(/'(\["polls [^']*\])'/.exec(flow)[1]);
  assert.deepEqual(jobs.flatMap((j) => j.split(" ")).sort(), real.areas.filter((a) => a !== "build").sort(), `${name} runs every area of tests.txt once`);
}
console.log("PASS: run-tests – every listed test runs, failures and hangs are listed at the end, an unlisted test is caught");
