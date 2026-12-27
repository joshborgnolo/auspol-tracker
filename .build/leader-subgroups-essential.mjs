/* Store-only Essential federal-leader rating subgroups.
 * Reads the committed report CSV, never the network. The four source
 * orientations are parsed explicitly so a row/key transposition cannot be
 * mistaken for a different response or cohort.
 */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { parseLine } from "./resolve-rpm-csv.mjs";

export const SOURCE_PATH = "data/essential-report.csv";
export const REPORT_INDEX_PATH = ".build/essential-src/report-index.json";
export const CSV_HEADER = "dataset,question_id,question,visual,answer,dimension,key,date,value_pct,parties";

const FAVOURABILITY_RESPONSES = Object.freeze([
  ["Positive (Rated 7-10)", "pos"],
  ["Neutral (Rated 4-6)", "neu"],
  ["Negative (Rated 0-3)", "neg"],
  ["Unsure", "unsure"],
  ["Never heard of", "neverHeard"],
]);
const APPROVAL_RESPONSES = Object.freeze([
  ["Strongly approve", "stronglyApprove"],
  ["Approve", "approve"],
  ["Don’t know", "dontKnow"],
  ["Disapprove", "disapprove"],
  ["Strongly disapprove", "stronglyDisapprove"],
]);
const APPROVAL_TOTAL_RESPONSES = Object.freeze([
  ["TOTAL: Approve", "totalApprove"],
  ["TOTAL: Disapprove", "totalDisapprove"],
  ["Don’t know", "dontKnow"],
]);
const MORRISON_RESPONSES = Object.freeze([
  ["Total approve", "totalApprove"],
  ["Total disapprove", "totalDisapprove"],
  ["Don't know", "dontKnow"],
]);
const VISUAL_DIM = Object.freeze({
  Age: "age",
  Gender: "gender",
  "May 2022 vote": "may_2022_vote",
  "Voting intention": "voting_intention",
});
const STANDARD_GROUPS = Object.freeze({
  Age: ["18-34", "35-54", "55+"],
  Gender: ["Male", "Female"],
  "May 2022 vote": ["Labor", "TOTAL: Coalition", "Greens", "TOTAL: Minor parties/Independents"],
  "Voting intention": ["Labor", "TOTAL: Coalition", "Greens", "TOTAL: Minor parties/Independents"],
});

const domestic = (leader, name, roleAtWave = "Federal politician") => ({ leader, name, roleAtWave });
const PEOPLE = {
  "Prime Minister Anthony Albanese": domestic("albanese", "Anthony Albanese", "Prime Minister"),
  "Leader of the Opposition Peter Dutton": domestic("dutton", "Peter Dutton", "Opposition Leader"),
  "Nationals Leader David Littleproud": domestic("littleproud", "David Littleproud"),
  "The Greens Leader Adam Bandt": domestic("bandt", "Adam Bandt"),
  "Jacqui Lambie": domestic("lambie", "Jacqui Lambie"),
  "Pauline Hanson": domestic("hanson", "Pauline Hanson"),
  "Treasurer of Australia Jim Chalmers": domestic("chalmers", "Jim Chalmers"),
  "U.S. President Joe Biden": { foreign: true },
  "President of Russia Vladimir Putin": { foreign: true },
};
const A = "Prime Minister Anthony Albanese";
const D = "Leader of the Opposition Peter Dutton";
const BANDT = "The Greens Leader Adam Bandt";
const CHALMERS = "Treasurer of Australia Jim Chalmers";

