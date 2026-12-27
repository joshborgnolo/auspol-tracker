#!/usr/bin/env node
// Resolve Political Monitor native-source catalogue.
//
// This module deliberately does not write poll/store files or calculate residual
// party shares. The dates marked reporting-period-only describe the publisher's
// named pooling window, not an exact survey fieldwork interval. buildCatalogue()
// independently re-reads the linked SMH articles and Datawrapper tables and
// throws a CatalogueSourceError before returning a stale or mismatched catalogue.

const SMH = "https://www.smh.com.au/politics/federal/";
const dw = (id) => `https://datawrapper.dwcdn.net/${id}/dataset.csv`;
const dwInline = (id) => `https://datawrapper.dwcdn.net/${id}/`;
const config = (id) => `https://www.smh.com.au/interactive/hub/configs/graphic-embed/${id}.json`;
const A = {
  q121: `${SMH}women-swing-against-the-coalition-since-the-2019-election-20210705-p58709.html`,
  q321: `${SMH}voters-in-nsw-and-victoria-cut-support-for-scott-morrison-s-coalition-20211006-p58xtj.html`,
  q122: `${SMH}voters-deserting-coalition-in-queensland-and-wa-resolve-survey-20220410-p5acdx.html`,
  q422: `${SMH}labor-gains-important-ground-in-queensland-as-states-swing-away-from-coalition-20221215-p5c6pj.html`,
  q223: `${SMH}labor-loses-ground-in-queensland-holds-winning-lead-nationwide-20230627-p5djy5.html`,
  q423: `${SMH}labor-loses-ground-in-battleground-states-20231217-p5es1j.html`,
  q224: `${SMH}men-swing-support-to-dutton-as-labor-loses-ground-in-battleground-states-20240503-p5fop3.html`,
  q324: `${SMH}the-state-by-state-numbers-that-show-albanese-s-big-problem-and-dutton-s-bigger-challenge-20240920-p5kc4c.html`,
  q424: `${SMH}labor-loses-ground-in-biggest-states-but-albanese-still-has-edge-on-dutton-as-pm-20241219-p5kzrv.html`,
  q325: `${SMH}wealthier-graduates-who-deserted-dutton-warm-to-ley-but-not-to-liberals-20250925-p5my07.html`,
  rolling: `${SMH}one-nation-support-surges-with-women-wealthy-city-voters-20260602-p6036c.html`,
  q426: `${SMH}labor-loses-dad-vote-to-one-nation-while-women-turn-from-coalition-to-hanson-20261228-p61mji.html`,
  oct26: `${SMH}voters-cool-on-hanson-as-albanese-wears-the-blame-for-cost-of-living-20261011-p614hp.html`,
  nov26: `${SMH}only-one-in-five-voters-trust-albanese-now-as-blame-sticks-for-cost-of-living-20261108-p61cbo.html`,
  dec26: `${SMH}labor-s-primary-vote-crashes-to-its-lowest-point-this-term-20261207-p61k5c.html`,
};

export const PRIMARY_KEYS = Object.freeze(["alp", "lnp", "grn", "onp", "uap", "ind", "oth"]);
export const PREFERRED_PM_KEYS = Object.freeze(["alb", "opp", "han", "undecided"]);
export const PERFORMANCE_KEYS = Object.freeze(["veryGood", "good", "totalGood", "poor", "veryPoor", "totalPoor", "undecided", "net"]);

const primary = (values = {}) => ({ alp: null, lnp: null, grn: null, onp: null, uap: null, ind: null, oth: null, ...values });
const ppm = (values = {}) => ({ alb: null, opp: null, oppName: null, han: null, undecided: null, ...values });
const performance = (values = {}) => ({ veryGood: null, good: null, totalGood: null, poor: null, veryPoor: null, totalPoor: null, undecided: null, net: null, ...values });
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function reading(waveId, source, kind, group, measurement, responses, native = {}, notes = [], extra = {}) {
  return {
    id: `${waveId}:${measurement}:${kind}:${slug(group)}:${source.match(/dwcdn\.net\/([a-z0-9]+)/i)?.[1] ?? "article"}`,
    source,
    kind,
    group,
    measurement,
    responses,
    coverage: Object.values(responses).some((v) => v === null) ? "partial" : "complete",
    notes,
    ...extra,
    // Source-location metadata is catalogue provenance, not a second figure.
    // layout: party-rows | period-rows | response-rows | section-period-rows | proofs.
    native,
  };
}
const pTable = (w, source, kind, group, values, native, notes = [], extra = {}) =>
  reading(w, source, kind, group, "primary", primary(values), native, notes, extra);
const pmTable = (w, source, kind, group, values, native, notes = [], extra = {}) => {
  const oppName = native.oppName ?? extra.oppName ?? "Peter Dutton";
  return reading(w, source, kind, group, "preferred-pm", { alb: null, opp: null, han: null, undecided: null, ...values },
    { ...native, oppName }, notes, { ...extra, oppName });
};
const perfTable = (w, source, kind, group, leader, values, native, notes = []) =>
  reading(w, source, kind, group, "performance", performance(values), native, notes, { leader });
const partyRows = (sourceGroup, extra = {}) => ({ layout: "party-rows", sourceGroup, ...extra });
const periodRows = (sourcePeriod, extra = {}) => ({ layout: "period-rows", sourcePeriod, ...extra });
const responseRows = (sourceGroup, extra = {}) => ({ layout: "response-rows", sourceGroup, ...extra });
const groupRows = (sourceGroup, extra = {}) => ({ layout: "group-rows", sourceGroup, ...extra });
const sectionPeriodRows = (section, sourcePeriod, extra = {}) => ({ layout: "section-period-rows", section, sourcePeriod, ...extra });
const proofs = (...phrases) => ({ layout: "proofs", phrases });

function wave(base) {
  return {
    id: base.id,
    label: base.label,
    kind: base.kind ?? "standalone-quarter",
    dateStart: base.dateStart ?? null,
    date: base.date ?? null,
    datePrecision: base.datePrecision ?? "reporting-period-only",
    article: base.article,
    published: base.published,
    publishedUtc: base.publishedUtc,
    sample: base.sample ?? null,
    moe: base.moe ?? null,
    total: primary(base.total),
    preferredPm: ppm(base.preferredPm),
    parts: base.parts ?? [],
    tables: base.tables ?? [],
    provenanceNotes: base.provenanceNotes ?? [],
  };
}

// Evidence bindings are kept out of the data rows. They let buildCatalogue prove
// each Datawrapper source belongs to the original SMH article, including a
// chart reached through one of the article's graphic-embed config documents.
const CONFIGS = [
  { article: "2021-q3", id: 3768, sources: [dw("kAXLV/1")] },
  { article: "2021-q3", id: 3770, sources: [dw("8sq9N/1")] },
  { article: "2022-q1", id: 6567, sources: [dw("7Yrtn/2")] },
  { article: "2022-q1", id: 6568, sources: [dw("3bvvh/1"), dw("zdxyS/1"), dw("0BO3r/1"), dw("0mUx8/1"), dw("eeTK2/1")] },
  { article: "2022-q4", id: 12723, sources: [dw("RLTEY/2")] },
  { article: "2022-q4", id: 12726, sources: [dw("T1P41/1")] },
  { article: "2023-q2", id: 18142, sources: [dw("r42Ey/1")] },
  { article: "2023-q2", id: 18152, sources: [dw("MvgI2/2")] },
  { article: "2023-q2", id: 18151, sources: [dw("G5mrq/1")] },
  { article: "2023-q2", id: 18163, sources: [dw("ISqRl/1"), dw("HBit5/1"), dw("9uBm7/1")] },
  { article: "2023-q4", id: 23981, sources: [dw("FhZ7p/1"), dw("8a54g/1"), dw("odzP1/1")] },
  { article: "2023-q4", id: 23984, sources: [dw("R3due/1")] },
  { article: "2023-q4", id: 23986, sources: [dw("4Q9xZ/1")] },
  { article: "2024-q2", id: 28370, sources: [dw("kd0aQ/1"), dw("naLRZ/2"), dw("k8PKK/2"), dw("CrFGp/2"), dw("T0wyb/1")] },
  { article: "2024-q2", id: 28366, sources: [dw("yfMPj/2"), dw("DTow9/2"), dw("a1maH/2")] },
  { article: "2024-q3", id: 34429, sources: [dw("FtOxT/1")] },
  { article: "2024-q3", id: 34428, sources: [dw("RvXKw/1")] },
  { article: "2024-q4", id: 38194, sources: [dw("lk9W8/3")] },
  { article: "2024-q4", id: 38195, sources: [dw("qnaL5/2")] },
  { article: "2025-q3", id: 49632, sources: [dw("3d5gS/1")] },
  { article: "2025-q3", id: 49634, sources: [dw("IkgKj/1")] },
  { article: "2026-q4", id: 64108, sources: [dw("Tg93r/2")] },
  { article: "2026-q4", id: 64135, sources: [dw("ULy5H/1")] },
  { article: "2026-q4", id: 64141, sources: [dw("bRo6W/1")] },
];
const DIRECT = {
  "2021-q2": [dwInline("smruG/4")],
  "2021-q3": [dw("ODu87/3")],
  "2022-q4": [dw("Yv31I/3")],
  "2023-q4": [dw("Y96Lq/2"), dw("FjEmR/2"), dw("QaR89/2")],
  "2024-q2": [dw("o0KBr/3"), dw("d9eKF/4")],
  "2024-q3": [dw("J0t6V/2")],
  "2026-rolling": [dw("BKsxW/4"), dw("ah4lz/2"), dw("8dvWZ/2"), dw("VdZUx/2")],
};

