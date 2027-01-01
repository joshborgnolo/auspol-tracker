/* election-state-results.mjs – data/election-state-results.json: each federal election's House and
   Senate primaries and two-party vote by state, 1943 to 2001, from the vote counts in
   .build/election-state-src/ (README.md there: the source, the checks and how parties are grouped).
   From 2004 the row's figures are data/primary-history.json's, which leaves out a party under 4%; `aec` holds
   One Nation's share at any size, from the same AEC files (.build/aec-flow-src/fpv/).
   Read by dawn/election-refs.mjs alone, for the polls table's election row.

   Usage: node .build/election-state-results.mjs [--check] */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { steady } from "./steady-json.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), SRC = path.join(HERE, "election-state-src");
const FPV = path.join(HERE, "aec-flow-src", "fpv");
const OUT = path.join(HERE, "..", "data", "election-state-results.json");
export const STATES = ["NSW", "Vic", "Qld", "WA", "SA", "Tas", "ACT", "NT"];
const SIX = STATES.slice(0, 6);
/* the site's own record leaves the territories out of these elections' national figures */
const SIX_STATES_TO = 1963;
/* parties without a column are named in the notes at this share or more; named columns keep every share */
export const FOLD = 4;

const COALITION = new Set(["UAP", "UAP-CP", "LP", "CP", "LCL", "LP-CP", "Country-National", "Nationalist-Country",
  "NCP", "NP", "CLP", "LP-NCP-CLP", "LP-NP-CLP"]);
const FAMILY = { ALP: "alp", GRN: "grn", ON: "onp", DEM: "dem", DLP: "dlp", ACL: "dlp" };
export const family = (party) => (COALITION.has(party) ? "lnp" : FAMILY[party] || "oth");
/* parties the page has no column for, as its note names them */
const NAMES = { "State Labor": "State Labor", "Lang Labor": "Lang Labor", "NT Labor": "NT Labor", "Liberal Democrats": "the Liberal Democrats",
  "Queensland Country": "the Queensland Country Party", "One Parliament for Australia": "One Parliament for Australia",
  Communist: "the Communist Party", "Services Party": "the Services Party", "Protestant Peoples": "the Protestant People’s Party",
  "Christian New Order": "Christian New Order", "Monetary Reform": "Monetary Reform", AP: "the Australia Party", LM: "the Liberal Movement",
  CTA: "Call to Australia", CDP: "the Christian Democrats", NDP: "the Nuclear Disarmament Party", AFI: "Australians Against Further Immigration",
  ASP: "the Shooters" };

export function readVotes(file) {
  const [head, ...lines] = fs.readFileSync(path.join(SRC, file), "utf8").trim().split("\n").map((l) => l.split(","));
  const years = {};
  for (const cells of lines) {
    const row = Object.fromEntries(head.map((h, i) => [h, cells[i]]));
    const v = Object.fromEntries(STATES.concat("Aust").map((s) => [s, row[s] ? Number(row[s]) : 0]));
    ((years[row.Year] ??= {})[row.Party] = v);
  }
  return years;
}
const r2 = (v) => Math.round(v * 100) / 100;

function chamber(parties, year, house) {
  const nat = (v) => (house && year <= SIX_STATES_TO ? SIX.reduce((a, s) => a + v[s], 0) : v.Aust);
  const at = (v, s) => (s === "Aust" ? nat(v) : v[s]);
  const views = {}, named = [];
  for (const s of ["Aust", ...STATES]) {
    const formal = at(parties.Formal, s);
    if (!formal) continue;   // no vote there: no territory seat yet, or an unopposed member
    const sum = {};
    for (const [p, v] of Object.entries(parties)) if (p !== "Formal") sum[family(p)] = (sum[family(p)] || 0) + at(v, s);
    const out = {};
    for (const k of ["alp", "lnp", "grn", "onp", "dem", "dlp"]) {
      const pct = 100 * (sum[k] || 0) / formal;
      if (pct > 0) out[k] = r2(pct);
    }
    views[s] = out;
  }
  for (const [p, v] of Object.entries(parties)) {
    if (p === "Formal" || p === "Others" || family(p) !== "oth") continue;
    const big = Object.keys(views).map((s) => [s, r2(100 * at(v, s) / at(parties.Formal, s))]).filter(([, x]) => x >= FOLD);
    if (!big.length) continue;
    if (!NAMES[p]) throw new Error(`no name for ${p}`);
    named.push({ party: NAMES[p], at: big[0][0] === "Aust" ? { Aust: big[0][1] } : Object.fromEntries(big) });
  }
  return { views, ...(named.length ? { others: named } : {}) };
}

