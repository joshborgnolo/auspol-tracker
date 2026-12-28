/* poll-parts.mjs: What one poll's row carries beyond its vote: its leader questions, and its change since the
   pollster's last. */
import fs from "node:fs";
import path from "node:path";
import { ROOT, D, JUR, impliedAlp2pp, POLLS, metricOf, PPM_BY, APPR_BY, H2_BY, ALT_BY, r1 } from "./polls.mjs";
import { share2pp, impOk, impliedOn, primaryVal } from "./averages.mjs";
import { directionOnlyPolls } from "./direction.mjs";

/* ---- per-poll leadership / alt builders -------------------------------- */
const oppKey = JUR
  ? (name) => (name === JUR.eras.opp[JUR.eras.opp.length - 1].name ? "taylor" : "ley")   // see eraOf
  : (name) => (name === "Ley" ? "ley" : "taylor");
export function buildPpm(date, firm) {
  const k = date + "|" + firm, p = PPM_BY.get(k);
  if (!p) return {};
  // every preferred-PM contest this poll published, as its own set – the main
  // row, any extra contests (7th element), then the Albanese-v-Hanson H2. Each
  // is a distinct MEASURE (two-way vs three-way etc.), never merged.
  const contest = (alb, opp, han, kind = null) => {
    const s = { alb };
    if (opp != null) s[oppKey(p.oppName)] = opp;
    if (han != null) s.hanson = han;
    if (kind === "2pmp") s.label = "Two-PM preferred";
    /* what is left over is "unsure" only where every name asked about has its share */
    if (alb != null && opp != null) s.unc = Math.max(0, Math.round(100 - (alb + opp + (han || 0))));
    return s;
  };
  const sets = [contest(p.alb, p.opp, p.han)];
  // a row that says a name's share was not printed: the printed unsure figure or none, and three names are three
  if (p.partial) { if (p.und != null) sets[0].unc = p.und; else delete sets[0].unc; }
  if (p.threeWay) sets[0].label = "three-way PPM";
  if (Array.isArray(p.extra)) {
    for (const c of p.extra) sets.push(contest(c.alb, c.opp ?? null, c.hanson ?? c.han ?? null, c.kind ?? null));
  }
  const h2 = H2_BY.get(k);
  if (h2) sets.push({ alb: h2.alb, hanson: h2.han, unc: Math.max(0, 100 - h2.alb - h2.han) });
  return sets.length > 1 ? { ppmSets: sets } : { ppm: sets[0] };
}
for (const p of directionOnlyPolls) Object.assign(p, buildPpm(p.released, p.pollster));
export function buildAlt(date, firm) {
  const a = ALT_BY.get(date + "|" + firm), out = {};
  if (a && a.ao != null) out.tppAlt = { alp: r1(a.ao), onp: r1(100 - a.ao) };
  if (a && a.lo != null) out.tppAlt2 = { lnp: r1(a.lo), onp: r1(100 - a.lo) };
  return out;
}
/* tpp3 is a per-poll field (Fox & Hedgehog prints a three-cornered
   preferred every wave; Roy Morgan (SMS) printed one for its 13–14 May
   2026 post-budget special), so it rides with the row rather than a join
   map, the same way undecided and tppFlows do. */
export function build3cp(p) {
  if (!p.tpp3) return {};
  return { tppKind: "3cp", tpp3: { alp: r1(p.tpp3.alp), lnp: r1(p.tpp3.lnp), onp: r1(p.tpp3.onp) } };
}
export function primaryOf(p) {
  // the shares as printed - a rescaled (undecidedIn) wave shows its own table
  if (p.pubPrim) p = p.pubPrim;
  return { alp: p.alp, lnp: p.lnp, grn: p.grn, onp: p.onp, oth: (p.ind == null && p.oth == null) ? null : r1((p.ind ?? 0) + (p.oth ?? 0)) };
}
// normalised ALP 2PP share (pairs that don't sum to 100 – e.g. an
// undecided-inclusive 48/47 – are rescaled) for scatter / lean maths
export const alpNOf = (p) => (p.tpp_alp == null ? null : r1(share2pp(p)));

/* THREE questions, and they are not the same one. Roy Morgan asks who you
   would vote for and reports the share who can't say — undecided on FIRST
   preferences, set aside before its primaries are reported, which is why they
   sum to 100. Essential's undecided is downstream of that: its published
   two-party pair sums to under 100 because the people who wouldn't nominate a
   side are still in it, so the shortfall IS the undecided share, after
   preferences. That is already recorded once, as pollsterRules — so it is
   derived here rather than typed in again, and it is drawn as its own line
   rather than averaged into the other, exactly as approval and favourability
   are kept apart. Resolve's is the mirror question: respondents HAVE named a
   party, but when asked "How firm are you with your vote?" not all are
   firm — TOTAL SOFT is the share who might still move. It rides the same
   `undecided` row field with its own basis, because it belongs to the same
   panel (the movable share of the electorate) and no wave carries two of
   these bases at once. */
