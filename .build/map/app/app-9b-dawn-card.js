/* =============================== the Dawn card: the figures ===============================
   On the Dawn page (.build/dawn/template-emap.html) the map and its figures are one panel. The
   tabs choose what both show, and this part prints the card's side of it for the place chosen:
   the country, a state, a seat or a polling place. Each tab prints its own parts and no others.
   One bar draws every chamber (dmComp) and one row serves every list (dmRow), so the House and
   the upper house read alike. The upper house's own tabs are in app-9c-dawn-senate.js; the bar
   over the map, the tabs, the menus and the key are in app-9d-dawn-ui.js.
   None of it runs on /map/. Function declarations where boot could reach them early. */

/* ----- small pieces ----- */
// across a chamber: Labor from the left, the crossbench, then One Nation and the Coalition from the right
const DM_ACROSS = ["alp", "grn", "ind", "oth", "csa", "onp", "lnp"];
const DM_LIST = ["alp", "lnp", "grn", "onp", "ind", "csa", "oth"];
// the right as a label: what the state's own parties are called, short enough for a table's row
function dmCoal() { return isNSW() || isVic() ? "Coalition" : isQld() ? "LNP" : isNT() ? "Country Liberals" : isWA() ? "Lib/Nat" : "Liberals"; }
const dmFam = (f) => famLeg(f);
const dmPair = (v, a, b) => `<span class="tr two" aria-hidden="true"><i style="width:${clamp(v, 0, 100).toFixed(2)}%;${swc(a)}"></i><i style="flex:1;${swc(b)}"></i><u></u></span>`;
const dmSigned = (d) => (d == null ? "" : d ? `${d > 0 ? "+" : "−"}${Math.abs(d)}` : "no change");
// a section: its heading, what the figures are, the figures
function dmSec(title, body, note, cls) {
  return body ? `<section class="dm-sec${cls ? " " + cls : ""}"><h3>${title}${note ? ` <small>${note}</small>` : ""}</h3>${body}</section>` : "";
}
const dmBtn = (attr, label) => `<button type="button" class="dm-btn" ${attr}>${label}</button>`;
/* a chamber as one bar. The middle is the majority for whichever side crosses it, since Labor's
   seats run in from the left and the Coalition's from the right */
function dmComp(cnt, N, o = {}) {
  const fams = DM_ACROSS.filter((f) => cnt[f]), need = Math.floor(N / 2) + 1, what = o.need || "for a majority";
  const aria = `${fams.map((f) => `${dmFam(f)} ${cnt[f]}`).join(", ")}${o.vacant ? `, vacant ${o.vacant}` : ""}${o.line === false ? "" : `; ${need} ${what}`}`;
  /* the figure sits in its own stretch of the bar where there's room to read it, and in the longer part of
     it where the majority's mark crosses the middle of the figure */
  const mark = o.line !== false, tot = N; let at = 0;
  const seg = (f) => {
    const a = at / tot, w = cnt[f] / tot; at += cnt[f];
    if (w < (o.small ? 0.075 : 0.05)) return `<i style="flex:${cnt[f]} 1 0;${swc(f)}"></i>`;
    const cross = mark && Math.abs(a + w / 2 - 0.5) < 0.045 && a < 0.5 && a + w > 0.5, left = 0.5 - a, right = a + w - 0.5;
    if (cross && Math.max(left, right) < 0.05) return `<i style="flex:${cnt[f]} 1 0;${swc(f)}"></i>`;
    return `<i${cross ? ` class="${left >= right ? "l" : "r"}"` : ""} style="flex:${cnt[f]} 1 0;${swc(f)}${cross ? `;--w:${((100 * Math.max(left, right)) / w).toFixed(1)}%` : ""}"><b>${cnt[f]}</b></i>`;
  };
  const goal = o.need ? `${need} ${what}` : `${need} of ${N} ${what}`;
  const vac = o.vacant ? `<i class="vac" style="flex:${o.vacant} 1 0"></i>` : "";
  return `<div class="dm-comp${o.small ? " sm" : ""}" role="img" aria-label="${esc(aria)}"><div>${fams.filter((f) => f !== "lnp").map(seg).join("")}${((at += o.vacant || 0), vac)}${cnt.lnp ? seg("lnp") : ""}</div>${o.line === false ? "" : `<u><span>${goal}</span></u>`}</div>`;
}
// its parties: name, seats, and the change since the count before
const dmVac = (n, wrap) => (n ? wrap(`<i class="vac"></i>Vacant`, n) : ""); // (a seat empty that day)
function dmParties(cnt, base, empty) {
  const fams = DM_LIST.filter((f) => cnt[f] || (base && base[f] > 0));
  return `<ul class="dm-ps">${fams.map((f) => `<li><span><i style="${swc(f)}"></i>${dmFam(f)}</span><b>${cnt[f] || 0}</b>${base ? `<small>${dmSigned((cnt[f] || 0) - (base[f] || 0))}</small>` : ""}</li>`).join("")}${dmVac(empty, (t, n) => `<li><span>${t}</span><b>${n}</b></li>`)}</ul>`;
}
// the same on one line, for the chamber that isn't the card's own
const dmInline = (cnt, empty) => `<p class="dm-in">${DM_LIST.filter((f) => cnt[f]).map((f) => `<span><i style="${swc(f)}"></i>${dmFam(f)} <b>${cnt[f]}</b></span>`).join("")}${dmVac(empty, (t, n) => `<span>${t} <b>${n}</b></span>`)}</p>`;
/* one row of any list: a name (and a line under it), a track, a figure (and its change). attr makes
   it a button; sw is a swatch, the place's own colour on the map */
function dmRow(r) {
  const tag = r.attr ? "button" : "div";
  return `<${tag} class="dm-row${r.cls ? " " + r.cls : ""}"${r.attr ? ` type="button" ${r.attr}` : ""}${r.extra ? " data-extra hidden" : ""}${r.on != null ? ` aria-pressed="${!!r.on}"` : ""}><span class="nm">${r.sw ? `<i style="background:${r.sw}"></i>` : ""}<span>${r.nm}${r.sub ? `<small>${r.sub}</small>` : ""}</span></span>${r.tr ?? ""}<span class="v">${r.v ?? ""}</span>${r.d != null ? `<span class="d">${r.d}</span>` : ""}</${tag}>`;
}
const dmRows = (rows, cls, attr) => (rows.length ? `<div class="dm-rows${cls ? " " + cls : ""}"${attr ? " " + attr : ""}>${rows.map(dmRow).join("")}</div>` : "");
// a list that opens: the rest of it waits behind a button
const dmMore = (what) => dmBtn("data-dmmore", what);
const dmSeatName = (m, d) => `${ds(d.n)}${STATE_YEARS.has(m.year) || S.sel.level !== "aus" ? "" : ` <em>${STATE_SHORT[d.st]}</em>`}`;

/* ----- which tab, which place ----- */
function dmCard(m) {
  const s = S.sel;
  if (S.house === "senate" && S.lens === "winner") return dmMembersCard(m);
  if (s.level === "booth") return dmPlaceCard(m, s.booth);
  if (s.level === "div") return dmSeatCard(m, s.div);
  return dmAreaCard(m, s.level === "state" ? s.st : "AUS");
}
function dmStory(force) {
  const m = M(); if (!m) return;
  const s = S.sel, ss = S.ssel;
  const key = [S.year, S.house, S.lens, S.senLens, ss.level, ss.st, ss.i, S.draw, S.axis, S.tppMode, S.fpMode, S.senMode, S.party, S.from, S.vs, S.spPair, S.spFrom, S.index, S.view, s.level, s.st, s.div, s.booth, filtersKey()].join("|");
  if (!force && key === storyKey) return;
  const was = storyKey;
  storyKey = key;
  const el = $("#story"), c = dmCard(m);
  el.dataset.lens = S.house === "senate" ? "senate" : S.lens;
  el.dataset.view = s.level;
  el.innerHTML = `<header class="dm-hed"><h2 id="map-h">${c.hed}</h2>${c.by ? `<p class="dm-by">${c.by}</p>` : ""}${c.dek ? `<p class="dek">${c.dek}</p>` : ""}</header>${c.body || ""}`;
  hydrateDists();
  dmPaintTiles();
  dmAsk(m);
  if (dmReady) { dmTrail(m); dmSight(); } // (a senator picked in the chamber redraws no key)
  if (FS.on) fsStory(was !== key);
}
/* what the card can use but doesn't wait for: the upper house beside the House's seats, the
   Senate vote beside the primaries. It prints without them, and again once they arrive */
