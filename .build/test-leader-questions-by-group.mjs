#!/usr/bin/env node
/* Preferred prime minister and the other leader questions by group: the two stores .build/leader-questions-by-group.mjs
   writes are what it reads from the repo's own copies of the sources, and each reading keeps its own question. */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { FILES, preferredId, questionId, run } from "./leader-questions-by-group.mjs";

const [pref, ques] = await Promise.all(FILES.map(async ([file, build]) => (await build({ previous: JSON.parse(fs.readFileSync(new URL("../" + file, import.meta.url), "utf8")) })).store));
const count = (s) => Object.fromEntries(s.houses.map((h) => [h.house, [h.questions, h.groupReadings]]));
/* a house still in the field can only add to these */
const least = { Resolve: [67, 603], Newspoll: [5, 136], DemosAU: [14, 216], "Freshwater Strategy": [5, 94], "RedBridge/Accent": [11, 309] };
for (const [house, [q, g]] of Object.entries(least)) assert.ok(count(pref)[house][0] >= q && count(pref)[house][1] >= g, `${house}: ${count(pref)[house]}`);
assert.deepEqual([count(pref).Essential, count(pref).Nielsen], [[143, 523], [35, 453]], "the past terms are closed");
assert.ok(count(ques).DemosAU[1] >= 744 && count(ques).Essential[1] >= 910);
console.log("1. every source read: OK");

for (const [list, id] of [[pref.waves, preferredId], [ques.readings, questionId]]) {
  assert.equal(new Set(list.map(id)).size, list.length, "no reading is stored twice");
  for (const w of list) { assert.ok(w.question && w.source, `${id(w)}: its question and where it was read`); assert.match(w.date, /^\d{4}-\d\d-\d\d$/); }
}
for (const w of pref.waves) {
  assert.ok(w.options.length >= 2, `${preferredId(w)}: a choice between people`);
  for (const [where, c] of [["everybody", w.total], ...Object.values(w.dims).flatMap((g) => Object.entries(g))]) {
    if (!c) continue;
    const sum = Object.values(c).reduce((a, v) => a + (v ?? 0), 0);
    assert.ok(sum <= 102 && (Object.values(c).some((v) => v == null) || sum >= 97), `${preferredId(w)} ${where}: answers add to ${sum}`);
  }
}
const nov = pref.waves.filter((w) => w.house === "DemosAU" && w.date === "2026-11-22").map((w) => w.options.map((o) => o.leader).join("+")).sort();
assert.deepEqual(nov, ["albanese+hanson", "albanese+taylor", "albanese+taylor+hanson"], "two-way and three-way contests stay apart");
console.log("2. one question a reading, and answers that come to 100: OK");

/* this term's national lines are the polls the site shows */
const P = JSON.parse(fs.readFileSync(new URL("../data/polls.json", import.meta.url), "utf8")), days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
const firm = { Resolve: "Resolve", DemosAU: "DemosAU", "Freshwater Strategy": "Freshwater", "RedBridge/Accent": "RedBridge/Accent" };
let held = 0;
for (const w of pref.waves.filter((x) => firm[x.house] && x.date >= "2025-05-04")) {
  const ids = w.options.map((o) => o.leader), t = w.total;
  const near = (rows) => rows.filter((r) => r.firm === firm[w.house] && days(r.date, w.date) <= 4);
  const ok = ids.length === 2 && ids[1] === "hanson" ? near(P.ppmHeadToHead).some((r) => Math.abs(r.alb - t.albanese) <= 1 && Math.abs(r.han - t.hanson) <= 1)
    : near(P.ppm).flatMap((r) => [r, ...(r.extra || [])]).some((r) => Math.abs(r.alb - t.albanese) <= 1 && Math.abs(r.opp - t[ids[1]]) <= 1 && (ids.length === 2 || Math.abs(r.han - t.hanson) <= 1));
  assert.ok(ok, `${preferredId(w)}: the site's own figure differs`); held++;
}
console.log(`3. ${held} of this term's national figures agree with data/polls.json: OK`);

for (const [file, build, list, id] of FILES) {
  const store = JSON.parse(fs.readFileSync(new URL("../" + file, import.meta.url), "utf8")), now = await build({ previous: store });
  assert.deepEqual([now.problems, now.added, now.unknown], [[], [], []], `${file}: nothing on file has moved`);
  const house = store[list][0].house, changed = structuredClone(store); changed[list][0].question += "?";
  const held = await build({ previous: changed });
  assert.match(held.problems.join(), new RegExp(`^${house}: .*has changed`));
  assert.ok(held.store[list].some((w) => w.question === changed[list][0].question), "the house stays as it was");
  const gone = await build({ previous: { ...store, [list]: [...store[list], { ...store[list].find((w) => w.house === "Essential"), date: "2001-01-01" }] } });
  assert.match(gone.problems.join(), /Essential: .*has gone/);
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "leader-questions-"));
fs.mkdirSync(path.join(dir, "data"));
for (const [file] of FILES) fs.copyFileSync(new URL("../" + file, import.meta.url), path.join(dir, file));
assert.equal((await run({ outDir: dir, writeFiles: true })).changed, false, "the files on file are what the script writes");
fs.rmSync(dir, { recursive: true, force: true });
console.log("4. the stored files are the script's own, and a changed or missing figure is refused: OK");
