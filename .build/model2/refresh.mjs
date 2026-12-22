#!/usr/bin/env node
/* refresh.mjs: re-runs the /model2/ model and rebuilds its page, after /model/'s own daily run (.build/seat-model-refresh.sh).
   All or nothing: if a run, the build or the test fails, or the lot takes over LIMIT minutes, model2/ goes back to what it was
   and this exits 1. The caller carries on either way. backtest.mjs is not part of it: past elections do not change by the day. */
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
const LIMIT = 10, tmp = mkdtempSync(join(tmpdir(), "auspol-model2-")), end = Date.now() + LIMIT * 6e4;
const step = (f, env = {}) => new Promise((ok, no) => {
  // its own process group, so running out of time stops the runs it started as well
  const c = spawn(process.execPath, [f], { stdio: "inherit", env: { ...process.env, ...env }, detached: true });
  const t = setTimeout(() => { try { process.kill(-c.pid, "SIGKILL"); } catch { /* already gone */ } }, Math.max(0, end - Date.now()));
  c.on("error", no); c.on("close", (code) => { clearTimeout(t); code === 0 ? ok() : no(new Error(`${f} exited ${code ?? "out of time"}`)); });
});
cpSync("model2", join(tmp, "model2"), { recursive: true });
let bad = null;
try {
  await step(".build/model2/run.mjs", process.env.CI ? { SMALL: "4000" } : {});
  await step(".build/model2/outside.mjs");
  await step(".build/model2/build.mjs");
  await step(".build/model2/test-model2.mjs");
} catch (e) {
  bad = e; rmSync("model2", { recursive: true, force: true }); cpSync(join(tmp, "model2"), "model2", { recursive: true });
}
rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `model2 kept as it was: ${bad.message}` : "model2 refreshed");
process.exit(bad ? 1 : 0);
