/* Invariants across .github/workflows/ that have each broken something
   before, checked from the files themselves (no YAML library: the shapes
   checked are simple, and a parse that stops matching fails loudly).

   1. runs-on is pinned (ubuntu-24.04), never a moving label — ubuntu-latest
      moves to Ubuntu 26 from 2026-10-19. poll-agent.yml's update job takes
      its runner from the `runner` input (2026-10-05: RedBridge's AFR chart
      needs macOS for Vision OCR), so that input must default to
      ubuntu-24.04 and every caller's `runner:` must be a pinned label too.
   2. every third-party action is pinned to a full commit SHA.
   3. the reusable-workflow permissions CEILING: every caller of
      poll-agent.yml grants at least what each of poll-agent's jobs asks
      for. A one-sided widening makes every caller an invalid workflow at
      its next trigger (0c3a2ba, 2026-09-06: all eight pipelines, "Startup
      failure").
   4. agent-repair's watch list and schedule-tune's trigger list name real
      workflows, and every updater with a tuned cron block retriggers the
      tuner when it lands a wave (news24-update was missing until
      2026-09-25, so its block only moved weekly), unless the caller
      declares `# schedule-tune: weekly only`.
   5. a step that calls push_main commits first: push_main pushes commits, and
      coverage-check's step staged its files and never committed them, so a new
      official reading was dropped on a green run or, when main had moved,
      failed the run (20-23 Dec 2026).
   Run: node .build/test-workflows.mjs */
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";

const DIR = ".github/workflows";
const files = readdirSync(DIR).filter((f) => f.endsWith(".yml")).sort();
const text = Object.fromEntries(files.map((f) => [f, readFileSync(`${DIR}/${f}`, "utf8")]));
const nameOf = (t) => /^name:\s*(.+?)\s*$/m.exec(t)?.[1];

