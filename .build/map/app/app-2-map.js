/* =============================== lens values =============================== */
// the colour a seat wears: in "Now" the Winner lens reads who holds the seat today
function divValue(m, i) {
  const d = m.divs[i];
  switch (S.lens) {
    case "winner": return holdFam(d.hold);
    case "tpp": return S.tppMode === "swing" ? nn(d.tppSw) : axisNow(m) !== "AC" ? axisSeat(m, i) : nn(d.tpp);
    case "fp": return dawnOn() && !(d.fp[S.party] > 0) ? null : S.fpMode === "change" ? fpChange(m, d, S.party) : d.fp[S.party]; // (no candidate is not a share of nought)
    case "senate": return senDivValue(m, d);
    case "senpref": return spDivValue(m, d);
    case "flow": return flowSeat(d) ? nn(d.flowAlp[S.from]) : null;
    case "informal": return infModeOf(m) === "exhaust" ? nn(d.exhPct) : nn(d.infPct);
    case "cls": return d.cls || null;
    case "seifa": {
      if (!isDemo()) return nn(d.seifa[S.index] && d.seifa[S.index].dec);
      // the income median prices divisions in dollars (no % scaling) —
      // the pinned share idiom below stays backed by every other lane
      if (incMed()) { const v = d.demo && d.demo.medIncWeekly; return v == null ? null : v; }
      // the median age prices divisions in years on the same doctrine
      if (ageMed()) { const v = d.demo && d.demo.ageMed; return v == null ? null : v; }
      // the median arrival year prices divisions in years beside them
      if (arrMed()) { const v = d.demo && d.demo.arrMed; return v == null ? null : v; }
      const v = demoShare(d); return v == null ? null : 100 * v;
    }
  }
  return null;
}
// a party's primary-vote change on the previous election in the same seat
// (the AEC's candidate swing columns, summed by family; null where the family
// didn't stand last time and doesn't now)
function fpChange(m, d, fam) {
  if (d.by) { // the by-election against the seat's 2025 count
    const p = d.by.prev; return d.fp[fam] - p.fp[fam];
  }
  let s = 0, any = false;
  // (a state's figures aren't on file for every candidate: a sum of some of them is no change of the party's)
  if (dawnOn() && STATE_YEARS.has(m.year) && d.c.some((c) => c.b === fam && c.sw == null)) return null;
  for (const c of d.c) if (c.b === fam && c.sw != null) { s += c.sw; any = true; }
  return any ? s : null;
}
function boothValue(m, j) {
  const b = m.booth;
  switch (S.lens) {
    case "winner": return b.lead[j] ? b.lead[j].fam : null;
    case "tpp": return S.tppMode === "swing" ? nn(b.tppSw[j]) : axisNow(m) !== "AC" ? axisBooth(m, j) : nn(b.tpp[j]);
    case "fp": {
      if (dawnOn() && !(m.divs[b.d[j]].fp[S.party] > 0)) return null;
      if (S.fpMode !== "change") return nn(b.fp[S.party][j]);
      const pf = b.raw.prevFp ? b.raw.prevFp[j] : null;
      if (!pf) return null;
      const v = b.fp[S.party][j];
      return Number.isNaN(v) ? null : v - pf[S.party];
    }
    case "flow": return flowSeat(m.divs[b.d[j]]) ? nn(b.flowAlp[S.from][j]) : null;
    case "senate": return senBoothValue(m, j);
    case "senpref": return spBoothValue(m, j);
    case "informal": return infModeOf(m) === "exhaust" ? nn(m.divs[b.d[j]].exhPct) : nn(b.infPct[j]);
    case "cls": return m.divs[b.d[j]].cls || null;
    case "seifa": {
      // the income median reads its own dollar lane, never a share cell
      if (incMed()) { const v = b.raw.medinc ? b.raw.medinc[j] : null; return v == null ? null : v; }
      // the median age reads its own year-lane, likewise never a share
      if (ageMed()) { const v = b.raw.ageMed ? b.raw.ageMed[j] : null; return v == null ? null : v; }
      // the immigration arrival arc is division-level today — no booth lanes
      if (arrMed() || S.immMode === "arr10" || S.immMode === "engpoor") return null;
      if (isDemo()) { const v = demoBoothShare(b.raw, j, selPos(m)); return v == null ? null : 100 * v; }
      const arr = seifaBasis(m) === "voters" ? b.raw.vdec[j] : b.raw.dec[j]; return arr ? nn(arr[IX.indexOf(S.index)]) : null;
    }
  }
  return null;
}
const dIdx = (u) => Math.round(clamp(u, -1, 1) * 100) + 100;
function colorOf(v) {
  if (v == null) return null;
  switch (S.lens) {
    case "winner": return TH.party[v];
    case "tpp": return S.tppMode === "swing" ? RAMP.div[dIdx(-v / 10)] : axisNow(M()) !== "AC" ? axisRamp()[dIdx((50 - v) / axisSpan())] : RAMP.div[dIdx((50 - v) / 20)];
    case "fp": return S.fpMode === "change"
      ? (v >= 0 ? RAMP.gain[S.party][Math.round(clamp(v / 15, 0, 1) * 100)] : RAMP.loss[Math.round(clamp(-v / 15, 0, 1) * 100)])
      : RAMP.fp[S.party][Math.round(clamp(v / FPMAX[S.party], 0, 1) * 100)];
    case "flow": return (S.vs === "onp" ? RAMP.divOn : RAMP.div)[dIdx((50 - v) / 40)];
    case "senpref": return spRamp()[dIdx((50 - v) / 40)];
    // the Senate gap reads as a change does: the party's own ramp above zero, the warm grey of losses below
    case "senate": return senGap()
      ? (v >= 0 ? RAMP.gain[S.party][Math.round(clamp(v / 10, 0, 1) * 100)] : RAMP.loss[Math.round(clamp(-v / 10, 0, 1) * 100)])
      : RAMP.fp[S.party][Math.round(clamp(v / FPMAX[S.party], 0, 1) * 100)];
    case "informal": return RAMP.inf[Math.round(clamp(v / infHi(), 0, 1) * 100)];
    case "cls": { const k = CLS.indexOf(v); return k < 0 ? null : TH.cls[k]; }
    case "seifa": {
      if (!isDemo()) return RAMP.seifa[Math.round(((v - 1) / 9) * 100)];
      const [lo, hi] = demoRange(); return demoRamp()[Math.round(clamp((v - lo) / (hi - lo), 0, 1) * 100)];
    }
  }
  return null;
}
const lensNumeric = () => !(S.lens === "winner" || S.lens === "cls");

/* =============================== colours per year =============================== */
let fade = null, fadeT = 1;
function recolor(animate) {
  if (dawnOn()) dmFit(M()); // (a reading this election can't show gives way first: app-9f-dawn-words.js)
  if (needPpl()) pplThen(M()); // the polling places' census lanes, the first time a People measure is shown
  for (const m of [...Object.values(Y), ...Object.values(SENY)]) {
    if (!m || !m.divs) continue;
    if (animate && m.divCol && !reduceMotion) { m.prevDivCol = m.divCol; m.prevBoothCol = m.boothCol; }
    else { m.prevDivCol = null; m.prevBoothCol = null; }
    if (m.house === "senate") { m.divCol = m.divs.map((d) => senateColor(m, d)); continue; }
    m.divCol = m.divs.map((d) => colorOf(divValue(m, d.i)));
    const bc = new Array(m.booth.n);
    for (let j = 0; j < m.booth.n; j++) bc[j] = colorOf(boothValue(m, j));
    m.boothCol = bc;
  }
  fade = animate && !reduceMotion ? { t0: performance.now(), dur: 360 } : null;
  schedule();
}
const fillDiv = (m, i) => (fade && m.prevDivCol ? mixC(m.prevDivCol[i], m.divCol[i], fadeT) : m.divCol[i]);
const fillBooth = (m, j) => (fade && m.prevBoothCol ? mixC(m.prevBoothCol[j], m.boothCol[j], fadeT) : m.boothCol[j]);

/* =============================== the stage =============================== */
const canvas = $("#cv"), ctx = canvas.getContext("2d");
const hitCtx = document.createElement("canvas").getContext("2d");
let Wpx = 0, Hpx = 0, dpr = 1, T = d3.zoomIdentity, HOME = d3.zoomIdentity;
// touch: a touch scroll belongs to the page where the map can't take it — on
// the chamber always, and on the map while it sits at the whole-country fit.
// Only a zoomed-in map claims finger gestures (pinch, pan) from the page.
function updateTouch() {
  const ta = S.view === "map" && T.k > HOME.k * 1.001 && !dmDotMap() ? "none" : "pan-y"; // (the Dawn page's maps of members keep the frame they're given)
  if (canvas.style.touchAction !== ta) canvas.style.touchAction = ta;
}
const zoom = d3.zoom().scaleExtent([0.5, 2600]).clickDistance(6)
  // the wheel is ours (pan on a trackpad, zoom on a mouse wheel or a pinch).
  // At the whole-country fit d3 sits touch out entirely — its preventDefault
  // on touchmove would steal the page scroll it can't use; pinch-in from
  // there is the small handler below
  .filter((e) => S.view === "map" && !dmDotMap() && e.type !== "wheel" && !e.button && !(e.type === "dblclick")
    && !(e.type === "touchstart" && T.k <= HOME.k * 1.001))
  .on("start", (e) => {
    // a real grab (mouse, touch) ends any running zoom ease or glide; their own
    // programmatic transforms arrive sourceEvent-less and pass through
    if (!e.sourceEvent) return;
    glideCancel();
    if (e.sourceEvent.type === "mousedown") canvas.classList.add("grabbing");
  })
  .on("zoom", (e) => { T = e.transform; schedule(); updateHint(); legendIfChanged(); updateTouch(); })
  .on("end", () => { canvas.classList.remove("grabbing"); homeFromIsland(); });
d3.select(canvas).call(zoom).on("dblclick.zoom", null);
updateTouch();

let hatchCanvas = null;
function hatch() {
  const s = Math.round(7 * dpr);
  if (!hatchCanvas || hatchCanvas._th !== TH || hatchCanvas._dpr !== dpr) {
    hatchCanvas = document.createElement("canvas"); hatchCanvas.width = hatchCanvas.height = s; hatchCanvas._th = TH; hatchCanvas._dpr = dpr;
    const g = hatchCanvas.getContext("2d");
    g.fillStyle = css(TH.nodata); g.fillRect(0, 0, s, s);
    g.strokeStyle = css(TH.hatch); g.lineWidth = Math.max(1, dpr * 0.9);
    g.beginPath(); for (const o of [-s, 0, s]) { g.moveTo(o, s); g.lineTo(o + s, 0); } g.stroke();
  }
  return ctx.createPattern(hatchCanvas, "repeat");
}

function viewBox() { return [-T.x / T.k, -T.y / T.k, (Wpx - T.x) / T.k, (Hpx - T.y) / T.k]; }
const geoOf = (m) => (T.k > K_HI && m.geoHi ? m.geoHi : m.geo);
const selDiv = () => (S.sel.level === "div" || S.sel.level === "booth" ? S.sel.div : null);

// Where booths are on screen they carry the colour, so the areas behind them
// fade to a quiet tint: everywhere once every booth shows (city zoom), and
// the opened seat as soon as it is chosen.
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
let quietSince = 0, needFrame = false;
const quietAll = () => (drawOf(M()) === "surface" || drawOf(M()) === "areas" ? 0 : 0.72 * smooth(K_ALL * 0.75, K_ALL * 1.15, T.k));
function quietness(i, now) {
  const all = quietAll();
  if (i === selDiv()) return Math.max(all, 0.72 * clamp((now - quietSince) / 450, 0, 1));
  return all;
}
// streetA: how strongly the streets show between the fills and the borders
// (only for the year in view; the frame passes it once per paint)
//
// From street zoom Esri's coast is the map's only one (prepStreets, laySea):
// the AEC's is coarse, 10-40m off Esri's along most shores and hundreds of
// metres where it rounds an islet away, and it leaves out whole rocks Esri
// draws (the Hogan and Kent Groups'). So under the fills each seat claims the
// land nearest its own coast - its waters, below - and the sea mask cuts them
// back to Esri's land: every bit of land Esri draws takes the colour of the
// seat whose coast lies nearest it. Esri's coast takes over from the AEC's as
// the zoom passes the streets' first stretch (seaA), tile by tile as their
// seas arrive (st.known), so neither coast ever jumps to the other.
const seaA = () => smooth(STREETS.k0, STREETS.k0 * 1.4, T.k);
// the paint's sea cut, for drawFocus: the year it was cut for and how far it has taken over
let seaNow = null;
const inBox = (b, x0, y0, x1, y1) => b && !(b[1][0] < x0 || b[0][0] > x1 || b[1][1] < y0 || b[0][1] > y1);

/* ----- the ocean -----
   An atlas's sea under the seats: pale blue paper ruled with the lines of
   latitude and longitude every 10 degrees, the waters named over it
   (drawSeaNames). A state's frame lays the rest of the country beneath its
   seats as plain land, so Australia always sits whole on the sea.
   The paper's grain is a seamless tile made here once a theme, from a fixed
   seed so every load lays the same sheet: soft mottling, a fine grain, a
   scatter of fibres. It rides the map as it pans and keeps its size as it
   zooms: two copies of the tile an octave apart, each pinned to the map,
   the finer coming up as the zoom doubles, so the paper neither swells with
   the map nor slides under the land.
   The lines are the projection's own. An equal-area conic draws every
   parallel as an arc of a circle about one apex and every meridian as a ray
   from it, so they are drawn as just that, worked out on the screen in full
   precision: an arc stroked through the map's transform turns to chords at
   street zoom (and to float error past it); these hold at every zoom. The
   Tropic of Capricorn runs dashed among them, laid at its degree of the day
   the frame shows (the election's own day; today's on an "as it stands"
   frame, worked out live — tropicOf), and every line is marked with its
   degree where it meets the edge of the map (drawGratLabels). */
const PAPER_CSS = 384, GRAT_STEP = 10;
let paperTile = null, oceanA = 1;
function paperOf() {
  const th = TH, n = dpr > 1.25 ? 2 * PAPER_CSS : PAPER_CSS;
  if (paperTile && paperTile._th === th && paperTile.width === n) return paperTile;
  const cv = document.createElement("canvas"); cv.width = cv.height = n; cv._th = th;
  const g = cv.getContext("2d");
  let seed = 0x5eaf00d;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const [mot, grn] = th.dark ? [11, 7] : [16, 9]; // peak to peak, in 0-255 steps
  const [r0, g0, b0] = th.sea;
  // the mottling: value noise on lattices that wrap at the tile's edges, five octaves of it,
  // worked out at a sixth of the tile (Q px a side, ringed with a pixel of its own other side)
  // and smoothed up to the whole, so the tile is made in a few milliseconds and still meets itself
  const oct = [[3, 0.38], [6, 0.26], [12, 0.17], [24, 0.11], [48, 0.08]].map(([p, w]) => { const L = new Float32Array(p * p); for (let i = 0; i < L.length; i++) L[i] = rnd(); return { p, w, L }; });
  const Q = 128, low = document.createElement("canvas"); low.width = low.height = Q + 2;
  const lg = low.getContext("2d"), img = lg.createImageData(Q + 2, Q + 2), d = img.data;
  for (let y = 0; y < Q + 2; y++) for (let x = 0; x < Q + 2; x++) {
    const qx = (x + Q - 1) % Q + 0.5, qy = (y + Q - 1) % Q + 0.5;
    let v = 0;
    for (const { p, w, L } of oct) {
      const fx = (qx / Q) * p, fy = (qy / Q) * p, ix = fx | 0, iy = fy | 0;
      let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const x1 = (ix + 1) % p, ya = iy * p, yb = ((iy + 1) % p) * p;
      const a = L[ya + ix], b = L[ya + x1], c = L[yb + ix], e = L[yb + x1];
      v += w * (a + (b - a) * tx + (c - a + (a - b - c + e) * tx) * ty);
    }
    const sv = mot * (v - 0.5), k = 4 * (y * (Q + 2) + x);
    d[k] = r0 + sv; d[k + 1] = g0 + sv; d[k + 2] = b0 + sv; d[k + 3] = 255;
  }
  lg.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
  g.drawImage(low, 1, 1, Q, Q, 0, 0, n, n);
  // the grain: a small square of speckle laid over it all, each speck a touch of white or of
  // ink, its strength set so a step up and a step down weigh alike on the sheet's colour
  const GQ = 128, gr = document.createElement("canvas"); gr.width = gr.height = GQ;
  const gg = gr.getContext("2d"), gi = gg.createImageData(GQ, GQ), gd = gi.data, lum = (r0 + g0 + b0) / 3;
  for (let i = 0; i < GQ * GQ; i++) {
    const sv = grn * (rnd() - 0.5), k = 4 * i, up = sv > 0;
    gd[k] = gd[k + 1] = gd[k + 2] = up ? 255 : 0; gd[k + 3] = Math.round(255 * Math.min(1, Math.abs(sv) / (up ? 255 - lum : lum)));
  }
  gg.putImageData(gi, 0, 0);
  g.fillStyle = g.createPattern(gr, "repeat"); g.fillRect(0, 0, n, n);
  // the fibres: short bent strokes, most lighter than the sheet, a few darker, each drawn
  // again across any edge it crosses so the tile still meets itself
  const u = n / PAPER_CSS;
  g.lineCap = "round";
  for (let i = 0; i < 700; i++) {
    const x = rnd() * n, y = rnd() * n, len = (3 + rnd() * rnd() * 22) * u, a = rnd() * Math.PI, bend = (rnd() - 0.5) * 0.6 * len;
    const dx = (Math.cos(a) * len) / 2, dy = (Math.sin(a) * len) / 2, light = rnd() < 0.62, al = rnd();
    g.strokeStyle = light ? `rgba(255,255,255,${th.dark ? 0.035 + 0.04 * al : 0.12 + 0.16 * al})` : th.dark ? `rgba(0,0,0,${0.1 + 0.1 * al})` : `rgba(40,70,100,${0.03 + 0.04 * al})`;
    g.lineWidth = (0.35 + 0.55 * rnd()) * u;
    const bx = (-dy * 2 * bend) / len, by = (dx * 2 * bend) / len;
    for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) {
      const cx = x + ox, cy = y + oy;
      if (cx + len < 0 || cx - len > n || cy + len < 0 || cy - len > n) continue;
      g.beginPath(); g.moveTo(cx - dx, cy - dy); g.quadraticCurveTo(cx + bx, cy + by, cx + dx, cy + dy); g.stroke();
    }
  }
  return (paperTile = cv);
}
// the paper over the canvas (within whatever clip is in force): the coarser copy whole and
// the finer over it as the zoom nears its next doubling; under: the order turned for a
// destination-over fill (laySea's, into the holes its cut opens)
function layPaper(alpha, under) {
  const tile = paperOf(), n = tile.width, f = Math.log2(T.k) - Math.floor(Math.log2(T.k));
  // (fresh every draw, never held: a pattern kept across frames is a snapshot Safari's
  // GPU-side canvas doesn't re-make after hibernation, and the sea paints black)
  const pat = ctx.createPattern(tile, "repeat"), copies = [[2 ** f, 1], [2 ** (f - 1), f]];
  if (under) copies.reverse();
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = pat;
  for (const [s, a] of copies) {
    if (a < 0.004) continue;
    // (pinned to the map's origin, its offset taken modulo the tile so the pattern's own
    // arithmetic never meets street zoom's millions of pixels)
    const side = PAPER_CSS * dpr * s, sc = side / n, mod = (v) => ((v % side) + side) % side;
    pat.setTransform(new DOMMatrix([sc, 0, 0, sc, mod(dpr * T.x), mod(dpr * T.y)]));
    ctx.globalAlpha = alpha * a; ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.restore();
}
/* @grat-begin (test-map-ocean.mjs runs this against d3's own projection) */
// the Tropic of Capricorn: the sun's southernmost noon overhead on a day — the line of the
// Earth's mean axial tilt then, which eases north about half a second of arc a year (1993's
// election read it at 23°26′24.6″ south, January 2026 at 23°26′09″), so its degree is worked
// out for a day at a time below, never stamped once for the map. tropicOn answers a day's
// degree: the IAU mean-obliquity polynomial in Julian centuries from J2000.0, arc-second
// true over the timeline's whole span
function tropicOn(iso) {
  const t = (Date.parse(iso) / 864e5 + 2440587.5 - 2451545) / 36525;
  return -(84381.448 - 46.815 * t - 0.00059 * t * t + 0.001813 * t * t * t) / 3600;
}
// a line's degree as an atlas marks it: 30°S, 130°E, the equator and the antimeridian bare
const degLat = (lat) => (lat ? `${Math.abs(lat)}°${lat < 0 ? "S" : "N"}` : "0°");
const degLon = (lon) => { const l = ((((lon + 180) % 360) + 360) % 360) - 180; return l === 0 || l === -180 ? `${Math.abs(l)}°` : `${Math.abs(l)}°${l > 0 ? "E" : "W"}`; };
// a projection's apex and the radius of each parallel's circle, in its plane: the central
// meridian (132E) stands upright, and the apex is where another meridian's ray meets it.
// The Tropic's circle answers for the day trop names, so that degree rides the cache's key
function gratOf(P, trop) {
  const k = P.scale(), [tx, ty] = P.translate();
  if (P._grat && P._grat.k === k && P._grat.tx === tx && P._grat.ty === ty && P._grat.trop === trop) return P._grat;
  const c0 = P([132, -10]), a = P([172, -10]), b = P([172, -60]);
  const C = [c0[0], a[1] + ((c0[0] - a[0]) / (b[0] - a[0])) * (b[1] - a[1])];
  const ang = (lon) => { const p = P([lon, -30]); return Math.atan2(p[1] - C[1], p[0] - C[0]); };
  const R = new Map();
  for (let lat = -80; lat <= 80; lat += GRAT_STEP) { const p = P([132, lat]); R.set(lat, Math.hypot(p[0] - C[0], p[1] - C[1])); }
  // a meridian's angle runs straight with its longitude (t0 at 132E, dt a degree)
  const pt = P([132, trop]), Rt = Math.hypot(pt[0] - C[0], pt[1] - C[1]);
  return (P._grat = { k, tx, ty, trop, C, t0: ang(132), dt: (ang(142) - ang(122)) / 20, R, Rt });
}
/* @grat-end */
// a frame's own Tropic: the election day's degree on a dated frame — 1993's line stands
// 16″ of arc south of 2025's — and today's on an "as it stands" frame, live at every draw
// (midnight rolls it on), for the reader looking at the country now
const tropicOf = (m) => tropicOn(m && m.date && !isNowY(m.year) ? m.date : new Date().toISOString().slice(0, 10));
// the lines of latitude and longitude every GRAT_STEP degrees; under: see layPaper
function layGrat(m, alpha) {
  const P = m && m.proj; if (!P) return;
  const G = gratOf(P, tropicOf(m)), s = dpr * T.k, cx = dpr * T.x + s * G.C[0], cy = dpr * T.y + s * G.C[1];
  const x0 = -4, y0 = -4, x1 = canvas.width + 4, y1 = canvas.height + 4;
  // the view as the apex sees it: how near and far it lies, the angles it spans
  const inside = cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1;
  const near = Math.hypot(Math.max(x0 - cx, 0, cx - x1), Math.max(y0 - cy, 0, cy - y1));
  const mid = Math.atan2((y0 + y1) / 2 - cy, (x0 + x1) / 2 - cx);
  let far = 0, a0 = inside ? mid - Math.PI : Infinity, a1 = inside ? mid + Math.PI : -Infinity;
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
    far = Math.max(far, Math.hypot(x - cx, y - cy));
    if (inside) continue;
    let a = Math.atan2(y - cy, x - cx) - mid; a -= 2 * Math.PI * Math.round(a / (2 * Math.PI));
    a0 = Math.min(a0, mid + a); a1 = Math.max(a1, mid + a);
  }
  // the fan the whole round of longitude spans, turned to the view's side of the apex
  const t0 = G.t0 + 2 * Math.PI * Math.round((mid - G.t0) / (2 * Math.PI)), half = 180 * Math.abs(G.dt);
  const lo = Math.max(a0, t0 - half), hi = Math.min(a1, t0 + half);
  if (hi <= lo) return;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha; ctx.strokeStyle = css(TH.seaLine); ctx.lineWidth = Math.max(1, 0.8 * dpr); ctx.lineJoin = "round";
  ctx.beginPath();
  // each parallel: its circle sampled across the view, chords within a tenth of a pixel of the arc
  const arc = (r) => {
    const step = Math.min(0.02, Math.sqrt(0.8 / r)), nseg = Math.ceil((hi - lo) / step);
    for (let i = 0; i <= nseg; i++) { const t = lo + ((hi - lo) * i) / nseg, x = cx + r * Math.cos(t), y = cy + r * Math.sin(t); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
  };
  for (const r0 of G.R.values()) { const r = s * r0; if (r >= near - 2 && r <= far + 2) arc(r); }
  // each meridian: its ray from 80S to 80N, cut to the view, from 40W east round
  // to 50W (the projection's own cut lies between them, at 48W, opposite 132E)
  const rA = s * G.R.get(-80), rB = s * G.R.get(80);
  for (let lon = -40; lon <= 310; lon += GRAT_STEP) {
    const t = t0 + (lon - 132) * G.dt; if (t < lo - 1e-3 || t > hi + 1e-3) continue;
    const ux = Math.cos(t), uy = Math.sin(t);
    let u0 = Math.min(rA, rB), u1 = Math.max(rA, rB);
    const cut = (d, a, b) => {
      if (Math.abs(d) < 1e-12) return a <= 0 && b >= 0;
      let p = a / d, q = b / d; if (p > q) [p, q] = [q, p];
      u0 = Math.max(u0, p); u1 = Math.min(u1, q); return u0 < u1;
    };
    if (!cut(ux, x0 - cx, x1 - cx) || !cut(uy, y0 - cy, y1 - cy)) continue;
    ctx.moveTo(cx + u0 * ux, cy + u0 * uy); ctx.lineTo(cx + u1 * ux, cy + u1 * uy);
  }
  ctx.stroke();
  // the Tropic of Capricorn, dashed, its dashes counted from the fan's western end so they
  // hold their places on the map as it pans
  const rt = s * G.Rt;
  if (rt >= near - 2 && rt <= far + 2) {
    const dash = [5 * dpr, 3.5 * dpr], per = dash[0] + dash[1];
    ctx.setLineDash(dash); ctx.lineDashOffset = (rt * (lo - (t0 - half))) % per;
    ctx.beginPath(); arc(rt); ctx.stroke();
  }
  ctx.restore();
}
// the country as plain land, one shape a state (map/data/land.json, land_build.mjs), made
// in a frame's own plane once it's first wanted: each state's shape and bounds, its coast
// (none for the frame's own state, whose coast the frame draws) and its lines with the
// other states shown. Past K_HI, where a frame's own seats turn hi, the thinned hi
// coast (land-hi.json) takes over once it's in hand.
let LAND = null, LAND_HI = null, landP = null, landHiP = null;
const loadLand = () => landP || (landP = getJSON("/map/data/land.json").then((t) => { LAND = t; schedule(); }).catch(() => { landP = null; }));
const loadLandHi = () => landHiP || (landHiP = getJSON("/map/data/land-hi.json", true).then((t) => { LAND_HI = t; schedule(); }).catch(() => { landHiP = null; }));
function landOf(m, hi) {
  const topo = hi ? LAND_HI : LAND, key = hi ? "_landHi" : "_land";
  if (!topo) { if (hi) loadLandHi(); else loadLand(); return null; }
  if (m[key] && m[key].P === m.proj) return m[key];
  const o = topo.objects.land, mine = (g) => inFrame(m, g.properties.st), path = d3.geoPath(m.proj);
  const mk = (g) => { const p = new Path2D(); d3.geoPath(m.proj, p)(g); return p; };
  const states = o.geometries.map((g) => {
    const f = topojson.feature(topo, g), st = g.properties.st;
    return {
      st, mine: mine(g), path: mk(f), bb: path.bounds(f),
      coast: mk(topojson.mesh(topo, o, (a, b) => a === b && a.properties.st === st && !mine(a))),
      lines: mk(topojson.mesh(topo, o, (a, b) => a !== b && a.properties.st === st && !mine(a) && !mine(b))),
    };
  });
  return (m[key] = { P: m.proj, states });
}
// all: the frame's own state too (under a change of frame, where both maps are part-seen)
function layLand(m, alpha, all) {
  const hiK = T.k > K_HI, L = (hiK && landOf(m, true)) || landOf(m, false); if (!L) return;
  const th = TH, [x0, y0, x1, y1] = viewBox(), shown = L.states.filter((s) => (all || !s.mine) && inBox(s.bb, x0, y0, x1, y1));
  if (!shown.length) return;
  ctx.save();
  ctx.setTransform(dpr * T.k, 0, 0, dpr * T.k, dpr * T.x, dpr * T.y); ctx.globalAlpha = alpha; ctx.lineJoin = "round";
  // (and a pixel and a half of the same paper round each, so no sea opens along the frame's
  // own border where the two sources draw it a little apart)
  ctx.fillStyle = ctx.strokeStyle = css(th.bg); ctx.lineWidth = 1.5 / T.k;
  for (const s of shown) { ctx.fill(s.path); ctx.stroke(s.path); }
  ctx.lineWidth = 0.7 / T.k;
  ctx.strokeStyle = css(th.coast, 0.3 * dmLine()); for (const s of shown) ctx.stroke(s.lines);
  ctx.strokeStyle = css(th.coast, 0.55 * dmLine()); for (const s of shown) ctx.stroke(s.coast);
  ctx.restore();
}
// the sea beneath a frame, at alpha (the map's own, fading into the chamber);
// the legend's Water switch leaves it out: flat page ground under the map, no
// paper, no lines — the map stands on the land alone (S.waterOff, drawGeo's too)
function drawOcean(m, alpha) {
  oceanA = alpha;
  if (S.waterOff) flatGround(alpha);
  else {
    layPaper(alpha);
    layGrat(m, alpha);
  }
  const cross = !!(ymorph && ymorph.to === m && ymorph.cross);
  if (cross || STATE_YEARS.has(m.year)) layLand(m, alpha, cross);
}
// the Water switch's substitute for the sea paper: the page's own colour, flat
function flatGround(alpha) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = css(TH.bg);
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.restore();
}
// the sea again, beneath what's drawn: into the holes a cut has opened (laySea)
function oceanUnder(m) {
  ctx.save(); ctx.globalCompositeOperation = "destination-over";
  layGrat(m, oceanA); layPaper(oceanA, true);
  ctx.restore();
}

