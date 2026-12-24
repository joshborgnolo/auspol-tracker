/* Tests for macro.mjs — the ABS/OECD extractor behind data/macro.json and
   the Economic sentiment panel's "Inflation & growth" view. Three stages:
     1. MACRO_LIB import: pure-helper pins (period parsing/ends, yoy
        derivation from an index, printed rows, key-part filtering).
     2. --fixture-dir subprocess: synthetic CSVs drive the whole pipeline in
        a temp cwd — splice + drift report, idempotency, and the band/drift
        GUARD trips exiting 2.
     3. Live structural pins on the committed data/macro.json (drift-tolerant:
        counts and spans are >=, cadence bounds are the extractor's own).
   Run: node .build/test-macro.mjs */
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MACRO = path.join(ROOT, ".build", "macro.mjs");

process.env.MACRO_LIB = "1";
const { xlsxSeriesRows, hhIncomeLevels, absPageChart, GINI, parseSdmxCsv, periodEnd, periodOrd, yoyFromLevels, printedRows, quarterMeans, financialYearGrowthRows, rbaCashSource, smoothRateRows, CASH_SMOOTH_DAYS, medianOf, medianCpiLane,
        parseReleaseTable1, spliceMedianLane, spliceAweLevels, sectorProductivity, monthAdd, absFiltered, ausGapLane,
        OECD_MEMBERS, MEMBER_NAMES, MED_MIN, targetOf, medianGapFor, spliceGapLane, DEV_MIN,
        rentWageMedians, MED_HANDOFF, MED_AGG_DRIFT, HANDOFF_DRIFT, MIN_ROWS, BAND, STALE_DAYS, macroOutageStatus } = await import("./macro.mjs");

/* ---------------------------------------------------------------- 1. pure */
{
  const doc = Object.fromEntries(Object.keys(STALE_DAYS).map((k) => [k, { rows: [{ date: "2026-12-01", v: 1 }] }]));
  const held = macroOutageStatus(doc, Date.parse("2026-12-23T00:00:00Z"));
  assert.equal(held.changed, false);
  assert.deepEqual(held.added.cpi, []);
  assert.deepEqual(held.blocked, ["abs"]);
  assert.equal(held.rows.cpi, 1);
  assert.equal(held.newest.cpi, "2026-12-01");
  assert.ok(!held.stale.includes("cpi"), "a short upstream outage does not invent a stale reading");
  const aged = macroOutageStatus(doc, Date.parse("2026-12-01T00:00:00Z") + (STALE_DAYS.cpi + 1) * 864e5);
  assert.ok(aged.stale.includes("cpi"), "the outage path keeps the ordinary stale-data alarm");
}
assert.deepEqual(quarterMeans([
  { date: "1978-02-28", v: 100 },
  { date: "1978-04-30", v: 180 },
  { date: "1978-05-31", v: 210 },
  { date: "1978-06-30", v: 240 },
  { date: "1978-07-31", v: 300 },
]), [{ date: "1978-06-30", v: 210 }], "complete three-month quarters only; incomplete edges never emit");
assert.deepEqual(financialYearGrowthRows([
  { date: "2024-09-30", v: 100 }, { date: "2024-12-31", v: 100 },
  { date: "2025-03-31", v: 100 }, { date: "2025-06-30", v: 100 },
  { date: "2025-09-30", v: 120 }, { date: "2025-12-31", v: 120 },
  { date: "2026-03-31", v: 120 }, { date: "2026-06-30", v: 120 },
]), [{ date: "2026-06-30", v: 20 }], "whole-financial-year levels mean 120 vs 100, not point-to-point growth");
assert.equal(periodEnd("2026-Q3"), "2026-09-30");
assert.equal(periodEnd("2026-Q1"), "2026-03-31");
assert.equal(periodEnd("2026-Q4"), "2026-12-31");
assert.equal(periodEnd("2026-02"), "2026-02-28");
assert.equal(periodEnd("2024-02"), "2024-02-29", "leap February counts");
assert.equal(periodEnd("2026-S1"), "2026-05-31", "the AWE semi-annual S1 is May");
assert.equal(periodEnd("2026-S2"), "2026-11-30", "and S2 November");
assert.equal(periodEnd("2026"), "2026-12-31", "a lone year ends at December");
assert.equal(periodEnd("junk"), null);
assert.equal(periodOrd("2026-Q3"), 2026 * 4 + 2);
assert.equal(periodOrd("2026-09"), 2026 * 12 + 8);
assert.equal(periodOrd("2026-S1"), 2026 * 12 + 4);
assert.equal(periodOrd("2026-S2"), 2026 * 12 + 10);
assert.equal(periodOrd("2026"), 2026 * 12 + 11);
assert.ok(Number.isNaN(periodOrd("junk")));

/* y/y of a steadily 1%-per-quarter index is 1.01^4−1 = 4.0604 → 4.1; the
   first four quarters carry no base and never emit */
{
  const quarter = (i) => `${2020 + Math.floor(i / 4)}-Q${(i % 4) + 1}`;
  const levels = Array.from({ length: 12 }, (_, i) => ({ TIME_PERIOD: quarter(i), OBS_VALUE: String(100 * Math.pow(1.01, i)) }));
  const rows = yoyFromLevels(levels, 4);
  assert.equal(rows.length, 8);
  assert.deepEqual(rows[0], { date: "2021-03-31", v: 4.1 });
  assert.deepEqual(rows.at(-1), { date: "2022-12-31", v: 4.1 });
}
/* y/y skips an ordinal whose prior-year observation is missing (the early
   1950s-shaped gap never invents a figure) */
{
  const levels = [
    { TIME_PERIOD: "2020-Q1", OBS_VALUE: "100" },
    { TIME_PERIOD: "2020-Q2", OBS_VALUE: "101" },
    // 2020-Q3/Q4 and 2021-Q1 missing
    { TIME_PERIOD: "2021-Q2", OBS_VALUE: "103" },
    { TIME_PERIOD: "2021-Q3", OBS_VALUE: "104" },
  ];
  const rows = yoyFromLevels(levels, 4);
  assert.deepEqual(rows, [{ date: "2021-06-30", v: 2.0 }], "only the paired quarter emits");
}
/* monthly frequency: months 13 and 14 of a fourteen-month series both emit */
{
  const levels = Array.from({ length: 14 }, (_, i) => {
    const y = 2020 + Math.floor(i / 12), m = (i % 12) + 1;
    return { TIME_PERIOD: `${y}-${String(m).padStart(2, "0")}`, OBS_VALUE: String(100 + i) };
  });
  const rows = yoyFromLevels(levels, 12);
  assert.deepEqual(rows, [{ date: "2021-01-31", v: 12.0 }, { date: "2021-02-28", v: 11.9 }]);
}
/* printed rows pass through sorted, periods only */
assert.deepEqual(printedRows([
  { TIME_PERIOD: "2026-Q2", OBS_VALUE: "1.9" },
  { TIME_PERIOD: "2026-Q1", OBS_VALUE: "1.7" },
  { TIME_PERIOD: "bad", OBS_VALUE: "x" },
]), [{ date: "2026-03-31", v: 1.7 }, { date: "2026-06-30", v: 1.9 }]);
/* the RBA workbook read requires the exact F1.1 monthly Cash Rate Target,
   units included, and keeps the workbook's publication date as provenance */
{
  const words = ["F1.1 INTEREST RATES AND YIELDS – MONEY MARKET", "Cash Rate Target", "Cash Rate Target; monthly average",
    "Monthly", "Per cent", "RBA", "01-Dec-2026", "FIRMMCRT"];
  const cell = (ref, i) => `<c r="${ref}" t="s"><v>${i}</v></c>`;
  const parts = (ss = words) => ({
    workbook: '<workbook><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>',
    rels: '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    sharedStrings: `<sst>${ss.map((s) => `<si><t>${s}</t></si>`).join("")}</sst>`,
    sheets: { "worksheets/sheet1.xml": `<worksheet><sheetData>
      <row r="1">${cell("A1", 0)}</row><row r="2">${cell("B2", 1)}</row><row r="3">${cell("B3", 2)}</row>
      <row r="4">${cell("B4", 3)}</row><row r="6">${cell("B6", 4)}</row><row r="9">${cell("B9", 5)}</row>
      <row r="10">${cell("B10", 6)}</row><row r="11">${cell("B11", 7)}</row>
      <row r="12"><c r="A12"><v>33116</v></c><c r="B12"><v>14</v></c></row>
      <row r="13"><c r="A13"><v>33146</v></c><c r="B13"><v>13.99</v></c></row>
      <row r="14"><c r="A14"><v>33177</v></c><c r="B14"><v>13.4347826086957</v></c></row>
      <row r="15"><c r="A15"><v>33207</v></c></row>
    </sheetData></worksheet>` },
  });
  assert.deepEqual(rbaCashSource(parts()), {
    rows: [{ date: "1990-08-31", v: 14 }, { date: "1990-09-30", v: 13.99 }, { date: "1990-10-31", v: 13.4347826086957 }],
    publishedAt: "2026-12-01",
  }, "raw workbook precision survives and a blank observation does not file");
  const badUnits = [...words]; badUnits[4] = "Basis points";
  assert.throws(() => rbaCashSource(parts(badUnits)), /identity\/units/);
  const badDate = [...words]; badDate[6] = "December 2026";
  assert.throws(() => rbaCashSource(parts(badDate)), /publication date/, "a missing parseable publication date is refused");
  const flat = Array.from({ length: 4 }, (_, i) => ({ date: `2026-0${i + 2}-28`, v: 4.5 }));
  assert.ok(smoothRateRows(flat).every((r) => r.v === 4.5), "renormalising edge weights holds a flat rate flat");
  const rows = [{ date: "2026-01-31", v: 0 }, { date: "2026-02-28", v: 10 }, { date: "2026-03-31", v: 20 }];
  const w = (d) => Math.exp(-Math.LN2 * d / CASH_SMOOTH_DAYS);
  assert.equal(smoothRateRows(rows).at(-1).v, Math.round((10 * w(31) + 20) / (w(59) + w(31) + 1) * 100) / 100,
    "right edge averages available observations and normalises only their weights");
}
/* key-part filter rides the column names, never the positions */
assert.equal(absFiltered(parseSdmxCsv(
  "DATAFLOW,MEASURE,INDEX,TSEST,REGION,FREQ,TIME_PERIOD,OBS_VALUE\n" +
  "ABS:CPI(2.0.0),1,10001,10,50,Q,2026-Q3,178.5\n" +
  "ABS:CPI(2.0.0),1,999904,20,50,Q,2026-Q3,142.1\n" +
  "ABS:CPI(2.0.0),3,10001,10,50,Q,2026-Q3,4.3\n"
), { MEASURE: 1, INDEX: 10001, TSEST: 10, REGION: 50 }).length, 1);
/* medianOf: odd takes the middle, even the middle pair's mean */
assert.equal(medianOf([7]), 7);
assert.equal(medianOf([3, 1, 2]), 2);
assert.equal(medianOf([1, 2, 3, 4]), 2.5);
/* the OECD member median: a month files only at MED_MIN or more members;
   aggregates and non-members never count */
{
  const m = (area, v, t = "2020-01") => ({ REF_AREA: area, TIME_PERIOD: t, OBS_VALUE: String(v) });
  const grid = (n) => Array.from({ length: n }, (_, i) => m([...OECD_MEMBERS][i], 1 + i));
  assert.equal(medianCpiLane(grid(20)).length, 0, `below MED_MIN (${MED_MIN}) the month never files`);
  const lane = medianCpiLane([...grid(26), m("G20", 99), m("XXX", 55), m("usa", 77)]);
  assert.equal(lane.length, 1);
  assert.equal(lane[0].date, "2020-01-31");
  assert.ok(Math.abs(lane[0].v - 13.5) < 0.05, `median of 1..26 → 13.5 (got ${lane[0].v})`);
}
assert.equal(monthAdd("2025-12", 2), "2026-02");
assert.equal(monthAdd("2025-11", 2), "2026-01");
assert.equal(monthAdd("2026-11", -2), "2026-09");

