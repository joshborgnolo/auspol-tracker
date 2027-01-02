import fs from "node:fs";
import { parseCsv } from "./build-trove-leadership.mjs";
import { articleLink, publicCopy } from "./poll-articles.mjs";

export const GALLUP_DOWNLOAD_DIR = ".build/poll-articles/Morgan Gallup articles";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const articles = new Map(parseCsv(fs.readFileSync("data/trove-poll-articles.csv", "utf8")).slice(1).map((cells) => {
  const [id, date, masthead, title, page, words, pollster, url] = cells;
  return [id, { id, date, masthead, title, page, words, pollster, url }];
}));
const hashes = fs.existsSync("data/early-gallup-table-source-hashes.json")
  ? JSON.parse(fs.readFileSync("data/early-gallup-table-source-hashes.json", "utf8")) : {};

const q = (quote, check, extra = {}) => ({ quote, check, ...extra });
const wave = (cycle, date, alp, lnp, oth, source, quote, check, extra = {}) => ({
  id: `${date}Morgan`, cycle, date, firm: "Morgan", alp, lnp, dlp: null, oth, source,
  evidence: [q(quote, check)], relation: "printed", ...extra,
});
const raw = (alp, lnp, oth, und) => ({ alp, lnp, dlp: null, oth, und });
const CHECKS = {
  a52c43o5: { alp: 52, lnp: 43, oth: 5 }, a53c43o4: { alp: 53, lnp: 43, oth: 4 },
  a53c42o5: { alp: 53, lnp: 42, oth: 5 }, a54c42o4: { alp: 54, lnp: 42, oth: 4 },
  a55c40o5: { alp: 55, lnp: 40, oth: 5 }, a54c44o2: { alp: 54, lnp: 44, oth: 2 },
  a51c46o3: { alp: 51, lnp: 46, oth: 3 }, a49c48o3: { alp: 49, lnp: 48, oth: 3 },
  a46c50o4: { alp: 46, lnp: 50, oth: 4 }, a47c51o4: { alp: 47, lnp: 51, oth: 4 },
  a50c47o3: { alp: 50, lnp: 47, oth: 3 }, a50c48o2: { alp: 50, lnp: 48, oth: 2 },
  a48c50o2: { alp: 48, lnp: 50, oth: 2 }, a44c56o0: { alp: 44, lnp: 56, oth: 0 },
  a46c54o0: { alp: 46, lnp: 54, oth: 0 }, a45c54o1: { alp: 45, lnp: 54, oth: 1 },
  a42c57o1: { alp: 42, lnp: 57, oth: 1 }, a49c50o1: { alp: 49, lnp: 50, oth: 1 },
  a47c52o1: { alp: 47, lnp: 52, oth: 1 }, a50c49o1: { alp: 50, lnp: 49, oth: 1 },
  a54c45o1: { alp: 54, lnp: 45, oth: 1 }, a56c43o1: { alp: 56, lnp: 43, oth: 1 },
  a59c40o1: { alp: 59, lnp: 40, oth: 1 }, a60c39o1: { alp: 60, lnp: 39, oth: 1 },
  a51c48o1: { alp: 51, lnp: 48, oth: 1 }, a49c49o2: { alp: 49, lnp: 49, oth: 2 },
  a48c51o1: { alp: 48, lnp: 51, oth: 1 }, a48c46o1: { alp: 48, lnp: 46, oth: 1 },
  a48c52o0: { alp: 48, lnp: 52, oth: 0 }, a47c53o0: { alp: 47, lnp: 53, oth: 0 },
  a46c53o1: { alp: 46, lnp: 53, oth: 1 }, a43c56o1: { alp: 43, lnp: 56, oth: 1 },
};

