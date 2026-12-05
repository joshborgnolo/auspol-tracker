/* The preference flows page's figures (/dawn/preference-flows/): what voters tell pollsters about
   their preferences when asked to choose (D.flowForced: RedBridge/Accent's monthly forced choice
   and DemosAU's quarterly MRP), what the site assumes (D.flowTables, the flows its implied
   two-party figures read), the counts that have tested the pairings (the 2025 election's classic
   seats and flowForced.bys), and how far pollsters' own two-party figures have moved from fixed
   flows (D.flowDrift, D.flowDriftOn, gen-data's own measure). The battery that says whether a
   group's answers have moved is the main site's (menu-lines.js AP.flowStory: one slope per voter
   group, Holm's correction across them), run here by the disagreement page's engine.

   The heads, by rule:
   - A contest's chart: the groups whose answers the battery says have moved, since their first
     wave; none, "no group's answer has clearly changed". A contest the battery cannot test (too
     few waves) says so.
   - The counts: the 2025 count for Labor against the Coalition; against One Nation, how few federal
     counts have tested the pairing; none for the Coalition against One Nation.
   - The record: see histHead, below.
   - The drift: a contest's current move is said only when it clears its own 95% margin. */
import { engine } from "./disagree-data.mjs";

const MONF = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const r1 = (v) => Math.round(v * 10) / 10;
const r4 = (v) => Math.round(v * 10000) / 10000;
const monthOf = (ym) => MONF[+ym.slice(5, 7) - 1];
const list = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const PARTY = {
  alp: { name: "Labor", the: "Labor", color: "var(--alp)", hero: "var(--h-alp)" },
  lnp: { name: "Coalition", the: "the Coalition", color: "var(--lnp)", hero: "var(--h-lnp)" },
  onp: { name: "One Nation", the: "One Nation", color: "var(--on)", hero: "var(--h-on)" },
  grn: { name: "Greens", the: "the Greens", color: "var(--grn)", hero: "var(--h-grn)" },
  oth: { name: "Other", the: "other voters", color: "var(--oth)", hero: "var(--h-oth)" },
};
/* the contests: A is the side a figure counts to, and the voter groups asked */
export const CONTESTS = [
  { id: "co", a: "alp", r: "lnp", tab: "Labor v Coalition", cohorts: ["grn", "onp", "oth"] },
  { id: "on", a: "alp", r: "onp", tab: "Labor v One Nation", cohorts: ["coal", "grn", "oth"] },
  { id: "ln", a: "lnp", r: "onp", tab: "Coalition v One Nation", cohorts: ["alp", "grn", "oth"] },
];
const COHORT = { coal: "lnp", grn: "grn", onp: "onp", oth: "oth", alp: "alp" };
export const COHORT_NAME = { coal: "Coalition voters", grn: "Greens voters", onp: "One Nation voters", oth: "Other voters", alp: "Labor voters" };

export function movedHead(c, moved, testable) {
  if (!testable) return "Too few polls yet to say whether these answers have moved";
  if (!moved.length) return "No group’s answer has clearly changed since the first polls";
  const A = PARTY[c.a].the;
  if (moved.length === 1) {
    const m = moved[0];
    return COHORT_NAME[m.ck] + " say they would now send " + A + " " + (m.up ? "more" : "fewer") + " preferences than in " + monthOf(m.ym);
  }
  if (moved.every((m) => m.up === moved[0].up)) return cap(list(moved.map((m) => COHORT_NAME[m.ck].replace(/ voters$/, "")))) + " voters have all moved " + (moved[0].up ? "towards " : "away from ") + A + " since " + monthOf(moved[0].ym);
  return "Voters’ answers have moved since " + monthOf(moved[0].ym) + ", in different directions";
}
export function countsHead(c, bys) {
  if (c.id === "co") return "The 2025 count is the one full measure of Labor against the Coalition";
  if (c.id === "ln") return "No count has tested the Coalition against One Nation";
  const federal = bys.filter((b) => b.kind === "count");
  return federal.length === 1 ? "Only one federal seat has counted Labor against One Nation"
    : federal.length + " federal counts have tested Labor against One Nation";
}
export function driftHead(co, on) {
  const out = (d) => d && Math.abs(d.v) > d.ci;
  const way = (d, rival) => (d.v > 0 ? "towards Labor" : "towards " + rival);
  if (out(co) && out(on)) return "Pollsters’ own two-party figures have moved away from fixed flows in both contests";
  if (out(co)) return "Against the Coalition, pollsters’ own figures have moved " + way(co, "the Coalition");
  if (out(on)) return "Against One Nation, pollsters’ own figures have moved " + way(on, "One Nation");
  return "Pollsters’ own two-party figures haven’t clearly moved from fixed flows";
}

