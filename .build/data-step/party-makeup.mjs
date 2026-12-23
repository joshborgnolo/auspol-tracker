/* party-makeup.mjs: Who makes up each party's vote, and whether that is changing. */
import { ELECTION } from "./polls.mjs";
import { DEMO_AES, DEMO_RESOLVE_BETA, GROUPM, DEMO_ELECTION, DEMO_TEST_MONTHLY, demographics, demoIncome } from "./group-model.mjs";

/* ---- 7gb. the composition of each party's vote, moving or not --------------
   The Who-votes trend block's statistics. Per set x group x party combo, a
   two-stage test on the group's monthly line against the all-voters line:
   first a weighted least squares slope of the group's GAP from the average,
   then the same fit on ln(group/all) – a group merely keeping its share of
   a party that has grown everywhere holds a constant RATIO to the average,
   so an absolute-gap slope alone reads pace-keeping as divergence. Only
   combos significant on both, in the same direction, count as a
   proportionality break, and only they reach the renderer, which titles
   and deks the block from this list.
   Monthly rows carry no n – their last five members are each party's 95%
   margin, monthWithSe's sampling-floor-aware interval – so each month is
   weighted by the party margin's precision, 1/se². Adjacent pooled months
   share polls, so every t-stat is optimistic on its face; combos on seven
   or fewer monthly points are marked thin so the copy can hedge them. */
