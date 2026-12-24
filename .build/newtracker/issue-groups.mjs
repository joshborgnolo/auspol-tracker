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

/* Holm's step-down over one family, in place: t.p → t.padj */
function holm(family) {
  let run = 0;
  [...family].sort((a, b) => a.p - b.p).forEach((t, k) => { run = Math.max(run, Math.min(1, (family.length - k) * t.p)); t.padj = run; });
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
    holm(family);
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

/* Who each group trusts, against how it votes. The two questions differ in how
   many name no party (about three in ten on trust, one in ten on the vote), so
   both are read as shares of those naming one of the four parties. Each is
   built as above: the group's average gap from all voters over the same polls,
   on the log-odds scale, set on today's estimate (the issues model's shares for
   trust, the primary votes for the vote), then the four taken to 100.
   Trust against vote is tested on the two figures as shown, one test a group,
   party and issue, Holm-adjusted over the set. The same people answered both,
   which makes the true margin narrower than the independent one used.

   waves: [{ date, n, all: { vote: { party: % }, trust: { issue: { party: % } } },
             sets: { set: { group: { share, vote, trust: { issue } } } } }], raw shares
   base:  { vote: { party: { v, lo, hi } }, trust: { issue: { party: … } } }, shares of the four
   → [{ id, groups, phi, tested, rows: [{ id, waves, from, groups: [{ party: { v, lo, hi, vote, gap, padj, sig } }] }] }] */
export const TRUST_PARTIES = ["alp", "lnp", "onp", "grn"];
export function fitIssueTrust({ waves, base, sets, minWaves = 4 }) {
  const Q = TRUST_PARTIES;
  const four = (o) => (o && Q.every((q) => o[q] != null) ? { of: Q.reduce((a, q) => a + o[q], 0) / 100, p: Object.fromEntries(Q.map((q) => [q, o[q] / Q.reduce((a, r) => a + o[r], 0)])) } : null);
  const gapOf = (w, share, own, all) => {   // one poll's group against its own all voters, per party
    const g = four(own), a = four(all);
    if (!g || !a) return null;
    const n = w.n * share * g.of;
    return Object.fromEntries(Q.map((q) => {
      const p = Math.min(1 - 0.5 / n, Math.max(0.5 / n, g.p[q]));
      return [q, { y: logit(p) - logit(a.p[q]), v: (1 - share) / (n * p * (1 - p)) }];
    }));
  };
  const at = (b, g, phi) => {
    const seb = (logit(b.hi / 100) - logit(b.lo / 100)) / 3.92;
    return { y: logit(b.v / 100) + g.m, se: Math.sqrt(g.v * phi + seb * seb) };
  };
  return sets.map(({ id: set, groups }) => {
    const phiOf = (ps) => { const q = ps.reduce((a, p) => a + p.q, 0), df = ps.reduce((a, p) => a + p.df, 0); return df ? Math.max(1, q / df) : 1; };
    const poolAll = (reads) => groups.map((g) => Object.fromEntries(Q.map((q) => [q, pool(reads.map((r) => r[g][q]))])));
    const readAll = (own, all) => waves.flatMap((w) => {
      const r = Object.fromEntries(groups.map((g) => { const c = w.sets[set]?.[g]; return [g, c ? gapOf(w, c.share, own(c), all(w)) : null]; }));
      return groups.every((g) => r[g]) ? [{ date: w.date, ...r }] : [];
    });
    const voteReads = readAll((c) => c.vote, (w) => w.all.vote);
    const raw = voteReads.length < minWaves ? [] : Object.keys(base.trust).flatMap((issue) => {
      const reads = readAll((c) => c.trust[issue], (w) => w.all.trust[issue]);
      return reads.length < minWaves ? [] : [{ issue, n: reads.length, from: reads.map((r) => r.date).sort()[0], gaps: poolAll(reads) }];
    });
    if (!raw.length) return { id: set, groups, phi: 1, tested: 0, rows: [] };
    const vote = poolAll(voteReads);
    const phiV = phiOf(vote.flatMap((g) => Object.values(g))), phiT = phiOf(raw.flatMap((r) => r.gaps.flatMap((g) => Object.values(g))));
    const to100 = (cells, f) => { const t = Q.reduce((a, q) => a + expit(cells[q][f].y), 0); return Object.fromEntries(Q.map((q) => [q, 100 * expit(cells[q][f].y) / t])); };
    const family = [];
    const rows = raw.map((r) => ({ id: r.issue, waves: r.n, from: r.from, groups: groups.map((_, i) => {
      const c = Object.fromEntries(Q.map((q) => [q, { t: at(base.trust[r.issue][q], r.gaps[i][q], phiT), v: at(base.vote[q], vote[i][q], phiV) }]));
      const T = to100(c, "t"), V = to100(c, "v");
      return Object.fromEntries(Q.map((q) => {
        const lt = logit(T[q] / 100), lv = logit(V[q] / 100), { t, v } = c[q];
        const out = { v: T[q], lo: 100 * expit(lt - 1.96 * t.se), hi: 100 * expit(lt + 1.96 * t.se), vote: V[q], gap: T[q] - V[q],
                      p: twoSided((lt - lv) / Math.sqrt(t.se ** 2 + v.se ** 2)) };
        family.push(out);
        return [q, out];
      }));
    }) }));
    holm(family);
    for (const t of family) t.sig = t.padj < 0.05;
    return { id: set, groups, phi: Math.max(phiT, phiV), tested: family.length, rows };
  });
}
