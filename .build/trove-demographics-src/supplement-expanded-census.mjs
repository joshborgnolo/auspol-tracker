import { q } from "./voting.mjs";

// Supplemental, independently re-read cells from the completed era ledgers.
// This module deliberately does not replace or mutate the established lists.
const source = (troveId, pollster, paper, published, page, fieldwork) => ({
  troveId,
  pdf: `../.build/poll-articles/Trove articles/trove-demographics-${troveId}.pdf`,
  html: `../.build/poll-articles/Trove articles/trove-demographics-${troveId}.html`,
  pollster,
  paper,
  published,
  page,
  fieldwork,
  sample: null,
  method: "as stated in the saved official OCR; otherwise not restated",
});
const semantic = (troveId, quote, base, question) => ({
  troveId,
  quote,
  semanticAnchors: {
    base: { record: base[0], quote: base[1] },
    question: { record: question[0], quote: question[1] },
  },
});
const nullOverall = (parties) => Object.fromEntries(parties.map((party) => [party, null]));
const voting = (src, id, details) => ({
  ...src,
  id,
  chamber: "House of Representatives",
  scope: "federal",
  measure: "voting-intention",
  method: src.method,
  ...details,
  overall: details.overall || nullOverall(details.parties),
  sample: details.sample ?? null,
});
const leading = (src, id, details) => ({
  ...src,
  id,
  method: src.method,
  sample: details.sample ?? null,
  ...details,
});
const raw = (src, id, details) => ({
  ...src,
  id,
  method: src.method,
  sample: details.sample ?? null,
  labels: ["raw inert evidence", "not a national aggregate input", "no derived cells"],
  ...details,
});
const popularityColumns = ["popular", "indifferent", "unpopular", "dont_know"];

