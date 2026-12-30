/* flows.mjs – the ONE definition of the preference-flow constants, imported
   by validate.mjs (2PP inversion check) and gen-data.mjs (synthetic-2PP
   diagnostic), so the gate and the diagnostic can never drift apart.

   Measured from the AEC 2025 TPP flow download (Event 31496,
   HouseTppFlowByStateByPartyDownload-31496.txt) by .build/aec-tpp-flows.py —
   every formal ballot redistributed ALP v Coalition in all 150 seats (state
   rows summed, "First Preferences" aggregates skipped):
     grn 0.8819 (1,666,851 v 223,126)   onp→ALP 0.2550 (252,917 v 738,897)
     ind 0.6715 (756,196 v 369,855)     ind+oth lumped 0.5455 (1,268,209 v 1,056,696)

   Which cut: the AEC publishes one election's flows three ways — the TCP WEB
   table (HouseStateTcpFlow-31496-NAT.htm, 79.93/25.39; rows sum across ALL
   final-two destinations incl. IND/GRN/ON/KAP/CA), the TCP DOWNLOAD with
   destinations collapsed to majors (86.83/27.10/48.49 — the previously
   shipped set, parsed by .build/aec-flows.py), and this TPP cut. The TPP cut
   is what Roy Morgan's "2025 election" 2PP tracks (MAE 0.43 v 0.94 for the
   TCP-renorm set over 38 waves) and it won the flow-validate.mjs competition
   on 2026-08-29 (mean |house bias| 0.774 v 1.008), so it is now the shipped
   anchor. The full provenance table and the three-cuts explanation live in
   the project skill auto-skill-aec-preference-flow-constants; re-derive from
   the SAME cut so constants stay comparable across refreshes. */
/* The /model/ page sets One Nation voters' national Labor-v-Coalition level to FLOW.onp (seat-inputs
   prepInputs), as it sets the Coalition's Labor-v-One Nation level to FP_ON.lnp below. */
export const FLOW = Object.freeze({ grn: 0.8819, onp: 0.2550, oth: 0.5455 });


/* FP_ON – the Labor v One Nation table, as the share of each group's voters
   that reaches Labor, with its own ± range in FP_ON_BAND. No count of that
   final pairing has ever run nationally, so unlike FLOW this table is built,
   not counted. Revised 2026-10-11 from .315/.89/.53 (bands .025/.03/.03);
   the Coalition cell then to .30 the same day, towards Bonham's .29, and
   to .27 ± .04 on 2026-11-03;
   the working, with sources, is on /flows-explained/.

     Coalition .27 ± .04 (revised 2026-11-03 from .30 ± .03).
       Start: 2025 Senate ballots put One Nation ahead of Labor on 74.7% of
       Coalition ballots (75.5 without the ACT, where it ran no group;
       Bonham's above-the-line reading 75.6) - about 25 to Labor.
       House v Senate: every lower-house count of this pairing, read against
       the Senate ballots of the same places (backtest-states.mjs levelShift
       COAL|AO; seat-build.mjs): Hunter 2025 +0.24 logit (17.1 v 13.9),
       SA 2026 +0.02 (33.8 v 33.3 across the districts where Liberal
       preferences were distributed), Secret Harbour 2026 about +0.15 (the
       whole-seat 32.4 v 29.2 on the Senate ballots at the Secret Harbour and
       Golden Bay polling places), Queensland 2020 -0.13, 2017 -0.58. All
       five average about -0.06 (24 to Labor); the three since 2025 +0.14
       (28). The cards that put Labor above One Nation in seven city seats
       in 2025 are in no count and lean towards Labor.
       Bonham's 29 (71 to One Nation) is the same Senate base plus his own
       judgment of about four points for the House, so it is not a second
       measurement.
       What the old .30 rested on: SA's ~34 and Secret Harbour's high 60s
       read against their WHOLE states' Senate ballots (SA 70.6, WA 73.5 to
       One Nation) as if the House ran lower. SA's ~34 comes only from the
       districts where the Liberals ran third, which lean towards Labor: the
       Senate ballots there say 33.3 against 29 statewide. Matched place for
       place, the gap all but closes.
       Set at .27: the Senate's 25 plus the recent counts' lean and the city
       cards, a point short of Bonham. The band (23-31) takes in all five
       counts' average and the recent three's, Bonham and Hunter's reading.
       The /model/ page's Coalition level is solved to this cell (seat-inputs
       prepInputs), so the two cannot part again.
     Greens .91 ± .025. 88.2 reached Labor against the Coalition in 2025,
       and every like-for-like comparison has Greens voters favouring Labor
       more against One Nation: Senate ballots +4.6, Green's SA three-way
       tables (same ballots) +2.5, Secret Harbour's 90.0 against WA's 87.1.
     Others .55 ± .04. 54.5 reached Labor against the Coalition in 2025.
       Independents (48% of the pool) favour Labor more against One Nation,
       right-wing minor parties less; Bonham takes the two as cancelling
       (54.7). SA's independents (55.9) and the respondent splits (RedBridge
       57-70, Newspoll 62) sit higher. The widest band of the three.

   FP_ON_BAND is a range, not a sampling interval. gen-data stacks it
   linearly at each poll's primaries, and quotes the figure with that range
   and the polls' own sampling margin added in quadrature. */
export const FP_ON = Object.freeze({ lnp: 0.27, grn: 0.91, oth: 0.55 });
export const FP_ON_BAND = Object.freeze({ lnp: 0.04, grn: 0.025, oth: 0.04 });

