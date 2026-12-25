/* =============================== the story column ===============================
   The section anatomy of every other page, at column width: a title and its
   meta, a Crimson headline that states the finding, a dek, then the figures.
   Headlines are written by rule from the numbers on screen; each rule covers
   every case it can meet, and says nothing the data can't show. */
const swc = (fam) => `background:var(--m-${fam})`;
const tx = (fam) => `t-${fam}`;
const surname = (n) => n.split(" ").slice(-1)[0];
function pairNames(a, b) { const sa = surname(a.n), sb = surname(b.n); return sa === sb ? [a.n, b.n] : [sa, sb]; }
const famText = (fam) => `var(--${fam}-text)`;
const famFill = (fam) => `var(--${fam})`;
const thePartyFam = (fam) => FAM_PL[fam];
const leaderName = (h) => (h.ab === "CSA" ? "Community Strong" : partyName(h.ab, h.pn));
// a state frame's own words: a state election's opposition is the Liberals (the
// LNP in Queensland), its head of government a premier; its counts and state
// word are South Australia's (the ECSA's) only on an SA frame — New South
// Wales gets the NSWEC's wording, Queensland the ECQ's
const isState = () => STATE_YEARS.has(S.year);
const isSA = () => SA_YEARS.has(S.year);
const isNSW = () => NSW_YEARS.has(S.year);
const isVic = () => VIC_YEARS.has(S.year);
const isQld = () => QLD_YEARS.has(S.year);
const isWA = () => WA_YEARS.has(S.year);
const isNT = () => NT_YEARS.has(S.year);
const isTas = () => TAS_YEARS.has(S.year);
const isAct = () => ACT_YEARS.has(S.year);
// a state frame's elections commission, short form (state frames only)
const commX = () => (isSA() ? "ECSA" : isVic() ? "VEC" : isQld() ? "ECQ" : isWA() ? "WAEC" : isNT() ? "NTEC" : isTas() ? "the Tasmanian Electoral Commission" : isAct() ? "Elections ACT" : "NSWEC");
const coalW = (cap) => (dawnOn() && (isVic() || isWA()) ? `${cap ? "The" : "the"} ${isVic() ? "Coalition" : "Liberals and Nationals"}` : isSA() || isVic() || isWA() || isTas() || isAct() ? (cap ? "The Liberals" : "the Liberals") : isQld() ? (cap ? "The LNP" : "the LNP") : isNT() ? (cap ? "The Country Liberals" : "the Country Liberals") : cap ? "The Coalition" : "the Coalition");
// (WA says Liberals like SA and Victoria by word choice, never Coalition or LNP;
// the Nationals WA ride the lnp family here, as Victoria's do — a display
// compromise in every sense, worth its own note: there is no Coalition in
// WA at state level, and WAEC's tallies never publish one. The Territory
// says the Country Liberals — the merged NT Coalition partner whose CLP
// banner is the whole of the lnp family there)
// the rival's bare name where the hero and margin bars want one ("Liberal"/"LNP"/"CLP"/"Coalition")
const oppNameW = () => (isSA() || isVic() || isWA() || isTas() || isAct() ? "Liberal" : isQld() ? "LNP" : isNT() ? "CLP" : "Coalition");
const leaderT = () => (isNT() ? "chief minister" : isState() ? "premier" : "prime minister");
const ausW = () => (isSA() ? "South Australia" : isNSW() ? "New South Wales" : isVic() ? "Victoria" : isQld() ? "Queensland" : isWA() ? "Western Australia" : isNT() ? "the Northern Territory" : isTas() ? "Tasmania" : isAct() ? (dawnOn() ? "the ACT" : "the Australian Capital Territory") : "Australia");
const legW = (b) => famLeg(b);
// a family's preferences, possessive: the Liberals' on an SA or Victorian frame,
// the LNP's on a Queensland frame, the Coalition's elsewhere
const possW = (b) => (b === "lnp" && dawnOn() && (isVic() || isWA()) ? (isVic() ? "the Coalition’s" : "the Liberals’ and Nationals’") : b === "lnp" && isQld() ? "the LNP’s" : b === "lnp" && isNT() ? "the Country Liberals’" : b === "lnp" && (isSA() || isVic() || isWA() || isTas() || isAct()) ? "the Liberals’" : b === "lnp" ? "the Coalition’s" : POSS[b]);
// an "as it stands" view: today’s holder won the last count under another
// banner — the winner’s row in the count stays historical but earns a note
const movedTo = (m, d) => (isNowY(m.year) && d.hold && d.hold.n === d.win.n && d.hold.ab !== d.win.ab && leaderName(d.hold) !== partyName(d.win.ab, d.win.pn) ? leaderName(d.hold) : null);
function swingPhrase(sw, prev) {
  if (sw == null) return "";
  if (Math.abs(sw) < 0.05) return `no swing since ${prev}`;
  return `a swing of ${pts(sw)} to ${sw > 0 ? "Labor" : coalW()} since ${prev}`;
}
function upDown(v, unit = "points") { const a = Math.abs(v); if (a < 0.05) return "unchanged"; return `${v >= 0 ? "up" : "down"} ${a.toFixed(1)} ${a.toFixed(1) === "1.0" ? unit.replace(/s$/, "") : unit}`; }
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// a rank among n seats, from whichever end is nearer: "the highest", "the third lowest"
function rankWords(r, n, hi = "highest", lo = "lowest") { const q = n - r + 1; if (r <= 10) return r === 1 ? `the ${hi}` : `the ${ordw(r)} ${hi}`; if (q <= 10) return q === 1 ? `the ${lo}` : `the ${ordw(q)} ${lo}`; return r <= n / 2 ? `the ${ord(r)} ${hi}` : `the ${ord(q)} ${lo}`; }
const SUBJ = { alp: "Labor", get lnp() { return dawnOn() ? coalW(1) : "The Coalition"; }, grn: "The Greens", onp: "One Nation", ind: "Independents", oth: "Other candidates" };
const subj = (f) => (f === "alp" || f === "onp" ? SUBJ[f] : SUBJ[f].charAt(0).toLowerCase() + SUBJ[f].slice(1));
// (the Dawn page writes a count below ten as a word)
const nW = (n) => (dawnOn() && n < 10 ? words(n) : String(n));
const ofN = (k, n) => (k === n ? `all ${nW(n)}` : `${nW(k)} of the ${nW(n)}`);
// no votes there at the election before: "up" would say it had stood
const newThere = (m, st, P) => { const a = dawnOn() && m.res.agg && m.res.agg[st]; return !!(a && a.pprim && !(a.pprim[P] > 0)); };
const byNote = (d) => (d && d.by ? `, at the ${d.by.date.slice(0, 4)} by-election` : "");
function seatCount(m, idx, fam) { return idx.filter((i) => m.divs[i].hold.fam === fam).length; }

/* ----- small figure builders ----- */
function upLink() {
  const s = S.sel, m = M();
  // a filtered view (the strip's State or Seat type row) earns the way out
  // above the title in every lens: "All seats" clears both filters
  const clsScoped = m && s.level === "aus" && !!poolParts(m).cls;
  if (s.level === "aus" && !clsScoped) return "";
  const label = s.level === "aus" || s.level === "state" ? "All seats" : s.level === "div" ? STATE_TITLE[s.st] : m.divs[s.div].n;
  const go = s.level === "aus" || s.level === "state" ? "aus:all" : s.level === "div" ? `state:${s.st}` : `div:${s.div}`;
  return `<button type="button" class="st-up" data-go="${go}"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M7.6 2.2 3.8 6l3.8 3.8" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>${ds(label)}</button>`;
}
/* every head reads the same way down, whatever the lens or level: the place,
   its figures (the seats first), then the lens's own finding in a line of
   prose under them — the figures never wait below a headline. A head with no
   figures block (a seat outside any count) keeps the finding as its lead.
   A finding after figures rides its own ruled junction (the state head's
   figures close with their own rule; the .st-stat + .st-sec suppression
   keeps the count at one there) — the seat and place heads' sections never
   close with one, so their finding draws it itself */
function head(title, meta, hed, dek, stat, sub = "") {
  const find = findingHTML(hed, dek, !stat);
  return `${upLink()}<div class="st-head${/^The (House|Senate|Assembly) today$/.test(title) ? " st-today" : ""}"><h2>${ds(title)}</h2><span class="rd-meta">${meta}</span></div>${sub ? `<p class="st-headdek">${sub}</p>` : ""}${stat || ""}${stat && find ? `<div class="st-sec st-findsec">${find}</div>` : find}`;
}
// the lens's finding under the figures: its headline as a bold lead sentence, the dek after it
function findingHTML(hed, dek, lead) {
  const h = String(hed || "").trim(), d = String(dek || "").trim();
  if (!h && !d) return "";
  const stop = h && !/[.!?…]$/.test(h) ? "." : "";
  return `<p class="st-find${lead ? " st-find-lead" : ""}">${h ? `<b>${h}${stop}</b>` : ""}${h && d ? " " : ""}${d}</p>`;
}
// the Now page's two-party read: two names, two big figures, a rule between
function heroPair(aName, aPct, aFam, bName, bPct, bFam) {
  return `<div class="hero-read" role="img" aria-label="${ds(aName)} ${f1(aPct)}, ${ds(bName)} ${f1(bPct)}">
    <div class="hero-side a"><span class="hero-name" style="color:${famText(aFam)}"><i style="background:${famFill(aFam)}"></i>${ds(aName)}</span><span class="hero-num" style="color:${famFill(aFam)}">${f1(aPct)}</span></div>
    <span class="hero-rule"></span>
    <div class="hero-side b"><span class="hero-name" style="color:${famText(bFam)}">${ds(bName)}<i style="background:${famFill(bFam)}"></i></span><span class="hero-num" style="color:${famFill(bFam)}">${f1(bPct)}</span></div></div>`;
}
// the site's margin bar: where the lead sits between "◀ A ahead" and "B ahead ▶"
function marginBar(aName, aFam, bName, bFam, lead, span) {
  span = span || (Math.abs(lead) > 18 ? 30 : Math.abs(lead) > 9 ? 20 : 10);
  const x = (v) => 50 - (50 * clamp(v, -span, span)) / span; // positive = A ahead = left
  const ticks = [-span, -span / 2, 0, span / 2, span];
  const lab = (v) => (v === 0 ? "Tied" : `${Math.abs(v)}${Math.abs(v) === span ? " pts" : ""}`);
  const fam = lead >= 0 ? aFam : bFam;
  const bar = lead >= 0 ? `left:${x(lead)}%;width:${50 - x(lead)}%` : `left:50%;width:${x(lead) - 50}%`;
  return `<div class="mbar" aria-hidden="true">
    <span class="side" style="left:0;color:${famText(aFam)}">◀ ${ds(aName)} ahead</span><span class="side" style="right:0;color:${famText(bFam)}">${ds(bName)} ahead ▶</span>
    ${ticks.filter((v) => v !== 0).map((v) => `<span class="grid" style="left:${x(v)}%"></span>`).join("")}<span class="tie" style="left:50%"></span>
    <span class="bar" style="${bar};background:${famFill(fam)}"></span><span class="dot" style="left:${x(lead)}%;background:${famFill(fam)}"></span>
    ${ticks.map((v) => { const xv = x(v), edge = xv <= 0 ? " edge-l" : xv >= 100 ? " edge-r" : ""; return `<span class="tick${v === 0 ? " tied" : ""}${edge}" style="left:${xv}%">${lab(v)}</span>`; }).join("")}</div>`;
}
function statusOf(winPct) { return winPct < 56 ? "marginal" : winPct < 60 ? "fairly safe" : "safe"; }

/* the head's figure idioms, shared: the seat's add-on stats (the Final count
   and Primaries sections of a seat's story) reuse these verbatim, so the seat
   view speaks the head's figure language instead of the old hero/margin-bar
   layout (shipped 2026-11-08) */
const tone = (f) => `style="color:${css(TH.party[f])}"`;
/* the head's swing figure: no figure under a quarter point reads "No swing".
   "side" names a family whose colour the figure wears (the seat's Final
   count passes the winner's own when a swing isn't meaningful) */
function swingFigure(s, side = null) {
  if (s == null) return "";
  if (Math.abs(s) < 0.05) return `<span class="st-swing">No swing</span>`;
  const f = side || (s > 0 ? "alp" : "lnp");
  // the words name who it went to (a figure dressed in a given side's colour keeps the bare word)
  if (side) return `<span class="st-swing"><b ${tone(f)}>+${Math.abs(s).toFixed(1)}</b> swing</span>`;
  return `<span class="st-swing">Swing to ${f === "alp" ? "Labor" : coalW()} <b ${tone(f)}>+${Math.abs(s).toFixed(1)}</b></span>`;
}
/* a figures label reads like the story's section heads: its title bold, and
   whatever its parentheses held as a lighter note after it ("Seats · Labor has
   62.7% of 150"); `right` closes the line with a note over the last column */
const labHTML = (s, right = "", cls = "") => {
  const x = /^(.*?) \((.*)\)$/.exec(s);
  return `<span class="st-lab${cls ? ` ${cls}` : ""}"><b>${x ? x[1] : s}</b>${x ? ` <small>${x[2]}</small>` : ""}${right ? ` <small class="st-lab-r">${right}</small>` : ""}</span>`;
};
// the rule that stands between two figures (a dash did, until 2026-11-13)
const VR = `<i class="st-vr" aria-hidden="true"></i>`;
// the pair's split on one bar, the half-way line marked: how far past it is the margin
const tppBar = (aPct, aFam, bFam) => (Number.isFinite(aPct) ? `<span class="st-tppbar" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, aPct)).toFixed(2)}%;background:${css(TH.party[aFam])}"></i><i style="background:${css(TH.party[bFam])}"></i><u></u></span>` : "");
/* margin figures widen decimals until the figure shows: a hairline margin
   (Bradfield '25, 26 votes) vanishes at one decimal — show two, or three if
   two would still print zeros (the f1 check keeps null/NaN "–" safe) */
const tightFmt = (v) => (f1(v) === "0.0" ? (v.toFixed(2) === "0.00" ? v.toFixed(3) : v.toFixed(2)) : f1(v));
/* the head's two-party figure block: eyebrow, the pair of figures, the names
   row, and the chip hung off the block's edge. One spine for the head (party
   names + gov tag) and the seat's Final count (candidate surnames + the
   winner's elected/re-elected tag); the seat's variant puts the names ABOVE
   the figures in the swing line's font (black — user call 2026-11-09),
   figures in the parties' own colours, and "parties" re-adds the national
   block's party names under the figures */
const twoPartyFigures = (label, aPct, aFam, aName, bPct, bFam, bName, tag = "", namesUp = false, parties = null) => {
  // the chip (govt, formed govt, retain…) rides beside the party's name on its own side, the pair centred under the figure
  const left = /st-fg-(alp|l)\b/.test(tag), tl = tag && left ? tag : "", tr = tag && !left ? tag : "";
  const under = parties ? `<span class="st-pnm st-pnm-l" ${tone(aFam)} title="${esc(parties[0])}"><span>${parties[0]}</span>${tl}</span><span class="st-pnm st-pnm-r" ${tone(bFam)} title="${esc(parties[1])}"><span>${parties[1]}</span>${tr}</span>` : "";
  const bar = tppBar(aPct, aFam, bFam);
  return namesUp
    ? `${labHTML(label)}<span class="st-tpp st-nmup"><span class="st-nm st-nm-l" title="${aName}">${aName}</span><span class="st-nm st-nm-r" title="${bName}">${bName}</span><b class="fig-l" ${tone(aFam)}>${f1(aPct)}</b>${VR}<b class="fig-r" ${tone(bFam)}>${f1(bPct)}</b>${under}${bar}</span>`
    : `${labHTML(label)}<span class="st-tpp"><b ${tone(aFam)}>${f1(aPct)}</b>${VR}<b ${tone(bFam)}>${f1(bPct)}</b><span class="st-nm st-nm-l" ${tone(aFam)} title="${aName}"><span>${aName}</span>${tl}</span><span class="st-nm st-nm-r" ${tone(bFam)} title="${bName}"><span>${bName}</span>${tr}</span>${bar}</span>`;
};

/* a seat's stat payload: win family × run family (charged on the final two),
   their shares, per-family first-preference shares and per-family changes
   (vote-weighted per candidate figure, mirroring statClassArea's pool rule;
   by-election rows judge against the by-election's base year via byChange) */
function seatStatOf(m, d, py) {
  const o = { winFam: d.win.fam, runFam: d.run.fam, tpp: [d.winPct, 100 - d.winPct], seat: true };
  const cfsw = (c) => (d.by ? byChange(c, d, d.by.prev) : c.sw);
  const fams = {}; let formal = 0;
  for (const c of d.c) {
    formal += c.v;
    if (!fams[c.fam]) fams[c.fam] = { v: 0, swN: 0, swD: 0 };
    fams[c.fam].v += c.v;
    const s = cfsw(c);
    if (s != null) { fams[c.fam].swN += s * c.v; fams[c.fam].swD += c.v; }
  }
  o.fp = {}; o.fpSw = {};
  for (const [k, f] of Object.entries(fams)) { o.fp[k] = formal ? (100 * f.v) / formal : null; o.fpSw[k] = f.swD ? f.swN / f.swD : null; }
  o.formal = formal;
  /* the swing a swing line under the final-count figures may quote: the
     classic pair's own two-party swing only — a notional 2PP swing belongs
     beside the notional figures below, never beside these */
  o.swing = d.classic && d.tppSw != null ? d.tppSw : null;
  o.py = py;
  return o;
}
/* the seat's Final count section in the head's figure idiom: surname names
   row over black figures, the winner's tag chip, the swing line, and the
   seat's own classification inside the eyebrow's margin parenthetical */
/* the seat head's party labels: full names by default, an official
   abbreviation where the name can't wear it (KAP, CLP, LNP…); Country
   Liberal — 15 glyphs, the Lingiari case the user called out — is the
   boundary: it wears its full name, everything past it takes the
   abbreviation */
const PNM_ABBR = { "Katter’s Australian": "KAP", "Katter’s Australian Party": "KAP", "Country Liberal": "CLP", "Liberal National": "LNP", "The Nationals": "NAT", "Liberal Democrats": "LDP" };
const pnmOf = (c) => { const n = partyName(c.ab, c.pn); return n.length > 15 && PNM_ABBR[n] ? PNM_ABBR[n] : n; };
/* the seat's outcome verb in one word (user call chain 2026-11-09): "retain"
   where the party kept the seat, "gain" where it changed hands, "win" where
   the ledger can't say (new seat). A by-election overlay row files no change
   of its own — its base holder tells the same story */
function seatTag(d) {
  const ch = d.change, kind = ch && ch.kind;
  const byHold = d.by && d.by.prev && d.by.prev.hold, byGain = byHold && byHold.fam !== d.win.fam;
  return kind === "re" || kind === "held" ? "retain" : kind === "gain" || byGain ? "gain" : byHold ? "retain" : "win";
}
function seatFinalStat(m, d) {
  const p = seatStatOf(m, d, prevFor(m, d));
  const [wn, rn] = pairNames(d.win, d.run);
  const tag = `<span class="st-fg st-fg-l"><b>${seatTag(d)}</b></span>`;
  const two = twoPartyFigures(`Final count (margin of ${tightFmt(Math.abs(p.tpp[0] - 50))} · ${statusOf(p.tpp[0])})`, p.tpp[0], p.winFam, ds(wn), p.tpp[1], p.runFam, ds(rn), tag, true, [pnmOf(d.win), pnmOf(d.run)]);
  const sw = swingFigure(p.swing);
  return `<div class="st-sec"><div class="st-stat st-secstat">${two}${sw}</div></div>`;
}
/* the seat's Primaries head: one column per family at ten per cent or more
   (an independent heavyweight included — unlike the head, where independents
   ride Others): a seat can be won from outside the majors. The micro-party
   pool itself never stands as a column even past ten — the residual below is
   the one Others cell, exactly as on the head (O'Connor '25's 10.7 pool else
   stood twice, beside a floored residual "Others 0.1" ghost) */
function seatPrimariesStat(m, d) {
  const p = seatStatOf(m, d, prevFor(m, d));
  const order = { alp: 0, lnp: 1, grn: 2, onp: 3, ind: 4 }; let oth = 0; const cols = [];
  for (const [k, v] of Object.entries(p.fp)) {
    if (k === "oth" || v == null || v < 10) { oth += v || 0; continue; }
    cols.push([k, v, p.fpSw[k], k === "alp" ? "Labor" : k === "lnp" ? coalW(1).replace(/^The /, "") : legW(k), k]);
  }
  // the head's family order holds while both majors front the row; where the
  // pair is broken (Labor squeezed out entirely), the columns fall back to
  // reading by share so a 40 per cent party never trails a 22 per cent one
  const alpShown = cols.some((c) => c[4] === "alp");
  cols.sort((a, b) => (alpShown ? (order[a[4]] ?? 5) - (order[b[4]] ?? 5) || b[1] - a[1] : b[1] - a[1]));
  const bigness = cols.some((c) => c[2] == null) ? null : cols.reduce((x, c) => x + c[2], 0);
  cols.push(["oth", Math.max(0.05, 100 - cols.reduce((x, c) => x + c[1], 0)), bigness == null ? null : -bigness, "Others", "oth"]);
  // the head's "Others" opener, on the same open state: the lump unfurls
  // into the families under the column line and the minor-parties lump
  const othrows = statOthersRows(p, cols);
  // the eyebrow reads "Primaries" plain (user call 2026-11-08): who is in and
  // share of what is told by the rows themselves, not a parenthetical; the
  // line's end names what the changes are on
  const since = bigness != null && p.py != null ? `change since ${p.py}` : "";
  const grid = fpRowsHTML(cols, { rows: othrows, open: !!statScopeOf(m).open, showChange: bigness != null, cls: "st-seatfps", since: `Change since ${p.py}${d.by ? " (the by-election is judged against the general election's count)" : ""}` });
  return `<div class="st-sec"><div class="st-stat st-secstat">${labHTML("Primaries", since)}${grid}</div></div>`;
}

function candRows(cands, formal, cmp, limit, swingOf, partyOf) {
  const sorted = [...cands].sort((a, b) => b.v - a.v);
  const top = Math.max(30, (100 * sorted[0].v) / formal);
  const pOf = partyOf || ((c) => partyName(c.ab, c.pn));
  const rows = sorted.map((c, k) => {
    const p = (100 * c.v) / formal, tick = cmp ? cmp(c) : null, sw0 = swingOf ? swingOf(c) : c.sw;
    return `<div class="row"${limit && k >= limit ? " data-extra hidden" : ""}><div class="nm" title="${ds(c.n)}, ${esc(pOf(c))}">${ds(c.n)}${c.el ? `<span class="el">elected</span>` : ""}<small>${esc(pOf(c))}</small></div><div class="bar"><i style="width:${(100 * p) / top}%;${swc(c.fam)}"></i>${tick != null ? `<u style="left:${clamp((100 * tick) / top, 0, 100)}%" title="Across the seat: ${f1(tick)}%"></u>` : ""}</div><div class="v">${f1(p)}</div><div class="d">${sw0 == null ? "" : sgn(sw0)}</div></div>`;
  });
  const more = limit && sorted.length > limit ? `<button type="button" class="more" data-more>All ${sorted.length} candidates</button>` : "";
  return `<div class="rows">${rows.join("")}</div>${more}`;
}
function flowRows(flows, pairA, pairB, pairLab = null) {
  const agg = {};
  for (const f of flows) { const b = f.cand.b; (agg[b] = agg[b] || { b, ta: 0, tb: 0, names: [] }); agg[b].ta += f.ta; agg[b].tb += f.tb; agg[b].names.push(f.cand.n); }
  const list = Object.values(agg).filter((x) => x.ta + x.tb > 0).sort((x, y) => y.ta + y.tb - (x.ta + x.tb));
  if (!list.length) return "";
  const [la, lb] = pairLab || pairNames(pairA, pairB);
  return list.map((x) => { const t = x.ta + x.tb, pa = (100 * x.ta) / t; return `<div class="flow"><div class="fh"><div>${legW(x.b)}</div><span>${votesN(t)}</span></div><div class="fb"><i style="width:calc(${pa}% - 1px);${swc(pairA.fam)}"></i><i style="flex:1;${swc(pairB.fam)}"></i></div><div class="fl"><span><b class="${tx(pairA.fam)}">${f0(pa)}%</b> to ${ds(la)}</span><span>${ds(lb)} <b class="${tx(pairB.fam)}">${rest0(pa)}%</b></span></div></div>`; }).join("");
}
/* the seat story's flows chart, pooled for an area view of the preferences
   lens (user call 2026-11-10: the chart read only beside a picked seat): the
   same vote piles, gathered over this view's seats whose final two match the
   lens's matchup — Labor against the Coalition, or against One Nation — and
   split to the parties rather than to two named candidates */
function areaFlowRows(m, idx) {
  const agg = {};
  for (const i of idx) {
    const d = m.divs[i];
    if (!flowSeat(d)) continue;
    for (const f of d.flows) {
      const b = f.cand.b, g = (agg[b] = agg[b] || { cand: { b }, ta: 0, tb: 0 });
      if (d.alpSide === 0) { g.ta += f.ta; g.tb += f.tb; } else { g.ta += f.tb; g.tb += f.ta; }
    }
  }
  const rows = Object.values(agg);
  if (!rows.length) return "";
  return flowRows(rows, { fam: "alp" }, { fam: S.vs === "onp" ? "onp" : "lnp" }, ["Labor", S.vs === "onp" ? "One Nation" : coalW(1).replace(/^The /, "")]);
}
/* a donor cohort's slot in a seat or place's counts — the same walk
   spSlot()'s takes for the current pair */
