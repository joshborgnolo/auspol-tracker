/* Store-only Freshwater Strategy leader NET-favourability crossbreaks.
 * National gross reads and every emitted NET cell come from the committed
 * workbooks via extract-freshwater-issues' mechanical XLSX reader.
 */
import path from "node:path";
import { CACHE, modernWorkbookData, xlsxRows } from "./extract-freshwater-issues.mjs";

export const MEASURE = "net-favourability";
export const SOURCE_DIRECTORY = ".build/freshwater-issues-src";

const PM = { leader: "albanese", name: "Anthony Albanese", roleAtWave: "Prime Minister" };
const LEY_OPP = { leader: "ley", name: "Sussan Ley", roleAtWave: "Opposition Leader" };
const LEY_MP = { leader: "ley", name: "Sussan Ley", roleAtWave: "Federal politician" };
const TAYLOR_OPP = { leader: "taylor", name: "Angus Taylor", roleAtWave: "Opposition Leader" };
const TAYLOR_MP = { leader: "taylor", name: "Angus Taylor", roleAtWave: "Federal politician" };
const HANSON = { leader: "hanson", name: "Pauline Hanson", roleAtWave: "Federal politician" };

const GENDER = [{ column: "C", dimension: "gender", label: "Male" }, { column: "D", dimension: "gender", label: "Female" }];
const AGE_USUAL = [
  { column: "E", dimension: "age", label: "18-34 years" },
  { column: "F", dimension: "age", label: "35-54 years" },
  { column: "G", dimension: "age", label: "55+ years" },
];
const AGE_OCTOBER = [
  { column: "E", dimension: "age", label: "18-35 years" },
  { column: "F", dimension: "age", label: "36-53 years" },
  { column: "G", dimension: "age", label: "54+ years" },
];
const INCOME_EARLY = [
  { column: "H", dimension: "income", label: "HHI less than $75k" },
  { column: "I", dimension: "income", label: "HHI $75k-$150k" },
  { column: "J", dimension: "income", label: "HHI over $150k" },
];
const STATE_EARLY = ["NSW", "VIC", "QLD", "WA", "SA", "Other"].map((label, index) => ({
  column: "KLMNOP"[index], dimension: "state", label,
}));
const STATE_LATE = ["NSW", "VIC", "QLD", "WA", "SA", "Other"].map((label, index) => ({
  column: "HIJKLM"[index], dimension: "state", label,
}));
const VOTE_2025 = ["Labor", "Coalition", "Greens", "One Nation", "Other"].map((party, index) => ({
  column: "QRSTU"[index], dimension: "vote", label: `Voted ${party} 2025`,
}));
const VOTE_EARLY_CURRENT = [
  { column: "Q", dimension: "vote", label: "Labor Party" },
  { column: "R", dimension: "vote", label: "Liberals & Nationals" },
  { column: "S", dimension: "vote", label: "One Nation" },
  { column: "T", dimension: "vote", label: "The Greens" },
  { column: "U", dimension: "vote", label: "Other" },
];
const VOTE_APRIL = [
  { column: "N", dimension: "vote", label: "Labor Party" },
  { column: "O", dimension: "vote", label: "Liberals & Nationals" },
  { column: "P", dimension: "vote", label: "One Nation" },
  { column: "Q", dimension: "vote", label: "The Greens" },
  { column: "R", dimension: "vote", label: "Other" },
];
const INVESTMENT_MAY = [
  { column: "N", dimension: "investmentProperty", label: "Own investment property" },
  { column: "O", dimension: "investmentProperty", label: "No investment property" },
];
const INCOME_MAY = [
  { column: "P", dimension: "income", label: "Over $150k HHI" },
  { column: "Q", dimension: "income", label: "$75k-150k HHI" },
  { column: "R", dimension: "income", label: "Less than 75k HHI" },
];
const VOTE_MAY = [
  { column: "S", dimension: "vote", label: "Labor Party" },
  { column: "T", dimension: "vote", label: "Liberals & Nationals" },
  { column: "U", dimension: "vote", label: "One Nation" },
  { column: "V", dimension: "vote", label: "The Greens" },
  { column: "W", dimension: "vote", label: "Other" },
];

