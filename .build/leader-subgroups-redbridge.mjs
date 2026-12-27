/* RedBridge/Accent leader-favourability subgroup readings.
 * Reads the committed report text, parsed-wave caches and canonical poll data;
 * never fetches. Persons and their rotating wave rosters come from each table
 * caption, not from the leaders in the most recent report.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPORT_DIRECTORY = path.join(HERE, "redbridge-src");
const POLLS_PATH = path.join(HERE, "..", "data", "polls.json");
export const SOURCE_DIRECTORY = ".build/redbridge-src";
export const MEASURE = "favourability";
export const QUESTION = "Do you have a favourable or unfavourable view of the following?";

const HOUSE = "RedBridge/Accent";
const MONTHS = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sept: 9, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const ORGANISATIONS = new Set([
  "the Labor Party", "the Liberal Party", "the National Party", "the Greens", "One Nation",
  "Pauline Hanson’s One Nation", "The Reserve Bank of Australia", "the National Disability Insurance Scheme", "the ABC", "Advance",
]);
const DIMENSIONS = new Set([
  "Federal vote intention", "Vote softness", "Generation", "Gender", "Location", "Education",
  "Home ownership", "Household income", "Financial stress", "Religion", "Language spoken at home", "Birthplace",
]);

const person = (leader, name) => ({ leader, name });
const PEOPLE = Object.freeze({
  "Anthony Albanese": person("albanese", "Anthony Albanese"),
  "Andrew Charlton": person("charlton", "Andrew Charlton"),
  "Andrew Hastie": person("hastie", "Andrew Hastie"),
  "Angus Taylor": person("taylor", "Angus Taylor"),
  "Barnaby Joyce": person("joyce", "Barnaby Joyce"),
  "Chris Bowen": person("bowen", "Chris Bowen"),
  "David Littleproud": person("littleproud", "David Littleproud"),
  "David Pocock": person("pocock", "David Pocock"),
  "David Shoebridge": person("shoebridge", "David Shoebridge"),
  "Donald Trump": person("trump", "Donald Trump"),
  "Gina Rinehart": person("rinehart", "Gina Rinehart"),
  "Jacqui Lambie": person("lambie", "Jacqui Lambie"),
  "Jane Hume": person("hume", "Jane Hume"),
  "Jim Chalmers": person("chalmers", "Jim Chalmers"),
  "John Howard": person("howard", "John Howard"),
  "Josh Frydenberg": person("frydenberg", "Josh Frydenberg"),
  "Larissa Waters": person("waters", "Larissa Waters"),
  "Malcolm Roberts": person("roberts", "Malcolm Roberts"),
  "Mark Butler": person("butler", "Mark Butler"),
  "Matt Canavan": person("canavan", "Matt Canavan"),
  "Michelle Bullock": person("bullock", "Michelle Bullock"),
  "Pauline Hanson": person("hanson", "Pauline Hanson"),
  "Peter Malinauskas": person("malinauskas", "Peter Malinauskas"),
  "Sam Mostyn": person("mostyn", "Sam Mostyn"),
  "Sussan Ley": person("ley", "Sussan Ley"),
  "Tim Wilson": person("wilson", "Tim Wilson"),
  "Tony Abbott": person("abbott", "Tony Abbott"),
  "Tony Burke": person("burke", "Tony Burke"),
});

/* The reports to here are read against exact lists. A later one is new: a figure
   it rates whom nobody has mapped, or a group it has not printed before, is left
   out and named to `notice`, and the rest of the report is filed. */