export const demoTrend = (() => {
  if (!demographics || !demographics.tabs) return null;
  const KEYS = demographics.order;
  const anchor = new Map(demographics.allMonthly.map((r) => [r[0], r]));
  const ymIdx = new Map(demographics.allMonthly.map((r, i) => [r[0], i]));
  const wls = (xs, ys, ws) => {
    const n = xs.length;
    const W = ws.reduce((a, b) => a + b, 0);
    let xm = 0, ym = 0;
    for (let i = 0; i < n; i++) { xm += ws[i] * xs[i]; ym += ws[i] * ys[i]; }
    xm /= W; ym /= W;
    let Sxx = 0, Sxy = 0;
    for (let i = 0; i < n; i++) { const dx = xs[i] - xm; Sxx += ws[i] * dx * dx; Sxy += ws[i] * dx * (ys[i] - ym); }
    const slope = Sxy / Sxx;
    let sse = 0;
    for (let i = 0; i < n; i++) { const d = ys[i] - (ym + slope * (xs[i] - xm)); sse += ws[i] * d * d; }
    if (n - 2 < 3) return null;
    const at = (x) => ym + slope * (x - xm);
    return { slope, t: slope / Math.sqrt((sse / (n - 2)) / Sxx), at };
  };
  const rr = (v) => Math.round(v * 100) / 100;
  /* Two-sided tail probabilities. zTail: P(|Z| > z), Abramowitz & Stegun
     7.1.26 (error under 1.5e-7). tTail: P(|T| > t) on df degrees of freedom,
     the regularised incomplete beta I_x(df/2, 1/2) at x = df/(df + t²) by its
     continued fraction (Numerical Recipes betacf). tQ: the two-sided 95%
     point of t, by bisection on tTail. */
  const zTail = (z) => {
    const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.3275911 * x);
    return t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
  };
  const lgam = (x) => {
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = x, tmp = x + 5.5, ser = 1.000000000190015;
    tmp -= (x + 0.5) * Math.log(tmp);
    for (const ci of c) ser += ci / ++y;
    return -tmp + Math.log(2.5066282746310005 * ser / x);
  };
  const betacf = (a, b, x) => {
    let c = 1, d = 1 - (a + b) * x / (a + 1);
    d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d);
    let h = d;
    for (let m = 1; m <= 200; m++) {
      const m2 = 2 * m;
      let aa = m * (b - m) * x / ((a + m2 - 1) * (a + m2));
      d = 1 + aa * d; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); c = 1 + aa / c; c = Math.abs(c) < 1e-30 ? 1e-30 : c; h *= d * c;
      aa = -(a + m) * (a + b + m) * x / ((a + m2) * (a + m2 + 1));
      d = 1 + aa * d; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); c = 1 + aa / c; c = Math.abs(c) < 1e-30 ? 1e-30 : c;
      const del = d * c; h *= del;
      if (Math.abs(del - 1) < 3e-12) break;
    }
    return h;
  };
  const ibeta = (a, b, x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(lgam(a + b) - lgam(a) - lgam(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
  };
  const tTail = (t, df) => ibeta(df / 2, 0.5, df / (df + t * t));
  const tQ = (df) => { let lo = 1.9, hi = 15; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (tTail(m, df) > 0.05) lo = m; else hi = m; } return (lo + hi) / 2; };
  /* Holm's step-down adjustment: each p times the number of tests not yet
     passed, held non-decreasing in rank. A family's claims at padj < 0.05
     carry under a 1-in-20 chance of naming ANY false move, whatever the
     dependence between the tests (states nest, age bands and generations
     overlap). */
  const holm = (items) => {
    const live = items.filter((r) => Number.isFinite(r.p)).sort((a, b) => a.p - b.p);
    let run = 0;
    live.forEach((r, k) => { run = Math.max(run, Math.min(1, (live.length - k) * r.p)); r.padj = run; });
    return live.length;
  };
  const out = {};
  /* the income tab's two standard bands run the relative test from
     their own iRowsT months (a pooled release counted once, as every set
     here). Appended as a tab of the loop's own shape, so an earnings
     proportionality break takes its place beside the harmonised groups' –
     in the moves, and in the significance table's rows under "By income" */
  const trendTabs = !demoIncome ? demographics.tabs : demographics.tabs.concat([{
    id: "income", label: "Income",
    sets: [{ id: "income", label: "By income", groups: demoIncome.sets[0].groups }],
  }]);
  for (let pid = 0; pid < KEYS.length; pid++) {
    const party = KEYS[pid];
    const moves = [];
    // rows: every group tested, PASS OR FAIL, so the Who-votes table can
    // show the whole battery; `moves` is the copy's list: the rows whose
    // Holm-adjusted relative change clears 95% and isn't withheld
    const rows = [];
    let windowYm = null;
    for (const tab of trendTabs) {
      for (const st of tab.sets) {
        for (const g of st.groups) {
          const xs = [], gs = [], as = [], ws = [];
          /* the test's own months (DEMO_TEST_MONTHLY): the drawn line's,
             except that a pooled release counts once, not once per part */
          /* federal: the group model's own move against all voters since
             polling day (§7gm since), on the log ratio alone – the group's
             share over the national share, then and now, from the two days'
             draws together. Absolute moves don't count (user ruling
             2026-11-24): a party growing everywhere widens every point gap
             with no change in who its voters are */
          const gmS = GROUPM && GROUPM.get(st.id + "|" + g.label), sv = gmS && gmS.since && gmS.since[party];
          if (sv) {
            const fromYm = ELECTION.date.slice(0, 7), toYm = demographics.allMonthly[demographics.allMonthly.length - 1][0];
            if (!windowYm || fromYm < windowYm) windowYm = fromYm;
            rows.push({ tab: tab.id, set: st.id, setLabel: st.label || tab.label, group: g.label, from: fromYm, to: toYm,
              dir: sv.lr.v >= 0 ? 1 : -1, tAbs: rr(sv.gap.z), tLR: rr(sv.lr.z), thin: false, months: (g.monthly || []).length,
              g0: rr(sv.g0), g1: rr(sv.g1), a0: rr(sv.a0), a1: rr(sv.a1), rel: rr(sv.gap.v), model: true,
              r0: rr(sv.g0 / sv.a0), r1: rr(sv.g1 / sv.a1),
              lr: +sv.lr.v.toFixed(4), lrLo: +sv.lr.lo.toFixed(4), lrHi: +sv.lr.hi.toFixed(4), p: zTail(sv.lr.z),
              gapLo: rr(sv.gap.lo), gapHi: rr(sv.gap.hi) });
            continue;
          }
          const tm = DEMO_TEST_MONTHLY.get(st.id + "|" + g.label) || g.monthly || [];
          for (const row of tm) {
            const a = anchor.get(row[0]);
            if (!a) continue;
            xs.push(ymIdx.get(row[0]));
            gs.push(row[1 + pid]);
            as.push(a[1 + pid]);
            // precision weight from the party's own 95% margin this month
            const se = Math.max(0.5, row[6 + pid]) / 1.96;
            ws.push(1 / (se * se));
          }
          if (xs.length < 5) continue;
          const firstYm = tm[0]?.[0];
          if (firstYm && (!windowYm || firstYm < windowYm)) windowYm = firstYm;
          const f1 = wls(xs, gs.map((v, i) => v - as[i]), ws);
          const lx = [], ly = [], lw = [];
          for (let i = 0; i < xs.length; i++) {
            if (gs[i] <= 0.05 || as[i] <= 0.05) continue;
            lx.push(xs[i]); ly.push(Math.log(gs[i] / as[i])); lw.push(ws[i]);
          }
          const f2 = lx.length >= 5 ? wls(lx, ly, lw) : null;
          const lo = Math.min(...xs), hi = Math.max(...xs);
          const gl = wls(xs, gs, ws), al = wls(xs, as, ws);
          const g0 = rr(gl.at(lo)), g1 = rr(gl.at(hi)), a0 = rr(al.at(lo)), a1 = rr(al.at(hi));
          /* the relative test (user ruling 2026-11-24: absolute moves don't
             count – a party growing everywhere widens every point gap): the
             slope of log(group / all voters) across the window, as a change
             from the first fitted month to the last, its 95% interval on
             Student's t with the fit's own degrees of freedom */
          let lrv = null, lrLo = null, lrHi = null, p = null, r0 = null, r1 = null;
          if (f2) {
            const lx0 = Math.min(...lx), lx1 = Math.max(...lx), span = lx1 - lx0, df = lx.length - 2;
            lrv = f2.slope * span;
            const se = Math.abs(f2.slope / f2.t) * span, q = tQ(df);
            lrLo = lrv - q * se; lrHi = lrv + q * se; p = tTail(f2.t, df);
            r0 = rr(Math.exp(f2.at(lx0))); r1 = rr(Math.exp(f2.at(lx1)));
          }
          rows.push({
            tab: tab.id, set: st.id, setLabel: st.label || tab.label, group: g.label,
            from: demographics.allMonthly[lo][0], to: demographics.allMonthly[hi][0],
            dir: (f2 ? f2.t : f1 ? f1.t : 0) >= 0 ? 1 : -1,
            tAbs: f1 ? rr(f1.t) : null, tLR: f2 ? rr(f2.t) : null,
            // seven or fewer monthly points: a handful of waves, one or two houses
            thin: xs.length <= 7, months: xs.length,
            g0, g1, a0, a1, rel: rr((g1 - g0) - (a1 - a0)), r0, r1,
            ...(f2 ? { lr: +lrv.toFixed(4), lrLo: +lrLo.toFixed(4), lrHi: +lrHi.toFixed(4), p } : {}),
          });
        }
      }
    }
    /* one family per party: every group tested, Holm-adjusted (above) */
    const tested = holm(rows);
    /* on the model, the same-house check (the election test's below) can
       withhold a move: rows carry it once elecRows is built */
    /* The election test (user rulings 2026-11-02 and 2026-11-03), beside
       – never inside – the slope test above: for every group with an
       election-time figure, has its gap from all voters moved since the
       election? The gap now is the group's current pooled figure less the
       current primaries (the dot plot's own "vs all voters").
       The gap then is the polls' own at the election (DEMO_ELECTION: the
       same houses' tables over the six weeks before 3 May 2025, pooled as
       the current figure is), so both ends are the same instruments.
       Measured against the Australian Election Study instead, part of the
       "change" was the two instruments disagreeing: Labor's and the
       Greens' gender gaps, the Greens among voters with Year 12 or less
       and others among outright owners read as shifts that the polls'
       own readings don't show (.build/analysis/group-poll-error-2025 §4).
       Where no house cut the group before the election (the generations)
       the gap then is still the AES's (group less all respondents), and
       the row says so (base "aes").
       Significant when the change clears both margins combined: the
       current figure's and the baseline's (the polls' pooled margin, or
       the AES cell's gap_ci, so a thin AES cell gates its own claims out).
       An endpoint comparison, never a point in the slope fit. */
    const elecRows = [];
    if (DEMO_ELECTION || DEMO_AES) for (const tab of demographics.tabs) for (const st of tab.sets) {
      const pe = DEMO_ELECTION && DEMO_ELECTION.sets[st.id];
      const ae = DEMO_AES && DEMO_AES.sets[st.id];
      if (!pe && !ae) continue;
      for (const g of st.groups) {
        if (g.v[party] == null) continue;
        /* the baseline: the polls' election-time figure where the houses cut
           the group then, else the AES's - gThen/allThen are the group's
           and all voters' shares on that baseline's own scale, for the
           ratio half below */
        const pg = pe && pe.groups[g.label], p = pg && pg[party];
        const ag = !p && ae && ae.groups[g.label], a = ag && ag[party];
        let base, then, ciThen, gThen, allThen, nBase, houses = null;
        if (p) {
          base = "polls"; then = p[0] - DEMO_ELECTION.elec[party]; ciThen = p[1];
          gThen = p[0]; allThen = DEMO_ELECTION.elec[party]; nBase = pg.n; houses = pg.houses;
        } else if (a && a[2] != null) {
          base = "aes"; then = a[1] - DEMO_AES.elec[party]; ciThen = a[2];
          gThen = a[0]; allThen = DEMO_AES.all[party]; nBase = ag.n;
        } else continue;
        const gmE = GROUPM && GROUPM.get(st.id + "|" + g.label), se = gmE && gmE.since && gmE.since[party];
        const now = g.v[party] - demographics.all[party];
        /* federal: the change is the group model's own posterior (the two
           days' gaps are drawn jointly, so the change's interval is the
           change's, not the two margins added as if independent) */
        const ci = se ? (se.gap.hi - se.gap.lo) / 2 : Math.sqrt((g.ci[party] || 0) ** 2 + ciThen ** 2);
        const d = se ? se.gap.v : now - then;
        /* and the ratio half, as the slope test pairs its two: a party that
           has grown everywhere widens a low group's point gap while the
           group keeps its share of it (One Nation, ~6 to ~25 since the
           election), so the gap alone reads pace-keeping as divergence.
           ln(group / all) now against then, each side's error carried onto
           the log scale (delta method) off its own margin; a zero share
           then has no ratio to test, so it can't pass */
        const gNow = g.v[party], allNow = demographics.all[party];
        const lrOk = gNow > 0.05 && allNow > 0.05 && gThen > 0.05 && allThen > 0.05;
        const lr = se ? se.lr.v : lrOk ? Math.log(gNow / allNow) - Math.log(gThen / allThen) : null;
        const lrCi = se ? (se.lr.hi - se.lr.lo) / 2 : lrOk ? Math.sqrt(((g.ci[party] || 0) / gNow) ** 2 + (ciThen / gThen) ** 2) : null;
        const sigLR = lr != null && Math.abs(lr) > lrCi;
        /* the same-house check (user ruling 2026-11-02): where Resolve's own
           election-day wave gives the same quantity - the cell's movement
           less the national, within one house so its lean cancels (the
           model's vote layer, data/seat-vote-layer.json β, age and gender) -
           a claim stands only if that estimate doesn't disagree with ours
           beyond the two margins combined. Labor's gender gap is the case
           that made the rule: measured from the AES this test read it
           closing, Resolve's own waves read it widening */
        const rb = DEMO_RESOLVE_BETA && DEMO_RESOLVE_BETA[st.id] && DEMO_RESOLVE_BETA[st.id][g.label]
          && DEMO_RESOLVE_BETA[st.id][g.label][party === "onp" ? "on" : party];
        const check = rb ? { beta: rr(rb.beta), ci: rr(1.96 * rb.se),
          conflict: Math.abs(d - rb.beta) > Math.sqrt(ci ** 2 + (1.96 * rb.se) ** 2) } : null;
        const sig = Math.abs(d) > ci && sigLR && Math.sign(d) === Math.sign(lr);
        elecRows.push({ tab: tab.id, set: st.id, setLabel: st.label || tab.label, group: g.label, base,
          then: rr(then), now: rr(now), d: rr(d), ci: rr(ci), ciNow: rr(g.ci[party] || 0), ciThen: rr(ciThen),
          // the baseline's own count: polls in the election window, or AES respondents in the group
          n: nBase, ...(houses ? { houses } : {}),
          rThen: lrOk ? rr(gThen / allThen) : null, rNow: lrOk ? rr(gNow / allNow) : null,
          sigGap: Math.abs(d) > ci, sigLR, sig, check,
          // what the copy may cite: significant AND not contradicted by the same-house check
          claim: sig && !(check && check.conflict) });
      }
    }
    /* on the model the change test and the election test measure one thing
       (the move since polling day), so a move the same-house check
       contradicts is withheld from the moves as it is from the claims */
    const modelMoves = rows.some((r) => r.model);
    if (modelMoves) for (const r of rows) {
      const e = elecRows.find((q) => q.set === r.set && q.group === r.group);
      if (e && e.check) r.check = e.check;
    }
    /* a move: its relative change clears 95% after Holm across the party's
       tested groups, and no same-house reading contradicts it. Keep the
       unrounded probabilities so a rounded boundary value cannot make the
       emitted flags appear inconsistent to a correctness check. */
    for (const r of rows) {
      r.sigAlone = Number.isFinite(r.p) && r.p < 0.05;
      r.sig = Number.isFinite(r.padj) && r.padj < 0.05;
      if (r.p != null) {
        r.pRaw = r.p; r.padjRaw = r.padj;
        r.p = +r.p.toPrecision(3); r.padj = +r.padj.toPrecision(3);
      }
      if (r.sig && !(r.check && r.check.conflict)) moves.push(r);
    }
    moves.sort((a, b) => a.p - b.p);
    out[party] = { windowYm, moves, rows, tested, elec: elecRows, ...(modelMoves ? { model: true } : {}) };
  }
  /* ---- the gap charts' test (Who votes for whom, "Gaps between groups"):
     has one group's vote moved against another's, relative to it, since
     the election? On the model it is the two groups' own relative moves
     differenced – log(gA/gB) then and now is log(gA/all) less log(gB/all),
     so the national line cancels exactly – with the groups' posteriors
     independent, as the model fits them (one walk per group). The income
     bands, off the model, take the slope of log(gA/gB) across their months,
     as their test against all voters does. A set's family is every pair
     of its groups (a state never against its own bucket) times every
     party, Holm-adjusted; only the pairs that pass are shipped, with the
     family's size. A pair is stored once, a before b in the set's order. */
  const NEST = { SA: "Non-NSW/Vic/Qld", WA: "Non-NSW/Vic/Qld", "ACT/NT/Tas": "Non-NSW/Vic/Qld" };
  const gapTests = {};
  for (const tab of trendTabs) for (const st of tab.sets) {
    const fam = [], G = st.groups;
    for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) {
      const A = G[i].label, B = G[j].label;
      if (NEST[A] === B || NEST[B] === A) continue;
      for (let pid = 0; pid < KEYS.length; pid++) {
        const party = KEYS[pid];
        const sa = GROUPM && GROUPM.get(st.id + "|" + A)?.since?.[party];
        const sb = GROUPM && GROUPM.get(st.id + "|" + B)?.since?.[party];
        if (sa && sb) {
          const sd = (x) => (x.lr.hi - x.lr.lo) / 3.92;
          const d = sa.lr.v - sb.lr.v, se = Math.hypot(sd(sa), sd(sb));
          if (!(se > 0)) continue;
          fam.push({ a: A, b: B, party, r0: sa.g0 / sb.g0, r1: sa.g1 / sb.g1, lr: d, lo: d - 1.96 * se, hi: d + 1.96 * se, p: zTail(d / se), model: true });
          continue;
        }
        const ma = DEMO_TEST_MONTHLY.get(st.id + "|" + A), mb = new Map((DEMO_TEST_MONTHLY.get(st.id + "|" + B) || []).map((r) => [r[0], r]));
        if (!ma) continue;
        const lx = [], ly = [], lw = [];
        for (const ra of ma) {
          const rb = mb.get(ra[0]), ga = ra[1 + pid], gb = rb && rb[1 + pid];
          if (!rb || !(ga > 0.05) || !(gb > 0.05) || !ymIdx.has(ra[0])) continue;
          const va = (Math.max(0.5, ra[6 + pid]) / 1.96 / ga) ** 2, vb = (Math.max(0.5, rb[6 + pid]) / 1.96 / gb) ** 2;
          lx.push(ymIdx.get(ra[0])); ly.push(Math.log(ga / gb)); lw.push(1 / (va + vb));
        }
        const f = lx.length >= 5 ? wls(lx, ly, lw) : null;
        if (!f || !Number.isFinite(f.t)) continue;
        const x0 = Math.min(...lx), x1 = Math.max(...lx), span = x1 - x0, df = lx.length - 2;
        const d = f.slope * span, se = Math.abs(f.slope / f.t) * span, q = tQ(df);
        fam.push({ a: A, b: B, party, r0: Math.exp(f.at(x0)), r1: Math.exp(f.at(x1)), lr: d, lo: d - q * se, hi: d + q * se, p: tTail(f.t, df),
          from: demographics.allMonthly[x0][0], to: demographics.allMonthly[x1][0] });
      }
    }
    const m = holm(fam);
    if (!m) continue;
    gapTests[st.id] = { tested: m, pass: fam.filter((r) => r.padj < 0.05).sort((x, y) => x.p - y.p).map((r) => ({
      a: r.a, b: r.b, party: r.party, r0: rr(r.r0), r1: rr(r.r1), lr: +r.lr.toFixed(4), lo: +r.lo.toFixed(4), hi: +r.hi.toFixed(4),
      p: +r.p.toPrecision(3), padj: +r.padj.toPrecision(3), ...(r.model ? { model: true } : { from: r.from, to: r.to }) })) };
  }
  out._gaps = gapTests;
  return out;
})();
/* the gap charts' pair tests, shipped apart from the per-party map */
export const demoGaps = demoTrend ? demoTrend._gaps : null;
if (demoTrend) delete demoTrend._gaps;