const FAVOURABILITY_WAVES = Object.freeze([
  { date: "2022-08-22", base: "Leaders favourability ratings", visuals: ["Age", "Gender", "May 2022 vote"], roster: [A, D, "Nationals Leader David Littleproud", BANDT, "Jacqui Lambie", "Pauline Hanson"] },
  { date: "2022-09-19", base: "Leaders favourability ratings", visuals: ["Age", "Gender", "May 2022 vote"], roster: [A, "U.S. President Joe Biden", D, "President of Russia Vladimir Putin"] },
  { date: "2022-10-31", base: "Leaders favourability ratings", visuals: ["Age", "Gender", "May 2022 vote"], roster: [A, D, CHALMERS] },
  { date: "2022-11-28", base: "Leaders favourability ratings", visuals: ["Age", "Gender", "Voting intention"], roster: [A, D] },
  { date: "2023-02-06", base: "Leaders favourability ratings", visuals: ["Age", "Gender", "Voting intention"], roster: [A, D] },
  { date: "2023-03-06", base: "Leaders' favourability ratings", visuals: ["Age", "Gender", "Voting intention"], roster: [A, D] },
  { date: "2023-05-01", base: "Leaders' favourability ratings", visuals: ["Age", "Gender", "Voting intention"], roster: [A, D] },
  { date: "2023-06-26", base: "Leaders' favourability ratings", visuals: ["Age", "Gender", "Voting intention"], roster: [A, D, BANDT] },
  { date: "2023-08-21", base: "Leaders' favourability ratings", visuals: ["Age", "Gender", "Voting intention"], roster: [A, D, BANDT] },
  { date: "2023-11-13", base: "Leaders' favourability ratings", visuals: ["Age", "Gender", "Voting intention"], roster: [A, D], nationalDate: "2023-11-01" },
]);

const APPROVAL_WAVES = Object.freeze([
  { date: "2022-04-19", dataset: "approval_of_adam_bandt", person: domestic("bandt", "Adam Bandt"), qid: "Q34", orientation: "totals-by-cohort" },
  { date: "2022-04-19", dataset: "approval_of_barnaby_joyce", person: domestic("joyce", "Barnaby Joyce"), qid: "Q35", orientation: "totals-by-cohort" },
  { date: "2023-05-01", dataset: "approval_of_jim_chalmers", person: domestic("chalmers", "Jim Chalmers"), qid: "Q49", orientation: "gross-by-cohort" },
  { date: "2026-04-28", dataset: "approval_of_pauline_hanson", person: domestic("hanson", "Pauline Hanson"), orientation: "transposed-gross-by-cohort" },
]);

const MORRISON_DATES = Object.freeze([
  "2021-04-01", "2021-05-01", "2021-06-01", "2021-07-01", "2021-08-01", "2021-09-01", "2021-10-01",
  "2021-11-01", "2021-12-01", "2022-01-01", "2022-02-01", "2022-03-01", "2022-04-01", "2022-05-01",
]);

const HANSON_QUESTIONS = Object.freeze({
  Overall: "xx. Approval of Pauline Hanson as One Nation Leader",
  Age: "Exx. Approval of Pauline Hanson - by age",
  Gender: "E1158 - Approval of of Pauline Hanson as One Nation Le - by gender",
  "Voting intention": "Exx. Approval of Pauline Hanson",
});
const HANSON_QIDS = Object.freeze({ Overall: "28728546", Age: "28728550", Gender: "28728554", "Voting intention": "28728549" });
const TREND_PEOPLE = Object.freeze({ Albanese: PEOPLE[A], Dutton: PEOPLE[D] });

function sameRoster(actual, expected, where) {
  const a = [...actual].sort(), e = [...expected].sort();
  if (a.length !== e.length || a.some((value, index) => value !== e[index])) {
    throw new Error(`${where}: roster differs; expected [${e}], got [${a}]`);
  }
}

function finiteShare(row, where) {
  if (row.value_pct == null || String(row.value_pct).trim() === "") throw new Error(`${where}: empty value`);
  const value = Number(row.value_pct);
  if (!Number.isFinite(value) || value < 0 || value > 100) throw new Error(`${where}: invalid share ${row.value_pct}`);
  return value;
}

