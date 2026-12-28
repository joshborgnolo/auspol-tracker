/* =============================== the Dawn page's chambers ===============================
   Each parliament sits in its own room, drawn from above (.build/chambers, filed for the page by
   .build/map/rooms.mjs): the picture is the empty chamber, and the members sit in it in the colours the
   tab gives them, facing the table. A room is fetched the first time its chamber is opened and painted
   once for the size it's shown at. The order along the benches, the glides, the hits and the majority are
   app-3-chamber.js's own; this part gives them the room's seats. Nothing here runs on /map/, which keeps
   its plain floors.
   (Functions, with what they keep on themselves: a page that opens on a chamber asks before this part
   has run.) */

/* ----- which room, and fetching it ----- */
function dmRoomId(y, house) {
  const j = jurOf(y), up = house === "senate";
  if (j === "fed") return up ? "senate" : "house";
  return j === "qld" || j === "nt" || j === "act" ? j : `${j}-${up ? "lc" : j === "sa" || j === "tas" ? "ha" : "la"}`;
}
function dmRoomsGot() { return (dmRoomsGot.c ||= {}); }
function dmRoom(id) { const r = dmRoomsGot()[id]; return r && r.geom ? r : null; }
const dmRoomOf = (m) => dmRoom(dmRoomId(m.year, m.house));
function dmRoomLoad(id) {
  const got = dmRoomsGot(), r = (got[id] ||= { id });
  return (r.p ||= getJSON(`/map/data/room-${id}.json`).then(async (d) => {
    const geom = dmRoomGeom(d);
    r.d = d; await dmRoomPaint(r, Wpx ? dmRoomFrame(geom, Wpx, Hpx, chamberPads()).s * dpr : 1.6); r.geom = geom;
  }).catch((e) => { delete got[id]; throw e; }));
}
// the picture, made once a size and theme and drawn from then on; the last one stands in, stretched, while a new one is made
function dmRoomPaint(r, scale) {
  const [x, y, w, h] = r.d.view, W = Math.max(1, Math.round(w * scale)), H = Math.max(1, Math.round(h * scale)), key = `${TH.dark}|${W}`;
  if (r.want === key) return r.painting;
  r.want = key;
  const url = URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${W}" height="${H}">${r.d.svg.replace("{V}", TH.dark ? r.d.dark : r.d.light)}</svg>`], { type: "image/svg+xml" }));
  return (r.painting = new Promise((done, fail) => {
    const img = new Image();
    img.onload = () => {
      if (r.want === key) { const c = document.createElement("canvas"); c.width = W; c.height = H; c.getContext("2d").drawImage(img, 0, 0, W, H); r.pic = c; schedule(); }
      URL.revokeObjectURL(url); done();
    };
    img.onerror = () => { URL.revokeObjectURL(url); r.want = null; if (r.pic) done(); else fail(new Error(`room ${r.id}`)); };
    img.src = url;
  }));
}

// who sits in the chamber that's open, once its room is here
function dmSitting() {
  const m = S.house === "senate" ? SENM : M(); if (!m || !m.divs || !dmRoom(dmRoomId(m.year, m.house))) return null;
  return m.house !== "senate" && isHareClark(m) ? dmHcRoom(m) : m;
}
function dmToRoom(quiet) {
  const y = S.year, h = S.house;
  showLoading(true);
  Promise.all(dmNeeds(y, h, S.lens, "chamber")).then(() => { showLoading(false); syncSenate(); if (S.year === y && S.house === h) setView("chamber", quiet); }, () => showLoading(true, "The chamber didn’t load. Try again."));
}
// what's chosen, and what's under the pointer, as the chamber marks them
function dmChosen(m) {
  const sen = m.house === "senate", s = sen ? S.ssel : S.sel, hov = S.hover;
  if (houseFade && houseFade.from === m) return {};
  if (m.hc) return { only: selDiv(), hover: hov && hov.mem != null ? hov.mem : null };
  const p = hatch(); p.setTransform(new DOMMatrix().scale(1 / dpr));
  return { sel: sen ? (s.level === "sen" ? s.i : null) : selDiv(), hover: hov && hov.kind === (sen ? "sen" : "div") ? hov.i : null, state: s.level === "state" ? s.st : null, cls: sen || S.lens !== "cls" ? null : clsFilter(m), pattern: p };
}

