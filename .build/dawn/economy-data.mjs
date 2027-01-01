/* The economy page's figures (/dawn/economy/), the main site's Economic sentiment section: the
   same releases (D.confidence), monthly histories (D.confDeep), past-term band (D.confHistory) and
   ABS and OECD series (D.macro). Nothing is estimated beyond the main site's own line:

   - A confidence gauge's line is its releases and, before its release file opens, its monthly
     history, through one symmetric half-life kernel (14 days for ANZ–Roy Morgan's weekly index,
     60 for the monthly ones), as rd-panels RdConfidence builds it. NAB's net balance is drawn 100
     points up and DemosAU's 50-neutral index doubled, so every gauge's neutral is the 100 line;
     every figure printed is the house's own.
   - The macro series are the prints, joined as they are.

   - House prices are data/house-prices.json (house-prices.mjs): the OECD's price-to-income ratio,
     redrawn against its own average, and the BIS's prices after inflation, which the page puts on
     one starting point for whatever window is shown.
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
     Population growth's is over the years from 1946 alone (POP_AVG_FROM), and its line starts there.

   The opening screen is three figures, each beside what to judge it by; the tiles below it
   (econ-tiles.mjs) take the rest:
   - Inflation and unemployment: the median OECD country in the newest month the OECD has, beside
     Australia in that same month. Unemployment also says its change over a year, past the head's
     0.4 points.
   - Real income per person: the average of every year-on-year change on file.

   The heads, by rule:
   - Population and housing are headed by the long run (longHead), the strongest claim that is true
     of the latest reading: a record high or low across everything on file (with its distance from
     the average); else the highest or lowest in LONG_SINCE years or more; else its distance from
     the average, or "in line" within IN_LINE per cent of it. The population's totals, always a
     record, say how many times over it has grown.
   - Unemployment: risen or fallen when the rate is 0.4 points or more from a year earlier (it is a
     sample estimate, and a smaller gap is not read as a move), else about where it was. */

import { readFileSync } from "node:fs";
import { econEvents } from "./econ-events.mjs";
import { econTiles, tilesMarkup, monthAt } from "./econ-tiles.mjs";
import { EUROPE, euPer1000 } from "../homes-peers.mjs";
import { AREAS, rowsOf } from "../house-prices.mjs";
import { AREAS as AREAS_TAX } from "../tax-burden.mjs";
import { SPEND_BREAK } from "../gov-spending.mjs";

export const MONF = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MON = MONF.map((m) => m.slice(0, 3));
export const isoX = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  const len = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 366 : 365;
  return y + (Date.UTC(y, m - 1, d || 1) - Date.UTC(y, 0, 1)) / 86400000 / len;
};
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
/* the RBA's and Treasury's forecasts (.build/macro-src/forecasts.json) */
const FORECASTS = JSON.parse(readFileSync(new URL("../macro-src/forecasts.json", import.meta.url), "utf8"));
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
/* where consumers stand against ANZ–Roy Morgan's record: the last four weekly readings' average */
export function consumerStanding(polls, deep, asOf) {
  const last = polls.slice(-4), now = last.reduce((s, p) => s + p.v, 0) / last.length;
  const months = deep.filter((r) => r.ym < asOf.slice(0, 7));
  const low = months.reduce((m, r) => (r.v < m.v ? r : m), months[0]);
  if (now <= low.v) return { is: "lowest" };
  if (now - low.v <= 5) return { is: "near", when: monthNear(low.ym, asOf) };
  const lower = [...months].reverse().find((r) => r.v <= now);
  const yearAgo = (+asOf.slice(0, 4) - 1) + asOf.slice(4, 7);
  if (lower && lower.ym < yearAgo) return { is: "since", when: monthYear(lower.ym) };
  return { is: now < 100 ? "below" : "above" };
}
export function consumerHead(polls, deep, asOf) {
  const { is, when } = consumerStanding(polls, deep, asOf);
  return {
    lowest: "Consumer confidence is at its lowest on record",
    near: "Consumer confidence is close to the record low it set in " + when,
    since: "Consumer confidence is the weakest since " + when,
    below: "Pessimists still outnumber optimists among consumers",
    above: "Optimists outnumber pessimists among consumers",
  }[is];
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
  { id: "hhdi", chip: "Household income", the: "Real household income per person", k: "hhdi", oecd: [["oecdHhdi", "OECD"]], q: true },
  /* Earnings leads with the Wage Price Index (pay for the same jobs), what the press and the RBA mean
     by real wages; full-time weekly earnings ride beside it as the second line. The two part company
     because weekly earnings also move with hours and with who holds a full-time job: from 2012 to
     2026 they climbed about 7 points further. */
  { id: "earn", chip: "Earnings", the: "The real Wage Price Index", k: "wpiReal", q: true, oecd: [["oecdWageMed", "OECD median wage"]] },
  { id: "gdppc", chip: "GDP per person", the: "Real GDP per person", k: "gdppc", oecd: [["oecdGdppc", "OECD"]], q: true },
  /* Productivity sets Australia's GDP per hour beside the euro area's (Eurostat, per hour), the
     United States' (BLS output per hour, nonfarm business sector) and two Asian economies (OECD,
     per worker: it files no quarterly per-hour figure). Each is that feed's own index, put to a
     year-on-year change here the way Australia's is; none is rebased until the Actual view. */
  { id: "prod", chip: "Productivity", the: "Productivity, GDP per hour worked,", k: "prod", oecd: [["oecdProdMed", "OECD median per worker"]], q: true,
    abroad: [["prodEaLevel", "Euro area", "Euro", "var(--cy4)"], ["prodUsLevel", "United States", "US", "var(--cy0)"],
      ["prodJpLevel", "Japan", "Japan", "var(--cy3)"], ["prodKrLevel", "South Korea", "Korea", "var(--cy2)"]] },
];
export function livingHead(the, v) {
  const pl = /earnings/.test(the);
  if (Math.abs(v) < 0.05) return the + (pl ? " are" : " is") + " unchanged on a year earlier";
  return the + (pl ? " are " : " is ") + (v > 0 ? "up " : "down ") + f1(Math.abs(v)) + "% on a year earlier";
}
/* where the real Wage Price Index stands against the end of 2019, the pre-pandemic level the debate
   measures recovery by; under half a percent is "about" it */
export const REAL_WAGE_REF = "2019-12-31";
export function levelHead(the, rows, fallback) {
  const ref = rows.find((r) => r.date === REAL_WAGE_REF), now = rows.at(-1);
  if (!ref) return fallback;
  const d = (now.v / ref.v - 1) * 100;
  if (Math.abs(d) < 0.5) return the + " is about where it was at the end of 2019";
  return the + " is " + f1(Math.abs(d)) + "% " + (d < 0 ? "below" : "above") + " its level at the end of 2019";
}
export const realWageHead = (rows) => levelHead("The real Wage Price Index", rows, "The real Wage Price Index is " + f1(rows.at(-1).v) + ", against 100 in mid-2012");
/* Implied only from Treasury's own matching nominal-WPI and CPI forecasts;
   never present this derived row as a separately published real-wage forecast. */
export function impliedRealWpiRows(nominal, cpi) {
  const inflation = new Map(cpi.map((r) => [r.date, r.v]));
  return nominal.map((r) => {
    if (!Number.isFinite(r.v) || !Number.isFinite(inflation.get(r.date))) throw new Error(`Treasury real-wage forecast: no CPI row for ${r.date}`);
    return { date: r.date, v: Math.round((((1 + r.v / 100) / (1 + inflation.get(r.date) / 100) - 1) * 100) * 10) / 10 };
  });
}
/* rents and wages over the same year, and how much faster rents rose: the gap is between the two
   indexes' own changes, so rounding never decides it */
export function rentsAgainstWages(rents, wages) {
  const w = new Map(wages.map((r) => [r.date, r.v])), q = new Map(rents.map((r) => [r.date, r.v]));
  const before = (d) => +d.slice(0, 4) - 1 + d.slice(4);
  return rents.filter((r) => q.has(before(r.date)) && w.has(r.date) && w.has(before(r.date))).map((r) => {
    const a = r.v / q.get(before(r.date)), b = w.get(r.date) / w.get(before(r.date));
    return { date: r.date, rent: r1((a - 1) * 100), wage: r1((b - 1) * 100), gap: r2((a / b - 1) * 100) };
  });
}
/* the median country's rents, judged like Australia's on how much faster they rose than wages */
function rentsAbroad(ours, X) {
  const wage = new Map(X.oecdRentWageMed.rows.map((r) => [r.date, r.v])), gap = new Map(X.oecdRentGapMed.rows.map((r) => [r.date, r.v])), home = new Map(ours.map((r) => [r.date, r.wage]));
  return X.oecdRentMed.rows.filter((r) => home.has(r.date)).map((r) => ({ ym: r.date.slice(0, 7), v: r.v, j: gap.get(r.date), line: "Wages " + signed(home.get(r.date)) + ", OECD " + signed(wage.get(r.date)) }));
}
/* the mean of each complete quarter's three months, under its last month */
export function quarterly(rows) {
  const by = new Map(rows.map((r) => [r.ym, r.v]));
  return rows.filter((r) => +r.ym.slice(5) % 3 === 0).map((r) => {
    const m = [2, 1, 0].map((k) => by.get(r.ym.slice(0, 5) + String(+r.ym.slice(5) - k).padStart(2, "0")));
    return m.includes(undefined) ? null : { ym: r.ym, v: m.reduce((s, v) => s + v, 0) / 3 };
  }).filter(Boolean);
}
export function rentHead(r) {
  const rose = (v) => (Math.abs(v) < 0.05 ? "were flat" : (v > 0 ? "rose " : "fell ") + f1(Math.abs(v)) + "%");
  return "Rents " + rose(r.rent) + " in the year to " + quarterWords(r.date) + ", and wages " + rose(r.wage);
}
export function rentLevelHead(rents, wages) {
  const d = (rents.at(-1).v / wages.at(-1).v - 1) * 100;
  return Math.abs(d) < 0.5 ? "Rents have risen about as much as wages since the end of 2019"
    : "Rents are " + f1(Math.abs(d)) + "% " + (d < 0 ? "lower" : "higher") + " against wages than at the end of 2019";
}
/* a quarterly index as its change on the same quarter a year earlier, 1dp, and as an index put to
   100 at one quarter */
export function yoyRows(rows) {
  if (!rows || !rows.length) return null;
  const by = new Map(rows.map((r) => [r.date, r.v]));
  return rows.map((r) => ({ date: r.date, p: by.get((+r.date.slice(0, 4) - 1) + r.date.slice(4)), v: r.v }))
    .filter((r) => r.p > 0).map((r) => ({ date: r.date, v: Math.round((r.v / r.p - 1) * 1000) / 10 }));
}
/* average growth a year over the ten years to each quarter. One year of productivity is mostly
   noise; this is the span it is usually judged over, so the tile and the chart's ten-year view use it */
export function tenYearRows(rows) {
  if (!rows || !rows.length) return null;
  const by = new Map(rows.map((r) => [r.date, r.v]));
  return rows.map((r) => ({ date: r.date, p: by.get((+r.date.slice(0, 4) - 10) + r.date.slice(4)), v: r.v }))
    .filter((r) => r.p > 0).map((r) => ({ date: r.date, v: r2(((r.v / r.p) ** 0.1 - 1) * 100) }));
}
/* the same from a series of year changes, for the OECD's own totals: ten of them chained */
export function tenYearChain(rows) {
  const by = new Map((rows || []).map((r) => [r.date, r.v]));
  return [...by.keys()].map((d) => {
    const ten = Array.from({ length: 10 }, (_, i) => by.get(+d.slice(0, 4) - i + d.slice(4)));
    return ten.includes(undefined) ? null : { date: d, v: r2((ten.reduce((g, v) => g * (1 + v / 100), 1) ** 0.1 - 1) * 100) };
  }).filter(Boolean);
}
export const rentTenHead = (rent, wage) => tenYearHead("Rents", rent).replace(/^Rents has/, "Rents have") + ", and wages " + (rent >= 0.05 && wage >= 0.05 ? f1(wage) + "%" : tenYears(wage).replace(/^has/, "have").replace(" over the past ten years", ""));
const tenYears = (v) => (Math.abs(v) < 0.05 ? "has been flat" : "has " + (v > 0 ? "grown " : "fallen ") + f1(Math.abs(v)) + "% a year") + " over the past ten years";
export const tenYearHead = (the, v) => the + " " + tenYears(v);
export const sectorTenHead = (mk, nm) => "Market productivity " + tenYears(mk) + "; non-market productivity " + tenYears(nm).replace(" over the past ten years", "");
/* a comparison line never starts before the Australian line it is set beside (the BLS series opens
   in 1947, Australia's in 1978); the data keeps every row, the chart drops the early ones */
export const since = (rows, first) => (rows && first ? rows.filter((r) => r.date >= first) : rows);
export function rebaseRows(rows, date) {
  const b = rows && rows.find((r) => r.date === date);
  return b ? rows.map((r) => ({ date: r.date, v: r.v / b.v * 100 })) : null;
}
/* Australia's productivity split into market and non-market industries (the Productivity chart's
   sector view). Non-market: public administration and safety, education and training, health care
   and social assistance, the industries whose output the national accounts largely measure by its
   inputs, so their measured productivity moves little by construction. Heads say each group's own
   figure, never the gap between them. */
export const SECTOR_LINES = [["prodMarketLevel", "market", "Market industries", "Market", "var(--cy2)"],
  ["prodNonMarketLevel", "nonmarket", "Non-market industries", "Non-market", "var(--cy3)"]];