function cells(rows, keyFor, expectedKeys, where) {
  const out = new Map();
  for (const row of rows) {
    const key = keyFor(row);
    if (out.has(key)) throw new Error(`${where}: duplicate cell ${key}`);
    out.set(key, finiteShare(row, `${where} ${key}`));
  }
  sameRoster([...out.keys()], expectedKeys, where);
  return out;
}

function orderedCell(values, responses, where, sum = true) {
  sameRoster(Object.keys(values), responses.map(([, key]) => key), where);
  const out = Object.fromEntries(responses.map(([, key]) => [key, values[key]]));
  if (out && Object.values(out).some((value) => !Number.isFinite(value) || value < 0 || value > 100)) {
    throw new Error(`${where}: non-numeric or out-of-range response`);
  }
  if (sum) {
    const total = Object.values(out).reduce((a, b) => a + b, 0);
    if (Math.abs(total - 100) > 1.000001) throw new Error(`${where}: responses sum to ${total}, not rounding distance from 100`);
  }
  return out;
}

function exactMetadata(rows, { qid, question }, where) {
  for (const row of rows) {
    if (qid != null && row.question_id !== qid) throw new Error(`${where}: question id ${row.question_id}, expected ${qid}`);
    if (question != null && row.question !== question) throw new Error(`${where}: question changed to ${JSON.stringify(row.question)}`);
  }
}

function emptyDims(visuals) {
  return Object.fromEntries(visuals.map((visual) => [VISUAL_DIM[visual], {}]));
}

function trendTotals(allRows, dataset, date, roster, where) {
  const wanted = Object.fromEntries(roster.flatMap((person) => {
    const visual = person === A ? "Albanese" : person === D ? "Dutton" : null;
    return visual ? [[visual, person]] : [];
  }));
  const rows = allRows.filter((row) => row.dataset === dataset && row.date === date && row.visual in TREND_PEOPLE);
  const totals = {};
  for (const [visual, person] of Object.entries(wanted)) {
    const personRows = rows.filter((row) => row.visual === visual);
    if (!personRows.length) continue;
    const identity = PEOPLE[person];
    exactMetadata(personRows, { qid: "Q39", question: `${identity.name} favourability ratings (Trend)` }, `${where} ${visual} trend`);
    for (const row of personRows) if (row.dimension !== "" || row.key !== "") throw new Error(`${where} ${visual} trend: cohort metadata is not empty`);
    const expected = FAVOURABILITY_RESPONSES.map(([answer]) => answer);
    const read = cells(personRows, (row) => row.answer, expected, `${where} ${visual} trend`);
    totals[person] = orderedCell(Object.fromEntries(FAVOURABILITY_RESPONSES.map(([answer, key]) => [key, read.get(answer)])), FAVOURABILITY_RESPONSES, `${where} ${visual} trend`);
  }
  return totals;
}

