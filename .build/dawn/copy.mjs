/* The canonical root site's words, written by rule from its data (gen-data
   §13, assets/dawn-data.json). Every claim of a move, a lead or an order
   clears its own margin first, as the site's heads do; anything that does
   not is said to be level or much the same. build.mjs (this folder) fills
   the template with these; test-dawn.mjs pins each branch on mutated data.

   The rules, in full:
   - The primary vote's head names the largest change since the election
     that clears the model's 95% interval (the count itself has none). A
     party whose interval's LOWER end is at least twice its count "has more
     than doubled" (three times: tripled; four: quadrupled; five or more:
     "grown more than fivefold"), the multiple read off that lower end, so
     the words never claim more than the interval allows. A fall is named as
     the share of the election vote lost when the interval's UPPER end has
     lost at least a fifth (a fifth, a quarter, a third, half), else in
     points. No change clears: "much where it was".
   - Its dek lists up to two further changes that clear, largest first, in
     points.
   - The two-party head is the site's own chart story (rd-hero.jsx story):
     which rival runs Labor closer, "as close" unless the gap between the
     two contests clears both their margins combined and is a point or more.
   - The leadership ratings' head names the largest change among today's
     leaders since each started the term whose 95% interval (from the
     model's own draws of that change) excludes zero: "since the election"
     for a line that starts there, "since taking the job" for a leader who
     took over this term, else since the month of the first rating. None
     clears: "much where they started".
     The favourability chart's head is the same rule on its own lines. The
     preferred-PM head says who leads each running pairing, or that the two
     are level (ppmHead).
   - The mood page's direction head says the larger side's share as the
     nearest plain fraction (the site's plainShare), "the most this term"
     only when no week of the term's line reads higher. Its trust head says
     the model's share in tenths (tenthShare), "the lowest since <month>" only when
     the model's own test says so (trust.now.low2020, as the site's head).
     The trust dek names a change on a year ago only when its 95% interval
     excludes zero.
   - The past cycles page ranks this term against every earlier one at the
     same month (cycleRank, below).
   - The flow diagram's head reads each contest's verdict today: Labor or
     its rival ahead when the lead is outside the margin (twice the 95%
     interval, on the lead's scale, the flows' doubt added in quadrature
     against One Nation), else level. */

export const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONF = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const fdate = (iso) => { const [y, m, d] = iso.split("-").map(Number); return d + " " + MON[m - 1] + " " + y; };
const monthYear = (ym) => { const [y, m] = ym.split("-").map(Number); return MONF[m - 1] + " " + y; };

/* how each party is named: at a sentence's start, inside it, its possessive,
   and whether it takes a plural verb */
export const NAMES = {
  alp: { start: "Labor", in: "Labor", poss: "Labor’s", pl: false },
  lnp: { start: "The Coalition", in: "the Coalition", poss: "the Coalition’s", pl: false },
  grn: { start: "The Greens", in: "the Greens", poss: "the Greens’", pl: true },
  onp: { start: "One Nation", in: "One Nation", poss: "One Nation’s", pl: false },
  oth: { start: "Minor parties and independents", in: "minor parties and independents", poss: "minor parties’ and independents’", pl: true },
};
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1);

/* today's primaries against the count: [{ k, E, v, lo, hi, chg, sig }] */
export function primaryMoves(D) {
  const L = D.weeks.length - 1;
  return D.parties.map((k) => {
    const s = D.prim[k], E = s.v[0], v = s.v[L], lo = s.lo[L], hi = s.hi[L];
    return { k, E, v, lo, hi, chg: v - E, sig: lo > E || hi < E };
  });
}
const MULT = { 2: "doubled", 3: "tripled", 4: "quadrupled" };
const FRACT = [[1 / 2, "half"], [1 / 3, "a third"], [1 / 4, "a quarter"], [1 / 5, "a fifth"]];
/* Labor, the Coalition and One Nation are the top three primaries today and
   no pair of them is separated: the highest lower bound of the three sits
   below the lowest upper bound (all three 95% intervals share a point). */
function neckAndNeck(D) {
  const L = D.weeks.length - 1, three = ["alp", "lnp", "onp"];
  const top = D.parties.slice().sort((a, b) => D.prim[b].v[L] - D.prim[a].v[L]).slice(0, 3);
  if (!three.every((k) => top.includes(k))) return false;
  return Math.max(...three.map((k) => D.prim[k].lo[L])) < Math.min(...three.map((k) => D.prim[k].hi[L]));
}
export function votesHead(D) {
  const ms = primaryMoves(D).filter((m) => m.sig).sort((a, b) => Math.abs(b.chg) - Math.abs(a.chg));
  if (!ms.length) return { head: "The primary vote is much where it was at the election", lead: null };
  const m = ms[0], N = NAMES[m.k];
  if (m.chg > 0) {
    const k = Math.floor(m.lo / m.E + 1e-9);
    if (k >= 2) {
      const boost = m.k === "onp" && k === 3;
      if (boost && neckAndNeck(D)) return { head: "Labor, the Coalition, and One Nation are neck and neck as the Coalition enjoys a rate-rise boost", lead: m };
      const head = cap(N.poss) + " vote has " + (MULT[k] ? "more than " + MULT[k] : "grown more than fivefold");
      return { head: head + (boost ? ", but the Coalition is enjoying a rate-rise bounce" : ""), lead: m };
    }
    return { head: N.start + (N.pl ? " are" : " is") + " up " + f1(m.chg) + " points since the election", lead: m };
  }
  const lost = 1 - m.hi / m.E, fr = FRACT.find(([f]) => lost >= f - 1e-9);
  if (fr) return { head: N.start + (N.pl ? " have" : " has") + " lost more than " + fr[1] + " of " + (N.pl ? "their" : "its") + " election vote", lead: m };
  return { head: N.start + (N.pl ? " are" : " is") + " down " + f1(-m.chg) + " points since the election", lead: m };
}
export function votesDek(D) {
  return "% of each party’s first-preference vote";
}

/* the two-party head follows the same monthly implied lines; its subtitle
   names the measure rather than retelling the lines' movement */
export function tppStory(D) {
  const on = D.months.on.map(([ym, a, ci95]) => ({ ym, a, ci95 })), co = D.months.imp.map(([ym, a, ci95]) => ({ ym, a, ci95 }));
  const coBy = Object.fromEntries(co.map((d) => [d.ym, d]));
  const both = on.filter((d) => coBy[d.ym]);
  const dek = "% preferring Labor over its rivals after preferences are distributed in the two major two-party-preferred contests";
  if (both.length < 3) return { head: "Labor’s two-party vote against each rival", dek };
  const l = both[both.length - 1];
  /* Owner's wording (25 Nov 2026 / 7 Dec 2026). The lead is "clear" on the
     site's margin rule: Labor's share clears 50 by more than its 95% interval. */
  const clear = (d) => d.a - 50 > d.ci95;
  const head = clear(l) && clear(coBy[l.ym]) ? "Labor retains a narrow 2PP lead over both rivals" : "Labor has lost its clear 2PP lead";
  return { head, dek };
}

