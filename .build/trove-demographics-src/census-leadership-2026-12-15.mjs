import { q } from "./voting.mjs";

const sources = {
  apop: (id, date, page, field) => ({ troveId: id, pollster: "APOP Gallup", paper: "The Advertiser", published: date, page, fieldwork: field }),
  ct: (id, date, page, field) => ({ troveId: id, pollster: "Morgan Gallup", paper: "The Canberra Times", published: date, page, fieldwork: field }),
  asrb: (id, date, page, field) => ({ troveId: id, pollster: "ASRB", paper: "The Canberra Times", published: date, page, fieldwork: field }),
};
const leader = (source, id, question, measure, base, roles, cols, data, sourceQuotes, extra = {}) => ({
  ...source,
  ...(extra.pollster ? { pollster: extra.pollster } : {}),
  ...Object.fromEntries(Object.entries(data.dimensions || {})),
  ...((source.pdf) ? {} : { pdf: `../.build/poll-articles/Trove articles/trove-demographics-${source.troveId}.pdf`, html: `../.build/poll-articles/Trove articles/trove-demographics-${source.troveId}.html` }),
  sample: extra.sample ?? null,
  method: "as identified by the saved source; otherwise not restated",
  id, question, measure, base,
  leaders: Object.keys(roles), leaderRoles: roles, cols,
  ...data.rows,
  ...(extra.dimensions || {}),
  read: extra.read,
  ...(extra.corroboratingTroveIds ? { corroboratingTroveIds: extra.corroboratingTroveIds } : {}),
  sourceQuotes,
});
const semantic = (id, quote, base, question) => ({ troveId: id, quote, semanticAnchors: { base: { record: base[0], quote: base[1] }, question: { record: question[0], quote: question[1] } } });
const approval = ["approve", "disapprove", "undecided"];
const popularity = ["popular", "indifferent", "unpopular", "dont_know"];
const fourStatement = ["excellent", "fairly_good", "another_pm_better", "not_success"];

