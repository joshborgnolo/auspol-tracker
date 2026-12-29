/* Polls of one state or a few seats stay out of the national leader ratings and the national voting polls.
   The record of them is .build/docs/state-and-seat-leader-polls.md; every row of
   its table is held here against data/polls.json. */
import assert from "node:assert/strict";
import fs from "node:fs";

const doc = fs.readFileSync(new URL("./docs/state-and-seat-leader-polls.md", import.meta.url), "utf8");
const table = doc.slice(doc.indexOf("| Pollster |")).split("\n\n")[0].split("\n").map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
const [head, , ...rows] = table;
const col = (name) => { const i = head.indexOf(name); assert.ok(i >= 0, `the record has a "${name}" column`); return i; };
const firm = col("Pollster"), filed = col("Filed as"), polled = col("Voters polled"), source = col("Source");
assert.ok(rows.length >= 7, "the seven polls taken out on 26 and 27 December 2026 are on record");

const D = JSON.parse(fs.readFileSync(new URL("../data/polls.json", import.meta.url), "utf8"));
const national = [...Object.values(D.cycleApproval).flat(), ...D.approval, ...D.ppm];
const votes = [...Object.values(D.cyclePolls).flat(), ...D.polls];
const seatTrack = votes.find((p) => /key-seat-campaign-track/.test(p.url || "") && !p.cycleScope);
assert.ok(!seatTrack, `the Key Seat Campaign Track polls 20 seats, so ${seatTrack?.date} must say so`);
for (const r of rows) {
  assert.match(r[filed], /^\d{4}-\d{2}-\d{2}$/, `${r[firm]}: a date to check`);
  assert.ok(r[polled] && /\]\(https:\/\//.test(r[source]), `${r[firm]} ${r[filed]}: who was polled, and a source`);
  assert.ok(!national.some((p) => p.date === r[filed] && (p.firm || p.pollster) === r[firm]),
    `${r[firm]} ${r[filed]} polled ${r[polled]} only, so it is not a national leader rating`);
  assert.ok(!votes.some((p) => !p.cycleScope && p.date === r[filed] && (p.firm || p.pollster) === r[firm]),
    `${r[firm]} ${r[filed]} polled ${r[polled]} only, so among the voting polls it must say so`);
}
console.log(`State and seat leader polls: all ${rows.length} on record, none in the national ratings or voting polls`);
