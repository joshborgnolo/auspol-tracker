/* the polls page's election reference row (dawn/election-refs.mjs): a past term's closing election,
   from the site's own records, pinned above the term's polls in the Primary and 2PP facets */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { electionRefs } from "./dawn/election-refs.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assets = path.join(ROOT, ".build", "newtracker", "assets");
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(assets, "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8"), ctx);
const cycles = ctx.window.AUSPOL.cycles, source = read(path.join(assets, "cycle-source.json"));
const elections = read(path.join(ROOT, "data", "polls.json")).elections, ph = read(path.join(ROOT, "data", "primary-history.json"));
const turnout = read(path.join(ROOT, "data", "election-turnout.json"));
const refs = electionRefs(source, cycles, ph, turnout, read(path.join(ROOT, "data", "2pp-history.json")));
const years = cycles.map((c) => c.year).sort((a, b) => a - b), current = cycles.find((c) => c.current).year;

/* every past term gets the election that closed it, labelled as the cycle menu labels the term */
for (let i = 0; i < years.length - 1; i++) {
  const open = years[i], close = years[i + 1], r = refs[open];
  if (!source[String(open)]) continue;
  assert.ok(r, `term opened ${open}: a reference row`);
  assert.equal(r.year, close, `term opened ${open}: the closing election, ${close}`);
  const e = elections["e" + close];
  if (e) {
    assert.equal(r.date, e.date, `${close}: the election's own date`);
    assert.ok(Math.abs(r.tpp - e.tpp_alp) < 0.051, `${close}: Labor's 2PP is the site's record (${r.tpp} v ${e.tpp_alp})`);
    /* the primaries are the past-cycle record's own (below); data/polls.json's elections block differs from it
       for a few elections (1974, 1977, 1987, 1996, 1998, 2016), which is the data's to settle, not this row's */
  }
  /* the shares still sum as the record's do: a split party leaves Others by the same amount */
  const src = source[String(open)].polls.find((p) => p.firm === "Election" && p.date === r.date);
  for (const k of ["alp", "lnp"]) assert.equal(r.p[k], src[k], `${close}: ${k} is the past-cycle record's`);
  const sum = (o) => Object.values(o).reduce((a, v) => a + (typeof v === "number" ? v : 0), 0);
  assert.ok(Math.abs(sum(r.p) - sum({ alp: src.alp, lnp: src.lnp, grn: src.grn, onp: src.onp, oth: src.oth })) < 0.11, `${close}: shares sum as the record's`);
  for (const k of r.folded) assert.equal(r.p[k] ?? null, null, `${close}: a folded party has no figure of its own`);
  if (r.url) assert.match(r.url, /^https:\/\/results\.aec\.gov\.au\//, `${close}: the link is the AEC's`);
}
assert.equal(refs[current], undefined, "the current term has no reference row");

/* 2013 and 2016 carry both elections in their source: the closing one is the row */
assert.equal(refs[2013].year, 2016);
assert.equal(refs[2022].date, elections.e2025.date);
/* a party the term's polls report, split out of Others where the AEC-derived history records it, else named as folded */
assert.equal(refs[1987].p.dem, Math.round(ph.fed.dem[ph.fed.years.indexOf(1990)] * 10) / 10, "1990: the Democrats from primary-history");
assert.ok(refs[1955].folded.includes("dlp"), "1958: the DLP has no national figure in the site's records, so Others carries it");

/* the page draws it only on a past term, only in Primary (not consideration) and 2PP, and never as a poll */
const page = fs.readFileSync(path.join(ROOT, "polls", "index.html"), "utf8");
assert.match(page, /"electionRefs":\{/, "the polls page carries the reference rows");
assert.match(page, /const electionRef=\(\)=>CYCLE!=='current'&&CYCLE!=='all'&&\(\(F==='primary'&&!consideration\)\|\|F==='twopp'\)/, "past terms, Primary and 2PP only");
assert.match(page, /<tr class="ref-row\$\{open\?' can-open':''\}">/, "the row is not a tr.poll, so nothing that reads polls (opening, sorting, tests) takes it for one");
assert.ok(!/electionRef|ref-row/.test(page.match(/const FACETS=\{[\s\S]*?\n\};/)[0]), "no facet's rows, sort or search read it");
/* informal and turnout: every past term's election carries both, and each figure agrees with the committed copy
   of the source data/election-turnout.json names for it */
for (const [open, r] of Object.entries(refs)) {
  assert.ok(typeof r.informal === "number" && typeof r.turnout === "number", `${r.year}: informal and turnout`);
  assert.ok(r.informal > 0 && r.informal < 10 && r.turnout > 85 && r.turnout < 100, `${r.year}: plausible shares`);
}
const summary = fs.readFileSync(path.join(ROOT, ".build", "aec-informal-src", "aec-informality-summary.html"), "utf8");
const house = summary.match(/<table[\s\S]*?<\/table>/g)[1], aecInf = {};
for (const row of house.match(/<tr[\s\S]*?<\/tr>/g)) {
  const cells = [...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((m) => m[1].replace(/<[^>]+>/g, "").trim());
  const y = /^(\d{4})/.exec(cells[0] || "");
  if (y && cells.at(-1)) aecInf[y[1]] = Number(cells.at(-1));
}
const ih = read(path.join(ROOT, "data", "informal-history.json")).fed, ihm = Object.fromEntries(ih.years.map((y, i) => [y, ih.inf[i]]));
for (const [y, t] of Object.entries(turnout.elections)) {
  if (t.informalSource === "aec-summary") assert.equal(t.informal, aecInf[y], `${y}: informal is the AEC page's`);
  if (t.informalSource === "aph-handbook") assert.equal(t.informal, ihm[y], `${y}: informal is the APH handbook's`);
  assert.ok(turnout._sources[t.informalSource] && turnout._sources[t.turnoutSource], `${y}: both sources named`);
}
for (const [y, divs] of Object.entries(read(path.join(ROOT, "data", "division-results.json")).elections)) {
  const v = Object.values(divs), cast = v.reduce((a, d) => a + d.totalVote, 0), enrol = v.reduce((a, d) => a + d.enrolment, 0);
  assert.equal(Math.round(10000 * cast / enrol) / 100, turnout.elections[y].turnout, `${y}: turnout recomposes from the AEC statistics pack`);
}
assert.equal(turnout.elections["2025"].turnout, Math.round(10000 * 16409748 / 18091591) / 100, "2025: turnout is the tally room's votes over enrolment");
assert.equal(turnout.elections["2025"].informal, Math.round(1000 * 919512 / 16409748) / 10, "2025: informal is the tally room's");
assert.match(page, /castText=\[e\.informal!=null\?e\.informal\.toFixed\(1\)\+'%':'',e\.turnout!=null\?'from a turnout of '\+e\.turnout\.toFixed\(1\)\+'%':''\]\.filter\(Boolean\)\.join\(', '\)/, "the desktop note keeps the bare x%, from a turnout of y% wording");
assert.match(page, /castShort=\[e\.informal!=null\?e\.informal\.toFixed\(1\)\+'% undecided':'',e\.turnout!=null\?'from a turnout of '\+e\.turnout\.toFixed\(1\)\+'%':''\]\.filter\(Boolean\)\.join\(', '\)/, "the short note reads x% undecided, from a turnout of y%");
assert.match(page, /<span class="basis-short">\$\{shortFold\.trimStart\(\)\}<\/span><span class="basis-long">\$\{fold\.trimStart\(\)\}<\/span>/, "only the short responsive note names undecided");
assert.match(page, /F==='primary'&&i===labels\.length-1\?'Informal':label/, "the election-result heading alone renames Undecided to Informal");
assert.match(page, /esc\('\. Others include '\+folded\.join\(' and '\)\)/, "a later sentence follows a full stop and none ends the note, as the poll rows' notes end");
for (const r of Object.values(refs)) assert.equal(String(r.year), r.date.slice(0, 4), `${r.year}: held in its labelled year, so the title line gives the day and month alone`);
assert.match(page, /' federal election, held '\+\(String\(e\.year\)===e\.date\.slice\(0,4\)\?fday\(e\.date\):date\)/, "the title line's held date drops a year its label already gives");
/* the opened row: state and Senate tables only where the histories hold the election */
assert.deepEqual(Object.keys(refs[2022].ledger), ["house", "sen", "tpp"], "2025: House by state, Senate, 2PP by state");
assert.deepEqual(refs[2022].ledger.house.map((r) => r.lab), ["Australia", "NSW", "Vic", "Qld", "WA", "SA", "Tas", "ACT", "NT"], "2025: the national line, then each state and territory");
for (const r of refs[2022].ledger.house.concat(refs[2022].ledger.sen)) assert.ok(Math.abs(Object.values(r.p).reduce((a, v) => a + v, 0) + r.rest - 100) < 0.011, `2025 ${r.lab}: named shares and the rest make 100`);
assert.equal(refs[2022].ledger.house[0].p.alp, ph.fed.alp[ph.fed.years.indexOf(2025)], "2025: the national House line is primary-history's");
assert.deepEqual(Object.keys(refs[1993].ledger), ["sen", "tpp"], "1996: no state primaries before 2004, the Senate nationally, state 2PP from 1996");
assert.equal(refs[1993].ledger.sen.length, 1, "1996: the Senate nationally only");
assert.deepEqual(Object.keys(refs[1987].ledger), ["sen"], "1990: the Senate alone");
assert.equal(refs[1969].ledger, undefined, "1972: no Senate election and no state figures, so the row stays closed");
console.log("election reference rows: ok");
