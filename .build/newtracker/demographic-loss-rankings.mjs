export const DEMO_LOSS_RECENT_DATE = "2026-05-12";

export const DEMO_LOSS_PARTIES = [
  { id: "alp", label: "Labor" },
  { id: "lnp", label: "Coalition" },
  { id: "onp", label: "One Nation" },
  { id: "grn", label: "Greens" },
  { id: "oth", label: "Others/independents" },
];

const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const pctChange = (baseline, current) => Number.isFinite(baseline) && baseline > 0 && Number.isFinite(current) && current >= 0
  ? 100 * (current / baseline - 1) : null;

function ranked(rows) {
  return rows.slice().sort((a, b) => a.changePct - b.changePct || cmp(a.set, b.set) || cmp(a.group, b.group))
    .map((r, i) => ({ rank: i + 1, ...r }));
}

function period(cur, sets, party, which) {
  const rows = [];
  for (const set of sets) for (const group of set.groups) {
    const g = cur.get(set.id + "|" + group);
    const now = g && g.now && g.now[party];
    const current = now && now.v;
    const start = which === "recent" ? g && g.recent && g.recent[party] : null;
    const baseline = which === "recent" ? start && start.v : g && g.since && g.since[party] && g.since[party].g0;
    const changePct = pctChange(baseline, current);
    if (changePct == null) continue;
    /* the 95% half-width of the group's change measured against the nation's, in points. Over the term the model
       draws the two ends together, so its own paired interval of that gap is used (its width, centred on the figures
       shown). Since 12 May it has no joint draws across the two dates, so the two dates' own 95% half-widths are
       combined (root of the sum of squares): that also carries the national uncertainty the comparison cancels,
       so it errs towards marking fewer gaps. */
    let gapHalfWidth = null;
    if (which === "term") {
      const gap = g.since[party].gap;
      if (gap && Number.isFinite(gap.lo) && Number.isFinite(gap.hi)) gapHalfWidth = (gap.hi - gap.lo) / 2;
    } else if (now && start && Number.isFinite(now.ci) && Number.isFinite(start.ci)) gapHalfWidth = Math.hypot(now.ci, start.ci);
    rows.push({ set: set.id, group, baseline, current, changePct, ...(gapHalfWidth == null ? {} : { gapHalfWidth }) });
  }
  return ranked(rows);
}

/* each group's change against the nation's (points and percent), and which groups move most unlike it: within
   each dimension its furthest group above and below the national change, then the three furthest of those on
   each side, so overlapping cuts of one dimension never fill a list */
function againstNation(rows, national, sets) {
  if (!national) return { rows: rows.map((r) => ({ ...r })), moving: null };
  const natPts = national.current - national.baseline;
  const out = rows.map((r) => {
    const changePts = r.current - r.baseline, gapPts = changePts - natPts;
    return { ...r, changePts, gapPts, gapPct: r.changePct - national.changePct,
      notable: r.gapHalfWidth != null && Math.abs(gapPts) > r.gapHalfWidth };
  });
  const order = new Map(sets.map((s, i) => [s.id, i]));
  const lead = (sign) => sets.flatMap((s) => {
    const own = out.filter((r) => r.set === s.id && Math.sign(r.gapPts) === sign)
      .sort((a, b) => sign * (b.gapPts - a.gapPts) || cmp(a.group, b.group));
    return own.length ? [own[0]] : [];
  }).sort((a, b) => sign * (b.gapPts - a.gapPts) || order.get(a.set) - order.get(b.set)).slice(0, 3)
    .map(({ set, group, changePts, changePct, gapPts, gapPct, notable }) => ({ set, group, changePts, changePct, gapPts, gapPct, notable }));
  return { rows: out, moving: { national: { changePts: natPts, changePct: national.changePct }, above: lead(1), below: lead(-1) } };
}

export function buildDemographicLossRankings({ cur, sets, asOf, termDate, recentDate = DEMO_LOSS_RECENT_DATE,
  nationalRecent = null, nationalTerm = null, nationalCurrent = null }) {
  const parties = {};
  for (const { id, label } of DEMO_LOSS_PARTIES) {
    const national = {};
    for (const [which, start] of [["recent", nationalRecent], ["term", nationalTerm]]) {
      const baseline = start && start[id], current = nationalCurrent && nationalCurrent[id];
      const changePct = pctChange(baseline, current);
      national[which] = changePct == null ? null : { baseline, current, changePct };
    }
    const R = againstNation(period(cur, sets, id, "recent"), national.recent, sets);
    const T = againstNation(period(cur, sets, id, "term"), national.term, sets);
    const recent = R.rows, term = T.rows;
    const rr = new Map(recent.map((r) => [r.set + "|" + r.group, r.rank]));
    const rankDifferences = term.flatMap((r) => {
      const key = r.set + "|" + r.group, recentRank = rr.get(key);
      if (recentRank == null) return [];
      const difference = recentRank - r.rank;
      return [{ set: r.set, group: r.group, recentRank, termRank: r.rank, difference,
        absoluteDifference: Math.abs(difference),
        moreProminent: difference < 0 ? "recent" : difference > 0 ? "term" : "same" }];
    }).sort((a, b) => b.absoluteDifference - a.absoluteDifference || cmp(a.set, b.set) || cmp(a.group, b.group));
    parties[id] = { label, national, moving: { recent: R.moving, term: T.moving }, recent, term, rankDifferences };
  }
  return {
    _about: "Generated by .build/newtracker/build.mjs from the vote-by-group model; do not edit by hand. Signed percentage change is 100 * (current / baseline - 1), ranked from largest decrease to largest increase. One Nation is reported separately, not folded into Others/independents; standardised income bands are outside the 31 common demographic groups. Each row also carries its change in points and its gap from the national change (gapPts, gapPct); notable marks a gap wider than gapHalfWidth, the 95% half-width of that gap (over the term the model's own paired interval; since 12 May the two dates' half-widths combined). moving lists, per period, the three groups furthest above and below the national change, at most one from each dimension.",
    asOf, recentDate, termDate,
    groupCount: sets.reduce((n, s) => n + s.groups.length, 0),
    parties,
  };
}

