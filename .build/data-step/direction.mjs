/* direction.mjs: National direction this term, on the model, and Ipsos's comparison with the world. */
import fs from "node:fs";
import path from "node:path";
import { fitDirection, FORMAT as DIR_FORMAT, leanHouse as dirLeanHouse, mean as dmean, quant as dquant } from "../newtracker/direction-model.mjs";
import { HOUSE_RENAMES } from "../newtracker/house-renames.mjs";
import { clientLabel, NO_CLIENT, SELF_PUBLISHED } from "../poll-client.mjs";
import {
  ROOT, D, JUR, POLLS, appr, FAV_FIRMS, canonFirm, metricOf, APPR_BY, MNF, mx, dx, ymOf, dayOf, r1, r2, ELECTION, LATEST_ISO, refNow,
  MONTHS, fwLabel, fmidIso,
} from "./polls.mjs";
import {
  HE_WINDOW, SAMPLE_CAP, rowN, midMs, ddays, HL_WINDOW, HEADLINE_K, houseEffectsFor, heV, monthlyAdj, weightedWithSe, nowcastAdj, KF_T1,
  POLL_BY_KEY,
} from "./averages.mjs";
import { YARD_STEP, trimPatch, aroundPts } from "./poll-footprints.mjs";
import { APPR_SLOTS, creditHouses, STOPPED_HOUSES, creditHousesWithStopped, buildAppr } from "./leaders.mjs";

/* ---- 5. national direction – right track / wrong track ------------------
   Federally every direction figure now comes from the model in §5m below
   (2026-11-22); what follows is the earlier recipe, still the path for a
   jurisdiction without the model and the source of the leans §5's other
   consumers read. The earlier recipe gave it the SAME treatment as the 2PP
   and the primaries: sample-weighted,
   house-effect-adjusted monthly means. The houses asking this question are
   not the ones publishing a 2PP, and they don't all poll every month, so a
   plain mean would step with WHO polled rather than with what people think.
   (The raw spread between Roy Morgan and Essential looks enormous, but most
   of it is the trend, not the house: measured against a local consensus the
   two sit ~1.5pp apart – which is exactly why this is estimated rather than
   eyeballed.)
   `unsure` is taken as the remainder so the three shares always total 100
   and the readout bar can't leave a gap. */
export const DIR = D.direction || [];
/* The wave's weight on the series: the joined poll row's n where the same
   wave measured voting intention, the direction row's own n where the
   wave's writer filed one (SEC Newgate), else the standing 1200 default. */
export const dirSample = (d) => {
  const p = POLL_BY_KEY.get(d.date + "|" + d.pollster);
  if (p) return rowN(p);
  return Math.min(d.sample || 1200, SAMPLE_CAP);
};

/* ---- 5m. national direction: the Bayesian model (federal, 2026-11-22) ----
   Every figure the National direction panel prints – the line back to 2007,
   today's reading and its change, each pollster's lean, the All-polls rail's
   "against the trend" and "in today's figure" – comes from one state-space
   model over every reading on file (./direction-model.mjs explains it; the
   prototype, backtest and review are in .build/analysis/direction-bayes/).
   Readings: the live direction[] rows, the houses' back history
   (data/direction-history.json, corrected below), Ipsos's What Worries the
   World Australia figures and the Lowy Institute's, McKinnon's and
   ANUpoll's satisfaction questions – different questions and formats enter
   through each pollster's lean, measured on the ratio of right to wrong,
   which a forced choice or an unsure option leaves comparable. /vic/ asks no
   direction question: there DIRM is null and the older recipe below runs on
   its empty series exactly as before. */
export const DIR_DAY = (iso) => Math.floor(Date.parse(iso.slice(0, 10) + "T00:00:00Z") / 86400000);
export const DIR_ISO = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
/* Corrections to the back history found by the 2026-11-22 release-date
   audit (.build/analysis/direction-bayes/morgan-release-dates.json, issues),
   keyed end|right|wrong. The backfill (backfill-direction-history.mjs) should
   learn them; until it does they are applied as the file is read.
     · five Oct–Dec "2015" rows are the late-2013 waves (a table heading set
       the year): four repeat waves already on file, the fifth moves to 2013;
     · two-week pools of Dec 11 2022 and May 14 2023 overlap the one-week
       readings ending the same day, so they are dropped, and every Aug 2022 –
       Nov 2023 row (filed with start = end) gets its week back;
     · three label typos ("23/34" 2012, "18/29" 2020, "February 20" 2025). */
/* days opinion may move at once: federal elections and changes of prime
   minister since the record begins */
export const DIR_JUMPS = ["2007-11-24", "2010-06-24", "2010-08-21", "2013-06-27", "2013-09-07", "2015-09-15",
  "2016-07-02", "2018-08-24", "2019-05-18", "2022-05-21", "2025-05-03"];
const MONTH_SET_EARLY = new Set(MONTHS);
const DIR_HIST_DROP = new Set(["2015-11-03|45.5|31", "2015-11-17|48.5|32.5", "2015-12-01|48|35", "2015-12-15|42|38.5",
  "2022-12-11|45.7|37.9", "2023-05-14|39.4|45.1"]);
