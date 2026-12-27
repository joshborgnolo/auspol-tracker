import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseLine } from "./resolve-rpm-csv.mjs";

export const SOURCE_PATH = "data/resolve-political-monitor.csv";
export const QUESTION = "Resolve Political Monitor leader performance rating in recent weeks";
export const DATASETS = ["pm_performance", "opp_leader_performance"];
export const DIMENSIONS = ["region", "age", "gender"];
export const REQUIRED_GROUPS = {
  region: ["NSW", "Vic", "Qld", "Rest of Australia"],
  age: ["age-18-34", "age-35-54", "age-55+"],
  gender: ["Male", "Female"],
};

const RESPONSES = [
  ["Very good", "veryGood", true],
  ["Good", "good", true],
  ["Poor", "poor", true],
  ["Very poor", "veryPoor", true],
  ["Undecided", "undecided", true],
  ["TOTAL GOOD", "totalGood", true],
  ["TOTAL POOR", "totalPoor", true],
  ["Net (Good - Poor)", "net", false],
];
const ANSWER_TO_KEY = new Map(RESPONSES.map(([answer, key]) => [answer, key]));
const REQUIRED_KEYS = RESPONSES.filter(([, , required]) => required).map(([, key]) => key);

const PEOPLE = {
  morrison: { leader: "morrison", name: "Scott Morrison" },
  albanese: { leader: "albanese", name: "Anthony Albanese" },
  dutton: { leader: "dutton", name: "Peter Dutton" },
  ley: { leader: "ley", name: "Sussan Ley" },
  taylor: { leader: "taylor", name: "Angus Taylor" },
};
const PM = "Prime Minister";
const OPP = "Leader of the Opposition";

// The CSV's current question labels are backfilled with the current officeholders.
// These eras come from the wave dates and the historical Resolve repair in
// 26c9ce9a, not from those labels. In particular, 2026-02-12 is the approval
// wave's real source key (unlike the separate Ley primary-vote scenario).
const ERAS = [
  ["2021-04-16", "2022-05-17", "morrison", "albanese"],
  ["2022-08-21", "2025-04-28", "albanese", "dutton"],
  ["2025-07-18", "2026-02-12", "albanese", "ley"],
  ["2026-03-15", "2026-12-06", "albanese", "taylor"],
];

export const LAST_ERA_END = ERAS.at(-1)[1];

/* A wave after the eras above takes its opposition leader from the site's own
   row for that poll in data/polls.json, which the updater writes from the
   release as it comes out. The CSV's label can't say: Resolve rewrites it on
   every old wave when the job changes hands. No row, or a name not in PEOPLE,
   stops the reader. */
const POLLS_PATH = fileURLToPath(new URL("../data/polls.json", import.meta.url));
const days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
let siteRows = null;
export const siteApproval = () => (siteRows ??= JSON.parse(readFileSync(POLLS_PATH, "utf8")).approval);
export function approvalNear(date, approval) {
  const near = approval.filter((r) => r.firm === "Resolve" && days(r.date, date) <= 3).sort((a, b) => days(a.date, date) - days(b.date, date));
  if (!near.length) throw new Error(`Resolve ${date}: data/polls.json has no leader ratings for this poll yet, so its opposition leader isn't known`);
  return near[0];
}

export function normaliseAnswer(answer) {
  return ANSWER_TO_KEY.get(answer) ?? null;
}

export function normaliseValue(value, answer = "") {
  if (value == null || String(value).trim() === "") throw new Error(`empty value for ${answer || "response"}`);
  const number = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isFinite(number)) throw new Error(`non-numeric value for ${answer || "response"}: ${value}`);
  const key = normaliseAnswer(answer);
  const [min, max] = key === "net" ? [-100, 100] : [0, 100];
  if (number < min || number > max) throw new Error(`out-of-range value for ${answer || "response"}: ${number}`);
  return number;
}

export function parseResolveCsv(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const header = "dataset,question_id,question,visual,answer,dimension,key,date,value_pct,parties";
  if (lines.shift()?.trim() !== header) throw new Error("unexpected Resolve CSV header");
  return lines.filter((line) => line.trim() !== "").map(parseLine);
}