const movePhrase = (v) => (Math.abs(v) < 0.05 ? "unchanged" : (v > 0 ? "up " : "down ") + f1(Math.abs(v)) + "%");
export const sectorRateHead = (mk, nm) => "Market productivity is " + movePhrase(mk) + " on a year earlier; non-market productivity is " + movePhrase(nm);
const levelPhrase = (d) => (Math.abs(d) < 0.5 ? "about at" : f1(Math.abs(d)) + "% " + (d < 0 ? "below" : "above"));
export const sectorLevelHead = (mk, nm) => "Market productivity is " + levelPhrase(mk) + " its end-2019 level; non-market productivity is " + levelPhrase(nm) + " its end-2019 level";
export const giniHead = (r) => "Income inequality was " + r.v.toFixed(3) + " on HILDA’s latest reading, for " + fy(r.date);
export const UNEMP_MOVE = 0.4;
const EMP_POP = "of people aged 15 and over have a job";
export function empPopHead(rows) {
  const now = rows.at(-1), then = yearBefore(rows, now.date), d = then ? r1(now.v - then.v) : 0;
  return f1(now.v) + "% " + EMP_POP + (!then ? "" : Math.abs(d) >= UNEMP_MOVE ? ", " + (d > 0 ? "up" : "down") + " from " + f1(then.v) + "% a year earlier" : ", about the same as a year earlier");
}
export function unempHead(rows, name = "Unemployment") {
  const now = rows.at(-1), then = yearBefore(rows, now.date);
  const d = then ? r1(now.v - then.v) : 0;
  if (then && Math.abs(d) >= UNEMP_MOVE) return name + " has " + (d > 0 ? "risen" : "fallen") + " to " + f1(now.v) + "%, from " + f1(then.v) + "% a year earlier";
  return name + " is " + f1(now.v) + "%, about where it was a year earlier";
}
export function employmentGrowthHead(r) {
  return "Employment " + (r.v < 0 ? "fell " : "grew ") + f1(Math.abs(r.v)) + "% in the year to " + quarterWords(r.date);
}
export function gdpFyHead(real, nominal) {
  return "Real GDP grew " + f1(real.v) + "% and nominal GDP " + f1(nominal.v) + "% in " + fyName(+real.date.slice(0, 4));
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
/* Population growth is set against the years from here, not from the first on file: before the war
   it was mostly larger families (births less deaths added 1.7% a year, under 0.4% now), and the
   postwar migration program starts here. The line, and any record, still go back to 1861 */
export const POP_AVG_FROM = 1946;
/* the mean of the calendar years before the latest reading, from the year `from` where one is given */
export function longAverage(series, from = -Infinity) {
  const last = series.at(-1)[0];
  const calendar = series.filter(([d]) => d.slice(5) === "12-31" && d < last && +d.slice(0, 4) >= from);
  return calendar.reduce((s, q) => s + q[1], 0) / calendar.length;
}
/* series: [[date, value]], oldest first, the latest last; subject a plural or singular phrase.
   `from` starts the average alone: a record is a record of every year in the series */
export function longHead(subject, series, plural, from = +series[0][0].slice(0, 4)) {
  const [date, v] = series.at(-1), before = series.slice(0, -1), first = +series[0][0].slice(0, 4);
  const is = plural ? " are " : " is ", its = plural ? "their" : "its";
  const avg = longAverage(series, from), pct = Math.round(Math.abs(v / avg - 1) * 100);
  const off = pct < IN_LINE ? "" : pct + "% " + (v > avg ? "above" : "below") + " " + its + " post-" + from + " average";
  for (const [word, beats] of [["high", (q) => q >= v], ["low", (q) => q <= v]]) {
    const met = [...before].reverse().find(([, q]) => beats(q));
    if (!met) return subject + is + "at a record " + word + (off ? ", " + off : " for the years since " + first);
    const year = +met[0].slice(0, 4);
    if (+date.slice(0, 4) - year >= LONG_SINCE) return subject + is + "the " + word + "est since " + year;
  }
  return subject + is + (off || "in line with " + its + " post-" + from + " average");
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
/* NOM outlook overlays, never additional observations. Every percentage is derived here from the
   source's people count over population at the preceding period end; the raw inputs and matched
   denominator travel with the lane so the chart and its notes cannot present them as published rates. */
export function nomOutlookLanes(population, actual, outlook) {
  if (!outlook || !actual?.dates?.length) return [];
  const last = { date: actual.dates.at(-1), v: actual.line.at(-1)[1] }, overlays = [];
  const lane = (records, o) => {
    const visible = records.filter((r) => r.date >= last.date);
    if (!visible.length) return;
    /* A same-date forecast begins on its own figure, not a duplicate of the observed point. Where its
       first point is later, the connector from the latest actual observation is only a visual bridge. */
    const points = [...(visible[0].date > last.date ? [last] : []), ...visible.map((r) => ({ date: r.date, v: r.sharePct }))];
    overlays.push({ ...o, fc: r4(isoX(visible[0].date)), dash: "4 3", src: o.src, basis: visible, derived: true,
      dates: points.map((r) => r.date), line: points.map((r) => [r4(isoX(r.date)), r4(r.v)]) });
  };
  const a = outlook.abs?.annual;
  if (a && a.date > last.date) {
    const denominatorDate = `${Number(a.date.slice(0, 4)) - 1}${a.date.slice(4)}`;
    const denominatorThousands = population.rows.find((r) => r[0] === denominatorDate)?.[1];
    if (![a.nomPeople, denominatorThousands].every(Number.isFinite)) throw new Error(`ABS leading NOM: no population denominator at ${denominatorDate}`);
    lane([{ ...a, denominatorDate, denominatorThousands, quarterlyNomPeople: outlook.abs.quarterly.nomPeople,
      preliminaryReleaseDate: outlook.abs.quarterly.preliminaryReleaseDate, sharePct: a.nomPeople / 1000 / denominatorThousands * 100 }],
      { id: "nomAbsLeading", name: "ABS leading indicator", abbr: "ABS leading", color: "var(--cy0)", src: outlook.abs.source, fcLabel: "ABS leading indicator, derived" });
  }
  const populationByDate = new Map((outlook.treasury?.population || []).map((r) => [r.date, r.populationThousands]));
  const treasuryRows = (outlook.treasury?.forecasts || []).map((r) => {
    const denominatorDate = `${Number(r.date.slice(0, 4)) - 1}-06-30`, denominatorThousands = populationByDate.get(denominatorDate), populationThousands = populationByDate.get(r.date);
    if (![r.nomPeople, denominatorThousands, populationThousands].every(Number.isFinite)) throw new Error(`Treasury NOM forecast: no matching population for ${r.financialYear}`);
    return { ...r, denominatorDate, denominatorThousands, populationThousands, sharePct: r.nomPeople / 1000 / denominatorThousands * 100 };
  });
  lane(treasuryRows, { id: "nomTreasuryForecast", name: `Treasury ${outlook.treasury.edition} Budget forecast`, abbr: "Budget forecast", color: "var(--cy1)",
    src: outlook.treasury.source, fcLabel: "Budget forecast, derived" });
  for (const L of overlays) if (!L.line.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))) throw new Error(`${L.name}: non-finite derived migration share`);
  return overlays;
}

export function populationData(population, history, outlook = null) {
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
  lanes.push(...nomOutlookLanes(population, lanes.find((L) => L.id === "nom"), outlook));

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
  const leading = lanes.find((L) => L.id === "nomAbsLeading"), treasury = lanes.find((L) => L.id === "nomTreasuryForecast");
  const outlookNote = (leading || treasury) ? " " + [
    leading && `The ABS leading indicator is early ABS modelling, not an official NOM result: ${leading.basis[0].nomPeople.toLocaleString("en-AU")} people over the 12 months to ${monthYear(leading.basis[0].date.slice(0, 7))}. It uses one month of extra data instead of the usual four. Its separate ${leading.basis[0].quarterlyNomPeople.toLocaleString("en-AU")} quarterly-indicator figure is not the annual flow; preliminary NOM is scheduled for ${dayWords(leading.basis[0].preliminaryReleaseDate)}.`,
    treasury && `${outlook.treasury.publication} supplies Treasury’s NOM Budget forecasts, not targets, for financial years ending 30 June.`,
    "Each leading-indicator and Budget percentage here is derived, not published as a rate by its source: annual NOM divided by population at the preceding period end. ABS uses its population as the year began; Treasury uses Table A.2’s matching previous-financial-year-end Australia population. Dashed connectors from the latest observed result are visual bridges only.",
  ].filter(Boolean).join(" ") : "";
  return {
    lanes, sums, outlookNote,
    outlookStops: lanes.filter((L) => L.derived).flatMap((L) => L.line.map((p) => p[0])),
    split: { x: r4(isoX(NOM_RULE.from)), s: "New migration count (+" + NOM_RULE.higher + "%)" },
    avg: r4(longAverage(grown, POP_AVG_FROM)),
    avgFrom: POP_AVG_FROM,
    head: longHead("Population growth", grown, false, POP_AVG_FROM),
    sumHead: totalsHead(end.pop, totals[0].pop, year0),
    note: "Calendar years to 1981, then years to each quarter. The average is of calendar years from " + POP_AVG_FROM + ". Aboriginal and Torres Strait Islander people count from 1961. No totals for 1961 or 1971, when counting changed. "
      + gapNote + " +" + NOM_RULE.higher + "%: new v old migration count, ABS average, late 2003 to September 2006. Earlier years aren’t adjusted." + outlookNote,
    sumNote: "Yearly to 1981, then quarterly. " + sumNote + " Aboriginal and Torres Strait Islander people count from 1961.",
  };
}

/* what's built: the two shares as they stand */
export const mixHead = (flats, publicly) => "Apartments are " + Math.round(flats) + "% of homes approved, and the public sector " + Math.round(publicly) + "% of homes completed";
/* Australia's place among the countries in the newest calendar year that it and at least half of
   them have. The EU is no country, and one without that year is left out. A tie counts for neither
   side */
export function compareHead(lanes, did = "approved") {
  const at = (L, year) => { const i = L.dates.indexOf(year + "-12-31"); return i < 0 ? null : L.line[i][1]; };
  const au = lanes.find((L) => L.id === "au"), others = lanes.filter((L) => L.id !== "au" && L.id !== "eu" && !L.starts);
  const year = au.dates.filter((d) => d.endsWith("-12-31")).map((d) => d.slice(0, 4)).reverse()
    .find((y) => others.filter((L) => at(L, y) != null).length * 2 >= others.length);
  const a = at(au, year), set = others.map((L) => at(L, year)).filter((v) => v != null), n = set.length;
  const below = set.filter((v) => v < a).length, above = set.filter((v) => v > a).length;
  const lead = "In " + year + " Australia " + did + " ";
  /* three or fewer are named */
  if (n <= 3) {
    const named = others.filter((L) => at(L, year) != null);
    const join = (list, word) => list.map((L) => (L.id === "us" ? "the US" : L.name)).reduce((s, name, i) => s + (i ? (i === list.length - 1 ? " " + word + " " : ", ") : "") + name, "");
    const under = named.filter((L) => at(L, year) < a), over = named.filter((L) => at(L, year) > a);
    if (under.length === n) return lead + "more homes per person than " + join(under, "or");
    if (over.length === n) return lead + "fewer homes per person than " + join(over, "or");
    if (under.length && over.length) return lead + "more homes per person than " + join(under, "and") + ", and fewer than " + join(over, "and");
    return lead + "about as many homes per person as " + join(named, "and");
  }
  if (below === n) return lead + "more homes per person than any of the " + n + " other countries here";
  if (above === n) return lead + "fewer homes per person than any of the " + n + " other countries here";
  if (below >= above) return lead + "more homes per person than " + below + " of the " + n + " other countries here";
  return lead + "fewer homes per person than " + above + " of the " + n + " other countries here";
}

/* ---------- new homes beside population growth ---------- */
/* people per household at each census, as the ABS prints it. 1911–1996: Year Book Australia 2001,
   table C4.32 (people in occupied private dwellings over the number of those dwellings). 2001–2021:
   Census QuickStats, to one decimal (2006's gives 2001 beside it). A census is every five years from
   1961: add 2026 when it is out. The chart starts in the 1950s, so only 1954 on is carried */
export const HOUSEHOLD_SIZE = [[1954, "3.55"], [1961, "3.55"], [1966, "3.47"], [1971, "3.31"], [1976, "3.12"], [1981, "2.98"],
  [1986, "2.88"], [1991, "2.80"], [1996, "2.64"], [2001, "2.6"], [2006, "2.6"], [2011, "2.6"], [2016, "2.6"], [2021, "2.5"]];
/* ---------- all homes standing, beside everyone living ---------- */
/* dwellings per 1,000 inhabitants around 2011, around 2018, and in 2022 or the latest year before it:
   OECD Affordable Housing Database, indicator HM1.1, table HM1.1.A1 (the April 2024 edition), as
   filed there. The 33 OECD members with a figure for all three, so the median doesn't move as
   countries come and go (Greece, Japan and Korea lack one; Israel and Mexico aren't in the table).
   "UK (England)" is England alone. The years of reference run 2010 to 2017 in the first column and 2019 to
   2022 in the last. Replace the whole table with a new edition's */
export const OECD_STOCK_YEARS = [2011, 2018, 2022];
export const OECD_STOCK = [
  ["Australia", 403.0, 411.1, 420.0],
  ["Austria", 529.5, 538.1, 558.1],
  ["Belgium", 437.5, 451.9, 484.7],
  ["Canada", 424.3, 426.8, 426.0],
  ["Chile", 323.6, 352.2, 336.1],
  ["Colombia", 289.5, 348.4, 369.4],
  ["Costa Rica", 279.6, 307.8, 330.4],
  ["Czechia", 453.2, 473.3, 508.5],
  ["Denmark", 487.0, 500.9, 507.6],
  ["Estonia", 495.5, 531.7, 538.1],
  ["Finland", 523.5, 545.1, 573.6],
  ["France", 517.3, 541.2, 591.0],
  ["Germany", 505.1, 509.4, 517.9],
  ["Hungary", 442.6, 455.8, 470.6],
  ["Iceland", 411.4, 398.6, 398.8],
  ["Ireland", 436.0, 422.7, 416.6],
  ["Italy", 556.9, 586.0, 598.3],
  ["Latvia", 485.6, 549.6, 564.6],
  ["Lithuania", 436.8, 525.6, 530.8],
  ["Luxembourg", 401.2, 391.9, 387.6],
  ["Netherlands", 440.9, 449.2, 454.4],
  ["New Zealand", 395.2, 384.5, 396.1],
  ["Norway", 445.2, 485.9, 493.7],
  ["Poland", 349.7, 380.5, 402.5],
  ["Portugal", 554.1, 574.9, 573.7],
  ["Slovak Republic", 369.5, 369.6, 410.8],
  ["Slovenia", 411.5, 411.7, 410.2],
  ["Spain", 539.2, 562.5, 563.1],
  ["Sweden", 460.7, 484.0, 491.9],
  ["Switzerland", 523.5, 528.8, 534.2],
  ["Türkiye", 395.7, 464.5, 477.7],
  ["UK (England)", 430.0, 432.6, 440.9],
  ["United States", 425.0, 422.6, 428.1],
];
/* the same indicator around 1990, 2000 and 2010, from its 2017 edition, table HM1.1.1b "Total
   housing stock in OECD and EU countries, selected years", as printed (the 2017 file, in the web
   archive's copy of www.oecd.org/els/family/HM1-1-Housing-stock-and-construction.xlsx taken
   1 September 2017; later editions keep it only as a hidden sheet): [country, 1990, 2000, 2010].
   The countries of the table above with all three. The United Kingdom is left out: that edition has
   the whole of it and the later one England alone. The years of reference run 1988 (Poland) to 1996
   (Canada) in the first column, 2000 to 2002 in the second and 2010 to 2013 in the third. The
   third isn't drawn: it shows how far apart the two editions are where they meet.
   Nothing earlier is filed. No edition of the indicator goes back before 1988. The OECD's
   ECO/WKP(2011)5, figure 3, has about 1980 for many countries, but only as bars with no table, and
   at its other end (2005) 5 of the 19 countries it shares with the 2017 table are over 5% from it */
