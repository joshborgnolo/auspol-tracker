/* land.sh and the pre-push guard, against a scratch origin and a stand-in for gh:
   a red run leaves main alone, a green one lands (also when main moved meanwhile),
   a change the tests don't cover skips them, a conflict stops, and a plain push to
   main is refused. */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const HERE = import.meta.dirname, root = fs.mkdtempSync(path.join(os.tmpdir(), "land-"));
const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_") && k !== "AUSPOL_WRITER"));
const env = { ...clean, GIT_CONFIG_GLOBAL: "/dev/null", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@x", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@x",
  PATH: `${root}/bin:${process.env.PATH}`, LAND_POLL: "1", LAND_LIMIT: "5", TOY: root };
const git = (cwd, ...a) => execFileSync("git", a, { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const put = (cwd, file, text) => { fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true }); fs.writeFileSync(path.join(cwd, file), text); git(cwd, "add", "-A"); git(cwd, "commit", "-qm", file); };
try {
  fs.mkdirSync(`${root}/bin`);
  // gh: `workflow run` notes the branch's commit and runs the toy's "meanwhile"; the rest answers from files
  fs.writeFileSync(`${root}/bin/gh`, `#!/usr/bin/env bash
case "$1 $2" in
  "workflow run") echo x >> "$TOY/started"; if [ -f "$TOY/meanwhile" ]; then bash "$TOY/meanwhile"; rm "$TOY/meanwhile"; fi ;;
  "run list") echo 7 ;;
  "run view") case "$*" in *--log-failed*) echo "FAILED  test-x.mjs" ;; *url*) echo https://x/7 ;; *) echo "completed $(cat "$TOY/verdict")" ;; esac ;;
esac
`, { mode: 0o755 });
  git(root, "init", "-q", "--bare", "-b", "main", "origin.git");
  git(root, "clone", "-q", "origin.git", "a"); git(root, "clone", "-q", "origin.git", "b");
  const A = `${root}/a`, B = `${root}/b`, verdict = (v) => fs.writeFileSync(`${root}/verdict`, v);
  const started = () => fs.existsSync(`${root}/started`) ? fs.readFileSync(`${root}/started`, "utf8").length / 2 : 0;
  const head = () => git(root, "--git-dir=origin.git", "rev-parse", "main"), branches = () => git(root, "--git-dir=origin.git", "branch", "--format=%(refname:short)");
  const land = () => spawnSync("bash", [".build/land.sh"], { cwd: A, env, encoding: "utf8" });
  git(A, "checkout", "-qB", "main");
  fs.mkdirSync(`${A}/.build`); fs.mkdirSync(`${A}/.githooks`);
  fs.copyFileSync(path.join(HERE, "land.sh"), `${A}/.build/land.sh`);
  fs.copyFileSync(path.join(HERE, "../.githooks/pre-push"), `${A}/.githooks/pre-push`); fs.chmodSync(`${A}/.githooks/pre-push`, 0o755);
  fs.writeFileSync(`${A}/.build/check-asset-refs.mjs`, "");
  put(A, "data/a.json", "1\n"); git(A, "push", "-q", "origin", "main"); git(A, "config", "core.hooksPath", ".githooks");
  git(B, "fetch", "-q"); git(B, "checkout", "-qB", "main", "origin/main");

  put(A, "data/a.json", "2\n");
  const before = head(), direct = spawnSync("git", ["push", "origin", "HEAD:main"], { cwd: A, env, encoding: "utf8" });
  assert.notEqual(direct.status, 0); assert.match(direct.stderr, /land\.sh/); assert.equal(head(), before, "a plain push to main is refused");

  verdict("failure");
  const red = land();
  assert.equal(red.status, 1); assert.match(red.stderr, /FAILED  test-x\.mjs/); assert.equal(head(), before, "red tests leave main alone");
  assert.equal(branches(), "main", "the land branch is cleared away");

  verdict("success");
  fs.writeFileSync(`${root}/meanwhile`, `cd "${B}" && echo bot > data/bot.json && git add -A && git commit -qm bot && git push -q origin main`);
  const green = land();
  assert.equal(green.status, 0, green.stderr); assert.equal(head(), git(A, "rev-parse", "HEAD"));
  assert.ok(git(A, "log", "--format=%s").includes("bot"), "what landed meanwhile is kept");
  assert.equal(branches(), "main");

  const n = started();
  put(A, "notes.md", "x\n"); assert.equal(land().status, 0); assert.equal(started(), n, "no tests for what tests.yml ignores");

  git(B, "pull", "-q", "--rebase", "origin", "main"); put(B, "data/a.json", "theirs\n"); git(B, "push", "-q", "origin", "main");
  put(A, "data/a.json", "mine\n");
  const clash = land(), at = head();
  assert.equal(clash.status, 1); assert.match(clash.stderr, /conflicts with main/); assert.equal(head(), at);
  assert.equal(git(A, "status", "--porcelain"), "", "the rebase is undone");

  fs.appendFileSync(`${A}/data/a.json`, "x"); assert.match(land().stderr, /commit your changes first/);
  console.log("PASS: land – only green changes reach main, and a plain push is refused");
} finally { fs.rmSync(root, { recursive: true, force: true }); }
