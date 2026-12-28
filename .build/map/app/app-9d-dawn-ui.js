/* =============================== the Dawn page's controls ===============================
   What sits on and around the map on the Dawn page: the bar over it (election, House | Senate,
   find), the tabs that head the card, the two place menus, each tab's own settings, the colour
   key, and "show as". They are drawn from the state each time the map's key is (dawnSync) or the
   figures are (dmStory). The place menus are the page's own filterSelect, handed over by the
   template on window.__dm. Nothing here runs on /map/. */

const dmWideMQ = typeof matchMedia === "function" ? matchMedia("(min-width:900px),(min-width:600px) and (max-height:560px)") : { matches: false, addEventListener() {} };
const dmTouchMQ = typeof matchMedia === "function" ? matchMedia("(pointer:coarse)") : { matches: false };
const DM_CHEV = `<svg class="chev" viewBox="0 0 20 20" aria-hidden="true"><path d="m6 8 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// markup only when it has changed: a menu in use, or a strip scrolled along, is left alone
function dmPut(el, html) { if (el && el.__h !== html) { el.__h = html; el.innerHTML = html; return true; } return false; }

// (functions, with what they keep on themselves: a page that opens on the chamber asks before this part has run)
function dmNarrow() { const q = (dmNarrow.q ||= typeof matchMedia === "function" ? matchMedia("(min-width:900px),(min-width:600px) and (max-height:560px)") : { matches: false }); return !q.matches; }
// a phone on its side: the wide layout, in little height
function dmShort() { const q = (dmShort.q ||= typeof matchMedia === "function" ? matchMedia("(min-width:600px) and (max-height:560px)") : { matches: false }); return q.matches; }
/* what stands on the map. A phone's bar runs along its top and the card laps its foot; the names on the
   sea keep off them, and the country is fitted between */
// (its canvas starts behind the page's bar, with sea alone up there: how far down the bar over the map stands)
function dmUp() {
  if (!dmNarrow()) return 0;
  const at = innerWidth + "x" + innerHeight; if (dmUp.at === at) return dmUp.v;
  const b = $("#dm-bar"); if (!b) return 0;
  dmUp.at = at; return (dmUp.v = parseFloat(getComputedStyle(b).top) || 0);
}
const dmInset = () => (dmNarrow() ? { t: dmUp() + 52, r: 0, b: 20, l: 0 } : { t: 0, r: 0, b: 0, l: 0 });
const dmPads = () => (dmNarrow() ? { t: dmUp() + 60, r: 10, b: 32, l: 10 } : dmShort() ? { t: 12, r: 46, b: 12, l: 10 } : { t: 34, r: 56, b: 18, l: 14 }); // (the right side keeps the islands' boxes at sea)
// the key's height with the card's lap under it, measured when it changes
function dmKeyFoot() { if (dmKeyFoot.h == null) { const k = $("#dm-key"); dmKeyFoot.h = k && k.offsetHeight ? k.offsetHeight + 40 : 0; } return dmKeyFoot.h; }
// whether any polling place at an election can be put on the map: Tasmania, the ACT, and two others have none on record
function dmPlaced(m) {
  const b = m && m.booth; if (!b) return true;
  if (b._pl == null) { b._pl = false; for (let j = 0; j < b.n; j++) if (!Number.isNaN(b.x[j])) { b._pl = true; break; } }
  return b._pl;
}
// the ACT without Jervis Bay, 150 km off on the coast, which would push the territory to the edge of its own frame
function dmActBox(m) { const P = m.proj || proj, q = [[148.76, -35.93], [148.76, -35.12], [149.4, -35.93], [149.4, -35.12]].map((x) => P(x)); return q.every(Boolean) ? unionBB(q.map((x) => [x, x])) : null; }
/* ----- framing: a place clear of what stands on the map -----
   A phone's key, its "show as" pill and the way back stand on the map itself, and so do the boxes of a place's
   own islands. The country keeps its one frame. A state or a seat takes the largest frame that keeps them off its
   land, by standing to one side before it shrinks. The room left for the key is a narrow key's, the same on
   every tab, so changing tabs never moves the map; the key takes that shape where its wide one would cover the place */
function dmLandAt(g, ids, x, y) { for (const i of ids) { const q = g.bb[i]; if (q && x >= q[0][0] && x <= q[1][0] && y >= q[0][1] && y <= q[1][1] && hitCtx.isPointInPath(g.paths[i], x, y)) return true; } return false; }
// how much of a box on the stage lies on the land of these seats, at a framing
function dmCover(g, ids, r, t) {
  const x0 = (r[0] - t.x) / t.k, y0 = (r[1] - t.y) / t.k, x1 = (r[2] - t.x) / t.k, y1 = (r[3] - t.y) / t.k, near = ids.filter((i) => { const q = g.bb[i]; return q && q[1][0] > x0 && q[0][0] < x1 && q[1][1] > y0 && q[0][1] < y1; });
  if (!near.length) return 0;
  const nx = clamp(Math.ceil((r[2] - r[0]) / 12), 4, 12), ny = clamp(Math.ceil((r[3] - r[1]) / 12), 4, 12); let n = 0;
  for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) if (dmLandAt(g, near, x0 + ((x1 - x0) * a) / (nx - 1), y0 + ((y1 - y0) * b) / (ny - 1))) n++;
  return n / (nx * ny);
}
// the key, the pill and the way back, each with what covering all of it would cost
function dmBlocks() {
  if (dmShort()) return [[[0, Hpx - 66, 204, Hpx], 1]];
  if (!dmNarrow()) return [];
  const u = dmUp();
  return [[[0, Hpx - 112, 124, Hpx], 1], [[Wpx - 106, u + 50, Wpx, u + 92], 0.6], dmTouchMQ.matches ? [[4, u + 50, 54, u + 94], 0.5] : [[Wpx - 54, u + 92, Wpx, u + 230], 0.5]];
}
const DM_SIDES = [[0.5, 0.5], [0.75, 0.5], [1, 0.5], [0.25, 0.5], [0, 0.5], [0.5, 1], [0.5, 0], [1, 1], [1, 0], [0, 0], [0, 1]];
function dmBest(g, box, ids, n, west) {
  const [[x0, y0], [x1, y1]] = box, bw = Math.max(x1 - x0, 0.05), bh = Math.max(y1 - y0, 0.05), p = stagePads(), D = islDock(), blocks = dmBlocks(), opts = [];
  for (const side of n ? (west ? ["left", "right"] : ["right", "left"]) : [null])
    for (const l of [0, ...(blocks.length ? [114] : []), ...(n ? [D + ISL_GAP + 4] : [])]) for (const t of blocks.length > 1 ? [0, 32] : [0]) for (const b of [0, ...(blocks.length ? [80] : []), ...(n ? [D + ISL_DCAP + ISL_GAP] : [])]) {
      const q = { l: p.l + (side === "right" ? 0 : l), r: p.r + (side === "right" ? l : 0), t: p.t + t, b: p.b + b }, k = Math.min((Wpx - q.l - q.r) / bw, (Hpx - q.t - q.b) / bh, 2400);
      if (k > 0) opts.push({ side, q, k });
    }
  opts.sort((a, b) => b.k - a.k);
  let best = null;
  for (const o of opts) {
    const small = 1 - o.k / opts[0].k; if (best && small >= best.cost) break;
    const sx = Wpx - o.q.l - o.q.r - bw * o.k, sy = Hpx - o.q.t - o.q.b - bh * o.k;
    DM_SIDES.forEach(([ax, ay], j) => {
      if (best && small + j * 0.004 >= best.cost) return;
      const t = d3.zoomIdentity.translate(o.q.l + sx * ax - x0 * o.k, o.q.t + sy * ay - y0 * o.k).scale(o.k);
      let cost = small + j * 0.004;
      for (const [r, w] of blocks) cost += 3 * w * dmCover(g, ids, r, t);
      if (o.side) for (const r of dockRects(n, o.side)) cost += 4 * dmCover(g, ids, [r.x - 6, r.y - 6, r.x + r.w + 6, r.y + r.h + 6], t);
      if (!best || cost < best.cost) best = { t, side: o.side, cost };
    });
  }
  return best || { t: fitFor(box, Wpx, Hpx, p), side: null };
}
const dmSelIds = (m) => (S.sel.level === "aus" ? m.divs.map((d) => d.i) : S.sel.level === "state" ? m.areas[S.sel.st].idx : [selDiv()]);
// the framing of what's selected; null for the engine's own (the country, a polling place, an island, the maps of members)
function dmFitSel(n) {
  const m = M(), g = geoOf(m), lv = S.sel.level;
  if (!g || !g.paths || dmDotMap() || selIsland()) return null;
  if (lv === "aus") return dmHome(m) ? { t: HOME, side: null } : null;
  return lv === "booth" ? null : dmBest(g, selectionBox(), dmSelIds(m), n, heldIslands(m).some((q) => q.key === "christmas" || q.key === "cocos"));
}
// a state's own election: its whole map is a place too, where the key stands on it
function dmHome(m) {
  const g = geoOf(m); if (!STATE_YEARS.has(m.year) || !g || !g.paths || isHareClark(m) || !dmBlocks().length) return null;
  const memo = [m.year, Wpx, Hpx].join(), o = dmHome.o;
  if (o && o.memo === memo) return o.t;
  const t = dmBest(g, homeBox(m), m.divs.map((d) => d.i), 0).t;
  dmHome.o = { memo, t }; return t;
}
// the key's shape: narrow where the wide one would cover more of the place
function dmKeyShape() {
  const k = $("#dm-key"), m = M(); if (!k || !m || !m.divs) return;
  const g = geoOf(m), on = S.view === "map" && !FS.on && !dmDotMap() && g && g.paths && dmBlocks().length, t = lastFit || HOME, side = S.view === "chamber" && !FS.on && dmShort(), memo = on ? [k.__h, m.year, S.sel.level, S.sel.st, S.sel.div, Wpx, Hpx, t.k, t.x, t.y].join() : side ? "side" : "";
  if (dmKeyShape.memo === memo) return;
  dmKeyShape.memo = memo; k.classList.toggle("one", side);
  if (on && k.offsetHeight) {
    const c = canvas.getBoundingClientRect(), ids = dmSelIds(m), area = () => { const r = k.getBoundingClientRect(); return dmCover(g, ids, [r.left - c.left, r.top - c.top, r.right - c.left, r.bottom - c.top], t) * r.width * r.height; }, wide = area();
    if (wide > 0) { k.classList.add("one"); if (area() > wide * 0.85) k.classList.remove("one"); }
  }
  dmFurn = dmKeyFoot.h = null;
}
// at sea, a box still on the coast once its pair has moved out as far as the stage allows goes the rest of the way alone
function dmSeaSpots(m, hb, A, p) {
  const out = seaSpots(m, hb, A, p), g = geoOf(m);
  if (dmSeaSpots.of === out || !g || !g.paths) return out;
  dmSeaSpots.of = out; ctx.font = `400 10.5px ${SANS}`;
  const all = m.divs.map((d) => d.i);
  ISL_PAIRS.forEach((pair, k) => { for (const key of pair) {
    const c = out[key], isl = m.isl.find((q) => q.key === key), half = Math.max(A, ctx.measureText(ISL_SHORT[key] || (isl ? isl.name : "")).width + 6) / 2, dir = k ? 1 : -1;
    const on = (x) => { for (let a = 0; a <= 6; a++) for (let b = 0; b <= 6; b++) if (dmLandAt(g, all, (x - half + (half * a) / 3 - HOME.x) / HOME.k, (c[1] - A / 2 + ((A + ISL_CAP) * b) / 6 - HOME.y) / HOME.k)) return true; return false; };
    let x = c[0]; while (on(x) && x + dir * 4 - half >= 4 && x + dir * 4 + half <= Wpx - 4) x += dir * 4;
    if (!on(x)) c[0] = x;
  } });
  return out;
}
let dmFurn = null; // the bar's pills, the key and the buttons, as boxes on the canvas; measured when they change
function dmFurniture() {
  if (dmFurn) return dmFurn;
  const c = canvas.getBoundingClientRect(); if (!c.width) return [];
  return (dmFurn = ["#dm-key", ".dm-yr", "#dm-house", "#dm-find", "[data-dmas]", "#zoomer"].flatMap((q) => { const e = $(q); if (!e || !e.offsetParent || !e.offsetHeight) return []; const r = e.getBoundingClientRect(); return r.right < c.left || r.left > c.right || r.bottom < c.top || r.top > c.bottom ? [] : [[r.left - c.left - 4, r.top - c.top - 3, r.right - c.left + 4, r.bottom - c.top + 3]]; }).concat(dmUp() && !FS.on ? [[0, 0, c.width, dmUp()]] : []));
}

/* an election on its way: the bar names it at the press, with a rule running under it, and the last one's figures
   stand back. Where it doesn't come, the bar goes back to the one that's up */
function dmSoon(y, back) {
  const c = $("#map"); dmSoon.y = y;
  if (c) { c.classList.toggle("soon", y != null); c.setAttribute("aria-busy", String(y != null)); }
  if (y != null || back) document.dispatchEvent(new CustomEvent("dawn-soon", { detail: y ?? S.year }));
}
// the election that's up chosen again while another is on its way: that one is dropped
function dmStay() {
  const y = dmSoon.y; yearTok++; ywait = null;
  dmSoon(null, true); showStamp(S.year, yearDir(y, S.year)); stampDone(); showLoading(false); schedule();
}
/* a phone's map runs up behind the page's bar, which lets it through (.at-sea) while the sea is what's there: not once
   the card has come up to it, nor in the list, the chamber, the chart, or with the water off, which have the page's own
   ground. The status bar's strip goes with it, by the page's own tintTo; over the sunrise the strip is the page's */
function dmBarSea() {
  const root = document.documentElement, view = $("#view"), card = $("#dm-card"), nav = $("#nav");
  let was = "", due = 0;
  const look = () => {
    due = 0;
    const sea = dmNarrow() && !view.matches('.v-list,.v-chamber,.ch-on *,[data-dry="1"]') && card.getBoundingClientRect().top > nav.offsetHeight;
    root.classList.toggle("at-sea", sea);
    const tint = nav.classList.contains("over") ? "sky" : sea ? getComputedStyle(view).getPropertyValue("--dm-sea").trim() : "";
    if (tint === was) return;
    was = tint; if (tint !== "sky" && typeof tintTo === "function") tintTo(tint);
  }, soon = () => { due = due || requestAnimationFrame(look); };
  addEventListener("scroll", soon, { passive: true });
  matchMedia("(prefers-color-scheme:dark)").addEventListener("change", soon);
  const seen = new MutationObserver(soon);
  for (const e of [view, root, nav]) seen.observe(e, { attributes: true, attributeFilter: ["class", "data-dry", "data-theme"] });
  new ResizeObserver(soon).observe(view); look();
}
let dmReady = false;
function dmChrome() {
  if (!dawnOn() || !M() || !M().divs) return;
  if (!dmReady) { dmReady = true; dmInit(); }
  const m = M(), house = dmWant ? dmWant.house : S.house, lens = dmWant ? dmWant.lens : S.lens;
  // the chamber
  const hs = $("#dm-house"), up = dmHasUpper(), st = STATE_YEARS.has(S.year);
  hs.hidden = !up;
  dmPut(hs, [["reps", st ? "Assembly" : "House"], ["senate", st ? "Council" : "Senate"]].map(([k, t]) => `<button type="button" role="radio" data-dmhouse="${k}">${t}</button>`).join(""));
  for (const b of $$("[data-dmhouse]", hs)) { const on = b.dataset.dmhouse === house; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; }
  // the tabs
  const ts = $("#dm-tabs"), fresh = dmPut(ts, dmTabsFor(S.year, house).map(([id, t]) => `<button type="button" role="tab" id="dm-t-${id}" data-dmlens="${id}" aria-controls="story">${t}</button>`).join(""));
  let cur = null;
  for (const b of $$("[role=tab]", ts)) { const on = b.dataset.dmlens === lens; if (on) cur = b; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; }
  dmTabFit(ts);
  if (cur && (fresh || cur !== ts.__cur)) { ts.__cur = cur; const x = cur.offsetLeft - (ts.clientWidth - cur.offsetWidth) / 2; ts.scrollTo({ left: x, behavior: fresh || reduceMotion ? "auto" : "smooth" }); }
  dmFades(ts);
  $("#story").setAttribute("aria-labelledby", "map-h");
  // the elections either side
  const lane = yearLane(S.year), at = lane.indexOf(S.year);
  for (const [id, d, w] of [["#dm-prev", -1, "Earlier"], ["#dm-next", 1, "Later"]]) { const b = $(id), y = lane[at + d]; b.disabled = y == null; b.setAttribute("aria-label", y == null ? `No ${w.toLowerCase()} election` : dawnYearLabel(y, dmLaneName(y))); b.title = y == null ? "" : dawnYearLabel(y, dmLaneName(y)); }
  // the place, the tab's settings, the key and how it's shown
  dmTrail(m);
  dmPut($("#dm-opts"), dmOptions(m));
  if (dmPut($("#dm-key"), dmKeyHTML(m))) dmKeyFoot.h = null;
  dmKeyShape();
  { const j = stOfYear(S.year), sen = S.house === "senate" && S.lens === "winner"; dmPut($("#dm-places"), sen || S.view !== "map" ? "" : CITIES.map(([n, s2], k) => (!j || s2 === j ? `<button type="button" data-city="${k}">${n}</button>` : "")).join("")); }
  dmPut($("#dm-as"), dmShowAs(m));
  const view = $("#view"); view.dataset.sen = dmDotMap() ? "1" : ""; view.dataset.dry = S.waterOff ? "1" : "";
  $("#dm-bar").classList.toggle("tight", up && st); // (a state's name and a longer pair of chambers share a phone's bar)
  dmFurn = dmKeyFoot.h = null;
  canvas.setAttribute("aria-label", dmHcMap() ? "Map of the electorates with each one’s members as dots" : dmSenMap() ? (SENM && SENM.lc ? "The council’s members as dots" : "Map of Australia with each state’s senators as dots") : "Map of the electorates. Choose one to read its figures.");
}
const dmLaneName = (y) => (FRAME_JUMPS.find(([, ys]) => ys.includes(y)) || [""])[0];
// (a column beside the map that can't hold every tab sets them a size down, and closer, before any runs off its end)
function dmTabFit(ts) {
  const memo = ts.clientWidth + ts.__h; if (ts.__fit === memo) return;
  ts.__fit = memo; ts.classList.remove("snug");
  if (!dmNarrow() && ts.scrollWidth > ts.clientWidth + 1) ts.classList.add("snug");
}
const dmFades = (el) => { const more = el.scrollWidth - el.clientWidth - el.scrollLeft; el.classList.toggle("dm-fr", more > 4); el.classList.toggle("dm-fl", el.scrollLeft > 4); };

/* ----- the two place menus: where you are, and the way anywhere else ----- */
let dmStateMenu = null, dmPlaceMenu = null;
const dmSeats = () => { const m = M(), st = S.sel.level === "aus" ? null : S.sel.st; return { m, st: STATE_YEARS.has(m.year) ? null : st }; };
function dmStateOptions() { return [{ value: "", label: "Australia" }, ...STATES.map((s) => ({ value: s, label: s === "ACT" && dmNarrow() ? "ACT" : STATE_TITLE[s] }))]; }
function dmPlaceOptions() {
  const { m, st } = dmSeats();
  if (S.house === "senate" && S.lens === "winner" && SENM) {
    const sm = SENM, all = [{ value: "", label: sm.lc ? "All members" : "All senators" }];
    for (const g of dmRegions(sm)) for (const i of g.ids) all.push({ value: "sen:" + i, label: `${dn(sm.divs[i].n)}${sm.yearly ? `, ${sm.divs[i].sen.rg}` : ""}`, group: g.cap });
    if (all.length === 1) for (const s of st ? [st] : STATES) for (const d of sm.divs.filter((x) => x.st === s).sort((a, b) => a.n.split(" ").pop().localeCompare(b.n.split(" ").pop()))) all.push({ value: "sen:" + d.i, label: dn(d.n), group: st || sm.lc ? "" : STATE_TITLE[s] });
    return all;
  }
  const out = [{ value: "", label: isHareClark(m) ? "All electorates" : "All seats" }];
  for (const s of st ? [st] : STATES) { if (!m.areas[s] && !STATE_YEARS.has(m.year)) continue; for (const d of m.divs.filter((x) => (STATE_YEARS.has(m.year) || x.st === s) && (!S.f.cls || x.cls === S.f.cls || x.i === selDiv())).sort((a, b) => a.n.localeCompare(b.n))) out.push({ value: "div:" + d.i, label: dn(d.n), group: st || STATE_YEARS.has(m.year) ? "" : STATE_TITLE[s] }); if (STATE_YEARS.has(m.year)) break; }
  return out;
}
function dmTrail(m) {
  const el = $("#dm-trail"), stateF = STATE_YEARS.has(m.year);
  el.classList.toggle("one", stateF);
  dmPut($("#dm-frame"), stateF ? esc(STATE_TITLE[stOfYear(m.year)]) : "");
  $("#dm-frame").hidden = !stateF; $("#dm-stw").hidden = stateF;
  if (dmStateMenu) dmStateMenu.refresh();
  if (dmPlaceMenu) dmPlaceMenu.refresh();
  $("#dm-plw").classList.toggle("on", S.sel.level === "div" || S.sel.level === "booth" || (S.house === "senate" && S.lens === "winner" && S.ssel.level === "sen"));
  // what narrows the place further: a polling place in the seat, a type of seat in the area
  const bits = [];
  if (S.sel.level === "booth") bits.push(`<button type="button" class="dm-chip" data-go="div:${S.sel.div}" aria-label="${esc(`${m.booth.name[S.sel.booth]}: back to ${dn(m.divs[S.sel.div].n)}`)}">${ds(m.booth.name[S.sel.booth])}<b aria-hidden="true">×</b></button>`);
  if (S.f.cls && S.sel.level !== "div" && S.sel.level !== "booth") bits.push(`<button type="button" class="dm-chip" data-cls="${S.f.cls}" aria-label="${esc(`${CLS_SHORT[S.f.cls]} seats only: show every type`)}">${CLS_SHORT[S.f.cls]} seats<b aria-hidden="true">×</b></button>`);
  dmPut($("#dm-bits"), bits.join(""));
}

/* ----- a tab's own settings ----- */
// a group of voters by its party's bare name: "Coalition voters", "One Nation voters"
const dmGroup = (f, t) => (f === "alp" || f === "lnp" || f === "grn" || f === "onp" ? dmFam(f) : cap(t));
const dmSeg = (key, list, cur, label) => `<span class="seg" role="radiogroup" aria-label="${label}">${list.map(([v, t]) => `<button type="button" role="radio" data-dmset="${key}:${v}" aria-checked="${v === cur}" tabindex="${v === cur ? 0 : -1}">${t}</button>`).join("")}</span>`;
function dmOptions(m) {
  const party = () => lgMenu("party", FAMS.filter((f) => dmStood(m, f)).map((f) => [f, famLeg(f)]), S.party, "Party");
  // (in a chamber with a seating plan on file: where they sit, or the benches in order)
  const c = S.view === "chamber" ? CM() : null, seat = c && c.seating ? dmSeg("seat", [["plan", "As seated"], ["sort", "Sorted"]], seatMode(c), "How the chamber is arranged") : "";
  return dmReads(m, party) + seat;
}
function dmReads(m, party) {
  switch (S.lens) {
    case "winner": return S.house === "senate" && S.view === "chamber" && SENM && !SENM.uniform && !SENM.nextDD ? dmSeg("slens", [["party", "Everyone"], ["term", "Up next"]], S.senLens, "Which members") : "";
    case "tpp": return (axisFrame(m) != null ? lgMenu("axis", axisOpts(m), axisNow(m), "Contest") : "") + (axisNow(m) === "AC" && dmHasSwing(m) ? dmSeg("tpp", [["share", "Share"], ["swing", "Swing"]], S.tppMode, "Two-party vote") : axisNow(m) !== "AC" ? "<em>estimate</em>" : "");
    case "fp": return party() + (dmHasChange(m, S.party) ? dmSeg("fp", [["share", "Share"], ["change", "Change"]], S.fpMode, "Primary vote") : "");
    case "senate": return party() + dmSeg("sen", [["share", "Share"], ["gap", "Against the House"]], senGap() ? "gap" : "share", "Senate vote");
    case "flow": {
      const onp = hasVsOnp(m), from = ["grn", "onp", "lnp", "ind", "oth"].filter((f) => dmDonor(m, f));
      return lgMenu("from", from.map((f) => [f, `From ${f === "ind" || f === "oth" ? FAM_PL[f] : subj(f)}`]), S.from, "Whose preferences") + (onp ? lgMenu("vs", [["lnp", `Labor v ${coalW(0)}`], ["onp", "Labor v One Nation"]], S.vs, "Final two") : "");
    }
    case "senpref": return lgMenu("spfrom", spDonorOpts().map(([f, t]) => [f, `${dmGroup(f, t)} voters`]), S.spFrom, "Whose ballots") + lgMenu("sppair", SP_PAIR_OPTS.map(([k, t]) => [k, cap(t)]), S.spPair, "Ranking");
    case "informal": return m.res.flOpv ? dmSeg("infm", [["informal", "Informal"], ["exhaust", "Exhausted"]], infModeOf(m) === "exhaust" ? "exhaust" : "informal", "Which ballots") : "";
    case "seifa": return censusSelects(m).join("");
  }
  return "";
}
function dmSet(k, v) {
  if (k === "slens") { setSenLens(v); return; }
  if (k === "seat") { S.seat = v; startChamberGlide(); renderLegend(); renderStory(true); writeURL(); schedule(); return; }
  if (k === "tpp") { if (S.tppMode === v) return; S.tppMode = v; }
  else if (k === "fp") { if (S.fpMode === v) return; S.fpMode = v; }
  else if (k === "sen") { S.senMode = v; }
  else if (k === "infm") { S.infMode = v; }
  lensParamChanged();
}

/* ----- the key: what the colours on the map say ----- */
// what's hatched on the map, in this reading
function dmWhyNone(m, d) {
  switch (S.lens) {
    case "flow": return `Not Labor v ${S.vs === "onp" ? "One Nation" : coalW(1).replace(/^The /, "")}`;
    case "senpref": return `Fewer than ${SP_MIN} ballots name either`;
    case "tpp": return axisNow(m) !== "AC" ? "" : S.tppMode === "swing" ? "No swing on file" : "No two-party count";
    case "fp": return dmAbsent(d) ? dmNoStand() : "No change on file";
    case "senate": return d.by ? "No Senate vote" : senGap() ? "Not on both ballots" : dmNoStand();
  }
  return "";
}
function dmHatch(m) {
  if (S.view === "map" && !["seats", "surface"].includes(drawOf(m))) return "";
  // (in the place that's open: its state's seats, or the country's)
  const st = S.sel.level === "aus" ? null : S.sel.level === "state" ? S.sel.st : m.divs[S.sel.div].st, n = {};
  for (const d of m.divs) if ((!st || d.st === st) && divValue(m, d.i) == null) { const t = dmWhyNone(m, d); if (t) n[t] = (n[t] || 0) + 1; }
  const ts = Object.keys(n).sort((a, b) => n[b] - n[a]); if (!ts.length) return "";
  return `<p class="k-h"><i></i>${ts[0]}${ts[1] ? `, or ${ts[1].charAt(0).toLowerCase()}${ts[1].slice(1)}` : ""}</p>`;
}
// the chamber's members by party, in the place that's open
function dmSat(m) {
  const n = {}, s = S.sel, hc = isHareClark(m), add = (f) => { n[f] = (n[f] || 0) + 1; };
  for (const d of m.divs) { if (s.level === "state" ? d.st !== s.st : hc && s.level === "div" && d.i !== s.div) continue; if (hc) for (const c of dmElected(d)) add(c.fam); else add(holdFam(d.hold)); }
  return n;
}
// (the two sides are named beside a chamber in their own colours: a phone, short of room, leaves them out of the key's list)
const dmLead = (m, sat, f) => { const b = sat && chamberBlocs(m); return b && (f === b.gov || f === b.opp) ? ' class="lead"' : ""; };
// the members a Senate's or a Council's key counts: in the place that's open, and only those up next where they alone are coloured
const dmSenSat = (sm) => senCounts(sm, (d) => (S.senLens !== "term" || upNext(d)) && (S.view !== "chamber" || S.ssel.level === "aus" || d.st === S.ssel.st));
/* an upright phone's chamber has its key right under it, as wide as the room: each side under its own benches, and
   the crossbench, or the scale, between them. A count that's only part of a side says what it's out of.
   (Everywhere else the two sides are drawn with the room, and their boxes here stay hidden) */
function dmKeyHTML(m) {
  const key = dmKeyBody(m), sm = S.view === "chamber" ? dmSitting() : null; if (!sm) return key;
  const { gov, opp } = chamberBlocs(sm), all = senCounts(sm), part = sm.house === "senate" ? dmSenSat(sm) : dmSat(m);
  const side = (f, role) => { const n = part[f] || 0, N = all[f] || 0; return `<div class="k-side"><b>${blocName(sm, f)}</b><strong style="color:${css(TH.party[f])}">${n}${n < N ? `<small> of ${N}</small>` : ""}</strong><span>${role}</span></div>`; };
  return `${side(gov, "Government")}<div class="k-mid">${key}</div>${side(opp, "Opposition")}`;
}
function dmGrad(at, n = 28) { return `linear-gradient(90deg,${Array.from({ length: n + 1 }, (_, k) => `${colCss(colorOf(at(k / n)))} ${((100 * k) / n).toFixed(1)}%`).join(",")})`; }
function dmKeyBody(m) {
  if (S.view === "list") return "";
  if (S.house === "senate" && S.lens === "winner") {
    const sm = SENM; if (!sm) return "";
    if (dmSenMap() && !sm.lc && S.ssel.level !== "aus") return ""; // (each name there carries its party)
    const sat = S.view === "chamber", cnt = dmSenSat(sm);
    return `<div class="k-sw">${DM_LIST.filter((f) => cnt[f]).map((f) => `<span${dmLead(sm, sat, f)}><i style="${swc(f)}"></i>${dmFam(f)}${sat ? ` <b class="n">${cnt[f]}</b>` : ""}</span>`).join("")}${S.senLens === "term" ? `<span><i style="background:${css(SEN_STAY(TH))}"></i>${sm.yearly ? "Up later" : `Term to ${sm.later}`}</span>` : ""}</div>${S.view === "map" && !sm.lc && !sm.nextDD && S.ssel.level === "aus" ? `<p>Top row up at ${nextEl(sm)}</p>` : ""}`;
  }
  const chart = S.view === "map" && chartOn(m); if (chart) return "";
  const shapes = S.view === "map" && drawOf(m) === "seats" && boothsShown() && m._vis && m._vis.length ? `<div class="k-sh"><span><svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="4"/></svg>On the day</span><span><svg viewBox="0 0 12 12"><path d="M6 1.4 10.6 6 6 10.6 1.4 6z"/></svg>Early</span></div>` : "";
  const bal = S.view === "map" && drawOf(m) === "balloons" ? drawNoteHTML(m).replace(/<div class="lg-undrawn">[\s\S]*$/, "") : "", fade = S.view === "map" && drawOf(m) === "surface" ? "<p>Fades where few voted nearby</p>" : "";
  if (S.lens === "winner") {
    if (dmHcMap() && S.sel.level === "div") return ""; // (each name there carries its party)
    const s = S.sel, b = m.booth, has = isHareClark(m) ? new Set(Object.keys(electedCnt(m))) : new Set(S.view !== "map" || s.level === "aus" ? m.divs.map((d) => holdFam(d.hold)) : s.level === "state" ? m.areas[s.st].idx.map((i) => holdFam(m.divs[i].hold)) : b ? b.byDiv[s.div].filter((j) => b.lead[j]).map((j) => b.lead[j].fam).concat(holdFam(m.divs[s.div].hold)) : [holdFam(m.divs[s.div].hold)]);
    const sat = S.view === "chamber" ? dmSat(m) : null;
    return `<div class="k-sw${dmHcMap() ? " one" : ""}">${DM_LIST.filter((f) => (sat ? sat[f] : has.has(f))).map((f) => `<span${dmLead(m, sat, f)}><i style="${swc(f)}"></i>${f === "csa" ? '<b class="cs">Comm<em>unity</em> Strong</b>' : dmFam(f)}${sat ? ` <b class="n">${sat[f]}</b>` : ""}</span>`).join("")}</div>${fade}${bal}${shapes}`;
  }
  if (S.lens === "cls") return `<div class="k-sw">${CLS.map((c, k) => (m.divs.some((d) => d.cls === c) ? `<span><i style="background:${colCss(TH.cls[k])}"></i>${CLS_SHORT[c]}</span>` : "")).join("")}</div>${bal}${shapes}`;
  // a scale: Labor's end (or the first of the pair) on the left, as it is everywhere
  const r = RANGE(); if (!r || !r.every(Number.isFinite)) return "";
  const [lo, hi] = r, two = dmTwo(m), swing = S.lens === "tpp" && S.tppMode === "swing", flip = !!two || swing;
  const from = flip ? hi : lo, to = flip ? lo : hi, at = (t) => from + (to - from) * t;
  const nm = (f) => (f === "lnp" && isNT() ? "CLP" : dmFam(f)); // (the Country Liberals’ whole name is wider than a scale has room for)
  let title, a, b, mid = "";
  if (swing) { title = `Swing since ${dmPrev(m)}`; a = `Labor +${f0(hi)}`; b = `${nm("lnp")} +${f0(-lo)}`; mid = "0"; }
  else if (two) {
    title = S.lens === "tpp" ? "Two-party vote" : S.lens === "flow" ? `${cap(possW(S.from))} preferences` : `${cap(spWho())} ${STATE_YEARS.has(m.year) ? "Council" : "Senate"} ballots`;
    a = `${nm(two[0])} ${f0(hi)}%`; b = `${nm(two[1])} ${f0(100 - lo)}%`; mid = "50";
  } else if (S.lens === "seifa") {
    title = esc(dmIndex());
    if (!isDemo()) { const w = dmIxEnds(); a = cap(w[1]); b = cap(w[0].split(" ")[0]); } else { a = dmVal(lo).replace(".0%", "%"); b = dmVal(hi).replace(".0%", "%"); }
  } else if (dmDelta()) { title = S.lens === "senate" ? `${dmFam(S.party)}, Senate less House` : `${nm(S.party)}, change in points`; a = `−${f0(-lo)}`; b = `+${f0(hi)}`; mid = "0"; }
  else { title = S.lens === "informal" ? (infModeOf(m) === "exhaust" ? "Exhausted ballots" : "Informal ballots") : S.lens === "senate" ? `${dmFam(S.party)}, share of the Senate vote` : `${nm(S.party)} primary vote`; a = "0"; b = `${f0(hi)}%`; }
  return `<div class="k-t">${title}</div><div class="k-r"><div class="k-g"><i style="background:${dmGrad(at)}"></i></div><div class="k-e"><span>${a}</span>${mid ? `<span>${mid}</span>` : ""}<span>${b}</span></div></div>${fade}${dmHatch(m)}${bal}${shapes}`;
}

/* ----- show as: every way to see the same figures, in one place ----- */
const DM_AS = { seats: "each electorate in its colour", balloons: "polling places, sized by votes", surface: "polling places, blended together", areas: "the census’s own small areas", chart: "seats plotted against each other", states: "each state’s senators as dots", members: "each electorate’s members as dots", chamber: "everyone in their seat in Parliament", list: "every seat in a table" };
function dmAsList(m) {
  if (S.house === "senate" && S.lens === "winner") return [["states", STATE_YEARS.has(m.year) ? "Dots" : "Map"], ["chamber", "Chamber"]];
  if (isHareClark(m) && S.lens === "winner") return [["members", "Map"], ["chamber", "Chamber"]];
  const draws = drawOpts(m).filter((o) => !o.why).map(({ k, t }) => [k, t]);
  return [...draws, ...(S.house === "senate" || isHareClark(m) ? [] : [["chamber", "Chamber"]]), ...(isHareClark(m) ? [] : [["list", "List"]])];
}
const dmAsNow = (m) => (S.view === "chamber" ? "chamber" : S.view === "list" ? "list" : dmSenMap() ? "states" : dmHcMap() ? "members" : S.draw === "chart" && chartFits(m) ? "chart" : drawOf(m));
function dmShowAs(m) {
  const list = dmAsList(m), cur = dmAsNow(m), t = (list.find(([k]) => k === cur) || list[0])[1];
  const tog = S.view === "map" && !dmDotMap() ? `<span class="tog"><button type="button" role="menuitemcheckbox" data-towns aria-checked="${!S.townsOff}">City names</button><button type="button" role="menuitemcheckbox" data-water aria-checked="${!S.waterOff}">Water</button></span>` : "";
  return `<button type="button" class="t" data-dmas aria-haspopup="menu" aria-expanded="false" aria-label="Show as: ${t}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3 2.8 6.8 10 10.6l7.2-3.8zM3.4 10.2 10 13.7l6.6-3.5M3.4 13.4 10 16.9l6.6-3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/></svg><span>${t}</span>${DM_CHEV}</button><div class="p" role="menu" aria-label="Show as">${list.map(([k, n]) => `<button type="button" role="menuitemradio" data-dmshow="${k}" aria-checked="${k === cur}"><b>${n}</b><small>${DM_AS[k] || ""}</small></button>`).join("")}${tog}<button type="button" role="menuitem" class="fsb" data-dmfs>Full screen</button></div>`;
}
function dmShow(k) {
  setTimeout(dmToMap, 0); // (from its top, whatever height the last one had)
  if (k === "chamber" || k === "list") { setView(k); return; }
  if (S.view !== "map") setView("map", k !== "states" && k !== "members");
  if (k === "states" || k === "members") return;
  if (S.draw === k) { renderLegend(); renderStory(true); } else setDraw(k);
}
const dmAsOpen = (on) => { const w = $("#dm-as"); w.classList.toggle("open", on); const t = $("[data-dmas]", w); if (t) t.setAttribute("aria-expanded", String(on)); if (on) { const c = $('.p [aria-checked="true"]', w); if (c && !dmTouchMQ.matches) c.focus({ preventScroll: true }); } };

