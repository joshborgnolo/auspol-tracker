/* write-live.mjs: Writes the data the live site reads (assets/dawn-*.json). */
import { noteNow } from "../poll-ledger.mjs";
import { voteHistoryStamp } from "../past-undecided.mjs";
import fs from "node:fs";
import path from "node:path";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_3CNR, FP_ON, FP_ON_BAND } from "../newtracker/flows.mjs";
import { coalitionOnpFlows, flowPresets } from "../newtracker/flow-presets.mjs";
import { steady } from "../steady-json.mjs";
import { pollsterLabel } from "../dawn/poll-heading.mjs";
import { fitDirection, mean as dmean, quant as dquant } from "../newtracker/direction-model.mjs";
import { lineMoments as ldMoments, drawReads as ldDrawReads } from "../newtracker/leader-model.mjs";
import { drawsAt, mean as pmMean, quant as pmQuant, PARTIES as PM_PARTIES, primaryRank } from "../newtracker/primary-model.mjs";
import { ROOT, D, SAMPLE_NOT_STATED, JUR, FLOW, NEXT_ELECTION, OUT_DIR, dx, r1, r2, ELECTION, LATEST_ISO, POLLS, fwLabel, lastOut } from "./polls.mjs";
import { HL_DEFF, agg2ppSynth, agg2ppSynthOn, PRIMM, POLL_BY_KEY, alt2pp, TPM } from "./averages.mjs";
import { leaderNow } from "./leaders.mjs";
import { DIR_DAY, DIR_ISO, DIR_JUMPS, DIRM, directionOnlyPolls } from "./direction.mjs";
import { directionGroupLines } from "./direction-groups.mjs";
import { CONF_FILE, issuesOnlyPolls } from "./issue-waves.mjs";
import { trustGov, lifeSat } from "./direction-history.mjs";
import { pollBases } from "./poll-parts.mjs";
import { confidenceOnlyPolls } from "./confidence.mjs";
import { DEMO_GROUPS } from "./group-tables.mjs";
import { individualPolls } from "./poll-rows.mjs";
import { extAgg } from "./latest.mjs";
import { pvHouses, primModel } from "./primary-now.mjs";
import { DEMO_STATE_ELECTION, DEMO_LOC_ELECTION, GROUP_SPAN, demographics, demoIncome } from "./group-model.mjs";
import { latest } from "./headline.mjs";
import { events, MS_MONTH } from "./cycles.mjs";
import { LDM, leaderModel } from "./leader-model.mjs";
import { LEADER_GROUPS_LAST, leaderGroupLines, ppmGroupLines } from "./leader-groups.mjs";
import { CYCLE_DEFS } from "./accuracy.mjs";
import { pollCadence, subCadence } from "./next-polls.mjs";
import { cycleSource, voteHistory } from "./past-terms.mjs";

/* ---- 13. Dawn's canonical front-page data (federal) --------------------
   The root site's renderer (.build/dawn/) reads the models week by week:
   the five primaries with their 95% bands and each week's ranking, Labor's
   two-party vote against each rival (implied, and the published pair),
   each poll that counts, the marked events, and the past terms for its
   time window. The weekly points are drawn apart from every figure above
   (primary-model.mjs drawsAt: the same settings and the same number of
   draws per component, their own seed), so nothing the site prints moves;
   the last week is the site's figure for today, from the fit's own draws.
   Every Dawn asset is required: a failure stops the build, never retaining
   the previous primary site's data as if the refresh had succeeded. */
const DAWN_ASSET = path.join(OUT_DIR, "dawn-data.json"), DAWN_HIST_ASSET = path.join(OUT_DIR, "dawn-hist.json"), DAWN_GROUPS_ASSET = path.join(OUT_DIR, "dawn-groups.json"), DAWN_POLLS_ASSET = path.join(OUT_DIR, "dawn-polls.json"); const DAWN_NEXT_ASSET = path.join(OUT_DIR, "dawn-next.json");
/* a poll's address on the site's polls page: its house and its fieldwork's last day (unique, as validate.mjs keeps them) */
/* The preferences a poll's own voters gave when asked to choose, for the opened poll: each voter
   group's share to the contest's first side (co Labor v Coalition, on Labor v One Nation, ln Coalition
   v One Nation). RedBridge/Accent's are national; DemosAU's One Nation contests are printed by area
   (`by`), so their national figure is this site's weighting (`wt`). `est`: the Coalition figure is
   worked out from the two Coalition rows printed (HAND_SPLIT_ON). */
export const askedFlows = (q) => {
  const row = (o) => { const r = Object.fromEntries(Object.entries(o).filter(([, v]) => v != null)); return Object.keys(r).length ? r : null; };
  const pf = q.pf || {}, named = (t) => (t ? row({ coal: t.lnp, alp: t.alp, grn: t.grn, oth: t.oth }) : null);
  const co = row({ onp: q.splitOnp ?? pf.onp_alp_lnp, grn: q.splitGrn ?? pf.grn_alp_lnp, oth: q.splitOth ?? pf.oth_alp_lnp });
  const on = row({ coal: q.splitCoal, grn: q.splitGrnOn, oth: q.splitOthOn }) || named(pf.all && pf.all.alp_onp);
  const ln = named(pf.all && pf.all.lnp_onp);
  const by = {};
  for (const [id, t] of [["on", pf.alp_onp], ["ln", pf.lnp_onp]])
    if (t && ["inner", "outer", "regional"].every((r) => t[r])) by[id] = ["inner", "outer", "regional"].map((r) => named(t[r]));
  if (!co && !on && !ln && !Object.keys(by).length) return null;
  return { ...(co ? { co } : {}), ...(on ? { on } : {}), ...(ln ? { ln } : {}),
    ...(Object.keys(by).length ? { by } : {}), ...(pf.all ? { wt: 1 } : {}), ...(q.splitCoalEst ? { est: 1 } : {}) };
};
export const dawnKey = (q) => q.pollster.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + q.released;
/* the poll a page's "Latest poll is …" names (dawn/poll-meta.mjs), by the name a reader sees. Takes a row of
   polls.json or of individualPolls */
