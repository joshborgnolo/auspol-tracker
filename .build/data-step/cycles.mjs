/* cycles.mjs: Events, and past terms lined up on the elections that opened them. */
import { JUR, ELECTIONS, EVENTS, dx, r1, ELECTION, fillSeries } from "./polls.mjs";
import { OPP_SPLICE_ISO } from "./averages.mjs";

/* ---- 9. events (chart markers) ----------------------------------------- */
export const events = EVENTS.map((e) => ({
  date: e.date, x: dx(e.date), short: e.short, label: e.label, desc: e.desc, major: !!e.major,
}));

/* ---- 10. historical cycles, aligned to each winning election ----------- */
export const MS_MONTH = 365.25 / 12;
export const monthsSince = (iso, eDate) => (new Date(iso) - new Date(eDate)) / 86400000 / MS_MONTH;
/* A month's value is the site's monthly construction: a house's repeat
   readings in the month count as sqrt(m), and each weighs its sample (`n`,
   where the archive has one – mostly it has none, so houses weigh the same)
   or `w0` (the leader nets weight houses equally, as the live panel does).
   Readings arrive already debiased where the measure is (debiasTerm).
   Points without a firm – the sitting term's monthly aggregates, built this
   way already – average as they are. */
export function monthOfReadings(b) {
  const waves = new Map();
  for (const p of b) if (p.firm) waves.set(p.firm, (waves.get(p.firm) || 0) + 1);
  let sw = 0, swx = 0;
  for (const p of b) {
    const w = (p.w0 ?? p.n ?? 1) / Math.sqrt(p.firm ? waves.get(p.firm) : 1);
    sw += w; swx += w * p.v;
  }
  return swx / sw;
}
export function cycleSeries(points, base, cap = 36) {
  const known = {}, buckets = {};
  for (const p of points) { if (p.v == null) continue; const k = Math.round(p.m); if (k < 0 || k > cap) continue; (buckets[k] ||= []).push(p); }
  for (const k of Object.keys(buckets)) known[k] = monthOfReadings(buckets[k]);
  if (base != null) known[0] = base;
  const maxM = Math.min(cap, Math.max(...Object.keys(known).map(Number)));
  const idxs = []; for (let i = 0; i <= maxM; i++) idxs.push(i);
  const filled = fillSeries(known, idxs);
  // Gaps BEFORE the first reading are not interpolation, they're invention:
  // fillSeries carries the earliest known value backwards, which drew Morrison
  // at +40 from the 2019 election when that is his April-2020 COVID rally – the
  // file then held one approval row for the whole first year of the term.
  // Leave them null so the line starts where the polling does.
  // (That hole was a gap in the DATA, not in the polling: the Newspoll and
  // Essential ratings from Jul 2019 on have since been entered, and the 2019
  // cycle now starts at m2. The rule stands regardless of who is missing.)
  const firstKnown = Math.min(...Object.keys(known).map(Number));
  /* `obs` marks the months a reading actually landed in, as opposed to the
     ones fillSeries drew a line across. The values either side of a gap are
     measured; the value IN it is the interpolation's own invention, and the
     chart dashes those segments rather than let a solid line assert a month
     nobody polled. `in known` and not a truthiness test: a net approval of
     exactly 0 is a real reading. */
  return { months: idxs, vals: idxs.map((i) => (i < firstKnown ? null : r1(filled[i]))),
           obs: idxs.map((i) => i >= firstKnown && i in known) };
}
/* Another jurisdiction carries only its sitting term until its own past
   terms are gathered (the /vic/ Past cycles tab is a follow-up): the term
   started by the baseline election, with each office's handovers as the
   splices the federal rows carry. */
