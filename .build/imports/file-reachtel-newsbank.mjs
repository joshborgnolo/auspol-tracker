#!/usr/bin/env node
/* National ReachTEL polls 2013-18: news reports from NewsBank, kept as article PDFs beside the poll's
   own link. Each report was read: it gives the wave's figures as that poll's result, not as a passing
   mention, a seat or state poll, or an earlier wave's. A publication date is added only where the
   report names the day of release. No figure, sample or fieldwork date is changed.
   node .build/imports/file-reachtel-newsbank.mjs <retrieval folder> [--apply] */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { normaliseNewsBankReceipt } from "./newsbank-pdf-receipt.mjs";
import { newsBankReceipt } from "../poll-articles.mjs";

const [FROM, APPLY] = [process.argv[2], process.argv.includes("--apply")];
const FIRM = "ReachTEL", DIR = ".build/poll-articles/ReachTEL articles", SITE = "https://auspoltracker.com/poll-articles/";
/* matched by their figures, but not a report of that wave */
const REJECTED = ["2013-08-04", "2013-08-26", "2014-05-03", "2015-01-27", "2015-03-29", "2016-02-11", "2017-05-11"];
/* saved earlier for the leader ratings, and report these waves' voting figures */
const HELD = {
  "2015-03-29": "ReachTEL_Guardian_2015-04-01_page-none.pdf",
  "2018-01-25": "ReachTEL_AAP_2018-01-27_page-none.pdf",
};
const PUBLISHED = {
  "2015-10-22": "2015-10-23",   // "broadcast on Seven News on Friday"
  "2017-01-12": "2017-01-16",   // "taken on Thursday and released on Monday"
  "2017-06-29": "2017-06-30",   // "yesterday's Sky News ReachTEL poll", 1 July
  "2017-08-23": "2017-08-24",   // "released on Thursday"
};
const PAPERS = [
  [/^Australian Associated Press/, "AAP", "AAP"], [/^Sydney Morning Herald/, "SMH", "The Sydney Morning Herald"],
  [/^Sunday Territorian/, "SundayTerritorian", "Sunday Territorian"], [/^Deutsche Press/, "DPA", "DPA"],
  [/^Age\b/, "Age", "The Age"], [/^West Australian/, "WestAustralian", "The West Australian"],
  [/^Guardian/, "Guardian", "The Guardian"], [/^Courier Mail/, "CourierMail", "The Courier-Mail"], [/^Mercury/, "Mercury", "The Mercury"],
];

const read = f => JSON.parse(fs.readFileSync(f, "utf8"));
const D = read("data/polls.json"), facts = read("data/poll-wave-facts.json");
const addresses = read(".build/poll-articles/addresses.json");
const state = read(`${FROM}/state.json`);
const sha = f => createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const rows = Object.values(D.cyclePolls).flat().filter(r => r.firm === FIRM);
const added = [], open = [], linked = [];
const listed = fs.readFileSync(".build/poll-articles/public.txt", "utf8");

function link(end, name, publisher) {
  const m = rows.filter(r => r.date === end);
  assert(m.length, `${end}: no wave`);
  const site = SITE + name;
  for (const row of m) if (row.url !== site && !(row.sources || []).some(s => s.url === site))
    row.sources = [...(row.sources || []), { label: "Self-hosted article PDF", url: site, publisher }];
  linked.push(end);
  if (!listed.includes(name) && !open.includes(name)) open.push(name);
}

for (const [end, { id, pdf }] of Object.entries(state.done).sort()) {
  if (REJECTED.includes(end)) continue;
  const doc = read(`${FROM}/doc-${id}.json`);
  const paper = PAPERS.find(p => p[0].test(doc.source));
  assert(paper, `${end}: publisher ${doc.source}`);
  const held = newsBankReceipt(`news/${id}`);
  let name;
  if (held) {   // already saved, under whatever name: link that copy
    name = path.basename(held).replace(/\.receipt\.json$/, ".pdf");
    assert(fs.existsSync(path.join(path.dirname(held), name)), `${end}: ${name}`);
  } else {
    const issue = new Date(`${doc.published} UTC`).toISOString().slice(0, 10);
    const page = String(doc.page || "none").replace(/^0+(?=.)/, "").replace(/[^A-Za-z0-9-]+/g, "-");
    name = `${FIRM}_${paper[1]}_${issue}_page-${page}.pdf`;
    if (fs.existsSync(`${DIR}/${name}`) || added.includes(name)) name = name.replace(/\.pdf$/, `_${id}.pdf`);
    const url = `https://infoweb-newsbank-com.ezproxy.sl.nsw.gov.au/explore/document?p=AWGLNB&docref=news%2F${id}`;
    added.push(name);
    if (APPLY) {
      fs.copyFileSync(pdf, `${DIR}/${name}`, fs.constants.COPYFILE_EXCL);
      assert.equal(sha(`${DIR}/${name}`), sha(pdf));
      const rel = `${DIR}/${name}`;
      normaliseNewsBankReceipt({ pdf: rel, product: "Access Global NewsBank", docref: `news/${id}`, title: doc.title, published: doc.published, source: doc.source, page: doc.page, documentUrl: url }, { root: ".", receiptPath: rel.replace(/\.pdf$/, ".receipt.json"), write: true });
    }
    addresses[name] = url;
  }
  link(end, name, paper[2]);
}
for (const [end, name] of Object.entries(HELD)) {
  assert(fs.existsSync(`${DIR}/${name}`), name);
  link(end, name, PAPERS.find(p => name.includes(`_${p[1]}_`))[2]);
}
let dated = 0;
for (const [end, value] of Object.entries(PUBLISHED)) {
  const fact = facts.waves.find(x => x.house === FIRM && x.end === end && x.field === "published");
  if (fact) { assert.equal(fact.value, value, `${end}: published is already ${fact.value}`); continue; }
  facts.waves.push({ house: FIRM, end, field: "published", value }); dated++;
}
// each new address goes in beside its neighbours, leaving the file's own order alone
const order = Object.entries(addresses).filter(([n]) => !added.includes(n));
for (const n of added) { const at = order.findIndex(([k]) => k > n); order.splice(at < 0 ? order.length : at, 0, [n, addresses[n]]); }
if (APPLY) {
  const json = v => JSON.stringify(v, null, 2) + "\n";
  facts.waves.sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field));
  fs.writeFileSync("data/polls.json", json(D));
  fs.writeFileSync("data/poll-wave-facts.json", json(facts));
  fs.writeFileSync(".build/poll-articles/addresses.json", JSON.stringify(Object.fromEntries(order), null, 1) + "\n");
  fs.appendFileSync(".build/poll-articles/public.txt", open.map(n => `${n}  # a ReachTEL poll's report, published by the owner's request of 29 December 2026\n`).join(""));
}
console.log(JSON.stringify({ applied: APPLY, waves: linked.length, newPdfs: added.length, newPublic: open.length, dated }));
