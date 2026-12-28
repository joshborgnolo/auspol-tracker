/* =============================== lens words =============================== */
function lensShort() {
  switch (S.lens) {
    case "winner": return isNowY(S.year) ? "Held by" : "Winner";
    case "tpp": return S.tppMode === "swing" ? "Swing to Labor" : axisNow(M()) !== "AC" ? `${axisCap()[0]} v ${axisNames()[1]}` : "Labor 2PP";
    case "fp": return S.fpMode === "change" ? `${famLeg(S.party)} change` : `${famLeg(S.party)} primary`;
    case "senate": return senGap() ? `${famLeg(S.party)}, Senate v House` : `${famLeg(S.party)} Senate vote`;
    case "flow": return `${famLeg(S.from)} to Labor`;
    case "senpref": return `${famLeg(S.spFrom)} Senate: ${spA(true)} v ${spB()}`;
    case "informal": return infModeOf(M()) === "exhaust" ? "Exhausted ballots" : "Informal";
    case "cls": return "Seat type";
    case "seifa": return isDemo() ? (isRel() ? REL_NAME[S.rel] : isTen() ? TEN_NAME[S.ten] : isAnc() ? `${ANC_NAME[S.anc]} ancestry` : isOcc() ? `Occupation: ${OCC_NAME[S.occ]}` : isInd() ? `Industry: ${IND_NAME[S.ind]}` : isMar() ? `Marital status: ${MAR_NAME[S.mar]}` : isInc() ? `Income: ${INC_SHORT[S.incMode]}` : isAge() ? `Age: ${AGE_SHORT[S.ageMode]}` : isEdu() ? `Education: ${EDU_SHORT[S.eduMode]}` : isFam() ? `Family: ${FAMC_SHORT[S.famMode]}` : isCob() ? `Born in ${COB_SHORT[S.cob]}` : isImm() ? `Immigration: ${IMM_SHORT[S.immMode]}` : DM_SHORT[S.index]) : `${IX_ABBR[S.index]} decile`;
  }
  return "";
}
/* the lens as a list-table column head: every party coded, all of one register */
function lensHead() {
  switch (S.lens) {
    case "fp": return S.fpMode === "change" ? `${FAM_CODE[S.party]} change` : `${FAM_CODE[S.party]} primary`;
    case "senate": return senGap() ? `${FAM_CODE[S.party]} gap` : `${FAM_CODE[S.party]} Senate`;
    case "flow": return `${FAM_CODE[S.from]} to Labor`;
    case "senpref": return `${FAM_CODE[S.spFrom]} Senate to ${FAM_CODE[SP_PAIRS[S.spPair][0]]}`;
    default: return lensShort();
  }
}
// (on the Dawn page a state's map names the parties that contest it: "Labor 52.1 · LNP 47.9")
const tipFam = (f) => (dawnOn() && f === "lnp" ? famLeg("lnp") : FAM_NAME[f]);
function valueText(v, kind, ctx) {
  if (v == null) {
    switch (S.lens) {
      case "senate": return ctx ? senNoValue(ctx.m, kind, ctx.d) : "No Senate count here";
      case "tpp": return S.tppMode === "swing" ? (kind === "booth" ? "New place, so no swing" : "No swing recorded") : axisNow(M()) !== "AC" ? "These two didn’t both stand here" : dawnOn() ? `No count between Labor and ${coalW()}` : "No Labor v Coalition count";
      case "flow": return `Final two weren’t Labor and ${dawnOn() ? vsW() : "the Coalition"}`;
      case "senpref": return ctx ? spNoValue(ctx.m, kind, ctx.d) : "Too few of these ballots";
      case "seifa": return isDemo() ? (S.year !== "now" && S.year < DEMO_FROM ? "Counted from 1993 on" : "No census figure here") : "No score here";
      case "fp":
        if (dawnOn() && ctx && !(ctx.d.fp[S.party] > 0)) return dmNoStand();
        if (dawnOn() && kind !== "booth" && S.fpMode === "change") return "No change on file";
        if (S.fpMode !== "change") return "Didn’t stand";
        if (kind !== "booth") return "Didn’t stand both times";
        // a booth's null is never about the party: it's a lapsed venue (the
        // frame carries the same-place lane) or no lane existed for the year
        return ctx && ctx.m.res.booths && ctx.m.res.booths.prevFp ? "New place since last time, so no change" : "No like-for-like count on file for this election";
      default: return "No data";
    }
  }
  switch (S.lens) {
    case "winner": return kind === "booth" ? `${dawnOn() && v === "ind" ? "An independent" : dawnOn() && v === "oth" ? "Another party" : tipFam(v)} led here` : tipFam(v);
    case "tpp": {
      if (S.tppMode !== "swing" && axisNow(M()) !== "AC") { const [A, B] = axisCap(); return `${A} ${f1(v)} · ${B.replace(/^The /, "")} ${rest1(v)}`; }
      return S.tppMode === "swing" ? (Math.abs(v) < 0.05 ? "No swing" : `${f1(Math.abs(v))} swing to ${v > 0 ? "Labor" : dawnOn() ? coalW() : "the Coalition"}`) : `Labor ${f1(v)} · ${tipFam("lnp")} ${rest1(v)}`;
    }
    case "fp": return S.fpMode === "change" ? `${famLeg(S.party)} ${sgn(v)} points` : `${famLeg(S.party)} ${f1(v)}%`;
    case "senate": return senGap() ? `${famLeg(S.party)} ${Math.abs(v) < 0.05 ? "level" : `${pts(v)} ${v > 0 ? "higher" : "lower"}`} in the Senate` : `${famLeg(S.party)} ${f1(v)}% in the Senate`;
    case "flow": return `${f0(v)}% of ${famLeg(S.from)} preferences to Labor`;
    case "senpref": return `${f0(v)}% ranked ${spA()} ahead of ${spB()}`;
    case "informal": return infModeOf(M()) === "exhaust" ? `${f1(v)}% exhausted` : `${f1(v)}% informal`;
    case "cls": return CLS_SHORT[v] || v;
    case "seifa": return isDemo() ? (incMed() ? `${mny(v)} a week, the median household income` : ageMed() ? `age ${Math.round(v)}, the median age` : arrMed() ? `year ${Math.round(v)}, the median year of arrival in Australia` : `${f1(v)}% ${censusWho(M()).pop === "residents" ? censusWho(M()).pred : `of ${censusWho(M()).pop} ${censusWho(M()).pred}`}`) : `Decile ${v} of 10`;
  }
  return "";
}

/* =============================== the lens tabs =============================== */
// the search box promises as much as its width can show, never clipped mid-word
let phCtx = null;
function fitSearchPlaceholder() {
  const input = $("#q"), sen = S.house === "senate" && (S.view === "chamber" || dmSenMap());
  const list = sen && SENM && SENM.lc && dawnOn() ? ["Search a member", "Search"] : sen ? ["Search a senator or state", "Search a senator", "Search"] : ["Search a seat, town, member, or place", "Search a seat, member, or place", "Search a seat or member", "Search a seat", "Search"];
  if (!phCtx) phCtx = document.createElement("canvas").getContext("2d");
  const cs = getComputedStyle(input);
  phCtx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const room = input.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0) - 4;
  for (const t of list) if (phCtx.measureText(t).width <= room) { input.placeholder = t; return; }
  input.placeholder = "Search";
}
// a lens row with chips off the far edge flags itself: the fade asks to be scrolled
const lensRowEl = $(".mp-lensrow");
function lensOverflow() {
  const el = $("#lenses"); if (!el || !lensRowEl) return;
  // (the row's holder: the page's lens row, or in full screen its plate)
  el.parentElement.classList.toggle("more", el.scrollWidth - el.clientWidth - el.scrollLeft > 4);
}
// the House's lenses, or in the Senate's chamber the Senate's own
function renderLenses() {
  // Basis now lives with the map key; retain the empty mount for fullscreen parking.
  $("#lenses").innerHTML = "";
  $("#lenses").hidden = true;
  fitSearchPlaceholder();
}

/* =============================== the legend =============================== */
let legendKey = "";
// (boothsAs: the key's measure asks for one side or the other, below)
let boothsAs = null;
const boothsShown = () => boothsAs ?? (S.view === "map" && (selDiv() != null || T.k >= K_ALL || drawOf(M()) !== "seats"));
const legendState = () => [S.sel.level, S.sel.st, S.sel.div, S.sel.booth, SF.key, SF.data ? SF.data.n : 0, SF.empty, ...(panelMQ.matches ? [S.f.st, S.f.cls] : []), S.view, boothsShown(), S.draw, S.axis, S.draw === "balloons" ? Math.round(2 * Math.log2(Math.max(1, T.k / HOME.k))) : 0, S.lens, S.tppMode, S.fpMode, S.senMode, S.infMode, S.incMode, S.ageMode, S.eduMode, S.famMode, S.immMode, S.party, S.from, S.vs, S.spPair, S.spFrom, S.index, S.cob, S.rel, S.ten, S.anc, S.occ, S.ind, S.mar, S.year, S.seat, S.house, S.senLens, TH && TH.dark].join("|");
// the select-lens option keys ride the key too — every option swap must
// invalidate the views this list feeds (the legend itself and the
// Chart view's stat key): an option cell missing here repaints nothing
// on that lane's swap anywhere downstream
// the Preferences key's source switch: the House's counted splits, or the Senate's ballots (federal years)
let lensFlip = false;
const flowSrcBtn = (m) => (STATE_YEARS.has(m.year) || (spYear(m.year) == null && S.lens !== "senpref") ? "" : ` <button type="button" class="flip" data-flip="flowsrc">${S.lens === "senpref" ? (spGvtYear(m.year) != null ? "Senate tickets" : "Senate ballots") : "Counted in the House"}<span>⇄</span></button>`);
function legendIfChanged() { if (legendState() !== legendKey) renderLegend(); }
const RANGE = () => {
  switch (S.lens) {
    case "tpp": return S.tppMode === "swing" ? [-10, 10] : axisNow(M()) !== "AC" ? [50 - axisSpan(), 50 + axisSpan()] : [30, 70];
    case "fp": return S.fpMode === "change" ? [-15, 15] : [0, FPMAX[S.party]];
    case "senate": return senGap() ? [-10, 10] : [0, FPMAX[S.party]];
    case "flow": case "senpref": return [10, 90];
    case "informal": return [0, infHi(M())];
    case "seifa": return isDemo() ? demoRange() : [1, 10];
  }
  return null;
};
function renderLegend() {
  legendKey = legendState();
  const el = $("#legend"), m = M();
  chartSync(m); // (a chart hides the map's colour scale: set before the key is measured)
  // the key shows in all three views: the list reads the same lens values
  // (its coloured cells) as the map and chamber, so it needs the same key —
  // census measure picker, ramps and switchers included
  if (!m) { el.hidden = true; return; }
  // a year still loading is a shell record (loadYear registers it before the
  // fetch): nothing the key measures is on it yet — leave what's shown for the
  // load's landing renders (2026-11-09: the Handbook years' multi-second
  // geometry build threw here — m.areas didn't exist under legendHTML — and
  // the legend-meta fetch landing in the gap aborted the whole boot)
  if (!m.search) return;
  el.hidden = false;
  // Keep the live search field (and its listeners/focus) when rebuilding controls.
  const search = SEARCH_EL;
  const searching = search && search.contains(document.activeElement);
  const basing = el.querySelector(".lg-bmenu")?.contains(document.activeElement);
  if (search && el.contains(search)) search.remove();
  { const slot = $("#mapfoot"); if (slot) slot.replaceChildren(); }
  el.innerHTML = senOn() ? senateLegendHTML(SENM) : legendHTML(m);
  const basis = el.querySelector(".lg-basis");
  if (basis) {
    const toolbar = document.createElement("div");
    toolbar.className = "lg-toolbar";
    basis.before(toolbar);
    toolbar.append(basis);
  }
  placeSearch();
  if (searching) $("#q").focus({ preventScroll: true });
  fitSearchPlaceholder();
  if (basing) el.querySelector("[data-basis-trigger]")?.focus({ preventScroll: true });
  renderJumpSel();
  el.style.minHeight = "";
  // (the hint line is born empty: fill it now, or the strip shrinks a line and grows back, moving the map)
  updateHint();
  dawnSync();
}
/* where the search field sits: on a laptop's map it leads the strip (its first
   child: the strip's own CSS stands it beside Jump to where the strip is wide,
   at the Show row's end where it isn't — 2026-11-13, finding a seat comes
   first); in the chamber and the list it shares the Show row; on a phone it
   stands atop the map, above the stage; in full screen, on any screen, it
   rides the top bar's plate by the way out — never boxed in among the
   panel's menus (2026-11-08, user calls). */
const phoneMQ = typeof matchMedia === "function" ? matchMedia("(max-width: 860px)") : { matches: false };
// (held here: the strip's rebuild lifts the field out of the page for a moment)
const SEARCH_EL = $(".mp-search");
function placeSearch() {
  const sx = SEARCH_EL, stage = $("#stage"), el = $("#legend");
  if (!sx || !stage || !el) return;
  // (the Dawn page seats the field itself, with its two menus: full screen borrows it for the top bar)
  if (dawnOn()) {
    const home = $(".dm-ctl");
    if (FS.on && !FS.leaving && FS.sbox) { if (sx.parentElement !== FS.sbox) FS.sbox.append(sx); }
    else if (home && sx.parentElement !== home) home.append(sx);
    return;
  }
  // full screen keeps it atop the map: in the top bar's plate, by the way out (a laptop's and a phone's alike)
  placeFoot();
  if (FS.on && FS.sbox) {
    sx.classList.remove("mp-search-top");
    if (sx.parentElement !== FS.sbox) FS.sbox.append(sx);
    return;
  }
  if (phoneMQ.matches && !FS.on) {
    sx.classList.add("mp-search-top");
    if (sx.nextElementSibling !== stage) stage.before(sx);
    return;
  }
  sx.classList.remove("mp-search-top");
  // on a laptop's map it leads the strip; the chamber and the list keep it on
  // the Show row, and so does the retro view
  const tb = S.view === "map" && !rtIsOn() ? null : el.querySelector(".lg-toolbar");
  if (tb) { if (sx.parentElement !== tb) tb.append(sx); }
  else if (el.firstElementChild !== sx) el.prepend(sx);
}
/* the strip's foot line — the zoom hint, or the polling places' key in its
   slot — reads under the map on a laptop (2026-11-13: a caption beneath the
   picture, and the strip a row shorter above it); in full screen, the retro
   view and on a phone it stays the strip's last line, as it was written */
const footOut = () => S.view === "map" && !FS.on && !rtIsOn() && !phoneMQ.matches;
function placeFoot() {
  const slot = $("#mapfoot"), el = $("#legend");
  if (!slot || !el) return;
  const mine = el.querySelector(":scope > .lg-foot"), out = slot.querySelector(":scope > .lg-foot");
  if (footOut()) { if (mine) slot.replaceChildren(mine); }
  else if (out) { if (mine) out.remove(); else el.append(out); }
  slot.hidden = !slot.firstElementChild;
}
if (phoneMQ.addEventListener) phoneMQ.addEventListener("change", () => { placeSearch(); fitSearchPlaceholder(); });
/* the key holds the height of the CURRENT lens at its tallest election, so stepping
   through the years never moves the figure (the stage below it on a wide screen, the
   timeline below it on a phone); switching lens or flip re-holds it once, which reads
   as the key's own change. A year not loaded yet is measured on a stand-in: the loaded
   year's figures with that year's own words (its seat counts, seating-plan note,
   census basis) */