// the chamber as last drawn, for the tests: its room, and where each member sits in it
function dmChamberNow() {
  const m = dmSitting(), c = chMain; if (!m || !c || c.m !== m || S.view !== "chamber") return null;
  return { room: c.geom.room, places: c.geom.seats.length, half: c.geom.view[2] / 2, members: c.drawn.map((q) => ({ n: m.divs[q.i].n, fam: holdFam(m.divs[q.i].hold), at: [q.p[0], q.p[1]], x: q.x, y: q.y, chair: !!q.sp, a: q.a })) };
}

/* ----- the seats ----- */
function dmRoomGeom(d) {
  const RAD = Math.PI / 180, turn = d.turn, a = turn ? turn[0] : 0, cy = turn ? turn[1] : 0;
  const seats = d.seats.map(([x, y, deg, row, s], k) => ({ id: "#" + k, k, x, y, fa: angLerp(0, (deg + 180) * RAD, 1), row, s, W: 16, D: 10.4 }));
  const s0 = seats[0].s, s1 = seats[seats.length - 1].s;
  for (const c of seats) c.u = (c.s - s0) / (s1 - s0);
  const byId = new Map([...seats.map((c) => [c.id, c.k]), ...Object.entries(d.ids || {})]);
  // the House's front bench is one long sofa, curving at its foot: a plan's own places on it, for whoever sits there to spread along
  const n = seats.length;
  if (d.arms) for (const [L, x] of [["L", -1], ["R", 1]]) {
    for (let j = 0; j < 20; j++) { const y = lerp(d.arms.y0, d.arms.y1, (j + 0.5) / 20), s = x < 0 ? y - cy : 2 * d.half - (y - cy); byId.set(`${L}a${j}`, seats.length); seats.push({ id: `${L}a${j}`, k: seats.length, arm: L + "a", x: x * d.arms.x, y, fa: x < 0 ? 0 : Math.PI, row: 1, s, u: (s - s0) / (s1 - s0), W: 16, D: 10.4 }); }
    for (let j = 0; j < 6; j++) { const t = lerp(d.arms.t0, d.arms.t1, (j + 0.5) / 6) * RAD, s = x < 0 ? turn[2] * t : 2 * d.half - turn[2] * t; byId.set(`${L}c1a${j}`, seats.length); seats.push({ id: `${L}c1a${j}`, k: seats.length, arm: L + "c", x: x * d.arms.r * Math.cos(t), y: d.arms.r * Math.sin(t), fa: x < 0 ? -t : t - Math.PI, row: 1, s, u: (s - s0) / (s1 - s0), W: 16, D: 10.4 }); }
  }
  // (a place only a plan has: where the Territory's Serjeant sits now, and a member did in 2020)
  for (const [id, [x, y, deg, row]] of Object.entries(d.extra || {})) { const near = seats.slice(0, n).reduce((p, c) => (Math.hypot(c.x - x, c.y - y) < Math.hypot(p.x - x, p.y - y) ? c : p)); byId.set(id, seats.length); seats.push({ ...near, id, k: seats.length, x, y, fa: angLerp(0, (deg + 180) * RAD, 1), row }); }
  const real = seats.slice(0, n), bench = real.filter((c) => c.row > 0), side = (x, row) => real.filter((c) => Math.sign(c.x) === x && c.row === row).sort((p, q) => p.y - q.y).map((c) => c.id);
  // the leaders' places: the chairs at the table, a pair at a time, else the heads of the two front benches
  const [tl, tr] = [side(-1, 0), side(1, 0)], pairs = d.id === "house" ? [0] : d.id === "vic-la" ? [0, 2, 1] : tl.map((_, j) => j); // (Spring Street's plan has the deputy premier between the other two)
  const table = tl.length ? pairs.flatMap((j) => [tl[j], tr[j]]) : [side(-1, 1)[0], side(1, 1)[0]];
  /* the walkways between the rows, for the majority's line: how far each row stands out from where its side turns */
  const rows = [], deep = (c) => (turn && c.y > cy ? Math.hypot(Math.abs(c.x) - a, c.y - cy) : Math.abs(c.x) - a), nRows = Math.max(...bench.filter((c) => c.row < 9).map((c) => c.row));
  for (let r = 0; r <= nRows; r++) rows.push(real.filter((c) => c.row === r));
  const at = rows.map((xs, r) => (r && xs.length ? xs.reduce((t, c) => t + deep(c), 0) / xs.length : 0)), walk = rows.map((_, r) => (r === 0 ? at[1] - 15 : r === nRows ? at[r] + 15 : (at[r] + at[r + 1]) / 2));
  const half = d.half, R = turn ? turn[2] : 1;
  const benchPt = (s, k) => {
    const left = s <= half, v = left ? s : 2 * half - s, sg = left ? -1 : 1, w = walk[k];
    if (!turn || v <= 0) return [sg * (a + w), cy + v];
    const t = v / R; return t > Math.PI / 2 ? [sg * (a - (v - R * Math.PI / 2)), cy + w] : [sg * (a + w * Math.cos(t)), cy + w * Math.sin(t)];
  };
  const geom = { room: d.id, view: d.view, seats, rows, nRows, bench, byId, table, arms: false, spread: d.arms || null, chairAt: [d.chair[0], d.chair[1], (d.chair[2] + 180) * RAD, 0, 16, 10.4], half, turn, benchPt, yMid: (Math.min(...bench.map((c) => c.y)) + cy) / 2, furniture: dmRoomDraw };
  // Macquarie Street's upper house has no curve: its crossbench sits across the foot, and on the ends of the front benches when there are more than ten of them
  if (d.id === "nsw-lc") {
    const by = (f) => real.filter(f).sort((p, q) => (p.row === 0 ? 0 : 1) - (q.row === 0 ? 0 : 1) || p.y - q.y || p.row - q.row).map((c) => c.k), ends = (x) => real.filter((c) => c.row === 1 && Math.sign(c.x) === x).sort((p, q) => q.y - p.y).slice(0, 2).map((c) => c.k);
    const [l, r] = [ends(-1), ends(1)], foot = real.filter((c) => c.row === 9).sort((p, q) => p.x - q.x).map((c) => c.k);
    geom.blocSeats = { gov: by((c) => c.x < 0 && c.row < 9 && !l.includes(c.k)), opp: by((c) => c.x > 0 && c.row < 9 && !r.includes(c.k)), cross: [...foot, l[0], r[0], l[1], r[1]] };
  }
  return geom;
}
// where everyone sits: their seat, or their share of the front sofa
function dmSitAt(m, geom) {
  const ch = chamberOrder(m), pos = new Map(), arms = {};
  for (const [i, k] of ch.at) { const c = geom.seats[k]; if (c.arm) (arms[c.arm] ||= []).push([i, c]); else pos.set(m.divs[i].n, [c.x, c.y, c.fa, c.u, c.W, c.D]); }
  const A = geom.spread;
  for (const [arm, xs] of Object.entries(arms)) {
    xs.sort((p, q) => p[1].k - q[1].k);
    const sg = arm[0] === "L" ? -1 : 1, bend = arm[1] === "c", len = bend ? (A.r * (A.t1 - A.t0) * Math.PI) / 180 : A.y1 - A.y0, W = Math.min(16, len / xs.length - 0.6);
    xs.forEach(([i, c], j) => {
      const q = (j + 0.5) / xs.length, t = (lerp(A.t0, A.t1, q) * Math.PI) / 180;
      pos.set(m.divs[i].n, bend ? [sg * A.r * Math.cos(t), A.r * Math.sin(t), sg < 0 ? -t : t - Math.PI, c.u, W, c.D] : [sg * A.x, lerp(A.y0, A.y1, q), c.fa, c.u, W, c.D]);
    });
  }
  return pos;
}