const ARTICLE_PROOFS = {
  "2021-q2": [
    "The quarterly analysis is based on surveys conducted in April, May and June with responses from 5228 eligible voters, with the figures collated to show results by age and gender.",
    "the margin of error in the quarterly analysis is 1.4 per cent for the national primary vote and 1.9 per cent for the results by gender.",
    "the Coalition's primary vote has fallen from 41 to 39 per cent nationwide since the election.",
    "Mr Morrison has a clear advantage over Labor leader Anthony Albanese as preferred prime minister across the board, ahead 45 per cent to 22 per cent among women and 49 per cent to 26 per cent among men.",
    "sliding from a primary vote of 39 per cent at the election to 35 per cent during the quarter.",
    "with its primary vote falling from 41 to 36 per cent in this age group as voters moved to the Greens, One Nation and others.",
    "Labor increased its primary vote from 23 to 30 per cent among people aged 55 and over. The Coalition's support among this group slipped from 52 to 51 per cent",
  ],
  "2021-q3": [
    "The exclusive results compile responses over the past three months from 4820 voters in the Resolve Political Monitor",
    "producing estimates with a margin of error of 1.4 per cent.",
    "remains behind Mr Morrison as preferred prime minister nationwide, with a gap of 45 to 25 per cent over three surveys in the quarter to the end of September.",
    "Primary vote support for the federal government has fallen to 40 per cent in NSW and 37 per cent in Victoria",
    "down from 35 to 32 per cent in NSW and 37 to 35 per cent in Victoria",
    "The government's primary vote in Queensland remains below the 44 per cent result at the last election but rose from 39 in the June quarter to 42 per cent in the September quarter.",
    "The Resolve results for the September quarter suggest 39 per cent support for the Coalition, 33 per cent for Labor and 28 per cent for all others.",
    "NSW voters consider Mr Morrison their preferred prime minister, giving him a lead of 46 to 26 per cent",
    "But Victorians consider Mr Morrison their preferred prime minister over Labor leader Anthony Albanese, by a margin of 41 to 27 per cent",
    "who consider him their preferred prime minister by 51 to 18 per cent over Mr Albanese",
    "42 per cent of Victorian voters said it was \"good\" in the September quarter, down from 49 per cent in the previous period. The number who rated him \"poor\" rose to 50 per cent from 41 per cent.",
    "30 per cent of Victorian voters said it was \"good\" in the September quarter, down from 32 per cent in the previous period. The number who said it was \"poor\" rose to 47 per cent from 44 per cent.",
    "47 per cent of NSW voters said it was \"good\" in the September quarter, down from 56 per cent in the previous quarter. The number who said it was \"poor\" rose to 46 per cent from 35 per cent in the previous quarter.",
    "54 per cent of Queensland voters said it was \"good\" compared to 49 per cent who said the same in the previous quarter. The number who said it was \"poor\" fell slightly to 38 per cent compared to 39 per cent, with the rest undecided.",
    "This meant Mr Albanese had negative performance ratings in the three big east-coast states: minus 26 percentage points in Queensland, minus 17 in Victoria and minus 13 in his home state of NSW.",
    "compared to a positive rating of 1 percentage point in NSW and minus 8 in Victoria.",
    "Mr Morrison had a net positive rating of 16 percentage points among voters in Queensland",
  ],
  "2022-q1": [
    "is based on responses from 4578 voters from the middle of January to the days after the federal budget on March 29.",
    "starts the campaign with a Coalition primary vote of 34 per cent nationwide",
    "Labor has lifted its national primary vote from 33 per cent at the last election to 36 per cent in the new Resolve quarterly analysis",
    "the margin of error in the quarterly analysis is 1.4 per cent for the national primary vote.",
    "the state results were based on 347 respondents",
    "the margin of error for the Western Australia results is 5.3 per cent and for the South Australian results is 6.2 per cent.",
  ],
  "2022-q4": [
    "is based on responses from 4608 voters over three surveys from October to December.",
    "The final responses came before Albanese unveiled price caps on coal and gas with state premiers on December 9.",
    "with a lead of 53 to 19 per cent",
    "has lifted the party's primary vote to 40 per cent nationwide",
    "its primary vote falling from 36 per cent at the election to 31 per cent in the quarterly analysis.",
    "The Greens have held their vote steady at 12 per cent while the primary vote for independent candidates has risen from 5 per cent at the election to 8 per cent in the quarterly report.",
    "the margin of error in the quarterly analysis is 1.4 per cent for the national primary vote.",
    "the state results were based on 484 respondents",
  ],
  "2023-q2": [
    "based on responses from 4587 voters from April to June",
    "Labor increased its primary vote to 41 per cent nationwide over the three months to June, up from 40 per cent in the three months to December last year",
    "Voters favour Albanese over Dutton as preferred prime minister by 54 to 21 per cent nationwide",
    "its primary vote falling from 36 per cent at the election to 31 per cent in the December quarter and 29 per cent in the June quarter.",
    "the margin of error in the quarterly analysis is 1.4 per cent for the national primary vote.",
  ],
  "2023-q4": [
    "is based on responses from 4818 voters over three surveys from October to December.",
    "while the Coalition's primary vote has fallen to 32 per cent from 36 per cent at the election.",
    "Albanese has retained his advantage as preferred prime minister, favoured by 43 per cent of voters compared to 27 per cent who back Opposition Leader Peter Dutton",
    "where 39 per cent prefer Albanese and 32 per cent name Dutton.",
    "40 per cent of men considered Albanese's performance to be good and 49 per cent said it was poor, resulting in a net rating of minus 9 percentage points.",
    "Among women, however, 39 per cent considered his performance to be good and 42 per cent thought it was poor, resulting in a net rating of minus 3 per cent.",
    "Thirty-six per cent of men said Dutton's performance was good and 45 per cent said it was poor, generating a net rating of minus 9 per cent.",
    "Among women, 31 per cent said his performance was good and 39 per cent said it was poor, resulting in a net rating of minus 8 per cent.",
  ],
  "2024-q2": [
    "The Resolve quarterly analysis is based on responses from 4614 voters over three surveys from February to April.",
    "Labor's core support has fallen from 34 per cent in February to 32 per cent in March and 30 per cent in April, giving it a primary vote of 32 per cent over the quarter. The Coalition primary vote over the last three months is 36 per cent nationwide",
    "with a national lead of 40 to 31 per cent.",
    "he is now the preferred prime minister by a margin of 40 to 34 per cent.",
  ],
  "2024-q3": [
    "is based on responses from 4620 voters from July to September",
    "with 35 per cent support each, while 30 per cent of voters are undecided",
    "ahead by 39 to 33 per cent in Victoria and 36 to 34 per cent in NSW.",
    "he leads as preferred prime minister by 40 to 29 per cent.",
    "a margin of error of 1.4 percentage points",
  ],
  "2024-q4": [
    "is based on responses from 4831 voters from October to December 2024",
    "with 37 per cent support for Albanese and 36 per cent for Dutton.",
    "The quarterly survey shows the Greens have kept their primary vote at 12 per cent nationally",
    "a margin of error of 1.4 percentage points for the national findings",
  ],
  "2025-q3": [
    "is based on responses from 5911 voters from July to September. It has a margin of error of 1.3 per cent.",
    "Labor's national primary vote has increased by one percentage point – from 35 to 36 per cent – since the last election.",
    "The Coalition's national primary vote has slipped four percentage points in the same time – from 32 per cent to 28 per cent",
    "The Greens' overall share of the national vote has held steady at 12 per cent since the election, but its support in former inner-city strongholds has slipped 4 percentage points from 16 to 12 per cent.",
    "Labor's improved from 32 to 35 per cent.",
    "has overseen a decline in the party's primary vote among women from 31 per cent to 26 per cent",
    "One Nation's share of the national primary vote has increased by 4 per cent since the last election, from 6 to 10 percentage points.",
  ],
  "2026-q1": [],
  "2026-q2": [],
  "2026-q3": [],
  "2026-q4": [
    "The margin of error in the year's quarterly polls was 1.3 per cent in the March and June quarterly results, based on a sample size of 5400 people, while the margin of error in the September and December polls was 1.2 per cent, based on a sample of 6750 people.",
    "By the December quarter of 2026, that primary vote was down to just 27 per cent.",
    "By the end of 2026, it had improved by just 1 point to 24 per cent in the December quarter",
    "The Coalition's support crashed nine percentage points from 32 per cent at the last election to 23 per cent by the March quarter of 2026",
    "Taylor's results were the most volatile, starting with a preferred-PM rating of 31 per cent in the March 2026 quarter poll – four points behind Albanese",
    "In the June quarter, Taylor was one percentage point ahead of Albanese, leading 33-32 as preferred prime minister, but with 36 per cent of voters undecided.",
    "After Hanson entered the race, Taylor fell by 13 percentage points, and in the September quarter, only 20 per cent of Australians wanted him to be prime minister, while Hanson was the preferred leader of Australia for 26 per cent of respondents.",
    "But by the December quarter, as Labor's economic woes increased, Taylor recovered 4 percentage points to end the year on 24 per cent.",
    "Albanese's standing as preferred prime minister has taken a hit since the May 2025 election, tumbling from 47 per cent down to 30 per cent in the December quarter of this year.",
    "One in four Australians want her to be prime minister – a remarkable result for a third-party candidate in a two-party political system.",
    "The populist party's climb from negligible 6 per cent support just after the last federal election to 25 per cent now is the story of the political year.",
    "support for the ALP among men falling to 31 per cent in the March quarter of this year and then diving to 27 per cent by December.",
    "by December, the Coalition still won only 22 per cent of women's first preferences in the Resolve poll.",
    "the figure had plunged to 22 per cent in the March 2026 quarter.",
    "Male Coalition voters have remained steady on 25 per cent throughout the year",
    "One Nation began the year with a 28 per cent primary vote among over 55s, one percentage point behind the Coalition on 29 per cent",
    "Labor is the most popular party with high-income earners (31 per cent), despite its roots as the party of the working class, ahead of 24 per cent for the Coalition, 21 per cent for One Nation and a 4 per cent primary vote for the Greens.",
    "Labor is performing well in Queensland, a state it had struggled in for years at a federal level until the last election, recording a 28 per cent primary vote. That's one point ahead of One Nation (27 per cent) by year's end, while the Liberal National Party trails on 21 per cent",
    "the federal Coalition is leading with a primary vote of 28 per cent, ahead of Labor (25 per cent) and One Nation (25 per cent).",
    "where federal Labor (28 per cent) is neck and neck with One Nation (27 per cent) and well ahead of the Coalition (23 per cent).",
    "Labor's support has fallen dramatically in the suburbs from 31 per cent to 24 per cent in just one year, while support for the Coalition has climbed.",
    "Support for Labor in rural and regional areas has barely moved, sitting at 30 per cent. The Coalition's support has also barely shifted in these areas, ending the year on 22 per cent each.",
  ],
  "2026-rolling": [
    "The Resolve analysis covers 12 months of polling from May 2025 to May 2026 and is broken up into quarterly data. The sample size for each set of quarterly data is about 5400 people, and has a margin of error of about 1.3 per cent.",
    "Twelve months ago, just after the last election, 7 per cent of men and 6 per cent of women said they would vote for One Nation. Since then, support among men has risen to 22 per cent and among women it has risen to 24 per cent.",
    "In the most recent Resolve Political Monitor, One Nation recorded 24 per cent of the primary vote, just four percentage points behind Labor's 28 per cent and ahead of the Coalition on 23 per cent.",
    "The huge rise in support for One Nation among those aged over 55 has come equally from Labor and Coalition, with support for the government falling 8 percentage points to 24 per cent and 11 percentage points to 29 per cent for the Coalition.",
    "people with a higher education who now say they support One Nation has grown from 2 per cent to 15 per cent, while among people with a high school education support has risen from 8 to 26 per cent and from 8 to 28 per cent for people with a trade qualification.",
    "Almost one in three retirees, 29 per cent, now support One Nation, up from 7 per cent a year ago, while 22 per cent of both unemployed and employed people back the party.",
  ],
};

