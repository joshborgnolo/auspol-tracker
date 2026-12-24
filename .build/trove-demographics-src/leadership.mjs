import { q } from "./voting.mjs";

const paths = (id) => ({
  troveId: id,
  pdf: `../.build/poll-articles/Trove articles/trove-demographics-${id}.pdf`,
  html: `../.build/poll-articles/Trove articles/trove-demographics-${id}.html`,
});
const leader = (id, pollster, paper, published, page, fieldwork, sample, question, measure, leaders, cols, extra = {}) => ({
  id,
  pollster,
  paper,
  published,
  page,
  ...paths(extra.troveId || id.split("-").at(-1)),
  fieldwork,
  sample,
  method: "not stated in the cached article",
  question,
  measure,
  base: "respondents in the printed demographic subgroup",
  leaders,
  leaderRoles: Object.fromEntries(leaders.map((name) => [name, "Federal political leader or leadership candidate as named in question"])),
  cols,
  ...extra,
});
const shares = ["share"];

export const leadershipTables = [
  leader("trove-apop-1942-curtin-vote-245198753", "APOP Gallup", "The Herald (Melbourne)", "1942-08-10", 6, "two weeks before 10 Aug 1942", null, "Which of four statements best describes Mr Curtin's work as Prime Minister?", "job-rating", ["Curtin"], ["excellent", "fairly_good", "another_pm_better", "not_success", "no_answer"], {
    base: "respondents classified by recalled Labour/non-Labour vote",
    leaderRoles: { Curtin: "Prime Minister" },
    corroboratingTroveIds: ["47343509"],
    byVote: { Curtin: { "Labour voters": [48, 39, 6, 3, 4], "Non-Labour voters": [21, 47, 21, 7, 4] } },
    read: "Four-statement job-rating categories are kept verbatim rather than collapsed into approval. The clearer corroborating West Australian printing supplies the Labour 6 that is OCR-damaged in The Herald. State claims are approximate only and are not filed as exact cells.",
    sourceQuotes: [q("47343509", "Chose No 1 (excellent job) .......... 48 21 Chose No 2 (fairly good) ........ 39 47 Chose No 3 (another PM might do better) .......... 6 21 Chose No 4 (not a success)......... 3 7 No answer .. ...... 4 4", "byVote")],
  }),
  leader("trove-apop-1945-first-choice-278976863", "APOP Gallup", "The Sun News-Pictorial", "1945-07-07", 5, "just before Curtin's death in July 1945", null, "First choice for Prime Minister/party leader, with Curtin included", "party-leader-choice", ["Evatt", "Chifley", "Ward", "Forde"], shares, {
    base: "Labour voters; first preference with Curtin available",
    responseOptions: ["Evatt", "Chifley", "Ward", "Forde"],
    byVote: { Evatt: { "Labour voters": [20] }, Chifley: { "Labour voters": [5] }, Ward: { "Labour voters": [4] }, Forde: { "Labour voters": [3] } },
    read: "Only the additional candidate cells absent from the current Trove CSV are filed. Curtin 58 (and the non-Labour Menzies 59 already there) are not duplicated. No residual or no-choice share is derived. This record does not use the OCR-garbled successor table lower in the same article.",
    sourceQuotes: [q("278976863", "Dr. Evatt came next with 20 per cent;. Five per cent, favored Mr. Cliifley, 4 per cent. Mr. Ward and 3 per cent-. Mr. Forde.", "byVote")],
  }),
  leader("trove-apop-1945-successor-103220293", "APOP Gallup", "Goulburn Evening Post", "1945-07-11", 2, "about two weeks before 11 Jul 1945, before Curtin's death", null, "First and second choice for party leader after Curtin was ruled out", "party-leader-choice-successor", ["Evatt", "Chifley", "Forde", "Ward"], shares, {
    base: "Labour and non-Labour voters; includes second preferences of Curtin supporters with first preferences for the four named alternatives",
    responseOptions: ["Evatt", "Chifley", "Forde", "Ward", "Others", "No choice"],
    byVote: {
      Evatt: { "Labour voters": [50], "Non-Labour voters": [38] },
      Chifley: { "Labour voters": [17], "Non-Labour voters": [24] },
      Forde: { "Labour voters": [11], "Non-Labour voters": [12] },
      Ward: { "Labour voters": [8], "Non-Labour voters": [2] },
      Others: { "Labour voters": [1], "Non-Labour voters": [2] },
      "No choice": { "Labour voters": [13], "Non-Labour voters": [23] },
    },
    read: "This is the successor table with Curtin excluded, not the separate Curtin-inclusive first-choice table. Its mixed first-plus-second-preference basis is explicit and is not relabelled as first preference alone. Non-Labour does not mean only Liberal/Country voters.",
    sourceQuotes: [
      q("103220293", "Evatt.. . . 50 per cent. Chifley ..... 17 Forde ...... 11 Ward .' . .. 8 .. Others ...... .1 ,, No choice .... 13", "byVote.Evatt.Labour voters", "byVote.Chifley.Labour voters", "byVote.Forde.Labour voters", "byVote.Ward.Labour voters", "byVote.Others.Labour voters", "byVote.No choice.Labour voters"),
      q("103220293", "Non-Labour voters questioned on the. same subject made these selections: Evatt,- 38. per cent; Chifley, 24 per cent; ,Forde, 12 per cent; Ward, 2 per cent; others, 2 per cent; no answer, 23 per cent.", "byVote.Evatt.Non-Labour voters", "byVote.Chifley.Non-Labour voters", "byVote.Forde.Non-Labour voters", "byVote.Ward.Non-Labour voters", "byVote.Others.Non-Labour voters", "byVote.No choice.Non-Labour voters"),
    ],
  }),
  leader("trove-apop-1953-menzies-vote-249184916", "APOP Gallup", "The Herald (Melbourne)", "1953-01-08", 5, "latest poll reported 8 Jan 1953", null, "Has Mr Menzies done a good job as Prime Minister?", "job-rating", ["Menzies"], ["approve", "disapprove", "undecided"], {
    base: "respondents classified by previous Federal vote",
    leaderRoles: { Menzies: "Prime Minister" },
    corroboratingTroveIds: ["132604973"],
    byVote: { Menzies: { "L-CP voters": [76, 14, null], "Labour voters": [22, 62, null] } },
    read: "Only exact party-vote cells are imported. Approximate State approval claims (about 60 per cent in Queensland, Tasmania and WA) and evenly-divided claims elsewhere have no exact State cell values. Undecided by party vote is unprinted and remains null.",
    sourceQuotes: [
      q("249184916", "Throughout Australia, approval was expressed by 76 per cent, who said they voted Liberal-CP at the last Federal election, and by 22 per cent, of those who said they voted Labor. On the other hand, 62 per cent, of Labor voters", "byVote.Menzies.L-CP voters.0", "byVote.Menzies.Labour voters"),
      q("132604973", "On the other hand, 62 per cent of Labor voters and .14 per cent of Liberal-CP voters said, 'Mr. Menzies has not done a good job.'", "byVote.Menzies.L-CP voters.1"),
    ],
  }),
  leader("trove-apop-1954-evatt-action-47597805", "APOP Gallup", "The Advertiser", "1954-09-04", 4, "week before 4 Sep 1954", null, "Should Dr Evatt have appeared as a barrister at the Petrov enquiry?", "action-approval", ["Evatt"], ["approve", "disapprove", "no_opinion"], {
    base: "men and respondents classified by current party vote",
    leaderRoles: { Evatt: "Leader of the Opposition; action as a barrister at the Petrov enquiry" },
    corroboratingTroveIds: ["12643575"],
    bySex: { Evatt: { Men: [36, 45, 19] } },
    byVote: { Evatt: { "Labour voters": [47, 23, 30], "L-CP voters": [null, 59, null] } },
    read: "This is approval of one specified action, not a general Evatt job rating. The Petrov payment question is separate and is not imported as an Evatt measure. L-CP approval and no-opinion cells were not printed and remain null.",
    sourceQuotes: [
      q("47597805", "Among men, 45 p.c said that Dr Evatt should not have appeared. 36 p.c. approved his appearance, and 19 p.c. had no opinion.", "bySex"),
      q("47597805", "Of LCP voters. 59 p.c. said that Dr. Evatt should not have appeared. Labor voters, however, were inclinded to agree with his action, and answered: — Approve 47 p.c disapprove 23 p.c and no opinion 30 p.c.", "byVote"),
    ],
  }),
  leader("trove-apop-1955-party-choice-266308099", "APOP Gallup", "Daily News (Perth)", "1955-04-19", 4, "week before Easter 1955", null, "Do you favour the current leader or someone else as leader of your party in Federal Parliament?", "party-leader-choice", ["Evatt", "Menzies"], shares, {
    base: "current Labour and Liberal-Country voters, each answering about their own party",
    responseOptions: ["Evatt", "Menzies", "Someone else", "Couldn't say"],
    byVote: {
      Evatt: { "Labour voters": [51] }, Menzies: { "L-CP voters": [90] },
      "Someone else": { "Labour voters": [26], "L-CP voters": [3] },
      "Couldn't say": { "Labour voters": [23], "L-CP voters": [7] },
    },
    read: "Own-party choice, not an all-elector approval rating or preferred-PM contest. The two party bases remain separate even though They share response-option labels.",
    sourceQuotes: [
      q("266308099", "Dr. Bvatt , said 51 per cent. < Someone else, said 26 per cent. !; Couldn't say , said 23 per cent.", "byVote.Evatt", "byVote.Someone else.Labour voters", "byVote.Couldn't say.Labour voters"),
      q("266308099", "Mr. Menzies, qaid 90 per cent. !; Someone else, said 3 per cent. J; Couldn't say, said 7 per cent.", "byVote.Menzies", "byVote.Someone else.L-CP voters", "byVote.Couldn't say.L-CP voters"),
    ],
  }),
  leader("trove-apop-1955-opposition-performance-266336236", "APOP Gallup", "Daily News (Perth)", "1955-08-22", 4, "latest poll reported 22 Aug 1955", null, "Is Dr Evatt's Labour Party in Federal Parliament doing fairly well or not?", "opposition-performance", ["Evatt"], ["fairly_well", "not_well", "no_idea"], {
    base: "respondents classified by current Labour/Liberal-Country vote",
    subject: "Dr Evatt's Labour Party Opposition in Federal Parliament, not Evatt's personal job rating",
    leaderRoles: { Evatt: "Leader of the Opposition; subject is the performance of his parliamentary party" },
    byVote: { Evatt: { "L-CP voters": [22, 57, 21], "Labour voters": [49, 27, 24] } },
    read: "Institution-level Opposition performance is kept distinct from both Evatt personal approval and the separate Menzies-government-performance question in the same article.",
    sourceQuotes: [q("266336236", "LCP Labour voters voters I \" pe. p.c. ; Fairly well 22 \\ 49 Not well 57 27 ; No idea 21 24", "byVote")],
  }),
  leader("trove-morgan-1971-11-hawke-actu-110692577", "Morgan Gallup", "The Canberra Times", "1971-12-06", 7, "November 1971", 2000, "Do you approve or disapprove of the way Mr Hawke is handling his job as ACTU president?", "job-rating", ["Hawke"], ["approve", "disapprove", "undecided"], {
    base: "women and respondents classified by current party vote",
    leaderRoles: { Hawke: "ACTU president (not a parliamentary or party-leader rating)" },
    bySex: { Hawke: { Women: [32, 39, 29] } },
    byVote: { Hawke: { "ALP voters": [53, 26, 21], "L-CP voters": [null, 57, null], "DLP voters": [null, 43, null] } },
    read: "Only figures printed for a subgroup are filed. L-CP and DLP approval/undecided remain null, and a national 2,000-plus sample description is retained as 2,000 rather than treated as an exact subgroup n.",
    sourceQuotes: [
      q("110692577", "a different but similar Australia-wide crosssection of more than 2.000 people", "sample"),
      q("110692577", "Women answered: Approve : 32 per cent, disapprove 39 | per cent, undecided 29 per j cent.", "bySex"),
      q("110692577", "Of ALP voters, 53 per cent now approve Mr Hawke, while 26 per cent disapprove and 21 per cent are undecided.", "byVote.Hawke.ALP voters"),
      q("110692577", "Disapproval was cxprcssd by 57 per ccnt of L-CP voters and by 43 per cent of DLP voters.", "byVote.Hawke.L-CP voters", "byVote.Hawke.DLP voters"),
    ],
  }),
  leader("trove-morgan-1983-opposition-choice-116375970", "APOP Gallup", "The Canberra Times", "1983-03-28", 8, "first two weekends after Peacock elected Liberal leader in Mar 1983", null, "Who would make a better Leader of the Federal Opposition, Peacock or Howard?", "party-leader-choice", ["Peacock", "Howard"], shares, {
    base: "respondents in the named party-vote or State subgroup",
    leaderRoles: { Peacock: "Federal Opposition Leader", Howard: "candidate for Federal Opposition Leader" },
    byVote: { Howard: { "ALP voters": [7], "L-NP voters": [11] } },
    byState: { Peacock: { Victoria: [77] }, Howard: { NSW: [12] } },
    read: "Only the numeric subgroup claims are filed. The article prints no subgroup Peacock shares for ALP, L-NP or NSW, no Howard share for Victoria, and no numeric sex/age splits. Those cells are not inferred from national 71/10/3 or said-to-be-similar prose.",
    sourceQuotes: [
      q("116375970", "But 7 per cent of Labor voters preferred Mr Howard compared with 11 per cent of Liberal-National Party voters.", "byVote"),
      q("116375970", "77 per cent preferred Mr Peacock in Victoria and 12 per cent preferred Mr Howard in NSW.", "byState"),
    ],
  }),
  leader("trove-morgan-1983-ppm-vote-116396050", "Morgan Gallup", "The Canberra Times", "1983-11-17", 12, "last weekend of October and first weekend of November 1983", null, "Who would make the better Prime Minister, Hawke or Peacock?", "preferred-prime-minister", ["Hawke", "Peacock"], shares, {
    base: "Liberal-National Party voters",
    leaderRoles: { Hawke: "Prime Minister", Peacock: "Leader of the Opposition" },
    byVote: { Peacock: { "L-NP voters": [43] }, Hawke: { "L-NP voters": [37] } },
    read: "Preferred-PM among current Coalition voters, not party-leader choice and not all-elector PPM. The unprinted residual/undecided cell remains absent rather than derived as 20 per cent.",
    sourceQuotes: [q("116396050", "Only 43 per cent of Liberal Party-National Party voters think the Leader of the Opposition, Mr Peacock, would make a better Prime Minister than Mr Hawkc, according to a poll published in The Bulletin magazine yesterday. The Morgan Gallup Poll showed that 37 per cent of coalition voters^ said Mr Hawkc would make the better Prime Minister.", "byVote")],
  }),
  leader("trove-morgan-1984-approval-vote-136923815", "Morgan Gallup", "The Canberra Times", "1984-10-25", 12, "13 Oct 1984", 958, "Approval of Hawke's work as Prime Minister and Peacock's work as Opposition Leader by party vote", "job-rating", ["Hawke", "Peacock"], ["approve", "disapprove", "undecided"], {
    base: "respondents classified by current ALP/Liberal-National vote",
    leaderRoles: { Hawke: "Prime Minister", Peacock: "Leader of the Opposition" },
    byVote: { Hawke: { "ALP voters": [93, null, null], "L-NP voters": [39, null, null] }, Peacock: { "ALP voters": [9, null, null], "L-NP voters": [33, null, null] } },
    read: "Approve-only party-vote cells. Disapproval and undecided are not printed and stay null. This concerns the 13 October 958-person poll, not the separate two-weekend leadership-continuation poll on 6 and 13 October.",
    sourceQuotes: [
      q("136923815", "The October 13 poll, which questioned 958 voters", "sample"),
      q("136923815", "Ninety-three per cent of Labor voters and 39 per cent of LiberalNational party voters approve of Hawke's work as Prime Minister. But only 33 per cent of LiberalNational party voters and nine per cent of ALP voters approve of Mr Peacock's work as Opposition Leader.", "byVote"),
    ],
  }),
  leader("trove-morgan-1986-hawke-sex-118208145", "Morgan Gallup", "The Canberra Times", "1986-02-27", 11, "8–9 and 15–16 Feb 1986 weekends", 2864, "Approval of the way Mr Hawke was doing his job by sex", "job-rating", ["Hawke"], ["approve", "disapprove", "undecided"], {
    base: "men and women in the national sample",
    leaderRoles: { Hawke: "Prime Minister" },
    bySex: { Hawke: { Men: [60, null, null], Women: [54, null, null] } },
    read: "Approve-only sex cells. The 2,864 sample belongs to the two-weekend political poll; the separate BHP question used a 1,520-person one-weekend sample and is not substituted.",
    sourceQuotes: [
      q("118208145", "The poll surveyed 2,864 electors.", "sample"),
      q("118208145", "The poll showed that 60 per ccnt of men (down 3 per cent) approved of the way Mr Hawke was doing his job, compared with 54 per cent of women (down 5 per ccnt).", "bySex"),
    ],
  }),
  leader("trove-morgan-1986-howard-vote-118132239", "Morgan Gallup", "The Canberra Times", "1986-07-17", 13, "28–29 Jun and 5–6 Jul 1986", null, "Approval of the way Mr Howard was doing his job among Coalition voters", "job-rating", ["Howard"], ["approve", "disapprove", "undecided"], {
    base: "Coalition voters",
    leaderRoles: { Howard: "Leader of the Opposition" },
    byVote: { Howard: { "Coalition voters": [41, null, null] } },
    read: "Approve-only party-vote cell; disapproval and undecided remain null. The overall 69/18 preferred-PM result is not converted into a Coalition-voter PPM split.",
    sourceQuotes: [q("118132239", "Mr Howard also increased support among coalition voters - 41 per cent approved of the way he was doing his job, an improvement of 3 percentage points.", "byVote")],
  }),
  leader("trove-morgan-1987-approval-subgroups-118295925", "Morgan Gallup", "The Canberra Times", "1987-06-04", 8, "23–24 May 1987", null, "Approval of Hawke and Howard by sex or current party vote", "job-rating", ["Hawke", "Howard"], ["approve", "disapprove", "undecided"], {
    base: "men, women and respondents in the named current-party subgroup",
    leaderRoles: { Hawke: "Prime Minister", Howard: "Leader of the Opposition" },
    bySex: { Hawke: { Men: [63, null, null], Women: [56, null, null] } },
    byVote: { Hawke: { "ALP voters": [86, null, null] }, Howard: { "Liberal voters": [42, null, null] } },
    read: "Approve-only subgroup cells. Preferred-PM is a separate overall measure in the article and is not mixed into these job-rating rows.",
    sourceQuotes: [
      q("118295925", "Mr Hawke's standing among ALP voters was up 3 per cent to 86 per cent, among male voters up 4 per cent to 63 per cent and among women voters up 1 per cent to 56 percent.", "bySex", "byVote.Hawke"),
      q("118295925", "Only 42 per cent of Liberal voters said they approved of how Mr Howard was handling his job.", "byVote.Howard"),
    ],
  }),
  leader("trove-morgan-1988-approval-vote-101985994", "Morgan Gallup", "The Canberra Times", "1988-06-01", 10, "14–21 May 1988", 2147, "Approval of Hawke among ALP voters and Howard among Liberal voters", "job-rating", ["Hawke", "Howard"], ["approve", "disapprove", "undecided"], {
    base: "respondents in the named current-party subgroup",
    leaderRoles: { Hawke: "Prime Minister", Howard: "Leader of the Opposition" },
    byVote: { Hawke: { "ALP voters": [78, null, null] }, Howard: { "Liberal voters": [46, null, null] } },
    read: "Current party-vote approval only. Disapproval and undecided were not printed and remain null.",
    sourceQuotes: [
      q("101985994", "Of the 2147 electors from all states interviewed between May 14 and May 21", "sample"),
      q("101985994", "Approval of the Prime Minister, Mr Hawke, was 1 steady at 78 per cent of ALP voters, with 46 per ! cent of Liberal voters, up 4 points, giving the nod -to the Leader of the Opposition, Mr Howard.", "byVote"),
    ],
  }),
  leader("trove-morgan-1989-ppm-subgroups-122264854", "Morgan Gallup", "The Canberra Times", "1989-05-24", 15, "12 May 1989", 1016, "Preferred Prime Minister by current party vote and sex", "preferred-prime-minister", ["Hawke", "Peacock"], shares, {
    base: "men, women and respondents in the named current-party subgroup",
    leaderRoles: { Hawke: "Prime Minister", Peacock: "Leader of the Opposition" },
    responseOptions: ["Hawke", "Peacock", "Cannot say", "Cannot say or named someone else"],
    byVote: {
      Hawke: { "ALP voters": [89], "Liberal voters": [18], "National voters": [10] },
      Peacock: { "ALP voters": [5], "Liberal voters": [69], "National voters": [84] },
      "Cannot say": { "ALP voters": [6], "National voters": [6] },
      "Cannot say or named someone else": { "Liberal voters": [13] },
    },
    bySex: {
      Hawke: { Men: [52], Women: [51] }, Peacock: { Men: [36], Women: [35] }, "Cannot say": { Men: [12], Women: [null] },
    },
    read: "Preferred-PM, not approval. Liberal voters' combined cannot-say-or-named-someone-else response is kept as its own printed label. Women's residual response was not printed and is null rather than derived as 14 per cent.",
    sourceQuotes: [
      q("122264854", "poll of 1016 electors surveyed on May 12", "sample"),
      q("122264854", "89 per cent of ALP voters supported Mr Hawke for Prime Minister, compared with 5 per cent for the Opposition leader. Six per cent could not say.", "byVote.Hawke.ALP voters", "byVote.Peacock.ALP voters", "byVote.Cannot say.ALP voters"),
      q("122264854", "Of Liberal voters, 69 per cent said Mr Peacock, 18 per cent said Mr Hawke and 13 per cent could not say or named someone else.", "byVote.Hawke.Liberal voters", "byVote.Peacock.Liberal voters", "byVote.Cannot say or named someone else.Liberal voters"),
      q("122264854", "Mr Peacock's support was higher among National Party voters with 84 per cent, compared with 10 per cent for Mr Hawke. Six per cent could not say.", "byVote.Hawke.National voters", "byVote.Peacock.National voters", "byVote.Cannot say.National voters"),
      q("122264854", "Among male voters, 52 per cent supported Mr Hawke, 36 per cent Mr Peacock, with 12 per cent unable to say. Fifty-one per cent of women preferred Mr Hawke and 35 per cent Mr Peacock.", "bySex"),
    ],
  }),
  leader("trove-morgan-1991-successor-choice-129104373", "Morgan Gallup", "The Canberra Times", "1991-02-23", 9, "February poll published 23 Feb 1991", 1096, "Preferred successor to Hawke as Labor Prime Minister", "party-leader-choice", ["Keating"], shares, {
    base: "Labor voters",
    leaderRoles: { Keating: "candidate for Labor leader and Prime Minister" },
    byVote: { Keating: { "Labor voters": [7] } },
    read: "This open successor-choice cell is kept separate from the forced Beazley-v-Keating question in the next record. Overall 43/11/9/6 and Coalition choices are national rather than demographic cells and are not refiled here.",
    sourceQuotes: [
      q("129104373", "A Morgan Gallup poll of 1096 voters", "sample"),
      q("129104373", "Keating, was preferred by only 6 per cent of respondents and 7 per cent of Labor voters.", "byVote"),
    ],
  }),
  leader("trove-morgan-1991-beazley-keating-129104373", "Morgan Gallup", "The Canberra Times", "1991-02-23", 9, "February poll published 23 Feb 1991", 1096, "Direct choice between Beazley and Keating for Labor leader", "party-leader-choice", ["Beazley", "Keating"], shares, {
    base: "Labor voters answering the direct Beazley/Keating choice",
    troveId: "129104373",
    byVote: { Beazley: { "Labor voters": [42] }, Keating: { "Labor voters": [46] } },
    read: "Direct two-candidate Labor-leader choice among Labor voters; the source says Keating was ahead 46 to 42. This is not the same question or base as preferred Prime Minister or the open successor list.",
    sourceQuotes: [
      q("129104373", "A Morgan Gallup poll of 1096 voters", "sample"),
      q("129104373", "However, among Labor voters Mr Keating was ahead 46 per cent to 42 per cent.", "byVote"),
    ],
  }),
  leader("trove-morgan-1991-labor-choice-122367621", "Morgan Gallup", "The Canberra Times", "1991-07-03", 1, "15–16 Jun 1991", null, "Preferred Labor leader/Prime Minister among Labor voters", "party-leader-choice", ["Hawke", "Keating", "Beazley", "Howe"], shares, {
    base: "Labor voters",
    byVote: { Hawke: { "Labor voters": [61] }, Keating: { "Labor voters": [16] }, Beazley: { "Labor voters": [5] }, Howe: { "Labor voters": [1] } },
    read: "Own-party leadership preference. The overall 37/14/9/8 figures and the separate all-elector Beazley-v-Keating 45/39 choice are not demographic subgroups and are not folded into this row.",
    sourceQuotes: [q("122367621", "Among Labor Voters Bob Hawke held a clear lead in popularity, with 61 per cent support, compared with 68 per cent last year. According to the poll conducted on the weekend of June 15-16, Paul Keating rated 16 per cent among Labor Voters, Beazley 5 per cent and new Deputy Prime Minister Brian Howe 1 per cent", "byVote")],
  }),
  leader("trove-morgan-1992-approval-sex-137172156", "Morgan", "The Canberra Times", "1992-08-11", 4, "25–26 Jul and 1–2 Aug 1992", 2369, "Approval of Keating and Hewson by sex", "job-rating", ["Keating", "Hewson"], ["approve", "disapprove", "undecided"], {
    base: "men and women in the national sample",
    leaderRoles: { Keating: "Prime Minister", Hewson: "Leader of the Opposition" },
    bySex: { Keating: { Men: [35, null, null], Women: [26, null, null] }, Hewson: { Men: [42, null, null], Women: [37, null, null] } },
    read: "Approve-only sex cells from the 2,369-person Morgan/Time poll. The separate AGB poll described later in the article has a different house and is not mixed in.",
    sourceQuotes: [
      q("137172156", "Male support for the leaders was 35 per cent and 42 per cent respectively, compared with female support of 26 per cent and 37 per cent respectively.", "bySex"),
      q("137172156", "The poll was taken on July 25-26 and August 1-2, and questioned 2369 voters.", "sample"),
    ],
  }),
  leader("trove-morgan-1992-ppm-sex-137172156", "Morgan", "The Canberra Times", "1992-08-11", 4, "25–26 Jul and 1–2 Aug 1992", 2369, "Preferred Prime Minister by sex", "preferred-prime-minister", ["Hewson", "Keating"], shares, {
    base: "men and women in the national sample",
    leaderRoles: { Hewson: "Leader of the Opposition", Keating: "Prime Minister" },
    troveId: "137172156",
    bySex: { Hewson: { Men: [44], Women: [46] }, Keating: { Men: [44], Women: [36] } },
    read: "Preferred-PM sex cells are separate from the approval cells in the previous record. Sex-specific undecided shares are not printed and are not derived from the national 15 per cent.",
    sourceQuotes: [
      q("137172156", "More women believe Dr Hewson would make the better Prime Minister, 46 per cent compared with 44 per cent of men, and Mr Keating was supported by 36 per cent of women and 44 per cent of men.", "bySex"),
      q("137172156", "The poll was taken on July 25-26 and August 1-2, and questioned 2369 voters.", "sample"),
    ],
  }),
  leader("trove-morgan-1992-approval-sex-126953979", "Morgan", "The Canberra Times", "1992-11-07", 2, "poll published in Time Australia on 7 Nov 1992", null, "Approval of Keating and Hewson by sex", "job-rating", ["Keating", "Hewson"], ["approve", "disapprove", "undecided"], {
    base: "men and women in the national Morgan sample",
    leaderRoles: { Keating: "Prime Minister", Hewson: "Leader of the Opposition" },
    bySex: { Keating: { Men: [41, null, null], Women: [32, null, null] }, Hewson: { Men: [41, null, null], Women: [35, null, null] } },
    read: "These are Morgan/Time ratings, not the separate Saulwick or AGB figures in the same Poll Watch article. Disapproval and undecided by sex were not printed.",
    sourceQuotes: [q("126953979", "The Morgan Poll found Mr Kcating's approval rating was 41 per cent with men, 32 per cent with women. Dr Hewson's approval was 41 per cent with men, 35 per cent with women.", "bySex")],
  }),
  leader("trove-agb-1993-ppm-sex-126974207", "AGB McNair", "The Canberra Times", "1993-02-06", 2, "late January 1993", null, "Preferred Prime Minister by sex", "preferred-prime-minister", ["Keating", "Hewson"], shares, {
    base: "men and women in the AGB McNair/Bulletin sample",
    leaderRoles: { Keating: "Prime Minister", Hewson: "Leader of the Opposition" },
    bySex: { Keating: { Men: [47], Women: [37] }, Hewson: { Men: [34], Women: [36] } },
    read: "AGB preferred-PM sex cells, not job approval and not the separate late-January Saulwick approval results discussed immediately before them.",
    sourceQuotes: [q("126974207", "Men preferred Mr Keating (47 per cent) over Dr Hewson ( 34 per cent) as prime minister, while women were more evenly split. Mr Keating was the preferred option of 37 per cent of the women while 36 per ccnt preferred Dr Hewson.", "bySex")],
  }),
  leader("trove-saulwick-1993-approval-sex-127232220", "Saulwick", "The Canberra Times", "1993-06-12", 2, "2 Jun 1993", 1000, "Approval of Keating and Hewson by sex", "job-rating", ["Keating", "Hewson"], ["approve", "disapprove", "undecided"], {
    base: "men and women in the national telephone sample",
    leaderRoles: { Keating: "Prime Minister", Hewson: "Leader of the Opposition" },
    bySex: { Keating: { Men: [26, null, null], Women: [22, null, null] }, Hewson: { Men: [16, null, null], Women: [19, null, null] } },
    read: "Sex cells from the 2 June Saulwick telephone poll, not the separate 21–23 and 28–30 May AGB poll described above them. No disapproval or undecided sex cells were printed.",
    sourceQuotes: [
      q("127232220", "Mr Keating's approval rating among men (26 per cent) was higher than among women (22 per cent). Dr Hewson's rating among women (19 per cent) was higher than among men (16 per cent).", "bySex"),
      q("127232220", "The Saulwick poll used data from 1000 telephone interviews with voters across Australia on June 2.", "sample"),
    ],
  }),
];

