import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";
import { norm, paragraphsOf } from "../newspoll-read.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const MANIFEST = path.join(ROOT, ".build/newspoll-src/recovery/leadership-gap-evidence.json");

function csvObjects(file) {
  const [head, ...rows] = fs.readFileSync(file, "utf8").trim().split("\n").map((line) => line.split(","));
  return rows.map((cells) => Object.fromEntries(head.map((key, i) => [key, cells[i]])));
}

function readJson(file) { return JSON.parse(fs.readFileSync(file, "utf8")); }
function numberCell(row, key) {
  assert(row && Object.hasOwn(row, key), `missing CSV field ${key}`);
  return row[key] === "" ? null : Number(row[key]);
}
function hasNumber(text, value) {
  const n = String(value).replaceAll(".", "\\.");
  return new RegExp(`(?:^|[^0-9.])${n}(?:$|[^0-9.])`).test(text);
}

const htmlCache = new Map();
function proveHtml(spec, root) {
  const file = path.join(root, spec.file);
  assert(fs.existsSync(file), `missing cached release ${spec.file}`);
  if (!htmlCache.has(file)) htmlCache.set(file, paragraphsOf(fs.readFileSync(file, "utf8")).map(norm));
  const quotes = (Array.isArray(spec.quote) ? spec.quote : [spec.quote]).map(norm);
  for (const quote of quotes)
    assert(htmlCache.get(file).some((p) => p.includes(quote)), `${spec.date}: recovered quote not in ${spec.file}`);
  const evidence = quotes.join(" ");
  // A reconstruction cites the next wave's printed endpoint, not its derived target.
  const directDis = spec.kind === "reconstructedSplit" ? spec.nextDis : spec.dis;
  for (const value of [spec.app, directDis, spec.pmPpm, spec.oppPpm].filter((v) => v != null))
    assert(hasNumber(evidence, value), `${spec.date}: ${value} is not printed in its cited quote`);
}

