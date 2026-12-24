/* Unit tests for the crosstab readers behind data/vote-switching.json and
   data/demographics.json – the parsers and gate in crosstab-parse.mjs, and
   crosstabOfHtml / decodeUx in crosstab-sources.mjs – against committed
   sources: a YouGov crosstab chart saved from e.infogram.com and the
   RedBridge report text extract-redbridge.mjs caches. Each layout a reader
   had to learn is pinned here. No network. Run: node .build/test-crosstabs.mjs */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { ROOT, crosstabOfHtml, decodeUx, is2025Vote } from "./crosstab-sources.mjs";
import {
  switchingOf, ygGroup, youGovDims, demosLabel, demosauMrpDemo, demosauMrpInteractiveDemo, redbridgeTable, resolveWaves,
  essentialWaves, essentialMatch,
  sharesProblem, dimsProblem, subgroupsProblem, totalProblem,
} from "./crosstab-parse.mjs";
import { harmonize, ageStandardise, DEMO_SETS, DEMO_SHARE } from "./newtracker/demo-groups.mjs";

const polls = JSON.parse(readFileSync(path.join(ROOT, "data", "polls.json"), "utf8")).polls;
const poll = (house, date) => polls.find((p) => p.pollster === house && p.date === date);
const demoWaves = JSON.parse(readFileSync(path.join(ROOT, "data", "demographics.json"), "utf8")).waves; // two-party sums are the whole point here; the data re-derives from the sources every regeneration, so leave the file in shape for them
const wave = (house, date) => demoWaves.find((w) => w.pollster === house && w.date === date);

// ---- YouGov: the 24 Aug 2026 crosstab --------------------------------------------
const t = crosstabOfHtml(readFileSync(path.join(ROOT, ".build/news24-src/ig-fixtures-2026-08-24/ig-YM46DvOTftyx9pNzV67y.html"), "utf8"));
assert.ok(t, "the crosstab sheet is found among the chart's sheets");
const d = youGovDims(t);
assert.deepEqual(d.total, { alp: 29, lnp: 21, onp: 26, grn: 12, oth: 12 }, "Total column, independents and Community Strong folded into oth");
assert.deepEqual(d.dims.gender.Men, { alp: 32, lnp: 23, onp: 24, grn: 10, oth: 10 });
// this wave headed its age columns "NET 18-34 | 35 - 49 | NET 50+"
assert.deepEqual(d.dims.age, {
  "18–34": { alp: 30, lnp: 12, onp: 15, grn: 26, oth: 17 },
  "35–49": { alp: 32, lnp: 19, onp: 26, grn: 13, oth: 10 },
  "50+": { alp: 27, lnp: 27, onp: 33, grn: 4, oth: 10 },
});
assert.deepEqual(d.dims.generation["Gen Z"], { alp: 33, lnp: 12, onp: 12, grn: 27, oth: 15 });
assert.deepEqual(d.dims.education.University, { alp: 32, lnp: 24, onp: 14, grn: 16, oth: 14 });
assert.equal(dimsProblem(d.dims), null, "every group passes the gate");
assert.equal(totalProblem(d.total, poll("YouGov", "2026-08-24")), null, "Total column matches the published primaries");
const s = switchingOf(t);
assert.deepEqual(s.rows.onp, { alp: 2, lnp: 4, onp: 90, grn: 1, ind: 0, oth: 2, "community-strong": 0 }, "2025 One Nation voters' row");
assert.deepEqual(Object.keys(s.rows).sort(), ["alp", "grn", "ind", "lnp", "onp", "oth"]);
assert.equal(sharesProblem(s.rows), null);

// 15 Dec 2026 dropped the year from the same six columns; the cells are the chart's
{
  const dec = switchingOf({
    head: ["", "Total", "Male", "Voted Labor", "Voted Coalition", "Voted Greens", "Other"],
    rows: [["Labor", "23", "23", "59", "3", "", "9"], ["Coalition", "24", "25", "13", "57", "", "9"], ["One Nation", "27", "27", "13", "34", "", "9"],
      ["The Greens", "16", "15", "10", "2", "", "9"], ["Community Strong Australia", "1", "1", "1", "0", "", "9"], ["Independent", "3", "3", "1", "1", "", "9"], ["Other", "6", "6", "3", "2", "", "9"]],
  });
  assert.deepEqual(dec.rows, {
    alp: { alp: 59, lnp: 13, onp: 13, grn: 10, "community-strong-australia": 1, ind: 1, oth: 3 },
    lnp: { alp: 3, lnp: 57, onp: 34, grn: 2, "community-strong-australia": 0, ind: 1, oth: 2 },
  }, "the year-less 2025-vote columns read; a bare Other (working status, housing) is no vote column");
  assert.equal(sharesProblem(dec.rows), null);
  for (const h of ["Voted Labor", "Voted Coalition", "Voted Greens", "Voted One Nation", "Voted Independent", "Voted Other", "Voted independent in 2025"]) assert.ok(is2025Vote(h), h);
  for (const h of ["Voted Labor in 2022", "Voted Yes", "Voted in 2023", "Other", "Labor"]) assert.ok(!is2025Vote(h), h + " is not the 2025 vote");
}

// ---- YouGov: the 27 Jan 2026 crosstab (pre-switching-columns) -----------------
/* Sky News Pulse, before the 2025-vote columns: the sheet keys on
   National | Male | Female, "National" is the whole poll restated (the
   `total` youGovDims hands back), and the Coalition prints as its parties –
   lnp sums as the reads accumulate. */
const tj = crosstabOfHtml(readFileSync(path.join(ROOT, ".build/news24-src/ig-fixtures-2026-01-27/ig-B9xevRv6O7Od5O3AHCQi.html"), "utf8"));
assert.ok(tj, "the pre-switching crosstab sheet is found among the chart's sheets");
assert.equal(ygGroup("National"), null, "the National column is not a group");
const dj = youGovDims(tj);
assert.deepEqual(dj.total, { alp: 31, lnp: 20, onp: 25, grn: 12, oth: 12 },
  "the National column, Liberal + LNP + National summed to the poll row's 20");
assert.equal(totalProblem(dj.total, poll("YouGov", "2026-01-27")), null, "National matches the published primaries");
assert.deepEqual(dj.dims.gender.Men, { alp: 35, lnp: 20, onp: 25, grn: 9, oth: 11 });
assert.deepEqual(dj.dims.age["18–24"], { alp: 36, lnp: 13, onp: 8, grn: 32, oth: 11 });
assert.deepEqual(dj.dims.age["65+"], { alp: 23, lnp: 33, onp: 34, grn: 1, oth: 9 });
assert.deepEqual(Object.keys(dj.dims.age), ["18–24", "25–34", "35–49", "50–64", "65+"], "the young band split this wave only");
assert.deepEqual(dj.dims.location.Rural, { alp: 23, lnp: 20, onp: 35, grn: 9, oth: 13 });
assert.deepEqual(dj.dims.state.Qld, { alp: 33, lnp: 18, onp: 28, grn: 11, oth: 10 });
assert.deepEqual(dj.dims.income["$50–99k"], { alp: 29, lnp: 21, onp: 31, grn: 9, oth: 10 });
assert.equal(dimsProblem(dj.dims), null, "every group passes the gate");

// every header style YouGov has used for these groups in 2026
const HEADERS = {
  "Age: 18-34": ["age", "18–34"], "Age: 35 - 49": ["age", "35–49"], "Age: 65+": ["age", "65+"],   // Feb–Mar
  "Age 18-34": ["age", "18–34"], "Age 50+": ["age", "50+"],                                        // Jun–Aug
  "NET 18-34": ["age", "18–34"], "35 - 49": ["age", "35–49"], "NET 50+": ["age", "50+"],           // 24 Aug
  "Aged 18-34": ["age", "18–34"], "Aged 35 - 49": ["age", "35–49"], "Aged 50+": ["age", "50+"],    // Sep on
  Male: ["gender", "Men"], Female: ["gender", "Women"],
  "Generation: GenZ": ["generation", "Gen Z"], "Generation: Boomer": ["generation", "Boomers"],
  "Generation GenZ": ["generation", "Gen Z"], "Generation Millennials": ["generation", "Millennials"],
  "Generation GenX": ["generation", "Gen X"], "Generation Boomer": ["generation", "Boomers"],
  "Generation Silent": ["generation", "Silent"],                                                    // 15 Dec 2026
  "Gen Z": ["generation", "Gen Z"], Boomer: ["generation", "Boomers"], "Silent Generation": ["generation", "Silent"], // 24 Mar
  "Up to Year 12 education": ["education", "Year 12 or less"], "TAFE/College education": ["education", "TAFE or college"],
  "Tertiary Education": ["education", "University"],
  "Region: Inner metro": ["location", "Inner metro"], "Region:  Provincial": ["location", "Provincial"],     // Feb–May
  "Region: Rural": ["location", "Rural"],
  "Inner Metropolitan": ["location", "Inner metro"], "Outer Metropolitan": ["location", "Outer metro"],    // Mar on
  Provincial: ["location", "Provincial"], Rural: ["location", "Rural"],
  NSW: ["state", "NSW"], VIC: ["state", "Vic"], QLD: ["state", "Qld"], SA: ["state", "SA"], WA: ["state", "WA"],
  "ACT/NT/TAS": ["state", "ACT/NT/Tas"],                                                                  // Jun on
  "Own outright": ["housing", "Own outright"], Mortgage: ["housing", "Mortgage"], Rent: ["housing", "Renting"], // 24 Mar
  "Housing: Own outright": ["housing", "Own outright"], "Housing: Mortgage-holder": ["housing", "Mortgage"],
  "Housing: Renter": ["housing", "Renting"],                                                              // Apr–May
  "Own home outright": ["housing", "Own outright"], "Mortgaging home": ["housing", "Mortgage"],
  "Renting home": ["housing", "Renting"],                                                                 // Jun on
  "Own home": ["housing", "Own outright"], "Mortgage home": ["housing", "Mortgage"],                      // 17 Nov on
  "Only English spoken at home": ["language", "English only"], "Other language spoken at home": ["language", "Other language"],
  // household income: the four-bracket scheme, and the two-bracket scheme it
  // replaced mid-2026 – the brackets ride in the label so the facet's pair
  // naming stays honest about which scheme a wave printed
  "Household income <50k": ["income", "Under $50k"], "Household income 50-99k": ["income", "$50–99k"],
  "Household income 100-149k": ["income", "$100–149k"], "Household income 150k+": ["income", "$150k+"],
  "Income: <100k": ["income", "Under $100k"], "Income less than $100k": ["income", "Under $100k"],
  "Income more than $100k": ["income", "$100k or more"],
  "<100k": ["income", "Under $100k"], ">100k": ["income", "$100k or more"],                               // 17 Nov on, prefix dropped
  // children at home (24 Mar 2026 on; the long negative from 7 Apr), working
  // status (2 Jun 2026 on) and self-assessed class (10 Feb 2026 on) —
  // facet-only dims, each spawning a family of spellings
  "No, I am neither a parent or guardian": ["children", "No children"],
  "Parental Status: Yes, children <18": ["children", "Children under 18"],
  "Yes, children <18": ["children", "Children under 18"], "No children": ["children", "No children"],
  "Parental Status: Yes, children 18+": ["children", "Children 18+"],
  "Full time": ["working", "Full time"], "Full time employed": ["working", "Full time"],
  "Part time employed": ["working", "Part time"], Retired: ["working", "Retired"],
  "Class: Working class": ["class", "Working class"], "Working class": ["class", "Working class"],
  "Class: Well off": ["class", "Well off"],
  // not read: the 2025 vote (the One Nation panel's)
  "Voted Labor in 2025": null,
};
for (const [h, want] of Object.entries(HEADERS)) assert.deepEqual(ygGroup(h), want, `header "${h}"`);

