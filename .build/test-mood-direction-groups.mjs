/* test-mood-direction-groups.mjs: national direction by group of voters on the mood page
   (newtracker/direction-groups.mjs, data-step/direction-groups.mjs, freshwater-direction-groups.mjs, direction-groups-update.mjs).
   Freshwater's workbooks against its store; the stores' groups read onto the site's; which groups are offered and why; the
   written lines against all voters' and the polls; a pollster left out; a new workbook and the alarm; the page's words.
   Run: node .build/test-mood-direction-groups.mjs */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { MAX_HALF, MIN_HOUSES, PARTY_VOTERS, SCALES, SETS, cellsOf, coverage, fitAll, fitsOf, halfPoints, pollsOf, readings, sharesOf, strangeVotes, votersOf } from "./newtracker/direction-groups.mjs";
import { gaps } from "./newtracker/leader-groups.mjs";
import { DEMO_SHARE } from "./newtracker/demo-groups.mjs";
import { directionTable, run as freshwater } from "./freshwater-direction-groups.mjs";
import { EVERY_POLL, NONE_PRINTED, WAITING, overdue, run as update } from "./direction-groups-update.mjs";
import { moodGroupAlone, moodGroupHead, moodGroupWho } from "./dawn/copy.mjs";

const ROOT = path.resolve(import.meta.dirname, ".."), read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} v ${b}`), DAY = (iso) => Math.floor(Date.parse(iso + "T00:00:00Z") / 864e5);
const stores = Object.fromEntries(["essential", "roymorgan", "redbridge", "freshwater"].map((k) => [k, read(`data/${k}-direction-groups.json`)])), { direction, polls: voting } = read("data/polls.json");

/* ---- Freshwater's workbooks ---- */
const table = (over = {}) => [{}, { A: "Generally speaking, do you think that Australia is currently heading in the right direction, or the wrong direction? by CROSSBREAKS" },
  { A: "Column %", B: "Total", C: "Male", D: "Female", E: "18-34 years", F: "35-54 years", G: "55+ years" },
  { A: "Right direction", B: 0.31, C: 0.35, D: 0.27, E: 0.36, F: 0.31, G: 0.27 }, { A: "Wrong direction", B: 0.55, C: 0.55, D: 0.55, E: 0.45, F: 0.56, G: 0.62 }, { A: "Unsure", B: 0.14, C: 0.1, D: 0.18, E: 0.19, F: 0.13, G: 0.11 }].map((r, i) => ({ ...r, ...over[i] }));
{
  const { store, problems, unknown } = await freshwater({ write: false, get: async () => { throw new Error("offline"); } });
  assert.deepEqual(problems, []); assert.deepEqual(unknown, [], "every heading is known");
  assert.deepEqual(store.waves, stores.freshwater.waves, "the store is what the workbooks print");
  assert.ok(Object.keys(store.waves).length >= 5);
  assert.deepEqual(stores.freshwater.waves["2026-05-15"].dims.age["55+ years"], { r: 23.4, w: 66.2, u: 10.4 }, "May 2026, over-55s, as printed");
  const t = directionTable(table(), "x"); assert.deepEqual(t.dims.gender.Female, { r: 27, w: 55, u: 18 });
  const besideState = directionTable([...table(), ...table({ 1: { A: "Do you think that [STATE] is heading in the right direction, or wrong direction at this time?" } })], "x");
  assert.equal(besideState.total.r, 31, "the state-direction table beside it is not another national table");
  const august = directionTable(table({ 2: { H: "$49,999 or less", I: "New South Wales", J: "Else" }, 3: { H: 0.3, I: 0.4, J: 0.5 }, 4: { H: 0.6, I: 0.5, J: 0.4 }, 5: { H: 0.1, I: 0.1, J: 0.1 } }), "x");
  assert.deepEqual([august.dims.income["$49,999 or less"], august.dims.state["New South Wales"], august.dims.state.Else], [{ r: 30, w: 60, u: 10 }, { r: 40, w: 50, u: 10 }, { r: 50, w: 40, u: 10 }]);
  assert.throws(() => directionTable(table({ 3: { D: 0.4 } }), "x"), /not shares of one/);
  assert.throws(() => directionTable(table({ 1: { A: "Is New Zealand heading in the right direction?" } }), "x"), /no tables/);
  assert.throws(() => directionTable([], "x"), /no tables/);
  const said = []; directionTable(table({ 2: { H: "Left-handed" }, 3: { H: 0.3 }, 4: { H: 0.6 }, 5: { H: 0.1 } }), "x", (m) => said.push(m)); assert.match(said[0], /Left-handed/);
  /* a poll whose row links a workbook is fetched once, kept, and held to the row's figures */
  const own = fs.mkdtempSync(path.join(os.tmpdir(), "fwdir-")), row = { pollster: "Freshwater", date: "2027-02-02", dateStart: "2027-01-30", right: 31, wrong: 55, unsure: 14, url: "https://freshwaterstrategy.com/wp-content/uploads/x.xlsx" };
  const rows = [...direction.filter((d) => d.pollster === "Freshwater" && stores.freshwater.waves[d.date]), row], known = Object.fromEntries(Object.entries(stores.freshwater.waves).map(([, w]) => [path.join(ROOT, w.src.workbook), [w.total, w.dims]]));
  const back = (cell) => ({ r: cell.r / 100, w: cell.w / 100, u: (100 - cell.r - cell.w) / 100 });
  const fake = (file) => { if (!known[file]) return table(); const [total, dims] = known[file], cols = [total, ...Object.values(dims).flatMap((g) => Object.values(g))], names = ["Total", ...Object.values(dims).flatMap((g) => Object.keys(g))], L = "BCDEFGHIJKLMNOPQRSTUVWXYZ", line = (A, f) => ({ A, ...Object.fromEntries(cols.map((c, i) => [L[i], f(c, i)])) });
    return [{}, table()[1], line("Column %", (c, i) => names[i]), line("Right direction", (c) => back(c).r), line("Wrong direction", (c) => back(c).w), line("Unsure", (c) => back(c).u)]; };
  const go = (r, get = async () => Buffer.from("PK...")) => freshwater({ rows: [...rows.slice(0, -1), r], own, get, read: fake, write: false, previous: { waves: {} } });
  assert.match((await go(row)).warnings[0], /a workbook is there to file/);
  assert.match((await go(row, async () => Buffer.from("<html>"))).warnings[0], /isn't a workbook/);
  fs.writeFileSync(path.join(own, "2027-02-02-workbook.xlsx"), "PK...");
  const got = await go(row); assert.ok(got.added.includes("2027-02-02") && got.store.waves["2027-02-02"].dims.age["55+ years"].w === 62, "read once it is there");
  assert.match((await go({ ...row, wrong: 57 })).problems[0], /wrong is 55 in the workbook and 57 in polls.json/);
  fs.rmSync(own, { recursive: true });
}

/* ---- the stores' groups on the site's own, and the readings ---- */
{
  const rb = cellsOf({ education: { "Less than year 12": { r: 20, w: 70, u: 10 }, "Year 12 or equivalent": { r: 30, w: 50, u: 20 } }, ownership: { "Renting and other": { r: 1, w: 1, u: 98 }, "Owned outright": { r: 30, w: 60, u: 10 } }, generation: { "Gen-Z": { r: 30, w: 50, u: 20 } } });
  near(rb.education["Year 12 or less"].U, 16.1, 1e-9, "RedBridge's two school rows are one group, unsure too");
  assert.deepEqual([Object.keys(rb.housing), Object.keys(rb.generation)], [["Own outright"], ["Gen Z"]], "renters who come with others stay out");
}
const M = read(".build/newtracker/assets/dawn-mood.json"), LAST = M.weeks.length - 1, from = M.election.date;
const onRow = new Map(direction.map((d) => [d.pollster + "|" + d.date, d]));
const reads = direction.filter((d) => d.date >= from).map((d) => ({ house: d.pollster, end: d.date, mid: Math.round((DAY(d.dateStart || d.date) + DAY(d.date)) / 2), n: d.sample || 1200, R: d.right, W: d.wrong, U: d.unsure }));
const firsts = new Map(voting.map((p) => [p.pollster + "|" + p.date, p])), primary = (house, date) => firsts.get(house + "|" + date);
const polls = pollsOf(stores), every = readings({ polls, read: reads, from, primary }), fits = fitAll(every), rows = every.filter((r) => r.balance);
{
  for (const p of polls) if (p.date >= from) assert.ok(onRow.has(p.house + "|" + p.date), `${p.house} ${p.date} stands on a poll the site shows`);
  const r = rows.find((x) => x.house === "Freshwater" && x.date === "2026-05-15" && x.group === "55+");
  near(r.balance.y, Math.log(23.4 / 66.2) - Math.log(26.8 / 59.8), 1e-9, "a reading is the group's balance less all voters' in the same poll");
  assert.ok(rows.some((x) => x.house === "Roy Morgan" && x.set === "gender"), "Roy Morgan's men and women, against its own row");
  assert.ok(!rows.some((x) => x.set === "state" && x.house !== "Freshwater"), "nobody else's states: SEC Newgate's are about the state's own direction");
  assert.deepEqual(rows.filter((x) => x.set === "state" && x.date === "2026-08-26").map((x) => x.group).sort(), ["NSW", "Qld", "SA", "Vic", "WA"], "Freshwater's August 2026 states, named in full, still read");
}

/* ---- which groups are offered ---- */
const today = DAY(M.asOf), all = { R: M.right.v[LAST], W: M.wrong.v[LAST], U: M.unsure[LAST] }, shown = new Set(M.groups.map((g) => g.group));
for (const s of SCALES) for (const f of [fits, fits.vote]) assert.deepEqual(f[s].settings.edges, [], s + ": the settings sit inside the grid");
for (const g of ["Men", "Women", "18–34", "35–54", "55+", "Labor voters", "Coalition voters", "One Nation voters"]) if (!shown.has(g)) console.warn(`  ${g} is off the mood page's menu, though Josh asked for groups there (28 Dec 2026): ${coverage(fits, SETS.find((s) => s.groups.includes(g)).id + "|" + g, today, all).why}`);
assert.ok(shown.size >= 5, "a menu worth opening: " + [...shown].join(", "));
for (const set of SETS) for (const group of set.groups) {
  const c = coverage(fits, set.id + "|" + group, today, all), houses = Object.keys(c.houses).length;
  if (shown.has(group)) assert.ok(houses >= MIN_HOUSES && c.half <= MAX_HALF * 1.1, `${group}: two pollsters, and within ${MAX_HALF} points (${houses}, ${c.half})`);
  else assert.ok(!c.ok || c.half > 0.85 * MAX_HALF, `${group} could be shown`);
}
near(halfPoints({ R: 25, W: 60, U: 15 }, 0.1, 0).right, halfPoints({ R: 25, W: 60, U: 15 }, 0.1, 0).wrong, 1e-9, "a change in the balance moves both answers alike");