/* ----- the water in the seats -----
   The AEC draws its divisions across the water: Sydney Harbour, Botany Bay, the
   Parramatta and the Swan lie inside seats (Western Port too from 2019; Moreton Bay
   and the Torres Strait in Queensland's own districts), and so do the lakes,
   reservoirs and wider reaches of the rivers. Street zoom has always cut them back to Esri's sea; these
   are cut out of the seats at every zoom before it, from water_build.mjs's files:
   the seats' area less the ABS's land, kept where wide enough to be water, each piece
   tagged with the frames whose seats cover it (a frame cuts only its own pieces and
   strokes only their shores, so no frame gets a second coast beside its own).
     water.json       the pieces a country or state view can show (over 5 km2, to
                      500 m) and the big dry lakes, loaded with the map
     water-<city>.json  all of it round one capital (to 25 m; the dry lakes to 100 m),
                      fetched as a city view first nears it
   A city file takes over from the country file as the zoom passes WATER_MPP (metres a
   pixel; the coarse shapes never reach the city views, where they would cut the land),
   and Esri's sea from both between seaA's zooms, the cuts laid so the water is whole all
   the way across (waterLook, drawWater).
   The salt lakes of the interior (Kati Thanda-Lake Eyre, Torrens, Gairdner, Mackay,
   Amadeus...) are dry most years: Geoscience Australia's non-perennial lakes are drawn
   over the seats' colour as an atlas draws a salt lake - a pale wash, short level
   dashes and a broken outline - and never cut to water, Esri's sea included. */
const WATER_MPP = [900, 1300], WATER_PREFETCH = 1600, WATER_FADE = 260;
let WATER = null, waterP = null, waterUid = 0;
const waterTiles = new Map(); // city -> { src, p } (src null until it lands)
// a file's arcs to lon/lat once, each geometry's bounds with them
function waterSrc(t) {
  const mk = (topo) => {
    const tf = topo.transform, arcs = topo.arcs.map((a) => {
      const o = new Float64Array(a.length * 2);
      let x = 0, y = 0;
      for (let i = 0; i < a.length; i++) {
        if (tf) { x += a[i][0]; y += a[i][1]; o[2 * i] = x * tf.scale[0] + tf.translate[0]; o[2 * i + 1] = y * tf.scale[1] + tf.translate[1]; }
        else { o[2 * i] = a[i][0]; o[2 * i + 1] = a[i][1]; }
      }
      return o;
    });
    const geoms = {};
    for (const [k, o] of Object.entries(topo.objects)) geoms[k] = o.geometries.filter((g) => g.arcs).map((g) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      const walk = (a) => { if (typeof a !== "number") return a.forEach(walk); const A = arcs[a < 0 ? ~a : a]; for (let i = 0; i < A.length; i += 2) { if (A[i] < x0) x0 = A[i]; if (A[i] > x1) x1 = A[i]; if (A[i + 1] < y0) y0 = A[i + 1]; if (A[i + 1] > y1) y1 = A[i + 1]; } };
      walk(g.arcs);
      return { g, p: g.properties || {}, gbb: [x0, y0, x1, y1] };
    });
    return { arcs, geoms };
  };
  return { frames: t.frames, caps: t.caps, tiles: t.tiles, lp: t.lp || null, w: mk(t.water), d: mk(t.dry), at: performance.now(), sets: new WeakMap() };
}
const loadWater = () => waterP || (waterP = getJSON("/map/data/water.json", true).then((t) => { WATER = waterSrc(t); schedule(); }).catch(() => { waterP = null; }));
function loadWaterTile(cap) {
  let e = waterTiles.get(cap);
  if (e) return e;
  waterTiles.set(cap, (e = { src: null, p: null }));
  e.p = getJSON(`/map/data/water-${cap}.json`, true).then((t) => { e.src = waterSrc(t); schedule(); }).catch(() => { waterTiles.delete(cap); });
  return e;
}
// a frame's view of a file: its pieces, shores and mouths (those its seats cover) and every dry
// lake, each with its bounds on the frame's plane; their paths are made as each is first seen
function waterSet(src, m) {
  let s = src.sets.get(m);
  if (s && s.P === m.proj) return s;
  const P = m.proj, bit = src.frames.indexOf(String(nowRy(m.year)));
  const pbb = ([x0, y0, x1, y1]) => {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const u of [0, 0.5, 1]) for (const v of [0, 0.5, 1]) { const q = P([x0 + u * (x1 - x0), y0 + v * (y1 - y0)]); if (!q) continue; a = Math.min(a, q[0]); c = Math.max(c, q[0]); b = Math.min(b, q[1]); d = Math.max(d, q[1]); }
    const ex = 0.02 * (c - a) + 0.05, ey = 0.02 * (d - b) + 0.05;
    return [[a - ex, b - ey], [c + ex, d + ey]];
  };
  const mine = (it) => bit >= 0 && (it.p.f & (1 << bit));
  const items = (G, keep) => (G || []).filter(keep).map((it) => ({ ...it, bb: pbb(it.gbb), path: null, uid: ++waterUid }));
  s = { P, src, parcs: [new Map(), new Map()], water: items(src.w.geoms.water, mine), shore: items(src.w.geoms.shore, mine), mouth: items(src.w.geoms.mouth, mine), dry: items(src.d.geoms.dry, () => true) };
  src.sets.set(m, s);
  return s;
}
// an item's path on the frame's plane (rings closed for the areas, open for the lines)
function waterPath(s, it, dry) {
  if (it.path) return it.path;
  const arcs = dry ? s.src.d.arcs : s.src.w.arcs, cache = s.parcs[dry ? 1 : 0], P = s.P, p = new Path2D();
  const proj = (a) => {
    let o = cache.get(a);
    if (!o) { const A = arcs[a]; o = new Float32Array(A.length); for (let i = 0; i < A.length; i += 2) { const q = P([A[i], A[i + 1]]); o[i] = q[0]; o[i + 1] = q[1]; } cache.set(a, o); }
    return o;
  };
  const line = (ring, close) => {
    let first = true;
    for (const a of ring) {
      const o = proj(a < 0 ? ~a : a), n = o.length / 2, rev = a < 0;
      for (let k = 0; k < n; k++) {
        const i = rev ? n - 1 - k : k;
        if (first) { p.moveTo(o[2 * i], o[2 * i + 1]); first = false; } else if (k) p.lineTo(o[2 * i], o[2 * i + 1]);
      }
    }
    if (close && !first) p.closePath();
  };
  const g = it.g;
  if (g.type === "Polygon") g.arcs.forEach((r) => line(r, true));
  else if (g.type === "MultiPolygon") g.arcs.forEach((pg) => pg.forEach((r) => line(r, true)));
  else if (g.type === "LineString") line(g.arcs, false);
  else if (g.type === "MultiLineString") g.arcs.forEach((l) => line(l, false));
  return (it.path = p);
}
// metres a CSS pixel at the middle of the view, on a frame's plane
function mppOf(m) {
  if (!m._kmU || m._kmU.P !== m.proj) {
    const c = m.proj.invert([500, 440]) || [134, -27], a = m.proj(c), b = m.proj([c[0] + 0.1, c[1]]);
    m._kmU = { P: m.proj, u: Math.hypot(b[0] - a[0], b[1] - a[1]) / (0.1 * 111.32 * Math.cos((c[1] * Math.PI) / 180)) };
  }
  return 1000 / (m._kmU.u * T.k);
}
// the lon/lat bounds of the view
function viewGeo(m) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [u, v] of [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5], [0.5, 0.5]]) {
    const q = m.proj.invert([(u * Wpx - T.x) / T.k, (v * Hpx - T.y) / T.k]); if (!q) continue;
    x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]);
  }
  return [x0, y0, x1, y1];
}
const geoMeets = (a, b) => !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]);
/* what a paint draws of the water: each set with each item's strength. A city's file is
   asked for as the zoom passes WATER_PREFETCH m a pixel over it and, once in, has the city
   alone below WATER_MPP[0] (fading in over WATER_FADE as it lands); the country file has
   it above WATER_MPP[1], the two blending between, where they differ by under half a pixel
   (so two cuts at part strength never leave half an edge standing). A city whose file is not
   in yet keeps the country file's shapes, but only down to WATER_LO_FLOOR (they would cut
   the land closer in; the city keeps its seats' colour there, as it always did, until its
   file lands) */
const WATER_LO_FLOOR = [250, 400];
// a seat whose results' label point stands on the water it is drawn across (Kingsford Smith's
// in Botany Bay, Redcliffe's in Moreton Bay) takes the point on its land water_build.mjs found,
// so its name stands on its colour, wherever the water shows
function applyWaterLabels(m) {
  if (m._wlp === WATER) return;
  m._wlp = WATER;
  const L = WATER.lp && WATER.lp[String(nowRy(m.year))];
  if (!L || !m.divs) return;
  for (const d of m.divs) { const p = L[d.n]; if (!p) continue; d.lp = p; const q = m.proj(p); d.lpx = q[0]; d.lpy = q[1]; }
}
function waterLook(m) {
  if (!m || !m.proj) return null;
  if (!WATER) { loadWater(); return null; }
  applyWaterLabels(m);
  const now = performance.now(), mpp = mppOf(m), z = smooth(WATER_MPP[0], WATER_MPP[1], mpp);
  const fade = (src) => { const f = clamp((now - src.at) / WATER_FADE, 0, 1); if (f < 1) needFrame = true; return f; };
  const out = [], vg = viewGeo(m), caps = WATER.caps || [], hiW = caps.map(() => 0);
  if (mpp < WATER_PREFETCH) caps.forEach((cap, c) => {
    const bb = WATER.tiles && WATER.tiles[cap];
    if (!bb || !geoMeets(bb, vg)) return;
    const e = loadWaterTile(cap);
    if (!e.src || z >= 1) return;
    hiW[c] = (1 - z) * fade(e.src);
    if (hiW[c] > 0.004) { const w = hiW[c]; out.push({ s: waterSet(e.src, m), w: () => w }); }
  });
  const lo = fade(WATER) * smooth(WATER_LO_FLOOR[0], WATER_LO_FLOOR[1], mpp), loW = hiW.map((h) => (1 - h) * lo);
  if (loW.some((w) => w > 0.004)) out.push({ s: waterSet(WATER, m), w: (it) => loW[it.p.c] ?? lo, lo: true });
  return out.length ? out : null;
}
// the items of a kind in view, each with its strength
function waterItems(look, kind) {
  const [x0, y0, x1, y1] = viewBox(), out = [];
  for (const L of look || []) for (const it of L.s[kind]) { if (!inBox(it.bb, x0, y0, x1, y1)) continue; const w = L.w(it); if (w > 0.004) out.push([L, it, w]); }
  return out;
}
let waterNow = null; // the paint's water, for drawFocus: { m, pieces (those drawn at half strength or more), sig }
// the pieces as one path, and the land about them (a rect over the whole plane less the pieces,
// even-odd) for clipping to: made only when the veil or an outline wants them, and kept while the
// same pieces are in (a paint making them afresh each frame left the collector a big path a frame)
let waterPaths = { sig: "", wet: null, land: null };
function waterWet(m) {
  if (!waterNow || waterNow.m !== m || !waterNow.pieces.length) return null;
  if (waterPaths.sig !== waterNow.sig) {
    const wet = new Path2D();
    for (const [L, it] of waterNow.pieces) wet.addPath(waterPath(L.s, it));
    const land = new Path2D(); land.rect(-1e5, -1e5, 2e5, 2e5); land.addPath(wet);
    waterPaths = { sig: waterNow.sig, wet, land };
  }
  return waterPaths;
}
/* The cut. With nothing to blend (each item at full strength, no sea of Esri's in) the
   pieces come straight out of the canvas, and the seats' coast stroke over each mouth with
   them (its outer half would stand on the water). Otherwise all of that is laid on a layer
   first, each at its strength and adding up, so the country file's shape and a city file's
   sum to one where both lie, and Esri's sea handed the water where it has come in: inside
   st.known the layer keeps its full strength where Esri's sea lies too (laySea cuts that at
   sa after) and (1 - sa) where it doesn't, so the water is whole at every step of the
   handover, never the seats' colour showing through mid-way; once Esri's sea has it all
   (sa 1) ours is cut only outside its tiles. The ocean is laid back into the holes, the
   shores stroked like the coast. The dry lakes go on last, over the fills. */
function drawWater(m, alpha, st, sa) {
  const look = waterLook(m);
  if (m === M()) waterNow = null;
  if (!look) return;
  const th = TH, W = canvas.width, H = canvas.height, mt = [dpr * T.k, 0, 0, dpr * T.k, dpr * T.x, dpr * T.y];
  const pieces = waterItems(look, "water"), mouths = waterItems(look, "mouth");
  const handover = sa > 0 && st && st.known, taken = handover && sa >= 0.999;
  if (pieces.length) {
    const full = pieces.every((q) => q[2] >= 0.996) && mouths.every((q) => q[2] >= 0.996);
    // (a cut takes the source's alpha: opaque fills and strokes, whatever the last ones were)
    const cut = (g) => {
      g.setTransform(...mt); g.fillStyle = g.strokeStyle = "#000"; g.lineCap = "butt"; g.lineJoin = "round"; g.lineWidth = 1.8 / T.k;
      for (const [L, it, w] of pieces) { g.globalAlpha = w; g.fill(waterPath(L.s, it), "evenodd"); }
      for (const [L, it, w] of mouths) { g.globalAlpha = w; g.stroke(waterPath(L.s, it)); }
    };
    // (once Esri's sea has the water wherever its tiles are in, ours is cut only where they aren't)
    const outside = (g) => { const o = new Path2D(); o.rect(-1, -1, W + 2, H + 2); o.addPath(st.known); g.setTransform(1, 0, 0, 1, 0, 0); g.clip(o, "evenodd"); };
    if (full && (!handover || taken)) {
      ctx.save(); if (taken) outside(ctx);
      ctx.globalCompositeOperation = "destination-out"; cut(ctx);
      ctx.restore();
    } else {
      const Lr = waterLayer();
      Lr.globalCompositeOperation = "lighter"; cut(Lr);
      if (taken) { Lr.setTransform(1, 0, 0, 1, 0, 0); Lr.globalAlpha = 1; Lr.globalCompositeOperation = "destination-out"; Lr.fill(st.known); }
      else if (handover) {
        // (the layer where Esri's sea lies, on the sea layer laySea makes afresh after)
        if (!seaLay) seaLay = document.createElement("canvas");
        if (seaLay.width !== W || seaLay.height !== H) { seaLay.width = W; seaLay.height = H; }
        const S2 = seaLay.getContext("2d");
        S2.setTransform(1, 0, 0, 1, 0, 0); S2.globalAlpha = 1; S2.globalCompositeOperation = "source-over"; S2.clearRect(0, 0, W, H);
        S2.drawImage(Lr.canvas, 0, 0); S2.globalCompositeOperation = "destination-in"; S2.drawImage(seaCv, 0, 0);
        Lr.setTransform(1, 0, 0, 1, 0, 0); Lr.globalAlpha = sa; Lr.globalCompositeOperation = "destination-out"; Lr.fill(st.known);
        Lr.globalCompositeOperation = "lighter"; Lr.drawImage(seaLay, 0, 0);
      }
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "destination-out"; ctx.drawImage(Lr.canvas, 0, 0); ctx.restore();
    }
    // the ocean back into the holes, within the pieces' bounds (laySea lays it whole after, where Esri's sea is in)
    if (!sa) {
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
      for (const [, it] of pieces) { a = Math.min(a, it.bb[0][0]); b = Math.min(b, it.bb[0][1]); c = Math.max(c, it.bb[1][0]); d = Math.max(d, it.bb[1][1]); }
      ctx.save(); ctx.setTransform(...mt); ctx.beginPath(); ctx.rect(a, b, c - a, d - b); ctx.clip(); oceanUnder(m); ctx.restore();
    }
    // the shores, as the coast is drawn: whole where no sea of Esri's has come in, fading where one has
    const shoreItems = waterItems(look, "shore");
    ctx.save(); ctx.setTransform(...mt); ctx.strokeStyle = css(th.coast, 0.55); ctx.lineWidth = 0.7 / T.k; ctx.lineJoin = "round"; ctx.lineCap = "round";
    const shores = (k) => { for (const [L, it, w] of shoreItems) { ctx.globalAlpha = alpha * w * k; ctx.stroke(waterPath(L.s, it)); } };
    if (!handover) shores(1);
    else {
      ctx.save(); outside(ctx); ctx.setTransform(...mt); shores(1); ctx.restore();
      if (sa < 1) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clip(st.known); ctx.setTransform(...mt); shores(1 - sa); ctx.restore(); }
    }
    ctx.restore();
    if (m === M()) {
      const half = pieces.filter((q) => q[2] >= 0.5);
      waterNow = { m, pieces: half, sig: `${m.year}|${half.map((q) => q[1].uid).join(",")}` };
    }
  }
  drawDryLakes(look, alpha);
}
// the cut's own layer: the scratch layer (layer()) has just been laid on the canvas by the seats'
// waters at these zooms, and clearing it again the same frame made the browser keep or flush that
// copy first, every other frame 10-20ms at street zoom's door
let waterLay = null;
function waterLayer() {
  const W = canvas.width, H = canvas.height;
  if (!waterLay) waterLay = document.createElement("canvas");
  if (waterLay.width !== W || waterLay.height !== H) { waterLay.width = W; waterLay.height = H; }
  const L = waterLay.getContext("2d");
  L.setTransform(1, 0, 0, 1, 0, 0); L.globalAlpha = 1; L.globalCompositeOperation = "source-over";
  L.clearRect(0, 0, W, H);
  return L;
}
// the dry lakes: a pale wash of the sea's colour, short level dashes and a broken outline
let dryTile = null;
function dryPattern() {
  const s = Math.round(9 * dpr), th = TH;
  if (!dryTile || dryTile._th !== th || dryTile._dpr !== dpr) {
    dryTile = document.createElement("canvas"); dryTile.width = dryTile.height = s; dryTile._th = th; dryTile._dpr = dpr;
    const g = dryTile.getContext("2d"), w = Math.max(1, Math.round(dpr * 0.9)), len = Math.round(4 * dpr);
    g.fillStyle = css(th.seaMark, th.dark ? 0.8 : 0.75);
    g.fillRect(0, Math.round(s * 0.25), len, w);
    g.fillRect(Math.round(s / 2), Math.round(s * 0.75), len, w);
  }
  return ctx.createPattern(dryTile, "repeat");
}
function drawDryLakes(look, alpha) {
  const shown = waterItems(look, "dry");
  if (!shown.length) return;
  const th = TH, pat = dryPattern();
  pat.setTransform(new DOMMatrix().scale(1 / (dpr * T.k)));
  ctx.save(); ctx.setTransform(dpr * T.k, 0, 0, dpr * T.k, dpr * T.x, dpr * T.y); ctx.lineJoin = "round";
  for (const [L, it, w] of shown) {
    const p = waterPath(L.s, it, true);
    ctx.globalAlpha = alpha * w; ctx.fillStyle = css(th.sea, th.dark ? 0.5 : 0.62); ctx.fill(p, "evenodd");
    ctx.fillStyle = pat; ctx.fill(p, "evenodd");
  }
  ctx.strokeStyle = css(th.seaMark, 0.9); ctx.lineWidth = 0.8 / T.k; ctx.setLineDash([3 / T.k, 2.2 / T.k]);
  for (const [L, it, w] of shown) { ctx.globalAlpha = alpha * w; ctx.stroke(waterPath(L.s, it, true)); }
  ctx.restore();
}
// the dry lakes in view at half strength or more, cut back out of Esri's sea (prepStreets)
function dryInView(m) {
  return waterItems(waterLook(m), "dry").filter((q) => q[2] >= 0.5).map(([L, it]) => waterPath(L.s, it, true));
}

function drawGeo(m, alpha, streetA) {
  const g = geoOf(m), th = TH, now = performance.now();
  const st = streetA > 0 ? prepStreets(streetA) : null;
  // the Water switch: no sea of Esri's — the seats hold their AEC coasts, lakes and all
  const sa = st && st.known && !S.waterOff ? seaA() : 0;
  if (streetA !== undefined) { seaNow = sa > 0 ? { m, sa } : null; streetSt = sa > 0 ? st : null; }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.setTransform(dpr * T.k, 0, 0, dpr * T.k, dpr * T.x, dpr * T.y);
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  const [x0, y0, x1, y1] = viewBox();
  const pat = hatch(); pat.setTransform(new DOMMatrix().scale(1 / (dpr * T.k)));
  const filt = filtersOn();
  // the map's drawing (app-2b-draw.js): balloons stand on plain land; a surface (or the
  // census's own areas raster) is laid through these same fills
  const look = m === M() ? drawLook(m) : null, ball = look ? look.ball : 0, sf = look ? look.sf || look.ar : null;
  // (how far a surface has come in over the seats: none until its first picture arrives)
  const sfIn = look && look.sf && look.sf.ls.length ? look.surf : 0;
  if (look) ballNow = ball;
  // (Dawn's Senators: every state plain land, its senators drawn over it)
  const sk = m === M() ? dmK : 0;
  const fills = [], fillOf = new Array(m.divs.length);
  for (let i = 0; i < m.divs.length; i++) {
    if (!inBox(g.bb[i], x0, y0, x1, y1) && !sa) continue;
    let c = fillDiv(m, i);
    if (ball > 0) c = ball >= 1 || !c ? th.nodata : mixC(c, th.nodata, ball);
    if (sk > 0) c = sk >= 1 || !c ? th.nodata : mixC(c, th.nodata, sk);
    // under a surface a seat's colour gives way to plain ground as the surface comes in, so a seat with no
    // counted place, which the surface leaves alone, ends plain too (the seats hold until its first picture)
    if (sfIn > 0 && c) c = mixC(c, th.nodata, sfIn);
    // (another year's map, under a year morph, quiets with the zoom alone)
    const qn = m === M() ? quietness(i, now) * (1 - sk) : quietAll(), back = sk > 0 ? dmDim(m, i, now) * sk : 0;
    if (c && (qn > 0 || back > 0)) c = towards(c, th.bg, Math.max(qn, back));
    if (m === M() && qn > 0 && qn < 0.72 && i === selDiv()) needFrame = true;
    fillOf[i] = [c ? css(c) : pat, filt && !passes(m, i), qn];
    if (inBox(g.bb[i], x0, y0, x1, y1)) fills.push(i);
  }
  // the islands where they lie, past the mainland frame: their seat's colour, quieted
  // as it is; plain land in a year no seat holds one
  const isls = (m.isl || []).filter((q) => inBox(q.mbb, x0, y0, x1, y1));
  const islFill = (q) => {
    let c = q.owner == null ? th.nodata : fillDiv(m, q.owner);
    if (sfIn > 0 && c) c = mixC(c, th.nodata, sfIn);
    if (sk > 0 && c) c = mixC(c, th.nodata, sk);
    const qn = q.owner != null && m === M() ? Math.max(quietness(q.owner, now) * (1 - sk), sk > 0 ? dmDim(m, q.owner, now) * sk : 0) : 0;
    if (c && qn > 0) c = towards(c, th.bg, qn);
    return [c ? css(c) : pat, filt && q.owner != null && !passes(m, q.owner)];
  };
  if (sa) {
    const islOf = (m.isl || []).map(islFill);
    const waterOf = (lab) => {
      if (lab >= m.divs.length) return islOf[lab - m.divs.length];
      const f = fillOf[lab]; return f && sf && sf.top && !(sf.none && sf.none[lab]) ? [sf.top, f[1]] : f;
    };
    layWaters(m, g, st, waterOf, alpha * sa);
  }
  const under = !sf || sf.under;
  for (const i of fills) {
    const [f, out] = fillOf[i];
    if (under || (sf.none && sf.none[i])) { ctx.fillStyle = f; ctx.fill(g.paths[i]); }
    if (!sf && out) { ctx.fillStyle = css(th.bg, 0.8); ctx.fill(g.paths[i]); }
  }
  if (sf) {
    // the raster through the seats' paths, then along their shared edges (two antialiased
    // fills leave a hairline of what's beneath, which a flat map hides under its seams)
    for (const L of sf.ls) {
      ctx.globalAlpha = alpha * L.a; ctx.fillStyle = L.pat;
      for (const i of fills) if (!(sf.none && sf.none[i])) ctx.fill(g.paths[i]);
      ctx.strokeStyle = L.pat; ctx.lineWidth = 1.2 / T.k; ctx.stroke(g.meshDiv);
    }
    ctx.globalAlpha = alpha;
    for (const i of fills) {
      const [, out, qn] = fillOf[i];
      if (qn > 0 && !(sf.none && sf.none[i])) { ctx.fillStyle = css(th.bg, qn * 0.6); ctx.fill(g.paths[i]); }
      if (out) { ctx.fillStyle = css(th.bg, 0.8); ctx.fill(g.paths[i]); }
    }
  }
  for (const q of isls) {
    const [f, out] = islFill(q);
    ctx.fillStyle = f; ctx.fill(q.mpath);
    if (out) { ctx.fillStyle = css(th.bg, 0.8); ctx.fill(q.mpath); }
  }
  if (st) layStreets(st);
  // (paper-white seams vanish on plain land, and a surface's own lines are the story: its seats are a faint guide)
  const surfA = look ? look.surf + (look.are || 0) : 0;
  if (ball < 1 && sk < 1) { ctx.strokeStyle = css(th.seam, th.seamA * (1 - 0.72 * surfA) * (1 - ball) * (1 - sk)); ctx.lineWidth = seamW(T.k) / T.k; ctx.stroke(g.meshDiv); }
  if (ball > 0 || (sk > 0 && dmWho === "mem")) { ctx.strokeStyle = css(th.coast, 0.3 * Math.max(ball, dmWho === "mem" ? sk : 0) * dmLine()); ctx.lineWidth = seamW(T.k) / T.k; ctx.stroke(g.meshDiv); }
  ctx.strokeStyle = ball > 0.5 || sk > 0.5 ? css(th.coast, 0.75 * dmLine()) : css(th.seam, th.stateA * (1 - 0.35 * surfA)); ctx.lineWidth = 1.3 / T.k; ctx.stroke(g.meshState);
  // the AEC's coast: whole where no sea of Esri's has come in, fading out where one has
  if (sa < 1) {
    const aec = () => { ctx.stroke(g.coast); for (const q of isls) ctx.stroke(q.mpath); };
    ctx.strokeStyle = css(th.coast, 0.55 * dmLine()); ctx.lineWidth = 0.7 / T.k;
    if (!sa) aec();
    else {
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      const out = new Path2D(); out.rect(-1, -1, canvas.width + 2, canvas.height + 2); out.addPath(st.known);
      ctx.clip(out, "evenodd"); ctx.setTransform(dpr * T.k, 0, 0, dpr * T.k, dpr * T.x, dpr * T.y); aec(); ctx.restore();
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clip(st.known); ctx.globalAlpha = alpha * (1 - sa);
      ctx.setTransform(dpr * T.k, 0, 0, dpr * T.k, dpr * T.x, dpr * T.y); aec(); ctx.restore();
    }
  }
  ctx.restore();
  // the Water switch: the old water cuts stand down with the sea and lakes
  if (!S.waterOff && sk < 0.5) drawWater(m, alpha, st, sa); // (Senators: inland water is only clutter under the dots)
  if (sa) laySea(m, st, alpha * sa);
  if (streetA !== undefined && !sa) warmWaters();
}

/* ----- the seats' waters -----
   The plane cut into the Voronoi cells of every coast vertex (each AEC coast
   arc belongs to the one seat whose ring uses it; the federal islands' coasts
   to their island), each cell its seat's: a seat's waters are the land and sea
   nearer its coast than any other's. Made per square region (WATER_R map units,
   ~27km) as a view first needs one, from the coast points within a region of
   it, under a budget a frame (the rest follow on the next frames, and the view
   in reach of street zoom is made ahead in idle time). */