export function leadersAt(date, approval = null) {
  let era = ERAS.find(([start, end]) => date >= start && date <= end);
  if (!era && date > LAST_ERA_END) {
    const row = approvalNear(date, approval ?? siteApproval()), opp = String(row.oppName || "").toLowerCase();
    if (row.alb == null || !PEOPLE[opp]) throw new Error(`Resolve ${date}: ${row.oppName || "nobody"} is not an opposition leader this reader knows`);
    era = [date, date, "albanese", opp];
  }
  if (!era) throw new Error(`no Resolve leader-role mapping for ${date}`);
  const [, , pm, opp] = era;
  // Before the 2022 election the two datasets track the people under the
  // offices they held LATER, not the dataset names' apparent offices then:
  // pm_performance = opposition leader Albanese; opp_leader_performance =
  // prime minister Morrison (extract-leader-splits.mjs:289-295).
  if (date <= "2022-05-17") {
    return {
      pm_performance: { ...PEOPLE[opp], roleAtWave: OPP },
      opp_leader_performance: { ...PEOPLE[pm], roleAtWave: PM },
    };
  }
  return {
    pm_performance: { ...PEOPLE[pm], roleAtWave: PM },
    opp_leader_performance: { ...PEOPLE[opp], roleAtWave: OPP },
  };
}

function validDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

function cellKey(row) {
  return [row.dataset, row.date, row.dimension, row.key, row.answer].join("|");
}

// National aliases can come from an integer-rounded rendering while the
// canonical region/National cell carries decimal precision. They agree when
// they describe the same whole-percentage-point figure; exact duplicates of
// any other cell must have exactly the same number.
function nationalValuesAgree(a, b) {
  return a === b || Math.round(a) === Math.round(b);
}

function newCell() {
  return {};
}

// A total that its own unrounded components contradict is a fault in the
// export, not rounding, and the components' sum stands: the rule
// assimilate-resolve-vi.mjs already applies to the site's national rows. Whole-
// number waves are left alone, where a one-point gap is the house's rounding.
// One cell needs it: Angus Taylor's national TOTAL POOR on 2026-10-11 is 32, a
// copy of "Good", while Poor 18.3 + Very poor 15.31 = 33.61. That sum also
// brings the wave to 100.00 (40.96 good, 25.43 undecided), and the SMH story
// printed 34.
const TOTAL_PARTS = [["totalGood", "TOTAL GOOD", "veryGood", "good"], ["totalPoor", "TOTAL POOR", "poor", "veryPoor"]];
export function repairTotals(cell) {
  const repaired = [];
  for (const [key, label, a, b] of TOTAL_PARTS) {
    if (Number.isInteger(cell[a]) && Number.isInteger(cell[b])) continue;
    const sum = Math.round((cell[a] + cell[b]) * 100) / 100;
    if (Math.abs(cell[key] - sum) <= 0.6) continue;
    repaired.push(`Resolve's export gives ${label} ${cell[key]} nationally, which its own parts contradict (${cell[a]} + ${cell[b]} = ${sum}); the parts' sum is stored.`);
    cell[key] = sum;
  }
  return repaired;
}

function requireCompleteCell(cell, where) {
  for (const key of REQUIRED_KEYS) {
    if (!Number.isFinite(cell[key])) throw new Error(`${where}: missing ${key}`);
  }
}

