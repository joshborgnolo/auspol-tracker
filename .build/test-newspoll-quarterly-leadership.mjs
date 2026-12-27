import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { guardLeaderTable, parseLeaderEmbed, parseLeaderPdfs, run } from "./newspoll-quarterly-leadership.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, ".build", "newspoll-quarterly-src");
const Q4 = fs.readFileSync(path.join(SRC, "tables-2025-11-20.txt"), "utf8");
const Q1 = fs.readFileSync(path.join(SRC, "tables-2026-03-26.txt"), "utf8");

const q4 = parseLeaderPdfs(Q4);
assert.deepEqual(Object.keys(q4), ["albanese", "ley"]);
assert.deepEqual(q4.albanese.total, { sat: 46, dis: 49, unc: 5 });
assert.deepEqual(q4.ley.total, { sat: 27, dis: 55, unc: 18 });
assert.deepEqual(q4.albanese.dims.gender.Men, { sat: 47, dis: 50, unc: 3 });
assert.equal(q4.albanese.basisNote, null);
assert.equal(guardLeaderTable(q4.ley), null);
console.log("1. 2025 PDF performance tables: OK");

const q1 = parseLeaderPdfs(Q1);
assert.deepEqual(Object.keys(q1), ["albanese", "ley", "taylor"]);
assert.deepEqual(q1.albanese.total, { sat: 41, dis: 55, unc: 4 });
assert.deepEqual(q1.taylor.total, { sat: 35, dis: 40, unc: 25 });
assert.equal(q1.ley.basisNote, "Smaller than usual base");
assert.equal(q1.taylor.basisNote, "Smaller than usual base");
assert.equal(q1.albanese.basisNote, null);
assert.match(q1.ley.question, /Sussan Ley/);
console.log("2. Q1 PDF tables and small-base notes: OK");

const question = "Are you satisfied or dissatisfied with the way Anthony Albanese is doing his job as Prime Minister?";
const sheet = (groups) => [["", "All", ...groups],
  ["Satisfied", 40, ...groups.map(() => 40)],
  ["Dissatisfied", 55, ...groups.map(() => 55)],
  ["Uncommitted", 5, ...groups.map(() => 5)]];
const embedData = { entities: [{ text: question }, { props: { chartData: {
  sheetnames: ["State", "Sex"], data: [sheet(["NSW"]), sheet(["Male", "Female"])],
} } }] };
const embed = `window.infographicData = ${JSON.stringify(embedData)};`;
const parsed = parseLeaderEmbed(embed);
assert.equal(parsed.leader, "albanese");
assert.equal(parsed.question, question);
assert.deepEqual(parsed.total, { sat: 40, dis: 55, unc: 5 });
assert.deepEqual(parsed.dims, {
  state: { NSW: { sat: 40, dis: 55, unc: 5 } },
  gender: { Men: { sat: 40, dis: 55, unc: 5 }, Women: { sat: 40, dis: 55, unc: 5 } },
});
assert.equal(parseLeaderEmbed("no chart"), null);
assert.equal(guardLeaderTable({ total: { sat: 50, dis: 50, unc: 5 }, dims: { state: {} } }), "leader All: shares sum 105");
console.log("3. Infogram parsing and share guards: OK");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "npql-test-"));
const outPath = path.join(tmp, "leadership.json");
const pdfText = async (url) => url.includes("2025/12") ? Q4 : Q1;
const opts = { onlyDates: ["2025-11-20", "2026-03-26"], outPath, pdfText, srcDir: tmp, verify: true };
const result = await run(opts);
assert.deepEqual(result, { changed: true, added: ["2025-11-20", "2026-03-26"], problems: [], waiting: [], waves: 2, leaders: 5, unavailable: [] });
const saved = JSON.parse(fs.readFileSync(outPath, "utf8"));
assert.equal(saved.waves.length, 2);
assert.equal(Object.keys(saved.waves[0].leaders).length, 2);
assert.equal(Object.keys(saved.waves[1].leaders).length, 3);
saved.waves[0].leaders.albanese.total.sat = 45;
fs.writeFileSync(outPath, JSON.stringify(saved, null, 2) + "\n");
const drifted = await run(opts);
assert.match(drifted.problems.join(), /2025-11-20 albanese: live source figures or basis drifted/);
assert.equal(JSON.parse(fs.readFileSync(outPath, "utf8")).waves[0].leaders.albanese.total.sat, 45, "the store isn't rewritten");
fs.rmSync(tmp, { recursive: true, force: true });
console.log("4. deterministic rebuild and source-drift guard: OK");

const store = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "newspoll-quarterly-leadership.json"), "utf8"));
/* a new quarter adds to these */
assert.deepEqual(store.waves.slice(0, 5).map((w) => w.date), ["2025-11-20", "2026-03-26", "2026-06-26", "2026-09-18", "2026-12-10"]);
const december = store.waves.find((w) => w.date === "2026-12-10");
assert.deepEqual(Object.keys(december.leaders), ["albanese", "taylor", "hanson"]);
assert.deepEqual(december.leaders.hanson.total, { sat: 46, dis: 49, unc: 5 });
assert.equal(december.leaders.hanson.dims.housing.Renting.sat, 41);
assert.deepEqual(store.unavailable.map((w) => w.date), ["2025-09-11"]);
assert.match(store._about, /quarterly leader-satisfaction breakdowns/);
for (const wave of store.waves) for (const leader of Object.values(wave.leaders)) assert.equal(guardLeaderTable(leader), null);
console.log("5. committed store shape, availability and all printed sums: OK");
