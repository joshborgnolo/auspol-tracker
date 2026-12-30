// Fixture test for the accuracy payload's IMPLIED-BASIS fields – the
// "Primaries on last-election flows" view of the accuracy panel (shipped
// 2026-10-21). gen-data now emits, beside every published-basis figure, the
// same final poll re-scored on its primaries put through ONE flow table –
// the flows counted at the election that opened the term (FLOW_LEF) – as
// alp2ppImp/errImp per house, meanImp/errImp/absErrImp/sameSideImp/worstImp
// per cycle, and a firmsImp leaderboard next to firms.
//
// The test REPLAYS accuracyCycles' raw map verbatim from data/polls.json and
// flows.mjs (verbatim-replica idiom, as test-primary-order.mjs) and asserts
// the emitted 9f09dca2 asset agrees with it field for field – so a change to
// the imp derivation, the flow tables, or a data edit that should move an
// implied figure fails loudly here rather than re-scoring silently.
//
// Run:
//   node .build/newtracker/test-acc-basis.mjs
// Exits non-zero if any expectation fails.

import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FLOW_ERAS, FLOW_LEF, impliedEraAlp2pp, impliedLefAlp2pp, tppIsOurs } from "./flows.mjs";
import { outOfNationalScope } from "../cycle-scope.mjs";