function jurCycles() {
  const year = Number(ELECTION.date.slice(0, 4));
  const spl = (eras) => (eras.length > 1
    ? { isos: eras.slice(1).map((e) => e.from), names: eras.map((e) => e.name) } : null);
  const pmE = JUR.eras.alb, opE = JUR.eras.opp;
  const pmSpl = spl(pmE), oppSpl = spl(opE);
  return [{ year, gov: "alp", opp: "lnp", pm: pmE.map((e) => e.name).join(" → "), lead: pmE[pmE.length - 1].name,
    oppLead: opE.map((e) => e.name).join(" → "), current: true, eDate: ELECTION.date,
    ...(pmSpl ? { pmSpl } : {}), ...(oppSpl ? { oppSpl } : {}) }];
}
export const CYC_META = JUR ? jurCycles() : [
  /* Pre-1987 rows ship against the aeforecasts F2F Morgan import: their 2PP
     series is the IMPLIED last-election-flows figure (FLOW_ERAS in flows.mjs,
     tppEra-tagged rows), not anything Morgan itself published — the method
     note lives in cyclePollBases. ePrim/eTpp are the governing side's
     official result, filled in from the elections table below the array.
     The 1969 row was the trial extension of that pattern past 1972; the
     1961, 1963 and 1966 rows are the batch extension past it, and the
     1943–1958 rows the wartime-and-Menzies extension past that (the
     aeforecasts mirror's first federal row is 1943-06-01). Approval
     buckets stay empty this far back (no Gallup-audited PM ratings),
     which the approval consumers tolerate. */
  /* Menzies handed the Coalition premiership to Fadden on 29 Aug 1941;
     Curtin took Labor into government on 7 Oct. gov/opp remain the sides
     that OPENED the term, the same convention as 1974's dismissal:
     there is no promise that one side governed the whole time. APH
     Appendix 4 dates Fadden's opposition leadership from 8 Oct 1941. */
  { year: 1940, gov: "lnp", opp: "alp", pm: "Menzies → Fadden → Curtin", lead: "Menzies", oppLead: "Curtin → Fadden", eDate: "1940-09-21", src: 1943, appr: 1940,
    pmSpl: { isos: ["1941-08-29", "1941-10-07"], names: ["Menzies", "Fadden", "Curtin"] },
    oppSpl: { iso: "1941-10-08", names: ["Curtin", "Fadden"] } },
  /* Curtin died in office 5 Jul 1945; Forde's eight-day caretaker stint is
     folded into the handover the way no other row itemises a week-long
     commission. Fadden led the Coalition into the 1943 election and stood
     down after it; Menzies resumed on 22 Sep 1943 (APH shadow-ministry
     register) and led the opposition until 1949. */
  { year: 1943, gov: "alp", opp: "lnp", pm: "Curtin → Chifley", lead: "Curtin", oppLead: "Fadden → Menzies", eDate: "1943-08-21", src: 1946, appr: 1943,
    pmSpl: { iso: "1945-07-05", names: ["Curtin", "Chifley"] },
    oppSpl: { iso: "1943-09-22", names: ["Fadden", "Menzies"] } },
  { year: 1946, gov: "alp", opp: "lnp", pm: "Chifley", lead: "Chifley", oppLead: "Menzies", eDate: "1946-09-28", src: 1949, appr: 1946 },
  /* Chifley led Labor into the 1951 election and died on 13 Jun 1951;
     Evatt succeeded him on 20 Jun, so the handover belongs to the 1951
     term, not the 1949 one. */
  { year: 1949, gov: "lnp", opp: "alp", pm: "Menzies", lead: "Menzies", oppLead: "Chifley", eDate: "1949-12-10", src: 1951, appr: 1949 },
  { year: 1951, gov: "lnp", opp: "alp", pm: "Menzies", lead: "Menzies", oppLead: "Chifley → Evatt", eDate: "1951-04-28", src: 1954, appr: 1951,
    oppSpl: { iso: "1951-06-20", names: ["Chifley", "Evatt"] } },
  { year: 1954, gov: "lnp", opp: "alp", pm: "Menzies", lead: "Menzies", oppLead: "Evatt", eDate: "1954-05-29", src: 1955, appr: 1954 },
  { year: 1955, gov: "lnp", opp: "alp", pm: "Menzies", lead: "Menzies", oppLead: "Evatt", eDate: "1955-12-10", src: 1958, appr: 1955 },
  { year: 1958, gov: "lnp", opp: "alp", pm: "Menzies", lead: "Menzies", oppLead: "Evatt → Calwell", eDate: "1958-11-22", src: 1961, appr: 1958,
    oppSpl: { iso: "1960-03-07", names: ["Evatt", "Calwell"] } },
  { year: 1961, gov: "lnp", opp: "alp", pm: "Menzies", lead: "Menzies", oppLead: "Calwell", eDate: "1961-12-09", src: 1963, appr: 1961 },
  { year: 1963, gov: "lnp", opp: "alp", pm: "Menzies → Holt", lead: "Menzies", oppLead: "Calwell", eDate: "1963-11-30", src: 1966, appr: 1963,
    pmSpl: { iso: "1966-01-26", names: ["Menzies", "Holt"] } },
  { year: 1966, gov: "lnp", opp: "alp", pm: "Holt → McEwen → Gorton", lead: "Holt", oppLead: "Calwell → Whitlam", eDate: "1966-11-26", src: 1969, appr: 1966,
    pmSpl: { isos: ["1967-12-19", "1968-01-10"], names: ["Holt", "McEwen", "Gorton"] },
    oppSpl: { iso: "1967-02-08", names: ["Calwell", "Whitlam"] } },
  { year: 1969, gov: "lnp", opp: "alp", pm: "Gorton → McMahon", lead: "Gorton", oppLead: "Whitlam", eDate: "1969-10-25", src: 1972, appr: 1969,
    pmSpl: { iso: "1971-03-10", names: ["Gorton", "McMahon"] } },
  { year: 1972, gov: "alp", opp: "lnp", pm: "Whitlam", lead: "Whitlam", oppLead: "McMahon → Snedden", eDate: "1972-12-02", src: 1974, appr: 1972,
    oppSpl: { iso: "1972-12-20", names: ["McMahon", "Snedden"] } },
  /* The dismissal: Fraser was caretaker PM from 11 Nov 1975 to the 13 Dec
     election, with Whitlam leading the opposition — and the Morgan Gallup
     column rated them in those roles for those five weeks. Both offices
     split on the day, so the last month's readings sit on the right lines. */
  { year: 1974, gov: "alp", opp: "lnp", pm: "Whitlam → Fraser", lead: "Whitlam", oppLead: "Snedden → Fraser → Whitlam", eDate: "1974-05-18", src: 1975, appr: 1974,
    pmSpl: { iso: "1975-11-11", names: ["Whitlam", "Fraser"] },
    oppSpl: { isos: ["1975-03-21", "1975-11-11"], names: ["Snedden", "Fraser", "Whitlam"] } },
  /* Whitlam led the opposition for the whole 1975 term; Hayden replaced him
     on 22 Dec 1977, twelve days into the NEXT term — so the handover sits on
     the 1977 row, the way McMahon → Snedden (1972) and Shorten → Albanese
     (2019) do. It used to sit here dated 1977-02-10, a date nothing
     happened on. */
  { year: 1975, gov: "lnp", opp: "alp", pm: "Fraser", lead: "Fraser", oppLead: "Whitlam", eDate: "1975-12-13", src: 1977, appr: 1975 },
  { year: 1977, gov: "lnp", opp: "alp", pm: "Fraser", lead: "Fraser", oppLead: "Whitlam → Hayden", eDate: "1977-12-10", src: 1980, appr: 1977,
    oppSpl: { iso: "1977-12-22", names: ["Whitlam", "Hayden"] } },
  // Hawke took the leadership on 3 Feb 1983, the morning Fraser called the election
  { year: 1980, gov: "lnp", opp: "alp", pm: "Fraser", lead: "Fraser", oppLead: "Hayden → Hawke", eDate: "1980-10-18", src: 1983, appr: 1980,
    oppSpl: { iso: "1983-02-03", names: ["Hayden", "Hawke"] } },
  { year: 1983, gov: "alp", opp: "lnp", pm: "Hawke", lead: "Hawke", oppLead: "Fraser → Peacock", eDate: "1983-03-05", src: 1984, appr: 1983,
    oppSpl: { iso: "1983-03-11", names: ["Fraser", "Peacock"] } },
  { year: 1984, gov: "alp", opp: "lnp", pm: "Hawke", lead: "Hawke", oppLead: "Peacock → Howard", eDate: "1984-12-01", src: 1987, appr: 1984,
    oppSpl: { iso: "1985-09-05", names: ["Peacock", "Howard"] } },
  { year: 1987, gov: "alp", opp: "lnp", pm: "Hawke", lead: "Hawke", oppLead: "Howard → Peacock", eDate: "1987-07-11", src: 1990, appr: 1987,
    oppSpl: { iso: "1989-05-09", names: ["Howard", "Peacock"] } },
  { year: 1990, gov: "alp", opp: "lnp", pm: "Hawke → Keating", lead: "Hawke", oppLead: "Hewson", eDate: "1990-03-24", src: 1993, appr: 1990,
    pmSpl: { iso: "1991-12-19", names: ["Hawke", "Keating"] } },
  { year: 1993, gov: "alp", opp: "lnp", pm: "Keating", lead: "Keating", oppLead: "Hewson → Downer → Howard", eDate: "1993-03-13", src: 1996, appr: 1993,
    oppSpl: { isos: ["1994-05-23", "1995-01-30"], names: ["Hewson", "Downer", "Howard"] } },
  { year: 1996, gov: "lnp", opp: "alp", pm: "Howard", lead: "Howard", oppLead: "Beazley", eDate: "1996-03-02", src: 1998, appr: 1996 },
  { year: 1998, gov: "lnp", opp: "alp", pm: "Howard", lead: "Howard", oppLead: "Beazley", eDate: "1998-10-03", src: 2001, appr: 1998 },
  { year: 2001, gov: "lnp", opp: "alp", pm: "Howard", lead: "Howard", oppLead: "Beazley → Crean → Latham", eDate: "2001-11-10", src: 2004, appr: 2001,
    oppSpl: { isos: ["2001-11-22", "2003-12-02"], names: ["Beazley", "Crean", "Latham"] } },
  { year: 2004, gov: "lnp", opp: "alp", pm: "Howard", lead: "Howard", oppLead: "Latham → Beazley → Rudd", eDate: "2004-10-09", src: 2007, appr: 2004,
    oppSpl: { isos: ["2005-01-28", "2006-12-04"], names: ["Latham", "Beazley", "Rudd"] } },
  { year: 2007, gov: "alp", opp: "lnp", pm: "Rudd → Gillard", lead: "Rudd", oppLead: "Nelson → Turnbull → Abbott", eDate: "2007-11-24", src: 2010, appr: 2007,
    pmSpl: { iso: "2010-06-24", names: ["Rudd", "Gillard"] },
    oppSpl: { isos: ["2008-09-16", "2009-12-01"], names: ["Nelson", "Turnbull", "Abbott"] } },
  { year: 2010, gov: "alp", opp: "lnp", pm: "Gillard → Rudd", lead: "Gillard", oppLead: "Abbott", eDate: "2010-08-21", src: 2013, appr: 2010,
    pmSpl: { iso: "2013-06-27", names: ["Gillard", "Rudd"] } },
  { year: 2013, gov: "lnp", opp: "alp", pm: "Abbott → Turnbull", lead: "Abbott", oppLead: "Shorten", eDate: "2013-09-07", src: 2016, appr: 2013,
    pmSpl: { iso: "2015-09-15", names: ["Abbott", "Turnbull"] } },
  { year: 2016, gov: "lnp", opp: "alp", pm: "Turnbull → Morrison", lead: "Turnbull", oppLead: "Shorten", eDate: "2016-07-02", src: 2019, appr: 2016,
    pmSpl: { iso: "2018-08-24", names: ["Turnbull", "Morrison"] },
    oppSpl: { iso: "2019-05-27", names: ["Shorten", "Albanese"] } },
  /* Shorten → Albanese carries the iso here (like every other mid-term
     opposition change) because the preferred-PM pairing eras need it to
     name themselves; for the approval panels his era holds no post-
     election readings, so the eras collapse to one and nothing redraws. */
  { year: 2019, gov: "lnp", opp: "alp", pm: "Morrison", lead: "Morrison", oppLead: "Shorten → Albanese", eDate: "2019-05-18", src: 2022, appr: 2019,
    oppSpl: { iso: "2019-05-27", names: ["Shorten", "Albanese"] } },
  { year: 2022, gov: "alp", opp: "lnp", pm: "Albanese", lead: "Albanese", oppLead: "Dutton", eDate: "2022-05-21", src: 2025, appr: 2022 },
  { year: 2025, gov: "alp", opp: "lnp", pm: "Albanese", lead: "Albanese", oppLead: "Ley → Taylor", current: true, eDate: "2025-05-03",
    oppSpl: { iso: OPP_SPLICE_ISO, names: ["Ley", "Taylor"] } },
];
/* The opening result a term's vote lines anchor to is read from the one
   canonical home - the elections table in polls.json, whose alp/lnp primaries
   are the AEC two-decimal first-preference shares: ePrim is the governing
   side's primary and eTpp its two-party share at the election that STARTED
   the term. These used to be per-row literals above; they carried rounding,
   and three disagreed with the AEC figure outright (1996's Coalition primary
   sat at 46.9 against 47.25, 1998's at 39.2 against 39.52, and 1974's held
   the summary-table 44.9 that drops WA's National Alliance). */
for (const c of CYC_META) {
  const e = ELECTIONS["e" + c.year];
  c.ePrim = e[c.gov];
  c.eTpp = e["tpp_" + c.gov];
}
