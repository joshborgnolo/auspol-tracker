#!/usr/bin/env node
/* National polls and leader readings the site lacked, found on 27 December 2026 by setting data/polls.json against the
   pollsters' own tables, Wikipedia's lists for 2010 to 2022, Daniel Hirst's AE Forecasts file and
   data/history-polls-2004-2025.json. Every figure here was read at the address beside it; one that only a list
   carried was left out, except eight that two lists made apart from each other print alike (Nielsen's six of late 2006,
   Galaxy's of May 2009 and Morgan's of 1 May 2010). Those left out are named in /mnt/project-files/leader-crosstabs.

     node .build/imports/file-missing-national-polls.mjs           what it would do
     node .build/imports/file-missing-national-polls.mjs --apply   write data/polls.json and data/poll-source-links.json

   A figure already held is never replaced here, except the corrections named in FIXES, each with what it replaces.
   Run a second time it changes nothing. */
import fs from "node:fs";
import { nielsenRatingWaves, nielsenPreferredWaves, essentialArchiveRatingWaves, essentialArchivePreferredWaves } from "../leader-subgroups-past.mjs";

const APPLY = process.argv.includes("--apply");
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8")), P = read("data/polls.json"), L = read("data/poll-source-links.json");
const PB = "https://www.pollbludger.net/", OURS = "https://auspoltracker.com/", MORGAN = "https://www.roymorgan.com/morgan-poll/primary-voting-intention";
const done = { votes: 0, rows: 0, figures: 0, fixes: 0, links: 0 }, held = [];
const days = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
const same = (r, date, firm) => r.date === date && r.firm === firm;
const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);

/* ---- voting intention: the election that ended the term | last day | firm | ALP L/NP GRN ONP others | ALP two-party | extras ---- */
const V = [];
const vote = (term, date, firm, [alp, lnp, grn, onp, oth], tpp, extra) => V.push([term, { date, firm, lnp, alp, grn, onp, oth, tpp_lnp: tpp == null ? null : r1(100 - tpp), tpp_alp: tpp, ...extra }]);

vote("1998", "1998-10-01", "ACNielsen", [40, 42, 2, 7, 8], 50, { dateStart: "1998-09-30", sample: 2025, url: OURS + "data/acnielsen/ACNielsenPoll1998.pdf", sourceNote: "Nielsen's yearly table for 1998. Its Democrats (5), independents (2) and others (1) are in Others." });
/* Two lists made apart from each other, Simon Jackman's poll files (in data/history-polls-2004-2025.json) and Hirst's, print
   these six alike; the paper's own reports weren't found. The two-party figures are Hirst's. */
for (const [end, start, n, p, tpp, at] of [
  ["2006-07-15", "2006-07-13", 1416, [41, 43, 10, 1, 7], 52, "p2006-07-14-nielsen"], ["2006-08-12", "2006-08-10", 1411, [41, 42, 9, 1, 8], 53, "p2006-08-11-nielsen"],
  ["2006-09-09", "2006-09-07", 1415, [39, 42, 10, null, 9], 52, "p2006-09-08-nielsen"], ["2006-10-07", "2006-10-05", 1408, [42, 39, 9, null, 10], 54, "p2006-10-06-nielsen"],
  ["2006-11-04", "2006-11-02", 1408, [40, 40, 11, null, 9], 52, "p2006-11-03-nielsen"], ["2006-12-02", "2006-11-30", 1414, [41, 39, 12, null, 7], 56, "p2006-12-01-nielsen"]])
  vote("2007", end, "ACNielsen", p, tpp, { dateStart: start, sample: n, hirst: at });
