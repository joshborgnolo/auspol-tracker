#!/usr/bin/env node
/* Saulwick (Herald Survey / Age Poll) waves 1987-94, from the Sydney Morning Herald's and The Age's
   own articles in NewsBank. Each article was read. A publication date is set only where the article
   is, or names, the first report; a fieldwork start only where it names the days. No vote figure and
   no fieldwork end date is changed.
   node .build/imports/file-saulwick-newsbank.mjs <retrieval folder> [--apply] */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { normaliseNewsBankReceipt } from "./newsbank-pdf-receipt.mjs";
import { newsBankReceipt } from "../poll-articles.mjs";

const [FROM, APPLY] = [process.argv[2], process.argv.includes("--apply")];
const FIRM = "Saulwick", DIR = ".build/poll-articles/Saulwick articles", SITE = "https://auspoltracker.com/poll-articles/";
// wave: first report's date, fieldwork start, sample
const F = (published, start, sample) => ({ published, start, sample });
const WAVES = {
  "1987-03-29": F("1987-04-04", null, 2000),   // prints "February" for the weekends of March: no start taken
  "1987-05-31": F("1987-06-06", "1987-05-23"),
  "1987-06-24": F(),                            // repeated beside the next week's figures
  "1987-07-01": F("1987-07-02", null, 1000),
  "1987-07-06": F("1987-07-07", null, 1000),
  "1987-09-02": F("1987-09-05", "1987-09-01", 1000),
  "1987-12-01": F("1987-12-03", "1987-11-30", 1000),
  "1988-02-02": F("1988-02-05", null, 1000),
  "1988-03-09": F("1988-03-12", "1988-03-07", 1000),
  "1988-03-30": F("1988-04-05", "1988-03-29", 1000),
  "1988-06-28": F("1988-07-01", "1988-06-27", 1000),   // the article of 2 July names the Herald of 1 July
  "1988-08-31": F("1988-09-02", "1988-08-30", 1000),
  "1988-11-02": F("1988-11-04", "1988-10-31", 1000),
  "1988-11-30": F("1988-12-02", null, 1000),
  "1989-03-01": F("1989-03-03", "1989-02-27", 1000),
  "1989-04-05": F("1989-04-07", null, 1000),   // a column of 8 April naming the Herald of 7 April
  "1989-05-03": F("1989-05-05", "1989-05-01", 1000),
  "1989-08-02": F("1989-08-04", null, 900),
  "1989-10-09": F("1989-10-11", "1989-10-02", 1000),
  "1989-11-01": F("1989-11-03", null, 1000),
  "1990-02-07": F("1990-02-09", "1990-02-05", 1000),
  "1990-02-26": F("1990-02-27", null, 1000),
  "1990-03-09": F("1990-03-12", null, 1000),
  "1990-03-23": F("1990-03-24", null, 2000),
  "1990-05-02": F("1990-05-04", null, 1000),
  "1990-05-30": F("1990-06-01", "1990-05-28", 1000),
  "1990-08-02": F("1990-08-03", "1990-07-30", 1000),
  "1990-08-22": F("1990-08-25", null, 1000),
  "1990-09-06": F("1990-09-07", null, 1000),
  "1991-02-06": F("1991-02-08", "1991-02-04", 1000),
  "1991-04-02": F("1991-04-05", null, 1000),
  "1991-05-02": F(null, null, 1000),           // a follow-up on the Democrats
  "1991-07-17": F("1991-07-22", null, 1000),
  "1991-08-15": F("1991-08-19", null, 1000),
  "1991-09-12": F("1991-09-16", null, 1000),
  "1991-10-24": F("1991-10-28", "1991-10-23", 1000),
  "1992-01-30": F("1992-02-03", null, 1000),
  "1992-04-03": F("1992-04-06", null, 1000),
  "1992-05-28": F("1992-06-01", "1992-05-27", 1000),
  "1992-07-02": F("1992-07-06", null, 1000),
  "1992-07-30": F("1992-08-03", "1992-07-29", 1000),
  "1992-09-03": F("1992-09-07", null, 1000),
  "1992-10-02": F("1992-10-06", null, 1000),
  "1992-10-29": F("1992-11-02", null, 1000),
  "1992-12-02": F("1992-12-07"),
  "1992-12-21": F(),                            // a round-up of 4 January
  "1993-01-28": F("1993-02-01", "1993-01-27", 1000),
  "1993-02-10": F("1993-02-12"),               // the article of 15 February names Friday's Herald
  "1993-03-12": F("1993-03-13"),
  "1993-03-31": F("1993-04-02", "1993-03-30", 1000),
  "1993-04-28": F("1993-05-03", null, 1000),
  "1993-06-02": F("1993-06-07", null, 1000),
  "1993-06-30": F("1993-07-05", null, 1000),
  "1993-07-28": F("1993-08-02", null, 1000),
  "1993-09-01": F("1993-09-04", "1993-08-31", 1000),
  "1993-09-28": F("1993-10-04", null, 1000),
  "1993-10-27": F("1993-11-01", null, 1000),
  "1993-12-01": F("1993-12-06", null, 1000),   // the article of 7 December names the Herald of the day before
  "1994-02-02": F("1994-02-07", "1994-02-01", 1000),
  "1994-03-02": F("1994-03-07", "1994-03-01", 1000),
  "1994-03-30": F("1994-04-04", null, 1000),
  "1994-06-01": F("1994-06-06", "1994-05-31", 1000),
  "1994-07-27": F("1994-08-01", "1994-07-26", 1000),
  "1994-08-31": F("1994-09-02", "1994-08-30", 1000),
  "1994-09-28": F("1994-10-03", "1994-09-27", 907),
  // second search, 28 December
  "1987-02-28": F("1987-03-07", null, 2000),   // "the last two weekends in February": no start taken
  "1987-04-26": F("1987-05-02", "1987-04-18", 2000),
  "1987-06-17": F("1987-06-18"),
  "1987-07-08": F("1987-07-09"),
  "1987-07-10": F("1987-07-11", null, 1586),
  "1987-09-30": F("1987-10-02", "1987-09-29", 876),
  "1988-06-01": F("1988-06-03", "1988-05-31", 1000),
  "1988-08-02": F("1988-08-05", "1988-08-01", 1000),
  "1988-10-04": F("1988-10-07", null, 1000),
  "1989-02-01": F("1989-02-03", "1989-01-31", 1000),
  "1989-05-31": F("1989-06-02", "1989-05-29", 1000),
  "1989-07-05": F("1989-07-07", "1989-07-03", 1000),
  "1989-12-06": F("1989-12-08", "1989-12-04", 1000),
  "1990-07-04": F("1990-07-06", "1990-07-02", 1000),
  "1990-10-03": F("1990-10-05", "1990-10-01", 1000),
  "1990-10-31": F("1990-11-02"),
  "1990-12-06": F("1990-12-11", "1990-12-05", 1000),
  "1991-06-19": F("1991-06-24", null, 1000),
  "1992-02-28": F("1992-03-02", "1992-02-27", 1000),
  "1992-04-30": F("1992-05-06", "1992-04-29", 1000),
  "1994-04-27": F("1994-05-02", "1994-04-26", 1000),
  "1994-06-29": F("1994-07-04", "1994-06-28", 1000),
  "1994-11-30": F("1994-12-03", null, 1000),
};
/* saved, but not that wave's own report of its voting figures: a later article repeating them
   (1988-05-04, 1991-03-06), a survey of migrants (1989-08-30), a Victorian poll on the GST
   (1991-11-23) and a report of the republic question only (1994-10-26) */
