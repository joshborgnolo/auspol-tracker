/* who won each past election (data/election-winners.json), which the polls table says in words beside each result's
   heading: the record agrees with itself, with the terms' own record of who governed, and with the AEC's seats */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { wonRef } from "./dawn/election-refs.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (...f) => JSON.parse(fs.readFileSync(path.join(ROOT, ...f), "utf8"));
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, ".build", "newtracker", "assets", "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8"), ctx);
const cycles = [...ctx.window.AUSPOL.cycles].sort((a, b) => a.year - b.year), record = read("data", "election-winners.json");
const wins = record.elections, other = { alp: "lnp", lnp: "alp" };

assert.deepEqual(Object.keys(wins).map(Number), cycles.slice(1).map((c) => c.year), "every election since 1943 that closed a term, and no other");
for (const k of ["seats", "governing", "minority", "caretaker"]) assert.match(record._sources[k], /https:\/\//, `${k}: a source and its address`);

cycles.slice(1).forEach((term, i) => {
  const before = cycles[i], w = wins[term.year], s = w.seats, at = `${term.year}`;
  assert.equal(w.winner, term.gov, `${at}: the winner governs the term the election opened`);
  /* who governed on polling day: the last prime minister of the term before, whose side is that term's government unless
     office changed hands in it, as it did in October 1941 and November 1975 */
  const pm = before.pmSpl ? before.pmSpl.names.at(-1) : before.pm;
  assert.equal(w.governing.pm, pm, `${at}: the prime minister on polling day`);
  assert.equal(w.governing.party, [1943, 1975].includes(term.year) ? other[before.gov] : before.gov, `${at}: the side in government on polling day`);
  assert.ok(w.governing.since < term.eDate, `${at}: sworn in before polling day`);
  /* seats: they add up, and the winner has a majority of the members with a full vote, but for 2010 */
  assert.equal(s.alp + s.lnp + s.oth, s.total, `${at}: the seats add up`);
  const voting = (k) => s[k] - (w.limitedVote?.[k] || 0), full = s.total - Object.values(w.limitedVote || {}).reduce((a, n) => a + n, 0);
  assert.equal(voting(w.winner) * 2 <= full, !!w.minority, `${at}: ${voting(w.winner)} of ${full} seats, so ${w.minority ? "a minority" : "a majority"}`);
  const core = path.join(ROOT, "map", "data", `core-${term.year}.json`);
  if (fs.existsSync(core)) {
    const n = JSON.parse(fs.readFileSync(core, "utf8")).agg.AUS.seats, lnp = ["LP", "NP", "LNP", "LNQ", "CLP"].reduce((a, k) => a + (n[k] || 0), 0);
    assert.equal(s.alp, n.ALP, `${at}: Labor's seats are the AEC's`);
    /* the two differ by one member: in 1996 over an independent, in 2010 over the Nationals WA, which our source lists apart */
    assert.equal(s.lnp, lnp - ([1996, 2010].includes(term.year) ? 1 : 0), `${at}: the Coalition's seats are the AEC's`);
  }
});

/* the words, every one */
const said = (k, how) => Object.keys(wins).filter((y) => { const r = wonRef(wins[y]); return r.k === k && r.how === how; }).map(Number);
assert.deepEqual(said("alp", "elected"), [1972, 1983, 2007, 2022], "Labor elected");
assert.deepEqual(said("alp", "re-elected"), [1943, 1946, 1974, 1984, 1987, 1990, 1993, 2025], "Labor re-elected: 1943 too, in office since October 1941");
assert.deepEqual(said("alp", "re-elected in minority"), [2010], "the one winner without a majority");
assert.deepEqual(said("lnp", "elected"), [1949, 1975, 1996, 2013], "Coalition elected: 1975 too, a caretaker since that November");
assert.deepEqual(said("lnp", "re-elected"), [1951, 1954, 1955, 1958, 1961, 1963, 1966, 1969, 1977, 1980, 1998, 2001, 2004, 2016, 2019], "Coalition re-elected");

/* the page carries them, and five winners lost the two-party vote, which is why the words are there */
const page = fs.readFileSync(path.join(ROOT, "polls", "index.html"), "utf8");
const refs = JSON.parse(page.match(/<script[^>]*id="polls-data"[^>]*>([\s\S]*?)<\/script>/)[1]).electionRefs;
assert.equal(Object.keys(refs).length, Object.keys(wins).length, "every result row names its winner");
for (const r of Object.values(refs)) assert.deepEqual(r.won, wonRef(wins[r.year]), `${r.year}: the page's words are the record's`);
assert.deepEqual(Object.values(refs).filter((r) => r.tpp != null && (r.won.k === "alp" ? r.tpp : 100 - r.tpp) < 50).map((r) => r.year), [1954, 1961, 1969, 1990, 1998], "winners who lost the two-party vote");
console.log("election winners: ok");
