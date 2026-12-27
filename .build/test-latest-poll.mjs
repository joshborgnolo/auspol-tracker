/* The primaries page's "Latest poll is …" and the name Newspoll's tables by group go by (owner's calls, 28 Dec 2026).
     - all voters: the last release out among the polls the model reads. For a group: the last out among the releases whose
       table for that group the group model reads, Newspoll's quarterly tables included. Each worked out here again from
       data/polls.json and data/demographics.json;
     - a release that counts in neither, like DemosAU's MRP, is never named;
     - "Newspoll (pooled)" is shown as Newspoll (quarterly), but for a release that covers no quarter, on every page and in
       the feed; the stored name, a poll's address and the feed's ids stay as they are.
   The line following the menu in a browser is test-dawn-hero-replay-browser.mjs's. Run after a build. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { harmonize, INCOME_POOL_BASES, INCOME_GRIDS } from "./newtracker/demo-groups.mjs";
import { HOUSE_RENAMES } from "./newtracker/house-renames.mjs";
import { pollsterLabel } from "./dawn/poll-heading.mjs";
import { lastOut } from "./data-step/polls.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8"), json = (f) => JSON.parse(read(f));
const D = json(".build/newtracker/assets/dawn-data.json"), G = json(".build/newtracker/assets/dawn-groups.json");
const current = (h) => HOUSE_RENAMES[h] || h;
const POLLS = json("data/polls.json").polls.filter((p) => !p.isElection).map((p) => ({ ...p, pollster: current(p.pollster) }));
const WAVES = json("data/demographics.json").waves.map((w) => ({ ...w, pollster: current(w.pollster) }));
const day = (s) => Date.parse(s) / 86400000;
const slug = (p) => p.pollster.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + p.date;
/* the last out, and of two out together the one whose fieldwork ended later */
const newest = (rows) => rows.slice().sort((a, b) => (b.published || b.date).localeCompare(a.published || a.date) || b.date.localeCompare(a.date))[0];
const named = (p) => ({ h: pollsterLabel(p.pollster, p.date, p.dateStart), ...(p.published ? { pub: p.published } : {}) });

/* ---- all voters: D.polls carries primaries (p) only where the model reads them */
const read1 = new Set(D.polls.filter((q) => q.p).map((q) => q.k)), counting = POLLS.filter((p) => read1.has(slug(p)));
assert.equal(counting.length, read1.size, "every poll the model reads is in polls.json");
assert.deepEqual(D.latestPoll, named(newest(counting)), "all voters: the last out of the polls the model reads");

/* ---- each group */
const AGE = json("data/age-dist.json"), menu = D.groupMenu.flatMap((t) => t.groups), INCOME = G.tabs.find((t) => t.id === "income")?.sets[0].groups.map((g) => g.label) || [];
const pollOf = (w) => POLLS.filter((p) => p.pollster === w.pollster && Math.abs(day(p.date) - day(w.date)) <= 4).sort((a, b) => Math.abs(day(a.date) - day(w.date)) - Math.abs(day(b.date) - day(w.date)))[0];
/* a release that repeats a pollster's own respondents sits out; a pooled one counts as the polls it pooled, so needs them */
const own = (p, house) => POLLS.filter((q) => q.pollster === house && (q.dateStart || q.date) >= p.dateStart && q.date <= p.date);
const counts = (p) => {
  const [, house, kind] = /^(.*?)(?: \((MRP|pooled)\))?$/.exec(p.pollster);
  if (kind === "MRP") return house !== "DemosAU" && !own(p, house).length;
  if (kind === "pooled" && p.ind == null && p.oth == null) return false;
  return kind !== "pooled" || Math.abs(own(p, house).reduce((n, q) => n + (q.sample || 0), 0) - p.sample) <= 0.01 * p.sample;
};
const tables = WAVES.map((w) => ({ w, p: pollOf(w) })).filter(({ p }) => p && counts(p)).map(({ w, p }) => {
  const h = harmonize(w, { ageDist: AGE }), groups = new Set(Object.values(h).flatMap((set) => Object.keys(set)));
  const grid = INCOME_GRIDS[w.pollster];
  if (w.dims?.income && grid && INCOME_POOL_BASES.includes(grid.basis)) INCOME.forEach((g) => groups.add(g));
  return { p, groups };
});
const listed = D.latestByGroup.flatMap((q) => q.groups);
assert.deepEqual([...listed].sort(), [...menu].sort(), "every group on the menu has its latest poll, once");
for (const q of D.latestByGroup) for (const g of q.groups) {
  const { groups, ...said } = q, want = newest(tables.filter((t) => t.groups.has(g)).map((t) => t.p));
  assert.deepEqual(said, named(want), `${g}: the last out of the releases whose table for it counts`);
}
const never = POLLS.filter((p) => /\((MRP|pooled|SMS|Tas)\)$/.test(p.pollster) && !read1.has(slug(p)) && !tables.some((t) => t.p === p)).map((p) => JSON.stringify(named(p)));
assert.ok(never.some((s) => s.includes("DemosAU (MRP)")), "DemosAU's MRPs count in neither");
for (const q of [D.latestPoll, ...D.latestByGroup.map(({ groups, ...q }) => q)]) assert.ok(!never.includes(JSON.stringify(q)), `${q.h} counts in the figures it is named for`);
/* two out at the same minute, as YouGov's and RedBridge/Accent's were on 16 December 2026 */
const [yg, rb] = [{ pollster: "YouGov", date: "2026-12-15", published: "2026-12-16T05:00" }, { pollster: "RedBridge/Accent (MRP)", date: "2026-12-03", published: "2026-12-16T05:00" }];
for (const rows of [[yg, rb], [rb, yg]]) assert.equal(lastOut(rows), yg, "of two out together, the one whose fieldwork ended later");
assert.equal(lastOut([{ ...yg, published: undefined }, rb]), rb, "a release with no clock time goes by its fieldwork's end");
assert.equal(lastOut([]), null);