const WATER_R = 6, WATER_STEP = 0.3, WATER_BUDGET = 4, WATER_REACH = 2;
const rKey = (rx, ry) => (rx + 4096) * 8192 + ry + 4096;
// the coast points, bucketed by region; read off the topology a slice at a time
// (step), so no paint and no idle slice ever carries the whole of it
function watersOf(m, g) {
  if (g.waters) return g.waters;
  const topo = g.topo, n = topo.arcs.length, use = new Uint8Array(n), own = new Int32Array(n).fill(-1);
  for (const gm of topo.objects.divs.geometries) {
    const i = g.at(gm), rs = gm.type === "Polygon" ? gm.arcs : gm.type === "MultiPolygon" ? gm.arcs.flat() : [];
    for (const r of rs) for (const a of r) { const k = a < 0 ? ~a : a; use[k] = Math.min(2, use[k] + 1); own[k] = i ?? -1; }
  }
  return (g.waters = { m, g, use, own, k: 0, isl: 0, done: false, xs: [], ys: [], lab: [], bucket: new Map(), regions: new Map() });
}
function stepWaters(W, budget) {
  const t0 = performance.now(), { g, m } = W, topo = g.topo, tf = topo.transform, P = g.proj, n = topo.arcs.length;
  const put = (x, y, l) => {
    const key = rKey(Math.floor(x / WATER_R), Math.floor(y / WATER_R));
    let b = W.bucket.get(key); if (!b) W.bucket.set(key, (b = []));
    b.push(W.xs.length); W.xs.push(x); W.ys.push(y); W.lab.push(l);
  };
  // a coast line's points, its long straight runs filled in every WATER_STEP so a
  // neighbour's points never reach past the middle of a run
  const line = (pts, l) => {
    let px = 0, py = 0;
    pts.forEach((ll, k) => {
      const [x, y] = P(ll);
      if (k) { const S = Math.ceil(Math.hypot(x - px, y - py) / WATER_STEP); for (let s = 1; s < S; s++) put(px + ((x - px) * s) / S, py + ((y - py) * s) / S, l); }
      put(x, y, l); px = x; py = y;
    });
  };
  while (W.k < n) {
    const k = W.k++;
    if (W.use[k] === 1 && W.own[k] >= 0) {
      let x = 0, y = 0;
      line(tf ? topo.arcs[k].map(([dx, dy]) => [(x += dx) * tf.scale[0] + tf.translate[0], (y += dy) * tf.scale[1] + tf.translate[1]]) : topo.arcs[k], W.own[k]);
    }
    if ((k & 31) === 31 && performance.now() - t0 > budget) return false;
  }
  const isl = m.isl || [];
  while (W.isl < isl.length) { for (const r of isl[W.isl].rings) line(r, m.divs.length + W.isl); W.isl++; }
  W.done = true; W.use = W.own = null;
  return true;
}
// a region's waters: the cells of the coast points within reach of it, cut to its square
function waterRegion(W, rx, ry) {
  const R = WATER_R, ax = rx * R - WATER_REACH, ay = ry * R - WATER_REACH, bx = (rx + 1) * R + WATER_REACH, by = (ry + 1) * R + WATER_REACH;
  let pts = [], labs = [];
  const gather = (reach) => {
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const b = W.bucket.get(rKey(rx + dx, ry + dy)); if (!b) continue;
      for (const k of b) { const x = W.xs[k], y = W.ys[k]; if (!reach || (x >= ax && x <= bx && y >= ay && y <= by)) { pts.push(x, y); labs.push(W.lab[k]); } }
    }
  };
  gather(true);
  // no coast in reach: the nearest coast further off claims it all, if any
  if (!labs.length) gather(false);
  const paths = new Map();
  if (labs.length) {
    const vor = new d3.Delaunay(Float64Array.from(pts)).voronoi([rx * R, ry * R, (rx + 1) * R, (ry + 1) * R]);
    for (let k = 0; k < labs.length; k++) { let p = paths.get(labs[k]); if (!p) paths.set(labs[k], (p = new Path2D())); vor.renderCell(k, p); }
  }
  return paths;
}
// the regions over the view, made while the budget lasts (all false: not all made yet)
function watersInView(m, g, budget) {
  const W = watersOf(m, g), t0 = performance.now(), out = [];
  if (!W.done && (budget < 0 || !stepWaters(W, budget))) return { out, all: false };
  const [x0, y0, x1, y1] = viewBox(), R = WATER_R;
  let all = true;
  for (let rx = Math.floor(x0 / R); rx <= Math.floor(x1 / R); rx++) for (let ry = Math.floor(y0 / R); ry <= Math.floor(y1 / R); ry++) {
    const key = rKey(rx, ry);
    let r = W.regions.get(key);
    if (!r) {
      if (performance.now() - t0 > budget) { all = false; continue; }
      W.regions.set(key, (r = waterRegion(W, rx, ry)));
    }
    if (r.size) out.push(r);
  }
  return { out, all };
}
// the waters on a layer of their own, cut back to Esri's land and laid under the fills
function layWaters(m, g, st, look, a) {
  const { out, all } = watersInView(m, g, WATER_BUDGET);
  if (!all) needFrame = true;
  const L = layer(), W = canvas.width, H = canvas.height;
  L.save(); L.clip(st.known);
  // (under the waters, plain land: Esri's land that no seat's waters reach, as an islet past
  // their regions, or a neighbouring state under a state's frame)
  L.fillStyle = css(TH.bg); L.fillRect(0, 0, W, H);
  L.setTransform(dpr * T.k, 0, 0, dpr * T.k, dpr * T.x, dpr * T.y);
  for (const r of out) for (const [lab, p] of r) { const f = look(lab); if (!f) continue; L.fillStyle = f[0]; L.fill(p); if (f[1]) { L.fillStyle = css(TH.bg, 0.8); L.fill(p); } }
  L.restore();
  L.globalCompositeOperation = "destination-out"; L.drawImage(seaCv, 0, 0);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = a; ctx.drawImage(L.canvas, 0, 0, W, H); ctx.restore();
}
// a scratch layer the size of the canvas (the waters, then the veil, each paint)
let scratchLay = null;
function layer() {
  const W = canvas.width, H = canvas.height;
  if (!scratchLay) scratchLay = document.createElement("canvas");
  if (scratchLay.width !== W || scratchLay.height !== H) { scratchLay.width = W; scratchLay.height = H; }
  const L = scratchLay.getContext("2d");
  L.setTransform(1, 0, 0, 1, 0, 0); L.globalAlpha = 1; L.globalCompositeOperation = "source-over";
  L.clearRect(0, 0, W, H);
  return L;
}
// near street zoom the regions under the view are made ahead, in idle time
let waterIdle = 0;
function warmWaters() {
  if (waterIdle || !window.requestIdleCallback || S.view !== "map" || T.k < STREETS.k0 * 0.5) return;
  const m = M(); if (!m || !m.geoHi) return;
  waterIdle = requestIdleCallback((dl) => {
    waterIdle = 0;
    const m2 = M(); if (!m2 || m2 !== m || !m.geoHi) return;
    const g = m.geoHi, keep = T;
    // the view as it will be at street zoom's door: the same middle, the streets' first zoom
    const c = [(Wpx / 2 - T.x) / T.k, (Hpx / 2 - T.y) / T.k], k = Math.max(T.k, STREETS.k0);
    T = d3.zoomIdentity.translate(Wpx / 2 - c[0] * k, Hpx / 2 - c[1] * k).scale(k);
    let all;
    try { ({ all } = watersInView(m, g, Math.max(1, Math.min(8, dl.timeRemaining() - 2)))); } finally { T = keep; }
    if (!all) warmWaters();
  });
}

// the veil, drawn whole on a layer and laid at its strength, its edge the
// seats' waters (so each stretch of land beyond the AEC's coasts is veiled as
// its colour's seat is): with a seat open (sd) everything but that seat, the
// sea veiled with the rest; with a state open its seats clear and the sea left clear too
function veilSea(sd, a) {
  const m = M(), g = geoOf(m), th = TH, W = canvas.width, H = canvas.height;
  const clear = sd != null ? (i) => i === sd : (i) => m.divs[i].st === S.sel.st;
  const [x0, y0, x1, y1] = viewBox();
  const vis = m.divs.filter((d) => inBox(g.bb[d.i], x0, y0, x1, y1)).map((d) => d.i);
  const isls = (m.isl || []).filter((q) => inBox(q.mbb, x0, y0, x1, y1));
  const islClear = (q) => q.owner != null && clear(q.owner);
  const { out } = watersInView(m, g, -1);
  const labClear = (lab) => (lab < m.divs.length ? clear(lab) : islClear(m.isl[lab - m.divs.length]));
  // a state's veil with none of the other states' seats in view is nothing
  if (sd == null && vis.every(clear) && isls.every(islClear) && out.every((r) => [...r.keys()].every(labClear))) return;
  const L = layer();
  L.fillStyle = css(th.bg);
  if (sd != null) L.fillRect(0, 0, W, H);
  const op = (yes) => { L.globalCompositeOperation = yes ? "destination-out" : "source-over"; };
  L.save(); L.clip(prepKnown);
  L.setTransform(dpr * T.k, 0, 0, dpr * T.k, dpr * T.x, dpr * T.y);
  for (const r of out) for (const [lab, p] of r) { op(labClear(lab)); L.fill(p); }
  L.restore();
  L.setTransform(dpr * T.k, 0, 0, dpr * T.k, dpr * T.x, dpr * T.y);
  for (const i of vis) { op(clear(i)); L.fill(g.paths[i]); }
  for (const q of isls) { op(islClear(q)); L.fill(q.mpath); }
  L.setTransform(1, 0, 0, 1, 0, 0);
  if (sd != null) {
    L.globalCompositeOperation = "source-over"; L.drawImage(seaCv, 0, 0);
    // the sea mask is drawn black; the veil is the page's colour
    L.globalCompositeOperation = "source-in"; L.fillRect(0, 0, W, H);
  } else { L.globalCompositeOperation = "destination-out"; L.drawImage(seaCv, 0, 0); }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = a;
  ctx.drawImage(L.canvas, 0, 0);
  ctx.restore();
}
// pathOf: each seat's shape as painted (a year morph passes its seats' shapes mid-change)
function drawFocus(m, pathOf) {
  const g = geoOf(m), th = TH, sd = selDiv(), P = pathOf || ((i) => g.paths[i]);
  ctx.save();
  ctx.setTransform(dpr * T.k, 0, 0, dpr * T.k, dpr * T.x, dpr * T.y);
  const [x0, y0, x1, y1] = viewBox();
  // where Esri's sea has taken the coast (drawGeo) the veil follows the seats'
  // waters and lies on the sea alike, so its edge is never the AEC's coast
  const sea = seaNow && seaNow.m === m && !pathOf ? seaNow : null;
  // the water cut out of the seats (drawWater): the veil lies on it as on the sea, and the
  // outlines keep to the land, as the sea's edge does at street zoom
  const wp = (sd != null || S.sel.level === "state" || (S.hover && S.hover.kind === "div")) ? waterWet(m) : null;
  const wet = wp && wp.wet, land = wp && wp.land;
  if (sea && sea.sa > 0.5 && (sd != null || S.sel.level === "state")) {
    veilSea(sd, sd != null ? th.veil : th.veil * 0.85);
  } else if (sd != null) {
    const v = new Path2D(); v.rect(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2); v.addPath(P(sd));
    for (const q of m.isl || []) if (q.owner === sd) v.addPath(q.mpath);
    ctx.fillStyle = css(th.bg, th.veil); ctx.fill(v, "evenodd");
    if (wet) { ctx.save(); ctx.clip(P(sd)); ctx.fill(wet, "evenodd"); ctx.restore(); }
  } else if (S.sel.level === "state") {
    ctx.fillStyle = css(th.bg, th.veil * 0.85);
    // (the sea is left clear with a state open, the water in the other states' seats too)
    if (land) { ctx.save(); ctx.clip(land, "evenodd"); }
    for (const d of m.divs) if (d.st !== S.sel.st) ctx.fill(P(d.i));
    for (const q of m.isl || []) if (q.owner == null || m.divs[q.owner].st !== S.sel.st) ctx.fill(q.mpath);
    if (land) ctx.restore();
  }
  // a seat's outline takes in its islands; its coast is left to the sea's edge where Esri's draws it
  const outline = (i) => {
    if (land) { ctx.save(); ctx.clip(land, "evenodd"); }
    if (sea && sea.sa > 0.5) ctx.stroke(g.edgeOf(i));
    else { ctx.stroke(P(i)); for (const q of m.isl || []) if (q.owner === i) ctx.stroke(q.mpath); }
    if (land) ctx.restore();
  };
  const h = S.hover;
  if (h && h.kind === "div" && h.i !== sd) { ctx.strokeStyle = css(th.ink, 0.9); ctx.lineWidth = 1.6 / T.k; outline(h.i); }
  if (sd != null) { ctx.strokeStyle = css(th.ink); ctx.lineWidth = 2.2 / T.k; outline(sd); }
  ctx.restore();
}

/* ----- the year morph -----
   From one election to another the seats reshape where their boundaries moved
   and recolour as they go. A seat both elections have (by name, else a renamed
   seat by where it lies) has its outline eased from the old to the new, both
   sampled at the union of their own corners so neither end is cut, and its
   colour blended in OKLab; a seat only the new election has comes up beneath
   its neighbours as they give way to it, and one only the old had is covered
   as they take it in. The outlines move together, so neighbours keep meeting;
   the colours sweep the map the way time runs - west to east going forward,
   east to west going back - with a soft sheen on the sweep's front.
   A federal and a state frame share no seats: there the old map fades as the
   new comes up, the camera flying between their frames (setYear). Every
   frame shares one projection but for its scale and offset (loadYear), so one
   frame's plane maps onto another's by a scale and a shift. */
const SWEEP = 0.42;        // of the morph's run, how far behind the first seat the last starts
let ymorph = null;         // the morph under way
const morphCache = new Map();
let ywait = null;          // an election loading: the sheen runs over the old map until it lands
let ovA = 1;               // the booths' and labels' strength: they come up as a morph ends
const jurOf = (y) => YEAR_JUR[y] || "fed";
// the map from one year's plane to another's, and the cameras that show the same ground in each
function frameMap(from, to) {
  const ko = from.proj.scale(), kn = to.proj.scale(), [ox, oy] = from.proj.translate(), [nx, ny] = to.proj.translate(), a = kn / ko;
  return { a, bx: nx - a * ox, by: ny - a * oy };
}
const viaFrame = (t, A) => d3.zoomIdentity.translate(t.x + t.k * A.bx, t.y + t.k * A.by).scale(t.k * A.a);
const intoFrame = (t, A) => d3.zoomIdentity.translate(t.x - (t.k * A.bx) / A.a, t.y - (t.k * A.by) / A.a).scale(t.k / A.a);
// draw under another camera (the old year's, on the new year's plane)
function withT(t, fn) { const keep = T; T = t; try { fn(); } finally { T = keep; } }

const ringArea = (r) => { let s = 0; const n = r.length; for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; s += r[i] * r[j + 1] - r[j] * r[i + 1]; } return s / 2; };
const ringMid = (r) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); } return [(x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0)]; };
const ringRev = (r) => { const o = new Float64Array(r.length); for (let i = 0; i < r.length; i += 2) { o[r.length - 2 - i] = r[i]; o[r.length - 1 - i] = r[i + 1]; } return o; };
// a ring's corners by the share of its perimeter they sit at
function ringCum(r) {
  const n = r.length / 2, c = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; c[i + 1] = c[i] + Math.hypot(r[2 * j] - r[2 * i], r[2 * j + 1] - r[2 * i + 1]); }
  const L = c[n] || 1;
  for (let i = 0; i <= n; i++) c[i] /= L;
  return c;
}
// the ring's points at the perimeter shares fs (each in [0, 1))
function ringAt(r, c, fs, out) {
  const n = r.length / 2;
  for (let s = 0; s < fs.length; s++) {
    const f = fs[s];
    let lo = 0, hi = n - 1;
    while (lo < hi) { const md = (lo + hi + 1) >> 1; if (c[md] <= f) lo = md; else hi = md - 1; }
    const k = lo, j = (k + 1) % n, seg = c[k + 1] - c[k], u = seg > 0 ? (f - c[k]) / seg : 0;
    out[2 * s] = r[2 * k] + (r[2 * j] - r[2 * k]) * u; out[2 * s + 1] = r[2 * k + 1] + (r[2 * j + 1] - r[2 * k + 1]) * u;
  }
  return out;
}
// two rings as one point list each, matched point to point: the new ring is turned
// to start where the old one does (the turn that moves the points least), and both
// are sampled at every corner of either
const sameRing = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-3) return false; return true; };
function ringPair(a, b) {
  // (a ring the two elections share - most islands, most coasts - stays as it is)
  if (sameRing(a, b)) { const r = Float32Array.from(b); return { a: r, b: r }; }
  if (Math.sign(ringArea(a)) !== Math.sign(ringArea(b))) b = ringRev(b);
  const ca = ringCum(a), cb = ringCum(b);
  const even = (N) => Float64Array.from({ length: N }, (_, k) => k / N);
  // the turn o (in N-ths of the perimeter) that moves N even samples least; the new
  // ring's samples run twice round, so no wrap inside the loop
  const fit = (N, lo, hi) => {
    const sa = ringAt(a, ca, even(N), new Float64Array(2 * N)), sb = ringAt(b, cb, even(N), new Float64Array(4 * N));
    sb.copyWithin(2 * N, 0, 2 * N);
    let best = lo, bd = Infinity;
    for (let o = lo; o <= hi; o++) {
      const off = 2 * (((o % N) + N) % N);
      let d = 0;
      for (let k = 0; k < 2 * N && d < bd; k += 2) { const dx = sa[k] - sb[k + off], dy = sa[k + 1] - sb[k + off + 1]; d += dx * dx + dy * dy; }
      if (d < bd) { bd = d; best = o; }
    }
    return best / N;
  };
  // the turn found coarsely, then finely about it; a small ring needs few samples
  const n0 = clamp((a.length + b.length) >> 2, 8, 32), n1 = n0 * 6;
  const o1 = fit(n0, 0, n0 - 1), phi = (fit(n1, Math.round(o1 * n1) - 4, Math.round(o1 * n1) + 4) + 1) % 1;
  const fb = Array.from(cb.subarray(0, cb.length - 1), (f) => (f - phi + 1) % 1);
  const fs = Float64Array.from(new Set([...ca.subarray(0, ca.length - 1), ...fb, 0])).sort();
  const pa = ringAt(a, ca, fs, new Float32Array(2 * fs.length));
  const pb = ringAt(b, cb, fs.map((f) => (f + phi) % 1), new Float32Array(2 * fs.length));
  return { a: pa, b: pb };
}
// a seat's polygons on the new plane, eased point for point; a piece with no partner
// (an island one election drew and the other didn't) grows from or shrinks to its middle
function seatMorph(pa, pb) {
  const A = pa.map((p) => ({ r: p.outer, m: ringMid(p.outer), ar: Math.abs(ringArea(p.outer)), used: false }));
  const B = pb.map((p) => ({ r: p.outer, m: ringMid(p.outer), ar: Math.abs(ringArea(p.outer)) })).sort((p, q) => q.ar - p.ar);
  A.sort((p, q) => q.ar - p.ar);
  const rings = [];
  B.forEach((q, k) => {
    let best = null, bd = Infinity;
    for (const p of A) {
      if (p.used) continue;
      const d = Math.hypot(p.m[0] - q.m[0], p.m[1] - q.m[1]);
      if ((k === 0 && p === A[0]) || (d < 0.6 * (p.m[2] + q.m[2]) && d < bd)) { best = p; bd = d; if (k === 0) break; }
    }
    if (best) { best.used = true; rings.push(ringPair(best.r, q.r)); }
    else rings.push({ b: Float32Array.from(q.r), cx: q.m[0], cy: q.m[1] });
  });
  for (const p of A) if (!p.used) rings.push({ a: Float32Array.from(p.r), cx: p.m[0], cy: p.m[1] });
  const holes = [];
  for (const p of pb) for (const h of p.holes) holes.push(h);
  return { rings, holes };
}
function morphPath(sm, u) {
  const p = new Path2D();
  for (const q of sm.rings) {
    if (q.a && q.b) {
      const A = q.a, B = q.b;
      for (let i = 0; i < A.length; i += 2) { const x = A[i] + (B[i] - A[i]) * u, y = A[i + 1] + (B[i + 1] - A[i + 1]) * u; if (i) p.lineTo(x, y); else p.moveTo(x, y); }
    } else {
      const R = q.a || q.b, s = q.a ? 1 - u : u;
      if (s <= 0.001) continue;
      for (let i = 0; i < R.length; i += 2) { const x = q.cx + (R[i] - q.cx) * s, y = q.cy + (R[i + 1] - q.cy) * s; if (i) p.lineTo(x, y); else p.moveTo(x, y); }
    }
    p.closePath();
  }
  for (const h of sm.holes) { for (let i = 0; i < h.length; i += 2) (i ? p.lineTo : p.moveTo).call(p, h[i], h[i + 1]); p.closePath(); }
  return p;
}
const sameRings = (pa, pb) => pa.length === pb.length && pa.every((p, k) => sameRing(p.outer, pb[k].outer));
const onPlane = (ps, A) => ps.map((p) => {
  const f = (r) => { const o = new Float64Array(r.length); for (let i = 0; i < r.length; i += 2) { o[i] = A.a * r[i] + A.bx; o[i + 1] = A.a * r[i + 1] + A.by; } return o; };
  return { outer: f(p.outer), holes: p.holes.map(f) };
});
const bbOn = (b, A) => b && [[A.a * b[0][0] + A.bx, A.a * b[0][1] + A.by], [A.a * b[1][0] + A.bx, A.a * b[1][1] + A.by]];
const bbIoU = (p, q) => {
  const ix = Math.max(0, Math.min(p[1][0], q[1][0]) - Math.max(p[0][0], q[0][0])), iy = Math.max(0, Math.min(p[1][1], q[1][1]) - Math.max(p[0][1], q[0][1]));
  const ar = (b) => (b[1][0] - b[0][0]) * (b[1][1] - b[0][1]), i = ix * iy;
  return i / (ar(p) + ar(q) - i || 1);
};
// at street zoom the seats keep the new election's lines from the start, under its streets,
// and only their colours turn (the lens change's fade, from each seat's colour at the old
// election); a seat new to the election turns from its own colour, so nothing flashes
function carryColours(from, to) {
  if (reduceMotion || !from || !to || from === to || jurOf(from.year) !== jurOf(to.year) || !from.divCol || !to.divCol) return;
  for (const y of Object.values(Y)) if (y) { y.prevDivCol = y.prevBoothCol = null; }
  to.prevDivCol = to.divs.map((d, i) => { const j = from.byName.get(d.n); return j != null && from.divCol[j] ? from.divCol[j] : to.divCol[i]; });
  fade = { t0: performance.now(), dur: 700 };
  schedule();
}
// to: the year now shown, from the one before; T1 the camera the map is going to; dir +1
// going forward in time, -1 back. False where it can't run (the streets, reduced motion)
function startYearMorph(from, to, T1, dir) {
  ymorph = null;
  if (reduceMotion || !from || !to || from === to || !from.geo || !to.geo || !Wpx) return false;
  if (T1.k >= STREETS.k0 || T.k >= STREETS.k0) return false;
  // a Handbook frame's lossless rings morph for seconds — its transitions ride
  // the colour sweep alone (carryColours is already running it)
  if (HANDBOOK_YEARS.has(from.year) || HANDBOOK_YEARS.has(to.year)) return false;
  const A = frameMap(from, to), cross = jurOf(from.year) !== jurOf(to.year);
  const hi = T1.k > K_HI && from.geoHi && to.geoHi;
  const go = hi ? from.geoHi : from.geo, gn = hi ? to.geoHi : to.geo;
  const n = to.divs.length, pair = new Int32Array(n).fill(-1);
  if (!cross) {
    const took = new Set();
    for (let i = 0; i < n; i++) { const j = from.byName.get(to.divs[i].n); if (j != null && go.bb[j] && gn.bb[i]) { pair[i] = j; took.add(j); } }
    // a renamed seat (Denison to Clark, Batman to Cooper): the left-over seats that sit on each other
    const cand = [];
    for (let i = 0; i < n; i++) {
      if (pair[i] >= 0 || !gn.bb[i]) continue;
      for (let j = 0; j < from.divs.length; j++) {
        if (took.has(j) || !go.bb[j]) continue;
        const o = bbIoU(gn.bb[i], bbOn(go.bb[j], A)); if (o > 0.35) cand.push([o, i, j]);
      }
    }
    cand.sort((p, q) => q[0] - p[0]);
    for (const [, i, j] of cand) if (pair[i] < 0 && !took.has(j)) { pair[i] = j; took.add(j); }
  }
  // the view the morph ends on, padded: seats out of it change colour only
  const pad = 40 / T1.k, vx0 = -T1.x / T1.k - pad, vy0 = -T1.y / T1.k - pad, vx1 = (Wpx - T1.x) / T1.k + pad, vy1 = (Hpx - T1.y) / T1.k + pad;
  const seen = (b) => b && !(b[1][0] < vx0 || b[0][0] > vx1 || b[1][1] < vy0 || b[0][1] > vy1);
  const seats = new Array(n), lag = new Float32Array(n);
  // the outlines' pairings kept for the last few changes of election, so walking back and forth costs nothing
  const ck = `${from.year}>${to.year}${hi ? "+" : ""}`;
  let cache = morphCache.get(ck);
  if (!cache) { cache = new Map(); morphCache.set(ck, cache); if (morphCache.size > 6) morphCache.delete(morphCache.keys().next().value); }
  for (let i = 0; i < n; i++) {
    const b = gn.bb[i];
    if (b) {
      const xn = clamp((((b[0][0] + b[1][0]) / 2) * T1.k + T1.x) / Wpx, 0, 1), yn = clamp((((b[0][1] + b[1][1]) / 2) * T1.k + T1.y) / Hpx, 0, 1);
      lag[i] = SWEEP * (0.8 * (dir < 0 ? 1 - xn : xn) + 0.2 * yn);
    }
    const j = pair[i], cn = to.divCol[i];
    if (j < 0) { seats[i] = { kind: "new", cn }; continue; }
    const co = from.divCol[j], s = { kind: "same", co, cn, la: co && cn ? rgb2lab(co) : null, lb: co && cn ? rgb2lab(cn) : null };
    seats[i] = s;
    if (!seen(b) && !seen(bbOn(go.bb[j], A))) continue;
    let sm = cache.get(i);
    if (sm === undefined) {
      const pa = go.polys(j), pb = gn.polys(i), pA = pa && pb ? onPlane(pa, A) : null;
      sm = !pA || sameRings(pA, pb) ? null : seatMorph(pA, pb);
      cache.set(i, sm);
    }
    if (sm) { s.kind = "morph"; s.sm = sm; }
  }
  ymorph = { from, to, A, cross, g: gn, seats, lag, dir, pair, t0: performance.now(), dur: cross ? 1350 : 1200, cur: new Array(n) };
  schedule();
  return true;
}
// a seat's colour runs on the sweep; every outline moves at once, in the run's middle
const morphU = (mo, i, t) => ease(clamp((t - mo.lag[i]) / (1 - SWEEP), 0, 1));
const shapeU = (t) => ease(clamp((t - 0.12) / 0.76, 0, 1));
// a seat only one side has comes up on the sweep (quickly: there may be bare paper beneath)
const newA = (mo, u) => (mo.cross ? smooth(0, 0.6, u) : u);
function morphColor(s, u) {
  if (!s.co || !s.cn) return u < 0.5 ? s.co : s.cn;
  if (u <= 0) return s.co; if (u >= 1) return s.cn;
  return lab2rgb([lerp(s.la[0], s.lb[0], u), lerp(s.la[1], s.lb[1], u), lerp(s.la[2], s.lb[2], u)]);
}
// the sheen: a soft band of light across the land at d (the sweep's own measure, 0 at the
// side it starts from to 1 at the far side), at strength a; drawn over what is painted only
function sheen(d, dir, a) {
  if (a <= 0.002) return;
  const th = TH, gx = (dir < 0 ? -0.8 : 0.8) / Wpx, gy = 0.2 / Hpx, gl = Math.hypot(gx, gy), nx = gx / gl, ny = gy / gl;
  // the point at d on the stage's mid-height, and the band's half-width along the sweep
  const px = ((dir < 0 ? 1 - (d - 0.1) / 0.8 : (d - 0.1) / 0.8)) * Wpx, py = Hpx / 2, hw = 0.075 / gl;
  const dark = lumL(th.bg) < 0.5, c = dark ? th.ink : th.bg;
  const grad = ctx.createLinearGradient(px - nx * hw, py - ny * hw, px + nx * hw, py + ny * hw);
  grad.addColorStop(0, css(c, 0)); grad.addColorStop(0.5, css(c, (dark ? 0.16 : 0.4) * a)); grad.addColorStop(1, css(c, 0));
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = grad; ctx.fillRect(0, 0, Wpx, Hpx);
  ctx.restore();
}
// the wait for an election's data: the band crosses the old map, again and again
function waitSheen(now) {
  const w = ywait, e = now - w.t0 - 140;
  if (e <= 0) return;
  const ph = (e / 1300) % 1;
  sheen(-0.15 + 1.3 * ph, w.dir, 0.7 * Math.min(1, e / 300) * Math.sin(Math.PI * ph));
}
// the old election's polling places, going as the new ones come (ovA): drawn on the old
// plane with the open seat as it was then
function drawOldBooths(mo, t) {
  const a = 1 - smooth(0, 0.35, t), old = mo.from, sd = selDiv(), keep = S.sel;
  if (a <= 0 || mo.cross) return;
  const j = sd != null ? mo.pair[sd] : -1;
  S.sel = j >= 0 ? { level: "div", st: old.divs[j].st, div: j } : sd != null ? { level: "aus" } : keep;
  ovA = a;
  try { withT(viaFrame(T, mo.A), () => drawBooths(old)); } finally { S.sel = keep; ovA = 1; }
}
function drawYearMorph(mo, t) {
  const m = mo.to, old = mo.from, th = TH, now = performance.now(), g = mo.g;
  const Co = viaFrame(T, mo.A);
  // under it all, the old map: on a change of frame it fades as the new comes up
  const oldA = mo.cross ? 1 - smooth(0.3, 0.92, t) : 1;
  if (oldA > 0) withT(Co, () => drawGeo(old, oldA));
  ctx.save();
  ctx.setTransform(dpr * T.k, 0, 0, dpr * T.k, dpr * T.x, dpr * T.y);
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  const pat = hatch(); pat.setTransform(new DOMMatrix().scale(1 / (dpr * T.k)));
  const [x0, y0, x1, y1] = viewBox(), filt = filtersOn();
  const quiet = (i, c) => { const qn = quietness(i, now); return c && qn > 0 ? towards(c, th.bg, qn) : c; };
  const us = new Float32Array(m.divs.length), su = shapeU(t), sd = selDiv();
  // the seats new to this election beneath, then the rest, the open seat last (over
  // whatever its neighbours' moving outlines cut across)
  const order = [];
  for (const pass of ["new", "same", "morph"]) for (let i = 0; i < m.divs.length; i++) if (mo.seats[i].kind === pass && i !== sd) order.push(i);
  if (sd != null) order.push(sd);
  for (const i of order) {
    const s = mo.seats[i], u = (us[i] = morphU(mo, i, t));
    const p = (mo.cur[i] = s.kind === "morph" ? morphPath(s.sm, su) : g.paths[i]);
    if (s.kind !== "morph" && !inBox(g.bb[i], x0, y0, x1, y1)) continue;
    const c = quiet(i, s.kind === "new" ? s.cn : morphColor(s, u));
    ctx.globalAlpha = s.kind === "new" ? newA(mo, u) : 1;
    ctx.fillStyle = c ? css(c) : pat; ctx.fill(p, "evenodd");
    if (filt && !passes(m, i)) { ctx.globalAlpha *= u; ctx.fillStyle = css(th.bg, 0.8); ctx.fill(p, "evenodd"); }
  }
  // the islands where they lie, in their seat's colour as it turns
  for (const q of m.isl || []) {
    if (!inBox(q.mbb, x0, y0, x1, y1)) continue;
    const s = q.owner != null ? mo.seats[q.owner] : null, u = q.owner != null ? us[q.owner] : 1;
    const c = s ? quiet(q.owner, s.kind === "new" ? s.cn : morphColor(s, u)) : th.nodata;
    ctx.globalAlpha = s && s.kind === "new" ? newA(mo, u) : mo.cross ? smooth(0, 0.7, t) : 1;
    ctx.fillStyle = c ? css(c) : pat; ctx.fill(q.mpath);
  }
  ctx.globalAlpha = 1;
  sheen((t - (1 - SWEEP) / 2) / SWEEP, mo.dir, Math.sin(Math.PI * t));
  // the borders as they stand mid-change: each seat's own outline in the paper's colour
  // (the borders between states never move but between frames)
  ctx.setTransform(dpr * T.k, 0, 0, dpr * T.k, dpr * T.x, dpr * T.y);
  ctx.strokeStyle = css(th.seam, th.seamA); ctx.lineWidth = seamW(T.k) / T.k;
  for (let i = 0; i < m.divs.length; i++) {
    const s = mo.seats[i], p = mo.cur[i]; if (!p || (s.kind !== "morph" && !inBox(g.bb[i], x0, y0, x1, y1))) continue;
    ctx.globalAlpha = s.kind === "new" ? newA(mo, us[i]) : 1; ctx.stroke(p);
  }
  ctx.globalAlpha = mo.cross ? smooth(0.15, 0.85, t) : 1;
  ctx.strokeStyle = css(th.seam, th.stateA); ctx.lineWidth = 1.3 / T.k; ctx.stroke(g.meshState);
  ctx.strokeStyle = css(th.coast, 0.55); ctx.lineWidth = 0.7 / T.k; ctx.stroke(g.coast);
  for (const q of m.isl || []) ctx.stroke(q.mpath);
  ctx.restore();
  // (the water in the new election's seats, cut as they settle: drawWater)
  if (!S.waterOff) drawWater(m, 1, null, 0);
}

