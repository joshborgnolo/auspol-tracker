/* issue-groups.mjs: what matters to whom. How far each group of voters sits
   from all voters on each issue, and which gaps between groups are real.
   Pure: ../data-step/issues-model.mjs hands it RedBridge's tables by group,
   ../test-issue-groups.mjs pins it.

   One poll's group is some 150 to 400 people, too few to read alone. Over the
   ten polls to November 2026 the groups' gaps scattered about as sampling
   alone would make them (φ below, 1.0 to 1.3 by set), and the plain average of
   every earlier poll predicted the next one as well as any recency weighting
   (squared error 1.31 times the sampling variance, 1.30 at the best half-life,
   2.08 for the last poll alone). So every poll since the election counts,
   weighted by its precision.

   - Scale: log-odds, so a gap means the same at 5% as at 75%.
   - A group's figure is all voters' estimate today (the page's own, from the
     issues model) moved by the group's average gap from all voters in the same
     polls. RedBridge's own level (nine points above Ipsos's on cost of living,
     thirteen on health) so drops out, and the groups sit about the figure the
     page already gives. The 95% interval carries both the gap's doubt and the
     estimate's.
   - φ: a set's scatter about its averages over what sampling expects, at least
     1. It widens every margin in the set.
   - A gap between two groups is tested on the average of their own difference
     poll by poll (all voters cancel). The family is every pair on every issue
     in the set, Holm-adjusted, so naming any false gap in a view has under a
     1-in-20 chance. */

const logit = (p) => Math.log(p / (1 - p));
const expit = (x) => 1 / (1 + Math.exp(-x));
/* two-sided normal p (Numerical Recipes erfcc, relative error under 1.2e-7) */
export function twoSided(z) {
  const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.5 * x);
  return t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806
    + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
}
/* precision-weighted mean of [{ y, v }]: the mean, its variance and its scatter */
function pool(rows) {
  const w = rows.reduce((a, r) => a + 1 / r.v, 0), m = rows.reduce((a, r) => a + r.y / r.v, 0) / w;
  return { m, v: 1 / w, q: rows.reduce((a, r) => a + (r.y - m) ** 2 / r.v, 0), df: rows.length - 1 };
}

/* waves: [{ date, n, all: { issue: % }, sets: { set: { group: { share, issues: { issue: % } } } } }],
     n the poll's effective sample, share the group's part of it
   base:  { issue: { v, lo, hi } }, today's all-voters estimate in %
   sets:  [{ id, groups: [group, …] }], in display order
   minWaves: fewer polls than this and an issue isn't shown
   → [{ id, groups, phi, tested, rows: [{ id, waves, all, cells: [{ v, lo, hi }], pairs: [{ hi, lo, gap, p, padj }] }] }]
     pairs: the gaps that pass, widest first; hi and lo index groups */
export function fitIssueGroups({ waves, base, sets, minWaves = 4 }) {
  return sets.map(({ id: set, groups }) => {
    const rows = [];
    let q = 0, df = 0;
    for (const issue of Object.keys(base)) {
      const seen = waves.filter((w) => w.all[issue] != null && groups.every((g) => w.sets[set]?.[g]?.issues[issue] != null));
      if (seen.length < minWaves) continue;
      const read = seen.map((w) => {
        const all = logit(w.all[issue] / 100);
        return groups.map((g) => {
          const { share, issues } = w.sets[set][g], n = w.n * share;
          // a printed 0 or 100 is held half a respondent inside
          const p = Math.min(1 - 0.5 / n, Math.max(0.5 / n, issues[issue] / 100));
          return { y: logit(p), v: 1 / (n * p * (1 - p)), gap: logit(p) - all, gv: (1 - share) / (n * p * (1 - p)) };
        });
      });
      const gaps = groups.map((_, i) => pool(read.map((r) => ({ y: r[i].gap, v: r[i].gv }))));
      for (const g of gaps) { q += g.q; df += g.df; }
      const pairs = [];
      for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++)
        pairs.push({ i, j, ...pool(read.map((r) => ({ y: r[i].y - r[j].y, v: r[i].v + r[j].v }))) });
      rows.push({ issue, n: seen.length, gaps, pairs });
    }
    const phi = df ? Math.max(1, q / df) : 1;
    const family = rows.flatMap((r) => r.pairs);
    for (const t of family) t.p = twoSided(t.m / Math.sqrt(t.v * phi));
    let run = 0;
    [...family].sort((a, b) => a.p - b.p).forEach((t, k) => { run = Math.max(run, Math.min(1, (family.length - k) * t.p)); t.padj = run; });
    return { id: set, groups, phi, tested: family.length, rows: rows.map((r) => {
      const b = base[r.issue], at = logit(b.v / 100), seb = (logit(b.hi / 100) - logit(b.lo / 100)) / 3.92;
      const cells = r.gaps.map((g) => {
        const y = at + g.m, se = Math.sqrt(g.v * phi + seb * seb);
        return { v: 100 * expit(y), lo: 100 * expit(y - 1.96 * se), hi: 100 * expit(y + 1.96 * se) };
      });
      const pairs = r.pairs.filter((t) => t.padj < 0.05).map((t) => {
        const [hi, lo] = t.m > 0 ? [t.i, t.j] : [t.j, t.i];
        return { hi, lo, gap: cells[hi].v - cells[lo].v, p: t.p, padj: t.padj };
      }).filter((t) => t.gap > 0).sort((x, y) => y.gap - x.gap);
      return { id: r.issue, waves: r.n, all: b.v, cells, pairs };
    }) };
  });
}