/* Three-cornered contests — the term the formula below was missing.
   Points of national 2PP that leak from the Coalition to Labor in seats where
   BOTH Coalition partners run: one of them is excluded first and its
   preferences distribute, and most but not all of them stay inside the
   Coalition. The same AEC file the flows above come from counts it, in the
   two rows a Coalition-v-Labor formula otherwise has no use for:

     Liberal        11,176 ballots transferred — 12.47% to Labor (1,394)
     The Nationals  51,243 ballots transferred — 18.97% to Labor (9,723)
                                                 ────────────────
                                                 11,117 to Labor

   over a formal vote of 15,490,236 = 0.072 points. Kevin Bonham's aggregate
   carries the same term at 0.07, derived the same way.

   It has to be a CONSTANT and not a rate on any primary column: the leak
   depends on how many seats are three-cornered, which is a seat-level fact a
   national poll's primaries cannot carry. Re-derive it at the next election
   from that election's own LP/NP transfer rows — the number moves with the
   Nationals' seat footprint, not with the vote. */
export const FLOW_3CNR = 0.072;

/* The table FLOW is anchored to, in the words display copy should use – the
   flow-drift panel's note interpolates this so a re-anchor at a future
   election can never leave the page describing yesterday's table. */
export const FLOW_TABLE = "the AEC's 2025-election flow table (TPP cut)";

/* Implied ALP 2PP from a poll's primary columns: every formal minor-party
   vote ends with ALP or L·NP under full preferential voting, so one ALP-side
   constant per published bucket carries the whole redistribution. */
export const impliedAlp2pp = (p) => {
  if (p.alp == null) return null;
  const n0 = (v) => (v == null ? 0 : v);
  return p.alp
    + FLOW.grn * n0(p.grn)
    + FLOW.onp * n0(p.onp)
    + FLOW.oth * (n0(p.ind) + n0(p.oth))
    + FLOW_3CNR;
};
/* The same reading through another jurisdiction's table — /vic/ passes the
   2022 Victorian flows (.build/vic/to-main-schema.mjs) as `flow`, with its
   own three-cornered term. Same formula, so the two pages can never read
   primaries differently except by their constants. */
export const makeImpliedAlp2pp = (flow, threeCorner = 0) => (p) => {
  if (p.alp == null) return null;
  const n0 = (v) => (v == null ? 0 : v);
  return p.alp
    + flow.grn * n0(p.grn)
    + flow.onp * n0(p.onp)
    + flow.oth * (n0(p.ind) + n0(p.oth))
    + threeCorner;
};

/* FLOW_ERAS – the pre-1987 counterpart of FLOW. F2F Morgan Gallup waves of
   the 1943–87 era (the aeforecasts mirror import) publish NO 2PP – Morgan
   did not publish a national two-party figure then – so the rows carry an
   IMPLIED 2PP (tppEra key → constants), derived by last-election flows the
   way Kevin Bonham's Wonk Central piece
   (kevinbonham.blogspot.com/2015/09/wonk-central-track-record-of-last.html)
   applies them to modern polls:

   1. Each era reads a poll's primaries through the flow constants measured
      at the election that OPENED the cycle (LEF: constants of election E
      serve the polls of the E→E+1 cycle, never E's own).
   2. The constants were calibrated per election against that election's
      published national 2PP† (AEC/published: 1940 50.3, 1943 58.2, 1946 54.1, 1949
      49.0, 1951 49.3, 1954 50.7, 1955 45.8, 1958 45.9, 1961 50.5, 1963
      47.4, 1966 43.1, 1969 50.2, 1972 52.7, 1974 51.7, 1975 44.3, 1977
      45.4, 1980 49.6, 1983 53.23, 1984 51.77, 1987 50.83, ALP share)
      using national primaries from the pappubahry election-statistics
      dataset (the 1940–58 additions from the election articles' results
      tables, Psephos-derived, UAP/Country folded into the Coalition the
      way Liberal/Country already were): f_oth pinned at 0.45 (the stable
      solved value for the genuine minor/independent remainder in the
      DLP-era fit), the era's headline minor party (DLP to 1975, Democrats
      from 1977) solved per election, DLP pinned at 0.27 in the Democrat
      era (its vote was ≤1.4% and collapsing – the pooled DLP-era
      estimate). Before the DLP there is no headline minor to solve, so
      the 1940–1954 sets solve f_oth itself, the one free constant, so
      each set reproduces its own election exactly. The solved values
      swing (0.27 to 0.82) because "others" was 2–17% of the vote and a
      0.1-point rounding in the 2PP moves the flow by up to 0.05.
      † The AEC did no full distribution of preferences before 1984, so
        every pre-1984 figure here is an estimate (the 1949–1980 series is
        the Parliamentary Library's); the AEC lists none before 1949, and
        the 1940/1943/1946 figures are the published Mackerras estimates,
        which carry wider tolerance with them. The 1940 set's +4.08
        right-edge miss is documented rather than hidden in the usual
        average-error figures, and must never count as estimator error.
   3. Two structural breaks get explicit assumptions instead of a solved
      flow. The 1977 Democrat debut (Bonham's "completely obvious at the
      time" case): no prior Democrat flow exists, so the 1975 set carries
      dem=0.50. And the 1955 Labor split: solved against 1955 itself, the
      new Anti-Communist Labor/DLP flow comes out at 0.002 (all but every
      preference to the Coalition), a flow that put the 1957–58 waves,
      where the DLP polls 6–11%, 2–3 points too low for Labor. The 1955 set
      therefore carries the pooled DLP-era 0.27 (the Democrat-era pin);
      it misses 1955 itself by +1.38 but lands 1958 exactly.

   The bt field is the right-edge backtest (same convention as FLOW_LEF):
   the set's constants applied to the CLOSING election's actual primaries
   vs that election's official 2PP, in ALP points. Bonham's test of
   last-election flows starts in 1955 and reports an AVERAGE miss of about
   0.6 for 1955-80 (not a bound); that period's era misses are the ones
   that average0.6. The exceptions outside it include 1940's +4.08:
   the pre-1949 2PP endpoints are estimates and the others are 16–20%
   of the vote, so the solved constant is especially source-sensitive.
   The other two noted exceptions are 1943's
   others – a 12% independent vote plus splinter Labor – and 1951's 0.82
   overshooting 1954. The bt field records each miss as it stands; the
   cyclePollBases notes quote the relevant pre-1987 estimated-basis
   limitation to the reader instead of a single budget line. The implied
   figure is tagged per row with `tppEra` (the opening election year, i.e.
   the key below). A few of those rows hold the two-party figure their
   pollster printed instead: `tppPrinted` says where. Without it the row's
   tpp_alp is ours and is never shown as published (tppIsOurs). validate.mjs
   inverts era rows against THESE constants instead of the 2025 set. */