// A booth's dot. Its size is a 1,000-vote booth's radius times the square
// root of its votes over 1,000 (area true), damped to a fourth root past
// 4,000 so the biggest early-voting centres stay on the map, capped at 2.5x
// (9,800 votes). That base radius tracks how far apart the inner cities'
// booths sit on screen (BOOTH_GAP, the 2025 inner-metropolitan median
// distance to the nearest booth, in map units): small dots at city zoom,
// where the booths crowd, growing to 9px from suburb zoom in. Below city
// zoom only an opened seat's booths show, with room to spare, so the floors
// rise there and a rural seat's small booths stay visible.
const BOOTH_GAP = 0.158;
const roomy = () => 1 - smooth(K_ALL * 0.4, K_ALL * 0.9, T.k);
const dotBase = () => Math.min(9, Math.max(2.6 + 1.9 * roomy(), 0.34 * BOOTH_GAP * T.k));
// Size by recorded formal votes when the source has no informal count.
const boothSizeVotes = (b, j) => Number.isFinite(b.votes[j]) ? b.votes[j] : b.formal[j];
const voteScale = (v) => Math.min(2.5, v <= 4000 ? Math.sqrt(v / 1000) : 2 * Math.pow(v / 4000, 0.25));
const rad = (votes) => Math.max(1.6 + 0.6 * roomy(), dotBase() * voteScale(votes));
// the paper ring that parts overlapping dots, thinner on the small ones
const halo = (r) => clamp(0.18 * r + 0.5, 0.8, 1.6);
// every seat's booths come up over the zoom's last stretch to city zoom
// (K_ALL, where the key and the hint turn to them), not all in one frame
const K_IN = K_ALL * 0.8;
const boothIn = () => smooth(K_IN, K_ALL, T.k);
function visibleBooths(m) {
  const b = m.booth, out = [], sd = selDiv();
  if (sd == null && T.k < K_IN) return out;
  const [x0, y0, x1, y1] = viewBox(), pad = 24 / T.k;
  if (sd != null) for (const j of b.byDiv[sd]) if (!Number.isNaN(b.x[j]) && surfacePlaceShown(m, j)) out.push(j);
  // (a surface, or the census areas' own ground, is the reading of the whole ground:
  // only an opened seat lays its own places on either)
  if (T.k >= K_IN && drawOf(m) !== "surface" && drawOf(m) !== "areas") for (let j = 0; j < b.n; j++) {
    if (b.d[j] === sd || b.ty[j] !== 1) continue;
    const x = b.x[j], y = b.y[j];
    if (Number.isNaN(x) || x < x0 - pad || x > x1 + pad || y < y0 - pad || y > y1 + pad) continue;
    out.push(j);
  }
  out.sort((a, c) => boothSizeVotes(b, c) - boothSizeVotes(b, a));
  return out;
}
function boothShape(g, ty, x, y, r) {
  g.beginPath();
  if (ty === 5) { const s = r * 0.92; if (g.roundRect) g.roundRect(x - s, y - s, 2 * s, 2 * s, s * 0.32); else g.rect(x - s, y - s, 2 * s, 2 * s); }
  else g.arc(x, y, r, 0, Math.PI * 2);
}
function drawBooths(m) {
  if (ballNow > 0) { m._vis = []; drawBalloons(m, ballNow); return; }
  const list = visibleBooths(m); m._vis = list;
  if (!list.length) return;
  const b = m.booth, th = TH, sd = selDiv();
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pat = hatch(); pat.setTransform(new DOMMatrix().scale(1 / dpr));
  const rf = S.f.range && S.listUnit === "booths" ? S.f.range : null, rise = boothIn();
  for (const j of list) {
    const x = b.x[j] * T.k + T.x, y = b.y[j] * T.k + T.y, r = rad(boothSizeVotes(b, j));
    if (x < -r || y < -r || x > Wpx + r || y > Hpx + r) continue;
    let a = sd != null && b.d[j] !== sd ? 0.5 * rise : b.d[j] === sd ? 1 : rise;
    if (rf && !inRange(boothColValue(m, j, rf.key), rf)) a *= 0.2;
    ctx.globalAlpha = a * ovA;
    boothShape(ctx, b.ty[j], x, y, r + halo(r)); ctx.fillStyle = css(th.bg); ctx.fill();
    const c = fillBooth(m, j);
    boothShape(ctx, b.ty[j], x, y, r); ctx.fillStyle = c ? css(c) : pat; ctx.fill();
  }
  ctx.globalAlpha = ovA;
  const ring = (j, w, col) => { const x = b.x[j] * T.k + T.x, y = b.y[j] * T.k + T.y, r = rad(boothSizeVotes(b, j)); boothShape(ctx, b.ty[j], x, y, r + 2.4); ctx.lineWidth = w; ctx.strokeStyle = css(col); ctx.stroke(); };
  if (S.hover && S.hover.kind === "booth" && surfacePlaceShown(m, S.hover.i)) ring(S.hover.i, 1.6, th.ink);
  if (S.sel.level === "booth" && !Number.isNaN(b.x[S.sel.booth]) && surfacePlaceShown(m, S.sel.booth)) ring(S.sel.booth, 2.4, th.ink);
  ctx.restore();
}

// WCAG contrast of two rgb colours (1-21)
const relLum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const contrastOf = (a, b) => { const x = relLum(a), y = relLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
function drawLabels(m) {
  // (the Dawn page's bar, key and buttons stand on the map: no name goes under them)
  const th = TH, placed = islDrawn.map((c) => c.box).concat(dawnOn() ? dmFurniture() : []), now = performance.now();
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = ovA;
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
  // ground = the colour the label sits on: light ground takes ink with a soft
  // paper halo, dark ground takes near-white with a faint shadow
  const put = (txt, x, y, size, weight, ground, tone, force) => {
    ctx.font = `${weight} ${size}px ${SANS}`;
    const w = ctx.measureText(txt).width, r = [x - w / 2 - 3, y - size / 2 - 2, x + w / 2 + 3, y + size / 2 + 2];
    if (!force) {
      if (r[0] < 2 || r[2] > Wpx - 2 || r[1] < 2 || r[3] > Hpx - 2) return false;
      for (const q of placed) if (!(r[2] < q[0] || r[0] > q[2] || r[3] < q[1] || r[1] > q[3])) return false;
    }
    placed.push(r);
    const dark = lumL(ground) < 0.6;
    if (dark) { ctx.lineWidth = 2.4; ctx.strokeStyle = "rgba(0,0,0,0.22)"; ctx.strokeText(txt, x, y); ctx.fillStyle = "rgba(255,255,255,0.96)"; }
    else if ((!tone || tone === th.ink2 || tone === th.ink) && contrastOf(tone || th.ink2, ground) < 4.5) {
      // the page's ink can't hold on a bright fill (the dark page's light grey on One Nation's
      // orange, its halo of the same fill no help): the towns' lettering, a weight lighter
      ctx.lineWidth = 3; ctx.strokeStyle = th.dark ? "#000" : "#fff"; ctx.strokeText(txt, x, y); ctx.fillStyle = th.dark ? "#fff" : "#000";
    } else { ctx.lineWidth = 2.6; ctx.strokeStyle = css(ground, 0.85); ctx.strokeText(txt, x, y); ctx.fillStyle = css(tone || th.ink2); }
    ctx.fillText(txt, x, y);
    return true;
  };
  const sd = selDiv(), b = m.booth;
  // (a surface's ground changes under a label, so it takes the lettering that holds on anything)
  const dw = drawOf(m);
  const groundOf = (i) => { if (dw === "surface" || dw === "areas") return th.dark ? [120, 120, 120] : [190, 190, 190]; const c = dw === "balloons" ? th.nodata : fillDiv(m, i); if (!c) return th.nodata; let g = towards(c, th.bg, quietness(i, now)); if (sd != null && i !== sd) g = towards(g, th.bg, th.veil); return g; };
  if (S.sel.level === "booth" && !Number.isNaN(b.x[S.sel.booth]) && surfacePlaceShown(m, S.sel.booth)) {
    const j = S.sel.booth; put(dn(b.name[j]), b.x[j] * T.k + T.x, b.y[j] * T.k + T.y - rad(boothSizeVotes(b, j)) - 13, 13, 600, groundOf(sd), th.ink, true);
  }
  // the towns: ahead of the seats' names while the view is wide (a city names
  // the country, a seat named for it gives way), after the polling places closer in
  const tw = townScale(), wide = tw > 0 && tw < TOWN_FIRST, town = new Set(), seatNm = new Set(), since = new Map();
  const townsOn = !S.townsOff; // the legend strip's City-names toggle zeroes the lot
  // the labels' click targets for this pass; and the picked town's white edge under its ringed name
  townHits.length = 0;
  if (tw > 0 && townPick >= 0) drawUrban();
  // a town chosen in the search goes first of all, ringed, at any zoom
  if (townsOn && tw > 0 && townPick >= 0) drawTowns(m, placed, seatNm, town, [], since, townPick);
  if (townsOn && wide) drawTowns(m, placed, seatNm, town, [], since);
  if (T.k >= 2.3) {
    const g = geoOf(m), cand = [];
    for (const d of m.divs) {
      if (town.has(d.n.toLowerCase())) continue;
      if (d.i === sd && T.k > 20) continue;
      if (S.sel.level === "state" && d.st !== S.sel.st) continue;
      const bb = g.bb[d.i]; if (!bb) continue;
      const w = (bb[1][0] - bb[0][0]) * T.k, h = (bb[1][1] - bb[0][1]) * T.k;
      if (w < 52 || h < 20) continue;
      const x = d.lpx * T.k + T.x, y = d.lpy * T.k + T.y;
      if (x < -60 || x > Wpx + 60 || y < -30 || y > Hpx + 30) continue;
      cand.push({ d, x, y, a: w * h });
    }
    cand.sort((p, q) => (q.d.i === sd) - (p.d.i === sd) || q.a - p.a);
    for (const c of cand) if (put(dn(c.d.n), c.x, c.y, c.d.i === sd ? 13.5 : 12, c.d.i === sd ? 600 : 500, groundOf(c.d.i), sd != null && c.d.i !== sd ? th.ink3 : th.ink2)) seatNm.add(c.d.n.toLowerCase());
  }
  // an island where it lies: its name over its north coast once it shows (under
  // its south coast where the way back holds the top)
  for (const el of [backBtn, nearEl, $("#credit"), $("#zoomer"), $("#filterpill")]) if (!el.hidden) placed.push([el.offsetLeft - 4, el.offsetTop - 4, el.offsetLeft + el.offsetWidth + 4, el.offsetTop + el.offsetHeight + 4]);
  // (and the year's stamp while it shows, which the waters' names and the lines' degrees keep clear of)
  if (stampEl.classList.contains("on")) placed.push([stampEl.offsetLeft - 4, stampEl.offsetTop - 4, stampEl.offsetLeft + stampEl.offsetWidth + 4, stampEl.offsetTop + stampEl.offsetHeight + 4]);
  for (const q of m.isl || []) {
    const x0 = q.mbb[0][0] * T.k + T.x, x1 = q.mbb[1][0] * T.k + T.x, y0 = q.mbb[0][1] * T.k + T.y, y1 = q.mbb[1][1] * T.k + T.y;
    if (x1 - x0 < 30 || x1 < 0 || x0 > Wpx || y0 > Hpx) continue;
    // clear of the island's own polling places (which stay free for their own names)
    const n0 = placed.length;
    for (const j of q.booths) { if (Number.isNaN(b.x[j])) continue; const x = b.x[j] * T.k + T.x, y = b.y[j] * T.k + T.y, r = rad(boothSizeVotes(b, j)) + 2; placed.push([x - r, y - r, x + r, y + r]); }
    const on = put(q.name, (x0 + x1) / 2, Math.max(y0 - 13, 12), 13, 600, th.bg, th.ink2) || put(q.name, (x0 + x1) / 2, Math.min(y1 + 13, Hpx - 12), 13, 600, th.bg, th.ink2);
    placed.splice(n0, placed.length - n0 - (on ? 1 : 0));
  }
  if (m._vis && m._vis.length && T.k > K_BLAB) {
    let n = 0;
    for (const j of m._vis) {
      if (n > 120) break;
      if (S.sel.level === "booth" && j === S.sel.booth) continue;
      const x = b.x[j] * T.k + T.x, y = b.y[j] * T.k + T.y;
      if (x < 0 || y < 0 || x > Wpx || y > Hpx) continue;
      // (a polling place named for its town takes the name: the town's own label gives way)
      if (put(dn(b.name[j].replace(" early voting centre", " (early)")), x, y - rad(boothSizeVotes(b, j)) - 9, 11, 400, groundOf(b.d[j]), sd != null && b.d[j] !== sd ? th.faint : th.ink2)) { n++; seatNm.add(b.name[j].replace(" early voting centre", "").toLowerCase()); }
    }
  }
  // every booth's dot, which the towns' and the streets' names keep clear of
  const obst = [];
  for (const j of m._vis || []) {
    const x = b.x[j] * T.k + T.x, y = b.y[j] * T.k + T.y, r = rad(boothSizeVotes(b, j)) + 2;
    if (x > -r && y > -r && x < Wpx + r && y < Hpx + r) obst.push([x - r, y - r, x + r, y + r]);
  }
  if (townsOn && tw > 0 && !wide) drawTowns(m, placed, seatNm, town, obst, since);
  townSince = since;
  // the waters' names, after everything named on the land (it keeps its room first)
  drawSeaNames(m, placed);
  drawWaterNames(m, placed, obst);
  // the streets' own names last, clear of every label above and every booth
  const sA = streetK();
  if (sA > 0.02 && streetDrawn.length) drawStreetNames(placed, obst, sA);
  ctx.restore();
}

/* ----- the waters' names -----
   The oceans, seas, gulfs, straits and the big bays, set as an atlas sets
   them: italic, in the sea's own deeper blue, each line along the parallel
   through its spot, so every name curves with the lines of latitude beneath
   it (and a gulf that runs north-south along its own length). Sentence case,
   never spaced capitals. A name shows only where all of it lies on open
   water with a little room to spare, read off a coarse mask of the land
   (seaMaskOf: the frame's seats and islands, and the country beneath a
   state's frame), and only where it meets no other label; it tries its
   spots in turn, so a name the view has cut off can move to another stretch
   of its water. Each fades in as the town names do, and all of them give way
   to Esri's own names of the waters as the streets come in.
   Each entry: the name (lines split at \n), its size in px, then its spots
   ([lon, lat], or [lon, lat, deg]: a name laid along a gulf, its line at deg
   anticlockwise from the parallel). */
/* @sea-names-begin */
const SEA_NAMES = [
  ["Indian Ocean", 18, [[109.5, -31], [111, -37.5], [113.5, -16.5], [115.5, -13], [109.5, -44], [106, -24]]],
  ["Southern Ocean", 18, [[124, -40.6], [133, -41.2], [118, -39.5], [140, -45]]],
  ["Pacific Ocean", 18, [[166, -30], [162, -24]]],
  ["Coral Sea", 15.5, [[153.6, -17.5], [151.5, -13.5], [155.5, -21.5]]],
  ["Tasman Sea", 15.5, [[156.5, -39.5], [152.9, -40.9], [151, -45], [156.5, -35], [159.5, -42], [161, -32]]],
  ["Arafura Sea", 15.5, [[135.5, -9.7], [138.8, -10.2], [133, -9.4]]],
  ["Timor Sea", 15.5, [[126.4, -11.6], [124.5, -12.6], [128.5, -10.6]]],
  ["Great Australian\nBight", 14.5, [[130.6, -34.2], [129.5, -33.8], [132.2, -34.6]]],
  ["Gulf of\nCarpentaria", 14.5, [[139.2, -14.3], [138.8, -13.2]]],
  ["Joseph Bonaparte\nGulf", 13, [[128.5, -13.95], [128.7, -13.3]]],
  ["Bass Strait", 13.5, [[146.1, -39.75], [145.2, -39.6], [147, -39.65]]],
  ["Torres Strait", 13, [[142.4, -10.05]]],
  ["Van Diemen Gulf", 12.5, [[131.95, -11.95]]],
  ["Spencer Gulf", 13, [[137.18, -34.15, 70], [137.0, -34.6, 70]]],
  ["Gulf St Vincent", 12.5, [[138.07, -34.95, 81], [138.1, -34.7, 81]]],
  ["Investigator Strait", 12, [[137.35, -35.45]]],
  ["Port Phillip", 12.5, [[144.86, -38.13], [144.85, -38.2]]],
  ["Moreton Bay", 12.5, [[153.27, -27.27, 84], [153.3, -27.1, 84]]],
  ["Hervey Bay", 12.5, [[152.65, -25.05], [152.75, -24.9]]],
  ["Storm Bay", 12.5, [[147.57, -43.17]]],
  ["Shark Bay", 12.5, [[113.35, -25.3], [113.2, -25.6]]],
  ["Exmouth Gulf", 12, [[114.33, -22.25, 82]]],
  ["King Sound", 12, [[123.45, -16.85, -68], [123.35, -16.6, -68]]],
  ["Geographe Bay", 12, [[115.38, -33.47]]],
  ["Princess Charlotte\nBay", 12, [[144.15, -14.12]]],
];
/* @sea-names-end */
const SEA_FONT = '"Crimson Text", Georgia, serif', SEA_FADE = 220;
// the lettering: a water's name (italic) and a line's degree (the page's sans, small)
const seaFont = (size) => `italic 400 ${size}px ${SEA_FONT}`;
const DEG_SIZE = 10, DEG_FONT = `400 ${DEG_SIZE}px ${SANS}`;
let seaSince = new Map(), seaMaskJob = 0;
// each line's advances, measured once a font (again when the italic arrives: the fallback's differ)
const seaAdv = new Map();
if (document.fonts && document.fonts.load) document.fonts.load(seaFont(16)).then(() => { seaAdv.clear(); schedule(); }, () => {});
function seaAdvOf(ln, font) {
  const key = font + "|" + ln;
  let a = seaAdv.get(key);
  if (!a) { ctx.font = font; a = [0]; for (let i = 1; i <= ln.length; i++) a.push(ctx.measureText(ln.slice(0, i)).width); seaAdv.set(key, a); }
  return a;
}
/* the land, coarsely (3.3km a cell; any cell the land touches counts as land): made off
   the frame's plane in idle time when first wanted, kept for the year in view */
let seaMask = null;
const SEA_MASK = { x0: -200, y0: -120, w: 1400, h: 1120, s: 1.2 };
function seaMaskOf(m) {
  if (!m.proj || !m.geo) return null;
  const state = STATE_YEARS.has(m.year);
  if (seaMask && seaMask.m === m && seaMask.P === m.proj && (!state || seaMask.land)) return seaMask;
  if (state && !LAND) { loadLand(); return null; }
  if (seaMaskJob) return null;
  const run = () => {
    seaMaskJob = 0;
    if (m !== M() || !m.proj) return;
    const { x0, y0, s } = SEA_MASK, w = Math.ceil(SEA_MASK.w * s), h = Math.ceil(SEA_MASK.h * s);
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const g = cv.getContext("2d", { willReadFrequently: true });
    g.setTransform(s, 0, 0, s, -x0 * s, -y0 * s); g.fillStyle = "#000";
    for (const p of m.geo.paths) if (p) g.fill(p);
    for (const q of m.isl || []) g.fill(q.mpath);
    if (LAND) for (const st of landOf(m, false).states) g.fill(st.path);
    const d = g.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h);
    for (let i = 0; i < a.length; i++) a[i] = d[4 * i + 3] > 0 ? 1 : 0;
    seaMask = { m, P: m.proj, land: !!LAND, x0, y0, s, w, h, a };
    schedule();
  };
  seaMaskJob = window.requestIdleCallback ? requestIdleCallback(run, { timeout: 400 }) : setTimeout(run, 30);
  return null;
}
// the stage's clear ground, pad px in from its edges (in full screen, between the plates)
const clearGround = (pad) => { const q = FS.on ? FS.ins : dawnOn() ? dmInset() : { t: 0, r: 0, b: 0, l: 0 }; return [q.l + pad, q.t + pad, Wpx - q.r - pad, Hpx - q.b - pad]; };
const maskLand = (K, x, y) => { const i = Math.floor((x - K.x0) * K.s), j = Math.floor((y - K.y0) * K.s); return i >= 0 && j >= 0 && i < K.w && j < K.h && K.a[j * K.w + i] === 1; };
// a name's glyphs at one spot, in CSS px: each glyph's middle on its baseline and its turn;
// null where it can't stand (off the stage, on land). font: its lettering at size (a water's
// italic unless given); lift: how far its middle stands above the spot (the Tropic's name
// sits over its line, a degree on its own)
function seaLayout(m, K, G, txt, size, spot, font = seaFont(size), lift = 0) {
  const dry = typeof K === "function" ? K : (x, y) => maskLand(K, (x - T.x) / T.k, (y - T.y) / T.k);
  const p = m.proj([spot[0], spot[1]]); if (!p) return null;
  const ax = p[0] * T.k + T.x, ay = p[1] * T.k + T.y;
  const lines = txt.split("\n"), lh = size * 1.08, advs = lines.map((ln) => seaAdvOf(ln, font));
  // (a spot whose name can't reach the stage asks nothing more)
  const half = Math.max(...advs.map((a) => a[a.length - 1])) / 2 + 4, tall = (lines.length * lh) / 2 + size;
  if (ax + half < 2 || ax - half > Wpx - 2 || ay + tall < 2 || ay - tall > Hpx - 2) return null;
  // the apex on the screen: a name lies along the circle through its spot (a straight line
  // at deg off the parallel's tangent for a gulf's)
  const cx = G.C[0] * T.k + T.x, cy = G.C[1] * T.k + T.y, r0 = Math.hypot(ax - cx, ay - cy);
  const ux = (ax - cx) / r0, uy = (ay - cy) / r0, sg = uy <= 0 ? 1 : -1, th0 = Math.atan2(uy, ux);
  const tan = th0 + (sg * Math.PI) / 2, deg = spot[2] || 0;
  const glyphs = [], pts = [];
  lines.forEach((ln, li) => {
    const adv = advs[li], wid = adv[ln.length], v = (li - (lines.length - 1) / 2) * lh + 0.3 * size - lift; // the baseline, below the spot
    // a point s along the line and v below it, and the turn of the line there
    const at = deg
      ? (() => { const a = tan - (deg * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a); return (s, dv) => [ax + c * s - sn * dv, ay + sn * s + c * dv, a]; })()
      : (s, dv) => { const t = th0 + (sg * s) / r0, rr = r0 - sg * dv; return [cx + rr * Math.cos(t), cy + rr * Math.sin(t), t + (sg * Math.PI) / 2]; };
    for (let i = 0; i < ln.length; i++) { if (ln[i] === " ") continue; const s = (adv[i] + adv[i + 1]) / 2 - wid / 2; glyphs.push([ln[i], ...at(s, v)]); }
    // the ground it needs: from just before it to just past it, cap height plus a margin
    // down to its descenders, every 2.5px
    for (let s = -wid / 2 - 3; s <= wid / 2 + 3; s += 2.5) for (const dv of [-0.82 * size, -0.4 * size, 0.24 * size]) pts.push(at(s, v + dv));
  });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) {
    if (dry(x, y)) return null;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const [c0, c1, c2, c3] = clearGround(2);
  if (x0 < c0 || y0 < c1 || x1 > c2 || y1 > c3) return null;
  return { glyphs, box: [x0, y0, x1, y1], pts };
}
function drawSeaNames(m, placed) {
  if (S.waterOff) { seaSince.clear(); return; }
  const fade = 1 - smooth(0, 0.35, streetK());
  const K = fade > 0.01 ? seaMaskOf(m) : null;
  if (!K) { seaSince.clear(); return; }
  const G = gratOf(m.proj, tropicOf(m)), th = TH, now = performance.now(), seen = new Set();
  ctx.save();
  ctx.lineJoin = "round"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  for (const [txt, size, spots] of SEA_NAMES) {
    let lay = null;
    for (const spot of spots) {
      const L = seaLayout(m, K, G, txt, size, spot);
      if (L && !placed.some((q) => !(L.box[2] < q[0] || L.box[0] > q[2] || L.box[3] < q[1] || L.box[1] > q[3]))) { lay = L; break; }
    }
    if (!lay) continue;
    placed.push(lay.box); seen.add(txt);
    layGlyphs(lay.glyphs, seaFont(size), th.seaInk, ovA * fade * seaFade(txt, now));
  }
  ctx.restore();
  drawGratLabels(m, K, G, placed, seen, now, ovA * fade);
  for (const k of [...seaSince.keys()]) if (!seen.has(k)) seaSince.delete(k);
}
/* ----- the inland waters' names -----
   Harbours, bays, inlets, lakes and rivers, named as the oceans are (italic, the
   sea's deeper blue, a soft edge of the sea's own colour) from the moment the
   streets' coast takes over and they read as water (seaA) - below that zoom the
   AEC draws its seats across them and there is no water there to name. Three
   sources, in this order of claim on the room:
     WATER_NAMES   the tidal waters, which Esri's sea carries unnamed: each entry
                   the name, its size, and its spots ([lon, lat, deg], deg its
                   line's turn anticlockwise from level), tried in turn;
     Esri's lakes  every named lake, reservoir and broad river Esri labels, level,
                   at Esri's own label point;
     Esri's rivers a River's name along its line, its letters following the bends.
   A harbour's or a lake's name stands only where the line through its letters'
   middle lies all on water and four-fifths of its outline does (a name may
   brush a headland, as an atlas's does), read off the tiles' own sea; so a
   reservoir's name waits until the reservoir is big enough to hold it. A
   river's runs along its line wherever the line is smooth enough to letter.
   Esri never names these waters itself here (drawStreetNames leaves them). */
