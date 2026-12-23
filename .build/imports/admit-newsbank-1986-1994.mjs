/* Reviewed 1986–1994 NewsBank enrichments.
 *
 * Each candidate is added to the replay's research store, then captured from
 * a retained NewsBank full-text receipt. This file has no research or network
 * discovery role. It deliberately excludes the three deferred/conflicting
 * items from the lane admission plan, and never touches Spectrum's reviewed
 * upgrade. It is safe to run repeatedly. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { writeAtomic } from "../atomic-write.mjs";
import { troveHtmlText, normaliseEvidence } from "./verify-early-gallup-evidence.mjs";

export const LANES_VERSION = 1;
export const ADMISSION_IDS = [
  "newsbank-Sydney-Morning-Herald-1988-03-12-news-11BCF379362E9330",
  "newsbank-Sydney-Morning-Herald-1990-02-09-news-11BCECE78C807C38",
  "newsbank-Sydney-Morning-Herald-1990-02-21-news-11BCECCF807468C8",
  "newsbank-Sydney-Morning-Herald-1990-02-27-news-11BCECC20C735120",
  "newsbank-Sydney-Morning-Herald-1992-12-23-news-11BCB4DD1A9CB2C8",
  "newsbank-Sydney-Morning-Herald-1992-12-28-news-11BCB4D830C92E78",
  "newsbank-Sydney-Morning-Herald-1994-08-29-news-11BCABD8D51D3E30",
];
const REPORT_FILE = ".build/historical-poll-src/research/1987-90.json";
const RESEARCH_MARKER = "Newsbank retained-text admissions, 1986–1994, lane 1";
const APPROVED_TYPES = ["saulwick-1992-vi", "morgan-1992-vi"];
const SOURCES = {
  s1988: {
    path: "sydney-morning-herald/Saulwick_SMH_1988-03-12_page-7", docref: "11BCF379362E9330", published: "1988-03-12",
    title: "COALITION WOULD HAVE WON FEDERAL ELECTION THIS MONTH, SAYS POLL - SYDNEY MORNING HERALD SAULWICK POLL",
    date: "1988-03-09", start: "1988-03-07", firm: "Saulwick",
    vi: "The Labor Party's vote in NSW has fallen dramatically in the past month, from 46 to 37 per cent and by a smaller amount in Sydney, from 44 to 39 per cent. The Liberals have risen from 34 to 36 in NSW, and from 36 to 42 per cent in Sydney. The National Party has gone from 5 to 7 per cent in NSW and its vote has remained about 2 per cent in Sydney. Labor fell from 45 to 41 per cent in Victoria while the Liberals rose from 32 to 34 per cent. In Melbourne, the ALP dropped from 45 to 41 per cent.",
    method: "Date: March 7,8,9 Sample: 1,000 voters Coverage: National Method: Telephone Question: If a Federal election for the House of Representatives were held tomorrow, for which political party would you probably vote - Labor, Liberal, National, Democrat or some other party?",
    viTable: "A month Election A year March 1988 ago July 1987 ago Labor 38 44 45.8 48 Lib/Nat 43 40 46.1 44 Liberal 35 34 34.6 34 National 8 6 11.5 10 Democrat 10 11 6 6 Other 8 5 2.1 2",
    sourceNote: "The printed national table gives ALP 38, Liberal 35 and National 8 (combined Coalition 43), Democrat 10 and Other 8, total 100. Exact fieldwork 7–9 March, n=1,000 by telephone. National Other=8 replaces the old aggregate only because the full vector is now printed. No undecided or published 2PP appears in this article; the existing primaryOnly and null 2PP remain.",
    pages: "SMH 12 March 1988 p7",
  },
  s1990: {
    path: "sydney-morning-herald/Saulwick_SMH_1990-02-09_page-4", docref: "11BCECE78C807C38", published: "1990-02-09",
    title: "GOVT AHEAD AGAIN AFTER NINE - MONTHS - SYDNEY MORNING HERALD SAULWICK - POLL",
    date: "1990-02-07", start: "1990-02-05", firm: "Saulwick",
    vi: "Labor has an approval rating of 40 per cent, up from 37 per cent in December, while support for the Liberal and National parties has slipped from 39 per cent to 37 per cent. Thirteen per cent of 1,000 people polled supported the Democrats.",
    und: "About 3 per cent of voters did not give a voting preference in this poll, so this figure was distributed according to the intended support for all the parties.",
    groups: "Compared with the poll last December, women's voting intentions have changed more than men's. Female support for the Government has gone up from 34 to 38 per cent, mainly at the expense of the Democrats (down from 17 to 12 per cent). The Government's support fell slightly from 36 to 34 per cent in Melbourne, where key marginal seats will play a vital part in the election result. The Coalition also slipped two points to 40 per cent, while the Democrats increased their support from 15 to 18 per cent. Seven per cent of voters supported other parties.",
    method: "Date: February 5 and 7 Sample: 1,000 Coverage: National Method: Telephone Question: If a Federal election for the House of Representatives was held tomorrow, for which political party would you probably vote: Labor, Liberal, National, Democrat or some other party?",
    sourceNote: "The printed national primaries are ALP 40, Coalition 37, Democrat 13, with 3% who did not give a first preference distributed according to intended party support. The Other share is not printed and incomplete party cohorts remain null; it is not derived by subtraction. Fieldwork 5 and 7 February, n=1,000 by telephone, published 9 February in the Herald. The if-60%-of-preferences passage is hypothetical, not a published 2PP.",
    pages: "SMH 9 February 1990 p4",
  },
  m1990: {
    path: "sydney-morning-herald/Polls_SMH_1990-02-21_page-4", docref: "11BCECCF807468C8", published: "1990-02-21",
    title: "POLLS INDICATE LABOR WIN - ELECTION '90",
    date: "1990-02-11", start: "1990-02-03", firm: "Morgan",
    vi: "The poll, published in today's Bulletin, showed 44 per cent of voters supported Labor, 41 per cent for the Coalition and 10 per cent for the Democrats.",
    leader: "Mr Peacock's approval rating as Opposition Leader plummeted by 6 per cent to 23 per cent in a fortnight. His disapproval rating increased from 58 to 64 per cent. Sixty-one per cent of voters nominated Mr Hawke as a better Prime Minister, a fall of 1 per cent, while 23 per cent nominated Mr Keating, a fall of 3 per cent.",
    method: "The poll was a door-to-door nationwide survey of 2,293 voters conducted over the weekends of February 3 and February 10.",
    sourceNote: "The Morgan Gallup paragraph, not the adjacent McNair Anderson paragraph, supplies ALP 44, Coalition 41 and Democrats 10. No Other share is printed, so primaryOnly is 95 with Other null rather than inferred five. Direct printed fieldwork is weekends of 3–4 and 10–11 February, n=2,293, door-to-door. This corrects the secondary rolling midpoint. A separate secondary 18 February ALP 44/Coalition 40/Other 16 lead remains unverified and unresolved, not silently selected. No published 2PP or undecided is printed.",
    pages: "SMH 21 February 1990 p4",
  },
  s1990debate: {
    path: "sydney-morning-herald/Saulwick_SMH_1990-02-27_page-8", docref: "11BCECC20C735120", published: "1990-02-27",
    title: "PM WON DEBATE: - VIEWERS - THE SYDNEY MORNING HERALD SAULWICK - POLL",
    date: "1990-02-26", start: "1990-02-26", firm: "Saulwick",
    vi: "Last night's poll also showed that 43 per cent of voters supported Labor, 40 per cent the Coalition, 12 per cent the Democrats and 5 per cent other parties. Only 6 per cent of voters failed to indicate a voting preference or to which party they were leaning. These have been distributed according to stated preferences. When the preferences of Democrats and others are distributed, the two-party preferred estimate is Labor 52.6 per cent, Coalition 47.4 per cent.",
    verdicts: "Men judged Mr Hawke much more favourably (46 per cent) than did women (36 per cent). Mr Peacock was seen to have won by more women (22 per cent) than men (17 per cent). Only 40 per cent of Coalition voters judged Mr Peacock as the winner. Seven per cent said Mr Hawke won and 45 per cent judged them equal. On the other hand, 72 per cent of Labor voters and 52 per cent of Democrat voters said Mr Hawke had won.",
    verdictOverall: "A Saulwick Herald Poll last night found that 41 per cent of voters thought Mr Hawke won the debate, 19 per cent said Mr Peacock won, while 34 per cent said the two leaders were about equal.",
    method: "Date: February 26 Sample: 1,000 Coverage: National Method: Telephone",
    sourceNote: "An independent SMH report corroborates the existing wave's national ALP43/Coalition40/Democrat12/Other5, n=1,000 telephone on 26 February, 6% undecided on decided basis, and directly published Labor 52.6/Coalition 47.4 2PP. No additional wave is filed; viewer debate-verdict groups are a separate measure.",
    pages: "SMH 27 February 1990 p8",
  },
  s1992: {
    path: "sydney-morning-herald/Saulwick_SMH_1992-12-23_page-1", docref: "11BCB4DD1A9CB2C8", published: "1992-12-23",
    title: "COALITION SURGES AS VOTERS BACK FIGHTBACK II",
    date: "1992-12-21", start: "1992-12-21", firm: "Saulwick",
    vi: "CANBERRA: The decision to relaunch Fightback appears to have achieved the Coalition's goal of arresting its alarming popularity slump, according to a special Herald Saulwick poll. The snap poll, conducted on Monday to assess voter response to Fightback Mark II, found national support for the Coalition climbed by a staggering nine percentage points over December to 48 per cent. In the same period, support for the Government fell three percentage points to 41 per cent.",
    caution: "Mr Saulwick said the respondents were tested on their national voting intentions during interviews which focused almost entirely on the recast Fightback package. While the results suggested an immediate fillip for the Coalition, the gain of nine percentage points may have been partly inflated by the context in which the questions about voting intent were asked.",
    method: "Date December 21, 1992 Sample 1,000 Coverage National Method Telephone",
    houseQuestion: "If a Federal election for the House of Representatives were held tomorrow, for which political party would you probably vote: Labor, Liberal, National, Democrat or some other party?",
    sourceNote: "The primary full article specifically calls this a special Herald Saulwick national telephone poll on 21 December, n=1,000; it is not a Quadrant poll. The existing dem=4/oth=7 continues to rest on the separate printed Herald trend table, not fabricated from this text's aggregate 6-point minor-party fall. The 7% undecided in the package question is not VI undecided. No published 2PP; primaryOnly retained. Saulwick cautioned that the context may have inflated the Coalition swing.",
    pages: "SMH 23 December 1992 p1",
  },
  m1992: {
    path: "sydney-morning-herald/Morgan_SMH_1992-12-28_page-4", docref: "11BCB4D830C92E78", published: "1992-12-28",
    title: "GOVT JUST AHEAD DESPITE FIGHTBACK SURGE",
    date: "1992-12-23", start: "1992-12-22", firm: "Morgan",
    method: "Support for the Australian Democrats, Independents and minor parties fell away dramatically, with only 2 per cent of the 1,000 electors polled by Morgan Gallup for Time magazine/Channel 7 on December 22-23 undecided.",
    vi: "In a fortnight, support jumped 4.5 percentage points to 45.5 per cent, narrowly ahead of the Government, which slipped 1 point to 44.5 per cent. On a two-party preferred basis, 51 per cent of the vote would have gone to the ALP against 49 per cent for the Coalition.",
    dem: "The Morgan Gallup poll also highlighted a fall in support for other parties, with the Democrats taking a battering. Their support fell to the lowest of the year, 2.5 per cent, down from 7 per cent mid-year.",
    outcomes: "The ALP also slumped when electors were asked who they thought would win the election. Most still thought it would, with 45 per cent to the Liberal-National parties' 41 per cent, but Labor dropped 8 points while the Coalition picked up 9 points on a similar poll taken 10 days previously. The parties were equal at 47 per cent each when electors were asked which party they would like to win.",
    sourceNote: "Morgan Gallup for Time magazine/Channel 7, fieldwork 22–23 December, n=1,000, 2% undecided. Democrats 2.5% and a partial primary vector; Other/Independents are not printed and no residual is inferred. tpp_alp=51 and tpp_lnp=49 are directly published. Do not retain primaryOnly beside the now-evidenced published pair. Mode is not stated in this report. Expect-winner 45/41 and want-winner 47/47 are separate measures, not voting intention or preferred PM.",
    pages: "SMH 28 December 1992 p4",
  },
  m1994: {
    path: "sydney-morning-herald/Morgan_SMH_1994-08-29_page-5", docref: "11BCABD8D51D3E30", published: "1994-08-29",
    title: "MIXED POLL FOR PM, DOWNER",
    date: "1994-08-07", start: "1994-08-06", firm: "Morgan",
    attributes: "Mr Keating is considered extremely likely to break promises compared with Mr Downer (31 per cent to 3 per cent), but Mr Downer is considered more likely to change his mind than Mr Keating (21-19). Mr Downer was seen as friendly and likable by 26 per cent of those questioned, compared with Mr Keating's 4 per cent rating. Mr Keating was nominated as having \"positive and clear policies\" by 16 per cent of those polled, compared with 8 per cent who gave Mr Downer this assessment.",
    ratings: "Overall, Mr Keating got a positive rating of 49 per cent, while Mr Downer scored 58 per cent. Mr Keating's negative rating was 67 per cent against Mr Downer's 48 per cent. Few respondents could find anything against the Leader of the Australian Democrats, Senator Kernot. She scored 50 per cent positive and only 12 per cent negative.",
    method: "The poll was conducted on the weekend of August 6-7, when 994 people were interviewed face-to-face.",
    sourceNote: "Independent SMH report, 29 August 1994 p5: Time Morgan 6–7 August, n=994 face-to-face. It supplies leadership ratings/traits, not a fresh voting-intention observation or a print of the existing VI/2PP figures. Positive/negative wording is not mutually exclusive approve/disapprove and no ordinary approval net or undecided is derived. Published Time issue day is not printed, only 'this week'.",
    pages: "SMH 29 August 1994 p5",
  },
};

function sourceForReview(key) {
  const spec = SOURCES[key];
  const receiptFile = `data/historical-polls/newsbank/${spec.path}.receipt.json`;
  const receipt = JSON.parse(fs.readFileSync(receiptFile, "utf8"));
  assert.equal(receipt.docref, `news/${spec.docref}`);
  assert.equal(receipt.title, spec.title);
  assert.equal(receipt.published, new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${spec.published}T00:00:00Z`)));
  assert.equal(receipt.pdf, `data/historical-polls/newsbank/${spec.path}.pdf`);
  assert.equal(receipt.html, `data/historical-polls/newsbank/${spec.path}.html`);
  assert.equal(createHash("sha256").update(fs.readFileSync(receipt.pdf)).digest("hex"), receipt.pdfSha256);
  assert.equal(createHash("sha256").update(fs.readFileSync(receipt.html)).digest("hex"), receipt.htmlSha256);
  return { spec, receipt, text: normaliseEvidence(troveHtmlText(receipt.bodyHtml)) };
}

export function newsbankSourceId(spec) {
  return `newsbank-Sydney-Morning-Herald-${spec.published}-news-${spec.docref}`;
}

function candidate(key) {
  const s = SOURCES[key];
  const base = {
    cycle: { s1988: "1990", s1990: "1990", m1990: "1990", s1990debate: "1990", s1992: "1993", m1992: "1993", m1994: "1996" }[key],
    date: s.date, dateStart: s.start, firm: s.firm,
    alp: null, lnp: null, grn: null, onp: null, dem: null, dlp: null, oth: null, sample: null,
    allocated: null, raw: { alp: null, lnp: null, dem: null, dlp: null, onp: null, grn: null, oth: null, und: null },
    published2pp: null, published: s.published,
    chronologyReview: s.sourceNote,
  };
  const sourceIdKey = newsbankSourceId(s);
  const source = {
    articleId: `news/${s.docref}`, title: s.title, publisher: "Sydney Morning Herald", date: s.published,
    url: `https://infoweb-newsbank-com.ezproxy.sl.nsw.gov.au/explore/document?p=AWGLNB&docref=news%2F${s.docref}`,
    receipt: `data/historical-polls/newsbank/${s.path}.receipt.json`,
    quote: [s.vi, s.und, s.method, s.viTable, s.groups, s.verdicts, s.verdictOverall, s.leader, s.caution, s.outcomes, s.dem, s.attributes, s.ratings].filter(Boolean).join(" … "),
    provenance: s.sourceNote,
  };
  const shape = {
    s1988: { alp: 38, lnp: 43, dem: 10, oth: 8, sample: 1000 },
    s1990: { alp: 40, lnp: 37, dem: 13, sample: 1000, allocated: true, raw: { alp: 40, lnp: 37, dem: 13, und: 3 } },
    m1990: { alp: 44, lnp: 41, dem: 10, oth: null, sample: 2293 },
    s1990debate: { alp: 43, lnp: 40, dem: 12, oth: 5, sample: 1000, raw: { alp: 43, lnp: 40, dem: 12, oth: 5, und: 6 }, published2pp: 52.6 },
    s1992: { alp: 41, lnp: 48, dem: 4, oth: 7, sample: 1000 },
    m1992: { alp: 44.5, lnp: 45.5, dem: 2.5, sample: 1000, raw: { alp: 44.5, lnp: 45.5, dem: 2.5, und: 2 }, published2pp: 51 },
    m1994: { alp: null, lnp: null, dem: null, oth: null, sample: 994 },
  }[key];
  for (const [kLogogram, keep] of Object.entries(shape.raw || {})) base.raw[kLogogram] = keep;
  const c = { ...base, ...shape, source };
  const { receipt, text } = sourceForReview(key);
  for (const fragment of c.source.quote.split(/\s+(?:…|\.\.\.)\s+/).filter(Boolean)) {
    assert(text.includes(normaliseEvidence(fragment)), `${key}: requested quotation is not retained verbatim`);
    assert(fragment.length >= 25, `${key}: substantive quotation too short`);
  }
  assert.equal(receipt.bodyHtml !== "", true);
  return { key, sourceId: sourceIdKey, candidate: c, receipt, text };
}

const METADATA_ONLY_SOURCES = new Set(["s1992", "m1994"]);
const ownedSourceIds = () => new Set(Object.values(SOURCES).map(newsbankSourceId));
export function admissionRecords() {
  return Object.keys(SOURCES).map(candidate);
}
export function admissionCandidates() {
  return admissionRecords().filter((source) => !METADATA_ONLY_SOURCES.has(source.key));
}

function updateReport() {
  const d = JSON.parse(fs.readFileSync(REPORT_FILE, "utf8"));
  // Preserve the separately reviewed Spectrum and all later source lanes;
  // only the records owned by this admission are idempotently replaced.
  d.candidates = (d.candidates || []).filter((c) => !ownedSourceIds().has(newsbankSourceId({
    published: c.source?.date,
    docref: String(c.source?.articleId || "").replace(/^news\//, ""),
  })));
  for (const { candidate: c } of admissionCandidates()) d.candidates.push({ ...c, admissionLane: "newsbank-1986-1994-v1" });
  d.candidates.sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));
  const holds = [
    { cycle: "1993", date: "1992-12-21", firm: "Saulwick", reason: "Retained full NewsBank text does not print dem=4 or a complete Other 7 breakdown. The existing independently sourced dem=4/oth=7 is not used as a literal quotation in this article, so the whole-wave overwrite is held. Only separately evidenced sample/mode/publication metadata can supplement the existing row.", sources: [newsbankSourceId(SOURCES.s1992)] },
    { cycle: "1996", date: "1994-08-07", firm: "Morgan", reason: "Retained article prints a leader-attribute study, not House VI or 2PP. Its n=994 and face-to-face fieldwork 6–7 August and leader attributes are metadata/evidence supplements only, never a new voting-intention wave.", sources: [newsbankSourceId(SOURCES.m1994)] },
  ];
  const ownReceiptIds = ownedSourceIds();
  const reviewedSpectrum = {
    cycle: "1987", date: "1987-03-22", dateStart: "1987-03-21", firm: "Spectrum Research",
    alp: 43, lnp: 49, dem: 3, dlp: null, onp: null, grn: null, oth: 5, sample: 2000,
    allocated: null,
    raw: { alp: null, lnp: null, dem: null, dlp: null, onp: null, grn: null, oth: null, und: null },
    published2pp: null, published: "1987-03-28",
    source: {
      articleId: "news/11BCF63D736D1D88", title: "COALITION A WINNER, POLL SHOWS", publisher: "Sydney Morning Herald", date: "1987-03-28",
      url: "https://infoweb-newsbank-com.ezproxy.sl.nsw.gov.au/explore/document?p=AWGLNB&docref=news%2F11BCF63D736D1D88",
      receipt: "data/historical-polls/newsbank/Spectrum_SMH_1987-03-28_page-2.receipt.json",
      quote: "The Coalition parties are holding a winning lead over the Government, and the Australian Democrats are sliding into political oblivion, according to a poll of 2,000 people conducted in all States last weekend. The poll, by Spectrum Research, shows the Coalition with 49 per cent of the vote, Labor with 43 per cent, the Democrats with only 3 per cent and other parties with 5 per cent.",
      provenance: "The contemporaneous SMH full text supplies the national 43/49/3/5 split, n=2,000 and open party-preference basis. Its last-weekend wording means 21–22 March 1987 in a report dated 28 March. No undecided, fieldwork start beyond the reported weekend, published 2PP or sampling mode is inferred. Retained NewsBank text PDF and receipt are self-hosted.",
    },
    chronologyReview: "The respondents were not offered named party choices. The article does not state a sampling mode, an undecided share or a published 2PP. Any displayed 2PP is the standard opening-election-flows model, not a published figure.",
    corroboration: ["The Canberra Times, 29 March 1987, Trove 136297561, independently reports the same Spectrum n=2,000 and Coalition 49/Labor 43 majors, published in the previous day's Sydney Morning Herald. The Newspoll table has a different 29 March 51/43/DEM4/OTH2 wave; the firms and figures are not interchangeable."],
    adjudication: "The National/All voters report completes the previously incomplete 21–22 March Spectrum row with directly printed Democrats 3 and Others 5. These are printed cohorts, not an unprinted residual, and the poll still has no published 2PP.",
  };
  assert(!ownReceiptIds.has("news/11BCF63D736D1D88"), "the reviewed Spectrum record is not owned by this admission lane");
  assert.equal(d.candidates.filter((c) => c.source?.articleId === "news/11BCF63D736D1D88").length <= 1, true, "Spectrum must remain a single reviewed candidate");
  if (!d.candidates.some((c) => c.source?.articleId === "news/11BCF63D736D1D88")) d.candidates.push(reviewedSpectrum);
  else if (d.candidates.some((c) => c.source?.articleId === "news/11BCF63D736D1D88" && !c.admissionLane)) Object.assign(d.candidates.find((c) => c.source?.articleId === "news/11BCF63D736D1D88" && !c.admissionLane), reviewedSpectrum);
  d.exclusions = [...(d.exclusions || []).filter((exclusion) => !(exclusion.sources || []).some((id) => ownReceiptIds.has(id))), ...holds];
  d.unresolved ||= [];
  if (!d.unresolved.some((s) => s.includes(RESEARCH_MARKER))) d.unresolved.push(`${RESEARCH_MARKER}: Retained VI replay is restricted to fully evidenced shares and their printed undecided bases. Partial shares include explicitly allocated majors in raw when computing the partial basis. Partial undecided never uses decided. The two metadata-only studies remain retained without creating additional voting waves. Spectrum's separately reviewed upgrade is unchanged. Deferred Sunday Age preference comparison, unresolved Melbourne Herald/Daily Mirror publication naming, and the June 1994 HTML-only item remain excluded. AGB's raw 17 February poll is not overwritten by its allocated 44/37/10 report.`);
  writeAtomic(REPORT_FILE, JSON.stringify(d, null, 2) + "\n");
}

export function applyResearchCandidates() {
  updateReport();
  const capturedPath = ".build/historical-poll-src/captured-sources.json";
  const captured = JSON.parse(fs.readFileSync(capturedPath, "utf8"));
  const failures = [];
  for (const { sourceId: id, candidate: c, receipt } of admissionRecords()) {
    captured.sources[id] = {
      id, kind: "newsbank",
      externalUrl: c.source.url, articleId: c.source.articleId, title: c.source.title,
      publisher: c.source.publisher, published: c.published,
      receipt: c.source.receipt, usedBy: [ `${c.date}|${c.firm}` ],
      html: receipt.html, pdf: receipt.pdf,
      pdfKind: receipt.kind, articleUrl: c.source.url,
      url: `https://auspoltracker.com/${receipt.pdf}`,
      sourceCaptureScope: "NewsBank full-text article",
      htmlSha256: receipt.htmlSha256, pdfSha256: receipt.pdfSha256,
      receiptSha256: createHash("sha256").update(fs.readFileSync(c.source.receipt)).digest("hex"),
    };
  }
  captured.sources = Object.fromEntries(Object.entries(captured.sources).sort(([a], [b]) => a.localeCompare(b)));
  writeAtomic(capturedPath, JSON.stringify(captured, null, 2) + "\n");
  return { sources: [...Object.values(SOURCES).map(newsbankSourceId)], failures };
}

if (import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  console.log(JSON.stringify(applyResearchCandidates(), null, 2));
}