const spSlotFor = (donor) => { let k = 0; for (const p of ["AC", "AO", "CO"]) for (const dd of SP_DONORS[p]) { if (p === S.spPair && dd === donor) return 3 * k; k++; } return -1; };
const spCellFor = (arr, donor) => { const k = spSlotFor(donor); return k < 0 || !arr ? { x: 0, y: 0 } : { x: arr[k] || 0, y: arr[k + 1] || 0 }; };
/* one shared bar chart of the Senate-reading's contest: rows of
   [donor, ranked-first-ahead, ranked-second-ahead], in menu order — the group
   ticket years' counts read as tickets, the way the lens's finding says */
function spRowsHtml(m, rows) {
  const word = spGvtYear(m.year) != null ? "tickets" : "ballots";
  const [pa, pb] = SP_PAIRS[S.spPair];
  return rows.map(([d, x, y]) => { const t = x + y, pc = (100 * x) / t; return `<div class="flow"><div class="fh"><div>${d === "oth" ? "Others and independents" : famLeg(d)}</div><span>${int(t)} ${word}</span></div><div class="fb"><i style="width:calc(${pc}% - 1px);${swc(pa)}"></i><i style="flex:1;${swc(pb)}"></i></div><div class="fl"><span><b class="${tx(pa)}">${f0(pc)}%</b> to ${spName(pa)}</span><span>${spName(pb).replace(/^the /, "")} <b class="${tx(pb)}">${rest0(pc)}%</b></span></div></div>`; }).join("");
}
/* every donor cohort's triplet for the lens's pair, over one set of cells */
function spRowSet(m, cellsFor) {
  const rows = [];
  for (const d of SP_DONORS[S.spPair]) { const a = cellsFor(d); if (a.x + a.y > 0) rows.push([d, a.x, a.y]); }
  return rows.length ? spRowsHtml(m, rows) : "";
}
/* the Senate-ballot reading's take on the flows chart: for the contest the
   story reads, one row per donor cohort — a seat's tallies gathered over the
   view's seats from the same cells spCells()'s walk indexes (by-elections
   and states where a side stood no ticket sit out), split between ranking
   the first party ahead and the second. The group-ticket years read as
   tickets, like the lens's own finding does */
function areaSpRows(m, idx) {
  const s = spOf(m); if (!s) return "";
  return spRowSet(m, (d) => {
    let x = 0, y = 0;
    for (const i of idx) {
      const dv = m.divs[i], arr = dv.by || spAbsent(m, dv.st) ? null : s.divs[dv.n];
      if (arr) { const c = spCellFor(arr, d); x += c.x; y += c.y; }
    }
    return { x, y };
  });
}
/* and a single division's own read of the same chart (its seat story in a
   Senate lane — the House count's final two lives in the other lanes) */
function seatSpRows(m, d) {
  const s = spOf(m), cells = s && s.divs && s.divs[d.n];
  return cells ? spRowSet(m, (dd) => spCellFor(cells, dd)) : "";
}
/* and a polling place's own read, from the deck's place cells */
function boothSpRows(m, j) {
  const s = spOf(m), cells = s && m.booth && s.booths && s.booths[m.booth.id[j]];
  return cells ? spRowSet(m, (dd) => spCellFor(cells, dd)) : "";
}
function decileRows(get, labelFor) {
  return `<div class="dec">${cenSort("ix", IX).map((ix) => { const v = get(ix); const cells = Array.from({ length: 10 }, (_, k) => `<i style="${v && k + 1 <= v ? `background:${css(RAMP.seifa[Math.round((k / 9) * 100)])}` : ""}"></i>`).join(""); return `<div class="nm">${IX_NAME[ix]}<small>${IX_ABBR[ix]}${v ? ` · decile ${v}` : " · no score"}${labelFor ? labelFor(ix, v) : ""}</small></div><div class="cells" role="img" aria-label="Decile ${v ?? "unknown"} of 10">${cells}</div>`; }).join("")}</div>`;
}
function linkRows(m, items, fmt, colOf) {
  // the state tag only earns its space when the rows span more than one
  const oneSt = new Set(items.map(({ i }) => m.divs[i].st)).size < 2;
  return `<div class="links">${items.map(({ i, v }) => { const d = m.divs[i]; return `<button type="button" data-go="div:${i}"><i style="background:${colOf ? colOf(i) : "var(--line)"}"></i><span class="nm">${ds(d.n)}${oneSt ? "" : `<small>${STATE_SHORT[d.st]}</small>`}</span><b>${fmt(v, d)}</b></button>`; }).join("")}</div>`;
}
const colCss = (c) => (c ? css(c) : "var(--line)");

function historyChart(d) {
  const yx = (y) => (y === 2026 ? YEAR_X.now - 0.3 : y);
  /* the domain is the name's own record: a seat whose ledger reaches back
     past 2004 (Kennedy's to 1993) draws all of it, and the heading names the
     earliest year — "Since 1993" — instead of the fixed 2004 origin */
  const h = d.h.filter((r) => r[1] != null || r[3]);
  if (!h.length) return "";
  const W = 340, H = 120, padL = 26, padR = 10, padT = 10, padB = 22;
  const years = h.map((r) => yx(r[0])), y0 = Math.min(...years), y1 = Math.max(2025, ...years);
  const x = (y) => padL + ((yx(y) - y0) / Math.max(1, y1 - y0)) * (W - padL - padR);
  const vals = h.map((r) => r[1]).filter((v) => v != null);
  const lo = Math.min(30, Math.floor(Math.min(...vals, 50) / 10) * 10), hi = Math.max(70, Math.ceil(Math.max(...vals, 50) / 10) * 10);
  const yy = (v) => padT + ((hi - v) / (hi - lo)) * (H - padT - padB);
  const ptsLine = h.filter((r) => r[1] != null).map((r) => `${x(r[0]).toFixed(1)},${yy(r[1]).toFixed(1)}`).join(" ");
  const grid = [lo, 50, hi].map((v) => `<line x1="${padL}" x2="${W - padR}" y1="${yy(v)}" y2="${yy(v)}" stroke="var(--line)" stroke-width="1"${v === 50 ? ' stroke-dasharray="3 3"' : ""}/><text x="${padL - 6}" y="${yy(v) + 4}" text-anchor="end" font-size="10.5" fill="var(--ink-3)">${v}</text>`).join("");
  const cur = S.year === "now" ? 2026 : S.year;
  const dots = h.map((r) => {
    const yv = r[1] != null ? r[1] : 50, on = r[0] === cur || (S.year === "now" && r[0] === 2025 && !h.some((q) => q[0] === 2026));
    const yr = r[0] === 2026 ? "now" : r[0];
    const title = r[4] ? `${r[0]} by-election: won by ${r[3]} (${partyName(r[2])}); no Labor v Coalition count` : `${r[0]}: Labor two-party ${f1(r[1])}; won by ${r[3]} (${partyName(r[2])})`;
    return `<g data-year="${yr}" style="cursor:pointer"><title>${ds(title)}</title><circle cx="${x(r[0])}" cy="${yy(yv)}" r="${on ? 5.5 : 4.2}" fill="var(--m-${FAM(r[2])})" stroke="var(--bg)" stroke-width="2"${r[1] == null ? ' fill-opacity="0.9"' : ""}/>${on ? `<circle cx="${x(r[0])}" cy="${yy(yv)}" r="8.5" fill="none" stroke="var(--ink)" stroke-width="1.4"/>` : ""}</g>`;
  }).join("");
  const xl = [...new Set([y0, 2004, 2007, 2010, 2013, 2016, 2019, 2022, 2025].filter((y) => y >= y0 && y <= y1))].sort((a, b) => a - b).map((y) => `<text x="${x(y)}" y="${H - 6}" text-anchor="middle" font-size="10.5" fill="${y === cur ? "var(--ink)" : "var(--ink-3)"}" font-weight="${y === cur ? 600 : 400}">’${String(y).slice(2)}</text>`).join("") + (h.some((r) => r[0] === 2026) ? `<text x="${x(2026)}" y="${H - 6}" text-anchor="middle" font-size="10.5" fill="var(--ink-3)">by</text>` : "");
  const runs = [];
  for (const r of h) { const last = runs[runs.length - 1]; if (last && last.n === r[3] && last.ab === r[2]) last.to = r[0]; else runs.push({ n: r[3], ab: r[2], from: r[0], to: r[0], by: r[4] }); }
  const now = S.year === "now" ? M() : null, hold = now ? now.divs[d.i].hold : null;
  if (hold && runs.length && (runs[runs.length - 1].n !== hold.n || runs[runs.length - 1].ab !== hold.ab)) runs.push({ n: hold.n, ab: hold.ab, from: "now", to: "now", switched: true });
  const holders = runs.reverse().map((r) => `<div><i style="${swc(FAM(r.ab))}"></i><span>${ds(r.n)}<small>${esc(leaderName({ ab: r.ab, pn: "" }))}</small></span><span>${r.switched ? "now" : r.by ? `${r.from} by-election` : r.from === r.to ? r.from : `${r.from}–${String(r.to).slice(2)}`}</span></div>`).join("");
  return `<div class="st-sec hist"><h3>Since ${y0} <small>Labor’s two-party vote, and who won</small></h3><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Labor’s two-party share in ${ds(d.n)} at each election since ${y0}">${grid}<polyline points="${ptsLine}" fill="none" stroke="var(--ink-faint)" stroke-width="1.5" stroke-linejoin="round"/>${dots}${xl}</svg><div class="holders">${holders}</div><p class="st-note">Boundaries are redrawn between some elections, so the area behind a name can change.</p></div>`;
}

/* ----- the national and state stories ----- */
// the Hare-Clark frames: five electorates of five-to-seven members. Their
// whole-frame seat tally is ELECTED MEMBERS (m.seatsN), never "divisions
// led", and majority scales 18 of 35 / 13 of 25 — its per-family counts
// come from the elected candidates' own buckets, exactly as the
// commission's returns file lists them
const isHareClark = (m) => (TAS_YEARS.has(m.year) || ACT_YEARS.has(m.year)) && !svYear(m.year);
function electedCnt(m) {
  const cnt = {};
  if (!m.res || !m.res.divs) return cnt;
  for (const d of m.res.divs) for (const c of d.c) if (c[6]) cnt[c[3]] = (cnt[c[3]] || 0) + 1;
  return cnt;
}
function hareClarkArea(m, A, idx) {
  return { A, idx, N: m.seatsN || idx.length, cnt: electedCnt(m) };
}
function areaStats(m, st) {
  const A = m.areas[st], idx = A.idx, N = idx.length;
  if (isHareClark(m) && st === "AUS") return hareClarkArea(m, A, idx);
  const cnt = {}; for (const i of idx) { const f = holdFam(m.divs[i].hold); cnt[f] = (cnt[f] || 0) + 1; }
  return { A, idx, N, cnt };
}
// the crossbench in words: "eight independents, two from One Nation and one each from the Greens and Katter’s Australian"
function crossGroups(m, idx) {
  const xs = {};
  // (an electorate of several members holds them all: Tasmania's and the ACT's)
  for (const h of isHareClark(m) ? idx.flatMap((i) => m.divs[i].c.filter((c) => c.el)) : idx.map((i) => m.divs[i].hold)) { if (h.fam === "alp" || h.fam === "lnp") continue; const k = crossLabel(h); xs[k] = (xs[k] || 0) + 1; }
  return xs;
}
// (the Dawn page writes a party's whole name in a sentence: "one from the Shooters, Fishers and Farmers")
const crossFull = (k) => { const n = { Katter: "Katter’s Australian", Shooters: "Shooters, Fishers and Farmers", "Lambie Network": "Jacqui Lambie Network", CLP: "Country Liberal" }[k] || k; return THE[n] || (THE_TOO.test(n) ? "the " + n : n); };
const listAnd = (a) => (a.length < 2 ? a[0] || "" : a.slice(0, -1).join(", ") + (a.length > 2 && dawnOn() ? "," : "") + " and " + a[a.length - 1]);
function crossbenchWords(m, idx) {
  const xs = crossGroups(m, idx);
  if (dawnOn()) {
    // the largest first; the parties of one member each, together
    const ys = Object.entries(xs).sort((a, b) => b[1] - a[1] || (b[0] === "Independents") - (a[0] === "Independents")), ones = ys.filter(([k, n]) => n === 1 && k !== "Independents").map(([k]) => crossFull(k));
    return listAnd(ys.flatMap(([k, n]) => (k === "Independents" ? [`${words(n)} ${n === 1 ? "independent" : "independents"}`] : n > 1 ? [`${words(n)} from ${crossFull(k)}`] : [])).concat(ones.length ? [`one ${ones.length > 1 ? "each " : ""}from ${listAnd(ones)}`] : []));
  }
  const named = (k) => (k === "Greens" ? "the Greens" : k === "Katter" ? "Katter’s Australian" : k);
  const parts = [];
  if (xs.Independents) { parts.push(`${words(xs.Independents)} ${xs.Independents === 1 ? "independent" : "independents"}`); delete xs.Independents; }
  const byN = {};
  for (const [k, n] of Object.entries(xs)) (byN[n] = byN[n] || []).push(named(k));
  for (const n of Object.keys(byN).map(Number).sort((a, b) => b - a)) {
    const ks = byN[n];
    if (n === 1) parts.push(ks.length === 1 ? `one from ${ks[0]}` : `one each from ${listAnd(ks)}`);
    else parts.push(ks.map((k) => `${words(n)} from ${k}`).join(", "));
  }
  return listAnd(parts);
}
// "The crossbench took 15: …", or where one group took every crossbench seat, "The other three went to independents"
function crossSentence(m, idx, verb) {
  const xs = crossGroups(m, idx), keys = Object.keys(xs), c = Object.values(xs).reduce((a, b) => a + b, 0);
  if (!c) return "";
  if (keys.length === 1) {
    const k = keys[0], n = xs[k];
    const who = k === "Independents" ? (n === 1 ? "an independent" : "independents") : dawnOn() ? crossFull(k) : k === "Greens" ? "the Greens" : k === "Katter" ? "Katter’s Australian" : k;
    return `The other ${n === 1 ? "seat" : words(n)} ${verb === "holds" ? (n === 1 ? "is held by" : "are held by") : "went to"} ${who}.`;
  }
  return `The crossbench ${verb === "holds" ? "holds" : "took"} ${dawnOn() && c < 10 ? words(c) : c}: ${crossbenchWords(m, idx)}.`;
}
/* the seats a frame's change is counted against: an "as it stands" frame's own election (what has
   changed in the chamber since), otherwise the previous election on its row. The first stop of a
   row has none. Federal counts by state come from summary.json; a state election's from the facts
   stamped into the script, which only count the whole state */
function seatBase(m, st) {
  const y = m.year;
  // the families' lanes in LANES order (Tasmania and the ACT joined 2026-11-19:
  // missed here, the strip row worked but the frame's own base row died silently)
  const row = [YEARS_FED, YEARS_VIC, YEARS_NSW, YEARS_QLD, YEARS_TAS, YEARS_ACT, YEARS_SA, YEARS_WA, YEARS_NT].find((r) => r.includes(y));
  const stops = row.filter((v) => !isNowY(v)), pv = isNowY(y) ? NOW_OF[y] : stops[stops.indexOf(y) - 1];
  if (pv == null) return null;
  if (!STATE_YEARS.has(pv)) return { y: pv, c: SUM && SUM.seats[pv] ? SUM.seats[pv][st] || {} : null };
  return st === "AUS" || st === stOfYear(y) ? { y: pv, c: META_FACTS.mix[pv] } : null;
}
/* a now frame's scoped change base: the overlay's own change chains reverted off
   the scope's current tallies — the seat set is the base election's in every
   scope, only holders move. An election frame's seat-type scope has no official
   series to read, so it derives the same way per seat: each one reverted to its
   own prior holder ("of these seats" — new ones read as gains, gone ones never
   sat inside this class to lose; 2026-11-07, user call on Inner metro). */
function scopeSeatBase(m, sel, idx, cnt) {
  const famOf = (ab) => (ab === "CSA" ? "csa" : FAM(ab)); // holdFam's code side
  if (!isNowY(m.year)) {
    // an election frame's seat-type base: revert each seat in the scope to its
    // own previous holder
    const c = { ...cnt };
    for (const i of idx) {
      const p = m.divs[i].change && m.divs[i].change.prev;
      if (!p) continue;
      const from = famOf(p[2]), to = holdFam(m.divs[i].hold);
      if (from === to) continue;
      c[from] = (c[from] || 0) + 1; c[to] = (c[to] || 0) - 1;
    }
    return { y: prevYearOf(m.year) ?? (m.res && m.res.prev), c };
  }
  const inScope = new Set(idx.map((i) => m.divs[i].n)), chains = new Map();
  for (const ch of m.changes || []) {
    if (!inScope.has(ch.div)) continue;
    if (!chains.has(ch.div)) chains.set(ch.div, []);
    chains.get(ch.div).push(ch);
  }
  const c = { ...cnt };
  for (const chain of chains.values()) {
    const from = chain[0].from && famOf(chain[0].from), to = chain[chain.length - 1].to && famOf(chain[chain.length - 1].to);
    if (!from || !to || from === to) continue;
    c[from] = (c[from] || 0) + 1; c[to] = (c[to] || 0) - 1;
  }
  return { y: NOW_OF[m.year], c };
}
// the parties inside the "oth" family that have passed 10% somewhere, in their own colours
const FP_TONE = { "Nick Xenophon Team": "nxt", Democrats: "dem" };
/* the figures' filters are the page's own two, the strip's State and Seat
   type rows (S.f.st, S.f.cls): one pair read alike by the map, the chambers,
   the list and every lens's head here. Either rides alone, and with both on
   the pools intersect (Rural seats in New South Wales). A state filter is the
   map's state selection too (select() writes it), so it frames the map; the
   seat type dims the seats outside it wherever they're drawn. The Others
   expander's open state rides across frames with them. */
const statFold = { open: false };
const statScopeOk = (m, s) => s.k === "st" ? !STATE_YEARS.has(m.year) && !!(m.areas[s.st] && m.areas[s.st].formal > 0)
  : s.k === "cls" ? !STATE_YEARS.has(m.year) && m.divs.some((d) => d.cls === s.cls) : true;
const poolParts = (m) => {
  const fed = !!m && !STATE_YEARS.has(m.year);
  const st = fed && S.f.st && m.areas[S.f.st] && m.areas[S.f.st].formal > 0 ? S.f.st : null;
  const cls = fed && S.f.cls && m.divs.some((d) => d.cls === S.f.cls) ? S.f.cls : null;
  return { st, cls };
};
const sliceState = (m) => poolParts(m).st;
// the seat-type filter, for the views that mark it outside the head's figures
const clsFilter = (m) => poolParts(m).cls;
const statScopeOf = (m) => {
  const { st, cls } = poolParts(m);
  return cls ? { k: "cls", cls, st, open: statFold.open } : st ? { k: "st", st, open: statFold.open } : { k: "aus", open: statFold.open };
};
/* the filtered pool behind a head: a state's own stored aggregate, or a seat
   type's seats pooled (inside the state where one is picked too) */
function scopeArea(m, st) {
  const cls = clsFilter(m);
  if (!cls) return areaStats(m, st);
  if (isHareClark(m)) {
    const idx = m.areas[st].idx.filter((i) => m.divs[i].cls === cls);
    const A = statClassArea(m, idx);
    A.demo = demoOf(m, idx);
    return hareClarkArea(m, A, idx);
  }
  const idx = m.areas[st].idx.filter((i) => m.divs[i].cls === cls);
  const cnt = {};
  for (const i of idx) cnt[holdFam(m.divs[i].hold)] = (cnt[holdFam(m.divs[i].hold)] || 0) + 1;
  const A = statClassArea(m, idx);
  A.demo = demoOf(m, idx);
  return { A, idx, N: idx.length, cnt };
}
// the filter in words, for the heads' "in …" clauses: "in New South Wales",
// "in rural seats", "in New South Wales’s rural seats"
function scopeWhere(m, st) {
  const cls = clsFilter(m), aus = st === "AUS";
  if (!cls) return aus ? "" : ` in ${STATE_NAME[st]}`;
  return aus ? ` in ${CLS_LOWER[cls]} seats` : ` in ${STATE_POSS[st]} ${CLS_LOWER[cls]} seats`;
}
// every word in the scope menu stays plain — no "figures" suffix, no hyphens
// the grid rows' own labels ride whatever state the picker picks
function statScopeLabel(m, sel) {
  if (sel.k === "cls") return CLS_SHORT[sel.cls];
  if (sel.k === "st") { const s = sel.st; return s === "NSW" || s === "ACT" ? s : STATE_TITLE[s]; }
  if (STATE_YEARS.has(m.year)) return STATE_TITLE[stOfYear(m.year)];
  return "National";
}
// Use the headline's party threshold in both breakdown modes. Lists share a
// column set, so a party does not change columns between adjacent states.
function statPrimaryCols(m, A, keys = null) {
  const wanted = (key, share) => keys ? keys.includes(key) : share >= 10;
  const fpBloc = ["grn", "onp"].filter((f) => wanted(f, A.fp[f])).map((f) => [f, A.fp[f], A.fpSw[f], legW(f), f]);
  const vote = new Map(); let formal = 0;
  for (const i of A.idx) {
    const d = m.divs[i].by ? m.divs[i].by.prev : m.divs[i];
    formal += d.formal;
    for (const c of d.c) if (c.fam === "oth") { const k = partyShort(c.ab, c.pn); vote.set(k, (vote.get(k) || 0) + c.v); }
  }
  for (const k of keys || []) if (k.startsWith("party:") && !vote.has(k.slice(6))) vote.set(k.slice(6), 0);
  for (const [k, v] of vote) if (formal && wanted("party:" + k, (100 * v) / formal)) fpBloc.push([FP_TONE[k] || "oth", (100 * v) / formal, null, k, "party:" + k]);
  fpBloc.sort((p, q) => keys ? keys.indexOf(p[4]) - keys.indexOf(q[4]) : q[1] - p[1]);
  const dA = A.fpSw.alp, dL = A.fpSw.lnp, changes = [dA, dL, ...fpBloc.map((r) => r[2])];
  return [["alp", A.fp.alp, dA, "Labor", "alp"], ["lnp", A.fp.lnp, dL, oppNameW(), "lnp"], ...fpBloc,
    // the "Others" share derives by subtraction, so stamp a hairline floor:
    // a negative rounding sliver reads as 0.0 and flicks the change smalls
    ["oth", Math.max(0.05, 100 - A.fp.alp - A.fp.lnp - fpBloc.reduce((x, r) => x + r[1], 0)), changes.some((v) => v == null) ? null : -changes.reduce((x, v) => x + v, 0), "Others", "oth"]];
}
/* the head's "Others" figure, opened out: the families not standing as their
   own column there (independents never do), then one lump for whatever stays
   inside "oth" — the minor parties the vote shares never break out on their
   own. Same row shape as statPrimaryCols: [tone, share, change, label, key]. */
function statOthersRows(A, cols) {
  const shown = new Set(cols.map((c) => c[4])), named = [];
  for (const f of ["grn", "onp", "ind"])
    if (!shown.has(f) && A.fp[f] != null && A.fp[f] >= 0.05) named.push([f, A.fp[f], A.fpSw[f] != null ? A.fpSw[f] : null, famLeg(f), f]);
  named.sort((p, q) => q[1] - p[1]);
  const breakouts = cols.filter((c) => c[4].startsWith("party:")).reduce((x, c) => x + c[1], 0);
  const lump = (A.fp.oth || 0) - breakouts;
  if (lump >= 0.05) named.push(["oth", lump, breakouts ? null : A.fpSw.oth != null ? A.fpSw.oth : null, "All other parties", "oth"]);
  return named;
}
/* the primaries as rows (2026-11-13: a row of bare figures named no party and
   leaned on colour alone): each party's name, a bar on a scale the block
   shares (to 50%, or the next ten past its largest share), the share, then
   its change. Cells are statPrimaryCols' [tone, share, change, label, key].
   The "Others" row can be an opener: opened, what it holds lists beneath it,
   indented, on the same scale; clicked again it folds shut */
