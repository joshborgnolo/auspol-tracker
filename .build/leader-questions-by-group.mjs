#!/usr/bin/env node
/* Two stores of leader questions by group of voters, other than the ratings
   themselves (those are .build/leader-rating-subgroups.mjs):

     data/preferred-pm-subgroups.json      who would make the better prime minister
     data/leader-question-subgroups.json   what the leaders are like, who should
                                           lead a party, and the like

   Every reading keeps its own question, options, sample and source. A contest
   of two is not a contest of three, "better" is not "ranked first", and
   nothing here pools them. Everything is read from files in the repo:

     Resolve      data/resolve-political-monitor.csv
     Newspoll     .build/newspoll-quarterly-src/ (each quarterly PDF's text,
                  tables-<date>.txt, and each quarter's ranked charts,
                  ranked-<date>.json)
     DemosAU      its trends page and each poll's own interactive
     Freshwater   its workbooks
     RedBridge    its reports' text, .build/redbridge-src/
     Nielsen, Essential's archive, Newspoll to 2025    .build/leader-subgroups-src/
     Essential    data/essential-report.csv

   A new poll joins by itself once an updater has saved its tables; how the
   stores take it in, and what stops them, is leader-store-merge.mjs's.

   Usage: node .build/leader-questions-by-group.mjs [--check] [--accept] */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeAtomic } from "./extract-common.mjs";
import { steady } from "./steady-json.mjs";
import { mergeHouses } from "./leader-store-merge.mjs";
import { LAST_ERA_END, parseResolveCsv, leadersAt } from "./leader-subgroups-resolve.mjs";
import { parseEssentialCsv } from "./leader-subgroups-essential.mjs";
import { PDF_GROUPS } from "./extract-newspoll-quarterly.mjs";
import { loadInteractive, loadTrends } from "./demosau-trends.mjs";
import { interactiveRows, TRENDS_PATH } from "./leader-subgroups-demosau.mjs";
import { TRENDS_URL } from "./demosau-trends.mjs";
import { preferredWaves as redbridgePreferred } from "./leader-subgroups-redbridge.mjs";
import { preferredPmWaves as freshwaterPreferred } from "./leader-subgroups-freshwater.mjs";
import { essentialArchivePreferredWaves, newspollPastPreferredWaves, nielsenPreferredWaves } from "./leader-subgroups-past.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const LIB_MODE = !process.argv[1] || path.resolve(process.argv[1]) !== fileURLToPath(import.meta.url);

const PEOPLE = {
  albanese: ["Anthony Albanese", "Prime Minister"], morrison: ["Scott Morrison", "Prime Minister"], dutton: ["Peter Dutton", "Leader of the Opposition"],
  ley: ["Sussan Ley", "Leader of the Opposition"], taylor: ["Angus Taylor", "Leader of the Opposition"], hanson: ["Pauline Hanson", "Leader of One Nation"],
};
const who = (id, role) => ({ leader: id, name: PEOPLE[id][0], roleAtWave: role ?? PEOPLE[id][1] });
const idOf = (name) => { const hit = Object.entries(PEOPLE).find(([, [n]]) => n === name); if (!hit) throw new Error(`unknown leader ${name}`); return hit[0]; };

/* one table: the answers of every group come to 100, within rounding */
function checked(table, where, slack = 1.05) {
  const cells = [["total", table.total], ...Object.entries(table.dims).flatMap(([d, gs]) => Object.entries(gs).map(([g, c]) => [`${d}/${g}`, c]))];
  for (const [g, cell] of cells) {
    const values = Object.values(cell ?? {}).filter((v) => v != null);
    if (!values.length || values.some((v) => !Number.isFinite(v) || v < 0 || v > 100)) throw new Error(`${where} ${g}: not percentages`);
    const sum = values.reduce((a, b) => a + b, 0);
    if (Math.abs(sum - 100) > slack) throw new Error(`${where} ${g}: answers add to ${sum}`);
  }
  return table;
}

