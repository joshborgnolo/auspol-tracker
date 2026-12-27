#!/usr/bin/env node
/* New polls' leader ratings and preferred prime minister by group arrive by themselves. For each house a poll already
   on file is played again as if it had just come out: under a date no reader has seen (so none of the lists of polls
   checked by hand can help), or from the source its finder would meet. The same figures have to come back. Then: a
   poll on file changes nothing, a changed format stops that house out loud and no other, and a state poll stays out. */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as resolve from "./leader-subgroups-resolve.mjs";
import * as redbridge from "./leader-subgroups-redbridge.mjs";
import * as demosau from "./leader-subgroups-demosau.mjs";
import * as essential from "./leader-subgroups-essential.mjs";
import * as freshwater from "./leader-subgroups-freshwater.mjs";
import * as questions from "./leader-questions-by-group.mjs";
import * as npq from "./newspoll-quarterly-leadership.mjs";
import { inspect, run as findWorkbooks } from "./freshwater-workbooks.mjs";
import { loadInteractive, loadTrends } from "./demosau-trends.mjs";
import { mergeHouses, settle, within } from "./leader-store-merge.mjs";
import { buildStore, HOUSES } from "./leader-rating-subgroups.mjs";
import { EVERY_POLL, NONE_PRINTED, overdue, run as update } from "./leader-groups-update.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8"), json = (file) => JSON.parse(read(file));
const polls = json("data/polls.json"), ratings = json("data/leader-rating-subgroups.json"), preferred = json("data/preferred-pm-subgroups.json"), npStore = json("data/newspoll-quarterly-leadership.json");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "leader-replay-"));
process.on("exit", () => fs.rmSync(tmp, { recursive: true, force: true }));
const NEW = "2027-02-07", START = "2027-02-01";
/* the figures of a reading, without what is about the file they were read from */
const figures = (l) => ({ leader: l.leader, name: l.name, total: l.total, dims: l.dims });
const same = (a, b, what) => { assert.ok(a.length && a.length === b.length, `${what}: ${a.length} people and ${b.length}`); assert.deepEqual(a.map(figures), b.map(figures), what); };
const onFile = (house, date) => ratings.waves.find((w) => w.house === house && w.date === date).leaders;
const pmOnFile = (house, date, options) => preferred.waves.find((w) => w.house === house && w.date === date && w.options.map((o) => o.leader).join("+") === options);
const table = ({ total, dims }) => ({ total, dims });
const quiet = (list) => assert.deepEqual(list, [], "nothing is left out");

/* ---- 1. Resolve: a month's rows in the CSV its updater saves ---------------- */
{
  const date = "2026-12-06", rows = resolve.parseResolveCsv(read("data/resolve-political-monitor.csv"));
  const row = polls.approval.find((r) => r.firm === "Resolve" && Math.abs(Date.parse(r.date) - Date.parse(date)) <= 3 * 864e5), approval = [...polls.approval, { ...row, date: NEW }];
  const again = [...rows, ...rows.filter((r) => r.date === date).map((r) => ({ ...r, date: NEW }))];
  const wave = resolve.buildWaves({ rows: again, approval }).find((w) => w.date === NEW);
  same(wave.leaders, onFile("Resolve", date), "Resolve ratings");
  assert.deepEqual(table(questions.resolvePreferred(again, approval).find((w) => w.date === NEW)), table(pmOnFile("Resolve", date, "albanese+taylor+hanson")), "Resolve preferred prime minister");
  assert.throws(() => resolve.buildWaves({ rows: again, approval: polls.approval }), /no leader ratings for this poll yet/, "not before the site has the poll");
  assert.throws(() => resolve.buildWaves({ rows: again, approval: [...polls.approval, { ...row, date: NEW, alb: row.alb + 5 }] }), /on the site/, "a table that isn't the site's poll");
  assert.throws(() => resolve.buildWaves({ rows: again.map((r) => (r.date === NEW && r.answer === "Very good" ? { ...r, answer: "Excellent" } : r)), approval }), /unrecognised/, "a changed answer");
}
console.log("1. Resolve: OK");