export function applyRecoveries({ data, root = ROOT, manifest = readJson(MANIFEST) }) {
  const ppmCsv = csvObjects(path.join(root, "data/newspoll-better-pm.csv"));
  const netCsv = csvObjects(path.join(root, "data/newspoll-leader-net-satisfaction.csv"));
  const splitCsv = csvObjects(path.join(root, "data/leader-splits.csv"));
  const groupsFile = path.join(root, "data/newspapers-group-tables.json");
  // Newspoll's quarterly pools are published on their own dates; they are kept
  // in the group store and must never be recast as an ordinary wave.
  const pooledDates = new Set(fs.existsSync(groupsFile)
    ? (readJson(groupsFile).pooledLeadershipTables || [])
      .filter((r) => /^newspoll-/.test(r.id) && r.published).map((r) => r.published)
    : []);
  const unrecoveredKeys = new Set((manifest.unrecovered || []).map((u) => `${u.cycle}|${u.date}`));
  const changes = [];
  const record = (spec, detail) => changes.push({ kind: spec.kind, cycle: spec.cycle ?? null, date: spec.date, ...detail });

  function fill(row, field, value, spec) {
    if (row[field] != null) {
      assert.equal(row[field], value, `${spec.date}/${field}: refusing to overwrite an existing figure`);
      return;
    }
    if (value != null) {
      assert(Number.isFinite(value), `${spec.date}/${field}: non-numeric value`);
      if (!["pmNet", "oppNet"].includes(field)) assert(value >= 0, `${spec.date}/${field}: negative share`);
    }
    row[field] = value;
    record(spec, { field, value });
  }

  function cycleRow(spec) {
    const table = data.cycleApproval[spec.cycle];
    assert(Array.isArray(table), `missing cycleApproval ${spec.cycle}`);
    const matches = table.filter((r) => r.firm === "Newspoll" && r.date === spec.date);
    assert(matches.length <= 1, `${spec.cycle}/${spec.date}: duplicate Newspoll leadership rows`);
    if (matches.length) return matches[0];
    assert(spec.insert, `${spec.cycle}/${spec.date}: target wave is missing and is not a permitted new row`);
    assert(!pooledDates.has(spec.date), `${spec.cycle}/${spec.date}: a quarterly aggregate is not an ordinary wave`);
    const row = { date: spec.date, firm: "Newspoll", pmNet: null, oppNet: null, pmPpm: null, oppPpm: null };
    table.push(row);
    table.sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));
    record(spec, { insertedCycleRow: true });
    return row;
  }

  for (const spec of manifest.recoveries) {
    assert(!unrecoveredKeys.has(`${spec.cycle}|${spec.date}`), `${spec.cycle}/${spec.date}: listed as intentionally unrecovered`);
    if (spec.kind === "currentSplit" || spec.kind === "csvCurrentSplit") {
      if (spec.kind === "currentSplit") proveHtml(spec, root);
      else {
        const matches = splitCsv.filter((r) => r.date === spec.sourceDate && r.house === "newspoll"
          && r.role === "pm" && Number(r.approve) === spec.app && Number(r.disapprove) === spec.dis && r.source === "AEForecasts");
        assert.equal(matches.length, 1, `${spec.date}: the expected archive split is not identifiable`);
      }
      assert(spec.app + spec.dis <= 100.5, `${spec.date}: gross split sums past 100`);
      const row = data.approval.find((r) => r.firm === "Newspoll" && r.date === spec.date);
      assert(row, `current leader wave ${spec.date} is absent`);
      assert.equal(row[spec.slot], spec.app - spec.dis, `${spec.date}/${spec.slot}: split does not reproduce the stored net`);
      row.detail ||= {};
      const before = row.detail[spec.slot];
      if (before) assert.deepEqual(before, { app: spec.app, dis: spec.dis }, `${spec.date}/${spec.slot}: do not displace the existing split`);
      else {
        row.detail[spec.slot] = { app: spec.app, dis: spec.dis };
        record(spec, { slot: spec.slot, app: spec.app, dis: spec.dis });
      }
      continue;
    }

    if (spec.kind === "reconstructedSplit") {
      proveHtml(spec, root);
      assert.equal(spec.nextDis - 2, spec.dis, `${spec.date}: the next-wave movement does not yield the reconstructed dissatisfaction share`);
      const row = cycleRow(spec);
      assert.equal(row.oppNet, spec.app - spec.dis, `${spec.date}: reconstruction does not reproduce the September net`);
      const split = splitCsv.find((r) => r.date === spec.date && r.house === "newspoll" && r.role === "opp" && r.leader === "Shorten"
        && r.source === "Reconstructed" && Number(r.approve) === spec.app && Number(r.disapprove) === spec.dis);
      assert(split, `${spec.date}: generated reconstruction provenance or figures are missing`);
      for (const [field, value] of [["url", spec.url], ["sourceNote", spec.derivation]]) {
        if (row[field] != null) assert.equal(row[field], value, `${spec.date}/${field}: do not replace existing provenance`);
        else {
          row[field] = value;
          record(spec, { field, reconstructed: true });
        }
      }
      continue;
    }

    if (spec.kind === "htmlPpm") {
      proveHtml(spec, root);
      assert(spec.pmPpm + spec.oppPpm <= 100.5, `${spec.date}: preferred-PM pair sums past 100`);
      const row = cycleRow(spec);
      fill(row, "pmPpm", spec.pmPpm, spec);
      fill(row, "oppPpm", spec.oppPpm, spec);
      continue;
    }

    assert.equal(spec.kind, "csvPpm", `unknown recovery kind ${spec.kind}`);
    const ppm = ppmCsv.find((r) => r.date === spec.date);
    assert(ppm, `${spec.date}: preferred-PM CSV wave is missing`);
    const pmPpm = numberCell(ppm, spec.pmColumn), oppPpm = numberCell(ppm, spec.oppColumn);
    assert(Number.isFinite(pmPpm) && Number.isFinite(oppPpm), `${spec.date}: incomplete preferred-PM CSV pair`);
    assert(pmPpm + oppPpm <= 100.5, `${spec.date}: preferred-PM CSV pair sums past 100`);
    assert(Number(ppm.uncommitted) >= 0 && pmPpm + oppPpm + Number(ppm.uncommitted) === 100, `${spec.date}: preferred-PM CSV row does not reconcile`);
    const row = cycleRow(spec);
    fill(row, "pmPpm", pmPpm, spec);
    fill(row, "oppPpm", oppPpm, spec);

    if (spec.includeNets) {
      const net = netCsv.find((r) => r.date === spec.date);
      assert(net, `${spec.date}: net-satisfaction CSV wave is missing`);
      fill(row, "pmNet", numberCell(net, spec.pmColumn), spec);
      fill(row, "oppNet", numberCell(net, spec.oppColumn), spec);
    }
    if (spec.splitProof) proveHtml(spec.splitProof, root);
    for (const expected of spec.splitChecks || []) {
      const matches = splitCsv.filter((r) => Math.abs(Date.parse(r.date) - Date.parse(expected.date)) <= 3 * 86400000
        && r.house === "newspoll" && r.role === expected.role
        && Number(r.approve) === expected.app && Number(r.disapprove) === expected.dis);
      assert.equal(matches.length, 1, `${expected.date}/${expected.role}: the split already on file must match its raw evidence`);
      const net = expected.role === "pm" ? row.pmNet : row.oppNet;
      assert.equal(net, expected.app - expected.dis, `${expected.date}/${expected.role}: split does not reproduce the wave's net`);
    }
  }

  return { changes, insertedCycleRows: changes.filter((c) => c.insertedCycleRow).length, unrecovered: manifest.unrecovered };
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const apply = process.argv.includes("--apply");
  const file = path.join(ROOT, "data/polls.json");
  const data = readJson(file);
  const report = applyRecoveries({ data });
  const changed = report.changes.length > 0;
  if (apply && changed) writeAtomic(file, JSON.stringify(data, null, 2) + "\n");
  console.log(JSON.stringify({ apply, changed, ...report }, null, 2));
}