// ---- 1 + 2 -----------------------------------------------------------------------
const PINNED_RUNNERS = ["ubuntu-24.04", "macos-15"];
for (const f of files) {
  for (const m of text[f].matchAll(/^\s*runs-on:\s*(.+?)\s*$/gm)) {
    if (f === "poll-agent.yml" && m[1] === "${{ inputs.runner }}") continue; // checked below
    // The ANUpoll confidence job shares AFR's pinned macOS Vision tool.
    if (f === "coverage-check.yml" && m[1] === "macos-15" && text[f].includes("extract-anupoll-trust.mjs")) continue;
    assert.equal(m[1], "ubuntu-24.04", `${f}: runs-on ${m[1]} — pin the image`);
  }
  for (const m of text[f].matchAll(/^\s*runner:\s*([^\s#]+)\s*$/gm))
    assert.ok(PINNED_RUNNERS.includes(m[1]), `${f}: runner ${m[1]} — pin the image (${PINNED_RUNNERS.join(" / ")})`);
  for (const m of text[f].matchAll(/^\s*(?:-\s*)?uses:\s*([^\s#]+)/gm)) {
    const ref = m[1];
    if (ref.startsWith("./")) continue; // a reusable workflow in this repo
    assert.match(ref, /^[\w.-]+\/[\w.-]+(?:\/[\w./-]+)?@[0-9a-f]{40}$/, `${f}: ${ref} is not pinned to a commit SHA`);
  }
}

{
  const pa = text["poll-agent.yml"];
  const inp = /\n\s{6}runner:\n([\s\S]*?)(?=\n\s{6}\w[\w-]*:\n|\njobs:)/.exec(pa);
  assert.ok(inp, "poll-agent.yml: no `runner` input");
  assert.match(inp[1], /default:\s*'ubuntu-24\.04'/, "poll-agent.yml: the `runner` input must default to ubuntu-24.04");
}

// ---- 3: the permissions ceiling ----------------------------------------------------
const LEVEL = { none: 0, read: 1, write: 2 };
// every `permissions:` mapping whose key line sits at `indent` spaces
function permsAll(t, indent) {
  const pad = " ".repeat(indent);
  const re = new RegExp(`^${pad}permissions:[ \\t]*(\\{\\})?[ \\t]*(?:#.*)?\\n((?:${pad}  [a-z-]+:.*\\n)*)`, "gm");
  return [...t.matchAll(re)].map((m) => m[1] ? {} :
    Object.fromEntries([...m[2].matchAll(/^\s+([a-z-]+):\s*([a-z]+)/gm)].map((x) => [x[1], x[2]])));
}
const permsAt = (t, indent) => permsAll(t, indent)[0] ?? null;
const agent = text["poll-agent.yml"];
// every job in poll-agent.yml (the backup gate `clock`, then `update`) —
// the ceiling applies to each; take the widest ask per scope
const asked = {};
for (const job of permsAll(agent, 4))
  for (const [scope, level] of Object.entries(job))
    if ((LEVEL[level] ?? 0) > (LEVEL[asked[scope]] ?? -1)) asked[scope] = level;
assert.ok(asked.contents === "write", "poll-agent.yml's update job declares contents: write");
assert.ok(permsAll(agent, 4).length >= 2, "poll-agent.yml's jobs each declare their permissions");
const callers = files.filter((f) => /^\s+uses: \.\/\.github\/workflows\/poll-agent\.yml/m.test(text[f]));
assert.ok(callers.length >= 12, `every house calls poll-agent.yml (found ${callers.length})`);
for (const f of callers) {
  const granted = permsAt(text[f], 0);
  assert.ok(granted, `${f}: no top-level permissions block`);
  for (const [scope, level] of Object.entries(asked))
    assert.ok((LEVEL[granted[scope]] ?? 0) >= LEVEL[level],
      `${f} grants ${scope}: ${granted[scope] ?? "none"}, but poll-agent.yml's job asks for ${level} — every caller would fail to start`);
}

const lifeWorkflow = text["coverage-check.yml"];
const lifeJob = lifeWorkflow.slice(lifeWorkflow.indexOf("  refresh-life:"), lifeWorkflow.indexOf("\n  blind:"));
assert.ok(lifeJob.includes("extract-abs-life-satisfaction.mjs"), "the coverage workflow refreshes GSS data");
assert.ok(lifeJob.includes("extract-anupoll-life-satisfaction.mjs"), "the coverage workflow also discovers ANUpoll releases");
assert.ok(lifeJob.includes("extract-anupoll-trust.mjs"), "the workflow carries confidence from the figure as well as the life-satisfaction mean");
assert.ok(lifeJob.includes("steps.anu-trust.outputs.changed == 'true' && steps.anu-trust.outputs.code == '0'"), "only a validated figure and its CI can publish");
assert.ok(lifeJob.includes("extract-oecd-trust.mjs"), "OECD global averages have their own annual reader");
assert.ok(lifeJob.includes("steps.oecd-trust.outputs.changed == 'true' && steps.oecd-trust.outputs.code == '0'"), "OECD global rows publish only from a validated later cohort");
assert.ok(lifeJob.includes("steps.oecd-trust.outputs.code != '0'") && lifeJob.includes("oecd-trust-detail.txt"), "a failed OECD source raises a report, not a silent empty line");
assert.ok(lifeJob.includes("data/trust-government.json") && lifeJob.includes(".build/anupoll-trust-src"), "the trust datum and its figure proof are committed together");
assert.ok(lifeJob.includes("runs-on: macos-15") && lifeJob.includes("command -v pdftotext") && lifeJob.includes("Read confidence in government from ANUpoll Figure 9"), "the confidence job has its renderer and a scoped output status");
assert.ok(lifeJob.includes("steps.anu-life.outputs.changed == 'true'") && lifeJob.includes("steps.anu-life.outputs.code == '0'"), "a new verified ANUpoll reading can publish independently of ABS");
assert.ok(lifeJob.includes("contents: write") && lifeJob.includes("issues: write"), "the write job carries only its own write permissions");
assert.ok(lifeJob.includes("Report a life-satisfaction reader guard") && lifeJob.includes("set +e")
  && lifeJob.includes("steps.abs-life.outputs.code != '0'") && lifeJob.includes("steps.anu-life.outputs.code != '0'"), "either reader's parse failure gets a report, never a publish");
assert.ok(lifeJob.includes("${DETAIL}") && lifeJob.includes("${GITHUB_RUN_ID}"),
  "a reader-guard issue includes the individual reader statuses and its workflow run");
assert.ok(lifeJob.includes("steps.abs-life.outputs.changed == 'true' && steps.abs-life.outputs.code == '0'"), "only a new, valid reading can publish");

// ---- 5: commit before push_main ----------------------------------------------------
let pushSteps = 0;
for (const f of files)
  for (const step of text[f].split(/\n(?=\s+- (?:name|uses|run|id):)/)) {
    const code = step.replace(/^\s*#.*$/gm, "");
    const push = code.search(/\bpush_main "/);
    if (push < 0) continue;
    pushSteps++;
    const commit = code.search(/\bgit commit /);
    assert.ok(commit >= 0 && commit < push, `${f}: a step calls push_main without a git commit before it, so nothing new is pushed`);
  }
assert.ok(pushSteps >= 5, `the steps that call push_main were found (${pushSteps})`);

// ---- 4: the trigger lists ------------------------------------------------------------
const names = new Set(files.map((f) => nameOf(text[f])));
const listUnder = (t, key) => {
  const m = new RegExp(`^\\s+${key}:[^\\n]*\\n((?:\\s+- [^\\n]+\\n)+)`, "m").exec(t);
  return m ? [...m[1].matchAll(/-\s+([\w-]+)/g)].map((x) => x[1]) : [];
};
const repairList = listUnder(text["agent-repair.yml"], "workflows");
assert.ok(repairList.length > 5, "agent-repair.yml's watch list parsed");
for (const w of repairList) assert.ok(names.has(w), `agent-repair watches '${w}', which is no workflow's name`);
assert.ok(!repairList.includes("agent-repair"), "agent-repair must not watch itself");

const tuneList = listUnder(text["schedule-tune.yml"], "workflows");
for (const w of tuneList) assert.ok(names.has(w), `schedule-tune listens for '${w}', which is no workflow's name`);
// `# schedule-tune: weekly only` opts a house out: a comb that runs ~25
// times a weekday for a wave every month or two (SEC Newgate), or whose
// hours are declared rather than measured (Ipsos), would only spawn no-op
// tuner runs; the weekly tune moves its block soon enough
for (const f of callers)
  if (text[f].includes("# tune-schedules:begin") && !text[f].includes("# schedule-tune: weekly only"))
    assert.ok(tuneList.includes(nameOf(text[f])), `${f} has a tuned block but schedule-tune.yml doesn't run when it lands a wave`);

const healerList = listUnder(text["healer.yml"], "workflows");
assert.ok(healerList.length >= 2, "healer.yml's watch list parsed");
for (const w of healerList) assert.ok(names.has(w), `healer watches '${w}', which is no workflow's name`);
assert.ok(!healerList.includes("healer"), "healer must not watch itself");

// every workflow's failure reaches somebody: agent-repair, or the "Main is broken" issue
const alertList = listUnder(text["main-alert.yml"], "workflows");
for (const w of alertList) assert.ok(names.has(w), `main-alert watches '${w}', which is no workflow's name`);
for (const f of files) {
  if (["poll-agent.yml", "factory-check.yml", "main-alert.yml"].includes(f)) continue; // called by the updaters; read by i247; itself
  const w = nameOf(text[f]);
  assert.equal(f, `${w}.yml`, `${f}: main-alert finds a workflow's runs by its file name, so name and file must match`);
  assert.ok(repairList.includes(w) !== alertList.includes(w), `${w} must be on agent-repair's list or main-alert's, and not both`);
}

// ---- 5: every workflow that can push to main is followed by a deploy check -------------
{
  const after = text["pages-after-bot.yml"];
  const watched = new Set([...after.split("types:")[0].matchAll(/^      - (.+?)\s*$/gm)].map((m) => m[1]));
  for (const f of files) {
    if (f === "poll-agent.yml" || f === "pages-deploy.yml" || f === "pages-after-bot.yml") continue;
    if (!/^\s+contents: write/m.test(text[f])) continue;
    assert.ok(watched.has(nameOf(text[f])), `${f} can push to main, but pages-after-bot.yml doesn't watch it: its commits would never deploy`);
  }
  const real = new Set(files.map((f) => nameOf(text[f])));
  for (const w of watched) assert.ok(real.has(w), `pages-after-bot.yml watches "${w}", which names no workflow`);
}

/* Resolve's pre-skip check: a successful dispatch does not prove no newer
   pollster data exists. The probe only suppresses the backup for an empty
   new_dates list; a new date or unreadable payload forces the run. */
{
  const agent = text["poll-agent.yml"];
  assert.ok(text["resolve-update.yml"].includes("pending_probe: .build/extract-resolve-rpm.mjs"),
    "Resolve opts its own extractor into the pre-skip probe");
  assert.ok(text["resolve-update.yml"].includes("pending_data: data/resolve-political-monitor.csv"),
    "the backup probe gets Resolve's committed data snapshot");
  assert.ok(agent.includes('pending: ${{ steps.pending.outputs.pending }}'),
    "the clock job exports the pending-wave verdict");
  assert.ok(agent.includes('(needs.clock.outputs.pending == \'true\' || needs.clock.outputs.served != \'true\')'),
    "pending data overrides the duplicate-run skip, while other houses retain it");
  const probe = agent.slice(agent.indexOf("- name: Check for an unlanded wave"), agent.indexOf("# the image's own node:"));
  assert.ok(probe.includes('node "$PENDING_CHECK" --check') && probe.includes('RPM_STATUS*\'"new_dates":[]\''));
  assert.ok(probe.includes('*) echo \'new data pending; the backup update must run\''),
    "a new date or unreadable payload fails open to the updater");
}

console.log(`test-workflows: ok (${files.length} workflows, ${callers.length} poll-agent callers)`);
