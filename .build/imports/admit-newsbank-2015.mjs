#!/usr/bin/env node
import { articleLink, articlePath } from "../poll-articles.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";

const APPLY = process.argv.includes("--apply");
const ROOT = process.cwd();
const textFor = {};
const ACCOUNTS = {
  galaxy: "sunday-territorian/Galaxy_SundayTerritorian_2015-02-01_page-5",
  reachtel: "guardian-web-edition/ReachTEL_Guardian_2015-04-01_page-none",
  morgan: "illawarra-mercury/Morgan_IllawarraMercury_2015-04-29_page-10",
};
for (const [key, path] of Object.entries(ACCOUNTS)) {
  const receipt = JSON.parse(fs.readFileSync(articlePath(`${path}.receipt.json`), "utf8"));
  assert(receipt.docref && receipt.bodyHtml && receipt.pdf.endsWith(".pdf"));
  textFor[key] = receipt.bodyHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  ACCOUNTS[key] = { receipt, url: articleLink(receipt.pdf) };
}
const clauses = (key, parts) => { for (const part of parts) assert(textFor[key].includes(part), `${key}: article quotation is not verbatim`); };
clauses("galaxy", [
  "Support for Mr Abbott has plunged to 27 per cent when voters are asked to nominate their preferred prime minister.",
  "Support for Opposition Leader Bill Shorten has increased to 44 per cent.",
  "delivering a primary vote of just 36 per cent",
]);
clauses("reachtel", [
  "24.6% of respondents rated Abbott's performance as very good or good",
  "with 58.5% saying he was either doing a poor or very poor job of leading the country",
  "Bill Shorten's rating as the opposition leader was down less than a point to 24.2%",
  "Julie Bishop, who sits at 28.7%",
  "Malcolm Turnbull, who leads the preferences with 42.6%",
  "24.2% since January",
]);
clauses("morgan", [
  "on a two-party preferred basis, Labor now leads 53 per cent to 47 per cent",
  "it now has 38.5 per cent of first preference votes to Labor's 38 per cent",
]);
function one(rows, predicate, label) {
  const found = rows.filter(predicate);
  assert.equal(found.length, 1, `${label}: exactly one identity-matched row required`);
  return found[0];
}
function sourceNote(key, description) {
  const { receipt, url } = ACCOUNTS[key];
  return `${description}; ${receipt.title}, ${receipt.source}, ${receipt.published}, NewsBank ${receipt.docref}; self-hosted text PDF ${url}`;
}
function upsertLeadership(D, wave) {
  const tables = D.cycleApproval[wave.cycle];
  if (!Array.isArray(tables)) throw new Error(`${wave.firm}: no approval table for ${wave.cycle}`);
  const identified = tables.filter((row) => row.firm === wave.firm && row.date === wave.date);
  assert(identified.length <= 1, `${wave.firm} ${wave.date}: duplicate leadership observations`);
  const row = identified[0] || { firm: wave.firm, date: wave.date };
  for (const key of ["pmNet", "oppNet", "pmPpm", "oppPpm"]) {
    if (row[key] != null) assert.equal(row[key], wave[key], `${wave.firm} ${wave.date}: existing ${key} conflicts`);
    row[key] = wave[key];
  }
  assert(wave.pmPpm == null || wave.oppPpm != null, `${wave.firm} ${wave.date}: one-sided preferred-PM must not be filed`);
  row.sourceNote = wave.note;
  row.url = wave.url;
  if (!identified.length) {
    tables.push(row);
    tables.sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));
  }
}
const D = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const H = JSON.parse(fs.readFileSync("data/history-polls-2004-2025.json", "utf8"));
const galaxy = one(D.cyclePolls["2016"].filter((p) => p.firm === "Galaxy" && p.date === "2015-01-30"), (p) => p, "Galaxy 2015-01-30");
assert.equal(galaxy.tpp_alp, 57);
assert.equal(galaxy.tpp_lnp, 43);
upsertLeadership(D, {
  cycle: "2013", firm: "Galaxy", date: "2015-01-30", pmNet: null, oppNet: null, pmPpm: 27, oppPpm: 44,
  note: "Preferred PM only: Abbott 27, Shorten 44. No net approval or uncommitted share is reported. The wave key is the existing national VI row, not an inferred fieldwork day.",
  url: ACCOUNTS.galaxy.url,
});
const publishedProvenance = sourceNote("galaxy", "Preferred-PM report; sample, fieldwork window and method not printed in its text layer");
const reachMatch = one(D.cyclePolls["2016"].filter((p) => p.firm === "ReachTEL" && p.date === "2015-03-29"), (p) => p, "ReachTEL matched wave");
assert.equal(reachMatch.tpp_alp, 54);
assert.equal(reachMatch.tpp_lnp, 46);
assert.equal(reachMatch.alp, 40.5);
upsertLeadership(D, {
  cycle: "2013", firm: "ReachTEL", date: "2015-03-29", pmNet: -33.9, oppNet: null, pmPpm: null, oppPpm: null,
  note: "Abbott 24.6% very good/good − 58.5% poor/very poor = −33.9 net. Shorten 24.2% good does not have a printed dissatisfied level, so no opponent net is inferred. Coalition-leadership preferences are a separate question: Abbott 24.2, Bishop 28.7, Turnbull 42.6. The article gives a rounded 2,400 respondents, not the precise n used by the existing wave. The Sunday fieldwork statement itself supplies no calendar-day label.",
  url: ACCOUNTS.reachtel.url,
});
const requiredReach = one(H.polls.filter((p) => p.house === "ReachTEL" && p.end === "2015-03-29"), (p) => p, "ReachTEL 2015-03-29");
assert.equal(requiredReach.n, 2417);
assert.equal(requiredReach.method, "phone-robo");
for (const [house, publication] of [["Galaxy", "2015-02-01"], ["Roy Morgan", "2015-04-29"], ["Essential", "2015-05-19"]]) {
  const end = house === "Galaxy" ? "2015-01-30" : house === "Roy Morgan" ? "2015-04-19" : "2015-05-18";
  const wave = one(H.polls.filter((p) => p.house === house && p.end === end), (p) => p, `${house} ${end}`);
  if (wave.published != null) assert.equal(wave.published, publication, `${house} ${end}: do not overwrite an existing publication day`);
  wave.published = publication;
}
function readCsv(file) {
  return fs.readFileSync(file, "utf8").trimEnd().split("\n");
}
function cell(value) {
  const text = value == null ? "" : String(value);
  const escaped = text.replaceAll('"', '""');
  return /[",\n\r]/.test(text) ? `"${escaped}"` : text;
}
function csvCells(line) {
  const out = [];
  let field = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) { out.push(field); field = ""; }
    else field += char;
  }
  out.push(field);
  return out;
}
const leaderUrl = ACCOUNTS.reachtel.url;
const base = "NewsBank-retained Guardian article reports rounded 2,400 people; the existing wave's exact n=2,417, sampling and phone-IVR mode are preserved. Wave identity is matched on national primaries, not an inferred day. ";
const preferenceNote = `${base} Coalition-leadership preference, a separate question from preferred prime minister: Abbott 24.2, Bishop 28.7, Turnbull 42.6. ${sourceNote("reachtel", "Guardian/Seven News")}`;
const leaderRows = readCsv("data/newspapers-leader-ratings.csv");
assert.equal(leaderRows[0], "date,leader,role,measure,approve,disapprove,undecided,base,sample_n,pollster,date_basis,note,article_id,url");
for (const [leader, role, measure, approve, disapprove, note] of [
  ["tony_abbott", "pm", "performance-rating-good-poor", 24.6, 58.5, "Abbott good/very good 24.6, poor/very poor 58.5, hence −33.9; separate Coalition-leadership choice is not a preferred-PM pairing. Shorten's dissatisfied share is not printed. "],
  ["bill_shorten", "opposition", "performance-rating-good-poor", 24.2, "", "Shorten good-plus-very-good 24.2; no dissatisfied percentage or net is implied. "],
  ["tony_abbott", "party", "party-leader-choice", 24.2, "", "Coalition-leadership choice among three, not a better-PM pair. "],
  ["julie_bishop", "party", "party-leader-choice", 28.7, "", "Coalition-leadership choice among three, not a better-PM pair. "],
  ["malcolm_turnbull", "party", "party-leader-choice", 42.6, "", "Coalition-leadership choice among three, not a better-PM pair. "],
]) {
  const csvRow = ["2015-03-29", leader, role, measure, approve, disapprove, "", "all voters", "", "ReachTEL", "existing-wave identity match", `${note}${preferenceNote}`, ACCOUNTS.reachtel.receipt.docref, leaderUrl];
  assert.equal(csvRow.length, 14);
  if (!leaderRows.some((line) => line.startsWith(`${csvRow[0]},${csvRow[1]},${csvRow[2]},${csvRow[3]},`) && line.endsWith(ACCOUNTS.reachtel.receipt.docref + "," + leaderUrl))) leaderRows.push(csvRow.map(cell).join(","));
}
const preferenceRows = readCsv("data/newspapers-preferred-pm.csv");
const galaxyPmRow = ["2015-01-30", "tony_abbott", "bill_shorten", 27, 44, "", "Galaxy", "existing-national-wave-key", publishedProvenance, ACCOUNTS.galaxy.receipt.docref, ACCOUNTS.galaxy.url];
if (!preferenceRows.some((line) => line.startsWith(galaxyPmRow.slice(0, 2).join(",")))) preferenceRows.push(galaxyPmRow.map(cell).join(","));
assert.equal(galaxyPmRow.length, 11);
const changes = [];
for (const file of ["data/newspapers-leader-ratings.csv", "data/newspapers-preferred-pm.csv"]) changes.push(file);
const payloads = new Map([
  ["data/polls.json", JSON.stringify(D, null, 2) + "\n"],
  ["data/history-polls-2004-2025.json", JSON.stringify(H, null, 2) + "\n"],
  ["data/newspapers-leader-ratings.csv", leaderRows.join("\n") + "\n"],
  ["data/newspapers-preferred-pm.csv", preferenceRows.join("\n") + "\n"],
]);
if (APPLY) for (const [file, body] of payloads) writeAtomic(file, body);
console.log(JSON.stringify({ applied: APPLY, changes, approved: "Galaxy preferred PM Abbott 27/Shorten 44; ReachTEL pm net -33.9 and Coalition choice 24.2/28.7/42.6", publications: ["Galaxy 2015-02-01", "Roy Morgan 2015-04-29", "Essential 2015-05-19"] }, null, 2));

