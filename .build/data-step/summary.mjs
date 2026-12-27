/* summary.mjs: Prints what the run made of the data. */
import path from "node:path";
import { writeAtomic } from "../atomic-write.mjs";
import { steady } from "../steady-json.mjs";
import { JUR, OUT_DIR, dx, r1, ELECTION, MONTHS, fwLabel } from "./polls.mjs";
import {
  KF, kfLog, agg2pp, agg2ppSynth, synthBand, agg2ppSynthOn, PRIMARY_KEYS, pmDay, aggPrimary, POLL_BY_KEY, alt2pp, houseEffectM,
} from "./averages.mjs";
import { leaderMonths } from "./leaders.mjs";
import { directionOnlyPolls } from "./direction.mjs";
import { issuesOnlyPolls } from "./issue-waves.mjs";
import { onSourceWaves, SW_SHARE25, SW_TABLES, SWM, onSources } from "./switching.mjs";
import { DEMO_KEYS } from "./group-tables.mjs";
import { individualPolls } from "./poll-rows.mjs";
import { pollsterTable, hlNow, hl1mo, synthNow } from "./latest.mjs";
import { flowDrift, flowDriftOn } from "./flow-drift.mjs";
import { primaryNow } from "./primary-now.mjs";
import { GROUP_SPAN } from "./group-model.mjs";
import { onImp } from "./headline.mjs";
import { events } from "./cycles.mjs";
import { CYCLE_DEFS } from "./accuracy.mjs";
import { CAD_RECENT, dowSamples, pollCadence, subCadence } from "./next-polls.mjs";
import { dawnKey, latestPollOf } from "./write-live.mjs";

/* ---- sanity summary ---------------------------------------------------- */
console.log("cycle leader splits:", CYCLE_DEFS.map((c) => {
  const parts = [];
  if (c.netEras) parts.push("pm: " + c.netEras.map((e) => `${e.name} m${e.months[0]}–${e.months[e.months.length - 1]}`).join(" | "));
  if (c.oppEras) parts.push("opp: " + c.oppEras.map((e) => `${e.name} m${e.months[0]}–${e.months[e.months.length - 1]}`).join(" | "));
  return parts.length ? `${c.year}(${parts.join("; ")})` : null;
}).filter(Boolean).join(" "));
console.log("cycle 2PP contests:", CYCLE_DEFS.filter((c) => c.tppEras).map((c) => `${c.year}: ` +
  c.tppEras.map((e) => `${e.name} m${e.months.find((m, i) => e.vals[i] != null)}–${e.months[e.months.length - 1]}`).join(" | ")).join(" ") || "one rival throughout");
console.log("MONTHS:", MONTHS.length, MONTHS[0], "→", MONTHS[MONTHS.length - 1]);
console.log("agg2pp:", agg2pp.length, "pts | first:", agg2pp[0], "| last:", agg2pp[agg2pp.length - 1]);
console.log("synth2pp:", agg2ppSynth.length, "pts | anchor(implied):", agg2ppSynth[0].alp, "vs count 55.2 | last:", agg2ppSynth[agg2ppSynth.length - 1]);
console.log("synthOn:", agg2ppSynthOn.length, "pts | no anchor (no ALP–ON count exists) | last:", agg2ppSynthOn[agg2ppSynthOn.length - 1]);
if (KF) console.log("kalman trend (smoothness per series; a refit is a hand call):\n  " + kfLog.join("\n  "));
console.log("synthLatest:", synthNow ? `ALP ${synthNow.alp} (n=${synthNow.n}, se=${synthNow.se.toFixed(2)}) vs published ${hlNow.alp} → Δ${r1(synthNow.alp - hlNow.alp)}` : "none (window empty)");
console.log("flowSens:", synthBand
  ? `${synthBand.length} pts | bracket at election: ${synthBand[0].lo}–${synthBand[0].hi} | last month: ${synthBand[synthBand.length - 1].lo}–${synthBand[synthBand.length - 1].hi} (width ${r1(synthBand[synthBand.length - 1].hi - synthBand[synthBand.length - 1].lo)}pt)`
  : "null (federal-only sensitivity; jurisdiction build)");