vote("2010", "2009-05-31", "Galaxy", [43, 40, 11, null, 6], 55, { dateStart: "2009-05-29", sample: 1004, hirst: "p2009-05-30-galaxy" });
vote("2010", "2010-05-02", "Morgan", [43.5, 40, 9, null, 7.5], 54, { dateStart: "2010-05-01", sample: 931, hirst: "p2010-05-02-f2f-morgan" });
vote("2010", "2009-06-28", "Galaxy", [44, 38, 12, null, 6], 56, { dateStart: "2009-06-26", sample: 1016, url: PB + "2009/06/29/newspoll-56-44-acnielsen-58-42-galaxy-56-44/", sourceNote: "The post prints the Coalition at 30, down two from May's 40: a slip for 38, which is what Simon Jackman's poll files hold and what brings the parties to 100." });
vote("2010", "2010-06-24", "Galaxy", [41, 42, 11, null, 6], 52, { sample: 800, url: PB + "2010/06/25/galaxy-52-48-to-labor/" });
vote("2013", "2010-12-09", "Morgan", [30, 47, 13.5, null, 9.5], 45, { dateStart: "2010-12-08", sample: 550, url: PB + "2010/12/10/morgan-phone-poll-55-45-to-coalition/", sourceNote: "A phone poll. Another 528 people were asked over the weekend; the 1,078 together gave Labor 31, the Coalition 46 and 45.5 to 54.5." });
vote("2013", "2011-02-03", "Morgan", [35, 42.5, 12, null, 10.5], 49, { dateStart: "2011-02-01", sample: 561, url: PB + "2011/02/04/morgan-phone-poll-51-49-to-coalition/" });
vote("2013", "2011-02-23", "Morgan", [36, 45.5, 9.5, null, 9], 47, { dateStart: "2011-02-21", sample: 519, url: PB + "2011/02/24/morgan-53-47-to-coalition-phone-poll-51-49-to-labor-face-to-face/" });
vote("2013", "2011-03-10", "Morgan", [31.5, 47.5, 10, null, 11], 44, { dateStart: "2011-03-08", sample: 524, url: PB + "2011/03/25/morgan-phone-poll-54-46/", sourceNote: "A phone poll. The post gives its two-party vote; its primary votes are in Simon Jackman's poll files and AE Forecasts alike." });
vote("2013", "2011-03-17", "Morgan", [35.5, 42.5, 12, null, 10], 49, { dateStart: "2011-03-16", url: PB + "2011/03/25/morgan-phone-poll-54-46/", sourceNote: "A phone poll. The post gives its two-party vote, and its primary votes as the change to the next poll." });
vote("2013", "2012-03-18", "Morgan", [37, 45.5, 10.5, null, 7], 48, { dateStart: "2012-03-10", sample: 1939, url: PB + "2012/03/30/morgan-face-to-face-55-45-to-coalition/", sourceNote: "The post gives its primary votes as the change to the next poll." });
vote("2013", "2013-06-26", "Morgan", [38, 43, 8.5, null, 10.5], 49.5, { sample: 2530, url: PB + "2013/06/26/rudd-57-gillard-45/", sourceNote: "A text-message poll on the night Kevin Rudd replaced Julia Gillard." });
vote("2013", "2011-03-24", "Morgan", [34.5, 47, 10, null, 8.5], 46, { dateStart: "2011-03-22", sample: 542, url: PB + "2011/03/25/morgan-phone-poll-54-46/" });
vote("2013", "2012-06-30", "Nielsen", [28, 48, 12, null, 11], 42, { dateStart: "2012-06-28", sample: 1400, published: "2012-07-02", url: PB + "2012/07/01/nielsen-58-42-to-coalition-3/" });
vote("2013", "2012-09-20", "Morgan", [39.5, 47, 8, null, 5.5], 47.5, { dateStart: "2012-09-17", sample: 668, url: PB + "2012/09/21/morgan-phone-poll-50-5-49-5-to-coalition/" });
vote("2013", "2013-06-12", "Morgan", [26, 50.5, 12, null, 11.5], 41, { dateStart: "2013-06-11", sample: 475, url: PB + "2013/06/15/tasmanian-and-federal-leadership-polling/" });
vote("2016", "2014-02-09", "Morgan", [37, 40.5, 10.5, null, 12], 52, { dateStart: "2014-02-01", sample: 2709, url: PB + "2014/02/24/newspoll-54-46-to-labor/", sourceNote: "The post gives its primary votes as the change to the next poll." });
vote("2016", "2014-03-30", "Galaxy", [37, 43, 10, null, 10], 50, { dateStart: "2014-03-28", sample: 998, url: PB + "2014/03/31/galaxy-50-50-plus-quarterly-newspoll-breakdowns/" });
vote("2016", "2014-06-21", "Nielsen", [37, 39, 13, null, 11], 53, { dateStart: "2014-06-19", sample: 1400, url: PB + "2014/06/22/nielsen-53-47-to-labor-2/" });
vote("2016", "2014-07-19", "Nielsen", [40, 39, 12, null, 9], 54, { dateStart: "2014-07-17", sample: 1400, url: PB + "2014/07/24/bludgertrack-53-3-46-7-to-labor/", sourceNote: "The post gives the fieldwork and the two-party lead; the primary votes are the same in Simon Jackman's poll files and AE Forecasts.", hirst: "p2014-07-18-nielsen" });
vote("2016", "2014-07-25", "Galaxy", [37, 39, 11, null, 13], 52, { dateStart: "2014-07-23", sample: 1400, url: PB + "2014/07/27/galaxy-52-48-to-labor-5/" });
vote("2016", "2015-05-15", "Galaxy", [39, 41, 11, null, 9], 52, { dateStart: "2015-05-13", sample: 1683, url: PB + "2015/05/16/galaxy-52-48-to-labor-6/" });
vote("2019", "2017-08-07", "YouGov", [32, 34, 11, 9, 14], 50, { url: PB + "2017/08/09/yougov-fifty-acres-50-50-2/" });
vote("2019", "2017-10-01", "YouGov", [33, 34, 11, 9, 13], 49, { url: PB + "2017/10/04/essential-research-54-46-labor-13/" });
vote("2019", "2017-10-15", "YouGov", [32, 34, 11, 11, 12], 49, { url: PB + "2017/10/17/essential-research-52-48-labor-14/" });
vote("2019", "2017-10-29", "YouGov", [33, 36, 10, 9, 12], null, { url: PB + "2017/11/14/essential-research-54-46-labor-16/", sourceNote: "The post gives its primary votes as the change to the next poll." });
vote("2019", "2017-10-25", "ReachTEL", [37.8, 37.1, 9.5, 9.3, 6.3], 53, { url: PB + "2017/10/26/reachtel-53-47-labor-2/", sourceNote: "The post gives the shares with 9% undecided set aside; the unrounded shares are Wikipedia's, in data/history-polls-2004-2025.json." });
vote("2022", "2020-02-03", "ANU", [35.8, 37.2, 15.7, null, 11.2], null, { dateStart: "2020-01-20", sample: 3249, url: PB + "2020/02/26/essential-research-carbon-coal-coronavirus/", sourceNote: "The shares set aside the 6.6% who gave no party. The post prints the Greens at 14.7, their share with those left in." });
vote("2019", "2019-02-17", "Roy Morgan", [34.5, 37, 11.5, 3.5, 13.5], 52.5, { url: MORGAN });
/* Roy Morgan's weekly polls of 2022–23 that the weekly videos showed and its own table still lists. The two-party figures
   are its table of two-party votes; One Nation, which the table leaves out, is as Wikipedia's list has it. */