near(sharesOf({ R: 25, W: 60, U: 15 }, 0, 0).R, 25, 1e-9, "no gap leaves all voters' shares"); near(sharesOf({ R: 25, W: 60, U: 15 }, 1, 0).U, 15, 1e-9, "and the balance leaves unsure alone");

/* ---- voters by party ---- */
{
  for (const p of polls) assert.deepEqual(strangeVotes(p.vote), [], `${p.house} ${p.date}: every row of its table by vote is placed`);
  assert.deepEqual(strangeVotes({ "Trumpet of Patriots": {}, "Voted Labor 2025": {} }), ["Trumpet of Patriots"]);
  assert.deepEqual(votersOf({ "Voted Labor 2025": { r: 60, w: 30, u: 10 }, "Other parties and candidates": { r: 1, w: 2, u: 97 } }), {}, "how people voted last time is not how they'd vote now, and the rest are no one party's");
  const two = { Liberal: { r: 21, w: 61, u: 18 }, "CLP/LNP/Nat": { r: 11, w: 79, u: 10 } };
  near(votersOf(two, { Lib: 13, LNP: 4, Nat: 2 })["Coalition voters"].W, (13 * 61 + 6 * 79) / 19, 1e-9, "RedBridge's two Coalition rows are one group");
  near(votersOf(two)["Coalition voters"].W, (13 * 61 + 6 * 79) / 19, 1e-9, "with the split of the polls before where a poll prints none");
  const party = rows.filter((r) => r.set === "vote"), at = (house, date, group) => every.find((r) => r.house === house && r.date === date && r.group === group);
  assert.ok(!party.some((r) => r.house === "Freshwater" && r.date < "2026-03-01"), "Freshwater's tables by 2025 vote stay out");
  for (const g of Object.keys(PARTY_VOTERS)) assert.ok(new Set(party.filter((r) => r.group === g).map((r) => r.house)).size >= 2, g + ": two pollsters or more");
  /* wrong alone: put back through the group's own unsure share it gives the printed wrong */
  const lib = at("Roy Morgan", "2026-09-06", "Coalition voters"), us = gaps(fits.vote.undecided.series.get("vote|Coalition voters"), fits.vote.undecided.settings, [lib.day])[0];
  assert.equal(lib.R, null); near(sharesOf(lib.total, lib.balance.y, us.m).W, lib.W, 1e-6, "Roy Morgan's Coalition voters, from wrong alone");
  assert.ok(lib.balance.v > lib.k * (100 / lib.W), "and it is trusted less than a poll that prints both");
  assert.equal(at("Roy Morgan", "2026-09-06", "One Nation voters").balance, null, "where wrong takes nearly everyone it can't say how the few others split");
  assert.ok(at("Roy Morgan", "2026-09-06", "Labor voters").R > 0, "Labor's voters have both");
}