/* @water-names-begin */
const WATER_NAMES = [
  ["Sydney Harbour", 12.5, [[151.265, -33.84, 15], [151.245, -33.851, 30], [151.218, -33.853, -15]]],
  ["Middle Harbour", 11.5, [[151.255, -33.817, -45]]],
  ["North Harbour", 11, [[151.275, -33.806, -45]]],
  ["Parramatta River", 11, [[151.15, -33.842, 0], [151.08, -33.83, 45]]],
  ["Botany Bay", 12.5, [[151.2, -34.0, 0], [151.18, -33.995, 15]]],
  ["Port Hacking", 11.5, [[151.14, -34.075, -15]]],
  ["Broken Bay", 12, [[151.29, -33.565, 15]]],
  ["Pittwater", 11.5, [[151.31, -33.61, 75]]],
  ["Brisbane Water", 11.5, [[151.337, -33.462, 60]]],
  ["Tuggerah Lake", 12, [[151.5, -33.32, -30]]],
  ["Lake Macquarie", 12.5, [[151.62, -33.05, 30], [151.6, -33.08, -30]]],
  ["Lake Illawarra", 12, [[150.85, -34.53, 45]]],
  ["Port Stephens", 12, [[152.05, -32.71, 0]]],
  ["Jervis Bay", 12.5, [[150.75, -35.08, 0]]],
  ["Twofold Bay", 11.5, [[149.93, -37.08, 0]]],
  ["Port Phillip", 13, [[144.86, -38.13, 0], [144.95, -37.95, 0], [144.75, -38.05, 0]]],
  ["Hobsons Bay", 11, [[144.88, -37.875, 0]]],
  ["Corio Bay", 11.5, [[144.4, -38.09, 15]]],
  ["Western Port", 12.5, [[145.35, -38.43, 0], [145.08, -38.47, 0]]],
  ["Corner Inlet", 12, [[146.35, -38.78, 0]]],
  ["Lake Wellington", 12, [[147.33, -38.1, 0]]],
  ["Lake Victoria", 11.5, [[147.56, -38.03, 15]]],
  ["Lake King", 11.5, [[147.75, -37.93, 0]]],
  ["Moreton Bay", 13, [[153.27, -27.27, 84], [153.3, -27.1, 84]]],
  ["Brisbane River", 11, [[153.16, -27.38, 60]]],
  ["The Broadwater", 11.5, [[153.41, -27.94, -75]]],
  ["Pumicestone Passage", 11, [[153.147, -26.897, -75]]],
  ["River Derwent", 12, [[147.36, -42.92, -60], [147.38, -42.95, -60]]],
  ["Tamar River", 11.5, [[146.78, -41.08, -45]]],
  ["Macquarie Harbour", 12, [[145.35, -42.3, -30]]],
  ["Swan River", 11.5, [[115.81, -32.003, 15], [115.87, -31.965, 0]]],
  ["Cockburn Sound", 12, [[115.73, -32.18, 60]]],
  ["Peel Inlet", 11.5, [[115.75, -32.6, 0]]],
  ["King George Sound", 12, [[117.97, -35.05, 0]]],
  ["Princess Royal Harbour", 11, [[117.89, -35.06, -30]]],
  ["Roebuck Bay", 12, [[122.3, -18.05, 0]]],
  ["Lake Alexandrina", 12.5, [[139.1, -35.45, 0]]],
  ["Lake Albert", 11.5, [[139.32, -35.62, 15]]],
  ["Darwin Harbour", 12, [[130.83, -12.48, 15]]],
];
/* @water-names-end */
const RIVER_NAME = /\bRiver\b/;
const LAKE_SIZE = 11.5, RIVER_SIZE = 11, WATER_GAP = 320; // px between two labels of one water
let streetSt = null, waterSince = new Map();
// whether a name's room is water, kept per name, spot and quarter-octave of zoom until a tile arrives
const waterFit = new Map();
// the street sheet's sea at a screen point: true, false, or null where no tile is in hand
function wetAt(sx, sy) {
  const st = streetSt; if (!st || !proj) return null;
  const ll = proj.invert([(sx - T.x) / T.k, (sy - T.y) / T.k]); if (!ll) return null;
  const p = merc(ll);
  for (const { tz, tx, ty, a: [sea, , s = 1, ox = 0, oy = 0] } of st.seas) {
    const n = 2 ** tz, u = p[0] * n - tx, v = p[1] * n - ty;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
    return hitCtx.isPointInPath(sea, (u + ox) / s, (v + oy) / s);
  }
  return null;
}
// a laid name's room on water: the line through the middle of its letters all wet, and
// four-fifths of every point read (seaLayout's points run in threes: top, middle, foot).
// Each read spends the paint's budget (wetBudget); null when a tile is missing or it ran out
let wetBudget = 0;
function roomWet(pts) {
  let wet = 0, n = 0;
  for (let i = 1; i < pts.length; i += 3) { if (wetBudget-- <= 0) return null; const w = wetAt(pts[i][0], pts[i][1]); if (w == null) return null; if (!w) return false; }
  for (let i = 0; i < pts.length; i++) {
    if (i % 3 === 1) { n++; wet++; continue; }
    if (wetBudget-- <= 0) return null;
    const w = wetAt(pts[i][0], pts[i][1]);
    if (w == null) return null;
    n++; if (w) wet++;
  }
  return n > 0 && wet / n >= 0.8;
}
// a spot's tries: its own turn, then turned up to 45 degrees either way, each also moved
// a line's height to either side of the spot
const WATER_TURNS = [0, 15, -15, 30, -30, 45, -45], WATER_NUDGE = [0, 0.9, -0.9];
function drawWaterNames(m, placed, obst) {
  if (S.waterOff) { waterSince.clear(); return; }
  const sa = seaNow && seaNow.m === m ? seaNow.sa : 0;
  if (!streetSt || sa <= 0.01 || !streetDrawn.length) { waterSince.clear(); return; }
  const G = gratOf(m.proj, tropicOf(m)), th = TH, now = performance.now(), seen = new Map(), live = new Set();
  const kq = Math.round(Math.log2(T.k) * 4), never = () => false;
  const hits = (b) => overlaps(b, placed) || overlaps(b, obst);
  const near = (name, x, y) => (seen.get(name) || []).some(([a, b]) => Math.hypot(a - x, b - y) < WATER_GAP);
  const note = (name, x, y) => { if (!seen.has(name)) seen.set(name, []); seen.get(name).push([x, y]); };
  wetBudget = 1500;
  const lay = (key, txt, size, spot) => {
    const L = seaLayout(m, never, G, txt, size, spot); if (!L) return null;
    const fk = `${key}|${kq}`;
    let ok = waterFit.get(fk);
    if (ok == null) { ok = roomWet(L.pts); if (ok == null) { if (wetBudget <= 0) needFrame = true; return null; } waterFit.set(fk, ok); }
    return ok ? L : null;
  };
  // a spot and its tries, the first on water and clear of every label and booth
  const layTries = (key, txt, size, spot) => {
    const p = m.proj([spot[0], spot[1]]); if (!p) return null;
    const ax = p[0] * T.k + T.x, ay = p[1] * T.k + T.y, d0 = spot[2] || 0;
    for (const nu of WATER_NUDGE) for (const dt of WATER_TURNS) {
      const deg = d0 + dt, a = (-deg * Math.PI) / 180, off = nu * size * 1.1;
      const ll = nu ? proj.invert([(ax - Math.sin(a) * off - T.x) / T.k, (ay + Math.cos(a) * off - T.y) / T.k]) : spot;
      if (!ll) continue;
      const L = lay(`${key}|${nu}|${dt}`, txt, size, [ll[0], ll[1], deg]);
      if (L && !hits(L.box)) return L;
    }
    return null;
  };
  const put = (txt, size, L, x, y, halo) => {
    placed.push(L.box); note(txt, x, y); live.add(txt);
    layGlyphs(L.glyphs, seaFont(size), th.seaInk, ovA * sa * waterFade(txt, now), halo);
  };
  ctx.save();
  // the tidal waters
  for (const [txt, size, spots] of WATER_NAMES) {
    for (let i = 0; i < spots.length; i++) {
      const p = m.proj([spots[i][0], spots[i][1]]); if (!p) continue;
      const x = p[0] * T.k + T.x, y = p[1] * T.k + T.y;
      if (near(txt, x, y)) break;
      const L = layTries(`w|${txt}|${i}`, txt, size, spots[i]);
      if (L) { put(txt, size, L, x, y); break; }
    }
  }
  // Esri's lakes, at its own label points
  const lakes = [], rivers = [];
  for (const e of streetDrawn) { const lab = tileLabels(e); for (const sp of lab.spots) if (sp.kind === "water") lakes.push(sp); for (const r of lab.rivers) rivers.push(r); }
  for (const sp of lakes) {
    const x = sp.x * T.k + T.x, y = sp.y * T.k + T.y;
    if (x < 0 || y < 0 || x > Wpx || y > Hpx || near(sp.name, x, y)) continue;
    const ll = proj.invert([sp.x, sp.y]); if (!ll) continue;
    const L = lay(`e|${sp.name}|${sp.x.toFixed(3)},${sp.y.toFixed(3)}`, sp.name, LAKE_SIZE, ll);
    if (L && !hits(L.box)) put(sp.name, LAKE_SIZE, L, x, y);
  }
  // Esri's rivers, along their lines, longest first
  rivers.sort((a, b) => b.q.length - a.q.length);
  const halo = th.dark ? "rgba(0,0,0,0.4)" : css(th.bg, 0.8);
  for (const r of rivers) {
    const L = riverLayout(r.q, r.name, RIVER_SIZE); if (!L || near(r.name, L.x, L.y) || L.boxes.some(hits)) continue;
    placed.push(...L.boxes); note(r.name, L.x, L.y); live.add(r.name);
    layGlyphs(L.glyphs, seaFont(RIVER_SIZE), th.seaInk, ovA * sa * waterFade(r.name, now), halo);
  }
  ctx.restore();
  for (const k of [...waterSince.keys()]) if (!live.has(k)) waterSince.delete(k);
}
function waterFade(key, now) {
  if (!waterSince.has(key)) waterSince.set(key, now);
  const t = clamp((now - waterSince.get(key)) / SEA_FADE, 0, 1); if (t < 1) needFrame = true;
  return t;
}
// a river's name along its line (map-plane points q): centred at the middle of the line in
// view (or a third either side), each letter on the line at its own place and turned to it,
// the whole reading left to right; none where the line bends too sharply under the name
function riverLayout(q, txt, size) {
  const m = q.length / 2; if (m < 2) return null;
  const font = seaFont(size), adv = seaAdvOf(txt, font), w = adv[txt.length] * 1.06; // a little air between the letters
  let X = new Float64Array(m), Y = new Float64Array(m);
  for (let i = 0; i < m; i++) { X[i] = q[2 * i] * T.k + T.x; Y[i] = q[2 * i + 1] * T.k + T.y; }
  if (X[m - 1] < X[0]) { X = X.reverse(); Y = Y.reverse(); }
  const L = new Float64Array(m);
  for (let i = 1; i < m; i++) L[i] = L[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]);
  const len = L[m - 1]; if (len < w + 24) return null;
  const at = (d) => { let i = 1; while (i < m - 1 && L[i] < d) i++; const u = (d - L[i - 1]) / (L[i] - L[i - 1] || 1); return [X[i - 1] + (X[i] - X[i - 1]) * u, Y[i - 1] + (Y[i] - Y[i - 1]) * u]; };
  const turn = (d) => { const a = at(d - size * 0.6), b = at(d + size * 0.6); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  const [c0, c1, c2, c3] = clearGround(4);
  for (const f of [0.5, 0.33, 0.67]) {
    const c = len * f, s0 = c - w / 2; if (s0 < 8 || c + w / 2 > len - 8) continue;
    const mid = at(c); if (mid[0] < c0 || mid[1] < c1 || mid[0] > c2 || mid[1] > c3) continue;
    const glyphs = [], boxes = []; let prev = null, bend = 0, ok = true;
    for (let i = 0; i < txt.length; i++) {
      const d = s0 + ((adv[i] + adv[i + 1]) / 2) * 1.06, a = turn(d), [x, y] = at(d);
      if (Math.abs(a) > Math.PI * 0.55) { ok = false; break; } // it would read upside down here
      if (prev != null) { const da = Math.abs(((a - prev + 3 * Math.PI) % (2 * Math.PI)) - Math.PI); if (da > 0.45) { ok = false; break; } bend += da; }
      prev = a;
      // the letters' middle on the line: the baseline a third of the size below it
      const bx = x - Math.sin(a) * 0.32 * size, by = y + Math.cos(a) * 0.32 * size;
      if (bx < c0 || by < c1 || bx > c2 || by > c3) { ok = false; break; }
      if (txt[i] !== " ") glyphs.push([txt[i], bx, by, a]);
      boxes.push([x - size * 0.45, y - size * 0.55, x + size * 0.45, y + size * 0.55]);
    }
    if (!ok || bend > 1.2) continue;
    return { glyphs, boxes, x: mid[0], y: mid[1] };
  }
  return null;
}
// a label's strength as it fades in from the frame it first found room (keyed by its text)
function seaFade(key, now) {
  if (!seaSince.has(key)) seaSince.set(key, now);
  const t = clamp((now - seaSince.get(key)) / SEA_FADE, 0, 1); if (t < 1) needFrame = true;
  return t;
}
// glyphs laid as seaLayout set them: a soft edge of the sea's own colour first, under every
// glyph (it lifts the lines of latitude and longitude out from beneath the letters), then
// the letters
function layGlyphs(glyphs, font, ink, a, halo = css(TH.sea)) {
  ctx.font = font; ctx.lineJoin = "round"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  for (const pass of [0, 1]) {
    ctx.globalAlpha = a * (pass ? 1 : 0.8);
    if (pass) ctx.fillStyle = css(ink); else { ctx.strokeStyle = halo; ctx.lineWidth = 3.4; }
    for (const [ch, x, y, rot] of glyphs) {
      ctx.setTransform(dpr * Math.cos(rot), dpr * Math.sin(rot), -dpr * Math.sin(rot), dpr * Math.cos(rot), dpr * x, dpr * y);
      if (pass) ctx.fillText(ch, 0, 0); else ctx.strokeText(ch, 0, 0);
    }
  }
}

/* ----- the lines' degrees -----
   Each line of latitude and longitude in view is marked with its degree where it
   meets the edge of the map, set on the line itself (the line breaks for it): a
   meridian's upright at the top edge, a parallel's along its curve at the left,
   each on the far edge where land, another label or a control holds the near
   one (in full screen, the edges of the clear ground between the plates). The
   Tropic of Capricorn is named along its dashed line, over it, nearest whichever
   end of the view has open water, else in the open sea off either coast. Waters'
   names take their room first; a degree gives way to them. */
const overlaps = (b, placed) => placed.some((q) => !(b[2] < q[0] || b[0] > q[2] || b[3] < q[1] || b[1] > q[3]));
function drawGratLabels(m, K, G, placed, seen, now, a) {
  const [L0, T0, R0, B0] = clearGround(5);
  const th = TH, cx = G.C[0] * T.k + T.x, cy = G.C[1] * T.k + T.y;
  // the angle a longitude's meridian runs at on the screen, turned to the view's side of the apex
  const mid = Math.atan2(Hpx / 2 - cy, Wpx / 2 - cx), t0 = G.t0 + 2 * Math.PI * Math.round((mid - G.t0) / (2 * Math.PI));
  const lonAt = (t) => 132 + (t - t0) / G.dt;
  // where a parallel of radius r (CSS px) meets the upright x = X: the spot whose label, w
  // wide, has that end there (dir +1: it runs on to the right, -1: to the left)
  const parallelAt = (r, X, w, dir) => {
    const dx = X - cx; if (Math.abs(dx) >= r) return null;
    const dy = Math.sqrt(r * r - dx * dx);
    for (const y of [cy - dy, cy + dy]) {
      if (y < T0 + 8 || y > B0 - 8) continue;
      let t = Math.atan2(y - cy, dx); t += 2 * Math.PI * Math.round((t0 - t) / (2 * Math.PI));
      if (Math.abs(t - t0) > 180 * Math.abs(G.dt)) continue;
      const sg = y <= cy ? 1 : -1, tc = t + (dir * sg * (w / 2 + 1)) / r;
      return lonAt(tc);
    }
    return null;
  };
  const water = (b) => { for (let x = b[0]; x <= b[2]; x += 2.5) for (const y of [b[1], (b[1] + b[3]) / 2, b[3]]) if (maskLand(K, (x - T.x) / T.k, (y - T.y) / T.k)) return false; return true; };
  ctx.save();
  // the Tropic of Capricorn's name, over its line
  {
    const txt = "Tropic of Capricorn", size = 12, font = seaFont(size), w = seaAdvOf(txt, font).at(-1), rt = G.Rt * T.k, lift = 0.3 * size + 3, trop = tropicOf(m);
    // (from each end of the view inward, a step at a time, until it finds open water)
    const ends = [];
    for (let k = 0; k < 10; k++) ends.push(parallelAt(rt, R0 - 28 * k, w, -1), parallelAt(rt, L0 + 28 * k, w, 1));
    let lay = null;
    for (const lon of [...ends.filter((l) => l != null), 154.6, 110.4]) {
      const Lb = seaLayout(m, K, G, txt, size, [lon, trop], font, lift);
      if (Lb && !overlaps(Lb.box, placed)) { lay = Lb; break; }
    }
    if (lay) { placed.push(lay.box); seen.add(txt); layGlyphs(lay.glyphs, font, th.seaInk, a * seaFade(txt, now)); }
  }
  // the meridians' degrees, upright on their lines at the top edge (else the bottom)
  const rA = G.R.get(-80) * T.k, rB = G.R.get(80) * T.k, uLo = Math.min(rA, rB), uHi = Math.max(rA, rB);
  for (let lon = -40; lon <= 310; lon += GRAT_STEP) {
    const t = t0 + (lon - 132) * G.dt, ux = Math.cos(t), uy = Math.sin(t), txt = degLon(lon), w = seaAdvOf(txt, DEG_FONT).at(-1);
    if (Math.abs(uy) < 1e-6) continue;
    for (const Y of [T0 + 7, B0 - 7]) {
      const u = (Y - cy) / uy, x = cx + u * ux;
      if (u < uLo || u > uHi || x - w / 2 < L0 || x + w / 2 > R0) continue;
      const b = [x - w / 2 - 2, Y - DEG_SIZE / 2 - 1.5, x + w / 2 + 2, Y + DEG_SIZE / 2 + 1.5];
      if (!water(b) || overlaps(b, placed)) continue;
      placed.push(b); seen.add(txt);
      layGlyphs([[txt, x, Y + 0.35 * DEG_SIZE, 0]], DEG_FONT, th.seaMark, a * seaFade(txt, now));
      break;
    }
  }
  // the parallels' degrees, along their curves at the left edge (else the right)
  for (const [lat, r0] of G.R) {
    const txt = degLat(lat), w = seaAdvOf(txt, DEG_FONT).at(-1), r = r0 * T.k;
    for (const [X, dir] of [[L0, 1], [R0, -1]]) {
      const lon = parallelAt(r, X, w, dir); if (lon == null) continue;
      const Lb = seaLayout(m, K, G, txt, DEG_SIZE, [lon, lat], DEG_FONT);
      if (!Lb || overlaps(Lb.box, placed)) continue;
      placed.push(Lb.box); seen.add(txt);
      layGlyphs(Lb.glyphs, DEG_FONT, th.seaMark, a * seaFade(txt, now));
      break;
    }
  }
  ctx.restore();
}

/* ----- the towns -----
   Every town of 200 people or more (map/data/places.json, places_build.py:
   ABS 2021 Urban Centres and Localities, at GeoNames' town-centre points),
   named as the zoom makes room: the capitals and the cities of a million
   from the whole country's view, then each town once the map's scale
   (screen pixels to the kilometre, the same on every frame) passes its
   population's threshold. Biggest first, each claims its room, so a small
   town shows in empty country where a bigger one near a city has no space.
   A name fades in over TOWN_FADE ms from the frame it first finds room (a
   fade over a stretch of zoom left names half-drawn on a map at rest). */
let PLACES = null, placesP = null, townSince = new Map();
// the town last chosen in the search (an index into PLACES; -1 none): drawn first and
// ringed until the next choice of anything
let townPick = -1;
const TOWN_FADE = 220;
// the capitals, by state too: Tasmania has a Perth of its own
const TOWN_CAP = { Sydney: "NSW", Melbourne: "VIC", Brisbane: "QLD", Perth: "WA", Adelaide: "SA", Hobart: "TAS", Canberra: "ACT", Darwin: "NT" };
const isCapital = (q) => TOWN_CAP[q[0]] === q[4] || q[3] >= 1e6;
// the scale (px/km) a town of p people first shows at: the capitals and a million always;
// 250k at the country's view on a desktop, 20k at a state's, 5k a few seats', 1k a rural seat's
const townPopAt = (q) => (isCapital(q) ? 0 : 0.3 * Math.pow(1e5 / q[3], 0.75));
/* Size alone leaves the sparse states blank: Adelaide was South Australia's only name on its
   own frame. So a town also shows once it stands TOWN_GAP screen pixels from the nearest
   bigger town in the frame: the only place for miles earns its name at a size a town near
   a city doesn't (Alice Springs before Geelong, a reference map's choice, not a ranking).
   Looser on a state's frame, whose reader wants the local landmarks; fixed in pixels, so a
   phone's whole country stays near its capitals. TOWN_ISLE_MIN people and up; on a state's
   frame a town of 3,000 needs the full gap, a smaller one up to 1.5 of it, a bigger one down to 0.38
   (Port Augusta beside Whyalla; Ceduna, Coober Pedy and Yulara out on their own). */
const TOWN_GAP = { federal: 74, state: 62 }, TOWN_ISLE_MIN = { federal: 3000, state: 800 };
const inFrame = (m, st) => !!(m.areas[st] || (st === "ACT" && m.areas.NSW));
// each town's km to the nearest bigger town anywhere, state lines or not: a border town
// beside a bigger one over the line isn't alone (Moama, Echuca's other bank). 0: under the lower minimum
let townIsleD = null;
function townIsle() {
  if (townIsleD) return townIsleD;
  const d = (townIsleD = new Float64Array(PLACES.length)), seen = [];
  PLACES.forEach((q, i) => {
    if (q[4] === "OT") return;
    if (q[3] >= TOWN_ISLE_MIN.state) {
      let best = Infinity;
      const c = Math.cos((q[2] * Math.PI) / 180);
      for (const r of seen) best = Math.min(best, Math.hypot((q[1] - r[1]) * c, q[2] - r[2]) * 111.2);
      d[i] = best;
    }
    seen.push(q); // (biggest first: all before it are bigger)
  });
  return d;
}
// (and a state's frame opens on its regional cities: TOWN_STATE_POP and up from its home view,
// the bar falling as it zooms from there, or the isolation rule would show Newman and not Bunbury)
const TOWN_STATE_POP = 3e4, TOWN_STATE_K = 1.25, TOWN_STATE_SCALE = 0.4; // (px/km, a big state's home view)
const townAt = (m, i) => {
  // (the state's rules hold on a state's frame, and on the federal map from TOWN_STATE_K times
  // its home zoom: the NT has no frame of its own, and a state reached by zooming in reads the same)
  const frame = STATE_YEARS.has(m.year), st = frame || T.k > HOME.k * TOWN_STATE_K, q = PLACES[i], d = townIsle()[i];
  let at = townPopAt(q);
  if (st) at = Math.min(at, (frame ? HOME.k * townPts().upk : TOWN_STATE_SCALE) * Math.pow(TOWN_STATE_POP / q[3], 0.75));
  if (!d) return at;
  if (st) return Math.min(at, (TOWN_GAP.state * clamp(Math.pow(3000 / q[3], 0.65), 0.38, 1.5)) / d);
  return q[3] >= TOWN_ISLE_MIN.federal ? Math.min(at, TOWN_GAP.federal / d) : at;
};
// wider than this (px/km) the towns' names go ahead of the seats'
const TOWN_FIRST = 4;
// the frame's projection units to a kilometre, and each town's point in them, kept per projection
const townProj = new WeakMap();
function townPts() {
  if (!PLACES || !proj) return null;
  let t = townProj.get(proj);
  if (!t) {
    const a = proj([134, -28]), c = proj([134, -29]), xy = new Float64Array(PLACES.length * 2);
    PLACES.forEach((q, i) => { const p = proj([q[1], q[2]]); xy[2 * i] = p ? p[0] : NaN; xy[2 * i + 1] = p ? p[1] : NaN; });
    townProj.set(proj, (t = { upk: Math.hypot(c[0] - a[0], c[1] - a[1]) / 111.2, xy }));
  }
  return t;
}
// the map's scale on screen, px per km (0 until the towns are in)
function townScale() {
  if (!placesP) placesP = getJSON("/map/data/places.json", true).then((d) => { PLACES = d.p; schedule(); }).catch(() => {});
  const t = townPts();
  return t ? T.k * t.upk : 0;
}
// the seat under a point of the map (-1: the sea, or beyond the frame's seats)
function divUnder(m, x, y) {
  const g = geoOf(m);
  for (let d = 0; d < m.divs.length; d++) { const q = g.bb[d]; if (!q || x < q[0][0] || x > q[1][0] || y < q[0][1] || y > q[1][1]) continue; if (hitCtx.isPointInPath(g.paths[d], x, y)) return d; }
  return -1;
}
// whether a label at one spot beside a town runs off the land, read at five points
// along its middle line: kept per year, town, spot and zoom step (a pan moves a label
// with the land under it; only a zoom slides it), so a still or panning map asks nothing again
function townOffLand(m, key, box, cy) {
  const c = m._townG || (m._townG = new Map());
  let v = c.get(key);
  if (v === undefined) {
    if (c.size > 6000) c.clear();
    const at = (u) => divUnder(m, (box[0] + 3 + (box[2] - box[0] - 6) * u - T.x) / T.k, (cy - T.y) / T.k);
    c.set(key, (v = [0, 0.25, 0.5, 0.75, 1].some((u) => at(u) < 0)));
  }
  return v;
}
// the towns' own lettering: a dot, the name beside it; bigger towns heavier
// one weight and colour for every town, so none reads fainter than another; the capitals a size up
const townType = (q) => (isCapital(q) ? [13.5, 600, 3] : [12.5, 600, 2.5]);
// (only: draw just that town - the search's choice - at any zoom, and where it has no
// clear room, in the first spot on the screen regardless)
function drawTowns(m, placed, skip, shown, obst, since, only) {
  const t = townPts(); if (!t) return;
  const s = T.k * t.upk, xy = t.xy;
  // the lettering, whatever the seat under it: black with a white outline on the light
  // page, white with a black outline on the dark one
  const fg = TH.dark ? "#fff" : "#000", rim = TH.dark ? "#000" : "#fff";
  const hits = (r) => { for (const q of placed) if (!(r[2] < q[0] || r[0] > q[2] || r[3] < q[1] || r[1] > q[3])) return true; for (const q of obst) if (!(r[2] < q[0] || r[0] > q[2] || r[3] < q[1] || r[1] > q[3])) return true; return false; };
  ctx.textBaseline = "middle"; ctx.lineJoin = "round";
  // the zoom buttons over the stage's corner: no name runs under them
  const zr = $("#zoomer"), cr = canvas.getBoundingClientRect();
  if (zr && zr.offsetParent) { const q = zr.getBoundingClientRect(); obst = obst.concat([[q.left - cr.left - 4, q.top - cr.top - 4, q.right - cr.left + 4, q.bottom - cr.top + 4]]); }
  const now = performance.now(), one = only != null;
  let n = 0, fading = false;
  for (let i = one ? only : 0; one ? i === only : i < PLACES.length && n < 70; i++) {
    const [name, , , , st] = PLACES[i];
    if (!one && (i === townPick || s < townAt(m, i))) continue;
    // the frame's own states (Canberra on the NSW frames, the ACT being their hole); one state chosen, its towns
    if (!inFrame(m, st)) continue;
    if (S.sel.level === "state" && st !== S.sel.st && !(st === "ACT" && S.sel.st === "NSW")) continue;
    const key = name.toLowerCase();
    if (!one && skip.has(key)) continue;
    const x = xy[2 * i] * T.k + T.x, y = xy[2 * i + 1] * T.k + T.y;
    if (!(x > 4 && y > 4 && x < Wpx - 4 && y < Hpx - 4)) continue;
    const [size0, weight, r] = townType(PLACES[i]), size = one ? size0 + 1 : size0, txt = dn(name), ring = one ? r + 3.4 : r;
    ctx.font = `${weight} ${size}px ${SANS}`;
    const w = ctx.measureText(txt).width, hh = size / 2 + 2, dot = [x - ring - 1, y - ring - 1, x + ring + 1, y + ring + 1];
    if (!one && hits(dot)) continue;
    // beside the dot: right, left, above, below - the first with room whose text lies
    // wholly on land (a coastal town's name keeps off the sea), else the first with room
    const spots = [[x + ring + 4, y, "left"], [x - ring - 4, y, "right"], [x, y - ring - hh - 1, "center"], [x, y + ring + hh + 1, "center"]];
    const zk = Math.round(Math.log2(T.k) * 12);
    let box = null, pick = null;
    for (let si = 0; si < 4; si++) {
      const sp = spots[si], x0 = sp[2] === "left" ? sp[0] - 2 : sp[2] === "right" ? sp[0] - w - 2 : sp[0] - w / 2 - 2;
      const bx = [x0, sp[1] - hh, x0 + w + 4, sp[1] + hh];
      if (bx[0] < 2 || bx[2] > Wpx - 2 || bx[1] < 2 || bx[3] > Hpx - 2) continue;
      if (hits(bx)) { if (one && !box) { box = bx; pick = sp; } continue; }
      const off = townOffLand(m, `${i}|${si}|${zk}`, bx, sp[1]);
      if (!box || (one && hits(box))) { box = bx; pick = sp; }
      if (!off) { box = bx; pick = sp; break; }
    }
    if (!box) continue;
    placed.push(box, dot); shown.add(key); n++;
    // the label's own click target: the map flies to the town when this rectangle is clicked
    townHits.push([i, Math.min(box[0], dot[0]) - 4, Math.min(box[1], dot[1]) - 4, Math.max(box[2], dot[2]) + 4, Math.max(box[3], dot[3]) + 4]);
    const t0 = townSince.get(i) ?? now, fa = reduceMotion ? 1 : clamp((now - t0) / TOWN_FADE, 0, 1);
    since.set(i, t0); if (fa < 1) fading = true;
    ctx.save();
    ctx.globalAlpha = ovA * fa * fa * (3 - 2 * fa);
    ctx.textAlign = pick[2];
    const hi = i === townHiIdx; // (the pointer's town: its lettering inverts, as a click target's hint)
    ctx.lineWidth = 3.6; ctx.strokeStyle = hi ? fg : rim; ctx.strokeText(txt, pick[0], pick[1]);
    ctx.fillStyle = hi ? rim : fg; ctx.fillText(txt, pick[0], pick[1]);
    ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.lineWidth = 2; ctx.stroke(); ctx.fill();
    if (one) { ctx.beginPath(); ctx.arc(x, y, ring, 0, 2 * Math.PI); ctx.lineWidth = 3.6; ctx.strokeStyle = rim; ctx.stroke(); ctx.lineWidth = 1.6; ctx.strokeStyle = fg; ctx.stroke(); }
    ctx.restore();
  }
  if (fading) schedule();
  ctx.textAlign = "center";
}

/* ----- the urban extents -----
   The picked town keeps its true ABS outline on the map: its Urban Centre
   (or Locality) boundary as a white edge under its ringed name
   (map/data/urban.json, urban_build.mjs - the 2021 UCL outlines keyed to
   places.json's rows by their extents), fetched the first time a town is
   picked and faded in like the names. And the names above are themselves the
   way to a town: drawTowns records where each label landed (townHits, reset
   at each drawLabels pass), the canvas's click flies to the town whose label
   was clicked, and the pointer inverts the label's lettering to hint it. */