export const LAST_CHECKED = "2026-12-03";
const KNOWN_GROUPS = {
  "Federal vote intention": ["Labor", "Coalition", "Liberal", "CLP/LNP/Nat", "One Nation", "Greens", "Other parties and candidates", "Undecided / will not vote"],
  "Vote softness": ["Solid", "Soft", "Very soft"],
  "Household income": ["$3,000 or more per week", "$2,000 to $2,999 per week", "$1,000 to $1,999 per week", "Less than $1,000 per week", "Prefer not to say"],
  "Home ownership": ["Owned outright", "Owned with a mortgage", "Renting and other"],
  "Financial stress": ["A great deal of stress", "Some stress", "Not much stress", "No stress at all"],
  Generation: ["Gen-Z", "Millennials", "Gen-X", "Baby Boomers"],
  Gender: ["Women", "Men"],
  Location: ["Inner Metropolitan", "Outer Metropolitan", "Provincial", "Rural"],
  Religion: ["Protestant", "Catholic", "Other religions", "No religion"],
  Education: ["Less than year 12", "Year 12 or equivalent", "TAFE, trade or vocational", "University degree"],
  "Language spoken at home": ["English only", "Other languages"],
  Birthplace: ["Australia", "Another country"],
};

function roleAtWave(name, date) {
  if (name === "Anthony Albanese") return "Prime Minister";
  if (name === "Sussan Ley" && date < "2026-02-01") return "Opposition Leader";
  if (name === "Angus Taylor" && date >= "2026-02-01") return "Opposition Leader";
  return "Public figure";
}

function identityFor(name, date) {
  const identity = PEOPLE[name];
  if (!identity) throw new Error(`unmapped public figure in favourability caption: ${name}`);
  return { ...identity, roleAtWave: roleAtWave(name, date) };
}

function monthKey(label) {
  const match = label.match(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec) (\d{4})$/);
  if (!match) throw new Error(`invalid national-summary month ${label}`);
  return `${match[2]}-${String(MONTHS[match[1]]).padStart(2, "0")}`;
}