/* ---- Resolve: monthly, two names until May 2026 and three since ----------- */
export function resolvePreferred(rows = parseResolveCsv(read("data/resolve-political-monitor.csv")), approval = null) {
  const byDate = new Map();
  for (const r of rows) {
    if (r.dataset !== "preferred_pm") continue;
    if (!byDate.has(r.date)) byDate.set(r.date, []);
    byDate.get(r.date).push(r);
  }
  return [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([date, own]) => {
    const where = `Resolve ${date} preferred PM`, holders = Object.values(leadersAt(date, approval));
    const pm = holders.find((h) => h.roleAtWave === "Prime Minister").leader, opp = holders.find((h) => h.leader !== pm).leader;
    const total = {}, dims = { region: {}, age: {}, gender: {} };
    for (const r of own) {
      const value = Number(r.value_pct);
      if (r.answer === "answerThird") { if (value !== 0) throw new Error(`${where}: an unnamed third answer has ${value}`); continue; }
      // the export carries a stray "QLD" among the genders, always nought
      if (r.dimension === "gender" && r.key === "QLD") { if (value !== 0) throw new Error(`${where}: gender/QLD now has figures`); continue; }
      const key = r.answer === "Undecided" ? "undecided" : idOf(r.answer);
      const cell = r.key === "National" ? total : (dims[r.dimension][r.key] ??= {});
      if (cell[key] != null && Math.round(cell[key]) !== Math.round(value)) throw new Error(`${where} ${r.key} ${key}: ${cell[key]} and ${value}`);
      if (cell[key] == null || r.dimension === "region") cell[key] = value;
    }
    const names = Object.keys(total).filter((k) => k !== "undecided");
    // a poll nobody has checked by hand may ask about two or three, but always the two leaders
    const want = (date > LAST_ERA_END ? names.includes("hanson") : date >= "2026-06-01") ? [pm, opp, "hanson"] : [pm, opp];
    if ([...names].sort().join() !== [...want].sort().join()) throw new Error(`${where}: names ${names}, expected ${want}`);
    const order = (c) => Object.fromEntries([...want, "undecided"].map((k) => { if (!Number.isFinite(c[k])) throw new Error(`${where}: no ${k}`); return [k, c[k]]; }));
    const table = { total: order(total), dims: Object.fromEntries(Object.entries(dims).map(([d, gs]) => [d, Object.fromEntries(Object.entries(gs).map(([g, c]) => [g, order(c)]))])) };
    return { house: "Resolve", pollster: "Resolve", date, dateStart: null, sample: null, sampleEff: null, article: null, measure: "preferred-pm", question: "Preferred prime minister",
      options: want.map((id) => who(id, id === opp ? "Leader of the Opposition" : id === pm ? "Prime Minister" : undefined)), source: { kind: "csv", path: "data/resolve-political-monitor.csv", dataset: "preferred_pm" }, ...checked(table, where) };
  });
}