// News24 15 Dec 2026: generation headers have no colon. Canonical id and
// fieldwork stay on the same row; the source read, not a backfill, supplies them.
const latest = wave("YouGov", "2026-12-15");
assert.ok(latest, "the new YouGov wave stays in the demographics store");
assert.deepEqual(Object.keys(latest.dims.generation), ["Gen Z", "Millennials", "Gen X", "Boomers", "Silent"],
  "all five generation cohorts survive the read");
assert.equal(dimsProblem(latest.dims), null, "every latest group passes the shared field gates");
assert.equal(totalProblem(latest.total, poll("YouGov", "2026-12-15")), null, "latest National column still matches the poll row's primaries");

// the 24 Aug wave's place, housing and language columns
assert.deepEqual(d.dims.state.Qld, { alp: 27, lnp: 22, onp: 34, grn: 10, oth: 7 });
assert.deepEqual(Object.keys(d.dims.state), ["NSW", "Vic", "Qld", "SA", "WA", "ACT/NT/Tas"]);
assert.deepEqual(d.dims.location.Rural, { alp: 18, lnp: 21, onp: 35, grn: 12, oth: 15 });
assert.deepEqual(d.dims.housing.Renting, { alp: 29, lnp: 8, onp: 27, grn: 21, oth: 16 });
assert.deepEqual(d.dims.language["Other language"], { alp: 34, lnp: 22, onp: 22, grn: 15, oth: 8 });
// … and its income columns, in the two-bracket scheme of the time
assert.deepEqual(d.dims.income, {
  "Under $100k": { alp: 26, lnp: 17, onp: 34, grn: 13, oth: 10 },
  "$100k or more": { alp: 30, lnp: 23, onp: 23, grn: 12, oth: 11 },
}, "24 Aug 2026 printed the two-bracket income scheme");
// a group printed as two columns: 21 Apr 2026 carried income twice
// ("Household income: <100k" and "Income: <100k", figures identical) – the
// first sighting of the pair stands, folded party rows untouched
const dupOf = (offset) => ({ head: ["", "Total", "Household income: <100k", "Income: <100k"], rows: [
  ["Labor", "30", "29", String(29 + offset)],
  ["Coalition", "20", "19", String(19 + offset)],
  ["One Nation", "28", "29", String(29 + offset)],
  ["The Greens", "12", "13", String(13 + offset)],
  ["Independent", "4", "4", String(4 + offset)],
  ["Other", "6", "6", String(6 + offset)],
] });
assert.deepEqual(youGovDims(dupOf(0)).dims.income,
  { "Under $100k": { alp: 29, lnp: 19, onp: 29, grn: 13, oth: 10 } }, "an identical copy reads once");
assert.match(sharesProblem(youGovDims(dupOf(2)).dims.income), /sum to/, "a copy that disagrees stays and trips the gate");
// the 3 Nov 2026 PV table's education pair: bare "Up to Year 12" beside the
// series' "Up to Year 12 education", DISAGREEING – the series-named column
// reads (and a same-name conflict would still trip the gate for any other dim)
const eduDup = { head: ["", "Total", "Up to Year 12", "Up to Year 12 education", "TAFE/College education", "Tertiary Education"], rows: [
  ["Labor", "25", "24", "22", "30", "29"], ["Coalition", "23", "22", "24", "23", "23"],
  ["One Nation", "27", "32", "27", "20", "21"], ["The Greens", "13", "12", "14", "12", "13"],
  ["Community Strong Australia", "2", "2", "1", "3", "3"], ["Independent", "5", "3", "6", "7", "8"],
  ["Other", "5", "4", "5", "4", "3"]] };
assert.deepEqual(youGovDims(eduDup).dims.education["Year 12 or less"],
  { alp: 22, lnp: 24, onp: 27, grn: 14, oth: 12 }, "a disagreeing education duplicate reads the series-named column");
// … and the wave's own capture: education reads the named column, and every
// education group sums ~100 across the parties now the interloper is dropped
const t3 = crosstabOfHtml(readFileSync(path.join(ROOT, ".build/news24-src/ig-fixtures-2026-11-03/ig-hbIimtcTS0562loHae5L.html"), "utf8"));
const d3 = youGovDims(t3);
assert.deepEqual(d3.dims.education["Year 12 or less"], { alp: 22, lnp: 24, onp: 27, grn: 14, oth: 12 },
  "3 Nov 2026 education reads the named column");
assert.equal(sharesProblem(d3.dims.education), null, "education groups sum ~100 after the fold");

// ---- RedBridge: the first-preference table, read by its own column header ---------------
const RB_DIR = path.join(ROOT, ".build", "redbridge-src");
const rb = (month) => {
  const f = readdirSync(RB_DIR).find((x) => x.includes(`${month}-2026-federal-poll`) && x.endsWith(".txt"));
  assert.ok(f, `RedBridge ${month} 2026 text cached`);
  return redbridgeTable(readFileSync(path.join(RB_DIR, f), "utf8"));
};
// February: the Coalition as Liberal, Liberal National and National columns
const feb = rb("february");
assert.deepEqual(feb.columns, ["alp", "lnp", "lnp", "lnp", "onp", "grn", "oth"]);
assert.deepEqual(feb.total, { alp: 32, lnp: 19, onp: 28, grn: 12, oth: 9 });
assert.deepEqual(feb.dims.generation["Gen Z"], { alp: 30, lnp: 16, onp: 12, grn: 32, oth: 10 });
// April: a Country Liberal column as well
const apr = rb("april");
assert.deepEqual(apr.columns, ["alp", "lnp", "lnp", "lnp", "lnp", "onp", "grn", "oth"]);
assert.deepEqual(apr.dims.gender.Men, { alp: 35, lnp: 22, onp: 26, grn: 9, oth: 8 });
assert.deepEqual(apr.dims.education.University, { alp: 38, lnp: 23, onp: 16, grn: 12, oth: 11 });
// December 2025 and January 2026: no "First preference vote intention"
// subtitle yet – the numbered-table title is the anchor, and the header's
// last cell is one combined "LABOR 2PP" (its Figure caption above must not
// anchor, nor the 2PP column read as a party)
const dec = redbridgeTable(readFileSync(path.join(RB_DIR, "afr,-redbridge-group-and-accent-research-federal-poll.txt"), "utf8"));
assert.deepEqual(dec.columns, ["alp", "lnp", "onp", "grn", "oth"], "Dec 2025: one Coalition column, then LABOR 2PP breaks");
assert.deepEqual(dec.total, { alp: 35, lnp: 26, onp: 17, grn: 13, oth: 9 });
assert.deepEqual(dec.dims.generation["Gen Z"], { alp: 30, lnp: 26, onp: 5, grn: 33, oth: 6 });
assert.deepEqual(dec.dims.education["Below Year 12"], { alp: 28, lnp: 31, onp: 26, grn: 10, oth: 5 });
assert.equal(dimsProblem(dec.dims), null, "Dec 2025: every group sums to about 100");
assert.equal(totalProblem(dec.total, poll("RedBridge/Accent", "2025-12-12")), null, "Dec 2025: All voters matches the poll row");
const jan = rb("january");
assert.deepEqual(jan.columns, ["alp", "lnp", "lnp", "lnp", "lnp", "onp", "grn", "oth"], "Jan 2026: Coalition as four columns");
assert.deepEqual(jan.total, { alp: 34, lnp: 19, onp: 26, grn: 11, oth: 10 }, "Jan 2026: the four Coalition columns sum to the published 19");
assert.deepEqual(jan.dims.generation.Boomers, { alp: 35, lnp: 21, onp: 35, grn: 1, oth: 8 });
assert.deepEqual(jan.dims.gender.Women, { alp: 36, lnp: 19, onp: 23, grn: 13, oth: 9 });
assert.equal(dimsProblem(jan.dims), null, "Jan 2026: every group sums to about 100");
assert.equal(totalProblem(jan.total, poll("RedBridge/Accent", "2026-01-29")), null, "Jan 2026: All voters matches the poll row");
// August: one Coalition column, respondent-allocated two-party columns and N after the parties
const aug = rb("august");
assert.deepEqual(aug.columns, ["alp", "lnp", "onp", "grn", "oth"]);
assert.deepEqual(aug.dims.gender.Women, { alp: 28, lnp: 20, onp: 29, grn: 14, oth: 9 });
assert.deepEqual(Object.keys(aug.dims), ["softness", "generation", "gender", "location", "education", "housing"]);
assert.deepEqual(Object.keys(aug.dims.location), ["Inner metro", "Outer metro", "Provincial", "Rural"], "location labels tidied to YouGov's");
assert.deepEqual(aug.dims.location.Rural, { alp: 22, lnp: 17, onp: 41, grn: 8, oth: 12 });
assert.deepEqual(Object.keys(aug.dims.housing), ["Own outright", "Mortgage", "Renting and other"], "Renting and other keeps its name");
for (const [month, date] of [["february", "2026-02-27"], ["april", "2026-04-30"], ["may", "2026-05-28"],
                             ["june", "2026-06-26"], ["july", "2026-07-30"], ["august", "2026-08-28"]]) {
  const tb = rb(month);
  assert.equal(dimsProblem(tb.dims), null, `${month}: every group sums to about 100`);
  assert.equal(totalProblem(tb.total, poll("RedBridge/Accent", date)), null, `${month}: All voters row matches the published primaries`);
}
// a column it doesn't know is no table at all, never a guess
const odd = `First preference vote intention
                   Labor   Coalition   One Nation   Teals   Greens   Other
        All voters    29      22          28          5        10        6
    Gender
            Women     28      20          29          6        11        6`;
