/* =============================== the Dawn card: its words ===============================
   The engine writes most headings (areaHedDek, seatHedDek, boothHedDek in app-4-story.js). Here are
   the ones the Dawn card says its own way, the sources under the figures, and what the page does
   with a reading an election can't show. Nothing here runs on /map/. */

/* ----- a reading the election can't show -----
   Nobody stood for One Nation in 1993, no Victorian count records where preferences went, and some
   elections have no swing. The page shows the nearest reading it can, keeps what was asked for, and
   goes back to it at the next election that has it */
const dmWish = {};
function dmKeep(key, ok, others) {
  const w = dmWish[key];
  if (w && S[key] === w.to && ok(w.want)) { S[key] = w.want; delete dmWish[key]; return; }
  if (w && S[key] !== w.to) delete dmWish[key]; // (the reader has chosen since)
  if (ok(S[key])) return;
  const at = others.findIndex(ok); if (at < 0) return;
  const to = others[at];
  dmWish[key] = { want: dmWish[key] ? dmWish[key].want : S[key], to };
  S[key] = to;
}
const dmStood = (m, f) => m.divs.some((d) => d.fp[f] > 0);
// a party's change since the last election, on file for most of the seats it stood in
function dmHasChange(m, f) {
  if (newThere(m, "AUS", f)) return false;
  let has = 0, stood = 0;
  for (const d of m.divs) if (d.fp[f] > 0) { stood++; if (fpChange(m, d, f) != null) has++; }
  return has > 0 && has * 2 >= stood;
}
const dmHasSwing = (m) => m.divs.some((d) => d.tppSw != null);
// is this census measure in this election's own menu?
function dmHasIndex(m, k) {
  if (IX.includes(k)) return !m.hasIx || m.hasIx[k] !== false;
  const own = { [LENS_REL]: m.relKeys, [LENS_TEN]: m.tenKeys, [LENS_ANC]: m.ancKeys, [LENS_OCC]: m.occKeys, [LENS_IND]: m.indKeys, [LENS_MAR]: m.marKeys };
  return k in own ? !!(own[k] && own[k].length) : dmFor(m).includes(k) || (k === "fborn" && (!m.hasLane || m.hasLane.fborn !== false));
}
function dmFit(m) {
  if (!m || !m.divs) return;
  dmKeep("party", (f) => dmStood(m, f), ["alp", "lnp"]);
  dmKeep("index", (k) => dmHasIndex(m, k), ["irsad", "irsd"]);
  // (and the measure's own menu: a census that didn't ask, or wasn't published that way)
  const lane = (k) => !m.hasLane || m.hasLane[k] !== false;
  dmKeep("ageMode", (k) => ageViews(m).includes(k), ageViews(m));
  dmKeep("eduMode", lane, EDU_MODES);
  dmKeep("famMode", lane, FAMC_MODES);
  dmKeep("immMode", (k) => (k === "anc" ? !!(m.ancKeys && m.ancKeys.length) : lane(k)), IMM_MODES);
  dmKeep("cob", (k) => k == null || (m.cobKeys || []).includes(k), [null]);
  for (const [key, ks] of [["rel", m.relKeys], ["ten", m.tenKeys], ["anc", m.ancKeys], ["occ", m.occKeys], ["ind", m.indKeys], ["mar", m.marKeys]]) if (ks && ks.length) dmKeep(key, (k) => ks.includes(k), ks);
  dmKeep("vs", (v) => v !== "onp" || hasVsOnp(m), ["lnp"]);
  if (S.lens === "senpref") { dmKeep("spPair", (k) => dmRanked(m, k), ["AC", "AO", "CO"]); dmKeep("spFrom", (f) => SP_DONORS[S.spPair].includes(f), SP_DONORS[S.spPair]); }
  if (S.lens === "flow") dmKeep("from", (f) => dmDonor(m, f), ["grn", "onp", "lnp", "ind", "oth"]);
  dmKeep("tppMode", (v) => v !== "swing" || dmHasSwing(m), ["share"]);
  dmKeep("fpMode", (v) => v !== "change" || dmHasChange(m, S.party), ["share"]);
}
// did both of these parties stand for the upper house in some state?
function dmRanked(m, k) {
  const a = (spOf(m) || {}).absent; if (!a) return true;
  return [...new Set(m.divs.map((d) => d.st))].some((st) => !a[st] || !SP_PAIRS[k].some((f) => a[st].includes(f)));
}
// were this party's preferences split between the final two somewhere?
const dmDonor = (m, f) => f !== S.vs && m.divs.some((d) => flowSeat(d) && d.flowAlp[f] != null);