export const supplementVotingTables = [
  voting(
    source("110776633", "ASRB", "The Canberra Times", "1974-05-04", 1, "27–28 Apr 1974 (exact weekend in companion source 110776937)"),
    "trove-asrb-1974-apr-25-seat-vi-110776633",
    {
      scope: "25 marginal electorates in five States; Tasmania and the other electorates are outside this sample",
      measure: "voting-intention-scoped-marginal-electorates",
      question: "Intended DLP vote, intended Australia Party vote and major-party support in 25 marginal electorates for the 18 May 1974 Federal election",
      base: "respondents in 25 marginal electorates, overall and within printed sex and age subgroups",
      dims: { sex: ["Men", "Women"], age: ["18–20", "21–24", "25–34", "35–44"] },
      parties: ["alp", "coalition", "dlp", "australia_party"],
      overall: { alp: 44.7, coalition: 46.7, dlp: null, australia_party: 3.8 },
      groups: {
        Men: [47.4, 45, null, null],
        Women: [42.2, 48.2, null, null],
        "18–20": [51.8, null, null, null],
        "21–24": [57.1, null, null, null],
        "25–34": [null, 51.6, null, null],
        "35–44": [null, 49.5, null, null],
      },
      decimals: true,
      sample: 2000,
      corroboratingTroveIds: ["110776937"],
      unresolvedCells: [{ path: "overall.dlp", printedToken: "4,1%", value: null, reason: "The comma-decimal token is retained but is not accepted as numeric 4.1 by the repository's bounded-number replay" }],
      read: "A 25-seat ASRB sample, not a national aggregate wave. The saved OCR prints Coalition 46.7, Government 44.7, Australia Party 3.8 and DLP '4,1%'. Only the first three have numeric deposits. No Other or undecided remainder is derived, and the era ledger's different minor-party figures are not used. Sex/age subgroups retain only their printed major-party cells.",
      sourceQuotes: [
        q("110776633", "Support for the Opposition parties is thus 46.7%, and for the Government 44.7%.", "overall.alp", "overall.coalition"),
        q("110776633", "The intended DLP vote (4,1%) was .8 % below the actual DLP vote in these same 25 electorates in 1972, it was still higher than the intended Australia Party vote (3.8%).", "overall.australia_party"),
        q("110776633", "The survey covered 2,000 people in the 25 marginal electorates on which the outcome of the May 18 election largely rests.", "sample"),
        q("110776633", "Women were much more inclined to support the Opposition (48.2%) than the Government 42.2%.", "groups.Women"),
        q("110776633", "Men, on the other hand, favoured the Government (47.4%) rather than the Opposition (45%).", "groups.Men"),
        q("110776633", "Support for the Government was strongest among those aged 18 to 20 (51.8%) and those aged 21 to 24 (57.1%).", "groups.18–20", "groups.21–24"),
        q("110776633", "By comparison, the Opposition drew its main support from those in the 25 to 34 age bracket (51.6%) and those aged 35 to 44 (49.5%).", "groups.25–34", "groups.35–44"),
        semantic("110776633", "The survey covered 2,000 people in the 25 marginal electorates on which the outcome of the May 18 election largely rests.", ["25 marginal electorates", "25 marginal electorates"], ["18 May 1974 Federal election", "May 18 election"]),
        semantic("110776937", "The poll was conducted during the weekend of April 27-28 — at the end of a week in which the Opposition issued most of its policy statements, but before the party leaders gave their policy speeches.", ["25 marginal electorates", "The poll"], ["18 May 1974 Federal election", "April 27-28"]),
      ],
    },
  ),
  voting(
    source("49677307", "APOP Gallup", "The Courier-Mail", "1949-09-30", 2, "end of July 1949"),
    "trove-apop-1949-july-allocated-state-estimates-49677307",
    {
      measure: "pollster-allocated-voting-intention-by-state",
      question: "Judging by how you feel now, which party or candidate are you likely to vote for at the Federal election this year?",
      base: "1,800 respondents nationally, with the pollster's end-of-July allocated estimates by State; subgroup cells are preference shares, not a raw all-voter State table",
      dims: { state: ["South Australia", "Western Australia", "NSW", "Tasmania", "Victoria", "Queensland"] },
      parties: ["alp", "coalition", "other"],
      overall: { alp: 48, coalition: 50, other: 2 },
      groups: {
        "South Australia": [56, null, null],
        "Western Australia": [53, null, null],
        NSW: [49, 49, 2],
        Tasmania: [48, null, null],
        Victoria: [47, null, null],
        Queensland: [40, 58, 2],
      },
      sample: 1800,
      read: "Only the pollster's separate recall-allocated July presentation supplies this table. The raw national 40/46/2/12 wave is already represented and is not duplicated. State rows print Labour throughout, but Liberal-CP and Others only for NSW and Queensland; all their other cells stay null.",
      sourceQuotes: [
        q("49677307", "The answers of the 1800 interviewed throughout Australia were 40 per cent, for Labour, 46 per cent, for the Liberal and Country parties, two per cent, for other candidates, and 12 per cent, were undecided.", "sample"),
        q("49677307", "On this reckoning the result was 50 per cent, for the Liberal and Country parties, 48 per cent, for Labour, and two per cent, for others.", "overall"),
        q("49677307", "The States seemed to rank as follows in their support for Labour:— p.c. S.A ? 56 (58 in 1946) W.A. ... 53 (55.6) N.S.W. .. 49- (56.5) Tas ? 48 (50.8) Vic ? 47 (50.6) Qld. .. .. 40 (45)", "groups.South Australia.0", "groups.Western Australia.0", "groups.NSW.0", "groups.Tasmania.0", "groups.Victoria.0", "groups.Queensland.0"),
        q("49677307", "Lab & Others. Com. Lib.-CP. p.c. p.c. p.c. Fed. election, 1943 . . 58.7 25.9 15.4 Fed. election, 1946 . 56.5 40.9 2.6 Gallup Poll est., July,, 1949 .49 49 2", "groups.NSW.1", "groups.NSW.2"),
        q("49677307", "Election, 1943 51.3 38.9 9 8 Election, 1946 45.0 47.5 7.5 Gallup Poll, est., July, 1949 , .. .; 40 58 2", "groups.Queensland.1", "groups.Queensland.2"),
        semantic("49677307", "The question asked was: — 'Judging by hoio you feel now, which party or candidate are you likely to vole for at the Federal election this year?' The answers of the 1800 interviewed throughout Australia were 40 per cent, for Labour, 46 per cent, for the Liberal and Country parties, two per cent, for other candidates, and 12 per cent, were undecided.", ["1,800 respondents nationally", "1800 interviewed"], ["which party or candidate are you likely to vote for at the Federal election this year?", "Federal election this year"]),
      ],
    },
  ),
];