export const OECD_STOCK_EARLY_YEARS = [1990, 2000];
export const OECD_STOCK_EARLY = [
  ["Australia", 376.8, 407.0, 411.2],
  ["Austria", 440.0, 481.6, 529.7],
  ["Canada", 370.1, 407.1, 427.9],
  ["Chile", 248.8, 281.0, 280.2],
  ["Czechia", 393.4, 425.3, 453.6],
  ["Denmark", 437.3, 453.0, 462.7],
  ["Estonia", 353.3, 414.1, 494.7],
  ["Finland", 441.0, 486.7, 530.6],
  ["France", 473.8, 506.2, 533.5],
  ["Hungary", 371.4, 398.5, 441.4],
  ["Ireland", 335.3, 372.2, 439.8],
  ["Italy", 441.1, 479.1, 525.7],
  ["Lithuania", 310.0, 372.8, 436.8],
  ["Luxembourg", 376.4, 389.7, 406.3],
  ["Netherlands", 392.6, 420.4, 439.8],
  ["New Zealand", 338.8, 353.3, 338.9],
  ["Norway", 413.7, 435.6, 436.6],
  ["Poland", 293.6, 327.4, 350.3],
  ["Portugal", 415.7, 485.9, 554.2],
  ["Sweden", 474.4, 482.2, 484.9],
  ["Switzerland", 475.5, 498.2, 526.8],
  ["United States", 412.1, 412.9, 416.1],
];
const median = (set) => { const v = [...set].sort((a, b) => a - b), m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
/* one set of countries along the whole line: those with every year */
export const oecdPanel = () => {
  const early = new Map(OECD_STOCK_EARLY.map((r) => [r[0], r]));
  return OECD_STOCK.filter((r) => early.has(r[0])).map((r) => ({ name: r[0], early: early.get(r[0]).slice(1), late: r.slice(1) }));
};
export const oecdMedians = () => {
  const set = oecdPanel();
  return [...OECD_STOCK_EARLY_YEARS.map((year, i) => [year, median(set.map((c) => c.early[i]))]),
    ...OECD_STOCK_YEARS.map((year, i) => [year, median(set.map((c) => c.late[i]))])];
};
/* where the two editions meet: each one's median of those countries around 2010-11, and how far the
   named countries' earlier figure is under the later */
export const oecdJoin = (names) => {
  const set = oecdPanel(), under = (c) => (1 - c.early[2] / c.late[0]) * 100;
  return { was: median(set.map((c) => c.early[2])), now: median(set.map((c) => c.late[0])), under: names.map((n) => under(set.find((c) => c.name === n))) };
};

/* census counts of every private dwelling, occupied and unoccupied, 1911 to 1961, from Year Book
   Australia 1964, chapter XI, "Dwellings: Australia, censuses": [year, occupied private,
   unoccupied, residents counted with them where the chapter prints it]. They leave out dwellings
   occupied solely by "full-blood Aboriginals", as the population then did. Not drawn: the note says
   how far each figure moved from the first to the last */
export const CENSUS_DWELLINGS = [
  [1911, 894389, 33473], [1921, 1107010, 51163], [1933, 1509671, 68772], [1947, 1873623, 47041],
  [1954, 2343421, 112594, 8986530], [1961, 2781945, 194114, 10508186],
];
/* every private dwelling, empty ones included, at each census from 1961: [census date, dwellings].
   What the estimate before the quarterly count is fixed to.
   1961 to 1986: Year Book Australia 1989, chapter 20, "Dwellings: Australia: census years",
   occupied private + unoccupied. 1986 adds its 77,094 occupied caravans in caravan parks, which it
   lists apart and which are private dwellings from 1991 (before 1986 each park was one non-private
   dwelling, and they can't be had).
   1991: Australian Social Trends 1994 (ABS 4102.0), "Numbers and types of private dwellings", in
   thousands as printed; its caravans are in (ABS census working paper 95/1).
   1996 to 2021: census QuickStats, Australia, "All private dwellings" (including unoccupied; 1996
   is printed beside 2001's). Add 2026 when it is out */
export const CARAVANS_1986 = 77094;
export const CENSUS_ALL_DWELLINGS = [
  ["1961-06-30", 2781945 + 194114], ["1966-06-30", 3155340 + 263873], ["1971-06-30", 3670553 + 339057],
  ["1976-06-30", 4140521 + 431200], ["1981-06-30", 4668909 + 469742], ["1986-06-30", 5187422 + CARAVANS_1986 + 543539],
  ["1991-08-06", 6450000], ["1996-08-06", 7175237], ["2001-08-07", 7790079], ["2006-08-08", 8426559],
  ["2011-08-09", 9117033], ["2016-08-09", 9901496], ["2021-08-10", 10852208],
];
/* homes completed, added up, read at any date: a quarter's homes spread evenly over it */
function completedTo(completed) {
  let run = 0;
  const set = completed.map(([d, n], i) => [Date.parse(d), (run += i ? n : 0)]);
  return (date) => {
    const t = Date.parse(date), i = set.findIndex((p) => p[0] >= t);
    if (i < 1) { if (i === 0 && set[0][0] === t) return 0; throw new Error("economy housing: no completions at " + date); }
    const [a, x] = set[i - 1], [b, y] = set[i];
    return x + (y - x) * (t - a) / (b - a);
  };
}
/* between two censuses, [date, count], the homes are added as they were completed: whatever the
   censuses differ by, shared out in step with completions */
const between = (done, [a, x], [b, y], date) => x + (y - x) * (done(date) - done(a)) / (done(b) - done(a));
/* how far out that is: each census in turn left out and read from the two beside it, as a % of its
   own count. Those two are about ten years apart, twice the gap the estimate itself has to fill */
export function estimateMiss(completed, censuses = CENSUS_ALL_DWELLINGS) {
  const done = completedTo(completed);
  const misses = censuses.slice(1, -1).map(([d, n], i) => Math.abs(between(done, censuses[i], censuses[i + 2], d) / n - 1) * 100);
  return { mean: misses.reduce((s, v) => s + v, 0) / misses.length, worst: Math.max(...misses), n: misses.length };
}
/* dwellings at any date before the quarterly count, on that count's footing: the censuses count a
   little higher than the ABS's series, so all are scaled by what makes the two meet at its first
   quarter */
export function dwellingEstimate(population) {
  const done = completedTo(population.completed), c = CENSUS_ALL_DWELLINGS;
  const censusBasis = (date) => {
    const i = Math.max(1, c.findIndex((q) => q[0] >= date));
    return between(done, c[i - 1], c[i], date);
  };
  const [joinDate, joinK] = population.stock[0], scale = joinK * 1000 / censusBasis(joinDate);
  /* 1.5% under at the join when built: far from that, one of the two isn't what it was */
  if (!(scale > 0.97 && scale < 1.02)) throw new Error("economy housing: the censuses and the ABS dwelling count no longer meet (" + scale.toFixed(4) + ")");
  return { at: (date) => censusBasis(date) * scale, scale, join: joinDate };
}
/* the step in the resident population in 1971, when the count of people present gave way to the
   estimated resident population: the year's change that births, deaths and migration don't make */
export function populationStep(history) {
  const row = (y) => history.rows.find((r) => r[0] === y);
  const was = row(1970), [, pop, births, deaths, migration] = row(1971);
  return (pop - was[1] - (births - deaths + migration)) / was[1] * 100;
}
/* [[date, homes per 1,000 residents, residents per home]] for each run: the censuses to 1961, the
   estimate to the quarterly count's first quarter (calendar years to 1980, then quarters, as the
   population is counted), and the count itself. A census year without its printed count takes the
   mid-year population, halfway between the year ends either side */
export function standing(population, history) {
  const yearEnd = new Map(history.rows.map((r) => [r[0], r[1]]));
  const both = (date, homes, people) => [date, homes / people * 1000, people / homes];
  const census = CENSUS_DWELLINGS.map(([y, occupied, empty, counted]) => both(y + "-06-30", occupied + empty, counted || (yearEnd.get(y - 1) + yearEnd.get(y)) / 2));
  const residents = new Map(population.rows.map((r) => [r[0], r[1]]));
  const quarters = population.stock.filter(([d]) => residents.has(d)).map(([d, n]) => both(d, n, residents.get(d)));
  const homes = dwellingEstimate(population), from = +CENSUS_ALL_DWELLINGS[0][0].slice(0, 4), byQuarter = population.rows[0][0];
  const years = history.rows.filter(([y]) => y >= from && y + "-12-31" < byQuarter).map(([y, pop]) => both(y + "-12-31", homes.at(y + "-12-31"), pop));
  const recent = population.rows.filter(([d]) => d <= homes.join).map(([d, pop]) => both(d, homes.at(d) / 1000, pop));
  return { census, quarters, estimate: [...years, ...recent], scale: homes.scale };
}
const monthOf = (iso) => MONF[+iso.slice(5, 7) - 1] + " " + iso.slice(0, 4);
/* the latest count beside where the chart begins. That first figure is the estimate's, so it is
   said round, and within 2% of the latest is the same: the estimate and the 1971 step are each
   about that rough */
export function standingHead(estimate, quarters, key) {
  const [first, now] = [estimate[0], quarters.at(-1)];
  const i = key === "person" ? 1 : 2, say = (v) => (key === "person" ? String(Math.round(v)) : v.toFixed(2));
  const about = (v) => (key === "person" ? String(Math.round(v / 10) * 10) : v.toFixed(1));
  const lead = key === "person" ? "There were " + say(now[i]) + " homes for every 1,000 residents in " + monthOf(now[0])
    : "There were " + say(now[i]) + " residents for every home in " + monthOf(now[0]);
  const year = first[0].slice(0, 4);
  return Math.abs(now[i] / first[i] - 1) < 0.02 ? lead + ", about the same as in " + year
    : lead + (now[i] > first[i] ? ", up from about " : ", down from about ") + about(first[i]) + " in " + year;
}
export function standingData(population, history) {
  const { census, quarters, estimate, scale } = standing(population, history);
  const miss = estimateMiss(population.completed), step = Math.round(populationStep(history));
  const lowered = (Math.abs(1 - scale) * 100).toFixed(1);
  const views = {};
  for (const [key, i] of [["person", 1], ["ratio", 2]]) {
    const say = (v) => (key === "person" ? String(Math.round(v)) : v.toFixed(2));
    const lane = (set, o) => ({ ...o, line: set.map((r) => [r4(isoX(r[0])), r4(r[i])]), dates: set.map((r) => r[0]) });
    /* homes per 1,000 beside the OECD's middle country; it prints no residents per home */
    const med = oecdMedians(), au = oecdPanel().find((c) => c.name === "Australia"), auOecd = [...au.early.slice(0, 2), ...au.late];
    const meet = oecdJoin(["New Zealand", "Chile"]);
    const oecdLane = { id: "oecdStock", name: "OECD median", abbr: "OECD", color: "var(--bt)", dash: "4 3", everyPrint: true, points: true,
      line: med.map(([y, v]) => [r4(isoX(y + "-06-30")), r2(v)]), dates: med.map(([y]) => y + "-06-30") };
    views[key] = {
      lanes: [
        lane(quarters, { id: "stockQuarters", name: "Australia", abbr: "Australia", color: "var(--kb)" }),
        /* noEnd: it stops in 2011, so no figure of its own stands at the chart's right-hand edge */
        lane(estimate, { id: "stockEstimate", name: "Estimate", abbr: "Estimate", color: "var(--kb)", dash: "2 3", noEnd: true }),
        ...(key === "person" ? [oecdLane] : []),
      ],
      split: { x: r4(isoX("1971-06-30")), s: "New population count" },
      head: standingHead(estimate, quarters, key),
      note: (key === "person" ? "Every home standing for each 1,000 residents, empty ones included." : "Everyone living here for each home standing, empty ones included.")
        + " Australia: the ABS’s residential dwellings, quarterly from " + monthOf(quarters[0][0]) + ", over its population."
        + " Estimate: our own figure for before then, not the ABS’s. It starts from every private dwelling counted at each census from " + CENSUS_ALL_DWELLINGS[0][0].slice(0, 4) + ", fills the years between in step with the homes completed, and lowers them all by " + lowered + "% to meet the ABS’s count."
        + " Tested by leaving out a census and working it out from the two beside it, it was " + f1(miss.mean) + "% out on average and " + f1(miss.worst) + "% at most."
        + " Before 1971 the population counts the people present, which came out about " + step + "% lower than the count that replaced it, so " + (key === "person" ? "homes per 1,000 residents read about that much high" : "residents per home read about that much low") + " there."
        + " Before 1986 the census didn’t count caravans in caravan parks as homes (" + f1(CARAVANS_1986 / CENSUS_ALL_DWELLINGS[5][1] * 100) + "% of homes that year)."
        + " Further back, on the censuses’ own counts, " + (key === "person" ? "homes per 1,000 residents rose" : "residents per home fell") + " from " + say(census[0][i]) + " in " + CENSUS_DWELLINGS[0][0]
        + " to " + say(census.at(-1)[i]) + " in " + CENSUS_DWELLINGS.at(-1)[0] + " (Aboriginal people weren’t then counted, nor their dwellings)."
        + " Census counts: Year Book Australia 1964 and 1989, Australian Social Trends 1994 and census QuickStats (ABS)."
        + (key === "ratio" ? " This isn’t household size, which counts only homes lived in."
          : " OECD median: the middle of the same " + oecdPanel().length + " OECD countries with a figure around " + med.slice(0, -1).map((m) => m[0]).join(", ") + " and in " + med.at(-1)[0]
            + " or the latest year before it (OECD Affordable Housing Database). A country’s own year can be up to six years off (Canada’s first is for 1996)."
            + " The figures for around " + med[0][0] + " and " + med[1][0] + " are from the database’s 2017 edition, the rest from its 2024 one: around 2010 and 2011, where they meet, the two put these countries’ median at "
            + Math.round(meet.was) + " and " + Math.round(meet.now) + ", though the earlier one has New Zealand " + Math.round(meet.under[0]) + "% and Chile " + Math.round(meet.under[1]) + "% lower."
            + " On the OECD’s figures Australia had " + auOecd.map((v) => Math.round(v)).join(", ").replace(/, (\d+)$/, " and $1") + " in those years; its " + OECD_STOCK_EARLY_YEARS.join(" and ") + " figures are on census counts, which run a little higher. Countries don’t count homes alike."),
    };
  }
  return views;
}

/* ---------- all homes: what the census counts ---------- */
/* occupied private dwellings at each census: [year, all, structure not stated, flats and apartments,
   tenure not stated, rented from a state or territory housing authority, rented from a community
   housing provider (before 2021, "housing co-operative, community or church group")]. ABS data API,
   Time Series Profile table T18, Australia: 2001 and 2006 from the 2011 profile (ABS_CENSUS2011_T18),
   2011 to 2021 from the 2021 profile (C21_T18_SA2), whose 2021 figures are those of the ABS's 2021
   Housing data summary, table 3. The two profiles don't count alike: CENSUS_2011_OLD is 2011 as the
   older one has it. Add 2026 when it is out */
export const CENSUS_HOMES = [
  [2001, 7072202, 55304, 923139, 334803, 318292, 45250],
  [2006, 7596179, 4589, 1076312, 540047, 306698, 51166],
  [2011, 8093380, 9828, 1145142, 495327, 295301, 46526],
  [2016, 8774110, 44533, 1194799, 680973, 283098, 46132],
  [2021, 9808428, 33889, 1418893, 530212, 277534, 74608],
];
export const CENSUS_2011_OLD = [2011, 8182565, 10226, 1167246, 495322, 317266, 52445];
/* flats among dwellings whose structure was stated; social housing among those whose tenure was */
export const censusShares = ([year, all, noStructure, flats, noTenure, publicly, community]) =>
  ({ year, flats: flats / (all - noStructure) * 100, social: (publicly + community) / (all - noTenure) * 100 });
export const stockHead = (now) => "At the " + now.year + " census social housing was " + f1(now.social) + "% of homes, and flats and apartments " + f1(now.flats) + "%";
export function stockData() {
  const set = CENSUS_HOMES.map(censusShares), now = set.at(-1);
  const was = censusShares(CENSUS_HOMES[2]), old = censusShares(CENSUS_2011_OLD);
  const lane = (key) => ({ line: set.map((q) => [r4(isoX(q.year + "-08-09")), r2(q[key])]), dates: set.map((q) => q.year + "-08-09") });
  return {
    lanes: [
      { id: "stockFlats", name: "Flats and apartments", abbr: "Apartments", color: "var(--on)", everyPrint: true, ...lane("flats") },
      { id: "stockSocial", name: "Social housing", abbr: "Social", color: "var(--pub)", everyPrint: true, ...lane("social") },
    ],
    /* between 2006 and 2011, where the count changes */
    split: { x: r4(isoX("2009-01-01")), s: "New count" },
    head: stockHead(now),
    note: "Occupied private homes at each census, " + set[0].year + " to " + now.year + " (ABS), joined up between them; empty homes aren’t in. Social housing: homes rented from a state or territory housing authority or a community housing provider, as a % of homes whose tenure was stated. Flats and apartments: not townhouses, as a % of homes whose type was stated. 2001 and 2006 come from an older table which, for 2011, put social housing "
      + f1(old.social - was.social) + " points higher and flats " + f1(old.flats - was.flats) + " points higher; they aren’t adjusted. The 2026 census figures aren’t out yet.",
  };
}

export function housingData(population, history, peers) {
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
  /* census: a thin unbroken line with a ring at each census (the template's), so it is neither a
     dotted event rule nor the dashed average, and shows which years were counted */
  const household = { id: "household", name: "People per household", abbr: "Household", color: "var(--ink2)", census: true,
    ...line(HOUSEHOLD_SIZE.map(([y, v]) => [y + "-06-30", +v])), said: HOUSEHOLD_SIZE.map(([, v]) => v) };
  /* what's built: apartments among all the homes approved in the same year; and homes built for the
     public sector among all completed. The ABS has no social or non-market count, and the public
     sector is its nearest. Total less private (see population.mjs) */
  const approvedIn = new Map(ok), completedIn = new Map(done);
  const flats = yearly(population.apartments).map(([d, n]) => [d, n / approvedIn.get(d) * 100]);
  const publicly = yearly(population.privateCompleted).filter(([d]) => completedIn.has(d)).map(([d, n]) => [d, (completedIn.get(d) - n) / completedIn.get(d) * 100]);
  const mix = [
    { id: "apartments", name: "Apartments", abbr: "Apartments", color: "var(--on)", ...line(flats) },
    { id: "publicBuilt", name: "Public sector", abbr: "Public", color: "var(--pub)", ...line(publicly) },
  ];
  /* the comparison: homes approved, the one stage all three countries count (homes-peers.mjs). New
     Zealand's and the United States' years are taken on the same dates as Australia's */
  const onDates = (rows) => rows.filter(([d]) => d > handover || d.slice(5) === "12-31");
  const abroad = { nz: onDates(peers.nz), us: onDates(peers.us.map((r) => [r[0], r[1] / r[2] * 1000])) };
  /* every country on one chart, grey until the reader colours it (the template's LIT). Europe's are
     calendar years, flagged so a reading between two is never made up */
  const europe = Object.entries(EUROPE).filter(([g]) => (peers.eu[g] || []).length)
    .map(([g, name]) => ({ id: g === "EU27_2020" ? "eu" : g.toLowerCase(), name, abbr: g === "EU27_2020" ? "EU" : name, annual: true,
      ...line(peers.eu[g].map((r) => [r[0], euPer1000(r)])) }));
  const perHead = (rows) => onDates(rows.map((r) => [r[0], r[1] / r[2] * 1000]));
  const compare = [
    { id: "au", name: "Australia", abbr: "Australia", ...line(capOk) },
    { id: "nz", name: "New Zealand", abbr: "NZ", ...line(abroad.nz) },
    { id: "us", name: "United States", abbr: "US", ...line(abroad.us) },
    /* homes begun: Canada's approvals don't run back unbroken, so its starts stand beside the
       others', marked, and stay out of the head's count */
    { id: "ca", name: "Canada (starts)", abbr: "Canada starts", starts: true, ...line(perHead(peers.caStarts)) },
    ...europe,
  ];
  const compareDone = [
    { id: "au", name: "Australia", abbr: "Australia", ...line(capDone) },
    { id: "us", name: "United States", abbr: "US", ...line(perHead(peers.usDone)) },
    { id: "ca", name: "Canada", abbr: "Canada", ...line(perHead(peers.caCompleted)) },
    { id: "eng", name: "England", abbr: "England", annual: true, ...line(peers.england.map((r) => [r[0], r[1] / r[2] * 1000])) },
  ];
  const basis = "New building only; demolitions aren’t taken off.";
  const broken = " 1961 and 1971 have no population growth, as the counting changed.";
  const yearsNote = "Calendar years to 1981, then years to each quarter. ";
  return {
    person: lanes(capDone, capOk, ["capCompleted", "capApproved"], ["Completed", "Approved"]),
    counts,
    mix,
    stock: stockData(),
    standing: standingData(population, history),
    compare,
    compareDone,
    ratio: [...lanes(perDone, perOk, ["perCompleted", "perApproved"], ["Per home completed", "Per home approved"]), household],
    avg: { person: r4(longAverage(capDone)), counts: r4(longAverage(inK(done))), ratio: r4(longAverage(perDone)) },
    head: {
      person: longHead("Home completions per person", capDone, true),
      counts: longHead("Home completions", done, true),
      ratio: longHead("People added per new home", perDone, true),
      mix: mixHead(flats.at(-1)[1], publicly.at(-1)[1]),
      compare: compareHead(compare),
      compareDone: compareHead(compareDone, "completed"),
    },
    note: {
      mix: yearsNote + "Apartments: flats, units and apartments, not townhouses, as a % of all homes approved, from the year to "
        + monthYear(flats[0][0].slice(0, 7)) + ". They are counted at approval because the ABS completions series used here doesn’t separate them."
        + " Public sector: homes built for government owners, as a % of all homes completed, from " + publicly[0][0].slice(0, 4)
        + ". It isn’t a count of social or non-market housing, which the ABS series don’t give: homes built for community housing providers and other non-profits count as private, and public homes need not be social housing.",
      compareDone: yearsNote + "Homes completed in a year for every 1,000 residents. Australia: new building only (ABS)."
        + " United States: new privately owned homes (Census Bureau, via FRED), from " + peers.usDone[0][0].slice(0, 4)
        + ". Canada: all areas (CMHC, Statistics Canada), from " + peers.caCompleted[0][0].slice(0, 4) + " to " + peers.caCompleted.at(-1)[0].slice(0, 4)
        + ", the last year in that table. England: new-build homes only, in calendar years, from " + peers.england[0][0].slice(0, 4)
        + "; it is one part of the United Kingdom. There is no completions figure here for New Zealand or the other European countries. Countries don’t count alike, so small gaps mean little.",
      compare: yearsNote + "Australia: homes approved in new building work (ABS)."
        + " New Zealand: homes consented, including those converted from non-residential buildings (Stats NZ’s own rate per resident), from " + abroad.nz[0][0].slice(0, 4)
        + ". United States: new privately owned homes permitted (Census Bureau, via FRED), without public housing, manufactured homes or homes made inside existing buildings, from "
        + abroad.us[0][0].slice(0, 4)
        + ". Canada: homes started, not approved (CMHC, Statistics Canada), from " + peers.caStarts[0][0].slice(0, 4)
        + "; it is left out of the headline’s count"
        + ". Europe: homes permitted in calendar years (Eurostat), without residences for communities, over the population as the next year began, from "
        + europe[0].dates[0].slice(0, 4) + "; the United Kingdom stops at " + europe.find((L) => L.id === "uk").dates.at(-1).slice(0, 4)
        + ", and the European Union is its 27 members together. Countries don’t count alike, so small gaps mean little. The scale fits the coloured lines. Not every approved home is built.",
      person: yearsNote + "Homes in a year for every 1,000 residents at its end. The average is of completions. " + basis,
      counts: yearsNote + "The average is of completions. " + basis + broken + " Not every approved home is built.",
      ratio: "People added over a year divided by the same year’s homes. The average is per home completed. " + basis + broken
        + " The ringed line is the average household (people in occupied private homes): a ring at each census, joined up between them, and from 2001 the ABS figure used has one decimal. It ends at the " + HOUSEHOLD_SIZE.at(-1)[0] + " census."
        + " Where Per home completed is above it, that year’s completed homes were too few to house the people added at that household size; taking off demolitions would only widen the gap."
        + " Being below it doesn’t show there were enough homes: household size itself can depend on how much housing there is.",
    },
  };
}

/* ---------- house prices ---------- */
const QUARTER = { "03": "March", "06": "June", "09": "September", 12: "December" };
const theQuarter = (iso) => "the " + QUARTER[iso.slice(5, 7)] + " quarter of " + iso.slice(0, 4);
/* the ratio against its own average: the OECD's base year means nothing to a reader */
export function incomesHead(series) {
  const [date, v] = series.at(-1), first = series[0][0].slice(0, 4), max = Math.max(...series.map((r) => r[1])), pct = Math.round(Math.abs(v - 100));
  const off = pct < IN_LINE ? "in line with their average since " + first : pct + "% " + (v > 100 ? "higher" : "lower") + " against incomes than their average since " + first;
  const top = v >= max ? ", a record high" : "";
  return "Australian house prices are " + off + top;
}
/* how many times over, and the distance from the record */
export function realHead(series) {
  const [date, v] = series.at(-1), [first, base] = series[0];
  const times = v / base, said = (times >= 2 ? times.toFixed(1) + " times" : Math.round((times - 1) * 100) + "% above") + " their " + first.slice(0, 4) + " level";
  const peak = series.reduce((m, r) => (r[1] > m[1] ? r : m));
  const below = (1 - v / peak[1]) * 100;
  const where = peak[0] === date ? "a record high" : below < 1 ? "just off the record set in " + theQuarter(peak[0])
    : Math.round(below) + "% below the record set in " + theQuarter(peak[0]);
  return "After inflation, Australian house prices are " + said + ", " + where;
}
/* Australia's rise since COMPARE_SINCE among the economies with that quarter and one within a year
   of Australia's latest, each to its own latest. The euro area is no country */
export const COMPARE_SINCE = "2000-03-31";
export function pricesAbroadHead(real) {
  const au = real.AU, newest = au.at(-1)[0];
  const rise = (s) => { const base = s.find((r) => r[0] === COMPARE_SINCE); return base && s.at(-1)[0] > +newest.slice(0, 4) - 1 + newest.slice(4) ? s.at(-1)[1] / base[1] : null; };
  const a = rise(au), others = Object.entries(real).filter(([k]) => k !== "AU" && k !== "XM").map(([, s]) => rise(s)).filter((v) => v != null);
  const n = others.length, below = others.filter((v) => v < a).length;
  const year = COMPARE_SINCE.slice(0, 4);
  return below * 2 >= n ? "Since " + year + " real house prices have risen more in Australia than in " + below + " of " + n + " other countries"
    : "Since " + year + " real house prices have risen less in Australia than in " + (n - below) + " of " + n + " other countries";
}
export function priceData(prices) {
  /* the OECD's ratio, absent until it has once been read: the chart then opens on prices */
  const raw = prices.incomes ? rowsOf(prices.incomes) : null, mean = raw && raw.reduce((s, r) => s + r[1], 0) / raw.length;
  const incomes = raw && raw.map(([d, v]) => [d, v / mean * 100]);
  const real = Object.fromEntries(Object.entries(prices.real).map(([k, s]) => [k, rowsOf(s)]));
  /* Australia from its first quarter at 100 */
  const au = real.AU.map(([d, v]) => [d, v / real.AU[0][1] * 100]);
  const lane = (set) => ({ line: set.map(([d, v]) => [r4(isoX(d)), r2(v)]), dates: set.map(([d]) => d) });
  const first = au[0][0].slice(0, 4);
  return {
    first: incomes ? "incomes" : "real",
    incomes: incomes && [{ id: "au", name: "Prices to incomes", abbr: "Australia", color: "var(--kb)", ...lane(incomes) }],
    real: [{ id: "au", name: "Real house prices", abbr: "Australia", color: "var(--kb)", ...lane(au) }],
    /* sent as printed, a first quarter and a value a quarter: the page makes the lines, and puts each
       window's countries on one starting point. 61 of them spelt out would double the page */
    countries: Object.entries(prices.real).map(([k, s]) => ({ id: k === "XM" ? "ea" : k.toLowerCase(), name: AREAS[k],
      abbr: k === "US" ? "US" : k === "GB" ? "UK" : k === "NZ" ? "NZ" : AREAS[k], from: s.from, v: s.v })),
    head: { incomes: incomes && incomesHead(incomes), real: realHead(au), countries: pricesAbroadHead(real) },
    note: {
      incomes: incomes && "House prices over disposable income per person, quarterly (OECD), set so that its average since " + first
        + " is 100. It says whether prices have outrun incomes, not what a loan costs: interest rates, deposits and repayments aren’t in it.",
      real: "House prices less consumer price inflation, quarterly (Bank for International Settlements), set so that the first quarter of " + first + " is 100.",
      countries: "House prices less consumer price inflation, quarterly (Bank for International Settlements). Every line starts at 100 in the first quarter shown, so it reads how far prices have moved since, never whether homes cost more in one country than another. A country whose figures begin later, or have stopped by then, isn’t drawn: a shorter window brings in more. Countries don’t measure house prices alike. The headline compares rises since "
        + COMPARE_SINCE.slice(0, 4) + " whatever the window.",
    },
  };
}

/* ---------- tax ---------- */
/* The tax chart (data/tax-burden.json, tax-burden.mjs), the OECD's and the ABS's:
   - Share of GDP: all tax collected by every level of government, social security contributions
     included, over GDP (Revenue Statistics). Australia's beside the OECD's unweighted average.
   - What's taxed: the same total split by kind (Australia has no social security contributions in
     these counts: compulsory super is saved, not taxed).
   - A worker's tax: the average tax wedge (Taxing Wages), income tax and both sides' social security
     contributions less cash benefits, as a % of what the employer pays, for a single worker on the
     average wage with no children.
   - Other countries: each of the first two, every member country, grey until the reader colours it.
   - By government: the ABS's own count (Taxation Revenue, Australia), all levels and the
     Commonwealth, states and local government each, a year past the OECD's. The ABS's all-levels
     line is also drawn beside the OECD's on Share of GDP, as a line of its own, never joined to it.
   A year is the OECD's label and a point is drawn at its 1 July. For Australia the OECD's year is the
   financial year that starts then (its 2023 is 2023–24, which the ABS's figure confirms), so
   Australia's lines are named as financial years (fy); the other countries' keep the OECD's labels.
   Heads: Australia v the OECD average in the newest year both have, and its place among the countries
   that have it; a gap under TAX_GAP points is "about" the same, not above or below. */
export const TAX_GAP = 1;
const TAX_COUNTRY = { NZL: "NZ", USA: "US", GBR: "UK" };
const taxLane = (s, o) => ({ ...o, annual: true, ...lane(yearsOfTax(s).map(([y, v]) => ({ date: y + "-07-01", v })), {}) });
const yearsOfTax = (s) => s.v.map((v, i) => [s.from + i, v]);
const at = (s, y) => (y >= s.from && y < s.from + s.v.length ? s.v[y - s.from] : null);
const newestOf = (s) => s.from + s.v.length - 1;
/* the newest year Australia and the OECD average both have */
const commonYear = (a, b) => Math.min(newestOf(a), newestOf(b));
export function taxVsAverage(au, avg, what, where) {
  const y = commonYear(au, avg), a = at(au, y), o = at(avg, y), gap = r1(Math.abs(a - o));
  const rel = gap < TAX_GAP ? "about the same as" : f1(gap) + " points " + (a < o ? "below" : "above");
  return what(f1(a), y) + ", " + rel + " the OECD average of " + f1(o) + "%" + (where === "" ? " for " + y : where ? " " + where : "");
}
/* the OECD's year for Australia → its financial year: 2023 → "2023–24" */
export const fyOf = (y) => y + "–" + String(y + 1).slice(2);
export const taxShareHead = (au, avg) => taxVsAverage(au, avg, (v, y) => "Tax was " + v + "% of Australia’s GDP in " + fyOf(y), "");
/* the ABS's newest year: all governments, and the federal government alone */
export function taxLevelsHead(abs) {
  const y = newestOf(abs.all), f = at(abs.federal, y);
  return "In " + fyOf(y) + " tax was " + f1(at(abs.all, y)) + "% of GDP across all governments" + (f == null ? "" : ", and " + f1(f) + "% for the federal government alone");
}
export const taxWedgeHead = (au, avg) => taxVsAverage(au, avg, (v, y) => "In " + y + " tax took " + v + "% of the labour cost of a single Australian on the average wage", "");
/* each kind's share of the total, the two biggest named */
export function taxKindsHead(kinds, share) {
  const y = newestOf(share), tot = at(share, y), part = (k) => at(kinds[k], y) / tot * 100;
  const names = { income: "income and profits", goods: "goods and services", property: "property", payroll: "payroll" };
  const top = Object.keys(names).sort((p, q) => part(q) - part(p));
  return "In " + fyOf(y) + " taxes on " + names[top[0]] + " raised " + Math.round(part(top[0])) + "% of Australia’s tax, and on " + names[top[1]] + " " + Math.round(part(top[1])) + "%";
}
/* Australia's place among the countries with the newest year it and half of them share: the side
   most are on, a tie counted for neither. said(bigger, n, total, year) writes it */
export function taxAbroadHead(all, said) {
  const au = all.AUS, others = Object.entries(all).filter(([k]) => k !== "AUS" && k !== "OECD_REP").map(([, s]) => s);
  const y = [...Array(newestOf(au) - au.from + 1).keys()].map((i) => newestOf(au) - i).find((yr) => others.filter((s) => at(s, yr) != null).length * 2 >= others.length);
  const a = at(au, y), set = others.map((s) => at(s, y)).filter((v) => v != null), n = set.length;
  const below = set.filter((v) => v < a).length, above = set.filter((v) => v > a).length;
  if (below === n) return said("the largest", null, n + 1, y, true);
  if (above === n) return said("the smallest", null, n + 1, y, true);
  return below > above ? said("larger", below, n, y) : said("smaller", above, n, y);
}
export const taxShareAbroadHead = (all) => taxAbroadHead(all, (w, k, n, y, edge) => edge
  ? "In " + y + " Australia’s tax was " + w + " share of GDP among the " + n + " OECD countries here"
  : "In " + y + " Australia’s tax was a " + w + " share of GDP than in " + k + " of " + n + " other OECD countries");
export const taxWedgeAbroadHead = (all) => taxAbroadHead(all, (w, k, n, y, edge) => edge
  ? "In " + y + " a single average worker’s tax wedge was " + w + " among the " + n + " OECD countries here, Australia’s"
  : "In " + y + " a single average worker’s tax wedge was " + w + " in Australia than in " + k + " of " + n + " other OECD countries");
export function taxData(tax) {
  const sh = tax.share, wg = tax.wedge;
  const au = (s, name, abbr, o = {}) => taxLane(s, { id: "au", name, abbr, color: "var(--kb)", ...o });
  const A = tax.abs;
  const LEVEL_LANES = [["all", "All governments", "All", "var(--kb)"], ["federal", "Federal government", "Federal", "var(--cy4)"], ["state", "State governments", "States", "var(--cy2)"], ["local", "Local government", "Local", "var(--cy3)"]];
  const avgLane = (s, name) => taxLane(s, { id: "oecd", name, abbr: "OECD", color: "var(--mute)", dash: "4 3" });
  const KIND_LANES = [["income", "Income and profits", "Income", "var(--cy1)"], ["goods", "Goods and services", "Goods", "var(--cy2)"],
    ["property", "Property", "Property", "var(--cy3)"], ["payroll", "Payroll", "Payroll", "var(--cy4)"]];
  const countries = (set) => Object.keys(AREAS_TAX).filter((k) => set[k]).map((k) => taxLane(set[k], { id: k === "AUS" ? "au" : k.toLowerCase(), name: AREAS_TAX[k], abbr: TAX_COUNTRY[k] || AREAS_TAX[k] }));
  const shareAbroad = [...countries(sh), avgLane(sh.OECD_REP, "OECD average")];
  const wedgeAbroad = [...countries(wg), avgLane(wg.OECD_REP, "OECD average")];
  const note = (what) => "OECD, " + what;
  return {
    /* the ABS's line first, so the OECD's is drawn over it where the two agree and the ABS's shows past it */
    share: [...(A ? [taxLane(A.all, { id: "abs", name: "Australia, ABS", abbr: "ABS", color: "var(--bt)", fy: true })] : []), au(sh.AUS, "Australia, OECD", "Australia", { fy: true }), avgLane(sh.OECD_REP, "OECD average")],
    ...(A ? { levels: LEVEL_LANES.map(([k, name, abbr, color]) => taxLane(A[k], { id: k, name, abbr, color, fy: true })) } : {}),
    kinds: KIND_LANES.map(([k, name, abbr, color]) => taxLane(tax.kinds[k], { id: k, name, abbr, color, fy: true })),
    abroad: shareAbroad,
    wedge: [au(wg.AUS, "Australia", "Australia"), avgLane(wg.OECD_REP, "OECD average")],
    wedgeAbroad,
    head: {
      share: taxShareHead(sh.AUS, sh.OECD_REP),
      ...(A ? { levels: taxLevelsHead(A) } : {}),
      kinds: taxKindsHead(tax.kinds, sh.AUS),
      abroad: taxShareAbroadHead(sh),
      wedge: taxWedgeHead(wg.AUS, wg.OECD_REP),
      wedgeAbroad: taxWedgeAbroadHead(wg),
    },
    note: {
      share: "All tax collected by every level of government, including social security contributions, as a % of GDP (OECD Revenue Statistics). Australia’s years are financial years: the OECD’s " + newestOf(sh.AUS) + " is " + fyOf(newestOf(sh.AUS)) + ". The OECD average is its members’ simple average, and its years are its own. Compulsory superannuation isn’t counted as tax, and neither is what governments raise by other means. The OECD publishes Australia a year after most members"
        + (A ? "; the ABS’s own count (Taxation Revenue, Australia) runs to " + fyOf(newestOf(A.all)) + " and is drawn beside it, not joined to it. The two agree to a tenth of a point where both have a year" : ": Australia’s newest year is " + fyOf(newestOf(sh.AUS)) + ", the other members’ " + newestOf(sh.OECD_REP)) + ".",
      ...(A ? { levels: "Tax collected by each level of government as a % of GDP, by financial year (ABS, Taxation Revenue, Australia, Table 6). Each level is the tax it collects, before any money passes between governments: federal tax includes the GST, which goes in full to the states; the state line is only the taxes states levy themselves, such as payroll tax and stamp duty; and local government’s is council rates. The levels add to the whole, less a little that governments tax one another. Years before " + fyOf(A.all.from) + " aren’t in the ABS’s current workbook; each release adds a year, and the years it drops stay on file." } : {}),
      kinds: "Australia’s tax as a % of GDP, by what is taxed (OECD Revenue Statistics). Income taxes cover company profits as well as people’s pay. Australia has no social security contributions in these counts, and its other taxes are too small to show. The four lines add to the total on the first view.",
      abroad: "Tax as a % of GDP for every OECD country on file, grey until you colour it. Years are the OECD’s labels: Australia’s " + newestOf(sh.AUS) + " is its " + fyOf(newestOf(sh.AUS)) + " financial year. A high share isn’t a heavier burden by itself: it reflects what a government does, what it pays for through tax rather than saving or insurance, and how large GDP is. GDP also counts company profits and income earned by overseas owners, which a country taxes only in part. Countries’ years are their own; some begin later.",
      wedge: "The average tax wedge (OECD Taxing Wages): for a single person with no children on the average wage, income tax plus employee and employer social security contributions, less cash benefits, as a % of total labour cost. It says what a typical worker loses to tax, not what a household or a business pays, and it leaves out sales taxes and everything paid out of savings or property.",
      wedgeAbroad: "The average tax wedge for a single person on the average wage, as a % of labour cost, for every OECD country on file, grey until you colour it. Countries that fund pensions or health through payroll contributions show a larger wedge than those that use general taxes. Years are the OECD’s.",
    },
  };
}

/* ---------- debt ---------- */
/* The debt chart (data/public-debt.json, public-debt.mjs), all the IMF's, as a % of GDP:
   - Long run: Australia's gross public debt from 1861 (Public Finances in Modern History). What it
     counts changes over the century, so it is the long record, not one definition.
   - Gross and net: general government debt, and what is left of it after its financial assets
     (Fiscal Monitor), from 1990. The IMF's figures from the year of its vintage on are projections,
     drawn dashed (projX marks the join).
   - Other countries: each of gross and net, every OECD member the IMF has, grey until the reader
     colours it, with the IMF's advanced economies as the dashed line. The countries stop at the year
     before the projections. Gross is the whole of what is owed; net takes off what the government
     holds, which is why a country with big public funds (Norway, Australia in 2007) can be far lower.
   Heads: the long run says where the newest year stands against the record; Gross and net says both
   newest actual figures; the countries say which side most are on, as the tax chart's do. */
const debtLane = (s, o, upTo) => {
  const v = upTo == null ? s.v : s.v.slice(0, Math.max(0, upTo - s.from + 1));
  return { ...o, annual: true, ...lane(v.map((x, i) => ({ date: s.from + i + "-07-01", v: x })), {}) };
};
const upToYear = (s, y) => ({ from: s.from, v: s.v.slice(0, Math.max(0, y - s.from + 1)) });
/* Treasury stores financial years by their end. Dawn draws them at the 1 July where they begin. */
const treasuryLane = (f, key, unit, o) => {
  if (!f?.[key]) return null;
  const vals = f[key][unit === "aud" ? "m" : "pct"].map((v) => v == null ? null : unit === "aud" ? v / 1000 : v);
  return { ...debtLane({ from: f.from - 1, v: vals }, { ...o, fy: true }),
    projX: r4(isoX(f.est - 1 + "-07-01")), estName: f.by === "myefo" ? "MYEFO estimate" : "Budget estimate" };
};
export function cashBalanceHead(f, unit = "pct") {
  const v = f.cashBalance[unit === "aud" ? "m" : "pct"][f.est - 1 - f.from], y = fyName(f.est - 1);
  const amount = unit === "aud" ? "$" + f1(Math.abs(v) / 1000) + "b" : f1(Math.abs(v)) + "% of GDP";
  if (!v) return "The Australian Government’s underlying cash balance was zero in " + y;
  return "The Australian Government had an underlying cash " + (v < 0 ? "deficit" : "surplus") + " of " + amount + " in " + y;
}
export function treasuryDebtHead(f, unit = "pct") {
  const y = f.est - 1, i = y - f.from, net = f.netDebt[unit === "aud" ? "m" : "pct"][i], ags = f.agsFaceValue[unit === "aud" ? "m" : "pct"][i];
  const figure = (v) => unit === "aud" ? "$" + f1(v / 1000) + "b" : f1(v) + "% of GDP";
  return "In " + fyName(y) + " Australian Government net debt was " + figure(net) + ", and AGS on issue had a face value of " + figure(ags);
}
export function debtLongHead(s) {
  const y = newestOf(s), v = at(s, y), peak = Math.max(...s.v), py = s.from + s.v.indexOf(peak);
  const say = v >= peak ? "a record high" : "against a record of " + f1(peak) + "% in " + py;
  return "Australia’s gross public debt was " + f1(v) + "% of GDP in " + y + ", " + say;
}
export function debtRecentHead(gross, net, last) {
  return "In " + last + " Australian government gross debt was " + f1(at(gross, last)) + "% of GDP and net debt " + f1(at(net, last)) + "%";
}
const debtAbroadWord = (kind) => (w, k, n, y, edge) => edge
  ? "In " + y + " Australia’s " + kind + " debt was " + w + " share of GDP among the " + n + " OECD countries here"
  : "In " + y + " Australia’s " + kind + " debt was a " + w + " share of GDP than in " + k + " of " + n + " other OECD countries";
export const debtAbroadHead = (all, kind) => taxAbroadHead(all, debtAbroadWord(kind));
export function debtData(debt, treasury) {
  const last = debt.projectFrom - 1;
  const AUS = (s, name, abbr, o) => debtLane(s, { id: "au", name, abbr, color: "var(--kb)", ...o });
  const withProj = (s, o) => {
    const L = debtLane(s, o);
    return { ...L, projX: r4(isoX(last + 1 + "-07-01")) };
  };
  const countriesOf = (set) => Object.keys(AREAS_TAX).filter((k) => set[k]).map((k) => debtLane(upToYear(set[k], last), { id: k === "AUS" ? "au" : k.toLowerCase(), name: AREAS_TAX[k], abbr: TAX_COUNTRY[k] || AREAS_TAX[k] }));
  const avg = (set) => debtLane(upToYear(set.ADVEC, last), { id: "oecd", name: "Advanced economies", abbr: "Adv.", color: "var(--mute)", dash: "4 3" });
  const gross = debt.gross, net = debt.net;
  const grossAbroad = [...countriesOf(gross), avg(gross)], netAbroad = [...countriesOf(net), avg(net)];
  const cut = (set) => Object.fromEntries(Object.entries(set).map(([k, s]) => [k, upToYear(s, last)]));
  const before = (set) => { const c = cut(set); delete c.ADVEC; return c; };
  const federalTreasury = (unit) => !treasury ? [] : [
    treasuryLane(treasury, "netDebt", unit, { id: "net", name: "Net debt", abbr: "Net", color: "var(--cy2)" }),
    treasuryLane(treasury, "agsFaceValue", unit, { id: "ags", name: "AGS on issue, face value", abbr: "AGS", color: "var(--kb)" }),
  ];
  const release = treasury?.by === "myefo" ? "MYEFO " + fyName(treasury.est) : "the Budget";
  const treasuryNote = (unit) => "Australian Government general government sector net debt and the face value of Australian Government Securities (AGS) on issue, by financial year (Treasury " + release + ", Appendix E, Tables E.4 and E.5). Net debt is interest-bearing liabilities less selected financial assets; it is not the same as the AGS total. Face-value AGS is a securities-on-issue measure, not identical to the IMF’s general-government gross debt above or to a market-value debt measure. The IMF lines cover all levels of general government; these Treasury lines are the Australian Government alone. " + (unit === "aud" ? "Figures are Treasury’s printed AUD $m, shown here in $ billions by unit conversion only. " : "Percentages are Treasury’s own printed shares of GDP, never recomputed from those dollars. ") + "Dashed from " + fyName(treasury.est) + " are " + (treasury.by === "myefo" ? "MYEFO estimates" : "Budget estimates") + ", not actuals; the latest-actual chips and headline stop before them.";
  return {
    projectFrom: debt.projectFrom,
    long: [AUS(debt.long.AUS, "Australia", "Australia")],
    recent: [withProj(gross.AUS, { id: "gross", name: "Gross debt", abbr: "Gross", color: "var(--kb)" }), withProj(net.AUS, { id: "net", name: "Net debt", abbr: "Net", color: "var(--cy2)" })],
    ...(treasury ? { federal: federalTreasury("pct"), federalAud: federalTreasury("aud") } : {}),
    abroad: grossAbroad,
    netAbroad,
    head: {
      long: debtLongHead(debt.long.AUS),
      recent: debtRecentHead(gross.AUS, net.AUS, last),
      ...(treasury ? { federal: treasuryDebtHead(treasury, "pct"), federalAud: treasuryDebtHead(treasury, "aud") } : {}),
      abroad: debtAbroadHead(before(gross), "gross"),
      netAbroad: debtAbroadHead(before(net), "net"),
    },
    note: {
      long: "Australia’s gross public debt as a % of GDP, yearly (IMF, Public Finances in Modern History). What counts as public debt, and whose, changes over a century, so read the shape and the big moves, not small gaps between years. Years are the IMF’s.",
      recent: "General government debt as a % of GDP (IMF Fiscal Monitor). Gross is everything owed; net takes off the financial assets the government holds, such as the Future Fund’s, so it is lower, and below zero in 2007. Dashed lines from " + debt.projectFrom + " are the IMF’s projections, not readings.",
      ...(treasury ? { federal: treasuryNote("pct"), federalAud: treasuryNote("aud") } : {}),
      abroad: "General government gross debt as a % of GDP for every OECD country the IMF has, grey until you colour it; the dashed line is the IMF’s advanced economies, as it groups them. Stops at " + last + ": later years are projections. Debt is a stock set against a year’s output, and says nothing about what it paid for or what it costs to carry: interest rates, the assets held and who holds the debt all differ. Countries’ series begin when the IMF’s do, some after 2000.",
      netAbroad: "General government net debt as a % of GDP, gross debt less the financial assets the government holds (IMF Fiscal Monitor), for the OECD countries the IMF has net figures for: fewer than for gross. Grey until you colour it; the dashed line is the IMF’s advanced economies. Stops at " + last + ": later years are projections. Countries value their assets differently, so small gaps mean little.",
    },
  };
}

/* ---------- spending ---------- */
/* The spending chart (data/gov-spending.json, gov-spending.mjs): all-government IMF series plus the
   Australian Government's own Treasury cash-balance series. Units are each view's % of GDP or AUD billions:
   - Long run: Australia's government expenditure from 1901 (Public Finances in Modern History). It
     nearly doubles between 1959 and 1960, a change in what it counts, so the years before
     SPEND_BREAK are a line of their own (its read names it), never joined to the later one and
     never set against it in a head.
   - Since 1990: general government expenditure, every level (Fiscal Monitor), beside the IMF's
     advanced economies. The IMF's figures from the year of its vintage on are projections, drawn
     dashed for Australia (projX marks the join); the advanced economies stop the year before.
   - Other countries: every OECD member the IMF has, grey until the reader colours it, stopping at
     the year before the projections.
   - Federal government: the Australian Government's own payments (Budget Paper No. 1's historical
     table), cash, by financial year from 1970–71, each at its 1 July and named "1970–71"; the
     Budget's estimates are dashed (projX). Grants to the states count here as the Commonwealth's
     spending, so it is not the federal part of the all-government lines: they count a dollar once.
   Heads: the long run sets the newest year against the peak since SPEND_BREAK; Since 1990 sets
   Australia against the advanced economies in the newest actual year, a gap under TAX_GAP points
   "about the same"; the countries say which side most are on, as the tax chart's do. */
export function spendLongHead(s, brk) {
  const y = newestOf(s), v = at(s, y), late = s.v.slice(Math.max(0, brk - s.from)), peak = Math.max(...late), py = s.from + s.v.lastIndexOf(peak);
  const say = v >= peak ? "the most since the IMF’s count widened in " + brk : "against a peak of " + f1(peak) + "% in " + py;
  return "Australian governments spent " + f1(v) + "% of GDP in " + y + ", " + say;
}
export function spendRecentHead(au, avg, last) {
  const a = at(au, last), o = at(avg, last), gap = r1(Math.abs(a - o));
  const rel = gap < TAX_GAP ? "about the same as" : f1(gap) + " points " + (a < o ? "below" : "above");
  return "Australian governments spent " + f1(a) + "% of GDP in " + last + ", " + rel + " the advanced economies’ " + f1(o) + "%";
}
export const spendAbroadHead = (all) => taxAbroadHead(all, (w, k, n, y, edge) => edge
  ? "In " + y + " Australian governments spent " + w + " share of GDP among the " + n + " OECD countries here"
  : "In " + y + " Australian governments spent a " + w + " share of GDP than in " + k + " of " + n + " other OECD countries");
const fyName = (y) => y - 1 + "–" + String(y).slice(2);
/* the federal view's reference line: the mean of 1975–76 to 2018–19, from the first year at today's
   size (payments rose from 18% of GDP in 1973–74 to 24% in 1975–76) to the last before COVID (years
   named by their end) */
export const FED_AVG = [1976, 2019];
export function fedAverage(f, [a, b] = FED_AVG) {
  const v = f.v.slice(a - f.from, b - f.from + 1);
  if (a < f.from || v.length !== b - a + 1) throw new Error("federal average: " + v.length + " years");
  return v.reduce((s, x) => s + x, 0) / v.length;
}
export function fedStdDev(f, [a, b] = FED_AVG) {
  const v = f.v.slice(a - f.from, b - f.from + 1);
  if (a < f.from || v.length !== b - a + 1) throw new Error("federal standard deviation: " + v.length + " years");
  const m = fedAverage(f, [a, b]);
  return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1));
}
/* the newest actual year against the 1975–2019 average (FED_AVG), in points; a gap under TAX_GAP is
   "about the same", as the tax chart's heads have it; then the outlook's estimate for the year after
   (the current year from September, when the Final Budget Outcome closes the last) */