/* each contest's verdict today: { v, ci95, lead, margin, who: "alp" | rival | null } */
export function verdicts(D) {
  const L = D.tpp.imp.v.length - 1;
  /* the margin as the site prints it: twice the interval read to a tenth */
  const mk = (v, ci, rival) => {
    const ci95 = Math.round(ci * 10) / 10, lead = 2 * v - 100, margin = Math.round(20 * ci95) / 10;
    return { v, ci95, lead, margin, who: Math.abs(lead) > margin ? (lead > 0 ? "alp" : rival) : null };
  };
  return {
    lnp: mk(D.tpp.imp.v[L], D.tpp.imp.ci[L], "lnp"),
    on: mk(D.tpp.on.v[L], Math.hypot(D.tpp.on.cs[L], D.tpp.on.cf[L]), "onp"),
  };
}
/* each contest's two parties: keys in nowShares, then their names. 'ln' is
   drawn in the flow diagram alone. */
const SIDES = {
  lnp: ["alp", "lnp", "Labor", "the Coalition"], on: ["alp", "onp", "Labor", "One Nation"], ln: ["lnp", "onp", "the Coalition", "One Nation"],
};
/* three contests share the section, so its name is none of theirs: 2PP is Labor
   v the Coalition, and 2CP the last two candidates in one seat (Josh, 2 Jan 2027) */
export function flowsHead(D) {
  return "After preferences";
}
/* Coalition v One Nation's margin on its lead, as verdicts() has the other two:
   the model's sampling error in the five shares and the flows' own range, in
   quadrature, twice the interval read to a tenth */
export function lnMargin(D) {
  const F = D.flows.ln, B = D.flows.lnBand, C = D.tpp.cov[D.tpp.cov.length - 1], f = D.parties.map((p) => (p === "lnp" ? 1 : F[p] || 0));
  let s = 0, q = 0;
  for (let a = 0; a < f.length; a++) for (let b = a; b < f.length; b++) s += (a === b ? 1 : 2) * f[a] * f[b] * C[q++];
  const cf = ["alp", "grn", "oth"].reduce((t, k) => t + B[k] * D.nowShares[k], 0);
  return Math.round(20 * (Math.round(10 * Math.hypot(1.96 * Math.sqrt(s), cf)) / 10)) / 10;
}

/* the line under the flow diagram, per contest: how preferences move the
   gap from first preferences; "inside the ±x margin" when the lead after them
   does not clear it. shares: today's unrounded primaries. */
export function flowNote(D, c, two) {
  /* both gaps from the figures as printed, so they add up on the page */
  const sh = D.nowShares, [a, b, A, B] = SIDES[c], R = (v) => Math.round(v * 10) / 10;
  const one = R(sh[a]) - R(sh[b]), lead2 = R(two) - R(100 - two);
  const margin = c === "ln" ? lnMargin(D) : verdicts(D)[c].margin, inside = Math.abs(lead2) <= margin;
  const r = (v) => f1(Math.abs(v)), of = (n) => n + "’s";
  let s;
  if (one >= 0 && lead2 >= 0) s = "Preferences " + (lead2 >= one ? "widen" : "narrow") + " " + of(A) + " lead over " + B + " from " + r(one) + " points on first preferences to " + r(lead2);
  else if (one < 0 && lead2 < 0) s = "Preferences " + (-lead2 >= -one ? "widen" : "narrow") + " " + of(B) + " lead over " + A + " from " + r(one) + " points on first preferences to " + r(lead2);
  else if (one < 0) s = "Preferences turn " + of(A) + " " + r(one) + "-point deficit against " + B + " on first preferences into a " + r(lead2) + "-point lead";
  else s = "Preferences turn " + of(A) + " " + r(one) + "-point lead over " + B + " on first preferences into a " + r(lead2) + "-point deficit";
  return s + (inside ? ", inside the ±" + margin.toFixed(1) + " margin." : ".");
}

/* the leadership ratings page (assets/dawn-leaders.json). Today's leaders are
   the lines still running; since.lo and since.hi are the 95% interval of the
   change since the line's first week */
export function leaderMoves(L, series = L.series) {
  return series.filter((s) => !s.to).map((s) => ({ ...s.since, person: s.person, party: s.party, i0: s.i0, from: s.from,
    v: s.v[s.v.length - 1], start: s.v[0], sig: s.since.lo > 0 || s.since.hi < 0 }));
}
function ratingHead(L, series, what, none, side) {
  const m = leaderMoves(L, series).filter((x) => x.sig).sort((a, b) => Math.abs(b.chg) - Math.abs(a.chg))[0];
  if (!m) return { head: none, lead: null };
  /* a side's line starts when a poll first printed it, so it is dated by that month, never by the election or the job */
  const since = !side && m.from > L.election.date ? "since taking the job" : !side && m.i0 === 0 ? "since the election" : "since " + monthYear(L.weeks[m.i0].slice(0, 7));
  return { head: m.person + "\u2019s " + what + " has " + (m.chg > 0 ? "risen " : "fallen ") + f1(Math.abs(m.chg)) + " points " + since, lead: m };
}
/* one side of a question as series ratingHead can read: its own line, first week and change */
const sideSeriesOf = (series, side) => series.filter((s) => s.parts?.[side]?.since).map((s) => ({ ...s, ...s.parts[side] }));
const sideHead = (L, series, side) => ratingHead(L, sideSeriesOf(series, side), side, "The leaders\u2019 " + side + " is much where it started", true);
export const leadersHead = (L, mode = "net") => mode === "net"
  ? ratingHead(L, L.series, "net rating", "The leaders\u2019 ratings are much where they started") : sideHead(L, L.series, mode);
export const favHead = (L, mode = "net") => mode === "net"
  ? ratingHead(L, L.fav.series, "net favourability", "The leaders\u2019 favourability is much where it started") : sideHead(L, L.fav.series, mode);
/* a side's view runs from the first week any leader's line of it does, which can be months after polling day */
const sinceSide = (L, series, side) => {
  const starts = sideSeriesOf(series, side).map((s) => s.i0);
  return starts.length ? "since " + monthYear(L.weeks[Math.min(...starts)].slice(0, 7)) : sinceElection(L);
};
const sinceElection = (L) => { const [y, mo] = L.election.date.split("-").map(Number); return "since the " + MONF[mo - 1] + " " + y + " election"; };
export const leadersDek = (L, mode = "net") => {
  const wording = {
    net: "% approving each leader\u2019s job performance less % disapproving",
    approval: "% approving each leader\u2019s job performance",
    disapproval: "% disapproving of each leader\u2019s job performance",
  }[mode];
  return wording + ", " + (mode === "net" ? sinceElection(L) : sinceSide(L, L.series, mode));
};
export const favDek = (L, mode = "net") => {
  const wording = {
    net: "% having a favourable opinion of each leader less % unfavourable",
    favourability: "% having a favourable opinion of each leader",
    unfavourability: "% having an unfavourable opinion of each leader",
  }[mode];
  return wording + ", " + (mode === "net" ? sinceElection(L) : sinceSide(L, L.fav.series, mode));
};

