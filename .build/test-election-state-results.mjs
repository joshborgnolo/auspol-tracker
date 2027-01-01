/* data/election-state-results.json, what the polls table's election row opens to before 2004: the typed
   vote counts add up, agree with the per-seat and per-candidate counts the repo already holds, and match
   the site's national record (.build/election-state-src/README.md has the source and the known differences) */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FOLD, STATES, build, family, readVotes } from "./election-state-results.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, "..");
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
execFileSync("node", [path.join(HERE, "election-state-results.mjs"), "--check"]);

const house = readVotes("house-votes.csv"), senate = readVotes("senate-votes.csv");
const HOUSE_YEARS = [1943, 1946, 1949, 1951, 1954, 1955, 1958, 1961, 1963, 1966, 1969, 1972, 1974, 1975, 1977, 1980, 1983, 1984, 1987, 1990, 1993, 1996, 1998, 2001];
const NO_SENATE = [1954, 1963, 1966, 1969, 1972];
assert.deepEqual(Object.keys(house).map(Number), HOUSE_YEARS, "every House election, 1943 to 2001");
assert.deepEqual(Object.keys(senate).map(Number), HOUSE_YEARS.filter((y) => !NO_SENATE.includes(y)), "the Senate only where it was elected on the House's day");

/* every table adds up down each column and across each row, so no one figure can be mistyped */
for (const [name, votes] of [["House", house], ["Senate", senate]]) for (const [y, parties] of Object.entries(votes)) {
  for (const s of STATES.concat("Aust")) {
    const sum = Object.entries(parties).reduce((a, [p, v]) => a + (p === "Formal" ? 0 : v[s]), 0);
    assert.equal(sum, parties.Formal[s], `${name} ${y} ${s}: the parties make the formal vote`);
  }
  for (const [p, v] of Object.entries(parties)) assert.equal(STATES.reduce((a, s) => a + v[s], 0), v.Aust, `${name} ${y} ${p}: the states make Australia`);
}

/* the same counts, seat by seat, from sources already in the repo */
const tally = () => ({ formal: 0, alp: 0, lnp: 0, dem: 0, dlp: 0 });
const mine = (y, s) => {
  const t = tally();
  for (const [p, v] of Object.entries(house[y])) { if (p === "Formal") t.formal = v[s]; else if (family(p) in t) t[family(p)] += v[s]; }
  return t;
};
const PSEPHOS = { ALP: "alp", Lib: "lnp", NPA: "lnp", NCP: "lnp", CLP: "lnp", AD: "dem", DLP: "dlp" };
for (const y of [1983, 1984, 1987, 1990]) for (const s of STATES) {
  const lines = fs.readFileSync(path.join(HERE, "aec-flow-src", "psephos", String(y), `${y}reps${s.toLowerCase()}.txt`), "utf8").split(/\r?\n/), t = tally();
  let seats = 0;
  for (let i = 0; i < lines.length; i++) {
    if (!/^Candidate\s+Party\s+Votes/.test(lines[i])) continue;
    seats++;
    /* a seat's candidates end at its Total line; rules and notes between carry no vote cell */
    for (i++; !/^Total\s/.test(lines[i]); i++) {
      const m = /^.*?\s{2,}(?:([A-Z][A-Za-z ]*?)\s+)?(\d{1,3}(?:[, ]\d{3})*)\s+\d\d\.\d/.exec(lines[i]);
      if (!m) continue;
      const v = Number(m[2].replace(/[, ]/g, "")), k = PSEPHOS[lines[i].slice(0, 41).trim().split(/\s+/).at(-1)];
      t.formal += v; if (k) t[k] += v;
    }
  }
  const want = mine(y, s);
  /* the NT Nationals of 1987, who ran against the CLP, carry no party code there; the paper has them as Nationals */
  if (y === 1987 && s === "NT") want.lnp -= house[y].NP.NT;
  assert.ok(seats > 0 && t.formal > 0, `${y} ${s}: seats read`);
  assert.deepEqual(t, want, `House ${y} ${s}: agrees with the per-seat counts`);
}
const AEC = { ALP: "alp", CLR: "alp", LP: "lnp", NP: "lnp", CLP: "lnp", DEM: "dem", DLP: "dlp" };
for (const y of [1993, 1996, 1998, 2001]) {
  const [head, ...rows] = fs.readFileSync(path.join(HERE, "aec-flow-src", `hcands-${y}.txt`), "latin1").replace(/^\u00ef\u00bb\u00bf/, "").split(/\r?\n/).map((l) => l.split(";"));
  const at = Object.fromEntries(head.map((h, i) => [h.trim(), i])), by = Object.fromEntries(STATES.map((s) => [s.toUpperCase(), tally()]));
  for (const r of rows) {
    if (!r[at.Vote]?.trim()) continue;
    const t = by[r[at.State].trim().toUpperCase()], v = Number(r[at.Vote]), k = AEC[r[at.Party].trim()];
    t.formal += v; if (k) t[k] += v;
  }
  for (const s of STATES) assert.deepEqual(by[s.toUpperCase()], mine(y, s), `House ${y} ${s}: agrees with the AEC's candidate counts`);
}

