/* YouGov's undecided ("Don't know") share, read off its APC methodology
   statements (apc-undecided.mjs) and filed by extract-sampleeff.mjs:
   the parser reads only the statement's "How were undecided voters handled?"
   row, finds a figure where one is printed and nothing where none is, tells a
   leaner basis from a single ask, and the offline pass files it on the right
   row with the statement's words, idempotently, never overwriting.
   Run: node .build/test-yougov-undecided.mjs */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, readdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { parseUndecidedHandling } from "./apc-undecided.mjs";
import { READINGS, readingWave } from "./imports/backfill-yougov-undecided-history.mjs";

const SRC = ".build/sampleeff-src";
const read = (f) => readFileSync(path.join(SRC, f), "utf8");

/* 1. the statements Josh found, and the other wordings YouGov has used */
for (const [file, value, basis, words] of [
  ["yougov-News24_Pulse_03_11_26_APC_Methodology_Statement_1_pdf.txt", 8, "first", /8% selected this option, and were excluded from final figures/],
  ["yougov-News24_Poll_27_APC_Methodology_Statement_15_12_26_pdf.txt", 9, "first", /the 9% who selected this option were excluded from final figures/],
  ["yougov-YouGov_Polling_Methodolology_Statement_210325_5l8xWe9_pdf.txt", 8, "first", /^8% - excluded from the voting intention figures$/],
  ["yougov-YouGov_Polling_Methodolology_Statement_040425_lu1SUgb_pdf.txt", 10, "first", /^10% - excluded/],
  ["yougov-YouGov_AU_Public_Data_Methodolology_StatementDec23_pdf.txt", 7, "leaner", /asked a leaner question.*7% were thus excluded/],
]) {
  const u = parseUndecidedHandling(read(file));
  assert.equal(u.value, value, `${file}: the printed share`);
  assert.equal(u.basis, basis, `${file}: ${basis === "leaner" ? "after a leaner" : "asked once"}`);
  assert.match(u.quote, words, `${file}: the quote is the statement's own row, no page footer or next field`);
}
/* most statements print no figure: absent, never zero */
for (const file of [
  "yougov-News24_Pulse_20_10_26_APC_Methodology_Statement_pdf.txt",
  "yougov-News24_Poll_25_APC_Methodology_Statement_03_12_26_pdf.txt",
  "yougov-Sky_News_SkyPulse_20_01_26_Polling_Council_Methodology_State.txt",
  "yougov-YouGov_Public_Data_30_Sep_2025_pdf.txt",
  "yougov-YouGov_Polling_Methodolology_Statement_180425_ekPXPCO_pdf.txt",
]) assert.equal(parseUndecidedHandling(read(file)).value, null, `${file}: no figure printed, none filed`);
/* every cached YouGov statement parses without an error */
for (const f of readdirSync(SRC).filter((f) => f.startsWith("yougov-")))
  assert.ok(!parseUndecidedHandling(read(f))?.error, `${f}: parses cleanly`);
/* the same row in Newspoll's statements (a different template: the value runs
   on from the label at the margin) agrees with the leaner shares filed from
   the existing Newspoll parser */
const P = JSON.parse(readFileSync("data/polls.json", "utf8"));
let npChecked = 0;
for (const f of readdirSync(SRC).filter((f) => /^newspoll-\d{4}-\d{2}-\d{2}\.txt$/.test(f))) {
  const u = parseUndecidedHandling(read(f));
  assert.equal(u.basis, "leaner", `${f}: Newspoll asks a leaner`);
  /* the cache is named for the statement's publication, a few days after fieldwork ends */
  const pub = f.slice(9, 19), lag = (d) => (Date.parse(pub) - Date.parse(d)) / 864e5;
  const want = P.polls.filter((p) => p.pollster === "Newspoll" && p.undecidedLeaner != null && lag(p.date) >= 0 && lag(p.date) <= 6);
  if (want.length === 1) { assert.equal(u.value, want[0].undecidedLeaner, `${f}: agrees with the filed Newspoll figure`); npChecked++; }
}
/* synthetic wordings: a lone figure elsewhere on the page is never taken,
   two figures in the row are an error, a share that names no undecided
   answer is an error */
