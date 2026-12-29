/* The leaders' net ratings by group of voters (gen-data's leader-groups.mjs calls this; pinned by
   .build/test-leader-groups.mjs), and their preferred prime minister figures (ppmReadings, below). Pure: the stores in,
   readings and fitted gaps out.

   WHAT IT ESTIMATES. For each leader and group, the GAP: the group's net rating less all voters' net rating in the
   same poll. The poll's lean on the leader's level cancels in the gap, as it does in the vote by group, so approval,
   satisfaction and favourability polls can be read together; what doesn't cancel is their scale. A question that
   leaves more people neutral or unsure prints smaller nets and smaller gaps, so each house's gap is read at the scale
   the national model gives that house for that leader (c = the share it leaves decided over the regular approval
   houses', leader-model.mjs ratingSeries).

   ONE GAP
     state   g_t, a random walk moving N(0, w²) a day; at first anywhere, N(0, P0²)
     house   its own reading of the gap, N(0, s²), fixed while it polls: shrunk to the average house's, and its
             spread counted in the estimate's margin, however few houses there are
     poll    y = c·(g_t + house) + e,  e ~ N(0, v + τ²),  v the group's sampling variance about the poll it is part of
   (w, s, τ) are shared by every gap and integrated over a grid. Everything is Gaussian and small, so it is solved
   exactly, all of a gap's readings at once. */
import { DEMO_SETS, DEMO_SHARE, ageStandardise } from "./demo-groups.mjs";

export const DEFF = 1.6, P0 = 0.3;
/* a wave with no sample printed is read as an ordinary national poll */
const N0 = 1000;
export const GRID = { w: [0.001, 0.0015, 0.002, 0.0025, 0.003], s: [0.02, 0.025, 0.03, 0.035, 0.04, 0.05], tau: [0, 0.01, 0.02] };
export const HOUSES = { Resolve: "Resolve", DemosAU: "DemosAU", "Freshwater Strategy": "Freshwater", "RedBridge/Accent": "RedBridge/Accent", Essential: "Essential", Newspoll: "Newspoll" };
/* the leaders of the term before, whose groups two pollsters print (Resolve's monthly tables and Newspoll's quarters) */
export const LAST_LEADERS = { albanese: { role: "pm", person: "Albanese" }, dutton: { role: "opp", person: "Dutton" } };
export const LEADERS = { albanese: { role: "pm", person: "Albanese" }, ley: { role: "opp", person: "Ley" }, taylor: { role: "opp", person: "Taylor" }, hanson: { role: "han", person: "Hanson" } };

/* the other name in each preferred prime minister question of two, against Albanese */
export const RIVALS = { ley: { role: "opp", person: "Ley" }, taylor: { role: "opp", person: "Taylor" }, hanson: { role: "han", person: "Hanson" } };

/* the published answers as [for, against, neither], in points; a store that prints only the net leaves the rest null.
   A preferred prime minister cell ({ a, b }: Albanese's figure and the other's) is read among those who chose one of the
   two, and carries their part of everyone asked (of) */
export function cell(c) {
  if (!c) return null;
  if (c.a != null && c.b != null) { const R = 100 * c.a / (c.a + c.b); return { net: 2 * R - 100, R, W: 100 - R, U: 0, a: c.a, b: c.b, of: (c.a + c.b) / 100 }; }
  const n = (...ks) => ks.reduce((a, k) => a + (c[k] ?? 0), 0);
  let R, W;
  if (c.totalGood != null) [R, W] = [c.totalGood, c.totalPoor];
  else if (c.pos != null) [R, W] = [c.pos, c.neg];
  else if (c.sat != null) [R, W] = [c.sat, c.dis];
  else if (c.satisfied != null) [R, W] = [c.satisfied, c.dissatisfied];
  else if (c.favourable != null) [R, W] = [c.favourable, c.unfavourable];
  else if (c.stronglyApprove != null) [R, W] = [n("stronglyApprove", "approve"), n("disapprove", "stronglyDisapprove")];
  else if (c.approve != null) [R, W] = [c.approve, c.disapprove];
  if (R != null && W != null) return { net: R - W, R, W, U: 100 - R - W };
  return c.net != null ? { net: c.net, R: null, W: null, U: null } : null;
}