const TPP = "https://www.roymorgan.com/morgan-poll/two-party-preferred-voting-intention";
for (const [end, alp, lnp, grn, onp, tpp] of [
  ["2022-08-28", 36, 40, 10.5, 3.5, 52], ["2022-09-11", 36.5, 37.5, 12, 4, 53.6], ["2022-09-18", 37, 36, 12, 4, 54.7], ["2022-10-09", 37, 37.5, 10.5, 3.5, 54.9],
  ["2022-10-23", 36.5, 37.5, 11, 4.5, 54.5], ["2022-11-27", 37.5, 37.5, 11, null, 52.3], ["2022-12-11", 37, 33, 12.5, 4.5, null], ["2023-01-08", 39.5, 31, 11.5, 5.2, 58.6],
  ["2023-01-22", 39, 32.5, 11.5, 4, 58.9], ["2023-02-05", 37.5, 33, 12.5, 5.5, 58.4], ["2023-02-12", 37, 33.5, 12.5, 5, 56.4], ["2023-03-12", 37, 34, 12.5, 5, 56.3],
  ["2023-05-07", 35.5, 35.5, 12.5, null, 54.7], ["2023-06-04", 35, 34.5, 13, 5.5, 55.4], ["2023-06-11", 35, 33, 13, null, 55.8], ["2023-07-02", 36.5, 33.5, 13, 6.5, 56],
  ["2023-07-16", 35.5, 35, 12.5, 5.5, 52.5], ["2023-08-06", 33.5, 35, 13, 5.5, 53.5], ["2023-08-13", 35.5, 34.5, 12, null, 54.5], ["2023-09-17", 32, 34.5, 15.5, 5.5, 54],
  ["2023-10-08", 33, 34, 13.5, null, 53]])
  vote("2025", end, "Roy Morgan", [alp, lnp, grn, onp, r1(100 - alp - lnp - grn - (onp ?? 0))], tpp, { url: MORGAN, releaseUrl: TPP, ...(tpp == null && { sourceNote: "Morgan's table prints two two-party votes for this week, 56.6 and 58.5 to Labor, so neither is held." }) });

/* ---- the federal leaders: the election that opened the term ---- */
const NOTE = "Preferred prime minister as the Poll Bludger printed it on the day.";
const lead = [];
const rate = (term, date, firm, pm, opp, ppm, extra) => lead.push([term, date, firm, { pmNet: r1(pm), oppNet: r1(opp), pmPpm: r1(ppm?.[0]), oppPpm: r1(ppm?.[1]) }, extra || {}]);
const pdf = (y) => ({ url: `${OURS}data/acnielsen/ACNielsenPoll${y}.pdf` });