/* ---- Newspoll's quarterly tables ------------------------------------------ */
const FLAT = PDF_GROUPS.flatMap(([dim, groups]) => groups.map((g) => [dim, g]));
export function newspollBetterPm(text, base) {
  return [...text.matchAll(/^BETTER PRIME MINISTER(?: ([A-Za-z]+) vs ([A-Za-z]+))?(?: \(([^)]+)\))?[ \t]*$/gm)].map((m) => {
    const block = text.slice(m.index + m[0].length).split(/^BETTER PRIME MINISTER|^These surveys/m)[0];
    // with one contest the heading doesn't name it, and the rows do
    const labels = m[1] ? [m[1], m[2]] : [...block.matchAll(/^([A-Z][a-z]+)\s+(?:\d+\s+){20}/gm)].map((r) => r[1]).slice(0, 2);
    const names = labels.map((n) => { const hit = Object.entries(PEOPLE).find(([, [full]]) => full.endsWith(` ${n}`)); if (!hit) throw new Error(`Newspoll: unknown name ${n}`); return hit[0]; });
    const rows = [...labels, "Uncommitted"].map((label) => {
      const line = new RegExp(`^${label}\\s+([\\d ]+)$`, "m").exec(block);
      const v = line?.[1].trim().split(/\s+/).map(Number);
      if (v?.length !== FLAT.length + 1) throw new Error(`Newspoll ${base.date} better PM: ${label} has ${v?.length} figures`);
      return v;
    });
    const question = /Question:\s*([^\n]+)/.exec(block)?.[1].trim();
    if (question !== "Who do you think would make the better prime minister?") throw new Error(`Newspoll ${base.date}: question is now ${question}`);
    const keys = [...names, "uncommitted"], cell = (i) => Object.fromEntries(keys.map((k, j) => [k, rows[j][i]])), dims = {};
    FLAT.forEach(([dim, g], i) => { (dims[dim] ??= {})[g] = cell(i + 1); });
    return { ...base, measure: "better-pm", question, options: names.map((id) => who(id)), ...(m[3] ? { basisNote: m[3] } : {}), ...checked({ total: cell(0), dims }, `Newspoll ${base.date} ${labels.join(" v ")}`) };
  });
}
const SHEETS = { State: "state", Sex: "gender", Age: "age", Education: "education", "Household Income": "income", "Working Status": "working", "Language at home": "language", Religion: "religion", Housing: "housing" };
const NP_LABEL = { VIC: "Vic", QLD: "Qld", Male: "Men", Female: "Women", "TAFE / College": "TAFE", "<$50k": "Under $50k", "$50k - $99k": "$50–99k", "$100k - $149k": "$100–149k", "Other / Not working": "Other", "Speak other language": "Other language" };
export function newspollRanked(capture, base) {
  return [["ranked1st", "ranked-first-pm"], ["twoPmp", "two-candidate-preferred-pm"]].filter(([key]) => capture[key]).map(([key, measure]) => {
    const chart = capture[key], total = {}, dims = {};
    let options = null;
    for (const [sheet, { cols, ...people }] of Object.entries(chart.sheets)) {
      const dim = SHEETS[sheet];
      if (!dim) throw new Error(`Newspoll ${base.date}: unknown sheet ${sheet}`);
      options ??= Object.keys(people).map(idOf);
      cols.forEach((col, i) => {
        const cell = Object.fromEntries(Object.entries(people).map(([n, v]) => [idOf(n), v[i]]));
        if (col === "All") Object.assign(total, cell);
        else (dims[dim] ??= {})[(NP_LABEL[col] ?? col).replace(/^(\d+)-(\d+)$/, "$1–$2")] = cell;
      });
    }
    return { ...base, measure, question: chart.question, options: options.map((id) => who(id)), source: { kind: "infogram", url: chart.url, path: base.source.path }, ...checked({ total, dims }, `Newspoll ${base.date} ${measure}`) };
  });
}
export function newspollPreferred() {
  const polls = JSON.parse(read("data/polls.json")).polls;
  const base = (date, source) => {
    const p = polls.find((q) => q.pollster === "Newspoll (pooled)" && q.date === date);
    if (!p) throw new Error(`Newspoll: no quarterly poll on ${date}`);
    return { house: "Newspoll", pollster: "Newspoll (pooled)", date, dateStart: p.dateStart ?? null, sample: p.sample ?? null, sampleEff: null, article: p.url ?? null, source };
  };
  const dir = ".build/newspoll-quarterly-src/", files = fs.readdirSync(path.join(ROOT, dir)).sort();
  const dated = (re) => files.flatMap((file) => { const date = re.exec(file)?.[1]; return date ? [[date, dir + file]] : []; });
  return [
    ...dated(/^tables-(\d{4}-\d\d-\d\d)\.txt$/).flatMap(([date, file]) => newspollBetterPm(read(file), base(date, { kind: "pdf", path: file }))),
    ...dated(/^ranked-(\d{4}-\d\d-\d\d)\.json$/).flatMap(([date, file]) => newspollRanked(JSON.parse(read(file)), base(date, { path: file }))),
  ];
}