const DIR_HIST_REDATE = {
  "2015-10-20|42.5|28.5": ["2013-10-19", "2013-10-20"], "2012-06-17|39|44": ["2012-06-16", "2012-06-24"],
  "2020-07-29|49|34.5": ["2020-07-11", "2020-07-19"], "2025-02-20|34.6|49.6": ["2025-02-17", "2025-02-23"],
};
const DIR_HIST_TWO_WEEK = new Set(["2022-12-16|45.5|39.1", "2023-01-15|45|38.5", "2023-01-29|43.5|38.7"]);
export const DIRM = (() => {
  if (JUR || !DIR.length) return null;
  const tStart = Date.now();
  const rd = (f) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", f), "utf8")); } catch { return null; } };
  const HIST = (rd("direction-history.json") || {}).waves || [], IPS = (rd("ipsos-direction.json") || {}).waves || [], LOWY = (rd("lowy-direction.json") || {}).waves || [];
  const ANUP = (rd("anupoll-direction.json") || {}).waves || [];
  const fmtOf = (house, unsure) => DIR_FORMAT[house] || (unsure != null && unsure >= 2 ? "u" : "f");
  const readings = [];
  const add = (r) => {
    if (!(r.R > 0 && r.W > 0) || !r.end) return;
    const s = DIR_DAY(r.start || r.end), e = DIR_DAY(r.end);
    const fmt = fmtOf(r.house, r.U);
    readings.push({ ...r, start: r.start || r.end, fmt, mid: Math.round((Math.min(s, e) + e) / 2), U: fmt === "u" ? (r.U ?? Math.max(0, 100 - r.R - r.W)) : null });
  };
  for (const d of DIR) add({ house: d.pollster, src: "live", key: d.date + "|" + d.pollster, start: d.dateStart || d.date, end: d.date,
    R: d.right, W: d.wrong, U: d.unsure, n: dirSample(d), sample: (POLL_BY_KEY.get(d.date + "|" + d.pollster) || {}).sample || d.sample || null, url: d.url || null });
  const liveKeys = new Set(DIR.map((d) => `${d.pollster}|${d.date}|${d.right}|${d.wrong}`));
  const histHouse = (w) => HOUSE_RENAMES[w.pollster || "Roy Morgan"] || w.pollster || "Roy Morgan";
  /* a dateless reprint (only the day an outlet printed it) that repeats a
     dated wave of the same house from the ten days before, within half a
     point, is that wave again (Crikey, 18 Mar and 13 Jun 2008) */
  const reprint = (w) => !w.end && w.published && HIST.some((x) => x !== w && x.end && histHouse(x) === histHouse(w)
    && DIR_DAY(w.published) - DIR_DAY(x.end) >= 0 && DIR_DAY(w.published) - DIR_DAY(x.end) <= 10
    && Math.abs(x.right - w.right) <= 0.5 && Math.abs(x.wrong - w.wrong) <= 0.5);
  for (const w of HIST) {
    if (w.right == null || w.wrong == null || reprint(w)) continue;
    const house = histHouse(w), k = `${w.end}|${w.right}|${w.wrong}`;
    if (DIR_HIST_DROP.has(k) || liveKeys.has(`${house}|${w.end}|${w.right}|${w.wrong}`)) continue;
    let start, end;
    if (DIR_HIST_REDATE[k]) [start, end] = DIR_HIST_REDATE[k];
    else if (w.end) { start = w.start || w.dateStart || w.end; end = w.end; }
    else if (w.month) { start = w.month + "-01"; end = DIR_ISO(DIR_DAY(w.month + "-01") + 31).slice(0, 7) + "-01"; end = DIR_ISO(DIR_DAY(end) - 1); }
    else if (w.published) start = end = w.published;
    else continue;
    if (house === "Roy Morgan" && start === end && end >= "2022-08-01" && end <= "2023-11-30")
      start = DIR_ISO(DIR_DAY(end) - (DIR_HIST_TWO_WEEK.has(k) ? 13 : 6));
    add({ house, src: "history", start, end, R: w.right, W: w.wrong, U: w.unsure, n: Math.min(w.sample || 1200, SAMPLE_CAP),
      sample: w.sample || null, url: w.url || null,
      label: w.label || (w.month ? `${MNF[+w.month.slice(5, 7) - 1]} ${w.month.slice(0, 4)}` : null) });
  }
  for (const w of IPS) if (w.australia && w.australia.right != null && w.start && w.end)
    add({ house: "Ipsos", src: "ipsos", start: w.start, end: w.end, R: w.australia.right, W: w.australia.wrong,
      n: Math.min(w.australia.sample || 1000, SAMPLE_CAP), sample: w.australia.sample || null, sampleApprox: !!w.australia.sampleApprox, url: w.sourceUrl || null, ym: w.month,
      label: w.fieldwork || null });
  for (const w of LOWY) add({ house: "Lowy Institute", src: "lowy", start: w.start, end: w.end, R: w.satisfied, W: w.dissatisfied,
    n: Math.min(w.sample || 1200, SAMPLE_CAP), sample: w.sample || null, url: w.url || null, label: w.field || null, modeChange: !!w.modeChange });
  for (const w of ANUP) {
    const start = w.start || w.month + "-01";
    let end = w.end;
    if (!end) { end = DIR_ISO(DIR_DAY(w.month + "-01") + 31).slice(0, 7) + "-01"; end = DIR_ISO(DIR_DAY(end) - 1); }
    add({ house: "ANUpoll", src: "anupoll", panel: w.panel, start, end, R: w.satisfied, W: w.dissatisfied,
      n: Math.min(w.sample || 1200, SAMPLE_CAP), sample: w.sample || null, url: w.url || null,
      label: w.field || `${MNF[+w.month.slice(5, 7) - 1]} ${w.month.slice(0, 4)}`, modeChange: w.month === "2024-10" });
  }
  readings.sort((a, b) => a.mid - b.mid || a.house.localeCompare(b.house));
  const t1 = DIR_DAY(LATEST_ISO), tFirst = readings[0].mid;
  /* the days the panel prints: mid-month back to the first reading (the
     current month at the newest poll, so the line ends on the headline), the
     yardstick grid of the current term (every YARD_STEP days to KF_T1), each
     Ipsos wave's middle day (the world comparison), and a month ago */
  const months = [];
  for (let y = Number(DIR_ISO(tFirst).slice(0, 4)), m = Number(DIR_ISO(tFirst).slice(5, 7)); ; m++) {
    if (m > 12) { m = 1; y++; }
    const ym = `${y}-${String(m).padStart(2, "0")}`;
    if (DIR_DAY(ym + "-01") > t1) break;
    const day = ym === LATEST_ISO.slice(0, 7) ? t1 : Math.min(DIR_DAY(ym + "-15"), t1);
    if (day >= tFirst) months.push({ ym, day });
  }
  const curFirst = Math.min(...readings.filter((r) => MONTHS.includes(DIR_ISO(r.mid).slice(0, 7))).map((r) => r.mid));
  const yard = [];
  for (let d = curFirst; d < KF_T1; d += YARD_STEP) yard.push(d);
  yard.push(KF_T1);
  const ipsDays = readings.filter((r) => r.src === "ipsos").map((r) => r.mid);
  const days = [...new Set([...months.map((m) => m.day), ...yard, ...ipsDays, t1, t1 - 30])];
  const jumps = new Set(DIR_JUMPS.map(DIR_DAY));
  const fit = fitDirection(readings, { t1, days, jumps, nDraw: +(process.env.DIR_NDRAW || 2000), track: ["Ipsos"] });
  const S = (a) => ({ v: dmean(a), lo: dquant(a, 0.025), hi: dquant(a, 0.975) });
  const half = (a) => r1((dquant(a, 0.975) - dquant(a, 0.025)) / 2);
  const inMonth = (ym) => readings.filter((r) => DIR_ISO(r.mid).slice(0, 7) === ym).length;
  const row = ({ ym, day }) => {
    const s = fit.shares(day), right = r1(dmean(s.R)), wrong = r1(dmean(s.W));
    return { ym, x: mx(ym), right, wrong, unsure: r1(Math.max(0, 100 - right - wrong)), net: r1(dmean(s.NET)),
      n: inMonth(ym), rightCi: half(s.R), wrongCi: half(s.W), netCi: half(s.NET) };
  };
  const series = months.map(row);
  const byYm = new Map(series.map((m) => [m.ym, m]));
  const direction = MONTHS.map((ym) => byYm.get(ym)).filter(Boolean);
  /* today, its change on a month ago and since the term's first month: the
     posterior of each difference itself (the mood then estimated with every
     poll since), significant when its 95% band excludes zero */
  const now = fit.shares(t1), prev = fit.shares(t1 - 30);
  const chg = now.NET.map((v, i) => v - prev.NET[i]);
  const firstDay = months.find((m) => m.ym === MONTHS[0])?.day;
  const since = firstDay != null ? now.NET.map((v, i) => v - fit.shares(firstDay).NET[i]) : null;
  const cS = S(chg), sS = since ? S(since) : null;
  const nowRight = r1(dmean(now.R)), nowWrong = r1(dmean(now.W));
  const directionNow = {
    right: nowRight, wrong: nowWrong, unsure: r1(Math.max(0, 100 - nowRight - nowWrong)), net: r1(dmean(now.NET)),
    rightCi: half(now.R), wrongCi: half(now.W), netCi: half(now.NET),
    n: readings.filter((r) => t1 - r.mid <= HL_WINDOW && r.mid <= t1).length,
    chg: r1(cS.v), changeCi95: r1((cS.hi - cS.lo) / 2), changeLo: r1(cS.lo), changeHi: r1(cS.hi),
    changeSig: cS.lo > 0 || cS.hi < 0, pUp: r2(dmean(chg.map((v) => (v > 0 ? 1 : 0)))),
    ...(sS ? { sinceTerm: { from: MONTHS[0], chg: r1(sS.v), lo: r1(sS.lo), hi: r1(sS.hi), sig: sS.lo > 0 || sS.hi < 0 } } : {}),
    method: "bayes", draws: fit.n,
  };
  /* each house's lean today: its printed right and wrong against the average
     pollster's, format included (a forced choice runs high on both) */
  const curHouses = [...new Set(readings.filter((r) => MONTHS.includes(DIR_ISO(r.mid).slice(0, 7))).map((r) => r.house))];
  const allN = (h) => readings.filter((r) => r.house === h && dirLeanHouse(r) === h).length;
  const houseEffects = { right: {}, wrong: {}, net: {} };
  for (const h of curHouses) {
    const { dR, dW } = fit.leanPts(h), n = allN(h);
    houseEffects.right[h] = { v: r1(dmean(dR)), n }; houseEffects.wrong[h] = { v: r1(dmean(dW)), n };
    houseEffects.net[h] = { v: r1(dmean(dR) - dmean(dW)), n };
  }
  /* per live reading of this term: what it does to today's net (its
     footprint) and the trend at its fieldwork without it (its yardstick) */
  const effByKey = new Map(), ydAt = new Map();
  readings.forEach((r, i) => {
    if (r.src !== "live" || !MONTH_SET_EARLY.has(DIR_ISO(r.mid).slice(0, 7))) return;
    const inf = fit.influence(i);
    if (!inf) return;
    effByKey.set(r.key, { lo: r1(directionNow.net - inf.dNow), hi: directionNow.net, w: 1 });
    const n = readings.filter((q, j) => j !== i && Math.abs(q.mid - r.mid) <= HE_WINDOW).length;
    ydAt.set(r.key, { v: r2(inf.level), he: r2(inf.he), n });
  });
  const yardLine = yard.map((d) => [DIR_ISO(d), r1(dmean(fit.shares(d).NET))]);
  /* dots: the pre-term readings, and this term's readings that have no
     direction[] row (Ipsos, McKinnon) – no All-polls row to open */
  const termStart = MONTHS[0], dispHouse = (h) => h;
  const dot = (r) => ({ x: dx(r.end), ym: r.end.slice(0, 7), pollster: dispHouse(r.house), dateLabel: r.label || fwLabel(r.start !== r.end ? r.start : null, r.end),
    released: r.end, fmid: DIR_ISO(r.mid), right: r.R, wrong: r.W, unsure: r.fmt === "u" ? r.U : null, sample: r.sample,
    ...(r.sampleApprox ? { sampleApprox: true } : {}), ...(r.modeChange ? { modeChange: true } : {}), ...(r.url ? { url: r.url } : {}) });
  const preDots = readings.filter((r) => r.end.slice(0, 7) < termStart).map(dot).sort((a, b) => a.x - b.x);
  const extraDots = readings.filter((r) => r.src !== "live" && r.end.slice(0, 7) >= termStart).map((r) => ({ ...dot(r), noRow: true }));
  const directionPre = {
    from: "2022-03", to: termStart,
    houses: [...new Set(readings.filter((r) => { const ym = r.end.slice(0, 7); return ym >= "2022-03" && ym < termStart; }).map((r) => r.house))],
    series: series.filter((m) => m.ym >= "2022-03" && m.ym < termStart),
    solo: series.filter((m) => m.ym < "2022-03"),
    polls: preDots, gapAtJoin: null, model: true,
  };
  /* Ipsos' Global Average on the panel's terms: each wave's world ratio of
     right to wrong moved by Ipsos's lean on that day – the shift the model
     gives Ipsos Australia – and split with Australia's undecided share.
     Ipsos's Australia-and-world gap is kept exactly; the assumption is the
     one any Ipsos comparison of Australia with the world makes, that its
     Australian and world samples share its lean in the same month. */
  const sb = fit.bal, su = fit.und, LG = (p) => Math.log(p / (1 - p));
  const worldAdj = IPS.filter((w) => w.globalAverage && w.globalAverage.right != null && w.start && w.end).map((w) => {
    const day = Math.round((DIR_DAY(w.start) + DIR_DAY(w.end)) / 2), slb = sb.slotOfDay.get(day), slu = su.slotOfDay.get(day);
    if (slb == null || slu == null) return null;
    const lw = LG(w.globalAverage.right / (w.globalAverage.right + w.globalAverage.wrong));
    const R = [], W = [];
    for (let i = 0; i < fit.n; i++) {
      const u = fit.logistic(su.draws[i].m[slu]), b = fit.logistic(lw - sb.draws[i].tr.Ipsos[slb]);
      R.push(100 * (1 - u) * b); W.push(100 * (1 - u) * (1 - b));
    }
    return { ym: w.month, x: dx(DIR_ISO(day)), field: w.fieldwork || null, right: r1(dmean(R)), wrong: r1(dmean(W)),
      printed: { right: w.globalAverage.right, wrong: w.globalAverage.wrong } };
  }).filter(Boolean);
  const kap = (f) => Object.fromEntries([...f.kappa].map(([h, k]) => [h, k]));
  const top = (f) => f.rows[0].th;
  console.log(`direction model: ${readings.length} readings (${[...new Set(readings.map((r) => r.house))].length} houses) in ${((Date.now() - tStart) / 1000).toFixed(1)}s`
    + ` | now R ${directionNow.right} W ${directionNow.wrong} U ${directionNow.unsure} net ${directionNow.net} ±${directionNow.netCi}`
    + ` | month ${directionNow.chg} [${directionNow.changeLo}, ${directionNow.changeHi}] P(up) ${directionNow.pUp}`
    + ` | best balance ${JSON.stringify(top(sb))} undecided ${JSON.stringify(top(su))}`
    + ((sb.edges.length || su.edges.length) ? ` | GRID EDGE balance [${sb.edges}] undecided [${su.edges}]` : "")
    + ` | κ ${JSON.stringify(kap(sb))}`);
  return { readings, direction, series, directionNow, houseEffects, effByKey, yard: { at: ydAt, line: yardLine },
    directionPre, extraDots, worldAdj, extraHouses: curHouses.filter((h) => !DIR.some((d) => d.pollster === h)) };
})();
export const dirRows = (field) => DIR.filter((d) => d[field] != null).map((d) => ({
  ym: ymOf(d.date), mid: midMs(d), x: d[field], n: dirSample(d), firm: d.pollster,
}));
export const dirHe = { right: houseEffectsFor(dirRows("right")), wrong: houseEffectsFor(dirRows("wrong")) };
/* Hoisted from below: the net series and its own house effects (a net's
   variance is a difference of two proportions', never a borrowed share's)
   serve both the headline's change test and the per-reading footprint, so
   one construction feeds every user. */
