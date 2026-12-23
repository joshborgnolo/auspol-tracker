import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";
import { splitsTable } from "../extract-leader-splits.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const EVIDENCE = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newspoll-leadership-evidence.json"), "utf8"));
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const valueOf = (text) => text === "" ? null : Number(text);
// Quoted fields (adjudicated.csv's free-text basis column) may hold commas.
const splitLine = (line) => {
  const out = [];
  let cell = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === ",") { out.push(cell); cell = ""; }
    else cell += ch;
  }
  out.push(cell);
  return out;
};
const csv = (file, body = null) => {
  const lines = (body ?? fs.readFileSync(path.join(ROOT, file), "utf8")).trimEnd().split("\n");
  const names = splitLine(lines.shift());
  return { names, rows: lines.map((line) => {
    const cells = splitLine(line);
    assert(cells.length <= names.length, `${file}: row has more cells than the header: ${line}`);
    return Object.fromEntries(cells.map((value, i) => [names[i], value]));
  }) };
};
const quote = (value) => /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
const csvText = ({ names, rows }) => [names.join(","), ...rows.map((r) => names.map((n) => quote(String(r[n] ?? ""))).join(","))].join("\n") + "\n";
function preserveSourceOrder(file, table) {
  const baseline = csv(file, execFileSync("git", ["show", `HEAD:${file}`], { cwd: ROOT, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 })).rows;
  const key = (row) => [row.date, row.house, row.role, row.leader].join("|");
  const rank = new Map(baseline.map((row, index) => [key(row), index]));
  const oppositionStart = baseline.findIndex((row) => row.role === "opp");
  const priority = (row) => rank.get(key(row)) ?? (file.endsWith("user-splits.csv") && row.role === "pm" && oppositionStart >= 0 ? oppositionStart - 0.5 : baseline.length);
  return [...table.rows].sort((a, b) => priority(a) - priority(b));
}
const NAME_KEYS = { Turnbull: "malcolm_turnbull", Shorten: "bill_shorten", Morrison: "scott_morrison", Albanese: "anthony_albanese" };
const RELEASE_DATE = { "2018-08-26": "2018-08-26", "2019-05-11": "2019-05-12", "2022-04-17": "2022-04-18" };

