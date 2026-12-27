#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeAtomic } from "./extract-common.mjs";
import { CATALOGUE } from "./resolve-quarterly-catalogue.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const LIB_MODE = !process.argv[1] || path.resolve(process.argv[1]) !== fileURLToPath(import.meta.url);
const LABELS = {
  primary: "Voting intention, published first-preference shares",
  "preferred-pm": "Preferred prime minister",
  performance: "Leader job-performance rating",
};
const BOUNDED = "bounded-historical-evidence-only";
const NO_POPULATION = "prohibited: historical poll, leadership and subgroup aggregates, current crosstab-population rollers and modelled group totals";

export function evidenceRecord(wave, table) {
  const leaderSlug = table.leader ? `-${table.leader.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` : "";
  return {
    id: `resolve-quarterly-${table.id}${leaderSlug}`,
    pollster: "Resolve (pooled)",
    paper: "Sydney Morning Herald / The Age",
    title: `${wave.label}: ${table.group} ${table.measurement}`,
    sample: wave.sample,
    subgroupSamples: null,
    evidenceScope: table.measurement === "primary" ? BOUNDED : "subgroup-leadership-evidence-only; not ordinary leadership-wave input or group-primary shares",
    populationUse: NO_POPULATION,
    published: wave.published,
    publishedUtc: wave.publishedUtc,
    fieldworkPeriod: wave.label,
    dateStart: wave.dateStart,
    dateEnd: wave.date,
    datePrecision: wave.datePrecision,
    measurement: table.measurement,
    question: LABELS[table.measurement],
    dimension: table.kind,
    group: table.group,
    responses: table.responses,
    sourceUrl: table.source,
    evidenceArticle: wave.article,
    leader: table.leader ?? null,
    oppName: table.oppName ?? null,
    provenanceNotes: [...wave.provenanceNotes, ...table.notes],
    coverage: table.coverage,
    nativeLayout: table.native,
  };
}

export function buildEvidence(catalogue = CATALOGUE) {
  return catalogue.historicalWaves.flatMap((wave) => {
    if (!wave.tables.every((table) => table.measurement === "primary" || table.source || table.native?.proofs))
      throw new Error(`${wave.id}: group table lacks source evidence`);
    return wave.tables.map((table) => evidenceRecord(wave, table));
  });
}

function upsert(rows, record) {
  const at = rows.findIndex((r) => r.id === record.id);
  if (at < 0) rows.push(record);
  else if (JSON.stringify(rows[at]) !== JSON.stringify(record)) throw new Error(`${record.id}: source figure or provenance changed`);
}

export async function run(overrides = {}) {
  const ctx = {
    outPath: path.join(ROOT, "data", "newspapers-group-tables.json"),
    writeFiles: !process.argv.includes("--check"),
    ...overrides,
  };
  const doc = JSON.parse(fs.readFileSync(ctx.outPath, "utf8"));
  const primary = buildEvidence().filter((r) => r.measurement === "primary");
  const leadership = buildEvidence().filter((r) => r.measurement !== "primary");
  for (const r of primary) upsert(doc.tables, r);
  doc.pooledLeadershipTables ??= [];
  for (const r of leadership) upsert(doc.pooledLeadershipTables, r);
  const output = JSON.stringify(doc, null, 1) + "\n";
  const changed = !fs.existsSync(ctx.outPath) || fs.readFileSync(ctx.outPath, "utf8") !== output;
  if (changed && ctx.writeFiles) writeAtomic(ctx.outPath, output);
  return { changed, primary: primary.length, leadership: leadership.length, historical: CATALOGUE.historicalWaves.length };
}

if (!LIB_MODE) run().then((r) => console.log(`RESOLVE_HISTORICAL_EVIDENCE_STATUS ${JSON.stringify(r)}`)).catch((e) => {
  console.error(`RESOLVE_HISTORICAL_EVIDENCE_GUARD ${String(e?.stack || e).slice(0, 700)}`);
  process.exit(2);
});
