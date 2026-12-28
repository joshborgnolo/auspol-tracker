/* Preferences as respondents allocated them, against last-election flows and the count. The preference
   flows page draws it: every poll since 1993, a month or a quarter at a time, and each election's final polls,
   as two-party error.

   A poll's implied flow is (its Labor two-party figure less Labor's primary) over everyone who voted
   for neither Labor nor the Coalition: the share of all those preferences it sent to Labor. Both
   figures are printed rounded, so one poll is good to a few points and the page reads medians.

   Which figures are respondent-allocated:
   - Roy Morgan: the alp column of data/roymorgan-two-party-preferred.csv (flow_alp is last-election);
     the current term's from data/polls.json (tpp_alp, against tpp_flows).
     Before the 1996 election, data/polls.json's cyclePolls. No report found states the method for
     1993-95; the figures don't follow the 1993 count's flows, so they are read as respondents' own, and
     the page says so. Morgan was asking second preferences by March 1996.
   - ACNielsen 2007-12: tpp_alp ("by how respondents said"), against tpp_flow_alp.
   - Ipsos: the five waves in data/history-polls-2004-2025.json that print a respondent pair.
   - At the 2004 finals Newspoll's and ACNielsen's published figures were respondent-allocated (Bonham,
     "Wonk Central: the track record of last-election preferences", 2015).
   - At the 2022 and 2025 finals Resolve's and RedBridge's were. Newspoll's 2019 and 2025 figures are
     its own modelled flows, not respondents', and are shown apart.
   Last-election flows are data/flow-lef.json's, on the same poll's primaries, unless the pollster
   printed its own.

   The heads, by rule:
   - Over time: the widest quarter, of those whose gap from last-election flows clears 1.96 standard
     errors over three polls or more; with none, say the two have stayed close.
   - Final polls: a paired t-test, election by election, of the pollsters' pooled respondent miss
     against last-election flows' miss; only a significant difference names a winner. */
import { yearOf } from "../model2/levels.mjs";
import { parseCsv } from "../build-trove-leadership.mjs";

const ELECTIONS = ["1993", "1996", "1998", "2001", "2004", "2007", "2010", "2013", "2016", "2019", "2022", "2025"];
/* whose final polls carried a respondent-allocated figure */
const FINALISTS = {
  1996: ["Morgan"], 1998: ["Morgan"], 2001: ["Morgan"], 2004: ["Morgan", "Newspoll", "ACNielsen"], 2007: ["Morgan", "ACNielsen"],
  2010: ["Morgan", "ACNielsen"], 2013: ["Morgan"], 2016: ["Ipsos"], 2019: ["Morgan"], 2022: ["Morgan", "Resolve Strategic"], 2025: ["Morgan", "RedBridge/Accent"],
};
/* a final poll is one ending within two weeks of polling day */
const FINAL_DAYS = 14;
/* RedBridge's final 2025 report prints both methods at 53-47 (accent-research.com, final week) */
const PRINTED = { "RedBridge/Accent|2025": 53 };
const NAMES = { Morgan: "Roy Morgan", "RedBridge/Accent": "RedBridge", "Resolve Strategic": "Resolve" };
const T975 = [null, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086];

