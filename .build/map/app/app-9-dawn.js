/* =============================== the Dawn page ===============================
   /dawn/electoral-map/ (.build/dawn/template-emap.html) runs this same map under
   html.mp-dawn, in its own layout and with its own controls and figures
   (app-9b-dawn-card.js, app-9c-dawn-senate.js, app-9d-dawn-ui.js); here the canvas takes
   Dawn's colours, and the page is told what's up. Declarations only: boot calls
   these before this part has run. */
function dawnOn() { return typeof document !== "undefined" && document.documentElement.classList.contains("mp-dawn"); }
// Dawn's warm paper, indigo ink and party colours (template.html's :root), over readTheme's
function dawnTheme(T) {
  const dk = T.dark, h = (light, dark) => hex(dk ? dark : light);
  T.bg = h("#fbf6f1", "#14132a"); T.surface = h("#fffbf7", "#1b1a34");
  T.ink = h("#1d1b33", "#f3eee8"); T.ink2 = h("#4a4660", "#cbc6d6"); T.ink3 = h("#686477", "#a39fb3");
  T.faint = h("#c9bfb4", "#4a4764"); T.line = h("#e8e0d7", "#2a2843"); T.line2 = h("#efe8e0", "#232139");
  const P = dk
    ? { alp: "#e65548", lnp: "#5b88e4", grn: "#23906a", onp: "#d6762a", ind: "#2bb3a6", csa: "#a07ccb", oth: "#8f8aa3", nxt: "#d6762a", dem: "#2bb3a6" }
    : { alp: "#cf3a2f", lnp: "#2a5cb4", grn: "#1d7a52", onp: "#dc6a16", ind: "#14a3a0", csa: "#7e52a8", oth: "#8d8799", nxt: "#dc6a16", dem: "#10998d" };
  T.party = {}; for (const k in P) T.party[k] = hex(P[k]);
  T.mid = h("#e6dfe4", "#3a3753"); T.nodata = h("#efe9e2", "#211f39"); T.hatch = h("#c9bfb4", "#4a4764");
  T.seam = dk ? T.bg : [255, 255, 255]; T.seamA = dk ? 0.7 : 0.9;
  T.coast = h("#8b8498", "#8d89a8"); T.state = h("#2b2844", "#e4e0ee");
  T.floor = h("#f4ece4", "#1d1c36");
  // the sea is the morning sky's own pale blue-violet; at night, the sky's navy
  T.sea = h("#ecebf6", "#0d1230"); T.seaLine = h("#d6d6ec", "#232a54");
  T.seaMark = h("#8d8cb4", "#6e76a8"); T.seaInk = h("#5f628f", "#9aa3d4");
}
// the Election menu's wording: federal keeps "2025 election" / "Today"; a state's frame says whose it is
function dawnYearLabel(y, name) {
  if (!STATE_YEARS.has(y)) return y === "now" ? "Today" : y + " election";
  const n = name.replace(/^the /, "");
  return isNowY(y) ? n + " today" : n + " 20" + String(y).slice(-2) + " election";
}
// the same in the room a phone's bar has: "2025", "Vic 2026", "NSW today"
function dawnYearShort(y) {
  if (!STATE_YEARS.has(y)) return y === "now" ? "Today" : String(y);
  return STATE_SHORT[stOfYear(y)] + (isNowY(y) ? " today" : " 20" + String(y).slice(-2));
}
/* a state election's houses for the page's opening, which has only the federal Parliament's to itself: each one's seats
   by party, and the lower's change, as the card beside the map gives them */
function dawnParl(m) {
  const y = m.year; if (!STATE_YEARS.has(y)) return null;
  const st = stOfYear(y), now = isNowY(y), { N, cnt, idx } = areaStats(m, "AUS"), base = dmBase(m, "AUS", null, idx, cnt), sm = SENY[y];
  if (dmHasUpper(y) && !sm && !dmAsked.has("p" + y)) { dmAsked.add("p" + y); loadSenate(y).then(() => { if (M() === m) dawnTell(); }).catch(() => dmAsked.delete("p" + y)); }
  const six = (c) => { const o = { alp: 0, lnp: 0, grn: 0, onp: 0, ind: 0, oth: 0 }; for (const f in c) o[f in o ? f : "oth"] += c[f]; return o; };
  const was = base ? six(base.c) : null, had = was && sum(Object.values(was)), late = sm && Math.abs(new Date(sm.asOf) - new Date(m.res.date)) > 9e9;
  return {
    label: dawnYearLabel(y, STATE_NAME[st]), now, lnp: [coalW(1), dmFam("lnp")],
    when: (now ? `${cap(STATE_POSS[st])} ${dmLower(m)} as it sits today` : `${cap(STATE_NAME[st])} in ${monthYear(m.res.date)}${late ? `, with the Council as it sat in ${monthYear(sm.asOf)}` : ""}`)
      + (!was ? "" : now ? `; the small figures are the change since the ${dmYr(NOW_OF[y])} election` : `; the small figures are the change from ${dmYr(base.y)}${had !== N ? `, when there were ${had} seats` : ""}`),
    lower: { name: "Assembly", total: N, seats: six(cnt), was },
    upper: sm ? { name: "Council", total: sm.seatsN, seats: six(senCounts(sm)), asOf: sm.asOf, source: sm.src } : null,
  };
}
/* each rebuild of the key: the panel's own controls are drawn afresh from the state (dmChrome, app-9d-dawn-ui.js),
   the notes the figures need go under them, and the page hears which election is up. The engine's key stays
   whole, out of sight, for full screen's panel */
function dawnSync() {
  if (!dawnOn() || (FS.on && !FS.leaving)) return;
  const el = $("#legend"), m = M(); if (!el || !m) return;
  dmPut($("#dm-notes"), [dmCaveat(m), dmDrawn(m)].filter(Boolean).map((t) => `<p class="lg-note">${t}</p>`).join(""));
  dmChrome();
  dawnTell();
}
function dawnTell() {
  const m = M(), s = S.sel;
  document.dispatchEvent(new CustomEvent("dawn-map", { detail: {
    year: S.year, soon: dmSoon.y, lanes: FRAME_JUMPS.map(([name, ys]) => ({ name, ys: [...ys].reverse().map((y) => [y, dawnYearLabel(y, name), dawnYearShort(y)]) })),
    parl: dawnParl(m), house: S.house, lens: S.lens, view: S.view, level: s.level, seat: s.level === "div" || s.level === "booth" ? dn(m.divs[s.div].n) : "",
  } }));
}
