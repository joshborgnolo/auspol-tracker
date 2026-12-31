/* Leader ratings say who the poll was for, as votes do (Josh, 31 Dec 2026), and each sits in the term it was taken in. */
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (f) => JSON.parse(fs.readFileSync(new URL("../" + f, import.meta.url), "utf8"));
const D = read("data/polls.json");
const elections = Object.fromEntries(Object.entries(D.cyclePolls).flatMap(([y, rows]) => rows.filter((p) => p.firm === "Election").map((p) => [y, p.date])));
const years = Object.keys(elections).sort();
for (const [opened, rows] of Object.entries(D.cycleApproval)) {
  const from = elections[opened] || "0000", to = elections[years.find((y) => y > opened)] || "9999";
  for (const r of rows) assert.ok(r.date >= from && r.date <= to, `${r.firm} ${r.date}: filed under the term that opened in ${opened}`);
}

/* the page names a rating's client from the vote poll of the same days, or else from the rating's own row */
const house = (h) => (/^(Roy Morgan|Morgan( Gallup)?)$/.test(h) ? "Morgan" : h), page = fs.readFileSync(new URL("../polls/index.html", import.meta.url), "utf8");
const says = (p) => Boolean(p.client || p.outlet || p.noClient), blank = [];
let rated = 0;
for (const f of new Set(page.match(/cycle-source\.[^"']*json/g))) for (const { polls = [], approval = [] } of Object.values(read(f))) {
  const votes = new Set(polls.filter(says).map((p) => house(p.firm) + "|" + p.date));
  for (const r of approval) { rated++; if (!says(r) && !votes.has(house(r.firm) + "|" + r.date)) blank.push(`${r.firm} ${r.date}`); }
}
/* no report found names who these two were for */
assert.deepEqual(blank.sort(), ["Morgan Gallup 1980-08-30", "Quadrant 1992-02-15"]);
console.log(`PASS: ${rated} past leader ratings, ${blank.length} with no client found`);