const TPP_UNDECIDED = new Set(Object.entries(D.pollsterRules || {})
  .filter(([, r]) => r && r.tppIncludesUndecided).map(([firm]) => firm));
/* the rolling collection page a pollster's dated release also lives at
   (Essential's Federal Political Insights hub, which carries the current
   tables alongside each numbered report). Declared once as a pollster rule
   and attached to that house's releases so the expanded poll can offer both
   addresses – the dated page and the hub – without typing the hub URL onto
   every wave. */
export const RELEASE_HUB = new Map(Object.entries(D.pollsterRules || {})
  .filter(([, r]) => r && r.releaseHub).map(([firm, r]) => [firm, r.releaseHub]));
export const REPORT_OVERVIEW = new Map(Object.entries(D.pollsterRules || {})
  .filter(([, r]) => r && r.overviewUrl).map(([firm, r]) => [firm, r.overviewUrl]));
/* What each house's primary-vote shares are OF, printed beside every sample
   ("1,500 D"): D = decided voters, undecideds set aside with no leaner
   question; D+L = decided plus leaners (undecideds asked which way they
   lean, the rest set aside); A = all voters, undecideds kept in the base,
   so the parties add to less than 100 (Essential asks a leaner but keeps
   those still unsure in - a leaner moves people between rows, never out of
   the base, so it is still A); F = forced choice, no undecided option, so
   everyone is allocated and the parties add to 100 (Resolve; user call
   2026-11-21 - not A, which would say undecideds sit in its shares). A house whose two-party figure has another base than its
   primaries carries a per-facet pair: the 2PP views' default, the implied
   2PP, is read off Essential's primaries rescaled to leave the undecided out
   (poolPrim) - D+L. "As published" (facet key twoppPub, which falls back to
   the primaries' base) prints its 2PP+ pair raw, unsure still in (44-52) - A.
   Each is the house's own methodology statement (in the repo's -src caches
   where noted). A sub-series - "Newspoll (pooled)", "DemosAU (MRP)",
   "Roy Morgan (SMS)" - reads its parent's. A house with no statement found
   prints no letter rather than a guess (Wolf & Smith, Agenda C Synesis). */
/* the house table lives in data/ so the downloads page reads the same one */
const POLL_BASES = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "poll-house-bases.json"), "utf8")).houses;
export const pollBases = Object.fromEntries([...new Set(POLLS.map((p) => p.pollster))]
  .map((h) => [h, POLL_BASES[h] || POLL_BASES[h.replace(/\s*\([^)]*\)$/, "")] || null])
  .filter(([, b]) => b));
export const undecidedOf = (p) => {
  if (p.undecided != null) return { v: p.undecided, basis: "first" };
  if (p.soft != null && ["Resolve", "Resolve Strategic"].includes(p.pollster ?? p.firm)) return { v: p.soft, basis: "soft" };
  if (TPP_UNDECIDED.has(p.pollster) && p.tpp_alp != null && p.tpp_lnp != null) {
    const gap = r1(100 - (p.tpp_alp + p.tpp_lnp));
    // a pair that does sum to 100 is a normalised one, not a nil reading
    if (gap > 0.5) return { v: gap, basis: "tpp" };
  }
  return null;
};
/* ---- 5b. change indicators – each measure vs the SAME pollster's previous
   poll that reported it. Tracks the last non-null value per pollster+measure
   over date-sorted polls, so a delta compares like-for-like even when a firm
   skips a measure some waves (this is how a pollster's own "+6, best since
   December" reads). Keyed date|pollster → { d:{measure:Δ}, r:{measure:refISO} }. */
