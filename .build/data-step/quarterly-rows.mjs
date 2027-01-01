/* quarterly-rows.mjs: Resolve's quarterly releases as the polls table lists them. TABLE ONLY: a quarter
   pools monthly polls that already count, so nothing here reaches an average, a model or a chart. The past
   terms' rows ride cycle-source.json as `quarterlies`; this term's are ordinary "Resolve (pooled)" rows in
   polls.json, and take their group tables and ratings from here. */
import fs from "node:fs";
import path from "node:path";
import { ROOT, JUR, cyclePolls, noAggNoteFor } from "./polls.mjs";

const HOUSE = "Resolve (pooled)";
const PARTIES = ["alp", "lnp", "grn", "onp", "oth"];
const GROUP = { Male: "Men", Female: "Women", Victoria: "Vic", Queensland: "Qld", "Western Australia": "WA",
  "South Australia": "SA", "Inner City": "Inner city" };
const DIM = { state: "state", gender: "gender", age: "age", income: "income" };

const read = () => {
  if (JUR) return null;
  return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "resolve-quarterly.json"), "utf8"));
};
const Q = read();

/* "Others" as the table's one column: independents, United Australia and the rest */
const shares = (r = {}) => {
  const oth = r.oth == null ? null : r.oth + (r.ind ?? 0) + (r.uap ?? 0);
  return { alp: r.alp ?? null, lnp: r.lnp ?? null, grn: r.grn ?? null, onp: r.onp ?? null, oth };
};
const any = (o) => Object.values(o).some((v) => v != null);
/* add one group's printed shares to a row's `dem`, each beside its gap from the quarter's all-voters share */
function addGroup(dem, dim, group, responses, total) {
  const s = shares(responses);
  if (!any(s)) return;
  const g = GROUP[group] || group, at = ((dem[dim] ||= {})[g] ||= {});
  for (const k of PARTIES) {
    if (at[k]?.share != null) continue;
    at[k] = { share: s[k], g: s[k] != null && total[k] != null ? s[k] - total[k] : null };
  }
}
const dimOf = (kind, group) => DIM[kind] || (/seats/i.test(group) ? "seat" : "place");

/* a release's own group tables */
function tablesDem(wave) {
  const dem = {}, total = shares(wave.total);
  for (const t of wave.tables || [])
    if (t.measurement === "primary" && t.kind !== "all-voters") addGroup(dem, dimOf(t.kind, t.group), t.group, t.responses, total);
  return dem;
}
/* One Nation by group, quarter by quarter, from the May 2025 to May 2026 analysis */
function addRolling(dem, block) {
  for (const t of Q?.rollingAnalysis?.tables || [])
    if (t.block === block && ["gender", "age", "income", "other"].includes(t.kind))
      addGroup(dem, dimOf(t.kind, t.group), t.group, t.responses, {});
}

/* a leader's net rating where the quarter printed all-voters answers for it */
function netOf(wave, leader) {
  const t = (wave.tables || []).find((t) => t.measurement === "performance" && t.kind === "all-voters" && t.leader === leader);
  if (!t) return null;
  const r = t.responses, sum = (total, a, b) => r[total] ?? (r[a] == null && r[b] == null ? null : (r[a] ?? 0) + (r[b] ?? 0));
  const good = sum("totalGood", "veryGood", "good"), poor = sum("totalPoor", "veryPoor", "poor");
  return r.net ?? (good == null || poor == null ? null : good - poor);
}
const LEADERS = {
  2019: { pm: "Scott Morrison", opp: "Anthony Albanese" },
  2022: { pm: "Anthony Albanese", opp: "Peter Dutton" },
};
/* a quarter is listed at the last day of the last monthly Resolve poll it pooled. These name the window
   where the release gave no first or last day */
const SPAN = { "2022-q1": ["2022-01-01", "2022-04-05"], "2022-q4": ["2022-10-01", "2022-12-09"], "2024-q4": ["2024-10-01", "2024-12-08"] };
const MONTHLY = Object.values(cyclePolls || {}).flat().filter((p) => /^Resolve/.test(p.firm || "")).map((p) => p.date).sort();
const spanOf = (wave) => SPAN[wave.id] || [wave.dateStart, wave.date];
const lastWave = ([from, to]) => MONTHLY.filter((d) => d >= from && d <= to).pop() || to;
const LABEL = { "2022-q1": "mid-Jan–early Apr", "2022-q4": "Oct–early Dec", "2024-q2": "Feb–Apr", "2024-q4": "Oct–Dec" };
const monthSpan = (label) => label.replace(/^\d{4}\s*/, "");

