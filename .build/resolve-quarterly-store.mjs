#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { clean, fetchText, writeAtomic } from "./extract-common.mjs";
import { CATALOGUE, buildCatalogue } from "./resolve-quarterly-catalogue.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const LIB_MODE = !process.argv[1] || path.resolve(process.argv[1]) !== fileURLToPath(import.meta.url);

export async function run(overrides = {}) {
  const ctx = {
    outPath: path.join(ROOT, "data", "resolve-quarterly.json"),
    writeFiles: !process.argv.includes("--check"),
    fetchText: async (url) => (await fetchText(url)).text,
    verifyNative: process.argv.includes("--live"),
    ...overrides,
  };
  const previous = fs.existsSync(ctx.outPath) ? JSON.parse(fs.readFileSync(ctx.outPath, "utf8")) : { waves: [] };
  const latest = previous.waves.find((w) => w.date === "2026-12-05");
  const waves = previous.waves.filter((w) => w.date === "2026-03-14" || w.date === "2026-06-13" || w.date === "2026-09-12");
  if (!latest) throw new Error("Q4 2026 record missing before historical catalogue storage");
  const catalogue = ctx.verifyNative ? await buildCatalogue({ fetchText: ctx.fetchText }) : CATALOGUE;
  const store = {
    _about: "Resolve Political Monitor pooled quarters and their source-native subgroup tables. waves holds the current (2026) releases ingested by the site's NO_AGG poll rows. historicalWaves, noStandaloneArticle and rollingAnalysis preserve source evidence without entering the ordinary vote, group or leadership aggregates. Independents, United Australia and Others are distinct. No residual-derived figures.",
    waves: [...waves, latest].sort((a, b) => a.date.localeCompare(b.date)),
    seriesDefinition: catalogue.seriesDefinition,
    historicalWaves: catalogue.historicalWaves,
    noStandaloneArticle: catalogue.noStandaloneArticle,
    rollingAnalysis: catalogue.rollingAnalysis,
  };
  const output = JSON.stringify(store, null, 2) + "\n";
  const changed = !fs.existsSync(ctx.outPath) || fs.readFileSync(ctx.outPath, "utf8") !== output;
  if (changed && ctx.writeFiles) writeAtomic(ctx.outPath, output);
  return { changed, current: store.waves.length, historical: store.historicalWaves.length, gaps: store.noStandaloneArticle.length, rollingTables: store.rollingAnalysis.tables.length, verifiedNative: ctx.verifyNative };
}

if (!LIB_MODE) run().then((r) => console.log(`RESOLVE_QUARTERLY_STORE_STATUS ${JSON.stringify(r)}`)).catch((e) => {
  console.error(`RESOLVE_QUARTERLY_STORE_GUARD ${String(e?.stack || e).slice(0, 900)}`);
  process.exit(2);
});