const dmAsked = new Set();
function dmAsk(m) {
  const again = (k, p) => { if (dmAsked.has(k)) return; dmAsked.add(k); p.then(() => { if (M() === m) { syncSenate(); renderStory(true); } }).catch(() => dmAsked.delete(k)); };
  const y = m.year;
  if (S.lens === "winner" && SEN_YEARS.includes(y) && !SENY[y]) again("s" + y, loadSenate(y));
  if ((S.lens === "fp" || S.lens === "senate") && svYear(y) != null && !SV[svYear(y)]) again("v" + y, loadSenateVote(svYear(y)));
}

/* ----- the current reading over a set of seats pooled: [figure, change] ----- */
function dmFlowShare(m, idx, F) {
  let a = 0, t = 0;
  for (const i of idx) { const d = m.divs[i]; if (!flowSeat(d)) continue; for (const f of d.flows) if (f.cand.b === F) { a += d.alpSide === 0 ? f.ta : f.tb; t += f.ta + f.tb; } }
  return t ? (100 * a) / t : null;
}
function dmPool(m, A, idx) {
  const nn2 = (v) => (v == null || !Number.isFinite(v) ? null : v);
  switch (S.lens) {
    case "tpp": return axisNow(m) !== "AC" ? [axisArea(m, idx), null] : S.tppMode === "swing" ? [nn2(A.tppSw), null] : [nn2(A.tpp), nn2(A.tppSw)];
    case "fp": return S.fpMode === "change" ? [nn2(A.fpSw[S.party]), null] : [nn2(A.fp[S.party]), nn2(A.fpSw[S.party])];
    case "flow": return [dmFlowShare(m, idx, S.from), null];
    case "informal": return [nn2(infModeOf(m) === "exhaust" ? A.exhPct : A.infPct), null];
    case "senate": { const r = senArea(m, idx, S.party); return r ? [senGap() ? r.gap : r.sen, null] : [null, null]; }
    case "senpref": { const r = spArea(m, idx); return [r ? r.share : null, null]; }
    case "seifa": return [isDemo() ? nn2(demoAreaShare(A.demo)) : null, null]; // (an area's shares are in percent already; a seat's are not)
  }
  return [null, null];
}
const dmMedian = () => incMed() || ageMed() || arrMed();
// is the reading a gain or a loss, rather than a level?
const dmDelta = () => (S.lens === "tpp" && S.tppMode === "swing") || (S.lens === "fp" && S.fpMode === "change") || (S.lens === "senate" && senGap());
// is it one count shared between two parties? then which two, the first from the left
function dmTwo(m) {
  if (S.lens === "tpp" && S.tppMode !== "swing") return axisNow(m) === "AC" ? ["alp", "lnp"] : SP_PAIRS[axisNow(m)];
  if (S.lens === "flow") return ["alp", S.vs === "onp" ? "onp" : "lnp"];
  if (S.lens === "senpref") return SP_PAIRS[S.spPair];
  return null;
}
// (a scale two parties share runs from Labor, or the first of the pair, on the left: the key, the bars and the spread alike)
const dmFlip = (m) => !!dmTwo(m) || (S.lens === "tpp" && S.tppMode === "swing");
function dmVal(v) {
  if (v == null) return "–";
  if (S.lens === "seifa") return !isDemo() ? String(v) : incMed() ? mny(v) : dmMedian() ? String(Math.round(v)) : `${f1(v)}%`;
  if (dmDelta()) return sgn(v);
  return S.lens === "flow" || S.lens === "senpref" ? `${f0(v)}%` : `${f1(v)}%`;
}
// the track beside a figure: two parties' shares end to end, a gain or loss from the middle, or a bar
function dmTrack(m, v, span) {
  if (v == null) return `<span class="tr"></span>`;
  const two = dmTwo(m);
  if (two) return dmPair(v, two[0], two[1]);
  const c = colorOf(v), P = S.lens === "fp" || S.lens === "senate" ? S.party : null;
  if (dmDelta()) {
    // a swing to Labor runs left, as Labor's side does everywhere; a party's own gain runs right
    const w = clamp((50 * Math.abs(v)) / span, 0, 50), left = S.lens === "tpp" ? v > 0 : v < 0;
    const col = S.lens === "tpp" ? `var(--m-${v > 0 ? "alp" : "lnp"})` : v > 0 ? `var(--m-${P})` : "var(--rule2)";
    return `<span class="tr mid" aria-hidden="true"><i style="${left ? "right" : "left"}:50%;width:${w.toFixed(2)}%;background:${col}"></i><u></u></span>`;
  }
  if (dmMedian()) { const [lo, hi] = demoRange(); return `<span class="tr dot" aria-hidden="true"><i style="left:${(100 * clamp((v - lo) / (hi - lo), 0, 1)).toFixed(1)}%;background:${colCss(c)}"></i></span>`; }
  return `<span class="tr" aria-hidden="true"><i style="width:${clamp((100 * v) / span, 0, 100).toFixed(2)}%;background:${P ? `var(--m-${P})` : S.lens === "seifa" ? colCss(c) : "var(--ink2)"}"></i></span>`;
}
function dmSpan(vals) {
  const top = Math.max(...vals.filter((v) => v != null).map(Math.abs), 0.1);
  return dmDelta() ? Math.max(2, Math.ceil(top)) : top > 40 ? Math.max(50, 10 * Math.ceil(top / 10)) : top > 10 ? 10 * Math.ceil(top / 10) : Math.ceil(top);
}
// what the figure is, in a few words, for the small print beside a heading
function dmWhat(m) {
  const P = S.party;
  switch (S.lens) {
    case "tpp": return S.tppMode === "swing" ? "two-party swing, points" : axisNow(m) === "AC" ? "Labor’s share, and swing" : `${axisCap()[0]}’s share`;
    case "fp": return S.fpMode === "change" ? `${legW(P)}, change in points` : `${legW(P)}, share and change`;
    case "flow": return `${possW(S.from)} preferences to Labor`;
    case "informal": return infModeOf(m) === "exhaust" ? "exhausted ballots" : "informal ballots";
    case "senate": return senGap() ? `${legW(P)}, Senate less House, points` : `${legW(P)}, share of the Senate vote`;
    case "senpref": return `ranking ${spA()} ahead of ${spB()}`;
    case "seifa": return esc(dmIndexLow());
  }
  return "";
}

