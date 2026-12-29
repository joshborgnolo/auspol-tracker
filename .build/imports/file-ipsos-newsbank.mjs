#!/usr/bin/env node
/* Ipsos polls 2014-22: the newspaper reports from NewsBank, kept as article PDFs beside each poll's own
   link, and the fieldwork dates and samples those reports print (owner's rule: the newspaper wins on
   fieldwork dates). Each report was read. Where the first match was only a comment or a passing mention, a
   named second report replaces it. No vote figure is changed.
   node .build/imports/file-ipsos-newsbank.mjs <retrieval folder> [--apply] */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { normaliseNewsBankReceipt } from "./newsbank-pdf-receipt.mjs";
import { newsBankReceipt } from "../poll-articles.mjs";
import { steady } from "../steady-json.mjs";

const [FROM, APPLY] = [process.argv[2], process.argv.includes("--apply")];
const DIR = ".build/poll-articles/Ipsos articles", SITE = "https://auspoltracker.com/poll-articles/";
/* wave as filed, then as the newspaper dates it */
const MOVES = [
  ["2015-01-30", "2015-01-29", "2015-01-31", "AFR 2 Feb 2015: 'from Thursday night to Saturday night last week'", "18AF25208566A8F0"],
  ["2015-05-17", "2015-05-14", "2015-05-16", "AFR 18 May 2015: 'from Thursday night to Saturday night after Tuesday's federal budget'", "18B128FAC6F28C98"],
  ["2017-03-25", "2017-03-23", "2017-03-25", "AFR 27 Mar 2017: 'from Thursday night to Saturday evening last week'", "18B0741677F07EE0"],
  ["2017-05-11", "2017-05-10", "2017-05-13", "SMH 15 May 2017: 'conducted from Wednesday to Saturday'", "16461E184D5F1498"],
  ["2017-12-02", "2017-11-29", "2017-12-02", "SMH 4 Dec 2017: 'from November 29 to December 2'", null],
  ["2018-05-12", "2018-05-09", "2018-05-12", "The Age 14 May 2018: 'from May 9 to 12'", "16BE13FD27096880"],
  ["2018-06-24", "2018-06-20", "2018-06-23", "The Age web 25 June 2018: 'from June 20 to 23'", "16CC0E7955905708"],
  ["2018-07-20", "2018-07-18", "2018-07-21", "The Age web 23 July 2018: 'from July 18 to 21'", "16D549454AC274A0"],
];
const SAMPLES = { "2015-08-15": [1401, 1402], "2017-09-09": [1400, 1403] };   // SMH 17 Aug 2015, The Age 11 Sep 2017
const PUBLISHED = { "2015-05-16": "2015-05-18", "2018-07-21": "2018-07-23" };
/* reports the repository already held, by the wave's date after the moves */
const HELD = {
  "2014-11-01": "Ipsos_SMH_2014-11-03_page-1.pdf", "2015-04-11": "Ipsos_SMH_2015-04-13_page-1.pdf",
  "2015-05-16": "Ipsos_AFR_2015-05-18_page-1.pdf", "2015-07-04": "Ipsos_Age_2015-07-06_page-6.pdf",
  "2016-03-12": "Ipsos_SMH_2016-03-14_page-1.pdf", "2016-06-16": "Ipsos_AAP_2016-06-17_page-none.pdf",
  "2017-05-13": "Ipsos_SMH_2017-05-15_page-1.pdf", "2017-09-09": "Ipsos_Age_2017-09-11_page-1.pdf",
  "2017-12-02": "Ipsos_SMH_2017-12-04_page-1.pdf", "2018-05-12": "Ipsos_Age_2018-05-14_page-1.pdf",
  "2018-07-21": "Ipsos_AgeWeb_2018-07-23_page-none.pdf", "2018-08-18": "Ipsos_SMHWeb_2018-08-19_page-none.pdf",
  "2018-12-15": "Ipsos_SMHWeb_2018-12-16_page-none.pdf",
};
const PAPERS = [
  [/^Australian Associated Press/, "AAP", "AAP"], [/^Sydney Morning Herald.*Web/, "SMHWeb", "The Sydney Morning Herald"],
  [/^Sydney Morning Herald/, "SMH", "The Sydney Morning Herald"], [/^Age, The\/.*Web/, "AgeWeb", "The Age"], [/^Age\b/, "Age", "The Age"],
  [/^Australian Financial Review/, "AFR", "The Australian Financial Review"], [/^Canberra Times/, "CanberraTimes", "The Canberra Times"],
  [/^ForeignAffairs/, "Conversation", "The Conversation"],
];