export const FLOW_ERAS = Object.freeze({
  1940: { oth: 0.6302, bt: 4.08 },
  1943: { oth: 0.4213, bt: -1.59 },
  1946: { oth: 0.6611, bt: -0.53 },
  1949: { oth: 0.8032, bt: -0.04 },
  1951: { oth: 0.8227, bt: 1.72 },
  1954: { oth: 0.2310, bt: -0.57 },
  1955: { dlp: 0.27, oth: 0.45, bt: 0 },
  1958: { dlp: 0.2698, oth: 0.45, bt: 0.33 },
  1961: { dlp: 0.2319, oth: 0.45, bt: 0.27 },
  1963: { dlp: 0.1952, oth: 0.45, bt: -0.47 },
  1966: { dlp: 0.2594, oth: 0.45, bt: -0.02 },
  1969: { dlp: 0.2633, oth: 0.45, bt: -0.07 },
  1972: { dlp: 0.2765, oth: 0.45, bt: -0.04 },
  1974: { dlp: 0.3032, oth: 0.45, bt: 0.2 },
  1975: { dlp: 0.1551, dem: 0.5, oth: 0.45, bt: -0.2 },
  1977: { dlp: 0.27, dem: 0.5033, oth: 0.45, bt: -0.35 },
  1980: { dlp: 0.27, dem: 0.5571, oth: 0.45, bt: -0.14 },
  1983: { dlp: 0.27, dem: 0.584, oth: 0.45, bt: -0.24 },
  1984: { dlp: 0.27, dem: 0.6287, oth: 0.45, bt: -0.29 },
});

/* Implied ALP 2PP from an ERA row's primaries. Era rows itemise the
   Democrats and DLP out of oth (dem/dlp row fields, OTH column stays raw),
   so each headline minor runs through its own calibrated flow. */
export const impliedEraAlp2pp = (era, p) => {
  if (p.alp == null) return null;
  const n0 = (v) => (v == null ? 0 : v);
  return p.alp
    + n0(era.dem) * n0(p.dem)
    + n0(era.dlp) * n0(p.dlp)
    + era.oth * n0(p.oth);
};
/* a two-party figure in the store that we worked out, not one its pollster published */
export const tppIsOurs = (p) => p.tppEra != null && !p.tppPrinted;

/* FLOW_LEF – one flow table per election from 1987 to 2022, so every past
   term's two-party line on Past cycles is read the way the current term's
   implied 2PP is: each poll's primaries through the flows counted at the
   election that OPENED the term (last-election flows – the only table an
   observer inside the term could have used, and the method Kevin Bonham's
   Wonk Central track record audits). The 2025 table is FLOW above; the
   1961–84 terms keep FLOW_ERAS. Derived by .build/aec-flow-history.py from
   the AEC's own counts, cached in .build/aec-flow-src/:
     2004–2022  AEC two-party-preferred flow by state by party – every formal
                ballot in every seat redistributed ALP v Coalition (the TPP
                cut FLOW ships for 2025).
     1996–2001  AEC official election statistics, "Two Candidate Preferred
                Preference Flow Result", division by division (tcp-<year>.json.gz,
                aec-tcp-history.py), classic seats only (final two Labor or
                Country Labor v a Coalition party: 142, 144 and 145 seats;
                Country Labor's nine 2001 seats were missing until
                2026-10-21) – counted flows over nine seats in ten, since no
                all-seat TPP cut exists.
     1987–1993  the AEC published no flow by party before 1996 (each seat's
                full distribution exists from 1984, so flows by party can
                be ESTIMATED - .build/estimate-state-flows.py's federal_hist
                - but the 1990-93 poll rows give one combined minor-party
                vote, so a single rate is all they can take). The table is
                the lumped minor-party flow the official result implies:
                (ALP 2PP − ALP primary) ÷ (100 − ALP − Coalition), exact for
                the opening election by construction.
   Buckets are the poll columns they are applied to: grn every Greens party,
   onp One Nation, oth every other non-major ballot (independents in). share
   is the election's own national primary for each bucket – the weights for
   a poll that folds a bucket into its oth column. anchor is what the table
   leaves between the election's own primaries and its official 2PP (the
   three-cornered leak in the TPP cut, like FLOW_3CNR; non-classic seats in
   the classic cut); added back so month 0 of every term is the count.
   Right-edge backtest – each table on the NEXT election's primaries against
   its official 2PP, ALP points (the test Bonham runs): 1990 +0.05,
   1993 +0.13, 1996 +0.77, 1998 +0.05, 2001 −0.14, 2004 +0.40, 2007 +0.02,
   2010 +0.31, 2013 −1.04, 2016 −0.23, 2019 +0.83, 2022 −0.97, 2025 −0.38;
   mean |error| 0.41. Every row is aec-flow-history.py's output, recorded in
   data/flow-lef.json and held to it by test-flow-lef.mjs (until 2026-10-21
   the 1987-93 rows still carried rates from the elections table's earlier
   one-decimal primaries, and until 2026-12-24 the 1987 row read Labor 45.76
   and the Coalition 45.90 for 45.83 and 46.08). These are NOT Bonham's
   figures: he applied
   party-by-party flows estimated from each seat's distribution, where the
   1987-93 tables here are one lumped rate (the site's 1990-93 poll rows
   carry no Democrats/Greens split to apply party flows to). Where both
   are known they agree in sign; 2013's size matches (1.0), 1990's does
   not (0.05 here, 1.1 his). */
