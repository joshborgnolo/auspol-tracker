/* =============================== the Dawn card: the upper house ===============================
   On the Dawn page House | Senate is a switch on the panel itself: it keeps the election and the
   place, and swaps the tabs, the map and the figures together. S.house says which chamber, and
   the Senate's own tabs ride the engine's lenses: Senators is "winner" with S.house "senate",
   Vote is "senate", Preferences "senpref".
   Senators has a map of its own: plain land, and on each state its twelve senators as twelve
   dots (a territory's two as two), coloured by party. Every state's block is the same size
   because every state's say is. The top row faces the voters next. A state opened names them.
   The state councils draw the same way on their elections' maps. Nothing here runs on /map/. */

/* ----- which tab the map is on ----- */
const DM_TABS = {
  reps: [["winner", "Winner"], ["tpp", "Two-party"], ["fp", "Primary"], ["flow", "Preferences"], ["cls", "Seat type"], ["seifa", "Census"], ["informal", "Informal"]],
  senate: [["winner", "Senators"], ["senate", "Vote"], ["senpref", "Preferences"]],
};
function dmTabsFor(y, house) {
  const st = STATE_YEARS.has(y);
  if (house === "senate") return DM_TABS.senate.filter(([id]) => id === "winner" || (id === "senate" ? svYear(y) != null : spYear(y) != null)).map(([id, t]) => [id, id === "winner" && st ? "Members" : t]);
  // (a tab with nothing to show at that election isn't there: data-stamp.mjs counts them)
  const has = new Set(yearLenses(y).map((l) => l.id)), none = (META_FACTS.none || {})[NOW_OF[y] ?? y] || [];
  return DM_TABS.reps.filter(([id]) => has.has(id) && !none.includes(id)).map(([id, t]) => [id, id !== "winner" ? t : isNowY(y) ? "Held by" : TAS_YEARS.has(y) || ACT_YEARS.has(y) ? "Elected" : t]);
}
const dmHasUpper = (y = S.year) => SEN_YEARS.includes(y);
const dmUpperName = (y = S.year) => (STATE_YEARS.has(y) ? "Legislative Council" : "Senate");
function dmSenMap() { return dawnOn() && S.view === "map" && S.house === "senate" && S.lens === "winner"; }
// a chamber and a tab that go together, for an address or an election that arrives with a pair that doesn't
const dmTab = { want: null, to: null }; // the tab asked for, while an election without it shows another
function dmSettle(y = S.year) {
  if (!dawnOn()) return;
  if (dmTab.want) {
    const { want, to } = dmTab;
    if (S.house !== to.house || S.lens !== to.lens) dmTab.want = null;
    else if ((want.house === "reps" || dmHasUpper(y)) && dmTabsFor(y, want.house).some(([id]) => id === want.lens)) { S.house = want.house; S.lens = want.lens; dmTab.want = null; }
  }
  const was = { house: S.house, lens: S.lens };
  if (S.lens === "senate" || S.lens === "senpref") { if (S.house !== "senate") S.house = "senate"; }
  if (S.house === "senate" && !dmHasUpper(y)) { S.lens = S.lens === "senate" ? "fp" : S.lens === "senpref" ? "flow" : "winner"; S.house = "reps"; }
  if (S.house === "senate" && !dmTabsFor(y, "senate").some(([id]) => id === S.lens)) S.lens = "winner";
  if (S.house !== "senate" && !dmTabsFor(y, "reps").some(([id]) => id === S.lens)) S.lens = "winner";
  if (S.house !== was.house || S.lens !== was.lens) { dmTab.want ||= was; dmTab.to = { house: S.house, lens: S.lens }; }
  if (dmNoRoom(y, S.house, S.lens) && S.view === "chamber") S.view = "map";
  if (S.house === "senate" && S.lens === "winner" && S.view === "list") S.view = "map";
  if (S.view === "list" && (TAS_YEARS.has(y) || ACT_YEARS.has(y))) S.view = "map"; // (the card has all five of their electorates)
  if (S.view !== "chamber") S.senLens = "party"; // (who is up next is a way to colour the chamber: the map stands them in a row of their own)
}
// the tabs a chamber can't show: the Senate's vote and its ballots, by state, and an electorate's figures where it has several members
function dmNoRoom(y, house, lens) { return lens !== "winner" && (house === "senate" || TAS_YEARS.has(y) || ACT_YEARS.has(y)); }
// what a tab needs before it can be drawn, and nothing it doesn't
function dmNeeds(y, house = S.house, lens = S.lens, view = S.view) {
  const need = [];
  if (view === "chamber" && !dmNoRoom(y, house, lens)) { const id = dmRoomId(y, house); if (!dmRoom(id)) need.push(dmRoomLoad(id)); }
  if (house !== "senate") return need;
  if (!SENY[y]) need.push(loadSenate(y));
  if (lens === "senate" && !SV[svYear(y)]) need.push(loadSenateVote(svYear(y)));
  if (lens === "senpref" && !SPD[spYear(y)]) need.push(loadSenatePrefs(spYear(y)));
  return need;
}
// ... and what an election needs to open on the chamber and tab it will settle on, which are left alone until it's here;
// asked again once it is, as the reader may have changed them while it loaded
function dmAhead(y) {
  const s = { house: S.house, lens: S.lens, view: S.view, senLens: S.senLens }, t = { ...dmTab };
  dmSettle(y);
  const need = dmNeeds(y);
  Object.assign(S, s); Object.assign(dmTab, t);
  return need;
}
async function dmAheadAll(y, still) { for (let k = 0; k < 3 && still(); k++) { const need = dmAhead(y); if (!need.length) return; await Promise.all(need); } }
// the same place's tab across the switch: a reading's own counterpart, or who sits there
function dmAcross(house) {
  if (S.view === "chamber") return "winner"; // (one chamber for the other)
  if (house === "senate") {
    const has = (id) => dmTabsFor(S.year, "senate").some(([k]) => k === id), seat = S.sel.level === "div" || S.sel.level === "booth";
    if (S.lens === "flow" && has("senpref")) return "senpref";
    return (S.lens === "fp" || seat) && has("senate") ? "senate" : "winner";
  }
  return S.lens === "senate" ? "fp" : S.lens === "senpref" ? "flow" : "winner";
}
let dmTok = 0, dmWant = null; // the tab pressed, while its data is on the way
async function dmGo(house, lens, then) {
  if (house === "senate" && !dmHasUpper()) return;
  dmTab.want = null;
  if (house === S.house && lens === S.lens) { if (then) then(); return; }
  const tok = ++dmTok, y = S.year, need = dmNeeds(y, house, lens);
  dmWant = { house, lens };
  if (need.length) {
    showLoading(true); dmChrome();
    try { await Promise.all(need); } catch (e) { if (tok === dmTok) { dmWant = null; dmChrome(); showLoading(true, "That didn’t load. Try again."); } return; }
    if (tok !== dmTok) return;
    showLoading(false);
    if (S.year !== y) { dmWant = null; return dmGo(house, lens, then); } // (an election that landed meanwhile opens on it)
  }
  dmWant = null;
  syncSenate();
  const from = CM(), wasSen = dmDotMap(), wasChamber = S.view === "chamber";
  S.house = house; S.lens = lens;
  clsLensShelved = false; S.hover = null; hideTip(); S.sort = null; S.dist = null;
  if (S.f.range && S.f.range.key === "lens") S.f.range = null;
  let moved = false;
  if (house === "senate" && lens === "winner") {
    // senators stand for states: a seat, or a place in one, steps out to its state
    const s = S.sel, st = s.level === "aus" || STATE_YEARS.has(y) ? null : s.st;
    if (s.level === "div" || s.level === "booth") { S.sel = st ? { level: "state", st } : { level: "aus" }; S.f.st = st; moved = true; }
    S.ssel = st ? { level: "state", st } : { level: "aus" };
    S.f.cls = null;
  }
  const v = (S.view === "chamber" && dmNoRoom(y, house, lens)) || (house === "senate" && lens === "winner" && S.view === "list") ? "map" : null;
  if (v) setView(v, true);
  chAnim = null; chLast.clear();
  houseFade = from && !reduceMotion && wasChamber && S.view === "chamber" ? { from, t0: performance.now(), dur: 420 } : null;
  recolor(true); renderLenses();
  $("#mp-meta").textContent = metaLine();
  if (then) { then(); updateTouch(); renderLegend(); schedule(); return; }
  if (S.view === "map" && (moved || wasSen !== dmDotMap())) fitSelection(moved ? 700 : 420);
  updateTouch();
  renderLegend(); renderFilterPill(); renderBack(); updateHint(); renderStory(true); renderTimeline();
  if (S.view === "list") renderList(true);
  writeURL(); schedule();
}
/* a senator, a state's senators or all of them. The map's own selection goes with it, so the switch
   back to the House finds the same state */