/* ---- DemosAU -------------------------------------------------------------- */
const ASK = "Who is your preferred Prime Minister?", ASK_TWO = "Out of these options, who is your preferred Prime Minister?";
const groupDims = (cells, meta, where) => {
  const dims = {};
  for (const [gid, cell] of Object.entries(cells)) {
    if (gid === "total") continue;
    const g = meta.find((m) => m.group === gid);
    if (!g) throw new Error(`${where}: unknown group ${gid}`);
    (dims[g.dim ?? g.dimension] ??= {})[g.label] = cell;
  }
  return dims;
};
const interactiveSource = (row) => ({ kind: "interactive", path: `.build/demosau-src/${path.basename(new URL(row.releaseUrl).pathname, ".html")}.interactive.json`, url: row.releaseUrl });
const sitePolls = () => JSON.parse(read("data/polls.json")).polls;
/* the rest stand in for the committed copies in the tests */
export async function demosauPreferred(notice = () => {}, { trends: given = null, polls: rows = sitePolls(), interactive = loadInteractive } = {}) {
  const trends = given ?? await loadTrends();
  const polls = rows.filter((p) => p.pollster === "DemosAU");
  const out = [];
  const add = (poll, measure, opp, values, meta, source, question) => {
    const where = `DemosAU ${poll.date} ${measure}`;
    const rename = (v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k === "opp" ? opp : k === "dk" ? "dontKnow" : k, x]));
    const order = (v) => { const r = rename(v); return Object.fromEntries(["albanese", opp, "hanson", "dontKnow"].filter((k) => k in r).map((k) => [k, r[k]])); };
    const cells = Object.fromEntries(Object.entries(values).map(([g, v]) => [g, order(v)]));
    out.push({ house: "DemosAU", pollster: "DemosAU", date: poll.date, dateStart: poll.dateStart, sample: poll.sample, sampleEff: poll.sampleEff, article: poll.url, measure, question,
      options: Object.keys(cells.total).filter((k) => k !== "dontKnow").map((id) => who(id)), source, ...checked({ total: cells.total, dims: groupDims(cells, meta, where) }, where) });
  };
  const src = { kind: "trends", path: TRENDS_PATH, url: TRENDS_URL };
  const own = interactiveRows(polls);
  for (const wave of trends.polls) {
    if (own.some((p) => p.date === wave.end)) continue;   // its interactive has the fuller table
    const poll = polls.find((p) => p.date === wave.end), opp = idOf(wave.opp), current = trends.oct?.meta?.poll === wave.poll;
    if (!poll) { notice(`DemosAU ${wave.end}: on the trends page, and not yet a poll on the site`, { waiting: true }); continue; }
    for (const measure of ["three", "h2h_opp", "h2h_hanson"]) {
      const cells = {};
      for (const r of trends.ppm.filter((q) => q.poll === wave.poll && q.measure === measure)) (cells.total ??= {})[r.person] = r.pct;
      if (!cells.total) continue;
      if (measure === "three") for (const r of trends.trend_groups.ppm.filter((q) => q.poll === wave.poll)) (cells[r.group] ??= {})[r.person] = r.pct;
      if (current) for (const r of trends.oct.results.filter((q) => q.q === (measure === "three" ? "ppm" : measure))) {
        const { group, values } = r;
        for (const [k, v] of Object.entries(cells[group] ?? {})) if (values[k] !== v) throw new Error(`DemosAU ${wave.end} ${measure} ${group} ${k}: ${v} and ${values[k]}`);
        cells[group] = values;
      }
      // the trends page has the pairs by group for its current poll alone: the others' are national figures, on file in polls.json
      if (Object.keys(cells).length === 1) continue;
      add(poll, measure === "three" ? "preferred-pm" : "preferred-pm-of-two", opp, cells, current ? trends.oct.groups : trends.trend_groups.groups, src, measure === "three" ? ASK : ASK_TWO);
    }
  }
  const keyOf = (label) => (/Don.t know/.test(label) ? "dk" : idOf(label.replace(/ \(.*/, "")));
  for (const row of own) {
    const { data } = await interactive(row.releaseUrl);
    for (const q of data.questions.filter((x) => x.question === "ppm" || /^h2h_/.test(x.question))) {
      const three = q.question === "ppm", where = `DemosAU ${row.date} ${q.question}`;
      if (q.wording !== (three ? ASK : ASK_TWO)) throw new Error(`${where}: wording changed`);
      const keys = data.options.filter((o) => o.question === q.question).sort((a, b) => a.pos - b.pos).map((o) => keyOf(o.option));
      if (!keys.includes("albanese") || keys.filter((k) => k !== "dk").length < 2) throw new Error(`${where}: a choice of ${keys}`);
      const cells = Object.fromEntries(Object.entries(data.results[q.question]).map(([g, v]) => [g, Object.fromEntries(keys.map((k, i) => [k, v[i]]))]));
      add(row, three ? "preferred-pm" : "preferred-pm-of-two", keys.find((k) => !["albanese", "hanson", "dk"].includes(k)), cells, data.groups, interactiveSource(row), q.wording);
    }
  }
  return out;
}