assert.equal(redbridgeTable(odd), null, "an unknown party column");

// the July 2025 fold table (AFR's four-party table folds One Nation into
// "Others"): the gate reads only the keys that printed, and compares totals
// only where BOTH sides carry the key – in either direction
const jul = wave("RedBridge/Accent", "2025-06-30");
assert.ok(jul, "the July 2025 AFR fold wave is filed");
assert.equal(jul.source, "https://datawrapper.dwcdn.net/FexJm/2/");
assert.equal(jul.read, "published table");
assert.deepEqual(jul.total, { alp: 37, lnp: 31, grn: 11, oth: 21 }, "the four-party total sits with the poll row");
assert.equal(totalProblem(jul.total, poll("RedBridge/Accent", "2025-06-30")), null,
  "the fold-table total matches the poll row where both print");
const junPNG = poll("RedBridge/Accent", "2025-06-30");
assert.equal(totalProblem({ onp: junPNG.onp, ind: junPNG.ind }, jul.total), null,
  "polled figures the table folds away are no defect of the table");
assert.equal(totalProblem(jul.total, {}), null, "nothing to compare against is no defect");
assert.equal(sharesProblem(jul.dims.age), null, "four-party rows sum to 100 on their own");
assert.deepEqual(Object.keys(jul.dims.age["65+"]).sort(), ["alp", "grn", "lnp", "oth"], "no onp key in the fold wave");
assert.equal(jul.dims.age["65+"].grn, 1, "the 65+ Greens cell, kept from the embed's CSV");
assert.deepEqual(Object.keys(jul.dims.gender).sort(), ["Men", "Women"]);
assert.deepEqual(jul.dims.location["Inner metro"], { alp: 43, lnp: 29, grn: 11, oth: 17 });
assert.deepEqual(jul.dims.location["Rural"], { alp: 32, lnp: 32, grn: 8, oth: 28 });
assert.deepEqual(jul.dims.age["50–64"], { alp: 37, lnp: 34, grn: 5, oth: 24 });
assert.equal(sharesProblem(jul.dims.gender), null);

// the November 2025 wave (REDBRIDGE_NOV_DEMO): no Accent report ever existed,
// so the generational table enters by hand from the AFR piece's table as
// Wikipedia's subpopulation chapter transcribed it – pinned cell by cell so
// the transcription can't drift under a later "fix"
const nov = wave("RedBridge/Accent", "2025-11-13");
assert.ok(nov, "the November 2025 AFR wave is filed");
assert.equal(nov.source, "https://www.afr.com/politics/federal/one-nation-closing-in-on-coalition-as-ley-s-rating-hits-record-low-20251116-p5nfq2");
assert.equal(nov.read, "published table");
assert.deepEqual(nov.total, { alp: 38, lnp: 24, grn: 9, onp: 18, oth: 11 },
  "the printed five-party total maps the poll row's ind 11 to oth");
assert.equal(totalProblem(nov.total, poll("RedBridge/Accent", "2025-11-13")), null,
  "the total sits with the poll row");
assert.deepEqual(Object.keys(nov.dims), ["generation"], "the piece printed only the generational cut");
assert.deepEqual(Object.keys(nov.dims.generation), ["Gen Z", "Millennials", "Gen X", "Boomers"],
  "series labels, not the table's 'Baby boomers'");
assert.deepEqual(nov.dims.generation["Gen Z"], { alp: 51, lnp: 10, grn: 24, onp: 5, oth: 10 },
  "Gen Z lnp 10 is the cell the AFR prose itself quotes");
assert.deepEqual(nov.dims.generation["Millennials"], { alp: 34, lnp: 23, grn: 11, onp: 18, oth: 14 },
  "Millennials lnp 23 likewise");
assert.deepEqual(nov.dims.generation["Gen X"], { alp: 38, lnp: 26, grn: 6, onp: 20, oth: 10 },
  "Gen X lnp 26 is the table's Lib 22 + Nat 4 combined");
assert.deepEqual(nov.dims.generation["Boomers"], { alp: 34, lnp: 30, grn: 3, onp: 24, oth: 9 });
assert.ok(Object.values(nov.dims.generation).every((r) => Object.keys(r).length === 5),
  "Independents fold into Others across every group, as the table has it");
assert.equal(sharesProblem(nov.dims.generation), null, "every group row sums to 100");

// the shifts super-poll (June 2025 – March 2026 trend report, n=5,563): its
// five trend tables backfill state/generation/country/language on the July
// 2025 wave and file three previously unfiled waves – pinned cell by cell
assert.deepEqual(jul.dims.state, {
  NSW: { alp: 38, lnp: 30, grn: 9, oth: 23 }, Vic: { alp: 36, lnp: 31, grn: 12, oth: 21 },
  Qld: { alp: 32, lnp: 35, grn: 12, oth: 21 }, WA: { alp: 41, lnp: 31, grn: 11, oth: 17 } },
  "June states ride the wave's four-party fold (One Nation rises into Others)");
assert.deepEqual(jul.dims.generation, {
  "Gen Z": { alp: 41, lnp: 18, grn: 28, oth: 13 }, Millennials: { alp: 38, lnp: 22, grn: 14, oth: 26 },
  "Gen X": { alp: 36, lnp: 33, grn: 6, oth: 25 }, Boomers: { alp: 37, lnp: 42, grn: 2, oth: 19 } });
assert.deepEqual(jul.dims.country, {
  Australia: { alp: 36, lnp: 31, grn: 11, oth: 22 },
  "Another country": { alp: 44, lnp: 30, grn: 10, oth: 16 } });
assert.deepEqual(jul.dims.language, {
  "English only": { alp: 37, lnp: 31, grn: 11, oth: 21 },
  "Other language": { alp: 46, lnp: 24, grn: 13, oth: 17 } });
assert.equal(sharesProblem(jul.dims.state), null, "four-party state rows sum to 100");
assert.equal(sharesProblem(jul.dims.language), null, "four-party language rows sum to 100");

const sep = wave("RedBridge/Accent", "2025-09-08");
assert.ok(sep, "the September 2025 wave, unfiled since the protected tweet, is filed");
assert.equal(sep.read, "published table");
assert.deepEqual(sep.total, { alp: 35, lnp: 30, grn: 11, onp: 11, oth: 13 },
  "five-party as the shifts table prints it");
assert.equal(totalProblem(sep.total, poll("RedBridge/Accent", "2025-09-08")), null,
  "the total sits with the poll row");
assert.deepEqual(sep.dims.gender, {
  Men: { alp: 37, lnp: 32, grn: 7, onp: 12, oth: 12 },
  Women: { alp: 33, lnp: 29, grn: 14, onp: 11, oth: 13 } });
assert.deepEqual(sep.dims.generation, {
  "Gen Z": { alp: 33, lnp: 18, grn: 31, onp: 5, oth: 13 },
  Millennials: { alp: 38, lnp: 26, grn: 14, onp: 9, oth: 13 },
  "Gen X": { alp: 34, lnp: 32, grn: 7, onp: 14, oth: 13 },
  Boomers: { alp: 34, lnp: 38, grn: 2, onp: 14, oth: 12 } });
assert.deepEqual(sep.dims.country, {
  Australia: { alp: 33, lnp: 31, grn: 11, onp: 12, oth: 13 },
  "Another country": { alp: 41, lnp: 30, grn: 8, onp: 9, oth: 12 } });
assert.deepEqual(sep.dims.language, {
  "English only": { alp: 34, lnp: 31, grn: 11, onp: 11, oth: 13 },
  "Other language": { alp: 43, lnp: 21, grn: 15, onp: 9, oth: 12 } });
assert.deepEqual(sep.dims.state, {
  NSW: { alp: 34, lnp: 29, grn: 10, onp: 12, oth: 15 },
  Vic: { alp: 34, lnp: 32, grn: 12, onp: 9, oth: 13 },
  Qld: { alp: 31, lnp: 32, grn: 12, onp: 16, oth: 9 },
  WA: { alp: 44, lnp: 28, grn: 7, onp: 10, oth: 11 } });
assert.equal(sharesProblem(sep.dims.state), null, "five-party state rows sum to 100");

const nov26 = wave("RedBridge/Accent", "2025-11-26");
assert.ok(nov26, "the late-November 2025 wave is filed from the shifts tables");
assert.deepEqual(nov26.total, { alp: 35, lnp: 26, grn: 10, onp: 18, oth: 11 });
assert.equal(totalProblem(nov26.total, poll("RedBridge/Accent", "2025-11-26")), null,
  "the total sits with the poll row");
assert.deepEqual(nov26.dims.gender, {
  Men: { alp: 37, lnp: 26, grn: 8, onp: 19, oth: 10 },
  Women: { alp: 33, lnp: 26, grn: 13, onp: 16, oth: 12 } });
assert.deepEqual(nov26.dims.generation, {
  "Gen Z": { alp: 38, lnp: 18, grn: 27, onp: 8, oth: 9 },
  Millennials: { alp: 37, lnp: 23, grn: 14, onp: 15, oth: 11 },
  "Gen X": { alp: 33, lnp: 27, grn: 8, onp: 21, oth: 11 },
  Boomers: { alp: 33, lnp: 32, grn: 2, onp: 22, oth: 11 } });
