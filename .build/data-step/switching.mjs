/* switching.mjs: Where One Nation's voters came from, and the switching model. */
import fs from "node:fs";
import path from "node:path";
import { fitSwitch, colOf as swCol, pOf as swP, mean as swMean, quant as swQuant } from "../newtracker/switch-model.mjs";
import { ROOT, JUR, reusesWaves, mx, dx, ymOf, r1, r2, LATEST_ISO, MONTHS, fwLabel } from "./polls.mjs";
import { rowN, SPARSE_K, PRIM_JUMPS, pmDay, POLL_BY_KEY } from "./averages.mjs";
import { creditHouses } from "./leaders.mjs";

/* ---- 5b. where One Nation's gains came from ------------------------------
   From the vote-switching tables DemosAU and YouGov publish (built into
   data/vote-switching.json by .build/vote-switching.mjs): each 2025-vote
   group's share now voting One Nation. Weighted by that group's share of the
   2025 formal vote, that is how many points of the national vote One Nation
   has drawn from it; each group's part of the total drawn from everyone who
   did NOT vote One Nation in 2025 is the share plotted – "of One Nation's
   gain, x% came from Coalition voters".
   - Weights are the 2025 result, not each sample's own recalled vote: the
     question is about the electorate, and both houses weight to 2025 vote.
   - Other parties and independents are one group: DemosAU never splits them,
     so YouGov's two rows are combined at their own weights to match.
   - Voters who can't recall a 2025 vote, or didn't cast one, are left out of
     the split: only DemosAU shows them, and neither house says how many there
     are. So are One Nation's own 2025 voters – they are what it kept, not
     what it gained.
   - A wave missing a group (YouGov 24 Mar 2026 printed no "other" column)
     can't be split, and is skipped.
   - DemosAU's table stores only segments that round above zero, so a group
     row with no One Nation cell is a 0.
   - An MRP taken to reuse its house's own waves (reusesWaves) sits out, as
     it sits out of the aggregates: its respondents already count through
     those waves. Its table still reaches the CSV export (VS_BY_POLL).
   This section reads the tables; every figure the panel prints comes from
   the switching model (§5bm below). */
const VOTE_SWITCHING = (() => {
  if (JUR) return null;   // federal side data – absent for another jurisdiction
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "vote-switching.json"), "utf8")); }
  catch { return null; }
})();
/* Each wave's rates – % of each 2025 group now voting One Nation, and of One
   Nation's own 2025 voters still with it – keyed onto its poll for the
   archive's CSV export. YouGov's independents and other parties fold at their
   2025 weights, as the panel folds them. A group the wave didn't print is
   null, so a partial table still exports what it has. */
export const VS_BY_POLL = new Map();
if (Array.isArray(VOTE_SWITCHING?.waves) && VOTE_SWITCHING.weights2025) {
  const W = VOTE_SWITCHING.weights2025;
  for (const w of VOTE_SWITCHING.waves) {
    const on = (g) => (w.rows && w.rows[g] ? (w.rows[g].onp ?? 0) : null);
    const oth = w.rows && w.rows.ind
      ? (on("ind") == null || on("oth") == null ? null : r1((W.ind * on("ind") + W.oth * on("oth")) / (W.ind + W.oth)))
      : on("oth");
    VS_BY_POLL.set(w.date + "|" + w.pollster, { lnp: on("lnp"), alp: on("alp"), grn: on("grn"), oth, onp: on("onp") });
  }
}
const ON_SOURCE_GROUPS = [
  { id: "lnp", label: "Coalition voters", color: "var(--lnp)", note: "voted Liberal or National in 2025" },
  { id: "alp", label: "Labor voters", color: "var(--alp)", note: "voted Labor in 2025" },
  { id: "oth", label: "Other voters", color: "var(--oth)", note: "voted for another party or an independent in 2025" },
  { id: "grn", label: "Greens voters", color: "var(--grn)", note: "voted Greens in 2025" },
];
/* The reverse read of the same recall tables (the "where they're going"
   views of §5b): a wave's 2025-cohort row as five DESTINATION shares of
   that cohort – kept (the cohort's own party), then the other parties
   present in the recall table, and oth, which folds the independents and
   YouGov's community-strong cell in, as the gain shares' oth branch
   already does. RedBridge's printed `und` residue cell (no other house
   prints one) is renormalised out so a row still sums to its decided
   cohort; absent cells read as zero, the gain rates' own convention (a
   chart read rounds small cells away). */
