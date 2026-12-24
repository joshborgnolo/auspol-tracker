#!/usr/bin/env node
/** Bounded pooled 2021 NewsBank evidence only.
 * --apply writes data/newspapers-group-tables.json and its proof.
 * Ordinary-cycle metadata, PPM, history-polls and sample-fact stores are
 * parent-owned and deliberately neither modified nor reset.
 */
import { articleLink } from "../poll-articles.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MAIN = path.resolve(ROOT, "../..");
export const PLAN_PATH = path.join(MAIN, ".matilda/lane-2021-2026/admission-plan-2021.json");
export const RETENTION_INDEX_PATH = path.join(MAIN, ".matilda/newsbank-retention-later-index.json");
const CAPTURE_ROOT = path.join(MAIN, ".matilda/newsbank-dom-captures");
export const PROOF_PATH = ".build/historical-poll-src/newsbank-2021-followups-proof.json";
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const one = (rows, name) => { assert.equal(rows.length, 1, `${name}: exact identity required`); return rows[0]; };
const SOURCES = {
  npJul18: ["np-2021-07-18-official.html", "news/183D37C541F868E8"],
  npSep19: ["np-2021-09-19-official.html", "news/1851FBC036466CA8"],
  npNov14: ["np-2021-11-14-official.html", "news/18646AE04E392CA0"],
  npDemMar15: ["np-demo-2021-03-15-official.html", "news/181406942CFAD0F8"],
  npDemApr05: ["np-demo-2021-04-05-official.html", "news/181AF21EB2C03BB8"],
  npDemJul12: ["np-demo-2021-07-12-official.html", "news/183B39BC5A7894B0"],
  npDemDec26: ["np-demo-2021-12-26-official.html", "news/1872420D13D291D8"],
  resolveJul26: ["resolve-2021-07-26-conversation.html", "news/183F8B62A7236CA8"],
  resolveSep22: ["resolve-2021-09-22-method.html", "news/18527C25F474E0F8"],
};
const sourceIds = {
  "np-jul18": "npJul18", "np-sep19": "npSep19", "np-nov14": "npNov14",
  "np-dem-mar15": "npDemMar15", "np-dem-apr05": "npDemApr05", "np-dem-jul12": "npDemJul12",
  "np-dem-dec26": "npDemDec26", "resolve-jul26": "resolveJul26", "resolve-sep22": "resolveSep22",
};
const media = await import(pathToFileURL(path.join(MAIN, ".matilda/newsbank-lib.mjs")).href);
let plan, retained;

