/* =============================== the Dawn page: electorates of several members ===============================
   Tasmania and the ACT elect five or seven members from each of five electorates. One colour to an
   electorate would say one party holds it, so the Elected tab draws them as the Senators tab does: plain
   land, a dot to a member in the party's colour, and an electorate opened names them. The card counts the
   members, and says who was elected where. Their other tabs are the engine's own. Nothing here runs on /map/. */

function dmHcMap() { return dawnOn() && S.view === "map" && S.house !== "senate" && S.lens === "winner" && !!M() && !!M().divs && isHareClark(M()); }
// a map that stands members on plain land: the Senate's, a council's, or these
function dmDotMap() { return dmSenMap() || dmHcMap(); }

/* ----- the members ----- */
// as every bar and block runs: Labor's side first, the Coalition's last; in a party, by first preferences
const dmElected = (d) => d._el || (d._el = d.c.filter((c) => c.el).sort((a, b) => DM_ACROSS.indexOf(a.fam) - DM_ACROSS.indexOf(b.fam) || (a.fam === "oth" ? partyName(a.ab, a.pn).localeCompare(partyName(b.ab, b.pn)) : 0) || b.v - a.v));
function dmTally(cs) { const o = {}; for (const c of cs) o[c.fam] = (o[c.fam] || 0) + 1; return o; }
// who won how many, the most first: [["the Liberals", 3], ["Labor", 2], ["an independent", 1]]
function dmShares(cs) {
  const g = new Map();
  for (const c of cs) { const k = c.fam === "ind" ? "ind" : c.fam === "oth" ? "oth" + partyName(c.ab, c.pn) : c.fam, x = g.get(k) || { n: 0, c }; x.n++; g.set(k, x); }
  return [...g].map(([k, { n, c }]) => [k === "ind" ? (n === 1 ? "an independent" : "independents") : k === "lnp" ? coalW() : k.startsWith("oth") ? theParty(c.ab, c.pn) : FAM_PL[k], n]).sort((a, b) => b[1] - a[1]);
}
// "Labor won two; the Greens and an independent won one each"
function dmShareWords(xs) {
  const by = new Map(); for (const [t, n] of xs) by.set(n, [...(by.get(n) || []), t]);
  return [...by].map(([n, ts]) => `${listAnd(ts)} won ${words(n)}${ts.length > 1 ? " each" : ""}`).join("; ");
}
const dmMemberDots = (d) => `<span class="dm-dots flat" aria-hidden="true">${dmElected(d).map((c) => `<i style="${swc(c.fam)}"></i>`).join("")}</span>`;
const dmFamWords = (c) => DM_LIST.filter((f) => c[f]).map((f) => `${dmFam(f)} ${c[f]}`).join(", ");
// the engine's words for a set of electorates, which it calls seats
const dmHcText = (t) => String(t || "").replace(/\bseats\b/g, "electorates").replace(/\bseat\b/g, "electorate").replace(/\bSeat by seat\b/g, "Electorate by electorate").replace(/\bthe (\d) electorates\b/g, (_, n) => `the ${words(+n)} electorates`);