function sameCell(actual, expected, where) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${where}: duplicate printed figures disagree\n${JSON.stringify(actual)}\n${JSON.stringify(expected)}`);
  }
}

function makeCell(values, where) {
  if (!Array.isArray(values) || ![7, 8].includes(values.length)) throw new Error(`${where}: expected seven or eight printed cells`);
  const hasNotHeard = values.length === 8;
  const names = ["veryFav", "mostlyFav", "neither", "mostlyUnfav", "veryUnfav", "notSure", ...(hasNotHeard ? ["notHeard"] : []), "net"];
  const out = Object.fromEntries(names.map((name, index) => [name, values[index]]));
  for (const [name, value] of Object.entries(out)) {
    if (!Number.isInteger(value)) throw new Error(`${where}: ${name} is not an integer`);
    if (name !== "net" && (value < 0 || value > 100)) throw new Error(`${where}: ${name} is outside 0–100`);
  }
  if (Math.abs(out.net) > 100) throw new Error(`${where}: NET is outside -100–100`);
  out.favourable = out.veryFav + out.mostlyFav;
  out.unfavourable = out.mostlyUnfav + out.veryUnfav;
  if (out.net !== out.favourable - out.unfavourable) throw new Error(`${where}: printed NET does not equal favourable less unfavourable`);
  const responseSum = names.filter((name) => name !== "net").reduce((sum, name) => sum + out[name], 0);
  if (Math.abs(responseSum - 100) > 1) throw new Error(`${where}: raw responses sum to ${responseSum}`);
  return out;
}

function captionPerson(line) {
  const clean = line.replace(/^\f/, "").trim();
  const match = clean.match(/^Table \d+: (?:Favourability ratings?|Voters[’'] views)(?: and (?:name recognition|awareness))? of (.+?), by /i);
  if (!match) return null;
  const name = match[1].trim();
  if (ORGANISATIONS.has(name)) return null;
  // Every public figure in this battery is captioned by a two-part personal
  // name. Single-name organisations (Advance, Medicare, …) never become people.
  if (!/^[A-Z][a-z]+(?: [A-Z][a-z]+)+$/.test(name)) return null;
  return name;
}

/* Parse one caption-delimited per-person table. Page furniture is ignored;
 * source dimension and group labels remain exactly as printed. November 2025
 * produces two disjoint-dimension results per person, merged by the caller. */
export function parsePersonTable(lines, start, end, date, source, notice = () => {}) {
  const name = captionPerson(lines[start]);
  const section = lines.slice(start, end);
  const allVotersIndex = section.findIndex((line) => /^\f?\s*(?:\d{1,3}\s+)?All voters\s+/i.test(line));
  if (allVotersIndex < 0) throw new Error(`${date} ${name}: All voters row missing`);
  const header = section.slice(0, allVotersIndex).join("\n");
  const printsNotHeard = /I have not/i.test(header);
  let total = null;
  let dimension = null;
  const dims = {};

  for (const original of section) {
    const line = original.replace(/^\f/, "").trim();
    if (!line) continue;
    if (DIMENSIONS.has(line)) {
      dimension = line;
      continue;
    }
    const match = line.match(/^(.*?)\s+(-?\d+(?:\s+-?\d+){6,17})$/);
    if (!match) continue;
    let label = match[1].trim().replace(/^\d{1,3}\s+(?=[A-Za-z$])/, "").trim();
    const numbers = match[2].split(/\s+/).map(Number);
    if (/^(?:Table|Figure) \d+/i.test(label)) continue;
    const expected = printsNotHeard ? 8 : 7;
    // "Less than year 12" ends in a number. Return such label tokens before
    // pricing the fixed-width response columns, rather than treating 12 as a cell.
    while (numbers.length > expected && label) label += ` ${numbers.shift()}`;
    if (numbers.length !== expected) {
      throw new Error(`${date} ${name} ${label}: response column count disagrees with the printed header`);
    }
    const cell = makeCell(numbers, `${date} ${name} ${label}`);
    if (label === "All voters") {
      if (total) throw new Error(`${date} ${name}: duplicate All voters row within one table`);
      total = cell;
      continue;
    }
    if (!dimension) throw new Error(`${date} ${name} ${label}: group has no source dimension heading`);
    // December 2025 prints the Women and Men rows straight under the generations, with no Gender heading.
    if (["Women", "Men"].includes(label)) dimension = "Gender";
    if (!label || PEOPLE[label]) throw new Error(`${date} ${name}: invalid subgroup label ${label}`);
    if (date > LAST_CHECKED && !KNOWN_GROUPS[dimension].includes(label)) {
      notice(`${HOUSE} ${date}: "${label}", printed after ${dimension}, is a group no earlier report had, and is left out`);
      continue;
    }
    const groups = dims[dimension] ||= {};
    if (groups[label]) throw new Error(`${date} ${name}: duplicate ${dimension}/${label}`);
    groups[label] = cell;
  }
  if (!total) throw new Error(`${date} ${name}: All voters row not parsed`);
  if (!Object.keys(dims).length) throw new Error(`${date} ${name}: no subgroup rows parsed`);
  return { name, total, dims, source, printsNotHeard };
}

export function parseReportPeople(text, { date, source, notice = () => {} }) {
  const lines = text.split(/\r?\n/);
  const tables = [];
  for (let index = 0; index < lines.length; index++) {
    if (!captionPerson(lines[index])) continue;
    let end = index + 1;
    while (end < lines.length && !/^\f?\s*Table \d+:/.test(lines[end])) end++;
    const name = captionPerson(lines[index]);
    if (date > LAST_CHECKED && !PEOPLE[name]) {
      notice(`${HOUSE} ${date}: ${name} has a ratings table and isn't mapped (PEOPLE, or ORGANISATIONS if not a person)`);
      continue;
    }
    identityFor(name, date);
    tables.push(parsePersonTable(lines, index, end, date, source, notice));
  }
  if (!tables.length) throw new Error(`${date}: no per-person favourability demographic tables parsed`);
  const merged = new Map();
  for (const table of tables) {
    let leader = merged.get(table.name);
    if (!leader) {
      leader = {
        ...identityFor(table.name, date), kind: "current-table", source: table.source,
        total: table.total, dims: {},
      };
      merged.set(table.name, leader);
    } else {
      if (leader.kind !== "current-table" || leader.source.path !== table.source.path) throw new Error(`${date} ${table.name}: invalid table merge`);
      sameCell(leader.total, table.total, `${date} ${table.name} repeated All voters`);
    }
    for (const [dimension, groups] of Object.entries(table.dims)) {
      if (leader.dims[dimension]) throw new Error(`${date} ${table.name}: repeated dimension ${dimension} across tables`);
      leader.dims[dimension] = groups;
    }
  }
  return [...merged.values()];
}