/* ---- 2. RedBridge/Accent: the report its updater reads ---------------------- */
{
  const date = "2026-10-02", dir = path.join(HERE, "redbridge-src"), slug = fs.readdirSync(dir).filter((f) => f.endsWith("-federal-poll.json")).find((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).date === date).slice(0, -5);
  const text = fs.readFileSync(path.join(dir, `${slug}.txt`), "utf8"), notes = [];
  same(redbridge.parseReportPeople(text, { date: NEW, source: { path: "new" }, notice: (n) => notes.push(n) }), onFile("RedBridge/Accent", date).filter((l) => l.kind === "current-table"), "RedBridge ratings");
  const row = polls.ppm.find((r) => r.firm === "RedBridge/Accent" && r.date === date), poll = polls.polls.find((p) => p.pollster === "RedBridge/Accent" && p.date === date);
  const canonical = { polls: [{ ...poll, date: NEW }], ppm: [{ ...row, date: NEW }] }, reports = [{ text, meta: { date: NEW, slug }, source: { kind: "pdf" } }];
  const [pm] = redbridge.preferredWaves({ reports, canonical, notice: (n) => notes.push(n) });
  assert.deepEqual(table(pm), table(pmOnFile("RedBridge/Accent", date, "albanese+taylor+hanson")), "RedBridge preferred prime minister");
  quiet(notes);
  assert.throws(() => redbridge.preferredWaves({ reports, canonical: { ...canonical, ppm: [{ ...row, date: NEW, opp: row.opp + 1 }] } }), /on the site/, "a column read as another's");
  assert.throws(() => redbridge.parsePreferred(text.replace("4. About the same", "4. Someone else"), { date: NEW }), /its answers are now/);
  assert.throws(() => redbridge.parseReportPeople(text.replaceAll("All voters", "Everybody"), { date: NEW, source: {} }), /All voters row missing/);
  redbridge.parseReportPeople(text.replaceAll("Provincial", "Regional city"), { date: NEW, source: { path: "new" }, notice: (n) => notes.push(n) });
  assert.ok(notes.some((n) => /"Regional city"/.test(n)), "a renamed group is named, not filed under a guess");
}
console.log("2. RedBridge/Accent: OK");

/* ---- 3. DemosAU: a row on its trends page, and an interactive of its own ----- */
{
  const trends = structuredClone(await loadTrends()), notes = [], notice = (n) => notes.push(n);
  const date = "2026-09-14", old = trends.polls.find((w) => w.end === date), id = "p90";
  trends.polls.push({ ...old, poll: id, start: START, end: NEW });
  for (const list of [trends.ratings, trends.ppm, trends.trend_groups.ratings, trends.trend_groups.ppm]) list.push(...list.filter((r) => r.poll === old.poll).map((r) => ({ ...r, poll: id })));
  const at = (rows, key, from, to) => rows.filter((r) => r[key] === "DemosAU" && r.date === from).map((r) => ({ ...r, date: to, ...(key === "pollster" ? { dateStart: START } : {}) }));
  const site = { polls: [...polls.polls, ...at(polls.polls, "pollster", date, NEW)], approval: [...polls.approval, ...at(polls.approval, "firm", date, NEW)] };
  const wave = (await demosau.buildWaves({ trends, canonical: site, notice })).find((w) => w.date === NEW);
  same(wave.leaders, onFile("DemosAU", date), "DemosAU ratings from the trends page");
  const [pm] = (await questions.demosauPreferred(notice, { trends, polls: site.polls })).filter((w) => w.date === NEW);
  assert.deepEqual(table(pm), table(pmOnFile("DemosAU", date, "albanese+taylor+hanson")), "DemosAU preferred prime minister from the trends page");

  const nov = "2026-11-22", url = "https://demosau.com/wp-content/uploads/DemosAU/national-poll-feb-2027.html", copy = structuredClone(await loadInteractive(demosau.NOVEMBER_URL));
  const own = { ...polls, polls: [...polls.polls, ...at(polls.polls, "pollster", nov, NEW).map((r) => ({ ...r, dateStart: polls.polls.find((p) => p.pollster === "DemosAU" && p.date === nov).dateStart, releaseUrl: url }))], approval: [...polls.approval, ...at(polls.approval, "firm", nov, NEW)] };
  const leaders = demosau.anyInteractiveLeaders(copy, { url, path: "x", date: NEW }, notice);
  same(leaders, onFile("DemosAU", nov), "DemosAU ratings from an interactive");
  const interactive = async (u) => (u === url ? copy : loadInteractive(u));
  const asked = (await questions.demosauPreferred(notice, { polls: own.polls, interactive })).filter((w) => w.date === NEW);
  assert.equal(asked.length, 3);
  for (const w of asked) assert.deepEqual(table(w), table(pmOnFile("DemosAU", nov, w.options.map((o) => o.leader).join("+"))), `DemosAU ${w.measure} from an interactive`);
  assert.equal((await questions.demosauQualities(notice, { polls: own.polls, interactive })).filter((w) => w.date === NEW).length, json("data/leader-question-subgroups.json").readings.filter((r) => r.house === "DemosAU" && r.date === nov).length);
  quiet(notes);
  const reversed = structuredClone(copy); reversed.data.options.filter((o) => o.question === "ppl1").forEach((o) => { o.pos = 4 - o.pos; });
  assert.throws(() => demosau.anyInteractiveLeaders(reversed, { url, path: "x", date: NEW }), /answers are Negative/, "answers in another order");
  assert.ok(!demosau.interactiveRows([{ pollster: "DemosAU (Vic)", releaseUrl: url }]).length, "a state poll of DemosAU's isn't a national one");
}
console.log("3. DemosAU: OK");