function dmSelectSen(sel) {
  if (!dmSenMap() && S.view !== "chamber") { dmGo("senate", "winner", () => dmSelectSen(sel)); return; }
  S.ssel = sel;
  const st = sel.level === "aus" || STATE_YEARS.has(S.year) ? null : sel.st;
  select(st ? { level: "state", st } : { level: "aus" });
  if (!st && sel.level === "sen") dmHeadUp(); // (a council's member: nothing on the map was chosen for select() to do it)
}
// a place chosen anywhere (the map, a row, the search) while the Senate is up: the senator follows the state
function dmFollow(sel) {
  if (S.house !== "senate") return;
  if (STATE_YEARS.has(S.year)) { if (S.ssel.level === "state") S.ssel = { level: "aus" }; return; } // (a council has no states to stand in)
  if (sel.level === "aus") { if (S.ssel.level !== "aus") S.ssel = { level: "aus" }; }
  else if (S.ssel.level === "aus" || S.ssel.st !== sel.st) S.ssel = { level: "state", st: sel.st };
}

// an election just opened in the Senate: a seat steps out to its state, and the senator and the state agree
function dmSettleSel() {
  if (S.lens !== "winner") return;
  if (S.sel.level === "div" || S.sel.level === "booth") S.sel = STATE_YEARS.has(S.year) ? { level: "aus" } : { level: "state", st: S.sel.st };
  dmFollow(S.sel);
}

/* ----- a state's senators, in the order they are drawn -----
   Two rows of six, those next up above those staying on, each row Labor to Coalition as the
   chambers' bars run. A seat vacant that day holds its place, empty */
const dmBy = (a, b) => DM_ACROSS.indexOf(holdFam(a.hold)) - DM_ACROSS.indexOf(holdFam(b.hold)) || SEN_PARTY_ORDER.indexOf(a.hold.ab) - SEN_PARTY_ORDER.indexOf(b.hold.ab) || a.n.localeCompare(b.n);
function dmHalves(sm, st) {
  const c = sm._halves || (sm._halves = {}); if (c[st]) return c[st];
  const pad = (xs, n) => { const o = xs.slice().sort(dmBy); while (o.length < n) o.push(null); return o; };
  const sens = sm.divs.filter((d) => d.st === st);
  if (TERRITORIES.has(st)) return (c[st] = [pad(sens, 2)]);
  return (c[st] = [pad(sens.filter((d) => d.due), 6), pad(sens.filter((d) => !d.due), 6)]);
}
/* The councils chosen a part at a time, in one order on the map, in the menu and in the list, two abreast.
   Victoria's eight regions elect five members each: the country's above the city's, the one further west at the left.
   Western Australia's six elected six each until 2025: the country's down the left and the city's down the right, north
   to south. Tasmania's 15 divisions have a member each, and stand by the year they next vote */
const DM_REGIONS = ["Northern Victoria", "Eastern Victoria", "Western Victoria", "North-Eastern Metropolitan", "Eastern Metropolitan", "Western Metropolitan", "South-Eastern Metropolitan", "Northern Metropolitan", "Southern Metropolitan",
  "Mining and Pastoral", "Agricultural", "South West", "North Metropolitan", "East Metropolitan", "South Metropolitan"];
