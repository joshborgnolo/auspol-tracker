#!/usr/bin/env node
/* Polls of 1972 to 1991 the store lacked, from a check of every campaign from 1974 to 1996 on 30 December 2026.
   1977: Table 6-5 of The Australian National Elections of 1977 (ed. Howard R. Penniman, American Enterprise Institute, 1979,
   p. 163; PDF page 176) lists every campaign poll with its sample. It gave three polls we lacked and ten missing samples.
   The rest were already read for data/trove-primary-vote.csv but never listed. Those that print no minor-party share
   carry no two-party figure. ANOP's October 1980 poll was listed as national; it was of the Government's 15 most marginal seats.
   Looked at and not added: Morgan Gallup, April and May 1985 (New South Wales State polls); Spectrum, "2 March 1983" (The Bulletin's
   52/42/5/1 is what the 27 February poll, 49/39/4/1 with 7 undecided, comes to with the undecided shared out).
   Idempotent. node .build/imports/bootstrap-gaps-1972-91.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";

const apply = process.argv.includes("--apply");
const read = (f) => JSON.parse(readFileSync(`data/${f}.json`, "utf8"));
const trove = (id) => `https://trove.nla.gov.au/newspaper/article/${id}`;
const BOOK = "https://www.aei.org/wp-content/uploads/2018/02/The-Australian-National-Elections-1977.pdf#page=176";
const TABLE = "Table 6-5 of The Australian National Elections of 1977 (American Enterprise Institute, 1979), page 163";

/* v: L/NP, ALP, Democrats, others */
const ROWS = [
  { year: 1972, firm: "ANOP", date: "1972-09-15", approx: "month", v: [40, 52, null, null], url: trove(102003633),
    note: "ANOP’s poll after the August 1972 Budget. The report gave only Labor and the Coalition.",
    evidence: "The Canberra Times, 12 September 1972, page 2 (Trove 102003633): ANOP had Labor on 52% of 'the voting populace' and the Liberal-Country Party on 40%, published at the end of the week before. No day, sample, or other party is printed." },
  { year: 1972, firm: "ANOP", date: "1972-10-15", approx: "month", v: [42, 50, null, null], url: trove(110620248),
    note: "ANOP’s poll from late October 1972. The report gave only Labor and the Coalition.",
    evidence: "The Canberra Times, 14 November 1972, page 2 (Trove 110620248): at the end of October ANOP had Labor on 50, and all three pollsters had the Government around 42. It discusses State breakdowns, so the poll was national. ANOP's later poll of marginal seats, reported on 27 November (Trove 110622452), also had 50 and 42; it is a different poll and is not listed, because the report doesn't say how many seats." },
  { year: 1974, firm: "ANOP", date: "1973-07-15", approx: "month", v: [43, 51, null, null], url: trove(282085883),
    note: "ANOP’s poll from late July 1973. The reports gave only Labor and the Coalition.",
    evidence: "The Queanbeyan Age, 22 August 1973, page 3 (Trove 282085883): Labor 51, the Opposition 43, in 'the most recent A.N.O.P. poll'. The Bulletin of 1 September 1973 places it in late July and calls it national first preferences for the House." },
  { year: 1975, firm: "McNair Anderson", date: "1975-07-15", approx: "month", v: [54, 39, null, null], url: trove(250392148),
    note: "The Gallup Poll for July 1975. The report gave only Labor and the Coalition.",
    evidence: "Papua New Guinea Post-Courier, 25 July 1975, page 18 (Trove 250392148): Whitlam Government support fell to 39% in July 'according to the latest Gallup Poll', and the Liberal-Country Party rose 3% to 54%. Papers used 'Gallup Poll' for McNair Anderson's poll by then; Roy Morgan's polls of early July and early August had Labor on 33 and 36." },
  { year: 1977, era: "1975", firm: "ANOP", date: "1977-11-16", v: [40, 43, 13, 4], n: 1000, url: BOOK, mode: "Telephone",
    note: "ANOP’s first campaign poll of 1977, by telephone, for The National Times and Four Corners.",
    evidence: `${TABLE}: ANOP, 16 November 1977, by telephone, 1,000 people: ALP 43, L-NCP 40, Australian Democrats 13, Other 4.` },
  { year: 1977, era: "1975", firm: "ANOP", date: "1977-11-23", v: [42, 43, 12, 3], n: 500, url: BOOK, mode: "Telephone",
    note: "ANOP’s second campaign poll of 1977, by telephone, for The National Times and Four Corners. It was not officially released until after the election.",
    evidence: `${TABLE}: ANOP, 23 November 1977, by telephone, 500 people, not officially released until after the election: ALP 43, L-NCP 42, Australian Democrats 12, Other 3.` },
  { year: 1977, era: "1975", firm: "McNair Anderson", start: "1977-11-26", date: "1977-11-27", v: [45, 42, 9, 4], n: 1960, url: BOOK,
    note: "The Gallup Poll for The Herald and Weekly Times papers, two weeks before the election.",
    evidence: `${TABLE}: Australian Public Opinion Polls (McNair Anderson's Gallup Poll), 26-27 November 1977, 1,960 people: ALP 42, L-NCP 45, Australian Democrats 9, Other 4. The Canberra Times of 9 December 1977 (Trove 110882030) gives the Gallup Poll as 53-47 to the Government.` },
  { year: 1993, firm: "Newspoll", date: "1991-06-08", v: [45, 40, 9, 6], n: 1139, url: trove(118149112),
    note: "A Newspoll for The Australian on whether Paul Keating should replace Bob Hawke. Dated by the day it was reported; the fieldwork dates are not known.",
    evidence: "The Canberra Times, 8 June 1991, page 9 (Trove 118149112): 1,139 voters throughout the country; Labor 40 'at present' (32 under Keating), Coalition 45, Democrats 9, others 6. Taken before the Kirribilli agreement became public." },
];
/* the same table's samples, for polls already listed whose figures it repeats */
const SAMPLES = [["Morgan", "1977-10-30", 1055], ["Morgan", "1977-11-06", 1003], ["Morgan", "1977-11-13", 1035], ["Morgan", "1977-11-20", 1083], ["Morgan", "1977-11-27", 1245], ["Morgan", "1977-12-04", 2475],
  ["ANOP", "1977-12-02", 1410], ["Saulwick", "1977-11-27", 2000], ["Saulwick", "1977-12-07", 2000], ["McNair Anderson", "1977-12-04", 2048]];