/* each store's own groups on the site's common ones (demo-groups.mjs says who is who). Only the same people join:
   DemosAU's regional is provincial and rural together, RedBridge's renters come with others, and neither does. */
const SAME = {
  gender: { Male: "Men", Female: "Women", male: "Men", female: "Women", Men: "Men", Women: "Women" },
  age: { "age-18-34": "18–34", "age-35-54": "35–54", "age-55+": "55+", a18: "18–34", a35: "35–54", a55: "55+", "18-34": "18–34", "35-54": "35–54", "18–34": "18–34", "35–54": "35–54", "55+": "55+",
    "18-34 years": "18–34", "35-54 years": "35–54", "55+ years": "55+", "18-35 years": "18–34", "36-53 years": "35–54", "54+ years": "55+" },
  generation: { "Gen-Z": "Gen Z", Millennials: "Millennials", "Gen-X": "Gen X", "Baby Boomers": "Boomers" },
  education: { edu_school: "Year 12 or less", edu_tafe: "TAFE or trade", edu_uni: "University", "TAFE, trade or vocational": "TAFE or trade", "University degree": "University",
    "No tertiary": "Year 12 or less", School: "Year 12 or less", TAFE: "TAFE or trade", University: "University" },
  state: { NSW: "NSW", Vic: "Vic", Qld: "Qld", "Rest of Australia": "Non-NSW/Vic/Qld", VIC: "Vic", QLD: "Qld", SA: "SA", WA: "WA",
    /* Freshwater's August 2026 workbook names the states in full */
    "New South Wales": "NSW", Victoria: "Vic", Queensland: "Qld", "South Australia": "SA", "Western Australia": "WA" },
  location: { inner: "Inner metro", outer: "Outer metro", "Inner Metropolitan": "Inner metro", "Outer Metropolitan": "Outer metro", Provincial: "Provincial", Rural: "Rural" },
  housing: { own: "Own outright", mortgage: "Mortgage", rent: "Renting", "Owned outright": "Own outright", "Owned with a mortgage": "Mortgage", "Own outright": "Own outright", Mortgage: "Mortgage", "Paying a mortgage": "Mortgage", Renting: "Renting",
    "Owned Outright": "Own outright", "Owned with Mortgage": "Mortgage", Rented: "Renting" },
  language: { eng: "English only", lote: "Other language", "English only": "English only", "Other languages": "Other language", "Other language": "Other language" },
};
const DIM = { gender: "gender", Gender: "gender", age: "age", Generation: "generation", edu: "education", Education: "education", education: "education", state: "state", region: "state",
  location: "location", Location: "location", tenure: "housing", housing: "housing", "Home ownership": "housing", language: "language", "Language spoken at home": "language" };
