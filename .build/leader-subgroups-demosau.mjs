/* DemosAU federal leader positive/neutral/negative breakdowns.
 * Reads only the committed trend and November-interactive caches. National
 * figures are kept with each wave, while `dims` uses DemosAU's own dimension
 * and group ids (for example vote/vi_alp and pastvote/pv_alp). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  interactiveFacts,
  loadInteractive,
  loadTrends,
  TRENDS_URL,
} from "./demosau-trends.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const POLLS_PATH = path.join(HERE, "..", "data", "polls.json");

export const TRENDS_PATH = ".build/demosau-src/cb-poll-trends-2026.json";
export const NOVEMBER_PATH = ".build/demosau-src/national-poll-nov-2026v2.interactive.json";
export const NOVEMBER_URL = "https://demosau.com/wp-content/uploads/DemosAU/national-poll-nov-2026v2.html";
export const QUESTION = "What is your opinion on the following people?";
export const MEASURE = "positive-neutral-negative-opinion";

const PEOPLE = {
  albanese: { leader: "albanese", name: "Anthony Albanese", roleAtWave: "Prime Minister" },
  ley: { leader: "ley", name: "Sussan Ley", roleAtWave: "Opposition Leader" },
  taylor: { leader: "taylor", name: "Angus Taylor", roleAtWave: "Opposition Leader" },
  hanson: { leader: "hanson", name: "Pauline Hanson", roleAtWave: "One Nation Leader" },
  shoebridge: { leader: "shoebridge", name: "David Shoebridge", roleAtWave: "Greens Leader" },
};

const DEMO_17 = [
  "male", "female", "a18", "a35", "a55", "edu_school", "edu_tafe", "edu_uni",
  "rent", "mortgage", "own", "inc_lo", "inc_mid", "inc_hi", "inner", "outer", "regional",
];
const LANGUAGE = ["eng", "lote"];
const CURRENT_VOTE = ["vi_alp", "vi_lnp", "vi_grn", "vi_on", "vi_oth", "vi_dk"];
const PAST_VOTE = ["pv_alp", "pv_lnp", "pv_grn", "pv_on", "pv_oth", "pv_none"];
const EXPECTED_GROUPS = {
  p01: [],
  p02: [...DEMO_17, ...CURRENT_VOTE],
  p03: [...DEMO_17, ...CURRENT_VOTE],
  p04: CURRENT_VOTE,
  p05: CURRENT_VOTE,
  p06: [...DEMO_17, ...LANGUAGE, ...CURRENT_VOTE],
  p07: [...DEMO_17, ...LANGUAGE, ...CURRENT_VOTE],
  p08: [...DEMO_17, ...LANGUAGE, ...CURRENT_VOTE],
  p09: [...DEMO_17, ...LANGUAGE, ...CURRENT_VOTE],
  p10: [...DEMO_17, ...LANGUAGE, ...CURRENT_VOTE],
  november: [...DEMO_17, ...LANGUAGE, ...PAST_VOTE, ...CURRENT_VOTE],
};
const TREND_POLLS = Array.from({ length: 10 }, (_, i) => `p${String(i + 1).padStart(2, "0")}`);

/* Source labels and dimension ids are part of the cohort contract, not merely
 * display text. Both cache families print these in their groups tables. */