export const FLOW_LEF = Object.freeze({
  1987: { minor: 0.6143, anchor: 0, bt: 0.05 },
  1990: { minor: 0.6117, anchor: 0, bt: 0.13 },
  1993: { minor: 0.5994, anchor: 0, bt: 0.77 },
  1996: { grn: 0.6710, oth: 0.5088, anchor: 0.213, bt: 0.05, share: { grn: 1.74, onp: 0.00, oth: 12.27 } },
  1998: { grn: 0.7328, onp: 0.4634, oth: 0.5523, anchor: -0.016, bt: -0.14, share: { grn: 2.14, onp: 8.43, oth: 9.82 } },
  2001: { grn: 0.7483, onp: 0.4413, oth: 0.5699, anchor: -0.032, bt: 0.40, share: { grn: 4.96, onp: 4.34, oth: 9.85 } },
  2004: { grn: 0.8079, onp: 0.4360, oth: 0.4429, anchor: 0.069, bt: 0.02, share: { grn: 7.19, onp: 1.19, oth: 7.28 } },
  2007: { grn: 0.7969, onp: 0.4700, oth: 0.4453, anchor: 0.111, bt: 0.31, share: { grn: 7.79, onp: 0.26, oth: 6.46 } },
  2010: { grn: 0.7884, onp: 0.4521, oth: 0.4162, anchor: 0.090, bt: -1.04, share: { grn: 11.76, onp: 0.22, oth: 6.42 } },
  2013: { grn: 0.8303, onp: 0.4490, oth: 0.4671, anchor: 0.144, bt: -0.23, share: { grn: 8.65, onp: 0.17, oth: 12.25 } },
  2016: { grn: 0.8194, onp: 0.4953, oth: 0.4922, anchor: 0.133, bt: 0.83, share: { grn: 10.23, onp: 1.29, oth: 11.70 } },
  2019: { grn: 0.8221, onp: 0.3478, oth: 0.4607, anchor: 0.099, bt: -0.97, share: { grn: 10.40, onp: 3.08, oth: 11.74 } },
  2022: { grn: 0.8566, onp: 0.3570, oth: 0.5002, anchor: 0.031, bt: -0.38, share: { grn: 12.25, onp: 4.96, oth: 14.50 } },
});

/* Implied ALP 2PP of a past poll row under its term's FLOW_LEF table.
   - A primary set that doesn't total 100 (±2) is rescaled to 100 first:
     every such set in the cycle history carries a declared basis
     (cyclePollBases – undecided left out without a rebase, or an era table
     whose minor columns overlap), and proportional rescaling is the one
     reading that privileges no column, as the undecided-inclusive 2PP pair
     is rebased elsewhere on the site.
   - A lumped table reads every non-major point at its one flow.
   - Otherwise each itemised column reads at its own flow; the oth column
     carries whatever the poll did not itemise, at the election's own
     share-weighted mix of those buckets; and a party the opening count
     never met (One Nation in the 1996 table) reads at that count's 'others'
     flow – what an observer inside the term would have had to assume. */
export const impliedLefAlp2pp = (t, p) => {
  if (!t || p.alp == null || p.lnp == null) return null;
  const COLS = ["alp", "lnp", "grn", "onp", "oth"];
  const sum = COLS.reduce((s, k) => s + (p[k] ?? 0), 0);
  const k = p.oth != null && Math.abs(sum - 100) > 2 ? 100 / sum : 1;
  const v = (c) => (p[c] == null ? null : p[c] * k);
  const alp = v("alp"), lnp = v("lnp");
  const anchor = t.anchor || 0;
  if (t.minor != null) return alp + t.minor * (100 - alp - lnp) + anchor;
  const grn = v("grn"), onp = v("onp");
  const oth = p.oth != null ? v("oth") : Math.max(0, 100 - alp - lnp - (grn ?? 0) - (onp ?? 0));
  const f = (b) => (t[b] != null && t.share[b] >= 0.05 ? t[b] : t.oth);
  const folded = ["oth", ...(grn == null ? ["grn"] : []), ...(onp == null ? ["onp"] : [])];
  const w = folded.reduce((s, b) => s + t.share[b], 0);
  const fOth = w ? folded.reduce((s, b) => s + f(b) * t.share[b], 0) / w : t.oth;
  return alp + (grn != null ? f("grn") * grn : 0) + (onp != null ? f("onp") * onp : 0) + fOth * oth + anchor;
};

/* FLOW_HISTORY – the federal flow-by-party DISPLAY series, every election
   1996–2025: the share of each bucket's ballots that ended with Labor at
   that election, in per cent, from the AEC's full preference-distribution
   tables by party (the classic cut 1996–2001, the TPP cut since 2004):
   FLOW_LEF's own cells (data/flow-lef.json, test-flow-lef.mjs), One Nation
   null below 1% of the primary vote. This is the
   series the Info glossary's flow chart and the /flows-explained/ in-article
   chart both draw; it is display history, NOT an estimator input (FLOW_LEF
   and FLOW are – changing them is an estimator change; changing this is
   copy). null = the bucket went immeasurable that election (One Nation
   barely contested, or a lumped table before 1996 – the display starts
   1996, where the itemised cut begins). */
