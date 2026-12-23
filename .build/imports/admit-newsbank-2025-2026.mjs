#!/usr/bin/env node
/* Prepare the bounded 2025–2026 NewsBank admissions. No network access and no
   build. The default reads canonical data, applies the plan only to its
   in-memory copy, and writes the durable proof. --apply is reserved for the
   coordinator's serial pass and is the only mode that writes data/polls.json
   or data/newspapers-group-tables.json. Tests always use clones. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeJsonAtomic } from "../atomic-write.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MAIN = path.resolve(ROOT, "../..");
export const PROOF_FILE = ".build/historical-poll-src/newsbank-2025-2026-admission-proof.json";
const { article } = await import(pathToFileURL(path.join(MAIN, ".matilda/newsbank-lib.mjs")).href);
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const readJson = (root, file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const clone = (value) => structuredClone(value);

export const SOURCE_SPECS = {
  npDec: {
    docref: "news/1AC7E943EC3F7038",
    title: "Newspoll: Labor hits record low, drops behind Coalition, One Nation",
    published: "December 13, 2026",
    source: "Australian, The: Web Edition Articles (Australia)",
    receipt: "data/historical-polls/newsbank/australian-web-edition/Newspoll_AustralianWeb_2026-12-13_page-none.receipt.json",
    quotes: {
      labor: "Anthony Albanese would lose a federal election if it were held today, as Labor's core support tanks to a record Newspoll low of 25 per cent and the ALP's primary vote falls behind that of the Coalition and One Nation.",
      coalition: "An exclusive Newspoll conducted for The Australian revealed a stunning reversal in fortunes for the Liberals and Nationals, with the Coalition's primary vote lifting by four points from 22 per cent to 26 per cent.",
      oneNation: "For the first time in Newspoll history, Labor's primary vote is ranked third behind the Coalition and One Nation. Since mid-September, One Nation's primary vote has fallen from 30 per cent to 26 per cent.",
      sampleAndOthers: "The survey of 1232 voters, conducted by Pyxis Polling & Insights between Monday and Thursday last week, also found Labor is leaking votes on its left flank, with core support for the Greens hitting 15 per cent, the left-wing party's highest mark in Newspoll since October 2011. The primary vote for \"Others\", made up of independents and minor parties, fell to 8 per cent, down from 15 per cent at the 2025 election.",
      albApproval: "Amid concerns in government ranks that Mr Albanese's unpopularity is becoming baked in, 64 per cent of voters said they are dissatisfied with the Prime Minister's performance, compared with 33 per cent who are satisfied and 3 per cent uncommitted.",
      oppApproval: "Mr Taylor's net approval rating improved to minus-four, with 43 per cent of Australians dissatisfied with his performance, 39 per cent satisfied and 18 per cent uncommitted.",
      hanApproval: "Senator Hanson's net approval rating was neutral, with 48 per cent of voters satisfied with her performance, 48 per cent dissatisfied and 4 per cent uncommitted.",
      ppmTwoWay: "The Labor leader, whose net approval rating remained at his record worst level of minus-31 after a week managing a breakout in cyber attacks targeting major Australian companies, trails Mr Taylor by 44 per cent to 39 per cent, with 17 per cent of voters uncommitted.",
      ppmThreeWay: "In a three-way battle, 42 per cent of voters (down from 46 per cent in August) preferred Mr Albanese as Prime Minister ahead of Mr Taylor (30 per cent) and Senator Hanson (28 per cent).",
      ppmAllocated: "However, after preferences were distributed between the top two leaders, Mr Taylor maintained a lead of 53 per cent to 47 per cent over Mr Albanese. In late October, Mr Albanese led Senator Hanson by a margin of 56 per cent to 44 per cent.",
    },
  },
  npMar: {
    docref: "news/1A692E8DAEF0C8E0",
    title: "Newspoll: Taylor stems the bleed as PM's popularity takes a hit",
    published: "March 1, 2026",
    source: "Australian, The: Web Edition Articles (Australia)",
    receipt: "data/historical-polls/newsbank/australian-web-edition/Newspoll_AustralianWeb_2026-03-01_page-none.receipt.json",
    quotes: {
      gross: "Mr Albanese's net approval rating has plunged to minus 15, with 40 per cent of voters satisfied with his performance compared with 55 per cent who are dissatisfied. Mr Taylor, who on Monday will square off against Mr Albanese for the first time in question time, secured a minus-three net approval rating, with 35 per cent of voters satisfied with his performance, 38 per cent dissatisfied and 27 per cent uncommitted. That compares with Ms Ley's disastrous net approval rating of minus 39 last month.",
    },
  },
  npNov: {
    docref: "news/1AB9F402227C2000",
    title: "Newspoll: Labor slumps as Jim ranks worst among ministers",
    published: "November 1, 2026",
    source: "Australian, The: Web Edition Articles (Australia)",
    receipt: "data/historical-polls/newsbank/australian-web-edition/Newspoll_AustralianWeb_2026-11-01_page-none.receipt.json",
    quotes: {
      albGross: "The Prime Minister's net approval rating was minus 23, with 36 per cent of voters satisfied with his performance and 59 per cent dissatisfied.",
      oppDis: "Mr Taylor, who has more than halved his July net approval rating of minus 21, boasts the lowest level of dissatisfaction with his performance (47 per cent) compared with Senator Hanson (48 per cent) and Mr Albanese (59 per cent).",
    },
  },
  npFebNull: {
    docref: "news/1A62499476268C80",
    title: "Newspoll: Ley's historic low gives Taylor a challenge trigger",
    published: "February 8, 2026",
    source: "Australian, The: Web Edition Articles (Australia)",
    receipt: "data/historical-polls/newsbank/australian-web-edition/Newspoll_AustralianWeb_2026-02-08_page-none.receipt.json",
    quotes: {
      no2pp: "As the Coalition's primary vote is at a record low and One Nation's support historically concentrated in a smaller number of seats, Newspoll has not generated a two-party-preferred calculation.",
    },
  },
  fwYougovJan: {
    docref: "news/1A5EC535F14D42F8",
    title: "One Nation surges into second place in two polls, but Labor remains well ahead after preferences",
    published: "January 28, 2026",
    source: "Conversation, The: Australia Edition (Australia)",
    receipt: "data/historical-polls/newsbank/conversation/FreshwaterStrategy_Conversation_2026-01-28_page-none.receipt.json",
    quotes: {
      freshwaterPpm: "Albanese led Ley as preferred PM by 45–32 (48–31 previously). Albanese's net favourability was down two points to -9, while Ley's was steady at -5. Hanson's net favourability was +6, One Nation's was +4, Barnaby Joyce's was -8, federal Labor's was net zero, the federal Liberals were +2, the federal Greens were -16 and Donald Trump was -34.",
      yougovAlb: "Anthony Albanese's net approval was -16 with 55% dissatisfied and 39% satisfied. Sussan Ley's net approval was -31. Albanese led Ley as better PM by 47–29. On immigration, 64% wanted it decreased, 28% stay about the same and just 8% increased.",
    },
  },
  fwDemo: {
    docref: "news/19E6FB6284A93108",
    title: "Younger men gravitating towards Dutton - Male voters are more disposed towards Peter Dutton than are their female counterparts, especially among younger demographics.",
    published: "January 27, 2025",
    source: "Australian Financial Review, The: Web Edition Articles (Australia)",
    receipt: "data/historical-polls/newsbank/australian-financial-review-web-edition/FreshwaterStrategy_AFRWeb_2025-01-27_page-none.receipt.json",
    quotes: {
      pool: "It is detailed in a breakdown of the aggregate data from the last three The Australian Financial Review/ Freshwater Strategy opinion polls which have sampled a total of 3160 voters since mid-November.",
      youngPpm: "For example, 37 per cent of young male voters - aged between 18 and 34 -prefer Mr Dutton as prime minister, compared with 27 per cent of women in the same age group. Males and females in this demographic prefer Anthony Albanese over Mr Dutton, but there is no gender divide,",
      middlePpm: "The gender split extends into middle age with 44 per cent of men aged between 34 and 55 years preferring Mr Dutton, compared to 34 per cent of women.",
      net: "The data shows that Mr Dutton has a net approval rating of minus 6 among men aged 18 to 34, whereas it is minus 22 among women of the same age.",
      womenVi: "In terms of voting intention, Labor and the Greens are the most popular parties among younger women, with 32 per cent support apiece, and the Coalition just 25 per cent.",
      menVi: "Among men in the same age group, the Greens have just 20 per cent support whereas Labor has 36 per cent and the Coalition 32 per cent.",
    },
  },
  spectreFinal: {
    docref: "news/1A05472FB2408850",
    title: "Final polls give Labor a clear lead before the election",
    published: "May 2, 2025",
    source: "Conversation, The: Australia Edition (Australia)",
    receipt: "data/historical-polls/newsbank/conversation/Newspoll_Conversation_2025-05-02_page-none.receipt.json",
    quotes: {
      net: "I've received the full Spectre poll that I wrote about on Thursday. Labor's net favourability was net zero, the Liberals were at net -2, Albanese was net -6, Dutton was net -13, Pauline Hanson was net -8 and Greens leader Adam Bandt was net -12.",
    },
  },
  fwApr: {
    docref: "news/1A0080224294ACD0",
    title: "Labor's poll surge continues in YouGov, but they're barely ahead in Freshwater",
    published: "April 18, 2025",
    source: "Conversation, The: Australia Edition (Australia)",
    receipt: "data/historical-polls/newsbank/conversation/FreshwaterStrategy_Conversation_2025-04-18_page-none.receipt.json",
    quotes: {
      respondent2pp: "A national Freshwater poll for The Financial Review, conducted April 14–16 from a sample of 1,062, had a 50–50 tie by respondent preferences, a one-point gain for Labor since the Freshwater poll conducted after the March 25 budget. Before rounding, Labor led by 50.3–49.7.",
    },
  },
};

/* article() needs the original NewsBank DOM, not the retained self-hosted
   rendition. Both are checked: the original gives docDTO metadata/body, and
   the rendition/receipt/PDF are the durable repository copies. */