export const OUTLOOK_NAME = { budget: "the Budget", myefo: "the mid-year update" };
export const fedAvgName = ([a, b] = FED_AVG) => a - 1 + "–" + b;
export function spendFederalHead(f, avg = fedAverage(f), sd = fedStdDev(f)) {
  const last = f.est - 1, a = at(f, last), gap = r1(a - avg);
  const rel = (Math.abs(gap) < TAX_GAP ? "about the same as the " + fedAvgName() + " average of " + f1(avg) + "%" : f1(Math.abs(gap)) + " points " + (gap > 0 ? "higher" : "lower") + " than the " + fedAvgName() + " average") + " (std dev " + sd.toFixed(2) + " points)";
  const e = at(f, f.est), by = OUTLOOK_NAME[f.by] || OUTLOOK_NAME.budget;
  return "Federal government payments were " + f1(a) + "% of GDP in " + fyName(last) + ", " + rel + (e == null ? "" : "; " + by + " expects " + f1(e) + "% in " + fyName(f.est));
}
export function spendData(sp, brk) {
  const last = sp.projectFrom - 1, R = sp.recent, L = sp.long.AUS;
  const early = { from: L.from, v: L.v.slice(0, Math.max(0, brk - L.from)) }, late = { from: Math.max(L.from, brk), v: L.v.slice(Math.max(0, brk - L.from)) };
  const countriesOf = (set) => Object.keys(AREAS_TAX).filter((k) => set[k]).map((k) => debtLane(upToYear(set[k], last), { id: k === "AUS" ? "au" : k.toLowerCase(), name: AREAS_TAX[k], abbr: TAX_COUNTRY[k] || AREAS_TAX[k] }));
  const avg = debtLane(upToYear(R.ADVEC, last), { id: "oecd", name: "Advanced economies", abbr: "Adv.", color: "var(--mute)", dash: "4 3" });
  const before = Object.fromEntries(Object.entries(R).filter(([k]) => k !== "ADVEC").map(([k, s]) => [k, upToYear(s, last)]));
  const F = sp.fiscal, release = F?.by === "myefo" ? "MYEFO " + fyName(F.est) : "the Budget";
  const cashNote = (unit) => "Australian Government general government sector underlying cash balance, by financial year (Treasury " + release + ", Appendix E, Table E.1). It is receipts less payments, also less net Future Fund earnings from 2005–06 through 2019–20. A negative balance is a deficit; a positive one is a surplus. " + (unit === "aud" ? "Figures are Treasury’s printed AUD $m, shown here in $ billions by unit conversion only. " : "Percentages are Treasury’s own printed shares of GDP, never recomputed from those dollars. ") + "Dashed from " + fyName(F.est) + " are " + (F.by === "myefo" ? "MYEFO estimates" : "Budget estimates") + ", not actuals; the latest-actual chip and headline stop before them.";
  return {
    projectFrom: sp.projectFrom, breakYear: brk,
    outlookName: sp.federal?.by === "myefo" ? "MYEFO" : "the Budget",
    long: [debtLane(late, { id: "au", name: "Australia", abbr: "Australia", color: "var(--kb)" }),
      ...(early.v.length ? [debtLane(early, { id: "early", name: "Before " + brk + ", a narrower count", abbr: "To " + (brk - 1), color: "var(--bt)", noEnd: true })] : [])],
    recent: [{ ...debtLane(R.AUS, { id: "au", name: "Australia", abbr: "Australia", color: "var(--kb)" }), projX: r4(isoX(last + 1 + "-07-01")) }, avg],
    abroad: [...countriesOf(R), avg],
    federalAvg: sp.federal ? { v: r2(fedAverage(sp.federal)), label: fyName(FED_AVG[0]) + " to " + fyName(FED_AVG[1]) + " average" } : null,
    federal: sp.federal ? [{ ...debtLane({ from: sp.federal.from - 1, v: sp.federal.v }, { id: "au", name: "Australian Government", abbr: "Federal", color: "var(--kb)", fy: true }), projX: r4(isoX(sp.federal.est - 1 + "-07-01")), estName: sp.federal.by === "myefo" ? "MYEFO estimate" : "Budget estimate" }] : [],
    ...(F ? {
      cash: [treasuryLane(F, "cashBalance", "pct", { id: "cash", name: "Underlying cash balance", abbr: "Cash", color: "var(--kb)" })],
      cashAud: [treasuryLane(F, "cashBalance", "aud", { id: "cash", name: "Underlying cash balance", abbr: "Cash", color: "var(--kb)" })],
    } : {}),
    head: {
      long: spendLongHead(L, brk),
      recent: spendRecentHead(R.AUS, R.ADVEC, last),
      abroad: spendAbroadHead(before),
      ...(sp.federal ? { federal: spendFederalHead(sp.federal) } : {}),
      ...(F ? { cash: cashBalanceHead(F, "pct"), cashAud: cashBalanceHead(F, "aud") } : {}),
    },
    note: {
      long: "Government expenditure as a % of GDP, yearly (IMF, Public Finances in Modern History). Between " + (brk - 1) + " and " + brk + " the series nearly doubles, from "
        + f1(at(L, brk - 1)) + "% to " + f1(at(L, brk)) + "%, a change in what its sources count, not a leap in spending; the years before are drawn apart and should be read for their shape only. Even after " + brk
        + " its definition is not the Fiscal Monitor’s: in 1990 it reads " + f1(at(L, 1990)) + "% where the Since 1990 view reads " + f1(at(R.AUS, 1990)) + "%. Years are the IMF’s.",
      recent: "General government total expenditure, every level of government, as a % of GDP (IMF Fiscal Monitor), set beside the IMF’s advanced economies. Spending includes interest and payments such as pensions and benefits, not only what governments buy. Dashed from "
        + sp.projectFrom + " are the IMF’s projections for Australia, not readings.",
      abroad: "General government total expenditure as a % of GDP for every OECD country the IMF has, grey until you colour it; the dashed line is the IMF’s advanced economies. Stops at " + last
        + ": later years are projections. A larger share isn’t by itself more waste or more service: countries that pay pensions and health care from the budget, rather than through compulsory private saving or insurance as Australia does in part with superannuation, show more spending. Countries’ series begin when the IMF’s do, some after 2000.",
      ...(sp.federal ? { federal: "The Australian Government’s general government sector payments as a % of GDP, by financial year, from Treasury’s historical table: the latest Budget or mid-year update (MYEFO), with the Final Budget Outcome’s result for the year just ended once it is out each September. Payments are cash: what the government paid out for its running costs, benefits, grants and new assets. They include its grants to the states and territories, which those governments then spend, so this and the all-government lines can’t be added or set one inside the other. Dashed from " + fyName(sp.federal.est) + " are " + (OUTLOOK_NAME[sp.federal.by] || OUTLOOK_NAME.budget) + "’s estimates, not results. The grey rule is the average of " + fyName(FED_AVG[0]) + " to " + fyName(FED_AVG[1]) + ", " + f1(fedAverage(sp.federal)) + "%: from the first year federal spending reached roughly today’s size, after its rise under Whitlam, to the last before COVID. The ABS’s finance statistics count accrued expenses instead, so their figures differ somewhat." } : {}),
      ...(F ? { cash: cashNote("pct"), cashAud: cashNote("aud") } : {}),
    },
  };
}

