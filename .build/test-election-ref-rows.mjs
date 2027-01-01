/* the polls page's election reference row (dawn/election-refs.mjs): a past term's closing election,
   from the site's own records, pinned above the term's polls in the Primary and 2PP facets */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { electionRefs, polledSmall } from "./dawn/election-refs.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assets = path.join(ROOT, ".build", "newtracker", "assets");
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(assets, "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8"), ctx);
const cycles = ctx.window.AUSPOL.cycles, source = read(path.join(assets, "cycle-source.json"));
const elections = read(path.join(ROOT, "data", "polls.json")).elections, ph = read(path.join(ROOT, "data", "primary-history.json"));
const turnout = read(path.join(ROOT, "data", "election-turnout.json"));
const older = read(path.join(ROOT, "data", "election-state-results.json"));
const refs = electionRefs(source, cycles, ph, turnout, read(path.join(ROOT, "data", "2pp-history.json")), older, elections);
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
       for a few elections (1974, 1977, 1996, 1998, 2016), which is the data's to settle, not this row's */
  }
  /* the shares still sum as the record's do: a split party leaves Others by the same amount */
  const src = source[String(open)].polls.find((p) => p.firm === "Election" && p.date === r.date);
  for (const k of ["alp", "lnp"]) assert.equal(r.p[k], src[k], `${close}: ${k} is the past-cycle record's`);
  const sum = (o) => Object.values(o).reduce((a, v) => a + (typeof v === "number" ? v : 0), 0);
  assert.ok(Math.abs(sum(r.p) - sum({ alp: src.alp, lnp: src.lnp, grn: src.grn, onp: src.onp, oth: src.oth })) < 0.11, `${close}: shares sum as the record's`);
  for (const k of r.folded) assert.equal(r.p[k] ?? null, null, `${close}: a folded party has no figure of its own`);
  if (r.url) assert.match(r.url, /^https:\/\/results\.aec\.gov\.au\//, `${close}: the link is the AEC's`);
}
/* the rule (owner, 1 Jan 2027): a party with a column in a term's polls has its own figure in that term's count, whatever
   its size, in the row and in the opened national line, and the two agree, Others included */
for (const [open, r] of Object.entries(refs)) {
  const polled = polledSmall(source[open]), nat = r.ledger.house[0];
  assert.deepEqual(r.folded, [], `${r.year}: no polled party is left inside Others`);
  for (const k of polled) {
    assert.ok(r.p[k] > 0, `${r.year}: the polls list ${k}, so the count gives its figure`);
    assert.ok(Math.abs(nat.p[k] - r.p[k]) < 0.051, `${r.year} ${k}: the row's ${r.p[k]} is the opened line's ${nat.p[k]}`);
  }
  /* the sources themselves differ on the Coalition in 1943, and in 1955 no poll lists the DLP that the opened line names */
  if (![1943, 1955].includes(r.year)) assert.ok(Math.abs(nat.rest - r.p.oth) < 0.101, `${r.year}: Others is ${r.p.oth} in the row and ${nat.rest} opened`);
  /* a dash in the opened tables says the party did not stand, so a state where it won votes never has one */
  for (const [table, chamber] of [["house", "house"], ["sen", "senate"]]) for (const row of r.ledger[table] || []) {
    const full = (older.elections[r.year] ?? older.aec[r.year])[chamber].views[row.lab === "Australia" ? "Aust" : row.lab];
    for (const k of polled) if (full[k] != null) assert.ok(row.p[k] != null, `${r.year} ${table} ${row.lab}: ${k} won ${full[k]}%, so it has a figure`);
  }
}
assert.deepEqual(Object.fromEntries([1955, 1958, 1961, 1963, 1966, 1972, 1974, 1975, 1977].map((o) => [refs[o].year, [refs[o].p.dlp, refs[o].p.oth]])),
  { 1958: [9.4, 1.2], 1961: [8.7, 1.3], 1963: [7.4, 1.1], 1966: [7.3, 2.7], 1969: [6, 3.7], 1974: [1.4, 3.6], 1975: [1.3, 2.8], 1977: [1.4, 1.4], 1980: [0.3, 1.5] }, "the DLP and what is left in Others");
assert.deepEqual([refs[1990].p.dem, refs[1990].p.oth], [3.8, 5.2], "1993: the Democrats' 3.75%");
assert.deepEqual([refs[1987].p.grn, refs[1987].p.oth], [1.4, 4.4], "1990: the Greens, whom only the election study lists in that term");
assert.deepEqual([refs[2004].p.onp, refs[2004].p.oth], [0.3, 6.5], "2007: One Nation's 32,650 votes, 0.26%");
assert.equal(refs[current], undefined, "the current term has no reference row");