function dmRegions(sm) {
  if (sm._rg || !sm.lc) return sm._rg || [];
  const at = sm.yearly ? [...new Set(sm.divs.map((d) => d.sen.term))].sort() : DM_REGIONS, of = (d) => (sm.yearly ? d.sen.term : d.sen.rg);
  return (sm._rg = at.map((r) => ({ cap: sm.yearly ? `Up in ${r}` : r, ids: sm.divs.filter((d) => of(d) === r).sort(sm.yearly ? (a, b) => a.sen.rg.localeCompare(b.sen.rg) : dmBy).map((d) => d.i) })).filter((g) => g.ids.length));
}
// a member's surname as a dot has it: "de Grussa", "Makur Chuot"
const dmSur = (n) => /(?:\b(?:de|van|von|El|Makur) )?\S+$/.exec(dn(n))[0];
const dmDots = (sm, st) => `<span class="dm-dots${TERRITORIES.has(st) ? " two" : ""}" aria-hidden="true">${dmHalves(sm, st).flat().map((d) => `<i style="${d ? `background:${css(senateColor(sm, d))}` : ""}"${d ? "" : ' class="vac"'}></i>`).join("")}</span>`;
const dmEmpty = (sm, st) => sm.vacant.filter((v) => !st || v.st === st).length;
function dmSenWords(sm, st) { const c = senCounts(sm, (d) => !st || d.st === st), v = dmEmpty(sm, st); return DM_LIST.filter((f) => c[f]).map((f) => `${dmFam(f)} ${c[f]}`).concat(v ? [`vacant ${v}`] : []).join(", "); }

