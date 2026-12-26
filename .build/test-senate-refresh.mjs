#!/usr/bin/env node
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { evaluatePlan, asOfOf } from "./map/senate-refresh.mjs";

const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const root = mkdtempSync(path.join(os.tmpdir(), "senate-refresh-"));
const source = ".build/map/src/senate-aph-2026-10-09";
for (const dir of ["map/data", source]) mkdirSync(path.join(root, dir), { recursive: true });
copyFileSync(path.join(repo, "map/data/senate-now.json"), path.join(root, "map/data/senate-now.json"));
const testNow = JSON.parse(readFileSync(path.join(root, "map/data/senate-now.json"), "utf8"));
testNow.asOf = "2026-10-09";
delete testNow.vacant;
writeFileSync(path.join(root, "map/data/senate-now.json"), JSON.stringify(testNow));
copyFileSync(path.join(repo, source, "seating-plan.svg"), path.join(root, source, "seating-plan.svg"));
const senatorsText = readFileSync(path.join(repo, source, "senators.json"), "utf8");
writeFileSync(path.join(root, source, "senators.json"), senatorsText);
const senators = JSON.parse(senatorsText);

const quiet = evaluatePlan(root, { asat: "9 October 2026", senators, senatorsText });
assert.equal(quiet.changed, false);
assert.equal(quiet.applied, false);
assert.deepEqual(quiet.seatChanges, []);

const changedSenators = structuredClone(senators);
const blyth = changedSenators.find((s) => `${s.givenName} ${s.surname}` === "Leah Blyth");
const hanson = changedSenators.find((s) => `${s.givenName} ${s.surname}` === "Pauline Hanson");
[blyth.seatID, hanson.seatID] = [hanson.seatID, blyth.seatID];
const changed = evaluatePlan(root, { asat: "10 December 2026", senators: changedSenators }, true);
assert.equal(changed.changed, true);
assert.equal(changed.applied, true);
assert.deepEqual(changed.seatChanges.sort(), ["Leah Blyth", "Pauline Hanson"]);
const nextDir = path.join(root, changed.plan);
assert.ok(existsSync(nextDir));
assert.deepEqual(JSON.parse(readFileSync(path.join(nextDir, "senators.json"), "utf8")).find((s) => `${s.givenName} ${s.surname}` === "Leah Blyth").seatID, "A16");
assert.equal(readFileSync(path.join(nextDir, "seating-plan.svg"), "utf8"), senatorsText ? readFileSync(path.join(repo, source, "seating-plan.svg"), "utf8") : "");
const rosterRaw = JSON.parse(readFileSync(path.join(nextDir, "senators.json"), "utf8"));
const now = JSON.parse(readFileSync(path.join(root, "map/data/senate-now.json"), "utf8"));
now.asOf = changed.asOf;
writeFileSync(path.join(root, "map/data/senate-now.json"), JSON.stringify(now));
assert.equal(evaluatePlan(root, { asat: "10 December 2026", senators: rosterRaw, senatorsText }).changed, false, "the rebuilt current plan is an idempotent no-op");

const empty = rosterRaw.filter((s) => `${s.givenName} ${s.surname}` !== "Jonathon Duniam");
const vacancy = evaluatePlan(root, { asat: "11 December 2026", senators: empty }, true);
assert.equal(empty.length, 75);
assert.deepEqual(vacancy.vacancies, ["Jonathon Duniam"]);
now.asOf = vacancy.asOf;
now.vacant = [{ seat: "A26", st: "TAS", n: "Jonathon Duniam" }];
writeFileSync(path.join(root, "map/data/senate-now.json"), JSON.stringify(now));
const rosterAfterVacancy = JSON.parse(readFileSync(path.join(root, vacancy.plan, "senators.json"), "utf8"));
assert.equal(evaluatePlan(root, { asat: "11 December 2026", senators: rosterAfterVacancy }).changed, false, "an unfilled vacancy is idempotent");
const replacement = structuredClone(rosterAfterVacancy), old = structuredClone(senators.find((s) => `${s.givenName} ${s.surname}` === "Jonathon Duniam"));
replacement.push({ ...old, givenName: "Sarah", surname: "Courtney", MPID: "fixture-courtney" });
assert.deepEqual(evaluatePlan(root, { asat: "12 December 2026", senators: replacement }).vacancies, [], "a replacement clears only its vacancy");

const duplicate = structuredClone(senators);
duplicate[1].seatID = duplicate[0].seatID;
assert.throws(() => evaluatePlan(root, { asat: "11 December 2026", senators: duplicate }), /duplicate senator seat/);
assert.throws(() => evaluatePlan(root, { asat: "11 December 2026", senators: senators.slice(3) }), /expected 74–76 senators/);
assert.throws(() => evaluatePlan(root, { asat: "1 November 2026", senators }), /behind/);
assert.equal(asOfOf("2 January 2027"), "2027-01-02");
assert.throws(() => asOfOf("31 February 2027"), /unrecognised APH plan date/);
console.log("test-senate-refresh: ok");
