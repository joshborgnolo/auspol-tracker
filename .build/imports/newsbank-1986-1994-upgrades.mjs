/* Reviewed NewsBank enrichments. These are exactly the changes evidenced by
 * the 1986–1994 retained receipts; Spectrum is intentionally not declared
 * here. A rekey preserves the original sourceId because the measured wave's
 * identity, not an invented publication-day identity, is retained. */
const SMH = "https://auspoltracker.com/data/historical-polls/newsbank/sydney-morning-herald/";
const SPECTRUM = "https://auspoltracker.com/data/historical-polls/newsbank/Spectrum_SMH_1987-03-28_page-2.pdf";
const before = {
  s1988: { date: "1988-03-09", firm: "Saulwick", lnp: 43, alp: 38, grn: null, onp: null, dem: null, dlp: null, oth: 18, dateApprox: "month", primaryOnly: true, tpp_lnp: null, tpp_alp: null },
  s1990: { date: "1990-02-10", firm: "Saulwick", lnp: 37, alp: 40, grn: null, onp: null, dem: null, dlp: null, oth: 23, tpp_lnp: null, tpp_alp: null },
  m1990: { date: "1990-02-07", firm: "Morgan", lnp: 41, alp: 44, grn: null, onp: null, dem: null, dlp: null, oth: 15, tpp_lnp: null, tpp_alp: null },
  agb1990: { date: "1990-02-17", firm: "AGB McNair", alp: 38, lnp: 32, grn: null, onp: null, dem: 9, dlp: null, oth: null, primaryOnly: true, raw: { alp: 38, lnp: 32, dem: 9, und: 11 }, und: 11, undBasis: "partial", url: "https://auspoltracker.com/data/historical-polls/receipts/Native_1990-02-17_AGB-McNair.html", sourceId: "historical:1990:1990-02-17:AGB McNair", sourceNote: "Verified native-report excerpts — AGB McNair, 1990-02-17, The Canberra Times, 1990-02-21; the displayed national voting intention and the figures quoted by that report. The separate AGB:McNair paragraph names a phone poll conducted 'last Saturday', in a wave published 'yesterday' in the Melbourne Herald. The report is in The Canberra Times on 21 February 1990, so publication was 20 February and fieldwork was 17 February. This is not Morgan's separate 3-11 February wave in the same article. Incomplete party cohorts remain null; no Other share or residual is inferred from the independently reported undecided share. Self-hosted evidence and hashes are recorded in data/historical-poll-waves.json." },
  s1990debate: { date: "1990-02-26", firm: "Saulwick", dateStart: "1990-02-26", alp: 43, lnp: 40, grn: null, onp: null, dem: 12, dlp: null, oth: 5, sample: 1000, tpp_alp: 52.6, tpp_lnp: 47.4, raw: { und: 6 }, und: 6, undBasis: "decided", url: "https://auspoltracker.com/data/historical-polls/reports/trove-The-Canberra-Times-1990-02-28-131182400.pdf", sourceId: "historical:1990:1990-02-26:Saulwick", sourceNote: "Hawke winner of Great Debate: poll, The Canberra Times, 1990-02-28; the displayed national voting intention and the figures quoted by that report. Reported party shares already total 100; the separately reported undecided share is not added to that base. Self-hosted evidence and hashes are recorded in data/historical-poll-waves.json." },
  s1992: { date: "1992-12-21", firm: "Saulwick", lnp: 48, alp: 41, grn: null, onp: null, dem: 4, dlp: null, oth: 7, tpp_lnp: null, tpp_alp: null, primaryOnly: true, sourceNote: "The Sydney Morning Herald 23 Dec 1992 p1 (Herald Saulwick Poll trend table): Democrat 4, Independent plus Other 7 as printed; previously filed with Democrat, Independent and Other lumped as 11." },
  m1992: { date: "1992-12-23", firm: "Morgan", lnp: 45.5, alp: 44.5, grn: null, onp: null, dem: null, dlp: null, oth: 10, tpp_lnp: null, tpp_alp: null },
  m1994: { date: "1994-08-07", firm: "Morgan", lnp: 44, alp: 44, grn: 3.5, onp: null, oth: 8.5, tpp_lnp: 48, tpp_alp: 52 },
};