// did the party the Primary tab is on stand in none of these seats? (no candidate is not a share of nought)
const dmNoSen = (m, d) => { const s = svOf(m); return !!s && !d.by && !(svShare(s.divs[d.n], S.party) > 0); };
const dmAbsent = (d) => (S.lens === "fp" && !(d.fp[S.party] > 0)) || (S.lens === "senate" && dmNoSen(M(), d));
const dmNoStand = () => (S.party === "ind" || S.party === "oth" ? "None stood" : "Didn’t stand");
/* ----- the lists every measured tab shares ----- */
function dmAreaOf(m, st, cls) {
  const A0 = m.areas[st]; if (!A0) return null;
  if (!cls) return { A: A0, idx: A0.idx };
  const idx = A0.idx.filter((i) => m.divs[i].cls === cls); if (!idx.length) return null;
  const A = statClassArea(m, idx); A.demo = demoOf(m, idx);
  // (its changes are read in the seats a party stood in both times: beside a share of every vote there, only where that's nearly all)
  const all = sum(idx.map((i) => m.divs[i].formal)), had = (on) => sum(idx.filter((i) => on(m.divs[i])).map((i) => m.divs[i].formal)) >= 0.95 * all;
  A.fpSw = Object.fromEntries(FAMS.map((f) => [f, had((d) => { const cs = d.c.filter((c) => c.b === f); return cs.length && cs.every((c) => c.sw != null); }) ? A.fpSw[f] : null]));
  if (!had((d) => d.tppSw != null)) A.tppSw = null;
  return { A, idx };
}
const dmSame = (rows) => new Set(rows.filter((r) => r[1] != null).map((r) => `${dmVal(r[1])} ${r[2] == null ? "" : sgn(r[2])}`)).size < 2;
function dmByState(m) {
  if (STATE_YEARS.has(m.year)) return "";
  const cls = clsFilter(m), rows = STATES.map((st) => { const p = dmAreaOf(m, st, cls); return p && !p.idx.every((i) => dmAbsent(m.divs[i])) ? [st, ...dmPool(m, p.A, p.idx)] : [st, null, null]; });
  if (rows.filter((r) => r[1] != null).length < 3 || dmSame(rows)) return "";
  const span = dmSpan(rows.map((r) => r[1])), chg = rows.some((r) => r[2] != null);
  return dmSec("State by state", dmRows(rows.map(([st, v, d]) => ({ attr: `data-go="state:${st}"`, nm: STATE_SHORT[st], tr: dmTrack(m, v, span), v: dmVal(v), d: chg ? (d == null ? "" : sgn(d)) : null })), "short"), chg ? dmWhat(m) : dmLevel(m));
}
function dmByType(m, st) {
  if (STATE_YEARS.has(m.year)) return "";
  const rows = CLS.map((c) => { const p = dmAreaOf(m, st, c); return p ? [c, ...dmPool(m, p.A, p.idx)] : null; }).filter((r) => r && r[1] != null);
  if (rows.length < 2 || dmSame(rows)) return "";
  const span = dmSpan(rows.map((r) => r[1])), chg = rows.some((r) => r[2] != null), none = chg ? rows.filter((r) => r[2] == null).map((r) => CLS_SHORT[r[0]].toLowerCase()) : [];
  return dmSec("By type of seat", dmRows(rows.map(([c, v, d]) => ({ attr: `data-cls="${c}"`, on: S.f.cls === c, nm: CLS_SHORT[c], tr: dmTrack(m, v, span), v: dmVal(v), d: chg ? (d == null ? "–" : sgn(d)) : null })))
    + (none.length ? `<p class="dm-note">No change is given for ${listAnd(none)} seats: some can’t be compared with ${dmPrev(m)}.</p>` : ""), chg ? dmWhat(m) : dmLevel(m));
}
// the seats at each end, each in its colour on the map
function dmEnds(m, idx, n = 5) {
  if (S.lens === "seifa" && !isDemo()) {
    const ys = idx.map((i) => ({ i, q: m.divs[i].seifa[S.index] })).filter((x) => x.q && x.q.pct != null && x.q.v != null).sort((a, b) => b.q.v - a.q.v), k = Math.min(n, Math.floor(ys.length / 2)), note = `${IX_ABBR[S.index]} score; the average area scores 1,000`;
    if (!k) return "";
    const row = (x) => ({ ...dmSeatRow(m, x.i, 0), v: int(Math.round(x.q.v)) });
    if (ys.length <= 2 * n) return dmSec(dmEach(m), dmRows(ys.map(row), "bare"), note);
    return dmSec(dmEach(m), `<div class="dm-two"><div><h4>Highest</h4>${dmRows(ys.slice(0, k).map(row), "bare")}</div><div><h4>Lowest</h4>${dmRows(ys.slice(-k).reverse().map(row), "bare")}</div></div>`, note);
  }
  const xs = idx.map((i) => ({ i, v: divValue(m, i) })).filter((x) => x.v != null && !dmAbsent(m.divs[x.i])).sort((a, b) => b.v - a.v);
  if (dmSame(xs.map((x) => [x.i, x.v]))) return "";
  if (xs.length <= 2 * n) return xs.length > 1 ? dmSec(dmEach(m), dmRows(xs.map((x) => dmSeatRow(m, x.i, x.v)), "bare"), dmLevel(m)) : "";
  const k = Math.min(n, Math.floor(xs.length / 2)), two = dmTwo(m), sw = S.lens === "tpp" && S.tppMode === "swing";
  const best = (f) => `Best for ${f === "alp" ? "Labor" : f === "lnp" ? coalW(0) : f === "onp" ? "One Nation" : "the Greens"}`;
  const [hi, lo] = sw ? ["Biggest swings to Labor", `And to ${coalW(0)}`] : two && S.lens === "tpp" ? [best(two[0]), best(two[1])] : ["Highest", "Lowest"];
  const col = (t, a) => `<div><h4>${t}</h4>${dmRows(a.map((x) => dmSeatRow(m, x.i, x.v)), "bare")}</div>`;
  return dmSec(dmEach(m), `<div class="dm-two">${col(hi, xs.slice(0, k))}${col(lo, xs.slice(-k).reverse())}</div>`, dmLevel(m));
}
// what a list of the seats' own figures shows: the level alone
const dmLevel = (m) => dmWhat(m).replace(/, (share and change|and swing)$/, (t) => (t === ", and swing" ? "" : ", share"));
const dmEach = (m) => (isHareClark(m) ? "Electorate by electorate" : "Seat by seat");
const dmBallots = (m) => (spGvtYear(m.year) != null ? "by the parties’ tickets" : STATE_YEARS.has(m.year) ? "Council ballots" : "Senate ballots");
const dmSeatRow = (m, i, v) => ({ attr: `data-go="div:${i}"`, sw: colCss(m.divCol[i]), nm: dmSeatName(m, m.divs[i]), v: dmVal(v) });
// the spread of a reading over the seats that have it: a party's is over the ones it stood in
function dmSpreadOf(m, idx) {
  const on = idx.filter((i) => divValue(m, i) != null), n = on.length; if (n < 10) return "";
  const party = S.lens === "fp" && idx.every((i) => divValue(m, i) != null || dmAbsent(m.divs[i]));
  return dmSpread(m, "seats", on.map((i) => m.divs[i]), `Across the ${n} seats${n === idx.length ? "" : party ? ` ${subj(S.party)} contested` : S.lens === "tpp" && S.tppMode !== "swing" ? " with a count" : dmDelta() || S.lens === "tpp" ? " with a change on file" : " with a figure"}`);
}
function dmSpread(m, unit, rows, title) {
  if (S.lens === "senpref" && !spOf(m)) return "";
  return `<section class="dm-sec dm-spread"><h3>${title}</h3>${distBlock(m, unit, rows, { compact: true, flip: dmFlip(m) })}</section>`;
}
// a seat's polling places at each end of the reading
function dmPlaces(m, i) {
  const b = m.booth, js = b.byDiv[i];
  const all = `<div class="dm-act">${dmBtn("data-listbooths", `List all ${js.length} polling places`)}</div>`;
  if (S.lens === "winner" || S.lens === "cls") {
    const d = m.divs[i], led = {}; let n = 0;
    for (const j of js) if (b.lead[j]) { led[b.lead[j].n] = (led[b.lead[j].n] || 0) + 1; n++; }
    if (!n) return js.length ? `<section class="dm-sec">${all}</section>` : "";
    const [a, z] = [d.A, d.B].sort((p, q) => (DM_ACROSS.indexOf(p.fam) - DM_ACROSS.indexOf(q.fam)) || 0), [an, zn] = pairNames(a, z);
    return dmSec("Polling places", dmRows([[a, an], [z, zn]].map(([c, t]) => ({ sw: `var(--m-${c.fam})`, nm: ds(t), tr: `<span class="tr" aria-hidden="true"><i style="width:${((100 * (led[c.n] || 0)) / n).toFixed(1)}%;${swc(c.fam)}"></i></span>`, v: String(led[c.n] || 0) }))) + all, `who led in the final count at each`);
  }
  const vals = js.map((j) => ({ j, v: boothValue(m, j) })).filter((x) => x.v != null && !Number.isNaN(x.v) && b.votes[x.j] >= 100).sort((p, q) => q.v - p.v);
  if (vals.length < 6 || dmSame(vals.map((x) => [x.j, x.v])) || (S.lens === "fp" && !(m.divs[i].fp[S.party] > 0))) return js.length ? `<section class="dm-sec">${all}</section>` : "";
  const row = ({ j, v }) => ({ attr: `data-go="booth:${j}"`, sw: colCss(m.boothCol[j]), nm: ds(b.name[j]), sub: votesN(b.votes[j]), v: dmVal(v) });
  return dmSec("Polling places", `<div class="dm-two"><div><h4>Highest</h4>${dmRows(vals.slice(0, 4).map(row), "bare")}</div><div><h4>Lowest</h4>${dmRows(vals.slice(-4).reverse().map(row), "bare")}</div></div><p class="dm-note">Of the places with 100 votes or more. ${dmUnplaced(m, i)}</p>${distBlock(m, "booths", js, { compact: true, flip: dmFlip(m) })}${all}`, dmWhat(m).replace(/, (share and change|and swing)$/, ""));
}