function fpRowsHTML(cols, o = {}) {
  const rows = o.rows || [], open = !!o.open && rows.length > 0, showChange = !!o.showChange;
  const top = Math.max(50, 10 * Math.ceil(Math.max(0, ...cols.map((c) => c[1] || 0)) / 10));
  const w = (v) => `${Math.max(0, Math.min(100, (100 * (v || 0)) / top)).toFixed(1)}%`;
  const chg = (c) => (showChange ? `<small title="${esc(o.since || "Change since the previous election")}">${c[2] == null ? " " : sgn(c[2])}</small>` : "");
  const line = (c) => `<span class="nm">${esc(c[3])}</span><span class="bar" aria-hidden="true"><i style="width:${w(c[1])};background:${css(TH.party[c[0]])}"></i></span><b>${f1(c[1])}</b>${chg(c)}`;
  const body = cols.map((c) => {
    if (!(rows.length && c[4] === "oth")) return `<span class="st-fpr" title="${esc(c[3])}">${line(c)}</span>`;
    const inside = open ? `<span class="st-othx" role="group" aria-label="Inside ${esc(c[3])}">${rows.map((r) => `<span class="st-fpr st-fpr-sub">${line(r)}</span>`).join("")}</span>` : "";
    return `<button type="button" class="st-fpr st-othb" data-othx aria-expanded="${open}" title="${esc(c[3])}. ${open ? "Fold the smaller parties back into this figure" : "Show which parties make up this figure"}" aria-label="${esc(`${c[3]} ${f1(c[1])}%. ${open ? `Inside: ${rows.map((r) => `${r[3]} ${f1(r[1])}%`).join(", ")}. Fold back` : "Show which parties make up this figure"}`)}">${line(c)}</button>${inside}`;
  }).join("");
  return `<span class="st-fprs st-n${cols.length} ${o.cls || ""}${showChange ? "" : " st-nochg"}" role="group" aria-label="${esc(cols.map((c) => `${c[3]} ${f1(c[1])}%`).join(", "))}">${body}</span>`;
}
function statPrimaryGrid(m, A, cls = "", othx = false) {
  // the changes ride every frame's primaries — an as-it-stands frame's
  // are the base election's (user call: the now views carry swings too)
  const all = statPrimaryCols(m, A), showChange = A.fpSw.alp != null;
  const rows = othx ? statOthersRows(A, all) : [];
  return fpRowsHTML(all, { rows, open: othx && !!statScopeOf(m).open, showChange, cls });
}
/* the "Others" open is part of the frame's figure view, like the scope choice */
function statOthersToggle() {
  const m = M(); if (!m) return;
  statFold.open = !statFold.open;
  renderStory(true);
  const b = $("#story [data-othx]"); if (b) b.focus({ preventScroll: true });
}
/* the head's primary row under the Senate lens: the pool's SENATE first
   preferences (the lens's own deck — house figures would lie under its
   label). Same columns, thresholds and Others opener as statPrimaryGrid,
   without the smaller-parties breakouts (the deck counts family shares
   only). The deltas compare the previous election's senate deck, loaded
   beside the frame's own (loadSenateDeck); the previous pool reads the
   seats its file can name (a new division sits out of its side of the
   comparison). By-election seats sit out (no senate vote), as in senArea */
function senFpStat(m, idx) {
  const s = svOf(m); if (!s) return null;
  const py = isNowY(m.year) ? m.res.prev : prevYearOf(m.year) ?? (m.res && m.res.prev);
  const s0 = py != null ? SV[py] || null : null;
  const votes = {}, votes0 = {}; let tot = 0, tot0 = 0;
  for (const i of idx) {
    const d = m.divs[i]; if (d.by) continue;
    const r = s.divs[d.n];
    if (r) { tot += r[0]; FAMS.forEach((f, fi) => { votes[f] = (votes[f] || 0) + (r[1 + fi] || 0); }); }
    if (s0) { const r0 = s0.divs[d.n]; if (r0) { tot0 += r0[0]; FAMS.forEach((f, fi) => { votes0[f] = (votes0[f] || 0) + (r0[1 + fi] || 0); }); } }
  }
  if (!tot) return null;
  const fp = {}, fpSw = {};
  for (const f of FAMS) {
    fp[f] = (100 * (votes[f] || 0)) / tot;
    fpSw[f] = tot0 ? fp[f] - (100 * (votes0[f] || 0)) / tot0 : null;
  }
  const showChange = fpSw.alp != null;
  const fpBloc = ["grn", "onp"].filter((f) => fp[f] >= 10).sort((a, b) => fp[b] - fp[a]).map((f) => [f, fp[f], fpSw[f], legW(f), f]);
  const othSw = showChange ? -(fpSw.alp + fpSw.lnp + fpBloc.reduce((x, r) => x + r[2], 0)) : null;
  const all = [["alp", fp.alp, fpSw.alp, "Labor", "alp"], ["lnp", fp.lnp, fpSw.lnp, oppNameW(), "lnp"], ...fpBloc,
    ["oth", Math.max(0.05, 100 - fp.alp - fp.lnp - fpBloc.reduce((x, r) => x + r[1], 0)), othSw, "Others", "oth"]];
  const shown = new Set(all.map((c) => c[4]));
  const rows = ["grn", "onp", "ind"].filter((f) => !shown.has(f) && fp[f] >= 0.05).sort((a, b) => fp[b] - fp[a]).map((f) => [f, fp[f], fpSw[f], famLeg(f), f]);
  if (fp.oth >= 0.05) rows.push(["oth", fp.oth, fpSw.oth, "All other parties", "oth"]);
  return { alp: fp.alp, lnp: fp.lnp, showChange, grid: fpRowsHTML(all, { rows, open: !!statScopeOf(m).open, showChange }) };
}
/* the Senate lens's two-party row: not a count anyone publishes (the Senate
   elects proportionally) but the whole ballot's own order pooled — the share
   ranking Labor's slate ahead of the Coalition's, from the deck's tp
   triplets (every formal ballot from 2016; the ticket era's lodged orders
   before). The Senate lens's head reads this where every other lens reads
   the House's two-party count; the delta rides the previous deck like
   senFpStat's, and by-election seats sit out with it */
function senTwoStat(m, idx) {
  const s = spOf(m); if (!s || !s.tp) return null;
  const py = isNowY(m.year) ? m.res.prev : prevYearOf(m.year) ?? (m.res && m.res.prev);
  const s0 = py != null ? SPD[py] || null : null;
  let x = 0, y = 0, x0 = 0, y0 = 0;
  for (const i of idx) {
    const d = m.divs[i]; if (d.by) continue;
    const t = s.tp[d.n];
    if (t) { x += t[0]; y += t[1]; }
    if (s0 && s0.tp) { const t0 = s0.tp[d.n]; if (t0) { x0 += t0[0]; y0 += t0[1]; } }
  }
  if (!x && !y) return null;
  const v = (100 * x) / (x + y);
  return { v, sw: x0 + y0 > 0 ? v - (100 * x0) / (x0 + y0) : null };
}
/* the Now senate chamber's note beside its seats row: the base chamber is the
   election's own, with the movements since named plainly — who joined a side
   and who replaced whom in it — in the House row's own words shape
   ("…election's, adjusted for changes since then.") */
function senChangeNote(m, yr, st) {
  // the whole window back to election day: the hand-checked list carries the
  // pre-seating moves (Cox's defection, Dolega's appointment) that the
  // seating-day base deck has already absorbed. And the note follows the
  // head's pool to its state — at every filter the moves that touch that
  // state, net-zero ones (a party replacing its own senator) included
  const items = (m.senChanges || []).filter((c) => st === "AUS" || c.st === st);
  if (!items.length) return "";
  const word = (ab) => ({ ALP: "Labor", LP: "the Liberals", NP: "the Nationals", LNP: "the LNP", GRN: "the Greens", ON: "One Nation", ONP: "One Nation", UAP: "the United Australia Party", UAPP: "the United Australia Party", JLN: "the Jacqui Lambie Network", AV: "Advance Australia", IND: "an independent" })[ab] || ab;
  const joined = items.filter((c) => c.kind !== "replaced"), replaced = items.filter((c) => c.kind === "replaced");
  // (the list's texts lead with the name — the rows bold-state them, the note says the verb itself)
  const clause = (c) => { const v = c.text.startsWith(c.who) ? c.text.slice(c.who.length).trimStart() : c.text; return `${c.who}${v.startsWith(",") ? v : ` ${v}`}`; };
  const pieces = joined.map(clause);
  if (replaced.length) {
    const who = replaced.map((c) => word(c.to));
    pieces.push(replaced.length === 1 ? `${word(replaced[0].to)} replaced a senator` : `${listAnd(who)} replaced a senator each`);
  }
  return ` These figures are the ${yr} election’s Senate, adjusted for changes since then${scopeWhere(m, st)}. ${pieces.map(cap).join(". ")}.`;
}
// Pool actual election counts, not averages of seat percentages. On a Now
// frame res.divs remains the base election; by-elections only replace m.divs.
function statClassArea(m, idx) {
  let formal = 0, alp = 0, lnp = 0, nTpp = 0, inf = 0;
  const votes = Object.fromEntries(FAMS.map((f) => [f, 0]));
  // changes pool vote-weighted over each family's own complete subset: a seat counts
  // toward a family's swing pool only where every one of that family's candidates
  // in it carries a swing figure (the majors: effectively every election seat)
  const swNum = {}, swDen = {};
  for (const f of FAMS) { swNum[f] = 0; swDen[f] = 0; }
  let tNum = 0, tDen = 0;
  for (const i of idx) {
    const d = m.res.divs[i];
    let dFormal = 0;
    for (const c of d.c) { votes[c[3]] += c[4]; formal += c[4]; dFormal += c[4]; }
    if (d.inf != null) inf += d.inf;
    if (d.tpp && d.tpp[0] + d.tpp[1] > 0) { alp += d.tpp[0]; lnp += d.tpp[1]; nTpp++; }
    if (dFormal && d.tpp && d.tpp[2] != null) { tNum += dFormal * d.tpp[2]; tDen += dFormal; }
    for (const f of FAMS) {
      const cs = d.c.filter((c) => c[3] === f);
      if (cs.length && cs.every((c) => c[5] != null) && dFormal) { swNum[f] += dFormal * cs.reduce((x, c) => x + c[5], 0); swDen[f] += dFormal; }
    }
  }
  return { idx, formal, fp: Object.fromEntries(FAMS.map((f) => [f, formal ? 100 * votes[f] / formal : null])),
    fpSw: Object.fromEntries(FAMS.map((f) => [f, swDen[f] ? swNum[f] / swDen[f] : null])),
    tpp: alp + lnp ? 100 * alp / (alp + lnp) : null, tppSw: tDen ? tNum / tDen : null, nTpp,
    infPct: formal + inf ? (100 * inf) / (formal + inf) : null };
}
const statBreakdownCache = new WeakMap(), statBreakdownViews = new Map();
function statBreakdownRows(m, st) {
  if (!statBreakdownCache.has(m)) statBreakdownCache.set(m, new Map());
  const cache = statBreakdownCache.get(m);
  if (cache.has(st)) return cache.get(st);
  const states = st === "AUS" && !STATE_YEARS.has(m.year) ? STATES.filter((s) => m.areas[s] && m.areas[s].formal > 0).map((s) => ({ key: s, label: STATE_TITLE[s], short: s === "NSW" || s === "ACT" ? s : STATE_TITLE[s], A: m.areas[s] })) : [];
  const classes = CLS.map((c) => {
    const idx = m.areas[st].idx.filter((i) => m.res.divs[i].cls === c);
    return idx.length ? { key: c, label: CLS_SHORT[c], short: CLS_SHORT[c], A: statClassArea(m, idx) } : null;
  }).filter((r) => r && r.A.formal > 0);
  const result = { states: states.length > 1 ? states : [], classes };
  cache.set(st, result);
  return result;
}
const statBreakdownKey = (m, st, kind) => `${m.year}|${st}|${kind}`;
function statBreakdownView(m, st, kind) {
  const key = statBreakdownKey(m, st, kind);
  if (!statBreakdownViews.has(key)) statBreakdownViews.set(key, { mode: "closed", index: -1 });
  return statBreakdownViews.get(key);
}
function statBreakdown(m, st, kind, rows) {
  if (!rows.length) return "";
  const title = kind === "states" ? "States & territories" : "Seat types", view = statBreakdownView(m, st, kind);
  const next = rows[(view.index + 1) % rows.length], id = `st-pv-${kind}`;
  const cycleIcon = `<svg width="15" height="15" viewBox="0 0 20 20" aria-hidden="true"><path d="M16.2 7A6.5 6.5 0 1 0 16 13M16.5 2.5V7h-4.5"/></svg>`;
  const listIcon = `<svg width="23" height="15" viewBox="0 0 29 20" aria-hidden="true"><path d="M2 5h12M2 10h12M2 15h12M20 8l3.5 3.5L27 8"/></svg>`;
  let body = "";
  if (view.mode === "list") {
    const keys = [...new Set(rows.flatMap((r) => statPrimaryCols(m, r.A).map((c) => c[4])))].filter((k) => k !== "alp" && k !== "lnp" && k !== "oth");
    const cols = statPrimaryCols(m, rows[0].A, keys);
    const names = cols.map((c) => c[4] === "alp" ? "ALP" : c[4] === "lnp" ? "L/NP" : c[4] === "grn" ? "GRN" : c[4] === "onp" ? "ON" : c[4] === "oth" ? "Other" : c[3]);
    body = `<div class="st-pv-list" style="--pv-cols:${cols.length}" role="group" aria-label="${esc(title)} primary-vote percentages"><div class="st-pv-columns" aria-hidden="true"><span></span>${names.map((name) => `<span>${esc(name)}</span>`).join("")}</div>${rows.map((r, i) => {
      const cells = statPrimaryCols(m, r.A, keys);
      return `<button type="button" class="st-pv-row" data-pv-action="pick" data-pv-index="${i}" aria-label="${esc(r.label + ' primaries: ' + cells.map((c) => c[3] + ' ' + f1(c[1]) + '%').join(', ') + '. Show full result')}"><span>${esc(r.short)}</span>${cells.map((c) => `<b ${tone(c[0])} title="${esc(c[3])}">${f1(c[1])}</b>`).join("")}</button>`;
    }).join("")}</div>`;
  } else if (view.mode === "cycle") {
    const r = rows[view.index], A = r.A;
    const pair = Number.isFinite(A.tpp) ? `<span class="st-pv-tpp" role="group" aria-label="Labor ${f1(A.tpp)}%, ${esc(oppNameW())} ${f1(100 - A.tpp)}%"><b style="color:${css(TH.party.alp)}">${f1(A.tpp)}</b><i aria-hidden="true">–</i><b style="color:${css(TH.party.lnp)}">${f1(100 - A.tpp)}</b></span>` : `<span class="st-note">No two-party count available.</span>`;
    // the head's swing line, per area that carries one — as-it-stands frames
    // show theirs too (the base election's is the read there)
    const sw = swingFigure(A.tppSw);
    // metro types set as compound modifiers over the figures: "Inner-metro primaries"
    const nm = kind === "classes" ? r.short.replace(" ", "-") : r.short;
    body = `<div class="st-stat st-pv-full" aria-live="polite" aria-atomic="true"><span class="st-lab">${esc(nm)} primaries</span>${statPrimaryGrid(m, A)}<span class="st-lab st-pv-tpp-label">${esc(nm)} 2PP${Number.isFinite(A.tpp) ? ` (margin of ${f1(Math.abs(A.tpp - 50))})` : ""}</span>${pair}${sw}${A.nTpp != null && A.nTpp < A.idx.length ? `<span class="st-note">2PP covers ${A.nTpp} of ${A.idx.length} seats with a counted Labor–Coalition result.</span>` : ""}${isNowY(m.year) ? `<span class="st-note">${frameBaseY(m.year)} election results</span>` : ""}</div>`;
  }
  return `<section class="st-pv" data-pv-kind="${kind}" data-pv-area="${esc(st)}" aria-label="${esc(title)}"><div class="st-pv-head"><h4>${esc(title)}</h4><button type="button" class="st-pv-control" data-pv-action="cycle" title="Cycle through ${title.toLowerCase()}" aria-label="Show ${esc(next.label)} primaries and 2PP" aria-controls="${id}">${cycleIcon}</button><button type="button" class="st-pv-control" data-pv-action="list" title="${view.mode === 'list' ? 'Collapse list' : 'Show all results'}" aria-label="${view.mode === 'list' ? 'Collapse' : 'Show all'} ${title.toLowerCase()}" aria-expanded="${view.mode === 'list'}" aria-controls="${id}">${listIcon}</button></div><div id="${id}"${view.mode === "closed" ? " hidden" : ""}>${body}</div></section>`;
}
function statBreakdowns(m, st) {
  const groups = statBreakdownRows(m, st);
  const content = Object.entries(groups).map(([kind, rows]) => statBreakdown(m, st, kind, rows)).join("");
  return content ? `<div class="st-breakdowns">${content}</div>` : "";
}
function statBreakdownClick(button) {
  const el = button.closest(".st-pv"), m = M();
  if (!el || !m) return;
  const kind = el.dataset.pvKind, st = el.dataset.pvArea, rows = statBreakdownRows(m, st)[kind];
  if (!rows || !rows.length) return;
  const view = statBreakdownView(m, st, kind), action = button.dataset.pvAction;
  if (action === "list") view.mode = view.mode === "list" ? "closed" : "list";
  else {
    const index = action === "pick" ? Number(button.dataset.pvIndex) : (view.index + 1) % rows.length;
    if (!Number.isInteger(index) || index < 0 || index >= rows.length) return;
    view.index = index; view.mode = "cycle";
  }
  el.outerHTML = statBreakdown(m, st, kind, rows);
  const replacement = $(`#story .st-pv[data-pv-kind="${kind}"] [data-pv-action="${action === "pick" ? "cycle" : action}"]`);
  if (replacement) replacement.focus({ preventScroll: true });
  if (FS.on) fsStory(false);
}
// Keep every represented crossbench group, including single-seat parties.
function statSeatMakeup(m, idx, blocNames = []) {
  if (!idx.length) return "";
  // Victoria 2026 is read Coalition / Greens / crossbench, rather than the
  // default Labor / Coalition grouping: its crossbench is Labor + One Nation.
  const opposition = m.year === "vic26" ? "grn" : "alp";
  const majorGroup = (f) => f === "lnp" || f === opposition;
  const groups = new Map();
  for (const i of idx) {
    const h = m.divs[i].hold, f = holdFam(h);
    const name = majorGroup(f) ? famLeg(f) : crossLabel(h);
    if (!groups.has(name)) groups.set(name, { name, f, n: 0 });
    groups.get(name).n++;
  }
  const order = m.year === "vic26" ? ["lnp", "grn", "alp", "ind", "csa", "onp", "oth"] : ["alp", "lnp", "grn", "ind", "csa", "onp", "oth"];
  const rows = [...groups.values()].sort((a, b) => order.indexOf(a.f) - order.indexOf(b.f) || b.n - a.n || a.name.localeCompare(b.name));
  const colour = (r) => css(TH.party[FP_TONE[r.name] || r.f]);
  /* the bar is the big figures' own: Labor's stretch, the Coalition's, any
     crossbench party big enough to stand among them, then the rest of the
     crossbench as ONE grey stretch — the figure above it is grey too. That
     stretch is opened out beneath: a cell a member in each party's colour,
     and a key in two columns, the counts in line (2026-11-13; the slivers
     of a 15-seat crossbench could not be read on the bar itself, and the
     key that wrapped under a bracket could not be scanned). */
  const xb = rows.filter((r) => !majorGroup(r.f) && !blocNames.includes(r.name));
  const xbN = xb.reduce((a, r) => a + r.n, 0), xbWord = blocNames.length ? "Others" : "Crossbench";
  // the share basis of a Hare-Clark chamber bar is its members (35/25), not
  // the electorates' count — meaningful everywhere a frame lists member sums
  const seatBasis = isHareClark(m) ? (m.seatsN || idx.length) : idx.length;
  const seatsW = (n) => `${n} ${n === 1 ? "seat" : "seats"} (${f1(100 * n / seatBasis)}%)`;
  const bars = rows.filter((r) => !xb.includes(r)).map((r) => `<span style="width:${100 * r.n / seatBasis}%;background:${colour(r)}" title="${esc(r.name)}: ${seatsW(r.n)}"></span>`).join("")
    + (xbN ? `<span class="st-makeup-xb" style="width:${100 * xbN / seatBasis}%" title="${xbWord}: ${seatsW(xbN)}"></span>` : "");
  // the key reads largest first (the family order settles ties), down its first column then its second
  const keyed = xb.slice().sort((a, b) => b.n - a.n);
  const cells = keyed.map((r) => `<i style="background:${colour(r)}" title="${esc(r.name)}: ${r.n}"></i>`.repeat(r.n)).join("");
  const legend = xbN ? `<span class="st-xb" role="group" aria-label="${xbWord}: ${xbN} ${xbN === 1 ? "seat" : "seats"}"><span class="st-xb-head"><span class="st-xb-lab">${xbWord}</span><span class="st-xb-cells" aria-hidden="true" style="--n:${xbN}">${cells}</span></span><span class="st-seat-legend" style="--rows:${Math.ceil(keyed.length / 2)}">${keyed.map((r) => `<span class="st-seat-key" style="--seat-colour:${colour(r)}"><span>${esc(r.name)}</span><b>${r.n}</b></span>`).join("")}</span></span>` : "";
  const total = m.seatsN || m.divs.length, majority = Math.floor(total / 2) + 1;
  // A chamber majority is meaningful on the complete House, rather than a
  // state or seat-type subset picked by the filters; its line is named on the bar.
  // For Hare-Clark frames the bar's whole-election scope is m.seatsN members —
  // majority at floor(N/2)+1 — while its idx remains division count
  const marker = (idx.length === total || isHareClark(m)) ? `<i class="st-seat-majority" style="left:${100 * majority / total}%" role="img" aria-label="${majority} seats for a majority" title="${majority} seats for a majority"></i><span class="st-seat-majlab" aria-hidden="true" style="left:${100 * majority / total}%">${majority} for a majority</span>` : "";
  return `<span class="st-seat-mix${marker ? " st-has-maj" : ""}"><span class="st-seat-track"><span class="st-makeup" aria-hidden="true">${bars}</span>${marker}</span>${legend}</span>`;
}
// the Winner lens's head: the two-party result, its swing, then the seats with each side's change
function seatStat(m, st, label, noteDef = null) {
  // the filters narrow the pool (scopeArea): st is the area, a state where the
  // State filter is on, and a Seat type filter pools that type's seats in it
  const cls = clsFilter(m);
  const { A, idx, N, cnt } = scopeArea(m, st);
  // the Senate figure rows answer every lane whose story is the Senate's
  // data: the Senate lens itself, and the Preferences tab's Senate-ballot
  // reading on federal frames (user call 2026-11-10 — the head follows the
  // source). Nowhere else; the House's own rows stand in every other lens
  const senLanes = S.lens === "senate" || (S.lens === "senpref" && svYear(m.year) != null);
  // the Senate lens's seats are the chamber's where its deck has loaded: the
  // senators' family tally over this head's scope (the whole deck, or the
  // filter state's own senators), changed on the previous election's chamber —
  // the House's own row stands everywhere else, and under a seat-type scope
  // (which has no senator bearing). A moved-seat note only reads the House pair
  const deck = senLanes && !cls ? SENY[isNowY(m.year) ? "now" : m.year] || null : null;
  const deckSt = deck && st !== "AUS" ? st : null;
  // the chamber delta rides the base election — on Now, today's against the
  // 2025 election's chamber, exactly as the lower house's seats do (never
  // against the election before that, as m.res.prev would price it)
  const deckP = deck ? SENY[isNowY(m.year) ? frameBaseY(m.year) : prevYearOf(m.year)] || null : null;
  const tallyOf = (dd, sel) => { const c = {}; for (const d of dd.divs) { if (sel && d.st !== sel) continue; c[d.hold.fam] = (c[d.hold.fam] || 0) + 1; } return c; };
  /* the base deck's day is the senators' seating day ("the election's senators"
     handed over 1 July 2025), so moves between election day and that snapshot —
     Cox defection, Urquhart-replaced — sit silently inside it. Undo them here
     (family level: a party-room move swaps no seats) so the delta line reads
     the election's own composition, as the note does */
  const tallyElecDay = (dd, sel) => {
    const c = tallyOf(dd, sel);
    for (const x of m.senChanges || []) if (x.from && x.to && x.date < (dd.asOf || "") && (!sel || x.st === sel)) { const f0 = FAM(x.from), f1 = FAM(x.to); if (f0 !== f1) { c[f1] = (c[f1] || 0) - 1; c[f0] = (c[f0] || 0) + 1; } }
    return c;
  };
  // the moved-seats note shows only while every seat it names stays inside the
  // filtered pool (the One Nation pair keeps it under Rural and NSW figures)
  /* (the moved-seats word-note that sat under the seats' key — the curated
     noteDef.t on the House, senChangeNote's on the Senate lanes — is no longer
     printed: storyArea's line under the title counts the changes since the
     election and their list follows the figures block, beside the changes it
     explains, 2026-11-13. noteDef still names the seats the spoken label's
     sentence is about) */
  // the change line's base: the whole frame's official series, a state's own
  // series on an election frame, else the pool's seat-by-seat reversion — and
  // the previous chamber's tally where the deck reads
  const sCnt = deck ? tallyOf(deck, deckSt) : cnt;
  const base = deck ? { c: deckP ? tallyElecDay(deckP, deckSt) : null } : cls ? scopeSeatBase(m, { k: "cls", cls }, idx, cnt) : st === "AUS" || !isNowY(m.year) ? seatBase(m, st) : scopeSeatBase(m, { k: "st", st }, idx, cnt);
  const a = sCnt.alp || 0, l = sCnt.lnp || 0;
  // a crossbench party on 15 seats or more stands apart from "others"; independents are never a party.
  // (none has yet, at any level: the Greens and One Nation are the likely first)
  const seatMdl = deck || m, seatIdx = deck ? deck.divs.filter((d) => !deckSt || d.st === deckSt).map((d) => d.i) : idx, seatN = deck ? seatIdx.length : N;
  const parties = new Map();
  for (const i of seatIdx) {
    const h = seatMdl.divs[i].hold, k = crossLabel(h);
    if (h.fam === "alp" || h.fam === "lnp" || k === "Independents") continue;
    parties.set(k, [holdFam(h), (parties.get(k) || [0, 0])[1] + 1]);
  }
  const blocE = [...parties.entries()].filter(([, r]) => r[1] > 14).sort(([, p], [, q]) => q[1] - p[1]);
  const bloc = blocE.map(([, r]) => r);
  const greenOpposition = m.year === "vic26";
  const rest = seatN - l - (greenOpposition ? sCnt.grn || 0 : a) - bloc.reduce((x, r) => x + r[1], 0);
  const seats = greenOpposition ? [["lnp", l], ["grn", sCnt.grn || 0], ...bloc, ...(rest ? [["oth", rest]] : [])] : [["alp", a], ["lnp", l], ...bloc, ...(bloc.length && !rest ? [] : [["oth", rest]])];
  // the base counts seats by family, and "oth" there is several parties, so it can't split one out
  const unsplit = bloc.some((r) => r[0] === "oth");
  // the govt tag rides the figures' names row, flush with the whole head's
  // OUTSIDE content edge on the governing family's side — "formed govt"
  // where an election delivered the government, "govt" on an as-it-stands
  // frame (which holds rather than won)
  const fg = A.tpp != null && (m.gov === "alp" || m.gov === "lnp") ? `<span class="st-fg st-fg-${m.gov}"><b>${isNowY(m.year) ? "govt" : "formed govt"}</b></span>` : "";
  let two = "";
  // the Senate lens's two-party row reads the ballots' own ranked split,
  // Labor's slate against the Coalition's; the House's count stands elsewhere
  // (and on this lens until its ballot deck lands)
  const stp = senLanes && spYear(m.year) != null ? senTwoStat(m, idx) : null;
  if (stp) {
    two = twoPartyFigures(spGvtYear(m.year) != null ? "Ranked ahead on Senate tickets" : "Ranked ahead on Senate ballots", stp.v, "alp", "Labor", 100 - stp.v, "lnp", coalW(1).replace(/^The /, ""), fg) + swingFigure(stp.sw);
  } else if (A.tpp != null) {
    // an "as it stands" frame's swing is the base election's — shown like any
    // election frame's (user call: the now views carry swings too)
    const twoSw = swingFigure(A.tppSw);
    // the pair's names close the figures grid, each anchored to its figure's inside edge;
    // the govt tag rides the names row with them, beside its party's name
    // an as-it-stands frame says whose count this is; an election's own frame keeps the margin
    two = twoPartyFigures(isNowY(m.year) ? `Two-party preferred (at the ${frameBaseY(m.year)} election)` : `Two-party preferred (margin of ${f1(Math.abs(A.tpp - 50))})`, A.tpp, "alp", "Labor", 100 - A.tpp, "lnp", coalW(1).replace(/^The /, ""), fg) + twoSw;
  }
  const change = (f, n) => {
    if (!base) return "";
    if (!base.c) return " "; // summary.json still on its way: the line keeps its place
    if (unsplit && f === "oth") return " ";
    const was = f === "oth" ? Object.values(base.c).reduce((x, v) => x + v, 0) - ["alp", "lnp", ...bloc.map((r) => r[0])].reduce((x, k) => x + (base.c[k] || 0), 0) : base.c[f] || 0;
    return sgn(n - was, 0);
  };
  // a row of figures with a line of changes under them, its size set by how many columns it has
  // each figure stands over its party's name, a rule between the columns (the names and rules: 2026-11-13)
  const seatName = (f, i) => (f === "alp" ? "Labor" : f === "lnp" ? coalW(1).replace(/^The /, "") : greenOpposition && f === "grn" ? "Greens" : blocE[i - 2] ? blocE[i - 2][0] : blocE.length ? "Others" : "Crossbench");
  const row = (cls, cols, under) => `<span class="st-grid ${cls} st-n${cols.length}" style="grid-template-columns:repeat(${cols.length - 1},minmax(0,1fr) 1px) minmax(0,1fr)">${cols.map(([f, t], i) => `${i ? VR : ""}<b ${tone(f)}>${t}</b>`).join("")}${cols.map(([f], i) => `<span class="st-cn" style="grid-column:${2 * i + 1}${f === "oth" ? "" : `;color:${css(TH.party[f])}`}">${esc(seatName(f, i))}</span>`).join("")}${under ? cols.map((c, i) => `<small style="grid-column:${2 * i + 1}">${under(c)}</small>`).join("") : ""}</span>`;
  // the primary vote: a party on 10% or more stands apart from "others". Greens and One Nation are
  // their own family; the rest share "oth", so a party there (Xenophon's in SA, 2016) is read from the candidates.
  // (Under the Senate lens the row reads the pool's SENATE first preferences, labelled as such;
  // every other lens takes the House primaries. A state election has no Senate deck — house row stands.)
  const fpA = A.fp.alp, fpL = A.fp.lnp;
  // the election the changes are on, as the reader would name it
  const pv = isNowY(m.year) ? m.res.prev : prevYearOf(m.year) ?? (m.res && m.res.prev), pvL = pv == null ? "" : frameBaseY(pv);
  let fpRow = "";
  if (senLanes && svYear(m.year) != null) {
    const sf = senFpStat(m, idx);
    if (sf) fpRow = `${labHTML("Senate primaries", sf.showChange && pvL ? `change since ${pvL}` : "")}${sf.grid}<span class="st-fpnote">Labor and ${coalW()} share ${f1(sf.alp + sf.lnp)}%.</span>`;
  } else if (fpA != null && fpL != null) {
    fpRow = `${labHTML("Primaries", A.fpSw.alp != null && pvL ? `change since ${pvL}` : "")}${statPrimaryGrid(m, A, "", true)}<span class="st-fpnote">Labor and ${coalW()} share ${f1(fpA + fpL)}%.</span>`;
  }
  // on the Seats label itself: the governing family's share of the chamber, in its wording —
  // "won" what an election delivered, "has" what an as-it-stands frame holds
  const gv = m.gov, gN = (sCnt[gv] || 0), shareTxt = gN && seatN ? ` (${gv === "alp" ? "Labor" : coalW()} ${isNowY(m.year) ? "has" : "won"} ${f1((100 * gN) / seatN)}% of ${seatN})` : "";
  // the make-up bar under the seat row, the timeline rungs' read
  const mk = statSeatMakeup(seatMdl, seatIdx, blocE.map(([k]) => k));
  // a double rule crowns the head, divides the sections and closes it — every
  // label (Two-party, Primaries, Seats) sits just under one
  const sep = `<span class="st-sep" aria-hidden="true"></span>`;
  // the seats lead (who holds the House is the map's first reading), then the
  // votes that won them: the two-party count, then the primaries
  const sections = [];
  sections.push(`${labHTML(`Seats${shareTxt}`)}${row("st-seats", seats, base ? ([f, n]) => change(f, n) : null)}${mk}`);
  if (two) sections.push(two);
  if (fpRow) sections.push(fpRow);
  return `<h3 class="st-stat" aria-label="${esc(label)}">${sep}${sections.join(sep)}${sep}</h3>`;
}
/* the informal rate belongs with the count's own story: it hangs under the
   How-votes-were-cast section instead of closing the winner head (user call
   2026-11-07), keeping the head's filters — a state or seat type pools its
   own rate (scopeArea), exactly as the head's figures do */