const GO_COHORTS = ["lnp", "alp", "grn"];
const GO_DESTS = { lnp: ["kept", "onp", "alp", "grn", "oth"],
                   alp: ["kept", "onp", "lnp", "grn", "oth"],
                   grn: ["kept", "onp", "alp", "lnp", "oth"] };
const goDestRow = (row, cohort) => {
  if (!row) return null;
  const und = Math.min(99, row.und ?? 0), k = 100 / (100 - und);
  const cell = (name) => (row[name] ?? 0) * k;
  const cs = (row["community-strong"] ?? row["community-strong-australia"] ?? 0) * k;
  return Object.fromEntries(GO_DESTS[cohort].map((d) => [d, r1(d === "kept" ? cell(cohort) : d === "oth" ? cell("oth") + cell("ind") + cs : cell(d))]));
};
export const onSourceWaves = (() => {
  if (!Array.isArray(VOTE_SWITCHING?.waves) || !VOTE_SWITCHING.weights2025) return [];
  const W = VOTE_SWITCHING.weights2025;
  return VOTE_SWITCHING.waves.map((w) => {
    const p = POLL_BY_KEY.get(w.date + "|" + w.pollster);
    if (p && reusesWaves(p)) return null;
    const toOn = (g) => (w.rows?.[g] ? (w.rows[g].onp ?? 0) : null);
    const gain = {
      lnp: toOn("lnp") == null ? null : W.lnp * toOn("lnp") / 100,
      alp: toOn("alp") == null ? null : W.alp * toOn("alp") / 100,
      grn: toOn("grn") == null ? null : W.grn * toOn("grn") / 100,
      oth: w.rows.ind
        ? (toOn("ind") == null || toOn("oth") == null ? null : (W.ind * toOn("ind") + W.oth * toOn("oth")) / 100)
        : (toOn("oth") == null ? null : (W.ind + W.oth) * toOn("oth") / 100),
    };
    if (Object.values(gain).some((v) => v == null) || toOn("onp") == null) return null;
    const drawn = Object.values(gain).reduce((s, v) => s + v, 0);
    const kept = W.onp * toOn("onp") / 100;
    return {
      pollster: w.pollster, date: w.date, dateStart: w.dateStart, sample: w.sample, source: w.source,
      read: w.read, x: dx(w.date), ym: ymOf(w.date),
      share: Object.fromEntries(Object.entries(gain).map(([k, v]) => [k, r1(100 * v / drawn)])),
      pts: Object.fromEntries(Object.entries(gain).map(([k, v]) => [k, r1(v)])),
      drawn: r1(drawn), kept: r1(kept), keptPct: toOn("onp"),
      // % of each 2025 group now voting One Nation (YouGov's independents and
      // other parties folded at their own 2025 weights, to match DemosAU)
      toOn: { lnp: toOn("lnp"), alp: toOn("alp"), grn: toOn("grn"),
              oth: w.rows.ind ? r1((W.ind * toOn("ind") + W.oth * toOn("oth")) / (W.ind + W.oth)) : toOn("oth") },
      // the Coalition, Labor and Greens rows as destination shares (goDestRow)
      dest: { lnp: goDestRow(w.rows.lnp, "lnp"), alp: goDestRow(w.rows.alp, "alp"), grn: goDestRow(w.rows.grn, "grn") },
      // what the table itself adds up to (gains + kept; DemosAU's non-recall
      // group excluded) beside the wave's published One Nation primary
      implied: r1(drawn + kept), onp: w.onp,
    };
  }).filter(Boolean).sort((a, b) => a.x - b.x);
})();
/* ---- 5bm. the switching model (switch-model.mjs) -------------------------
   Every figure the panel and the replay print – each 2025 group's share now
   backing One Nation, One Nation's gain split and the share of its own 2025
   voters it kept, where the Coalition's, Labor's and the Greens' 2025 voters
   are going, the masthead replay's switching table – comes from one model of
   the five groups' rows (the module's header has the construction and the
   evidence; the prototype, backtest and fake-data check are in
   .build/analysis/switch-bayes/). Until 2026-11-24 each figure was its own
   six-week pool with no house adjustment.
   - It reads the tables the recipe read (onSourceWaves: every 2025 group
     printed – the user's complete-tables ruling – and an MRP reusing its
     house's waves left out), each row closed over the five: RedBridge's
     undecided cell out, the independents and YouGov's Community Strong cell
     in with others, YouGov's independents' and other parties' rows folded
     at their 2025 weights. DemosAU's can't-recall group is a row, not a
     column, and stays out.
   - A row's sample is the poll's (rowN, on the site's design effect) times
     the group's 2025 share: both houses weight to the 2025 result.
   - A line runs from the first table's month, each month at its middle and
     the current month at the newest poll of any kind (every line on the
     page ends there); its band is the 95% interval.
   - The change on a month ago and the change since the first month are the
     same draws read at two days. A "since February" claim needs Holm's
     correction across the lines it is chosen from: the four rates in One
     Nation's view, a cohort's five destinations in its own.
   - The gain split is worked out draw by draw (each group's points of the
     national vote are its 2025 share times its rate), so its interval
     carries every row's uncertainty – the recipe pushed the rates' margins
     through a first-order formula.
   - Two houses publish regularly, and each counts once: a figure sits
     midway between YouGov's and DemosAU's (a lean each is measured, not
     assumed); RedBridge's one table leans as it likes and moves nothing. */