export const dirNetRows = DIR.filter((d) => d.right != null && d.wrong != null).map((d) => ({
  mid: midMs(d), x: d.right - d.wrong, n: dirSample(d), firm: d.pollster,
  pq: Math.max(0, 100 * (d.right + d.wrong) - (d.right - d.wrong) ** 2),
}));
export const dirHeNet = houseEffectsFor(dirNetRows);
/* What one reading does to today's national-direction figure, keyed
   date|pollster exactly as the poll rows' effByKey is. The headline net is a
   difference of two SHARE nowcasts, so the footprint is the difference of
   their two leave-one-out recomputes; the at-day pair (for readings outside
   today's window) works the same way on the release day itself. */
const dirEffByKey = DIRM ? DIRM.effByKey : (() => {
  const ms = new Set(MONTHS);            // current-term months only: older
                                         // readings never surface as rows
  const keyed = (field) => DIR.filter((d) => d[field] != null).map((d) =>
    ({ key: d.date + "|" + d.pollster, mid: midMs(d), x: d[field], n: dirSample(d), firm: d.pollster }));
  const rowsR = keyed("right"), rowsW = keyed("wrong");
  const curR = nowcastAdj(rowsR, dirHe.right, refNow), curW = nowcastAdj(rowsW, dirHe.wrong, refNow);
  if (!curR || !curW) return new Map();
  const hi = r1(curR.v - curW.v);
  const inWin = (key) => rowsR.some((r) => r.key === key
    && ddays(refNow, r.mid) >= 0 && ddays(refNow, r.mid) <= HL_WINDOW);
  const netAt = (rows, he, key, at) => {
    const yes = nowcastAdj(rows, he, at), no = nowcastAdj(rows.filter((q) => q.key !== key), he, at);
    return yes && no ? { yes, no } : null;
  };
  const out = new Map();
  for (const d of DIR) {
    if (d.right == null || d.wrong == null || !ms.has(ymOf(d.date))) continue;
    const key = d.date + "|" + d.pollster;
    const loR = netAt(rowsR, dirHe.right, key, refNow), loW = netAt(rowsW, dirHe.wrong, key, refNow);
    if (!loR || !loW) continue;          // the reading is the window's only one
    const eff = { lo: r1(loR.no.v - loW.no.v), hi, w: inWin(key) ? 1 : 0 };
    /* the at-day "it moved the figure when it came out" pair only when the
       day held a figure to move: this series is thin, and against a window
       of one or two readings that number would measure the window's
       turnover, not the wave's weight */
    if (!eff.w) {
      const at = new Date(d.date).getTime();
      const tR = netAt(rowsR, dirHe.right, key, at), tW = netAt(rowsW, dirHe.wrong, key, at);
      if (tR && tW && tR.yes.n >= 3 && tW.yes.n >= 3)
        eff.t = { lo: r1(tR.no.v - tW.no.v), hi: r1(tR.yes.v - tW.yes.v) };
    }
    out.set(key, eff);
  }
  return out;
})();
/* Each reading against the readings around it (§3c's construction on the
   headline's own terms: the net is the right nowcast minus the wrong one,
   each house-adjusted on its own series), and the line the chart draws.
   yd: { v, he, n } - the other readings' net at this one's fieldwork
   midpoint, and this house's net lean then (right lean minus wrong lean). */