export const FLOW_HISTORY = Object.freeze({
  years: [1996, 1998, 2001, 2004, 2007, 2010, 2013, 2016, 2019, 2022, 2025],
  grn: [67.1, 73.3, 74.8, 80.8, 79.7, 78.8, 83.0, 81.9, 82.2, 85.7, 88.2],
  onp: [null, 46.3, 44.1, 43.6, null, null, null, 49.5, 34.8, 35.7, 25.5],
  oth: [50.9, 55.2, 57.0, 44.3, 44.5, 41.6, 46.7, 49.2, 46.1, 50.0, 54.5],
});

/* FLOW_HISTORY_SENATE – the Senate's own display series, the four elections
   since group voting tickets were abolished (the GVT era ran party tickets,
   so no per-ballot CSVs exist before it and no flows can be computed). No
   official Senate flow table exists, so these are counted from the AEC's
   ballot-level formal-preferences zips by senate-atl/analyse_atl_flows.py
   and pinned to its counts (.build/aec-flow-src/senate-atl/counts.json,
   test-senate-atl-flows.mjs recomputes every figure from them). Above-the-
   line papers only: a figure is the share of the family's papers naming at
   least one major party that named Labor first; each *Nei array is the one
   the House series lacks – the share of the family's papers naming neither
   major ("named neither major", NOT "exhausted": many of those ballots went
   on to elect a crossbench senator). null = the family had no above-the-line
   tickets in that state that election (One Nation in the ACT all four, the
   NT until 2025). Display history, NOT an estimator input. */
export const FLOW_HISTORY_SENATE = Object.freeze({
  years: [2016, 2019, 2022, 2025],
  grn: [86.9, 86.3, 89.2, 91.0], grnNei: [15.3, 12.9, 10.3, 9.5],
  onp: [47.1, 32.9, 37.0, 19.9], onpNei: [46.6, 36.1, 44.8, 24.4],
  oth: [49.3, 43.5, 53.5, 50.6], othNei: [35.5, 35.7, 37.3, 30.7],
  states: Object.freeze({
    nsw: { label: "New South Wales",           short: "NSW",
           grn: [89.3, 88.6, 88.3, 90.2], grnNei: [16.1, 16.9, 10.6, 12.4],
           onp: [48.4, 36.2, 38.2, 18.0], onpNei: [46.3, 41.8, 47.5, 28.1],
           oth: [43.9, 45.1, 55.1, 43.1], othNei: [36.7, 40.3, 38.7, 35.6] },
    vic: { label: "Victoria",                  short: "Vic",
           grn: [88.6, 88.9, 92.1, 93.4], grnNei: [16.1, 12.4, 9.2, 8.4],
           onp: [49.8, 37.5, 36.6, 21.4], onpNei: [51.2, 41.0, 48.1, 23.0],
           oth: [55.3, 47.1, 54.9, 58.3], othNei: [39.0, 37.6, 39.8, 29.6] },
    qld: { label: "Queensland",                short: "Qld",
           grn: [87.6, 84.6, 87.2, 92.2], grnNei: [18.9, 14.0, 13.1, 10.4],
           onp: [46.2, 29.1, 35.5, 21.8], onpNei: [49.1, 35.1, 41.9, 26.3],
           oth: [49.5, 38.2, 49.7, 47.5], othNei: [41.9, 36.4, 42.1, 36.6] },
    wa:  { label: "Western Australia",         short: "WA",
           grn: [76.9, 79.6, 89.5, 86.9], grnNei: [11.8, 9.6, 9.5, 6.8],
           onp: [39.2, 27.9, 43.0, 17.5], onpNei: [35.5, 23.6, 46.6, 17.0],
           oth: [39.1, 34.4, 52.2, 44.7], othNei: [28.1, 26.0, 35.7, 25.3] },
    sa:  { label: "South Australia",           short: "SA",
           grn: [86.4, 84.2, 86.4, 88.8], grnNei: [12.8, 8.6, 8.8, 6.6],
           onp: [54.4, 40.3, 30.0, 18.9], onpNei: [41.7, 29.8, 38.1, 19.1],
           oth: [55.3, 45.5, 45.5, 44.7], othNei: [21.0, 24.3, 27.6, 22.5] },
    tas: { label: "Tasmania",                  short: "Tas",
           grn: [86.7, 84.6, 90.5, 92.8], grnNei: [13.7, 4.4, 7.6, 5.6],
           onp: [57.2, 37.6, 48.6, 26.6], onpNei: [35.3, 18.7, 35.1, 18.1],
           oth: [59.1, 45.5, 56.3, 59.6], othNei: [26.7, 13.7, 22.3, 19.8] },
    act: { label: "Australian Capital Territory", short: "ACT",
           grn: [90.0, 88.5, 92.2, 92.9], grnNei: [1.8, 0.7, 4.8, 0.6],
           onp: [null, null, null, null], onpNei: [null, null, null, null],
           oth: [53.4, 48.4, 71.1, 76.1], othNei: [9.2, 2.5, 9.0, 0.8] },
    nt:  { label: "Northern Territory",        short: "NT",
           grn: [76.9, 80.6, 84.1, 84.5], grnNei: [1.6, 3.0, 1.8, 1.6],
           onp: [null, null, null, 20.0], onpNei: [null, null, null, 3.6],
           oth: [36.9, 45.0, 39.5, 61.2], othNei: [3.2, 8.3, 4.7, 4.2] },
  }),
});