/* targetOf: segments engage at their fromRef and are null beforehand;
   band targets land at their midpoints; Denmark rides the peg */
assert.equal(targetOf("NZL", "1990-03"), null);
assert.equal(targetOf("NZL", "1990-04"), 1);
assert.equal(targetOf("NZL", "1998-01"), 1.5);
assert.equal(targetOf("NZL", "2002-09"), 2);
assert.equal(targetOf("AUS", "1996-08"), 2.5, "the RBA's 2–3% at its midpoint");
assert.equal(targetOf("USA", "2011-12"), null, "the Fed declares no target before Jan 2012");
assert.equal(targetOf("USA", "2012-01"), 2);
assert.equal(targetOf("DNK", "2020-01"), null, "Denmark pegs the krone — never in the gap line");
/* medianGapFor: the median of (print − target midpoint) over members
   with BOTH, floored at DEV_MIN */
{
  const figs = { AUS: 4.3, JPN: 2.1, DNK: 9.9 };
  assert.equal(medianGapFor(figs, "2013-06"), null, "0–2 targeters cannot fill a median month");
}
{
  const figs = {};
  // 16 members incl. Denmark — the peg never carries a target, so exactly
  // DEV_MIN=15 ride the deviation
  [...OECD_MEMBERS].slice(0, DEV_MIN + 1).forEach((iso, i) => (figs[iso] = 3.0 + i));
  const g = medianGapFor(figs, "2026-06");
  assert.ok(g && g.n === DEV_MIN, `a ${DEV_MIN}-member month files (n? ${g && g.n})`);
  assert.ok(Number.isFinite(g.v));
}
/* spliceGapLane: DF era ≤ Dec 2025, store era past it, overlap refs
   re-drifted for the handoff; floats land near, not on, my arithmetic */
{
  const sdmx = [{ date: "2025-12-31", v: 2.4 }, { date: "2026-01-31", v: 99 }];
  const figs = Object.fromEntries([...OECD_MEMBERS].slice(0, 25).map((iso, i) => [iso, 3.35 + 0.1 * i]));
  const s = spliceGapLane(sdmx, { releases: {
    "2025-12": { median: 2.4, figures: figs },
    "2026-01": { median: 2.3, figures: figs },
  } });
  assert.deepEqual(s.rows.map((x) => x.date), ["2025-12-31", "2026-01-31"], "_store-era rows splice past DF's future rows");
  assert.ok(Math.abs(s.rows[1].v - 2.55) < 0.06, `25 members 3.35+0.1i vs Dec-2025 targets → ~2.55 (got ${s.rows[1].v})`);
  assert.ok(Math.abs(s.handoff - 0.15) < 0.06, `overlap drift ~|2.55−2.4| (got ${s.handoff})`);
}

/* ausGapLane: headline minus the RBA band midpoint, opening with the
   band's adoption quarter and riding the printed monthly era afterwards */
{
  const q = (d, v) => ({ date: d, v });
  const rows = ausGapLane(
    [q("1990-03-31", 8.0), q("1996-06-30", 3.1), q("1996-09-30", 2.0), q("2025-03-31", 1.9)],
    [q("2025-04-30", 3.0), q("2025-05-31", 2.8)]
  );
  assert.deepEqual(rows.map((x) => x.date), ["1996-09-30", "2025-03-31", "2025-04-30", "2025-05-31"], "only the target era rides; quarters stop at the monthly seam");
  assert.deepEqual(rows[0], { date: "1996-09-30", v: -0.5 }, "2.0 − 2.5 at the adoption quarter");
  assert.equal(rows.at(-1).v, 0.3);
  assert.equal(ausGapLane([], []).length, 0, "no CPI era, no deviation");
}

/* parseReleaseTable1: a synthetic standard-edition release — 26 members at
   2.0+i/10 → median 3.3 (3.25 rounds away from zero); the OECD print
   cross-checks within MED_AGG_DRIFT; aggregate rows and `..` cells never
   enter the median; kerning gaps inside names ("Norw ay") and footnote
   numbers strip clean. cols=17 builds the year-end (average-column)
   edition with the headline at the shifted offset. */
