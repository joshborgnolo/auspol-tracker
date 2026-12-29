#!/usr/bin/env node
/* Quadrant polls 1988-98: the newspaper and AAP reports from NewsBank, kept as article PDFs, with the
   sample, client, release day and fieldwork each one prints. Each report was read. The February 1998 wave
   takes the paper's voting story, not its Iraq story, which prints no voting figures. No vote figure changes.
   node .build/imports/file-quadrant-newsbank.mjs <retrieval folder> [--apply] */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { normaliseNewsBankReceipt } from "./newsbank-pdf-receipt.mjs";
import { newsBankReceipt } from "../poll-articles.mjs";

const [FROM, APPLY] = [process.argv[2], process.argv.includes("--apply")];
const DIR = ".build/poll-articles/Quadrant articles", SITE = "https://auspoltracker.com/poll-articles/";
/* what each report prints, by the wave's date after the move below */
const FACTS = {
  "1988-11-06": { sample: 1247, client: "Seven Network", start: "1988-11-05" },     // SMH 12 Nov: "last weekend", five capitals, for Channel 7
  "1989-10-22": { sample: 1217, client: "Seven Network", published: "1989-10-22" },  // SMH 23 Oct: "released yesterday"
  "1993-01-18": { client: "Herald Sun", published: "1993-01-18" },                   // The Age 19 Jan: "yesterday's Herald-Sun"
  "1997-10-17": { client: "Sunday Telegraph", published: "1997-10-19" },             // AAP: "tomorrow's edition"
  "1998-02-13": { client: "Sunday Telegraph", published: "1998-02-15" },
  "1998-04-10": { client: "Sunday Telegraph", published: "1998-04-12", sample: 827 },
  "1998-08-14": { client: "Herald Sun", published: "1998-08-16", start: "1998-08-14" },   // AAP: "conducted on Friday"
  "1998-08-28": { client: "Herald Sun", published: "1998-08-31", start: "1998-08-28", sample: 827 },   // "last Friday"
  "1998-09-24": { client: "Sunday Mail", published: "1998-09-27" },
};
/* the newspaper wins on fieldwork dates: a weekend poll ends on its Sunday */
const MOVE = ["1988-11-05", "1988-11-06"];
const PAPERS = [
  [/^Australian Associated Press/, "AAP", "AAP"], [/^Sydney Morning Herald/, "SMH", "The Sydney Morning Herald"],
  [/^Age\b/, "Age", "The Age"], [/^Sunday Telegraph/, "SundayTelegraph", "The Sunday Telegraph"],
];

const read = f => JSON.parse(fs.readFileSync(f, "utf8"));
const json = v => JSON.stringify(v, null, 2) + "\n";
const sha = f => createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const polls = read("data/polls.json"), facts = read("data/poll-wave-facts.json"), sources = read("data/poll-source-links.json");
const sourcesText = fs.readFileSync("data/poll-source-links.json", "utf8");
const addresses = read(".build/poll-articles/addresses.json");
const listed = fs.readFileSync(".build/poll-articles/public.txt", "utf8");
for (const list of [...Object.values(polls.cyclePolls), ...Object.values(polls.cycleApproval)])
  for (const row of list.filter(r => r.firm === "Quadrant" && r.date === MOVE[0])) {
    row.date = MOVE[1];
    for (let i = list.indexOf(row); i < list.length - 1 && list[i + 1].date < row.date; i++) [list[i], list[i + 1]] = [list[i + 1], list[i]];
  }
const rows = Object.values(polls.cyclePolls).flat().filter(r => r.firm === "Quadrant");

const state = read(`${FROM}/state-2a.json`).done;   // the 1993 queue found nothing
const chosen = { ...read(`${FROM}/state.json`).done, ...state, ...read(`${FROM}/state-2.json`).done };
const added = [], open = [];
for (const [was, { id, pdf }] of Object.entries(chosen).sort()) {
  const end = was === MOVE[0] ? MOVE[1] : was;
  assert(FACTS[end], `${end}: not read`);
  const doc = read(`${FROM}/doc-${id}.json`), paper = PAPERS.find(p => p[0].test(doc.source));
  assert(paper, `${end}: publisher ${doc.source}`);
  assert(!newsBankReceipt(`news/${id}`), `${end}: already saved`);
  const issue = new Date(`${doc.published} UTC`).toISOString().slice(0, 10);
  const page = String(doc.page || "none").replace(/^0+(?=.)/, "").replace(/[^A-Za-z0-9-]+/g, "-");
  const name = `Quadrant_${paper[1]}_${issue}_page-${page}.pdf`;
  const url = `https://infoweb-newsbank-com.ezproxy.sl.nsw.gov.au/explore/document?p=AWGLNB&docref=news%2F${id}`;
  added.push(name);
  if (APPLY) {
    const rel = `${DIR}/${name}`;
    fs.copyFileSync(pdf, rel, fs.constants.COPYFILE_EXCL);
    assert.equal(sha(rel), sha(pdf));
    normaliseNewsBankReceipt({ pdf: rel, product: "Access Global NewsBank", docref: `news/${id}`, title: doc.title, published: doc.published, source: doc.source, page: doc.page, documentUrl: url }, { root: ".", receiptPath: rel.replace(/\.pdf$/, ".receipt.json"), write: true });
  }
  addresses[name] = url;
  const m = rows.filter(r => r.date === end);
  assert.equal(m.length, 1, `${end}: wave`);
  m[0].sources = [...(m[0].sources || []), { label: "Self-hosted article PDF", url: SITE + name, publisher: paper[2] }];
  if (!listed.includes(name)) open.push(name);
}
let filled = 0;
for (const [end, fields] of Object.entries(FACTS)) for (const [field, value] of Object.entries(fields)) {
  const fact = facts.waves.find(x => x.house === "Quadrant" && x.end === end && x.field === field);
  if (fact) { assert.equal(fact.value, value, `${end}: ${field} is already ${fact.value}`); continue; }
  facts.waves.push({ house: "Quadrant", end, field, value }); filled++;
}
const order = Object.entries(addresses).filter(([n]) => !added.includes(n));
for (const n of added) { const at = order.findIndex(([k]) => k > n); order.splice(at < 0 ? order.length : at, 0, [n, addresses[n]]); }
if (APPLY) {
  facts.waves.sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field));
  fs.writeFileSync("data/polls.json", json(polls));
  fs.writeFileSync("data/poll-wave-facts.json", json(facts));
  // the old compiler's rows for the moved wave keep pointing at their own anchor
  assert(sources && sourcesText.includes(`Quadrant|${MOVE[0]}"`));
  fs.writeFileSync("data/poll-source-links.json", sourcesText.replaceAll(`Quadrant|${MOVE[0]}"`, `Quadrant|${MOVE[1]}"`));
  fs.writeFileSync(".build/poll-articles/addresses.json", JSON.stringify(Object.fromEntries(order), null, 1) + "\n");
  fs.appendFileSync(".build/poll-articles/public.txt", open.map(n => `${n}  # a Quadrant poll's report, published by the owner's request of 29 December 2026\n`).join(""));
}
console.log(JSON.stringify({ applied: APPLY, newPdfs: added.length, newPublic: open.length, filled }));