/* ----- the primaries: one table for the House and the Senate together ----- */
// who: { idx } for a set of seats, { d } for a seat, { j } for a polling place. The House's column
// leads under Primary, the Senate's under the Senate's own Vote; a row sets the party the map draws
function dmVotes(m, who) {
  const b = m.booth, s = svOf(m), sen = S.lens === "senate", P = S.party;
  const A = who.idx ? (clsFilter(m) || !who.A ? statClassArea(m, who.idx) : who.A) : null;
  const house = (f) => (A ? A.fp[f] : who.d ? who.d.fp[f] : nn(b.fp[f][who.j]));
  const chg = (f) => { const v = A ? A.fpSw[f] : who.d ? fpChange(m, who.d, f) : null; return v == null || !Number.isFinite(v) ? null : v; };
  const senate = (f) => {
    if (!s || (who.d && who.d.by) || (who.j != null && m.divs[b.d[who.j]].by)) return null;
    if (A) { const r = senArea(m, who.idx, f); return r ? r.sen : null; }
    return svShare(who.d ? s.divs[who.d.n] : s.booths[b.id[who.j]], f);
  };
  const rows = ["alp", "lnp", "grn", "onp", "ind", "oth"].map((f) => ({ f, h: house(f), c: chg(f), s: senate(f) })).filter((r) => r.h > 0.05 || r.s > 0.05);
  const hasS = rows.some((r) => r.s != null), hasC = !!A && rows.some((r) => r.c != null);
  const top = Math.max(...rows.map((r) => Math.max(r.h || 0, r.s || 0)), 1);
  const cell = (v, k) => `<td class="${k}">${v == null || (k !== "c" && !v) ? "–" : k === "c" ? sgn(v) : f1(v)}</td>`;
  const head = (t, k) => `<th scope="col" class="${k}">${t}</th>`;
  const cols = sen ? [["s", "Senate"], ["h", "House"]] : [["h", hasS ? "House" : "Share"], ...(hasC ? [["c", "Change"]] : []), ...(hasS ? [["s", "Senate"]] : [])];
  const lead = cols[0][0];
  return `<table class="dm-vt"><thead><tr><th scope="col" class="p">Party</th><th aria-hidden="true"></th>${cols.map(([k, t]) => head(t, k)).join("")}</tr></thead><tbody>${rows.map((r) => `<tr${r.f === P ? ' class="on"' : ""}><th scope="row" class="p"><button type="button" data-dmp="${r.f}" aria-pressed="${r.f === P}"><i style="${swc(r.f)}"></i>${dmFam(r.f)}</button></th><td class="t" aria-hidden="true"><span class="tr"><i style="width:${((100 * (r[lead] || 0)) / top).toFixed(1)}%;${swc(r.f)}"></i></span></td>${cols.map(([k]) => cell(r[k], k)).join("")}</tr>`).join("")}</tbody></table>`;
}

/* ----- the country, a state or a type of seat ----- */
function dmAreaCard(m, st) {
  const hc = isHareClark(m);
  if (hc && S.lens === "winner") { const c = dmHcArea(m); return { ...c, body: c.body + dmFoot(m) }; }
  const aus = st === "AUS", cls = clsFilter(m), { A, idx, N, cnt } = scopeArea(m, st), stateF = STATE_YEARS.has(m.year);
  const h = dmDated(m, dmAreaWords(m, st, { A, idx, N }));
  let hed = hc ? dmHcText(h.hed) : h.hed, dek = hc ? dmHcText(h.dek) : h.dek, body = "";
  const heads = (window.__dm && window.__dm.heads) || {};
  switch (S.lens) {
    case "winner": {
      const verb = isNowY(m.year) ? "holds" : "won";
      if (!aus || cls) ({ hed, dek } = dmWon(m, st, cls, idx, cnt));
      else {
        if (heads[m.year]) hed = heads[m.year];
        const both = heads[m.year] || Math.max(cnt.alp || 0, cnt.lnp || 0) * 2 < N && !isNowY(m.year);
        // (what has changed since the election is a list of its own, below)
        const gs = dmHolders(m, idx, cnt), usual = gs.slice(0, 2).every((g) => g.k === "alp" || g.k === "lnp");
        dek = [both ? (usual ? crossSentence(m, idx, verb) : dmRest(m, idx, gs.slice(2), verb)) : dmRest(m, idx, gs.filter((g) => g.k !== m.gov), verb), isNowY(m.year) ? "" : h.dek, stateF ? dmHung(m, cnt, N) : ""].filter(Boolean).join(" ");
      }
      const base = dmBase(m, st, cls, idx, cnt), since = base ? `change since ${dmYr(isNowY(m.year) ? NOW_OF[m.year] : base.y)}` : "";
      body += dmSec(cls ? `${CLS_SHORT[cls]} seats` : dmLower(m), dmComp(cnt, N, { line: aus && !cls }) + dmParties(cnt, base && base.c), aus && !cls ? since : `${N} seats${since ? ", " + since : ""}`, "first");
      body += dmMoves(m, idx, false);
      if (!cls) body += dmUpper(m, st);
      body += dmTiles(m, st);
      if (aus && !stateF) body += dmStates(m, cls);
      body += dmClosest(m, idx, aus ? 8 : 10);
      break;
    }
    case "tpp": {
      dek = h.note ?? dek;
      const ax = axisNow(m), two = SP_PAIRS[ax], v = ax === "AC" ? A.tpp : axisArea(m, idx);
      if (Number.isFinite(v) && !(h.partial && S.tppMode === "swing")) {
        const names = ax === "AC" ? ["Labor", coalW(1).replace(/^The /, "")] : axisCap().map((t) => t.replace(/^The /, ""));
        body += `<section class="dm-sec first">${dmCount([names[0], v, two[0]], [names[1], 100 - v, two[1]], ax === "AC" && !h.partial && A.tppSw != null && Number.isFinite(A.tppSw) ? dmSwing(A.tppSw, dmPrev(m)) : "")}</section>`;
      }
      body += dmTiles(m, st) + (aus && !stateF ? dmByState(m) : "") + dmByType(m, st) + dmEnds(m, idx) + dmSpreadOf(m, idx) + dmCast(m, st, false);
      break;
    }
    case "fp": {
      body += `<section class="dm-sec first">${dmVotes(m, { idx, A })}</section>`;
      body += dmTiles(m, st) + (aus && !stateF ? dmByState(m) : "") + dmByType(m, st) + dmEnds(m, idx) + dmSpreadOf(m, idx) + dmCast(m, st, false);
      break;
    }
    case "flow": {
      body += dmSec("Where preferences went", dmFlows(areaFlowRows(m, idx)), "to the final two", "first");
      body += dmTiles(m, st) + (aus && !stateF ? dmByState(m) : "") + dmByType(m, st) + dmEnds(m, idx);
      break;
    }
    case "informal": {
      body += dmTiles(m, st) + (aus && !stateF ? dmByState(m) : "") + dmByType(m, st) + dmEnds(m, idx) + dmSpreadOf(m, idx);
      break;
    }
    case "cls": {
      const by = CLS.map((c) => { const p = dmAreaOf(m, st, c); if (!p) return null; const n = {}; for (const i of p.idx) { const f = holdFam(m.divs[i].hold); n[f] = (n[f] || 0) + 1; } return [c, p, n]; }).filter(Boolean);
      const lead = cls ? null : dmTypeHed(m, by, st);
      if (lead) { hed = lead; dek = ""; } else if (!cls) ({ hed, dek } = dmWon(m, st, null, idx, cnt)); else { hed = dmWon(m, st, cls, idx, cnt).hed; dek = `${CLS_DEF[cls]}, in the AEC’s words.`; }
      body += dmSec("Seats by type", `<div class="dm-types">${by.map(([c, p, n]) => `<button type="button" class="dm-type" data-cls="${c}" aria-pressed="${S.f.cls === c}"><span class="nm"><i style="background:${colCss(TH.cls[CLS.indexOf(c)])}"></i>${CLS_SHORT[c]} <em>${p.idx.length} seats</em></span>${dmComp(n, p.idx.length, { line: false, small: true })}<small>${CLS_DEF[c]}</small></button>`).join("")}</div>`, isNowY(m.year) ? "who holds them" : "who won them", "first");
      if (cls) body += dmClosest(m, idx, 10);
      body += dmTiles(m, st);
      break;
    }
    case "seifa": {
      if (isDemo()) body += dmTiles(m, st) + (aus && !stateF ? dmByState(m) : "") + dmByType(m, st) + dmEnds(m, idx) + dmSpreadOf(m, idx);
      else body += dmTiles(m, st) + dmEnds(m, idx) + dmSpreadOf(m, idx);
      break;
    }
    case "senate": {
      body += `<section class="dm-sec first">${dmVotes(m, { idx, A })}</section>`;
      body += dmTiles(m, st) + (aus ? dmByState(m) : "") + dmByType(m, st) + dmEnds(m, idx) + dmCast(m, st, true);
      break;
    }
    case "senpref": {
      body += dmSec("How each group ranked them", dmFlows(areaSpRows(m, idx)), dmBallots(m), "first");
      body += dmTiles(m, st) + (aus && !stateF ? dmByState(m) : "") + dmByType(m, st) + dmEnds(m, idx);
      break;
    }
  }
  return { hed, dek, body: body + dmFoot(m) };
}
const dmFlows = (html) => (html ? `<div class="dm-flows">${html}</div>` : "");
const dmLower = (m) => (!STATE_YEARS.has(m.year) ? "House of Representatives" : SA_YEARS.has(m.year) || TAS_YEARS.has(m.year) ? "House of Assembly" : "Legislative Assembly");
// the seats these are counted against, or null where nothing earlier is held
function dmBase(m, st, cls, idx, cnt) {
  if (isHareClark(m)) { const b = seatBase(m, st); return b && b.c ? b : null; }
  if (cls || (isNowY(m.year) && st !== "AUS")) { const b = scopeSeatBase(m, null, idx, cnt); return b && b.y != null ? b : null; }
  const b = seatBase(m, st); return b && b.c ? b : null;
}
// "Labor won 41 of 45 inner metropolitan seats and the Coalition 24 of 38 rural ones"
function dmTypeHed(m, by, st) {
  if (by.length < 2) return null;
  const verb = isNowY(m.year) ? "holds" : "won", ends = [by[0], by[by.length - 1]].map(([c, p]) => {
    const cnt = {}; for (const i of p.idx) { const f = holdFam(m.divs[i].hold); cnt[f] = (cnt[f] || 0) + 1; }
    const gs = dmHolders(m, p.idx, cnt), top = gs.filter((g) => g.n === gs[0].n), N = p.idx.length, w = `${CLS_LOWER[c]} seat`, n = gs[0].n;
    return { who: listAnd(top.map((g) => g.who)), each: top.length > 1, set: N === 1 ? `the one ${w}` : n === N ? `${N === 2 ? "both" : `all ${dmNum(N)}`} ${w}s` : `${dmNum(n)} of the ${dmNum(N)} ${w}s` };
  });
  const say = (e) => `${e.who} ${e.each ? `each ${verb === "holds" ? "hold" : "won"}` : dmHas(e.who, verb)} ${e.set}`, where = st === "AUS" ? "" : ` in ${STATE_NAME[st]}`;
  return cap(ends[0].who === ends[1].who ? `${say(ends[0])}${where} and ${ends[1].set}` : `${say(ends[0])}${where}; ${say(ends[1])}`);
}
// two figures facing each other over one bar
function dmCount(a, b, foot2, note) {
  const side = ([n, , f, p], v, r) => `<span class="${r ? "r" : ""}"><em>${ds(n)}</em>${p ? `<small>${esc(p)}</small>` : ""}<b ${tone(f)}>${v}%</b></span>`;
  // (Labor's figure, or the leader's, is the one rounded, as the headings and tables have it; the other is what's left)
  const first = a[0] === "Labor" || a[1] >= b[1];
  return `<div class="dm-count">${note ? `<p>${note}</p>` : ""}<div>${side(a, first ? f1(a[1]) : rest1(b[1]))}${side(b, first ? rest1(a[1]) : f1(b[1]), true)}</div>${dmPair(a[1], a[2], b[2])}${foot2 ? `<p class="f">${foot2}</p>` : ""}</div>`;
}
function dmSwing(s, since) {
  if (s == null || !Number.isFinite(s)) return "";
  return Math.abs(s) < 0.05 ? `No swing${since ? ` since ${since}` : ""}` : `Swing of ${pts(s)} to ${s > 0 ? "Labor" : coalW(0)}${since ? ` since ${since}` : ""}`;
}
// who changed seats since the election: the House's by-elections and moves, or the upper house's
// (one entry's text carries the date its writ issued, which its own date already gives)
const dmPlain = (t) => t.replace(/ \(resignation effective[^)]*\)/, "");
function dmMoves(m, idx, senate, st) {
  if (!isNowY(m.year)) return "";
  const pool = idx && new Set(idx);
  const list = (senate ? (m.senChanges || []).filter((c) => !st || st === "AUS" || c.st === st) : (m.changes || []).filter((c) => pool.has(m.byName.get(c.div)))).slice().reverse();
  if (!list.length) return "";
  const row = (c) => {
    const i = senate && SENY.now ? SENY.now.byName.get(c.who) : null;
    return { attr: senate ? (i == null ? null : `data-sgo="sen:${i}"`) : `data-go="divname:${esc(c.div)}"`, nm: senate ? STATE_SHORT[c.st] : ds(c.div), sub: `${ds(dmPlain(c.text))}.`, v: shortDate(c.date).replace(/ 20(\d\d)$/, " ’$1") };
  };
  return dmSec("Changed since the election", dmRows(list.map(row), "bare say"));
}
/* state by state, both chambers: the House's seats to the length of the bar, and beside them the
   state's senators, a dot each, which every state has twelve of */