let fails = 0;
const ok = (name, cond, extra = "") => {
  if (!cond) fails++;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${cond ? "" : `\n      ${extra}`}`);
};
const die = (msg) => { console.error(`FAIL ${msg}`); process.exit(1); };

/* --- the live data, from the 9f09dca2 asset the page reads --- */
const dataFile = readdirSync(new URL("./assets/", import.meta.url))
  .find((f) => f.startsWith("9f09dca2") && f.endsWith(".js"));
if (!dataFile) die("could not find the 9f09dca2 data asset");
const win = {};
new Function("window", readFileSync(fileURLToPath(new URL(`./assets/${dataFile}`, import.meta.url)), "utf8"))(win);
const A = win.AUSPOL && win.AUSPOL.accuracy;
if (!A || !Array.isArray(A.cycles)) die("accuracy.cycles missing from the data asset");

const POLLS = JSON.parse(readFileSync(fileURLToPath(new URL("../../data/polls.json", import.meta.url)), "utf8"));
const ELECTIONS = POLLS.elections, cyclePolls = POLLS.cyclePolls;

/* --- VERBATIM replicas of the gen-data pieces (keep in step) --- */
const r1 = (v) => Math.round(v * 10) / 10;
/* the averages round a tie away from zero: 1983's is 55.15 less 53.2, which a float holds as 1.9499999… */
const tie = (v) => Math.sign(v) * Math.round(Math.abs(v) * 10 + 1e-6) / 10 + 0;
const share2pp = (p) => (p.tpp_lnp != null && p.tpp_alp + p.tpp_lnp > 0) ? (p.tpp_alp / (p.tpp_alp + p.tpp_lnp)) * 100 : p.tpp_alp;
const ddays = (a, b) => (a - b) / 86400000;
const ACC_WINDOW_DAYS = 14;
const ACC_CANON = {
  "Morgan": "Roy Morgan", "Newspoll-YouGov": "Newspoll",
  "Resolve Strategic": "Resolve", "Freshwater Strategy": "Freshwater",
  "RedBridge/Accent": "RedBridge", "Spectre Strategy": "Spectre",
  "Morgan (second series)": "Roy Morgan (second series)",
};
const accCanon = (f) => ACC_CANON[f] || f;
/* mirrors gen-data's ACC_EXCLUDED: modelled waves (YouGov MRP 2025) never
   reach the board – the same firm filed a later conventional poll, and a
   model is not a poll. Pin the row's absence, not just its non-counting. */
const ACC_EXCLUDED = new Set(["YouGov MRP", "Morgan (second series)", "Roy Morgan (second series)"]);
/* the one second-series final the board shows (see gen-data), and the one-value-per-house mean */
const ACC_BOARD_SHOWN = new Set(["1998|Roy Morgan (second series)"]);
const accGroup = (f) => (/^Roy Morgan( |$)/.test(f) ? "Roy Morgan" : f);
const accGroupMean = (rows, f) => {
  const g = new Map();
  for (const h of rows) (g.get(accGroup(h.firm)) || g.set(accGroup(h.firm), []).get(accGroup(h.firm))).push(f(h));
  return [...g.values()].reduce((t, v) => t + v.reduce((a, b) => a + b, 0) / v.length, 0) / g.size;
};
/* FLOW_LEF is keyed by the election that OPENED the term: the flow table a
   called-election cycle is scored through is the one for the election
   immediately before it. */
const lefYears = Object.keys(FLOW_LEF).map(Number).sort((a, b) => a - b);
const lefFor = (calledYear) => {
  const below = lefYears.filter((y) => y < calledYear).pop();
  return below == null ? null : FLOW_LEF[below];
};

/* per-cycle replica of accuracyCycles' raw map + post-processing */
const replayCycle = (src) => {
  const e = ELECTIONS["e" + src];
  const eMs = new Date(e.date).getTime();
  const winDays = ACC_WINDOW_DAYS;
  const inWindow = (cyclePolls[src] || []).filter((p) => {
    if (p.firm === "Election" || /exit/i.test(p.firm) || outOfNationalScope(p)) return false;
    if (p.tpp_alp == null && p.primaryOnly !== true) return false;
    if (p.dateApprox && p.dateApprox !== "final") return false;
    const d = ddays(eMs, new Date(p.date).getTime());
    return d >= 0 && d <= winDays;
  });
  const byHouse = new Map();
  for (const p of [...inWindow].sort((a, b) => a.date.localeCompare(b.date)))
    byHouse.set(accCanon(p.firm), p);
  const t = lefFor(Number(src));
  const raw = [...byHouse.entries()]
    .filter(([firm]) => !ACC_EXCLUDED.has(firm) || ACC_BOARD_SHOWN.has(src + "|" + firm))
    .map(([firm, p]) => {
      const primaryOnly = p.primaryOnly === true && p.tpp_alp == null;
      const alp = primaryOnly ? null : share2pp(p);
      const imp = primaryOnly ? null : tppIsOurs(p) ? alp : p.tppEra != null ? impliedEraAlp2pp(FLOW_ERAS[p.tppEra], p) : impliedLefAlp2pp(t, p);
      return { firm, date: p.date, alp, errRaw: alp == null ? null : alp - e.tpp_alp, imp, primaryOnly };
    });
  if (!raw.length) return null;
  const houses = raw.map((h) => ({
    firm: h.firm, ...(accGroup(h.firm) !== h.firm ? { group: accGroup(h.firm) } : {}), date: h.date, primaryOnly: h.primaryOnly,
    alp2pp: h.alp == null ? null : r1(h.alp), err: h.errRaw == null ? null : r1(h.errRaw),
    alp2ppImp: h.imp == null ? null : r1(h.imp),
    errImp: h.imp == null ? null : r1(h.imp - e.tpp_alp),
  })).sort((a, b) => (a.err == null ? Infinity : Math.abs(a.err)) - (b.err == null ? Infinity : Math.abs(b.err)));
  const meanPoll = raw.some((h) => h.alp == null) ? null : accGroupMean(houses, (h) => h.alp2pp);
  const impHouses = houses.filter((h) => h.errImp != null);
  const impRaw = raw.filter((h) => h.imp != null).map((h) => h.imp - e.tpp_alp);
  const impMean = impHouses.length ? accGroupMean(impHouses, (h) => h.alp2ppImp) : null;
  return {
    primaryOnly: raw.some((h) => h.primaryOnly),
    houses, n: houses.length,
    err: meanPoll == null ? null : tie(meanPoll - e.tpp_alp),
    absErr: meanPoll == null ? null : tie(Math.abs(meanPoll - e.tpp_alp)),
    sameSide: raw.every((h) => h.errRaw != null) && raw.length >= 2 && (raw.every((h) => h.errRaw > 0) || raw.every((h) => h.errRaw < 0)),
    worst: meanPoll == null ? null : r1(Math.max(...houses.map((h) => Math.abs(h.err)))),
    meanImp: impMean == null ? null : tie(impMean),
    errImp: impMean == null ? null : tie(impMean - e.tpp_alp),
    absErrImp: impMean == null ? null : tie(Math.abs(impMean - e.tpp_alp)),
    sameSideImp: impRaw.length >= 2 && (impRaw.every((v) => v > 0) || impRaw.every((v) => v < 0)),
    worstImp: impHouses.length ? r1(Math.max(...impHouses.map((h) => Math.abs(h.errImp)))) : null,
    // kept for per-house probing below
    _raw: raw, _e: e,
  };
};

const num = (a, b) => a === b || (a != null && b != null && Math.abs(a - b) < 1e-9);
const close = (a, b) => a == null || b == null ? a === b : Math.abs(a - b) <= 0.05;

/* --- 1. every cycle's house rows match the replay, field for field --- */
for (const c of A.cycles) {
  const rep = replayCycle(c.year);
  if (!rep) { fails++; console.log(`FAIL replay found no in-window houses for ${c.year}`); continue; }
  ok(`${c.year}: house count matches`, c.houses.length === rep.houses.length,
    `asset ${c.houses.length} vs replay ${rep.houses.length}`);
  const mismatches = [];
  if (c.houses.length === rep.houses.length) {
    for (let i = 0; i < rep.houses.length; i++) {
      const got = c.houses[i], want = rep.houses[i];
      for (const k of ["firm", "date", "primaryOnly", "alp2pp", "err", "alp2ppImp", "errImp"])
        if (!num(got[k], want[k]))
          mismatches.push(`house[${i}] ${want.firm} ${k}: asset ${got[k]} vs replay ${want[k]}`);
    }
  }
  ok(`${c.year}: house rows match the replay (firm/date/alp2pp/err/alp2ppImp/errImp)`,
    mismatches.length === 0, mismatches.slice(0, 4).join("; "));
  for (const k of ["n", "primaryOnly", "err", "absErr", "sameSide", "worst", "meanImp", "errImp", "absErrImp", "sameSideImp", "worstImp"]) {
    ok(`${c.year}: ${k} matches the replay`, num(c[k], rep[k]),
      `asset ${c[k]} vs replay ${rep[k]}`);
  }
  /* An expressly primary-only row has neither figure. Every other row has both. */
  for (const h of c.houses)
    ok(`${c.year} ${h.firm}: published and implied 2PP stay distinct`,
      h.primaryOnly === true
        ? [h.alp2pp, h.err, h.alp2ppImp, h.errImp].every((v) => v === null)
        : h.alp2pp != null && h.alp2ppImp != null && h.errImp != null && close(h.errImp, h.alp2ppImp - c.result),
      JSON.stringify(h));
}

/* --- 2. implied rises from the same primaries the published row carries ---
   Era rows (tppEra) already score implied last-election flows, so for them
   the two bases are the one number; every later house's implied figure must
   equal impliedLefAlp2pp on the raw row's primaries (the replay above pins
   the value, this pins the mechanism). */
{
  const nonEraCycles = A.cycles.filter((c) => Number(c.year) >= 1993 && !c.primaryOnly);
  ok("at least one post-1993 cycle exists to re-score", nonEraCycles.length >= 8,
    `${nonEraCycles.length} cycles`);
  const eraCycles = A.cycles.filter((c) => Number(c.year) < 1993);
  const eraDrift = [], printedDrift = [];
  for (const c of eraCycles)
    for (const h of c.houses) {
      const raw = (cyclePolls[c.year] || []).find((p) => accCanon(p.firm) === h.firm && p.date === h.date);
      if (raw && !tppIsOurs(raw) && raw.tpp_alp != null) {
        /* a pre-1993 row that carries the house's PRINTED 2PP (1990 Saulwick,
           SMH 24 Mar 1990; Saulwick and McNair Anderson, 1977–84) is scored like any later house: published = what it
           printed, implied = its primaries through the term's flow table */
        const imp = raw.tppEra != null ? impliedEraAlp2pp(FLOW_ERAS[raw.tppEra], raw) : impliedLefAlp2pp(lefFor(Number(c.year)), raw);
        if (imp == null || h.alp2ppImp !== r1(imp) || h.alp2pp !== r1(share2pp(raw)))
          printedDrift.push(`${c.year} ${h.firm}: pub ${h.alp2pp} imp ${h.alp2ppImp} vs flows ${imp}`);
        continue;
      }
      if (h.alp2ppImp !== h.alp2pp || h.errImp !== h.err)
        eraDrift.push(`${c.year} ${h.firm}: pub ${h.alp2pp}/${h.err} vs imp ${h.alp2ppImp}/${h.errImp}`);
    }
  ok("pre-1993 printed-2PP rows: implied = primaries through the term's flows", printedDrift.length === 0, printedDrift.join("; "));
  ok("pre-1993 era rows without a printed 2PP: the two bases are the one number", eraDrift.length === 0,
    eraDrift.join("; "));
}

/* --- 3. firmsImp leaderboard matches a replayed aggregation of errImp --- */
{
  const byFirm = new Map();
  for (const c of A.cycles)
    for (const h of c.houses) {
      if (h.errImp == null) continue;
      const e = byFirm.get(h.firm) || [];
      e.push({ year: c.year, err: h.errImp });
      byFirm.set(h.firm, e);
    }
  const want = [...byFirm.entries()].map(([firm, cycles]) => ({
    firm, n: cycles.length, cycles,
    meanErr: r1(cycles.reduce((t, x) => t + x.err, 0) / cycles.length),
    meanAbs: r1(cycles.reduce((t, x) => t + Math.abs(x.err), 0) / cycles.length),
  })).sort((a, b) => b.n - a.n || a.meanAbs - b.meanAbs);
  ok("accuracy.firmsImp exists and matches the replay",
    JSON.stringify(A.firmsImp) === JSON.stringify(want),
    `asset ${(A.firmsImp || []).length} firms vs replay ${want.length}`);
  /* published leaderboard left exactly as before (still ranks Galaxy 0.9) */
  const gal = (A.firms || []).find((f) => f.firm === "Galaxy");
  ok("published leaderboard unchanged: Galaxy meanAbs 0.9 with 5 elections",
    !!gal && gal.meanAbs === 0.9 && gal.n === 5, JSON.stringify(gal));
  ok("accuracy.meanAbsImp present",
    typeof A.meanAbsImp === "number", JSON.stringify(A.meanAbsImp));
}

/* --- 4. spot pins: the figures a reader will quote --- */
{
  const y25 = A.cycles.find((c) => Number(c.year) === 2025);
  if (!y25) die("no 2025 cycle in accuracy.cycles");
  const np = y25.houses.find((h) => h.firm === "Newspoll");
  const yg = y25.houses.find((h) => h.firm === "YouGov");
  ok("2025 Newspoll: published 52.5, implied-through-2022-flows 53.0 (result 55.2)",
    !!np && np.alp2pp === 52.5 && np.alp2ppImp === 53.0 && y25.result === 55.2,
    JSON.stringify({ np, result: y25 && y25.result }));
  ok("2025 YouGov: implied-through-2022-flows 53.9 vs published 52.2",
    !!yg && yg.alp2pp === 52.2 && yg.alp2ppImp === 53.9, JSON.stringify(yg));
  const y07 = A.cycles.find((c) => Number(c.year) === 2007);
  const gal07 = y07 && y07.houses.find((h) => h.firm === "Galaxy");
  ok("2007 Galaxy: printed 52, implied-through-2004-flows 52.3",
    !!gal07 && gal07.alp2pp === 52 && gal07.alp2ppImp === 52.3, JSON.stringify(gal07));
  /* ACC_EXCLUDED (2026-11-04, user call): the MRP wave never reaches the
     board – absent from 2025's rows, not merely discounted in them */
  ok("2025 YouGov MRP is absent from the row set",
    !y25.houses.some((h) => h.firm === "YouGov MRP"));
  ok("2025: 10 pollsters, mean 52.3 (miss -2.9), implied mean 52.4 (-2.8)",
    y25.n === 10 && y25.houses.length === 10 && y25.mean === 52.3 && y25.err === -2.9
      && y25.meanImp === 52.4 && y25.errImp === -2.8,
    JSON.stringify({ n: y25.n, rows: y25.houses.length, mean: y25.mean, err: y25.err, meanImp: y25.meanImp, errImp: y25.errImp }));
  ok("YouGov MRP joins no firms record",
    !(A.firms || []).some((f) => f.firm === "YouGov MRP") && !(A.firmsImp || []).some((f) => f.firm === "YouGov MRP"));
}

/* Roy Morgan's second series (user call 2026-12-10): only the 1998 final shows on the board, as its own
   row; 1996, 2001 and 2004 stay off, and the election's mean counts Morgan once (its two series averaged). */
{
  const rows = (y) => A.cycles.find((c) => c.year === y).houses;
  ok("the 1998 second-series Morgan final shows as its own row", rows(1998).some((h) => h.firm === "Roy Morgan (second series)" && h.group === "Roy Morgan") && rows(1998).some((h) => h.firm === "Roy Morgan"));
  ok("no other second-series Morgan row reaches the board", [1996, 2001, 2004].every((y) => !rows(y).some((h) => /face-to-face|phone/.test(h.firm))));
  const c98 = A.cycles.find((c) => c.year === 1998), pick = (f) => c98.houses.find((h) => h.firm === f).alp2pp;
  const others = c98.houses.filter((h) => !/^Roy Morgan/.test(h.firm)).map((h) => h.alp2pp);
  const morgan = (pick("Roy Morgan") + pick("Roy Morgan (second series)")) / 2;
  ok("1998's mean takes Morgan once, at the mean of its two series", Math.abs(c98.mean - r1((others.reduce((a, b) => a + b, 0) + morgan) / (others.length + 1))) < 0.06);
}

/* the report line, so a run shows what the toggle's imp side currently says */
{
  const y25 = A.cycles.find((c) => Number(c.year) === 2025);
  console.log(`\nimplied-basis spot: 2025 meanImp ${y25.meanImp}`
    + ` (published side ${y25.mean});`
    + ` firmsImp head: ${A.firmsImp.filter((f) => f.n > 1).slice(0, 3).map((f) => `${f.firm} ${f.meanAbs}`).join(" · ")}`);
}

if (fails) { console.error(`\n${fails} failure(s)`); process.exit(1); }
console.log("all ok");