export const dirYard = DIRM ? DIRM.yard : (() => {
  const keyed = (field) => DIR.filter((d) => d[field] != null).map((d) =>
    ({ key: d.date + "|" + d.pollster, mid: midMs(d), x: d[field], n: dirSample(d), firm: d.pollster }));
  const rowsR = keyed("right"), rowsW = keyed("wrong");
  const netAt = (t, skip) => {
    const r = weightedWithSe(aroundPts(rowsR, dirHe.right, t, skip)), w = weightedWithSe(aroundPts(rowsW, dirHe.wrong, t, skip));
    return r && w ? { v: r.v - w.v, n: Math.max(r.n, w.n) } : null;
  };
  const DAY = 86400000, ms = new Set(MONTHS);
  const first = DIR.filter((d) => ms.has(ymOf(d.date))).map(midMs);
  const g = [];
  if (first.length) { for (let d = Math.floor(Math.min(...first) / DAY); d < KF_T1; d += YARD_STEP) g.push(d); g.push(KF_T1); }
  const netV = (d, skip) => { const e = netAt(Math.min(d * DAY, refNow), skip); return e ? r1(e.v) : null; };
  const at = new Map();
  for (const d of DIR) {
    if (d.right == null || d.wrong == null || !ms.has(ymOf(d.date))) continue;
    const key = d.date + "|" + d.pollster, mid = midMs(d);
    const e = netAt(mid, key);
    if (!e) continue;
    // the line without this reading where it reaches (see §3c's patch)
    const idx = g.map((x, i) => (Math.abs(x * DAY - mid) <= HEADLINE_K.window * DAY ? i : -1)).filter((i) => i >= 0);
    at.set(key, { v: r2(e.v), he: r2(heV(dirHe.right, d.pollster, mid) - heV(dirHe.wrong, d.pollster, mid)), n: e.n,
                  ...(idx.length ? { p: { i: idx[0], v: idx.map((i) => netV(g[i], key)) } } : {}) });
  }
  const line = g.map((d) => [new Date(d * DAY).toISOString().slice(0, 10), netV(d, null)]);
  for (const y of at.values()) { const t = trimPatch(y.p, line); if (t) y.p = t; else delete y.p; }
  return { at, line };
})();
/* a lone wave carries real weight in a 21-day window of this thin series:
   its post-election window legitimately swung 8 points on one wave. Unlike
   the 2PP footprint's ±4 (ten-poll windows), the tripwire here only catches
   arithmetic pathology – past ±10 the estimator itself is suspect. */