function dmStates(m, cls) {
  const sm = SENY[m.year], sen = SEN_YEARS.includes(m.year) && !cls;
  const rows = STATES.map((st) => {
    const idx = m.areas[st].idx.filter((i) => !cls || m.divs[i].cls === cls); if (!idx.length) return "";
    const c = {}; for (const i of idx) { const f = holdFam(m.divs[i].hold); c[f] = (c[f] || 0) + 1; }
    const words1 = DM_LIST.filter((f) => c[f]).map((f) => `${dmFam(f)} ${c[f]}`).join(", ");
    return `<button type="button" class="dm-st" data-go="state:${st}" aria-label="${esc(`${STATE_TITLE[st]}: House, ${words1}${sm ? `; Senate, ${dmSenWords(sm, st)}` : ""}`)}"><span class="nm">${STATE_SHORT[st]}</span>${dmComp(c, idx.length, { line: false, small: true })}${sen ? `<span class="dots">${sm ? dmDots(sm, st) : ""}</span>` : ""}</button>`;
  }).join("");
  return dmSec("State by state", `<div class="dm-sts${sen ? "" : " solo"}"><div class="dm-sth"><span></span><span>House seats</span>${sen ? "<span>Senators</span>" : ""}</div>${rows}</div>`);
}
// the closest seats of the pool: who beat whom, by how many votes
function dmClosest(m, idx, n) {
  if (isHareClark(m)) return "";
  const xs = idx.map((i) => m.divs[i]).filter((d) => d.margin != null).sort((a, b) => a.margin - b.margin);
  if (!xs.length) return "";
  // the finding: how many came inside a point, and the closest of them
  const c0 = xs[0], under = xs.filter((d) => d.margin < 1).length, lead = `${dmNum(c0.votesMargin)} vote${c0.votesMargin === 1 ? "" : "s"}`;
  const say = xs.length < 5 ? "" : `<p class="dm-say">${under ? `${cap(words(under))} seat${under === 1 ? " had a margin" : "s had margins"} under a point; the closest, ${ds(c0.n)}, came down to ${lead}.` : `The closest was ${ds(c0.n)}, won by ${lead}.`}</p>`;
  const k = xs.length <= n + 3 ? xs.length : n, all = xs.slice(0, Math.max(k, Math.min(xs.length, n + 12)));
  // a bar is its margin over the widest on show: the rest of the list, drawn out, lengthens the scale for them all
  const top = (list) => Math.max(list[list.length - 1].margin, 0.5).toFixed(3);
  const sh = (c) => esc(partyName(c.ab, c.pn)).replace(/^Independent$/, "independent");
  const rows = all.map((d, q) => ({ attr: `data-go="div:${d.i}"`, extra: q >= k, nm: `<b>${dmSeatName(m, d)}</b>`, sub: `${cap(sh(d.win))} beat ${sh(d.run)}`, tr: `<span class="tr" aria-hidden="true"><i style="--m:${d.margin.toFixed(3)};${swc(d.win.fam)}"></i></span>`, v: `<b>${tightFmt(d.margin)}</b><small>${int(d.votesMargin)} vote${d.votesMargin === 1 ? "" : "s"}</small>` }));
  return dmSec(xs.length <= n + 3 ? "Every seat, closest first" : "Closest seats", `${say}${dmRows(rows, "close", `style="--top:${top(all.slice(0, k))}" data-top="${top(all)}"`)}<div class="dm-act">${rows.length > k ? dmMore(`Show ${rows.length - k} more`) : ""}${dmBtn('data-view="list"', `List all ${m.divs.length} seats`)}</div>`, "winning margin, points");
}
/* how the votes were cast: each kind of vote's part of the whole, how far the tab's own figure
   among them sat from its figure over all of them, and the count as each kind is added. The
   party is the tab's, so the table has no switches of its own */