const ORIGINAL_CAPTURES = {
  npDec: ".matilda/late-modern-audit/articles-a/newspoll-2026-12-13-official.html",
  npMar: ".matilda/late-modern-audit/articles-b/newspoll-2026-03-01-official.html",
  npNov: ".matilda/late-modern-audit/articles-b/newspoll-2026-11-01-official.html",
  npFebNull: ".matilda/late-modern-audit/articles-b/newspoll-2026-02-08-official.html",
  fwYougovJan: ".matilda/late-modern-audit/articles-a/freshwater-yougov-2026-01-28-conversation.html",
  fwDemo: ".matilda/late-modern-audit/articles-b/freshwater-demographics-2025-01-27-afr.html",
  spectreFinal: ".matilda/newsbank-dom-captures/np-final-2025-05-02-conversation.html",
  fwApr: ".matilda/late-modern-audit/articles-b/freshwater-yougov-2025-04-18-conversation.html",
};

export async function verifySources(root = ROOT) {
  const verified = {};
  let quotationCount = 0;
  for (const [id, spec] of Object.entries(SOURCE_SPECS)) {
    const receiptPath = path.join(root, spec.receipt);
    const receipt = readJson(root, spec.receipt);
    assert.equal(receipt.kind, "newsbank-text-rendition", `${id}: self-hosted text rendition`);
    for (const key of ["docref", "title", "published", "source"]) assert.equal(receipt[key], spec[key], `${id}: receipt ${key}`);
    assert.equal(receipt.html, spec.receipt.replace(/\.receipt\.json$/, ".html"), `${id}: co-located HTML`);
    assert.equal(receipt.pdf, spec.receipt.replace(/\.receipt\.json$/, ".pdf"), `${id}: co-located PDF`);
    const captureBytes = fs.readFileSync(path.join(MAIN, ORIGINAL_CAPTURES[id]));
    const htmlBytes = fs.readFileSync(path.join(root, receipt.html));
    const pdfBytes = fs.readFileSync(path.join(root, receipt.pdf));
    assert.equal(sha(captureBytes), receipt.captureSha256, `${id}: original capture bytes match receipt`);
    assert.equal(sha(htmlBytes), receipt.htmlSha256, `${id}: retained rendition bytes match receipt`);
    assert.equal(sha(pdfBytes), receipt.pdfSha256, `${id}: PDF bytes match receipt`);
    assert.equal(pdfBytes.subarray(0, 5).toString(), "%PDF-", `${id}: PDF signature`);
    const doc = article(captureBytes.toString("utf8"));
    assert.equal(doc.docref, receipt.docref, `${id}: article docref`);
    assert.equal(doc.title, receipt.title, `${id}: article title`);
    assert.equal(doc.date, receipt.published, `${id}: article publication date`);
    assert.equal(doc.source, receipt.source, `${id}: article source`);
    assert.equal(doc.author, receipt.metadata.author, `${id}: article author`);
    assert.equal(doc.wordCount, receipt.metadata.wordCount, `${id}: article word count`);
    assert.equal(doc.bodyHtml, receipt.bodyHtml, `${id}: receipt is the complete article body`);
    assert(doc.text.length >= 100, `${id}: nontrivial article text`);
    for (const [quoteId, quotation] of Object.entries(spec.quotes)) {
      assert(doc.text.includes(quotation), `${id}/${quoteId}: exact article() quotation`);
      quotationCount++;
    }
    verified[id] = {
      id, docref: doc.docref, title: doc.title, published: doc.date, source: doc.source,
      author: doc.author, pages: doc.pages, wordCount: doc.wordCount,
      newsBankUrl: receipt.documentUrl, pdf: receipt.pdf, receipt: path.relative(root, receiptPath),
      html: receipt.html, originalCapture: ORIGINAL_CAPTURES[id], captureSha256: receipt.captureSha256,
      htmlSha256: receipt.htmlSha256, pdfSha256: receipt.pdfSha256,
      sourceUrl: `https://auspoltracker.com/${receipt.pdf}`, quotes: clone(spec.quotes),
    };
  }
  assert.equal(quotationCount, 24, "all candidate and supporting-null quotations");
  return verified;
}