// Exported separately from buildWaves so focused fixtures can exercise the
// normalisers and duplicate guards without manufacturing all 67 real waves.
export function buildWavesFromRows(inputRows, { approval = null } = {}) {
  const rowsByDate = new Map();
  const seen = new Map();

  for (const row of inputRows) {
    if (!DATASETS.includes(row.dataset) || !DIMENSIONS.includes(row.dimension)) continue;
    if (!validDate(row.date)) throw new Error(`invalid Resolve wave date: ${row.date}`);
    const key = normaliseAnswer(row.answer);
    if (!key) throw new Error(`unrecognised ${row.dataset} response: ${row.answer}`);
    if (!row.key) throw new Error(`${row.dataset} ${row.date}: empty group label`);
    const value = normaliseValue(row.value_pct, row.answer);
    const duplicateKey = cellKey(row);
    if (seen.has(duplicateKey)) {
      if (seen.get(duplicateKey) !== value) throw new Error(`conflicting duplicate cell: ${duplicateKey}`);
      continue;
    }
    seen.set(duplicateKey, value);
    if (!rowsByDate.has(row.date)) rowsByDate.set(row.date, []);
    rowsByDate.get(row.date).push({ ...row, responseKey: key, value });
  }

  const waves = [];
  for (const date of [...rowsByDate.keys()].sort()) {
    const rows = rowsByDate.get(date);
    const identities = leadersAt(date, approval);
    const leaders = [];
    // Output order follows the leaders' roles at the wave, never the names
    // of the source datasets: the pre-election Morrison PM rating comes
    // from opp_leader_performance.
    const datasetOrder = date <= "2022-05-17" ? [DATASETS[1], DATASETS[0]] : DATASETS;

    for (const dataset of datasetOrder) {
      const seriesRows = rows.filter((row) => row.dataset === dataset);
      if (!seriesRows.length) throw new Error(`${date}: missing ${dataset}`);
      const total = newCell(), dims = Object.fromEntries(DIMENSIONS.map((dimension) => [dimension, {}]));
      const aliases = [];

      for (const row of seriesRows) {
        const { dimension, key: group, responseKey } = row;
        if (group === "National") {
          if (dimension === "region") total[responseKey] = row.value;
          else aliases.push(row);
          continue;
        }
        const cell = (dims[dimension][group] ??= newCell());
        cell[responseKey] = row.value;
      }

      requireCompleteCell(total, `${dataset} ${date} region/National`);
      for (const alias of aliases) {
        const responseKey = alias.responseKey;
        if (!Number.isFinite(total[responseKey]) || !nationalValuesAgree(total[responseKey], alias.value)) {
          throw new Error(`${dataset} ${date} ${alias.dimension}/National ${alias.answer}: National alias ${alias.value} disagrees with region/National ${total[responseKey]}`);
        }
      }
      for (const [dimension, groups] of Object.entries(dims)) {
        for (const [group, cell] of Object.entries(groups)) {
          const where = `${dataset} ${date} ${dimension}/${group}`;
          requireCompleteCell(cell, where);
          if (repairTotals({ ...cell }).length) throw new Error(`${where}: a total contradicts its own parts`);
        }
      }
      const notes = repairTotals(total);

      // Keep a stable response order regardless of the CSV's row order.
      const ordered = (cell) => Object.fromEntries(RESPONSES.map(([, key]) => key).filter((key) => key in cell).map((key) => [key, cell[key]]));
      const orderedDims = Object.fromEntries(DIMENSIONS.map((dimension) => [dimension,
        Object.fromEntries(Object.entries(dims[dimension]).map(([group, cell]) => [group, ordered(cell)]))]));
      leaders.push({
        ...identities[dataset],
        source: { kind: "csv", path: SOURCE_PATH, dataset },
        total: ordered(total),
        dims: orderedDims,
        ...(notes.length ? { notes } : {}),
      });
    }

    // a new wave's national figures are the ones the site shows for the poll
    if (date > LAST_ERA_END) {
      const row = approvalNear(date, approval ?? siteApproval());
      for (const [slot, l] of [["alb", leaders[0]], ["opp", leaders[1]]]) {
        const net = l.total.totalGood - l.total.totalPoor;
        if (row[slot] != null && Math.abs(net - row[slot]) > 1.5) throw new Error(`Resolve ${date}: ${l.name} is ${net.toFixed(1)} net in the table and ${row[slot]} on the site`);
      }
    }

    waves.push({
      house: "Resolve",
      pollster: "Resolve",
      date,
      dateStart: null,
      sample: null,
      sampleEff: null,
      measure: "performance-approval",
      question: QUESTION,
      leaders,
    });
  }
  return waves;
}

export function buildWaves({ rows = null, approval = null } = {}) {
  const csvPath = fileURLToPath(new URL("../data/resolve-political-monitor.csv", import.meta.url));
  const waves = buildWavesFromRows(rows ?? parseResolveCsv(readFileSync(csvPath, "utf8")), { approval });
  const dates = waves.map((wave) => wave.date);
  // the 67 waves to December 2026 are all there; any later one is new
  if (dates.filter((d) => d <= LAST_ERA_END).length !== 67 || dates[0] !== "2021-04-16") {
    throw new Error(`Resolve leader-performance coverage changed: ${waves.length} waves, ${dates[0]}..${dates.at(-1)}`);
  }
  for (const date of ["2025-04-27", "2025-04-28", "2026-02-12"]) {
    if (!dates.includes(date)) throw new Error(`Resolve leader-performance wave missing: ${date}`);
  }
  for (const wave of waves) {
    for (const leader of wave.leaders) {
      for (const [dimension, required] of Object.entries(REQUIRED_GROUPS)) {
        for (const group of required) {
          if (!leader.dims[dimension][group]) throw new Error(`${wave.date} ${leader.source.dataset}: missing ${dimension}/${group}`);
        }
      }
    }
  }
  return waves;
}
