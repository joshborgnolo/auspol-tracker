import { q } from "./voting.mjs";
const context = (troveId, quote, base, question) => {
  const atom = (anchor) => Array.isArray(anchor) ? { record: anchor[0], quote: anchor[1] } : { record: anchor, quote: anchor };
  return {
    troveId,
    quote,
    semanticAnchors: { base: atom(base), question: atom(question) },
  };
};

const source = (id, published, paper, page, fieldwork) => ({
  troveId: id,
  pdf: `../.build/poll-articles/Trove articles/trove-demographics-${id}.pdf`,
  html: `../.build/poll-articles/Trove articles/trove-demographics-${id}.html`,
  pollster: "APOP Gallup",
  paper,
  published,
  page,
  fieldwork,
  sample: null,
  method: "not stated in the saved official OCR",
});
const leader = (record) => ({
  base: "respondents in the printed demographic subgroup",
  leaders: [record.subject],
  leaderRoles: { [record.subject]: record.role },
  cols: record.responseCategories,
  sample: null,
  method: "not stated in the saved official OCR",
  ...record,
});

export const extensionVotingTables = [
  {
    ...source("45701295", "1951-04-13", "The Advertiser", 3, "current House voting-intention analysis accompanying the April 1951 election forecast"),
    id: "trove-apop-1951-house-occupation-45701295",
    chamber: "House of Representatives",
    measure: "voting-intention-by-occupation",
    base: "respondents in each named occupational category; exclusive Liberal-CP/Labour/undecided cells as printed, excluding Independents",
    question: "Federal House voting intention by occupation of the breadwinner of each household",
    dims: { occupation: ["Professional, executive and big business", "Farm owners", "Clerks and shop assistants", "Small business owners", "Farm hands", "Skilled workers", "Semi-skilled", "Unskilled"] },
    parties: ["alp", "coalition", "undecided"],
    partyLabels: { alp: "Labour", coalition: "Liberal-CP", undecided: "Undecided" },
    overall: { alp: null, coalition: null, undecided: null },
    corroboratingTroveIds: ["230069271"],
    groups: {
      "Professional, executive and big business": [14, 79, 7],
      "Farm owners": [17, 75, 8],
      "Clerks and shop assistants": [32, 61, 7],
      "Small business owners": [43, 49, 8],
      "Farm hands": [51, 46, 3],
      "Skilled workers": [59, 34, 7],
      "Semi-skilled": [64, 29, 7],
      "Unskilled": [75, 18, 7],
    },
    read: "The four rows clear in The Advertiser are supplemented only by four complete occupational rows reprinted clearly in The Sun on 13 April. All cells retain the printed Labour/Liberal-CP/Undecided column-to-party mapping, and no Independent cell is derived. The separately allocated national 52/47/1 forecast is not refiled into this subgroup table.",
    resolvedByCorroboration: "The primary Advertiser OCR damages Farm owners, Farm hands, Skilled workers and Semi-skilled; clear companion source 230069271 prints those four rows in full.",
    sourceQuotes: [
      q("45701295", "Professional executive and big business .... 14 79 7", "groups.Professional, executive and big business"),
      q("45701295", "Clerks, shop as_ sistants .... 32 61 7", "groups.Clerks and shop assistants"),
      q("45701295", "Small business owners ? 43 49 8", "groups.Small business owners"),
      q("45701295", "Unskilled .... 75 18 7", "groups.Unskilled"),
      q("230069271", "Farm owners 17 75 8", "groups.Farm owners"),
      q("230069271", "Farm -h'ahds ... 51 46 3 Skilled workers 59 34 7 Semi-skilled 64 29 7", "groups.Farm hands", "groups.Skilled workers", "groups.Semi-skilled"),
      context("45701295", "The analysis is made accordng to the occupation of the breadwinner of each household.", ["occupational category", "occupation of the breadwinner"], "occupation of the breadwinner of each household"),
    ],
  },
];

