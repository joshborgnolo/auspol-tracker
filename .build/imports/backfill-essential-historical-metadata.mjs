import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeAtomic, writeJsonAtomic } from "../atomic-write.mjs";

export const ESSENTIAL_HISTORY_ALIASES = {
  "2014-06-10": "2014-06-09",
  "2014-06-22": "2014-06-23",
  "2014-07-26": "2014-07-28",
  "2014-08-03": "2014-08-04",
  "2015-05-03": "2015-05-04",
  "2015-05-31": "2015-06-08",
  "2015-06-08": "2015-06-13",
  "2015-06-28": "2015-06-29",
  "2015-07-05": "2015-07-06",
  "2015-07-12": "2015-07-13",
  "2015-07-26": "2015-07-27",
  "2015-09-06": "2015-09-07",
  "2015-11-15": "2015-11-16",
  "2016-01-24": "2016-01-25",
  "2016-01-28": "2016-02-01",
  "2016-02-14": "2016-02-15",
  "2016-03-27": "2016-03-26",
  "2016-04-03": "2016-04-02",
};

export const ESSENTIAL_CONFLICT_HOLDS = new Set(["2015-07-12", "2015-07-26"]);
export const ESSENTIAL_UNCERTAIN_STARTS = new Set(["2009-03-29"]);
const APPROVAL_CYCLE = { 2010: "2007", 2013: "2010", 2016: "2013", 2019: "2016" };
const FIELDS = ["house", "end", "field", "value", "source", "quote"];
const VOTE_FIELDS = ["alp", "lnp", "grn", "onp", "oth", "imp", "tpp_alp", "tpp_lnp"];
const UNCERTAIN_START_NOTE = "Essential 2009-03-29: the printed 17–29 March fieldwork window overlaps the prior wave, which also starts 17 March, and may be a report typo; retain the legacy 24 March start and do not file a start fact.";
const UNRESOLVED_PUBLICATION = "Essential published dates: 141 rows still blank (history and past cycle together), mostly Dec 2007 to Aug 2008 (no reports or posts found) plus 2009 weeks whose report is not archived and a few later waves with no matching post.";
const UNRESOLVED_SAMPLE = "Essential sample for 2013-09-08, 2014-01-13, 2015-01-12, 2015-04-20, 2016-01-18, 2016-02-07/14/15/21 and start/sample for past-cycle 2008-07-20, 2010-08-22: no sample printed for the matching table.";

function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (ch === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((ch === "\n" || ch === "\r") && !quoted) {
      row.push(cell); cell = "";
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      if (ch === "\r" && text[i + 1] === "\n") i++;
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((value) => value !== "")) rows.push(row);
  const header = rows.shift();
  assert.equal(header.length, 24, "the recovered Essential metadata schema");
  return rows.map((cells) => {
    assert.equal(cells.length, header.length, `malformed CSV row: ${cells[0]}`);
    return Object.fromEntries(header.map((key, i) => [key, cells[i]]));
  });
}

export function readEssentialEvidence(root) {
  const rows = parseCsv(fs.readFileSync(path.join(root, ".build/essential-historical-metadata.csv"), "utf8"));
  assert.equal(rows.length, 421);
  return rows.map((row) => {
    assert.match(row.fieldwork_end, /^\d{4}-\d{2}-\d{2}$/);
    for (const key of ["fieldwork_start", "publication_date"]) if (row[key]) assert.match(row[key], /^\d{4}-\d{2}-\d{2}$/);
    return { ...row, rollingN: row.voting_intention_n ? Number(row.voting_intention_n) : null,
      weeklyRawN: row.weekly_raw_n ? Number(row.weekly_raw_n) : null,
      sourceUrl: row.primary_source_url || row.pollster_web_release_url || row.preferred_source_url,
      publicationUrl: row.publication_source_url || row.primary_source_url || row.pollster_web_release_url || row.preferred_source_url };
  });
}

const one = (rows, label) => { assert.equal(rows.length, 1, `${label}: expected one match, found ${rows.length}`); return rows[0]; };
const distinct = (rows) => [...new Set(rows)];
const fieldSource = (source, field) => field === "published" ? source.publicationUrl : source.sourceUrl;

function sortEssentialSlots(rows, key) {
  const sorted = rows.filter((row) => row[key] === "Essential").sort((a, b) => {
    for (const field of ["date", "end", "field", "source"]) {
      const comparison = String(a[field] ?? "").localeCompare(String(b[field] ?? ""));
      if (comparison) return comparison;
    }
    return 0;
  });
  let i = 0;
  for (let j = 0; j < rows.length; j++) if (rows[j][key] === "Essential") rows[j] = sorted[i++];
  assert.equal(i, sorted.length);
}