/* ----- the frame, and the room for the words round it: over it in a small panel, else at its sides. On a phone's page
   the two sides are in the key, under the room, and only whoever's in the chair is named over it ----- */
const dmSidesUnder = () => dmNarrow() && !FS.on;
const dmOverhead = (w) => dmNarrow() || (!dmShort() && w < 600);
function dmRoomPads(w = Wpx) {
  const nar = dmNarrow(), q = FS.on ? FS.ins : { t: 0, r: 0, b: 0, l: 0 }, side = clamp(w * 0.14, 100, 124);
  const p = nar ? (FS.on ? { t: 64, r: 5, b: 12, l: 5 } : { t: dmUp() + 96, r: 5, b: Math.max(60, dmKeyFoot() - 4), l: 5 }) : dmShort() && !FS.on ? { t: 26, r: 84, b: 8, l: 108 } : dmOverhead(w) ? { t: 68, r: 12, b: 12, l: 12 } : { t: 38, r: side, b: 14, l: side };
  return { t: p.t + q.t, r: p.r + q.r, b: p.b + q.b, l: p.l + q.l, year: FS.on && !FS.phone ? dmYearAt() : null };
}
// full screen's year, in the left-hand corner: where it ends, and its top. By its type size, so a room holds still while the year rolls over
function dmYearAt() {
  const f = parseFloat(getComputedStyle($(".mp-stamp-y", stampEl)).fontSize);
  return [FS.ins.l + 26 + Math.max(180, 2.52 * f), Hpx - FS.ins.b - 46 - f];
}
function dmRoomFrame(geom, w, h, pad) {
  const [x, y, vw, vh] = geom.view, px = (v) => Math.round(v * dpr) / dpr, R = w - pad.r, fit = (a, b) => Math.max(0.12, Math.min((R - a) / vw, (b - pad.t) / vh));
  const mid = () => pad.l + (R - pad.l - vw * s) / 2, top = () => pad.t + (b - pad.t - vh * s) / 2, c = pad.year;
  let b = h - pad.b, s = fit(pad.l, b), l = mid();
  // (a room that would run under the year goes beside it, or over it if that leaves the room bigger)
  if (c && l < c[0] && top() + vh * s > c[1]) {
    const by = Math.min(s, fit(c[0], b)), over = Math.min(s, fit(pad.l, c[1]));
    if (by >= over) { s = by; l = Math.max(c[0], mid()); } else { s = over; b = c[1]; l = mid(); }
  }
  const ox = px(l) - x * s, oy = px(top()) - y * s;
  return { s, ox, oy, X: (v) => ox + v * s, Yp: (v) => oy + v * s };
}
function dmRoomDraw(g, F, geom) {
  const r = dmRoom(geom.room), [x, y, w, h] = geom.view; if (!r) return;
  dmRoomPaint(r, F.s * dpr);
  if (r.pic) g.drawImage(r.pic, F.X(x), F.Yp(y), w * F.s, h * F.s);
}