/* One Nation's share, House and Senate, by state, however small, from the AEC's first preferences by party. "Pauline"
   is Hanson's own Senate ticket of 2007, which the site's history counts with One Nation (aec-primary-history.py) */
const AEC_YEARS = [2004, 2007, 2010, 2013, 2016, 2019, 2022, 2025], ONE_NATION = /\bone nation\b|^pauline$/i;
const cells = (line) => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => m[1] ?? m[2]);
function aecSmall(year, chamber) {
  const [, head, ...rows] = fs.readFileSync(path.join(FPV, `fpv-${chamber}-state-${year}.csv`), "utf8").trim().split(/\r?\n/).map(cells);
  const name = head.indexOf(chamber === "house" ? "PartyNm" : "GroupNm"), total = head.indexOf("TotalVotes"), formal = {}, onp = {};
  if (name < 0 || total < 0) throw new Error(`${chamber} ${year}: the AEC file's columns have changed`);
  for (const r of rows) for (const s of ["Aust", STATES.find((x) => x.toUpperCase() === r[0])]) {
    formal[s] = (formal[s] || 0) + Number(r[total]);
    if (ONE_NATION.test(r[name].trim())) onp[s] = (onp[s] || 0) + Number(r[total]);
  }
  return { views: Object.fromEntries(Object.keys(formal).map((s) => [s, onp[s] ? { onp: r2(100 * onp[s] / formal[s]) } : {}])) };
}

export function build() {
  const house = readVotes("house-votes.csv"), senate = readVotes("senate-votes.csv"), elections = {};
  const [head, ...tpp] = fs.readFileSync(path.join(SRC, "state-2pp.csv"), "utf8").trim().split("\n").map((l) => l.split(","));
  for (const y of Object.keys(house)) {
    const e = (elections[y] = { house: chamber(house[y], +y, true) });
    if (senate[y]) e.senate = chamber(senate[y], +y, false);
    const t = tpp.find((c) => c[0] === y);
    if (t) e.tpp = { estimate: t[1] === "estimate", alp: Object.fromEntries(["Aust", ...STATES].map((s) => [s, t[head.indexOf(s)]]).filter(([, v]) => v).map(([s, v]) => [s, Number(v)])) };
  }
  return { _comment: "GENERATED by .build/election-state-results.mjs from .build/election-state-src/ (README.md there: source, checks, party groups). Shares of formal first preferences and Labor's two-party share, by state, 1943 to 2001; read only by the polls table's election row (.build/dawn/election-refs.mjs). Every named party keeps its share, including under foldPt; 'others' names unclassified parties at foldPt or more. The national House line to 1963 is the six states'. 'aec' holds One Nation's share from 2004, at any size, from the AEC's first preferences by party (.build/aec-flow-src/fpv/), for the states and elections that data/primary-history.json folds at 4%.",
    source: { title: "Federal election results 1901–2010, Parliamentary Library", url: "https://prsa.org.au/federal_elections_to_2010_parl_library.pdf", read: "2026-12-24" }, foldPt: FOLD, elections,
    aec: Object.fromEntries(AEC_YEARS.map((y) => [y, { house: aecSmall(y, "house"), senate: aecSmall(y, "senate") }])) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = steady(build(), { space: 1 }) + "\n";
  if (process.argv.includes("--check")) {
    if (fs.readFileSync(OUT, "utf8") !== text) { console.error("data/election-state-results.json is stale: run node .build/election-state-results.mjs"); process.exit(1); }
    console.log("election-state-results.json: current");
  } else { fs.writeFileSync(OUT, text); console.log("wrote", path.relative(process.cwd(), OUT)); }
}