export const NEWSBANK_REVIEWED_UPGRADES = new Map(Object.entries({
  "historical:1990:1988-03-09:Saulwick": { expectedBefore: before.s1988, allow: {
    dem: 10, oth: 8, dateStart: "1988-03-07", published: "1988-03-12", sample: 1000,
    url: `${SMH}Saulwick_SMH_1988-03-12_page-7.pdf`,
    sourceNote: "COALITION WOULD HAVE WON FEDERAL ELECTION THIS MONTH, SAYS POLL - SYDNEY MORNING HERALD SAULWICK POLL, Sydney Morning Herald, 1988-03-12; the displayed national voting intention and the figures quoted by that report. The printed national table gives ALP 38, Liberal 35 and National 8 (combined Coalition 43), Democrat 10 and Other 8, total 100. Exact fieldwork 7–9 March, n=1,000 by telephone. National Other=8 replaces the old aggregate only because the full vector is now printed. No undecided or published 2PP appears in this article; the existing primaryOnly and null 2PP remain. Self-hosted evidence and hashes are recorded in data/historical-poll-waves.json.",
    remove: ["dateApprox"],
  } },
  "historical:1990:1990-02-11:Morgan": { expectedBefore: before.m1990, allow: {
    date: "1990-02-11", dateStart: "1990-02-03", published: "1990-02-21", dem: 10, oth: null, sample: 2293, primaryOnly: true, sum: 95,
    rekeyFrom: "historical:1990:1990-02-07:Morgan",
    url: `${SMH}Polls_SMH_1990-02-21_page-4.pdf`,
    sourceNote: "POLLS INDICATE LABOR WIN, Sydney Morning Herald, 1990-02-21; the displayed national voting intention and the figures quoted by that report. Door-to-door nationwide, n=2,293, weekends of 3–4 and 10–11 Feb. ALP 44, Coalition 41 and Democrats 10 are printed, but other party shares are not printed, so 95 is the primary-only total and the folded Other 15 is cleared without a residual replacement. A separate secondary 18 Feb ALP 44/Coalition 40/Other 16 midpoint lead remains unresolved, not substituted for the direct fieldwork dates. No published 2PP or undecided printed. Self-hosted evidence and hashes are recorded in data/historical-poll-waves.json.",
    remove: ["oth"],
  } },
  "historical:1990:1990-02-07:Saulwick": { expectedBefore: before.s1990, allow: {
    dateStart: "1990-02-05", published: "1990-02-09", dem: 13, oth: null, sample: 1000, und: 3, undBasis: "partial", raw: { alp: 40, lnp: 37, dem: 13, und: 3 },
    url: `${SMH}Saulwick_SMH_1990-02-09_page-4.pdf`,
    sourceNote: "GOVT AHEAD AGAIN AFTER NINE - MONTHS, Sydney Morning Herald, 1990-02-09; the displayed national voting intention and the figures quoted by that report. Exact fieldwork 5 and 7 Feb, n=1,000 telephone. National ALP 40, Coalition 37, Democrat 13. About 3% did not give a voting preference and were distributed by intended party support. Only 90% is assigned to printed party shares; Other is not printed and unprinted remainders are not inferred. Incomplete party cohorts remain null; no Other share or residual is inferred from the independently reported undecided share. No published 2PP (the 60%-preference passage is hypothetical). Self-hosted evidence and hashes are recorded in data/historical-poll-waves.json.",
    remove: ["oth"],
    rekeyFrom: "historical:1990:1990-02-10:Saulwick", requireAbsentTarget: true,
  } },
  /* 1992-12-21 Saulwick is held OUT of the VI source upgrade. The retained
   * full NewsBank article does not print dem=4; it is corroborative metadata
   * only, listed below beside the debate and raw-AGB evidence links. */
  "historical:1993:1992-12-23:Morgan": { expectedBefore: before.m1992, allow: {
    dateStart: "1992-12-22", published: "1992-12-28", dem: 2.5, oth: null, sample: 1000, raw: { alp: 44.5, lnp: 45.5, dem: 2.5, und: 2 }, und: 2, undBasis: "partial", tpp_alp: 51, tpp_lnp: 49,
    url: `${SMH}Morgan_SMH_1992-12-28_page-4.pdf`,
    sourceNote: "GOVT JUST AHEAD DESPITE FIGHTBACK SURGE, Sydney Morning Herald, 1992-12-28; the displayed national voting intention and the figures quoted by that report. Morgan Gallup for Time magazine/Channel 7, fieldwork 22–23 Dec, n=1,000. Democrats 2.5; Independents/Other exact share not printed. Only 97% is assigned to printed party shares; incomplete party cohorts remain null; no Other share or residual is inferred from the independently reported undecided 2%. ALP 51/Coalition 49 2PP is directly published. Mode is not stated. The old folded Other 10 is removed. Self-hosted evidence and hashes are recorded in data/historical-poll-waves.json.",
    remove: ["oth", "primaryOnly"],
  } },
  "historical:1996:1994-08-07:Morgan": { expectedBefore: before.m1994, allow: {
    sample: 994, dateStart: "1994-08-06",
    sourceNoteAppend: "Independent SMH 29 Aug 1994 p5, NewsBank docref 11BCABD8D51D3E30: Time Morgan 6–7 Aug, n=994 face-to-face; leader ratings and traits only, not a reprint of this row's VI/2PP. Do not attribute the underlying 44/44/52 figures to that article.",
    receiptOnly: true,
  } },
}));

/* These two source-capture enrichments cannot replace an existing row whose
 * native/legacy id or canonical-party fields depend on a distinct evidence
 * family. The evidence-link and sampling metadata are deliberately separate
 * from the numeric replay, not an unauthorised whole-row source upgrade. */
export const NEWSBANK_CORROBORATIVE_UPGRADES = new Map([
  ["historical:1990:1990-02-26:Saulwick", {
    expectedBefore: before.s1990debate,
    allow: { url: `${SMH}Saulwick_SMH_1990-02-27_page-8.pdf` },
    sourceNote: before.s1990debate.sourceNote,
  }],
  ["historical:1990:1990-02-17:AGB McNair", {
    expectedBefore: before.agb1990, allow: {},
    sourceNote: before.agb1990.sourceNote,
  }],
]);
