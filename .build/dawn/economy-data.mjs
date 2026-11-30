/* The economy page's figures (/dawn/economy/), the main site's Economic sentiment section: the
   same releases (D.confidence), monthly histories (D.confDeep), past-term band (D.confHistory) and
   ABS and OECD series (D.macro). Nothing is estimated beyond the main site's own line:

   - A confidence gauge's line is its releases and, before its release file opens, its monthly
     history, through one symmetric half-life kernel (14 days for ANZ–Roy Morgan's weekly index,
     60 for the monthly ones), as rd-panels RdConfidence builds it. NAB's net balance is drawn 100
     points up and DemosAU's 50-neutral index doubled, so every gauge's neutral is the 100 line;
     every figure printed is the house's own.
   - The macro series are the prints, joined as they are.

   - Population and new homes are data/population.json (population.mjs): the ABS's quarterly count
     and its two sources, and dwellings completed and approved in new building work. Before the
     quarterly count there are the calendar years from 1861 (data/population-history.json). They are
     the series here the main site doesn't draw.
   - Growth, its sources and homes are all drawn a year at a time: calendar years to 1981, then the
     year to each quarter, so the seasons don't swing the lines. Totals are counts, not years.
   - 1961 and 1971 have no growth in the whole population: each year's change is partly a change in
     who or how the ABS counted. Their two sources are real and are drawn.
   - Per person is the homes completed (or approved) in a year for every 1,000 residents at its end.
   - People per home is the people added over a year over the homes completed (or approved) in the
     same year.
   - An average is over the calendar years on file, one reading each, and is the chart's dashed line.

   The heads, by rule:
   - Population and housing are headed by the long run (longHead), the strongest claim that is true
     of the latest reading: a record high or low across everything on file (with its distance from
     the average); else the highest or lowest in LONG_SINCE years or more; else its distance from
     the average, or "in line" within IN_LINE per cent of it. The population's totals, always a
     record, say how many times over it has grown.
   - Unemployment: risen or fallen when the rate is 0.4 points or more from a year earlier (it is a
     sample estimate, and a smaller gap is not read as a move), else about where it was. */

export const MONF = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MON = MONF.map((m) => m.slice(0, 3));
export const isoX = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  const len = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 366 : 365;
  return y + (Date.UTC(y, m - 1, d || 1) - Date.UTC(y, 0, 1)) / 86400000 / len;
};
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
const r4 = (v) => Math.round(v * 10000) / 10000;
const f1 = (v) => (v < 0 ? "−" : "") + Math.abs(v).toFixed(1);
const monthYear = (ym) => MONF[+ym.slice(5, 7) - 1] + " " + ym.slice(0, 4);
/* "April", or "April 2020" when it isn't this year */
const monthNear = (ym, asOf) => MONF[+ym.slice(5, 7) - 1] + (ym.slice(0, 4) === asOf.slice(0, 4) ? "" : " " + ym.slice(0, 4));
const dayWords = (iso) => +iso.slice(8, 10) + " " + MON[+iso.slice(5, 7) - 1] + " " + iso.slice(0, 4);
const quarterWords = (iso) => ({ "03": "March", "06": "June", "09": "September", "12": "December" })[iso.slice(5, 7)] + " quarter " + iso.slice(0, 4);
const fy = (iso) => +iso.slice(0, 4) - 1 + "–" + iso.slice(2, 4);

export const CONF_LANES = [
  { k: "consumer", view: "consumer", name: "ANZ–Roy Morgan", abbr: "ANZ–RM", color: "var(--kb)", hl: 14, shift: 0, scale: 1 },
  { k: "westpacConsumer", view: "consumer", name: "Westpac–MI", abbr: "Westpac", color: "var(--bt)", hl: 60, shift: 0, scale: 1 },
  { k: "demosauConsumer", view: "consumer", name: "DemosAU", abbr: "DemosAU", color: "var(--ink2)", hl: 60, shift: 0, scale: 2 },
  { k: "business", view: "business", name: "Roy Morgan", abbr: "Roy M.", color: "var(--kb)", hl: 60, shift: 0, scale: 1 },
  { k: "nabBusiness", view: "business", name: "NAB", abbr: "NAB", color: "var(--bt)", hl: 60, shift: 100, scale: 1 },
];