export const supplementLeaderTables = [
  leading(
    source("110776937", "ASRB", "The Canberra Times", "1974-05-06", 3, "27–28 Apr 1974"),
    "trove-asrb-1974-apr-leader-popularity-110776937",
    {
      scope: "25 marginal electorates in five States",
      measure: "leader-popularity",
      question: "If you personally had to give each leader a mark out of 10 for his popularity with you, what mark would you give? 7–10 popular, 5–6 indifferent, 1–4 unpopular",
      base: "voters in 25 marginal electorates in five States, tabulated by sex and intended party vote; each printed subgroup is a preference base",
      leaders: ["Whitlam", "Snedden", "Anthony"],
      leaderRoles: { Whitlam: "Prime Minister", Snedden: "Leader of the Opposition", Anthony: "Country Party leader" },
      cols: popularityColumns,
      sample: 2000,
      groupN: { Men: 978, Women: 1022, "ALP voters": 859, "Liberal voters": 821, "Country Party voters": 75 },
      bySex: {
        Whitlam: { Total: [46, 22, 31, 1], Men: [51, 22, 27, 1], Women: [41, 22, 35, 2] },
        Snedden: { Total: [27, 30, 42, 1], Men: [24, 31, 44, 1], Women: [30, 29, 39, 2] },
        Anthony: { Total: [35, 27, 34, 4], Men: [34, 26, 37, 3], Women: [35, 29, 31, 6] },
      },
      byVote: {
        Whitlam: { "ALP voters": [81, null, 5, null], "Liberal voters": [15, null, 55, null], "Country Party voters": [16, null, 57, null] },
        Snedden: { "ALP voters": [6, null, 69, null], "Liberal voters": [50, null, 15, null], "Country Party voters": [38, null, 24, null] },
        Anthony: { "ALP voters": [14, null, 55, null], "Liberal voters": [53, null, 15, null], "Country Party voters": [77, null, 5, null] },
      },
      read: "Leader popularity on the printed 7–10/5–6/1–4 scale, never preferred PM. Sex and intended-vote bases are distinct. The by-vote popular and unpopular rows are clear; indifferent and don't-know cells remain null because the saved table does not expose a reliable full mapping for those rows. No residual is solved from 100.",
      sourceQuotes: [
        q("110776937", "Whiilam Snedden Anthony Total Male Fern Total Male Fem Total Male Fem (2000) 978 1022 (2000) 978 1022 (2000) 978 1022 % % % to % % % % % Popular 46 51 41 27 24 30 35 34 35 Indifferent 22 22 22 30 31 29 27 26 29 Unpopular -31 27 35 42 44 39 34 37 31 Don't know 1 1 2 1 1 2 4 3 6", "bySex", "sample", "groupN.Men", "groupN.Women"),
        q("110776937", "Popular 81 15 16 6 50 38 14 53 77", "byVote.Whitlam.ALP voters.0", "byVote.Whitlam.Liberal voters.0", "byVote.Whitlam.Country Party voters.0", "byVote.Snedden.ALP voters.0", "byVote.Snedden.Liberal voters.0", "byVote.Snedden.Country Party voters.0", "byVote.Anthony.ALP voters.0", "byVote.Anthony.Liberal voters.0", "byVote.Anthony.Country Party voters.0"),
        q("110776937", "Unpopular 5 55 57 69 15 24 55 \" 15 5_", "byVote.Whitlam.ALP voters.2", "byVote.Whitlam.Liberal voters.2", "byVote.Whitlam.Country Party voters.2", "byVote.Snedden.ALP voters.2", "byVote.Snedden.Liberal voters.2", "byVote.Snedden.Country Party voters.2", "byVote.Anthony.ALP voters.2", "byVote.Anthony.Liberal voters.2", "byVote.Anthony.Country Party voters.2"),
        q("110776937", "% % % (859) (821) (75) (859) (821) (75) (859) (821) (75)", "groupN.ALP voters", "groupN.Liberal voters", "groupN.Country Party voters"),
        semantic("110776937", "The poll interviewed 2,000 people in 25 marginal electorates in five States —those on which the outcome of the May 18 election largely rests. Nineteen of the electorates were metropolitan and six non-metropolitan, 10 were in NSW, eight in Victoria, fou in Queensland, two in \\VA and one in SA. The poll was conducted during the weekend of April 27-28 — at the end of a week in which the Opposition issued most of its policy statements, but before the party leaders gave their policy speeches. People were asked about each leader, \"If you personally had to give a mark out of 10 for his popularity with you, what mark would you give?\"", ["25 marginal electorates", "25 marginal electorates"], ["popularity with you", "popularity with you"]),
      ],
    },
  ),
  leading(
    source("110619003", "ASRB", "The Canberra Times", "1972-11-06", 1, "28–29 Oct 1972"),
    "trove-asrb-1972-oct-leader-popularity-110619003",
    {
      scope: "25 marginal electorates in six States",
      measure: "leader-popularity",
      question: "If you personally had to give each leader a mark out of 10 for his popularity with you, what mark would you give? 7–10 popular, 5–6 indifferent, 1–4 unpopular",
      base: "2,500 voters in 25 marginal electorates, within printed sex, city, intended-vote, age and occupational subgroups; each subgroup is a preference base",
      leaders: ["McMahon", "Whitlam"],
      leaderRoles: { McMahon: "Prime Minister", Whitlam: "Leader of the Opposition" },
      cols: popularityColumns,
      sample: 2500,
      overall: { McMahon: [26, 33, 40, 1], Whitlam: [37, 33, 29, 1] },
      bySex: {
        McMahon: { Men: [24, null, null, null], Women: [29, null, null, null] },
        Whitlam: { Men: [40, null, null, null], Women: [34, null, null, null] },
      },
      byCity: {
        McMahon: { Melbourne: [26, null, null, null], Sydney: [27, null, null, null] },
        Whitlam: { Melbourne: [41, null, null, null], Sydney: [35, null, null, null] },
      },
      byVote: {
        McMahon: { "Liberal voters": [50, null, 15, null], "DLP voters": [21, null, null, null] },
        Whitlam: { "ALP voters": [61, null, 11, null], "DLP voters": [9, null, null, null] },
      },
      byAge: {
        McMahon: { "46–60": [28, null, null, null], "61+": [30, null, null, null], "21–25": [21, null, null, null] },
        Whitlam: { "21–25": [39, null, null, null], "61+": [39, null, null, null], "26–35": [36, null, null, null] },
      },
      byOccupation: {
        McMahon: { "University educated": [25, null, 47, null], "White collar": [28, null, 37, null], "Blue collar": [24, null, 45, null] },
        Whitlam: { "University educated": [31, null, 29, null], "White collar": [32, null, 35, null], "Blue collar": [43, null, 23, null] },
      },
      read: "Explicitly leader popularity, not a job-approval triplet or preferred PM. Only the printed popular and unpopular cells are filed for demographic groups; indifferent and don't-know are null unless directly printed in the overall row. The final sex table prints Whitlam Total 37/33/29/1, used for his overall row; the earlier trend table's current-October OCR instead says unpopular 19. That conflict remains documented and the 19 is not substituted. The 21–25 McMahon paragraph switches to approval/disapproval wording, so its 46 disapproval is not silently mapped to unpopular.",
      sourceQuotes: [
        q("110619003", "McMAHON Aug Nov Mar Jne Oct .71 '71 '72 '72 -72 Pop . .. 31 23 18 16 26 Tndlff .. 28 32 34 32 33 Unpnp . 39 43 46 51 40 Don't know . 2 2 2 1 1", "overall.McMahon"),
        q("110619003", "Total (2,500) % . 37 33 29 1", "overall.Whitlam"),
        q("110619003", "The latest poll, conduc-ted on October 28 and 29, shows that Mr McMahon is now popular with 26% of people in Melbourne and 27 % in Sydney.", "byCity.McMahon"),
        q("110619003", "Mr Whitlam, by com-parison, was popular with 41% of people in Mel-bourne, an improvement of 5% since June. His popularity rating in Syd-ney 35%, remained un-changed.", "byCity.Whitlam"),
        q("110619003", "The poll interviewed 2,500 people in 25 mar-ginal electorates in six States.", "sample"),
        q("110619003", "As previously, Mr Mc- Mahon was more popular with women (29.%) than men (24%). For Mr Whitlam, the re verse was true. Forty per cent of men ranked him a popular choice, but only 34% of women.", "bySex"),
        q("110619003", "He was popular with 50% of them and unpopular with 15%.", "byVote.McMahon.Liberal voters"),
        q("110619003", "Sixty-one per cent of intending Labor voters ranked him a popular party leader, while he was unpopular with only 11%.", "byVote.Whitlam.ALP voters"),
        q("110619003", "Among DLP supporters, Mr McMahon was consid-ered more popular (21%) than Mr Whitlam (9%).", "byVote.McMahon.DLP voters.0", "byVote.Whitlam.DLP voters.0"),
        q("110619003", "Twenty-eight per cent of those in the 46-60 age group and 30% of those aged 61 and over, ranked him popular. He was least popular with those in the 21-25 age group, 21% of them registering approval and 46% disapproval.", "byAge.McMahon"),
        q("110619003", "Mr Whitlam, by com-parison, was as popular with those in the over-60 group as with those in the 21-25 age group (both 39%). He was least popu-lar with those in the 26;-35 group (36%).", "byAge.Whitlam"),
        q("110619003", "Thirty-one per cent of this group ranked the Labor leader popular and 29% unpopular, compared with a 25% popularity rating and a 47% un-popularity rating for the Prime Minister.", "byOccupation.McMahon.University educated", "byOccupation.Whitlam.University educated"),
        q("110619003", "Among white-collar workers, Mr McMahon was popular with 28% and unpopular with 37% (including 15% who ranked him extremely un-popular). Among blue-collar workers, he was popular with 24% and unpopular with 45% (including 27% who ranked him extremely unpopular). The Labor leader was popular with 43% of blue-collar workers (in-cluding 19% who ranked him extremely popular) and unpopular with 23% of them (including 10% who ranked him extremely unpopular).", "byOccupation.McMahon.Blue collar", "byOccupation.Whitlam.Blue collar"),
        q("110619003", "Among white-collar workers, Mr Whitlam was popular with 32% and un-popular with 35% (in-cluding 15% who ranked him extremely unpopular).", "byOccupation.Whitlam.White collar"),
        q("110619003", "Among white-collar workers, Mr McMahon was popular with 28% and unpopular with 37% (including 15% who ranked him extremely un-popular).", "byOccupation.McMahon.White collar"),
        semantic("110619003", "The poll interviewed 2,500 people in 25 mar-ginal electorates in six States. Twenty of the elec-torates were metropolitan and five non-metropolitan. What people were asked People were asked about each leader, \"If you per-sonally had to give him a mark out of 10 for his popularity with you, what mark would you give?\"", ["25 marginal electorates", "25 mar-ginal electorates"], ["popularity with you", "popularity with you"]),
      ],
    },
  ),
  leading(
    source("124428169", "APOP Gallup", "Longreach Leader", "1954-10-29", 18, "28–31 Aug 1954"),
    "trove-apop-1954-evatt-petrov-action-subgroups-124428169",
    {
      measure: "action-approval",
      question: "Do you think Dr. Evatt should, or should not, have appeared, as a barrister, at the Petrov inquiry?",
      base: "all respondents and the printed male, Labour-voter and Liberal-Country-voter subgroups; not a general leader-rating base",
      leaders: ["Evatt"],
      leaderRoles: { Evatt: "Federal Opposition Leader appearing as a barrister at the Petrov inquiry; action-specific rating" },
      cols: ["approve", "disapprove", "no_opinion"],
      overall: { approve: 31, disapprove: 40, no_opinion: 29 },
      bySex: { Evatt: { Men: [36, 45, 19] } },
      byVote: { Evatt: { "Labour voters": [47, 23, 30], "Liberal-Country voters": [null, 59, null] } },
      read: "Action-specific approval of Evatt's appearance as a barrister, not general job approval, preferred PM, national direction or an economic-confidence measure. Liberal-Country approving/no-opinion cells are not printed and remain null. The separate £5,000 payment question is outside this record.",
      sourceQuotes: [
        q("124428169", "On the first question:Forty per cent. said Dr. Evatt should not have appeared as a banister at the Petrov Inquiry. Thirty-one per cent. approved his appearance, and 29 per cent. expressed no opinion.", "overall"),
        q("124428169", "Among men, 45 per cent. g said Dr. Evatt should not have appeared, 36 per cent. approved his appearance, and 19 per cent. had no opinion.", "bySex"),
        q("124428169", "Of Liberal-C.P. voters, 59 per cent. said Dr. Evatt should noA have appeared.", "byVote.Evatt.Liberal-Country voters.1"),
        q("124428169", "Labour voter however, were inclined to agree with his action, and answered: Approve, 47 per cent.. disapprove, 23 per cent.; and no opinion, 30 per cent.", "byVote.Evatt.Labour voters"),
        semantic("124428169", "People were asked two questions: \"Do you think Dr. Evatt should, or should not, have appeared, as a barrister, at the Petrov inquiry?\"", ["all respondents", "People"], ["appeared, as a barrister, at the Petrov inquiry?", "appeared, as a barrister, at the Petrov inquiry?"]),
      ],
    },
  ),
];