/* ----- a census measure's name: whole, as the key heads it, and as the small print beside a heading has it ----- */
function dmIndex() {
  if (!isDemo()) return `${IX_ABBR[S.index]} decile`;
  return isRel() ? REL_NAME[S.rel] : isTen() ? TEN_NAME[S.ten] : isAnc() ? `${ANC_NAME[S.anc]} ancestry` : isOcc() ? OCC_NAME[S.occ] : isInd() ? IND_NAME[S.ind] : isMar() ? MAR_NAME[S.mar]
    : isInc() ? { med: "Median household income", lo: "Bottom household-income quarter", hiq: "Top household-income quarter" }[S.incMode]
    : isAge() ? AGE_NAME[S.ageMode] : isEdu() ? { uni: "University educated", y12: "Finished Year 12", y10less: "Finished school at Year 10 or earlier" }[S.eduMode] : isFam() ? FAMC_NAME[S.famMode]
    : isCob() ? `Born in ${COB_BORN[S.cob]}` : isImm() ? IMM_NAME[S.immMode] : DM_NAME[S.index];
}
const dmIndexLow = () => { const s = dmIndex(); return !isDemo() || isAnc() || (isRel() && S.rel !== "norel") || /^(?:Indigenous|English)\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1); };

/* ----- the election before ----- */
const dmYr = (y) => (y == null ? null : FRAME_YEAR[y] != null && !isNowY(y) ? FRAME_YEAR[y] : y);
// a swing's or a change's own starting point: a parliament "today" shows the last election's figures
const dmPrev = (m) => dmYr(isNowY(m.year) ? m.res && m.res.prev : prevYearOf(m.year) ?? (m.res && m.res.prev));

/* ----- by-elections -----
   The results files hold general elections alone, so between two of them a seat could change hands
   unseen: Dave Sharma "retained" the Wentworth that Kerryn Phelps had won in 2018. Here is who won each
   by-election: the federal ones as the AEC lists them (aec.gov.au/elections/supplementary_by_elections),
   the states' between the elections the map has. A year with a general election too takes .1 before it
   and .9 after. One since the last general election is in its "as it stands" file; it joins this list
   when the next election's results arrive */