rate("1996", "1998-10-01", "ACNielsen", 11, 15, [44, 43], { ...pdf(1998), exact: true });
for (const [d, a, b, at] of [["2006-07-15", 52, 43, "07-14"], ["2006-08-12", 51, 43, "08-11"], ["2006-09-09", 55, 38, "09-08"], ["2006-10-07", 53, 41, "10-06"], ["2006-11-04", 51, 42, "11-03"], ["2006-12-02", 48, 47, "12-01"]])
  rate("2004", d, "ACNielsen", a - b, null, null, { hirst: `p2006-${at}-nielsen` });
/* Nielsen's own yearly tables, May 2008 to the 2010 election: [last night, PM approve, disapprove, opposition approve, disapprove, preferred PM, opposition leader] */
for (const [d, a, b, c, e, p, o] of [
  ["2008-05-17", 69, 22, 34, 48, 70, 17], ["2008-06-14", 67, 27, 38, 47, 68, 20], ["2008-07-19", 66, 27, 36, 46, 65, 20], ["2008-08-16", 60, 31, 31, 53, 65, 19], ["2008-09-20", 61, 31, 45, 26, 56, 33],
  ["2008-10-18", 71, 20, 55, 30, 64, 26], ["2008-11-15", 70, 22, 51, 35, 65, 27], ["2009-03-27", 74, 22, 43, 47, 69, 24], ["2009-05-16", 64, 32, 43, 47, 64, 28], ["2009-06-27", 67, 29, 32, 60, 66, 25],
  ["2009-08-15", 68, 27, 31, 60, 67, 24], ["2009-09-12", 70, 25, 35, 55, 69, 23], ["2009-10-10", 71, 23, 35, 53, 69, 23], ["2009-11-07", 68, 28, 37, 53, 68, 24], ["2009-11-28", 66, 29, 41, 51, 67, 21],
  ["2010-02-06", 60, 33, 44, 41, 58, 31], ["2010-03-06", 57, 37, 50, 41, 57, 35], ["2010-04-17", 59, 36, 46, 45, 59, 34], ["2010-05-08", 45, 49, 46, 45, 53, 38], ["2010-06-05", 41, 52, 41, 51, 49, 39],
  ["2010-06-25", null, null, 40, 46, 55, 34], ["2010-07-10", 54, 32, 43, 51, 56, 35], ["2010-07-22", 56, 33, 43, 51, 55, 34], ["2010-07-29", 51, 39, 49, 45, 49, 41], ["2010-08-05", 52, 38, 50, 43, 49, 41],
  ["2010-08-12", 54, 36, 45, 48, 52, 38], ["2010-08-19", 50, 41, 46, 49, 51, 40]])
  rate("2007", d, "ACNielsen", a == null ? null : a - b, c - e, [p, o], pdf(d.slice(0, 4)));
/* and preferred prime minister for the term after, from the same tables */
for (const [d, p, o] of [["2010-10-23", 53, 39], ["2010-11-20", 53, 40], ["2011-02-12", 51, 41], ["2011-03-12", 51, 42], ["2011-04-16", 50, 42], ["2011-05-14", 47, 44], ["2011-06-16", 46, 46], ["2011-07-16", 40, 51],
  ["2011-08-13", 44, 47], ["2011-09-10", 40, 48], ["2011-10-15", 44, 48], ["2011-11-12", 45, 45], ["2011-12-10", 42, 46], ["2012-02-04", 48, 46]])
  rate("2010", d, "Nielsen", null, null, [p, o], pdf(d < "2011" ? 2010 : d < "2012" ? "Dec2011" : 2012));

