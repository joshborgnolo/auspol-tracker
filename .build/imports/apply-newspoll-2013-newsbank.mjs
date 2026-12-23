import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";
import { normaliseNewsBankReceipt } from "./newsbank-pdf-receipt.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, name), "utf8"));
const ledgers = ["2010-2011", "2012", "2013"].flatMap((year) => read(`.build/newspoll-2013-src/ledger-${year}-candidates.json`));
const records = ledgers.filter((row) => row.pdf);
export function isoDate(value) {
  const iso = String(value).match(/^(\d{4}-\d{2}-\d{2})$/);
  if (iso) {
    assert.equal(new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10), value, `Invalid ISO publication date: ${value}`);
    return value;
  }
  const match = String(value).match(/^([A-Z][a-z]+) (\d{1,2}), (\d{4})$/);
  assert(match, `Unsupported NewsBank date string: ${value}`);
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const month = months.indexOf(match[1]);
  assert(month >= 0, `Unsupported NewsBank month: ${match[1]}`);
  const date = new Date(Date.UTC(Number(match[3]), month, Number(match[2])));
  assert.equal(date.getUTCMonth(), month);
  assert.equal(date.getUTCDate(), Number(match[2]));
  return date.toISOString().slice(0, 10);
}

export function applyNewsBankEvidence({ apply = false } = {}) {
  assert.equal(records.length, 43);
  assert.equal(new Set(records.map((row) => row.end)).size, 43);
  const polls = read("data/polls.json");
  const history = read("data/history-polls-2004-2025.json");
  const ledger = fs.existsSync(path.join(ROOT, "data/newspoll-newsbank-receipts.json")) ? read("data/newspoll-newsbank-receipts.json") : { waves: [] };
  const publications = [];
  const accepted = [];
  for (const row of records) {
    assert(["2010", "2011", "2012", "2013"].includes(row.end.slice(0, 4)));
    const { receipt, text } = normaliseNewsBankReceipt(read(row.receipt), {
      root: ROOT, receiptPath: path.join(ROOT, row.receipt), write: apply,
    });
    const pdfPath = path.join(ROOT, row.pdf);
    assert.equal(createHash("sha256").update(fs.readFileSync(pdfPath)).digest("hex"), receipt.pdfSha256, `${row.end}: receipt hash matches the stored PDF`);
    assert(receipt.pdfSha256, `${row.end}: PDF hash present`);
    const dateLine = text.match(/^Date:\s+([A-Z][a-z]+ \d{1,2}, \d{4})$/m);
    assert(dateLine, `${row.end}: printed publication date exists in PDF text`);
    const url = new URL(row.newsBankUrl);
    assert.equal(url.hostname, "infoweb-newsbank-com.ezproxy.sl.nsw.gov.au");
    assert.equal(url.searchParams.get("docref"), receipt.docref, `${row.end}: linked NewsBank document identity matches the receipt`);
    assert.equal(url.searchParams.get("hitDocref"), receipt.docref);
    const published = isoDate(dateLine[1]);
    const receiptDate = receipt.published ? isoDate(receipt.published) : receipt.date;
    assert.equal(receiptDate, published, `${row.end}: receipt date is printed in the stored PDF`);
    assert(/^\d{4}-\d{2}-\d{2}$/.test(published));
    const rowPoll = polls.cyclePolls["2013"].find((p) => p.firm === "Newspoll" && p.date === row.end);
    const hist = history.polls.find((p) => p.house === "Newspoll" && p.end === row.end);
    assert(rowPoll && hist, `${row.end}: exact canonical and historical wave match`);
    assert(hist.start && hist.end === row.end && Number.isInteger(hist.n) && hist.n > 0, `${row.end}: raw sample and fieldwork retained`);
    if (rowPoll.published) assert.equal(rowPoll.published, published, `${row.end}: does not contradict a stored publication date`);
    if (hist.published) assert.equal(hist.published, published, `${row.end}: the history store agrees`);
    if (row.end === "2012-05-13") assert(hist.start === "2012-05-11", "do not overwrite known fieldwork based on a misprinted table column");
    accepted.push({
      cycle: "2013", firm: "Newspoll", fieldworkEnd: row.end, published,
      pdf: row.pdf,
      pdfLabel: `${receipt.source.startsWith("Weekend") ? "Weekend Australian" : "The Australian"} — Newspoll report (NewsBank PDF)`,
      publisher: "The Australian",
      newsBankUrl: row.newsBankUrl,
      newsBankLabel: "Original article on NewsBank (library sign-in)",
      docref: receipt.docref,
      evidenceReceipt: row.receipt,
    });
    publications.push({ end: row.end, published });
  }
  normaliseNewsBankReceipt(read("data/historical-polls/newsbank/australian/Newspoll_Australian_2013-09-07_page-1.receipt.json"), {
    root: ROOT, receiptPath: path.join(ROOT, "data/historical-polls/newsbank/australian/Newspoll_Australian_2013-09-07_page-1.receipt.json"), write: apply,
  });
  accepted.push({
    cycle: "2013", firm: "Newspoll", fieldworkEnd: "2013-09-05", published: "2013-09-07",
    pdf: "data/historical-polls/newsbank/australian/Newspoll_Australian_2013-09-07_page-1.pdf",
    pdfLabel: "Weekend Australian — Newspoll report (NewsBank PDF)", publisher: "The Australian",
    newsBankUrl: read("data/historical-polls/newsbank/australian/Newspoll_Australian_2013-09-07_page-1.receipt.json").newsBankUrl,
    newsBankLabel: "Original article on NewsBank (library sign-in)",
    docref: "news/148A79A56B5C8660",
    evidenceReceipt: "data/historical-polls/newsbank/australian/Newspoll_Australian_2013-09-07_page-1.receipt.json",
  });
  for (const row of accepted) {
    const matches = ledger.waves.filter((p) => p.cycle === row.cycle && p.firm === row.firm && p.fieldworkEnd === row.fieldworkEnd);
    if (matches.length) assert.deepEqual(matches[0], row, `${row.fieldworkEnd}: existing source record is idempotent`);
    else ledger.waves.push(row);
  }
  ledger.waves.sort((a, b) => a.fieldworkEnd.localeCompare(b.fieldworkEnd) || a.firm.localeCompare(b.firm));
  if (apply) {
    for (const { end, published } of publications) {
      const row = polls.cyclePolls["2013"].find((p) => p.firm === "Newspoll" && p.date === end);
      const hist = history.polls.find((p) => p.house === "Newspoll" && p.end === end);
      row.published = published;
      hist.published = published;
    }
    writeAtomic(path.join(ROOT, "data/newspoll-newsbank-receipts.json"), JSON.stringify(ledger, null, 2) + "\n");
    writeAtomic(path.join(ROOT, "data/polls.json"), JSON.stringify(polls, null, 2) + "\n");
    writeAtomic(path.join(ROOT, "data/history-polls-2004-2025.json"), JSON.stringify(history, null, 2) + "\n");
  }
  return { apply, records: accepted.length, publications };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(applyNewsBankEvidence({ apply: process.argv.includes("--apply") }), null, 2));