const DM_BYES = {
fed: "Werriwa, 1994, ALP, Mark Latham; Bonython, 1994, ALP, Martyn Evans; Fremantle, 1994, ALP, Carmen Lawrence; Mackellar, 1994, LP, Bronwyn Bishop; Warringah, 1994, LP, Tony Abbott; Kooyong, 1994, LP, Petro Georgiou; Canberra, 1995, LP, Brendan Smyth; Wentworth, 1995, LP, Andrew Thomson; Blaxland, 1996.9, ALP, Michael Hatton; Lindsay, 1996.9, LP, Jackie Kelly; Fraser, 1997, ALP, Steve Dargavel; Holt, 1999, ALP, Anthony Byrne; Isaacs, 2000, ALP, Ann Corcoran; Ryan, 2001.1, ALP, Leonie Short; Aston, 2001.1, LP, Chris Pearce; Cunningham, 2002, GRN, Michael Organ; Werriwa, 2005, ALP, Chris Hayes; Gippsland, 2008, NP, Darren Chester; Lyne, 2008, IND, Robert Oakeshott; Mayo, 2008, LP, Jamie Briggs; Bradfield, 2009, LP, Paul Fletcher; Higgins, 2009, LP, Kelly O'Dwyer; Griffith, 2014, ALP, Terri Butler; Canning, 2015, LP, Andrew Hastie; North Sydney, 2015, LP, Trent Zimmerman; Bennelong, 2017, LP, John Alexander; New England, 2017, NP, Barnaby Joyce; Batman, 2018, ALP, Ged Kearney; Braddon, 2018, ALP, Justine Keay; Fremantle, 2018, ALP, Josh Wilson; Longman, 2018, ALP, Susan Lamb; Mayo, 2018, XEN, Rebekha Sharkie; Perth, 2018, ALP, Patrick Gorman; Wentworth, 2018, IND, Kerryn Phelps; Eden-Monaro, 2020, ALP, Kristy McBain; Groom, 2020, LNP, Garth Hamilton; Aston, 2023, ALP, Mary Doyle; Fadden, 2023, LNP, Cameron Caldwell; Dunkley, 2024, ALP, Jodie Belyea; Cook, 2024, LP, Simon Kennedy",
  nsw: "Canterbury, 2016, ALP, Sophie Cotsis; Orange, 2016, SFF, Philip Donato; Wollongong, 2016, ALP, Paul Scully; Gosford, 2017, ALP, Liesl Tesch; Manly, 2017, LIB, James Griffin; North Shore, 2017, LIB, Felicity Wilson; Blacktown, 2017, ALP, Stephen Bali; Cootamundra, 2017, NAT, Steph Cooke; Murray, 2017, NAT, Austin Evans; Wagga Wagga, 2018, IND, Joe McGirr; Upper Hunter, 2021, NAT, Dave Layzell; Bega, 2022, ALP, Michael Holland; Monaro, 2022, NAT, Nichole Overall; Strathfield, 2022, ALP, Jason Yat-Sen Li; Willoughby, 2022, LIB, Tim James",
  vic: "Gippsland South, 2015, NAT, Danny O'Brien; Polwarth, 2015, LIB, Richard Riordan; South-West Coast, 2015, LIB, Roma Britnell; Northcote, 2017, GRN, Lidia Thorpe; Warrandyte, 2023, LIB, Nicole Werner; Mulgrave, 2023, ALP, Eden Foster; Prahran, 2025, LIB, Rachel Westaway; Werribee, 2025, ALP, John Lister; Nepean, 2026.1, LIB, Anthony Marsh",
  qld: "Toowoomba South, 2016, LNP, David Janetzki; Bundamba, 2020.1, ALP, Lance McCallum; Currumbin, 2020.1, LNP, Laura Gerber; Stretton, 2021, ALP, James Martin; Callide, 2022, LNP, Bryson Head; Inala, 2024.1, ALP, Margie Nightingale; Ipswich West, 2024.1, LNP, Darren Zanow",
  sa: "Davenport, 2015, LIB, Sam Duluk; Cheltenham, 2019, ALP, Joe Szakacs; Enfield, 2019, ALP, Andrea Michaels; Bragg, 2022.9, LIB, Jack Batty; Dunstan, 2024, ALP, Cressida O'Hanlon; Black, 2024, ALP, Alex Dighton",
  wa: "Vasse, 2014, LIB, Libby Mettam; Cottesloe, 2018, LIB, David Honey; Darling Range, 2018, LIB, Alyssa Hayden; North West Central, 2022, NAT, Merome Beard; Rockingham, 2023, ALP, Magenta Marshall",
  nt: "Wanguri, 2013, ALP, Nicole Manison; Blain, 2014, CLP, Nathan Barrett; Casuarina, 2014, ALP, Lauren Moss; Johnston, 2020.1, ALP, Joel Bowden; Daly, 2021, ALP, Dheran Young; Fannie Bay, 2022, ALP, Brent Potter; Arafura, 2023, ALP, Manuel Brown"
};
for (const j in DM_BYES) DM_BYES[j] = DM_BYES[j].split("; ").map((r) => { const [seat, t, ab, n] = r.split(", "); return { seat, t: +t, ab, n }; });
const dmByes = (m, d) => (DM_BYES[STATE_YEARS.has(m.year) ? YEAR_JUR[m.year] : "fed"] || []).filter((b) => b.seat === d.n);
// one person, though a middle name comes and goes between the files
const dmPerson = (n) => { const w = n.replace(/’/g, "'").split(" "); return `${w[0]} ${w[w.length - 1]}`; };
// how a seat came to its winner: from its last holder, by-elections included
function dmChange(m, d) {
  const c = d.change, y0 = dmYr(prevFor(m, d)), y1 = dmYr(NOW_OF[m.year] ?? m.year);
  const b = y0 == null || !c ? null : dmByes(m, d).filter((r) => r.t > y0 + 0.5 && r.t < y1 + 0.5).pop();
  const p = b ? [Math.floor(b.t), null, b.ab, b.n] : c && c.prev;
  if (!p) return c;
  if (dmPerson(p[3]) === dmPerson(d.win.n)) return { kind: "re", from: p[2] };
  return { kind: FAM(p[2]) === d.win.fam && d.win.fam !== "ind" ? "held" : "gain", prev: p };
}
// whom it was won from: the party, or an independent who stood again, by name
function dmWonFrom(d, p) {
  const f = FAM(p[2]);
  if (f === d.win.fam) return ds(p[3]);
  return f === "ind" && d.c.some((c) => c.fam === f && c.n.split(" ").pop() === p[3].split(" ").pop()) ? `the independent ${ds(p[3])}` : ds(theParty(p[2]));
}

/* today's parliament sits beside the last election's votes, and "One Nation won 6.4%" could pass for
   what it has now: the heading gives the year */
function dmDated(m, h, d) {
  if (!isNowY(m.year) || !["tpp", "fp", "flow", "informal", "senate", "senpref"].includes(S.lens) || /\b(?:19|20)\d\d\b/.test(h.hed)) return h;
  if (d && d.by) return /%|didn’t stand/.test(h.hed) ? { ...h, hed: h.hed + byNote(d).replace(",", ""), dek: h.dek.replace(byNote(d), "").replace(/^At the by-election, /, "") } : h;
  return { ...h, hed: `${h.hed} in ${frameBaseY(m.year)}` };
}
// (whole numbers, as the lists have them, unless that would round a few ballots away)
const dmPc = (v) => (v > 99.95 || v < 0.05 || (v <= 99.5 && v >= 0.5) ? f0(v) : f1(v));