/* ---- 4. Essential: its question about a leader, in the CSV its updater saves -- */
{
  const notes = [], rows = essential.parseEssentialCsv(read("data/essential-report.csv")).filter((r) => r.dataset === "approval_of_pauline_hanson").map((r) => ({ ...r, date: NEW }));
  const [wave] = essential.newRatingWaves(rows, { reportIndex: {}, polls: [], approval: [] }, (n) => notes.push(n));
  same(wave.leaders, ratings.waves.find((w) => w.house === "Essential" && w.date === "2026-04-28" && w.leaders[0].leader === "hanson").leaders, "Essential's rating of Hanson");
  quiet(notes);
}
console.log("4. Essential: OK");

/* ---- 5. Freshwater: a post on its Insights page, and the workbook behind it --- */
{
  const post = "https://freshwaterstrategy.com/2026/05/19/afr-freshwater-strategy-poll-polling-data-may-2026/", state = "https://freshwaterstrategy.com/2027/01/19/herald-sun-freshwater-strategy-poll-polling-data/";
  const book = "https://freshwaterstrategy.com/wp-content/uploads/2026/05/book.xlsx", victoria = "https://freshwaterstrategy.com/wp-content/uploads/2027/01/vic.xlsx";
  const bytes = fs.readFileSync(path.join(HERE, "freshwater-issues-src", "2026-05-workbook.xlsx")), dir = path.join(tmp, "freshwater");
  const site = { dir, known: [], writeFiles: true, fetchBuffer: async (url) => (url === book ? bytes : Buffer.from("not a national workbook")),
    fetchText: async (url) => (url === post ? `<a href="${book}">Data</a>` : url === state ? `<a href="${victoria}">Data</a>` : `<a href="${post}"></a><a href="${state}"></a>`) };
  const found = await findWorkbooks(site);
  assert.deepEqual([found.changed, found.added, found.problems], [true, ["2026-05-15"], []], "the national workbook is kept and the state one isn't");
  const notes = [], waves = freshwater.buildWaves(undefined, { newCache: dir, notice: (n) => notes.push(n) }).filter((w) => w.date === "2026-05-15");
  assert.equal(waves.length, 2, "the copy on file and the one just found");
  same(waves[1].leaders, waves[0].leaders, "Freshwater ratings");
  const pm = freshwater.preferredPmWaves(undefined, { newCache: dir }).filter((w) => w.date === "2026-05-15");
  assert.deepEqual(table(pm[1]), table(pm[0]), "Freshwater preferred prime minister");
  quiet(notes);
  assert.equal((await findWorkbooks(site)).changed, false, "the same page again changes nothing");
  assert.equal(inspect(path.join(HERE, "test-leader-groups-replay.mjs")).national, false);
  await assert.rejects(findWorkbooks({ ...site, dir: path.join(tmp, "none"), fetchText: async () => "<html></html>" }), /the page has changed/);
}
console.log("5. Freshwater Strategy: OK");