function record(changes, target, object, patch, source) {
  const before = {}, after = {};
  for (const [key, value] of Object.entries(patch)) {
    if (Object.is(object[key], value)) continue;
    before[key] = object[key] ?? null;
    after[key] = value;
  }
  if (!Object.keys(after).length) return;
  changes.push({ target, before, after, source: source.notes });
  Object.assign(object, after);
}

function factRecord(source, field) {
  if (field === "start" && ESSENTIAL_UNCERTAIN_STARTS.has(source.fieldwork_end)) return null;
  const value = field === "start" ? source.fieldwork_start : field === "published" ? source.publication_date : source.rollingN;
  if (value == null || value === "") return null;
  return { house: "Essential", end: source.fieldwork_end, field, value,
    source: fieldSource(source, field), quote: field === "sample" ? source.notes : field === "published" ? source.publication_date_basis : source.notes };
}

function resolve(rows, source) {
  const cycles = [];
  for (const [cycle, polls] of Object.entries(rows.polls.cyclePolls)) {
    if (Number(cycle) > 2016) continue;
    const essential = polls.filter((p) => p.firm === "Essential" && p.date <= "2016-12-31");
    const candidates = [
      essential.filter((p) => p.date === source.fieldwork_end),
      source.publication_date ? essential.filter((p) => p.date === source.publication_date) : [],
      essential.filter((p) => [source.primary_source_url, source.pollster_web_release_url, source.fallback_article_url].some((url) => url && p.url === url)),
    ];
    const matches = candidates.find((group) => group.length > 0) || [];
    for (const poll of matches) cycles.push({ cycle, poll });
  }
  const historical = rows.history.polls.filter((p) => p.house === "Essential" && p.end <= "2016-12-31");
  const reconciled = historical.filter((p) => p.end === source.fieldwork_end
    && p.start === (source.fieldwork_start || null)
    && (source.rollingN == null || p.n === source.rollingN)
    && (!source.publication_date || p.published === source.publication_date));
  const candidates = [
    reconciled,
    historical.filter((p) => p.end === ESSENTIAL_HISTORY_ALIASES[source.fieldwork_end]),
    historical.filter((p) => p.end === source.fieldwork_end),
    historical.filter((p) => cycles.some(({ poll }) => p.end === poll.date)),
    source.publication_date ? historical.filter((p) => p.published === source.publication_date) : [],
  ];
  const history = candidates.find((group) => group.length > 0) || [];
  const approvals = [];
  for (const { cycle, poll } of cycles) {
    const key = APPROVAL_CYCLE[cycle];
    if (key) approvals.push(...(rows.polls.cycleApproval[key] || []).filter((p) => p.firm === "Essential" && p.date === poll.date));
  }
  const oldEnds = new Set([source.fieldwork_end, ...cycles.map(({ poll }) => poll.date), ...history.map((p) => p.end)]);
  return { source, cycles, history: distinct(history), approvals: distinct(approvals), oldEnds };
}