/* ----- a set of seats ----- */
function dmAreaWords(m, st, sc) {
  const h = areaHedDek(m, st), { A, idx, N } = sc, where = scopeWhere(m, st), ds2 = (x) => ds(m.divs[x.i].n);
  if (S.lens === "tpp" && axisNow(m) === "AC" && STATE_YEARS.has(m.year)) {
    /* a state's count comes down to these two in some of its seats, and only those are on file: their
       sum is no statewide figure, and last time's was over other seats */
    const has = idx.filter((i) => m.divs[i].tpp != null), base = isNowY(m.year) ? dmNowNote(m) : "";
    if (S.tppMode === "swing") {
      const xs = idx.map((i) => ({ i, v: m.divs[i].tppSw })).filter((x) => x.v != null).sort((a, b) => b.v - a.v);
      if (!xs.length) return h;
      const up = xs.filter((x) => x.v > 0).length, lab = up * 2 >= xs.length, n = lab ? up : xs.length - up, top = lab ? xs[0] : xs[xs.length - 1];
      return { hed: `The two-party vote swung to ${lab ? "Labor" : coalW()} in ${ofN(n, xs.length)} seats where it can be measured`, dek: `The biggest swing was ${pts(top.v)}, in ${ds2(top)}. The other ${N - xs.length === 1 ? "seat" : dmNum(N - xs.length)} didn’t come down to Labor and ${coalW()} both times.`, partial: true };
    }
    const lead = A.tpp >= 50;
    return { hed: `${lead ? "Labor" : coalW(1)} won ${f1(lead ? A.tpp : 100 - A.tpp)}% of the two-party vote in the ${dmNum(has.length)} seats that came down to Labor and ${coalW()}`, dek: [base, has.length < N ? `The other ${N - has.length === 1 ? "seat" : dmNum(N - has.length)} had someone else in the final two, so this isn’t ${isNT() ? "the whole Territory’s" : "a statewide"} figure.` : ""].filter(Boolean).join(" "), partial: has.length < N };
  }
  if (S.lens === "flow" && m.res.flBasis === "modelled") return dmEstimated(m, h, idx.filter((i) => flowSeat(m.divs[i])).length);
  if (S.lens === "seifa" && !isDemo() && isHareClark(m)) return dmHcIndex(m);
  if (S.lens === "seifa" && !isDemo() && N < 13) return dmTwoEnds(m, st, idx);
  // (Farrer's note is for the areas Farrer is in)
  if (S.lens === "tpp" && axisNow(m) === "AC" && m.year === "now") return { ...h, note: idx.includes(m.byName.get("Farrer")) ? "Farrer has no two-party count of its own: Labor didn’t stand at its 2026 by-election." : "" };
  if (S.lens === "senpref") {
    const r = spArea(m, idx); if (!r) return h;
    const per = idx.map((i) => ({ i, v: spDivValue(m, m.divs[i]) })).filter((x) => x.v != null).sort((p, q) => q.v - p.v), hi = per[0], lo = per[per.length - 1];
    const range = per.length > 1 && dmPc(hi.v) !== dmPc(lo.v) ? ` Seat by seat it ran from ${dmPc(lo.v)}% in ${ds2(lo)} to ${dmPc(hi.v)}% in ${ds2(hi)}.` : "";
    if (spGvtYear(m.year) != null) return { hed: dmTickets(r.share, where), dek: `${DM_TICKET}${range}` };
    return { hed: `${dmPc(r.share)}% of ${spWho()} ${dmUpperName(m.year)} voters ranked ${spA()} ahead of ${spB()}${where}`, dek: `This counts the ${dmPc(100 - r.nei)}% of their ballots that numbered either one.${range}` };
  }
  return h;
}
/* who won what. The country's heading gives both main sides, and a state election's gives the
   government's seats. A state's and a seat type's lead with whoever has the most. The line under any of
   them says who has the rest */