/* ----- a member from above: shoulders and head, edged in white to stand off a red, green, or blue floor ----- */
function dmFigure(g, x, y, fa, s, W, D, c, o = {}) { dmBody(g, x, y, fa, (D / 2 + 0.4) * s, (W / 2 + 0.3) * s, clamp(1.7 * s, 1.1, 1.8), s, c, o); }
function dmBody(g, x, y, fa, rx, ry, e, s, c, o) {
  if (o.on) e += 1;
  g.save(); g.translate(x, y); g.rotate(fa); g.globalAlpha *= o.a ?? 1;
  if (o.on || o.hov) { const k = e + (o.on ? 2.4 : 1.6); g.beginPath(); g.ellipse(0, 0, rx + k, ry + k, 0, 0, 7); g.fillStyle = css(TH.dark ? [255, 255, 255] : TH.ink); g.fill(); }
  if (e > 0.05) { g.beginPath(); g.ellipse(0, 0, rx + e, ry + e, 0, 0, 7); g.fillStyle = css(TH.dark ? (o.on || o.hov ? [20, 19, 42] : [244, 239, 234]) : [255, 255, 255]); g.fill(); }
  g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.fillStyle = o.pat || css(c); g.fill();
  // (a scale's palest colours would run into the edge: a hairline of each one's own colour, darker, holds them)
  if (o.line) { g.strokeStyle = css(o.pat || !c ? TH.ink3 : mixC(c, TH.dark ? [255, 255, 255] : [30, 20, 40], 0.42)); g.lineWidth = 0.8; g.stroke(); }
  if (!o.pat) { g.beginPath(); g.arc(0.9 * s, 0, 3.5 * s, 0, 7); g.fillStyle = css(mixC(c, [255, 255, 255], 0.36 * (o.head ?? 1))); g.fill(); }
  g.restore();
}