export const latestPollOf = (p) => (p ? { h: pollsterLabel(p.pollster, p.date || p.released, p.dateStart), ...(p.published ? { pub: p.published } : {}) } : null);
if (!JUR && PRIMM && TPM) {
  try {
    const tW = Date.now();
    const { fit, t0, t1 } = PRIMM, P = PM_PARTIES.length;
    const isoD = (d) => new Date(d * 86400000).toISOString().slice(0, 10), x4 = (x) => Math.round(x * 1e4) / 1e4;
    /* two places for the lines (a tenth draws them in steps), chosen so the
       page's tenth is the site's: 26.849 ships as 26.84, never 26.85 */
    const r2t = (v) => { let o = r2(v); if (r1(o) !== r1(v)) o = r2(o + (r1(v) > r1(o) ? 0.01 : -0.01)); return o; };
    /* the weeks: back from the newest poll's day to the first poll, so the
       last point is today's figure and the first sits on the first poll */
    const d0 = Math.min(...PRIMM.readings.map((r) => r.day));
    const weeks = [];
    for (let d = t1; d >= Math.max(d0, t0 + 1); d -= 7) weeks.unshift(d);
    const wd = drawsAt(fit, weeks.filter((d) => d !== t1), { seed: 20261201 });
    const drawsOf = (d) => (d === t1 ? fit.shares(t1) : wd.get(d));
    const colQ = (dr, q) => { const n = dr.length / P, o = new Float64Array(n); for (let i = 0; i < n; i++) o[i] = 100 * dr[i * P + q]; return o; };
    /* week 0 is polling day: the count itself, no band */
    const prim = Object.fromEntries(PM_PARTIES.map((k) => [k, { v: [r1(ELECTION[k] ?? 0)], lo: [r1(ELECTION[k] ?? 0)], hi: [r1(ELECTION[k] ?? 0)] }]));
    /* each week's ranking, as the primary panel ranks today (rd-panels
       levelRuns): order by share, and a party joins the group above while
       the chance that group's leader is ahead of it is under 97.5% (a
       two-sided 95% test, the chances read to two places as the site's
       pAhead is); a group of two or more is a tie, ranked from its first
       place. Stored per party in PM_PARTIES order, negative when tied. */
    const rankOf = (vals, pa) => primaryRank(vals, pa);
    const rank = [rankOf(PM_PARTIES.map((k) => ELECTION[k] ?? 0), (a, b) => ((ELECTION[PM_PARTIES[a]] ?? 0) > (ELECTION[PM_PARTIES[b]] ?? 0) ? 1 : 0))];
    for (const d of weeks) {
      const dr = drawsOf(d), n = dr.length / P, means = [];
      PM_PARTIES.forEach((k, q) => {
        const c = colQ(dr, q), m = pmMean(c);
        means.push(m);
        prim[k].v.push(r2t(m)); prim[k].lo.push(r2(pmQuant(c, 0.025))); prim[k].hi.push(r2(pmQuant(c, 0.975)));
      });
      const pa = (a, b) => { let w = 0; for (let i = 0; i < n; i++) if (dr[i * P + a] > dr[i * P + b]) w++; return r2(w / n); };
      rank.push(rankOf(means, pa));
    }
    /* Labor's two-party vote, read off the same draws as the site reads it
       (gen-data §2t, primary-model.mjs tppRead): the implied pair against
       the Coalition through the 2025 flows plus the three-cornered term,
       against One Nation through FP_ON with the table's own range (cf)
       added to the model's interval (cs) in quadrature; today from §2t */
    const vec = (o) => PM_PARTIES.map((k) => o[k] ?? 0);
    const F_IMP = vec({ alp: 1, grn: FLOW.grn, onp: FLOW.onp, oth: FLOW.oth });
    const F_ON = vec({ alp: 1, lnp: FP_ON.lnp, grn: FP_ON.grn, oth: FP_ON.oth });
    const BANDW = vec({ lnp: FP_ON_BAND.lnp, grn: FP_ON_BAND.grn, oth: FP_ON_BAND.oth });
    const linRead = (dr, f) => {
      const n = dr.length / P; let s = 0, s2 = 0;
      for (let i = 0; i < n; i++) { let t = 0; for (let q = 0; q < P; q++) t += f[q] * dr[i * P + q]; s += t; s2 += t * t; }
      const m = s / n;
      return { m: 100 * m, sd: 100 * Math.sqrt(Math.max(0, (s2 - n * m * m) / (n - 1))) };
    };
    const meanVec = (dr) => { const n = dr.length / P, m = new Array(P).fill(0); for (let i = 0; i < n; i++) for (let q = 0; q < P; q++) m[q] += dr[i * P + q] / n; return m; };
    const imp = { v: [], ci: [] }, on = { v: [], cs: [], cf: [] };
    for (const d of weeks) {
      if (d === t1) {
        imp.v.push(r2t(TPM.imp.now.v)); imp.ci.push(r2(TPM.imp.now.ci));
        on.v.push(r2t(TPM.on.now.v)); on.cs.push(r2(TPM.on.now.ci)); on.cf.push(r2(TPM.cf.get(t1)));
        continue;
      }
      const dr = drawsOf(d), a = linRead(dr, F_IMP), b = linRead(dr, F_ON), m = meanVec(dr);
      imp.v.push(r2t(a.m + FLOW_3CNR)); imp.ci.push(r2(1.96 * a.sd));
      on.v.push(r2t(b.m)); on.cs.push(r2(1.96 * b.sd)); on.cf.push(r2(100 * m.reduce((t, s, q) => t + s * BANDW[q], 0)));
    }
    /* each week's covariance of the five shares across the draws, in
       points squared (upper triangle, PM_PARTIES order), so the page can
       give the model's sampling band for a reader's own preference flows
       (dawn/flow-custom.js): a two-party read is linear in the shares, so
       its variance is f'Σf. Aligned with imp/on, last week included. */
    const cov = weeks.map((d) => {
      const dr = drawsOf(d), n = dr.length / P, m = meanVec(dr), out = [];
      for (let a = 0; a < P; a++) for (let b = a; b < P; b++) {
        let t = 0;
        for (let i = 0; i < n; i++) t += (dr[i * P + a] - m[a]) * (dr[i * P + b] - m[b]);
        out.push(+(1e4 * t / (n - 1)).toFixed(4));
      }
      return out;
    });
    /* the published pair: its own two-category fit (§2t), the same weeks
       from its first poll on */
    const pf = TPM.pub && TPM.pub.fit;
    const pub = pf ? (() => {
      const first = Math.min(...pf.obs.map((o) => o.day));
      const ws = weeks.filter((d) => d >= first);
      const pd = drawsAt(pf, ws.filter((d) => d !== t1), { seed: 20261202 });
      const out = { from: weeks.indexOf(ws[0]), v: [], lo: [], hi: [] };
      for (const d of ws) {
        if (d === t1) { out.v.push(r2t(TPM.pub.now.v)); out.lo.push(r2(TPM.pub.now.lo)); out.hi.push(r2(TPM.pub.now.hi)); continue; }
        const dr = pd.get(d), n = dr.length / 2, c = new Float64Array(n);
        for (let i = 0; i < n; i++) c[i] = 100 * dr[i * 2];
        out.v.push(r2t(pmMean(c))); out.lo.push(r2(pmQuant(c, 0.025))); out.hi.push(r2(pmQuant(c, 0.975)));
      }
      return out;
    })() : null;
    /* each poll that counts (the model reads it at its fieldwork's middle):
       printed primaries, its implied and published two-party figures, and
       what its shares are of (POLL_BASES, as the site's pollBaseOf reads) */
    const baseOf = (q, facet) => {
      if (q.pollster === "DemosAU" && q.undecided != null) return "D";
      const b = pollBases[q.pollster];
      return !b ? null : typeof b === "string" ? b : (b[facet] || b.primary);
    };
    /* m: the fieldwork's middle, or the release day for a row with no
       dateStart (a wave filed before its fieldwork dates are out), as the
       site's own rows read it. Left undefined, the hero's isoX threw on
       Resolve's TBC wave (da3bc1b2) and the page stayed blank */
    const polls = individualPolls.filter((q) => !q.noAgg && (q.p || q.alpN != null)).map((q) => {
      const o = { k: dawnKey(q), h: q.pollster, m: q.fmid || q.released, f: q.field };
      /* primaries only where the model reads them, so the dots are its polls */
      if (q.p && PRIMM.byKey.has(q.released + "|" + q.pollster)) o.p = PM_PARTIES.map((k) => (q.p[k] != null ? q.p[k] : null));
      if (q.sample != null) o.n = q.sample;
      const b1 = baseOf(q, "primary"), b2 = baseOf(q, "twopp");
      if (b1) o.b = b1;
      if (b2 && b2 !== b1) o.b2 = b2;
      if (q.alpImp != null) o.i = q.alpImp;
      if (q.alpOnImp != null) o.io = q.alpOnImp;
      if (q.alpN != null) o.t = q.alpN;
      if (q.tppAlt && q.tppAlt.alp != null) o.to = q.tppAlt.alp;
      if (q.fieldPending) o.tbc = 1;
      return o;
    });
    /* the events the site's charts mark (rd.jsx rdChartEvents: the major
       ones and two kept by hand) */
    const KEPT = ["2026-02-12", "2025-12-08"];
    /* the primaries page names the latest poll that counts in the figures it shows (owner's call, 28 Dec 2026): for all
       voters, of the polls the model reads; for a group, of the releases whose table for that group the group model
       reads, listed by release with the groups each is the latest for. A release that counts in neither, a model that
       reuses a pollster's own respondents say, is never named. */
    const byRelease = new Map();
    if (GROUP_SPAN && demographics && demographics.tabs) for (const t of [...demographics.tabs, ...(demoIncome ? [demoIncome] : [])]) for (const st of t.sets) for (const g of st.groups) {
      const p = GROUP_SPAN.last.get(st.id + "|" + g.label);
      if (p) (byRelease.get(p) || byRelease.set(p, []).get(p)).push(g.label);
    }
    const dawn = {
      v: 1, asOf: isoD(t1), updated: latest.updated, published: latest.publishedISO,
      latestPoll: latestPollOf(lastOut(PRIMM.readings.map((r) => POLLS[r.idx]))),
      latestByGroup: [...byRelease].map(([p, groups]) => ({ ...latestPollOf(p), groups })),
      election: { date: ELECTION.date, tpp: ELECTION.tpp_alp },
      /* the hero's corner note counts down to it (dawn/horizon-copy.js) */
      nextElection: { date: NEXT_ELECTION.date, announced: NEXT_ELECTION.announced },
      parties: PM_PARTIES, weeks: [ELECTION.date, ...weeks.map(isoD)], prim, rank,
      pAhead: PRIMM.pAhead,
      tpp: { imp, on, pub, cov },
      /* the site's monthly two-party lines on the implied basis, which its
         chart story is written from (rd-hero.jsx story) */
      months: {
        imp: agg2ppSynth.filter((m) => !m.election).map((m) => [m.ym, m.alp, m.ci95]),
        on: agg2ppSynthOn.filter((m) => !m.election).map((m) => [m.ym, m.a, m.ci95]),
      },
      pubOn: (alt2pp.alp_on || []).map((m) => [m.ym, m.a, m.ci95]),
      ext: {
        bt: extAgg.bt ? extAgg.bt.points.map((p) => [x4(p.x), r2(p.y)]) : null,
        kb: extAgg.bonham && extAgg.bonham.line ? extAgg.bonham.line.map((p) => [x4(p.x), r2(p.y)]) : null,
        kbsh: extAgg.bonham && extAgg.bonham.shadow ? extAgg.bonham.shadow.map((p) => [x4(p.x), r2(p.y)]) : null,
        btFeed: extAgg.bt ? extAgg.bt.feed : null, kbSite: extAgg.bonham ? extAgg.bonham.site : null,
      },
      flows: { lnp: { grn: FLOW.grn, onp: FLOW.onp, oth: FLOW.oth }, on: { lnp: FP_ON.lnp, grn: FP_ON.grn, oth: FP_ON.oth }, onBand: FP_ON_BAND, cnr: FLOW_3CNR,
        /* Coalition v One Nation, shares to the Coalition: in the flow diagram alone */
        ln: coalitionOnpFlows(ROOT).f, lnBand: coalitionOnpFlows(ROOT).band,
        /* the state elections the panel can fill its boxes with */
        presets: flowPresets(ROOT) },
      /* today's shares unrounded, so the flow diagram's totals are the
         two-party figures the chart ends on */
      nowShares: Object.fromEntries(PM_PARTIES.map((k) => [k, +PRIMM.now[k].v.toFixed(4)])),
      polls,
      events: events.filter((e) => e.major || KEPT.includes(e.date)).map((e) => ({ d: e.date, s: e.short, l: e.label, t: e.desc })),
      terms: CYCLE_DEFS.filter((c) => c.eDate).map((c) => ({ year: c.year, gov: c.gov, pm: c.pm || "", e: c.eDate, ...(c.current ? { current: 1 } : {}) }))
        .sort((a, b) => (a.e < b.e ? -1 : 1)),
      /* the pollster menu: the model's browser spec (§2m primModel), re-run
         on the ticked houses by the browser copy of the model (pm-engine.js),
         and the houses it offers (the aggregable ones, first seen first) */
      pm: primModel, pvHouses,
      /* the group menu's names; the groups themselves are a sidecar */
      groupMenu: demographics && demographics.tabs ? [...demographics.tabs, ...(demoIncome ? [demoIncome] : [])]
        .map((t) => ({ label: t.label, groups: t.sets.flatMap((st) => st.groups.map((g) => g.label)) })) : null,
    };
    /* the vote by group (§7gm, the Who-votes panel's own lines): each group's
       monthly line and its estimate for polling day, the counts where the AEC
       cut the group (states, seat types), and each poll's reading of each
       group beside the same poll's all-voters figure (the gap the group model
       reads) – a pooled release's parts left out */
    const groupsOut = demographics && demographics.tabs ? {
      order: demographics.order,
      tabs: [...demographics.tabs, ...(demoIncome ? [demoIncome] : [])].map((t) => ({ id: t.id, label: t.label,
        sets: t.sets.map((st) => ({ id: st.id, groups: st.groups.map((g) => ({ label: g.label, monthly: g.monthly || [], ranks: g.ranks || [], ranksNow: g.ranksNow || [], el: g.el || null, elRank: g.elRank || null })) })) })),
      counted: { ...((DEMO_STATE_ELECTION || {}).groups || {}), ...((DEMO_LOC_ELECTION || {}).groups || {}) },
      groups: DEMO_GROUPS,
      polls: individualPolls.filter((q) => q.grp && q.grp.v && q.grp.t && !q.grp.sp).map((q) => ({
        k: dawnKey(q), m: q.fmid, h: q.pollster, f: q.field, ...(q.sample != null ? { n: q.sample } : {}), t: q.grp.t,
        v: Object.fromEntries(q.grp.v.map((v, i) => [i, v]).filter(([, v]) => v)),
      })),
    } : null;
    /* the past terms (the vote history, §8v) and their polls as the site
       draws them (rd-panels vhScatter): exit polls, counts and the modelled
       YouGov wave left out, a base that kept undecided voters put on a
       decided basis, others as what the drawn parties leave */
    const histPolls = {};
    for (const t of voteHistory.terms) {
      const drawn = t.lanes.filter((k) => k !== "oth" && k !== "tpp");
      const rows = [];
      for (const r of (cycleSource[t.year] && cycleSource[t.year].polls) || []) {
        if (r.firm === "Election" || /exit/i.test(r.firm || "") || r.firm === "YouGov MRP" || r.seatsOnly) continue;
        const x = dx(r.date);
        if (x <= t.a || x > t.b) continue;
        const u = r.undShown, kk = u && u.label === "included" && u.v > 0 ? 100 / (100 - u.v) : 1, v = {};
        for (const k of drawn) v[k] = r[k] != null ? r[k] * kk : null;
        v.oth = drawn.every((k) => v[k] != null) ? 100 - drawn.reduce((a, k) => a + v[k], 0) : null;
        rows.push([r.date, r.firm || "", r.dateApprox ? 1 : 0, ...PM_PARTIES.map((k) => (v[k] != null ? r1(v[k]) : null)), r.imp_alp != null ? r1(r.imp_alp) : null]);
      }
      histPolls[t.year] = rows;
    }
    writeAtomic(DAWN_ASSET, steady(dawn));
    writeAtomic(DAWN_HIST_ASSET, steady({ terms: voteHistory.terms, rms: voteHistory.rms, polls: histPolls }));
    writeAtomic(DAWN_GROUPS_ASSET, steady(groupsOut));
    /* the polls page (the site's All polls, redrawn): every poll this term
       with the direction-only and issues-only waves, newest first, each as
       printed, with what each facet reads off it – primaries, two-party
       figures and their leans, leaders, direction, issues, the vote by
       group – and the confidence releases apart; beside each poll the
       model's figures for the week of its fieldwork's middle. The effective
       sample's tag (TBC, missing, estimated, n/a) and the undecided cell
       follow the site's own rules (d1a1d215 rdEffTbc/rdEffMissing/
       rdEffEstimate, undecidedCellOf), read at build time. */
    const dayOfIso = (iso) => Math.floor(Date.parse(iso + "T00:00:00Z") / 86400000);
    const nearW = (iso) => { const d = dayOfIso(iso); let bi = 0, bd = 1e9; weeks.forEach((w, i) => { const g = Math.abs(w - d); if (g < bd) { bd = g; bi = i; } }); return bi + 1; };
    const effPool = individualPolls.concat(issuesOnlyPolls || []);
    const nowMs = Date.parse(isoD(t1) + "T12:00:00Z") + 2 * 86400000;
    const APPROX_EFF = new Set(["Roy Morgan", "Spectre Strategy", "Resolve", "EMRS (Tas)"]);
    /* RedBridge is not an APC member: it still reads "TBC" for the three weeks
       after release, but once they pass a wave without a statement is
       "unreported", never "missing" (user calls 2026-12-08, and
       2026-12-29 for the word) */
    const NOT_APC = /^RedBridge/;
    const effTag = (q) => {
      if (q.conf || q.sampleEff != null) return null;
      if (/ \(MRP\)$/.test(q.pollster || "")) return "n/a";
      if (q.published) {
        const age = nowMs - Date.parse(q.published.slice(0, 10)), rel = Date.parse(q.released);
        if (age < 21 * 86400000 && effPool.some((o) => o.pollster === q.pollster && o.sampleEff != null && o.released < q.released && Date.parse(o.released) >= rel - 90 * 86400000)) return "TBC";
        if (age >= 21 * 86400000 && !NOT_APC.test(q.pollster || "") && effPool.some((o) => o.pollster === q.pollster && o.sampleEff != null && Math.abs(Date.parse(o.released) - rel) < 120 * 86400000)) return "missing";
      }
      if (q.sample && APPROX_EFF.has(q.pollster)) return "~" + Math.round(q.sample / HL_DEFF / 10) * 10;
      return null;
    };
    const undPending = (q) => {
      if (q.conf || baseOf(q, "primary") === "F" || !q.published) return false;
      // YouGov's APC statement is the pending share's source: once it has
      // landed, no printed share means unreported, not still to come.
      if (q.pollster === "YouGov" && q.methodUrl) return false;
      if (nowMs - Date.parse(q.published.slice(0, 10)) >= 21 * 86400000) return false;
      return effPool.some((o) => o.pollster === q.pollster && o.released < q.released && Date.parse(o.released) >= Date.parse(q.released) - 90 * 86400000
        && (typeof o.undIn === "number" || typeof o.undecidedLeaner === "number" || typeof o.undecided === "number"));
    };
    const pooledUnd = (q) => {
      if (q.pollster !== "Newspoll (pooled)" || q.mid == null || !q.sample) return null;
      const start = new Date(2 * q.mid - Date.parse(q.released)).toISOString().slice(0, 10);
      const cons = D.polls.filter((p) => p.pollster === "Newspoll" && p.date >= start && p.date <= q.released);
      const n = cons.reduce((sum, p) => sum + (p.sample || 0), 0);
      if (!cons.length || n !== q.sample || cons.some((p) => p.sample == null || p.undecidedLeaner == null)) return null;
      const v = cons.reduce((sum, p) => sum + p.sample * p.undecidedLeaner, 0) / n;
      return { v, or: [Math.round(v - 0.5), Math.round(v + 0.5)], inferred: true, label: "excluded" };
    };
    const undCell = (q) => {
      const base = baseOf(q, "primary");
      if (base === "F") return { v: 0, label: "not allowed" };
      const inferred = pooledUnd(q);
      if (inferred) return inferred;
      const v = typeof q.undIn === "number" ? q.undIn : q.undecidedLeaner != null ? q.undecidedLeaner : q.undecidedBasis === "soft" ? null : q.undecided;
      if (v == null) return undPending(q) ? { label: "TBC" } : ["DemosAU (MRP)", "Newspoll (pooled)"].includes(q.pollster) && base === "D+L" ? { v: null, label: "excluded" } : null;
      const inc = base === "A" || typeof q.undIn === "number";
      return { v: Math.round(v * 2) / 2, label: inc ? "included" : "excluded" };
    };
    const R1o = (o) => (o ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "number" ? r1(v) : v])) : o);
    const ydOf = (q) => {
      if (!q.yd) return null;
      const o = {};
      for (const k of ["imp", "onimp", "lnp", "onp"]) if (q.yd[k] && q.yd[k].v != null) o[k] = [r2(q.yd[k].v), q.yd[k].he != null ? r2(q.yd[k].he) : null];
      return Object.keys(o).length ? o : null;
    };
    const trim = (q) => {
      const o = { k: dawnKey(q), h: q.pollster, f: q.field, d: q.released, m: q.fmid || q.released };
      if (q.mid != null) o.fieldStart = new Date(2 * q.mid - Date.parse(q.released)).toISOString().slice(0, 10);
      if (q.client) o.c = q.client;
      if (q.outlet) o.o = q.outlet;   // who published it, where that is not the client
      if (q.noClient != null) o.nc = q.noClient ? 1 : 0;   // no client, or none recorded: this term's voting polls alone say
      if (q.pollster === "Morning Consult") o.nc = 1;   // its leader ratings come from its own daily survey (the primer in data/poll-eras.json)
      if (q.published) o.pub = q.published;
      if (q.publisherPerson) o.pubBy = q.publisherPerson;
      if (q.sample != null) o.n = q.sample;
      if (q.sample != null && SAMPLE_NOT_STATED.has(q.released + "|" + q.pollster)) o.ns = 1;
      if (q.sampleEff != null) o.se = q.sampleEff;
      const words = noteNow("vote", q.pollster, q.released);   // in a reader's words; sampleEffNote is our own working note
      if (words?.figures || q.historyNote) o.historyNote = words?.figures || q.historyNote;
      if (words?.source) o.sourceNote = words.source;
      if (q.period) o.period = q.period;
      if (q.studyKey) o.studyKey = q.studyKey;
      if (q.sampleBases) o.sampleBases = q.sampleBases;
      const et = effTag(q); if (et) o.eb = et;
      const b1 = baseOf(q, "primary"), b2 = baseOf(q, "twopp");
      if (b1) o.b = b1;
      if (b2 && b2 !== b1) o.b2 = b2;
      if (q.p && Object.keys(q.p).length) o.p = q.p;
      const u = undCell(q); if (u) o.u = u;
      if (q.alpImp != null) o.i = q.alpImp;
      if (q.tppFlowYear != null) o.flowYear = q.tppFlowYear;
      if (q.alpOnImp != null) o.io = q.alpOnImp;
      if (q.alpN != null) o.t = q.alpN;
      // a 2PP printed with undecided kept in (Essential's "2PP+"): the raw pair, so the
      // ledger can say the published 2PP is that pair rebased, undecided split proportionally
      if (q.alp != null && q.lnp != null && q.alp + q.lnp < 99.5) o.tr = [q.alp, q.lnp];
      if (q.tppAlt && q.tppAlt.alp != null) o.to = q.tppAlt.alp;
      const yd = ydOf(q); if (yd) o.yd = yd;
      const fl = askedFlows(q); if (fl) o.fl = fl;
      if (q.seats) o.seats = q.seats;
      if (q.appr && (q.appr.alb || q.appr.taylor || q.appr.hanson || q.appr.albNet != null || q.appr.taylorNet != null || q.appr.hansonNet != null || q.appr.alt)) o.ap = {
        alb: q.appr.alb || null, taylor: q.appr.taylor || null, hanson: q.appr.hanson || null,
        nets: { alb: q.appr.albNet ?? null, taylor: q.appr.taylorNet ?? null, hanson: q.appr.hansonNet ?? null },
        oppName: q.appr.oppName || null,
        ...(q.appr.alt ? { alt: q.appr.alt } : {}), mb: q.appr.metricBy || null };
      if (q.ppm) o.ppm = q.ppm;
      if (q.ppmSets) o.ppms = q.ppmSets;
      if (q.dir) o.dir = { right: q.dir.right, wrong: q.dir.wrong, unsure: q.dir.unsure, net: q.dir.net, ...(q.dir.chg ? { chg: q.dir.chg, ref: q.dir.ref } : {}), ...(q.dir.bg ? { bg: q.dir.bg } : {}) };
      if (q.iss) {
        o.iss = {};
        for (const key of ["own", "bp", "sal", "first", "conc", "ownRows", "ownOptions", "leaderRows", "leaderOptions", "q", "ownQ", "leaderQ", "salQ", "firstQ", "salMeasure", "firstMeasure", "sourceQuestionPolicy", "links", "batteries", "date", "period", "id", "family", "firm", "notes"])
          if (q.iss[key] != null) o.iss[key] = q.iss[key];
        if (q.iss.top != null) o.iss.top = q.iss.top;
      }
      for (const key of ["cons", "consBasis", "consLoose", "consNot", "consNever"]) {
        if (q[key]) o[key] = q[key];
      }
      if (q.grp) o.grp = { d: q.grp.d || {}, v: (q.grp.v || []).map((v) => (v ? v.map((x) => (x == null ? null : r1(x))) : null)), ...(q.grp.n ? { n: q.grp.n } : {}), ...(q.grp.t ? { t: q.grp.t } : {}), ...(q.grp.gn ? { gn: q.grp.gn } : {}), ...(q.grp.ge ? { ge: q.grp.ge } : {}), ...(q.grp.sample != null ? { sample: q.grp.sample } : {}), ...(q.grp.sampleEff != null ? { sampleEff: q.grp.sampleEff } : {}), ...(q.grp.r ? { r: q.grp.r } : {}), ...(q.grp.note ? { note: q.grp.note } : {}), ...(q.grp.src ? { src: q.grp.src } : {}), ...(q.grp.ar ? { ar: q.grp.ar } : {}), ...(q.grp.sg ? { sg: q.grp.sg } : {}) };
      if (q.dem) o.dem = q.dem;
      if (q.links && q.links.length) o.links = q.links.map((l) => ({ k: l.k, t: l.t, href: l.href, ...(l.pending ? { pending: 1 } : {}), ...(l.title ? { title: l.title } : {}) }));
      else if (q.url) o.links = [{ k: "release", t: "The release", href: q.url }];
      if (q.iss?.links?.length) {
        o.links = [...(o.links || [])];
        for (const l of q.iss.links) if (!o.links.some((x) => x.href === l.href)) o.links.push(l);   // the poll's own words for a page win
      }
      if (q.noAgg) o.na = q.noAggWhy || "It does not count towards the aggregates.";
      if (q.fieldPending) o.tbc = 1;
      if (q.chg && q.chg.d) o.chg = q.chg;
      if (q.p && q.fmid >= ELECTION.date && q.fmid <= isoD(t1)) { const w = nearW(q.fmid); o.mw = PM_PARTIES.map((k) => r1(prim[k].v[w])); }
      return o;
    };
    const seen = new Set(), all = [];
    for (const q of individualPolls.concat(directionOnlyPolls || [], issuesOnlyPolls || [])) { const k = dawnKey(q); if (seen.has(k)) continue; seen.add(k); all.push(trim(q)); }
    all.sort((x, y) => (x.d === y.d ? (x.h < y.h ? -1 : 1) : x.d < y.d ? 1 : -1));
    const confRel = (confidenceOnlyPolls || []).map((q) => {
      const wave = CONF_FILE[q.conf.k].rows.find((r) => r.date === q.released);
      return { k: dawnKey(q) + "-" + q.conf.k, h: q.pollster, f: q.field, d: q.released, m: q.fmid || q.released,
        fieldEnd: wave.fwEnd || wave.fwm || null, ...(q.client ? { c: q.client } : {}), ...(q.outlet ? { o: q.outlet } : {}),
        ...(q.published ? { pub: q.published } : {}), ...(q.sample != null ? { n: q.sample } : {}), ...(baseOf(q, "primary") ? { b: baseOf(q, "primary") } : {}),
        conf: { k: q.conf.k, lab: q.conf.lab, v: q.conf.v, chg: q.conf.chg != null ? q.conf.chg : q.conf.chgCalc != null ? q.conf.chgCalc : null, vs: q.conf.vs },
        ...(q.links ? { links: q.links.map((l) => ({ k: l.k, t: l.t, href: l.href })) } : {}) };
    }).sort((x, y) => (x.d === y.d ? (x.h < y.h ? -1 : 1) : x.d < y.d ? 1 : -1));
    const pollMethods = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "poll-methods.json"), "utf8"));
    const pollsPage = { polls: all, conf: confRel, groups: DEMO_GROUPS, kappa: primModel ? primModel.kappa : {}, deff: HL_DEFF, asOf: isoD(t1), methods: pollMethods.houses, methodWaves: pollMethods.waves || {} };
    writeAtomic(DAWN_POLLS_ASSET, steady(pollsPage));
    console.log(`dawn: ${weeks.length} weeks, ${polls.length} polls in ${((Date.now() - tW) / 1000).toFixed(1)}s`);
  } catch (e) {
    throw new Error("Dawn front-page and poll data failed: " + (e && e.message ? e.message : e));
  }
}
/* The leadership ratings page (/dawn/leadership-ratings/): the leader model's
   (§4m) net approval, week by week this term, one line per leader in an
   office. The weeks run back from the model's newest day to polling day; a
   week belongs to a leader from their first reading (Albanese's line runs
   on from last term, so his starts at the election). Each week's figures
   come from one set of draws a leader, so a change since a leader's start
   has its own interval; the last week is the site's figure for today
   (leaderNow). Past terms are the site's monthly lines (leaderModel), and
   the dots every approval or satisfaction reading the lines are fitted to
   (favourability and other scales set no level, so they are not drawn). */
