#!/usr/bin/env node
/* Gallup Poll (Australian Public Opinion Polls, the McNair Anderson house) 1976-79: voting waves from the SMH/Sun-Herald
   'How the parties fared' table (SMH 21 Aug 1977 p37) and wave articles, plus the Gallup 'approve the way X is handling his job'
   readings (SMH 26 Dec 1976 p5, 17 Apr 1977 p55, 25 Jun 1977 p4, 20 Nov 1977 p7 table, 21 Apr 1979 p2) as nets in cycleApproval.
   Idempotent. node .build/imports/bootstrap-gallup-1976-79-table.mjs [--apply] */
import { readFileSync, writeFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const apply = process.argv.includes("--apply");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const TAB = "SMH 21 Aug 1977 p37 (121330088), 'How the parties fared' table of Gallup poll results since the December 1975 election";
const W = [
  { c: "1977", era: "1975", date: "1976-04-15", approx: true, lnp: 53, alp: 41, dlp: 2, oth: 4, t: `April 1976 (month only; ${TAB}): Lib-NCP 53, ALP 41, DLP 2, Australia Party 2, others 2 (Australia Party and others held in Other).` },
  { c: "1977", era: "1975", date: "1976-06-15", approx: true, lnp: 53, alp: 43, dlp: 2, oth: 4, t: `June 1976 (month only; ${TAB}): Lib-NCP 53, ALP 43, DLP 2, Australia Party 2, others 2.` },
  { c: "1977", era: "1975", date: "1976-10-15", approx: true, lnp: 49, alp: 44, dlp: 2, oth: 5, t: `October 1976 (month only; ${TAB}): Lib-NCP 49, ALP 44, DLP 2, Australia Party 3, others 2.` },
  { c: "1977", era: "1975", date: "1976-12-12", lnp: 49, alp: 45, dlp: 2, oth: 4, n: 1980, t: `first two weekends of December 1976, 1,980 people aged 16 and over, published in the Sun-Herald of 26 December 1976 (page 5, 'Public approval of Mr Fraser as Prime Minister and Mr Whitlam ... is now almost equal', 122729642): Lib-NCP 49, ALP 45, DLP 2, Australia Party 2, others 2.` },
  { c: "1977", era: "1975", date: "1977-04-03", lnp: 47, alp: 44, dlp: 3, oth: 6, n: 1978, t: `the last weekend of March and first of April 1977, 1,978 people aged 16 and over, published in the Sun-Herald of 17 April 1977 (page 55, 121256184): Lib-NCP 47, ALP 44, DLP 3, Australia Party 4, others 2.` },
  { c: "1977", era: "1975", date: "1977-05-15", approx: true, lnp: 47, alp: 43, dlp: 3, oth: 7, t: `May 1977 (month only; ${TAB}): Lib-NCP 47, ALP 43, DLP 3, Australia Party 4, others 3.` },
  { c: "1977", era: "1975", date: "1977-06-12", lnp: 46, alp: 42, dem: 4, dlp: 3, oth: 5, n: 2035, t: `first two weekends of June 1977, 2,035 people aged 16 and over; the leader readings were published in the Herald of 25 June 1977 (page 4, 121385156) and the voting figures appear in ${TAB}: Lib-NCP 46, ALP 42, Australian Democrats 4, DLP 3, Australia Party 3, others 2 (Australia Party and others held in Other).` },
  { c: "1977", era: "1975", date: "1977-08-14", lnp: 43, alp: 44, dem: 7, dlp: 1, oth: 5, n: 1933, t: `first two weekends of August 1977, 1,933 adults in all electorates except the Northern Territory, published in the Sun-Herald of 21 August 1977 (page 37, 121330088): Lib-NCP 43, ALP 44, Australian Democrats 7, DLP 1, Australia Party 3, others 2.` },
  { c: "1980", era: "1977", date: "1979-04-15", approx: true, lnp: 44, alp: 45, partial: true, t: `April 1979 (month only; the Herald of Saturday 21 April 1979, page 2, 121303706, 'Popular opinion favours Hayden', prints only ALP 45, Liberal-NCP 44; the poll's other parties are not printed).` },
];
// approval nets: [bucket, date, approx, pmNet, oppNet, pm, opp, pmA, pmD, oA, oD, pollster-note-id]
const A = [
  ["1975", "1976-04-15", true, 22, -8, "malcolm_fraser", "gough_whitlam", [56, 34, 10], [42, 50, 8], "SMH 20 Nov 1977 p7 table (121223165) and 26 Dec 1976 p5 (122729642)", "122729642"],
  ["1975", "1976-08-15", false, 6, -6, "malcolm_fraser", "gough_whitlam", [49, 43, 8], [42, 48, 10], "SMH 26 Dec 1976 p5 table (122729642)", "122729642"],
  ["1975", "1976-12-12", false, 0, 0, "malcolm_fraser", "gough_whitlam", [47, 47, 6], [46, 46, 8], "SMH 26 Dec 1976 p5 (122729642), 1,980 people", "122729642"],
  ["1975", "1977-04-03", false, -10, -18, "malcolm_fraser", "gough_whitlam", [41, 51, 8], [37, 55, 8], "SMH 17 Apr 1977 p55 (121256184), 1,978 people; table in SMH 20 Nov 1977 p7", "121256184"],
  ["1975", "1977-06-12", false, -5, -2, "malcolm_fraser", "gough_whitlam", [44, 49, 7], [45, 47, 8], "SMH 25 Jun 1977 p4 (121385156), 2,035 people; disapprove from the SMH 20 Nov 1977 p7 table (121223165)", "121385156"],
  ["1975", "1977-08-14", false, -6, -5, "malcolm_fraser", "gough_whitlam", [43, 49, 8], [43, 48, 9], "SMH 20 Nov 1977 p7 table (121223165)", "121223165"],
  ["1975", "1977-11-13", false, -10, -11, "malcolm_fraser", "gough_whitlam", [41, 51, 8], [40, 51, 9], "SMH 20 Nov 1977 p7 (121223165), 2,043 people", "121223165"],
  ["1977", "1979-04-15", true, -10, 24, "malcolm_fraser", "bill_hayden", [41, 51, 8], [53, 29, 18], "SMH 21 Apr 1979 p2 (121303706)", "121303706"],
];
const out = [];
for (const w of W) {
  const rows = D.cyclePolls[w.c];
  const dup = rows.some((r) => r.firm === "McNair Anderson" && (w.approx ? r.date.slice(0, 7) === w.date.slice(0, 7) : Math.abs(Date.parse(r.date) - Date.parse(w.date)) < 6 * 864e5));
  if (dup) continue;
  const p = { date: w.date, firm: "McNair Anderson", lnp: w.lnp, alp: w.alp, grn: null, onp: null, dem: w.dem ?? null, dlp: w.dlp ?? null, oth: w.oth ?? null };
  if (w.n) p.sample = w.n;
  if (w.partial) { p.tpp_lnp = null; p.tpp_alp = null; p.primaryOnly = true; }
  else { p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS[w.era], p) * 10) / 10; p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10; p.tppEra = w.era; }
  if (w.approx) p.dateApprox = "month";
  rows.push(p);
  const k = `${w.c}|McNair Anderson`;
  D.cyclePollBases[k] = (D.cyclePollBases[k] || "") + ` [${w.date}] The Gallup Poll (Australian Public Opinion Polls, the McNair Anderson house), fieldwork ` + w.t + (w.partial ? " No 2PP is printed." : " No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[" + w.era + "]).") + (w.approx ? " The date is the middle of the printed month." : "");
  out.push(`${w.date} ALP ${w.alp} LNP ${w.lnp} 2PP ${p.tpp_alp}`);
}
const csvPath = "data/newspapers-leader-ratings.csv";
let csv = readFileSync(csvPath, "utf8");
const q = (s) => `"${s.replace(/"/g, '""')}"`;
for (const [b, date, approx, pmN, opN, pm, op, pmV, opV, src, id] of A) {
  const ca = D.cycleApproval[b];
  if (!ca.some((r) => r.firm === "McNair Anderson" && r.date === date)) {
    const r = { date, firm: "McNair Anderson", pmNet: pmN, oppNet: opN, pmPpm: null, oppPpm: null };
    if (approx) r.dateApprox = "month";
    ca.push(r); ca.sort((a, c) => (a.date < c.date ? -1 : a.date > c.date ? 1 : 0));
    out.push(`approval ${date} ${pmN}/${opN}`);
  }
  [[pm, "pm", pmV], [op, b === "1977" ? "opposition" : "opposition", opV]].forEach(([slug, role, v]) => {
    if (csv.includes(`\n${date},${slug},`)) return;
    const note = `Approval of the leader: ${v[0]} approve, ${v[1]} disapprove, ${v[2]} undecided ('approve or disapprove of the way X is handling his job'); The Gallup Poll (Australian Public Opinion Polls, the McNair Anderson house), all voters aged 16+. ${src}${approx ? "; the poll is dated to the printed month only" : ""}`;
    csv += [date, slug, role, "approve-disapprove", v[0], v[1], v[2], "all voters", "", "McNair Anderson (Gallup)", approx ? "printed-month" : "printed", q(note), id, `https://www.newspapers.com/image/${id}/`].join(",") + "\n";
    out.push(`csv ${date} ${slug} ${v[0]}/${v[1]}`);
  });
}
console.log(out.length ? out.join("\n") : "no changes");
if (out.length && apply) {
  for (const b of Object.keys(D.cyclePolls)) D.cyclePolls[b].sort((a, c) => (a.date < c.date ? -1 : a.date > c.date ? 1 : a.firm === "Election" ? 1 : c.firm === "Election" ? -1 : 0));
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  writeFileSync(csvPath, csv);
}
