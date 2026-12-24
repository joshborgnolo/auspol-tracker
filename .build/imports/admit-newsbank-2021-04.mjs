#!/usr/bin/env node
import { articleLink } from "../poll-articles.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";

const APPLY = process.argv.includes("--apply");
const ROOT = process.cwd();
const PDF = ".build/poll-articles/Newspoll articles/Newspoll_Australian_2021-04-25_page-1.pdf";
const URL = articleLink(PDF);
const receipt = JSON.parse(fs.readFileSync(PDF.replace(/\.pdf$/, ".receipt.json"), "utf8"));
const bytes = fs.readFileSync(receipt.bodyTextFile, "utf8");
assert.equal(createHash("sha256").update(bytes).digest("hex"), receipt.bodyTextSha256);
const text = bytes.replace(/\s+/g, " ");
const quotations = [
  "The Coalition has recovered critical electoral territory ahead of the May budget, with popular support for the government returning to its 2019 election levels amid a boost in popularity for Scott Morrison.",
  "The poll was conducted between April 21 and April 24 and surveyed 1514 voters.",
  "the Coalition still trailing Labor on the two-party-preferred count 49-51",
  "The Coalition's primary vote lifted a point since the last poll, rising to 41 per cent",
  "Labor's primary vote remains unchanged at 38 per cent",
  "Satisfaction with his performance rose four points to 59 per cent, against a drop in dissatisfaction of three points to 37 per cent.",
  "Anthony Albanese has suffered a three-point drop in his satisfaction rankings to 40 per cent. With a two-point rise in dissatisfaction, the Labor leader has fallen to a net negative approval rating of minus three.",
  "In the head-to-head contest, Mr Morrison also recovered ground as the better prime minister, lifting four points to 56 per cent while his rival fell two points to 30 per cent.",
  "The Greens lost a point to 10 per cent",
  "Pauline Hanson's One Nation recovered a point to 3 per cent",
  "The total vote for other minor parties and independents fell a point to 8 per cent.",
];
for (const quote of quotations) assert(text.includes(quote), `quotation absent from retained PDF: ${quote}`);
const D = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const facts = JSON.parse(fs.readFileSync("data/poll-wave-facts.json", "utf8"));
const history = JSON.parse(fs.readFileSync("data/history-polls-2004-2025.json", "utf8"));
const waveKey = "newspoll:2021-04-24";
const note = `${receipt.title}, ${receipt.source}, ${receipt.published}; NewsBank ${receipt.docref}. Original PDF: ${URL}. Exclusive Newspoll for The Australian, 21–24 April, n=1514. Coalition 41, Labor 38, Greens 10, One Nation 3, Others 8; Labor 51–49 two-party. Morrison 59/37 satisfaction and 56/30 preferred PM. Albanese 40 satisfied, net minus three.`;