function historicalTableProvenance(note) {
  return [note, "The comparison table's historical cell is retained; no monthly average or residual has been substituted."];
}

const waves = [
  wave({
    id: "2021-q2", label: "2021 Apr–Jun", article: A.q121,
    dateStart: "2021-04-01", date: "2021-06-30",
    published: "2021-07-06T05:00", publishedUtc: "2021-07-05T19:00:00Z", sample: 5228, moe: 1.4,
    total: { alp: 35, lnp: 39, grn: 11, onp: 4, ind: 8, oth: 4 },
    preferredPm: { oppName: "Scott Morrison" },
    provenanceNotes: [
      "The national ALP 35, GRN 11, ON 4, IND 8 and OTH 4 cells were not in this article's prose; the original 2021-q3 article's kAXLV National comparison table explicitly prints them for Apr–Jun 2021.",
      "No exact fieldwork days or national preferred-PM/undecided percentages were published. The gender figures are not substitutes.",
    ],
    tables: [
      pTable("2021-q2", dw("kAXLV/1"), "all-voters", "National", { alp: 35, lnp: 39, grn: 11, onp: 4, ind: 8, oth: 4 },
        partyRows("Apr-Jun 2021", { evidenceArticle: "2021-q3" }), historicalTableProvenance("Historical Apr–Jun 2021 total sourced from the later 2021-q3 National comparison chart, not from monthly reconstruction.")),
      pTable("2021-q2", dwInline("smruG/4"), "gender", "Male", { alp: 34, lnp: 41, grn: 10, onp: 4, ind: 8, oth: 4 },
        { layout: "section-party-period-columns", sourcePeriod: "Apr-Jun 2021", sourceGroup: "Male" }),
      pTable("2021-q2", dwInline("smruG/4"), "gender", "Female", { alp: 35, lnp: 37, grn: 13, onp: 4, ind: 7, oth: 3 },
        { layout: "section-party-period-columns", sourcePeriod: "Apr-Jun 2021", sourceGroup: "Female" }),
      pTable("2021-q2", A.q121, "age", "35–54", { alp: 36, lnp: 35 }, proofs("The Coalition also lost ground among voters aged from 35 to 54, sliding from a primary vote of 39 per cent at the election to 35 per cent during the quarter.", "Labor did not benefit from the change, however, with its primary vote falling from 41 to 36 per cent in this age group")),
      pTable("2021-q2", A.q121, "age", "55+", { alp: 30, lnp: 51 }, proofs("Labor increased its primary vote from 23 to 30 per cent among people aged 55 and over. The Coalition's support among this group slipped from 52 to 51 per cent")),
      pmTable("2021-q2", A.q121, "gender", "Male", { opp: 49, alb: 26 }, proofs("ahead 45 per cent to 22 per cent among women and 49 per cent to 26 per cent among men"), [], { oppName: "Scott Morrison" }),
      pmTable("2021-q2", A.q121, "gender", "Female", { opp: 45, alb: 22 }, proofs("ahead 45 per cent to 22 per cent among women and 49 per cent to 26 per cent among men"), [], { oppName: "Scott Morrison" }),
    ],
  }),
  wave({
    id: "2021-q3", label: "2021 Jul–Sep", article: A.q321,
    dateStart: "2021-07-01", date: "2021-09-30",
    published: "2021-10-07T05:00", publishedUtc: "2021-10-06T18:00:00Z", sample: 4820, moe: 1.4,
    total: { alp: 33, lnp: 39, grn: 11, onp: 3, ind: 9, oth: 5 },
    preferredPm: { opp: 45, oppName: "Scott Morrison", alb: 25 },
    provenanceNotes: [
      "All Others 28 in prose is the sum of six non-major categories, not a separate Others response. The kAXLV table publishes GRN 11, ON 3, IND 9 and Others 5 separately.",
      "The etDNt, 2F6Xb and wuNXK state endpoints all returned duplicate NSW-shaped content inconsistent with their labels and article prose; they are deliberately absent. State readings are the partial native prose readings below.",
    ],
    tables: [
      pTable("2021-q3", dw("kAXLV/1"), "all-voters", "National", { alp: 33, lnp: 39, grn: 11, onp: 3, ind: 9, oth: 5 }, partyRows("Jul-Sep 2021")),
      pTable("2021-q3", dw("ODu87/3"), "gender", "Male", { alp: 32, lnp: 40, grn: 10, onp: 3, ind: 8, oth: 6 }, periodRows("Jul-Sep 2021", { section: "MALE" })),
      pTable("2021-q3", dw("ODu87/3"), "gender", "Female", { alp: 33, lnp: 38, grn: 13, onp: 3, ind: 9, oth: 4 }, periodRows("Jul-Sep 2021", { section: "FEMALE" })),
      pTable("2021-q3", A.q321, "state", "NSW", { alp: 32, lnp: 40 }, proofs("Primary vote support for the federal government has fallen to 40 per cent in NSW and 37 per cent in Victoria", "down from 35 to 32 per cent in NSW")),
      pTable("2021-q3", A.q321, "state", "Victoria", { alp: 35, lnp: 37 }, proofs("Primary vote support for the federal government has fallen to 40 per cent in NSW and 37 per cent in Victoria", "37 to 35 per cent in Victoria")),
      pTable("2021-q3", A.q321, "state", "Queensland", { lnp: 42 }, proofs("rose from 39 in the June quarter to 42 per cent in the September quarter")),
      perfTable("2021-q3", dw("8sq9N/1"), "all-voters", "National", "Scott Morrison", { veryGood: 13, good: 33, totalGood: 47, veryPoor: 25, poor: 21, totalPoor: 46, undecided: 7, net: 1 }, sectionPeriodRows("Morrison's Performance", "Jul-Sep 2021")),
      perfTable("2021-q3", dw("8sq9N/1"), "all-voters", "National", "Anthony Albanese", { veryGood: 4, good: 26, totalGood: 30, veryPoor: 20, poor: 27, totalPoor: 46, undecided: 24, net: -17 }, sectionPeriodRows("Albanese's Performance", "Jul-Sep 2021")),
      pmTable("2021-q3", A.q321, "state", "NSW", { opp: 46, alb: 26 }, proofs("a lead of 46 to 26 per cent"), [], { oppName: "Scott Morrison" }),
      pmTable("2021-q3", A.q321, "state", "Victoria", { opp: 41, alb: 27 }, proofs("a margin of 41 to 27 per cent"), [], { oppName: "Scott Morrison" }),
      pmTable("2021-q3", A.q321, "state", "Queensland", { opp: 51, alb: 18 }, proofs("by 51 to 18 per cent over Mr Albanese"), [], { oppName: "Scott Morrison" }),
      perfTable("2021-q3", A.q321, "state", "NSW", "Scott Morrison", { good: 47, poor: 46, net: 1 }, proofs("47 per cent of NSW voters said it was \"good\" in the September quarter", "The number who said it was \"poor\" rose to 46 per cent from 35 per cent", "a positive rating of 1 percentage point in NSW")),
      perfTable("2021-q3", A.q321, "state", "NSW", "Anthony Albanese", { net: -13 }, proofs("minus 13 in his home state of NSW")),
      perfTable("2021-q3", A.q321, "state", "Victoria", "Scott Morrison", { good: 42, poor: 50, net: -8 }, proofs("42 per cent of Victorian voters said it was \"good\" in the September quarter", "The number who rated him \"poor\" rose to 50 per cent from 41 per cent", "minus 8 in Victoria")),
      perfTable("2021-q3", A.q321, "state", "Victoria", "Anthony Albanese", { good: 30, poor: 47, net: -17 }, proofs("30 per cent of Victorian voters said it was \"good\" in the September quarter", "The number who said it was \"poor\" rose to 47 per cent from 44 per cent", "minus 17 in Victoria")),
      perfTable("2021-q3", A.q321, "state", "Queensland", "Scott Morrison", { good: 54, poor: 38, net: 16 }, proofs("54 per cent of Queensland voters said it was \"good\"", "The number who said it was \"poor\" fell slightly to 38 per cent", "Mr Morrison had a net positive rating of 16 percentage points")),
      perfTable("2021-q3", A.q321, "state", "Queensland", "Anthony Albanese", { good: 25, poor: 52, net: -26 }, proofs("25 per cent considered his performance to be \"good\" while 52 per cent said it was \"poor\"", "minus 26 percentage points in Queensland")),
    ],
  }),
  wave({
    id: "2022-q1", label: "2022 Jan–Mar", article: A.q122,
    dateStart: null, date: null, datePrecision: "imprecise-named-period-middle-of-january-to-days-after-2022-03-29",
    published: "2022-04-11T05:00", publishedUtc: "2022-04-10T19:00:00Z", sample: 4578, moe: 1.4,
    total: { alp: 36, lnp: 34, grn: 11, onp: 3, uap: 3, ind: 10, oth: 4 },
    provenanceNotes: [
      "The native article says middle of January to days after the federal budget on 29 March. Neither an exact start nor an exact end is asserted here.",
      "The national chart independently publishes UAP 3, Independents 10 and Others 4. These categories must not be collapsed into a derived Others residual.",
    ],
    tables: [
      pTable("2022-q1", dw("7Yrtn/2"), "all-voters", "National", { alp: 36, lnp: 34, grn: 11, onp: 3, uap: 3, ind: 10, oth: 4 }, partyRows("% primary vote Jan-Mar 2022")),
      pTable("2022-q1", dw("3bvvh/1"), "state", "NSW", { alp: 36, lnp: 36, grn: 10, onp: 1, uap: 3, ind: 10, oth: 5 }, partyRows("% primary vote Jan-Mar 2022")),
      pTable("2022-q1", dw("zdxyS/1"), "state", "Victoria", { alp: 36, lnp: 32, grn: 11, onp: 1, uap: 5, ind: 11, oth: 5 }, partyRows("% primary vote Jan-Mar 2022")),
      pTable("2022-q1", dw("0BO3r/1"), "state", "Queensland", { alp: 31, lnp: 33, grn: 14, onp: 9, uap: 3, ind: 8, oth: 2 }, partyRows("% primary vote Jan-Mar 2022")),
      pTable("2022-q1", dw("0mUx8/1"), "state", "Western Australia", { alp: 43, lnp: 33, grn: 9, onp: 5, uap: 2, ind: 8, oth: 1 }, partyRows("% primary vote Jan-Mar 2022")),
      pTable("2022-q1", dw("eeTK2/1"), "state", "South Australia", { alp: 40, lnp: 34, grn: 7, onp: 0, uap: 3, ind: 10, oth: 5 }, partyRows("% primary vote Jan-Mar 2022"), ["The source explicitly prints One Nation 0%. This is a published zero, not a null."]),
    ],
  }),
  wave({
    id: "2022-q4", label: "2022 Oct–Dec", article: A.q422,
    dateStart: "2022-10-01", date: null, datePrecision: "reporting-period-start-and-before-2022-12-09-end",
    published: "2022-12-28T04:50", publishedUtc: "2022-12-27T17:50:00Z", sample: 4608, moe: 1.4,
    total: { alp: 40, lnp: 31, grn: 12, onp: 4, uap: 2, ind: 8, oth: 3 },
    preferredPm: { alb: 53, opp: 19, oppName: "Peter Dutton", undecided: 28 },
    provenanceNotes: [
      "Final responses preceded 9 December; calendar 31 December is not a fieldwork date.",
      "Eight per cent is Independents, not Others. National GRN/ON/UAP/IND/Others are explicitly printed for the December 2022 quarter by Y96Lq in the 2023-q4 comparison article.",
    ],
    tables: [
      pTable("2022-q4", dw("Y96Lq/2"), "all-voters", "National", { alp: 40, lnp: 31, grn: 12, onp: 4, uap: 2, ind: 8, oth: 3 }, partyRows("December 2022 quarter", { evidenceArticle: "2023-q4" }), historicalTableProvenance("Historical total from the original 2023-q4 native national comparison chart.")),
      pTable("2022-q4", dw("RLTEY/2"), "state", "NSW", { alp: 39, lnp: 32, grn: 11, onp: 6, uap: 2, ind: 8, oth: 2 }, partyRows("NSW")),
      pTable("2022-q4", dw("RLTEY/2"), "state", "Victoria", { alp: 42, lnp: 29, grn: 11, onp: 3, uap: 3, ind: 9, oth: 4 }, partyRows("Victoria")),
      pTable("2022-q4", dw("RLTEY/2"), "state", "Queensland", { alp: 37, lnp: 35, grn: 12, onp: 5, uap: 2, ind: 6, oth: 3 }, partyRows("Queensland")),
      pTable("2022-q4", dw("RLTEY/2"), "state", "Western Australia", { alp: 38, lnp: 30, grn: 14, onp: 4, uap: 1, ind: 11, oth: 3 }, partyRows("WA")),
      pTable("2022-q4", dw("RLTEY/2"), "state", "South Australia", { alp: 46, lnp: 26, grn: 14, onp: 3, uap: 1, ind: 8, oth: 2 }, partyRows("SA")),
      pTable("2022-q4", dw("T1P41/1"), "other", "Marginal seats", { alp: 35, lnp: 35, grn: 13, onp: 4, uap: 2, ind: 11, oth: 2 }, partyRows("T17-19 Oct-Dec 2022 (latest)")),
      ...[
        ["all-voters", "National", 53, 19, 28, "Total"], ["gender", "Male", 55, 21, 23, "Male"], ["gender", "Female", 51, 17, 32, "Female"],
        ["age", "18–34", 59, 14, 27, "18-34 years"], ["age", "35–54", 53, 16, 31, "35-54 years"], ["age", "55+", 48, 26, 25, "55+ years"],
      ].map(([kind, group, alb, opp, undecided, sourceGroup]) => pmTable("2022-q4", dw("Yv31I/3"), kind, group, { alb, opp, undecided }, responseRows(sourceGroup))),
      ...[
        ["18–34", { alp: 42, lnp: 21, grn: 24, onp: 2, uap: 3, ind: 6, oth: 2 }, "FhZ7p/1"],
        ["35–54", { alp: 40, lnp: 27, grn: 11, onp: 5, uap: 3, ind: 9, oth: 4 }, "8a54g/1"],
        ["55+", { alp: 38, lnp: 42, grn: 3, onp: 5, uap: 1, ind: 9, oth: 2 }, "odzP1/1"],
      ].map(([group, values, id]) => pTable("2022-q4", dw(id), "age", group, values, partyRows("December 2022 quarter", { evidenceArticle: "2023-q4" }), historicalTableProvenance("Historical age cell from the original 2023-q4 comparison chart."))),
      perfTable("2022-q4", dw("FjEmR/2"), "all-voters", "National", "Anthony Albanese", { veryGood: 18, good: 41, poor: 14, veryPoor: 11, undecided: 16 }, responseRows("December 2022 quarter", { evidenceArticle: "2023-q4" }), ["Historical performance row from the 2023-q4 native comparison chart."]),
      perfTable("2022-q4", dw("QaR89/2"), "all-voters", "National", "Peter Dutton", { veryGood: 5, good: 25, poor: 19, veryPoor: 23, undecided: 29 }, responseRows("December 2022 quarter (Peter Dutton)", { evidenceArticle: "2023-q4" }), ["Historical performance row from the 2023-q4 native comparison chart."]),
    ],
  }),
  wave({
    id: "2023-q2", label: "2023 Apr–Jun", article: A.q223,
    dateStart: "2023-04-01", date: "2023-06-30",
    published: "2023-07-02T04:34", publishedUtc: "2023-07-01T18:34:00Z", sample: 4587, moe: 1.4,
    total: { alp: 41, lnp: 29, grn: 12, onp: 5, uap: 1, ind: 8, oth: 2 },
    preferredPm: { alb: 54, opp: 21, oppName: "Peter Dutton", undecided: 26 },
    tables: [
      ...Object.entries({ National: "National", NSW: "NSW", Victoria: "Victoria", Queensland: "Queensland", "Western Australia": "WA", "South Australia": "SA" }).map(([group, col]) => {
        const vals = {
          National: { alp: 41, lnp: 29, grn: 12, onp: 5, uap: 1, ind: 8, oth: 2 },
          NSW: { alp: 43, lnp: 31, grn: 9, onp: 6, uap: 1, ind: 8, oth: 2 },
          Victoria: { alp: 42, lnp: 27, grn: 13, onp: 4, uap: 2, ind: 8, oth: 3 },
          Queensland: { alp: 34, lnp: 33, grn: 14, onp: 9, uap: 2, ind: 7, oth: 2 },
          "Western Australia": { alp: 46, lnp: 29, grn: 12, onp: 3, uap: 1, ind: 7, oth: 2 },
          "South Australia": { alp: 46, lnp: 22, grn: 14, onp: 6, uap: 0, ind: 8, oth: 4 },
        }[group];
        return pTable("2023-q2", dw("r42Ey/1"), group === "National" ? "all-voters" : "state", group, vals, partyRows(col));
      }),
      pTable("2023-q2", dw("G5mrq/1"), "other", "Marginal seats", { alp: 41, lnp: 29, grn: 12, onp: 5, uap: 1, ind: 8, oth: 2 }, partyRows("Jun Quarter")),
      ...[
        ["18–34", { alp: 44, lnp: 19, grn: 23, onp: 4, uap: 2, ind: 6, oth: 2 }, "ISqRl/1"],
        ["35–54", { alp: 39, lnp: 29, grn: 11, onp: 7, uap: 2, ind: 9, oth: 3 }, "HBit5/1"],
        ["55+", { alp: 42, lnp: 37, grn: 4, onp: 5, uap: 1, ind: 9, oth: 2 }, "9uBm7/1"],
      ].map(([group, values, id]) => pTable("2023-q2", dw(id), "age", group, values, periodRows("Apr-Jun 2023"))),
      ...[
        ["all-voters", "National", 54, 21, 26, "National"], ["gender", "Male", 57, 22, 21, "Male"], ["gender", "Female", 51, 19, 30, "Female"],
        ["age", "18–34", 59, 13, 28, "18-34 years"], ["age", "35–54", 54, 20, 26, "35-54 years"], ["age", "55+", 49, 28, 23, "55+ years"],
      ].map(([kind, group, alb, opp, undecided, sourceGroup]) => pmTable("2023-q2", dw("MvgI2/2"), kind, group, { alb, opp, undecided }, responseRows(sourceGroup))),
    ],
  }),
  wave({
    id: "2023-q4", label: "2023 Oct–Dec", article: A.q423,
    dateStart: "2023-10-01", date: "2023-12-31",
    published: "2023-12-27T04:00", publishedUtc: "2023-12-26T17:00:00Z", sample: 4818, moe: null,
    total: { alp: 37, lnp: 32, grn: 12, onp: 6, uap: 1, ind: 9, oth: 3 },
    preferredPm: { alb: 43, opp: 27, oppName: "Peter Dutton", undecided: 30 },
    provenanceNotes: ["ALP 37 and the complete national minor-party cells come from Y96Lq in the original article; the prose gives only the Coalition national primary."],
    tables: [
      pTable("2023-q4", dw("Y96Lq/2"), "all-voters", "National", { alp: 37, lnp: 32, grn: 12, onp: 6, uap: 1, ind: 9, oth: 3 }, partyRows("December 2023 quarter")),
      ...Object.entries({ NSW: "NSW", Victoria: "Victoria", Queensland: "Queensland", "Western Australia": "WA", "South Australia": "SA" }).map(([group, col]) => {
        const vals = {
          NSW: { alp: 36, lnp: 34, grn: 12, onp: 5, uap: 1, ind: 9, oth: 3 }, Victoria: { alp: 38, lnp: 30, grn: 12, onp: 7, uap: 2, ind: 8, oth: 4 },
          Queensland: { alp: 33, lnp: 35, grn: 12, onp: 8, uap: 1, ind: 8, oth: 2 }, "Western Australia": { alp: 34, lnp: 37, grn: 13, onp: 2, uap: 2, ind: 9, oth: 3 },
          "South Australia": { alp: 43, lnp: 24, grn: 11, onp: 7, uap: 2, ind: 7, oth: 6 },
        }[group];
        return pTable("2023-q4", dw("R3due/1"), "state", group, vals, partyRows(col));
      }),
      ...[
        ["18–34", { alp: 38, lnp: 22, grn: 24, onp: 4, uap: 2, ind: 7, oth: 3 }, "FhZ7p/1"],
        ["35–54", { alp: 34, lnp: 32, grn: 11, onp: 7, uap: 1, ind: 11, oth: 4 }, "8a54g/1"],
        ["55+", { alp: 38, lnp: 40, grn: 3, onp: 6, uap: 1, ind: 9, oth: 3 }, "odzP1/1"],
      ].map(([group, values, id]) => pTable("2023-q4", dw(id), "age", group, values, partyRows("December 2023 quarter"))),
      ...[
        ["all-voters", "National", 43, 27, 30, "National"], ["gender", "Male", 44, 28, 27, "Male"], ["gender", "Female", 42, 25, 33, "Female"],
        ["age", "18–34", 46, 19, 34, "18-34 years"], ["age", "35–54", 44, 24, 33, "35-54 years"], ["age", "55+", 40, 35, 25, "55+ years"],
      ].map(([kind, group, alb, opp, undecided, sourceGroup]) => pmTable("2023-q4", dw("4Q9xZ/1"), kind, group, { alb, opp, undecided }, groupRows(sourceGroup))),
      pmTable("2023-q4", A.q423, "state", "Queensland", { alb: 39, opp: 32 }, proofs("where 39 per cent prefer Albanese and 32 per cent name Dutton")),
      perfTable("2023-q4", dw("FjEmR/2"), "all-voters", "National", "Anthony Albanese", { veryGood: 9, good: 31, poor: 21, veryPoor: 25, undecided: 15 }, responseRows("December 2023 quarter")),
      perfTable("2023-q4", dw("QaR89/2"), "all-voters", "National", "Peter Dutton", { veryGood: 8, good: 25, poor: 18, veryPoor: 24, undecided: 25 }, responseRows("December 2023 quarter (Peter Dutton)")),
      perfTable("2023-q4", A.q423, "gender", "Male", "Anthony Albanese", { good: 40, poor: 49, net: -9 }, proofs("40 per cent of men considered Albanese's performance to be good and 49 per cent said it was poor, resulting in a net rating of minus 9 percentage points")),
      perfTable("2023-q4", A.q423, "gender", "Female", "Anthony Albanese", { good: 39, poor: 42, net: -3 }, proofs("Among women, however, 39 per cent considered his performance to be good and 42 per cent thought it was poor, resulting in a net rating of minus 3 per cent")),
      perfTable("2023-q4", A.q423, "gender", "Male", "Peter Dutton", { good: 36, poor: 45, net: -9 }, proofs("Thirty-six per cent of men said Dutton's performance was good and 45 per cent said it was poor, generating a net rating of minus 9 per cent")),
      perfTable("2023-q4", A.q423, "gender", "Female", "Peter Dutton", { good: 31, poor: 39, net: -8 }, proofs("Among women, 31 per cent said his performance was good and 39 per cent said it was poor, resulting in a net rating of minus 8 per cent")),
    ],
  }),
  wave({
    id: "2024-q2", label: "2024 Feb–Apr", article: A.q224,
    dateStart: "2024-02-01", date: "2024-04-30",
    published: "2024-05-07T04:00", publishedUtc: "2024-05-06T18:00:00Z", sample: 4614, moe: null,
    total: { alp: 32, lnp: 36 }, preferredPm: { alb: 40, opp: 31, oppName: "Peter Dutton" },
    provenanceNotes: ["The publisher calls this its February–April quarter. d9eKF is a marginal-seat table, not a national table; its cells must never be used to complete the national nulls."],
    tables: [
      ...[
        ["NSW", { alp: 32, lnp: 36, grn: 11, onp: 5, uap: 1, ind: 11, oth: 3 }, "kd0aQ/1"], ["Victoria", { alp: 33, lnp: 34, grn: 12, onp: 5, uap: 3, ind: 10, oth: 4 }, "naLRZ/2"],
        ["Queensland", { alp: 29, lnp: 40, grn: 12, onp: 9, uap: 2, ind: 7, oth: 2 }, "k8PKK/2"], ["Western Australia", { alp: 32, lnp: 35, grn: 13, onp: 6, uap: 1, ind: 10, oth: 4 }, "CrFGp/2"],
        ["South Australia", { alp: 34, lnp: 32, grn: 17, onp: 3, uap: 0, ind: 11, oth: 1 }, "T0wyb/1"],
      ].map(([group, values, id]) => pTable("2024-q2", dw(id), "state", group, values, partyRows("Feb-Apr 2024"))),
      ...[
        ["18–34", { alp: 35, lnp: 24, grn: 21, onp: 4, uap: 3, ind: 8, oth: 3 }, "yfMPj/2"],
        ["35–54", { alp: 31, lnp: 34, grn: 14, onp: 7, uap: 1, ind: 10, oth: 3 }, "DTow9/2"],
        ["55+", { alp: 30, lnp: 46, grn: 4, onp: 5, uap: 0, ind: 12, oth: 2 }, "a1maH/2"],
      ].map(([group, values, id]) => pTable("2024-q2", dw(id), "age", group, values, partyRows("Feb-Apr 2024"))),
      pTable("2024-q2", dw("d9eKF/4"), "other", "Marginal seats", { alp: 29, lnp: 38, grn: 13, onp: 5, uap: 1, ind: 10, oth: 3 }, partyRows("Feb-Apr 2024")),
      pTable("2024-q2", dw("o0KBr/3"), "gender", "Male", { alp: 31, lnp: 39 }, partyRows("Feb-Apr 2024", { responseLabels: { alp: "Men Labor", lnp: "Men Coalition" } }), ["Only ALP and Coalition were published in this gender chart."]),
      pTable("2024-q2", dw("o0KBr/3"), "gender", "Female", { alp: 33, lnp: 33 }, partyRows("Feb-Apr 2024", { responseLabels: { alp: "Women Labor", lnp: "Women Coalition" } }), ["Only ALP and Coalition were published in this gender chart."]),
      pmTable("2024-q2", A.q224, "state", "Queensland", { alb: 34, opp: 40 }, proofs("he is now the preferred prime minister by a margin of 40 to 34 per cent")),
    ],
  }),
  wave({
    id: "2024-q3", label: "2024 Jul–Sep", article: A.q324,
    dateStart: "2024-07-01", date: "2024-09-30",
    published: "2024-09-22T18:00", publishedUtc: "2024-09-22T08:00:00Z", sample: 4620, moe: 1.4,
    total: { alp: 28, lnp: 37, grn: 13, onp: 6, uap: 1, ind: 11, oth: 3 },
    preferredPm: { alb: 35, opp: 35, oppName: "Peter Dutton", undecided: 30 },
    provenanceNotes: ["National Coalition is 37 in the original J0t6V table. The prose's Coalition 35 is Western Australia, not the national total."],
    tables: [
      pTable("2024-q3", dw("J0t6V/2"), "all-voters", "National", { alp: 28, lnp: 37, grn: 13, onp: 6, uap: 1, ind: 11, oth: 3 }, partyRows("September 2024 quarter")),
      ...Object.entries({ NSW: "NSW", Victoria: "Victoria", Queensland: "Queensland", "Western Australia": "WA", "South Australia": "SA" }).map(([group, col]) => {
        const vals = {
          NSW: { alp: 29, lnp: 38, grn: 12, onp: 5, uap: 1, ind: 11, oth: 3 }, Victoria: { alp: 30, lnp: 35, grn: 14, onp: 5, uap: 2, ind: 12, oth: 3 },
          Queensland: { alp: 25, lnp: 42, grn: 11, onp: 9, uap: 2, ind: 10, oth: 2 }, "Western Australia": { alp: 29, lnp: 35, grn: 16, onp: 5, uap: 1, ind: 11, oth: 3 },
          "South Australia": { alp: 28, lnp: 36, grn: 14, onp: 6, uap: 2, ind: 8, oth: 5 },
        }[group];
        return pTable("2024-q3", dw("RvXKw/1"), "state", group, vals, partyRows(col));
      }),
      ...[
        ["all-voters", "National", 35, 35, 30, "National"], ["gender", "Male", 36, 40, 25, "Male"], ["gender", "Female", 34, 30, 36, "Female"],
        ["age", "18–34", 40, 25, 35, "18-34 years"], ["age", "35–54", 35, 30, 35, "35-54 years"], ["age", "55+", 31, 46, 23, "55+ years"],
      ].map(([kind, group, alb, opp, undecided, sourceGroup]) => pmTable("2024-q3", dw("FtOxT/1"), kind, group, { alb, opp, undecided }, groupRows(sourceGroup))),
      pmTable("2024-q3", A.q324, "state", "NSW", { alb: 36, opp: 34 }, proofs("36 to 34 per cent in NSW")),
      pmTable("2024-q3", A.q324, "state", "Victoria", { alb: 39, opp: 33 }, proofs("39 to 33 per cent in Victoria")),
      pmTable("2024-q3", A.q324, "state", "Queensland", { alb: 29, opp: 40 }, proofs("he leads as preferred prime minister by 40 to 29 per cent")),
    ],
  }),
  wave({
    id: "2024-q4", label: "2024 Oct–Dec (chart labelled Oct–Nov)", article: A.q424,
    dateStart: "2024-10-01", date: null, datePrecision: "conflicting-named-period-article-oct-to-dec-chart-oct-to-nov",
    published: "2024-12-30T05:00", publishedUtc: "2024-12-29T18:00:00Z", sample: 4831, moe: 1.4,
    total: { alp: 29, lnp: 38, grn: 12, onp: 6, ind: 11, oth: 4 },
    preferredPm: { alb: 37, opp: 36, oppName: "Peter Dutton", undecided: 28 },
    provenanceNotes: [
      "The prose says responses from October to December 2024, while both native charts label their items October-November 2024. Do not silently select either as an exact end date.",
      "lk9W8 publishes no United Australia row; uap remains null rather than being folded into Others or inferred from arithmetic.",
    ],
    tables: [
      pTable("2024-q4", dw("lk9W8/3"), "all-voters", "National", { alp: 29, lnp: 38, grn: 12, onp: 6, ind: 11, oth: 4 }, partyRows("National"), ["Source item is labelled October-November 2024 while the article prose says October-December."]),
      ...Object.entries({ NSW: "NSW", Victoria: "Victoria", Queensland: "Queensland", "Western Australia": "WA", "South Australia": "SA" }).map(([group, col]) => {
        const vals = {
          NSW: { alp: 29, lnp: 38, grn: 11, onp: 7, ind: 11, oth: 3 }, Victoria: { alp: 29, lnp: 38, grn: 13, onp: 4, ind: 10, oth: 5 },
          Queensland: { alp: 26, lnp: 41, grn: 11, onp: 7, ind: 10, oth: 5 }, "Western Australia": { alp: 30, lnp: 37, grn: 12, onp: 5, ind: 10, oth: 6 },
          "South Australia": { alp: 27, lnp: 34, grn: 12, onp: 8, ind: 16, oth: 3 },
        }[group];
        return pTable("2024-q4", dw("lk9W8/3"), "state", group, vals, partyRows(col), ["Same October-November chart-label conflict as the national table."]);
      }),
      ...[["National", "all-voters", 37, 36, 28], ["NSW", "state", 38, 36, 26], ["Victoria", "state", 36, 34, 30], ["Queensland", "state", 35, 38, 27], ["Western Australia", "state", 34, 36, 30], ["South Australia", "state", 33, 37, 30]]
        .map(([group, kind, alb, opp, undecided]) => pmTable("2024-q4", dw("qnaL5/2"), kind, group, { alb, opp, undecided }, responseRows(group === "Western Australia" ? "WA" : group === "South Australia" ? "SA" : group), ["Same October-November chart-label conflict."])),
    ],
  }),
  wave({
    id: "2025-q3", label: "2025 Jul–Sep", article: A.q325,
    dateStart: "2025-07-01", date: "2025-09-30",
    published: "2025-09-27T05:11", publishedUtc: "2025-09-26T19:11:00Z", sample: 5911, moe: 1.3,
    total: { alp: 36, lnp: 28, grn: 12, onp: 10, ind: 8, oth: 7 },
    provenanceNotes: ["The article discusses Ley's preferred-PM standing but publishes no exact Albanese–Ley preferred-PM figures. All preferred-PM cells, including undecided, remain null."],
    tables: [
      ...[
        ["National", "all-voters", { alp: 36, lnp: 28, grn: 12, onp: 10, ind: 8, oth: 7 }, "National"],
        ["NSW", "state", { alp: 36, lnp: 30, grn: 11, onp: 11, ind: 7, oth: 5 }, "NSW"],
        ["Victoria", "state", { alp: 35, lnp: 29, grn: 13, onp: 8, ind: 6, oth: 8 }, "Victoria"],
        ["Queensland", "state", { alp: 35, lnp: 29, grn: 10, onp: 10, ind: 9, oth: 6 }, "Queensland"],
      ].map(([group, kind, values, col]) => pTable("2025-q3", dw("3d5gS/1"), kind, group, values, partyRows(col), ["The native table contains only National, NSW, Victoria and Queensland."])),
      pTable("2025-q3", A.q325, "gender", "Female", { alp: 35, lnp: 26 }, proofs("Labor's improved from 32 to 35 per cent", "has overseen a decline in the party's primary vote among women from 31 per cent to 26 per cent")),
      pTable("2025-q3", A.q325, "other", "Inner city", { grn: 12 }, proofs("its support in former inner-city strongholds has slipped 4 percentage points from 16 to 12 per cent")),
      ...[["National", "all-voters", 39, 30, 31, "National"], ["Trade qualification", "other", 35, 31, 35, "Trade qualification"], ["Higher education", "other", 49, 27, 24, "Higher education"], ["Lower income", "income", 34, 32, 33, "Lower income"], ["Middle income", "income", 39, 30, 31, "Middle income"], ["Higher income", "income", 44, 30, 26, "Higher income"]]
        .map(([group, kind, good, poor, undecided, sourceGroup]) => perfTable("2025-q3", dw("IkgKj/1"), kind, group, "Sussan Ley", { good, poor, undecided }, responseRows(sourceGroup))),
    ],
  }),
  wave({
    id: "2026-q1", label: "2026 Jan–Mar (year review)", kind: "year-review-quarter", article: A.q426,
    dateStart: "2026-01-01", date: "2026-03-31",
    published: "2026-12-28T05:00", publishedUtc: "2026-12-27T18:00:00Z", sample: 5400, moe: 1.3,
    total: { lnp: 23 }, preferredPm: { opp: 31, oppName: "Angus Taylor" },
    provenanceNotes: ["Taylor was printed as four points behind Albanese. Albanese 35 would be arithmetic, not an explicitly published figure, so alb stays null."],
    tables: [
      pTable("2026-q1", A.q426, "gender", "Male", { alp: 31, lnp: 25 }, proofs("support for the ALP among men falling to 31 per cent in the March quarter of this year", "Male Coalition voters have remained steady on 25 per cent throughout the year")),
      pTable("2026-q1", A.q426, "gender", "Female", { lnp: 22 }, proofs("the figure had plunged to 22 per cent in the March 2026 quarter")),
      pTable("2026-q1", A.q426, "age", "55+", { onp: 28, lnp: 29 }, proofs("One Nation began the year with a 28 per cent primary vote among over 55s, one percentage point behind the Coalition on 29 per cent")),
    ],
  }),
  wave({
    id: "2026-q2", label: "2026 Apr–Jun (year review)", kind: "year-review-quarter", article: A.q426,
    dateStart: "2026-04-01", date: "2026-06-30",
    published: "2026-12-28T05:00", publishedUtc: "2026-12-27T18:00:00Z", sample: 5400, moe: 1.3,
    preferredPm: { alb: 32, opp: 33, oppName: "Angus Taylor", undecided: 36 },
    provenanceNotes: ["No quarter primary figures or Hanson preferred-PM cell were printed for Apr–Jun. The rolling analysis's Apr–May block is separate and must not be renamed Apr–Jun."],
    tables: [],
  }),
  wave({
    id: "2026-q3", label: "2026 Jul–Sep (year review)", kind: "year-review-quarter", article: A.q426,
    dateStart: "2026-07-01", date: "2026-09-30",
    published: "2026-12-28T05:00", publishedUtc: "2026-12-27T18:00:00Z", sample: 6750, moe: 1.2,
    preferredPm: { opp: 20, oppName: "Angus Taylor", han: 26 },
    provenanceNotes: ["Only Taylor 20 and Hanson 26 were explicitly published for this quarter. Albanese's cell is not recoverable by subtraction or interpolation."],
    tables: [],
  }),
  wave({
    id: "2026-q4", label: "2026 Oct–Dec", article: A.q426,
    dateStart: "2026-10-06", date: "2026-12-05", datePrecision: "exact-component-fieldwork-days-confirmed-by-three-native-monthly-articles",
    published: "2026-12-28T05:00", publishedUtc: "2026-12-27T18:00:00Z", sample: 6750, moe: 1.2,
    total: { alp: 27, lnp: 24, onp: 25 }, preferredPm: { alb: 30, opp: 24, oppName: "Angus Taylor" },
    provenanceNotes: [
      "Hanson preferred-PM: 'One in four Australians want her to be prime minister'. This is deliberately han=null, not han=25, because the review supplies no exact integer for Q4.",
      "Higher-income Greens conflict: native bRo6W table says 14%; article prose says 4%. The native chart reading is retained and the conflict is exposed rather than silently reconciled.",
      "Only the three component monthly fieldwork windows establish exact dates for this release. The December component's article does not print its sample; no 2250 is inferred from totals, MoE or residuals.",
    ],
    parts: [
      { id: "2026-10", label: "October 2026 component", article: A.oct26, dateStart: "2026-10-06", date: "2026-10-10", datePrecision: "exact-days-tuesday-to-saturday-before-publication", sample: 2250, published: "2026-10-11T18:00", publishedUtc: "2026-10-11T07:00:00Z" },
      { id: "2026-11", label: "November 2026 component", article: A.nov26, dateStart: "2026-11-02", date: "2026-11-07", datePrecision: "exact-days-explicit-in-article", sample: 2250, published: "2026-11-08T18:00", publishedUtc: "2026-11-08T07:00:00Z" },
      { id: "2026-12", label: "December 2026 component", article: A.dec26, dateStart: "2026-12-01", date: "2026-12-05", datePrecision: "exact-days-explicit-in-article", sample: null, published: "2026-12-07T05:00", publishedUtc: "2026-12-06T18:00:00Z" },
    ],
    tables: [
      ...[
        ["gender", "Male", { alp: 27, lnp: 25, grn: 12, onp: 26, ind: 6, oth: 4 }, "Tg93r/2", "Male"],
        ["gender", "Female", { alp: 27, lnp: 22, grn: 13, onp: 25, ind: 6, oth: 6 }, "Tg93r/2", "Female"],
        ["age", "18–34", { alp: 33, lnp: 17, grn: 24, onp: 16, ind: 5, oth: 6 }, "ULy5H/1", "18-34 years"],
        ["age", "35–54", { alp: 28, lnp: 22, grn: 12, onp: 27, ind: 6, oth: 6 }, "ULy5H/1", "35-54 years"],
        ["age", "55+", { alp: 23, lnp: 30, grn: 5, onp: 32, ind: 7, oth: 4 }, "ULy5H/1", "55+ years"],
        ["income", "Lower income", { alp: 25, lnp: 24, grn: 10, onp: 27, ind: 7, oth: 6 }, "bRo6W/1", "Lower income"],
        ["income", "Middle income", { alp: 28, lnp: 22, grn: 13, onp: 27, ind: 6, oth: 4 }, "bRo6W/1", "Middle income"],
        ["income", "Higher income", { alp: 31, lnp: 24, grn: 14, onp: 21, ind: 5, oth: 4 }, "bRo6W/1", "Higher income"],
      ].map(([kind, group, values, id, col]) => pTable("2026-q4", dw(id), kind, group, values, partyRows(col), group === "Higher income" ? ["Native chart GRN=14 conflicts with article prose GRN=4; chart value retained, conflict not erased."] : [])),
      pTable("2026-q4", A.q426, "state", "Queensland", { alp: 28, lnp: 21, onp: 27 }, proofs("recording a 28 per cent primary vote. That's one point ahead of One Nation (27 per cent) by year's end, while the Liberal National Party trails on 21 per cent")),
      pTable("2026-q4", A.q426, "state", "Victoria", { alp: 25, lnp: 28, onp: 25 }, proofs("the federal Coalition is leading with a primary vote of 28 per cent, ahead of Labor (25 per cent) and One Nation (25 per cent)")),
      pTable("2026-q4", A.q426, "state", "NSW", { alp: 28, lnp: 23, onp: 27 }, proofs("where federal Labor (28 per cent) is neck and neck with One Nation (27 per cent) and well ahead of the Coalition (23 per cent)")),
      pTable("2026-q4", A.q426, "other", "Suburban", { alp: 24, lnp: 26, onp: 26 }, proofs("Labor's support has fallen dramatically in the suburbs from 31 per cent to 24 per cent in just one year", "Support for the Coalition rose two percentage points to 26 per cent over the year and One Nation's support grew to 26 per cent")),
      pTable("2026-q4", A.q426, "other", "Inner city", { alp: 31 }, proofs("support for Labor has barely shifted in 2026, falling two points from 33 to 31 per cent")),
      pTable("2026-q4", A.q426, "other", "Rural and regional", { alp: 30, lnp: 22 }, proofs("Support for Labor in rural and regional areas has barely moved, sitting at 30 per cent. The Coalition's support has also barely shifted in these areas, ending the year on 22 per cent each")),
    ],
  }),
];

