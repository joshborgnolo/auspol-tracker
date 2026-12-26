#!/usr/bin/env node
// Offline checks for resolve-article-read.mjs: the fieldwork and sample
// phrasings of the Aug–Oct 2026 SMH/Age Resolve stories (quoted verbatim),
// and the phrasings that must not file.
import { readFileSync } from "node:fs";
import { windowOf, sampleOf, publishedOf, storiesOf, perfProseOf } from "./resolve-article-read.mjs";
import { annualCoreOf, annualRowsOf } from "./resolve-likeability-lib.mjs";

let fails = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${ok ? "" : ` — got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};
const win = (t, d) => { const w = windowOf(t, d); return w && [w.dateStart, w.date]; };

const oct = "though a majority of the 2250 voters Resolve Political Monitor surveyed from Tuesday to Saturday of last week were not even aware";
eq("Oct 2026: weekday window before the Sunday story", win(oct, "2026-10-11"), ["2026-10-06", "2026-10-10"]);
eq("Oct 2026: sample before 'surveyed'", sampleOf(oct), 2250);
const sep = "The Resolve Political Monitor was conducted for this masthead from September 6 to 12 and surveyed 2250 voters, with a margin of error of plus or minus 2";
eq("Sep 2026: month window", win(sep, "2026-09-13"), ["2026-09-06", "2026-09-12"]);
eq("Sep 2026: 'surveyed 2250 voters'", sampleOf(sep), 2250);
const aug = "The findings are contained in the Resolve Political Monitor conducted for this masthead from August 9 to 15. More than 2200 voters were surveyed, with a margin of error of plus or minus 2";
eq("Aug 2026: month window", win(aug, "2026-08-16"), ["2026-08-09", "2026-08-15"]);
eq("Aug 2026: 'More than 2200' is not a sample", sampleOf(aug), null);
const nov = "The survey of 2250 voters was conducted by Resolve Political Monitor from November 2 to 7, and came while Albanese attended a Commonwealth Heads of Government Meeting";
eq("Nov 2026: 'survey of 2250 voters was conducted'", sampleOf(nov), 2250);
eq("Nov 2026: month window from the same sentence", win(nov, "2026-11-08"), ["2026-11-02", "2026-11-07"]);
eq("Nov 2026: comma form 'survey of 2,250 voters'", sampleOf("This survey of 2,250 voters, conducted between November 2 and 7, …"), 2250);
eq("'a survey of more than 2200 voters' is still not a sample", sampleOf("a survey of more than 2200 voters conducted last week"), null);
const dec = "The Resolve Political Monitor poll, conducted for this masthead from December 1-5, had a margin of error of plus or minus 2.1 per cent.";
eq("Dec 2026: 'from December 1-5', no spaces round the dash", win(dec, "2026-12-07"), ["2026-12-01", "2026-12-05"]);
eq("Dec 2026: a margin of error alone is not a sample", sampleOf(dec), null);
eq("day-first window with a dash", win("conducted from 1–5 December", "2026-12-07"), ["2026-12-01", "2026-12-05"]);
const decPerf = "In contrast, Taylor’s total “good” score was steady on 42 per cent, while his total “poor” score fell 2 points to 31 per cent, delivering a net score of plus 11 percentage points. Hanson’s total “good” score was 47 per cent and her total “poor” score was 40 per cent, an overall 4 percentage point improvement that gave Hanson a net score of plus 7 percentage points.";
eq("Dec 2026: performance from the prose", perfProseOf(decPerf), { opp: { app: 42, dis: 31 }, han: { app: 47, dis: 40 } });
eq("a stated net that disagrees refuses", perfProseOf("Hanson’s total “good” score was 47 per cent and her total “poor” score was 40 per cent, a net score of plus 9."), {});
eq("two leaders in one sentence refuse", perfProseOf("Hanson’s total “good” score was 47 per cent, above Taylor, and her total “poor” score was 40 per cent."), {});
eq("Dec 2026 sister story: '62 per cent of 2250 respondents'", sampleOf("found 62 per cent of 2250 respondents supported policies to bring down house prices"), 2250);
eq("'an extra 60,000 Australians' is not a sample", sampleOf("will forecast an extra 60,000 Australians will be out of a job"), null);
eq("window across a month end", win("conducted from September 30 to October 4", "2026-10-05"), ["2026-09-30", "2026-10-04"]);
eq("day-first window", win("surveyed between 4 and 10 October", "2026-10-11"), ["2026-10-04", "2026-10-10"]);
eq("window across a year end", win("conducted from December 28 to January 3", "2027-01-04"), ["2026-12-28", "2027-01-03"]);
eq("weekdays outside survey talk don't file", win("Parliament sits from Tuesday to Thursday", "2026-10-11"), null);
eq("no window stated", win("Albanese’s approval slid to 36 per cent", "2026-10-11"), null);

eq("article stamp is the first datePublished", publishedOf('{"datePublished":"2026-10-11T07:00:00Z"} {"datePublished":"2026-09-30T06:08:39Z"}'), "2026-10-11T07:00:00Z");
eq("topic page: federal stories, deduped, slug day", storiesOf(
  '<a href="/politics/federal/voters-cool-20261011-p614hp.html"></a><a href="/politics/federal/voters-cool-20261011-p614hp.html"></a><a href="/politics/victoria/state-poll-20261011-p614aa.html"></a>'),
  [{ url: "https://www.smh.com.au/politics/federal/voters-cool-20261011-p614hp.html", day: "2026-10-11" }]);

// leadership: Hanson's performance and likeability, which data.json lacks
import { dwTable, perfOf, likeTableOf, likeProseOf, annualStoryOn } from "./resolve-article-read.mjs";
eq("Oct 2026 Datawrapper EoG2C: performance by leader", perfOf(dwTable("\tAlbanese\tTaylor\tHanson\nGood\t36%\t41%\t45%\nUndecided\t9%\t25%\t14%\nPoor\t54%\t34%\t41%")),
  { alb: { app: 36, dis: 54 }, opp: { app: 41, dis: 34 }, han: { app: 45, dis: 41 } });
const like = dwTable("NET LIKEABILITY (POS. – NEG.)\tFeb-26\tMar-26\tApr-26\nAnthony Albanese\t-12\t-12\t-12\nMatt Canavan\t\t\t8\nAngus Taylor\t3\t13\t16\nPauline Hanson\t7\t10\t6");
eq("Apr 2026 Datawrapper URiXo: this wave's column", likeTableOf(like, "2026-04-18"), { alb: -12, opp: 16, han: 6 });
eq("a likeability table whose last column is another month files nothing", likeTableOf(like, "2026-05-16"), {});
const octLike = "Similarly, Hanson’s net likeability rating fell from 7 points to zero, while Taylor’s rating fell 2 points to 8 per cent and Albanese’s improved by 1 point to minus 15 per cent. Larissa Waters’ net likeability score was plus 5 percentage points, well ahead of Shoebridge on minus 3 points.";
eq("Oct 2026 prose: three clauses, each reconciled", likeProseOf(octLike, { alb: -16, opp: 10, han: 7 }).ok, { han: 0, opp: 8, alb: -15 });
eq("Oct 2026 prose: a change that doesn't reach last month is refused", Object.keys(likeProseOf(octLike, { alb: -16, opp: 9, han: 7 }).ok), ["han", "alb"]);
eq("Aug 2026 prose: 'on minus 14 per cent, a 1 point improvement'", likeProseOf("On the likeability ratings, Albanese’s remains solidly in negative territory – where it has been since January 2026 – on minus 14 per cent, a 1 point improvement on last month.", { alb: -15 }).ok, { alb: -14 });
eq("Feb 2026 prose: two leaders in one clause files nothing for them", likeProseOf("Taylor secured a plus 3 percentage point likeability rating, reflecting his status as a new leader, compared with a net likeability rating for Albanese of minus 12 percentage points and minus 11 percentage points for Ley.").ok, {});
eq("performance prose is not likeability", likeProseOf("Hanson outscored Albanese and Taylor on the leaders’ performance ratings, with 45 per cent rating her performance as good.").ok, {});

const annualRows = annualRowsOf(dwTable("\tParty\tLikeability\tFamiliarity\nHelen Haines\tIND\t19\t59%\nAngus Taylor\tLIB\t11\t85%\nPauline Hanson\tON\t5\t97%\nAnthony Albanese\tALP\t-19\t97%"));
eq("2026 annual Datawrapper: all-politician layout to core slots", ["alb", "opp", "han"].map((k) => annualCoreOf(annualRows)[k]), [-19, 11, 5]);
const oldAnnual = annualRowsOf(dwTable("\t\t\tLikeability\tFamiliarity\nAnthony Albanese\t![albo](photo.jpg)\tALP\t-3\t98\nJacqui Lambie\t![jacqui](photo.jpg)\tIND\t10\t80"));
eq("2023 annual Datawrapper: unlabelled party and embedded portraits", oldAnnual.map((r) => [r.id, r.party, r.net, r.familiarity]),
  [["anthony-albanese", "ALP", -3, 98], ["jacqui-lambie", "JLN", 10, 80]]);
eq("Fatima Payman's erroneous printed ALP label is corrected to Australia's Voice with provenance", annualRowsOf(dwTable("Name\tParty\tFamiliarity\tNet Likeability\nFatima Payman\tALP\t56%\t1")).map((r) => [r.party, r.printedParty]), [["AV", "ALP"]]);
eq("Jacinta Nampijinpa Price's printed LIB variant reconciles to CLP", annualRowsOf(dwTable("Name\tParty\tLikeability\tFamiliarity\nJacinta N. Price\tLIB\t4\t66%")).map((r) => [r.name, r.party, r.printedName, r.printedParty]), [["Jacinta Nampijinpa Price", "CLP", "Jacinta N. Price", "LIB"]]);
eq("annual story three weeks after the monthly wave qualifies", annualStoryOn({ url: "https://www.smh.com.au/politics/federal/most-popular-20261226-p61mjh.html", day: "2026-12-26" }, "2026-12-07"), true);
eq("annual story 45 days after the wave qualifies", annualStoryOn({ url: "https://www.smh.com.au/politics/federal/likeability-20270121-p61aaa.html", day: "2027-01-21" }, "2026-12-07"), true);
eq("annual story after 45 days is stale", annualStoryOn({ url: "https://www.smh.com.au/politics/federal/likeability-20270122-p61aaa.html", day: "2027-01-22" }, "2026-12-07"), false);
eq("unrelated later story is not an annual candidate", annualStoryOn({ url: "https://www.smh.com.au/politics/federal/housing-20261226-p61mjh.html", day: "2026-12-26" }, "2026-12-07"), false);

const annualStore = JSON.parse(readFileSync("data/resolve-likeability.json", "utf8"));
eq("annual source: six waves and exact published coverage", annualStore.waves.map((w) => [w.year, w.rows.length]),
  [[2021, 3], [2022, 4], [2023, 20], [2024, 34], [2025, 54], [2026, 51]]);
eq("annual source: no partial early year is marked a complete chart", annualStore.waves.filter((w) => w.year <= 2023).every((w) => w.coverage !== "published-datawrapper-table"), true);
eq("annual source: unique named rows with bounded figures", annualStore.waves.every((w) => new Set(w.rows.map((r) => r.id)).size === w.rows.length
  && w.rows.every((r) => r.id && r.name && r.party && Number.isInteger(r.net)
    && (r.familiarity === null || (Number.isInteger(r.familiarity) && r.familiarity >= 0 && r.familiarity <= 100)))), true);
const annualNet = (year, id) => annualStore.waves.find((w) => w.year === year)?.rows.find((r) => r.id === id)?.net ?? null;
eq("Albanese annual series", [2021, 2022, 2023, 2024, 2025, 2026].map((y) => annualNet(y, "anthony-albanese")), [-7, 34, -3, -17, 9, -19]);
eq("Hanson annual series", [2023, 2024, 2025, 2026].map((y) => annualNet(y, "pauline-hanson")), [-25, -13, 3, 5]);
eq("Chalmers annual series", [2022, 2023, 2024, 2025, 2026].map((y) => annualNet(y, "jim-chalmers")), [11, 0, -7, 5, -14]);
eq("Haines has no invented 2024 figure and Lambie/Pocock are distinct", [annualNet(2024, "helen-haines"), annualNet(2026, "helen-haines"), annualNet(2026, "jacqui-lambie"), annualNet(2026, "david-pocock")], [null, 19, 8, 9]);

const polls = JSON.parse(readFileSync("data/polls.json", "utf8"));
const approvalOn = (date) => polls.approval.find((r) => r.firm === "Resolve" && r.date === date);
eq("2025 annual majors remain in detail.fav", approvalOn("2025-12-07").detail.fav, { alb: 9, opp: 8 });
eq("2025 pre-July Hanson likeability remains in the positional fav slot, not duplicated", [approvalOn("2025-12-07").han, approvalOn("2025-12-07").detail.fav.han ?? null, annualNet(2025, "pauline-hanson")], [3, null, 3]);
eq("2025 post-Bondi likeability remains a separate wave", approvalOn("2025-12-20").detail.fav, { alb: -5, opp: 1 });
eq("2026 annual likeability matches the full source table", approvalOn("2026-12-05").detail.fav, { alb: -19, opp: 11, han: 5 });
eq("2026 annual likeability does not overwrite performance nets or splits", [approvalOn("2026-12-05").alb, approvalOn("2026-12-05").opp, approvalOn("2026-12-05").han, approvalOn("2026-12-05").detail.alb, approvalOn("2026-12-05").detail.han],
  [-24, 11, 7, { app: 33, dis: 57 }, { app: 47, dis: 40 }]);

console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
