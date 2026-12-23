/* direction-history.mjs: National direction before this term, pollster by pollster, and by group; trust in government
   and life satisfaction. */
import fs from "node:fs";
import path from "node:path";
import { fitTrust, mean as tmean, quant as tquant, toTerms as trustTerms } from "../newtracker/trust-model.mjs";
import { fitLife, REF as LIFE_REF } from "../newtracker/life-model.mjs";
import { ROOT, JUR, MNF, mx, ymOf, dayOf, r1, r2, ELECTION, fwLabel } from "./polls.mjs";
import {
  HE_WINDOW, SAMPLE_CAP, HL_DEFF, rowN, midMs, ddays, AGE_SHARE, SEX_SHARE, houseEffectsFor, pairLeanFor, monthWithSe, POLL_BY_KEY,
} from "./averages.mjs";
import { DIR, dirSample, DIRM, DIR_BY } from "./direction.mjs";
import { SEC_STATES, RM_DIR_GROUPS, ESS_DIR_GROUPS, RB_DIR_GROUPS, ESS_DIR, direction } from "./issue-waves.mjs";

/* ---- 5dp. national direction, the houses' runs before this term ----
   SEC Newgate starts the multi-house span in March 2022, Essential joins
   in June 2022 and RedBridge/Accent in February 2024. Every printed wave
   joins in its own month; these are not treated as a continuously staffed
   panel of four. The estimator is the headline's – sample-weighted
   monthly means, repeat waves deflated to sqrt(m), intervals from the
   spread floored by sampling error. Two-house stretches use pairLeanFor
   (an unidentified level means no whole gap can be assigned to one house);
   three or more houses use houseEffectsFor as the current-term series
   does. House-reprinted series carry an exact month only, placed at its
   midpoint in the model but labelled with their month and no fieldwork
   days. Before March 2022 Roy Morgan's printed waves alone supply the
   series. Waves with no printed sample take the standing 1200 default. */