const MED26 = [...OECD_MEMBERS].slice(0, 26);
const relText = ({ agg = "4.0", cols = 16, kGap = false, drop = 0 } = {}) => {
  const myy = cols === 16 ? ["Mar-25", "Feb-26", "Mar-26"] : ["Dec-24", "Nov-25", "Dec-25"];
  const mon = myy[2] === "Mar-26" ? "March 2026" : "December 2025";
  const k = cols === 16 ? 2 : 4;
  const headAvg = cols === 17 ? ["2024", "2025"] : [];
  const mkrow = (vk) => Array.from({ length: cols }, (_, i) => (i === k ? String(vk) : "…")).join("   ");
  const rows = [
    "Consumer Prices, OECD – Updated: 6 May 2026",
    "Table 1 – CPI and HICP, OECD countries and zone aggregates",
    mon + ", year-on-year inflation rate (%) and contributions to year-on-year CPI inflation (percentage points)",
    "        CPI and HICP heading words with no dates on this line",
    "      " + [...headAvg, ...myy, ...myy, ...myy].join("     ") + "   more heading text",
    "     OECD    " + mkrow(agg),
    "     G7 2    " + mkrow("3.0"),
  ];
  let i = 0;
  for (const iso of MED26) {
    let name = MEMBER_NAMES[iso];
    if (kGap && name === "Germany") name = "Germ any";
    const v = 2.0 + 0.1 * i++;
    rows.push("     " + name + (iso === "CAN" ? " 4, 5" : "") + "   " + mkrow(v.toFixed(1)));
  }
  for (let d = 0; d < drop; d++) rows.pop();
  rows.push("Table 2 – Consumer prices, All items, Food, Energy & All items excluding food & energy, selected countries");
  return rows.join("\n");
};
{
  const p = parseReleaseTable1(relText());
  assert.ok(p, "standard edition parses");
  assert.equal(p.ref, "2026-03");
  assert.equal(Object.keys(p.figures).length, 26);
  assert.ok(!("G7" in p.figures) && !("OECD" in p.figures), "aggregate rows never enter the median");
  assert.equal(p.median, 3.3, "26 members 2.0..4.5 → median of the 13th/14th 3.25 rounds away from zero");
  assert.equal(p.oecd, 4.0);
  assert.ok(Math.abs(p.figures.CAN - 2.3) < 1e-9, `footnote numbers strip before the cells (CAN 4th member → 2.3, got ${p.figures.CAN})`);
}
{
  const p = parseReleaseTable1(relText({ kGap: true }));
  assert.ok(p && Math.abs(p.figures.DEU - (2.0 + 0.1 * MED26.indexOf("DEU"))) < 1e-9, "kerning-gap name still matches");
}
{
  const p = parseReleaseTable1(relText({ cols: 17 }));
  assert.ok(p, "year-end (annual-average) edition parses");
  assert.equal(p.ref, "2025-12");
  assert.equal(p.median, 3.3, "headline column found at the average-edition offset");
}
assert.equal(parseReleaseTable1(relText({ drop: 1, agg: "9.0" })), null, `median-vs-OECD drift beyond ${MED_AGG_DRIFT} rejects (column shift)`);
assert.equal(parseReleaseTable1(relText({ drop: 3 })), null, `under-${MED_MIN} members never files`);
assert.equal(parseReleaseTable1("no table anywhere"), null, "no Table 1 → null");
/* splice: DF_PRICES_ALL owns ≤ Dec 2025, the store extends past it;
   overlap refs recompute their medians for the handoff check */
{
  const sdmx = [{ date: "2025-11-30", v: 2.7 }, { date: "2025-12-31", v: 2.7 }, { date: "2026-01-31", v: 99 }];
  // odd-count middles so the committed median field and the recomputation
  // agree exactly: 25 members centred on the 13th
  const figs = (mid) => Object.fromEntries(MED26.slice(0, 25).map((iso, i) => [iso, mid - 1.2 + 0.1 * i]));
  const store = { releases: {
    "2025-12": { median: 2.8, figures: figs(2.8) },
    "2026-01": { median: 4.3, figures: figs(4.3) },
  } };
  const s = spliceMedianLane(sdmx, store);
  assert.deepEqual(s.rows.map((x) => x.date), ["2025-11-30", "2025-12-31", "2026-01-31"], "future SDMX rows are cut, store era spliced");
  assert.equal(s.rows.at(-1).v, 4.3);
  assert.ok(Math.abs(s.handoff - 0.1) < 1e-9, `overlap drift |2.8−2.7| = 0.1 (got ${s.handoff})`);
  assert.equal(s.corrupt.length, 0);
  const bad = spliceMedianLane(sdmx, { releases: { "2026-01": { median: 9.9, figures: figs(4.3) } } });
  assert.deepEqual(bad.corrupt, ["2026-01"], "a committed median ≠ its own figures is corrupt");
}
/* the household income account workbook: the series is found by its
   named range, never by column position; column A's Excel serials are the
   quarters (46174 = 2026-06-01, the ABS's quarter stamp); rows outside the
   range and string cells are skipped; a non-quarter month refuses */
{
  const workbook = `<workbook><sheets><sheet name="Index" sheetId="3" r:id="rId1"/><sheet name="Data1" sheetId="1" r:id="rId2"/></sheets>` +
    `<definedNames><definedName name="A2302939L">Data1!$C$1:$C$10,Data1!$C$11:$C$12</definedName>` +
    `<definedName name="A2302939L_Data">Data1!$C$11:$C$12</definedName></definedNames></workbook>`;
  const rels = `<Relationships><Relationship Id="rId2" Type="x/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId1" Type="x/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`;
  const sheet = (aSerial2) => `<sheetData><row r="10"><c r="A10" t="s"><v>3</v></c><c r="C10" t="s"><v>4</v></c></row>` +
    `<row r="11" spans="1:3"><c r="A11" s="9"><v>46082</v></c><c r="B11"><v>1</v></c><c r="C11" s="8"><v>390000</v></c></row>` +
    `<row r="12"><c r="A12" s="9"><v>${aSerial2}</v></c><c r="B12"><v>2</v></c><c r="C12" s="8"><v>395500</v></c></row>` +
    `<row r="13"><c r="A13"><v>46266</v></c><c r="C13"><v>1</v></c></row></sheetData>`;
  const rows = xlsxSeriesRows({ workbook, rels, sheets: { "worksheets/sheet2.xml": sheet(46174), "worksheets/sheet1.xml": "" } }, "A2302939L");
  assert.deepEqual(rows, [{ TIME_PERIOD: "2026-Q1", OBS_VALUE: "390000" }, { TIME_PERIOD: "2026-Q2", OBS_VALUE: "395500" }]);
  assert.deepEqual(xlsxSeriesRows({ workbook, rels, sheets: { "worksheets/sheet2.xml": sheet(46143) } }, "A2302939L", true).map((q) => q.TIME_PERIOD), ["2026-03", "2026-05"], "a monthly series keeps its months");
  assert.throws(() => xlsxSeriesRows({ workbook, rels, sheets: { "worksheets/sheet2.xml": sheet(46143) } }, "A2302939L"), /not a quarter's last month/);
  assert.throws(() => xlsxSeriesRows({ workbook, rels, sheets: {} }, "A9999999X"), /names no A9999999X_Data/);
}
/* rents against wages: whole-private-sector earnings before manufacturing's, one series at both ends of
   the year, only countries with both, and no median under 25 of them */
{
  const cs = [...OECD_MEMBERS].slice(0, 26), rent = [], ear = [];
  cs.forEach((c, i) => {
    rent.push({ REF_AREA: c, TIME_PERIOD: "2026-Q1", OBS_VALUE: "4" }, { REF_AREA: c, TIME_PERIOD: "2025-Q4", OBS_VALUE: "9" });
    for (const [a, s, was, now] of [["C", "S1", 100, 150], ["_Z", "S1D", 100, 104]]) if (i || a === "C") ear.push({ REF_AREA: c, ACTIVITY: a, SECTOR: s, ADJUSTMENT: "Y", TIME_PERIOD: "2025-Q1", OBS_VALUE: String(was) }, { REF_AREA: c, ACTIVITY: a, SECTOR: s, ADJUSTMENT: "Y", TIME_PERIOD: "2026-Q1", OBS_VALUE: String(now) });
  });
  assert.deepEqual(rentWageMedians(rent, ear), { rent: [{ date: "2026-03-31", v: 4 }], wage: [{ date: "2026-03-31", v: 4 }], gap: [{ date: "2026-03-31", v: 0 }] });
  assert.deepEqual(rentWageMedians(rent.filter((r) => cs.indexOf(r.REF_AREA) < 24), ear).gap, []);
}
/* real household income per person = GDI ÷ (HFCE current ÷ volume) ÷
   (GDP ÷ GDP per capita): $2,000m over a deflator of 1.25 over a
   population of 1m (GDP $50,000m ÷ $50,000 a head) is $1,600 a head; a
   quarter missing any input drops out */
{
  const r = (t, v, m) => ({ TIME_PERIOD: t, OBS_VALUE: String(v), ...(m ? { MEASURE: m } : {}) });
  const lv = hhIncomeLevels([r("2026-Q1", 2000), r("2026-Q2", 2100)],
    [r("2026-Q1", 1250, "C"), r("2026-Q1", 1000, "VCH"), r("2026-Q2", 1300, "C")],
    [r("2026-Q1", 50000), r("2026-Q2", 50000)], [r("2026-Q1", 50000), r("2026-Q2", 50000)]);
  assert.equal(lv.length, 1, "2026-Q2 has no chain-volume consumption and drops");
  assert.equal(lv[0].TIME_PERIOD, "2026-Q1");
  assert.ok(Math.abs(+lv[0].OBS_VALUE - 1600) < 1e-9);
}
/* absPageChart: the ABS page's hidden chart data, found by caption and
   column header, financial years filed at 30 June, 3dp as printed */
{
  const block = (cap, heads, data) => `<div class="chart-data-wrapper"><pre class="chart-caption">${cap}</pre><pre class="chart-headers">${JSON.stringify(heads).replace(/"/g, "&quot;")}</pre><pre class="chart-data">${JSON.stringify(data).replace(/"/g, "&quot;")}</pre></div>`;
  const html = block("Gini coefficient for wealth (a)", ["", "HILDA (b)", "SIH (c)"], [["2002-03"], [[0.6289]], [[null]]])
    + block("Gini coefficient for income (a)", ["", "HILDA (b)", "SIH (c)"], [["2002-03", "2003-04", "1999-00"], [[0.2992], [0.2896], [null]], [[null], [0.306], [0.31]]]);
  assert.deepEqual(absPageChart(html, GINI.hilda.caption, GINI.hilda.column), [{ date: "2003-06-30", v: 0.299 }, { date: "2004-06-30", v: 0.29 }], "the income chart, not the wealth one; HILDA's 4dp at the printed 3dp");
  assert.deepEqual(absPageChart(html, /^Gini coefficient for income\b/, /^SIH\b/), [{ date: "2004-06-30", v: 0.306 }, { date: "2000-06-30", v: 0.31 }], "nulls skipped; 1999-00 ends in 2000");
  assert.throws(() => absPageChart(html, /^Graph \d+\. Gini/, /^Gini coefficient$/), /no chart captioned/);
  assert.throws(() => absPageChart(html, GINI.hilda.caption, /^Nope$/), /no column/);
  assert.throws(() => absPageChart(block("Gini coefficient for income", ["", "HILDA"], [["2002"], [[0.3]]]), GINI.hilda.caption, GINI.hilda.column), /not a financial year/);
}
/* AWE's quarterly archive and half-year current era join by REFERENCE
   month, not by counting observations; the current print owns May 2012 */
{
  const cpi = [];
  for (let y = 2011; y <= 2012; y++) for (let q = 1; q <= 4; q++) cpi.push({ TIME_PERIOD: `${y}-Q${q}`, OBS_VALUE: "100" });
  const archive = [[1, 100], [2, 110], [3, 120], [4, 130]].map(([q, v]) => ({ TIME_PERIOD: `2011-Q${q}`, OBS_VALUE: String(v) }))
    .concat([[1, 140], [2, 150]].map(([q, v]) => ({ TIME_PERIOD: `2012-Q${q}`, OBS_VALUE: String(v) })));
  const current = [{ TIME_PERIOD: "2012-S1", OBS_VALUE: "151" }, { TIME_PERIOD: "2012-S2", OBS_VALUE: "160" }];
  const levels = spliceAweLevels(archive, current, cpi);
  assert.deepEqual(levels.map((r) => r.TIME_PERIOD), ["2011-02", "2011-05", "2011-08", "2011-11", "2012-02", "2012-05", "2012-11"]);
  assert.equal(levels.find((r) => r.TIME_PERIOD === "2012-05").OBS_VALUE, "151", "the current May 2012 print wins the archive overlap");
  assert.deepEqual(yoyFromLevels(levels, 12)[1], { date: "2012-05-31", v: 37.3 }, "May's annual change pairs with the archived May 2011 print");
}
/* sector productivity: dollars an hour, only quarters holding every industry in both feeds, hours in thousands */
{
  const g = (q, c, v) => ({ TIME_PERIOD: q, INDUSTRY: c, OBS_VALUE: String(v) });
  const h = (q, c, v, m = "3") => ({ TIME_PERIOD: q, LABOURACCT_IND: c, OBS_VALUE: String(v), UNIT_MULT: m });
  const gva = [g("2026-Q1", "O", 600), g("2026-Q1", "P", 400), g("2026-Q2", "O", 700)];
  const hrs = [h("2026-Q1", "O", 5000), h("2026-Q1", "P", 5000), h("2026-Q2", "O", 5000), h("2026-Q2", "P", 5000)];
  assert.deepEqual(sectorProductivity(gva, hrs, ["O", "P"]), [{ TIME_PERIOD: "2026-Q1", OBS_VALUE: "100" }], "$1,000m over 10m hours is $100 an hour; a quarter missing an industry drops out");
  assert.throws(() => sectorProductivity(gva, [h("2026-Q1", "O", 5000, "0")], ["O"]), /thousands/, "hours not in thousands trips the guard");
}
console.log("1. pure helpers: OK");

/* ------------------------------------------------------- 2. full pipeline */
const tmp = fs.mkdtempSync(path.join(fs.realpathSync.native ? "/tmp/" : "/tmp/", "macro-test-"));
fs.mkdirSync(path.join(tmp, "data"));
const FIX = path.join(tmp, "fixtures");
fs.mkdirSync(FIX);
const run = (dir, extra = {}) => {
  const env = { ...process.env, ...extra };
  delete env.MACRO_LIB;
  let out = "", status = 0;
  const cwd = extra.CWD || tmp;
  fs.mkdirSync(path.join(cwd, "data"), { recursive: true });
  try { out = execFileSync("node", [MACRO, "--fixture-dir", dir], { cwd, encoding: "utf8", env, timeout: 120000 }); }
  catch (e) { status = e.status; out = (e.stdout || "") + (e.stderr || ""); }
  return { out, status };
};
const qIso = (year, q) => `${year}-Q${q}`;
/* synthetic fixtures with EXACT known shapes:
   - CPI index: 263 quarters 1961-Q1→2026-Q3, index 3.5 * 1.011^(i) → the
     y/y of every quarter rounds to 4.5
   - printed monthly CPI: 9 months of the complete-monthly era, drifting
     0.1–0.4pt off the derived quarterly line (inside the handoff guard)
   - GDP-pc levels: 210 quarters 1974-Q1→2026-Q2, *1.005^q → y/y 2.0
   - RNNDI-pc levels: 210 quarters 1974-Q1→2026-Q2, *1.006^q → y/y 2.4
   - unemployment rate: 584 months 1978-02→2026-09, constant 4.44567…
     (ABS-shaped 8-decimal precision → the lane rounds to the published
     4.4)
   - OECD CPI: one merged all-areas feed — the OECD aggregate (68 printed
     months) plus a 26-member, 846-month grid for the median lane
     (member i = 2.0+0.2i → every month's median 4.5, constant); the
     same grid rides CB_TARGETS for the deviation lane, whose 1999-09
     start (15 with-both members) and medians are pinned below
   - OECD GDP: 186 printed quarters */
const absIdxCsv = (() => {
  const rows = ["DATAFLOW,MEASURE,INDEX,TSEST,REGION,FREQ,TIME_PERIOD,OBS_VALUE,UNIT_MEASURE,OBS_STATUS,DECIMALS,OBS_COMMENT"];
  let y = 1961, q = 1;
  for (let i = 0; i < 263; i++) {
    rows.push(`ABS:CPI(2.0.0),1,10001,10,50,Q,${qIso(y, q)},${(3.5 * Math.pow(1.011, i)).toFixed(3)},,,,`);
    if (++q === 5) { q = 1; y++; }
  }
  return rows.join("\n") + "\n";
})();
const absMonthlyCpiCsv = (printed) => [
  "DATAFLOW,MEASURE,INDEX,TSEST,REGION,FREQ,TIME_PERIOD,OBS_VALUE,UNIT_MEASURE,OBS_STATUS,DECIMALS,OBS_COMMENT,BASE_PERIOD",
  ...printed.map((v, i) => `ABS:CPI(2.0.0),3,10001,10,50,M,2026-${String(i + 1).padStart(2, "0")},${v},PCT,,1,,17`),
].join("\n") + "\n";
const absGdpCsv = (() => {
  const rows = ["DATAFLOW,MEASURE,DATA_ITEM,TSEST,REGION,FREQ,TIME_PERIOD,OBS_VALUE,UNIT_MEASURE,UNIT_MULT,OBS_STATUS,OBS_COMMENT"];
  let y = 1974, q = 1;
  for (let i = 0; i < 210; i++) {
    rows.push(`ABS:ANA_AGG(1.0.0),M1,GPM_PCA,20,AUS,Q,${qIso(y, q)},${(20000 * Math.pow(1.005, i)).toFixed(2)},,,,`);
    if (++q === 5) { q = 1; y++; }
  }
  return rows.join("\n") + "\n";
})();
/* the household income lane's inputs, 1974-Q1 → 210 quarters: GDP
   300,000·1.007^i over the GDP-per-capita fixture's 20,000·1.005^i is the
   population; consumption volume 100,000·1.006^i at a deflator of
   0.5·1.01^i; disposable income 60,000·1.015^i. Real income a head is then
   8,000·HH_R^i, HH_R = 1.015·1.005/(1.01·1.007). */
const HH_R = (1.015 * 1.005) / (1.01 * 1.007);
const qRows = (n, f) => { const out = []; let y = 1974, q = 1; for (let i = 0; i < n; i++) { out.push(f(qIso(y, q), i)); if (++q === 5) { q = 1; y++; } } return out; };
const absGdpTotCsv = ["DATAFLOW,MEASURE,DATA_ITEM,TSEST,REGION,FREQ,TIME_PERIOD,OBS_VALUE,UNIT_MEASURE,UNIT_MULT,OBS_STATUS,OBS_COMMENT",
  ...qRows(210, (t, i) => `ABS:ANA_AGG(1.0.0),M1,GPM,20,AUS,Q,${t},${300000 * Math.pow(1.007, i)},AUD,6,,`)].join("\n") + "\n";
const absNominalGdpCsv = ["DATAFLOW,MEASURE,DATA_ITEM,TSEST,REGION,FREQ,TIME_PERIOD,OBS_VALUE,UNIT_MEASURE,UNIT_MULT,OBS_STATUS,OBS_COMMENT",
  ...qRows(210, (t, i) => `ABS:ANA_AGG(1.0.0),M3,GPM,20,AUS,Q,${t},${400000 * Math.pow(1.01, i)},AUD,6,,`)].join("\n") + "\n";
const absHfceCsv = ["DATAFLOW,MEASURE,DATA_ITEM,SECTOR,TSEST,REGION,FREQ,TIME_PERIOD,OBS_VALUE,UNIT_MEASURE,UNIT_MULT,OBS_STATUS,OBS_COMMENT",
  ...qRows(210, (t, i) => `ABS:ANA_EXP(1.0.0),VCH,FCE,PHS,20,AUS,Q,${t},${100000 * Math.pow(1.006, i)},AUD,6,,`),
  ...qRows(210, (t, i) => `ABS:ANA_EXP(1.0.0),C,FCE,PHS,20,AUS,Q,${t},${100000 * Math.pow(1.006, i) * 0.5 * Math.pow(1.01, i)},AUD,6,,`)].join("\n") + "\n";
const absHhGdiCsv = ["TIME_PERIOD,OBS_VALUE", ...qRows(210, (t, i) => `${t},${60000 * Math.pow(1.015, i)}`)].join("\n") + "\n";
const absRnndiCsv = (() => {
  const rows = ["DATAFLOW,MEASURE,DATA_ITEM,TSEST,REGION,FREQ,TIME_PERIOD,OBS_VALUE,UNIT_MEASURE,UNIT_MULT,OBS_STATUS,OBS_COMMENT"];
  let y = 1974, q = 1;
  for (let i = 0; i < 210; i++) {
    rows.push(`ABS:ANA_AGG(1.0.0),M1,NNDI_PCA,20,AUS,Q,${qIso(y, q)},${(14000 * Math.pow(1.006, i)).toFixed(2)},,,,`);
    if (++q === 5) { q = 1; y++; }
  }
  return rows.join("\n") + "\n";
})();
/* 584 monthly unemployment-rate rows 1978-02→2026-09, the LF download's
   own 8-decimal shape — downstream rounding to the published 1dp is the
   lane's job and is pinned below */
const absUnempCsv = (() => {
  const rows = ["DATAFLOW,MEASURE,SEX,AGE,TSEST,REGION,FREQ,TIME_PERIOD,OBS_VALUE,UNIT_MEASURE,UNIT_MULT,OBS_STATUS,OBS_COMMENT,DECIMALS"];
  let y = 1978, m = 2;
  for (let i = 0; i < 584; i++) {
    rows.push(`ABS:LF(1.0.0),M13,3,1599,20,AUS,M,${y}-${String(m).padStart(2, "0")},4.44567890,PCT,0,,,1`);
    if (++m === 13) { m = 1; y++; }
  }
  return rows.join("\n") + "\n";
})();
const absYouthUnempCsv = absUnempCsv.replaceAll("ABS:LF(", "ABS:LF_AGES(").replaceAll(",1599,", ",1524,").replaceAll("4.44567890", "12.34567890");
const absEmploymentCsv = absUnempCsv.replaceAll("M13,3,1599", "M3,3,1599").replaceAll("4.44567890,PCT,0", "12345.67890,NUM,3");
const rbaCashJson = JSON.stringify({ publishedAt: "2026-12-01", rows: Array.from({ length: 436 }, (_, i) => {
  const y = 1990 + Math.floor((i + 7) / 12), m = (i + 7) % 12 + 1;
  return { date: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10), v: 4.5 };
}) });
/* the merged all-areas CPI feed (ONE file: the OECD aggregate rides the
   same pull as every member country's series; the deviation lane rides
   the same month grid through CB_TARGETS).
   26 member countries ride 846 months 1956-01 → 2026-06 at member i
   = 2.0 + 0.2i every month — the 26-member MEDIAN of each month is
   (4.4+4.6)/2 = 4.5 exactly, and the ≤ Dec-2025 splice keeps 840 of
   the grid's months in the median lane. Months past 2025-12 sit in
   the feed to prove the splice, not the pull, owns the store era. */