function summaryBySurname() {
  const out = new Map();
  for (const [name, identity] of Object.entries(PEOPLE)) {
    const surname = name.split(" ").at(-1);
    if (out.has(surname)) throw new Error(`duplicate summary surname ${surname}`);
    out.set(surname, { name, identity });
  }
  return out;
}
const SUMMARY_PEOPLE = summaryBySurname();

function addSummaryRows(catalog, report, parseTable5, notice) {
  const parsed = parseTable5(report.text);
  if (parsed.error) {
    if (parsed.leaders) throw new Error(`${report.meta.slug}: partial national summary returned with an error`);
    return;
  }
  for (const [surname, rows] of Object.entries(parsed.leaders)) {
    const person = SUMMARY_PEOPLE.get(surname);
    if (!person) {
      if (report.meta.date <= LAST_CHECKED) throw new Error(`${report.meta.slug}: unmapped national-summary person ${surname}`);
      notice(`${HOUSE} ${report.meta.date}: ${surname} is in the national summary and isn't mapped (PEOPLE)`);
      continue;
    }
    for (const row of rows) {
      const key = `${monthKey(row.label)}|${person.name}`;
      const cell = makeCell(row.nums, `${report.meta.slug} ${row.label} ${person.name}`);
      const record = { key, month: key.slice(0, 7), name: person.name, cell, source: report.source, slug: report.meta.slug, reportDate: report.meta.date };
      const duplicates = catalog.get(key) || [];
      for (const previous of duplicates) sameCell(previous.cell, cell, `${key} national summaries`);
      duplicates.push(record);
      catalog.set(key, duplicates);
    }
  }
}

function exactPoll(canonical, date) {
  const rows = (canonical.polls || []).filter((row) => row.pollster === HOUSE && row.date === date);
  if (rows.length !== 1) throw new Error(`${date}: expected one canonical RedBridge/Accent poll row, found ${rows.length}`);
  return rows[0];
}

function exactMonthPoll(canonical, month) {
  const ratings = (canonical.approval || []).filter((row) => row.firm === HOUSE && row.date.slice(0, 7) === month);
  if (ratings.length !== 1) throw new Error(`${month}: expected one exact-year/month canonical favourability wave, found ${ratings.length}`);
  return { poll: exactPoll(canonical, ratings[0].date), rating: ratings[0] };
}

function envelope(poll, leaders) {
  return {
    house: HOUSE, pollster: HOUSE, date: poll.date, dateStart: poll.dateStart,
    sample: poll.sample, sampleEff: poll.sampleEff ?? null, article: poll.url,
    measure: MEASURE, question: QUESTION, leaders,
  };
}

function canonicalRatingNotes(wave, rating) {
  const slots = { albanese: "alb", hanson: "han" };
  if (rating.oppName) slots[rating.oppName.toLowerCase()] = "opp";
  const notes = [];
  for (const leader of wave.leaders) {
    const slot = slots[leader.leader];
    if (slot && rating[slot] != null && rating[slot] !== leader.total.net) {
      notes.push(`${leader.name}: committed report NET ${leader.total.net}; canonical data/polls.json currently records ${rating[slot]}. The cited report figure is preserved and canonical data is not changed.`);
    }
  }
  return notes;
}

function addWaveNotes(wave, notes) {
  if (notes.length) wave.notes = [...(wave.notes || []), ...notes];
}

