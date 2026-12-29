#!/usr/bin/env node
import { PUBLIC_DIR, SITE, articleLink, articlePath, publicArticles, publicCopy } from "../poll-articles.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const APPLY = process.argv.includes("--apply");
const FIRM = "AGB McNair";
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const readable = value => String(value || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&quot;|``/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const sha = file => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const serialise = value => JSON.stringify(value, null, 2) + "\n";
const CANONICAL = {
  "1994-06-08": "Polls_SMH_1994-06-20_page-3.pdf",
  "1995-03-11": "AGB-McNair_SMH_1995-03-16_page-4.pdf",
  "1995-07-01": "AGB-McNair_SMH_1995-07-04_page-1.pdf",
  "1995-07-29": "AGB-McNair_SMH_1995-08-01_page-4.pdf",
  "1995-08-12": "AGB-McNair_SMH_1995-08-16_page-2.pdf",
  "1995-09-09": "AGB-McNair_SMH_1995-09-12_page-2.pdf",
  "1995-09-23": "AGB-McNair_SMH_1995-09-26_page-1.pdf",
  "1995-11-18": "AGB-McNair_SMH_1995-11-21_page-2.pdf",
  "1996-01-28": "AGB-McNair_SMH_1996-01-29_page-1.pdf",
  "1996-02-29": "AGB-McNair_SMH_1996-03-01_page-27.pdf",
};
const QUOTES = {
  "1994-06-08": "An AGB McNair poll, conducted over the first two weeks of this month",
  "1995-03-11": "Despite Mr McLachlan's resignation on Friday",
  "1995-07-01": "impacted on the national vote",
  "1995-07-29": "It shows support for the Coalition has jumped four points",
  "1995-08-12": "It shows that voters place the Coalition eight percentage points",
  "1995-09-09": "Support for the Coalition has jumped two points in a fortnight",
  "1995-09-23": "The national figures in the poll conducted last weekend",
  "1995-11-18": "say they intend voting Labor, while 46 per cent",
  "1996-01-28": "The nationwide Herald-McNair poll taken at the weekend",
  "1996-02-29": "Support for Labor dropped two points in only a few days",
  "1993-03-06": "The ALP support was up one point to 46 per cent, while the coalition had fallen one point, to be also on 46 per cent.",
  "1993-03-11": "An AGB McNair poll on Wednesday and Thursday had the coalition on 48 per cent (up two), the ALP on 43 per cent (down three)",
  "1992-03-11": "According to AGB, Mr Keating is now preferred as prime minister and support for the Labor Party actually eclipses that for the Coalition, by 44 per cent to 43.",
};
const newBankRecord = receipt => `https://infoweb-newsbank-com.ezproxy.sl.nsw.gov.au/explore/document?p=AWGLNB&docref=${encodeURIComponent(receipt.docref)}`;
export function publicationDate(value) {
  const match = String(value || "").match(new RegExp(`^(${MONTHS.join("|")})\\s+(\\d{1,2}),\\s*(\\d{4})$`, "i"));
  assert(match, `NewsBank date must be Month D, YYYY: ${value}`);
  const iso = `${match[3]}-${String(MONTHS.indexOf(match[1].toLowerCase()) + 1).padStart(2, "0")}-${match[2].padStart(2, "0")}`;
  assert.equal(new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10), iso, `NewsBank date must be a valid calendar date: ${value}`);
  return iso;
}
function newsBankSource(relative, date, { privateDocument = false, start = null } = {}) {
  const pdf = privateDocument ? relative : articlePath(`sydney-morning-herald/${relative}`);
  const receiptPath = pdf.replace(/\.pdf$/, ".receipt.json");
  const receipt = JSON.parse(fs.readFileSync(path.join(ROOT, receiptPath), "utf8"));
  assert(["newsbank-text-rendition", "newsbank-original-pdf"].includes(receipt.kind));
  assert.equal(receipt.pdf, pdf);
  assert.match(receipt.docref, /^news\/[A-Z0-9]+$/);
  assert.equal(sha(path.join(ROOT, pdf)), receipt.pdfSha256, `${pdf}: retained PDF differs from its receipt`);
  if (receipt.html) {
    assert(fs.existsSync(path.join(ROOT, receipt.html)), `${receipt.html}: retained HTML missing`);
    assert.equal(sha(path.join(ROOT, receipt.html)), receipt.htmlSha256);
  }
  assert.match(receipt.captureSha256, /^[0-9a-f]{64}$/);
  if (privateDocument && receipt.kind === "newsbank-text-rendition") assert.equal(receipt.captureSha256, receipt.htmlSha256, `${date}: text rendition and its receipt must cover the same article`);
  if (receipt.kind === "newsbank-original-pdf") assert.equal(receipt.captureSha256, receipt.pdfSha256, `${date}: a native PDF's capture hash must match its bytes`);
  const text = execFileSync("pdftotext", ["-layout", path.join(ROOT, pdf), "-"], { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 });
  assert(/AGB[ -]+McNair|Herald-McNair|AGB-Mcnair/i.test(`${receipt.title} ${text}`), `${date}: retained document has pollster name`);
  if (start) assert(start === "1993-03-05" && date === "1993-03-06" && /conducted on 5-7 March/i.test(text), `${date}: the retained fieldwork range must be printed`);
  if (receipt.bodyHtml) assert(/AGB[ -]+McNair|Herald-McNair|AGB-Mcnair/i.test(readable(receipt.bodyHtml)), `${date}: no pollster in the article body`);
  return {
    mode: "newsbank",
    privateDocument,
    kind: receipt.kind,
    id: receipt.docref,
    title: receipt.title,
    publisher: receipt.source,
    published: publicationDate(receipt.published),
    start,
    pdf: privateDocument ? null : pdf,
    receipt: privateDocument ? null : receiptPath,
    sourceUrl: newBankRecord(receipt),
    text: readable(text),
  };
}
const PRIVATE_REFERENCES = {
  "1992-03-11": { docref: "news/11BCB6B68689DFB8", title: "THE PRIME MINISTER IS INNOCENT, AND OUT OF JAIL", publisher: "Sydney Morning Herald, The (Australia)", published: "1992-03-24", kind: "newsbank-original-pdf" },
  "1993-03-06": { docref: "news/11BC46C283EB3450", title: "Buoyant PM attacks Libs over 'hidden tax'", publisher: "Age, The (Melbourne, Australia)", published: "1993-03-09", kind: "newsbank-text-rendition", start: "1993-03-05" },
  "1993-03-11": { docref: "news/11BC46B9637AB7C8", title: "Last poll puts Labor in lead", publisher: "Age, The (Melbourne, Australia)", published: "1993-03-13", kind: "newsbank-text-rendition" },
};
function restrictedMcNairReference(date = "1992-03-11") {
  const definition = PRIVATE_REFERENCES[date];
  assert(definition, `${date}: no retained reference exists`);
  const { docref } = definition;
  const pdf = `.matilda/protected-source-evidence/mcnair/${docref.split("/")[1]}.pdf`;
  if (fs.existsSync(path.join(ROOT, pdf))) return newsBankSource(pdf, date, { privateDocument: true, start: definition.start || null });
  return {
    mode: "newsbank",
    privateDocument: true,
    kind: definition.kind,
    id: docref,
    title: definition.title,
    publisher: definition.publisher,
    published: definition.published,
    pdf: null,
    receipt: null,
    sourceUrl: newBankRecord({ docref }),
    text: QUOTES[date],
    start: definition.start || null,
  };
}
export function primaryVoteProof(text, row, date, proofAnchor = QUOTES[date]) {
  const sentences = text.split(/(?<=[.!?])\s+/).map(readable).filter(Boolean);
  const anchor = sentences.findIndex(sentence => sentence.toLowerCase().includes(proofAnchor.toLowerCase()));
  assert(anchor >= 0, `${date}: missing retained proof paragraph or table sentence`);
  const sentence = date === "1996-02-29" ? sentences.slice(Math.max(0, anchor - 1), anchor + 1).join(" ") : sentences[anchor];
  for (const [party, value] of [["ALP|Labor|Keating", row.alp], ["Coalition|Liberal and National", row.lnp]]) {
    if (row.alp == null && party.startsWith("ALP") || row.lnp == null && party.startsWith("Coalition")) continue;
    const values = date === "1995-11-18" && value === 38 ? "(?:38|Thirty- eight)" : value;
    const afterParty = new RegExp(`\\b(?:${party})\\b[^.!?;\\n]{0,130}?(?:${values})(?!\\d)(?!\\.\\d)`, "i");
    const beforeParty = new RegExp(`(?:${values})(?!\\d)(?!\\.\\d)[^.!?;\\n]{0,90}?\\b(?:${party})\\b`, "i");
    assert(afterParty.test(sentence) || beforeParty.test(sentence), `${date}: printed ${party}=${value} does not match the retained national-wave sentence: ${sentence}`);
  }
  return sentence;
}
function newspaperSource(table, row) {
  const pdf = path.posix.join("data", table.pdf);
  assert(table.newspapersId, `${table.id}: actual provider identifier required`);
  assert(fs.existsSync(path.join(ROOT, pdf)));
  const span = table.fieldwork.match(new RegExp(`^(\\d{1,2})\\s*[-–]\\s*(\\d{1,2})\\s+(${MONTHS.join("|")})\\s+(\\d{4})$`, "i"));
  assert(span, `${table.id}: printed fieldwork range must contain the wave’s preserved key`);
  const month = MONTHS.indexOf(span[3].toLowerCase()) + 1;
  const start = Number(span[1]), end = Number(span[2]);
  assert.equal(Number(row.date.slice(0, 4)), Number(span[4]));
  assert.equal(Number(row.date.slice(5, 7)), month);
  const day = Number(row.date.slice(8, 10));
  assert(day >= start && day <= end, `${table.id}: retained fieldwork does not include the wave’s preserved key`);
  for (const field of ["alp", "lnp"]) {
    const canonical = table.overall[field === "lnp" ? "coalition" : "alp"];
    assert.equal(canonical, row[field], `${table.id}: table and wave disagree on ${field}`);
  }
  return {
    mode: "newspapers",
    id: `newspapers/${table.newspapersId}`,
    title: `Herald-AGB McNair poll, ${table.fieldwork}`,
    publisher: table.paper,
    published: table.published,
    pdf,
    receipt: null,
    sourceUrl: `https://www.newspapers.com/image/${table.newspapersId}/`,
    text: `Herald-AGB McNair poll; ${table.fieldwork}; ${table.published}; original newspapers.com image scan retained at ${pdf}`,
  };
}
const TROVE_RECORDS = [
  { id: "132380600", date: "1992-05-06", published: "1992-05-20", sample: 1264, anchor: "The AGB poll published in the Bulletin magazine" },
  { id: "126973231", date: "1993-01-16", published: "1993-02-01", sample: null, anchor: "The poll, conducted nationally over the last three weekends in January" },
  { id: "126982731", date: "1993-04-05", published: "1993-04-17", sample: 2078, start: "1993-03-26", method: "Face-to-face", anchor: "Support for the ALP decreased by one point" },
  { id: "127199003", date: "1993-02-27", published: "1993-03-02", sample: null, anchor: "The Bulletin's AGB-McNair poll shows Labor" },
];
function troveSource(record) {
  const pdf = articlePath(`AGB-McNair_CanberraTimes_${record.published}_doc-${record.id}.pdf`);
  const receiptPath = pdf.replace(/\.pdf$/, ".receipt.json");
  const receipt = JSON.parse(fs.readFileSync(path.join(ROOT, receiptPath), "utf8"));
  assert.equal(receipt.kind, "trove-text-rendition");
  assert.equal(receipt.docref, `nla.news-article${record.id}`);
  assert.equal(receipt.published, record.published);
  assert.equal(receipt.pdf, pdf);
  assert.equal(sha(path.join(ROOT, pdf)), receipt.pdfSha256);
  const html = path.join(ROOT, receipt.html);
  assert.equal(sha(html), receipt.captureSha256);
  assert(/AGB(?:[- ]McNair|[- ]McNairpolI| poll)/i.test(receipt.bodyHtml), `${record.date}: article identity is retained`);
  const text = readable(receipt.bodyHtml);
  if (record.sample) assert(new RegExp(`(?:survey of|with) ${record.sample} electors`, "i").test(text), `${record.date}: sample size comes from the printed report`);
  if (record.method) assert(/face-to-facc/i.test(text), `${record.date}: the method is actually printed`);
  if (record.start) assert(record.start === "1993-03-26" && /March 26 to 28/.test(text), `${record.date}: preserve the explicit printed date range`);
  return {
    mode: "trove",
    id: record.id,
    title: receipt.title,
    publisher: receipt.publisher,
    published: receipt.published,
    pdf,
    receipt: receiptPath,
    sourceUrl: receipt.docUrl,
    text,
    sample: record.sample,
    start: record.start,
    method: record.method,
    anchor: record.anchor,
  };
}