const DAWN_LEAD_ASSET = path.join(OUT_DIR, "dawn-leaders.json");
if (!JUR && LDM && leaderModel) {
  try {
    const isoD = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
    const dayN = (iso) => Math.floor(Date.parse(iso.slice(0, 10) + "T00:00:00Z") / 86400000);
    const t1 = LDM.t1, eDay = dayN(ELECTION.date);
    const weeks = [];
    for (let d = t1; d > eDay; d -= 7) weeks.unshift(d);
    weeks.unshift(eDay);
    const W = weeks.length, r2t = (v) => { let o = r2(v); if (r1(o) !== r1(v)) o = r2(o + (r1(v) > r1(o) ? 0.01 : -0.01)); return o; };
    const q = (a, p) => { const s = Float64Array.from(a).sort(); const i = (s.length - 1) * p, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };
    const avg = (a) => { let t = 0; for (const v of a) t += v; return t / a.length; };
    const quantOf = q;
    const NOWKEY = { Albanese: "alb_net", Taylor: "taylor_net", Hanson: "hanson_net" };
    const cur = LDM.rSeries.filter(({ S }) => S.to > ELECTION.date && S.t1 >= eDay);
    const NOWFAV = { Albanese: "alb_fav", Taylor: "taylor_fav", Hanson: "hanson_fav" };
    const series = cur.map(({ S, fc }, k) => {
      const running = S.outDays.includes(t1);
      const idx = weeks.map((d, i) => i).filter((i) => weeks[i] >= S.t0 && weeks[i] <= S.t1 && isoD(weeks[i]) < S.to);
      /* favourability is the same draws read through the favourability pollsters' average (the series' fc) */
      const reads = ldDrawReads(S, LDM.stR, idx.map((i) => weeks[i]), { net: null, ...(fc ? { fav: fc.v } : {}) }, { nDraw: 2000, seed: 20261201 + k });
      const pts100 = (list) => list.map((a) => a.map((x) => 100 * x));
      const dr = pts100(reads.net);
      const out = { id: S.id, role: S.role, person: S.person, party: S.party, from: S.from, ...(S.to < "2099" ? { to: S.to } : {}), i0: idx[0], v: [], lo: [], hi: [] };
      idx.forEach((i, j) => {
        const now = running && weeks[i] === t1 ? leaderNow[NOWKEY[S.person]] : null;
        out.v.push(r2t(now ? now.v : avg(dr[j]))); out.lo.push(r2(now ? now.lo : q(dr[j], 0.025))); out.hi.push(r2(now ? now.hi : q(dr[j], 0.975)));
      });
      /* the change since the leader's first week, from the same draws */
      const last = dr[dr.length - 1], diff = last.map((x, i) => x - dr[0][i]);
      out.since = { chg: r1(r1(out.v[out.v.length - 1]) - r1(out.v[0])), lo: r1(q(diff, 0.025)), hi: r1(q(diff, 0.975)) };
      const dsd = Math.sqrt(avg(diff.map((x) => x * x)) - avg(diff) ** 2);
      /* the published sides of each question are separate views of the same fitted trend family */
      const partNames = (metric, names) => Object.fromEntries(names.map(([name, rawField], n) => {
        const q = LDM.part(S, metric, rawField, "now");
        if (!q) return [name, null];
        /* like the net line, a running leader's side reads to the latest poll
           day – unless nobody has printed that side for half a year */
        const to = running && t1 - q.t1 <= 183 ? t1 : q.t1;
        const qs = idx.filter(i => weeks[i] >= q.t0 && weeks[i] <= to && isoD(weeks[i]) < S.to);
        if (!qs.length) return [name, null];
        const m = ldMoments(q, LDM.stS, qs.map(i => weeks[i])).main;
        const part = { i0: qs[0], v: m.map(x => r2t(x.m * 100)), lo: m.map(x => r2((x.m - 1.96 * x.sd) * 100)), hi: m.map(x => r2((x.m + 1.96 * x.sd) * 100)) };
        /* the change since the side's own first week, from the same fit's draws: its view's head rule */
        const ends = ldDrawReads(q, LDM.stS, [weeks[qs[0]], weeks[qs[qs.length - 1]]], { main: null }, { nDraw: 2000, seed: 20261129 + 10 * k + 2 * n + (metric === "fav") }).main;
        const diff = ends[1].map((x, i) => 100 * (x - ends[0][i]));
        part.since = { chg: r1(r1(part.v[part.v.length - 1]) - r1(part.v[0])), lo: r1(quantOf(diff, 0.025)), hi: r1(quantOf(diff, 0.975)) };
        return [name, part];
      }));
      out.parts = partNames("approval", [["approval", "app"], ["disapproval", "dis"]]);
      const favBySide = partNames("fav", [["favourability", "app"], ["unfavourability", "dis"]]);
      /* its line starts with the first favourability question about this leader */
      let fav = null;
      const fj = fc ? idx.map((i, j) => j).filter((j) => weeks[idx[j]] >= fc.from) : [];
      if (fj.length > 1) {
        const fd = pts100(reads.fav);
        fav = { id: S.id, role: S.role, person: S.person, party: S.party, from: S.from, ...(S.to < "2099" ? { to: S.to } : {}), i0: idx[fj[0]], v: [], lo: [], hi: [] };
        for (const j of fj) {
          const now = running && weeks[idx[j]] === t1 ? leaderNow[NOWFAV[S.person]] : null;
          fav.v.push(r2t(now ? now.v : avg(fd[j]))); fav.lo.push(r2(now ? now.lo : q(fd[j], 0.025))); fav.hi.push(r2(now ? now.hi : q(fd[j], 0.975)));
        }
        const f0 = fd[fj[0]], diff = fd[fj[fj.length - 1]].map((x, i) => x - f0[i]);
        fav.since = { chg: r1(r1(fav.v[fav.v.length - 1]) - r1(fav.v[0])), lo: r1(q(diff, 0.025)), hi: r1(q(diff, 0.975)) };
        fav.parts = favBySide;
      }
      return { out, dr, idx, fav, dsd };
    });
    const favSeries = series.map((s) => s.fav).filter(Boolean);
    /* each week's ranking, the primaries' rule: a leader joins the group above
       while the chance that group's first is ahead of them is under 97.5%.
       offices: the prime minister, the opposition leader, One Nation's leader */
    const OFF = ["pm", "opp", "han"];
    const holder = (role, i) => series.findIndex((s) => s.out.role === role && s.idx.includes(i));
    const rank = weeks.map((d, i) => {
      const have = OFF.map((role, o) => ({ o, s: holder(role, i) })).filter((h) => h.s >= 0)
        .map((h) => { const X = series[h.s], j = X.idx.indexOf(i); return { ...h, m: X.out.v[j], d: X.dr[j] }; })
        .sort((a, b) => b.m - a.m);
      const runs = [];
      for (const h of have) {
        const run = runs[runs.length - 1];
        if (run) { const top = run[0]; let w = 0; for (let n = 0; n < h.d.length; n++) if (top.d[n] > h.d[n]) w++; if (r2(w / h.d.length) < 0.975) { run.push(h); continue; } }
        runs.push([h]);
      }
      const out = [0, 0, 0]; let pos = 1;
      for (const run of runs) { for (const h of run) out[h.o] = run.length > 1 ? -pos : pos; pos += run.length; }
      return out;
    });
    /* the dots */
    const onPage = new Map(individualPolls.concat(directionOnlyPolls || [], issuesOnlyPolls || []).map((x) => [dawnKey(x), x]));
    /* the last out of these poll rows, by their keys: the poll the page names as its latest (owner's calls, 28 Dec 2026) */
    const lastOnPage = (keys) => lastOut(keys.map((k) => onPage.get(k)).filter(Boolean).map((x) => ({ ...x, date: x.released })));
    const polls = [], past = [];
    const people = [], pIx = (S) => { const key = S.person + "|" + S.party + "|" + S.role; let i = people.findIndex((p) => p.key === key); if (i < 0) { i = people.length; people.push({ key, person: S.person, party: S.party, role: S.role }); } return i; };
    const favPolls = [], favPast = [];
    for (const { S } of LDM.rSeries) for (const o of S.obs) {
      const r = o.raw, isFav = r.metric === "fav";
      if (!isFav && (r.metric !== "approval" || r.format)) continue;
      const house = r.house.replace(" (likeability)", "");
      if (r.date < ELECTION.date) { (isFav ? favPast : past).push([isoD(o.t), house, pIx(S), r.net, r.sR ?? r.R, r.sW ?? r.W]); continue; }
      const P = POLL_BY_KEY.get(r.date + "|" + house), key = dawnKey({ pollster: house, released: r.date });
      const at = (isFav ? favSeries : series.map((s) => s.out)).findIndex((s) => s.id === S.id);
      if (at < 0) continue;
      (isFav ? favPolls : polls).push({ ...(onPage.has(key) ? { k: key } : {}), h: house, m: isoD(o.t), f: onPage.has(key) ? onPage.get(key).field : null, ...(P && P.sample != null ? { n: P.sample } : {}),
        s: at, net: r.net,
        ...(r.R != null ? { [isFav ? "favourability" : "approval"]: r.R } : {}),
        ...(r.W != null ? { [isFav ? "unfavourability" : "disapproval"]: r.W } : {}) });
    }
    /* the same lines among one group of voters (data-step/leader-groups.mjs), read by the page when its menu first opens */
    const groupPoll = (r) => { const names = r.house === "Newspoll" ? ["Newspoll (pooled)", "Newspoll"] : [r.house]; return names.map((h) => dawnKey({ pollster: h, released: r.date })).find((k) => onPage.has(k)); };
    const groups = leaderGroupLines(weeks, series, { r1, r2 }).map(({ set, group, rank, lines }) => {
      const dots = [], asked = lines.flatMap((l) => l.rs), P = lastOnPage(asked.map(groupPoll));
      lines.forEach((l, s) => { for (const r of l.rs) { const k = groupPoll(r), on = k && onPage.get(k);
        dots.push({ ...(k ? { k } : {}), h: on ? latestPollOf(on).h : r.house, m: isoD(r.day), f: on ? on.field : null, s, net: r1(r.net) }); } });
      /* the term before, where two pollsters asked: month by month, on the all-voters line's own months */
      const before = LEADER_GROUPS_LAST[group], x = (d) => r2(dx(isoD(d)));
      const last = before && { firstX: Math.floor(dx(before.map((l) => l.S.from).sort()[0]) * 1e4) / 1e4,
        history: before.map(({ S, months }) => ({ id: S.id, role: S.role, person: S.person, party: S.party, from: S.from, ...(S.to < "2099" ? { to: S.to } : {}), m: months.map((m) => [x(m.d), r1(m.v), r1(m.ci)]) })),
        past: before.flatMap(({ S, rs }) => rs.map((r) => { const pooled = r.house === "Newspoll"; return [isoD(r.day), pooled ? pollsterLabel("Newspoll (pooled)", r.date, r.dateStart) : r.house, pIx(S), r1(r.net), null, null, ...(pooled ? [fwLabel(r.dateStart, r.date) + " " + r.date.slice(0, 4)] : [])]; })).sort((a, b) => (a[0] < b[0] ? -1 : 1)) };
      return { set, group, rank, latestPoll: P ? latestPollOf(P) : { h: asked.reduce((a, b) => (b.date > a.date ? b : a)).house }, ...(last ? { last } : {}),
        series: lines.map((l) => { const { id, role, person, party, from, to } = series[l.s].out; return { id, role, person, party, from, ...(to ? { to } : {}), i0: l.i0, v: l.v, lo: l.lo, hi: l.hi, since: l.since, gap: l.gap }; }), polls: dots };
    });
    /* only a poll whose ratings the model reads: Roy Morgan's SMS polls ask too, and count in nothing */
    const newest = lastOnPage(cur.flatMap(({ S }) => S.obs.filter((o) => o.raw.date >= ELECTION.date).map((o) => dawnKey({ pollster: o.raw.house.replace(" (likeability)", ""), released: o.raw.date }))));
    const yearOfDate = d => {
      const iso = isoD(d), y = +iso.slice(0, 4);
      return y + (Date.parse(iso + "T00:00:00Z") - Date.parse(y + "-01-01T00:00:00Z")) / (Date.parse((y + 1) + "-01-01T00:00:00Z") - Date.parse(y + "-01-01T00:00:00Z"));
    };
    const partHistory = (metric, names) => {
      const history = [];
      for (const S of LDM.rSeries.map(x => x.S)) {
        if (!S.obs.some(o => o.raw.metric === metric)) continue;
        const parts = {};
        for (const [name, field] of names) {
          const q = LDM.part(S, metric, field, "past"); if (!q) continue;
          /* from the side's first reading to its last, and only the months
             with a reading near: a long hole in the splits breaks the line */
          const days = LDM.monthDays(q.t0, Math.min(q.t1, eDay), []).filter(d => d < eDay && q.obs.some(o => Math.abs(o.t - d) <= 100));
          if (!days.length) continue;
          const mm = ldMoments(q, LDM.stS, days).main;
          parts[name] = days.map((d, i) => [yearOfDate(d), r2t(mm[i].m * 100), r2(mm[i].sd * 196)]);
        }
        if (Object.keys(parts).length) history.push({ id: S.id, role: S.role, person: S.person, party: S.party, from: S.from, ...(S.to ? { to: S.to } : {}), parts });
      }
      return history;
    };
    const approvalHistory = partHistory("approval", [["approval", "app"], ["disapproval", "dis"]]);
    const history = leaderModel.ratings.filter((s) => s.from < ELECTION.date).map((s) => ({ id: s.id, role: s.role, person: s.person, party: s.party, from: s.from, ...(s.to ? { to: s.to } : {}),
      m: s.m.filter((m) => m[0] < dx(ELECTION.date)).map((m) => m.slice(0, 3)),
      parts: approvalHistory.find(p => p.id === s.id)?.parts || {},
    })).filter((s) => s.m.length);
    const firstX = Math.min(...history.map((s) => s.m[0][0]));
    const favourHistory = partHistory("fav", [["favourability", "app"], ["unfavourability", "dis"]]);
    const favHistory = leaderModel.ratings.filter((s) => s.from < ELECTION.date).map((s) => ({ id: s.id, role: s.role, person: s.person, party: s.party, from: s.from, ...(s.to ? { to: s.to } : {}),
      m: s.m.filter((m) => m[0] < dx(ELECTION.date) && m.length > 3).map((m) => [m[0], m[3], m[4]]),
      parts: favourHistory.find(p => p.id === s.id)?.parts || {},
    })).filter((s) => s.m.length);
    const favFirstX = Math.min(...favHistory.map((s) => s.m[0][0]));
    const byDay = (a, b) => (a[0] < b[0] ? -1 : 1);
    /* preferred prime minister, the model's basis (§4m): the PM's share of those who chose one of the
       two, a line a pairing. Questions that offer "Neither" lean the line but are not drawn */
    const shr = (z) => 100 / (1 + Math.exp(-z));
    /* a pairing ends when either of its two leaves office (each reading carries that day) */
    const endOf = (S) => S.obs[0].raw.to || "2099-01-01";
    const pairs = LDM.pSeries.filter(({ S }) => endOf(S) > ELECTION.date && S.t1 >= eDay).map(({ S }) => {
      const running = S.outDays.includes(t1);
      const idx = weeks.map((d, i) => i).filter((i) => weeks[i] >= S.t0 && weeks[i] <= S.t1 && isoD(weeks[i]) < endOf(S));
      const mm = ldMoments(S, LDM.stP, idx.map((i) => weeks[i])).main;
      const key = S.contest === "alb-han" ? "hanson" : "taylor";
      const out = { contest: S.contest, pm: S.pm, opp: S.opp, pmParty: S.pmParty, oppParty: S.oppParty, ...(endOf(S) < "2099" ? { to: endOf(S) } : {}), i0: idx[0], v: [], lo: [], hi: [] };
      idx.forEach((i, j) => {
        const now = running && weeks[i] === t1 && LDM.pnow[key] ? LDM.pnow[key].share : null;
        out.v.push(r2t(now ? now.v : shr(mm[j].m)));
        out.lo.push(r2(now ? now.v - now.ci95 : shr(mm[j].m - 1.96 * mm[j].sd))); out.hi.push(r2(now ? now.v + now.ci95 : shr(mm[j].m + 1.96 * mm[j].sd)));
      });
      if (running && LDM.pnow[key]) { const L = LDM.pnow[key].lead; out.lead = { v: L.v, lo: L.lo, hi: L.hi }; }
      return out;
    });
    /* the pairings among one group of voters, for the groups that both of today's rivals' questions cover */
    const byGroup = ppmGroupLines(weeks, pairs, { r2 });
    for (const g of groups) {
      const lines = byGroup.get(g.group); if (!lines) continue;
      g.ppm = { series: lines.map(({ s, i0, v, lo, hi }) => { const { contest, pm, opp, pmParty, oppParty, to } = pairs[s]; return { contest, pm, opp, pmParty, oppParty, ...(to ? { to } : {}), i0, v, lo, hi }; }),
        polls: lines.flatMap((l, s) => l.rs.map((r) => { const k = groupPoll(r), on = k && onPage.get(k);
          return { ...(k ? { k } : {}), h: on ? latestPollOf(on).h : r.house, m: isoD(r.day), f: on ? on.field : null, s, v: r1(50 + r.net / 2), ...(r.a != null ? { a: r.a, b: r.b } : {}) }; })) };
    }
    writeAtomic(path.join(OUT_DIR, "dawn-leader-groups.json"), steady({ v: 1, asOf: isoD(t1), groups }));
    const ppmPolls = [], ppmPast = [];
    for (const { S } of LDM.pSeries) for (const o of S.obs) {
      const r = o.raw; if (r.kind === "neither" || !(r.a + r.b > 0)) continue;
      const house = r.house.replace(" (2PMP)", ""), v = r1((100 * r.a) / (r.a + r.b));
      if (r.date < ELECTION.date) { if (S.contest === "pm-opp") ppmPast.push([isoD(o.t), house, v, S.pm, S.pmParty, S.opp, S.oppParty]); continue; }
      const at = pairs.findIndex((p) => p.contest === S.contest && p.opp === S.opp);
      if (at < 0) continue;
      const P = POLL_BY_KEY.get(r.date + "|" + house), key = dawnKey({ pollster: house, released: r.date });
      ppmPolls.push({ ...(onPage.has(key) ? { k: key } : {}), h: house, m: isoD(o.t), f: onPage.has(key) ? onPage.get(key).field : null, ...(P && P.sample != null ? { n: P.sample } : {}),
        s: at, v, a: r.a, b: r.b, ...(r.kind === "2pmp" ? { forced: 1 } : {}) });
    }
    const ppmHistory = leaderModel.ppm.filter((s) => s.contest === "pm-opp").map((s) => ({ pm: s.pm, opp: s.opp, pmParty: s.pmParty, oppParty: s.oppParty,
      m: s.m.filter((m) => m[0] < dx(ELECTION.date)).map((m) => [m[0], r1(50 + m[1] / 2), r1(50 + m[2] / 2), r1(50 + m[3] / 2)]) })).filter((s) => s.m.length);
    /* "All" opens at the first preferred-PM line: a reading with no neighbour would open it on decades of nothing */
    const ppmFirstX = Math.min(...ppmHistory.flatMap((s) => s.m.filter((p, i) => [s.m[i - 1], s.m[i + 1]].some((q) => q && Math.abs(q[0] - p[0]) <= 0.52)).map((p) => p[0])));
    writeAtomic(DAWN_LEAD_ASSET, steady({
      v: 1, asOf: isoD(t1), latestPoll: latestPollOf(newest),
      election: { date: ELECTION.date }, weeks: weeks.map(isoD), series: series.map((s) => s.out), rank,
      polls, history, people: people.map(({ key, ...p }) => p), past: past.sort(byDay), firstX: Math.floor(firstX * 100) / 100,
      ppm: { series: pairs, polls: ppmPolls, history: ppmHistory, past: ppmPast.sort(byDay), firstX: Math.floor(ppmFirstX * 100) / 100 },
      fav: { series: favSeries, polls: favPolls, history: favHistory, past: favPast.sort(byDay), firstX: Math.floor(favFirstX * 100) / 100 },
      terms: CYCLE_DEFS.filter((c) => c.eDate).map((c) => ({ year: c.year, gov: c.gov, pm: c.pm || "", e: c.eDate, ...(c.current ? { current: 1 } : {}) }))
        .sort((a, b) => (a.e < b.e ? -1 : 1)),
      events: events.filter((e) => e.major || ["2026-02-12", "2025-12-08"].includes(e.date)).map((e) => ({ d: e.date, s: e.short, l: e.label, t: e.desc })),
    }));
    console.log(`dawn leaders: ${byGroup.size} groups with preferred PM; ${series.length} leaders this term over ${W} weeks, ${history.length} past runs, ${polls.length} + ${past.length} readings; favourability ${favSeries.length} lines from ${Math.floor(favFirstX)}, ${favPolls.length} + ${favPast.length}; preferred PM ${pairs.length} pairings, ${ppmPolls.length} + ${ppmPast.length}`);
  } catch (e) {
    throw new Error("Dawn leadership data failed: " + (e && e.message ? e.message : e));
  }
}
/* The mood page (/dawn/mood/): the national-direction model (§5m) week by
   week since the election, its monthly months before that, and the trust
   model's monthly line (§5t) with every survey on the line's terms. The
   weeks come from a second run of the direction model over the same
   readings, so the draws behind the site's printed figures stay as they
   are; the last week is the site's figure for today (directionNow). */