/* 2013 and 2016 carry both elections in their source: the closing one is the row */
assert.equal(refs[2013].year, 2016);
assert.equal(refs[2022].date, elections.e2025.date);
/* the national record fills a named party below primary-history's 4% chart fold, moving its share out of Others */
assert.equal(refs[2013].p.onp, 1.3, "2016: One Nation's measured national share is not missing");
assert.equal(refs[2013].p.oth, 11.7, "2016: One Nation's share comes out of Others");
assert.equal(refs[2013].ledger.house[0].p.onp, 1.29, "2016: the expanded national row agrees with the summary");
/* a party the term's polls report, split out of Others where the AEC-derived history records it, else named as folded */
assert.equal(refs[1987].p.dem, Math.round(ph.fed.dem[ph.fed.years.indexOf(1990)] * 10) / 10, "1990: the Democrats from primary-history");
assert.equal(refs[1954].ledger.sen.find((r) => r.lab === "WA").p.dlp, 3.44, "1955: the expanded Senate ledger keeps WA's sub-4% DLP share");
assert.equal(refs[1963].ledger.house[0].p.dlp, 7.31, "1966: the expanded national House ledger still shows DLP separately");

/* the page draws it only on a past term, only in Primary (not consideration) and 2PP, in Seats where the term's
   MRPs give it seats to show (test-past-term-seats.mjs) and in Demographics split by place, and never as a poll */