/* ---- 6. Newspoll's quarter: the tables PDF, or the charts of an article it could read ---- */
{
  const outPath = path.join(tmp, "npql.json"), srcDir = path.join(tmp, "npq"), pollsPath = path.join(tmp, "polls.json"), date = "2026-03-26", pdf = "https://origin.theaustralian.com.au/x.pdf";
  const text = read(".build/newspoll-quarterly-src/tables-2026-03-26.txt"), want = npStore.waves.find((w) => w.date === date);
  // the quarter a year on, so SOURCES has nothing for it
  const next = (d) => d && d.replace("2026", "2027"), quarter = polls.polls.find((p) => p.pollster === "Newspoll (pooled)" && p.date === date);
  const site = { polls: [{ ...quarter, date: next(date), dateStart: next(quarter.dateStart) }], approval: polls.approval.filter((r) => r.firm === "Newspoll" && r.date <= date && r.date >= quarter.dateStart).map((r) => ({ ...r, date: next(r.date) })) };
  const put = (sources) => { fs.rmSync(srcDir, { recursive: true, force: true }); fs.mkdirSync(srcDir); fs.writeFileSync(path.join(srcDir, "sources.json"), JSON.stringify(sources)); fs.rmSync(outPath, { force: true }); };
  fs.writeFileSync(pollsPath, JSON.stringify(site));
  const ctx = { pollsPath, outPath, srcDir, writeFiles: true, pdfText: async () => text, fetchText: async () => { throw new Error("no fetch expected"); } };
  put({ [next(date)]: { article: "a", pdf } });
  const first = await npq.run(ctx), leaders = JSON.parse(fs.readFileSync(outPath, "utf8")).waves[0].leaders;
  assert.deepEqual([first.added, first.problems, first.waiting], [[next(date)], [], []]);
  for (const id of Object.keys(want.leaders)) assert.deepEqual(table(leaders[id]), table(want.leaders[id]), `Newspoll quarterly ${id}`);
  assert.equal(fs.readFileSync(path.join(srcDir, `tables-${next(date)}.txt`), "utf8"), text, "the text is kept for its preferred prime minister table");
  assert.deepEqual(questions.newspollBetterPm(text, { date }).map(table), preferred.waves.filter((w) => w.house === "Newspoll" && w.date === date).map(table).sort((a, b) => ("ley" in b.total) - ("ley" in a.total)), "Newspoll better prime minister");
  assert.equal((await npq.run({ ...ctx, pdfText: async () => { throw new Error("read again"); } })).changed, false, "a quarter on file isn't read again");

  // the charts: December 2026's three ratings and September's two rankings
  const dec = npStore.waves.find((w) => w.date === "2026-12-10"), SHEET = { state: "State", gender: "Sex", age: "Age" };
  const chart = (title, words, sheets) => `window.infographicData = ${JSON.stringify({ title, e: [{ text: words }, { chartData: { sheetnames: Object.keys(sheets), data: Object.values(sheets) } }] })};`;
  const embeds = Object.fromEntries(Object.entries(dec.leaders).map(([id, l]) => [id, chart("Newspoll Quarterly", l.question, Object.fromEntries(Object.entries(SHEET).map(([dim, name]) => { const gs = Object.keys(l.dims[dim]);
    return [name, [["", "All", ...gs], ...[["Satisfied", "sat"], ["Dissatisfied", "dis"], ["Uncommitted", "unc"]].map(([label, k]) => [label, l.total[k], ...gs.map((g) => l.dims[dim][g][k])])]]; })))]));
  const capture = json(".build/newspoll-quarterly-src/ranked-2026-09-18.json");
  for (const slot of ["ranked1st", "twoPmp"]) embeds[slot] = chart(capture[slot].title, capture[slot].question, Object.fromEntries(Object.entries(capture[slot].sheets).map(([name, { cols, ...people }]) => [name, [["", ...cols], ...Object.entries(people).map(([n, v]) => [n, ...v])]])));
  const quarterDec = polls.polls.find((p) => p.pollster === "Newspoll (pooled)" && p.date === dec.date);
  fs.writeFileSync(pollsPath, JSON.stringify({ polls: [{ ...quarterDec, date: next(dec.date), dateStart: next(quarterDec.dateStart) }], approval: polls.approval.filter((r) => r.firm === "Newspoll" && r.date <= dec.date && r.date >= quarterDec.dateStart).map((r) => ({ ...r, date: next(r.date) })) }));
  put({ [next(dec.date)]: { article: "a", embeds: Object.keys(embeds) } });
  const fromCharts = { ...ctx, fetchText: async (url) => embeds[/infogram\.com\/([^?]+)/.exec(url)[1]] };
  assert.deepEqual((await npq.run(fromCharts)).problems, []);
  const read2 = JSON.parse(fs.readFileSync(outPath, "utf8")).waves[0].leaders;
  for (const id of Object.keys(dec.leaders)) for (const dim of ["gender", "age", "state"]) assert.deepEqual(read2[id].dims[dim], dec.leaders[id].dims[dim], `Newspoll ${id} by ${dim} from a chart`);
  const ranked = JSON.parse(fs.readFileSync(path.join(srcDir, `ranked-${next(dec.date)}.json`), "utf8"));
  assert.deepEqual([ranked.ranked1st.sheets, ranked.twoPmp.sheets], [capture.ranked1st.sheets, capture.twoPmp.sheets], "and the ranked choice of prime minister");

  // a chart that has rolled on to another quarter, and a quarter nobody could read
  put({ [next(dec.date)]: { article: "a", embeds: ["albanese"] } });
  const rolled = await npq.run({ ...fromCharts, fetchText: async () => embeds.albanese.replace(/"Satisfied",\d+/g, `"Satisfied",${dec.leaders.albanese.total.sat + 12}`).replace(/"Dissatisfied",\d+/g, `"Dissatisfied",${dec.leaders.albanese.total.dis - 12}`) });
  assert.equal(rolled.waves, 0); assert.match(rolled.problems[0], /on average in the quarter's own polls/);
  put({});
  const nothing = await npq.run(ctx);
  assert.equal(nothing.problems.length, 0); assert.match(nothing.waiting[0], /leader ratings by group are not/);
}
console.log("6. Newspoll's quarterly: OK");

/* ---- 7. the stores: a poll taken out comes back the same; one on file changes nothing; one bad house stops alone ---- */
{
  const now = await buildStore({ previous: ratings });
  assert.deepEqual([now.added, now.problems, now.unknown], [[], [], []]);
  assert.equal(JSON.stringify(now.store), JSON.stringify(ratings), "nothing new, nothing changed");
  const last = Object.fromEntries(["Resolve", "DemosAU", "Freshwater Strategy", "RedBridge/Accent"].map((h) => [h, ratings.waves.filter((w) => w.house === h).at(-1)]));
  const without = { ...ratings, waves: ratings.waves.filter((w) => !Object.values(last).includes(w)) };
  const back = await buildStore({ previous: without });
  assert.equal(JSON.stringify(back.store), JSON.stringify(ratings), "each house's newest poll comes back as it was");
  assert.equal(back.added.length, Object.values(last).flatMap((w) => w.leaders).length);
  const bad = await buildStore({ previous: without, houses: { ...HOUSES, DemosAU: () => { throw new Error("format changed"); } } });
  assert.deepEqual(bad.problems, ["DemosAU: format changed"]);
  assert.ok(!bad.store.waves.includes(last.DemosAU) && bad.store.waves.filter((w) => w.house === "DemosAU").length === without.waves.filter((w) => w.house === "DemosAU").length, "the house that failed keeps what it had");
  assert.ok(bad.store.waves.some((w) => w.house === "Resolve" && w.date === last.Resolve.date), "and the others still take theirs");

  const newest = preferred.houses.filter((h) => h.lastDate >= "2026-01-01").flatMap((h) => preferred.waves.filter((w) => w.house === h.house && w.date === h.lastDate));
  const pm = await questions.buildPreferred({ previous: { waves: preferred.waves.filter((w) => !newest.includes(w)) } });
  assert.deepEqual([pm.problems, pm.added.length], [[], newest.length]);
  assert.deepEqual(pm.store.waves, preferred.waves, "preferred prime minister too");
}
{
  const one = { house: "DemosAU", date: "2026-10-26", sample: 1500, leader: { leader: "albanese", total: { pos: 27, n: 1500 }, dims: { gender: { male: { pos: 26 } } } } }, opts = { id: "x", house: "DemosAU" };
  const thinner = structuredClone(one); delete thinner.leader.total.n; delete thinner.leader.dims.gender;
  assert.deepEqual(settle(one, { ...thinner, sample: 1501 }, opts), { ...one, sample: 1501 }, "DemosAU's page tells less later: what was read is kept, and the sample follows the site");
  assert.throws(() => settle(one, { ...thinner, house: "Resolve" }, { id: "x", house: "Resolve" }), /has changed/, "no other house may");
  const moved = structuredClone(one); moved.leader.dims.gender.male.pos = 25;
  assert.throws(() => settle(one, moved, opts), /has changed/, "a figure never moves by itself");
  assert.throws(() => settle(one, null, { id: "x", house: "Resolve" }), /has gone/);
  const fuller = structuredClone(one); fuller.leader.dims.age = { a18: { pos: 30 } };
  assert.equal(settle(one, fuller, opts), fuller, "a group printed later joins");
  assert.ok(within({ a: 1 }, { a: 1, b: 2 }) && !within({ a: 1, b: 2 }, { a: 1 }));
  const twice = await mergeHouses({ houses: { A: () => [{ house: "A", v: 1 }, { house: "A", v: 1 }] }, idOf: (r) => r.house, houseOf: (r) => r.house });
  assert.match(twice.problems[0], /twice/);
}
console.log("7. the stores: OK");

/* ---- 8. the alarm ----------------------------------------------------------- */
{
  const now = Date.parse("2027-01-31"), all = { polls, ratingWaves: ratings.waves, preferredWaves: preferred.waves, now };
  assert.deepEqual(overdue({ ...all, now: Date.parse("2026-12-28") }), [], "every poll this term has its tables, or is listed as printing none");
  for (const firm of Object.keys(EVERY_POLL)) {
    const newest = ratings.waves.filter((w) => w.house === EVERY_POLL[firm].house && w.leaders.some((l) => Object.keys(l.dims).length)).at(-1);
    const late = overdue({ ...all, ratingWaves: ratings.waves.filter((w) => w !== newest) });
    assert.ok(late.some((x) => x.startsWith(`${firm} `) && x.includes("leader ratings")), `${firm}: a missing wave is noticed (${late})`);
  }
  assert.deepEqual(overdue({ ...all, polls: { approval: [{ firm: "Resolve", date: "2027-01-25" }], ppm: [] } }), [], "not in its first days");
  assert.ok([...NONE_PRINTED].every((k) => { const [kind, firm, date] = k.split("|"); return (kind === "ratings" ? polls.approval : polls.ppm).some((r) => r.firm === firm && r.date === date); }), "the list names polls that exist");
  const jobs = { freshwater: async () => { throw new Error("offline"); }, newspollQuarterly: async () => ({ changed: false, added: [], problems: [], waiting: ["a quarter waits"] }), ratings: async () => { throw new Error("broken"); }, questions: async () => ({ changed: true, added: ["q"], problems: ["X: bad"], unknown: ["someone"], waiting: [] }) };
  const r = await update({ jobs, now: Date.parse("2026-12-28") });
  assert.deepEqual([r.changed, r.added, r.problems, r.unknown, r.reminders, r.stale], [true, ["q"], ["leader ratings: broken", "X: bad"], ["someone"], ["a quarter waits"], []]);
  assert.match(r.warnings[0], /offline/);
}
console.log("8. the alarm: OK");
