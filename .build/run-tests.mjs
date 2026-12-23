/* run-tests.mjs – `npm test`. Runs every line of tests.txt to the end, whatever
   fails on the way, then lists the failures and the slowest tests.

   The suite used to be one `a && b && c …` line in package.json: the first
   failure hid every later one, a red run said nothing about the other 250
   tests, and two sessions adding a test each always conflicted on that line.

     npm test                   the whole list
     npm test -- issues map     the issues and map areas, and tests with either word in their names
     npm test -- area:map       the map area alone */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "..");
const LIMIT_MIN = Number(process.env.TEST_LIMIT_MIN) || 8;   // one hung browser must not take the whole run with it

export function parseList(text) {
  const run = [], skip = [], areas = [];
  for (const line of text.split("\n")) {
    const [body, ...why] = line.split("#"), words = body.trim().split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    const head = /^\[([a-z]+)\]$/.exec(words[0]);
    if (head) { areas.push(head[1]); continue; }
    if (words[0] === "skip") skip.push({ file: words[1], why: why.join("#").trim() });
    else run.push({ file: words[0], args: words.slice(1), name: words.join(" "), area: areas.at(-1) || "" });
  }
  return { run, skip, areas };
}

/* a bare word is an area or part of a test's name; area:map is the area and nothing else */
export const pick = (run, words) => !words.length ? run : run.filter((t) => words.some((w) => w.startsWith("area:") ? t.area === w.slice(5) : t.area === w || t.name.includes(w)));

/* a list that has drifted from the folder: tests in neither part, lines with no file, repeats, skips with no reason */
export function listProblems({ run, skip, areas = [] }, files) {
  const listed = new Set([...run, ...skip].map((t) => t.file)), have = new Set(files), names = run.map((t) => t.name);
  return [
    ...files.filter((f) => /(?:^|\/)test-[^/]*\.mjs$/.test(f) && !listed.has(f)).map((f) => `${f} is not in .build/tests.txt: add it, or a "skip" line saying why`),
    ...[...listed].filter((f) => !have.has(f)).map((f) => `.build/tests.txt names ${f}, which doesn't exist`),
    ...areas.filter((a, i) => areas.indexOf(a) !== i || !run.some((t) => t.area === a)).map((a) => `.build/tests.txt has [${a}] twice, or with nothing under it`),
    ...(areas.length ? run.filter((t) => !t.area) : []).map((t) => `.build/tests.txt runs ${t.name} above the first [area]`),
    ...names.filter((n, i) => names.indexOf(n) !== i).map((n) => `.build/tests.txt runs ${n} twice`),
    ...skip.filter((t) => !t.why || run.some((r) => r.file === t.file)).map((t) => `.build/tests.txt skips ${t.file} without a reason, or runs it too`),
  ];
}

export function scripts(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!/^(?:src|cache|node_modules|vendor|logs|out|\.transpile-cache)$|-src$/.test(e.name)) scripts(path.join(dir, e.name), base, out); }
    else if (e.name.endsWith(".mjs")) out.push(path.relative(base, path.join(dir, e.name)).split(path.sep).join("/"));
  }
  return out;
}

function runOne(t, dir) {
  return new Promise((resolve) => {
    const began = Date.now(), child = spawn(process.execPath, [path.join(dir, t.file), ...t.args], { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], detached: true });
    let out = "", late = false;
    const kill = () => { try { process.kill(-child.pid, "SIGKILL"); } catch {} };
    const clock = setTimeout(() => { late = true; kill(); }, LIMIT_MIN * 60000);
    for (const s of [child.stdout, child.stderr]) s.setEncoding("utf8").on("data", (d) => { out += d; });
    current = kill;
    child.on("close", (code) => { clearTimeout(clock); current = null; resolve({ ...t, ok: code === 0 && !late, out, sec: (Date.now() - began) / 1000, why: late ? `stopped after ${LIMIT_MIN} minutes` : `exit ${code}` }); });
  });
}
let current = null;

/* the line of a failure's output worth repeating at the end */
export const gist = (out) => {
  const lines = out.split("\n").map((l) => l.trim()).filter(Boolean);
  return (lines.find((l) => /^(?:\w*Error\b|FAIL\b|✗|ERRORS?\b)/.test(l)) || lines.at(-1) || "no output").slice(0, 200);
};

function report(done, planned, stopped) {
  const bad = done.filter((r) => !r.ok), left = planned - done.length;
  const slow = [...done].sort((a, b) => b.sec - a.sec).slice(0, 5);
  const text = [`${done.length - bad.length} passed, ${bad.length} failed${left ? `, ${left} not reached${stopped ? ` (${stopped})` : ""}` : ""}`,
    ...bad.map((r) => `FAILED  ${r.name} (${r.why}): ${gist(r.out)}`),
    `slowest: ${slow.map((r) => `${r.name} ${r.sec.toFixed(0)}s`).join(", ")}`];
  console.log("\n==== test summary ====\n" + text.join("\n"));
  if (process.env.GITHUB_ACTIONS) for (const r of bad) console.log(`::error title=${r.name}::${gist(r.out).replaceAll("%", "%25")}`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text.map((l) => "- " + l).join("\n") + "\n");
  return bad.length || left ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const listFile = process.env.TEST_LIST || path.join(HERE, "tests.txt"), dir = path.dirname(listFile);
  const list = parseList(fs.readFileSync(listFile, "utf8")), words = process.argv.slice(2);
  const todo = pick(list.run, words), done = [];
  const lost = words.filter((w) => w.startsWith("area:") && !list.areas.includes(w.slice(5)));
  if (lost.length) { console.error(`tests.txt has no ${lost.join(", ")}; its areas are ${list.areas.join(", ")}`); process.exit(1); }
  if (!todo.length) { console.error(`no test in tests.txt matches ${words.join(" ")}`); process.exit(1); }
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { current?.(); report(done, todo.length, "the run was stopped"); process.exit(1); });
  const drift = words.length ? [] : listProblems(list, scripts(dir));
  if (drift.length) { console.log(drift.join("\n")); done.push({ name: "the test list", ok: false, out: drift[0], sec: 0, why: "out of date" }); }
  for (const [i, t] of todo.entries()) {
    const r = await runOne(t, dir);
    done.push(r);
    console.log(`\n---- ${i + 1}/${todo.length} ${t.name} · ${r.ok ? "ok" : "FAILED, " + r.why} · ${r.sec.toFixed(1)}s\n${r.out.trimEnd()}`);
  }
  process.exit(report(done, todo.length + (drift.length ? 1 : 0)));
}