const SPECS = Object.freeze({
  "2025-10": {
    people: { Albanese: PM, Ley: LEY_OPP, Taylor: TAYLOR_MP },
    groups: [...GENDER, ...AGE_OCTOBER, ...INCOME_EARLY, ...STATE_EARLY, ...VOTE_2025],
  },
  "2026-01": {
    people: { Albanese: PM, Ley: LEY_OPP, Taylor: TAYLOR_MP, Hanson: HANSON },
    groups: [...GENDER, ...AGE_USUAL, ...INCOME_EARLY, ...STATE_EARLY, ...VOTE_2025],
  },
  "2026-03": {
    people: { Albanese: PM, Ley: LEY_MP, Taylor: TAYLOR_OPP, Hanson: HANSON },
    groups: [...GENDER, ...AGE_USUAL, ...INCOME_EARLY, ...STATE_EARLY, ...VOTE_EARLY_CURRENT],
  },
  "2026-04": {
    people: { Albanese: PM, Ley: LEY_MP, Taylor: TAYLOR_OPP, Hanson: HANSON },
    groups: [...GENDER, ...AGE_USUAL, ...STATE_LATE, ...VOTE_APRIL],
  },
  "2026-05": {
    people: { Albanese: PM, Taylor: TAYLOR_OPP, Hanson: HANSON },
    groups: [...GENDER, ...AGE_USUAL, ...STATE_LATE, ...INVESTMENT_MAY, ...INCOME_MAY, ...VOTE_MAY],
  },
});

function sameRoster(actual, expected, where) {
  const a = [...actual].sort(), e = [...expected].sort();
  if (a.length !== e.length || a.some((value, index) => value !== e[index])) throw new Error(`${where}: expected [${e}], got [${a}]`);
}

function finiteNet(value, where) {
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > 100) throw new Error(`${where}: invalid NET cell ${value}`);
  return value;
}

function grossCell(reading, where) {
  if (!reading || Object.keys(reading).some((key) => !["app", "dis", "neutral", "neverHeard"].includes(key))) throw new Error(`${where}: gross response vocabulary changed`);
  const out = {
    favourable: reading.app,
    neverHeard: reading.neverHeard,
    neutralUnsure: reading.neutral,
    unfavourable: reading.dis,
  };
  for (const [response, value] of Object.entries(out)) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) throw new Error(`${where}: invalid ${response}`);
  }
  const sum = Object.values(out).reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 100) > 0.200001) throw new Error(`${where}: national gross responses sum to ${sum}`);
  return out;
}

function leadersFor(month, modern) {
  const spec = SPECS[month];
  const people = Object.keys(spec.people);
  const gross = modern.leadership[month];
  const nationalNets = modern.leadershipNets[month];
  const breakdowns = modern.leadershipNetBreakdowns[month];
  sameRoster(Object.keys(gross || {}), people, `${month} gross people`);
  sameRoster(Object.keys(nationalNets || {}), people, `${month} national NET people`);
  sameRoster(Object.keys(breakdowns || {}), people, `${month} crossbreak people`);
  const meta = modern.metadata[month];
  const source = {
    kind: "workbook",
    path: `${SOURCE_DIRECTORY}/${meta.workbookCache}`,
    url: meta.workbookUrl,
    sha256: meta.workbookSha256,
  };
  const questions = new Set();
  const leaders = people.map((key) => {
    const identity = spec.people[key];
    const breakdown = breakdowns[key];
    if (!breakdown || typeof breakdown.question !== "string" || !breakdown.question.startsWith("Below are a list of figures in Australian politics")) throw new Error(`${month} ${key}: exact leadership question missing`);
    questions.add(breakdown.question);
    const total = { ...grossCell(gross[key], `${month} ${key} national`), net: finiteNet(breakdown.totalNet, `${month} ${key} Total NET`) };
    if (nationalNets[key] !== breakdown.totalNet) throw new Error(`${month} ${key}: duplicate printed Total NET readings disagree`);
    if (Math.abs(total.favourable - total.unfavourable - total.net) > 0.100001) throw new Error(`${month} ${key}: national gross and printed NET do not reconcile within one-decimal rounding`);
    const sourceGroups = breakdown.groups;
    if (!Array.isArray(sourceGroups)) throw new Error(`${month} ${key}: NET groups are not the ordered column array`);
    sameRoster(sourceGroups.map((group) => group.column), spec.groups.map((group) => group.column), `${month} ${key} NET columns`);
    const dims = {};
    for (const expected of spec.groups) {
      const matches = sourceGroups.filter((group) => group.column === expected.column);
      if (matches.length !== 1 || matches[0].label !== expected.label) throw new Error(`${month} ${key}: ${expected.column} is not the verbatim ${expected.label} crossbreak`);
      (dims[expected.dimension] ||= {})[expected.label] = { net: finiteNet(matches[0].net, `${month} ${key} ${expected.column}/${expected.label}`) };
    }
    return { ...identity, source, total, dims };
  });
  if (questions.size !== 1) throw new Error(`${month}: people have inconsistent exact question stems`);
  return { leaders, question: [...questions][0] };
}