/* one group of voters' ratings (assets/dawn-leader-groups.json): the leader in office it rates most unlike all voters do,
   when that gap is outside its margin; a leader's gap is the group's net rating less all voters' */
const Cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
/* the menu's two longest names, shorter: the headline has to leave a phone's chart its room */
export const leaderGroupName = (g, name) => ({ "Year 12 or less": "voters with Year 12 or less", "TAFE or trade": "voters with TAFE or a trade" })[g] || name;
export function leaderGroupHead(g, name) {
  const top = g.series.filter((x) => !x.to && (x.gap.lo > 0 || x.gap.hi < 0)).sort((a, b) => Math.abs(b.gap.v) - Math.abs(a.gap.v))[0];
  return Cap(name) + (top ? " rate " + top.person + " " + f1(Math.abs(top.gap.v)) + " points " + (top.gap.v > 0 ? "higher" : "lower") + " than all voters do" : " rate the leaders much as all voters do");
}
export const leaderGroupDek = (g, name, weeks) => "% approving each leader\u2019s job performance less % disapproving, among " + name + ", since " + monthYear(weeks[Math.min(...g.series.map((x) => x.i0))].slice(0, 7));

/* preferred prime minister among one group: ppmHead's rule on the group's own lines, a leader ahead only when the band on
   today's share leaves out 50. Two running pairings that read the same way share one clause. The line under it says what they lead at: the headline has to
   leave a phone's chart its room */
export function ppmGroupHead(p, name) {
  const pairs = p.series.filter((x) => !x.to).sort((a, b) => (a.contest === "alb-han") - (b.contest === "alb-han")).map((x) => ({ x, side: x.lo.at(-1) > 50 ? 1 : x.hi.at(-1) < 50 ? -1 : 0 }));
  if (!pairs.length) return "Preferred prime minister among " + name;
  const { pm } = pairs[0].x, tail = " among " + name;
  if (pairs.length > 1 && pairs.every((q) => q.side === pairs[0].side)) {
    const both = pairs.map((q) => q.x.opp).join(" and ");
    return pairs[0].side > 0 ? pm + " leads both " + both + tail : pairs[0].side < 0 ? "Both " + both + " lead " + pm + tail : pm + " is level with both " + both + tail;
  }
  const say = ({ x, side }) => (side > 0 ? pm + " leads " + x.opp : side < 0 ? x.opp + " leads " + pm : pm + " and " + x.opp + " are level");
  return say(pairs[0]) + tail + pairs.slice(1).map((q) => "; " + say(q)).join("");
}
export const ppmGroupDek = (p, weeks) => "% preferring each as prime minister, of those who chose one of the two, since " + monthYear(weeks[Math.min(...p.series.map((x) => x.i0))].slice(0, 7));

/* a share as the nearest plain fraction a reader would say (the site's
   plainShare): "About" within half a point of it */
const PLAIN = [[1, 5], [1, 4], [1, 3], [2, 5], [1, 2], [3, 5], [2, 3], [7, 10], [3, 4], [4, 5], [9, 10]];
const COUNT = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
export function plainShare(v) {
  const [a, b] = PLAIN.reduce((best, f) => (Math.abs(v - 100 * f[0] / f[1]) < Math.abs(v - 100 * best[0] / best[1]) ? f : best));
  const d = v - 100 * a / b;
  const lead = Math.abs(d) < 0.5 ? "About" : d < 0 ? "Almost" : "More than";
  return lead + " " + (a === 1 && b === 2 ? "half of" : COUNT[a] + " in " + COUNT[b]);
}
export function moodHead(M) {
  const L = M.weeks.length - 1, wrongLeads = M.wrong.v[L] >= M.right.v[L], side = wrongLeads ? M.wrong : M.right;
  const most = side.v[L] >= Math.max(...side.v) - 0.05;
  return plainShare(side.v[L]) + " say Australia is " + (wrongLeads ? "on the wrong track" : "heading in the right direction") + (most ? ", the most this term" : "");
}
export function moodDek() {
  return "% saying the country is heading in the right direction and % saying it is on the wrong track";
}
/* the same chart among one group: how it differs from all voters today, on whichever answer the difference is clearest,
   and only where the band on it leaves out nothing at all */
const DIR_SAY = { right: "Australia is heading in the right direction", wrong: "Australia is on the wrong track" };
export function moodGroupHead(g, name) {
  const top = ["right", "wrong"].filter((k) => g.gap[k].lo > 0 || g.gap[k].hi < 0).sort((a, b) => Math.abs(g.gap[b].v) - Math.abs(g.gap[a].v))[0];
  return Cap(name) + (top ? " are " + f1(Math.abs(g.gap[top].v)) + " points " + (g.gap[top].v > 0 ? "likelier" : "less likely") + " than all voters to say " + DIR_SAY[top] : " see the country’s direction much as all voters do");
}
/* the owner's sentence, no start date, unless the group was first asked well after the election */
export const moodGroupDek = (g, name, weeks) => moodDek() + ", among " + name + (g.i0 ? ", since " + monthYear(weeks[g.i0].slice(0, 7)) : "");
/* said when one pollster alone has asked the group for two months or more, over two polls or more; `since` is the same in
   the one line a small phone has for it */
export function moodGroupAlone(g) {
  const last = g.polls.at(-1), other = g.polls.filter((p) => p.h !== last.h).at(-1);
  if (!other || g.polls.filter((p) => p.m > other.m).length < 2 || (Date.parse(last.m) - Date.parse(other.m)) / 864e5 < 60) return null;
  const when = monthYear(other.m.slice(0, 7));
  return { alone: "Only " + last.h + "’s polls have shown this group since " + when + ".", since: "Since " + when + ", only " + last.h + "’s polls." };
}
/* a party's voters are a different crowd at each poll, unlike an age group's: said first in the chart's note, `short` and
   `tiny` for what a phone's three lines and a small phone's one have room for */
export function moodGroupWho(g) {
  if (g.set !== "vote") return null;
  const party = g.group.replace(/ voters$/, ""), the = (party === "Labor" || party === "One Nation" ? "" : "the ") + party;
  return { long: Cap(party) + " voters are the people who said they’d vote for " + the + " when each poll was taken. That crowd changes over a term, so a line can move because people switched parties, as well as because minds changed."
      + (g.polls.some((p) => p.r == null) ? " Roy Morgan prints only the wrong-track share for them." : ""),
    short: "Who backs each party changes, so lines also move as people switch parties.",
    tiny: "Lines also move as people switch parties." };
}
/* trust reads in tenths, from the nearer side (the owner's wording for 27.4: "Fewer than three in
   ten"): "Fewer than" the ten above from the half-way point up, else "More than" the ten below, and
   "About" within half a point of either */