assert.deepEqual(nov26.dims.country, {
  Australia: { alp: 33, lnp: 26, grn: 11, onp: 19, oth: 11 },
  "Another country": { alp: 44, lnp: 25, grn: 9, onp: 13, oth: 9 } });
assert.deepEqual(nov26.dims.language, {
  "English only": { alp: 34, lnp: 27, grn: 10, onp: 18, oth: 11 },
  "Other language": { alp: 44, lnp: 19, grn: 13, onp: 12, oth: 12 } });
assert.deepEqual(nov26.dims.state, {
  NSW: { alp: 35, lnp: 23, grn: 10, onp: 18, oth: 14 },
  Vic: { alp: 35, lnp: 30, grn: 11, onp: 14, oth: 10 },
  Qld: { alp: 32, lnp: 30, grn: 9, onp: 22, oth: 7 },
  WA: { alp: 39, lnp: 24, grn: 12, onp: 17, oth: 8 } });
assert.equal(sharesProblem(nov26.dims.generation), null);

assert.deepEqual(nov26.subgroups.map((sg) => sg.by[1]), ["gender", "housing", "stress"], "all three printed joint cuts are filed");
assert.equal(Object.values(nov26.subgroups).reduce((n, sg) => n + Object.values(sg.cells).reduce((m, rows) => m + Object.keys(rows).length, 0), 0), 36,
  "8 generation-by-gender, 12 generation-by-tenure and 16 generation-by-stress rows");
assert.deepEqual(nov26.subgroups[0].cells["Gen Z"].Women,
  { alp: 31, lnp: 16, onp: 6, grn: 37, oth: 10 });
assert.deepEqual(nov26.subgroups[1].cells.Millennials["Renting and other"],
  { alp: 34, lnp: 18, onp: 15, grn: 19, oth: 14 });
assert.deepEqual(nov26.subgroups[2].cells.Boomers["No stress at all"],
  { alp: 36, lnp: 37, onp: 17, grn: 1, oth: 9 });
assert.equal(subgroupsProblem(nov26.subgroups), null, "all 36 joint-cut rows sum to 100");
assert.match(subgroupsProblem([{ by: ["generation", "housing"], cells: { Boomers: { Renting: { alp: 70, lnp: 70 } } } }]), /shares sum to 140/,
  "the joint-cut gate rejects a misread row rather than filing it");

const jointReport = readFileSync(path.join(ROOT, ".build/cycle-sample-src/8b6902ba345d4e6497c0f1b39bcde025d7f4ee5b.txt"), "utf8");
const jointRows = (start, end, labels) => {
  const from = jointReport.indexOf(start), to = jointReport.indexOf(end, from);
  assert.ok(from >= 0 && to > from, `joint table is found: ${start}`);
  const out = {};
  let cohort = null;
  for (const raw of jointReport.slice(from, to).split("\n")) {
    const line = raw.trim();
    if (["Baby Boomers", "Gen-X", "Millennials", "Gen-Z"].includes(line)) {
      cohort = { "Baby Boomers": "Boomers", "Gen-X": "Gen X", "Gen-Z": "Gen Z", Millennials: "Millennials" }[line];
      out[cohort] = {};
      continue;
    }
    const label = labels.find((l) => line.startsWith(l + " "));
    if (!cohort || !label) continue;
    const cells = line.slice(label.length).trim().split(/\s+/).map(Number);
    assert.equal(cells.length, 6, `${cohort}, ${label}: five primaries plus Labor 2PP`);
    const canonical = { "Owned outright": "Own outright", "Owned with a mortgage": "Mortgage" }[label] || label;
    out[cohort][canonical] = Object.fromEntries(["alp", "lnp", "onp", "grn", "oth"].map((k, i) => [k, cells[i]]));
  }
  return out;
};
assert.deepEqual(nov26.subgroups, [
  { by: ["generation", "gender"], table: "Table 2",
    cells: jointRows("Table 2: Federal vote intention for the House of Representatives, by generation and gender.", "Figure 11:", ["Men", "Women"]) },
  { by: ["generation", "housing"], table: "Table 3",
    cells: jointRows("Table 3: Federal vote intention for the House of Representatives, by generation and home ownership.", "Figure 12:", ["Owned outright", "Owned with a mortgage", "Renting and other"]) },
  { by: ["generation", "stress"], table: "Table 4",
    cells: jointRows("Table 4: Federal vote intention for the House of Representatives, by generation and financial stress.", "Detailed breakout, 7-26 November", ["A great deal of stress", "Some stress", "Not much stress", "No stress at all"]) },
], "every joint-cut cell matches the committed native report text");

const shifts = wave("RedBridge/Accent", "2026-03-19");
assert.ok(shifts, "the March 2026 super-poll wave is filed no-aggregate under its parent house");
assert.equal(shifts.sample, 5563, "the report's super-poll n");
assert.equal("total" in shifts, false, "the report prints no all-voters topline, so none is filed");
assert.deepEqual(shifts.dims.gender, {
  Men: { alp: 32, lnp: 21, grn: 10, onp: 29, oth: 8 },
  Women: { alp: 30, lnp: 20, grn: 13, onp: 27, oth: 10 } });
assert.deepEqual(shifts.dims.generation, {
  "Gen Z": { alp: 33, lnp: 13, grn: 31, onp: 15, oth: 8 },
  Millennials: { alp: 32, lnp: 17, grn: 15, onp: 26, oth: 10 },
  "Gen X": { alp: 31, lnp: 19, grn: 8, onp: 33, oth: 9 },
  Boomers: { alp: 30, lnp: 27, grn: 3, onp: 32, oth: 8 } });
assert.deepEqual(shifts.dims.country, {
  Australia: { alp: 30, lnp: 21, grn: 12, onp: 28, oth: 9 },
  "Another country": { alp: 36, lnp: 20, grn: 10, onp: 26, oth: 8 } });
assert.deepEqual(shifts.dims.language, {
  "English only": { alp: 30, lnp: 20, grn: 12, onp: 29, oth: 9 },
  "Other language": { alp: 39, lnp: 20, grn: 15, onp: 16, oth: 10 } });
assert.deepEqual(shifts.dims.state, {
  NSW: { alp: 31, lnp: 20, grn: 11, onp: 28, oth: 10 },
  Vic: { alp: 29, lnp: 23, grn: 14, onp: 25, oth: 9 },
  Qld: { alp: 28, lnp: 22, grn: 10, onp: 33, oth: 7 },
  WA: { alp: 35, lnp: 19, grn: 12, onp: 27, oth: 7 } },
  "One Nation passes Labor in every printed state cut but Western Australia's");
assert.equal(sharesProblem(shifts.dims.country), null);
// the super-poll is hand-entered (REDBRIDGE_SHIFTS_DEMO) but its date sits
// inside the reader's candidate window – HAND_KEYS must keep the candidate
// loop off it, or both loops file it and the pair reads as a two-wave
// "series" to demographics.mjs's drop check (its state/country/language
// groups then false-alarm as dropped on 2026-10-21)
assert.equal(demoWaves.filter((w) => w.pollster === "RedBridge/Accent" && w.date === "2026-03-19").length, 1,
  "the super-poll wave is filed exactly once");
assert.equal(new Set(demoWaves.map((w) => w.pollster + "|" + w.date)).size, demoWaves.length,
  "no wave in demographics.json is filed twice");

// ---- EMRS: the hand-entered February 2026 Tasmanian-electorate cut --------------------
/* EMRS's federal Voting Intentions report of February 2026 (fieldwork
   16–19 Feb, n=953) charts first preferences by Tasmania's five federal
   electorates – the one release to do so; hand-entered in demographics.mjs
   (EMRS_DEMO), independents and minor parties folding into oth as the
   poll row's own table prints them. The wave rides only the facet's
   Other cuts tables: no common group spans state electorates. */
const emrs = wave("EMRS (Tas)", "2026-02-19");
assert.ok(emrs, "the February 2026 EMRS wave is filed");
assert.equal(emrs.source, "https://www.emrs.com.au/sites/default/files/documents/2026-02/EMRS%20-%20Federal%20Voting%20Intentions%20Report%20-%20February%202026.pdf");
assert.equal(emrs.read, "published table");
assert.equal(emrs.sample, 953, "the Tasmania-wide omnibus n, 174–223 a seat");
assert.deepEqual(Object.keys(emrs.dims), ["electorate"], "the seat cut is the wave's only dim");
assert.deepEqual(emrs.dims.electorate.Bass, { alp: 29, lnp: 24, grn: 15, onp: 25, oth: 8 });
assert.deepEqual(emrs.dims.electorate.Braddon, { alp: 31, lnp: 18, grn: 7, onp: 34, oth: 10 },
  "One Nation top at 34 in its strongest seat");
assert.deepEqual(emrs.dims.electorate.Lyons, { alp: 32, lnp: 19, grn: 9, onp: 29, oth: 11 });
assert.deepEqual(emrs.dims.electorate.Franklin, { alp: 34, lnp: 22, grn: 19, onp: 17, oth: 9 });
assert.deepEqual(emrs.dims.electorate.Clark, { alp: 27, lnp: 15, grn: 17, onp: 16, oth: 25 },
  "Wilkie's seat, other top at 25");
assert.deepEqual(emrs.total, { alp: 30, lnp: 19, grn: 13, onp: 24, oth: 13 });
assert.equal(dimsProblem(emrs.dims), null, "every seat's shares sum to about 100");
assert.equal(totalProblem(emrs.total, poll("EMRS (Tas)", "2026-02-19")), null,
  "the seat tables' all-Tasmania column sits with the poll row");