/* The counted flows at past federal elections (D.flowHistory.fed, the explainer chart's Labor v
   Coalition House series: the AEC's counts from 1996, the site's estimates for 1984-93). The head,
   by rule, over the counts alone: the groups whose newest flow is the highest or the lowest on
   record (of three counts or more); none, the biggest change since the election before. */
export const HIST_GROUPS = [["grn", "Greens", "the Greens’"], ["onp", "One Nation", "One Nation’s"], ["oth", "Other", "other voters’"]];
export function flowRecord(fed) {
  const est = new Set(fed.estYears || []);
  const groups = HIST_GROUPS.map(([id, name, poss]) => ({ id, name, poss, color: PARTY[id].color,
    pts: fed.years.map((y, i) => (fed[id][i] == null ? null : { y, v: fed[id][i], ...(est.has(y) ? { err: fed[id + "Err"][i] } : {}) })).filter(Boolean) }));
  return { from: fed.years[0], last: fed.years[fed.years.length - 1], estYears: [...est],
    classicTo: Math.max(0, ...(fed.hollowYears || [])), groups };
}
export function histHead(h) {
  const ends = { highest: [], lowest: [] }, moves = [];
  for (const g of h.groups) {
    const counts = g.pts.filter((p) => p.err == null), now = counts[counts.length - 1];
    if (!now || now.y !== h.last || counts.length < 2) continue;
    const before = counts.slice(0, -1);
    if (counts.length >= 3 && before.every((p) => p.v < now.v)) ends.highest.push(g);
    else if (counts.length >= 3 && before.every((p) => p.v > now.v)) ends.lowest.push(g);
    moves.push({ g, from: before[before.length - 1], d: r1(now.v - before[before.length - 1].v) });
  }
  const said = Object.entries(ends).filter(([, gs]) => gs.length).map(([end, gs]) => ({ end, gs }));
  if (said.length) {
    const flow = (gs) => list(gs.map((g) => g.poss)) + (gs.length > 1 ? " flows to Labor were" : " flow to Labor was");
    const [a, b] = said;
    return "In " + h.last + " " + flow(a.gs) + " the " + a.end + " counted" + (b ? ", and " + list(b.gs.map((g) => g.poss)) + " the " + b.end : "");
  }
  const m = moves.sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
  if (!m || !m.d) return "Preference flows to Labor at past federal elections";
  return "In " + h.last + " the biggest change was in " + m.g.poss + " flow to Labor: " + (m.d > 0 ? "up " : "down ") + Math.abs(m.d).toFixed(1) + " points on " + m.from.y;
}