const DIR_PRE_FROM = "2022-03";
const DIR_PRE_HOUSES = ["Roy Morgan", "SEC Newgate", "Essential", "RedBridge/Accent", "Freshwater"];
const dirPreLeanFor = (rows) => {
  const firms = [...new Set(rows.map((r) => r.firm))];
  const multiple = houseEffectsFor(rows);
  const pairs = new Map();
  const at = (firm, t) => {
    // Coverage varies by month. Only the multi-house estimator can charge an
    // individual house a whole measured lean; where just two houses overlap,
    // use those two houses' own pair, half the unidentified gap either side.
    const here = [...new Set(rows.filter((r) => Math.abs(ddays(r.mid, t)) <= HE_WINDOW).map((r) => r.firm))];
    if (here.length < 3) {
      const key = here.join("|");
      if (!pairs.has(key)) pairs.set(key, pairLeanFor(rows.filter((r) => here.includes(r.firm))));
      return pairs.get(key).at(firm, t);
    }
    return multiple.at(firm, t);
  };
  return { firms, estimable: multiple.estimable, evidenceN: multiple.evidenceN,
    snapshot: multiple.snapshot, at,
    gapAt: (t) => firms.length < 2 ? null : at(firms[0], t) - at(firms[1], t) };
};
export const directionPre = (() => {
  if (DIRM) return DIRM.directionPre;
  if (JUR || !direction.length) return null;
  const to = direction[0].ym;                    // exclusive: the pooled series takes over here
  const inPre = (ym) => ym && ym >= DIR_PRE_FROM && ym < to;
  const live = DIR.filter((d) => d.right != null && d.wrong != null && inPre(ymOf(d.date)));
  const liveKeys = new Set(DIR.map((d) => `${d.pollster}|${d.date}|${d.right}|${d.wrong}`));
  const file = path.join(ROOT, "data", "direction-history.json");
  const hist = (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")).waves : [])
    .filter((w) => (w.end || w.month) && w.right != null && w.wrong != null && inPre(w.month || ymOf(w.end))
      && w.pollster !== "McKinnon"
      && !liveKeys.has(`${w.pollster || "Roy Morgan"}|${w.end}|${w.right}|${w.wrong}`))
    .map((w) => ({ date: w.end || `${w.month}-15`, dateStart: w.start && w.start !== w.end ? w.start : null,
      month: w.month || null, pollster: w.pollster || "Roy Morgan", right: w.right, wrong: w.wrong, sample: w.sample,
      dateLabel: w.label || (w.month ? `${MNF[+w.month.slice(5, 7) - 1]} ${w.month.slice(0, 4)}` : null), url: w.url || null }));
  const waves = [...live.map((d) => ({ date: d.date, dateStart: d.dateStart || null, pollster: d.pollster,
      right: d.right, wrong: d.wrong, sample: dirSample(d), dateLabel: null, url: d.url || null })), ...hist]
    .filter((w) => DIR_PRE_HOUSES.includes(w.pollster))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (new Set(waves.map((w) => w.pollster)).size < 2) return null;
  const rowsOf = (k) => waves.map((w) => ({ ym: w.month || ymOf(w.date), mid: midMs(w), x: w[k],
    n: Math.min(w.sample || 1200, SAMPLE_CAP), firm: w.pollster }));
  const rR = rowsOf("right"), rW = rowsOf("wrong");
  const he = { right: dirPreLeanFor(rR), wrong: dirPreLeanFor(rW) };
  const months = [];
  for (let y = +DIR_PRE_FROM.slice(0, 4), m = +DIR_PRE_FROM.slice(5, 7); ; m++) {
    if (m > 12) { m = 1; y++; }
    const ym = `${y}-${String(m).padStart(2, "0")}`;
    if (ym >= to) break;
    months.push(ym);
  }
  const series = months.map((ym) => {
    const r = monthWithSe(rR, he.right, ym), w = monthWithSe(rW, he.wrong, ym);
    if (!r || !w) return null;
    const right = r1(r.v), wrong = r1(w.v);
    return { ym, x: mx(ym), right, wrong, unsure: r1(Math.max(0, 100 - right - wrong)), net: r1(right - wrong),
      n: r.n, rightCi: r1(1.96 * r.se), wrongCi: r1(1.96 * w.se) };
  }).filter(Boolean);
  // the waves themselves, as the panel's dots (the current term's are directionPolls)
  const polls = waves.map((w) => ({ x: mx(ymOf(w.date)) + (dayOf(w.date) - 15) / 365, pollster: w.pollster,
    released: w.date, dateLabel: w.dateLabel || fwLabel(w.dateStart, w.date), right: w.right, wrong: w.wrong,
    sample: w.sample ?? null,
    ...(w.url ? { url: w.url } : {}) }));
  /* Before March 2022 Roy Morgan asked alone. Its months are built the same
     way (monthWithSe: sample-weighted, sqrt(m) repeat deflation, the
     interval from the spread between its waves floored by sampling error)
     with no lean to remove – one house has no consensus to lean from – so
     the line and its band run on in the same form behind the pooled
     stretch. A month no wave printed stays absent; the panel breaks the
     line across gaps longer than a quarter. */
  const solo = (() => {
    const ws = (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")).waves : [])
      .filter((w) => (w.end || w.published) && w.right != null && w.wrong != null
        && (w.pollster || "Roy Morgan") === "Roy Morgan" && ymOf(w.end || w.published) < DIR_PRE_FROM)
      .map((w) => ({ date: w.end || w.published, dateStart: w.start && w.start !== w.end ? w.start : null,
        pollster: "Roy Morgan", right: w.right, wrong: w.wrong, sample: w.sample, dateLabel: w.label || null, url: w.url || null }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const rows = (k) => ws.map((w) => ({ ym: ymOf(w.date), mid: midMs(w), x: w[k], n: Math.min(w.sample || 1200, SAMPLE_CAP), firm: w.pollster }));
    const sr = rows("right"), sw = rows("wrong");
    const yms = [...new Set(sr.map((r) => r.ym))].sort();
    const series = yms.map((ym) => {
      const r = monthWithSe(sr, null, ym), w = monthWithSe(sw, null, ym);
      if (!r || !w) return null;
      const right = r1(r.v), wrong = r1(w.v);
      return { ym, x: mx(ym), right, wrong, unsure: r1(Math.max(0, 100 - right - wrong)), net: r1(right - wrong),
        n: r.n, rightCi: r1(1.96 * r.se), wrongCi: r1(1.96 * w.se) };
    }).filter(Boolean);
    return { series, waves: ws };
  })();
  for (const w of solo.waves) polls.push({ x: mx(ymOf(w.date)) + (dayOf(w.date) - 15) / 365, pollster: w.pollster,
    released: w.date, dateLabel: w.dateLabel || fwLabel(w.dateStart, w.date), right: w.right, wrong: w.wrong,
    sample: w.sample ?? null,
    ...(w.url ? { url: w.url } : {}) });
  polls.sort((a, b) => a.x - b.x);
  const gap = (k) => { const g = he[k].gapAt(Date.parse(to + "-01T00:00:00Z")); return g == null ? null : r1(g); };
  return { from: DIR_PRE_FROM, to, houses: he.right.firms, series, polls, solo: solo.series,
    // firms[0] minus firms[1] at the hand-over, for Info and the build log
    gapAtJoin: { right: gap("right"), wrong: gap("wrong") } };
})();

/* The panel's GROUP views (the select on the National direction chart).
   Two federal-only sources, both left as printed – never house-adjusted,
   never smoothed; the panel caption says so:
   · directionStates – SEC Newgate's per-State state-direction readings from
     data/sec-direction-states.json (its own question, "perceived direction
     of individual states", five mainland states). right only before the
     cache horizon; points ride `x` exactly (no estimation). NOT in the
     panel's select: each state rates its own direction, not the nation's,
     so it is no subgroup of the national question – it waits for a home
     of its own.
   · directionGroups – the subgroup views, every split read OFF ITS OWN
     WAVE and anchored to the national headline, never pooled as raw
     prints: Roy Morgan's "Analysis by …" prose splits from
     data/roymorgan-direction-groups.json (the gender pair, and the
     voting-intention right/wrong shares; ALP's right share plus the
     wrong-share of every other group – a fortnight that printed no cut
     for a group simply leaves that wave out of its pool),
     Essential's banked mood splits from
     data/essential-direction-groups.json (gender and age bands on the
     wave field of every Essential wave: right/wrong/unsure cells; the
     unsure cell never charts), and RedBridge/Accent's statement
     tables from data/redbridge-direction-groups.json (vote, vote
     softness, generation, gender, location, education and home
     ownership on the three waves that print them; income, stress and
     the Nov-only trims are banked, not surfaced). Houses MERGE at
     group level exactly the
     way they merge at all-voters level: each wave's group figure is
     differenced against the all-voters figure its own release printed
     (the wave's house lean cancels in the difference, so no group-grain
     house effects are needed), the gaps pool n-weighted month by month
     across houses, and the pooled gap rides the lean-adjusted
     all-voters headline. Men appears once – Essential's, Roy
     Morgan's and RedBridge/Accent's readings meet in one line, each
     house's own readings still shown dot by dot.
   · directionStateNote – the latest Roy Morgan release's printed state
     highest/lowest extremes; the full state table is paywalled, so the
     extremes are the only state cut that exists.

   Tip provenance: every group/state series row that joins a polls.json
   direction row carries that row's pollster / dateLabel / released /
   sample fields, the exact fields TrendChart's dot tip reads off meta
   (see directionPolls below for the same contract), so a group dot
   identifies its wave – fieldwork window, n where a sample is on file,
   and the click-through to the archive row – the way a headline dot
   does. A banked month or wave with no row to join simply carries none
   of the fields, and the render layer falls back to the month label. */
const dirTipOf = (d) => ({
  pollster: d.pollster,
  dateLabel: fwLabel(d.dateStart, d.date),
  released: d.date,
  sample: POLL_BY_KEY.get(d.date + "|" + d.pollster)?.sample || d.sample || null,
});
export const directionStateNote = (() => {
  if (!RM_DIR_GROUPS?.waves) return null;
  const dates = Object.keys(RM_DIR_GROUPS.waves).filter((d) => RM_DIR_GROUPS.waves[d]?.stateExtremes).sort();
  const d = dates[dates.length - 1];
  return d ? { date: d, ...RM_DIR_GROUPS.waves[d].stateExtremes } : null;
})();
/* §5t Trust in the federal government – the National mood section's Trust
   view. ANUpoll's waves come from its official reader, and OECD's two series
   from CSO's labelled national-government dataset; other surveys are
   hand-filed in data/trust-government.json. Each words its
   question its own way (confidence v trust, four-point v 0–10, "the
   national government" v "people in government"), so nothing here is
   pooled or lean-adjusted. ANUpoll (role "line") is the only one asked
   quarterly and draws the line; its 2024 move from the Life in Australia
   panel to ORU's opt-in panel is a break the chart keeps visible (`panel`).
   "dot" series ride as their own readings over that line; "long" series
   draw the long view, each on its own. Every reading gains its x. */
export const trustGov = (() => {
  if (JUR) return null; // federal trust only; a state build has no Trust view
  let src;
  try { src = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "trust-government.json"), "utf8")); }
  catch { return null; }
  const series = (src.series || []).map((s) => ({
    ...s,
    readings: [...s.readings].sort((a, b) => a.date.localeCompare(b.date)).map((r) => ({ ...r, x: mx(r.date) })),
  }));
  if (!series.some((s) => s.role === "line")) return null;
  /* ---- 5t. one line from every survey (trust-model.mjs, 2026-11-22) -----
     ANUpoll, Scanlon, the AES, the OECD survey, Edelman, Essential and
     McKinnon, each through its own lean (ANUpoll's and Scanlon's earlier
     panels as surveys of their own), printed on the AES's terms (TRUST_REF). The OECD
     and Edelman global averages are moved onto the same terms by their own
     survey's lean in Australia. */
  /* the survey whose terms the line is printed on: the AES since 2026-11-23
     (user decision; it reaches back to 1969, so history sharpens and the
     present widens), ANUpoll's current panel before */
  const TRUST_REF = "AES";
  const TRUST_N = { "ANUpoll (Life in Australia)": 3000, ANUpoll: 3500, Essential: 1000, "Essential (federal parliament)": 1000, McKinnon: 4300, "Scanlon (telephone)": 1500, Scanlon: 3500, AES: 2000, "OECD Australia": 2000, Edelman: 1150, AustraliaSCAN: 2000 };
  const houseOf = (s, r) => s.id === "anupoll" ? (r.panel === "lia" ? "ANUpoll (Life in Australia)" : "ANUpoll")
    : s.id === "scanlon" ? (r.mode === "tel" ? "Scanlon (telephone)" : "Scanlon")
    : ({ essential: "Essential", "essential-parliament": "Essential (federal parliament)", mckinnon: "McKinnon", aes: "AES", "oecd-au": "OECD Australia", edelman: "Edelman", australiascan: "AustraliaSCAN" })[s.id] || null;
  const TDAY = (ym) => Math.floor(Date.parse(ym + "-15T00:00:00Z") / 86400000);
  const readings = [];
  for (const s of series) for (const r of s.readings) {
    const house = houseOf(s, r);
    if (house) readings.push({ house, day: TDAY(r.date), v: r.v, n: r.n || TRUST_N[house], sid: s.id, date: r.date });
  }
  const tFirst = Math.min(...readings.map((r) => r.day)), tLast = Math.max(...readings.map((r) => r.day));
  const ymOfDay = (d) => new Date(d * 86400000).toISOString().slice(0, 7);
  const months = [];
  for (let y = +ymOfDay(tFirst).slice(0, 4), m = +ymOfDay(tFirst).slice(5, 7); ; m++) {
    if (m > 12) { m = 1; y++; }
    const ym = `${y}-${String(m).padStart(2, "0")}`, day = TDAY(ym);
    if (day > tLast) break;
    if (day >= tFirst) months.push({ ym, day });
  }
  /* "since just after the latest election": the first ANUpoll wave after it */
  const lastElec = ["2022-05-21", "2025-05-03"].filter((d) => TDAY(d.slice(0, 7)) <= tLast).pop();
  const anu = series.find((s) => s.id === "anupoll");
  const afterElec = lastElec && anu.readings.find((r) => r.date > lastElec.slice(0, 7));
  const yearAgo = tLast - 365, elecDay = afterElec ? TDAY(afterElec.date) : null;
  const t0 = Date.now();
  const fit = fitTrust(readings, { core: new Set(["ANUpoll", "Essential", "McKinnon", "Scanlon", "AES", "OECD Australia", "Edelman"]), ref: TRUST_REF,
    days: [...months.map((m) => m.day), yearAgo, ...(elecDay ? [elecDay] : [])], nDraw: 1000 });
  const at = (day) => fit.draws.map((d) => d.v[fit.slotOfDay.get(day)]);
  /* changes are measured on the pooled level with the reference's lean held
     at today's value, so a change is movement in trust, not the reference
     survey's own drift (2026-11-23) */
  const atPooled = (day) => fit.draws.map((d) => 100 / (1 + Math.exp(-(d.m[fit.slotOfDay.get(day)] + d.hRef))));
  const S = (a) => ({ v: r1(tmean(a)), lo: r1(tquant(a, 0.025)), hi: r1(tquant(a, 0.975)) });
  /* the line is drawn from the start of the run of months, ending now, whose
     95% band is under BAND_MAX points: 20 at first (user decision 2026-11-22),
     25 since the user asked for a line from 2010 (2026-11-23), where the band
     runs 18–23 points wide; the month of the pandemic jump itself (its band
     widens for a moment by design) doesn't break the run */
  const BAND_MAX = 25;
  /* earlier, the line is drawn dashed with a fainter band where its band is
     under BAND_FAINT points – from 1993, when AustraliaSCAN and the AES give
     yearly-ish readings (user ask 2026-11-23: "extended drawn") */
  const BAND_FAINT = 36;
  const mRows = months.map(({ ym, day }) => { const s = S(at(day)); return { ym, x: mx(ym), ...s, on: s.hi - s.lo < BAND_MAX, faint: s.hi - s.lo < BAND_FAINT }; });
  const jumpYms = new Set(["2020-03"]);
  let firstOn = mRows.length - 1;
  while (firstOn > 0 && (mRows[firstOn - 1].on || jumpYms.has(mRows[firstOn - 1].ym))) firstOn--;
  let firstFaint = firstOn;
  while (firstFaint > 0 && mRows[firstFaint - 1].faint) firstFaint--;
  const nowA = at(tLast), diffS = (a, b) => { const d = a.map((v, i) => v - b[i]); const s = S(d); return { chg: s.v, lo: s.lo, hi: s.hi, sig: s.lo > 0 || s.hi < 0, pUp: r2(d.filter((v) => v > 0).length / d.length) }; };
  /* "the lowest since <month>": the latest earlier month whose line sits at
     or below today's, provided today sits significantly below every month
     between (95% of draws) – else no claim; "record" when no earlier month
     in the span is at or below today */
  const extreme = (fromYm, low) => {
    const span = months.filter((m) => m.ym >= fromYm && m.day < tLast - 60);
    const nowMean = tmean(nowA);
    const atOrBeyond = span.filter((m) => (low ? tmean(at(m.day)) <= nowMean : tmean(at(m.day)) >= nowMean));
    const last = atOrBeyond[atOrBeyond.length - 1];
    const between = span.filter((m) => !last || m.day > last.day);
    const sigBetween = between.every((m) => { const a = at(m.day); let k = 0; for (let i = 0; i < a.length; i++) if (low ? nowA[i] < a[i] : nowA[i] > a[i]) k++; return k / a.length >= 0.95; });
    if (!sigBetween || !between.length) return null;
    return last ? { since: last.ym } : { record: true };
  };
  const leanAdj = (house, day) => fit.leanAt(house, day);
  const adj = {};
  for (const r of readings) (adj[r.sid] ||= []).push({ date: r.date, x: mx(r.date), v: r1(trustTerms(r.v, leanAdj(r.house, r.day))) });
  /* a global average moves onto the reference's terms by its own survey's lean in
     Australia, as the Ipsos world figure does on the direction chart */
  const avgAdj = (sid, house) => { const s = series.find((x) => x.id === sid); return s ? s.readings.map((r) => ({ date: r.date, x: mx(r.date), v: r1(trustTerms(r.v, leanAdj(house, TDAY(r.date)))), printed: r.v, countries: r.countries })) : []; };
  const oecdAvgAdj = avgAdj("oecd-avg", "OECD Australia"), edelmanAvgAdj = avgAdj("edelman-avg", "Edelman");
  const brk = (a, b, day) => r1(trustTerms(50, -leanAdj(a, day)) - trustTerms(50, -leanAdj(b, day)));
  const model = {
    ref: TRUST_REF, method: "bayes", draws: fit.n, months: mRows, firstOn: mRows[firstOn].ym, bandMax: BAND_MAX, firstFaint: mRows[firstFaint].ym, bandFaint: BAND_FAINT,
    now: { ym: ymOfDay(tLast), x: mx(ymOfDay(tLast)), ...S(nowA),
      year: { from: ymOfDay(yearAgo), ...diffS(nowA, atPooled(yearAgo)) },
      ...(elecDay ? { election: { date: lastElec, ym: afterElec.date, ...diffS(nowA, atPooled(elecDay)) } } : {}),
      low2020: extreme("2020-01", true), high2020: extreme("2020-01", false), lowOn: extreme(mRows[firstOn].ym, true) },
    adj, oecdAvgAdj, edelmanAvgAdj,
    /* how far an earlier panel read above the current one, in points near 50% */
    breaks: { anupoll: brk("ANUpoll (Life in Australia)", "ANUpoll", TDAY("2024-01")), scanlon: brk("Scanlon (telephone)", "Scanlon", TDAY("2018-07")) },
  };
  console.log(`trust model: ${readings.length} readings in ${((Date.now() - t0) / 1000).toFixed(1)}s | now ${model.now.v} [${model.now.lo}, ${model.now.hi}] on ${TRUST_REF}'s terms`
    + ` | year ${model.now.year.chg} [${model.now.year.lo}, ${model.now.year.hi}] | line from ${model.firstOn} | breaks ANU ${model.breaks.anupoll} Scanlon ${model.breaks.scanlon}`
    + ` | best ${JSON.stringify(fit.best)}${fit.edges.length ? " | GRID EDGE " + fit.edges : ""}`);
  return { series, model };
})();
/* §5u Life satisfaction – the National mood section's third view.
   Hand-filed in data/life-satisfaction.json; every reading keeps its printed
   figure. One line from the surveys that move together (life-model.mjs:
   ANUpoll's two panels and the ABS General Social Survey), on ANUpoll's
   current panel's terms. HILDA and one-off surveys ride beside it as
   printed. Annual readings (a year only) sit at their series' midMonth. */
export const lifeSat = (() => {
  if (JUR) return null;
  let src;
  try { src = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "life-satisfaction.json"), "utf8")); }
  catch (e) { console.error("life satisfaction: view SKIPPED – " + e.message); return null; }
  const ymOfR = (s, r) => (r.date.length === 4 ? `${r.date}-${s.midMonth || "07"}` : r.date.slice(0, 7));
  const series = (src.series || []).map((s) => ({
    ...s,
    readings: [...s.readings].sort((a, b) => a.date.localeCompare(b.date)).map((r) => ({ ...r, x: mx(ymOfR(s, r)) })),
  })).filter((s) => s.readings.length);

  /* DemosAU's 0–100 score: the newest wave of its wellbeing index on file
     (a later wave carries its own id, "life-satisfaction-<year>"), with that
     wave's own fieldwork dates */
  let snapshots = [];
  try {
    const demos = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "demosau-one-offs.json"), "utf8"));
    const d = (demos.one_offs || []).filter((e) => /^life-satisfaction(-|$)/.test(e.id))
      .sort((a, b) => a.waveDate.localeCompare(b.waveDate)).pop();
    if (d) {
      const tables = d.data?.tables || [];
      const all = tables.find((t) => t.name === "All Respondents");
      const score = tables.find((t) => t.name === "Index scores")?.rows.find((r) => r[0] === "Life Satisfaction Score");
      if (!all || !score) throw new Error(d.id + " has no distribution or no score table");
      const day = (iso, year) => `${+iso.slice(8, 10)} ${MNF[+iso.slice(5, 7) - 1]}${year ? " " + iso.slice(0, 4) : ""}`;
      const f = d.fieldwork;
      snapshots = [{
        id: "demosau-life-satisfaction", house: "DemosAU", scaleMax: 100,
        date: d.waveDate.slice(0, 7), field: f ? `${day(f.start, f.start.slice(0, 4) !== f.end.slice(0, 4))} – ${day(f.end, true)}` : null,
        n: d.sample, v: +score[1], source: d.articleUrl,
        question: d.question,
        note: "So it isn’t comparable with the 0–10 means.",
        distribution: all.rows.map((r) => ({ label: r[0], v: +r[1] })),
      }];
    }
  } catch (e) { console.error("life satisfaction: DemosAU snapshot SKIPPED – " + e.message); }
  if (!series.length) return null;

  const houseOf = (s, r) => (s.id === "anupoll" ? (r.panel === "lia" ? "anupoll-lia" : LIFE_REF) : s.id === "abs-gss" ? "abs-gss" : null);
  /* sample sizes where a wave's is not printed in what is filed: ANUpoll's
     usual wave */
  const LIFE_N = { "anupoll-lia": 3300, [LIFE_REF]: 3500, "abs-gss": 5000 };
  const LDAY = (ym) => Math.floor(Date.parse(ym + "-15T00:00:00Z") / 86400000);
  const readings = [];
  for (const s of series) for (const r of s.readings) {
    const house = houseOf(s, r);
    if (house) readings.push({ house, day: LDAY(ymOfR(s, r)), v: r.v, n: r.n || LIFE_N[house], sid: s.id, date: r.date, ym: ymOfR(s, r) });
  }
  if (!readings.some((r) => r.house === LIFE_REF)) return { ...src, series, snapshots, model: null };
  const rFirst = Math.min(...readings.map((r) => r.day)), rLast = Math.max(...readings.map((r) => r.day));
  const ymOfDay = (d) => new Date(d * 86400000).toISOString().slice(0, 7);
  const months = [];
  for (let y = +ymOfDay(rFirst).slice(0, 4), m = +ymOfDay(rFirst).slice(5, 7); ; m++) {
    if (m > 12) { m = 1; y++; }
    const ym = `${y}-${String(m).padStart(2, "0")}`, day = LDAY(ym);
    if (day > rLast) break;
    months.push({ ym, day });
  }
  /* "since just after the election": ANUpoll's first wave from the polling month on */
  const elecYm = ELECTION.date.slice(0, 7);
  const after = readings.filter((r) => r.house === LIFE_REF && r.ym >= elecYm && r.day < rLast).sort((a, b) => a.day - b.day)[0] || null;
  const yearAgo = LDAY(`${+ymOfDay(rLast).slice(0, 4) - 1}${ymOfDay(rLast).slice(4)}`);
  const t0 = Date.now();
  const fit = fitLife(readings, { days: [...months.map((m) => m.day), yearAgo, ...(after ? [after.day] : [])], nDraw: 2000 });
  const at = (day) => fit.draws.map((d) => d.v[fit.slotOfDay.get(day)]);
  const S = (a) => ({ v: r2(tmean(a)), lo: r2(tquant(a, 0.025)), hi: r2(tquant(a, 0.975)) });
  /* the line runs from ANUpoll's first wave: before it there are only the
     General Social Survey's readings years apart, which show as dots */
  const from = ymOfDay(Math.min(...readings.filter((r) => r.house !== "abs-gss").map((r) => r.day)));
  const mRows = months.filter((m) => m.ym >= from).map(({ ym, day }) => ({ ym, x: mx(ym), ...S(at(day)) }));
  const nowA = at(rLast);
  const diffS = (a, b) => { const d = a.map((v, i) => v - b[i]); const s = S(d); return { chg: s.v, lo: s.lo, hi: s.hi, sig: s.lo > 0 || s.hi < 0, pUp: r2(d.filter((v) => v > 0).length / d.length) }; };
  /* "the lowest since <month>": today must sit significantly below every
     month after that one (95% of draws); "record" when no earlier month on
     the solid line is at or below today */
  const lowest = (() => {
    const span = months.filter((m) => m.ym >= from && m.day < rLast - 60), nowMean = tmean(nowA);
    const last = span.filter((m) => tmean(at(m.day)) <= nowMean).pop();
    const between = span.filter((m) => !last || m.day > last.day);
    const sure = between.every((m) => { const a = at(m.day); let k = 0; for (let i = 0; i < a.length; i++) if (nowA[i] < a[i]) k++; return k / a.length >= 0.95; });
    if (!between.length || !sure) return null;
    return last ? { since: last.ym } : { record: true };
  })();
  /* how likely today is the lowest month of the whole solid line */
  const pLowest = (() => {
    const earlier = months.filter((m) => m.ym >= from && m.day < rLast - 60).map((m) => at(m.day));
    let k = 0; for (let i = 0; i < nowA.length; i++) if (earlier.every((a) => nowA[i] <= a[i])) k++;
    return r2(k / nowA.length);
  })();
  const adj = {};
  for (const r of readings) (adj[r.sid] ||= []).push({ date: r.date, x: mx(r.ym), v: r2(r.v - fit.leanAt(r.house, r.day)), printed: r.v });
  const gap = fit.draws.map((d) => d.panel);
  const model = {
    ref: "ANUpoll", method: "bayes", draws: fit.n, readings: readings.length, months: mRows,
    inModel: [...new Set(readings.map((r) => r.sid))],
    now: { ym: ymOfDay(rLast), x: mx(ymOfDay(rLast)), ...S(nowA),
      year: { from: ymOfDay(yearAgo), ...diffS(nowA, at(yearAgo)) },
      ...(after ? { election: { date: ELECTION.date, ym: after.ym, ...diffS(nowA, at(after.day)) } } : {}),
      lowest, pLowest },
    /* ANUpoll's newest printed wave, and whether any wave on file prints lower */
    latestPrint: (() => { const rs = series.find((s) => s.id === "anupoll").readings, a = rs[rs.length - 1]; return { ym: a.date.slice(0, 7), v: a.v, lowest: rs.every((r) => r.v >= a.v) }; })(),
    adj, panelGap: fit.panelDay != null ? { ym: ymOfDay(fit.panelDay), ...S(gap) } : null,
  };
  console.log(`life model: ${readings.length} readings in ${((Date.now() - t0) / 1000).toFixed(1)}s | now ${model.now.v} [${model.now.lo}, ${model.now.hi}]`
    + ` | year ${model.now.year.chg} [${model.now.year.lo}, ${model.now.year.hi}]${after ? ` | since election ${model.now.election.chg} [${model.now.election.lo}, ${model.now.election.hi}]` : ""}`
    + ` | lowest ${JSON.stringify(lowest)} p ${pLowest} | line from ${from} | LiA gap ${model.panelGap?.v} [${model.panelGap?.lo}, ${model.panelGap?.hi}]`
    + ` | best ${JSON.stringify(fit.best)}${fit.edges.length ? " | GRID EDGE " + fit.edges : ""}`);
  return { ...src, series, snapshots, model };
})();
export const directionStates = (() => {
  if (!SEC_STATES?.series) return null;
  // the states bank keys by month; the tip row resolves the wave-END month
  // first, then the publication and fieldwork-start months (the same
  // resolution the expanded-poll breakdown ledger uses)
  const secTipByMonth = (() => {
    const byMonth = new Map();
    const pass = (read) => {
      for (const d of DIR.filter((x) => x.pollster === "SEC Newgate")) {
        const s = read(d);
        if (s) { const ym = ymOf(String(s).slice(0, 10)); if (!byMonth.has(ym)) byMonth.set(ym, d); }
      }
    };
    pass((d) => d.date); pass((d) => d.published); pass((d) => d.dateStart);
    return byMonth;
  })();
  const perState = {};
  for (const st of SEC_STATES.states || []) {
    const rows = SEC_STATES.series[st] || [];
    perState[st] = {
      label: st,
      source: "SEC Newgate",
      head: rows.length ? rows[rows.length - 1] : null,
      series: rows.map((r) => ({
        ym: r.month, x: mx(r.month), right: r.right, wrong: r.wrong ?? null,
        ...(secTipByMonth.get(r.month) ? dirTipOf(secTipByMonth.get(r.month)) : {}),
      })),
    };
  }
  return perState;
})();
export const directionGroups = (() => {
  const out = {};
  const dirRowByDate = (pollster) => {
    const m = new Map();
    for (const d of DIR.filter((x) => x.pollster === pollster)) m.set(d.date, d);
    return m;
  };
  /* Substrate: one row per (group, wave), ALREADY DIFFERENCED against the
     all-voters figure the same wave printed – gapR/gapW are the group's
     right/wrong minus the wave's all-voters right/wrong, so a house's
     lean on the headline level never enters the pool. The approximate
     95% margin on a gap is the subset-of-total one: the group sits
     inside the total, so the gap's variance is p(1−p)(1/n_group −
     1/n_all), not the sum of the two. The group's base is the wave's
     effective sample (rowN / HL_DEFF, the voting-intention row filed
     beside the direction row; a wave with no sample on file takes
     rowN's standing 1200 convention) times the group's share of adults
     or of that wave's voting intention. A group whose share cannot be
     pinned (Roy Morgan folds its "Other" voters into the Independent
     figure) carries n: null and no margin – it pools at equal weight. */
  const gapMarg = (v, n, eff) =>
    v == null || !n || n >= eff ? null
    : r1(196 * Math.sqrt((v / 100) * (1 - v / 100) * (1 / n - 1 / eff)));
  const acc = (label, dim, pollster, pt, eff, share, meta) => {
    const g = (out[label] ??= { label, dim, pollsters: [], rows: [] });
    if (!g.pollsters.includes(pollster)) g.pollsters.push(pollster);
    const n = eff && share ? Math.round(eff * share) : null;
    g.rows.push({
      ...pt, pollster, n,
      gapR: pt.right == null || pt.refRight == null ? null : r1(pt.right - pt.refRight),
      gapW: pt.wrong == null || pt.refWrong == null ? null : r1(pt.wrong - pt.refWrong),
      gapCiR: gapMarg(pt.right, n, eff),
      gapCiW: gapMarg(pt.wrong, n, eff),
      ...meta,
    });
  };
  if (RM_DIR_GROUPS?.waves) {
    const rmRows = dirRowByDate("Roy Morgan");
    // the wave's voting-intention shares, as fractions of the whole sample
    const RM_VOTE = { "One Nation voters": "onp", "Coalition voters": "lnp", "Greens voters": "grn", "Labor voters": "alp" };
    const voteShare = (label) => (vi) => {
      const k = RM_VOTE[label];
      if (!vi || !k || vi[k] == null) return null;
      return (vi[k] / 100) * (1 - (vi.undecided || 0) / 100);
    };
    /* differencing needs the all-voters figure, and Roy Morgan's own
       all-voters print IS the polls.json direction row: a wave the row
       bank never reached cannot be differenced, so it joins no pool */
    const push = (label, dim, date, right, wrong, share) => {
      const row = rmRows.get(date) || null;
      if (!row) return;
      const vi = POLL_BY_KEY.get(date + "|Roy Morgan") || null;
      const sh = typeof share === "function" ? share(vi) : share;
      acc(label, dim, "Roy Morgan", {
        date, ym: ymOf(date), right, wrong,
        refRight: row.right, refWrong: row.wrong,
      }, rowN(vi) / HL_DEFF, sh, dirTipOf(row));
    };
    for (const [date, w] of Object.entries(RM_DIR_GROUPS.waves)) {
      if (w.gender) {
        push("Men", "gender", date, w.gender.Men.r, w.gender.Men.w, SEX_SHARE.Men);
        push("Women", "gender", date, w.gender.Women.r, w.gender.Women.w, SEX_SHARE.Women);
      }
      if (w.vote) {
        push("One Nation voters", "vote", date, null, w.vote["One Nation"].w, voteShare("One Nation voters"));
        push("Coalition voters", "vote", date, null, w.vote["L-NP"].w, voteShare("Coalition voters"));
        push("Other party voters", "vote", date, null, w.vote.Other.w, null);
        push("Independent voters", "vote", date, null, w.vote.Independent.w, null);
        push("Greens voters", "vote", date, null, w.vote.Greens.w, voteShare("Greens voters"));
        push("Labor voters", "vote", date, w.vote.ALP.r ?? null, w.vote.ALP.w, voteShare("Labor voters"));
      }
    }
  }
  if (ESS_DIR_GROUPS?.waves) {
    const essRows = dirRowByDate("Essential");
    const push = (label, dim, date, cell, wave, share) => {
      const row = wave.dirRow ? essRows.get(wave.dirRow) : null;
      const vi = wave.dirRow ? POLL_BY_KEY.get(wave.dirRow + "|Essential") : null;
      // the wave's own TOTAL cell is the reference: the figure printed
      // beside the bands in the same report
      acc(label, dim, "Essential", {
        date, ym: ymOf(date), right: cell.r, wrong: cell.w,
        refRight: wave.total ? wave.total.r : null,
        refWrong: wave.total ? wave.total.w : null,
      }, rowN(vi || row) / HL_DEFF, share, row ? dirTipOf(row) : {});
    };
    for (const [date, w] of Object.entries(ESS_DIR_GROUPS.waves)) {
      push("Men", "gender", date, w.Men, w, SEX_SHARE.Men);
      push("Women", "gender", date, w.Women, w, SEX_SHARE.Women);
      push("18–34", "age", date, w["18–34"], w, AGE_SHARE["18-34"]);
      push("35–54", "age", date, w["35–54"], w, AGE_SHARE["35-54"]);
      push("55+", "age", date, w["55+"], w, AGE_SHARE["55+"]);
    }
  }
  if (RB_DIR_GROUPS?.waves) {
    const rbRows = dirRowByDate("RedBridge/Accent");
    /* Only gender can be sized: the statements print no group bases,
       and the vote-intention cuts are shares of ALL voters while the
       poll row's primaries exclude undecided – with no undecided share
       on the row or in the statement, a vote group's size can't be
       pinned without inventing a figure. Every other group pools at
       equal weight with no margin. Income, stress and the Nov-only
       trims stay banked – a print that appeared once gives the select
       a one-point series. */
    const VOTE_LABEL = {
      "Labor": "Labor voters", "Coalition": "Coalition voters",
      "Liberal": "Liberal voters", "CLP/LNP/Nat": "CLP/LNP/Nat voters",
      "One Nation": "One Nation voters", "Greens": "Greens voters",
      "Other parties and candidates": "Other voters",
      "Undecided / will not vote": "Undecided voters",
    };
    const SOFT_LABEL = { "Solid": "Solid voters", "Soft": "Soft voters", "Very soft": "Very soft voters" };
    const DIMS = ["vote", "softness", "generation", "gender", "location", "education", "ownership"];
    const push = (label, dim, date, cell, share) => {
      if (!cell) return;
      const row = rbRows.get(date) || null;
      if (!row) return;
      const vi = POLL_BY_KEY.get(date + "|RedBridge/Accent") || null;
      acc(label, dim, "RedBridge/Accent", {
        date, ym: ymOf(date), right: cell.r, wrong: cell.w,
        refRight: row.right, refWrong: row.wrong,
      }, rowN(vi || row) / HL_DEFF, share, dirTipOf(row));
    };
    for (const [date, w] of Object.entries(RB_DIR_GROUPS.waves)) {
      const dims = w.dims || {};
      for (const dim of DIMS) {
        for (const [printed, cell] of Object.entries(dims[dim] || {})) {
          const label = dim === "vote" ? (VOTE_LABEL[printed] || printed)
            : dim === "softness" ? (SOFT_LABEL[printed] || printed)
            : printed;
          push(label, dim, date, cell, dim === "gender" ? SEX_SHARE[printed] ?? null : null);
        }
      }
    }
  }
  /* Merge: pool the per-wave gaps n-weighted month by month (a wave
     with no size joins at equal weight), turn each month's pool into a
     point ON the lean-adjusted all-voters line for that month, and keep
     every house's own readings beside the line as dots anchored the
     same way. The pooled gap's margin pools the per-wave margins as
     √(Σ(wᵢcᵢ)²)/Σwᵢ – independent waves, so the variances add; a pool
     of only unsized waves carries none. A wave older than the headline
     era (the `direction` series starts May 2025) has no month to anchor
     to, and drops. */
  const byYm = new Map((direction || []).map((p) => [p.ym, p]));
  const pool = (rows, gapKey, ciKey) => {
    const ws = rows.filter((r) => r[gapKey] != null);
    if (!ws.length) return { v: null, ci: null };
    const wOf = (r) => r.n || 1;
    const W = ws.reduce((s, r) => s + wOf(r), 0) || ws.length;
    const v = r1(ws.reduce((s, r) => s + wOf(r) * r[gapKey], 0) / W);
    const ci = ws.some((r) => r[ciKey] != null)
      ? r1(Math.sqrt(ws.reduce((s, r) => (r[ciKey] != null ? s + wOf(r) ** 2 * r[ciKey] ** 2 : s), 0)) / W) : null;
    return { v, ci };
  };
  const emit = {};
  for (const [label, g] of Object.entries(out)) {
    const byMonth = new Map();
    for (const r of g.rows) { let a = byMonth.get(r.ym); if (!a) byMonth.set(r.ym, a = []); a.push(r); }
    const series = [], raw = [];
    for (const [ym, rs] of [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      const H = byYm.get(ym);
      if (!H) continue;
      const pr = pool(rs, "gapR", "gapCiR"), pw = pool(rs, "gapW", "gapCiW");
      series.push({
        ym, x: H.x,
        right: pr.v == null || H.right == null ? null : r1(H.right + pr.v),
        wrong: pw.v == null || H.wrong == null ? null : r1(H.wrong + pw.v),
        rightCi: pr.ci, wrongCi: pw.ci,
        gapR: pr.v, gapW: pw.v,
      });
      for (const r of rs) raw.push({
        date: r.date, ym,
        x: mx(ym) + (dayOf(r.date) - 15) / 365,
        pollster: r.pollster,
        right: r.gapR == null || H.right == null ? null : r1(H.right + r.gapR),
        wrong: r.gapW == null || H.wrong == null ? null : r1(H.wrong + r.gapW),
        gapR: r.gapR, gapW: r.gapW,
        ...(r.released ? { dateLabel: r.dateLabel, released: r.released, sample: r.sample } : {}),
      });
    }
    emit[label] = {
      label, dim: g.dim,
      houses: [...g.pollsters].sort(),
      sized: g.rows.some((r) => r.n != null),
      series, raw,
    };
  }
  return Object.keys(emit).length ? emit : null;
})();

/* The same banks again, joined onto single waves so an expanded poll
   can list, under its national direction line, the breakdowns ITS OWN
   release printed: SEC Newgate's five-state perceived-direction table
   (banked per wave-END month), Roy Morgan's release-prose gender /
   voting-intention splits plus its printed state extremes (banked per
   release date; the full state table is paywalled, so the release's
   named most/least states are the only state cut there is), and
   Essential's
   national-mood gender / age trend cuts (banked per report date in the
   assimilated CSV; the wave is found by its printed headline figures,
   not its date – the Guardian stamp wanders a day either way).
   Figures as printed – never house-adjusted or smoothed. A wave whose
   release printed no split at all carries nothing, and availability is
   per-wave.
   Attached HERE because the loaders above hadn't landed when DIR_BY was
   computed – decorate the committed DIR_BY entries in place and dir's
   three emitters (directionOnlyPolls, §6 individualPolls, §6c Latest)
   carry `bg` automatically. */
{
  const attach = (key, rows) => { const e = DIR_BY.get(key); if (e && rows) e.bg = rows; };
  if (SEC_STATES?.series) {
    // the states bank keys by month; a wave's own month is tried first,
    // then publication month, then the fieldwork-start month (the Nov-2025
    // wave ended in the report's month but ran from October)
    for (const d of DIR) {
      if (d.pollster !== "SEC Newgate") continue;
      const ym = [d.date, d.published, d.dateStart].filter(Boolean).map((s) => ymOf(String(s).slice(0, 10)))
        .find((m) => (SEC_STATES.states || []).some((st) => (SEC_STATES.series[st] || []).some((r) => r.month === m)));
      if (!ym) continue;
      const cuts = (SEC_STATES.states || [])
        .map((st) => { const r = (SEC_STATES.series[st] || []).find((x) => x.month === ym); return r ? { label: st, right: r.right, wrong: r.wrong ?? null } : null; })
        .filter((c) => c && c.wrong != null);
      if (cuts.length) attach(d.date + "|" + d.pollster, [{ head: "By state, % right–wrong:", cuts }]);
    }
  }
  if (RM_DIR_GROUPS?.waves) {
    const partOf = { "One Nation": "onp", "L-NP": "lnp", "ALP": "alp", "Greens": "grn", "Independent": "ind", "Other": "oth" };
    const labOf = { "One Nation": "One Nation", "L-NP": "Coalition", "ALP": "Labor", "Greens": "Greens", "Independent": "Independents", "Other": "Other parties" };
    const RM_STATE_ABBR = { "New South Wales": "NSW", Victoria: "VIC", Queensland: "QLD", "South Australia": "SA", "Western Australia": "WA", Tasmania: "TAS", "Australian Capital Territory": "ACT", "Northern Territory": "NT" };
    for (const [date, w] of Object.entries(RM_DIR_GROUPS.waves)) {
      const rows = [];
      if (w.gender)
        rows.push({ head: "By gender, % right–wrong:",
          cuts: ["Men", "Women"].filter((g) => w.gender[g]).map((g) => ({ label: g, right: w.gender[g].r ?? null, wrong: w.gender[g].w })) });
      if (w.vote)
        rows.push({ head: "By voting intention, % saying wrong track:", form: "wrong",
          cuts: Object.keys(labOf).filter((g) => w.vote[g]).map((g) => ({ label: labOf[g], k: partOf[g], right: w.vote[g].r ?? null, wrong: w.vote[g].w })) });
      // the release's printed state extremes – the full table is paywalled,
      // so the named most/least pair is the whole state cut; abbreviations
      // match the SEC bank's so the two state rows read alike
      if (w.stateExtremes)
        rows.push({ head: "State extremes, % wrong track:", form: "wrong",
          cuts: ["highest", "lowest"].map((tag) => ({ label: RM_STATE_ABBR[w.stateExtremes[tag].state] ?? w.stateExtremes[tag].state, wrong: w.stateExtremes[tag].w })) });
      if (rows.length) attach(date + "|Roy Morgan", rows);
    }
  }
  if (ESS_DIR?.waves) {
    // matched to its wave by the printed headline, never by date alone –
    // two captures can sit a day apart (2022-08-08 vs 2022-08-09), and
    // the figures are what the row and the table share
    const DAY = 864e5;
    for (const d of DIR) {
      if (d.pollster !== "Essential" || d.right == null || d.wrong == null) continue;
      const anchor = +new Date(String(d.published || d.date).slice(0, 10) + "T00:00Z");
      let best = null;
      for (const [dt, w] of Object.entries(ESS_DIR.waves)) {
        if (w.Trend?.r !== d.right || w.Trend?.w !== d.wrong) continue;
        const gap = Math.abs(+new Date(dt + "T00:00Z") - anchor);
        if (gap <= 7 * DAY && (!best || gap < best.gap)) best = { gap, w };
      }
      if (!best) continue;
      const rows = [];
      const pick = (dim) => best.w[dim] ? { label: dim, right: best.w[dim].r ?? null, wrong: best.w[dim].w } : null;
      // Men/Women, not the CSV's Male/Female – the Roy Morgan bank beside
      // this one renders the same split that way
      const gender = ["Male", "Female"].map((dim, i) => { const c = pick(dim); return c ? { ...c, label: ["Men", "Women"][i] } : null; }).filter(Boolean);
      if (gender.length === 2) rows.push({ head: "By gender, % right–wrong:", cuts: gender });
      const age = [{ dim: "18-34", label: "18–34" }, { dim: "35-54", label: "35–54" }, { dim: "55+", label: "55+" }]
        .map(({ dim, label }) => { const c = pick(dim); return c ? { ...c, label } : null; }).filter(Boolean);
      if (age.length === 3) rows.push({ head: "By age, % right–wrong:", cuts: age });
      if (rows.length) attach(d.date + "|" + d.pollster, rows);
    }
  }
}
