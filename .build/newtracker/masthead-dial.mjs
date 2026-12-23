/* masthead-dial.mjs: the dial in the header of the outlying pages. Its needle is the two-party contest the site
   leads with, and its bars are the primary votes. build.mjs writes the drawing (assets/masthead-dial.svg), and
   the figures that assets/site-shell.js draws it from (assets/auspol-now.json).

   grab(name) reads one table of the dataset. */
function oklchRgb(L, C, Hdeg) {
  const h = (Hdeg * Math.PI) / 180, a = C * Math.cos(h), b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ ** 3, m = m_ ** 3, sp = s_ ** 3;
  const lin = [ 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * sp,
               -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * sp,
               -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * sp];
  return lin.map((c) => {
    c = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    return Math.max(0, Math.min(1, c)) * 255;
  });
}
const rgbHex = (a) => "#" + a.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");
function oklchHex(L, C, Hdeg) { return rgbHex(oklchRgb(L, C, Hdeg)); }

const PARTY_HEX = {
  alp: oklchHex(0.55, 0.150, 27), lnp: oklchHex(0.50, 0.095, 250),
  grn: oklchHex(0.60, 0.120, 150), onp: oklchHex(0.66, 0.130, 58),
};

export function mastheadDial(grab) {
  const L = grab("latest"), S = grab("synthLatest"), alt = grab("altLatest");

  // --- graduations: latest primary aggregate, tallest first (as on the page) ---
  const lp = L.primary;
  const glyph = ["alp", "lnp", "grn", "onp"].map((id) => ({ id, v: lp[id] }))
    .sort((a, b) => b.v - a.v);
  const vs = glyph.map((p) => p.v), gmin = Math.min(...vs), gmax = Math.max(...vs);
  const MIN_H = 5, MAX_H = 10.5;
  glyph.forEach((p) => { p.h = gmax === gmin ? MAX_H : MIN_H + ((p.v - gmin) / (gmax - gmin)) * (MAX_H - MIN_H); });

  /* --- needle: 2PP against Labor's rival, AS THE MASTHEAD RULES IT ---
     The rival is gen-data's rivalLead - the margin-gated ruling over the
     implied series (2PP first, first preferences on a tie) that decides
     which contest the hero leads with - and the margin
     is read on the same basis the hero prints: implied (synthLatest / onImp)
     where it exists, the published pair otherwise. This used to pick
     whichever challenger had the larger PUBLISHED 2PP share, with no
     deadband: on 2026-09-21 that still said Coalition (48.0 v 46.4) while
     the page, on the implied basis, had already moved to One Nation, so the
     tab icon argued with the masthead beside it. */
  const rival = L.rivalLead === "alp_on" && (L.onImp?.a != null || alt?.alp_on?.a != null) ? "onp" : "lnp";
  const top = rival === "onp"
    ? (L.onImp?.a != null ? { id: "onp", lab: L.onImp.a, opp: L.onImp.b } : { id: "onp", lab: alt.alp_on.a, opp: alt.alp_on.b })
    : (S && S.alp != null ? { id: "lnp", lab: S.alp, opp: S.lnp } : { id: "lnp", lab: L.alp2pp, opp: L.lnp2pp });
  const margin = top.lab - top.opp;
  const needleDeg = -Math.max(-1, Math.min(1, margin / 12)) * 34;

  // --- geometry, identical to the masthead ---
  const GC = { cx: 22, cy: 24.5, r: 12 }, BAR_ANGLES = [-54, -18, 18, 54];
  const polar = (deg, r) => ({
    x: +(GC.cx + Math.sin((deg * Math.PI) / 180) * r).toFixed(2),
    y: +(GC.cy - Math.cos((deg * Math.PI) / 180) * r).toFixed(2),
  });
  const arc = (d1, d2) => {
    const a = polar(d1, GC.r), b = polar(d2, GC.r);
    return `M ${a.x} ${a.y} A ${GC.r} ${GC.r} 0 0 1 ${b.x} ${b.y}`;
  };

  /* --- the same instrument again at masthead weight, for the satellites ---
     /assets/masthead-dial.svg is the no-JS stand-in their lockup shows; the
     spec below (written into auspol-now.json) is what site-shell.js draws
     their live inline dial from – strokes as var()s off the same geometry,
     so a satellite's glyph IS the masthead's, not a copy of it. */
  const SETTLE_H = (MIN_H + MAX_H) / 2;
  const mBars = glyph.map((p, i) => {
    const a = BAR_ANGLES[i], s = polar(a, GC.r + 2), e = polar(a, GC.r + 2 + MAX_H);
    return { id: p.id, x1: s.x, y1: s.y, x2: e.x, y2: e.y, h: +p.h.toFixed(2) };
  });
  const mArcL = arc(-90, 0), mArcR = arc(0, 90);
  const leader = margin >= 0 ? "alp" : top.id;
  const mastheadSpec = { vp: "0.58 0.07 38.39 26.73", cx: GC.cx, cy: GC.cy,
                         arcL: mArcL, arcR: mArcR, right: top.id, leader,
                         settle: SETTLE_H, max: MAX_H, nd: +needleDeg.toFixed(2), bars: mBars };
  const INK3 = oklchHex(0.52, 0.010, 58);
  const mastheadSvg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${mastheadSpec.vp}'>`
    + `<path d='${mArcL}' fill='none' stroke='${PARTY_HEX.alp}' stroke-width='1.4' opacity='0.5'/>`
    + `<path d='${mArcR}' fill='none' stroke='${PARTY_HEX[top.id]}' stroke-width='1.4' opacity='0.5'/>`
    + mBars.map((b) => `<line x1='${b.x1}' y1='${b.y1}' x2='${b.x2}' y2='${b.y2}' stroke='${PARTY_HEX[b.id]}' stroke-width='3.4' stroke-linecap='butt' stroke-dasharray='${b.h} ${MAX_H}'/>`).join("")
    + `<g transform='translate(${GC.cx}, ${GC.cy})'><g transform='rotate(${mastheadSpec.nd})'>`
    + `<line x1='0' y1='0' x2='0' y2='-8.6' stroke='${PARTY_HEX[leader]}' stroke-width='1.7' stroke-linecap='round'/>`
    + `<circle cx='0' cy='-8.6' r='1.9' fill='${PARTY_HEX[leader]}'/></g></g>`
    + `<circle cx='${GC.cx}' cy='${GC.cy}' r='1.7' fill='${INK3}'/></svg>`;

  return {
           note: `${glyph.map((p) => p.id + " " + p.v.toFixed(1)).join(", ")} · needle ${needleDeg.toFixed(1)}deg vs ${top.id}`,
           masthead: { spec: mastheadSpec, svg: mastheadSvg },
           // the dial's contest and figures: the satellites' header docks the same pair
           score: { rival: top.id, a: +top.lab.toFixed(1), b: +top.opp.toFixed(1), basis: (rival === "onp" ? L.onImp?.a != null : S && S.alp != null) ? "imp" : "resp" } };
}