/* ---- the written lines ---- */
for (const g of M.groups) {
  const mine = rows.filter((r) => r.set === g.set && r.group === g.group), n = g.right.v.length;
  assert.equal(g.i0 + n - 1, LAST, g.group + ": a line to today");
  assert.equal(g.polls.length, mine.length, g.group + ": a dot for every poll that asked");
  assert.ok(g.polls.every((p) => p.k && p.m >= from), g.group + ": each dot opens its poll");
  for (let j = 0; j < n; j++) {
    near(g.right.v[j] + g.wrong.v[j] + g.unsure[j], 100, 0.011, g.group + ": the three answers make 100");
    for (const k of ["right", "wrong"]) assert.ok(g[k].lo[j] < g[k].v[j] && g[k].v[j] < g[k].hi[j], `${g.group} ${k}, week ${j}: inside its band`);
  }
  for (const [k, K] of [["right", "R"], ["wrong", "W"]]) {
    const at = `${g.group}, ${k}`, gap = g[k].v.map((v, j) => v - M[k].v[g.i0 + j]), mean = gap.reduce((a, b) => a + b, 0) / n;
    near(gap.at(-1), g.gap[k].v, 0.11, at + ": the gap said is the gap drawn");
    assert.ok(g.gap[k].lo < g.gap[k].v && g.gap[k].v < g.gap[k].hi && (g.set === "vote" || g.gap[k].hi - g.gap[k].lo < g[k].hi.at(-1) - g[k].lo.at(-1)), at + ": the gap is known better than the share");
    near(g.since[k].chg ?? g.since[k].v, g[k].v.at(-1) - g[k].v[0], 0.11, at + ": the change since the first week");
    /* a party's few polls sit at their own dates and houses' levels, so its line is held to them more loosely */
    const told = mine.filter((r) => r[K] != null); near(mean, told.reduce((a, r) => a + r[K] - r.total[K], 0) / told.length, g.set === "vote" ? 4 : 1.5, at + ": all voters' line plus the gap its polls print");
  }
}
/* a set that takes in everyone has to come back to everyone */
for (const id of ["gender", "age"]) { const mine = M.groups.filter((g) => g.set === id); if (mine.length !== SETS.find((s) => s.id === id).groups.length) continue;
  for (const k of ["right", "wrong"]) near(mine.reduce((a, g) => a + DEMO_SHARE[g.group] * g[k].v.at(-1), 0), M[k].v[LAST], 1, `${id}, ${k}: the parts make the whole`); }