const num = (v) => { const n = Number.parseFloat(v); return Number.isFinite(n) ? n : null; };
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100 + 0;
const mean = (a) => a.reduce((t, v) => t + v, 0) / a.length;
const median = (a) => { const s = [...a].sort((p, q) => p - q), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const sdev = (a) => { const m = mean(a); return Math.sqrt(a.reduce((t, v) => t + (v - m) ** 2, 0) / (a.length - 1)); };
const addDays = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const list = (a) => (a.length < 3 ? a.join(" and ") : a.slice(0, -1).join(", ") + ", and " + a[a.length - 1]);
const table = (text) => { const [head, ...rows] = parseCsv(text); return rows.map((r) => Object.fromEntries(head.map((k, i) => [k, r[i] ?? ""]))); };

/* every poll with both readings, and each election's flow as counted */
export function respondentSeries({ polls: P, lef: FL, morganPrimary, morganTpp, acnielsen, history }) {
  const elDate = (y) => P.elections["e" + y].date;
  /* the flows counted at the election that opened the term holding a date */
  const lefOn = (date, alp, lnp, grn, onp) => {
    const year = ELECTIONS.filter((y) => date > elDate(y)).pop();
    const t = FL[year], f = t.f, m = 100 - alp - lnp;
    if ("minor" in f) return alp + m * f.minor + t.anchor;
    const g = grn || 0, o = "onp" in f ? onp || 0 : 0;
    return alp + g * f.grn + o * (f.onp || 0) + (m - g - o) * f.oth + t.anchor;
  };
  const flow = (tpp, alp, lnp) => (tpp - alp) / (100 - alp - lnp) * 100;
  /* one poll, or null where a figure is missing or the minor vote is too small for a flow to mean much */
  const make = (h, d, tpp, alp, lnp, grn, onp, printed = null) => {
    if (tpp == null || alp == null || lnp == null || 100 - alp - lnp < 8) return null;
    const f = r1(flow(tpp, alp, lnp));
    if (!(f > 20 && f < 100)) return null;
    return { h, d, f, lf: r1(flow(printed ?? lefOn(d, alp, lnp, grn, onp), alp, lnp)) };
  };
  const waves = [];
  const add = (...args) => { const w = make(...args); if (w) waves.push(w); };

  for (const r of P.cyclePolls["1996"] || [])
    if ((r.firm === "Morgan" || r.firm === "Morgan (second series)") && r.date > elDate("1993") && r.date < elDate("1996"))
      add("Roy Morgan", r.date, r.tpp_alp ?? null, r.alp, r.lnp, r.grn, r.onp, r.tpp_alp_flow ?? null);

  const prim = new Map();
  for (const r of table(morganPrimary)) {
    if (r.election === "1" || num(r.alp) == null || num(r.coalition) == null) continue;
    if (!prim.has(r.date)) prim.set(r.date, []);
    prim.get(r.date).push(r);
  }
  for (const r of table(morganTpp)) {
    if (r.election === "1" || r.date <= elDate("1996")) continue;
    const near = prim.get(r.date) || prim.get(addDays(r.date, -1));
    if (!near) continue;
    const p = near.find((x) => x.mode === r.mode) || near[0];
    add("Roy Morgan", r.date, num(r.alp), num(p.alp), num(p.coalition), num(p.greens), num(p.one_nation), num(r.flow_alp));
  }
  /* past the archive's end, the site's own Roy Morgan rows */
  for (const r of P.polls)
    if ((r.pollster || "").startsWith("Roy Morgan") && r.tpp_alp != null && r.date > elDate("2025"))
      add("Roy Morgan", r.date, r.tpp_alp, r.alp, r.lnp, r.grn, r.onp, r.tpp_flows ?? null);
  for (const r of table(acnielsen))
    if (r.election !== "1" && num(r.tpp_flow_alp) != null)
      add("ACNielsen", r.date, num(r.tpp_alp), num(r.alp), num(r.coalition), num(r.greens), num(r.one_nation), num(r.tpp_flow_alp));

  const cycle = (year, firm, from, to) => (P.cyclePolls[year] || []).filter((r) => r.firm === firm && from <= r.date && r.date <= to && r.alp != null && r.tpp_alp != null);
  for (const w of history.respondentAllocatedTwoParty.waves) {
    const c = cycle(w.end < elDate("2016") ? "2016" : "2019", "Ipsos", addDays(w.end, -2), addDays(w.end, 2)).pop();
    if (c) add("Ipsos", w.end, w.alp, c.alp, c.lnp, c.grn, c.onp, c.tpp_alp);
  }
  waves.sort((a, b) => a.d.localeCompare(b.d) || a.h.localeCompare(b.h));

  const elections = ELECTIONS.slice(1).map((year, i) => {
    const e = P.elections["e" + year], minor = 100 - e.alp - e.lnp;
    /* 2PP points, plus too kind to Labor: the previous election's flows on this one's primaries */
    return { year: +year, from: elDate(ELECTIONS[i]), date: e.date, flow: r1(flow(e.tpp_alp, e.alp, e.lnp)), minor: r2(minor), lefErr: FL[ELECTIONS[i]].backtest.err };
  });

  /* each election's final polls: a pollster's mean shift from last-election flows moves its miss */
  const finals = (year, house, date) => {
    const from = addDays(date, -FINAL_DAYS), to = addDays(date, -1);
    /* Roy Morgan led with last-election flows at the 2022 finals, so the respondent column is read from 2022 */
    if (house === "Ipsos" || (house === "Morgan" && year >= 2022))
      return waves.filter((w) => w.h === (house === "Ipsos" ? "Ipsos" : "Roy Morgan") && from <= w.d && w.d <= to);
    const firms = house === "Morgan" ? ["Morgan", "Roy Morgan", "Morgan (second series)"] : [house];
    return firms.flatMap((firm) => cycle(String(year), firm, from, to))
      .map((r) => make(house, r.date, r.tpp_alp, r.alp, r.lnp, r.grn, r.onp, PRINTED[house + "|" + year] ?? r.tpp_alp_flow ?? null)).filter(Boolean);
  };
  for (const e of elections) {
    const err = (shift) => r2(e.lefErr + shift / 100 * e.minor);
    const shifts = (houses) => houses.map((house) => ({ house, got: finals(e.year, house, e.date) })).filter((h) => h.got.length)
      .map((h) => ({ house: h.house, shift: mean(h.got.map((w) => w.f - w.lf)) }));
    const by = shifts(FINALISTS[e.year]);
    e.by = by.map((h) => ({ house: NAMES[h.house] || h.house, err: err(h.shift) }));
    e.resp = by.length ? err(mean(by.map((h) => h.shift))) : null;
    /* the two elections where Newspoll set its own One Nation flow */
    if (e.year === 2019 || e.year === 2025) { const [np] = shifts(["Newspoll"]); if (np) e.newspoll = err(np.shift); }
  }
  /* what each group's counted flow moved since the election before, in two-party points */
  for (const [i, e] of elections.entries()) {
    const was = FL[ELECTIONS[i]].f, now = (FL[e.year] || {}).f, p = P.elections["e" + e.year];
    if (!now || !("onp" in was) || !("onp" in now)) continue;
    e.moved = { onp: r2((now.onp - was.onp) * p.onp), rest: r2((now.grn - was.grn) * p.grn + (now.oth - was.oth) * (100 - p.alp - p.lnp - p.grn - p.onp)) };
  }
  return { waves, elections };
}

/* ---------- over time ---------- */
export function overTimeHead(widest) {
  return widest
    ? `Respondents’ preferences have strayed up to ${Math.round(Math.abs(widest.gap))} points from last-election flows`
    : "Respondents’ preferences have stayed close to last-election flows";
}
export function overTime(S) {
  const quarters = new Map();
  for (const w of S.waves) {
    const y = +w.d.slice(0, 4), q = Math.floor((+w.d.slice(5, 7) - 1) / 3), k = y * 4 + q;
    if (!quarters.has(k)) quarters.set(k, { x: y + (q + .5) / 4, y, q, w: [] });
    quarters.get(k).w.push(w);
  }
  const Q = [...quarters.entries()].sort((a, b) => a[0] - b[0]).map(([, o]) => {
    const gaps = o.w.map((w) => w.f - w.lf);
    return { x: r2(o.x), label: ["January–March", "April–June", "July–September", "October–December"][o.q] + " " + o.y,
      n: o.w.length, resp: r1(median(o.w.map((w) => w.f))), lef: r1(median(o.w.map((w) => w.lf))), gap: r1(median(gaps)),
      clear: o.w.length >= 3 && Math.abs(mean(gaps)) > 1.96 * sdev(gaps) / Math.sqrt(o.w.length) };
  });
  const widest = Q.filter((q) => q.clear).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))[0] || null;
  return {
    head: overTimeHead(widest),
    dek: `% of minor-party and independent preferences going to Labor, ${S.waves[0].d.slice(0, 4)} to now`,
    q: Q.map(({ clear, gap, ...q }) => q),
    /* every poll: [date, flow, house, last-election flow]; drawn faint, and the chart's months are worked from them */
    dots: S.waves.map((w) => [w.d, w.f, w.h, w.lf]),
    /* each count, drawn across the term it closed */
    counted: S.elections.map((e) => ({ year: e.year, from: e.from, to: e.date, v: e.flow })),
  };
}