/* ---- the leaders' qualities, party leaders and the like ------------------- */
export async function demosauQualities(notice = () => {}, { polls = sitePolls(), interactive = loadInteractive } = {}) {
  const out = [];
  for (const poll of interactiveRows(polls)) {
    const { data } = await interactive(poll.releaseUrl);
    for (const q of data.questions.filter((x) => PEOPLE[x.battery])) {
      const where = `DemosAU ${poll.date} ${q.question}`;
      if (q.wording !== `Do you agree or disagree with the following descriptions of ${PEOPLE[q.battery][0]}?`) throw new Error(`${where}: wording changed`);
      const keys = data.options.filter((o) => o.question === q.question).sort((a, b) => a.pos - b.pos).map((o) => o.option);
      if (keys.join("|") !== "Agree|Don’t know|Disagree") throw new Error(`${where}: answers are ${keys}`);
      const cells = Object.fromEntries(Object.entries(data.results[q.question]).map(([g, v]) => [g, { agree: v[0], dontKnow: v[1], disagree: v[2] }]));
      out.push({ house: "DemosAU", date: poll.date, dateStart: poll.dateStart, sample: data.bases.find((b) => b.question === q.question && b.group === "total")?.n ?? poll.sample, article: poll.url, topic: "quality", about: q.battery, item: q.title,
        question: q.wording, source: interactiveSource(poll), ...checked({ total: cells.total, dims: groupDims(cells, data.groups, where) }, where) });
    }
    const unread = data.questions.filter((x) => /Descriptions of|descriptions of/.test(x.wording || "") && !PEOPLE[x.battery]);
    if (unread.length) notice(`DemosAU ${poll.date}: ${[...new Set(unread.map((x) => x.battery))]}'s qualities are asked about, and that person isn't mapped`);
  }
  return out;
}