const GROUP_INFO = {
  male: ["gender", "Men"], female: ["gender", "Women"],
  a18: ["age", "18–34"], a35: ["age", "35–54"], a55: ["age", "55+"],
  edu_school: ["edu", "School"], edu_tafe: ["edu", "TAFE"], edu_uni: ["edu", "University"],
  rent: ["tenure", "Renting"], mortgage: ["tenure", "Paying a mortgage"], own: ["tenure", "Own outright"],
  inc_lo: ["income", "Under $45k"], inc_mid: ["income", "$45k–$125k"], inc_hi: ["income", "Over $125k"],
  inner: ["location", "Inner metro"], outer: ["location", "Outer metro"], regional: ["location", "Regional and rural"],
  eng: ["language", "English only"], lote: ["language", "Other language"],
  pv_alp: ["pastvote", "Labor"], pv_lnp: ["pastvote", "Coalition"], pv_grn: ["pastvote", "Greens"],
  pv_on: ["pastvote", "One Nation"], pv_oth: ["pastvote", "Other"],
  pv_none: ["pastvote", "Didn’t vote or can’t recall"],
  vi_alp: ["vote", "Labor"], vi_lnp: ["vote", "Coalition"], vi_grn: ["vote", "Greens"],
  vi_on: ["vote", "One Nation"], vi_oth: ["vote", "Other"], vi_dk: ["vote", "Undecided"],
};

/* The waves to here are read against exact lists of people and groups. A later
   one is new, and comes in either of the house's two forms: a row on the trends
   page, or an interactive of its own (the poll's releaseUrl). It has to rate the
   Prime Minister, the Opposition Leader and Pauline Hanson; a person or a group
   this file doesn't know is left out and named to `notice`. */
export const LAST_CHECKED = "2026-11-22";
export const isInteractive = (url) => /^https:\/\/demosau\.com\/wp-content\/uploads\/DemosAU\/(?!.*poll-trends).+\.html$/i.test(url || "");

function sameSet(actual, expected, where) {
  const a = [...actual].sort(), e = [...expected].sort();
  if (a.length !== e.length || a.some((v, i) => v !== e[i])) {
    throw new Error(`${where}: roster differs; expected [${e}], got [${a}]`);
  }
}

function groupMap(groups, where) {
  const out = new Map();
  for (const g of groups || []) {
    const dim = g.dim ?? g.dimension;
    if (!g.group || !dim || !g.label) throw new Error(`${where}: incomplete group metadata`);
    const value = { dim, label: g.label };
    if (out.has(g.group)) throw new Error(`${where}: duplicate group metadata ${g.group}`);
    out.set(g.group, value);
  }
  return out;
}

function requireGroupMeta(map, gid, where) {
  const meta = map.get(gid), expected = GROUP_INFO[gid];
  if (!meta || !expected) throw new Error(`${where}: unmapped cohort ${gid}`);
  if (meta.dim !== expected[0] || meta.label !== expected[1]) {
    throw new Error(`${where}: ${gid} is ${meta.dim}/${meta.label}, expected ${expected.join("/")}`);
  }
  return meta;
}

function cell(values, where, publishedNet) {
  const { pos, neu, neg } = values;
  for (const [key, value] of [["pos", pos], ["neg", neg], ...(neu === null ? [] : [["neu", neu]])]) {
    if (!Number.isFinite(value) || value < 0 || value > 100) throw new Error(`${where}: invalid ${key}`);
  }
  if (neu !== null && typeof neu !== "number") throw new Error(`${where}: neutral must be a share or null`);
  const sum = pos + neg + (neu ?? 0);
  if ((neu === null && sum > 100.01) || (neu !== null && Math.abs(sum - 100) > 1.01)) {
    throw new Error(`${where}: shares sum to ${sum}`);
  }
  const arithmeticNet = Math.round((pos - neg) * 10) / 10;
  if (publishedNet != null && (!Number.isFinite(publishedNet) || publishedNet !== arithmeticNet)) {
    throw new Error(`${where}: printed net ${publishedNet} disagrees with positive minus negative`);
  }
  const out = { pos, neu, neg };
  if (publishedNet != null) out.net = publishedNet;
  return out;
}

function basedCell(row, where, publishedNet) {
  const out = cell(row.values ?? row, where, publishedNet);
  for (const key of ["n", "ess"]) {
    if (row[key] == null) continue;
    if (!Number.isFinite(row[key]) || row[key] <= 0 || (key === "n" && !Number.isInteger(row[key]))) {
      throw new Error(`${where}: invalid ${key}`);
    }
    out[key] = row[key];
  }
  if (out.ess != null && out.n != null && out.ess > out.n) throw new Error(`${where}: effective sample exceeds raw sample`);
  return out;
}