const mcmahonWhitlam = (suffix, readingDate, mcmahonLcp, whitlamAlp, current = {}) => leader(`trove-morgan-${suffix}-leader-vote-102020329`, "Morgan Gallup", "The Canberra Times", "1972-05-09", 10, readingDate, current.sample ?? null, "Approval of McMahon's handling of the Prime Ministership and Whitlam's handling of the Opposition leadership by party vote", "job-rating", ["McMahon", "Whitlam"], ["approve", "disapprove", "undecided"], {
  base: "respondents classified by current ALP/Liberal-Country Party vote",
  leaderRoles: { McMahon: "Prime Minister", Whitlam: "Leader of the Opposition" },
  readingDate,
  byVote: {
    McMahon: { "L-CP voters": mcmahonLcp, ...(current.mcmahonAlp ? { "ALP voters": current.mcmahonAlp } : {}) },
    Whitlam: { "ALP voters": whitlamAlp, ...(current.whitlamLcp ? { "L-CP voters": current.whitlamLcp } : {}) },
  },
  read: current.read || "Retrospective party-vote series printed in the 9 May 1972 article. The month is the table column, not a new publication date; no all-elector values are duplicated from the Trove leadership CSV.",
  sourceQuotes: current.sourceQuotes || [
    q("102020329", current.lcpQuote, "byVote.McMahon"),
    q("102020329", current.alpQuote, "byVote.Whitlam"),
  ],
});