/* ---------- the opening screen's context lines ---------- */
const MON_YEAR = (iso) => MON[+iso.slice(5, 7) - 1] + " " + iso.slice(0, 4);
const signed = (v) => (v > 0 ? "+" : "") + f1(v) + "%";
/* Australia beside the median OECD country in the newest month the OECD has, never across months */
export function oecdLine(au, med) {
  const o = med && med.at(-1);
  if (!o) return null;
  const same = au.find((r) => r.date.slice(0, 7) === o.date.slice(0, 7));
  const month = MON[+o.date.slice(5, 7) - 1] + (o.date.slice(0, 4) === au.at(-1).date.slice(0, 4) ? "" : " " + o.date.slice(0, 4));
  return same ? month + ": " + f1(same.v) + "% v OECD median " + f1(o.v) + "%" : "OECD median, " + month + ": " + f1(o.v) + "%";
}
/* said only past unempHead's threshold */
export function unempMoveLine(rows) {
  const now = rows.at(-1), then = yearBefore(rows, now.date);
  const d = then ? r1(now.v - then.v) : 0;
  return then && Math.abs(d) >= UNEMP_MOVE ? (d > 0 ? "Up" : "Down") + " from " + f1(then.v) + "% a year earlier" : null;
}
/* the usual rise: the average of every year-on-year change on file */
export const usualLine = (rows) => "Average since " + rows[0].date.slice(0, 4) + ": " + signed(r1(rows.reduce((s, r) => s + r.v, 0) / rows.length));
/* ---------- where the federal dollar goes ---------- */
/* data/spend-functions.json (spend-functions.mjs) as shares: a row every five years from 1964–65 and
   one for the newest year, a five-year row within three years of it left out. GST paid to the states
   where Treasury's accounts left it out is added back, to the states' part and the total. The head
   sets the newest year's largest named part against its share in 1964–65. */