const D = read("polls"), F = read("poll-wave-facts"), LEADS = read("poll-leads"), log = [];
const base = (year, firm, date, text) => {
  const k = `${year}|${firm}`, was = D.cyclePollBases[k], line = `[${date}] ${text}`;
  if (was && typeof was !== "string") throw new Error(`${k}: the basis is not a note`);
  if (!was?.includes(line)) { D.cyclePollBases[k] = was ? `${was} ${line}` : line; log.push(`note ${k} ${date}`); }
};
for (const r of ROWS) {
  const rows = D.cyclePolls[r.year], [lnp, alp, dem, oth] = r.v;
  if (r.era && lnp + alp + dem + oth !== 100) throw new Error(`${r.firm} ${r.date}: shares don't add to 100`);
  const p = { date: r.date, firm: r.firm, ...(r.start ? { dateStart: r.start } : {}), ...(r.approx ? { dateApprox: r.approx } : {}), ...(r.published ? { published: r.published } : {}),
    lnp, alp, grn: null, onp: null, dem, dlp: null, oth, tpp_lnp: null, tpp_alp: null, ...(r.era ? { tppEra: r.era } : { primaryOnly: true }), ...(r.n ? { sample: r.n } : {}), url: r.url, sourceNote: r.note };
  if (r.era) { p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS[r.era], p) * 10) / 10; p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10; }
  const i = rows.findIndex((x) => x.firm === p.firm && x.date === p.date);
  if (i < 0) { rows.push(p); log.push(`${r.year} ${p.firm} ${p.date}: L/NP ${lnp}, ALP ${alp}, 2PP ${p.tpp_alp}`); }
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.firm === "Election" ? 1 : b.firm === "Election" ? -1 : 0));
  base(r.year, r.firm, r.date, r.evidence + (r.era ? ` 2PP is implied last-election-flows (FLOW_ERAS[${r.era}]).` : ""));
  if (r.mode && !F.waves.some((w) => w.house === r.firm && w.end === r.date && w.field === "mode")) { F.waves.push({ house: r.firm, end: r.date, field: "mode", value: r.mode }); log.push(`fact ${r.firm} ${r.date}`); }
}
for (const [firm, date, n] of SAMPLES) {
  const p = D.cyclePolls[1977].find((x) => x.firm === firm && x.date === date);
  if (!p) throw new Error(`no ${firm} ${date}`);
  if (p.sample == null) { p.sample = n; log.push(`sample ${firm} ${date} ${n}`); }
}
const anop = D.cyclePolls[1980].find((p) => p.firm === "ANOP" && p.date === "1980-09-28");
if (!anop.cycleScope) {
  Object.assign(anop, { dateStart: "1980-09-27", published: "1980-10-03", cycleScope: "selected-seat-15", seatCount: 15,
    sourceNote: "ANOP polled the 15 seats the Government held by the least, for The Australian Financial Review. The reports gave only Labor and the Coalition." });
  log.push("1980 ANOP: 15 marginal seats");
}
base(1980, "ANOP", "1980-09-28", "Marked as 15 marginal seats on 30 December 2026. The Sydney Morning Herald of 3 October 1980 (page 1) says the Financial Review's ANOP poll was of the Government's 15 most vulnerable seats; Australia at the Polls: The National Elections of 1980 and 1983, page 162, says Labor led by four points in them, which ANOP took to mean two and a half nationally.");