export function applyNewspollLeadership({ apply = false, inputData = null } = {}) {
  const data = inputData ? structuredClone(inputData) : read("data/polls.json");
  const changes = [];
  const accidental = data.cycleApproval["2019"].filter((row) => row.firm === "Newspoll" && row.date === "2022-04-17" && row.pmNet == null && row.oppNet == null && row.pmPpm === 44 && row.oppPpm === 37);
  if (accidental.length) {
    assert.equal(accidental.length, 1, "one accidental date-only preferred-PM row");
    assert.deepEqual(Object.keys(accidental[0]).sort(), ["date", "firm", "oppPpm", "pmPpm"]);
    data.cycleApproval["2019"] = data.cycleApproval["2019"].filter((row) => row !== accidental[0]);
    changes.push({ target: "2019|2022-04-17", field: "duplicate publication alias", before: { pmPpm: 44, oppPpm: 37 }, after: null });
  }
  const byKey = (collection, key) => new Map(collection.map((r) => [key(r), r]));
  const update = (row, field, value, key) => {
    if (row[field] != null && row[field] !== value) throw new Error(`${key}: conflicting ${field}, ${row[field]} vs ${value}`);
    if (row[field] !== value) changes.push({ target: key, field, before: row[field] ?? null, after: value });
    row[field] = value;
  };
  const cycleApproval = (cycle, date) => {
    const found = data.cycleApproval[cycle].filter((r) => r.firm === "Newspoll" && r.date === date);
    if (found.length > 1) throw new Error(`${cycle}/${date}: duplicate leadership row`);
    if (found.length === 1) return found[0];
    const row = { date, firm: "Newspoll" };
    data.cycleApproval[cycle].push(row);
    data.cycleApproval[cycle].sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));
    return row;
  };

  for (const r of EVIDENCE.satisfaction.filter((entry) => entry.date < "2025-05-03")) {
    const found = data.cycleApproval["2016"].filter((p) => p.firm === "Newspoll" && p.date === r.date);
    assert.equal(found.length, 1, `${r.date}: exact historical rating identity`);
    assert.equal(found[0].oppNet, r.satisfied - r.dissatisfied, `${r.date}: supplied pair must reproduce the already stored net`);
    assert.equal(r.leader, "Shorten");
  }
  for (const r of EVIDENCE.satisfaction.filter((entry) => entry.date >= "2025-05-03")) {
    const found = data.approval.filter((p) => p.firm === "Newspoll" && p.date === r.date);
    assert.equal(found.length, 1, `${r.date}: exact current leadership identity`);
    const row = found[0];
    assert.equal(row.oppName, r.leader, `${r.date}: correct opposition leader`);
    assert.equal(row.opp, r.satisfied - r.dissatisfied, `${r.date}: supplied split reproduces the stored net`);
    if (row.detail?.opp && ((row.detail.opp.app !== r.satisfied || row.detail.opp.dis !== r.dissatisfied))) throw new Error(`${r.date}: do not overwrite conflicting gross detail`);
    const detail = { ...(row.detail || {}) };
    detail.opp = { app: r.satisfied, dis: r.dissatisfied };
    if (JSON.stringify(row.detail) !== JSON.stringify(detail)) changes.push({ target: `approval|${r.date}`, field: "detail.opp", before: row.detail?.opp || null, after: detail.opp });
    row.detail = detail;
  }

  for (const r of EVIDENCE.preferredPm) {
    const bucket = r.date < "2016-07-01" ? "2013" : r.date < "2019-05-18" ? "2016" : "2019";
    const leadershipDate = RELEASE_DATE[r.date] || r.date;
    const row = cycleApproval(bucket, leadershipDate);
    const key = `${bucket}|${leadershipDate}`;
    update(row, "pmPpm", r.sharePm, key);
    update(row, "oppPpm", r.shareOpp, key);
    if (leadershipDate === "2019-05-12") {
      update(row, "pmNet", 0, key);
      update(row, "oppNet", -10, key);
    }
    assert(!r.publication || row.date === leadershipDate, `${key}: publication semantics retained`);
  }
  const easter = cycleApproval("2013", EVIDENCE.easter2015AggregateExcluded.date);
  assert(easter.pmPpm == null && easter.oppPpm == null, "2015 Easter aggregate must not become a standalone preferred-PM reading");

  const userSplits = csv(".build/leader-splits-src/newspoll-2019-user-splits.csv");
  for (const r of [
    { date: "2019-05-11", role: "pm", leader: "Morrison", approve: 44, disapprove: 44, uncommitted: 12 },
    { date: "2019-05-11", role: "opp", leader: "Shorten", approve: 39, disapprove: 49, uncommitted: 12 },
  ]) {
    r.house = "newspoll";
    for (const key of ["approve", "disapprove", "uncommitted"]) r[key] = String(r[key]);
    const existing = userSplits.rows.filter((p) => p.date === r.date && p.house === r.house && p.role === r.role);
    assert(existing.length <= 1, `${r.date}:${r.role}: unique gross row`);
    if (!existing.length) userSplits.rows.push(r);
    else assert.deepEqual(existing[0], r, `${r.date}: user-supplied gross figure matches its prior record`);
  }
  userSplits.rows = preserveSourceOrder(".build/leader-splits-src/newspoll-2019-user-splits.csv", userSplits);

  const adjudicated = csv(".build/leader-splits-src/adjudicated.csv");
  const reconstructed = EVIDENCE.satisfaction.find((r) => r.date === "2017-09-25");
  assert.equal(reconstructed.approve, undefined);
  const rating = { date: reconstructed.date, house: "newspoll", role: "opp", leader: "Shorten", approve: String(reconstructed.satisfied), disapprove: String(reconstructed.dissatisfied), source_url: reconstructed.url };
  const prior = adjudicated.rows.filter((r) => r.date === rating.date && r.house === rating.house && r.role === rating.role);
  assert(prior.length <= 1, "2017: one reconstructed opposition split");
  if (!prior.length) adjudicated.rows.push(rating);
  else {
    const pinned = Object.fromEntries(Object.keys(rating).map((key) => [key, prior[0][key]]));
    assert.deepEqual(pinned, rating, "2017: reconstructed gross split is preserved verbatim when re-run");
    if (adjudicated.names.includes("basis"))
      assert.match(prior[0].basis, /^Reconstructed\b/, "2017: the split keeps its stated reconstruction basis");
  }
  adjudicated.rows = preserveSourceOrder(".build/leader-splits-src/adjudicated.csv", adjudicated);

  const better = csv("data/newspoll-better-pm.csv");
  const pmHeader = NAME_KEYS;
  for (const r of EVIDENCE.preferredPm) {
    if (r.date < "2015-12-06") throw new Error("scope excludes importing the 2015 Easter aggregate");
    const matches = better.rows.filter((row) => row.date === r.date);
    assert(matches.length <= 1, `${r.date}: one canonical preferred-PM record`);
    const row = matches[0] || { date: r.date };
    for (const name of better.names) {
      if (!(name in row)) row[name] = "";
    }
    row[pmHeader[r.pm]] = String(r.sharePm);
    row[pmHeader[r.opp]] = String(r.shareOpp);
    row.uncommitted = String(100 - r.sharePm - r.shareOpp);
    if (r.uncommitted != null) assert.equal(row.uncommitted, String(r.uncommitted), `${r.date}: correct reported/residual uncommitted`);
    if (/^derived\b/.test(r.residual)) assert.equal(row.uncommitted, String(100 - r.sharePm - r.shareOpp), `${r.date}: only arithmetic uncommitted, not a separately printed share`);
    if (!matches.length) better.rows.push(row);
    else assert.deepEqual(row, matches[0], `${r.date}: existing canonical preferred-PM figures are preserved`);
  }
  better.rows.sort((a, b) => a.date.localeCompare(b.date) || a.firm?.localeCompare?.(b.firm) || 0);

  const group = read("data/newspapers-group-tables.json");
  const q = EVIDENCE.quarterly2017Aggregate;
  const pooled = {
    id: q.id,
    pollster: "Newspoll (pooled)",
    paper: "The Australian",
    published: q.published,
    period: q.period,
    sample: q.sample,
    sourceUrl: q.sourceUrl,
    sourceRole: "Contemporaneous report of the supplied Australian quarterly archive figures; Poll Bludger retained separately, not recast as a single-wave poll",
    pool: q.pool,
    populationUse: "prohibited: ordinary waves, individual-wave sample assignment or weighting, and synthetic marginal/reweighting calculations",
    evidenceScope: "separate quarterly aggregate preferred-PM evidence only; excluded from ordinary VI and cycleApproval waves",
    preferredPm: { Turnbull: q.sharePm, Shorten: q.shareOpp, uncommitted: q.uncommitted },
    subgroupSamples: null,
    method: null,
    dateStart: null,
    dateEnd: null,
  };
  const priorPooled = group.pooledLeadershipTables.filter((r) => r.id === q.id);
  assert(priorPooled.length <= 1, `${q.id}: unique quarterly identity`);
  if (!priorPooled.length) group.pooledLeadershipTables.push(pooled);
  else assert.deepEqual(priorPooled[0], pooled, `${q.id}: aggregate replay preserves facts without duplication`);

  const last = data.cycleApproval["2019"].find((r) => r.date === "2022-04-03");
  assert.equal(last.pmPpm, 43, "existing early April PPM is retained unchanged");
  assert.equal(last.oppPpm, 42, "existing early April opposition PPM is retained unchanged");
  const sixChecks = EVIDENCE.satisfaction.filter((r) => r.date >= "2025-05-03");
  assert.equal(sixChecks.length, 5);

  const files = new Map();
  if (changes.length || inputData === null) {
    files.set("data/polls.json", JSON.stringify(data, null, 2) + "\n");
    files.set(".build/leader-splits-src/newspoll-2019-user-splits.csv", csvText(userSplits));
    files.set(".build/leader-splits-src/adjudicated.csv", csvText(adjudicated));
    files.set("data/newspoll-better-pm.csv", csvText(better));
    files.set("data/newspapers-group-tables.json", JSON.stringify(group, null, 1) + "\n");
  }
  if (apply) {
    for (const [file, text] of files) writeAtomic(path.join(ROOT, file), text);
    for (const file of ["newspoll-better-pm.csv", "newspapers-group-tables.json"]) assert(fs.existsSync(path.join(ROOT, "data", file)));
    const splits = splitsTable();
    writeAtomic(path.join(ROOT, "data/leader-splits.csv"), splits);
  }
  return { applied: apply, changes, payloads: files };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { payloads, ...result } = applyNewspollLeadership({ apply: process.argv.includes("--apply") });
  console.log(JSON.stringify(result, null, 2));
}