let URBAN = null, urbanP = null, urbanId = -1, urbanSince = 0;
const urbanDeg = new Map(), townHits = [];
let townHiIdx = -1;
// A selection starts the download. A failed request can retry on the next
// selection, but drawing frames and probe reads never start a retry loop.
function loadUrban() {
  if (URBAN || urbanP) return;
  urbanP = getJSON("/map/data/urban.json", true)
    .then((d) => { URBAN = d.u; schedule(); })
    .catch(() => { urbanP = null; });
}
// the town's decoded rings in degrees, or null (not fetched yet, or the town has no outline)
function urbanEntry(i) {
  if (urbanDeg.has(i)) return urbanDeg.get(i);
  if (!URBAN) return null;
  const e = URBAN[i];
  const rings = e ? e.flat().map((ring) => {
    const out = new Float64Array(ring.length);
    let x = 0, y = 0;
    for (let j = 0; j < ring.length; j += 2) { x += ring[j]; y += ring[j + 1]; out[j] = x / 1e5; out[j + 1] = y / 1e5; }
    return out;
  }) : null;
  urbanDeg.set(i, rings);
  return rings;
}
// the white edge itself - a dark ground line carrying white, the reads-black-or-white towns' lettering rule
function drawUrban() {
  const rings = urbanEntry(townPick);
  if (!rings) return;
  if (urbanId !== townPick) { urbanId = townPick; urbanSince = performance.now(); }
  const fa = reduceMotion ? 1 : clamp((performance.now() - urbanSince) / TOWN_FADE, 0, 1);
  ctx.save();
  ctx.globalAlpha = ovA * fa * fa;
  for (const ring of rings) {
    ctx.beginPath();
    let ok = true;
    for (let j = 0; j < ring.length; j += 2) {
      const p = proj([ring[j], ring[j + 1]]);
      if (!p) { ok = false; break; }
      const x = p[0] * T.k + T.x, y = p[1] * T.k + T.y;
      if (!j) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    if (!ok) continue;
    ctx.closePath();
    ctx.lineWidth = 5; ctx.strokeStyle = "rgba(0,0,0,0.30)"; ctx.stroke();
    ctx.lineWidth = 2.2; ctx.strokeStyle = "#fff"; ctx.stroke();
  }
  ctx.restore();
  if (fa < 1) schedule();
}
// the town whose label (as drawn last pass, in canvas pixels) holds the point, -1 none
function townAtPoint(x, y) {
  if (S.view !== "map" || morph || dmDotMap()) return -1;
  for (const h of townHits) if (x >= h[1] && y >= h[2] && x <= h[3] && y <= h[4]) return h[0];
  return -1;
}

/* ----- the streets -----
   Esri's World_Basemap_v2 vector tiles show the streets through the seat
   fills from suburb zoom in. Each PBF tile is read once, drawn to a tile
   canvas in the palette the old grey-canvas sheets carried, and from there
   the pipeline is the raster one: Web Mercator affine-fitted through the
   conic projection, plain land taken to nothing, then multiplied on paper
   and screened on the dark page - so the seat colours stay where they were
   and only the streets, blocks and water mark them. */
const STREETS = { k0: 45, k1: 110, zMin: 3, zMax: 17, live: 12 };
// the plain land of each sheet, taken to white (paper) or black (dark page)
const STREET_LAND = { light: 239, dark: 71 };
// tile artworks render at one 256-px block per dpr step so they stay sharp
// on retina (the raster sheets were fixed 256 and blurred there); dpr is a
// boot-time value, so both read live
const tilePx = () => Math.max(256, Math.min(512, Math.round(256 * dpr)));
const streetCap = () => (tilePx() > 256 ? 220 : 360);
const SVC_T = "https://basemaps.arcgis.com/arcgis/rest/services/World_Basemap_v2/VectorTileServer/tile";
const streetK = () => smooth(STREETS.k0, STREETS.k1, T.k);
const tiles = new Map();
let streetCv = null, streetUse = 0, streetLive = 0;
// the tiles laid at the view's own zoom on the last paint, for the names
const streetDrawn = [];
// lon/lat to Web Mercator's unit square, and back
const merc = (ll) => { const s = Math.sin((ll[1] * Math.PI) / 180); return [(ll[0] + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)]; };
const unmerc = (x, y) => [x * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI];
function tileAt(dark, z, x, y, want) {
  const key = (dark ? "d" : "l") + z + "/" + x + "/" + y;
  let t = tiles.get(key);
  if (!t && want && streetLive < STREETS.live) {
    t = { cv: null, ready: 0, failed: false, used: 0 };
    tiles.set(key, t); streetLive++;
    fetch(`${SVC_T}/${z}/${y}/${x}.pbf`)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((b) => { t.buf = b; t.dark = dark; t.z = z; tileQueue.push(t); })
      .catch(() => { t.failed = true; })
      .finally(() => { streetLive--; schedule(); });
    if (tiles.size > streetCap()) pruneTiles();
  }
  if (t) t.used = streetUse;
  return t;
}
// tiles that have arrived wait to be read and drawn in the paint, a few
// milliseconds' worth a frame, so a burst of arrivals never holds up one frame
// (the coarser tile on hand stands in meanwhile)
const tileQueue = [], TILE_BUDGET = 5;
function drainTiles() {
  const t0 = performance.now();
  while (tileQueue.length && performance.now() - t0 < TILE_BUDGET) {
    const t = tileQueue.shift();
    if (!t.buf) continue;
    try { const pr = mvtParse(new Uint8Array(t.buf)); t.cv = renderTile(pr, t.dark, t.z, tilePx()); t.sea = seaPath(pr.sea); t.names = pr.names; t.spots = pr.spots; t.rivers = pr.rivers; t.ready = performance.now(); waterFit.clear(); }
    catch { t.failed = true; }
    t.buf = null;
  }
  if (tileQueue.length) needFrame = true;
}
function pruneTiles() {
  const old = [...tiles].filter(([, t]) => (t.ready || t.failed || t.buf) && t.used < streetUse).sort((a, b) => a[1].used - b[1].used);
  for (const [k] of old.slice(0, tiles.size - Math.round(streetCap() * 0.75))) tiles.delete(k);
}
/* the tile reaches us as a protobuf of layers of tagged line/polygon
   geometry (the Mapbox vector-tile layout): varint-framed fields, packed
   zig-zag coordinate deltas against a 4096 extent. mvtParse keeps only the
   layers the street sheet draws. */
const TXT = new TextDecoder();
// the label layers read for names: a road's label class to its rank (0 the
// freeways, 4 the lanes; Esri's classes as its own style sorts them), and
// the point layers that name parks and water
const ROAD_RANK = { 0: 0, 1: 0, 75: 0, 2: 1, 3: 1, 150: 1, 4: 2, 10: 3, 5: 3, 12: 4, 6: 4 };
const SPOT_OF = (n) => (n === "Park or farming/label" ? "park" : n === "Water point" || /^(Water area|Marine area|Marine waterbody)(\/| ).*label/.test(n) ? "water" : null);
function mvtParse(buf) {
  const vint = (b, st) => { let x = 0, s = 0; for (;;) { const v = b[st.i++]; x += (v & 127) * 2 ** s; s += 7; if (!(v & 128)) return x; } };
  const packed = (b) => { const st = { i: 0 }, out = []; while (st.i < b.length) out.push(vint(b, st)); return out; };
  const out = { roads: [], tuns: [], rail: [], waterL: [], fills: { urban: [], park: [], water: [] }, sea: [], names: [], spots: [], rivers: [] };
  for (let i = 0; i <= 10; i++) { out.roads.push([]); out.tuns.push([]); }
  const FILL_OF = { "Urban area": "urban", "Park or farming": "park", "Golf course": "park", Airport: "park", Zoo: "park", "Marine area": "water", "Water area": "water", "Water area large scale": "water" };
  const root = { i: 0 };
  while (root.i < buf.length) {
    const tag = vint(buf, root), no = tag >> 3, wire = tag & 7;
    if (wire === 2) { const n = vint(buf, root); const layer = buf.subarray(root.i, root.i + n); root.i += n; if (no === 3) mvtLayer(layer); }
    else if (wire === 0) vint(buf, root);
    else break;
  }
  return out;
  function mvtLayer(lb) {
    const st = { i: 0 };
    const L = { name: "", keys: [], valsr: [], extent: 4096, raw: [] };
    while (st.i < lb.length) {
      const tag = vint(lb, st), no = tag >> 3, wire = tag & 7;
      if (wire === 2) { const n = vint(lb, st), v = lb.subarray(st.i, st.i + n); st.i += n;
        if (no === 1) L.name = TXT.decode(v); else if (no === 2) L.raw.push(v); else if (no === 3) L.keys.push(TXT.decode(v)); else if (no === 4) L.valsr.push(v);
      } else if (wire === 0) { const n = vint(lb, st); if (no === 5) L.extent = n; }
    }
    const kind = FILL_OF[L.name], isRoad = L.name === "Road" || L.name === "Road tunnel";
    const spot = SPOT_OF(L.name);
    const river = /^Water line( large scale)?\/label$/.test(L.name);
    if (!kind && !isRoad && !spot && !river && L.name !== "Road/label" && L.name !== "Railroad" && L.name !== "Water line") return;
    const vals = L.valsr.map((v) => {
      const vs = { i: 0 }; let o = null;
      while (vs.i < v.length) { const t = vint(v, vs), no = t >> 3, w = t & 7;
        if (w === 2) { const n = vint(v, vs); const s = v.subarray(vs.i, vs.i + n); vs.i += n; if (no === 1) o = TXT.decode(s); }
        else if (w === 0) { const n = vint(v, vs); o = no === 7 ? !!n : n; }
        else if (w === 1) vs.i += 8; else if (w === 5) vs.i += 4; }
      return o;
    });
    for (const fb of L.raw) {
      const f = { tags: [], geom: [], type: 0 };
      const fs = { i: 0 };
      while (fs.i < fb.length) { const t = vint(fb, fs), no = t >> 3, w = t & 7;
        if (w === 2) { const n = vint(fb, fs), v = fb.subarray(fs.i, fs.i + n); fs.i += n;
          if (no === 2) f.tags = packed(v); else if (no === 4) f.geom = packed(v); }
        else if (w === 0) { const v = vint(fb, fs); if (no === 3) f.type = v; } }
      const tags = {};
      for (let i = 0; i + 1 < f.tags.length; i += 2) tags[L.keys[f.tags[i]]] = vals[f.tags[i + 1]];
      const parts = decodeParts(f.geom);
      if (!parts.length) continue;
      // (Esri's sea is the map's sea mask, where the ocean's own paper goes: the sheet leaves
      // it unfilled, so its water grey never tints the ocean the streets are multiplied onto.
      // Its lakes, reservoirs and broad rivers join it, so Lake Burley Griffin reads as water
      // as Port Jackson does - the AEC draws its seats across both)
      if (kind) { if (kind === "water") out.sea.push({ ext: L.extent, parts }); else out.fills[kind].push({ ext: L.extent, parts }); continue; }
      // a river's name along its own line (the inland waters' names)
      if (river) {
        const name = tags._name_global || tags._name;
        if (name && f.type === 2 && RIVER_NAME.test(name)) for (const pt of parts) out.rivers.push({ name, ext: L.extent, pts: pt });
        continue;
      }
      // names: a road's along its label line (route shields carry only _name - left out),
      // a park's or a water's at its label point
      if (L.name === "Road/label") {
        const name = tags._name_global;
        if (name && f.type === 2 && tags.Viz !== 3) for (const pt of parts) out.names.push({ name, rank: /\b(Lane|Place|Mews)\b/.test(name) ? 4 : ROAD_RANK[tags._label_class] ?? 3, ext: L.extent, pts: pt });
        continue;
      }
      if (spot) {
        const name = tags._name_global || tags._name;
        if (name && f.type === 1) for (const pt of parts) out.spots.push({ name, kind: spot, ext: L.extent, x: pt[0], y: pt[1] });
        continue;
      }
      if (L.name === "Railroad") { out.rail.push({ ext: L.extent, parts }); continue; }
      if (L.name === "Water line") { out.waterL.push({ ext: L.extent, parts }); continue; }
      if (tags.Viz === 3) continue; // Esri's suppression lane
      const cls = typeof tags._symbol === "number" ? tags._symbol >> 1 : -1;
      if (cls < 0 || cls > 10 || (tags._symbol & 1)) continue;
      (L.name === "Road" ? out.roads : out.tuns)[cls].push({ ext: L.extent, parts });
    }
  }
}
// the tile's sea (Esri's "Marine area": every ocean, bay and harbour, and
// nothing inland) as one path in the tile's unit square
function seaPath(bkts) {
  const p = new Path2D();
  for (const bkt of bkts) {
    const k = 1 / bkt.ext;
    for (const r of bkt.parts) { p.moveTo(r[0] * k, r[1] * k); for (let i = 2; i < r.length; i += 2) p.lineTo(r[i] * k, r[i + 1] * k); p.closePath(); }
  }
  return p;
}
// command streams to flat [x0,y0,x1,y1,...] parts; rings remembered as closed
const zig = (v) => (v >> 1) ^ -(v & 1);
function decodeParts(geom) {
  const parts = []; let x = 0, y = 0, i = 0, cur = null;
  while (i < geom.length) {
    const cmd = geom[i++], id = cmd & 7, n = cmd >> 3;
    if (id === 7) { if (cur) cur.closed = true; continue; }
    for (let k = 0; k < n; k++) {
      x += zig(geom[i++]); y += zig(geom[i++]);
      if (id === 1) { cur = [x, y]; parts.push(cur); } else if (cur) cur.push(x, y);
    }
  }
  return parts;
}
/* and the sheet back out of it: grey-canvas colours measured off the raster
   sheets themselves (land exactly STREET_LAND so the land-lift still reads
   plain land), road width by class against zoom in tile-256 px */
const SHEET = {
  // (on paper the built-up tint is left out: under a multiply it greyed every
  // city seat's colour for no information the streets don't already give)
  light: { land: "#efefef", urban: "#efefef", water: "#d0cfd4", park: "#e3e8e2", line: "#ffffff", case: "#d3d4d6", tcase: "#dedfe1", tline: "#fcfcfc", rail: "#c9cacc", railBox: "#f7f7f7" },
  dark: { land: "#474749", urban: "#505052", water: "#232227", park: "#4a4c4b", line: "#666668", case: "#3a3b3d", tcase: "#434446", tline: "#5c5c5f", rail: "#5e5e60", railBox: "#383839" },
};
// fwy, hwy, fwy-ramp, major, major-ramp, minor, minor-ramp, local, service, walking, 4wd
const RW = [
  [[12, 1.0], [14, 2.8], [16, 5.5], [18, 16]], [[12, 0.9], [14, 2.6], [16, 5.0], [18, 15]],
  [[12, 0.5], [14, 1.4], [16, 2.8], [18, 8]], [[12, 0.8], [14, 2.4], [16, 4.6], [18, 13]],
  [[12, 0.5], [14, 1.2], [16, 2.4], [18, 7]], [[12, 0.6], [14, 2.0], [16, 3.8], [18, 11]],
  [[12, 0.4], [14, 1.0], [16, 2.0], [18, 6]], [[13, 0.6], [15, 1.6], [16, 2.4], [18, 9]],
  [[14, 0.6], [16, 1.6], [18, 6]], [[15, 0.8], [16, 1.2], [18, 5]], [[14, 0.5], [16, 1.2], [18, 4]],
];
const ROAD_ORDER = [10, 9, 8, 7, 6, 5, 4, 3, 1, 0, 2]; // the little roads go under the big ones
const SWT = (stops, z) => {
  if (z <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) { const [z1, w1] = stops[i], [z0, w0] = stops[i - 1]; if (z <= z1) return w0 + ((w1 - w0) * (z - z0)) / (z1 - z0); }
  return stops[stops.length - 1][1];
};
function renderTile(parsed, dark, z, px) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = px;
  const g = cv.getContext("2d"), pal = dark ? SHEET.dark : SHEET.light, W256 = px / 256;
  g.lineJoin = g.lineCap = "round";
  g.fillStyle = pal.land; g.fillRect(0, 0, px, px);
  const fillParts = (bkt) => {
    const k = px / bkt.ext;
    g.beginPath();
    for (const r of bkt.parts) { g.moveTo(r[0] * k, r[1] * k); for (let i = 2; i < r.length; i += 2) g.lineTo(r[i] * k, r[i + 1] * k); g.closePath(); }
    g.fill();
  };
  const strokeParts = (bkt, w) => {
    const k = px / bkt.ext;
    g.lineWidth = w;
    g.beginPath();
    for (const r of bkt.parts) { g.moveTo(r[0] * k, r[1] * k); for (let i = 2; i < r.length; i += 2) g.lineTo(r[i] * k, r[i + 1] * k); if (r.closed) g.closePath(); }
    g.stroke();
  };
  for (const key of ["urban", "park", "water"]) { g.fillStyle = pal[key]; for (const bkt of parsed.fills[key]) fillParts(bkt); }
  if (parsed.waterL.length) { g.strokeStyle = pal.water; for (const bkt of parsed.waterL) strokeParts(bkt, Math.max(0.8 * W256, SWT([[11, 1], [14, 1.4], [17, 2.5]], z) * W256)); }
  if (parsed.rail.length) {
    g.strokeStyle = pal.railBox; for (const bkt of parsed.rail) strokeParts(bkt, SWT([[11, 1.2], [14, 1.8], [18, 3]], z) * W256);
    g.strokeStyle = pal.rail; for (const bkt of parsed.rail) strokeParts(bkt, SWT([[11, 0.7], [14, 0.9], [18, 1.2]], z) * W256);
  }
  for (const cls of ROAD_ORDER) { // tunnels first, every casing under every line
    const w = SWT(RW[cls], z); if (w <= 0) continue;
    g.strokeStyle = pal.tcase; for (const bkt of parsed.tuns[cls]) strokeParts(bkt, (w + 1.6) * W256);
  }
  for (const cls of ROAD_ORDER) {
    const w = SWT(RW[cls], z); if (w <= 0) continue;
    g.strokeStyle = pal.tline; for (const bkt of parsed.tuns[cls]) strokeParts(bkt, w * W256);
  }
  for (const cls of ROAD_ORDER) {
    const w = SWT(RW[cls], z); if (w <= 0) continue;
    g.strokeStyle = pal.case; for (const bkt of parsed.roads[cls]) strokeParts(bkt, (w + (cls <= 8 ? 1.6 : 0)) * W256);
  }
  for (const cls of ROAD_ORDER) {
    const w = SWT(RW[cls], z); if (w <= 0) continue;
    g.strokeStyle = pal.line; for (const bkt of parsed.roads[cls]) strokeParts(bkt, w * W256);
  }
  return cv;
}
// a tile's corners on the canvas, in device pixels: top-left, top-right, bottom-left, bottom-right
function tileQuad(z, x, y) {
  const n = 2 ** z, out = [];
  for (const [u, v] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) {
    const p = proj(unmerc(u / n, v / n));
    out.push([(p[0] * T.k + T.x) * dpr, (p[1] * T.k + T.y) * dpr]);
  }
  return out;
}
// an image (or the part of it at sx, sy, sw square) laid on a quad by the
// affine that best fits its four corners, half a pixel over its edges so no
// seam opens between neighbours
function quadFit(q) {
  const [a, b, c, d] = q;
  const B = [(b[0] - a[0] + d[0] - c[0]) / 2, (b[1] - a[1] + d[1] - c[1]) / 2];
  const C = [(c[0] - a[0] + d[0] - b[0]) / 2, (c[1] - a[1] + d[1] - b[1]) / 2];
  const o = [(a[0] + b[0] + c[0] + d[0]) / 4 - (B[0] + C[0]) / 2, (a[1] + b[1] + c[1] + d[1]) / 4 - (B[1] + C[1]) / 2];
  return { m: [B[0], B[1], C[0], C[1], o[0], o[1]], e: 0.5 / Math.max(1, Math.min(Math.hypot(B[0], B[1]), Math.hypot(C[0], C[1]))) };
}
function drawQuad(g, img, sx, sy, sw, q, alpha) {
  const { m, e } = quadFit(q);
  g.globalAlpha = alpha;
  g.setTransform(...m);
  g.drawImage(img, sx, sy, sw, sw, -e, -e, 1 + 2 * e, 1 + 2 * e);
}
// a tile's sea laid on its quad (or a coarser tile's, its part at ox, oy of
// s squares a side), clipped to the quad so it never covers a neighbour's
// (or, given a line width in device px, its edge: the clip keeps the tile's
// buffer ring, past its square, out of the stroke, so only the coast draws)
function seaQuad(g, sea, q, s = 1, ox = 0, oy = 0, line = 0) {
  const { m, e } = quadFit(q);
  g.setTransform(...m);
  g.save();
  g.beginPath(); g.rect(-e, -e, 1 + 2 * e, 1 + 2 * e); g.clip();
  if (s !== 1) g.transform(s, 0, 0, s, -ox, -oy);
  if (line) { g.lineWidth = line / (s * Math.min(Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3]))); g.stroke(sea); } else g.fill(sea);
  g.restore();
}
/* The streets come in two steps around the seat fills. prepStreets lays the
   tiles under the view on a sheet the size of the canvas, and their sea on a
   mask beside it; layStreets multiplies (screens) the sheet over the fills.
   The mask lets Esri's coast stand as the map's only one from street zoom:
   the AEC's coastline is coarse (Craggy Island is 23 points in its own
   file) and sits typically 10-40m, at worst ~120m, off Esri's, so two
   coasts showed. Where every tile in view has a sea to hand (cover), the
   seats are drawn grown past their AEC coasts (SEA_GROW, drawGeo) and laySea
   then puts the plain sea back over everything seaward of Esri's coast. */
let seaCv = null, seaLay = null, prepKnown = null;
/* An island the AEC draws and Esri's sea covers whole (Curtis Island, in
   Bass: Esri has it only as a reserve laid over its sea) would be cut away
   with the sea. Each small ring of the seats' (under ~100 km2) that is not
   the seat's main body is tested at a few points inside it against the sea
   of the tiles they lie in, once a tile, and one the sea holds at every
   point read is cut back out of the mask, its AEC coast drawn.
   Never the main body: a city seat is under 100 km2 itself, and the AEC
   draws it across its harbour, so a seat whose middle fell on the water
   (Warringah 2025 and Sydney 2010 and 2001, the middle of their bounds in
   Port Jackson) was "rescued" whole and its AEC polygon laid back over
   the harbour, angular across the water, while its neighbours' years
   (North Sydney's middle is on land) showed Esri's harbour. One point
   could equally read a river-split piece of land as sea, hence several. */
// (a seat's small rings, made the first time the seat is in view at street zoom)
function islets(g, i) {
  const all = (g.islets ??= []);
  if (all[i]) return all[i];
  const out = (all[i] = []), P = g.proj, ps = g.polys(i);
  if (ps) {
    let main = 0, top = -1;
    ps.forEach((pg, k) => { const a = Math.abs(ringArea(pg.outer)); if (a > top) { top = a; main = k; } });
    ps.forEach((pg, k) => {
      const r = pg.outer; if (k === main || Math.abs(ringArea(r)) > 5) return;
      const [cx, cy] = ringMid(r);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let k = 0; k < r.length; k += 2) { x0 = Math.min(x0, r[k]); x1 = Math.max(x1, r[k]); y0 = Math.min(y0, r[k + 1]); y1 = Math.max(y1, r[k + 1]); }
      const path = new Path2D();
      for (let k = 0; k < r.length; k += 2) (k ? path.lineTo : path.moveTo).call(path, r[k], r[k + 1]);
      path.closePath();
      // the middle, and the middle of the widest span a quarter and three quarters down
      const pts = [ringInside(r, cx, cy), ringInside(r, NaN, y0 + (y1 - y0) / 4), ringInside(r, NaN, y0 + (3 * (y1 - y0)) / 4)]
        .filter((p, k, a) => isFinite(p[0]) && a.findIndex((q) => q[0] === p[0] && q[1] === p[1]) === k);
      out.push({ i, bb: [[x0, y0], [x1, y1]], at: pts.map((p) => ({ m: merc(P.invert(p)), seen: new WeakMap() })), path });
    });
  }
  return out;
}
// a point inside a flat ring: the middle of its bounds where that is in it,
// else the middle of the widest span of the line across it there
function ringInside(r, cx, cy) {
  const xs = [];
  for (let k = 0, n = r.length; k < n; k += 2) {
    const ax = r[k], ay = r[k + 1], bx = r[(k + 2) % n], by = r[(k + 3) % n];
    if ((ay <= cy) !== (by <= cy)) xs.push(ax + ((cy - ay) * (bx - ax)) / (by - ay));
  }
  xs.sort((a, b) => a - b);
  let best = [cx, cy], w = -1, mid = false;
  for (let k = 0; k + 1 < xs.length; k += 2) { if (xs[k] <= cx && cx <= xs[k + 1]) mid = true; if (xs[k + 1] - xs[k] > w) { w = xs[k + 1] - xs[k]; best = [(xs[k] + xs[k + 1]) / 2, cy]; } }
  return mid ? [cx, cy] : best;
}
function rescue(st, sg) {
  const m = M(); if (!m) return;
  const g = geoOf(m), [x0, y0, x1, y1] = viewBox();
  hitCtx.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < m.divs.length; i++) if (inBox(g.bb[i], x0, y0, x1, y1)) for (const r of islets(g, i)) {
    if (!inBox(r.bb, x0, y0, x1, y1)) continue;
    // saved when every point a tile in hand reads is sea (and one at least is read)
    let read = 0, dry = false;
    for (const p of r.at) {
      for (const { tz, tx, ty, a: [sea, , s = 1, ox = 0, oy = 0] } of st.seas) {
        const n = 2 ** tz, u = p.m[0] * n - tx, v = p.m[1] * n - ty;
        if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
        let wet = p.seen.get(sea);
        if (wet == null) p.seen.set(sea, (wet = hitCtx.isPointInPath(sea, (u + ox) / s, (v + oy) / s)));
        read++; if (!wet) dry = true;
        break;
      }
      if (dry) break;
    }
    if (read && !dry) st.saved.push(r);
  }
  if (!st.saved.length) return;
  sg.save();
  sg.setTransform(dpr * T.k, 0, 0, dpr * T.k, dpr * T.x, dpr * T.y);
  sg.globalCompositeOperation = "destination-out";
  for (const r of st.saved) sg.fill(r.path);
  sg.restore();
}
function prepStreets(alpha) {
  streetDrawn.length = 0;
  if (!proj || alpha <= 0.004) return null;
  const dark = TH.dark, W = canvas.width, H = canvas.height, now = performance.now();
  streetUse++;
  drainTiles();
  const inv = (sx, sy) => merc(proj.invert([(sx - T.x) / T.k, (sy - T.y) / T.k]));
  // the zoom whose pixels match the screen's, read at the middle of the view
  const m0 = inv(Wpx / 2, Hpx / 2), m1 = inv(Wpx / 2 + 64, Hpx / 2);
  const per = Math.hypot(m1[0] - m0[0], m1[1] - m0[1]) / 64;
  // z against the tile's CSS size (256): per-tile art is tilePx() wide so the
  // 512-px artwork still meets the screen 1:1 on a dpr-2 display
  const z = clamp(Math.round(-Math.log2(per * 256) - 0.2), STREETS.zMin, STREETS.zMax), n = 2 ** z;
  // the tiles under the view: its rim carried into Mercator
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [u, v] of [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5]]) {
    const p = inv(u * Wpx, v * Hpx);
    x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
  }
  const tx0 = Math.floor(x0 * n), tx1 = Math.floor(x1 * n), ty0 = Math.floor(y0 * n), ty1 = Math.floor(y1 * n);
  if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > 400) return null; // never at these zooms; a guard
  if (!streetCv) { streetCv = document.createElement("canvas"); seaCv = document.createElement("canvas"); }
  if (streetCv.width !== W || streetCv.height !== H) { streetCv.width = seaCv.width = W; streetCv.height = seaCv.height = H; }
  const g = streetCv.getContext("2d"), land = dark ? STREET_LAND.dark : STREET_LAND.light;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
  g.fillStyle = `rgb(${land},${land},${land})`; g.fillRect(0, 0, W, H);
  const sg = seaCv.getContext("2d");
  sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, W, H); sg.fillStyle = "#000";
  // known: the quads whose sea is in hand (a tile's own, a coarser one's part, or all
  // four finer ones'), where Esri's coast stands in for the AEC's
  const seas = [], known = new Path2D();
  let some = false;
  const sea1 = (tz, tx, ty, ...a) => { seaQuad(sg, ...a); seas.push({ tz, tx, ty, a }); };
  const know = (q) => {
    // a pixel past its edges, so no hairline of the unknown opens between two known quads
    const cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, cy = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
    [0, 1, 3, 2].forEach((c, k) => { const dx = q[c][0] - cx, dy = q[c][1] - cy, d = Math.hypot(dx, dy) || 1; (k ? known.lineTo : known.moveTo).call(known, q[c][0] + dx / d, q[c][1] + dy / d); });
    known.closePath(); some = true;
  };
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const q = tileQuad(z, tx, ty);
    if (Math.max(q[0][0], q[1][0], q[2][0], q[3][0]) < 0 || Math.min(q[0][0], q[1][0], q[2][0], q[3][0]) > W
      || Math.max(q[0][1], q[1][1], q[2][1], q[3][1]) < 0 || Math.min(q[0][1], q[1][1], q[2][1], q[3][1]) > H) continue;
    const t = tileAt(dark, z, tx, ty, true);
    const f = t && t.ready ? clamp((now - t.ready) / 200, 0, 1) : 0;
    let sea = !!(t && t.ready);
    if (sea) sea1(z, tx, ty, t.sea, q);
    if (f < 1) {
      // until it arrives (and while it fades in): the nearest coarser tile on hand,
      // else the finer ones of the zoom just left
      let held = false;
      for (let up = 1; up <= 6 && z - up >= STREETS.zMin && !held; up++) {
        const s = 2 ** up, px = tx >> up, py = ty >> up, pt = tileAt(dark, z - up, px, py, false);
        if (pt && pt.ready) {
          const w = pt.cv.width / s; drawQuad(g, pt.cv, (tx - px * s) * w, (ty - py * s) * w, w, q, 1); held = true;
          if (!sea) { sea1(z, tx, ty, pt.sea, q, s, tx - px * s, ty - py * s); sea = true; }
        }
      }
      if (!held && z < STREETS.zMax) {
        let kids = 0;
        for (let k = 0; k < 4; k++) {
          const cx = 2 * tx + (k & 1), cy = 2 * ty + (k >> 1), ct = tileAt(dark, z + 1, cx, cy, false);
          if (ct && ct.ready) { const cq = tileQuad(z + 1, cx, cy); drawQuad(g, ct.cv, 0, 0, ct.cv.width, cq, 1); if (!sea) sea1(z + 1, cx, cy, ct.sea, cq); kids++; }
        }
        if (kids === 4) sea = true;
      }
      if (t && t.ready) needFrame = true;
    }
    if (sea) know(q);
    if (f > 0) { drawQuad(g, t.cv, 0, 0, t.cv.width, q, f); streetDrawn.push({ t, z, tx, ty, f }); }
  }
  // the plain land to nothing: lifted to white on paper, differenced to black on the dark page
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  g.globalCompositeOperation = dark ? "difference" : "lighter";
  const lift = dark ? land : 255 - land;
  g.fillStyle = `rgb(${lift},${lift},${lift})`; g.fillRect(0, 0, W, H);
  // on paper the streets come in at half strength over a seat's opening view
  // and reach full strength at street zoom, so a city seat still reads as its
  // colour first; on the dark page they are quiet already
  const st = { a: alpha * (dark ? 0.85 : 0.5 + 0.5 * smooth(300, 1000, T.k)), op: dark ? "screen" : "multiply", known: some ? known : null, seas, saved: [] };
  if (some) rescue(st, sg);
  // (a dry lake stays land, its seat's colour under its salt-lake marks: drawDryLakes)
  if (some) {
    const dl = S.waterOff ? [] : dryInView(M());
    if (dl.length) {
      sg.save(); sg.setTransform(dpr * T.k, 0, 0, dpr * T.k, dpr * T.x, dpr * T.y); sg.globalCompositeOperation = "destination-out";
      for (const p of dl) sg.fill(p, "evenodd");
      sg.restore();
    }
  }
  prepKnown = st.known;
  return st;
}
function layStreets(st) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = st.a; ctx.globalCompositeOperation = st.op;
  ctx.drawImage(streetCv, 0, 0);
  ctx.restore();
}
// the sea where Esri's lies: whatever the seats put there cut away, the ocean laid back
// beneath, and the sheet's own marks on the water (a bridge, a pier) over it as the
// streets lie on the land
function laySea(m, st, alpha) {
  const W = canvas.width, H = canvas.height;
  if (!seaLay) seaLay = document.createElement("canvas");
  if (seaLay.width !== W || seaLay.height !== H) { seaLay.width = W; seaLay.height = H; }
  const L = seaLay.getContext("2d");
  L.setTransform(1, 0, 0, 1, 0, 0); L.globalAlpha = 1; L.globalCompositeOperation = "source-over";
  L.clearRect(0, 0, W, H);
  L.drawImage(streetCv, 0, 0);
  L.globalCompositeOperation = "destination-in"; L.drawImage(seaCv, 0, 0);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = "destination-out"; ctx.drawImage(seaCv, 0, 0);
  ctx.restore();
  oceanUnder(m);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha * st.a; ctx.globalCompositeOperation = st.op; ctx.drawImage(seaLay, 0, 0);
  ctx.globalAlpha = alpha; ctx.globalCompositeOperation = "source-over";
  // the coast's hairline, as the AEC's was drawn, along Esri's
  ctx.strokeStyle = css(TH.coast, 0.55 * dmLine()); ctx.lineJoin = "round";
  for (const { a: [sea, q, s = 1, ox = 0, oy = 0] } of st.seas) seaQuad(ctx, sea, q, s, ox, oy, 0.7 * dpr);
  // and the AEC's, round an island Esri's sea swallows whole
  if (st.saved.length) {
    ctx.setTransform(dpr * T.k, 0, 0, dpr * T.k, dpr * T.x, dpr * T.y); ctx.lineWidth = 0.7 / T.k;
    for (const r of st.saved) ctx.stroke(r.path);
  }
  ctx.restore();
}
/* the names: streets along their own line, parks and water level, read from
   the same tiles and set on the screen after the map's own labels, so a seat,
   booth or dot never gives way to one. A street's name turns with the street
   as it lies on this map, and a park's sits level - the sheet's lettering
   never rides the tile's tilt through the projection. */
