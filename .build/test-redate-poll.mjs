/* A new Essential poll arrives on guessed dates and takes its statement's, in every file that carries them, the
   moment the statement lists it. Runs the real updater in a temporary tree, with Essential's site and pdftotext
   stood in for. Run: node .build/test-redate-poll.mjs */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DATED_STORES, essentialRow, redateRows } from "./redate-poll.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/* which row the newest statement describes */
{
  const s = { start: "2027-01-06", end: "2027-01-11", sample: 1005 };
  const row = (date, dateStart, sample = 1005, more = {}) => ({ pollster: "Essential", date, dateStart, sample, ...more });
  const move = (r) => essentialRow([row("2026-12-14", "2026-12-09", 1010, { methodUrl: "https://x/y.pdf" }), r], s).move;
  assert.deepEqual(move(row("2027-01-12", "2027-01-07")), { house: "Essential", from: ["2027-01-07", "2027-01-12"], to: ["2027-01-06", "2027-01-11"] }, "a guess a day late moves");
  assert.deepEqual(move(row("2027-01-13", "2027-01-08", null))?.to, ["2027-01-06", "2027-01-11"], "two days late, its sample not known yet, moves");
  assert.equal(move(row("2027-01-11", "2027-01-06")), null, "a right guess stays");
  assert.ok(essentialRow([row("2027-01-11", "2027-01-06")], s).row, "and is still the statement's poll");
  assert.equal(essentialRow([row("2027-01-12", "2027-01-07", 1400)], s).row, null, "another sample is another poll");
  assert.equal(essentialRow([row("2027-01-15", "2027-01-10")], s).row, null, "four days off is no guess of this one");
  assert.equal(essentialRow([row("2027-01-12", "2027-01-07", 1005, { methodUrl: "https://x/z.pdf" })], s).row, null, "a poll with its own statement is left alone");
  assert.equal(essentialRow([{ ...row("2027-01-12", "2027-01-07"), pollster: "YouGov" }], s).row, null, "only Essential's");
  assert.equal(essentialRow([row("2027-01-12", "2027-01-07")], { ...s, start: "2026-01-06" }).move, null, "a slip in the statement's year moves nothing");
  assert.deepEqual(essentialRow([], undefined), { row: null, move: null });
}
/* the sets stay in date order */
{
  const D = { polls: [{ pollster: "YouGov", date: "2027-01-12" }, { pollster: "Essential", date: "2027-01-12", dateStart: "2027-01-07" }, { pollster: "Resolve", date: "2027-01-13" }] };
  redateRows(D, [{ house: "Essential", from: ["2027-01-07", "2027-01-12"], to: ["2027-01-06", "2027-01-11"] }]);
  assert.deepEqual(D.polls.map((p) => p.pollster), ["Essential", "YouGov", "Resolve"]);
}