const dmNum = (n) => (n < 10 ? words(n) : int(n));
const dmHas = (who, verb) => (verb !== "holds" ? "won" : /(ndependents|Greens|Liberals|Nationals|Democrats|Farmers)$/.test(who) ? "hold" : "holds");
function dmHolders(m, idx, cnt) {
  const cross = Object.entries(crossGroups(m, idx)).map(([k, n]) => ({ who: k === "Independents" ? (n === 1 ? "an independent" : "independents") : crossFull(k), n, k }));
  return [{ who: "Labor", n: cnt.alp || 0, k: "alp" }, { who: coalW(), n: cnt.lnp || 0, k: "lnp" }, ...cross].filter((g) => g.n).sort((a, b) => b.n - a.n);
}
function dmRest(m, idx, gs, verb) {
  const main = gs.filter((g) => g.k === "alp" || g.k === "lnp"), cross = gs.filter((g) => !main.includes(g)), c = sum(cross.map((g) => g.n));
  const all = cross.length > 1 ? [...main, { who: "the crossbench", n: c }] : [...main, ...cross], say = (g, n) => `${g.who} ${dmHas(g.who, verb)} ${n}`;
  if (!all.length) return "";
  if (all.length === 1 && cross.length < 2) return `${cap(say(all[0], `the other ${all[0].n === 1 ? "seat" : dmNum(all[0].n)}`))}.`;
  return `${cap(listAnd(all.map((g) => say(g, dmNum(g.n)))))}${cross.length > 1 ? `: ${crossbenchWords(m, idx)}` : ""}.`;
}
function dmWon(m, st, cls, idx, cnt) {
  const verb = isNowY(m.year) ? "holds" : "won", gs = dmHolders(m, idx, cnt), N = idx.length, a = gs[0], b = gs[1];
  const type = cls ? `${CLS_LOWER[cls]} ` : "", whose = st === "AUS" ? "the " : `${STATE_POSS[st]} `, seats = `${type}seat${N === 1 ? "" : "s"}`;
  const set = (n) => (N === 1 ? `${whose}one ${seats}` : n < N ? `${dmNum(n)} of ${whose}${dmNum(N)} ${seats}` : N === 2 ? `both ${st === "AUS" ? "" : `of ${whose}`}${seats}` : st === "AUS" ? `all ${dmNum(N)} ${seats}` : `all ${dmNum(N)} of ${whose}${seats}`);
  // (two sides level at the top share the heading)
  if (b && b.n === a.n) return { hed: `${cap(a.who)} and ${b.who} each ${verb === "holds" ? "hold" : "won"} ${set(a.n)}`, dek: dmRest(m, idx, gs.slice(2), verb) };
  return { hed: `${cap(a.who)} ${dmHas(a.who, verb)} ${set(a.n)}`, dek: dmRest(m, idx, gs.slice(1), verb) };
}
// "rural seats", "seats in Queensland", "rural seats in New South Wales with the most residents aged 65 and over"
const dmSeatsIn = (m, st, which = "") => { const cls = clsFilter(m); return `${cls ? CLS_LOWER[cls] + " " : ""}seats${st === "AUS" ? "" : ` in ${STATE_NAME[st]}`}${which}`; };
// too few seats to speak of a fifth of them: the seat at each end
function dmTwoEnds(m, st, idx) {
  const ix = S.index, xs = idx.filter((i) => m.divs[i].seifa[ix] && m.divs[i].seifa[ix].v != null).map((i) => m.divs[i]).sort((a, b) => b.seifa[ix].v - a.seifa[ix].v), cls = clsFilter(m);
  const whose = st === "AUS" ? "the country’s" : STATE_POSS[st], type = cls ? CLS_LOWER[cls] + " " : "", w = DM_IXW[ix], [a, z] = [xs[0], xs[xs.length - 1]].map((d) => d && ds(d.n));
  const dek = `Ranked on the ABS’s ${IX_NAME[ix].toLowerCase()} index (${IX_ABBR[ix]}), ${seifaWhen(m)}.`;
  if (!xs.length) return { hed: `No ${IX_ABBR[ix]} score is on record here`, dek: "" };
  if (xs.length === 1) return { hed: `${a} scores ${int(Math.round(xs[0].seifa[ix].v))} on ${IX_NAME[ix].toLowerCase()}`, dek: `The average area scores 1,000 on the ABS’s index (${IX_ABBR[ix]}), ${seifaWhen(m)}.` };
  if (!w) return { hed: `${a} scores ${xs.length === 2 ? "higher" : "highest"} of ${whose} ${dmNum(xs.length)} ${type}seats on ${IX_NAME[ix].toLowerCase()}${xs.length === 2 ? "" : `, and ${z} lowest`}`, dek };
  if (xs.length === 2) return { hed: `${a} is the ${w[0].replace(/^most/, "more").replace(/^least/, "less")} of ${whose} two ${type}seats`, dek };
  return { hed: `${a} is ${whose} ${w[0]} ${type}seat, and ${z} its ${w[1].split(" ")[0]}`, dek };
}
// what an "as it stands" parliament's two-party figures are
const dmNowNote = (m) => ({ nswnow: "Kiama’s figure is from its 2025 by-election.", qldnow: "Stafford’s figure is from its 2026 by-election." }[m.year] || "");
// until 2013 a vote above the line took the order its party had lodged
const DM_TICKET = "Until 2013 a vote above the line followed the order its party had lodged, so this is the parties’ choice and not each voter’s.";
function dmTickets(v, where) {
  const w = cap(spWho());
  if (v > 99.95 || v < 0.05) return `${w} Senate tickets put ${v > 50 ? spA() : spB()} ahead of ${v > 50 ? spB() : spA()}${where || " everywhere"}`;
  return `${dmPc(v)}% of ${spWho()} Senate votes went to tickets that put ${spA()} ahead of ${spB()}${where}`;
}

// South Australia's and Queensland's: no count there says where each party's preferences went
function dmEstimated(m, h, n) {
  const e = flowErrOf(m, S.from), st = STATE_TITLE[stOfYear(m.year)];
  return { hed: h.hed.replace(/ modelled to go to Labor/, " are estimated to have gone to Labor"), dek: `${st} doesn’t publish where each party’s preferences went, so these are estimated from the elections that do${e ? `; ${e.seat ? `nine in ten of the estimates land within ${dmNum(Math.round(e.v))} points of a seat’s real count` : `they’re checked against real counts in total only, to within about ${dmNum(Math.round(e.v))} points`}` : ""}.${n ? ` This covers the ${n === 1 ? "one seat" : `${dmNum(n)} seats`} that finished Labor against ${vsW()}.` : ""}` };
}