// ---- Resolve: decoding and the series ------------------------------------------------
assert.equal(decodeUx("2l"), 38);
assert.equal(decodeUx("2l.83"), 38.83, "the fraction rides verbatim");
assert.equal(decodeUx("31.88"), 22.88, "a value that looks plain is still obfuscated");
const enc = (v) => { const [i, f] = String(v).split("."); return (Number(i) ^ 123).toString(36) + (f ? "." + f : ""); };
const series = (pairs) => pairs.map(([date, v]) => ({ date, value: enc(v) }));
const q = { answers: [
  { answer: "ALP", age: [{ key: "age-18-34", timeseries: series([["12/04/2025", 40], ["14/09/2026", 28.5]]) }],
    gender: [{ key: "Male", timeseries: series([["14/09/2026", 27]]) }, { key: "QLD", timeseries: series([["14/09/2026", 99]]) }],
    states: [{ key: "National", timeseries: series([["14/09/2026", 27.5]]) }, { key: "Qld", timeseries: series([["14/09/2026", 24.25]]) },
             { key: "Rest of Australia", timeseries: series([["14/09/2026", 31]]) }] },
  { answer: "IND", age: [{ key: "age-18-34", timeseries: series([["14/09/2026", 6]]) }], gender: [] },
  { answer: "OTH", age: [{ key: "age-18-34", timeseries: series([["14/09/2026", 4.25]]) }], gender: [] },
  { answer: "UND", age: [{ key: "age-18-34", timeseries: series([["14/09/2026", 9]]) }], gender: [] },
] };
const rw = resolveWaves(q);
assert.equal(rw.length, 1, "months before the term are dropped");
assert.equal(rw[0].date, "2026-09-14");
assert.deepEqual(rw[0].dims, { age: { "18–34": { alp: 28.5, oth: 10.25 } }, gender: { Men: { alp: 27 } },
  state: { Qld: { alp: 24.25 }, "Rest of Australia": { alp: 31 } } },
  "IND and OTH fold into oth; the stray QLD key, National and undecided are ignored");
// the Feb 2026 Ley scenario is a point in the series, not a poll
const scen = resolveWaves({ answers: [{ answer: "ALP", age: [], gender: [{ key: "Male", timeseries: series([["12/02/2026", 31], ["14/02/2026", 33]]) }] }] });
assert.deepEqual(scen.map((w) => w.date), ["2026-02-14"], "the 12 Feb 2026 Ley scenario is dropped");

// ---- DemosAU chart labels -------------------------------------------------------------
assert.equal(demosLabel("gender", "Males"), "Men");
assert.equal(demosLabel("gender", "Females"), "Women");
assert.equal(demosLabel("age", "18-34"), "18–34");
assert.equal(demosLabel("education", "TAFE / Trade"), "TAFE");
assert.equal(demosLabel("location", "Inner Metro"), "Inner metro");
assert.equal(demosLabel("location", "Regional/Rural"), "Regional or rural");
assert.equal(demosLabel("housing", "Home Owner"), "Own outright", "Apr–Jul 2026's third bar, beside Renter and Mortgage Holder");
assert.equal(demosLabel("housing", "Own Home Outright"), "Own outright");
assert.equal(demosLabel("housing", "Mortgage holder"), "Mortgage");
assert.equal(demosLabel("housing", "Renter"), "Renting");
assert.equal(demosLabel("language", "English"), "English only");
assert.equal(demosLabel("language", "LOTE"), "Other language");
assert.equal(demosLabel("language", "Other language at home"), "Other language");
// the Income chart's brackets, tidied to YouGov's label scheme
assert.equal(demosLabel("income", "<$45K"), "Under $45k");
assert.equal(demosLabel("income", "$45-125K"), "$45–125k");
assert.equal(demosLabel("income", "$125K+"), "$125k+");