function effectiveSample(text, slug) {
  const match = text.match(/effective sample size of ([\d,]+)/i);
  if (!match) throw new Error(`${slug}: effective sample size not found in methodology`);
  return Number(match[1].replace(/,/g, ""));
}

function articleOnlyWave(canonical) {
  const { poll, rating } = exactMonthPoll(canonical, "2026-12");
  if (poll.date !== "2026-12-03") throw new Error(`article-only RedBridge gap moved unexpectedly to ${poll.date}`);
  const people = [
    ["Anthony Albanese", rating.alb],
    [rating.oppName === "Taylor" ? "Angus Taylor" : null, rating.opp],
    ["Pauline Hanson", rating.han],
  ];
  const leaders = people.map(([name, net]) => {
    if (!name || !Number.isInteger(net)) throw new Error(`2026-12-03 ${name}: article-only NET missing or opposition identity changed`);
    return {
      ...identityFor(name, poll.date), kind: "current-table",
      source: { kind: "article", path: "data/polls.json", url: poll.url },
      total: { net }, dims: {},
      notes: ["Article-only national NET; the raw response columns and demographic tables are not present in the committed evidence."],
    };
  });
  const wave = envelope(poll, leaders);
  addWaveNotes(wave, canonicalRatingNotes(wave, rating));
  addWaveNotes(wave, ["December 2026 is an article-only no-subgroup gap. Only national NET favourability is recorded; dims stay empty."]);
  return wave;
}

function assertInventory(waves) {
  const checked = waves.filter((wave) => wave.date <= LAST_CHECKED);
  const full = checked.filter((wave) => wave.leaders.some((leader) => Object.keys(leader.dims).length));
  const current = checked.flatMap((wave) => wave.leaders).filter((leader) => leader.kind === "current-table" && leader.source.kind === "pdf");
  const subgroup = current.reduce((sum, leader) => sum + Object.values(leader.dims).reduce((n, groups) => n + Object.keys(groups).length, 0), 0);
  const people = new Set(checked.flatMap((wave) => wave.leaders.map((leader) => leader.leader)));
  // at least: December 2026's own report could still come
  if (full.length < 11 || current.length < 89 || subgroup < 2483 || people.size < 28) {
    throw new Error(`RedBridge inventory changed: ${full.length} full waves, ${current.length} full people, ${subgroup} subgroup cells, ${people.size} people`);
  }
}