/* the main site's kernel: a symmetric half-life average over the raw readings, read at each */
export function smooth(pts, halfLifeDays) {
  const decay = Math.LN2 / (halfLifeDays / 365.25);
  return pts.map((p) => {
    let ws = 0, wt = 0;
    for (const q of pts) {
      const w = Math.exp(-decay * Math.abs(q.x - p.x));
      if (w < 0.02) continue;
      ws += w; wt += w * q.v;
    }
    return { x: p.x, v: wt / ws };
  });
}

/* one gauge's line: its monthly history before the steady run of releases, then the releases, one
   kernel over both (rd-panels laneData: a gap of over a quarter hands the months back to history) */
export function confLine(spec, series, deep) {
  const plot = (v) => v * spec.scale + spec.shift;
  const P = series.polls;
  let s0 = 0;
  if (deep && deep.length > 1) for (let i = 1; i < P.length; i++) if (P[i].x - P[i - 1].x > 0.25) s0 = i;
  const live = P.slice(s0), live0 = live[0].x;
  const hist = deep && deep.length > 1 ? deep.map((r) => ({ x: +r.ym.slice(0, 4) + (+r.ym.slice(5, 7) - 1) / 12, v: r.v })).filter((p) => p.x < live0) : [];
  const all = smooth((hist.length > 1 ? hist : []).concat(live), spec.hl);
  return {
    line: all.map((p) => [r4(p.x), r2(plot(p.v))]),
    dots: P.map((p) => [r4(p.x), r2(plot(p.v)), p.v, p.released, p.dateLabel || ""]),
  };
}

const lane = (rows, o) => (rows && rows.length ? { ...o, line: rows.map((r) => [r4(isoX(r.date)), r2(r.v * (o.mul || 1))]), dates: rows.map((r) => r.date) } : null);
const yearBefore = (rows, iso) => { const want = (+iso.slice(0, 4) - 1) + iso.slice(4, 7); return rows.find((r) => r.date.slice(0, 7) === want) || null; };

/* ---------- the heads ---------- */
export function consumerHead(polls, deep, asOf) {
  const last = polls.slice(-4), now = last.reduce((s, p) => s + p.v, 0) / last.length;
  const months = deep.filter((r) => r.ym < asOf.slice(0, 7));
  const low = months.reduce((m, r) => (r.v < m.v ? r : m), months[0]);
  if (now <= low.v) return "Consumer confidence is at its lowest on record";
  if (now - low.v <= 5) return "Consumer confidence is close to the record low it set in " + monthNear(low.ym, asOf);
  const lower = [...months].reverse().find((r) => r.v <= now);
  const yearAgo = (+asOf.slice(0, 4) - 1) + asOf.slice(4, 7);
  if (lower && lower.ym < yearAgo) return "Consumer confidence is the weakest since " + monthYear(lower.ym);
  return now < 100 ? "Pessimists still outnumber optimists among consumers" : "Optimists outnumber pessimists among consumers";
}
export function businessHead(rm, nab) {
  const a = rm < 100, b = nab < 0;
  if (a && b) return "Pessimists lead among businesses on both surveys";
  if (!a && !b) return "Optimists lead among businesses on both surveys";
  return "The two business surveys fall either side of neutral";
}
export function inflationHead(v) {
  return "Inflation is " + f1(v) + "%, " + (v > 3 ? "above" : v < 2 ? "below" : "within") + " the Reserve Bank’s 2–3% target";
}
export const LIVING = [
  { id: "hhdi", chip: "Household income", the: "Real household income per person", k: "hhdi", oecd: [], q: true },
  { id: "earn", chip: "Earnings", the: "Real full-time weekly earnings", k: "aweReal", oecd: [["oecdWageMed", "OECD median wage"]] },
  { id: "gdppc", chip: "GDP per person", the: "Real GDP per person", k: "gdppc", oecd: [["oecdGdppc", "OECD"]], q: true },
  { id: "prod", chip: "Productivity", the: "Productivity, GDP per hour worked,", k: "prod", oecd: [["oecdProdMed", "OECD median per worker"]], q: true },
];
export function livingHead(the, v) {
  const pl = /earnings/.test(the);
  if (Math.abs(v) < 0.05) return the + (pl ? " are" : " is") + " unchanged on a year earlier";
  return the + (pl ? " are " : " is ") + (v > 0 ? "up " : "down ") + f1(Math.abs(v)) + "% on a year earlier";
}
export const giniHead = (r) => "Income inequality was " + r.v.toFixed(3) + " on HILDA’s latest reading, for " + fy(r.date);
export const UNEMP_MOVE = 0.4;
export function unempHead(rows) {
  const now = rows.at(-1), then = yearBefore(rows, now.date);
  const d = then ? r1(now.v - then.v) : 0;
  if (then && Math.abs(d) >= UNEMP_MOVE) return "Unemployment has " + (d > 0 ? "risen" : "fallen") + " to " + f1(now.v) + "%, from " + f1(then.v) + "% a year earlier";
  return "Unemployment is " + f1(now.v) + "%, about where it was a year earlier";
}