/* RedBridge's two school rows are one group here, at the size of each in its own reports (demo-groups.mjs RB_SCHOOL) */
const RB_SCHOOL = [["Less than year 12", 0.39], ["Year 12 or equivalent", 0.61]];
const mix = (parts) => {
  if (parts.some(([c]) => !c)) return null;
  const at = (k) => (parts.some(([c]) => c[k] == null) ? null : parts.reduce((a, [c, w]) => a + c[k] * w, 0));
  return { net: at("net"), R: at("R"), W: at("W"), U: at("U") };
};
export function groupsOf(dims, ageDist = null) {
  const out = {};
  for (const [dim, groups] of Object.entries(dims || {})) {
    const set = DIM[dim];
    if (!set) continue;
    for (const [label, c] of Object.entries(groups)) { const g = SAME[set][label], v = g && cell(c); if (v) (out[set] ||= {})[g] = v; }
    if (set === "education" && groups[RB_SCHOOL[0][0]]) { const v = mix(RB_SCHOOL.map(([k, w]) => [cell(groups[k]), w])); if (v) (out.education ||= {})["Year 12 or less"] = v; }
    /* Newspoll's age bands, read at the common ones along the adults' age distribution as the votes are */
    if (set === "age" && groups["35–49"]) {
      const shares = Object.fromEntries(Object.entries(groups).map(([k, c]) => { const v = cell(c); return [k, { alp: v.R, lnp: v.W, oth: v.U }]; }));
      const std = ageStandardise(shares, ageDist);
      if (std) for (const g of std.read) { const x = std.shares[g]; (out.age ||= {})[g] = { net: x.alp - x.lnp, R: x.alp, W: x.lnp, U: x.oth }; }
      if (groups["18–34"]) (out.age ||= {})["18–34"] = cell(groups["18–34"]);
    }
  }
  return out;
}

const DAY = (iso) => Math.floor(Date.parse(iso + "T00:00:00Z") / 864e5);
/* every group reading of the leaders asked for, this term's unless told otherwise: [{ leader, set, group, house, date, day, y, v, net, total }], y and v on the 0–1 scale.
   A poll stands at the middle of its fieldwork, or of the part of it a leader was in office for (tenure: { taylor: [first day, last day] }).
   sizeOf(house, wave, tenure) gives the people asked about that leader where the store has only the whole wave's sample, or none */
export function readings({ ratings, newspoll, from, to = "9999", leaders = LEADERS, ageDist = null, tenure = {}, sizeOf = () => null }) {
  const out = [];
  const add = (house, wave, leader, total, dims) => {
    const T = cell(total), H = HOUSES[house];
    if (!T || !H || !leaders[leader] || wave.date < from || wave.date > to) return;
    const [t0, t1] = tenure[leader] || [-Infinity, Infinity], n = wave.sampleEff || (sizeOf(house, wave, [t0, t1]) || wave.sample || N0) / DEFF, end = Math.min(DAY(wave.date), t1);
    const begin = /^\d{4}-\d\d-\d\d$/.test(wave.dateStart || "") ? Math.min(end, Math.max(DAY(wave.dateStart), t0)) : end - 2, day = Math.round((begin + end) / 2);
    for (const [set, groups] of Object.entries(groupsOf(dims, ageDist))) for (const [group, c] of Object.entries(groups)) {
      const s = DEMO_SHARE[group], net = c.net / 100, decided = c.U != null ? 1 - c.U / 100 : T.U != null ? 1 - T.U / 100 : 0.8;
      out.push({ leader, set, group, house: H, date: wave.date, dateStart: wave.dateStart || null, day, y: (c.net - T.net) / 100, v: Math.max(0.05, decided - net * net) * (1 - s) / (n * s * (c.of ?? T.of ?? 1)), net: c.net, total: T.net, ...(c.a != null ? { a: c.a, b: c.b } : {}) });
    }
  };
  for (const w of ratings.waves) for (const l of w.leaders) add(w.house, w, l.leader, l.total, l.dims);
  for (const w of newspoll?.waves || []) for (const [leader, l] of Object.entries(w.leaders)) add("Newspoll", w, leader, l.total, l.dims);
  return out.sort((a, b) => a.day - b.day || a.house.localeCompare(b.house));
}
/* Preferred prime minister, read the same way: "net" is Albanese's lead among those who chose one of the two, so half of it
   is his share's distance from 50, which is what the page prints. Only questions of two count (the choices offered were
   Albanese and one other, or what was left after preferences). A choice of three is another question, as it is on the
   national line: Hanson's voters leave Taylor's side of it and not Albanese's, unevenly by group. */