/* ----- one seat ----- */
function dmSeatWords(m, d) {
  const h = seatHedDek(m, d);
  if (S.lens === "flow" && d.vs && d.vs !== S.vs) return { hed: `${ds(d.n)} finished Labor against ${d.vs === "onp" ? "One Nation" : coalW()}`, dek: "Its preferences were counted between those two." };
  if (S.lens === "flow" && m.res.flBasis === "modelled" && / modelled to go to Labor/.test(h.hed)) return dmEstimated(m, h, 0);
  if (S.lens === "seifa" && !isDemo() && isHareClark(m)) return dmHcIndexSeat(m, d);
  if (S.lens === "winner" && (d.by || (isNowY(m.year) && (d.hold.n !== d.win.n || d.hold.ab !== d.win.ab)))) {
    const seat = ds(d.n), ch = (m.changes || []).filter((c) => c.div === d.n), one = (c) => `${dmPlain(c.text)} on ${longDate(c.date)}`;
    const as = (c) => (c.fam === "ind" ? "as an independent" : `for ${ds(theParty(c.ab, c.pn))}`);
    if (d.by) {
      if (m.year === "now" && d.n === "Farrer") return h; // (its words are the user's own)
      const left = ch.filter((c) => c.kind !== "by-election").pop();
      return { hed: `${ds(d.win.n)} won ${seat} ${as(d.win)} at the ${monthYear(d.by.date)} by-election`, dek: left ? `${ds(one(left))}.` : "" };
    }
    // the member's own path since the election, a step at a time
    const steps = ch.filter((c) => c.who === d.hold.n).map((c) => one(c).replace(c.who + " ", ""));
    return { hed: h.hed, dek: `${listAnd([`Won ${seat} ${as(d.win)} in ${frameBaseY(m.year)}`, ...steps.map((t) => ds(t))])}.` };
  }
  if (S.lens === "tpp" && axisNow(m) === "AC" && d.tpp == null) {
    const nm = (c) => `${ds(c.n)} (${esc(partyName(c.ab, c.pn))})`, lab = d.c.some((c) => c.fam === "alp");
    return { hed: `${ds(d.n)} has no two-party count`, dek: `${lab ? "" : `Labor didn’t stand${d.by ? " at the by-election" : ""}. `}The final two were ${nm(d.win)} and ${nm(d.run)}${lab ? `, not Labor and ${coalW()}` : ""}.` };
  }
  if (S.lens === "senpref" && !d.by && spOf(m)) {
    const v = spDivValue(m, d), c = spCells(spOf(m).divs[d.n]), aus = spArea(m, m.areas.AUS.idx), across = aus ? `Across ${ausW()} it was ${dmPc(aus.share)}%.` : "";
    if (v == null || !c) return h;
    if (spGvtYear(m.year) != null) return { hed: dmTickets(v, ` in ${ds(d.n)}`), dek: `${across} ${DM_TICKET}`.trim() };
    return { hed: `${dmPc(v)}% of ${spWho()} ${dmUpperName(m.year)} voters in ${ds(d.n)} ranked ${spA()} ahead of ${spB()}`, dek: `This counts the ${int(c.x + c.y)} of their ballots that numbered either one. ${across}`.trim() };
  }
  if (S.lens === "seifa" && isDemo() && !incMed() && !ageMed() && !arrMed() && d.demo && demoShare(d) != null) { const w = censusWho(m, S.index); return { hed: `${f1(100 * demoShare(d))}% of ${popIn(w.pop, ` in ${ds(d.n)}`)} ${w.pred}`, dek: h.dek }; }
  return h;
}