export function admitMcnair() {
  const D = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
  const F = JSON.parse(fs.readFileSync("data/poll-wave-facts.json", "utf8"));
  const tables = JSON.parse(fs.readFileSync("data/newspapers-group-tables.json", "utf8")).tables;
  const ledger = { candidates: [] };
  const changes = [], held = [];
  const docs = new Map(Object.entries(CANONICAL).map(([date, relative]) => [date, newsBankSource(relative, date)]));
  for (const id of ["agb-1996-02a", "agb-1996-02b"]) {
    const table = tables.find(table => table.id === id);
    assert(table, `${id}: missing retained print-table source`);
    docs.set({ "agb-1996-02a": "1996-02-04", "agb-1996-02b": "1996-02-11" }[id], newspaperSource(table, { ...Object.values(D.cyclePolls).flat().find(row => row.firm === FIRM && row.date === { "agb-1996-02a": "1996-02-04", "agb-1996-02b": "1996-02-11" }[id]) }));
  }
  for (const record of TROVE_RECORDS) docs.set(record.date, troveSource(record));
  for (const date of ["1992-03-11", "1993-03-06", "1993-03-11"]) docs.set(date, restrictedMcNairReference(date));
  for (const [date, doc] of [...docs].sort(([a], [b]) => a.localeCompare(b))) {
    const cycle = Object.entries(D.cyclePolls).find(([, rows]) => rows.some(row => row.firm === FIRM && row.date === date))?.[0];
    const rows = D.cyclePolls[cycle]?.filter(row => row.firm === FIRM && row.date === date) || [];
    const fact = (field) => F.waves.find(row => row.house === FIRM && row.end === date && row.field === field)?.value;
    if (rows.length !== 1) throw new Error(`${date}: exactly one ${FIRM} wave is required`);
    if (fact("published") && fact("published") !== doc.published) { held.push(`${date}: preserved ${fact("published")}, not ${doc.published} from ${doc.id}`); continue; }
    if (["newsbank", "trove"].includes(doc.mode)) primaryVoteProof(doc.text, rows[0], date, doc.anchor);
    changes.push({ date, cycle, published: doc.published, mode: doc.mode, id: doc.id });
    if (!rows[0].published) rows[0].published = doc.published;
    if (doc.start && !rows[0].dateStart) rows[0].dateStart = doc.start;
    if (doc.sample && rows[0].sample == null) rows[0].sample = doc.sample;
    const links = new Map();
    const add = (url, label) => { if (url) links.set(url, { label, url, publisher: doc.publisher }); };
    add(doc.sourceUrl, doc.mode === "newsbank" ? "NewsBank record" : doc.mode === "trove" ? "Trove article" : "Newspapers.com page");
    if (doc.pdf) add(publicCopy(doc.pdf), "Self-hosted article PDF");
    // other jobs add saved copies to these waves: drop only a copy the site no longer publishes
    const gone = url => url.startsWith(`${SITE}${PUBLIC_DIR}/`) && !publicArticles().has(url.slice(`${SITE}${PUBLIC_DIR}/`.length));
    rows[0].sources = (rows[0].sources || []).filter(source => !gone(source.url));
    for (const source of links.values()) if (!rows[0].sources.some(existing => existing.url === source.url)) rows[0].sources.push(source);
    rows[0].releaseUrl ||= doc.sourceUrl;
    const retainedType = doc.privateDocument ? `a protected NewsBank ${doc.kind === "newsbank-original-pdf" ? "PDF" : "text rendition"} retained privately for verification; redistribution of that PDF is not permitted` : doc.mode === "newsbank" ? "a NewsBank full-text document" : doc.mode === "trove" ? "a text rendition of the public Trove OCR page" : "a Newspapers.com image scan";
    const sourceNote = `${doc.title}, ${doc.publisher}, ${doc.published}; a contemporary McNair report retained as ${retainedType}.`;
    if (!rows[0].sourceNote) rows[0].sourceNote = sourceNote;
    else if (!rows[0].sourceNote.includes(doc.title)) rows[0].sourceNote += ` ${sourceNote}`;
    const factEntry = (field, value) => {
      const list = F.waves.filter(row => row.house === FIRM && row.end === date && row.field === field);
      assert(list.length <= 1, `${date}: duplicate ${field}`);
      if (list[0]) { if (list[0].value == null) list[0].value = value; else assert.equal(list[0].value, value, `${date}: preserve different ${field}`); }
      else F.waves.push({ house: FIRM, end: date, field, value });
    };
    factEntry("published", doc.published);
    if (doc.start) factEntry("start", doc.start);
    if (doc.sample) factEntry("sample", doc.sample);
    if (doc.method) factEntry("mode", doc.method);
    // No client here: the paper that reports a poll is not who commissioned it. data/poll-eras.json names the client.
    if (!doc.privateDocument && !fact("method_url")) factEntry("method_url", articleLink(doc.pdf));
    ledger.candidates.push({
      cycle, date, firm: FIRM,
      source: { articleId: doc.id, provider: doc.mode === "newsbank" ? "newsbank" : doc.mode === "trove" ? "trove" : "newspapers.com", privateDocument: doc.privateDocument || false, kind: doc.kind || (doc.mode === "trove" ? "trove-text-rendition" : "newspapers-image-scan"), title: doc.title, publisher: doc.publisher, receipt: doc.receipt, pdf: doc.pdf, sourceUrl: doc.sourceUrl, newsBankUrl: doc.mode === "newsbank" ? doc.sourceUrl : null, pdfLabel: doc.pdf ? "Self-hosted article PDF" : null },
    });
  }
  F.waves.sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field));
  if (APPLY) {
    fs.writeFileSync("data/polls.json", serialise(D));
    fs.writeFileSync("data/poll-wave-facts.json", serialise(F));
    fs.writeFileSync(".build/historical-poll-src/research/1992-1996-agb-mcnair.json", serialise(ledger));
  }
  return { applied: APPLY, admitted: changes, held, sourceDocuments: ledger.candidates.length };
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1])) {
  console.log(JSON.stringify(admitMcnair(), null, 2));
}