/* the figure names the scope, not a jurisdiction: nationwide comparisons on
   the federal frames, statewide on the state frames (territory-wide would
   ride here if a territory frame ever lands) */
const cmpWord = (m) => (STATE_YEARS.has(m.year) ? "statewide" : "nationwide");
function informalHTML(m, st) {
  // the informal lens's own finding carries the rate, so this line repeated
  // it (user call 2026-11-09); the NSW exhaust view's finding reads
  // exhaustion instead, so the rate line still earns its place there
  if (S.lens === "informal" && infModeOf(m) !== "exhaust") return "";
  const { A } = scopeArea(m, st);
  /* a Senate-figures head reads the chamber's own informal count (the AEC's
     informal-by-division Senate product, 2007–2025): pooled over the head's
     seats exactly like the House's below. Where no file exists (an earlier
     Senate lane, or the deck still loading) there is no line — never the
     House's figure under a Senate head */
  const senDeck = (S.lens === "senate" || (S.lens === "senpref" && svYear(m.year) != null)) && !clsFilter(m) ? SENY[isNowY(m.year) ? "now" : m.year] || null : null;
  if (senDeck) {
    const si = siOf(m);
    if (!si) return "";
    let f = 0, i = 0, ff = 0, ii = 0;
    for (const d of m.divs) { const r = si.divs[d.n]; if (!r) continue; ff += r[0]; ii += r[1]; if (st === "AUS" || d.st === st) { f += r[0]; i += r[1]; } }
    if (!(f + i) || !(ff + ii)) return "";
    const cmp = st !== "AUS" ? ` (vs ${f1((100 * ii) / (ff + ii))}% ${cmpWord(m)})` : "";
    return `<div class="st-inf"><b>Informal votes:</b> ${f1((100 * i) / (f + i))}%${cmp}</div>`;
  }
  if (A.infPct == null) return "";
  /* a filtered view contrasts itself with the frame's average, the same
     comparison word the seat view's informal line carries (user call) */
  const cmp = (st !== "AUS" || clsFilter(m)) && m.areas.AUS && m.areas.AUS.infPct != null ? ` (vs ${f1(m.areas.AUS.infPct)}% ${cmpWord(m)})` : "";
  return `<div class="st-inf"><b>Informal votes:</b> ${f1(A.infPct)}%${cmp}</div>`;
}
// the seats an "as it stands" frame holds that the election itself never
// delivered: the federal Now's One Nation pair; NSW Now's Kiama (to Labor)
// and Pittwater (from the Liberals to the crossbench). The seats list is
// what the note is about — a scoped figures view keeps it only while every
// named seat sits inside the choice (Rural and NSW keep the One Nation
// note; Inner-metro and Queensland don't)
const NOW_AUS_DEK = {
  now: { t: " These figures are the 2025 election’s adjusted for changes since then. One Nation has taken two seats from the Coalition and two independents co-founded and joined Community Strong (see below).", seats: ["New England", "Farrer"] },
  nswnow: { t: " Labor holds one seat it didn’t win at the election: Katelin McInerney won Kiama at the September 2025 by-election. Jacqui Scruby took Pittwater from the Liberals as an independent.", seats: ["Kiama", "Pittwater"] },
  qldnow: { t: " The LNP holds one seat it didn’t win at the election: Wayde Chiesa took Hinchinbrook from Katter’s Australian. Labor keeps Stafford — Jimmy Sullivan was expelled from it in May 2025 and died in April 2026; Luke Richmond won the seat back in May.", seats: ["Hinchinbrook", "Stafford"] },
};
function areaHedDek(m, st) {
  // every lens reads the filtered pool: the state, narrowed to a seat type where one is on
  const aus = st === "AUS", cls = clsFilter(m), { A, idx, N, cnt } = scopeArea(m, st);
  const where = scopeWhere(m, st);
  const ofSeats = cls ? `of the ${N}${where.replace(/^ in/, "")}` : aus ? `of the ${N} seats` : `of ${STATE_POSS[st]} ${N} seats`;
  const prev = isNowY(m.year) ? m.res.prev : prevYearOf(m.year) ?? (m.res && m.res.prev);
  const gov = m.gov, opp = gov === "alp" ? "lnp" : "alp";
  const lead = A.tpp >= 50 ? "alp" : "lnp", leadPct = Math.max(A.tpp, 100 - A.tpp);

  const isNowM = isNowY(m.year);
  if (S.lens === "tpp" && axisNow(m) !== "AC") return axisHedDek(m, idx, where);
  // the cls lens tells its story with the Winner design from end to end
  // (2026-11-08, user call — its own class-tally story is retired)
  switch (S.lens === "cls" ? "winner" : S.lens) {
    case "cls":
    case "winner": {
      const g = cnt[gov] || 0, o = cnt[opp] || 0, c = N - g - o;
      if (isNowM) {
        // the governing family, named the way the frame names it — Labor in
        // Canberra and Springwood, the Coalition in Canberra, the LNP in George St
        const govW = gov === "alp" ? "Labor" : coalW(1);
        const oppW = gov === "alp" ? coalW(1) : "Labor";
        const hed = aus ? `${govW} holds ${g} of the ${N} seats` : `${govW} holds ${g} ${ofSeats}`;
        let dek = `${oppW} ${o === 1 ? "holds" : "hold"} ${o}. ${crossSentence(m, idx, "holds")}`;
        // what the figures can't say stays in words: the seats that moved since the election.
        // On the federal Now frame that note sits under the Seats count it annotates
        // (in the head's Commissioner); on the other frames it keeps the dek's place
        let note = aus ? (NOW_AUS_DEK[m.year]?.t ?? "").trim() : "";
        if (!aus) { const inPool = new Set(idx), ch = (m.changes || []).filter((x) => inPool.has(m.byName.get(x.div))); if (ch.length) { const ns = [...new Set(ch.map((x) => x.div))].map((n) => ds(n)); note = `Since the election: ${ns.length > 2 ? `${ns.slice(0, -1).join(", ")} and ${ns[ns.length - 1]}` : ns.join(" and ")} ${ns.length > 1 ? "have" : "has"} changed hands or party.`; } }
        if (aus) dek += NOW_AUS_DEK[m.year]?.t ?? "";
        else if (note) dek += ` ${note}`;
        // the curated note follows its named seats wherever the pool holds
        // them all — the whole of New South Wales keeps it (Farrer and New
        // England, Wentworth and Warringah, all sit in it), a seat-type or
        // another state drops it (user call 2026-11-10)
        const noteDef = m.year === "now" && NOW_AUS_DEK[m.year]?.seats?.every((n) => idx.some((i) => m.divs[i].n === n)) ? NOW_AUS_DEK[m.year] : null;
        // (2026-11-13: on the federal frame neither note is printed any more — the line under
        // the title counts the changes and their list follows the figures; the sentence stays
        // the figures' spoken label. The state frames' curated notes keep the dek's place)
        return { hed, dek: noteDef || m.year === "now" ? "" : note, stat: seatStat(m, st, `${hed}. ${dek}`, noteDef) };
      }
      const maj = Math.floor(N / 2) + 1;
      // a state frame's prev lives under its jurisdiction when the federal GOV
      // table's same-numbered key already belongs to another state (vic's 2018 v SA's)
      const pv = prevYearOf(m.year) ?? (m.res && m.res.prev), pvG = (pv && STATE_YEARS.has(m.year) && PREV_GOV_BY_JUR[YEAR_JUR[m.year]] && PREV_GOV_BY_JUR[YEAR_JUR[m.year]][pv]) ?? GOV[pv], changed = pv && pvG && pvG !== gov;
      let hed;
      if (aus) {
        if (g < maj) { const L = cnt.alp || 0, R = cnt.lnp || 0; hed = `No party won a majority: ${R > L ? `${coalW()} won ${R} seats, Labor ${L}` : `Labor won ${L} seats, ${coalW()} ${R}`}`; }
        else if (changed) hed = `${gov === "alp" ? "Labor" : coalW(1)} won government with ${g} of the ${N} seats`;
        else hed = `${gov === "alp" ? "Labor" : coalW(1)} ${gov !== "alp" && /s$/.test(coalW()) ? "were" : "was"} returned with ${g} of the ${N} seats`;
      } else {
        const best = (cnt.alp || 0) >= (cnt.lnp || 0) ? "alp" : "lnp", bn = cnt[best] || 0;
        hed = `${best === "alp" ? "Labor" : coalW(1)} won ${bn} ${ofSeats}`;
      }
      let dek = aus
        ? `${g < maj ? "" : `${opp === "alp" ? "Labor" : coalW(1)} won ${o}. `}${crossSentence(m, idx, "won")}${c ? " " : ""}${m.year === 2010 ? "Labor kept government with the support of the Greens’ member and three independents. " : ""}${PM[m.year]} ${changed ? "became" : "remained"} ${leaderT()}.`
        : `${(cnt.alp || 0) >= (cnt.lnp || 0) ? coalW(1) : "Labor"} won ${(cnt.alp || 0) >= (cnt.lnp || 0) ? cnt.lnp || 0 : cnt.alp || 0}. ${crossSentence(m, idx, "won")}${c ? " " : ""}Labor’s two-party vote${where} was ${f1(A.tpp)}%${swingPhrase(A.tppSw, prev) ? ", " + swingPhrase(A.tppSw, prev) : ""}.`;
      // (a hung parliament's government isn't in the figures, so that one stays in words)
      return { hed, dek: aus && m.year === 2010 ? "Labor kept government with the support of the Greens’ member and three independents." : "", stat: seatStat(m, st, `${hed}. ${dek}`) };
    }
    case "tpp": {
      // an as-it-stands frame mixes base and by-election counts; the figure
      // trail qualifies itself only inside the frame's own jurisdiction
      const NOW_TPP_NOTE = {
        now: ` These are the ${frameBaseY(m.year)} election’s figures; Labor didn’t stand at the Farrer by-election, so Farrer has none.`,
        nswnow: ` These are the ${frameBaseY(m.year)} election’s figures; Kiama’s two-party read is its by-election count, and the other by-election seats carry none (their final pairs weren’t Labor against the Coalition).`,
        qldnow: ` These are the ${frameBaseY(m.year)} election’s figures; Stafford’s two-party read is its by-election count, and Hinchinbrook’s by-election didn’t finish Labor against the LNP, so it carries none.`,
      };
      const nowScope = YEAR_JUR[m.year] ? (aus || st === stOfYear(m.year)) : (aus || st === "NSW");
      const hedWord = S.tppMode === "swing" ? (Math.abs(A.tppSw) < 0.05 ? `There was no two-party swing${where}` : `The two-party vote${where} swung ${pts(A.tppSw)} to ${A.tppSw >= 0 ? "Labor" : dawnOn() ? coalW() : "the Coalition"}`) : `${lead === "alp" ? "Labor" : coalW(1)} won ${f1(leadPct)}% of the two-party vote${where}`;
      if (!Number.isFinite(A.tpp)) return { hed: hedWord, dek: "" };
      /* the two-party lens reads the head's one figures block, like every
         lens (its two-party row says what a headline would: user call
         2026-11-09, the head's figures in place of hed and dek) — so no
         finding line; an as-it-stands frame's basis note follows them */
      return { hed: hedWord, dek: "", quiet: true, note: isNowM && nowScope && NOW_TPP_NOTE[m.year] ? NOW_TPP_NOTE[m.year].trim() : "" };
    }
    case "fp": {
      const P = S.party, name = legW(P);
      const stood = idx.filter((i) => m.divs[i].fp[P] > 0);
      const fresh = A.fpSw[P] != null && newThere(m, st, P), many = P === "ind" || P === "oth";
      if (S.fpMode === "change") {
        const d0 = A.fpSw[P];
        const hed = fresh ? `${SUBJ[P]} won ${f1(A.fp[P])}% of first preferences${where}, after ${many ? "none stood" : "not standing"} there in ${prev}` : Math.abs(d0) < 0.05 ? `${Poss(P)} primary vote${where} was unchanged on ${prev}` : `${Poss(P)} primary vote${where} ${d0 >= 0 ? "rose" : "fell"} ${pts(d0)} on ${prev}`;
        const ch = idx.map((i) => ({ i, v: fpChange(m, m.divs[i], P) })).filter((x) => x.v != null);
        const up = ch.filter((x) => x.v > 0).length;
        const best = [...ch].sort((a, b) => b.v - a.v)[0];
        return { hed, dek: ch.length ? `It rose in ${ofN(up, ch.length)} seats with a comparable count${best ? `, most in ${ds(m.divs[best.i].n)} (${sgn(best.v)}${byNote(m.divs[best.i])})` : ""}.` : "" };
      }
      const hed = `${SUBJ[P]} won ${f1(A.fp[P])}% of first preferences${where}`;
      const ranked = stood.map((i) => ({ i, v: m.divs[i].fp[P] })).sort((a, b) => b.v - a.v);
      // a year with no previous count (sa26) doesn't pretend to a change figure
      const there = where ? " there" : "";
      const dek = `${fresh ? (many ? `None stood${there} in ${prev}. ` : "") : A.fpSw[P] != null ? `${cap(upDown(A.fpSw[P]))} on ${prev}. ` : ""}${P === "ind" ? "Independents" : P === "oth" ? "Other candidates" : name}${fresh && !many ? `, which didn’t stand${there} in ${prev},` : ""} stood in ${ofN(stood.length, idx.length)} seats${ranked.length ? `; the best result was ${ds(m.divs[ranked[0].i].n)}’s ${f1(ranked[0].v)}%${byNote(m.divs[ranked[0].i])}` : ""}.`;
      return { hed, dek };
    }
    case "senate": {
      const P = S.party, r = senArea(m, idx, P), pr = senPron(P);
      if (svYear(m.year) == null) return { hed: `A state election has no Senate`, dek: `The Senate lens reads federal elections; choose one on the timeline.` };
      if (!r) return { hed: `The Senate’s votes are loading`, dek: "" };
      const per = idx.map((i) => ({ i, v: senDivValue(m, m.divs[i]) })).filter((x) => x.v != null).sort((p, q) => q.v - p.v);
      const off = dawnOn() ? idx.map((i) => m.divs[i].by && m.divs[i].by.prev).filter((d) => d && d.c) : [], sn = r.n + off.length, ss = r.stood + off.filter((d) => stoodFor(d, P)).length;
      const stoodTxt = ss < sn ? `; ${pr.it} stood for the House in ${ofN(ss, sn)} seats` : "";
      if (senGap()) {
        const higher = per.filter((x) => x.v > 0).length;
        return { hed: `${SUBJ[P]} ${senGapWords(r.gap)}${where}`,
          dek: `${f1(r.sen)}% of Senate first preferences against ${f1(r.house)}% in the House${stoodTxt}.${per.length ? ` Seat by seat, ${pr.it} polled higher in the Senate in ${higher === per.length ? `every one of the ${nW(per.length)}` : ofN(higher, per.length)}; the gap was widest in ${ds(m.divs[per[0].i].n)} (${sgn(per[0].v)}).` : ""}` };
      }
      return { hed: `${SUBJ[P]} won ${f1(r.sen)}% of the Senate vote${where}`, dek: `Against ${f1(r.house)}% in the House${stoodTxt}.${per.length ? ` ${pr.Its} best Senate seat was ${ds(m.divs[per[0].i].n)}, at ${f1(per[0].v)}%.` : ""}` };
    }
    case "senpref": {
      if (spYear(m.year) == null) return { hed: `A state election has no Senate`, dek: `The Senate-ballot reading of preferences covers federal elections and New South Wales' state elections; choose one on the timeline.` };
      if (spYear(m.year) == null) return { hed: `No Senate preference record for ${m.year}`, dek: `The AEC's machine record opens with the 2004 group voting tickets; every ballot's own order is published from 2016. Choose 2004 or later.` };
      const gvt = spGvtYear(m.year) != null;
      const r = spArea(m, idx);
      if (!spOf(m)) return { hed: `The Senate’s record is loading`, dek: "" };
      if (!r) { const ab = idx.length ? spAbsent(m, m.divs[idx[0]].st) : null; return { hed: ab ? `${spName(ab, true)} had no Senate ticket in ${STATE_NAME[m.divs[idx[0]].st]}` : `Too few of these ballots to read here`, dek: ab ? `So no ballot there could rank it against ${ab === SP_PAIRS[S.spPair][0] ? spB() : spA()}.${dawnOn() ? "" : " Choose another contest in the key."}` : "" }; }
      const per = idx.map((i) => ({ i, v: spDivValue(m, m.divs[i]) })).filter((x) => x.v != null).sort((p, q) => q.v - p.v);
      const hi = per[0], lo = per[per.length - 1];
      if (gvt) return { hed: `${f1(r.share)}% of ${spWho()} Senate tickets put ${spA()} ahead of ${spB()}${where}`,
        dek: `In ${m.year} a party-box vote copied the party's lodged group voting ticket, so these shares read the parties' own orders over ${int(r.n)} ticket-bound ballots — how voters numbered their own papers is published only from 2016.${per.length > 1 ? ` Seat by seat it ran from ${f1(lo.v)}% in ${ds(m.divs[lo.i].n)} to ${f1(hi.v)}% in ${ds(m.divs[hi.i].n)}.` : ""}` };
      return { hed: `${f1(r.share)}% of ${spWho()} Senate voters ranked ${spA()} ahead of ${spB()}${where}`,
        dek: `${int(r.n)} of these ballots numbered either party; another ${f1(r.nei)}% numbered neither.${per.length > 1 ? ` Seat by seat it ran from ${f1(lo.v)}% in ${ds(m.divs[lo.i].n)} to ${f1(hi.v)}% in ${ds(m.divs[hi.i].n)}.` : ""} Senate ballots show how voters rank parties everywhere, including contests the House never counted.` };
    }
    case "flow": {
      const F = S.from, name = possW(F), rival = vsW();
      let toA = 0, tot = 0, xN = 0, xT = 0;
      const per = [];
      for (const i of idx) { const d = m.divs[i]; if (!flowSeat(d)) continue; let a = 0, t = 0; for (const f of d.flows) if (f.cand.b === F) { a += d.alpSide === 0 ? f.ta : f.tb; t += f.ta + f.tb; if (f.exh != null) { xN += f.exh; xT += f.ta + f.tb + f.exh; } } if (t) { toA += a; tot += t; per.push({ i, v: (100 * a) / t, t }); } }
      if (!tot) return { hed: `None of ${name} preferences were split between Labor and ${rival}${where}`, dek: "" };
      const share = (100 * toA) / tot;
      if (m.res.flBasis === "modelled") {
        const e = flowErrOf(m, F);
        return { hed: `${f0(share)}% of ${name} preferences modelled to go to Labor${S.vs === "onp" ? " over One Nation" : ""}${where}`, dek: `No ${isQld() ? "Queensland" : "South Australian"} count records how ${name} preferences flowed, so each district’s share is modelled from the elections whose splits are published${e ? `; ${flowErrWords(e)}` : ""}. Shown across the ${per.length} districts whose count finished Labor against ${rival}.` };
      }
      const hed = `${f0(share)}% of ${name} preferences went to Labor${S.vs === "onp" ? " over One Nation" : ""}${where}`;
      per.sort((a, b) => a.v - b.v);
      const lo = per[0], hi = per[per.length - 1];
      const opv = m.res.flOpv && xT ? ` Under New South Wales’s optional preferences another ${f0((100 * xN) / xT)}% of ${name} ballots exhausted before the final two.` : "";
      const dek = `Counted in the ${per.length === 1 ? "one seat" : `${nW(per.length)} seats`}${where} that finished Labor against ${rival}.${per.length === 1 ? "" : ` The share ran from ${f0(lo.v)}% in ${ds(m.divs[lo.i].n)} to ${f0(hi.v)}% in ${ds(m.divs[hi.i].n)}.`}${opv}`;
      return { hed, dek };
    }
    case "informal": {
      const exh = infModeOf(m) === "exhaust";
      const hed = exh ? `${f1(A.exhPct)}% of ballots${where} exhausted before the final two` : `${f1(A.infPct)}% of ballots${where} were informal`;
      const r = idx.map((i) => ({ i, v: exh ? m.divs[i].exhPct : m.divs[i].infPct })).filter((x) => x.v != null).sort((a, b) => b.v - a.v);
      if (exh) {
        const dek = `Under New South Wales’s optional-preferential vote, a ballot leaves the count when its numbered candidates are gone. The highest rate was ${ds(m.divs[r[0].i].n)}’s ${f1(r[0].v)}%${byNote(m.divs[r[0].i])}; the lowest ${ds(m.divs[r[r.length - 1].i].n)}’s ${f1(r[r.length - 1].v)}%.`;
        return { hed, dek };
      }
      const pa = prev && Y[prev] && Y[prev].areas ? Y[prev].areas[st] : null;
      const dek = `${pa ? `${Math.abs(A.infPct - pa.infPct) < 0.05 ? "Unchanged" : A.infPct >= pa.infPct ? "Up" : "Down"} from ${f1(pa.infPct)}% in ${prev}. ` : ""}The highest rate was ${ds(m.divs[r[0].i].n)}’s ${f1(r[0].v)}%${byNote(m.divs[r[0].i])}; the lowest ${ds(m.divs[r[r.length - 1].i].n)}’s ${f1(r[r.length - 1].v)}%.`;
      return { hed, dek };
    }
    case "seifa": {
      if (isDemo()) return areaDemo(m, st, idx, where, isNowM);
      const ix = S.index, scored = idx.filter((i) => m.divs[i].seifa[ix] && m.divs[i].seifa[ix].pct != null).sort((a, b) => m.divs[a].seifa[ix].pct - m.divs[b].seifa[ix].pct);
      if (scored.length < 10) return { hed: `${IX_NAME[ix]}${where}`, dek: "" };
      const q = Math.round(scored.length / 5), low = scored.slice(0, q), high = scored.slice(-q);
      const fams = ["alp", "lnp", "ind", "grn", "onp", "oth"];
      const topOf = (xs) => fams.map((f) => [f, seatCount(m, xs, f)]).sort((a, b) => b[1] - a[1]);
      const lt = topOf(low), ht = topOf(high);
      const verb = isNowM ? "holds" : "won";
      const adv = ix === "irsd" ? ["most disadvantaged", "least disadvantaged"] : ix === "ier" || ix === "ieo" ? [`lowest on ${IX_NAME[ix].toLowerCase()}`, "highest"] : ["least advantaged", "most advantaged"], after = adv[1] === "highest"; // ("the 30 seats lowest on economic resources")
      const lead0 = lt[0][0], lv = verb === "holds" ? (lead0 === "ind" || lead0 === "grn" ? "hold" : "holds") : "won";
      const hed = `${cap(FAM_PL[lead0])} ${lv} ${ofFifth(lt[0][1], q)} ${after ? "" : adv[0] + " "}${dawnOn() ? dmSeatsIn(m, st, after ? " " + adv[0] : "") : `seats${where}${after ? " " + adv[0] : ""}`}`;
      const hs = ht.filter((x) => x[1]);
      const first = hs[0], rest = hs.slice(1).map(([f, n]) => `${FAM_PL[f]} ${n}`);
      const v1 = verb === "holds" ? (first[0] === "ind" || first[0] === "grn" ? "hold" : "holds") : "won";
      const dek = `${dawnOn() ? fifthEnd(q, adv[1], hs, (f) => (verb === "holds" ? (f === "ind" || f === "grn" ? "hold" : "holds") : "won")) : `Of the ${q} ${adv[1]}, ${listAnd([`${FAM_PL[first[0]]} ${v1} ${first[1]}`, ...rest])}.`} Seats are ranked on the ABS’s ${IX_NAME[ix].toLowerCase()} index (${IX_ABBR[ix]}), ${seifaWhen(m)}.`;
      return { hed, dek };
    }
  }
  return { hed: "", dek: "" };
}