/* FLOW_HISTORY_NSW_LC – the one state UPPER house the explainer can show
   (NSW keeps no group tickets since 1999, so its Legislative Council prints
   a per-ballot record; Victoria's Council – the view's missing sibling -
   voted by group tickets until 2022, abolished for 2026, so its flows
   would record the parties' tickets, not voters' choices; Western Australia's
   tickets went a year earlier still, at the 2021 reform that made the Council
   one statewide electorate, but its first ticket-free count in 2025 printed
   count sheets, no per-ballot record, and South Australia's and Tasmania's
   print none either). Counted
   from the NSW Electoral Commission's ballot-level preference-data zips by
   nswec-lc-flow-src/analyse_nsw_lc.py (2015–2023) and
   analyse_nsw_lc_2011.py (2011, the earliest year the ballot-level
   publication reaches, from its expanded per-candidate csv; opened on the
   user's 2026-10-23 request), pinned to the counts
   (.build/nswec-lc-flow-src/counts.json; test-nsw-lc-atl-flows.mjs
   recomputes every figure from them, and 2011's per-group SATL/RATL splits
   re-pin against the printed "Ticket Votes" tables of Antony Green's
   BP 3/2011 Final Analysis, committed in nswec-lc-flow-src/published/).
   Same estimand as the Senate series:
   above-the-line ballots only, a figure the share of the family's papers
   naming at least one major party that named Labor first, each *Nei array
   the share naming neither major ("named neither", NOT "exhausted" – those
   ballots mostly stay with minor groups). Most papers carry just one "1"
   (oneOnly: 84% of ATL ballots in 2011, 84% in 2015, 72% in 2019, 62% in
   2023 – the explainer's caption quotes them, so they are pinned here too).
   One Nation's 2011 and 2015 are null, never zero: it ran no LC group
   either year (Pauline Hanson's 2011 ticket was her own unnamed
   independent group – Other family here). Display history, NOT an
   estimator input. */
export const FLOW_HISTORY_NSW_LC = Object.freeze({
  years: [2011, 2015, 2019, 2023],
  grn: [77.0, 90.9, 91.7, 94.5], grnNei: [83.2, 74.9, 64.1, 44.8],
  onp: [null, null, 33.3, 20.1], onpNei: [null, null, 89.6, 82.8],
  oth: [30.0, 41.4, 54.5, 60.7], othNei: [86.3, 87.2, 81.5, 77.1],
  oneOnly: [84.0, 84.4, 71.6, 62.3],
});

/* FLOW_HISTORY_NSW_LC_ON – the same NSW Legislative Council ballot files
   cut the OTHER way: rank between Labor and ONE NATION instead of Labor
   and the Coalition – FLOW_HISTORY_NSW_LC's sibling contest, the One
   Nation tab's one state upper house under House: Upper (shipped
   2026-10-23 on the user's "explain why there is no labor-versus-one-nation
   data for any of the upper house states" request, scope call: build the
   NSW LC ON cut too, carry the why in this chart's caption). NSW is the
   only state whose upper house can be counted this way at all: its Council
   has kept no group tickets since 1999, so the NSWEC's per-ballot record
   captures voters' own orders (Victoria's Council voted by party tickets
   until 2022, abolished for 2026, so its "flows" would record the
   tickets; Western Australia's tickets ended at the 2021 reform and its
   first ticket-free count, 2025, printed count sheets but no per-ballot
   record; South Australia's and Tasmania's commissions publish none). The
   tallies are the SAME runs' second counters: analyse_nsw_lc.py and
   analyse_nsw_lc_2011.py tally each family's pa block (ALP_first /
   ALP_only / PHON_first / PHON_only / neither) beside the major-party
   counts, in .build/nswec-lc-flow-src/counts.json since 2026-10-23 – the
   runs reconcile their formal totals and every group's ATL pref-1 count
   against the printed official figures before writing (and 2011 splits
   SATL/RATL against Antony Green's tables), so both cuts sit on the same
   verified ballot set. Same estimand as the Senate ON cut, pinned: a
   cohort family's cell is 100·(ALP_first+ALP_only)/(the four rank cells)
   – of its ATL papers naming either Labor or One Nation, the share
   ranking Labor AHEAD (a paper naming only one of the pair still counts
   its way); each *Nei array is 100·neither/(the five cells) – "named
   neither", never "exhausted" (those papers mostly stay with minor
   groups; most are the one-box papers oneOnly measures). The null map is
   the CONTEST's, not the cohort's: One Nation ran no LC group in 2011 or
   2015 (Pauline Hanson's 2011 ticket was her own unnamed independent
   group, Other family), so all three cohorts null those two years – a
   pair nobody could rank is a gap, never a zero, exactly as
   FLOW_HISTORY_SENATE_ON's state tables do. test-nsw-lc-atl-on-flows.mjs
   recomputes EVERY cell from counts.json's pa blocks; the test file's
   header documents the exact derivation. oneOnly repeats
   FLOW_HISTORY_NSW_LC's whole-population series (the caption quotes it on
   both tabs). Display history, NOT an estimator input. */
export const FLOW_HISTORY_NSW_LC_ON = Object.freeze({
  years: [2011, 2015, 2019, 2023],
  coal: [null, null, 46.3, 56.4], coalNei: [null, null, 93.5, 90.0],
  grn: [null, null, 97.5, 98.0], grnNei: [null, null, 65.2, 45.7],
  oth: [null, null, 63.8, 62.5], othNei: [null, null, 83.0, 76.2],
  oneOnly: [84.0, 84.4, 71.6, 62.3],
});

