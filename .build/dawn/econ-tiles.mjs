/* The economy page's second panel: twelve measures as tiles, coloured by how good or bad each is, with
   a replay of the term. Every tile in a view is judged by one yardstick, so a colour means the same
   thing on all of them:

   - own: where the figure sits among its own months since 1993 (the share of them it beats). Every
     tile has one, so this is the view the panel opens on.
   - oecd: its gap from the OECD figure for the same period, full colour at one standard deviation of
     the Australian figure since 1993. Only the measures with a fair OECD figure are coloured. Two
     have none. Underemployment: the OECD's nearest, involuntary part-time work, counts Australians who
     want more hours but, for most of Europe, only people who could not find a full-time job (its
     LFSNOTES_SOURCES, Table 4). New homes: its latest are for around 2022 (Affordable Housing Database,
     HM1.1). Confidence is compared on the OECD's own index of each, which is not the survey the own
     view shows.

   Official targets colour nothing. They are a line on the tiles that have one (TARGETS), because three
   quarters of the tiles have none.

   Growth is over a year, except productivity's, which is the average over ten: a year of it is
   mostly noise and revision. Its tile opens the chart's ten-year view.

   Real wages, real income, and GDP per person also say how far they have moved since the last quarter
   that ended before the election. That is a line, not the colour: at the start of a term it covers
   nothing. Five-year averages were tried for them and dropped, because the 2020 and 2021 lockdowns
   swing them (GDP per person's went from 0.7% to 2.3% to 0.5% inside a year).

   Which way is good: down for unemployment and underemployment, up for the rest, and two are judged by
   more than their own figure. Inflation is by its distance from 2.5%, the middle of the RBA's band, so
   very low inflation isn't read as good. Rents are by how much faster they rose than wages.

   Left out because another tile says it already, or says it better: youth unemployment (it has moved
   with unemployment, a correlation of 0.96 since 1993), and employment growth (it rises with the
   population). GP bulk billing is health policy, and keeps its chart. Migration, house prices, tax,
   spending and debt are left out: whether more of those is better is a matter of politics, or of
   whether the reader owns a home.

   Heads (tested in test-econ-tiles.mjs):
   - own: how many measures sit in the worse part of their record (below 45 in 100), and how many did
     at the election; the count of better ones instead (above 55) when they outnumber the worse.
   - oecd: how many are worse than the OECD, or better when those outnumber them; a gap under a tenth
     of a standard deviation is level, and counts for neither. */

export const FIRST_YEAR = 1993;
export const MIDDLE = [45, 55];
export const LEVEL = 0.1;

/* What governments and the RBA have said they are aiming for. `from` is the month a target was first
   published, so a replay never shows one early. */