const row = (v) => `Positioning of voting intention   After demographics\nquestions in questionnaire?\nHow were undecided voters         ${v}\nhandled?\n2PP calculation method            9% of 2025 flows\n`;
assert.equal(parseUndecidedHandling(row("Excluded")).value, null, "a figure in the next field is not the undecided share");
assert.ok(parseUndecidedHandling(row("8% selected “Don’t know”, 3% refused")).error, "two shares in the row are ambiguous");
assert.ok(parseUndecidedHandling(row("Weights trimmed at 5% of the sample")).error, "a share that names no undecided answer is refused");
assert.equal(parseUndecidedHandling("no such row"), null, "no row, no reading");

/* 2. the offline pass files it on the matching row, with the quote, once */
const scratch = mkdtempSync(path.join(tmpdir(), "yougov-und-"));
const out = path.join(scratch, "polls.json");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const yg = (d, date) => d.polls.find((p) => p.pollster === "YouGov" && p.date === date);
for (const date of ["2026-11-03", "2026-12-15"]) { delete yg(D, date).undecided; delete yg(D, date).undecidedQuote; }
writeFileSync(out, JSON.stringify(D, null, 2) + "\n");
const networkGuard = `--import=data:text/javascript,${encodeURIComponent("globalThis.fetch=()=>{throw new Error('no-network-leg attempted HTTP')}")}`;
const run = () => {
  const stdout = execFileSync(process.execPath, [".build/extract-sampleeff.mjs", "no-network-leg"], {
    encoding: "utf8", env: { ...process.env, SAMPLEEFF_OUT: out, NODE_OPTIONS: [process.env.NODE_OPTIONS, networkGuard].filter(Boolean).join(" ") },
  });
  return JSON.parse(stdout.trim().split("\n").at(-1).replace(/^SAMPLEEFF_STATUS /, ""));
};
const first = run();
assert.equal(first.undecided, 2, "both statement-printed shares are filed");
const after = JSON.parse(readFileSync(out, "utf8"));
assert.equal(yg(after, "2026-11-03").undecided, 8);
assert.equal(yg(after, "2026-12-15").undecided, 9);
assert.match(yg(after, "2026-12-15").undecidedQuote, /the 9% who selected this option/);
assert.equal(yg(after, "2026-10-20").undecided, undefined, "a statement with no figure files nothing");
assert.equal(yg(after, "2025-09-30").undecided, 7, "a figure filed from another source stays (its statement prints none)");
assert.equal(yg(after, "2026-12-01").undecided, undefined, "a wave with no statement yet files nothing");
const settled = readFileSync(out, "utf8");
assert.equal(run().changed, false, "a second run is a no-op");
assert.equal(readFileSync(out, "utf8"), settled, "and leaves the file byte-identical");
const clash = JSON.parse(settled);
yg(clash, "2026-11-03").undecided = 7;
writeFileSync(out, JSON.stringify(clash, null, 2) + "\n");
assert.throws(run, (e) => e.status === 2, "a filed figure that differs from the statement is a guard, never overwritten");

/* 3. the committed data carries them */
assert.equal(yg(P, "2026-11-03").undecided, 8);
assert.equal(yg(P, "2026-12-15").undecided, 9);
const H = JSON.parse(readFileSync("data/undecided-history.json", "utf8")).waves;
for (const r of READINGS) {
  const w = readingWave(r), h = H.find((x) => x.house === "YouGov" && x.end === r.end);
  assert.ok(h, `past term: YouGov ${r.end} is in the history`);
  assert.equal(h.und, w.und, `past term: YouGov ${r.end} share as the statement prints it`);
  assert.equal(h.basis, w.basis);
}

/* 4. Dawn stops waiting once the wave's statement has landed: a printed
   share renders, while a statement without one resolves TBC to unreported. */
const dawn = JSON.parse(readFileSync(".build/newtracker/assets/dawn-polls.json", "utf8")).polls;
const dawnYg = (date) => dawn.find((p) => p.h === "YouGov" && p.d === date);
assert.equal(dawnYg("2026-12-01").u, undefined, "a landed statement with no share leaves the cell unreported, not TBC");
assert.deepEqual(dawnYg("2026-11-03").u, { v: 8, label: "excluded" });
assert.deepEqual(dawnYg("2026-12-15").u, { v: 9, label: "excluded" });

console.log(`PASS: YouGov undecided shares parse from ${readdirSync(SRC).filter((f) => f.startsWith("yougov-")).length} cached statements (Newspoll cross-check ${npChecked}), file once on the right row, and never overwrite`);