export const BUDGET_PARTS = [
  ["defence", "Defence", "Defence"], ["welfare", "Social security and welfare", "Social security"], ["health", "Health", "Health"],
  ["education", "Education", "Education"], ["states", "General payments to the states", "To the states"],
  ["interest", "Interest on the debt", "Interest"], ["other", "Everything else", "Everything else"]];
export function budgetData(store) {
  const ys = Object.keys(store.years).map(Number).sort((a, b) => a - b), newest = ys.at(-1);
  const rows = ys.filter((y) => y === newest || (y % 5 === 0 && newest - y >= 3)).map((y) => {
    const r = store.years[y], gst = r.gst || 0, total = r.total + gst;
    const part = { ...r, states: r.states + gst };
    part.other = total - BUDGET_PARTS.filter(([k]) => k !== "other").reduce((s, [k]) => s + part[k], 0);
    return { y, fy: fyName(y), total: r4(total / 1000), v: BUDGET_PARTS.map(([k]) => r4(100 * part[k] / total)) };
  });
  const a = rows[0], b = rows.at(-1);
  let k = 0;
  for (let i = 1; i < BUDGET_PARTS.length - 1; i++) if (b.v[i] > b.v[k]) k = i;
  const gap = r1(b.v[k] - a.v[k]);
  const then = Math.abs(gap) < TAX_GAP ? "about the same as in " + a.fy : (gap > 0 ? "up" : "down") + " from " + f1(a.v[k]) + "% in " + a.fy;
  return {
    parts: BUDGET_PARTS.map(([id, name, short]) => ({ id, name, short })),
    rows,
    head: BUDGET_PARTS[k][1] + " took " + f1(b.v[k]) + "% of federal spending in " + b.fy + ", " + then,
    note: "To " + fyName(1995) + " cash outlays (Reserve Bank, from the Budget papers); from " + fyName(2000) + " accrual expenses (Treasury’s Final Budget Outcomes), so compare across that change with care. “To the states” is money with no set purpose (the GST since 2000, general grants before), including local government’s; money tied to schools or hospitals counts under education or health. The GST is added back in " + fyName(2005) + ", when Treasury left it out. Totals are in the dollars of the day.",
  };
}