/* ---------- population ---------- */
/* a gap is a gap only past the rounding of the quarterly figures, printed to a hundred people */
const POP_ROUNDING = 0.5;
/* From the September quarter 2006 an arrival counts after 12 months in any 16, not 12 in a row.
   Where the ABS worked out both (December quarter 2003 to September quarter 2006) the new method's
   net overseas migration was "on average 25% higher than the previous estimate" (Migration,
   Australia, 2016-17, technical note, paragraph 13). That is the label on the chart's rule. The
   older figures are NOT scaled up: the ABS measured those three years alone, and the census-anchored
   count has no room for it. In each five years between censuses from 1986 to 2006, natural increase
   and the old migration figure already come to more than the population grew. */
export const NOM_RULE = { from: "2006-09-30", higher: 25 };
/* the years whose change in the count is partly a change in the counting */
export const POP_BREAKS = [1961, 1971];
const people = (k) => (Math.abs(k) >= 1000 ? f1(k / 1000) + " million" : (Math.round(Math.abs(k)) * 1000).toLocaleString("en-AU"));
/* ---------- the long-run heads ---------- */
export const IN_LINE = 10;
export const LONG_SINCE = 30;
/* the mean of the calendar years before the latest reading */
export function longAverage(series) {
  const last = series.at(-1)[0];
  const calendar = series.filter(([d]) => d.slice(5) === "12-31" && d < last);
  return calendar.reduce((s, q) => s + q[1], 0) / calendar.length;
}
/* series: [[date, value]], oldest first, the latest last; subject a plural or singular phrase */
export function longHead(subject, series, plural) {
  const [date, v] = series.at(-1), before = series.slice(0, -1), first = +series[0][0].slice(0, 4);
  const is = plural ? " are " : " is ", its = plural ? "their" : "its";
  const avg = longAverage(series), pct = Math.round(Math.abs(v / avg - 1) * 100);
  const off = pct < IN_LINE ? "" : pct + "% " + (v > avg ? "above" : "below") + " " + its + " post-" + first + " average";
  for (const [word, beats] of [["high", (q) => q >= v], ["low", (q) => q <= v]]) {
    const met = [...before].reverse().find(([, q]) => beats(q));
    if (!met) return subject + is + "at a record " + word + (off ? ", " + off : " for the years since " + first);
    const year = +met[0].slice(0, 4);
    if (+date.slice(0, 4) - year >= LONG_SINCE) return subject + is + "the " + word + "est since " + year;
  }
  return subject + is + (off || "in line with " + its + " post-" + first + " average");
}
export const totalsHead = (now, then, year) => "Australia’s population is " + Math.round(now / then) + " times what it was in " + year;

/* every year on file, in thousands: the calendar years to 1981 (history), then the year to each
   quarter. pop at its end, was a year before, ni and nom over it */
