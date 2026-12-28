/* direction-groups.mjs: National direction by group of voters, this term, on the model. */
import fs from "node:fs";
import path from "node:path";
import { D, ROOT, JUR, ELECTION, LATEST_ISO } from "./polls.mjs";
import { DIR_DAY, DIRM } from "./direction.mjs";
import { makeRng, mean, quant } from "../newtracker/direction-model.mjs";
import { SCALES, SETS, coverage, fitAll, fitsOf, pollsOf, readings, strangeVotes } from "../newtracker/direction-groups.mjs";
import { gaps } from "../newtracker/leader-groups.mjs";

/* ---- 5m'. right direction, wrong track and unsure among one group of voters -------
   (user ask 2026-12-28: "what about subpopulation option for national direction in mood".)

   Each poll that prints this question by group says how far the group sits from all voters in that poll.
   newtracker/direction-groups.mjs makes one estimate of that from every pollster's, on the ratio of right to wrong and on
   the unsure share, and a group's three shares are all voters' (direction.mjs's model) with the two added: so a group's
   lines move with every poll of the question, not only with the ones that print groups. .build/docs/direction-groups.md
   says which pollster prints what, and how a new poll gets in.

   Checked 28 Dec 2026, 217 readings since the election and 40 of voters by party. Offered: men and women (Essential,
   Freshwater, Roy Morgan, RedBridge/Accent) and the three ages (Essential, Freshwater), each known to within 1.9 to 3 points
   of all voters' share; and Labor's, the Coalition's and One Nation's voters (RedBridge/Accent, Freshwater, Roy Morgan), within
   2 to 4.3, asked for the same day ("publish and add parties"). The Greens' voters stood at 5, so they wait for more polls. With one pollster left out at a time the others missed its groups by 0.084 on the balance, about 1.7 points of
   either share (0.194 with no gap at all), and 99% of 138 fell inside the 95% margin. Not offered, for want of a second
   pollster: states (Freshwater), and education, place, housing, language and generation (RedBridge/Accent). SEC Newgate's
   figures by state are how people see their own state's direction, not the country's, and are never read here. */
const store = (f) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", f + "-direction-groups.json"), "utf8")); } catch { return null; } };
/* a line opens at the election when a group was first asked within this many days of it */
const BACK = 28;

export const DIRECTION_GROUPS = JUR || !DIRM ? null : (() => {
  const polls = pollsOf({ essential: store("essential"), roymorgan: store("roymorgan"), redbridge: store("redbridge"), freshwater: store("freshwater") });
  const firsts = new Map(D.polls.map((p) => [p.pollster + "|" + p.date, p]));
  const read = readings({ polls, read: DIRM.readings.filter((r) => r.src === "live"), from: ELECTION.date, primary: (house, date) => firsts.get(house + "|" + date) }), fits = fitAll(read), rows = read.filter((r) => r.balance), t1 = DIR_DAY(LATEST_ISO);
  for (const [who, f] of [["group", fits], ["party", fits.vote]]) for (const s of SCALES) if (f?.[s].settings.edges.length) console.warn(`direction by ${who}, ${s}: settings on a grid edge –`, f[s].settings.edges.join(", "));
  for (const p of polls) if (strangeVotes(p.vote).length) console.warn(`direction by party, ${p.house} ${p.date}: left out ${strangeVotes(p.vote).join(", ")}`);
  const all = { R: DIRM.directionNow.right, W: DIRM.directionNow.wrong, U: DIRM.directionNow.unsure };
  const groups = SETS.flatMap((set) => set.groups.map((group) => { const key = set.id + "|" + group, cover = coverage(fits, key, t1, all); return { set: set.id, group, key, cover, ok: cover.ok, rows: rows.filter((r) => r.set === set.id && r.group === group) }; }));
  /* a question pollsters can't agree on one side of sorts people differently, so its other side goes with it */
  for (const set of SETS) { const mine = groups.filter((g) => g.set === set.id); if (mine.some((g) => g.cover.why === "pollsters disagree")) for (const g of mine) g.ok = false; }
  console.log(`direction by group: ${rows.length} readings, settings ${SCALES.map((s) => s + " " + JSON.stringify(fits[s].settings.best)).join(", ")}${fits.vote ? ", parties " + SCALES.map((s) => s + " " + JSON.stringify(fits.vote[s].settings.best)).join(", ") : ""}; shown ${groups.filter((g) => g.ok).map((g) => `${g.group} ±${g.cover.half.toFixed(1)}`).join(", ")}; not ${groups.filter((g) => !g.ok).map((g) => `${g.group} (${g.cover.why || "with the other side"})`).join(", ")}`);
  return { groups, fits };
})();