const read = f => JSON.parse(fs.readFileSync(f, "utf8"));
const sha = f => createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const LAYOUTS = [d => JSON.stringify(d, null, 2) + "\n", d => JSON.stringify(d, null, 1) + "\n", d => JSON.stringify(d) + "\n", steady];
function store(file) {
  const was = fs.readFileSync(file, "utf8"), data = JSON.parse(was);
  const layout = LAYOUTS.find(f => f(JSON.parse(was)) === was);
  assert(layout, `${file}: unknown layout`);
  return { file, data, write: () => fs.writeFileSync(file, layout(data)) };
}
const polls = store("data/polls.json"), history = store("data/history-polls-2004-2025.json");
const facts = store("data/poll-wave-facts.json"), undecided = store("data/undecided-history.json");
// hand-laid, one wave to a line: new waves are appended as text
const CORRECTIONS = ".build/historical-poll-src/research/fieldwork-date-corrections.json", newLines = [];

// 1. dates and samples, in every store that keys a wave by them
let moved = 0, sampled = 0;
function walk(o, house) {
  if (Array.isArray(o)) return o.forEach(v => walk(v, house));
  if (!o || typeof o !== "object") return;
  const h = o.firm || o.house || o.pollster || house;
  if (h === "Ipsos") {
    const key = ["date", "end"].find(k => o[k]);
    const move = key && MOVES.find(m => m[0] === o[key]);
    if (move) {
      o[key] = move[2];
      for (const s of ["start", "dateStart"]) if (o[s]) o[s] = move[1];
      moved++;
    }
    const n = key && SAMPLES[o[key]];
    if (n && o.n === n[0]) { o.n = n[1]; sampled++; }
  }
  for (const v of Object.values(o)) walk(v, h);
}
for (const s of [polls, history, facts, undecided]) walk(s.data);
// a moved row steps over its neighbours only where its new day needs it to: the lists run in date order
for (const list of [...Object.values(polls.data.cyclePolls), ...Object.values(polls.data.cycleApproval)])
  for (const row of list.filter(r => r.firm === "Ipsos" && MOVES.some(m => m[2] === r.date))) {
    const swap = (i, j) => { [list[i], list[j]] = [list[j], list[i]]; };
    let i = list.indexOf(row);
    while (i > 0 && list[i - 1].date > row.date) { swap(i, i - 1); i--; }
    while (i < list.length - 1 && list[i + 1].date < row.date) { swap(i, i + 1); i++; }
  }
// the two waves with no history row keep their start on the table row itself
for (const end of ["2015-05-16", "2018-07-21"]) {
  const start = MOVES.find(m => m[2] === end)[1];
  for (const row of Object.values(polls.data.cyclePolls).flat()) if (row.firm === "Ipsos" && row.date === end) row.dateStart = start;
}
for (const [was, start, end, evidence, id] of MOVES)
  if (!read(CORRECTIONS).waves.some(c => c.house === "Ipsos" && c.was === was))
    newLines.push(`    ${JSON.stringify({ house: "Ipsos", was, start, end, evidence, ...(id ? { docref: `news/${id}` } : {}) })}`);

// 2. the reports
const state = read(`${FROM}/state.json`).done, second = read(`${FROM}/state-2a.json`).done;
delete second["2022-05-07"];   // the second pick was a column; the AAP report stands
delete second["2015-10-17"];
const chosen = { ...state, ...second, ...read(`${FROM}/state-2.json`).done };
const addresses = read(".build/poll-articles/addresses.json");
const listed = fs.readFileSync(".build/poll-articles/public.txt", "utf8");
const rows = Object.values(polls.data.cyclePolls).flat().filter(r => r.firm === "Ipsos");
const added = [], open = [], linked = new Set();
function link(end, name, publisher) {
  const m = rows.filter(r => r.date === end);
  assert(m.length, `${end}: no wave`);
  const site = SITE + name;
  for (const row of m) if (row.url !== site && !(row.sources || []).some(s => s.url === site))
    row.sources = [...(row.sources || []), { label: "Self-hosted article PDF", url: site, publisher }];
  linked.add(end);
  if (!listed.includes(name) && !open.includes(name)) open.push(name);
}
const paperOf = (source, end) => { const p = PAPERS.find(p => p[0].test(source)); assert(p, `${end}: publisher ${source}`); return p; };