export const twoWay = (w) => { const others = w.options.map((o) => o.leader).filter((k) => k !== "albanese"); return w.options.length === 2 && others.length === 1 && RIVALS[others[0]] ? others[0] : null; };
export function ppmReadings({ ppm, ...rest }) {
  const waves = ppm.waves.flatMap((w) => {
    const rival = twoWay(w); if (!rival) return [];
    const at = (c) => (c && c.albanese != null && c[rival] != null && c.albanese + c[rival] > 0 ? { a: c.albanese, b: c[rival] } : null);
    const dims = Object.fromEntries(Object.entries(w.dims).map(([d, gs]) => [d, Object.fromEntries(Object.entries(gs).map(([g, c]) => [g, at(c)]).filter(([, c]) => c))]));
    return at(w.total) ? [{ house: w.house, date: w.date, dateStart: w.dateStart, sample: w.sample, sampleEff: w.sampleEff, leaders: [{ leader: rival, total: at(w.total), dims }] }] : [];
  });
  return readings({ ratings: { waves }, leaders: RIVALS, ...rest });
}
export const seriesOf = (rows) => { const m = new Map(); for (const r of rows) { const k = r.leader + "|" + r.set + "|" + r.group; (m.get(k) || m.set(k, []).get(k)).push(r); } return m; };

/* ---- one gap, solved exactly ---- */
function chol(A, n) {
  const L = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = A[i * n + j]; for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k];
    L[i * n + j] = i === j ? Math.sqrt(Math.max(s, 1e-14)) : s / L[j * n + j];
  }
  return L;
}
const fwd = (L, n, b) => { const x = new Float64Array(n); for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i * n + k] * x[k]; x[i] = s / L[i * n + i]; } return x; };
/* covariance of the walk between two days; it starts at the first reading and runs back from there as it runs on. A grid on
   another scale brings its own opening spread, p0 (direction-groups.mjs) */
const walk = (a, b, t0, { w, p0 = P0 }) => p0 * p0 + w * w * ((a - t0) * (b - t0) > 0 ? Math.min(Math.abs(a - t0), Math.abs(b - t0)) : 0);
function solve(rs, th) {
  const n = rs.length, t0 = rs[0].day, A = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    const v = rs[i].c * rs[j].c * (walk(rs[i].day, rs[j].day, t0, th) + (rs[i].house === rs[j].house ? th.s * th.s : 0)) + (i === j ? rs[i].v + th.tau * th.tau : 0);
    A[i * n + j] = v; A[j * n + i] = v;
  }
  const L = chol(A, n), z = fwd(L, n, rs.map((r) => r.y));
  let ll = -0.5 * n * Math.log(2 * Math.PI); for (let i = 0; i < n; i++) ll -= Math.log(L[i * n + i]) + z[i] * z[i] / 2;
  return { L, z, ll, n, t0 };
}
/* the gap for the average house on each day asked for: mean and variance, and its covariance with the first day's */
function read(rs, th, f, days) {
  const dot = (a, b) => { let q = 0; for (let i = 0; i < f.n; i++) q += a[i] * b[i]; return q; };
  let k0 = null;
  return days.map((d) => {
    const k = fwd(f.L, f.n, rs.map((r) => r.c * walk(r.day, d, f.t0, th))); k0 ||= k;
    return { m: dot(k, f.z), v: walk(d, d, f.t0, th) - dot(k, k), c0: walk(d, days[0], f.t0, th) - dot(k, k0) };
  });
}
export function* grid(g = GRID) { for (const w of g.w) for (const s of g.s) for (const tau of g.tau) yield { w, s, tau, ...(g.p0 ? { p0: g.p0 } : {}) }; }
/* the settings, over every gap at once: each point of the grid with its weight */
export function fit(series, g = GRID) {
  const rows = [...grid(g)].map((th) => { let ll = 0; for (const rs of series.values()) ll += solve(rs, th).ll; return { th, ll }; });
  const top = Math.max(...rows.map((r) => r.ll)); let z = 0; for (const r of rows) z += r.w = Math.exp(r.ll - top); for (const r of rows) r.w /= z;
  rows.sort((a, b) => b.w - a.w);
  const edges = []; for (const k of ["w", "s", "tau"]) for (const [end, v] of [["low", g[k][0]], ["high", g[k].at(-1)]]) if (v !== 0 && rows.filter((r) => r.th[k] === v).reduce((a, r) => a + r.w, 0) > 0.5) edges.push(k + " " + end);
  return { rows, ll: top + Math.log(z), best: rows[0].th, edges };
}
/* a gap's mean and sd on each day, over the settings; dsd, the sd of its change since the first of them */
export function gaps(rs, settings, days, { mass = 0.99 } = {}) {
  const out = days.map(() => ({ m: 0, s2: 0, d: 0, d2: 0 })); let acc = 0;
  const use = []; for (const r of settings.rows) { use.push(r); acc += r.w; if (acc >= mass) break; }
  for (const r of use) { const f = solve(rs, r.th), w = r.w / acc; read(rs, r.th, f, days).forEach((q, j, all) => {
    const o = out[j], ch = q.m - all[0].m; o.m += w * q.m; o.s2 += w * (q.v + q.m * q.m); o.d += w * ch; o.d2 += w * (q.v + all[0].v - 2 * q.c0 + ch * ch); }); }
  return out.map((o) => ({ m: o.m, sd: Math.sqrt(Math.max(0, o.s2 - o.m * o.m)), dsd: Math.sqrt(Math.max(0, o.d2 - o.d * o.d)) }));
}

