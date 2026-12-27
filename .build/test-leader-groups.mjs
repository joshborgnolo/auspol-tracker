/* test-leader-groups.mjs: the leaders' net ratings by group of voters, this term and last, and preferred prime minister by group
   (newtracker/leader-groups.mjs, data-step/leader-groups.mjs).
   The gap model on made-up polls with known answers; the stores' groups read onto the site's common ones; and the written file:
   which groups it offers and why, each line as all voters' plus the group's gap, the ranks, and the page's menu and words.
   Run: node .build/test-leader-groups.mjs */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { GRID, LAST_LEADERS, MAX_HALF, MAX_HALF_PPM, MAX_SPLIT, SETS, apart, cell, coverage, fit, gaps, groupsOf, ppmReadings, readings, seriesOf, twoWay } from "./newtracker/leader-groups.mjs";
import { DEMO_SHARE } from "./newtracker/demo-groups.mjs";
import { leaderGroupHead, ppmGroupHead } from "./dawn/copy.mjs";

const ROOT = path.resolve(import.meta.dirname, ".."), read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} v ${b}`);
const DAY = (iso) => Math.floor(Date.parse(iso + "T00:00:00Z") / 864e5);
const one = (th) => ({ rows: [{ th, w: 1 }], best: th });

/* ---- the model ---- */
{
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, z = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  const wave = (house, day, m, lean, c = 1, sd = 0.03) => ({ house, day, y: c * (m + lean) + sd * z(), v: sd * sd, c });
  const th = { w: 0.0005, s: 0.03, tau: 0 };
  const lean = { A: 0.02, B: -0.02, C: 0.01, D: -0.01 };
  const rs = []; for (let d = 0; d < 400; d += 20) for (const h of "ABCD") rs.push(wave(h, d, 0.15, lean[h], h === "D" ? 0.6 : 1));
  const [q] = gaps(rs, one(th), [400]);
  near(q.m, 0.15, 0.02, "four pollsters' average gap is found, one of them on a shrunken scale");
  const [solo] = gaps(rs.filter((r) => r.house === "A"), one(th), [400]);
  assert.ok(solo.sd > 0.029 && solo.sd > 1.6 * q.sd, "one pollster alone carries the spread between houses in its margin, however many polls it has");
  const back = gaps(rs, one(th), [-200, 0, 200, 600]);
  assert.ok(back[0].sd > back[1].sd && back[3].sd > back[2].sd, "the margin widens before the first poll and after the last");
  assert.equal(back[0].dsd, 0, "no change from a day to itself"); assert.ok(back[3].dsd > 0 && back[3].dsd < back[3].sd + back[0].sd, "the change's margin");
  const S = new Map([["x", rs]]), F = fit(S, { w: [0.0005, 0.01], s: [0.005, 0.03], tau: [0] });
  assert.deepEqual(F.best, th, "the settings that made the polls are the ones found");
  near(F.rows.reduce((a, r) => a + r.w, 0), 1, 1e-9, "the grid's weights");
  assert.ok(apart([...rs.filter((r) => r.house === "A"), ...Array.from({ length: 6 }, (_, i) => wave("E", i * 60, 0.45, 0))], 0.03).z > 4, "a pollster far from the rest is seen");
}

/* ---- the stores' groups onto the common ones ---- */
{
  const g = groupsOf({ location: { inner: { net: 5 }, outer: { net: -5 }, regional: { net: -20 } }, tenure: { own: { net: 1 }, rent: { net: 2 } } });
  assert.deepEqual(Object.keys(g.location), ["Inner metro", "Outer metro"], "DemosAU's regional is provincial and rural together, so it joins neither");
  assert.equal(g.housing["Own outright"].net, 1);
  const rb = groupsOf({ Education: { "Less than year 12": { net: -10 }, "Year 12 or equivalent": { net: 10 }, "University degree": { net: 3 } } });
  near(rb.education["Year 12 or less"].net, 2.2, 1e-9, "RedBridge's two school rows are one group, at their sizes");
}
const ratings = read("data/leader-rating-subgroups.json"), newspoll = read("data/newspoll-quarterly-leadership.json"), ageDist = read("data/age-dist.json");
const rows = readings({ ratings, newspoll, from: "2025-05-03", ageDist });
{
  const w = newspoll.waves.find((x) => x.date === "2026-12-10"), h = w.leaders.hanson, r = rows.find((x) => x.house === "Newspoll" && x.date === w.date && x.leader === "hanson" && x.group === "University");
  near(100 * r.y, h.dims.education.University.sat - h.dims.education.University.dis - (h.total.sat - h.total.dis), 1e-9, "a reading is the group's net less all voters' in the same poll");
  const ages = rows.filter((x) => x.house === "Newspoll" && x.date === w.date && x.leader === "hanson" && x.set === "age").map((x) => x.group);
  assert.deepEqual([...ages].sort(), ["18–34", "35–54", "55+"], "Newspoll's four age bands are read at the common three");
  assert.ok(!rows.some((x) => x.date < "2025-05-03"), "this term only");
  const cut = readings({ ratings, newspoll, from: "2025-05-03", ageDist, tenure: { taylor: [DAY("2026-02-13"), Infinity] } }).find((x) => x.house === "Newspoll" && x.date === "2026-03-26" && x.leader === "taylor");
  assert.ok(cut.day > DAY("2026-02-13"), "a quarter that a leader joined part-way stands at the middle of their part of it");
}

/* ---- the file the page reads ---- */
const A = ".build/newtracker/assets/", L = read(A + "dawn-leaders.json"), F = read(A + "dawn-leader-groups.json"), S = seriesOf(rows);
assert.equal(F.asOf, L.asOf, "written with the page's own figures");
const LAST = L.weeks.length - 1, ROLES = ["pm", "opp", "han"], KEY = { Albanese: "albanese", Ley: "ley", Taylor: "taylor", Hanson: "hanson" };
assert.ok(F.groups.length >= 8, "a menu worth opening: " + F.groups.length);
assert.equal(new Set(F.groups.map((g) => g.group)).size, F.groups.length, "each group once");
const inOffice = L.series.filter((s) => !s.to);
for (const g of F.groups) {
  assert.ok(SETS.find((s) => s.id === g.set).groups.includes(g.group), g.group + " is one of the site's groups");
  for (const s of inOffice) {
    const x = g.series.find((q) => q.id === s.id), at = g.group + ", " + s.person;
    assert.ok(x && x.i0 + x.v.length - 1 === LAST, at + ": a line to today");
    const rs = S.get(KEY[s.person] + "|" + g.set + "|" + g.group);
    assert.ok(new Set(rs.map((r) => r.house)).size >= 2, at + ": two pollsters at least");
    assert.ok((x.gap.hi - x.gap.lo) / 2 <= MAX_HALF + 0.1, at + ": within " + MAX_HALF + " points either way");
    near(x.v.at(-1) - s.v.at(-1), x.gap.v, 0.11, at + ": the line stands at all voters' plus the gap");
    /* the average of the last polls says the same thing roughly: nothing is upside down */
    const late = rs.slice(-6), avg = 100 * late.reduce((a, r) => a + r.y, 0) / late.length;
    near(x.gap.v, avg, 9, at + ": near its own last polls");
  }
  for (const x of g.series) {
    const s = L.series.find((q) => q.id === x.id), at = g.group + ", " + x.person;
    assert.ok(s && x.i0 >= s.i0 && x.lo.length === x.v.length && x.hi.length === x.v.length, at + ": weeks inside the leader's own");
    x.v.forEach((v, j) => assert.ok(x.lo[j] < v && v < x.hi[j] && x.hi[j] - x.lo[j] >= s.hi[x.i0 + j - s.i0] - s.lo[x.i0 + j - s.i0] - 0.02, at + ": never surer than all voters', week " + j));
  }
  g.rank.forEach((rk, i) => ROLES.forEach((role, o) => assert.equal(!!rk[o], g.series.some((x) => x.role === role && i >= x.i0 && i < x.i0 + x.v.length), g.group + ": a rank for whoever has a figure, week " + i)));
  const order = ROLES.map((role, o) => ({ r: Math.abs(g.rank[LAST][o]), v: g.series.find((x) => x.role === role && !x.to).v.at(-1) })).sort((a, b) => b.v - a.v);
  assert.ok(order.every((q, k) => !k || q.r >= order[k - 1].r), g.group + ": ranked by the figures");
  assert.ok(g.polls.length && g.polls.every((p) => g.series[p.s] && p.m >= L.election.date && Number.isFinite(p.net)), g.group + ": its polls are this term's");
}
/* a set that takes in everyone has to come back to everyone: its gaps, at the groups' sizes, sum to about nothing */
for (const set of ["age", "gender", "education", "housing"]) {
  const mine = F.groups.filter((g) => g.set === set), whole = SETS.find((s) => s.id === set).groups;
  if (mine.length !== whole.length) continue;
  for (const s of inOffice) near(mine.reduce((a, g) => a + DEMO_SHARE[g.group] * g.series.find((x) => x.id === s.id).gap.v, 0), 0, 3, set + ", " + s.person + ": the groups average out to all voters");
}
/* and the ones left out are left out for a reason that still holds (near enough: the pollsters' scales are left out here) */
{
  const settings = fit(new Map([...S].map(([k, rs]) => [k, rs.map((r) => ({ ...r, c: 1 }))]))), today = DAY(L.asOf), shown = new Set(F.groups.map((g) => g.group));
  for (const set of SETS) for (const group of set.groups) if (!shown.has(group)) {
    const why = set.groups.flatMap((g) => inOffice.map((s) => coverage((S.get(KEY[s.person] + "|" + set.id + "|" + g) || []).map((r) => ({ ...r, c: 1 })), settings, today)).filter((c) => !c.ok || c.half > 0.85 * MAX_HALF || c.apart.z > 0.85 * MAX_SPLIT));
    assert.ok(why.length, group + " could be shown");
  }
  assert.ok(!settings.edges.length, "the settings sit inside the grid " + JSON.stringify(GRID));
}

/* ---- the term before: the groups that two pollsters asked then, month by month ---- */
const lastRows = readings({ ratings, from: "2022-05-21", to: "2025-05-02", leaders: LAST_LEADERS, ageDist }), Z = seriesOf(lastRows), before = F.groups.filter((g) => g.last);
{
  assert.ok(!before.length || before.every((g) => ["age", "gender", "state"].includes(g.set)), "ages, men and women, and states");
  assert.ok(before.length >= 6, "last term's groups: " + before.map((g) => g.group).join(", "));
  const E = (iso) => { const y = +iso.slice(0, 4); return y + (DAY(iso) - DAY(y + "-01-01")) / (DAY(y + 1 + "-01-01") - DAY(y + "-01-01")); }, end = E(L.election.date), gapOf = {};
  for (const g of before) {
    assert.deepEqual(g.last.history.map((h) => h.person), ["Albanese", "Dutton"], g.group + ": the prime minister and the opposition leader of the term");
    near(g.last.firstX, E("2022-05-21"), 0.001, g.group + ": the term's first day");
    for (const h of g.last.history) {
      const all = L.history.find((x) => x.id === h.id), at = g.group + ", " + h.person, rs = Z.get(h.person.toLowerCase() + "|" + g.set + "|" + g.group);
      assert.ok(h.m.length > 25 && h.m.every(([x]) => x >= g.last.firstX && x < end), at + ": the term's months");
      const gap = h.m.map(([x, v, ci]) => { const m = all.m.find((q) => q[0] === x); assert.ok(m && ci >= m[2], at + ": on all voters' own months, and never surer"); return v - m[1]; });
      const own = 100 * rs.reduce((t, r) => t + r.y, 0) / rs.length, mean = gap.reduce((t, v) => t + v, 0) / gap.length;
      near(mean, own, 2.5, at + ": the gap is the one its polls print");
      gapOf[g.group + h.person] = mean;
    }
    assert.ok(new Set(g.last.past.map((r) => r[1].split(" ")[0])).size >= 2 && g.last.past.every((r) => r[0] > "2022-05-21" && r[0] < L.election.date && Number.isFinite(r[3])), g.group + ": two pollsters' dots, in the term");
    assert.ok(g.last.past.every((r) => ["Albanese", "Dutton"].includes(L.people[r[2]].person)), g.group + ": each dot has its leader");
  }
  for (const set of ["age", "gender"]) for (const who of ["Albanese", "Dutton"]) { const mine = before.filter((g) => g.set === set); if (mine.length === SETS.find((q) => q.id === set).groups.length) near(mine.reduce((t, g) => t + DEMO_SHARE[g.group] * gapOf[g.group + who], 0), 0, 2, set + ", " + who + ": last term's groups average out to all voters"); }
  /* Resolve's months say where Newspoll's quarters fall, inside the margins the page draws */
  const plain = (rs) => rs.map((r) => ({ ...r, c: 1 })), settings = fit(new Map([...S].map(([k, rs]) => [k, plain(rs)])));
  let n = 0, inside = 0, miss = 0, none = 0;
  for (const rs of Z.values()) {
    const rest = plain(rs.filter((r) => r.house !== "Newspoll")), held = rs.filter((r) => r.house === "Newspoll"); if (!rest.length || !held.length) continue;
    gaps(rest, settings, held.map((r) => r.day)).forEach((q, i) => { const d = held[i].y - q.m; n++; miss += Math.abs(d); none += Math.abs(held[i].y); inside += Math.abs(d) <= 1.96 * Math.sqrt(q.sd ** 2 + held[i].v + settings.best.s ** 2); });
  }
  assert.ok(n >= 60 && inside / n >= 0.9 && miss < 0.75 * none, `Newspoll left out: ${n} readings, ${Math.round(100 * inside / n)}% inside, missed by ${(100 * miss / n).toFixed(1)} against ${(100 * none / n).toFixed(1)}`);
}

/* ---- preferred prime minister ---- */
const ppm = read("data/preferred-pm-subgroups.json"), withPpm = F.groups.filter((g) => g.ppm);
{
  const Q = (measure, ...names) => ({ measure, options: names.map((leader) => ({ leader })) });
  assert.equal(twoWay(Q("preferred-pm", "albanese", "taylor")), "taylor", "a choice of two");
  assert.equal(twoWay(Q("preferred-pm", "albanese", "taylor", "hanson")), null, "a choice of three is another question");
  assert.equal(twoWay(Q("ranked-first-pm", "albanese", "taylor", "hanson")), null, "and so is the first of a ranking");
  assert.equal(twoWay(Q("better-pm", "albanese", "dutton")), null, "a leader of another term");
  const c = cell({ a: 30, b: 45 }); near(c.R, 40, 1e-9, "a share of those who chose one of the two"); near(c.net, -20, 1e-9, "the lead among them"); near(c.of, 0.75, 1e-9, "and how many they were");
  assert.deepEqual(Object.keys(groupsOf({ age: { "18–34": { a: 1, b: 1 }, "35–54": { a: 1, b: 1 }, "55+": { a: 1, b: 1 } }, edu: { School: { a: 1, b: 1 } }, tenure: { "Paying a mortgage": { a: 1, b: 1 } } })), ["age", "education", "housing"], "DemosAU's own labels are known");
  assert.equal(Object.keys(groupsOf({ age: { "18–34": { a: 1, b: 1 }, "35–54": { a: 1, b: 1 }, "55+": { a: 1, b: 1 } } }).age).length, 3, "its dashed ages too");
}
const pmRows = ppmReadings({ ppm, from: L.election.date, ageDist, tenure: { ley: [DAY("2025-05-13"), DAY("2026-02-12")], taylor: [DAY("2026-02-13"), Infinity] } }), T = seriesOf(pmRows.map((r) => ({ ...r, c: 1 })));
{
  const PM = L.ppm, today = DAY(L.asOf), settings = fit(T), running = PM.series.filter((p) => !p.to), keyOf = (p) => p.opp.toLowerCase();
  assert.ok(!settings.edges.length, "the settings sit inside the grid");
  assert.ok(withPpm.length >= 5, "groups with preferred PM: " + withPpm.map((g) => g.group).join(", "));
  for (const g of withPpm) {
    assert.ok(running.every((p) => g.ppm.series.some((x) => x.opp === p.opp && x.contest === p.contest)), g.group + ": every pairing still running");
    g.ppm.series.forEach((x, s) => {
      const all = PM.series.find((p) => p.opp === x.opp && p.contest === x.contest), at = g.group + " v " + x.opp, rs = T.get(keyOf(x) + "|" + g.set + "|" + g.group);
      assert.equal(x.i0 + x.v.length, all.i0 + all.v.length, at + ": runs to the pairing's last week");
      assert.ok(new Set(rs.map((r) => r.house)).size >= 2, at + ": two pollsters");
      const dots = g.ppm.polls.filter((p) => p.s === s); assert.equal(dots.length, rs.length, at + ": a dot for each poll that asked");
      dots.forEach((p) => { if (p.a != null) near(p.v, (100 * p.a) / (p.a + p.b), 0.051, at + ", " + p.h + ": the share is the printed pair's"); });
      const gap = x.v.map((v, j) => v - all.v[x.i0 - all.i0 + j]), mean = gap.reduce((t, v) => t + v, 0) / gap.length, own = 50 * rs.reduce((t, r) => t + r.y, 0) / rs.length;
      near(mean, own, 2, at + ": all voters' line plus the gap its polls print");
      x.v.forEach((v, j) => { const k = x.i0 - all.i0 + j; assert.ok(v > 0 && v < 100 && x.hi[j] - x.lo[j] >= all.hi[k] - all.lo[k] - 0.02, at + ": never surer than all voters'"); });
    });
  }
  /* a group's two halves, or its parts, average to all voters */
  for (const id of ["gender", "age"]) for (const p of running) { const mine = withPpm.filter((g) => g.set === id); if (mine.length !== SETS.find((q) => q.id === id).groups.length) continue;
    near(mine.reduce((t, g) => t + DEMO_SHARE[g.group] * g.ppm.series.find((x) => x.opp === p.opp).v.at(-1), 0), p.v.at(-1), 1.5, id + " v " + p.opp + ": the parts make the whole"); }
  /* a group the ratings offer and this doesn't has a reason, and the seven Josh asked for (28 Dec 2026) are named if one goes */
  for (const g of F.groups) if (!g.ppm) {
    const why = running.map((p) => coverage(T.get(keyOf(p) + "|" + g.set + "|" + g.group), settings, today, MAX_HALF_PPM)).filter((c) => !c.ok || c.half > 0.85 * MAX_HALF_PPM);
    assert.ok(why.length, g.group + " could have preferred PM too");
    if (["18–34", "35–54", "55+", "Men", "Women", "Year 12 or less", "TAFE or trade"].includes(g.group)) console.warn(`  ${g.group} is off the preferred PM menu, though Josh asked for it: ${why.map((c) => c.why || "margin " + c.half.toFixed(1)).join(", ")}`);
  }
  let n = 0, inside = 0, miss = 0, none = 0;
  for (const rs of T.values()) for (const h of new Set(rs.map((r) => r.house))) {
    const rest = rs.filter((r) => r.house !== h), held = rs.filter((r) => r.house === h); if (!rest.length) continue;
    gaps(rest, settings, held.map((r) => r.day)).forEach((q, i) => { const d = held[i].y - q.m; n++; miss += Math.abs(d); none += Math.abs(held[i].y); inside += Math.abs(d) <= 1.96 * Math.sqrt(q.sd ** 2 + held[i].v + settings.best.s ** 2); });
  }
  assert.ok(n >= 150 && inside / n >= 0.88 && miss < 0.8 * none, `a pollster left out: ${n} readings, ${Math.round(100 * inside / n)}% inside, missed by ${(50 * miss / n).toFixed(1)} against ${(50 * none / n).toFixed(1)}`);
}

/* ---- the page ---- */
const html = fs.readFileSync(path.join(ROOT, "leadership-ratings", "index.html"), "utf8"), side = html.match(/href="\/(leadgroups\.[0-9a-f]{8}\.json)" data-groups/);
assert.ok(side, "the page names the groups' file");
const P = read(side[1]), D = JSON.parse(html.match(/<script id="dawn-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
assert.deepEqual(D.groupMenu.flatMap((t) => t.groups).sort(), F.groups.map((g) => g.group).sort(), "the menu offers the file's groups");
P.groups.forEach((g, i) => { assert.deepEqual(g.series, F.groups[i].series, g.group + ": the figures as written"); assert.match(g.dek, /, among .+, since [A-Z][a-z]+ \d{4}$/); assert.ok(g.head.length <= 80, g.head); });
assert.deepEqual(D.ppmMenu.flatMap((t) => t.groups).sort(), withPpm.map((g) => g.group).sort(), "preferred PM's menu offers the groups that have it");
P.groups.forEach((g, i) => { if (!g.ppm) return; assert.deepEqual(g.ppm.series, F.groups[i].ppm.series, g.group + ": the shares as written"); assert.match(g.ppm.dek, /, of those who chose one of the two, since [A-Z][a-z]+ \d{4}$/); assert.ok(g.ppm.head.length <= 84, g.ppm.head); });
const pair = (opp, lo, hi, to) => ({ contest: opp === "Hanson" ? "alb-han" : "pm-opp", pm: "Albanese", opp, lo: [lo], hi: [hi], ...(to ? { to } : {}) });
const pmSay = (...series) => ppmGroupHead({ series }, "over-55s");
assert.equal(pmSay(pair("Ley", 40, 45, "2026-02-13"), pair("Taylor", 37, 46), pair("Hanson", 44, 53)), "Taylor leads Albanese among over-55s; Albanese and Hanson are level", "only a band clear of 50 is a lead, and only today's pairings count");
assert.equal(pmSay(pair("Taylor", 57, 66), pair("Hanson", 59, 69)), "Albanese leads both Taylor and Hanson among over-55s");
assert.equal(pmSay(pair("Taylor", 47, 56), pair("Hanson", 48, 59)), "Albanese is level with both Taylor and Hanson among over-55s");
assert.equal(pmSay(pair("Taylor", 37, 46), pair("Hanson", 40, 49)), "Both Taylor and Hanson lead Albanese among over-55s");
const say = (vs) => leaderGroupHead({ series: vs.map(([person, v, lo, hi, to]) => ({ person, gap: { v, lo, hi }, ...(to ? { to } : {}) })) }, "over-55s");
assert.equal(say([["Albanese", -14.1, -18, -10], ["Hanson", 7, 2, 12], ["Ley", -30, -35, -25, "2026-02-13"]]), "Over-55s rate Albanese 14.1 points lower than all voters do", "the biggest clear gap, of a leader in office");
assert.equal(say([["Albanese", 3, -1, 7]]), "Over-55s rate the leaders much as all voters do", "no gap outside its margin, no claim");
console.log(`PASS: leader groups – ${F.groups.length} groups shown, ${rows.length} readings in ${S.size} gaps; last term, ${before.length} groups from ${lastRows.length} readings; preferred PM, ${withPpm.length} groups from ${pmRows.length}`);
