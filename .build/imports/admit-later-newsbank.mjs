#!/usr/bin/env node
/* Apply the already source-validated 2022–2025 NewsBank admission plan.
   No network access. --apply is the only mode that writes data; the default
   verifies idempotently. The retained PDF, capture, receipt and docref are
   checked again at the point of use, not inferred from a path convention. */
import { articleLink } from "../poll-articles.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MAIN = path.resolve(ROOT, "../..");
const PLAN = path.join(MAIN, ".matilda/later-news-analysis/admission-plan.json");
const INDEX = path.join(MAIN, ".matilda/newsbank-retention-later-index.json");
const PROOF = ".build/historical-poll-src/later-newsbank-admissions-proof.json";
const APPLY = process.argv.includes("--apply");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const one = (rows, label) => { assert.equal(rows.length, 1, `${label}: one record required`); return rows[0]; };
const SOURCE_FILES = {
  np2022: ["np-2022-07-31-official.html", "news/18B9CC96361F02D0"],
  np2023: ["np-2023-04-23-official.html", "news/1911790DE970BFD8"],
  pool2023apr: ["np-demo-2023-04-14-official.html", "news/190E815A59A429C8"],
  pool2023dec: ["np-demo-2023-12-26-official.html", "news/1962F0DF0E8792F0"],
  np2024jun: ["np-2024-06-30-official.html", "news/19A0828926C02E68"],
  pool2024mar: ["np-demo-2024-03-31-official.html", "news/198284689E967990"],
  pool2024sep: ["np-demo-2024-09-29-official.html", "news/19BE88A224794F90"],
  pool2024dec: ["np-demo-2024-12-25-official.html", "news/19DB2AFA5D5074A0"],
  conv2025apr: ["np-2025-04-20-conversation.html", "news/1A01513792E1C938"],
  conv2025final: ["np-final-2025-05-02-conversation.html", "news/1A05472FB2408850"],
  conv2025dec: ["resolve-2025-12-08-conversation.html", "news/1A4DF6C0516E8E10"],
  conv2025nov: ["redbridge-2025-11-18-conversation.html", "news/1A476016E987E988"],
};
const media = await import(pathToFileURL(path.join(MAIN, ".matilda/newsbank-lib.mjs")).href);
let plan, retained;

function verifyRetained() {
  plan = JSON.parse(fs.readFileSync(PLAN, "utf8"));
  const index = JSON.parse(fs.readFileSync(INDEX, "utf8"));
  assert.equal(index.length, 21, "the full existing 2021 and 2022–25 retention index");
  assert.equal(plan.sources.length, 12, "all twelve planned later captures");
  const byDocref = new Map(index.map((entry) => [entry.docref, entry]));
  retained = {};
  let quotationCount = 0;
  for (const source of plan.sources) {
    const id = source.id;
    assert(SOURCE_FILES[id], `${id}: registered capture`);
    const [filename, docref] = SOURCE_FILES[id];
    assert.equal(source.docref, docref, `${id}: plan docref matches capture mapping`);
    const raw = fs.readFileSync(path.join(MAIN, ".matilda/newsbank-dom-captures", filename));
    assert.equal(sha(raw), source.sha256, `${id}: source plan capture bytes`);
    const doc = media.article(raw.toString("utf8"));
    assert.equal(doc.docref, docref, `${id}: document ref from full article`);
    assert.equal(doc.title, source.title, `${id}: plan headline`);
    const item = byDocref.get(docref);
    assert(item, `${id}: retention index entry`);
    assert.equal(item.metadata.title, doc.title, `${id}: PDF title mapping`);
    const receipt = JSON.parse(fs.readFileSync(path.join(ROOT, item.receipt), "utf8"));
    assert.equal(receipt.docref, docref, `${id}: receipt identity`);
    assert.equal(receipt.captureSha256, sha(raw), `${id}: receipt capture bytes`);
    assert.equal(receipt.bodyHtml, doc.bodyHtml, `${id}: complete article, not a snippet`);
    assert.equal(receipt.pdfSha256, sha(fs.readFileSync(path.join(ROOT, item.pdf))), `${id}: PDF bytes match receipt`);
    assert.equal(receipt.htmlSha256, sha(fs.readFileSync(path.join(ROOT, receipt.html))), `${id}: HTML bytes match receipt`);
    for (const [quoteId, quotation] of Object.entries(source.quotes)) {
      assert(doc.text.includes(quotation), `${id}/${quoteId}: exact full-article substring`);
      quotationCount++;
    }
    retained[id] = { ...source, item, receipt, url: articleLink(item.pdf), text: doc.text };
  }
  for (const support of plan.supportingTexts || []) {
    const primary = fs.readFileSync(path.join(ROOT, support.file), "utf8");
    for (const [quoteId, quotation] of Object.entries(support.quotes || {})) {
      assert(primary.includes(quotation), `${support.id}/${quoteId}: direct retained official-report substring`);
      quotationCount++;
    }
  }
  assert.equal(quotationCount, 147, "all planned article and official-report quotations independently rechecked");
  /* The other nine, earlier 2021 records are coordinator-owned. Verify their
     PDFs and identities too, but leave their data untouched. */
  for (const item of index) {
    assert.equal(item.receipt, `data/${item.pdf.replace(/^data\//, "").replace(/\.pdf$/, ".receipt.json")}`, `${item.docref}: co-located receipt`);
    const receipt = JSON.parse(fs.readFileSync(path.join(ROOT, item.receipt), "utf8"));
    assert.equal(receipt.docref, item.docref, `${item.docref}: indexed identity`);
    assert.equal(receipt.pdf, item.pdf, `${item.docref}: indexed PDF path`);
    assert.equal(receipt.pdfSha256, sha(fs.readFileSync(path.join(ROOT, item.pdf))), `${item.docref}: indexed PDF hash`);
  }
  return retained;
}

