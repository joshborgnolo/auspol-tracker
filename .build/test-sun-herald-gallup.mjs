/* The Sun-Herald's Gallup reports, 1958-73 (data/sun-herald-gallup.json): every poll in the file is on data/polls.json as the
   file says, carries the link to its report in the poll details, and the three 1972 polls whose upstream source has Labor and
   the Coalition swapped stay the way the paper printed them. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const S = JSON.parse(readFileSync("data/sun-herald-gallup.json", "utf8"));
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const C = JSON.parse(readFileSync(".build/newtracker/assets/cycle-source.json", "utf8"));
const shipped = Object.values(C).flatMap((t) => t.polls || []);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const used = new Set();
for (const w of [...S.polls, ...S.links]) {
  const firm = w.firm || "Morgan", id = `${firm} ${w.date}`;
  const rows = D.cyclePolls[w.cycle].filter((p) => p.firm === firm && p.date === w.date);
  assert.equal(rows.length, 1, `${id}: one row`);
  const p = rows[0];
  if (w.printed) {
    if (w.asked) assert.equal(sum(w.asked), 100, `${id}: the answers and the undecided total 100`);
    for (const k of ["alp", "lnp", "dlp", "oth"]) assert.ok(Math.abs((p[k] ?? 0) - w.printed[k]) <= (k === "dlp" ? 2 : 1), `${id}: ${k} ${p[k]} is close to the printed ${w.printed[k]}`);
    if (w.add || w.swap) for (const k of ["alp", "lnp", "dlp", "oth"]) assert.equal(p[k], w.printed[k], `${id}: ${k} as printed`);
    if (w.was && w.was !== w.date) assert.ok(!D.cyclePolls[w.cycle].some((q) => q.firm === firm && q.date === w.was && !S.polls.some((x) => x.date === w.was)), `${id}: the month-only row it replaced is gone`);
    assert.equal(p.sample ?? null, w.sample ?? null, `${id}: sample`);
    assert.ok(!p.published || p.published >= p.date || p.dateApprox === "month", `${id}: not published before it was taken`);
  }
  const page = shipped.filter((q) => /Gallup|Morgan|McNair/.test(q.firm) && q.date === w.date && q.alp === p.alp && q.lnp === p.lnp);
  assert.ok(page.length, `${id}: reaches the polls page`);
  assert.ok(w.reports.length || w.url, `${id}: has a report`);
  for (const d of w.reports) {
    used.add(d);
    const r = S.reports[d];
    assert.match(r.url, /^https:\/\/news\.google\.com\/newspapers\?id=[\w-]+&sjid=[\w-]+&pg=\d+,\d+$/, `${d}: link to one page`);
    for (const x of [r, ...(r.also || [])]) assert.ok(page.some((q) => (q.sources || []).some((s) => s.url === x.url && s.label.startsWith("The Sun-Herald, "))), `${id}: links ${x.label}`);
  }
}
assert.deepEqual([...used].sort(), Object.keys(S.reports).sort(), "every report is linked from a poll");
const P = (d) => { const p = D.cyclePolls["1972"].find((q) => q.firm === "Morgan" && q.date === d); return [p.alp, p.lnp]; };
assert.deepEqual([P("1972-07-09"), P("1972-08-26"), P("1972-09-15")], [[47, 42], [46, 43], [46, 45]], "July to September 1972: Labor ahead, as printed");
console.log(`PASS: ${S.polls.length} Gallup polls match their printed reports; each links its report`);