function verifyRetained() {
  plan = JSON.parse(fs.readFileSync(PLAN_PATH, "utf8"));
  const index = JSON.parse(fs.readFileSync(RETENTION_INDEX_PATH, "utf8"));
  const byDocref = new Map(index.map((entry) => [entry.docref, entry]));
  retained = {};
  let quotationCount = 0;
  for (const [id, [captureName, docref]] of Object.entries(SOURCES)) {
    const raw = fs.readFileSync(path.join(CAPTURE_ROOT, captureName));
    const doc = media.article(raw.toString("utf8"));
    assert.equal(doc.docref, docref, `${id}: capture identity`);
    const item = byDocref.get(docref);
    assert(item, `${id}: retained index item exists`);
    assert.equal(item.metadata.title, doc.title, `${id}: document↔PDF title mapping`);
    assert.equal(item.metadata.date, doc.date, `${id}: document↔PDF publication mapping`);
    assert.equal(item.documentUrl, media.docUrl(docref), `${id}: document↔NewsBank mapping`);
    const receipt = JSON.parse(fs.readFileSync(path.join(ROOT, item.receipt), "utf8"));
    assert.equal(receipt.docref, docref, `${id}: receipt identity`);
    assert.equal(receipt.title, doc.title, `${id}: retained full-article title`);
    assert.equal(receipt.pdf, item.pdf, `${id}: retained PDF path mapping`);
    assert.equal(receipt.captureSha256, sha(raw), `${id}: receipt is for this full capture`);
    assert.equal(receipt.bodyHtml, doc.bodyHtml, `${id}: full article, not a snippet`);
    assert.equal(receipt.pdfSha256, sha(fs.readFileSync(path.join(ROOT, item.pdf))), `${id}: PDF digest matches receipt`);
    assert.equal(receipt.htmlSha256, sha(fs.readFileSync(path.join(ROOT, receipt.html))), `${id}: retained article HTML digest`);
    for (const planned of plan.sources.filter((source) => sourceIds[source.id] === id)) {
      assert.equal(planned.docref, docref, `${id}: plan docref`);
      assert.equal(planned.title, doc.title, `${id}: plan title`);
    }
    retained[id] = { id, docref, item, receipt, title: doc.title, sourceName: doc.source,
      printedDate: doc.date, url: articleLink(item.pdf),
      text: body(media.text(doc.bodyHtml)) };
  }
  assert.equal(Object.keys(retained).length, 9, "all nine retained sources verified");
  function quotes(node, inherited = null) {
    if (!node || typeof node !== "object") return;
    const id = sourceIds[node.sourceId] || inherited;
    for (const quote of [...(node.quote ? [node.quote] : []), ...(Array.isArray(node.quotes) ? node.quotes : [])]) {
      assert(id, `quotation lacks a registered source: ${quote}`);
      assert(retained[id].text.includes(quote), `${id}: quotation is not literal in the full retained article: ${quote}`);
      quotationCount++;
    }
    for (const [key, value] of Object.entries(node)) if (key !== "quote" && key !== "quotes") quotes(value, id);
  }
  quotes(plan);
  assert.equal(quotationCount, 96, "all originally validated source quotations remain intact");
  return retained;
}
function body(text) {
  return text.replaceAll("&amp;", "&").replaceAll("&quot;", '"').replaceAll("&#39;", "'").replace(/\s+/g, " ");
}
function linkSource(id) {
  const source = retained[id];
  return {
    newsBankDocRef: source.docref,
    newsBankReceipt: source.item.receipt.replace(/^data\//, ""),
    pdf: source.item.pdf.replace(/^data\//, ""),
    sourceUrl: source.url,
  };
}
function quoteFrom(analysisId, contains) {
  const record = one(plan.pooledDemographicAnalyses.filter((row) => row.id === analysisId), `pooled ${analysisId}`);
  const texts = [...new Set((record.proofs || []).map((proof) => proof.quote).filter((quote) => quote && quote.includes(contains)))];
  assert.equal(texts.length, 1, `${analysisId}/${contains}: exactly one distinct literal quotation`);
  return texts[0];
}
function pooling() {
  return {
    evidenceScope: "bounded-historical-evidence-only",
    populationUse: "prohibited: do not use for current crosstab-population rollers, modelled group totals or aggregates",
    method: null,
    sampleEff: null,
  };
}
function marPooled() {
  const quotes = {
    sexCoalition: quoteFrom("newspoll-two-poll-gender-2021-03-15", "The analysis shows that popular support"),
    sexLabor: quoteFrom("newspoll-two-poll-gender-2021-03-15", "Support for Labor among men"),
    undecided: quoteFrom("newspoll-two-poll-gender-2021-03-15", "The analysis does not include the 7"),
    pool: quoteFrom("newspoll-two-poll-gender-2021-03-15", "The Newspoll analysis used aggregated data"),
  };
  return {
    id: "newspoll-2021-two-poll-sex-pool",
    pollster: "Newspoll (pooled)", paper: "The Australian", published: "2021-03-15", page: "none (Web Edition; no numbered page)",
    ...linkSource("npDemMar15"), title: retained.npDemMar15.title,
    fieldwork: "two polls aggregated for the March analysis; exact pooled start/end not printed in the retained article",
    dateStart: null, dateEnd: null, sample: null, uncommitted: 7,
    pool: "two polls pooled for the 15 March analysis, not an ordinary 13 March national wave; do not infer constituent membership or fieldwork from adjacent ordinary waves",
    question: "Selected printed ALP/Coalition primary cells by sex; no complete primary table or subgroup two-party data",
    ...pooling(),
    dims: { sex: ["Men", "Women"] }, parties: ["alp", "lnp"],
    overall: { alp: null, lnp: null }, expectedOverallSubtotal: 0,
    groups: { Men: [37, 42], Women: [38, 39] }, expectedGroupTotals: { Men: 79, Women: 77 },
    groupQuotes: { Men: ["sexLabor", "sexCoalition"], Women: ["sexLabor", "sexCoalition"] },
    twoParty: {}, quotes,
    gaps: [
      "Exact pooled fieldwork, interview n, national primary total, Greens, One Nation, other-party cells and subgroup two-party pairs are not printed, so they remain null or absent.",
      "The printed uncommitted share of 7 per cent is recorded, not used to complete a cohort to 100.",
      "The ordinary 13 March total and leader values are never recopied into this separate pooled identity.",
    ],
  };
}
function q1Pooled() {
  const quotes = {
    sample: quoteFrom("newspoll-q1-2021-quarterly", "The analysis was based on an aggregate"),
    overallTwoParty: quoteFrom("newspoll-q1-2021-quarterly", "On a two-party-preferred basis"),
    wa: quoteFrom("newspoll-q1-2021-quarterly", "The federal Labor vote surged"),
    waOneNation: quoteFrom("newspoll-q1-2021-quarterly", "The shift in the two-party-preferred vote"),
    qld: quoteFrom("newspoll-q1-2021-quarterly", "In Queensland, Labor's averaged"),
    minors: quoteFrom("newspoll-q1-2021-quarterly", "The analysis also showed a fall in support"),
    vic: quoteFrom("newspoll-q1-2021-quarterly", "The only improvement for the Coalition"),
    sa: quoteFrom("newspoll-q1-2021-quarterly", "The worst state for the federal Coalition"),
    nsw: quoteFrom("newspoll-q1-2021-quarterly", "In NSW, the Coalition dropped"),
    sex: quoteFrom("newspoll-q1-2021-quarterly", "The male primary vote fell"),
    income: quoteFrom("newspoll-q1-2021-quarterly", "Support among voters in households"),
  };
  return {
    id: "newspoll-2021-q1-pooled-demographics",
    pollster: "Newspoll (pooled)", paper: "The Australian", published: "2021-04-05", page: "none (Web Edition; no numbered page)",
    ...linkSource("npDemApr05"), title: retained.npDemApr05.title,
    fieldwork: "four Newspolls conducted over the first quarter of 2021; exact pooled start and end are not printed",
    dateStart: null, dateEnd: null, sample: 6035,
    pool: "four-poll first-quarter aggregate, distinct from the ordinary 27 March wave and its own sample and leadership values",
    question: "Printed primary shares by state, sex and income; no exact subgroup interview counts are inferred",
    ...pooling(),
    dims: { state: ["NSW", "VIC", "QLD", "SA", "WA"], sex: ["Men", "Women"], income: ["$50,000–$99,000", "$100,000–$149,000"] },
    parties: ["alp", "lnp", "grn", "onp", "oth"],
    overall: { alp: null, lnp: null, grn: null, onp: null, oth: null }, expectedOverallSubtotal: 0,
    groups: {
      NSW: [36, 42, null, null, null], VIC: [39, 40, 10, null, null], QLD: [35, 42, 10, 8, null],
      SA: [41, 38, null, null, null], WA: [42, 40, 10, 4, null], Men: [null, 41, null, null, null],
      Women: [null, 41, null, null, null], "$50,000–$99,000": [39, 40, null, null, null],
      "$100,000–$149,000": [37, 40, null, null, null],
    },
    expectedGroupTotals: { NSW: 78, VIC: 89, QLD: 95, SA: 79, WA: 96, Men: 41, Women: 41, "$50,000–$99,000": 79, "$100,000–$149,000": 77 },
    groupQuotes: {
      NSW: ["nsw"], VIC: ["vic", "minors"], QLD: ["qld", "minors"], SA: ["sa"], WA: ["wa", "waOneNation", "minors"],
      Men: ["sex"], Women: ["sex"], "$50,000–$99,000": ["income"], "$100,000–$149,000": ["income"],
    },
    twoParty: {
      overall: { alp: 51, lnp: 49 }, NSW: { alp: 50, lnp: 50 }, VIC: { alp: 53, lnp: 47 },
      QLD: { alp: 47, lnp: 53 }, SA: { alp: 55, lnp: 45 }, WA: { alp: 53, lnp: 47 },
    },
    twoPartyQuotes: { overall: "overallTwoParty", NSW: "nsw", VIC: "vic", QLD: "qld", SA: "sa", WA: "wa" },
    incomeGroups: {
      "$50,000–$99,000": { alp: 39, lnp: 40, grn: null, onp: null, oth: null, quoteId: "income" },
      "$100,000–$149,000": { alp: 37, lnp: 40, grn: null, onp: null, oth: null, quoteId: "income" },
    },
    quotes,
    pooledLeadershipNote: "Pooled Morrison 61/34 approval and preferred-PM 58/28, plus Albanese net −3 and WA approval 21, remain pooled evidence only; they do not replace ordinary 27 March leader values (approval 55/40, preferred PM 52/32).",
    gaps: [
      "Exact pooled dates, national primary total, party shares outside printed groups, subgroup interview counts and interview mode are not printed.",
      "No residual or 100-point completion is used. The incomplete cohort totals are the printed-cell subtotals, not vote totals.",
      "Pooled leadership remains out of ordinary cycleApproval; no new ordinary leadership wave is created.",
    ],
  };
}
function q4Pooled() {
  const quotes = {
    topline: quoteFrom("newspoll-q4-2021-quarterly", "The analysis of Newspoll surveys conducted"),
    nationalOthers: quoteFrom("newspoll-q4-2021-quarterly", "An exclusive Newspoll demographic analysis reveals"),
    qldLabor: quoteFrom("newspoll-q4-2021-quarterly", "The total vote in Queensland"),
    qldCoalition: quoteFrom("newspoll-q4-2021-quarterly", "The LNP has also lost ground"),
    qldMinors: quoteFrom("newspoll-q4-2021-quarterly", "But Queensland still remains"),
    qldTwoParty: quoteFrom("newspoll-q4-2021-quarterly", "For the Coalition, which needs to hold"),
    vicOthers: quoteFrom("newspoll-q4-2021-quarterly", "In Victoria, a four-point rise"),
    vicCoalition: quoteFrom("newspoll-q4-2021-quarterly", "The Coalition, however, remains"),
    others: quoteFrom("newspoll-q4-2021-quarterly", "Support for \"others\" rose"),
    saCoalition: quoteFrom("newspoll-q4-2021-quarterly", "South Australia also saw"),
    saGreens: quoteFrom("newspoll-q4-2021-quarterly", "The Greens also rose"),
    nsw: quoteFrom("newspoll-q4-2021-quarterly", "In NSW the Coalition also lost"),
  };
  return {
    id: "newspoll-2021-q4-pooled-demographics",
    pollster: "Newspoll (pooled)", paper: "The Australian", published: "2021-12-26", page: "none (Web Edition; no numbered page)",
    ...linkSource("npDemDec26"), title: retained.npDemDec26.title,
    fieldwork: "29 September–4 December 2021", dateStart: "2021-09-29", dateEnd: "2021-12-04", sample: null,
    pool: "29 September–4 December quarterly analysis published 26 December; not the ordinary 4 December wave, whose own sample and leader measures stay separate",
    question: "Printed national-other category plus state primary and two-party cells; not a complete demographic or leadership table",
    ...pooling(),
    dims: { state: ["NSW", "VIC", "QLD", "SA"] }, parties: ["alp", "lnp", "grn", "onp", "oth"],
    overall: { alp: null, lnp: null, grn: null, onp: null, oth: 12 }, expectedOverallSubtotal: 12,
    groups: { NSW: [null, 37, null, null, 13], VIC: [40, 35, 10, null, 15], QLD: [31, 40, 11, 9, 9], SA: [null, 36, 13, null, 14] },
    expectedGroupTotals: { NSW: 50, VIC: 100, QLD: 100, SA: 63 },
    groupQuotes: { NSW: ["nsw", "others"], VIC: ["vicOthers", "vicCoalition"], QLD: ["qldLabor", "qldCoalition", "qldMinors"], SA: ["others", "saCoalition", "saGreens"] },
    twoParty: { overall: { alp: 53, lnp: 47 }, NSW: { alp: 53, lnp: 47 }, VIC: { alp: 56, lnp: 44 }, QLD: { alp: 46, lnp: 54 } },
    twoPartyQuotes: { overall: "topline", NSW: "nsw", VIC: "vicCoalition", QLD: "qldTwoParty" },
    quotes,
    pooledLeadershipNote: "The quarter's pooled preferred-PM pair Morrison 47 / Albanese 35 and net approval −6 / −10 stay out of ordinary cycleApproval. The ordinary 4 December wave retains 45 / 36 preferred PM and −8 / −6 net approval.",
    gaps: [
      "Pooled sample and interview mode are unprinted and remain null. Age, education, working-status, WA and unquoted state primary cells are not inferred.",
      "VIC ONP, SA ALP, SA ONP, SA two-party, national ALP/LNP/GRN/ONP and all other unprinted cells remain null, not residuals from 100.",
      "Pooled leader measures and seat projections are not converted into ordinary wave records.",
    ],
  };
}
export const DEMO_IDS = ["newspoll-2021-two-poll-sex-pool", "newspoll-2021-q1-pooled-demographics", "newspoll-2021-q4-pooled-demographics"];

export function runAdmission({ apply = false } = {}) {
  verifyRetained();
  const groups = read("data/newspapers-group-tables.json");
  for (const record of [marPooled(), q1Pooled(), q4Pooled()]) {
    const source = Object.values(retained).find((source) => source.docref === record.newsBankDocRef);
    assert(source, `${record.id}: source identity exists`);
    assert.equal(record.title, source.title, `${record.id}: retained headline belongs to the indexed document`);
    assert(fs.existsSync(path.join(ROOT, "data", record.pdf)), `${record.id}: coordinator's PDF actually exists`);
    for (const [id, quote] of Object.entries(record.quotes)) assert(source.text.includes(quote), `${record.id}/${id}: literal demographic quotation`);
    const existing = groups.tables.filter((row) => row.id === record.id);
    if (existing.length) {
      assert.equal(existing.length, 1, `${record.id}: unique pooled identity`);
      // The source-store schema requires a nonempty page field. These articles
      // are web editions with no page, so allow only that one provenance-only
      // correction, not a reset of the reviewed demographic cells or sources.
      const withPageLabel = { ...existing[0], page: record.page };
      assert.deepEqual(withPageLabel, record, `${record.id}: only web-edition pagination labelling may change`);
      Object.assign(existing[0], record);
    } else groups.tables.push(record);
    for (const [group, cells] of Object.entries(record.groups)) {
      const sum = cells.reduce((sum, value) => sum + (value ?? 0), 0);
      assert.equal(sum, record.expectedGroupTotals[group], `${record.id}/${group}: only the printed subtotal, never force 100`);
    }
    assert.equal(Object.values(record.overall).reduce((sum, value) => sum + (value ?? 0), 0), record.expectedOverallSubtotal, `${record.id}: incomplete printed nationwide total`);
    for (const [group, quoteIds] of Object.entries(record.groupQuotes)) for (const id of quoteIds) assert(record.quotes[id], `${record.id}/${group}: group quote exists`);
  }
  assert(!groups.tables.some((row) => row.id.includes("q2-2021")), "Q2's swings-only article yields no absolute primary-cell record");
  const complete = read("data/group-history-waves.json");
  assert(!complete.waves.some((row) => String(row.date).startsWith("2021")), "bounded pooled evidence stays outside complete-wave group histories");
  assert(!complete.waves.some((row) => recordIsBounded(row)), "no bounded evidence row is promoted to an aggregate");
  const proof = {
    schema: 1,
    type: "bounded-2021-pooled-newsbank-admission",
    applyRequested: apply,
    retentionIndex: RETENTION_INDEX_PATH,
    literalQuotationsChecked: 96,
    boundedDemographicIds: DEMO_IDS,
    retention: Object.fromEntries(Object.values(retained).map((source) => [source.docref, {
      title: source.title, pdf: source.item.pdf, receipt: source.item.receipt,
      captureSha256: source.receipt.captureSha256, pdfSha256: source.receipt.pdfSha256,
    }])),
    ordinaryWaveAdmission: {
      performedByThisLane: false,
      owner: "parent",
      note: "No ordinary polls.json, poll-wave-facts.json, history-polls, newspapers leadership CSV or leader-splits write was made or attempted by this lane.",
    },
    held: [
      "No new ordinary national voting-intention or cycleApproval wave was added; all wave identities already existed.",
      "Resolve 13–17 July versus history 14–17 July stays unresolved. Its parent-owned dateStart and sample-fact start are deliberately blank here, never reconciled.",
      "Newspoll web dates 18 July, 19 September and 14 November remain distinct from history publication dates 19 July, 20 September and 15 November.",
      "September Newspoll and September Resolve samples/dateStarts, and Q4 pooled sample/mode, remain unprinted and null.",
      "March two-poll and Q1 exact fieldwork endpoints remain null. Q2 prints only swings and receives no primary-cell admission.",
      "Pooled preferred-PM and leader averages remain separate from ordinary cycleApproval. Resolve July's ordinary 45/24 preferred PM is parent-owned, not written here.",
      "Primary Newspoll and Roy Morgan method_url/source releases remain untouched and at least as good as, or better than, a secondary press mirror.",
      "Joyce likeability, topical/state COVID questions, one-off question identities, mode, subgroup respondent counts, residuals and missing 100-point completion were not admitted.",
    ],
  };
  if (apply) {
    writeAtomic("data/newspapers-group-tables.json", JSON.stringify(groups, null, 2) + "\n");
    writeAtomic(PROOF_PATH, JSON.stringify(proof, null, 2) + "\n");
  }
  return { groups, proof };
}
function recordIsBounded(row) {
  return row.evidenceScope === "bounded-historical-evidence-only" || DEMO_IDS.includes(row.id);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { proof } = runAdmission({ apply: process.argv.includes("--apply") });
  console.log(JSON.stringify({ applied: proof.applyRequested, literalQuotationsChecked: 96, boundedDemographicIds: DEMO_IDS, ordinaryWaveAdmission: proof.ordinaryWaveAdmission, held: proof.held }, null, 2));
}