export function applyEssentialHistoricalMetadata(rows) {
  const changes = [];
  const assignments = rows.evidence.map((source) => resolve(rows, source));
  const usable = assignments.filter((item) => item.history.length > 0 && !ESSENTIAL_CONFLICT_HOLDS.has(item.source.fieldwork_end));
  const historyOnly = usable.filter((item) => item.cycles.length === 0).map((item) => item.source.fieldwork_end);
  const unresolved = assignments.filter((item) => ESSENTIAL_CONFLICT_HOLDS.has(item.source.fieldwork_end)).map((item) => item.source.fieldwork_end);
  assert.deepEqual(historyOnly, ["2008-03-30", "2008-07-19", "2008-07-26", "2008-08-18", "2008-10-19", "2009-03-09", "2010-08-19"]);
  assert.deepEqual(unresolved, ["2015-07-12", "2015-07-26"]);
  assert.equal(assignments.length, 421);
  assert.equal(usable.length, 419);

  for (const item of usable) {
    const history = one(item.history, `${item.source.fieldwork_end} history`);
    assert(item.cycles.every(({ poll }) => poll.firm === "Essential"));
    for (const { cycle, poll } of item.cycles) {
      if (poll.date === item.source.fieldwork_end && history.end === item.source.fieldwork_end) continue;
      const differences = ["alp", "lnp", "grn", "onp", "oth", "tpp_lnp", "tpp_alp"].filter((key) => poll[key] != null && history[key] != null && poll[key] !== history[key]);
      const allowedDifference = new Set(["2009-04-13", "2010-04-05"]).has(item.source.fieldwork_end);
      assert(differences.length === 0 || allowedDifference, `${cycle}|${item.source.fieldwork_end}: vote-fingerprint conflict ${differences.join(",")}`);
    }
  }
  for (const item of usable) {
    const source = item.source, end = source.fieldwork_end;
    for (const { cycle, poll } of item.cycles) {
      record(changes, `cyclePolls.${cycle}|${poll.date}`, poll, { date: end }, source);
      const primary = source.primary_source_url || source.pollster_web_release_url;
      if (primary) {
        if (!poll.url) record(changes, `cyclePolls.${cycle}|${end}|url`, poll, { url: primary }, source);
        else if (poll.url !== primary && !poll.releaseUrl) record(changes, `cyclePolls.${cycle}|${end}|release`, poll, { releaseUrl: primary }, source);
      }
    }
    for (const poll of item.approvals) record(changes, `cycleApproval|${poll.date}`, poll, { date: end }, source);
    const history = item.history[0];
    record(changes, `history-polls|${history.end}`, history, {
      start: ESSENTIAL_UNCERTAIN_STARTS.has(end) ? history.start || null : source.fieldwork_start || null,
      end,
      ...(source.rollingN == null ? {} : { n: source.rollingN }),
      ...(source.publication_date ? { published: source.publication_date } : {}),
    }, source);
    if (history.start && history.start > history.end) throw new Error(`${end}: fieldwork start is after its end`);
    if (history.published && history.published < history.end) throw new Error(`${end}: publication precedes fieldwork end`);

    for (const doc of rows.research) {
      const discarded = [];
      for (const wave of doc.data.waves) {
        if (wave.house !== "Essential" || !item.oldEnds.has(wave.end)) continue;
        if (wave.field === "start" && !source.fieldwork_start && !ESSENTIAL_UNCERTAIN_STARTS.has(end)) {
          record(changes, `${doc.name}|${wave.end}|remove-start`, wave, { value: null }, source);
          discarded.push(wave);
          continue;
        }
        record(changes, `${doc.name}|${wave.end}|${wave.field}`, wave, { end }, source);
      }
      if (discarded.length) doc.data.waves = doc.data.waves.filter((wave) => !discarded.includes(wave));
    }
  }

  const research = one(rows.research.filter((doc) => doc.name === "modern"), "modern research").data;
  for (const { source } of usable) {
    for (const field of ["start", "published", "sample"]) {
      const wanted = factRecord(source, field);
      if (!wanted) continue;
      const existing = research.waves.filter((wave) => fieldsMatch(wave, wanted));
      if (!existing.length) {
        research.waves.push(wanted);
        changes.push({ target: `modern|add|${source.fieldwork_end}|${field}`, before: null, after: wanted, source: source.notes });
      } else {
        for (const wave of existing) {
          const patch = field === "sample" ? { value: wanted.value, source: wanted.source, quote: wanted.quote }
            : { value: wanted.value, ...(wave.source ? {} : { source: wanted.source }), ...(wave.quote ? {} : { quote: wanted.quote }) };
          record(changes, `modern|${wave.end}|${field}`, wave, patch, source);
        }
      }
    }
  }

  const replacements = [
    [UNRESOLVED_PUBLICATION, "Essential publication dates not established by the recovered reports remain blank, principally Dec 2007–Aug 2008 and later waves whose report or publication post is not archived. Source: .build/essential-historical-metadata.csv, reconciled 2026-12-20."],
    [UNRESOLVED_SAMPLE, "Essential samples stay blank where the matching voting table has no separate denominator, including special single-week waves and the July 2015 conflict holds. The raw omnibus count never substitutes for that denominator. Source: .build/essential-historical-metadata.csv, reconciled 2026-12-20."],
  ];
  for (const [oldText, newText] of replacements) {
    if (research.unfilled.includes(oldText)) record(changes, "modern|unfilled|Essential", research, { unfilled: research.unfilled.map((line) => line === oldText ? newText : line) }, { notes: "Reconcile the unresolved list after the sourced historical import." });
  }
  const heldRows = [UNCERTAIN_START_NOTE, "Essential history 2015-06-01 stays as a separate legacy row: its figures conflict with the following weeks and it is not assigned to the recovered 2015-05-31 wave. The matching cycle/history pair is 2015-06-02 / legacy 2015-06-08, whose figures agree."];
  for (const note of heldRows) if (!research.conflicts.includes(note)) record(changes, "modern|conflicts|Essential", research, { conflicts: [...research.conflicts, note] }, { notes: note });
  sortEssentialSlots(research.waves, "house");
  const essentialHistory = rows.history.polls.filter((p) => p.house === "Essential");
  assert.equal(new Set(essentialHistory.map((p) => p.end)).size, essentialHistory.length, "history redating never collides two Essential records");
  sortEssentialSlots(rows.history.polls, "house");

  for (const { source } of usable) {
    const targets = rows.polls.cyclePolls["2016"].filter((p) => p.firm === "Essential" && p.date === source.fieldwork_end);
    assert(targets.length <= 1, `${source.fieldwork_end}: duplicate 2016-cycle Essential wave`);
    const final = rows.finalLinks.polls.find((p) => p.year === 2016 && p.firm === "Essential" && p.fieldEnd === source.fieldwork_end);
    if (final && source.publication_date) record(changes, `final-poll-links|2016|${source.fieldwork_end}`, final, { published: source.publication_date }, source);
    const earlier = rows.polls.cyclePolls["2019"].filter((p) => p.firm === "Essential" && p.date === source.fieldwork_end);
    assert(earlier.length <= 1, `${source.fieldwork_end}: duplicate 2019-cycle Essential wave`);
  }
  for (const p of rows.finalLinks.polls.filter((row) => row.year === 2013 && row.firm === "Essential")) {
    const source = rows.evidence.find((item) => item.fieldwork_end === p.fieldEnd);
    assert(source, "2013 final Essential matches a recovered original report");
    if (!p.published) record(changes, "final-poll-links|2013|Essential", p, { published: source.publication_date }, source);
  }

  for (const [cycle, polls] of Object.entries(rows.polls.cyclePolls)) {
    polls.sort((a, b) => a.date.localeCompare(b.date));
    const seen = new Set();
    for (const p of polls) {
      const key = `${p.date}|${p.firm}`;
      assert(!seen.has(key), `${cycle}: duplicate poll identity ${key}`);
      seen.add(key);
    }
  }
  for (const approvals of Object.values(rows.polls.cycleApproval)) approvals.sort((a, b) => a.date.localeCompare(b.date));
  return { changes, stats: { sources: 421, resolved: 412, imported: usable.length, historyOnly, held: unresolved.length, unresolved } };
}