// "14 of the 30"; on the Dawn page a small number is a word, and all of them are "the five"
const ofFifth = (k, q) => (!dawnOn() ? `${k} of the ${q}` : k === q ? `the ${dmNum(q)}` : `${dmNum(k)} of the ${dmNum(q)}`);
// "Of the 30 most advantaged, Labor won 19, independents six, and the Coalition five"
const fifthEnd = (q, what, xs, have) => (xs.length === 1 ? `${cap(FAM_PL[xs[0][0]])} ${have(xs[0][0])} the ${dmNum(q)} ${what}.` : `Of the ${dmNum(q)} ${what}, ${listAnd(xs.map(([f, n], i) => { const one = n === 1 && (f === "ind" || f === "oth"); return `${one ? (f === "ind" ? "an independent" : "another party") : FAM_PL[f]} ${i ? "" : (one && have(f) === "hold" ? "holds" : have(f)) + " "}${dmNum(n)}`; }))}.`);
// the census people measures, area level: who holds the fifth of seats at each end
const DM_TOP = { lang: ["seats with the most residents speaking another language at home", "most English-speaking"], a65: ["seats with the most residents aged 65 and over", "with the fewest"], a2034: ["seats with the most residents aged 20 to 34", "with the fewest"], fborn: ["seats with the most residents born overseas", "with the fewest"], uni: ["seats with the most university graduates", "with the fewest"], blue: ["seats with the most blue-collar workers", "with the fewest"], y12: ["seats where the most people finished Year 12", "with the fewest"], y10less: ["seats where the most people finished school at Year 10 or earlier", "with the fewest"], atsci: ["seats with the most Indigenous Australians", "with the fewest"], arrmed: ["seats with the newest median year of arrival in Australia", "with the oldest median arrival year"], arr10: ["seats where the most overseas-born residents came in the decade before the census", "with the fewest"], engpoor: ["seats with the weakest spoken English", "with the strongest"], u15: ["seats with the most children under 15", "with the fewest"], onepar: ["seats with the most one-parent families", "with the fewest"],
  pt: ["seats where the most people travel to work by public transport", "with the fewest"], noncit: ["seats with the most non-citizens", "with the fewest"], bigfam: ["seats where the most women have had more than two children", "with the fewest"], hl: ["seats with the most homeless residents", "with the fewest"], unemp: ["seats with the most people out of work", "with the fewest"], uny: ["seats with the highest youth unemployment", "with the lowest"] };
// Ancestry option phrases, generated per option of the select menu
const ANC_TOP = Object.fromEntries((typeof ANC_NAME !== "undefined" ? Object.entries(ANC_NAME) : []).map(([k, n]) => [k, [`seats where the most residents named ${n} ancestry`, "with the fewest"]]));
// the Occupation classes' phrases (2021-census-era frames only), hand-written
// per class since the basis is workers, the lens's political cleavage basis
const OCC_TOP = { socprof: ["seats with the most professionals in education, health, welfare, the arts, and media", "with the fewest"], biztech: ["seats with the most business and technical professionals and corporate managers", "with the fewest"], farmer: ["seats with the most farmers and farm managers", "with the fewest"], farmwrk: ["seats with the most farm, forestry, and garden workers", "with the fewest"], hospmgr: ["seats with the most hospitality, retail, and service managers", "with the fewest"], trades: ["seats with the most tradespeople", "with the fewest"], routine: ["seats with the most routine manual workers", "with the fewest"] };
// the Industry divisions' phrases, generated like Ancestry's (the basis is
// shares of employed people; the division-name copy pluralises like the
// ABS's own "workers in …" phrasing the lens menu rides)
const IND_TOP = Object.fromEntries((typeof INDISMS !== "undefined" ? Object.entries(INDISMS) : []).map(([k, t]) => [k, [t.replace(/^work/, "seats with the most workers"), "with the fewest"]]));
// Marital status option phrases, per option of the select menu (the
// census counts only people aged 15+ on this measure)
const MAR_TOP = Object.fromEntries((typeof MAR_NAME !== "undefined" ? Object.entries(MAR_NAME) : []).map(([k, n]) => [k, [`seats where the most people aged 15+ ${MARISMS[k]}`, "with the fewest"]]));
const REL_TOP = { norel: ["seats where the most residents say they have no religion", "with the fewest"], cath: ["seats with the most Catholic residents", "with the fewest"], angl: ["seats with the most Anglican residents", "with the fewest"], unch: ["seats with the most Uniting Church residents", "with the fewest"], pres: ["seats with the most Presbyterian residents", "with the fewest"], orth: ["seats with the most Orthodox residents", "with the fewest"], budd: ["seats with the most Buddhist residents", "with the fewest"], isl: ["seats with the most Muslim residents", "with the fewest"], hind: ["seats with the most Hindu residents", "with the fewest"], jew: ["seats with the most Jewish residents", "with the fewest"] };
const TEN_TOP = { mort: ["seats with the most homes owned with a mortgage", "with the fewest"], rent: ["seats with the most rented homes", "with the fewest"], own: ["seats with the most homes owned outright", "with the fewest"], rentPub: ["seats with the most public housing", "with the fewest"] };
// the pair-of-phrases for a birthplace country (the low end is the seats with the fewest born there, not the most Australia-born)
const COB_TOP = { uk: ["seats where the most residents were born in the United Kingdom", "with the fewest"], eng: ["seats where the most residents were born in England", "with the fewest"], ind: ["seats where the most residents were born in India", "with the fewest"], chn: ["seats where the most residents were born in China", "with the fewest"], nzl: ["seats where the most residents were born in New Zealand", "with the fewest"], phl: ["seats where the most residents were born in the Philippines", "with the fewest"], vnm: ["seats where the most residents were born in Vietnam", "with the fewest"], zaf: ["seats where the most residents were born in South Africa", "with the fewest"], ita: ["seats where the most residents were born in Italy", "with the fewest"], lka: ["seats where the most residents were born in Sri Lanka", "with the fewest"], sct: ["seats where the most residents were born in Scotland", "with the fewest"] };
// the measures' census basis as copy: 2001 reads its own census area
// figures measured-only (the frame's floor year, its census ~3 months
// before election day); 2004-2019 blend their bracketing censuses; the
// income lanes (2013 on) count adults
const DB = {
  venue: {
    seats: (c) => `From the ${c} census, of the census areas the polling places stand in: the AEC’s record of where voters live begins in 2016.`,
    who: "of residents of the census area it stands in",
    whoAdults: "of the adults of the census area it stands in",
    note: (c) => `From the ${c} census, of the census areas the polling places stand in.`,
  },
  voter: {
    seats: "From the 2021 census, counted where each seat’s voters live.",
    who: "of residents where this place’s voters live",
    whoAdults: "of the adults near here",
    note: "From the 2021 census, counted where its voters live.",
  },
  // a state election has no AEC vote record to pool on; the figures are the
  // SA1 census areas that make up each district
  sa1: {
    seats: "From the 2021 census, of the SA1 census areas that make up each district.",
    who: "of residents of the district’s SA1 census areas",
    whoAdults: "of the adults of the district’s SA1 census areas",
    note: "From the 2021 census, of the district’s SA1 census areas.",
  },
  // a state polling place reads the ONE SA1 census area its venue stands in
  sa1Booth: {
    who: "of residents of the SA1 census area it stands in",
    whoAdults: "of the adults of the SA1 census area it stands in",
    note: "From the 2021 census, of the SA1 census area the place stands in.",
  },
};
// (a state election reads one census, the nearest: 2011's, 2016's or 2021's)
const sa1Copy = (o, m) => Object.fromEntries(Object.entries(o).map(([k, t]) => [k, t.replace("2021", String(m.demoYear ?? 2021))]));
// which census the seats' advantage indexes are ranked from: a federal election between two reads both, 2001 and
// every state election one
const seifaWhen = (m) => (m.demoInterp ? `interpolated between the ${m.demoInterp.c0} and ${m.demoInterp.c1} censuses to election day` : `from the ${m.demoBasis === "sa1" ? m.demoYear ?? 2021 : m.year === 2001 ? 2001 : 2021} census`);
const demoCopy = (m, key) => {
  if (m.demoBasis === "sa1") return sa1Copy(DB.sa1, m);
  const db = DB[m.demoBasis === "venue" ? "venue" : "voter"], [c0, c1] = demoFrom(m, key);
  if (c1 == null) return m.demoBasis === "venue" ? { seats: db.seats(c0), who: db.who, whoAdults: db.whoAdults, note: db.note(c0) } : db;
  return {
    seats: `Interpolated between the ${c0} and ${c1} censuses to election day${m.demoBasis === "venue" ? ", of the census areas the polling places stand in" : ", counted where each seat’s voters live"}.`,
    who: db.who,
    whoAdults: db.whoAdults,
    note: `Interpolated between the ${c0} and ${c1} censuses to election day.`,
  };
};
// polling-place cards read one area, not a district pool
const demoBoothCopy = (m, key) => (m.demoBasis === "sa1" ? sa1Copy(DB.sa1Booth, m) : demoCopy(m, key));
// the note under a list of several measures: the censuses they share, and the incomes' own where those differ
const factsNote = (m, copy = demoCopy) => {
  const all = demoFrom(m, "all"), inc = demoFrom(m, "inc");
  return `${copy(m, "all").note}${hasInc(m) && String(all) !== String(inc) ? ` Incomes are ${inc.length > 1 ? `interpolated between the ${inc[0]} and ${inc[1]} censuses` : `from the ${inc[0]} census`}.` : ""}`;
};
// one income sentence for a seat or place facts list: both band shares,
// then the household median, in the census year's own dollars; "" when
// the place carries no income lane at all. Booth rows arrive as
// {loinc, hiqinc, medIncWeekly} from the demo tuple's cells and the
// parallel medinc lane; seat rows arrive as the divId demo dict
function incFact(m, dm) {
  if (!dm) return "";
  const parts = [];
  if (dm.loinc != null || dm.hiqinc != null) {
    const pair = [];
    const hh = incHH(m);
    if (dm.loinc != null) pair.push(`${f0(100 * dm.loinc)}% of ${hh ? "households earn" : "adults live in households earning"} ${incLoFrag(m)}`);
    if (dm.hiqinc != null) pair.push(`${f0(100 * dm.hiqinc)}% ${hh ? "earn" : "in households earning"} ${incHiQFrag(m)}`);
    parts.push(`${pair.join(", ")}${incEpoch(m)}`);
  }
  if (dm.medIncWeekly != null) parts.push(`the median weekly household income is ${mny(dm.medIncWeekly)}${incEpoch(m)}`);
  return parts.length ? `${parts.join("; ")}.` : "";
}
const DEMO_EARLY = { hed: "Census figures start at the 1993 election", dek: "Census-linked people figures exist only from the 1993 election on: 1993 and 1996 blend the 1991 and 1996 censuses to election day, 1998 blends the 1996 and 2001 censuses, the 2001 election reads the 2001 census itself, every election from 2004 to 2019 blends between the two censuses that bracket it to election day, and 2022 reads the 2021 census." };
// "residents in Fowler who speak another language": the place comes before a "who"
const popIn = (pop, where) => (/ who /.test(pop) ? pop.replace(" who ", `${where} who `) : pop + where);
function areaDemo(m, st, idx, where, isNowM) {
  // (a Seat type filter pools its own seats' census shares)
  const k = S.index, A = clsFilter(m) ? { demo: demoOf(m, idx) } : m.areas[st];
  if (!A.demo) return DEMO_EARLY;
  const med = incMed() ? m.incomeCuts && m.incomeCuts.medWeekly : null;
  const medAge = ageMed() ? m.ageCuts && m.ageCuts.medAge : null;
  // the arrival-year median lane: the pooled median interpolates the
  // pooled bands, null's the era-open cohorts gone to print lumps
  const medArr = arrMed() ? (A.demo && A.demo.arrMed) : null;
  // medians never pool, so a state area lends the national figure; the state elections and 1998 have none on
  // file, and their seats' own medians speak for themselves
  const none = (incMed() && med == null) || (ageMed() && medAge == null);
  const scored = idx.filter((i) => demoShare(m.divs[i]) != null).sort((a, b) => demoShare(m.divs[b]) - demoShare(m.divs[a]));
  const part = st !== "AUS" || !!clsFilter(m), whose = !part ? "the" : `${ausW()}’s`, lent = part && (incMed() || ageMed());
  const share = none ? "" : incMed()
    ? `${whose} median weekly household income is ${mny(med)}${incEpoch(m)}`
    : ageMed()
      ? `${whose} median age is ${medAge}`
      : arrMed()
        ? `${part ? `the median arrival year${where}` : "the median year of arrival in Australia"} is ${Math.round(medArr)}`
        : `${f1(demoAreaShare(A.demo))}% of ${popIn(censusWho(m, k).pop, where)} ${censusWho(m, k).pred}`;
  const note = demoCopy(m).seats;
  if (scored.length < 10) {
    if (!(lent || none) || !scored.length) return { hed: cap(share), dek: note };
    // too few seats for a fifth, and no median of its own: its two ends
    const [hi, lo] = [scored[0], scored[scored.length - 1]].map((i) => m.divs[i]), v = (d) => (incMed() ? `${mny(demoShare(d))} a week` : String(Math.round(demoShare(d)))), what = incMed() ? "The median household earns" : "The median age";
    return { hed: v(hi) === v(lo) ? `${what}${incMed() ? "" : " is"} ${v(hi)} in ${scored.length === 1 ? ds(hi.n) : scored.length === 2 ? "both seats" : `all ${words(scored.length)} seats`}` : `${what}${incMed() ? "" : " runs"} from ${v(lo)} in ${ds(lo.n)} to ${v(hi)} in ${ds(hi.n)}`, dek: `${share ? `${share}. ` : ""}${note}` };
  }
  const q = Math.round(scored.length / 5), high = scored.slice(0, q), low = scored.slice(-q);
  const fams = ["alp", "lnp", "ind", "grn", "onp", "oth"];
  const topOf = (xs) => fams.map((f) => [f, seatCount(m, xs, f)]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]);
  const verbOf = (f) => (isNowM ? (f === "ind" || f === "grn" ? "hold" : "holds") : "won");
  const ht = topOf(high), lt = topOf(low);
  const top = isCob() ? COB_TOP[S.cob] : isRel() ? REL_TOP[S.rel] : isTen() ? TEN_TOP[S.ten] : isAnc() ? ANC_TOP[S.anc] : isOcc() ? OCC_TOP[S.occ] : isInd() ? IND_TOP[S.ind] : isMar() ? MAR_TOP[S.mar] : isInc() ? incTop(m, S.incMode) : isAge() ? AGE_TOP[S.ageMode] : isEdu() ? DM_TOP[S.eduMode] : isFam() ? DM_TOP[S.famMode] : isImm() ? DM_TOP[S.immMode] : DM_TOP[k];
  const hed = `${cap(FAM_PL[ht[0][0]])} ${verbOf(ht[0][0])} ${ofFifth(ht[0][1], q)} ${dawnOn() ? top[0].replace(/^seats\b(.*)$/, (_, r) => `${dmSeatsIn(m, st, r)}`) : `${top[0]}${where}`}`;
  const rest = lt.slice(1).map(([f, n]) => `${FAM_PL[f]} ${n}`);
  const dek = `${dawnOn() ? fifthEnd(q, top[1], lt, verbOf) : `Of the ${q} ${top[1]}, ${FAM_PL[lt[0][0]]} ${verbOf(lt[0][0])} ${lt[0][1]}${rest.length ? `, ${listAnd(rest)}` : ""}.`} ${share ? `${lent ? "" : "Overall, "}${share}. ` : ""}${note}`;
  return { hed, dek };
}

/* ----- how the votes were cast -----
   A seat's or an area's formal votes by how they were cast, and Labor's two-party share of
   each pile where the count gives it (vt2, build_vote_piles.py): every seat from 2016, before
   that the seats whose final two were Labor and the Coalition, and none in 1993.
   Mobile teams take votes in the days before the election, in remote communities above all,
   so they can't count as "on the day": from VT_MOB of the votes they have a row of their own
   (Lingiari, the NT). Below it they stay in the day's row, where they change nothing.
   The piles are counts, not samples, so any gap between two is real. The sentence's rules are
   about what's worth saying: it compares the day with the two big kinds of early vote, skips a
   pile too small to tell us about a seat (VT_SAY), and calls a gap under VT_LEVEL much the same. */
const VT_MOB = 0.05, VT_CELL = 100, VT_SAY = 500, VT_LEVEL = 0.5;
const VT_ROWS = [["day", "On the day", "var(--ink-2)"], ["mob", "Mobile teams", "var(--ink-3)"], ["ppvc", "Early centres", "var(--ink-faint)"], ["pre", "Early, by declaration", "color-mix(in oklch, var(--ink-faint) 50%, var(--line))"], ["post", "Postal", "var(--accent)"], ["other", "Absent and other", "var(--line)"]];
function vtRows(divs) {
  const two = {}, add = (k, p) => { const t = (two[k] ??= [0, 0]); t[0] += p[0]; t[1] += p[1]; };
  const votes = { ppvc: 0, pre: 0, post: 0, other: 0 };
  let ord = 0, seats2 = 0;
  for (const d of divs) {
    const v = d.vt;
    ord += v.ord; votes.ppvc += v.ppvc || 0; votes.pre += v.pre || 0; votes.post += v.post || 0; votes.other += (v.abs || 0) + (v.prov || 0);
    if (!d.vt2) continue;
    seats2++;
    for (const [k, p] of Object.entries(d.vt2)) add(k === "abs" || k === "prov" ? "other" : k, p);
  }
  const tot = ord + votes.pre + votes.post + votes.other;
  votes.mob = two.mob ? two.mob[0] + two.mob[1] : 0;
  if (votes.mob >= VT_MOB * tot) votes.day = ord - votes.ppvc - votes.mob;
  else { votes.day = ord - votes.ppvc; votes.mob = 0; if (two.mob) add("day", two.mob); }
  const rows = VT_ROWS.filter(([k]) => votes[k] > 0).map(([k, l, c]) => {
    const t = two[k], n = t ? t[0] + t[1] : 0;
    return { k, l, c, v: votes[k], n, lab: n >= VT_CELL ? (100 * t[0]) / n : null };
  });
  return { rows, tot, seats2 };
}
function vtFinding(rows) {
  const at = (k) => { const r = rows.find((x) => x.k === k); return r && r.n >= VT_SAY ? r.lab : null; };
  const day = at("day");
  if (day == null) return "";
  const piles = [["post", "by post"], ["ppvc", "at early centres"]].filter(([k]) => at(k) != null).map(([k, w]) => ({ w, g: at(k) - day }));
  if (!piles.length) return "";
  const moved = piles.filter((p) => Math.abs(p.g) >= VT_LEVEL), flat = piles.filter((p) => Math.abs(p.g) < VT_LEVEL);
  if (!moved.length) return `Labor’s two-party share was much the same ${piles.map((p) => p.w).join(" and ")} as on the day.`;
  const way = (p) => `${p.g > 0 ? "higher" : "lower"} ${p.w}`;
  let say = `Labor’s two-party share was ${pts(moved[0].g)} ${way(moved[0])} than on the day`;
  if (moved[1]) say += `, and ${f1(Math.abs(moved[1].g))} ${way(moved[1])}`;
  if (flat[0]) say += `, and much the same ${flat[0].w}`;
  return `${say}.`;
}
// (area: a state's or the country's, which also says what the balloons and the surface leave out)
// The graphic pools counts before taking shares or subtracting the area's
// two-party result. Mobile teams stay with ordinary on-the-day votes, as in
// the national vote-type table; they must not disappear in the chart.
// The count's publication cadence is era-specific, so the bands' membership
// and release labels live per election and are quoted from the AEC's own
// per-election statements (aec-count-timing-statements): clock times exist
// only for 2025; 2016 and 2019 counted postal votes first on the Tuesday
// (2016's last pre-poll counts rolled to the Monday), 2022 on the Sunday.
// Bands always count from the bottom up, the on-the-day ordinary votes first.
const VT_ERAS = {
  2025: [
    ["late", "Early, by declaration & absent and other", ["pre", "abs", "prov"], "Over following days"],
    ["early", "Early centres & postal", ["ppvc", "post"], "From about 9:30 pm"],
    ["day", "On the day", ["day", "mob"], "From about 7 pm"],
  ],
  2022: [
    ["late", "Early, by declaration & absent and other", ["pre", "abs", "prov"], "Over following days"],
    ["post", "Postal", ["post"], "From Sunday"],
    ["early", "Early centres", ["ppvc"], "On the night, the biggest late"],
    ["day", "On the day", ["day", "mob"], "On the night"],
  ],
  2019: [
    ["late", "Early, by declaration & absent and other", ["pre", "abs", "prov"], "Over following days"],
    ["post", "Postal", ["post"], "From Tuesday"],
    ["early", "Early centres", ["ppvc"], "On the night"],
    ["day", "On the day", ["day", "mob"], "On the night"],
  ],
  2016: [
    ["late", "Early, by declaration & absent and other", ["pre", "abs", "prov"], "Over following days"],
    ["post", "Postal", ["post"], "From Tuesday"],
    ["early", "Early centres", ["ppvc"], "On the night, the rest Monday"],
    ["day", "On the day", ["day", "mob"], "On the night"],
  ],
};
// an election only draws the chart where every seat's piles split the final
// two (test-map-page.mjs pins that coverage from 2016 on); "now" rides 2025's
function vtBandsFor(y, senate) { return (senate ? VT_ERAS_SEN : VT_ERAS)[y === "now" ? 2025 : +y] || null; }
/* The Senate's own band sets, timed by the Senate count's own clock in
   the AEC's count-fortnight statements, not copied from the House's rows.
   2025 moved the game: early-centre Senate ballots were never touched on
   election night — their count opened Monday 5 May at out-posted centres,
   while election-night Senate first preferences came from polling places'
   ordinary piles once their division's House count ended (the user-supplied
   labels year). 2019/2022 counted both chambers in one program, so they keep
   the House layout but the Senate's own basis: 2019 election night covered
   every day-cast ballot (HoR AND Senate) plus ">90% of pre-poll votes"
   (media/media-releases/2019/05-20, quotes verbatim), the remaining Senate
   pre-poll first preferences finishing Monday–Tuesday (.../05-21), postal in
   close seats Sunday and everywhere from Tuesday (.../05-20a); 2022's Count
   Timeline says "First preferences were also counted for every Senate ballot
   paper" on election night (media/2022/05-27) with postal from Sunday in
   every division (.../05-22, .../05-27). 2016's timing is quoted too
   (media/media-releases/2016/07-03e: polling places' Senate ballots on the
   night, pre-poll Senate ordinary "may also start on Monday", postal verified
   Monday and counted from Tuesday) — but 2016's venue-split data is provably
   dirty (the producer docstring), so its era shows one whole "Ordinary votes"
   band with its own timing instead of a day/early-centre split it can't
   warrant: an ordinary pile means the 2016 chart carries no day/mob/ppvc
   split, admitted in the band's own label. */
