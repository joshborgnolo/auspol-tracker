import fs from "node:fs";
import assert from "node:assert/strict";

const NEWS = "data/historical-polls/newsbank";
const receipts = {
  qFeb: `${NEWS}/australian-associated-press/Quadrant_AAP_1996-02-29_page-none.pdf`,
  qMar: `${NEWS}/australian-associated-press/Quadrant_AAP_1996-03-01_page-none.pdf`,
  ageJan: `${NEWS}/age/AGB-McNair_Age_1996-01-29_page-1.pdf`,
  morganAmbiguous: `${NEWS}/australian-associated-press/Morgan_AAP_1995-09-16_page-none.pdf`,
};
for (const [name, receipt] of Object.entries(receipts)) assert(fs.existsSync(receipt), `${name}: retained held-evidence PDF is missing`);
export function newsBankExclusions() {
  return [
    {
      sourceId: "newsbank:quadrant:1996:1599", firm: "Quadrant", date: null,
      publication: "1996-03-01 (AAP dateline; NewsBank display date 1996-02-29)", sample: 1599,
      reportedTwoParty: { ALP: 50.5, Coalition: 49.5 }, receipt: receipts.qFeb,
      reason: "Only nationwide sample and reported 2PP are printed. Fieldwork, primary splits, interview mode and undecided treatment are unknown. Do not use publication as wave date, infer primaries or merge it with the separate n=2,500 reading.",
      quote: "The Quadrant Research Services poll of 1,599 voters throughout Australia",
    },
    {
      sourceId: "newsbank:quadrant:1996:2500", firm: "Quadrant", date: null,
      publication: "1996-03-02 (AAP dateline; NewsBank display date 1996-03-01)", sample: 2500,
      reportedTwoParty: { ALP: 49, Coalition: 51 }, receipt: receipts.qMar,
      reason: "Separate national reading from n=1,599. Only sample and reported 2PP are printed. Fieldwork, primary splits, interview mode and undecided treatment remain unknown; no publication-date wave key or residual Other is inferred. Dickson, Hinkler and Leichhardt figures are seat-level and excluded.",
      quote: "The Quadrant Research Services poll of 2,500 voters throughout Australia",
    },
    {
      sourceId: "newsbank:agb-mcnair:1996:pre-announcement", firm: "AGB McNair", date: null,
      printedPeriod: "26 & 27 Jan 1996, pre-announcement subsample", sample: 790,
      reportedPrimary: { ALP: 40, Coalition: 45 }, reportedTwoParty: { ALP: 47, Coalition: 53 }, receipt: receipts.ageJan,
      reason: "Distinct pre-election-announcement subsample, with separate figures from post-announcement n=1,276. Do not overwrite or duplicate the existing AGB McNair 1996-01-26 midrange wave key, assign aggregate Other to DEM or infer an unprinted undecided basis.",
      quote: "The pre- announcement coalition lead was 45-40 per cent",
    },
    {
      sourceId: "newsbank:morgan:1995:unclassified-support", firm: "Morgan", date: null,
      printedPublication: "1995-09-17 AAP dateline", printedSupport: { ALP: 36, Coalition: 54 }, receipt: receipts.morganAmbiguous,
      reason: "Unclassified voter-support pair. The same text separately prints 48/38 as an expectation of who will win, which is excluded as electoral expectation, not voting intention. Fieldwork, sample, mode and the 54/36 measure are unresolved; do not force a match with midrange 1995-09-13.",
      quote: "Voter support for the coalition rose to 54 per cent",
      expectationExcluded: "Expectations of an ALP win fell seven points to 38 per cent",
    },
  ];
}