const gapLabels = [
  ["2021-q4", "2021 Oct–Dec"], ["2022-q2", "2022 Apr–Jun"], ["2022-q3", "2022 Jul–Sep"],
  ["2023-q1", "2023 Jan–Mar"], ["2023-q3", "2023 Jul–Sep"], ["2024-q2-calendar", "2024 Apr–Jun"],
  ["2025-q1", "2025 Jan–Mar"], ["2025-q2", "2025 Apr–Jun"], ["2025-q4", "2025 Oct–Dec"],
];
const noStandaloneArticle = gapLabels.map(([id, label]) => ({
  id, label, kind: "source-gap",
  periodStart: `${id.slice(0, 4)}-${id.includes("q1") ? "01" : id.includes("q2") ? "04" : id.includes("q3") ? "07" : "10"}-01`,
  periodEnd: null,
  note: id === "2024-q2-calendar"
    ? "No standalone Apr–Jun aggregate. The 2024 Feb–Apr release remains a separately named non-calendar period."
    : "No standalone quarterly aggregate source is catalogued for this period; do not create a poll wave from monthly or rolling-analysis figures.",
  includeInPollRows: false,
}));

const ROLLING_PERIODS = [
  ["2025-election", "Election 2025", "Election 2025"],
  ["2025-q3", "July–September 2025", "July-Spetember 2025"],
  ["2025-q4", "October–December 2025", "October-December 2025"],
  ["2026-q1", "January–March 2026", "January-March 2026"],
  ["2026-apr-may", "April–May 2026", "April-May 2026"],
];
const rollingValues = {
  men: [7, 10, 12, 22, 22], women: [6, 9, 14, 22, 24],
  "18-34": [4, 7, 8, 13, 15], "35-54": [7, 11, 14, 23, 22], "55+": [7, 11, 17, 28, 31],
  inner: [2, 7, 12, 16, 18], suburban: [7, 9, 12, 22, 24], regional: [8, 10, 15, 26, 25], rural: [9, 13, 15, 27, 27],
  lower: [6, 12, 16, 26, 29], middle: [10, 12, 13, 21, 24], higher: [4, 7, 11, 20, 19],
};
function rollingTables() {
  const specs = [
    ["BKsxW/4", "gender", [["Men", "men"], ["Women", "women"]]],
    ["ah4lz/2", "age", [["18–34", "18-34"], ["35–54", "35-54"], ["55+", "55+"]]],
    ["8dvWZ/2", "other", [["Inner City", "inner"], ["Suburban", "suburban"], ["Regional", "regional"], ["Rural", "rural"]]],
    ["VdZUx/2", "income", [["Lower income", "lower"], ["Middle income", "middle"], ["Higher income", "higher"]]],
  ];
  const out = [];
  for (const [id, kind, groups] of specs) {
    for (const [group, key] of groups) {
      ROLLING_PERIODS.forEach(([block, label, sourcePeriod], i) => {
        const nativeGroup = kind === "age" ? group.replace("–", "-") + " years" : group;
        out.push(reading(`2026-rolling:${block}`, dw(id), kind, group, "primary", primary({ onp: rollingValues[key][i] }),
          { ...periodRows(sourcePeriod, { sourceGroup: nativeGroup }), block }, [`Rolling-analysis block: ${label}. One Nation only; other parties were not printed in this chart.`], { block }));
      });
    }
  }
  out.push(
    pTable("2026-rolling:2026-apr-may", A.rolling, "age", "55+", { alp: 24, lnp: 29 }, { ...proofs("support for the government falling 8 percentage points to 24 per cent and 11 percentage points to 29 per cent for the Coalition"), block: "2026-apr-may" }, ["Apr–May prose block; not Apr–Jun."], { block: "2026-apr-may" }),
    pTable("2026-rolling:2026-apr-may", A.rolling, "other", "Higher education", { onp: 15 }, { ...proofs("people with a higher education who now say they support One Nation has grown from 2 per cent to 15 per cent"), block: "2026-apr-may" }, ["Apr–May prose block; not Apr–Jun."], { block: "2026-apr-may" }),
    pTable("2026-rolling:2026-apr-may", A.rolling, "other", "High-school education", { onp: 26 }, { ...proofs("among people with a high school education support has risen from 8 to 26 per cent"), block: "2026-apr-may" }, ["Apr–May prose block; not Apr–Jun."], { block: "2026-apr-may" }),
    pTable("2026-rolling:2026-apr-may", A.rolling, "other", "Trade qualification", { onp: 28 }, { ...proofs("from 8 to 28 per cent for people with a trade qualification"), block: "2026-apr-may" }, ["Apr–May prose block; not Apr–Jun."], { block: "2026-apr-may" }),
    pTable("2026-rolling:2026-apr-may", A.rolling, "other", "Retired", { onp: 29 }, { ...proofs("Almost one in three retirees, 29 per cent, now support One Nation"), block: "2026-apr-may" }, ["Apr–May prose block; not Apr–Jun."], { block: "2026-apr-may" }),
    pTable("2026-rolling:2026-apr-may", A.rolling, "other", "Unemployed", { onp: 22 }, { ...proofs("22 per cent of both unemployed and employed people back the party"), block: "2026-apr-may" }, ["Apr–May prose block; not Apr–Jun."], { block: "2026-apr-may" }),
    pTable("2026-rolling:2026-apr-may", A.rolling, "other", "Employed", { onp: 22 }, { ...proofs("22 per cent of both unemployed and employed people back the party"), block: "2026-apr-may" }, ["Apr–May prose block; not Apr–Jun."], { block: "2026-apr-may" }),
  );
  return out;
}