function favourabilityWave(spec, allRows, context) {
  const dataset = "leaders_favourability_ratings";
  const dateRows = allRows.filter((row) => row.dataset === dataset && row.date === spec.date);
  const allowedVisuals = new Set(["Overall", ...spec.visuals, ...Object.keys(TREND_PEOPLE)]);
  for (const row of dateRows) if (!allowedVisuals.has(row.visual)) throw new Error(`${spec.date}: excluded favourability visual ${row.visual}`);
  const domesticRoster = spec.roster.filter((person) => !PEOPLE[person]?.foreign);
  for (const person of spec.roster) if (!PEOPLE[person]) throw new Error(`${spec.date}: unmapped person ${person}`);

  const overallRows = dateRows.filter((row) => row.visual === "Overall");
  const leaders = new Map(domesticRoster.map((person) => [person, {
    ...PEOPLE[person],
    source: { kind: "csv", path: SOURCE_PATH, dataset },
    total: null,
    dims: emptyDims(spec.visuals),
  }]));
  const overallTotals = {};
  if (overallRows.length) {
    exactMetadata(overallRows, { qid: "Q39", question: spec.base }, `${spec.date} Overall`);
    const expected = spec.roster.flatMap((person) => FAVOURABILITY_RESPONSES.map(([answer]) => `${person}|${answer}`));
    const read = cells(overallRows, (row) => `${row.key}|${row.answer}`, expected, `${spec.date} Overall`);
    for (const row of overallRows) if (row.dimension !== "item") throw new Error(`${spec.date} Overall: dimension ${row.dimension}`);
    for (const person of spec.roster) {
      const values = Object.fromEntries(FAVOURABILITY_RESPONSES.map(([answer, key]) => [key, read.get(`${person}|${answer}`)]));
      overallTotals[person] = orderedCell(values, FAVOURABILITY_RESPONSES, `${spec.date} ${person} total`);
    }
  } else if (!spec.nationalDate) throw new Error(`${spec.date}: national Overall block missing`);

  const trend = trendTotals(allRows, dataset, spec.nationalDate ?? spec.date, spec.roster, spec.date);
  for (const [person, total] of Object.entries(overallTotals)) {
    if (trend[person] && JSON.stringify(trend[person]) !== JSON.stringify(total)) throw new Error(`${spec.date} ${person}: Overall and same-date Trend totals disagree`);
  }
  for (const person of domesticRoster) {
    const total = overallTotals[person] ?? trend[person];
    if (!total) throw new Error(`${spec.date} ${person}: no national total`);
    leaders.get(person).total = total;
  }

  for (const visual of spec.visuals) {
    const rows = dateRows.filter((row) => row.visual === visual);
    const suffix = visual === "Age" ? "age" : visual === "Gender" ? "gender" : visual === "Voting intention" ? "voting intention" : visual;
    const baseQuestion = `${spec.base} (By ${suffix})`;
    exactMetadata(rows, { qid: "Q39", question: baseQuestion }, `${spec.date} ${visual}`);
    const groups = STANDARD_GROUPS[visual];
    const expected = spec.roster.flatMap((person) => groups.map((group) => `${person}|${group}`));
    const read = cells(rows, (row) => `${row.key}|${row.answer}`, expected, `${spec.date} ${visual}`);
    for (const row of rows) if (row.dimension !== VISUAL_DIM[visual]) throw new Error(`${spec.date} ${visual}: dimension ${row.dimension}`);
    for (const person of domesticRoster) {
      const target = leaders.get(person).dims[VISUAL_DIM[visual]];
      for (const group of groups) target[group] = { pos: read.get(`${person}|${group}`) };
    }
  }
  return joinedWave(spec.date, "favourability", spec.base, [...leaders.values()], context);
}

