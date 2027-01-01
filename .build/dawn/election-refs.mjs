/* the polls page's reference rows: on a past term, the federal election that closed it, pinned above
   the term's polls in the Primary and 2PP facets, and on any term the one that opened it, below its oldest poll
   (openingRefs). A term is keyed by the year it opened (the cycle menu's value); its label is the year of the
   election that closed it, and that election is the row.

   Figures come from the site's own election records only: the term's Election row in the past-cycle
   source (the same rows the page reads its polls from, with the AEC link where the record has one).
   One rule for the small parties (owner, 1 Jan 2027): a party with a column in the term's polls has its own
   figure in that term's count, whatever its size, so Others means the same in both. Its share is split out of
   Others from data/primary-history.json or, where that chart's 4% fold or 1972 start leaves it out, from
   data/election-state-results.json. The opened row's tables are filled the same way. `folded` names any polled
   party that no record gives; test-election-ref-rows.mjs holds it empty. Nothing is typed here. The row is drawn by the page alone: it is never a poll, so no sort,
   filter, lean, house effect or trend reads it. */
const SMALL = ["grn", "onp", "dem", "dlp"];
const round1 = (v) => Math.round(v * 10) / 10;
/* the Seats view's result row: only in a term whose polls carry seat estimates (the MRPs of 2019–25), with the
   seats each party family won, in the families those estimates use (an independent is Others, as the MRPs count
   them; One Nation only where an estimate gave it a figure). The count is the map's AEC record. */
const seatsRef = (polls, won) => {
  const models = polls.filter((p) => p.seats?.p);
  if (!models.length || !won) return {};
  const keys = new Set(models.flatMap((p) => Object.keys(p.seats.p).map((k) => (["ind", "ca", "kap"].includes(k) ? "oth" : k))));
  const p = {};
  for (const k of ["lnp", "onp", "alp", "grn", "oth"]) if (keys.has(k)) p[k] = won[k] || 0;
  const rest = Object.entries(won).filter(([k]) => !(k in p)).reduce((a, [, n]) => a + n, 0);
  if (rest) p.oth = (p.oth || 0) + rest;
  return { seats: { p, total: Object.values(won).reduce((a, n) => a + n, 0) } };
};

/* who won, in words beside the row's heading (owner, 1 Jan 2027): the figures can't say, since five winners lost the
   two-party vote. Re-elected is a winner already governing on polling day; the Coalition of December 1975 had been
   sworn in a month earlier as a caretaker, so it was elected. The record and its sources: data/election-winners.json */
export const wonRef = (w) => (w ? { k: w.winner, how: (w.governing.party === w.winner && !w.governing.caretaker ? "re-elected" : "elected") + (w.minority ? " in minority" : "") } : null);

/* the small parties a term's table has columns for: the page makes one for a figure in any of the term's rows, the
   election study's and the quarterly releases' included (setOrder, template-polls.html) */
export const polledSmall = (src) => {
  const rows = [...(src.polls || []).filter((p) => p.firm !== "Election"), ...[...(src.quarterlies || []), ...(src.issues || [])].map((r) => r.p || {})];
  return SMALL.filter((k) => rows.some((r) => r[k] != null));
};

/* one election's row, for the table of one term: `close` is its year, `e` its Election row in the record, `src` the polls
   it sits with, which say what small parties get a figure of their own and whether Seats has any to show */
function electionRow(close, e, src, [, , primaryHistory, turnout, tppHistory, stateResults, elections, seatsWon, winners, places]) {
  const ph = primaryHistory?.fed, phAt = (k, year) => {
    const i = ph?.years?.indexOf(year);
    const v = i >= 0 ? ph[k]?.[i] : null;
    return typeof v === "number" ? v : null;
  };
  const share = (v) => (typeof v === "number" && v > 0 ? v : null);   // a 0 is a party not yet standing
  const p = { alp: share(e.alp), lnp: share(e.lnp), grn: share(e.grn), onp: share(e.onp), oth: share(e.oth) };
  const polled = polledSmall(src), folded = [];
  const l = ledger(ph, tppHistory?.fed, close, stateResults, polled);
  let rest = p.oth;   // Others is rounded once, after every share has left it
  for (const k of SMALL) {
    if (p[k] != null) continue;
    const v = phAt(k, close) ?? (polled.includes(k) ? share(smallShares(stateResults, close, "house", "Aust")?.[k]) : null) ?? share(elections?.["e" + close]?.[k]);
    if (v != null && rest != null && rest - v > 0) { p[k] = round1(v); rest -= v; p.oth = round1(rest); }
    else if (polled.includes(k)) folded.push(k);
  }
  if (l?.house) {
    const nat = l.house[0];
    for (const k of SMALL) if (nat.p[k] == null && p[k] != null) nat.p[k] = p[k];
    nat.rest = restOf(nat.p);
  }
  return {
    date: e.date, year: close, p, folded,
    tpp: e.tpp_alp ?? null,
    won: wonRef(winners?.elections?.[String(close)]),
    /* the House's informal share, voting population and turnout (data/election-turnout.json); absent, not guessed */
    ...(() => { const t = turnout?.elections?.[String(close)]; return t ? { informal: t.informal ?? null, turnout: t.turnout ?? null } : {}; })(),
    votes: turnout?.votingPopulation?.[String(close)] ?? null,
    ...(l ? { ledger: l } : {}),
    /* first preferences by seat type, for the row under Demographics > Place (data/place-results.json) */
    ...(places?.elections?.[String(close)] ? { place: places.elections[String(close)] } : {}),
    url: /^https:\/\/results\.aec\.gov\.au\//.test(e.url || "") ? e.url : null,
    ...seatsRef((src.polls || []).filter((q) => q.firm !== "Election"), seatsWon?.(close)),
  };
}
const termYears = (cycles) => (cycles || []).map((c) => c.year).sort((a, b) => a - b);
/* the election that closed the term opened in `open`, never the one that opened it (2013 and 2016 carry both) */
const closingRow = (cycleSource, open, close) => {
  const e = (cycleSource?.[String(open)]?.polls || []).find((p) => p.firm === "Election" && String(p.date).slice(0, 4) === String(close));
  return e && e.alp != null && e.lnp != null ? e : null;
};