const CANDIDATE = {
  december: "newspoll-2026-12-10-new-national-wave",
  febGross: "newspoll-2026-02-26-gross-approval",
  octPartial: "newspoll-2026-10-29-partial-gross-approval",
  freshwaterPpm: "freshwater-2026-01-18-preferred-pm",
  yougovGross: "yougov-2026-01-27-gross-albanese-approval",
  pooled: "freshwater-2025-pooled-age-gender-analysis",
  spectre: "spectre-2025-04-28-dutton-net-favourability",
  unrounded: "freshwater-2025-04-16-unrounded-respondent-2pp",
  null2pp: "newspoll-2026-02-08-no-2pp-calculation",
};

function oneOrNone(rows, date, firm, label) {
  const found = rows.filter((row) => row.date === date && (row.pollster ?? row.firm) === firm);
  assert(found.length <= 1, `${label}: duplicate ${date}/${firm}`);
  return found[0] || null;
}
function requireQuote(sources, sourceId, quoteId, fragments) {
  const quotation = sources[sourceId]?.quotes?.[quoteId];
  assert(quotation, `${sourceId}/${quoteId}: mapped quotation required`);
  for (const fragment of fragments) assert(quotation.includes(fragment), `${sourceId}/${quoteId}: figure-bearing text ${fragment}`);
  return quotation;
}
function outcome(list, candidateId, operation, changed, target, detail) {
  list.push({ candidateId, operation, status: changed ? "change-required" : "already-supported", target, detail });
}
function sortByDate(rows) {
  rows.sort((a, b) => a.date.localeCompare(b.date));
}
function sameOrNull(value) { return value ?? null; }