export function buildWavesFromCorpus(reports, canonical, parseTable5, notice = () => {}) {
  const waves = [];
  const summaries = new Map();
  const currentKeys = new Set();
  const reportsByDate = new Map();
  const waveMonths = new Map();

  for (const report of reports) {
    const { meta, text, source } = report;
    const poll = exactPoll(canonical, meta.date);
    const rating = (canonical.approval || []).find((row) => row.firm === HOUSE && row.date === meta.date);
    if (!rating) throw new Error(`${meta.date}: exact canonical favourability row missing`);
    // a new poll's effective sample can be stamped on its row a little after the report is read
    const effectivePending = meta.date > LAST_CHECKED && poll.sampleEff == null;
    if (poll.dateStart !== meta.dateStart || poll.sample !== meta.sample || (!effectivePending && poll.sampleEff !== effectiveSample(text, meta.slug))) {
      throw new Error(`${meta.slug}: report fieldwork/sample metadata disagrees with canonical poll row`);
    }
    const leaders = parseReportPeople(text, { date: meta.date, source, notice });
    const wave = envelope(poll, leaders);
    if (effectivePending) wave.sampleEff = effectiveSample(text, meta.slug);
    addWaveNotes(wave, canonicalRatingNotes(wave, rating));
    if (meta.date === "2025-11-13") addWaveNotes(wave, ["Each person's two November 2025 tables contribute disjoint dimensions; their repeated All voters rows matched exactly before merging."]);
    const reportMonth = meta.label ? monthKey(meta.label) : meta.dateStart.slice(0, 7);
    waves.push(wave);
    reportsByDate.set(meta.date, wave);
    waveMonths.set(meta.date, reportMonth);
    for (const leader of leaders) currentKeys.add(`${reportMonth}|${leader.name}`);
    addSummaryRows(summaries, report, parseTable5, notice);
  }
  // December 2026 came from the AFR article alone; the report, if it is ever published, replaces it
  if (!reportsByDate.has("2026-12-03")) {
    const wave = articleOnlyWave(canonical);
    waves.push(wave);
    reportsByDate.set(wave.date, wave);
  }

  // Every summary duplicate of a current table is a deterministic cross-check.
  for (const wave of waves) for (const leader of wave.leaders) {
    const key = `${waveMonths.get(wave.date)}|${leader.name}`;
    const printed = summaries.get(key) || [];
    if (wave.date === "2026-11-06" && leader.leader === "hanson") {
      if (Object.values(leader.dims).some((groups) => Object.values(groups).some((cell) => "notHeard" in cell))) {
        throw new Error("November 2026 Hanson subgroup notHeard must remain absent");
      }
      if ("notHeard" in leader.total) throw new Error("November 2026 Hanson demographic total unexpectedly already has notHeard");
      const exact = printed.filter((summary) => summary.slug === wave.leaders[0].source.path.split("/").at(-1).replace(/\.txt$/, ""));
      if (exact.length !== 1) throw new Error("November 2026 Hanson exact-wave national summary missing");
      leader.total = makeCell([
        leader.total.veryFav, leader.total.mostlyFav, leader.total.neither, leader.total.mostlyUnfav,
        leader.total.veryUnfav, leader.total.notSure, exact[0].cell.notHeard, leader.total.net,
      ], "November 2026 Hanson completed national total");
      leader.notes = ["The demographic table omits 'I have not heard of them'. National notHeard is completed from this wave's exact Table 5 national summary; every subgroup notHeard stays absent."];
    }
    for (const summary of printed) {
      // one of the two tables can leave out "I have not heard of them", as November 2026's did for Hanson
      const shared = wave.date > LAST_CHECKED ? Object.keys(summary.cell).filter((k) => k in leader.total) : null;
      const only = (cell) => (shared ? Object.fromEntries(shared.map((k) => [k, cell[k]])) : cell);
      sameCell(only(leader.total), only(summary.cell), `${key} demographic All voters versus national summary`);
    }
  }

  // a new report must rate the three leaders the site follows, by group
  for (const wave of waves.filter((w) => w.date > LAST_CHECKED)) {
    const row = (canonical.approval || []).find((r) => r.firm === HOUSE && r.date === wave.date);
    for (const id of ["albanese", "hanson", row.oppName?.toLowerCase()].filter(Boolean)) {
      if (!wave.leaders.some((l) => l.leader === id)) notice(`${HOUSE} ${wave.date}: the report has no table by group for ${id}`, { waiting: true });
    }
  }

  const missing = [...summaries.entries()].filter(([key]) => !currentKeys.has(key));
  for (const [key, records] of missing) {
    const { month, name } = records[0];
    // A report published after those checked also prints history: a month filed
    // from an article alone gains nothing by group, so its rows are only compared.
    const late = Math.max(...records.map((x) => Date.parse(x.reportDate))) > Date.parse(LAST_CHECKED);
    if (!(month === "2026-03" || (month === "2026-05" && name === "Mark Butler"))) {
      if (!late) throw new Error(`unexpected national-only summary record ${key}`);
      const rows = (canonical.approval || []).filter((row) => row.firm === HOUSE && row.date.slice(0, 7) === month);
      const known = rows.length === 1 ? reportsByDate.get(rows[0].date)?.leaders.find((l) => l.name === name) : null;
      if (known && known.total.net !== records[0].cell.net) throw new Error(`${key}: a later report prints ${records[0].cell.net} net and ${known.total.net} is on file`);
      continue;
    }
    const { poll, rating } = exactMonthPoll(canonical, month);
    let wave = reportsByDate.get(poll.date);
    if (!wave) {
      wave = envelope(poll, []);
      reportsByDate.set(poll.date, wave);
      waves.push(wave);
    }
    if (wave.leaders.some((leader) => leader.name === name)) throw new Error(`${key}: duplicate leader after later-summary merge`);
    wave.leaders.push({
      ...identityFor(name, poll.date), kind: "later-summary", source: records[0].source,
      total: records[0].cell, dims: {},
      notes: [`National-only history row first committed in ${records[0].slug}; no per-person demographic table exists for this person at this wave.`],
    });
    addWaveNotes(wave, canonicalRatingNotes(wave, rating));
    if (month === "2026-03") addWaveNotes(wave, ["March 2026 national figures are later-summary history only. No demographic tables are invented for this wave; the distinct 19 March deep-dive is not substituted for the 27 March tracker."]);
  }

  const march = reportsByDate.get("2026-03-27");
  if (!march || march.leaders.length !== 5 || march.leaders.some((leader) => leader.kind !== "later-summary" || Object.keys(leader.dims).length)) {
    throw new Error("March 2026 five-person national-only history roster changed");
  }
  const may = reportsByDate.get("2026-05-28");
  const butler = may?.leaders.find((leader) => leader.leader === "butler");
  if (!butler || butler.kind !== "later-summary" || Object.keys(butler.dims).length) throw new Error("May 2026 Butler national-only history record missing");

  waves.sort((a, b) => a.date.localeCompare(b.date));
  assertInventory(waves);
  return waves;
}