export function prefsData(assets, source, base) {
  const { AP, D } = engine(assets, source);
  const FF = D.flowForced, T = D.flowTables, story = AP.flowStory();
  if (!FF || !story) return null;
  const x = (w) => r4(w.xm / 12);
  const wave = (w, v) => ({ x: x(w), v, win: w.win, ...(w.n ? { n: w.n } : {}) });
  const flat = (ws) => (ws || []).map((w) => (w.all ? { ...w, ...w.all } : w));
  const E = FF.elec2025r && FF.elec2025r.all;
  const contests = CONTESTS.map((c) => {
    const rbRows = c.id === "co" ? FF.vsCoal : c.id === "on" ? FF.vsOn : [];
    const dmRows = c.id === "co" ? FF.demos || [] : c.id === "on" ? flat(FF.demosOn) : flat(FF.lnpOn);
    const cohorts = c.cohorts.map((ck) => {
      const rb = rbRows.filter((w) => w[ck] != null).map((w) => ({ ...wave(w, w[ck]), ...(w.estCohort === ck ? { est: 1 } : {}) }));
      const dm = dmRows.filter((w) => w[ck] != null).map((w) => wave(w, w[ck]));
      /* what the site's implied figures assume for this group */
      const key = ck === "coal" ? "lnp" : ck;
      const assume = c.id === "co" ? r1(T.lnp[key] * 100) : c.id === "on" ? r1(T.onp[key] * 100) : null;
      const counts = [];
      if (c.id === "co" && E && E[ck] != null) counts.push({ id: "fed25", name: "2025 count", v: r1(E[ck]), kind: "count", note: "the 115 seats that finished Labor v Coalition" });
      if (c.id === "on") for (const b of FF.bys || []) if (b[ck] != null) counts.push({ id: b.key, name: b.label, v: b[ck], kind: b.kind, note: b.sub, group: b.lbl && b.lbl[ck] ? b.lbl[ck] : null,
        ...(b.err ? { err: b.err[ck] } : {}) });
      const moved = story.movedOf(c.id, ck);
      return { id: ck, name: COHORT_NAME[ck], party: COHORT[ck], color: PARTY[COHORT[ck]].color, hero: PARTY[COHORT[ck]].hero,
        assume, rb, dm, counts, moved: moved ? { ck, ...moved } : null };
    });
    const fits = story.ff.filter((r) => r.q === c.id);
    const moved = cohorts.map((k) => k.moved).filter(Boolean);
    return { id: c.id, tab: c.tab, a: { id: c.a, name: PARTY[c.a].name, the: PARTY[c.a].the, hero: PARTY[c.a].hero, color: PARTY[c.a].color },
      r: { id: c.r, name: PARTY[c.r].name, the: PARTY[c.r].the, hero: PARTY[c.r].hero, color: PARTY[c.r].color },
      cohorts, head: movedHead(c, moved, fits.some((r) => r.fit)), countsHead: countsHead(c, FF.bys || []) };
  });

  const drift = [["co", D.flowDrift, "Against the Coalition", "v L/NP", "var(--lnp)"], ["on", D.flowDriftOn, "Against One Nation", "v ON", "var(--on)"]]
    .filter(([, d]) => d && d.months && d.months.length)
    .map(([id, d, name, abbr, color]) => ({ id, name, abbr, color,
      m: d.months.map((q) => [r4(q.x), q.v, r1(q.v - q.ci95), r1(q.v + q.ci95), q.ym]),
      polls: d.polls.map((p) => [r4(p.x), p.v, p.pollster, p.dateLabel, p.released]),
      now: { v: d.now.v, ci: d.now.ci95 } }));
  const co = drift.find((d) => d.id === "co"), on = drift.find((d) => d.id === "on");

  /* the newest forced-choice answers on the page */
  const newest = [...FF.vsCoal.map((w) => ({ ...w, who: "RedBridge/Accent" })), ...FF.vsOn.map((w) => ({ ...w, who: "RedBridge/Accent" })),
    ...(FF.demosOn || []).map((w) => ({ ...w, who: "DemosAU" }))].reduce((a, b) => (!a || b.date > a.date ? b : a), null);
  const fed = D.flowHistory && D.flowHistory.fed;
  if (!fed) return null;
  const record = flowRecord(fed);
  const lead = D.latest.rivalLead === "alp_on" ? "on" : "co";
  return {
    asOf: base.asOf, election: base.election, terms: base.terms, events: base.events,
    newest: newest ? "The newest are " + newest.who + "’s, polled " + newest.win + "." : "",
    lead, contests, record: { ...record, head: histHead(record) }, drift, driftHead: driftHead(co && co.now, on && on.now),
  };
}