const ESSENTIAL = [
  ["quality", "albanese", "leadership_attributes_anthony_albanese"], ["quality", "dutton", "leadership_attributes_peter_dutton"], ["quality", "morrison", "leadership_attributes_scott_morrison"],
  ["preferred-party-leader", null, "preferred_liberal_party_leader"], ["preferred-party-leader", null, "preferred_coalition_party_leader"],
  ["effect-on-vote", "taylor", "angus_taylor_impact"], ["effect-on-vote", "dutton", "effect_of_peter_dutton_leadership_on_voting_intention"],
  ["confidence-with-trump", "albanese", "confidence_in_albanese_to_work_with_trump"], ["best-pm-in-history", null, "best_prime_minister"], ["favourability", "trump", "donald_trump_favourability"],
];
const ESSENTIAL_CHECKED = "2026-12-16";
const GROUP_VISUAL = { Gender: "gender", Age: "age", "Voting intention": "voting_intention", "Previous vote": "previous_vote", "2022 Vote": "vote_2022" };
const GROUP_NAME = /^(Male|Female|18-34|35-54|55\+|Labor|TOTAL: Coalition|Coalition|Greens|One Nation|TOTAL: Minor parties\/Independents|TOTAL: Other|Independent or [Oo]ther [Pp]arty|Undecided)$/;
export function essentialQuestions(rows = parseEssentialCsv(read("data/essential-report.csv")), reports = JSON.parse(read(".build/essential-src/report-index.json")), notice = () => {}) {
  const out = [], sets = [...ESSENTIAL];
  // leader questions Essential has asked since the list above was checked
  for (const dataset of [...new Set(rows.filter((r) => r.date > ESSENTIAL_CHECKED && GROUP_VISUAL[r.visual]).map((r) => r.dataset))]) {
    if (sets.some(([, , d]) => d === dataset)) continue;
    const surname = /^leadership_attributes_(?:[a-z]+_)?([a-z]+)$/.exec(dataset)?.[1];
    if (surname && PEOPLE[surname]) sets.push(["quality", surname, dataset]);
    else if (/^leadership_attributes|^preferred_.*(leader|prime_minister)|(albanese|taylor|hanson)_impact$|^effect_of_.*leadership|^leaders?_favourability/.test(dataset)) notice(`Essential's "${dataset}" has figures by group and isn't mapped (ESSENTIAL in leader-questions-by-group.mjs)`);
  }
  for (const [topic, about, dataset] of sets) {
    const own = rows.filter((r) => r.dataset === dataset), dates = [...new Set(own.filter((r) => GROUP_VISUAL[r.visual]).map((r) => r.date))].sort();
    if (!dates.length) throw new Error(`Essential ${dataset}: no figures by group`);
    for (const date of dates) {
      const items = new Map(), where = `Essential ${date} ${dataset}`;
      const put = (item, place, answer, value) => {
        if (value === "" || !Number.isFinite(+value) || +value < 0 || +value > 100) throw new Error(`${where} ${item}: ${value}`);
        if (!items.has(item)) items.set(item, { total: {}, dims: {} });
        const cell = place ? ((items.get(item).dims[place[0]] ??= {})[place[1]] ??= {}) : items.get(item).total;
        if (answer in cell && cell[answer] !== +value) throw new Error(`${where} ${item} ${place} ${answer}: twice`);
        cell[answer] = +value;
      };
      let question = null;
      for (const r of own.filter((q) => q.date === date)) {
        const dim = GROUP_VISUAL[r.visual], quality = topic === "quality";
        if (dim) {
          const [group, label] = GROUP_NAME.test(r.answer) ? [r.answer, r.key] : [r.key, r.answer];
          if (!GROUP_NAME.test(group)) throw new Error(`${where}: neither ${r.answer} nor ${r.key} is a group`);
          put(quality ? label : "", [dim, group], quality ? "yes" : label, r.value_pct);
        } else if (/^(Overall|\d+ \w+ 22)$/.test(r.visual)) {
          question ??= r.question;
          if (quality) put(r.key, null, r.answer.toLowerCase(), r.value_pct);
          else if (topic === "best-pm-in-history") put("", null, `${r.key}: ${r.answer}`, r.value_pct);
          else put("", null, r.key && !/^(Overall|Total|Total Australia)$/.test(r.key) ? r.key : r.answer, r.value_pct);
        }
      }
      for (const [item, table] of items) {
        if (!Object.keys(table.dims).length) continue;
        out.push({ house: "Essential", date, dateStart: null, sample: null, article: reports[date] ?? null, topic, about, ...(item ? { item } : {}), question: question ?? own.find((r) => r.date === date).question,
          source: { kind: "csv", path: "data/essential-report.csv", dataset }, total: Object.keys(table.total).length ? table.total : null, dims: table.dims });
      }
    }
  }
  return out;
}