export function tenthShare(v) {
  const near = Math.round(v / 10), under = Math.floor(v / 10);
  if (near > 0 && Math.abs(v - 10 * near) < 0.5) return "About " + COUNT[near] + " in ten";
  if (v - 10 * under >= 5 || !under) return "Fewer than " + COUNT[under + 1] + " in ten";
  return "More than " + COUNT[under] + " in ten";
}
export function trustHead(M) {
  const now = M.trust.now, low = now.low2020;
  const rank = !low ? "" : low.record ? ", the lowest on record here" : ", the lowest since " + monthYear(low.since);
  return tenthShare(now.v) + " Australians say people in government can be trusted to do the right thing" + rank;
}
export function trustDek(M) {
  const Y = M.trust.now.year;
  const change = Y.sig ? (Y.chg < 0 ? "Down " : "Up ") + f1(Math.abs(Y.chg)) + " points on a year earlier" : "Not significantly changed on a year earlier";
  return "% saying people in government can usually or sometimes be trusted to do the right thing. " + change + ".";
}

/* life satisfaction (gen-data §5u): the estimate; "the lowest" only when the model puts today below
   every month since then in 95% of draws. The dek's change is on the first ANUpoll wave after the
   election (else a year earlier), a move only when its 95% interval excludes zero; ANUpoll's newest
   print is "the lowest on file" only when no earlier wave on file prints lower */
export function lifeHead(M) {
  const now = M.life.now, low = now.lowest;
  const rank = !low ? "" : low.record ? ", the lowest on record here" : ", the lowest since " + monthYear(low.since);
  return "Australians rate their lives " + f1(now.v) + " out of 10" + rank;
}
export function lifeDek(M) {
  const L = M.life, E = L.now.election, C = E || L.now.year;
  const since = E ? "since just after the " + monthYear(E.date.slice(0, 7)) + " election" : "on a year earlier";
  const change = C.sig ? (C.chg < 0 ? "Down " : "Up ") + Math.abs(C.chg).toFixed(2) + " points " + since : "Not significantly changed " + since;
  const P = L.latestPrint;
  return "Estimated average life satisfaction on a 0–10 scale. " + change + ". ANUpoll’s latest wave printed " + P.v.toFixed(2) + " in " + monthYear(P.ym) + (P.lowest ? ", the lowest of any wave on file" : "") + ".";
}

/* a demographic shift (demographics.mjs). Every pair drawn has changed significantly since the
   election, so the head says only what that test carries: while the ratio stays on one side of 1×,
   the gap narrowed or widened; where it crossed 1×, which group gained on the other. The dek gives
   each drawn party's two figures, polling day and today. */
const WHO = { "18–34": "18–34s", "35–54": "35–54s", "55+": "over-55s",
  "Year 12 or less": "Year 12 leavers", "TAFE or trade": "the TAFE-trained", University: "graduates",
  NSW: "NSW voters", Vic: "Victorians", Qld: "Queenslanders", SA: "South Australians", WA: "Western Australians",
  "ACT/NT/Tas": "ACT, NT and Tasmanian voters", "Inner metro": "inner-metro voters", "Outer metro": "outer-metro voters",
  Provincial: "provincial voters", Rural: "rural voters", Mortgage: "mortgage holders", Renting: "renters", "Own outright": "outright owners" };
export const groupWords = (g) => WHO[g] || g;
const SHIFT_PARTY = { alp: "Labor", lnp: "the Coalition", onp: "One Nation", grn: "the Greens", oth: "others and independents" };
const SHIFT_GAP = { alp: "Labor", lnp: "Coalition", onp: "One Nation", grn: "Greens", oth: "others-and-independents" };
export function shiftHead(pair) {
  const [lead] = pair.lines, A = groupWords(pair.a), B = groupWords(pair.b);
  if ((lead.r0 - 1) * (lead.r1 - 1) <= 0) return cap(A) + " have " + (lead.r1 > lead.r0 ? "gained on " : "lost ground to ") + B + " in backing " + SHIFT_PARTY[lead.party];
  const closer = Math.abs(Math.log(lead.r1)) < Math.abs(Math.log(lead.r0));
  return "The " + SHIFT_GAP[lead.party] + " gap between " + A + " and " + B + " has " + (closer ? "narrowed" : "widened");
}
export function shiftDek(pair, electionDate) {
  const A = groupWords(pair.a), B = groupWords(pair.b), x = (v) => v.toFixed(2) + "×";
  const [lead, ...rest] = pair.lines;
  const when = MONF[+electionDate.slice(5, 7) - 1] + " " + electionDate.slice(0, 4);
  return cap(A) + " were " + x(lead.r0) + " as likely as " + B + " to back " + SHIFT_PARTY[lead.party] + " at the " + when + " election, and are " + x(lead.r1) + " now."
    + rest.map((l) => " For " + SHIFT_PARTY[l.party] + ": " + x(l.r0) + " then, " + x(l.r1) + " now.").join("");
}

/* social cohesion (cohesion-model.mjs). The public head compares good-or-better with poor-or-very-poor
   only when the 95% interval of their difference excludes zero, else the country is split; it adds the
   change on the last survey before the election only when the two months' intervals for "good or
   better" don't overlap. The Scanlon view's head says the score has held when its last three or more
   years are the same, else sets the latest against the chart's first year. It never compares with
   2007's 100: the survey moved from phone to mostly online in 2018. */
export function cohesionHead(months, electionDate) {
  const waves = months.filter((r) => r.g != null), last = waves.at(-1), before = waves.filter((r) => r.date < electionDate.slice(0, 7)).at(-1);
  const lean = last.net.lo > 0 ? "good" : last.net.hi < 0 ? "poor" : "";
  const base = lean === "good" ? "More Australians rate social cohesion good than poor"
    : lean === "poor" ? "More Australians rate social cohesion poor than good"
    : "Australians are split on whether social cohesion is good or poor";
  const moved = !before ? 0 : last.good.hi < before.good.lo ? -1 : last.good.lo > before.good.hi ? 1 : 0;
  if (!moved) return base;
  const but = (moved < 0 && lean === "good") || (moved > 0 && lean === "poor") ? ", but " : ", and ";
  return base + but + (moved < 0 ? "fewer" : "more") + " call it good than before the " + electionDate.slice(0, 4) + " election";
}
export const cohesionDek = (months) => "% rating social cohesion good or better, and % rating it poor or very poor, since " + monthYear(months[0].date);
export function cohesionIndexHead(domain, rows) {
  const what = domain === "Overall" ? "Scanlon’s cohesion index" : "Scanlon’s score for " + domain.charAt(0).toLowerCase() + domain.slice(1);
  const [first, value] = rows[0], [, latest] = rows.at(-1);
  let from = rows.length - 1;
  while (from && rows[from - 1][1] === latest) from--;
  if (rows.length - from >= 3) return what + " has held at " + latest + " since " + rows[from][0];
  const d = latest - value, pts = (n) => n + (n === 1 ? " point" : " points");
  return what + " is " + (d ? pts(Math.abs(d)) + (d < 0 ? " below" : " above") + " its " + first + " level" : "back at its " + first + " level");
}
export const cohesionIndexDek = (domain, rows) => "Yearly " + (domain === "Overall" ? "index" : domain.toLowerCase() + " score") + ", with 2007 set at 100, " + rows[0][0] + " to " + rows.at(-1)[0];