/* each past term's closing election, keyed by the year the term opened.
   args: cycleSource, cycles, primaryHistory, turnout, tppHistory, stateResults, elections, seatsWon, winners, places */
export function electionRefs(...args) {
  const [cycleSource, cycles] = args, terms = termYears(cycles), out = {};
  for (let i = 0; i < terms.length - 1; i++) {
    const e = closingRow(cycleSource, terms[i], terms[i + 1]);
    if (e) out[terms[i]] = electionRow(terms[i + 1], e, cycleSource[String(terms[i])], args);
  }
  return out;
}

/* the election that opened each term, for the far end of its polls (owner, 1 Jan 2027). It is the row that closed the
   term before, `of`, and only what this term's own columns change is kept beside that: a party polled in one of the
   two terms alone is in Others in the other. This term's polls, which the past-cycle source does not hold, come as
   `current` ({ p, seats } each), and its entry is keyed "current", as the page keys it. The first term has none. */
export function openingRefs(current, refs, ...args) {
  const [cycleSource, cycles] = args, terms = termYears(cycles), out = {};
  for (let i = 1; i < terms.length; i++) {
    const last = i === terms.length - 1, src = last ? { polls: current.filter((q) => q.seats), issues: current } : cycleSource?.[String(terms[i])];
    const of = terms[i - 1], e = refs[of] && src && closingRow(cycleSource, of, terms[i]);
    if (!e) continue;
    /* a party this term's polls list and that election's record does not had not stood yet (the Democrats in 1975, One
       Nation in 1996): it is left out of the row, and never said to be inside Others */
    const row = { seats: null, ...electionRow(terms[i], e, src, args), folded: [] }, was = { seats: null, ...refs[of] };
    out[last ? "current" : terms[i]] = { of: String(of), ...Object.fromEntries(Object.entries(row).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was[k]))) };
  }
  return out;
}

/* the result row, opened: the same election's House primaries by state, the Senate's primaries (nationally
   and by state) and the two-party vote by state, only where a record holds them. From 2004 (two-party, 1996)
   they are the site's AEC-derived histories (data/primary-history.json, data/2pp-history.json); before that,
   data/election-state-results.json, from the Parliamentary Library's counts back to 1943. Where a history holds
   an election's national line and not its states, that line stands above the older file's states. The two are
   separate files because the histories also draw the preference-flows page. A party a view folds into Others
   (under 4% there) has no figure: the page shows it as "–" and leaves its share in Others. */
const STATES = ["nsw", "vic", "qld", "wa", "sa", "tas", "act", "nt"];
const SHORT = { nsw: "NSW", vic: "Vic", qld: "Qld", wa: "WA", sa: "SA", tas: "Tas", act: "ACT", nt: "NT" };
const PARTIES = ["alp", "lnp", ...SMALL];
/* one line's small parties at any size: the Parliamentary Library's to 2001, the AEC's from 2004 */
const smallShares = (stateResults, year, chamber, view) =>
  (stateResults?.elections?.[String(year)] ?? stateResults?.aec?.[String(year)])?.[chamber]?.views?.[view];
const restOf = (p) => Math.round((100 - Object.values(p).reduce((a, v) => a + v, 0)) * 100) / 100;
function shareRow(blk, year, lab) {
  const i = blk?.years?.indexOf(year);
  if (i == null || i < 0) return null;
  const p = {};
  for (const k of PARTIES) { const v = blk[k]?.[i]; if (typeof v === "number") p[k] = v; }
  if (p.alp == null || p.lnp == null) return null;
  return { lab, p, rest: restOf(p) };
}
function tppRow(blk, year, lab) {
  const i = blk?.years?.indexOf(year);
  const v = i >= 0 ? blk.alp?.[i] : null;
  return typeof v === "number" ? { lab, alp: v } : null;
}
/* one table's rows: the national line, then each state's, from the history or else from the older file */
function table(blk, year, pick, older, olderRow) {
  const nat = pick(blk, year, "Australia") || (older?.Aust != null ? olderRow(older.Aust, "Australia") : null);
  if (!nat) return null;
  const rows = [nat];
  let old = false;
  for (const st of STATES) {
    let r = pick(blk?.states?.[st], year, blk?.states?.[st]?.short || SHORT[st]);
    if (!r && older?.[SHORT[st]] != null) { r = olderRow(older[SHORT[st]], SHORT[st]); old = true; }
    if (r) rows.push(r);
  }
  return { rows, old };
}