const waves = [
  wave("1946", "1946-02-15", 52, 43, 5, "26174586", "Allotting the 16 pc of \"undecided\" according to how they remembered .voting in 1943, the prospective vote is: Labour, 52 pc; Liberal-Country, 43 pc; Independents, 5 pc.", CHECKS.a52c43o5, { relation: "allocated", note: "The contemporary raw table is 43/39/2 with 16 undecided; a later table prints 44/38/2/16. Both give the allocated 52/43/5." }),
  wave("1946", "1946-03-31", 53, 43, 4, "26182088", "the prospective vote in September is: Labour, 53 pc; Lib-eral-Country, 43 pc; Independents, 4 pc.", CHECKS.a53c43o4, { relation: "allocated", evidence: [
    q("the prospective vote in September is: Labour, 53 pc; Lib-eral-Country, 43 pc; Independents, 4 pc.", CHECKS.a53c43o4),
    q("ducted early in February and at the end of March", {}),
    q("1946, February 52 43 5 April . . . . . 53 43 4 May . . . . . 53 42 5 June . . . . 54 42 4", CHECKS.a53c43o4, { source: "77823503" }),
  ], note: "Interviewed at the end of March 1946; Gallup's later tables call it April. It was once listed twice here, as March and as April." }),
  wave("1946", "1946-05-15", 53, 42, 5, "26189404", "the prospective vote in Sep- tember is: Labour .53 pc Liberal-Country .42 pc Independents . 5 pc", CHECKS.a53c42o5, { relation: "allocated" }),
  wave("1946", "1946-06-15", 54, 42, 4, "231573822", "the prospective vote in Sentember Is: Labor 54 per cent. Liberal-Country 42 « Independent 4 .,", CHECKS.a54c42o4, { relation: "allocated" }),
  wave("1946", "1946-07-15", 55, 40, 5, "245553875", "July survey with undecided divided: (a) Proportion-ately . . 54 42 4 (b) By 1943 vote 55 40 5", CHECKS.a55c40o5, { relation: "allocated" }),
  wave("1946", "1946-09-21", 54, 44, 2, "78267350", "VOTING INTENTIONS Labour ? 54 per cent. Liberal-Country . . 44 per cent. Independents, etc. . 2 per cent.", CHECKS.a54c44o2, { relation: "decided-base", evidence: [
    q("VOTING INTENTIONS Labour ? 54 per cent. Liberal-Country . . 44 per cent. Independents, etc. . 2 per cent.", CHECKS.a54c44o2),
    q("Gallup Poll, Sept. 7 ... 54 43 3 Sept. 21 ... 54 44 2", CHECKS.a54c44o2),
  ] }),
  wave("1949", "1947-07-15", 51, 46, 3, "228810785", "1947 July 46 51 3 Nov. 50 46 4 1948 Feb. 50 46 4 May 51 47 2", CHECKS.a51c46o3, { relation: "retrospective" }),
  wave("1949", "1947-11-15", 46, 50, 4, "230560271", "", {}, { relation: "adjusted", raw: raw(44, 45, 3, 8), originalAllocation: { alp: 49, lnp: 48, oth: 3 }, evidence: [
    q("Allotting the 8 per cent, of \"undecided\" according to how they remembered voting at the last Federal election a year ago, the prospective vote is now — Labor 49 per cent., Liberal 48 Per cent., Independents 3 per cent.", { alp: 49, lnp: 48, oth: 3 }, { basis: "originalAllocation" }),
    q("according to a nation-wide Gallup Poll taken in the last fortnight.", {}),
    q("For the third time in six months the Australian Gallup Poll has asked nationwide cross sections of men and women to name the .party", {}, { source: "103713636" }),
    q("Nov. .. 46 .50 4 Now .. . 46 50 4 Figures for July and November shown above had been adjusted to comply with latest statistics", { alp: 46, lnp: 50, oth: 4 }, { source: "103713636" }),
  ], note: "The first report, on 10 November 1947, gave Labor 49, Coalition 48, others 3; Gallup later adjusted the survey to 46/50/4. The first version was once listed here as a separate October poll, but Gallup counts only one survey between July and December." }),
  wave("1949", "1947-12-15", 46, 50, 4, "49643202", "Dec, 1947 50 46 4 Feb., 1948 50 46 4 It will be noted that", CHECKS.a46c50o4, { relation: "retrospective" }),
  wave("1949", "1948-02-15", 46, 50, 4, "49643202", "Feb., 1948 50 46 4 It will be noted that the proportion of people", CHECKS.a46c50o4, { relation: "retrospective" }),
  wave("1949", "1948-05-15", 47, 51, 2, "247296423", "1948 Feb. . 50 46 4 May . 51 47 2 Election 'Prospects", { alp: 47, lnp: 51, oth: 2 }, { relation: "allocated", raw: raw(42, 46, 2, 10), evidence: [
    q("1948 Feb. . 50 46 4 May . 51 47 2 Election 'Prospects", { alp: 47, lnp: 51, oth: 2 }),
    q("46 out of every 100 answered Liberal or Country Party. 42 said Labor. 2 sRid Independent, and 10 were undecided.", { alp: 42, lnp: 46, oth: 2, und: 10 }, { basis: "raw" }),
    q("1948 Feb. 50 46 4 May 51 47 2", { alp: 47, lnp: 51, oth: 2 }, { source: "228810785" }),
  ], note: "Others corrected from 4 to 2 on 24 December 2026: two printings of the report, and three of Gallup's 1949 tables, give 2, and the three shares then total 100." }),
  wave("1949", "1949-02-15", 50, 47, 3, "26498068", "Leaving out the indecisive 5 p.c., and assuming that Independents again receive 3 p.c. (as in 1946), the figures may be re-stated as: 50 p.c. for Labour; 47 p.c. for Liberal-CP., and 3 p.c. for Independents'.", CHECKS.a50c47o3, { relation: "allocated" }),
  wave("1949", "1949-03-15", 50, 47, 3, "248925231", "Applying those figures to the above table, It niay be restated as:50 50 per cent, for Labor. 47 per cent, for I.iberal-CP. 3 per cent, for Independents.", CHECKS.a50c47o3, { relation: "allocated" }),
  wave("1949", "1949-05-15", 51, 46, 3, "248930343", "Assuming the 16 percent, of \"undecided\" don't change parlies, the situation now Is: — 51 per cent, for Labor 46 per cent, for Llbcral-CP 3 per cent, for Independents Figures in the next table", CHECKS.a51c46o3, { relation: "allocated" }),
  wave("1949", "1949-06-15", 50, 48, 2, "26638908", "slightly in the lead, with 50 p.c compared with 48 p.c. for Libera! CP., and Others 2 p.c.", CHECKS.a50c48o2, { relation: "allocated" }),
  wave("1949", "1949-07-15", 48, 50, 2, "49677307", "result was 50 per cent, for the Liberal and Country parties, 48 per cent, for Labour, and two per cent, for others", { alp: 48, lnp: 50, oth: 2 }, { relation: "allocated", evidence: [q("On this reckoning the result was 50 per cent, for the Liberal and Country parties, 48 per cent, for Labour, and two per cent, for others.", { alp: 48, lnp: 50, oth: 2 }, { tokens: { oth: "two" } })] }),
  wave("1949", "1949-09-15", 48, 50, 2, "279517740", "Dividing them (either proportionately or by their 1946 party vote) the prospective Labor vote on December 10 is 48 per cent.", { alp: 48, lnp: 50, oth: 2 }, { relation: "allocated", evidence: [q("Gallup Poll Sept. ... 50 48 2 These three points", { alp: 48, lnp: 50, oth: 2 })] }),
  wave("1949", "1949-12-04", 48, 50, 2, "230739836", "Dec. 2-4 50 48 2 How a 6 per cent swing' to Liberal-CP", CHECKS.a48c50o2, { relation: "allocated" }),
  wave("1951", "1950-02-15", 44, 56, 0, "244313917", "Gallup Poll Feb. . . 56 . 44 —", CHECKS.a44c56o0, { relation: "allocated", evidence: [q("Gallup Poll Feb. . . 56 . 44 —", CHECKS.a44c56o0, { tokens: { oth: "—" } })] }),
  wave("1951", "1950-03-24", 46, 54, 0, "49742878", "A pi. 54 46 —", CHECKS.a46c54o0, { relation: "allocated", evidence: [
    q("GALLUP POLLS. Feb. 5G 44 — A pi. 54 46 —", CHECKS.a46c54o0, { tokens: { oth: "—" } }),
    q("Gallup Polls Feb. . . 56 44 — Mar. 24 . 54 46 — May 5 . 54 45 1", CHECKS.a46c54o0, { tokens: { oth: "—" }, source: "244164133" }),
  ], note: "Dated 24 March, as Gallup's May 1950 table dates it; the first report, in April, calls it April." }),
  wave("1951", "1950-05-05", 45, 54, 1, "244164133", "After dividing the undecided people (either proportionately or the same as their votes last December) the prospective Liberal-C.P. vote on May 6 was 54 per cent.", CHECKS.a45c54o1, { relation: "allocated", evidence: [q("May 5 . 54 45 1 Labor's' loss of 3 per cent", CHECKS.a45c54o1)], note: "Dated 5 May, as Gallup's own table dates it; the text speaks of the vote on 6 May." }),
  wave("1951", "1950-08-15", 42, 57, 1, "26725079", "prospective Liberal-C.P. vote in August reaches … 57 p.c.", CHECKS.a42c57o1, { relation: "conditional", evidence: [q("Aug. 57 42 1 Effect On Seats Labour's less of 6 p.c.", CHECKS.a42c57o1)], note: "Asked as if an election were called over the onus-of-proof clause in the Communist Party Dissolution Bill, not simply as an election held today. Gallup printed it in the same series as its other polls, and it counts here as one of them." }),
  wave("1951", "1950-11-15", 49, 50, 1, "244339502", "Nov. 50 49 1 It must be remembered, that Labor", CHECKS.a49c50o1, { relation: "allocated" }),
  wave("1951", "1950-12-15", 47, 52, 1, "248325083", "Dec., 1950 .52 47 1 Feb., 1951 .51 48 1", CHECKS.a47c52o1, { relation: "retrospective" }),
  wave("1951", "1951-02-15", 48, 51, 1, "248325083", "", {}, { relation: "leader-question", also: ["27011651", "45697757"], evidence: [
    q("In doing so, 51 per cent. Identified themselves with Liberal-CP and 48 per cent, with Labor. The other 1 per cent, said they were Independents.", CHECKS.a48c51o1),
    q("Dec., 1950 .52 47 1 Feb., 1951 .51 48 1", CHECKS.a48c51o1),
    q("seople were asked in February to name their choice for leader of their Party In Federal Parliament.", {}),
  ], note: "Not a direct voting question. Gallup asked people in February whom they chose as their party's leader in Federal Parliament, and read party support from the answers. It printed the result, 48/51/1, in the same series as its other polls, as it did in October 1953 and July 1955." }),
  wave("1951", "1951-04-22", 47, 52, 1, "45695923", "Gallup Poll Apl. 22 52 47 1", CHECKS.a47c52o1, { relation: "allocated" }),
  wave("1954", "1951-08-15", 50, 49, 1, "230232412", "Gallup Poll Now 49 50 1 Because of the 1949", CHECKS.a50c49o1, { relation: "allocated" }),
  wave("1954", "1951-11-15", 54, 45, 1, "27054607", "Gallup Poll: Now ... 45 54 1", CHECKS.a54c45o1, { relation: "allocated" }),
  wave("1954", "1952-02-15", 52, 47, 1, "231017602", "Gallup Poll: Now 47 52 1 To win a bare majority", CHECKS.a52c47o1, { relation: "allocated" }),
  wave("1954", "1952-05-15", 56, 43, 1, "132282127", "Gallup Poll — May ' ? 43 56 i", CHECKS.a56c43o1, { relation: "allocated", evidence: [q("Gallup Poll — May ' ? 43 56 i", CHECKS.a56c43o1, { tokens: { oth: "i" } })] }),
  wave("1954", "1952-10-15", 59, 40, 1, "245285930", "Labor sentiment may now be estimated at 59 per cent.. Lib.-CP at 40 per cent., and Independents at 1 per cent.", CHECKS.a59c40o1, { relation: "allocated", note: "Month-label qualification: the 29 November 1952 report calls this wave 'Now'; the March 1953 retrospective labels its raw row October. They are one wave, not two." }),
  wave("1954", "1953-02-15", 60, 39, 1, "230721518", "Gallup Poll Feb .... 39 60 1", CHECKS.a60c39o1, { relation: "allocated" }),
  wave("1954", "1953-06-15", 54, 45, 1, "27159883", "Giving them to Labour again, the prospective vote to-day is Labour 54 p.c., LiberalCP. 45 p.c., and Independents 1 p.c.", CHECKS.a54c45o1, { relation: "allocated", raw: raw(49, 40, 1, 10), evidence: [
    q("Giving them to Labour again, the prospective vote to-day is Labour 54 p.c., LiberalCP. 45 p.c., and Independents 1 p.c.", CHECKS.a54c45o1),
    q("Gallup Polls: June 45 54 1 Now 45 54 1", CHECKS.a54c45o1, { source: "266144603" }),
    q("Gallup Polls. June . . 45 54 1 Sept. ... 45 54 1", CHECKS.a54c45o1, { source: "279906591" }),
  ], note: "Published on 22 and 23 July 1953; Gallup's own later tables date the survey to June." }),
  wave("1954", "1953-09-15", 54, 45, 1, "266144603", "Dividing them 'equally again, the prospective vote is now: Labour 54 per cent, Liberal- CP 45 per cent, and Independent 1 per cent.", CHECKS.a54c45o1, { relation: "allocated" }),
  wave("1954", "1953-12-15", 51, 48, 1, "279906591", "Labor . 51% Liberal-C.P. . . 48% Independents .... 1%", CHECKS.a51c48o1, { relation: "allocated" }),
  wave("1954", "1954-02-15", 52, 47, 1, "27211202", "Dividing the undecided peopli about ecfually (according tb hov bhey voted at past elections) the vote in May can be esti mated as: Labour.... 52 p.c Liberal-CP. 47 p.c Independent .. .. .. 1 p.c", CHECKS.a52c47o1, { relation: "allocated", raw: raw(47, 43, 1, 9), also: ["245132663"], note: "One survey, interviewed in February 1954. Some printings of its report label the line Jan., and it was once listed here as a January poll too; the Herald's printing labels it Feb." }),
  wave("1954", "1954-03-15", 49, 49, 2, "50574290", "political support now divides about equally between Labour and L-CP, with 49 per cent each, and 2 per cent Independents.", CHECKS.a49c49o2, { relation: "allocated" }),
  wave("1954", "1954-05-01", 50, 49, 1, "50605326", "If they are divided that way again the above figures become Labour 50 per cent, Liberal-CP 49 per cent, and others 1 per cent.", CHECKS.a50c49o1, { relation: "allocated", raw: raw(46, 47, 1, 6), also: ["48130322"], evidence: [
    q("If they are divided that way again the above figures become Labour 50 per cent, Liberal-CP 49 per cent, and others 1 per cent.", CHECKS.a50c49o1),
    q("VOTING INTENTION March May pc pc Libcral-CP 44 47 Labour 45 46 Independent 2 1 Undecided 9 6", { alp: 46, lnp: 47, oth: 1, und: 6 }, { basis: "raw" }),
    q("allocation of the undecided in proportion to those who nave made up their minds would place Liberal-CP at 50 per cent and Labour at 49 per cent.", {}),
  ], note: "Gallup shared out the 6% undecided two ways: by how they said they last voted (Labor 50, Coalition 49, others 1, its usual method and the one shown) and in proportion (49/50/1). The 48/51/1 once listed here is in no report found. Dated 1 May, as a later Gallup report dates it." }),
  wave("1954", "1954-05-23", 51, 48, 1, "132583702", "", {}, { relation: "contested-seats", raw: raw(48, 46, 1, 5), also: ["245573299"], evidence: [
    q("Labor ... .. . 49:9 54.7 51 pc ' I -CP . . . . . 49.6 43.6 48 pc Ind. '. . . 0.5. 1.7 1 pc", { alp: 51, lnp: 48, oth: 1 }),
    q("They said they would vote: '.' Labor, 48 per cent. .. 'Liberal-CP, 46 per cent. ? Oihers, 1 per cent. Undecided, 5 per cent.", { alp: 48, lnp: 46, oth: 1, und: 5 }, { basis: "raw" }),
  ], note: "Gallup's forecast for polling day, with its 5% undecided shared out by how they said they last voted. The answers themselves were Labor 48, Coalition 46, others 1. It covers the 114 seats that were contested." }),
  wave("1955", "1954-09-15", 48, 52, 0, "248334390", "present party support becomes: —Liberal-CP Liberal-CP 52 per cent. Labor . . . . 48 per cent.", { alp: 48, lnp: 52 }, { relation: "allocated", raw: raw(43, 47, 0, 10), also: ["266300910"], evidence: [
    q("1800 electors answered Liberal-CP 47 per cent. Labor . . 43 per cent. Undecided . 10 per cent.", { alp: 43, lnp: 47, und: 10 }, { basis: "raw" }),
    q("present party support becomes: —Liberal-CP Liberal-CP 52 per cent. Labor . . . . 48 per cent.", { alp: 48, lnp: 52 }),
    q("Sept. . 52 48 — j! Oct. . . 53 47 — <! |; Dec. . . 53 46 1 ' <!", { oth: 0 }, { source: "266300910", tokens: { oth: "—" } }),
  ], note: "The contemporary September report prints the major-party shares. Gallup's 15 February 1955 table supplies the explicit dash for Other." }),
  wave("1955", "1954-10-15", 47, 53, 0, "266300910", "Oct. . . 53 47 —", CHECKS.a47c53o0, { relation: "retrospective", evidence: [q("Oct. . . 53 47 — <! |; Dec. . . 53 46 1 ' <!", CHECKS.a47c53o0, { tokens: { oth: "—" } })] }),
  wave("1955", "1954-12-15", 46, 53, 1, "266300910", "", {}, { relation: "allocated", raw: raw(41, 48, 1, 10), evidence: [
    q("Sept. . 52 48 — j! Oct. . . 53 47 — <! |; Dec. . . 53 46 1 ' <!", CHECKS.a46c53o1),
    q("Liberal-CP, said . 48 p.c. ! Labour 4Ip.c.!; Independent . .. lp.e.j! Undecided .. .. 10 p.c.", { alp: 41, lnp: 48, oth: 1, und: 10 }, { basis: "raw", tokens: { alp: "4I", oth: "lp.e." } }),
  ], note: "Published in Perth on 15 February 1955, but the report's own table labels it December, and a Sydney weekly had the finding on 21 January." }),
  wave("1955", "1955-04-15", 48, 52, 0, "266320831", "present party support may be estimated as: Liberal-CP . 52 per cent. Labour . 48 per cent.", { alp: 48, lnp: 52 }, { relation: "allocated", raw: raw(42, 47, 0, 11), also: ["266335911"], evidence: [
    q("47 p.c. said L-CP. x 42 p.c. said Labour, and 11 p.c. said Undecided.", { alp: 42, lnp: 47, und: 11 }, { basis: "raw" }),
    q("present party support may be estimated as: Liberal-CP . 52 per cent. Labour . 48 per cent.", { alp: 48, lnp: 52 }),
    q("April 52 48 — <i May 56 f 1 ? ji July 57 lfZ 1 y", { oth: 0 }, { source: "266335911", tokens: { oth: "—" } }),
  ], note: "The contemporary April report prints the major-party shares. Gallup's later table supplies the explicit dash for Other." }),
  wave("1955", "1955-05-15", 43, 56, 1, "266325253", "Further questioning of the un-decided people indicated that pre-; sent party support is: Liberal-CP . . , . &bdquo; , &bdquo; . 56 per cent Labour &bdquo; 43 per cent ' Independents .... &bdquo; 1 per cent", CHECKS.a43c56o1, { relation: "allocated" }),
  wave("1955", "1955-07-15", 42, 57, 1, "266335911", "55 p.c. named Mr. Menzies or some other LCP leader. j» !; 40 p.c. named Dr. Evatt or some other Labour leader. <! i; and ;> <! 5 p.c. did not name anyone.", { alp: 40, lnp: 55, und: 5 }, { relation: "leader-question", raw: raw(40, 55, null, 5), evidence: [q("55 p.c. named Mr. Menzies or some other LCP leader. j» !; 40 p.c. named Dr. Evatt or some other Labour leader. <! i; and ;> <! 5 p.c. did not name anyone.", { alp: 40, lnp: 55, und: 5 }, { basis: "raw" })], note: "Not a direct voting question. Gallup asked whom people wanted as leader in Federal Parliament, and read party support from the answers: 55% named a Coalition leader, 40% a Labor one. It printed the result, 42/57/1, in the same series as its other polls, as it did in October 1953." }),
  wave("1955", "1955-02-15", 44, 56, 0, "266325253", "", {}, { relation: "retrospective", also: ["266320831", "266335911"], evidence: [
    q("Feb. 65 . o . 56 44 — April . . . 52 48 —", { alp: 44, lnp: 56, oth: 0 }, { tokens: { oth: "—" } }),
  ], note: "Labor 44, Coalition 56 is printed for February in four later Gallup reports, from May to November 1955. The 46/53/1 once listed here is the December 1954 poll, which one paper published in February." }),
  wave("1955", "1955-08-15", 47, 52, 1, "266353697", "", {}, { relation: "graph", graph: "266353697", evidence: [
    q("accompanying graph shows that support for the LCP has not fallen below 52 per cent since the last House of Representatives elections", { lnp: 52 }),
    q("confirming Australia- 2 wide Gallup Polls, each . 2 of 2000 interviews, made 2 in August and October.", {}, { source: "266353272" }),
  ], note: "The figures are printed on the graph in Gallup's report of 9 November 1955: August, Coalition 52%, Labor 47%. The 1 for others is what is left. A later report gives the interviews as 2,000." }),
];