function identities(opp) {
  const opposition = opp === "Sussan Ley" ? PEOPLE.ley : opp === "Angus Taylor" ? PEOPLE.taylor : null;
  if (!opposition) throw new Error(`unmapped DemosAU opposition leader ${opp}`);
  return [
    { source: "albanese", ...PEOPLE.albanese },
    { source: "opp", ...opposition },
    { source: "hanson", ...PEOPLE.hanson },
  ];
}

function emptyLeader(identity, source) {
  return {
    leader: identity.leader,
    name: identity.name,
    roleAtWave: identity.roleAtWave,
    source,
    total: null,
    dims: {},
  };
}

function insertGroup(leader, meta, gid, value) {
  const dimension = leader.dims[meta.dim] ??= {};
  if (dimension[gid]) throw new Error(`${leader.leader}: duplicate ${meta.dim}/${gid}`);
  dimension[gid] = value;
}

function sourceFor(kind) {
  return kind === "trends"
    ? { kind, path: TRENDS_PATH, url: TRENDS_URL }
    : { kind, path: NOVEMBER_PATH, url: NOVEMBER_URL };
}

/* p01–p09 are the trend rows alone. October's report table is authoritative
 * because it adds Shoebridge and raw/effective group bases; every duplicate
 * trend cell must agree with it before the richer table is emitted. */