export const censusLeaderTables = [
  leader(sources.apop("48765520", "1943-08-31", 4, "August 1943"), "trove-apop-1943-curtin-vote-48765520", "Which of four statements best expressed feelings about Mr Curtin as Prime Minister?", "job-rating", "current Labour versus other voters, four response statements; 'Other People' as printed", { Curtin: "Prime Minister" }, fourStatement, {
    dimensions: { byVote: { Curtin: { "Labour voters": [52, 43, 4, 1], "Other People": [9, 38, 37, 16], } } },
  }, [
    q("25984557", "Labour Other Voters. People. Pc. Pc. Chnvo No. 1 (excellent job). 52 9 Chose No. 2 (fairly good job). 43 38 Chose No. 3 (another P.M. might do better) ...... 4 37 Chose No. 4 (not a success) 1 16", "byVote"),
    semantic("48765520", "People Interviewed were asked to say which of four statements best expressed their feelings about Mr. Curtin as Prime Minister.", ["response statements", "statements"], ["Curtin as Prime Minister", "Mr. Curtin as Prime Minister"]),
  ], { corroboratingTroveIds: ["25984557"], read: "Clear corroborating Mercury table. Four statement categories exactly; don't infer whether no-answer was reported because no such row is printed. Separate from December 1942's four-plus-no-answer scale." }),

  leader(sources.ct("102200912", "1972-03-07", 9, "February 1972"), "trove-morgan-1972-hawke-actu-102200912", "Do you approve or disapprove of how Mr Hawke handled his job as ACTU president?", "job-rating", "women and respondents classified by current ALP/LCP/DLP party vote, ACTU presidency rather than parliamentary or party leader", { Hawke: "ACTU president (not a party or parliamentary leader)" }, approval, {
    dimensions: { bySex: { Hawke: { Women: [31, 39, 30] } }, byVote: { Hawke: { "ALP voters": [54, 25, 21], "L-CP voters": [null, 52, null], "DLP voters": [null, 53, null] } } },
  }, [
    q("102200912", "approve 31 per cent, disapprove 39 per cent, undecidcd 30 per cent.", "bySex"),
    q("102200912", "There is also little change since November among ALP voters, of whom 54 per ccnt now approve Mr Hawke, while 25 per cent disapprove and 21 per ccnt are undccidcd.", "byVote.Hawke.ALP voters"),
    q("102200912", "Disapproval among Liberal - Country' Party voters has declined from 57 per ccnt to 52 per cent since November, but among DLP voters it has risen from 43 per cent to 53 per ccnt.", "byVote.Hawke.L-CP voters", "byVote.Hawke.DLP voters"),
    q("102200912", "different but similar Australia-wide cross-sectionsof of more than 2,000 people", "sample"),
  ], { sample: 2000, read: "Approval of ACTU role, not leader preference. LCP and DLP only disapproval printed; other two cells stay null. National rounded 2,000+ is not an exact sample." }),

  leader(sources.ct("110619300", "1972-11-07", 11, "end of October 1972"), "trove-morgan-1972-oct-leaders-vote-110619300", "Approve/disapprove of McMahon's handling as PM and Whitlam's as Opposition Leader by party vote?", "job-rating", "current ALP and Liberal-Country Party voters, approval series by subgroup; not public party choice", { "McMahon": "Prime Minister", "Whitlam": "Leader of the Opposition" }, approval, {
    dimensions: {
      byVote: {
        McMahon: { "L-CP voters": [53, 27, 20], "ALP voters": [null, null, null] },
        Whitlam: { "ALP voters": [61, null, null], "L-CP voters": [21, null, null] },
      },
    },
  }, [
    q("110619300", "October . 53 27 20", "byVote.McMahon.L-CP voters"),
    q("110619300", "The next table shows that Mr Whitlam is now approved 61% of ALP voters, 4% more than in September:", "byVote.Whitlam.ALP voters.0"),
    q("110619300", "Of Lib-CP voters 21% now approve of Mr Whitlam* com* pared with 26% in September.", "byVote.Whitlam.L-CP voters.0"),
    q("110619300", "These are findings of an Australia-wide Gallup Poll of 2,189 people at the end of October.", "sample"),
  ], { sample: 2189, read: "Only cross-party and own-party approve indices except LCP-complete McMahon row. ALP voter approve is unreadable 'l&laquo;%', so it remains null rather than adopting16 from the lead. Whitlam/ALP and cross-party disapproval undecided are also null." }),

  leader(sources.ct("110699589", "1973-02-23", 7, "February 1973"), "trove-morgan-1973-feb-leaders-vote-110699589", "Approve or disapprove of way Whitlam handles PM role and Snedden handles Opposition Leader role, by ALP and L-CP voters?", "job-rating", "ALP and L-CP voters in the February 1973 sample of 2,073 (distinct from the May voting-intention sample of 2,258)", { Whitlam: "Prime Minister", Snedden: "Leader of the Opposition" }, approval, {
    dimensions: { byVote: { Whitlam: { "ALP voters": [85, null, null], "L-CP voters": [34, null, null] }, Snedden: { "L-CP voters": [47, null, null], "ALP voters": [35, null, null] } } },
  }, [
    q("110699589", "Of ALP voters, 85% approve Mr Whitlam's handling of his job as Prime Minister, and so do 34% of L-CP voters.", "byVote.Whitlam"),
    q("110699589", "Of LC-P approve the way Mr Snedden is handling his job as Leader of the Opposition, and so do 35% of ALP voters. \"Dong his best\" and \"Too early to say\" were usual comments. (c) Roy Morgan and Aus tralian Public Opinion Poll. % % % 25 57 18 31 49 20 18 32 50 34 46 20 38 23 39 voters. 47%", "byVote.Snedden"),
    q("110699589", "These are the answers of 2,073 people aged !6 and over in an Australia wide Gallup Poll this month.", "sample"),
  ], { sample: 2073, read: "Approval only cells per party-vote subgroup. February sample 2,073 is not conflated with May election-intent sample of 2,258 despite later separate Gallup polls." }),

  leader(sources.asrb("110715076", "1973-06-18", 6, "interviewing two weekends before 18 June 1973"), "trove-asrb-1973-jun-popularity-110715076", "Give each leader a personal mark out of 10 for popularity; 7–10 popular, 5–6 indifferent, 1–4 unpopular", "leader-popularity", "national 2,000 respondents within sex or intended party base; rating 3 different leaders not PPM", { Whitlam: "Prime Minister", Snedden: "Leader of the Opposition", Anthony: "Country Party leader, not prime minister or PPM candidate" }, popularity, {
    dimensions: {
      bySex: {
        Whitlam: { Total: [48, null, null, null], Men: [54, null, null, null], Women: [41, null, null, null] },
        Snedden: { Total: [30, null, null, null], Men: [29, null, null, null], Women: [31, null, null, null] },
        Anthony: { Total: [34, null, null, null], Men: [33, null, null, null], Women: [null, null, null, null] },
      },
      byVote: { Whitlam: { "ALP voters": [78, null, null, null] }, Snedden: { "Liberal voters": [48, null, null, null] }, Anthony: { "Country Party voters": [79, null, null, null] } },
    },
  }, [
    q("110715076", "Mr Whitlam's popularity has risen to 48%, well ahead of both the Leader of the Opposition, Mr Snedden, and the Leader of the Country Party, Mr Antho ny. The poll showed that Mr Snedden was a popular choice, with 30% of voters, and Mr Anthony, with 34%.", "bySex.Whitlam.Total", "bySex.Snedden.Total", "bySex.Anthony.Total"),
    q("110715076", "78% of Labor voters, and Mr Anthony with 79% I of Country Party voters, Mr Snedden.was popular with only 48% of Liberal voters.", "byVote"),
    q("110715076", "Popular ... 48 54 41 30 29 31 34 33 3fi", "bySex.Whitlam.Men", "bySex.Whitlam.Women", "bySex.Snedden.Men", "bySex.Snedden.Women", "bySex.Anthony.Men"),
    q("110715076", "Two thousand people in 80 electorates in six States and the ACT were interviewed.", "sample"),
  ], { sample: 2000, read: "ASRB three-level leader popularity, not job rating or PPM. Party choice is not imposed: Whitlam-Labor, Snedden-Liberal and Anthony-Country base separately. Only popular printed cells; Anthony women's glyph '3fi' is unreadable and stored null, not as36 inherited from the lead. Sample text spells out Two thousand, covered by a deterministic number-word parser." }),

  leader(sources.asrb("110749038", "1973-09-24", 7, "interviewing two weekends before 24 September 1973"), "trove-asrb-1973-sep-popularity-110749038", "Personal 0–10 leader popularity graded popular 7–10, indifferent 5–6, unpopular 1–4, by sex and intended vote", "leader-popularity", "ASRB respondents in sex/intended party-vote categories; three separately rated leaders, not PPM", { Whitlam: "Prime Minister", Snedden: "Opposition Leader", Anthony: "Country Party leader" }, ["popular"], {
    dimensions: {
      bySex: { Whitlam: { Total: [44], Men: [50], Women: [38] }, Snedden: { Total: [25], Men: [22], Women: [28] }, Anthony: { Total: [31], Men: [31], Women: [31] } },
      byVoteAgainstLeader: {
        Whitlam: { "ALP voters": [75], "Liberal voters": [16], "Country Party voters": [11] },
        Snedden: { "ALP voters": [10], "Liberal voters": [42], "Country Party voters": [37] },
        Anthony: { "ALP voters": [16], "Liberal voters": [42], "Country Party voters": [73] },
      },
    },
  }, [
    q("110749038", "He is now a pppular choice with 44% and unpopular with 319k.", "bySex.Whitlam.Total"),
    q("110749038", "In the same period the popularity of the Leader of the Opposition, Mr Snedden, fell from 30% to 25%.", "bySex.Snedden.Total"),
    q("110749038", "The poll shows that the Leader of the Country Party, Mr Anthony, is popular with 31%, a drop of 3% since June.", "bySex.Anthony.Total"),
    q("110749038", "He was considerably more popular with men (50i/c) than women (38%). Mr Snedden was more popular with women (28%) than men (22%), and Mr Anthony was equally popular with both sexes (31%).", "bySex.Whitlam.Men", "bySex.Whitlam.Women", "bySex.Snedden.Men", "bySex.Snedden.Women", "bySex.Anthony.Men", "bySex.Anthony.Women"),
    q("110749038", "Popular . 75 16 11 10 42 37 16 42 73", "byVoteAgainstLeader"),
    semantic("110749038", "People were asked about each leader: 'If you personally had to give him a mark out of 10 for his popularity with you, what mark would you give?\" The results were then graded, as previously, into three categories: popular (between seven and 10 marks), indifferent (five or six marks) and unpopular (one to four marks).", ["respondents", "People"], ["Personal", "personally"]),
  ], { read: "Single-column popular share to avoid interpreting approval table percentages as job rating. National total repeats context of corresponding sex rows but isn't added to group membership. Anthony's Country Party base is not PPM." }),

  leader(sources.asrb("110765715", "1974-03-11", 6, "two weekends before 11 March 1974 (last February weekend)"), "trove-asrb-1974-feb-popularity-110765715", "Personal 0–10 leader popularity by sex and intended vote", "leader-popularity", "ASRB respondents within sex or intended ALP/Liberal/Country Party vote; three independently rated leaders", { Whitlam: "Prime Minister", Snedden: "Opposition Leader", Anthony: "Country Party leader, not PPM or its candidate" }, ["popular"], {
    dimensions: {
      bySex: { Whitlam: { Total: [42], Men: [48], Women: [36] }, Snedden: { Total: [26], Men: [23], Women: [29] }, Anthony: { Total: [32], Men: [32], Women: [33] } },
      byVoteAgainstLeader: {
        Whitlam: { "ALP voters": [76], "Liberal voters": [13], "Country Party voters": [10] },
        Snedden: { "ALP voters": [10], "Liberal voters": [44], "Country Party voters": [31] },
        Anthony: { "ALP voters": [15], "Liberal voters": [44], "Country Party voters": [72] },
      },
    },
  }, [
    q("110765715", "The Prime Minister is popular with 42% of voters", "bySex.Whitlam.Total"),
    q("110765715", "The Leader of the Liberal Party, Mr Snedden, has improved his popularity rating three points since last November. He is .now popular with 26% of voters", "bySex.Snedden.Total"),
    q("110765715", "Mr Anthony was popular with 32% of voters", "bySex.Anthony.Total"),
    q("110765715", "Popular 42 &bull; 48 36 26 23 29 32 32 33", "bySex.Whitlam.Men", "bySex.Whitlam.Women", "bySex.Snedden.Men", "bySex.Snedden.Women", "bySex.Anthony.Men", "bySex.Anthony.Women"),
    q("110765715", "Popular 76 13 10 10 44 31 15 44 72", "byVoteAgainstLeader"),
  ], { read: "Popularity, not overall handling of a leader's job and definitely no PPM from the Country Party. Three separate party cross-bases retained as in printed table, no aggregation." }),

  leader(sources.apop("97802157", "1943-05-09", 10, "April 1943"), "trove-apop-1943-government-states-97802157", "Are you satisfied or dissatisfied with how the present Labour Government is directing the war effort?", "government-performance", "State and party-vote subgroups with current and 10-month-earlier dissatisfaction comparisons kept separate", { "Curtin Labour Government": "Federal Government directing the war effort" }, ["satisfied", "dissatisfied", "undecided"], {
    dimensions: {
      byState: { "Curtin Labour Government": { NSW: [63, 30, null], "South Australia": [47, 35, null] } },
      byVotePrevious10Months: { "Curtin Labour Government": { "Labour voters": [null, 15, null], "UAP-CP voters": [null, 26, null] } },
      byVoteCurrentApril1943: { "Curtin Labour Government": { "Labour voters": [null, 22, null], "UAP-CP voters": [null, 44, null] } },
    },
  }, [
    q("97802157", "In N.S.W the 'satisfied' ma lorlty is now 63 to 30.", "byState.Curtin Labour Government.NSW"),
    q("97802157", "In S.A., how ever, it is down to 47 to 35", "byState.Curtin Labour Government.South Australia"),
    q("97802157", "In the past 10 months the nation-wide 'dissatisfied' vote has risen from 15 p.c. to 22 p.c. among Labour Party supporters, and from 26 p.c. to 44 p.c. among people who vote U.A.P. or Country Party.", "byVotePrevious10Months", "byVoteCurrentApril1943"),
  ], { read: "NSW and South Australia current government satisfaction/dissatisfaction only; undecided is null. Party-vote dissatisfaction 15→22 and 26→44 uses separate previous and current arrays, never current approval. The Country Party is not the Prime Minister here." }),

  leader(sources.ct("125627356", "1980-10-13", 8, "weekend 4–5 October 1980 (published series)"), "trove-morgan-1980-oct-leader-subgroups-125627356", "Approve of way Hayden and Fraser handle their respective jobs by party, occupation and State?", "job-rating", "ALP vs Liberal-NCP voters, occupational groups and Tasmanian respondents, not preferred PM", { Hayden: "Leader of the Opposition", Fraser: "Prime Minister" }, ["approve", "disapprove", "undecided"], {
    dimensions: {
      byVote: { Hayden: { "Liberal-NCP voters": [41, null, null] }, Fraser: { "ALP voters": [10, null, null] } },
      byOccupation: { Fraser: { "White collar workers": [48, null, null], "Blue collar workers": [26, null, null] } },
      byState: { Hayden: { Tasmania: [39, null, null] }, Fraser: { Tasmania: [53, null, null] } },
    },
  }, [
    q("125627356", "while 41 per cent of Liberal-NCP voters approved of Mr Hayden's performance, only 10 per cent of k ALP voters approved of Mr Fraser.", "byVote"),
    q("125627356", "Among white-collar workers, 48 per cent approved of Mr Fraser. The figure was only 26 per cent for blue-collar workers.", "byOccupation"),
    q("125627356", "Mr Hayden was more popular than Mr .Fraser in all States except Tasmania, where his approval rate was 39 per cent against Mr Fraser's 53 per cent.", "byState"),
    q("125627356", "The poll was conducted among 2,071 people in all Federal electorates throughout Australia, excluding the Northern Territory.", "sample"),
  ], { sample: 2071, read: "Approval only, not preferred PM. Tasmania respondents only, not government-wide performance. No missing disapproval cells are repaired." }),

  leader(sources.ct("125635324", "1981-05-20", 2, "weekend 2–3 May 1981"), "trove-saulwick-1981-party-leader-choice-125635324", "Preference for Liberal leader: Fraser or Peacock; preference for Labor leader: Hawke or Hayden", "party-leader-choice", "current Liberal-NCP and Labor voters, asking which person should lead their respective party, not PPM", { Fraser: "incumbent Prime Minister/Liberal leader", Peacock: "alternative Federal Liberal leader", Hawke: "alternative Federal Labor leader", Hayden: "incumbent Federal Opposition leader" }, ["share"], {
    dimensions: { byVote: { Fraser: { "Liberal-NCP voters": [59] }, Peacock: { "Liberal-NCP voters": [32] }, Hawke: { "Labor voters": [69] }, Hayden: { "Labor voters": [27] } } },
  }, [
    q("125635324", "though with the numbers almost reversed among Libcral-NCP voters, giving Mr Fraser 59 and Mr Peacock 32.", "byVote.Fraser", "byVote.Peacock"),
    q("125635324", "but those numbers were actually worse for the incumbent among Labor voters, who have Mr Haydcn 27 and Mr Hawke 69.", "byVote.Hawke", "byVote.Hayden"),
    q("125635324", "The figures are from the Saiilwick Poll published yesterday and on Monday, in The Age, Melbourne, and The Sydney Morning Herald, from a sample of 2,000 people on the' weekend of May 2 and 3.", "sample"),
  ], { sample: 2000, pollster: "Saulwick", read: "Explicit party leader-choice, not preferred PM nor handling of job. No residual/DK category and no merging with previous 739 Morgan survey." }),

  leader(sources.ct("122308145", "1990-09-01", 9, "August 1990 series"), "trove-morgan-1990-aug-hawke-hewson-sex-122308145", "Approval of Hawke and Hewson handling of jobs by sex?", "job-rating", "men and women in the same Morgan Gallup national series", { Hawke: "Prime Minister", Hewson: "Leader of the Opposition" }, ["approve", "disapprove", "undecided"], {
    dimensions: { bySex: { Hawke: { Men: [47, null, null], Women: [43, null, null] }, Hewson: { Men: [58, null, null], Women: [50, null, null] } } },
  }, [q("122308145", "According to the poll, published in the Bulletin, 47 per cent of men com pared with 43 per cent of women approved of the way Mr Hawke was handling his job as Prime Minister. Dr Hewson had the approval of 58 per cent of men, compared with 50 per cent of women.", "bySex")], { read: "Distinct federal Hawke/Hewson leader job approval. No sex approvals for the State premiers in the rest of the article are merged into this table; they have different offices and cohorts." }),

  leader(sources.ct("118164838", "1992-01-18", 9, "3–9 January 1992, AGB field cohort (apart from separately mentioned Gallup poll)"), "trove-agb-1992-state-approval-118164838", "Keating/Hewson personal approval by State, AGB separate from approval-out-of-office measure and Morgan poll", "job-rating", "State subgroups of the AGB 2,108 interviewed by telephone, not 1,372 Morgan Gallup respondents", { Keating: "Prime Minister", Hewson: "Leader of the Opposition" }, ["approve", "disapprove", "undecided"], {
    dimensions: { byState: { Keating: { NSW: [21, 35, null], Victoria: [16, 37, null], Queensland: [12, 53, null], "South Australia": [8, 50, null], "Western Australia": [20, 40, null] }, Hewson: { NSW: [49, 31, null], Victoria: [56, 24, null], Queensland: [52, 28, null], "South Australia": [52, 24, null], "Western Australia": [58, 19, null] } } },
  }, [
    q("118164838", "Mr Keating's personal approval rating state-by-state was 8 per cent in SA (50 per cent disapprove), 12 per cent in Queensland (53), 16 per cent in Victoria (37), 20 per cent in WA (40) and 21 per cent in his home state of NSW (35).", "byState.Keating"),
    q("118164838", "His rating was 58 per cent in WA (19), 56 per cent in Victoria (24), 52 per cent in SA (24), 52 per cent in Queensland (28) and 49 per cent in NSW (31).", "byState.Hewson"),
    q("118164838", "The AGB poll interviewed 2108 voters by telephone between January 3 and 9", "sample"),
  ], { sample: 2108, read: "Keating and Hewson personal approval by State, not state ALP federal support or preferred PM. Only AGB's2,108 sample cohort is represented in this approval table. No approval undue distribution or mixing with 1,372-sample Morgan results." }),

  leader(sources.ct("126932862", "1992-07-04", 2, "June 1992 AGB poll cohort"), "trove-agb-1992-ppm-women-126932862", "Who would make a better Prime Minister, Keating or Hewson? among women", "preferred-prime-minister", "women in AGB 2,075 survey, not the separate Morgan3,478 survey", { Keating: "Prime Minister", Hewson: "Opposition Leader" }, ["share"], {
    dimensions: { bySex: { Hewson: { Women: [35] }, Keating: { Women: [32] } } },
  }, [q("126932862", "preferred Dr Hewson (35 per cent) to Mr Keating (32 per cent).", "bySex"), q("126932862", "The AGB poll of 2075 electors gave the Coalition an incrca.se of one point to 42 per ccnt", "sample")], { sample: 2075, pollster: "AGB Australia", read: "PPM, no national approval aggregate or Morgan series baseline. Women's residual uncommitted is unprinted." }),

  leader(sources.ct("126947104", "1992-10-05", 3, "last two weekends September 1992"), "trove-morgan-1992-sep-sex-approval-126947104", "Approve/disapprove Keating as PM and Hewson as Opposition Leader among each sex, including national disapproval", "job-rating", "sex subgroups in the same Morgan/Time cohort of >3,300; no separate AGB cohort", { Keating: "Prime Minister", Hewson: "Leader of the Opposition" }, ["approve", "disapprove", "undecided"], {
    rows: { bySex: { Keating: { Women: [31, 57, null], Men: [39, 52, null] }, Hewson: { Women: [36, null, null], Men: [40, null, null] } } },
  }, [
    q("126947104", "Mr Keating's approval rating among women was 31 per cent, compared with 39 per cent among men, and 57 per cent of women disapproved, compared with 52 per cent of men.", "bySex.Keating"),
    q("126947104", "Dr Hewson also fell behind with approval from women at 36 per cent, compared with 40 per cent approval from men.", "bySex.Hewson"),
  ], { read: "Approvals and disapprovals for each sex, not national popularity split. Other responses not estimated; user calls two later extra ids but no extra demographics sourced." }),

  leader(sources.ct("126974562", "1993-02-08", 1, "23–24 and 30–31 January 1993"), "trove-morgan-1993-jan-ppm-sex-126974562", "Who would make the better Prime Minister by sex?", "preferred-prime-minister", "sex groups in Morgan/Time sample of 2,513, distinct field dates", { Keating: "Prime Minister", Hewson: "Leader of the Opposition" }, ["share"], {
    dimensions: { bySex: { Keating: { Women: [43], Men: [52] }, Hewson: { Women: [42], Men: [39] } } },
  }, [
    q("126974562", "Mr Keating's popularity among female voters fell from 45 per cent in early January to 43 per cent, but increased among male voters, up from 49 per cent to 52 per cent", "bySex.Keating"),
    q("126974562", "Dr Hewson lost support among male voters, down from 41 per cent to 39 per cent and more female voters considered him the better leader, up from 39 per cent to 42 per cent", "bySex.Hewson"),
    q("126974562", "The poll of 2513 voters was taken on the weekends of January 23-24 and 30-31.", "sample"),
  ], { sample: 2513, read: "PPM by sex, not generic popularity or approval. Earlier-January state values remain change-line references only, not current wave demographics." }),
];