/* preferred prime minister: a leader "leads" only when the 95% interval of the lead among those who
   chose excludes zero, else the two are "level"; the opposition leader's pairing is said first */
export function ppmHead(L) {
  const pairs = L.ppm.series.filter((p) => !p.to && p.lead).sort((a, b) => (a.contest === "alb-han") - (b.contest === "alb-han"));
  if (!pairs.length) return "Preferred prime minister";
  const who = pairs.map((p) => ({ p, ahead: p.lead.lo > 0 ? p.pm : p.lead.hi < 0 ? p.opp : null }));
  if (who.length > 1 && who.every((w) => w.ahead === w.p.pm)) return who[0].p.pm + " leads both " + who.map((w) => w.p.opp).join(" and ") + " as preferred prime minister";
  const say = ({ p, ahead }) => (ahead ? ahead + " leads " + (ahead === p.pm ? p.opp : p.pm) : p.pm + " and " + p.opp + " are level");
  const [first, ...rest] = who;
  return say(first) + " as preferred prime minister" + rest.map((w) => "; " + say(w)).join("");
}
export const ppmDek = (L) => "% preferring each as prime minister, of those who chose one of the two, " + sinceElection(L);

/* ---------- past cycles (assets/dawn-cycles.json) ----------
   Every term at the month this one has reached. "Worst" is lowest: the
   biggest fall in a vote since the term's election, or the lowest leader
   figure. A party's primary vote is ranked by the share of its own starting
   vote it has lost (terms have opened anywhere from the low 30s to above
   50), with the ranks in points behind the charts' switch; the two-party
   vote and the leader figures are ranked in points. A term as low or lower
   counts against this one. The rules:
   - a vote that has not fallen: "No decline", unranked;
   - none as low: "worst on record", back to the first term with a figure;
   - half or more of past terms as low: its place, "9th worst of 30";
   - otherwise "worst since" the latest term as low, unless that is the term
     just before this one, when "second worst since" the one before that
     (or "second worst on record" where there is none).
   Ranks compare point estimates, and the page says so. */
export const CYCLE_STATS = [
  { key: "tpp", name: "Government’s two-party-preferred vote", unit: "points since the election", change: true, who: "govLead" },
  { key: "primary", name: "Government’s primary vote", unit: "points since the election", change: true, who: "govLead" },
  { key: "net", name: "PM’s net approval", unit: "net points", who: "pm" },
  { key: "ppmm", name: "PM’s lead as preferred PM", unit: "points", who: "pm" },
  { key: "oppr", name: "Opposition’s primary vote", unit: "points since the election", change: true, who: "oppParty" },
  { key: "oppnet", name: "Opposition leader’s net approval", unit: "net points", who: "oppLeader" },
];
/* the point every term is compared at: the last of the weekly grid, the days this term has run */
export const cycleNow = (C) => C.days.length - 1;
/* each vote measure can be read in points or as a share of its starting vote */
export const SHARE_KEYS = ["primary", "tpp", "oppr"];
export const cycleMode = (key) => (SHARE_KEYS.includes(key) ? "share" : "points");
/* a term's figure at point m, in either reading */
export const cycleValue = (t, key, m, mode = cycleMode(key)) => {
  const v = t[key][m];
  return v == null || mode !== "share" ? v : t.base && t.base[key] ? (100 * v) / t.base[key] : null;
};
export function cycleRank(C, key, mode = cycleMode(key)) {
  const st = CYCLE_STATS.find((s) => s.key === key), M = cycleNow(C);
  const at = (t) => ({ year: t.year, who: t[st.who], v: cycleValue(t, key, M, mode), points: t[key][M] });
  const cur = at(C.terms.find((t) => t.current));
  const past = C.terms.filter((t) => !t.current).map(at).filter((p) => p.v != null);
  const worse = cur.v == null ? [] : past.filter((p) => p.v <= cur.v);
  const out = { key, mode, cur, past: past.length, first: past.length ? past[0].year : null, worse };
  if (cur.v == null || !past.length) return { ...out, kind: "unread" };
  if (st.change && cur.v >= 0) return { ...out, kind: "gain" };
  if (!worse.length) return { ...out, kind: "record" };
  if (worse.length * 2 >= past.length) return { ...out, kind: "place", place: worse.length + 1, of: past.length + 1 };
  const last = worse[worse.length - 1];
  if (last.year !== past[past.length - 1].year) return { ...out, kind: "since", W: last };
  return { ...out, kind: "second", W: worse.length > 1 ? worse[worse.length - 2] : null };
}
const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const tag = (w) => w.year + " (" + w.who + ")";
export function cycleRankLine(r) {
  if (r.kind === "record") return "Worst on record, back to " + r.first;
  if (r.kind === "since") return "Worst since " + tag(r.W);
  if (r.kind === "second") return r.W ? "Second worst since " + tag(r.W) : "Second worst on record, back to " + r.first;
  if (r.kind === "place") return ordinal(r.place) + " worst of " + r.of + " terms";
  if (r.kind === "gain") return "No decline";
  return "Not yet read";
}
export const cycleChapeau = (C) => C.months + (C.months === 1 ? " month in:" : " months in:");