const rollingAnalysis = {
  id: "2026-rolling-may-2025-to-may-2026",
  label: "Resolve rolling analysis, May 2025–May 2026",
  kind: "rolling-analysis",
  article: A.rolling,
  published: "2026-06-04T04:00", publishedUtc: "2026-06-03T18:00:00Z",
  sample: null, moe: null,
  sampleApprox: 5400, moeApprox: 1.3,
  datePrecision: "named-blocks-not-exact-quarterly-fieldwork",
  provenanceNotes: [
    "The article says 'about 5400 people' and 'about 1.3 per cent' per block. Those are approximate descriptive values, not exact sample/margin facts.",
    "The final block is April–May 2026, not April–June 2026. Rolling-analysis tables never join the fourteen quarterly releases.",
    "No standalone-article gap is filled by these blocks.",
  ],
  tables: rollingTables(),
  latestMonthlyContext: {
    label: "Most recent monthly Resolve poll, not a quarterly pooled result",
    notQuarterly: true,
    total: primary({ alp: 28, lnp: 23, onp: 24 }),
    note: "Explicitly contextual to the June rolling-analysis article; no fieldwork date or quarterly sample is assigned.",
  },
};

const PART_PROOFS = {
  "2026-10": [
    "a majority of the 2250 voters Resolve Political Monitor surveyed from Tuesday to Saturday of last week",
    "October 11, 2026 — 6:00pm",
  ],
  "2026-11": ["The survey of 2250 voters was conducted by Resolve Political Monitor from November 2 to 7"],
  "2026-12": ["The Resolve Political Monitor poll, conducted for this masthead from December 1-5, had a margin of error of plus or minus 2.1 per cent."],
};

