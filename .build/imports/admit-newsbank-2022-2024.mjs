#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { writeAtomic } from "../atomic-write.mjs";

const APPLY = process.argv.includes("--apply");
const D = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const facts = JSON.parse(fs.readFileSync("data/poll-wave-facts.json", "utf8"));
const history = JSON.parse(fs.readFileSync("data/history-polls-2004-2025.json", "utf8"));
const signatures = {
  "2022-07-30": {
    key: "np-2022-07-31-official",
    file: "data/historical-polls/newsbank/australian-web-edition/Newspoll_AustralianWeb_2022-07-31_page-none",
    title: "Newspoll: Record electoral satisfaction rating for Anthony Albanese",
    source: "Australian, The: Web Edition Articles (Australia)",
    docref: "news/18B9CC96361F02D0",
    published: "2022-07-31", start: "2022-07-27", sample: 1508, mode: null,
    primary: { alp: 37, lnp: 33, grn: 12, onp: 6, oth: 12 }, tpp: [56, 44],
    approval: { pmNet: 35, oppNet: -4, pmPpm: 59, oppPpm: 25 },
    gross: { an: [61, 26], dt: [37, 41] },
  },
  "2023-04-22": {
    key: "np-2023-04-23-official",
    file: "data/historical-polls/newsbank/australian-web-edition/Newspoll_AustralianWeb_2023-04-23_page-none",
    title: "Voters turning away from leaders",
    source: "Australian, The: Web Edition Articles (Australia)",
    docref: "news/1911790DE970BFD8",
    published: "2023-04-23", start: "2023-04-19", sample: 1514, mode: null,
    primary: { alp: 38, lnp: 33, grn: 11, onp: 7, oth: 11 }, tpp: [56, 44],
    approval: { pmNet: 16, oppNet: -19, pmPpm: 54, oppPpm: 28 },
    gross: { an: [53, 37], dt: [33, 52] },
    evidence: ["An exclusive Newspoll conducted for The Australian", "Mr Albanese's approval rating dropped three points to 53 per cent.", "Those dissatisfied with his performance as leader rose two points to 37 per cent", "Those dissatisfied with his performance rose four points to 52 per cent, giving the Opposition Leader a net negative approval rating of minus 19.", "The latest Newspoll of 1514 voters was held between Wednesday and Saturday and surveyed voters across all states and territories.", "The primary vote for Labor remains unchanged at 38 per cent with the Liberal-Nationals' combined primary vote still stuck at 33 per cent.", "The Greens have lifted a point to 11 per cent.", "Pauline Hanson's One Nation fell a point to 7 per cent", "Support for other minor parties and independents remains unchanged from the previous Newspoll published on April 2 at 11 per cent.", "with Labor now leading the Coalition 56 per cent to 44 per cent.", "The level of support for Mr Albanese in the job fell four points to 54 per cent, while those backing Mr Dutton rose two points to 28 per cent."],
  },
  "2024-06-28": {
    key: "np-2024-06-30-official",
    file: "data/historical-polls/newsbank/australian-web-edition/Newspoll_AustralianWeb_2024-06-30_page-none",
    title: "Newspoll: Support fading for both leaders",
    source: "Australian, The: Web Edition Articles (Australia)",
    docref: "news/19A0828926C02E68",
    published: "2024-06-30", start: "2024-06-24", sample: 1260, mode: "online",
    primary: { alp: 32, lnp: 36, grn: 13, onp: 7, oth: 12 }, tpp: [51, 49],
    approval: { pmNet: -11, oppNet: -16, pmPpm: 46, oppPpm: 38 },
    gross: { an: [42, 53], dt: [38, 54] },
    evidence: ["An exclusive Newspoll conducted for The Australian", "the primary vote for the Coalition falling sharply by three points to 36 per cent", "with Labor dropping a point to 32 per cent.", "The Greens vote lifted two points to 13 per cent", "Pauline Hanson's One Nation Party remained stable at 7 per cent", "other minor parties and independents, including the teal independents, rose two points to 12 per cent.", "On a two-party-preferred basis, Labor improved its position to lead the Liberal/Nationals Coalition 51-49", "Mr Albanese's approval fell a point to 42 per cent while dissatisfaction with his performance rose three points to 53 per cent.", "Mr Dutton's approval rating fell a point to 38 per cent but those dissatisfied rose five points to 54 per cent.", "The contest over who voters believed would make the better prime minister was unchanged at 46 per cent to 38 per cent in Mr Albanese's favour.", "This survey was conducted between June 24 and June 28 with 1260 voters throughout Australia interviewed online."],
  },
};
signatures["2022-07-30"].evidence = [
  "An exclusive Newspoll conducted for The Australian",
  "shows the Prime Minister's satisfaction ratings at 61 per cent.",
  "Support for the Coalition has dropped almost three points to 33 per cent following its election result of 35.7 per cent.",
  "Mr Albanese's net approval rating was plus 35 per cent – based on a satisfaction rating of 61 per cent and a dissatisfaction rating of 26 per cent.",
  "Pauline Hanson's One Nation has also improved on its election result of 5 per cent, lifting a point to 6 per cent.",
  "Other minor parties, dominated by the teal independents, have remained steady at 10 per cent.",
  "Satisfaction with the Opposition Leader's performance was mixed, with him recording a satisfaction rating of 37 per cent and a dissatisfaction rating of 41 per cent.",
  "Support for the Greens remains strong on 12 per cent – compared with its election result of 12.2 per cent.",
  "The results show a sharp lift in two-party-preferred support for Labor of 56-44 compared to the election result of 52.1 per cent for Labor and 47.9 per cent for the Coalition.",
  "The Newspoll was conducted between July 27 and July 30 and surveyed 1508 voters throughout Australia.",
];
signatures["2023-04-22"].primary = { alp: 38, lnp: 33, grn: 11, onp: 7, oth: 11 };
signatures["2023-04-22"].approval = { pmNet: 16, oppNet: -19, pmPpm: 54, oppPpm: 28 };
signatures["2024-06-28"].approval = { pmNet: -11, oppNet: -16, pmPpm: 46, oppPpm: 38 };

