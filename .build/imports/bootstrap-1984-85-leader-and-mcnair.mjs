#!/usr/bin/env node
/* Three newspapers.com readings found in the 1978-86 page sweep.
   1. Age Poll 1984-07-29 leader table (Age 13 Aug 1984 p3, "How we rate them", 2,000 voters).
   2. Herald Survey 1984-11-04 leader table (SMH 13 Nov 1984 p6, "How the leaders rate", 1,000 voters).
   3. McNair Anderson Gallup voting wave of July 1985 (SMH 21 Jul 1985 p2, 2,027 voters).
   Idempotent. node .build/imports/bootstrap-1984-85-leader-and-mcnair.mjs [--apply] */
import { readFileSync, writeFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const apply = process.argv.includes("--apply");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const LEADERS = [
  { date: "1984-07-29", firm: "Saulwick", pmNet: 53, oppNet: -8, id: "122206836", pollster: "Age Poll (Saulwick)", n: 2000, basis: "printed-month",
    h: [21, 40, 27, 5, 3, 3], p: [3, 19, 44, 19, 11, 5],
    src: "The Age 13 Aug 1984 p3 (Tim Colebatch, 'Liberal, NP voters put PM ahead of Peacock'), 'How we rate them' table; the first survey of the new Age Poll series, taken the final two weekends of July 1984 among 2,000 voters; the same wave as the 29 July voting row" },
  { date: "1984-11-04", firm: "Saulwick", pmNet: 52, oppNet: -33, id: "122668255", pollster: "Herald Survey (Saulwick)", n: 1000, basis: "printed-month",
    h: [null, null, 27, null, null, null], p: [null, null, 38, null, null, null],
    approve: [62, 14], disapprove: [10, 47],
    src: "SMH 13 Nov 1984 p6 ('Hawke's popularity dips'), 'How the leaders rate' table; Herald Survey (Irving Saulwick and Associates with SRG Australia and Melbourne University politics), 1,000 voters, the weekend before last (2-4 Nov); only the grouped shares were read, not the five points" },
];
const NAME = { h: ["bob_hawke", "pm"], p: ["andrew_peacock", "opposition"] };
const csvPath = "data/newspapers-leader-ratings.csv";
let csv = readFileSync(csvPath, "utf8");
const q = (s) => `"${s.replace(/"/g, '""')}"`;
const out = [];
const ca = D.cycleApproval["1983"];
for (const L of LEADERS) {
  if (!ca.some((r) => r.firm === L.firm && r.date === L.date)) {
    ca.push({ date: L.date, firm: L.firm, pmNet: L.pmNet, oppNet: L.oppNet, pmPpm: null, oppPpm: null });
    out.push(`approval ${L.date} ${L.pmNet}/${L.oppNet}`);
  }
  for (const k of ["h", "p"]) {
    const [slug, role] = NAME[k];
    if (csv.includes(`\n${L.date},${slug},`)) continue;
    let a, d, u, note;
    if (L.approve) { const i = k === "h" ? 0 : 1; a = L.approve[i]; d = L.disapprove[i]; u = L[k][2]; note = `Rating of performance, Nov 1984: approve = very good + good ${a}, disapprove = poor + very poor ${d}, undecided column = fair ${u}; not the approve/disapprove question the Morgan and Newspoll rows ask. ${L.src}`; }
    else { const v = L[k]; a = v[0] + v[1]; d = v[3] + v[4]; u = v[2]; note = `Rating of performance, July 1984: very good ${v[0]}, good ${v[1]}, fair ${v[2]}, poor ${v[3]}, very poor ${v[4]}, don't know ${v[5]}. approve = very good + good, disapprove = poor + very poor, undecided column = fair; not the approve/disapprove question the Morgan and Newspoll rows ask. ${L.src}`; }
    csv += [L.date, slug, role, "performance-rating-5pt", a, d, u, "all voters", L.n, L.pollster, L.basis, q(note), L.id, `https://www.newspapers.com/image/${L.id}/`].join(",") + "\n";
    out.push(`csv ${L.date} ${slug} ${a}/${d}`);
  }
}
ca.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
// McNair Anderson July 1985
const rows = D.cyclePolls["1987"];
if (!rows.some((r) => r.firm === "McNair Anderson" && r.date === "1985-07-14")) {
  const p = { date: "1985-07-14", firm: "McNair Anderson", lnp: 48, alp: 42, grn: null, onp: null, dem: 9, dlp: null, oth: 1, sample: 2027 };
  p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1984"], p) * 10) / 10;
  p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10;
  p.tppEra = "1984";
  rows.push(p);
  const k = "1987|McNair Anderson";
  D.cyclePollBases[k] = (D.cyclePollBases[k] || "") + " [1985-07-14] The Gallup poll by the McNair Anderson organisation for the Sydney Morning Herald, 2,027 voters in all 148 electorates over two weekends in July 1985 (the date is the last of them; the weekends are inferred as 6-7 and 13-14 July from the Saturday 20 July release), reported in the Sydney Morning Herald of 21 July 1985 (page 2, newspapers.com, headed 'PM's support plunges'): Coalition 48, Labor 42, Democrats 9, others 1. No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1984]). The same article prints Mr Hawke's approval at 53 (down 7) and Mr Peacock's at 51 (up 1) with no disapproval figure, so no leader row is filed.";
  out.push(`McNair 1985-07-14 2PP ${p.tpp_alp}`);
}
console.log(out.length ? out.join("\n") : "no changes");
if (out.length && apply) {
  for (const b of Object.keys(D.cyclePolls)) D.cyclePolls[b].sort((a, c) => (a.date < c.date ? -1 : a.date > c.date ? 1 : a.firm === "Election" ? 1 : c.firm === "Election" ? -1 : 0));
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  writeFileSync(csvPath, csv);
}
