import { steady } from "../steady-json.mjs";
import { GRP_HEADS, GRP_WORDS, grpName } from "./group-labels.mjs";
import { pollsterLabel } from "./poll-heading.mjs";

// The comparison bars and the five-and-one ggplot panels, drawn from the group model's figures for
// today (the main site's demographics payload): shares, 95% intervals, curves, heads and sentences.
// What is fixed here is only what each facet compares and how its groups are named in a sentence.
const parties = ["the Greens", "Labor", "Others", "the Coalition", "One Nation"];
const partyKeys = ["grn", "alp", "oth", "lnp", "onp"];
const partyShortNames = { alp: "ALP", onp: "ON", lnp: "L/NP", grn: "GRN", oth: "OTH" };

/* `set` is the model's set; `comparison` the two
   groups the sunrise bars set side by side (first and last unless named); `prefers` the claims the
   panel's head tries first, each only while the model carries it (panelHead) */
const FACETS_SHOWN = [
  { id: "generation", set: "generation", label: "Generation", noun: "generation", appeal: "intergenerational appeal",
    subject: "Boomers", baseline: "Gen Z voters",
    groups: ["Gen Z", "Millennials", "Gen X", "Boomers"],
    where: ["among Gen Z", "among Millennials", "among Gen X", "among Boomers"],
    sub: { kind: "steady" }, tapNoun: "a generation", prefers: [{ kind: "even" }, { kind: "varies" }] },
  { id: "age", set: "age", label: "Age group", noun: "age", appeal: "appeal across age groups",
    subject: "voters aged 55+", baseline: "18–34-year-olds",
    groups: ["18–34", "35–54", "55+"],
    where: ["among 18–34s", "among 35–54s", "among over-55s"],
    sub: { kind: "shift", who: "Older voters", target: "55+", form: "moreless" },
    reference: true, tapNoun: "an age group", prefers: [{ kind: "varies" }] },
  { id: "gender", set: "gender", label: "Gender", noun: "gender", appeal: "appeal across genders",
    subject: "women", baseline: "men",
    groups: ["Women", "Men"],
    where: ["among women", "among men"],
    sub: { kind: "steady" },
    reference: true, tapNoun: "a gender", prefers: [] },
  { id: "education", set: "education", label: "Education", noun: "education", appeal: "appeal across levels of education",
    subject: "university graduates", baseline: "voters without post-school education",
    groups: ["Year 12 or less", "TAFE or trade", "University"],
    where: ["among voters with Year 12 or less", "among TAFE- or trade-trained voters", "among university graduates"],
    sub: { kind: "shift", who: "Graduates", target: "University", form: "moreless" },
    tapNoun: "a group", prefers: [{ kind: "lowest", party: "onp", group: "University" }] },
  { id: "housing", set: "housing", label: "Housing tenure", noun: "housing tenure", appeal: "appeal across housing tenures",
    subject: "renters", baseline: "outright homeowners",
    groups: ["Own outright", "Mortgage", "Renting"],
    where: ["among outright homeowners", "among mortgage holders", "among renters"],
    sub: { kind: "shift", who: "Renters", target: "Renting", form: "moreless" },
    reference: true, tapNoun: "a tenure group", prefers: [] },
  { id: "working", set: "working", label: "Work status", noun: "work-status group", appeal: "appeal across work statuses",
    subject: "retirees", baseline: "full-time workers",
    groups: ["Full time", "Part time", "Retired"],
    where: ["among full-time workers", "among part-time workers", "among retirees"],
    sub: { kind: "steady" },
    reference: true, tapNoun: "a work-status group", prefers: [] },
  { id: "state-territory", set: "state", label: "State/territory", noun: "state", appeal: "appeal across the states",
    subject: "Queenslanders", baseline: "voters in the combined ACT, NT and Tasmania group",
    groups: ["NSW", "Vic", "Qld", "SA", "WA", "ACT/NT/Tas"], comparison: [5, 2],
    sub: { kind: "leaders", pooled: "ACT/NT/Tas" },
    where: ["in New South Wales", "in Victoria", "in Queensland", "in South Australia", "in Western Australia", "in the ACT, NT and Tasmania"],
    tapNoun: "a state", prefers: [{ kind: "highest", party: "onp", group: "Qld" }] },
  { id: "seat-type", set: "location", label: "Seat type", noun: "seat type", appeal: "appeal across seat types",
    subject: "voters in rural seats", baseline: "inner metro voters",
    groups: ["Inner metro", "Outer metro", "Provincial", "Rural"],
    where: ["in inner metro seats", "in outer metro seats", "in provincial seats", "in rural seats"],
    sub: { kind: "shift", who: "Rural seats", target: "Rural", form: "updown" },
    whole: true, reference: true, tapNoun: "a seat type", prefers: [{ kind: "range", party: "onp" }] },
  { id: "language", set: "language", label: "Language at home", noun: "language spoken at home", appeal: "appeal across languages",
    subject: "those who speak another language", baseline: "voters who speak only English at home",
    sub: { kind: "shift", who: "Other languages at home", target: "Other language", form: "moreless" },
    groups: ["English only", "Other language"],
    where: ["among voters who speak only English at home", "among voters who speak another language at home"],
    prefers: [] },
  { id: "income", set: "income", label: "Income", noun: "income", appeal: "appeal across income bands",
    subject: "higher earners", baseline: "lower earners",
    sub: { kind: "shift", who: "Higher earners", target: "Higher earners", form: "moreless" },
    groups: ["Lower earners (bottom 50%)", "Higher earners (top 15%)"],
    where: ["among lower earners", "among higher earners"],
    prefers: [] },
];

/* Two groups differ for a party when the gap between their figures is wider than the gap's own 95%
   margin, which the model draws for the pair (gen-data's dawn-group-gaps.json): the figure and the
   margin a second tap prints, so no head, dot or join can disagree with the reading. A chart built
   without margins (a test's made-up figures) combines the two groups' intervals as independent. */
export function apart(chart, p, i, j) {
  const margin = chart.gaps ? chart.gaps[p][pairAt(chart.groups.length, i, j)] : Math.hypot(chart.halfWidths[p][i], chart.halfWidths[p][j]);
  return Math.abs(chart.votes[p][i] - chart.votes[p][j]) > margin;
}
/* where a pair sits among a chart's pairs: 0–1, 0–2 … 1–2 … (the page's reader counts the same way) */
export const pairAt = (n, i, j) => { const a = Math.min(i, j), b = Math.max(i, j); return a * n - (a * (a + 1)) / 2 + b - a - 1; };
/* a facet's margins as the charts read them, [party][pair]: today's, and each month's by its name */
function gapMargins(gaps, facet) {
  const set = gaps.sets[facet.set], n = facet.groups.length, rows = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const row = set?.[facet.groups[i] + "|" + facet.groups[j]] || set?.[facet.groups[j] + "|" + facet.groups[i]];
    if (!row) throw new Error(`dawn demographics: no margin on the gap between ${facet.groups[i]} and ${facet.groups[j]}`);
    rows.push(new Map(row.map(([ym, ...m]) => [ym, m])));
  }
  return (ym) => partyKeys.map((k) => rows.map((r) => {
    const m = r.get(ym)?.[gaps.order.indexOf(k)];
    if (!(m > 0)) throw new Error(`dawn demographics: ${facet.id} has no gap margin for ${k} in ${ym}`);
    return m;
  }));
}
/* a party's curves: its differing pairs, nearest groups first, skipping any two already joined
   through others, so each panel shows who differs without drawing every pair */
