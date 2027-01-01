/* data/pollster-sources.csv says who published each pollster's polls and where to read them: one row per pollster and
   period. Every poll of a finished term must fall in exactly one row. This term's polls only warn, because the agents
   file a new pollster's poll before anyone has looked up its publisher. */
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseCsv } from "./build-trove-leadership.mjs";
import { houseName } from "./dawn/poll-heading.mjs";

const FILE = "data/pollster-sources.csv", SKILL = ".claude/skills/pollster-sources/SKILL.md";
const HEAD = ["pollster", "years", "published_or_commissioned_by", "papers", "papers_said", "original", "original_access", "secondhand",
  "secondhand_access", "from", "to", "site_names", "evidence", "notes", "checked"];
const READABLE = ["free", "partly free", "library login", "subscription"];
const ACCESS = [...READABLE, "not online", "not established"];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const [head, ...cells] = parseCsv(fs.readFileSync(FILE, "utf8"));
assert.deepEqual(head, HEAD, "columns");
const rows = cells.map((c, i) => {
  assert.equal(c.length, HEAD.length, `line ${i + 2} has ${c.length} cells`);
  return Object.fromEntries(HEAD.map((k, j) => [k, c[j]]));
});

for (const r of rows) {
  const at = `${r.pollster}, ${r.years}`;
  for (const k of HEAD) if (!["to", "notes", "papers_said"].includes(k)) assert.ok(r[k].trim(), `${at}: ${k} is blank`);
  /* papers: who published it, as the polls table's links name them ("self" for the pollster); papers_said: how a sentence does */
  assert.equal(!r.papers_said, r.papers.split("|").includes("self"), `${at}: papers_said is blank when the pollster published its own polls, and only then`);
  assert.ok(ACCESS.includes(r.original_access), `${at}: original_access "${r.original_access}"`);
  assert.ok([...READABLE, "not needed", "not established"].includes(r.secondhand_access), `${at}: secondhand_access "${r.secondhand_access}"`);
  assert.equal(r.secondhand === "Not needed", r.secondhand_access === "not needed", `${at}: secondhand and its access disagree`);
  if (r.original_access !== "free") assert.notEqual(r.secondhand, "Not needed", `${at}: the original is not free, so name a second-hand source`);

  assert.match(r.from, DAY, `${at}: from`);
  assert.match(r.checked, DAY, `${at}: checked`);
  if (r.to) assert.ok(DAY.test(r.to) && r.from <= r.to, `${at}: to`);
  assert.ok(r.years.includes(r.from.slice(0, 4)), `${at}: years do not start in ${r.from.slice(0, 4)}`);
  if (r.to) assert.ok(new RegExp(`(${r.to.slice(0, 4)}|–${r.to.slice(2, 4)}$)`).test(r.years), `${at}: years do not end in ${r.to.slice(0, 4)}`);
  else assert.ok(r.years.startsWith("Since "), `${at}: a row with no end date reads "Since …"`);

  for (const e of r.evidence.split("; ")) {
    if (!/^https?:/.test(e)) { assert.ok(fs.existsSync(e), `${at}: no file at ${e}`); continue; }
    const u = new URL(e);
    assert.equal(u.protocol, "https:", `${at}: ${e}`);
    assert.ok(!/ezproxy|\.idm\.oclc\.org$/.test(u.hostname), `${at}: a library's own login link is no use to anyone else: ${e}`);
  }
}

/* the rows a poll falls in, by the name the site prints on it and its fieldwork date */
const rowsFor = (name, day) => rows.filter((r) => r.site_names.split("|").includes(name) && r.from <= day && (!r.to || day <= r.to));
const cycles = JSON.parse(fs.readFileSync(".build/newtracker/assets/cycle-source.json", "utf8"));
const past = Object.values(cycles).flatMap((c) => c?.polls || []).filter((p) => p.firm && p.firm !== "Election");
assert.ok(past.length > 3500, `read ${past.length} past polls`);
for (const p of past) {
  const name = houseName(p.firm, p.date), hit = rowsFor(name, p.date);
  assert.equal(hit.length, 1, `${name}, ${p.date}: in ${hit.length} rows of ${FILE}`);
}
const now = JSON.parse(fs.readFileSync("data/polls.json", "utf8")).polls.filter((p) => !p.isElection);
const missing = new Set(now.filter((p) => rowsFor(houseName(p.pollster, p.date), p.date).length !== 1).map((p) => `${houseName(p.pollster, p.date)}, ${p.date}`));
if (missing.size) console.warn(`${FILE}: ${missing.size} of this term's polls need a row: ${[...missing].join("; ")}`);

for (const f of [SKILL, "MATILDA.md", "README.md"]) assert.ok(fs.readFileSync(f, "utf8").includes(FILE), `${f} does not point to ${FILE}`);
console.log(`pollster sources: ${rows.length} rows, ${new Set(rows.map((r) => r.pollster)).size} pollsters, all ${past.length} past polls covered${missing.size ? "" : `, and all ${now.length} of this term's`}`);
