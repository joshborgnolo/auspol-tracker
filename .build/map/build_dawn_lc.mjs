/* build_dawn_lc.mjs: who sat in the Legislative Councils that only the Dawn map shows, Western Australia's, Tasmania's
   and South Australia's of 2018: map/data/senate-wa17|wa21|wa25|tas14|tas18|tas21|tas24|tas25|sa18.json, in the shape
   of the other states' councils.
     node .build/map/build_dawn_lc.mjs, then git add the files (the page asks for each by its stamp)

   WESTERN AUSTRALIA. The members each election returned, in the order they were elected, with their parties, from the
   Electoral Commission's count reports (read 25 December 2026):
     www.elections.wa.gov.au/sites/default/files/waec/sg_elections/LCDetailedResults/
       sg2017/<Region>_LCDetailedResults2017.xlsx, sg2021/<Region>_CalculationResults.xlsx,
       sg2025/Whole_of_State-Calculation_Steps_Report.xlsx
   The votes are from its results feed, filed with the Assembly's (src/wa/sg<year>-root.json). Members take their seats
   on 22 May: six from each of six regions in 2017 and 2021, and 37 from the whole state since 2025. Who presided and
   who led each side: Wikipedia's articles on the President of the Council, Sue Ellery, Peter Collier, Nick Goiran, and
   Alanna Clohesy (none names who led the Opposition there in May 2021).

   TASMANIA. Fifteen divisions with a member each. Two or three of them vote every May, for terms of six years, so a state
   election never fills the council. VOTES is the Electoral Commission's own record of who was elected where and when
     www.tec.tas.gov.au/legislative-council/LCHistory/Summary/2009-2017.html and 2018-present.html (read 25 December 2026),
   and a file is the council once its state election's year had held its votes. Parties: Wikipedia's lists of members,
   and for 2025 the Parliament's own list of 25 August 2026.

   SOUTH AUSTRALIA, 2018. Half its 22 members were elected that March and half in 2014 (Wikipedia's lists of members and
   its results of both elections, read 25 December 2026); the council is as it first sat, on 3 May, when Andrew McLachlan
   became its President. Dennis Hood had joined the Liberals nine days after the election, and John Darley had left the
   Xenophon Team in 2017. 2018's votes are the Electoral Commission's, filed with 2022's (senate-sa22.json's pvotes). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { steady } from "../steady-json.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.resolve(HERE, "../../map/data");
const PN = { ALP: "Australian Labor Party", LIB: "Liberal Party", NAT: "The Nationals", GRN: "Australian Greens", ONP: "One Nation", SFF: "Shooters, Fishers and Farmers", LDP: "Liberal Democrats", LCP: "Legalise Cannabis", AUC: "Australian Christians", AJP: "Animal Justice Party", DSP: "Daylight Saving Party", IND: "Independent" };
const die = (t) => { throw new Error(`wa-tas-lc: ${t}`); };
const count = (xs) => xs.reduce((o, x) => ((o[x] = (o[x] || 0) + 1), o), {});

/* ----- Western Australia ----- */
const WA = {
  wa17: { year: 2017, date: "2017-03-11", later: 2021, prev: 2013, tally: { ALP: 14, LIB: 9, NAT: 4, GRN: 4, ONP: 3, SFF: 1, LDP: 1 },
    roles: { president: "Kate Doust", leader: "Sue Ellery", oppLeader: "Peter Collier" },
    regions: {
      "Mining and Pastoral": "Stephen Dawson ALP, Jacqui Boydell NAT, Ken Baston LIB, Kyle McGinn ALP, Robin Scott ONP, Robin Chapple GRN",
      "Agricultural": "Martin Aldridge NAT, Darren West ALP, Jim Chown LIB, Colin de Grussa NAT, Laurie Graham ALP, Rick Mazza SFF",
      "South West": "Sally Talbot ALP, Steve Thomas LIB, Adele Farina ALP, Colin Tincknell ONP, Colin Holt NAT, Diane Evers GRN",
      "North Metropolitan": "Alannah MacTiernan ALP, Peter Collier LIB, Martin Pritchard ALP, Michael Mischin LIB, Alison Xamon GRN, Tjorn Sibma LIB",
      "East Metropolitan": "Alanna Clohesy ALP, Donna Faragher LIB, Samantha Rowe ALP, Matthew Swinbourn ALP, Tim Clifford GRN, Charles Smith ONP",
      "South Metropolitan": "Sue Ellery ALP, Nick Goiran LIB, Kate Doust ALP, Pierre Yang ALP, Aaron Stonehouse LDP, Simon O'Brien LIB" } },
  wa21: { year: 2021, date: "2021-03-13", later: 2025, prev: 2017, tally: { ALP: 22, LIB: 7, NAT: 3, LCP: 2, GRN: 1, DSP: 1 },
    roles: { president: "Alanna Clohesy", leader: "Sue Ellery" },
    regions: {
      "Mining and Pastoral": "Stephen Dawson ALP, Kyle McGinn ALP, Peter Foster ALP, Rosetta Sahanna ALP, Wilson Tucker DSP, Neil Thomson LIB",
      "Agricultural": "Darren West ALP, Colin de Grussa NAT, Shelley Payne ALP, Sandra Carr ALP, Steve Martin LIB, Martin Aldridge NAT",
      "South West": "Sally Talbot ALP, Steve Thomas LIB, Alannah MacTiernan ALP, Jackie Jarvis ALP, Sophia Moermond LCP, James Hayward NAT",
      "North Metropolitan": "Pierre Yang ALP, Peter Collier LIB, Martin Pritchard ALP, Ayor Makur Chuot ALP, Dan Caddy ALP, Tjorn Sibma LIB",
      "East Metropolitan": "Alanna Clohesy ALP, Samantha Rowe ALP, Matthew Swinbourn ALP, Lorna Harper ALP, Donna Faragher LIB, Brian Walker LCP",
      "South Metropolitan": "Sue Ellery ALP, Nick Goiran LIB, Kate Doust ALP, Klara Andric ALP, Stephen Pratt ALP, Brad Pettitt GRN" } },
  wa25: { year: 2025, date: "2025-03-08", later: 2029, prev: 2021, tally: { ALP: 16, LIB: 10, GRN: 4, NAT: 2, ONP: 2, LCP: 1, AUC: 1, AJP: 1 },
    roles: { president: "Alanna Clohesy", leader: "Stephen Dawson", oppLeader: "Nick Goiran" },
    regions: { "": "Jackie Jarvis ALP, Simon Ehrenfeld LIB, Brad Pettitt GRN, Julie Freeman NAT, Rod Caddies ONP, Brian Walker LCP, Maryka Groenewald AUC, Matthew Swinbourn ALP, Nick Goiran LIB, Sophie McNeill GRN, Rob Horstman NAT, Stephen Dawson ALP, Steve Thomas LIB, Tim Clifford GRN, Kate Doust ALP, Phil Twiss LIB, Jess Beckerling GRN, Pierre Yang ALP, Steve Martin LIB, Samantha Rowe ALP, Neil Thomson LIB, Alanna Clohesy ALP, Tjorn Sibma LIB, Ayor Makur Chuot ALP, Michelle Hofmann LIB, Andrew O'Donnell ALP, Michelle Boylan LIB, Katrina Stratton ALP, Anthony Spagnolo LIB, Lauren Cayoun ALP, Klara Andric ALP, Parwinder Kaur ALP, Sandra Carr ALP, Dan Caddy ALP, Phil Scott ONP, Klasey Hirst ALP, Amanda Dorn AJP" } },
};
// the feed's party names, as this map's codes ("Other" is the ungrouped)
const FEED = [[/^WA Labor$/, "ALP"], [/^Liberal Party$/, "LIB"], [/NATIONALS/i, "NAT"], [/Greens/, "GRN"], [/One Nation/, "ONP"], [/^(Shooters|SFFPWA)/, "SFF"], [/^(Liberal Democrats)$/, "LDP"], [/^Libertarian$/, "LBT"], [/^Legalise Cannabis/, "LCP"], [/^Australian Christians$/, "AUC"], [/^Animal Justice/, "AJP"], [/^Daylight Saving/, "DSP"], [/^(Independent|Other)$/, "IND"], [/^Family First$/, "FFP"], [/^SUSTAINABLE AUSTRALIA/i, "SAP"], [/^WESTERN AUSTRALIA PARTY$/, "WAP"], [/^NO MANDATORY/, "NMV"], [/^Socialist Alliance$/, "SAL"], [/^Great Australian/, "GAP"], [/^Health Australia/, "HAP"], [/^Flux/, "FLUX"], [/^FLUORIDE/, "FFWA"], [/^Micro Business/, "MBP"], [/^Julie Matheson/, "JMWA"], [/^Liberals For Climate$/, "LFC"], [/^WAxit$/, "WAXIT"], [/^Stop Pedophiles/, "SPPK"]];
function waVotes(y) {
  const d = JSON.parse(fs.readFileSync(path.join(HERE, `src/wa/sg${y}-root.json`), "utf8")), votes = {};
  for (const r of d.LCCandidateParty) { const ab = (FEED.find(([re]) => re.test(r.Party)) || die(`${y}: no code for ${r.Party}`))[1]; votes[ab] = (votes[ab] || 0) + r.Votes_Counted; }
  const formal = Object.values(votes).reduce((a, b) => a + b, 0);
  return { votes, formal, inf: d.LCCountProgress.Number_Voted - formal };
}
function wa(key) {
  const e = WA[key], v = waVotes(e.year), p = waVotes(e.prev), roleOf = Object.fromEntries(Object.entries(e.roles).map(([r, n]) => [n, r]));
  const senators = Object.entries(e.regions).flatMap(([rg, list]) => list.split(", ").map((t) => { const [, n, ab] = /^(.+) ([A-Z]+)$/.exec(t); return { n, st: "WA", ...(rg ? { rg } : {}), ab, pn: PN[ab] || die(`no name for ${ab}`), term: e.later, elected: e.year, ...(roleOf[n] ? { role: roleOf[n] } : {}) }; }));
  const got = count(senators.map((s) => s.ab));
  for (const k of new Set([...Object.keys(got), ...Object.keys(e.tally)])) if (got[k] !== e.tally[k]) die(`${key}: ${k} ${got[k]}, not ${e.tally[k]}`);
  if (senators.filter((s) => s.role).length !== Object.keys(e.roles).length) die(`${key}: a role with no member`);
  if (e.year < 2025 && Object.values(count(senators.map((s) => s.rg))).some((n) => n !== 6)) die(`${key}: a region without six members`);
  return { year: key, lc: true, asOf: `${e.year}-05-22`, date: e.date, dd: false, later: e.later, seatsN: senators.length, gov: "alp", prev: e.prev,
    source: `Western Australian Electoral Commission: the ${e.year} Legislative Council count reports and results, and the ${e.prev} results; the council as its term began`, senators,
    votes: v.votes, pvotes: p.votes, formal: v.formal, pformal: p.formal, inf: v.inf };
}