const dateWords = (iso) => {
  const d = new Date(iso + "T00:00:00Z");
  return `${d.getUTCDate()} ${d.toLocaleString("en-AU", { month: "long", timeZone: "UTC" })} ${d.getUTCFullYear()}`;
};
const fmt = (v) => {
  const s = Math.abs(v).toFixed(2);
  return v < 0 ? "−" + s : v > 0 ? "+" + s : s;
};
const level = (v) => v.toFixed(2) + "%";
const pts = (v) => {
  const s = Math.abs(v).toFixed(1);
  return (v < 0 && s !== "0.0" ? "−" : v > 0 && s !== "0.0" ? "+" : "") + s + " pts";
};

function periodTable(rows) {
  if (!rows.length) return "No comparison is available at this baseline.\n";
  return [
    "| Rank | Group | Baseline | Current | Relative change |",
    "|---:|---|---:|---:|---:|",
    ...rows.map((r) => `| ${r.rank} | ${r.group} | ${level(r.baseline)} | ${level(r.current)} | ${fmt(r.changePct)}% |`),
    "",
  ].join("\n");
}

function differenceTable(rows) {
  if (!rows.length) return "No comparison is available between these periods.\n";
  return [
    "| Group | Since-May rank | Whole-term rank | Difference |",
    "|---|---:|---:|---|",
    ...rows.map((r) => {
      const d = r.absoluteDifference;
      const wording = r.moreProminent === "same" ? "No change" : d + (d === 1 ? " place" : " places") +
        (r.moreProminent === "recent" ? " more prominent since 12 May" : " more prominent over the whole term");
      return `| ${r.group} | ${r.recentRank} | ${r.termRank} | ${wording} |`;
    }),
    "",
  ].join("\n");
}

export function demographicLossRankingsMarkdown(report) {
  const out = [
    "# Demographic relative-loss rankings",
    "",
    "Generated by `.build/newtracker/build.mjs` from the vote-by-group model — **do not edit by hand**.",
    "",
    `Model estimates use polls through **${dateWords(report.asOf)}**. The two baselines are **${dateWords(report.recentDate)}** and polling day, **${dateWords(report.termDate)}**. Both periods use the same current endpoint for every group.`,
    "",
    "Relative change is `100 × (current share ÷ baseline share − 1)`, not a percentage-point change. Negative figures are losses; positive figures are gains. Rankings use unrounded values, with displayed figures rounded to two decimal places.",
    "",
    `The lists cover the ${report.groupCount} common demographic groups. One Nation has its own lists and is not folded into Others/independents; the two standardised income bands are outside these lists. These are descriptive model estimates, not statistically established demographic realignments.`,
    "",
  ];
  for (const { id } of DEMO_LOSS_PARTIES) {
    const p = report.parties[id];
    out.push(`## ${p.label}`, "");
    out.push("### National benchmark", "");
    for (const [key, baseline] of [["recent", report.recentDate], ["term", report.termDate]]) {
      const n = p.national[key];
      out.push(`- Since ${dateWords(baseline)}: ${n ? `**${fmt(n.changePct)}%** (${level(n.baseline)} → ${level(n.current)})` : "not available"}`);
    }
    out.push("", "### Against the national change", "",
      "Groups furthest above and below the national change, at most one from each dimension. A gap marked † is wider than the model's 95% uncertainty for it.", "");
    for (const [key, baseline] of [["recent", report.recentDate], ["term", report.termDate]]) {
      const m = p.moving && p.moving[key];
      if (!m) continue;
      const line = (r) => `${r.group} (${pts(r.changePts)}, ${fmt(r.changePct)}%; ${pts(r.gapPts)} against the nation)${r.notable ? " †" : ""}`;
      out.push(`- Since ${dateWords(baseline)}, nationally ${pts(m.national.changePts)} (${fmt(m.national.changePct)}%)`,
        `  - Above: ${m.above.length ? m.above.map(line).join("; ") : "none"}`,
        `  - Below: ${m.below.length ? m.below.map(line).join("; ") : "none"}`);
    }
    out.push("", `### Relative change since ${dateWords(report.recentDate)}`, "", periodTable(p.recent));
    out.push("### Relative change since the term began", "", periodTable(p.term));
    out.push("### Biggest rank differences", "", "Ranked by the absolute difference between the two period ranks.", "", differenceTable(p.rankDifferences));
  }
  return out.join("\n");
}