function decemberPoll(data, sources, outcomes) {
  requireQuote(sources, "npDec", "labor", ["record Newspoll low of 25 per cent"]);
  requireQuote(sources, "npDec", "coalition", ["to 26 per cent"]);
  requireQuote(sources, "npDec", "oneNation", ["fallen from 30 per cent to 26 per cent"]);
  requireQuote(sources, "npDec", "sampleAndOthers", ["survey of 1232 voters", "between Monday and Thursday last week", "Greens hitting 15 per cent", "independents and minor parties, fell to 8 per cent"]);
  const date = "2026-12-10", firm = "Newspoll";
  const expected = {
    date, published: "2026-12-13", dateStart: "2026-12-07", pollster: firm,
    client: "The Australian", sample: 1232, sampleEff: null,
    alp: 25, lnp: 26, grn: 15, onp: 26, ind: 8, oth: null,
    tpp_alp: null, tpp_lnp: null,
    url: sources.npDec.sourceUrl,
  };
  // The 13 December 2026 article was a Sunday; its previous Monday and
  // Thursday are 7 and 10 December. Only this fallback-created row needs the
  // derivation note: a later official row is verified, never overwritten.
  assert.equal(new Date("2026-12-13T00:00:00Z").getUTCDay(), 0);
  expected.sourceNote = `${sources.npDec.title}; NewsBank ${sources.npDec.docref}; n=1232 is directly printed in the sample sentence. Fieldwork 2026-12-07–2026-12-10 is a calendar derivation from 'between Monday and Thursday last week' in the article published 2026-12-13, not a literal ISO window. The Others wording combines independents and minor parties, filed as ind=8 and oth=null to match current Newspoll rows. No voting-intention 2PP or effective sample is printed; the 47/53 leader-only preference allocation is not voting-intention 2PP.`;
  const row = oneOrNone(data.polls, date, firm, "December Newspoll VI");
  if (!row) {
    data.polls.push(expected);
    sortByDate(data.polls);
    outcome(outcomes, CANDIDATE.december, "new national VI wave", true, "polls/Newspoll/2026-12-10", "Adds the full printed primaries, printed n, null sampleEff and null 2PP; only this fallback branch derives and notes the fieldwork calendar.");
    return;
  }
  for (const key of ["dateStart", "client", "sample", "alp", "lnp", "grn", "onp", "ind", "oth", "tpp_alp", "tpp_lnp"])
    assert.equal(sameOrNull(row[key]), sameOrNull(expected[key]), `December Newspoll ${key}: preserve later official value, incompatibility needs adjudication`);
  assert.equal(sameOrNull(row.sampleEff), null, "December Newspoll has no effective-sample figure");
  assert(row.published.startsWith("2026-12-13"), "December Newspoll publication remains 13 December");
  outcome(outcomes, CANDIDATE.december, "new national VI wave", false, "polls/Newspoll/2026-12-10", "A later official wave already carries every proposed value. Its release and methodology links, undecided leaner and metadata remain byte-for-byte untouched.");
}

function ensurePpm(data, sources, spec, candidateId, outcomes) {
  requireQuote(sources, spec.sourceId, spec.quoteId, spec.fragments);
  const existing = oneOrNone(data.ppm, spec.date, spec.firm, "preferred PM");
  if (!existing) {
    data.ppm.push({ date: spec.date, firm: spec.firm, alb: spec.alb, opp: spec.opp, oppName: spec.oppName, han: spec.han, extra: null });
    sortByDate(data.ppm);
    outcome(outcomes, candidateId, "preferred-PM base", true, `ppm/${spec.firm}/${spec.date}`, spec.detail);
  } else {
    for (const key of ["alb", "opp", "oppName", "han"]) assert.equal(sameOrNull(existing[key]), sameOrNull(spec[key]), `ppm ${spec.date}/${spec.firm}/${key}: preserve existing reading`);
    if (!Array.isArray(existing.extra) && existing.extra != null) assert.fail(`ppm ${spec.date}/${spec.firm}: extra must be an array or null`);
    outcome(outcomes, candidateId, "preferred-PM base", false, `ppm/${spec.firm}/${spec.date}`, spec.detail);
  }
  return oneOrNone(data.ppm, spec.date, spec.firm, "preferred PM after upsert");
}
function ensureExtra(row, extra) {
  if (!Array.isArray(row.extra)) row.extra = [];
  return row.extra.some((item) => item.alb === extra.alb && item.opp === extra.opp && sameOrNull(item.kind) === sameOrNull(extra.kind));
}
function addPpmExtra(row, extra, candidateId, outcomes, operation, detail) {
  if (ensureExtra(row, extra)) {
    outcome(outcomes, candidateId, operation, false, `ppm/${row.firm}/${row.date}/extra`, detail);
    return;
  }
  row.extra.push(extra);
  outcome(outcomes, candidateId, operation, true, `ppm/${row.firm}/${row.date}/extra`, detail);
}

