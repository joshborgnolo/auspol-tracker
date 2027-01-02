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
     counts have tested the pairing; for the Coalition against One Nation, the one seat that
     finished that way in 2025 (MARANOA).
   - The record: see histHead, below.
   - The drift: a contest's current move is said only when it clears its own 95% margin. */
import { engine } from "./disagree-data.mjs";
import { yearOf } from "../model2/levels.mjs";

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

/* The one 2025 seat that finished the Coalition against One Nation: where each group's first
   preferences ended up at the AEC's count (data/aec-2025-tcp-flow-by-division.csv), the share to
   the LNP. Labor 9,072 of 15,675; Greens 3,258 of 5,032; the four minor parties, 4,199 of 13,015 */
export const MARANOA = { id: "maranoa", name: "Maranoa 2025", kind: "count", d: "2025-05-03", alp: 57.9, grn: 64.7, oth: 32.3,
  note: "The AEC’s count of the full distribution of preferences" };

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
  if (c.id === "ln") return "At the 2025 federal election, only Maranoa counted the Coalition against One Nation";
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

/* Coalition voters between Labor and One Nation, the second view of the One Nation chart: the
   counts and the polls' answers on one time line, beside what the site assumes. No estimate is
   drawn: nothing models this flow. The head says whether their answers have moved (the same
   battery as the contest's chart) */
export function coalHead(moved, testable, since) {
  if (!testable) return "Too few polls to say whether Coalition voters have shifted";
  if (!moved) return "Coalition voters haven’t significantly shifted since " + monthOf(since);
  return (moved.up ? "More" : "Fewer") + " Coalition voters now put Labor ahead of One Nation than in " + monthOf(moved.ym);
}
export function coalView(k, testable) {
  if (!k) return null;
  const surveys = [...k.rb.map((w) => ({ kind: "rb", x: w.x, v: w.v, when: w.win, label: "RedBridge/Accent" })),
    ...k.dm.map((w) => ({ kind: "dm", x: w.x, v: w.v, when: w.win, label: "DemosAU" }))];
  if (!surveys.length) return null;
  const first = Math.min(...surveys.map((q) => q.x));
  const since = Math.floor(first) + "-" + String(Math.floor((first % 1) * 12) + 1).padStart(2, "0");
  const counts = k.counts.map((q) => ({ kind: q.kind === "count" ? "count" : "est", d: q.d, x: r4(yearOf(q.d)), v: q.v,
    label: q.name.replace(" by-election", ""), ...(q.group ? { who: q.group + " voters" } : {}) }));
  return { head: coalHead(k.moved, testable, since), used: k.assume, points: [...counts, ...surveys].sort((a, b) => a.x - b.x) };
}

/* The counted flows at past federal elections (D.flowHistory.fed, the explainer chart's Labor v
   Coalition House series: the AEC's counts from 1996, the site's estimates for 1984-93). The head,
   by rule, over the counts alone: the groups whose newest flow is the highest or the lowest on
   record (of three counts or more); none, the biggest change since the election before. */
export const HIST_GROUPS = [["grn", "Greens", "the Greens’"], ["onp", "One Nation", "One Nation’s"], ["oth", "Other", "other voters’"]];
export function flowRecord(S, meta = {}) {
  const est = new Set(S.estYears || []);
  const groups = HIST_GROUPS.map(([id, name, poss]) => {
    const err = S[id + "Err"] || [], nei = S[id + "Nei"] || [], exh = S[id + "Exh"] || [];
    const cellEst = S["est" + id[0].toUpperCase() + id.slice(1)] || [];
    const ballots = (S.ballots || {})[id] || [], classic = S.classic || {};
    return { id, name, poss, color: PARTY[id].color,
      pts: S.years.map((y, i) => (S[id][i] == null ? null : { y, v: S[id][i],
        ...(err[i] != null ? { err: err[i] } : {}),
        ...(nei[i] != null ? { nei: nei[i] } : {}),
        ...(exh[i] != null ? { exh: exh[i] } : {}),
        ...(cellEst[i] ? { cellEst: true } : {}),
        ...(ballots[i] ? { ballots: ballots[i] } : {}),
        ...((classic[id] || [])[i] != null ? { classic: classic[id][i], classicExh: (classic[id + "Exh"] || [])[i] } : {}) })).filter(Boolean) };
  }).filter((g) => g.pts.length);
  return { ...meta, from: S.years[0], last: S.years[S.years.length - 1], years: [...S.years],
    label: meta.label ?? S.label, short: S.short || S.label, elections: S.elections || "federal elections",
    estimated: !!S.estimated, counted: !!S.counted, upper: !!(S.senate || S.senState || S.lc),
    opv: [...(S.opv || [])], oneOnly: [...(S.oneOnly || [])],
    hollowYears: [...(S.hollowYears || [])], estYears: [...est],
    classicTo: Math.max(0, ...(S.hollowYears || [])), groups };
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
  if (!m || !m.d) return (h.estimated ? "Estimated preference" : "Preference") + " flows to Labor at " + (h.elections || "past federal elections");
  return "In " + h.last + " the biggest change was in " + m.g.poss + " flow to Labor: " + (m.d > 0 ? "up " : "down ") + Math.abs(m.d).toFixed(1) + " points on " + m.from.y;
}