const CHG_MEASURES = {
  alp2pp:    (p, a, pm) => p.tpp_alp ?? null,
  // as printed, like the figures beside them (primaryOf)
  pAlp:      (p, a, pm) => (p.pubPrim || p).alp ?? null,
  pLnp:      (p, a, pm) => (p.pubPrim || p).lnp ?? null,
  pGrn:      (p, a, pm) => (p.pubPrim || p).grn ?? null,
  pOnp:      (p, a, pm) => (p.pubPrim || p).onp ?? null,
  /* "Other" on screen is IND+OTH combined (primaryVal's oth branch), so the
     delta must compare the combined series – a wave filing ind-only shows a
     Other cell but would look missing to a p.oth-only delta. */
  pOth:      (p, a, pm) => primaryVal(p.pubPrim || p, "oth"),
  // the movable share – "can't say" beside the primaries (Roy Morgan), the
  // shortfall inside the two-party pair (Essential), and the not-firm share
  // of the decided (Resolve). Each is that house's own series, so a delta
  // compares like with like
  und:       (p, a, pm) => (undecidedOf(p) || {}).v ?? null,
  // Roy Morgan/RedBridge's other published 2PP – the pair allocated on
  // 2025-election preference flows. Only those two houses carry it, so the
  // series is each house's own and the delta keys to its previous wave
  flows:     (p, a, pm) => p.tpp_flows ?? null,
  /* RedBridge/Accent's cohort forced-choice figures, one measure each: the
     Labor share when Coalition voters are pressed into Labor-v-One Nation
     (tpp_split_on.lnp) and when One Nation voters are pressed Labor-v-the
     Coalition (tpp_split.onp), plus the Greens/other cohorts on both
     questions. One house prints them, so each series is that house's own
     and the delta keys to its previous wave. */
  splitCoal: (p) => (p.tpp_split_on && p.tpp_split_on.lnp != null ? p.tpp_split_on.lnp : null),
  splitOnp:  (p) => (p.tpp_split && p.tpp_split.onp != null ? p.tpp_split.onp : null),
  splitGrn:   (p) => (p.tpp_split && p.tpp_split.grn != null ? p.tpp_split.grn : null),
  splitGrnOn: (p) => (p.tpp_split_on && p.tpp_split_on.grn != null ? p.tpp_split_on.grn : null),
  splitOth:   (p) => (p.tpp_split && p.tpp_split.oth != null ? p.tpp_split.oth : null),
  splitOthOn: (p) => (p.tpp_split_on && p.tpp_split_on.oth != null ? p.tpp_split_on.oth : null),
  // every implied-eligible wave's own implied figure – its primaries read
  // through the fixed 2025 flow table (the same number the detail shows as
  // alpImp). The series the implied-basis "Since last wave" moves key to,
  // whether or not the poll printed a pair of its own
  imp:       (p, a, pm) => (impOk(p) ? r1(impliedAlp2pp(p)) : null),
  // the same wave re-read under the ALP-v-ON first-principles flow set – the
  // number the detail shows as alpOnImp; its own series per pollster
  impOn:     (p, a, pm) => (impOk(p) ? r1(impliedOn(p)) : null),
  albNet:    (p, a, pm) => (a ? a.alb ?? null : null),
  taylorNet: (p, a, pm) => (a ? a.opp ?? null : null),
  hansonNet: (p, a, pm) => (a ? a.han ?? null : null),
  // favourability, whichever slot holds it: the primary net where that is the
  // leader's metric at the house, else the release's second reading
  // (detail.fav - Resolve's likeability beside its performance question)
  albFav:    (p, a) => favOf(p, a, "alb"),
  taylorFav: (p, a) => favOf(p, a, "opp"),
  hansonFav: (p, a) => favOf(p, a, "han"),
  // the One Nation head-to-head 2PPs, each tracked as its own measure so the
  // 2nd/3rd matchups get their own change vs the pollster's last publication
  altAlpOn:  (p, a, pm, alt) => (alt ? alt.ao ?? null : null),
  altLnpOn:  (p, a, pm, alt) => (alt ? alt.lo ?? null : null),
  // preferred PM – the MAIN contest only (extra matchups aren't comparable)
  ppmAlb:    (p, a, pm) => (pm ? pm.alb ?? null : null),
  ppmOpp:    (p, a, pm) => (pm ? pm.opp ?? null : null),
  ppmHan:    (p, a, pm) => (pm ? pm.han ?? null : null),
};
function favOf(p, a, lk) {
  if (!a) return null;
  return metricOf(p.pollster, lk, p.date) === "fav" ? a[lk] ?? null : (a.splits && a.splits.fav ? a.splits.fav[lk] ?? null : null);
}
/* a leader's change is to the same question about the same person: a net
   series is keyed by its metric (Resolve rated Hanson on likeability until
   July 2026, performance after - a +5 performance is not 9 down on a +14
   likeability) and the opposition leader's by name (Ley's last -23 is not
   Taylor's baseline) */
const CHG_LEADER = { albNet: "alb", taylorNet: "opp", hansonNet: "han", albFav: "alb", taylorFav: "opp", hansonFav: "han" };
const chgSeries = (p, a, k) => {
  const lk = CHG_LEADER[k];
  if (!lk) return "";
  return (k.endsWith("Net") ? "|" + metricOf(p.pollster, lk, p.date) : "") + (lk === "opp" && a && a.oppName ? "|" + a.oppName : "");
};
export const chgByKey = {};
const lastMV = {};   // "pollster|measure" → { val, date }
for (const p of [...POLLS].sort((a, b) => a.date.localeCompare(b.date) || a.pollster.localeCompare(b.pollster))) {
  const a = APPR_BY.get(p.date + "|" + p.pollster);
  const pm = PPM_BY.get(p.date + "|" + p.pollster);
  const alt = ALT_BY.get(p.date + "|" + p.pollster);
  const d = {}, r = {};
  for (const [k, fn] of Object.entries(CHG_MEASURES)) {
    const v = fn(p, a, pm, alt);
    if (v == null) continue;
    const mk = p.pollster + "|" + k + chgSeries(p, a, k), prev = lastMV[mk];
    if (prev) { d[k] = +(v - prev.val).toFixed(1); r[k] = prev.date; }
    lastMV[mk] = { val: v, date: p.date };
  }
  chgByKey[p.date + "|" + p.pollster] = Object.keys(d).length ? { d, r } : null;
}