function sourceLinks(id) {
  const s = retained[id];
  return {
    newsBankDocRef: s.docref,
    newsBankReceipt: s.item.receipt.replace(/^data\//, ""),
    pdf: s.item.pdf.replace(/^data\//, ""),
    sourceUrl: s.url,
  };
}
function quotes(id, wanted) {
  return Object.fromEntries(wanted.map((key) => [key, retained[id].quotes[key]]));
}
function notesFor(id, text) {
  return `${plan.sources.find((s) => s.id === id).title}; NewsBank ${retained[id].docref}; ${text}`;
}

const POOL_PARTIES = ["alp", "lnp", "grn", "onp", "oth"];
const POOL_SCOPE = {
  evidenceScope: "bounded-historical-evidence-only",
  populationUse: "prohibited: do not use for current crosstab-population rollers, modelled group totals or aggregates",
  sampleEff: null,
};
/* The objects below are data-only. Each primary cell maps to one of the literal
   quotations in the retained source, and partial rows deliberately retain nulls. */
function pooledRecords() {
  const out = [];
  const common = (sourceId, sample, mode = null) => ({
    ...sourceLinks(sourceId), ...POOL_SCOPE,
    pollster: "Newspoll (pooled)", paper: "The Australian", page: "none (Web Edition; no numbered page)",
    title: retained[sourceId].title, method: mode,
    sample, subgroupSamples: null,
  });
  {
    const sourceId = "pool2023apr", q = quotes(sourceId, ["housing", "mortgage", "mortgageTpp", "youngTpp", "youngPrimary", "youngGrn", "youngAlp", "vic", "vicTpp", "otherStates", "qld", "sa", "nsw", "menConflict", "pool"]);
    out.push({
      id: "newspoll-2023-q1-pooled-two-party-and-prose-variants", ...common(sourceId, 4756),
      published: "2023-04-14", fieldwork: "1 February–3 April 2023", dateStart: "2023-02-01", dateEnd: "2023-04-03",
      pool: "quarterly aggregate of ordinary Newspolls; no additional ordinary wave is created",
      question: "Selected directly printed primary and ALP-v-Coalition two-party cells; not a reconstructed table",
      dims: { state: ["NSW", "VIC", "QLD", "SA", "WA"], gender: ["Men"], age: ["18–34"], housing: ["Own outright", "Mortgage"] }, parties: POOL_PARTIES,
      overall: Object.fromEntries(POOL_PARTIES.map((p) => [p, null])), expectedOverallSubtotal: 0,
      groups: { NSW: [38, 35, null, null, null], VIC: [41, 33, null, null, null], QLD: [33, 39, null, null, null], SA: [38, 35, null, null, null], WA: [40, 33, null, null, null], Men: [39, 36, null, null, null], "18–34": [43, 21, 24, null, null], "Own outright": [31, 46, null, null, null], Mortgage: [41, 33, null, null, null] },
      expectedGroupTotals: { NSW: 73, VIC: 74, QLD: 72, SA: 73, WA: 73, Men: 75, "18–34": 88, "Own outright": 77, Mortgage: 74 },
      groupQuotes: { NSW: ["nsw"], VIC: ["vic"], QLD: ["qld"], SA: ["sa"], WA: ["otherStates"], Men: ["menConflict"], "18–34": ["youngPrimary", "youngGrn", "youngAlp"], "Own outright": ["housing"], Mortgage: ["mortgage"] },
      twoParty: { "18–34": { alp: 69, lnp: 31 }, Mortgage: { alp: 56, lnp: 44 }, VIC: { alp: 58, lnp: 42 } },
      twoPartyQuotes: { "18–34": "youngTpp", Mortgage: "mortgageTpp", VIC: "vicTpp" }, quotes: q,
      primaryDiscrepanciesHeld: {
        Mortgage: "article ALP 41/LNP 33; existing complete table 37/35",
        "Own outright": "article ALP 31/LNP 46; existing complete table 33/44",
        Men: "article ALP 39/LNP 36; existing complete table 39/34",
      },
      gaps: ["No nationwide two-party pair is printed", "No interview mode or per-group n is inferred", "Only the 362–1414 state-n range is printed; it allocates no state sample", "The three primary discrepancies remain open and are not imposed on group-history-waves"],
    });
  }
  {
    const sourceId = "pool2023dec", q = quotes(sourceId, ["ageTpp", "gender", "genderGrn", "overallTpp", "stateTpp", "vic", "waSa", "pool", "young", "youngOldTpp", "nswApproval", "qldPpm", "nationalPpm", "greensCuts", "moreCuts"]);
    out.push({
      id: "newspoll-2023-q4-pooled-two-party-and-demographics", ...common(sourceId, 3655),
      published: "2023-12-26", fieldwork: "31 October–15 December 2023", dateStart: "2023-10-31", dateEnd: "2023-12-15",
      pool: "quarterly aggregate dated by its fieldwork, four days after the ordinary 17 December Newspoll's publication date and never publication-keyed",
      question: "Selected printed primary cells, ALP-v-Coalition two-party pairs and explicit group readings; partial evidence only",
      dims: { state: ["NSW", "VIC", "QLD", "SA", "WA"], gender: ["Men", "Women"], age: ["18–34", "35–49", "50–64", "65+"], working: ["Part time", "Unemployed"], income: ["$100k–$149k"], education: ["University"], religion: ["No religion"], housing: ["Renting"] }, parties: POOL_PARTIES,
      overall: Object.fromEntries(POOL_PARTIES.map((p) => [p, null])), expectedOverallSubtotal: 0,
      groups: { NSW: [32, null, null, null, null], VIC: [34, 34, 15, null, null], QLD: [27, null, null, null, null], SA: [null, null, null, null, null], WA: [37, 37, null, null, null], Men: [37, 36, null, null, null], Women: [30, 36, 16, null, null], "18–34": [null, 22, 25, null, null], "35–49": [null, null, null, null, null], "50–64": [null, null, null, null, null], "65+": [null, null, null, null, null], "Part time": [null, null, 19, null, null], Unemployed: [null, null, 22, null, null], "$100k–$149k": [null, null, 17, null, null], University: [null, null, 16, null, null], "No religion": [null, null, 19, null, null], Renting: [null, null, 20, null, null] },
      expectedGroupTotals: { NSW: 32, VIC: 83, QLD: 27, SA: 0, WA: 74, Men: 73, Women: 82, "18–34": 47, "35–49": 0, "50–64": 0, "65+": 0, "Part time": 19, Unemployed: 22, "$100k–$149k": 17, University: 16, "No religion": 19, Renting: 20 },
      groupQuotes: { NSW: ["stateTpp"], VIC: ["vic"], QLD: ["stateTpp"], SA: ["waSa"], WA: ["waSa"], Men: ["gender"], Women: ["gender", "genderGrn"], "18–34": ["young"], "35–49": ["ageTpp"], "50–64": ["ageTpp"], "65+": ["youngOldTpp"], "Part time": ["greensCuts"], Unemployed: ["greensCuts"], "$100k–$149k": ["moreCuts"], University: ["moreCuts"], "No religion": ["moreCuts"], Renting: ["greensCuts"] },
      twoParty: { overall: { alp: 52, lnp: 48 }, NSW: { alp: 51, lnp: 49 }, QLD: { alp: 46, lnp: 54 }, VIC: { alp: 55, lnp: 45 }, WA: { alp: 54, lnp: 46 }, SA: { alp: 53, lnp: 47 }, Men: { alp: 53, lnp: 47 }, Women: { alp: 52, lnp: 48 }, "18–34": { alp: 66, lnp: 34 }, "35–49": { alp: 53, lnp: 47 }, "50–64": { alp: 48, lnp: 52 }, "65+": { alp: 41, lnp: 59 } },
      twoPartyQuotes: { overall: "overallTpp", NSW: "stateTpp", QLD: "stateTpp", VIC: "vic", WA: "waSa", SA: "waSa", Men: "genderGrn", Women: "genderGrn", "18–34": "youngOldTpp", "35–49": "ageTpp", "50–64": "ageTpp", "65+": "youngOldTpp" }, quotes: q,
      gaps: ["Mode and exact subgroup sample sizes are not printed", "Unemployed remains a separately named printed group, not silently remapped to working=Other", "Prior-quarter comparisons are not extra waves", "No pooled leader reading is converted into ordinary cycleApproval"],
    });
  }
  {
    const sourceId = "pool2024mar", q = quotes(sourceId, ["national", "men", "women", "young", "vic", "sa", "stateDirections", "seatNarrative", "leaderPool", "oppPool", "pool", "stateN"]);
    out.push({
      id: "newspoll-2024-q1-pooled-two-party-and-average-leadership", ...common(sourceId, 3691),
      published: "2024-03-31", fieldwork: "31 January–22 March 2024", dateStart: "2024-01-31", dateEnd: "2024-03-22",
      pool: "quarterly averaged Newspolls, separate from the ordinary 22 March wave",
      question: "Selected printed primary cells and two-party pairs; pooled-average leader nets only",
      dims: { gender: ["Men"], age: ["18–34"], state: ["VIC"] }, parties: POOL_PARTIES,
      overall: Object.fromEntries(POOL_PARTIES.map((p) => [p, null])), expectedOverallSubtotal: 0,
      groups: { Men: [31, null, null, null, null], "18–34": [33, 27, 24, null, null], VIC: [null, null, 16, null, null] },
      expectedGroupTotals: { Men: 31, "18–34": 84, VIC: 16 }, groupQuotes: { Men: ["men"], "18–34": ["young"], VIC: ["vic"] },
      twoParty: { overall: { alp: 52, lnp: 48 }, Men: { alp: 50, lnp: 50 }, Women: { alp: 53, lnp: 47 }, VIC: { alp: 55, lnp: 45 }, SA: { alp: 54, lnp: 46 } },
      twoPartyQuotes: { overall: "national", Men: "men", Women: "women", VIC: "vic", SA: "sa" },
      directionOnlyTwoParty: { WA: "Coalition lead; no exact pair", QLD: "Coalition lead; no exact pair", NSW: "Level; no exact pair" },
      seatNarrative: "Conditional commentary about a possible four-seat total loss is not voting intention, a seat-poll question or an MRP model output",
      quotes: q, gaps: ["Mode and every subgroup n are unprinted", "SA/WA/NSW primary pairs are not recovered from margins", "Pooled averaged leader nets do not become ordinary approval waves"],
    });
  }
  {
    const sourceId = "pool2024sep", q = quotes(sourceId, ["olderTpp", "youngTpp", "nsw", "vic", "vicTpp", "qld", "wa", "sa", "saTpp", "poolMode", "stateN"]);
    out.push({
      id: "newspoll-2024-q3-pooled-two-party", ...common(sourceId, 5035, "online"),
      published: "2024-09-29", fieldwork: "15 July–20 September 2024", dateStart: "2024-07-15", dateEnd: "2024-09-20",
      pool: "quarterly pooled Newspolls, interviewed online at the whole-pool level as explicitly printed",
      question: "Selected printed state primary cells and state/age two-party pairs; no full demographic table",
      dims: { state: ["NSW", "VIC", "QLD", "WA", "SA"] }, parties: POOL_PARTIES,
      overall: Object.fromEntries(POOL_PARTIES.map((p) => [p, null])), expectedOverallSubtotal: 0,
      groups: { NSW: [30, 38, 12, 7, null], VIC: [31, 38, null, null, null], QLD: [30, 43, null, null, null], WA: [36, 39, null, null, null], SA: [36, 35, null, null, null] },
      expectedGroupTotals: { NSW: 87, VIC: 69, QLD: 73, WA: 75, SA: 71 },
      groupQuotes: { NSW: ["nsw"], VIC: ["vic"], QLD: ["qld"], WA: ["wa"], SA: ["sa"] },
      twoParty: { "18–34": { alp: 62, lnp: 38 }, "50–64": { alp: 45, lnp: 55 }, VIC: { alp: 52, lnp: 48 }, QLD: { alp: 46, lnp: 54 }, WA: { alp: 52, lnp: 48 }, SA: { alp: 54, lnp: 46 } },
      twoPartyQuotes: { "18–34": "youngTpp", "50–64": "olderTpp", VIC: "vicTpp", QLD: "qld", WA: "wa", SA: "saTpp" }, quotes: q,
      gaps: ["No national or NSW exact two-party pair is printed", "The 374–1592 state-n range allocates no subgroup n", "Seat-loss narratives do not become observed VI or seats fields"],
    });
  }
  {
    const sourceId = "pool2024dec", q = quotes(sourceId, ["genderTie", "overallTpp", "middleAge", "youngOldTpp", "vic", "nswQld", "wa", "qld", "vicApproval", "vicDisapproval", "duttonVic", "ppmMargins", "poolMode"]);
    out.push({
      id: "newspoll-2024-q4-pooled-two-party-and-demographics", ...common(sourceId, 3775, "online"),
      published: "2024-12-25", fieldwork: "7 October–6 December 2024", dateStart: "2024-10-07", dateEnd: "2024-12-06",
      pool: "quarterly pooled Newspolls, printed 25 December and never keyed to publication instead of 6 December fieldwork",
      question: "Selected printed primary and exact ALP-v-Coalition two-party pairs only; ambiguous directions remain notes",
      dims: { age: ["35–49"], state: ["VIC", "NSW", "QLD"] }, parties: POOL_PARTIES,
      overall: Object.fromEntries(POOL_PARTIES.map((p) => [p, null])), expectedOverallSubtotal: 0,
      groups: { "35–49": [31, 37, null, null, null], VIC: [30, 39, null, null, null], NSW: [32, 40, 10, null, null], QLD: [29, 41, null, null, null] },
      expectedGroupTotals: { "35–49": 68, VIC: 69, NSW: 82, QLD: 70 },
      groupQuotes: { "35–49": ["middleAge"], VIC: ["vic"], NSW: ["nswQld"], QLD: ["qld"] },
      twoParty: { overall: { alp: 50, lnp: 50 }, VIC: { alp: 50, lnp: 50 }, NSW: { alp: 50, lnp: 50 }, WA: { alp: 54, lnp: 46 }, QLD: { alp: 47, lnp: 53 }, "18–34": { alp: 63, lnp: 37 }, "65+": { alp: 38, lnp: 62 } },
      twoPartyQuotes: { overall: "overallTpp", VIC: "vic", NSW: "nswQld", WA: "wa", QLD: "qld", "18–34": "youngOldTpp", "65+": "youngOldTpp" },
      directionOnly: { "35–49": "Even contest; exact 50/50 pair not inferred", gender: "Both genders 'split 50-50 on the two major parties'; basis not explicitly two-party preferred and existing primaries are not tied" },
      quotes: q, gaps: ["No 35–49 or gender pair is fabricated from the qualitative balance", "The 280–1193 state-n range assigns no state n", "Preferred-PM margins are not converted to pairs without shares"],
    });
  }
  for (const record of out) {
    assert(Object.hasOwn(record, "sample"), `${record.id}: pool sample null or printed`);
    const labels = Object.values(record.dims).flat().sort();
    assert.deepEqual(Object.keys(record.groups).sort(), labels, `${record.id}: only declared subgroups`);
    for (const [group, cells] of Object.entries(record.groups)) {
      assert.equal(cells.length, POOL_PARTIES.length, `${record.id}/${group}: a null-preserving cell for every party field`);
      assert.equal(cells.reduce((s, v) => s + (v ?? 0), 0), record.expectedGroupTotals[group], `${record.id}/${group}: exact printed subtotal only`);
    }
    for (const [group, pair] of Object.entries(record.twoParty)) {
      assert.equal(pair.alp + pair.lnp, 100, `${record.id}/${group}: pair adds to exactly 100 without inferred remainder`);
      const quoteId = record.twoPartyQuotes[group];
      assert(quoteId && record.quotes[quoteId], `${record.id}/${group}: pair has retained quotation`);
    }
    for (const [group, qs] of Object.entries(record.groupQuotes)) for (const quoteId of qs) assert(record.quotes[quoteId], `${record.id}/${group}: primary quote exists`);
    const source = Object.values(retained).find((s) => s.docref === record.newsBankDocRef);
    for (const id of Object.keys(record.quotes)) assert.equal(record.quotes[id], source.quotes[id], `${record.id}/${id}: quotation maps directly to retained source`);
  }
  return out;
}

function pooledLeadershipRecords() {
  const common = (sourceId, sample, method = null) => ({
    ...sourceLinks(sourceId), pollster: "Newspoll (pooled)", paper: "The Australian",
    page: "none (Web Edition; no numbered page)", title: retained[sourceId].title,
    sample, method, subgroupSamples: null,
    evidenceScope: "subgroup-leadership-evidence-only; not ordinary leadership-wave input or group-primary shares",
    populationUse: "prohibited: leadership aggregates, current crosstab population rollers and modelled group totals",
  });
  const out = [];
  {
    const id = "pool2023dec";
    out.push({
      id: "newspoll-2023-q4-pooled-preferred-pm-and-nsw-approval", ...common(id, 3655),
      published: "2023-12-26", pool: "31 October–15 December 2023 quarterly analysis", dateStart: "2023-10-31", dateEnd: "2023-12-15",
      ppm: { overall: { Albanese: 46, Dutton: 35, uncommitted: null, quoteId: "nationalPpm" }, byState: { Queensland: { Albanese: 40, Dutton: 41, uncommitted: null, quoteId: "qldPpm" } } },
      satisfaction: { byState: { NSW: { Albanese: { approve: 39, disapprove: null, net: null }, quoteId: "nswApproval" } } },
      quotes: quotes(id, ["nationalPpm", "qldPpm", "nswApproval"]),
      read: "Pooled preferred-PM and state subgroup approval only. Overall Albanese 46 / Dutton 35 does not create an ordinary 15 December wave. NSW approval is 39 only; its dissatisfaction and net are unknown. No subgroup n or mode is inferred.",
    });
  }
  {
    const id = "pool2024mar";
    out.push({
      id: "newspoll-2024-q1-pooled-average-net-satisfaction", ...common(id, 3691),
      published: "2024-03-31", pool: "31 January–22 March ordinary-wave net-satisfaction averages; not a single poll", dateStart: "2024-01-31", dateEnd: "2024-03-22",
      averageNetSatisfaction: { overall: { Albanese: -8, Dutton: -14, quoteIds: { Albanese: "leaderPool", Dutton: "oppPool" } } },
      quotes: quotes(id, ["leaderPool", "oppPool", "pool", "stateN"]),
      read: "Only the printed first-quarter averaged nets Albanese -8 and Dutton -14. They remain bounded pooled-average evidence, never a cycleApproval date-keyed wave and never gross satisfaction pairs.",
    });
  }
  {
    const id = "pool2024dec";
    out.push({
      id: "newspoll-2024-q4-pooled-victoria-leadership", ...common(id, 3775, "online"),
      published: "2024-12-25", pool: "7 October–6 December 2024 quarterly analysis", dateStart: "2024-10-07", dateEnd: "2024-12-06",
      satisfaction: { byState: { Victoria: { Albanese: { approve: 41, disapprove: 53, net: -12 }, Dutton: { approve: null, disapprove: null, net: -12 }, quoteIds: { AlbaneseApprove: "vicApproval", AlbaneseDisapprove: "vicDisapproval", DuttonNet: "duttonVic" } } } },
      preferredPmMargins: { WesternAustralia: { leader: "Albanese", points: 14, quoteId: "ppmMargins" }, SouthAustralia: { leader: "Albanese", points: 14, quoteId: "ppmMargins" }, NSW: { leader: "Albanese", points: 4, quoteId: "ppmMargins" }, Queensland: { direction: "Dutton ahead; no exact margin printed in this sentence", quoteId: "ppmMargins" } },
      quotes: quotes(id, ["vicApproval", "vicDisapproval", "duttonVic", "ppmMargins", "poolMode"]),
      read: "Victorian Albanese 41 approve / 53 disapprove = -12; Dutton -12 has no printed components. These are pooled quarter leadership cuts, not ordinary cycleApproval. Preferred-PM margins/directions are not converted to pairs, and no group n is invented.",
    });
  }
  for (const record of out) {
    const source = Object.values(retained).find((s) => s.docref === record.newsBankDocRef);
    for (const [id, quote] of Object.entries(record.quotes)) assert.equal(quote, source.quotes[id], `${record.id}/${id}: quotation verified against same retained source`);
  }
  return out;
}

function demosSubgroupRecord() {
  const sourceId = "conv2025final";
  return {
    id: "demosau-2025-04-30-preferred-pm-party-cohorts",
    ...sourceLinks(sourceId), published: "2025-05-02", pollster: "DemosAU", paper: "The Conversation",
    sample: 4100, fieldwork: "27–30 April 2025", method: null,
    evidenceScope: "bounded-historical-evidence-only", populationUse: "prohibited: do not substitute cohort shares for national PPM, preference flows or independent ordinary waves",
    question: "Albanese versus Dutton preferred PM, by current party of first preference",
    byGroup: {
      "All voters": { Albanese: 46, Dutton: 34, uncommitted: null },
      "Greens voters": { Albanese: 71, Dutton: 10, uncommitted: null },
      "Independent voters": { Albanese: 57, Dutton: 20, uncommitted: null },
      "Other voters": { Albanese: 36, Dutton: 27, uncommitted: null },
      "One Nation voters": { Albanese: 21, Dutton: 43, uncommitted: null },
      "Trumpet of Patriots voters": { Albanese: 30, Dutton: 37, uncommitted: null },
    },
    quotes: quotes(sourceId, ["demosMain", "demosSubgroups"]),
    read: "Directly quoted cohort pairs only. No cohort uncommitted, subgroup n, client or mode is inferred. This ordinary wave's subgroup evidence does not get another wave in polls/cycleApproval.",
  };
}

function fill(row, key, value) {
  if (row[key] == null && value !== undefined) row[key] = value;
  else if (value !== undefined && key !== "sourceNote") assert.deepEqual(row[key], value, `${key}: preserve existing evidence`);
}
function fillMetadata(row, fields) {
  for (const [key, value] of Object.entries(fields)) {
    if (key === "sourceNote" && row.sourceNote) assert(row.sourceNote.includes(fields.url.split("/").pop().replace(/\.pdf$/, "")) || row.sourceNote.includes(fields.sourceNote.split("NewsBank ")[1].split(";")[0]), "sourceNote: same retained source");
    else fill(row, key, value);
  }
}
function ordinaryMetadata() {
  const viSpecs = [
    { date: "2022-07-30", firm: "Newspoll-YouGov", source: "np2022", sample: 1508, dateStart: "2022-07-27", published: "2022-07-31", client: "The Australian", note: "Exclusive Newspoll for The Australian. UAP 2 plus other minor parties/independents 10 = the stored Others 12; no UAP schema invented. Article prints no interview mode." },
    { date: "2023-04-22", firm: "Newspoll", source: "np2023", sample: 1514, dateStart: "2023-04-19", published: "2023-04-23", client: "The Australian", note: "Exclusive Newspoll for The Australian; Wednesday–Saturday existing window retained. Article prints no interview mode." },
    { date: "2024-06-28", firm: "Newspoll", source: "np2024jun", sample: 1260, dateStart: "2024-06-24", published: "2024-06-30", client: "The Australian", note: "Exclusive Newspoll for The Australian; interviewed online as explicitly printed." },
    { date: "2025-04-17", firm: "Newspoll", source: "conv2025apr", sample: 1263, dateStart: "2025-04-14", published: "2025-04-20", note: "Published Newspoll 52–48. Conversation's separate ~53–47 2022-election-flow sensitivity is not a second poll or a respondent-allocation replacement. Client and mode are not printed in this capture." },
    { date: "2025-05-01", firm: "Newspoll", source: "conv2025final", sample: 1270, dateStart: "2025-04-28", published: "2025-05-02", note: "Published Newspoll 52.5–47.5; separate ~53–47 2022-flow comparison is not a new wave. Client and mode are not printed in this capture." },
    { date: "2025-04-29", firm: "DemosAU", source: "conv2025final", sample: 1974, dateStart: "2025-04-27", published: "2025-05-01", client: "Gazette News", releaseUrl: "https://demosau.com/wp-content/uploads/2025/05/DemosAU-Report-Gazette-National-Poll-April-27-29.pdf", note: "Separate Gazette wave, overlapping but not merged with 27–30 April final wave. Conversation prints independents 7 and others 11 = merged Others 18; retain original DemosAU report and methodology link." },
    { date: "2025-04-30", firm: "DemosAU", source: "conv2025final", sample: 4100, dateStart: "2025-04-27", published: "2025-05-02", note: "Distinct from overlapping Gazette wave. Printed composition: 2 Trumpet + 7 independents + 6 other = stored Others 15; no invented canonical minor-party cells. PPM cohort readings stay bounded leader evidence. Client and mode not printed in capture." },
    { date: "2025-05-01", firm: "Freshwater Strategy", source: "conv2025final", sample: 2055, dateStart: "2025-04-29", published: "2025-05-02", client: "AFR", note: "The Financial Review; printed 51.5–48.5 respondent-preferences, separate from the ~51–49 2022 election-flow comparison. One Nation 8 is included in merged Others 10. Interview mode not printed in capture." },
    { date: "2025-05-02", firm: "Roy Morgan", source: "conv2025final", sample: 1368, dateStart: "2025-04-28", published: "2025-05-02", note: "Respondent-allocated 53–47 kept distinct from separate 2022-election-flow 54–46; no use of the current-schema tpp_flows meant for 2025-election flows. Printed composition: 2 Trumpet + 3 teal + 7.5 others = Others 12.5. Mode and client are not printed in this capture." },
  ];
  const viRead = () => read("data/polls.json");
  const D = viRead();
  const restoreAlias = (spec) => spec.firm === "Newspoll" && ["2023-04-22", "2024-06-28", "2025-04-17", "2025-05-01"].includes(spec.date);
  for (const spec of viSpecs) {
    const arr = D.cyclePolls["2025"];
    const candidates = arr.filter((r) => r.date === spec.date && (r.firm === spec.firm || restoreAlias(spec) && r.firm === "Newspoll-YouGov"));
    assert(candidates.length >= 1, `${spec.date}/${spec.firm}: existing ordinary VI identity, no new vote row`);
    const target = candidates.find((r) => r.firm === spec.firm) || candidates[0];
    for (const row of candidates) for (const key of ["alp", "lnp", "grn", "onp", "oth", "tpp_alp", "tpp_lnp"]) assert.equal(row[key], target[key], `${spec.date}: duplicate aliases carry different ${key}; hold for adjudication`);
    // Restore the original firm labels changed by the first metadata pass;
    // subsequent runs preserve those labels rather than normalising aliases.
    if (target.firm !== spec.firm) {
      assert(restoreAlias(spec) && target.firm === "Newspoll-YouGov", `${spec.date}: only this lane's mislabelled row is repaired`);
      target.firm = spec.firm;
    }
    const fields = { sample: spec.sample, dateStart: spec.dateStart, published: spec.published, url: retained[spec.source].url, sourceNote: notesFor(spec.source, spec.note) };
    if (spec.client) fields.client = spec.client;
    if (spec.releaseUrl) fields.releaseUrl = spec.releaseUrl;
    fillMetadata(target, fields);
    const duplicates = D.cyclePolls["2025"].filter((r) => r !== target && candidates.includes(r));
    if (duplicates.length) D.cyclePolls["2025"] = D.cyclePolls["2025"].filter((r) => r === target || !duplicates.includes(r));
    const final = D.cyclePolls["2025"].filter((r) => r.date === spec.date && ["Newspoll", "Newspoll-YouGov"].includes(r.firm) && spec.firm === "Newspoll-YouGov" || r.date === spec.date && r.firm === spec.firm);
    assert.equal(final.length, 1, `${spec.date}/${spec.firm}: exactly one final ordinary wave`);
  }
  const spectre = one(D.cycleApproval["2022"].filter((r) => r.date === "2025-04-28" && r.firm === "Spectre Strategy"), "Spectre cycleApproval");
  assert.equal(spectre.pmNet, -6);
  fill(spectre, "oppNet", -13);
  fillMetadata(spectre, { url: retained.conv2025final.url, sourceNote: notesFor("conv2025final", "Net favourability, not satisfaction. Dutton -13 directly printed; Hanson -8 and Adam Bandt -12 stay in supplementary leader CSV. Gross components, client and interview mode are unprinted.") });
  assert.equal(spectre.pmPpm, 47); assert.equal(spectre.oppPpm, 35);
  return D;
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
function addRatings(rows) {
  const header = "date,leader,role,measure,approve,disapprove,undecided,base,sample_n,pollster,date_basis,note,article_id,url";
  const file = "data/newspapers-leader-ratings.csv";
  const lines = fs.readFileSync(path.join(ROOT, file), "utf8").trimEnd().split("\n");
  assert.equal(lines[0], header);
  for (const r of rows) {
    const values = [r.date, r.leader, r.role, r.measure, r.approve, r.disapprove, r.undecided, "all voters", r.sample_n, r.pollster, r.date_basis, r.note, r.article_id, r.url];
    assert.equal(values.length, 14);
    const identity = [r.date, r.leader, r.role, r.measure];
    const found = lines.slice(1).filter((line) => line.startsWith(identity.join(",") + ","));
    const serial = values.map(csvCell).join(",");
    if (!found.length) lines.push(serial);
    else { assert.equal(found.length, 1, `${identity.join("/")}: one row`); assert.equal(found[0], serial, `${identity.join("/")}: existing row preserved exactly`); }
  }
  return [header, ...lines.slice(1)].join("\n") + "\n";
}
function addPpm(rows) {
  const file = "data/newspapers-preferred-pm.csv";
  const lines = fs.readFileSync(path.join(ROOT, file), "utf8").trimEnd().split("\n");
  for (const r of rows) {
    const values = [r.date, r.candidate_pm, r.candidate_opposition, r.share_pm, r.share_opposition, "", r.pollster, r.date_basis, r.note, r.article_id, r.url];
    const serial = values.map(csvCell).join(",");
    const key = [r.date, r.candidate_pm, r.candidate_opposition, r.pollster].join(",");
    const found = lines.slice(1).filter((line) => line.startsWith([r.date, r.candidate_pm, r.candidate_opposition].join(",") + ",") && line.includes(`,${r.pollster},`));
    if (!found.length) lines.push(serial);
    else { assert.equal(found.length, 1, `${key}: unique preferred-PM record`); assert.equal(found[0], serial, `${key}: preserve existing evidence`); }
  }
  return lines.join("\n") + "\n";
}

function supplementaryLeaders() {
  const rows = [];
  const np = (date, sample, sourceId, duttonNet) => {
    const url = retained[sourceId].url, docref = retained[sourceId].docref;
    const common = { date, role: "opposition", pollster: "Newspoll", sample_n: sample, date_basis: "matching ordinary fieldwork end", article_id: docref, url };
    rows.push({ ...common, leader: "anthony_albanese", role: "pm", measure: "approval", approve: date === "2025-04-17" ? 43 : 42, disapprove: 52, note: "Directly printed gross satisfaction and dissatisfaction; no uncommitted residual inferred" });
    rows.push({ ...common, leader: "peter_dutton", measure: "net approval", note: `Printed net ${duttonNet} only; gross satisfaction/dissatisfaction unprinted` });
  };
  np("2025-04-17", 1263, "conv2025apr", -22); np("2025-05-01", 1270, "conv2025final", -28);
  const fw = retained.conv2025final;
  rows.push(
    { date: "2025-05-01", leader: "anthony_albanese", role: "pm", measure: "favourability", approve: 41, disapprove: 44, sample_n: 2055, pollster: "Freshwater", date_basis: "29 April–1 May 2025", article_id: fw.docref, url: fw.url, note: "Printed favourable 41 / unfavourable 44, net -3; favourability not approval" },
    { date: "2025-05-01", leader: "peter_dutton", role: "opposition", measure: "net favourability", sample_n: 2055, pollster: "Freshwater", date_basis: "29 April–1 May 2025", article_id: fw.docref, url: fw.url, note: "Printed net -16 only; gross favourability components unprinted" },
    { date: "2025-04-28", leader: "peter_dutton", role: "opposition", measure: "net favourability", pollster: "Spectre Strategy", date_basis: "matching final Spectre wave", article_id: fw.docref, url: fw.url, note: "Printed net -13 only; no gross components, client or mode inferred" },
    { date: "2025-04-28", leader: "pauline_hanson", role: "other", measure: "net favourability", pollster: "Spectre Strategy", date_basis: "matching final Spectre wave", article_id: fw.docref, url: fw.url, note: "Printed net -8 only; not an opposition-leader slot in cycleApproval" },
    { date: "2025-04-28", leader: "adam_bandt", role: "other", measure: "net favourability", pollster: "Spectre Strategy", date_basis: "matching final Spectre wave", article_id: fw.docref, url: fw.url, note: "Printed net -12 only; supplementary evidence because cycleApproval has no Bandt slot" },
  );
  const resolve = retained.conv2025dec;
  rows.push(
    { date: "2025-12-07", leader: "anthony_albanese", role: "pm", measure: "approval", approve: 48, disapprove: 42, sample_n: 1800, pollster: "Resolve", date_basis: "2–7 December 2025", article_id: resolve.docref, url: resolve.url, note: "Printed good 48 / poor 42 = net +6" },
    { date: "2025-12-07", leader: "sussan_ley", role: "opposition", measure: "approval", approve: 39, disapprove: 37, sample_n: 1800, pollster: "Resolve", date_basis: "2–7 December 2025", article_id: resolve.docref, url: resolve.url, note: "Rounded gross 39/37 components yield +2; do not confuse with direct printed net +3" },
    { date: "2025-12-07", leader: "sussan_ley", role: "opposition", measure: "net approval", sample_n: 1800, pollster: "Resolve", date_basis: "2–7 December 2025", article_id: resolve.docref, url: resolve.url, note: "Directly printed net +3 in Conversation and official interactive; open discrepancy with rounded 39−37=+2, not a cycleApproval overwrite" },
  );
  const rb = retained.conv2025nov;
  const officialPdf = "https://6b72024e-077a-44e2-88f5-dc1a0ed81099.usrfiles.com/ugd/b86980_abdcc3923bde4644b76c7f976a0f0034.pdf";
  rows.push(
    { date: "2025-11-13", leader: "anthony_albanese", role: "pm", measure: "favourability", approve: 37, disapprove: 39, sample_n: 1011, pollster: "RedBridge/Accent", date_basis: "7–13 November 2025", article_id: rb.docref, url: officialPdf, note: "Official report Table 3 overrides mirror's ambiguous order; favourable 37/unfavourable 39 = -2" },
    { date: "2025-11-13", leader: "sussan_ley", role: "opposition", measure: "favourability", approve: 13, disapprove: 34, sample_n: 1011, pollster: "RedBridge/Accent", date_basis: "7–13 November 2025", article_id: rb.docref, url: officialPdf, note: "Official all-voter favourable 13/unfavourable 34 = -21; mirror order held, not substituted" },
    { date: "2025-11-13", leader: "pauline_hanson", role: "other", measure: "favourability", approve: 32, disapprove: 45, sample_n: 1011, pollster: "RedBridge/Accent", date_basis: "7–13 November 2025", article_id: rb.docref, url: officialPdf, note: "Official report all-voter favourable 32/unfavourable 45 = -13" },
    { date: "2025-11-13", leader: "larissa_waters", role: "other", measure: "favourability", approve: 6, disapprove: 13, sample_n: 1011, pollster: "RedBridge/Accent", date_basis: "7–13 November 2025", article_id: rb.docref, url: officialPdf, note: "Official Table 7 all-voter favourable 6/unfavourable 13 = -7; outside alb/opp/han approval schema" },
  );
  return rows;
}
function ppmRecords() {
  const out = [];
  const make = (date, pm, opp, a, b, pollster, source, note) => out.push({ date, candidate_pm: pm, candidate_opposition: opp, share_pm: a, share_opposition: b, pollster, date_basis: "matching ordinary fieldwork end", note: `${note} Uncommitted not derived as a remainder.`, article_id: retained[source].docref, url: retained[source].url });
  make("2025-04-17", "anthony_albanese", "peter_dutton", 52, 36, "Newspoll", "conv2025apr", "Better PM pair printed directly.");
  make("2025-05-01", "anthony_albanese", "peter_dutton", 51, 35, "Newspoll", "conv2025final", "Better PM pair printed directly.");
  make("2025-05-01", "anthony_albanese", "peter_dutton", 49, 39, "Freshwater", "conv2025final", "Freshwater preferred PM pair.");
  make("2025-04-30", "anthony_albanese", "peter_dutton", 46, 34, "DemosAU", "conv2025final", "Final 27–30 April wave, distinct from concurrent Gazette wave.");
  make("2025-12-07", "anthony_albanese", "sussan_ley", 41, 26, "Resolve", "conv2025dec", "Resolve preferred PM pair.");
  out[out.length - 1].url = "https://www.smh.com.au/politics/federal/coalition-vote-crashes-to-record-low-as-housing-anger-fuels-one-nation-surge-poll-20251206-p5nlfd.html";
  make("2025-11-13", "anthony_albanese", "sussan_ley", 40, 10, "RedBridge/Accent", "conv2025nov", "Printed About the same 9, Neither 28 and Not sure 13 are stored separately in the official evidence, not collapsed into one uncommitted.");
  out[out.length - 1].url = "https://www.accent-research.com/projects/afr-redbridge-group-and-accent-research-november-2025-federal-poll";
  return out;
}

function pooledWaveUpdates(G) {
  const updates = [
    { date: "2023-04-03", publication: "2023-04-14 (The Australian)", cells: [["age", "18–34", 69, 31], ["housing", "Mortgage", 56, 44], ["state", "Vic", 58, 42]], note: "Newspoll pooled article supplied selected 2PP only. Its Mortgage 41/33, own-outright 31/46 and Men 39/36 primary prose variants conflict with existing complete primary table and are NOT applied. No tpp overall or interview mode/group n inferred." },
    { date: "2023-12-15", publication: "2023-12-26 (The Australian)", tpp: 52, cells: [["state", "NSW", 51, 49], ["state", "Qld", 46, 54], ["state", "Vic", 55, 45], ["state", "WA", 54, 46], ["state", "SA", 53, 47], ["gender", "Men", 53, 47], ["gender", "Women", 52, 48], ["age", "18–34", 66, 34], ["age", "35–49", 53, 47], ["age", "50–64", 48, 52], ["age", "65+", 41, 59]], note: "Newspoll quarterly pooled 2PP pairs printed directly. Complete primaries untouched. No pooled leader values or subgroup n/mode inferred." },
    { date: "2024-03-22", publication: "2024-03-31 (The Australian)", tpp: 52, cells: [["gender", "Men", 50, 50], ["gender", "Women", 53, 47], ["state", "Vic", 55, 45], ["state", "SA", 54, 46]], note: "Exact 2PP cells only. WA/QLD Coalition lead and NSW level retain no numeric pair. Pooled average leader nets remain separate; no subgroup n or mode." },
    { date: "2024-09-20", publication: "2024-09-29 (The Australian)", cells: [["age", "18–34", 62, 38], ["age", "50–64", 45, 55], ["state", "Vic", 52, 48], ["state", "Qld", 46, 54], ["state", "WA", 52, 48], ["state", "SA", 54, 46]], note: "Exact printed 2PP cells; no national/NSW pair invented. Whole-pool mode is printed online in bounded evidence; no such subgroup mode is inferred. State-n range 374–1592 does not allocate subgroup sample sizes." },
    { date: "2024-12-06", publication: "2024-12-25 (The Australian)", tpp: 50, cells: [["state", "Vic", 50, 50], ["state", "NSW", 50, 50], ["state", "WA", 54, 46], ["state", "Qld", 47, 53], ["age", "18–34", 63, 37], ["age", "65+", 38, 62]], note: "Exact pooled 2PP only; no 35–49 pair from qualitative even contest and no gender pair from ambiguous 'two major parties' wording. Quarter approval evidence stays outside cycleApproval. Online only at whole-pool level; no subgroup mode/n inferred." },
  ];
  for (const u of updates) {
    const wave = one(G.waves.filter((w) => w.pollster === "Newspoll (pooled)" && w.date === u.date), `pooled ${u.date}`);
    if (u.tpp != null) { if (wave.tpp?.alp != null) assert.equal(wave.tpp.alp, u.tpp); else wave.tpp = { alp: u.tpp }; }
    fill(wave, "publication", u.publication);
    const sourceId = { "2023-04-03": "pool2023apr", "2023-12-15": "pool2023dec", "2024-03-22": "pool2024mar", "2024-09-20": "pool2024sep", "2024-12-06": "pool2024dec" }[u.date];
    const primarySource = `Retained direct-source PDF ${retained[sourceId].url} (${retained[sourceId].docref})`;
    if (!wave.sourceNote?.includes(u.note)) wave.sourceNote = `${wave.sourceNote ? `${wave.sourceNote} ` : ""}${u.note} ${primarySource}`;
    else if (!wave.sourceNote.includes(retained[sourceId].url)) wave.sourceNote = `${wave.sourceNote} ${primarySource}`;
    for (const [dim, group, alp, lnp] of u.cells) {
      const cell = wave.dims?.[dim]?.[group];
      assert(cell, `${u.date}/${dim}/${group}: existing group required`);
      for (const [key, value] of [["alp2", alp], ["lnp2", lnp]]) {
        if (cell[key] != null) assert.equal(cell[key], value, `${u.date}/${dim}/${group}/${key}: preserve existing`);
        else cell[key] = value;
      }
    }
  }
  return G;
}

function adjudicationNotes(G) {
  const notes = [
    {
      id: "newspoll-2023-q1-primary-prose-open-adjudication", status: "open; no complete primary table overwrite",
      ...sourceLinks("pool2023apr"), pollster: "Newspoll (pooled)", paper: "The Australian", published: "2023-04-14",
      dateQuestion: "Quarterly pooled 1 February–3 April 2023, not an ordinary wave",
      variants: {
        Mortgage: { article: "ALP 41/LNP 33", existingCompleteTable: "ALP 37/LNP 35" },
        "Own outright": { article: "ALP 31/LNP 46", existingCompleteTable: "ALP 33/LNP 44" },
        Men: { article: "ALP 39/LNP 36", existingCompleteTable: "ALP 39/LNP 34" },
      },
      quotes: quotes("pool2023apr", ["housing", "mortgage", "menConflict"]),
      read: "Bounded article-specific primary cells remain in the evidence record and directly printed two-party pairs join the pooled history. No error attribution is guessed and no group sample, residual or 2PP is reconstructed from these primaries.",
    },
    {
      id: "resolve-2025-12-07-ley-net-open-adjudication", status: "open; current cycleApproval opp=2 from 39−37 is not silently changed to 3",
      ...sourceLinks("conv2025dec"), pollster: "Resolve", paper: "The Conversation", published: "2025-12-08",
      directNet: 3, roundedComponents: { good: 39, poor: 37, difference: 2 },
      officialInteractiveRawRow: "opp_leader_performance,Q15,How would you rate Angus Taylor’s performance as opposition leader in recent weeks?,ad hoc general,Net (Good - Poor),region,National,2025-12-07,3,",
      quotes: quotes("conv2025dec", ["resolveLey"]),
      read: "Direct printed net +3 in both Conversation and Resolve's own interactive coexists with rounded 39 good/37 poor=+2. Preserve both in supplementary ratings and this adjudication; no ordinary approval.opp overwrite.",
    },
    {
      id: "redbridge-2025-11-13-primary-vs-mirror-adjudication", status: "open for note only; official report retains precedence; no mirror-driven numeric change",
      ...sourceLinks("conv2025nov"), pollster: "RedBridge/Accent", paper: "The Conversation", published: "2025-11-18",
      twoParty: { headline: 56, mirrorCall: "respondent preferences", officialReportMethod: "preference flows from the 2025 federal election" },
      mirrorFavourabilityOrderHeldOut: true,
      officialValues: { Albanese: { favourable: 37, unfavourable: 39, net: -2 }, Ley: { favourable: 13, unfavourable: 34, net: -21 }, Hanson: { favourable: 32, unfavourable: 45, net: -13 }, Waters: { favourable: 6, unfavourable: 13, net: -7 } },
      officialReport: "https://6b72024e-077a-44e2-88f5-dc1a0ed81099.usrfiles.com/ugd/b86980_abdcc3923bde4644b76c7f976a0f0034.pdf",
      quotes: quotes("conv2025nov", ["respondentBasis", "favourability"]),
      read: "The Conversation mirror's order and basis wording remain visible as conflicting text; they do not overwrite the primary report. Supplementary gross ratings use the primary official PDF and the current tpp_alp stays 56 without an invented tpp_flows.",
    },
    {
      id: "roy-morgan-2025-05-02-flow-basis-schema-hold", status: "held by schema period; no tpp_flows assignment",
      ...sourceLinks("conv2025final"), pollster: "Roy Morgan", paper: "The Conversation", published: "2025-05-02",
      respondentAllocated: "2022-05-02-poll-period respondent 53–47", alternativeFlowEstimate: "2022-election-flow 54–46",
      quotes: quotes("conv2025final", ["morgan", "morganFlows"]),
      read: "Current tpp_flows is defined as 2025-election preferences, so the historical 2022-flow text remains sourceNote evidence only. The respondent 53 pair and minor-party split note do not replace each other.",
    },
    {
      id: "newspoll-2024-q4-gender-pair-basis-open-adjudication", status: "open; no numeric gender two-party pair inferred from ambiguous wording",
      ...sourceLinks("pool2024dec"), pollster: "Newspoll (pooled)", paper: "The Australian", published: "2024-12-25",
      article: "Both genders are now split 50-50 on the two major parties; unlike surrounding explicit two-party-preferred sentences, this wording does not establish a basis. Existing primaries are not tied.",
      quotes: quotes("pool2024dec", ["genderTie"]),
      read: "No gender 2PP pair is admitted to group-history-waves. The original explicit table remains required.",
    },
    {
      id: "vic-resolve-2025-combined-two-party-source-class-hold", status: "held; primary store stays tpp2=null and no exact state fieldwork window inferred",
      ...sourceLinks("conv2025dec"), pollster: "Resolve", paper: "The Conversation", published: "2025-12-08",
      mirrorReportedPair: "Coalition 51–Labor 49 respondent preferences", primaryPublicationCaution: "Resolve doesn't usually give a two-party estimate for its state polls",
      quotes: quotes("conv2025dec", ["vicResolve", "vicResolvePrimaries", "vicResolveLeaders"]),
      read: "State primaries and leader pairs match. Conversation's analyst-reported respondent pair is not made a pollster-published 2PP. 'Over 1,000' and collection with federal waves do not become an exact state sample or fieldwork window; primary sample=1000 remains.",
    },
  ];
  for (const note of notes) {
    const current = G.pooledEvidenceAdjudicationNotes.filter((r) => r.id === note.id);
    if (current.length) { assert.equal(current.length, 1, `${note.id}: unique note`); assert.deepEqual(current[0], note, `${note.id}: preserve held adjudication`); }
    else G.pooledEvidenceAdjudicationNotes.push(note);
  }
  assert(G.pooledEvidenceAdjudicationNotes.some((r) => r.id === "newspoll-2020-11-08-wave-primary-date-open-adjudication"), "November 2020 discrepancy remains explicitly held");
  return G;
}

function scopedFacts(F) {
  const additions = [
    { house: "RedBridge", end: "2025-04-15", field: "start", value: "2025-04-09" },
    { house: "RedBridge", end: "2025-04-15", field: "sample", value: 1000 },
  ];
  for (const addition of additions) {
    const matches = F.waves.filter((r) => r.house === addition.house && r.end === addition.end && r.field === addition.field);
    if (!matches.length) F.waves.push(addition);
    else { assert.equal(matches.length, 1, `${addition.end}/${addition.field}: unique`); assert.deepEqual(matches[0], addition, `${addition.end}/${addition.field}: preserve existing`); }
  }
  const base = F.waves.filter((r) => r.house === "RedBridge" && r.end === "2025-04-15");
  assert(base.some((r) => r.field === "method_url" && String(r.value).includes("federal-election-key-seat-campaign-track-wave-four")), "official Accent key-seat project retained");
  assert(base.some((r) => r.field === "sampling" && String(r.value).includes("online")), "quota-online metadata retained");
  assert(base.some((r) => r.field === "published" && r.value === "2025-04-19"), "official 19 April release date, not Conversation's 20 April");
  return F;
}

function vicUpdates(V) {
  const url = retained.conv2025dec.url;
  const common = { series: "approval", dateLabel: "21–24 Nov 2025", date: "2025-11-24", fwStart: "2025-11-21", firm: "freshwater", pair: "allan-vs-wilson", sample: 1220, pos: null, neg: null, dk: null, sourceUrl: url, provenance: ["conversation"] };
  const additions = [
    { ...common, leader: "allan", net: -32 },
    { ...common, leader: "wilson", net: 15 },
  ];
  for (const addition of additions) {
    const matches = V.leadership.filter((r) => r.series === "approval" && r.date === addition.date && r.firm === addition.firm && r.leader === addition.leader);
    if (!matches.length) V.leadership.push(addition);
    else { assert.equal(matches.length, 1, `${addition.date}/${addition.leader}: unique Vic leader row`); assert.deepEqual(matches[0], addition, `${addition.date}/${addition.leader}: preserve existing net-favourability evidence`); }
  }
  const resolve = one(V.polls.filter((r) => r.firm === "resolve" && r.fwEnd === "2025-12-07"), "Victorian December Resolve");
  assert.equal(resolve.tpp2, null, "Conversation respondent pair does not become pollster 2PP");
  assert.equal(resolve.fwStart, "2025-12-07", "existing state fieldwork identity is not widened");
  assert.equal(resolve.sample, 1000, "no sample inferred from 'over 1,000'");
  return V;
}

export function runAdmission({ apply = APPLY } = {}) {
  verifyRetained();
  const D = ordinaryMetadata();
  const ratingsCsv = addRatings(supplementaryLeaders());
  const preferredCsv = addPpm(ppmRecords());
  const groupHistory = pooledWaveUpdates(read("data/group-history-waves.json"));
  const groups = read("data/newspapers-group-tables.json");
  const newTables = pooledRecords();
  for (const source of newTables) {
    const matches = groups.tables.filter((row) => row.id === source.id);
    if (!matches.length) groups.tables.push(source);
    else { assert.equal(matches.length, 1, `${source.id}: unique evidence identity`); assert.deepEqual(matches[0], source, `${source.id}: idempotent preserve`); }
  }
  for (const source of pooledLeadershipRecords()) {
    const matches = groups.pooledLeadershipTables.filter((row) => row.id === source.id);
    if (!matches.length) groups.pooledLeadershipTables.push(source);
    else { assert.equal(matches.length, 1, `${source.id}: unique leadership identity`); assert.deepEqual(matches[0], source, `${source.id}: preserve leadership evidence`); }
  }
  const demo = demosSubgroupRecord();
  const demoExisting = groups.leaderEvidenceTables.filter((row) => row.id === demo.id);
  if (!demoExisting.length) groups.leaderEvidenceTables.push(demo);
  else { assert.equal(demoExisting.length, 1, `${demo.id}: unique subgroup evidence`); assert.deepEqual(demoExisting[0], demo, `${demo.id}: idempotent`); }
  assert.equal(groups.tables.filter((r) => ["newspoll-2021-two-poll-sex-pool", "newspoll-2021-q1-pooled-demographics", "newspoll-2021-q4-pooled-demographics"].includes(r.id)).length, 3, "all three 2021 bounded evidence tables are retained");
  adjudicationNotes(groups);
  const facts = scopedFacts(read("data/poll-wave-facts.json"));
  const vic = vicUpdates(read("data/vic-polls.json"));
  const proof = {
    schema: 1, type: "later-newsbank-metadata-and-bounded-evidence-admission", applyRequested: apply,
    retentionIndex: INDEX, sourcePlan: PLAN,
    retainedSourcesVerified: 21, directArticleQuotationsVerified: 147,
    ordinaryMetadata: { cyclePolls: ["2022-07-30", "2023-04-22", "2024-06-28", "2025-04-17", "2025-04-29", "2025-04-30", "2025-05-01", "2025-05-02"], cycleApprovalSpectre: { date: "2025-04-28", oppNet: -13 }, scopedRedBridgeMarginal: { end: "2025-04-15", start: "2025-04-09", sample: 1000 } },
    pooledEvidenceIds: newTables.map((r) => r.id), pooledLeadershipIds: pooledLeadershipRecords().map((r) => r.id),
    boundedSubgroupIds: [demo.id], preferredPpmEntriesAdded: 6, victorianNetFavourability: { date: "2025-11-24", allan: -32, wilson: 15 },
    held: [
      "Resolve 2025-12-07 Ley direct net +3 versus rounded 39−37=+2; approval.opp remains +2",
      "RedBridge November 2025 primary official report says 2025-election preference flows and overrides mirror respondent/order wording; no mirror-driven edit",
      "Newspoll pooled 2023-q1 Mortgage, Own outright and Men prose conflicts with complete primary table remain open",
      "Newspoll pooled 2024-q4 gender 'two major parties' basis ambiguity and 35–49 even-contest wording yield no cells",
      "Roy Morgan 2025-05-02 historical 2022-flow 54–46 never enters current 2025-flow tpp_flows",
      "Victorian Resolve 51–49 respondent mirror pair and over-1000/combined-wave phrasing do not replace primary tpp2/sample/window",
      "November 2020 primary/date discrepancy already in bounded current stores remains preserved",
      "All subgroup n/modes not explicitly printed remain unknown",
      "Pooled average leader figures and party-cohort leader evidence do not create ordinary cycleApproval or VI waves",
    ],
    refusals: { network: 0, builds: 0, commits: 0, newVoteRows: 0, unprintedGroupSamples: 0, unprintedClientsOrModes: 0, methodologyOrReleaseLinksOverwritten: 0 },
    retention: Object.fromEntries(Object.entries(retained).map(([id, source]) => [id, { docref: source.docref, pdf: source.item.pdf, receipt: source.item.receipt, captureSha256: source.receipt.captureSha256, pdfSha256: source.receipt.pdfSha256 }])),
  };
  if (apply) {
    writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
    writeAtomic("data/newspapers-leader-ratings.csv", ratingsCsv);
    writeAtomic("data/newspapers-preferred-pm.csv", preferredCsv);
    writeAtomic("data/group-history-waves.json", JSON.stringify(groupHistory, null, 2) + "\n");
    writeAtomic("data/newspapers-group-tables.json", JSON.stringify(groups, null, 2) + "\n");
    writeAtomic("data/poll-wave-facts.json", JSON.stringify(facts, null, 2) + "\n");
    writeAtomic("data/vic-polls.json", JSON.stringify(vic, null, 2) + "\n");
  }
  if (apply) writeAtomic(PROOF, JSON.stringify(proof, null, 2) + "\n");
  return { applied: apply, ...proof };
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  console.log(JSON.stringify(runAdmission({ apply: APPLY }), null, 2));
}