const list = Array.isArray(LEADS) ? LEADS : LEADS.leads || Object.values(LEADS).find(Array.isArray);
const BOOK_1980 = "Australia at the Polls: The National Elections of 1980 and 1983 (American Enterprise Institute, 1983), pp. 162-163";
for (const x of [
  { year: 1980, house: "Spectrum (The Australian)", fieldwork: "27-28 Sep and 11-12 Oct 1980", published: "1980-10-06; 1980-10-15", seen: "telephone polls, Labor four points ahead in both; no party's share given", source: BOOK_1980, why: "the lead alone", status: "open: needs The Australian of 6 and 15 October 1980. Canberra Times front and second pages of 6, 7, 8, 15, 16, and 17 October don't carry the figures" },
  { year: 1980, house: "ANOP (marginal seats, second wave)", fieldwork: "13-14 Oct 1980", published: "1980-10-17", seen: "re-interviews by telephone; Labor's lead had grown to 7.5 points nationally, by ANOP's reckoning", source: BOOK_1980, why: "the lead alone", status: "open: needs The Australian Financial Review of 17 October 1980" },
  { year: 1983, house: "Spectrum (The Australian), '2 March'", seen: "ALP 52, L-NCP 42, Democrats 5, others 1, dated 2 March by The Bulletin of 15 March 1983 and by Wikipedia after it", source: "https://nla.gov.au/nla.obj-1604878659", why: "The listed 27 February poll (49/39/4/1, 7 undecided) comes to 53/42/4/1 with the undecided shared out, and The Australian published it about 2 March, so this looks like the same poll", status: "not filed as a second poll; open: The Australian of 2-4 March 1983 would settle it" },
  { year: "1974-77", house: "Count of the polls taken", seen: "Between the 1974 and 1975 elections: Morgan 32, McNair Anderson 20, ANOP and the Age Poll at least 12 between them. In 1976: McNair Anderson 6, Age Poll 3, ANOP 2. In 1977 before the campaign: McNair Anderson in February and every month but March and July, Age Poll 4, ANOP in February and early October", source: BOOK.replace("176", "155") + " (pp. 142-143)", why: "We list 4 of McNair Anderson's 20 for 1974-75, 5 of its 6 for 1976, and none of ANOP's of 1976 and early 1977. Morgan and the Age Poll are complete", status: "open: McNair Anderson's were in The Sun News-Pictorial, The Herald, The Sun, and The Sun-Herald; ANOP's in The Australian and The National Times. About 35 unread Trove articles were read on 30 December 2026 and had none of them" },
  { year: 1972, house: "ANOP (marginal seats)", published: "1972-11-27", seen: "Labor 50, Government 42 in seats 'considered marginal'", source: trove(110622452), why: "the number of seats, sample, and dates are not printed", status: "open" },
  { year: 1977, house: "ANOP", fieldwork: "1-8 Oct 1977", seen: "Labor three points ahead, Democrats 8", source: BOOK, why: "no other share given", status: "open" },
  { year: 1993, house: "Ramis Corporation (Sunday Age)", published: "1993-02-28", seen: "Labor 41, Coalition 36, undecided 16", source: trove(127198931), why: "the report doesn't say whether it was national or Victorian", status: "open: needs The Sunday Age of 28 February 1993" },
  { year: 1988, house: "Morgan Gallup", fieldwork: "Feb 1988", seen: "ALP 43 (up 2), L-NP 36 (down 3)", source: trove(101984028), why: "conflicts with both listed February polls (45/46 and 41/48)", status: "open: needs The Bulletin of 23 March 1988" },
  { year: 1995, house: "Morgan", published: "1995-07-24", seen: "ALP 41 (down 2), Coalition 51 (up 3)", source: trove(128289260), why: "conflicts with the listed 22 July poll (40.5/45)", status: "open: needs The Bulletin of late July 1995" },
]) if (!list.some((y) => y.house === x.house && y.year === x.year && y.seen === x.seen)) { list.push(x); log.push(`lead ${x.year} ${x.house}`); }
for (const [end, value] of [["1977-11-16", "The National Times"], ["1977-11-23", "The National Times"], ["1980-09-28", "AFR"]])
  if (!F.waves.some((w) => w.house === "ANOP" && w.end === end && w.field === "client")) { F.waves.push({ house: "ANOP", end, field: "client", value }); log.push(`client ANOP ${end}`); }
F.waves.sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field));
console.log(log.join("\n") || "nothing to do");
if (apply) for (const [f, d] of [["polls", D], ["poll-wave-facts", F], ["poll-leads", LEADS]]) writeAtomic(`data/${f}.json`, JSON.stringify(d, null, 2) + "\n");