/* each chart's head: the same rank, as a sentence */
const HEADS = {
  primary: { who: "government", did: "lost this much primary vote", more: "lost more primary vote", thing: "The government’s primary vote", up: "The government’s primary vote has not fallen since the election" },
  tpp: { who: "government", did: "lost this much two-party-preferred vote", more: "lost more two-party-preferred vote", thing: "The government’s two-party-preferred vote", up: "The government’s two-party-preferred vote has not fallen since the election" },
  oppr: { who: "opposition", did: "lost this much primary vote", more: "lost more primary vote", thing: "The opposition’s primary vote", up: "The opposition’s primary vote has not fallen since the election" },
  net: { who: "prime minister", did: "been rated this low", more: "been rated lower", thing: "The prime minister’s net approval" },
  oppnet: { who: "opposition leader", did: "been rated this low", more: "been rated lower", thing: "The opposition leader’s net approval" },
  ppmm: { who: "prime minister", did: "done this badly as preferred PM", more: "done worse as preferred PM", thing: "The prime minister’s preferred-PM lead" },
};
export function cycleHead(C, key, mode = cycleMode(key)) {
  const r = cycleRank(C, key, mode), H = HEADS[key], when = " " + C.months + " months in";
  const termOf = (w) => w.who + "’s " + w.year + " term";
  if (mode === "share" && r.kind !== "gain" && r.kind !== "unread") {
    const measure = key === "tpp" ? "two-party-preferred vote" : "primary vote", own = " share of its " + measure;
    if (r.kind === "record") return "No " + H.who + " on record has lost a larger" + own + when;
    if (r.kind === "since") return "Not since " + termOf(r.W) + " has " + (H.who === "opposition" ? "an " : "a ") + H.who + " lost this large a" + own + when;
    if (r.kind === "second") return "Only one " + H.who + (r.W ? " since " + termOf(r.W) : " on record") + " has lost a larger" + own + when;
    return "The share of its " + measure + " the " + H.who + " has lost is the " + ordinal(r.place) + " largest of " + r.of + " terms" + when;
  }
  if (r.kind === "record") return "No " + H.who + " on record has " + H.did + when;
  if (r.kind === "since") return "Not since " + termOf(r.W) + " has " + (/^[aeiou]/.test(H.who) ? "an " : "a ") + H.who + " " + H.did + when;
  if (r.kind === "second") return "Only one " + H.who + (r.W ? " since " + termOf(r.W) : " on record") + " has " + H.more + when;
  if (r.kind === "place") return H.thing + " is the " + ordinal(r.place) + " worst of " + r.of + " terms" + when;
  if (r.kind === "gain") return H.up + "," + when;
  return H.thing + ", term by term";
}
const CYCLE_DEKS = {
  primary: "Change in the government’s primary vote since each election, points",
  tpp: "Change in the government’s two-party-preferred vote since each election, points",
  net: "The prime minister’s net approval, % approving less % disapproving",
  ppmm: "The prime minister’s lead as preferred PM, points, among those who chose one of the two",
  oppr: "Change in the opposition’s primary vote since each election, points",
  oppnet: "The opposition leader’s net approval, % approving less % disapproving",
};
const SHARE_DEKS = {
  primary: "Change in the government’s primary vote since each election, as a % of the vote it won there",
  tpp: "Change in the government’s two-party-preferred vote since each election, as a % of the vote it won there",
  oppr: "Change in the opposition’s primary vote since each election, as a % of the vote it won there",
};
/* past terms that have lost more points than this one but a smaller share, which
   only a larger starting vote can do: the share reading names them, so the
   points they lost are never out of sight. Up to three by name, then a count. */
export function morePoints(C, key) {
  const r = cycleRank(C, key, "share"), M = cycleNow(C);
  if (r.cur.v == null || r.cur.v >= 0) return [];
  const who = CYCLE_STATS.find((s) => s.key === key).who;
  return C.terms.filter((t) => !t.current && cycleValue(t, key, M, "share") != null && t[key][M] < r.cur.points && cycleValue(t, key, M, "share") > r.cur.v)
    .map((t) => ({ year: t.year, who: t[who] }));
}
export function morePointsLine(C, key) {
  const m = morePoints(C, key), side = key === "oppr" ? "opposition" : "government";
  if (!m.length) return "";
  if (m.length > 3) return m.length + " past " + side + "s lost more points by this stage, but from larger starting votes.";
  const names = m.map((w) => w.who + "’s " + w.year + " term");
  const list = names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1] : names[0];
  return list + " lost more points by this stage, but from " + (m.length > 1 ? "larger starting votes." : "a larger starting vote.");
}
export function cycleDek(C, key, mode = cycleMode(key)) {
  const first = C.terms.find((t) => t[key].some((v, m) => m > 0 && v != null));
  const share = mode === "share" && SHARE_DEKS[key];
  const lead = (share || CYCLE_DEKS[key]) + ": the first " + C.months + " months of every term since " + (first ? first.year : "the record began");
  const more = share ? morePointsLine(C, key) : "";
  return more ? lead + ". " + more : lead;
}
/* the terms a chart brings out: this one, the last, the one its rank names,
   then the worst at this month until there are five */
export function cycleLit(C, key, mode = cycleMode(key)) {
  const M = cycleNow(C), r = cycleRank(C, key, mode), val = (t) => cycleValue(t, key, M, mode);
  const have = C.terms.filter((t) => !t.current && val(t) != null);
  const lit = [C.terms.find((t) => t.current).year];
  const add = (y) => { if (y != null && lit.length < 5 && !lit.includes(y)) lit.push(y); };
  const before = C.terms.filter((t) => !t.current);
  add(before.length ? before[before.length - 1].year : null);
  if (r.W) add(r.W.year);
  for (const t of [...have].sort((a, b) => val(a) - val(b))) add(t.year);
  return lit;
}
export function cycleStatsHtml(C) {
  const h = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const signed = (v) => (v == null ? "–" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1));
  return CYCLE_STATS.map((s) => {
    const r = cycleRank(C, s.key, s.key === "tpp" ? "points" : cycleMode(s.key));
    const unit = s.key === "tpp" && C.tppRival === "onp" ? "points, now against One Nation" : s.unit;
    /* a primary vote shows its points, then the share its rank is read on */
    const share = r.mode === "share" && r.cur.v != null;
    const small = share ? "points, " + (r.cur.v > 0 ? "a gain of " : "") + Math.round(Math.abs(r.cur.v)) + "% of its " + C.election.date.slice(0, 4) + " vote" : unit;
    return `<li data-k="${s.key}"><span class="cy-k">${h(s.name)}<b>${h(cycleRankLine(r))}</b></span><span class="cy-v"><b>${signed(share ? r.cur.points : r.cur.v)}</b><small>${h(small)}</small></span></li>`;
  }).join("");
}

/* ---------- poll disagreement (disagree-data.mjs) ----------
   - the opening line: the points between the widest and narrowest pollster on
     the One Nation–Coalition split;
   - the month-by-month chart's head compares that gap now with the first month
     six pollsters or more were on it: "further apart" or "closer" only on a
     point or more's change, else "about as far apart"; "though closer than at
     <month>'s peak" where a month between ran a point or more wider;
   - the spread chart's head names the split only when its polls sit furthest
     beyond chance of all the primary measures, in points, and are beyond it
     (1.2 times, the site's line); otherwise the main site's head stands. */