for (const [k, eff] of dirEffByKey) {
  for (const e of [eff, ...(eff.t ? [eff.t] : [])]) {
    if (!Number.isFinite(e.lo) || !Number.isFinite(e.hi) || Math.abs(e.hi - e.lo) > 10)
      throw new Error(`direction footprint out of range (${k}): ${JSON.stringify(e)}`);
  }
}
// Who actually asks this question, most-active first – derived rather than
// written into the copy, so the panel can't claim a house that has stopped
// polling it (or miss one that has started). Recency-scoped via creditHouses:
// chart-span alone still credited Freshwater eleven months after its last
// reading.
export const MONTH_SET = new Set(MONTHS);
/* federally the line is built from Ipsos's and McKinnon's readings too
   (§5m), so they are credited beside the direction[] houses */
const DIR_CREDIT = DIR.filter((d) => MONTH_SET.has(ymOf(d.date))).map((d) => ({ pollster: d.pollster, date: d.date }))
  .concat(DIRM ? DIRM.extraDots.map((d) => ({ pollster: d.pollster, date: d.released })) : []);
export const directionHouses = creditHouses(DIR_CREDIT, (d) => d.pollster, (d) => Date.parse(d.date));
// The caption's name-list takes the same houses plus any STOPPED contributors,
// listed last as "Name (inactive)" – directionHouses stays the active count
// for the How-to-read line ("Only N houses ask this question").
export const directionHousesAll = creditHousesWithStopped(DIR_CREDIT, (d) => d.pollster, (d) => Date.parse(d.date));
// The month each STOPPED house went quiet on this question - one past its
// last direction reading - so the caption can date "became inactive in …"
// instead of a bare "has stopped asking". Keyed by firm, "YYYY-MM".
const dirLastYm = {};
for (const d of DIR) {
  if (!MONTH_SET.has(ymOf(d.date)) || !STOPPED_HOUSES.has(d.pollster)) continue;
  const ym = ymOf(d.date);
  if (!(d.pollster in dirLastYm) || ym > dirLastYm[d.pollster]) dirLastYm[d.pollster] = ym;
}
export const directionStoppedSince = {};
for (const [f, ym] of Object.entries(dirLastYm)) {
  const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5));
  directionStoppedSince[f] = m === 12 ? (y + 1) + "-01" : y + "-" + String(m + 1).padStart(2, "0");
}
// The favourability houses present in the approval series. Fav is per-row,
// not per-house: favFirms' rows are fav through and through, but Resolve's
// likeability rides its approval rows as detail.fav (and Hanson pre-Jul-2026
// in her positional slot via the resolve|han override) - the monthly lines,
// the current readings and the gap rails all pool those alt readings onto
// the fav line, so the roster counts a house wherever a row carries a
// favourability READING (metric exists and has a value), not wherever the
// firm is classed a favourability house. Same treatment: current houses in
// creditHouses order, any stopped house last as "Name (inactive)".
export const favHouses = creditHousesWithStopped(
  appr.filter((r) =>
    APPR_SLOTS.some(([, lk]) => metricOf(r.firm, lk, r.date) === "fav" && r[lk] != null) ||
    !!(r.splits && r.splits.fav && APPR_SLOTS.some(([, lk]) => r.splits.fav[lk] != null))),
  (r) => r.firm, (r) => Date.parse(r.date));