export function trendLeaders(data, poll, notice = () => {}) {
  const wave = data.polls.find((w) => w.poll === poll);
  if (!wave) throw new Error(`${poll}: wave metadata missing`);
  // the page gives its current wave a report table of its own (October's, so far)
  const isOctober = data.oct?.meta?.poll === poll;
  const isNew = !TREND_POLLS.includes(poll);
  if (isNew || (poll === "p10" && !isOctober) || (isOctober && poll !== "p10")) return anyTrendLeaders(data, wave, isOctober, notice);
  const metaGroups = isOctober ? data.oct?.groups : data.trend_groups?.groups;
  const groups = groupMap(metaGroups, `${poll} groups`);
  const source = sourceFor("trends");
  const people = poll === "p01" ? identities(wave.opp).filter((p) => p.source !== "hanson") : identities(wave.opp);
  if (isOctober) people.push({ source: "shoebridge", ...PEOPLE.shoebridge });
  const leaders = new Map(people.map((p) => [p.source, emptyLeader(p, source)]));
  const seenNational = new Set(), seenGroups = new Set();

  for (const row of (data.ratings || []).filter((r) => r.poll === poll)) {
    if (seenNational.has(row.leader)) throw new Error(`${poll}: duplicate national ${row.leader}`);
    seenNational.add(row.leader);
    const leader = leaders.get(row.leader);
    if (!leader) throw new Error(`${poll}: unexpected national leader ${row.leader}`);
    const octRow = isOctober
      ? (data.oct?.results || []).find((r) => r.q === `r_${row.leader}` && r.group === "total")
      : null;
    if (isOctober && !octRow) throw new Error(`${poll}: October total missing for ${row.leader}`);
    const printed = cell(row, `${poll} total ${row.leader}`, row.net);
    if (octRow) {
      const rich = basedCell(octRow, `${poll} October total ${row.leader}`, row.net);
      for (const key of ["pos", "neu", "neg", "net"]) {
        if (printed[key] !== rich[key]) throw new Error(`${poll}: duplicate total ${row.leader} ${key} disagrees`);
      }
      leader.total = rich;
    } else leader.total = printed;
  }
  const expectedNational = isOctober ? ["albanese", "opp", "hanson", "shoebridge"] : people.map((p) => p.source);
  sameSet(seenNational, people.filter((p) => p.source !== "shoebridge").map((p) => p.source), `${poll} trend national people`);

  const octLeaders = new Set();
  for (const row of (data.oct?.results || [])) {
    if (!isOctober || !/^r_/.test(row.q)) continue;
    const sourceLeader = row.q.slice(2);
    if (!leaders.has(sourceLeader)) throw new Error(`${poll}: unexpected October person ${sourceLeader}`);
    octLeaders.add(sourceLeader);
    const key = `${sourceLeader}|${row.group}`;
    if (seenGroups.has(key)) throw new Error(`${poll}: duplicate October cell ${key}`);
    seenGroups.add(key);
    const leader = leaders.get(sourceLeader);
    const trendPrint = sourceLeader === "shoebridge"
      ? null
      : (data.trend_groups?.ratings || []).find((r) => r.poll === poll && r.leader === sourceLeader && r.group === row.group);
    let trendNet;
    if (row.group !== "total") {
      requireGroupMeta(groups, row.group, `${poll} October`);
      if (sourceLeader !== "shoebridge" && !trendPrint) throw new Error(`${poll}: missing duplicate trend row ${key}`);
      if (trendPrint) {
        const duplicate = cell(trendPrint, `${poll} duplicate ${key}`, trendPrint.net);
        for (const k of ["pos", "neu", "neg"]) {
          if (duplicate[k] !== cell(row.values, `${poll} October ${key}`)[k]) {
            throw new Error(`${poll}: duplicate ${key} ${k} disagrees`);
          }
        }
        trendNet = trendPrint.net;
      }
    } else if (sourceLeader === "shoebridge") {
      trendNet = undefined;
    } else {
      const national = (data.ratings || []).find((r) => r.poll === poll && r.leader === sourceLeader);
      trendNet = national?.net;
    }
    const value = basedCell(row, `${poll} October ${key}`, trendNet);
    if (row.group === "total") {
      if (leader.total && JSON.stringify(leader.total) !== JSON.stringify(value)) {
        throw new Error(`${poll}: duplicate October total ${sourceLeader} disagrees`);
      }
      leader.total = value;
    } else insertGroup(leader, requireGroupMeta(groups, row.group, poll), row.group, value);
  }

  if (!isOctober) {
    for (const row of (data.trend_groups?.ratings || []).filter((r) => r.poll === poll)) {
      const key = `${row.leader}|${row.group}`;
      if (seenGroups.has(key)) throw new Error(`${poll}: duplicate subgroup cell ${key}`);
      seenGroups.add(key);
      const leader = leaders.get(row.leader);
      if (!leader) throw new Error(`${poll}: unexpected subgroup leader ${row.leader}`);
      const meta = requireGroupMeta(groups, row.group, poll);
      insertGroup(leader, meta, row.group, cell(row, `${poll} ${key}`, row.net));
    }
  } else {
    sameSet(octLeaders, expectedNational, `${poll} October people`);
    /* Explicitly reject a missing or additional duplicate trend row even when
     * the richer report happened to be complete. */
    const duplicates = (data.trend_groups?.ratings || []).filter((r) => r.poll === poll);
    const duplicateKeys = new Set();
    for (const row of duplicates) {
      if (!["albanese", "opp", "hanson"].includes(row.leader)) throw new Error(`${poll}: unexpected duplicate person ${row.leader}`);
      const key = `${row.leader}|${row.group}`;
      if (duplicateKeys.has(key)) throw new Error(`${poll}: repeated duplicate trend cell ${key}`);
      duplicateKeys.add(key);
      if (!EXPECTED_GROUPS[poll].includes(row.group)) throw new Error(`${poll}: unexpected duplicate cohort ${row.group}`);
      const rich = (data.oct.results || []).find((r) => r.q === `r_${row.leader}` && r.group === row.group);
      if (!rich) throw new Error(`${poll}: trend-only subgroup ${key}`);
    }
    sameSet([...duplicateKeys], people.filter((p) => p.source !== "shoebridge")
      .flatMap((p) => EXPECTED_GROUPS[poll].map((g) => `${p.source}|${g}`)), `${poll} duplicate trend cells`);
  }

  for (const leader of leaders.values()) {
    if (!leader.total) throw new Error(`${poll}: national total missing for ${leader.leader}`);
    const actual = Object.values(leader.dims).flatMap((groupsInDim) => Object.keys(groupsInDim));
    sameSet(actual, EXPECTED_GROUPS[poll], `${poll} ${leader.leader} cohorts`);
  }
  return [...leaders.values()];
}

