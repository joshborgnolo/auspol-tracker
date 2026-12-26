#!/usr/bin/env node
/* Refresh APH's Senate roster and seat assignments from the public CDN. The
   chamber SVG is furniture, so a new roster reuses the committed geometry.
   Only an applied semantic change writes a new source directory. */
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";

const CDN = "https://static.aph.gov.au/-/media/03_Senators_and_Members/31_Senators/seating_plan/json";
const ROOT_DEFAULT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MONTHS = Object.fromEntries(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].map((m, i) => [m, i + 1]));
const STATE_N = { "New South Wales": 12, Victoria: 12, Queensland: 12, "Western Australia": 12, "South Australia": 12, Tasmania: 12, "Australian Capital Territory": 2, "Northern Territory": 2 };
const ST_CODE_OF = { "New South Wales": "NSW", Victoria: "VIC", Queensland: "QLD", "Western Australia": "WA", "South Australia": "SA", Tasmania: "TAS", "Australian Capital Territory": "ACT", "Northern Territory": "NT" };
const planDir = (root, asOf) => path.join(root, ".build/map/src", `senate-aph-${asOf}`);

export function asOfOf(asat) {
  const m = String(asat || "").match(/^(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})$/);
  if (!m || +m[1] !== new Date(Date.UTC(+m[3], MONTHS[m[2]] - 1, +m[1])).getUTCDate()) throw new Error(`unrecognised APH plan date: ${asat}`);
  return `${m[3]}-${String(MONTHS[m[2]]).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

export function evaluatePlan(root, { asat, senators, senatorsText }, apply = false) {
  if (!Array.isArray(senators) || senators.length < 74 || senators.length > 76) throw new Error(`expected 74–76 senators plus explicit vacancies, received ${senators?.length}`);
  const asOf = asOfOf(asat), now = JSON.parse(readFileSync(path.join(root, "map/data/senate-now.json"), "utf8"));
  if (asOf < now.asOf || Date.parse(asOf) - Date.now() > 2 * 86400000) throw new Error(`APH plan date ${asOf} is behind ${now.asOf} or unexpectedly in the future`);
  const currentDir = planDir(root, now.asOf), svgPath = path.join(currentDir, "seating-plan.svg");
  if (!existsSync(svgPath)) throw new Error(`current plan has no geometry: ${svgPath}`);
  const svg = readFileSync(svgPath, "utf8"), seats = new Set(), ids = new Set(), states = Object.create(null);
  for (const s of senators) {
    for (const k of ["seatID", "MPID", "givenName", "surname", "party", "state"]) if (typeof s[k] !== "string" || !s[k]) throw new Error(`senator missing ${k}`);
    if (seats.has(s.seatID) || ids.has(s.MPID)) throw new Error(`duplicate senator seat or MPID: ${s.seatID} / ${s.MPID}`);
    if (!Object.hasOwn(STATE_N, s.state) || !new RegExp(`\\bid="${s.seatID}"`).test(svg)) throw new Error(`unknown state or seat: ${s.state} / ${s.seatID}`);
    seats.add(s.seatID); ids.add(s.MPID); states[s.state] = (states[s.state] || 0) + 1;
  }
  const before = JSON.parse(readFileSync(path.join(currentDir, "senators.json"), "utf8"));
  const byName = new Map(before.map((s) => [`${s.givenName} ${s.surname}`, s])), absent = new Map();
  for (const s of before) if (!ids.has(s.MPID)) absent.set(`${s.givenName} ${s.surname}`, { name: `${s.givenName} ${s.surname}`, state: s.state });
  for (const v of now.vacant || []) {
    const s = byName.get(v.n), state = s?.state || Object.keys(ST_CODE_OF).find((k) => ST_CODE_OF[k] === v.st);
    if (!state) throw new Error(`previous vacancy ${v.seat} has no state`);
    absent.set(v.n, { name: v.n, state });
  }
  const unfilled = [...absent.values()];
  for (const [st, n] of Object.entries(STATE_N)) {
    const empty = n - (states[st] || 0), previous = unfilled.filter((v) => v.state === st).length;
    if (empty < 0 || empty > previous) throw new Error(`${st}: ${empty} empty seats, ${previous} identified vacancies`);
    if (empty > 2) throw new Error(`${st}: ${empty} simultaneous Senate vacancies need adjudication`);
  }
  const seatChanges = senators.filter((s) => byName.has(`${s.givenName} ${s.surname}`) && byName.get(`${s.givenName} ${s.surname}`).seatID !== s.seatID).map((s) => `${s.givenName} ${s.surname}`);
  const vacancies = Object.entries(STATE_N).flatMap(([st, n]) => n - (states[st] || 0) ? unfilled.filter((v) => v.state === st).map((v) => v.name) : []);
  const changed = asOf !== now.asOf || JSON.stringify(before) !== JSON.stringify(senators);
  const dir = planDir(root, asOf);
  if (apply && changed) {
    mkdirSync(dir, { recursive: true });
    copyFileSync(svgPath, path.join(dir, "seating-plan.svg"));
    writeAtomic(path.join(dir, "senators.json"), JSON.stringify(senators, null, 2) + "\n");
  }
  return { changed, applied: !!(apply && changed), asOf, plan: path.relative(root, dir), previous: now.asOf, seatChanges, vacancies };
}

export async function fetchCandidate(base = CDN) {
  const read = async (name) => {
    const r = await fetch(`${base}/${name}`, { headers: { "user-agent": "Mozilla/5.0 auspol-tracker Senate-plan refresh" } });
    if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
    const text = await r.text();
    return { text, json: JSON.parse(text) };
  };
  const { json: { ASAT } } = await read("asat.json");
  const { json: senators, text } = await read("senators.json");
  return { asat: ASAT, senators, senatorsText: text };
}

async function main() {
  const candidate = await fetchCandidate();
  const status = evaluatePlan(ROOT_DEFAULT, candidate, process.argv.includes("--apply"));
  console.log(`SENATE_PLAN_STATUS ${JSON.stringify(status)}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main().catch((e) => { console.error(`SENATE_PLAN_REFRESH_ERROR ${e.message}`); process.exitCode = 1; });