// ---- DemosAU (MRP): the reports' demographic trend pages ---------------------------------
{
  const src = (slug) => readFileSync(path.join(ROOT, ".build/demosau-src", slug + ".txt"), "utf8");
  const as = demosauMrpDemo(src("DemosAU-Report-Aug-Sept-2026-MRP-Model-1"));
  const mj = demosauMrpDemo(src("DemosAU-Report-May-July-2026-MRP-Model-"));
  assert.equal(as.period, "Aug-Sept 26", "the report's own model is each chart's last row");
  assert.deepEqual(Object.keys(as.history), ["Oct-Nov 25", "Feb-March 26", "May-July 26"]);
  assert.deepEqual(as.dims.gender, { Men: { alp: 26, grn: 11, oth: 11, lnp: 22, onp: 30 }, Women: { alp: 28, grn: 15, oth: 12, lnp: 22, onp: 23 } });
  // the printed titles tidied onto DEMOSAU_MRP_DEMO's names ("75,001-$125,000" lacks its "$")
  assert.deepEqual(Object.keys(as.dims.income), ["Under $45k", "$45–75k", "$75–125k", "$125–200k", "$200k+"]);
  assert.deepEqual(as.dims.state.ACT, { alp: 39, grn: 16, oth: 12, lnp: 21, onp: 12 });
  assert.deepEqual(as.dims.location["Reg & Rur"], { alp: 20, grn: 8, oth: 15, lnp: 23, onp: 34 });
  assert.deepEqual(as.dims.education["Less than year 12"], { alp: 26, grn: 7, oth: 12, lnp: 21, onp: 34 }, "the curly apostrophe");
  assert.equal(dimsProblem(as.dims), null);
  assert.equal(mj.period, "May-July 26");
  assert.deepEqual(as.history["May-July 26"], mj.dims, "the Aug–Sep report reprints the May–Jul model exactly");
  // the reprinted earlier models against the hand entries from their own reports
  const hand = (date) => wave("DemosAU (MRP)", date).dims;
  const sorted = (d) => JSON.parse(JSON.stringify(d, (k, v) => (v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v)));
  for (const r of [as, mj]) {
    assert.deepEqual(sorted(r.history["Oct-Nov 25"]), sorted(hand("2025-11-11")), `the ${r.period} report's Oct–Nov rows match the hand entries`);
    // one cell differs: both later reports reprint Feb–Mar's $45–75k as Greens 16 / One Nation 25,
    // the March report itself printed 14 / 27 – the hand entry keeps the original
    const fm = sorted(r.history["Feb-March 26"]);
    assert.deepEqual([fm.income["$45–75k"].grn, fm.income["$45–75k"].onp], [16, 25]);
    fm.income["$45–75k"] = { ...fm.income["$45–75k"], grn: 14, onp: 27 };
    assert.deepEqual(fm, sorted(hand("2026-03-03")), `the ${r.period} report's Feb–Mar rows match the hand entries but for that cell`);
  }
  // Oct–Nov summary pp. 8–9: every recalled-2025 cohort × location × age × education cell
  const switching = wave("DemosAU (MRP)", "2025-11-11").onp2025;
  const switchLocs = ["Inner metro", "Outer metro", "Reg & Rur"];
  const switchAges = ["18–34", "35–54", "55+"];
  const switchEduc = ["Less than year 12", "Year 12", "TAFE", "Undergraduate", "Postgraduate"];
  const switchCells = {
    lnp: [
      [[13, 11, 11, 6, 5], [18, 15, 15, 10, 9], [23, 20, 20, 12, 11]],
      [[18, 15, 15, 9, 7], [24, 21, 21, 13, 11], [30, 26, 27, 17, 15]],
      [[21, 18, 18, 11, 9], [28, 25, 25, 16, 14], [35, 31, 31, 20, 18]],
    ],
    alp: [
      [[3, 3, 3, 2, 1], [5, 4, 4, 2, 2], [7, 6, 6, 3, 3]],
      [[5, 4, 4, 2, 2], [7, 6, 6, 3, 3], [10, 8, 8, 5, 4]],
      [[6, 5, 5, 3, 2], [9, 7, 7, 4, 4], [12, 10, 10, 6, 5]],
    ],
  };
  assert.deepEqual(Object.keys(switching), ["lnp", "alp"]);
  for (const [cohort, locRows] of Object.entries(switchCells)) {
    assert.deepEqual(Object.keys(switching[cohort]), switchLocs);
    locRows.forEach((ageRows, li) => {
      assert.deepEqual(Object.keys(switching[cohort][switchLocs[li]]), switchAges);
      ageRows.forEach((expected, ai) => {
        const cell = switching[cohort][switchLocs[li]][switchAges[ai]];
        assert.deepEqual(Object.keys(cell), switchEduc);
        assert.deepEqual(switchEduc.map((ed) => cell[ed]), expected, `${cohort} ${switchLocs[li]} ${switchAges[ai]}`);
      });
    });
  }
  // the filed waves are the reader's output
  assert.deepEqual(wave("DemosAU (MRP)", "2026-09-19").dims, as.dims);
  assert.deepEqual(wave("DemosAU (MRP)", "2026-07-11").dims, mj.dims);
  // the older one-chart-per-dimension layout is refused, never misread
  assert.match(demosauMrpDemo(src("DemosAU-Federal-MRP-Model-FebMarch-2026-")).error, /gender: group .* isn't one this reader knows/);
  assert.match(demosauMrpDemo(src("DemosAU-Fed-Poll-May-2026-FINAL")).error, /no demographic trend pages/);
  // a row short a share is an error, not a partial group
  const short = src("DemosAU-Report-Aug-Sept-2026-MRP-Model-1").replace(/(Aug-Sept 26\s+26%\s+)11%\s+/, "$1");
  assert.match(demosauMrpDemo(short).error, /gender Men Aug-Sept 26: .* isn't one share per legend party/);
}

// ---- DemosAU (MRP): the native Q4 dashboard's demographic tables ----------------------
{
  const dashboard = JSON.parse(readFileSync(path.join(ROOT, ".build/demosau-src/National-MRP-Q4-2026.mrp.json"), "utf8")).data;
  const q4 = demosauMrpInteractiveDemo(dashboard);
  assert.equal(q4.error, undefined);
  assert.equal(q4.wave, "q4");
  assert.equal(q4.period, "Q4 2026");
  assert.deepEqual(q4.total, { alp: 25, lnp: 24, grn: 13, onp: 26, oth: 12 });
  assert.deepEqual(Object.fromEntries(Object.entries(q4.dims).map(([dim, rows]) => [dim, Object.keys(rows).length])),
    { gender: 2, age: 3, education: 5, income: 5, location: 3, state: 8 });
  assert.deepEqual(q4.dims.gender.Men, { alp: 26, lnp: 25, grn: 11, onp: 27, oth: 11 });
  assert.deepEqual(q4.dims.age["55+"], { alp: 25, lnp: 28, grn: 5, onp: 30, oth: 12 });
  assert.deepEqual(q4.dims.education["Year 12"], { alp: 26, lnp: 25, grn: 16, onp: 23, oth: 10 });
  assert.deepEqual(q4.dims.location["Reg & Rur"], { alp: 18, lnp: 25, grn: 9, onp: 34, oth: 14 });
  assert.deepEqual(q4.dims.state.ACT, { alp: 40, lnp: 22, grn: 16, onp: 10, oth: 12 });
  assert.deepEqual(q4.dims.income["$200k+"], { alp: 23, lnp: 35, grn: 8, onp: 23, oth: 11 });
  assert.equal(dimsProblem(q4.dims), null);
  assert.equal(totalProblem(q4.total, { alp: 25, lnp: 24, grn: 13, onp: 26, ind: 12 }), null);
  assert.equal(q4.dims.pastvote, undefined, "recalled vote stays out of the demographics dimensions");
  const missing = structuredClone(dashboard);
  delete missing.demo.find((s) => s.dim === "age").groups[0].waves.q4;
  assert.match(demosauMrpInteractiveDemo(missing).error, /age .* shares/);
  const changed = structuredClone(dashboard);
  changed.demo.find((s) => s.dim === "location").groups[0].waves.q4.ALP += 2;
  assert.match(demosauMrpInteractiveDemo(changed).error, /sum to 102, not 100/);
  const totalChanged = structuredClone(dashboard);
  totalChanged.national.at(-1).values.ALP += 2;
  assert.match(demosauMrpInteractiveDemo(totalChanged).error, /national q4.*sum to 102, not 100/);
}

// ---- Essential: the Primary Vote+ visuals, matched wave by wave ----------------------------
// the fold and the question filter, on a synthetic two-group wave
const essRow = (vis, ans, v) => `2026-09-30,primary,"Primary Vote+",${vis},${ans},${v}`;
const essCsv = ["date,dataset,question,visual,answer,value_pct",
  essRow("Overall", "Labor", 29), essRow("Overall", "TOTAL: Coalition", 22), essRow("Overall", "Greens", 12),
  essRow("Overall", "One Nation", 25), essRow("Overall", "Independent or Other Party", 9), essRow("Overall", "Undecided", 3),
  essRow("Male", "Labor", 26), essRow("Male", "TOTAL: Coalition", 24), essRow("Male", "Greens", 9),
  essRow("Male", "One Nation", 29), essRow("Male", "Independent or Other Party", 8), essRow("Male", "Undecided", 4),
  "2026-09-30,primary,\"Some other question\",Overall,Labor,50"].join("\n");
const mini = essentialWaves(essCsv).get("2026-09-30");
assert.deepEqual(mini.total, { alp: 29, lnp: 22, grn: 12, onp: 25, oth: 9, und: 3 }, "Independent/other is oth; undecided rides beside, never folded in");
assert.deepEqual(mini.dims.gender.Men, { alp: 26, lnp: 24, grn: 9, onp: 29, oth: 8, und: 4 });
assert.equal(Object.keys(mini.dims).length, 1, "age bars absent are simply absent; another question's row is ignored");
// the matcher: five days, nearest agreeing wave, nothing waved past 0.6 off
const mkWave = (a, l, o, g) => ({ total: { alp: a, lnp: l, onp: o, grn: g, oth: 10 }, dims: {} });
const two = new Map([["2026-09-30", mkWave(29, 22, 25, 12)], ["2026-10-03", mkWave(29.5, 22, 25, 12)]]);
assert.equal(essentialMatch(two, { date: "2026-09-29", alp: 29.2, lnp: 22, onp: 25, grn: 12 }), "2026-09-30", "the closer, nearest figure wins");
assert.equal(essentialMatch(two, { date: "2026-10-09", alp: 29, lnp: 22, onp: 25, grn: 12 }), null, "five days is the window");
assert.ok(!essentialMatch(new Map([["2026-09-30", mkWave(29, 20, 25, 12)]]), { date: "2026-09-29", alp: 29, lnp: 22, onp: 25, grn: 12 }), "0.6 off the published row never matches");
// the committed CSV keeps every on-file Essential row green end to end
const ew = essentialWaves(readFileSync(path.join(ROOT, "data", "essential-report.csv"), "utf8"));
for (const p of polls.filter((x) => x.pollster === "Essential" && x.date >= "2025-05-03")) {
  const dte = essentialMatch(ew, p);
  assert.ok(dte, `Essential ${p.date} matches a Primary Vote+ wave in the CSV`);
  const w = ew.get(dte);
  assert.equal(dimsProblem(w.dims), null, `Essential ${p.date}: every group sums to about 100`);
  assert.equal(totalProblem(w.total, p), null, `Essential ${p.date}: Overall matches the published primaries`);
}
const essSep = ew.get(essentialMatch(ew, poll("Essential", "2026-09-29")));
assert.deepEqual(essSep.dims.age["55+"], { alp: 25, lnp: 28, onp: 28, grn: 4, oth: 10, und: 5 });
assert.deepEqual(essSep.dims.gender.Men, { alp: 29, lnp: 25, onp: 28, grn: 9, oth: 6, und: 3 });

// ---- the gate --------------------------------------------------------------------------
assert.equal(sharesProblem({ Men: { alp: 50, lnp: 48 } }), null, "rounding passes");
assert.match(sharesProblem({ Men: { alp: 32, lnp: 13, onp: 4, grn: 2, oth: 28 } }), /sum to 79/, "a misread column fails");
assert.match(sharesProblem({ Men: { alp: NaN, lnp: 100 } }), /0 to 100/);
assert.match(sharesProblem({ Men: {} }), /0 to 100/);
assert.equal(dimsProblem({}), "no groups");
assert.equal(totalProblem({ alp: 30, onp: 29 }, { alp: 31, onp: 28 }), null, "a point of rounding passes");
assert.match(totalProblem({ alp: 30, onp: 26 }, { alp: 30, onp: 28 }), /onp total 26/);

// ---- the common groups the vote-by-group figures pool (newtracker/demo-groups.mjs) ----------
const sh = (alp, lnp, onp, grn, oth) => ({ alp, lnp, onp, grn, oth });
// YouGov: 18–34 joins; 35–49 and 50+ are other people and don't; the Silent generation doesn't
const yg = harmonize({ pollster: "YouGov", dims: {
  gender: { Men: sh(30, 20, 30, 10, 10), Women: sh(30, 20, 26, 14, 10) },
  age: { "18–34": sh(30, 12, 15, 26, 17), "35–49": sh(32, 19, 26, 13, 10), "50+": sh(27, 27, 33, 4, 9) },
  generation: { "Gen Z": sh(33, 12, 12, 27, 16), Boomers: sh(28, 30, 30, 4, 8), Silent: sh(25, 40, 25, 2, 8) },
  education: { "Year 12 or less": sh(26, 18, 34, 12, 10), "TAFE or college": sh(22, 17, 34, 10, 17), University: sh(30, 20, 20, 14, 16) },
} });
assert.deepEqual(Object.keys(yg.age), ["18–34"], "YouGov joins the age bands only at 18–34");
assert.deepEqual(Object.keys(yg.generation), ["Gen Z", "Boomers"], "the Silent generation has no common group");
assert.deepEqual(yg.education["TAFE or trade"], sh(22, 17, 34, 10, 17), "TAFE or college is TAFE or trade");
assert.deepEqual(Object.keys(yg.education), ["Year 12 or less", "TAFE or trade", "University"]);
// DemosAU: its bands match Resolve's; School and TAFE map across; a segment
// the printed table left off entirely stays null, never 0
const dm = harmonize({ pollster: "DemosAU", dims: {
  age: { "18–34": sh(31, 14, 16, 25, 14), "35–54": sh(28, 21, 27, 13, 11), "55+": sh(22, 26, 33, 6, 13) },
  education: { School: { alp: 26, lnp: 19, onp: 35, oth: 20 }, TAFE: sh(24, 20, 34, 11, 11), University: sh(30, 25, 18, 15, 12) },
} });
assert.deepEqual(Object.keys(dm.age), ["18–34", "35–54", "55+"]);
assert.deepEqual(dm.education["Year 12 or less"], sh(26, 19, 35, null, 20), "School is Year 12 or less; an unprinted party stays null, never a zero share");
// RedBridge: its two school rows merge 39:61
const rbH = harmonize({ pollster: "RedBridge/Accent", dims: {
  education: { "Below Year 12": sh(27, 25, 41, 3, 4), "Year 12": sh(28, 22, 17, 26, 7), "TAFE or trade": sh(26, 19, 37, 6, 12), University: sh(36, 26, 18, 13, 7) },
} });
const merged = rbH.education["Year 12 or less"];
for (const [k, want] of Object.entries({ alp: 27.61, lnp: 23.17, onp: 26.36, grn: 17.03, oth: 5.83 }))
  assert.ok(Math.abs(merged[k] - want) < 0.01, `RedBridge school rows merge 39:61 (${k} ${merged[k]})`);
// YouGov's SA, WA and ACT/NT/Tas are the Non-NSW/Vic/Qld bucket at their 2025 vote shares; all three or none –
// SA and WA also join as common groups of their own (Roy Morgan cuts them too), and the printed trio is itself
// a common group (YouGov as printed; DemosAU (MRP)'s Tas/ACT/NT merged MRP_TRIO-wise) – a Tas-alone or ACT-alone
// cut (Roy Morgan) never joins it
const ygPlace = harmonize({ pollster: "YouGov", dims: {
  state: { NSW: sh(29, 19, 26, 12, 15), SA: sh(34, 14, 40, 6, 6), WA: sh(37, 21, 21, 13, 8), "ACT/NT/Tas": sh(36, 21, 21, 8, 14) },
  location: { "Inner metro": sh(36, 24, 15, 12, 13), Rural: sh(18, 21, 35, 12, 15) },
  housing: { Renting: sh(29, 8, 27, 21, 16) }, language: { "English only": sh(28, 21, 27, 11, 14) },
} });
const rest = ygPlace.state["Non-NSW/Vic/Qld"];
for (const [k, want] of Object.entries({ alp: 35.809, lnp: 18.732, onp: 27.156, grn: 9.637, oth: 8.666 }))
  assert.ok(Math.abs(rest[k] - want) < 0.01, `YouGov's three smaller regions merge at 2025 vote shares (${k} ${rest[k]})`);
assert.deepEqual(Object.keys(ygPlace.state), ["NSW", "SA", "WA", "ACT/NT/Tas", "Non-NSW/Vic/Qld"]);
assert.deepEqual(ygPlace.state.SA, sh(34, 14, 40, 6, 6), "SA passes through as its own group");
assert.deepEqual(ygPlace.state.WA, sh(37, 21, 21, 13, 8), "WA passes through as its own group");
assert.deepEqual(ygPlace.state["ACT/NT/Tas"], sh(36, 21, 21, 8, 14), "YouGov's printed trio passes through as its own group");
// DemosAU (MRP): the trio merges Tas, ACT and NT at their shares of the trio's
// own 2025 formal vote (Tas 0.481, ACT 0.3805, NT 0.1385) – all three or none
const mrpTrio = harmonize({ pollster: "DemosAU (MRP)", dims: {
  state: { Tas: sh(30, 25, 20, 10, 15), ACT: sh(40, 20, 10, 20, 10), NT: sh(35, 30, 25, 5, 5) },
} });
const trio = mrpTrio.state["ACT/NT/Tas"];
assert.equal(Object.keys(mrpTrio.state).length, 1, "the merged trio is the MRP wave's only state group");
for (const [k, want] of Object.entries({ alp: 34.4975, lnp: 23.79, onp: 16.8875, grn: 13.1125, oth: 11.7125 }))
  assert.ok(Math.abs(trio[k] - want) < 0.01, `MRP's Tas/ACT/NT merge at the trio's 2025 vote split (${k} ${trio[k]})`);
assert.equal(harmonize({ pollster: "DemosAU (MRP)", dims: { state: { Tas: sh(30, 25, 20, 10, 15), ACT: sh(40, 20, 10, 20, 10) } } }).state,
  undefined, "an MRP wave missing a territory joins no state group");
const morganLike = harmonize({ dims: { state: { SA: sh(34, 14, 40, 6, 6), WA: sh(37, 21, 21, 13, 8) } } });
assert.deepEqual(Object.keys(morganLike.state), ["SA", "WA"],
  "a wave missing one of the three smaller regions doesn't join the Non-NSW/Vic/Qld bucket, but SA and WA still join on their own (Roy Morgan)");
const morganTas = harmonize({ pollster: "Roy Morgan", dims: { state: { Tas: sh(34, 30, 20, 10, 6), NSW: sh(29, 20, 25, 12, 14) } } });
assert.deepEqual(Object.keys(morganTas.state), ["NSW"], "Roy Morgan's Tas-alone cut never joins the trio (it renders as a solo point instead)");
assert.deepEqual(Object.keys(ygPlace.location), ["Inner metro", "Rural"]);
assert.deepEqual(ygPlace.housing.Renting, sh(29, 8, 27, 21, 16));
// DemosAU's Regional or rural is two common groups at once, and joins at neither
const dmPlace = harmonize({ pollster: "DemosAU", dims: {
  location: { "Inner metro": sh(32, 28, 18, 13, 9), "Outer metro": sh(28, 17, 27, 15, 13), "Regional or rural": sh(23, 16, 34, 8, 19) },
  housing: { "Own outright": sh(24, 25, 25, 10, 16), Mortgage: sh(28, 23, 26, 13, 10), Renting: sh(31, 13, 26, 16, 14) },
  language: { "English only": sh(25, 21, 27, 13, 14), "Other language": sh(38, 18, 18, 14, 12) },
} });
assert.deepEqual(Object.keys(dmPlace.location), ["Inner metro", "Outer metro"], "Regional or rural joins nowhere");
assert.deepEqual(Object.keys(dmPlace.housing), ["Own outright", "Mortgage", "Renting"]);
assert.deepEqual(Object.keys(dmPlace.language), ["English only", "Other language"]);
// RedBridge's Renting and other is wider than renters: it joins only at the owner groups
const rbPlace = harmonize({ pollster: "RedBridge/Accent", dims: {
  location: { "Inner metro": sh(30, 27, 21, 13, 9), "Outer metro": sh(37, 18, 27, 14, 4), Provincial: sh(25, 29, 24, 12, 10), Rural: sh(22, 17, 41, 8, 12) },
  housing: { "Own outright": sh(30, 29, 29, 5, 7), Mortgage: sh(29, 18, 33, 11, 9), "Renting and other": sh(29, 19, 21, 21, 10) },
} });
assert.deepEqual(Object.keys(rbPlace.location), ["Inner metro", "Outer metro", "Provincial", "Rural"]);
assert.deepEqual(Object.keys(rbPlace.housing), ["Own outright", "Mortgage"], "Renting and other joins nowhere");
// Resolve's four states join as they are
assert.deepEqual(Object.keys(harmonize({ pollster: "Resolve", dims: { state: {
  NSW: sh(28, 25, 29, 12, 6), Vic: sh(30, 24, 23, 15, 8), Qld: sh(24, 25, 28, 10, 13), "Rest of Australia": sh(31, 24, 24, 11, 10) } } }).state),
  ["NSW", "Vic", "Qld", "Non-NSW/Vic/Qld"]);
// income is read per house for the All-polls demographics facet, but the
// brackets share no cut point (and YouGov's are household, DemosAU's personal),
// so it joins no common group
assert.equal(harmonize({ pollster: "YouGov", dims: { income: { "Under $50k": sh(26, 20, 30, 14, 10), "$150k+": sh(38, 28, 18, 6, 10) } } }).income,
  undefined, "income joins no common group");
// working status: YouGov's three rows pass through as printed, live since Jun 2026
const ygWork = harmonize({ pollster: "YouGov", dims: { working: {
  "Full time": sh(33, 27, 17, 9, 14), "Part time": sh(36, 23, 14, 11, 16), Retired: sh(34, 34, 11, 6, 15) } } }).working;
assert.deepEqual(Object.keys(ygWork), ["Full time", "Part time", "Retired"]);
assert.deepEqual(ygWork.Retired, sh(34, 34, 11, 6, 15), "YouGov's Retired row passes through as printed");
// Newspoll's quarterly waves print the same three plus a not-working Other
// residual; the residual joins nothing (Newspoll is its only live printer)
const npWork = harmonize({ pollster: "Newspoll (pooled)", dims: { working: {
  "Full time": sh(35, 30, 13, 9, 13), "Part time": sh(36, 28, 12, 9, 15), Retired: sh(35, 35, 5, 10, 15), Other: sh(40, 23, 17, 8, 12) } } }).working;
assert.deepEqual(Object.keys(npWork), ["Full time", "Part time", "Retired"], "Newspoll's Other residual joins nothing");
// RedBridge's Oct 2025 detail sheet: the two working rows under its own
// words map across, Retired as printed; its Not working never joins either
const rbWork = harmonize({ pollster: "RedBridge/Accent", dims: { working: {
  "Working full time": sh(36, 30, 14, 8, 12), "Working part time": sh(34, 22, 11, 19, 14),
  "Not working": sh(40, 17, 16, 16, 11), Retired: sh(31, 38, 4, 16, 11) } } }).working;
assert.deepEqual(rbWork["Full time"], sh(36, 30, 14, 8, 12), "Working full time is the Full time group");
assert.deepEqual(rbWork["Part time"], sh(34, 22, 11, 19, 14), "Working part time is the Part time group");
assert.deepEqual(rbWork.Retired, sh(31, 38, 4, 16, 11));
assert.ok(!("Not working" in rbWork), "Not working joins nothing");
// a wave with no working dim emits no working set
assert.equal(harmonize({ pollster: "DemosAU", dims: { gender: { Men: sh(30, 30, 15, 10, 15), Women: sh(36, 24, 14, 10, 16) } } }).working,
  undefined, "a wave without the dim joins no working group");
// the July 2025 AFR fold table (One Nation folded into Others): harmonize
// keeps the unprinted party null on the common sets, never a zero share –
// a printed zero and an unfilled cell must not pool the same
const julFold = harmonize({ pollster: "RedBridge/Accent", dims: {
  gender: { Men: { alp: 39, lnp: 32, grn: 8, oth: 21 }, Women: { alp: 36, lnp: 30, grn: 13, oth: 21 } },
} });
assert.deepEqual(julFold.gender.Men, { alp: 39, lnp: 32, onp: null, grn: 8, oth: 21 }, "the folded-away party is null, not 0");
assert.deepEqual(julFold.gender.Women, { alp: 36, lnp: 30, onp: null, grn: 13, oth: 21 });
// a printed zero is a real figure and stays one
const printedZero = harmonize({ pollster: "YouGov", dims: { age: { "18–34": { alp: 30, lnp: 12, onp: 0, grn: 26, oth: 17 } } } });
assert.deepEqual(printedZero.age["18–34"], sh(30, 12, 0, 26, 17), "a party that printed 0 keeps 0");

// §7g-age: with the census age table, a house's bands are read at the common groups
{
  const ageDist = JSON.parse(readFileSync(path.join(ROOT, "data", "age-dist.json"), "utf8"));
  const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} v ${b}`);
  const ygA = harmonize({ pollster: "YouGov", dims: { age: {
    "18–34": sh(30, 12, 15, 26, 17), "35–49": sh(32, 19, 26, 13, 10), "50+": sh(27, 27, 33, 4, 9) } } }, { ageDist });
  assert.deepEqual(Object.keys(ygA.age), ["18–34", "35–54", "55+"], "YouGov's 35–49 and 50+ read at 35–54 and 55+");
  assert.deepEqual(ygA.age["18–34"], sh(30, 12, 15, 26, 17), "a printed band joins as printed");
  // 35–54 is mostly its 35–49, 55+ mostly its 50+; each sits between its neighbours
  for (const k of ["alp", "lnp", "onp", "grn", "oth"]) {
    const a = [32, 19, 26, 13, 10][["alp", "lnp", "onp", "grn", "oth"].indexOf(k)], b = [27, 27, 33, 4, 9][["alp", "lnp", "onp", "grn", "oth"].indexOf(k)];
    assert.ok(ygA.age["35–54"][k] >= Math.min(a, b) - 0.5 && ygA.age["35–54"][k] <= Math.max(a, b) + 0.5, `35–54 ${k} between 35–49 and 50+`);
    near(ygA.age["35–54"][k], a, Math.abs(b - a) * 0.5, `35–54 ${k} nearer 35–49`);
  }
  // where a house's edges ARE the common ones the read is exact (five bands to 18–34; 50–64 + 65+ = 50+)
  const five = { "18–24": sh(36, 13, 6, 34, 11), "25–34": sh(32, 14, 17, 23, 14), "35–54": sh(32, 20, 22, 13, 13), "55+": sh(29, 31, 26, 4, 10) };
  const r5 = ageStandardise(five, ageDist);
  assert.deepEqual(r5.read, ["18–34"], "only the unprinted group is read");
  const A = ageDist.adults, w1 = A.slice(0, 7).reduce((x, y) => x + y, 0), w2 = A.slice(7, 17).reduce((x, y) => x + y, 0);
  near(r5.shares["18–34"].grn, (34 * w1 + 23 * w2) / (w1 + w2), 1e-9, "18–34 from 18–24 and 25–34 is their adults-weighted mean");
  // a monotone read never leaves the printed range of a party's cells
  const np = ageStandardise({ "18–34": sh(32, 16, 15, 26, 11), "35–49": sh(33, 21, 22, 13, 11), "50–64": sh(30, 24, 28, 7, 11), "65+": sh(29, 34, 25, 3, 9) }, ageDist);
  assert.deepEqual(np.read, ["35–54", "55+"]);
  near(np.shares["55+"].grn, 4.5, 1.5, "55+ Greens between 50–64's 7 and 65+'s 3, nearer 65+");
  // gaps, a closed top or an unknown label read nothing; an unprinted party is read in no group
  assert.equal(ageStandardise({ "18–34": sh(30, 12, 15, 26, 17), "50+": sh(27, 27, 33, 4, 9) }, ageDist), null, "a gap reads nothing");
  assert.equal(ageStandardise({ "18–34": sh(30, 12, 15, 26, 17), "35–64": sh(27, 27, 33, 4, 9) }, ageDist), null, "a closed top reads nothing");
  assert.equal(ageStandardise({ "Under 35": sh(30, 12, 15, 26, 17), "35+": sh(27, 27, 33, 4, 9) }, ageDist), null);
  const fold = ageStandardise({ "18–34": { alp: 40, lnp: 20, grn: 20, oth: 20 }, "35–49": { alp: 38, lnp: 26, grn: 10, oth: 26 }, "50+": { alp: 36, lnp: 40, grn: 3, oth: 21 } }, ageDist);
  assert.equal(fold.shares["55+"].onp, undefined, "a party the table folds away is read nowhere");
  // without the table, harmonize is as before §7g-age
  assert.deepEqual(Object.keys(harmonize({ dims: { age: { "18–34": sh(30, 12, 15, 26, 17), "35–49": sh(32, 19, 26, 13, 10), "50+": sh(27, 27, 33, 4, 9) } } }).age), ["18–34"]);
}

// every common group has a population share for its sampling-error floor
for (const set of DEMO_SETS) for (const g of set.groups) assert.ok(DEMO_SHARE[g] > 0 && DEMO_SHARE[g] < 1, `share for ${g}`);

// ---- vote-switching: DemosAU (MRP)'s 2025-vote charts, measured ---------------------------
/* The measurer renders the PDF, so this holds its filed output to the report
   text instead: every share the chart prints as a label (small segments go
   unlabelled) must appear, in legend order, among the measured shares of its
   row. The chart is the report's own model's: "By 2025 Election Result"
   (Feb–Mar 2026, one chart) or the block under the period title on the
   "Past Federal Vote" page. */
{
  const vsWaves = JSON.parse(readFileSync(path.join(ROOT, "data", "vote-switching.json"), "utf8")).waves;
  const PK = { ALP: "alp", LNP: "lnp", GRN: "grn", ONP: "onp", OTH: "oth" };
  const printed = (slug, period) => {
    const lines = readFileSync(path.join(ROOT, ".build/demosau-src", slug + ".txt"), "utf8").split("\n");
    let i = lines.findIndex((l) => /^\s*(Past Federal Vote|By 2025 Election Result)\s*$/.test(l));
    if (period) i = lines.findIndex((l, j) => j > i && l.trim() === period);
    const li = lines.findIndex((l, j) => j > i && /^\s*ALP\s/.test(l) && l.trim().split(/\s+/).every((t) => PK[t]));
    const legend = lines[li].trim().split(/\s+/).map((t) => PK[t]);
    const rows = {};
    for (const l of lines.slice(li + 1)) {
      if (/^\s*0%/.test(l)) break;
      const m = l.match(/^\s*(ALP|LNP|GRN|ONP|OTH)\b/);
      if (m) rows[PK[m[1]]] = [...l.matchAll(/(\d+)%/g)].map((x) => +x[1]);
    }
    return { legend, rows };
  };
  for (const [date, slug, period] of [["2026-03-03", "DemosAU-Federal-MRP-Model-FebMarch-2026-", null],
    ["2026-07-11", "DemosAU-Report-May-July-2026-MRP-Model-", "May-July 26"],
    ["2026-09-19", "DemosAU-Report-Aug-Sept-2026-MRP-Model-1", "August - September 26"]]) {
    const w = vsWaves.find((x) => x.pollster === "DemosAU (MRP)" && x.date === date);
    assert.ok(w, `the ${date} MRP's 2025-vote table is filed`);
    assert.equal(sharesProblem(w.rows), null);
    const { legend, rows } = printed(slug, period);
    assert.deepEqual(Object.keys(rows).sort(), ["alp", "grn", "lnp", "onp", "oth"], `${date}: five 2025 groups printed`);
    for (const [g, labels] of Object.entries(rows)) {
      const measured = legend.map((k) => w.rows[g][k]).filter((v) => v != null);
      let j = 0;
      for (const v of measured) if (v === labels[j]) j++;
      assert.equal(j, labels.length, `${date} ${g}: printed ${labels.join(",")} within measured ${measured.join(",")}`);
    }
  }
}