export const extensionLeaderTables = [
  leader({
    ...source("47164125", "1941-10-08", "The West Australian", 4, "end of September 1941"),
    id: "trove-apop-1941-war-effort-47164125",
    subject: "UAP-CP Government",
    role: "Federal Government war effort; institutional subject, not an individual leader job rating",
    measure: "government-performance",
    base: "a cross-section of electors across Australia, with printed income, location and party-vote subgroups",
    question: "Are you satisfied with the way the present United Australia Party-Country Party Government is conducting our war effort?",
    responseCategories: ["satisfied", "dissatisfied", "undecided", "unable_to_give_opinion"],
    overall: { satisfied: 32, dissatisfied: 43, undecided: 21, unable_to_give_opinion: 4 },
    byIncome: {
      "UAP-CP Government": {
        "Lowest incomes": [26, 38, 28, 5],
        "Better-off incomes": [32, 43, 21, 4],
        Artisan: [35, 44, 18, 3],
      },
    },
    byArea: {
      "UAP-CP Government": {
        "Other Capitals": [33, 42, null, null],
        Centres: [30, 45, null, null],
        Rural: [37, 38, null, 3],
      },
    },
    byVote: {
      "UAP-CP Government": {
        "Labour voters": [null, 48, null, 2],
        "Other voters": [null, 37, null, 2],
      },
    },
    labels: ["government-performance", "four response categories retained separately", "partial OCR only; never arithmetically completed"],
    read: "First APOP national war-effort survey. Four national response categories and all three clear four-category income rows are retained. Rural unable-to-answer 3 is the only final-cell value legible in the damaged unable row; Other Capitals/Centres inability and all three area undecided cells are null. Labour/Other party tables expose only dissatisfied and unable-to-answer rows; their satisfied and undecided cells remain null despite approximate narrative percentages. 'Artisan' and 'Other Capitals/Centres/Rural' follow the printed labels, not inferred State/city categories.",
    unreadableCells: [
      "byArea.UAP-CP Government.Other Capitals.undecided",
      "byArea.UAP-CP Government.Other Capitals.unable_to_give_opinion",
      "byArea.UAP-CP Government.Centres.undecided",
      "byArea.UAP-CP Government.Centres.unable_to_give_opinion",
      "byArea.UAP-CP Government.Rural.undecided",
      "byVote.UAP-CP Government.Labour voters.satisfied",
      "byVote.UAP-CP Government.Labour voters.undecided",
      "byVote.UAP-CP Government.Other voters.satisfied",
      "byVote.UAP-CP Government.Other voters.undecided",
    ],
    sourceQuotes: [
      q("47164125", "An. analysis of the result of the poll is as follows:Satisfied .. . .. .. 32 per cent. Dissatisfied ....... ....43 per cent. Undecided----------21 per cent. Unable to give opinion .. 4 per cent.", "overall"),
      q("47164125", "Lowest BetterIncomes. Incomes. Artisan. off. P.c. P.C. P.c. Satisfed . 26 32 35Dissatisfied .. .. 38 43 44 Undecided .. - 28 21 18 Unable to give opinion . 5. . 4 3", "byIncome"),
      q("47164125", "Other Caisitals. Centres. Ruralt. P.c. P.C. P.c. Satisfied ..... .. 33 30 37 Dissatisfied. .42 45 38", "byArea.UAP-CP Government.Other Capitals.0", "byArea.UAP-CP Government.Other Capitals.1", "byArea.UAP-CP Government.Centres.0", "byArea.UAP-CP Government.Centres.1", "byArea.UAP-CP Government.Rural.0", "byArea.UAP-CP Government.Rural.1"),
      q("47164125", "Unable to give opinion ..., a5 &deg; 5 3", "byArea.UAP-CP Government.Rural.3"),
      q("47164125", "Labour Other Voters. Voters. P26 P.C. StsedDissatisfied .... .......48 37 Unable to give opinion 2 2", "byVote.UAP-CP Government.Labour voters.1", "byVote.UAP-CP Government.Labour voters.3", "byVote.UAP-CP Government.Other voters.1", "byVote.UAP-CP Government.Other voters.3"),
      context("47164125", "The question put to a cross-section of electors in all parts of Australia was: \"Are you satisfied with the way the present Government is conducting our war effort?\"", "cross-section of electors", "conducting our war effort?"),
    ],
  }),
  leader({
    ...source("230585805", "1942-12-28", "The Sun (Sydney)", 2, "December 1942"),
    id: "trove-apop-1942-curtin-four-response-vote-230585805",
    subject: "Curtin",
    role: "Prime Minister",
    measure: "job-rating",
    question: "Which of four printed statements best describes Mr Curtin as Prime Minister: excellent, fairly good, another PM might do better, not a success; no answer was separate",
    responseCategories: ["excellent", "fairly_good", "another_pm_better", "not_success", "no_answer"],
    base: "respondents classified by recalled Labour or non-Labour vote at the last Commonwealth election",
    overall: { excellent: 37, fairly_good: 43, another_pm_better: 14, not_success: 3, no_answer: 3 },
    byVote: {
      Curtin: {
        "Labour voters": [49, 39, 7, 2, 3],
        "Non-Labour voters": [24, 48, 22, 3, 3],
      },
    },
    labels: ["individual Prime Minister job-rating", "four printed statements plus no answer", "recalled-party bases"],
    read: "The four response statements and no-answer category are preserved rather than compressed to approve/disapprove. National shares use the published 37/43/14/3/3 OCR, not the opening rounded description. Party bases are recalled Labour/non-Labour voters, not all-voter leader approval or preferred PM.",
    sourceQuotes: [
      q("230585805", "37 chose \"Mr. Curtin has done an excellent job as Prime Minister in these difficult times.\" 43 chose \"He has made some", "overall.excellent", "overall.fairly_good"),
      q("230585805", "mistakes, but on the whole is doing a fairly good job.\" 14 chose \"He has done some good things, but another Prime Minister might do a better- job.\" 3 chose \"He has not been a success as Prime Minister\"; and 3 did not answer,", "overall.another_pm_better", "overall.not_success", "overall.no_answer"),
      q("230585805", "Opinions of Party Supporters Non-Labor Labor Voters Voters p.c. p.c. Chose No. I (excellent job) 49 24 Chose No. 2 (fairly good) 39 48 Chose No. 3 (another PM might do belter) 7 22 Chose No. 4 (not a success) 2 3 No answer 3 3", "byVote"),
      context("230585805", "Each person interviewed tor Australian Public Opinion Polls was asked to say which of four statements in a printed list came nearest to expressing his or her feelings about Mr. Curtin, as Prime Minister.", ["respondents", "Each person interviewed"], ["Which of four printed statements", "which of four statements in a printed list"]),
    ],
  }),
  leader({
    ...source("35983295", "1947-06-21", "The Advertiser", 4, "May 1947"),
    id: "trove-apop-1947-government-age-35983295",
    subject: "Chifley Government",
    role: "Federal Government performance; institutional subject, not a personal Chifley leader rating",
    measure: "government-performance",
    base: "men and women in the national sample, within the named age group or party-vote subgroup",
    question: "Speaking generally, are you satisfied or dissatisfied with what the Federal Government has done in the last year or two?",
    responseCategories: ["satisfied", "dissatisfied", "undecided"],
    overall: { satisfied: 42, dissatisfied: 47, undecided: 11 },
    byAge: {
      "Chifley Government": {
        "40 and over": [37, 52, 11],
        "Under 40": [45, 42, 13],
      },
    },
    byVote: {
      "Chifley Government": {
        "Labour voters": [63, 26, 11],
        "Liberal-Country voters": [15, 73, 12],
      },
    },
    labels: ["government-performance", "not a personal leader job rating", "three response categories"],
    read: "Age and political-affiliation cells are stored with the full three-way response. The age base is 40-and-over versus under-40, as printed. Sex is not filed because the source only says male and female votes were practically the same as the national figures, not a separate numeric sex table. The '137' OCR token before the 37 is not treated as a percentage; the targeted quote contains the clear final 37 itself.",
    sourceQuotes: [
      q("35983295", "Of the whole cross-section interviewed: 42 per cent, are satisfied; 47 per cent, are dissatisfied; and 11 per cent, are undecided.", "overall"),
      q("35983295", "37 per cent, 'satisfied.\" 52 per cent, ?dissatisfied.\" 11 per cent, undecided.", "byAge.Chifley Government.40 and over"),
      q("35983295", "Average of those under 40: 1—45 per cent, \"satisfied.\" 42 per cent, \"dissatisfied,\" and 13 per cent, undecided.", "byAge.Chifley Government.Under 40"),
      q("35983295", "Labor voters 63 p.c. 26 p.c 11 p.c. I Lib.-Country 15 p.c. 73 pc 12 P-C", "byVote"),
      context("35983295", "In May, Gallup Poll interviewers throughout Australia asked a representative sample of men and women : — Speaking generally, are you satisfied, or dissatisfied, -with what the Federal Government has done in the last year or two?", ["men and women in the national sample", "representative sample of men and women"], "Federal Government has done in the last year or two"),
    ],
  }),
  {
    ...source("118173238", "1994-06-22", "The Canberra Times", 5, "mid-June 1994"),
    pollster: "AGB McNair",
    id: "trove-agb-1994-ppm-sex-118173238",
    question: "Preferred Prime Minister by sex: Paul Keating or Alexander Downer",
    measure: "preferred-prime-minister",
    base: "men and women in the national AGB McNair/Bulletin sample",
    leaders: ["Keating", "Downer"],
    leaderRoles: { Keating: "Prime Minister", Downer: "Federal Opposition Leader" },
    responseOptions: ["Keating", "Downer"],
    cols: ["share"],
    bySex: {
      Keating: { Women: [32], Men: [43] },
      Downer: { Women: [40], Men: [33] },
    },
    labels: ["preferred-prime-minister", "sex subgroup shares", "no residual derived"],
    read: "Only the printed preferred-PM shares are stored: women Downer 40/Keating 32 and men Keating 43/Downer 33. No undecided or residual cell is derived from the complements. This is distinct from the mid-June national Coalition/ALP vote and from any leader job rating.",
    sourceQuotes: [
      q("118173238", "Forty per cent of females pre ferred Alexander Downer as Prime Minister and 32 per cent Paul Keating. Mr Keating was more popular with males, 43 per cent to 33 per cent.", "bySex"),
      context("118173238", "Women voters have swung towards the federal Coalition, according to the AGB-McNair poll conducted in mid-June for The Bulletin, to be published today. Forty per cent of females pre ferred Alexander Downer as Prime Minister and 32 per cent Paul Keating.", ["AGB McNair/Bulletin sample", "AGB-McNair poll conducted in mid-June for The Bulletin"], ["Preferred Prime Minister", "as Prime Minister"]),
    ],
  },
];