const VT_ERAS_SEN = {
  2025: [
    ["late", "Postal, declaration & other", ["pre", "abs", "prov", "post"], "Over following days"],
    ["early", "Early centres", ["ppvc"], "From Monday, 5 May"],
    ["day", "On the day", ["day", "mob"], "Election night, after House count"],
  ],
  2022: [
    ["late", "Early, by declaration & absent and other", ["pre", "abs", "prov"], "Over following days"],
    ["post", "Postal", ["post"], "From Sunday"],
    ["early", "Early centres", ["ppvc"], "On the night"],
    ["day", "On the day", ["day", "mob"], "On the night"],
  ],
  2019: [
    ["late", "Early, by declaration & absent and other", ["pre", "abs", "prov"], "Over following days"],
    ["post", "Postal", ["post"], "From Tuesday"],
    ["early", "Early centres", ["ppvc"], "On the night"],
    ["day", "On the day", ["day", "mob"], "On the night"],
  ],
  2016: [
    ["late", "Early, by declaration & absent and other", ["pre", "abs", "prov"], "Over following days"],
    ["post", "Postal", ["post"], "From Tuesday"],
    ["ord", "Ordinary votes", ["ord"], "Election night, rest from Monday"],
  ],
};
// the measure toggle's parties and words. 2PP stays the default reading of
// the bands; each other measure is that grouping's first-preference share of
// a pile, pooled straight from each seat's vt3 first-preference piles
const VT_PARTIES = [["tpp", "2PP"], ["alp", "ALP"], ["lnp", "L/NP"], ["grn", "GRN"], ["onp", "ON"], ["oth", "OTH"]];
const VT_PARTIES_SEN = VT_PARTIES.slice(1); // no 2PP in the Senate: ALP L/NP GRN ON OTH
// mid-sentence measures by party: heading noun (appended " primary"), owner in the skew note
const VT_WORDS = { alp: "Labor", lnp: "Coalition", grn: "Greens", onp: "One Nation", oth: "other candidates" };
const VT_POSS = { alp: "Labor's", lnp: "the Coalition's", grn: "the Greens'", onp: "One Nation's", oth: "other candidates'" };
let vtMode = "skew", vtParty = "tpp", vtSenParty = "alp", vtLast = null;
/* a Skew/Effect or party switch redraws its own block alone, its buttons held where
   they stood on screen: re-rendering the whole story let the page reflow under
   the reader (it shrank for a frame and the browser pulled the page up) */
function vtRedraw(sel) {
  const old = $("#story .vt-chart"), btn = old && old.querySelector(sel);
  if (!old || !vtLast) { renderStory(true); $(`#story ${sel}`)?.focus({ preventScroll: true }); return; }
  const top = btn.getBoundingClientRect().top, html = document.documentElement, anchor = html.style.overflowAnchor;
  html.style.overflowAnchor = "none";
  const box = document.createElement("div");
  box.innerHTML = vtBandsBlock(vtLast.divs, vtLast.area, vtLast.geography, vtLast.senate);
  const next = box.firstElementChild;
  old.replaceWith(next);
  const nb = next.querySelector(sel);
  const shift = Math.round(nb.getBoundingClientRect().top - top);
  if (shift) { if (FS.on && FS.scroll && FS.scroll.contains(next)) FS.scroll.scrollTop += shift; else window.scrollBy(0, shift); }
  html.style.overflowAnchor = anchor;
  nb.focus({ preventScroll: true });
}
function setVtMode(mode) {
  if (!["skew", "effect"].includes(mode) || mode === vtMode) return;
  vtMode = mode;
  vtRedraw(`[data-vt-mode="${mode}"]`);
}
function setVtParty(party) {
  if (!VT_PARTIES.some(([k]) => k === party) || party === vtParty) return;
  vtParty = party;
  vtRedraw(`[data-vt-party="${party}"]`);
}
function setVtSenParty(party) {
  if (!VT_PARTIES_SEN.some(([k]) => k === party) || party === vtSenParty) return;
  vtSenParty = party;
  vtRedraw(`[data-vt-party="${party}"]`);
}
// the margin list's two reads — tightest margins ("Most marginal") or widest
// ("Safest"); the head's up/down toggle flips it and re-renders like setVtMode
let closeSafe = false;
function setCloseSafe(safe) {
  if (safe === closeSafe) return;
  closeSafe = safe;
  renderStory(true);
  $("#story [data-close-toggle]")?.focus({ preventScroll: true });
}
function vtBands(divs, senate) {
  const counts = {}, total2 = [0, 0], fpart = { i: -1, counts: {}, total: 0 };
  const parties = senate ? VT_PARTIES_SEN : VT_PARTIES;
  for (const [i, [k]] of parties.entries()) if (k === (senate ? vtSenParty : vtParty)) fpart.i = senate ? i : i - 1; // tpp is VT_PARTIES[0]: fams in 5-wide order behind it
  let tot = 0;
  const pileN = {}; // senate: the pile's ballots = its five families' sum
  for (const d of divs) {
    if (!senate) {
      const v = d.vt;
      tot += (v.ord || 0) + (v.pre || 0) + (v.post || 0) + (v.abs || 0) + (v.prov || 0);
      for (const [k, p] of Object.entries(d.vt2 || {})) {
        const t = (counts[k] ??= [0, 0]);
        t[0] += p[0]; t[1] += p[1];
        total2[0] += p[0]; total2[1] += p[1];
      }
      if (fpart.i < 0 || !d.vt3) continue;
      for (const [k, p] of Object.entries(d.vt3)) {
        fpart.counts[k] = (fpart.counts[k] || 0) + p[fpart.i];
        fpart.total += p[fpart.i];
      }
      continue;
    }
    if (!d.vts) continue;
    for (const [k, p] of Object.entries(d.vts)) {
      const pt = p[0] + p[1] + p[2] + p[3] + p[4];
      pileN[k] = (pileN[k] || 0) + pt;
      tot += pt;
      fpart.counts[k] = (fpart.counts[k] || 0) + p[fpart.i];
      fpart.total += p[fpart.i];
    }
  }
  // The vote-type counts exhaust each seat's official two-party total;
  // a party measure reads the same piles' first preferences instead; the
  // Senate's piles are nothing BUT first preferences (its five exhaust every
  // pile), so each band denominates on the pile's own ballots
  const primary = senate || fpart.i >= 0;
  const base = primary ? (tot > 0 ? (100 * fpart.total) / tot : null) : total2[0] + total2[1] > 0 ? (100 * total2[0]) / (total2[0] + total2[1]) : null;
  const complete = senate ? divs.every((d) => d.vts) : (fpart.i >= 0 ? divs.every((d) => d.vt3) : divs.every((d) => d.vt2));
  const bands = (vtBandsFor(M().year, senate) || []).map(([k, l, keys, time]) => {
    const v = senate ? keys.reduce((n, key) => n + (pileN[key] || 0), 0) : divs.reduce((n, d) => n + (k === "day" ? (d.vt.ord || 0) - (d.vt.ppvc || 0) : keys.reduce((s, t) => s + (d.vt[t] || 0), 0)), 0);
    const a = primary ? keys.reduce((n, key) => n + (fpart.counts[key] || 0), 0) : keys.reduce((n, key) => n + (counts[key]?.[0] || 0), 0);
    const n = primary ? v : keys.reduce((n, key) => n + (counts[key]?.[0] || 0) + (counts[key]?.[1] || 0), 0);
    const lab = n > 0 ? (100 * a) / n : null;
    return { k, l, time, v, a, n, share: tot > 0 ? 100 * v / tot : 0, lab, skew: complete && lab != null && base != null ? lab - base : null };
  });
  // Counting order runs up the graphic: day, early/postal, then declarations.
  // Pool actual two-party counts, not rounded shares or primary-vote totals.
  let counted = 0, labor = 0;
  for (const r of bands.slice().reverse()) {
    const before = counted > 0 ? 100 * labor / counted : null;
    counted += r.n; labor += r.a;
    r.cumulative = complete && counted > 0 ? 100 * labor / counted : null;
    r.effect = complete && r.n > 0 && before != null ? r.cumulative - before : null;
  }
  return { bands, tot, base };
}
// A figures-menu choice changes the chart's electorate pool as well as its
// heading. A map state or seat selection takes precedence over that menu.
function vtScope(m, st, senate) {
  // the head's own pool: the area, narrowed by the seat-type filter where one is on
  const cls = clsFilter(m), pst = st === "AUS" ? null : st, key = senate ? "vts" : "vt";
  const divs = m.res.divs.filter((d) => d[key] && (!pst || d.st === pst) && (!cls || d.cls === cls));
  const geography = cls && pst ? `${CLS_LOWER[cls]} seats in ${STATE_SHORT[pst]}` : cls ? `${CLS_LOWER[cls]} seats` : pst ? STATE_SHORT[pst] : "nationwide";
  return { divs, geography };
}
function vtBandsBlock(divs, area, geography, senate) {
  const { bands, tot } = vtBands(divs, senate);
  if (!tot) return "";
  vtLast = { divs, area, geography, senate };
  const effect = vtMode === "effect", prim = senate || vtParty !== "tpp", place = geography || divs[0].n.replace(/'/g, "’");
  const partyList = senate ? VT_PARTIES_SEN : VT_PARTIES, selected = senate ? vtSenParty : vtParty;
  // the measure noun: "2PP", or "<Party> primary"
  const word = prim ? `${VT_WORDS[senate ? vtSenParty : vtParty]} primary` : "2PP";
  const heading = effect ? `Change in cumulative ${word}` : place === "nationwide" ? `National ${word} skew` : `Skew on ${place} ${word}`;
  const parties = `<div class="vt-modes vt-parties" role="group" aria-label="Vote-type party">${partyList.map(([k, lab]) => `<button type="button" class="vt-mode${k === "tpp" ? "" : ` t-${k}`}" data-vt-party="${k}" aria-pressed="${selected === k}">${lab}</button>`).join("")}</div>`;
  const modes = `<div class="vt-modes" role="group" aria-label="Vote-type measure"><button type="button" class="vt-mode" data-vt-mode="skew" aria-pressed="${!effect}">Skew</button><button type="button" class="vt-mode" data-vt-mode="effect" aria-pressed="${effect}">Effect</button></div>`;
  const measure = prim ? word : "Labor 2PP";
  const rows = bands.map((r, ri) => {
    const value = effect ? r.effect : r.skew, text = effect && value == null ? "—" : sgn(value);
    const tone = value != null && Math.abs(value) >= 0.05 ? (value > 0 ? (prim ? `t-${senate ? vtSenParty : vtParty}` : "vt-alp") : prim ? "" : "vt-lnp") : "";
    const reading = effect
      ? value != null ? `${text} percentage-point change in ${place} cumulative ${measure}` : ri === bands.length - 1 && r.cumulative != null ? "Opening count; no preceding group" : `Change in cumulative ${prim ? "primary" : "two-party"} share unavailable`
      : value == null ? `${prim ? "primary" : "two-party"} skew unavailable` : `${text} percentage points on ${place} ${measure}`;
    return `<div class="vt-band vt-band-${r.k}" role="listitem" style="--vt-share:${r.share}" aria-label="${esc(`${f1(r.share)}%, ${r.l}; counting ${r.time.toLowerCase()}; ${reading}`)}"><b class="vt-share">${f1(r.share)}%</b><span class="vt-label">${esc(r.l)}<small class="vt-time">${esc(r.time)}</small></span><b class="vt-skew ${tone}">${text}</b></div>`;
  }).join("");
  const notes = effect
    ? [`Percentage-point change in ${prim ? `the cumulative ${word}` : "Labor’s cumulative 2PP"} when each group is added, counting from bottom to top. The opening count has no preceding group.`, "Illustrative sequence, not actual election-night reporting: batches overlap, and postal and declaration votes arrive over several days. Mobile teams are included with on-the-day ordinary votes."]
    : [`Skews are percentage points in ${prim ? `${VT_POSS[senate ? vtSenParty : vtParty]} primary share` : "Labor’s two-party share"}. Mobile teams are included with on-the-day ordinary votes.`];
  if (area) notes.push("Postal, absent, and declaration votes have no place on the map, so balloons and the surface leave them out.");
  return `<div class="st-sec vt-chart"><h3>How votes were cast <small>${int(tot)}${senate ? " Senate" : ""} formal</small></h3>${parties}${modes}<p class="vt-skew-head">${esc(heading)}</p><div class="vt-bands" role="list" aria-label="${esc(`Formal vote shares and ${effect ? "effect on count" : prim ? `${word} skews` : "two-party skews"}, ${place}`)}">${rows}</div>${notes.map((n) => `<p class="st-note">${n}</p>`).join("")}</div>`;
}
function vtBlock(divs, area, geography, senate) {
  if (senate) return vtBandsFor(M().year, true) ? vtBandsBlock(divs, area, geography, true) : "";
  if (vtBandsFor(M().year)) return vtBandsBlock(divs, area, geography, false);
  const { rows, tot, seats2 } = vtRows(divs), two = rows.some((r) => r.lab != null);
  const notes = [vtFinding(rows)];
  if (!two) notes.push(M().year === 1993 ? "The 1993 count doesn’t split the final two by how votes were cast." : `The count splits these votes two-party only where the final two were Labor and ${coalW(0)}.`);
  else if (area && seats2 < divs.length) notes.push(`Labor’s share comes from the ${seats2} of ${divs.length} seats whose final two were Labor and ${coalW(0)}.`);
  if (area) notes.push("Postal, absent, and declaration votes have no place on the map, so balloons and the surface leave them out.");
  return `<div class="st-sec"><h3>How votes were cast <small>${int(tot)} formal</small></h3><div class="stack">${rows.map((r) => `<i style="width:${(100 * r.v) / tot}%;background:${r.c}" title="${r.l}"></i>`).join("")}</div><table class="tbl vt-tbl"><thead><tr><th>Vote</th><th>Share</th>${two ? "<th>Labor 2PP</th>" : ""}</tr></thead><tbody>${rows.map((r) => `<tr><td><i class="sw" style="background:${r.c}"></i>${r.l}</td><td>${f1((100 * r.v) / tot)}%</td>${two ? `<td>${f1(r.lab)}</td>` : ""}</tr>`).join("")}</tbody></table>${notes.filter(Boolean).map((n) => `<p class="st-note">${n}</p>`).join("")}</div>`;
}

function storyArea(m, st) {
  // st is the area: the whole frame ("AUS") or the State filter's state; a
  // Seat type filter narrows it to that type's seats (scopeArea)
  const aus = st === "AUS", cls = clsFilter(m), { A, idx, N } = scopeArea(m, st);
  const winnerish = S.lens === "winner" || S.lens === "cls";
  const { hed, dek, stat, quiet, note } = areaHedDek(m, st);
  /* the same head in every lens: a filtered view titles itself by the filter —
     the seat type, else the state — with the election's year after a middot
     on election frames (user call: "New South Wales · 2025", "Inner metro ·
     2025"); the meta counts the seats behind the figures, naming the state
     where a seat type narrows it ("New South Wales · 12 divisions") */
  const filt = cls ? CLS_SHORT[cls] : aus ? null : STATE_TITLE[st];
  // the Senate lanes' head reads the chamber (the same gate as the figures')
  const senLanes = S.lens === "senate" || (S.lens === "senpref" && svYear(m.year) != null);
  const senDeck = senLanes && !cls ? SENY[isNowY(m.year) ? "now" : m.year] || null : null;
  const title = filt ? `${filt}${isNowY(m.year) ? "" : ` · ${m.year}`}` : (m.year === "now" ? (senDeck ? "The Senate today" : "The House today") : isNowY(m.year) ? "The Assembly today" : STATE_YEARS.has(m.year) ? (isNSW() ? "New South Wales election" : isVic() ? "Victorian election" : isQld() ? "Queensland election" : WA_YEARS.has(m.year) ? "Western Australian election" : isNT() ? "Northern Territory election" : isTas() ? "Tasmanian election" : isAct() ? "ACT election" : "South Australian election") : `${yearLabel(m.year)} election`);
  // never the date — the eyebrow line above the map already carries it; on
  // the today head the member count is the chamber's senators under the
  // Senate lanes (an election frame's divisions stand either way)
  const senSt = senDeck && !aus ? st : null, senN = senDeck && isNowY(m.year) ? senDeck.divs.filter((d) => !senSt || d.st === senSt).length : N;
  const hcHead = TAS_YEARS.has(m.year) || ACT_YEARS.has(m.year);
  const meta = hcHead ? `${m.divs.length} electorates · ${senN} elected` : `${cls && !aus ? `${esc(STATE_TITLE[st])} · ` : ""}${senN} ${isNowY(m.year) ? (senN === 1 ? "member" : "members") : seatNoun()}`;
  /* the figures block is every lens's: the seats, the two-party count and the
     primaries for the filtered pool. The Winner and Seat type lenses say no
     more than their figures (a dek only where words carry what figures can't);
     the two-party lens's figure is its finding; every other lens adds its
     finding in a line of prose under them */
  const figs = stat || seatStat(m, st, `${hed}.`, aus && m.year === "now" ? NOW_AUS_DEK.now : null);
  // (a seat-type filter keeps the changes in its own seats)
  const chPool = new Set(idx), chList = (m.changes || []).filter((c) => chPool.has(m.byName.get(c.div)));
  // the pool's own changed seats, at every scope; under the Senate lanes the
  // chamber's own change list stands in place of the House's (user report
  // 2026-11-10), state-scoped the same way, each row linking to the senator it names
  const list = senDeck && m.senChanges ? m.senChanges.filter((c) => st === "AUS" || c.st === st) : chList;
  const chWord = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"][list.length] || String(list.length);
  /* an as-it-stands frame says so under its title: how many changes stand
     between these figures and the election's, which the seats' change line
     then counts party by party and the list under the figures names
     (2026-11-13: this line and that list replace the word-note that sat
     under the seats' key and pointed "see below" past the chamber) */
  const todayDek = isNowY(m.year) ? `${chWord} ${list.length === 1 ? "change" : "changes"} since the ${frameBaseY(m.year)} election.` : "";
  let h = head(title, meta, winnerish || quiet ? "" : hed, quiet ? "" : dek, figs, todayDek);
  if (note) h += `<p class="st-note">${note}</p>`;
  // a state election's two-party row counts only the classic pairs: say so under the figures
  if (isState() && A.tpp != null) { const classicN = idx.filter((i) => m.divs[i].tpp != null).length; h += `<p class="st-note">Only the ${classicN} districts whose count finished Labor against ${coalW(0)} carry the two-party figure; the ${commX()} publishes no notional two-party count for the rest.</p>`; }
  if (m.res.coverage) h += `<p class="st-note">${esc(m.res.coverage.note)}</p>`;
  // the changes since the election, listed straight under the figures they explain
  if (isNowY(m.year) && list.length) {
    const ch = list.slice().reverse();
    const chN = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][ch.length] || ch.length;
    const senRow = (c) => {
      const i = senDeck.byName.get(c.who);
      const inner = `<span class="dt">${shortDate(c.date).replace(/ 20(\d\d)$/, " ’$1")}</span><span class="tx"><b>${ds(STATE_SHORT[c.st])}.</b> ${ds(c.text)}.</span>`;
      return i == null ? `<span>${inner}</span>` : `<button type="button" data-sgo="sen:${i}">${inner}</button>`;
    };
    h += `<div class="st-sec"><h3>Since the election <small>${chN === "one" ? "one change" : `${chN} changes`}</small></h3><div class="changes">${senDeck ? ch.map(senRow).join("") : ch.map((c) => `<button type="button" data-go="divname:${esc(c.div)}"><span class="dt">${shortDate(c.date).replace(/ 20(\d\d)$/, " ’$1")}</span><span class="tx"><b>${ds(c.div)}.</b> ${ds(c.text)}.</span></button>`).join("")}</div></div>`;
  }
  // the preferences lens's own chart at every scope, not only beside a picked
  // seat: the flows pooled over this view's seats (user call 2026-11-10)
  if (S.lens === "flow") { const af = areaFlowRows(m, idx); if (af) h += `<div class="st-sec"><h3>Where preferences went <small>to Labor and ${vsW()}</small></h3>${af}</div>`; }
  // and the Senate-ballot reading of the same tab (user call 2026-11-10):
  // the lens's contest, broken out one row per donor cohort
  if (S.lens === "senpref") { const sr = areaSpRows(m, idx); if (sr) h += `<div class="st-sec"><h3>Where preferences went <small>Senate ${spGvtYear(m.year) != null ? "tickets" : "ballots"}, ${spA()} ahead of ${spB()}</small></h3>${sr}</div>`; }
  const scopeSmall = cls ? `, ${CLS_LOWER[cls]}${aus ? "" : ` in ${STATE_SHORT[st]}`}` : aus ? "" : `, ${STATE_SHORT[st]}`;
  // (under a chart the stage already draws the seats' spread, so the rail doesn't repeat it)
  if (lensNumeric() && !chartOn(m) && !(S.lens === "seifa" && isDemo() && !A.demo)) h += `<div class="st-sec"><h3>Across the seats <small>${esc(lensShort())}${scopeSmall}</small></h3>${distBlock(m, "seats", idx.map((i) => m.divs[i]), { compact: true })}</div>`;
  // the House: who holds the seats (the make-up itself; the head's seats row carries the counts)
  if (S.view !== "chamber") {
    // the chamber section's small names the filter it marks: the state's own
    // members, or the seat type whose kind stays lit
    // a seat type compounds with a hyphen as the mark ("Outer-metro seats lit")
    const chamberMark = cls ? `${CLS_SHORT[cls].replace(" ", "-")} seats lit${aus ? "" : ` in ${STATE_NAME[st]}`}` : aus ? "with every member in their seat" : `${STATE_POSS[st]} members lit`;
    h += `<div class="st-sec"><h3>${isNowY(m.year) ? "The chamber today" : "The new chamber"} <small>${chamberMark}</small></h3><div class="st-chamber"><canvas id="minich" aria-label="${(S.lens === "senate" || (S.lens === "senpref" && svYear(m.year) != null)) && !STATE_YEARS.has(m.year) ? "The Senate, each member a chair" : `${isSA() || isTas() ? "The House of Assembly" : isAct() ? "The Legislative Assembly" : isNSW() || isVic() || isQld() || isWA() || isNT() ? "The Legislative Assembly" : "The House of Representatives"}, each member a chair`}"></canvas></div></div>`;
  }
  if (isNowY(m.year) && list.length) {
    // the federal Now's figures-basis qualifier leads its seats note in the
    // head instead ("The figures here are the 2025 election's, adjusted for
    // seat changes…", user call) — the state Now frames keep it here
    if (m.year !== "now") h += `<p class="st-note" style="margin-top:22px">The figures below are the ${frameBaseY(m.year)} election’s.</p>`;
  }
  // (from the results file: "Now" blanks a by-election's piles, and these figures are the election's)
  /* the cast section reads Senate ballots in the lenses that read the Senate
     count (same swap as the preferences section's), but only where the Senate
     count has an era here: no House piles masquerading in the Senate lens, and
     no invented timing for the Senate's earlier years (2025's sequencing is
     the user's own instruction; earlier Senates wait on sourced timing) */
  const senCast = (S.lens === "senate" || S.lens === "senpref") && vtBandsFor(m.year, true) != null;
  const castScope = vtScope(m, st, senCast), cast = castScope.divs;
  if (!(senLanes && !senCast) && cast.length) h += vtBlock(cast, true, vtBandsFor(m.year, senCast) ? castScope.geography : undefined, senCast);
  const close = idx.map((i) => m.divs[i]).filter((d) => !d.by).sort((a, b) => closeSafe ? b.margin - a.margin : a.margin - b.margin).slice(0, 6).map((d) => ({ i: d.i, v: d.margin }));
  // a hairline margin (Bradfield '25, 26 votes) vanishes at one decimal — show
  // two, or three if two would still print zeros (the f1 check keeps null/NaN "–" safe)
  const closeFmt = (v) => (f1(v) === "0.0" ? (v.toFixed(2) === "0.00" ? v.toFixed(3) : v.toFixed(2)) : f1(v));
  const closeRow = (v, d) => `${closeFmt(v)} <small>(${int(d.votesMargin)} vote${d.votesMargin === 1 ? "" : "s"})</small>`;
  // Hare-Clark frames have no per-seat winning pair margin at all (each
  // electorate elects five-to-seven at surplus) — the list hides for them
  // rather than print seven rows of blanks
  if (!isHareClark(m)) {
    const closeNext = closeSafe ? "Show most marginal seats" : "Show safest seats";
    const closeArrows = `<svg width="15" height="15" viewBox="0 0 20 20" aria-hidden="true"><path d="M6.5 17V3.5M3.2 7.2 6.5 3.7l3.3 3.5" stroke="var(--ink${closeSafe ? "" : "-3"})"/><path d="M13.5 3v13.5M10.2 12.8l3.3 3.5 3.3-3.5" stroke="var(--ink${closeSafe ? "-3" : ""})"/></svg>`;
    h += `<div class="st-sec"><h3>${closeSafe ? "Safest" : "Most marginal"} seats <small>winning margin, points</small><button type="button" class="st-pv-control st-cls-swap" data-close-toggle title="${closeNext}" aria-label="${closeNext}">${closeArrows}</button></h3>${linkRows(m, close, closeRow, (i) => colCss(m.divCol[i]))}</div>`;
  }
  // the informal line rides under the margin list at the foot (user call
  // 2026-11-08; it followed How-votes-were-cast before, 2026-11-07)
  h += informalHTML(m, st);
  h += foot(m);
  return h;
}