/* A retrospective article's count belongs only to the survey its quotation identifies. */
const SAMPLES = {
  "1946-06-15Morgan": { sample: 2000, sampleApprox: true, sampleEvidence: { quote: "A cross-section of nearly 2000 men and women gave their present voting Intentions as:" } },
  "1946-07-15Morgan": { sample: 2000, sampleEvidence: { quote: "Two thousand typical men and women voters were interviewed", token: "Two thousand" } },
  "1946-09-21Morgan": { sample: 2000, sampleApprox: true, sampleEvidence: { quote: "Nearly 2000 people were interviewed, and all except 84 of them answered:" } },
  "1948-05-15Morgan": { sample: 2000, sampleEvidence: { quote: "As usual in Gallup Polls, 2000 were interviewed in nearly 200 districts throughout all six States." } },
  "1949-03-15Morgan": { sample: 1700, sampleEvidence: { quote: "In all six States a total of 1700 people were Interviewed." } },
  "1949-07-15Morgan": { sample: 1800, sampleEvidence: { quote: "The answers of the 1800 interviewed throughout Australia were" } },
  "1949-12-04Morgan": { sample: 1900, sampleEvidence: { quote: "Last weekend the Austra- lian Gallup Poll interviewed 1900 people throughout all six States" } },
  "1950-02-15Morgan": { sample: 1600, sampleEvidence: { quote: "All sections of the community were correctly represented in the 1600 pebple interviewed" } },
  "1950-11-15Morgan": { sample: 1550, sampleEvidence: { quote: "In the last three weeks 1550 were Interviewed." } },
  "1951-04-22Morgan": { sample: 1700, sampleEvidence: { quote: "Last week-end the Australian Gallup Poll interviewed 1,700 people throughout all six States", token: "1,700" } },
  "1951-08-15Morgan": { sample: 1600, sampleEvidence: { quote: "The Gallup Poll asked 1600 people:" } },
  "1952-05-15Morgan": { sample: 1800, sampleEvidence: { quote: "This is revealed by a Gallup Poll based on interviews with 1800 people throughout Au.tr. lia." } },
  "1952-10-15Morgan": { sample: 1700, sampleEvidence: { quote: "This is how the 1700 people Interviewed said they would vote." } },
  "1953-02-15Morgan": { sample: 1600, sampleEvidence: { quote: "The Gallup Poll's Australia-wide sample of 1600 interviews is" } },
  "1953-06-15Morgan": { sample: 1700, sampleEvidence: { quote: "That is the finding of the latest Gallup Poll, in which 1,700 people were asked:", token: "1,700" } },
  "1954-02-15Morgan": { sample: 1900, sampleEvidence: { quote: "One thousand nine hundrec people answered:", token: "One thousand nine hundrec" } },
  "1954-05-01Morgan": { sample: 2000, sampleEvidence: { quote: "Two thousand elector throughout Australia were interviewed in this Gallup Poll early in May", token: "Two thousand" } },
  "1954-05-23Morgan": { sample: 2000, sampleApprox: true, sampleEvidence: { quote: "In an Australian- wide poll ?last weekend, nearly 2000 people were, ' intei viewed ' in tne 114 seats being contested." } },
  "1955-08-15Morgan": { sample: 2000, sampleEvidence: { source: "266353272", quote: "confirming Australia- 2 wide Gallup Polls, each . 2 of 2000 interviews, made 2 in August and October." } },
};
for (const w of waves) Object.assign(w, SAMPLES[w.id]);
const FIELDWORK = {
  "1946-09-21Morgan": { dateStart: "1946-09-21", dateEnd: "1946-09-22", fieldDays: ["1946-09-21", "1946-09-22"], fieldworkEvidence: { relative: "last-weekend", quote: "Judging by a nation-wide Gallup Poll last weekend, features of the first preference vote tomorrow will be:" } },
  "1949-12-04Morgan": { dateStart: "1949-12-02", fieldworkEvidence: { relative: "last-weekend", quote: "Last weekend the Austra- lian Gallup Poll interviewed 1900 people throughout all six States", startQuote: "Percentages in the preceding table and in the following table are based on answers December 2 to 4." } },
  "1951-04-22Morgan": { dateStart: "1951-04-21", fieldworkEvidence: { relative: "last-weekend", quote: "Last week-end the Australian Gallup Poll interviewed 1,700 people throughout all six States" } },
  "1954-05-23Morgan": { dateStart: "1954-05-22", fieldworkEvidence: { relative: "last-weekend", quote: "In an Australian- wide poll ?last weekend, nearly 2000 people were, ' intei viewed ' in tne 114 seats being contested." } },
  "1946-03-31Morgan": { dateEnd: "1946-03-31", dateApprox: "end-of-month", fieldworkEvidence: { relative: "end-of-month", quote: "early in February and at the end of March show" } },
  "1946-07-15Morgan": { dateEnd: "1946-07-31", dateApprox: "end-of-month", fieldworkEvidence: { relative: "end-of-month", quote: "The survey was made at the end of July, and voting intentions were given as:" } },
  "1949-03-15Morgan": { dateEnd: "1949-03-31", dateApprox: "end-of-month", fieldworkEvidence: { relative: "end-of-month", quote: "the Gullup Poll asked people at the end of March:" } },
  "1949-07-15Morgan": { dateEnd: "1949-07-31", dateApprox: "end-of-month", fieldworkEvidence: { relative: "end-of-month", quote: "When the survey was taken at the end of July Queensland gave" } },
  "1955-05-15Morgan": { dateEnd: "1955-05-31", dateApprox: "end-of-month", fieldworkEvidence: { relative: "end-of-month", quote: "ot ; a record high level at the end of May, the Gallup Poll announces." } },
};
for (const w of waves) Object.assign(w, FIELDWORK[w.id]);