console.log("aggPrimary last:", aggPrimary[aggPrimary.length - 1]);
console.log("primaryNow:", primaryNow ? PRIMARY_KEYS.map((k) => `${k} ${primaryNow[k]}`).join(" ") : "null (empty window)", primaryNow ? `| n=${primaryNow.n}${primaryNow.rescaled ? ", rescaled" : ""}` : "");
console.log("onImp: ALP v ON first-principles implied:", onImp ? `${onImp.a}–${onImp.b} ± ${onImp.ci95} (sampling ${onImp.cs ?? "–"}, flows ${onImp.band}; n=${onImp.n})` : "null (empty window)");
console.log("alt2pp alp_on:", alt2pp.alp_on.length, "pts (last", alt2pp.alp_on.at(-1)?.ym, ") | lnp_on:", alt2pp.lnp_on.length, "pts (last", alt2pp.lnp_on.at(-1)?.ym, ")");
console.log("leaderMonths:", leaderMonths.length, "rows:", leaderMonths.map((r) => r.ym).join(","));
console.log("  last:", JSON.stringify(leaderMonths[leaderMonths.length - 1]));
console.log("  pref ranges alb/ley/tay/han:", ["alb", "ley", "taylor", "hanson"].map((k) => { const v = leaderMonths.map((r) => r[k + "_pref"]).filter((x) => x != null); return v.length ? Math.min(...v) + ".." + Math.max(...v) : "none"; }).join(" | "));
console.log("  net ranges alb/ley/tay/han:", ["alb", "ley", "taylor", "hanson"].map((k) => { const v = leaderMonths.map((r) => r[k + "_net"]).filter((x) => x != null); return v.length ? Math.min(...v) + ".." + Math.max(...v) : "none"; }).join(" | "));
console.log("  fav ranges alb/ley/tay/han:", ["alb", "ley", "taylor", "hanson"].map((k) => { const v = leaderMonths.map((r) => r[k + "_fav"]).filter((x) => x != null); return v.length ? Math.min(...v) + ".." + Math.max(...v) : "none"; }).join(" | "));
console.log("  fav months:", leaderMonths.filter((r) => r.alb_fav != null || r.taylor_fav != null || r.hanson_fav != null).map((r) => r.ym).join(","));
console.log("  approval months:", leaderMonths.filter((r) => r.alb_net != null).map((r) => r.ym).join(","));
console.log("individualPolls:", individualPolls.length, "| no 2PP:", individualPolls.filter((p) => p.alp == null).length, "| with ppm:", individualPolls.filter((p) => p.ppm || p.ppmSets).length, "| with appr:", individualPolls.filter((p) => p.appr.albNet != null).length);
console.log("pollsterTable:", pollsterTable.length, "→", pollsterTable.map((r) => `${r.pollster} ${r.releasedLabel}${r.alp2pp == null ? " (no 2PP)" : ""}`).join(" | "));
console.log("houseEffects (2PP):", Object.entries(houseEffectM.snapshot(Infinity)).sort((a, b) => b[1].v - a[1].v).map(([f, h]) => `${f} ${h.v > 0 ? "+" : ""}${h.v}(n=${h.n})`).join(", "));
console.log("flowDrift:", flowDrift.meta.houses.length, "houses | now:", JSON.stringify(flowDrift.now), "| last month:", JSON.stringify(flowDrift.months[flowDrift.months.length - 1]));
console.log("  baseFrom:", Object.entries(flowDrift.meta.baseFrom).map(([f, d]) => `${f}→${d}`).join(", "));
if (flowDriftOn) {
  console.log("flowDriftOn:", flowDriftOn.meta.houses.length, "houses | now:", JSON.stringify(flowDriftOn.now), "| last month:", JSON.stringify(flowDriftOn.months[flowDriftOn.months.length - 1]));
  console.log("  baseFrom:", Object.entries(flowDriftOn.meta.baseFrom).map(([f, d]) => `${f}→${d}`).join(", "));
} else {
  console.log("flowDriftOn: skipped (no published ALP-v-ON head-to-heads to monitor)");
}
console.log("headline 2PP:", hlNow, "| 1mo ago:", hl1mo);
console.log("pollCadence:", pollCadence.length, "houses on a pattern →",
  pollCadence.map((c) => {
    const WDS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const hh = c.releaseMins == null ? "" : ` @${String(Math.floor(c.releaseMins / 60)).padStart(2, "0")}:${String(c.releaseMins % 60).padStart(2, "0")}`;
    return `${c.pollster} ${c.cadence}d±${c.spread} lag${c.lag}${c.lagMeasured ? "(n=" + c.lagMeasured + ")" : ""}`
      + (c.releaseDow == null ? "" : ` ${WDS[c.releaseDow]}${c.releaseDowN ? "(" + c.releaseDowN + "/" + Math.min(CAD_RECENT, (dowSamples[c.pollster] || []).length) + ")" : ""}`)
      + hh + ` <${c.basis}>` + (c.declared.length ? ` [declared ${c.declared.join("+")}]` : "") + (c.loose ? " LOOSE" : "");
  }).join(" | "));
