"use strict";
/* =============================== helpers =============================== */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/* display text: the data canonically stores a straight apostrophe (O'Connor);
   the page sets names with a curly one. ds is esc + curly for HTML slots,
   dn the curly pass alone for canvas labels (O'Connor, O'Sullivan booths) */
const ds = (s) => esc(String(s).replace(/'/g, "’"));
const dn = (s) => String(s).replace(/'/g, "’");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const sum = (a) => { let s = 0; for (const v of a) s += v; return s; };
const nn = (v) => (v == null || Number.isNaN(v) ? null : v);
const f1 = (v) => (v == null || Number.isNaN(v) ? "–" : v.toFixed(1));
const f0 = (v) => (v == null || Number.isNaN(v) ? "–" : Math.round(v).toString());
// the other half of a pair that makes 100, from the first half as printed: rounded on its own, 12.5 and 87.5 print 13 and 88
const rest1 = (v) => f1(100 - +f1(v)), rest0 = (v) => f0(100 - +f0(v));
const votesN = (n) => `${int(n)} ${Math.round(n) === 1 ? "vote" : "votes"}`;
const int = (v) => (v == null ? "–" : Math.round(v).toLocaleString("en-AU"));
const sgn = (v, d = 1) => (v == null || Number.isNaN(v) ? "–" : (v > 0.049 ? "+" : v < -0.049 ? "−" : "") + Math.abs(v).toFixed(d));
const pts = (v) => { const a = Math.abs(v); return `${a.toFixed(1)} point${a.toFixed(1) === "1.0" ? "" : "s"}`; };
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const isPhone = () => matchMedia("(max-width: 860px)").matches;
/* the full-screen view's state (app-7-full.js), here so every part reads it from the start:
   on, and the room its plates take at each edge of the stage (ins, stage px), which the
   map's and the chamber's framing keep clear; move is resize()'s one-shot camera for the
   step into or out of it */
const FS = { on: false, ins: { t: 0, r: 0, b: 0, l: 0 }, move: null };
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty", "twenty-one"];
const words = (n) => (n >= 0 && n < WORDS.length ? WORDS[n] : String(n));
const Words = (n) => { const w = words(n); return w[0].toUpperCase() + w.slice(1); };
const plural = (n, a, b) => `${n === 1 ? a : b || a + "s"}`;
const ord = (n) => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const longDate = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const shortDate = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`; };
const monthYear = (iso) => { const [y, m] = iso.split("-").map(Number); return `${MONTHS[m - 1]} ${y}`; };

/* =============================== colour =============================== */
const lin2s = (v) => { v = clamp(v, 0, 1); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; };
const s2lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
function lab2lin(L, a, b) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b, m_ = L - 0.1055613458 * a - 0.0638541728 * b, s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
function lab2rgb([L, a, b]) {
  for (let k = 0; k < 30; k++) {
    const lin = lab2lin(L, a, b);
    if (lin.every((v) => v >= -0.0005 && v <= 1.0005)) return lin.map((v) => Math.round(255 * lin2s(v)));
    a *= 0.93; b *= 0.93;
  }
  return lab2lin(L, a, b).map((v) => Math.round(255 * lin2s(v)));
}
function rgb2lab([r, g, b]) {
  const R = s2lin(r / 255), G = s2lin(g / 255), B = s2lin(b / 255);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const lch = (L, C, H) => lab2rgb([L, C * Math.cos((H * Math.PI) / 180), C * Math.sin((H * Math.PI) / 180)]);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const css = (c, a = 1) => (a >= 1 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`);
const lumL = (c) => rgb2lab(c)[0];
const mixC = (p, c, t) => (!p || !c ? (t < 0.5 ? p : c) : [Math.round(lerp(p[0], c[0], t)), Math.round(lerp(p[1], c[1], t)), Math.round(lerp(p[2], c[2], t))]);
const towards = (c, bg, t) => (t <= 0 ? c : [Math.round(lerp(c[0], bg[0], t)), Math.round(lerp(c[1], bg[1], t)), Math.round(lerp(c[2], bg[2], t))]);

/* the page's surfaces and the map's fills, read off the live CSS tokens so the
   canvas always paints what the stylesheet says */
let TH = null;
const probeEl = document.createElement("i");
probeEl.style.display = "none";
document.body.appendChild(probeEl);
function tokenRGB(v) {
  probeEl.style.color = `var(${v})`;
  const m = getComputedStyle(probeEl).color.match(/[\d.]+/g);
  if (m && m.length >= 3) {
    if (/oklch|oklab|color\(/.test(getComputedStyle(probeEl).color)) return null;
    return [+m[0], +m[1], +m[2]].map(Math.round);
  }
  return null;
}
// (the retro view keeps the light paper whatever the theme: the era had no dark mode)
const isDark = () => { const r = document.documentElement; if (r.classList.contains("mp-retro")) return false; if (dawnOn()) return r.dataset.theme === "dark" || (r.dataset.theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches); return r.classList.contains("sh-dark") || (!r.classList.contains("sh-light") && matchMedia("(prefers-color-scheme: dark)").matches); };
function readTheme() {
  const dk = isDark();
  // oklch tokens come back from getComputedStyle as oklch(); compute them here instead
  const L = dk
    ? { bg: [0.205, 0.010, 65], surface: [0.235, 0.010, 65], ink: [0.940, 0.008, 80], ink2: [0.800, 0.009, 78], ink3: [0.670, 0.009, 72], faint: [0.545, 0.009, 68], line: [0.355, 0.011, 66], line2: [0.312, 0.010, 66] }
    : { bg: [0.975, 0.009, 80], surface: [0.992, 0.004, 85], ink: [0.27, 0.012, 55], ink2: [0.44, 0.012, 55], ink3: [0.52, 0.010, 58], faint: [0.70, 0.008, 65], line: [0.895, 0.008, 75], line2: [0.935, 0.006, 78] };
  const T = {};
  for (const k in L) T[k] = lch(...L[k]);
  const P = dk
    // bright, poster-flat party colours (Labor and the Coalition are theoelections.com's
    // red and blue); One Nation a clear orange off Labor's red, everyone else neutral grey
    // (dark paper lifts the Coalition's blue to #4f7fff: 4.7:1 against it, still clear of the independents' mauve)
    ? { alp: "#f7310a", lnp: "#4f7fff", grn: "#22c35a", onp: "#ff9500", ind: "#b07ee0", csa: "#00c2e0", oth: "#7d7d7d", nxt: "#ff9500", dem: "#1fc7b4" }
    : { alp: "#f7310a", lnp: "#1432d5", grn: "#14ad4a", onp: "#ff8c00", ind: "#9b62d0", csa: "#00a9c4", oth: "#9a9a9a", nxt: "#ff8c00", dem: "#00a08f" };
  T.party = {}; for (const k in P) T.party[k] = hex(P[k]);
  T.dark = dk;
  T.mid = dk ? lch(0.36, 0.008, 66) : lch(0.905, 0.006, 78);
  T.nodata = dk ? lch(0.265, 0.008, 65) : lch(0.935, 0.005, 78);
  T.hatch = dk ? lch(0.39, 0.010, 66) : lch(0.80, 0.008, 70);
  // seat borders: a thin white hairline over the fills (as theoelections.com draws them),
  // half see-through on dark paper; the state lines the same white, a touch heavier
  T.seam = [255, 255, 255]; T.seamA = dk ? 0.5 : 0.85; T.stateA = dk ? 0.85 : 1;
  T.coast = dk ? lch(0.62, 0.010, 70) : lch(0.56, 0.010, 62);
  T.state = dk ? lch(0.88, 0.009, 78) : lch(0.30, 0.012, 55);
  T.veil = dk ? 0.66 : 0.6;
  T.seqL = dk ? [0.29, 0.88] : [0.955, 0.33];
  // seat types walk the outback ramp: city cream out to red earth — one ladder for both themes
  T.cls = [lch(0.88, 0.030, 78), lch(0.70, 0.048, 62), lch(0.53, 0.060, 48), lch(0.38, 0.075, 38)];
  T.floor = dk ? lch(0.235, 0.012, 150) : lch(0.958, 0.012, 150);
  // the atlas's sea under the seats (app-2-map.js, "the ocean"): pale blue paper, its
  // lines of latitude and longitude a faint deeper blue, their degrees deeper, its waters'
  // names deeper still
  T.sea = dk ? lch(0.255, 0.026, 242) : lch(0.945, 0.024, 230);
  T.seaLine = dk ? lch(0.335, 0.034, 240) : lch(0.85, 0.04, 236);
  T.seaMark = dk ? lch(0.6, 0.04, 238) : lch(0.6, 0.06, 240);
  T.seaInk = dk ? lch(0.7, 0.06, 236) : lch(0.5, 0.085, 246);
  // the retro view's flat palette over these (app-8-retro.js)
  if (typeof retroTheme === "function" && typeof rtIsOn === "function" && rtIsOn()) retroTheme(T);
  if (dawnOn()) dawnTheme(T);
  return T;
}

// the seat hairline's screen width: thin at the whole map, a little firmer zoomed in
const seamW = k => Math.min(0.9, 0.45 + k * 0.12);

/* ramps: 101-step sequential lookups and 201-step diverging (index 0..200, mid 100) */
let RAMP = {};
function buildRamps() {
  const th = TH;
  // chroma climbs fast and peaks past the middle of the ramp, then eases off into the deep end, so a
  // hue reads as that hue well before it reads as dark (lab2rgb trims whatever the gamut can't hold)
  const seq = (H, Cmax) => { const [L0, L1] = th.seqL; const t = []; for (let i = 0; i <= 100; i++) { const u = i / 100; t.push(lch(lerp(L0, L1, u), u < 0.6 ? lerp(0.014, Cmax * 1.45, u / 0.6) : lerp(Cmax * 1.45, Cmax, (u - 0.6) / 0.4), H)); } return t; };
  // a party's path: paper, its own poster colour, then its deepest shade (t runs 0..1 along it)
  const FP_AT = 0.6;
  const fpPath = (fam) => {
    const P = rgb2lab(th.party[fam]), D = rgb2lab(lch(...FP_DEEP[th.dark ? "dark" : "light"][fam])), A = rgb2lab(lch(th.seqL[0], 0.014, (Math.atan2(P[2], P[1]) * 180) / Math.PI));
    return (t) => lab2rgb(t < FP_AT ? [0, 1, 2].map((k) => lerp(A[k], P[k], t / FP_AT)) : [0, 1, 2].map((k) => lerp(P[k], D[k], (t - FP_AT) / (1 - FP_AT))));
  };
  // the share ramp is indexed by value (index = v / FPMAX, as ever), so bending it here carries to every
  // reader at once: map, booths, chamber, list, legend and its bars. The party's own colour lands on
  // FPKNEE, a strong result for that party, which spends the ramp on the range seats actually fill
  const fpShare = (fam) => { const path = fpPath(fam), k = FPKNEE[fam], hi = FPMAX[fam], t = []; for (let i = 0; i <= 100; i++) { const v = (i / 100) * hi; t.push(path(v <= k ? (FP_AT * v) / k : FP_AT + ((1 - FP_AT) * (v - k)) / (hi - k))); } return t; };
  // the same path evenly spaced, for a gain: a change has no typical range to bend towards
  const fpEven = (fam) => { const path = fpPath(fam), t = []; for (let i = 0; i <= 100; i++) t.push(path(i / 100)); return t; };
  const div = (neg, mid, pos) => { const N = rgb2lab(neg), M = rgb2lab(mid), P = rgb2lab(pos); const t = []; for (let i = -100; i <= 100; i++) { const u = Math.pow(Math.abs(i) / 100, 0.85); const E = i < 0 ? N : P; t.push(lab2rgb([lerp(M[0], E[0], u), lerp(M[1], E[1], u), lerp(M[2], E[2], u)])); } return t; };
  const deepen = (c, dL) => { const l = rgb2lab(c); return lab2rgb([l[0] + dL, l[1] * 1.04, l[2] * 1.04]); };
  const dk = th.dark;
  RAMP = {
    // Labor at the low end of the index and the Coalition at the high end: the
    // site's own reading order ("◀ Labor ahead … Coalition ahead ▶")
    div: div(deepen(th.party.alp, dk ? 0.03 : -0.06), th.mid, deepen(th.party.lnp, dk ? 0.03 : -0.06)),
    // Labor against One Nation, for preferences split between the two
    divOn: div(deepen(th.party.alp, dk ? 0.03 : -0.06), th.mid, deepen(th.party.onp, dk ? 0.03 : -0.06)),
    // the Coalition against One Nation, for the Senate preferences lens
    divCo: div(deepen(th.party.lnp, dk ? 0.03 : -0.06), th.mid, deepen(th.party.onp, dk ? 0.03 : -0.06)),
    // the Greens' own pairings in the two-party lens: against One Nation, Labor and the Coalition
    divGo: div(deepen(th.party.grn, dk ? 0.03 : -0.06), th.mid, deepen(th.party.onp, dk ? 0.03 : -0.06)),
    divGa: div(deepen(th.party.grn, dk ? 0.03 : -0.06), th.mid, deepen(th.party.alp, dk ? 0.03 : -0.06)),
    divGc: div(deepen(th.party.grn, dk ? 0.03 : -0.06), th.mid, deepen(th.party.lnp, dk ? 0.03 : -0.06)),
    fp: Object.fromEntries(FAMS.map((f) => [f, fpShare(f)])),
    gain: Object.fromEntries(FAMS.map((f) => [f, fpEven(f)])),
    inf: seq(345, 0.13),
    // a party's losses: paper to a warm grey, so a fall never borrows another party's colour
    loss: seq(70, 0.025),
    seifa: seq(292, 0.15),
    // the census people measures, a hue each so a change of measure reads as one
    demo: { lang: seq(235, 0.12), a65: seq(62, 0.13), a2034: seq(150, 0.12), fborn: seq(195, 0.12), uni: seq(100, 0.12), blue: seq(36, 0.13),
      loinc: seq(20, 0.13), hiqinc: seq(275, 0.12), incmed: seq(48, 0.14),
      agemed: seq(86, 0.14), a0018: seq(287, 0.13), a1824: seq(185, 0.13), a1834: seq(150, 0.13), a3554: seq(128, 0.14), a55: seq(349, 0.13), a75: seq(26, 0.14), a85: seq(76, 0.13),
      y12: seq(115, 0.12), y10less: seq(245, 0.12), atsci: seq(322, 0.12), u15: seq(175, 0.12), onepar: seq(220, 0.12),
      pt: seq(330, 0.13), noncit: seq(300, 0.13), arr10: seq(155, 0.12), engpoor: seq(265, 0.12), bigfam: seq(142, 0.12), hl: seq(310, 0.08),
      unemp: seq(8, 0.13), uny: seq(38, 0.13),
      rel: seq(88, 0.12), ten: seq(258, 0.12), anc: seq(228, 0.10),
      occ: seq(210, 0.11), ind: seq(168, 0.11), mar: seq(163, 0.12) },
  };
}

/* =============================== domain =============================== */
const STATES = ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"];
const STATE_NAME = { NSW: "New South Wales", VIC: "Victoria", QLD: "Queensland", WA: "Western Australia", SA: "South Australia", TAS: "Tasmania", ACT: "the ACT", NT: "the Northern Territory" };
const STATE_TITLE = { NSW: "New South Wales", VIC: "Victoria", QLD: "Queensland", WA: "Western Australia", SA: "South Australia", TAS: "Tasmania", ACT: "Australian Capital Territory", NT: "Northern Territory" };
const STATE_SHORT = { NSW: "NSW", VIC: "Vic", QLD: "Qld", WA: "WA", SA: "SA", TAS: "Tas", ACT: "ACT", NT: "NT" };
const STATE_POSS = { NSW: "New South Wales’s", VIC: "Victoria’s", QLD: "Queensland’s", WA: "Western Australia’s", SA: "South Australia’s", TAS: "Tasmania’s", ACT: "the ACT’s", NT: "the Northern Territory’s" };
const FAMS = ["alp", "lnp", "grn", "onp", "ind", "oth"];
const FAM_NAME = { alp: "Labor", lnp: "Coalition", grn: "Greens", onp: "One Nation", ind: "Independent", csa: "Community Strong", oth: "Other" };
// (on the Dawn page a state's frame calls its right by its own name everywhere: coalW)
const FAM_PL = { alp: "Labor", get lnp() { return dawnOn() && STATE_YEARS.has(S.year) ? coalW() : "the Coalition"; }, grn: "the Greens", onp: "One Nation", ind: "independents", csa: "Community Strong", oth: "others" };
// the family a seat's holder reads as in "now": Community Strong's pair get
// their own colour, while the vote tallies keep them in the independent family
const holdFam = (h) => (h.ab === "CSA" ? "csa" : h.fam);
const FAM_LEG = { alp: "Labor", lnp: "Coalition", grn: "Greens", onp: "One Nation", ind: "Independents", csa: "Community Strong", oth: "Others" };
// a family's name in the legend's words: a state frame's opposition is the Liberals
const famLeg = (f) => (f === "lnp" && STATE_YEARS.has(S.year) ? (dawnOn() ? dmCoal() : "Liberals") : FAM_LEG[f]);
/* the parties as compact column-head codes (the list table's lens header) */
const FAM_CODE = { alp: "ALP", lnp: "L/NP", grn: "GRN", onp: "ON", ind: "IND", csa: "CS", oth: "OTH" };
// the same codes on the seat tallies, the frame's own name for the right: LIB where the state has
// no Coalition (SA, Victoria, WA say Liberals, as coalW does), LNP in Queensland
const famTag = (f) => (f !== "lnp" || !STATE_YEARS.has(S.year) ? FAM_CODE[f] : QLD_YEARS.has(S.year) ? "LNP" : NSW_YEARS.has(S.year) ? "L/NP" : "LIB");
// the ECSA's own codes ride the same rails: LIB is the Coalition, ONP One Nation
const FAM = (ab) => (ab === "ALP" ? "alp" : ["LP", "LNP", "NP", "CLP", "NAT", "NATS", "LNQ", "LIB"].includes(ab) ? "lnp" : ["GRN", "GWA", "TG", "GVIC", "AGV", "GA", "QG", "CCG", "ESG", "GDA", "GLO", "GSA", "RCG", "VGA", "WSG"].includes(ab) ? "grn" : ab === "ON" || ab === "HAN" || ab === "ONP" || ab === "PHON" ? "onp" : ab === "IND" || ab === "Ind" || ab === "UNGRP" || ab === "" || ab === "NAFD" || ab === "CSA" ? "ind" : "oth");
const PARTY = { ALP: "Labor", LP: "Liberal", LIB: "Liberal", LNP: "Liberal National", LNQ: "Liberal National", NP: "Nationals", NAT: "Nationals", NATS: "Nationals", CLP: "Country Liberal", GRN: "Greens", GA: "Greens", GWA: "Greens (WA)", TG: "Tasmanian Greens", GVIC: "Victorian Greens", AD: "Democrats", IND: "Independent", NAFD: "Independent", ON: "One Nation", ONP: "One Nation", HAN: "One Nation", KAP: "Katter’s Australian", PUP: "Palmer United", UAPP: "United Australia", LDP: "Liberal Democrats", AJP: "Animal Justice", CYA: "Trumpet of Patriots", FFP: "Family First", FFPA: "Family First", LTP: "Libertarian", HMP: "Legalise Cannabis", GRPF: "People First", SAL: "Socialist Alliance", VNS: "Victorian Socialists", ASP: "Shooters, Fishers and Farmers", AUC: "Australian Christians", CEC: "Citizens Party", IMO: "HEART", SOPA: "FUSION", AUD: "Australian Democrats", DEM: "Democrats", GAP: "Great Australian", IAP: "Indigenous-Aboriginal", JLN: "Jacqui Lambie Network", TNL: "TNL", SPP: "Sustainable Australia", DHJP: "Justice Party", AUVA: "Australian Values", WAP: "Western Australia Party", AUP: "Australian Progressives", TLOC: "The Local Party", DPDA: "Democratic Alliance", CA: "Centre Alliance", AMEP: "Motoring Enthusiast", AC: "Australian Conservatives", APA: "Progressive Alliance", GLT: "Glenn Lazarus Team", AV: "Australia’s Voice", REAS: "Reason", CDP: "Christian Democrats", CSA: "Community Strong", RUA: "Rise Up Australia", SEP: "Socialist Equality", DLP: "Democratic Labour", FACN: "Fraser Anning’s Conservative Nationals", NGST: "No GST", SPA: "Secular Party", AFN: "Australia First", BTA: "Bullet Train for Australia",
  // the parties some files give only a code, a legal title or a slogan
  UNGRP: "Independent", Ind: "Independent", "": "Independent", PHON: "One Nation", VS: "Victorian Socialists", ASXP: "Sex Party", SXP: "Sex Party", NMV: "No Mandatory Vaccination", ACA: "Country Alliance", VFTW: "Voice for the West", TMP: "Transport Matters", PPV: "People Power Victoria", QG: "Queensland Greens", SUST: "Sustainable Australia", SA: "Sustainable Australia", AFP: "Australian Family Party", OTH: "Other", NLP: "Natural Law", CTA: "Fred Nile Group", UNI: "Unity", AFI: "Against Further Immigration", AIP: "Indigenous Peoples", NAN: "No Aircraft Noise", NCP: "Non-Custodial Parents", LFF: "Liberals for Forests", PLP: "Progressive Labour", SAS: "Save the ADI Site", FPY: "Fishing Party", ORP: "Outdoor Recreation", CLA: "Curtin Labor Alliance", RARI: "Reclaim Australia", RPA: "Republican", GRY: "Grey Power", CAP: "Confederate Action", LEF: "Lower Excise Fuel and Beer", VET: "Ex-Service, Service and Veterans", AGV: "Greens", RCG: "Greens", CCG: "Greens", GDA: "Greens",
  SFF: "Shooters, Fishers and Farmers", SFFP: "Shooters, Fishers and Farmers", SAP: "Sustainable Australia", SAPSOC: "Sustainable Australia", SAB: "SA-Best", DIG: "Dignity", DPA: "Danig", SPGN: "Stop Population Growth Now", IMOP: "Informed Medical Options", LBT: "Libertarian", FGA: "Fair Go for Australians", RCH: "Real Change SA", LCP: "Legalise Cannabis", LCWA: "Legalise Cannabis",
  "TAG?IFC": "Independents for Canberra", "TAG?FCI": "Fiona Carrick Independent", "TAG?FNP": "First Nation", "TAG?STR": "Strong Independents", "TAG?LBP": "Libertarian", "TAG?LIKE": "Like Canberra", "TAG?CCV": "Canberra Community Voters", "TAG?ASP": "Sex Party" };
const partyName = (ab, pn) => (ab === "XEN" ? (pn && /xenophon/i.test(pn) ? "Nick Xenophon Team" : "Centre Alliance") : PARTY[ab] || (pn ? pn.replace(/^The /, "") : "") || ab || "Independent") + (ab === "KAP" && dawnOn() ? " Party" : "");
// a party as a sentence names it: "won Kooyong from the Liberals"
const THE = { Liberal: "the Liberals", Nationals: "the Nationals", Greens: "the Greens", "Liberal National": "the LNP", "Country Liberal": "the Country Liberals", Independent: "an independent", "Liberal Democrats": "the Liberal Democrats", Democrats: "the Democrats", "Palmer United": "Palmer United", "Nick Xenophon Team": "the Nick Xenophon Team", "Jacqui Lambie Network": "the Jacqui Lambie Network", "Australian Democrats": "the Democrats", "Family First": "Family First", "Democratic Labour": "the DLP", "Katter’s Australian": "Katter’s Australian Party", "Motoring Enthusiast": "the Motoring Enthusiast Party", "Australian Conservatives": "the Australian Conservatives", "Progressive Alliance": "the Progressive Alliance" };
const THE_TOO = /^(?!The )(?!.*’s ).*( Party|Democrats|Socialists|Christians|Progressives|Farmers|Greens|Greens \(WA\))$/;
const theParty = (ab, pn) => { const n = partyName(ab, pn); return THE[n] || (dawnOn() && THE_TOO.test(n) ? "the " + n : n); };
// whose: "One Nation’s preferences", "the Greens’ primary vote"
const POSS = { alp: "Labor’s", get lnp() { return dawnOn() && STATE_YEARS.has(S.year) ? possW("lnp") : "the Coalition’s"; }, grn: "the Greens’", onp: "One Nation’s", ind: "independents’", oth: "other candidates’" };
const Poss = (f) => POSS[f][0].toUpperCase() + POSS[f].slice(1);
const ORDW = ["", "", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
const ordw = (n) => ORDW[n] || ord(n);
const partyShort = (ab, pn) => { const n = partyName(ab, pn); return { "Liberal National": "LNP", "Katter’s Australian": "Katter", "Katter’s Australian Party": "Katter", "Shooters, Fishers and Farmers": "Shooters", "Country Liberal": "CLP", "Jacqui Lambie Network": "Lambie Network" }[n] || n; };
const CLS = ["Inner Metropolitan", "Outer Metropolitan", "Provincial", "Rural"];
const CLS_SHORT = { "Inner Metropolitan": "Inner metro", "Outer Metropolitan": "Outer metro", Provincial: "Provincial", Rural: "Rural" };
const CLS_LOWER = { "Inner Metropolitan": "inner-metropolitan", "Outer Metropolitan": "outer-metropolitan", Provincial: "provincial", Rural: "rural" };
const CLS_DEF = { "Inner Metropolitan": "Settled, well-established suburbs of a capital city", "Outer Metropolitan": "Newer, growing suburbs on a capital city’s edge", Provincial: "Centred on a large regional city", Rural: "No major city: small towns and farming country" };
const IX = ["irsad", "irsd", "ier", "ieo"];
const IX_NAME = { irsad: "Advantage and disadvantage", irsd: "Disadvantage", ier: "Economic resources", ieo: "Education and occupation" };
const IX_ABBR = { irsad: "IRSAD", irsd: "IRSD", ier: "IER", ieo: "IEO" };
// the Advantage menu offers only the indexes its frame's print actually
// scores (IRSAD debuts in the 2001-census four-index suite)
const ixFor = (m) => IX.filter((k) => !m.hasIx || m.hasIx[k] !== false);
// how far back a vote family's lane reaches: One Nation's first federal
// vote figures are the 1998 election (its April 1997 formation posts no
// '90s figures), so no frame older than 1998 offers the family; the
// state frames all sit after its era. The menu omits whatever the era
// never ran a candidate in — the swap fallback below lands the same way
const FAM_FORMED = { onp: 1998 };
const famEraOpts = (m) => FAMS.filter((f) => !(FAM_FORMED[f] && Number.isFinite(+m.year) && +m.year < FAM_FORMED[f]));
// the census tab's people measures: shares of residents (the income
// shares are shares of an area's ADULTS — one menu entry, "inc", whose
// own picker reads the median or the two shares), from the 2021 census counted
// where each polling place's voters live (the AEC records that from
// 2016 on); 2007–2013 read the census of the areas the places stand in
// (the 2006 census at 2007 and 2010, the 2011 census at 2013). The
// 2026-10-31 arc adds pt (public transport's commuting share of workers),
// noncit (residents the census did NOT count as Australian citizens),
// bigfam (women with three or more children ever born, per women 15+),
// and hl (the ABS Estimating-homelessness SA2 estimates' share of
// residents — a census-area-group measure, coarser than the SA1 lanes')
// DM's order is POSITIONAL against the booth demo cell tuple, so the
// folded-away tuples (income shares, age bands, the schooling reads)
// keep their slots here; the menu folds each group into one entry via
// DM_MENU below (year-12-or-less became the two reads "Year 12" and
// "Year 10 or less" on 2026-11-11 — slots 8 and 9, so every later
// slot shifted by one)
const DM = ["lang", "a65", "a2034", "fborn", "uni", "blue", "loinc", "hiinc", "y12", "y10less", "atsci", "u15", "onepar", "pt", "noncit", "bigfam", "hl", "hiqinc", "unemp", "uny"];
// the Household-income lens lane id: its block sits below with the other
// select lenses — declared early because the menu fold needs it
const LENS_INC = "inc";
// the Age lens lane id, beside its sibling merge — also menu-folded
const LENS_AGE = "age";
// the Education lens lane id, the day's third menu fold of the shape
const LENS_EDU = "edu";
// the Family-composition lens lane id, the fourth menu fold of the shape
const LENS_FAM = "fam";
// the Immigration lens lane id, the fifth menu fold of the shape
const LENS_IMM = "imm";
// the menu's People list: DM in order, the two income shares folded into
// the Household-income entry where loinc sat, the two age-band reads
// folded into the Age entry where a65 sat, the schooling reads folded
// into the Education entry where uni sat, the family-composition reads
// folded into the Family composition entry where u15 sat, and the
// immigration reads folded into the Immigration entry where lang sat —
// the standalone Ancestry entry joins that fold too (its sub-picker and
// the birthplace-country one riding along under their own modes)
const DM_MENU = (() => { const ks = []; for (const k of DM) { if (k === "lang") { ks.push(LENS_IMM); continue; } if (k === "a65") { ks.push(LENS_AGE); continue; } if (k === "a2034") continue; if (k === "loinc") { ks.push(LENS_INC); continue; } if (k === "uni") { ks.push(LENS_EDU); continue; } if (k === "u15") { ks.push(LENS_FAM); continue; } if (k !== "hiinc" && k !== "y12" && k !== "y10less" && k !== "hiqinc" && k !== "onepar" && k !== "bigfam" && k !== "fborn" && k !== "noncit") ks.push(k); } return ks; })();
const DM_NAME = { lang: "Language other than English at home", imm: "Immigration", a65: "Aged 65 and over", a2034: "Aged 20 to 34", age: "Age", fborn: "Born overseas", uni: "University educated", edu: "Education", blue: "Blue-collar workers", inc: "Household income", loinc: "Adults in bottom household-income quarter", hiinc: "Adults in high-income households", hiqinc: "Adults in top household-income quarter", y12: "Year 12", y10less: "Year 10 or less", atsci: "Indigenous Australians", u15: "Children under 15", fam: "Family composition", onepar: "One-parent families", pt: "Public transport to work", noncit: "Non-citizens", bigfam: "More than two children", hl: "Homeless", unemp: "Unemployed and looking for work", uny: "Youth unemployment (15–24)" };
const DM_SHORT = { lang: "Other language", imm: "Immigration", a65: "Aged 65+", a2034: "Aged 20–34", age: "Age", fborn: "Born overseas", uni: "University", edu: "Education", blue: "Blue collar", inc: "Income", loinc: "Lower income", hiinc: "Higher income", hiqinc: "Top income quarter", y12: "Year 12", y10less: "Year 10 or less", atsci: "Indigenous", u15: "Under 15", fam: "Family", onepar: "One-parent", pt: "Public transport to work", noncit: "Non-citizens", bigfam: "3+ children", hl: "Homeless", unemp: "Unemployed", uny: "Youth unemployed" };
const DM_VERB = { lang: "speak a language other than English at home", a65: "are aged 65 or over", a2034: "are aged 20 to 34", fborn: "were born overseas", uni: "hold a university qualification", blue: "work in a trade, drive machinery, or do labouring work", y12: "finished Year 12", y10less: "finished school at Year 10 or earlier", atsci: "identify as Aboriginal and/or Torres Strait Islander", u15: "are children under 15", onepar: "of families are one-parent families", pt: "of employed people travelled to work by public transport", noncit: "were not counted as Australian citizens", bigfam: "of women aged 15+ have had more than two children", hl: "were counted homeless in the ABS census estimate", unemp: "were unemployed and looking for work", uny: "were unemployed and looking for work" };
const DM_RANGE = { lang: [0, 60], fborn: [0, 65], uni: [2, 55], blue: [9, 48], y12: [25, 90], y10less: [5, 70], atsci: [0, 55], u15: [6, 28], onepar: [8, 30], pt: [0, 35], noncit: [0, 40], bigfam: [8, 45], hl: [0, 15], unemp: [0, 22], uny: [0, 30] };
// the Religion and Housing-tenure select lenses: S.index is the menu
// ("rel"/"ten") and S.rel/S.ten the picked option; a lane share rides the
// division dicts (demo.rel/.ten), the parallel B rows, and the pooled
// areas demo dicts, positioning by the year's relKeys/tenKeys
const LENS_REL = "rel", LENS_TEN = "ten";
const REL_NAME = { norel: "No religion", cath: "Catholic", angl: "Anglican", unch: "Uniting Church", pres: "Presbyterian", orth: "Orthodox", budd: "Buddhist", isl: "Islamic", hind: "Hindu", jew: "Jewish" };
const RELISMS = { norel: "say they have no religion", cath: "are Catholic", angl: "are Anglican", unch: "belong to the Uniting Church", pres: "are Presbyterian", orth: "are Orthodox Christian", budd: "are Buddhist", isl: "are Muslim", hind: "are Hindu", jew: "are Jewish" };
const TEN_NAME = { mort: "Owned with a mortgage", rent: "Rented", own: "Owned outright", rentPub: "Rented from public housing" };
const TENESMS = { mort: "are owned with a mortgage", rent: "are rented", own: "are owned outright", rentPub: "are rented from public housing" };
const REL_RANGE = { norel: [0, 65], cath: [0, 65], angl: [0, 50], unch: [0, 35], pres: [0, 20], orth: [0, 25], budd: [0, 25], isl: [0, 35], hind: [0, 25], jew: [0, 25] };
const TEN_RANGE = { mort: [0, 65], rent: [0, 70], own: [0, 60], rentPub: [0, 20] };
// the Ancestry select lens (the 2026-10-31 lanes arc): S.index === LENS_ANC
// and S.anc the picked option — the same clone shape as rel/ten (year's
// ancKeys; twelve options the menu records. The census lets people name
// up to two ancestries, so no share's un-share can be derived — the
// options are independent shares of residents, never a partition)
const LENS_ANC = "anc";
const ANC_NAME = { english: "English", australian: "Australian", irish: "Irish", scottish: "Scottish", chinese: "Chinese", italian: "Italian", german: "German", indian: "Indian", filipino: "Filipino", dutch: "Dutch", vietnamese: "Vietnamese", lebanese: "Lebanese" };
const ANCISMS = { english: "named English ancestry", australian: "named Australian ancestry", irish: "named Irish ancestry", scottish: "named Scottish ancestry", chinese: "named Chinese ancestry", italian: "named Italian ancestry", german: "named German ancestry", indian: "named Indian ancestry", filipino: "named Filipino ancestry", dutch: "named Dutch ancestry", vietnamese: "named Vietnamese ancestry", lebanese: "named Lebanese ancestry" };
const ANC_RANGE = { english: [0, 80], australian: [10, 75], irish: [0, 25], scottish: [0, 22], chinese: [0, 35], italian: [0, 25], german: [0, 18], indian: [0, 30], filipino: [0, 18], dutch: [0, 6], vietnamese: [0, 22], lebanese: [0, 35] };
// the Occupation select lens (the 2026-11-11 Oesch-class arc): S.index ===
// LENS_OCC and S.occ the picked class. Seven politically-charged classes
// keyed from ANZSCO sub-major (2-digit) groups — the GCP packs top out at
// 1-digit, so the lane rides the manual 2021 TableBuilder export folded by
// .build/map/occ_lanes.py; only 2021-census-era frames publish occKeys
// (federal 2016-2025, whose voter stores all read the 2021 census, and
// the 2021-census state frames carrying the Industry menu).
// The classes are deliberately NOT a partition: the remaining 19
// sub-majors (technicians, community/personal services, clerical, sales)
// carry no class, so the options never sum to 100
const LENS_OCC = "occ";
const OCC_NAME = { socprof: "Sociocultural professionals", biztech: "Business & technical professionals and managers", farmer: "Farmers", farmwrk: "Farm workers", hospmgr: "Hospitality, retail & service managers", trades: "Tradespeople", routine: "Routine manual workers" };
const OCCISMS = { socprof: "are professionals in education, health, welfare, the arts, or media", biztech: "are business or technical professionals or corporate managers", farmer: "are farmers or farm managers", farmwrk: "do farm, forestry, or garden work", hospmgr: "manage hospitality, retail, or service businesses", trades: "are tradespeople", routine: "do routine manual work" };
// measured caps (2026-11-19 store landing + editions arc): each class
// priced just above its seat maximum across every occ frame — socprof
// 25.6 (Nedlands, wa17), biztech 47.6 (North Shore, nsw23), farmer 18.8
// (Roe, wa17), farmwrk 9.2 (Barkly, nt20), hospmgr 6.8 (Surfers Paradise,
// qld17), trades 20.5 (Nelson, nt16), routine 34.0 (Woodridge, qld20)
const OCC_RANGE = { socprof: [0, 26], biztech: [0, 50], farmer: [0, 20], farmwrk: [0, 10], hospmgr: [0, 7], trades: [0, 21], routine: [0, 35] };
// the Industry select lens (the 2026-11-11 industry-picker arc): S.index
// === LENS_IND and S.ind the picked division. Nineteen ANZSIC-2006
// divisions as shares of employed people with a stated industry
// (GCP-era editions: the G54/G51/B43 industry-by-age persons blocks
// where each reader lives — the B42 split-file Persons totals at the
// 2006 census, the GCP prints from 2011 onward, and the thirteen
// state frames' GCP stores). The 2001-print stores (the federal 2004
// and the '96-era venue lanes) ride the ANZSIC-1993 seventeen instead
// — the fifteen one-to-one divisions keep the shared keys, while the
// two '93-only divisions (comms/propbiz) show only on their era's
// frames, and the four 2006-only keys (media/rental/prof/admin) sit
// out the older prints altogether. `indKeys` per frame records which
// keys its census prints
const LENS_IND = "ind";
const IND_NAME = { ag: "Agriculture, forestry, and fishing", mining: "Mining", manuf: "Manufacturing", utils: "Electricity, gas, water, and waste", constr: "Construction", whole: "Wholesale trade", retail: "Retail trade", accom: "Accommodation and food", transport: "Transport and warehousing", media: "Information media and telecommunications", rental: "Rental, hiring, and real estate", fin: "Financial and insurance", prof: "Professional and technical services", admin: "Administrative and support services", pubadm: "Public administration", educ: "Education and training", health: "Health care and social assistance", arts: "Arts and recreation", othersvc: "Other services", comms: "Communication services", propbiz: "Property and business services" };
const INDISMS = { ag: "work in agriculture, forestry, or fishing", mining: "work in mining", manuf: "work in manufacturing", utils: "work in electricity, gas, water, and waste", constr: "work in construction", whole: "work in wholesale trade", retail: "work in retail trade", accom: "work in accommodation and food", transport: "work in transport and warehousing", media: "work in information media and telecommunications", rental: "work in rental, hiring, and real estate", fin: "work in financial and insurance services", prof: "work in professional and technical services", admin: "work in administrative and support services", pubadm: "work in public administration", educ: "work in education and training", health: "work in health care and social assistance", arts: "work in arts and recreation", othersvc: "work in other services", comms: "work in communication services", propbiz: "work in property and business services" };
const IND_RANGE = { ag: [0, 20], mining: [0, 25], manuf: [0, 40], utils: [0, 6], constr: [0, 35], whole: [0, 25], retail: [0, 40], accom: [0, 35], transport: [0, 35], media: [0, 20], rental: [0, 15], fin: [0, 15], prof: [0, 45], admin: [0, 15], pubadm: [0, 45], educ: [0, 35], health: [0, 50], arts: [0, 8], othersvc: [0, 18], comms: [0, 10], propbiz: [0, 35] };
// the Marital status select lens (2026-11-11): S.index === LENS_MAR and
// S.mar the picked option — the registered marital status five, of people
// aged 15+ with a stated status (the census tables' not-stated slice sits
// outside the basis — the same ex-not-stated convention the Religion
// menu's shares ride). A partnered-but-never-married person counts under
// their relationship type, distinct from this registered-status read
const LENS_MAR = "mar";
const MAR_NAME = { marr: "Married", never: "Never married", sep: "Separated", div: "Divorced", wid: "Widowed" };
const MARISMS = { marr: "are married", never: "have never married", sep: "are separated from a marriage", div: "are divorced", wid: "are widowed" };
const MAR_RANGE = { marr: [10, 75], never: [10, 85], sep: [0, 10], div: [0, 25], wid: [0, 32] };
const isDemo = () => DM.includes(S.index) || S.index === LENS_INC || S.index === LENS_AGE || S.index === LENS_EDU || S.index === LENS_FAM || S.index === LENS_IMM || S.index === LENS_REL || S.index === LENS_TEN || S.index === LENS_ANC || S.index === LENS_OCC || S.index === LENS_IND || S.index === LENS_MAR;
// the Household-income lane: S.index === "inc" and S.incMode the picked
// measure — the median weekly household income spectrum lands by default;
// the bottom-quartile and top-quartile shares ride the same legend picker
// (loinc/hiqinc, each year's national 25th/75th-percentile cut computed
// inside the edition's closed bands — edition-comparable by construction,
// where the old edition-local top-band share hiinc was not; hiinc stays
// in the stores as the record's raw top-band measure only)
const INC_MODES = ["med", "lo", "hiq"];
const INC_NAME = { med: "Median household income", lo: "Adults in the bottom household-income quarter", hiq: "Adults in the top household-income quarter" };
const INC_SHORT = { med: "Median income", lo: "Lower income", hiq: "Top income quarter" };
const INC_RANGE = { lo: [10, 45], hiq: [8, 60] };
// (the 1991 census, behind the 1993 and 1996 elections, counts households)
const incHH = (m) => !!(m && m.incomeCuts && m.incomeCuts.basis === "households");
const INC_NAME_HH = { lo: "Households in the bottom income quarter", hiq: "Households in the top income quarter" };
const INC_TOP_HH = { lo: ["seats with the most lower-income households", "with the fewest"], hiq: ["seats with the most households in the top income quarter", "with the fewest"] };
const incName = (m, k) => (incHH(m) && INC_NAME_HH[k]) || INC_NAME[k];
const incTop = (m, k) => (incHH(m) && INC_TOP_HH[k]) || INC_TOP[k];
const INC_TOP = { med: ["seats where households earn the most", "where they earn the least"], lo: ["seats where the most adults live in lower-income households", "with the fewest"], hiq: ["seats where the most adults live in the top income quarter", "with the fewest"] };
const isInc = () => S.index === LENS_INC;
const incMed = () => isInc() && S.incMode === "med";
const mny = (v) => (v == null ? "–" : `$${int(Math.round(v))}`);
const incDollars = (m) => (m.incomeCuts && m.incomeCuts.dollarsYear ? ` in ${m.incomeCuts.dollarsYear} dollars` : "");
// an interpolated year's loinc cut can't name one dollar epoch: the
// share blends two census years' cuts, so the fragment names the range
// the blend spans; the epoch wordage comes from incEpoch, once
const incLoFrag = (m) => {
  const s = m.incomeCuts && m.incomeCuts.sides;
  if (m.demoInterp && s) {
    const cuts = Object.keys(s).sort().map((y) => s[y].loCutWeekly);
    return cuts[0] === cuts[1] ? `under ${mny(cuts[0])} a week` : `under ${mny(Math.min(...cuts))}–${mny(Math.max(...cuts))} a week`;
  }
  return `under ${mny(m.incomeCuts && m.incomeCuts.loCutWeekly)} a week`;
};
// the hiq lane's own fragment, the lo lane's idiom: for the quartile
// cut each year's record carries its edition's interpolation; blend
// years name the range their sides span
const incHiQFrag = (m) => {
  const s = m.incomeCuts && m.incomeCuts.sides;
  if (m.demoInterp && s) {
    const cuts = Object.keys(s).sort().map((y) => s[y].hiQCutWeekly);
    return cuts[0] === cuts[1] ? `${mny(cuts[0])} or more a week` : `${mny(Math.min(...cuts))}–${mny(Math.max(...cuts))} or more a week`;
  }
  return `${mny(m.incomeCuts && m.incomeCuts.hiQCutWeekly)} or more a week`;
};
const incEpoch = (m) => (m.demoInterp && m.incomeCuts && m.incomeCuts.sides ? " in census-year dollars" : incDollars(m));
const INC_VERB = {
  lo: (m) => `live in households earning ${incLoFrag(m)}${incEpoch(m)}`,
  hiq: (m) => `live in households earning ${incHiQFrag(m)}${incEpoch(m)}`,
};
// the Age lens: S.index === "age" and S.ageMode the picked measure — the
// median-age spectrum lands; the aged-band shares sit beside it in the
// same legend picker, riding the income lane's idiom. User-listed set
// 2026-11-13: 0-18, 18-24, 18-34 (replacing 20-34 — a2034 retired as a
// view but its positional demo-tuple cell rides along untouched), 35-54,
// 55+, 65+, 75+, 85+. The 15-19 band is split into single years where a
// printed range cuts inside it, so the age bands overlap by design
const AGE_MODES = ["med", "a0018", "a1824", "a1834", "a3554", "a55", "a65", "a75", "a85"];
const AGE_NAME = { med: "Median age", a0018: "Aged 18 and under", a1824: "Aged 18 to 24", a1834: "Aged 18 to 34", a3554: "Aged 35 to 54", a55: "Aged 55 and over", a65: "Aged 65 and over", a75: "Aged 75 and over", a85: "Aged 85 and over" };
const AGE_SHORT = { med: "Median age", a0018: "0–18", a1824: "18–24", a1834: "18–34", a3554: "35–54", a55: "55+", a65: "65+", a75: "75+", a85: "85+" };
const AGE_VERB = { a0018: "are aged 18 or under", a1824: "are aged 18 to 24", a1834: "are aged 18 to 34", a3554: "are aged 35 to 54", a55: "are aged 55 or over", a65: "are aged 65 or over", a75: "are aged 75 or over", a85: "are aged 85 or over" };
// range caps priced just above every frame's division maximum (booth
// tails saturate past them by the fborn lane's doctrine): 0-18 36.7%,
// 18-34 48.6%, 55+ 46.2%, 85+ a hair under 4% at the seat level
const AGE_RANGE = { a0018: [10, 40], a1824: [0, 28], a1834: [10, 55], a3554: [18, 45], a55: [10, 55], a65: [5, 35], a75: [0, 35], a85: [0, 8] };
const AGE_TOP = { med: ["seats with the oldest residents", "with the youngest"], a0018: ["seats with the most residents aged 18 or under", "with the fewest"], a1824: ["seats where the most residents are aged 18 to 24", "with the fewest"], a1834: ["seats with the most residents aged 18 to 34", "with the fewest"], a3554: ["seats with the most residents aged 35 to 54", "with the fewest"], a55: ["seats with the most residents aged 55 and over", "with the fewest"], a65: ["seats with the most residents aged 65 and over", "with the fewest"], a75: ["seats with the most residents aged 75 and over", "with the fewest"], a85: ["seats with the most residents aged 85 and over", "with the fewest"] };
// the age views an election's census lanes carry: a state election's have the one, 65 and over
const ageViews = (m) => (m && m.divs ? (m._ages ??= AGE_MODES.filter((k) => m.divs.some((d) => d.demo && d.demo[AGE_KEY[k]] != null))) : AGE_MODES);
const AGE_KEY = { med: "ageMed", a0018: "a0018", a1824: "a1824", a1834: "a1834", a3554: "a3554", a55: "a55", a65: "a65", a75: "a75", a85: "a85" };
// the ageCut-recorded views: every mode except the median and the
// demo-tuple's a65 — the legend's Australia line and the chart's
// national marker read the pool-aged marker off the year's ageCuts for these
const AGE_CUT_VIEWS = new Set(AGE_MODES.filter((k) => k !== "med" && k !== "a65"));
const isAge = () => S.index === LENS_AGE;
const ageMed = () => isAge() && S.ageMode === "med";
// the national age marker per year rides ageCuts (median + the seven
// band shares pool-computed by the build from the packed band dicts); frames
// without band dicts (the state frames' GCP lanes today) carry none
const hasAgeCuts = (m) => !!(m && m.ageCuts);
const dmVerbAge = (m) => (AGE_VERB[S.ageMode] || "");
// the Education lane: S.index === "edu" and S.eduMode the picked view —
// the three schooling reads (uni/y12less as their own menu lanes until
// 2026-10-31; the "Year 12 or less" read split into "Year 12" and
// "Year 10 or less" 2026-11-11) ride the one menu entry the way the
// income shares ride Household income; University educated is the
// landing view. Each read
// keeps its own DM id for the dicts, ranges, ramps and top-of lists —
// EDU_* names only the lens's own menu, chip and note texts
const EDU_MODES = ["uni", "y12", "y10less"];
const EDU_NAME = { uni: "University educated", y12: "Year 12", y10less: "Year 10 or less" };
const EDU_SHORT = { uni: "University", y12: "Year 12", y10less: "Year 10 or less" };
const EDU_NOTE = { uni: "Share of people aged 15+ who hold a university qualification", y12: "Share of people aged 15+ whose highest completed school year is Year 12", y10less: "Share of people aged 15+ who finished school at Year 10 or earlier" };
const isEdu = () => S.index === LENS_EDU;
// the Family-composition lane: S.index === "fam" and S.famMode the
// picked view — the children-under-15, one-parent and more-than-two-
// children reads fold into the one menu entry, u15's menu slot, the way
// the schooling reads fold into Education; Children under 15 is the
// landing view. Each read keeps its own DM id for the dicts, ranges,
// ramps and top-of lists — FAMC_* names only the lens's own menu, chip
// and note texts (FAM_NAME long since names the party families)
const FAMC_MODES = ["u15", "onepar", "bigfam"];
const FAMC_NAME = { u15: "Children under 15", onepar: "One-parent families", bigfam: "More than two children" };
const FAMC_SHORT = { u15: "Under 15", onepar: "One-parent", bigfam: "3+ children" };
const FAMC_NOTE = { u15: "Share of residents who are children under 15", onepar: "Share of families that are one-parent families", bigfam: "Share of women aged 15+ who have had more than two children" };
const isFam = () => S.index === LENS_FAM;
// the Immigration lane: S.index === "imm" and S.immMode the picked view —
// the language and citizenship shares, the Born overseas share (its
// birthplace-country sub-picker riding S.cob as ever) and the whole
// Ancestry select lens (S.anc's own sub-picker intact) fold into the one
// menu entry, lang's old menu slot, the way the family reads fold into
// Family composition; Language other than English at home is the landing
// view. Each share keeps its DM id for the dicts, ranges, ramps and
// top-of lists, and Ancestry keeps its select lens's — IMM_* names only
// the lens's own menu, chip and note texts
const IMM_MODES = ["lang", "fborn", "arrmed", "arr10", "engpoor", "noncit", "anc"];
const IMM_NAME = { lang: "Language other than English at home", fborn: "Born overseas", arrmed: "Median year of arrival", arr10: "Arrived in the last decade", engpoor: "English spoken not well or not at all", noncit: "Non-citizens", anc: "Ancestry" };
const IMM_SHORT = { lang: "Other language", fborn: "Born overseas", arrmed: "Median arrival", arr10: "Newer arrivals", engpoor: "Weak English", noncit: "Non-citizens", anc: "Ancestry" };
const isImm = () => S.index === LENS_IMM;
// the Immigration lens's arrival and English-proficiency arcs (2026-11-12):
// two share reads beside the year-median idiom — the first census lane to
// read a YEAR at all. The three reads carry their own demo-dict scalars
// emitted by build_map_data (arrMed/arr10/engpoor); the era grids are each
// frame print's own — the open first band reads null like ageMed (its pile
// frames: the '06-print editions), division-level only today (no booth
// lanes yet), and the menu omits a frame the lanes never printed (the
// '91-side frames by construction, plus every state-frame lens before its
// own era lands)
const arrMed = () => isImm() && S.immMode === "arrmed";
const ARR_IMM_DEMOKEY = { arrmed: "arrMed", arr10: "arr10", engpoor: "engpoor" };
const dmVerb = (m, k) => (k === LENS_REL ? RELISMS[S.rel] : k === LENS_TEN ? TENESMS[S.ten] : k === LENS_ANC ? ANCISMS[S.anc] : k === LENS_OCC ? OCCISMS[S.occ] : k === LENS_IND ? INDISMS[S.ind] : k === LENS_MAR ? MARISMS[S.mar] : k === "fborn" && S.cob != null ? COB_VERB[S.cob] : k === LENS_INC ? (INC_VERB[S.incMode] ? INC_VERB[S.incMode](m) : "") : k === LENS_AGE ? (AGE_VERB[S.ageMode] || "") : k === LENS_EDU ? DM_VERB[S.eduMode] : k === LENS_FAM ? DM_VERB[S.famMode] : k === LENS_IMM ? (S.immMode === "anc" ? ANCISMS[S.anc] : S.immMode === "fborn" && S.cob != null ? COB_VERB[S.cob] : DM_VERB[S.immMode]) : DM_VERB[k]);
// whose share a census measure is, and what it says of them: the bases the builders divide by
// (build_areas_sa1.py's SHARES and the state demo builders), so copy never sets a measure over
// the wrong people. Most measures are shares of residents; schooling and degrees are of people
// aged 15+, occupation and the journey to work of employed people, one-parent families of
// families, children ever born of women aged 15+, tenure of dwellings, and the income shares of
// adults (households, in the era prints that count households)
const DM_POP = { ind: "employed people", uni: "people aged 15+", y12: "people aged 15+", y10less: "people aged 15+", blue: "employed people", pt: "employed people", onepar: "families", bigfam: "women aged 15+", unemp: "people in the labour force", uny: "people aged 15–24 in the labour force", arr10: "overseas-born residents who stated their arrival year", engpoor: "residents who speak a language other than English" };
const DM_PRED = { y10less: "finished school at Year 10 or earlier", onepar: "are one-parent families", pt: "travelled to work by public transport", bigfam: "have had more than two children", arr10: "came in the decade before the census", engpoor: "speak English not well or not at all" };
function censusWho(m, k = S.index) {
  let pop = "residents", pred;
  if (k === LENS_TEN) { pop = "dwellings"; pred = TENESMS[S.ten]; }
  // marital status counts people aged 15 and over (the census's basis)
  else if (k === LENS_MAR) { pop = "people aged 15+"; pred = MARISMS[S.mar]; }
  else if (k === LENS_INC) {
    const hh = incHH(m), frag = S.incMode === "lo" ? incLoFrag(m) : incHiQFrag(m);
    pop = hh ? "households" : "adults"; pred = hh ? `earn ${frag}${incEpoch(m)}` : INC_VERB[S.incMode] ? INC_VERB[S.incMode](m) : "";
  } else if (k === LENS_OCC) { pop = "workers"; pred = OCCISMS[S.occ]; } else {
    const key = k === LENS_EDU ? S.eduMode : k === LENS_FAM ? S.famMode : k === LENS_IMM ? S.immMode : k;
    pop = DM_POP[key] || "residents";
    pred = DM_PRED[key] || dmVerb(m, k);
  }
  const rel = pop === "dwellings" || pop === "families" || pop === "households" ? "that" : "who";
  return { pop, pred, rel, phrase: `${pop} ${rel} ${pred}` };
}
/* which census, or pair, a measure is read from. An election between two blends them to its day, except in the
   measures one of the two didn't publish, which are the other's alone: birthplaces always, and these. (1998's
   incomes are blended from the pair either side of the 1996 census, which published none.) The list is what
   the stores hold: test-map-census-sources.mjs reads it off data/booth-demo-*.json */
const ONE_CENSUS = { 1993: ["inc", "ten:rentPub"], 1996: ["inc", "ten:rentPub"], 2004: ["ind:comms", "ind:propbiz"], 2007: ["occ"], 2010: ["occ"], 2013: ["anc", "bigfam", "hl", "noncit", "occ", "pt"], 2016: ["occ", "uny", "arrmed", "arr10", "engpoor"], 2019: ["occ", "uny", "arrmed", "arr10", "engpoor"] };
// (the last census out by the election, where its polling places' areas are read; the voters' own areas read 2021's)
const venueCensus = (y) => (y < 1998 ? 1991 : y < 2001 ? 1996 : y < 2007 ? 2001 : y < 2013 ? 2006 : 2011);
const demoKey = () => (isCob() ? "cob" : isAnc() ? "anc" : isOcc() ? "occ" : isInd() ? `ind:${S.ind}` : isTen() ? `ten:${S.ten}` : isInc() ? "inc" : isEdu() ? S.eduMode : isFam() ? S.famMode : isImm() ? S.immMode : S.index);
function demoFrom(m, key = demoKey()) {
  if (m.demoBasis === "sa1") return [m.demoYear ?? 2021];
  const two = m.demoInterp;
  if (!two || key === "cob" || (ONE_CENSUS[m.year] || []).includes(key)) return [m.demoBasis === "venue" ? venueCensus(m.year) : 2021];
  return key === "inc" && two.incomeBlock ? [two.incomeBlock.c0, two.incomeBlock.c1] : [two.c0, two.c1];
}
// a year carries the income lanes only when its demo store records the cuts
// (1991's household-basis print on the 1990s frames, 2001's on the GCP
// bases); other era-null People lanes filter the same way
const hasInc = (m) => !!(m && m.incomeCuts);
const DM_ALL = DM_MENU;
const dmFor = (m) => {
  let ks = hasInc(m) ? DM_ALL : DM_ALL.filter((k) => k !== LENS_INC);
  if (m && m.hasLane) ks = ks.filter((k) => m.hasLane[k] !== false);
  return ks;
};
// the birthplace-country sub-views of the Born overseas lane: when S.cob
// names a country the lens reads that country's share (the census's
// country-stated basis, the same as fborn) everywhere fborn would be
// read. Each year's menu is its own cobKeys (10 keys on 2021-census
// bases; 9 on the 2001 edition, whose B 06 prints a whole-UK row the
// menu leads with; 8 on the 2006/2011 editions — England and Scotland
// are 2016-onward only, every other era merging them inside a UK row
// or row-class). Range caps are measured
// just above each country's division maximum across the frames (booth
// tails saturate past the cap, the fborn lane's way)
const COB_NAME = { uk: "the United Kingdom", eng: "England", ind: "India", chn: "China", nzl: "New Zealand", phl: "Philippines", vnm: "Vietnam", zaf: "South Africa", ita: "Italy", lka: "Sri Lanka", sct: "Scotland" };
// the picker's "Born in …" labels (definite article where the name takes one)
const COB_BORN = { uk: "the United Kingdom", eng: "England", ind: "India", chn: "China", nzl: "New Zealand", phl: "the Philippines", vnm: "Vietnam", zaf: "South Africa", ita: "Italy", lka: "Sri Lanka", sct: "Scotland" };
const COB_VERB = { uk: "were born in the United Kingdom", eng: "were born in England", ind: "were born in India", chn: "were born in China", nzl: "were born in New Zealand", phl: "were born in the Philippines", vnm: "were born in Vietnam", zaf: "were born in South Africa", ita: "were born in Italy", lka: "were born in Sri Lanka", sct: "were born in Scotland" };
/* the country as a compact head stub ("Born in NZ"): alpha-3 codes, alpha-2
   where the short form is the natural one (NZ, the UK) */
const COB_SHORT = { uk: "the UK", eng: "ENG", ind: "IND", chn: "CHN", nzl: "NZ", phl: "PHL", vnm: "VNM", zaf: "ZAF", ita: "ITA", lka: "LKA", sct: "SCT" };
const COB_RANGE = { uk: [0, 25], eng: [0, 20], ind: [0, 25], chn: [0, 20], nzl: [0, 12], phl: [0, 12], vnm: [0, 25], zaf: [0, 7], ita: [0, 9], lka: [0, 7], sct: [0, 3] };
const isCob = () => (S.index === "fborn" || S.index === LENS_IMM && S.immMode === "fborn") && S.cob != null;
const isRel = () => S.index === LENS_REL && S.rel != null;
const isTen = () => S.index === LENS_TEN && S.ten != null;
const isAnc = () => (S.index === LENS_ANC || S.index === LENS_IMM && S.immMode === "anc") && S.anc != null;
const isOcc = () => S.index === LENS_OCC && S.occ != null;
const isInd = () => S.index === LENS_IND && S.ind != null;
// the Marital status select lens's pick lands on the menu's own contract
const isMar = () => S.index === LENS_MAR && S.mar != null;
// the active people-lane figure of a division: a share as a fraction
// (cob-aware, religion/tenure select-aware), or the income view's datum —
// the median lane reads DOLLARS (medIncWeekly), the shares the band keys
const INC_KEY = { med: "medIncWeekly", lo: "loinc", hiq: "hiqinc" };
const demoShare = (d) => {
  if (isCob()) return d.demo && d.demo.cob ? d.demo.cob[S.cob] : null;
  if (isRel()) return d.demo && d.demo.rel ? d.demo.rel[S.rel] : null;
  if (isTen()) return d.demo && d.demo.ten ? d.demo.ten[S.ten] : null;
  if (isAnc()) return d.demo && d.demo.anc ? d.demo.anc[S.anc] : null;
  if (isOcc()) return d.demo && d.demo.occ ? d.demo.occ[S.occ] : null;
  if (isInd()) return d.demo && d.demo.ind ? d.demo.ind[S.ind] : null;
  if (isMar()) return d.demo && d.demo.mar ? d.demo.mar[S.mar] : null;
  if (isInc()) return d.demo ? d.demo[INC_KEY[S.incMode]] : null;
  // age: median is years (ageMed); the five share views ride their keys
  if (isAge()) return d.demo ? d.demo[AGE_KEY[S.ageMode]] : null;
  // education: every read rides its own demo-dict key (uni/y12/y10less)
  if (isEdu()) return d.demo ? d.demo[S.eduMode] : null;
  // family composition: the three reads ride their own demo keys too
  if (isFam()) return d.demo ? d.demo[S.famMode] : null;
  // immigration: the three shares ride their own demo keys too (ancestry
  // and the birthplace views joined the cob/anc select chains above)
  if (isImm()) {
    if (ARR_IMM_DEMOKEY[S.immMode]) return d.demo ? d.demo[ARR_IMM_DEMOKEY[S.immMode]] : null;
    return d.demo ? d.demo[S.immMode] : null;
  }
  return d.demo ? d.demo[S.index] : null;
};
// ...and of the year model's AUS/area pool (demo dicts built in deriveAreas)
const demoAreaShare = (demo) => {
  if (isCob()) return demo && demo.cob ? demo.cob[S.cob] : null;
  if (isRel()) return demo && demo.rel ? demo.rel[S.rel] : null;
  if (isTen()) return demo && demo.ten ? demo.ten[S.ten] : null;
  if (isAnc()) return demo && demo.anc ? demo.anc[S.anc] : null;
  if (isOcc()) return demo && demo.occ ? demo.occ[S.occ] : null;
  if (isInd()) return demo && demo.ind ? demo.ind[S.ind] : null;
  if (isMar()) return demo && demo.mar ? demo.mar[S.mar] : null;
  if (isInc()) return demo ? demo[INC_KEY[S.incMode]] : null;
  if (isAge()) return demo ? demo[AGE_KEY[S.ageMode]] : null;
  if (isEdu()) return demo ? demo[S.eduMode] : null;
  if (isFam()) return demo ? demo[S.famMode] : null;
  if (isImm()) {
    if (ARR_IMM_DEMOKEY[S.immMode]) return demo ? demo[ARR_IMM_DEMOKEY[S.immMode]] : null;
    return demo ? demo[S.immMode] : null;
  }
  return demo ? demo[S.index] : null;
};
// ...and of one booth row (fraction): the select lanes ride their
// parallel B rows (cob/rel/ten), positional in the year's key orders
const demoBoothShare = (raw, j, pos) => {
  if (isCob()) { const r = raw.cob && raw.cob[j]; return r ? r[pos[S.cob]] : null; }
  if (isRel()) { const r = raw.rel && raw.rel[j]; return r ? r[pos[S.rel]] : null; }
  if (isTen()) { const r = raw.ten && raw.ten[j]; return r ? r[pos[S.ten]] : null; }
  if (isAnc()) { const r = raw.anc && raw.anc[j]; return r ? r[pos[S.anc]] : null; }
  if (isOcc()) { const r = raw.occ && raw.occ[j]; return r ? r[pos[S.occ]] : null; }
  if (isInd()) { const r = raw.ind && raw.ind[j]; return r ? r[pos[S.ind]] : null; }
  if (isMar()) { const r = raw.mar && raw.mar[j]; return r ? r[pos[S.mar]] : null; }
  // income: the share views ride the demo tuple's cells 6/17; the median
  // is dollars, dollars never a share — boothValue reads raw.medinc
  if (isInc()) { const r = raw.demo && raw.demo[j]; return r && S.incMode !== "med" ? r[{ lo: 6, hiq: 17 }[S.incMode]] : null; }
  // age: a65 stays at the demo tuple's cell 1 like every GCP lane
  if (isAge()) {
    if (S.ageMode === "med") return null; // median is years: boothValue reads raw.ageMed
    if (S.ageMode === "a65") { const r = raw.demo && raw.demo[j]; return r ? r[1] : null; }
    const lane = raw[AGE_KEY[S.ageMode]]; return lane ? lane[j] : null;
  }
  // education: each read rides its own demo-tuple cell (uni 4, y12 8, y10less 9)
  if (isEdu()) { const r = raw.demo && raw.demo[j]; return r ? r[DM.indexOf(S.eduMode)] : null; }
  // family composition: u15 11, onepar 12, bigfam 15, the same positional way
  if (isFam()) { const r = raw.demo && raw.demo[j]; return r ? r[DM.indexOf(S.famMode)] : null; }
  // immigration: the positional tuple again (lang 0, fborn 3, noncit 14);
  // the arrival/proficiency arc rides division-level demo scalars —
  // its sentinels return null at booth level today
  if (isImm()) {
    if (ARR_IMM_DEMOKEY[S.immMode]) return null;
    const r = raw.demo && raw.demo[j]; return r ? r[DM.indexOf(S.immMode)] : null;
  }
  const r = raw.demo && raw.demo[j]; return r ? r[DM.indexOf(S.index)] : null;
};
// the median-age lane's colour domain per year: the year's own division
// medians snapped outward to whole-year pairs (no hand-set LUT)
const ageMedRange = (m) => {
  if (m && m._ageMedRange) return m._ageMedRange;
  let lo = Infinity, hi = -Infinity;
  for (const d of (m && m.divs) || []) {
    const v = d.demo && d.demo.ageMed;
    if (v == null) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const r = isFinite(lo) ? [Math.floor(lo / 2) * 2, Math.ceil(hi / 2) * 2] : [25, 70];
  if (m) m._ageMedRange = r;
  return r;
};
// the median lane's colour domain per year: the year's own division
// medians snapped outward to $100s — each census epoch's dollars price
// their own spectrum, no hand-set LUT to drift
const incMedRange = (m) => {
  if (m && m._incMedRange) return m._incMedRange;
  let lo = Infinity, hi = -Infinity;
  for (const d of (m && m.divs) || []) {
    const v = d.demo && d.demo.medIncWeekly;
    if (v == null) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const r = isFinite(lo) ? [Math.floor(lo / 100) * 100, Math.ceil(hi / 100) * 100] : [0, 4500];
  if (m) m._incMedRange = r;
  return r;
};
// the Immigration arrival lanes' band spans, era grid by era grid —
// letter-for-letter build_map_data's _ARR_SPANS so a pooled median
// interpolates identically at both ends. The open first band reads
// null like ageMed's 85+: interpolation there would fabricate a year
const ARR_BAND_SPAN = {
  bef41: [null, 1940], "41_50": [1941, 1950], "51_60": [1951, 1960],
  "61_70": [1961, 1970], "71_80": [1971, 1980], "81_90": [1981, 1990],
  "91_00": [1991, 2000], "01_05": [2001, 2005], "01_10": [2001, 2010],
  "06_11": [2006, 2011], "11_15": [2011, 2015], "16_21": [2016, 2021],
  bef46: [null, 1945], "46_55": [1946, 1955], "56_65": [1956, 1965],
  "66_75": [1966, 1975], "76_85": [1976, 1985], "86_95": [1986, 1995],
  "96_05": [1996, 2005], "06_10": [2006, 2010], "11_16": [2011, 2016],
  bef51: [null, 1950], bef91: [null, 1990], "91_95": [1991, 1995],
  "96_00": [1996, 2000], "01_06": [2001, 2006],
  bef81: [null, 1980], "81_85": [1981, 1985], "86_90": [1986, 1990],
  "91_96": [1991, 1996] };
// the median year of arrival of a band-share dict — build_map_data's
// arr_median's recipe: linear inside the median band, null out of the
// open first one. Pooled areas compute theirs from pooled bands
function arrMedian(shares, keys) {
  if (!shares) return null;
  let tot = 0;
  for (const k of keys) tot += shares[k] || 0;
  if (tot <= 0) return null;
  let acc = 0;
  const half = tot / 2;
  for (const k of keys) {
    const sp = ARR_BAND_SPAN[k];
    if (!sp) return null;
    const m = shares[k] || 0;
    if (acc + m >= half) {
      if (sp[0] === null || m <= 0) return null;
      return sp[0] + (sp[1] + 1 - sp[0]) * (half - acc) / m;
    }
    acc += m;
  }
  return null;
}
// the median-arrival lane's colour domain per year: the year's own
// division medians snapped outward to 2-year pairs (ageMed's own
// recipe, the $100 snap's yearly sibling)
const arrMedRange = (m) => {
  if (m && m._arrMedRange) return m._arrMedRange;
  let lo = Infinity, hi = -Infinity;
  for (const d of (m && m.divs) || []) {
    const v = d.demo && d.demo.arrMed;
    if (v == null) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const r = isFinite(lo) ? [Math.floor(lo / 2) * 2, Math.ceil(hi / 2) * 2] : [1970, 2025];
  if (m) m._arrMedRange = r;
  return r;
};
// the arrival-family reads' caps: the last-decade share and the
// weak-English share, each rounded past its division maximum —
// the median year's own domain steps in through arrMedRange
const ARR_RANGE = { arr10: [0, 45], engpoor: [0, 60] };
const demoRange = () => (isCob() ? COB_RANGE[S.cob] : isRel() ? REL_RANGE[S.rel] : isTen() ? TEN_RANGE[S.ten] : isAnc() ? ANC_RANGE[S.anc] : isOcc() ? OCC_RANGE[S.occ] : isInd() ? IND_RANGE[S.ind] : isMar() ? MAR_RANGE[S.mar] : isInc() ? (S.incMode === "med" ? incMedRange(M()) : INC_RANGE[S.incMode]) : isAge() ? (S.ageMode === "med" ? ageMedRange(M()) : AGE_RANGE[S.ageMode]) : isEdu() ? DM_RANGE[S.eduMode] : isFam() ? DM_RANGE[S.famMode] : isImm() ? (arrMed() ? arrMedRange(M()) : ARR_RANGE[S.immMode] || DM_RANGE[S.immMode]) : DM_RANGE[S.index]);
const demoRamp = () => RAMP.demo[isCob() ? "fborn" : isRel() ? "rel" : isTen() ? "ten" : isAnc() ? "anc" : isOcc() ? "occ" : isInd() ? "ind" : isMar() ? "mar" : isInc() ? (S.incMode === "med" ? "incmed" : S.incMode === "lo" ? "loinc" : "hiqinc") : isAge() ? (S.ageMode === "med" ? "agemed" : S.ageMode) : isEdu() ? S.eduMode : isFam() ? S.famMode : isImm() ? (arrMed() ? "agemed" : S.immMode) : S.index];
const cobFor = (m) => (m.cobKeys || []).map((k) => [k, COB_NAME[k]]);
// the model's positional map for the active select lane (cob/rel/ten/anc/occ/ind/mar)
const selPos = (m) => (isCob() ? (m.cobPos || {}) : isRel() ? (m.relPos || {}) : isTen() ? (m.tenPos || {}) : isAnc() ? (m.ancPos || {}) : isOcc() ? (m.occPos || {}) : isInd() ? (m.indPos || {}) : isMar() ? (m.marPos || {}) : (m.cobPos || {}));
const relFor = (m) => (m.relKeys || []).map((k) => [k, REL_NAME[k]]);
const tenFor = (m) => (m.tenKeys || []).map((k) => [k, TEN_NAME[k]]);
const ancFor = (m) => (m.ancKeys || []).map((k) => [k, ANC_NAME[k]]);
const occFor = (m) => (m.occKeys || []).map((k) => [k, OCC_NAME[k]]);
const marFor = (m) => (m.marKeys || []).map((k) => [k, MAR_NAME[k]]);
// a select lane's sub-select label: the ideology/noun phrase the
// legend and menu land on
const selName = (m, k) => (isRel() ? REL_NAME[k] : isTen() ? TEN_NAME[k] : isOcc() ? OCC_NAME[k] : isMar() ? MAR_NAME[k] : ANC_NAME[k]);
// the People lanes' floor: 1993/1996/1998 are the statistics-era
// interp blend entrance (1991↔1996 and 1996↔2001 day-share blends,
// derive-booth-demo-90s.py's stores at the venue-nearest
// linework rescue, the era's own census cover on the desk); the 2001
// election reads its own census measured-only, 2004-2019 are the
// blend era
const DEMO_FROM = 1993;
const TYPE = { 1: "Polling place", 2: "Hospital team", 3: "Remote mobile team", 4: "Mobile team", 5: "Early voting centre" };
const FPMAX = { alp: 70, lnp: 70, grn: 50, onp: 40, ind: 55, oth: 35 };
// where each share ramp reaches the party's own colour: a strong result for that party
const FPKNEE = { alp: 45, lnp: 45, grn: 15, onp: 15, ind: 20, oth: 15 };
// the far end of each party's ramp, [L, C, H]: darkest on paper, brightest on the dark theme
const FP_DEEP = {
  light: { alp: [0.32, 0.12, 25], lnp: [0.25, 0.13, 265], grn: [0.31, 0.09, 155], onp: [0.44, 0.155, 42], ind: [0.29, 0.12, 310], oth: [0.26, 0, 0] },
  dark: { alp: [0.91, 0.06, 30], lnp: [0.90, 0.05, 255], grn: [0.93, 0.11, 150], onp: [0.93, 0.11, 85], ind: [0.91, 0.06, 310], oth: [0.93, 0, 0] },
};
const YEARS = [1993, 1996, 1998, 2001, 2004, 2007, 2010, 2013, "tas14", "vic14", "nsw15", 2016, "nt16", "act16", "wa17", "qld17", "sa18", "tas18", "vic18", 2019, "nsw19", "nt20", "qld20", "act20", "wa21", "tas21", "nsw23", "sa22", 2022, "vic22", "tas24", "nt24", "qld24", "act24", "wa25", 2025, "tas25", "sa26", "vic26", "nswnow", "qldnow", "wanow", "now"];
// qld17/qld20/qld24: the 2017 (25 November), 2020 (31 October) and 2024
// (26 October) Queensland state elections alongside nsw15/nsw19/nsw23/
// sa22/sa26/vic14/vic18/vic22/vic26 — non-federal stops, drawn on their own
// timeline row at their date rather than a whole year in, named "Qld" +
// the year. (The 2013-redistribution era New South Wales and Victorian
// stops ran their own rows in from 2026-11-04.) wa17/wa21/wa25 (11 March
// 2017, 13 March 2021, 8 March 2025): Western Australia's Legislative
// Assembly stops on the same shape, one per redistribution era — the state
// redraws its boundaries before every election. nt16/nt20/nt24 (27 August
// 2016, 22 August 2020, 24 August 2024): the Northern Territory's
// Legislative Assembly on the same shape again (25 divisions; the
// Territory unicameral, so no upper-house lane rides with them). sa18
// (17 March 2018): South Australia's own stop beside its sa22/sa26 pair,
// the frame the state's 2016 determination drew and its 2014 election a
// determination before that looked back on. tas14/tas18/tas21/tas24/tas25
// (15 March 2014, 3 March 2018, 1 May 2021, 23 March 2024, 19 July 2025):
// Tasmania's House of Assembly — Hare-Clark multi-member STV, five
// divisions of five members until 2021, seven members a division from the
// 2024 restoration; the deck of rosters their own era Table carries and
// the state's follow-at-next-election law means tas18's boundaries are
// the same pre-2017 feds as tas14's (tas18 rode 'Denison' while the rest
// of the country had been party-letters renamed already)
const TAS_YEARS = new Set(["tas14", "tas18", "tas21", "tas24", "tas25"]);
const SA_YEARS = new Set(["sa18", "sa22", "sa26"]);
const NSW_YEARS = new Set(["nsw15", "nsw19", "nsw23", "nswnow"]);
const VIC_YEARS = new Set(["vic14", "vic18", "vic22", "vic26"]);
const QLD_YEARS = new Set(["qld17", "qld20", "qld24", "qldnow"]);
const WA_YEARS = new Set(["wa17", "wa21", "wa25", "wanow"]);
const NT_YEARS = new Set(["nt16", "nt20", "nt24"]);
// act16/act20/act24 (15 October 2016, 17 October 2020, 19 October 2024)
// — the ACT Legislative Assembly's Hare-Clark era series, five
// electorates of five members since its 2014 redistribution era. The
// boundaries are the ABS State Electoral Divisions of each census era;
// act12 (20 October 2012) rides below act16 alone as a parent layer
// whose three divisions die into act16's Brindabella/Ginninderra
// name-carrying pair (adjudicated at
// .build/map/src/act/past-adjudication.md).
const ACT_YEARS = new Set(["act16", "act20", "act24"]);
const YEAR_JUR = { sa18: "sa", sa22: "sa", sa26: "sa", nsw15: "nsw", nsw19: "nsw", nsw23: "nsw", nswnow: "nsw", vic14: "vic", vic18: "vic", vic22: "vic", vic26: "vic", qld17: "qld", qld20: "qld", qld24: "qld", qldnow: "qld", wa17: "wa", wa21: "wa", wa25: "wa", wanow: "wa", nt16: "nt", nt20: "nt", nt24: "nt", tas14: "tas", tas18: "tas", tas21: "tas", tas24: "tas", tas25: "tas", act16: "act", act20: "act", act24: "act" };
const STATE_YEARS = new Set(Object.keys(YEAR_JUR));
// the "as it stands" overlays: a now-key rides one election frame (nswnow is
// the 2023 Assembly plus its four by-elections, qldnow the 2024 parliament
// plus its two, wanow the 2025 Assembly plus Secret Harbour's, now the 2025
// House plus Farrer and the parliament's moves since), with its own overlay
// file listing who holds each changed seat today
const NOW_OF = { now: 2025, nswnow: "nsw23", qldnow: "qld24", wanow: "wa25" };
const NOW_DATA = { now: "data-now.json", nswnow: "data-now-nsw.json", qldnow: "data-now-qld.json", wanow: "data-now-wa.json" };
const isNowY = (y) => y in NOW_OF;
const nowRy = (y) => (y in NOW_OF ? NOW_OF[y] : y);
// the election an "as it stands" frame's numbers measure against: the base
// count itself (the 2025 count for "now", the 2023 one for "nswnow")
const frameBaseY = (y) => (isNowY(y) ? FRAME_YEAR[NOW_OF[y]] ?? NOW_OF[y] : FRAME_YEAR[y] ?? y);
// an election's count word follows the view: divisions on the map, seats in
// the chamber, members in the list — never "districts"
const seatNoun = () => (S.view === "map" ? "divisions" : S.view === "chamber" ? "seats" : "members");
// the Handbook years' geometry ships lossless both levels (its licence bars a
// simplified lo derivative), 6.5–19MB a stop — too heavy for the boot-time idle
// preload, which skips them; the timeline's hover preload (app-6) still fetches
// a stop the reader nears, and a click loads on demand
const HANDBOOK_YEARS = new Set([1993, 1996, 1998, 2001]);
const YEARS_FED = YEARS.filter((y) => !STATE_YEARS.has(y));
const YEARS_SA = YEARS.filter((y) => SA_YEARS.has(y));
const YEARS_NSW = YEARS.filter((y) => NSW_YEARS.has(y));
const YEARS_VIC = YEARS.filter((y) => VIC_YEARS.has(y));
const YEARS_QLD = YEARS.filter((y) => QLD_YEARS.has(y));
const YEARS_WA = YEARS.filter((y) => WA_YEARS.has(y));
const YEARS_NT = YEARS.filter((y) => NT_YEARS.has(y));
const YEARS_TAS = YEARS.filter((y) => TAS_YEARS.has(y));
const YEARS_ACT = YEARS.filter((y) => ACT_YEARS.has(y));
// each stop's spot on the timeline's date line (year + day-of-year/365)
const YEAR_X = { 1993: 1993.195, 1998: 1998.753, 1996: 1996.169, 2001: 2001.861, 2004: 2004.772, 2007: 2007.896, 2010: 2010.638, 2013: 2013.68, 2016: 2016.499, 2019: 2019.377, 2022: 2022.386, 2025: 2025.378, sa22: 2022.213, sa26: 2026.216, sa18: 2018.208, nsw15: 2015.238, nsw19: 2019.225, nsw23: 2023.23, nswnow: 2026.78, qldnow: 2026.79, vic14: 2014.912, vic18: 2018.899, vic22: 2022.901, vic26: 2026.91, qld17: 2017.901, qld20: 2020.833, qld24: 2024.82, wa17: 2017.192, wa21: 2021.194, wa25: 2025.183, wanow: 2026.84, now: 2026.8, nt16: 2016.655, nt20: 2020.641, nt24: 2024.647, tas14: 2014.203, tas18: 2018.172, tas21: 2021.332, tas24: 2024.227, tas25: 2025.548, act16: 2016.787, act20: 2020.795, act24: 2024.801 };
// the calendar year a non-year word's results belong to ("sa22" elects in 2022)
const FRAME_YEAR = { now: 2026, nswnow: 2026, qldnow: 2026, sa22: 2022, sa26: 2026, sa18: 2018, nsw15: 2015, nsw19: 2019, nsw23: 2023, vic14: 2014, vic18: 2018, vic22: 2022, vic26: 2026, qld17: 2017, qld20: 2020, qld24: 2024, wa17: 2017, wa21: 2021, wa25: 2025, wanow: 2026, nt16: 2016, nt20: 2020, nt24: 2024, tas14: 2014, tas18: 2018, tas21: 2021, tas24: 2024, tas25: 2025, act16: 2016, act20: 2020, act24: 2024 };
// a state frame's history spot: the previous election's date on its line;
// Queensland's 2015 (31 January) precedes the row's three stops
const STATE_PREV_X = { sa: 2018.205, nsw: 2019.222, vic: 2018.901, qld: 2015.086, wa: 2013.185, nt: 2012.649, tas: 2010.213, act: 2012.814 };
const SA_PREV_X = { 2014: 2014.203, 2018: STATE_PREV_X.sa };
const TAS_PREV_X = { 2010: STATE_PREV_X.tas };
const ACT_PREV_X = { 2012: STATE_PREV_X.act };
const NSW_PREV_X = { 2011: 2011.233, 2019: STATE_PREV_X.nsw };
const VIC_PREV_X = { 2010: 2010.907, 2018: STATE_PREV_X.vic };
const QLD_PREV_X = { 2015: STATE_PREV_X.qld };
const WA_PREV_X = { 2008: 2008.679, 2013: STATE_PREV_X.wa };
const NT_PREV_X = { 2012: STATE_PREV_X.nt };
// the election each state frame names as its "previous election" (its date rides
// STATE_PREV_X on the timelines): South Australia's 2018, New South Wales' 2019,
// Victoria's 2018 — and Queensland's stops prev-chain 2015→2017→2020→2024, the
// 2017 frame standing on 2015's 89-district map through the determination
// renames (past-adjudication.md);
// the 2013-era stops chain too (nsw15←2011→nsw19←2015→nsw23; vic14←2010→vic18
// ←2014→vic22), nsw15 and vic14 the row's first stops; the Territory stops
// chain 2016→2020→2024 and the 2016 frame names the 2012 election (riding
// the official 2012 statistical report beside the psephos mirror); South
// Australia's sa18 stands on 2014 through the 2016 determination's adjudicated
// renames/abolished/created sets
const PREV_YEAR = { sa18: 2014, sa22: 2018, sa26: 2022, nsw15: 2011, nsw19: 2015, nsw23: 2019, nswnow: 2019, vic14: 2010, vic18: 2014, vic22: 2018, vic26: 2022, qld24: 2020, qldnow: 2020, qld20: 2017, qld17: 2015, wa17: 2013, wa21: 2017, wa25: 2021, wanow: 2021, nt16: 2012, nt20: 2016, nt24: 2020, tas14: 2010, tas18: 2014, tas21: 2018, tas24: 2021, tas25: 2024, act16: 2012, act20: 2016, act24: 2020 };
const Y2_ST_CAP = { SA: "South Australia", NSW: "New South Wales", VIC: "Victoria", QLD: "Queensland", WA: "Western Australia", NT: "Northern Territory", TAS: "Tasmania", ACT: "the ACT" };
const stOfYear = (y) => (YEAR_JUR[y] || "").toUpperCase();
// a state frame's state in sentence words ("New South Wales" wherever "SA" would do)
const stNameCap = (y) => Y2_ST_CAP[stOfYear(y)] || "";
const prevXOf = (y) => STATE_PREV_X[YEAR_JUR[y]] ?? y - 1;
const prevNameOf = (y) => { const p = PREV_YEAR[y]; return p == null ? stOfYear(y).toUpperCase() : `${stOfYear(y).toUpperCase()} ${String(p).slice(2)}`; };
const prevXLabOf = (y) => { const p = PREV_YEAR[y]; return p == null ? stOfYear(y).toUpperCase() : `${stOfYear(y).toUpperCase()}’${String(p).slice(2)}`; };
const GOV = { 1993: "alp", 1996: "lnp", 1998: "lnp", 2001: "lnp", 2004: "lnp", 2007: "alp", 2010: "alp", 2013: "lnp", 2016: "lnp", 2019: "lnp", 2022: "alp", 2025: "alp", 2018: "lnp", sa22: "alp", sa26: "alp", nsw15: "lnp", nsw19: "lnp", nsw23: "alp", nswnow: "alp", vic14: "alp", vic18: "alp", vic22: "alp", vic26: "lnp", qld17: "alp", qld20: "alp", qld24: "lnp", qldnow: "lnp", wa17: "alp", wa21: "alp", wa25: "alp", wanow: "alp", now: "alp", nt16: "alp", nt20: "alp", nt24: "lnp", sa18: "lnp", tas14: "lnp", tas18: "lnp", tas21: "lnp", tas24: "lnp", tas25: "lnp", act16: "alp", act20: "alp", act24: "alp" }; // 2018 is SA's (Marshall's Liberals), the sa22 frame's prev
// another state's 2018 prev-government collides with SA's key above: Victoria
// 2018 was Labor (Andrews won it), so the winner a vic22 frame is gauged
// against comes from this corridor, not GOV[2018]. Queensland's stop years
// collide with nothing, but its PREV consecutive-year keys (2015/2017/2020)
// are likewise carried here, not in GOV's federal-year corridor
const PREV_GOV_BY_JUR = { vic: { 2010: "lnp", 2014: "alp", 2018: "alp", 2022: "alp" }, qld: { 2015: "alp", 2017: "alp", 2020: "alp" }, nsw: { 2011: "lnp", 2015: "lnp", 2019: "lnp" }, wa: { 2008: "alp", 2013: "lnp", 2017: "alp", 2021: "alp" }, nt: { 2012: "lnp", 2016: "alp", 2020: "alp" }, sa: { 2014: "alp" }, tas: { 2010: "alp" }, act: { 2012: "alp" } };
const PM = { 1993: "Paul Keating", 1998: "John Howard", 2001: "John Howard", 1996: "John Howard", 2004: "John Howard", 2007: "Kevin Rudd", 2010: "Julia Gillard", 2013: "Tony Abbott", 2016: "Malcolm Turnbull", 2019: "Scott Morrison", 2022: "Anthony Albanese", 2025: "Anthony Albanese", sa22: "Peter Malinauskas", sa26: "Peter Malinauskas", nsw15: "Mike Baird", nsw19: "Gladys Berejiklian", nsw23: "Chris Minns", nswnow: "Chris Minns", vic14: "Daniel Andrews", vic18: "Daniel Andrews", vic22: "Daniel Andrews", vic26: "Jess Wilson", qld17: "Annastacia Palaszczuk", qld20: "Annastacia Palaszczuk", qld24: "David Crisafulli", qldnow: "David Crisafulli", wa17: "Mark McGowan", wa21: "Mark McGowan", wa25: "Roger Cook", wanow: "Roger Cook", now: "Anthony Albanese", nt16: "Michael Gunner", nt20: "Michael Gunner", nt24: "Lia Finocchiaro", sa18: "Steven Marshall", tas14: "Will Hodgman", tas18: "Will Hodgman", tas21: "Peter Gutwein", tas24: "Jeremy Rockliff", tas25: "Jeremy Rockliff", act16: "Andrew Barr", act20: "Andrew Barr", act24: "Andrew Barr" };
const SANS = '"IBM Plex Sans", system-ui, sans-serif';
const K_HI = 2.6, K_ALL = 26, K_BLAB = 90;
const CITIES = [["Sydney", "NSW", [[150.62, -34.12], [151.34, -33.56]]], ["Melbourne", "VIC", [[144.6, -38.12], [145.42, -37.58]]], ["Brisbane", "QLD", [[152.78, -27.72], [153.22, -27.25]]], ["Perth", "WA", [[115.68, -32.32], [116.08, -31.7]]], ["Adelaide", "SA", [[138.46, -35.14], [138.76, -34.72]]], ["Hobart", "TAS", [[147.18, -42.98], [147.48, -42.74]]], ["Canberra", "ACT", [[148.98, -35.48], [149.24, -35.16]]], ["Darwin", "NT", [[130.82, -12.5], [131.08, -12.32]]]];
const LENSES = [
  { id: "winner", label: "Winner" },
  { id: "tpp", label: "Two-party" },
  { id: "fp", label: "Primary" },
  { id: "senate", label: "Senate" },
  { id: "flow", label: "Preferences" },
  { id: "informal", label: "Informal" },
  { id: "cls", label: "Seat type" },
  { id: "seifa", label: "Census" },
];
// the Senate vote and the AEC's seat types are federal reads — the state frames
// (state legislatures, state-commission boundaries) don't offer them
// ("senpref" is the Preferences tab's Senate-ballot reading, flipped from its key: not a tab of its own)
const FED_LENS = new Set(["senate", "senpref", "cls"]);
// New South Wales' Legislative Council preferences exist per-ballot since 2015 (the NSWEC's
// "LC Pref Data Statewide" zips): its state frames keep the senpref reading beside them
const SEN_PREF_STATE_FRAMES = new Set(["nsw15", "nsw19", "nsw23"]);
const yearLenses = (y) => STATE_YEARS.has(y) ? LENSES.filter((l) => !FED_LENS.has(l.id) || (l.id === "senpref" && SEN_PREF_STATE_FRAMES.has(y))) : LENSES;
// the arrow-key walks: the year walk is shared by the keyboard and the phone's
// figure swipes (a swipe cycles all the way around); the lens and row walks
// are keyboard only — a phone scrolls the lens row itself, and its vertical
// drags belong to the page. On the phone a walk keeps the view fixed
// (walkHold below), and has no scroll side effects of its own
const yearLane = (y) => (SA_YEARS.has(y) ? YEARS_SA : VIC_YEARS.has(y) ? YEARS_VIC : NSW_YEARS.has(y) ? YEARS_NSW : QLD_YEARS.has(y) ? YEARS_QLD : WA_YEARS.has(y) ? YEARS_WA : NT_YEARS.has(y) ? YEARS_NT : TAS_YEARS.has(y) ? YEARS_TAS : ACT_YEARS.has(y) ? YEARS_ACT : YEARS_FED);
// (from the election asked for, where one is still on its way)
function walkYear(dir, wrap) { const at = (dawnOn() && dmSoon.y) ?? S.year, lane = yearLane(at); const k = lane.indexOf(at) + dir, y = lane[wrap ? (k + lane.length) % lane.length : k]; if (y != null) setYear(y); }
// the up/down-arrows walk: the "View elections" strip's order (federal, then
// the states as they are listed there), walking round the ends; a lane holds
// the stop it was left on (setYear keeps the memory), its newest stop until then
const LANES = [YEARS_FED, YEARS_VIC, YEARS_NSW, YEARS_QLD, YEARS_TAS, YEARS_ACT, YEARS_SA, YEARS_WA, YEARS_NT];
const laneMem = new Map();
function walkLane(dir) {
  const cur = yearLane(S.year);
  laneMem.set(cur, S.year);
  const lane = LANES[(LANES.indexOf(cur) + dir + LANES.length) % LANES.length];
  setYear(laneMem.get(lane) ?? lane[lane.length - 1]);
}
function walkLens(dir) {
  if (S.view === "chamber" && S.house === "senate") { const L = SEN_LENSES, j = (L.findIndex((l) => l.id === S.senLens) + dir + L.length) % L.length; setSenLens(L[j].id); return; }
  const L = yearLenses(S.year), k = (L.findIndex((l) => l.id === (S.lens === "senpref" ? "flow" : S.lens)) + dir + L.length) % L.length;
  setLens(L[k].id);
  const b = $(`#lenses [data-lens="${L[k].id}"]`);
  // the row reveals the chip horizontally itself — the scrollIntoView this
  // replaced could also scroll the PAGE vertically, a walk side effect
  if (b) { const row = $("#lenses"); row.scrollLeft += b.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - b.offsetWidth) / 2; }
}
// a horizontal swipe with no other claim on it (vertical drags belong to the
// page): one walk per gesture, and never mid-pinch; `want` can turn a touch
// down by its start target (native controls keep their gestures)
function swipeWatch(el, onSwipe, want) {
  let g = null;
  el.addEventListener("touchstart", (e) => { if (e.touches.length === 1 && (!want || want(e.target))) { const t = e.touches[0]; g = { x: t.clientX, y: t.clientY, at: performance.now() }; } else g = null; }, { passive: true });
  el.addEventListener("touchmove", (e) => { if (g && e.touches.length !== 1) g = null; }, { passive: true });
  el.addEventListener("touchend", (e) => {
    if (!g) return;
    const t = e.changedTouches[0], dx = t.clientX - g.x, dy = t.clientY - g.y, quick = performance.now() - g.at < 900, y0 = g.y;
    g = null;
    if (quick && Math.abs(dx) >= 48 && Math.abs(dx) > 1.6 * Math.abs(dy)) onSwipe(dx < 0 ? 1 : -1, y0);
  }, { passive: true });
  el.addEventListener("touchcancel", () => { g = null; }, { passive: true });
}

/* the fixed view — the All-polls walk contract (rdPinScroll's): on the phone
   layout, where the figure and the story stack in the page's flow, a walk
   keeps the block the reader touched where it was on screen, and whatever
   changes above it gives way. The gesture names the spot (walkAim: the lens
   row, the map, its key, the timeline, or a story block); the render that
   follows holds it (walkHold). All polls' lessons on an iPhone, where a
   scroll the page issues mid-gesture paints late or is lost to the finger's
   fling: nothing above the held block may reflow while the gesture lasts,
   and the page makes at most ONE correction, once the reader is still.
   So the story's new blocks above the touched one go into a holder at the
   old blocks' height (.st-hold: the new words bottom-aligned against the
   touched block, any surplus or shortfall at its far top end, off screen as
   a rule), and the holder is let go when no finger is down and the page has
   stopped scrolling, with one scrollBy of exactly what the release moves
   (measured across it, never against the stale spot: a reader who scrolled
   away is not pulled back). A walk while the holder stands re-measures what
   the reader sees and re-holds, so a run of swipes costs one correction in
   all. The story is rewritten on every walk, so its blocks are found again
   by what they are (a section by its heading), and a block the new story
   lacks hands the hold to the next one below it. The figure's spots have
   nothing above them that reflows on a walk (the key and the eyebrow hold
   their heights), so their correction is a backstop that should never
   fire. A wide screen keeps the story in its own column beside a sticky
   figure, so the hold is the phone layout's only */
const PHONE = matchMedia("(max-width: 860px)");
let walkSpot = null;
const FIXED_SPOTS = ["#lenses", "#stage", "#legend", "#time"];
function blockKey(el) {
  if (el.matches(".st-sec")) {
    if (el.querySelector("#minich")) return "sec:chamber";
    const h = el.querySelector("h3");
    return "sec:" + (h && h.firstChild ? h.firstChild.textContent.trim() : "");
  }
  // a note has no identity of its own across stories
  return el.matches(".st-note") ? null : el.className || el.tagName;
}
// the story's blocks in order, through a standing holder
function storyKids() {
  const out = [];
  for (const el of $("#story").children) {
    if (el.classList.contains("st-hold")) out.push(...el.firstElementChild.children);
    else out.push(el);
  }
  return out;
}
// the story's blocks with their keys, a repeated key numbered; keyless blocks are left out
function storyBlocks() {
  const seen = new Map(), out = [];
  for (const el of storyKids()) {
    let k = blockKey(el);
    if (!k) continue;
    const n = seen.get(k) || 0;
    seen.set(k, n + 1);
    out.push([el, n ? `${k}#${n}` : k]);
  }
  return out;
}
// a gesture at viewport y names the block under it (a note's spot goes to the keyed block below it)
function walkAim(y) {
  walkSpot = null;
  // (full screen has no page to hold: its story scrolls in its own panel)
  // (nor the Dawn page: its figures are a page of their own, and the map's page must not move)
  if (!PHONE.matches || y == null || FS.on || dawnOn()) return;
  for (const sel of FIXED_SPOTS) {
    const el = $(sel), r = el && !el.hidden && el.getBoundingClientRect();
    if (r && y >= r.top && y < r.bottom) { walkSpot = { el, at: performance.now() }; return; }
  }
  const hit = storyBlocks().find(([el]) => el.getBoundingClientRect().bottom > y);
  if (hit) walkSpot = { key: hit[1], at: performance.now() };
}
// the spot a render may hold: only a fresh one (a gesture that changed nothing leaves a stale spot behind)
function takeSpot() { const s = walkSpot; walkSpot = null; return s && performance.now() - s.at < 1000 ? s : null; }
// is the reader still? no finger down, no scroll for a moment
let touchesDown = 0, lastScrollAt = 0;
addEventListener("touchstart", (e) => { touchesDown = e.touches.length; }, { passive: true, capture: true });
addEventListener("touchend", (e) => { touchesDown = e.touches.length; }, { passive: true, capture: true });
addEventListener("touchcancel", (e) => { touchesDown = e.touches.length; }, { passive: true, capture: true });
addEventListener("scroll", () => { lastScrollAt = performance.now(); }, { passive: true });
// where the last release left its block: the spot it aimed for, which the next walk on the same
// block aims for again while the reader hasn't scrolled. A correction lands on whole pixels
// (WebKit rounds -551.3 to -552), so re-measuring each walk from where the last one landed
// walked a run of swipes away a pixel at a time
let walkMark = null;
let holdEnd = null;
function walkHold(spot) {
  if (!spot || !PHONE.matches || FS.on) return null;
  let cands;
  if (spot.el) cands = [{ el: spot.el, key: null }];
  else {
    const kids = storyBlocks(), i = kids.findIndex(([, k]) => k === spot.key);
    if (i < 0) return null;
    cands = kids.slice(i).map(([el, key]) => ({ el, key }));
  }
  for (const c of cands) c.top = c.el.getBoundingClientRect().top;
  const mark = walkMark;
  if (mark && mark.y === window.scrollY && (spot.el ? mark.el === spot.el : mark.key === spot.key) && Math.abs(cands[0].top - mark.top) < 2) cands[0].top = mark.top;
  walkMark = null;
  // the story keeps at least its height until the release: a shorter story
  // mid-render would let the browser pull the page up at its foot
  const story = $("#story");
  story.style.minHeight = story.getBoundingClientRect().height + "px";
  return {
    land() {
      // a standing hold is superseded, not released: the render took its holder with the old story
      if (holdEnd) holdEnd("superseded");
      let el = null, want = 0, mkey = null;
      for (const c of cands) {
        const hit = c.key == null ? (c.el.isConnected ? [c.el] : null) : storyBlocks().find(([, k]) => k === c.key);
        if (hit) { el = hit[0]; want = c.top; mkey = c.key; break; }
      }
      if (!el) { story.style.minHeight = ""; return; }
      const html = document.documentElement, anchorWas = html.style.overflowAnchor;
      // the browser's own scroll anchoring would move the page under the hold's feet
      html.style.overflowAnchor = "none";
      let hold = null;
      if (el.parentElement === story && el !== story.firstElementChild) {
        // the holder: the blocks above, bottom-aligned in a box sized so the touched block stays put
        hold = document.createElement("div");
        hold.className = "st-hold";
        hold.style.cssText = "position:relative;overflow:hidden;height:0";
        const inner = document.createElement("div");
        inner.style.cssText = "position:absolute;left:0;right:0;bottom:0";
        hold.appendChild(inner);
        story.insertBefore(hold, story.firstChild);
        while (hold.nextSibling !== el) inner.appendChild(hold.nextSibling);
        hold.style.height = Math.max(0, want - el.getBoundingClientRect().top) + "px";
      }
      let lastY = window.scrollY, timer = 0;
      // a backstop: anything else that moves the block while the hold stands (a reader's scroll folds in)
      const fix = () => {
        if (!el.isConnected) return end(false);
        want -= window.scrollY - lastY;
        const drift = el.getBoundingClientRect().top - want;
        if (Math.abs(drift) > 0.5) window.scrollBy(0, drift);
        lastY = window.scrollY;
      };
      const ro = new ResizeObserver(fix);
      // the release: the holder's blocks back in the story, its floor off, and the
      // one correction that needs, measured across it
      const end = (release) => {
        if (holdEnd !== end) return;
        holdEnd = null; ro.disconnect(); clearTimeout(timer);
        html.style.overflowAnchor = anchorWas;
        // superseded, the new hold owns the floor; let go any other way (a render that isn't a walk), the floor goes
        if (release !== true) { if (release !== "superseded") story.style.minHeight = ""; return; }
        if (!el.isConnected) { story.style.minHeight = ""; return; }
        // the target is where the block stands now, the reader's own scroll and all - unless it
        // stands within a pixel of the spot the hold aimed for, the rounding of an earlier correction
        const was = el.getBoundingClientRect().top, aim = window.scrollY === lastY && Math.abs(was - want) < 1 ? want : was;
        if (hold && hold.isConnected) {
          const inner = hold.firstElementChild;
          while (inner.firstChild) story.insertBefore(inner.firstChild, hold);
          hold.remove();
        }
        story.style.minHeight = "";
        // whole pixels, rounded here: left to the browser, WebKit floors them
        const shift = Math.round(el.getBoundingClientRect().top - aim);
        if (shift) window.scrollBy(0, shift);
        walkMark = { el: mkey == null ? el : null, key: mkey, top: aim, y: window.scrollY };
      };
      holdEnd = end;
      const t0 = performance.now();
      const settle = () => {
        const now = performance.now();
        if (touchesDown || now - t0 < 400 || now - lastScrollAt < 200) { timer = setTimeout(settle, 100); return; }
        end(true);
      };
      fix();
      for (const sel of [".mp-sec > .rd-eyebrow", "#view", "#story"]) { const o = $(sel); if (o) ro.observe(o); }
      timer = setTimeout(settle, 400);
    },
  };
}

/* The census menus' order: the most useful reading of a seat first (the lists above are positional against the data, and stay
   as they are). It goes by how closely seats' votes followed each measure in 2022 and 2025 (the mean r² over the two-party vote
   and the Labor, Coalition, Greens, and One Nation primaries), and by what a reader would look for: university education, age,
   and birthplace are up with the best; being homeless tracks nothing. Religions go by size. */
const CEN_ORDER = {
  people: [LENS_EDU, LENS_AGE, LENS_IMM, LENS_INC, LENS_TEN, LENS_OCC, "blue", LENS_REL, LENS_IND, LENS_FAM, LENS_MAR, "pt", "unemp", "uny", "atsci", "hl"],
  ix: ["irsad", "ieo", "irsd", "ier"],
  imm: ["lang", "fborn", "anc", "noncit", "arr10", "arrmed", "engpoor"],
  rel: ["norel", "cath", "angl", "isl", "hind", "unch", "budd", "orth", "pres", "jew"],
  occ: ["socprof", "biztech", "trades", "routine", "hospmgr", "farmer", "farmwrk"],
  ind: ["ag", "mining", "manuf", "constr", "prof", "propbiz", "health", "educ", "pubadm", "retail", "accom", "transport", "fin", "arts", "media", "comms", "rental", "admin", "othersvc", "whole", "utils"],
  mar: ["marr", "never", "div", "sep", "wid"],
};
// (one the order doesn't name goes last)
const cenSort = (of, ks) => { const at = (k) => { const i = CEN_ORDER[of].indexOf(k); return i < 0 ? 99 : i; }; return [...ks].sort((a, b) => at(a) - at(b)); };

/* =============================== state =============================== */
const S = {
  year: "now", lens: "winner", party: "onp", from: "onp", vs: "lnp", index: dawnOn() ? LENS_EDU : "irsad", tppMode: "share", fpMode: "share",
  // how the map view draws the lens (app-2b-draw.js), and the contest the Two-party lens reads when it isn't seats
  draw: "seats", axis: "AC",
  // the informal lens's exhausted-ballot view (New South Wales' optional-preferential count)
  infMode: "informal",
  // the Household-income lens's measure: the median spectrum, or the lower- /
  // top-income-quarter shares (an INC_MODES value; median lands)
  incMode: "med",
  // the Age lens's measure: the median-age spectrum, or one of the share
  // views (an AGE_MODES value; median lands)
  ageMode: "med",
  // the Education lens's read: the university-qualification share, or the
  // left-school-early one (an EDU_MODES value; the university read lands)
  eduMode: "uni",
  // the Family-composition lens's read (a FAMC_MODES value; the
  // children-under-15 read lands)
  famMode: "u15",
  // the Immigration lens's read (an IMM_MODES value; the language share
  // lands — the ancestry and birthplace options ride S.anc/S.cob under it)
  immMode: "lang",
  // the Born overseas lens's birthplace-country sub-view (a COB_NAME key, null = all overseas-born)
  cob: null,
  // the Religion and Housing-tenure select lenses' picked options
  // (a REL_NAME/TEN_NAME key, null = the default: No religion /
  // owned with a mortgage)
  rel: "norel", ten: "mort",
  // the Ancestry select lens's picked option (an ANC_NAME key;
  // English is the landing view, first of the twelve)
  anc: "english",
  // the Marital status select lens's picked option (a MAR_NAME key;
  // Married is the landing view, first of the five)
  mar: "marr",
  view: "map", sel: { level: "aus" }, hover: null, seat: null,
  listUnit: "seats", sort: null, q: "",
  f: { st: null, cls: null, win: null, margin: null, range: null },
  dist: null,
  // the chamber view's chamber: the House ("reps") or the Senate, with the Senate's own lens and selection
  house: "reps", senLens: "party", ssel: { level: "aus" },
  // the Senate lens: a party's Senate vote less its House vote ("gap"), or its Senate share
  senMode: "gap",
  // the Senate preferences lens: the contest (Labor v One Nation first) and whose ballots
  spPair: "AO", spFrom: "lnp",
};
/* the census-index lanes' scoring basis rides the frame, never a picker: the
   2016+ frames carry the votes-by-SA1 footprint (voter), the earlier ones only
   the census areas the places stand in — one basis per year, the same
   treatment the People lanes get */
const seifaBasis = (m) => (m && m.demoBasis === "voter" ? "voters" : "venue");
const Y = {};
let proj = null;
// a state frame names itself "SA2022"/"NSW2023": the state's abbreviation + full
// year; its "as it stands" overlay key is "NSW now"
const yearLabel = (y) => (y === "now" ? "Now" : isNowY(y) ? `${stOfYear(y)} now` : STATE_YEARS.has(y) ? `${YEAR_JUR[y].toUpperCase()}20${String(y).slice(-2)}` : String(y));
// a year as the URL and data-year attributes carry it: numeral digits, or a word
// year ("now", "sa26") that stays a word - a bare +s gives NaN for those
const yearOf = (s) => (YEARS.includes(s) ? s : +s);
const xOfYear = (y) => YEAR_X[y] ?? y;

/* =============================== data =============================== */
// each data file's content hash, stamped in by assemble.mjs (data-stamp.mjs): the files keep their
// names and Pages caches them for ten minutes, so a release asks for its own data by hash and never
// pairs with a cached older copy
const DATA_V = /*@data-stamps*/{};
// the page's inline warmup (map/index.html, ahead of map.js) starts the landing year's fetches
// while the script downloads and parses; getJSON drinks from it once, then it's gone
// (bg: a background preload's, fetched at low priority so it yields to the reader's own)
const getJSON = (u, bg) => {
  const w = window.__warm && window.__warm[u];
  if (w) { delete window.__warm[u]; return w.catch(() => getJSON(u, bg)); }
  const v = DATA_V[u.slice(u.lastIndexOf("/") + 1)]; return fetch(v ? `${u}?v=${v}` : u, bg ? { priority: "low" } : undefined).then((r) => { if (!r.ok) throw new Error(u + " " + r.status); return r.json(); });
};

function cleanBooth(name, div, ty) {
  let s = name.replace(new RegExp("\\s*\\(" + div.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\)$"), "");
  if (ty === 5 || / PPVC$/i.test(s) || /\bEVC$/.test(s)) s = s.replace(/\s+[A-Z][A-Z' .-]+\s+PPVC$/, "").replace(/\s+PPVC$/i, "").replace(/\s+EVC$/, "").replace(/\s+Early Voting Centre$/i, "") + " early voting centre";
  return s;
}
function firstYearOf(h, name, upto) { let y = upto; for (let k = h.length - 1; k >= 0; k--) { if (h[k][0] > upto) continue; if (h[k][3] === name) y = h[k][0]; else break; } return y; }

// the preferences lens reads a seat whose final was Labor against the rival it is set to (S.vs)
const flowSeat = (d) => d.vs != null && d.vs === S.vs;
// that rival in a sentence: "the Coalition" ("the Liberals" on a state frame), or "One Nation"
const vsW = (cap) => (S.vs === "onp" ? "One Nation" : dawnOn() ? coalW(cap) : STATE_YEARS.has(S.year) ? (cap ? "The Liberals" : "the Liberals") : cap ? "The Coalition" : "the Coalition");
// a year's seats that finished Labor against One Nation with a split on file: the lens offers that rival
const hasVsOnp = (m) => m.divs.some((d) => d.vs === "onp" && d.flows.length);
// the informal lens's exhausted view exists only where the count is optional-preferential;
// everywhere else it reads as the plain informal share
const infModeOf = (m) => (S.infMode === "exhaust" && m && m.res && m.res.flOpv ? "exhaust" : "informal");
// the informal ramp's ceiling on the current year: informal runs to 12% of
// ballots; exhaustion runs higher (nsw23's most-exhausted seat is 22.9%)
const infHi = (m) => (infModeOf(m || M()) === "exhaust" ? 25 : 12);
/* a modelled split's error, the way it was measured: per seat against counted federal divisions
   (Labor v the Liberals), or only in total for Labor v One Nation, against the contests where that
   split was counted (flowErr.vsOnp) */
const flowErrOf = (m, F) => {
  const e = m.res.flowErr; if (!e) return null;
  const v = S.vs === "onp" ? e.vsOnp && e.vsOnp[F] : e[F];
  return v == null ? null : { v, seat: S.vs !== "onp" };
};
const flowErrWords = (x) => (x.seat ? `nine in ten of the model’s per-seat estimates land within ${f0(x.v)} points of a counted split`
  : `the model’s Labor v One Nation splits are checked only in total, against the contests where they were counted, to within about ${f0(x.v)} points; no count tests them seat by seat`);
/* a name as a sentence has it. Some commissions' files shout the surname, put it first, or both
   ("O'BYRNE, David", "BROOKS Adam", "Yvette BERRY"), and the members of 1990 carry their titles */
const calmName = (w) => w.split(/([-'’])/).map((p) => (/^M[Cc][A-Z]{2,}$/.test(p) ? "Mc" + p[2] + p.slice(3).toLowerCase() : /^[A-Z]{2,}$/.test(p) ? p[0] + p.slice(1).toLowerCase() : p)).join("");
const isShout = (w) => /[A-Z]{2}/.test(w) && !/[a-z]/.test(w.replace(/^(?:Mc|d['’])/, ""));
function nameOf(n) {
  // (Western Australia's files put a capital on the first letter alone: "Simone Mcgurk", "Divina d'Anna")
  if (n) n = n.replace(/\bMc([a-z])/g, (x, c) => "Mc" + c.toUpperCase()).replace(/\bd(['’])(?=[A-Z])/g, "D$1");
  if (!n || !/[A-Z]{2}|^(?:Hon|Dr|Mr|Mrs|Ms|Sir) /.test(n)) return n;
  const t = n.replace(/^(?:(?:Hon|Dr|Mr|Mrs|Ms|Sir) )+/, ""), at = t.indexOf(",");
  if (at > 0) return `${t.slice(at + 1).trim()} ${t.slice(0, at).split(" ").map(calmName).join(" ")}`.trim();
  const w = t.split(/\s+/); let k = 0;
  while (k < w.length && (isShout(w[k]) || (k === 0 && /^(?:da|de|di|van|von)$/.test(w[0]) && w[1] && isShout(w[1])))) k++;
  return (k && k < w.length ? [...w.slice(k), ...w.slice(0, k).map(calmName)] : w.map(calmName)).join(" ");
}
// federal seats that changed their name and kept their ground: what each was called until then
const RENAMED = { 2001: { "Kingsford Smith": "" }, 2010: { McMahon: "Prospect" }, 2016: { Fenner: "Fraser", Whitlam: "Throsby" }, 2019: { Clark: "Denison", Cooper: "Batman", Macnamara: "Melbourne Ports", Monash: "McMillan", Nicholls: "Murray", Spence: "Wakefield" } };
// (seen: the file knows the election before; Victoria's 2014 and New South Wales's 2015 don't, and no seat there is new for that)
function deriveDiv(d, i, year, seen = true) {
  // (a state file's change of exactly nought is one nobody worked out: the Dawn page prints none)
  const noSw = dawnOn() && STATE_YEARS.has(year);
  const c = d.c.map(([n, ab, pn, b, v, sw, el], k) => ({ k, n: nameOf(n), ab, pn, b, v, sw: noSw && sw === 0 ? null : sw, el: !!el, fam: b === "oth" ? b : FAM(ab) })); // (Tasmania's Nationals stood apart from the Liberals: the file counts them with the others)
  const past = d.h.map((r) => (r[3] && nameOf(r[3]) !== r[3] ? [r[0], r[1], r[2], nameOf(r[3]), ...r.slice(4)] : r));
  const formal = sum(c.map((x) => x.v));
  const fp = {}; for (const b of FAMS) fp[b] = 0; for (const x of c) fp[x.b] += x.v; for (const b of FAMS) fp[b] = (100 * fp[b]) / formal;
  // the Hare-Clark frames' divisions carry no final-pair tcp lane at all (a
  // five-of-five-seat count ends with the last surplus, never a two-of-two
  // pair). The map's tpl-less derivations for them: win/run stay the
  // leading-primary pair so dots shade sensibly; every pair-scaled measure
  // (margin, classic, 2PP lanes) is null and stays out of view
  const tcp = d.tcp || null;
  let A, B, va, vb;
  if (tcp) {
    A = c[tcp[0][0]];
    B = c[tcp[1][0]];
    va = tcp[0][1];
    vb = tcp[1][1];
  } else {
    // tas/act never print one — sort leading-by-votes for the display-only pair
    const ranked = c.slice().sort((x, y) => (y.v || 0) - (x.v || 0));
    A = ranked[0];
    B = ranked[1];
    va = vb = 0;
  }
  const tt = va + vb;
  const win = va >= vb ? A : B, run = va >= vb ? B : A;
  const winPct = tcp ? (100 * Math.max(va, vb)) / tt : null;
  const classic = tcp ? [A.fam, B.fam].includes("alp") && [A.fam, B.fam].includes("lnp") : false;
  // whom Labor's final rival was, where the preferences lens can read a split: the Coalition (a classic
  // seat), or One Nation
  const vs = tcp ? (classic ? "lnp" : [A.fam, B.fam].includes("alp") && [A.fam, B.fam].includes("onp") ? "onp" : null) : null;
  const alpSide = vs ? (A.fam === "alp" ? 0 : 1) : -1;
  const flows = (d.fl || []).map(([ci, ta, tb, exh]) => (exh == null ? { cand: c[ci], ta, tb } : { cand: c[ci], ta, tb, exh }));
  const flowAlp = {};
  for (const b of FAMS) {
    flowAlp[b] = null;
    if (!vs) continue;
    let toA = 0, tot = 0;
    for (const f of flows) if (f.cand.b === b) { toA += alpSide === 0 ? f.ta : f.tb; tot += f.ta + f.tb; }
    if (tot > 0) flowAlp[b] = (100 * toA) / tot;
  }
  const tpp = d.tpp && d.tpp[0] + d.tpp[1] ? (100 * d.tpp[0]) / (d.tpp[0] + d.tpp[1]) : null;
  const yNum = FRAME_YEAR[year] != null ? FRAME_YEAR[year] : year;
  const prev = past.filter((h) => h[0] < yNum && !h[4]).pop() || null;
  let change;
  // the tpl-less frames seat no held/gained classification of one pair —
  // "unknown" is the house's admitted-uncertainty row for them
  if (!tcp) change = { kind: "unknown" };
  else if (!prev && RENAMED[year] && d.n in RENAMED[year]) change = RENAMED[year][d.n] ? { kind: "renamed", was: RENAMED[year][d.n] } : { kind: "unknown" };
  else if (!prev) change = { kind: !seen || yNum <= 1993 || yNum === 2004 ? "unknown" : "new" };
  else if (prev[3] === win.n) change = { kind: "re", since: firstYearOf(past.filter((h) => !h[4]), win.n, yNum), from: prev[2] };
  else if (FAM(prev[2]) === win.fam && !(win.fam === "ind")) change = { kind: "held", prev };
  else change = { kind: "gain", prev };
  const inf = d.inf;
  // exhausted ballots ride the flow rows' fourth figure; the share of formal
  // (like infPct shares formal+informal, exhaustion shares the kept count:
  // formal = tcp + exhausted here, so this is ballots leaving before the final two)
  const exhTot = flows.reduce((a, f) => a + (f.exh || 0), 0);
  return {
    i, id: d.id, n: d.n, st: d.st, cls: d.cls, c, formal, inf, infPct: inf != null ? (100 * inf) / (formal + inf) : null, fp,
    exhPct: flows.some((f) => f.exh != null) ? (100 * exhTot) / formal : null,
    A, B, va, vb, win, run, winPct, margin: tcp ? winPct - 50 : null, votesMargin: tcp ? Math.abs(va - vb) : null, classic, vs, alpSide, flows, flowAlp,
    tpp, tppSw: d.tpp ? d.tpp[2] : null, seifa: d.seifa || {}, vt: d.vt || null, vt2: d.vt2 || null, vt3: d.vt3 || null, vts: d.vts || null, h: past, demo: d.demo, lp: d.lp, lpx: 0, lpy: 0, change,
    hold: { n: win.n, ab: win.ab, pn: win.pn, fam: win.fam },
  };
}

// an island's polling places stand at their own spot on the map's plane, out
// past the mainland frame, and its inset box draws them too: isl marks which
function deriveBooths(B, m) {
  const n = B.id.length;
  const o = { n, d: Int16Array.from(B.d), id: B.id, ty: Uint8Array.from(B.ty), prem: B.prem, sub: B.sub, pc: B.pc, raw: B, isl: new Int8Array(n).fill(-1),
    name: new Array(n), x: new Float32Array(n).fill(NaN), y: new Float32Array(n).fill(NaN), votes: new Float32Array(n), formal: new Float32Array(n),
    infPct: new Float32Array(n).fill(NaN), tpp: new Float32Array(n).fill(NaN), tppSw: new Float32Array(n).fill(NaN), lead: new Array(n).fill(null), leadPct: new Float32Array(n).fill(NaN),
    fp: {}, flowAlp: {}, byDiv: m.divs.map(() => []) };
  for (const b of FAMS) { o.fp[b] = new Float32Array(n).fill(NaN); o.flowAlp[b] = new Float32Array(n).fill(NaN); }
  for (let j = 0; j < n; j++) {
    const D = m.divs[B.d[j]];
    o.byDiv[B.d[j]].push(j);
    o.name[j] = cleanBooth(B.n[j], D.n, B.ty[j]);
    const k = B.lat[j] == null ? -1 : m.isl.findIndex((s) => B.lon[j] >= s.near[0] && B.lon[j] <= s.near[2] && B.lat[j] >= s.near[1] && B.lat[j] <= s.near[3]);
    if (k >= 0) { o.isl[j] = k; m.isl[k].booths.push(j); }
    if (B.lat[j] != null) { const p = m.proj([B.lon[j], B.lat[j]]); if (p) { o.x[j] = p[0]; o.y[j] = p[1]; } }
    const v = B.v[j]; let formal = 0; for (const x of v) formal += x;
    o.formal[j] = formal; o.votes[j] = B.inf[j] == null ? NaN : formal + B.inf[j];
    if (B.inf[j] != null && o.votes[j]) o.infPct[j] = (100 * B.inf[j]) / o.votes[j];
    if (formal) { const acc = { alp: 0, lnp: 0, grn: 0, onp: 0, ind: 0, oth: 0 }; for (let k = 0; k < v.length; k++) acc[D.c[k].b] += v[k]; for (const b of FAMS) o.fp[b][j] = (100 * acc[b]) / formal; }
    const t = B.tpp[j]; if (t && t[0] + t[1]) { o.tpp[j] = (100 * t[0]) / (t[0] + t[1]); if (t[2] != null) o.tppSw[j] = t[2]; }
    const tc = B.tcp[j]; if (tc && tc[0] + tc[1]) { const a = tc[0] >= tc[1]; o.lead[j] = a ? D.A : D.B; o.leadPct[j] = (100 * Math.max(tc[0], tc[1])) / (tc[0] + tc[1]); }
    const fl = B.fl[j];
    if (fl && D.vs) for (const b of FAMS) { let toA = 0, tot = 0; for (const [ci, ta, tb] of fl) if (D.c[ci].b === b) { toA += D.alpSide === 0 ? ta : tb; tot += ta + tb; } if (tot >= 12) o.flowAlp[b][j] = (100 * toA) / tot; }
  }
  return o;
}

// the fallback for a res file with no booths dict — the same shape
// deriveBooths returns, empty
function emptyBooths(m) {
  const o = { n: 0, d: new Int16Array(0), id: [], ty: new Uint8Array(0), prem: [], sub: [], pc: [], raw: null, isl: new Int8Array(0),
    name: [], x: new Float32Array(0), y: new Float32Array(0), votes: new Float32Array(0), formal: new Float32Array(0),
    infPct: new Float32Array(0), tpp: new Float32Array(0), tppSw: new Float32Array(0), lead: [], leadPct: new Float32Array(0),
    fp: {}, flowAlp: {}, byDiv: m.divs.map(() => []) };
  for (const b of FAMS) { o.fp[b] = new Float32Array(0); o.flowAlp[b] = new Float32Array(0); }
  return o;
}

/* census shares pooled over a set of seats' vote-weighted populations, in
   percent: an area's (deriveAreas), or a filtered pool's (the story's scopeArea) */
function demoOf(m, idx) {
  let demo = null;
  const ds = idx.map((i) => m.divs[i].demo).filter((x) => x && x.p);
  if (ds.length) {
    demo = {};
    // a lane's null rows sit that lane's pool out, both sides of the line
    for (const k of DM) { const xs = ds.filter((x) => x[k] != null); demo[k] = xs.length ? (100 * sum(xs.map((x) => x.p * x[k]))) / sum(xs.map((x) => x.p)) : null; }
    // the age bands beside a65 and a2034, on the elections that carry them
    for (const k of AGE_CUT_VIEWS) { const xs = ds.filter((x) => x[AGE_KEY[k]] != null); if (xs.length) demo[AGE_KEY[k]] = (100 * sum(xs.map((x) => x.p * x[AGE_KEY[k]]))) / sum(xs.map((x) => x.p)); }
    // the birthplace countries pool the same way, per year-country
    if (m.cobKeys && m.cobKeys.length) {
      demo.cob = {};
      for (const k of m.cobKeys) { const xs = ds.filter((x) => x.cob && x.cob[k] != null); demo.cob[k] = xs.length ? (100 * sum(xs.map((x) => x.p * x.cob[k]))) / sum(xs.map((x) => x.p)) : null; }
    }
    // the Religion and Housing-tenure select pools, same vote-weighted way
    if (m.relKeys && m.relKeys.length) {
      demo.rel = {};
      for (const k of m.relKeys) { const xs = ds.filter((x) => x.rel && x.rel[k] != null); demo.rel[k] = xs.length ? (100 * sum(xs.map((x) => x.p * x.rel[k]))) / sum(xs.map((x) => x.p)) : null; }
    }
    if (m.tenKeys && m.tenKeys.length) {
      demo.ten = {};
      for (const k of m.tenKeys) { const xs = ds.filter((x) => x.ten && x.ten[k] != null); demo.ten[k] = xs.length ? (100 * sum(xs.map((x) => x.p * x.ten[k]))) / sum(xs.map((x) => x.p)) : null; }
    }
    if (m.ancKeys && m.ancKeys.length) {
      demo.anc = {};
      for (const k of m.ancKeys) { const xs = ds.filter((x) => x.anc && x.anc[k] != null); demo.anc[k] = xs.length ? (100 * sum(xs.map((x) => x.p * x.anc[k]))) / sum(xs.map((x) => x.p)) : null; }
    }
    // the Occupation classes pool, same vote-weighted way (2021-era frames)
    if (m.occKeys && m.occKeys.length) {
      demo.occ = {};
      for (const k of m.occKeys) { const xs = ds.filter((x) => x.occ && x.occ[k] != null); demo.occ[k] = xs.length ? (100 * sum(xs.map((x) => x.p * x.occ[k]))) / sum(xs.map((x) => x.p)) : null; }
    }
    // the Industry divisions pool, same vote-weighted way (era-everything)
    if (m.indKeys && m.indKeys.length) {
      demo.ind = {};
      for (const k of m.indKeys) { const xs = ds.filter((x) => x.ind && x.ind[k] != null); demo.ind[k] = xs.length ? (100 * sum(xs.map((x) => x.p * x.ind[k]))) / sum(xs.map((x) => x.p)) : null; }
    }
    // the Marital status select pools, the same vote-weighted way
    if (m.marKeys && m.marKeys.length) {
      demo.mar = {};
      for (const k of m.marKeys) { const xs = ds.filter((x) => x.mar && x.mar[k] != null); demo.mar[k] = xs.length ? (100 * sum(xs.map((x) => x.p * x.mar[k]))) / sum(xs.map((x) => x.p)) : null; }
    }
    // the arrival lanes pool their bands the same way — and the pooled
    // median interpolates OFF the pooled bands, never an average of
    // the seats' medians (the income/age-median property the lens
    // itself owns)
    if (m.arrKeys && m.arrKeys.length) {
      demo.arrv = {};
      for (const k of m.arrKeys) { const xs = ds.filter((x) => x.arrv && x.arrv[k] != null); demo.arrv[k] = xs.length ? (100 * sum(xs.map((x) => x.p * x.arrv[k]))) / sum(xs.map((x) => x.p)) : null; }
      demo.arrMed = arrMedian(demo.arrv, m.arrKeys);
      const a10 = ds.filter((x) => x.arr10 != null);
      demo.arr10 = a10.length ? (100 * sum(a10.map((x) => x.p * x.arr10))) / sum(a10.map((x) => x.p)) : null;
      const eP = ds.filter((x) => x.engpoor != null);
      demo.engpoor = eP.length ? (100 * sum(eP.map((x) => x.p * x.engpoor))) / sum(eP.map((x) => x.p)) : null;
    }
  }
  return demo;
}
function deriveAreas(res, m) {
  const out = {};
  for (const st of ["AUS", ...STATES]) {
    const a = res.agg[st];
    if (!a) continue;
    const fp = {}, fpSw = {};
    // the previous election's statewide tally rides along where one is stored
    const hasPrev = a.pprim != null && a.pformal != null;
    for (const b of FAMS) { fp[b] = (100 * a.prim[b]) / a.formal; fpSw[b] = hasPrev ? fp[b] - (100 * a.pprim[b]) / a.pformal : null; }
    const idx = m.divs.filter((d) => st === "AUS" || d.st === st).map((d) => d.i);
    // census shares pooled over the seats' vote-weighted populations, in percent (demoOf)
    const demo = demoOf(m, idx);
    // the lens-level exhausted share is counted off the divisions' own flow rows
    const exd = idx.map((i) => m.divs[i]).filter((d) => d.exhPct != null);
    const exhPct = exd.length ? (100 * sum(exd.map((d) => (d.exhPct / 100) * d.formal))) / sum(exd.map((d) => d.formal)) : null;
    // state frames store no ready swing; like the primary lane they carry the previous election's
    // two-party totals, so the change reads off those (stamp-agg-prev-tpp.mjs fills agg.ptpp)
    const t2 = (100 * a.tpp[0]) / (a.tpp[0] + a.tpp[1]);
    const tppSw = a.tpp[2] != null ? a.tpp[2] : a.ptpp && a.ptpp[0] + a.ptpp[1] ? t2 - (100 * a.ptpp[0]) / (a.ptpp[0] + a.ptpp[1]) : null;
    out[st] = { st, fp, fpSw, tpp: t2, tppSw, infPct: (100 * a.inf) / (a.inf + a.formal), exhPct, idx, formal: a.formal, demo };
  }
  return out;
}

// Handbook files retain the original coordinates. Apply D3 winding and
// linear-coordinate resampling only while drawing; the source is unchanged.
// The main viewport uses mainland parts; external islands have their insets.
// A seat's mainland polygons come back as flat [lon, lat, ...] rings, closing point
// kept: each edge cut into pieces of at most 0.05° (so the plane draws it straight in
// lon/lat, not as a great circle), each ring wound as d3 reads it (outer clockwise).
// The winding is read off the ring's planar area, which agrees with d3.geoArea on
// every Handbook ring and costs a three-hundredth of it (2026-11-01); a ring of next
// to no area still asks d3.geoArea, as every ring once did
const hbPairs = (r) => { const o = new Array(r.length >> 1); for (let i = 0; i < r.length; i += 2) o[i >> 1] = [r[i], r[i + 1]]; return o; };
function handbookRings(f) {
  const ps = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  return ps.filter(p => p[0].some(([x,y]) => x >= 112 && x <= 154.5 && y >= -44.5 && y <= -9)).map(p => p.map((ring, ri) => {
    const pieces = (a, b) => Math.max(1, Math.ceil(Math.hypot(b[0]-a[0], b[1]-a[1]) / .05));
    let n = 1;
    for (let i = 0; i < ring.length - 1; i++) n += pieces(ring[i], ring[i+1]);
    const r = new Float64Array(2 * n);
    let w = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i], b = ring[i+1], k = pieces(a, b);
      for (let j = 0; j < k; j++) { r[w++] = a[0]+(b[0]-a[0])*j/k; r[w++] = a[1]+(b[1]-a[1])*j/k; }
    }
    r[w++] = r[0]; r[w++] = r[1];
    let s2 = 0;
    for (let i = 0; i < r.length - 2; i += 2) s2 += r[i] * r[i+3] - r[i+2] * r[i+1];
    const inverted = Math.abs(s2) > 1e-6 ? s2 > 0 : d3.geoArea({type:"Polygon", coordinates:[hbPairs(r)]}) > 2*Math.PI;
    if (inverted === (ri === 0)) for (let i = 0, j = r.length - 2; i < j; i += 2, j -= 2) { const x = r[i], y = r[i+1]; r[i] = r[j]; r[i+1] = r[j+1]; r[j] = x; r[j+1] = y; }
    return r;
  }));
}
/* a frame's seats on the plane, each topology arc projected once (2026-11-01).
   d3.geoPath walked every arc four to six times - once for each seat on either
   side of it, again for the seats' bounds, again for each mesh - and the hi
   geometry's build was a ~1s long task that landed in the middle of the year
   morph. Here each arc goes through the projection's own stream once (its
   rotation, clip and adaptive resampling: the very points d3.geoPath draws, as
   test-map-geo-build checks against it), and a seat's rings, its bounds and the
   meshes are those arcs end to end. A generator, so warmHi can run it in slices
   between frames; buildGeo runs it straight through */
// /*@geo-core:begin*/
function arcProjector(topo, P) {
  const tr = topo.transform, kx = tr ? tr.scale[0] : 1, ky = tr ? tr.scale[1] : 1, dx = tr ? tr.translate[0] : 0, dy = tr ? tr.translate[1] : 0;
  let buf = [];
  const st = P.stream({ point(x, y) { buf.push(x, y); }, lineStart() {}, lineEnd() {}, polygonStart() {}, polygonEnd() {}, sphere() {} });
  const out = new Array(topo.arcs.length);
  const one = (i) => {
    const a = topo.arcs[i];
    buf = [];
    st.lineStart();
    if (tr) { let x = 0, y = 0; for (let k = 0; k < a.length; k++) { x += a[k][0]; y += a[k][1]; st.point(x * kx + dx, y * ky + dy); } }
    else for (let k = 0; k < a.length; k++) st.point(a[k][0], a[k][1]);
    st.lineEnd();
    return (out[i] = Float64Array.from(buf));
  };
  return { n: out.length, one, get: (i) => out[i] || one(i) };
}
// a run of arcs end to end into a path, as topojson joins them: each arc after the
// first drops the point it shares with the one before; a ring (close) also drops its
// last point, the first again, and closes instead, as d3's polygon stream does; bx,
// when given, takes the run's bounds [x0, y0, x1, y1]. A ring is drawn in a path of
// its own and added: Chrome's closePath costs the length of the whole path it closes
// in, so a seat of a thousand islands paid for itself a thousand times
function arcsTo(p0, run, A, close, bx) {
  const p = close ? new Path2D() : p0;
  let first = true;
  for (let r = 0; r < run.length; r++) {
    const ai = run[r], pts = A.get(ai < 0 ? ~ai : ai), n = pts.length >> 1, end = close && r === run.length - 1 ? n - 1 : n;
    for (let s = r ? 1 : 0; s < end; s++) {
      const k = ai < 0 ? n - 1 - s : s, x = pts[2 * k], y = pts[2 * k + 1];
      if (first) { p.moveTo(x, y); first = false; } else p.lineTo(x, y);
      if (bx) { if (x < bx[0]) bx[0] = x; if (x > bx[2]) bx[2] = x; if (y < bx[1]) bx[1] = y; if (y > bx[3]) bx[3] = y; }
    }
  }
  if (close && !first) { p.closePath(); p0.addPath(p); }
}
function* geoSteps(topo, m, P) {
  const o = topo.objects.divs, at = (g) => m.byName.get(g.properties.name);
  const A = arcProjector(topo, P);
  // every arc first, in runs (the slices' unit of work)
  for (let i = 0; i < A.n; i++) { A.get(i); if ((i & 255) === 255) yield; }
  const N = m.divs.length, paths = new Array(N), bb = new Array(N), geoms = new Array(N);
  let k = 0;
  for (const g of o.geometries) {
    const i = at(g);
    if (i == null) continue;
    const pg = g.type === "Polygon" ? [g.arcs] : g.type === "MultiPolygon" ? g.arcs : [];
    const p = new Path2D(), bx = [Infinity, Infinity, -Infinity, -Infinity];
    for (const poly of pg) for (const ring of poly) arcsTo(p, ring, A, true, bx);
    paths[i] = p; bb[i] = [[bx[0], bx[1]], [bx[2], bx[3]]]; geoms[i] = g;
    if ((++k & 31) === 0) yield;
  }
  const mk = (filter) => { const p = new Path2D(); for (const line of topojson.meshArcs(topo, o, filter).arcs) arcsTo(p, line, A, false); return p; };
  const meshDiv = mk((a, b) => a !== b && a.properties.st === b.properties.st); yield;
  const meshState = mk((a, b) => a !== b && a.properties.st !== b.properties.st); yield;
  const coast = mk((a, b) => a === b);
  // each seat's polygons on the plane, flat [x0, y0, x1, y1, ...] rings (the closing point
  // dropped), made when a change of election first morphs them (the year morph, app-2)
  const polyP = [];
  const ringXY = (r) => { const q = new Float64Array(2 * (r.length - 1)); for (let j = 0; j < r.length - 1; j++) { const c = P(r[j]); q[2 * j] = c[0]; q[2 * j + 1] = c[1]; } return q; };
  const polys = (i) => {
    if (polyP[i] || !geoms[i]) return polyP[i] || null;
    const gm = topojson.feature(topo, geoms[i]).geometry, cs = gm.type === "Polygon" ? [gm.coordinates] : gm.coordinates;
    return (polyP[i] = cs.map((pg) => ({ outer: ringXY(pg[0]), holes: pg.slice(1).map(ringXY) })));
  };
  // each seat's coast and its borders with other seats, apart, made when the
  // streets first need them (the streets' own sea draws the coast there)
  const coastP = [], edgeP = [];
  return {
    paths, bb, polys,
    // the topology itself and a geometry's seat, for the seats' waters (app-2)
    topo, at, proj: P,
    meshDiv, meshState, coast,
    coastOf: (i) => coastP[i] || (coastP[i] = mk((a, b) => a === b && at(a) === i)),
    edgeOf: (i) => edgeP[i] || (edgeP[i] = mk((a, b) => a !== b && (at(a) === i || at(b) === i))),
  };
}
// /*@geo-core:end*/
// the whole build at once (a frame's lo geometry, while its election loads)
function buildGeo(topo, m, P = m.proj) {
  const it = geoSteps(topo, m, P);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}
// the same build in slices of about a frame's spare time, never during a year morph
// or an election's wait (the hi geometry: warmHi)
async function buildGeoSliced(topo, m, P) {
  const it = geoSteps(topo, m, P), idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 400 }) : setTimeout(fn, 16));
  for (;;) {
    await new Promise((go) => { const w = () => (ymorph || ywait ? setTimeout(w, 120) : idle(go)); w(); });
    const t0 = performance.now();
    for (;;) { const r = it.next(); if (r.done) return r.value; if (performance.now() - t0 > 8) break; }
  }
}

/* the Handbook frame in slices (2026-10-31): decoding the lossless topo and
   building every seat's paths in one synchronous pass froze the tab for
   5–8s on throttled hardware. Two streamed passes instead — decode each seat
   and widen the mainland bbox (the projection's fit), then resample, wind,
   path and outline each one — yielding to the browser whenever a slice runs
   long, so the loading stamp and any year morph keep animating. The bounds
   come free off the path stream (a plane-min/max at emission, gen.bounds'
   exact result), and addPath of each seat's own path is the same outline the
   old full re-walks drew, without the re-walk */
async function buildHandbookGeo(topo, m) {
  const o = topo.objects.divs;
  let t0 = performance.now();
  const pause = async () => { await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); };
  const sliceDone = () => performance.now() - t0 > 32;
  // pass one: decode each seat and widen the mainland bbox — fitting its two
  // corners is fitting the whole filtered point cloud, streamed
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const feats = [];
  for (const g of o.geometries) {
    const f = topojson.feature(topo, g);
    const cs = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const pg of cs) for (const ring of pg) for (const [x, y] of ring) if (x >= 112 && x <= 154.5 && y >= -44.5 && y <= -9) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    feats.push(f);
    if (sliceDone()) await pause();
  }
  m.proj = d3.geoConicEqualArea().parallels([-18, -36]).rotate([-132, 0]).fitSize([1000, 880], { type: "MultiPoint", coordinates: [[x0, y0], [x1, y1]] });
  // pass two: each seat resampled-and-wound (handbookRings), then pathed: each ring
  // through the projection's own stream as a line, its closing point dropped and the
  // path closed, which is the polygon d3.geoPath draws without its clip's buffering
  // and spherical containment walk (test-map-geo-build compares the two); the bounds
  // are taken at emission
  const P = m.proj;
  const paths = new Array(m.divs.length), bb = new Array(m.divs.length), ringsByDiv = new Array(m.divs.length);
  const outline = new Path2D();
  let p = null, px = 0, py = 0, has = false, first = true, b0 = 0, b1 = 0, b2 = 0, b3 = 0;
  const st = P.stream({ point(x, y) {
    if (has) { if (first) { p.moveTo(px, py); first = false; } else p.lineTo(px, py); if (px < b0) b0 = px; if (px > b2) b2 = px; if (py < b1) b1 = py; if (py > b3) b3 = py; }
    px = x; py = y; has = true;
  }, lineStart() {}, lineEnd() {}, polygonStart() {}, polygonEnd() {}, sphere() {} });
  const pathAndBounds = (rings) => {
    p = new Path2D(); b0 = b1 = Infinity; b2 = b3 = -Infinity;
    const seat = p;
    for (const poly of rings) for (const r of poly) {
      // each ring in a path of its own, added (arcsTo: closePath's cost is its path's length)
      p = new Path2D(); has = false; first = true;
      st.lineStart();
      for (let k = 0; k < r.length; k += 2) st.point(r[k], r[k + 1]);
      st.lineEnd();
      if (!first) { p.closePath(); seat.addPath(p); }
    }
    p = seat;
    return [seat, [[b0, b1], [b2, b3]]];
  };
  for (const f of feats) {
    const i = m.byName.get(f.properties.name);
    const rings = handbookRings(f);
    const [q, b] = pathAndBounds(rings);
    outline.addPath(q);
    if (i != null) { ringsByDiv[i] = rings; paths[i] = q; bb[i] = b; }
    if (sliceDone()) await pause();
  }
  const mk = (g) => { const q = new Path2D(); d3.geoPath(P, q)(g); return q; };
  const polyP = [];
  const ringXY = (r) => { const o = new Float64Array(r.length - 2); for (let k = 0; k < r.length - 2; k += 2) { const c = P([r[k], r[k + 1]]); o[k] = c[0]; o[k + 1] = c[1]; } return o; };
  const polys = (i) => {
    if (polyP[i] || !ringsByDiv[i]) return polyP[i] || null;
    return (polyP[i] = ringsByDiv[i].map((pg) => ({ outer: ringXY(pg[0]), holes: pg.slice(1).map(ringXY) })));
  };
  const ringLines = (i) => ({ type: "MultiLineString", coordinates: ringsByDiv[i].flat().map(hbPairs) });
  const at = (g) => m.byName.get(g.properties.name);
  const coastP = [], edgeP = [];
  if (sliceDone()) await pause();
  return {
    paths, bb, polys, topo, at, proj: P,
    meshDiv: outline,
    meshState: mk(topojson.mesh(topo, o, (a, b) => a !== b && a.properties.st !== b.properties.st)),
    coast: outline,
    coastOf: (i) => coastP[i] || (coastP[i] = mk(ringLines(i))),
    edgeOf: (i) => edgeP[i] || (edgeP[i] = mk(ringLines(i))),
  };
}

/* the islands off the mainland frame (map/data/islands.json, from
   .build/map/islands_build.mjs): each one's coast as a path of its own,
   north up in local degrees (x by the cosine of its latitude), its seat in
   this election (owner: the seat its boundary holds it in, null where none
   does - Norfolk Island before 2016) and the seat its polling places count
   in (seat: the owner, else the places' own); and the same coast on the
   map's own plane (mpath, its bounds mbb), where the camera flies out to it */
let islandsP = null;
const loadIslands = () => islandsP || (islandsP = getJSON("/map/data/islands.json").catch(() => (islandsP = null)));
function buildIslands(data, m) {
  if (!data) return [];
  // the federal seat islands have no home in a state election's frame
  if (STATE_YEARS.has(m.year)) return [];
  const own = data.owner[m.year === "now" ? 2025 : m.year] || {};
  return data.islands.map((s) => {
    let lon0 = Infinity, lat0 = Infinity, lon1 = -Infinity, lat1 = -Infinity;
    for (const r of s.rings) for (const [x, y] of r) { lon0 = Math.min(lon0, x); lon1 = Math.max(lon1, x); lat0 = Math.min(lat0, y); lat1 = Math.max(lat1, y); }
    const cos = Math.cos((((lat0 + lat1) / 2) * Math.PI) / 180);
    const path = new Path2D();
    for (const r of s.rings) { r.forEach(([x, y], i) => (i ? path.lineTo : path.moveTo).call(path, (x - lon0) * cos, lat1 - y)); path.closePath(); }
    const mpath = new Path2D();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const r of s.rings) {
      r.forEach((ll, i) => { const [x, y] = m.proj(ll); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); (i ? mpath.lineTo : mpath.moveTo).call(mpath, x, y); });
      mpath.closePath();
    }
    const o = own[s.key] != null ? m.byName.get(own[s.key]) : null;
    // a polling place counts as the island's within a few km of its frame
    const near = [s.box[0] - 0.05, s.box[1] - 0.05, s.box[2] + 0.05, s.box[3] + 0.05];
    return { key: s.key, name: s.name, rings: s.rings, path, lon0, lat1, cos, w: (lon1 - lon0) * cos, h: lat1 - lat0, near, owner: o ?? null, seat: o ?? null, booths: [], mpath, mbb: [[x0, y0], [x1, y1]] };
  });
}

const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ");
function buildSearch(m) {
  const items = [];
  // a state election's frame holds no other states' areas (sa26: SA and AUS only)
  for (const st of STATES) { const a = m.areas[st]; if (!a) continue; items.push({ k: "state", st, t: STATE_TITLE[st], s: `${a.idx.length} seats`, h: norm(STATE_TITLE[st] + " " + st), rank: 0 }); }
  for (const d of m.divs) {
    items.push({ k: "div", i: d.i, t: d.n, s: `${STATE_SHORT[d.st]} · ${d.hold.n}, ${partyName(d.hold.ab, d.hold.pn)}`, h: norm(d.n), rank: 1 });
    items.push({ k: "mp", i: d.i, t: d.hold.n, s: `${isNowY(m.year) ? "Member" : "Elected"} for ${d.n}, ${partyName(d.hold.ab, d.hold.pn)}`, h: norm(d.hold.n), rank: 2 });
    for (const c of d.c) if (c !== d.win && c.v / d.formal > 0.06) items.push({ k: "cand", i: d.i, t: c.n, s: `Candidate in ${d.n}, ${partyName(c.ab, c.pn)}`, h: norm(c.n), rank: 3 });
  }
  const b = m.booth;
  for (let j = 0; j < b.n; j++) {
    const D = m.divs[b.d[j]];
    const where = [b.prem[j], b.sub[j] && b.sub[j] + (b.pc[j] ? " " + b.pc[j] : "")].filter(Boolean).join(", ");
    items.push({ k: "booth", j, t: b.name[j], s: `${D.n} · ${where || TYPE[b.ty[j]]}`, h: norm(b.name[j] + " " + (b.sub[j] || "") + " " + (b.pc[j] || "") + " " + (b.prem[j] || "")), rank: 4 });
  }
  return { items };
}

/* the "as it stands" overlay: each by-election replaces its district's
   general-election count, booth by booth, and the members' moves rewrite who
   holds the seat today (the federal Now's Farrer lane, generalised for the
   NSW Now's four by-elections — the overlay file's districts are entries,
   never a hardcoded seat) */
function applyNow(m, now) {
  for (const [name, by] of Object.entries(now.byelections || {})) {
    const fi = m.byName.get(name);
    if (fi == null) continue;
    // (its residents are the seat's, whoever it elects: the overlay's own copy can lack a census measure added since)
    const D = deriveDiv({ ...by.div, demo: m.res.divs[fi].demo || by.div.demo }, fi, m.year);
    D.inf = by.informal; D.infPct = (100 * by.informal) / (by.informal + by.formal); D.vt = null; D.vts = null; D.lp = m.divs[fi].lp; D.lpx = m.divs[fi].lpx; D.lpy = m.divs[fi].lpy;
    D.by = { date: by.date, event: by.event ?? by.nswEvent, formal: by.formal, informal: by.informal, turnout: by.turnout, enrolment: by.enrolment, prev: m.divs[fi] };
    D.change = { kind: "by", prev: m.divs[fi].h.filter((h) => !h[4]).pop() };
    m.divs[fi] = D;
    // the base count at each by-election place, by family, for the swings at
    // the same place
    const B0 = m.res.booths, D0 = m.res.divs[fi];
    const fams0 = D0.c.map((c) => c[3]);
    const prevFp = by.booths.prev.map((j) => {
      if (j == null) return null;
      const v = B0.v[j], tot = v.reduce((a, b) => a + b, 0), acc = { alp: 0, lnp: 0, grn: 0, onp: 0, ind: 0, oth: 0 };
      if (!tot) return null;
      v.forEach((x, k) => (acc[fams0[k]] += x));
      for (const f in acc) acc[f] = (100 * acc[f]) / tot;
      return acc;
    });
    const B = m.res.booths, keep = [], hadFp = B.prevFp || [];
    for (let j = 0; j < B.id.length; j++) if (B.d[j] !== fi) keep.push(j);
    const nb = {};
    for (const k of Object.keys(B)) nb[k] = keep.map((j) => B[k][j]);
    const BB = by.booths;
    for (let j = 0; j < BB.id.length; j++) for (const k of Object.keys(B)) nb[k].push(k === "d" ? fi : BB[k] ? BB[k][j] : null);
    // the earlier districts' prevFp ride through — a second by-election only
    // appends its own
    nb.prevFp = keep.map((j) => hadFp[j] == null ? null : hadFp[j]).concat(prevFp);
    m.res = { ...m.res, booths: nb };
  }
  // who sits for each changed seat today
  for (const [name, h] of Object.entries(now.holders)) {
    const i = m.byName.get(name);
    m.divs[i].hold = { n: h.n, ab: h.ab, pn: partyName(h.ab), fam: FAM(h.ab) };
  }
  m.changes = now.changes;
  // the Senate's own change list, read instead of House's where a head's
  // figures are the chamber's (the "Since the election" section, storyArea)
  m.senChanges = now.senChanges || null;
  m.asOf = now.asOf;
}

// the views with a filed seating plan (map/data/seats-<year>.json, from .build/map/seating.mjs,
// .build/map/sa_seating.mjs for the live sa26 chambers, .build/map/sa22_seating.mjs for sa22's,
// .build/map/vic_seating.mjs for vic22's; none is filed for New South Wales, so the nsw23 chambers fill their
// benches sorted). Tasmania's, the ACT's, and the NT's (.build/map/room_seating.mjs) are the Dawn page's only,
// whose chambers can seat them
const SEATED = new Set(["now", 2025, 2022, 2019, 2016, 2013, 2010, "sa26", "sa22", "vic22"]);
const SEATED_LC = new Set(["sa26", "vic22"]);
if (dawnOn()) { for (const y of ["tas25", "act24", "nt16", "nt20", "nt24"]) SEATED.add(y); SEATED_LC.add("tas25"); }
// the Speaker's district where the results files name none: each state's, as its
// Parliament first sat (Dan Cregan, 3 May 2022; Nat Cook, 5 May 2026; Greg Piper, 2 May 2023;
// Shelley Hancock, 3 May 2011; Jonathan O'Dea, 7 May 2019; Telmo Languiller, 23 December 2014;
// Colin Brooks, 7 March 2017; John Pesutto, 21 December 2026)
const SPEAKER_DIV = { sa22: "Kavel", sa26: "Hurtle Vale", sa18: "Hartley", nsw15: "South Coast", nsw19: "Davidson", nsw23: "Lake Macquarie", nswnow: "Lake Macquarie", vic14: "Tarneit", vic18: "Bundoora", vic22: "Bendigo West", vic26: "Hawthorn", qld17: "Mulgrave", qld20: "Mulgrave", qld24: "Condamine", qldnow: "Condamine", wa17: "Albany", wa21: "Midland", wa25: "Forrestfield", wanow: "Forrestfield", nt16: "Goyder", nt20: "Karama", nt24: "Araluen", tas14: "Denison", tas18: "Denison", tas21: "Lyons", tas24: "Bass", tas25: "Franklin", act16: "Brindabella", act20: "Brindabella", act24: "Brindabella" };
// the act frames' Speaker electorates all ride Brindabella by fact: Joy
// Burch qualified through act16's 9th-Assembly Speaker election on 8
// November 2016 and carried it past act20's opening as well; Mark Parton
// succeeded her at act24's November-2024 swearing-in — both their
// electorates sit in Brindabella.
async function loadYear(year, bg) {
  // switching back to an already-loaded year restores that year's projection:
  // sa26's frame fits South Australia, the federal years' the continent
  if (Y[year]) return Y[year].ready.then((mm) => { if (year === S.year) proj = mm.proj; return mm; });
  const m = { year, ready: null };
  Y[year] = m;
  m.ready = (async () => {
    const ry = nowRy(year);
    // the results without the polling places' census lanes (core-split.mjs), unless the
    // lens is reading them now or the page's warmup already asked for the full file
    const fullU = `/map/data/res-${ry}.json`, full = needPpl() || !!(window.__warm && window.__warm[fullU]);
    const [res, lo, now, seating, islands] = await Promise.all([full ? getJSON(fullU, bg) : getJSON(`/map/data/core-${ry}.json`, bg).catch(() => getJSON(fullU, bg)), getJSON(`/map/data/geo-${ry}-lo.json`, bg), isNowY(year) ? getJSON(`/map/data/${NOW_DATA[year]}`, bg) : null,
      SEATED.has(year) ? getJSON(`/map/data/seats-${year}.json`, bg).catch(() => null) : null, loadIslands()]);
    // built under its own m.proj, never the page's: `proj` is the year on screen's alone
    // (setYear hands it over). A load borrowing it, as this one did until 2026-11-05, moved
    // the towns, streets and sea under the year in view for as long as the load ran, seconds
    // for a Handbook year, and outward: a wider fit, so Perth west into the sea, Sydney east
    const fit = lo.handbook ? null : topojson.feature(lo, lo.objects.divs);
    if (!lo.handbook) m.proj = d3.geoConicEqualArea().parallels([-18, -36]).rotate([-132, 0]).fitSize([1000, 880], fit);
    m.res = res;
    // Hare-Clark frames' member total: five-to-five electorates elect
    // five-to-seven members each (tas14/18/21 → 25; tas24/25 + act16/20/24 → 35/25),
    // so chambers and majority lines scale to elected members, not the divisions count
    m.seatsN = res.divs && res.divs.some((d) => Array.isArray(d.c) && d.c.some((c) => c && c[6]))
      ? res.divs.reduce((a, d) => a + d.c.filter((c) => c && c[6]).length, 0)
      : null;
    m.pplLanes = res.pplLanes || null;
    m.ppl = !m.pplLanes; // the census lanes are here (a full file, or a frame with none)
    m.demoBasis = res.demoBasis || null;
    m.demoYear = res.demoYear || null;
    m.incomeCuts = res.incomeCuts || null;
    m.ageCuts = res.ageCuts || null;
    // the people-interp blend record rides the year on interpolated years
    // (2007–2019); the demo copy and income epoch texts branch on it
    m.demoInterp = res.demoInterp || null;
    // this year's birthplace-country menu (null where no census people
    // lane exists) and S.cob's positional spot in its B["cob"] rows
    m.cobKeys = res.cobKeys || null;
    m.cobPos = m.cobKeys ? Object.fromEntries(m.cobKeys.map((k, i) => [k, i])) : null;
    // the Religion and Housing-tenure select menus, same positional idiom
    m.relKeys = res.relKeys || null;
    m.relPos = m.relKeys ? Object.fromEntries(m.relKeys.map((k, i) => [k, i])) : null;
    m.tenKeys = res.tenKeys || null;
    m.tenPos = m.tenKeys ? Object.fromEntries(m.tenKeys.map((k, i) => [k, i])) : null;
    // the Ancestry menu + per-option positional map (2026-10-31 lanes arc)
    m.ancKeys = res.ancKeys || null;
    m.ancPos = m.ancKeys ? Object.fromEntries(m.ancKeys.map((k, i) => [k, i])) : null;
    // the Occupation-classes menu (2026-11-11 Oesch-class arc; published by
    // the 2021-census-era frames alone — a frame without occKeys never
    // gets the menu entry, and every consumer clamps on the key list)
    m.occKeys = res.occKeys || null;
    m.occPos = m.occKeys ? Object.fromEntries(m.occKeys.map((k, i) => [k, i])) : null;
    // the Industry picker's nineteen ANZSIC-2006 divisions (2026-11-11
    // arc) — indKeys rides the GCP-era stores' own list; the 2001-print
    // stores publish their seventeen under the same slot, so the menu
    // entry reads whichever list the frame packs (era-gap keys stay off)
    m.indKeys = res.indKeys || null;
    m.indPos = m.indKeys ? Object.fromEntries(m.indKeys.map((k, i) => [k, i])) : null;
    // the Immigration arc's arrival-band and proficiency keys (2026-11-12):
    // the frame print's own grid — the menu's modes vanish when the era
    // never printed the lanes (the '91-side frames; states till their
    // own arc lands)
    m.arrKeys = res.arrKeys || null;
    m.arrPos = m.arrKeys ? Object.fromEntries(m.arrKeys.map((k, i) => [k, i])) : null;
    m.profKeys = res.profKeys || null;
    // the Marital status menu + per-option positional map (2026-11-11)
    m.marKeys = res.marKeys || null;
    m.marPos = m.marKeys ? Object.fromEntries(m.marKeys.map((k, i) => [k, i])) : null;
    // (an option no seat has a figure for - Hindu before the 2001 election, public housing in 1998 - stays off
    // its menu; the positions above still read the whole list)
    for (const [ks, lane] of [["cobKeys", "cob"], ["relKeys", "rel"], ["tenKeys", "ten"], ["ancKeys", "anc"], ["occKeys", "occ"], ["indKeys", "ind"], ["marKeys", "mar"]])
      if (m[ks]) m[ks] = m[ks].filter((k) => (res.divs || []).some((d) => d.demo && d.demo[lane] && d.demo[lane][k] != null));
    // lane-presence gates: a People lane that carries no figures anywhere
    // this year stays out of its menus and copy (the homeless lane's
    // census floor is the 2011 edition onward — the 2013 election on /
    // 2016-census state frames — and three-or-more-children stands out
    // the 2001 election alone: the 2001 BCP printed no children table;
    // the older census-era floors are ancestry 2001 and schooling
    // 2006, the JTW/citizenship lanes carry the 1991 census, and the
    // income lanes begin on 1991 household-basis prints with the GCP-
    // era adult-basis prints from 2001 — the menu omits whatever the
    // era never printed, confirmed positively null across the year)
    {
      const divs = res.divs || [];
      const any = (k) => divs.some((d) => d.demo && d.demo[k] != null);
      m.hasLane = Object.fromEntries(DM.map((k) => [k, k === "loinc" || k === "hiinc" || k === "hiqinc" ? hasInc({ incomeCuts: res.incomeCuts }) : any(k)]));
      m.hasLane[LENS_INC] = m.hasLane.loinc;
      m.hasLane[LENS_EDU] = m.hasLane.uni;
      m.hasLane[LENS_FAM] = m.hasLane.u15;
      m.hasLane[LENS_IMM] = m.hasLane.lang;
      // the immigration arrival+proficiency modes gate on the frame's
      // arrKeys/profKeys records (never implied from another lane)
      // (2004's and 2007's census puts everyone here before 1991 together, so a median falls in a dated band in 8 seats of 150: not a measure of those elections)
      m.hasLane.arrmed = !!(m.arrKeys && m.arrKeys.length) && divs.filter((d) => d.demo && d.demo.arrMed != null).length * 2 >= divs.length;
      m.hasLane.arr10 = !!(m.arrKeys && m.arrKeys.length) && divs.some((d) => d.demo && d.demo.arr10 != null);
      m.hasLane.engpoor = divs.some((d) => d.demo && d.demo.engpoor != null);
      // the Advantage indexes joined with their era print only: IRSAD
      // debuts at the 2001-census SEIFA issue (its name, the four-index
      // suite); the '90s frames carry IRSD/IER/IEO alone, so their menu
      // omits the index the era never scored
      m.hasIx = Object.fromEntries(IX.map((k) => [k, divs.some((d) => d.seifa && d.seifa[k] && d.seifa[k].dec != null)]));
    }
    m.date = res.date;
    const y0 = FRAME_YEAR[year] ?? year, seen = res.divs.some((d) => d.h.some((h) => h[0] < y0 && !h[4]));
    m.divs = res.divs.map((d, i) => deriveDiv(d, i, year, seen));
    m.byName = new Map(m.divs.map((d) => [d.n, d.i]));
    if (now) applyNow(m, now);
    m.speaker = m.byName.get(res.speaker ?? SPEAKER_DIV[year]);
    m.seating = seating;
    m.gov = GOV[year];
    m.geo = lo.handbook ? await buildHandbookGeo(lo, m) : buildGeo(lo, m);
    m.isl = buildIslands(islands, m);
    // the booths the year in view actually held — for an "as it stands"
    // frame that's the overlay-corrected lanes in m.res, never the raw
    // event's lanes the frame's base election fetched
    m.booth = m.res.booths ? deriveBooths(m.res.booths, m) : emptyBooths(m);
    for (const s of m.isl) if (s.seat == null && s.booths.length) s.seat = m.booth.d[s.booths[0]];
    m.areas = deriveAreas(res, m);
    // the Handbook years' projection is only built inside their geometry
    // pass (a direct boot on a Handbook year arrives with proj === null);
    // projecting the label points has to wait for it
    for (const d of m.divs) { const p = m.proj(d.lp); d.lpx = p[0]; d.lpy = p[1]; }
    // the national household median joins the AUS pool: medians never
    // pool, so deriveAreas leaves it off, but the incomeCuts record the
    // build stamps carries the year's own national figure
    if (m.incomeCuts && m.incomeCuts.medWeekly != null && m.areas.AUS.demo)
      m.areas.AUS.demo.medIncWeekly = m.incomeCuts.medWeekly;
    // the national median age likewise, beside the incomeCut one
    if (m.ageCuts && m.ageCuts.medAge != null && m.areas.AUS.demo)
      m.areas.AUS.demo.ageMed = m.ageCuts.medAge;
    m.search = buildSearch(m);
    if (year === S.year) proj = m.proj;
    // the hi detail comes up only for a frame the reader actually visits (warmHi):
    // preloading paths +15 frames and building all their hi Path2Ds was the 2026-10
    // long-task storm. The Handbook years are lossless at both levels: no hi download
    if (lo.handbook) m.geoHi = m.geo;
    return m;
  })();
  // (a load that failed isn't kept: the next try asks again)
  m.ready.catch(() => { if (Y[year] === m) delete Y[year]; });
  return m.ready;
}
/* the polling places' census lanes (core-split.mjs): a frame loads its results
   without them, and the full file comes the first time they're wanted - the Census
   lens's People measures (needPpl) or an opened polling place's neighbourhood -
   its lanes merged into the frame's booths by index (the same file, the same order) */
const needPpl = () => S.lens === "seifa" && isDemo();
function loadPpl(y) {
  const m = Y[y];
  if (!m || !m.divs || m.ppl) return Promise.resolve(m);
  return (m.pplP ??= getJSON(`/map/data/res-${nowRy(y)}.json`).then((full) => {
    const B = m.booth.raw, F = full.booths;
    if (B && F && F.id.length === B.id.length) for (const k of m.pplLanes) if (F[k]) B[k] = F[k];
    m.ppl = true;
    return m;
  }).catch((e) => { m.pplP = null; m.pplBad = Date.now(); throw e; }));
}
// the frame in view's lanes, then everything that reads them drawn again (the seats
// never wait: their census figures ride the core file; the places' fill in)
function pplThen(m) {
  // (a card redrawn because they failed mustn't ask again at once)
  if (!m || m.ppl || m.pplP || Date.now() - (m.pplBad || 0) < 15000) return;
  loadPpl(m.year).then(() => { if (M() !== m) return; recolor(false); renderLegend(); renderStory(true); if (S.view === "list") renderList(true); }).catch(() => { if (M() === m && dawnOn() && S.sel.level === "booth") renderStory(true); });
}
/* a frame's hi geometry, fetched the first time it's shown and built in slices
   once it lands and any year morph or election wait is over (buildGeoSliced),
   so it interrupts nothing interactive (built whole, it was a ~1s long task in
   the middle of every first visit's morph).
   geoOf (app-2) draws lo at any zoom until it lands, so a miss just keeps the
   lo edges a little longer — the same shape boot already tolerates */
function warmHi(y) {
  const m = Y[y];
  if (!m || !m.divs || m.geoHi || m._hiP) return m && m._hiP;
  // the hi detail can land after the reader has moved to another year — its paths
  // are baked under this year's own projection, whatever the live one is by then
  const ry = nowRy(y);
  m._hiP = getJSON(`/map/data/geo-${ry}-hi.json`)
    .then((hi) => buildGeoSliced(hi, m, m.proj))
    .then((g) => { m.geoHi = g; schedule(); })
    .catch(() => { m._hiP = null; });
  return m._hiP;
}
/* the frame cache, weighted and capped: a Handbook year's lossless geometry holds
   ~140MB against a normal year's ~15MB, so it counts quadruple. Frames the reader
   never viewed (the preload's speculative fills) fall first, the current frame
   never falls; a year morph keeps its own references alive past an eviction, so
   deleting Y[y] here can never hurt the transition in flight */
const FRAME_CAP = 12, FRAME_W = (y) => (HANDBOOK_YEARS.has(y) ? 4 : 1);
const frameLoad = () => Object.keys(Y).reduce((w, k) => w + (Y[k].divs ? FRAME_W(yearOf(k)) : 0), 0);
// a frame stays while it's the one in view; walks past the cap drop the
// least-recently-viewed ones, never-viewed preload fills first
function evictFrames() {
  const ks = Object.keys(Y).filter((k) => Y[k].divs);
  let load = ks.reduce((w, k) => w + FRAME_W(yearOf(k)), 0);
  while (load > FRAME_CAP) {
    const cand = ks.filter((k) => String(S.year) !== String(yearOf(k)));
    if (!cand.length) break;
    cand.sort((a, b) => (Y[a].viewedAt || 0) - (Y[b].viewedAt || 0));
    const k = cand[0];
    load -= FRAME_W(yearOf(k));
    delete Y[k];
    ks.splice(ks.indexOf(k), 1);
  }
}
const M = () => (Y[S.year] && Y[S.year].divs ? Y[S.year] : null);
// "the previous election" is defined only within the federal chain — a state stop's
// predecessor is its own older state election, stored on its frame (res.prev), never
// the federal year its index sits beside
const prevYearOf = (y) => (y === "now" ? 2025 : STATE_YEARS.has(y) ? null : y === 2004 ? 2001 : YEARS_FED[YEARS_FED.indexOf(y) - 1] || null);