export function curves(chart, p) {
  const n = chart.groups.length, root = chart.groups.map((_, i) => i);
  const find = (i) => (root[i] === i ? i : (root[i] = find(root[i])));
  const out = [];
  for (let span = 1; span < n; span++) for (let i = 0; i + span < n; i++) {
    const j = i + span;
    if (find(i) === find(j) || !apart(chart, p, i, j)) continue;
    root[find(j)] = find(i);
    out.push([i, j]);
  }
  return out;
}

/* The panel's subtitle, by rule, in the page's shorthand. Every clause needs the project's own test
   (apart): a party is named only where it differs clearly from every group it is compared with,
   and in the same direction. null when nothing passes, and the panel keeps its plain head. */
const serial = (xs) => (xs.length < 3 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")}, and ${xs.at(-1)}`);
const PARTY_ORDER = [1, 3, 4, 0, 2];
export function subtitle(chart) {
  const { sub } = chart;
  if (!sub) return null;
  const at = chart.groups.map((_, i) => i);
  if (sub.kind === "steady") {
    const steady = partyKeys.map((_, p) => p).filter((p) => !at.some((i) => at.some((j) => j > i && apart(chart, p, i, j))));
    if (chart.groups.length < 3 || steady.length !== 1) return null;
    const p = steady[0], poss = parties[p] + (plural(p) ? "’" : "’s");
    return `Only ${poss} support holds steady across ${chart.noun}s`;
  }
  if (sub.kind === "shift") {
    const t = chart.groups.indexOf(sub.target), others = at.filter((i) => i !== t);
    const dir = (p) => {
      const signs = others.map((i) => Math.sign(chart.votes[p][t] - chart.votes[p][i]));
      return others.every((i) => apart(chart, p, t, i)) && signs.every((x) => x === signs[0]) ? signs[0] : 0;
    };
    const named = (p) => (sub.form === "updown" ? parties[p].replace(/^the /, "") : { alp: "Labor", onp: "One Nation", lnp: "Coalition", grn: "Green", oth: "Others" }[partyKeys[p]]);
    const up = PARTY_ORDER.filter((p) => dir(p) > 0).map(named), down = PARTY_ORDER.filter((p) => dir(p) < 0).map(named);
    if (!up.length && !down.length) return null;
    const bits = sub.form === "updown"
      ? [up.length && `${serial(up)} up`, down.length && `${serial(down)} down`]
      : [down.length && `Less ${serial(down)}`, up.length && `${down.length ? "more" : "More"} ${serial(up)}`];
    return `${sub.who}: ${bits.filter(Boolean).join(", ")}`;
  }
  if (sub.kind === "leaders") {
    const pooled = chart.groups.indexOf(sub.pooled);
    const rank = ["onp", "lnp", "alp", "grn", "oth"];
    const led = partyKeys.flatMap((_, p) => {
      const g = chart.votes[p].indexOf(Math.max(...chart.votes[p]));
      if (g === pooled || !at.every((i) => i === g || apart(chart, p, g, i))) return [];
      return [{ p, g, lead: chart.votes[p][g] - Math.max(...chart.votes[p].filter((_, i) => i !== g)) }];
    }).sort((a, b) => rank.indexOf(partyKeys[a.p]) - rank.indexOf(partyKeys[b.p]));
    if (!led.length) return null;
    const bits = led.map((e, k) => (k ? `${parties[e.p]} ${chart.where[e.g]}` : `${cap(parties[e.p])} ${plural(e.p) ? "lead" : "leads"} ${chart.where[e.g]}`));
    return bits.length < 3 ? bits.join(", ") : `${bits.slice(0, -1).join(", ")}, and ${bits.at(-1)}`;
  }
  return null;
}

/* How much a facet determines voting intention: the share of the electorate's variation in first
   preferences that lies between its groups, over all five lanes (a multi-party eta-squared).
   Each group's share of adults weights it (the model's DEMO_SHARE), and the groups' own sampling
   variance, taken from their 95% intervals, is taken off so that a facet with many small groups
   isn't ranked up for noise alone. 0 means the groups vote alike; 1 would mean a group fixes the vote. */
export function determination(groups) {
  return score(groups.map((g) => g.share), groups.map((g) => partyKeys.map((k) => g.v[k] / 100)),
    groups.map((g) => partyKeys.map((k) => g.ci[k] / 100 / 1.96)));
}
/* shares, proportions and standard errors by group, by party */
function score(share, v, se) {
  const total = share.reduce((a, b) => a + b, 0), w = share.map((x) => x / total);
  let between = 0, spread = 0;
  partyKeys.forEach((_, p) => {
    const mean = v.reduce((t, row, g) => t + w[g] * row[p], 0);
    between += v.reduce((t, row, g) => t + w[g] * ((row[p] - mean) ** 2 - se[g][p] ** 2), 0);
    spread += mean * (1 - mean);
  });
  return Math.max(0, between) / spread;
}
/* A seeded generator, so a build always prints the same ranges. */
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/* Ranks facets by determination, and says whether the order can be trusted: every group's figures are
   redrawn from their 95% intervals (normal, independent), each facet is scored on every draw, and
   a facet is clearly behind the top one only if the top one beats it on at least 97.5% of draws (the
   one-sided half of a 95% test). Generations and ages share respondents, which makes the draws
   independent rather than correlated, so the test errs toward calling a tie. Returns, in the order
   given, each facet's score, its 95% range, its rank, and the facets that can't be told from the top. */
export function rankFacets(facets, draws = 4000) {
  const rand = seeded(20261208);
  const normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const prep = facets.map((groups) => ({ share: groups.map((g) => g.share),
    v: groups.map((g) => partyKeys.map((k) => g.v[k] / 100)), se: groups.map((g) => partyKeys.map((k) => g.ci[k] / 100 / 1.96)) }));
  const point = prep.map((f) => score(f.share, f.v, f.se));
  const sims = facets.map(() => []);
  for (let d = 0; d < draws; d++) prep.forEach((f, i) =>
    sims[i].push(score(f.share, f.v.map((row, g) => row.map((x, p) => x + f.se[g][p] * normal())), f.se)));
  const order = point.map((x, i) => i).sort((a, b) => point[b] - point[a]);
  const top = order[0];
  const quantile = (xs, q) => xs.toSorted((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(q * xs.length))];
  const beaten = (j) => sims[top].filter((x, d) => x > sims[j][d]).length / draws;
  return {
    items: facets.map((_, i) => ({ score: point[i], lo: quantile(sims[i], 0.025), hi: quantile(sims[i], 0.975), rank: order.indexOf(i) + 1 })),
    lead: order.filter((j) => j === top || beaten(j) < 0.975),
  };
}

/* A group's share of voters aged 18 and over, from data/group-pop-shares.json: the AEC roll's latest
   count for age, generation, state and seat type; the census's for education and language (adults, and
   citizens); the ABS survey's for housing, converted to adults; and labour-force surveys for work status.
   English only is the rest of the citizens the language line counts. null without the file. */
export function popShare(shares, label) {
  if (!shares) return null;
  const roll = shares.series?.[label];
  if (roll?.length) return roll.at(-1)[1];
  if (label === "English only" && shares.fixed?.["Other language"]) return 100 - Math.round(shares.fixed["Other language"].share);
  return shares.fixed?.[label]?.share ?? null;
}
const shareBasis = (shares, groups, setId) => {
  if (!shares) return null;
  if (setId === "working") return "Percentages are each group’s share of adults (ABS census and Labour Force surveys for work; retirement surveys for retirees).";
  if (groups.every((g) => shares.series?.[g])) return `Percentages are each group’s share of voters (AEC roll, ${monthWords(shares.latest + "-01")}).`;
  const first = shares.fixed?.[groups.find((g) => shares.fixed?.[g])];
  if (first?.basis === "by definition") return "Each house’s own household or personal income brackets are read at the same two bands of the electorate: bottom 50% and top 15%.";
  if (first?.basis === "survey") return "Percentages are each group’s share of adults by housing tenure (ABS Survey of Income and Housing, 2019–20; households converted to adults using the 2011 census).";
  return first?.unit === "% of citizens" ? "Percentages are each group’s share of voters, taken as its share of citizens aged 18 and over (2021 census)."
    : "Percentages are each group’s share of voters, taken as its share of adults with a stated education (2021 census).";
};
const shareWords = (v) => (v == null ? "" : `${Math.round(v)}% of voters`);

/* The replay's frames: each month since polling day, every group's figures for every party (the same
   [party][group] shape as votes and halfWidths), from the model's monthly lines. The last frame is
   today's figures exactly, so the replay ends on what the chart shows. null if the groups share fewer
   than two months. */
function replayFrames(groups, order, chart, margins) {
  const sets = groups.map((g) => new Set((g.monthly || []).map((m) => m[0])));
  const months = [...(sets[0] || [])].filter((ym) => sets.every((s) => s.has(ym))).sort();
  if (months.length < 2) return null;
  const K = order.length, at = (g, ym) => g.monthly.find((m) => m[0] === ym);
  const frames = months.map((ym) => ({ ym,
    v: partyKeys.map((k) => groups.map((g) => at(g, ym)[1 + order.indexOf(k)])),
    ci: partyKeys.map((k) => groups.map((g) => at(g, ym)[1 + K + order.indexOf(k)])), ...(margins ? { gap: margins(ym) } : {}) }));
  frames[frames.length - 1] = { ym: months.at(-1), v: chart.votes.map((r) => r.slice()), ci: chart.halfWidths.map((r) => r.slice()), ...(margins ? { gap: chart.gaps } : {}) };
  return frames;
}
/* the scale the static chart keeps: the top of the highest interval end today (the replay's axis glides from and back to it) */
const scaleTop = (chart) => Math.ceil(Math.max(...chart.votes.flatMap((r, p) => r.map((x, i) => x + chart.halfWidths[p][i]))) / 10) * 10;

/* the model's figures for each facet, strongest determinant of voting intention first */
export function demographicCharts(demographics, shares = null, income = null, gaps = null) {
  const sets = new Map([...demographics.tabs, ...(income ? [income] : [])].flatMap((tab) => tab.sets.map((st) => [st.id, st])));
  const facetGroups = [];
  const charts = FACETS_SHOWN.filter((facet) => facet.id !== "income" || income).map((facet) => {
    const groups = facet.groups.map((label) => {
      const g = sets.get(facet.set)?.groups.find((q) => q.label === label);
      if (!g || !partyKeys.every((k) => Number.isFinite(g.v?.[k]) && g.ci?.[k] > 0))
        throw new Error(`dawn demographics: the group model has no figures for ${facet.set} / ${label}`);
      return g;
    });
    if (!groups.every((g) => g.share > 0)) throw new Error(`dawn demographics: ${facet.set} has a group with no share of adults`);
    const recent = groups.flatMap((g) => g.pd || []);
    const houses = [...new Set(recent.length ? recent.map((q) => q.f) : sets.get(facet.set).houses)];
    facetGroups.push(groups);
    const chart = { ...facet, label: GRP_HEADS[facet.label] || facet.label, groups: groups.map((g, i) => g.bare || facet.groups[i]), labels: facet.groups.map(grpName), share: facet.groups.map((g) => popShare(shares, g)), shareBasis: shareBasis(shares, facet.groups, facet.set), houses, latest: recent.map((q) => q.o || q.r).sort().at(-1) || null,
      samples: groups.map((g) => (g.pd || []).reduce((t, q) => t + (q.n || 0), 0)),
      polls: new Set(recent.map((q) => q.f + "|" + q.r)).size,
      votes: partyKeys.map((k) => groups.map((g) => g.v[k])),
      halfWidths: partyKeys.map((k) => groups.map((g) => g.ci[k])) };
    const margins = gaps && gapMargins(gaps, facet);
    if (margins) chart.gaps = margins("now");
    chart.frames = replayFrames(groups, demographics.order, chart, margins);
    chart.top = scaleTop(chart);
    chart.pairs = partyKeys.map((_, p) => curves(chart, p));
    chart.headline = panelHead(chart);
    return chart;
  });
  const ranking = rankFacets(facetGroups);
  charts.forEach((c, i) => { c.rank = ranking.items[i].rank; c.rankInfo = ranking.items[i]; c.of = charts.length; });
  /* the top facet's claim, said of every facet that can't be told from it */
  const lead = ranking.lead.map((i) => charts[i]);
  const names = lead.map((c, k) => (k ? c.label.toLowerCase() : c.label));
  const said = names.length === 1 ? `${names[0]} is the strongest determinant of voting intention`
    : `${names.slice(0, -1).join(", ")}${names.length > 2 ? "," : ""} and ${names.at(-1)} are the strongest determinants of voting intention`;
  lead.forEach((c) => { c.lead = said; });
  return charts.sort((a, b) => a.rank - b.rank);
}

export function subpopulationMenu(demographics, shares = null, income = null) {
  const slots = [...demographics.tabs, ...(income ? [income] : [])].flatMap((tab) => tab.sets.map((set) => ({
    set: set.id, label: tab.label, groups: set.groups.map((group) => group.label),
  })));
  const bySet = new Map(slots.map((slot) => [slot.set, slot]));
  const ranked = demographicCharts(demographics, shares, income);
  const scored = new Set(ranked.map((chart) => chart.set));
  return [
    ...ranked.map((chart) => {
      const slot = bySet.get(chart.set);
      return { set: chart.set, label: chart.label,
        groups: slot?.groups || chart.groups };
    }),
    ...slots.filter((slot) => !scored.has(slot.set)),
  ];
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const pct = (v) => v.toFixed(1) + "%";
/* "the Greens poll" and "Others poll"; each named party "polls" */
const plural = (p) => partyKeys[p] === "grn" || partyKeys[p] === "oth";
const polls = (p) => `${cap(parties[p])} ${plural(p) ? "poll" : "polls"}`;
/* a panel's head, by rule: the facet's preferred claim while the figures carry it, else the party
   with the widest gap that passes, else that nothing differs */
export function panelHead(chart) {
  const pct = (v) => (chart.whole ? Math.round(v) + "%" : v.toFixed(1) + "%");
  const ids = partyKeys.map((_, p) => p), at = chart.groups.map((_, i) => i);
  const differing = (p) => at.flatMap((i) => at.filter((j) => j > i && apart(chart, p, i, j)).map((j) => [i, j]));
  const widest = (p) => differing(p).map(([i, j]) => (chart.votes[p][i] <= chart.votes[p][j] ? [i, j] : [j, i]))
    .map(([lo, hi]) => ({ p, lo, hi, gap: chart.votes[p][hi] - chart.votes[p][lo] }))
    .sort((a, b) => b.gap - a.gap)[0];
  /* a group is a party's best (or worst) only when it clears every other group's test */
  const clear = (p, g, sign) => at.every((i) => i === g || (apart(chart, p, i, g) && sign * (chart.votes[p][g] - chart.votes[p][i]) > 0));
  const spread = ids.map(widest).filter(Boolean).sort((a, b) => b.gap - a.gap);
  const range = (w) => `${polls(w.p)} at ${pct(chart.votes[w.p][w.lo])} ${chart.where[w.lo]} and ${pct(chart.votes[w.p][w.hi])} ${chart.where[w.hi]}`;
  const claim = {
    even: () => {
      const flat = ids.filter((p) => !differing(p).length);
      return chart.groups.length > 2 && flat.length === 1 && `${cap(parties[flat[0]])} ${plural(flat[0]) ? "are" : "is"} the only party with even ${chart.appeal}`;
    },
    varies: () => spread.length === ids.length && spread[0].gap >= 10 && `Voting intention varies markedly by ${chart.noun}`,
    highest: ({ party, group }) => {
      const p = partyKeys.indexOf(party), g = chart.groups.indexOf(group);
      return clear(p, g, 1) && `${polls(p)} highest ${chart.where[g]}`;
    },
    lowest: ({ party, group }) => {
      const p = partyKeys.indexOf(party), g = chart.groups.indexOf(group);
      return clear(p, g, -1) && `${cap(parties[p])} support is lowest ${chart.where[g]}`;
    },
    higher: ({ party, group }) => {
      const p = partyKeys.indexOf(party), g = chart.groups.indexOf(group);
      return clear(p, g, 1) && `${polls(p)} higher ${chart.where[g]}`;
    },
    range: ({ party }) => {
      const w = widest(partyKeys.indexOf(party));
      return w && range(w);
    },
  };
  for (const c of chart.prefers) {
    const head = claim[c.kind](c);
    if (head) return head;
  }
  if (!spread.length) return `No party’s support differs clearly by ${chart.noun}`;
  const w = spread[0];
  return chart.groups.length === 2 ? `${polls(w.p)} higher ${chart.where[w.hi]}` : range(w);
}

function finding(chart, index, scaleMax) {
  const { id, labels: groups, votes, comparison = [0, groups.length - 1] } = chart;
  const [base, target] = comparison, subject = groups[target], baseline = groups[base];
  const differences = votes.map((shares, i) => ({
    party: parties[i], key: partyKeys[i], first: shares[base], last: shares[target],
    gap: shares[target] - shares[base], ratio: shares[target] / shares[base],
    clear: apart(chart, i, base, target),
  })).sort((a, b) => b.gap - a.gap);
  /* the party the second group leans furthest to, and furthest from: only gaps that pass */
  const passing = differences.filter((p) => p.clear);
  const named = [passing.find((p) => p.gap > 0), passing.findLast((p) => p.gap < 0)].filter(Boolean);
  const likelihood = p => p.ratio >= 2 ? `${p.ratio.toFixed(1)}× as likely`
    : `${Math.round(Math.abs(p.ratio - 1) * 100)}% ${p.gap > 0 ? "more" : "less"} likely`;
  const rows = differences.toSorted((a, b) => Math.abs(b.gap) - Math.abs(a.gap)).map(p => {
    const bars = [p.first, p.last].map((value, i) =>
      `<span class="bar-line"><i class="bar ${i ? 'solid' : 'hatched'}" style="width:${100 * value / scaleMax}%"></i><b>${value.toFixed(1)}%</b></span>`
    ).join("");
    const label = p.party.replace(/^the /, "");
    return `<div class="party-row ${p.key}" role="img" aria-label="${label}. ${groups[base]}: ${p.first.toFixed(1)}%. ${groups[target]}: ${p.last.toFixed(1)}%."><span class="party-label">${label}</span><span class="bar-pair">${bars}</span></div>`;
  }).join("");
  const takeaway = named.length
    ? `<p class="takeaway-context">Compared with ${baseline}, ${subject} are</p>
      <ul>${named.map(p => `<li><strong>${likelihood(p)}</strong> to back <span class="party-name ${p.key}">${partyShortNames[p.key]}</span></li>`).join("")}</ul>`
    : `<p class="takeaway-context">The polls show no clear difference between ${subject} and ${baseline} in backing any party.</p>`;
  return `<div id="finding-${id}" class="finding"${index ? " hidden" : ""}>
    <div class="bar-key"><span><i class="hatched"></i>${groups[base]}</span><span><i class="solid"></i>${groups[target]}</span></div>
    <div class="party-plot">${rows}</div>
    <div class="takeaway">
      ${takeaway}
    </div>
  </div>`;
}

const colours = ["#30aa72", "#f34c59", "#8d8798", "#258fda", "#f88c35"];

/* A phone's version of the same panels: two parties abreast under one column of group names, as a
   ggplot facet grid shares its axis, in rows that share out whatever height the screen has, so a
   whole demographic is on one screen. Four full-width panels stacked ran to twice a phone's height. */
function phoneGrid({ label, labels: groups, votes, halfWidths, pairs }, top) {
  const n = groups.length, at = (v) => +(100 * v / top).toFixed(2);
  const names = `<div class="gm-col gm-names" aria-hidden="true"><b></b><s></s><div class="gm-rows">${groups.map((g) => `<span>${g}</span>`).join("")}</div></div>`;
  const ticks = [0, 20, 40, 60].map((v) => `<i style="left:${at(v)}%">${v}</i>`).join("");
  const party = (p) => {
    const name = parties[p].replace(/^the /, "");
    /* the curves: from one group's row to the other's, wider the further they span */
    const curvesIn = pairs[p].map(([i, j]) =>
      `<path d="M13 ${100 * i + 50}a${Math.min(12, 5 + 3.5 * (j - i - 1))} ${50 * (j - i)} 0 0 0 0 ${100 * (j - i)}"><title>${groups[i]} and ${groups[j]}</title></path>`).join("");
    const rows = votes[p].map((v, i) => {
      const half = halfWidths[p][i];
      return `<span><u style="width:${at(v)}%"></u><em style="left:${at(v - half)}%;width:${at(2 * half)}%"></em></span>`;
    }).join("");
    const said = groups.map((g, i) => `${g} ${votes[p][i].toFixed(1)}%`).join(", ");
    return `<div class="gm-col gm-party" style="--c:${colours[p]};--grid:${at(10)}%" role="img" aria-label="${name} first preferences by ${label.toLowerCase()}: ${said}"><b>${name}</b><s>${ticks}</s><div class="gm-plot"><svg viewBox="0 0 14 ${100 * n}" preserveAspectRatio="none" aria-hidden="true">${curvesIn}</svg><div class="gm-rows">${rows}</div></div></div>`;
  };
  return `<div class="gm" style="--n:${n}">${[[0, 1], [2, 3], [4]].map((band) => `<div class="gm-band">${names}${band.map(party).join("")}</div>`).join("")}</div>`;
}


/* What the page's reader needs beside a chart's own figures: the names its one line has room for, and
   today's margins on the gaps (each frame carries its month's) */
const readNames = (chart) => { const f = FACETS_SHOWN.find((q) => q.id === chart.id); return f.groups.map((g, i) => (GRP_WORDS[g]?.[1] || chart.labels[i]).split("|").at(-1)); };
const readData = (chart) => ({ read: readNames(chart), gap: chart.gaps });

/* The generation panel's line chart (drawn in the page by template-demographics.html's .gl script):
   one line per party across the generations, a translucent 95% bar at each point, labelled at both
   ends. What the page needs is data: the figures and which interior peaks are worth a label. A peak
   is labelled only when it clears the same test as the curves, against both ends. */
export function lineData(chart) {
  const n = chart.groups.length;
  const peaks = partyKeys.flatMap((_, p) => {
    const v = chart.votes[p], i = v.indexOf(Math.max(...v));
    return i > 0 && i < n - 1 && apart(chart, p, i, 0) && apart(chart, p, i, n - 1) ? [[p, i]] : [];
  });
  return { groups: chart.labels, ...readData(chart), share: chart.share, top: chart.top, frames: chart.frames, peaks, whole: !!chart.whole,
    parties: partyKeys.map((key, p) => ({ key, name: parties[p].replace(/^the /, ""), v: chart.votes[p], ci: chart.halfWidths[p] })) };
}
/* the line charts' note on the clear differences, by rule: each party's differing pairs (apart) */
function clearNote(chart) {
  const name = (p) => parties[p].replace(/^the /, "");
  const lc = (g) => g.replace(/^[A-Z][a-z]/, (c) => c.toLowerCase());
  const n = chart.groups.length, at = chart.groups.map((_, i) => i);
  const said = partyKeys.flatMap((_, p) => {
    /* a group clear of every other is one phrase; the rest are named pairs */
    const all = at.filter((i) => at.every((j) => j === i || apart(chart, p, i, j)));
    const pairs = at.flatMap((i) => at.filter((j) => j > i && apart(chart, p, i, j) && !all.includes(i) && !all.includes(j)).map((j) => `${lc(chart.labels[i])} and ${lc(chart.labels[j])}`));
    const bits = [...all.map((i) => `${lc(chart.labels[i])} against each of the others`), ...pairs];
    return bits.length ? [`${name(p)}: ${bits.join("; ")}`] : [];
  });
  const none = partyKeys.flatMap((_, p) => (curves(chart, p).length ? [] : [name(p)]));
  return `Clear differences, where the gap exceeds its 95% margin: ${said.join(". ")}.${none.length ? ` ${none.join(" and ")} show${none.length > 1 ? "" : "s"} none.` : ""}`;
}

function lineFigure(chart, label) {
  const said = partyKeys.map((_, p) => `${parties[p].replace(/^the /, "")}: ${chart.labels.map((g, i) => `${g} ${chart.whole ? Math.round(chart.votes[p][i]) : chart.votes[p][i].toFixed(1)}%`).join(", ")}`).join(". ");
  const data = steady(lineData(chart)).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return `<figure class="gl" data-line="${data}"><svg tabindex="0" role="img" aria-label="Voting intention by ${label.toLowerCase()}, as lines. ${said}. Use the left and right arrow keys to read a group, Enter to hold it and read the gap to another, Escape to clear."></svg></figure>`;
}

/* The two-group panels' dumbbell (drawn by the .db script in template-demographics.html): a row per
   party, the two groups as dots on one scale, widest gap first. A row's dots are joined only when
   the groups clearly differ: the same test as the curves it replaces (apart). */
export function dumbbellData(chart) {
  const rows = partyKeys.map((key, p) => ({ key, name: parties[p].replace(/^the /, ""), v: chart.votes[p], ci: chart.halfWidths[p],
    joined: apart(chart, p, 0, 1), p })).sort((a, b) => Math.abs(b.v[1] - b.v[0]) - Math.abs(a.v[1] - a.v[0]));
  return { groups: chart.labels, ...readData(chart), share: chart.share, top: chart.top, frames: chart.frames, rows };
}
function dumbbellFigure(chart, label) {
  const d = dumbbellData(chart), [a, b] = chart.labels, sw = (v) => (v == null || chart.id === "income" ? "" : ` (${shareWords(v)})`);
  const said = d.rows.map((r) => `${r.name}: ${a} ${r.v[0].toFixed(1)}%, ${b} ${r.v[1].toFixed(1)}%`).join(". ");
  const data = steady(d).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return `<div class="db-key" aria-hidden="true"><span><i class="hollow"></i>${a}${sw(chart.share[0])}</span><span><i></i>${b}${sw(chart.share[1])}</span></div>
    <figure class="db" data-db="${data}"><svg tabindex="0" role="img" aria-label="First preferences by ${label.toLowerCase()}, one row a party, widest gap first. ${said}. Press Enter to read the gaps with their margins, Escape to clear."></svg></figure>`;
}

/* The education panel's dot-and-interval blocks (drawn by the .dp script in template-demographics.html):
   a block a party in left-to-right political order, a row a group, no joins. The last
   group is drawn solid against hollow only while it is the story: when the panel's head claims it
   (a preferred "lowest" claim that passes, so that group is clear of every other for that party). */
export function dotData(chart) {
  const ord = partyKeys.map((_, p) => p), last = chart.groups.length - 1;
  const claim = chart.prefers.find((c) => c.kind === "lowest" || c.kind === "highest");
  const story = claim && chart.groups.indexOf(claim.group) === last && chart.headline.includes("lowest") ? last : 0;
  const shortGroups = chart.labels.map((label, i) => GRP_WORDS[chart.groups[i]]?.[1] || label);
  return { groups: chart.labels, shortGroups, ...readData(chart), share: chart.share, top: chart.top, frames: chart.frames, story,
    blocks: ord.map((p) => ({ p, key: partyKeys[p], name: parties[p].replace(/^the /, ""), v: chart.votes[p], ci: chart.halfWidths[p] })) };
}
function dotFigure(chart, label) {
  const d = dotData(chart);
  const said = d.blocks.map((b) => `${b.name}: ${chart.labels.map((g, i) => `${g} ${b.v[i].toFixed(1)}%`).join(", ")}`).join(". ");
  const data = steady(d).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return `<figure class="dp" data-dp="${data}"><svg tabindex="0" role="img" aria-label="First preferences by ${label.toLowerCase()}, a block for each party. ${said}. Use the up and down arrow keys to read a group, Enter to hold it and read the gap to another, Escape to clear."></svg></figure>`;
}

/* The state panel's five dot-and-interval panels (drawn by the .st script in template-demographics.html).
   clear[i] lists the states a state differs from for that party, tested for every pair by apart
   (the model's rule: the gap against its 95% margin, never interval overlap). */
export function stateData(chart) {
  const shortGroups = chart.labels.map((label, i) => GRP_WORDS[chart.groups[i]]?.[1] || label);
  return { groups: chart.labels, shortGroups, ...readData(chart), share: chart.share, top: chart.top, start: stateStart(chart), frames: chart.frames,
    panels: partyKeys.map((key, p) => ({ p, key, name: parties[p].replace(/^the /, ""), v: chart.votes[p], ci: chart.halfWidths[p] })) };
}
/* where the state panels' shared scale starts: the lowest interval end, down to a multiple of 5 (the page's script does the same) */
const stateStart = (chart) => Math.max(0, Math.floor((Math.min(...chart.votes.flatMap((v, p) => v.map((x, i) => x - chart.halfWidths[p][i]))) - 1) / 5) * 5);
function stateFigure(chart, label) {
  const said = partyKeys.map((_, p) => `${parties[p].replace(/^the /, "")}: ${chart.labels.map((g, i) => `${g} ${Math.round(chart.votes[p][i])}%`).join(", ")}`).join(". ");
  const data = steady(stateData(chart)).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return `<figure class="st" data-st="${data}"><svg tabindex="0" role="img" aria-label="First preferences by ${label.toLowerCase()}, a panel for each party. ${said}. Use the up and down arrow keys to read a state, Enter to hold it and read the gap to another, Escape to clear."></svg></figure>`;
}

/* The replay's words name where it starts. Every chart begins in the election month but one whose
   groups were first polled later (income, from August 2025), which names its own first month. */
export const replayLabel = (chart, opening) => chart.frames[0].ym > opening
  ? `Replay since ${monthWords(chart.frames[0].ym).replace(/^([A-Z][a-z]{2})[a-z]*/, "$1")}` : "Replay since the election";
/* the replay button: as the votes page's, with its words beside it, and the month it has reached */
export const replayControl = (label = "Replay since the election") => `<div class="rpl"><button type="button" class="rp-d" aria-pressed="false"><svg class="i1" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.2 8a4.8 4.8 0 1 0 1.5-3.5"/><path d="M4.4 1.9v2.8h2.8"/></svg><svg class="i2" viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="4" width="8" height="8" rx="1.4" fill="currentColor"/></svg><span class="rp-t">${label}</span></button><span class="rp-date" aria-hidden="true"></span></div>`;
function panel(chart, { month, top, opening }) {
  const { id, label, labels: groups, votes, halfWidths, pairs, headline, houses, latest } = chart;
  const ordinal = (n) => n + (["th", "st", "nd", "rd"][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]);
  const pc = (x) => (100 * x).toFixed(1) + "%";
  const basisNote = chart.shareBasis ? ` ${chart.shareBasis}` : "";
  const rankNote = basisNote + ` ${label} accounts for ${pc(chart.rankInfo.score)} of the variation in first preferences across the five lanes (95% range ${pc(chart.rankInfo.lo)} to ${pc(chart.rankInfo.hi)}), ${ordinal(chart.rank)} of ${chart.of} demographics.`;
  const dumbbell = id === "language" || id === "income", dots = id === "education", states = id === "state-territory";
  const lines = id === "generation" || chart.reference;
  // Coordinates in the original ggplot panels, relative to each party heading.
  const axis = 237, track = 458, step = 61;
  const scale = value => value * track / top;
  const plots = votes.map((shares, partyIndex) => {
    const name = parties[partyIndex].replace(/^the /, "");
    const colour = colours[partyIndex];
    const bottom = 101 + (groups.length - 1) * step;
    const ticks = Array.from({length: Math.floor(top / 10) + 1}, (_, i) => {
      const x = axis + scale(10 * i);
      return `<text x="${x}" y="21" text-anchor="middle">${10 * i}</text><path d="M${x} 33V${bottom}" stroke="#53473f" stroke-opacity=".24" stroke-width="1.5"/>`;
    }).join("");
    const backgrounds = [], bars = [];
    shares.forEach((value, i) => {
      const y = 49 + step * i, mid = y + 21;
      const half = halfWidths[partyIndex][i];
      const low = axis + scale(value - half), high = axis + scale(value + half);
      const rect = (width, fill) => `<rect x="${axis}" y="${y}" width="${width}" height="42" fill="${fill}"/><path d="M${axis+width} ${y}H${axis}v42h${width}" fill="none" stroke="#69625f" stroke-width="1.5"/>`;
      backgrounds.push(rect(track, "#e9dcd2"));
      bars.push(`<g><title>${groups[i]} · ${value.toFixed(1)}% (95% interval ${(value-half).toFixed(1)}–${(value+half).toFixed(1)}%)</title>
        <text x="43" y="${mid+10}">${groups[i]}</text>${rect(scale(value), colour)}
        <path class="gg-whisker" d="M${low} ${mid}H${high}M${low} ${mid-5}v10M${high} ${mid-5}v10" stroke="#352e2b" stroke-width="2"/></g>`);
    });
    const arcs = pairs[partyIndex].map(([from, to]) => {
      const distance = to - from;
      return `<path d="M35 ${70+step*from}a${12+8*(distance-1)} ${step*distance/2} 0 0 0 0 ${distance*step}" fill="none" stroke="${colour}" stroke-width="2.8"><title>${groups[from]} and ${groups[to]}</title></path>`;
    }).join("");
    return `<svg class="gg-party" viewBox="-20 -12 736 ${bottom+42}" preserveAspectRatio="xMinYMin meet" role="img" aria-label="${name} first preferences by ${label.toLowerCase()}"><text class="gg-name" x="0" y="23">${name}</text>${backgrounds.join("")}${ticks}${bars.join("")}${arcs}</svg>`;
  }).join("");
  const table = groups.map((g, i) => `<tr><th scope="row">${states ? `<span class="gm-full">${g}</span><span class="gm-short">${GRP_WORDS[chart.groups[i]]?.[1] || chart.labels[i]}</span>` : g}</th>${votes.map(v => `<td>${v[i].toFixed(1)}%</td>`).join("")}</tr>`).join("");
  const said = houses.map((h) => pollsterLabel(h)), names = said.length > 1 ? said.slice(0, -1).join(", ") + " and " + said.at(-1) : said[0];
  /* the note under a chart. A phone shows as many of its sentences as fit three lines, so what every reader needs comes first */
  const recent = `ecent polls from ${names}${latest ? ", the latest published " + dayWords(latest) : ""}`;
  const note = () => {
    const lead = `Estimated first preferences, ${month}, from the group model. Bars are 95% intervals. `;
    const open = " A dot is open where a gap is within its 95% margin.";
    if (dumbbell) return `${lead}Tap for the gaps. A line joins a party’s two dots only where the gap exceeds its 95% margin; no line, no clear difference. R${recent}.${rankNote}`;
    const tap = `Tap ${chart.tapNoun} to read it, another for the gap.`;
    if (states) return `${lead}${tap}${open} ${stateStart(chart) > 0 ? `The scale starts at ${stateStart(chart)}%, not zero. ` : ""}ACT, NT and Tasmania are pooled: read them roughly. R${recent}.${rankNote}`;
    if (dots || id === "seat-type") return `${lead}${tap}${open} ${clearNote(chart)} R${recent}.${rankNote}`;
    if (id === "generation") return `Estimated first preferences, ${month}. Bars are 95% intervals. ${tap} Generations are as they are today, not as they age.${open} From the group model: ${chart.polls} r${recent}, ${chart.samples.reduce((a, b) => a + b, 0).toLocaleString("en-AU")} respondents.${rankNote}`;
    return `${lead}${tap}${open} R${recent}.${rankNote}`;
  };
  return `<section id="${id}" class="sec chart-panel" aria-labelledby="heading-${id}">
    <i class="snap" aria-hidden="true"></i><div class="wrap">
    <header class="hd"><h2 id="heading-${id}">${label}</h2>${id === "seat-type" ? '<p class="src">Following the AEC’s demographic classification</p>' : ""}<p class="dek">${chart.lead ? chart.lead + ". " : ""}${subtitle(chart) || headline}</p>${chart.frames ? replayControl(replayLabel(chart, opening)) : ""}</header>
    ${lines ? lineFigure(chart, label) : states ? stateFigure(chart, label) : dots ? dotFigure(chart, label) : dumbbell ? dumbbellFigure(chart, label) : `<div class="gg-plots">${plots}</div>
    ${phoneGrid(chart, top)}`}
    <div class="foot"><p class="src">${note()}</p><div class="read" aria-live="polite"></div></div>
    <details><summary>View vote shares</summary><p class="src gm-short">${CURVE_RULE}</p><table><caption class="sr">Estimated first preferences by ${label.toLowerCase()}, ${month}</caption>
    <thead><tr><th scope="col">${label}</th>${parties.map(p => `<th scope="col">${p.replace(/^the /, "")}</th>`).join("")}</tr></thead>
    <tbody>${table}</tbody></table></details>
    </div></section>`;
}

const CURVE_RULE = "Curves join groups whose gap exceeds its 95% margin, nearest first; groups already joined through others get none.";
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthWords = (iso) => MONTH_NAMES[+iso.slice(5, 7) - 1] + " " + iso.slice(0, 4);
const dayWords = (iso) => +iso.slice(8, 10) + " " + monthWords(iso);

export function demographicsMarkup(demographics, asOf, shares = null, income = null, gaps = null) {
  const charts = demographicCharts(demographics, shares, income, gaps);
  /* Both bars start at zero, on one scale for every comparison; the panels' axis runs to 65 unless
     a whisker needs more */
  const scaleMax = Math.ceil(Math.max(...charts.flatMap(chart => chart.votes.flat())) / 10) * 10;
  const reach = Math.max(...charts.flatMap(c => c.votes.flatMap((v, p) => v.map((x, i) => x + c.halfWidths[p][i]))));
  const top = Math.max(65, Math.ceil(reach / 10) * 10 + 5);
  const month = monthWords(asOf);
  const opening = charts.flatMap((c) => c.frames?.[0].ym ?? []).sort()[0]; // the month the term's estimates begin
  return {
    buttons: () => charts.map(({id, label}, i) => `<button type="button" aria-pressed="${i === 0}" aria-controls="finding-${id}">${label}</button>`).join(""),
    findings: () => charts.map((c, i) => finding(c, i, scaleMax)).join("\n"),
    panels: () => charts.map((c) => panel(c, { month, top, opening })).join("\n"),
    demoMonth: () => month,
  };
}

/* The shifts chart: every pair of groups whose relative gap has moved significantly since the
   election, as the main site's gap charts test it (gen-data §7gb demoGaps: Holm across every
   party and pair in the demographic, on unrounded probabilities). A pair's chart draws the ratio
   of the two groups' vote shares month by month for each party that passed, with a 95% band: the
   two groups' monthly intervals carried onto the log scale, independent, as the test takes them.
   Its ends are the test's own figures, polling day and today. */
const FACETS = { age: "Age group", generation: "Generation", gender: "Gender", education: "Education",
  state: "State/territory", location: "Seat type", housing: "Housing tenure", language: "Language at home",
  working: "Employment", income: "Income" };
export function shiftsData({ demographics, demoGaps, demoIncome }) {
  if (!demographics || !demoGaps) return [];
  const tabs = [...demographics.tabs, ...(demoIncome ? [demoIncome] : [])];
  const K = demographics.order.length;
  const sets = new Map(tabs.flatMap((tab) => tab.sets.map((st) => [st.id, st])));
  const out = [];
  for (const [id, family] of Object.entries(demoGaps)) {
    const st = sets.get(id);
    if (!st || !family.pass.length) continue;
    const group = (label) => st.groups.find((g) => g.label === label);
    const pairs = new Map();
    for (const r of family.pass.toSorted((x, y) => x.p - y.p)) {
      const A = group(r.a), B = group(r.b), i = demographics.order.indexOf(r.party);
      if (!A || !B || i < 0) throw new Error(`dawn shifts: ${id} ${r.a} / ${r.b} ${r.party} has no monthly groups`);
      const base = new Map((B.monthly || []).map((m) => [m[0], m]));
      const points = (A.monthly || []).flatMap((m) => {
        const o = base.get(m[0]), ga = m[1 + i], gb = o && o[1 + i];
        if (!(ga > 0) || !(gb > 0)) return [];
        const sd = Math.hypot((m[1 + K + i] || 0) / 1.96 / ga, (o[1 + K + i] || 0) / 1.96 / gb), ratio = ga / gb;
        const round = (v) => Math.round(v * 1000) / 1000;
        return [[m[0], round(ratio), round(ratio * Math.exp(-1.96 * sd)), round(ratio * Math.exp(1.96 * sd)), ga, gb]];
      });
      const key = r.a + "|" + r.b;
      if (!pairs.has(key)) pairs.set(key, { id: id + ":" + key, a: r.a, b: r.b, p: r.p, lines: [] });
      /* the monthly shares are printed to a decimal, so the ends are pinned to the test's own
         ratios (from unrounded shares), their bands scaled with them: the figures the head and dek
         quote are the ones the line starts and ends on */
      for (const [at, v] of [[0, r.r0], [points.length - 1, r.r1]]) {
        const [ym, was, lo, hi, ga, gb] = points[at], k = v / was;
        points[at] = [ym, v, Math.round(lo * k * 1000) / 1000, Math.round(hi * k * 1000) / 1000, ga, gb];
      }
      pairs.get(key).lines.push({ party: r.party, r0: r.r0, r1: r.r1, p: r.p, points });
    }
    out.push({ id, label: FACETS[id] || id, pairs: [...pairs.values()] });
  }
  /* the strongest change first, its demographic's pairs together */
  return out.sort((x, y) => x.pairs[0].p - y.pairs[0].p);
}

/* "Who's moving": per party and period, the groups whose share has moved furthest above and below the national
   change (data/demographic-loss-rankings.json `moving`, chosen within each dimension by the generator). A group's
   own change is shown in points and percent; its gap from the nation in points, the unit its 95% uncertainty is
   in. A gap is marked only when the generator found it wider than that uncertainty. The full ranked tables stay
   in the JSON and Markdown. */
const MOVE_PARTIES = [["alp", "Labor"], ["lnp", "Coalition"], ["onp", "One Nation"], ["grn", "Greens"], ["oth", "Others"]];
const MOVE_DIMS = { age: "age", generation: "generation", gender: "gender", education: "education", state: "state",
  location: "kind of seat", housing: "housing", language: "language at home", working: "work status" };
export const movePts = (v) => { const s = Math.abs(v).toFixed(1); return s === "0.0" ? "0.0 pts" : (v < 0 ? "−" : "+") + s + " pts"; };
export const movePct = (v) => { const a = Math.abs(v), s = a >= 10 ? a.toFixed(0) : a.toFixed(1); return (+s === 0 ? "" : v < 0 ? "−" : "+") + s + "%"; };
const htmlEsc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const capFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function movingMarkup(rankings) {
  if (!rankings || !rankings.parties) return null;
  const periods = [["term", "Since <span class=\"mv-full\">the </span>election"], ["recent", "Since " + dayWords(rankings.recentDate).replace(/ \d{4}$/, "")]];
  const shortName = (g) => { const w = GRP_WORDS[g]; return w && w[1] ? w[1].split("|").pop() : grpName(g); };
  const row = (r) => `<li><span class="mv-g"><span class="mv-full">${htmlEsc(capFirst(grpName(r.group)))}</span><span class="mv-short">${htmlEsc(capFirst(shortName(r.group)))}</span><small>${htmlEsc(MOVE_DIMS[r.set] || r.set)}</small></span>` +
    `<span class="mv-c">${movePts(r.changePts)}<small>${movePct(r.changePct)}</small></span>` +
    `<span class="mv-x${r.notable ? " sig" : ""}">${movePts(r.gapPts).replace(" pts", "")}${r.notable ? '<span class="sr"> (wider than the model’s uncertainty)</span>' : ""}</span></li>`;
  const list = (rows) => rows.length ? `<ol>${rows.map(row).join("")}</ol>` : `<p class="mv-none">None</p>`;
  const blocks = [];
  MOVE_PARTIES.forEach(([id, name], pi) => {
    const p = rankings.parties[id];
    if (!p || !p.moving) return;
    for (const [w] of periods) {
      const m = p.moving[w], n = p.national && p.national[w];
      if (!m || !n) continue;
      const on = pi === 0 && w === periods[0][0];
      blocks.push(`<div class="mv" data-p="${id}" data-w="${w}"${on ? "" : " hidden"}>` +
        `<p class="mv-nat"><i style="background:var(--${id === "onp" ? "on" : id})"></i>Nationally ${htmlEsc(name)} ${movePts(m.national.changePts)} <small>(${movePct(m.national.changePct)}<span class="mv-full">, ${n.baseline.toFixed(1)}% to ${n.current.toFixed(1)}%</span>)</small></p>` +
        `<div class="mv-cols">${[["Above", m.above], ["Below", m.below]].map(([side, rows]) =>
          `<div class="mv-col"><div class="mv-k"><h3>${side} the nation</h3><span aria-hidden="true">Change</span><span aria-hidden="true">v nation</span></div>${list(rows)}</div>`).join("")}</div></div>`);
    }
  });
  if (!blocks.length) return null;
  const opts = MOVE_PARTIES.filter(([id]) => rankings.parties[id]).map(([id, name], i) => `<option value="${id}"${i ? "" : " selected"}>${htmlEsc(name)}</option>`).join("");
  const seg = periods.map(([w, label], i) => `<button type="button" role="radio" data-w="${w}" aria-checked="${i === 0}">${label}</button>`).join("");
  return {
    moveOptions: () => opts,
    moveSeg: () => seg,
    moveBlocks: () => blocks.join("\n"),
    moveAsOf: () => dayWords(rankings.asOf),
    moveRecent: () => dayWords(rankings.recentDate),
    moveSince: () => "the 2025 election",
  };
}