function recordSource(h) {
  const opv = h.opv.length ? " In optional-preferential years the default counts each party’s whole vote, an exhausted paper reaching neither side; the switch shows the share among ballots that reached Labor or the Coalition instead." : "";
  if (h.type === "fedState") return "Counted by the AEC: its two-party-preferred flow by state by party, 2004–2025. Earlier flows survive only as national counts. Gaps have no figure. The modelled state-election views use Labor-v-Coalition finals, so their figures are not on quite the same basis.";
  if (h.type === "fedClass") return "Counted from the AEC’s per-seat results, each seat placed in the AEC’s own classification at that election. Before 2004 only Labor-v-Coalition finals count; from 2004 every seat counts. Hollow diamonds mark fitted splits where a state’s crossbench seats crossed classifications. Gaps have no figure.";
  if (h.type === "senate") return "Derived from the AEC’s ballot-level Senate formal-preference files, 2016–2025: every formal above-the-line paper, with below-the-line papers excluded. Each share is of a group’s ballots naming a major that put Labor before the Coalition; a year’s readout also reports how many named neither. These are derived rankings, not official AEC flow tables, and the group-voting-ticket era left no comparable per-ballot record before 2016.";
  if (h.type === "lc") return "Derived from the NSW Electoral Commission’s ballot-level files: every formal above-the-line vote at the 2011–2023 Legislative Council elections, with below-the-line papers excluded. Each share is of a group’s ballots naming a major that put Labor before the Coalition; a year’s readout also reports how many named neither. NSW is the only state upper house with a published ballot-level record of voters’ own preferences. Gaps have no figure.";
  if (h.type === "state" && h.estimated) return "Estimated from " + h.srcAs + " (" + h.asOf + "), in seats where Labor and the Coalition finished first and second. Bars show how far the method missed, nine times in ten, on federal elections. One Nation’s line shows only where its ballot base clears that test’s floor. Gaps have no figure." + opv;
  if (h.type === "state") return "Counted from " + h.srcAs + " (" + h.asOf + "), on an all-seat Labor-v-Coalition basis except where a point is marked otherwise. The 2007 count is the NSW Parliamentary Library’s tally-sheet record; there is no 2011 party-by-party flow count. Gaps have no figure." + opv;
  const est = h.estYears.length ? " " + h.estYears[0] + "–" + String(h.estYears[h.estYears.length - 1]).slice(2) + " are this site’s estimates; each bar is how far the method missed, nine times in ten, on later counts." : "";
  return "Electoral Commission counts from 1996: to " + h.classicTo + ", of the seats that finished Labor v Coalition; after that, of every seat, so " + h.last + " differs a little from the count above." + est + " Gaps have no figure. Contests with One Nation have no such record.";
}
function recordDek(h) {
  if (h.upper) return "% of each group’s above-the-line ballots naming a major that put Labor before the Coalition: " + h.elections + ", " + h.from + "–" + h.last;
  const elections = h.type === "fed" ? "federal House elections" : h.elections;
  return "% of each group’s preferences to Labor over the Coalition at " + elections + ", " + h.from + "–" + h.last + (h.estimated ? ", estimated" : "");
}
function addRecordView(out, id, house, type, label, group, S, extra = {}) {
  if (!S || !S.years || !S.years.length) return;
  const h = flowRecord(S, { id, house, type, label, group, srcAs: S.srcAs, asOf: S.asOf,
    federalTimeline: type === "fed" || type === "fedState" || type === "fedClass" || type === "senate", ...extra });
  if (!h.groups.length) return;
  out.push({ ...h, head: histHead(h), dek: recordDek(h), source: recordSource(h) });
}

/* The old explainer's flow banks in a deliberately smaller Dawn selector: Labor v
   Coalition, four AEC classes, and only chambers with a real flow bank. */
export function historyViews(FH) {
  const out = [];
  if (!FH || !FH.fed) return out;
  addRecordView(out, "fed", "rep", "fed", "Federal, national", "Federal lower house", FH.fed);
  for (const [k, S] of Object.entries(FH.fed.states || {})) addRecordView(out, "fed:" + k, "rep", "fedState", "Federal, " + (S.short || S.label), "Federal lower house by state or territory", S);
  for (const [k, S] of Object.entries(FH.fed.classes || {})) if (!S.seifa) addRecordView(out, "fedcl:" + k, "rep", "fedClass", "Federal, " + (S.short || S.label), "Federal lower house by seat type", S);
  addRecordView(out, "fedS", "sen", "senate", "Senate, national", "Federal Senate", FH.fed.sen);
  for (const [k, S] of Object.entries((FH.fed.sen || {}).states || {})) addRecordView(out, "fedS:" + k, "sen", "senate", "Senate, " + (S.short || S.label), "Federal Senate by state or territory", S);
  for (const k of Object.keys(FH)) if (k !== "fed") {
    const S = FH[k];
    addRecordView(out, k, "rep", "state", (S.short || S.label) + " state elections", "State lower houses", S);
  }
  if (FH.nsw) addRecordView(out, "nswlc", "sen", "lc", "NSW Legislative Council", "State upper houses", FH.nsw.sen);
  return out;
}