/* ----- a seat ----- */
// the election a seat's swings are measured against: an "as it stands" frame
// shows the base count (against the election before it) everywhere but the
// by-election seats, whose own count is judged against that base
const prevFor = (m, d) => (isNowY(m.year) ? (d && d.by ? frameBaseY(m.year) : m.res.prev) : prevYearOf(m.year) ?? (m.res && m.res.prev));
function seatHedDek(m, d) {
  const prev = prevFor(m, d);
  const [wn, rn] = pairNames(d.win, d.run);
  const wParty = theParty(d.win.ab, d.win.pn), rParty = partyName(d.run.ab, d.run.pn);
  const close = d.votesMargin < 1500 && d.margin < 1;
  switch (S.lens) {
    case "winner": {
      if (d.by) {
        if (m.year === "now" && d.n === "Farrer") {
          // copy as dictated 2026-11-09: the Ley tenure is the by-election's
          // one line of history, the final count's margin speaks for itself
          const hed = `David Farley won Farrer for One Nation in the May 2026 by-election`;
          const dek = `Former Liberal leader Sussan Ley had held the seat for the Liberals since 2001.`;
          return { hed, dek };
        }
        // every other by-election seat: the record speaks for itself
        const hed = `${ds(d.win.n)} won ${ds(d.n)} at the ${monthYear(d.by.date)} by-election`;
        const dek = `${ds(d.win.n)} won the final count ${f1(d.winPct)}–${rest1(d.winPct)} against ${ds(rn)} (${esc(rParty)}).`;
        return { hed, dek };
      }
      const hold = d.hold, switched = isNowY(m.year) && (hold.n !== d.win.n || hold.ab !== d.win.ab);
      if (switched) {
        const ch = m.changes.filter((c) => c.div === d.n).pop();
        const hed = hold.ab === "CSA" ? `${ds(hold.n)} now sits for Community Strong` : `${ds(hold.n)} now sits for ${esc(leaderName(hold))}`;
        const dek = hold.ab === "CSA"
          ? `She won ${ds(d.n)} as an independent in 2025, ${f1(d.winPct)}–${rest1(d.winPct)} against ${ds(rn)} (${esc(rParty)}), and co-founded Community Strong Australia on ${longDate(ch.date)}.`
          : `He won ${ds(d.n)} for the Nationals in 2025, ${f1(d.winPct)}–${rest1(d.winPct)} against ${ds(rn)} (${esc(rParty)}). He left the Nationals on 27 November 2025 and joined One Nation on ${longDate(ch.date)}.`;
        return { hed, dek };
      }
      let hed;
      const ch = dawnOn() ? dmChange(m, d) : d.change;
      if (ch.kind === "re") {
        // (last elected for another party: Frances Bedford held Florey, Labor's in 2014, as an independent)
        const as = dawnOn() && FAM(ch.from) !== d.win.fam ? (d.win.fam === "ind" ? " as an independent" : ` for ${ds(wParty)}`) : "";
        hed = `${ds(d.win.n)} held ${ds(d.n)}${as}${close ? ` by ${votesN(d.votesMargin)}` : ""}`;
      }
      else if (ch.kind === "held") hed = `${ds(d.win.n)} retained ${ds(d.n)} for ${ds(wParty)}`;
      else if (ch.kind === "gain" && dawnOn()) hed = `${ds(d.win.n)} won ${ds(d.n)} from ${dmWonFrom(d, ch.prev)}`;
      else if (ch.kind === "gain") hed = ch.prev && FAM(ch.prev[2]) === d.win.fam ? `${ds(d.win.n)} won ${ds(d.n)} from ${ds(ch.prev[3])}` : `${ds(d.win.n)} won ${ds(d.n)} from ${ds(theParty(ch.prev[2]))}`;
      else if (ch.kind === "new") hed = `${ds(d.win.n)} won the new seat of ${ds(d.n)}`;
      else if (ch.kind === "renamed") hed = `${ds(d.win.n)} won ${ds(d.n)}, formerly ${ch.was}`;
      else hed = `${ds(d.win.n)} won ${ds(d.n)}`;
      if (close && ch.kind !== "re") hed += ` by ${votesN(d.votesMargin)}`;
      // the Final count block beneath now carries everything the dek used to
      // narrate (margin, swing, classification); the headline stands alone
      return { hed, dek: "" };
    }
    case "tpp": {
      if (axisNow(m) !== "AC") return axisSeatHedDek(m, d);
      if (d.tpp == null) return { hed: `There was no Labor v ${oppNameW()} count in ${ds(d.n)}`, dek: isState() ? `The ${commX()} publishes a two-party count only where the final pair is Labor against ${coalW(0)}.` : d.by ? "Labor didn’t stand at the by-election, so the AEC counted the final two only: One Nation against the independent." : "" };
      if (S.tppMode === "swing") {
        const s = d.tppSw;
        const hed = s == null ? `${ds(d.n)} has no recorded swing` : Math.abs(s) < 0.05 ? `There was no two-party swing in ${ds(d.n)}` : `${ds(d.n)} swung ${pts(s)} to ${s > 0 ? "Labor" : coalW()}`;
        const aus = m.areas.AUS.tppSw;
        return { hed, dek: s == null ? "" : `Across ${ausW()} the swing was ${pts(aus)} to ${aus > 0 ? "Labor" : coalW()}. The ${isState() ? commX() : "AEC"} measures a seat’s swing against its result last time, adjusted where its boundaries were redrawn.` };
      }
      const lead = d.tpp >= 50;
      const hed = `${lead ? "Labor" : coalW(1)} won ${f1(lead ? d.tpp : 100 - d.tpp)}% of the two-party vote in ${ds(d.n)}`;
      const sp = swingPhrase(d.tppSw, prev);
      const dek = d.classic ? `The final count was Labor against ${coalW()}${sp ? `, ${sp}` : ""}.` : `The final two here were ${ds(rn)} and ${ds(wn)}, so this is the ${isState() ? commX() + "’s" : "AEC’s"} notional count of Labor against ${coalW()}${sp ? `, ${sp}` : ""}.`;
      return { hed, dek };
    }
    case "fp": {
      const P = S.party, name = legW(P), v = d.fp[P];
      if (S.fpMode === "change") {
        const c = fpChange(m, d, P);
        if (c == null) return { hed: `${SUBJ[P]} didn’t stand in ${ds(d.n)} both times`, dek: "" };
        return { hed: Math.abs(c) < 0.05 ? `${Poss(P)} primary vote in ${ds(d.n)} was unchanged` : `${Poss(P)} primary vote ${c >= 0 ? "rose" : "fell"} ${pts(c)} in ${ds(d.n)}`, dek: `${SUBJ[P]} won ${f1(v)}% of first preferences${d.by ? ` at the by-election, against the seat’s ${frameBaseY(m.year)} count` : ""}.` };
      }
      if (!v) return { hed: `${name === "Independents" ? "No independent" : dawnOn() ? SUBJ[P] : name} didn’t stand in ${ds(d.n)}`.replace("No independent didn’t", "No independent stood"), dek: "" };
      const aus = m.areas.AUS.fp[P];
      return { hed: `${SUBJ[P]} won ${f1(v)}% of first preferences in ${ds(d.n)}`, dek: `Across ${ausW()} ${subj(P)} won ${f1(aus)}%.` };
    }
    case "senate": {
      const P = S.party, name = legW(P), pr = senPron(P);
      if (svYear(m.year) == null) return { hed: `A state election has no Senate`, dek: "" };
      if (d.by) return { hed: `${ds(d.n)}’s by-election had no Senate vote`, dek: `Choose 2025 on the timeline to set the Senate against ${ds(d.n)}’s 2025 House count.` };
      const s = svOf(m), sv = s && svShare(s.divs[d.n], P);
      if (sv == null) return { hed: `The Senate’s votes are loading`, dek: "" };
      const h = d.fp[P], cands = d.c.filter((c) => c.b === P).length, aus = senArea(m, m.areas.AUS.idx, P);
      if (!cands) return { hed: P === "ind" ? `No independent stood for the House in ${ds(d.n)}` : P === "oth" ? `No other candidate stood for the House in ${ds(d.n)}` : `${dawnOn() ? SUBJ[P] : name} didn’t stand for the House in ${ds(d.n)}`, dek: `${SUBJ[P]} won ${f1(sv)}% of the Senate vote here${aus ? `, against ${f1(aus.sen)}% across Australia` : ""}.` };
      if (senGap()) return { hed: `${SUBJ[P]} ${senGapWords(sv - h)} in ${ds(d.n)}`, dek: `${f1(sv)}% of Senate first preferences against ${f1(h)}% for ${pr.its} House ${cands > 1 ? "candidates" : "candidate"}.${aus ? ` Across Australia the gap was ${sgn(aus.gap)} points.` : ""}` };
      return { hed: `${SUBJ[P]} won ${f1(sv)}% of the Senate vote in ${ds(d.n)}`, dek: `${pr.Its} House ${cands > 1 ? "candidates" : "candidate"} won ${f1(h)}%${aus ? `; across Australia ${pr.its} Senate vote was ${f1(aus.sen)}%` : ""}.` };
    }
    case "senpref": {
      if (spYear(m.year) == null) return { hed: `A state election has no Senate`, dek: "" };
      if (spYear(m.year) == null) return { hed: `No Senate preference record for ${m.year}`, dek: `The AEC's record opens with the 2004 group voting tickets; every ballot's own order is published from 2016. Choose 2004 or later on the timeline.` };
      if (d.by) return { hed: `${ds(d.n)}’s by-election had no Senate vote`, dek: `Choose 2025 on the timeline to read ${ds(d.n)}’s Senate ballots.` };
      const s = spOf(m);
      if (!s) return { hed: `The Senate’s record is loading`, dek: "" };
      const gvt = spGvtYear(m.year) != null;
      const c = spCells(s.divs[d.n]), v = spDivValue(m, d), aus = spArea(m, m.areas.AUS.idx);
      if (v == null) return { hed: `Too few ${spWho()} Senate ${gvt ? "tickets" : "ballots"} in ${ds(d.n)} to read`, dek: c ? `${int(c.x + c.y)} numbered either party.` : "" };
      if (gvt) return { hed: `${f1(v)}% of ${spWho()} Senate tickets in ${ds(d.n)} put ${spA()} ahead of ${spB()}`,
        dek: `${int(c.x + c.y)} ticket-bound ballots named a party of the pair.${aus ? ` Across ${ausW()}, ${f1(aus.share)}%.` : ""}` };
      return { hed: `${f1(v)}% of ${spWho()} Senate voters in ${ds(d.n)} ranked ${spA()} ahead of ${spB()}`,
        dek: `${int(c.x + c.y)} of their ballots numbered either party, ${int(c.nei)} neither.${aus ? ` Across ${ausW()}, ${f1(aus.share)}%.` : ""}` };
    }
    case "flow": {
      const F = S.from, nm = possW(F), rival = vsW();
      if (!flowSeat(d)) return { hed: `${ds(d.n)}’s count didn’t end Labor against ${rival}`, dek: `Its final two were ${ds(d.win.n)} and ${ds(d.run.n)}, so its preferences weren’t split between Labor and ${rival}.${d.vs && d.vs !== S.vs ? ` Set the preferences lens to Labor against ${d.vs === "onp" ? "One Nation" : coalW()} to read it.` : ""}` };
      const v = d.flowAlp[F];
      if (v == null) {
        const stood = d.c.some((c) => c.b === F);
        const who = F === "ind" ? "No independent" : F === "oth" ? "No other candidate" : dawnOn() ? SUBJ[F] : famLeg(F);
        return { hed: stood ? `${cap(nm)} preferences weren’t distributed in ${ds(d.n)}` : F === "ind" || F === "oth" ? `${who} stood in ${ds(d.n)}` : `${who} didn’t stand in ${ds(d.n)}`, dek: stood ? "Its candidate finished in the final two, so its votes were never passed on." : "" };
      }
      if (m.res.flBasis === "modelled") {
        const e = flowErrOf(m, F);
        return { hed: `${f0(v)}% of ${nm} preferences in ${ds(d.n)} modelled to go to Labor`, dek: `The rest, ${rest0(v)}%, to ${rival} — an estimate: ${isQld() ? "Queensland" : "South Australia"} publishes no per-candidate split.${e ? ` ${cap(flowErrWords(e))}.` : ""}` };
      }
      let ex = 0, xt = 0;
      if (m.res.flOpv) for (const f of d.flows) if (f.cand.b === F && f.exh != null) { ex += f.exh; xt += f.ta + f.tb + f.exh; }
      const opc = xt ? ` Under New South Wales’s optional preferences another ${f0((100 * ex) / xt)}% of ${nm} ballots exhausted before the final two.` : "";
      return { hed: `${f0(v)}% of ${nm} preferences in ${ds(d.n)} went to Labor`, dek: `The rest, ${rest0(v)}%, went to ${rival}.${opc}` };
    }
    case "informal": {
      if (infModeOf(m) === "exhaust") {
        const xs = [...m.divs].filter((x) => x.exhPct != null).sort((a, b) => b.exhPct - a.exhPct);
        const r = xs.findIndex((x) => x.i === d.i) + 1;
        return { hed: `${f1(d.exhPct)}% of ${ds(d.n)}’s ballots exhausted before the final two`, dek: `New South Wales votes optional-preferential, so a ballot leaves the count when its numbered candidates are gone. That’s ${rankWords(r, xs.length)} rate of the ${xs.length} seats${byNote(d)}; across the state it was ${f1(m.areas.NSW.exhPct)}%.` };
      }
      const r = [...m.divs].filter((x) => x.infPct != null).sort((a, b) => b.infPct - a.infPct).findIndex((x) => x.i === d.i) + 1;
      return { hed: `${f1(d.infPct)}% of ${ds(d.n)}’s ballots were informal`, dek: `That’s ${rankWords(r, m.divs.length)} rate of the ${m.divs.length} seats${byNote(d)}; across ${ausW()} it was ${f1(m.areas.AUS.infPct)}%.` };
    }
    case "cls": return { hed: d.cls ? `${ds(d.n)} is ${/^[aeiou]/i.test(CLS_LOWER[d.cls]) ? "an" : "a"} ${CLS_LOWER[d.cls]} seat` : `${ds(d.n)} has no AEC type on record`, dek: d.cls ? `${CLS_DEF[d.cls]}, in the AEC’s words.` : "" };
    case "seifa": {
      if (isDemo()) {
        const k = S.index;
        if (!d.demo) return m.year !== "now" && m.year < DEMO_FROM ? DEMO_EARLY : { hed: `${ds(d.n)} has no census figure`, dek: "" };
        const xs = m.divs.filter((x) => demoShare(x) != null).sort((a, b) => demoShare(b) - demoShare(a)), r = xs.findIndex((x) => x.i === d.i) + 1;
        const aus = m.areas.AUS.demo;
        // the median view prices the seat's figure in dollars against
        // the national household line, never a share of anything
        if (incMed()) return { hed: `The median household in ${ds(d.n)} earns ${mny(demoShare(d))} a week`, dek: `That’s ${rankWords(r, xs.length, "highest median", "lowest median")} of the ${xs.length} seats${m.incomeCuts && m.incomeCuts.medWeekly != null ? `; ${ausW()}’s median is ${mny(m.incomeCuts.medWeekly)} a week${incEpoch(m)}` : ""}. ${demoCopy(m).seats}` };
        // the median-age view tells it in years on the same doctrine
        if (ageMed()) return { hed: `The median age in ${ds(d.n)} is ${Math.round(demoShare(d))}`, dek: `That’s ${rankWords(r, xs.length, "oldest median", "youngest median")} of the ${xs.length} seats${m.ageCuts && m.ageCuts.medAge != null ? `; ${ausW()}’s median age is ${m.ageCuts.medAge}` : ""}. ${demoCopy(m).seats}` };
        // the median arrival year, the lens's own year idiom alongside
        if (arrMed()) {
          if (demoShare(d) == null) return { hed: `${ds(d.n)} has no median year of arrival`, dek: "The census groups its earliest arrivals together, and more than half of those here are among them." };
          const aus2 = m.areas.AUS.demo && m.areas.AUS.demo.arrMed;
          return { hed: `The median year of arrival in ${ds(d.n)} is ${Math.round(demoShare(d))}`, dek: `That’s ${rankWords(r, xs.length, "newest median", "oldest median")} of the ${xs.length} seats${aus2 == null ? "" : `; ${ausW()}’s median arrival year is ${Math.round(aus2)}`}. ${demoCopy(m).seats}` };
        }
        return { hed: `${f0(100 * demoShare(d))}% of ${ds(d.n)}’s ${censusWho(m, k).pop} ${censusWho(m, k).pred}`, dek: `That’s ${rankWords(r, xs.length)} share of the ${xs.length} seats; across ${ausW()}, ${f1(demoAreaShare(aus))}%. ${demoCopy(m).seats}` };
      }
      const c = d.seifa[S.index];
      if (!c || !c.dec) return { hed: `${ds(d.n)} has no ${IX_ABBR[S.index]} score`, dek: "" };
      const [top, foot] = dawnOn() ? dmIxEnds() : ["most advantaged", "least advantaged"];
      const where = c.dec === 10 ? `among the ${top} tenth of seats` : c.dec === 1 ? `among the ${foot} tenth of seats` : c.dec <= 5 ? `in the ${ordw(c.dec)} tenth of seats, counted from the ${foot}` : `in the ${ordw(11 - c.dec)} tenth of seats, counted from the ${top}`;
      return { hed: `${ds(d.n)} is ${where}`, dek: `On the ABS’s ${IX_NAME[S.index].toLowerCase()} index (${IX_ABBR[S.index]}), ${seifaWhen(m)}.` };
    }
  }
  return { hed: "", dek: "" };
}

function storyDiv(m, i) {
  const d = m.divs[i];
  const prev = prevFor(m, d);
  const { hed, dek } = seatHedDek(m, d);
  const meta = `${d.cls ? esc(CLS_SHORT[d.cls]) + " · " : ""}${esc(STATE_TITLE[d.st])}${d.by ? ` · by-election, ${longDate(d.by.date)}` : ""}`;
  // the seat's figures lead its card (the Final count, any notional two-party
  // count, the primaries); the winner lens's verdict closes with the final
  // count, above the primaries (user call 2026-11-09) — every other lens's
  // finding follows the figures in prose
  let figs = seatFinalStat(m, d);
  /* the AEC's notional two-party count, where the final pair wasn't the
     majors: the same head-block idiom as the Final count (the name of the
     minority coalition partner comes through coalW on state frames) */
  if (d.tpp != null && !d.classic) {
    const coal = coalW(1).replace(/^The /, "");
    const two = twoPartyFigures(`Two-party preferred (notional, margin of ${tightFmt(Math.abs(d.tpp - 50))})`, d.tpp, "alp", "Labor", 100 - d.tpp, "lnp", coal, "", true, ["Labor", coal]);
    figs += `<div class="st-sec"><div class="st-stat st-secstat">${two}${swingFigure(d.tppSw)}</div></div>`;
  }
  const seatFind = S.lens === "winner" && (hed || dek);
  if (seatFind) figs += findingHTML(hed, dek, false);
  figs += seatPrimariesStat(m, d);
  let h = head(d.n, meta, seatFind ? "" : hed, seatFind ? "" : dek, figs);
  const prevDiv = d.by ? d.by.prev : null;
  const moved = movedTo(m, d);
  const winPartyOf = moved ? (c) => (c === d.win ? `${partyName(c.ab, c.pn)} · now ${moved}` : partyName(c.ab, c.pn)) : null;
  h += `<div class="st-sec"><h3>The candidates <small>by primary vote${d.by ? `, change on ${frameBaseY(m.year)}` : ""}</small></h3>${candRows(d.c, d.formal, null, 7, d.by ? (c) => byChange(c, d, prevDiv) : null, winPartyOf)}</div>`;
  // the flows chart's data follows the lane like the rest of the page: the
  // Senate's own ballots where the lens reads them (a by-election had none —
  // the House record stands under it), the House count's final two in the
  // other lenses (user call 2026-11-10: the section changes with the lens)
  const spf = (S.lens === "senate" || S.lens === "senpref") && !d.by ? seatSpRows(m, d) : "";
  if (spf) h += `<div class="st-sec"><h3>Where preferences went <small>on Senate ${spGvtYear(m.year) != null ? "tickets" : "ballots"}</small></h3>${spf}</div>`;
  else { const fl = flowRows(d.flows, d.A, d.B); if (fl) h += `<div class="st-sec"><h3>Where preferences went <small>to the final two</small></h3>${fl}</div>`; }
  if (S.lens === "senate" || S.lens === "senpref") { if (!d.by && d.vts && vtBandsFor(M().year, true)) h += vtBlock([d], undefined, undefined, true); }
  else if (d.vt) h += vtBlock([d]);
  const stateF = STATE_YEARS.has(m.year);
  const infCmpKey = stateF ? stOfYear(m.year) : "AUS", infCmp = m.areas[infCmpKey] && m.areas[infCmpKey].infPct;
  const byTurnout = d.by ? `<p class="st-note">Turnout was ${f1((100 * d.by.turnout) / d.by.enrolment)}% of ${int(d.by.enrolment)} enrolled.</p>` : "";
  /* the national view's plain line, with the seat's comparison inside it
     (user call 2026-11-08 — the big-figure head block lasted the day). The
     informal lens's own head already carries it, dropping the line (user
     call 2026-11-09); the NSW exhaust view's head reads another figure, so
     the line stays */
  const infScope = cmpWord(m);
  const infHide = S.lens === "informal" && infModeOf(m) !== "exhaust";
  h += infHide ? byTurnout : d.infPct == null && d.by ? `<div class="st-inf"><b>Informal votes:</b> no count filed for the by-election yet</div>${byTurnout}` : `<div class="st-inf"><b>Informal votes:</b> ${f1(d.infPct)}%${infCmp != null ? ` (vs ${f1(infCmp)}% ${infScope})` : ""}</div>${byTurnout}`;
  const incRow = d.demo ? incFact(m, d.demo) : "";
  const origV = isCob() && d.demo && d.demo.cob ? d.demo.cob[S.cob] : null;
  const demoFacts = d.demo ? `<dt>Language</dt><dd>${f0(100 * d.demo.lang)}% of residents speak a language other than English at home</dd><dt>Origin</dt><dd>${origV != null ? `${f0(100 * origV)}% ${COB_VERB[S.cob]}` : `${f0(100 * d.demo.fborn)}% ${DM_VERB.fborn}`}</dd><dt>Education</dt><dd>${f0(100 * d.demo.uni)}% ${DM_VERB.uni}</dd><dt>Work</dt><dd>${f0(100 * d.demo.blue)}% ${DM_VERB.blue}${d.demo.pt != null ? `, ${f0(100 * d.demo.pt)}% ${DM_VERB.pt}` : ""}</dd><dt>Age</dt><dd>${f0(100 * d.demo.a65)}% are 65 or older, ${f0(100 * d.demo.a2034)}% are 20 to 34</dd>${incRow ? `<dt>Income</dt><dd>${incRow}</dd>` : ""}${d.demo.noncit != null ? `<dt>Citizenship</dt><dd>${f0(100 * d.demo.noncit)}% ${DM_VERB.noncit}</dd>` : ""}${d.demo.bigfam != null ? `<dt>Children</dt><dd>${f0(100 * d.demo.bigfam)}% ${DM_VERB.bigfam}</dd>` : ""}${d.demo.hl != null ? `<dt>Home</dt><dd>${f0(100 * d.demo.hl)}% ${DM_VERB.hl}</dd>` : ""}` : "";
  const hasDeciles = IX.some((ix) => d.seifa[ix] && d.seifa[ix].dec);
  const deciles = hasDeciles ? decileRows((ix) => d.seifa[ix] && d.seifa[ix].dec) : "";
  const seatNote = `${factsNote(m)}${deciles ? ` 1 is the most disadvantaged tenth of the ${m.divs.length} seats, 10 the most advantaged.` : ""}`;
  /* the head names the profile — a seat profile federally, the state's own
     view on its frame (user call 2026-11-09) */
  const censusHead = STATE_YEARS.has(m.year) ? `${STATE_TITLE[stOfYear(m.year)]} view from census data` : "Seat profile from census data";
  if (d.cls || d.demo || deciles) h += `<div class="st-sec"><h3>${censusHead}</h3>${d.cls || d.demo ? `<dl class="facts">${d.cls ? `<dt>Type</dt><dd>${esc(CLS_SHORT[d.cls])}: ${esc(CLS_DEF[d.cls])}</dd>` : ""}${demoFacts}</dl>` : ""}${deciles}<p class="st-note">${seatNote}</p></div>`;
  h += historyChart(d);
  // polling places
  const b = m.booth, js = b.byDiv[i];
  const nPP = js.filter((j) => b.ty[j] === 1).length, nEV = js.filter((j) => b.ty[j] === 5).length, nMob = js.length - nPP - nEV;
  let bl = "";
  if (lensNumeric()) {
    const vals = js.map((j) => ({ j, v: boothValue(m, j) })).filter((x) => x.v != null && b.votes[x.j] >= 100).sort((p, q) => q.v - p.v);
    const fmt = (v) => (S.lens === "seifa" ? `${v}` : (S.lens === "tpp" && S.tppMode === "swing") || (S.lens === "fp" && S.fpMode === "change") || (S.lens === "senate" && senGap()) ? sgn(v) : f1(v));
    const li = (arr) => `<div class="links">${arr.map(({ j, v }) => `<button type="button" data-go="booth:${j}"><i style="background:${colCss(m.boothCol[j])}"></i><span class="nm">${ds(b.name[j])}<small>${votesN(b.votes[j])}</small></span><b>${fmt(v)}</b></button>`).join("")}</div>`;
    if (vals.length >= 6) bl = `<p class="st-note">Highest</p>${li(vals.slice(0, 3))}<p class="st-note">Lowest</p>${li(vals.slice(-3).reverse())}${distBlock(m, "booths", js, { compact: true })}`;
  } else if (S.lens === "winner") {
    const led = {}; for (const j of js) if (b.lead[j]) led[b.lead[j].n] = (led[b.lead[j].n] || 0) + 1;
    bl = `<div class="counts">${[d.A, d.B].map((c) => `<span><i style="${swc(c.fam)}"></i>${ds(surname(c.n))} led <b>${led[c.n] || 0}</b></span>`).join("")}</div>`;
  }
  h += `<div class="st-sec"><h3>Polling places <small>${nPP} on the day · ${nEV} early${nMob ? ` · ${nMob} mobile` : ""}</small></h3>${bl}<div class="act"><button type="button" data-listbooths>All ${js.length} in the list</button>${S.view !== "map" ? `<button type="button" data-showmap>Show on the map</button>` : ""}</div></div>`;
  h += foot(m);
  return h;
}