export const splitGap = (rows, ym) => { const v = rows.map((r) => { const d = r.s.find((q) => q[0] === ym); return d ? d[1] : null; }).filter((x) => x != null); return v.length ? { n: v.length, gap: Math.round((Math.max(...v) - Math.min(...v)) * 10) / 10 } : { n: 0, gap: 0 }; };
export function splitMonths(P) {
  const yms = [...new Set(P.hero.flatMap((r) => r.s.map((d) => d[0])))].sort();
  const from = yms.findIndex((ym) => splitGap(P.hero, ym).n >= Math.min(6, P.hero.length));
  return yms.slice(Math.max(0, from)).map((ym) => ({ ym, ...splitGap(P.hero, ym) }));
}
const monthName = (ym, year) => MONF[+ym.slice(5, 7) - 1] + (year && ym.slice(0, 4) !== year ? " " + ym.slice(0, 4) : "");
export const splitChapeau = (P) => { const m = splitMonths(P); return f1(m[m.length - 1].gap) + " points apart:"; };
export function splitHead(P) {
  const m = splitMonths(P);
  if (m.length < 2) return "Where each pollster sits on the One Nation–Coalition split";
  const first = m[0], now = m[m.length - 1], d = now.gap - first.gap, year = now.ym.slice(0, 4);
  const peak = m.reduce((a, b) => (b.gap > a.gap ? b : a));
  const was = d >= 1 ? "further apart on the split than in " : d <= -1 ? "closer on the split than in " : "about as far apart on the split as in ";
  const tail = peak.gap - now.gap >= 1 && peak.ym !== first.ym && d > -1 ? ", though closer than at " + monthName(peak.ym, year) + "’s peak" : "";
  return "Pollsters are " + was + monthName(first.ym, year) + tail;
}
export function splitDek(P) {
  const m = splitMonths(P), first = m[0], now = m[m.length - 1];
  return "Each pollster’s lean on One Nation’s lead over the Coalition, points, month by month. The widest and narrowest were " + f1(first.gap) + " points apart in " + monthName(first.ym, now.ym.slice(0, 4)) + " and are " + f1(now.gap) + " now.";
}
export function spreadNow(P) {
  return P.spread.primary.map((s) => { const l = s.m[s.m.length - 1]; return l ? { id: s.id, name: s.name, sigma: l[1], floor: l[2], R: l[1] / l[2], excess: Math.sqrt(Math.max(0, l[1] * l[1] - l[2] * l[2])) } : null; }).filter(Boolean);
}
export function spreadHead(P) {
  const rows = spreadNow(P), top = [...rows].sort((a, b) => b.excess - a.excess)[0];
  return top && top.id === "split" && top.R >= 1.2 ? "Pollsters differ most on One Nation v the Coalition" : P.siteHead;
}
export function spreadDek(P) {
  const by = Object.fromEntries(spreadNow(P).map((r) => [r.id, r])), sp = by.split, sum = by.rd_right;
  if (!sp) return "How far a typical poll sits from the site’s estimate, against chance alone.";
  let s = "On that split, a typical poll sits " + f1(sp.sigma) + " points from the site’s estimate; chance alone would put it " + f1(sp.floor) + " away.";
  if (sum && sum.R >= 1.2) s += " The two parties’ combined vote also varies more than chance allows.";
  return s;
}

/* ---------- electoral map (emap-data.mjs) ----------
   - the opening line names the largest group's seats: "won" at the election,
     "holds" for the House as it sits;
   - the map's head says a majority only when that group has more than half.
   (The closest seats' line is the map's own, for whichever election is up: dmClosest in
   .build/map/app/app-9b-dawn-card.js.) */
const SEAT_NAMES = { alp: "Labor", lnp: "the Coalition", grn: "the Greens", onp: "One Nation", ind: "independents", oth: "others" };
export function seatLeader(seats) {
  const [k, n] = Object.entries(seats).sort((a, b) => b[1] - a[1])[0];
  return { k, n, total: Object.values(seats).reduce((t, v) => t + v, 0) };
}
export function emapChapeau(E) { const l = seatLeader(E.history[E.history.length - 1].seats); return cap(SEAT_NAMES[l.k]) + " won " + l.n + " of " + l.total + " seats:"; }
/* the Senate's line above its bar, as the page paints it for the latest election */
export function emapSenateChapeau(E) {
  const row = E.senate.history.at(-1), [a, b] = Object.entries(row.seats).sort((x, y) => y[1] - x[1]);
  const name = (k) => ({ alp: "Labor", lnp: "The Coalition", grn: "Greens", onp: "One Nation", ind: "Independents", oth: "Others" })[k];
  const level = b && b[1] === a[1];
  return (level ? name(a[0]) + " and " + (b[0] === "lnp" ? "the Coalition" : name(b[0])) : name(a[0])) + " held " + a[1] + " of " + row.total + " Senate seats" + (level ? " each" : "") + ":";
}
export function emapHead(E) {
  const seats = E.history[E.history.length - 1].seats, l = seatLeader(seats), need = Math.floor(l.total / 2) + 1;
  const [, second] = Object.entries(seats).sort((a, b) => b[1] - a[1]);
  return l.n >= need ? cap(SEAT_NAMES[l.k]) + " won a majority: " + l.n + " seats to " + (second[0] === "grn" ? "the Greens’" : SEAT_NAMES[second[0]] + "’s") + " " + second[1] : "No party won a majority in the House";
}

/* the vote switching page (assets/dawn-switching.json, the switching model).
   The rules:
   - A share is said as the nearest plain fraction, "About" while the
     fraction sits inside the figure's 95% interval, else "More than" or
     "Almost" (swShare).
   - The flow diagram's head names One Nation's biggest source of new voters:
     "Most … came from" only when its share of the gain clears half at the
     interval's low end, "the biggest source" when that low end also clears
     the next source's high end, else that they came from several parties.
   - The One Nation chart's heads say the higher of the Coalition's and
     Labor's rates while the model has the two apart, else that they are much
     the same; its gain view says the flow diagram's finding.
   - A party's own chart: "keeping fewer (more) of its 2025 voters than in
     February" only when the change in the share it kept since the first month
     passes (Holm across the party's five lines), else the share it has kept,
     with no clear change.
   - The retention head names the best or worst keeper only when it is apart
     from each of the other three, else says the four lie closer than that.
   - A note says "since February" something moved only for lines that pass
     Holm's correction across the lines they are chosen from; none passing is
     said as no clear change. */