export const supplementRawTables = [
  raw(
    source("230720167", "APOP Gallup", "The Sun (Sydney)", "1953-03-18", 9, "current 1953 analysis published 18 Mar 1953; 1946 and 1951 comparison columns retained separately"),
    "trove-apop-1953-labor-vote-by-age-periods-230720167",
    {
      measure: "multi-period-labor-vote-by-age",
      question: "Labour voters by age group for 1946, 1951 and 1953 voting-intention/past-voting analysis",
      base: "respondents in each printed age group; past voting and current Senate-election voting-intention analysis are not a complete current party vector",
      columns: ["21–29", "30–39", "40–49", "50–59", "60+", "Total"],
      rows: [
        { label: "1946 Labour voters by age", cells: [61, 56, 54, 49, 45, 53] },
        { label: "1951 Labour voters by age", cells: [55, 53, 51, 44, 42, 49] },
        { label: "1953 Labour voters by age", cells: [63, 61, 61, 58, 53, 60] },
      ],
      read: "A raw, three-period Labour-only age matrix. It is not forced into group-history-waves: there is no full party vector, no source-total primary row in the required schema and no undecided/no-response remainder. The 1953 question concerns voting at the Senate election on 9 May and is not a fresh House wave.",
      sourceQuotes: [
        q("230720167", "LABOR VOTERS Age 1946 1951 1953 Group pc pc pc 21-29 61 55 63 30-39 56 53 61 40-49 54 51 61 50-59 49 - 44 58 60 & up 45 42 53 Total 53 49 60", "rows"),
        semantic("230720167", "This is disclosed by the following analysis of the Gallup Poll's figures on voting intention and past voting.", ["each printed age group", "the Gallup Poll's figures"], ["voting-intention/past-voting analysis", "voting intention and past voting"]),
      ],
    },
  ),
  raw(
    source("245533790", "APOP Gallup", "The Herald (Melbourne)", "1946-09-07", 7, "campaign before the 28 Sep 1946 Federal election; exact interviewing days not printed"),
    "trove-apop-1946-party-in-power-by-vote-cohort-245533790",
    {
      measure: "importance-of-party-in-power-by-vote-cohort",
      question: "Do you think it makes a great deal of difference, or only a little difference, which political party is in power in Australia?",
      base: "respondents overall, by sex, and within printed current voting-intention preference cohorts; not a national-direction or party-primary vector",
      columns: ["great_difference", "little_or_none", "no_opinion"],
      rows: [
        { label: "Overall respondents", cells: [46, 45, 9] },
        { label: "Men", cells: [50, null, null] },
        { label: "Women", cells: [43, null, null] },
        { label: "Voting Labor", cells: [49, 43, 8] },
        { label: "Voting Liberal-Country", cells: [53, 41, 6] },
        { label: "Voting Independent", cells: [38, 57, 5] },
        { label: "Undecided how to vote", cells: [25, 61, 14] },
      ],
      read: "The table asks whether the party in power matters, then cross-tabulates by current voting intention. This not a national-direction, economic-confidence or first-preference row. Men's and women's little/no-opinion cells are not derived; the national 46/45/9 and full vote-cohort rows stay on their own printed bases.",
      sourceQuotes: [
        q("245533790", "On the first Inquiry, \"Do you think it makes a great deal of difference, or only a little difference, which political party Is In power in Australia,\" people were evenly divided:— 46 per cent, answered \"a great difference.\" 45 per cent, \"little or none,\" and 9 per cent, had no opinion.", "rows.0.cells"),
        q("245533790", "The \"great difference\" vote comprises 50 per cent, of the men Interviewed and 43 per cent, of the women.", "rows.1.cells.0", "rows.2.cells.0"),
        q("245533790", "Great Little No Dlf- or opin-fcrence none Ion Voting Labor . . 49 43 8 Voting Liberal-Country .... 53 41 6 Voting Independent ...... 38 57 5 Undecided on ... how to vote . 25 61 14", "rows.3.cells", "rows.4.cells", "rows.5.cells", "rows.6.cells"),
        semantic("245533790", "Answers to a second Inquiry, concerning which party they intended to vote for at the Federal election on September 28, shows that only small majorities of party supporters consider it will make a great deal of difference which party wins the election:", ["current voting-intention preference cohorts", "which party they intended to vote for"], ["which political party is in power in Australia?", "which party wins"]),
      ],
    },
  ),
  raw(
    source("112844716", "Gallop poll (independent local investigators; no Morgan Gallup identification)", "Gilgandra Weekly", "1949-12-08", 1, "during the four weeks before 8 Dec 1949; exact interviewing days not printed"),
    "trove-local-1949-lawson-candidate-first-preferences-112844716",
    {
      scope: "Lawson electorate only",
      measure: "electorate-candidate-first-preferences",
      question: "Party strengths in the Lawson electorate: first preferences for Labor, Liberal, Country Party and Independent",
      base: "Lawson electorate respondents only; candidate first preferences, not a national party-primary sample",
      columns: ["Labor", "Liberal", "Country Party", "Independent"],
      rows: [{ label: "Lawson candidate first preferences", cells: [48, 27, 24, 1] }],
      read: "Seat-scoped and candidate-specific, retained rather than discarded as an unreadable national poll. The source says approximately 2,000 people, so exact sample is null. It also identifies independent local investigators and labels the poll Gallop, not Morgan Gallup or APOP. Vote-count translations and projected preference outcomes are not imported.",
      sourceQuotes: [
        q("112844716", "The result for first preference is as follows :— Labor 48 per cent. Liberal 27 per cent. Country Party 24 per cent. Independent 1 per cent.", "rows"),
        semantic("112844716", "Independent investigators who reside outside the Lawson Elect-oral boundary conceived and con-ducted the poll, with the object of finding out the party strengths in the Lawson electorate. Al-together approximately 2,000 peo-ple from all walks of life were interviewed.", ["Lawson electorate respondents only", "Lawson electorate"], ["Party strengths in the Lawson electorate", "party strengths in the Lawson electorate"]),
      ],
    },
  ),
];

export const supplementSwitchTables = [];

export function supplementEvidence() {
  return {
    tables: supplementVotingTables,
    leaderTables: supplementLeaderTables,
    switchTables: supplementSwitchTables,
    rawTables: supplementRawTables,
  };
}