/* FLOW_HISTORY_NSW_LC_CON – the same NSW Legislative Council ballot files
   cut the third way: rank between THE COALITION and ONE NATION, by the
   Labor/Greens/others cohorts – the explainer's Coalition v One Nation
   tab's one state upper house under House: Upper, alongside the two
   Labor-side cuts above. Same guard-verified ballot set, same elections,
   same ATL-only estimand, only the pair flipped: the analysers' THIRD
   tally (the pc block, COAL_first / COAL_only / PHON_first / PHON_only /
   neither per family) of the same counts.json, folded in with the pa
   blocks. A cohort family's cell is 100·(COAL_first+COAL_only)/(the four
   rank cells) – of its ATL papers naming either the Coalition or One
   Nation, the share ranking THE COALITION ahead (a paper naming only one
   of the pair still counts its way); each *Nei array is 100·neither/(the
   five cells) – "named neither", never "exhausted". The null map is again
   the CONTEST's, not the cohort's: One Nation ran no LC group in 2011 or
   2015, so all three cohorts null those two years even though the
   Coalition's side of the pair stood – a pair nobody could rank is a gap,
   never a zero, exactly as FLOW_HISTORY_NSW_LC_ON's table does.
   test-nsw-lc-atl-con-flows.mjs recomputes EVERY cell from counts.json's
   pc blocks; the test file's header documents the exact derivation.
   oneOnly repeats FLOW_HISTORY_NSW_LC's whole-population series (the
   caption quotes it on every tab). Display history, NOT an estimator
   input. */
export const FLOW_HISTORY_NSW_LC_CON = Object.freeze({
  years: [2011, 2015, 2019, 2023],
  alp: [null, null, 69.7, 73.0], alpNei: [null, null, 93.1, 89.4],
  grn: [null, null, 83.8, 81.9], grnNei: [null, null, 89.9, 87.4],
  oth: [null, null, 62.3, 53.9], othNei: [null, null, 84.5, 80.9],
  oneOnly: [84.0, 84.4, 71.6, 62.3],
});

/* FLOW_HISTORY_SENATE_ON – the same Senate ballots cut the OTHER way: rank
   between Labor and ONE NATION, by the Coalition/Greens/others cohorts –
   FLOW_HISTORY_SENATE's sibling contest, the explainer's One Nation tab
   under House: Upper. Same four post-GVT Senate elections, same ballot set
   (above-the-line only), same counts provenance (.build/aec-flow-src/
   senate-atl/counts.json's pa/paStates blocks, folded in by
   merge_pa_counts.py from analyse_atl_flows.py's second tally;
   test-senate-atl-on-flows.mjs recomputes EVERY cell from them, and the
   test file's header documents the exact derivation). The estimand, pinned:
   a cohort family's cell is 100·(ALP_first+ALP_only)/(the four rank cells)
   – of its ATL papers naming either Labor or One Nation, the share ranking
   Labor AHEAD (a paper naming only one of the pair still counts its way);
   each *Nei array is 100·neither/(the five cells) – "named neither", never
   "exhausted". The null map is the CONTEST's, not the cohort's: a state
   One Nation filed no Senate ticket in nulls ALL THREE cohorts (the ACT in
   all four elections, the NT until 2025) – a pair nobody could rank is a
   gap, never a zero. Display history, NOT an estimator input. */
export const FLOW_HISTORY_SENATE_ON = Object.freeze({
  years: [2016, 2019, 2022, 2025],
  coal: [61.2, 47.6, 42.5, 25.3], coalNei: [61.1, 53.5, 38.4, 13.0],
  grn: [96.7, 96.2, 96.2, 95.6], grnNei: [17.9, 15.7, 11.9, 10.6],
  oth: [60.9, 50.1, 50.3, 49.1], othNei: [39.1, 36.3, 28.2, 22.6],
  states: Object.freeze({
    nsw: { label: "New South Wales",            short: "NSW",
           coal: [57.5, 46.8, 43.9, 21.8], coalNei: [62.5, 57.7, 44.5, 15.0],
           grn: [97.2, 97.3, 96.5, 95.5], grnNei: [18.2, 19.5, 13.1, 14.3],
           oth: [60.3, 52.6, 49.6, 40.6], othNei: [44.9, 41.9, 30.9, 28.4] },
    vic: { label: "Victoria",                   short: "Vic",
           coal: [68.9, 50.9, 54.5, 26.0], coalNei: [71.0, 63.1, 51.6, 15.3],
           grn: [98.3, 98.2, 97.8, 97.2], grnNei: [19.2, 16.0, 10.5, 9.2],
           oth: [66.1, 55.1, 49.3, 56.0], othNei: [43.7, 40.9, 26.9, 23.2] },
    qld: { label: "Queensland",                 short: "Qld",
           coal: [48.1, 35.7, 24.0, 22.8], coalNei: [59.1, 44.0, 12.2, 8.7],
           grn: [94.4, 93.5, 93.8, 94.6], grnNei: [20.0, 15.9, 14.2, 10.1],
           oth: [48.6, 37.6, 40.5, 41.0], othNei: [36.5, 29.8, 31.1, 20.9] },
    wa:  { label: "Western Australia",          short: "WA",
           coal: [61.9, 50.4, 44.8, 26.5], coalNei: [59.3, 52.7, 35.5, 11.9],
           grn: [94.0, 94.4, 95.6, 94.9], grnNei: [17.2, 14.0, 10.4, 8.9],
           oth: [56.3, 48.2, 49.3, 49.0], othNei: [38.4, 33.7, 26.0, 22.7] },
    sa:  { label: "South Australia",            short: "SA",
           coal: [61.5, 47.5, 59.8, 29.4], coalNei: [55.1, 49.6, 51.0, 11.6],
           grn: [95.5, 93.6, 95.2, 94.4], grnNei: [14.5, 10.4, 10.8, 7.8],
           oth: [69.2, 51.1, 56.6, 49.5], othNei: [20.9, 21.5, 25.1, 17.8] },
    tas: { label: "Tasmania",                   short: "Tas",
           coal: [69.9, 48.2, 47.1, 36.8], coalNei: [22.5, 30.3, 18.6, 8.1],
           grn: [94.6, 95.7, 95.7, 93.7], grnNei: [14.5, 7.3, 8.4, 5.0],
           oth: [57.3, 48.0, 57.1, 49.6], othNei: [21.1, 15.8, 18.4, 12.2] },
    act: { label: "Australian Capital Territory", short: "ACT",
           coal: [null, null, null, null], coalNei: [null, null, null, null],
           grn: [null, null, null, null], grnNei: [null, null, null, null],
           oth: [null, null, null, null], othNei: [null, null, null, null] },
    nt:  { label: "Northern Territory",         short: "NT",
           coal: [null, null, null, 29.4], coalNei: [null, null, null, 1.9],
           grn: [null, null, null, 88.7], grnNei: [null, null, null, 1.6],
           oth: [null, null, null, 65.7], othNei: [null, null, null, 3.2] },
  }),
});