const NOT_PRINTED = ["1988-05-04", "1989-08-30", "1991-03-06", "1991-11-23", "1994-10-26"];
/* printed before the undecided were shared out, where the table has them shared out */
const AS_PRINTED = { "1994-11-30": [34.5, 37.5] };
/* a later or second-hand date the Herald's own release replaces */
const REDATED = ["1989-10-09"];

const read = f => JSON.parse(fs.readFileSync(f, "utf8"));
const D = read("data/polls.json"), facts = read("data/poll-wave-facts.json"), manifest = read("data/historical-poll-waves.json");
const addresses = read(".build/poll-articles/addresses.json");
const state = read(`${FROM}/state.json`);
const sha = f => createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const rows = Object.values(D.cyclePolls).flat().filter(r => r.firm === FIRM);
assert.deepEqual(Object.keys(state.done).sort(), [...Object.keys(WAVES), ...NOT_PRINTED].sort(), "every saved wave is decided");
const added = [], filled = { published: 0, dateStart: 0, sample: 0 }, differs = [];
const docref = name => { const f = `${DIR}/${name.replace(/\.pdf$/, ".receipt.json")}`; return fs.existsSync(f) ? read(f).docref : null; };
const byDoc = new Map();
for (const [end, w] of Object.entries(WAVES)) {
  const m = rows.filter(r => r.date === end);
  assert.equal(m.length, 1, `${end}: one wave`);
  const row = m[0], { id, pdf } = state.done[end], doc = read(`${FROM}/doc-${id}.json`);
  for (const v of AS_PRINTED[end] ?? [row.alp, row.lnp]) assert(new RegExp(`(?<![\\d.])${v}(?![\\d]|\\.\\d)`).test(doc.text), `${end}: ${v} is not printed`);
  let name = byDoc.get(id);
  const held = !name && newsBankReceipt(`news/${id}`);
  if (held) {   // already saved, under whatever name: link that copy
    name = path.basename(held).replace(/\.receipt\.json$/, ".pdf");
    assert(fs.existsSync(path.join(path.dirname(held), name)), `${end}: ${name}`);
    byDoc.set(id, name);
  }
  if (!name) {
    const code = /^Sydney Morning/.test(doc.source) ? "SMH" : /^Age\b/.test(doc.source) ? "Age" : null;
    assert(code, `${end}: publisher ${doc.source}`);
    const issue = new Date(`${doc.published} UTC`).toISOString().slice(0, 10);
    name = `Saulwick_${code}_${issue}_page-${String(doc.page || "none").replace(/^0+(?=.)/, "").replace(/[^A-Za-z0-9-]+/g, "-")}.pdf`;
    const at = fs.existsSync(`${DIR}/${name}`) ? docref(name) : undefined;
    if (at !== undefined && at !== `news/${id}`) name = name.replace(/\.pdf$/, `_${id}.pdf`);
    byDoc.set(id, name);
    const url = `https://infoweb-newsbank-com.ezproxy.sl.nsw.gov.au/explore/document?p=AWGLNB&docref=news%2F${id}`;
    if (!fs.existsSync(`${DIR}/${name}`)) {
      added.push(name);
      if (APPLY) {
        fs.copyFileSync(pdf, `${DIR}/${name}`, fs.constants.COPYFILE_EXCL);
        assert.equal(sha(`${DIR}/${name}`), sha(pdf));
        const rel = `${DIR}/${name}`;
        normaliseNewsBankReceipt({ pdf: rel, product: "Access Global NewsBank", docref: `news/${id}`, title: doc.title, published: doc.published, source: doc.source, page: doc.page, documentUrl: url }, { root: ".", receiptPath: rel.replace(/\.pdf$/, ".receipt.json"), write: true });
      }
      addresses[name] = url;
    }
  }
  const site = SITE + name;
  if (row.url !== site && !(row.sources || []).some(s => s.url === site))
    row.sources = [...(row.sources || []), { label: "Self-hosted article PDF", url: site, publisher: /_Age_/.test(name) ? "The Age" : "The Sydney Morning Herald" }];
  for (const [field, key, value] of [["published", "published", w.published], ["start", "dateStart", w.start], ["sample", "sample", w.sample]]) {
    if (!value || row[key] === value) continue;
    if (row[key] != null && !(key === "published" && REDATED.includes(end))) { differs.push([end, key, row[key], value]); continue; }
    row[key] = value; filled[key]++;
    const fact = facts.waves.find(x => x.house === FIRM && x.end === end && x.field === field);
    if (fact) fact.value = value; else facts.waves.push({ house: FIRM, end, field, value });
  }
  const wave = row.sourceId && manifest.waves.find(x => x.poll.sourceId === row.sourceId);
  if (wave) for (const k of ["published", "dateStart", "sample"]) if (row[k] != null) wave.poll[k] = row[k];
}
const listed = fs.readFileSync(".build/poll-articles/public.txt", "utf8");
const open = [...byDoc.values()].filter(n => !listed.includes(n));
// each new address goes in beside its neighbours, leaving the file's own order alone
const order = Object.entries(addresses).filter(([n]) => !added.includes(n));
for (const n of added) { const at = order.findIndex(([k]) => k > n); order.splice(at < 0 ? order.length : at, 0, [n, addresses[n]]); }
if (APPLY) {
  const json = v => JSON.stringify(v, null, 2) + "\n";
  facts.waves.sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field));
  fs.writeFileSync("data/polls.json", json(D));
  fs.writeFileSync("data/poll-wave-facts.json", json(facts));
  fs.writeFileSync("data/historical-poll-waves.json", json(manifest));
  fs.writeFileSync(".build/poll-articles/addresses.json", JSON.stringify(Object.fromEntries(order), null, 1) + "\n");
  fs.appendFileSync(".build/poll-articles/public.txt", open.map(n => `${n}  # a Saulwick poll's report, published by the owner's request of 27 December 2026\n`).join(""));
}
console.log(JSON.stringify({ applied: APPLY, waves: Object.keys(WAVES).length, newPdfs: added.length, newPublic: open.length, filled, differs }));