leadershipTables.push(
  mcmahonWhitlam("1971-04", "April 1971 table column", [67, 3, 30], [61, 19, 20], { lcpQuote: "L-CP VOTERS ON PM: Ap- Dis- Unprove ap- de prove cided % % </o April 67 3 30", alpQuote: "April „ _ 61 19 20" }),
  mcmahonWhitlam("1971-08", "August 1971 table column", [54, 26, 20], [56, 24, 20], { lcpQuote: "August 54 26 20", alpQuote: "August ... 56 24 20" }),
  mcmahonWhitlam("1971-11", "November 1971 table column", [55, 24, 21], [48, 27, 25], { lcpQuote: "Nov. 55 24 21", alpQuote: "Nov 48 27 25" }),
  mcmahonWhitlam("1972-02", "February 1972 table column", [42, 34, 24], [47, 24, 29], { lcpQuote: "Feb. 42 34 24", alpQuote: "February 47 24 29" }),
  mcmahonWhitlam("1972-04", "interviewing completed 8 Apr 1972", [37, 44, 19], [52, 26, 22], {
    sample: 2316,
    mcmahonAlp: [18, null, null], whitlamLcp: [23, null, null],
    read: "Current April cells complete the party-vote table with the two cross-party approve-only cells. Their disapproval and undecided values were not printed and stay null.",
    sourceQuotes: [
      q("102020329", "In an Australia-wide survey, 2,316 people were asked whether they approved or disapproved Mr McMahon's handling of his job as Prime Minister", "sample"),
      q("102020329", "Feb. 42 34 24 April 37 44 19", "byVote.McMahon.L-CP voters"),
      q("102020329", "Of ALP voters, 18 per cent approved of Mr McMahon, which is the same as in February.", "byVote.McMahon.ALP voters"),
      q("102020329", "April _ .. 52 26 _ 22", "byVote.Whitlam.ALP voters"),
      q("102020329", "Of Liberal-Country Party voters 23 per cent now approve of Mr Whitlam, compared with 26 per cent in February.", "byVote.Whitlam.L-CP voters"),
    ],
  }),
  leader("trove-morgan-1972-07-hawke-actu-101999198", "Morgan Gallup", "The Canberra Times", "1972-08-14", 9, "July 1972", 2000, "Approval of Hawke's handling of the ACTU presidency by sex and party vote", "job-rating", ["Hawke"], ["approve", "disapprove", "undecided"], {
    base: "women and respondents classified by current party vote",
    leaderRoles: { Hawke: "ACTU president (not a parliamentary or party-leader rating)" },
    bySex: { Hawke: { Women: [41, 35, 24] } },
    byVote: { Hawke: { "ALP voters": [63, 16, 21], "L-CP voters": [34, 50, 16] } },
    read: "July 1972 ACTU job rating; subgroup values are not inferred from the overall 48/32/20. Sample is the article's rounded 2,000-plus national description, not a subgroup n.",
    sourceQuotes: [
      q("101999198", "n different but similar Australia-wide crosssection of more than 2,000 people", "sample"),
      q("101999198", "Women answered: approve 41, disapprove 35Cb, undecided 24%.", "bySex"),
      q("101999198", "Of ALP voters 63% row approve of Mr Hawkc while I6% disapprove and 21% are undecided. Of L-CP voters, however, 50% disapprove of Mr Hawkc, 34% approve (ind 16% are undecided.", "byVote"),
    ],
  }),
  leader("trove-morgan-1972-11-hawke-actu-110624886", "Morgan Gallup", "The Canberra Times", "1972-12-11", 7, "November 1972", 2000, "Approval of Hawke's handling of the ACTU presidency by sex and party vote", "job-rating", ["Hawke"], ["approve", "disapprove", "undecided"], {
    base: "women and respondents classified by current party vote",
    leaderRoles: { Hawke: "ACTU president (not a parliamentary or party-leader rating)" },
    bySex: { Hawke: { Women: [40, 35, 25] } },
    byVote: { Hawke: { "ALP voters": [69, 15, 16], "L-CP voters": [26, 55, 19] } },
    read: "November 1972 ACTU job rating; subgroup values are not inferred from the overall 48/32/20. Sample is the rounded national 2,000-plus description.",
    sourceQuotes: [
      q("110624886", "a different but similar Australia - wide cross-section of more than 2,000 people", "sample"),
      q("110624886", "Women answered: approve 40%, disapprove 35%, undecided 25%.", "bySex"),
      q("110624886", "Of ALP voters, 69% now approve of Mr Hawke, while 15% disapprove of him and 16% are undecided. Of Liberal - Country Party voters, however, 55% disapprove of Mr Hawke, 26% approve of him and 19% are undecided.", "byVote"),
    ],
  }),
);