export const CATALOGUE = {
  waves,
  historicalWaves: waves.filter((w) => Number(w.id.slice(0, 4)) <= 2025),
  noStandaloneArticle,
  rollingAnalysis,
};

export class CatalogueSourceError extends Error {
  constructor(message) { super(message); this.name = "CatalogueSourceError"; }
}
const sourceAssert = (ok, message) => { if (!ok) throw new CatalogueSourceError(message); };

function htmlText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&")
    .replace(/&rsquo;|&lsquo;/gi, "'").replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/&emdash;|&mdash;/gi, "—").replace(/&ndash;/gi, "–")
    .replace(/\s+/g, " ").trim();
}

function parseLine(line, delimiter) {
  const cells = [];
  let cell = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { cells.push(cell); cell = ""; }
    else cell += ch;
  }
  cells.push(cell);
  return cells.map((v) => htmlText(v));
}

// Retain blank headers/cells and hierarchical section labels. Datawrapper charts
// have both party-by-group and period-by-party transpositions; normalising them
// to exact native cell lookups avoids an opinionated reshape during verification.
function parseMatrix(text) {
  const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim());
  sourceAssert(lines.length >= 2, "Native table has fewer than two rows");
  const delimiter = (lines[0].match(/\t/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? "\t" : ",";
  const raw = lines.map((line) => parseLine(line, delimiter));
  return { headers: raw[0], rows: raw.slice(1) };
}

function embeddedChartData(html) {
  const match = /window\.__DW_SVELTE_PROPS__\s*=\s*JSON\.parse\("((?:\\.|[^"\\])*)"\)/s.exec(html);
  sourceAssert(match, "smruG embedded Datawrapper JSON is missing");
  const props = JSON.parse(JSON.parse(`"${match[1]}"`));
  sourceAssert(typeof props.data?.chartData === "string", "smruG chartData is missing");
  return props.data.chartData;
}