/* ----- one polling place ----- */
function dmPlaceWords(m, j) {
  const h = boothHedDek(m, j), D = m.divs[m.booth.d[j]], raw = m.booth.raw;
  if (S.lens === "seifa" && isDemo() && (arrMed() || S.immMode === "arr10" || S.immMode === "engpoor") && isImm()) return { hed: "This is counted for whole seats, not polling places", dek: "" };
  if (S.lens === "seifa" && isDemo() && !m.ppl && !(raw.demo && raw.demo[j])) return { hed: m.pplBad ? "This place’s census figures didn’t load" : "Loading this place’s census figures…", dek: "" };
  if (S.lens === "seifa" && isDemo() && !incMed() && !ageMed()) {
    const v = demoBoothShare(raw, j, selPos(m)), dv = D.demo && demoShare(D), w = censusWho(m, S.index);
    return v == null ? h : { hed: `${f1(100 * v)}% of ${popIn(w.pop, " near here")} ${w.pred}`, dek: `${dv != null ? `In ${ds(D.n)} as a whole, ${f1(100 * dv)}%. ` : ""}${demoBoothCopy(m).note}` };
  }
  if (S.lens === "seifa" && !isDemo()) {
    // the average of the areas its voters live in (or the area it stands in), against the ABS's tenths of all the country's
    const voter = seifaBasis(m) === "voters", arr = voter ? raw.vdec[j] : raw.dec[j], v = arr ? arr[IX.indexOf(S.index)] : null, on = `On the ABS’s ${IX_NAME[S.index].toLowerCase()} index (${IX_ABBR[S.index]})`;
    if (!v) return { hed: `This polling place has no ${IX_ABBR[S.index]} score`, dek: "" };
    const [top, foot] = dmIxEnds(), low = v <= 5, end = low ? foot : top, n = low ? v : 11 - v, where = `the ${n === 1 ? end : ordw(n)} tenth of Australia’s areas${n === 1 ? "" : `, counted from the ${end}`}`;
    return voter ? { hed: `Voters here live, on average, in ${where}`, dek: `${on}.` } : { hed: `This is in ${where}`, dek: `${on}, by the census area the polling place stands in.` };
  }
  if (S.lens === "senpref" && spOf(m) && spBoothValue(m, j) != null) {
    const v = spBoothValue(m, j), dv = spDivValue(m, D), c = spCells(spOf(m).booths[m.booth.id[j]]);
    return { hed: spGvtYear(m.year) != null ? dmTickets(v, " here") : `${dmPc(v)}% of ${spWho()} ${dmUpperName(m.year)} voters here ranked ${spA()} ahead of ${spB()}`, dek: `This counts the ${int(c.x + c.y)} of their ballots that numbered either one.${dv != null ? ` In ${ds(D.n)} as a whole it was ${dmPc(dv)}%.` : ""}` };
  }
  return h;
}
// a seat's places the map can't show: the teams that travel, and the ones nobody has a location for
function dmUnplaced(m, i) {
  const b = m.booth, js = b.byDiv[i], off = js.filter((j) => b.raw.lat[j] == null), away = off.filter((j) => b.ty[j] >= 2 && b.ty[j] <= 4).length, lost = off.length - away;
  if (!off.length) return "";
  const is = (n) => (n === 1 ? "isn’t" : "aren’t");
  if (off.length === js.length) return "None is on the map: their locations aren’t on record.";
  return away && lost ? `${cap(words(off.length))} ${is(off.length)} on the map: ${away === 1 ? "a team that travels" : "the teams that travel"}, and ${lost === 1 ? "one place" : `${words(lost)} places`} with no location on record.`
    : away ? `${away === 1 ? "The team that travels isn’t" : `The ${words(away)} teams that travel aren’t`} on the map.` : `${cap(words(lost))} ${is(lost)} on the map, with no location on record.`;
}

/* ----- household income, in one sentence ----- */
function dmIncome(m, x) {
  const cut = m.incomeCuts && (m.incomeCuts.loCutWeekly != null || (m.demoInterp && m.incomeCuts.sides)), money = incEpoch(m).replace(/^ (in census-year dollars)$/, " ($1)"), hh = incHH(m);
  const med = x.medIncWeekly != null ? `the median household earns ${mny(x.medIncWeekly)} a week` : "";
  const ends = x.loinc == null && x.hiqinc == null ? "" : cut ? [x.loinc != null ? `${f0(100 * x.loinc)}% of ${hh ? "households earn" : "adults live in households earning"} ${incLoFrag(m)}` : "", x.hiqinc != null ? `${f0(100 * x.hiqinc)}% ${hh ? "earn" : "in households earning"} ${incHiQFrag(m)}` : ""].filter(Boolean).join(", ")
    : [x.loinc != null ? `${f0(100 * x.loinc)}% of adults are in the bottom quarter of household incomes` : "", x.hiqinc != null ? `${f0(100 * x.hiqinc)}% in the top quarter` : ""].filter(Boolean).join(", ");
  const t = [med, ends].filter(Boolean).join("; ");
  return t ? cap(t) + money : "";
}

