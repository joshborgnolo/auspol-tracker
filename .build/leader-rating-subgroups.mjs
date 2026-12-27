#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeAtomic } from "./extract-common.mjs";
import { buildWaves as resolveWaves } from "./leader-subgroups-resolve.mjs";
import { buildWaves as demosauWaves } from "./leader-subgroups-demosau.mjs";
import { buildWaves as essentialWaves } from "./leader-subgroups-essential.mjs";
import { buildWaves as freshwaterWaves } from "./leader-subgroups-freshwater.mjs";
import { buildWaves as redbridgeWaves } from "./leader-subgroups-redbridge.mjs";
import { essentialArchiveRatingWaves, newspollPastRatingWaves, nielsenRatingWaves } from "./leader-subgroups-past.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const LIB_MODE = !process.argv[1] || path.resolve(process.argv[1]) !== fileURLToPath(import.meta.url);
const LANES = [resolveWaves, demosauWaves, essentialWaves, freshwaterWaves, redbridgeWaves, essentialArchiveRatingWaves, nielsenRatingWaves, newspollPastRatingWaves];
const HOUSE_ORDER = ["Resolve", "DemosAU", "Essential", "Freshwater Strategy", "RedBridge/Accent", "Nielsen", "Newspoll"];

export const recordId = (wave, leader) => [wave.house, wave.date, wave.measure, leader.leader].join("|");
export const subgroupCount = (leader) => Object.values(leader.dims).reduce((n, groups) => n + Object.keys(groups).length, 0);

export async function buildStore() {
  const waves = (await Promise.all(LANES.map((build) => Promise.resolve(build())))).flat();
  const ids = new Set();
  for (const wave of waves) {
    for (const leader of wave.leaders) {
      const id = recordId(wave, leader);
      if (ids.has(id)) throw new Error(`duplicate leader-rating record ${id}`);
      ids.add(id);
    }
  }
  waves.sort((a, b) => HOUSE_ORDER.indexOf(a.house) - HOUSE_ORDER.indexOf(b.house)
    || a.date.localeCompare(b.date) || a.measure.localeCompare(b.measure));
  const houses = HOUSE_ORDER.map((house) => {
    const own = waves.filter((w) => w.house === house);
    const leaders = own.flatMap((w) => w.leaders);
    const figures = leaders.flatMap((leader) => [
      ...Object.values(leader.total),
      ...Object.values(leader.dims).flatMap((groups) => Object.values(groups).flatMap((cell) => Object.values(cell))),
    ]);
    if (figures.some((v) => v != null && (typeof v !== "number" || !Number.isFinite(v))))
      throw new Error(`${house}: a stored figure is not finite or null`);
    return {
      house,
      waves: own.length,
      leaders: leaders.length,
      people: new Set(leaders.map((l) => l.leader)).size,
      nationalObservations: leaders.length,
      subgroupObservations: leaders.reduce((n, l) => n + subgroupCount(l), 0),
      measures: [...new Set(own.map((w) => w.measure))],
      firstDate: own.map((w) => w.date).sort()[0] ?? null,
      lastDate: own.map((w) => w.date).sort().at(-1) ?? null,
    };
  });
  return {
    _about: "Federal leader-rating subpopulation tables, deterministically rebuilt by .build/leader-rating-subgroups.mjs from the cited pollster sources. House-specific questions and response schemas are preserved; performance approval, approval, satisfaction, favourability and positive/neutral/negative opinion are not interchangeable as levels. No inferred subgroup bases or missing gross cells. This term's waves are read by .build/data-step/leader-groups.mjs, as each group's gap from all voters in the same poll, for the leadership page's groups; earlier terms' are stored only. Newspoll here is 2013 to 2025; its quarters since the 2025 election are in data/newspoll-quarterly-leadership.json.",
    houses,
    waves,
  };
}

const waveMeta = (wave) => Object.fromEntries(Object.entries(wave).filter(([key]) => key !== "leaders"));

export function guardAgainstDrift(store, previous) {
  const current = new Map(store.waves.flatMap((w) => w.leaders.map((l) => [recordId(w, l), { wave: waveMeta(w), leader: l }])));
  for (const oldWave of previous?.waves ?? []) {
    for (const old of oldWave.leaders ?? []) {
      const id = recordId(oldWave, old);
      const next = current.get(id);
      if (!next) throw new Error(`${id}: previously stored record disappeared`);
      if (JSON.stringify(next) !== JSON.stringify({ wave: waveMeta(oldWave), leader: old }))
        throw new Error(`${id}: live source figures, labels or provenance drifted`);
    }
  }
}

export async function run(overrides = {}) {
  const ctx = {
    outPath: path.join(ROOT, "data", "leader-rating-subgroups.json"),
    writeFiles: !process.argv.includes("--check"),
    ...overrides,
  };
  const store = await buildStore();
  const previous = fs.existsSync(ctx.outPath) ? JSON.parse(fs.readFileSync(ctx.outPath, "utf8")) : null;
  guardAgainstDrift(store, previous);
  const output = JSON.stringify(store, null, 2) + "\n";
  const changed = !previous || fs.readFileSync(ctx.outPath, "utf8") !== output;
  if (changed && ctx.writeFiles) writeAtomic(ctx.outPath, output);
  return {
    changed,
    waves: store.waves.length,
    leaders: store.houses.reduce((n, h) => n + h.leaders, 0),
    subgroupObservations: store.houses.reduce((n, h) => n + h.subgroupObservations, 0),
    houses: Object.fromEntries(store.houses.map((h) => [h.house, h])),
  };
}

if (!LIB_MODE) {
  run().then((r) => console.log(`LEADER_SUBGROUP_STATUS ${JSON.stringify(r)}`)).catch((e) => {
    console.error(`LEADER_SUBGROUP_GUARD ${String(e?.stack || e).slice(0, 900)}`);
    console.log(`LEADER_SUBGROUP_STATUS ${JSON.stringify({ changed: false, guard: String(e.message || e).slice(0, 300) })}`);
    process.exit(2);
  });
}