function dmCast(m, st, senate) { return dmCastOf(m, vtScope(m, st, senate).divs, senate); }
function dmCastOf(m, divs, senate) {
  if (!divs.length || (senate && !vtBandsFor(m.year, true))) return "";
  const f = S.party === "ind" || S.party === "csa" ? "oth" : S.party, two = !senate && S.lens === "tpp";
  const own = two ? "Labor’s two-party share" : f === "oth" ? "independents’ and others’ share" : `${possW(f)} share`;
  const table = (rows, tot, heads, notes) => dmSec("How votes were cast", `<table class="dm-ct"><thead><tr><th scope="col"><span class="sr">Vote</span></th>${heads.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr><th scope="row">${r[0]}</th>${r.slice(1).map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>${notes.filter(Boolean).map((n) => `<p class="dm-note">${n}</p>`).join("")}`, `${int(tot)} formal${senate ? " Senate" : ""} votes`);
  if (vtBandsFor(m.year, senate)) {
    if (senate) vtSenParty = f; else vtParty = two ? "tpp" : f;
    const { bands, tot } = vtBands(divs, senate); if (!tot) return "";
    const rows = bands.slice().reverse(), all = rows.every((r) => r.skew != null && r.cumulative != null);
    return table(rows.map((r) => [`${cap(r.l.replace(" & absent and other", ", absent, and other").replace(" & other", ", and other").replace(" & ", " and "))}<small>${r.time}</small>`, `${f1(r.share)}%`, ...(all ? [sgn(r.skew), f1(r.cumulative)] : [])]), tot, ["Of all votes", ...(all ? ["Skew", "Running count"] : [])],
      [all ? `Skew is ${own} among these votes less the share overall, in points. The running count adds each kind in turn; on the night they overlapped.` : ""]);
  }
  const { rows, tot, seats2 } = vtRows(divs), lab = rows.some((r) => r.lab != null);
  if (!tot) return "";
  return table(rows.map((r) => [r.l, `${f1((100 * r.v) / tot)}%`, ...(lab ? [r.lab == null ? "–" : f1(r.lab)] : [])]), tot, ["Of all votes", ...(lab ? ["Labor 2PP"] : [])],
    [vtFinding(rows), lab && seats2 < divs.length ? `Labor’s share comes from the ${dmNum(seats2)} of ${dmNum(divs.length)} seats whose final two were Labor and ${coalW(0)}.` : ""]);
}

/* ----- the cities, too small to read on the country ----- */
const DM_TILES = [0, 1, 2, 3, 4, 5, 6, 7];
function dmTiles(m, st) {
  if (STATE_YEARS.has(m.year) || S.view !== "map") return "";
  const ks = st === "AUS" ? DM_TILES : DM_TILES.filter((k) => CITIES[k][1] === st);
  if (!ks.length) return "";
  if (m.divCol && new Set((st === "AUS" ? m.divs : m.divs.filter((d) => d.st === st)).map((d) => String(m.divCol[d.i]))).size < 2) return "";
  if (st !== "AUS") return `<section class="dm-sec dm-city one"><h3>${CITIES[ks[0]][0]}</h3><button type="button" data-city="${ks[0]}" aria-label="Show ${CITIES[ks[0]][0]} on the map"><canvas data-tile="${ks[0]}"></canvas></button></section>`;
  return `<section class="dm-sec dm-city"><h3>The cities</h3><div class="dm-tiles">${ks.map((k) => `<button type="button" data-city="${k}" aria-label="Show ${CITIES[k][0]} on the map"><canvas data-tile="${k}"></canvas><span>${CITIES[k][0]}</span></button>`).join("")}</div></section>`;
}
let dmTileWait = false;
function dmPaintTiles() {
  const m = M(), cs = $$("#story canvas[data-tile]"); if (!m || !m.divCol || !m.geo || !cs.length) return;
  const g = m.geoHi || m.geo, P = m.proj || proj, th = TH;
  // (the finer outlines come a moment after the first paint: the tiles are drawn again with them)
  if (!m.geoHi && !dmTileWait) { const p = warmHi(m.year); if (p && p.then) { dmTileWait = true; p.then(() => { dmTileWait = false; dmPaintTiles(); }, () => { dmTileWait = false; }); } }
  for (const c of cs) {
    const w = c.clientWidth, h = c.clientHeight; if (!w || !h) continue;
    const R = Math.min(devicePixelRatio || 1, 2), [, , [[w0, s0], [e0, n0]]] = CITIES[+c.dataset.tile];
    c.width = Math.round(w * R); c.height = Math.round(h * R);
    const pts4 = [[w0, s0], [w0, n0], [e0, s0], [e0, n0]].map((q) => P(q)), x0 = Math.min(...pts4.map((q) => q[0])), x1 = Math.max(...pts4.map((q) => q[0])), y0 = Math.min(...pts4.map((q) => q[1])), y1 = Math.max(...pts4.map((q) => q[1]));
    const k = Math.max(w / (x1 - x0), h / (y1 - y0)) * 0.94, tx1 = w / 2 - ((x0 + x1) / 2) * k, ty = h / 2 - ((y0 + y1) / 2) * k;
    const q = c.getContext("2d");
    q.fillStyle = css(th.sea); q.fillRect(0, 0, c.width, c.height);
    q.setTransform(R * k, 0, 0, R * k, R * tx1, R * ty); q.lineJoin = "round";
    const bx = [-tx1 / k, -ty / k, (w - tx1) / k, (h - ty) / k], none = hatch(); none.setTransform(new DOMMatrix().scale(1 / (R * k)));
    for (let i = 0; i < m.divs.length; i++) {
      if (!inBox(g.bb[i], bx[0], bx[1], bx[2], bx[3])) continue;
      const col = m.divCol[i], out = filtersOn() && !passes(m, i);
      q.fillStyle = out ? css(towards(col || th.nodata, th.bg, 0.8)) : col ? css(col) : none; q.fill(g.paths[i]);
    }
    q.strokeStyle = css(th.seam, th.seamA); q.lineWidth = 0.9 / k; q.stroke(g.meshDiv);
    q.strokeStyle = css(th.coast, 0.5); q.lineWidth = 0.7 / k; q.stroke(g.coast);
  }
}