/* A trend wave with no exact list to hold it to. Each cell is still checked, and
   with a report table every cell it shares with the trend rows must agree. */
function anyTrendLeaders(data, wave, isCurrent, notice) {
  const poll = wave.poll, where = `DemosAU ${wave.end}`, source = sourceFor("trends");
  const groups = groupMap([...(data.trend_groups?.groups || []), ...(isCurrent ? data.oct.groups || [] : [])
    .filter((g) => !(data.trend_groups?.groups || []).some((t) => t.group === g.group))], where);
  const people = [...identities(wave.opp), { source: "shoebridge", ...PEOPLE.shoebridge }];
  const leaders = new Map();
  const put = (person, group, value) => {
    const identity = people.find((p) => p.source === person);
    if (!identity) { notice(`${where}: "${person}" is rated and isn't mapped`); return; }
    if (group !== "total" && !GROUP_INFO[group]) { notice(`${where}: group "${group}" isn't mapped, and is left out`); return; }
    if (!leaders.has(person)) leaders.set(person, emptyLeader(identity, source));
    const leader = leaders.get(person);
    const meta = group === "total" ? null : requireGroupMeta(groups, group, where);
    const had = meta ? leader.dims[meta.dim]?.[group] : leader.total;
    if (!had) { if (meta) insertGroup(leader, meta, group, value); else leader.total = value; return; }
    for (const k of ["pos", "neu", "neg"]) if (had[k] != null && value[k] != null && had[k] !== value[k]) throw new Error(`${where} ${person} ${group}: ${k} is ${had[k]} in one table and ${value[k]} in another`);
    for (const k of ["net", "n", "ess"]) if (had[k] == null && value[k] != null) had[k] = value[k];
  };
  if (isCurrent) for (const row of (data.oct.results || []).filter((r) => /^r_/.test(r.q))) put(row.q.slice(2), row.group, basedCell(row, `${where} ${row.q} ${row.group}`));
  for (const row of (data.ratings || []).filter((r) => r.poll === poll)) put(row.leader, "total", cell(row, `${where} total ${row.leader}`, row.net));
  for (const row of (data.trend_groups?.ratings || []).filter((r) => r.poll === poll)) put(row.leader, row.group, cell(row, `${where} ${row.leader} ${row.group}`, row.net));
  const out = people.map((p) => leaders.get(p.source)).filter(Boolean);
  requireSiteLeaders(out, where, notice);
  return out;
}

/* National figures for the three leaders the site follows, or it isn't this poll's table. */
function requireSiteLeaders(leaders, where, notice) {
  for (const id of ["albanese", "hanson"]) if (!leaders.some((l) => l.leader === id)) throw new Error(`${where}: no rating of ${PEOPLE[id].name}`);
  if (!leaders.some((l) => l.roleAtWave === "Opposition Leader")) throw new Error(`${where}: no rating of the Opposition Leader`);
  for (const l of leaders) if (!l.total) throw new Error(`${where}: no national rating of ${l.name}`);
  if (!leaders.some((l) => Object.keys(l.dims).length)) notice(`${where}: national ratings only so far, none by group`, { waiting: true });
}

const NOVEMBER_QUESTIONS = {
  ppl1: { leader: "albanese", title: "Anthony Albanese (Prime Minister, Labor)" },
  ppl2: { leader: "taylor", title: "Angus Taylor (Opposition Leader, Liberal)" },
  ppl3: { leader: "hanson", title: "Pauline Hanson (One Nation Leader)" },
  ppl4: { leader: "shoebridge", title: "David Shoebridge (Greens Leader)" },
};

