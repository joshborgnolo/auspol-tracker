#!/usr/bin/env node
/* The McNair Anderson (Gallup) polls of 1980-85, from their own papers' pages in Google News Archive
   and ProQuest (1973-83).
   Each page was read by eye. A page dates its poll only where it is, or names, the first report of it; a
   fieldwork start is set only where the report names the weekends.
   A scan folder may hold a ready PDF (page, then an enlarged clipping) in place of the page image. No vote figure is changed.
   node .build/imports/file-sun-herald-mcnair-pages.mjs <folder of page scans> [--apply] */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const [SCANS, APPLY] = [process.argv[2], process.argv.includes("--apply")];
const FIRM = "McNair Anderson", DIR = ".build/poll-articles/McNair articles", SITE = "https://auspoltracker.com/poll-articles/";
// wave, paper, issue, page, published?, fieldwork start
const PAGES = [
  // saved by hand from ProQuest. The Sun-Herald's own release; the Canberra Times of 22 October quotes it a day later
  ["1973-10-15", "Sun-Herald", "1973-10-21", 4, true, null, { url: "https://www.proquest.com/docview/3389320320", corrects: true }],
  // the Herald of 6 December says the Sydney Sun published these figures the day before
  ["1975-11-30", "SMH", "1975-12-06", 5, true, "1975-11-22", { published: "1975-12-05", url: "https://www.proquest.com/docview/2525696184" }],
  ["1977-08-14", "Sun-Herald", "1977-08-21", 42, true, "1977-08-06", { url: "https://www.proquest.com/docview/2525757810" }],
  // the Herald's election-day round-up of the polls, with the Sun's telephone Gallup of 3-4 March
  ["1983-03-04", "SMH", "1983-03-05", 2, false, "1983-03-03", { url: "https://www.proquest.com/docview/3389406867" }],
  // saved by hand from ProQuest: a column quoting the Gallup's 51-42 a few days after it first appeared
  ["1975-11-27", "Sun-Herald", "1975-11-30", 15, false, null, { url: "https://www.proquest.com/docview/2525783681" }],
  // the Sun-Herald's own release, naming both weekends
  ["1976-08-15", "Sun-Herald", "1976-08-22", 7, true, "1976-08-07"],
  // an approval-ratings release a fortnight on, which repeats the voting figures
  ["1976-12-12", "Sun-Herald", "1976-12-26", 5, false, "1976-12-04"],
  // an approval-ratings release that repeats the voting figures; its sample replaces one of unknown origin
  ["1977-11-13", "Sun-Herald", "1977-11-20", 7, false, "1977-11-05", { sample: 2043, sampleWas: 1953 }],
  // a round-up naming the Sydney Sun's issue of 17 February as this poll's appearance
  ["1983-02-13", "Sun-Herald", "1983-02-20", 2, true, "1983-02-12", { published: "1983-02-17", sample: 1096 }],
  ["1980-05-11", "SMH", "1980-05-22", 9, false, null],
  ["1980-09-14", "Sun-Herald", "1980-09-21", 2, true, "1980-09-06"],
  ["1981-10-11", "Sun-Herald", "1981-10-18", 2, true, "1981-10-03"],
  ["1982-02-14", "Sun-Herald", "1982-02-21", 2, true, "1982-02-06"],
  ["1982-08-08", "Sun-Herald", "1982-08-15", 3, true, "1982-08-07"],
  ["1982-11-14", "Sun-Herald", "1982-11-21", 2, true, null],
  ["1983-08-14", "Sun-Herald", "1983-08-21", 3, false, null],
  ["1984-06-10", "Sun-Herald", "1984-06-17", 41, true, "1984-06-02"],
  ["1984-08-12", "Sun-Herald", "1984-08-19", 44, true, "1984-08-11"],
  ["1984-09-09", "Sun-Herald", "1984-09-16", 2, true, null],
  ["1985-05-12", "Sun-Herald", "1985-05-19", 13, true, "1985-05-11"],
  ["1985-07-14", "Sun-Herald", "1985-07-21", 2, true, "1985-07-06"],
  ["1985-08-11", "Sun-Herald", "1985-08-18", 2, true, "1985-08-03"],
  ["1985-09-15", "Sun-Herald", "1985-09-22", 3, true, "1985-09-07"],
  ["1985-12-15", "SMH", "1985-12-27", 3, false, null],
  // the Herald of 11 February reports the Sydney Sun's first Gallup of the campaign, out the day before
  ["1983-02-06", "SMH", "1983-02-11", 11, true, "1983-02-05", { published: "1983-02-10", sample: 1105 }],
  // one column of the Herald's election-eve table; it prints a sample, but the middle digit is not legible
  ["1983-02-27", "SMH", "1983-03-04", 2, false, "1983-02-26"],
  // the Herald of 3 March names the Sydney Sun's issue of the day before as this poll's appearance
  ["1983-02-27", "SMH", "1983-03-03", 10, true, "1983-02-26", { published: "1983-03-02", scan: "1983-02-27-mar3" }],
];
/* Three of the pages also table earlier Gallup results, [wave, Lib-NCP, ALP]; each is linked from the wave
   that names the page */