/* ---- the name */
const NOT_A_QUARTER = ["2007-03-30 2007-07-22", "2010-07-23 2010-08-01", "2010-08-01 2010-08-08", "2013-06-28 2013-07-07", "2022-07-27 2022-12-03", "2025-03-27 2025-04-17"];
const past = json("data/group-history-waves.json").waves.filter((w) => w.pollster === "Newspoll (pooled)");
assert.deepEqual(past.filter((w) => pollsterLabel(w.pollster, w.date, w.dateStart) === "Newspoll (pooled)").map((w) => `${w.dateStart} ${w.date}`).sort(), NOT_A_QUARTER, "six past releases cover no quarter");
assert.ok(past.every((w) => /^Newspoll \((quarterly|pooled)\)$/.test(pollsterLabel(w.pollster, w.date, w.dateStart))));
for (const p of POLLS.filter((p) => p.pollster === "Newspoll (pooled)")) assert.equal(pollsterLabel(p.pollster, p.date, p.dateStart), "Newspoll (quarterly)", `this term's, to ${p.date}`);
assert.equal(pollsterLabel("Newspoll (pooled)"), "Newspoll (quarterly)", "the series, with no date, goes by its usual name");
for (const h of ["Roy Morgan (pooled)", "DemosAU (MRP)", "Newspoll"]) assert.equal(pollsterLabel(h, "2026-07-31", "2026-01-01"), h);

/* the past terms' group charts: a poll that is one part of a release takes the release's name, not one from its own few days */
const ghist = json(read("index.html").match(/ghist\.[0-9a-f]{8}\.json/)[0]), seen = new Map();
for (const t of ghist.terms) for (const set of Object.values(t.sets)) for (const s of Object.values(set)) for (const dot of s.dots || []) if (/^Newspoll \(/.test(dot[2])) {
  const [start, end] = dot[15]?.release || [dot[1], dot[0]]; seen.set(`${start} ${end}`, dot[2]);
}
assert.ok(seen.size > 45, `${seen.size} past releases on the charts`);
for (const [dates, name] of seen) assert.equal(name, NOT_A_QUARTER.includes(dates) ? "Newspoll (pooled)" : "Newspoll (quarterly)", dates);
assert.equal(seen.get("2025-01-20 2025-03-07"), "Newspoll (quarterly)", "the first quarter of 2025, whose three polls are drawn apart");

/* and so on the polls page, whose rows are read out of each term's file */
const lastTerm = json(JSON.parse(read("polls/index.html").match(/"cycleSources":(\{[^}]*\})/)[1])["2022"].slice(1));
const parts = Object.values(lastTerm).flatMap((t) => Object.values(t.demographics.sets).flatMap((set) => Object.values(set).flatMap((s) => s.dots || []))).filter((dot) => /^Newspoll \(/.test(dot[2]) && dot[4]);
assert.ok(parts.length && parts.every((dot) => dot[15]?.release), "each part of a split release carries the release's dates");

/* what readers read, and what stays */
const text = (f) => read(f).replace(/<script[\s\S]*?<\/script>/g, "");
for (const f of ["index.html", "demographics/index.html", "changelog/index.html", "polls/index.html", "next/index.html", "leadership-ratings/index.html", "mood/index.html", "vote-switching/index.html", "decidedness/index.html"])
  assert.ok(!text(f).includes("Newspoll (pooled)") && !/id="now-latest">[^<]*\(/.test(text(f)), `${f}: the stored name isn't printed, and the sentence has no brackets`);
assert.ok(text("demographics/index.html").includes("Newspoll (quarterly)"));
const feed = read("feed.xml");
assert.ok(!/<title>Newspoll \(pooled\)/.test(feed), "the feed's titles take the name");
assert.ok(!/<guid[^>]*>[^<]*\(quarterly\)/.test(feed), "and its ids don't, or readers' apps would show an old poll as new");
assert.ok(!/\(pooled\)/.test(JSON.parse(read("assets/auspol-now.json")).latest.fact.replace("Roy Morgan", "")), "nor does the outlying pages' header print it");
console.log(`PASS: the latest poll that counts (${D.latestPoll.h} for all voters; ${D.latestByGroup.map((q) => `${q.h} for ${q.groups.length} groups`).join(", ")}), and Newspoll (quarterly) in ${seen.size} past releases`);