/* ----- a seat ----- */
function dmSeatCard(m, i) {
  const hc = isHareClark(m);
  if (hc && S.lens === "winner") return dmHcSeat(m, m.divs[i]);
  const d = m.divs[i], h = dmDated(m, dmSeatWords(m, d), d), prev = dmYr(prevFor(m, d)), stateF = STATE_YEARS.has(m.year);
  let hed = hc ? dmHcText(h.hed) : h.hed, dek = hc ? dmHcText(h.dek) : h.dek, body = "";
  // the final two, Labor's side on the left as everywhere
  const two = () => {
    const flip = DM_ACROSS.indexOf(d.run.fam) < DM_ACROSS.indexOf(d.win.fam);
    const w = [d.win.n, d.winPct, d.win.fam, partyName(d.win.ab, d.win.pn)], r = [d.run.n, 100 - d.winPct, d.run.fam, partyName(d.run.ab, d.run.pn)];
    const sw = d.classic ? dmSwing(d.tppSw, prev) : "";
    return dmCount(flip ? r : w, flip ? w : r, `Margin of ${tightFmt(d.margin)} points, ${int(d.votesMargin)} vote${d.votesMargin === 1 ? "" : "s"}${sw ? `. ${sw}` : ""}.`);
  };
  const tpp = (note) => dmCount(["Labor", d.tpp, "alp"], [coalW(1).replace(/^The /, ""), 100 - d.tpp, "lnp"], dmSwing(d.tppSw, prev) ? `${dmSwing(d.tppSw, prev)}.` : "", note);
  switch (S.lens) {
    case "winner": {
      body += `<section class="dm-sec first">${two()}</section>`;
      if (d.tpp != null && !d.classic) body += dmSec(`Labor against ${coalW(0)}`, tpp(), "the notional count");
      body += dmCandSec(m, d, "First preferences", prev);
      body += dmPlaces(m, i);
      body += dmHistory(m, d, true);
      if (!stateF) body += dmUpper(m, d.st, d);
      break;
    }
    case "tpp": {
      if (axisNow(m) === "AC" && S.tppMode !== "swing" && d.tpp != null && d.classic) dek = "";
      if (axisNow(m) !== "AC") { const v = axisSeat(m, i), pr = SP_PAIRS[axisNow(m)], nm = axisCap().map((t) => t.replace(/^The /, "")); if (v != null) body += `<section class="dm-sec first">${dmCount([nm[0], v, pr[0]], [nm[1], 100 - v, pr[1]], "")}</section>`; }
      else if (d.tpp != null) body += `<section class="dm-sec first">${tpp()}</section>`;
      body += dmHistory(m, d, false);
      body += dmPlaces(m, i);
      if (d.vt) body += dmCastOf(m, [d], false);
      break;
    }
    case "fp": {
      body += dmCandSec(m, d, "Candidates", prev, "first");
      body += dmSec(svYear(m.year) == null || d.by ? "By party" : "The House and the Senate", dmVotes(m, { d }), "first preferences");
      body += dmPlaces(m, i);
      break;
    }
    case "flow": {
      body += dmSec("Where preferences went", dmFlows(dmFlowRows(d.flows, d.A, d.B)), "to the final two", "first");
      body += dmPlaces(m, i);
      break;
    }
    case "informal": body += dmPlaces(m, i); break;
    case "cls": {
      const mates = m.divs.filter((x) => x.cls === d.cls && x.st === d.st && x.i !== i).sort((a, b) => a.n.localeCompare(b.n));
      if (d.cls && mates.length) body += dmSec(`${STATE_POSS[d.st].replace(/^the /, "The ")} other ${CLS_LOWER[d.cls]} seats`, dmRows(mates.map((x) => ({ attr: `data-go="div:${x.i}"`, sw: `var(--m-${holdFam(x.hold)})`, nm: ds(x.n), v: dmFam(holdFam(x.hold)) })), "bare say"), String(mates.length), "first");
      break;
    }
    case "seifa": {
      if (hc) { body += (isDemo() ? "" : dmHcScores(m, d)) + dmSec("Who lives here", dmFacts(m, d.demo), "", "dm-census") + (d.demo ? `<p class="dm-note">${factsNote(m)}</p>` : ""); break; }
      const has = IX.some((ix) => d.seifa[ix] && d.seifa[ix].dec);
      body += dmPlaces(m, i);
      body += dmSec("Who lives here", dmFacts(m, d.demo) + (has ? decileRows((ix) => d.seifa[ix] && d.seifa[ix].dec) : ""), "", "dm-census");
      if (d.demo || has) body += `<p class="dm-note">${factsNote(m)}${has ? ` 1 is the most disadvantaged tenth of the ${m.divs.length} seats, 10 the most advantaged.` : ""}</p>`;
      break;
    }
    case "senate": {
      body += `<section class="dm-sec first">${dmVotes(m, { d })}</section>` + dmPlaces(m, i);
      if (!d.by && d.vts) body += dmCastOf(m, [d], true);
      break;
    }
    case "senpref": body += dmSec("How each group ranked them", dmFlows(seatSpRows(m, d)), dmBallots(m), "first") + dmPlaces(m, i); break;
  }
  return { hed, dek, body: body + dmFoot(m) };
}
// the flow rows with Labor's side (or the side nearer it) on the left, as the final two's own bar has it
function dmFlowRows(flows, a, b) {
  if (DM_ACROSS.indexOf(a.fam) <= DM_ACROSS.indexOf(b.fam)) return flowRows(flows, a, b);
  return flowRows(flows.map((f) => ({ ...f, ta: f.tb, tb: f.ta })), b, a);
}
// a change is shown where it's on file for most of those who stood
const dmChanges = (list, chg) => list.filter((c) => chg(c) != null).length * 2 >= list.length;
function dmCandSec(m, d, title, prev, cls) {
  const chg = d.by ? (c) => byChange(c, d, d.by.prev) : (c) => c.sw;
  return dmSec(title, dmCands(m, d), prev && dmChanges(d.c, chg) ? `share, and change since ${d.by ? frameBaseY(m.year) : prev}` : "share", cls);
}
function dmCands(m, d, place) {
  const prevDiv = d.by ? d.by.prev : null, moved = movedTo(m, d);
  const list = place ? place.cands : d.c, formal = place ? place.formal : d.formal;
  const sorted = [...list].sort((a, b) => b.v - a.v), top = Math.max(30, (100 * sorted[0].v) / formal);
  const chg0 = place ? place.chg : d.by ? (c) => byChange(c, d, prevDiv) : (c) => c.sw, chg = dmChanges(list, chg0) ? chg0 : () => null, most = list.length <= 8 ? 8 : 6;
  const rows = sorted.map((c, k) => {
    const p = (100 * c.v) / formal, s0 = chg(c), s = s0 != null && !place && Math.abs(s0 - p) < 0.06 ? p : s0, won = place ? c.k === place.won : isHareClark(m) ? c.el : c === d.win;
    return { nm: `<b>${ds(c.n)}</b>`, sub: `${esc(partyName(c.ab, c.pn))}${won ? (moved ? `, elected; now ${esc(moved)}` : ", elected") : ""}`, extra: k >= most, tr: `<span class="tr" aria-hidden="true"><i style="width:${((100 * p) / top).toFixed(1)}%;${swc(c.fam)}"></i>${place && place.whole ? `<s style="left:${clamp((100 * place.whole(c)) / top, 0, 100).toFixed(1)}%"></s>` : ""}</span>`, v: f1(p), d: s == null ? "" : sgn(s) };
  });
  return dmRows(rows, "cands") + (rows.length > most ? `<div class="dm-act">${dmMore(`All ${rows.length} candidates`)}</div>` : "");
}
/* the seat's record: who has won it, or Labor's two-party vote each time. A federal seat's file holds every
   election; a state's holds the ones before, and this one is added here */
