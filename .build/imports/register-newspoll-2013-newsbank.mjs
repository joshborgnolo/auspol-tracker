import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const RECEIPT = "data/historical-polls/newsbank/australian/Newspoll_Australian_2013-09-07_page-1.receipt.json";
const ORIGINAL = "https://infoweb-newsbank-com.ezproxy.sl.nsw.gov.au/explore/document?p=AWGLNB&t=pubname%3AAUSB%21Australian%2C%2BThe%2FWeekend%2BAustralian%2C%2BThe%2FAustralian%2BMagazine%2C%2BThe%2B%28Australia%29%2Fyear%3A2013%212013%2Fmody%3A0907%21September%2B07&sort=YMD_date%3AD&val-base-0=newspoll&fld-base-0=alltext&currentHitNumber=1&docref=news%2F148A79A56B5C8660&hitDocref=news%2F148A79A56B5C8660&intent=0";
const apply = process.argv.includes("--apply");

const receipt = JSON.parse(fs.readFileSync(path.join(ROOT, RECEIPT), "utf8"));
const pdfPath = path.join(ROOT, receipt.pdf);
assert(receipt.newsBankUrl === ORIGINAL);
assert(receipt.docref === "news/148A79A56B5C8660");
assert(receipt.published === "September 7, 2013");
const digest = createHash("sha256").update(fs.readFileSync(pdfPath)).digest("hex");
assert.equal(digest, receipt.pdfSha256);
const text = execFileSync("pdftotext", ["-layout", pdfPath, "-"], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
assert.match(text, /Date: September 7, 2013/);
assert.match(text, /with more than 2500 voters from Tuesday to Thursday this week/);
assert.match(text, /the Coalition's primary vote has been steady at 46 per cent/);
assert.match(text, /ALP being reduced to less than 50 MPs/);

const source = {
  cycle: "2013", firm: "Newspoll", fieldworkEnd: "2013-09-05",
  published: "2013-09-07",
  pdf: receipt.pdf,
  pdfLabel: "Weekend Australian — Newspoll report (NewsBank PDF)",
  publisher: "The Australian",
  newsBankUrl: ORIGINAL,
  newsBankLabel: "Original article on NewsBank (library sign-in)",
  docref: receipt.docref,
  evidenceReceipt: RECEIPT,
};
const dataPath = path.join(ROOT, "data/newspoll-newsbank-receipts.json");
const ledger = fs.existsSync(dataPath) ? JSON.parse(fs.readFileSync(dataPath, "utf8")) : { waves: [] };
const prior = ledger.waves.filter((row) => row.firm === source.firm && row.fieldworkEnd === source.fieldworkEnd && row.cycle === source.cycle);
assert.equal(prior.length <= 1, true);
assert.deepEqual(prior.length ? prior[0] : source, source);
if (!prior.length) ledger.waves.push(source);
ledger.waves.sort((a, b) => a.fieldworkEnd.localeCompare(b.fieldworkEnd) || a.firm.localeCompare(b.firm));
if (apply) writeAtomic(dataPath, JSON.stringify(ledger, null, 2) + "\n");

const pollsPath = path.join(ROOT, "data/polls.json");
const polls = JSON.parse(fs.readFileSync(pollsPath, "utf8"));
const row = polls.cyclePolls[source.cycle].find((r) => r.firm === source.firm && r.date === source.fieldworkEnd);
assert(row);
const history = JSON.parse(fs.readFileSync(path.join(ROOT, "data/history-polls-2004-2025.json"), "utf8"));
const h = history.polls.find((r) => r.house === "Newspoll" && r.end === source.fieldworkEnd);
assert(h && h.start && h.end === source.fieldworkEnd && h.n > 0);
assert(!h.published || h.published === source.published);
if (row.published && row.published !== source.published) throw new Error("contradictory publication date");
row.published = source.published;
h.published = source.published;
if (apply) {
  writeAtomic(pollsPath, JSON.stringify(polls, null, 2) + "\n");
  writeAtomic(path.join(ROOT, "data/history-polls-2004-2025.json"), JSON.stringify(history, null, 2) + "\n");
}
console.log(JSON.stringify({ apply, registered: true, changes: ledger.waves.length, date: row.published }, null, 2));