/* ---------- where One Nation's preferences stand (the preference flows page) ----------
   The counts, the surveys and the line through them are model2/data/evidence.json's (model2/levels.mjs
   fits it). `used` is the flow the site's two-party figures apply: the head says where the line is only
   when its 95% interval leaves that figure out, and otherwise that nothing has clearly moved. */
export function onFlow(E, used, past = []) {
  const logit = (p) => Math.log(p / (1 - p)), inv = (x) => 1 / (1 + Math.exp(-x));
  /* the file holds the 68% edges; widened on the log-odds scale they are the 95% ones */
  const edge = (q, k) => inv(logit(q.v) + 1.96 * (logit(q[k]) - logit(q.v)));
  const pc = (v) => r1(v * 100);
  const line = E.onLine.map((q) => [q.x, pc(q.v), pc(edge(q, "lo")), pc(edge(q, "hi"))]);
  const [, v, lo, hi] = line[line.length - 1], was = r1(used * 100);
  return {
    head: was < lo || was > hi
      ? `About ${Math.round(v)} in 100 One Nation voters now put Labor ahead of the Coalition`
      : "No significant change since 2025 in how One Nation voters split their preferences",
    line,
    points: E.onPoints.map((q) => ({ kind: q.kind, d: q.d, x: q.x, v: pc(q.v), label: q.label, ...(q.st && q.kind === "survey" ? { vic: 1 } : {}), ...(q.n ? { n: q.n } : {}) }))
      /* surveys from before the model's (data/onp-flow-past.json): drawn, not weighed */
      .concat(past.map((q) => ({ kind: "survey", d: q.d, x: yearOf(q.d), v: q.toLabor, label: q.pollster, old: 1, ...(q.n ? { n: q.n } : {}), ...(q.when ? { when: q.when } : {}) })))
      .sort((a, b) => a.d.localeCompare(b.d)),
    used: was, counts: Math.round(E.onNow.counts.v * 100),
  };
}