/* ----- the card ----- */
// the upper house, under the House's own figures: the balance for the country, the twelve for a state
function dmUpper(m, st, seat) {
  if (!dmHasUpper(m.year)) return "";
  const sm = SENY[m.year], name = dmUpperName(m.year), go = (t) => `<div class="dm-act">${dmBtn('data-dmhouse="senate"', t)}</div>`;
  if (!sm) return `<section class="dm-sec dm-other wait"><h3>${name}</h3></section>`;
  if (st === "AUS") return dmSec(name, `<p class="dm-say">${senHedDek(sm).hed}.</p>${dmComp(senCounts(sm), sm.seatsN, { need: "to pass a bill", vacant: sm.vacant.length })}${dmInline(senCounts(sm), sm.vacant.length)}${go(`Show the ${sm.lc ? "council" : "Senate"} on the map`)}`, `${sm.seatsN} seats`, "dm-other");
  return dmSec(`${STATE_POSS[st].replace(/^the /, "The ")} senators`, `<div class="dm-sr">${dmDots(sm, st)}${dmInline(senCounts(sm, (d) => d.st === st), dmEmpty(sm, st))}</div>${go("Show them on the map")}`, dmTopRow(sm), "dm-other");
}
const dmTopRow = (sm) => (sm.lc ? "" : `top row up at ${nextEl(sm)}`);
// and the House, under the upper house's
function dmLowerBlock(m, st) {
  const { idx, N, cnt } = areaStats(m, st);
  const t = st === "AUS" ? dmLower(m) : `${STATE_POSS[st].replace(/^the /, "The ")} House seats`;
  return dmSec(t, `${dmComp(cnt, N, { line: st === "AUS" && !isHareClark(m), small: st !== "AUS" })}${dmInline(cnt)}<div class="dm-act">${dmBtn('data-dmhouse="reps"', `Show the ${STATE_YEARS.has(m.year) ? "Assembly" : "House"} on the map`)}</div>`, `${N} seats`, "dm-other");
}
const dmMember = (sm, d, note) => ({ attr: `data-sgo="sen:${d.i}"`, on: S.ssel.level === "sen" && S.ssel.i === d.i, sw: css(TH.party[holdFam(d.hold)]), nm: ds(d.n), sub: `${sm.yearly ? `${d.sen.rg}, ` : ""}${esc(partyName(d.hold.ab, d.hold.pn))}${note ? `. ${note}` : ""}`, cls: "sen" });
const dmRole = (d) => (d.sen.role ? ROLE_NAME[d.sen.role].replace(" in the Senate", "").replace(" of the Senate", "") : "");
function dmMembersCard(m) {
  const sm = SENY[m.year];
  if (!sm) return { hed: dmUpperName(m.year), dek: "", body: "" };
  const s = S.ssel;
  if (s.level === "sen" && sm.divs[s.i]) return dmSenatorCard(m, sm, s.i);
  if (s.level === "state" && !sm.lc) return dmSenStateCard(m, sm, s.st);
  // (the opposition's number is on the bar below)
  const { hed, dek: dek0 } = senHedDek(sm), dek = dek0.replace(/ (?:The Coalition|The Liberals(?: and Nationals)?|Labor) (?:holds|held) [\da-z]+\.(?= [A-Z][a-z]+ [A-Z]|$)/, ""), cnt = senCounts(sm), py = m.year === "now" ? 2025 : prevYearOf(m.year), pm = py != null && dmHasUpper(py) ? SENY[py] : null;
  if (py != null && dmHasUpper(py) && !pm && !dmAsked.has("s" + py)) { dmAsked.add("s" + py); loadSenate(py).then(() => { syncSenate(); if (S.house === "senate") renderStory(true); }).catch(() => dmAsked.delete("s" + py)); }
  let body = dmSec(dmUpperName(m.year), dmComp(cnt, sm.seatsN, { need: "to pass a bill", vacant: sm.vacant.length }) + dmParties(cnt, pm && senCounts(pm), sm.vacant.length), `${sm.seatsN} seats${pm ? `, change since ${dmYr(py)}` : ""}`, "first");
  body += dmMoves(m, null, true, "AUS");
  if (!sm.lc) body += dmSenTable(sm);
  body += dmFacing(sm);
  if (sm.lc) body += dmCouncilVote(sm);
  const moved = sm.divs.filter((d) => d.sen.electedAs), filled = sm.divs.filter((d) => d.sen.casual || d.sen.recount);
  if (moved.length || filled.length) {
    const row = (d, tx1) => ({ attr: `data-sgo="sen:${d.i}"`, nm: `${ds(d.n)}${sm.lc ? "" : ` <em>${STATE_SHORT[d.st]}</em>`}`, sub: `${esc(tx1)}.`, sw: css(TH.party[holdFam(d.hold)]) });
    const list = [...moved.map((d) => row(d, `Elected for ${theParty(d.sen.electedAs)}${d.sen.elected ? ` in ${d.sen.elected}` : ""}; ${senMoved(sm, d)}`)), ...filled.map((d) => row(d, senFilled(sm, d)))], most = list.length > 6 ? 4 : list.length;
    body += dmSec("Not as elected", dmRows(list.map((r, k) => ({ ...r, extra: k >= most })), "bare say") + (list.length > most ? `<div class="dm-act">${dmMore(`Show ${list.length - most} more`)}</div>` : ""), `${moved.length ? `${moved.length} changed party` : ""}${moved.length && filled.length ? ", " : ""}${filled.length ? `${filled.length} filled a vacancy` : ""}`);
  }
  if (sm.lc) body += dmRoster(sm);
  body += dmLowerBlock(m, "AUS");
  return { hed, dek, body: body + dmSenFoot(sm) };
}
// the sources; who sits where, and what the room was drawn from, is said where the chamber is (dmSeatNote)
function dmSenFoot(sm) {
  const seats = dmSeatNote(sm);
  if (!sm.lc) { const src = senFoot(sm).replace(/ Drawn on [^<]*?\.(?=<)/, ""); return !seats ? src : src.replace(/The Parliament’s Senate seating plan as at [^;<]*; terms/, "Terms").replace("</p>", `${seats}</p>`); }
  const j = stOfYear(sm.year), more = { NSW: "; members’ parties and vacancies from the Parliament of New South Wales", VIC: sm.year === "vic22" ? `; the council as at ${longDate(sm.asOf)} from the Parliament of Victoria` : "" }[j] || "";
  if (sm.yearly) return `<p class="st-foot">Tasmanian Electoral Commission results to ${longDate(sm.asOf)}; members’ parties from Wikipedia’s lists of them.${seats}</p>`;
  return `<p class="st-foot">${DM_COMM[j]} results for the ${dmYr(sm.year)} election${more}.${seats}</p>`;
}
// the map's dots, counted: a state to a row, a party to a column
const DM_COL = { alp: "Labor", lnp: "Coalition", grn: "Greens", onp: "One Nation", ind: "Ind.", csa: "Comm. Strong", oth: "Others" };
function dmSenTable(sm) {
  const all = senCounts(sm), fams = DM_LIST.filter((f) => all[f]);
  return dmSec("State by state", `<table class="dm-mx"><thead><tr><th scope="col"><span class="sr">State</span></th>${fams.map((f) => `<th scope="col"><i style="${swc(f)}"></i>${DM_COL[f]}</th>`).join("")}${sm.vacant.length ? '<th scope="col"><i class="vac"></i>Vacant</th>' : ""}</tr></thead><tbody>${STATES.map((st) => { const c = senCounts(sm, (d) => d.st === st); return `<tr><th scope="row"><button type="button" data-go="state:${st}">${STATE_SHORT[st]}</button></th>${fams.map((f) => `<td${c[f] ? "" : ' class="z"'}>${c[f] || 0}</td>`).join("")}${sm.vacant.length ? `<td${dmEmpty(sm, st) ? "" : ' class="z"'}>${dmEmpty(sm, st)}</td>` : ""}</tr>`; }).join("")}</tbody></table>`);
}
// the half that faces the voters next beside the half that stays
function dmFacing(sm) {
  if (sm.yearly) return dmSec("How it’s chosen", `<p class="dm-say">Two or three of the 15 divisions vote each May, for terms of six years, so a state election never fills the council. This is who sat in it after the vote of ${longDate(sm.asOf)}.</p>`);
  const up = sm.divs.filter(upNext), stay = sm.divs.filter((d) => !upNext(d)), c = (xs) => { const o = {}; for (const d of xs) { const f = holdFam(d.hold); o[f] = (o[f] || 0) + 1; } return o; };
  const line = (t, xs) => `<div class="dm-lab"><span><b>${xs.length}</b> ${t}</span>${dmComp(c(xs), xs.length, { line: false, small: true })}</div>`;
  if (!stay.length) return dmSec(cap(nextEl(sm)), `<p class="dm-say">${sm.nextDD ? `The double dissolution of 9 May 2016 put all ${sm.seatsN} seats to the voters.` : sm.year === "wa21" ? "All the seats were up together. From then on the whole state elects 37 members, in place of six from each of six regions." : `All ${sm.seatsN} seats ${nv(sm, "are", "were")} up together, ${sm.year === "wa25" ? "elected by the whole state" : sm.year === "wa17" ? "six in each of six regions" : "five in each of Victoria’s eight regions"}.`}</p>`);
  return dmSec(cap(nextEl(sm)), line("up", up) + line(`with terms to ${sm.later}`, stay));
}
// a council is chosen by the whole state at once: its first preferences are one table
function dmCouncilVote(sm) {
  if (!sm.votes || !sm.formal) return "";
  const pool = (v, tot) => { const o = {}; for (const [ab, n] of Object.entries(v || {})) { const f = FAM(ab); o[f] = (o[f] || 0) + (100 * n) / tot; } return o; };
  const now = pool(sm.votes, sm.formal), was = sm.pvotes && sm.pformal ? pool(sm.pvotes, sm.pformal) : null, fams = DM_LIST.filter((f) => now[f] > 0.05), top = Math.max(...fams.map((f) => now[f]));
  return dmSec("First preferences", `<table class="dm-vt"><thead><tr><th scope="col" class="p">Party</th><th aria-hidden="true"></th><th scope="col">Council</th>${was ? '<th scope="col" class="c">Change</th>' : ""}</tr></thead><tbody>${fams.map((f) => `<tr><th scope="row" class="p"><span><i style="${swc(f)}"></i>${dmFam(f)}</span></th><td class="t" aria-hidden="true"><span class="tr"><i style="width:${((100 * now[f]) / top).toFixed(1)}%;${swc(f)}"></i></span></td><td>${f1(now[f])}</td>${was ? `<td class="c">${sgn(now[f] - (was[f] || 0))}</td>` : ""}</tr>`).join("")}</tbody></table>`, `statewide${was ? `, change since ${sm.prev}` : ""}`);
}
function dmRoster(sm) {
  const by = (xs) => dmRows(xs.sort(dmBy).map((d) => dmMember(sm, d, dmRole(d))), "bare two");
  const rg = dmRegions(sm);
  if (rg.length) return dmSec(sm.yearly ? "Members, by when they’re next up" : "Members by region", rg.map((g) => `<h4>${g.cap}</h4>${by(g.ids.map((i) => sm.divs[i]))}`).join(""), "", "dm-rg");
  if (sm.uniform) return dmSec("Members", by([...sm.divs]), `terms to the ${sm.later} election`);
  return dmSec(`Elected in ${ownElection(sm) === sm.year ? String(yearLabel(sm.year)).replace(/\D+/g, "") : ownElection(sm)}`, by(sm.divs.filter((d) => !upNext(d))), `terms to the ${sm.later} election`) + dmSec("Carried over", by(sm.divs.filter(upNext)), `terms to the ${sm.later - 4} election`);
}
function dmSenStateCard(m, sm, st) {
  const { hed, dek } = senStateHedDek(sm, st), hs = dmHalves(sm, st), row = (d) => (d ? dmMember(sm, d, dmRole(d)) : { nm: "Vacant that day", cls: "sen" });
  let body = dmMoves(m, null, true, st);
  if (hs.length === 1) body += dmSec("Senators", dmRows(hs[0].map(row), "bare two"), `up at ${nextEl(sm)}`, "first");
  else body += dmSec(sm.nextDD ? `Due at ${nextEl(sm)}` : `Up at ${nextEl(sm)}`, dmRows(hs[0].map(row), "bare two"), "", "first") + dmSec(`Terms to ${sm.later}`, dmRows(hs[1].map(row), "bare two"));
  if (m.areas[st]) body += dmLowerBlock(m, st);
  return { hed, dek, body: body + dmSenFoot(sm) };
}
function dmSenatorCard(m, sm, i) {
  const d = sm.divs[i], x = d.sen, h = senatorHedDek(sm, i), party = partyName(d.hold.ab, d.hold.pn), ind = d.hold.fam === "ind";
  const what = x.rg ? `member for ${x.rg.replace("-", "-\u2060")}` : sm.lc ? "member of the Legislative Council" : `senator for ${STATE_NAME[x.st]}`, role = x.role ? `, ${h.hed}` : "";
  const own = x.rg && !sm.yearly, mates = sm.divs.filter((y) => y.i !== i && (own ? y.sen.rg === x.rg : sm.lc || y.st === x.st)).sort((a, b) => (upNext(b) - upNext(a)) || dmBy(a, b));
  const body = dmSec(own ? `${x.rg}’s other members` : sm.lc ? "The other members" : `${STATE_POSS[x.st].replace(/^the /, "The ")} other ${plural(mates.length, "senator")}`, dmRows(mates.map((y) => dmMember(sm, y, dmRole(y))), "bare two"), mates.length > 1 && !own ? String(mates.length) : "", "first");
  return { hed: `${ds(d.n)}, ${what}`, by: `<i style="background:${css(TH.party[holdFam(d.hold)])}"></i>${ind ? "Independent" : esc(party)}${role}`, dek: h.dek, body: body + (sm.lc || !m.areas[x.st] ? dmLowerBlock(m, "AUS") : dmLowerBlock(m, x.st)) + dmSenFoot(sm) };
}