const DAWN_MOOD_ASSET = path.join(OUT_DIR, "dawn-mood.json");
if (!JUR && DIRM && trustGov && trustGov.model && lifeSat && lifeSat.model) {
  try {
    const t1 = DIR_DAY(LATEST_ISO), eDay = DIR_DAY(ELECTION.date);
    const weeks = [];
    for (let d = t1; d > eDay; d -= 7) weeks.unshift(d);
    weeks.unshift(eDay);
    const wf = fitDirection(DIRM.readings, { t1, days: weeks, jumps: new Set(DIR_JUMPS.map(DIR_DAY)), nDraw: +(process.env.DIR_NDRAW || 2000) });
    const r2t = (v) => { let o = r2(v); if (r1(o) !== r1(v)) o = r2(o + (r1(v) > r1(o) ? 0.01 : -0.01)); return o; };
    const dN = DIRM.directionNow;
    const wk = { right: { v: [], lo: [], hi: [] }, wrong: { v: [], lo: [], hi: [] }, unsure: [] };
    for (const d of weeks) {
      const sh = wf.shares(d), now = d === t1;
      const R = now ? dN.right : dmean(sh.R), W = now ? dN.wrong : dmean(sh.W);
      for (const [k, v, a] of [["right", R, sh.R], ["wrong", W, sh.W]]) {
        const ci = now ? dN[k + "Ci"] : null;
        wk[k].v.push(r2t(v)); wk[k].lo.push(r2(now ? v - ci : dquant(a, 0.025))); wk[k].hi.push(r2(now ? v + ci : dquant(a, 0.975)));
      }
      wk.unsure.push(now ? dN.unsure : r2(Math.max(0, 100 - R - W)));
    }
    /* the change since polling day, from the same draws */
    const a0 = wf.shares(eDay), a1 = wf.shares(t1);
    const since = Object.fromEntries([["right", "R"], ["wrong", "W"]].map(([k, K]) => {
      const diff = a1[K].map((v, i) => v - a0[K][i]);
      return [k, { chg: r1(r1(wk[k].v[wk[k].v.length - 1]) - r1(wk[k].v[0])), lo: r1(dquant(diff, 0.025)), hi: r1(dquant(diff, 0.975)) }];
    }));
    const onPage = new Map(individualPolls.concat(directionOnlyPolls || [], issuesOnlyPolls || []).map((x) => [dawnKey(x), x]));
    /* the dots: every reading the model reads, as printed. A satisfaction
       question's say so */
    const SAT = new Set(["McKinnon", "Lowy Institute"]);
    const polls = [], pastPolls = [];
    for (const r of DIRM.readings) {
      const mid = DIR_ISO(r.mid);
      if (mid >= ELECTION.date) {
        const key = dawnKey({ pollster: r.house, released: r.end }), P = onPage.get(key);
        polls.push({ ...(P ? { k: key } : {}), h: r.house, m: mid, f: P && P.field ? P.field : r.label || null, ...(r.sample ? { n: r.sample } : {}), r: r.R, w: r.W, ...(SAT.has(r.house) ? { sat: 1 } : {}) });
      } else pastPolls.push([mid, r.house, r.R, r.W, SAT.has(r.house) ? 1 : 0]);
    }
    /* [x, right, wrong, ± right, ± wrong, month]: Roy Morgan's months alone
       before March 2022, the pooled months after, up to the election */
    const past = DIRM.series.filter((m) => m.x < dx(ELECTION.date)).map((m) => [r2(m.x), m.right, m.wrong, m.rightCi, m.wrongCi, m.ym]);
    const TM = trustGov.model, TS = Object.fromEntries(trustGov.series.map((x) => [x.id, x]));
    const tDots = Object.entries(TM.adj).flatMap(([sid, rs]) => rs.map((r, i) => {
      const src = TS[sid], o = src && src.readings[i];
      return { x: r2(r.x), v: r.v, who: (o && o.survey) || (src ? src.house : sid), date: r.date, ...(o && o.field ? { field: o.field } : {}), ...(o ? { printed: o.v } : {}), ...(o && o.n ? { n: o.n } : {}) };
    })).sort((a, b) => a.x - b.x);
    const LM = lifeSat.model, LS = Object.fromEntries(lifeSat.series.map((x) => [x.id, x]));
    const lifeDots = Object.entries(LM.adj).flatMap(([sid, rs]) => rs.map((r, i) => {
      const o = LS[sid].readings[i];
      return { x: r2(r.x), v: r.v, who: LS[sid].house, date: o.date.slice(0, 7), ...(o.field ? { field: o.field } : {}), printed: o.v, ...(o.n ? { n: o.n } : {}) };
    })).sort((a, b) => a.x - b.x);
    const asPrinted = (id) => (LS[id] ? LS[id].readings.map((r) => ({ x: r2(r.x), v: r.v, date: r.date })) : []);
    const rated = individualPolls.concat(directionOnlyPolls || []).filter((x) => x.dir);
    const newest = rated.slice().sort((a, b) => ((a.published || a.released) < (b.published || b.released) ? 1 : -1))[0];
    /* the same lines among one group of voters (data-step/direction-groups.mjs), with that group's own dots and latest poll */
    const groups = directionGroupLines(weeks, wf.shares, wk, { r1, r2 }).map(({ rows, ...g }) => {
      const on = rows.map((r) => onPage.get(dawnKey({ pollster: r.house, released: r.date }))), P = lastOut(on.filter(Boolean).map((x) => ({ ...x, date: x.released })));
      return { ...g, latestPoll: P ? latestPollOf(P) : { h: rows.at(-1).house },
        polls: rows.map((r, i) => ({ ...(on[i] ? { k: dawnKey(on[i]) } : {}), h: r.house, m: DIR_ISO(r.day), f: on[i] && on[i].field ? on[i].field : null, r: r.R == null ? null : r1(r.R), w: r1(r.W) })) };
    });
    writeAtomic(DAWN_MOOD_ASSET, steady({
      v: 1, asOf: DIR_ISO(t1), latestPoll: latestPollOf(newest),
      election: { date: ELECTION.date }, weeks: weeks.map(DIR_ISO), ...wk, since, polls, past, pastPolls, groups,
      trust: {
        ref: TM.ref, now: TM.now, firstOn: TM.firstOn, firstFaint: TM.firstFaint,
        months: TM.months.filter((m) => m.ym >= TM.firstFaint).map((m) => [r2(m.x), m.v, m.lo, m.hi, m.ym]),
        dots: tDots, oecd: TM.oecdAvgAdj.map((r) => [r2(r.x), r.v]), edelman: TM.edelmanAvgAdj.map((r) => [r2(r.x), r.v]),
      },
      life: {
        now: LM.now, latestPrint: LM.latestPrint,
        months: LM.months.map((m) => [r2(m.x), m.v, m.lo, m.hi, m.ym]),
        dots: lifeDots, hilda: asPrinted("hilda"), scanlon: asPrinted("scanlon"),
      },
      terms: CYCLE_DEFS.filter((c) => c.eDate).map((c) => ({ year: c.year, gov: c.gov, pm: c.pm || "", e: c.eDate, ...(c.current ? { current: 1 } : {}) }))
        .sort((a, b) => (a.e < b.e ? -1 : 1)),
      events: events.filter((e) => e.major || ["2026-02-12", "2025-12-08"].includes(e.date)).map((e) => ({ d: e.date, s: e.short, l: e.label, t: e.desc })),
    }));
    console.log(`dawn mood: ${weeks.length} weeks, ${polls.length} + ${pastPolls.length} direction readings, ${groups.length} groups, ${tDots.length} trust readings`);
  } catch (e) {
    throw new Error("Dawn mood data failed: " + (e && e.message ? e.message : e));
  }
}
/* The past cycles page (/dawn/past-cycles/): every term week by week up to
   the day this term has reached, so "the same point" is the same number of
   days after each election. Vote measures are changes since the election;
   leader measures are levels.
   - votes: past terms from the vote history's weekly readings
     (data/vote-history-weekly.json: Past cycles' own model, moved toward
     each closing count), this term from the primary and two-party models;
     a past two-party figure the model does not carry (before 1987), or a
     term the weekly file lacks, is read between Past cycles' monthly figures;
   - leaders: the leadership model (§4m) on the day, for whoever held the
     office then.
   A term has no figure past its own end, or before its polls begin. This
   term's last point is the figure the site quotes today. */