// the tile zoom each road rank is named from: nothing at a seat's opening
// view (z13 for a city seat), where the booths' names already fill it
const NAME_Z = [14, 14, 15, 15, 17];
const NAME_GAP = 240; // px between two labels of one name
function tileLabels(e) {
  const t = e.t;
  if (t.lab) return t.lab;
  const n = 2 ** e.z, at = (px, py, ext) => proj(unmerc((e.tx + px / ext) / n, (e.ty + py / ext) / n));
  const roads = (t.names || []).map((r) => {
    const q = new Float64Array(r.pts.length);
    for (let i = 0; i < r.pts.length; i += 2) { const p = at(r.pts[i], r.pts[i + 1], r.ext); q[i] = p[0]; q[i + 1] = p[1]; }
    return { name: r.name, rank: r.rank, q };
  });
  const spots = (t.spots || []).map((s) => { const p = at(s.x, s.y, s.ext); return { name: s.name, kind: s.kind, x: p[0], y: p[1] }; });
  const rivers = (t.rivers || []).map((r) => {
    const q = new Float64Array(r.pts.length);
    for (let i = 0; i < r.pts.length; i += 2) { const p = at(r.pts[i], r.pts[i + 1], r.ext); q[i] = p[0]; q[i + 1] = p[1]; }
    return { name: r.name, q };
  });
  return (t.lab = { roads, spots, rivers });
}
function drawStreetNames(placed, obst, alpha) {
  if (!proj || alpha <= 0.02 || !streetDrawn.length) return;
  const th = TH, dark = th.dark, z = streetDrawn[0].z, seen = new Map();
  const hits = (r) => { for (const q of placed) if (!(r[2] < q[0] || r[0] > q[2] || r[3] < q[1] || r[1] > q[3])) return true; for (const q of obst) if (!(r[2] < q[0] || r[0] > q[2] || r[3] < q[1] || r[1] > q[3])) return true; return false; };
  const near = (name, x, y) => { const l = seen.get(name); if (!l) return false; for (const [a, b] of l) if (Math.hypot(a - x, b - y) < NAME_GAP) return true; return false; };
  const note = (name, x, y) => { if (!seen.has(name)) seen.set(name, []); seen.get(name).push([x, y]); };
  const roads = [], spots = [];
  for (const e of streetDrawn) {
    const lab = tileLabels(e);
    for (const r of lab.roads) if (z >= NAME_Z[r.rank]) roads.push({ r, f: e.f });
    for (const s of lab.spots) if (s.kind !== "water") spots.push({ s, f: e.f });
  }
  roads.sort((a, b) => a.r.rank - b.r.rank || b.r.q.length - a.r.q.length);
  ctx.lineJoin = "round"; ctx.textBaseline = "middle"; ctx.textAlign = "center";
  const ink = css(th.ink3), halo = dark ? "rgba(0,0,0,0.4)" : css(th.bg, 0.8);
  const draw = (txt, x, y, ang, f) => {
    ctx.save();
    ctx.globalAlpha = alpha * f;
    ctx.translate(x, y); if (ang) ctx.rotate(ang);
    ctx.lineWidth = 2.6; ctx.strokeStyle = halo; ctx.strokeText(txt, 0, 0);
    ctx.fillStyle = ink; ctx.fillText(txt, 0, 0);
    ctx.restore();
  };
  // a street: the straightest run of its line at its middle (or a third of the
  // way either side) long enough for the name, the text turned to it and kept
  // reading left to right; its room is a row of squares along it
  let n = 0;
  for (const { r, f } of roads) {
    if (n >= 48) break;
    ctx.font = `${r.rank <= 1 ? 600 : 500} ${r.rank <= 1 ? 10.5 : 10}px ${SANS}`;
    const w = ctx.measureText(r.name).width, h = 12, q = r.q, m = q.length / 2;
    if (m < 2) continue;
    const X = new Float64Array(m), Yp = new Float64Array(m), L = new Float64Array(m);
    for (let i = 0; i < m; i++) { X[i] = q[2 * i] * T.k + T.x; Yp[i] = q[2 * i + 1] * T.k + T.y; if (i) L[i] = L[i - 1] + Math.hypot(X[i] - X[i - 1], Yp[i] - Yp[i - 1]); }
    const len = L[m - 1];
    if (len < w + 16) continue;
    const ptAt = (d) => { let i = 1; while (i < m - 1 && L[i] < d) i++; const u = (d - L[i - 1]) / (L[i] - L[i - 1] || 1); return [X[i - 1] + (X[i] - X[i - 1]) * u, Yp[i - 1] + (Yp[i] - Yp[i - 1]) * u]; };
    for (const at of [0.5, 0.3, 0.7]) {
      const c = len * at; if (c - w / 2 < 0 || c + w / 2 > len) continue;
      const a = ptAt(c - w / 2), b = ptAt(c + w / 2);
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < w * 0.96) continue;
      const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
      if (cx < 4 || cy < 4 || cx > Wpx - 4 || cy > Hpx - 4) continue;
      if (near(r.name, cx, cy)) break;
      let ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;
      const k = Math.max(1, Math.ceil(w / h)), boxes = [];
      for (let j = 0; j < k; j++) { const d = ((j + 0.5) / k - 0.5) * w, x = cx + Math.cos(ang) * d, y = cy + Math.sin(ang) * d; boxes.push([x - h / 2, y - h / 2, x + h / 2, y + h / 2]); }
      if (boxes.some((bx) => bx[0] < 2 || bx[1] < 2 || bx[2] > Wpx - 2 || bx[3] > Hpx - 2 || hits(bx))) continue;
      placed.push(...boxes); note(r.name, cx, cy); n++;
      draw(r.name, cx, cy, ang, f);
      break;
    }
  }
  // parks and water: level, italic, from the same zoom as the minor roads
  if (z >= NAME_Z[2]) for (const { s, f } of spots) {
    const x = s.x * T.k + T.x, y = s.y * T.k + T.y;
    if (x < 0 || y < 0 || x > Wpx || y > Hpx || near(s.name, x, y)) continue;
    ctx.font = `italic ${s.kind === "water" ? 500 : 400} 10.5px ${SANS}`;
    const w = ctx.measureText(s.name).width, bx = [x - w / 2 - 2, y - 7, x + w / 2 + 2, y + 7];
    if (bx[0] < 2 || bx[2] > Wpx - 2 || bx[1] < 2 || bx[3] > Hpx - 2 || hits(bx)) continue;
    placed.push(bx); note(s.name, x, y);
    draw(s.name, x, y, 0, f);
  }
}
let creditOn = false;
function showCredit(on) {
  if (on === creditOn) return;
  creditOn = on; $("#credit").hidden = !on; if (dawnOn()) dmFurn = null;
}

/* ----- the islands -----
   Norfolk, Lord Howe, Christmas and the Cocos (Keeling) Islands lie hundreds
   to thousands of km past the mainland frame the seats are clipped to, so
   each is drawn in a box of its own, north up at its own scale, the way
   printed maps inset them. At the country view a box sits in the sea on its
   own side of the continent (the Indian Ocean pair off the north-west, the
   Tasman pair off the south-east) and moves with the map. When the selection
   holds its seat (Bean, Sydney or Lingiari, or their state) the box docks,
   larger, beside the seat in room the fit keeps clear, with its polling
   places drawn and live; it glides between the two, and fades as the reader
   zooms well past the docked fit. A box is a way there, too: a click on it,
   or zooming in on it, flies the map out to the island where it lies, coast,
   streets and polling places at any zoom, with a way back to its seat; the
   box itself steps aside while the island shows. */
// the boxes at sea go in two pairs, each a diagonal as the islands lie (Christmas
// north-east of Cocos, Norfolk north-east of Lord Howe), the pair's middle at a
// fraction of the home box: in the sea inside it where the stage is wider than
// the map (side), else in the room the stage leaves above and below the map
// (stacked) - off the north-west and south-east coasts either way
const ISL_PAIRS = [["christmas", "cocos"], ["norfolk", "lordhowe"]];
const ISL_AT = { side: [[0.14, 0.145], [1.015, 0.78]], stacked: [[0.2, -0.15], [0.86, 1.07]] };
const ISL_SHORT = { cocos: "Cocos Islands" };
// the caption's line under a box at sea, and its band inside a docked box; the room between docked boxes
const ISL_CAP = 15, ISL_DCAP = 20, ISL_GAP = 10;
const islSea = () => clamp(HOME.k * 96, 42, 64);
const islDock = () => (isPhone() ? 92 : 124);
let dock = null; // { side: "left" | "bottom", k }: the docked fit fitSelection last made, else null
const islAnim = new Map();
let islDrawn = [];
// the island the camera is out at (its key), else null: only then does the pan reach past the mainland frame
let away = null;
const islOf = (m, key) => (m && m.isl ? m.isl.find((q) => q.key === key) || null : null);
// the island the selection is out at: one opened by name, or the island of a chosen polling place
function selIsland() {
  const m = M(); if (!m || !m.isl) return null;
  if (S.sel.isl) return islOf(m, S.sel.isl);
  if (S.sel.level === "booth" && m.booth.isl[S.sel.booth] >= 0) return m.isl[m.booth.isl[S.sel.booth]];
  return null;
}
// out to an island: its seat opened (an island in no seat that year opens alone)
function goIsland(key, o) {
  const m = M(), q = islOf(m, key); if (!q) return;
  const i = q.seat;
  select(i != null ? { level: "div", st: m.divs[i].st, div: i, isl: key } : { level: "aus", isl: key }, { dur: 1300, ...o });
}
// on screen as land, big enough to read: its box then steps aside
const islShows = (q) => { const x0 = q.mbb[0][0] * T.k + T.x, x1 = q.mbb[1][0] * T.k + T.x, y0 = q.mbb[0][1] * T.k + T.y, y1 = q.mbb[1][1] * T.k + T.y; return x1 - x0 > 30 && x1 > 0 && x0 < Wpx && y1 > 0 && y0 < Hpx; };
// the islands the selection holds: its seat's, or (a state) its seats'
function heldIslands(m) {
  if (!m || !m.isl || dmDotMap()) return []; // (the Dawn page's maps of members draw no boxes, and leave no room for them)
  const sd = selDiv();
  if (selIsland()) return [];
  if (sd != null) return m.isl.filter((s) => s.seat === sd);
  if (S.sel.level === "state") return m.isl.filter((s) => s.seat != null && m.divs[s.seat].st === S.sel.st);
  return [];
}
// the room the election stamp (app-6) takes up from the stage's foot at its left
// corner, the docked boxes' corner: they stand above it, never under its "Now".
// Read from the stamp's styles, not its box, so it holds before the stamp has text
// and while it is faded out (it comes up at every year change)
function stampFoot() {
  if (dawnOn() && !FS.on && dmNarrow()) return dmKeyFoot(); // (the Dawn phone's key has that corner)
  let el = null; try { el = stampEl; } catch { return 0; } // (app-6 declares it: in its TDZ before boot)
  if (!el || !el.isConnected) return 0;
  const cs = getComputedStyle(el); if (cs.display === "none") return 0;
  const k = el.firstElementChild, y = k && k.nextElementSibling, r = y && y.nextElementSibling;
  if (!k || !y) return 0;
  const ck = getComputedStyle(k), cy = getComputedStyle(y);
  const lh = (c) => (parseFloat(c.lineHeight) || parseFloat(c.fontSize) * 1.2);
  const h = lh(ck) + lh(cy) + parseFloat(cy.paddingTop) + parseFloat(cy.paddingBottom) + (r ? r.offsetHeight + parseFloat(getComputedStyle(r).marginTop) : 0);
  return (parseFloat(cs.bottom) || 0) + h + 8;
}
// the docked boxes' foot: the stage's pad, or higher where the stamp stands
const dockFoot = (p) => Math.max(p.b, stampFoot());
// docked boxes: a column up from the stamp at the stage's left, or a row along the foot above it
// (or, on the Dawn page, a column up its right side)
function dockRects(n, side) {
  const p = stagePads(), D = islDock(), out = [], fb = dockFoot(p);
  for (let i = 0; i < n; i++) {
    const h = D + ISL_DCAP;
    if (side === "right") out.push({ x: Wpx - p.l - D, y: Hpx - p.b - h - (n - 1 - i) * (h + ISL_GAP), w: D, h });
    else if (side === "left") out.push({ x: p.l, y: Hpx - fb - h - (n - 1 - i) * (h + ISL_GAP), w: D, h });
    else out.push({ x: p.l + i * (D + ISL_GAP), y: Hpx - fb - h, w: D, h });
  }
  return out;
}
// the fit of a selection that holds islands keeps their docked boxes clear,
// in a column at the left or a row along the foot, whichever leaves the seat larger
function dockedFit(box, n) {
  const D = islDock(), p = stagePads(), opts = [], fb = dockFoot(p);
  if (n * (D + ISL_DCAP) + (n - 1) * ISL_GAP <= Hpx - p.t - fb) opts.push(["left", fitTransform(box, 0, { l: D + ISL_GAP + 4 })]);
  if (n * D + (n - 1) * ISL_GAP <= Wpx - p.l - p.r) opts.push(["bottom", fitTransform(box, 0, { b: fb - p.b + D + ISL_DCAP + ISL_GAP })]);
  if (!opts.length) return { t: fitTransform(box), side: null };
  opts.sort((a, b) => b[1].k - a[1].k);
  return { t: opts[0][1], side: opts[0][0] };
}
// each box's centre at the country fit, in stage px: a pair's two boxes a box
// and a caption apart down the diagonal, the pair shifted whole onto the stage
// (captions and all) and below the cities and the hint over its top. The
// stacked places once the stage leaves the pair room above the map
// (the hint empties and the cities hide once a seat is chosen, so their foot is
// measured while they show and remembered for the stage's width)
let seaMemo = null, seaTop = { w: 0, top: 4 };
function seaSpots(m, hb, A, p) {
  const cities = $("#cities"), hint = $("#hint");
  // (in full screen the cities and the hint ride a plate off the sea, so their
  //  remembered foot is no obstacle; measuring one would shove the western
  //  pair down onto the coast)
  if (!FS.on && cities && !cities.hidden && hint && hint.textContent) {
    const st = $("#stage").getBoundingClientRect();
    let top = 4;
    // (only what stands ON the stage is in the boxes' way: the strip's rows end above it, and since
    //  2026-11-13 the hint reads under it — measured as an obstacle there, it pushed every box off the foot;
    //  and on the Dawn page's big screens the cities stand beside the stage, level with it but not on it)
    for (const el of [cities, hint]) { const r = el.getBoundingClientRect(); if (el.offsetHeight && r.bottom > st.top && r.top < st.bottom && r.right > st.left && r.left < st.right) top = Math.max(top, r.bottom - st.top + 14); }
    seaTop = { w: Wpx, top };
  }
  const top = FS.on ? (isPhone() ? FS.ins.t : p.t) + (isPhone() ? 4 : 22) : seaTop.w === Wpx ? seaTop.top : isPhone() ? 4 : p.t + 22;
  const memo = [m.year, Wpx, Hpx, HOME.k, HOME.x, HOME.y, top].join();
  if (seaMemo && seaMemo.memo === memo) return seaMemo.out;
  const room = Hpx - p.t - p.b - (hb[1][1] - hb[0][1]) * HOME.k, at = ISL_AT[room >= 2 * (A + ISL_CAP + 8) ? "stacked" : "side"];
  const dx = A * 0.62, dy = (A + ISL_CAP) / 2 + 4, out = {};
  ctx.font = `400 10.5px ${SANS}`;
  ISL_PAIRS.forEach(([ne, sw], k) => {
    const f = at[k], mx = (hb[0][0] + f[0] * (hb[1][0] - hb[0][0])) * HOME.k + HOME.x, my = (hb[0][1] + f[1] * (hb[1][1] - hb[0][1])) * HOME.k + HOME.y;
    const c = { [ne]: [mx + dx, my - dy], [sw]: [mx - dx, my + dy] };
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const key of [ne, sw]) {
      const isl = m.isl.find((q) => q.key === key), name = ISL_SHORT[key] || (isl ? isl.name : "");
      const [x, y] = c[key], half = Math.max(A, ctx.measureText(name).width + 6) / 2;
      x0 = Math.min(x0, x - half); x1 = Math.max(x1, x + half); y0 = Math.min(y0, y - A / 2); y1 = Math.max(y1, y + A / 2 + ISL_CAP);
    }
    // (kept on the clear ground: in full screen, off the plates)
    const q = FS.on ? FS.ins : { l: 0, r: 0, b: 0 }, L = q.l + 4, R = Wpx - q.r - 4, B = Hpx - q.b - 4;
    const sx = x0 < L ? L - x0 : x1 > R ? R - x1 : 0, sy = y0 < top ? top - y0 : y1 > B ? B - y1 : 0;
    // the hint's clearance can push a pair down onto the coast: step it back out to
    // sea until no box edge or caption line touches a division's land
    const g = geoOf(m);
    if (g && g.paths) {
      const dir = k === 0 ? -1 : 1;
      let out2 = 0;
      const touches = () => {
        for (const key of [ne, sw]) {
          const isl = m.isl.find((q) => q.key === key), name = ISL_SHORT[key] || (isl ? isl.name : "");
          const half = Math.max(A, ctx.measureText(name).width + 6) / 2;
          const [cx0, cy0] = [c[key][0] + sx + dir * out2, c[key][1] + sy];
          for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++) {
            const px = cx0 - half + half * i, py = cy0 - A / 2 + ((A + ISL_CAP) / 2) * j;
            const bx = (px - HOME.x) / HOME.k, by = (py - HOME.y) / HOME.k;
            for (let si = 0; si < g.paths.length; si++) {
              const bb = g.bb[si]; if (!bb || bx < bb[0][0] || bx > bb[1][0] || by < bb[0][1] || by > bb[1][1]) continue;
              if (hitCtx.isPointInPath(g.paths[si], bx, by)) return true;
            }
          }
        }
        return false;
      };
      while (out2 <= 60 && touches() && x0 + sx + dir * (out2 + 6) >= L && x1 + sx + dir * (out2 + 6) <= R) out2 += 6;
      for (const key of [ne, sw]) c[key][0] += dir * out2;
    }
    for (const key of [ne, sw]) out[key] = [c[key][0] + sx, c[key][1] + sy];
  });
  seaMemo = { memo, out };
  return out;
}
function islandCards(m) {
  if (!m.isl || !m.isl.length || !Wpx) return [];
  const held = heldIslands(m), now = performance.now(), out = [], A = islSea(), hb = homeBox(m), p = stagePads();
  const docked = dock && held.length ? dockRects(held.length, dock.side) : null;
  const sea = dawnOn() ? dmSeaSpots(m, hb, A, p) : seaSpots(m, hb, A, p);
  const dockA = dock ? 1 - smooth(2.2, 3.6, T.k / dock.k) : 1;
  for (const s of m.isl) {
    if (away === s.key || islShows(s)) { islAnim.delete(s.key); continue; } // back without a glide
    const hi = docked ? held.indexOf(s) : -1, mode = hi >= 0 ? "dock" : "sea";
    // (a phone's sea has no room for the boxes on the Dawn page: they show beside the seat or state that holds them)
    if (hi < 0 && dawnOn() && !FS.on && dmNarrow()) { islAnim.delete(s.key); continue; }
    let r;
    if (hi >= 0) r = docked[hi];
    else {
      // placed at the country fit and carried by the map from there
      const [hx, hy] = sea[s.key] || [Wpx / 2, Hpx / 2];
      const cx = ((hx - HOME.x) / HOME.k) * T.k + T.x, cy = ((hy - HOME.y) / HOME.k) * T.k + T.y;
      r = { x: cx - A / 2, y: cy - A / 2, w: A, h: A };
    }
    // the glide between the sea and the dock, from no further out than just off the stage
    let a = islAnim.get(s.key);
    if (!a || a.mode !== mode) {
      const l = a && a.last;
      a = { mode, t0: now, from: l && !reduceMotion ? { ...l, x: clamp(l.x, -l.w, Wpx), y: clamp(l.y, -l.h, Hpx) } : null };
      islAnim.set(s.key, a);
    }
    if (a.from) {
      const u = clamp((now - a.t0) / 650, 0, 1), e = ease(u);
      if (u < 1) { needFrame = true; r = { x: lerp(a.from.x, r.x, e), y: lerp(a.from.y, r.y, e), w: lerp(a.from.w, r.w, e), h: lerp(a.from.h, r.h, e) }; }
      else a.from = null;
    }
    a.last = r;
    // (a box the selection doesn't hold goes as the Dawn page's map closes in on it: another state's island, half off the stage)
    const alpha = mode === "dock" ? dockA : dawnOn() && S.sel.level !== "aus" ? 1 - smooth(1.04, 1.3, T.k / HOME.k) : 1;
    if (alpha <= 0.01 || r.x > Wpx || r.y > Hpx || r.x + r.w < 0 || r.y + r.h + ISL_CAP < 0) continue;
    out.push({ s, r, docked: mode === "dock", alpha });
  }
  return out;
}
function drawIslands(m, alpha = 1) {
  const cards = islandCards(m);
  islDrawn = [];
  if (!cards.length) return;
  const th = TH, sd = selDiv(), b = m.booth, now = performance.now(), pat = hatch();
  const rf = S.f.range && S.listUnit === "booths" ? S.f.range : null;
  ctx.save();
  ctx.lineJoin = "round";
  for (const c of cards) {
    const { s, r } = c, a = alpha * c.alpha, own = s.owner;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = a;
    // the box: the sea's own paper (no lines: a window on the island's waters), a hairline frame
    // (flat ground under the Water switch, as the map's own sea)
    const box = new Path2D();
    if (box.roundRect) box.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 3); else box.rect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
    ctx.save(); ctx.clip(box);
    if (S.waterOff) { ctx.fillStyle = css(th.bg); ctx.fillRect(r.x, r.y, r.w, r.h); }
    else layPaper(a);
    ctx.restore();
    ctx.lineWidth = 1; ctx.strokeStyle = css(th.ink3, 0.32); ctx.stroke(box);
    // the island, north up, filling the box less a margin; its seat's colour,
    // quieted, veiled and filtered as the map's own shapes are (an island in no
    // seat that year is plain land)
    // (a docked box's name heads it, so the island sits under that band)
    const pad = c.docked ? 9 : Math.max(4, r.w * 0.09), top = c.docked ? ISL_DCAP - 4 : 0;
    const k = Math.min((r.w - 2 * pad) / s.w, (r.h - top - 2 * pad) / s.h);
    const ox = r.x + (r.w - s.w * k) / 2, oy = r.y + top + (r.h - top - s.h * k) / 2;
    const places = c.docked && sd != null && s.seat === sd && s.booths.length > 0;
    let col = own == null || drawOf(m) === "balloons" || drawOf(m) === "surface" ? th.nodata : fillDiv(m, own);
    if (col && own != null) {
      if (own === sd) col = towards(col, th.bg, quietness(own, now));
      if (sd != null && own !== sd) col = towards(col, th.bg, th.veil);
      else if (S.sel.level === "state" && m.divs[own].st !== S.sel.st) col = towards(col, th.bg, th.veil * 0.85);
      if (filtersOn() && !passes(m, own)) col = towards(col, th.bg, 0.8);
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(r.x + 1, r.y + 1, r.w - 2, r.h - 2); ctx.clip();
    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
    if (col) ctx.fillStyle = css(col);
    else { pat.setTransform(new DOMMatrix().scale(1 / (dpr * k))); ctx.fillStyle = pat; }
    ctx.fill(s.path);
    ctx.strokeStyle = css(th.coast, 0.55); ctx.lineWidth = 0.7 / k; ctx.stroke(s.path);
    const hov = own != null && S.hover && S.hover.kind === "div" && S.hover.i === own;
    if (own != null && (own === sd || hov)) { ctx.strokeStyle = css(th.ink, own === sd ? 1 : 0.9); ctx.lineWidth = (own === sd ? 1.8 : 1.4) / k; ctx.stroke(s.path); }
    ctx.restore();
    // the polling places, biggest first; two at one spot (a polling place and
    // its early-voting centre) sit side by side
    const dots = [];
    if (places) {
      for (const j of s.booths.filter(j => surfacePlaceShown(m, j)).sort((p, q) => boothSizeVotes(b, q) - boothSizeVotes(b, p))) {
        const rr = clamp(3.4 * voteScale(boothSizeVotes(b, j)), 2.6, 8);
        let x = ox + (b.raw.lon[j] - s.lon0) * s.cos * k, y = oy + (s.lat1 - b.raw.lat[j]) * k;
        for (const d of dots) if (Math.hypot(d.x - x, d.y - y) < d.r + rr) x = d.x + d.r + rr + 2;
        dots.push({ j, x: clamp(x, r.x + rr + 3, r.x + r.w - rr - 3), y: clamp(y, r.y + rr + 3, r.y + r.h - rr - 3), r: rr });
      }
      pat.setTransform(new DOMMatrix().scale(1 / dpr));
      for (const d of dots) {
        ctx.globalAlpha = a * (rf && !inRange(boothColValue(m, d.j, rf.key), rf) ? 0.2 : 1);
        boothShape(ctx, b.ty[d.j], d.x, d.y, d.r + halo(d.r)); ctx.fillStyle = css(th.bg); ctx.fill();
        const bc = fillBooth(m, d.j);
        boothShape(ctx, b.ty[d.j], d.x, d.y, d.r); ctx.fillStyle = bc ? css(bc) : pat; ctx.fill();
      }
      ctx.globalAlpha = a;
      for (const d of dots) {
        const on = S.sel.level === "booth" && S.sel.booth === d.j, hv = S.hover && S.hover.kind === "booth" && S.hover.i === d.j;
        if (on || hv) { boothShape(ctx, b.ty[d.j], d.x, d.y, d.r + 2.4); ctx.lineWidth = on ? 2.4 : 1.6; ctx.strokeStyle = css(th.ink); ctx.stroke(); }
      }
    }
    // the name: heading a docked box, under a box at sea
    ctx.textBaseline = "middle";
    if (c.docked) {
      ctx.font = `500 11px ${SANS}`;
      const name = ctx.measureText(s.name).width > r.w - 16 && ISL_SHORT[s.key] ? ISL_SHORT[s.key] : s.name, nw = ctx.measureText(name).width;
      if (dawnOn() && nw > r.w - 15) ctx.font = `500 ${Math.max(9, (11 * (r.w - 15)) / nw).toFixed(2)}px ${SANS}`;
      ctx.textAlign = "left"; ctx.fillStyle = css(th.ink2); ctx.fillText(name, r.x + 8, r.y + 12);
      islDrawn.push({ s, r, dots, box: [r.x, r.y, r.x + r.w, r.y + r.h] });
    } else {
      const name = ISL_SHORT[s.key] || s.name, cx = r.x + r.w / 2, cy = r.y + r.h + 8.5;
      ctx.font = `400 10.5px ${SANS}`; ctx.textAlign = "center";
      ctx.lineWidth = 2.6; ctx.strokeStyle = css(th.sea, 0.85); ctx.strokeText(name, cx, cy);
      ctx.fillStyle = css(th.ink3); ctx.fillText(name, cx, cy);
      const tw = ctx.measureText(name).width / 2 + 3;
      islDrawn.push({ s, r, dots, box: [Math.min(r.x, cx - tw), r.y, Math.max(r.x + r.w, cx + tw), cy + 7] });
    }
  }
  ctx.restore();
}

