#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeAtomic } from "./extract-common.mjs";
import { mergeHouses } from "./leader-store-merge.mjs";
import { buildWaves as resolveWaves } from "./leader-subgroups-resolve.mjs";
import { buildWaves as demosauWaves } from "./leader-subgroups-demosau.mjs";
import { buildWaves as essentialWaves } from "./leader-subgroups-essential.mjs";
import { buildWaves as freshwaterWaves } from "./leader-subgroups-freshwater.mjs";
import { buildWaves as redbridgeWaves } from "./leader-subgroups-redbridge.mjs";
import { essentialArchiveRatingWaves, newspollPastRatingWaves, nielsenRatingWaves } from "./leader-subgroups-past.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const LIB_MODE = !process.argv[1] || path.resolve(process.argv[1]) !== fileURLToPath(import.meta.url);
/* A house in the field takes in each new poll by itself, and one that can't be read doesn't hold up the others:
   the rules are in leader-store-merge.mjs. `notice` hears what a reader left out. */
export const HOUSES = {
  "Resolve": (notice) => resolveWaves({ notice }),
  "DemosAU": (notice) => demosauWaves({ notice }),
  "Essential": async (notice) => [...await essentialWaves({ notice }), ...essentialArchiveRatingWaves()],
  "Freshwater Strategy": (notice) => freshwaterWaves(undefined, { notice }),
  "RedBridge/Accent": (notice) => redbridgeWaves({ notice }),
  "Nielsen": () => nielsenRatingWaves(),
  "Newspoll": () => newspollPastRatingWaves(),
};
const HOUSE_ORDER = Object.keys(HOUSES);

export const recordId = (wave, leader) => [wave.house, wave.date, wave.measure, leader.leader].join("|");
export const subgroupCount = (leader) => Object.values(leader.dims).reduce((n, groups) => n + Object.keys(groups).length, 0);

// `leaders` stays as an empty place, so a wave's fields keep their order
const waveMeta = (wave) => ({ ...wave, leaders: undefined });
const waveKey = (wave) => [wave.house, wave.date, wave.measure, wave.question].join("|");
const flat = (waves) => waves.flatMap((w) => w.leaders.map((leader) => ({ ...waveMeta(w), leader })));

/* previous is the store on file, if any; houses stands in for the readers in the tests */
export async function buildStore({ previous = null, houses: readers = HOUSES, accept = false } = {}) {
  const metaNow = new Map();
  const report = await mergeHouses({
    houses: Object.fromEntries(Object.entries(readers).map(([house, build]) => [house, async (notice) => {
      const now = await build(notice);
      for (const w of now) metaNow.set(waveKey(w), waveMeta(w));
      return flat(now);
    }])),
    previous: flat(previous?.waves ?? []), idOf: (r) => recordId(r, r.leader), houseOf: (r) => r.house, accept,
  });
  const failed = new Set(report.problems.map((p) => p.split(":")[0])), byKey = new Map();
  for (const { leader, ...meta } of report.readings) {
    const key = waveKey(meta);
    if (!byKey.has(key)) byKey.set(key, { ...(!failed.has(meta.house) && metaNow.get(key) || meta), leaders: [] });
    byKey.get(key).leaders.push(leader);
  }
  const waves = [...byKey.values()];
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
  const store = {
    _about: "Federal leader-rating subpopulation tables, deterministically rebuilt by .build/leader-rating-subgroups.mjs from the cited pollster sources. House-specific questions and response schemas are preserved; performance approval, approval, satisfaction, favourability and positive/neutral/negative opinion are not interchangeable as levels. No inferred subgroup bases or missing gross cells. This term's waves are read by .build/data-step/leader-groups.mjs, as each group's gap from all voters in the same poll, for the leadership page's groups; earlier terms' are stored only. Newspoll here is 2013 to 2025; its quarters since the 2025 election are in data/newspoll-quarterly-leadership.json.",
    houses,
    waves,
  };
  return { store, ...report };
}

export async function run(overrides = {}) {
  const ctx = {
    outPath: path.join(ROOT, "data", "leader-rating-subgroups.json"),
    writeFiles: !process.argv.includes("--check"),
    accept: process.argv.includes("--accept"),
    houses: HOUSES,
    ...overrides,
  };
  const previous = fs.existsSync(ctx.outPath) ? JSON.parse(fs.readFileSync(ctx.outPath, "utf8")) : null;
  const { store, added, problems, unknown, waiting } = await buildStore({ previous, houses: ctx.houses, accept: ctx.accept });
  const output = JSON.stringify(store, null, 2) + "\n";
  const changed = !previous || fs.readFileSync(ctx.outPath, "utf8") !== output;
  if (changed && ctx.writeFiles) writeAtomic(ctx.outPath, output);
  return {
    changed, added, problems, unknown, waiting,
    waves: store.waves.length,
    leaders: store.houses.reduce((n, h) => n + h.leaders, 0),
    subgroupObservations: store.houses.reduce((n, h) => n + h.subgroupObservations, 0),
    houses: Object.fromEntries(store.houses.map((h) => [h.house, h])),
  };
}

if (!LIB_MODE) {
  run().then((r) => {
    for (const p of r.problems) console.log(`problem ${p}`);
    for (const w of r.waiting) console.log(`waiting ${w}`);
    console.log(`LEADER_SUBGROUP_STATUS ${JSON.stringify(r)}`);
    if (r.problems.length) process.exitCode = 2;
  }).catch((e) => {
    console.error(`LEADER_SUBGROUP_GUARD ${String(e?.stack || e).slice(0, 900)}`);
    console.log(`LEADER_SUBGROUP_STATUS ${JSON.stringify({ changed: false, problems: [String(e.message || e).slice(0, 300)] })}`);
    process.exit(2);
  });
}