/* the updater itself: December's poll put back on its guess, the statement not linked, as on the day it was filed */
const tree = fs.mkdtempSync(path.join(os.tmpdir(), "redate-poll-"));
try {
  const B = path.join(tree, ".build");
  fs.mkdirSync(path.join(B, "imports"), { recursive: true });
  for (const d of ["data", ".build/redbridge-src", ".build/demosau-src"]) fs.mkdirSync(path.join(tree, d));
  for (const f of ["extract-sampleeff.mjs", "demosau-fetch.mjs", "apc-undecided.mjs", "method-statements.mjs", "redate-poll.mjs", "steady-json.mjs", "imports/newspoll-method-sources.mjs"])
    fs.copyFileSync(path.join(ROOT, ".build", f), path.join(B, f));
  fs.cpSync(path.join(ROOT, ".build/sampleeff-src"), path.join(B, "sampleeff-src"), { recursive: true });
  const at = (f) => path.join(tree, f), read = (f) => fs.readFileSync(at(f), "utf8"), real = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
  /* the guess, written into the real stores: 9–14 Dec was filed as 10–15 */
  const guess = [{ house: "Essential", from: ["2026-12-09", "2026-12-14"], to: ["2026-12-10", "2026-12-15"] }];
  for (const f of ["data/polls.json", ...DATED_STORES]) fs.copyFileSync(path.join(ROOT, f), at(f));
  const { redateStores } = await import("./redate-poll.mjs");
  assert.ok(redateStores(tree, guess).length >= 4, "the stores do carry this poll's dates");
  const D = JSON.parse(real("data/polls.json"));
  redateRows(D, guess);
  const poll = D.polls.find((p) => p.pollster === "Essential" && p.date === "2026-12-15");
  const link = poll.methodUrl;
  delete poll.methodUrl;
  fs.writeFileSync(at("data/polls.json"), JSON.stringify(D, null, 2) + "\n");
  const filed = JSON.parse(real(".build/sampleeff-src/statements-read.json"));
  delete filed[link];
  fs.writeFileSync(path.join(B, "sampleeff-src/statements-read.json"), JSON.stringify(filed, null, 1) + "\n");
  /* Essential's site and pdftotext, from the text of the statement on file (its table then ended with this poll) */
  const text = real(".build/sampleeff-src/essential-disclosure.txt").split("\n").filter((l) => !/^\s*\d{1,2}-[A-Z][a-z]{2}-2[7-9]\s/.test(l)).join("\n");
  fs.writeFileSync(at("statement.txt"), text);
  fs.mkdirSync(at("bin"));
  fs.writeFileSync(at("bin/pdftotext"), `#!/bin/sh\ncat "${at("statement.txt")}"\n`, { mode: 0o755 });
  fs.writeFileSync(at("site.mjs"), `globalThis.fetch = async (url) => {
    const u = String(url);
    if (u === "https://essentialreport.com.au/methodology") return new Response('<a href="${link}" target="_blank">found here</a>');
    if (u.startsWith("https://pyxispolling.com/api.php/")) return new Response("<!DOCTYPE html><p>not today</p>");
    if (u === ${JSON.stringify(link)}) return new Response("%PDF-1.4 stand-in");
    throw new Error("not in this test: " + u);
  };\n`);
  const run = (leg) => {
    const out = execFileSync(process.execPath, ["--import", at("site.mjs"), path.join(B, "extract-sampleeff.mjs"), leg],
      { cwd: tree, encoding: "utf8", env: { ...process.env, SAMPLEEFF_OUT: "", PATH: at("bin") + path.delimiter + process.env.PATH } });
    return { out, status: JSON.parse(out.trim().split("\n").at(-1).replace(/^SAMPLEEFF_STATUS /, "")) };
  };
  const first = run("essential");
  assert.equal(first.status.redated, 1, first.out);
  assert.equal(first.status.methods, 1, "the statement is linked in the same run");
  for (const f of ["data/polls.json", ...DATED_STORES]) assert.equal(read(f), real(f), `${f}: exactly as it stands with the statement's dates`);
  const second = run("essential");
  assert.equal(second.status.changed, false, "a second run changes nothing");
  /* Pyxis lists no statement for a quarterly, so that look runs every time; the day Pyxis sends a web page instead
     of its list, the run must still finish, or no house's statement is filed */
  const third = run("newspoll");
  assert.match(third.out, /warn: leg newspoll-pooled/, "the quarterly's look did run, and says it failed");
  assert.deepEqual(third.status.errors, [], "and stops nothing else");
} finally { fs.rmSync(tree, { recursive: true, force: true }); }

/* what the updater changes, its wrapper commits */
const wrapper = fs.readFileSync(path.join(ROOT, ".build/sampleeff-updater.sh"), "utf8"), shared = fs.readFileSync(path.join(ROOT, ".build/git-push-main.sh"), "utf8");
const own = wrapper.match(/FILES=\(([^)]*)\)/)[1], site = shared.match(/SITE_FILES=\(([^)]*)\)/)[1];
for (const f of DATED_STORES) assert.ok(own.includes(f) || site.includes(f), `sampleeff-updater.sh commits ${f}`);
console.log("ok a new Essential poll takes its statement's dates in every file, once");
