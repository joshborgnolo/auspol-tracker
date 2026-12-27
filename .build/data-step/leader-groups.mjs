/* leader-groups.mjs: Leader ratings and preferred prime minister by group on the model. */
import fs from "node:fs";
import path from "node:path";
import { ROOT, ELECTION } from "./polls.mjs";
import { POLL_BY_KEY } from "./averages.mjs";
import { LDM } from "./leader-model.mjs";
import { LAST_LEADERS, LEADERS, MAX_HALF, MAX_HALF_PPM, RIVALS, SETS, readings, ppmReadings, seriesOf, fit, gaps, coverage } from "../newtracker/leader-groups.mjs";

/* ---- 4m''. the leaders' net ratings by group of voters, this term -------
   (user ask 2026-12-27: "consider whether there's enough data to implement any subpopulations view in leadership like there
   is in votes, then … if so, implement that view option".)

   Each poll that prints its leader ratings by group gives, for each group, how far it sits from all voters in that poll;
   newtracker/leader-groups.mjs makes one estimate of that gap from every pollster's. A group's rating is the leadership
   model's line for all voters (leader-model.mjs) plus the group's gap, the two margins combined, so the groups' lines
   move with every poll and not only with the ones that print groups. Read from data/leader-rating-subgroups.json and
   data/newspoll-quarterly-leadership.json.

   Checked 27 Dec 2026: with one pollster left out at a time, the others' estimate of its groups missed by 5.0 net points
   (8.5 with no gap at all), and 95% of 184 fell inside the 95% margin. Best for Hanson (2.8 against 11.5), good for
   Albanese (5.4 against 9.8), least useful for Taylor (5.5 against 6.4), whose ratings differ little by group.

   The term before (2022 to 2025) is on the ratings chart for the eight groups that both Resolve (monthly) and Newspoll
   (five quarters) asked of both leaders: men and women, the three age groups, NSW, Victoria and Queensland. It is read with
   this term's settings, since two pollsters say too little about how far pollsters differ. Checked 27 Dec 2026: Resolve alone
   missed Newspoll's 80 readings by 2.3 net points (4.4 with no gap at all), 97.5% of them inside the 95% margin. Terms
   before that have one pollster at a time for most groups (Nielsen, Essential, Newspoll, Resolve), and none is shown. */
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, "data", f), "utf8"));
/* a line opens when a group was first asked within this many days of its first point */
const BACK = 28;
const DAY = (iso) => Math.floor(Date.parse(iso.slice(0, 10) + "T00:00:00Z") / 864e5);
/* the people asked about a leader: the poll's own sample where the store of groups has none (Resolve's), and for a quarter
   that a change of leader falls in (Newspoll's of January to March 2026), the polls of it that each was asked in */
const sizeOf = (house, w, [t0, t1]) => {
  const whole = !w.dateStart || (DAY(w.dateStart) >= t0 && DAY(w.date) <= t1);
  if (w.sample) return whole ? null : [...POLL_BY_KEY.values()].filter((p) => p.pollster === house && p.sample && p.date >= w.dateStart && p.date <= w.date && DAY(p.date) >= t0 && DAY(p.date) <= t1).reduce((a, p) => a + p.sample, 0) || null;
  return POLL_BY_KEY.get(w.date + "|" + house)?.sample ?? null;
};