/* ---------- the final polls (the preference flows page) ---------- */
export function finalHead(elections) {
  const d = elections.filter((e) => e.resp != null).map((e) => Math.abs(e.lefErr) - Math.abs(e.resp)), n = d.length;
  const clear = n >= 3 && Math.abs(mean(d)) > (T975[n - 1] || 1.96) * sdev(d) / Math.sqrt(n);
  if (!clear) return "No significant difference between asking voters and last-election flows";
  return mean(d) > 0 ? "Asking voters has significantly beaten last-election flows" : "Last-election flows have significantly beaten asking voters";
}
/* Newspoll's own One Nation flow against last-election flows: the years it did better, and worse.
   Where it did worse although One Nation's preferences did move, because the other groups' moved the
   other way by more, that is said too */
export function newspollLine(elections) {
  const tried = elections.filter((e) => e.newspoll != null);
  const gap = (e) => Math.abs(e.lefErr) - Math.abs(e.newspoll);
  const better = tried.filter((e) => gap(e) > .05), worse = tried.filter((e) => gap(e) < -.05);
  if (!better.length && !worse.length) return "";
  const years = (a) => list(a.map((e) => String(e.year)));
  const said = [better.length ? "beat last-election flows in " + years(better) : "",
    worse.length ? "lost to " + (better.length ? "them" : "last-election flows") + " in " + years(worse) : ""].filter(Boolean).join(" and ");
  const last = worse[worse.length - 1], m = last && last.moved;
  const offset = m && m.onp * m.rest < 0 && Math.abs(m.rest) > Math.abs(m.onp)
    ? `, when the Greens’ and others’ preferences moved ${m.rest > 0 ? "towards" : "away from"} Labor by more than One Nation’s moved ${m.onp < 0 ? "away" : "towards it"}` : "";
  return `Newspoll’s own One Nation flow ${said}${offset}.`;
}
/* the same verdict in a phone's room */
export function newspollShort(elections) {
  const gap = (e) => Math.abs(e.lefErr) - Math.abs(e.newspoll);
  const years = (f) => list(elections.filter((e) => e.newspoll != null && f(gap(e))).map((e) => String(e.year)));
  const better = years((g) => g > .05), worse = years((g) => g < -.05);
  const said = [better && "better in " + better, worse && "worse in " + worse].filter(Boolean).join(", ");
  return said ? `Newspoll’s own One Nation flow did ${said}.` : "";
}
export function finalErrors(S) {
  const E = S.elections;
  const resp = mean(E.filter((e) => e.resp != null).map((e) => Math.abs(e.resp))).toFixed(1), lef = mean(E.map((e) => Math.abs(e.lefErr))).toFixed(1);
  return {
    head: finalHead(E),
    dek: `Two-party points of each election’s final-poll miss from preferences alone, ${E[0].year}–${E[E.length - 1].year}; `
      + (resp === lef ? `both average ${lef}` : `respondents average ${resp}, last-election flows ${lef}`),
    newspoll: newspollLine(E),
    newspollShort: newspollShort(E),
    rows: [...E].reverse().map((e) => ({ year: e.year, lef: e.lefErr, resp: e.resp, by: e.by, ...(e.newspoll != null ? { np: e.newspoll } : {}) })),
  };
}