/* ----- the senators on the map ----- */
// where each state's block stands: over the state, but for the ACT, out to sea with a line to Canberra
const DM_AT = { WA: [121.9, -25.8], NT: [133.4, -19.9], SA: [134.9, -29.6], QLD: [144.4, -23.2], NSW: [146.1, -31.6], VIC: [144.3, -36.75], TAS: [146.6, -42.1], ACT: [152.9, -36.6] };
const DM_CBR = [149.12, -35.32];
let dmK = 0, dmKA = null;       // how far the land has given way to the dots
let dmWho = "sen";              // whose: the Senate's and councils', or the members of Tasmania's and the ACT's electorates
let dmSoft = 0;                 // how far names have spread over the land, whose own lines step back behind them
let dmHits = null;              // the dots as last drawn, for the pointer
let dmSpots = new Map();        // ... and by the member's name, for the way to their seats
const dmOp = {};                // each state's own progress into its named layout
let dmOld = null, dmLast = null; // the last Senate drawn, going as the next one comes
function dmSenStep(now) {
  const hc = dmHcMap(), want = hc || (dmSenMap() && SENM) ? 1 : 0;
  if (want) { dmWho = hc ? "mem" : "sen"; dmSoften(now); }
  if (!dmKA) dmKA = { from: want, to: want, t0: -1e9 };
  if (dmKA.to !== want) dmKA = { from: dmK, to: want, t0: now };
  const t = reduceMotion ? 1 : clamp((now - dmKA.t0) / 420, 0, 1);
  dmK = dmKA.from + (dmKA.to - dmKA.from) * ease(t);
  if (t < 1) needFrame = true;
  return dmK;
}
function dmStep(key, want, now, dur) {
  want = +want; const o = dmOp[key] || (dmOp[key] = { v: want, from: want, to: want, t0: -1e9 });
  if (o.to !== want) { o.from = o.v; o.to = want; o.t0 = now; }
  const t = reduceMotion ? 1 : clamp((now - o.t0) / dur, 0, 1);
  o.v = o.from + (o.to - o.from) * ease(t);
  if (t < 1) needFrame = true;
  return o.v;
}
// a place that's open: how far its names have spread, and how far the electorates round it have paled
function dmSoften(now) { dmSoft = dmStep("open", dmWho === "mem" ? S.sel.level === "div" : SENM.lc || S.ssel.level !== "aus", now, 760); }
function dmLine() { return 1 - 0.55 * dmK * dmSoft; }
function dmDim(m, i, now) { return dmWho === "mem" ? 0.8 * Math.max(0, dmSoft - dmStep("m" + m.divs[i].n, S.sel.level === "div" && S.sel.div === i ? 1 : 0, now, 760)) : 0; }
// the clear part of the stage, inside the panel's own furniture
function dmClear(key) { const p = stagePads(), foot = !key || FS.on ? 0 : dmNarrow() ? dmKeyFoot() : dmShort() ? dmKeyFoot() - 28 : 0; return [p.l + 6, p.t + 4, Wpx - p.r - 6, Hpx - Math.max(p.b + 6, foot)]; }
/* named rows: three across, each half under its caption. A council has more members than that has room
   for: they stand in longer rows, by surname on a wide screen and as plain dots on a phone */