function realSource(info) {
  const receipt = JSON.parse(fs.readFileSync(`${info.file}.receipt.json`, "utf8"));
  assert.equal(receipt.docref, info.docref);
  assert.equal(receipt.title, info.title);
  assert.equal(receipt.source, info.source);
  const html = fs.readFileSync(receipt.html, "utf8");
  assert.equal(createHash("sha256").update(html).digest("hex"), receipt.htmlSha256);
  const text = receipt.bodyHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  for (const quote of info.evidence) assert(text.includes(quote), `${info.key}: missing article quotation ${quote}`);
  if (info.mode) assert(text.includes("interviewed online"), `${info.key}: mode must be printed, not inferred`);
  const hist = history.polls.filter((p) => p.house === "Newspoll" && p.end === info.date);
  assert.equal(hist.length, 1, `${info.key}: one matching history wave`);
  assert.equal(hist[0].start, info.start, `${info.key}: fieldwork start`);
  assert.equal(hist[0].published, info.published, `${info.key}: publication`);
  assert.equal(hist[0].n, info.sample, `${info.key}: sample matches other metadata`);
}
function one(rows, predicate, name) {
  const matches = rows.filter(predicate);
  assert.equal(matches.length, 1, `${name}: exact identity required`);
  return matches[0];
}
function appendFact(house, end, field, value) {
  const old = facts.waves.filter((p) => p.house === house && p.end === end && p.field === field);
  if (old.length) {
    assert.equal(old.length, 1, `${house}|${end}: duplicate ${field}`);
    assert.deepEqual(old[0].value, value, `${house}|${end}: preserve ${field}`);
  } else facts.waves.push({ house, end, field, value });
}
const newWaves = [], approvalLinks = [], sources = {};
for (const [date, info] of Object.entries(signatures)) {
  info.date = date;
  info.url = `https://auspoltracker.com/${info.file}.pdf`;
  realSource(info);
  const rowKey = "Newspoll-YouGov";
  const old = D.cyclePolls["2025"].filter((p) => p.firm === rowKey && p.date === date);
  assert(old.length <= 1, `${date}: duplicate Newspoll-YouGov wave`);
  const note = `${info.title}, ${info.source}, ${info.published}, NewsBank ${info.docref}. Fieldwork ${info.start}–${date}; n=${info.sample}; exclusive to The Australian. ALP ${info.primary.alp}, Coalition ${info.primary.lnp}, Greens ${info.primary.grn}, One Nation ${info.primary.onp}, Others ${info.primary.oth}; Labor ${info.tpp[0]}–${info.tpp[1]}. ${info.mode ? "Interviewed online" : "Interview mode is not printed in this article"}. Stored PDF ${info.url}`;
  const expected = { date, dateStart: info.start, published: info.published, firm: rowKey,
    sample: info.sample, ...info.primary, tpp_alp: info.tpp[0], tpp_lnp: info.tpp[1],
    client: "The Australian", url: info.url, sourceNote: note };
  if (old.length) {
    for (const [key, value] of Object.entries(expected)) {
      if (old[0][key] != null) assert.deepEqual(old[0][key], value, `${date}: preserve existing ${key}`);
    }
  } else D.cyclePolls["2025"].push(expected),
    D.cyclePolls["2025"].sort((a, b) => a.date.localeCompare(b.date) || (a.firm === "Election") - (b.firm === "Election"));
  newWaves.push(expected);
  const approvals = D.cycleApproval["2022"].filter((p) => p.firm === "Newspoll" && p.date === date);
  assert.equal(approvals.length, 1, `${date}: exact leadership wave required`);
  for (const key of ["pmNet", "oppNet", "pmPpm", "oppPpm"]) {
    assert.equal(approvals[0][key], info.approval[key], `${date}: inconsistent ${key}`);
  }
  approvals[0].sourceNote = note;
  approvals[0].url = info.url;
  approvalLinks.push(approvals[0]);
  for (const [field, value] of [["start", info.start], ["sample", info.sample], ["published", info.published], ["client", "The Australian"], ...(info.mode ? [["mode", info.mode]] : [])]) appendFact("Newspoll", date, field, value);
  sources[date] = { docref: info.docref, title: info.title, publisher: info.source, published: info.published, sample: info.sample, mode: info.mode, sourceNote: note, url: info.url };
}
const csvCell = (value) => {
  const s = value == null ? "" : String(value);
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
const ratingLines = fs.readFileSync("data/newspapers-leader-ratings.csv", "utf8").trimEnd().split("\n");
const ppmLines = fs.readFileSync("data/newspapers-preferred-pm.csv", "utf8").trimEnd().split("\n");
assert.equal(ratingLines[0], "date,leader,role,measure,approve,disapprove,undecided,base,sample_n,pollster,date_basis,note,article_id,url");
for (const [date, info] of Object.entries(signatures)) {
  for (const [leader, role, field] of [["anthony_albanese", "pm", "an"], ["peter_dutton", "opposition", "dt"]]) {
    const [approve, disapprove] = info.gross[field];
    const row = [date, leader, role, "approval", approve, disapprove, "", "all voters", info.sample, "Newspoll", `printed fieldwork ${info.start}–${date}`, `Published satisfaction and dissatisfaction: ${approve}/${disapprove}, net ${approve - disapprove}; no uncommitted residual inferred. Provenance: ${info.title}, ${info.source}, ${info.published}; PDF ${info.url}`, info.docref, info.url];
    assert.equal(row.length, 14);
    const serialised = row.map(csvCell).join(",");
    if (!ratingLines.includes(serialised) && !ratingLines.some((line) => line.startsWith(`${row[0]},${row[1]},${row[2]},approval,${row[4]},${row[5]},`) && line.includes(info.docref))) ratingLines.push(serialised);
  }
  const row = [date, "anthony_albanese", "peter_dutton", info.approval.pmPpm, info.approval.oppPpm, "", "Newspoll", `printed fieldwork ${info.start}–${date}`, `Preferred-PM pair only; uncommitted share unknown. ${info.title}, ${info.source}, ${info.published}, self-hosted PDF ${info.url}`, info.docref, info.url];
  assert.equal(row.length, 11);
  const serialised = row.map(csvCell).join(",");
  if (!ppmLines.includes(serialised) && !ppmLines.some((line) => line.startsWith(`${row[0]},${row[1]},${row[2]},`) && line.includes(info.docref))) ppmLines.push(serialised);
}
const questionEvidence = {
  schema: 1,
  kind: "bounded-historical-question-evidence",
  scope: "Only questions retained from directly captured full-text sources. Incomplete cohort shares are null, never residuals. This is not a model, aggregator or current-term one-offs store.",
  questions: [{
    id: "nuclear-seven-site-nuclear-plants-2024-06-28",
    house: "Newspoll",
    question: "Dutton's plan to build nuclear reactors on seven current or former coal-fired power stations before 2050: approved or disapproved?",
    fieldwork: { start: "2024-06-24", end: "2024-06-28", published: "2024-06-30" },
    sample: 1260, mode: "online", client: "The Australian",
    sourceReceipt: "data/historical-polls/newsbank/australian-web-edition/Newspoll_AustralianWeb_2024-06-30_page-none.receipt.json",
    url: sources["2024-06-28"].url,
    allVoters: { approve: 42, disapprove: 45, uncommitted: 13 },
    byGroup: {
      Men: { approve: 54 }, Women: { approve: 32, disapprove: 51 },
      Coalition_voters: { approve: 69 }, Labor_voters: { approve: 23 }, Greens_voters: { approve: 19 },
    },
    unprinted: "Subgroup dissatisfied and uncommitted rates are unknown unless specifically quoted. Age is only a qualitative comparison, not a numeric cohort table.",
    qualifications: "Older voters were more supportive than younger voters; no numerical age-band figures are printed in this article.",
    quotes: [
      "A total of 42 per cent of voters said they approved when asked their opinion of Mr Dutton's plans to build nuclear reactors in Australia on seven sites of current and former coal-fired power stations before 2050, if elected.",
      "This compared to 45 per cent who said they disapproved of the plan, with 13 per cent of voters having yet to form an opinion.",
      "Women were the strongest opponents at just 32 per cent approving of the policy.",
      "The level of support was highest among Coalition voters at 69 per cent compared to 23 per cent of Labor voters and 19 per cent of Greens voters.",
    ],
    directQuotesOverride: [
      "There was a significant divide among men and women, with a majority of male voters backing the plan (54 per cent) but 51 per cent of female voters disapproving."
    ],
  }],
};
const q = questionEvidence.questions[0];
const qSource = JSON.parse(fs.readFileSync(q.sourceReceipt, "utf8"));
for (const quote of q.directQuotesOverride.concat(q.quotes)) assert(qSource.bodyHtml.replace(/<[^>]+>/g, " ").includes(quote), `missing direct policy/group quotation ${quote}`);
const questionsBefore = fs.existsSync("data/newsbank-question-evidence.json") ? JSON.parse(fs.readFileSync("data/newsbank-question-evidence.json", "utf8")) : questionEvidence;
assert.equal(questionsBefore.schema, questionEvidence.schema);
if (!questionsBefore.questions.some((r) => r.id === q.id)) questionsBefore.questions.push(q);
else assert.deepEqual(questionsBefore.questions.find((r) => r.id === q.id), q, "retained question evidence is idempotent");
const proof = {
  schema: 1, docrefs: sources, newWaves, approvalLinks,
  questionEvidence: questionsBefore,
  uncleared: ["Interview mode where article does not state it", "Unprinted demographics/residuals and gross Albanese net component dissatisfaction where unprinted"],
};
if (APPLY) {
  for (const [file, contents] of [
    ["data/polls.json", JSON.stringify(D, null, 2) + "\n"],
    ["data/poll-wave-facts.json", JSON.stringify(facts, null, 2) + "\n"],
    ["data/newsbank-question-evidence.json", JSON.stringify(questionsBefore, null, 2) + "\n"],
    ["data/newspapers-leader-ratings.csv", ratingLines.join("\n") + "\n"],
    ["data/newspapers-preferred-pm.csv", ppmLines.join("\n") + "\n"],
  ]) writeAtomic(file, contents);
}
fs.writeFileSync(".build/historical-poll-src/newsbank-2022-2024-proof.json", JSON.stringify(proof, null, 2) + "\n");
console.log(JSON.stringify({ applied: APPLY, newWaves: newWaves.length, approvalLinks: approvalLinks.map((r) => ({ firm: r.firm, date: r.date, pmNet: r.pmNet, oppNet: r.oppNet, pmPpm: r.pmPpm, oppPpm: r.oppPpm, url: r.url })), policyQuestions: questionsBefore.questions.length }, null, 2));