/* the later Nielsen polls and Essential's, from the group tables read for leader-subgroups-past.mjs */
const termOf = (d) => ["2007-11-24", "2010-08-21", "2013-09-07", "2016-07-02", "2019-05-18", "2022-05-21"].filter((e) => e < d).at(-1).slice(0, 4);
/* the prime minister against the opposition leader; the reports also set prime ministers against their own side, and Tony Abbott against two men before Labor had chosen */
const PAIRS = new Set(["rudd/turnbull", "rudd/abbott", "gillard/abbott", "abbott/shorten", "turnbull/shorten", "morrison/shorten", "morrison/albanese"]);
const gap = (t) => t.net ?? (t.approve ?? t.totalApprove) - (t.disapprove ?? t.totalDisapprove);
for (const [firm, ratings, preferred] of [["Nielsen", nielsenRatingWaves(), nielsenPreferredWaves()], ["Essential", essentialArchiveRatingWaves(), essentialArchivePreferredWaves()]]) {
  const m = new Map(), of = (w) => m.get(w.date) || m.set(w.date, { pm: null, opp: null, ppm: null, url: w.source?.url || w.source?.pages?.[0]?.url || w.leaders?.[0]?.source?.url }).get(w.date);
  for (const w of ratings) for (const l of w.leaders) if (l.total) of(w)[l.roleAtWave === "Prime Minister" ? "pm" : "opp"] = gap(l.total);
  for (const w of preferred) { const [a, b] = w.options.map((x) => x.leader); if (PAIRS.has(`${a}/${b}`) && w.date !== "2013-09-22") of(w).ppm ??= [w.total[a], w.total[b]]; }
  for (const [d, x] of [...m].sort()) if (termOf(d) !== "2007" || firm === "Essential") rate(termOf(d), d, firm, x.pm, x.opp, x.ppm, { url: x.url });
}
/* Essential after its archive stops: data/essential-report.csv, dated to the poll it was asked in; the opposition leader from the Poll Bludger's posts */
const ER = { url: P.pollsterRules.Essential.releaseHub, sourceNote: "From the figures behind Essential's own charts, kept in data/essential-report.csv, which date them by month; the day is the end of that month's poll." };
for (const [d, pm, opp, ppm, u] of [["2021-06-08", null, null, [48, 28]], ["2021-07-06", null, null, [46, 28]], ["2021-08-01", 10, -4, [45, 26], "2021/08/04/essential-research-leadership-ratings-and-covid-management-2/"],
  ["2021-08-29", 9, null, [47, 26]], ["2021-10-10", 17, null, [45, 29]], ["2021-11-07", 6, 5, [44, 28]], ["2021-12-19", 2, 4, [42, 31], "2021/12/22/essential-research-leadership-ratings-and-end-of-year-review/"],
  ["2022-01-23", null, null, [42, 34]], ["2022-02-21", null, null, [40, 35]], ["2022-03-20", -3, 7, [39, 36], "2022/03/22/essential-research-and-roy-morgan-polls-2/"], ["2022-04-19", null, null, [40, 36]], ["2022-05-17", -6, 1, [40, 37]]])
  rate("2019", d, "Essential", pm, opp, ppm, u ? { url: PB + u } : ER);
rate("2016", "2019-03-10", "Essential", 2, -6, null, { url: "https://essentialvision.com.au/wp-content/uploads/2019/03/Essential-Report-110319-D2.pdf" });
rate("2019", "2020-01-11", "Essential", null, 13, null);
/* Nielsen's last polls, from the papers' reports and the Poll Bludger */
rate("2010", "2013-09-05", "Nielsen", -9, -5, [47, 46], { url: PB + "2013/09/07/newspoll-and-nielsen-54-46-morgan-53-5-46-5/", sourceNote: "Leader figures from The Age's report of 7 September 2013, page 1 (.build/poll-articles)." });
rate("2013", "2014-04-13", "Nielsen", null, null, [45, 44]);
rate("2013", "2014-05-17", "Nielsen", null, null, [40, 51]);
rate("2013", "2014-06-21", "Nielsen", -25, 1, [40, 47], { url: PB + "2014/06/22/nielsen-53-47-to-labor-2/" });
rate("2013", "2014-07-19", "Nielsen", -18, null, null, { hirst: "p2014-07-18-nielsen" });
/* Resolve's own tables */
for (const [d, pm, ppm] of [["2021-04-16", 12, [47, 25]], ["2021-05-16", 15, [48, 25]], ["2021-06-13", null, [46, 23]], ["2021-07-18", null, [45, 24]], ["2021-08-22", -0.7, [45.7, 23.44]], ["2021-09-19", 4.2, [44.54, 26.17]],
  ["2021-10-24", 4.4, [43.92, 25.61]], ["2021-11-20", -8.7, [40.25, 28.51]], ["2022-01-15", null, [37.71, 30.71]], ["2022-02-20", -17.2, [38.89, 29.71]], ["2022-04-03", null, [35.74, 36.6]], ["2022-04-16", null, [38.2, 29.78]],
  ["2022-04-30", -8.9, [39.02, 32.85]], ["2022-05-17", -6.9, [40.45, 36.5]]]) rate("2019", d, "Resolve", pm, null, ppm);