function dmGrid(groups, box, named) {
  const [x0, y0, x1, y1] = box, W = x1 - x0, H = y1 - y0, pos = new Map(), caps = [], capH = groups.some((g) => g.cap) ? 26 : 0;
  const cols = named ? Math.min(3, Math.max(...groups.map((g) => g.ids.length))) : groups[0].ids.length > 24 ? 8 : groups[0].ids.length > 14 ? 7 : 6;
  const rows = groups.reduce((a, g) => a + Math.ceil(g.ids.length / cols), 0), gap = groups.length > 1 ? 14 : 0;
  const tall = (H - groups.length * capH - gap) / rows, sur = !named && W / cols >= 64 && tall >= 42;
  const cw = named ? Math.min(W / cols, cols === 2 ? 132 : 168) : sur ? Math.min(W / cols, 92) : Math.min(W / cols, tall, 38);
  const ch = named ? Math.min(66, tall) : sur ? Math.min(62, tall) : cw, r = named ? clamp(ch * 0.19, 7, 12) : sur ? clamp(ch * 0.24, 9, 14) : cw * 0.37;
  let y = y0 + (H - (rows * ch + groups.length * capH + gap * (groups.length - 1))) / 2;
  const cx = (x0 + x1) / 2;
  for (const g of groups) {
    if (g.cap) caps.push({ t: g.cap, x: cx, y: y + 13 });
    y += capH;
    g.ids.forEach((i, k) => {
      const row = Math.floor(k / cols), inRow = Math.min(cols, g.ids.length - row * cols), c = k % cols;
      pos.set(i == null ? `v${k}${g.cap}` : i, { x: cx + (c - (inRow - 1) / 2) * cw, y: y + row * ch + (named || sur ? r + 5 : ch / 2), r, w: cw, h: ch, sur });
    });
    y += Math.ceil(g.ids.length / cols) * ch + gap;
  }
  return { pos, caps };
}
// the regions, or Tasmania's years, two abreast: the dots of each under its name, by surname where there's room
function dmPairs(sm, groups, [x0, y0, x1, y1]) {
  // (a phone's "show as" pill stands over the right-hand column: the first names go under it)
  if (dmNarrow() && !FS.on) for (const b of dmFurniture()) if (b[0] > Wpx / 2 && b[3] < Hpx * 0.4) y0 = Math.max(y0, b[3]);
  if (!dmNarrow() && !dmShort() && !FS.on) x1 = Wpx - x0; // (no islands to keep the right side for)
  const W = x1 - x0, H = y1 - y0, rows = Math.ceil(groups.length / 2), two = !!sm.yearly, down = stOfYear(sm.year) === "WA", low = H < 220, capH = low ? 18 : 21, least = low ? 5 : 9, gx = clamp(W * 0.06, 14, 44);
  const at = (k) => (down ? [Math.floor(k / rows), k % rows] : [k % 2, Math.floor(k / 2)]);
  // a line of dots to each, or two lines where it takes two to name them all; each side as wide as its longest line
  const fit = (lines) => {
    const n = [0, 1].map((c) => Math.max(...groups.filter((g, k) => at(k)[0] === c).map((g) => Math.ceil(g.ids.length / lines)))), cw0 = (W - gx) / (n[0] + n[1]), tall = (H - rows * capH - (rows - 1) * least) / rows / lines, sur = cw0 >= 56 && tall >= (two ? 56 : 42);
    const cw = sur ? Math.min(cw0, two ? 118 : 92) : Math.min(cw0, tall * 1.2, 36);
    return { lines, n, sur, cw, ch: sur ? Math.min(two ? 72 : 54, tall) : Math.min(cw, tall) };
  };
  const { lines, n, sur, cw, ch } = [fit(1), fit(2)].find((f) => f.sur) || fit(1), r = sur ? clamp(ch * 0.24, 9, 13) : Math.min(cw, ch) * (low ? 0.41 : 0.37);
  const gh = capH + ch * lines, gy = clamp((H - rows * gh) / (rows + 1), least, 24), top = y0 + (H - rows * gh - (rows - 1) * gy) / 2, left = (x0 + x1 - (n[0] + n[1]) * cw - gx) / 2, pos = new Map(), caps = [];
  groups.forEach((g, k) => {
    const [col, row] = at(k), cx = left + (col ? n[0] * cw + gx : 0) + (n[col] * cw) / 2, y = top + row * (gh + gy), across = Math.ceil(g.ids.length / lines);
    caps.push({ t: g.cap, x: cx, y: y + 13 });
    g.ids.forEach((i, c) => {
      const l = Math.floor(c / across), inL = Math.min(across, g.ids.length - l * across);
      pos.set(i, { x: cx + ((c % across) - (inL - 1) / 2) * cw, y: y + capH + l * ch + (sur ? r + 3 : ch / 2), r, w: cw, h: ch, sur });
    });
  });
  const long = groups.reduce((a, g) => (g.cap.length > a.length ? g.cap : a), "");
  return { pos, caps, font: dmFitF(long, 600, Math.min(...n) * cw + gx - 6, [13, 12.25, 11.5, 10.75]) }; // (one size for all of them)
}
// the largest of these sizes at which the words fit, or the smallest of them
function dmFitF(t, weight, w, sizes) { let f = ""; for (const z of sizes) { f = `${weight} ${z}px ${SANS}`; ctx.font = f; if (ctx.measureText(t).width <= w) break; } return f; }
// a caption over the named rows; on a phone it steps left of the "show as" pill where the two would touch
function dmCaption(c, font, col, a) {
  ctx.font = font; const w = ctx.measureText(c.t).width / 2; let x = c.x;
  if (dmNarrow() && !FS.on) for (const b of dmFurniture()) if (b[0] > Wpx / 2 && b[1] < c.y + 4 && b[3] > c.y - 13 && b[0] < x + w + 6) x = Math.max(w + 10, b[0] - 6 - w);
  dmText(c.t, x, c.y, font, col, a, 4);
}
function dmText(t, x, y, font, col, a, halo = 3) {
  ctx.globalAlpha = a; ctx.font = font; ctx.lineWidth = halo; ctx.strokeStyle = css(TH.nodata); ctx.strokeText(t, x, y); ctx.fillStyle = css(col); ctx.fillText(t, x, y);
}
function dmDot(x, y, r, col, a, ring) {
  if (dmFlight.on) return; // (on their way to or from their seats)
  ctx.globalAlpha = a;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
  if (!col) { ctx.fillStyle = css(TH.bg); ctx.fill(); ctx.strokeStyle = css(TH.ink3); ctx.lineWidth = 1.2; ctx.stroke(); }
  else { ctx.fillStyle = css(col); ctx.fill(); }
  if (ring) { ctx.beginPath(); ctx.arc(x, y, r + 3, 0, 7); ctx.strokeStyle = css(TH.ink); ctx.lineWidth = 1.8; ctx.stroke(); }
}
function drawSenators(m) {
  if (dmK > 0 && dmWho === "mem" && m.proj) { drawMembers(m); return; }
  if (!(dmK > 0) || !SENM || !m.proj) { dmHits = null; return; }
  const now = performance.now();
  if (dmLast && dmLast !== SENM && !reduceMotion) dmOld = { sm: dmLast, t0: now };
  dmLast = SENM;
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.lineJoin = "round";
  let a = dmK;
  // (one Senate gives way to the next where it stood: a seat that changed hands changes colour)
  if (dmOld && jurOf(dmOld.sm.year) === jurOf(SENM.year)) { const t = clamp((now - dmOld.t0) / 360, 0, 1); if (t < 1) { needFrame = true; dmLay(m, dmOld.sm, dmK, now); a = dmK * ease(t); } else dmOld = null; }
  else dmOld = null;
  dmSpots = new Map(); dmHits = dmLay(m, SENM, a, now);
  ctx.restore();
}
function dmLay(m, sm, a, now) {
  const hits = [], th = TH, sel = S.ssel.level === "sen" ? S.ssel.i : -1, hov = S.hover && S.hover.kind === "sen" ? S.hover.i : -1, col = (d) => (fade && sm.prevDivCol ? mixC(sm.prevDivCol[d.i], sm.divCol[d.i], fadeT) : sm.divCol[d.i]);
  if (sm.lc) {
    const up = sm.divs.filter(upNext).sort(dmBy), stay = sm.divs.filter((d) => !upNext(d)).sort(dmBy);
    const groups = stay.length ? [{ cap: `Up at ${nextEl(sm)}`, ids: up.map((d) => d.i) }, { cap: `Terms to ${sm.later}`, ids: stay.map((d) => d.i) }] : [{ cap: "", ids: up.map((d) => d.i) }];
    const rg = dmRegions(sm), G = rg.length ? dmPairs(sm, rg, dmClear(true)) : dmGrid(groups, dmClear(true), false);
    for (const [i, p] of G.pos) {
      const top = p.sur ? p.y - p.r - 5 : p.y - p.h / 2;
      dmSpots.set(sm.divs[i].n, [p.x, p.y, p.r]);
      dmDot(p.x, p.y, p.r, col(sm.divs[i]), a, i === sel || i === hov); hits.push({ i, st: null, x: p.x, y: p.y, r: p.r, box: [p.x - p.w / 2, top, p.x + p.w / 2, top + p.h] });
    }
    if ([...G.pos.values()].some((p) => p.sur)) dmSurnames(sm, G.pos, a);
    for (const c of G.caps) dmCaption(c, G.font || `600 13px ${SANS}`, th.ink, a);
    return hits;
  }
  const open = S.ssel.level === "aus" ? null : S.ssel.st, prog = {}; let most = 0;
  for (const st of STATES) { prog[st] = dmStep(st, open === st ? 1 : 0, now, 760); most = Math.max(most, prog[st]); }
  // the block's pitch, one for every state, with the country's own size on this stage
  const hb = homeBox(m), p0 = clamp((hb[1][0] - hb[0][0]) * HOME.k * 0.0292, 9.2, 21), zoomed = T.k / HOME.k, pitch = p0 * clamp(Math.pow(zoomed, 0.35), 1, 1.8);
  for (const st of STATES) {
    const p = prog[st], halves = dmHalves(sm, st), q = m.proj(DM_AT[st]); if (!q) continue;
    const bx = q[0] * T.k + T.x, by = q[1] * T.k + T.y, cols = halves[0].length, A = a * (p > 0 ? 1 : clamp(1 - most * 1.6, 0, 1));
    if (A <= 0) continue;
    const terr = halves.length === 1;
    const G = p > 0 ? dmGrid(terr ? [{ cap: `Up at ${nextEl(sm)}`, ids: halves[0].map((d, k) => (d ? d.i : null)) }] : [{ cap: sm.nextDD ? `Due at ${nextEl(sm)}` : `Up at ${nextEl(sm)}`, ids: halves[0].map((d) => (d ? d.i : null)) }, { cap: `Terms to ${sm.later}`, ids: halves[1].map((d) => (d ? d.i : null)) }], dmClear(), true) : null;
    if (st === "ACT" && p < 1) {
      const c = m.proj(DM_CBR), cx = c[0] * T.k + T.x, cy = c[1] * T.k + T.y;
      ctx.globalAlpha = A * (1 - p) * 0.8; ctx.strokeStyle = css(th.ink3); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(bx - pitch * 1.15, by - pitch * 0.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 1.8, 0, 7); ctx.fillStyle = css(th.ink3); ctx.fill();
    }
    if (p < 1) dmText(STATE_SHORT[st], bx, by - (halves.length * pitch) / 2 - 5, `600 ${p0 > 14 ? 13 : 11.5}px ${SANS}`, th.ink, A * (1 - smooth(0, 0.4, p)));
    halves.forEach((half, r) => half.forEach((d, c) => {
      const x0 = bx + (c - (cols - 1) / 2) * pitch, y0 = by + (r - (halves.length - 1) / 2) * pitch, g = G && G.pos.get(d ? d.i : `v${c}${r ? `Terms to ${sm.later}` : sm.nextDD ? `Due at ${nextEl(sm)}` : `Up at ${nextEl(sm)}`}`);
      const x = g ? lerp(x0, g.x, p) : x0, y = g ? lerp(y0, g.y, p) : y0, rad = g ? lerp(pitch * 0.41, g.r, p) : pitch * 0.41;
      if (d) dmSpots.set(d.n, [x, y, rad]);
      dmDot(x, y, rad, d ? col(d) : null, A, d && (d.i === sel || d.i === hov));
      if (g && d && p > 0.55) dmName(d, g, x, y + rad, A * smooth(0.55, 1, p));
      if (d) hits.push({ i: d.i, st, x, y, r: rad, box: g && p > 0.9 ? [g.x - g.w / 2, g.y - g.r - 5, g.x + g.w / 2, g.y - g.r - 5 + g.h] : null });
    }));
    if (G && p > 0.55) for (const c of G.caps) dmCaption(c, `400 12.5px ${SANS}`, th.ink2, A * smooth(0.55, 1, p));
    if (!open) hits.push({ st, block: [bx - cols * pitch / 2 - 6, by - pitch * halves.length / 2 - 18, bx + cols * pitch / 2 + 6, by + pitch * halves.length / 2 + 6] });
  }
  return hits;
}
// a name under its dot, and the party under that, so a state opened needs no key: a size down
// where the name is long for its place, and the surname alone where there's no room at all
function dmName(d, g, x, y, a) {
  const n = dn(d.n), fit = (t, w0, sizes) => { for (const z of sizes) { const f = `${w0} ${z}px ${SANS}`; ctx.font = f; if (ctx.measureText(t).width <= g.w - 5) return f; } return null; };
  const two = g.h >= 54; let t = n, f = fit(n, 600, [12.5, 11.75, 11]);
  if (!f) { t = n.split(" ").slice(-1)[0]; f = `600 12.5px ${SANS}`; }
  dmText(t, x, y + 14, f, TH.ink, a, 4);
  if (!two) return;
  const p = partyName(d.hold.ab, d.hold.pn), pf = fit(p, 400, [11.5, 10.75]) || `400 10.25px ${SANS}`;
  dmText(p, x, y + 27, pf, TH.ink2, a, 4);
}
// a council's surnames under its dots, Tasmania's by the division too (a member stands for the one)
function dmSurnames(sm, pos, a) {
  const say = (of, weight, sizes, dy, col) => { const f = dmOneSize(sm, pos, of, weight, sizes); for (const [i, p] of pos) dmText(of(sm.divs[i]), p.x, p.y + p.r + dy, f, col, a, 4); };
  if (sm.yearly) say((d) => d.sen.rg, 600, [12.5, 12, 11.5, 11, 10.5, 10, 9.5], 13, TH.ink);
  say((d) => dmSur(d.n), sm.yearly ? 400 : 500, [12, 11.5, 11, 10.5, 10, 9.5], sm.yearly ? 26 : 13, sm.yearly ? TH.ink2 : TH.ink);
}
// one size for the names of a whole map: the largest of these at which no two in a line meet and none runs off the side
function dmOneSize(sm, pos, of, weight, sizes) {
  const lines = new Map(); let f = "";
  for (const [i, p] of pos) { const k = Math.round(p.y); if (!lines.has(k)) lines.set(k, []); lines.get(k).push([p.x, of(sm.divs[i])]); }
  for (const l of lines.values()) l.sort((a, b) => a[0] - b[0]);
  for (const z of sizes) {
    ctx.font = f = `${weight} ${z}px ${SANS}`;
    if ([...lines.values()].every((l) => { let end = 0; return l.every(([x, t]) => { const h = ctx.measureText(t).width / 2, ok = x - h >= end + 5; end = x + h; return ok; }) && end < Wpx - 4; })) break;
  }
  return f;
}
/* what's under the pointer: a senator, or a state's block or its land. A finger on the whole country
   opens the state, whose senators then stand apart enough to choose between */