export const LEADER_GROUPS = !LDM ? null : (() => {
  const office = {};
  for (const [key, { role, person }] of Object.entries(LEADERS)) {
    const X = LDM.rSeries.find(({ S }) => S.role === role && S.person === person && S.to > ELECTION.date);
    if (X) office[key] = X.S;
  }
  const tenure = Object.fromEntries(Object.entries(office).map(([k, S]) => [k, [DAY(S.from), S.to < "2099" ? DAY(S.to) - 1 : Infinity]]));
  const rows = readings({ ratings: read("leader-rating-subgroups.json"), newspoll: read("newspoll-quarterly-leadership.json"), from: ELECTION.date, ageDist: read("age-dist.json"), tenure, sizeOf })
    .filter((r) => office[r.leader]);
  /* a house's scale on this leader, from the shares it leaves undecided; one the national model hasn't met keeps its own */
  for (const r of rows) { const S = office[r.leader]; r.c = S.houses.includes(r.house) ? S.cOf(r.house) : 1; }
  const series = seriesOf(rows), settings = fit(series), now = Object.keys(office).filter((k) => office[k].outDays.includes(LDM.t1));
  if (settings.edges.length) console.warn("leader groups: settings on a grid edge –", settings.edges.join(", "));
  const groups = SETS.flatMap((set) => set.groups.map((group) => {
    const of = (k) => series.get(k + "|" + set.id + "|" + group), cover = Object.fromEntries(now.map((k) => [k, coverage(of(k), settings, LDM.t1)]));
    return { set: set.id, group, ok: now.every((k) => cover[k].ok), cover, of: Object.fromEntries(Object.keys(office).filter((k) => of(k)).map((k) => [k, of(k)])) };
  }));
  /* pollsters who can't agree on one side of a question sort people differently, so its other side goes with it */
  for (const set of SETS) { const mine = groups.filter((g) => g.set === set.id); if (mine.some((g) => now.some((k) => g.cover[k].why === "pollsters disagree"))) for (const g of mine) g.ok = false; }
  console.log(`leader groups: ${rows.length} readings, ${series.size} gaps, settings ${JSON.stringify(settings.best)}; shown ${groups.filter((g) => g.ok).map((g) => g.group).join(", ")}; not ${groups.filter((g) => !g.ok).map((g) => g.group + " (" + ((Object.values(g.cover).find((c) => !c.ok) || {}).why || "with the other side") + ")").join(", ")}`);
  return { office, settings, groups, tenure };
})();

/* ---- 4m''b. preferred prime minister by group, this term -------
   (user ask 2026-12-28: "Build the seven groups", of 18–34, 35–54, 55+, men, women, Year 12 or less, and TAFE or trade.)

   The same method on the question's own terms: a group's share for Albanese, of those who chose him or the other leader, is
   all voters' share (leader-model.mjs) plus the group's gap from all voters in the same polls. Only questions of two count,
   as on the national line. A group is offered when it is offered for the ratings and two pollsters have asked it of every
   pairing still running, within MAX_HALF_PPM. That is the seven, and university: with Resolve's own samples in place of a
   guess it comes inside the ratings view's limit as well. The states and housing wait for a second pollster (Newspoll alone
   has asked the states about Hanson, DemosAU alone housing about Taylor).

   Checked 28 Dec 2026: with one pollster left out at a time, the others' estimate of its groups missed by 2.9 points of share
   (4.4 with no gap at all), and 95% of 240 fell inside the 95% margin. Best against Hanson (1.9 against 4.7), then Taylor
   (3.1 against 5.0); least useful against Ley (3.1 against 3.7), who differed little by group. */