// ---- vote-switching: the hand-entered shifts wave --------------------------------
/* Accent's "shifts" report Figure 9 (fieldwork 6–19 Mar 2026, n=5,563) – a
   stacked-bar chart measured by hand (printed labels where shown, bar widths
   otherwise, an undecided/won't-vote residue cell no other house prints).
   No automation reads this house, so vote-switching.mjs carries the wave
   forward verbatim; pinned cell by cell so a later "fix" can't drift it. */
const vsWaves = JSON.parse(readFileSync(path.join(ROOT, "data", "vote-switching.json"), "utf8")).waves;
const shiftsVs = vsWaves.find((w) => w.pollster === "RedBridge/Accent" && w.date === "2026-03-19");
assert.ok(shiftsVs, "the shifts Figure 9 wave is filed");
assert.equal(shiftsVs.read, "measured from the chart");
assert.deepEqual(Object.keys(shiftsVs.rows).sort(), ["alp", "dnr", "grn", "lnp", "onp", "oth"],
  "six recalled-vote cohorts, no ind row (folded into oth as the chart prints it)");
assert.deepEqual(shiftsVs.rows.alp, { alp: 71, lnp: 4, onp: 12, grn: 5, oth: 3, und: 5 });
assert.deepEqual(shiftsVs.rows.lnp, { alp: 3, lnp: 56, onp: 33, grn: 1, oth: 3, und: 4 });
assert.deepEqual(shiftsVs.rows.grn, { alp: 5, lnp: 2, onp: 3, grn: 84, oth: 4, und: 3 });
assert.deepEqual(shiftsVs.rows.onp, { alp: 0.7, lnp: 0.8, onp: 96, grn: 0.3, oth: 1.4, und: 0.4 },
  "One Nation retention 96, the print's headline cell");