export function buildWavesFromModern(modern) {
  sameRoster(Object.keys(modern.metadata || {}), Object.keys(SPECS), "Freshwater workbook inventory");
  const waves = Object.keys(SPECS).map((month) => {
    const meta = modern.metadata[month];
    if (!meta || !/^\d{4}-\d{2}-\d{2}$/.test(meta.fieldworkStart) || !/^\d{4}-\d{2}-\d{2}$/.test(meta.fieldworkEnd) || !Number.isInteger(meta.sample) || meta.sample <= 0) throw new Error(`${month}: methodology metadata invalid`);
    if (!meta.releaseUrl?.startsWith("https://freshwaterstrategy.com/") || !meta.workbookUrl?.startsWith("https://freshwaterstrategy.com/") || !/^[0-9a-f]{64}$/.test(meta.workbookSha256)) throw new Error(`${month}: source URL or workbook SHA-256 invalid`);
    const { leaders, question } = leadersFor(month, modern);
    return {
      house: "Freshwater Strategy",
      pollster: "Freshwater Strategy",
      date: meta.fieldworkEnd,
      dateStart: meta.fieldworkStart,
      sample: meta.sample,
      sampleEff: null,
      article: meta.releaseUrl,
      measure: MEASURE,
      question,
      leaders,
    };
  }).sort((a, b) => a.date.localeCompare(b.date));
  const leaders = waves.flatMap((wave) => wave.leaders);
  if (waves.length !== 5 || leaders.length !== 18) throw new Error("Freshwater wave/person roster changed");
  const expectedCells = [19, 19, 19, 16, 21];
  Object.keys(SPECS).forEach((month, index) => {
    const wave = waves.find((entry) => entry.date === modern.metadata[month].fieldworkEnd);
    const cells = wave.leaders.flatMap((leader) => Object.values(leader.dims).flatMap((groups) => Object.values(groups)));
    if (cells.length !== expectedCells[index] * wave.leaders.length) throw new Error(`${month}: NET subgroup cell coverage changed`);
  });
  return waves;
}

/* The same question rates a dozen other federal politicians, whom the issues
   reader has no use for: read here from the same two tables of each workbook
   (the national answers, and NET by crossbreaks). Everyone in the table must be
   known: a party, or the US President, is passed over by name. */
const POLITICIANS = {
  "Penny Wong": "wong", "Jacinta Price": "price", "Barnaby Joyce": "joyce", "Jim Chalmers": "chalmers", "David Littleproud": "littleproud",
  "Andrew Hastie": "hastie", "Chris Bowen": "bowen", "Matt Canavan": "canavan", "Ted O'Brien": "obrien", "Tim Wilson": "wilson",
  "Darren Chester": "chester",
};
// rated nationally, but left out of the workbook's table by group
const NATIONAL_ONLY = { "2026-05": ["Larissa Waters"] };
const NOT_READ = new Set(["Federal Labor Party", "Federal Liberal Party", "Federal National Party", "Federal Greens", "One Nation", "Donald Trump",
  "Anthony Albanese", "Sussan Ley", "Angus Taylor", "Pauline Hanson"]);
const ENDS = /^(Weight|Column n|Unweighted n|Weighted n)/;
const tenth = (share) => Math.round(share * 1000) / 10;

function tableRows(tables, start) {
  const out = new Map();
  for (let i = start + 2; typeof tables[i]?.A === "string" && !ENDS.test(tables[i].A); i++) {
    if (out.has(tables[i].A)) throw new Error(`Freshwater: ${tables[i].A} twice in one table`);
    out.set(tables[i].A, tables[i]);
  }
  return out;
}