// The complement roster: the net-APPROVAL houses of the approval series.
// The federal page's net-mode copies name them; the same window and
// "(inactive)" tail apply.
export const apprHouses = creditHousesWithStopped(
  appr.filter((r) => !FAV_FIRMS.has(canonFirm(r.firm))),
  (r) => r.firm, (r) => Date.parse(r.date));
// Every published reading behind the monthly line, for the panel's scatter.
// Taken from the direction series rather than from the poll rows, because a
// few waves asked this question without publishing voting intention and so
// have no poll row to hang on – plotting only the joined ones would quietly
// drop them from a chart that DOES average them.
// Field names match what the chart tooltip reads off a scatter point
// (pollster / dateLabel / sample), so a direction dot identifies its poll the
// same way a 2PP or primary dot does. Sample is joined from the voting-intention
// poll where there is one; direction-only waves carry what their writer filed
// (SEC Newgate publishes its n in the methodology block), null where neither
// has it.
export const directionPolls = DIR
  .filter((d) => MONTH_SET.has(ymOf(d.date)))
  .map((d) => {
    const p = POLL_BY_KEY.get(d.date + "|" + d.pollster);
    return {
      x: dx(d.date), ym: ymOf(d.date), pollster: d.pollster,
      dateLabel: fwLabel(d.dateStart, d.date), released: d.date,
      ...(d.dateStart ? { fmid: fmidIso(d.dateStart, d.date) } : {}),
      sample: (p && p.sample) || d.sample || null,
      right: d.right, wrong: d.wrong, unsure: d.unsure,
    };
  })
  .sort((a, b) => a.x - b.x);
if (DIRM) { directionPolls.push(...DIRM.extraDots); directionPolls.sort((a, b) => a.x - b.x); }
export const dirRight = monthlyAdj(dirRows("right"), dirHe.right);
const dirWrong = monthlyAdj(dirRows("wrong"), dirHe.wrong);
export const dirWrongBy = new Map(dirWrong.map((m) => [m.ym, m]));
/* Poll-level readings, keyed onto the poll each was asked in so the archive
   table can show the rows the monthly line above is built from, each with the
   firm's movement on its OWN previous reading (houses differ enough that a
   cross-house change would be noise). Readings from waves that published no
   voting intention have no poll row to key onto – the archive's row set is
   polls that measured voting intention – so those become rows of their own on
   the direction facet (directionOnlyPolls below). */
export const DIR_BY = new Map();
{
  const last = {};
  for (const d of [...DIR].sort((a, b) => a.date.localeCompare(b.date))) {
    const net = r1(d.right - d.wrong);
    const prev = last[d.pollster];
    DIR_BY.set(d.date + "|" + d.pollster, {
      right: d.right, wrong: d.wrong, unsure: d.unsure, net,
      ...(dirEffByKey.has(d.date + "|" + d.pollster) ? { eff: dirEffByKey.get(d.date + "|" + d.pollster) } : {}),
      ...(dirYard.at.has(d.date + "|" + d.pollster) ? { yd: dirYard.at.get(d.date + "|" + d.pollster) } : {}),
      // unsure moves on the house's last reading too, so the facet's three
      // share columns each carry their change (a two-answer house's 0 has none)
      ...(prev ? { chg: { net: r1(net - prev.net), right: r1(d.right - prev.right),
                          wrong: r1(d.wrong - prev.wrong),
                          ...(d.unsure > 0 && prev.unsure > 0 ? { unsure: r1(d.unsure - prev.unsure) } : {}) }, ref: prev.date } : {}),
    });
    last[d.pollster] = { net, right: d.right, wrong: d.wrong, unsure: d.unsure, date: d.date };
  }
}