const DAWN_CYCLES_ASSET = path.join(OUT_DIR, "dawn-cycles.json");
if (!JUR && LDM && PRIMM && TPM) {
  try {
    const dayN = (iso) => Math.floor(Date.parse(iso.slice(0, 10) + "T00:00:00Z") / 86400000);
    const isoD = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
    const cur = CYCLE_DEFS.find((c) => c.current);
    const curStart = dayN(cur.eDate), NOWD = dayN(LATEST_ISO) - curStart;
    const at = [];
    for (let d = 0; d < NOWD; d += 7) at.push(d);
    at.push(NOWD);
    /* the rest of the longest past term, week by week past today: the page's "Full terms" view draws
       it. `at` stays the grid every other reader of this file expects, ending today; the tail
       rides beside it and carries nothing for this term */
    const atFull = at.slice();
    const FULLD = Math.max(...CYCLE_DEFS.map((c, i) => (c.current || !CYCLE_DEFS[i + 1] ? 0 : dayN(CYCLE_DEFS[i + 1].eDate) - dayN(c.eDate))));
    for (let d = Math.floor(NOWD / 7) * 7 + 7; d <= FULLD; d += 7) atFull.push(d);
    /* completed calendar months, as a reader counts them ("18 months in") */
    const monthsIn = (() => { const a = new Date(cur.eDate), b = new Date(LATEST_ISO.slice(0, 10)); let m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth(); if (b.getUTCDate() < a.getUTCDate()) m--; return m; })();
    let WK = null;
    try { WK = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "vote-history-weekly.json"), "utf8")); } catch { /* monthly figures stand in */ }
    const vhmInput = voteHistoryStamp(D, ROOT);
    if (WK && WK.input !== vhmInput) { console.warn("dawn cycles: data/vote-history-weekly.json is stale (run node .build/build-vote-history.mjs) – monthly figures stand in"); WK = null; }
    const termEnd = new Map(CYCLE_DEFS.map((c, i) => [c.year, CYCLE_DEFS[i + 1] ? dayN(CYCLE_DEFS[i + 1].eDate) - dayN(c.eDate) : NOWD]));
    /* Past cycles' monthly grid read between its months */
    const between = (c, key, d) => {
      const m = d / MS_MONTH, i0 = Math.floor(m), val = (k) => { const i = c.months.indexOf(k); return i >= 0 && c[key] ? c[key][i] : null; };
      const a = val(i0), b = val(i0 + 1);
      if (a == null) return null;
      return b == null ? (m - i0 < 0.5 ? a : null) : a + (b - a) * (m - i0);
    };
    /* this term's vote at its own days, from its own models (separate draws) */
    const t1 = dayN(LATEST_ISO), curDays = at.filter((d) => d > 0 && d < NOWD).map((d) => curStart + d);
    const drawn = drawsAt(PRIMM.fit, curDays, { seed: 20261302 });
    const P = PM_PARTIES.length, meanOf = (sh, f) => { const n = sh.length / P; let s = 0; for (let i = 0; i < n; i++) for (let q = 0; q < P; q++) s += f[q] * sh[i * P + q]; return (100 * s) / n; };
    const oneHot = (k) => PM_PARTIES.map((p) => (p === k ? 1 : 0));
    const eras = cur.tppEras, rivalNow = eras && eras.length ? eras[eras.length - 1].rival : "alp_lnp";
    const F2 = PM_PARTIES.map((k) => (rivalNow === "alp_on" ? ({ alp: 1, lnp: FP_ON.lnp, grn: FP_ON.grn, oth: FP_ON.oth })[k] ?? 0 : ({ alp: 1, grn: FLOW.grn, onp: FLOW.onp, oth: FLOW.oth })[k] ?? 0));
    const cnr = rivalNow === "alp_on" ? 0 : FLOW_3CNR;
    const curVote = (key, d) => {
      const count = cur[key][0], last = cur[key][cur[key].length - 1];
      if (d === 0) return count;
      if (d === NOWD) return last;
      if (d > NOWD) return null;
      const sh = drawn.get(curStart + d);
      if (!sh) return null;
      return key === "tpp" ? meanOf(sh, F2) + cnr : meanOf(sh, oneHot(key === "primary" ? cur.gov : cur.opp));
    };
    const pastVote = (c, key, d) => {
      if (d > termEnd.get(c.year)) return null;
      if (d === 0) return c[key][0];
      const W = WK && WK.terms.find((t) => t.year === c.year);
      const lane = key === "tpp" ? "tpp" : key === "primary" ? c.gov : c.opp;
      const row = W && c.voteModel ? W.lanes[lane] : null;
      if (row) {
        if (W.first > d + 31) return null;
        const w = d / 7, i0 = Math.floor(w), a = row[i0], b = row[i0 + 1] ?? a;
        if (a == null) return null;
        const v = a + (b - a) * (w - i0);
        return key === "tpp" && c.gov !== "alp" ? 100 - v : v;
      }
      /* before its first poll a monthly line has nothing to read */
      const first = c.obs[key].indexOf(true);
      return first < 0 || first * MS_MONTH > d + 31 ? null : between(c, key, d);
    };
    /* the leader lines, read on each term's own days */
    const grids = new Map(CYCLE_DEFS.map((c) => [c.year, atFull.map((d) => (d > termEnd.get(c.year) ? null : dayN(c.eDate) + d))]));
    const read = (list, settings, test, shape) => {
      const out = new Map(CYCLE_DEFS.map((c) => [c.year, atFull.map(() => null)]));
      const who = new Map(CYCLE_DEFS.map((c) => [c.year, atFull.map(() => null)]));
      for (const { S } of list) {
        if (!test(S)) continue;
        const ends = S.obs[0].raw.to || "2099-01-01", starts = S.from || null;
        const want = [];
        for (const c of CYCLE_DEFS) grids.get(c.year).forEach((day, i) => {
          if (day == null || day < S.t0 - MS_MONTH / 2 || day > S.t1 + MS_MONTH / 2 || isoD(day) >= ends || (starts && isoD(day) < starts)) return;
          want.push([c.year, i, Math.min(S.t1, Math.max(S.t0, day))]);
        });
        if (!want.length) continue;
        const mm = ldMoments(S, settings, want.map((w) => w[2])).main;
        want.forEach(([year, i], j) => { out.get(year)[i] = shape(mm[j].m); who.get(year)[i] = S.id; });
      }
      /* where a line passes to another leader or pairing it breaks: one person's figure never jumps */
      const breaks = (year) => { const ids = who.get(year); let last = null; const b = []; ids.forEach((id, i) => { if (id == null) return; if (last != null && id !== last) b.push(i); last = id; }); return b; };
      return { get: (year) => out.get(year), breaks };
    };
    const netBy = read(LDM.rSeries, LDM.stR, (S) => S.role === "pm", (m) => 100 * m);
    const oppNetBy = read(LDM.rSeries, LDM.stR, (S) => S.role === "opp", (m) => 100 * m);
    const ppmBy = read(LDM.pSeries, LDM.stP, (S) => S.contest === "pm-opp", (m) => 200 / (1 + Math.exp(-m)) - 100);
    const holderAt = (list, c, name) => { const iso = isoD(dayN(c.eDate) + NOWD); const x = list.find((q) => iso >= q.from && iso < q.to); return x ? x.person : String(name || "").split(/\s*→\s*/).pop() || null; };
    /* a vote line is a party's: it is named for that party's leader in the office then, or, where the
       office had passed to the other side (Fraser's caretaker weeks of 1975), for the term's first */
    const partyLeader = (list, c, party, name) => { const iso = isoD(dayN(c.eDate) + NOWD); const x = list.find((q) => iso >= q.from && iso < q.to); return x && (!x.party || x.party === party) ? x.person : String(name || "").split(/\s*→\s*/)[0] || null; };
    const round = (a) => a.map((v) => (v == null ? null : r2(v)));
    const terms = CYCLE_DEFS.map((c) => {
      const base = { tpp: c.tpp[0], primary: c.primary[0], oppr: c.oppr[0] };
      const vote = (key) => atFull.map((d) => { const v = c.current ? curVote(key, d) : pastVote(c, key, d); return v == null || base[key] == null ? null : r2(r1(v) === r1(base[key]) && d === 0 ? 0 : v - base[key]); });
      const net = netBy.get(c.year).slice(), ppmm = ppmBy.get(c.year).slice(), oppnet = oppNetBy.get(c.year).slice();
      if (c.current) { net[at.length - 1] = leaderNow.alb_net.v; if (leaderNow.taylor_net) oppnet[at.length - 1] = leaderNow.taylor_net.v; if (LDM.pnow.taylor) ppmm[at.length - 1] = r1(2 * LDM.pnow.taylor.share.v - 100); }
      const t = { year: c.year, gov: c.gov, opp: c.opp, ...(c.current ? { current: 1 } : {}), eDate: c.eDate,
        pm: holderAt(LDM.PM_ST, c, c.pm), govLead: partyLeader(LDM.PM_ST, c, c.gov, c.pm), oppParty: partyLeader(LDM.OPP_ST, c, c.opp, c.oppLead),
        oppLeader: holderAt(LDM.OPP_ST, c, c.oppLead),
        /* each vote at its opening election, so a change can be read as a share of it */
        base: { tpp: base.tpp == null ? null : r2(base.tpp), primary: base.primary == null ? null : r2(base.primary), oppr: base.oppr == null ? null : r2(base.oppr) },
        tpp: vote("tpp"), primary: vote("primary"), oppr: vote("oppr"), net: round(net), ppmm: round(ppmm), oppnet: round(oppnet),
        brk: { net: netBy.breaks(c.year), ppmm: ppmBy.breaks(c.year), oppnet: oppNetBy.breaks(c.year) } };
      /* this term's last vote figures are the printed ones, to the tenth */
      if (c.current) for (const k of ["tpp", "primary", "oppr"]) t[k][at.length - 1] = r1(c[k][c[k].length - 1] - base[k]);
      return t;
    }).sort((a, b) => (a.eDate < b.eDate ? -1 : 1));
    /* split at today: the terms keep their figures to today, the tail the figures after it (a term
       with none in the tail has an empty list for that key; the breaks are indices on the whole grid) */
    const tail = { days: atFull.slice(at.length), terms: {} };
    for (const t of terms) {
      if (t.current) continue;
      const own = {};
      for (const k of ["tpp", "primary", "oppr", "net", "ppmm", "oppnet"]) { own[k] = t[k].slice(at.length); if (!own[k].some((v) => v != null)) own[k] = []; }
      tail.terms[t.year] = own;
    }
    for (const t of terms) for (const k of ["tpp", "primary", "oppr", "net", "ppmm", "oppnet"]) t[k] = t[k].slice(0, at.length);
    writeAtomic(DAWN_CYCLES_ASSET, steady({ v: 2, asOf: LATEST_ISO, election: { date: ELECTION.date }, months: monthsIn, days: at, tppRival: rivalNow === "alp_on" ? "onp" : "lnp", terms, tail }));
    console.log(`dawn cycles: ${terms.length} terms, ${NOWD} days in (${monthsIn} months), ${at.length} weekly points${WK ? "" : ", past votes read from monthly figures"}`);
  } catch (e) {
    throw new Error("Dawn past-cycles data failed: " + (e && e.message ? e.message : e));
  }
}
/* The next-polls page: the cadence table the site's projection walks (np-project.js runs in the
   page, so its dates are always the reader's today, not the build's), each house's MRP or pooled
   series, every house's publication dates for the strips either side of today, and who each house
   polls for. The economic-confidence gauges stay out: they are no poll, and this page has no
   sentiment panel to list them under (the site lists them under Economic sentiment's own calendar). */
if (!JUR) {
  try {
    const rel = {};
    for (const q of individualPolls.filter((p) => !p.reprint).concat(directionOnlyPolls || [], (issuesOnlyPolls || []).filter((p) => !p.noAgg))) {
      const d = String(q.published || q.released || "").slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) (rel[q.pollster] ||= new Set()).add(d);
    }
    const clients = {}, outlets = {};
    for (const q of individualPolls.slice().sort((a, b) => (a.released < b.released ? -1 : 1))) {
      if (q.client) clients[q.pollster] = q.client;
      if (q.outlet) outlets[q.pollster] = q.outlet; else delete outlets[q.pollster];
    }
    const nextPage = {
      pollCadence: pollCadence.filter((c) => c.tracked !== "confidence"),
      subCadence,
      rel: Object.fromEntries(Object.entries(rel).map(([h, set]) => [h, [...set].sort()])),
      clients, outlets,
    };
    writeAtomic(DAWN_NEXT_ASSET, steady(nextPage));
    console.log(`dawn next: ${nextPage.pollCadence.length} houses on a pattern, ${subCadence.length} sub-series`);
  } catch (e) {
    throw new Error("Dawn next-poll data failed: " + (e && e.message ? e.message : e));
  }
}