export function popYears({ rows }, history) {
  const old = history.rows.slice(1).map((r, i) => {
    const [year, pop, births, deaths, nom] = r;
    return { date: year + "-12-31", year, pop: pop / 1000, was: history.rows[i][1] / 1000, ni: (births - deaths) / 1000, nom: nom / 1000, broken: POP_BREAKS.includes(year) };
  });
  const end = old.at(-1).date;
  const rolling = rows.slice(4).map((r, i) => {
    const year = rows.slice(i + 1, i + 5);
    return { date: r[0], pop: r[1], was: rows[i][1], ni: year.reduce((s, q) => s + q[2], 0), nom: year.reduce((s, q) => s + q[3], 0), broken: false };
  }).filter((q) => q.date > end);
  return old.concat(rolling);
}
export function populationData(population, history) {
  const years = popYears(population, history);
  const share = years.map((q) => ({ date: q.date, t: q.broken ? null : (q.pop - q.was) / q.was * 100, ni: q.ni / q.was * 100, nom: q.nom / q.was * 100 }));
  /* the totals: the count, and each source added up from the end of 1860: calendar years to 1981,
     then quarter by quarter */
  const [year0, pop0] = history.rows[0];
  const handover = history.rows.at(-1)[0] + "-12-31";
  let sumNi = 0, sumNom = 0;
  const totals = [{ date: year0 + "-12-31", pop: pop0 / 1000, ni: 0, nom: 0 }]
    .concat(years.filter((q) => q.date <= handover).map((q) => ({ date: q.date, pop: q.pop, ni: (sumNi += q.ni), nom: (sumNom += q.nom) })))
    .concat(population.rows.filter((r) => r[0] > handover).map(([date, pop, ni, nom]) => ({ date, pop, ni: (sumNi += ni), nom: (sumNom += nom) })));
  const SERIES = [
    { id: "ni", name: "Natural increase", abbr: "Natural", color: "var(--kb)" },
    { id: "nom", name: "Overseas migration", abbr: "Migration", color: "var(--bt)" },
  ];
  const lanesFrom = (set, total, per) => [{ ...total, color: "var(--ink)" }, ...SERIES.map((s) => ({ ...s, faint: true }))].map((s) => {
    const has = set.filter((q) => per(q, s.id) != null);
    return { ...s, line: has.map((q) => [r4(isoX(q.date)), r4(per(q, s.id))]), dates: has.map((q) => q.date) };
  });
  const lanes = lanesFrom(share, { id: "t", name: "All growth", abbr: "All" }, (q, id) => q[id]);
  const sums = lanesFrom(totals, { id: "pop", name: "Population", abbr: "All" }, (q, id) => q[id] / 1000);

  const end = totals.at(-1);
  const grown = share.filter((q) => q.t != null).map((q) => [q.date, q.t]);
  /* the first year to a quarter from which the two sources account for all growth */
  const lastGap = years.reduce((m, q, i) => (Math.abs(q.pop - q.was - q.ni - q.nom) > POP_ROUNDING ? i : m), -1);
  const clean = years[lastGap + 1];
  const gapNote = "The sources can miss the total, since 1972 mainly through census corrections (the intercensal difference)"
    + (clean ? "; they match from the year to " + monthYear(clean.date.slice(0, 7)) + "." : ".");
  /* the totals' own sum, from the figures as they are printed here */
  const m1 = (k) => r1(k / 1000), made = r1(m1(totals[0].pop) + m1(end.ni) + m1(end.nom)), shownGap = r1(made - m1(end.pop));
  const netGap = end.pop - totals[0].pop - end.ni - end.nom;
  const sumNote = "The " + f1(m1(totals[0].pop)) + " million people counted at the end of " + year0 + ", plus " + f1(m1(end.nom)) + " million from migration and "
    + f1(m1(end.ni)) + " million from natural increase since, makes " + f1(made) + " million. "
    + (shownGap === 0 ? "That matches the count only because the gaps along the way (changes in the counting, the world wars, census corrections) roughly cancel."
      : "Changes in the counting, the world wars and census corrections " + (netGap < 0 ? "take that down" : "bring that up") + " to the count of " + f1(m1(end.pop)) + " million.");
  return {
    lanes, sums,
    split: { x: r4(isoX(NOM_RULE.from)), s: "New migration count (+" + NOM_RULE.higher + "%)" },
    avg: r4(longAverage(grown)),
    head: longHead("Population growth", grown, false),
    sumHead: totalsHead(end.pop, totals[0].pop, year0),
    note: "Calendar years to 1981, then years to each quarter. Aboriginal and Torres Strait Islander people count from 1961. No totals for 1961 or 1971, when counting changed. "
      + gapNote + " +" + NOM_RULE.higher + "%: new v old migration count, ABS average, late 2003 to September 2006. Earlier years aren’t adjusted.",
    sumNote: "Yearly to 1981, then quarterly. " + sumNote + " Aboriginal and Torres Strait Islander people count from 1961.",
  };
}