/* ---- the two files -------------------------------------------------------- */
const HOUSES = ["Resolve", "Newspoll", "DemosAU", "Freshwater Strategy", "RedBridge/Accent", "Essential", "Nielsen"];
const groupsIn = (w) => Object.values(w.dims).reduce((n, g) => n + Object.keys(g).length, 0);
const summary = (waves) => HOUSES.filter((h) => waves.some((w) => w.house === h)).map((house) => {
  const own = waves.filter((w) => w.house === house), dates = own.map((w) => w.date).sort();
  return { house, questions: own.length, groupReadings: own.reduce((n, w) => n + groupsIn(w), 0), firstDate: dates[0], lastDate: dates.at(-1) };
});
export const preferredId = (w) => [w.house, w.date, w.measure, w.options.map((o) => o.leader).join("+"), ...(w.house === "Essential" ? [Object.keys(w.dims).join("+")] : [])].join("|");
export const questionId = (w) => [w.house, w.date, w.source.dataset ?? w.about, w.item ?? ""].join("|");
const sorted = (waves, id) => [...waves].sort((a, b) => HOUSES.indexOf(a.house) - HOUSES.indexOf(b.house) || a.date.localeCompare(b.date) || id(a).localeCompare(id(b)));
export const PREFERRED_HOUSES = {
  Resolve: () => resolvePreferred(),
  Newspoll: () => [...newspollPastPreferredWaves(), ...newspollPreferred()],
  DemosAU: (notice) => demosauPreferred(notice),
  "Freshwater Strategy": () => freshwaterPreferred(),
  "RedBridge/Accent": (notice) => redbridgePreferred({ notice }).map((w) => ({ ...w, options: w.options.map((o) => who(o.leader)) })),
  Essential: () => essentialArchivePreferredWaves(),
  Nielsen: () => nielsenPreferredWaves(),
};
export const QUESTION_HOUSES = {
  DemosAU: (notice) => demosauQualities(notice),
  Essential: (notice) => essentialQuestions(undefined, undefined, notice),
};
/* previous is the store on file, if any; houses stands in for the readers in the tests */
const merged = (houses, previous, idOf, accept) => mergeHouses({ houses, previous: previous ?? [], idOf, houseOf: (w) => w.house, accept });
export async function buildPreferred({ previous = null, houses = PREFERRED_HOUSES, accept = false } = {}) {
  const { readings, ...report } = await merged(houses, previous?.waves, preferredId, accept), waves = sorted(readings, preferredId);
  return { ...report, store: { _about: "Preferred prime minister by group of voters, from each pollster's own tables, rebuilt by .build/leader-questions-by-group.mjs. Percentages as printed. The measures are different questions (a choice of two or of three, better or preferred, first of a ranking, a contest after preferences) and are not interchangeable. `withheld` names a column whose printed answers can't come to 100.", houses: summary(waves), waves } };
}
export async function buildQuestions({ previous = null, houses = QUESTION_HOUSES, accept = false } = {}) {
  const { readings: all, ...report } = await merged(houses, previous?.readings, questionId, accept), readings = sorted(all, questionId);
  return { ...report, store: { _about: "Other questions about the federal leaders by group of voters (what they are like, who should lead a party, what a leader does to the vote), rebuilt by .build/leader-questions-by-group.mjs from each pollster's own tables. Percentages as printed; `total` is null where the source has no national figure.", houses: summary(readings), readings } };
}
export const FILES = [["data/preferred-pm-subgroups.json", buildPreferred, "waves", preferredId], ["data/leader-question-subgroups.json", buildQuestions, "readings", questionId]];

/* A figure once stored doesn't change by itself: --accept writes the new one. */
export async function run({ outDir = ROOT, writeFiles = !process.argv.includes("--check"), accept = process.argv.includes("--accept") } = {}) {
  const out = { changed: false, added: [], problems: [], unknown: [], waiting: [], files: {} };
  for (const [file, build] of FILES) {
    const target = path.join(outDir, file), had = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : null;
    const { store, ...report } = await build({ previous: had ? JSON.parse(had) : null, accept }), text = steady(store, { space: 1 }) + "\n";
    if (had !== text && writeFiles) { fs.mkdirSync(path.dirname(target), { recursive: true }); writeAtomic(target, text); }
    out.changed ||= had !== text;
    for (const k of ["added", "problems", "unknown", "waiting"]) out[k].push(...report[k].filter((x) => !out[k].includes(x)));
    out.files[file] = { changed: had !== text, houses: store.houses };
  }
  return out;
}
if (!LIB_MODE) run().then((r) => {
  for (const p of r.problems) console.log(`problem ${p}`);
  for (const w of r.waiting) console.log(`waiting ${w}`);
  console.log(`LEADER_QUESTIONS_STATUS ${JSON.stringify(r)}`);
  if (r.problems.length) process.exitCode = 2;
}).catch((e) => { console.error(e); process.exit(2); });