function sourceRecord(id) {
  const doc = articles.get(id);
  if (!doc) throw new Error(`Gallup source ${id}: missing from Trove article index`);
  const day = new Date(`${doc.date}T00:00:00Z`);
  return {
    articleId: id, title: doc.title, publisher: doc.masthead, published: doc.date,
    header: `${doc.masthead.replace(/^The /, "")}, ${DAYS[day.getUTCDay()]} ${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]} ${day.getUTCFullYear()}, page ${doc.page}`,
    ...(hashes[id] ? { htmlSha256: hashes[id].htmlSha256, pdfSha256: hashes[id].pdfSha256 } : {}),
    html: `${GALLUP_DOWNLOAD_DIR}/APOP-Gallup-${id}.html`,
    pdf: `${GALLUP_DOWNLOAD_DIR}/APOP-Gallup-${id}.pdf`,
    url: gallupDownloadPdf(id),
    articleUrl: `https://trove.nla.gov.au/newspaper/article/${id}`,
  };
}
export const GALLUP_EVIDENCE = { sources: Object.fromEntries([...new Set(waves.flatMap((w) => [w.source, ...w.evidence.map((e) => e.source)]).filter(Boolean))].map((id) => [id, sourceRecord(id)])), waves };

const legacy = JSON.parse(fs.readFileSync("data/early-gallup-waves.json", "utf8"));
const legacyPathById = Object.fromEntries(Object.entries(legacy.sources).map(([id, source]) => [id, { html: source.html, pdf: source.pdf }]));
const legacyLeadership = ["245198753", "230585805", "46768091"];
export const GALLUP_LEGACY_PATHS = {
  ...legacyPathById,
  "245198753": { html: ".build/poll-articles/Trove articles/trove-demographics-245198753.html", pdf: ".build/poll-articles/Trove articles/trove-demographics-245198753.pdf" },
  "230585805": { html: ".build/poll-articles/Trove articles/trove-The-Sun-1942-12-28-230585805.html", pdf: ".build/poll-articles/Trove articles/trove-The-Sun-1942-12-28-230585805.pdf" },
  "46768091": { html: ".build/poll-articles/Trove articles/trove-1943-09-03-46768091.html", pdf: ".build/poll-articles/Trove articles/trove-1943-09-03-46768091.pdf" },
};
export const GALLUP_DOWNLOAD_IDS = [...new Set([
  ...Object.keys(GALLUP_EVIDENCE.sources),
  ...legacy.waves.filter((w) => w.date >= "1943-01-01" && w.date <= "1955-12-31").map((w) => w.source),
  ...legacyLeadership,
])].map((id) => sourceRecord(id));