/* ----- the chamber ----- */
const dmSeatCol = (m, i) => (m.hc ? TH.party[m.divs[i].hold.fam] : fillDiv(m, i));
// everyone outside the place, the seat type or the filter that's chosen sits back
function dmStrength(m, i, o, filt) {
  const d = m.divs[i];
  return (o.only != null && d.of !== o.only) || (filt && !passes(m, i)) || (o.state && d.st !== o.state) || (o.cls && d.cls !== o.cls) ? 0.24 : 1;
}
function dmDrawRoom(g, m, w, h, opts) {
  const room = dmRoomOf(m); if (!room) return null;
  const geom = room.geom, F = dmRoomFrame(geom, w, h, opts.pad), th = TH, s = F.s, now = performance.now(), ch = chamberOrder(m), target = chamberPositions(m, geom);
  if (dmDrawRoom.in !== geom.room) { dmDrawRoom.in = geom.room; chAnim = null; chLast.clear(); }
  let t = 1; if (chAnim) { t = clamp((now - chAnim.t0) / chAnim.dur, 0, 1); if (t >= 1) chAnim = null; else needFrame = true; }
  const pos = (n) => {
    const to = target.get(n), fr = chAnim && chAnim.from.get(n); if (!to || !fr) return to;
    const lag = clamp(Math.abs(to[3] - (fr[3] ?? to[3])) * 0.35, 0, 0.35), q = easeOut(clamp((t - lag * 0.5) / (1 - lag * 0.5), 0, 1));
    return [lerp(fr[0], to[0], q), lerp(fr[1], to[1], q), angLerp(fr[2], to[2], q), to[3], lerp(fr[4], to[4], q), lerp(fr[5], to[5], q)];
  };
  g.save(); g.globalAlpha = opts.alpha ?? 1;
  geom.furniture(g, F, geom);
  const filt = m.house !== "senate" && !m.hc && filtersOn(), drawn = [], CA = geom.chairAt, scale = m.house !== "senate" && !m.hc && S.lens !== "winner";
  const paint = (i, p, sp) => {
    const c = dmSeatCol(m, i), a = dmStrength(m, i, opts, filt);
    const x = F.X(p[0]), y = F.Yp(p[1]);
    drawn.push({ i, x, y, r: Math.max(p[4] * s * 0.62, 6), fa: p[2], sp, p, c, a });
  };
  for (const i of ch.order) { const p = pos(m.divs[i].n); if (p) paint(i, p); }
  if (m.speaker != null) paint(m.speaker, CA, true);
  // (the one chosen and the one under the pointer last, so their rings lie over their neighbours')
  const rank = (q) => (q.i === opts.sel ? 2 : q.i === opts.hover ? 1 : 0);
  for (const q of drawn.slice().sort((p, r) => rank(p) - rank(r))) dmFigure(g, q.x, q.y, q.fa, s, q.p[4], q.p[5], q.c, { a: q.a, on: q.i === opts.sel, hov: q.i === opts.hover, pat: q.c ? null : opts.pattern || css(th.nodata), line: scale });
  dmRoomWords(g, m, ch, geom, F, w, h, opts, drawn);
  g.restore();
  // (the key under a phone's room is as wide as the room)
  const rw = Math.round(geom.view[2] * s); if (dmSidesUnder() && dmDrawRoom.w !== rw) { dmDrawRoom.w = rw; $("#dm-key").style.setProperty("--dm-room", `${rw}px`); }
  if (!chAnim) for (const [k, v] of target) chLast.set(k, v);
  else for (const q of drawn) if (!q.sp) chLast.set(m.divs[q.i].n, q.p);
  return { m, drawn, F, geom, maj: null };
}

/* ----- between a map of members and their chamber -----
   Every member is a dot on the one and has a seat in the other: each dot goes to its own seat, and back.
   A phone's chamber is taller than its map, so each keeps the frame it was last seen in until it has gone.
   (dmFlight.on: the one under way. Kept on the function, which the first frame asks before this part has run) */