export const LEADER_PPM = !LEADER_GROUPS ? null : (() => {
  const { office, tenure } = LEADER_GROUPS, keyOf = (S) => Object.keys(RIVALS).find((k) => RIVALS[k].person === S.opp && (S.contest === "alb-han") === (k === "hanson"));
  const rows = ppmReadings({ ppm: read("preferred-pm-subgroups.json"), from: ELECTION.date, ageDist: read("age-dist.json"), tenure, sizeOf }).filter((r) => office[r.leader]);
  for (const r of rows) r.c = 1;
  const series = seriesOf(rows), settings = fit(series), now = LDM.pSeries.filter(({ S }) => S.outDays.includes(LDM.t1)).map(({ S }) => keyOf(S)).filter(Boolean);
  if (settings.edges.length) console.warn("preferred PM by group: settings on a grid edge –", settings.edges.join(", "));
  const groups = LEADER_GROUPS.groups.filter((g) => g.ok).map(({ set, group }) => {
    const of = (k) => series.get(k + "|" + set + "|" + group), cover = Object.fromEntries(now.map((k) => [k, coverage(of(k), settings, LDM.t1, MAX_HALF_PPM)]));
    return { set, group, ok: now.length > 0 && now.every((k) => cover[k].ok), cover, of: Object.fromEntries(Object.keys(RIVALS).filter((k) => of(k)).map((k) => [k, of(k)])) };
  });
  console.log(`preferred PM by group: ${rows.length} readings, ${series.size} gaps, settings ${JSON.stringify(settings.best)}; shown ${groups.filter((g) => g.ok).map((g) => g.group).join(", ")}; not ${groups.filter((g) => !g.ok).map((g) => g.group + " (" + Object.entries(g.cover).filter(([, c]) => !c.ok).map(([k, c]) => k + ": " + c.why).join(", ") + ")").join(", ")}`);
  return { settings, groups, keyOf };
})();
/* the groups' weekly lines, one a pairing: pairs are the page's own (contest, opp, i0, v, lo, hi: Albanese's share of those who
   chose one of the two). A line opens as a rating's does */
export function ppmGroupLines(weeks, pairs, { r2 }) {
  const { settings, groups, keyOf } = LEADER_PPM;
  return new Map(groups.filter((g) => g.ok).map((g) => [g.group, pairs.flatMap((p, at) => {
    const rs = g.of[keyOf(p)];
    if (!rs || new Set(rs.map((r) => r.house)).size < 2) return [];
    const idx = p.v.map((_, j) => p.i0 + j).filter((i) => weeks[i] >= rs[0].day - (weeks[p.i0] >= rs[0].day - BACK ? BACK : 0));
    if (idx.length < 2) return [];
    const out = { s: at, i0: idx[0], v: [], lo: [], hi: [], rs };
    gaps(rs, settings, idx.map((i) => weeks[i])).forEach((q, j) => {
      const k = idx[j] - p.i0, v = p.v[k] + 50 * q.m, half = 1.96 * Math.hypot(50 * q.sd, (p.hi[k] - p.lo[k]) / 3.92);
      out.v.push(r2(v)); out.lo.push(r2(v - half)); out.hi.push(r2(v + half));
    });
    return [out];
  })]));
}

/* last term's monthly lines, group by group: { "18–34": [{ S, months: [{ d, v, ci }], rs }, …] }, v and ci (the 95% half-width)
   in points. The months are the model's own for all voters, from the month the group was first asked in. */
export const LEADER_GROUPS_LAST = !LEADER_GROUPS ? {} : (() => {
  const held = Object.entries(LAST_LEADERS).map(([key, { role, person }]) => [key, LDM.rSeries.find(({ S }) => S.role === role && S.person === person && S.from < ELECTION.date && S.to >= ELECTION.date)]);
  if (held.some(([, X]) => !X)) return {};
  const from = held.map(([, X]) => X.S.from).sort()[0], eve = DAY(ELECTION.date) - 1;
  const rows = readings({ ratings: read("leader-rating-subgroups.json"), from, to: new Date(eve * 864e5).toISOString().slice(0, 10), leaders: LAST_LEADERS, ageDist: read("age-dist.json") });
  for (const r of rows) { const { S } = held.find(([k]) => k === r.leader)[1]; r.c = S.houses.includes(r.house) ? S.cOf(r.house) : 1; }
  const series = seriesOf(rows), out = {};
  for (const { set, group, ok } of LEADER_GROUPS.groups) {
    const each = held.map(([key, X]) => ({ X, rs: series.get(key + "|" + set + "|" + group) }));
    if (!ok || each.some(({ rs }) => !rs)) continue;
    const lines = each.map(({ X, rs }) => {
      const months = X.months.filter((m) => m.d <= eve && m.d >= rs[0].day - BACK), G = gaps(rs, LEADER_GROUPS.settings, months.map((m) => m.d));
      return { S: X.S, rs, months: months.map((m, i) => ({ d: m.d, v: m.v + 100 * G[i].m, ci: Math.hypot(m.ci, 196 * G[i].sd) })), ok: coverage(rs, LEADER_GROUPS.settings, eve).ok && Math.max(...G.map((g) => 196 * g.sd)) <= MAX_HALF };
    });
    if (lines.every((l) => l.ok && l.months.length > 1)) out[group] = lines;
  }
  console.log(`leader groups, last term: ${rows.length} readings; shown ${Object.keys(out).join(", ")}`);
  return out;
})();