/* Ipsos: [date, opposition net where the site had none, preferred PM, opposition leader] */
for (const [t, d, opp, p, o] of [["2013", "2014-12-05", 5, 39, 47], ["2013", "2015-02-28", null, 39, 44], ["2013", "2015-04-11", null, 38, 46], ["2013", "2015-05-17", null, 44, 39], ["2013", "2015-06-12", -6, 41, 42], ["2013", "2015-07-03", -20, 39, 43],
  ["2013", "2015-08-15", null, 39, 45], ["2013", "2015-10-17", null, 67, 21], ["2013", "2016-02-13", null, 64, 19], ["2013", "2016-03-12", null, 61, 22], ["2013", "2016-04-16", null, 54, 27], ["2013", "2016-05-19", null, 47, 30],
  ["2013", "2016-06-02", null, 49, 31], ["2013", "2016-06-16", null, 48, 34], ["2013", "2016-06-29", null, 49, 35], ["2016", "2016-11-26", null, 51, 30], ["2016", "2017-03-24", -18, 45, 33], ["2016", "2017-05-12", -5, 47, 35],
  ["2016", "2017-09-08", -16, 48, 31], ["2016", "2017-12-02", -14, 48, 31], ["2016", "2018-05-11", -12, 52, 32], ["2016", "2018-06-23", -13, 51, 33], ["2016", "2018-07-21", null, 57, 30], ["2016", "2018-08-17", -11, null, null],
  ["2016", "2018-09-14", -4, 47, 37], ["2016", "2018-10-12", -8, 48, 35], ["2016", "2018-11-16", -7, 47, 35], ["2016", "2018-12-15", null, 46, 37], ["2016", "2019-02-17", null, 48, 38], ["2016", "2019-04-06", null, 46, 35],
  ["2016", "2019-05-03", -11, 45, 40], ["2016", "2019-05-15", null, 47, 40], ["2019", "2022-04-02", null, 37, 38], ["2019", "2022-04-23", null, 38, 40], ["2019", "2022-05-07", null, 36, 41], ["2019", "2022-05-18", null, 39, 42]])
  rate(t, d, "Ipsos", null, opp, p == null ? null : [p, o], { sourceNote: NOTE });
/* ReachTEL, who made people choose: good less poor, then the forced choice */
for (const [t, d, pm, opp, ppm, u] of [["2010", "2013-05-02", null, null, [40.6, 59.4]], ["2010", "2013-06-27", null, null, [51.6, 48.4]], ["2010", "2013-07-18", null, null, [52.4, 47.6]], ["2010", "2013-08-04", null, null, [49.1, 50.9]],
  ["2010", "2013-09-03", null, null, [47, 53]], ["2013", "2014-05-03", null, -21.4, null], ["2013", "2015-05-13", null, null, [42.8, 57.2]], ["2013", "2015-06-25", null, -26.2, [43.7, 56.3]], ["2013", "2015-08-27", null, -20.6, [42.1, 57.9]],
  ["2013", "2015-09-15", null, -29.8, [61.9, 38.1]], ["2013", "2015-10-22", null, null, [68.9, 31.1]], ["2013", "2015-11-26", null, null, [71.3, 28.7]], ["2013", "2016-01-21", null, null, [80.8, 19.2]], ["2013", "2016-02-11", null, null, [75, 25]],
  ["2013", "2016-03-21", null, null, [60, 40]], ["2013", "2016-04-14", null, -19, [58.4, 41.6]], ["2013", "2016-05-05", null, -19.4, [57.7, 42.3]], ["2013", "2016-05-19", null, -10.5, [55.6, 44.4]], ["2013", "2016-05-26", null, -7.8, [54.9, 45.1]],
  ["2013", "2016-06-02", null, null, [55.6, 44.4]], ["2013", "2016-06-09", null, -11.1, [55.4, 44.6]], ["2013", "2016-06-16", null, -10.1, [57.6, 42.4]], ["2013", "2016-06-23", null, -7.1, [58.4, 41.6]], ["2013", "2016-06-30", null, -3.8, [52.9, 47.1]],
  ["2016", "2017-06-29", null, null, [54.1, 45.9]], ["2016", "2017-07-19", -8, -12, [54.5, 45.5]], ["2016", "2017-08-23", -14.4, -6.5, [51.6, 48.4]], ["2016", "2017-10-25", -15, -10.5, [51, 49]], ["2016", "2017-11-29", null, null, [52, 48]],
  ["2016", "2018-01-25", -2, -5, [54, 46]], ["2016", "2018-02-24", null, null, [53, 47]], ["2016", "2018-03-28", null, null, [52.3, 47.7]], ["2016", "2018-04-30", null, null, [54.5, 45.5]]])
  rate(t, d, "ReachTEL", pm, opp, ppm, { poll: true, sourceNote: "ReachTEL asked for a rating from very good to very poor, and made people choose a preferred prime minister." });