function tableCell(matrix, rowName, columnName) {
  let section = "";
  for (const row of matrix.rows) {
    const nonEmpty = row.map((v) => v.trim()).filter(Boolean);
    if (nonEmpty.length === 1 && row[0].trim() === nonEmpty[0]) {
      section = nonEmpty[0];
      continue;
    }
    const name = section ? `${section}|${row[0].trim()}` : row[0].trim();
    if (name === rowName) {
      const index = matrix.headers.findIndex((h) => h.trim() === columnName);
      sourceAssert(index >= 0, `Native column '${columnName}' missing from row '${rowName}'`);
      sourceAssert((row[index] ?? "").trim() !== "", `Native cell '${rowName}' / '${columnName}' is blank`);
      return row[index].trim();
    }
  }
  const rows = matrix.rows.map((r) => r[0].trim()).join(" | ");
  throw new CatalogueSourceError(`Native row '${rowName}' not found while reading column '${columnName}'. Available rows: ${rows}`);
}

const RESPONSE_LABELS = {
  alp: "Labor Party", lnp: "Liberal-National Coalition", grn: "Green", onp: "One Nation", uap: "United Australia", ind: "Independents", oth: "Others",
  alb: "Anthony Albanese", han: "Pauline Hanson", undecided: "Undecided",
  veryGood: "Very good", good: "Good", totalGood: "TOTAL GOOD", poor: "Poor", veryPoor: "Very poor", totalPoor: "TOTAL POOR", net: "Net (Good - Poor)",
};
const ALIASES = {
  grn: ["Green", "Greens"],
  ind: ["Independents", "independents"],
  opp: ["Peter Dutton", "Scott Morrison", "Angus Taylor"],
};
function locator(table, key) {
  const n = table.native;
  const labels = { ...RESPONSE_LABELS, ...(n.responseLabels ?? {}) };
  const label = n[`${key}NativeLabel`] ?? labels[key];
  let row, column;
  if (n.layout === "party-rows") { row = label; column = n.sourceGroup; }
  else if (n.layout === "period-rows") { row = n.sourcePeriod; column = n.sourceGroup ?? label; }
  else if (n.layout === "response-rows") { row = n.oppName && key === "opp" ? n.oppName : label; column = n.sourceGroup; }
  else if (n.layout === "group-rows") { row = n.sourceGroup; column = n.oppName && key === "opp" ? n.oppName : label; }
  else if (n.layout === "section-period-rows") { row = `${n.section}|${n.sourcePeriod}`; column = n.sourceGroup ?? label; }
  else if (n.layout === "section-party-period-columns") { row = `${label}|${n.sourceGroup}`; column = n.sourcePeriod; }
  else throw new CatalogueSourceError(`Unsupported native layout '${n.layout}' for ${table.id}`);
  if (n.section && n.layout === "period-rows") row = `${n.section}|${row}`;
  return { row, column };
}