function dmSenHit(px, py, touch) {
  if (!dmHits || !SENM) return null;
  const open = SENM.lc || S.ssel.level !== "aus";
  for (const h of dmHits) if (h.box && px >= h.box[0] && px <= h.box[2] && py >= h.box[1] && py <= h.box[3]) return { kind: "sen", i: h.i };
  if (!open) {
    if (!touch) { let best = null, bd = 1e9; for (const h of dmHits) if (h.i != null) { const dd = Math.hypot(px - h.x, py - h.y); if (dd < h.r + 2 && dd < bd) { bd = dd; best = h; } } if (best) return { kind: "sen", i: best.i }; }
    for (const h of dmHits) if (h.block && px >= h.block[0] && px <= h.block[2] && py >= h.block[1] && py <= h.block[3]) return { kind: "sst", st: h.st };
  }
  if (SENM.lc) return null;
  const m = M(), st = dmStateAt(m, px, py);
  return st && !(open && st === S.ssel.st) ? { kind: "sst", st } : null;
}
// the seat, and the state, under a point of the map
function dmDivAt(m, px, py) {
  const g = geoOf(m); if (!g || !g.paths) return null;
  const x = (px - T.x) / T.k, y = (py - T.y) / T.k;
  for (let i = 0; i < m.divs.length; i++) { const q = g.bb[i]; if (q && x >= q[0][0] && x <= q[1][0] && y >= q[0][1] && y <= q[1][1] && hitCtx.isPointInPath(g.paths[i], x, y)) return i; }
  return null;
}
function dmStateAt(m, px, py) { const i = dmDivAt(m, px, py); return i == null ? null : m.divs[i].st; }
const dmStateTip = (st) => `<div class="tn">${STATE_TITLE[st]}<span>${SENM.divs.filter((d) => d.st === st).length} senators</span></div><div class="ts">${esc(dmSenWords(SENM, st))}</div>`;