const dmMapWas = () => ({ dots: new Map(dmSpots), was: [T, HOME, Hpx, dmFurniture(), dmKeyFoot()] });
function dmAsStood(was, fn) {
  if (!was) { fn(); return; }
  const keep = [T, HOME, Hpx, dmFurn, dmKeyFoot.h]; dmAsStood.H = Hpx;
  [T, HOME, Hpx, dmFurn, dmKeyFoot.h] = was;
  try { fn(); } finally { [T, HOME, Hpx, dmFurn, dmKeyFoot.h] = keep; dmAsStood.H = null; }
}
// (the sea still fills the stage there is now)
function dmSea(m, a) { const H = Hpx; Hpx = dmAsStood.H ?? H; drawOcean(m, a); Hpx = H; }
function dmFlight(to, stood) {
  const m = dmSitting(); dmFlight.on = null;
  if (reduceMotion || !m || (to === "map" ? !chMain || !chMain.F : !stood.dots.size)) return;
  if (to === "map") { for (const k of Object.keys(dmOp)) delete dmOp[k]; dmWho = m.hc ? "mem" : "sen"; dmK = 1; dmKA = { from: 1, to: 1, t0: -1e9 }; dmSoften(performance.now()); } // (the place that's open is already open there)
  dmFlight.on = { to, m, ...stood, F: to === "map" ? chMain.F : null, t0: performance.now(), dur: 1000 };
}
// one frame of it; false once it has landed, or been overtaken
function dmFlightDraw(ts) {
  const f = dmFlight.on, home = f.to === "map", t = clamp((ts - f.t0) / f.dur, 0, 1), p = home ? 1 - t : t, m = M(), r = dmRoomOf(f.m), sm = f.m;
  if (t >= 1 || !r || sm !== dmSitting()) { dmFlight.on = null; return false; }
  const geom = r.geom, F = f.F || dmRoomFrame(geom, Wpx, Hpx, chamberPads()), s = F.s, at = dmSitAt(sm, geom), o = dmChosen(sm), filt = sm.house !== "senate" && !sm.hc && filtersOn(), now = performance.now(), drawn = [];
  const land = 1 - p / 0.6, say = Math.max(1e-6, 1 - p / 0.3), map = (fn) => dmAsStood(home ? null : f.was, fn);
  if (land > 0 && m.proj) map(() => { dmSea(m, land); drawGeo(m, land, land * streetK()); });
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // the map's own words go or come with it, and say where its dots stand
  if (home || p < 0.3) map(() => { ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.lineJoin = "round"; dmSpots = new Map(); if (sm.hc) dmMemLay(m, m, say, now); else dmLay(m, sm, say, now); ctx.restore(); if (home) f.dots = dmSpots; });
  if (p > 0.35) { ctx.globalAlpha = smooth(0.35, 0.95, p); geom.furniture(ctx, F, geom); ctx.globalAlpha = 1; }
  for (const d of sm.divs) {
    const q = d.i === sm.speaker ? geom.chairAt : at.get(d.n); if (!q) continue;
    const x = F.X(q[0]), y = F.Yp(q[1]), c = dmSeatCol(sm, d.i) || TH.nodata, a = dmStrength(sm, d.i, o, filt), z = f.dots.get(d.n);
    drawn.push({ i: d.i, x, y, p: q, sp: d.i === sm.speaker });
    if (!z) { const k = smooth(0.7, 1, p); if (k > 0.01) dmFigure(ctx, x, y, q[2], s, q[4], q[5], c, { a: a * k }); continue; } // (off the map while another state is open)
    const e = ease(clamp((p - (Math.hypot(x - z[0], y - z[1]) / Math.max(Wpx, Hpx)) * 0.22) / 0.78, 0, 1));
    dmBody(ctx, lerp(z[0], x, e), lerp(z[1], y, e), angLerp(0, q[2], 1) * e, lerp(z[2], (q[5] / 2 + 0.4) * s, e), lerp(z[2], (q[4] / 2 + 0.3) * s, e), clamp(1.7 * s, 1.1, 1.8) * e, s, c, { a: lerp(1, a, e), head: e });
  }
  if (p > 0.75) { ctx.globalAlpha = smooth(0.75, 1, p); dmRoomWords(ctx, sm, chamberOrder(sm), geom, F, Wpx, Hpx, {}, drawn); }
  ctx.restore();
  return true;
}