/* On a chamber flip, preserve geography wherever the other bank carries it;
   House-only scopes fall back to the national series rather than a blank chart. */
export function historyViewAfterHouse(views, id, house) {
  const cur = views.find((v) => v.id === id);
  if (!cur || cur.house === house) return id;
  const has = (key) => views.some((v) => v.id === key && v.house === house);
  if (house === "sen") {
    if (cur.id === "nsw" && has("nswlc")) return "nswlc";
    if (cur.type === "fedState" && has("fedS:" + cur.id.slice(4))) return "fedS:" + cur.id.slice(4);
    return "fedS";
  }
  if (cur.id === "nswlc") return "nsw";
  if (cur.type === "senate" && cur.id.startsWith("fedS:") && has("fed:" + cur.id.slice(5))) return "fed:" + cur.id.slice(5);
  return "fed";
}

export function prefsData(assets, base, shared) {
  const { AP, D } = shared || engine(assets);
  const FF = D.flowForced, T = D.flowTables, story = AP.flowStory();
  if (!FF || !story) return null;
  const x = (w) => r4(w.xm / 12);
  /* k: the poll's row on the polls page (write-live.mjs dawnKey) */
  const wave = (w, v, house) => ({ x: x(w), v, win: w.win, k: house + "-" + w.date, ...(w.n ? { n: w.n } : {}) });
  const flat = (ws) => (ws || []).map((w) => (w.all ? { ...w, ...w.all } : w));
  const E = FF.elec2025r && FF.elec2025r.all;
  let coal = null;
  const contests = CONTESTS.map((c) => {
    const rbRows = c.id === "co" ? FF.vsCoal : c.id === "on" ? FF.vsOn : [];
    const dmRows = c.id === "co" ? FF.demos || [] : c.id === "on" ? flat(FF.demosOn) : flat(FF.lnpOn);
    const cohorts = c.cohorts.map((ck) => {
      const rb = rbRows.filter((w) => w[ck] != null).map((w) => ({ ...wave(w, w[ck], "redbridge-accent"), ...(w.estCohort === ck ? { est: 1 } : {}) }));
      const dm = dmRows.filter((w) => w[ck] != null).map((w) => wave(w, w[ck], "demosau-mrp"));
      /* what the site's implied figures assume for this group */
      const key = ck === "coal" ? "lnp" : ck;
      const assume = c.id === "co" ? r1(T.lnp[key] * 100) : c.id === "on" ? r1(T.onp[key] * 100) : null;
      const counts = [];
      if (c.id === "co" && E && E[ck] != null) counts.push({ id: "fed25", name: "2025 count", v: r1(E[ck]), kind: "count", note: "the 115 seats that finished Labor v Coalition" });
      if (c.id === "on") for (const b of FF.bys || []) if (b[ck] != null) counts.push({ id: b.key, name: b.label, v: b[ck], kind: b.kind, note: b.sub, group: b.lbl && b.lbl[ck] ? b.lbl[ck] : null,
        ...(b.err ? { err: b.err[ck] } : {}), d: b.date });
      if (c.id === "ln" && MARANOA[ck] != null) counts.push({ id: MARANOA.id, name: MARANOA.name, v: MARANOA[ck], kind: MARANOA.kind, note: MARANOA.note, group: null, d: MARANOA.d });
      const moved = story.movedOf(c.id, ck);
      return { id: ck, name: COHORT_NAME[ck], party: COHORT[ck], color: PARTY[COHORT[ck]].color, hero: PARTY[COHORT[ck]].hero,
        assume, rb, dm, counts, moved: moved ? { ck, ...moved } : null };
    });
    const fits = story.ff.filter((r) => r.q === c.id);
    const moved = cohorts.map((k) => k.moved).filter(Boolean);
    if (c.id === "on") coal = coalView(cohorts.find((k) => k.id === "coal"), fits.some((r) => r.fit));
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
  const views = historyViews(D.flowHistory);
  for (const v of views) v.flips = { rep: historyViewAfterHouse(views, v.id, "rep"), sen: historyViewAfterHouse(views, v.id, "sen") };
  const initial = views.find((v) => v.id === "fed");
  if (!initial) return null;
  const lead = D.latest.rivalLead === "alp_on" ? "on" : "co";
  return {
    asOf: base.asOf, election: base.election, terms: base.terms, events: base.events,
    newest: newest ? "The newest are " + newest.who + "’s, polled " + newest.win + "." : "",
    lead, contests, coal, record: { ...initial, views }, drift, driftHead: driftHead(co && co.now, on && on.now),
  };
}
