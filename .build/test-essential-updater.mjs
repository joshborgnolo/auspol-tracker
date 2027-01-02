import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/* Exercises the wrapper's sidecar-only publication with every external
   command stubbed: no network, repository, build or push side effects. */
const repo = new URL("..", import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), "essential-updater-"));
try {
  mkdirSync(join(tmp, ".build", "newtracker", "assets"), { recursive: true });
  mkdirSync(join(tmp, "data"), { recursive: true });
  mkdirSync(join(tmp, "bin"), { recursive: true });
  cpSync(join(repo, ".build/essential-updater.sh"), join(tmp, ".build/essential-updater.sh"));
  for (const file of ["essential-report.csv", "polls.json", "essential-direction-groups.json", "essential-one-offs.json"])
    writeFileSync(join(tmp, "data", file), "");
  writeFileSync(join(tmp, ".build/newtracker/assets/oneoffs-source.json"), "{}\n");
  writeFileSync(join(tmp, ".build/git-push-main.sh"), `
acquire_slot_lock() { :; }
freshness_sync() { :; }
refresh_site() { echo refresh_site >> "$TRACE"; }
push_main() { echo "push_main $1" >> "$TRACE"; }
warn_check() { :; }
SITE_FILES=("data/polls.json")
`);

  writeFileSync(join(tmp, "bin/git"), `#!/bin/bash
printf 'git %s\\n' "$*" >> "$TRACE"
case " $* " in
  *" status --porcelain "*) [ "$TEST_ONEOFF" = 1 ] && echo modified ;;
esac
`);
  writeFileSync(join(tmp, "bin/node"), `#!/bin/bash
case "$1" in
  .build/extract-essential-report.mjs)
    echo ESSENTIAL_STATUS '{"changed":false}' ;;
  .build/extract-essential-direction.mjs)
    v=false; [ "$TEST_DIRECTION" = 1 ] && v=true
    echo ESS_DIR_STATUS "{\\"changed\\":$v}" ;;
  .build/essential-oneoffs.mjs)
    echo one-offs complete ;;
  .build/essential-confirm-skip.mjs)
    exit 0 ;;
  -e)
    exit 1 ;;
  *)
    exit 0 ;;
esac
`);
  for (const name of ["git", "node"]) chmodSync(join(tmp, "bin", name), 0o755);

  for (const [direction, oneoff, expectedMessage] of [
    [0, 0, ""],
    [1, 0, "Update Essential mood breakdowns"],
    [0, 1, "Update Essential public-opinion one-offs"],
    [1, 1, "Update Essential mood breakdowns and public-opinion one-offs"],
  ]) {
    const trace = join(tmp, `trace-${direction}-${oneoff}`);
    writeFileSync(trace, "");
    const output = execFileSync("bash", [".build/essential-updater.sh"], {
      cwd: tmp,
      encoding: "utf8",
      env: { ...process.env, PATH: `${join(tmp, "bin")}:${process.env.PATH}`,
        TRACE: trace, TEST_DIRECTION: String(direction), TEST_ONEOFF: String(oneoff) },
    });
    const log = readFileSync(trace, "utf8");
    const count = (needle) => log.split("\n").filter((line) => line.includes(needle)).length;
    const publishes = direction || oneoff ? 1 : 0;
    assert.equal(count("refresh_site"), publishes, `${direction}/${oneoff}: refresh count; ${output}`);
    assert.equal(count("git commit"), publishes, `${direction}/${oneoff}: commit count`);
    assert.equal(count("push_main"), publishes, `${direction}/${oneoff}: push count`);
    if (expectedMessage) assert.equal(count(`push_main ${expectedMessage}`), 1, log);
    if (oneoff) assert.equal(count("--porcelain"), 1, "one-off movement check should run once");
  }
  console.log("PASS essential updater: quiet runs do not publish; either or both sidecars publish once");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