/* ----- the words round it: who governs, who opposes, who's in the chair ----- */
const dmInChair = (m) => { const d = m.speaker != null ? m.divs[m.speaker] : null; return m.hc ? { role: "Speaker", name: d ? d.n : "", place: d ? d.at : "" } : presiding(m); };
function dmRoomWords(g, m, ch, geom, F, w, h, opts, drawn) {
  const th = TH, s = F.s, [vx, vy, vw, vh] = geom.view, wall = Math.min(-vx, vx + vw), L = F.X(-wall), R = F.X(wall), top = F.Yp(vy), foot = F.Yp(vy + vh), band = dmOverhead(w);
  const say = (t, x, y, font, col, align) => { g.font = `${font} ${SANS}`; g.fillStyle = css(col); g.textAlign = align; g.fillText(t, x, y); return g.measureText(t).width; };
  const spFam = m.speaker != null && m.divs[m.speaker] ? holdFam(m.divs[m.speaker].hold) : null, count = (n, f) => String(n + (spFam === f ? 1 : 0));
  g.textBaseline = "alphabetic";
  const pr = dmInChair(m), sides = [[ch.gov, ch.nGov, "Government", L, -1], [ch.opp, ch.nOpp, "Opposition", R, 1]];
  if (dmSidesUnder()) {
    // (level with the pill at the right: a name too long for the gap goes without its seat, and then moves over)
    if (pr.name) {
      const x = F.X(geom.chairAt[0]), y = (dmRoomWords.y = Math.max((FS.on ? 0 : dmUp()) + 82, top - 12)); let half = Math.min(x, w - x) - 8;
      for (const b of dmFurniture()) if (b[0] > x && b[1] < y + 3 && b[3] > y - 26) half = Math.min(half, b[0] - 4 - x);
      const full = pr.place ? `${pr.name}, ${pr.place}` : pr.name, wide = (t) => { g.font = `400 12px ${SANS}`; return g.measureText(t).width / 2; };
      const t = wide(full) <= half ? full : pr.name, at = x - Math.max(0, wide(t) - half);
      say(pr.role, at, y - 15, "600 12px", th.ink2, "center"); say(t, at, y, "400 12px", th.ink3, "center");
    }
  } else if (band) {
    // the two sides head the room, with the chair between them: the room's own width, or a phone's where it's narrower
    const y = top - 12, mid = (L + R) / 2, out = Math.max((R - L) / 2, Math.min(w / 2 - 5, 190)) - 4; let used = 0;
    for (const [f, n, role, , sg] of sides) {
      const al = sg < 0 ? "left" : "right", at = mid + sg * out;
      const a = say(blocName(m, f), at, y - 25, "600 13px", th.ink, al), b = say(count(n, f), at, y, "500 26px", th.party[f], al), c = say(role, at - sg * (b + 6), y, "400 12px", th.ink3, al);
      used = Math.max(used, a, b + 6 + c);
    }
    if (pr.name) {
      const room = 2 * out - 2 * used - 24, full = pr.place ? `${pr.name}, ${pr.place}` : pr.name; g.font = `400 12px ${SANS}`;
      const t = g.measureText(full).width <= room ? full : pr.name;
      if (g.measureText(t).width <= room) { say(pr.role, mid, y - 16, "600 12px", th.ink2, "center"); say(t, mid, y, "400 12px", th.ink3, "center"); }
      else { say(pr.role, mid, y - 31, "600 12px", th.ink2, "center"); say(pr.name, mid, y - 16, "400 12px", th.ink3, "center"); }
    }
  } else {
    if (pr.name) {
      g.font = `600 12.5px ${SANS}`; const wa = g.measureText(pr.role + " ").width + 3, b = `${pr.name}${pr.place ? `, ${pr.place}` : ""}`; g.font = `400 12.5px ${SANS}`;
      const x = F.X(geom.chairAt[0]) - (wa + g.measureText(b).width) / 2; say(pr.role, x, top - 12, "600 12.5px", th.ink2, "left"); say(b, x + wa, top - 12, "400 12.5px", th.ink3, "left");
    }
    // (a phone on its side: a size down)
    const y = Math.max(F.Yp(geom.yMid), top + 56), low = dmShort() && !FS.on, [nf, vf, rf, off, up] = low ? ["600 12.5px", "500 28px", "400 11.5px", 10, 31] : ["600 14px", "500 32px", "400 12.5px", 14, 36];
    for (const [f, n, role, x, sg] of sides) {
      const al = sg < 0 ? "right" : "left", at = x + sg * off, own = (sg < 0 ? at - (FS.on ? FS.ins.l : 0) : w - (FS.on ? FS.ins.r : 0) - at) - 4;
      g.font = `${nf} ${SANS}`; let nm = [blocName(m, f)]; if (g.measureText(nm[0]).width > own && / /.test(nm[0])) nm = [nm[0].replace(/ [^ ]+$/, ""), nm[0].replace(/^.* /, "")];
      nm.forEach((v, k) => say(v, at, y - up - 16 * (nm.length - 1 - k), nf, th.ink, al));
      say(count(n, f), at, y, vf, th.party[f], al); say(role, at, y + (low ? 17 : 19), rf, th.ink3, al);
    }
    // the crossbench, on its own side of the foot
    if (ch.nCross) {
      let mx = 0; for (const q of drawn) if (!q.sp && holdFam(m.divs[q.i].hold) !== ch.gov && holdFam(m.divs[q.i].hold) !== ch.opp) mx += q.p[0];
      const sg = mx < 0 ? -1 : 1, al = sg < 0 ? "right" : "left", at = sg < 0 ? L - off : R + off, b = sg < 0 ? Math.min(foot, dmCornerTop() - 6) : foot;
      say("Crossbench", at, b - 8 - up, nf, th.ink, al); say(String(ch.nCross + (spFam && spFam !== ch.gov && spFam !== ch.opp ? 1 : 0)), at, b - 8, vf, th.ink2, al);
    }
  }
  // the one chosen, named over their own seat
  const q = opts.sel != null ? drawn.find((x) => x.i === opts.sel) : null;
  if (q) dmNameTag(g, m.divs[q.i].n, q.x, q.y - (q.p[4] * s) / 2 - 7, w, h, q.y + (q.p[4] * s) / 2 + 7);
}
// the top of what stands in the left-hand corner, which words on that side go over: full screen's year, or a turned phone's key
function dmCornerTop() {
  if (FS.on) return !FS.phone && stampEl.classList.contains("on") ? stampEl.offsetTop : Hpx;
  const k = dmShort() && dmFurniture().find((b) => b[0] < 24 && b[3] > Hpx * 0.8); return k ? k[1] + 11 : Hpx;
}
function dmNameTag(g, t, x, y, w, h, under) {
  g.font = `600 13px ${SANS}`; const tw = g.measureText(t).width, bw = tw + 18, up = y - 32 >= 2, by = up ? y - 32 : under + 6, bx = clamp(x - bw / 2, 4, w - 4 - bw), px = clamp(x, bx + 12, bx + bw - 12);
  g.save(); g.shadowColor = "rgba(20,12,8,.35)"; g.shadowBlur = 8; g.shadowOffsetY = 2; g.fillStyle = css(TH.dark ? [250, 246, 240] : TH.ink);
  g.beginPath(); if (g.roundRect) g.roundRect(bx, by, bw, 26, 8); else g.rect(bx, by, bw, 26);
  if (up) { g.moveTo(px - 6, by + 25.5); g.lineTo(px, by + 32); g.lineTo(px + 6, by + 25.5); } else { g.moveTo(px - 6, by + 0.5); g.lineTo(px, by - 6); g.lineTo(px + 6, by + 0.5); }
  g.fill(); g.restore();
  g.textAlign = "left"; g.textBaseline = "middle"; g.fillStyle = css(TH.dark ? [28, 24, 48] : [255, 255, 255]); g.fillText(t, bx + 9, by + 13.5); g.textBaseline = "alphabetic";
}