console.log("subCadence:", subCadence.map((c) => `${c.pollster} ${c.cadence}d±${c.spread} <${c.basis}> last ${c.last}`).join(" | ") || "none");
console.log("events:", events.length, "(major:", events.filter((e) => e.major).length + ")");
console.log("cycles:", CYCLE_DEFS.map((c) => `${c.year} m0..${c.months.at(-1)} tpp ${c.tpp[0]}→${c.tpp.at(-1)} prim ${c.primary[0]}→${c.primary.at(-1)} net ${c.net[0]}→${c.net.at(-1)} opp ${c.oppnet[0]}→${c.oppnet.at(-1)}`).join("\n        "));
console.log("cycle ranges: tpp", ...(() => { const v = CYCLE_DEFS.flatMap((c) => c.tpp); return [Math.min(...v), Math.max(...v)]; })(), "| prim", ...(() => { const v = CYCLE_DEFS.flatMap((c) => c.primary); return [Math.min(...v), Math.max(...v)]; })(), "| net", ...(() => { const v = CYCLE_DEFS.flatMap((c) => c.net); return [Math.min(...v), Math.max(...v)]; })(), "| oppnet", ...(() => { const v = CYCLE_DEFS.flatMap((c) => c.oppnet); return [Math.min(...v), Math.max(...v)]; })());
/* The demographics page's gaps: the 95% margin on the gap between each two
   groups of a set (§7gm, group-gaps.mjs), by month and today. Beside the
   group figures rather than inside them: only the Dawn page reads it. */
if (!JUR) {
  if (!GROUP_SPAN) throw new Error("Dawn group-gap data failed: the group model did not run");
  writeAtomic(path.join(OUT_DIR, "dawn-group-gaps.json"), steady({ v: 1, order: DEMO_KEYS, sets: GROUP_SPAN.gapSets }));
}
/* The vote switching page (/dawn/vote-switching/): the switching model
   (§5bm) as the page draws it – each 2025 group's row by month (One
   Nation's own 2025 voters too, which the main panel keeps only as the
   share kept), the shares moving to One Nation and One Nation's gain split,
   the switching table today, and each table as a dot at its fieldwork's
   middle. The figures are onSources' own, so the two pages can't differ;
   each month sits at the day the model reads it, the last one today. */