export function verify2015Admissions() {
  const D = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
  const galaxy = one(D.cycleApproval["2013"].filter((p) => p.firm === "Galaxy" && p.date === "2015-01-30"), (p) => p, "Galaxy preferred PM");
  assert.equal(galaxy.pmPpm, 27);
  assert.equal(galaxy.oppPpm, 44);
  assert.equal(galaxy.pmNet, null);
  assert.equal(galaxy.url, ACCOUNTS.galaxy.url);
  const reach = one(D.cycleApproval["2013"].filter((p) => p.firm === "ReachTEL" && p.date === "2015-03-29"), (p) => p, "ReachTEL approval");
  assert.equal(reach.pmNet, -33.9);
  assert.equal(reach.oppNet, null);
  assert.equal(reach.pmPpm, null);
  assert.equal(reach.oppPpm, null);
  for (const [house, end, published] of [["Galaxy", "2015-01-30", "2015-02-01"], ["Roy Morgan", "2015-04-19", "2015-04-29"], ["Essential", "2015-05-18", "2015-05-19"]]) {
    const wave = one(H.polls.filter((p) => p.house === house && p.end === end), (p) => p, house);
    assert.equal(wave.published, published);
  }
  for (const csv of payloads.get("data/newspapers-leader-ratings.csv").split("\n").filter((line) => line.startsWith("2015-03-29,") && line.includes(",ReachTEL,existing-wave identity match,"))) {
    assert.equal(csvCells(csv).length, 14, `new ReachTEL evidence row must preserve RFC-4180 shape`);
  }
  const ppm = readCsv("data/newspapers-preferred-pm.csv").find((line) => line.startsWith("2015-01-30,tony_abbott,bill_shorten,"));
  assert(ppm, "Galaxy's preferred-PM row is retained");
  const cells = csvCells(ppm);
  assert.equal(cells[3], "27");
  assert.equal(cells[4], "44");
  assert.equal(cells[5], "", "uncommitted is unknown, not zero");
  assert.equal(cells[6], "Galaxy");
  assert.equal(cells[9], ACCOUNTS.galaxy.receipt.docref);
  assert.equal(cells[10], ACCOUNTS.galaxy.url);
  return { matchedQuotes: true, retainedSubjects: 3, cycleApprovalIdempotency: true, preferredPmPair: "Galaxy 2015-01-30 27/44", reachTel: "Net -33.9, Coalition choice 24.2/28.7/42.6", publishes: 3 };
}
