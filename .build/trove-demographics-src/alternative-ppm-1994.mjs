import { q } from "./voting.mjs";
const context = (troveId, quote, base, question) => ({
  troveId,
  quote,
  semanticAnchors: {
    base: { record: base, quote: base },
    question: { record: question, quote: question },
  },
});

export const alternativeLeaderTables = [
  {
    troveId: "134303460",
    id: "trove-morgan-1994-bishop-matchup-subgroups",
    pollster: "Morgan Gallup",
    html: "../.build/poll-articles/Trove articles/trove-demographics-134303460.html",
    pdf: "../.build/poll-articles/Trove articles/trove-demographics-134303460.pdf",
    paper: "The Canberra Times",
    published: "1994-02-21",
    page: 1,
    fieldwork: "1994-02-12 and 1994-02-13",
    question: "Alternative prime minister: Paul Keating or Bronwyn Bishop",
    measure: "preferred-prime-minister",
    base: "respondents (by sex or Coalition support) among the 1003 voters",
    sample: 1003,
    method: "not stated in the saved official OCR",
    cols: ["share"],
    leaders: ["Keating", "Bishop"],
    leaderRoles: { Keating: "Prime Minister", Bishop: "Senator and alternative preferred-PM candidate" },
    responseOptions: ["Keating", "Bishop"],
    bySex: {
      Keating: { Women: [37], Men: [null] },
      Bishop: { Women: [48], Men: [null] },
    },
    byVote: {
      Keating: { "Coalition supporters": [21] },
      Bishop: { "Coalition supporters": [67] },
    },
    labels: ["preferred-prime-minister", "alternative candidate matchup", "sex and party subgroups"],
    read: "Only the sourced subgroup cells are stored here: women Keating37/Bishop48 and Coalition supporters Keating21/Bishop67. No unprinted men's cell, residual or national all-voter value is derived. The distinct national Keating/Hewson and Keating/Bishop match-ups remain in the preferred-PM raw archive, not duplicated as demographic tables.",
    sourceQuotes: [
      q("134303460", "The poll found that women voters preferred Senator Bishop clearly (48 per cent) to Mr Keating (37 per cent) and among Coalition supporters of both sexes she rated 67 per cent to 21 percent.", "bySex"),
      q("134303460", "The poll found that women voters preferred Senator Bishop clearly (48 per cent) to Mr Keating (37 per cent) and among Coalition supporters of both sexes she rated 67 per cent to 21 percent.", "byVote"),
      q("134303460", "Of the 1003 voters interviewed on February 12-13", "sample"),
      context("134303460", "Of the 1003 voters interviewed on February 12-13, 43 per cent favoured Senator Bishop as prime minister compared with 45 per cent for Mr Keating.", "1003 voters", "prime minister"),
    ],
  },
];