/* ----- Tasmania ----- */
// [polling day, division, who was elected, and "by" where it filled a vacancy]
const VOTES = [
  ["2009-05-02", "Mersey", "Mike Gaffney"], ["2009-05-02", "Windermere", "Ivan Dean"], ["2009-08-01", "Pembroke", "Vanessa Goodwin", "by"],
  ["2010-05-01", "Apsley", "Tania Rattray"], ["2010-05-01", "Elwick", "Adriana Taylor"],
  ["2011-05-07", "Derwent", "Craig Farrell", "by"], ["2011-05-07", "Launceston", "Rosemary Armitage"], ["2011-05-07", "Murchison", "Ruth Forrest"], ["2011-05-07", "Rumney", "Tony Mulder"],
  ["2012-05-05", "Hobart", "Rob Valentine"], ["2012-05-05", "Western Tiers", "Greg Hall"],
  ["2013-05-04", "Montgomery", "Leonie Hiscutt"], ["2013-05-04", "Nelson", "Jim Wilkinson"], ["2013-05-04", "Pembroke", "Vanessa Goodwin"],
  ["2014-05-03", "Huon", "Robert Armstrong"], ["2014-05-03", "Rosevears", "Kerry Finch"],
  ["2015-05-02", "Derwent", "Craig Farrell"], ["2015-05-02", "Mersey", "Mike Gaffney"], ["2015-05-02", "Windermere", "Ivan Dean"],
  ["2016-05-07", "Apsley", "Tania Rattray"], ["2016-05-07", "Elwick", "Josh Willie"],
  ["2017-05-06", "Launceston", "Rosemary Armitage"], ["2017-05-06", "Murchison", "Ruth Forrest"], ["2017-05-06", "Rumney", "Sarah Lovell"], ["2017-11-04", "Pembroke", "Jo Siejka", "by"],
  ["2018-05-05", "Hobart", "Rob Valentine"], ["2018-05-05", "Prosser", "Jane Howlett"],
  ["2019-05-04", "Montgomery", "Leonie Hiscutt"], ["2019-05-04", "Nelson", "Meg Webb"], ["2019-05-04", "Pembroke", "Jo Siejka"],
  ["2020-08-01", "Huon", "Bastian Seidel"], ["2020-08-01", "Rosevears", "Jo Palmer"],
  ["2021-05-01", "Derwent", "Craig Farrell"], ["2021-05-01", "Mersey", "Mike Gaffney"], ["2021-05-01", "Windermere", "Nick Duigan"],
  ["2022-05-07", "Elwick", "Josh Willie"], ["2022-05-07", "Huon", "Dean Harriss", "by"], ["2022-05-07", "McIntyre", "Tania Rattray"], ["2022-09-10", "Pembroke", "Luke Edmunds", "by"],
  ["2023-05-06", "Launceston", "Rosemary Armitage"], ["2023-05-06", "Murchison", "Ruth Forrest"], ["2023-05-06", "Rumney", "Sarah Lovell"],
  ["2024-05-04", "Elwick", "Bec Thomas", "by"], ["2024-05-04", "Hobart", "Cassy O'Connor"], ["2024-05-04", "Prosser", "Kerry Vincent"],
  ["2025-05-24", "Montgomery", "Casey Hiscutt"], ["2025-05-24", "Nelson", "Meg Webb"], ["2025-05-24", "Pembroke", "Luke Edmunds"],
];
// the 2017 redistribution's two new names: Apsley's member became McIntyre's, and Western Tiers gave way to Prosser
const RENAMED = { Apsley: "McIntyre" }, GONE = { "Western Tiers": "2018-05-05" }, NEW_MAP = "2017-11-30";
// a year each division votes, and every sixth from it
const CYCLE = { Derwent: 2015, Mersey: 2015, Windermere: 2015, Apsley: 2016, McIntyre: 2016, Elwick: 2016, Launceston: 2017, Murchison: 2017, Rumney: 2017, Hobart: 2018, "Western Tiers": 2018, Prosser: 2018, Montgomery: 2019, Nelson: 2019, Pembroke: 2019, Huon: 2020, Rosevears: 2020 };
const PARTIES = { ALP: ["Craig Farrell", "Josh Willie", "Sarah Lovell", "Jo Siejka", "Bastian Seidel", "Luke Edmunds"], LIB: ["Vanessa Goodwin", "Leonie Hiscutt", "Jane Howlett", "Nick Duigan", "Jo Palmer", "Kerry Vincent"], GRN: ["Cassy O'Connor"] };
const partyOf = (n) => (Object.entries(PARTIES).find(([, xs]) => xs.includes(n)) || ["IND"])[0];
const TAS = {
  tas14: { date: "2014-03-15", asOf: "2014-05-03", president: "Jim Wilkinson", tally: { IND: 12, LIB: 2, ALP: 1 } },
  tas18: { date: "2018-03-03", asOf: "2018-05-05", president: "Jim Wilkinson", tally: { IND: 9, LIB: 2, ALP: 4 } },
  tas21: { date: "2021-05-01", asOf: "2021-05-01", president: "Craig Farrell", tally: { IND: 6, LIB: 4, ALP: 5 } },
  tas24: { date: "2024-03-23", asOf: "2024-05-04", president: "Craig Farrell", tally: { IND: 7, LIB: 4, ALP: 3, GRN: 1 } },
  tas25: { date: "2025-07-19", asOf: "2025-05-24", president: "Craig Farrell", tally: { IND: 8, LIB: 3, ALP: 3, GRN: 1 } },
};
function tas(key) {
  const e = TAS[key], y = +e.asOf.slice(0, 4), sits = new Map();
  for (const [day, div, n, by] of VOTES) if (day <= e.asOf) sits.set(e.asOf > NEW_MAP ? RENAMED[div] || div : div, { n, day, by: !!by });
  for (const [div, day] of Object.entries(GONE)) if (day <= e.asOf) sits.delete(div);
  const senators = [...sits].map(([rg, x]) => {
    const [first, ab] = [CYCLE[rg] || die(`no cycle for ${rg}`), partyOf(x.n)]; let term = first; while (term <= y) term += 6; while (term - 6 > y) term -= 6;
    if (!x.by && +x.day.slice(0, 4) !== term - 6) die(`${key}: ${rg} voted in ${x.day}, not ${term - 6}`);
    return { n: x.n, st: "TAS", rg, ab, pn: ab === "GRN" ? "Tasmanian Greens" : PN[ab], term, elected: +x.day.slice(0, 4), ...(x.by ? { by: true } : {}), ...(x.n === e.president ? { role: "president" } : {}) };
  }).sort((a, b) => a.term - b.term || a.rg.localeCompare(b.rg));
  const got = count(senators.map((s) => s.ab));
  if (senators.length !== 15 || Object.keys({ ...got, ...e.tally }).some((k) => got[k] !== e.tally[k])) die(`${key}: ${senators.length} members, ${JSON.stringify(got)}`);
  if (!senators.some((s) => s.role)) die(`${key}: ${e.president} isn't a member`);
  return { year: key, lc: true, yearly: true, asOf: e.asOf, date: e.date, dd: false, seatsN: 15, gov: "lnp", source: "Tasmanian Electoral Commission: its record of Legislative Council elections since 2009", senators };
}