export const TARGETS = {
  /* the RBA's band */
  band: [2, 3],
  /* Statement on Monetary Policy, November 2026, chapter 2: "we are increasing our assessment of the
     NAIRU to around 4¾ per cent". Its earlier Statements this term gave no figure. Check each new
     Statement (February, May, August, November).
     https://www.rba.gov.au/publications/smp/2026/nov/economic-conditions.html */
  fullEmployment: { v: "4¾%", from: "2026-11" },
  /* National Housing Accord: 1.2 million homes in the five years from July 2024
     https://treasury.gov.au/policy-topics/housing/accord */
  homes: { perYear: 240000, from: "2024-07" },
};

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const COUNT = ["none", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const count = (n) => COUNT[n] || String(n);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const f1 = (v) => (Math.round(Math.abs(v) * 10) ? (v < 0 ? "−" : "") : "") + Math.abs(v).toFixed(1);
const r2 = (v) => Math.round(v * 100) / 100;

/* id: the tile; tail: the end of its name, which a narrow tile has no room for; to and view: the chart it opens, and that chart's measure; change: a growth rate, so
   it is signed and dated "year to"; ten: an average over ten years, dated from its first */
export const TILES = [
  { id: "inflation", name: "Inflation", to: "inflation", unit: "%", change: true, plain: true, good: (v) => -Math.abs(v - 2.5) },
  { id: "unemployment", name: "Unemployment", to: "jobs", view: "unemployment", unit: "%", good: (v) => -v },
  { id: "under", name: "Underemployment", to: "jobs", view: "under", unit: "%", good: (v) => -v },
  { id: "share", name: "People with a job", to: "jobs", view: "share", unit: "%" },
  { id: "income", name: "Real income per person", to: "living", view: "hhdi", unit: "%", change: true, whole: true },
  { id: "wages", name: "Real wages", to: "living", view: "earn", unit: "%", change: true },
  { id: "rents", name: "Rents against wages", to: "living", view: "rents", unit: "%", change: true, good: (v) => -v },
  { id: "homes", name: "New homes per 1,000", tail: " people", to: "housing", view: "person", unit: "", change: true, plain: true },
  { id: "gdp", name: "GDP per person", to: "living", view: "gdppc", unit: "%", change: true, whole: true },
  { id: "productivity", name: "Productivity", to: "living", view: "prod", unit: "%", change: true, ten: true },
  { id: "consumers", name: "Consumer confidence", to: "consumers", unit: "", whole: true },
  { id: "businesses", name: "Business confidence", to: "businesses", unit: "", whole: true },
];

const nextMonth = (ym) => { const [y, m] = ym.split("-").map(Number); return m === 12 ? y + 1 + "-01" : y + "-" + String(m + 1).padStart(2, "0"); };
export function monthsBetween(a, b) { const out = []; for (let m = a; m <= b; m = nextMonth(m)) out.push(m); return out; }
/* a date as a chart's year-and-fraction, back to its month */
export const monthAt = (x) => { const y = Math.floor(x + 1e-6); return y + "-" + String(Math.min(12, Math.floor((x - y) * 12 + 1e-3) + 1)).padStart(2, "0"); };

/* the latest reading for a period that had ended by the month, or null before the first */
export function heldAt(rows, ym) {
  let out = null;
  for (const r of rows) { if (r.ym > ym) break; out = r; }
  return out;
}
/* the share of the record a reading beats, out of 100; a tie counts half */
export function beats(record, v) {
  const below = record.filter((q) => q < v).length, same = record.filter((q) => q === v).length;
  return 100 * (below + same / 2) / record.length;
}
export function ownLine(pc) {
  if (pc < 0.5) return "Its worst";
  if (pc > 99.5) return "Its best";
  if (pc >= MIDDLE[0] && pc <= MIDDLE[1]) return "The middle of its range";
  return pc < 50 ? "Worse than " + Math.min(99, Math.round(100 - pc)) + "% of the time" : "Better than " + Math.min(99, Math.round(pc)) + "% of the time";
}
/* what the figure is aiming for, on the tiles where something official says so */
export function targetLine(id, v, ym, homesBuilt = null) {
  if (id === "inflation") {
    const [lo, hi] = TARGETS.band, off = v > hi ? v - hi : v < lo ? lo - v : 0;
    const by = f1(off);
    return by === "0.0" ? "Within the 2–3% target" : by + (by === "1.0" ? " point " : " points ") + (v > hi ? "above" : "below") + " target";
  }
  if (id === "unemployment") return ym >= TARGETS.fullEmployment.from ? "Full employment: about " + TARGETS.fullEmployment.v : "";
  if (id === "homes" && homesBuilt != null && ym >= TARGETS.homes.from) {
    const short = Math.round(100 * (1 - homesBuilt / TARGETS.homes.perYear));
    return short > 0 ? short + "% short of Accord pace" : "On pace for the Accord";
  }
  return "";
}

const figure = (t, v) => (t.change && !t.plain && Math.round(Math.abs(v) * 10) && v > 0 ? "+" : "") + f1(v) + t.unit;
/* "year to Sep", with its year only where that isn't the year on show */
const when = (t, ym, shown) => (t.ten ? "a year since " + MON[+ym.slice(5) - 1] + " " + (ym.slice(0, 4) - 10) : (t.change ? "year to " : "") + MON[+ym.slice(5) - 1] + (ym.slice(0, 4) === shown.slice(0, 4) ? "" : " " + ym.slice(0, 4)));

/* how far a level has moved since the election; nothing until a quarter has ended after it */
export function sinceLine(levels, base, ym) {
  const was = levels && heldAt(levels, base), now = levels && heldAt(levels, ym);
  if (!was || !now || now.ym <= was.ym) return "";
  const s = f1(100 * (now.v / was.v - 1));
  return (s === "0.0" ? "No change" : (s[0] === "−" ? "" : "+") + s + "%") + " since the election";
}

const sides = (scores, lo, hi) => ({ worse: scores.filter((s) => s < lo).length, better: scores.filter((s) => s > hi).length, of: scores.length });
export function ownHead(now, then) {
  const a = sides(now, ...MIDDLE), b = sides(then, ...MIDDLE), k = a.better > a.worse ? "better" : "worse";
  const is = (a[k] === 1 ? " is " : " are ") + k + " than usual";
  return cap(count(a[k])) + " of " + a.of + " measures" + is
    + (a[k] === b[k] ? ", the same number as at the election" : ", " + (a[k] > b[k] ? "up" : "down") + " from " + count(b[k]) + " at the election");
}
export function oecdHead(scores) {
  const a = sides(scores, -LEVEL, LEVEL), k = a.better > a.worse ? "better" : "worse";
  return "Australia is " + k + " than the OECD on " + (a[k] === a.of ? "all " + count(a.of) : count(a[k]) + " of " + count(a.of)) + " measures";
}

/* what a reading is judged on: itself, or j where that is something else */
const judged = (r) => (r.j === undefined ? r.v : r.j);
/* series: { id: { rows: [{ ym, v, j?, line? }], oecd: [{ ym, v, j?, line? }] | null, built: [{ ym, v }] | null,
   levels: what sinceLine reads, side: the Australian rows the OECD's are set against, where not rows } }, oldest first.
   A cell is [figure, when, its line, its target, score], the score from -1 (worst) to 1 (best). */
export function econTiles(series, electionDate, asOf) {
  const start = electionDate.slice(0, 7), end = asOf.slice(0, 7), frames = monthsBetween(start, end);
  const own = [], oecd = [], late = [];
  const tiles = TILES.filter((t) => series[t.id] && series[t.id].rows.length).map((t) => {
    const S = series[t.id], good = t.good || ((v) => v);
    const since93 = (rows) => monthsBetween(FIRST_YEAR + "-01", end).map((ym) => heldAt(rows, ym)).filter((r) => r && r.ym >= FIRST_YEAR - 1 + "-01");
    const held = since93(S.rows), side = S.side || S.rows, spread = since93(side).map(judged);
    if (held.length < 120) throw new Error("economy tiles: " + t.id + " has under ten years on file");
    const record = held.map((r) => good(judged(r))), mean = spread.reduce((s, v) => s + v, 0) / spread.length;
    const sd = Math.sqrt(spread.reduce((s, v) => s + (v - mean) ** 2, 0) / spread.length);
    const first = +S.rows[0].ym.slice(0, 4);
    if (first > FIRST_YEAR) late.push({ name: t.name, year: first });
    /* polling day comes before its own month is out: the opening frame is what stood on the day */
    const reach = (ym) => (ym === start && +electionDate.slice(8) < 28 ? monthsBetween(FIRST_YEAR + "-01", ym).at(-2) : ym);
    const cellOwn = (ym) => {
      const r = heldAt(S.rows, reach(ym)), pc = beats(record, good(judged(r))), b = S.built && heldAt(S.built, reach(ym));
      return { pc, cell: [figure(t, r.v), when(t, r.ym, ym), ownLine(pc), r.line || sinceLine(S.levels, reach(start), r.ym) || targetLine(t.id, r.v, ym, b && b.v), r2((pc - 50) / 50)] };
    };
    const both = S.oecd ? S.oecd.map((o) => ({ ym: o.ym, o, a: side.find((r) => r.ym === o.ym) })).filter((q) => q.a) : [];
    const cellOecd = (ym) => {
      const r = heldAt(both, reach(ym));
      if (!r) { const o = cellOwn(ym).cell; return { cell: [o[0], o[1], "", "", null] }; }
      const s = (good(judged(r.a)) - good(judged(r.o))) / sd;
      return { s, cell: [figure(t, r.a.v), when(t, r.ym, ym), "OECD" + (t.whole ? " " : " median ") + figure(t, r.o.v), r.o.line || "", r2(Math.max(-1, Math.min(1, s)))] };
    };
    const o = frames.map(cellOwn), c = both.length ? frames.map(cellOecd) : null;
    own.push(o.map((q) => q.pc));
    if (c) oecd.push(c.at(-1).s);
    return { id: t.id, name: t.name, tail: t.tail || "", to: t.to, view: t.view || null, ten: !!t.ten, own: o.map((q) => q.cell), oecd: c ? c.map((q) => q.cell) : null };
  });
  const years = [...new Set(late.map((q) => q.year))].sort();
  const starts = late.length ? " (" + years.map((y) => y + " for " + late.filter((q) => q.year === y).map((q) => q.name.toLowerCase()).join(" and ")).join("; ") + ")" : "";
  return {
    frames, tiles,
    head: { own: ownHead(own.map((s) => s.at(-1)), own.map((s) => s[0])), oecd: oecdHead(oecd) },
    dek: { own: "Each measure against its own record since " + FIRST_YEAR, oecd: "Against the OECD’s figure for the same period" },
    note: {
      own: "Shares are of the months since January " + FIRST_YEAR + starts + ". Productivity growth is averaged over ten years. Inflation is judged by its distance from 2.5%, and rents by how much faster they rose than wages. Changes since the election start from the last quarter before it. Full employment is the RBA’s November 2026 estimate. Accord pace is 240,000 homes a year. Confidence is ANZ–Roy Morgan’s and NAB’s, smoothed. Migration, house prices, tax, spending, and debt are left out: whether more is better depends on whom you ask.",
      oecd: "Full colour is a gap of one standard deviation of the Australian figure since " + FIRST_YEAR + ". Income, GDP, and confidence are against the OECD as a whole, the rest against its median country. Productivity growth is averaged over ten years; the OECD’s is per worker, and Australia’s is per hour. Confidence is the OECD’s own index, where 100 is a country’s long-run average. Two tiles have no OECD figure that is recent and measured the same way.",
    },
  };
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
export const tileStyle = (s) => (s === null ? "" : "--k:" + Math.round(Math.abs(s) * 100) + "%;--e:var(--ec-" + (s < 0 ? "bad" : "good") + ")");
/* today's tiles, as the page opens; the page's script writes the same four lines when a view or the
   replay changes them */
export function tilesMarkup(T) {
  return T.tiles.map((t) => {
    const [v, w, line, target, s] = t.own.at(-1);
    return '<a class="ect" href="#' + t.to + '"' + (t.view ? ' data-view="' + t.view + '"' : "") + (t.ten ? ' data-lv="ten"' : "") + ' style="' + tileStyle(s) + '"><span class="ect-n">' + esc(t.name)
      + (t.tail ? "<i>" + esc(t.tail) + "</i>" : "") + '</span><span class="ect-f"><b>' + esc(v) + "</b><small>" + esc(w) + '</small></span><span class="ect-l">' + esc(line) + '</span><span class="ect-t">' + esc(target) + "</span></a>";
  }).join("");
}