/* the site's own national record: the same to a tenth, but for elections where the two sources differ */
const data = build(), ph = read("data/primary-history.json").fed, tpp = read("data/2pp-history.json").fed;
const cycles = Object.values(JSON.parse(fs.readFileSync(path.join(HERE, "newtracker", "assets", "cycle-source.json"), "utf8")));
const record = Object.fromEntries(cycles.flatMap((c) => c.polls.filter((p) => p.firm === "Election")).map((p) => [p.date.slice(0, 4), p]));
const DIFFERS = { house: { 1943: 0.51, 1980: 0.12 }, senate: { 1980: 0.11 } };
for (const [y, e] of Object.entries(data.elections)) {
  for (const k of ["alp", "lnp"]) {
    assert.ok(Math.abs(e.house.views.Aust[k] - record[y][k]) < (DIFFERS.house[y] || 0.061), `House ${y} ${k}: ${e.house.views.Aust[k]} v the site's ${record[y][k]}`);
    const i = ph.sen.years.indexOf(+y);
    if (e.senate && i >= 0) assert.ok(Math.abs(e.senate.views.Aust[k] - ph.sen[k][i]) < (DIFFERS.senate[y] || 0.061), `Senate ${y} ${k}`);
  }
  if (e.tpp) assert.ok(Math.abs(e.tpp.alp.Aust - record[y].tpp_alp) < 0.051, `${y}: the two-party figure is the site's`);
  assert.equal(!!e.tpp, +y >= 1949 && +y <= 1993, `${y}: two-party by state from 1949, and the AEC's own from 1996`);
  if (e.tpp) assert.equal(e.tpp.estimate, +y < 1983, `${y}: an estimate says so`);
  /* a party with a column keeps every share it won, however small (24b698136); only a party without one needs FOLD to be named */
  for (const [c, votes, six] of [[e.house, house[y], +y <= 1963], [e.senate, senate[y], false]]) if (c) {
    const won = (s, take) => Object.entries(votes).reduce((a, [p, v]) => a + (take(p) ? (s === "Aust" && six ? ["NSW", "VIC", "QLD", "SA", "WA", "TAS"].reduce((b, t) => b + v[STATES.find((x) => x.toUpperCase() === t)], 0) : v[s]) : 0), 0);
    for (const [s, p] of Object.entries(c.views)) for (const k of ["grn", "onp", "dem", "dlp"]) {
      const share = 100 * won(s, (n) => n !== "Formal" && family(n) === k) / won(s, (n) => n === "Formal");
      assert.equal(k in p, share > 0, `${y} ${s} ${k}: shown exactly where it won votes`);
      if (k in p) assert.ok(Math.abs(p[k] - share) < 0.0051, `${y} ${s} ${k}: ${p[k]} is its share of the formal vote`);
    }
    for (const o of c.others || []) for (const [s, v] of Object.entries(o.at)) assert.ok(v >= FOLD, `${y} ${s}: ${o.party} is named inside Others only from ${FOLD}%`);
  }
}
/* One Nation since 2004, at any size: the AEC's own printed national share, and the site's history wherever that is not folded */
const AEC_YEARS = [2004, 2007, 2010, 2013, 2016, 2019, 2022, 2025];
assert.deepEqual(Object.keys(data.aec).map(Number), AEC_YEARS, "every election since the Parliamentary Library's counts end");
for (const y of AEC_YEARS) {
  const line = fs.readFileSync(path.join(HERE, "aec-flow-src", "fpv", `fpv-house-nat-${y}.csv`), "utf8").split(/\r?\n/).find((l) => /One Nation/.test(l));
  assert.equal(data.aec[y].house.views.Aust.onp, Number(line.split(",").at(-2)), `House ${y}: One Nation's share is the AEC's printed one`);
  for (const [chamber, blk] of [["house", ph], ["senate", ph.sen]]) {
    const views = data.aec[y][chamber].views, same = (b, lab) => {
      const i = b.years.indexOf(y), v = b.onp?.[i];
      if (i >= 0 && v != null) assert.ok(Math.abs(views[lab].onp - v) < 0.011, `${chamber} ${y} ${lab}: ${views[lab].onp} is the history's ${v}`);
    };
    assert.deepEqual(Object.keys(views).sort(), ["Aust", ...STATES].sort(), `${chamber} ${y}: every state and territory`);
    same(blk, "Aust");
    for (const s of STATES) if (blk.states[s.toLowerCase()]) same(blk.states[s.toLowerCase()], s);
  }
}
assert.equal(tpp.states.nsw.years[0], 1996, "the AEC's state two-party counts begin where these end");
console.log(`state and Senate results 1943 to 2001: ok (${HOUSE_YEARS.length} House, ${Object.keys(senate).length} Senate elections)`);
