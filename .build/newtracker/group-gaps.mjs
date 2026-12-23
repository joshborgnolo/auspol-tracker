/* group-gaps.mjs – the 95% margin on the gap between two groups of one set
   (women and men, Queensland and Victoria), party by party, for the
   demographics charts (gen-data §7gm; dawn-group-gaps.json).

   A group's own interval can't give it. Two groups' figures share the
   national line, whose uncertainty cancels in their gap; and they are parts
   of the same samples, so when a poll finds one group high it tends to find
   the rest low, which widens the gap. So both groups are drawn together:
     · on the same national draws;
     · with their gaps from the nation correlated as two parts of one sample
       are. For groups holding shares a and b of the sample, each measured
       against the whole, that is −√(ab / ((1−a)(1−b))): −1 for two groups
       that make up the whole (men and women), near 0 for two small ones.
   The model fits each group separately, so this correlation is laid on its
   answers here, not learnt by it. Fitting the gap of each pair directly
   (23 Dec 2026, all 42 pairs) gave the same gaps, and margins of about this
   size: wider for the smallest states and Gen Z, narrower for most others.
   Only groups of one set are paired: two groups from different sets can hold
   the same voter, and nothing here says how many do. */
import { cholIn, makeRng } from "./primary-model.mjs";
import { ND, nestShares } from "./group-span.mjs";

export const partCorr = (a, b) => -Math.min(1, Math.sqrt((a * b) / ((1 - a) * (1 - b))));

const quant = (s, p) => { const i = (s.length - 1) * p, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };

/* A, B: the two groups' gaps on one day, fitSpan's mixtures over the same kept
   settings ([{ w, m, C }…], w summing to 1); nat: the nation's draws that day,
   on the nested coordinates; rho: partCorr of the groups' shares.
   Returns half the width of each party's 95% interval, in points, in
   nestShares' order (Labor, Coalition, Greens, One Nation, others). */
export function gapMargins(A, B, nat, rho, { seed, n = 6000 }) {
  if (A.length !== B.length || Math.abs(A.reduce((t, c) => t + c.w, 0) - 1) > 1e-6) throw new Error("gapMargins: the two groups' settings don't match");
  const rng = makeRng(seed), own = Math.sqrt(Math.max(0, 1 - rho * rho)), cols = Array.from({ length: ND + 1 }, () => new Float64Array(n));
  const chol = (c) => { const L = new Float64Array(ND * ND); cholIn(Float64Array.from(c.C), ND, L); return L; };
  const za = new Float64Array(ND), zb = new Float64Array(ND), ga = new Float64Array(ND), gb = new Float64Array(ND);
  let i = 0;
  A.forEach((a, k) => {
    const b = B[k], La = chol(a), Lb = chol(b), upTo = k === A.length - 1 ? n : Math.min(n, i + Math.round(a.w * n));
    for (; i < upTo; i++) {
      const base = nat[(i * 7919) % nat.length];      // each setting's draws spread over the nation's
      for (let r = 0; r < ND; r++) { za[r] = rng.normal(); zb[r] = rho * za[r] + own * rng.normal(); }
      for (let r = 0; r < ND; r++) {
        let x = base[r] + a.m[r], y = base[r] + b.m[r];
        for (let t = 0; t <= r; t++) { x += La[r * ND + t] * za[t]; y += Lb[r * ND + t] * zb[t]; }
        ga[r] = x; gb[r] = y;
      }
      const p = nestShares(ga, 4), q = nestShares(gb, 4);
      for (let c = 0; c <= ND; c++) cols[c][i] = 100 * (p[c] - q[c]);
    }
  });
  return cols.map((c) => { c.sort(); return (quant(c, 0.975) - quant(c, 0.025)) / 2; });
}