/* ----- Tasmania's and the ACT's lower houses: five or seven members to an electorate, so the chamber seats
   the members and not the electorates ----- */
// (who held the chair, by name: an electorate has several members)
const DM_HC_SPEAKER = { tas14: "Elise Archer", tas18: "Sue Hickey", tas21: "Mark Shelton", tas24: "Michelle O'Byrne", tas25: "Jacquie Petrusma", act16: "Joy Burch", act20: "Joy Burch", act24: "Mark Parton" };
function dmHcRoom(m) {
  if (m._hcr) return m._hcr;
  const plain = (n) => norm(n).replace(/[^a-z]/g, ""), divs = m.divs.flatMap((d) => dmElected(d).map((c) => ({ c, d }))).map(({ c, d }, i) => ({ i, n: c.n, st: d.st, of: d.i, at: d.n, hold: { n: c.n, ab: c.ab, pn: c.pn, fam: c.fam }, winPct: (100 * c.v) / d.formal }));
  const find = (n) => { const k = n ? divs.findIndex((d) => plain(d.n) === plain(n)) : -1; return k < 0 ? null : k; };
  return (m._hcr = { hc: true, year: m.year, divs, byName: new Map(divs.map((d) => [d.n, d.i])), gov: m.gov, speaker: find(DM_HC_SPEAKER[m.year]), leaders: [find(PM[m.year])], seating: m.seating ? { ...m.seating, at: Object.fromEntries(Object.entries(m.seating.at).map(([n, k]) => [(divs[find(n)] || {}).n, k])) } : null, seatsN: divs.length });
}
const dmMemTip = (m, i) => { const d = dmHcRoom(m).divs[i]; return `<div class="tn">${ds(d.n)}<span>${ds(d.at)}</span></div><div class="ts">${esc(partyName(d.hold.ab, d.hold.pn))} · ${f1(d.winPct)}% of first preferences</div>`; };