function committedReports() {
  return fs.readdirSync(REPORT_DIRECTORY).filter((name) => name.endsWith("-federal-poll.txt")).sort().map((name) => {
    const slug = name.slice(0, -4);
    const text = fs.readFileSync(path.join(REPORT_DIRECTORY, name), "utf8");
    const meta = JSON.parse(fs.readFileSync(path.join(REPORT_DIRECTORY, `${slug}.json`), "utf8"));
    return {
      text, meta,
      source: { kind: "pdf", path: `${SOURCE_DIRECTORY}/${name}`, url: meta.pdfUrl },
    };
  });
}

export async function buildWaves({ notice } = {}) {
  // The shared extractor executes its live CLI unless its documented library
  // guard is set. Only its deterministic parseTable5 reader is imported.
  const previous = process.env.RB_LIB;
  process.env.RB_LIB = "1";
  let parseTable5;
  try {
    ({ parseTable5 } = await import("./extract-redbridge.mjs"));
  } finally {
    if (previous === undefined) delete process.env.RB_LIB;
    else process.env.RB_LIB = previous;
  }
  const canonical = JSON.parse(fs.readFileSync(POLLS_PATH, "utf8"));
  return buildWavesFromCorpus(committedReports(), canonical, parseTable5, notice);
}

/* ---- who would make the better prime minister, by group --------------------
   Every report prints it in one table or two, under "Preferred Prime Minister, by …". The columns are the numbered
   answers of the question above it, and the All voters row has to be the site's own figure for the poll. */