export function interactiveLeaders(read) {
  const data = read.data;
  const groups = groupMap(data.groups, "November interactive groups");
  const totalMeta = groups.get("total");
  if (!totalMeta || totalMeta.dim !== "total" || totalMeta.label !== "Australia" || !Number.isInteger(data.groups.find((g) => g.group === "total")?.n)) {
    throw new Error("November interactive: national group metadata or raw sample missing");
  }
  const survey = data.survey?.[0];
  if (!survey || survey.sample_size !== data.groups.find((g) => g.group === "total").n || !Number.isFinite(survey.effective_sample_size)) {
    throw new Error("November interactive: national sample metadata disagrees");
  }
  const questionRows = (data.questions || []).filter((q) => q.battery === "ppl");
  sameSet(questionRows.map((q) => q.question), Object.keys(NOVEMBER_QUESTIONS), "November people roster");
  const source = sourceFor("interactive");
  const leaders = [];

  for (const [qid, expected] of Object.entries(NOVEMBER_QUESTIONS)) {
    const q = questionRows.find((row) => row.question === qid);
    if (q.title !== expected.title || q.wording !== QUESTION || q.kind !== "scale" || q.a_label !== "Positive" || q.b_label !== "Negative") {
      throw new Error(`November interactive: ${qid} person, wording or scale labels changed`);
    }
    const options = (data.options || []).filter((o) => o.question === qid).sort((a, b) => a.pos - b.pos);
    sameSet(options.map((o) => o.option || o.short), ["Positive", "Neutral", "Negative"], `${qid} answer roster`);
    for (const [i, label] of ["Positive", "Neutral", "Negative"].entries()) {
      const option = options[i];
      if (!option || option.pos !== i + 1 || option.order !== i + 1 || option.option !== label || option.short !== label) {
        throw new Error(`November interactive: ${qid} response order is not Positive/Neutral/Negative`);
      }
    }
    const result = data.results?.[qid];
    if (!result) throw new Error(`November interactive: no results for ${qid}`);
    sameSet(Object.keys(result), ["total", ...EXPECTED_GROUPS.november], `${qid} result cohorts`);
    const identity = PEOPLE[expected.leader];
    const leader = emptyLeader(identity, source);
    for (const gid of ["total", ...EXPECTED_GROUPS.november]) {
      const values = result[gid];
      if (!Array.isArray(values) || values.length !== 3) throw new Error(`November interactive: ${qid}/${gid} is not a three-response row`);
      const group = data.groups.find((g) => g.group === gid);
      const raw = { values: { pos: values[0], neu: values[1], neg: values[2] }, n: group?.n };
      const value = basedCell(raw, `November ${qid}/${gid}`);
      if (gid === "total") {
        value.ess = survey.effective_sample_size;
        leader.total = value;
      } else insertGroup(leader, requireGroupMeta(groups, gid, "November interactive"), gid, value);
    }
    leaders.push(leader);
  }
  return leaders;
}

/* Any later interactive, by the same contract: script#poll-data, the "ppl"
   battery, Positive/Neutral/Negative in that order. */