/* ---------- new homes beside population growth ---------- */
/* people per household at each census, as the ABS prints it. 1911–1996: Year Book Australia 2001,
   table C4.32 (people in occupied private dwellings over the number of those dwellings). 2001–2021:
   Census QuickStats, to one decimal (2006's gives 2001 beside it). A census is every five years from
   1961: add 2026 when it is out. The chart starts in the 1950s, so only 1954 on is carried */
export const HOUSEHOLD_SIZE = [[1954, "3.55"], [1961, "3.55"], [1966, "3.47"], [1971, "3.31"], [1976, "3.12"], [1981, "2.98"],
  [1986, "2.88"], [1991, "2.80"], [1996, "2.64"], [2001, "2.6"], [2006, "2.6"], [2011, "2.6"], [2016, "2.6"], [2021, "2.5"]];
export function housingData(population, history) {
  const line = (set) => ({ line: set.map(([d, v]) => [r4(isoX(d)), r4(v)]), dates: set.map(([d]) => d) });
  const added = popYears(population, history).filter((q) => !q.broken).map((q) => [q.date, (q.pop - q.was) * 1000]);
  /* a homes series a year at a time, on the people's dates: calendar years to 1981, then the year
     to each quarter */
  const handover = history.rows.at(-1)[0] + "-12-31";
  const yearly = (quarters) => quarters.map(([date], i) => {
    if (i < 3 || (date <= handover && date.slice(5) !== "12-31")) return null;
    return [date, quarters.slice(i - 3, i + 1).reduce((s, q) => s + q[1], 0)];
  }).filter(Boolean);
  const done = yearly(population.completed), ok = yearly(population.approved);
  const first = done[0][0];
  const inK = (set) => set.map(([d, n]) => [d, n / 1000]);
  const counts = [
    { id: "people", name: "People added", abbr: "People", color: "var(--ink)", ...line(inK(added.filter(([d]) => d >= first))) },
    { id: "completed", name: "Homes completed", abbr: "Completed", color: "var(--kb)", ...line(inK(done)) },
    { id: "approved", name: "Homes approved", abbr: "Approved", color: "var(--bt)", dash: "4 3", ...line(inK(ok)) },
  ];
  const per = (homes) => {
    const by = new Map(homes);
    return added.filter(([d]) => by.has(d)).map(([d, n]) => [d, n / by.get(d)]);
  };
  const perDone = per(done), perOk = per(ok);
  /* homes for every 1,000 residents: the year's homes over the count at its end. The calendar years
     before the population record's quarters take theirs from the history */
  const residents = new Map(popYears(population, history).map((q) => [q.date, q.pop * 1000]));
  const head1000 = (homes) => homes.filter(([d]) => residents.has(d)).map(([d, n]) => [d, n / residents.get(d) * 1000]);
  const capDone = head1000(done), capOk = head1000(ok);
  const lanes = (a, b, ids, names) => [
    { id: ids[0], name: names[0], abbr: "Completed", color: "var(--kb)", ...line(a) },
    { id: ids[1], name: names[1], abbr: "Approved", color: "var(--bt)", dash: "4 3", ...line(b) },
  ];
  /* beside people per home, since both are people to a home: a stock at each census, not a year's
     flow. said: each figure with the ABS's own decimals */
  const household = { id: "household", name: "People per household", abbr: "Household", color: "var(--mute)", dash: "0.1 4.5", census: true,
    ...line(HOUSEHOLD_SIZE.map(([y, v]) => [y + "-06-30", +v])), said: HOUSEHOLD_SIZE.map(([, v]) => v) };
  const basis = "New building only; demolitions aren’t taken off.";
  const broken = " 1961 and 1971 have no population growth, as the counting changed.";
  const yearsNote = "Calendar years to 1981, then years to each quarter. ";
  return {
    person: lanes(capDone, capOk, ["capCompleted", "capApproved"], ["Completed", "Approved"]),
    counts,
    ratio: [...lanes(perDone, perOk, ["perCompleted", "perApproved"], ["Per home completed", "Per home approved"]), household],
    avg: { person: r4(longAverage(capDone)), counts: r4(longAverage(inK(done))), ratio: r4(longAverage(perDone)) },
    head: {
      person: longHead("Home completions per person", capDone, true),
      counts: longHead("Home completions", done, true),
      ratio: longHead("People added per new home", perDone, true),
    },
    note: {
      person: yearsNote + "Homes in a year for every 1,000 residents at its end. The average is of completions. " + basis,
      counts: yearsNote + "The average is of completions. " + basis + broken + " Not every approved home is built.",
      ratio: "People added over a year divided by the same year’s homes. The average is per home completed. " + basis + broken
        + " The dotted line is the average household at each census (people in occupied private homes), joined up between them; from 2001 the ABS figure used has one decimal.",
    },
  };
}