/* one pollster left out at a time: the others say where its groups fall, inside the margin, and better than no gap would */
const left = {};
for (const s of SCALES) for (const [who, f, least] of [["groups", fits, 100], ["parties", fits.vote, 30]]) {
  let n = 0, inside = 0, miss = 0, none = 0; const { series, settings } = f[s], { s: spread, tau } = settings.best;
  for (const rs of series.values()) for (const h of new Set(rs.map((r) => r.house))) {
    const rest = rs.filter((r) => r.house !== h), held = rs.filter((r) => r.house === h); if (!rest.length) continue;
    gaps(rest, settings, held.map((r) => r.day)).forEach((q, i) => { const d = held[i].y - q.m; n++; miss += Math.abs(d); none += Math.abs(held[i].y); inside += Math.abs(d) <= 1.96 * Math.sqrt(q.sd ** 2 + held[i].v + spread ** 2 + tau ** 2); });
  }
  assert.ok(n >= least && inside / n >= 0.88 && miss < 0.7 * none, `${who}, ${s}, a pollster left out: ${n} readings, ${Math.round(100 * inside / n)}% inside, ${(miss / n).toFixed(3)} against ${(none / n).toFixed(3)}`);
  (left[who] ||= []).push(`${s} ${(miss / n).toFixed(3)} v ${(none / n).toFixed(3)} (${Math.round(100 * inside / n)}% of ${n} inside)`);
}

