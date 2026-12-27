/* leader-groups.mjs: Leader ratings by group on the model. */
import fs from "node:fs";
import path from "node:path";
import { ROOT, ELECTION } from "./polls.mjs";
import { LDM } from "./leader-model.mjs";
import { LEADERS, SETS, readings, seriesOf, fit, gaps, coverage } from "../newtracker/leader-groups.mjs";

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

   This term only: the earlier terms' groups come from one pollster at a time (Nielsen, Essential, Resolve). */
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, "data", f), "utf8"));
const DAY = (iso) => Math.floor(Date.parse(iso.slice(0, 10) + "T00:00:00Z") / 864e5);

export const LEADER_GROUPS = !LDM ? null : (() => {
  const office = {};
  for (const [key, { role, person }] of Object.entries(LEADERS)) {
    const X = LDM.rSeries.find(({ S }) => S.role === role && S.person === person && S.to > ELECTION.date);
    if (X) office[key] = X.S;
  }
  const tenure = Object.fromEntries(Object.entries(office).map(([k, S]) => [k, [DAY(S.from), S.to < "2099" ? DAY(S.to) - 1 : Infinity]]));
  const rows = readings({ ratings: read("leader-rating-subgroups.json"), newspoll: read("newspoll-quarterly-leadership.json"), from: ELECTION.date, ageDist: read("age-dist.json"), tenure })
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
  return { office, settings, groups };
})();

/* the groups' weekly lines. series: the page's leaders this term, each { out: { id, i0, v, lo, hi, since }, dsd } on the
   0–100 scale, with dsd the sd of the change since its first week; a week is its day in weeks. A line opens at the leader's
   first week when the group was first asked within BACK days of it, otherwise at the first poll that asked. */
const BACK = 28;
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