const page = fs.readFileSync(path.join(ROOT, "polls", "index.html"), "utf8");
assert.match(page, /"electionRefs":\{/, "the polls page carries the reference rows");
assert.match(page, /const refFacet=e=>\(F==='primary'&&!consideration\)\|\|F==='twopp'\|\|\(F==='seats'&&!!e\?\.seats\)\|\|\(F==='demographics'&&SPLIT==='place'&&!!e\?\.place\);/, "Primary, 2PP, Seats where the row holds seats, and Demographics by place where it holds seat types");
assert.match(page, /const electionRef=\(\)=>\{const e=CYCLE!=='current'&&CYCLE!=='all'\?[^;]+;return e&&refFacet\(e\)\?e:null\}/, "past terms only");
assert.match(page, /<tr class="ref-row\$\{open\?' can-open':''\}" data-election="\$\{key\}">/, "the row is not a tr.poll, so nothing that reads polls (opening, sorting, tests) takes it for one");
assert.ok(!/electionRef|ref-row/.test(page.match(/const FACETS=\{[\s\S]*?\n\};/)[0]), "no facet's rows, sort or search read it");
assert.doesNotMatch(page, /under 4% of that vote/, "the expanded ledger has no obsolete 4% explanatory note");
assert.match(page, /– means the party did not stand/, "the dash legend explains a party that did not stand");
assert.match(page, /const v=k==='oth'\?e\.p\.oth\+inOthers:e\.p\[k\];/, "a party the term's polls have no column for stays in the row's Others");
/* informal, voting population and turnout: every past term's election carries all three, and each figure agrees with
   the committed copy of the source data/election-turnout.json names for it */
for (const [open, r] of Object.entries(refs)) {
  assert.ok(typeof r.informal === "number" && typeof r.turnout === "number", `${r.year}: informal and turnout`);
  assert.ok(r.informal > 0 && r.informal < 10 && r.turnout > 85 && r.turnout < 100, `${r.year}: plausible shares`);
  assert.ok(Number.isInteger(r.votes) && r.votes > 0, `${r.year}: formal and informal votes counted`);
  assert.equal(r.votes, turnout.votingPopulation[String(r.year)], `${r.year}: voting population is the source record's`);
}
assert.deepEqual(Object.keys(turnout.votingPopulation).sort(), Object.keys(turnout.elections).sort(), "one voting-population count per election");
assert.equal(turnout.votingPopulation["1940"], 3983272, "1940: the Parliamentary Library's national Total row");
assert.equal(refs[1940].votes, 4247847, "the term opened 1940: the 1943 election's national Total row");
assert.equal(refs[1943].votes, 4456994, "the term opened 1943: the 1946 election's national Total row");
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
  assert.equal(turnout.votingPopulation[y], cast, `${y}: voting population recomposes from the division counts`);
}
assert.equal(turnout.votingPopulation["2025"], 16409748, "2025: voting population is the tally room's national count");
assert.equal(turnout.elections["2025"].turnout, Math.round(10000 * 16409748 / 18091591) / 100, "2025: turnout is the tally room's votes over enrolment");
assert.equal(turnout.elections["2025"].informal, Math.round(1000 * 919512 / 16409748) / 10, "2025: informal is the tally room's");
assert.match(page, /castText=\[e\.informal!=null\?e\.informal\.toFixed\(1\)\+'% informal':'',e\.turnout!=null\?'from a turnout of '\+e\.turnout\.toFixed\(1\)\+'%':''\]\.filter\(Boolean\)\.join\(', '\)/, "the phone note reads x% informal, from a turnout of y%");
assert.match(page, /castShort=\[e\.informal!=null\?e\.informal\.toFixed\(1\)\+'%':'',e\.turnout!=null\?'from a turnout of '\+e\.turnout\.toFixed\(1\)\+'%':''\]\.filter\(Boolean\)\.join\(', '\)/, "the compact note reads x%, from a turnout of y%");
assert.match(page, /<span class="basis-short">\$\{shortFold\.trimStart\(\)\}<\/span><span class="basis-long">\$\{fold\.trimStart\(\)\}<\/span>/, "each width shows its own note");
assert.match(page, /F==='primary'&&i===labels\.length-1\?'Informal':label/, "the election-result heading alone renames Undecided to Informal");
assert.match(page, /\(grouped\.length\?'<p>Others include '\+esc\(andList\(grouped\)\)\+'<\/p>':''\)/, "folded parties are named in the opened ledger, not the Informal note");
for (const r of Object.values(refs)) assert.equal(String(r.year), r.date.slice(0, 4), `${r.year}: held in its labelled year`);
/* the opened row: every past election opens, to each table that a record holds */
const tables = (r) => ["house", "sen", "tpp"].filter((k) => r.ledger[k]).join();
for (const r of Object.values(refs)) {
  assert.ok(r.ledger, `${r.year}: the row opens`);
  const want = [1954, 1963, 1966, 1969, 1972].includes(r.year) ? "house,tpp" : r.year < 1949 ? "house,sen" : "house,sen,tpp";
  assert.equal(tables(r), want, `${r.year}: House by state always, the Senate where it was elected that day, 2PP by state from 1949`);
  assert.equal(!!r.ledger.src, r.year < 2004, `${r.year}: names the Parliamentary Library only where its figures are used`);
  assert.equal(/no general Senate election/.test(r.ledger.missing || ""), !r.ledger.sen, `${r.year}: says so where there was no Senate election`);
  assert.equal(/^Estimates/.test(r.ledger.note?.tpp || ""), !!r.ledger.tpp && r.year < 1983, `${r.year}: two-party estimates are called estimates`);
  for (const row of [...r.ledger.house, ...(r.ledger.sen || [])]) assert.ok(Math.abs(Object.values(row.p).reduce((a, v) => a + v, 0) + row.rest - 100) < 0.011, `${r.year} ${row.lab}: named shares and the rest make 100`);
  /* the national line reads as the result above it, but for 1943, where the sources differ on the Coalition */
  for (const k of ["alp", "lnp"]) if (!(k === "lnp" && r.year === 1943))
    assert.ok(Math.abs(r.ledger.house[0].p[k] - r.p[k]) < 0.061, `${r.year} ${k}: ${r.ledger.house[0].p[k]} v ${r.p[k]}`);
}
assert.deepEqual(refs[2022].ledger.house.map((r) => r.lab), ["Australia", "NSW", "Vic", "Qld", "WA", "SA", "Tas", "ACT", "NT"], "2025: the national line, then each state and territory");
assert.deepEqual(refs[1958].ledger.sen.map((r) => r.lab), ["Australia", "NSW", "Vic", "Qld", "WA", "SA", "Tas"], "1961: no territory senators yet");
assert.equal(refs[2022].ledger.house[0].p.alp, ph.fed.alp[ph.fed.years.indexOf(2025)], "2025: the national House line is primary-history's");
assert.equal(refs[1958].ledger.house[3].p.alp, 48.06, "1961: Labor's Queensland primary, 365,930 of 761,481");
assert.match(refs[1949].ledger.note.sen, /^A double dissolution/, "1951: a double dissolution");
assert.ok(refs[1980].ledger.src && !refs[1980].ledger.src.tppAec && refs[1993].ledger.src.tppAec, "1996: the two-party figures are the AEC's");
/* the count by seat type (Demographics > Place): every election from 1996, agreeing with the chart's series */
{
  const places = read(path.join(ROOT, "data", "place-results.json"));
  const withPlace = electionRefs(source, cycles, ph, turnout, read(path.join(ROOT, "data", "2pp-history.json")), older, elections, undefined, undefined, places);
  const held = Object.values(withPlace).filter((r) => r.place);
  assert.deepEqual(held.map((r) => r.year).sort(), ph.fed.classes.inner.years, "a seat-type count for each election from 1996, and none before");
  for (const r of held) for (const cut of ["inner", "rural"]) {
    const series = ph.fed.classes[cut], at = series.years.indexOf(r.year);
    for (const k of ["alp", "lnp"]) assert.equal(r.place[cut][k], series[k][at], `${r.year} ${cut} ${k}`);
    assert.ok(Math.abs(Object.values(r.place[cut]).reduce((a, v) => a + v, 0) - 100) < 0.05, `${r.year} ${cut}: shares make 100`);
  }
}
console.log("election reference rows: ok");