const DAWN_SWITCH_ASSET = path.join(OUT_DIR, "dawn-switching.json");
if (!JUR && SWM && onSources) {
  try {
    const isoD = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
    const months = SWM.months.map((m, i) => ({ ym: m.ym, x: Math.round(dx(isoD(SWM.monthDays[i])) * 1e4) / 1e4 }));
    const nowOf = (n) => ({ v: n.v, ci: n.ci95, lo: n.lo, hi: n.hi });
    const lineOf = (m) => m.map((q) => [q.v, q.lo, q.hi]);
    const trendOf = (t) => ({ from: t.from, to: t.to, chg: t.chg, lo: t.lo, hi: t.hi, sig: t.sig });
    const destOf = (d, extra) => ({ ...nowOf(d.now), m: lineOf(d.monthly), ...extra });
    const rows = Object.fromEntries(onSources.going.map((g) => [g.id, {
      dests: Object.fromEntries(g.dests.map((d) => [d.id, destOf(d, { trend: trendOf(d.trend) })])), apart: g.apart,
    }]));
    rows.onp = { dests: Object.fromEntries(Object.entries(SWM.onpRow).map(([k, m]) => {
      const last = m[m.length - 1];
      return [k, { v: last.v, ci: last.ci95, lo: last.lo, hi: last.hi, m: lineOf(m) }];
    })) };
    rows.onp.dests.kept = { ...rows.onp.dests.kept, ...nowOf(onSources.kept.now) };
    const toOn = Object.fromEntries(onSources.series.map((s) => [s.id, { ...nowOf(s.rate.now), m: lineOf(s.rate.monthly), trend: trendOf(s.rate.trend) }]));
    const gains = Object.fromEntries(onSources.series.map((s) => [s.id, { v: s.now.v, ci: s.now.ci95, lo: s.now.lo, hi: s.now.hi, pts: s.now.pts,
      m: s.monthly.map((q) => [q.v, r1(q.v - q.ci95), r1(q.v + q.ci95)]) }]));
    const onPage = new Map(individualPolls.concat(directionOnlyPolls || [], issuesOnlyPolls || []).map((x) => [dawnKey(x), x]));
    const polls = onSourceWaves.map((w) => {
      const key = dawnKey({ pollster: w.pollster, released: w.date }), P = onPage.get(key);
      const s = pmDay(w.dateStart || w.date), e = pmDay(w.date);
      return { ...(P ? { k: key } : {}), h: w.pollster, m: isoD(Math.round((s + e) / 2)), end: w.date,
        f: P && P.field ? P.field : fwLabel(w.dateStart, w.date), ...(w.sample ? { n: w.sample } : {}),
        toOn: w.toOn, share: w.share, dest: w.dest, keptOn: w.keptPct };
    });
    const newest = polls.reduce((a, b) => (!a || b.end > a.end ? b : a), null);
    const NP = newest && POLL_BY_KEY.get(newest.end + "|" + newest.h);
    writeAtomic(DAWN_SWITCH_ASSET, steady({
      v: 1, asOf: isoD(SWM.t1), latestPoll: latestPollOf(NP || (newest && { pollster: newest.h, date: newest.end })),
      election: { date: ELECTION.date }, shares: SW_SHARE25, since: SWM.firstYm, months, tables: SW_TABLES.length,
      houses: [...new Set(onSourceWaves.map((w) => w.pollster))],
      rows, toOn, gains, drawn: onSources.now.drawn, compare: onSources.compare, keptApart: SWM.keptApart,
      keptTrend: Object.fromEntries(Object.entries(SWM.keptTrend).map(([k, t]) => [k, trendOf(t)])),
      flows: SWM.table, polls,
      terms: CYCLE_DEFS.filter((c) => c.eDate).map((c) => ({ year: c.year, gov: c.gov, pm: c.pm || "", e: c.eDate, ...(c.current ? { current: 1 } : {}) }))
        .sort((a, b) => (a.e < b.e ? -1 : 1)),
      events: events.filter((e) => e.major || ["2026-02-12", "2025-12-08"].includes(e.date)).map((e) => ({ d: e.date, s: e.short, l: e.label, t: e.desc })),
    }));
    console.log(`dawn switching: ${months.length} months, ${polls.length} tables (${polls.filter((p) => p.k).length} on the polls page)`);
  } catch (e) {
    throw new Error("Dawn vote-switching data failed: " + (e && e.message ? e.message : e));
  }
}