function only(rows, predicate, description) {
  const matches = rows.filter(predicate);
  assert.equal(matches.length, 1, `${description}: exact identity required`);
  return matches[0];
}
function fill(row, key, value) {
  if (row[key] != null) assert.deepEqual(row[key], value, `${key}: preserve existing published evidence`);
  row[key] = value;
}
function noteOnly(row) {
  if (row.sourceNote && !row.sourceNote.includes(receipt.docref)) row.sourceNote = `${row.sourceNote} ${receipt.docref}: ${URL}`;
  else row.sourceNote = note;
  if (row.releaseUrl && !row.url && row.url !== URL) assert.fail(`${waveKey}: source URL conflict`);
  if (row.url) assert.equal(row.url, URL, `${waveKey}: preserve source URL`);
  row.url = URL;
}
const vi = only(D.cyclePolls["2022"], (p) => p.date === "2021-04-24" && p.firm === "Newspoll-YouGov", "April Newspoll wave");
for (const [key, expected] of Object.entries({ alp: 38, lnp: 41, grn: 10, onp: 3, oth: 8, tpp_alp: 51, tpp_lnp: 49 })) assert.equal(vi[key], expected, `existing ${key}`);
fill(vi, "sample", 1514);
fill(vi, "dateStart", "2021-04-21");
fill(vi, "published", "2021-04-25");
fill(vi, "client", "The Australian");
noteOnly(vi);
const leader = only(D.cycleApproval["2019"], (p) => p.date === "2021-04-24" && p.firm === "Newspoll", "April Newspoll leadership");
assert.equal(leader.pmNet, 22);
assert.equal(leader.oppNet, -3);
assert.equal(leader.pmPpm, 56);
assert.equal(leader.oppPpm, 30);
noteOnly(leader);
const historic = only(history.polls, (p) => p.house === "Newspoll" && p.end === "2021-04-24", "history metadata wave");
assert.deepEqual([historic.n, historic.start, historic.end, historic.published, historic.alp, historic.lnp], [1514, "2021-04-21", "2021-04-24", "2021-04-25", 38, 41]);
for (const [field, value] of [["start", "2021-04-21"], ["sample", 1514], ["published", "2021-04-25"], ["client", "The Australian"], ["method_url", URL]]) {
  const rows = facts.waves.filter((r) => r.house === "Newspoll" && r.end === "2021-04-24" && r.field === field);
  if (rows.length) {
    assert.equal(rows.length, 1, `${field}: duplicate fact`);
    assert.deepEqual(rows[0].value, value, `${field}: preserve existing value`);
  } else facts.waves.push({ house: "Newspoll", end: "2021-04-24", field, value });
}
const proof = {
  schema: 1, type: "newsbank-native-pdf-admission", docref: receipt.docref, receipt: PDF.replace(/\.pdf$/, ".receipt.json"),
  sourceUrl: URL, captureSha256: receipt.captureSha256, bodyTextSha256: receipt.bodyTextSha256,
  quotations,
  admissions: [{ row: "cyclePolls[2022]", identity: waveKey, attributes: { sample: 1514, dateStart: "2021-04-21", published: "2021-04-25", client: "The Australian", url: URL }, noNewVoteRecord: true }, { row: "cycleApproval[2019]", identity: "Newspoll|2021-04-24", keeps: { pmNet: 22, oppNet: -3, pmPpm: 56, oppPpm: 30 }, sourceUrl: URL }],
  omitted: ["Demographic cells not printed in the article text", "Interview mode not printed in the article", "Any imagined Newspoll-YouGov alternative party labels"],
};
if (APPLY) {
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  writeAtomic("data/poll-wave-facts.json", JSON.stringify(facts, null, 2) + "\n");
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  fs.writeFileSync(".build/historical-poll-src/newsbank-2021-04-proof.json", JSON.stringify(proof, null, 2) + "\n");
}
console.log(JSON.stringify({ applied: APPLY, wave: vi, leader, facts: facts.waves.filter((r) => r.end === "2021-04-24"), proof: ".build/historical-poll-src/newsbank-2021-04-proof.json" }, null, 2));

export function verifyApril2021() {
  const current = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
  const row = only(current.cyclePolls["2022"], (r) => r.date === "2021-04-24" && r.firm === "Newspoll-YouGov", "2021 Newspoll-YouGov VI row");
  assert.deepEqual({ alp: row.alp, lnp: row.lnp, grn: row.grn, onp: row.onp, oth: row.oth, tpp_alp: row.tpp_alp, tpp_lnp: row.tpp_lnp }, { alp: 38, lnp: 41, grn: 10, onp: 3, oth: 8, tpp_alp: 51, tpp_lnp: 49 });
  assert.equal(row.sample, 1514);
  assert.equal(row.dateStart, "2021-04-21");
  assert.equal(row.published, "2021-04-25");
  assert.equal(row.client, "The Australian");
  assert.equal(row.url, URL);
  const pm = only(current.cycleApproval["2019"], (r) => r.date === "2021-04-24" && r.firm === "Newspoll", "2021 leadership");
  assert.equal(pm.url, URL);
  assert(pm.sourceNote.includes("1514"));
  assert(pm.sourceNote.includes("59/37"));
  assert(pm.sourceNote.includes("56/30"));
  assert(!pm.sourceNote.includes("43"));
  const n = fs.readFileSync("data/poll-wave-facts.json", "utf8");
  const factsNow = JSON.parse(n).waves.filter((r) => r.house === "Newspoll" && r.end === "2021-04-24");
  assert.equal(factsNow.filter((r) => r.field === "sample" && r.value === 1514).length, 1);
  assert.equal(factsNow.filter((r) => r.field === "published" && r.value === "2021-04-25").length, 1);
  return { wave: row.firm, date: row.date, sample: row.sample, mode: historic.method, published: row.published, preferredPM: [pm.pmPpm, pm.oppPpm], net: [pm.pmNet, pm.oppNet], directPdf: URL };
}