const legendHeights = new Map();
const SEAT_META = new Map(); // year -> the seating plan's { plan, note }
let legendMeta = null;
function loadLegendMeta() {
  return (legendMeta ??= Promise.all([
    SUM ? null : getJSON("/map/data/summary.json").then((s) => { SUM = s; renderTimeline(); if (M()) renderStory(true); }),
    // today's Senate's senators (not its floor): its key, the tallest the Senate's gets (it alone has a seating
    // plan's row), is measured with the House's, so switching chamber moves nothing
    loadSenate("now"),
    ...[...SEATED].map((y) => getJSON(`/map/data/seats-${y}.json`).then((j) => SEAT_META.set(y, { plan: j.plan, note: j.note }))),
  ].map((p) => p && p.catch(() => {}))).then(() => { legendHeights.clear(); if (M()) renderLegend(); })); // a measure taken before the words were in is dropped
}
function legendStandIn(m, y) {
  if (Y[y] && Y[y].search) return Y[y];
  const st = Object.create(m);
  st.year = y; st.standIn = true;
  st.seating = SEATED.has(y) ? SEAT_META.get(y) || null : null;
  st.demoBasis = STATE_YEARS.has(y) ? "sa1" : y === 2013 ? "venue" : null;
  const c = S.lens === "winner" && SUM && SUM.seats[y] && SUM.seats[y].AUS;
  if (c) st.divs = Object.entries(c).flatMap(([fam, n]) => Array.from({ length: n }, () => ({ hold: { fam } })));
  return st;
}
function legendHeightOf(m, y, w, probe) {
  const real = !!(Y[y] && Y[y].search);
  // the hold is per lens and mode: stepping through the years reuses the tallest
  // measure of the CURRENT key, so the figure never moves; switching the lens (or
  // its flip) re-holds it once, which reads as the key's own change. On the map
  // it holds the taller of its two faces, seats and polling places, so zooming in
  // to the places (or out of them) never moves the stage under the reader
  const key = [w, S.view, y, real, S.lens, S.draw, S.tppMode, S.fpMode, S.senMode, S.infMode, S.index, S.cob, S.seat].join("|");
  if (!legendHeights.has(key)) {
    const keep = { seat: S.seat, year: S.year, draw: S.draw };
    let hMax = 0;
    try {
      S.year = y;
      const my = legendStandIn(m, y);
      for (const seat of S.view === "chamber" && my.seating ? ["plan", "sort"] : [keep.seat]) {
        S.seat = seat;
        // the hold is the current draw's two faces (seats · polling places), not
        // every surface's — slimmer views stop inheriting taller surfaces' peaks
        for (const bo of S.view === "map" && !(S.draw === "chart" && chartFits(my)) ? [false, true] : [false]) for (const dw of [S.draw]) {
          boothsAs = bo; S.draw = dw;
          probe.innerHTML = legendHTML(my);
          legendProbeDress(probe);
          hMax = Math.max(hMax, probe.getBoundingClientRect().height);
        }
      }
    } finally { Object.assign(S, keep); boothsAs = null; }
    legendHeights.set(key, Math.ceil(hMax));
  }
  return legendHeights.get(key);
}
// the measure wears what the live strip wears: the search field where it leads the strip (its
// rows pair up around it), and no foot line where that reads under the map
function legendProbeDress(probe) {
  const sx = SEARCH_EL;
  if (sx && sx.parentElement === $("#legend")) probe.insertAdjacentHTML("afterbegin", `<div class="mp-search"><label></label></div>`);
  if (footOut()) probe.querySelector(":scope > .lg-foot")?.remove();
}
function holdLegendHeight(m) {
  const el = $("#legend"), w = el.clientWidth;
  if (!w) return;
  const probe = el.cloneNode(false);
  probe.removeAttribute("id"); probe.removeAttribute("hidden");
  probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;left:0;top:0;width:${w}px;min-height:0`;
  el.parentNode.appendChild(probe);
  let h = 0;
  try {
    for (const y of YEARS) h = Math.max(h, legendHeightOf(m, y, w, probe));
    // the Senate chamber walks its Senates with the timeline: every loaded one's
    // current-lens key joins the hold, so the switch between Senates stays quiet
    if (S.view === "chamber") for (const sm of new Set([...Object.values(SENY), SENM])) if (sm) h = Math.max(h, senLegendHeight(sm, w, probe));
  } finally { probe.remove(); }
  // (on a 4px lattice: frames load behind the reader and each can round a pixel taller, which would nudge the stage)
  el.style.minHeight = Math.ceil(h / 4) * 4 + "px";
  el.style.boxSizing = "border-box";
}
// the Senate's key, current lens, as seated and sorted
function senLegendHeight(sm, w, probe) {
  const key = `senate|${sm.year}|${w}|${S.senLens}|${S.seat}`;
  if (!legendHeights.has(key)) {
    const keep = { seat: S.seat };
    let hMax = 0;
    try {
      for (const seat of ["plan", "sort"]) {
        S.seat = seat;
        probe.innerHTML = senateLegendHTML(sm);
        hMax = Math.max(hMax, probe.getBoundingClientRect().height);
      }
    } finally { Object.assign(S, keep); }
    legendHeights.set(key, Math.ceil(hMax));
  }
  return legendHeights.get(key);
}
/* the census pickers: the ABS's advantage indexes, then the people measures,
   then the active lane's own option picker. The legend lays each line out in
   its own .lg-t block on the map and chamber; the list bar lays the same
   selects out bare in its row (the legend is hidden in the list view) */
// Every dropdown list in the control panel rides ONE idiom — the Base row's:
// the current pick's own word beside its chevron, the panel opening to its
// items (2026-11-08: native <select>s leave the panel for it)
const LG_CHEVRON = `<svg width="8" height="6" viewBox="0 0 8 6" aria-hidden="true"><path d="M1 1l3 3.2L7 1" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;
function lgMenu(key, items, cur, aria, off) {
  const text = (items.find(([v]) => v === cur) || items.find(([v, t]) => t != null))[1] ?? "";
  // a curious value of `null` is a group heading, not a pickable item
  // (an item's third and fourth places: unavailable here, and why; `off` greys the whole
  // menu out where the state can't use it, the reason its trigger's hover title)
  const itemHtml = ([v, t, off, why]) => v === null ? `<span class="lg-mgroup">${esc(t)}</span>` : `<button type="button" data-lg-val="${key}:${v}" role="menuitemradio" aria-checked="${v === cur}" tabindex="-1"${off ? ` disabled title="${esc(why || "")}"` : ""}>${esc(t)}</button>`;
  return `<span class="lg-bmenu"><button type="button" class="st-sclab" data-lg-trigger${off ? ` disabled title="${esc(off)}"` : ""} aria-haspopup="menu" aria-expanded="false" aria-controls="lgmenu-${key}" aria-label="${aria}">${esc(text)} ${LG_CHEVRON}</button><span class="st-scm" id="lgmenu-${key}" hidden role="menu" aria-label="${aria}">${items.map(itemHtml).join("")}</span></span>`;
}
function lgMenuParts(wrap) {
  return !wrap ? null : { menu: wrap.querySelector(":scope > .st-scm"), trigger: wrap.querySelector("[data-lg-trigger],[data-basis-trigger]") };
}
function closePanelMenus() {
  for (const wrap of $$(".lg-bmenu")) {
    const m = wrap.querySelector(":scope > .st-scm"); if (m) { m.hidden = true; m.style.maxHeight = ""; }
    wrap.querySelector("[data-lg-trigger],[data-basis-trigger]")?.setAttribute("aria-expanded", "false");
  }
}
function openPanelMenu(wrap) {
  const p = lgMenuParts(wrap); if (!p || !p.menu || !p.trigger) return;
  closePanelMenus();
  p.menu.hidden = false; p.trigger.setAttribute("aria-expanded", "true");
  const vv = window.visualViewport, viewportBottom = vv ? vv.height + vv.offsetTop : innerHeight;
  // (the Dawn page's card stands low on a phone: a menu there opens upward, over the map)
  wrap.classList.remove("up");
  const tr0 = p.trigger.getBoundingClientRect(), up = dawnOn() && !FS.on && viewportBottom - tr0.bottom < 300 && tr0.top > viewportBottom - tr0.bottom;
  wrap.classList.toggle("up", up);
  p.menu.style.maxHeight = up ? `${Math.max(0, Math.floor(tr0.top - 64))}px` : `${Math.max(0, Math.floor(viewportBottom - p.menu.getBoundingClientRect().top - 8))}px`;
  (p.menu.querySelector('[aria-checked="true"]') || p.menu.querySelector("button"))?.focus();
}
// one applier for any dropdown item picked in the panel (the native select
// handler's branches verbatim)
function applyOpt(k, v) {
  // the phone panel's menus: the two filters (as their chips do), the drawing, and the jumps
  if (k === "fst") { if (v && S.f.st !== v) goState(v); else if (S.sel.level === "state") goAus(); else if (S.f.st) { S.f.st = null; filtersChanged(); } return; }
  if (k === "fcls") { S.f.cls = v || null; filtersChanged(); return; }
  if (k === "draw") return setDraw(v);
  if (k === "fjump") { const ys = FRAME_JUMPS[+v] && FRAME_JUMPS[+v][1]; if (ys && !ys.includes(S.year)) setYear(ys[ys.length - 1]); return; }
  if (k === "jump") { if (v === "towns") { S.townsOff = !S.townsOff; renderLegend(); schedule(); } else if (v === "water") { S.waterOff = !S.waterOff; renderLegend(); schedule(); } else flyToCity(+v); return; }
  if (k === "axis") return setAxis(v);
  if (k === "vs") { S.vs = v; if (S.from === v) S.from = v === "onp" ? "lnp" : "onp"; }
  else if (k === "sppair") { S.spPair = v; if (!SP_DONORS[S.spPair].includes(S.spFrom)) S.spFrom = SP_DONORS[S.spPair][0]; }
  else if (k === "spfrom") S.spFrom = v;
  else if (k === "party") S.party = v; else if (k === "from") S.from = v; else if (k === "index") S.index = v; else if (k === "infm") S.infMode = v; else if (k === "incv") S.incMode = v; else if (k === "agev") S.ageMode = v; else if (k === "eduv") S.eduMode = v; else if (k === "famv") S.famMode = v; else if (k === "immv") S.immMode = v; else if (k === "cob") S.cob = v || null; else if (k === "rel") S.rel = v || "norel"; else if (k === "ten") S.ten = v || "mort"; else if (k === "anc") S.anc = v || "english"; else if (k === "occ") S.occ = v || "socprof"; else if (k === "ind") S.ind = v || "ag"; else if (k === "mar") S.mar = v || "marr";
  lensParamChanged();
}
// a measure with one reading at this election goes by that reading's name, as it has no menu of its own to give it
function soleView(m, x) {
  const [ks, names] = x === LENS_AGE ? [ageViews(m), AGE_NAME] : x === LENS_EDU ? [EDU_MODES.filter((k) => !m.hasLane || m.hasLane[k] !== false), EDU_NAME] : [[]];
  return ks.length === 1 ? names[ks[0]] : "";
}
function censusSelects(m, cls = "") {
  const people = [
    ...dmFor(m).map((x) => [x, soleView(m, x) || DM_NAME[x]]),
    ...(m.relKeys && m.relKeys.length ? [[LENS_REL, "Religion"]] : []),
    ...(m.tenKeys && m.tenKeys.length ? [[LENS_TEN, "Housing tenure"]] : []),
    ...(m.occKeys && m.occKeys.length ? [[LENS_OCC, "Occupation"]] : []),
    ...(m.indKeys && m.indKeys.length ? [[LENS_IND, "Industry"]] : []),
    ...(m.marKeys && m.marKeys.length ? [[LENS_MAR, "Marital status"]] : []),
  ];
  const byId = new Map(people);
  const out = [lgMenu("index", [
    [null, "People"],
    ...cenSort("people", byId.keys()).map((x) => [x, byId.get(x)]),
    [null, "Advantage, ABS SEIFA"],
    ...cenSort("ix", ixFor(m)).map((x) => [x, `${IX_NAME[x]} (${IX_ABBR[x]})`]),
  ], S.index, "Census measure")];
  if (isDemo()) {
    // on Household income a second picker reads the measure: the median
    // spectrum lands; the two share views sit beside it (loinc/hiinc as
    // standalone menu lanes until 2026-10-31)
    if (S.index === LENS_INC && hasInc(m)) out.push(lgMenu("incv", INC_MODES.map((k) => [k, incName(m, k)]), S.incMode, "Income measure"));
    // on Age the same picker reads the nine views: the median-age spectrum
    // lands, the aged band shares beside it (a65/a2034 as menu lanes
    // until their fold 2026-10-31, the 2026-11-13 band set replacing
    // 20-34 with 18-34 and adding 0-18, 55+ and 85+)
    // (and the ones the election's lanes carry)
    if (S.index === LENS_AGE && ageViews(m).length > 1) out.push(lgMenu("agev", ageViews(m).map((k) => [k, AGE_NAME[k]]), S.ageMode, "Age view"));
    // on Education the same picker now reads the three schooling views:
    // the university share lands, the two highest-school-year reads
    // beside it ("Year 12 or less" split into "Year 12" and "Year 10
    // or less" on 2026-11-11). The picker
    // appears only between reads the frame actually printed: the
    // statistics-era frames carry the qualification read alone
    {
      const eduOpts = EDU_MODES.filter((k) => !m.hasLane || m.hasLane[k] !== false);
      if (S.index === LENS_EDU && eduOpts.length > 1) out.push(lgMenu("eduv", eduOpts.map((k) => [k, EDU_NAME[k]]), S.eduMode, "Education view"));
    }
    // on Family composition the same picker reads the three views:
    // Children under 15 lands, One-parent families and More than two
    // children beside it (a frame whose census era has no children-
    // ever-born table drops More than two children)
    {
      const famOpts = FAMC_MODES.filter((k) => !m.hasLane || m.hasLane[k] !== false);
      if (S.index === LENS_FAM && famOpts.length > 1) out.push(lgMenu("famv", famOpts.map((k) => [k, FAMC_NAME[k]]), S.famMode, "Family view"));
    }
    // on Immigration the same picker reads the four views: the language
    // share lands, Born overseas, Non-citizens and Ancestry beside it
    // (Ancestry appears only where the frame's census print carries the
    // ancestry table; the shares gate on the printed can-share lane)
    {
      const immOpts = cenSort("imm", IMM_MODES).filter((k) => k === "anc" ? !!(m.ancKeys && m.ancKeys.length) : !m.hasLane || m.hasLane[k] !== false);
      if (S.index === LENS_IMM && immOpts.length > 1) out.push(lgMenu("immv", immOpts.map((k) => [k, IMM_NAME[k]]), S.immMode, "Immigration view"));
    }
    // on Born overseas a second picker reads a birthplace country per year
    // (the year's own census-edition menu; the informal lens's own
    // measure-switcher idiom) — under the Immigration fold the option
    // stays, riding the immigration read
    if ((S.index === "fborn" || S.index === LENS_IMM && S.immMode === "fborn") && m.cobKeys && m.cobKeys.length) out.push(lgMenu("cob", [["", "All overseas-born"], ...m.cobKeys.map((k) => [k, `Born in ${COB_BORN[k]}`])], S.cob, "Birthplace country"));
    // the Religion and Housing-tenure lenses' own option pickers
    // (No religion and owned-with-mortgage are the landing views)
    if (S.index === LENS_REL && m.relKeys && m.relKeys.length) out.push(lgMenu("rel", cenSort("rel", m.relKeys).map((k) => [k, REL_NAME[k]]), S.rel, "Religion"));
    if (S.index === LENS_TEN && m.tenKeys && m.tenKeys.length) out.push(lgMenu("ten", m.tenKeys.map((k) => [k, TEN_NAME[k]]), S.ten, "Housing tenure"));
    // the Ancestry picker rides along when its folded-home read is picked
    if ((S.index === LENS_ANC || S.index === LENS_IMM && S.immMode === "anc") && m.ancKeys && m.ancKeys.length) out.push(lgMenu("anc", m.ancKeys.map((k) => [k, ANC_NAME[k]]), S.anc, "Ancestry"));
    // the Occupation classes picker (2021-census-era frames alone publish occKeys)
    if (S.index === LENS_OCC && m.occKeys && m.occKeys.length) out.push(lgMenu("occ", cenSort("occ", m.occKeys).map((k) => [k, OCC_NAME[k]]), S.occ, "Occupation"));
    // the Industry divisions picker (every frame with a print era's
    // industry table — the GCP-era nineteen or the '93 seventeen)
    if (S.index === LENS_IND && m.indKeys && m.indKeys.length) out.push(lgMenu("ind", cenSort("ind", m.indKeys).map((k) => [k, IND_NAME[k]]), S.ind, "Industry"));
    // the Marital status lens's own option picker (Married lands)
    if (S.index === LENS_MAR && m.marKeys && m.marKeys.length) out.push(lgMenu("mar", cenSort("mar", m.marKeys).map((k) => [k, MAR_NAME[k]]), S.mar, "Marital status"));
  }
  return out;
}
function basisHTML() {
  // (the Dawn page's tabs, House and Senate each their own: app-9c-dawn-senate.js)
  const dm = dawnOn(), sen = !dm && S.view === "chamber" && S.house === "senate";
  const list = dm ? dmTabsFor(S.year, S.house).map(([id, label]) => ({ id, label })) : sen ? SEN_LENSES : yearLenses(S.year);
  const cur = sen ? S.senLens : S.lens === "senpref" && !dm ? "flow" : S.lens;
  const label = (l) => l.id === "informal" ? "Informality" : l.label;
  const current = list.find((l) => l.id === cur) || list[0];
  return `<div class="lg-t lg-basis lg-row"><span class="lg-label" id="base-label">Show</span><span class="lg-bmenu"><button type="button" class="st-sclab" data-basis-trigger aria-haspopup="menu" aria-expanded="false" aria-controls="base-menu" aria-label="Show: ${label(current)}">${label(current)} <svg width="8" height="6" viewBox="0 0 8 6" aria-hidden="true"><path d="M1 1l3 3.2L7 1" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg></button><span class="st-scm" id="base-menu" hidden role="menu" aria-labelledby="base-label">${list.map((l) => `<button type="button" data-base="${l.id}" data-base-house="${sen ? "senate" : "house"}" role="menuitemradio" aria-checked="${cur === l.id}" tabindex="-1">${label(l)}</button>`).join("")}</span></span></div>`;
}
function legendHTML(m) {
  const prev = isNowY(m.year) ? m.res.prev : prevYearOf(m.year) ?? (m.res && m.res.prev);
  const aus = m.areas.AUS;
  const boothsOn = boothsShown();
  const opt = (name, cur, list, off) => lgMenu(name, list, cur, name, off);
  const partyOpts = famEraOpts(m).map((f) => [f, famLeg(f)]);
  // the Draw switch leads the strip's close on the map view — its note right after
  const drawRow = S.view === "map" ? drawRowHTML(m) : "";
  // the chamber view chooses its chamber first
  let h = (S.view === "chamber" || (dawnOn() && dmHasUpper()) ? houseSwitchHTML() : "") + basisHTML();
  // (everything the lens adds — its settings and notes — gathers below into one block under Base)
  const subAt = h.length;
  switch (S.lens) {
    case "winner": {
      break;
    }
    case "tpp": {
      const sw = S.tppMode === "swing", pair = axisNow(m);
      h += `<div class="lg-t">Two-party preferred: <button type="button" class="flip" data-flip="tpp">${sw ? `swing since ${prev}` : "share"}<span>⇄</span></button></div>`;
      // as balloons or a surface, where One Nation stood widely, the two parties can be another two.
      // As seats the pairing has no say, so the row hangs greyed, the pick kept for the walk back
      if (!sw && S.view === "map" && axisFrame(m) != null) {
        const off = S.draw === "seats" ? `Seats counts Labor v ${coalW(0)} — the other contests paint as balloons or a surface` : "";
        h += `<div class="lg-t lg-contest"${off ? ` title="${off}"` : ""}>${opt("axis", pair, axisOpts(m), off)}<span>${pair === "AC" ? "counted" : "estimate"}</span></div>`;
      }
      if (pair !== "AC") break;
      if (boothsOn && sw) h += `<div class="lg-note"><span class="lg-hatch"></span>Place not used last time</div>`;
      break;
    }
    case "fp": {
      const ch = S.fpMode === "change";
      h += `<div class="lg-t">${opt("party", S.party, partyOpts)} first preferences: <button type="button" class="flip" data-flip="fp">${ch ? `change on ${prev}` : "share"}<span>⇄</span></button></div>`;

      h += `<div class="lg-note">Australia: ${ch ? sgn(aus.fpSw[S.party]) + " points" : f1(aus.fp[S.party]) + "%"}.</div>`;
      if (boothsOn && ch && m.res.booths && m.res.booths.prevFp) h += `<div class="lg-note"><span class="lg-hatch"></span>Place not used last time</div>`;
      break;
    }
    case "senate": {
      const gap = senGap(), none = svYear(m.year) == null;
      h += `<div class="lg-t">${opt("party", S.party, partyOpts)} <button type="button" class="flip" data-flip="sen">${gap ? "Senate less House" : "Senate share"}<span>⇄</span></button></div>`;

      if (none || gap || (boothsOn && svYear(m.year) === 2004)) h += `<div class="lg-note">${none ? "A state election: there was no Senate vote." : `${gap ? "Drawn where the party stood for the House." : ""}${boothsOn && svYear(m.year) === 2004 ? " The AEC published no 2004 Senate counts by polling place." : ""}`}</div>`;
      break;
    }
    case "flow": {
      // Labor's rival in the final: the Coalition, or One Nation where the year has such finals on file;
      // the groups whose preferences can be read are the other parties'
      const from = [["grn", "the Greens’"], S.vs === "onp" ? ["lnp", STATE_YEARS.has(m.year) ? "the Liberals’" : "the Coalition’s"] : ["onp", "One Nation’s"], ["ind", "independents’"], ["oth", "other candidates’"]];
      // the sentence on its own line, the contest and the source as options under it
      const matchup = hasVsOnp(m) ? lgMenu("vs", [["lnp", `Labor v ${STATE_YEARS.has(m.year) ? "the Liberals" : "the Coalition"}`], ["onp", "Labor v One Nation"]], S.vs, "Preference contest") : "", source = flowSrcBtn(m);
      h += `<div class="lg-t">Where ${opt("from", S.from, from)} preferences went</div>${matchup || source ? `<div class="lg-t lg-opts">${matchup}${source}</div>` : ""}`;

      const fe = m.res.flBasis === "modelled" ? flowErrOf(m, S.from) : null;
      if (fe) h += `<div class="lg-note">Modelled estimates — ${isQld() ? "Queensland" : "South Australia"} publishes no per-candidate splits. ${fe.seat ? `Nine in ten of the model’s per-seat estimates land within ${f0(fe.v)} points of a counted split.` : `Labor v One Nation splits are checked only in total, to within about ${f0(fe.v)} points, never seat by seat.`}</div>`;
      if (m.res.flOpv) h += `<div class="lg-note">Counted, not modelled — New South Wales re-counted every ballot paper. Preferences there are optional, so a ballot can exhaust before the final two; a share reads the ballots that reached them.</div>`;
      break;
    }
    case "senpref": {
      const none = spYear(m.year) == null, gvt = spGvtYear(m.year) != null;
      h += `<div class="lg-t">How ${opt("spfrom", S.spFrom, spDonorOpts())} Senate ${gvt ? "tickets put" : "voters ranked"} ${opt("sppair", S.spPair, SP_PAIR_OPTS)}</div>${flowSrcBtn(m) ? `<div class="lg-t lg-opts">${flowSrcBtn(m)}</div>` : ""}`;

      h += `<div class="lg-note">${spYear(m.year) == null ? "A state election has no Senate-ballot preference record here." : none ? "No Senate preference record before 2004 — group tickets are published from then, every ballot's own order only from 2016." : gvt ? `Lodged group voting tickets, ${m.year} — the order a party-box vote copied that year; how voters numbered their own papers is published only from 2016.` : STATE_YEARS.has(m.year) ? "Every formal upper-house ballot in New South Wales, by which of the two it numbered first; ballots numbering neither are set aside." : "Every formal Senate ballot, by which of the two it numbered first; ballots numbering neither are set aside."}</div><div class="lg-note"><span class="lg-hatch"></span>Fewer than ${SP_MIN} of these ballots name either</div>`;
      break;
    }
    case "informal": {
      const exh = infModeOf(m) === "exhaust";
      // the exhausted view is offered only where the count is optional-preferential —
      // like the census switcher, the same legend swaps measure under the lens
      const opts = m.res && m.res.flOpv ? lgMenu("infm", [["informal", "Informal"], ["exhaust", "Exhausted ballots"]], S.infMode, "Informal lens view") : "";
      h += `<div class="lg-t">${opts}${exh ? "ballots exhausting before the final two" : "Informal ballots"}</div>`;
      if (exh) h += `<div class="lg-note">Share of formal ballots that ran out of preferences — New South Wales votes optional-preferential, so a ballot leaves the count when its numbered candidates are gone. ${stNameCap(m.year)}: ${f1(aus.exhPct)}%.</div>`;
      else h += `<div class="lg-note">Australia: ${f1(aus.infPct)}%.</div>`;
      break;
    }
    case "cls":
      break;
    case "seifa": {
      // the census pickers come from the shared builder: the list bar lays
      // the same selects out too (this legend is hidden in the list view)
      for (const s of censusSelects(m)) h += `<div class="lg-t">${s}</div>`;
      if (isDemo()) {
        const early = m.year !== "now" && m.year < DEMO_FROM;
        // the Areas drawing keys off the pack's own per-lane extents (a
        // population-weighted 99.5th percentile rounded up), never the seats'
        // caps; a lane's little histogram is the SEATS' spread, so it stays out
        const arOn = drawOf(m) === "areas" && AR.packOf != null && AR.pack, arLane = arOn && areasLane();
        const arCap = arOn && arLane && arOn.caps[arLane];
        const [lo, hi] = arCap || demoRange();
        // an income lane can arrive by hash on a year whose store carries
        // none (income starts 2001); it reads as its own kind of early
        const noInc = isInc() && !hasInc(m);

        // the Australia's-line marker: pooled shares as ever; the Age
        // family's band-share views ride the ageCuts record (medians and
        // pool-computed national reads, never pooled here)
        const ausShare = isAge()
          ? (S.ageMode === "med" ? (m.ageCuts && m.ageCuts.medAge) : (aus.demo && demoAreaShare(aus.demo)))
          : (aus.demo && demoAreaShare(aus.demo));
        // the median lanes price their axes in dollars and years; every
        // other people lane reads percentages
        const demoTick = incMed() ? (v) => `${mny(v)}${v === hi ? "+" : ""}` : (ageMed() || arrMed()) ? (v) => `${Math.round(v)}${v === hi ? "+" : ""}` : (v) => `${v}%${v === hi ? "+" : ""}`;
        // the income lanes' note names their own cut in the census
        // year's dollars — the median spectrum reads the national
        // household line straight — then the same census-basis tail
        // (interpolated years name the blend, never one epoch)
        const incEpochBrk = `${m.demoInterp && m.incomeCuts && m.incomeCuts.sides ? " (census-year dollars)" : m.incomeCuts && m.incomeCuts.dollarsYear ? ` (${m.incomeCuts.dollarsYear} dollars)` : ""}`;
        // a frame without a national median record (the state frames'
        // GCP lanes today) shows the seats' medians only — the note says
        // why the places carry none
        const incMedNote = m.incomeCuts && m.incomeCuts.medWeekly == null ? "; this frame doesn't carry a national line or median-figure reads for individual places" : "";
        // the era print's own households-basis lane names it — only the
        // GCP-era lanes are adult shares
        const incHouse = m.incomeCuts && m.incomeCuts.basis === "households";
        const incNote = incMed()
          ? `Median weekly household income${incEpochBrk}${incMedNote}`
          : `${incHouse ? "Share of households" : "Share of adults in households"} earning ${S.incMode === "lo" ? incLoFrag(m) : incHiQFrag(m)}${incEpochBrk}`;
        // the Age family's per-view notes: the median names its band
        // interpolation, the views cutting the 15–19 band admit their
        // single-year estimate, and a frame without the band dicts says
        // why the band views are empty
        const AGE_NOTE = { med: "Median resident age, interpolated from census age bands", a0018: "Share of residents aged 18 or under (the 15–18 share of the 15–19 band)", a1824: "Share of residents aged 18 to 24 (the 18–19 share of the 15–19 band)", a1834: "Share of residents aged 18 to 34 (the 18–19 share of the 15–19 band)", a3554: "Share of residents aged 35 to 54", a55: "Share of residents aged 55 and over", a65: "Share of residents aged 65 and over", a75: "Share of residents aged 75 and over", a85: "Share of residents aged 85 and over" };
        const ageMedNote = m.ageCuts == null && S.ageMode !== "a65" ? "; this frame doesn't carry the census age bands this view needs" : "";
        const ageNote = AGE_NOTE[S.ageMode] + (ageMedNote || "");
        // the 2026-10-31 lane notes: each carries its basis the way the
        // older lanes do (the older lanes' honest phrasing is part of
        // the lane-set's contract now)
        const PT_SINGLE = "Share of employed people whose ONE listed method of travel to work was train, bus, or ferry+tram — the 1991 census's journey-to-work print keeps a single method per worker (no multi-method legs before the 1996 edition)";
        const NOTE_ARC = {
          pt: "Share of employed people who travelled to work by train, bus, tram, or ferry — any one or more of those legs",
          noncit: "Share of residents not listed as Australian citizens (the census doesn't break out a not-stated share separately here: they're inside the complement)",
          bigfam: "Share of women aged 15+ who have had more than two children",
          hl: "Share of residents counted homeless in the ABS's census estimate, measured per SA2 statistical area (coarser than the other census measures)",
          // the Immigration arc's three reads (2026-11-12): each names
          // its own stated-arrival or other-language basis
          arr10: "Share of overseas-born residents who stated a year of arrival who arrived in the census's own final ten years",
          engpoor: "Share of residents who speak a language other than English who answer that they speak English not well or not at all (proficiency-not-stated sits beside neither reading)",
          arrmed: "Median year of arrival in Australia of overseas-born residents who stated one, interpolated from the census print's own arrival bands (an era whose first band sits open, like the '06 prints, never reads one down to the year)",
        };
        const ptNote = m.demoInterp && m.demoInterp.c0 === 1991 ? PT_SINGLE : NOTE_ARC.pt;
        const headNote = isInc() ? incNote
          : isAge() ? ageNote
          : isEdu() ? EDU_NOTE[S.eduMode]
          : isFam() ? FAMC_NOTE[S.famMode]
          : isCob() ? `Share of residents born in ${COB_NAME[S.cob]}`
          : isRel() ? `Share of residents who ${RELISMS[S.rel]}`
          : isTen() ? `Share of dwellings that ${TENESMS[S.ten]}`
          : isAnc() ? `Share of residents who ${ANCISMS[S.anc]} (people could name up to two ancestries, so the options don't add up to a whole)`
          : isOcc() ? `Share of workers who ${OCCISMS[S.occ]} (the seven classes aren't exhaustive — technicians, service, clerical, and sales workers sit in no class — so the options don't add up to a whole)`
          : isMar() ? `Share of people aged 15+ who ${MARISMS[S.mar]} (registered marital status; those who never stated one sit outside the share)`
          : isImm() ? NOTE_ARC[S.immMode] || `Share of ${censusWho(m).phrase}`
          : S.index === "pt" ? ptNote
          : NOTE_ARC[S.index] || `Share of ${censusWho(m).phrase}`;
        // (the census or pair this measure is read from: demoFrom)
        const [cA, cB] = demoFrom(m);
        const basisTail = cB ? `interpolated between the ${cA} and ${cB} censuses to election day${m.demoBasis === "venue" ? `, of the census areas ${boothsOn ? "the places stand" : "the polling places stand"} in` : `, where each ${boothsOn ? "place’s" : "seat’s"} voters live`}.` : `${cA} census, ${m.demoBasis === "venue" ? `of the census areas ${boothsOn ? "the places stand" : "the polling places stand"} in` : m.demoBasis === "sa1" ? `of the SA1 census area${boothsOn ? " each polling place stands in" : "s that make up each district"}` : `where each ${boothsOn ? "place’s" : "seat’s"} voters live`}.`;
        // the Areas drawing names its own ground: the census's areas as counted
        const arTail = arOn ? `${areasVintage(m)} census, as counted in each of the census’s own areas${m.demoInterp && m.demoInterp.nearestSide === areasVintage(m) ? " (this frame’s figures blend two censuses — the areas paint the nearest single one)" : ""}.` : null;
        h += `<div class="lg-note">${early ? "Census people figures start at the 1993 election: 1993, 1996 and 1998 read blended census shares over the two censuses that bracket each election; 2001 reads its own census; 2004 to 2019 blend between the two censuses that bracket them; 2022 reads the 2021 census." : noInc ? "Income figures follow the era prints — the 1991 household share (weekly-equivalent) on the 1993 and 1996 elections, 2001 onward per-adult (the 1996 census prints no household-income table at all): 2001 to 2013 read the census areas the polling places stand in, from 2016 they follow the voters." : `${headNote}${headNote.endsWith(")") || headNote.endsWith('"') || headNote.endsWith(".") ? " " : ", "}${arOn ? arTail : basisTail}${aus.demo && ausShare != null ? ` ${m.demoBasis === "sa1" ? stNameCap(m.year) : "Nationwide"}: ${incMed() ? mny(ausShare) : ageMed() || arrMed() ? Math.round(ausShare) : `${f1(ausShare)}%`}.` : ""}`}</div>`;
        break;
      }
      const arSf = drawOf(m) === "areas" && AR.packOf != null && AR.pack;
      h += arSf ? `<div class="lg-note">Each census area with the ABS’s own national decile for its SA1, as published with the ${areasVintage(m)} census — the areas ranked into tenths across Australia, not this sheet’s seats into tenths of themselves.</div>`
        : boothsOn ? `<div class="lg-note">Places scored ${seifaBasis(m) === "voters" ? "where each place’s voters live" : "on the census areas they stand in"}.</div>` : `<div class="lg-note">Seats ranked into tenths of the ${m.divs.length}.</div>`;
      break;
    }
  }
  { const sub = h.slice(subAt); h = h.slice(0, subAt) + (sub ? `<div class="lg-sub">${sub}</div>` : ""); }
  // the two filters, State and Seat type, in every view (map, chamber, list) — on a
  // phone, with the map's Draw and Jump to, as one tidy grid of menus instead
  const tight = panelMQ.matches && (!dawnOn() || (FS.on && !FS.leaving)); // (Dawn's page deals out chips; its full screen keeps the menus)
  h += tight ? compactPanelHTML(m) : filterHTML(m);
  // in the chamber, a year with a seating plan can show the members where they sit or sorted by the lens
  if (S.view === "chamber" && m.seating) {
    const md = seatMode(m);
    const by = { winner: "winning share", tpp: S.tppMode === "swing" ? "swing" : "two-party share", fp: "primary vote", flow: "preference flow", informal: "informal vote", cls: "seat type", seifa: "census measure" }[S.lens];
    h += `<div class="lg-seat" role="group" aria-label="How the chamber is arranged"><button type="button" data-seat="plan" aria-pressed="${md === "plan"}">As seated</button><button type="button" data-seat="sort" aria-pressed="${md === "sort"}">Sorted</button><span>${md === "plan" ? `From the ${dawnOn() ? dmPlanOf(m) : `Parliament’s seating plan of ${m.seating.plan}`}${m.seating.note ? `, ${dawnOn() ? m.seating.note.split(/ — |; /)[0] : m.seating.note}` : ""}.` : `By ${by}, each side from the Speaker’s end.`}</span></div>`;
  }
  if (S.view !== "map" && boothsOn && drawOf(m) !== "balloons") h += `<div class="lg-shapes"><span><i></i>Polling place</span><span><i class="sq"></i>Early voting</span><span>Size: votes</span></div>`;
  if (S.view === "map") {
    if (!tight) h += jumpHTML() + drawRow;
    // the note on the picture follows the row that picks the picture (user
    // call 2026-11-08: no note floats above Draw); the hint the strip's close
    // (each of the draw's notes is marked lg-dn: the wide strip stands them in Draw's column)
    h += drawNoteHTML(m).replace(/<div class="lg-(note|bal|undrawn)\b/g, '<div class="lg-dn lg-$1');
    // the flow lens's "final two weren't…" key is a bottom-of-panel line too (user call)
    if (S.lens === "flow") h += `<div class="lg-note"><span class="lg-hatch"></span>Final two weren’t Labor and ${vsW()}</div>`;
    // the zoom hint rides the strip too, off the stage's top-left overlay with
    // the cities — re-rendered fresh every write, and updateHint fills it by id
    // (its line ends with the search field on a laptop, right-aligned: placeSearch)
    // the polling-places key lives in that very slot: once the picture holds
    // polling places, the circles/squares caption stands where the hint did —
    // in the foot line with the search field, not a rule lower in the label
    // column's indent (user call, 2026-11-10: "same position as the first
    // text, not a different position"; the hint stands down for it in
    // updateHint, the two are alternatives by construction)
    const pollKey = boothsOn && drawOf(m) !== "balloons" && (drawOf(m) === "seats" || selDiv() != null || T.k >= K_ALL);
    h += `<div class="lg-foot"><div class="lg-hint mp-hint" id="hint"></div>${pollKey ? `<div class="lg-shapes"><span><i></i>Polling place</span><span><i class="sq"></i>Early voting</span><span>Size: votes</span></div>` : ""}</div>`;
  }

  return h;
}

/* =============================== the timeline =============================== */
let SUM = null;
let tlCtx = null; // shared canvas context for measuring stop-label widths
/* one dated rung for the selected jurisdiction alone, in the top rail's old
   spot (rows declared federal, Vic, NSW, SA, Qld, WA — the rowIx order); each
   stop at its date on the one scale */
function renderTimeline() {
  const el = $("#time"); if (!el) return;
  const W = el.clientWidth || 600, H = el.clientHeight || 54, m = M();
  // the rail's left anchor is the years list's own head – 2004 when the span
  // opened there, 2001 now: a year before the literal anchor used to render
  // off the left edge with a NaN-ish hit rect (the 2001 stop the first day)
  const FED0 = YEAR_X[YEARS_FED[0]] ?? YEARS_FED[0];
  const X = (y) => 22 + ((xOfYear(y) - FED0) / (YEAR_X.now - FED0)) * (W - 44);
  const NX = (nx) => 22 + ((nx - FED0) / (YEAR_X.now - FED0)) * (W - 44);
  // a state row's cursor: its own previous elections (2018/2019 before the frames
  // open, 2022 on the SA row is sa22, not the federal 2022), then the frames' spots
  const STATE_ROW_PREV_X = { sa: SA_PREV_X, nsw: NSW_PREV_X, vic: VIC_PREV_X, qld: QLD_PREV_X, wa: WA_PREV_X, nt: NT_PREV_X, tas: TAS_PREV_X, act: ACT_PREV_X };
  const stGx = (st) => (ry) => NX(STATE_ROW_PREV_X[st][ry] ?? YEAR_X[st + String(ry).slice(2)] ?? ry);
  const short = W < 560, cur = S.year;
  /* only the selected jurisdiction's rung draws at a time, so the rows all
     collapse onto the one band — the position the top (federal) rail sat in:
     the rail a shade under the strip's middle, its labels tucked under it */
  const TOP = 2, BASE = H - 23;
  const rows = [
    { ys: YEARS_FED, base: BASE, top: TOP },
    { ys: YEARS_VIC, base: BASE, top: TOP, gx: stGx("vic") },
    { ys: YEARS_NSW, base: BASE, top: TOP, gx: stGx("nsw") },
    { ys: YEARS_SA, base: BASE, top: TOP, gx: stGx("sa") },
    { ys: YEARS_QLD, base: BASE, top: TOP, gx: stGx("qld") },
    { ys: YEARS_WA, base: BASE, top: TOP, gx: stGx("wa") },
    { ys: YEARS_NT, base: BASE, top: TOP, gx: stGx("nt") },
    { ys: YEARS_TAS, base: BASE, top: TOP, gx: stGx("tas") },
    { ys: YEARS_ACT, base: BASE, top: TOP, gx: stGx("act") },
  ];
  const rowIx = (y) => (VIC_YEARS.has(y) ? 1 : NSW_YEARS.has(y) ? 2 : SA_YEARS.has(y) ? 3 : QLD_YEARS.has(y) ? 4 : WA_YEARS.has(y) ? 5 : NT_YEARS.has(y) ? 6 : TAS_YEARS.has(y) ? 7 : ACT_YEARS.has(y) ? 8 : 0);
  // a rung belongs to the selected election alone — the rest of the timeline steps aside
  const activeIx = rowIx(m ? m.year : cur);
  const sd = m ? selDiv() : null;
  let g = "";
  for (const r of rows.filter((_, i) => i === activeIx)) g += `<line x1="0" x2="${W}" y1="${r.base}" y2="${r.base}" stroke="var(--line)"/>`;
  // the glyph above a stop: the House's make-up, or the chosen seat's two-party line
  if (sd != null && m) {
    const d = m.divs[sd], hh = d.h, row = rows[rowIx(m.year)];
    const gx = row.gx || X;
    const vs = hh.map((r) => r[1]).filter((v) => v != null);
    let lo = Math.min(...vs, 50) - 3, hi = Math.max(...vs, 50) + 3;
    if (hi - lo < 16) { const c = (lo + hi) / 2; lo = c - 8; hi = c + 8; }
    const yv = (v) => row.base - 6 - ((clamp(v, lo, hi) - lo) / (hi - lo)) * (row.base - 8 - row.top);
    const pl = hh.filter((r) => r[1] != null && !r[4]).map((r) => `${gx(r[0]).toFixed(1)},${yv(r[1]).toFixed(1)}`).join(" ");
    g += `<line x1="0" x2="${W}" y1="${yv(50)}" y2="${yv(50)}" stroke="var(--line)" stroke-dasharray="2 3"/><polyline points="${pl}" fill="none" stroke="var(--ink-faint)" stroke-width="1.4"/>`;
    for (const r of hh) {
      const cy = r[1] != null ? yv(r[1]) : yv(50);
      // a by-election stop glues to its frame's "now" stop, on its own row
      g += `<circle cx="${r[4] ? X(isNowY(cur) ? cur : "now") : gx(r[0])}" cy="${cy}" r="${(r[4] ? (isNowY(cur) ? cur : "now") : r[0]) === cur ? 5 : 3.6}" fill="var(--m-${FAM(r[2])})" stroke="var(--bg)" stroke-width="1.5"><title>${r[4] ? "By-election" : r[0]}: ${ds(r[3])} (${esc(partyName(r[2]))})${r[1] != null ? `, Labor two-party ${f1(r[1])}` : ""}</title></circle>`;
    }
    if (isNowY(cur) && !hh.some((r) => r[4])) { const last = hh[hh.length - 1]; if (last) g += `<circle cx="${X(cur)}" cy="${last[1] != null ? yv(last[1]) : yv(50)}" r="5" fill="var(--m-${holdFam(m.divs[sd].hold)})" stroke="var(--bg)" stroke-width="1.5"/>`; }
  } else if (SUM) {
    // in the Senate's chamber each stop reads that election's upper house
    const sen = senOn();
    const st = sen ? (S.ssel.level !== "aus" ? S.ssel.st : "AUS") : S.sel.level === "state" ? S.sel.st : "AUS";
    // as the rail and the labels do, the bars draw on the selected election's row alone
    for (const r of rows.filter((_, i) => i === activeIx)) {
      // as wide as the row's closest two stops allow (2025 and Now sit close on a phone)
      const xs = r.ys.map(X), bw = Math.min(30, ...xs.slice(1).map((x, j) => x - xs[j] - 4));
      for (const y of r.ys) {
        // (a state election's House from the facts stamped into the script: summary.json is federal)
        const s = sen ? SENY[y] && senCounts(SENY[y], (d) => st === "AUS" || d.st === st) : SUM.seats[y] ? SUM.seats[y][st] : st !== "NSW" && META_FACTS.mix && META_FACTS.mix[y]; if (!s) continue;
        const tot = sum(Object.values(s)), x = X(y) - bw / 2;
        let acc = 0;
        // the make-up bar hugs its own row's line: the SA row's read sits with
        // the state's stops, not midway to the federal labels
        for (const f of ["alp", "grn", "ind", "oth", "onp", "lnp"]) { const n = s[f] || 0; if (!n) continue; const w = (bw * n) / tot; g += `<rect x="${(x + acc).toFixed(2)}" y="${r.base - 10}" width="${Math.max(0.6, w - 0.6).toFixed(2)}" height="8" fill="var(--m-${f})" opacity="${y === cur ? 1 : 0.62}"/>`; acc += w; }
      }
    }
  }
  /* the stops' labels sit on their row; a pair whose boxes touch nudge apart a
     little (2025 and Now on a phone), never far from the stop they name */
  if (!tlCtx) tlCtx = document.createElement("canvas").getContext("2d");
  tlCtx.font = `400 12px ${getComputedStyle(el).fontFamily}`;
  const tW = (s) => tlCtx.measureText(s).width;
  const tlStops = (ys) => ys.map((y) => ({ y, lab: isNowY(y) ? (short || y === "now" ? "Now" : yearLabel(y)) : short ? (typeof y === "number" ? "’" + String(y).slice(2) : "’" + String(y).slice(-2)) : yearLabel(y) }));
  const rowsOf = [
    { i: 0, items: tlStops(YEARS_FED) },
    { i: 1, items: tlStops(YEARS_VIC) },
    { i: 2, items: tlStops(YEARS_NSW) },
    { i: 3, items: tlStops(YEARS_SA) },
    { i: 4, items: tlStops(YEARS_QLD) },
    { i: 5, items: tlStops(YEARS_WA) },
    { i: 6, items: tlStops(YEARS_NT) },
    { i: 7, items: tlStops(YEARS_TAS) },
    { i: 8, items: tlStops(YEARS_ACT) },
  ];
  for (const R of rowsOf) {
    if (R.i !== activeIx) continue; // only the selected jurisdiction's rung shows
    const r = rows[R.i], labY = r.base + 15;
    const its = R.items.map((t) => ({ ...t, x: NX(xOfYear(t.y)), w: tW(t.lab), dx: 0, on: t.y === cur }));
    for (const t of its) { t.dx = -t.w / 2; }
    for (let k = 0; k < 4; k++) for (let i = 1; i < its.length; i++) {
      const a = its[i - 1], b = its[i], gap = b.x + b.dx - (a.x + a.dx + a.w);
      if (gap < 6) { const push = Math.min(6 - gap, 12), pa = Math.min(push / 2, 6), pb = Math.min(push - pa, 6); a.dx -= pa; b.dx += pb; }
    }
    // each state row named at its empty start, as a caption — never a stop
    if (R.i) {
      const x0 = its.length ? its[0].x - 24 : W;
      if (x0 > (short ? 30 : 110)) g += `<text class="yr row" x="0" y="${labY}" text-anchor="start">${short ? stOfYear(r.ys[0]) : stNameCap(r.ys[0])}</text>`;
    }
    for (const [i, t] of its.entries()) {
      const lx = t.x + t.dx + t.w / 2;
      // Split adjacent touch areas between their visible labels. Fixed-width
      // targets overlap on phones and let a later year intercept an earlier tap.
      const centre = (v) => v.x + v.dx + v.w / 2;
      const hitLeft = i ? Math.max(lx - 24, (centre(its[i - 1]) + lx) / 2) : lx - 24;
      const hitRight = i + 1 < its.length ? Math.min(lx + 24, (lx + centre(its[i + 1])) / 2) : lx + 24;
      // the one visible rung takes the whole strip's height as its touch window
      const hitTop = 0, hitBot = H;
      const uline = t.on ? `<line x1="${lx - t.w / 2}" x2="${lx + t.w / 2}" y1="${labY + 2}" y2="${labY + 2}" stroke="var(--ink)" stroke-width="2"/>` : "";
      g += `<g class="stop" data-year="${t.y}" style="cursor:pointer"><rect class="hit" x="${hitLeft}" y="${hitTop}" width="${hitRight - hitLeft}" height="${hitBot - hitTop}"/><line x1="${t.x}" x2="${t.x}" y1="${r.base - 3}" y2="${r.base + 3}" stroke="${t.on ? "var(--ink)" : "var(--ink-faint)"}"/><text class="yr${t.on ? " on" : ""}" x="${lx}" y="${labY}" text-anchor="middle">${esc(t.lab)}</text>${uline}</g>`;
    }
  }
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Federal elections ${YEARS[0]} to now, and Victorian, New South Wales, South Australian, Queensland, Western Australian, Tasmanian, ACT and Northern Territory state elections; choose one">${g}</svg>`;
  // the strips follow the frame and the selection
  renderJumpSel();
  if (FS.on) fsRail();
}

/* The page's two filters, one row each, the same in every view and every lens:
   State (the map's state selection: it frames the map on that state) and Seat
   type (the AEC's classes: the seats outside it dim wherever they're drawn).
   Each has its own "All"; on together they intersect, and the head's figures,
   the chambers and the list all read the same pair. A state election has one
   state and no seat types, so neither row shows there; an election before the
   AEC classed its seats has no Seat type row. On the Seat type lens the type
   chips carry the lens's colours, so the row is its key as well. */
function filterHTML(m) {
  if (!m || STATE_YEARS.has(m.year)) return "";
  const st = S.f.st || "", cls = S.f.cls || "";
  // (each label wears its bold twin, so a pressed chip never shoves its row along)
  const chip = (attr, v, on, label, sw) => `<button type="button" ${attr}="${v}" aria-pressed="${on}">${sw || ""}<span class="tw" data-t="${label}">${label}</span></button>`;
  const states = `<div class="lg-jump lg-filter lg-row" id="state-filters" role="group" aria-label="Filter by state or territory"><b>State/territory</b>${chip("data-state", "", !st, "All")}${CITIES.map(([, s2]) => chip("data-state", s2, st === s2, STATE_ABBR[s2] || s2)).join("")}</div>`;
  const kinds = CLS.map((c, k) => [c, k]).filter(([c]) => m.divs.some((d) => d.cls === c));
  const types = kinds.length && !dmDotMap() ? `<div class="lg-jump lg-filter lg-typefilter lg-row" id="type-filters" role="group" aria-label="Filter by seat type"><b>Seat type</b>${chip("data-cls", "", !cls, "All")}${kinds.map(([c, k]) => chip("data-cls", c, cls === c, esc(CLS_SHORT[c]), S.lens === "cls" ? `<i style="background:${css(TH.cls[k])}"></i>` : "")).join("")}</div>` : "";
  return states + types;
}
/* a phone's control panel: the chip rows (State, Seat type, the map's Draw and
   Jump to) become four menus in a two-by-two grid, their labels in columns —
   the same choices, a line each instead of a wrapping row each. The city names
   toggle rides the Jump to menu. */
const panelMQ = typeof matchMedia === "function" ? matchMedia("(max-width: 560px)") : { matches: false };
if (panelMQ.addEventListener) panelMQ.addEventListener("change", () => { if (M()) renderLegend(); });
function compactPanelHTML(m) {
  const pairs = [];
  if (!STATE_YEARS.has(m.year)) {
    pairs.push(["State/territory", lgMenu("fst", [["", "All"], ...CITIES.map(([, st]) => [st, STATE_ABBR[st] || st])], S.f.st || "", "Filter by state or territory")]);
    const kinds = CLS.filter((c) => m.divs.some((d) => d.cls === c));
    if (kinds.length && !dmDotMap()) pairs.push(["Seat type", lgMenu("fcls", [["", "All"], ...kinds.map((c) => [c, CLS_SHORT[c]])], S.f.cls || "", "Filter by seat type")]);
  }
  if (S.view === "map" && !dmDotMap()) {
    pairs.push(["Draw", lgMenu("draw", drawOpts(m).map(({ k, t, why }) => [k, t, !!why, why]), chartOn(m) ? "chart" : drawOf(m), "Draw the map as")]);
    const j = stOfYear(S.year);
    pairs.push(["Jump to", lgMenu("jump", [[null, "City"], ...CITIES.map(([n, st], k) => (!j || st === j ? [String(k), n] : null)).filter(Boolean), [null, "On the map"], ["water", S.waterOff ? "Show water" : "Hide water"], ["towns", S.townsOff ? "Show city names" : "Hide city names"]], "", "Go to a city")]);
  }
  return pairs.length ? `<div class="lg-cgrid">${pairs.map(([l, c]) => `<span class="lg-label">${l}</span><span class="lg-cg">${c}</span>`).join("")}</div>` : "";
}
/* the City-names switch, closing the Draw row: it changes what's drawn, so it
   sits with the drawings, and it looks like a switch, not like a chosen city
   (it wore the chosen-chip style at the Jump-to row's end — user call
   2026-11-10, design A). Its words never change, so flipping it moves nothing.
   The Water switch rides beside it (user call 2026-11-11: the inland lakes
   and the ocean paper itself off and on, as the cities' names are) */
function townsToggleHTML(on) {
  return `<button type="button" class="lg-jtoggle" data-towns role="switch" aria-checked="${on}"><span class="lg-sw" aria-hidden="true"></span>City names</button>`;
}
// the Water switch beside it (user call 2026-11-11: the inland lakes and the
// ocean paper itself off and on, as the cities' names are)
function waterToggleHTML(on) {
  return `<button type="button" class="lg-jtoggle" data-water role="switch" aria-checked="${on}"><span class="lg-sw" aria-hidden="true"></span>Water</button>`;
}
/* the map's Jump-to row: cities are jump targets, independent of the filters */
function jumpHTML() {
  if (dmDotMap()) return ""; // (the Dawn page's members as dots have no close-up to go to, nor another way to be drawn)
  const j = stOfYear(S.year);
  const cities = CITIES.map(([n, st], k) => !j || st === j ? `<button type="button" data-city="${k}">${n}</button>` : "").join("");
  return `<div class="lg-jump lg-row" id="cities" role="group" aria-label="Go to a city"><b>Jump to</b>${cities}</div>`;
}
/* the jump row leaves the strip only when a seat is chosen (or in another view), never
   for zoom. It once hid at 3 x HOME.k: the stage is the strip's remainder and HOME.k is
   the country's fit to that stage, so the row's going grew the stage, lowered HOME.k,
   crossed back under 3 x and brought the row back — the stage flipped 30px every frame
   while the zoom sat in that band (user report 2026-11-10: the map "jumps up and down
   aggressively" at one zoom). Holding its line instead would only leave a hole, and the
   cities stay good jump targets at any depth. Zooming never resizes the stage. */
function jumpRowVis(cit) {
  // (the Dawn page keeps its cities row up, over the map)
  if (cit) cit.hidden = !dawnOn() && (S.view !== "map" || selDiv() != null);
}
/* State filters and election links show their current selection. */
function renderJumpSel() {
  const cit = $("#cities");
  // the strip's jump row hides while a seat is chosen —
  // re-fixed here because renderLegend re-creates it on every render
  jumpRowVis(cit);
  $$("#state-filters [data-state]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.state === (S.f.st || ""))));
  $$("#type-filters [data-cls]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cls === (S.f.cls || ""))));
  renderFrames();
}

/* =============================== tooltip =============================== */
const tip = $("#tip");
document.body.appendChild(tip);
tip.style.position = "fixed";
function hideTip() { tip.hidden = true; }
function showTipAt(html, cx, cy) {
  tip.innerHTML = html; tip.hidden = false;
  const r = tip.getBoundingClientRect();
  let tx = cx + 14, ty = cy + 16;
  if (tx + r.width > innerWidth - 8) tx = cx - r.width - 14;
  if (ty + r.height > innerHeight - 8) ty = cy - r.height - 14;
  tip.style.transform = `translate(${Math.max(6, tx)}px, ${Math.max(6, ty)}px)`;
}
let tipAt = null, tipClient = null; // the pointer on the map's plane, for the surface's own reading of the spot, and on the screen
const tipRefresh = () => { if (S.hover && !tip.hidden && tipClient) showTipAt(tipFor(S.hover), tipClient[0], tipClient[1]); };
function tipFor(h) {
  if (h && h.kind === "sen") return SENM ? senTip(SENM, h.i) : "";
  if (h && h.kind === "sst") return SENM ? dmStateTip(h.st) : "";
  const m = M(); if (!h || !m) return "";
  if (h.mem != null) return dmMemTip(m, h.mem);
  if (h.kind === "div" && dmHcMap()) return dmHcTip(m, h.i);
  if (h.kind === "bal") return balloonTip(m, h.g);
  const goes = h.go ? `<div class="ts">Click to go out to the island</div>` : "";
  if (h.kind === "isl") return `<div class="tn">${esc(h.isl)}</div><div class="ts">In no seat at this election</div>${goes}`;
  if (h.kind === "div") {
    const d = m.divs[h.i];
    const v = divValue(m, h.i);
    const sp = h.i === m.speaker && !(dawnOn() && isHareClark(m)) ? " · Speaker" : ""; // (an electorate of several members isn't its Speaker's)
    const holder = d.hold;
    // on a surface the pointer reads the spot first; the seat's own figure follows
    const surf = drawOf(m) === "surface", here = surf && !h.isl && SF.m === m && SF.key === readingKey(m) && !(SF.none && SF.none[h.i]) ? SF.here : null;
    // on Areas the census's own area answers first, with its counted figure
    const arh = drawOf(m) === "areas" && AR.pack ? AR.here : null;
    const first = arh && arh.v != null
      ? `<div class="tv">This census area: ${esc(valueText(arh.v, "div", { m, d }))}</div><div class="ts">Census SA1 ${esc(arh.code)} · within ${esc(arh.sa2)}</div><div class="ts">A census area of ${int(arh.pop)} residents, as counted at the ${areasVintage(m)} census</div>`
      : surf ? (h.isl ? `<div class="tv">No surface drawn for this island; select a polling place for its result</div>` : here ? `<div class="tv">Nearby polling places: ${esc(here.fam ? `${tipFam(here.fam)} by ${f0(here.lead)}` : valueText(here.v, "div", { m, d }))}</div><div class="ts">${int(here.count)} contributing places · nearest ${f1(here.nearest)} km · smoothed estimate</div>` : `<div class="tv">No supported local estimate here</div>`) : "";
    return `<div class="tn">${ds(d.n)}<span>${h.isl ? esc(h.isl) + " · " : ""}${STATE_SHORT[d.st]}${sp}</span></div>${first}<div class="${here || first ? "ts" : "tv"}">${here || first ? "The whole seat: " : ""}${esc(valueText(v, "div", { m, d }))}</div><div class="ts">${ds(holder.n)}, ${esc(leaderName(holder))}${S.lens === "winner" ? ` · ${d.by ? "by-election" : "margin"} ${f1(d.margin)}` : ""}</div>${goes}`;
  }
  const b = m.booth, j = h.i, D = m.divs[b.d[j]];
  const ld = b.lead[j], lname = ld ? pairNames(ld, ld === D.A ? D.B : D.A)[0] : "";
  const nominal = Number.isNaN(b.x[j]) ? `<div class="ts">No fixed spot: placed nominally in its seat</div>` : "";
  return `<div class="tn">${ds(b.name[j])}<span>${ds(D.n)}</span></div><div class="tv">${esc(valueText(drawOf(m) === "seats" ? boothValue(m, j) : drawValue(m, j), "booth", { m, d: D }))}</div><div class="ts">${votesN(b.votes[j])}${ld ? ` · ${esc(lname)} ${f1(b.leadPct[j])}` : ""}</div>${nominal}`;
}

/* =============================== selection =============================== */
// the cls lens shelves itself rather than pinging back to winner when a state
// frame steps in: a federal frame that can hold it returns it, chip store and
// all — an explicit lens pick drops the shelf (2026-11-08)
let clsLensShelved = false;
function select(sel, opts = {}) {
  // a state-election frame already frames its one state: its "state" view is
  // the frame again, not a slice of it (a seat's way up read "Victoria ·
  // vic22" over the identical figure block the frame head carries)
  if (sel.level === "state" && STATE_YEARS.has(S.year)) sel = { level: "aus" };
  // the Dawn page's Senators have no seats: one chosen there opens on the Senate's vote in it, or (a council's election) in the House
  if (dawnOn() && S.house === "senate" && S.lens === "winner" && (sel.level === "div" || sel.level === "booth")) { const v = dmTabsFor(S.year, "senate").some(([id]) => id === "senate"); dmGo(v ? "senate" : "reps", v ? "senate" : "winner", () => select(sel, opts)); return; }
  const prevDiv = selDiv(), was = S.sel;
  S.sel = sel;
  if (dawnOn()) { dmTrace(was, sel); dmFollow(sel); }
  /* the State filter IS the map's state selection: a state arrived at any
     side (its chip, search, a seat's way up) turns it on, the whole frame
     again turns it off, and a seat chosen outside it lets it go. The Seat
     type filter rides on independently of the selection — the pair compounds */
  const sm = M();
  if (sm && !STATE_YEARS.has(sm.year)) {
    if (sel.level === "state") S.f.st = sel.st;
    else if (sel.level === "aus") S.f.st = null;
    else if (S.f.st && sel.st !== S.f.st) S.f.st = null;
  }
  if (!opts.keepTown) townPick = -1;
  reframe = null; // (a town's or city's flight sets its own again, after this)
  if (selDiv() !== prevDiv) quietSince = performance.now();
  S.hover = null; hideTip();
  if (opts.view && opts.view !== S.view) setView(opts.view, true);
  if (S.view === "map" && opts.fly !== false) fitSelection(opts.dur ?? 800);
  renderBack();
  renderStory(true);
  if (S.view === "list") renderList(true);
  renderFilterPill(); legendIfChanged(); updateHint(); renderTimeline(); writeURL();
  if (dawnOn() && opts.scroll !== false && sel.level !== "aus") dmHeadUp();
  schedule();
}
/* the way back from an island: to its seat on the mainland (or the country,
   for an island in no seat that year) */
const backBtn = document.createElement("button");
backBtn.type = "button"; backBtn.className = "mp-back"; backBtn.hidden = true;
$("#stage").appendChild(backBtn);
backBtn.addEventListener("click", () => { const q = islOf(M(), away), i = q ? q.seat : null; if (i != null) goDiv(i); else goAus(); });
function renderBack() {
  const m = M(), q = S.view === "map" ? islOf(m, away) : null;
  backBtn.hidden = !q;
  if (!q) return;
  const t = q.seat != null ? `Back to ${dn(m.divs[q.seat].n)}` : "Back to the mainland";
  if (backBtn.dataset.t !== t) { backBtn.dataset.t = t; backBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M7.5 2.5 4 6l3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>${esc(t)}`; }
}
const goAus = (o) => select({ level: "aus" }, o);
const goState = (st, o) => select({ level: "state", st }, o);
const goDiv = (i, o) => { const m = M(); select({ level: "div", st: m.divs[i].st, div: i }, o); };
const goBooth = (j, o) => { const m = M(); const i = m.booth.d[j]; select({ level: "booth", st: m.divs[i].st, div: i, booth: j }, o); };
function goUp() { const s = S.sel; if (s.level === "booth") goDiv(s.div); else if (s.level === "div") goState(s.st); else if (s.level === "state") goAus(); }

/* the pill over the map names the List view's own filters (who holds a seat,
   its margin, a column's range) once they're carried onto the map; the State
   and Seat type filters show on their own rows above the map instead */
function renderFilterPill() {
  const el = $("#filterpill"), m = M();
  const on = !!(S.f.win || S.f.margin || S.f.range);
  if (!on || S.view === "list" || !m) { el.hidden = true; return; }
  const n = m.divs.filter((d) => passes(m, d.i)).length;
  const w = filterWords(m, true);
  el.innerHTML = `<span>${S.f.range && S.f.range.unit === "booths" ? "Places" : `<b>${n}</b> ${plural(n, "seat")}`}: ${esc(w.join(" · "))}</span><button type="button" data-clear>Clear</button>`;
  el.hidden = false;
}
function filtersChanged() {
  renderLegend(); renderFilterPill(); renderStory(true); if (S.view === "list") renderList(); schedule(); paintMiniChamber(); writeURL();
}
function updateHint() {
  const el = $("#hint"); if (!el) return;
  // the polling-places key owns the slot while polling places are on the
  // picture (renderLegend's pollKey) — the hint itself stands down in it
  const keyGate = !!(M() && boothsShown() && drawOf(M()) !== "balloons" && (drawOf(M()) === "seats" || selDiv() != null || T.k >= K_ALL));
  el.style.display = keyGate ? "none" : "";
  const show = S.view === "map" && !dmDotMap() && !keyGate && selDiv() == null && (T.k < K_ALL || drawOf(M()) === "surface") && !!M();
  el.textContent = !show ? "" : drawOf(M()) === "balloons" ? "Balloons join where they’d overlap; zoom in to part them" : drawOf(M()) === "surface" ? "Hover to check local coverage, or choose a seat to see its polling places" : "Zoom in, or choose a seat, to see its polling places";
  el.style.opacity = show ? "1" : "0";
  // the row stays while a jump selection is live, so it can be toggled back off
  jumpRowVis($("#cities"));
  // the jump-back control lives wherever the default view no longer is
  const back = S.view === "map" && (S.sel.level !== "aus" || (dmDotMap() ? dmSenMap() && S.ssel.level !== "aus" : T.k > HOME.k * 1.001)) && !(dawnOn() && !FS.on && away), zb = $("#zback"); // (out at an island the Dawn page's one way back says where to)
  if (zb.hidden === back) { zb.hidden = !back; if (dawnOn() && M()) dmFurn = null; }
}

/* =============================== search =============================== */
let sugg = [], suggAt = -1;
function runSearch() {
  const m = M(), el = $("#sugg"), q = S.q.trim(), sen = senOn() || (dmSenMap() && !!SENM);
  if (S.view === "list") { el.hidden = true; renderList(); return; }
  if (!m || q.length < 2) { el.hidden = true; sugg = []; $("#q").setAttribute("aria-expanded", "false"); return; }
  const toks = norm(q).split(/\s+/).filter(Boolean);
  const scored = [];
  // (the towns ahead of the long run of polling places, which can fill the match cap)
  for (const list of sen ? [SENM.search ??= senSearchItems(SENM)] : [townSearchItems(m), m.search.items]) for (const it of list) {
    const h = it.h; let ok = true, score = it.rank * 10;
    for (const t of toks) { const p = h.indexOf(t); if (p < 0) { ok = false; break; } if (p === 0) score -= 4; else if (h[p - 1] === " ") score -= 2; }
    if (ok) scored.push([score, it]);
    if (scored.length > 4000) break;
  }
  scored.sort((a, b) => a[0] - b[0]);
  const groups = { state: [], sen: [], div: [], town: [], mp: [], cand: [], booth: [] };
  for (const [, it] of scored) { const g = groups[it.k]; if (g.length < (it.k === "booth" || it.k === "sen" ? 6 : 4)) g.push(it); }
  const order = ["state", "sen", "div", "town", "mp", "cand", "booth"];
  sugg = order.flatMap((k) => groups[k]);
  suggAt = sugg.length ? 0 : -1;
  const lc = sen && SENM.lc && dawnOn();
  const label = { state: "States and territories", sen: lc ? "Members" : "Senators", div: "Seats", town: "Towns and cities", mp: isNowY(S.year) ? "Members" : "Members elected", cand: "Candidates", booth: "Polling places" };
  let html = "", n = 0;
  for (const k of order) {
    if (!groups[k].length) continue;
    html += `<div class="g">${label[k]}</div>`;
    for (const it of groups[k]) {
      const color = it.k === "booth" ? colCss(m.boothCol[it.j]) : it.k === "state" ? "var(--line)" : it.k === "town" ? "var(--ink)" : it.k === "sen" ? colCss(SENM.divCol[it.i]) : colCss(m.divCol[it.i]);
      const sub = it.k === "town" ? townSub(m, it) : it.s;
      html += `<button type="button" role="option" data-n="${n}" aria-selected="${n === suggAt}"><i class="sw${it.k === "town" ? " sw-town" : ""}" style="background:${color}"></i><span class="t">${ds(it.t)}</span><span class="s">${ds(sub)}</span></button>`;
      n++;
    }
  }
  el.innerHTML = html || `<div class="none">${lc ? "No member" : sen ? "No senator or state" : "No seat, town, member, or place"} matches “${esc(q)}”.</div>`;
  el.hidden = false; $("#q").setAttribute("aria-expanded", "true");
}
function chooseSugg(k) {
  const it = sugg[k]; if (!it) return;
  $("#sugg").hidden = true; $("#q").value = ""; S.q = ""; $("#q").blur();
  if (senOn()) { selectSen(it.k === "state" ? { level: "state", st: it.st } : { level: "sen", st: SENM.divs[it.i].st, i: it.i }); return; }
  const view = (it.k === "booth" || it.k === "town") && S.view === "chamber" ? "map" : undefined;
  if (it.k === "town") flyToTown(it.ti, { view });
  else if (it.k === "state") goState(it.st, { view });
  else if (it.k === "div" || it.k === "mp" || it.k === "cand") goDiv(it.i, { view });
  else goBooth(it.j, { view });
}

/* =============================== views, lenses, years =============================== */
/* chrome can leave a composited element's layer painted over the page's
   bottom band once the element has scrolled out of the window — the tide
   art then carries a stale slice of the page. First seen as the stage and
   mini-chamber canvases mis-compositing a few rows (the original fix below);
   the DESKTOP case is grosser: the whole story column (.mp-story, metres
   tall and fully off-window at the band) paints a stale slice across the
   band's full width. Killing any one canvas doesn't clear it, clipping
   does, and visibility:hidden on the column clears it with no reflow. Here
   at the band zero story children are inside the viewport, so hiding the
   whole column the moment none of it is on window costs the user nothing —
   the rAF scroll listener and resize() put it back the instant any part
   re-enters. The stage canvas is hidden only when ALL of it is off the window
   (matching the story column's own full-cull rule) — at page load the stage
   partially overlaps the viewport, and culling it then would blank the hero
   map. The mini-chamber at a ±half-viewport margin, and the list view
   hides the stage canvas outright. visibility, not display, everywhere so
   nothing reflows */
function updateCanvasVis() {
  const vh = window.innerHeight;
  const story = $("#story");
  if (story) {
    const r = story.getBoundingClientRect();
    story.style.visibility = r.bottom <= 0 || r.top >= vh ? "hidden" : "";
  }
  const stage = canvas.parentElement.getBoundingClientRect();
  canvas.style.visibility =
    S.view === "list" || (CH.el && !CH.el.hidden) || stage.bottom <= 0 || stage.top >= vh ? "hidden" : "visible";
  if (miniCh.canvas) {
    const r = miniCh.canvas.getBoundingClientRect();
    miniCh.canvas.style.visibility = r.bottom < -vh * 0.5 || r.top > vh * 1.5 ? "hidden" : "";
  }
}
function setView(v, quiet) {
  if (v === S.view) return;
  if (dawnOn() && v === "chamber" && dmNeeds(S.year, S.house, S.lens, v).length) { dmToRoom(quiet); return; } // (the room first)
  const prev = S.view;
  // the Senate has no map: into or out of its chamber the view changes without the morph
  const senate = S.house === "senate" && (prev === "chamber" || v === "chamber"), stood = dawnOn() && v === "chamber" ? dmMapWas() : null, dots = stood && dmDotMap() ? stood : null;
  S.view = v;
  townHits.length = 0; townHiIdx = -1;
  // (a built contest is the map's alone: the chamber and the list go back to the counted figures, colours too)
  if (S.axis !== "AC" && S.lens === "tpp" && S.draw !== "seats") recolor(false);
  $$(".mp-views .rd-tab").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.view === v)));
  if (senate) { renderLenses(); if (v === "chamber" && !dawnOn()) needSenateFloor(); }
  // the count word follows the view (divisions / seats / members), so the
  // eyebrow re-words on every swap even when the election stays the same
  $("#mp-meta").textContent = metaLine();
  holdEyebrow();
  const list = v === "list";
  $("#list").hidden = !list;
  $("#view").classList.toggle("v-list", list);
  $("#view").classList.toggle("v-chamber", v === "chamber");
  for (const id of ["#state-filters", "#cities", "#hint"]) { const e = $(id); if (e) e.hidden = v !== "map"; }
  // the zoom plate stays up in the chamber, for its full-screen button alone
  $("#zoomer").hidden = list; $("#zoomer").dataset.view = v;
  if (FS.on) fsView();
  updateCanvasVis();
  canvas.classList.toggle("grab", v === "map");
  updateTouch();
  hideTip(); S.hover = null;
  if (list) { $("#sugg").hidden = true; renderList(); }
  else {
    if (!senate && !dots && !(dawnOn() && dmDotMap()) && ((prev === "map" && v === "chamber") || (prev === "chamber" && v === "map"))) morph = reduceMotion ? null : { t0: performance.now(), dur: 1000, to: v, was: stood && stood.was, F: dawnOn() && v === "map" && chMain ? chMain.F : null };
    // the map always opens at its fit — the transform persists across views,
    // and an unfitted one lands on the country's north-west corner
    if (v === "map" && prev !== "map") fitSelection(0);
    // (on Dawn a map of members and their chamber trade places member by member)
    if (dots) dmFlight("chamber", dots); else if (dawnOn() && prev === "chamber" && dmDotMap()) dmFlight("map");
    // (a phone's key lies on the map: it comes in once the room has gone from under it)
    if (dawnOn() && prev === "chamber" && !reduceMotion && !FS.on && (dmNarrow() || dmShort())) $("#dm-key").animate([{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }], 900);
  }
  renderLegend(); renderFilterPill(); updateHint(); renderBack(); writeURL();
  if (!quiet) renderStory(true);
  schedule();
}
// the previous election's ballot rankings, still to come: only where it has any (2004's
// previous, 2001, has none — waiting on it sent the Senate and Preferences lenses round for ever)
const spPrevOwed = (y) => { const p = prevYearOf(spYear(y)); return p != null && spYear(p) != null && !SPD[spYear(p)]; };
function setLens(id) {
  if (dawnOn()) { dmGo(id === "senate" || id === "senpref" ? "senate" : id === "winner" ? S.house : "reps", id); return; }
  if (S.lens === id) return;
  // the Preferences tab, clicked while it reads the Senate's ballots, stays where it is
  if (id === "flow" && S.lens === "senpref" && !lensFlip) return;
  if (FED_LENS.has(id) && STATE_YEARS.has(S.year) && !(id === "senpref" && SEN_PREF_STATE_FRAMES.has(S.year))) return;
  // the Senate's head-figure decks in pairs, vote primaries, ballot trip and
  // the chamber for its seats — for the Senate lens, and for the Preferences
  // tab's Senate-ballot reading on a federal frame (user call 2026-11-10)
  if ((id === "senate" || id === "senpref") && svYear(S.year) != null && (!SV[svYear(S.year)] || (prevYearOf(svYear(S.year)) != null && !SV[prevYearOf(svYear(S.year))]) || !SENY[S.year] || (prevYearOf(S.year) != null && !SENY[prevYearOf(S.year)]) || (spYear(S.year) != null && (!SPD[spYear(S.year)] || spPrevOwed(S.year))) || (SI_YEARS.has(svYear(S.year)) && !SI[svYear(S.year)]))) {
    const spot = takeSpot();
    showLoading(true);
    Promise.all([loadSenateDeck(S.year), loadSenatePrefsPair(S.year), loadSenatePair(S.year), loadSenateFloor()]).then(() => { showLoading(false); walkSpot = spot && { ...spot, at: performance.now() }; setLens(id); })
      .catch(() => showLoading(true, "The Senate’s votes didn’t load. Try again."));
    return;
  }
  // ... and the Senate's ballot rankings themselves where no federal decks go
  // (about 300KB a year, gzipped — New South Wales's upper-house years too)
  if (id === "senpref" && spYear(S.year) != null && (!SPD[spYear(S.year)] || spPrevOwed(S.year))) {
    const spot = takeSpot();
    showLoading(true);
    loadSenatePrefsPair(S.year).then(() => { showLoading(false); walkSpot = spot && { ...spot, at: performance.now() }; setLens(id); })
      .catch(() => showLoading(true, "The Senate’s ballots didn’t load. Try again."));
    return;
  }
  const hold = walkHold(takeSpot());
  S.lens = id; S.sort = null; S.dist = null;
  clsLensShelved = false; // an explicit pick drops the cls lens's shelf
  // (the State and Seat type filters belong to no lens: they stay as they are)
  if (S.f.range && S.f.range.key === "lens") S.f.range = null;
  $$("#lenses .rd-tab").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.lens === id)));
  startChamberGlide();
  recolor(true); renderLegend(); renderStory(true); writeURL();
  if (S.view === "list") renderList(true);
  if (hold) hold.land();
}
function setSenLens(id) {
  if (S.senLens === id) return;
  const hold = walkHold(takeSpot());
  S.senLens = id;
  $$("#lenses .rd-tab").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.slens === id)));
  startChamberGlide(); recolor(true); renderLegend(); renderStory(true); writeURL();
  if (hold) hold.land();
}
/* the chamber view's chamber: the House or the Senate, both at the timeline's election; the two
   cross-fade, the chairs being different people */
let houseFade = null;
async function setHouse(h) {
  if (h === S.house) return;
  if (dawnOn()) return dmGo(h, dmAcross(h));
  const spot = takeSpot(), from = CM();
  // a state election has no Senate: the one sitting then is the last federal election's
  if (h === "senate" && !SEN_YEARS.includes(S.year)) await setYear(senYearFor(S.year));
  if (h === "senate" && (!senFloor || !SENY[S.year])) {
    showLoading(true);
    try { await Promise.all([loadSenateFloor(), loadSenate(S.year)]); } catch (e) { showLoading(true, "The Senate didn’t load. Try again."); return; }
    showLoading(false);
    loadSenates();
  }
  syncSenate();
  const hold = walkHold(spot);
  S.house = h; S.hover = null; hideTip();
  chAnim = null; chLast.clear();
  houseFade = from && !reduceMotion && S.view === "chamber" ? { from, t0: performance.now(), dur: 420 } : null;
  renderLenses(); renderLegend(); renderStory(true); renderTimeline(); writeURL();
  $("#mp-meta").textContent = metaLine(); holdEyebrow();
  if (hold) hold.land();
  schedule();
}
// the Senate's floor, fetched the first time its chamber is shown
function needSenateFloor() {
  if (senFloor && SENY[S.year]) return;
  showLoading(true);
  Promise.all([loadSenateFloor(), loadSenate(S.year)]).then(() => { syncSenate(); showLoading(false); renderLenses(); renderLegend(); renderStory(true); renderTimeline(); $("#mp-meta").textContent = metaLine(); holdEyebrow(); schedule(); loadSenates(); })
    .catch(() => showLoading(true, "The Senate didn’t load. Try again."));
}
function lensParamChanged() {
  const hold = walkHold(takeSpot());
  S.sort = null; if (S.f.range && S.f.range.key === "lens") S.f.range = null;
  startChamberGlide(); recolor(true); renderLegend(); renderStory(true); writeURL();
  if (S.view === "list") renderList(true);
  if (hold) hold.land();
}
/* the wait for an election's data: a ring, centred on the map; on the chamber, in the aisle
   between the Hansard desk and the back rows. Words only when the data fails */
function showLoading(on, msg) {
  const el = $("#loading");
  el.hidden = !on; el.classList.toggle("err", !!msg); el.textContent = msg || "";
  el.setAttribute("aria-label", msg ? "" : "Loading");
  // (over a map that's still good, the word goes once it's been read)
  if (dawnOn()) { clearTimeout(showLoading.t); el.toggleAttribute("role", false); if (msg) { el.setAttribute("role", "alert"); if (M() && M().divs) showLoading.t = setTimeout(() => showLoading(false), 7000); } }
  el.style.left = el.style.top = "";
  if (!on || msg || S.view !== "chamber" || dawnOn()) return;
  const r = $("#stage").getBoundingClientRect();
  if (!r.width) return;
  // (the states' floors are drawn from the start; the Senate's only once fetched)
  const geom = chamberGeom(STATE_YEARS.has(S.year) ? { year: S.year, house: S.house } : S.house === "senate" && senFloor ? SENM : null);
  const F = chamberFrame(geom, r.width, r.height, chamberPads(r.width));
  el.style.left = F.X(0) + "px"; el.style.top = F.Yp(geom.aisle) + "px";
}
async function setYear(y) {
  if (y === S.year) { if (dawnOn() && dmSoon.y != null) dmStay(); return; }
  if (!FS.auto) fsStop();

  // the spot is taken now, while it's fresh: the election may take a while to load
  const from = S.year, a = M(), spot = takeSpot(); let sat = null; // (the chamber that was open, on Dawn)
  // a state election on the timeline has no Senate: it opens in the House's chamber
  // (on Dawn the map stays as it is until the election is here, and settles its chamber and tab then)
  if (!dawnOn() && S.house === "senate" && !SEN_YEARS.includes(y)) { S.house = "reps"; chAnim = null; chLast.clear(); renderLenses(); }
  // ... and the Senate-vote/seat-type lenses are AEC reads the state frames don't offer
  if (!dawnOn() && STATE_YEARS.has(y) && FED_LENS.has(S.lens) && !(S.lens === "senpref" && SEN_PREF_STATE_FRAMES.has(y))) { clsLensShelved ||= S.lens === "cls"; S.lens = S.lens === "senpref" ? "flow" : "winner"; }
  // the shelved cls lens returns itself on the federal frame that can hold it
  if (!STATE_YEARS.has(y) && clsLensShelved && S.lens === "winner") { S.lens = "cls"; clsLensShelved = false; }
  // the stamp names the election at the press; while it loads the stamp's rule runs and a
  // sheen crosses the map (an election already loaded lands within the frame)
  const dir = yearDir(from, y), tok = ++yearTok;
  showStamp(y, dir);
  const ready = Y[y] && Y[y].divs;
  if (!ready) { ywait = { t0: performance.now(), dir }; schedule(); if (dawnOn()) dmSoon(y); }
  // the Senate's chamber moves with the timeline: that election's Senate too
  try { await Promise.all([needPpl() ? loadYear(y).then(() => loadPpl(y)) : loadYear(y), ...(dawnOn() ? dmAhead(y) : S.house === "senate" ? [loadSenate(y)] : []), dawnOn() ? null : S.lens === "senate" || (S.lens === "senpref" && svYear(y) != null) ? Promise.all([loadSenateDeck(y), loadSenatePrefsPair(y), loadSenatePair(y), loadSenateFloor()]) : null, !dawnOn() && S.lens === "senpref" && svYear(y) == null ? loadSenatePrefsPair(y) : null, S.axis !== "AC" && S.lens === "tpp" && AXIS_FRAMES[y] != null && !STATE_YEARS.has(y) ? loadSenatePrefs(AXIS_FRAMES[y]) : null]); if (dawnOn()) await dmAheadAll(y, () => tok === yearTok); } catch (e) { if (dawnOn()) { if (tok !== yearTok) return; dmSoon(null, true); } if (tok === yearTok) { ywait = null; stampDone(); } console.error(e && e.stack || e); showLoading(true, "That election didn’t load. Try again."); return; }
  // (one asked for since, by a reader who didn't wait, is the one to show)
  if (dawnOn()) {
    if (tok !== yearTok) return;
    dmSoon(null);
    if (S.view === "chamber") sat = CM();
    const h = S.house, v = S.view; dmSettle(y);
    if (S.house !== h) { chAnim = null; chLast.clear(); }
    if (S.view !== v) { const to = S.view; S.view = v; setView(to, true); }
  }
  if (tok === yearTok) ywait = null;
  showLoading(false);
  const b = Y[y];
  // the view the reader left as the page framed it (or the page is still flying to) is framed again in the new election
  const framed = S.view === "map" && a && (atLastFit() || !!flight || T.k <= HOME.k * 1.001);
  // a reading this election can't show gives way. The Dawn page keeps what was asked for, and goes back to it (dmFit)
  if (dawnOn()) dmFit(b);
  else {
    // a year's birthplace menu is its own census edition's: a country it
    // doesn't print (England/Scotland before 2016) falls back to all overseas-born
    if (S.cob != null && !(b.cobKeys || []).includes(S.cob)) S.cob = null;
    // the Religion/Tenure menus appear only where their rows are; an
    // unknown option falls back to the menu's landing view
    if (!(b.relKeys || []).includes(S.rel)) S.rel = (b.relKeys || [])[0] || "norel";
    if (!(b.tenKeys || []).includes(S.ten)) S.ten = (b.tenKeys || [])[0] || "mort";
    if (!(b.ancKeys || []).includes(S.anc)) S.anc = (b.ancKeys || [])[0] || "english";
    if (!(b.occKeys || []).includes(S.occ)) S.occ = (b.occKeys || [])[0] || "socprof";
    // Industry's menu rides the frame's own era list: an option the era
    // never prints lands its first division (the GCP-era way like the
    // '93-era keys' era-gap clamps — a frame lacks industry only where
    // the '91 census side were the measured print (the app reads an era
    // hole round the stats-era floor, never a picker there))
    if (!(b.indKeys || []).includes(S.ind)) S.ind = (b.indKeys || [])[0] || "ag";
    // the Marital status menu appears only where the frame's stores carry
    // it; an unknown option falls back to the menu's landing view
    if (!(b.marKeys || []).includes(S.mar)) S.mar = (b.marKeys || [])[0] || "marr";
    // a People lane the frame's era never printed (menu omits it) drops
    // the selection to the always-printed language share
    if (b.hasLane && (DM.includes(S.index) || S.index === LENS_EDU || S.index === LENS_FAM || S.index === LENS_IMM) && b.hasLane[S.index] === false) { S.index = LENS_IMM; S.immMode = "lang"; }
    // a schooling read the era never prints falls back to the frame's own
    // (the statistics-era frames keep University educated alone)
    if (S.index === LENS_EDU && b.hasLane && b.hasLane[S.eduMode] === false) S.eduMode = EDU_MODES.find((k) => b.hasLane[k] !== false) || "uni";
    // a family read the era never prints falls back the same way
    if (S.index === LENS_FAM && b.hasLane && b.hasLane[S.famMode] === false) S.famMode = FAMC_MODES.find((k) => b.hasLane[k] !== false) || "u15";
    // an immigration read the era never prints falls back the same way —
    // the Ancestry view gates on the frame's own ancestry table, its pickers'
    // way, over the share lanes' hasLane slots
    if (S.index === LENS_IMM && ((S.immMode === "anc" && !(b.ancKeys && b.ancKeys.length)) || (S.immMode !== "anc" && b.hasLane && b.hasLane[S.immMode] === false))) S.immMode = IMM_MODES.find((k) => k === "anc" ? !!(b.ancKeys && b.ancKeys.length) : !b.hasLane || b.hasLane[k] !== false) || "lang";
    if (b.hasIx && IX.includes(S.index) && b.hasIx[S.index] === false) S.index = "irsd";
    if (S.party === "onp" && !famEraOpts(b).includes("onp")) S.party = "lnp";
    if (!ageViews(b).includes(S.ageMode)) S.ageMode = ageViews(b)[0] || "med";
    if (!b.relKeys && S.index === LENS_REL) S.index = "irsad";
    if (!b.tenKeys && S.index === LENS_TEN) S.index = "irsad";
    if (!b.ancKeys && S.index === LENS_ANC) S.index = "irsad";
    if (!b.occKeys && S.index === LENS_OCC) S.index = "irsad";
    if (!b.indKeys && S.index === LENS_IND) S.index = "irsad";
    if (!b.marKeys && S.index === LENS_MAR) S.index = "irsad";
  }
  proj = b.proj; // the year now shown (a year loaded ahead keeps the live projection)
  // carry the selection across by seat name and polling-place ID
  const s = S.sel;
  if ((s.level === "div" || s.level === "booth") && a) {
    const ni = b.byName.get(a.divs[s.div].n);
    if (ni == null) S.sel = { level: "state", st: s.st };
    else if (s.level === "booth") { const id = a.booth.id[s.booth]; const nj = b.booth.byDiv[ni].find((j) => b.booth.id[j] === id); S.sel = nj != null ? { level: "booth", st: s.st, div: ni, booth: nj } : { level: "div", st: s.st, div: ni }; }
    else S.sel = { level: "div", st: s.st, div: ni };
  }
  if (s.isl && S.sel !== s) S.sel = { ...S.sel, isl: s.isl }; // still out at the island
  // a state the new frame doesn't hold (New South Wales open, on to Victoria's election) opens the whole
  // frame — as does a state-election frame's own "state" view, which is the frame again
  if (S.sel.level === "state" && (!b.areas[S.sel.st] || STATE_YEARS.has(y))) S.sel = { level: "aus" };
  // …and the filters follow the frame: a state election has one state and no
  // AEC seat types, so both stand aside there; a federal frame keeps the
  // State filter while its state is still the selection, and a seat type it has
  if (STATE_YEARS.has(y)) { S.f.st = null; S.f.cls = null; }
  else {
    if (S.sel.level === "state") S.f.st = S.sel.st;
    else if (S.sel.level === "aus") S.f.st = null;
    if (S.f.cls && !b.divs.some((d) => d.cls === S.f.cls)) S.f.cls = null;
  }
  const hold = walkHold(spot);
  startChamberGlide();
  S.year = y;
  laneMem.set(yearLane(y), y);
  if (S.house === "senate") {
    // the chosen senator carries across by name where they sat in both Senates, else their state
    const was = SENM, ss = S.ssel;
    syncSenate();
    if (ss.level === "sen" && was) { const i = SENM.byName.get(was.divs[ss.i].n); S.ssel = i != null ? { level: "sen", st: SENM.divs[i].st, i } : { level: "state", st: ss.st }; }
    if (dawnOn()) dmSettleSel();
    renderLenses();
  }
  // (into another chamber's room, the one gives way to the other)
  if (sat && S.view === "chamber" && dmRoomId(sat.year, sat.house) !== dmRoomId(y, S.house)) { chAnim = null; chLast.clear(); houseFade = reduceMotion ? null : { from: sat, t0: performance.now(), dur: 420 }; }
  renderLenses(); // the SA frames offer fewer lenses — the chip row changes with the year
  recolor(false);
  setExtent();
  ymorph = null;
  if (S.view === "map" && a && a !== b) {
    // the camera first shows on the new election's plane the ground it showed on the old;
    // a framed view then flies to its frame in the new (federal to a state: in to the state)
    const C0 = intoFrame(T, frameMap(a, b));
    glideCancel(); flight = null; d3.select(canvas).interrupt().call(zoom.transform, C0);
    if (framed || C0.k < HOME.k * 0.999) fitSelection(jurOf(a.year) !== jurOf(y) ? 1000 : 640);
    // (balloons and a surface change election by a crossfade: they aren't made of the seats that morph)
    balloonsLeave(a, b);
    if (drawOf(b) !== "seats" || dmDotMap() || !startYearMorph(a, b, framed && lastFit ? lastFit : T, dir)) carryColours(a, b);
  }
  const ul = tlMark();
  renderTimeline(); tlGlide(ul); renderLegend(); renderStory(true); renderFilterPill(); renderBack(); writeURL();
  $("#mp-meta").textContent = metaLine(); holdEyebrow();
  if (S.view === "list") renderList(true);
  if (hold) hold.land();
  stampDone(ymorph ? ymorph.dur : 300);
  // now that it's shown, this frame earns its hi geometry and its place in the
  // cache; the morph above keeps its own references, so eviction can't hurt it
  // (the hi download runs under the morph, when the network has nothing else to do)
  warmHi(y);
  Y[y].viewedAt = performance.now();
  evictFrames();
  schedule();
}
let yearTok = 0;
// +1 going forward in time, -1 back (the "as it stands" frames are the latest
// of all, the federal Now on top)
const yearWhen = (y) => (y === "now" ? "9999" : isNowY(y) ? "9998" : Y[y] && Y[y].date ? Y[y].date : META_FACTS.house && META_FACTS.house[y] ? META_FACTS.house[y][0] : String(xOfYear(y)));
const yearDir = (a, b) => (yearWhen(b) < yearWhen(a) ? -1 : 1);
/* the stamp: the election just chosen, set large in the stage's corner while the map turns
   to it, rolling over from the one before like a counter (up going forward in time, down
   going back), a kicker naming its parliament above. Up at the press, before the data
   lands, its rule running while the election loads; it goes once the map has turned */
const stampEl = (() => {
  const el = document.createElement("div");
  el.className = "mp-stamp"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = `<div class="mp-stamp-k"></div><div class="mp-stamp-y"></div><div class="mp-stamp-r"><i></i></div>`;
  $("#stage").appendChild(el);
  return el;
})();
let stampShown = "", stampOff = 0;
const stateAdj = (y) => (NSW_YEARS.has(y) ? "New South Wales" : VIC_YEARS.has(y) ? "Victorian" : QLD_YEARS.has(y) ? "Queensland" : WA_YEARS.has(y) ? "Western Australian" : NT_YEARS.has(y) ? "Northern Territory" : TAS_YEARS.has(y) ? "Tasmanian" : ACT_YEARS.has(y) ? "ACT" : "South Australian");
function stampParts(y) {
  if (y === "now") return ["The House today", "Now"];
  if (isNowY(y)) return ["The Assembly today", "Now"];
  if (STATE_YEARS.has(y)) return [`${stateAdj(y)} election`, "20" + String(y).slice(-2)];
  return ["Federal election", String(y)];
}
function showStamp(y, dir) {
  clearTimeout(stampOff);
  const [kick, big] = stampParts(y), el = stampEl, yel = $(".mp-stamp-y", el), was = el.classList.contains("on") ? stampShown : "";
  $(".mp-stamp-k", el).textContent = kick;
  el.classList.add("on", "wait");
  if (big === was) return;
  stampShown = big;
  // each character rolls on its own, left to right, where it changed; the rest stay put
  yel.innerHTML = [...big].map((ch, k) => `<span class="c">${was[k] !== ch && was ? `<span class="o">${esc(was[k] || "")}</span>` : ""}<span class="n">${esc(ch)}</span></span>`).join("");
  if (reduceMotion || !was) return;
  $$(".c", yel).forEach((c, k) => {
    const o = $(".o", c), n = $(".n", c); if (!o) return;
    const opt = { duration: 420, delay: k * 55, easing: "cubic-bezier(.3,.7,.2,1)", fill: "both" };
    o.animate([{ transform: "translateY(0)", opacity: 1 }, { transform: `translateY(${-dir * 70}%)`, opacity: 0 }], opt);
    n.animate([{ transform: `translateY(${dir * 70}%)`, opacity: 0 }, { transform: "translateY(0)", opacity: 1 }], opt);
  });
}
// the election has landed: the rule fills, and the stamp goes once the map has turned
function stampDone(after = 300) {
  stampEl.classList.remove("wait");
  clearTimeout(stampOff);
  // (full screen keeps the election up on a wide screen, the map's own title plate;
  // a phone's small map shows it only while it turns, as the page does)
  if (FS.on && !FS.phone) return;
  stampOff = setTimeout(() => stampEl.classList.remove("on"), after + 900);
}
// the timeline's underline glides from the stop it left to the one chosen
const tlMark = () => { const t = $("#time .yr.on"), l = t && t.nextElementSibling; return l ? l.getBoundingClientRect() : null; };
function tlGlide(r0) {
  const t = $("#time .yr.on"), l = t && t.nextElementSibling;
  if (!r0 || !l || reduceMotion || !l.animate) return;
  const r1 = l.getBoundingClientRect();
  if (!r1.width || (Math.abs(r1.left - r0.left) < 0.5 && Math.abs(r1.top - r0.top) < 0.5)) return;
  l.style.transformBox = "fill-box"; l.style.transformOrigin = "left center";
  l.animate([{ transform: `translate(${r0.left - r1.left}px, ${r0.top - r1.top}px) scaleX(${r0.width / r1.width})` }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(.65,0,.35,1)" });
}
function metaLine(m = M(), sen = senOn() || dmSenMap() ? SENM : null) {
  if (!m) return "";
  if (sen) return sen.lc ? `${STATE_POSS[stOfYear(sen.year)]} Legislative Council from ${longDate(sen.asOf)} · ${sen.divs.length} members` : sen.year === "now" ? `The Senate as it sits, ${longDate(sen.asOf)} · ${sen.divs.length} senators` : `The Senate from ${longDate(sen.asOf)}, after the ${sen.year} election · ${sen.divs.length} senators`;
  // the federal Now names its last move over a data tick: the newest "Since the election" entry
  const changed = (m.changes || []).reduce((a, c) => (c.date > a ? c.date : a), "") || m.asOf;
  const hc = TAS_YEARS.has(m.year) || ACT_YEARS.has(m.year);
  return m.year === "now" ? `The current House of Representatives, last changed ${longDate(changed)} · ${m.booth.n.toLocaleString("en-AU")} polling places` : isNowY(m.year) ? `The Legislative Assembly as it stands, ${longDate(m.asOf)} · ${m.booth.n.toLocaleString("en-AU")} polling places` : hc ? `${stateAdj(m.year)} election, ${longDate(m.date)} · ${m.divs.length} electorates × ${m.seatsN / m.divs.length} members — ${m.seatsN} Assembly members` : STATE_YEARS.has(m.year) ? `${stateAdj(m.year)} election, ${longDate(m.date)} · ${m.divs.length} ${seatNoun()} · ${m.booth.n.toLocaleString("en-AU")} polling places` : `The ${m.year} federal election, ${longDate(m.date)} · ${m.divs.length} ${seatNoun()} · ${m.booth.n.toLocaleString("en-AU")} polling places`;
}
/* the eyebrow holds the height of its jurisdiction family's longest line, so a walk through one
   family never moves the figure under it: between 414 and 600px an election's line wraps to two
   and Now's fits on one, and with the page at its top no scroll can take that back. Federal and
   each state's lines hold separately — a state's line is short and would sit in the tall federal
   hold — with a family walk moving the head once. Every unloaded year's line is measured from the
   facts assemble.mjs stamps in (data-stamp.mjs); only the chamber view walks into a Senate (and
   back to the House at SA 2026), so only it floors on its family's Senate lines too */
const META_FACTS = /*@meta-facts*/{};
const ebHeights = new Map();
function holdEyebrow() {
  const eb = $(".mp-sec > .rd-eyebrow"), meta = $("#mp-meta"), w = eb.clientWidth;
  if (!w || !M()) return;
  const famOf = (y) => YEAR_JUR[y] || "fed";
  // the hold keys on the view now the count word does (divisions wraps longer
  // than seats or members)
  const ch = S.view === "chamber", fam = famOf(S.year), at = `${w}|${S.view}|${fam}`;
  if (!ebHeights.has(at)) {
    const keep = meta.textContent, lines = [], H = META_FACTS.house || {}, SN = META_FACTS.senate || {};
    for (const y of YEARS) {
      if (famOf(y) !== fam) continue;
      if (Y[y] && Y[y].divs) { lines.push(metaLine(Y[y], null)); continue; }
      const f = H[y]; if (!f) continue;
      lines.push(metaLine({ year: y, date: f[0], asOf: f[0], divs: { length: f[1] }, booth: { n: f[2] } }, null));
    }
    if (ch) for (const y of SEN_YEARS) {
      if (famOf(y) !== fam) continue;
      const s = SENY[y], f = s ? [s.asOf, s.divs.length] : SN[y]; if (!f) continue;
      lines.push(metaLine(M(), { year: y, lc: s ? s.lc : STATE_YEARS.has(y), asOf: f[0], divs: { length: f[1] } }));
    }
    eb.style.minHeight = "";
    let h = 0;
    for (const t of lines) { meta.textContent = t; h = Math.max(h, eb.getBoundingClientRect().height); }
    meta.textContent = keep;
    ebHeights.set(at, Math.ceil(h - 0.01));
  }
  eb.style.minHeight = ebHeights.get(at) + "px";
}
addEventListener("resize", holdEyebrow);
// (the meta line ellipses where the eyebrow is tight: its whole words ride its title)
{ const mt = $("#mp-meta"); if (mt) new MutationObserver(() => { if (mt.title !== mt.textContent) mt.title = mt.textContent; }).observe(mt, { childList: true, characterData: true, subtree: true }); }
addEventListener("resize", fitSearchPlaceholder);
addEventListener("resize", lensOverflow);

/* =============================== the frame =============================== */
let raf = 0;
function schedule() { if (!raf) raf = requestAnimationFrame(frame); }
/* a still canvas must not quite sit still: Safari hibernates an unpainted 2D
   canvas's GPU surface (the sea painting black ~half a minute into a dwell,
   its store still fine: a user-reported light-mode bug of 2026-11), and a
   repaint is its only wake. One soft tick well past any hibernate horizon. */
const STILL_MS = 20000;
let still = 0;
function unstill() { clearTimeout(still); if (!document.hidden) still = setTimeout(() => { still = 0; if (!raf) schedule(); }, STILL_MS); }
document.addEventListener("visibilitychange", () => { if (!document.hidden) schedule(); });
function frame(ts) {
  raf = 0;
  unstill();
  chartTick();
  const m = M(); const th = TH;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, Wpx, Hpx);
  // the map's sea first, under everything (the chamber's morph fades its own: drawMorph)
  if (m && m.proj && !morph && S.view === "map" && !dmFlight.on) drawOcean(m, 1);
  // (nor a frame not yet coloured: at boot the landing election can land before the
  // legend's metadata, and a resize's frame in that gap had no colours to fill with)
  if (!m || !m.divCol) return;
  let again = false;
  fadeT = 1;
  if (fade) { fadeT = clamp((ts - fade.t0) / fade.dur, 0, 1); if (fadeT < 1) again = true; else { fade = null; for (const y of Object.values(Y)) { y.prevDivCol = y.prevBoothCol = null; } } }
  if (morph) {
    const t = clamp((ts - morph.t0) / morph.dur, 0, 1);
    const F = dawnOn() ? morph.F || chamberFrame(chamberGeom(m), Wpx, Hpx, chamberPads()) : undefined;
    dmAsStood(morph.was, () => drawMorph(m, morph.to === "chamber" ? t : 1 - t, F));
    if (t < 1) again = true; else { morph = null; again = true; }
  } else if (dmFlight.on) {
    dmFlightDraw(ts); again = true;
  } else if (S.view === "map") {
    let mt = 1;
    if (ymorph) { mt = clamp((ts - ymorph.t0) / ymorph.dur, 0, 1); if (mt >= 1 || ymorph.to !== m) ymorph = null; }
    if (ymorph) {
      again = true;
      drawYearMorph(ymorph, mt);
      ovA = smooth(0.55, 1, mt);
      const mo = ymorph;
      drawFocus(m, (i) => mo.cur[i] || geoOf(m).paths[i]);
      drawOldBooths(mo, mt); ovA = smooth(0.55, 1, mt); drawBooths(m);
      if (mo.cross) withT(viaFrame(T, mo.A), () => drawIslands(mo.from, 1 - smooth(0, 0.6, mt)));
      drawIslands(m, mo.cross ? smooth(0.4, 1, mt) : 1); drawLabels(m);
      ovA = 1;
    } else {
      // (the Dawn page's Senators come up as the map's own overlays go: app-9c-dawn-senate.js)
      const sk = dawnOn() ? dmSenStep(ts) : 0;
      drawGeo(m, 1, streetK());
      if (sk < 1) { ovA = 1 - sk; drawFocus(m); drawBooths(m); drawIslands(m, 1 - sk); drawLabels(m); ovA = 1; } else islDrawn = [];
      if (dawnOn()) drawSenators(m);
    }
    if (ywait) { waitSheen(ts); again = true; }
  } else if (S.view === "chamber") {
    const c = CM();
    if (houseFade) {
      const t = clamp((ts - houseFade.t0) / houseFade.dur, 0, 1), e = ease(t);
      if (t < 1) { again = true; drawChamberMain(houseFade.from, 1 - e); } else houseFade = null;
      if (c) drawChamberMain(c, houseFade ? e : 1);
    } else if (c) drawChamberMain(c, 1);
  }
  showCredit(!morph && S.view === "map" && streetK() > 0.02);
  updateNear(m);
  if (miniCh.canvas && (fade || chAnim || again || miniCh.dirty)) { paintMiniChamber(); miniCh.dirty = false; }
  if (needFrame) { again = true; needFrame = false; }
  if (again) schedule();
  void th;
}
function resize() {
  const r = $("#stage").getBoundingClientRect();
  if (!r.width || !r.height) return;
  // (full screen: the plates' room is read before any framing below uses it)
  if (FS.on) fsMeasure(true);
  const first = !Wpx;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  // full screen on a big retina display would be a 15-megapixel canvas, drawn every frame
  // the map moves (2560 x 1440 at 2x dropped one frame in eight): its backing store keeps to a
  // budget, the resolution falling only as far as that needs (FS.px, app-7-full.js)
  if (FS.on) dpr = Math.max(1, Math.min(dpr, Math.sqrt(FS.px / (r.width * r.height))));
  const changed = Math.abs(Wpx - r.width) > 0.5 || Math.abs(Hpx - r.height) > 0.5;
  // only the height moved (the key above the stage grew or shrank): a view the page framed
  // glides to the new fit; one the reader has moved keeps its zoom, centred as before
  const dh = r.height - Hpx, dw = r.width - Wpx, keyOnly = !first && Math.abs(Wpx - r.width) <= 0.5 && changed && S.view === "map";
  const moved = keyOnly && !atLastFit() && !flight;
  Wpx = r.width; Hpx = r.height;
  canvas.width = Math.round(Wpx * dpr); canvas.height = Math.round(Hpx * dpr);
  // a year still loading has no geometry to frame against (its shell record is
  // registered before the fetch) — the load's landing calls resize() itself
  if (M() && M().geo) {
    setExtent();
    // the step into or out of full screen brings its own camera (app-7-full.js)
    if (FS.move) { const mv = FS.move; FS.move = null; mv(); }
    // (full screen resized under a view the reader moved: the middle holds, the zoom too)
    else if (FS.on && changed && !first && S.view === "map" && !atLastFit() && !flight) d3.select(canvas).call(zoom.transform, d3.zoomIdentity.translate(T.x + dw / 2, T.y + dh / 2).scale(T.k));
    else if (moved) d3.select(canvas).call(zoom.transform, d3.zoomIdentity.translate(T.x, T.y + dh / 2).scale(T.k));
    else if (flight && (keyOnly || FS.on)) flight.redo();
    else if (first || changed) fitSelection(keyOnly && !reduceMotion ? 320 : 0);
  }
  updateCanvasVis();
  renderTimeline();
  // setting the canvas's size blanks it: paint it again now, not a frame later (the resize
  // lands between the frame's callbacks and its paint, so a scheduled repaint left one blank frame)
  if (raf) { cancelAnimationFrame(raf); raf = 0; }
  frame(performance.now());
}

/* =============================== the URL =============================== */
let urlReady = false;
function writeURL() {
  if (!urlReady) return;
  const m = M(), p = new URLSearchParams();
  if (S.year !== "now" || dawnOn()) p.set("y", S.year); // (Dawn's page opens a bare address on the last election)
  if (S.lens !== "winner") p.set("l", S.lens);
  if (S.lens === "tpp" && S.tppMode === "swing") p.set("m", "swing");
  if (S.lens === "fp") { p.set("p", S.party); if (S.fpMode === "change") p.set("m", "change"); }
  if (S.lens === "senate") { p.set("p", S.party); if (dawnOn() ? senGap() : !senGap()) p.set("m", dawnOn() ? "gap" : "share"); }
  if (S.lens === "flow") { p.set("p", S.from); if (S.vs !== "lnp") p.set("f", S.vs); }
  if (S.lens === "senpref") { p.set("sp", S.spPair); p.set("p", S.spFrom); }
  if (S.lens === "seifa") { p.set("i", S.index); if (isInc() && S.incMode !== "med") p.set("iv", S.incMode); if (isAge() && S.ageMode !== "med") p.set("av", S.ageMode); if (isEdu() && S.eduMode !== "uni") p.set("ev", S.eduMode); if (isFam() && S.famMode !== "u15") p.set("fv", S.famMode); if (isImm() && S.immMode !== "lang") p.set("mv", S.immMode); if (isCob()) p.set("cb", S.cob); if (isRel() && S.rel !== "norel") p.set("rl", S.rel); if (isTen() && S.ten !== "mort") p.set("tn", S.ten); if (isAnc()) p.set("an", S.anc); if (isOcc()) p.set("oc", S.occ); if (isInd()) p.set("in", S.ind); if (isMar() && S.mar !== "marr") p.set("ma", S.mar); }
  if (S.lens === "informal" && S.infMode === "exhaust") p.set("im", "exhaust");
  if (S.draw !== "seats") p.set("draw", S.draw);
  // the chart's own switches ride along: the seat-type split and the vote-type comparison
  if (S.draw === "chart") { if (CH.split) p.set("cs", "type"); if (CH.tpp === "cast") p.set("cv", CH.vs); }
  if (S.lens === "tpp" && S.draw !== "seats" && S.axis !== "AC") p.set("ax", S.axis);
  if (S.view !== "map") p.set("v", S.view);
  if (S.seat) p.set("o", S.seat);
  if (S.house === "senate") {
    p.set("c", "senate");
    if (S.senLens !== "party") p.set("sl", S.senLens);
    const ss = S.ssel;
    if (ss.level === "state") p.set("ss", ss.st);
    else if (ss.level === "sen" && SENM) p.set("ss", SENM.divs[ss.i].n);
  }
  if (m) {
    const s = S.sel;
    if (s.level === "state") p.set("s", s.st);
    else if (s.level === "div") p.set("s", m.divs[s.div].n);
    else if (s.level === "booth") p.set("s", m.divs[s.div].n + "/" + m.booth.id[s.booth]);
    if (s.isl) p.set("at", s.isl);
  }
  if (FS.on) p.set("fs", "1");
  // the retro view rides the link too, so a shared one opens in it (app-8-retro.js)
  if (typeof rtIsOn === "function" && rtIsOn()) p.set("retro", "1");
  const h = p.toString();
  try { history.replaceState(FS.on ? { mpFs: 1 } : null, "", h ? "#" + h : location.pathname + location.search); } catch (e) {}
}
function readURL() {
  const p = new URLSearchParams(location.hash.slice(1));
  const yr = p.get("y"); if (yr && YEARS.includes(yearOf(yr))) S.year = yearOf(yr);
  const l = p.get("l"); if (l && (yearLenses(S.year).some((x) => x.id === l) || (l === "senpref" && (!STATE_YEARS.has(S.year) || SEN_PREF_STATE_FRAMES.has(S.year))))) S.lens = l;
  const mm = p.get("m"); if (mm === "swing") S.tppMode = "swing"; if (mm === "change") S.fpMode = "change"; if (mm === "share" && S.lens === "senate") S.senMode = "share";
  if (dawnOn()) S.senMode = mm === "gap" ? "gap" : "share"; // (a Senate tab opens on the Senate's own vote there, as the House's does)
  const dw = p.get("draw"); if (dw && DRAWS.some(([k]) => k === dw)) S.draw = dw;
  if (p.get("cs") === "type") CH.split = true;
  const cv = p.get("cv"); if (cv && CH_VS[cv]) { CH.tpp = "cast"; CH.vs = cv; }
  const ax = p.get("ax"); if (ax && SP_PAIRS[ax]) S.axis = ax;
  const spp = p.get("sp"); if (spp && SP_PAIRS[spp] && !AXIS_GREEN_SET.has(spp)) S.spPair = spp;
  const pp = p.get("p"); if (pp && FAMS.includes(pp)) { if (S.lens === "flow") S.from = pp; else if (S.lens === "senpref") { if (SP_DONORS[S.spPair].includes(pp)) S.spFrom = pp; } else S.party = pp; }
  if (!SP_DONORS[S.spPair].includes(S.spFrom)) S.spFrom = SP_DONORS[S.spPair][0];
  S.vs = p.get("f") === "onp" ? "onp" : "lnp";
  const i = p.get("i");
  // the loinc/hiinc, a65/a2034 and uni/y12less menu ids and the hi mode id
  // pre-date the merged lenses and the top-quarter lane: a legacy hash
  // naming one lands on the lens with its share view picked (hiq where
  // hi once sat)
  if (i === "loinc" || i === "hiinc") { S.index = LENS_INC; S.incMode = i === "loinc" ? "lo" : "hiq"; }
  // the retired 20-34 view id follows the same rule: its nearest living
  // read is the 18-34 bracket that replaced it
  else if (i === "a65" || i === "a2034") { S.index = LENS_AGE; S.ageMode = i === "a2034" ? "a1834" : i; }
  // schooling-read hashes: the legacy y12less id lands on its nearest
  // living read ("Year 10 or less", its left-early half)
  else if (EDU_MODES.includes(i) || i === "y12less") { S.index = LENS_EDU; S.eduMode = i === "y12less" ? "y10less" : i; }
  // the family reads' own ids pre-date the fold: a legacy u15/onepar/
  // bigfam hash lands on the Family composition lens with its read picked
  else if (FAMC_MODES.includes(i)) { S.index = LENS_FAM; S.famMode = i; }
  // the immigration reads' ids pre-date that fold the same way, and the
  // old standalone Ancestry entry joins them (its sub-option riding "an")
  else if (IMM_MODES.includes(i) || i === LENS_ANC) { S.index = LENS_IMM; S.immMode = i === LENS_ANC ? "anc" : i; }
  else if (i && (IX.includes(i) || DM.includes(i) || i === LENS_INC || i === LENS_AGE || i === LENS_EDU || i === LENS_FAM || i === LENS_IMM || i === LENS_REL || i === LENS_TEN || i === LENS_ANC || i === LENS_OCC || i === LENS_IND || i === LENS_MAR)) S.index = i;
  const iv = p.get("iv"); S.incMode = iv === "lo" ? "lo" : iv === "hi" || iv === "hiq" ? "hiq" : (i === "loinc" ? "lo" : i === "hiinc" ? "hiq" : "med");
  const av = p.get("av"); S.ageMode = AGE_MODES.includes(av) ? av : av === "a2034" ? "a1834" : (i === "a65" ? "a65" : i === "a2034" ? "a1834" : "med");
  const ev = p.get("ev"); S.eduMode = EDU_MODES.includes(ev) ? ev : ev === "y12less" ? "y10less" : EDU_MODES.includes(i) ? i : i === "y12less" ? "y10less" : "uni";
  const fv = p.get("fv"); S.famMode = FAMC_MODES.includes(fv) ? fv : FAMC_MODES.includes(i) ? i : "u15";
  const mv = p.get("mv"); S.immMode = IMM_MODES.includes(mv) ? mv : IMM_MODES.includes(i) ? i : i === LENS_ANC ? "anc" : "lang";
  S.cob = COB_NAME[p.get("cb")] ? p.get("cb") : null;
  S.rel = REL_NAME[p.get("rl")] ? p.get("rl") : "norel";
  S.ten = TEN_NAME[p.get("tn")] ? p.get("tn") : "mort";
  S.anc = ANC_NAME[p.get("an")] ? p.get("an") : "english";
  S.occ = OCC_NAME[p.get("oc")] ? p.get("oc") : "socprof";
  S.ind = IND_NAME[p.get("in")] ? p.get("in") : "ag";
  S.mar = MAR_NAME[p.get("ma")] ? p.get("ma") : "marr";
  if (p.get("im") === "exhaust") S.infMode = "exhaust";
  const v = p.get("v"); if (v === "chamber" || v === "list") S.view = v;
  const o = p.get("o"); if (o === "plan" || o === "sort") S.seat = o;
  if (p.get("c") === "senate") { S.house = "senate"; if (SEN_LENSES.some((l) => l.id === p.get("sl"))) S.senLens = p.get("sl"); senFromURL = p.get("ss"); }
  if (dawnOn() && (S.lens === "senate" || S.lens === "senpref")) S.house = "senate"; // (the Dawn page: a Senate reading is in the Senate)
  fsFromURL = p.get("fs") === "1";
  return p.get("s");
}
let senFromURL = null, fsFromURL = false;
function applySenFromURL() {
  const v = senFromURL; senFromURL = null;
  if (!v || !SENM) return;
  if (STATES.includes(v)) S.ssel = { level: "state", st: v };
  else { const i = SENM.byName.get(v); if (i != null) S.ssel = { level: "sen", st: SENM.divs[i].st, i }; }
}
function applySelFromURL(sv) {
  const m = M(); if (!m || !sv) return false;
  if (STATES.includes(sv)) { goState(sv, { fly: false }); return true; }
  const [dn, bid] = sv.split("/");
  const i = m.byName.get(dn); if (i == null) return false;
  if (bid) { const j = m.booth.byDiv[i].find((x) => String(m.booth.id[x]) === bid); if (j != null) { goBooth(j, { fly: false }); return true; } }
  goDiv(i, { fly: false }); return true;
}

/* =============================== events =============================== */
canvas.addEventListener("pointermove", (e) => {
  if (e.buttons || e.pointerType === "touch") return;
  const r = canvas.getBoundingClientRect();
  // a town's label under the pointer reads as a click target (the label inverts here, the click flies)
  const ti = townAtPoint(e.clientX - r.left, e.clientY - r.top);
  if (ti !== townHiIdx) { townHiIdx = ti; schedule(); }
  const h = hitTest(e.clientX - r.left, e.clientY - r.top);
  tipAt = [(e.clientX - r.left - T.x) / T.k, (e.clientY - r.top - T.y) / T.k]; tipClient = [e.clientX, e.clientY];
  if (h && drawOf(M()) === "surface") { SF.here = null; surfaceAsk(tipAt[0], tipAt[1]); }
  if (drawOf(M()) === "areas") {
    const mm = M(), hit = h && AR.pack ? areasHit(mm, tipAt[0], tipAt[1]) : null;
    AR.here = hit ? { ...hit, v: areasValue(AR.pack, mm, hit.i, AR.lane) } : null;
  }
  const same = (h && S.hover && h.kind === S.hover.kind && h.i === S.hover.i && h.st === S.hover.st && h.mem === S.hover.mem) || (!h && !S.hover);
  if (!same) { S.hover = h; schedule(); }
  if (h) showTipAt(tipFor(h), e.clientX, e.clientY); else hideTip();
  canvas.style.cursor = h ? "pointer" : "";
});
canvas.addEventListener("pointerleave", () => { S.hover = null; AR.here = null; townHiIdx = -1; hideTip(); schedule(); });
canvas.addEventListener("click", (e) => {
  const r = canvas.getBoundingClientRect();
  // a town's label is a click target of its own: the map flies to the town and rings it
  const ti = townAtPoint(e.clientX - r.left, e.clientY - r.top);
  if (ti >= 0) { flyToTown(ti); return; }
  const h = hitTest(e.clientX - r.left, e.clientY - r.top);
  if (h && h.kind === "sen") { selectSen({ level: "sen", st: SENM.divs[h.i].st, i: h.i }); return; }
  if (h && h.kind === "sst") { selectSen({ level: "state", st: h.st }); return; }
  if (dmSenMap()) return;
  // (a finger on a seat too small to touch, on the Dawn page, goes in to it first)
  if (dmTap(e.clientX - r.left, e.clientY - r.top, h)) return;
  if (!h && senOn()) { if (S.ssel.level !== "aus") selectSen({ level: "aus" }); return; }
  if (!h) {
    // a click on open water lets the selection out — always in the chamber,
    // which has no camera to move; on the map it leaves the camera alone at
    // any zoom, and the double click below is the one that takes it home
    if (S.sel.level === "aus") return;
    if (S.view === "chamber") goAus();
    else if (S.view === "map") select({ level: "aus" }, { fly: false });
    return;
  }
  if (h.go) goIsland(h.go);
  else if (h.kind === "booth") goBooth(h.i);
  else if (h.kind === "bal") goBalloon(h.g);
  else goDiv(h.i, { fly: S.view === "map" });
});
// a double click on open water takes the map all the way out home (the pair's
// first click has already let any selection out where the camera stands)
canvas.addEventListener("dblclick", (e) => {
  if (S.view !== "map" || dmDotMap()) return;
  const r = canvas.getBoundingClientRect();
  if (hitTest(e.clientX - r.left, e.clientY - r.top)) return;
  goAus();
});
// the small chamber in the story
$("#story").addEventListener("pointermove", (e) => {
  const c = e.target.closest("#minich");
  // the Senate lanes' little chamber shows senators: not hit-mapped today
  if (!c || miniCh.senate) { if (miniCh.hover != null) { miniCh.hover = null; miniCh.dirty = true; S.hover = null; hideTip(); schedule(); } return; }
  const r = c.getBoundingClientRect(), i = miniHit(e.clientX - r.left, e.clientY - r.top);
  if (i !== miniCh.hover) { miniCh.hover = i; miniCh.dirty = true; S.hover = i == null ? null : { kind: "div", i }; schedule(); }
  if (i != null) showTipAt(tipFor({ kind: "div", i }), e.clientX, e.clientY); else hideTip();
  c.style.cursor = i != null ? "pointer" : "";
});
$("#story").addEventListener("click", (e) => {
  const voteParty = e.target.closest("[data-vt-party]");
  if (voteParty) { (vtLast && vtLast.senate ? setVtSenParty : setVtParty)(voteParty.dataset.vtParty); return; }
  const voteMode = e.target.closest("[data-vt-mode]");
  if (voteMode) { setVtMode(voteMode.dataset.vtMode); return; }
  const closeTgl = e.target.closest("[data-close-toggle]");
  if (closeTgl) { setCloseSafe(!closeSafe); return; }
  const oth = e.target.closest("[data-othx]");
  if (oth) { statOthersToggle(); return; }
  const primary = e.target.closest("[data-pv-action]");
  if (primary) { statBreakdownClick(primary); return; }
  const c = e.target.closest("#minich");
  if (c) { if (miniCh.senate) return; const r = c.getBoundingClientRect(), i = miniHit(e.clientX - r.left, e.clientY - r.top); if (i != null) goDiv(i); return; }
  const g = e.target.closest("g[data-year]"); if (g) { setYear(yearOf(g.dataset.year)); }
});
// a tap names the fixed view's spot before any handler acts on it
document.addEventListener("click", (e) => walkAim(e.clientY), true);
$("#time").addEventListener("click", (e) => { const g = e.target.closest("[data-year]"); if (g) setYear(yearOf(g.dataset.year)); });
// a stop under the pointer starts loading its election, so the click finds it ready
$("#time").addEventListener("pointerover", (e) => { const g = e.target.closest("[data-year]"); if (g) { const y = yearOf(g.dataset.year); if (!Y[y]) setTimeout(() => loadYear(y).catch(() => {}), 120); } });
function closeBaseMenu() {
  const menu = $("#base-menu"), trigger = $("[data-basis-trigger]");
  if (menu) menu.hidden = true;
  if (trigger) trigger.setAttribute("aria-expanded", "false");
}
function openBaseMenu() {
  const menu = $("#base-menu"), trigger = $("[data-basis-trigger]");
  if (!menu || !trigger) return;
  closePanelMenus();
  menu.hidden = false; trigger.setAttribute("aria-expanded", "true");
  (menu.querySelector('[aria-checked="true"]') || menu.querySelector("button"))?.focus();
}
document.addEventListener("click", (e) => {
  const baseTrigger = e.target.closest("[data-basis-trigger]");
  if (baseTrigger) { if (baseTrigger.getAttribute("aria-expanded") === "true") closeBaseMenu(); else openBaseMenu(); return; }
  const lgTrigger = e.target.closest("[data-lg-trigger]");
  if (lgTrigger) {
    const wrap = lgTrigger.closest(".lg-bmenu"), p = lgMenuParts(wrap);
    if (p.menu.hidden) openPanelMenu(wrap);
    else { p.menu.hidden = true; p.trigger.setAttribute("aria-expanded", "false"); }
    return;
  }
  const lgVal = e.target.closest("[data-lg-val]");
  if (lgVal) {
    const wrap = lgVal.closest(".lg-bmenu"), p = lgMenuParts(wrap);
    p.menu.hidden = true; p.trigger?.setAttribute("aria-expanded", "false"); p.trigger?.focus({ preventScroll: true });
    const [k, ...vv] = lgVal.dataset.lgVal.split(":"); applyOpt(k, vv.join(":"));
    return;
  }
  const baseOption = e.target.closest("[data-base]");
  if (baseOption) {
    closeBaseMenu(); $("[data-basis-trigger]")?.focus({ preventScroll: true });
    if (baseOption.dataset.baseHouse === "senate") setSenLens(baseOption.dataset.base);
    else setLens(baseOption.dataset.base);
    return;
  }
  if (!e.target.closest(".lg-bmenu")) { closeBaseMenu(); closePanelMenus(); }
  const city = e.target.closest("[data-city]");
  if (city) { flyToCity(+city.dataset.city); return; }
  /* the State row: a state frames the map on it (the selection is the
     filter); "All", or the state again, lets it go — back to the whole frame
     from the state's own view, or simply unfiltered while a seat is open */
  const stj = e.target.closest("[data-state]");
  if (stj) {
    const st = stj.dataset.state || null;
    if (st && S.f.st !== st) goState(st);
    else if (S.sel.level === "state") goAus();
    else if (S.f.st) { S.f.st = null; filtersChanged(); }
    return;
  }
  // the Seat type row: a type dims the rest wherever seats are drawn and pools the head's figures
  const clj = e.target.closest("[data-cls]");
  if (clj) {
    const c = clj.dataset.cls || null;
    S.f.cls = c && S.f.cls !== c ? c : null;
    filtersChanged();
    return;
  }
  const fj = e.target.closest("[data-fjump]");
  if (fj) { const ys = FRAME_JUMPS[+fj.dataset.fjump][1]; setYear(ys[ys.length - 1]); return; }
  const tn = e.target.closest("[data-towns]");
  // the Draw row's city-names switch: the map stops (restart) painting town names
  // (flipped in place — rebuilding the strip for one word re-laid it, and the map under it jolted)
  if (tn) {
    S.townsOff = !S.townsOff;
    tn.setAttribute("aria-checked", String(!S.townsOff));
    schedule(); return;
  }
  // its neighbour: the water beneath the map off and on (the same in-place flip)
  const wt = e.target.closest("[data-water]");
  if (wt) {
    S.waterOff = !S.waterOff;
    wt.setAttribute("aria-checked", String(!S.waterOff));
    if (dawnOn()) $("#view").dataset.dry = S.waterOff ? "1" : "";
    schedule(); return;
  }
  const t = e.target.closest("[data-go],[data-lens],[data-view],[data-sort],[data-unit],[data-unseat],[data-unrange],[data-distclose],[data-dist],[data-listbooths],[data-showmap],[data-more],[data-clear],[data-n],[data-flip],[data-seat],[data-house],[data-slens],[data-sgo],[data-draw]");
  if (!t) { if (!e.target.closest(".mp-search")) $("#sugg").hidden = true; return; }
  const m = M();
  if (t.dataset.n != null && t.closest("#sugg")) { chooseSugg(+t.dataset.n); return; }
  if (t.dataset.go != null) {
    const [k, ...rest] = t.dataset.go.split(":"); const v = rest.join(":");
    if (k === "aus") { if (v === "all" && S.f.cls) { S.f.cls = null; if (S.sel.level === "aus") { filtersChanged(); return; } } goAus(); } else if (k === "state") goState(v); else if (k === "div") goDiv(+v, { fly: S.view === "map" }); else if (k === "booth") goBooth(+v, { view: S.view === "chamber" ? "map" : undefined });
    else if (k === "divname") { const i = m.byName.get(v); if (i != null) goDiv(i, { fly: S.view === "map" }); }
    return;
  }
  if (t.dataset.lens) { setLens(t.dataset.lens); return; }
  if (t.dataset.house) { setHouse(t.dataset.house); return; }
  if (t.dataset.slens) { setSenLens(t.dataset.slens); return; }
  if (t.dataset.sgo && SENM) { const [k, v] = t.dataset.sgo.split(":"); selectSen(k === "aus" ? { level: "aus" } : k === "state" ? { level: "state", st: v } : { level: "sen", st: SENM.divs[+v].st, i: +v }); return; }
  if (t.dataset.view) { setView(t.dataset.view); return; }
  if (t.dataset.seat) { if (t.dataset.seat !== seatMode(CM() || M())) { S.seat = t.dataset.seat; startChamberGlide(); renderLegend(); if (dawnOn()) renderStory(true); writeURL(); schedule(); miniCh.dirty = true; } return; }
  if (t.dataset.draw) { setDraw(t.dataset.draw); return; }
  if (t.dataset.flip === "tpp") { S.tppMode = S.tppMode === "swing" ? "share" : "swing"; lensParamChanged(); return; }
  if (t.dataset.flip === "fp") { S.fpMode = S.fpMode === "change" ? "share" : "change"; lensParamChanged(); return; }
  if (t.dataset.flip === "flowsrc") { lensFlip = true; setLens(S.lens === "senpref" ? "flow" : "senpref"); lensFlip = false; return; }
  if (t.dataset.flip === "sen") { S.senMode = senGap() ? "share" : "gap"; lensParamChanged(); return; }
  if (t.dataset.dist) { S.dist = S.dist === t.dataset.dist ? null : t.dataset.dist; renderList(true); return; }
  if (t.hasAttribute("data-distclose")) { S.dist = null; renderList(true); return; }
  if (t.dataset.sort) { const k = t.dataset.sort; const cur = S.sort && S.sort.key === k ? S.sort : null; const col = listCache && listCache.cols.find((c) => c.key === k); S.sort = { key: k, dir: cur ? -cur.dir : col && !col.num ? 1 : -1 }; renderList(true); return; }
  if (t.dataset.unit) { S.listUnit = t.dataset.unit; S.sort = null; S.dist = S.dist; if (S.f.range && S.f.range.unit !== S.listUnit) S.f.range = null; renderList(); renderFilterPill(); schedule(); return; }
  if (t.hasAttribute("data-unseat")) { goState(S.sel.st); return; }
  if (t.hasAttribute("data-unrange")) { S.f.range = null; filtersChanged(); return; }
  if (t.hasAttribute("data-listbooths")) { S.listUnit = "booths"; S.sort = null; if (S.f.range && S.f.range.unit !== "booths") S.f.range = null; setView("list"); return; }
  if (t.hasAttribute("data-showmap")) { setView("map"); fitSelection(700); return; }
  if (t.hasAttribute("data-more")) { $$("[data-extra]", t.parentElement).forEach((r) => (r.hidden = false)); t.remove(); return; }
  if (t.hasAttribute("data-clear")) { S.f = { ...S.f, win: null, margin: null, range: null }; filtersChanged(); return; }
});
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.dataset.opt) { applyOpt(t.dataset.opt, t.value); return; }
  if (t.dataset.fsel) { S.f[t.dataset.fsel] = t.value || null; filtersChanged(); return; }
});
document.addEventListener("keydown", (e) => {
  const sp = e.target.closest && e.target.closest(".ls-spark");
  if (sp && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); sp.click(); }
});
const q = $("#q");
q.addEventListener("input", () => { S.q = q.value; runSearch(); });
q.addEventListener("keydown", (e) => {
  const el = $("#sugg");
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { if (el.hidden || !sugg.length) return; e.preventDefault(); suggAt = (suggAt + (e.key === "ArrowDown" ? 1 : -1) + sugg.length) % sugg.length; $$("button", el).forEach((b) => b.setAttribute("aria-selected", String(+b.dataset.n === suggAt))); $(`button[data-n="${suggAt}"]`, el)?.scrollIntoView({ block: "nearest" }); }
  else if (e.key === "Enter") { if (S.view !== "list" && suggAt >= 0) { e.preventDefault(); chooseSugg(suggAt); } }
  else if (e.key === "Escape") { el.hidden = true; q.blur(); }
});
q.addEventListener("focus", () => { if (S.q.trim().length >= 2 && S.view !== "list") runSearch(); });
// with the pointer over the lens row the arrows walk the lenses, not the years;
// on a phone the row scrolls horizontally, the All-polls menubar way
let lensHover = false;
$("#lenses").addEventListener("pointerenter", () => { lensHover = true; });
$("#lenses").addEventListener("pointerleave", () => { lensHover = false; });
document.addEventListener("keydown", (e) => {
  // Dawn's shared filter owns its trigger and listbox keys, just as the panel's menus do below.
  if (e.target.closest && e.target.closest(".fd-trigger,.fd-pop")) return;
  const baseWrap = e.target.closest && e.target.closest(".lg-bmenu");
  if (baseWrap) {
    // (the Base menu and every other panel menu — Draw, the filters, a census picker — walk alike)
    const menu = baseWrap.querySelector(".st-scm"), trigger = baseWrap.querySelector("[data-basis-trigger], [data-lg-trigger]");
    const isBase = !!(trigger && trigger.hasAttribute("data-basis-trigger"));
    const shut = () => { if (isBase) closeBaseMenu(); else closePanelMenus(); };
    if (e.key === "Escape") { e.preventDefault(); shut(); trigger?.focus(); return; }
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
      e.preventDefault();
      if (menu.hidden) { if (isBase) openBaseMenu(); else openPanelMenu(baseWrap); }
      else {
        const items = [...menu.querySelectorAll("button:not(:disabled)")], at = items.indexOf(document.activeElement);
        const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : (at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        items[next]?.focus();
      }
      return;
    }
    if (e.key === "Tab") { shut(); trigger?.focus(); }
    return;
  }
  const typing = e.target.closest && e.target.closest("input,select,textarea");
  if (e.key === "/" && !typing) { e.preventDefault(); q.focus({ preventScroll: true }); q.scrollIntoView({ block: "nearest", behavior: "smooth" }); return; }
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Escape") {
    if (senOn() || dmSenMap()) { const s = S.ssel; if (s.level === "sen") selectSen({ level: "state", st: s.st }); else if (s.level === "state") selectSen({ level: "aus" }); }
    else goUp();
  }
  // A focused chart toggle keeps its native keyboard activation.
  if (e.key === " " && e.target.closest("[data-vt-mode],[data-vt-party]")) return;
  if (e.key === "b") { if (S.view === "map" && !$("#zback").hidden) { e.preventDefault(); $("#zback").click(); } }
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); (lensHover ? walkLens : walkYear)(e.key === "ArrowRight" ? 1 : -1); }
  if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); walkLane(e.key === "ArrowDown" ? 1 : -1); }
});
$("#zin").addEventListener("click", () => zoomBy(1.8));
$("#zout").addEventListener("click", () => zoomBy(1 / 1.8));
$("#zback").addEventListener("click", () => (dawnOn() && (!FS.on || dmSenMap()) ? dmBack() : goAus()));
function themeChanged() {
  TH = readTheme(); buildRamps(); hatchCanvas = null; recolor(false); renderLegend(); renderStory(true); renderTimeline();
  if (S.view === "list") renderList(true);
  schedule();
}
// the site's theme switch sets sh-light / sh-dark on <html> (site-shell.js), Dawn's menu sets data-theme; "auto" follows the system
new MutationObserver(() => { if (TH && TH.dark !== isDark()) themeChanged(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (TH && TH.dark !== isDark()) themeChanged(); });
new ResizeObserver(() => resize()).observe($("#stage"));
new ResizeObserver(() => { renderTimeline(); }).observe($("#time"));
let storyW = 0;
new ResizeObserver((es) => { const w = es[0].contentRect.width; if (Math.abs(w - storyW) > 1) { storyW = w; paintMiniChamber(); hydrateDists(); } }).observe($("#story"));
let cullRaf = 0;
addEventListener("scroll", () => { if (!cullRaf) cullRaf = requestAnimationFrame(() => { cullRaf = 0; updateCanvasVis(); }); }, { passive: true });

/* once the page is up, the nearest elections load in the background — nearest
   timeline stops first, one idle slice at a time and paced a breath apart — so
   a timeline jump, a chamber switch or the Senate lens finds its data already
   here. Skipped where the connection asks to save data (the timeline's hover
   preload still covers a stop the reader nears); a year's failed fetch drops
   its record so a real click tries it again. The Handbook years never ride this
   loop — their lossless geometry is 6.5–19MB a year, fetched only on hover/click
   demand. Two brakes keep this a polite background job: it stops when the frame
   cache is full (FRAME_CAP), and each stop's hi geometry waits for a real visit
   (warmHi) — fetching and building every stop's hi Path2D set here was the
   2026-10 idle-time long-task storm (≈15s of main-thread jank in the first
   minute) and most of the page's half-gigabyte heap */
const idleSlice = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 900));
const PRELOAD_GAP = 1800;
function preloadYears() {
  const conn = navigator.connection || {};
  if (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || "")) return;
  const at = YEARS.indexOf(S.year);
  const stops = YEARS.filter((y) => !Y[y] && !HANDBOOK_YEARS.has(y)).sort((a, b) => Math.abs(YEARS.indexOf(a) - at) - Math.abs(YEARS.indexOf(b) - at));
  // (the reader waiting on an election of their own: theirs goes first, alone)
  const later = (fn) => setTimeout(fn, 500);
  const senateLane = () => {
    // the chambers' lane, cheap beside the years: every Senate (~7KB each) and
    // its floor, then the Senate-vote lens files (the AEC served no 2004 count),
    // one at a time - all twelve at once (~1.3MB) slowed whichever election the
    // reader opened meanwhile by half again
    loadSenates().catch(() => {});
    loadSenateFloor().catch(() => {});
    const ks = SEN_YEARS.filter((sy) => { const k = svYear(sy); return k != null && k !== 2004; });
    const one = () => {
      if (ywait) return void later(one);
      const sy = ks.shift();
      if (sy != null) loadSenateVote(sy, true).catch(() => {}).then(() => idleSlice(() => setTimeout(one, 400)));
    };
    one();
  };
  const next = () => {
    if (ywait) return void later(next);
    const y = frameLoad() < FRAME_CAP ? stops.shift() : null;
    if (y != null && Y[y]) return void next(); // the reader got there first
    if (y != null) return void loadYear(y, true).catch(() => { if (Y[y] && !Y[y].divs) delete Y[y]; }).then(() => idleSlice(() => setTimeout(next, PRELOAD_GAP)));
    senateLane();
  };
  idleSlice(next);
}

/* the state each capital sits in, named the short way (NSW Vic Qld WA SA Tas ACT NT) */
const STATE_ABBR = { NSW: "NSW", VIC: "Vic", QLD: "Qld", WA: "WA", SA: "SA", TAS: "Tas", ACT: "ACT", NT: "NT" };

/* the "View elections" strip under the timeline: each jurisdiction's newest frame —
   its names in a row, or on a phone one menu (the row wrapped to three lines there) */
function renderFrames() {
  const el = $("#frames-jump"); if (!el) return;
  const cur = FRAME_JUMPS.findIndex(([, ys]) => ys.includes(S.year));
  if (el.dataset.k === String(cur)) return;
  el.dataset.k = String(cur);
  el.innerHTML = `<b>View elections</b>${FRAME_JUMPS.map(([n], k) => `<button type="button" data-fjump="${k}"${k === cur ? ' class="on"' : ""}>${n}</button>`).join("")}<span class="mp-fj-menu">${lgMenu("fjump", FRAME_JUMPS.map(([n], k) => [String(k), n]), String(cur), "View elections")}</span>`;
}
// the strip mirrors the year-walk's lane order (LANES in app-1-base), one row
// per jurisdiction the map carries frames for — since the TAS/ACT frames
// joined, it offers Tasmania and the ACT too
const FRAME_JUMPS = [["Federal", YEARS_FED], ["Victoria", YEARS_VIC], ["New South Wales", YEARS_NSW], ["Queensland", YEARS_QLD], ["Tasmania", YEARS_TAS], ["the ACT", YEARS_ACT], ["South Australia", YEARS_SA], ["Western Australia", YEARS_WA], ["Northern Territory", YEARS_NT]];

/* =============================== boot =============================== */
(async () => {
  TH = readTheme(); buildRamps();
  const selFromURL = readURL();
  renderLenses();
  $$(".mp-views .rd-tab").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.view === S.view)));
  renderFrames();
  const meta = loadLegendMeta();
  showLoading(true);
  try { await Promise.all([loadYear(S.year), meta, ...(dawnOn() ? dmNeeds(S.year) : []), dawnOn() ? null : S.lens === "senate" || (S.lens === "senpref" && svYear(S.year) != null) ? Promise.all([loadSenateDeck(S.year), loadSenatePrefsPair(S.year), loadSenatePair(S.year), loadSenateFloor()]) : null, !dawnOn() && S.lens === "senpref" && svYear(S.year) == null ? loadSenatePrefsPair(S.year) : null, S.axis !== "AC" && S.lens === "tpp" && AXIS_FRAMES[S.year] != null && !STATE_YEARS.has(S.year) ? loadSenatePrefs(AXIS_FRAMES[S.year]) : null]); } catch (err) { console.error("Map data load failed", err.stack || err); showLoading(true, "The map’s data didn’t load. Reload the page to try again."); return; }
  warmHi(S.year); // the landing frame earns its hi geometry at once; every other frame's waits for its first visit
  Y[S.year].viewedAt = performance.now();
  // a deep-linked birthplace picks what the year's own menu can't print
  // (England on 2013): clamp before the first render, at the model —
  // never inside loadYear (idle preloads of every year mustn't touch S)
  const bmc = M();
  if (S.cob != null && bmc && !(bmc.cobKeys || []).includes(S.cob)) S.cob = null;
  if (bmc && !(bmc.relKeys || []).includes(S.rel)) S.rel = (bmc.relKeys || [])[0] || "norel";
  if (bmc && !(bmc.tenKeys || []).includes(S.ten)) S.ten = (bmc.tenKeys || [])[0] || "mort";
  if (bmc && !(bmc.ancKeys || []).includes(S.anc)) S.anc = (bmc.ancKeys || [])[0] || "english";
  if (bmc && !bmc.ancKeys && S.index === LENS_ANC) S.index = "irsad";
  if (bmc && !(bmc.occKeys || []).includes(S.occ)) S.occ = (bmc.occKeys || [])[0] || "socprof";
  if (bmc && !bmc.occKeys && S.index === LENS_OCC) S.index = "irsad";
  // Industry's era-gap clamps, the select lenses' way: an option the
  // frame's print never offers lands its first division; a frame with
  // no industry lane at all (the '91-side stats era and res-2001's
  // frozen statistics-era print) never carries the menu
  if (bmc && !(bmc.indKeys || []).includes(S.ind)) S.ind = (bmc.indKeys || [])[0] || "ag";
  if (bmc && !bmc.indKeys && S.index === LENS_IND) S.index = "irsad";
  if (bmc && !bmc.relKeys && S.index === LENS_REL) S.index = "irsad";
  if (bmc && !bmc.tenKeys && S.index === LENS_TEN) S.index = "irsad";
  if (bmc && !(bmc.marKeys || []).includes(S.mar)) S.mar = (bmc.marKeys || [])[0] || "marr";
  if (bmc && !bmc.marKeys && S.index === LENS_MAR) S.index = "irsad";
  if (bmc && !ageViews(bmc).includes(S.ageMode)) S.ageMode = ageViews(bmc)[0] || "med";
  // yesterday's hash on a statistics-era frame: the schooling read falls
  // back to University educated, the era's only education lane
  if (bmc && bmc.hasLane && S.index === LENS_EDU && bmc.hasLane[S.eduMode] === false) S.eduMode = EDU_MODES.find((k) => bmc.hasLane[k] !== false) || "uni";
  // a family read the boot frame's era never printed falls back the same way
  if (bmc && bmc.hasLane && S.index === LENS_FAM && bmc.hasLane[S.famMode] === false) S.famMode = FAMC_MODES.find((k) => bmc.hasLane[k] !== false) || "u15";
  // the immigration read's too — its Ancestry view gating on the boot
  // frame's ancestry table the same way
  if (bmc && S.index === LENS_IMM && ((S.immMode === "anc" && !(bmc.ancKeys && bmc.ancKeys.length)) || (S.immMode !== "anc" && bmc.hasLane && bmc.hasLane[S.immMode] === false))) S.immMode = IMM_MODES.find((k) => k === "anc" ? !!(bmc.ancKeys && bmc.ancKeys.length) : !bmc.hasLane || bmc.hasLane[k] !== false) || "lang";
  if (dawnOn()) { dmSettle(); try { await Promise.all(dmNeeds(S.year)); } catch (e) { S.house = "reps"; S.lens = "winner"; } syncSenate(); }
  else if (S.house === "senate") { try { await Promise.all([loadSenateFloor(), loadSenate(S.year)]); syncSenate(); applySenFromURL(); loadSenates(); } catch (e) { S.house = "reps"; } }
  showLoading(false);
  $("#mp-meta").textContent = metaLine(); holdEyebrow();
  recolor(false);
  resize();
  const view = S.view; S.view = "map"; if (view !== "map") setView(view, true);
  renderLenses();
  morph = null; // landing mid-state is not a transition between views
  $("#view").classList.toggle("v-list", S.view === "list");
  $("#view").classList.toggle("v-chamber", S.view === "chamber");
  if (!applySelFromURL(selFromURL)) goAus({ fly: false });
  if (dawnOn() && S.house === "senate" && senFromURL) { applySenFromURL(); if (!STATE_YEARS.has(S.year) && S.ssel.level !== "aus") goState(S.ssel.st, { fly: false }); renderStory(true); }
  { const at = new URLSearchParams(location.hash.slice(1)).get("at"); if (at && islOf(M(), at)) S.sel = { ...S.sel, isl: at }; }
  fitSelection(0, true); // frame the map's transform even when the page opened on the chamber
  urlReady = true; writeURL();
  renderLegend(); updateHint(); renderTimeline(); renderBack();
  $("#zoomer").dataset.view = S.view; $("#zoomer").hidden = S.view === "list";
  if (fsFromURL) fsEnter({ native: false, push: false, animate: false });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { schedule(); renderTimeline(); paintMiniChamber(); ebHeights.clear(); holdEyebrow(); });
  window.__map = { S, Y, SF, AR, setHouse, selectSen, dmGo, get SENM() { return SENM; }, get dmHits() { return dmHits; }, setDraw, setAxis, axisOf, axisArea, surfaceAt, surfaceData, surfaceEngine, surfaceReason, readingKey, tipFor, balloonSet, balloonLevel, undrawnOf, estBooths, drawOf, areasHit, areasValue, areasLane, areasVintage, M, walk(dir, y) { walkAim(y); walkYear(dir, true); }, walkLane, select, goDiv, goBooth, goState, goAus, setLens, setView, setYear, get T() { return T; }, get townPick() { return townPick; }, get townHitsNow() { return townHits.map((h) => h.slice()); }, get urbanOk() { return townPick >= 0 && !!urbanEntry(townPick); }, get projDrift() { const m = M(), ll = [115.8614, -31.9522], a = proj(ll), b = m.proj(ll); return [proj === m.proj, +((a[0] - b[0]) * T.k).toFixed(1), +((a[1] - b[1]) * T.k).toFixed(1)]; }, get townsDrawn() { return [...townSince.keys()].map((i) => PLACES[i][0]); }, get HOME() { return HOME; }, get ymorph() { return ymorph; }, get seaDrawn() { return [...seaSince.keys()]; },
    get away() { return away; },
    get dmChamber() { return dmChamberNow(); },
    fs: { enter: (o) => fsEnter(o), exit: (o) => fsExit(o), play: () => fsPlay(), stop: () => fsStop(), panel: (v) => fsPanel(v), sheet: (v) => fsSheet(v), get on() { return FS.on; }, get ins() { return { ...FS.ins }; }, get playing() { return !!FS.play; }, get native() { return FS.native; }, get px() { return FS.px; }, set px(v) { FS.px = v; Wpx = 0; resize(); } },
    get islands() { return islDrawn.map((c) => ({ key: c.s.key, r: c.r, docked: c.docked, dots: c.dots.map((d) => ({ j: d.j, x: d.x, y: d.y })) })); },
    landAt(px, py) { const m = M(); if (!m) return false; const g = geoOf(m); if (!g || !g.paths) return false; const bx = (px - T.x) / T.k, by = (py - T.y) / T.k; for (let i = 0; i < m.divs.length; i++) { const q = g.bb[i]; if (!q || bx < q[0][0] || bx > q[1][0] || by < q[0][1] || by > q[1][1]) continue; if (hitCtx.isPointInPath(g.paths[i], bx, by)) return true; } return false; },
    drawNow() { const t0 = performance.now(); frame(t0); if (raf) { cancelAnimationFrame(raf); raf = 0; } return performance.now() - t0; },
    panBy(dx, dy) { return panPx(dx, dy); },
    view(ll, k) { const p = proj(ll); d3.select(canvas).call(zoom.transform, d3.zoomIdentity.translate(Wpx / 2 - p[0] * k, Hpx / 2 - p[1] * k).scale(k)); } };
  preloadYears();
})();
