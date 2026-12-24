import { q } from "./voting.mjs";

const metadata = (id, published, paper, page, fieldwork) => ({
  troveId: id,
  pdf: `../.build/poll-articles/Trove articles/trove-demographics-${id}.pdf`,
  html: `../.build/poll-articles/Trove articles/trove-demographics-${id}.html`,
  pollster: "APOP Gallup",
  paper,
  published,
  page,
  fieldwork,
  sample: null,
  method: "Australia-wide cross-section; fieldwork/mode as stated in saved official OCR",
  measure: "vote-switch-recalled-1940-to-current-choice",
  recalledVoteYear: 1940,
});
const contextual = (troveId, quote, base, question) => ({ troveId, quote, semanticAnchors: { base, question } });

export const switchTables = [
  {
    ...metadata("245193944", "1942-06-02", "The Herald (Melbourne)", 6, "May 1942"),
    id: "trove-apop-1942-recalled-1940-retention-245193944",
    base: "each 100 respondents separately recalling their November 1940 vote as Labor, or UAP/Country Party; no total respondent base is supplied for these two recall rows",
    question: "If a Federal election were held today, would you vote the way you did at the last election?",
    population: "Australian electoral divisions, current May 1942 respondents recalling November 1940 vote",
    recallRows: [
      {
        recalledVote: "Labor in November 1940",
        cells: [
          { currentChoice: "Labor", kind: "retention", share: 84 },
          { currentChoice: "UAP or Country Party", kind: "switch", share: 6 },
          { currentChoice: "Undecided", kind: "undecided", share: 9 },
          { currentChoice: "No answer", kind: "no-answer", share: 1 },
        ],
      },
      {
        recalledVote: "UAP or Country Party in November 1940",
        cells: [
          { currentChoice: "Non-Labor", kind: "retention", printedChoice: "non-Labor", share: 76 },
          { currentChoice: "Labor", kind: "switch", share: 9 },
          { currentChoice: "Undecided", kind: "undecided", share: 13 },
          { currentChoice: "No answer", kind: "no-answer", share: 2 },
        ],
      },
    ],
    excludedRecallBase: "The other 15 per cent comprised Independent voters, people who did not vote in 1940 (some too young), uncertain recall and refusals to disclose vote. This is prose-only composition metadata, not a generated switching distribution.",
    labels: ["vote retention and switching", "recalled 1940 vote", "two recalled-vote bases separately", "no national total", "no primary-party vector", "not aggregate eligible"],
    read: "Current-choice transitions within two separate recalled-1940-party bases. Response categories include undecided and no-answer separately. UAP-CP retention is stored under printed 'non-Labor', not silently rescaled or renamed as a numeric Coalition primary share. No 'other 15%' transition values or residual total are inferred. The article's later 1941/1940 date slips do not change the explicit November 1940 recalled-vote base used for the two rows.",
    sourceQuotes: [
      q("245193944", "Of each 100 people interviewed j In the Australian poll who said I they had voted Labor tn November. 1940:1 1 84 would again vote Labor. 6 would change to U.A.P or I Country Tarty, 9 were undecided and | 1 did not answer.", "recallRows.0.cells"),
      q("245193944", "Of each 100 who hnd voted I U.A.P. or Country Party: — . 76 would again vote non-I Labor, 9 would change to Labor, ' 13 were undecided, and 2 did not answer.", "recallRows.1.cells"),
      {
        troveId: "245193944",
        quote: "Of each 100 people interviewed j In the Australian poll who said I they had voted Labor tn November. 1940:",
        semanticAnchors: { base: { record: "recalling their November 1940 vote", quote: "had voted Labor tn November. 1940" } },
      },
      {
        troveId: "245193944",
        quote: "Of each 100 who hnd voted I U.A.P. or Country Party:",
        semanticAnchors: { base: { record: "or UAP/Country Party", quote: "U.A.P. or Country Party" } },
      },
      {
        troveId: "245193944",
        quote: "If a Federal election were lirld today would you vote the I way you did last election.",
        semanticAnchors: { question: { record: "would you vote the way you did at the last election?", quote: "way you did last election" } },
      },
    ],
  },
  {
    ...metadata("231739920", "1943-07-04", "The Sun (Sydney)", 2, "interviews began two weeks before 4 Jul 1943; latest current-choice reading about a week before publication"),
    id: "trove-apop-1943-recalled-1940-switch-231739920",
    base: "each 100 civilian respondents separately recalling their 1940 vote as Labor, or UAP/Country Party; no total shares across the two recalled-vote bases",
    question: "Recalled 1940 vote tabulated by party the respondent would like to win / preferred current party, using a printed eight-party card",
    population: "civilians in more than 200 representative centres in all States; servicemen were excluded from the sample",
    recallRows: [
      {
        recalledVote: "Labor in 1940",
        cells: [
          { currentChoice: "Labor", kind: "retention", share: 70 },
          { currentChoice: "One Parliament for Australia", kind: "switch", share: 14 },
          { currentChoice: "Communist", kind: "switch", share: 5 },
          { currentChoice: "UAP-CP", kind: "switch", share: 4 },
          { currentChoice: "Servicemen", printedChoice: "Returned Servicemen / Services and Citizens", kind: "switch", share: 4 },
          { currentChoice: "Independents", kind: "switch", share: 2 },
          { currentChoice: "Middle Class Party", kind: "switch", share: 1 },
        ],
      },
      {
        recalledVote: "UAP or Country Party in 1940",
        cells: [
          { currentChoice: "UAP-CP", kind: "retention", share: 62 },
          { currentChoice: "One Parliament for Australia", kind: "switch", share: 19 },
          { currentChoice: "Communist", kind: "switch", share: null },
          { currentChoice: "Labor", kind: "switch", share: 5 },
          { currentChoice: "Servicemen", printedChoice: "Returned Servicemen / Services and Citizens", kind: "switch", share: 6 },
          { currentChoice: "Independents", kind: "switch", share: 5 },
          { currentChoice: "Middle Class Party", kind: "switch", share: 3 },
        ],
      },
    ],
    labels: ["vote switching and retention", "recalled 1940 vote → current choice", "civilian sample", "restricted three-party national vote already filed separately", "no national total", "no primary-party vector", "not aggregate eligible"],
    read: "Transition data from separate recalled-1940-party bases, not the already-filed civilian Labor51/UAP-CP49 restricted three-party comparison. Labour retention is 70 and UAP-CP retention62; these are not combined. The UAP-CP row has no printed Communist value: null is left where that cell would sit, not a zero and not folded into Independents or completed by subtraction. Servicemen keeps the explicit printed Returned Servicemen / Services and Citizens identity. Question/base wording is tied to the printed eight-party card and current-choice response, not a modern primary vote.",
    sourceQuotes: [
      q("231739920", "Of each 100 who had voted Labor in 1940:— 70 would like Labor to win again. 14 selected \"One Parliament.\" 5 favor Communists. 4 would change to UAP-CP. 4 prefer Servicemen. 2 favor independents, and 1 is for Middle Class Party.", "recallRows.0.cells"),
      q("231739920", "Of each 100 who had voted UAP or Country Party in 1940:— 62 would like UAP-CP to win again. , 19 selected \"One Parliament.\" 6 prefer Servicemen's. 5 would change to Labor. 5 favor Independents, and 3 are for Middle Class Party.", "recallRows.1.cells"),
      contextual("231739920", "Two weeks ago representatives of Australian Public Opinion Polls— the Gallup Poll of Australia—began interviewing cross-sections of civilians in more than 200 representative centres In all States, asking these questions:— \"If a Federal election were held today, which party would you like to win?\" and \"Of the three major parties, which would you prefer?\"", {
        record: "civilian respondents separately recalling their 1940 vote", quote: "interviewing cross-sections of civilians",
      }, {
        record: "party the respondent would like to win", quote: "which party would you like to win?",
      }),
      {
        troveId: "231739920",
        quote: "On it were printed the names of eight parties — UAP, Country, Labor, Communist, Middle Class. One Parliament for Australia, Returned Servicemen, and Services and Citizens.",
        semanticAnchors: { question: { record: "printed eight-party card", quote: "printed the names of eight parties" } },
      },
    ],
  },
];