const SWITCH_KEYS = ["alp", "lnp", "grn", "onp", "oth"];
export const SW_SHARE25 = VOTE_SWITCHING && VOTE_SWITCHING.weights2025
  ? (({ alp, lnp, grn, onp, ind, oth }) => ({ alp, lnp, grn, onp, oth: ind + oth }))(VOTE_SWITCHING.weights2025) : null;
/* a printed row as the five, closed to 100: und/dnr out, any other cell
   (independents, Community Strong) with others */
const swClosed = (r) => {
  if (!r) return null;
  const colOf = (k) => (k === "und" || k === "dnr" ? null : SWITCH_KEYS.includes(k) ? k : "oth");
  const o = Object.fromEntries(SWITCH_KEYS.map((k) => [k, 0]));
  for (const [k, v] of Object.entries(r)) { const c = colOf(k); if (c && Number.isFinite(v)) o[c] += v; }
  const s = SWITCH_KEYS.reduce((t, k) => t + o[k], 0);
  return s > 0 ? Object.fromEntries(SWITCH_KEYS.map((k) => [k, (100 * o[k]) / s])) : null;
};
export const SW_TABLES = (() => {
  if (!onSourceWaves.length || !SW_SHARE25) return [];
  const W = VOTE_SWITCHING.weights2025;
  const byKey = new Map(VOTE_SWITCHING.waves.map((w) => [w.date + "|" + w.pollster, w]));
  return onSourceWaves.map((sw) => {
    const R = byKey.get(sw.date + "|" + sw.pollster)?.rows || {};
    const rows = Object.fromEntries(["alp", "lnp", "grn", "onp"].map((g) => [g, swClosed(R[g])]));
    if (R.ind) {
      const a = swClosed(R.ind), b = swClosed(R.oth);
      rows.oth = a && b ? Object.fromEntries(SWITCH_KEYS.map((k) => [k, (W.ind * a[k] + W.oth * b[k]) / (W.ind + W.oth)])) : null;
    } else rows.oth = swClosed(R.oth);
    if (SWITCH_KEYS.some((g) => !rows[g])) return null;
    const p = POLL_BY_KEY.get(sw.date + "|" + sw.pollster);
    const s = pmDay(sw.dateStart || sw.date), e = pmDay(sw.date);
    return { key: sw.date + "|" + sw.pollster, house: sw.pollster, date: sw.date, ym: sw.ym, day: Math.round((s + e) / 2),
             n: rowN(p || { sample: sw.sample }), rows };
  }).filter(Boolean);
})();
const swR3 = (v) => Math.round(v * 1000) / 1000;
export const SWM = (() => {
  if (!SW_TABLES.length) return null;
  const T0 = Date.now();
  const t1 = pmDay(LATEST_ISO), t0 = Math.min(...SW_TABLES.map((t) => t.day)) - 1;
  const firstYm = new Date((t0 + 1) * 86400000).toISOString().slice(0, 7), curYm = LATEST_ISO.slice(0, 7);
  const months = MONTHS.filter((ym) => ym >= firstYm)
    .map((ym) => ({ ym, day: ym === curYm ? t1 : Math.min(Math.max(pmDay(ym + "-15"), t0 + 1), t1) }));
  const first = months[0].day, prev = t1 - 30;
  const fit = fitSwitch(SW_TABLES, { share2025: SW_SHARE25, t0, t1, days: [...months.map((m) => m.day), prev],
    jumps: new Set(PRIM_JUMPS.map(pmDay)), nDraw: +(process.env.SW_NDRAW || 2000), seed: 20261124, M: 64 });
  const qi = (k) => SWITCH_KEYS.indexOf(k);
  /* one cell's draws (points) at a day; the gain split's draws for a group */
  const cell = (c, k, d) => swCol(fit.shares(c, d), qi(k));
  const GAIN = ["lnp", "alp", "grn", "oth"];
  const gainAt = (d) => {
    const rate = Object.fromEntries(GAIN.map((g) => [g, cell(g, "onp", d)])), n = rate.lnp.length;
    const pts = Object.fromEntries(GAIN.map((g) => [g, rate[g].map((v) => SW_SHARE25[g] * v / 100)]));
    const drawn = Float64Array.from({ length: n }, (_, i) => GAIN.reduce((t, g) => t + pts[g][i], 0));
    const share = Object.fromEntries(GAIN.map((g) => [g, pts[g].map((v, i) => 100 * v / drawn[i])]));
    return { pts, share, drawn };
  };
  const sm = (a) => { const lo = swQuant(a, 0.025), hi = swQuant(a, 0.975); return { v: swMean(a), lo, hi, ci: (hi - lo) / 2 }; };
  const diff = (a, b) => a.map((v, i) => v - b[i]);
  /* a current reading in the panels' shape: today, a month ago and the
     change between them (the same draws at both days) */
  const reading = (nowA, prevA) => {
    const s = sm(nowA), p = sm(prevA), dA = diff(nowA, prevA), d = sm(dA);
    return { v: r1(s.v), ci95: r1(s.ci), lo: r1(s.lo), hi: r1(s.hi), prev: r1(p.v),
             chg: r1(d.v), changeCi95: r1(d.ci), changeLo: r1(d.lo), changeHi: r1(d.hi), changeSig: d.lo > 0 || d.hi < 0,
             pUp: r2(swMean(dA.map((v) => (v > 0 ? 1 : 0)))), method: "bayes" };
  };
  const kOf = (ym) => SW_TABLES.filter((t) => t.ym === ym).length;
  const line = (f) => months.map((m) => { const s = sm(f(m.day)); return { ym: m.ym, x: mx(m.ym), v: r1(s.v), ci95: r1(s.ci), lo: r1(s.lo), hi: r1(s.hi), k: kOf(m.ym) }; });
  /* change since the first month, Holm-adjusted across a family of lines */
  const sinceFamily = (items) => {
    const rows = items.map(({ id, f }) => {
      const a = f(t1), b = f(first), d = diff(a, b), s = sm(d);
      return { id, from: r1(swMean(b)), to: r1(swMean(a)), chg: r1(s.v), lo: r1(s.lo), hi: r1(s.hi), p: swP(d) };
    });
    const ord = rows.map((r, i) => i).sort((a, b) => rows[a].p - rows[b].p);
    let run = 0;
    ord.forEach((i, j) => { run = Math.max(run, Math.min(1, (rows.length - j) * rows[i].p)); rows[i].padj = run; });
    return Object.fromEntries(rows.map((r) => [r.id, { ...r, p: swR3(r.p), padj: swR3(r.padj), sig: r.padj < 0.05 }]));
  };
  const gNow = gainAt(t1), gPrev = gainAt(prev);
  const rates = Object.fromEntries(GAIN.map((g) => [g, {
    now: reading(cell(g, "onp", t1), cell(g, "onp", prev)),
    monthly: line((d) => cell(g, "onp", d)),
  }]));
  const gains = Object.fromEntries(GAIN.map((g) => [g, {
    now: { ...reading(gNow.share[g], gPrev.share[g]), pts: r1(swMean(gNow.pts[g])) },
    monthly: months.map((m) => { const s = sm(gainAt(m.day).share[g]); return { ym: m.ym, x: mx(m.ym), v: r1(s.v), ci95: r1(s.ci), k: kOf(m.ym) }; }),
  }]));
  const kept = { now: reading(cell("onp", "onp", t1), cell("onp", "onp", prev)), monthly: line((d) => cell("onp", "onp", d)) };
  const rateTrend = sinceFamily(GAIN.map((g) => ({ id: g, f: (d) => cell(g, "onp", d) })));
  /* Coalition v Labor rates, today: the difference and the ratio */
  const rl = cell("lnp", "onp", t1), ra = cell("alp", "onp", t1), dLA = sm(diff(rl, ra)), rr = sm(rl.map((v, i) => v / ra[i]));
  const compare = { diff: r1(dLA.v), diffLo: r1(dLA.lo), diffHi: r1(dLA.hi), apart: dLA.lo > 0 || dLA.hi < 0,
                    ratio: r2(rr.v), ratioLo: r2(rr.lo), ratioHi: r2(rr.hi) };
  /* where a cohort's voters are going: GO_DESTS order (kept first) */
  const destParty = (c, dId) => (dId === "kept" ? c : dId);
  const going = Object.fromEntries(GO_COHORTS.map((c) => {
    const f = (dId) => (d) => cell(c, destParty(c, dId), d);
    const dests = Object.fromEntries(GO_DESTS[c].map((dId) => [dId, { now: reading(f(dId)(t1), f(dId)(prev)), monthly: line(f(dId)) }]));
    const apart = {};
    for (const a of GO_DESTS[c]) for (const b of GO_DESTS[c]) if (a !== b) {
      const s = sm(diff(f(a)(t1), f(b)(t1)));
      apart[a + "|" + b] = s.lo > 0 || s.hi < 0;
    }
    return [c, { dests, apart, trend: sinceFamily(GO_DESTS[c].map((dId) => ({ id: dId, f: f(dId) }))) }];
  }));
  /* each regular house's lean on the One Nation rates today (its printed
     share minus the line), for Info */
  const leans = Object.fromEntries(fit.houses.filter((h) => !fit.lone.has(h)).map((h) => [h, Object.fromEntries(
    [...GAIN, "onp"].map((g) => { const l = fit.lean(g, h); return [g === "onp" ? "kept" : g, l ? r1(swMean(swCol(l, qi("onp")))) : null]; }))]));
  /* the switching table today, for the replay: points of the 2025 vote
     each 2025 group now gives each party */
  const table = Object.fromEntries(SWITCH_KEYS.map((g) => {
    const d = fit.shares(g, t1);
    return [g, Object.fromEntries(SWITCH_KEYS.map((k) => [k, r2(SW_SHARE25[g] * swMean(swCol(d, qi(k))) / 100)]))];
  }));
  /* for /dawn/vote-switching/ alone (§13), leaving the main site's data as it
     is: where One Nation's own 2025 voters are, month by month, and which two
     parties' retention differs beyond the joint 95% interval today */
  const onpRow = Object.fromEntries(SWITCH_KEYS.map((k) => [k === "onp" ? "kept" : k, line((d) => cell("onp", k, d))]));
  const KEEPERS = ["alp", "lnp", "grn", "onp"];
  const keptApart = {};
  for (const a of KEEPERS) for (const b of KEEPERS) if (a !== b) {
    const s = sm(diff(cell(a, a, t1), cell(b, b, t1)));
    keptApart[a + "|" + b] = s.lo > 0 || s.hi < 0;
  }
  const monthDays = months.map((m) => m.day);
  /* and each of the four's retention since the first month, Holm across the four */
  const keptTrend = sinceFamily(KEEPERS.map((g) => ({ id: g, f: (d) => cell(g, g, d) })));
  const th = fit.theta;
  console.log(`switching model: ${SW_TABLES.length} tables (${[...new Set(SW_TABLES.map((t) => t.house))].join(", ")}) in ${((Date.now() - T0) / 1000).toFixed(1)}s`
    + ` | Coalition→ON ${rates.lnp.now.v} ±${rates.lnp.now.ci95}, Labor→ON ${rates.alp.now.v} ±${rates.alp.now.ci95}, kept ${kept.now.v}`
    + ` | ESS ${fit.settings.ess.toFixed(1)} of 64 | κ ${JSON.stringify(Object.fromEntries([...fit.settings.kappa].filter(([h]) => !fit.lone.has(h))))}`
    + ` | ω ${SWITCH_KEYS.map((k) => k + " " + th["w_" + k].toPrecision(2)).join(" ")}`);
  return { t1, first, firstYm, months, rates, gains, kept, rateTrend, compare, going, leans, table, drawn: r1(swMean(gNow.drawn)), onpRow, keptApart, keptTrend, monthDays };
})();
export const onSources = onSourceWaves.length && SWM ? {
  model: true,
  series: ON_SOURCE_GROUPS.map((g) => {
    const polls = onSourceWaves.map((w) => ({
      x: w.x, ym: w.ym, pollster: w.pollster, dateLabel: fwLabel(w.dateStart, w.date), released: w.date,
      sample: w.sample ?? null, v: w.share[g.id], pts: w.pts[g.id],
    }));
    /* the panel's two views of a group: its part of One Nation's gain
       (now, monthly), and its rate - the share of its 2025 voters now
       backing One Nation - before any split (rate: now, monthly, a dot
       per poll as printed) */
    const rate = {
      ...SWM.rates[g.id],
      polls: onSourceWaves.filter((w) => w.toOn[g.id] != null).map((w) => ({
        x: w.x, ym: w.ym, pollster: w.pollster, dateLabel: fwLabel(w.dateStart, w.date), released: w.date,
        sample: w.sample ?? null, v: w.toOn[g.id],
      })),
      trend: SWM.rateTrend[g.id],
    };
    return { ...g, polls, monthly: SWM.gains[g.id].monthly, n: polls.length, now: SWM.gains[g.id].now, rate };
  }),
  /* One Nation's own 2025 voters still with it */
  kept: { ...SWM.kept, polls: onSourceWaves.map((w) => ({ x: w.x, ym: w.ym, pollster: w.pollster, dateLabel: fwLabel(w.dateStart, w.date), released: w.date, sample: w.sample ?? null, v: w.keptPct })) },
  compare: SWM.compare,
  since: SWM.firstYm,
  leans: SWM.leans,
  /* the tables behind the figures: how many, whose, and who published in
     the last six weeks (the section's meta line) */
  now: { drawn: SWM.drawn, window: SPARSE_K.label, tables: SW_TABLES.length,
         n: SW_TABLES.filter((t) => { const d = SWM.t1 - t.day; return d >= 0 && d <= SPARSE_K.window; }).length,
         houses: [...new Set(SW_TABLES.filter((t) => { const d = SWM.t1 - t.day; return d >= 0 && d <= SPARSE_K.window; }).map((t) => t.house))] },
  waves: onSourceWaves.map(({ x, ym, ...w }) => ({ dateLabel: fwLabel(w.dateStart, w.date), ...w })),
  houses: creditHouses(onSourceWaves, (w) => w.pollster, (w) => Date.parse(w.date)),
  weights: VOTE_SWITCHING.weights2025,
  /* the reverse read, for the panel's Coalition, Labor and Greens views:
     each cohort's 2025 voters as destination shares (kept, then GO_DESTS),
     the model's now and month-by-month line, a dot per poll as printed
     (goDestRow's folds documented there); apart: which two destinations'
     shares differ beyond their joint 95% interval today; trend: the change
     since the first month, Holm across the five */
  going: GO_COHORTS.map((c) => ({
    id: c,
    weight: VOTE_SWITCHING.weights2025[c],
    apart: SWM.going[c].apart,
    dests: GO_DESTS[c].map((d) => ({
      id: d,
      ...SWM.going[c].dests[d],
      trend: SWM.going[c].trend[d],
      polls: onSourceWaves.filter((w) => w.dest?.[c]).map((w) => ({
        x: w.x, ym: w.ym, pollster: w.pollster, dateLabel: fwLabel(w.dateStart, w.date), released: w.date,
        sample: w.sample ?? null, v: w.dest[c][d],
      })),
    })),
  })),
} : null;

/* The switching table, for the masthead dial's replay (wm-story.jsx), whose
   four primary bars trade mass in these proportions: the model's table
   today (§5bm) – each 2025 group's row as points of the 2025 vote now with
   Labor, the Coalition, the Greens, One Nation and everyone else.
   - Everyone else is one group on both sides, as in the model's rows.
   - One table, not month by month: each table already counts the switching
     from the election to its date, and the replay spreads one pattern over
     the months, scaled to each month's movement (buildDialStory), so the
     exchange never animates the month-to-month wobble of the estimates.
     Until 2026-11-24 the pattern was every table pooled at once; the model's
     table today is the same question answered with the latest evidence.
   flows[i][j]: points of the 2025 vote now with party j that voted for
   group i in 2025 (i = j: kept). */
export const switchFlows = SWM ? { keys: SWITCH_KEYS, flows: SWM.table, tables: SW_TABLES.length,
  from: SW_TABLES[0].date, to: SW_TABLES[SW_TABLES.length - 1].date,
  houses: [...new Set(SW_TABLES.map((t) => t.house))], model: true } : null;