/* Each house's client as the archive table prints it, off its polls[] rows
   (latest wave's figure wins). OWN_RELEASES are the houses that publish these
   questions in their own reports; any other house with no client recorded
   carries none, and the page says the publisher isn't stated. Needed here because a direction-only wave
   has no poll row to copy the label from. */
const OWN_RELEASES = new Set(["SEC Newgate", "Ipsos", "Morning Consult", "Essential"]);
const CLIENT_BY_HOUSE = new Map(), OUTLET_BY_HOUSE = new Map();
for (const p of POLLS)
  if (p.client && p.client !== NO_CLIENT) CLIENT_BY_HOUSE.set(p.pollster, p.client);
// the outlet that runs a house's own poll, as The Guardian does Essential's
for (const p of POLLS) if (p.pollster === "Essential" && p.publisher) OUTLET_BY_HOUSE.set(p.pollster, p.publisher);

/* The readings above from waves with no voting-intention poll to join onto,
   as rows of their own for the archive table's direction facet – SEC Newgate,
   which asks only this question, is on file for exactly this, and Essential's
   three national-mood-only waves of May–Aug 2025 (its VI series paused
   between the election and the 2025-09-30 wave) join by the same rule.
   Shaped like an individualPolls row, with empty stubs where the wave
   measured nothing (p / appr), and merged by house+date so one report can
   carry both mood and ratings. Preferred-PM enrichment is applied after
   its helper definitions below. The historic dataset key stays for consumers;
   the facets include each supplemental row only for measures it owns. */
const auxiliaryWaves = new Map();
for (const d of DIR) {
  if (d.date < ELECTION.date || POLL_BY_KEY.has(d.date + "|" + d.pollster)) continue;
  const w = auxiliaryWaves.get(d.date + "|" + d.pollster) || { date: d.date, pollster: d.pollster };
  w.direction = d;
  auxiliaryWaves.set(d.date + "|" + d.pollster, w);
}
for (const a of APPR_BY.values()) {
  if (a.date < ELECTION.date || POLL_BY_KEY.has(a.date + "|" + a.firm)) continue;
  const w = auxiliaryWaves.get(a.date + "|" + a.firm) || { date: a.date, pollster: a.firm };
  w.approval = a;
  auxiliaryWaves.set(a.date + "|" + a.firm, w);
}
export const directionOnlyPolls = [...auxiliaryWaves.values()].map((w) => {
  const d = w.direction || {}, a = w.approval || {};
  const ym = ymOf(w.date), fym = d.dateStart ? ymOf(d.dateStart) : null;
  const field = fwLabel(d.dateStart, w.date);
  const meta = Object.keys(d).length ? d : a;
  return {
    ym, x: mx(ym) + (dayOf(w.date) - 15) / 365, day: dayOf(w.date),
    pollster: w.pollster,
    ...(fym != null && fym !== ym ? { fym } : {}),
    field, dateLabel: field, released: w.date, sample: d.sample ?? a.sample ?? null,
    ...(d.dateStart ? { fmid: fmidIso(d.dateStart, w.date) } : {}),
    ...(meta.url ? { url: meta.url } : {}),
    ...(meta.published ? { published: meta.published } : {}),
    ...(meta.methodUrl ? { methodUrl: meta.methodUrl } : {}),
    ...(d.sampleEff != null ? { sampleEff: d.sampleEff } : {}),
    // a one-off commissioned by someone other than the house's usual outlet
    // names its own client on the direction row (Freshwater for GIIA, Aug 2026)
    client: clientLabel(d.client) || CLIENT_BY_HOUSE.get(w.pollster) || (OWN_RELEASES.has(w.pollster) ? SELF_PUBLISHED : null),
    ...(!d.client && OUTLET_BY_HOUSE.has(w.pollster) ? { outlet: OUTLET_BY_HOUSE.get(w.pollster) } : {}),
    p: {}, appr: buildAppr(w.date, w.pollster), chg: null,
    ...(d.right != null ? { dir: DIR_BY.get(w.date + "|" + w.pollster) } : {}),
  };
}).sort((a, b) => a.x - b.x || a.released.localeCompare(b.released));

/* ---- 5dh. national direction BACK HISTORY, one house at a time ----------
   data/direction-history.json (rebuilt by .build/backfill-direction-history.mjs)
   carries each house's printed waves before the live direction[] file opens:
   Roy Morgan's tables and sourced releases, SEC Newgate's reprinted national
   chart (series colours identify right/wrong even when they cross), and
   RedBridge's image trend, independently read in two reports. The live rows
   above take over from there — Essential's national-mood question starts June
   2022 — so EVERY house's run is monthly means of its own printed waves,
   nothing pooled across houses, nothing house-effect adjusted and no
   confidence interval (those are the pooled model's, above; this is the
   published record, as the confidence panel's §5l deep series is). A month
   no wave printed stays absent rather than being filled in. Where the two
   files know the same wave, the live row is the one counted. */