for (const [was, { id, pdf }] of Object.entries(chosen).sort()) {
  const end = MOVES.find(m => m[0] === was)?.[2] || was;
  const doc = read(`${FROM}/doc-${id}.json`);
  const paper = paperOf(doc.source, end);
  const held = newsBankReceipt(`news/${id}`);
  let name;
  if (held) {
    name = path.basename(held).replace(/\.receipt\.json$/, ".pdf");
    assert(fs.existsSync(path.join(path.dirname(held), name)), `${end}: ${name}`);
  } else {
    const issue = new Date(`${doc.published} UTC`).toISOString().slice(0, 10);
    const page = String(doc.page || "none").replace(/^0+(?=.)/, "").replace(/[^A-Za-z0-9-]+/g, "-");
    name = `Ipsos_${paper[1]}_${issue}_page-${page}.pdf`;
    if (fs.existsSync(`${DIR}/${name}`) || added.includes(name)) name = name.replace(/\.pdf$/, `_${id}.pdf`);
    const url = `https://infoweb-newsbank-com.ezproxy.sl.nsw.gov.au/explore/document?p=AWGLNB&docref=news%2F${id}`;
    added.push(name);
    if (APPLY) {
      const rel = `${DIR}/${name}`;
      fs.copyFileSync(pdf, rel, fs.constants.COPYFILE_EXCL);
      assert.equal(sha(rel), sha(pdf));
      normaliseNewsBankReceipt({ pdf: rel, product: "Access Global NewsBank", docref: `news/${id}`, title: doc.title, published: doc.published, source: doc.source, page: doc.page, documentUrl: url }, { root: ".", receiptPath: rel.replace(/\.pdf$/, ".receipt.json"), write: true });
    }
    addresses[name] = url;
  }
  link(end, name, paper[2]);
}
for (const [end, name] of Object.entries(HELD)) {
  assert(!Object.keys(chosen).some(k => (MOVES.find(m => m[0] === k)?.[2] || k) === end), `${end}: chosen twice`);
  assert(fs.existsSync(`${DIR}/${name}`), name);
  link(end, name, PAPERS.find(p => name.includes(`_${p[1]}_`))[2]);
}
let dated = 0;
for (const [end, value] of Object.entries(PUBLISHED)) {
  if (facts.data.waves.some(x => x.house === "Ipsos" && x.end === end && x.field === "published")) continue;
  facts.data.waves.push({ house: "Ipsos", end, field: "published", value }); dated++;
}
const order = Object.entries(addresses).filter(([n]) => !added.includes(n));
for (const n of added) { const at = order.findIndex(([k]) => k > n); order.splice(at < 0 ? order.length : at, 0, [n, addresses[n]]); }
if (APPLY) {
  facts.data.waves.sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field));
  for (const s of [polls, history, facts, undecided]) s.write();
  if (newLines.length) {
    const was = fs.readFileSync(CORRECTIONS, "utf8"), now = was.replace(/\n  \]\n\}\s*$/, `,\n${newLines.join(",\n")}\n  ]\n}\n`);
    assert.equal(JSON.parse(now).waves.length, JSON.parse(was).waves.length + newLines.length);
    fs.writeFileSync(CORRECTIONS, now);
  }
  fs.writeFileSync(".build/poll-articles/addresses.json", JSON.stringify(Object.fromEntries(order), null, 1) + "\n");
  fs.appendFileSync(".build/poll-articles/public.txt", open.map(n => `${n}  # an Ipsos poll's report, published by the owner's request of 29 December 2026\n`).join(""));
  // a rating read from a report now published cites the published copy, as articleLink gives it
  for (const table of ["data/newspapers-leader-ratings.csv", "data/newspapers-preferred-pm.csv"]) {
    let text = fs.readFileSync(table, "utf8");
    for (const n of open) text = text.replaceAll(new RegExp(`,${addresses[n].replace(/[.?+*]/g, "\\$&")}(?=\r?$)`, "gm"), `,${SITE}${n}`);
    fs.writeFileSync(table, text);
  }
  const csv = "data/newspapers-preferred-pm.csv";
  fs.writeFileSync(csv, fs.readFileSync(csv, "utf8").replace(/^2015-05-17(,tony_abbott,bill_shorten,44,39,,Ipsos,)/m, "2015-05-16$1"));
}
console.log(JSON.stringify({ applied: APPLY, waves: linked.size, newPdfs: added.length, newPublic: open.length, dated, moved, sampled }));
