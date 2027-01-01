#!/usr/bin/env node
/* Polls of part of the country are listed, say where they sampled, and stay out of everything national. */
import assert from "node:assert/strict";
import fs from "node:fs";
import { outOfNationalScope, pollScope } from "./cycle-scope.mjs";

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8"));
const D = read("data/polls.json"), S = read(".build/newtracker/assets/cycle-source.json");
const scoped = Object.entries(D.cyclePolls).flatMap(([year, rows]) => rows.filter((p) => p.cycleScope).map((p) => ({ year, ...p })));
const listed = Object.values(S).flatMap((t) => t.polls || []);

assert.equal(scoped.length, 34, "18 filed on 30 December 2026, ANOP's of 1980 and two of 1983, JWS's of 2010, and five of Quadrant's capital-city polls, and ASRB's first six, of Sydney and Melbourne, and Gallup's 18 marginal seats of November 1958");
for (const p of scoped) {
  const where = `${p.year} ${p.firm} ${p.date}`, row = listed.find((r) => r.firm === p.firm && r.date === p.date && r.cycleScope);
  assert.ok(outOfNationalScope(p), where);
  assert.ok(p.tppEra == null, `${where}: no implied two-party figure`);
  assert.ok(row, `${where}: listed`);
  assert.equal(row.scope, pollScope(p).short, `${where}: says where it sampled`);
  assert.equal(row.noAggWhy, pollScope(p).why, where);
  assert.equal(row.imp_alp, undefined, `${where}: no implied two-party figure`);
  assert.equal(row.yd, undefined, `${where}: not measured against the national average`);
  assert.ok(!/cycleScope|selected-seat|Do not/.test(p.sourceNote || ""), `${where}: the note is for readers`);
}
assert.deepEqual(scoped.filter((p) => p.tpp_alp != null).map((p) => [p.date, p.tpp_alp]), [["1983-02-28", 54.5], ["1995-11-20", 51], ["2025-02-11", 48], ["2025-02-25", 49.5], ["2025-04-09", 52.5],
  ["2025-04-15", 54.5], ["2025-04-22", 54.5], ["2025-04-30", 53]], "a two-party figure only where the pollster printed one");
assert.equal(pollScope({ cycleScope: "selected-seat-25" }).short, "25 marginal seats only");
assert.equal(pollScope({}), null);
assert.throws(() => pollScope({ cycleScope: "tasmania" }), /unknown cycleScope/);

/* leader ratings from those waves are marked the same, so no leader figure uses them */
const sampled = new Map(scoped.map((p) => [`${p.firm} ${p.date}`, p.cycleScope]));
/* a report that printed no first preferences: the leaders are filed, the vote is not */
sampled.set("Quadrant 1995-08-27", "capital-cities");
const rated = Object.values(D.cycleApproval).flat().filter((r) => sampled.has(`${r.firm} ${r.date}`) || r.cycleScope);
for (const r of rated) assert.equal(r.cycleScope, sampled.get(`${r.firm} ${r.date}`), `${r.firm} ${r.date}: leader ratings carry the poll's scope`);
assert.equal(rated.length, 3);

/* the finals the page tags are the ones Polls v results scores: none is one of these */
const page = fs.readFileSync(new URL("../polls/index.html", import.meta.url), "utf8"), finals = JSON.parse(page.match(/"finals":(\["[^\]]*\])/)[1]);
assert.ok(finals.length > 100);
for (const k of finals) {
  const [term, i] = k.split("|"), p = S[term].polls[i];
  assert.ok(!p.cycleScope, `${p.firm} ${p.date} is scored as a national final`);
}
console.log(`PASS: ${scoped.length} polls of part of the country, listed and set apart`);