/* Roy Morgan's phone polls */
rate("2010", "2010-08-26", "Morgan", null, 15, [44, 36], { url: PB + "2010/08/27/morgan-phone-poll-51-5-48-5-to-labor/" });
rate("2010", "2011-02-02", "Morgan", null, -7, [49, 36], { url: PB + "2011/02/04/morgan-phone-poll-51-49-to-coalition/" });
rate("2010", "2011-02-22", "Morgan", null, -20, [51, 35], { url: PB + "2011/02/24/morgan-53-47-to-coalition-phone-poll-51-49-to-labor-face-to-face/" });
rate("2010", "2012-09-19", "Morgan", null, -28, [45, 37], { url: PB + "2012/09/21/morgan-phone-poll-50-5-49-5-to-coalition/" });
rate("2010", "2013-06-12", "Morgan", null, -10, [35, 47], { url: PB + "2013/06/15/tasmanian-and-federal-leadership-polling/" });
rate("2013", "2016-05-05", "Morgan", null, null, [57, 24], { sourceNote: NOTE });

/* Essential's 0 to 10 scale, asked in place of approval from August 2022 to November 2023: 7 to 10 less 0 to 3 */
for (const w of read("data/leader-rating-subgroups.json").waves.filter((x) => x.house === "Essential" && x.measure === "favourability")) {
  const net = (who) => { const t = w.leaders.find((l) => l.leader === who)?.total; return t && t.pos - t.neg; };
  rate("2022", w.date, "Essential", net("albanese"), net("dutton"), null, { metric: "fav", exact: true, url: w.article || P.pollsterRules.Essential.releaseHub });
}

/* ---- this term ---- */
const NOW = () => {
  const jan = { date: "2026-01-06", firm: "DemosAU", alb: -12, opp: -11, oppName: "Ley", han: null, detail: { alb: { app: 29, dis: 41 }, opp: { app: 17, dis: 28 } } };
  if (!P.approval.some((r) => same(r, jan.date, jan.firm))) { P.approval.splice(P.approval.findIndex((r) => r.date > jan.date), 0, jan); done.rows++; }
  const apr = P.approval.find((r) => same(r, "2026-04-27", "Essential"));
  if (apr.han == null) { apr.han = 18; apr.detail.han = { app: 52, dis: 34 }; done.figures++; }
  /* DemosAU asked three questions on 22 November and only the two-way one with Angus Taylor was held, in the place of the three-way */
  const nov = P.ppm.find((r) => same(r, "2026-11-22", "DemosAU"));
  if (nov.han == null) { Object.assign(nov, { alb: 34, opp: 25, han: 23, extra: [{ alb: 37, opp: 38 }] }); done.fixes++; }
  if (!P.ppmHeadToHead.some((r) => same(r, "2026-11-22", "DemosAU"))) { P.ppmHeadToHead.splice(P.ppmHeadToHead.findIndex((r) => r.date > "2026-11-22"), 0, { date: "2026-11-22", firm: "DemosAU", alb: 41, han: 35 }); done.rows++; }
};

/* ---- figures that were wrong ---- */
const FIXES = [
  ["cycleApproval", "2010", "2013-07-13", "Nielsen", { oppNet: [-21, -15] }],                    // Abbott 41 approve, 56 disapprove: -21 is that week's Newspoll
  ["cycleApproval", "2019", "2021-03-16", "Essential", { pmNet: [22, 33] }],                     // 62–29; 57–35 is the poll of 29 March
  ["cyclePolls", "2025", "2022-12-01", "Roy Morgan", { date: ["2022-12-01", "2022-12-04"], alp: [35.8, 36.5], onp: [2.7, null], oth: [14.1, 16], tpp_alp: [54.5, 54.6], tpp_lnp: [45.5, 45.4], url: [undefined, MORGAN] }],
  ["cyclePolls", "2025", "2022-08-18", "Roy Morgan", { date: ["2022-08-18", "2022-08-21"] }],    // Morgan's weeks end on the Sunday
  ["cyclePolls", "2025", "2023-05-11", "Roy Morgan", { date: ["2023-05-11", "2023-05-14"] }],
  ["cyclePolls", "2025", "2023-06-15", "Roy Morgan", { date: ["2023-06-15", "2023-06-18"] }],
  ["cyclePolls", "2025", "2023-08-17", "Roy Morgan", { date: ["2023-08-17", "2023-08-20"] }],
  ["cyclePolls", "2025", "2023-10-12", "Roy Morgan", { date: ["2023-10-12", "2023-10-15"] }],
];
const DROP = [
  ["2013", "2015-04-12", "Essential", "a stray copy of 10 May's ratings; April's are on 13 April"],
  ["2016", "2019-04-04", "Ipsos", "the poll of 1 to 4 May 2019, which Wikipedia lists as April; it is held at 3 May"],
  ["2022", "2025-02-11", "RedBridge/Accent", "20 key seats, not the country: .build/docs/state-and-seat-leader-polls.md"],
  ["2022", "2025-02-25", "RedBridge/Accent", "20 key seats, not the country: .build/docs/state-and-seat-leader-polls.md"],
];