function fieldsMatch(wave, wanted) {
  return wave.house === wanted.house && wave.end === wanted.end && wave.field === wanted.field;
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
  const state = {
    polls: read("data/polls.json"),
    history: read("data/history-polls-2004-2025.json"),
    finalLinks: read("data/final-poll-links.json"),
    evidence: readEssentialEvidence(ROOT),
    research: ["modern", "samples-2026-12-19"].map((name) => ({ name, data: read(`.build/analysis/csv-fill/research/${name}.json`) })),
  };
  const before = structuredClone(state);
  const result = applyEssentialHistoricalMetadata(state);
  console.log(JSON.stringify({ apply: process.argv.includes("--apply"), ...result.stats, changes: result.changes.length,
    byTarget: Object.entries(result.changes.reduce((out, change) => { const key = change.target.split("|")[0]; out[key] = (out[key] || 0) + 1; return out; }, {})), }, null, 2));
  if (process.argv.includes("--apply")) {
    writeJsonAtomic(path.join(ROOT, "data/polls.json"), state.polls);
    writeJsonAtomic(path.join(ROOT, "data/history-polls-2004-2025.json"), state.history);
    writeJsonAtomic(path.join(ROOT, "data/final-poll-links.json"), state.finalLinks);
    for (const doc of state.research) writeAtomic(path.join(ROOT, `.build/analysis/csv-fill/research/${doc.name}.json`), JSON.stringify(doc.data, null, 1) + "\n");
  } else {
    const votes = (p) => Object.fromEntries(VOTE_FIELDS.map((key) => [key, p[key]]));
    assert.deepEqual(state.polls.cyclePolls["2010"].filter((p) => p.firm !== "Essential").map(votes), before.polls.cyclePolls["2010"].filter((p) => p.firm !== "Essential").map(votes));
    console.log("dry run: no files written");
  }
}