const MED_MONTHS = Array.from({ length: 846 }, (_, i) => `${1956 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`);
const MED_HEAD = "DATAFLOW,REF_AREA,FREQ,METHODOLOGY,MEASURE,UNIT_MEASURE,EXPENDITURE,ADJUSTMENT,TRANSFORMATION,TIME_PERIOD,OBS_VALUE,OBS_STATUS,UNIT_MULT,BASE_PER,DURABILITY,DECIMALS";
const oecdRow = (area, t, v) => `OECD.SDD.TPS:DSD_PRICES@DF_PRICES_ALL(1.0),${area},M,N,CPI,PA,_T,N,GY,${t},${v},A,,,,2`;
const oecdCpiMerged = (oecdVals) => {
  const lines = [MED_HEAD];
  const ym = (i) => `${2021 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
  oecdVals.forEach((v, i) => lines.push(oecdRow("OECD", ym(i), v)));
  MED_MONTHS.forEach((t) => MED26.forEach((c, ci) => lines.push(oecdRow(c, t, (2.0 + ci * 0.2).toFixed(2)))));
  return lines.join("\n") + "\n";
};
/* the OECD per-capita GDP index, the dashboard download's own shape:
   77 quarters 2007-Q1 → 2026-Q1 at 100·1.004^i (2dp, as printed) */
const oecdGdppcCsv = (n) => [
  "DATAFLOW,FREQ,REF_AREA,MEASURE,UNIT_MEASURE,TIME_PERIOD,OBS_VALUE,ADJUSTMENT,SECTOR,ACCOUNTING_ENTRY,TRANSACTION,INSTR_ASSET,PRICE_BASE,TRANSFORMATION,REF_YEAR_PRICE,BASE_PER,CONF_STATUS,DECIMALS,OBS_STATUS,UNIT_MULT",
  ...Array.from({ length: n }, (_, i) => `OECD.SDD.NAD:DSD_HHDASH@DF_HHDASH_INDIC(1.1),Q,OECD,B1GQ_R_POP,IX,${qIso(2007 + Math.floor(i / 4), (i % 4) + 1)},${(100 * Math.pow(1.004, i)).toFixed(2)},Y,S1,B,B1GQ_POP,_Z,LR,IX,2020,2007-Q1,F,2,A,0`),
].join("\n") + "\n";

/* the ABS pages' hidden chart block: n financial years from y0–(y0+1),
   one column of values per extra header */
const giniPage = (cap, heads, y0, n, ...cols) => {
  const cats = Array.from({ length: n }, (_, i) => `${y0 + i}-${String((y0 + i + 1) % 100).padStart(2, "0")}`);
  const data = [cats, ...cols.map((f) => cats.map((_, i) => f(i)))];
  const q = (x) => JSON.stringify(x).replace(/"/g, "&quot;");
  return `<html><body><div class="chart-data-wrapper" style="display:none;"><pre class="chart-caption">${cap}</pre><pre class="chart-headers">${q(heads)}</pre><pre class="chart-data">${q(data)}</pre></div></body></html>`;
};
/* ABS productivity: ANA_AGG M5 GDP-per-hour-worked index, 190 quarters
   1980-Q1 → 2027-Q2, 55·1.0035^q → stays inside the [40, 150] level band,
   y/y ≈ 1.4 every quarter */
const absProdCsv = (() => {
  const rows = ["DATAFLOW,MEASURE,DATA_ITEM,TSEST,REGION,FREQ,TIME_PERIOD,OBS_VALUE,UNIT_MEASURE,UNIT_MULT,OBS_STATUS,OBS_COMMENT"];
  let y = 1980, q = 1;
  for (let i = 0; i < 190; i++) {
    rows.push(`ABS:ANA_AGG(1.0.0),M5,GPM_PHW,20,AUS,Q,${qIso(y, q)},${(55 * Math.pow(1.0035, i)).toFixed(3)},,,,`);
    if (++q === 5) { q = 1; y++; }
  }
  return rows.join("\n") + "\n";
})();
/* ABS AWE (cat 6302), semi-annual 2010-S1 → 2022-S2 (26 halves), nominal
   1000·1.04^half: against the CPI index's ~4.49%/y climb the real year
   change pins at 3.5 every row */
const absAweCsv = (() => {
  const rows = ["DATAFLOW,MEASURE,ESTIMATE_TYPE,SEX,SECTOR,INDUSTRY,TSEST,REGION,FREQ,TIME_PERIOD,OBS_VALUE,UNIT_MEASURE,OBS_STATUS,OBS_COMMENT,UNIT_MULT"];
  let i = 0;
  for (let y = 2010; y <= 2022; y++) for (const s of ["S1", "S2"]) {
    rows.push(`ABS:AWE(1.0.0),3,1,3,7,TOT,20,AUS,S,${y}-${s},${(1000 * Math.pow(1.04, i)).toFixed(1)},AUD,,,0`);
    i++;
  }
  return rows.join("\n") + "\n";
})();
/* ABS Wage Price Index (cat 6345): 117 quarters 1997-Q3 → 2026-Q3 at
   70·1.0125^q against the CPI fixture's 1.011^q climb, so the real index
   gains (1.0125/1.011)^4 − 1 = 0.6% a year in every quarter */
const absWpiCsv = (() => {
  const rows = ["DATAFLOW,MEASURE,INDEX,SECTOR,INDUSTRY,TSEST,REGION,FREQ,TIME_PERIOD,OBS_VALUE,UNIT_MEASURE,BASE_PERIOD,OBS_STATUS,OBS_COMMENT"];
  let y = 1997, q = 3;
  for (let i = 0; i < 117; i++) {
    rows.push(`ABS:WPI(1.2.0),1,THRPEB,7,TOT,10,AUS,Q,${qIso(y, q)},${(70 * Math.pow(1.0125, i)).toFixed(3)},IN,,,`);
    if (++q === 5) { q = 1; y++; }
  }
  return rows.join("\n") + "\n";
})();
/* Productivity abroad. Eurostat: 126 quarters 1995-Q1 → 2026-Q2 as the JSON-stat answer's one
   series, 70·1.004^q. BLS: 319 quarters 1947-Q1 → 2026-Q3 as ONE ten-year-window response (the
   fixture seam reads a single file) with an annual-average row to be left out, 20·1.005^q.
   OECD: Japan 186 quarters from 1980-Q1 and Korea 174 from 1983-Q1 at 60·1.003^q. */
const eurostatProdJson = (() => {
  const index = {}, value = {};
  for (let i = 0; i < 126; i++) { const t = `${1995 + Math.floor(i / 4)}-Q${(i % 4) + 1}`; index[t] = i; value[String(i)] = +(70 * Math.pow(1.004, i)).toFixed(3); }
  return JSON.stringify({ version: "2.0", class: "dataset", id: ["freq", "unit", "s_adj", "na_item", "geo", "time"], size: [1, 1, 1, 1, 1, 126], value,
    dimension: { time: { category: { index } }, geo: { category: { index: { EA21: 0 } } } } });
})();
const blsProdJson = (() => {
  const data = [];
  for (let i = 318; i >= 0; i--) {
    const year = 1947 + Math.floor(i / 4);
    data.push({ year: String(year), period: `Q0${(i % 4) + 1}`, value: (20 * Math.pow(1.005, i)).toFixed(3) });
    if (i % 4 === 0) data.push({ year: String(year), period: "Q05", value: "50.000" });
  }
  return JSON.stringify({ status: "REQUEST_SUCCEEDED", message: [], Results: { series: [{ seriesID: "PRS85006093", data }] } });
})();
const oecdProdIdxCsv = (() => {
  const rows = ["DATAFLOW,REF_AREA,FREQ,MEASURE,ACTIVITY,UNIT_MEASURE,PRICE_BASE,TRANSFORMATION,ADJUSTMENT,CONVERSION_TYPE,TIME_PERIOD,OBS_VALUE,OBS_STATUS,UNIT_MULT,BASE_PER,DECIMALS"];
  for (const [c, y0, n] of [["JPN", 1980, 186], ["KOR", 1983, 174]]) for (let i = 0; i < n; i++) {
    rows.push(`OECD.SDD.TPS:DSD_PDB@DF_PDB_ULC_Q(1.0),${c},Q,GDPEMP,_T,IX,Q,_Z,S,NC,${y0 + Math.floor(i / 4)}-Q${(i % 4) + 1},${(60 * Math.pow(1.003, i)).toFixed(5)},A,0,2015,0`);
  }
  return rows.join("\n") + "\n";
})();
/* Australia's market and non-market output per hour: 19 industries (A to S) × 129 quarters from
   1994-Q3, value added 100·1.005^q ($ million) over 1000·1.002^q thousand hours, so every group
   reads 100·(1.005/1.002)^q dollars an hour — 100 in the first quarter. Distractor rows (the
   whole-economy code, another measure) must not count. */
const absGvaIndCsv = (() => {
  const rows = ["DATAFLOW,MEASURE,DATA_ITEM,SECTOR,TSEST,INDUSTRY,REGION,FREQ,TIME_PERIOD,OBS_VALUE,UNIT_MEASURE,UNIT_MULT,OBS_STATUS,OBS_COMMENT"];
  for (const c of "ABCDEFGHIJKLMNOPQRS".split("").concat(["TOTAL"])) for (let i = 0; i < 129; i++) {
    const t = `${1994 + Math.floor((i + 2) / 4)}-Q${((i + 2) % 4) + 1}`;
    rows.push(`ABS:ANA_IND_GVA(1.0.0),VCH,GPM,SSS,20,${c},AUS,Q,${t},${(100 * Math.pow(1.005, i)).toFixed(3)},NA,0,,`);
    if (i === 0) rows.push(`ABS:ANA_IND_GVA(1.0.0),PCT_VCH,GPM,SSS,20,${c},AUS,Q,${t},9999,PCT,0,,`);
  }
  return rows.join("\n") + "\n";
})();
const absHoursIndCsv = (() => {
  const rows = ["DATAFLOW,MEASURE,ASGS_2016,LABOURACCT_IND,TSEST,FREQ,TIME_PERIOD,OBS_VALUE,UNIT_MEASURE,UNIT_MULT,OBS_STATUS,OBS_COMMENT,DECIMALS"];
  for (const c of "ABCDEFGHIJKLMNOPQRS".split("").concat(["TOTAL"])) for (let i = 0; i < 129; i++) {
    const t = `${1994 + Math.floor((i + 2) / 4)}-Q${((i + 2) % 4) + 1}`;
    rows.push(`ABS:LABOUR_ACCT_Q(1.0.0),M28,AUS,${c},20,Q,${t},${(1000 * Math.pow(1.002, i)).toFixed(3)},HR,3,,,1`);
  }
  return rows.join("\n") + "\n";
})();
/* The archived quarterly era runs 1989-Q1→2010-Q2 (86 quarters) at
   1.02-quarter growth, meeting the current 1.04-half-year series on its
   final point. Merging the 26 current halves yields 111 levels, 107 y/y.
   Extra precision keeps rounding noise out of the small early levels. */
const absAweArchiveJson = (() => {
  const rows = [];
  for (let qi = 0; qi < 86; qi++) {
    const t = `${1989 + Math.floor(qi / 4)}-Q${(qi % 4) + 1}`;
    rows.push({ TIME_PERIOD: t, OBS_VALUE: (1000 * Math.pow(1.02, qi - 85)).toFixed(6) });
  }
  return JSON.stringify({ source: { seriesId: "A2772123T" }, rows }, null, 1) + "\n";
})();
/* OECD member GDP growth: 26 members × 260 quarters 1961-Q1 → 2025-Q4;
   member i prints 2.0+0.08i every quarter — with the pop fixture's steady
   0.7%/y, the per-capita median pins at 2.3 every quarter */
const oecdGdpGrowthCsv = (() => {
  const rows = ["DATAFLOW,REF_AREA,FREQ,MEASURE,UNIT_MEASURE,PRICE_BASE,TRANSFORMATION,ADJUSTMENT,TIME_PERIOD,OBS_VALUE,OBS_STATUS,UNIT_MULT,BASE_PER,DECIMALS"];
  for (let qi = 0; qi < 260; qi++) {
    const t = `${1961 + Math.floor(qi / 4)}-Q${(qi % 4) + 1}`;
    MED26.forEach((c, i) => rows.push(`OECD.SDD.STES:DSD_KEI@DF_KEI(4.0),${c},Q,B1GQ_Q,GR,_T,Y,GY,${t},${(2.0 + 0.08 * i).toFixed(2)},A,0,1961-Q1,2`));
  }
  return rows.join("\n") + "\n";
})();
/* OECD population, annual: 26 members × years 1960→2025; member i's
   level (i+1)·10000·1.007^(y−1960) → every member's population y/y is 0.7 */
const oecdPopCsv = (() => {
  const rows = ["DATAFLOW,REF_AREA,MEASURE,UNIT_MEASURE,SEX,AGE,TIME_HORIZ,TIME_PERIOD,OBS_VALUE,OBS_STATUS,UNIT_MULT,DECIMALS"];
  MED26.forEach((c, i) => {
    for (let y = 1960; y <= 2025; y++) rows.push(`OECD.ELS.SAE:DSD_POPULATION@DF_POP_HIST(1.0),${c},POP,PS,_T,_T,H,${y},${((i + 1) * 10000 * Math.pow(1.007, y - 1960)).toFixed(0)},A,0,0`);
  });
  return rows.join("\n") + "\n";
})();
/* OECD monthly harmonised unemployment: 26 members × 360 months
   1996-01 → 2025-12, member i prints 4.0 + 0.05i → monthly median 4.6 */
const oecdUnempCsv = (() => {
  const rows = ["DATAFLOW,REF_AREA,MEASURE,UNIT_MEASURE,TRANSFORMATION,ADJUSTMENT,SEX,AGE,ACTIVITY,FREQ,TIME_PERIOD,OBS_VALUE,BASE_PER,OBS_STATUS,UNIT_MULT,DECIMALS"];
  for (let m = 0; m < 360; m++) {
    const t = `${1996 + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}`;
    MED26.forEach((c, i) => rows.push(`OECD.SDD.TPS:DSD_LFS@DF_IALFS_UNE_M(1.0),${c},UNE_LF_M,PT_LF_SUB,_Z,Y,_T,Y_GE15,_Z,M,${t},${(4.0 + i * 0.05).toFixed(2)},,A,0,2`));
  }
  return rows.join("\n") + "\n";
})();
/* OECD output per worker growth: 26 members × 120 quarters 1996-Q1 →
   2025-Q4, member i prints 1.0 + 0.1i → quarterly median 2.3 */
const oecdProdCsv = (() => {
  const rows = ["DATAFLOW,REF_AREA,FREQ,MEASURE,ACTIVITY,UNIT_MEASURE,PRICE_BASE,TRANSFORMATION,ADJUSTMENT,CONVERSION_TYPE,TIME_PERIOD,OBS_VALUE,OBS_STATUS,UNIT_MULT,BASE_PER,DECIMALS"];
  for (let qi = 0; qi < 120; qi++) {
    const t = `${1996 + Math.floor(qi / 4)}-Q${(qi % 4) + 1}`;
    MED26.forEach((c, i) => rows.push(`OECD.SDD.TPS:DSD_PDB@DF_PDB_ULC_Q(1.0),${c},Q,GDPEMP,_T,PA,Q,GY,S,NC,${t},${(1.0 + i * 0.1).toFixed(2)},A,0,,2`));
  }
  return rows.join("\n") + "\n";
})();
/* OECD real wages, annual: 26 members × years 1990→2025, member i's
   level (2000+50i)·1.034^(y−1990) → every member's y/y is 3.4 → the
   median year change is 3.4 every year */
const oecdWageCsv = (() => {
  const rows = ["DATAFLOW,REF_AREA,MEASURE,UNIT_MEASURE,PAY_PERIOD,PRICE_BASE,AGGREGATION_OPERATION,SEX,TIME_PERIOD,OBS_VALUE,OBS_STATUS,UNIT_MULT,DECIMALS"];
  MED26.forEach((c, i) => {
    for (let y = 1990; y <= 2025; y++) rows.push(`OECD.ELS.SAE:DSD_EARNINGS@AV_AN_WAGE(1.0),${c},WG,USD_PPP,A,Q,MEAN,_Z,${y},${((2000 + 50 * i) * Math.pow(1.034, y - 1990)).toFixed(2)},A,0,1`);
  });
  return rows.join("\n") + "\n";
})();
/* OECD Gini, annual: 26 members × years 2011→2023, member i prints
   0.28 + 0.002i → the median coefficient pins at 0.305 */
const oecdGiniCsv = (() => {
  const rows = ["DATAFLOW,REF_AREA,FREQ,MEASURE,STATISTICAL_OPERATION,UNIT_MEASURE,AGE,METHODOLOGY,DEFINITION,POVERTY_LINE,TIME_PERIOD,OBS_VALUE,OBS_STATUS,UNIT_MULT,DECIMALS"];
  MED26.forEach((c, i) => {
    for (let y = 2011; y <= 2023; y++) rows.push(`OECD.WISE.INE:DSD_WISE_IDD@DF_IDD(1.0),${c},A,INC_DISP_GINI,_Z,0_TO_1,_T,METH2012,D_CUR,_Z,${y},${(0.28 + i * 0.002).toFixed(3)},A,0,3`);
  });
  return rows.join("\n") + "\n";
})();
const CPI_MONTHLY = [4.3, 4.4, 4.5, 4.5, 4.6, 4.6, 4.6, 4.5, 4.6];  // drift 0–0.1 vs the 4.5 quarterly line
const OECD_CPI = Array.from({ length: 68 }, (_, i) => Math.round((1.5 + i * 0.05) * 10) / 10);

const writeFixtures = (dir, { cpiMonthly = CPI_MONTHLY, oecdCpi = OECD_CPI } = {}) => {
  fs.writeFileSync(path.join(dir, "abs-cpi-index.csv"), absIdxCsv);
  fs.writeFileSync(path.join(dir, "abs-cpi-yoy.csv"), absMonthlyCpiCsv(cpiMonthly));
  fs.writeFileSync(path.join(dir, "abs-gdppc.csv"), absGdpCsv);
  fs.writeFileSync(path.join(dir, "abs-rnndi.csv"), absRnndiCsv);
  fs.writeFileSync(path.join(dir, "abs-gdp.csv"), absGdpTotCsv);
  fs.writeFileSync(path.join(dir, "abs-gdp-nominal.csv"), absNominalGdpCsv);
  fs.writeFileSync(path.join(dir, "abs-hfce.csv"), absHfceCsv);
  fs.writeFileSync(path.join(dir, "abs-hh-gdi.csv"), absHhGdiCsv);
  fs.writeFileSync(path.join(dir, "abs-unemp.csv"), absUnempCsv);
  fs.writeFileSync(path.join(dir, "abs-youth-unemp.csv"), absYouthUnempCsv);
  fs.writeFileSync(path.join(dir, "abs-employment.csv"), absEmploymentCsv);
  const months = (v) => "TIME_PERIOD,OBS_VALUE\n" + Array.from({ length: 584 }, (_, i) => `${1978 + Math.floor((i + 1) / 12)}-${String((i + 1) % 12 + 1).padStart(2, "0")},${v}`).join("\n") + "\n";
  fs.writeFileSync(path.join(dir, "abs-underemp.csv"), months(6.2831));
  fs.writeFileSync(path.join(dir, "abs-emp-pop.csv"), months(63.3161));
  fs.writeFileSync(path.join(dir, "abs-rents.csv"), ["TIME_PERIOD,OBS_VALUE", ...qRows(210, (t, i) => `${t},${10 * Math.pow(1.01, i)}`)].join("\n") + "\n");
  const csv = (head, rows) => [head, ...rows].join("\n") + "\n", quarters = Array.from({ length: 105 }, (_, i) => [`${2000 + Math.floor(i / 4)}-Q${i % 4 + 1}`, i]);
  fs.writeFileSync(path.join(dir, "oecd-hhdi.csv"), csv("REF_AREA,MEASURE,TIME_PERIOD,OBS_VALUE", quarters.slice(28).map(([t, i]) => `OECD,B6GS1M_R_POP,${t},${100 * 1.005 ** i}`)));
  fs.writeFileSync(path.join(dir, "oecd-emp.csv"), csv("REF_AREA,TIME_PERIOD,OBS_VALUE", quarters.flatMap(([t]) => MED26.map((c, i) => `${c},${t},${50 + i}`))));
  fs.writeFileSync(path.join(dir, "oecd-rent99.csv"), csv("REF_AREA,TIME_PERIOD,OBS_VALUE", quarters.flatMap(([t]) => MED26.slice(0, 13).map((c) => `${c},${t},3`))));
  fs.writeFileSync(path.join(dir, "oecd-rent18.csv"), csv("REF_AREA,TIME_PERIOD,OBS_VALUE", quarters.flatMap(([t]) => MED26.slice(13).map((c) => `${c},${t},3`))));
  fs.writeFileSync(path.join(dir, "oecd-earnings.csv"), csv("REF_AREA,ACTIVITY,SECTOR,ADJUSTMENT,TIME_PERIOD,OBS_VALUE", quarters.flatMap(([t, i]) => MED26.map((c) => `${c},C,S1,Y,${t},${100 * 1.01 ** i}`))));
  fs.writeFileSync(path.join(dir, "oecd-confidence.csv"), csv("REF_AREA,MEASURE,TIME_PERIOD,OBS_VALUE", ["AUS", "OECD"].flatMap((a) => ["CCICP", "BCICP"].flatMap((m) => Array.from({ length: 420 }, (_, i) => `${a},${m},${1991 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")},${a === "AUS" ? 99.123 : 100}`)))));
  fs.writeFileSync(path.join(dir, "rba-cash.json"), rbaCashJson);
  fs.writeFileSync(path.join(dir, "oecd-cpi.csv"), oecdCpiMerged(oecdCpi));
  fs.writeFileSync(path.join(dir, "oecd-gdppc.csv"), oecdGdppcCsv(77));
  fs.writeFileSync(path.join(dir, "abs-prod.csv"), absProdCsv);
  fs.writeFileSync(path.join(dir, "abs-awe.csv"), absAweCsv);
  fs.writeFileSync(path.join(dir, "abs-wpi.csv"), absWpiCsv);
  fs.writeFileSync(path.join(dir, "eurostat-prod.json"), eurostatProdJson);
  fs.writeFileSync(path.join(dir, "bls-prod.json"), blsProdJson);
  fs.writeFileSync(path.join(dir, "oecd-prod-idx.csv"), oecdProdIdxCsv);
  fs.writeFileSync(path.join(dir, "abs-gva-ind.csv"), absGvaIndCsv);
  fs.writeFileSync(path.join(dir, "abs-hours-ind.csv"), absHoursIndCsv);
  fs.writeFileSync(path.join(dir, "abs-awe-archive.json"), absAweArchiveJson);
  fs.writeFileSync(path.join(dir, "oecd-gdp-growth.csv"), oecdGdpGrowthCsv);
  fs.writeFileSync(path.join(dir, "oecd-pop.csv"), oecdPopCsv);
  fs.writeFileSync(path.join(dir, "oecd-unemp.csv"), oecdUnempCsv);
  fs.writeFileSync(path.join(dir, "oecd-prod.csv"), oecdProdCsv);
  fs.writeFileSync(path.join(dir, "oecd-wage.csv"), oecdWageCsv);
  fs.writeFileSync(path.join(dir, "oecd-gini.csv"), oecdGiniCsv);
  fs.writeFileSync(path.join(dir, "abs-mwm-gini.html"), giniPage("Gini coefficient for income (a)", ["", "HILDA (b)", "SIH (c)"], 2002, 21, (i) => [0.30 + i / 1000], () => [null]));
  fs.writeFileSync(path.join(dir, "abs-sih-gini.html"), giniPage("Graph 3. Gini coefficient of equivalised disposable household income, 1994–95 to 2019–20", ["", "Gini coefficient"], 1994, 16, (i) => [0.32]));
};
writeFixtures(FIX);

const statusOf = (out) => JSON.parse(out.trim().split("\n").find((l) => l.startsWith("MACRO_STATUS ")).slice("MACRO_STATUS ".length));

/* first run: writes, all lanes sized to their fixtures' spacings */
let r = run(FIX);
assert.equal(r.status, 0, "guard: " + r.out);
const st = statusOf(r.out);
assert.equal(st.changed, true);
assert.equal(st.rows.cpi, 263 - 4);
assert.equal(st.rows.cpiMonthly, 9);
assert.equal(st.rows.ausGap, 127, "118 target-era quarters + the 9 printed months");
assert.equal(st.rows.gdppc, 210 - 4);
assert.equal(st.rows.rnndi, 210 - 4);
assert.equal(st.rows.hhdi, 210 - 4);
assert.equal(st.rows.hhdiLevel, 210);
assert.equal(st.newest.hhdi, "2026-06-30");
assert.equal(st.rows.unemp, 584, "the labour-force series 1978-02→2026-09");
assert.equal(st.rows.youthUnemp, 584, "15–24 rides the detailed age-group labour-force flow");
assert.equal(st.rows.underemp + st.rows.empPop, 584 * 2);
assert.equal(st.rows.rentLevel - st.rows.rent, 4, "a rents rise needs its year-ago quarter");
assert.equal(st.booksPending, null);
assert.equal(st.extraPending, null);
assert.equal(st.rows.oecdWage10Med, 26, "2000→2025: ten year changes from 1990's levels");
assert.equal(st.rows.oecdRentGapMed, 101, "both rents flows are read: neither alone has 25 countries");
assert.equal(st.rows.employmentGrowth, 190, "y/y growth after complete three-month quarterly means");
assert.equal(st.newest.employmentGrowth, "2026-09-30");
assert.equal(st.rows.realGdpFy, 51, "full financial years only, comparing their average levels");
assert.equal(st.rows.nominalGdpFy, 51);
assert.equal(st.rows.wpiNominal, 113, "the same quarters as the existing real-wage annual change");
assert.equal(st.rows.wpiNominalLevel, 117);
assert.equal(st.rows.cashRate, 436);
assert.equal(st.rows.cashRateSmooth, 436);
assert.equal(st.rows.tsyCpi, 4, "MYEFO extends to June 2030");
assert.equal(st.rows.oecdCpi, 68);
assert.equal(st.rows.oecdCpiMed, 840, "846 grid months minus the 2026 months the splice hands to the store era");
assert.equal(st.rows.oecdCpiGap, 316, "the gap lane runs 1999-09→2025-12 (15 with-both members at its start)");
assert.equal(st.rows.oecdGdppc, 77 - 4);
assert.equal(st.rows.giniHilda, 21);
assert.equal(st.newest.giniHilda, "2023-06-30", "2022-23 files at its year's end");
assert.equal(st.rows.giniSih, 16);
assert.equal(st.giniPending, null);
assert.equal(st.newest.oecdGdppc, "2026-03-31");
assert.deepEqual(JSON.parse(fs.readFileSync(path.join(tmp, "data", "macro.json"), "utf8")).oecdGdppc.rows[0], { date: "2008-03-31", v: 1.6 }, "1.004^4 index growth is y/y 1.6");
assert.equal(st.newest.cpi, "2026-09-30");
assert.equal(st.newest.cpiMonthly, "2026-09-30");
assert.equal(st.newest.gdppc, "2026-06-30");
assert.equal(st.newest.rnndi, "2026-06-30");
assert.equal(st.newest.unemp, "2026-09-30");
assert.equal(st.newest.oecdCpiMed, "2025-12-31", "the archive era caps at Dec 2025");
assert.equal(st.newest.oecdCpiGap, "2025-12-31", "the gap lane's archive era shares the median's cap");
assert.ok(Math.abs(st.cpiHandoffDrift - 0.1) < 1e-9, "printed↔derived handoff drift is the fixture's known 0.1pt");
const doc = JSON.parse(fs.readFileSync(path.join(tmp, "data", "macro.json"), "utf8"));
assert.equal(doc.cpi.rows[0].v, 4.5, "index-derived y/y rounds the fixture's known ratio");
assert.equal(doc.cpi.rows[0].date, "1962-03-31", "first y/y is the fifth quarter on file");
assert.deepEqual(doc.gdppc.rows[0], { date: "1975-03-31", v: 2.0 });
assert.deepEqual(doc.rnndi.rows[0], { date: "1975-03-31", v: 2.4 }, "1.006^4 levels growth is RNNDI y/y 2.4");
assert.deepEqual(doc.hhdiLevel.rows[0], { date: "1974-03-31", v: 8000 }, "$60,000m ÷ 0.5 ÷ 15m people");
assert.deepEqual(doc.hhdi.rows[0], { date: "1975-03-31", v: Math.round((HH_R ** 4 - 1) * 1000) / 10 }, "household income y/y off the composed growth rate");
assert.deepEqual(doc.giniHilda.rows[0], { date: "2003-06-30", v: 0.3 });
assert.deepEqual(doc.giniHilda.rows.at(-1), { date: "2023-06-30", v: 0.32 });
assert.deepEqual(doc.giniSih.rows[0], { date: "1995-06-30", v: 0.32 });
assert.deepEqual(doc.unemp.rows[0], { date: "1978-02-28", v: 4.4 }, "8-decimal source reads round to the published 4.4");
assert.deepEqual(doc.unemp.rows.at(-1), { date: "2026-09-30", v: 4.4 });
assert.deepEqual(doc.youthUnemp.rows[0], { date: "1978-02-28", v: 12.3 });
assert.deepEqual(doc.youthUnemp.rows.at(-1), { date: "2026-09-30", v: 12.3 });
assert.deepEqual(doc.underemp.rows.at(-1), { date: "2026-09-30", v: 6.3 }, "underemployment at the printed 1dp");
assert.equal(doc.empPop.rows[0].v, 63.3);
assert.deepEqual([doc.oecdWage10Med, doc.oecdRent10Med].map((l) => l.rows.at(-1).v), [3.4, 3], "steady growth averages to itself");
assert.deepEqual([doc.oecdHhdi, doc.oecdEmpMed, doc.oecdRentMed, doc.oecdRentWageMed, doc.oecdRentGapMed, doc.ausCci, doc.oecdBci].map((l) => l.rows.at(-1).v), [2, 62.5, 3, 4.1, -1.02, 99.12, 100]);
assert.equal(doc.rent.rows.at(-1).v, 4.1, "1.01^4");
assert.deepEqual(doc.employmentGrowth.rows[0], { date: "1979-06-30", v: 0 });
assert.deepEqual(doc.employmentGrowth.rows.at(-1), { date: "2026-09-30", v: 0 });
assert.deepEqual(doc.realGdpFy.rows[0], { date: "1976-06-30", v: 2.8 }, "financial-year means grow at 1.007⁴, not at a per-capita rate");
assert.deepEqual(doc.nominalGdpFy.rows[0], { date: "1976-06-30", v: 4.1 });
assert.equal(doc.realGdpFy.rows.at(-1).date, "2026-06-30");
assert.equal(doc.nominalGdpFy.rows.at(-1).date, "2026-06-30");
assert.deepEqual(doc.wpiNominal.rows[0], { date: "1998-09-30", v: 5.1 }, "nominal WPI is 1.0125⁴ annualised");
assert.equal(doc.wpiNominalLevel.rows.at(-1).date, doc.wpiRealLevel.rows.at(-1).date);
assert.ok(doc.cashRate.basis.includes("RBA publication date 2026-12-01"));
assert.ok(smoothRateRows(doc.cashRate.rows).every((r) => r.v === 4.5), "the fixture's right-edge smoothing stays on the target");
assert.deepEqual(doc.tsyCpi.rows, [
  { date: "2027-06-30", v: 3.5 }, { date: "2028-06-30", v: 2.5 },
  { date: "2029-06-30", v: 2.5 }, { date: "2030-06-30", v: 2.5 },
]);
assert.equal(doc.tsyCpi.asOf, "2026-12-11");
assert.equal(doc.cpiMonthly.rows.at(-1).v, 4.6);
assert.deepEqual(doc.ausGap.rows[0], { date: "1996-09-30", v: 2.0 }, "the deviation lane opens at the band's adoption quarter, 4.5 − 2.5");
assert.deepEqual(doc.ausGap.rows.at(-1), { date: "2026-09-30", v: 2.1 }, "newest printed month minus the midpoint");
assert.deepEqual(doc.ausGap.rows.at(-2), { date: "2026-08-31", v: 2.0 });
assert.equal(st.newest.ausGap, "2026-09-30");
assert.equal(doc.oecdCpi.rows.at(-1).v, OECD_CPI.at(-1));
/* the 26-member grid sits at 2.0+0.2i → every month's median is (4.4+4.6)/2 = 4.5 */
assert.deepEqual(doc.oecdCpiMed.rows[0], { date: "1956-01-31", v: 4.5 });
assert.deepEqual(doc.oecdCpiMed.rows.at(-1), { date: "2025-12-31", v: 4.5 });
/* the same grid through the targets table: 15 with-both members at
   1999-09 (Chile completes the floor) → median gap 2.2, the sorted
   list's 8th element; by 2025-12 (25 with-both) the gap reads 2.4 —
   both computed off the fixture grid's own arithmetic */
assert.deepEqual(doc.oecdCpiGap.rows[0], { date: "1999-09-30", v: 2.2 });
assert.deepEqual(doc.oecdCpiGap.rows.at(-1), { date: "2025-12-31", v: 2.4 });
assert.equal(doc.g20Cpi, undefined, "the G20 lane is gone from the panel (user call 2026-11-09)");
/* the added lanes (2026-11-16), each pinned to its fixture's own
   arithmetic: sizes ride the grids' spans, values the grids' constants */
assert.equal(st.rows.prod, 186, "190 quarterly index levels → 186 y/y prints");
assert.equal(st.rows.aweReal, 107, "86 archived quarters + 25 new half-year points → 107 annual prints");
assert.equal(st.rows.oecdGdpMed, 260, "26 members × quarters 1961→2025, all above the 25-member floor");
assert.equal(st.rows.oecdUnempMed, 360);
assert.equal(st.rows.oecdProdMed, 120);
assert.equal(st.rows.oecdProd10Med, 84, "the ten-year lane needs ten years of annual changes");
assert.equal(st.rows.oecdWageMed, 35, "years 1991→2025 with a predecessor each");
assert.equal(st.rows.oecdGiniMed, 13);
assert.deepEqual(doc.prod.rows[0], { date: "1981-03-31", v: 1.4 }, "1.0035^4 index growth is y/y 1.4");
assert.deepEqual(doc.aweReal.rows[0], { date: "1990-02-28", v: 3.6 }, "the first archived annual change, nominal 8.2432%/y ÷ CPI 4.49%/y");
assert.equal(st.rows.prodLevel, 190, "the printed index files alongside the derived rate lane");
assert.deepEqual(doc.prodLevel.rows[0], { date: "1980-03-31", v: 55 }, "the ABS's printed index, untouched");
assert.deepEqual(doc.prodLevel.rows.at(-1).date, "2027-06-30");
assert.ok(Math.abs(doc.prodLevel.rows.at(-1).v - 55 * 1.0035 ** 189) < 0.001, "the printed index passed through");
assert.deepEqual(doc.aweReal.rows.at(-1), { date: "2022-11-30", v: 3.5 });
assert.equal(st.rows.aweRealLevel, 111, "86 archived quarters + 25 new half-year points file the full real level span");
assert.equal(doc.aweRealLevel.rows[0].date, "1989-02-28", "Actual opens at the first level, a year before the annual-change series");
assert.equal(doc.aweRealLevel.rows.at(-1).date, "2022-11-30");
assert.equal(st.rows.wpiRealLevel, 117, "117 quarterly WPI prints over the CPI index file one real level each");
assert.equal(st.rows.wpiReal, 113, "each level with a year-earlier level files an annual change");
assert.equal(st.rows.prodEaLevel, 126, "Eurostat's one series files every quarter");
assert.deepEqual(doc.prodEaLevel.rows[0], { date: "1995-03-31", v: 70 }, "the first printed index, as printed");
assert.equal(doc.prodEaLevel.rows.at(-1).date, "2026-06-30");
assert.equal(st.rows.prodUsLevel, 319, "the BLS's quarters file and its annual-average rows stay out");
assert.deepEqual(doc.prodUsLevel.rows[0], { date: "1947-03-31", v: 20 });
assert.equal(doc.prodUsLevel.rows.at(-1).date, "2026-09-30");
assert.equal(st.rows.prodJpLevel, 186, "Japan from the OECD's country-keyed CSV");
assert.equal(st.rows.prodKrLevel, 174, "Korea from the same CSV");
assert.equal(doc.prodKrLevel.rows[0].date, "1983-03-31", "each country opens with its own first quarter");
assert.equal(st.rows.prodMarketLevel, 129, "market output per hour files every quarter the industries and hours share");
assert.equal(st.rows.prodNonMarketLevel, 129);
assert.deepEqual(doc.prodMarketLevel.rows[0], { date: "1994-09-30", v: 100 }, "value added over hours, dollars an hour");
assert.deepEqual(doc.prodNonMarketLevel.rows[0], { date: "1994-09-30", v: 100 });
assert.equal(doc.prodMarketLevel.rows.at(-1).date, "2026-09-30");
assert.ok(Math.abs(doc.prodMarketLevel.rows.at(-1).v - 100 * Math.pow(1.005 / 1.002, 128)) < 0.01, "the last quarter's ratio, no other measure or the whole-economy code counted");
assert.equal(doc.wpiReal.rows[0].date, "1998-09-30", "the annual change opens a year after the first level");
assert.equal(doc.wpiReal.rows[0].v, 0.6, "(1.0125/1.011)^4 − 1");
assert.equal(doc.wpiRealLevel.rows.find((r) => r.date === "2012-06-30").v, 100, "the June quarter 2012 reads 100");
assert.equal(doc.wpiRealLevel.rows.at(-1).date, "2026-09-30");
assert.deepEqual(doc.oecdGdpMed.rows[0], { date: "1961-03-31", v: 2.3 }, "median member 3.0 − population 0.7");
assert.deepEqual(doc.oecdGdpMed.rows.at(-1), { date: "2025-12-31", v: 2.3 });
assert.deepEqual(doc.oecdUnempMed.rows[0], { date: "1996-01-31", v: 4.6 }, "the 4.6/4.65 member pair's mean at 1dp");
assert.deepEqual(doc.oecdUnempMed.rows.at(-1), { date: "2025-12-31", v: 4.6 });
assert.deepEqual(doc.oecdProd10Med.rows[0], { date: "2005-03-31", v: 2.25 }, "steady growth averages to itself over ten years, at 2dp");
assert.deepEqual(doc.oecdProdMed.rows[0], { date: "1996-03-31", v: 2.3 }, "the 2.2/2.3 member pair's mean at 1dp");
assert.deepEqual(doc.oecdWageMed.rows[0], { date: "1991-12-31", v: 3.4 }, "every member's constant 3.4%/y");
assert.deepEqual(doc.oecdWageMed.rows.at(-1), { date: "2025-12-31", v: 3.4 });
assert.deepEqual(doc.oecdGiniMed.rows[0], { date: "2011-12-31", v: 0.305 }, "the 0.304/0.306 member pair's mean at 3dp");
assert.deepEqual(doc.oecdGiniMed.rows.at(-1), { date: "2023-12-31", v: 0.305 });

/* the committed median store extends the lane past the archive era: write
   a store by hand into the temp cwd (the fixture run's own cwd — never
   the repo's) and re-run: 2026-01…03 splice in, the 2025-12 overlap
   re-checks within the handoff, and a corrupt store entry trips the
   guard. */
{
  const storeAt = (t, store) => { fs.mkdirSync(path.join(t, ".build", "macro-src"), { recursive: true }); fs.writeFileSync(path.join(t, ".build", "macro-src", "oecd-member-inflation.json"), JSON.stringify(store, null, 1) + "\n"); };
  const figs = (base) => Object.fromEntries(MED26.map((iso, i) => [iso, Math.round((base + 0.1 * i) * 100) / 100]));
  // the figure bases keep median middle elements off the .x5 knife-edge:
  // medianOf recomputes exactly the committed medians (4.6/4.3/3.0/3.1)
  // and each store month's deviation middle lands clean at a non-.x5
  // value (the sorted 13th is just whichever member sits there)
  const store = { _about: "test", releases: {
    "2025-12": { release: "2026-02", url: "u", oecd: 4.4, median: 4.6, figures: figs(3.32) },
    "2026-01": { release: "2026-03", url: "u", oecd: 4.4, median: 4.3, figures: figs(3.02) },
    "2026-02": { release: "2026-04", url: "u", oecd: 4.6, median: 3.0, figures: figs(1.72) },
    "2026-03": { release: "2026-05", url: "u", oecd: 4.5, median: 3.1, figures: figs(1.82) },
  } };
  storeAt(tmp, store);
  r = run(FIX);
  assert.equal(r.status, 0, "store-era run: " + r.out);
  const st2 = statusOf(r.out);
  assert.equal(st2.rows.oecdCpiMed, 843, "three store months splice past the 840 archive rows");
  assert.equal(st2.rows.oecdCpiGap, 319, "316 archive gap months plus the three store months");
  assert.equal(st2.newest.oecdCpiMed, "2026-03-31");
  assert.equal(st2.newest.oecdCpiGap, "2026-03-31");
  assert.ok(Math.abs(st2.medHandoffDrift - 0.1) < 1e-9, `overlap ref 2025-12 drifts the fixture's 0.1 (got ${st2.medHandoffDrift})`);
  assert.ok(Math.abs(st2.devGapHandoffDrift - 0.2) < 0.06, `release gap 2.6 vs archive 2.4 drifts ~0.2 (got ${st2.devGapHandoffDrift})`);
  const doc2 = JSON.parse(fs.readFileSync(path.join(tmp, "data", "macro.json"), "utf8"));
  assert.deepEqual(doc2.oecdCpiMed.rows.at(-1), { date: "2026-03-31", v: 3.1 });
  assert.deepEqual(doc2.oecdCpiMed.rows.at(-4), { date: "2025-12-31", v: 4.5 }, "the overlap month stays the archive's print");
  assert.deepEqual(doc2.oecdCpiGap.rows.at(-3), { date: "2026-01-31", v: 2.3 }, "store-era gap median through the targets table");
  assert.deepEqual(doc2.oecdCpiGap.rows.at(-2), { date: "2026-02-28", v: 1.0 });
  assert.deepEqual(doc2.oecdCpiGap.rows.at(-1), { date: "2026-03-31", v: 1.1 });
  /* a store whose committed median doesn't recompute from its own figures
     trips the guard — hand-edited stores are caught here (these run in
     their own cwd: the store path is cwd-relative) */
  const d = fs.mkdtempSync("/tmp/macro-test-store-");
  writeFixtures(d);
  storeAt(d, { _about: "test", releases: { "2026-01": { release: "2026-03", url: "u", oecd: 4.4, median: 9.9, figures: figs(3.05) } } });
  const rr = run(d, { CWD: d });
  assert.equal(rr.status, 2, "corrupt store must exit 2: " + rr.out);
  assert.ok(rr.out.includes("median ≠"), rr.out);
  /* and a store month whose release-era median drifts too far off the
     archive's overlap month trips the handoff guard the same way */
  const d2 = fs.mkdtempSync("/tmp/macro-test-medhand-");
  writeFixtures(d2);
  storeAt(d2, { _about: "test", releases: { "2025-12": { release: "2026-02", url: "u", oecd: 4.4, median: 20.0, figures: figs(18.75) } } });
  const rr2 = run(d2, { CWD: d2 });
  assert.equal(rr2.status, 2, "release/archive handoff drift must exit 2: " + rr2.out);
  assert.ok(rr2.out.includes("handoff"), rr2.out);
  r = run(FIX); // restore the clean tmp run for the idempotency check below
  assert.equal(typeof r.out, "string");
}
/* a missing month inside a quarter is never an excuse to average two */
{
  const d = fs.mkdtempSync("/tmp/macro-test-employment-gap-");
  writeFixtures(d);
  fs.writeFileSync(path.join(d, "abs-employment.csv"), absEmploymentCsv.replace(/[^\n]*,1978-05,[^\n]*\n/, ""));
  const rr = run(d);
  assert.equal(rr.status, 2, "incomplete interior quarter must exit 2: " + rr.out);
  assert.ok(rr.out.includes("incomplete interior quarter 1978-Q2"), rr.out);
}

/* second run, untouched upstream: writes nothing */
r = run(FIX);
assert.equal(r.status, 0, r.out);
assert.equal(statusOf(r.out).changed, false, "idempotent on an unchanged upstream");

/* a printed CPI wave out of its plausible band guards (exit 2), never files */
{
  const d = fs.mkdtempSync("/tmp/macro-test-band-");
  writeFixtures(d, { cpiMonthly: [4.3, 4.4, 4.5, 4.6, 4.6, 4.6, 4.6, 4.6, 31] });
  const rr = run(d);
  assert.equal(rr.status, 2, "band breach must exit 2: " + rr.out);
  assert.ok(rr.out.includes("outside band"), rr.out);
}
/* a quarterly reform that splits the printed monthly era from the derived
   quarterly line also guards (the handoff drift trip) */
{
  const d = fs.mkdtempSync("/tmp/macro-test-drift-");
  writeFixtures(d, { cpiMonthly: [4.3, 4.4, 4.5, 4.6, 4.6, 4.6, 4.6, 4.6, 6.6] });
  const rr = run(d);
  assert.equal(rr.status, 2, "handoff drift must exit 2: " + rr.out);
  assert.ok(rr.out.includes("handoff"), rr.out);
}
/* a fixture dir missing a source file fails the run, never falls back live */
{
  const d = fs.mkdtempSync("/tmp/macro-test-missing-");
  fs.writeFileSync(path.join(d, "abs-cpi-index.csv"), absIdxCsv);
  const rr = run(d);
  assert.equal(rr.status, 1, "missing fixture must exit 1: " + rr.out);
  assert.ok(rr.out.includes("fixture missing"), rr.out);
}
console.log("2. full pipeline: OK");

/* --------------------------------------- 3. the committed data/macro.json */
const live = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "macro.json"), "utf8"));
const KEYS = ["cpi", "cpiMonthly", "ausGap", "gdppc", "rnndi", "realGdpFy", "nominalGdpFy", "unemp", "youthUnemp", "underemp", "empPop", "rent", "rentLevel", "oecdHhdi", "oecdEmpMed", "oecdRentMed", "oecdWage10Med", "oecdRent10Med", "oecdRentWageMed", "oecdRentGapMed", "ausCci", "oecdCci", "ausBci", "oecdBci", "employmentGrowth", "cashRate", "cashRateSmooth", "tsyCpi", "oecdCpi", "oecdCpiMed", "oecdCpiGap", "oecdGdppc", "hhdi", "hhdiLevel", "giniHilda", "giniSih", "prod", "prodLevel", "aweReal", "aweRealLevel", "wpiReal", "wpiRealLevel", "wpiNominal", "wpiNominalLevel", "prodEaLevel", "prodUsLevel", "prodJpLevel", "prodKrLevel", "prodMarketLevel", "prodNonMarketLevel", "oecdGdpMed", "oecdUnempMed", "oecdProdMed", "oecdProd10Med", "oecdWageMed", "oecdGiniMed"];
for (const k of KEYS) {
  assert.ok(live[k], `${k} lane present`);
  const rows = live[k].rows;
  assert.ok(Array.isArray(rows) && rows.length >= MIN_ROWS[k], `${k} spans its series (${rows.length} ≥ ${MIN_ROWS[k]})`);
  const [lo, hi] = BAND[k];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(row.date), `${k}#${i} date ISO`);
    assert.ok(i === 0 || row.date > rows[i - 1].date, `${k}#${i} ascending`);
    assert.ok(row.v >= lo && row.v <= hi, `${k} ${row.date}: ${row.v} inside [${lo}, ${hi}]`);
  }
  const age = (Date.now() - Date.parse((live[k].asOf || rows.at(-1).date) + "T00:00:00Z")) / 864e5;
  assert.ok(age <= STALE_DAYS[k] * 1.5, `${k} newest ${rows.at(-1).date} is current (extractor's stale mark would have been ${STALE_DAYS[k]}d; ${Math.round(age)}d)`);
}
/* the deep-history spans the era each lane's documentation promises */
assert.ok(live.cpi.rows[0].date <= "1955-01-01", "quarterly CPI reaches the mid-50s");
assert.ok(live.gdppc.rows[0].date <= "1980-01-01", "GDP pc reaches the 70s");
assert.ok(live.rnndi.rows[0].date <= "1980-01-01", "RNNDI reaches the 70s");
assert.ok(live.hhdi.rows[0].date <= "1975-01-01", "household income reaches the 70s");
assert.equal(live.hhdi.rows.at(-1).date, live.gdppc.rows.at(-1).date, "household income keeps pace with the national accounts");
assert.ok(live.unemp.rows[0].date <= "1978-03-31", "the unemployment rate reaches its 1978 start");
assert.equal(live.unemp.rows[0].v.toFixed(1), String(live.unemp.rows[0].v), "the unemp lane files the published 1dp");
assert.equal(live.underemp.rows[0].date + live.empPop.rows[0].date, "1978-02-281978-02-28");
assert.equal(live.rentLevel.rows[0].date, "1972-09-30", "the quarterly rents table, not the monthly one from 2022");
assert.equal(live.employmentGrowth.rows[0].date, "1979-06-30", "employment starts only after a complete quarter a year earlier exists");
assert.equal(live.realGdpFy.rows[0].date, "1961-06-30", "FY-average real GDP is paired a full financial year behind");
assert.equal(live.nominalGdpFy.rows[0].date, "1961-06-30", "nominal GDP keeps the same financial-year basis");
assert.deepEqual(live.tsyCpi.rows.at(-1), { date: "2030-06-30", v: 2.5 }, "the MYEFO CPI forecast extends through 2029–30");
assert.ok(live.oecdCpi.rows[0].date <= "1975-01-01", "OECD CPI reaches the 70s");
assert.ok(live.oecdCpiMed.rows[0].date <= "1975-01-01", "OECD member median reaches the 70s");
assert.ok(live.oecdCpiGap.rows[0].date <= "1999-03-31", "the target-deviation lane opens 1999");
assert.equal(live.g20Cpi, undefined, "the G20 lane is gone from the file");
assert.ok(live.oecdGdppc.rows[0].date <= "2008-03-31", "OECD GDP per person opens with its index's first year-on-year, 2008");
assert.equal(live.giniHilda.rows[0].date, "2004-06-30", "HILDA's Gini opens with the ABS page's current 2003-04 start");
assert.ok(live.giniSih.rows[0].date <= "1995-06-30", "the ABS income survey's Gini opens with 1994-95");
assert.ok(live.giniSih.rows.every((r) => r.v > live.giniHilda.rows.find((h) => h.date === r.date)?.v - 0.005 || !live.giniHilda.rows.some((h) => h.date === r.date)), "the ABS survey runs at or above HILDA in shared years (why they stay two lines)");
assert.equal(live.oecdGdp, undefined, "the total-GDP lane gave way to per person (2026-11-16)");
assert.ok(live.prod.rows[0].date <= "1982-01-01", "GDP per hour worked reaches its 1979 first y/y");
assert.equal(live.aweReal.rows[0].date, "1995-08-31", "real weekly earnings opens a year after the archive's August 1994 level");
assert.equal(live.aweRealLevel.rows[0].date, "1994-08-31", "the Actual earnings lane opens at the archive's first quarterly level");
assert.equal(live.aweRealLevel.rows.at(-1).date, live.aweReal.rows.at(-1).date, "both earnings modes end on the same real print");
assert.equal(live.prodUsLevel.rows[0].date, "1947-03-31", "the BLS series opens in 1947");
assert.ok(live.prodEaLevel.rows[0].date <= "1995-03-31", "Eurostat's euro-area series opens in 1995");
assert.ok(live.prodJpLevel.rows[0].date <= "1980-03-31" && live.prodKrLevel.rows[0].date <= "1983-03-31", "the OECD's two Asian series open with their first quarters");
assert.equal(live.prodMarketLevel.rows[0].date, "1994-09-30", "market and non-market productivity open with the Labour Account's first quarter");
assert.equal(live.prodNonMarketLevel.rows.at(-1).date, live.prodMarketLevel.rows.at(-1).date, "both sector lines end on the same quarter");
assert.equal(live.wpiRealLevel.rows[0].date, "1997-09-30", "the real Wage Price Index opens with the ABS series, September 1997");
assert.equal(live.wpiRealLevel.rows.find((r) => r.date === "2012-06-30").v, 100, "the real index is rebased to the June quarter 2012");
assert.equal(live.wpiRealLevel.rows.at(-1).date, live.wpiReal.rows.at(-1).date, "both rates-of-pay modes end on the same quarter");
assert.ok(live.oecdGdpMed.rows[0].date <= "2000-01-01", "OECD median GDP per person reaches the 90s");
assert.ok(live.oecdUnempMed.rows[0].date <= "2000-01-01", "OECD median unemployment reaches the 90s");
assert.ok(live.oecdProd10Med.rows[0].date <= "2006-01-01" && live.oecdProd10Med.rows.at(-1).date === live.oecdProdMed.rows.at(-1).date, "the ten-year median runs from the mid-2000s to the same quarter as the annual one");
assert.ok(live.oecdProdMed.rows[0].date <= "2000-01-01", "OECD median output per worker reaches the 90s");
assert.ok(live.oecdWageMed.rows[0].date <= "1995-01-01", "OECD median real wage reaches the early 90s");
assert.ok(live.oecdGiniMed.rows[0].date <= "2014-01-01", "OECD median Gini opens with its methodology era's 25-member years");
assert.ok(live.cpiMonthly.rows[0].date >= "2024-01-01", "the printed monthly CPI lane is the complete-monthly era");
assert.ok(live.ausGap.rows[0].date <= "1996-12-31", "Australia's deviation lane opens at the band's 1996 adoption");
/* the handoff the extractor certified really is tight on disk */
{
  const qByDate = new Map(live.cpi.rows.map((x) => [x.date, x.v]));
  const diffs = live.cpiMonthly.rows.filter((m) => qByDate.has(m.date)).map((m) => Math.abs(m.v - qByDate.get(m.date)));
  assert.ok(diffs.length >= 1, "quarterly and monthly eras intersect for the check");
  assert.ok(Math.max(...diffs) <= HANDOFF_DRIFT, `committed quarterly↔monthly drift ${Math.max(...diffs).toFixed(1)}pt ≤ ${HANDOFF_DRIFT}`);
}
console.log("3. committed data/macro.json: OK");
console.log("test-macro: OK");