/* ---- file them ---- */
for (const [set, term, date, firm, change] of FIXES) {
  const row = P[set][term].find((r) => same(r, date, firm));
  if (!row) { if (!P[set][term].some((r) => same(r, change.date?.[1] ?? date, firm))) held.push(`fix: no ${firm} ${date}`); continue; }
  for (const [k, [was, now]] of Object.entries(change)) if (row[k] === was) { row[k] = now; done.fixes++; } else if (row[k] !== now) held.push(`fix: ${firm} ${date} holds ${k} ${row[k]}, not ${was}`);
}
for (const [term, date, firm] of DROP) { const list = P.cycleApproval[term], i = list.findIndex((r) => same(r, date, firm)); if (i >= 0) { list.splice(i, 1); done.fixes++; } }
const hirst = L.sources.find((s) => s.url === OURS + "archives/aeforecasts/");
const link = (term, kind, row, at, prints) => { const id = `${term}|${kind}|${row.firm}|${row.date}`; if (at && !hirst.polls[id]) { hirst.polls[id] = { ...prints, at }; done.links++; } };
const opened = (ended) => ({ 1998: "1996", 2007: "2004", 2010: "2007", 2013: "2010", 2016: "2013", 2019: "2016", 2022: "2019", 2025: "2022" })[ended];
for (const [term, { hirst: at, ...row }] of V) {
  const list = P.cyclePolls[term], h = list.find((r) => same(r, row.date, row.firm));
  if (h) { if (h.alp !== row.alp || h.lnp !== row.lnp) held.push(`vote: ${row.firm} ${row.date} holds ${h.alp}–${h.lnp}, not ${row.alp}–${row.lnp}`); }
  else { list.push(Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined))); done.votes++; }
  link(opened(term), "vote", row, at, { alp: row.alp, lnp: row.lnp, grn: row.grn });
}
for (const [term, date, firm, figures, { hirst: at, poll, exact, ...extra }] of lead) {
  const list = (P.cycleApproval[term] ||= []);
  let row = list.find((r) => same(r, date, firm)) || !exact && list.filter((r) => r.firm === firm && r.metric == null && Math.abs(days(r.date, date)) <= 2).sort((a, b) => Math.abs(days(a.date, date)) - Math.abs(days(b.date, date)))[0];
  if (!row) {
    if (poll && !extra.url) { const next = String({ 2010: 2013, 2013: 2016, 2016: 2019 }[term]), v = (P.cyclePolls[next] || []).filter((r) => r.firm === firm && Math.abs(days(r.date, date)) <= 2)[0]; if (v?.url) extra.url = v.url; }
    const { pmPpm, oppPpm, ...nets } = figures;
    list.push(row = { date, firm, ...nets, ...(pmPpm == null ? {} : { pmPpm, oppPpm }), ...extra }); done.rows++;
  } else {
    let filled = false;
    for (const [k, v] of Object.entries(figures)) {
      if (v == null) continue;
      if (row[k] == null) { row[k] = v; done.figures++; filled = true; }
      else if (Math.abs(row[k] - v) > 1.01) held.push(`leader: ${firm} ${row.date} holds ${k} ${row[k]}, not ${v}`);
    }
    if (filled) for (const [k, v] of Object.entries(extra)) row[k] ??= v;
  }
  link(term, "leader", row, at, figures.pmNet == null ? {} : { pmNet: figures.pmNet });
}
NOW();
for (const set of ["cyclePolls", "cycleApproval"]) for (const list of Object.values(P[set])) list.forEach((r, i) => Object.defineProperty(r, "at", { value: i, configurable: true })), list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.at - b.at));
/* a poll moved to its own last day takes its source link with it; one that now has Morgan's own page needs the copy's no longer */
for (const src of L.sources) {
  const was = "2022|vote|Roy Morgan|2022-08-18", now = "2022|vote|Roy Morgan|2022-08-21";
  if (src.polls[was]) src.polls = Object.fromEntries(Object.entries(src.polls).map(([k, v]) => [k === was ? now : k, v]));
  delete src.polls["2022|vote|Roy Morgan|2022-12-01"];
}
if (APPLY) for (const [f, v] of [["data/polls.json", P], ["data/poll-source-links.json", L]]) fs.writeFileSync(f, JSON.stringify(v, null, f.includes("links") ? LINKS_INDENT() : 2) + "\n");
function LINKS_INDENT() { return /^\{\n( +)/.exec(fs.readFileSync("data/poll-source-links.json", "utf8"))?.[1].length ?? 0; }
console.log(JSON.stringify({ applied: APPLY, ...done, held }, null, 2));