function pastRow(wave) {
  const date = lastWave(spanOf(wave)), term = date < "2022-05-21" ? 2019 : 2022;
  const total = shares(wave.total), dem = tablesDem(wave), who = LEADERS[term];
  /* `alb` is Albanese's share and `opp` the other leader's, whichever of them was prime minister */
  const pp = wave.preferredPm || {};
  const pm = term === 2019 ? pp.opp : pp.alb, opp = term === 2019 ? pp.alb : pp.opp;
  const rating = (leader) => { const net = netOf(wave, leader); return net == null ? null : { net }; };
  const ap = { pm: rating(who.pm), opp: rating(who.opp) };
  return [term, {
    k: "quarterly|" + wave.id, h: HOUSE, d: date, start: wave.dateStart || null,
    f: LABEL[wave.id] || monthSpan(wave.label), n: wave.sample ?? null,
    c: "SMH/The Age", url: wave.article, published: wave.published.slice(0, 10),
    ...(any(total) ? { p: total } : {}),
    ...(pm != null && opp != null ? { ppms: [{ s: { PM: pm, Opposition: opp } }] } : {}),
    ...(ap.pm || ap.opp ? { ap, apMetric: "approval" } : {}),
    ...(Object.keys(dem).length ? { dem } : {}),
    na: noAggNoteFor({ pollster: HOUSE }),
    readerNote: { source: wave.note || "Resolve’s quarterly release: three monthly polls read together." },
  }];
}

/* July to September 2023 had no release of its own. The February to April 2024 release printed it beside
   the quarters around it, by state and by age; no all-voters figure or sample came with it. */
const PRINTED_LATER = (() => {
  const dem = {}, rows = (dim, group, v) => addGroup(dem, dim, group,
    { alp: v[0], lnp: v[1], grn: v[2], onp: v[3], uap: v[4], ind: v[5], oth: v[6] }, {});
  rows("state", "NSW", [40, 34, 10, 6, 1, 8, 2]);
  rows("state", "Victoria", [40, 29, 13, 4, 2, 9, 3]);
  rows("state", "Queensland", [30, 37, 12, 8, 2, 9, 2]);
  rows("state", "Western Australia", [34, 35, 13, 3, 1, 11, 2]);
  rows("state", "South Australia", [43, 24, 11, 7, 3, 10, 2]);
  rows("age", "18–34", [39, 23, 24, 4, 2, 6, 2]);
  rows("age", "35–54", [36, 32, 11, 7, 2, 11, 2]);
  rows("age", "55+", [38, 40, 3, 5, 1, 10, 2]);
  rows("seat", "Marginal seats", [36, 37, 11, 5, 1, 9, 2]);
  // by gender only the two major parties were printed
  addGroup(dem, "gender", "Men", { alp: 39, lnp: 34 }, {});
  addGroup(dem, "gender", "Women", { alp: 37, lnp: 31 }, {});
  return dem;
})();

export const QUARTERLIES = (() => {
  const out = {};
  if (!Q) return out;
  for (const wave of Q.historicalWaves) {
    if (spanOf(wave)[1] >= "2025-05-03") continue;
    const [term, row] = pastRow(wave);
    (out[term] ||= []).push(row);
  }
  (out[2022] ||= []).push({
    k: "quarterly|2023-q3", h: HOUSE, d: lastWave(["2023-07-01", "2023-09-30"]), start: "2023-07-01", f: "Jul–Sep", n: null, c: "SMH/The Age",
    url: "https://www.smh.com.au/politics/federal/men-swing-support-to-dutton-as-labor-loses-ground-in-battleground-states-20240503-p5fop3.html",
    published: "2024-05-07", dem: PRINTED_LATER, na: noAggNoteFor({ pollster: HOUSE }),
    readerNote: { source: "Resolve released no quarterly for July to September 2023. These group figures were printed for comparison in its February to April 2024 release, without a sample size or an all-voters figure." },
  });
  out[2022].sort((a, b) => a.d.localeCompare(b.d));
  return out;
})();

/* this term's quarters, by the date their polls.json row carries: the group tables each row lists */
export const QUARTERLY_NOW = new Map();
/* [row date, the quarter's own release, the quarter in the May 2025 to May 2026 analysis] */
for (const [date, release, block] of [["2025-09-13", "2025-q3", "2025-q3"], ["2025-12-07", null, "2025-q4"], ["2026-03-14", "2026-q1", "2026-q1"]]) {
  if (!Q) break;
  const wave = Q.historicalWaves.find((w) => w.id === release);
  const dem = wave ? tablesDem(wave) : {};
  for (const [dim, groups] of Object.entries(Q.waves.find((w) => w.id === release)?.proseCuts || {}))
    for (const [group, r] of Object.entries(groups)) addGroup(dem, dim, group, r, {});
  addRolling(dem, block);
  if (Object.keys(dem).length) QUARTERLY_NOW.set(date + "|" + HOUSE, dem);
}