function fillApprovalDetail(data, spec, sources, candidateId, outcomes) {
  requireQuote(sources, spec.sourceId, spec.quoteId, spec.fragments);
  const row = oneOrNone(data.approval, spec.date, spec.firm, "approval");
  if (spec.create && !row) {
    data.approval.push({ date: spec.date, firm: spec.firm, alb: spec.alb, opp: spec.opp, oppName: spec.oppName, han: spec.han, detail: null });
    sortByDate(data.approval);
  }
  const target = oneOrNone(data.approval, spec.date, spec.firm, "approval after optional create");
  assert(target, `${spec.date}/${spec.firm}: approval component backfill requires the existing leadership wave`);
  for (const key of ["alb", "opp", "oppName", "han"]) if (key in spec)
    assert.equal(sameOrNull(target[key]), sameOrNull(spec[key]), `approval ${spec.date}/${spec.firm}/${key}: preserve stored net and leader identity`);
  let changed = !row && !!spec.create;
  if (target.detail == null) target.detail = {};
  for (const [who, components] of Object.entries(spec.detail)) {
    if (!target.detail[who]) target.detail[who] = {};
    for (const [component, value] of Object.entries(components)) {
      if (target.detail[who][component] == null) {
        target.detail[who][component] = value;
        changed = true;
      } else assert.equal(target.detail[who][component], value, `approval ${spec.date}/${spec.firm}/${who}/${component}: no overwrite`);
    }
    if (target.detail[who].app != null && target.detail[who].dis != null && target[who] != null)
      assert.equal(target.detail[who].app - target.detail[who].dis, target[who], `approval ${spec.date}/${spec.firm}/${who}: printed components reconcile with stored net`);
  }
  outcome(outcomes, candidateId, "gross leader components", changed, `approval/${spec.firm}/${spec.date}/detail`, spec.note);
}