export function anyInteractiveLeaders(read, { url, path: file, date }, notice = () => {}) {
  const data = read.data, where = `DemosAU ${date} interactive`, groups = groupMap(data.groups, where);
  const national = data.groups.find((g) => g.group === "total"), survey = data.survey?.[0];
  if (!Number.isInteger(national?.n) || survey?.sample_size !== national.n) throw new Error(`${where}: national sample missing or inconsistent`);
  const source = { kind: "interactive", path: file, url }, leaders = [];
  for (const q of (data.questions || []).filter((row) => row.battery === "ppl")) {
    const [, name, office] = /^(.+?) \(([^)]+)\)$/.exec(q.title) || [];
    const identity = Object.values(PEOPLE).find((p) => p.name === name);
    if (!identity) {
      if (!name || /Prime Minister|Opposition Leader/.test(office)) throw new Error(`${where}: ${q.title} isn't a leader this reader knows`);
      notice(`${where}: ${q.title} is rated and isn't mapped`);
      continue;
    }
    if (/^Prime Minister/.test(office) !== (identity.roleAtWave === "Prime Minister") || /^Opposition Leader/.test(office) !== (identity.roleAtWave === "Opposition Leader")) throw new Error(`${where}: ${name} is now titled ${office}`);
    if (q.wording !== QUESTION || q.kind !== "scale" || q.a_label !== "Positive" || q.b_label !== "Negative") throw new Error(`${where}: ${name}'s question or its answers changed`);
    const options = (data.options || []).filter((o) => o.question === q.question).sort((a, b) => a.pos - b.pos).map((o) => o.option);
    if (options.join("|") !== "Positive|Neutral|Negative") throw new Error(`${where}: ${name}'s answers are ${options}`);
    const leader = emptyLeader(identity, source);
    for (const [gid, values] of Object.entries(data.results?.[q.question] || {})) {
      if (gid !== "total" && !GROUP_INFO[gid]) { notice(`${where}: group "${gid}" isn't mapped, and is left out`); continue; }
      if (!Array.isArray(values) || values.length !== 3) throw new Error(`${where}: ${name} ${gid} is not a row of three answers`);
      const value = basedCell({ values: { pos: values[0], neu: values[1], neg: values[2] }, n: data.groups.find((g) => g.group === gid)?.n }, `${where} ${name} ${gid}`);
      if (gid === "total") leader.total = { ...value, ess: survey.effective_sample_size };
      else insertGroup(leader, requireGroupMeta(groups, gid, where), gid, value);
    }
    leaders.push(leader);
  }
  requireSiteLeaders(leaders, where, notice);
  return leaders;
}

function canonicalFor(polls, date) {
  const rows = polls.filter((row) => row.pollster === "DemosAU" && row.date === date);
  if (rows.length !== 1) throw new Error(`${date}: expected one canonical DemosAU poll row, found ${rows.length}`);
  const row = rows[0];
  if (!row.url) throw new Error(`${date}: canonical DemosAU row has no article URL`);
  return row;
}

function joinedWave(row, leaders, question = QUESTION) {
  return {
    house: "DemosAU",
    pollster: "DemosAU",
    date: row.date,
    dateStart: row.dateStart,
    sample: row.sample,
    sampleEff: row.sampleEff,
    article: row.url,
    measure: MEASURE,
    question,
    leaders,
  };
}

function observations(waves) {
  let national = 0, subgroup = 0, nullNeutral = 0;
  for (const wave of waves) for (const leader of wave.leaders) {
    national++;
    if (leader.total.neu === null) nullNeutral++;
    for (const groups of Object.values(leader.dims)) for (const value of Object.values(groups)) {
      subgroup++;
      if (value.neu === null) nullNeutral++;
    }
  }
  return { national, subgroup, nullNeutral, total: national + subgroup };
}

/* October 2026 keeps its report table (Shoebridge, and each group's base) only
   while it is the page's current wave; the store keeps what was read then. */
function assertCoverage(all, octoberTable) {
  const waves = all.filter((w) => w.date <= LAST_CHECKED);
  sameSet(waves.map((w) => w.date), [
    "2026-01-06", "2026-01-21", "2026-02-20", "2026-04-14", "2026-05-20",
    "2026-06-18", "2026-07-08", "2026-08-20", "2026-09-14", "2026-10-26", "2026-11-22",
  ], "DemosAU wave dates");
  const count = observations(waves);
  const [subgroup, national] = octoberTable ? [698, 34] : [673, 33];
  if (count.subgroup !== subgroup || count.national !== national || count.total !== subgroup + national || count.nullNeutral !== 36) {
    throw new Error(`DemosAU observation coverage changed: ${JSON.stringify(count)}`);
  }
}