export function economyData(D, base, population, history) {
  const M = D.confidence, X = D.macro;
  const lanes = (view) => CONF_LANES.filter((s) => s.view === view && M[s.k] && M[s.k].polls.length)
    .map((s) => ({ id: s.k, name: s.name, abbr: s.abbr, color: s.color, shift: s.shift, scale: s.scale,
      ...confLine(s, M[s.k], D.confDeep && D.confDeep[s.k]) }));
  const band = (k) => {
    const h = D.confHistory && D.confHistory[k];
    return h && h.band && h.band.length ? h.band.map((r) => [r.m, r.mean, r.q1, r.q3]) : null;
  };
  const bandTerms = (k) => ((D.confHistory && D.confHistory[k] && D.confHistory[k].terms) || []).length;
  const terms = base.terms, election = base.election;
  /* the newest release of any gauge, for the opening line */
  const newest = CONF_LANES.map((s) => M[s.k] && { name: s.name, r: M[s.k].latest }).filter((q) => q && q.r)
    .reduce((a, b) => (!a || b.r.released > a.r.released ? b : a), null);
  const asOf = [base.asOf, newest ? newest.r.released : ""].sort().at(-1);

  const cpiLatest = X.cpiMonthly.rows.at(-1), unemp = X.unemp.rows.at(-1), hh = X.hhdi.rows.at(-1);
  const monthOf = (iso) => MON[+iso.slice(5, 7) - 1] + " " + iso.slice(0, 4);
  const hero = {
    gauges: [
      ["consumer", "Consumers", "ANZ–Roy Morgan", 100, "weekly"],
      ["westpacConsumer", "Consumers", "Westpac–MI", 100, "monthly"],
      ["demosauConsumer", "Consumers", "DemosAU", 50, "monthly"],
      ["business", "Businesses", "Roy Morgan", 100, "monthly"],
      ["nabBusiness", "Businesses", "NAB", 0, "monthly"],
    ].filter(([k]) => M[k] && M[k].latest).map(([k, who, house, neutral]) => {
      const L = M[k].latest, spec = CONF_LANES.find((s) => s.k === k);
      /* points from neutral on the shared 100 scale */
      return { who, house, v: L.v, neutral, off: r1(L.v * spec.scale + spec.shift - 100), released: L.released,
        said: (k === "nabBusiness" ? (L.v > 0 ? "+" : L.v < 0 ? "−" : "") + Math.abs(L.v) : L.v.toFixed(1)) };
    }),
    stats: [
      { v: f1(cpiLatest.v) + "%", label: "inflation", when: "year to " + monthOf(cpiLatest.date), to: "inflation" },
      { v: f1(unemp.v) + "%", label: "unemployment", when: monthOf(unemp.date), to: "jobs" },
      { v: (hh.v > 0 ? "+" : "") + f1(hh.v) + "%", label: "household income per person", when: "year to " + monthOf(hh.date), to: "living" },
    ],
  };

  /* the RBA's band, shaded from the target's adoption in August 1996 */
  const RBA_FROM = 1996 + 7 / 12;
  const mo = X.cpiMonthly.rows, cut = isoX(mo[0].date);
  const cpiRows = X.cpi.rows.filter((r) => isoX(r.date) < cut).concat(mo);
  const au = (rows, name, o = {}) => lane(rows, { id: "au", name, abbr: o.abbr || "Aus.", color: o.color || "var(--kb)", ...o });
  const oecd = (key, name, o = {}) => lane(X[key] && X[key].rows, { id: key, name, abbr: "OECD", color: "var(--mute)", dash: "4 3", ...o });
  const inflation = {
    rate: [au(cpiRows, "Australia"), oecd("oecdCpiMed", "OECD median")].filter(Boolean),
    gap: [au(X.ausGap && X.ausGap.rows, "Australia"), oecd("oecdCpiGap", "OECD median")].filter(Boolean),
    rbaFrom: r4(RBA_FROM),
  };
  const living = LIVING.filter((m) => X[m.k]).map((m) => {
    const rows = X[m.k].rows, now = rows.at(-1);
    return { id: m.id, chip: m.chip, head: livingHead(m.the, now.v),
      dek: "% change on a year earlier, after inflation" + (m.q ? ", quarterly" : m.id === "earn" ? "" : ""),
      when: m.id === "earn" ? monthOf(now.date) : quarterWords(now.date),
      unit: "pct", lanes: [au(rows, "Australia"), ...m.oecd.map(([k, n]) => oecd(k, n))].filter(Boolean) };
  });
  if (X.giniHilda) living.push({ id: "gini", chip: "Inequality", head: giniHead(X.giniHilda.rows.at(-1)),
    dek: "Gini coefficient of household income after tax, adjusted for household size; higher is less equal",
    unit: "gini", lanes: [au(X.giniHilda.rows, "HILDA survey", { abbr: "HILDA", everyPrint: true }),
      lane(X.giniSih && X.giniSih.rows, { id: "sih", name: "ABS income survey", abbr: "ABS", color: "var(--bt)", everyPrint: true }),
      oecd("oecdGiniMed", "OECD median country", { everyPrint: true })].filter(Boolean) });

  const med = X.oecdCpiMed && X.oecdCpiMed.rows.at(-1), umed = X.oecdUnempMed && X.oecdUnempMed.rows.at(-1);
  return {
    population: populationData(population, history),
    housing: housingData(population, history),
    asOf, election, terms, events: base.events,
    newest: newest ? { house: newest.name, released: newest.r.released, line: "The newest reading is " + newest.name + "’s, released " + dayWords(newest.r.released) + "." } : null,
    hero,
    consumer: { lanes: lanes("consumer"), band: band("consumer"), bandTerms: bandTerms("consumer"), head: consumerHead(M.consumer.polls, D.confDeep.consumer, asOf) },
    business: { lanes: lanes("business"), band: band("business"), bandTerms: bandTerms("business"), head: businessHead(M.business.latest.v, M.nabBusiness.latest.v) },
    inflation: { ...inflation, head: inflationHead(cpiLatest.v),
      note: med ? "The median OECD country’s was " + f1(med.v) + "% in the year to " + monthYear(med.date.slice(0, 7)) + "." : "" },
    living,
    jobs: { lanes: [au(X.unemp.rows, "Australia"), oecd("oecdUnempMed", "OECD median")].filter(Boolean), head: unempHead(X.unemp.rows),
      note: umed ? "The median OECD country’s rate was " + f1(umed.v) + "% in " + monthYear(umed.date.slice(0, 7)) + "." : "" },
  };
}

