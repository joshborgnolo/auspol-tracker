/* Store-only DemosAU federal leader positive/neutral/negative breakdowns.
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
export function trendLeaders(data, poll) {
  if (!TREND_POLLS.includes(poll)) throw new Error(`unknown DemosAU trend wave ${poll}`);
  const wave = data.polls.find((w) => w.poll === poll);
  if (!wave) throw new Error(`${poll}: wave metadata missing`);
  const isOctober = poll === "p10";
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

function assertCoverage(waves) {
  sameSet(waves.map((w) => w.date), [
    "2026-01-06", "2026-01-21", "2026-02-20", "2026-04-14", "2026-05-20",
    "2026-06-18", "2026-07-08", "2026-08-20", "2026-09-14", "2026-10-26", "2026-11-22",
  ], "DemosAU wave dates");
  const count = observations(waves);
  if (count.subgroup !== 698 || count.national !== 34 || count.total !== 732 || count.nullNeutral !== 36) {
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
    if (slot && approval[slot] != null && approval[slot] !== total.net) {
      throw new Error(`${wave.date}: DemosAU prints ${name} at ${total.net}; polls.json has ${approval[slot]}`);
    }
  }
}

export async function buildWaves() {
  const [trends, november] = await Promise.all([loadTrends(), loadInteractive(NOVEMBER_URL)]);
  const canonical = JSON.parse(fs.readFileSync(POLLS_PATH, "utf8"));
  const polls = canonical.polls || [];
  sameSet(trends.polls.map((w) => w.poll), TREND_POLLS, "trend wave inventory");
  const waves = [];

  for (const wave of trends.polls) {
    const row = canonicalFor(polls, wave.end);
    for (const [key, source, matched] of [["dateStart", wave.start, row.dateStart], ["sample", wave.n, row.sample], ["sampleEff", wave.ess, row.sampleEff]]) {
      if (source !== matched) throw new Error(`${wave.poll}: canonical ${key} ${matched} does not match source ${source}`);
    }
    const out = joinedWave(row, trendLeaders(trends, wave.poll));
    if (wave.poll === "p01") {
      out.notes = ["Early January publishes national ratings for Anthony Albanese and Sussan Ley only; no subgroup leader-rating rows are present in the source."];
    }
    assertSiteRatingsAgree(out, (canonical.approval || []).find((r) => r.firm === "DemosAU" && r.date === row.date));
    waves.push(out);
  }

  const novemberRows = polls.filter((row) => row.pollster === "DemosAU" && row.releaseUrl === NOVEMBER_URL);
  if (novemberRows.length !== 1) throw new Error(`November: expected one canonical interactive-wave join, found ${novemberRows.length}`);
  const novemberRow = novemberRows[0];
  interactiveFacts(november, { row: novemberRow });
  waves.push(joinedWave(novemberRow, interactiveLeaders(november)));
  waves.sort((a, b) => a.date.localeCompare(b.date));
  assertCoverage(waves);
  return waves;
}