assert.deepEqual(shiftsVs.rows.oth, { alp: 5, lnp: 5, onp: 27, grn: 3, oth: 55, und: 5 });
assert.deepEqual(shiftsVs.rows.dnr, { alp: 11, lnp: 8, onp: 18, grn: 5, oth: 12, und: 46 });

{
  const q4Vs = vsWaves.find((w) => w.pollster === "DemosAU (MRP)" && w.date === "2026-12-02");
  assert.ok(q4Vs, "the native Q4 dashboard's recalled-vote wave is filed");
  const q4Cached = JSON.parse(readFileSync(path.join(ROOT, ".build/demosau-src/National-MRP-Q4-2026.mrp.json"), "utf8"));
  const q4Dash = q4Cached.data;
  for (const [label, cohort] of [["One Nation voters in 2025", "onp"], ["Labor voters in 2025", "alp"], ["Coalition voters in 2025", "lnp"]]) {
    const published = q4Dash.demo.find((dim) => dim.dim === "pastvote").groups.find((g) => g.label === label).waves.q4;
    assert.deepEqual(q4Vs.rows[cohort], Object.fromEntries(Object.entries(published).map(([party, share]) => [party.toLowerCase(), share])), `${label}: the native rows map exactly`);
  }
  assert.equal(q4Vs.source, q4Cached.url);
  assert.equal(q4Vs.read, "published table");
  assert.equal(q4Vs.sample, q4Dash.survey.respondents);
  assert.equal(sharesProblem(q4Vs.rows), null);
  assert.equal(totalProblem(q4Vs.total, poll("DemosAU (MRP)", "2026-12-02")), null);
}

console.log("PASS: crosstab readers – YouGov crosstab (income brackets too), RedBridge tables (three layouts + the July 2025 AFR fold), Resolve series, Essential Primary Vote visuals, DemosAU labels and MRP trend pages, the MRP 2025-vote charts and native recalled-vote cohorts against their sources, the EMRS Tasmanian-electorate cut, the gate, the common groups (place and home too, unprinted parties null), the shifts vote-switching wave");