function nativeNumber(cell, context) {
  const m = /^(-?\d+(?:\.\d+)?)%?$/.exec(cell.replace(/−/g, "-").trim());
  sourceAssert(m, `${context}: malformed native numeric cell '${cell}'`);
  return Number(m[1]);
}

async function readNativeTable(source, fetched) {
  const text = fetched.get(source);
  sourceAssert(text != null, `${source}: source was not fetched`);
  if (source.endsWith("/")) return parseMatrix(embeddedChartData(text));
  return parseMatrix(text);
}

function verifyProofs(phrases, articleText, context) {
  for (const phrase of phrases) sourceAssert(articleText.includes(phrase), `${context}: native article sentence/figure missing: ${phrase}`);
}

function verifyTable(table, tables, articles, linkedSources) {
  const n = table.native;
  if (n.layout === "proofs") {
    const articleId = n.evidenceArticle ?? table.id.split(":")[0];
    verifyProofs(n.phrases, articles.get(articleId).text, table.id);
    return 1;
  }
  const linked = linkedSources.get(n.evidenceArticle ?? table.id.split(":")[0]) ?? new Set();
  sourceAssert(linked.has(table.source), `${table.id}: chart is not linked by ${n.evidenceArticle ?? "its release"} article/config evidence`);
  const matrix = tables.get(table.source);
  sourceAssert(matrix, `${table.id}: no parsed source for ${table.source}`);
  for (const [key, value] of Object.entries(table.responses)) {
    if (value === null) continue;
    const { row, column } = locator(table, key);
    let alternatives = ALIASES[key] ?? [];
    let got = null;
    try { got = tableCell(matrix, row, column); }
    catch (error) {
      let matched = false;
      for (const alias of alternatives) {
        try {
          const alt = locator({ ...table, native: { ...n, responseLabels: { ...(n.responseLabels ?? {}), [key]: alias } } }, key);
          got = tableCell(matrix, alt.row, alt.column); matched = true; break;
        } catch { /* try the next source-native spelling */ }
      }
      if (!matched) throw new CatalogueSourceError(`${table.id}: ${key}: ${error.message}`);
    }
    const actual = nativeNumber(got, `${table.id}:${key}`);
    sourceAssert(actual === value, `${table.id}: ${key} catalogue ${value} != native ${actual} at ${table.source} (${row} / ${column})`);
  }
  return Object.values(table.responses).filter((v) => v !== null).length;
}

function allTables() { return [...CATALOGUE.waves.flatMap((w) => w.tables), ...CATALOGUE.rollingAnalysis.tables]; }

/**
 * Re-read and verify all native sources. fetchText is injected so the exact
 * same deterministic verifier runs on offline fakes and on native HTTP reads.
 * A string or a Response-like/text-bearing result is accepted. No file writes.
 */
export async function buildCatalogue({ fetchText } = {}) {
  sourceAssert(typeof fetchText === "function", "buildCatalogue requires { fetchText }");
  const articleIds = new Set(["2026-rolling"]);
  for (const w of CATALOGUE.waves) {
    articleIds.add(w.id);
    for (const t of w.tables) articleIds.add(t.native.evidenceArticle ?? w.id);
  }
  for (const t of CATALOGUE.rollingAnalysis.tables) articleIds.add(t.native.evidenceArticle ?? "2026-rolling");
  const articleUrls = Object.fromEntries(CATALOGUE.waves.map((w) => [w.id, w.article]));
  articleUrls["2026-rolling"] = CATALOGUE.rollingAnalysis.article;
  const urls = new Set(Object.values(articleUrls));
  for (const c of CONFIGS) urls.add(config(c.id));
  for (const t of allTables()) if (t.native.layout !== "proofs") urls.add(t.source);
  const q4 = CATALOGUE.waves.find((w) => w.id === "2026-q4");
  for (const p of q4.parts) urls.add(p.article);
  const fetched = new Map();
  const fetchOne = async (url) => {
    if (fetched.has(url)) return fetched.get(url);
    const response = await fetchText(url);
    const text = typeof response === "string" ? response : typeof response?.text === "string" ? response.text : await response?.text?.();
    sourceAssert(typeof text === "string", `${url}: fetchText did not return text`);
    fetched.set(url, text);
    return text;
  };
  // A bounded fan-out avoids one sequential 50+ request crawl during live audits.
  const pending = [...urls];
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (pending.length) await fetchOne(pending.shift());
  }));

  const articles = new Map();
  for (const id of articleIds) {
    const url = articleUrls[id];
    const html = fetched.get(url);
    const publishedUtc = /"datePublished"\s*:\s*"([^"]+)"/.exec(html)?.[1];
    const def = id === "2026-rolling" ? CATALOGUE.rollingAnalysis : CATALOGUE.waves.find((w) => w.id === id);
    sourceAssert(def, `${id}: internal article definition missing`);
    sourceAssert(publishedUtc === def.publishedUtc, `${id}: article published ${publishedUtc} != catalogue ${def.publishedUtc}`);
    articles.set(id, { url, html, text: htmlText(html), publishedUtc });
    verifyProofs(ARTICLE_PROOFS[id] ?? [], articles.get(id).text, id);
  }

  const linkedSources = new Map();
  for (const [articleId, sources] of Object.entries(DIRECT)) linkedSources.set(articleId, new Set(sources));
  for (const c of CONFIGS) {
    sourceAssert(articles.has(c.article), `${c.article}: config ${c.id} article definition missing`);
    sourceAssert(articles.get(c.article).html.includes(`configs/graphic-embed/${c.id}.json`), `${c.article}: config ${c.id} is no longer embedded`);
    const cfgText = fetched.get(config(c.id));
    let cfg;
    try { cfg = JSON.parse(cfgText); } catch { throw new CatalogueSourceError(`${c.article}: config ${c.id} is invalid JSON`); }
    const embedded = JSON.stringify(cfg.data ?? []);
    for (const source of c.sources) {
      const publicId = /dwcdn\.net\/([A-Za-z0-9]+)/.exec(source)[1];
      sourceAssert(embedded.includes(`datawrapper.dwcdn.net/${publicId}/`), `${c.article}: config ${c.id} no longer links ${publicId}`);
    }
    linkedSources.set(c.article, new Set([...(linkedSources.get(c.article) ?? []), ...c.sources]));
  }

  const matrices = new Map();
  for (const table of allTables()) {
    if (table.native.layout === "proofs" || matrices.has(table.source)) continue;
    matrices.set(table.source, await readNativeTable(table.source, fetched));
  }
  let checkedCells = 0;
  for (const table of allTables()) checkedCells += verifyTable(table, matrices, articles, linkedSources);

  for (const part of q4.parts) {
    const html = fetched.get(part.article);
    const utc = /"datePublished"\s*:\s*"([^"]+)"/.exec(html)?.[1];
    sourceAssert(utc === part.publishedUtc, `${part.id}: published ${utc} != catalogue ${part.publishedUtc}`);
    verifyProofs(PART_PROOFS[part.id], htmlText(html), part.id);
  }
  sourceAssert(q4.parts.reduce((sum, p) => sum + (p.sample ?? 0), 0) < q4.sample, "Component null semantics have been invalidly converted to a full sample sum");

  return structuredClone(CATALOGUE);
}

async function liveFetchText(url) {
  const response = await fetch(url, { headers: { "user-agent": "auspol-tracker-native-source-verifier/1.0" } });
  if (!response.ok) throw new CatalogueSourceError(`${url}: HTTP ${response.status}`);
  return response.text();
}

// Offline schema inspection by default; native network verification is opt-in.
// npm/offline tests never depend on this live-only command.
if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  try {
    const live = process.argv.includes("--live");
    const result = live ? await buildCatalogue({ fetchText: liveFetchText }) : CATALOGUE;
    console.log(`RESOLVE_CATALOGUE_STATUS ${JSON.stringify({ verifiedLive: live, waves: result.waves.length, historicalWaves: result.historicalWaves.length, noStandaloneArticle: result.noStandaloneArticle.length, rollingTables: result.rollingAnalysis.tables.length, releaseTables: result.waves.reduce((n, w) => n + w.tables.length, 0) })}`);
  } catch (error) {
    console.error(`RESOLVE_CATALOGUE_ERROR ${error.stack || error}`);
    process.exitCode = 1;
  }
}