function dmRecord(m, d) {
  const out = d.h.filter((r) => r[1] != null || r[3]).map((r) => ({ y: r[0], t: r[0] + (r[4] ? 0.9 : 0.5), v: r[1], ab: r[2], n: r[3], by: !!r[4] })), state = STATE_YEARS.has(m.year), y = dmYr(NOW_OF[m.year] ?? m.year);
  if (state) {
    const g = d.by ? d.by.prev : d;
    if (!out.some((r) => r.y === y && !r.by)) out.push({ y, t: y + 0.5, v: g.tpp, ab: g.win.ab, n: g.win.n, by: false });
    if (d.by && !out.some((r) => r.by)) { const z = +d.by.date.slice(0, 4); out.push({ y: z, t: z + 0.9, v: d.tpp, ab: d.win.ab, n: d.win.n, by: true }); }
  }
  const t0 = Math.min(...out.map((r) => r.t)); // (the by-elections since the first of them; a state's record ends with this election)
  for (const b of dmByes(m, d)) if (b.t > t0 && (!state || b.t < y + 0.5)) out.push({ y: Math.floor(b.t), t: b.t, v: null, ab: b.ab, n: b.n, by: true });
  return out.sort((a, b) => a.t - b.t);
}
function dmHistory(m, d, holders) {
  const rec = dmRecord(m, d); if (rec.length < 2) return "";
  const pn = (ab) => leaderName({ ab, pn: "" });
  if (holders) {
    const key = (r) => `${dmPerson(r.n)} ${pn(r.ab)}`, runs = [], now = isNowY(m.year) ? d.hold : null;
    for (const r of rec) { const last = runs[runs.length - 1]; if (last && key(last) === key(r)) { last.to = r.y; last.n = r.n; last.by = false; } else runs.push({ ...r, from: r.y, to: r.y }); }
    if (now && key(runs[runs.length - 1]) !== key(now)) runs.push({ n: now.n, ab: now.ab, now: true });
    return dmSec(`Since ${rec[0].y}`, dmRows(runs.reverse().map((r) => ({ sw: `var(--m-${FAM(r.ab)})`, nm: ds(r.n), sub: esc(pn(r.ab)), v: r.now ? "now" : r.by ? `${r.from} by-election` : r.from === r.to ? String(r.from) : `${r.from}–${r.from < 2000 && r.to > 1999 ? r.to : String(r.to).slice(2)}` })), "bare yrs"), "who has won it");
  }
  const xs = rec.filter((r) => r.v != null); if (xs.length < 2) return "";
  const W = 340, H = 126, l = 24, r = 14, t = 12, b = 24, y0 = xs[0].y, y1 = xs[xs.length - 1].y, vs = xs.map((q) => q.v);
  const lo = Math.min(40, 10 * Math.floor(Math.min(...vs) / 10)), hi = Math.max(60, 10 * Math.ceil(Math.max(...vs) / 10)), cur = dmYr(NOW_OF[m.year] ?? m.year);
  const X = (y) => l + ((y - y0) / Math.max(1, y1 - y0)) * (W - l - r), Yv = (v) => t + ((hi - v) / (hi - lo)) * (H - t - b);
  const grid = [lo, 50, hi].map((v) => `<line x1="${l}" x2="${W - r + 6}" y1="${Yv(v)}" y2="${Yv(v)}" stroke="var(--rule)"${v === 50 ? ' stroke-dasharray="3 3" stroke-width="1.4"' : ""}/><text x="${l - 7}" y="${Yv(v) + 4}" text-anchor="end">${v}</text>`).join("");
  // years along the foot, from the latest back, as many as have room
  let last = 1e9; const yrs = xs.slice().reverse().filter((q) => { const x = X(q.y); if (last - x < 25) return false; last = x; return true; }).map((q) => `<text x="${X(q.y).toFixed(1)}" y="${H - 6}" text-anchor="middle"${q.y === cur ? ' class="on"' : ""}>’${String(q.y).slice(2)}</text>`).join("");
  const dots = xs.map((q) => `<g><title>${ds(`${q.y}${q.by ? " by-election" : ""}: Labor ${f1(q.v)}%; won by ${q.n} (${pn(q.ab)})`)}</title>${q.y === cur && !q.by ? `<circle cx="${X(q.y).toFixed(1)}" cy="${Yv(q.v).toFixed(1)}" r="8" fill="none" stroke="var(--ink)" stroke-width="1.4"/>` : ""}<circle cx="${X(q.y).toFixed(1)}" cy="${Yv(q.v).toFixed(1)}" r="4.6" fill="var(--m-${FAM(q.ab)})" stroke="var(--bg)" stroke-width="1.6"/></g>`).join("");
  return dmSec(`Since ${y0}`, `<svg class="dm-hist" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`Labor’s two-party vote in ${dn(d.n)}: ${xs.map((q) => `${q.y}, ${f1(q.v)}%`).join("; ")}`)}">${grid}<polyline points="${xs.map((q) => `${X(q.y).toFixed(1)},${Yv(q.v).toFixed(1)}`).join(" ")}" fill="none" stroke="var(--rule2)" stroke-width="1.8" stroke-linejoin="round"/>${dots}${yrs}</svg><p class="dm-note">Boundaries are redrawn between some elections, so the area behind a name can change.</p>`, "Labor’s two-party vote; the dot is who won");
}
function dmFacts(m, dm) {
  if (!dm) return "";
  const p = (v) => f0(100 * v), inc = dmIncome(m, dm);
  const rows = [["Language", `${p(dm.lang)}% of residents speak a language other than English at home`], ["Origin", `${p(dm.fborn)}% ${DM_VERB.fborn}`], ["Education", `${p(dm.uni)}% of people aged 15+ ${DM_VERB.uni}`], ["Work", `${p(dm.blue)}% of workers ${DM_VERB.blue}`], ["Age", `${p(dm.a65)}% are 65 or older, ${p(dm.a2034)}% are 20 to 34`], inc ? ["Income", inc] : null].filter(Boolean);
  return `<dl class="facts">${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>`;
}

/* ----- a polling place ----- */
function dmPlaceCard(m, j) {
  pplThen(m); // its neighbourhood's census figures, if the election hasn't fetched them yet
  const b = m.booth, D = m.divs[b.d[j]], raw = b.raw, tc = raw.tcp[j], lead = b.lead[j], h = dmDated(m, dmPlaceWords(m, j), D);
  const where = [b.prem[j], [b.sub[j], b.pc[j]].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  let body = `<p class="dm-where2">${esc(TYPE[b.ty[j]] || "Polling place")}${where ? `. ${ds(where)}` : ""}</p>`;
  const swing = !Number.isNaN(b.tpp[j]) ? nn(b.tppSw[j]) : null, prev = dmYr(prevFor(m, D));
  const final2 = () => {
    if (!lead || !tc) return "";
    const tot = tc[0] + tc[1], pa = (100 * tc[0]) / tot, flip = DM_ACROSS.indexOf(D.B.fam) < DM_ACROSS.indexOf(D.A.fam);
    const A = [D.A.n, pa, D.A.fam, partyName(D.A.ab, D.A.pn)], B = [D.B.n, 100 - pa, D.B.fam, partyName(D.B.ab, D.B.pn)];
    return `<section class="dm-sec first">${dmCount(flip ? B : A, flip ? A : B, D.classic && swing != null ? `${dmSwing(swing, prev)}.` : "")}</section>`;
  };
  const cands = () => {
    if (!b.formal[j]) return "";
    const pf = raw.prevFp ? raw.prevFp[j] : null;
    return dmSec("First preferences", dmCands(m, D, { cands: D.c.map((c, k) => ({ ...c, k, v: raw.v[j][k] })), formal: b.formal[j], won: D.c.indexOf(D.win), whole: (c) => (100 * D.c[c.k].v) / D.formal, chg: (c) => (pf && D.c.filter((x) => x.b === c.b).length === 1 ? (100 * c.v) / b.formal[j] - pf[c.b] : null) }), `share here; the mark is all of ${ds(D.n)}`);
  };
  switch (S.lens) {
    case "winner": case "cls": body += final2() + cands(); break;
    case "tpp":
      if (axisNow(m) !== "AC" && S.tppMode !== "swing") { const v = axisBooth(m, j), pr = SP_PAIRS[axisNow(m)], nm = axisCap().map((t) => t.replace(/^The /, "")); if (v != null) body += `<section class="dm-sec first">${dmCount([nm[0], v, pr[0]], [nm[1], 100 - v, pr[1]], "")}</section>`; }
      else if (!Number.isNaN(b.tpp[j])) body += `<section class="dm-sec first">${dmCount(["Labor", b.tpp[j], "alp"], [coalW(1).replace(/^The /, ""), 100 - b.tpp[j], "lnp"], swing == null ? "It wasn’t used at the election before, so it has no swing." : `${dmSwing(swing, prev)}.`)}</section>`;
      body += cands(); break;
    case "fp": body += cands() + (svOf(m) && !D.by ? dmSec("The House and the Senate", dmVotes(m, { j }), "first preferences") : ""); break;
    case "flow": { const fl = raw.fl[j]; if (fl && fl.length) body += dmSec("Where preferences went", dmFlows(dmFlowRows(fl.map(([ci, ta, tb]) => ({ cand: D.c[ci], ta, tb })), D.A, D.B)), "to the final two", "first"); break; }
    case "senate": body += `<section class="dm-sec first">${dmVotes(m, { j })}</section>`; break;
    case "senpref": body += dmSec("How each group ranked them", dmFlows(boothSpRows(m, j)), dmBallots(m), "first"); break;
    case "seifa": {
      const dec = raw.dec[j], dr = raw.demo && raw.demo[j];
      const dm = dr ? { lang: dr[0], a65: dr[1], a2034: dr[2], fborn: dr[3], uni: dr[4], blue: dr[5], loinc: dr[6], hiqinc: dr[16], medIncWeekly: raw.medinc ? raw.medinc[j] : null } : null;
      body += dmSec("Who lives near here", (dm && dm.lang != null ? dmFacts(m, dm) : "") + (dec ? decileRows((ix) => dec[IX.indexOf(ix)]) : ""), "", "dm-census");
      if (dm || dec) body += `<p class="dm-note">${factsNote(m, demoBoothCopy)}</p>`;
      break;
    }
  }
  const loc = raw.location && raw.location[j];
  if (loc) body += `<p class="dm-note">Approximate location, matched by name to the AEC’s ${loc[0]} venue record${loc[1] ? ` (${esc(loc[1])})` : ""}. The venue may have moved between elections.</p>`;
  else if (raw.lat[j] == null) body += `<p class="dm-note">This place has no location on record, so it isn’t on the map.</p>`;
  const hed = h.hed || (tc ? "" : `${ds(b.name[j])} has no final count on record`);
  return { hed: hed || ds(b.name[j]), dek: h.dek, body: `${body}<div class="dm-act">${dmBtn(`data-go="div:${D.i}"`, `All of ${ds(D.n)}`)}${dmBtn("data-listbooths", "Its other polling places")}</div>${dmFoot(m)}` };
}