/* the opening screen: every survey as a bar from its own neutral point (the shared 100 scale), then
   the three headline official figures, each a link to its chart */
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
export function economyMarkup(E) {
  const gauges = '<div class="gz-axis" aria-hidden="true"><span></span><span><em style="font-style:normal">← gloomier</em><em style="font-style:normal">sunnier →</em></span><span></span></div>'
    + E.hero.gauges.map((g) => {
      const w = Math.min(50, Math.abs(g.off)), up = g.off > 0;
      return `<div class="gz-r" role="row"><span class="gz-n" role="rowheader">${esc(g.who)}<small>${esc(g.house)}</small></span>`
        + `<span class="gz-t" role="cell" aria-label="${f1(Math.abs(g.off))} points ${up ? "above" : "below"} neutral on a 100 scale"><i class="${up ? "up" : ""}" style="--c:${up ? "#5fd8c4" : "#ffab7f"};left:${up ? 50 : r2(50 - w)}%;width:${r2(w)}%"></i></span>`
        + `<span class="gz-v" role="cell">${esc(g.said)}</span></div>`;
    }).join("");
  const stats = E.hero.stats.map((s) => `<a href="#${s.to}"><b>${esc(s.v)}</b><span>${esc(s.label)}</span><small>${esc(s.when)}</small></a>`).join("");
  return { gauges, stats };
}