export function otherPoliticians(month, tables, source) {
  const starts = tables.flatMap((row, i) => (/^(NET:? )?Below are a list of figures in Australian politics and culture/.test(String(row?.A || "")) ? [i] : []));
  const nets = starts.filter((i) => tables[i].A.startsWith("NET")), gross = starts.filter((i) => !tables[i].A.startsWith("NET"));
  if (nets.length !== 1 || gross.length !== 1) throw new Error(`${month}: expected one ratings table and one NET table`);
  const header = tables[gross[0] + 1], netHeader = tables[nets[0] + 1];
  if (["B", "C", "D", "E"].map((c) => header[c]).join("|") !== "Favourable|Never heard of|Neutral / Unsure|Unfavourable" || netHeader.B !== "Total") throw new Error(`${month}: ratings columns changed`);
  for (const group of SPECS[month].groups) if (netHeader[group.column] !== group.label) throw new Error(`${month}: ${group.column} is no longer ${group.label}`);
  const grossRows = tableRows(tables, gross[0]), netRows = tableRows(tables, nets[0]);
  for (const name of NATIONAL_ONLY[month] || []) if (!grossRows.delete(name)) throw new Error(`${month}: ${name} is not in the ratings table`);
  sameRoster(netRows.keys(), [...grossRows.keys()], `${month} people rated`);
  return [...grossRows].filter(([name]) => !NOT_READ.has(name)).map(([name, row]) => {
    const leader = POLITICIANS[name];
    if (!leader) throw new Error(`${month}: ${name} is new to the ratings table`);
    const net = netRows.get(name);
    const total = { ...grossCell({ app: tenth(row.B), neverHeard: tenth(row.C), neutral: tenth(row.D), dis: tenth(row.E) }, `${month} ${name} national`), net: finiteNet(net.B, `${month} ${name}`) };
    if (Math.abs(total.favourable - total.unfavourable - total.net) > 0.2) throw new Error(`${month} ${name}: the national answers and NET disagree`);
    const dims = {};
    for (const g of SPECS[month].groups) (dims[g.dimension] ||= {})[g.label] = { net: finiteNet(net[g.column], `${month} ${name} ${g.label}`) };
    return { leader, name, roleAtWave: "Federal politician", source, total, dims };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

/* "Who would you prefer to be Prime Minister of Australia? (Squeezed)", from
   the same workbooks and the same columns. */
const PPM_PEOPLE = { "Anthony Albanese": PM, "Sussan Ley": LEY_OPP, "Angus Taylor": TAYLOR_OPP };
export function preferredPmTable(month, tables) {
  const starts = tables.flatMap((row, i) => (/^Who would you prefer to be Prime Minister of Australia\?/.test(String(row?.A || "")) && /by CROSSBREAKS/.test(row.A) ? [i] : []));
  if (starts.length !== 1) throw new Error(`${month}: expected one preferred prime minister table`);
  const header = tables[starts[0] + 1], rows = tableRows(tables, starts[0]);
  const names = [...rows.keys()];
  if (names.length !== 4 || names[0] !== "Anthony Albanese" || !PPM_PEOPLE[names[1]] || names[2] !== "Neither" || names[3] !== "Unsure") throw new Error(`${month}: preferred prime minister answers changed: ${names}`);
  if (names[1] !== (month < "2026-02" ? "Sussan Ley" : "Angus Taylor")) throw new Error(`${month}: ${names[1]} was not the Opposition Leader`);
  const keys = ["albanese", PPM_PEOPLE[names[1]].leader, "neither", "unsure"];
  const cell = (column, where) => {
    const values = names.map((n) => rows.get(n)[column]);
    if (values.some((v) => typeof v !== "number" || v < 0 || v > 1) || Math.abs(values.reduce((a, b) => a + b, 0) - 1) > 0.0001) throw new Error(`${month} preferred prime minister ${where}: not shares of one`);
    return Object.fromEntries(keys.map((k, i) => [k, tenth(values[i])]));
  };
  if (header.B !== "Total") throw new Error(`${month}: preferred prime minister total moved`);
  const dims = {};
  for (const g of SPECS[month].groups) {
    if (header[g.column] !== g.label) throw new Error(`${month}: preferred prime minister ${g.column} is no longer ${g.label}`);
    (dims[g.dimension] ||= {})[g.label] = cell(g.column, g.label);
  }
  const counts = tables.slice(starts[0], starts[0] + 10).find((r) => /^(Unweighted n|Column n)$/.test(String(r?.A || "")));
  const bases = counts ? {} : null;
  if (counts) for (const g of SPECS[month].groups) (bases[g.dimension] ||= {})[g.label] = counts[g.column];
  return { question: tables[starts[0]].A.replace(/\s+by CROSSBREAKS\s*$/, ""), options: names.slice(0, 2).map((n) => PPM_PEOPLE[n]), total: cell("B", "total"), dims, ...(bases ? { bases } : {}) };
}

const workbook = (cache, meta) => xlsxRows(path.join(cache, meta.workbookCache), "Tables");
const sourceOf = (meta) => ({ kind: "workbook", path: `${SOURCE_DIRECTORY}/${meta.workbookCache}`, url: meta.workbookUrl, sha256: meta.workbookSha256 });

export function buildWaves(cache = CACHE) {
  const modern = modernWorkbookData(cache);
  const waves = buildWavesFromModern(modern);
  for (const [month, meta] of Object.entries(modern.metadata)) waves.find((w) => w.date === meta.fieldworkEnd).leaders.push(...otherPoliticians(month, workbook(cache, meta), sourceOf(meta)));
  return waves;
}

export function preferredPmWaves(cache = CACHE) {
  return Object.entries(modernWorkbookData(cache).metadata).map(([month, meta]) => {
    const { question, ...table } = preferredPmTable(month, workbook(cache, meta));
    return { house: "Freshwater Strategy", pollster: "Freshwater Strategy", date: meta.fieldworkEnd, dateStart: meta.fieldworkStart, sample: meta.sample, sampleEff: null,
      article: meta.releaseUrl, measure: "preferred-pm", question, source: sourceOf(meta), ...table };
  }).sort((a, b) => a.date.localeCompare(b.date));
}