export const dirHistory = (() => {
  if (JUR) return null;            // federal history only; /vic/ has its own run
  const file = path.join(ROOT, "data", "direction-history.json");
  const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : { waves: [] };
  const rows = old.waves.filter((w) => (w.end || w.published || w.month) && (w.right != null || w.wrong != null))
    .map((w) => ({
      // Reprinted house series give an exact month, not fieldwork days. The
      // mid-month date is chart geometry only; `month` stays the identity.
      date: w.end || w.published || `${w.month}-15`, month: w.month,
      pollster: w.pollster || "Roy Morgan", sample: w.sample ?? null,
      right: w.right, wrong: w.wrong,
      unsure: w.unsure != null ? w.unsure : w.right != null && w.wrong != null
        ? Math.max(0, r1(100 - w.right - w.wrong)) : null,
      ...(w.question ? { question: w.question, rightLabel: w.rightLabel, wrongLabel: w.wrongLabel } : {}),
      // a table row duplicating a live wave on figures alone still drops out
      key: `${w.month || w.end}|${w.right}|${w.wrong}`,
    }));
  const liveKeys = new Set(DIR.map((d) => `${d.month || d.date}|${d.right}|${d.wrong}`));
  const byHouse = new Map();
  for (const w of rows) if (!liveKeys.has(w.key)) {
    if (!byHouse.has(w.pollster)) byHouse.set(w.pollster, []);
    byHouse.get(w.pollster).push(w);
  }
  for (const d of DIR) {
    if (d.right == null || d.wrong == null) continue;
    if (!byHouse.has(d.pollster)) byHouse.set(d.pollster, []);
    byHouse.get(d.pollster).push({ date: d.date, right: d.right, wrong: d.wrong,
      unsure: d.unsure != null ? d.unsure : Math.max(0, r1(100 - d.right - d.wrong)) });
  }
  const houses = {}, wordings = {};
  for (const [house, ws] of byHouse) {
    const months = new Map();
    for (const w of ws) {
      const ym = w.month || ymOf(w.date);
      if (!months.has(ym)) months.set(ym, { ym, n: 0, right: 0, wrong: 0, unsure: 0, rn: 0, wn: 0, un: 0, samples: [] });
      const m = months.get(ym);
      m.n++;
      if (w.right != null) { m.rn++; m.right += w.right; }
      if (w.wrong != null) { m.wn++; m.wrong += w.wrong; }
      if (w.unsure != null) { m.un++; m.unsure += w.unsure; }
      if (w.sample != null) m.samples.push(w.sample);
      if (w.question) wordings[house] = { question: w.question, rightLabel: w.rightLabel, wrongLabel: w.wrongLabel };
    }
    const pts = [...months.values()].sort((a, b) => a.ym.localeCompare(b.ym)).map((m) => ({
      ym: m.ym, x: mx(m.ym), n: m.n,
      right: m.rn ? r1(m.right / m.rn) : null,
      wrong: m.wn ? r1(m.wrong / m.wn) : null,
      unsure: m.un ? r1(m.unsure / m.un) : null,
      ...(m.samples.length ? { samples: m.samples } : {}),
      ...(wordings[house] || {}),
    }));
    if (pts.length) houses[house] = pts;
  }
  if (!Object.keys(houses).length) return null;
  const all = Object.values(houses).flat();
  return { houses, wordings, from: all.reduce((a, p) => (p.ym < a ? p.ym : a), all[0].ym),
    sources: old.sources || [] };
})();

/* ---- 5di. Ipsos Australia-and-world national direction. What Worries the
   World publishes Australia and its own global average, not an estimate we
   can average together again. Quantiles are over participating COUNTRIES
   only, each country's net direction, excluding that global average. */
export const directionWorld = (() => {
  if (JUR) return null;
  const file = path.join(ROOT, "data", "ipsos-direction.json");
  if (!fs.existsSync(file)) return null;
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  const q = (sorted, p) => {
    const at = (sorted.length - 1) * p, lo = Math.floor(at), hi = Math.ceil(at);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
  };
  const waves = [];
  for (const w of doc.waves || []) {
    const ym = w.month, au = w.australia, world = w.globalAverage;
    if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(ym || "")) throw new Error(`Ipsos direction: bad month ${ym}`);
    for (const [who, r] of [["Australia", au], ["Global average", world]]) {
      if (r == null || ![r.right, r.wrong].every((v) => Number.isFinite(v) && v >= 0 && v <= 100))
        throw new Error(`Ipsos ${ym}: no complete printed split for ${who}`);
      if (r.sample != null && (!Number.isInteger(r.sample) || r.sample <= 0))
        throw new Error(`Ipsos ${ym}: invalid n for ${who}`);
    }
    const nets = (w.countries || []).filter((c) => Number.isFinite(c.right) && Number.isFinite(c.wrong))
      .map((c) => c.right - c.wrong).sort((a, b) => a - b);
    const band = nets.length >= 4 ? {
      n: nets.length,
      p10: q(nets, 0.1), q25: q(nets, 0.25), p50: q(nets, 0.5), p75: q(nets, 0.75), p90: q(nets, 0.9),
    } : null;
    waves.push({ ym, x: mx(ym),
      auRight: au.right, auWrong: au.wrong, auNet: r1(au.right - au.wrong), auN: au.sample ?? null,
      ...(au.sampleApprox ? { auSampleApprox: true } : {}),
      worldRight: world.right, worldWrong: world.wrong, worldNet: r1(world.right - world.wrong), worldN: world.sample ?? null,
      band, fieldwork: w.fieldwork || null, start: w.start ?? null, end: w.end ?? null,
      source: w.source || doc.source || "Ipsos What Worries the World",
      url: w.sourceUrl || w.url || null });
  }
  waves.sort((a, b) => a.ym.localeCompare(b.ym));
  return { waves, source: doc.source || "Ipsos What Worries the World" };
})();

// Lowy asks about national satisfaction with a distinct question wording.
// Its observations sit in the main chart's separate-wording lane, never the
// pooled estimator, Ipsos' global average or its country distributions.
export const directionLowy = JUR ? null : (() => {
  const file = path.join(ROOT, "data", "lowy-direction.json");
  if (!fs.existsSync(file)) return null;
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  return { ...doc, waves: doc.waves.map((w) => ({ ...w, x: dx(w.end) })) };
})();