export function freshwaterPooledRecord(sources) {
  requireQuote(sources, "fwDemo", "pool", ["last three", "total of 3160 voters since mid-November"]);
  requireQuote(sources, "fwDemo", "youngPpm", ["37 per cent", "27 per cent", "18 and 34"]);
  requireQuote(sources, "fwDemo", "middlePpm", ["44 per cent", "34 and 55", "34 per cent of women"]);
  requireQuote(sources, "fwDemo", "net", ["minus 6 among men aged 18 to 34", "minus 22 among women"]);
  requireQuote(sources, "fwDemo", "womenVi", ["younger women, with 32 per cent support apiece", "Coalition just 25 per cent"]);
  requireQuote(sources, "fwDemo", "menVi", ["Greens have just 20 per cent support", "Labor has 36 per cent and the Coalition 32 per cent"]);
  return {
    id: "freshwater-strategy-2025-01-pooled-age-gender",
    newsBankDocRef: sources.fwDemo.docref,
    newsBankReceipt: sources.fwDemo.receipt.replace(/^data\//, ""),
    pdf: sources.fwDemo.pdf.replace(/^data\//, ""),
    sourceUrl: sources.fwDemo.sourceUrl,
    evidenceScope: "bounded-historical-evidence-only",
    populationUse: "prohibited: pooled age-by-gender cells must not enter current crosstab-population rollers, age-only or gender-only margins, modelled group totals, ordinary waves or aggregates",
    sampleEff: null,
    pollster: "Freshwater Strategy",
    paper: "Australian Financial Review",
    page: "none (Web Edition; no numbered page)",
    title: sources.fwDemo.title,
    method: null,
    sample: 3160,
    subgroupSamples: null,
    published: "2025-01-27",
    fieldwork: "Aggregate of the last three AFR/Freshwater Strategy polls since mid-November 2024; exact pooled start and end dates not printed in this article",
    dateStart: null,
    dateEnd: null,
    pool: "Three-poll aggregate; not the ordinary 2025-01-19 wave and not a new ordinary wave",
    question: "Partial printed age-by-gender primary vote, preferred-PM and Dutton net-approval cells",
    dims: { ageGender: ["Men 18-34", "Women 18-34", "Men 34-55", "Women 34-55"] },
    parties: ["alp", "lnp", "grn", "onp", "oth"],
    overall: { alp: null, lnp: null, grn: null, onp: null, oth: null },
    expectedOverallSubtotal: 0,
    groups: {
      "Men 18-34": [36, 32, 20, null, null],
      "Women 18-34": [32, 25, 32, null, null],
      "Men 34-55": [null, null, null, null, null],
      "Women 34-55": [null, null, null, null, null],
    },
    expectedGroupTotals: { "Men 18-34": 88, "Women 18-34": 89, "Men 34-55": 0, "Women 34-55": 0 },
    groupQuotes: { "Men 18-34": ["menVi"], "Women 18-34": ["womenVi"], "Men 34-55": [], "Women 34-55": [] },
    preferredPmByAgeGender: {
      "Men 18-34": { Albanese: null, Dutton: 37, uncommitted: null, quoteId: "youngPpm" },
      "Women 18-34": { Albanese: null, Dutton: 27, uncommitted: null, quoteId: "youngPpm" },
      "Men 34-55": { Albanese: null, Dutton: 44, uncommitted: null, quoteId: "middlePpm" },
      "Women 34-55": { Albanese: null, Dutton: 34, uncommitted: null, quoteId: "middlePpm" },
    },
    duttonNetApprovalByAgeGender: {
      "Men 18-34": { net: -6, quoteId: "net" },
      "Women 18-34": { net: -22, quoteId: "net" },
    },
    quotes: clone(sources.fwDemo.quotes),
    read: "Only the four printed Dutton preferred-PM cells, two printed Dutton nets and two 18-34 primary triples are present. Albanese PPM shares, One Nation, Others, subgroup n, mode and exact pooled dates are not printed. The source labels are 18-34 and 34-55, never recoded to 35-54. Partial age-by-gender cells do not become age-only or gender-only margins or group-history-waves input.",
  };
}

function boundedUnrounded(data, historyPolls) {
  const cycleRow = oneOrNone(data.cyclePolls["2025"], "2025-04-16", "Freshwater Strategy", "Freshwater April 2025 cycle VI");
  assert(cycleRow, "Freshwater 2025-04-16 cycle row required");
  assert.equal(cycleRow.tpp_alp, 50);
  assert.equal(cycleRow.tpp_lnp, 50);
  assert.equal(cycleRow.tpp_alp + cycleRow.tpp_lnp, 100);
  const history = historyPolls.polls.filter((row) => row.house === "Freshwater" && row.end === "2025-04-16");
  assert.equal(history.length, 1, "one Freshwater history metadata row");
  const h = history[0];
  assert.deepEqual([h.start, h.end, h.n, h.method, h.base], ["2025-04-14", "2025-04-16", 1062, "online", "D+L"]);
  const approval = oneOrNone(data.cycleApproval["2022"], "2025-04-16", "Freshwater", "Freshwater April 2025 leader row");
  return {
    id: CANDIDATE.unrounded,
    disposition: "bounded-proof-only; no supported unrounded runtime 2PP field exists",
    pollster: "Freshwater Strategy",
    fieldworkEnd: "2025-04-16",
    basis: "respondent preferences",
    rounded: { alp: 50.0, lnp: 50.0, sum: 100 },
    unrounded: { alp: 50.3, lnp: 49.7, sum: 100 },
    existingModelInputsPreserved: { cyclePoll: clone(cycleRow), historyMetadata: clone(h), cycleApproval: clone(approval) },
    read: "The printed rounded 50/50 pair and all current primaries/model bases remain unchanged. The exact 50.3/49.7 respondent-preference pair is durable proof only, never an election-flow estimate or a replacement canonical 2PP. The article's separate leader-net discrepancy is also left untouched.",
  };
}

export function buildAdmission({ data, groupTables, historyPolls, sources }) {
  const outcomes = [];
  decemberPoll(data, sources, outcomes);

  const decPpm = ensurePpm(data, sources, {
    date: "2026-12-10", firm: "Newspoll", alb: 42, opp: 30, han: 28, oppName: "Taylor",
    sourceId: "npDec", quoteId: "ppmThreeWay", fragments: ["42 per cent", "Mr Taylor (30 per cent)", "Senator Hanson (28 per cent)"],
    detail: "Three-way preferred PM uses ppm.alb/opp/han with oppName Taylor.",
  }, CANDIDATE.december, outcomes);
  addPpmExtra(decPpm, { alb: 39, opp: 44 }, CANDIDATE.december, outcomes, "ordinary two-way preferred PM", "The traditional 39/44 head-to-head is an unkinded ppm.extra entry; its directly printed 17 uncommitted is not invented into a runtime field.");
  requireQuote(sources, "npDec", "ppmTwoWay", ["44 per cent to 39 per cent", "17 per cent of voters uncommitted"]);
  requireQuote(sources, "npDec", "ppmAllocated", ["Taylor maintained a lead of 53 per cent to 47 per cent", "after preferences were distributed between the top two leaders"]);
  addPpmExtra(decPpm, { alb: 47, opp: 53, kind: "2pmp" }, CANDIDATE.december, outcomes, "leader-only preference allocation", "The supported Newspoll forced-choice schema is ppm.extra[{alb:47,opp:53,kind:'2pmp'}], matching the existing 2026-11-19 Newspoll convention. It never enters polls.tpp_alp/tpp_lnp or altTpp.");

  fillApprovalDetail(data, {
    date: "2026-12-10", firm: "Newspoll", create: true, alb: -31, opp: -4, han: 0, oppName: "Taylor",
    detail: { alb: { app: 33, dis: 64 }, opp: { app: 39, dis: 43 }, han: { app: 48, dis: 48 } },
    sourceId: "npDec", quoteId: "albApproval", fragments: ["64 per cent", "33 per cent", "3 per cent uncommitted"],
    note: "Albanese, Taylor and Hanson gross satisfaction components use approval.detail.alb/opp/han; Angus Taylor is oppName Taylor.",
  }, sources, CANDIDATE.december, outcomes);
  requireQuote(sources, "npDec", "oppApproval", ["43 per cent", "39 per cent", "18 per cent uncommitted"]);
  requireQuote(sources, "npDec", "hanApproval", ["48 per cent", "4 per cent uncommitted"]);

  fillApprovalDetail(data, {
    date: "2026-02-26", firm: "Newspoll", alb: -15, opp: -3, han: null, oppName: "Taylor",
    detail: { alb: { app: 40, dis: 55 }, opp: { app: 35, dis: 38 } },
    sourceId: "npMar", quoteId: "gross", fragments: ["40 per cent", "55 per cent", "35 per cent", "38 per cent dissatisfied", "27 per cent uncommitted"],
    note: "Both printed pairs reconcile exactly to stored Albanese -15 and Taylor -3; no new 2PP is generated.",
  }, sources, CANDIDATE.febGross, outcomes);

  fillApprovalDetail(data, {
    date: "2026-10-29", firm: "Newspoll", alb: -23, opp: -10, han: -1, oppName: "Taylor",
    detail: { alb: { app: 36, dis: 59 }, opp: { dis: 47 } },
    sourceId: "npNov", quoteId: "oppDis", fragments: ["dissatisfaction with his performance (47 per cent)", "Senator Hanson (48 per cent)", "Mr Albanese (59 per cent)"],
    note: "Albanese 36/59 is complete. Taylor receives dis=47 only: app stays absent and 37 is NOT inferred from net -10. Existing Hanson 47/48 remains untouched.",
  }, sources, CANDIDATE.octPartial, outcomes);
  requireQuote(sources, "npNov", "albGross", ["36 per cent", "59 per cent dissatisfied"]);

  ensurePpm(data, sources, {
    date: "2026-01-18", firm: "Freshwater", alb: 45, opp: 32, han: null, oppName: "Ley",
    sourceId: "fwYougovJan", quoteId: "freshwaterPpm", fragments: ["preferred PM by 45–32"],
    detail: "Adds only ppm.alb=45/opp=32/oppName Ley; no house retag, new favourability components or fieldwork/sample changes.",
  }, CANDIDATE.freshwaterPpm, outcomes);

  fillApprovalDetail(data, {
    date: "2026-01-27", firm: "YouGov", alb: -16, opp: -31, han: null, oppName: "Ley",
    detail: { alb: { app: 39, dis: 55 } },
    sourceId: "fwYougovJan", quoteId: "yougovAlb", fragments: ["net approval was -16", "55% dissatisfied and 39% satisfied"],
    note: "Only Albanese's printed 39/55 pair is admitted; Ley remains net-only with no gross detail inferred.",
  }, sources, CANDIDATE.yougovGross, outcomes);

  const pooled = freshwaterPooledRecord(sources);
  const oldPooled = groupTables.tables.filter((row) => row.id === pooled.id);
  assert(oldPooled.length <= 1, `${pooled.id}: duplicate bounded record`);
  if (!oldPooled.length) {
    groupTables.tables.push(pooled);
    outcome(outcomes, CANDIDATE.pooled, "three-poll age-by-gender evidence", true, `newspapers-group-tables/${pooled.id}`, "Files only the supported bounded evidence store; no ordinary wave, group-history-wave or flattened age/gender dimension.");
  } else {
    assert.deepEqual(oldPooled[0], pooled, `${pooled.id}: preserve the existing bounded record exactly`);
    outcome(outcomes, CANDIDATE.pooled, "three-poll age-by-gender evidence", false, `newspapers-group-tables/${pooled.id}`, "Bounded pooled record already present and exact.");
  }

  requireQuote(sources, "spectreFinal", "net", ["Dutton was net -13", "Albanese was net -6"]);
  const spectre = oneOrNone(data.cycleApproval["2022"], "2025-04-28", "Spectre Strategy", "Spectre April 2025");
  assert(spectre, "Spectre Dutton candidate must already have been resolved by the other lane");
  assert.deepEqual([spectre.pmNet, spectre.oppNet, spectre.pmPpm, spectre.oppPpm], [-6, -13, 47, 35], "Spectre resolved values preserved; no duplicate row");
  outcome(outcomes, CANDIDATE.spectre, "opposition net favourability", false, "cycleApproval.2022/Spectre Strategy/2025-04-28", "Already resolved by another lane; verification only. This module never writes Spectre, Waters, Hanson or Bandt auxiliary CSV rows.");

  requireQuote(sources, "fwApr", "respondent2pp", ["50–50 tie by respondent preferences", "Before rounding, Labor led by 50.3–49.7", "sample of 1,062", "April 14–16"]);
  const unrounded = boundedUnrounded(data, historyPolls);
  outcomes.push({ candidateId: CANDIDATE.unrounded, operation: "unrounded respondent 2PP", status: "bounded-proof-only", target: "proof/supplementaryEvidence/unroundedFreshwater2025", detail: unrounded.read });

  requireQuote(sources, "npFebNull", "no2pp", ["Newspoll has not generated a two-party-preferred calculation"]);
  const febPoll = oneOrNone(data.polls, "2026-02-08", "Newspoll", "February 2026 null-2PP support");
  assert(febPoll, "February 2026 Newspoll row required for supporting null");
  assert.equal(febPoll.tpp_alp, null);
  assert.equal(febPoll.tpp_lnp, null);
  outcomes.push({ candidateId: CANDIDATE.null2pp, operation: "source-validated existing null 2PP", status: "corroborated-no-change", target: "polls/Newspoll/2026-02-08/tpp", detail: "The official article expressly supports the existing null pair. No calculated 2PP, altTpp row or leadership-preference substitute is added." });

  const decPoll = oneOrNone(data.polls, "2026-12-10", "Newspoll", "December final invariant");
  assert.equal(decPoll.tpp_alp, null);
  assert.equal(decPoll.tpp_lnp, null);
  assert.equal(oneOrNone(data.altTpp, "2026-12-10", "Newspoll", "December alternate VI pairing"), null);
  return {
    data, groupTables, outcomes,
    supplementaryEvidence: { unroundedFreshwater2025: unrounded },
    boundedEvidenceRecords: { freshwaterPooledAgeGender: pooled },
  };
}

const IMAGE_ONLY_HOLDS = [
  { sourceId: "npDec", marker: "Federal Newspoll Standard", supportedFields: "Only article-text primaries, n and the named leadership readings are admitted. No cells from the inaccessible table image, including any voting-intention 2PP, are guessed.", },
  { sourceId: "npNov", marker: "NPCabinet1Nov26", supportedFields: "Only the prose Albanese 36/59 pair and Taylor dis=47 are used. Cabinet-table cells not present as article text are held.", },
  { sourceId: "npFebNull", marker: "NPNP8Feb26", supportedFields: "The explicit no-2PP sentence supports null; no image-only table value is reconstructed.", },
];

export async function runAdmission({ apply = false, writeProof = true, root = ROOT } = {}) {
  const sources = await verifySources(root);
  const data = readJson(root, "data/polls.json");
  const historyPolls = readJson(root, "data/history-polls-2004-2025.json");
  const groupTables = readJson(root, "data/newspapers-group-tables.json");
  const before = {
    "data/polls.json": JSON.stringify(data, null, 2) + "\n",
    "data/newspapers-group-tables.json": JSON.stringify(groupTables, null, 2) + "\n",
  };
  const result = buildAdmission({ data, groupTables, historyPolls, sources });
  const after = {
    "data/polls.json": JSON.stringify(result.data, null, 2) + "\n",
    "data/newspapers-group-tables.json": JSON.stringify(result.groupTables, null, 2) + "\n",
  };
  const filesThatWouldChange = Object.keys(before).filter((file) => before[file] !== after[file]);
  const canonicalFilesWritten = [];
  if (apply) {
    for (const file of filesThatWouldChange) {
      writeJsonAtomic(path.join(root, file), file === "data/polls.json" ? result.data : result.groupTables);
      canonicalFilesWritten.push(file);
    }
  }
  const proof = {
    schema: 1,
    type: "bounded-newsbank-2025-2026-admission-preparation",
    status: apply ? "coordinator-requested application completed" : "prepared but NOT applied to canonical data",
    coverageClaim: "Bounded candidate preparation only. No complete NewsBank, poll-series or 2025–2026 coverage conclusion is made.",
    application: {
      applyRequested: apply,
      filesThatWouldChange,
      canonicalFilesWritten,
      proofFile: writeProof ? PROOF_FILE : null,
      builds: 0,
      commits: 0,
      canonicalCsvWrites: 0,
      canonicalGroupHistoryWrites: 0,
      generatedHtmlOrAssetWrites: 0,
    },
    supportedSchemaDecisions: {
      decemberPpmThreeWay: "ppm {alb:42,opp:30,han:28,oppName:'Taylor'}",
      decemberPpmOrdinaryTwoWay: "ppm.extra[{alb:39,opp:44}] (traditional head-to-head; printed 17 uncommitted remains proof only)",
      decemberLeaderPreferenceAllocation: "ppm.extra[{alb:47,opp:53,kind:'2pmp'}] (the existing forced-choice Newspoll schema); NEVER voting-intention 2PP or altTpp",
      decemberViTwoParty: "polls.tpp_alp=null and polls.tpp_lnp=null; no leader-derived substitute",
      decemberOthers: "ind=8 and oth=null, matching current Newspoll's combined independents/minor-parties convention",
      octoberTaylor: "approval.detail.opp={dis:47}; no satisfaction 37 inferred",
      freshwaterUnrounded: "bounded supplementary proof only because current canonical models consume the printed rounded 50/50 pair and no supported unrounded field exists",
    },
    outcomes: result.outcomes,
    supplementaryEvidence: result.supplementaryEvidence,
    boundedEvidenceRecords: result.boundedEvidenceRecords,
    imageOnlyHolds: IMAGE_ONLY_HOLDS.map((hold) => ({ ...hold, docref: sources[hold.sourceId].docref })),
    openConsiderations: [
      "Freshwater's three-poll pooled analysis has no exact pooled fieldwork dates, subgroup n or complete Albanese PPM/primary table. Its custom cells remain isolated in the bounded evidence store, never group-history-waves or an ordinary wave.",
      "The unrounded Freshwater respondent pair is preserved here without changing cyclePolls, cycleApproval, history-polls-2004-2025.json or any model sum/input.",
      "Current official December Newspoll rows are treated as already supported where they match. A NewsBank calendar note is required only if this module has to create the fallback wave, never appended to the later official row.",
      "The retained NewsBank PDFs are full-text renditions, not photographic pollster tables. Named but non-text table images yield no additional figures.",
    ],
    sourceVerification: {
      parser: "../../.matilda/newsbank-lib.mjs article()",
      retainedSourceCount: Object.keys(sources).length,
      literalQuotationCount: 24,
      metadataAndReceiptChecks: "docref/title/date/source/author/wordCount; full body equality; retained HTML and PDF SHA-256; PDF signature",
      sources,
    },
  };
  if (writeProof) writeJsonAtomic(path.join(root, PROOF_FILE), proof);
  return { ...result, proof, filesThatWouldChange, canonicalFilesWritten };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const apply = process.argv.includes("--apply");
  const result = await runAdmission({ apply });
  console.log(JSON.stringify({
    status: result.proof.status,
    filesThatWouldChange: result.filesThatWouldChange,
    canonicalFilesWritten: result.canonicalFilesWritten,
    proof: PROOF_FILE,
    sourcesVerified: 8,
    literalQuotationsVerified: 24,
  }, null, 2));
}