/* ---- which groups can be shown ----
   A group is offered when, for every leader in office, at least MIN_HOUSES pollsters have asked it, the estimate today is
   within MAX_HALF points of net rating either way, and no two pollsters sit further apart than MAX_SPLIT times what their
   samples and the usual spread between houses allow. So a group one pollster alone reports stays out (the generations,
   provincial and rural seats), as do ones asked of too few people (SA, WA) and ones pollsters plainly don't count alike
   (language at home: DemosAU has other-language speakers 33 points above all voters on Albanese, Newspoll 8). */
export const MIN_HOUSES = 2, MAX_HALF = 8, MAX_SPLIT = 4;
/* preferred prime minister's limit, on the lead: 4.5 points of the share the page prints. On 28 December 2026 the widest
   two groups offered (TAFE or trade, university) stood at 4.0 against Taylor, so a limit of 4 would have taken them off the
   menu and put them back as weeks passed between polls. Nothing else sits between the two limits */
export const MAX_HALF_PPM = 9;
export function apart(rs, s) {
  const by = {}; for (const r of rs) { const b = (by[r.house] ||= [0, 0]); b[0] += r.y * r.c / r.v; b[1] += r.c * r.c / r.v; }
  const h = Object.entries(by).map(([house, [a, w]]) => ({ house, m: a / w, v: 1 / w + s * s }));
  let top = { z: 0 };
  h.forEach((a, i) => h.slice(i + 1).forEach((b) => { const z = Math.abs(a.m - b.m) / Math.sqrt(a.v + b.v); if (z > top.z) top = { z, a: a.house, b: b.house, gap: Math.abs(a.m - b.m) }; }));
  return top;
}
export function coverage(rs, settings, today, max = MAX_HALF) {
  const n = {}; for (const r of rs || []) n[r.house] = (n[r.house] || 0) + 1;
  if (!rs || !rs.length) return { houses: n, ok: false, why: "nobody has asked" };
  const half = 196 * gaps(rs, settings, [today])[0].sd, d = apart(rs, settings.best.s);
  const why = Object.keys(n).length < MIN_HOUSES ? "one pollster only" : half > max ? "margin too wide" : d.z > MAX_SPLIT ? "pollsters disagree" : "";
  return { houses: n, half, apart: d, ok: !why, ...(why ? { why } : {}) };
}
export const SETS = DEMO_SETS.filter((s) => SAME[s.id]).map((s) => ({ ...s, groups: s.groups.filter((g) => Object.values(SAME[s.id]).includes(g)) }));