// a by-election candidate against the 2025 count: the same person if they stood
// then, otherwise the same party where each count has exactly one of it
function byChange(c, d, prevDiv) {
  const pct = (100 * c.v) / d.formal;
  const same = prevDiv.c.find((x) => x.n === c.n);
  if (same) return pct - (100 * same.v) / prevDiv.formal;
  if (c.ab === "IND") return null;
  const now = d.c.filter((x) => x.ab === c.ab), then = prevDiv.c.filter((x) => x.ab === c.ab);
  if (now.length !== 1) return null;
  if (!then.length) return pct;
  return then.length === 1 ? pct - (100 * then[0].v) / prevDiv.formal : null;
}

/* ----- a polling place ----- */
// its finding, by lens (its name alone where it has none)
function boothHedDek(m, j) {
  const b = m.booth, D = m.divs[b.d[j]], raw = b.raw, tc = raw.tcp[j], lead = b.lead[j];
  let hed = ds(b.name[j]), dek = "";
  if (lead && tc) {
    const ta = tc[0], tb = tc[1], tot = ta + tb, lp = (100 * Math.max(ta, tb)) / tot;
    const left = ta >= tb ? D.A : D.B, right = ta >= tb ? D.B : D.A;
    const [ln, rn] = pairNames(left, right);
    switch (S.lens) {
      case "tpp":
        if (axisNow(m) !== "AC" && S.tppMode !== "swing") {
          const v = axisBooth(m, j), [A, B] = axisCap();
          if (v != null) { const a = v >= 50; hed = `${a ? A : B} would lead ${a ? B.replace(/^The /, "the ") : A.replace(/^The /, "the ")} ${f1(Math.max(v, 100 - v))} to ${rest1(Math.max(v, 100 - v))} here`; dek = `An estimate: it takes this place’s first preferences and ${axisHow(m, axisNow(m), [b.d[j]])}.`; break; }
        }
        if (!Number.isNaN(b.tpp[j])) {
          if (S.tppMode === "swing") { const s = nn(b.tppSw[j]); hed = s == null ? `This place has no swing on record` : `${pts(s)} swing to ${s >= 0 ? "Labor" : dawnOn() ? coalW() : "the Coalition"} here`; dek = s == null ? "It wasn’t used at the previous election." : ""; }
          else { const t2 = b.tpp[j]; hed = `${t2 >= 50 ? "Labor" : dawnOn() ? coalW(1) : "The Coalition"} won ${f1(Math.max(t2, 100 - t2))}% of the two-party vote here`; }
          break;
        }
      // falls through when there's no two-party count
      default:
        hed = `${ds(ln)} won this place ${f0(lp)}–${rest0(lp)}`;
        dek = `${Number.isFinite(b.votes[j]) ? `${votesN(b.votes[j])} ${b.votes[j] === 1 ? "was" : "were"} cast here, ${f1(b.infPct[j])}% informal.` : `${int(b.formal[j])} formal votes were recorded here; the informal count is unavailable.`} Across ${ds(D.n)}, ${ds(surname(D.win.n))} won ${f1(D.winPct)}–${rest1(D.winPct)}.`;
        void rn;
    }
    if (S.lens === "fp") { const v = b.fp[S.party][j]; hed = `${famLeg(S.party)} won ${f1(v)}% of first preferences here`; dek = `In ${ds(D.n)} as a whole, ${f1(D.fp[S.party])}%.`; }
    if (S.lens === "senate") {
      const v = senBoothValue(m, j), dv = senDivValue(m, D);
      if (v == null) { hed = senNoValue(m, "booth", D); dek = ""; }
      else if (senGap()) { hed = `${SUBJ[S.party]} ${senGapWords(v)} here`; dek = `${f1(svShare(svOf(m).booths[b.id[j]], S.party))}% of Senate first preferences against ${f1(b.fp[S.party][j])}% in the House.${dv != null ? ` Across ${ds(D.n)} the gap was ${sgn(dv)} points.` : ""}`; }
      else { hed = `${SUBJ[S.party]} won ${f1(v)}% of the Senate vote here`; dek = dv != null ? `In ${ds(D.n)} as a whole, ${f1(dv)}%.` : ""; }
    }
    if (S.lens === "senpref") {
      const v = spBoothValue(m, j), dv = spDivValue(m, D);
      if (v == null) { hed = spNoValue(m, "booth", D); dek = ""; }
      else { const c = spCells(spOf(m).booths[b.id[j]]); hed = `${f1(v)}% of ${spWho()} Senate voters here ranked ${spA()} ahead of ${spB()}`; dek = `${int(c.x + c.y)} of their ballots here numbered either party.${dv != null ? ` In ${ds(D.n)} as a whole, ${f1(dv)}%.` : ""}`; }
    }
    if (S.lens === "informal") {
      if (infModeOf(m) === "exhaust") { hed = `${f1(D.exhPct)}% of ${ds(D.n)}’s ballots exhausted before the final two`; dek = "New South Wales counts preferences for a seat as a whole, not by polling place."; }
      else { hed = Number.isFinite(b.infPct[j]) ? `${f1(b.infPct[j])}% of ballots here were informal` : "This place has no informal count on record"; dek = `In ${ds(D.n)} as a whole, ${f1(D.infPct)}%.`; }
    }
    if (S.lens === "seifa" && isDemo()) {
      const k = S.index, dv = D.demo && demoShare(D);
      // the income median says its own dollars at the place itself: a
      // share-shaped template was never the right frame for it
      if (incMed()) {
        const v = raw.medinc ? raw.medinc[j] : null;
        hed = v == null ? (m.year !== "now" && m.year < DEMO_FROM ? DEMO_EARLY.hed : "This place has no census figure")
          : `The median household near here earns ${mny(v)} a week`;
        dek = v == null ? "" : `In ${ds(D.n)} as a whole, ${mny(dv != null ? dv : null)} a week${dv != null ? incEpoch(m) : ""}. ${demoBoothCopy(m).note}`;
      } else if (ageMed()) {
        const v = raw.ageMed ? raw.ageMed[j] : null;
        hed = v == null ? (m.year !== "now" && m.year < DEMO_FROM ? DEMO_EARLY.hed : "This place has no census figure")
          : `The median age near here is ${Math.round(v)}`;
        dek = v == null ? "" : `In ${ds(D.n)} as a whole, it’s ${dv != null ? Math.round(dv) : "–"}. ${demoBoothCopy(m).note}`;
      } else if (arrMed() || S.immMode === "arr10" || S.immMode === "engpoor") {
        // division-level reads today — no booth lanes for the arrival
        // and proficiency arcs (2026-11-12); the seat's card says so
        hed = "The arrival and proficiency reads are district-level — no per-place figures";
        dek = `Read it on ${ds(D.n)}'s card.`;
      } else {
        const v = demoBoothShare(raw, j, selPos(m)), pct = v == null ? null : 100 * v;
        hed = pct == null ? (m.year !== "now" && m.year < DEMO_FROM ? DEMO_EARLY.hed : "This place has no census figure") : `${f0(pct)}% ${(isInc() ? demoBoothCopy(m).whoAdults : demoBoothCopy(m).who).replace(/^of (the adults|residents)/, `of ${censusWho(m, k).pop}`)} ${censusWho(m, k).pred}`;
        dek = pct == null ? "" : `In ${ds(D.n)} as a whole, ${dv != null ? f1(100 * dv) : "–"}%. ${demoBoothCopy(m).note}`;
      }
    }
    else if (S.lens === "seifa") { const voter = seifaBasis(m) === "voters"; const arr = voter ? raw.vdec[j] : raw.dec[j]; const v = arr ? arr[IX.indexOf(S.index)] : null; hed = v ? `This place is in decile ${v} of 10 on ${IX_ABBR[S.index]}` : `This place has no ${IX_ABBR[S.index]} score`; dek = voter ? "Scored on where its voters live." : "Scored on the census area it stands in."; }
    if (S.lens === "cls") { hed = `${ds(D.n)} is ${/^[aeiou]/i.test(CLS_LOWER[D.cls] || "") ? "an" : "a"} ${CLS_LOWER[D.cls] || ""} seat`; }
  }
  // the flow hed needs no per-booth count: the NSWEC carries no booth 2CP,
  // so nsw23 booths have no lead/tcp and the copy would never render here
  if (S.lens === "flow") {
    if (m.res.flBasis === "modelled") { hed = flowSeat(D) ? `Preference flows aren’t modelled by polling place` : `No preference split is modelled in ${ds(D.n)}`; dek = flowSeat(D) ? `They’re modelled for ${ds(D.n)} as a whole.` : `Its count didn’t finish Labor against ${vsW()}.`; }
    else if (m.res.flOpv) { hed = flowSeat(D) ? `Preference flows aren’t counted by polling place` : `No preference split was counted in ${ds(D.n)}`; dek = flowSeat(D) ? `New South Wales counts them for ${ds(D.n)} as a whole.` : `Its count didn’t finish Labor against ${vsW()}.`; }
    else { const v = flowSeat(D) ? nn(b.flowAlp[S.from][j]) : null; hed = v == null ? `No ${S.from === "ind" ? "independent’s" : famLeg(S.from) + "’"} preferences were split here between Labor and ${vsW()}` : `${f0(v)}% of ${S.from === "ind" ? "independents’" : S.from === "oth" ? "other candidates’" : famLeg(S.from) + "’"} preferences here went to Labor`; }
  }
  return { hed, dek };
}
function storyBooth(m, j) {
  pplThen(m); // the neighbourhood's census lanes, if the frame hasn't fetched them (it redraws this on arrival)
  const b = m.booth, D = m.divs[b.d[j]], raw = b.raw;
  const where = [b.prem[j], [b.sub[j], b.pc[j]].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const tc = raw.tcp[j];
  const lead = b.lead[j], { hed, dek } = boothHedDek(m, j);
  // the place's figures lead its card, as a seat's do; its notes follow the finding
  let figs = "", after = "";
  /* the place's two-party swing rides its count block in the seats' figure
     form (no narrating sentence) — attached to whichever block the count
     belongs to, classical or notional */
  const swingHere = !Number.isNaN(b.tpp[j]) ? nn(b.tppSw[j]) : null;
  if (lead && tc) {
    const ta = tc[0], tb = tc[1], tot = ta + tb, pct = (100 * Math.max(ta, tb)) / tot;
    const lw = ta >= tb ? D.A : D.B, lrun = lw === D.A ? D.B : D.A;
    const [lwn, lrn] = pairNames(lw, lrun);
    // the polling place's own count rides the same head-block idiom as the
    // seat's Final count, with the place-level winner's figure on the left;
    // the seat outcome's tag hangs off the SEAT winner's figure — the party
    // that holds the seat needn't be the place's leader
    const tagSide = D.win.fam === lw.fam ? "st-fg-l" : "st-fg-r";
    figs += `<div class="st-sec"><div class="st-stat st-secstat">${twoPartyFigures(`Final count here (margin of ${tightFmt(Math.abs(pct - 50))})`, pct, lw.fam, ds(lwn), 100 - pct, lrun.fam, ds(lrn), `<span class="st-fg ${tagSide}"><b>${seatTag(D)}</b></span>`, true, [pnmOf(lw), pnmOf(lrun)])}${D.classic ? swingFigure(swingHere) : ""}</div></div>`;
  }
  if (!Number.isNaN(b.tpp[j]) && !D.classic) {
    const coal = coalW(1).replace(/^The /, "");
    figs += `<div class="st-sec"><div class="st-stat st-secstat">${twoPartyFigures(`Two-party preferred here (notional, margin of ${tightFmt(Math.abs(b.tpp[j] - 50))})`, b.tpp[j], "alp", "Labor", 100 - b.tpp[j], "lnp", coal, "", true, ["Labor", coal])}${swingFigure(swingHere)}</div></div>`;
  }
  if (!Number.isNaN(b.tpp[j]) && swingHere == null) after += `<p class="st-note">This place wasn’t used at the previous election, so it has no swing.</p>`;
  const loc = raw.location && raw.location[j];
  if (loc) after += `<p class="st-note">Approximate location, matched by name to the AEC’s ${loc[0]} venue record${loc[1] ? ` (${esc(loc[1])})` : ""} and checked against the ${m.year} electorate boundary. The venue may have moved between elections.</p>`;
  else if (raw.lat[j] == null) after += `<p class="st-note">No reliable fixed location has been matched.</p>`;
  if (!tc) after += `<p class="st-note">No polling-place final preference count is available for this election.</p>`;
  // (a place with no count of its own has no finding: its name is already its title)
  let h = head(b.name[j], `${esc(TYPE[b.ty[j]] || "Polling place")}${where ? " · " + ds(where) : ""}`, hed === ds(b.name[j]) ? "" : hed, dek, figs);
  h += after;
  const cands = D.c.map((c, k) => ({ ...c, v: raw.v[j][k], el: false }));
  const pf = raw.prevFp ? raw.prevFp[j] : null;
  const moved = movedTo(m, D);
  const wk = D.c.indexOf(D.win);
  const winPartyOf = moved ? (c) => (c.k === wk ? `${partyName(c.ab, c.pn)} · now ${moved}` : partyName(c.ab, c.pn)) : null;
  if (b.formal[j]) h += `<div class="st-sec"><h3>The candidates <small>by primary vote here. Tick = whole seat</small></h3>${candRows(cands, b.formal[j], (c) => (100 * D.c[c.k].v) / D.formal, 0, pf ? (c) => { const same = D.c.filter((x) => x.b === c.b).length === 1; return same ? (100 * c.v) / b.formal[j] - pf[c.b] : null; } : () => null, winPartyOf)}</div>`;
  const sbooth = (S.lens === "senate" || S.lens === "senpref") && !D.by ? boothSpRows(m, j) : "";
  if (sbooth) h += `<div class="st-sec"><h3>Where preferences went here <small>on Senate ${spGvtYear(m.year) != null ? "tickets" : "ballots"}</small></h3>${sbooth}</div>`;
  else { const fl = raw.fl[j]; if (fl && fl.length) { const fb = flowRows(fl.map(([ci, ta, tb]) => ({ cand: D.c[ci], ta, tb })), D.A, D.B); if (fb) h += `<div class="st-sec"><h3>Where preferences went here</h3>${fb}</div>`; } }
  const dec = raw.dec[j], vdec = raw.vdec[j], dr = raw.demo && raw.demo[j], dc = demoBoothCopy(m);
  const incRow = dr ? incFact(m, { loinc: dr[6], hiqinc: dr[16], medIncWeekly: raw.medinc ? raw.medinc[j] : null }) : "";
  const origB = isCob() && raw.cob && raw.cob[j] ? raw.cob[j][m.cobPos[S.cob]] : null;
  const demoRows = dr ? `<dl class="facts">${dr[0] != null ? `<dt>Language</dt><dd>${f0(100 * dr[0])}% ${dc.who} speak a language other than English at home</dd>` : ""}${dr[3] != null ? `<dt>Origin</dt><dd>${origB != null ? `${f0(100 * origB)}% ${COB_VERB[S.cob]}` : `${f0(100 * dr[3])}% ${DM_VERB.fborn}`}</dd>` : ""}${dr[4] != null ? `<dt>Education</dt><dd>${f0(100 * dr[4])}% ${DM_VERB.uni}</dd>` : ""}${dr[5] != null ? `<dt>Work</dt><dd>${f0(100 * dr[5])}% ${DM_VERB.blue}${dr[12] != null ? `, ${f0(100 * dr[12])}% ${DM_VERB.pt}` : ""}</dd>` : ""}${incRow ? `<dt>Income</dt><dd>${incRow}</dd>` : ""}${dr[1] != null && dr[2] != null ? `<dt>Age</dt><dd>${f0(100 * dr[1])}% are 65 or older, ${f0(100 * dr[2])}% are 20 to 34</dd>` : ""}${dr[13] != null ? `<dt>Citizenship</dt><dd>${f0(100 * dr[13])}% ${DM_VERB.noncit}</dd>` : ""}${dr[14] != null ? `<dt>Children</dt><dd>${f0(100 * dr[14])}% ${DM_VERB.bigfam}</dd>` : ""}${dr[15] != null ? `<dt>Home</dt><dd>${f0(100 * dr[15])}% ${DM_VERB.hl}</dd>` : ""}</dl><p class="st-note">${dc.note}</p>` : "";
  h += `<div class="st-sec"><h3>Neighbourhood profile from census data</h3>${dec || vdec ? decileRows((ix) => (dec ? dec[IX.indexOf(ix)] : null), (ix) => (vdec && vdec[IX.indexOf(ix)] ? ` · its voters ${vdec[IX.indexOf(ix)]}` : "")) : '<p class="st-note">No SEIFA score: this place has no fixed address, or its census area is too small to publish.</p>'}<p class="st-note">The bars score the census area the place stands in.${isState() ? "" : " From 2016, where the AEC records it, “its voters” scores the areas its voters live in."}</p>${demoRows}</div>`;
  h += `<div class="act"><button type="button" data-go="div:${D.i}">Back to ${ds(D.n)}</button><button type="button" data-listbooths>All places in ${ds(D.n)}</button></div>`;
  h += foot(m);
  return h;
}

function foot(m) {
  const src = m.year === "now" ? "AEC results for the 2025 election (event 31496) and the 2026 Farrer by-election (event 31633); members’ changes of party from the parties and the APH"
    : m.year === "nswnow" ? "NSWEC results for the 2023 state election, the 19 October 2024 Epping, Hornsby, and Pittwater by-elections and the 13 September 2025 Kiama by-election; members’ moves from the Speaker’s writ notices"
    : m.year === "qldnow" ? "ECQ results for the 2024 state general election, the 2025 Hinchinbrook and 2026 Stafford state by-elections; leaders and members’ moves from Queensland Labor and the Parliament"
    : QLD_YEARS.has(m.year) ? `ECQ results for the ${yearLabel(m.year)} state election` : SA_YEARS.has(m.year) ? `ECSA results for the ${yearLabel(m.year)} state election` : NSW_YEARS.has(m.year) ? `NSWEC results for the ${yearLabel(m.year)} state election` : VIC_YEARS.has(m.year) ? `VEC results for the ${yearLabel(m.year)} state election` : WA_YEARS.has(m.year) ? `WAEC results for the ${yearLabel(m.year)} state election` : NT_YEARS.has(m.year) ? `NTEC results for the ${yearLabel(m.year)} territory election` : TAS_YEARS.has(m.year) ? `TEC results for the ${yearLabel(m.year)} state election` : ACT_YEARS.has(m.year) ? `Elections ACT results for the ${yearLabel(m.year)} territory election` : `AEC results for the ${m.year} election (event ${m.res.event})`;
  return `<p class="st-foot">${src}. ${QLD_YEARS.has(m.year) ? "ECQ boundaries; ABS census" : SA_YEARS.has(m.year) ? "ECSA boundaries; ABS census" : NSW_YEARS.has(m.year) ? "NSWEC boundaries; ABS census" : VIC_YEARS.has(m.year) ? "VEC boundaries; ABS census" : WA_YEARS.has(m.year) ? "WAEC boundaries; ABS census" : NT_YEARS.has(m.year) ? "NTEC boundaries; ABS census" : TAS_YEARS.has(m.year) ? "the era’s federal divisions set by state law; ABS census" : ACT_YEARS.has(m.year) ? "the era’s state electoral divisions (ABS SED); ABS census" : "AEC boundaries and seat types; ABS census and SEIFA"}.</p>`;
}
let storyKey = "";
function renderStory(force) {
  if (dawnOn()) return dmStory(force); // (the Dawn page's figures: app-9b-dawn-card.js)
  const m = M(); if (!m) return;
  const s = S.sel;
  if (S.view === "chamber" && S.house === "senate") {
    if (!SENM) return;
    const ss = S.ssel, key = ["senate", S.senLens, ss.level, ss.st, ss.i].join("|");
    if (!force && key === storyKey) return;
    const was = storyKey;
    storyKey = key;
    $("#story").innerHTML = storySenate(SENM);
    $("#story").dataset.lens = "senate";
    if (FS.on) fsStory(was !== key);
    return;
  }
  const key = [S.year, S.lens, S.draw, S.axis, S.tppMode, S.fpMode, S.senMode, S.party, S.from, S.vs, S.spPair, S.spFrom, S.index, S.view, s.level, s.st, s.div, s.booth, filtersKey()].join("|");
  if (!force && key === storyKey) return;
  const was = storyKey;
  storyKey = key;
  const el = $("#story");
  el.dataset.lens = S.lens;
  // the polling-place story outfits its own separator family; CSS scoping
  // below reads this instead of inferring from the lens
  el.dataset.view = s.level;
  // a state (the State filter, which is the map's state selection) is the
  // area every lens's head pools, narrowed by the Seat type filter
  el.innerHTML = s.level === "aus" ? storyArea(m, "AUS") : s.level === "state" ? storyArea(m, s.st) : s.level === "div" ? storyDiv(m, s.div) : storyBooth(m, s.booth);
  // the charts fill in now, not a frame on: a block that grows after the
  // story paints moves everything below it, and a walk's hold with it
  paintMiniChamber(); hydrateDists();
  if (FS.on) fsStory(was !== key);
}