/* ----- framing ----- */
// in full screen the plates' room is added at each edge (FS.ins), so a fit centres in the
// clear ground between them; page: true asks for the page's own (the step out of full screen)
function stagePads(page) {
  if (dawnOn() && (!FS.on || page)) return dmPads();
  const phone = isPhone();
  const p = { t: phone ? 12 : 36, b: phone ? 12 : 18, l: phone ? 8 : 12, r: phone ? 44 : 50 };
  if (FS.on && !page) { const q = FS.ins; p.t += q.t; p.r += q.r; p.b += q.b; p.l += q.l; }
  return p;
}
// a box framed in a w x h stage inside its pads
// (a stage smaller than its own pads still leaves the map some room: with none, the zoom came out below zero)
function fitFor(bb, w, h, p, maxK) {
  const [[x0, y0], [x1, y1]] = bb;
  const bw = Math.max(x1 - x0, 0.05), bh = Math.max(y1 - y0, 0.05);
  const k = Math.min(Math.max(24, w - p.l - p.r) / bw, Math.max(24, h - p.t - p.b) / bh, maxK || 2400);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return d3.zoomIdentity.translate(p.l + (w - p.l - p.r) / 2 - cx * k, p.t + (h - p.t - p.b) / 2 - cy * k).scale(k);
}
// res: room kept clear at the stage's left (l) or foot (b), for docked island
// boxes, or its top (t), for the way back from an island and its name
function fitTransform(bb, maxK, res) {
  const p = stagePads();
  if (res) { p.l += res.l || 0; p.b += res.b || 0; p.t += res.t || 0; }
  return fitFor(bb, Wpx, Hpx, p, maxK);
}
function unionBB(list) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const b of list) { if (!b) continue; x0 = Math.min(x0, b[0][0]); y0 = Math.min(y0, b[0][1]); x1 = Math.max(x1, b[1][0]); y1 = Math.max(y1, b[1][1]); } return [[x0, y0], [x1, y1]]; }
function homeBox(m) {
  const b = unionBB(m.geo.bb);
  // the state frames' whole-state home view sits 8% further out (user calls 2026-10-26):
  // the districts fill the frame a touch tighter than the federal elections read
  if (STATE_YEARS.has(m.year)) {
    const [[x0, y0], [x1, y1]] = b, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, z = 1.08;
    return [[cx + (x0 - cx) * z, cy + (y0 - cy) * z], [cx + (x1 - cx) * z, cy + (y1 - cy) * z]];
  }
  return b;
}
/* ----- zoom easing -----
   A zoom carries on past the gesture and runs down, at the pace the gesture
   left off, so its start can't be seen. A wheel notch eases in over a few
   frames, and the notches of one spin add up into one run.
   Safari (gestureend) and a phone (touchend) report the lift, so they glide on
   it. Chrome and Firefox never do: a pinch there is a stream of ctrl-wheel
   events that simply ends, whether the fingers lifted or only stopped. An
   earlier glide (5d1d1ff3) waited 140ms and fired at a slow average of the
   pace, so it set off after the fingers had stopped, and the map lurched. Here
   the end is read within a few of the stream's own beats, whatever the browser
   and the machine are managing (a busy map's stream can run at 15 a second, and
   a fixed gap reads every event of that as a stream of its own), and it carries
   on at the pace the fingers ended at, read over the stream's last few events
   alone (pinchPace). Fingers coming to rest end at next to nothing, so they
   stop with the map; fingers lifted still moving carry on as they were, slowing
   or not. Any new event takes the zoom back at once. */
const Z_EASE = 0.12,  // s: a wheel notch's ease
  Z_TAU = 0.26,       // s: the release glide's friction (it adds pace × Z_TAU octaves)
  Z_MIN_V = 0.6,      // octaves/s: under this a release has no glide
  Z_MAX_V = 5,        // octaves/s: cap on the release pace (at most 1.3 octaves of glide)
  Z_GAP = 48,         // ms: a pinch stream this quiet has ended, or 2.6 of its beats if it runs slower
  Z_GAP_MAX = 150,    // ms: and never quieter than this
  Z_NOW = 40,         // ms: the end of the stream, whose pace carries on (or 2.5 of its beats)
  Z_BEFORE = 90;      // ms: the stretch before it (or 5 of its beats)
let glide = null;     // {left: octaves still to go, tau, px, py, at, raf}
function glideCancel() {
  if (!glide) return;
  cancelAnimationFrame(glide.raf);
  glide = null;
}
function glideFrame() {
  if (!glide) return;
  const now = performance.now(), dt = Math.min(0.05, (now - glide.at) / 1000);
  glide.at = now;
  let step = glide.left * (1 - Math.exp(-dt / glide.tau));
  if (Math.abs(glide.left - step) < 0.003) step = glide.left;
  const k0 = T.k;
  zoomAt(glide.px, glide.py, Math.pow(2, step));
  glide.left -= step;
  // done: run out, or held by the clamp (the whole-country fit, or all the way
  // in); a frame too soon after the last to step at all is neither
  if (glide.left === 0 || (Math.abs(step) > 1e-6 && T.k === k0)) glide = null;
  else glide.raf = requestAnimationFrame(glideFrame);
}
// ease `oct` octaves of zoom about (px, py), adding to a run of the same kind
function zoomEase(px, py, oct, tau) {
  if (reduceMotion) { glideCancel(); zoomAt(px, py, Math.pow(2, oct)); return; }
  const lk = Math.log2(T.k), left = (glide && glide.tau === tau ? glide.left : 0) + oct;
  // the target stays inside the zoom's bounds, so spinning on past them banks nothing
  const tgt = clamp(lk + left, Math.log2(HOME.k), Math.log2(2600));
  glideCancel();
  if (Math.abs(tgt - lk) < 1e-4) return;
  glide = { left: tgt - lk, tau, px, py, at: performance.now(), raf: requestAnimationFrame(glideFrame) };
}
const zoomRelease = (px, py, v) => { if (S.view === "map" && !reduceMotion && Math.abs(v) >= Z_MIN_V) zoomEase(px, py, Math.sign(v) * Math.min(Math.abs(v), Z_MAX_V) * Z_TAU, Z_TAU); };
// the pace a pinch stream ended at (octaves/s): nothing if it was too short to read or had
// just turned, and fading out only as it falls right away, the last of a stop rather than a lift
function pinchPace(ss, beat) {
  const end = ss[ss.length - 1][0], nowMs = Math.max(Z_NOW, 2.5 * beat), wasMs = Math.max(Z_BEFORE, 5 * beat), pace = (from, to) => {
    let o = 0, t = 0, n = 0;
    for (let i = 1; i < ss.length; i++) { const age = end - ss[i][0]; if (age >= from && age < to) { o += ss[i][1]; t += ss[i][0] - ss[i - 1][0]; n++; } }
    return n >= 2 && t > 0 ? (1000 * o) / t : null;
  };
  const now = pace(0, nowMs), was = pace(nowMs, nowMs + wasMs);
  if (now == null || was == null || now * was <= 0) return 0;
  return now * smooth(0.15, 0.4, Math.abs(now) / Math.abs(was));
}
let pinch = null; // {ss: [[ms, octaves]...], beat: ms between events, px, py, timer}
function pinchStep(px, py, oct, at) {
  if (!pinch) pinch = { ss: [], beat: 0 };
  clearTimeout(pinch.timer);
  const ss = pinch.ss, last = ss.length ? ss[ss.length - 1][0] : null;
  // (a stopped pinch's next start is a new stream, not a slow beat of this one)
  if (last != null && at - last < Z_GAP_MAX) pinch.beat = pinch.beat ? pinch.beat + (at - last - pinch.beat) * 0.3 : at - last;
  ss.push([at, oct]);
  while (ss.length > 2 && at - ss[0][0] > 3 * Z_GAP_MAX) ss.shift();
  Object.assign(pinch, { px, py });
  // the first events have no beat to go by: the stream gets the long wait
  const wait = pinch.beat ? clamp(2.6 * pinch.beat, Z_GAP, Z_GAP_MAX) : Z_GAP_MAX;
  pinch.timer = setTimeout(() => { const p = pinch; pinch = null; if (p) zoomRelease(p.px, p.py, pinchPace(p.ss, p.beat)); }, wait);
}
// the map may pan anywhere inside the frame of the whole-country view, and no
// further out: at that zoom nothing moves, so a scroll there scrolls the page
function setExtent() {
  const m = M(); if (!m || !Wpx) return;
  // outside the map view the transform always rides the whole-country fit:
  // the insets grow the box after the first draw, and a transform pinned to
  // the early smaller box would later open the map on the north-west corner
  // (a zoom easing on the map itself carries on through a resize)
  const rides = S.view !== "map";
  if (rides) glideCancel();
  HOME = (dawnOn() && !FS.on && dmHome(m)) || fitTransform(homeBox(m));
  // (out at an island, the frame stretches to take it in, some way of sea around it)
  let [[ex0, ey0], [ex1, ey1]] = [[-HOME.x / HOME.k, -HOME.y / HOME.k], [(Wpx - HOME.x) / HOME.k, (Hpx - HOME.y) / HOME.k]];
  const q = islOf(m, away);
  if (q) { const pad = 12; ex0 = Math.min(ex0, q.mbb[0][0] - pad); ey0 = Math.min(ey0, q.mbb[0][1] - pad); ex1 = Math.max(ex1, q.mbb[1][0] + pad); ey1 = Math.max(ey1, q.mbb[1][1] + pad); }
  zoom.translateExtent([[ex0, ey0], [ex1, ey1]])
    .scaleExtent([HOME.k, 2600]).extent([[0, 0], [Wpx, Hpx]]);
  if (rides) { lastFit = HOME; d3.select(canvas).call(zoom.transform, HOME); }
  updateTouch();
}
function selectionBox() {
  const m = M(), g = m.geo;
  if (S.sel.isl && S.sel.level !== "booth") { const q = islOf(m, S.sel.isl); if (q) return q.mbb; }
  switch (S.sel.level) {
    case "aus": return homeBox(m);
    case "state": return (dawnOn() && S.sel.st === "ACT" && dmActBox(m)) || unionBB(m.areas[S.sel.st].idx.map((i) => g.bb[i]));
    case "div": return g.bb[S.sel.div];
    case "booth": {
      const b = m.booth, j = S.sel.booth;
      if (Number.isNaN(b.x[j])) return g.bb[S.sel.div];
      const ik = b.isl[j], k0 = fitTransform(ik >= 0 ? m.isl[ik].mbb : g.bb[S.sel.div]).k;
      const k = clamp(k0 * 1.7, 80, 900), half = Math.min(Wpx, Hpx) / k / 2;
      return [[b.x[j] - half, b.y[j] - half], [b.x[j] + half, b.y[j] + half]];
    }
  }
}
// the last view the page framed by itself, to tell it from one the reader has moved
let lastFit = null;
const atLastFit = () => lastFit && Math.abs(T.k / lastFit.k - 1) < 0.01 && Math.hypot(T.x - lastFit.x, T.y - lastFit.y) < 2;
// the page's own flight to a fit, while it lasts: its redo frames it again. A
// first seat chosen from the country view grows the key mid-flight, and the
// stage's resize must take that for the page's view, not one the reader moved
let flight = null;
function fly(t, dur, redo) {
  glideCancel();
  const s = d3.select(canvas), me = { redo, isl: away };
  flight = me;
  s.transition().duration(dur).ease(d3.easeCubicInOut).call(zoom.transform, t)
    .on("end.flight interrupt.flight", () => { if (flight === me) flight = null; });
}
// a framing of the page's own other than the selection's box - a town chosen in the search,
// a capital's button - which every later re-fit (the key growing under it, a resize, a new
// year) repeats instead of falling back to the selection's box; cleared by the next selection
let reframe = null;
// where the selection stands when it's framed, and the side its islands' boxes take
function selFrame() {
  const q = selIsland(), n = heldIslands(M()).length, c = dawnOn() && !FS.on ? dmFitSel(n) : null; // (the Dawn page's: clear of what stands on the map)
  return c || (n ? dockedFit(selectionBox(), n) : { t: fitTransform(selectionBox(), 0, q && S.sel.level !== "booth" ? { t: isPhone() ? 64 : 46 } : null), side: null });
}
function fitSelection(dur, force) {
  if (!M() || !Wpx || (S.view !== "map" && !force)) return;
  if (reframe && S.view === "map") { reframe(dur); return; }
  const q = selIsland();
  if ((q ? q.key : null) !== away) { away = q ? q.key : null; setExtent(); }
  const { t, side } = selFrame();
  dock = side ? { side, k: t.k } : null;
  lastFit = t;
  if (dawnOn()) dmKeyShape();
  const s = d3.select(canvas);
  if (!dur || reduceMotion) { glideCancel(); flight = null; s.interrupt(); s.call(zoom.transform, t); }
  else fly(t, dur, () => fitSelection(Math.min(dur, 320)));
}
/* ----- a town chosen in the search -----
   It selects the seat it stands in; a city across several seats (half and more of
   its area outside the seat at its centre) selects its state instead, as the
   capitals' buttons do. The map then frames the town's ABS boundary, no wider
   than its name's own zoom and no closer than a view TOWN_SPAN km across. */
const TOWN_SPAN = 10;
// where a town lies on this year's map: { div, others } - the seat at its point (or,
// at a coast the simplified seats miss, the seat most of it lies in) and the other
// seats found across its boundary's extent (points within the ellipse the box holds)
function townSeat(m, i) {
  const c = m._townSeat || (m._townSeat = new Map());
  if (c.has(i)) return c.get(i);
  const q = PLACES[i], [w0, s0, e0, n0] = q[5], cnt = new Map();
  let land = 0;
  for (let a = 0; a < 9; a++) for (let b = 0; b < 9; b++) {
    const u = (a + 0.5) / 9 - 0.5, v = (b + 0.5) / 9 - 0.5;
    if (u * u + v * v > 0.25) continue;
    const p = proj([w0 + (e0 - w0) * (u + 0.5), s0 + (n0 - s0) * (v + 0.5)]), d = p ? divUnder(m, p[0], p[1]) : -1;
    if (d < 0) continue;
    land++; cnt.set(d, (cnt.get(d) || 0) + 1);
  }
  const pt = proj([q[1], q[2]]);
  let div = pt ? divUnder(m, pt[0], pt[1]) : -1;
  if (div < 0 && cnt.size) div = [...cnt].sort((x, y) => y[1] - x[1])[0][0];
  const share = land && div >= 0 ? (cnt.get(div) || 0) / land : 1;
  // the seats holding a good part of it (15% and more of the points), its own first
  const main = [...cnt].filter(([d, n]) => d !== div && n / land >= 0.15).sort((x, y) => y[1] - x[1]).map(([d]) => d);
  const r = { div, share, main: div >= 0 ? [div, ...main] : main, others: [...cnt.keys()].filter((d) => d !== div) };
  c.set(i, r);
  return r;
}
// a city spread across seats: it selects its state, not the seat at its centre
const townSpread = (r) => r.share < 0.5 && r.others.length > 0;
// the search's items for the towns in this year's frame, once the towns are in
function townSearchItems(m) {
  if (!PLACES) return [];
  if (m._townItems) return m._townItems;
  const out = [];
  PLACES.forEach((q, i) => {
    if (!inFrame(m, q[4])) return;
    out.push({ k: "town", ti: i, t: q[0], h: norm(q[0]), rank: 1.5 - Math.log10(q[3]) / 100 });
  });
  return (m._townItems = out);
}
// the line under a town in the search: its state, its people and its seat(s)
function townSub(m, it) {
  const q = PLACES[it.ti], r = townSeat(m, it.ti), all = (r.div >= 0 ? 1 : 0) + r.others.length, nm = (d) => dn(m.divs[d].n);
  // in one seat, in two (its own first), or across many (a count of the seats its extent reached)
  const where = !all ? "" : r.main.length >= 3 || (townSpread(r) && r.main.length < 2) ? `across ${all} seats` : r.main.length === 2 ? `in ${nm(r.main[0])} and ${nm(r.main[1])}` : `in ${nm(r.main[0])}`;
  return [STATE_SHORT[q[4]], `${int(q[3])} people`, where].filter(Boolean).join(" · ");
}
function flyToTown(i, opts = {}) {
  const m = M(), q = PLACES && PLACES[i], tp = townPts();
  if (!m || !q || !tp) return;
  const r = townSeat(m, i), st = q[4] === "ACT" && !m.areas.ACT ? "NSW" : q[4];
  townPick = i;
  loadUrban();
  const sel = r.div >= 0 && !townSpread(r) ? { level: "div", st: m.divs[r.div].st, div: r.div } : m.areas[st] ? { level: "state", st } : { level: "aus" };
  select(sel, { fly: false, keepTown: true, view: opts.view });
  dock = null;
  const go = (dur) => {
    if (!PLACES || !townPts()) return;
    if (!inFrame(M(), q[4])) { reframe = null; fitSelection(dur); return; }
    const [w0, s0, e0, n0] = q[5], pts = [[w0, s0], [w0, n0], [e0, s0], [e0, n0], [q[1], q[2]]].map((ll) => proj(ll));
    let x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
    let t = fitTransform([[x0, y0], [x1, y1]]);
    // no wider than the zoom its name shows at (a touch inside it), no closer than TOWN_SPAN km across
    const at = townAt(M(), i), kLo = at ? (at * 1.3) / tp.upk : 0, kHi = Math.max(kLo, Math.min(Wpx, Hpx) / (TOWN_SPAN * tp.upk));
    const want = clamp(t.k, kLo, kHi);
    if (Math.abs(want / t.k - 1) > 0.01) {
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, f = t.k / want;
      t = fitTransform([[cx + (x0 - cx) * f, cy + (y0 - cy) * f], [cx + (x1 - cx) * f, cy + (y1 - cy) * f]]);
    }
    lastFit = t;
    if (!dur || reduceMotion) { flight = null; d3.select(canvas).interrupt(); d3.select(canvas).call(zoom.transform, t); } else fly(t, dur, () => go(320));
  };
  reframe = go;
  go(S.view === "map" ? 900 : 0);
}
function flyToCity(k) {
  const [, st, ll] = CITIES[k];
  // a year whose jurisdiction holds no seats there (sa26: South Australia only,
  // so Adelaide alone flies). A jump is a camera move only — the state is not
  // selected, a lit one lets go, and the jump never marks itself off a selection
  if (!M() || !M().areas[st]) return;
  if (S.sel.level !== "aus") { select({ level: "aus" }, { fly: false }); dock = null; }
  const go = (dur) => {
    // (repeated on a later year: one whose frame has lost the city frames the selection instead)
    if (!M().areas[st]) { reframe = null; fitSelection(dur); return; }
    const a = proj(ll[0]), b = proj(ll[1]);
    const t = fitTransform([[Math.min(a[0], b[0]), Math.min(a[1], b[1])], [Math.max(a[0], b[0]), Math.max(a[1], b[1])]]);
    lastFit = t;
    if (!dur || reduceMotion) { flight = null; d3.select(canvas).interrupt(); d3.select(canvas).call(zoom.transform, t); } else fly(t, dur, () => go(320));
  };
  reframe = go;
  go(900);
}
// zoomed right out from an island, the reader is home: the selection keeps its
// seat but leaves the island, and the frame shrinks back to the mainland's
function homeFromIsland() {
  if (!away || flight || T.k > HOME.k * 1.02) return;
  const m = M(), s = S.sel;
  away = null;
  if (s.isl) { const { isl, ...rest } = s; select(rest, { fly: false }); }
  else if (s.level === "booth" && m.booth.isl[s.booth] >= 0) select({ level: "div", st: s.st, div: s.div }, { fly: false });
  setExtent();
  lastFit = HOME;
  d3.select(canvas).transition().duration(reduceMotion ? 0 : 300).call(zoom.transform, HOME);
}
function zoomBy(f) { glideCancel(); if (S.view === "map") d3.select(canvas).transition().duration(reduceMotion ? 0 : 280).call(zoom.scaleBy, f); }

/* ----- the wheel, the trackpad and the pinch -----
   Two fingers on a trackpad pan the map in any direction; a pinch zooms; a
   notched mouse wheel zooms. Where the map can't move any further (the whole
   country already in view, or an edge reached) a vertical scroll passes
   through to the page, so the map never traps it. */
let wheelMode = null, wheelAt = 0;
function classifyWheel(e) {
  if (e.deltaMode !== 0) return "zoom";
  if (e.deltaX !== 0) return "pan";
  const w = e.wheelDeltaY;
  if (w !== undefined && w !== 0) {
    if (Math.abs(Math.abs(w) - Math.abs(e.deltaY) * 3) < 1.5) return "pan";
    if (w % 120 === 0) return "zoom";
  }
  return Math.abs(e.deltaY) < 50 ? "pan" : "zoom";
}
function zoomAt(px, py, factor) {
  d3.select(canvas).interrupt();
  // d3 clamps translation for programmatic calls but never the scale: the
  // scale bound is ours to keep, or an eased zoom overshoots the home fit
  const k = clamp(T.k * factor, HOME.k, 2600);
  if (k === T.k) return;
  zoom.scaleTo(d3.select(canvas), k, [px, py]);
}
function panPx(dx, dy) {
  d3.select(canvas).interrupt();
  const before = T;
  zoom.translateBy(d3.select(canvas), dx / T.k, dy / T.k);
  return [T.x - before.x, T.y - before.y];
}
canvas.addEventListener("wheel", (e) => {
  if (S.view !== "map" || dmDotMap()) { if (e.ctrlKey) e.preventDefault(); return; }
  const now = performance.now();
  if (now - wheelAt > 180) wheelMode = null;
  wheelAt = now;
  const r = canvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
  // zooming in on an island's box flies out to the island; the flight takes no wheel
  if (flight && flight.isl) { e.preventDefault(); return; }
  if (e.deltaY < 0 && (e.ctrlKey || e.deltaMode !== 0 || wheelMode === "zoom" || (!wheelMode && classifyWheel(e) === "zoom"))) {
    const c = islDrawn.find((q) => px >= q.r.x && px <= q.r.x + q.r.w && py >= q.r.y && py <= q.r.y + q.r.h);
    if (c) { e.preventDefault(); goIsland(c.s.key); return; }
  }
  // a notched wheel announces itself (line deltas, or whole multiples of 120); it
  // overrides a running trackpad gesture, which otherwise keeps its reading so
  // momentum scrolling never flips into zoom
  const notch = e.deltaMode !== 0 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 50 && (e.wheelDeltaY ? e.wheelDeltaY % 120 === 0 : Number.isInteger(e.deltaY)));
  if (e.ctrlKey && !notch) {
    // a trackpad pinch arrives as a ctrl-wheel, its deltaY -100·ln(the
    // fingers' scale): undone exactly, the map under the fingers stays put
    e.preventDefault();
    glideCancel();
    zoomAt(px, py, Math.exp(-e.deltaY / 100));
    pinchStep(px, py, -e.deltaY / (100 * Math.LN2), e.timeStamp);
    return;
  }
  if (notch) wheelMode = "zoom";
  else if (!wheelMode) wheelMode = classifyWheel(e);
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? Hpx : 1;
  if (wheelMode === "pan") {
    const [mx, my] = panPx(-e.deltaX * unit, -e.deltaY * unit);
    const vertical = Math.abs(e.deltaY) >= Math.abs(e.deltaX);
    if (vertical && Math.abs(my) < 0.5 && Math.abs(mx) < 0.5) return; // nothing moved: let the page scroll
    e.preventDefault();
  } else {
    const atMin = T.k <= HOME.k * 1.001 && e.deltaY > 0;
    if (e.ctrlKey) e.preventDefault(); // ctrl+wheel is the browser's own page zoom
    if (atMin) return; // zoomed right out: scrolling on goes to the page
    e.preventDefault();
    zoomEase(px, py, -e.deltaY * unit * 0.0026, Z_EASE);
  }
}, { passive: false });
// pinch-in from the whole-country fit, where d3's touch sits out so a lone
// finger scrolls the page: two fingers still zoom the map
let homePinch = null;
canvas.addEventListener("touchstart", (e) => {
  if (S.view !== "map" || dmDotMap() || T.k > HOME.k * 1.001) return;
  if (e.touches.length !== 2) { homePinch = null; return; }
  // from the second finger on, the gesture is the map's: cancel the page
  // actions up front or the first move under touch-action: pan-y can start a
  // scroll the touchmove preventDefault then can't take back
  if (e.cancelable) e.preventDefault();
  glideCancel();
  const p = e.touches[0], q = e.touches[1];
  homePinch = { d: Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY), k: T.k };
}, { passive: false });
canvas.addEventListener("touchmove", (e) => {
  if (!homePinch || S.view !== "map" || e.touches.length !== 2) return;
  const p = e.touches[0], q = e.touches[1];
  const d = Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY);
  if (!d || !homePinch.d) return;
  if (e.cancelable) e.preventDefault();
  const r = canvas.getBoundingClientRect(), mx = (p.clientX + q.clientX) / 2 - r.left, my = (p.clientY + q.clientY) / 2 - r.top;
  d3.select(canvas).interrupt();
  zoom.scaleTo(d3.select(canvas), homePinch.k * d / homePinch.d, [mx, my]);
}, { passive: false });
canvas.addEventListener("touchend", (e) => { if (e.touches.length < 2) homePinch = null; });
canvas.addEventListener("touchcancel", () => { homePinch = null; });
// a phone's pinch runs on past the lift too, whoever moved the map under it (d3 or the home pinch)
let touchPace = null; // {d, v, at, px, py}
canvas.addEventListener("touchmove", (e) => {
  if (e.touches.length !== 2 || S.view !== "map" || dmDotMap()) { touchPace = null; return; }
  const p = e.touches[0], q = e.touches[1], d = Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY), now = performance.now();
  if (!d) return;
  const r = canvas.getBoundingClientRect(), px = (p.clientX + q.clientX) / 2 - r.left, py = (p.clientY + q.clientY) / 2 - r.top;
  if (!touchPace) { touchPace = { d, v: 0, at: now, px, py }; return; }
  const dt = Math.max((now - touchPace.at) / 1000, 1 / 240);
  touchPace.v += (Math.log2(d / touchPace.d) / dt - touchPace.v) * (1 - Math.exp(-dt / 0.05));
  touchPace.beat = touchPace.beat ? touchPace.beat + (dt * 1000 - touchPace.beat) * 0.3 : dt * 1000;
  Object.assign(touchPace, { d, at: now, px, py });
}, { passive: true });
canvas.addEventListener("touchend", (e) => {
  const g = touchPace; if (!g || e.touches.length >= 2) return;
  touchPace = null;
  // (faded by any hold before the lift, a long one by this stream's own beat: fingers held still and then lifted glide nowhere)
  zoomRelease(g.px, g.py, g.v * Math.exp(-(performance.now() - g.at) / Math.max(50, 1.5 * (g.beat || 0))));
});
canvas.addEventListener("touchcancel", () => { touchPace = null; });
// a swipe anywhere in the map figure — the canvas, its overlays, the
// timeline, the story — cycles the years: on the chamber always, on the map
// at the whole-country fit (a zoomed-in map pans instead). Native controls
// keep their own gestures (zoom and city buttons, form fields, links), and
// the list view's own rows
swipeWatch($(".mp-fig") || $("#view"), (dir, y) => { if (S.view === "chamber" || (S.view === "map" && T.k <= HOME.k * 1.001)) { walkAim(y); walkYear(dir, true); } }, (t) => !t.closest("button, a, input, select, textarea, .mp-list, .cls-vote-scroll"));
// Safari's own pinch events. On a Mac they are the trackpad's pinch; iOS sends
// them alongside the touches, which d3 (or the home pinch) already follows,
// so while fingers are down they are left alone
let touchesOn = 0, gesture = null; // {k at the start, s, pace in octaves/s, at, px, py}
for (const t of ["touchstart", "touchend", "touchcancel"]) canvas.addEventListener(t, (e) => { touchesOn = e.touches.length; }, { passive: true });
canvas.addEventListener("gesturestart", (e) => {
  e.preventDefault();
  if (touchesOn || S.view !== "map" || dmDotMap()) { gesture = null; return; }
  glideCancel();
  gesture = { k: T.k, s: 1, v: 0, at: performance.now(), px: 0, py: 0 };
});
canvas.addEventListener("gesturechange", (e) => {
  e.preventDefault(); if (!gesture || S.view !== "map") return;
  const r = canvas.getBoundingClientRect(), now = performance.now();
  const dt = Math.max((now - gesture.at) / 1000, 1 / 240);
  // the pace, smoothed over the last ~50ms of the gesture
  gesture.v += (Math.log2(e.scale / gesture.s) / dt - gesture.v) * (1 - Math.exp(-dt / 0.05));
  Object.assign(gesture, { s: e.scale, at: now, px: e.clientX - r.left, py: e.clientY - r.top });
  zoomAt(gesture.px, gesture.py, clamp(gesture.k * e.scale, HOME.k, 2600) / T.k);
});
canvas.addEventListener("gestureend", (e) => {
  e.preventDefault();
  const g = gesture; gesture = null;
  if (!g) return;
  // the pace at the lift, faded by any hold before it: fingers held still and
  // then lifted glide nowhere
  zoomRelease(g.px, g.py, g.v * Math.exp(-(performance.now() - g.at) / 50));
});

/* ----- hit testing ----- */
function hitTest(px, py) {
  const m = M(); if (!m) return null;
  if (S.view === "chamber") { const c = CM(); return c ? chamberHit(c, px, py) : null; }
  if (S.view !== "map") return null;
  if (dmSenMap()) return dmSenHit(px, py, dmPointer === "touch");
  if (dmHcMap()) return dmMemHit(px, py);
  // an island's box is on top of the map: its places, else its seat (an island in no seat is nobody's)
  for (let k = islDrawn.length - 1; k >= 0; k--) {
    const c = islDrawn[k], r = c.r;
    if (px < r.x || px > r.x + r.w || py < r.y || py > r.y + r.h) continue;
    let cj = null, cd = Infinity;
    for (const d of c.dots) { const dd = Math.hypot(px - d.x, py - d.y); if (dd <= Math.max(d.r + 3, 8) && dd < cd) { cd = dd; cj = d.j; } }
    if (cj != null) return { kind: "booth", i: cj };
    return c.s.owner != null ? { kind: "div", i: c.s.owner, isl: c.s.name, go: c.s.key } : { kind: "isl", go: c.s.key, isl: c.s.name };
  }
  if (drawOf(m) === "balloons") { const q = balloonHit(m, px, py); if (q) return q; }
  const b = m.booth; let bj = null, bd = Infinity;
  for (const j of m._vis || []) {
    if (T.k < K_ALL && b.d[j] !== selDiv()) continue; // still coming up
    const x = b.x[j] * T.k + T.x, y = b.y[j] * T.k + T.y, dd = Math.hypot(px - x, py - y);
    if (dd <= Math.max(rad(boothSizeVotes(b, j)) + 3, 8) && dd < bd) { bd = dd; bj = j; }
  }
  if (bj != null) return { kind: "booth", i: bj };
  const g = geoOf(m), bx = (px - T.x) / T.k, by = (py - T.y) / T.k;
  for (const q of m.isl || []) {
    const r = q.mbb; if (q.owner == null || bx < r[0][0] || bx > r[1][0] || by < r[0][1] || by > r[1][1]) continue;
    if (hitCtx.isPointInPath(q.mpath, bx, by)) return { kind: "div", i: q.owner, isl: q.name };
  }
  for (let i = 0; i < m.divs.length; i++) {
    const q = g.bb[i]; if (!q || bx < q[0][0] || bx > q[1][0] || by < q[0][1] || by > q[1][1]) continue;
    if (hitCtx.isPointInPath(g.paths[i], bx, by)) return { kind: "div", i };
  }
  return null;
}