/* ----- South Australia, 2018 ----- */
const SA18 = {
  2018: "David Ridgway LIB, Emily Bourke ALP, Connie Bonaros SAB, Stephen Wade LIB, Justin Hanson ALP, Terry Stephens LIB, Frank Pangallo SAB, Irene Pnevmatikos ALP, Jing Lee LIB, Tammy Franks GRN, Clare Scriven ALP",
  2014: "Rob Lucas LIB, Russell Wortley ALP, John Darley ADV, John Dawkins LIB, Ian Hunter ALP, Michelle Lensink LIB, Tung Ngo ALP, Andrew McLachlan LIB, Mark Parnell GRN, Dennis Hood LIB, Kyam Maher ALP",
};
const SA_PN = { ALP: PN.ALP, LIB: PN.LIB, GRN: "The Greens", SAB: "Nick Xenophon's SA-BEST", ADV: "Advance SA" };
const SA_WAS = { "John Darley": "XEN", "Dennis Hood": "FFP" }, SA_ROLES = { "Andrew McLachlan": "president", "Rob Lucas": "leader" };
// 2014's first preferences (an "Independent" ticket named for a party counts as that party's)
const SA14 = { LIB: 363809, ALP: 312944, XEN: 130289, GRN: 65215, FFP: 44015, PUP: 16603, SFF: 13608, DIG: 9367, AJP: 8787, FLP: 7999, LDP: 6091, VEP: 4533, SPGN: 3884, FREE: 2831, NAT: 2268, MPP: 1560, KAP: 1503, FLT: 1363, IND: 4278 + 2789 + 2299 + 1944 + 1499 + 1341 + 112 };
function sa18() {
  const past = JSON.parse(fs.readFileSync(path.join(OUT, "senate-sa22.json"), "utf8"));
  const senators = Object.entries(SA18).sort((a, b) => b[0] - a[0]).flatMap(([y, list]) => list.split(", ").map((t) => { const [, n, ab] = /^(.+) ([A-Z]+)$/.exec(t); return { n, st: "SA", ab, pn: SA_PN[ab] || die(`no name for ${ab}`), term: +y + 8, elected: +y, ...(SA_WAS[n] ? { electedAs: SA_WAS[n] } : {}), ...(SA_ROLES[n] ? { role: SA_ROLES[n] } : {}) }; }));
  const got = count(senators.map((s) => s.ab)), want = { LIB: 9, ALP: 8, SAB: 2, GRN: 2, ADV: 1 }, sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  if (Object.keys({ ...got, ...want }).some((k) => got[k] !== want[k]) || count(senators.map((s) => s.elected))[2018] !== 11) die(`sa18: ${JSON.stringify(got)}`);
  // those elected in 2018 are the ones 2022's file has with four years to go, but for Ridgway, whose place Girolamo took in 2021
  const half = past.senators.filter((s) => s.term === 2026).map((s) => (s.n === "Heidi Girolamo" ? "David Ridgway" : s.n)).sort().join();
  if (half !== senators.filter((s) => s.elected === 2018).map((s) => s.n).sort().join()) die(`sa18: not the members 2022's file has: ${half}`);
  if (past.pformal !== sum(past.pvotes) || sum(SA14) !== 1010931) die(`sa18: votes of ${sum(past.pvotes)} and ${sum(SA14)}`);
  return { year: "sa18", lc: true, asOf: "2018-05-03", date: "2018-03-17", dd: false, later: 2026, seatsN: 22, gov: "lnp", prev: 2014,
    source: "Electoral Commission of South Australia: the 2018 Legislative Council results, and the 2014 results; the council as it first sat", senators,
    votes: past.pvotes, pvotes: SA14, formal: past.pformal, pformal: sum(SA14), inf: 44497 };
}

for (const [key, make] of [...Object.keys(WA).map((k) => [k, wa]), ...Object.keys(TAS).map((k) => [k, tas]), ["sa18", sa18]]) {
  const d = make(key); fs.writeFileSync(path.join(OUT, `senate-${key}.json`), steady(d));
  console.log(key, d.senators.length, JSON.stringify(count(d.senators.map((s) => s.ab))), d.formal ? `${d.formal} formal, ${d.inf} informal` : d.senators.map((s) => `${s.rg} ${s.term}`).join(", "));
}