export function earlyGallupTableSource(cycle, firm, date) {
  const w = waves.find((row) => row.cycle === String(cycle) && row.firm === firm && row.date === date);
  if (!w) return null;
  const s = GALLUP_EVIDENCE.sources[w.source];
  return {
    published: s.published,
    ...(w.dateStart ? { dateStart: w.dateStart } : {}),
    ...(w.dateEnd ? { dateEnd: w.dateEnd } : {}),
    ...(w.fieldDays ? { fieldDays: w.fieldDays } : {}),
    ...(w.dateApprox ? { dateApprox: w.dateApprox } : {}),
    ...(w.sample == null ? {} : { sample: w.sample }),
    ...(w.sampleApprox ? { sampleApprox: true } : {}),
    sourceNote: [w.note, `Evidence: ${s.title}, ${s.publisher}, ${s.published}.`].filter(Boolean).join(" "),
    sources: [
      { url: s.articleUrl, label: s.title, publisher: s.publisher },
      ...(publicCopy(s.pdf) ? [{ url: publicCopy(s.pdf), label: "Our copy of the scan", publisher: s.publisher }] : []),
      // the page's graph, where the figures are printed only on it, and other printings on Trove that settled a reading
      ...(w.graph ? [{ url: gallupGraph(w.graph), label: "The graph in that report (scan)", publisher: s.publisher }] : []),
      ...(w.also || []).map((id) => { const x = sourceRecord(id); return { url: x.articleUrl, label: x.title, publisher: x.publisher }; }),
    ],
  };
}

/* a crop of the scanned page: Trove's text and PDF of an article leave its pictures out */
export function gallupGraph(id) {
  return articleLink(`APOP-Gallup-${id}-graph.png`);
}
/* the article itself; the build puts our copy beside it */
export function gallupDownloadPdf(id) {
  return articleLink(`APOP-Gallup-${id}.pdf`) || `https://trove.nla.gov.au/newspaper/article/${id}`;
}