// The site's own national row for the same wave must carry the net DemosAU
// prints. Mid-January 2026 filed Albanese at -10 where DemosAU has 27 positive,
// 32 neutral and 41 negative, -14; polls.json was corrected on 27 Dec 2026.
export function assertSiteRatingsAgree(wave, approval) {
  if (!approval) return;
  for (const { leader, name, total } of wave.leaders) {
    const slot = leader === "albanese" ? "alb" : leader === "hanson" ? "han"
      : leader === approval.oppName?.toLowerCase() ? "opp" : null;
    const net = total.net ?? Math.round((total.pos - total.neg) * 10) / 10;
    if (slot && approval[slot] != null && approval[slot] !== net) {
      throw new Error(`${wave.date}: DemosAU prints ${name} at ${net}; polls.json has ${approval[slot]}`);
    }
  }
}

/* The site's DemosAU polls that have an interactive release of their own. */
export function interactiveRows(polls) {
  return polls.filter((row) => row.pollster === "DemosAU" && isInteractive(row.releaseUrl));
}

/* trends, canonical and interactive(url) stand in for the committed copies in the tests */
export async function buildWaves({ notice = () => {}, trends: given = null, canonical: site = null, interactive = loadInteractive } = {}) {
  const trends = given ?? await loadTrends();
  const canonical = site ?? JSON.parse(fs.readFileSync(POLLS_PATH, "utf8"));
  const polls = canonical.polls || [];
  const ratingOn = (date) => (canonical.approval || []).find((r) => r.firm === "DemosAU" && r.date === date);
  const missing = TREND_POLLS.filter((p) => !trends.polls.some((w) => w.poll === p));
  if (missing.length) throw new Error(`DemosAU's trends page no longer has ${missing}`);
  const waves = [];

  const own = interactiveRows(polls);
  if (own.filter((row) => row.releaseUrl === NOVEMBER_URL).length !== 1) throw new Error("November: expected one canonical interactive-wave join");
  for (const row of own) {
    const read = await interactive(row.releaseUrl);
    interactiveFacts(read, { row });
    if (row.releaseUrl === NOVEMBER_URL) { waves.push(joinedWave(row, interactiveLeaders(read))); continue; }
    if (row.date <= LAST_CHECKED) throw new Error(`${row.date}: an interactive nobody has read for a poll already checked`);
    const file = `.build/demosau-src/${path.basename(new URL(row.releaseUrl).pathname, ".html")}.interactive.json`;
    const wave = joinedWave(row, anyInteractiveLeaders(read, { url: row.releaseUrl, path: file, date: row.date }, notice));
    assertSiteRatingsAgree(wave, ratingOn(row.date));
    waves.push(wave);
  }

  for (const wave of trends.polls) {
    // a poll with its own interactive has the fuller table there
    if (waves.some((w) => w.date === wave.end)) continue;
    const isNew = !TREND_POLLS.includes(wave.poll);
    if (isNew && !polls.some((row) => row.pollster === "DemosAU" && row.date === wave.end)) {
      notice(`DemosAU ${wave.end}: on the trends page, and not yet a poll on the site`, { waiting: true });
      continue;
    }
    const row = canonicalFor(polls, wave.end);
    for (const [key, source, matched] of [["dateStart", wave.start, row.dateStart], ["sample", wave.n, row.sample], ["sampleEff", wave.ess, row.sampleEff]]) {
      if (isNew && matched == null) continue;
      if (source !== matched) throw new Error(`${wave.poll}: canonical ${key} ${matched} does not match source ${source}`);
    }
    const out = joinedWave(row, trendLeaders(trends, wave.poll, notice));
    if (wave.poll === "p01") {
      out.notes = ["Early January publishes national ratings for Anthony Albanese and Sussan Ley only; no subgroup leader-rating rows are present in the source."];
    }
    assertSiteRatingsAgree(out, ratingOn(row.date));
    waves.push(out);
  }

  waves.sort((a, b) => a.date.localeCompare(b.date));
  assertCoverage(waves, trends.oct?.meta?.poll === "p10");
  return waves;
}
