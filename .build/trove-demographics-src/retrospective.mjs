import { q } from "./voting.mjs";

const choice = (id, published, page, fieldwork, sourceId, question, leaders, byVote, sourceQuotes, extra = {}) => ({
  id,
  pollster: "APOP Gallup",
  paper: extra.paper || "The Advertiser",
  published,
  page,
  troveId: sourceId,
  pdf: `../.build/poll-articles/Trove articles/trove-demographics-${sourceId}.pdf`,
  html: `../.build/poll-articles/Trove articles/trove-demographics-${sourceId}.html`,
  fieldwork,
  sample: extra.sample ?? null,
  method: "card-assisted Australia-wide Gallup interview; detailed mode not restated in the retrospective table",
  question,
  measure: extra.measure || "party-leader-choice",
  base: extra.base || "own-party voters; first choice for leader of their party in Federal Parliament",
  leaders,
  leaderRoles: Object.fromEntries(leaders.map((name) => [name, "candidate for Federal parliamentary party leader"])),
  responseOptions: extra.responseOptions || [...leaders, ...Object.keys(byVote).filter((name) => !leaders.includes(name))],
  cols: ["share"],
  byVote,
  read: extra.read,
  sourceQuotes,
});

export const retrospectiveTables = [
  choice("trove-apop-1946-first-choice-243847056", "1947-12-17", 11, "June 1946 retrospective column printed 17 Dec 1947", "243847056", "First choice for Federal parliamentary party leader", ["Chifley", "Evatt", "Ward", "Forde", "Calwell", "Dedman", "Menzies", "Casey", "Fadden", "Earle Page", "Spender"], {
    Chifley: { "Labour voters": [55] }, Evatt: { "Labour voters": [31] }, Ward: { "Labour voters": [5] }, Forde: { "Labour voters": [4] }, Calwell: { "Labour voters": [null] }, Dedman: { "Labour voters": [2] },
    Menzies: { "L-CP voters": [44] }, Casey: { "L-CP voters": [34] }, Fadden: { "L-CP voters": [10] }, "Earle Page": { "L-CP voters": [5] }, Spender: { "L-CP voters": [3] },
    "No answer": { "Labour voters": [3], "L-CP voters": [4] },
  }, [q("243847056", "LABOR FIRST PREFERENCES June, 46 Today p.c. p.c. Chifley . . 55 ' 62 Evatt . . 31 23 Ward ... 5 9 Forde . . 4 Calwell . - 1 Dedman .2 1 No ans. 3 4", "byVote.Chifley.Labour voters", "byVote.Evatt.Labour voters", "byVote.Ward.Labour voters", "byVote.Forde.Labour voters", "byVote.Dedman.Labour voters", "byVote.No answer.Labour voters"), q("243847056", "Menzies . , 44 41 Casey ... 34 40 Fadden . . 10 . 10 Earle Page 5 . 4 Spender . . 3 ' 2 No ans. . . 4 3", "byVote.Menzies", "byVote.Casey", "byVote.Fadden", "byVote.Earle Page", "byVote.Spender", "byVote.No answer.L-CP voters")], {
    paper: "The Herald (Melbourne)",
    read: "June 1946 column of a retrospective first-preference table. Calwell is null rather than zero: the table notes that he replaced Forde only in the latest survey. These are own-party choices, not all-elector approval.",
  }),
  choice("trove-apop-1947-first-choice-243847056", "1947-12-17", 11, "recent poll labelled 'Today' on 17 Dec 1947", "243847056", "First choice for Federal parliamentary party leader", ["Chifley", "Evatt", "Ward", "Forde", "Calwell", "Dedman", "Menzies", "Casey", "Fadden", "Earle Page", "Spender"], {
    Chifley: { "Labour voters": [62] }, Evatt: { "Labour voters": [23] }, Ward: { "Labour voters": [9] }, Forde: { "Labour voters": [null] }, Calwell: { "Labour voters": [1] }, Dedman: { "Labour voters": [1] },
    Menzies: { "L-CP voters": [41] }, Casey: { "L-CP voters": [40] }, Fadden: { "L-CP voters": [10] }, "Earle Page": { "L-CP voters": [4] }, Spender: { "L-CP voters": [2] },
    "No answer": { "Labour voters": [4], "L-CP voters": [3] },
  }, [q("243847056", "LABOR FIRST PREFERENCES June, 46 Today p.c. p.c. Chifley . . 55 ' 62 Evatt . . 31 23 Ward ... 5 9 Forde . . 4 Calwell . - 1 Dedman .2 1 No ans. 3 4", "byVote.Chifley.Labour voters", "byVote.Evatt.Labour voters", "byVote.Ward.Labour voters", "byVote.Calwell.Labour voters", "byVote.Dedman.Labour voters", "byVote.No answer.Labour voters"), q("243847056", "Menzies . , 44 41 Casey ... 34 40 Fadden . . 10 . 10 Earle Page 5 . 4 Spender . . 3 ' 2 No ans. . . 4 3", "byVote.Menzies", "byVote.Casey", "byVote.Fadden", "byVote.Earle Page", "byVote.Spender", "byVote.No answer.L-CP voters")], {
    paper: "The Herald (Melbourne)",
    read: "Current column of the 17 Dec 1947 table. The store keeps the article's own date/label rather than importing the different October 1947 dating used by a later retrospective. Forde is null after Calwell replaced him; it is not a numeric zero.",
  }),
  choice("trove-apop-1947-labor-second-243847056", "1947-12-17", 11, "recent poll reported 17 Dec 1947", "243847056", "Labour voters' second preferences if Chifley were excluded", ["Evatt", "Ward", "Dedman", "Calwell"], {
    Evatt: { "Labour voters": [60] }, Ward: { "Labour voters": [21] }, Dedman: { "Labour voters": [8] }, Calwell: { "Labour voters": [5] }, Undecided: { "Labour voters": [6] },
  }, [q("243847056", "If Chifley had been excluded, Evatt would have received 60 per cent, of the votes, with 21 per cent, for Ward, 8 per cent, for Dedman, 5 per cent, for Calwell, and 6 per cent, undecided.", "byVote")], {
    paper: "The Herald (Melbourne)",
    measure: "party-leader-choice-second-preference",
    base: "Labour voters, conditional scenario excluding Chifley",
    read: "Second-preference scenario, not the first-preference 62/23/9/1/1 table. Article gives no comparable 1946 scenario values.",
  }),
  choice("trove-apop-1947-lcp-second-no-casey-243847056", "1947-12-17", 11, "recent poll reported 17 Dec 1947", "243847056", "Liberal-Country voters' second preferences if Casey were excluded", ["Menzies", "Fadden", "Earle Page", "Spender"], {
    Menzies: { "L-CP voters": [65] }, Fadden: { "L-CP voters": [16] }, "Earle Page": { "L-CP voters": [9] }, Spender: { "L-CP voters": [6] }, Undecided: { "L-CP voters": [4] },
  }, [q("243847056", "If Casey had not been in the vote, Menzies would have received a clear majority over the other; three:— Menzies, 65 per cent.; Fadden, 16 per cent.; Earle Page, 9 pef cent.; Spender, 6 per cent.; and undecided, 4 per cent.", "byVote")], {
    paper: "The Herald (Melbourne)",
    measure: "party-leader-choice-second-preference",
    base: "Liberal-Country voters, conditional scenario excluding Casey",
    read: "Printed conditional scenario without Casey. This corrects the parent audit's LCP 53/42 summary: those figures do not occur in this article's two LCP second-preference scenarios.",
  }),
  choice("trove-apop-1947-lcp-second-no-menzies-243847056", "1947-12-17", 11, "recent poll reported 17 Dec 1947", "243847056", "Liberal-Country voters' second preferences if Menzies were excluded", ["Casey", "Fadden", "Earle Page", "Spender"], {
    Casey: { "L-CP voters": [61] }, Fadden: { "L-CP voters": [23] }, "Earle Page": { "L-CP voters": [7] }, Spender: { "L-CP voters": [5] }, Undecided: { "L-CP voters": [4] },
  }, [q("243847056", "Without Menzies, , Casey would also have received an absolute majority, with 61 per cent, in his favor, compared with Fadden, 23 per cent.; Earle Page, 7 per cent.; Spender, 5 per cent.; and updecided 4 per cent.", "byVote")], {
    paper: "The Herald (Melbourne)",
    measure: "party-leader-choice-second-preference",
    base: "Liberal-Country voters, conditional scenario excluding Menzies",
    read: "Separate conditional scenario without Menzies. It is not merged with the without-Casey table even though both describe second preferences.",
  }),
  choice("trove-apop-1949-first-choice-45705069", "1951-03-17", 3, "1949 retrospective table column", "45705069", "First choice for Federal parliamentary party leader", ["Chifley", "Evatt", "Ward", "Calwell", "McKenna", "Menzies", "Casey", "Fadden", "Page", "Harrison"], {
    Chifley: { "Labour voters": [78] }, Evatt: { "Labour voters": [16] }, Ward: { "Labour voters": [2] }, Calwell: { "Labour voters": [2] }, McKenna: { "Labour voters": [null] },
    Menzies: { "L-CP voters": [53] }, Casey: { "L-CP voters": [27] }, Fadden: { "L-CP voters": [10] }, Page: { "L-CP voters": [5] }, Harrison: { "L-CP voters": [3] },
    Others: { "Labour voters": [2], "L-CP voters": [2] },
  }, [q("45705069", "Liberal-CP— First Choice. 1947 1949 1951 p.c. p.c p.c Menzies .. .. 41 53 75 Casey ? 40 27 18 Fadden .... 10 10 4 Page ? 4 5 1 Harrison ... — 3 1 Others ? 5 2 1", "byVote.Menzies", "byVote.Casey", "byVote.Fadden", "byVote.Page", "byVote.Harrison", "byVote.Others.L-CP voters"), q("45705069", "Labor— First Choice 1947 1949 1951 p.c. px. p.c Chifley .. ..62 78 83 Evatt ? 23 16 9 Ward ? 9 2 3 CalweD .... 1 2 2 McKenna ... — — l Others .... 5 2 2", "byVote.Chifley", "byVote.Evatt", "byVote.Ward", "byVote.Calwell", "byVote.Others.Labour voters")], {
    read: "1949 column of the three-wave first-choice table. McKenna's blank/dash is null. The 1947 column is not duplicated because the complete 1947 source table is already represented from 17 Dec 1947, including its different no-answer row.",
  }),
  choice("trove-apop-1951-first-choice-45705069", "1951-03-17", 3, "recent poll reported 17 Mar 1951", "45705069", "First choice for Federal parliamentary party leader", ["Chifley", "Evatt", "Ward", "Calwell", "McKenna", "Menzies", "Casey", "Fadden", "Page", "Harrison"], {
    Chifley: { "Labour voters": [83] }, Evatt: { "Labour voters": [9] }, Ward: { "Labour voters": [3] }, Calwell: { "Labour voters": [2] }, McKenna: { "Labour voters": [1] },
    Menzies: { "L-CP voters": [75] }, Casey: { "L-CP voters": [18] }, Fadden: { "L-CP voters": [4] }, Page: { "L-CP voters": [1] }, Harrison: { "L-CP voters": [1] },
    Others: { "Labour voters": [2], "L-CP voters": [1] },
  }, [q("45705069", "Liberal-CP— First Choice. 1947 1949 1951 p.c. p.c p.c Menzies .. .. 41 53 75 Casey ? 40 27 18 Fadden .... 10 10 4 Page ? 4 5 1 Harrison ... — 3 1 Others ? 5 2 1", "byVote.Menzies", "byVote.Casey", "byVote.Fadden", "byVote.Page", "byVote.Harrison", "byVote.Others.L-CP voters"), q("45705069", "Labor— First Choice 1947 1949 1951 p.c. px. p.c Chifley .. ..62 78 83 Evatt ? 23 16 9 Ward ? 9 2 3 CalweD .... 1 2 2 McKenna ... — — l Others .... 5 2 2", "byVote.Chifley", "byVote.Evatt", "byVote.Ward", "byVote.Calwell", "byVote.McKenna", "byVote.Others.Labour voters")], {
    sample: null,
    read: "Current 1951 first-choice table. The sample appears as OCR 'l,/uu'; it is not used by the generator as evidence for a numeric sample, so sample remains null here rather than being guessed from that garble.",
  }),
  choice("trove-apop-1951-labor-first-second-45705069", "1951-03-17", 3, "recent poll reported 17 Mar 1951", "45705069", "After allocating second choices of Chifley supporters", ["Evatt", "Ward", "Calwell", "McKenna"], {
    Evatt: { "Labour voters": [56] }, Ward: { "Labour voters": [null] }, Calwell: { "Labour voters": [null] }, McKenna: { "Labour voters": [null] },
  }, [q("45705069", "Second preference of Chifley supporters go overwhelmingly to Dr. Evatt, who then goes.to 56 p.C leaving Messrs. Ward, Calwell and McKenna all 'bunched' at about 11 p.c. each.", "byVote.Evatt")], {
    measure: "party-leader-choice-first-plus-second",
    base: "Labour voters after allocating second choices of Chifley supporters",
    read: "Only the exact 56 per cent Evatt figure is numeric evidence. Ward, Calwell and McKenna are null because 'about 11 each' is approximate and does not justify three exact 11-point cells.",
  }),
  choice("trove-apop-1951-lcp-first-second-45705069", "1951-03-17", 3, "recent poll reported 17 Mar 1951", "45705069", "After allocating second choices of Menzies supporters", ["Casey", "Fadden"], {
    Casey: { "L-CP voters": [53] }, Fadden: { "L-CP voters": [31] },
  }, [q("45705069", "After allocating the second choice of Menzies supporters, Mr. Casey goes to 53 p.c. and Mr. Fadden to 31 p.c.", "byVote")], {
    measure: "party-leader-choice-first-plus-second",
    base: "Liberal-Country voters after allocating second choices of Menzies supporters",
    read: "Printed pollster allocation, not a deterministic recalculation from the first-choice cells.",
  }),
  choice("trove-apop-1952-first-choice-47404486", "1952-10-17", 4, "recent poll reported 17 Oct 1952", "47404486", "First and second choices for Federal parliamentary party leader — first-choice table", ["Evatt", "Calwell", "McKenna", "Fraser", "Clarey", "Pollard", "Menzies", "Casey", "Fadden", "Holt", "McBride", "Harrison"], {
    Evatt: { "Labour voters": [75] }, Calwell: { "Labour voters": [11] }, McKenna: { "Labour voters": [5] }, Fraser: { "Labour voters": [4] }, Clarey: { "Labour voters": [3] }, Pollard: { "Labour voters": [2] },
    Menzies: { "L-CP voters": [72] }, Casey: { "L-CP voters": [18] }, Fadden: { "L-CP voters": [4] }, Holt: { "L-CP voters": [3] }, McBride: { "L-CP voters": [2] }, Harrison: { "L-CP voters": [1] },
  }, [q("47404486", "Liberal-CP — First Choice Menzies ? 72 p.c. Casey ? 18 p.c Fadden ? 4 p.c Holt ? 3 p.c. McBride ? 2 p.c. Harrison .... f. .. 1 p.c", "byVote.Menzies", "byVote.Casey", "byVote.Fadden", "byVote.Holt", "byVote.McBride", "byVote.Harrison"), q("47404486", "Labor — First'Choice Evatt ? 75 p.c. Calwll ? 11 p.c McKenna ? 5 p.c. Fraser ? 4 p.c Clarey ? 3 p.c Pollard ? 2 p.c", "byVote.Evatt", "byVote.Calwell", "byVote.McKenna", "byVote.Fraser", "byVote.Clarey", "byVote.Pollard")], {
    sample: null,
    read: "First-choice table; second preferences are filed separately so the two measures are not conflated. Sample remains null because its 1,800 is not needed for demographic verification.",
  }),
  choice("trove-apop-1952-first-second-47404486", "1952-10-17", 4, "recent poll reported 17 Oct 1952", "47404486", "After allocating second preferences of the current party leader's supporters", ["Calwell", "McKenna", "Fraser", "Clarey", "Pollard", "Casey", "Fadden", "Holt", "McBride", "Harrison"], {
    Calwell: { "Labour voters": [26] }, McKenna: { "Labour voters": [23] }, Fraser: { "Labour voters": [23] }, Clarey: { "Labour voters": [null] }, Pollard: { "Labour voters": [null] },
    Casey: { "L-CP voters": [57] }, Fadden: { "L-CP voters": [24] }, Holt: { "L-CP voters": [null] }, McBride: { "L-CP voters": [null] }, Harrison: { "L-CP voters": [null] },
  }, [q("47404486", "After allocating the second preferences of Menzies' supporters, Casey goes to 57 p.c. and Fadden to 24 p.c.", "byVote.Casey", "byVote.Fadden"), q("47404486", "Second preferences of Evatt's supporters are spread over the other five Labor men, giving Calwell (26 p.c.) a slight lead over McKenna and Fraser (23 p.c. each).", "byVote.Calwell", "byVote.McKenna", "byVote.Fraser")], {
    measure: "party-leader-choice-first-plus-second",
    base: "own-party voters after allocating current leader supporters' second preferences",
    read: "Only the exact printed leaders are numeric. No residual is shared among unprinted candidates and a full second-choice distribution is not reconstructed.",
  }),
  choice("trove-apop-1953-first-choice-47627466", "1954-11-06", 4, "1953 'year ago' retrospective column", "47627466", "Choice for Federal parliamentary party leader", ["Evatt", "Calwell", "Ward", "Fraser", "McKenna", "Makin", "Clarey", "Menzies", "Casey", "Fadden", "Holt", "McEwan", "Harrison", "Page"], {
    Evatt: { "Labour voters": [79] }, Calwell: { "Labour voters": [8] }, Ward: { "Labour voters": [4] }, Fraser: { "Labour voters": [4] }, McKenna: { "Labour voters": [3] }, Makin: { "Labour voters": [null] }, Clarey: { "Labour voters": [2] }, Others: { "Labour voters": [null] },
    Menzies: { "L-CP voters": [83] }, Casey: { "L-CP voters": [12] }, Fadden: { "L-CP voters": [2] }, Holt: { "L-CP voters": [2] }, McEwan: { "L-CP voters": [1] }, Harrison: { "L-CP voters": [1] }, Page: { "L-CP voters": [null] },
  }, [q("47627466", "LIBERAL-CP. LEADER Tear aco, Oct., p.c. p.c Menzies ? 83 87 Casey ? 12 7 Fadden ? 2 2 Holt .... ..2 1 McEwan ? 1 1 Harrison ? 1 1 Page ? — 1", "byVote.Menzies", "byVote.Casey", "byVote.Fadden", "byVote.Holt", "byVote.McEwan", "byVote.Harrison"), q("47627466", "LABOR LEADER Year ago. OcL, Evatt ? 79 66 Calwell .. .: .. 8 10 Ward ... ? 4 6 Fnuer . .. .. 4 4 McKenna ? 3 4 Makin ? — 4 Chuey ? 2 2 Others ... — 4", "byVote.Evatt", "byVote.Calwell", "byVote.Ward", "byVote.Fraser", "byVote.McKenna", "byVote.Clarey")], {
    read: "Year-ago (1953) column of the 1954 article. Dashes for Makin, Page and Others are null. Principal Menzies/Evatt values are retained here as part of the complete printed candidate table, even though their own-party rows also exist in the all-voter Trove CSV.",
  }),
  choice("trove-apop-1954-first-choice-47627466", "1954-11-06", 4, "second half of October 1954", "47627466", "Choice for Federal parliamentary party leader", ["Evatt", "Calwell", "Ward", "Fraser", "McKenna", "Makin", "Clarey", "Menzies", "Casey", "Fadden", "Holt", "McEwan", "Harrison", "Page"], {
    Evatt: { "Labour voters": [66] }, Calwell: { "Labour voters": [10] }, Ward: { "Labour voters": [6] }, Fraser: { "Labour voters": [4] }, McKenna: { "Labour voters": [4] }, Makin: { "Labour voters": [4] }, Clarey: { "Labour voters": [2] }, Others: { "Labour voters": [4] },
    Menzies: { "L-CP voters": [87] }, Casey: { "L-CP voters": [7] }, Fadden: { "L-CP voters": [2] }, Holt: { "L-CP voters": [1] }, McEwan: { "L-CP voters": [1] }, Harrison: { "L-CP voters": [1] }, Page: { "L-CP voters": [1] },
  }, [q("47627466", "LIBERAL-CP. LEADER Tear aco, Oct., p.c. p.c Menzies ? 83 87 Casey ? 12 7 Fadden ? 2 2 Holt .... ..2 1 McEwan ? 1 1 Harrison ? 1 1 Page ? — 1", "byVote.Menzies", "byVote.Casey", "byVote.Fadden", "byVote.Holt", "byVote.McEwan", "byVote.Harrison", "byVote.Page"), q("47627466", "LABOR LEADER Year ago. OcL, Evatt ? 79 66 Calwell .. .: .. 8 10 Ward ... ? 4 6 Fnuer . .. .. 4 4 McKenna ? 3 4 Makin ? — 4 Chuey ? 2 2 Others ... — 4", "byVote.Evatt", "byVote.Calwell", "byVote.Ward", "byVote.Fraser", "byVote.McKenna", "byVote.Makin", "byVote.Clarey", "byVote.Others")], {
    read: "Current 1954 first-choice table. 'Chuey' is OCR for Clarey; the value is used only because it is in the same row position as the 1953 Clarey label and corroborated by the 1952 table, with no name normalisation beyond the explicit Clarey candidate.",
  }),
  choice("trove-apop-1954-first-second-47627466", "1954-11-06", 4, "second half of October 1954", "47627466", "After allocating second preferences of the current party leader's supporters", ["Calwell", "Ward", "Casey", "Fadden"], {
    Calwell: { "Labour voters": [28] }, Ward: { "Labour voters": [24] }, Casey: { "L-CP voters": [40] }, Fadden: { "L-CP voters": [18] },
  }, [q("47627466", "After allocating second preferences of Mr. Menzies's supporters. Mr. Casey goes to 40 pc and Sir Arthur Fadden to 18 p.c.", "byVote.Casey", "byVote.Fadden"), q("47627466", "With second preferences of Dr. Evatt's supporters, Mr. Calwell goes to 28 px., and. Mr. Ward to 24", "byVote.Calwell", "byVote.Ward")], {
    measure: "party-leader-choice-first-plus-second",
    base: "own-party voters after allocating current leader supporters' second preferences",
    read: "Pollster-printed first-plus-second allocations, not a second-preference-only distribution and not derived by subtraction.",
  }),
];