/* ----- the card ----- */
function dmHcArea(m) {
  const h = areaHedDek(m, "AUS"), { idx, N, cnt } = areaStats(m, "AUS"), base = seatBase(m, "AUS"), was = base && base.c ? sum(Object.values(base.c)) : 0;
  const per = dmElected(m.divs[0]).length, same = m.divs.every((d) => dmElected(d).length === per);
  let body = dmSec(dmLower(m), dmComp(cnt, N) + dmParties(cnt, was ? base.c : null), `${N} seats${was ? `, change since ${dmYr(base.y)}${was !== N ? `, when there were ${was}` : ""}` : ""}`, "first");
  body += dmSec("Electorate by electorate", `<div class="dm-rows mem">${m.divs.slice().sort((a, b) => a.n.localeCompare(b.n)).map((d) => dmRow({ attr: `data-go="div:${d.i}"`, nm: `<b>${ds(d.n)}</b>`, sub: dmFamWords(dmTally(dmElected(d))), v: dmMemberDots(d) })).join("")}</div>`, same ? `${words(per)} members each` : "");
  return { hed: h.hed, dek: [Math.max(cnt.alp || 0, cnt.lnp || 0) * 2 < N ? crossSentence(m, idx, "won") : dmRest(m, idx, dmHolders(m, idx, cnt).filter((g) => g.k !== m.gov), "won"), dmHung(m, cnt, N)].filter(Boolean).join(" "), body };
}
function dmHcSeat(m, d) {
  const el = dmElected(d), sh = dmShares(el), top = sh.filter((x) => x[1] === sh[0][1]), rest = sh.slice(top.length), all = words(el.length), pos = `${ds(d.n)}’s`;
  const hed = sh.length === 1 ? `${cap(sh[0][0])} won all ${all} of ${pos} seats` : top.length === 1 ? `${cap(sh[0][0])} won ${words(sh[0][1])} of ${pos} ${all} seats` : `${cap(listAnd(top.map((x) => x[0])))} won ${words(sh[0][1])} each of ${pos} ${all} seats`;
  const share = (c) => (100 * c.v) / d.formal, most = Math.max(...el.map(share)), won = dmTally(el);
  let body = dmSec("Elected", dmRows(el.slice().sort((a, b) => b.v - a.v).map((c) => ({ nm: `<b>${ds(c.n)}</b>`, sub: esc(partyName(c.ab, c.pn)), tr: `<span class="tr" aria-hidden="true"><i style="width:${((100 * share(c)) / most).toFixed(1)}%;${swc(c.fam)}"></i></span>`, v: f1(share(c)) })), "cands"), "share of first preferences", "first");
  const fams = ["alp", "lnp", "grn", "onp", "ind", "oth"].filter((f) => d.fp[f] > 0.05), mx = Math.max(...fams.map((f) => d.fp[f]));
  body += dmSec("Votes and seats", `<table class="dm-vt"><thead><tr><th scope="col" class="p">Party</th><th aria-hidden="true"></th><th scope="col">Share</th><th scope="col">Seats</th></tr></thead><tbody>${fams.map((f) => `<tr><th scope="row" class="p"><span><i style="${swc(f)}"></i>${dmFam(f)}</span></th><td class="t" aria-hidden="true"><span class="tr"><i style="width:${((100 * d.fp[f]) / mx).toFixed(1)}%;${swc(f)}"></i></span></td><td class="h">${f1(d.fp[f])}</td><td class="n">${won[f] || 0}</td></tr>`).join("")}</tbody></table>`, "first preferences");
  body += dmSec("The other electorates", `<div class="dm-rows mem">${m.divs.filter((x) => x.i !== d.i).sort((a, b) => a.n.localeCompare(b.n)).map((x) => dmRow({ attr: `data-go="div:${x.i}"`, nm: ds(x.n), v: dmMemberDots(x) })).join("")}</div>`);
  return { hed, dek: rest.length ? `${cap(dmShareWords(rest))}.` : "", body: body + dmFoot(m) };
}
/* the ABS's indexes: a rank among the five, where other elections have tenths of all their seats */
const DM_IXW = { irsad: ["most advantaged", "least advantaged"], irsd: ["least disadvantaged", "most disadvantaged"] };
// (the ABS ranks advantage on two of them; the others run from lowest to highest)
const dmIxEnds = () => DM_IXW[S.index] || ["highest", "lowest"];
const dmHcRank = (m, ix) => m.divs.filter((d) => d.seifa[ix] && d.seifa[ix].v != null).sort((a, b) => b.seifa[ix].v - a.seifa[ix].v);
const dmHcPoss = (m) => STATE_POSS[stOfYear(m.year)];
function dmHcIndex(m) {
  const xs = dmHcRank(m, S.index), w = DM_IXW[S.index], [a, z] = [xs[0], xs[xs.length - 1]].map((d) => d && ds(d.n)); if (xs.length < 2) return { hed: "", dek: "" };
  return { hed: w ? `${a} is ${dmHcPoss(m)} ${w[0]} electorate, and ${z} its ${w[1].split(" ")[0]}` : `${a} scores highest of ${dmHcPoss(m)} ${words(xs.length)} electorates on ${IX_NAME[S.index].toLowerCase()}, and ${z} lowest`, dek: dmHcOn(m) };
}
const dmHcOn = (m) => `On the ABS’s ${IX_NAME[S.index].toLowerCase()} index (${IX_ABBR[S.index]}), ${seifaWhen(m)}.`;
function dmHcIndexSeat(m, d) {
  const xs = dmHcRank(m, S.index), k = xs.indexOf(d), w = DM_IXW[S.index], n = xs.length; if (k < 0) return { hed: `${ds(d.n)} has no ${IX_ABBR[S.index]} score`, dek: "" };
  const low = k > (n - 1) / 2, r = low ? n - 1 - k : k, nth = r ? ordw(r + 1) + " " : "";
  return { hed: w ? `${ds(d.n)} is the ${nth}${w[low ? 1 : 0]} of ${dmHcPoss(m)} ${words(n)} electorates` : `${ds(d.n)} scores ${nth}${low ? "lowest" : "highest"} of ${dmHcPoss(m)} ${words(n)} electorates on ${IX_NAME[S.index].toLowerCase()}`, dek: dmHcOn(m) };
}
function dmHcScores(m, d) {
  const rows = IX.map((ix) => [ix, dmHcRank(m, ix)]).filter(([, xs]) => xs.includes(d)).map(([ix, xs]) => ({ nm: IX_NAME[ix], sub: IX_ABBR[ix], v: int(Math.round(d.seifa[ix].v)), d: `${ord(xs.indexOf(d) + 1)} of ${xs.length}` }));
  return rows.length ? dmSec("The ABS’s indexes", dmRows(rows, "bare ranks"), "score, and rank; the average area scores 1,000", "first") : "";
}
// a parliament with no majority: who led the government that came of it
function dmHung(m, cnt, N) {
  if (Math.max(cnt.alp || 0, cnt.lnp || 0) > N / 2 || isNowY(m.year) || !PM[m.year]) return "";
  const pv = m.res && m.res.prev, j = YEAR_JUR[m.year], was = pv && ((PREV_GOV_BY_JUR[j] || {})[pv] ?? GOV[Object.keys(YEAR_JUR).find((k) => YEAR_JUR[k] === j && FRAME_YEAR[k] === pv && !isNowY(k))] ?? null);
  return was ? `${PM[m.year]} ${was !== m.gov ? "became" : "remained"} ${isNT() || isAct() ? "chief minister" : "premier"}.` : "";
}
const dmHcTip = (m, i) => { const d = m.divs[i]; return `<div class="tn">${ds(d.n)}<span>${dmElected(d).length} members</span></div><div class="ts">${esc(dmFamWords(dmTally(dmElected(d))))}</div>`; };

