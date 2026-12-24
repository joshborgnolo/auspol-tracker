#!/usr/bin/env node
import { articleLink } from "../poll-articles.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { writeAtomic } from "../atomic-write.mjs";

const APPLY = process.argv.includes("--apply");
const source = "data/historical-polls/newsbank/conversation/Newspoll_Conversation_2021-05-17_page-none";
const receipt = JSON.parse(fs.readFileSync(`${source}.receipt.json`, "utf8"));
const raw = fs.readFileSync(receipt.html, "utf8");
assert.equal(createHash("sha256").update(raw).digest("hex"), receipt.htmlSha256);
const text = receipt.bodyHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const pdfUrl = articleLink(receipt.pdf);
const quotes = {
  sampleAndDates: "This week's Newspoll , conducted May 13-16 from a sample of 1,506",
  voteAndTwoParty: "gave Labor a 51-49 lead, unchanged from the last Newspoll published three weeks ago. Primary votes were 41% Coalition (steady), 36% Labor (down two), 12% Greens (up two) and 2% One Nation (down one).",
  pmApproval: "58% were satisfied with Scott Morrison's performance (down one), and 38% were dissatisfied (up one), for a net approval of +20.",
  opponentApproval: "Anthony Albanese's net approval was down four points to -7, his worst ever net approval.",
  ppm: "Morrison led Albanese as better PM by 55-30",
};
for (const [field, quote] of Object.entries(quotes)) assert(text.includes(quote), `${field}: quotation not found in retained NewsBank article`);
const D = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const history = JSON.parse(fs.readFileSync("data/history-polls-2004-2025.json", "utf8"));
const facts = JSON.parse(fs.readFileSync("data/poll-wave-facts.json", "utf8"));
const historic = history.polls.filter((p) => p.house === "Newspoll" && p.end === "2021-05-16");
assert.equal(historic.length, 1);
assert.equal(historic[0].n, 1506);
assert.equal(historic[0].start, "2021-05-13");
assert.equal(historic[0].end, "2021-05-16");
assert.equal(historic[0].published, "2021-05-16");
assert.equal(historic[0].oth, 9);
const sourceNote = `Little change in post-budget Newspoll; Liberals win Tasmanian majority, The Conversation, Adrian Beaumont, 17 May 2021; Newspoll 13–16 May, n=1,506. Coalition 41, Labor 36, Greens 12, One Nation 2, Other 9, ALP 51–49. Preferred PM Morrison 55 / Albanese 30. Morrison 58 / 38 gives net approval +20; Albanese's quoted net is −7. Figures are quoted directly from the retained NewsBank article. ${pdfUrl}`;
const cycle = D.cyclePolls["2022"];
const matching = cycle.filter((p) => p.firm === "Newspoll-YouGov" && p.date === "2021-05-16");
assert(matching.length <= 1, "May 2021 VI row must not be duplicated");
if (!matching.length) {
  const candidate = {
    date: "2021-05-16", dateStart: "2021-05-13", published: "2021-05-16", firm: "Newspoll-YouGov",
    sample: 1506, alp: 36, lnp: 41, grn: 12, onp: 2, oth: 9,
    tpp_alp: 51, tpp_lnp: 49, url: pdfUrl, sourceNote,
  };
  const insertion = cycle.findIndex((p) => p.date > "2021-05-16" || p.firm === "Election");
  assert(insertion > 0, "cycle insertion point exists");
  cycle.splice(insertion, 0, candidate);
} else {
  for (const [field, value] of Object.entries({ sample: 1506, dateStart: "2021-05-13", published: "2021-05-16", alp: 36, lnp: 41, grn: 12, onp: 2, oth: 9, tpp_alp: 51, tpp_lnp: 49 })) assert.equal(matching[0][field], value, `existing May ${field}`);
}
const leaders = D.cycleApproval["2019"];
const leaderMatches = leaders.filter((p) => p.date === "2021-05-16" && p.firm === "Newspoll");
assert(leaderMatches.length <= 1, "May 2021 leadership row must not be duplicated");
const leader = {
  date: "2021-05-16", firm: "Newspoll", pmNet: 20, oppNet: -7, pmPpm: 55, oppPpm: 30,
  sourceNote: `The Conversation's Newspoll analysis, 17 May 2021, retains the n=1,506 sample and dates. Satisfaction Morrison 58 / disapproval 38 = net +20; Albanese net −7 (component levels not both printed). Preferred PM Morrison 55 / Albanese 30. PDF: ${pdfUrl}`,
  url: pdfUrl,
};
if (leaderMatches.length) {
  for (const key of ["pmNet", "oppNet", "pmPpm", "oppPpm"]) if (leaderMatches[0][key] != null) assert.equal(leaderMatches[0][key], leader[key], `${key}: do not overwrite an existing reported value`);
  Object.assign(leaderMatches[0], leader);
} else {
  leaders.push(leader);
  leaders.sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));
}
for (const [field, value] of [["sample", 1506], ["start", "2021-05-13"], ["published", "2021-05-16"], ["method_url", pdfUrl]]) {
  const prior = facts.waves.filter((p) => p.house === "Newspoll" && p.end === "2021-05-16" && p.field === field);
  if (prior.length) {
    assert.equal(prior.length, 1);
    assert.deepEqual(prior[0].value, value, `${field}: preserve an existing confirmed value`);
  } else facts.waves.push({ house: "Newspoll", end: "2021-05-16", field, value });
}
const csvCell = (value) => {
  const string = value == null ? "" : String(value);
  return /[",\n\r]/.test(string) ? `"${string.replaceAll('"', '""')}"` : string;
};
const csv = (row) => row.map(csvCell).join(",");
const ratings = fs.readFileSync("data/newspapers-leader-ratings.csv", "utf8").trimEnd().split("\n");
for (const row of [
  ["2021-05-16", "scott_morrison", "pm", "approval", 58, 38, "", "all voters", 1506, "Newspoll", "printed 13-16 May fieldwork", `58/38 satisfaction gives net +20; not a preferred-PM question. Albanese's gross levels are not both present in this article. ${pdfUrl}`, receipt.docref, pdfUrl],
  ["2021-05-16", "anthony_albanese", "opposition", "net approval", "", "", "", "all voters", 1506, "Newspoll", "printed 13-16 May fieldwork", "Only net approval −7 is printed; gross satisfaction and dissatisfaction are not both supplied", receipt.docref, pdfUrl],
]) {
  assert.equal(row.length, 14);
  const record = csv(row);
  if (!ratings.includes(record)) ratings.push(record);
}
const preferred = fs.readFileSync("data/newspapers-preferred-pm.csv", "utf8").trimEnd().split("\n");
const ppm = ["2021-05-16", "scott_morrison", "anthony_albanese", 55, 30, "", "Newspoll", "printed 13-16 May 2021 fieldwork", `Only the better-PM pair 55/30 is printed; no uncommitted remainder inferred. Source ${pdfUrl}`, receipt.docref, pdfUrl];
if (!preferred.some((line) => line.startsWith("2021-05-16,scott_morrison,anthony_albanese,55,30"))) preferred.push(csv(ppm));
const proof = {
  job: "np-2021-05-17-conversation", docref: receipt.docref, pdf: receipt.pdf, sourceSha256: receipt.htmlSha256,
  vote: { sample: 1506, fieldwork: ["2021-05-13", "2021-05-16"], alp: 36, lnp: 41, grn: 12, onp: 2, oth: 9, tpp_alp: 51, tpp_lnp: 49 },
  leader: { pmNet: 20, oppNet: -7, pmPpm: 55, oppPpm: 30 },
  mode: "Existing history-polls mode is online; this Conversation article does not independently state a mode and was not used to infer a new one",
  quotes, publicationOfLaterAnalysis: "2021-05-17", historicalPollPublicationDayPreserved: "2021-05-16",
};
if (APPLY) {
  for (const [file, body] of [
    ["data/polls.json", JSON.stringify(D, null, 2) + "\n"],
    ["data/poll-wave-facts.json", JSON.stringify(facts, null, 2) + "\n"],
    ["data/newspapers-leader-ratings.csv", ratings.join("\n") + "\n"],
    ["data/newspapers-preferred-pm.csv", preferred.join("\n") + "\n"],
  ]) writeAtomic(file, body);
}
fs.writeFileSync(".build/historical-poll-src/newsbank-2021-05-proof.json", JSON.stringify(proof, null, 2) + "\n");
console.log(JSON.stringify({ applied: APPLY, wave: cycle.find((p) => p.firm === "Newspoll-YouGov" && p.date === "2021-05-16"), leader, sourceProof: ".build/historical-poll-src/newsbank-2021-05-proof.json" }, null, 2));