/* what a reader needs beside each table */
const DOUBLE_DISSOLUTIONS = new Set([1951, 1974, 1975, 1983, 1987, 2016]);
const UNOPPOSED = { 1951: "Three", 1954: "Seven", 1955: "Ten" };
function houseNotes(year) {
  return [
    year === 1943 ? "L/NP is the United Australia Party, the Country Party and their state allies. Sources differ on which independents to count with the Country Party, so L/NP is lower here than in the result above" : "",
    year === 1955 ? "The DLP is the Anti-Communist Labor Party, as it was then called" : "",
    year === 1958 || year === 1961 ? "The DLP includes the Queensland Labor Party" : "",
    UNOPPOSED[year] ? `${UNOPPOSED[year]} seats had a single candidate, so no votes were cast in them` : "",
    year === 1980 || year === 1983 ? "WA’s breakaway National Party is in L/NP nationally and in Others in the WA line" : "",
    year <= 1963 ? "Australia leaves out the territories, whose members had no full vote in the House" : "",
  ];
}
function senateNotes(year) {
  return [
    year === 1949 ? "An enlarged Senate: 42 of its 60 senators were elected"
      : DOUBLE_DISSOLUTIONS.has(year) ? "A double dissolution: the whole Senate was elected"
      : "A half-Senate election" + (year >= 1975 ? ", with the territories’ senators" : ""),
    year < 1975 ? "The territories had no senators until 1975" : "",
    year === 1955 ? "The DLP is the Anti-Communist Labor Party, as it was then called" : "",
    year === 1958 || year === 1961 ? "The DLP includes the Queensland Labor Party" : "",
    year === 1980 || year === 1983 ? "WA’s breakaway National Party is in L/NP nationally and in Others in the WA line" : "",
    year === 2007 ? "ON includes Pauline Hanson’s own ticket, which ran apart from One Nation" : "",
    year === 2013 ? "WA’s 2013 Senate election was voided and held again in April 2014; these are the September 2013 figures" : "",
  ];
}
const notes = (list) => list.filter(Boolean).join(". ");

export function ledger(ph, tp, year, stateResults, polled = []) {
  const e = stateResults?.elections?.[String(year)], shares = (p, lab) => ({ lab, p: { ...p }, rest: restOf(p) });   // a copy: an election can be a row in two terms
  const house = table(ph, year, shareRow, e?.house?.views, shares), sen = table(ph?.sen, year, shareRow, e?.senate?.views, shares),
    tpp = table(tp, year, tppRow, e?.tpp?.alp, (alp, lab) => ({ lab, alp }));
  /* a polled party is a column here too, where a dash says it did not stand: a line that the 4% fold took it from gets it back */
  for (const [chamber, t] of [["house", house], ["senate", sen]]) for (const r of t?.rows || []) {
    const small = smallShares(stateResults, year, chamber, r.lab === "Australia" ? "Aust" : r.lab);
    for (const k of polled) if (r.p[k] == null && small?.[k] != null) r.p[k] = small[k];
    r.rest = restOf(r.p);
  }
  const out = {}, note = {}, named = {};
  if (house && house.rows.length > 1) {   // the national line alone repeats the row itself
    out.house = house.rows; note.house = notes(houseNotes(year));
    if (e?.house?.others) named.house = e.house.others;
  }
  if (sen) { out.sen = sen.rows; note.sen = notes(senateNotes(year)); if (e?.senate?.others) named.sen = e.senate.others; }
  if (tpp && tpp.rows.length > 1) {
    const labs = new Set(tpp.rows.map((r) => r.lab)), none = [!labs.has("ACT") && "ACT", !labs.has("NT") && "NT"].filter(Boolean);
    out.tpp = tpp.rows;
    note.tpp = notes([tpp.old && e.tpp.estimate ? "Estimates: preferences were not all counted until 1983" : "",
      none.length ? `No figure for the ${none.join(" or the ")}` : ""]);
  }
  if (!Object.keys(out).length) return null;
  for (const k of Object.keys(note)) if (!note[k]) delete note[k];
  if (Object.keys(note).length) out.note = note;
  if (Object.keys(named).length) out.named = named;   // parties inside Others with 4% or more somewhere
  const missing = notes([!out.sen && "There was no general Senate election with this one", !out.tpp && "No two-party figures by state were found for this election"]);
  if (missing) out.missing = missing;
  if (house?.old || sen?.old || tpp?.old) out.src = { url: stateResults.source.url, tppAec: !!out.tpp && !tpp.old };
  return out;
}