/* ----- the members on the map ----- */
// where each electorate's block stands: on it where it fits; Hobart's out at sea, with a line back
const DM_MEM_AT = { Bass: [147.55, -41.13], Braddon: [145.45, -41.42], Lyons: [146.85, -42.12], Franklin: [146.55, -43.2], Clark: [148.95, -43.05], Denison: [148.95, -43.05],
  Ginninderra: [148.985, -35.215], Yerrabi: [149.175, -35.165], Kurrajong: [149.215, -35.3], Murrumbidgee: [149.0, -35.355], Brindabella: [149.03, -35.56] };
const DM_HOBART = [147.27, -42.86];
let dmMemWas = null, dmMemOld = null; // the last election's members, going as the next one's come
function drawMembers(m) {
  if (!isHareClark(m)) { dmHits = null; return; }
  const now = performance.now();
  if (dmMemWas && dmMemWas !== m && isHareClark(dmMemWas) && jurOf(dmMemWas.year) === jurOf(m.year) && !reduceMotion) dmMemOld = { m: dmMemWas, t0: now };
  dmMemWas = m;
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.lineJoin = "round";
  let a = dmK;
  if (dmMemOld) { const t = clamp((now - dmMemOld.t0) / 360, 0, 1); if (t < 1) { needFrame = true; dmMemLay(m, dmMemOld.m, dmK, now); a = dmK * ease(t); } else dmMemOld = null; }
  dmSpots = new Map(); dmHits = dmMemLay(m, m, a, now);
  ctx.restore();
}
// (view: the election the map's frame belongs to; m: the one whose members these are)
function dmMemLay(view, m, a, now) {
  const hits = [], th = TH, sel = S.sel.level === "div" ? S.sel.div : null, open = sel == null ? null : view.divs[sel].n, hov = S.hover && S.hover.kind === "div" ? view.divs[S.hover.i].n : null;
  const prog = new Map(m.divs.map((d) => [d.n, dmStep("m" + d.n, open === d.n ? 1 : 0, now, 760)])), most = Math.max(...prog.values());
  const hb = homeBox(view), p0 = clamp((hb[1][0] - hb[0][0]) * HOME.k * 0.052, 10, 24), pitch = p0 * clamp(Math.pow(T.k / HOME.k, 0.35), 1, 1.8);
  for (const d of m.divs) {
    const p = prog.get(d.n), q = view.proj(DM_MEM_AT[d.n] || d.lp); if (!q) continue;
    const A = a * (p > 0 ? 1 : clamp(1 - most * 1.6, 0, 1)); if (A <= 0) continue;
    // (on a narrow stage the block out at sea comes in clear of the edge)
    const el = dmElected(d), cols = Math.ceil(el.length / 2), over = Math.max(0, q[0] * HOME.k + HOME.x + (cols * p0) / 2 + 5 - Wpx + (FS.on ? FS.ins.r : 0));
    const bx = (q[0] - over / HOME.k) * T.k + T.x, by = q[1] * T.k + T.y;
    const G = p > 0 ? dmGrid([{ cap: "", ids: el.map((_, k) => k) }], dmClear(), true) : null;
    if ((d.n === "Clark" || d.n === "Denison") && p < 1) {
      const c = view.proj(DM_HOBART), cx = c[0] * T.k + T.x, cy = c[1] * T.k + T.y;
      ctx.globalAlpha = A * (1 - p) * 0.8; ctx.strokeStyle = css(th.ink3); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(bx - (cols * pitch) / 2 - 4, by); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 1.8, 0, 7); ctx.fillStyle = css(th.ink3); ctx.fill();
    }
    if (p < 1) dmText(d.n, bx, by - pitch - 6, `${hov === d.n ? 700 : 600} ${p0 < 14 ? 11.5 : 13}px ${SANS}`, th.ink, A * (1 - smooth(0, 0.4, p)));
    el.forEach((c, k) => {
      const r = k < cols ? 0 : 1, inRow = r ? el.length - cols : cols, x0 = bx + ((r ? k - cols : k) - (inRow - 1) / 2) * pitch, y0 = by + (r - 0.5) * pitch, g = G && G.pos.get(k);
      const x = g ? lerp(x0, g.x, p) : x0, y = g ? lerp(y0, g.y, p) : y0, rad = g ? lerp(pitch * 0.41, g.r, p) : pitch * 0.41;
      dmSpots.set(c.n, [x, y, rad]);
      dmDot(x, y, rad, th.party[c.fam], A, false);
      if (g && p > 0.55) dmName({ n: c.n, hold: c }, g, x, y + rad, A * smooth(0.55, 1, p));
    });
    if (open == null) hits.push({ i: d.i, block: [bx - (cols * pitch) / 2 - 8, by - pitch - 20, bx + (cols * pitch) / 2 + 8, by + pitch + 8] });
  }
  return hits;
}
// what's under the pointer: a block, or its land
function dmMemHit(px, py) {
  const open = S.sel.level === "div" ? S.sel.div : null;
  for (const h of dmHits || []) if (h.block && px >= h.block[0] && px <= h.block[2] && py >= h.block[1] && py <= h.block[3]) return { kind: "div", i: h.i };
  const i = dmDivAt(M(), px, py);
  return i == null || i === open ? null : { kind: "div", i };
}