const TABLES = [
  ["1980-09-14", "Sun-Herald", [["1978-05-15", 50, 36], ["1978-08-13", 46, 43], ["1978-10-15", 40, 49], ["1978-12-15", 43, 45], ["1979-02-15", 44, 45], ["1979-04-15", 44, 45], ["1979-05-15", 43, 46], ["1979-08-12", 41, 48], ["1979-10-14", 44, 46], ["1980-02-15", 44, 47], ["1980-04-15", 44, 46], ["1980-05-11", 44, 47], ["1980-06-15", 47, 46], ["1980-07-13", 44, 46], ["1980-08-15", 43, 46]]],
  ["1977-08-14", "Sun-Herald", [["1976-04-15", 53, 41], ["1976-06-15", 53, 43], ["1976-10-15", 49, 44], ["1977-02-13", 47, 46], ["1977-04-03", 47, 44], ["1977-05-15", 47, 43], ["1977-06-12", 46, 42]]],
  ["1973-10-15", "Sun-Herald", [["1973-07-15", 45, 49]]],
];
/* the July 1973 wave carried the date of a later report that merely quotes it */
const NOT_PUBLICATION = [["1973-07-15", "1973-10-22"]];
const read = f => JSON.parse(fs.readFileSync(f, "utf8"));
const D = read("data/polls.json"), facts = read("data/poll-wave-facts.json"), addresses = read(".build/poll-articles/addresses.json");
const rows = Object.values(D.cyclePolls).flat();
const rowOf = end => { const m = rows.filter(r => r.firm === FIRM && r.date === end); assert.equal(m.length, 1, `${end}: one wave`); return m[0]; };
const named = new Map(), added = [];
function link(row, name, paper) {
  const url = SITE + name;
  if (!(row.sources || []).some(s => s.url === url)) row.sources = [...(row.sources || []), { label: "Self-hosted article PDF", url, publisher: paper }];
}
function fill(row, field, key, value) {
  if (value == null || row[key] != null) return;
  row[key] = value;
  if (!facts.waves.some(w => w.house === FIRM && w.end === row.date && w.field === field)) facts.waves.push({ house: FIRM, end: row.date, field, value });
}
for (const [end, paper, issue, page, first, start, said = {}] of PAGES) {
  const name = `McNair-Anderson_${paper}_${issue}_page-${page}.pdf`, row = rowOf(end);
  named.set(end, name);
  if (!(name in addresses)) added.push(name);
  addresses[name] = said.url || `https://news.google.com/newspapers?nid=lL5f5cZgq8MC&dat=${issue.replaceAll("-", "")}&printsec=frontpage&hl=en`;
  if (APPLY && !fs.existsSync(`${DIR}/${name}`)) {
    const ready = `${SCANS}/${said.scan || end}.pdf`;
    if (fs.existsSync(ready)) fs.copyFileSync(ready, `${DIR}/${name}`);
    else execFileSync("/usr/bin/sips", ["-s", "format", "pdf", `${SCANS}/${end}.png`, "--out", `${DIR}/${name}`]);
  }
  link(row, name, paper);
  if (said.corrects) {
    row.published = said.published || issue;
    const fact = facts.waves.find(w => w.house === FIRM && w.end === end && w.field === "published");
    if (fact) fact.value = row.published; else facts.waves.push({ house: FIRM, end, field: "published", value: row.published });
  }
  if (first) fill(row, "published", "published", said.published || issue);
  if (said.sampleWas && row.sample === said.sampleWas) {
    row.sample = said.sample;
    const fact = facts.waves.find(w => w.house === FIRM && w.end === end && w.field === "sample");
    if (fact) fact.value = said.sample; else facts.waves.push({ house: FIRM, end, field: "sample", value: said.sample });
  }
  fill(row, "sample", "sample", said.sample);
  fill(row, "start", "dateStart", start);
}
for (const [from, paper, table] of TABLES) for (const [end, lnp, alp] of table) {
  const row = rowOf(end);
  assert(row.lnp === lnp && row.alp === alp, `${end}: the table prints ${lnp}-${alp}`);
  link(row, named.get(from), paper);
}
for (const [end, was] of NOT_PUBLICATION) { const row = rowOf(end); if (row.published === was) delete row.published; }
/* a wave with a verified manifest must still match it: carry the publication dates across */
const manifest = read("data/historical-poll-waves.json");
for (const end of [...NOT_PUBLICATION.map(([e]) => e), ...PAGES.filter(p => p[6]?.corrects).map(p => p[0])]) {
  const row = rowOf(end), wave = manifest.waves.find(w => w.poll.sourceId === row.sourceId);
  if (!wave) continue;
  if (row.published) wave.poll.published = row.published; else delete wave.poll.published;
}
/* AGB McNair waves of 1990 and 1992 that the Canberra Times reported, naming AGB, in copies the site
   already holds: [wave, Lib-NCP, ALP, saved article] */
const TIMES = [
  ["1990-02-17", 32, 38, "trove-The-Canberra-Times-1990-02-21-131180529.pdf"],
  ["1992-08-26", 43, 37, "trove-The-Canberra-Times-1992-09-12-126942162.pdf"],
];
for (const [end, lnp, alp, name] of TIMES) {
  const m = rows.filter(r => r.firm === "AGB McNair" && r.date === end);
  assert.equal(m.length, 1, `${end}: one wave`);
  assert(m[0].lnp === lnp && m[0].alp === alp, `${end}: the report prints ${lnp}-${alp}`);
  assert(name in addresses && fs.existsSync(`.build/poll-articles/Trove articles/${name}`), name);
  link(m[0], name, "The Canberra Times");
}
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
  if (added.length) fs.appendFileSync(".build/poll-articles/public.txt", added.map(n => `${n}  # a Nielsen or McNair poll's report, published by the owner's request of 27 December 2026\n`).join(""));
}
console.log(JSON.stringify({ applied: APPLY, pages: PAGES.length, newPages: added.length, tabled: TABLES.reduce((n, t) => n + t[2].length, 0) }));