/* the groups' weekly lines. weeks: day numbers; shares(day): all voters' draws of R, W, U; wk: the page's own right and
   wrong lines, which the groups' stand on. Each group's gaps are drawn once a draw, a week's in step with the first
   week's, so the change since then has its own margin */
export function directionGroupLines(weeks, shares, wk, { r1, r2 }) {
  const { groups, fits } = DIRECTION_GROUPS, L = weeks.length - 1, N = weeks.map((d) => shares(d));
  const base = N.map(({ R, W, U }) => ({ b: R.map((r, i) => Math.log(r / W[i])), u: U.map((x) => Math.log(x / (100 - x))), R: mean(R), W: mean(W) }));
  return groups.filter((g) => g.ok).map((g, at) => {
    const first = g.rows[0].day, from = weeks[0] >= first - BACK ? 0 : weeks.findIndex((d) => d >= first), i0 = from < 0 ? L : from, idx = weeks.slice(i0);
    const n = N[0].R.length, rng = makeRng(20261228 + at), z = SCALES.map(() => Float64Array.from({ length: n }, () => rng.normal()));
    const own = fitsOf(fits, g.key), G = SCALES.map((s) => gaps(own[s].series.get(g.key), own[s].settings, idx));
    const draw = (q, k, j) => { const a = q[0], b = q[j]; if (!j) return z[k].map((x) => a.m + a.sd * x);
      const rho = a.sd && b.sd ? Math.max(-1, Math.min(1, (a.sd ** 2 + b.sd ** 2 - b.dsd ** 2) / (2 * a.sd * b.sd))) : 0, rest = Math.sqrt(1 - rho * rho);
      return z[k].map((x) => b.m + b.sd * (rho * x + rest * rng.normal())); };
    const out = { right: { v: [], lo: [], hi: [] }, wrong: { v: [], lo: [], hi: [] }, unsure: [] }; let opening = null, today = null;
    idx.forEach((_, j) => {
      const all = base[i0 + j], db = draw(G[0], 0, j), du = draw(G[1], 1, j), R = new Float64Array(n), W = new Float64Array(n);
      for (let i = 0; i < n; i++) { const b = 1 / (1 + Math.exp(-all.b[i] - db[i])), d = 100 / (1 + Math.exp(all.u[i] + du[i])); R[i] = d * b; W[i] = d * (1 - b); }
      for (const [k, a, m] of [["right", R, all.R], ["wrong", W, all.W]]) {
        const own = mean(a), v = wk[k].v[i0 + j] + own - m;
        out[k].v.push(r2(v)); out[k].lo.push(r2(v + quant(a, 0.025) - own)); out[k].hi.push(r2(v + quant(a, 0.975) - own));
      }
      out.unsure.push(r2(Math.max(0, 100 - out.right.v[j] - out.wrong.v[j])));
      if (!j) opening = { right: R, wrong: W };
      today = { right: R, wrong: W };
    });
    const band = (v, a) => { const own = mean(a); return { v, lo: r1(v + quant(a, 0.025) - own), hi: r1(v + quant(a, 0.975) - own) }; };
    const since = {}, gap = {}, last = idx.length - 1;
    for (const [k, K] of [["right", "R"], ["wrong", "W"]]) {
      since[k] = band(r1(r1(out[k].v[last]) - r1(out[k].v[0])), today[k].map((x, i) => x - opening[k][i]));
      gap[k] = band(r1(r1(out[k].v[last]) - r1(wk[k].v[L])), today[k].map((x, i) => x - N[L][K][i]));
    }
    return { set: g.set, group: g.group, i0, ...out, since, gap, rows: g.rows };
  });
}