/* ----- where the page stands after a choice ----- */
// the top of the panel, with the map in view: where a place chosen from the card is seen
const dmTop = () => { const s = $("#map"); return s.getBoundingClientRect().top + scrollY; };
function dmToMap() { const y = dmTop(); if (scrollY > y + 4) scrollTo({ top: y, behavior: reduceMotion ? "auto" : "smooth" }); }
// the chamber, the list and the chart leave a phone's card its tabs alone: a choice made in one draws up the card's head
const dmFills = () => dmNarrow() && !FS.on && (S.view !== "map" || chartOn(M()));
function dmHeadUp() {
  if (!dmFills()) return;
  const by = $("#map-h").getBoundingClientRect().bottom + 84 - innerHeight, up = by > 0 && $("#map").getBoundingClientRect().top < 80;
  dmSight($("#dm-card").getBoundingClientRect().top - (up ? by : 0));
  if (up) scrollBy({ top: by, behavior: reduceMotion ? "auto" : "smooth" });
}
/* What was chosen is kept in sight between the bar and the card: its frame goes up under the bar with the card, as far as
   that takes and no further. (The frame sticks that much higher, so the page's own scroll moves it.) `line`: the card's
   top, once it has come up. Without it, only something chosen that has since moved in its frame asks for another */
function dmSight(line) {
  const v = $("#view"), pin = parseFloat(getComputedStyle($("#dm-bar")).top) || 0, a = v.getBoundingClientRect().top, now = pin - a;
  const [ys, must] = dmFills() ? dmPicked(a) : [[]], at = ys.map(Math.round).join();
  if (line == null) { if (at === dmSight.at) return; line = $("#dm-card").getBoundingClientRect().top; }
  dmSight.at = at;
  let lift = 0;
  if (ys.length) {
    const need = (y) => pin + y + 30 - line, most = Math.min(...ys) - $("#dm-bar").offsetHeight - 46;
    lift = Math.round(Math.max(0, Math.min(Math.max(now, need(Math.max(...ys))), Math.max(most, must == null ? 0 : need(must)))));
    if (lift && S.view === "chamber") lift = Math.max(lift, Math.ceil(dmRoomWords.y ? dmRoomWords.y - dmUp() : 82) - 42); // (the name over the chair is out of sight, or in it, and never half)
  }
  if (lift === (dmSight.by || 0)) return;
  if (dmSight.run) dmSight.run.cancel();
  dmSight.by = lift; v.style.setProperty("--dm-lift", `${lift}px`);
  const d = a - v.getBoundingClientRect().top;
  dmSight.run = Math.abs(d) > 1 && !reduceMotion && dmFills() ? v.animate([{ transform: `translateY(${d}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.3,.1,.2,1)" }) : null;
}
// a phone's chart comes before its smaller print, which goes into the note under it where it would leave the chart too little room.
// Full screen on a phone, and a phone on its side, have less room still: the chart keeps a size it can be read at, and scrolls in its box
function dmChartRoom(el, least = 130) {
  const dek = $(".ch-dek", el), note = $(".ch-fold", el);
  el.style.setProperty("--ch-least", FS.on || dmShort() ? `${least}px` : "0px");
  if (!dek || !note) return;
  note.before(dek);
  if ($(".ch-plot", el).clientHeight < Math.max(210, least + 16) || el.scrollHeight > el.clientHeight + 1) $(".ch-more", note).prepend(dek);
}
// how far down its frame each thing chosen stands, and the one that was pressed
function dmPicked(top) {
  if (S.view === "list") { const r = $("#list .ls-row.on"), g = $("#list .ls-grid").getBoundingClientRect(), b = r && r.getBoundingClientRect(); return [b && b.bottom > g.top && b.top < g.bottom ? [b.bottom - 20 - top] : []]; }
  if (S.view !== "chamber") { const p = CH.pts.find((q) => q.i === selDiv()), s = p && $(".ch-plot svg", CH.el); return [s ? [s.getBoundingClientRect().top + p.sy - top] : []]; }
  const m = dmSitting(), room = m && dmRoomOf(m); if (!room) return [[]];
  const geom = room.geom, F = dmRoomFrame(geom, Wpx, Hpx, chamberPads()), at = dmSitAt(m, geom), o = dmChosen(m);
  const xs = o.sel != null ? [m.divs[o.sel]] : o.only != null || o.state ? m.divs.filter((d) => dmStrength(m, d.i, o, false) === 1) : [];
  return [xs.map((d) => (d.i === m.speaker ? geom.chairAt : at.get(d.n))).filter(Boolean).map((q) => F.Yp(q[1]) - dmUp()), performance.now() - dmPress.t < 1500 ? dmPress.y - dmUp() : null];
}
// the card read past its head: a new tab starts at its top, the tabs still where they stick
function dmToHead() {
  const c = $("#dm-card"), stick = parseFloat(getComputedStyle($("#dm-tabs").parentElement).top) || 0, y = c.getBoundingClientRect().top + scrollY - stick;
  if (scrollY > y + 2) scrollTo({ top: Math.max(dmTop(), y), behavior: "auto" });
}
/* ----- a turned phone -----
   The opening screen is as tall as the window, so a turn (or a window made shorter) moves everything under it.
   The reader keeps what they were on: the map, or the part of the figures that was under the tabs */
let dmSpot = null, dmSpotT = 0;
const dmStance = () => ({ w: document.documentElement.clientWidth, y: dmTop() });
const dmUnder = () => { const t = $("#dm-tabs").parentElement; return (parseFloat(getComputedStyle(t).top) || 0) + t.offsetHeight; };
function dmMark() {
  if (FS.on) return;
  const at = dmStance(), u = dmUnder(), xs = [...$("#story").children];
  dmSpot = { ...at, on: scrollY < at.y - innerHeight / 2 ? "" : "map" };
  if (!xs.length || xs[0].getBoundingClientRect().top > u - 2) return;
  const i = xs.findIndex((x) => x.getBoundingClientRect().bottom > u + 8), k = i < 0 ? xs.length - 1 : i, r = xs[k].getBoundingClientRect();
  Object.assign(dmSpot, { on: "figures", k, by: Math.min(1, (u - r.top) / r.height) });
}
function dmHold(out) {
  const s = dmSpot, at = dmStance();
  if (!s || (FS.on && !out) || (s.w === at.w && Math.abs(s.y - at.y) < 1)) return;
  const put = () => {
    const x = s.on === "figures" && $("#story").children[s.k], r = x && x.getBoundingClientRect(), y = Math.max(dmTop(), r ? scrollY + r.top + s.by * r.height - dmUnder() : 0);
    if (Math.abs(y - scrollY) > 2) scrollTo({ top: y, behavior: "instant" });
  };
  dmSpot = { ...s, ...at };
  if (!s.on) return;
  put();
  // (a phone's browser moves the page once more as its own turn ends)
  const again = setTimeout(() => { if (!FS.on && document.documentElement.clientWidth === at.w) put(); }, 450), off = () => clearTimeout(again);
  for (const t of ["touchstart", "wheel", "keydown"]) addEventListener(t, off, { once: true, passive: true });
}
function dmFinder(on) {
  const f = $("#dm-finder"), b = $("#dm-find"), bar = $("#dm-bar");
  f.classList.toggle("open", on); bar.classList.toggle("finding", on); b.setAttribute("aria-expanded", String(on));
  if (on) { fitSearchPlaceholder(); $("#q").focus({ preventScroll: true }); } else { $("#sugg").hidden = true; if (f.contains(document.activeElement)) b.focus({ preventScroll: true }); }
}

/* ----- a finger on a crowded map -----
   Most of the seats are too small to touch on the whole country. A tap on one goes in until it's
   big enough to choose, and the next tap chooses it */
let dmPointer = "mouse", dmPress = { y: 0, t: -1e9 }; // (what last touched the map, how far down it, and when)
const DM_FINGER = 26;
function dmTap(px, py, h) {
  if (!dawnOn() || dmPointer !== "touch" || S.view !== "map" || dmDotMap() || !M().geo) return false;
  const m = M(), g = m.geo;
  const span = (i) => { const q = g.bb[i]; return Math.min(q[1][0] - q[0][0], q[1][1] - q[0][1]) * T.k; };
  let i = h && h.kind === "div" && !h.isl ? h.i : null;
  if (h && i == null) return false;
  if (i == null) {
    // the sea, close by a small coastal seat
    let bd = 22;
    for (let k = 0; k < m.divs.length; k++) { const q = g.bb[k]; if (!q || span(k) >= DM_FINGER) continue; const cx = ((q[0][0] + q[1][0]) / 2) * T.k + T.x, cy = ((q[0][1] + q[1][1]) / 2) * T.k + T.y, dd = Math.hypot(px - cx, py - cy); if (dd < bd) { bd = dd; i = k; } }
    if (i == null) return false;
  }
  if (S.sel.div === i || span(i) >= DM_FINGER) return false;
  const k = T.k * clamp(84 / Math.max(span(i), 1), 2.4, 16), bx = (px - T.x) / T.k, by = (py - T.y) / T.k, p = stagePads();
  const cx = p.l + (Wpx - p.l - p.r) / 2, cy = p.t + (Hpx - p.t - p.b) / 2, t = d3.zoomIdentity.translate(cx - bx * k, cy - by * k).scale(k);
  lastFit = null;
  if (reduceMotion) d3.select(canvas).call(zoom.transform, t); else fly(t, 520, () => {});
  return true;
}

/* ----- the way back, a step at a time -----
   Zoomed in past the place that's open, out to all of it. Then to wherever it was opened from: a seat
   opened from its state goes back to the state, and one opened on the country goes back to that */
const DM_DEPTH = { aus: 0, state: 1, div: 2, booth: 3 };
let dmCame = []; // the places this one was opened from, outermost first
function dmTrace(was, sel) {
  const d = DM_DEPTH[was.level], n = DM_DEPTH[sel.level];
  if (n > d) dmCame = [...dmCame.filter((c) => DM_DEPTH[c.level] < d), { ...was }];
  dmCame = dmCame.filter((c) => DM_DEPTH[c.level] < n && (c.level === "aus" || c.st === sel.st) && (c.level !== "div" || c.div === sel.div));
}
function dmBack() {
  const s = S.sel, d = DM_DEPTH[s.level];
  if (dmSenMap()) { dmSelectSen(S.ssel.level === "sen" && S.sel.level === "state" ? { level: "state", st: S.ssel.st } : { level: "aus" }); return; }
  // (zoomed in past the place, the first step is out to it. A map still flying counts as where it's going, so two quick presses are two steps)
  if (d && !dmDotMap() && (flight && lastFit ? lastFit.k : T.k) > selFrame().t.k * 1.2) { reframe = null; fitSelection(520); return; }
  const c = dmCame.filter((c) => DM_DEPTH[c.level] < d).pop();
  if (c && c.level === "div") goDiv(s.div); else if (c && c.level === "state" && !STATE_YEARS.has(S.year)) goState(s.st); else goAus();
}

/* ----- wiring, once ----- */
function dmInit() {
  const F = window.__dm && window.__dm.filterSelect, tr = $("#dm-trail");
  if (F) {
    // (a menu low on the screen opens upward, where there's room for it)
    const lift = (w) => () => { const r = w.getBoundingClientRect(); w.classList.toggle("up", r.bottom > innerHeight * 0.56); $("#dm-card").classList.add("lifted"); return true; };
    const sw = $("#dm-stw"), pw = $("#dm-plw");
    dmStateMenu = F({ trigger: $("button", sw), root: sw, label: "State", options: dmStateOptions, selected: () => (S.sel.level === "aus" ? "" : S.sel.st), bound: tr, beforeOpen: lift(sw), onPick: (v) => { if (v) { if (S.sel.level !== "state" || S.sel.st !== v) goState(v); } else goAus(); dmToMap(); } });
    dmPlaceMenu = F({ trigger: $("button", pw), root: pw, label: "Seat", options: dmPlaceOptions, bound: tr, beforeOpen: lift(pw),
      selected: () => (S.house === "senate" && S.lens === "winner" ? (S.ssel.level === "sen" ? "sen:" + S.ssel.i : "") : selDiv() != null ? "div:" + selDiv() : ""),
      onPick: (v) => { const [k, i] = v.split(":"); if (k === "div") goDiv(+i); else if (k === "sen") dmSelectSen({ level: "sen", st: SENM.divs[+i].st, i: +i }); else if (S.sel.level !== "aus" && !STATE_YEARS.has(S.year)) goState(S.sel.st); else goAus(); dmToMap(); } });
  }
  // a place chosen in the card is seen on the map. (Asked on the way down: the choice redraws the card, and the row is gone)
  document.addEventListener("click", (e) => { if (e.target.closest("#story") && e.target.closest("[data-go],[data-sgo],[data-city],[data-view],[data-listbooths]")) setTimeout(dmToMap, 0); }, true);
  document.addEventListener("click", (e) => {
    const q = (s) => e.target.closest(s);
    let b;
    if ((b = q("[data-dmas]"))) { dmAsOpen(!$("#dm-as").classList.contains("open")); return; }
    if ((b = q("[data-dmshow]"))) { dmAsOpen(false); dmShow(b.dataset.dmshow); return; }
    if (q("[data-dmfs]")) { dmAsOpen(false); $("#zfs").click(); return; }
    if (!q("#dm-as")) dmAsOpen(false);
    if ((b = q("[data-dmhouse]"))) { const h = b.dataset.dmhouse; if (h !== S.house) dmGo(h, dmAcross(h)); if (b.closest("#story")) dmToMap(); return; }
    if ((b = q("[data-dmlens]"))) { dmGo(S.house, b.dataset.dmlens); dmToHead(); return; }
    if ((b = q("[data-dmset]"))) { const [k, v] = b.dataset.dmset.split(":"); dmSet(k, v); const n = $(`[data-dmset="${b.dataset.dmset}"]`); if (n) n.focus({ preventScroll: true }); return; }
    if ((b = q("[data-dmp]"))) { if (S.party !== b.dataset.dmp) { S.party = b.dataset.dmp; lensParamChanged(); const n = $(`[data-dmp="${S.party}"]`); if (n) n.focus({ preventScroll: true }); } return; }
    if ((b = q("[data-dmmore]"))) { const sec = b.closest(".dm-sec"), xs = $$("[data-extra]", sec), scale = $("[data-top]", sec); xs.forEach((r) => (r.hidden = false)); if (scale) scale.style.setProperty("--top", scale.dataset.top); b.remove(); if (xs[0] && xs[0].focus) xs[0].focus({ preventScroll: true }); return; }
    if (q("#dm-find")) { dmFinder(!$("#dm-finder").classList.contains("open")); return; }
    if ($("#dm-finder").classList.contains("open") && !q("#dm-finder")) dmFinder(false);
    if (q("#dm-prev")) { walkYear(-1); return; }
    if (q("#dm-next")) { walkYear(1); return; }
    if (q("#dm-up")) { dmToMap(); return; }
    if (q("#dm-finder") && q("[data-city],[data-n]")) dmFinder(false);
  });
  // the arrows walk a row of tabs or a pair of choices, and stay out of the map's own way
  const walk = (e, sel, pick) => {
    const xs = $$(sel, e.currentTarget), i = xs.indexOf(e.target.closest(sel)); if (i < 0) return;
    const n = e.key === "ArrowRight" || e.key === "ArrowDown" ? i + 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? xs.length - 1 : null;
    if (n == null) return;
    e.preventDefault(); e.stopPropagation(); const b = xs[(n + xs.length) % xs.length]; b.focus({ preventScroll: true }); pick(b);
  };
  $("#dm-tabs").addEventListener("keydown", (e) => walk(e, "[role=tab]", (b) => b.click()));
  $("#dm-house").addEventListener("keydown", (e) => walk(e, "[role=radio]", (b) => b.click()));
  $("#dm-opts").addEventListener("keydown", (e) => { if (e.target.closest("[data-dmset]")) walk(e, "[data-dmset]", (b) => b.click()); });
  $("#dm-as").addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#dm-as").classList.contains("open")) { e.stopPropagation(); dmAsOpen(false); $("[data-dmas]").focus(); return; } walk(e, ".p button", () => {}); });
  $("#dm-finder").addEventListener("keydown", (e) => { if (e.key === "Escape" && !dmWideMQ.matches) { e.stopPropagation(); dmFinder(false); } });
  // "/" goes to the search, which a phone keeps folded
  document.addEventListener("keydown", (e) => { if (e.key === "/" && !(e.target.closest && e.target.closest("input,select,textarea")) && !dmWideMQ.matches) dmFinder(true); }, true);
  $("#dm-tabs").addEventListener("scroll", () => dmFades($("#dm-tabs")), { passive: true });
  canvas.addEventListener("pointerdown", (e) => { dmPointer = e.pointerType || "mouse"; dmPress = { y: e.clientY - canvas.getBoundingClientRect().top, t: performance.now() }; }, true);
  // the way back to the map, once the card has covered it
  const pill = $("#dm-up"), card = $("#dm-card"), sec = $("#map");
  let on = 0;
  const look = () => { on = 0; const c = card.getBoundingClientRect(), s = sec.getBoundingClientRect(); const over = !dmWideMQ.matches && c.top < innerHeight * 0.22 && s.bottom > innerHeight * 0.4; if (pill.hidden === over) pill.hidden = !over; card.classList.toggle("up", !dmWideMQ.matches && c.top < innerHeight * 0.3); };
  addEventListener("scroll", () => { if (!on) on = requestAnimationFrame(look); clearTimeout(dmSpotT); dmSpotT = setTimeout(dmMark, 150); }, { passive: true });
  addEventListener("resize", () => { dmFurn = dmKeyFoot.h = null; dmTabFit($("#dm-tabs")); dmFades($("#dm-tabs")); look(); requestAnimationFrame(() => dmHold()); });
  look(); dmMark();
  dmBarSea();
  // (a menu that has shut lets the card back under the bar)
  new MutationObserver(() => { if (!$$("#dm-trail .fd-pop").some((p) => !p.hidden)) card.classList.remove("lifted"); }).observe(tr, { subtree: true, attributes: true, attributeFilter: ["hidden"] });
  dmWideMQ.addEventListener("change", () => { dmFinder(false); renderLegend(); renderStory(true); });
}