/* ----- the notes under a card: what its figures stretch or leave out, then what the drawing does ----- */
// (each says only what the card above it hasn't)
function dmCaveat(m) {
  if (S.lens === "senate") return svYear(m.year) === 2004 && selDiv() != null ? "The AEC published no 2004 Senate counts by polling place." : "";
  if (S.lens !== "seifa" || !isDemo()) return "";
  if (isAnc()) return "People could name up to two ancestries, so the shares add to more than 100%.";
  if (isOcc()) return "The seven classes leave out technicians and service, clerical, and sales workers.";
  if (isMar()) return "This is registered marital status, so de facto couples aren’t counted as married.";
  if (isImm() && S.immMode === "noncit") return "This includes people who didn’t say whether they were citizens.";
  if (isAge() && /^a(0018|1824|1834)$/.test(S.ageMode)) return `The census counts ages 15 to 19 as one group, so ${S.ageMode === "a0018" ? "ages 15 to 18 are taken as four-fifths" : "ages 18 and 19 are taken as two-fifths"} of it.`;
  if (S.index === "hl") return selDiv() == null ? "" : "The ABS estimates homelessness for suburb-sized areas, so nearby polling places have similar figures.";
  // (Tuesday 10 August 2021)
  if (S.index === "pt" && demoFrom(m).includes(2021)) {
    const st = STATE_YEARS.has(m.year) ? stOfYear(m.year) : null, who = !st ? "Sydney and Melbourne were" : st === "NSW" ? "Sydney was" : st === "VIC" ? "Melbourne was" : "";
    return who ? `${who} in lockdown on census day in 2021, so fewer people travelled to work.` : "";
  }
  return "";
}
const dmRough = (v) => (v >= 999500 ? `${(v / 1e6).toFixed(1)} million` : roughly(v));
function dmDrawn(m) {
  if (S.view !== "map" || chartOn(m) || dmDotMap()) return "";
  const d = drawOf(m);
  if (d === "balloons") {
    if (STATE_YEARS.has(m.year)) return "The balloons leave out votes that weren’t cast at a polling place, such as postal votes.";
    const u = m.standIn ? null : undrawnOf(m); if (!u) return "";
    const led = S.lens === "tpp" && S.tppMode !== "swing" && axisNow(m) === "AC" && !placesLackMemo(m) && u.lead != null && Math.abs(u.lead) >= 0.5;
    return `The balloons leave out ${dmRough(u.n)} postal and other votes${led ? `, which ${u.lead > 0 ? "Labor" : coalW(0)} led by ${dmRough(Math.abs(u.lead))}` : ""}.`;
  }
  if (d === "areas") { const v = areasVintage(m); return `The map colours the census’s own small areas, as counted in ${v}${m.demoInterp && m.demoInterp.nearestSide === v ? ", the nearer of the two censuses" : ""}. Blank ones are empty, or too small for the ABS to publish.`; }
  if (d !== "surface") return "";
  const on = surfaceCover(m);
  return `${on ? `The surface blends ${axisNow(m) !== "AC" ? "estimates for " : ""}${on.sites === 1 ? "one ordinary polling place" : `${dmNum(on.sites)} ordinary polling places`}, with ${dmPc(on.share)}% of formal votes. ` : ""}It leaves out early, mobile, and postal votes. It shows where votes were cast, not where voters live.`;
}

/* ----- where the figures come from ----- */
const DM_COMM = { NSW: "NSW Electoral Commission", VIC: "Victorian Electoral Commission", QLD: "Electoral Commission of Queensland", WA: "Western Australian Electoral Commission", SA: "Electoral Commission of South Australia", TAS: "Tasmanian Electoral Commission", ACT: "Elections ACT", NT: "Northern Territory Electoral Commission" };
const DM_SINCE = { now: "the 2025 election and the 2026 Farrer by-election; members’ changes of party from the parties and the Parliament", nswnow: "the 2023 election and the by-elections since", qldnow: "the 2024 election and the by-elections since", wanow: "the 2025 election and the 2026 Secret Harbour by-election" };
function dmFoot(m) {
  const j = stOfYear(m.year), who = j ? DM_COMM[j] : S.lens === "cls" ? "AEC results and seat types" : "AEC results";
  const bits = [`${j ? `${who} results` : who} for ${DM_SINCE[m.year] || `the ${dmYr(m.year)} election`}`];
  if (S.lens === "seifa") bits.push(isDemo() ? "ABS census" : "ABS census and SEIFA indexes");
  return `<p class="st-foot">${bits.join("; ")}.${dmSeatNote(m)}</p>`;
}
// in the chamber: why each member is where they are, and what the room was drawn from
const DM_PLAN_NOTE = { 2010: "It’s the earliest kept for that term, by when Peter Slipper, on the opposition benches here, was Speaker.", 2019: "It’s the earliest kept for that term.", sa22: "It’s the only one kept for that term, by when Leon Bignell, beside the chair here, was Speaker.", "tas25-lc": "Clare Glade-Wright won Huon in May 2026; Dean Harriss, its member before, is in her place here." };
function dmPlanOf(m) { return `${{ nt: "Assembly", act: "Assembly", fed: m.house === "senate" ? "Senate" : "House" }[jurOf(m.year)] || "Parliament"}’s seating plan of ${m.seating.plan}`; }
function dmSeatNote(m) {
  if (S.view !== "chamber") return "";
  const r = dmRoomOf(m), up = m.house === "senate", chair = up ? "President" : "Speaker", plan = seatMode(m) === "plan";
  const by = up ? (S.senLens === "term" ? "who is up next" : "") : { tpp: S.tppMode === "swing" ? "swing" : "two-party vote", fp: "primary vote", flow: "preference flow", informal: "informal vote", cls: "seat type", seifa: "the census figure" }[S.lens] || "";
  const all = up && !m.lc ? "Senators" : "Members";
  const who = plan ? `${all} are where the ${dmPlanOf(m)} puts them.${((t) => (t ? ` ${t}` : ""))(DM_PLAN_NOTE[up ? m.year + "-lc" : m.year])}`
    : by ? `Each side is in order of ${by}, from the ${chair}’s end.` : `${m.seating ? all : `Without a seating plan for this ${up ? (m.lc ? "council" : "Senate") : "parliament"}, ${all.toLowerCase()}`} are sorted by party, each side from the ${chair}’s end.`;
  return ` ${who}${r ? ` The room is drawn from ${r.d.from}.` : ""}`;
}
