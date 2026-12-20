/* the polls page's reference row: on a past term, the federal election that closed it, pinned above
   the term's polls in the Primary and 2PP facets. A term is keyed by the year it opened (the cycle
   menu's value); its label is the year of the election that closed it, and that election is the row.

   Figures come from the site's own election records only: the term's Election row in the past-cycle
   source (the same rows the page reads its polls from, with the AEC link where the record has one).
   Those rows fold the Democrats and the DLP, and any party under a few per cent, into Others. Where the
   term's polls carry a column for such a party, data/primary-history.json (generated from the AEC's counts) splits it out when it
   records that party's share for that election; where it does not (a share under its 4% fold, or an
   election before 1972), the column stays empty and the row says Others includes it. Nothing is
   typed here. The row is drawn by the page alone: it is never a poll, so no sort, filter, lean, house
   effect or trend reads it. */
const round1 = (v) => Math.round(v * 10) / 10;

export function electionRefs(cycleSource, cycles, primaryHistory, turnout, tppHistory) {
  const terms = (cycles || []).map((c) => c.year).sort((a, b) => a - b), out = {};
  const ph = primaryHistory?.fed, phAt = (k, year) => {
    const i = ph?.years?.indexOf(year);
    const v = i >= 0 ? ph[k]?.[i] : null;
    return typeof v === "number" ? v : null;
  };
  for (let i = 0; i < terms.length - 1; i++) {
    const open = terms[i], close = terms[i + 1], src = cycleSource?.[String(open)];
    if (!src) continue;
    const polls = (src.polls || []).filter((p) => p.firm !== "Election");
    /* the closing election, never the one that opened the term (2013 and 2016 carry both) */
    const e = (src.polls || []).find((p) => p.firm === "Election" && String(p.date).slice(0, 4) === String(close));
    if (!e || e.alp == null || e.lnp == null) continue;
    const share = (v) => (typeof v === "number" && v > 0 ? v : null);   // a 0 is a party not yet standing
    const p = { alp: share(e.alp), lnp: share(e.lnp), grn: share(e.grn), onp: share(e.onp), oth: share(e.oth) };
    const folded = [];
    for (const k of ["grn", "onp", "dem", "dlp"]) {
      if (p[k] != null || !polls.some((r) => r[k] != null)) continue;
      if (share(e[k]) != null) { p[k] = e[k]; continue; }   // a record that already splits it out
      const v = phAt(k, close);
      if (v != null && p.oth != null && p.oth - v > 0) { p[k] = round1(v); p.oth = round1(p.oth - p[k]); }
      else folded.push(k);
    }
    out[open] = {
      date: e.date, year: close, p, folded,
      tpp: e.tpp_alp ?? null,
      /* the House's informal share and turnout (data/election-turnout.json, the AEC's figures); absent, not guessed */
      ...(() => { const t = turnout?.elections?.[String(close)]; return t ? { informal: t.informal ?? null, turnout: t.turnout ?? null } : {}; })(),
      ...(() => { const l = ledger(primaryHistory?.fed, tppHistory?.fed, close); return l ? { ledger: l } : {}; })(),
      url: /^https:\/\/results\.aec\.gov\.au\//.test(e.url || "") ? e.url : null,
    };
  }
  return out;
}

/* the result row, opened: the same election's House primaries by state, the Senate's primaries (nationally
   and by state) and the two-party vote by state, each from the site's AEC-derived histories
   (data/primary-history.json, data/2pp-history.json) and only where they hold that election (state
   primaries from 2004, Senate nationally from 1974, state 2PP from 1996). A party a view folds into Others
   (under 4% there) has no figure: the page shows it as "–" and leaves its share in Others. */
const STATES = ["nsw", "vic", "qld", "wa", "sa", "tas", "act", "nt"];
const PARTIES = ["alp", "lnp", "grn", "onp", "dem", "dlp"];
function shareRow(blk, year, lab) {
  const i = blk?.years?.indexOf(year);
  if (i == null || i < 0) return null;
  const p = {};
  let named = 0;
  for (const k of PARTIES) { const v = blk[k]?.[i]; if (typeof v === "number") { p[k] = v; named += v; } }
  if (p.alp == null || p.lnp == null) return null;
  return { lab, p, rest: Math.round((100 - named) * 100) / 100 };
}
function table(blk, year, pick) {
  const nat = pick(blk, year, "Australia");
  if (!nat) return null;
  const rows = [nat];
  for (const st of STATES) { const r = pick(blk.states?.[st], year, blk.states?.[st]?.short || st.toUpperCase()); if (r) rows.push(r); }
  return rows;
}
function tppRow(blk, year, lab) {
  const i = blk?.years?.indexOf(year);
  const v = i >= 0 ? blk.alp?.[i] : null;
  return typeof v === "number" ? { lab, alp: v } : null;
}
export function ledger(ph, tp, year) {
  const house = ph ? table(ph, year, shareRow) : null, sen = ph?.sen ? table(ph.sen, year, shareRow) : null,
    tpp = tp ? table(tp, year, tppRow) : null;
  const out = {};
  if (house && house.length > 1) out.house = house;   // the national line alone repeats the row itself
  if (sen) out.sen = sen;
  if (tpp && tpp.length > 1) out.tpp = tpp;
  return Object.keys(out).length ? out : null;
}