function approvalWave(spec, allRows, context) {
  const rows = allRows.filter((row) => row.dataset === spec.dataset && row.date === spec.date);
  const overallQuestion = spec.dataset === "approval_of_pauline_hanson" ? HANSON_QUESTIONS.Overall : `Approval of ${spec.person.name}`;
  const expectedVisuals = ["Overall", "Age", "Gender", "Voting intention"];
  sameRoster([...new Set(rows.map((row) => row.visual))], expectedVisuals, `${spec.dataset} visuals`);
  const leader = {
    ...spec.person,
    source: { kind: "csv", path: SOURCE_PATH, dataset: spec.dataset },
    total: null,
    dims: emptyDims(["Age", "Gender", "Voting intention"]),
  };
  const overallRows = rows.filter((row) => row.visual === "Overall");
  const overallKey = spec.orientation === "transposed-gross-by-cohort" ? "Overall" : "Total Australia";
  const overallQid = spec.qid ?? HANSON_QIDS.Overall;
  exactMetadata(overallRows, { qid: overallQid, question: overallQuestion }, `${spec.dataset} Overall`);
  for (const row of overallRows) if (row.dimension !== "item" || row.key !== overallKey) throw new Error(`${spec.dataset} Overall: orientation changed`);
  const nationalRead = cells(overallRows, (row) => row.answer, APPROVAL_RESPONSES.map(([answer]) => answer), `${spec.dataset} Overall`);
  leader.total = orderedCell(Object.fromEntries(APPROVAL_RESPONSES.map(([answer, key]) => [key, nationalRead.get(answer)])), APPROVAL_RESPONSES, `${spec.dataset} total`);

  for (const visual of ["Age", "Gender", "Voting intention"]) {
    const visualRows = rows.filter((row) => row.visual === visual);
    const groups = spec.orientation === "transposed-gross-by-cohort" && visual === "Voting intention"
      ? ["Labor", "TOTAL: Coalition", "One Nation", "Greens", "Independent or other party"]
      : STANDARD_GROUPS[visual];
    const qid = spec.qid ?? HANSON_QIDS[visual];
    const question = spec.orientation === "transposed-gross-by-cohort" ? HANSON_QUESTIONS[visual]
      : `${overallQuestion} (By ${visual === "Age" ? "age" : visual === "Gender" ? "gender" : "voting intention"})`;
    exactMetadata(visualRows, { qid, question }, `${spec.dataset} ${visual}`);
    const responses = spec.orientation === "totals-by-cohort" ? APPROVAL_TOTAL_RESPONSES : APPROVAL_RESPONSES;
    const transposed = spec.orientation !== "gross-by-cohort";
    const expected = transposed
      ? responses.flatMap(([answer]) => groups.map((group) => `${answer}|${group}`))
      : groups.flatMap((group) => responses.map(([answer]) => `${group}|${answer}`));
    const read = cells(visualRows, (row) => transposed ? `${row.key}|${row.answer}` : `${row.key}|${row.answer}`, expected, `${spec.dataset} ${visual}`);
    for (const row of visualRows) {
      const expectedDimension = spec.orientation === "transposed-gross-by-cohort" ? "item" : VISUAL_DIM[visual];
      if (row.dimension !== expectedDimension) throw new Error(`${spec.dataset} ${visual}: dimension ${row.dimension}`);
    }
    const dimension = leader.dims[VISUAL_DIM[visual]];
    for (const group of groups) {
      const values = Object.fromEntries(responses.map(([answer, key]) => [key, read.get(transposed ? `${answer}|${group}` : `${group}|${answer}`)]));
      dimension[group] = orderedCell(values, responses, `${spec.dataset} ${visual}/${group}`);
    }
  }
  return joinedWave(spec.date, "approval", overallQuestion, [leader], context, spec.dataset);
}

function morrisonWave(date, allRows, context) {
  const dataset = "approval_of_scott_morrison";
  const dateRows = allRows.filter((row) => row.dataset === dataset && row.date === date);
  const overallRows = dateRows.filter((row) => row.visual === "Overall");
  const stateRows = dateRows.filter((row) => row.visual === "State");
  sameRoster(dateRows.map((row) => row.visual), ["Overall", "Overall", "Overall", ...Array(5).fill("State")], `${date} Morrison source visuals`);
  exactMetadata(overallRows, { qid: "Q3", question: "Approval of Scott Morrison" }, `${date} Morrison Overall`);
  exactMetadata(stateRows, { qid: "Q3", question: "Approval of Scott Morrison (By state)" }, `${date} Morrison State`);
  for (const row of overallRows) if (row.dimension !== "" || row.key !== "") throw new Error(`${date} Morrison Overall: unexpected cohort metadata`);
  for (const row of stateRows) if (row.dimension !== "state" || row.key !== "") throw new Error(`${date} Morrison State: orientation changed`);
  const totals = cells(overallRows, (row) => row.answer, MORRISON_RESPONSES.map(([answer]) => answer), `${date} Morrison Overall`);
  const groups = ["NSW", "VIC", "QLD", "SA", "WA"];
  const states = cells(stateRows, (row) => row.answer, groups, `${date} Morrison State`);
  const leader = {
    ...domestic("morrison", "Scott Morrison", "Prime Minister"),
    source: { kind: "csv", path: SOURCE_PATH, dataset },
    total: orderedCell(Object.fromEntries(MORRISON_RESPONSES.map(([answer, key]) => [key, totals.get(answer)])), MORRISON_RESPONSES, `${date} Morrison total`),
    dims: { state: Object.fromEntries(groups.map((group) => [group, { approve: states.get(group) }])) },
  };
  // Q3's date is the monthly chart label, not a fieldwork end or an inferred
  // publication date. Pre-index waves consequently have no exact article join.
  return joinedWave(date, "approval", "Approval of Scott Morrison", [leader], context, dataset);
}