/* FLOW_HISTORY_SENATE_CON – the same Senate ballots cut the third way:
   rank between THE COALITION and ONE NATION, by the Labor/Greens/others
   cohorts – the explainer's Coalition v One Nation tab under House:
   Upper, FLOW_HISTORY_SENATE_ON's mirror contest (the Coalition is a
   contest side here, so the Labor cohort replaces it). Same four
   post-GVT Senate elections, same ballot set (above-the-line only),
   same counts provenance (.build/aec-flow-src/senate-atl/counts.json's
   pc/pcStates blocks, folded in by merge_pc_counts.py from
   analyse_atl_flows.py's third tally; test-senate-atl-con-flows.mjs
   recomputes EVERY cell from them, and the test file's header documents
   the exact derivation). The estimand, pinned: a cohort family's cell is
   100·(COAL_first+COAL_only)/(the four rank cells) – of its ATL papers
   naming either the Coalition or One Nation, the share ranking THE
   COALITION ahead (a paper naming only one of the pair still counts its
   way); each *Nei array is 100·neither/(the five cells) – "named
   neither", never "exhausted". The null map is the CONTEST's, not the
   cohort's: a state whose count never saw a One Nation (or Coalition)
   ATL ballot nulls ALL THREE cohorts (the ACT in all four elections, the
   NT until 2025 – the Coalition's side never zeroed) – a pair nobody
   could rank is a gap, never a zero. Display history, NOT an estimator
   input. */
export const FLOW_HISTORY_SENATE_CON = Object.freeze({
  years: [2016, 2019, 2022, 2025],
  alp: [62.7, 73.0, 70.0, 73.3], alpNei: [58.3, 56.0, 56.6, 47.0],
  grn: [87.9, 89.4, 84.9, 82.8], grnNei: [69.0, 62.4, 65.6, 61.8],
  oth: [61.4, 57.0, 47.1, 47.6], othNei: [41.2, 37.9, 35.1, 31.1],
  states: Object.freeze({
    nsw: { label: "New South Wales",            short: "NSW",
           alp: [55.1, 69.2, 66.9, 68.8], alpNei: [62.3, 66.0, 59.8, 51.8],
           grn: [87.0, 88.4, 85.2, 81.9], grnNei: [73.7, 72.8, 68.0, 66.6],
           oth: [65.0, 57.4, 44.9, 43.4], othNei: [41.9, 43.7, 37.6, 32.9] },
    vic: { label: "Victoria",                   short: "Vic",
           alp: [66.8, 72.2, 74.2, 74.3], alpNei: [72.5, 64.4, 61.7, 51.9],
           grn: [91.7, 93.1, 88.6, 84.7], grnNei: [76.6, 70.8, 71.9, 67.9],
           oth: [61.1, 60.1, 43.5, 47.5], othNei: [51.9, 43.4, 35.8, 39.7] },
    qld: { label: "Queensland",                 short: "Qld",
           alp: [50.1, 63.6, 62.3, 70.7], alpNei: [56.3, 53.8, 54.5, 46.9],
           grn: [79.2, 84.0, 79.9, 77.9], grnNei: [71.2, 60.0, 63.7, 62.6],
           oth: [48.7, 46.1, 41.2, 39.1], othNei: [40.1, 32.2, 35.9, 28.5] },
    wa:  { label: "Western Australia",          short: "WA",
           alp: [77.4, 82.7, 68.6, 78.4], alpNei: [26.9, 27.4, 53.5, 38.5],
           grn: [87.9, 89.6, 82.0, 86.2], grnNei: [51.4, 50.3, 59.1, 49.4],
           oth: [66.4, 66.9, 46.2, 51.0], othNei: [28.3, 28.0, 32.6, 28.1] },
    sa:  { label: "South Australia",            short: "SA",
           alp: [63.8, 68.0, 77.1, 79.9], alpNei: [50.9, 48.4, 46.6, 37.8],
           grn: [84.7, 85.5, 87.3, 84.5], grnNei: [59.4, 49.2, 55.8, 51.7],
           oth: [66.2, 56.9, 59.6, 53.7], othNei: [27.2, 24.2, 26.4, 22.0] },
    tas: { label: "Tasmania",                   short: "Tas",
           alp: [51.9, 70.0, 56.9, 62.5], alpNei: [35.4, 24.9, 36.1, 25.9],
           grn: [79.9, 89.8, 76.8, 71.9], grnNei: [59.3, 44.3, 56.6, 47.6],
           oth: [48.7, 53.7, 51.2, 43.2], othNei: [28.0, 13.3, 24.0, 19.0] },
    act: { label: "Australian Capital Territory", short: "ACT",
           alp: [null, null, null, null], alpNei: [null, null, null, null],
           grn: [null, null, null, null], grnNei: [null, null, null, null],
           oth: [null, null, null, null], othNei: [null, null, null, null] },
    nt:  { label: "Northern Territory",         short: "NT",
           alp: [null, null, null, 77.4], alpNei: [null, null, null, 6.9],
           grn: [null, null, null, 75.6], grnNei: [null, null, null, 11.3],
           oth: [null, null, null, 64.1], othNei: [null, null, null, 5.4] },
  }),
});