/* ---- the alarm ---- */
{
  const st = Object.fromEntries(Object.values(EVERY_POLL).map(({ store }) => [store, stores[store]]));
  assert.deepEqual(overdue({ direction, stores: st, now: Date.parse("2026-12-28") }), [], "every poll this term has its tables, or is listed as printing none or waiting on a person");
  for (const k of WAITING) { const [house, date] = k.split("|"); assert.ok(onRow.has(k), k + ": a poll that exists"); if (stores[EVERY_POLL[house].store].waves[date]) console.warn(`  ${k} is on file now: take it off WAITING in direction-groups-update.mjs`); }
  for (const [house, { store }] of Object.entries(EVERY_POLL)) {
    const newest = Object.keys(stores[store].waves).at(-1), waves = Object.fromEntries(Object.entries(stores[store].waves).filter(([d]) => d !== newest));
    assert.ok(overdue({ direction, stores: { ...st, [store]: { waves } }, now: Date.parse("2027-01-31") }).some((x) => x.startsWith(house + " ")), house + ": a missing poll is noticed");
  }
  assert.deepEqual(overdue({ direction: [{ pollster: "Essential", date: "2027-01-25" }], stores: st, now: Date.parse("2027-01-31") }), [], "not in its first days");
  assert.ok([...NONE_PRINTED].every((k) => onRow.has(k)), "the list names polls that exist");
  const r = await update({ job: async () => { throw new Error("broken"); }, now: Date.parse("2026-12-28") }); assert.match(r.problems[0], /Freshwater: broken/);
  const wrapper = fs.readFileSync(path.join(ROOT, ".build/crosstabs-updater.sh"), "utf8");
  assert.match(wrapper, /leader-groups-update direction-groups-update; do/); assert.match(wrapper, /\|DIRGROUPS_STATUS\*\)/); assert.match(wrapper, /FILES\+=\(data\/freshwater-direction-groups\.json\)/);
}

/* ---- the page ---- */
const D = JSON.parse(fs.readFileSync(path.join(ROOT, "mood", "index.html"), "utf8").match(/<script id="dawn-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
assert.deepEqual(D.groupMenu.flatMap((t) => t.groups).sort(), [...shown].sort(), "the menu offers the groups that pass");
D.groups.forEach((g, i) => { assert.deepEqual([g.right, g.wrong, g.unsure], [M.groups[i].right, M.groups[i].wrong, M.groups[i].unsure], g.group + ": the figures as written"); assert.match(g.dek, g.i0 ? /, among .+, since [A-Z][a-z]+ \d{4}$/ : /, among [^,]+$/); assert.ok(g.head.length <= 100, g.head); });
const say = (r, w) => moodGroupHead({ gap: { right: { v: r[0], lo: r[1], hi: r[2] }, wrong: { v: w[0], lo: w[1], hi: w[2] } } }, "over-55s");
assert.equal(say([-3, -5, -0.9], [5.9, 3.5, 8.2]), "Over-55s are 5.9 points likelier than all voters to say Australia is on the wrong track", "the biggest clear difference");
assert.equal(say([-2.9, -4.4, -1.4], [-4, -9, 1]), "Over-55s are 2.9 points less likely than all voters to say Australia is heading in the right direction", "a bigger gap inside its margin is no claim");
assert.equal(say([1, -1, 3], [0, -2, 2]), "Over-55s see the country’s direction much as all voters do");
const P = (...ps) => ({ polls: ps.map(([h, m]) => ({ h, m })) });
assert.equal(moodGroupAlone(P(["A", "2026-01-01"], ["B", "2026-02-01"], ["A", "2026-03-10"], ["A", "2026-05-10"])).alone, "Only A’s polls have shown this group since February 2026.");
assert.equal(moodGroupAlone(P(["A", "2026-01-01"], ["B", "2026-04-20"], ["A", "2026-05-01"], ["A", "2026-05-10"])), null, "not for a few weeks");
for (const g of D.groups) { const w = moodGroupWho(g); assert.deepEqual(g.who || null, w, g.group + ": the note says who a party's voters are"); assert.equal(!!w, g.set === "vote"); if (w) assert.ok(w.short.length <= 80 && w.tiny.length <= 42, w.short); }
console.log(`PASS: national direction by group – ${M.groups.length} groups shown from ${rows.length} readings; a pollster left out: ${Object.entries(left).map(([k, v]) => k + " " + v.join(", ")).join("; ")}`);