export function economyData(D, base, population, history, peers, prices, tax, debt, spend, nomOutlook = null, bulkBilling = null, functions = null) {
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
  const stats = [
    { to: "inflation", v: f1(cpiLatest.v) + "%", label: "inflation", when: "year to " + MON_YEAR(cpiLatest.date),
      said: [oecdLine(X.cpiMonthly.rows, X.oecdCpiMed && X.oecdCpiMed.rows)] },
    { to: "jobs", v: f1(unemp.v) + "%", label: "unemployment", when: MON_YEAR(unemp.date),
      said: [oecdLine(X.unemp.rows, X.oecdUnempMed && X.oecdUnempMed.rows), unempMoveLine(X.unemp.rows)] },
    { to: "living", v: signed(hh.v), label: "real income per person", when: "year to " + MON_YEAR(hh.date), said: [usualLine(X.hhdi.rows)] },
  ].map((q) => ({ ...q, said: q.said.filter(Boolean) }));
  const hero = { stats };
  /* the tiles (econ-tiles.mjs) read the same series the charts do */
  const housing = housingData(population, history, peers);
  const monthly = (q) => (q && q.rows ? q.rows.map((r) => ({ ym: r.date.slice(0, 7), v: r.v })) : []);
  const drawn = (l) => (l ? l.line.map((p, i) => ({ ym: l.dates ? l.dates[i].slice(0, 7) : monthAt(p[0]), v: p[1] })) : []);
  const gauge = (view, id) => drawn(lanes(view).find((l) => l.id === id));
  const cpiFirst = X.cpiMonthly.rows[0].date;
  const tiles = econTiles({
    inflation: { rows: [...monthly({ rows: X.cpi.rows.filter((r) => r.date < cpiFirst) }), ...monthly(X.cpiMonthly)], oecd: monthly(X.oecdCpiMed) },
    unemployment: { rows: monthly(X.unemp), oecd: monthly(X.oecdUnempMed) },
    under: { rows: monthly(X.underemp) },
    /* the OECD's rate is a quarter's, so Australia's is averaged over the same three months */
    share: { rows: monthly(X.empPop), side: quarterly(monthly(X.empPop)), oecd: monthly(X.oecdEmpMed) },
    rents: { rows: rentsAgainstWages(X.rentLevel.rows, X.wpiNominalLevel.rows).map((r) => ({ ym: r.date.slice(0, 7), v: r.rent, j: r.gap, line: "Wages " + signed(r.wage) })),
      oecd: rentsAbroad(rentsAgainstWages(X.rentLevel.rows, X.wpiNominalLevel.rows), X) },
    ...Object.fromEntries([["income", "hhdi"], ["wages", "earn"], ["gdp", "gdppc"]].map(([id, m]) => {
      const L = LIVING.find((q) => q.id === m);
      return [id, { rows: monthly(X[L.k]), levels: monthly(X[{ income: "hhdiLevel", wages: "wpiRealLevel", gdp: "gdppcLevel" }[id]]), oecd: L.oecd.length ? monthly(X[L.oecd[0][0]]) : null }];
    })),
    productivity: { rows: monthly({ rows: tenYearRows(X.prodLevel.rows) }), oecd: monthly(X.oecdProd10Med) },
    homes: { rows: drawn(housing.person.find((l) => l.id === "capCompleted")),
      built: drawn(housing.counts.find((l) => l.id === "completed")).map((r) => ({ ym: r.ym, v: r.v * 1000 })) },
    consumers: { rows: gauge("consumer", "consumer"), side: monthly(X.ausCci), oecd: monthly(X.oecdCci) },
    businesses: { rows: gauge("business", "nabBusiness"), side: monthly(X.ausBci), oecd: monthly(X.oecdBci) },
  }, election.date, asOf);

  /* the RBA's band, shaded from the target's adoption in August 1996 */
  const RBA_FROM = 1996 + 7 / 12;
  const mo = X.cpiMonthly.rows, cut = isoX(mo[0].date);
  const cpiRows = X.cpi.rows.filter((r) => isoX(r.date) < cut).concat(mo);
  const au = (rows, name, o = {}) => lane(rows, { id: "au", name, abbr: o.abbr || "Aus.", color: o.color || "var(--kb)", ...o });
  const oecd = (key, name, o = {}) => lane(X[key] && X[key].rows, { id: key, name, abbr: "OECD", color: "var(--mute)", dash: "4 3", ...o });
  /* a forecast is a dashed line from the latest print to the forecaster's own points (fc says where
     its own points begin). The RBA's CPI is year-ended, like the line; its gap is that less 2.5 */
  const fcLane = (rows, last, f, o) => rows && rows.length && last ? lane([last, ...rows], { ...o, name: f.name, dash: "4 3", fc: r4(isoX(rows[0].date)), src: f.source }) : null;
  const RBA = FORECASTS.rba, TSY = FORECASTS.treasury;
  const tsyRealWpi = TSY.wpi && TSY.cpi ? impliedRealWpiRows(TSY.wpi, TSY.cpi) : null;
  const rbaCpi = RBA.cpi, rbaGap = RBA.cpi.map((r) => ({ date: r.date, v: Math.round((r.v - 2.5) * 10) / 10 }));
  const tsyGap = TSY.cpi && TSY.cpi.map((r) => ({ date: r.date, v: Math.round((r.v - 2.5) * 10) / 10 }));
  const tsyCpiLane = fcLane(TSY.cpi, cpiRows.at(-1), TSY, { id: "tsyFc", abbr: "Treasury", color: "var(--bt)" });
  const tsyGapLane = fcLane(tsyGap, X.ausGap && X.ausGap.rows.at(-1), TSY, { id: "tsyFc", abbr: "Treasury", color: "var(--bt)" });
  const inflation = {
    rate: [au(cpiRows, "Australia"), oecd("oecdCpiMed", "OECD median"),
      lane(X.cashRateSmooth && X.cashRateSmooth.rows, { id: "cashRate", name: "Cash rate, smoothed", abbr: "Rate", color: "var(--grn)", two: true, observed: X.cashRate && X.cashRate.rows.at(-1).v }),
      fcLane(rbaCpi, cpiRows.at(-1), RBA, { id: "rbaFc", abbr: "RBA", color: "var(--kb)" }), tsyCpiLane].filter(Boolean),
    gap: [au(X.ausGap && X.ausGap.rows, "Australia"), oecd("oecdCpiGap", "OECD median"), fcLane(rbaGap, X.ausGap && X.ausGap.rows.at(-1), RBA, { id: "rbaFc", abbr: "RBA", color: "var(--kb)" }), tsyGapLane].filter(Boolean),
    rbaFrom: r4(RBA_FROM),
  };
  const living = LIVING.filter((m) => X[m.k]).map((m) => {
    const rows = X[m.k].rows, now = rows.at(-1);
    return { id: m.id, chip: m.chip, head: livingHead(m.the, now.v),
      dek: "% change on a year earlier, after inflation" + (m.q ? ", quarterly" : ""),
      when: quarterWords(now.date),
      note: m.id === "earn" ? "Treasury-implied real WPI is computed here from MYEFO’s nominal WPI and CPI forecasts for the same quarter: (1 + WPI) / (1 + CPI) − 1, rounded to 0.1 point. It is derived, not a separately published Treasury real-wage forecast." : null,
      unit: "pct", lanes: [au(rows, m.id === "earn" ? "Wage Price Index" : "Australia", m.id === "earn" ? { abbr: "WPI" } : {}),
        ...(m.id === "earn" ? [lane(X.aweReal && X.aweReal.rows, { id: "awe", name: "Full-time weekly earnings", abbr: "Wkly", color: "var(--bt)" }),
          fcLane(FORECASTS.rba.realWpi, rows.at(-1), FORECASTS.rba, { id: "rbaFc", abbr: "RBA", color: "var(--kb)" }),
          fcLane(tsyRealWpi, rows.at(-1), { ...TSY, name: "Treasury-implied real WPI", abbr: "Implied real" }, { id: "tsyRealWpi", color: "var(--bt)" })] : []),
        ...(m.abroad || []).map(([k, name, abbr, color]) => lane(since(yoyRows(X[k] && X[k].rows), rows[0].date), { id: k, name, abbr, color })),
        ...m.oecd.map(([k, n]) => oecd(k, n))].filter(Boolean) };
  });
  if (X.wpiNominal && X.wpiReal && TSY.wpi) living.push({ id: "earnNominal", chip: "Nominal wages", head: livingHead("The nominal Wage Price Index", X.wpiNominal.rows.at(-1).v),
    dek: "Nominal WPI, % change on a year earlier (before inflation), with MYEFO forecasts through 2029–30",
    when: quarterWords(X.wpiNominal.rows.at(-1).date), unit: "pct",
    lanes: [au(X.wpiNominal.rows, "Nominal Wage Price Index", { abbr: "WPI" }),
      fcLane(TSY.wpi, X.wpiNominal.rows.at(-1), { ...TSY, name: "Treasury nominal WPI", abbr: "Tsy. WPI" }, { id: "tsyNominalWpi", color: "var(--bt)", two: true })].filter(Boolean),
    note: "ABS nominal Wage Price Index (hourly rates for the same jobs, excluding bonuses, original), with no CPI deflation. MYEFO’s nominal WPI forecast is dashed through June 2030; the visual connector from the latest print is not an observation." });
  /* rents beside the pay for the same jobs, both before inflation: what the rents tile opens */
  const rentRows = X.rentLevel && X.wpiNominalLevel ? rentsAgainstWages(X.rentLevel.rows, X.wpiNominalLevel.rows) : [];
  const RENT_NOTE = "Rents: the ABS’s quarterly CPI index for all tenants in the eight capital cities, not only new leases; rent assistance lowers it. Wages: the ABS Wage Price Index, hourly pay for the same jobs. Neither is adjusted for inflation.";
  if (rentRows.length) living.push({ id: "rents", chip: "Rents", head: rentHead(rentRows.at(-1)),
    dek: "% change on a year earlier, before inflation, quarterly", when: quarterWords(rentRows.at(-1).date), unit: "pct",
    lanes: [au(X.rent.rows, "Rents", { abbr: "Rents" }), lane(X.wpiNominal.rows, { id: "wpi", name: "Wages", abbr: "Wages", color: "var(--bt)" }), oecd("oecdRentMed", "OECD median rents")].filter(Boolean),
    note: RENT_NOTE + " The grey line is rents in the median OECD country." });
  if (X.realGdpFy && X.nominalGdpFy && TSY.realGdpFy && TSY.nominalGdpFy) living.push({ id: "gdpFy", chip: "GDP, financial year", head: gdpFyHead(X.realGdpFy.rows.at(-1), X.nominalGdpFy.rows.at(-1)),
    dek: "Mean GDP levels in each financial year, % change on the prior financial year’s average, with MYEFO forecasts",
    when: fyName(+X.realGdpFy.rows.at(-1).date.slice(0, 4)), unit: "pct",
    lanes: [au(X.realGdpFy.rows, "Real GDP", { abbr: "Real" }), lane(X.nominalGdpFy.rows, { id: "nominal", name: "Nominal GDP", abbr: "Nominal", color: "var(--cy2)" }),
      fcLane(TSY.realGdpFy, X.realGdpFy.rows.at(-1), { ...TSY, name: "Real GDP, MYEFO", abbr: "Tsy. real" }, { id: "tsyRealGdp", color: "var(--kb)" }),
      fcLane(TSY.nominalGdpFy, X.nominalGdpFy.rows.at(-1), { ...TSY, name: "Nominal GDP, MYEFO", abbr: "Tsy. nom." }, { id: "tsyNominalGdp", color: "var(--cy2)", two: true })].filter(Boolean),
    note: "Each line is the mean level of total GDP over a financial year’s four quarters, compared with the previous financial year’s mean: real GDP in chain-volume terms, nominal GDP at current prices. These are whole-economy ABS series, not GDP per person. MYEFO forecasts through 2029–30 use the same financial-year basis." });
  if (X.giniHilda) living.push({ id: "gini", chip: "Inequality", head: giniHead(X.giniHilda.rows.at(-1)),
    dek: "Gini coefficient of household income after tax, adjusted for household size; higher is less equal",
    unit: "gini", lanes: [au(X.giniHilda.rows, "HILDA survey", { abbr: "HILDA", everyPrint: true }),
      lane(X.giniSih && X.giniSih.rows, { id: "sih", name: "ABS income survey", abbr: "ABS", color: "var(--bt)", everyPrint: true }),
      oecd("oecdGiniMed", "OECD median country", { everyPrint: true })].filter(Boolean) });

  /* Earnings' Actual view: both lines as an index, level at 100 in the June quarter 2012 (weekly
     earnings divided by their May 2012 print), not the differently based OECD average-wage
     comparator. The head sets the rates of pay against the end of 2019. */
  const livingActual = {};
  /* the per-person measures' Actual views: the ABS's own levels behind each rate, as a yearly rate in
     real dollars (a quarter's figure x4) for the two incomes, the index numbers for productivity;
     the head sets each against the end of 2019, as Earnings does. No OECD line: the OECD's
     figures are indexes on another base. */
  const actual = (id, chip, the, key, mul, dek, unit) => {
    const rows = X[key] && X[key].rows.length ? X[key].rows.map((r) => ({ date: r.date, v: r.v * mul })) : null;
    if (!rows) return;
    const now = rows.at(-1);
    livingActual[id] = { id, chip, head: levelHead(the, rows, the + " is " + (unit === "aud" ? "$" + Math.round(now.v).toLocaleString("en-AU") + " a year" : f1(now.v))),
      dek, when: quarterWords(now.date), unit, lanes: [au(rows, "Australia")] };
  };
  actual("hhdi", "Household income", "Real household income per person", "hhdiLevel", 4, "Real dollars a person a year (a quarter\u2019s figure times four), in 2023\u201324 prices, seasonally adjusted", "aud");
  actual("gdppc", "GDP per person", "Real GDP per person", "gdppcLevel", 4, "Real dollars a person a year (a quarter\u2019s figure times four), chain volume, seasonally adjusted", "aud");
  if (X.prodLevel && X.prodLevel.rows.length) {
    const rows = rebaseRows(X.prodLevel.rows, REAL_WAGE_REF);
    if (rows) {
      const now = rows.at(-1), the = "GDP per hour worked";
      livingActual.prod = { id: "prod", chip: "Productivity", head: levelHead(the, rows, the + " is " + f1(now.v) + ", against 100 at the end of 2019"),
        dek: "Index, December quarter 2019 = 100. Japan and Korea are per worker, and the United States is the nonfarm business sector",
        when: quarterWords(now.date), unit: "idx",
        lanes: [au(rows, "Australia"),
          ...LIVING.find((m) => m.id === "prod").abroad.map(([k, name, abbr, color]) => lane(since(rebaseRows(X[k] && X[k].rows, REAL_WAGE_REF), X.prodLevel.rows[0].date), { id: k, name, abbr, color }))].filter(Boolean) };
    }
  }
  /* Productivity's ten-year view, the one its tile opens: average growth a year */
  const livingTen = {}, TEN_DEK = "Average % change a year over the ten years to each quarter";
  const prodTen = X.prodLevel && tenYearRows(X.prodLevel.rows);
  if (prodTen && prodTen.length) {
    livingTen.prod = { id: "prod", chip: "Productivity", head: tenYearHead("Productivity", prodTen.at(-1).v), dek: TEN_DEK,
      when: quarterWords(prodTen.at(-1).date), unit: "pct",
      lanes: [au(prodTen, "Australia"),
        ...LIVING.find((m) => m.id === "prod").abroad.map(([k, name, abbr, color]) => lane(since(tenYearRows(X[k] && X[k].rows), prodTen[0].date), { id: k, name, abbr, color })),
        oecd("oecdProd10Med", "OECD median per worker")].filter(Boolean) };
  }
  /* the same view of the per-person measures, real wages, and rents: a decade beside the year the
     tiles are judged on. The OECD totals' lines chain their own year changes; the medians are of each
     country's own ten years (macro.mjs). */
  const tenLane = (rows, from, o) => lane(since(rows, from), { color: "var(--mute)", dash: "4 3", abbr: "OECD", ...o });
  const tenView = (id, chip, the, key, others, note) => {
    const rows = X[key] && tenYearRows(X[key].rows);
    if (!rows || !rows.length) return;
    livingTen[id] = { id, chip, head: tenYearHead(the, rows.at(-1).v), dek: TEN_DEK + ", after inflation", when: quarterWords(rows.at(-1).date), unit: "pct",
      lanes: [au(rows, id === "earn" ? "Wage Price Index" : "Australia", id === "earn" ? { abbr: "WPI" } : {}), ...others(rows[0].date)].filter(Boolean), note };
  };
  tenView("hhdi", "Household income", "Real household income per person", "hhdiLevel", (d) => [tenLane(tenYearChain(X.oecdHhdi.rows), d, { id: "oecdHhdi10", name: "OECD" })],
    "Household disposable income per person, after prices, worked out from the ABS national accounts. The grey line is the OECD as a whole, from its household dashboard.");
  tenView("gdppc", "GDP per person", "Real GDP per person", "gdppcLevel", (d) => [tenLane(tenYearChain(X.oecdGdppc.rows), d, { id: "oecdGdppc10", name: "OECD" })],
    "GDP per person from the ABS national accounts. The grey line is the OECD as a whole, from its household dashboard.");
  tenView("earn", "Earnings", "The real Wage Price Index", "wpiRealLevel", (d) => [
    lane(since(tenYearRows(X.aweRealLevel && X.aweRealLevel.rows), d), { id: "awe", name: "Full-time weekly earnings", abbr: "Wkly", color: "var(--bt)" }),
    tenLane(X.oecdWage10Med.rows, d, { id: "oecdWage10Med", name: "OECD median wage" })],
    "ABS Wage Price Index (hourly rates of pay, excluding bonuses) and full-time adult average weekly earnings, both after consumer prices. The grey line is the median OECD country: growth in average annual wages over ten years for each country, then the middle one.");
  if (rentRows.length) {
    const wages = tenYearRows(X.wpiNominalLevel.rows), rents = since(tenYearRows(X.rentLevel.rows), wages[0].date);
    livingTen.rents = { id: "rents", chip: "Rents", head: rentTenHead(rents.at(-1).v, wages.at(-1).v), dek: TEN_DEK + ", before inflation", when: quarterWords(rents.at(-1).date), unit: "pct",
      lanes: [au(rents, "Rents", { abbr: "Rents" }), lane(wages, { id: "wpi", name: "Wages", abbr: "Wages", color: "var(--bt)" }), tenLane(X.oecdRent10Med.rows, wages[0].date, { id: "oecdRent10Med", name: "OECD median rents" })].filter(Boolean),
      note: RENT_NOTE + " The grey line is rents in the median OECD country: ten years for each country, then the middle one." };
  }
  /* the sector view of Productivity: whole-economy line (ABS) beside the market and non-market ones */
  const livingSplit = {};
  if (X.prodMarketLevel && X.prodMarketLevel.rows.length && X.prodNonMarketLevel && X.prodNonMarketLevel.rows.length && X.prod && X.prodLevel) {
    const au_ = () => au(X.prod.rows, "Whole economy", { abbr: "All" });
    const rate = SECTOR_LINES.map(([k, id, name, abbr, color]) => lane(yoyRows(X[k].rows), { id, name, abbr, color }));
    const last = (l) => l.line.at(-1)[1];
    const ten = SECTOR_LINES.map(([k, id, name, abbr, color]) => lane(tenYearRows(X[k].rows), { id, name, abbr, color }));
    const base = rebaseRows(X.prodLevel.rows, REAL_WAGE_REF);
    const lvl = SECTOR_LINES.map(([k, id, name, abbr, color]) => lane(rebaseRows(X[k].rows, REAL_WAGE_REF), { id, name, abbr, color }));
    if (base && rate.every(Boolean) && ten.every(Boolean) && lvl.every(Boolean)) {
      const dek0 = "Non-market: public administration, education and health. Market: every other industry";
      livingSplit.prod = {
        rate: { id: "prod", chip: "Productivity", head: sectorRateHead(last(rate[0]), last(rate[1])),
          dek: "% change on a year earlier, quarterly. " + dek0,
          when: quarterWords(X.prodMarketLevel.rows.at(-1).date), unit: "pct", lanes: [au_(), ...rate] },
        ten: { id: "prod", chip: "Productivity", head: sectorTenHead(last(ten[0]), last(ten[1])),
          dek: TEN_DEK + ". " + dek0,
          when: quarterWords(X.prodMarketLevel.rows.at(-1).date), unit: "pct",
          lanes: [au(since(prodTen, X.prodMarketLevel.rows[0].date), "Whole economy", { abbr: "All" }), ...ten] },
        actual: { id: "prod", chip: "Productivity", head: sectorLevelHead(last(lvl[0]) - 100, last(lvl[1]) - 100),
          dek: "Index, December quarter 2019 = 100. " + dek0,
          when: quarterWords(X.prodMarketLevel.rows.at(-1).date), unit: "idx",
          lanes: [au(base, "Whole economy", { abbr: "All" }), ...lvl] },
      };
    }
  }
  if (X.wpiRealLevel && X.wpiRealLevel.rows.length && X.aweRealLevel && X.aweRealLevel.rows.length) {
    const rows = X.wpiRealLevel.rows, now = rows.at(-1);
    const b = X.aweRealLevel.rows.find((r) => r.date.slice(0, 7) === "2012-05");
    const aweIdx = b ? X.aweRealLevel.rows.map((r) => ({ date: r.date, v: r.v / b.v * 100 })) : null;
    livingActual.earn = { id: "earn", chip: "Earnings", head: realWageHead(rows),
      dek: "Real index, June quarter 2012 = 100 for both lines",
      when: quarterWords(now.date), unit: "idx",
      lanes: [au(rows, "Wage Price Index", { abbr: "WPI" }),
        lane(aweIdx, { id: "awe", name: "Full-time weekly earnings", abbr: "Wkly", color: "var(--bt)" })].filter(Boolean) };
  }
  if (rentRows.length) {
    const a = rebaseRows(X.rentLevel.rows, REAL_WAGE_REF), b = rebaseRows(X.wpiNominalLevel.rows, REAL_WAGE_REF);
    if (a && b) livingActual.rents = { id: "rents", chip: "Rents", head: rentLevelHead(a, b),
      dek: "Index, December quarter 2019 = 100, before inflation", when: quarterWords(a.at(-1).date), unit: "idx",
      lanes: [au(a, "Rents", { abbr: "Rents" }), lane(b, { id: "wpi", name: "Wages", abbr: "Wages", color: "var(--bt)" })], note: RENT_NOTE };
  }
  if (X.wpiNominalLevel && X.wpiNominalLevel.rows.length) {
    const rows = X.wpiNominalLevel.rows;
    livingActual.earnNominal = { id: "earnNominal", chip: "Nominal wages", head: levelHead("The nominal Wage Price Index", rows, "The nominal Wage Price Index is " + f1(rows.at(-1).v) + " (June quarter 2012 = 100)"),
      dek: "Nominal ABS Wage Price Index, June quarter 2012 = 100; before consumer-price adjustment",
      when: quarterWords(rows.at(-1).date), unit: "idx", lanes: [au(rows, "Nominal Wage Price Index", { abbr: "WPI" })],
      note: "The ABS’s nominal Wage Price Index for the same jobs over time. The Increase view shows its annual change and MYEFO’s nominal forecast through June 2030; the Actual view shows its printed index, June quarter 2012 = 100. Neither is deflated here. Real wages keep their separate actual and forecast views." };
  }

  const med = X.oecdCpiMed && X.oecdCpiMed.rows.at(-1), umed = X.oecdUnempMed && X.oecdUnempMed.rows.at(-1);
  const bulk = bulkBilling?.rate?.rows?.at(-1);
  return {
    livingActual, livingTen, livingSplit,
    population: populationData(population, history, nomOutlook),
    housing,
    prices: priceData(prices),
    tax: taxData(tax),
    debt: debtData(debt, spend.fiscal),
    spend: spendData(spend, SPEND_BREAK),
    budget: budgetData(functions),
    bulkBilling: bulk ? {
      lanes: [lane(bulkBilling.rate.rows, { id: "gpRate", name: "GP attendances", abbr: "GP rate", color: "var(--kb)" })],
      head: f1(bulk.v) + "% of GP attendances were bulk billed in " + monthYear(bulk.date.slice(0, 7)),
      note: "AIHW’s Medicare bulk billing of GP attendances: monthly data. A bulk-billed attendance is billed directly to Medicare at no cost to the patient. These national monthly rates use the date of service and may be revised as claims arrive, are updated or are cancelled. They count attendances, not patients or practices. AIHW updates the workbook quarterly.",
    } : null,
    asOf, election, nextElection: base.nextElection, terms, events: econEvents(base.events),
    newest: newest ? { house: newest.name, released: newest.r.released, line: "The newest reading is " + newest.name + "’s, released " + dayWords(newest.r.released) + "." } : null,
    hero, tiles,
    consumer: { lanes: lanes("consumer"), band: band("consumer"), bandTerms: bandTerms("consumer"), head: consumerHead(M.consumer.polls, D.confDeep.consumer, asOf) },
    business: { lanes: lanes("business"), band: band("business"), bandTerms: bandTerms("business"), head: businessHead(M.business.latest.v, M.nabBusiness.latest.v) },
    inflation: { ...inflation, head: inflationHead(cpiLatest.v),
      forecastNote: "The RBA’s forecast is its November Statement’s, for inflation over the year to each quarter. Treasury’s is its December 2026 mid-year update’s, for each financial year through 2029–30; each dashed connector back to the latest official print is only a visual bridge, not an observation. The cash-rate line is the RBA’s monthly Cash Rate Target (F1.1 FIRMMCRT, from the RBA’s own workbook), smoothed with a symmetric 60-day-half-life exponential kernel whose right-edge weights are renormalised; its key reports the unsmoothed latest target.",
      note: med ? "The median OECD country’s was " + f1(med.v) + "% in the year to " + monthYear(med.date.slice(0, 7)) + "." : "" },
    living,
    jobs: { lanes: [au(X.unemp.rows, "Australia"),
      au(X.youthUnemp && X.youthUnemp.rows, "Youth, aged 15–24", { id: "youth", abbr: "15–24", color: "var(--on)" }),
      oecd("oecdUnempMed", "OECD median"),
      fcLane(RBA.unemployment, X.unemp.rows.at(-1), RBA, { id: "rbaFc", abbr: "RBA", color: "var(--kb)" }),
      fcLane(TSY.unemployment, X.unemp.rows.at(-1), TSY, { id: "tsyFc", abbr: "Treasury", color: "var(--bt)", two: true })].filter(Boolean), forecastNote: "The RBA’s forecast is its November Statement’s, for the quarter’s average unemployment rate. Treasury’s is its December 2026 mid-year update’s, for the June-quarter rate through 2029–30. Each dashed connector from the latest reading is a visual bridge, not an observation.", head: unempHead(X.unemp.rows),
      note: "Youth means ages 15–24. Both Australian lines are each age group’s unemployed share of its own labour force. " + (umed ? "The median OECD country’s rate was " + f1(umed.v) + "% in " + monthYear(umed.date.slice(0, 7)) + "." : "") },
    underemployment: X.underemp && X.underemp.rows.length ? { lanes: [au(X.underemp.rows, "Underemployment")], head: unempHead(X.underemp.rows, "Underemployment"),
      note: "ABS Labour Force: people who have a job, want more hours, and could work them, as a share of everyone working or looking for work. They are not counted as unemployed." } : null,
    employmentShare: X.empPop && X.empPop.rows.length ? { lanes: [au(X.empPop.rows, "Australia"), oecd("oecdEmpMed", "OECD median")].filter(Boolean), head: empPopHead(X.empPop.rows),
      note: "ABS Labour Force: the employment to population ratio. It counts everyone aged 15 and over, including students and retired people, so an ageing population pulls it down over time. The grey line is the median OECD country’s, by quarter." } : null,
    employmentGrowth: X.employmentGrowth && X.employmentGrowth.rows.length ? {
      lanes: [au(X.employmentGrowth.rows, "Employment growth", { abbr: "Growth", color: "var(--bt)" }),
        fcLane(TSY.employment, X.employmentGrowth.rows.at(-1), { ...TSY, name: "Treasury employment growth", abbr: "Tsy. jobs" }, { id: "tsyEmployment", color: "var(--cy2)", two: true })].filter(Boolean),
      head: employmentGrowthHead(X.employmentGrowth.rows.at(-1)),
      note: "Employment is the mean of the three monthly ABS Labour Force readings in each complete quarter, seasonally adjusted. Growth compares that mean with the same quarter a year earlier; it is not an unemployment rate.",
      forecastNote: "Treasury’s MYEFO employment forecast is annual growth through the year to the June quarter, through June 2030. Its connector from the latest quarter is only a visual bridge, not an observation." } : null,
  };
}

/* the opening screen: three figures, each with what to set it against, each a link to its chart */
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
export function economyMarkup(E) {
  const stats = E.hero.stats.map((s) => '<a href="#' + s.to + '"><b>' + esc(s.v) + "</b><span>" + esc(s.label) + "</span><small>" + esc(s.when) + "</small>"
    + s.said.map((t) => "<em>" + esc(t) + "</em>").join("") + "</a>").join("");
  return { stats, tiles: tilesMarkup(E.tiles) };
}