export const PREFERRED_QUESTION = "Of the following, who would make the better Prime Minister?";
const PREFERRED_CAPTION = /^\f?\s*Table \d+: Preferred Prime Minister, by /;
const PREFERRED_ANSWERS = { "About the same": "same", Neither: "none", "None of these": "none", "Not sure": "notSure" };
export function parsePreferred(text, { date, notice = () => {} }) {
  const lines = text.split(/\r?\n/), where = `${HOUSE} ${date} preferred prime minister`;
  const starts = lines.flatMap((line, i) => (PREFERRED_CAPTION.test(line) ? [i] : []));
  if (!starts.length) return null;
  const asked = lines.findIndex((line) => line.trim() === PREFERRED_QUESTION);
  if (asked < 0 || asked > starts[0]) throw new Error(`${where}: the question's wording changed`);
  const answers = lines.slice(asked, starts[0]).flatMap((line) => /^\s+\d\.\s+(\S.*?)\s*$/.exec(line)?.[1] ?? []);
  const people = answers.filter((a) => PEOPLE[a]), keys = answers.map((a) => PEOPLE[a]?.leader ?? PREFERRED_ANSWERS[a]);
  if (people.length < 2 || keys.some((k) => !k) || new Set(keys).size !== keys.length) throw new Error(`${where}: its answers are now ${answers.join(", ")}`);
  let total = null;
  const dims = {};
  for (const start of starts) {
    let end = start + 1, dimension = null, all = null;
    while (end < lines.length && !/^\f?\s*(Table|Figure) \d+:/.test(lines[end]) && !/^\f?\s*Question text/.test(lines[end])) end++;
    for (const original of lines.slice(start, end)) {
      const line = original.replace(/^\f/, "").trim();
      if (DIMENSIONS.has(line)) { dimension = line; continue; }
      const match = /^(.*?)\s+(\d+(?:\s+\d+)+)$/.exec(line);
      if (!match || /^Table \d+/.test(line)) continue;
      let label = match[1].trim();
      const numbers = match[2].split(/\s+/).map(Number);
      while (numbers.length > keys.length) label += ` ${numbers.shift()}`;   // "Less than year 12"
      if (numbers.length !== keys.length) throw new Error(`${where} ${label}: ${numbers.length} figures for ${keys.length} answers`);
      const sum = numbers.reduce((a, b) => a + b, 0);
      if (Math.abs(sum - 100) > 3) throw new Error(`${where} ${label}: answers add to ${sum}`);
      const cell = Object.fromEntries(keys.map((k, i) => [k, numbers[i]]));
      if (label === "All voters") { if (all) throw new Error(`${where}: two All voters rows in a table`); all = cell; continue; }
      if (["Women", "Men"].includes(label)) dimension = "Gender";
      if (!all || !dimension) throw new Error(`${where} ${label}: no heading above it`);
      if (!KNOWN_GROUPS[dimension].includes(label)) {
        if (date <= LAST_CHECKED) throw new Error(`${where}: ${dimension}/${label} isn't a group`);
        notice(`${HOUSE} ${date}: "${label}", printed after ${dimension}, is a group no earlier report had, and is left out`);
        continue;
      }
      if ((dims[dimension] ??= {})[label]) throw new Error(`${where}: ${dimension}/${label} twice`);
      dims[dimension][label] = cell;
    }
    if (!all) throw new Error(`${where}: no All voters row`);
    if (total) sameCell(total, all, `${where} All voters`); else total = all;
  }
  if (!Object.keys(dims).length) throw new Error(`${where}: no groups read`);
  return { options: people.map((name) => identityFor(name, date)), total, dims };
}

export function preferredWaves({ notice, reports = committedReports(), canonical = JSON.parse(fs.readFileSync(POLLS_PATH, "utf8")) } = {}) {
  return reports.flatMap(({ text, meta, source }) => {
    const table = parsePreferred(text, { date: meta.date, notice });
    if (!table) return [];
    const poll = exactPoll(canonical, meta.date), row = (canonical.ppm || []).find((r) => r.firm === HOUSE && r.date === meta.date);
    if (!row) throw new Error(`${HOUSE} ${meta.date}: data/polls.json has no preferred prime minister figure to hold the table to`);
    for (const [key, figure] of [["albanese", row.alb], [row.oppName?.toLowerCase(), row.opp], ["hanson", row.han]])
      if (figure != null && table.total[key] !== figure) throw new Error(`${HOUSE} ${meta.date}: ${key} is ${table.total[key]} in the preferred prime minister table and ${figure} on the site`);
    return [{ house: HOUSE, pollster: HOUSE, date: poll.date, dateStart: poll.dateStart, sample: poll.sample, sampleEff: poll.sampleEff ?? effectiveSample(text, meta.slug), article: poll.url,
      measure: "better-pm", question: PREFERRED_QUESTION, source, ...table }];
  }).sort((a, b) => a.date.localeCompare(b.date));
}