export const SW_PARTY = {
  alp: { the: "Labor", start: "Labor", who: "Labor", pl: false },
  lnp: { the: "the Coalition", start: "The Coalition", who: "Coalition", pl: false },
  grn: { the: "the Greens", start: "The Greens", who: "Greens", pl: true },
  onp: { the: "One Nation", start: "One Nation", who: "One Nation", pl: false },
  oth: { the: "others", start: "Others", who: "minor-party and independent", pl: true },
};
const SW_KEEPERS = ["alp", "lnp", "grn", "onp"];
export function swShare(v, ci) {
  const [a, b] = PLAIN.reduce((best, f) => (Math.abs(v - 100 * f[0] / f[1]) < Math.abs(v - 100 * best[0] / best[1]) ? f : best));
  const d = v - 100 * a / b;
  const lead = Math.abs(d) <= Math.max(0.5, ci || 0) ? "About" : d < 0 ? "Almost" : "More than";
  return lead + " " + (a === 1 && b === 2 ? "half of" : COUNT[a] + " in " + COUNT[b]);
}
const lower1 = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const swSince = (S) => MONF[+S.since.slice(5, 7) - 1] + " " + S.since.slice(0, 4);
const swMonth = (S) => MONF[+S.since.slice(5, 7) - 1];
const swList = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
const pc0 = (v) => Math.round(v) + "%";
export const switchLatest = (S, line) => line.replace(/^Latest poll is/, "The latest table is");
export function switchGainStory(S) {
  const [top, next] = Object.entries(S.gains).sort((a, b) => b[1].v - a[1].v);
  const [k, g] = top;
  if (g.lo > 50) return { lead: k, head: "Most of One Nation’s new voters came from " + SW_PARTY[k].the };
  if (g.lo > next[1].hi) return { lead: k, head: SW_PARTY[k].start + (SW_PARTY[k].pl ? " are" : " is") + " One Nation’s biggest source of new voters" };
  return { lead: null, head: "One Nation’s new voters have come from several parties" };
}
export const switchFlowDek = () => "% of the national vote: each party’s 2025 voters along the top, where they are now along the foot";
export function switchOnHead(S) {
  const l = S.toOn.lnp, a = S.toOn.alp;
  if (!S.compare.apart) return "Coalition and Labor voters have moved to One Nation at much the same rate";
  const [k, r] = l.v >= a.v ? ["lnp", l] : ["alp", a];
  return swShare(r.v, r.ci) + " 2025 " + SW_PARTY[k].who + " voters now back One Nation";
}
export const switchOnDek = (S) => "% of each party’s 2025 voters now backing One Nation, since " + swSince(S);
export const switchGainDek = (S) => "% of One Nation’s new voters from each 2025 party, since " + swSince(S);
export function switchOnNote(S) {
  const moved = ["lnp", "alp", "oth", "grn"].filter((k) => S.toOn[k].trend.sig);
  if (!moved.length) return "No group’s rate has clearly changed since " + swMonth(S) + ".";
  const said = moved.map((k) => { const t = S.toOn[k].trend;
    return "the share of " + SW_PARTY[k].who + " voters backing it has " + (t.chg > 0 ? "risen" : "fallen") + ", from " + pc0(t.from) + " to " + pc0(t.to); });
  return "Since " + swMonth(S) + ", " + swList(said) + (moved.length < 4 ? "; no other group’s rate has clearly changed." : ".");
}
export function switchGoHead(S, c) {
  const P = SW_PARTY[c], kept = S.rows[c].dests.kept, t = kept.trend;
  if (t.sig) return P.start + (P.pl ? " are" : " is") + " keeping " + (t.chg < 0 ? "fewer" : "more") + " of " + (P.pl ? "their" : "its") + " 2025 voters than in " + swMonth(S);
  return P.start + (P.pl ? " have" : " has") + " kept " + lower1(swShare(kept.v, kept.ci)).replace(/ half of$/, " half") + " of " + (P.pl ? "their" : "its") + " 2025 voters, with no clear change since " + swMonth(S);
}
export const switchGoDek = (S, c) => "% of 2025 " + SW_PARTY[c].who + " voters now backing each other party, since " + swSince(S);
export function switchGoNote(S, c) {
  const moves = Object.entries(S.rows[c].dests).filter(([d, q]) => d !== "kept" && q.trend.sig);
  if (!moves.length) return "No move to another party has clearly changed since " + swMonth(S) + ".";
  const said = (up) => { const k = moves.filter(([, q]) => (q.trend.chg > 0) === up).map(([d]) => SW_PARTY[d].the);
    return k.length ? "the " + (k.length > 1 ? "moves" : "move") + " to " + swList(k) + " " + (k.length > 1 ? "have" : "has") + " clearly " + (up ? "grown" : "shrunk") : ""; };
  return "Since " + swMonth(S) + ", " + [said(true), said(false)].filter(Boolean).join(" and ") + ".";
}
export function switchKeptHead(S) {
  const order = [...SW_KEEPERS].sort((a, b) => S.rows[b].dests.kept.v - S.rows[a].dests.kept.v);
  const apart = (k) => SW_KEEPERS.every((o) => o === k || S.keptApart[k + "|" + o]);
  const top = order[0], bot = order[order.length - 1];
  const has = (k) => (SW_PARTY[k].pl ? " have" : " has");
  if (apart(top)) return SW_PARTY[top].start + has(top) + " held on to more of " + (SW_PARTY[top].pl ? "their" : "its") + " 2025 voters than any other party";
  if (apart(bot)) return SW_PARTY[bot].start + has(bot) + " lost more of " + (SW_PARTY[bot].pl ? "their" : "its") + " 2025 voters than any other party";
  return "No party stands out for keeping its 2025 voters, or for losing them";
}
export const switchKeptDek = (S) => "% of each party’s 2025 voters still backing it, since " + swSince(S);
export function switchKeptNote(S) {
  const moved = SW_KEEPERS.filter((k) => S.keptTrend[k].sig);
  if (!moved.length) return "No party’s share has clearly changed since " + swMonth(S) + ".";
  const said = moved.map((k) => { const t = S.keptTrend[k];
    return SW_PARTY[k].the + (SW_PARTY[k].pl ? " have" : " has") + " gone from " + pc0(t.from) + " to " + pc0(t.to); });
  return "Since " + swMonth(S) + ", " + swList(said) + (moved.length < 4 ? "; no other party’s share has clearly changed." : ".");
}
/* what the tables add up to against the primary estimate, party by party:
   the widest gap is named, so the foot of the diagram can't pass for it */
export function switchTotalsNote(S, prim) {
  const keys = ["alp", "lnp", "grn", "onp", "oth"];
  const total = (k) => keys.reduce((s, g) => s + S.flows[g][k], 0);
  const gaps = keys.map((k) => ({ k, t: total(k), p: prim[k] })).sort((a, b) => Math.abs(b.t - b.p) - Math.abs(a.t - a.p));
  const w = gaps[0], who = w.k === "oth" ? "others" : SW_PARTY[w.k].the;
  return "The totals along the foot are what the switching tables add up to. The Primaries estimate reads every poll and differs by up to "
    + f1(Math.abs(w.t - w.p)) + " points (" + who + ": " + f1(w.p) + "%).";
}
export function copyFor(D) {
  const st = tppStory(D);
  return {
    asOf: fdate(D.asOf),
    votesHead: votesHead(D).head, votesDek: votesDek(D),
    tppHead: st.head, tppDek: st.dek,
    flowsHead: flowsHead(D),
  };
}

/* the public opinion page's lede: what is on it and how fresh it is, counted from the page's own data
   (the Australian Election Study is counted apart, as the catalogue counts it) */
export function opinionLede(src, newest) {
  const houses = Object.keys(src.houses).filter((h) => !src.longRun || h !== src.longRun.house).length;
  const topics = src.topics.filter((t) => t.blocks.length || t.more.length).length;
  return "What else Australians tell the pollsters: " + src.counts.questions + " questions from " + houses + " pollsters, in " + topics + " topics."
    + (newest ? " The newest was published on " + fdate(newest) + "." : "");
}