function canonicalSample(date, article, polls) {
  const candidates = polls.filter((row) => row.pollster === "Essential" && row.releaseUrl === article
    && [date, new Date(Date.parse(date) - 86400000).toISOString().slice(0, 10)].includes(row.date));
  if (candidates.length > 1) throw new Error(`${date}: ${candidates.length} canonical Essential sample joins`);
  if (!candidates.length) return null;
  const sample = candidates[0].sample;
  if (!Number.isInteger(sample) || sample <= 0) throw new Error(`${date}: canonical Essential sample is not a positive integer`);
  return sample;
}

function joinedWave(date, measure, question, leaders, context, dataset = "leaders_favourability_ratings") {
  const article = context.reportIndex[date] ?? null;
  if (article !== null && (typeof article !== "string" || !article.startsWith("https://essentialreport.com.au/reports/"))) throw new Error(`${date}: report-index URL invalid for ${dataset}`);
  if (article === null && dataset !== "approval_of_scott_morrison") throw new Error(`${date}: report-index URL missing for ${dataset}`);
  return {
    house: "Essential",
    pollster: "Essential",
    date,
    dateStart: null,
    sample: article === null ? null : canonicalSample(date, article, context.polls),
    sampleEff: null,
    article,
    measure,
    question,
    leaders,
  };
}

export function parseEssentialCsv(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  if (lines.shift()?.trim() !== CSV_HEADER) throw new Error("unexpected Essential CSV header");
  return lines.filter((line) => line.trim() !== "").map((line) => {
    const row = parseLine(line);
    if (Object.keys(row).length !== 10) throw new Error("malformed Essential CSV row");
    return row;
  });
}

export function buildWavesFromRows(rows, { reportIndex, polls = [] }) {
  if (!reportIndex || typeof reportIndex !== "object") throw new Error("Essential report index is required");
  const context = { reportIndex, polls };
  const waves = [
    ...FAVOURABILITY_WAVES.map((spec) => favourabilityWave(spec, rows, context)),
    ...APPROVAL_WAVES.map((spec) => approvalWave(spec, rows, context)),
    ...MORRISON_DATES.map((date) => morrisonWave(date, rows, context)),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.leaders[0].source.dataset.localeCompare(b.leaders[0].source.dataset));
  const people = waves.flatMap((wave) => wave.leaders);
  if (waves.length !== 28 || new Set(waves.map((wave) => wave.date)).size !== 26 || people.length !== 27 + 4 + 14) {
    throw new Error("Essential closed wave/person allowlist changed");
  }
  const subgroups = people.flatMap((leader) => Object.values(leader.dims).flatMap((groups) => Object.values(groups)));
  if (subgroups.length !== 350) throw new Error(`Essential subgroup cell count changed: ${subgroups.length}`);
  return waves;
}

export function buildWaves() {
  const csvPath = fileURLToPath(new URL("../data/essential-report.csv", import.meta.url));
  const indexPath = fileURLToPath(new URL("./essential-src/report-index.json", import.meta.url));
  const pollsPath = fileURLToPath(new URL("../data/polls.json", import.meta.url));
  const rows = parseEssentialCsv(fs.readFileSync(csvPath, "utf8"));
  const reportIndex = JSON.parse(fs.readFileSync(indexPath, "utf8"));
  const polls = JSON.parse(fs.readFileSync(pollsPath, "utf8")).polls;
  return buildWavesFromRows(rows, { reportIndex, polls });
}