/* the groups' weekly lines. series: the page's leaders this term, each { out: { id, i0, v, lo, hi, since }, dsd } on the
   0–100 scale, with dsd the sd of the change since its first week; a week is its day in weeks. A line opens at the leader's
   first week when the group was first asked within BACK days of it, otherwise at the first poll that asked. */
export function leaderGroupLines(weeks, series, { r1, r2, tie = 1.96 }) {
  const { office, settings, groups } = LEADER_GROUPS, ROLES = ["pm", "opp", "han"];
  return groups.filter((g) => g.ok).map((g) => {
    const lines = [];
    series.forEach(({ out, dsd }, at) => {
      const key = Object.keys(office).find((k) => office[k].id === out.id), rs = key && g.of[key];
      if (!rs || new Set(rs.map((r) => r.house)).size < 2) return;
      const idx = out.v.map((_, j) => out.i0 + j).filter((i) => weeks[i] >= rs[0].day - (weeks[out.i0] >= rs[0].day - BACK ? BACK : 0));
      if (idx.length < 2) return;
      const G = gaps(rs, settings, idx.map((i) => weeks[i])), all = idx.map((i) => { const j = i - out.i0; return { v: out.v[j], sd: (out.hi[j] - out.lo[j]) / 3.92 }; });
      const sd = G.map((q, j) => Math.hypot(100 * q.sd, all[j].sd)), v = G.map((q, j) => all[j].v + 100 * q.m), last = v.length - 1;
      const half = 1.96 * Math.hypot(100 * G[last].dsd, dsd), chg = r1(r1(v[last]) - r1(v[0])), gap = r1(r1(v[last]) - r1(all[last].v)), gh = 196 * G[last].sd;
      lines.push({ s: at, i0: idx[0], v: v.map(r2), lo: v.map((x, j) => r2(x - 1.96 * sd[j])), hi: v.map((x, j) => r2(x + 1.96 * sd[j])),
        since: { chg, lo: r1(chg - half), hi: r1(chg + half) }, gap: { v: gap, lo: r1(gap - gh), hi: r1(gap + gh) }, sd, rs });
    });
    /* each week's ranking, as for all voters: a leader joins the group above while its first isn't clearly ahead of them */
    const rank = weeks.map((_, i) => {
      const have = ROLES.map((role, o) => ({ o, l: lines.find((l) => series[l.s].out.role === role && i >= l.i0 && i < l.i0 + l.v.length) })).filter((h) => h.l)
        .map((h) => ({ o: h.o, m: h.l.v[i - h.l.i0], sd: h.l.sd[i - h.l.i0] })).sort((a, b) => b.m - a.m);
      const runs = [];
      for (const h of have) { const run = runs[runs.length - 1]; if (run && run[0].m - h.m < tie * Math.hypot(run[0].sd, h.sd)) run.push(h); else runs.push([h]); }
      const out = [0, 0, 0]; let pos = 1;
      for (const run of runs) { for (const h of run) out[h.o] = run.length > 1 ? -pos : pos; pos += run.length; }
      return out;
    });
    return { set: g.set, group: g.group, rank, lines };
  });
}
