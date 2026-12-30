/* write-bundle.mjs: Writes the figures as one script (window.AUSPOL, assets/9f09dca2-….js), which the later steps, the live build and the tests read, and the change log. */
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_3CNR, FLOW_LEF, FLOW_ERAS, FP_ON, FP_ON_BAND } from "../newtracker/flows.mjs";
import { steady } from "../steady-json.mjs";
import { outOfNationalScope } from "../cycle-scope.mjs";
import {
  SAMPLE_NOT_STATED, JUR, FLOW, DATA_ASSET, CYCLE_SOURCE_ASSET, ONEOFFS_ASSET, GROUP_HIST_ASSET, ISSUES_HIST_ASSET, ELECTIONS, cyclePolls,
  MN, MNF, r1, ELECTION, MONTHS,
} from "./polls.mjs";
import {
  synthEffect, agg2pp, agg2ppSynth, ONP_FLOW_2022, synthBand, agg2ppSynthOn, PRIMARY_KEYS, primaryHE, PRIMM, aggPrimary, altAON, altLON,
  alt2pp, tppLin, TPM, houseEffectM, onpubEffectM, synthEffectM, synthOnEffectM, houseLean,
} from "./averages.mjs";
import { yardLine } from "./poll-footprints.mjs";
import { apprHE, leaderMonths, leaderNow, ldYard, leaderLead } from "./leaders.mjs";
import {
  DIRM, dirHe, dirHeNet, dirYard, directionHouses, directionHousesAll, directionStoppedSince, favHouses, apprHouses, directionPolls,
  directionOnlyPolls, dirHistory, directionWorld, directionLowy,
} from "./direction.mjs";
import { issuesOnlyPolls, direction, directionNow } from "./issue-waves.mjs";
import { directionPre, directionStateNote, trustGov, lifeSat, directionStates, directionGroups } from "./direction-history.mjs";
import { pollBases } from "./poll-parts.mjs";
import { undecided, firmness, decidednessHistory } from "./decidedness.mjs";
import { confidence, confidenceOnlyPolls } from "./confidence.mjs";
import { onSources, switchFlows } from "./switching.mjs";
import { DEMO_GROUPS } from "./group-tables.mjs";
import { effTbcUrls, individualPolls } from "./poll-rows.mjs";
import { QUARTERLIES } from "./quarterly-rows.mjs";
import { extAgg, pollsterTable, synthNow, synth1mo, synthChg } from "./latest.mjs";
import { flowDrift, flowDriftOn, flowForced, altLatest, flowHistory, primaryHistory, informalHistory, twoPPHistory } from "./flow-drift.mjs";
import { aggSpec, pvHouses, primModel } from "./primary-now.mjs";
import { DEMO_STATE_ELECTION, DEMO_LOC_ELECTION, DEMO_AES, GROUP_HIST, DEMO_ELECTION, DEMO_VOTE, demographics, demoIncome } from "./group-model.mjs";
import { demoTrend, demoGaps } from "./party-makeup.mjs";
import { issues, ISSUES_HIST } from "./issues-model.mjs";
import { rivalWalk, latest, showWorking } from "./headline.mjs";
import { events } from "./cycles.mjs";
import { leaderModel } from "./leader-model.mjs";
import { confHistory, confDeep, macro } from "./economy.mjs";
import { accuracy, electionLean, CYCLE_DEFS } from "./accuracy.mjs";
import { pollCadence, subCadence } from "./next-polls.mjs";
import { cycleSource, voteHistory } from "./past-terms.mjs";
import { changelog, oneOffsSource, publicOpinionTopics, publicOpinionLatest, house, seatModel } from "./public-opinion.mjs";

/* ---- emit the dataset asset -------------------------------------------- */
const out = `/* auspol tracker – REAL Australian ${JUR ? JUR.adj + " state" : "federal"} polling data.
   Generated from ${JUR ? "data/vic-polls.json (via .build/vic/to-main-schema.mjs)" : "data/polls.json"} by .build/newtracker/gen-data.mjs – do
   not edit by hand.  Spine: ${JUR ? ELECTION.date.slice(0, 4) + " " + JUR.adj + " election (" + ELECTION.date + ")" : "2025 federal election (3 May 2025)"} → ${latest.updated}.
   2PP aggregate: sample- & recency-weighted, house-effect-adjusted mean;
   every monthly estimate deflates a house's repeat waves in the month to
   the square root of their number, the same rule the nowcast window applies.
   Opposition-leader figures splice Sussan Ley → Angus Taylor (13 Feb 2026);
   the opposition slot is an office, not a person.  The confidence panel
   pairs consumer- and business-confidence indices (each house's own
   series, 100 = neutral) – context, not a predictor. */

window.AUSPOL = (function () {
  const PARTIES = {
    alp: { id: "alp", name: "Labor", short: "ALP", color: "var(--alp)" },
    lnp: { id: "lnp", name: "Coalition", short: "L/NP", color: "var(--lnp)" },
    grn: { id: "grn", name: "Greens", short: "GRN", color: "var(--grn)" },
    onp: { id: "onp", name: "One Nation", short: "ON", color: "var(--onp)" },
    oth: { id: "oth", name: "Others / Ind.", short: "OTH", color: "var(--oth)" },
  };
  const MONTHS = ${steady(MONTHS)};
  const MN = ${steady(MN)};
  const MNF = ${steady(MNF)};
  function mx(ym) { const [y, m] = ym.split("-").map(Number); return y + (m - 1 + 0.5) / 12; }
  const monthName = (m) => MN[m - 1];
  const monthNameFull = (m) => MNF[m - 1];

  const LEADERS = ${JUR ? steady([
    ["alb", "alb", "ALP", "var(--alp)"], ["taylor", "opp", "L/NP", "var(--lnp)"], ["hanson", "han", "ON", "var(--onp)"],
  ].map(([id, slot, party, color]) => { const e = JUR.eras[slot][JUR.eras[slot].length - 1]; return { id, name: e.name, short: e.name, party, color }; })) : `[
    { id: "alb", name: "Albanese", short: "Albanese", party: "ALP", color: "var(--alp)" },
    { id: "taylor", name: "Taylor", short: "Taylor", party: "L/NP", color: "var(--lnp)" },
    { id: "hanson", name: "Hanson", short: "Hanson", party: "ON", color: "var(--onp)" },
  ]`};

  const agg2pp = ${steady(agg2pp)};
  const aggPrimary = ${steady(aggPrimary)};
  const alt2pp = ${steady(alt2pp)};
  // nowcast per alternative matchup – null where the series is too thin
  const altLatest = ${steady(altLatest)};
  /* Implied 2PP: the polls' primaries read through the single AEC-2025 flow
     table in flows.mjs, on the SAME estimator (house effects, window,
     half-life) as the published series above. This is the site's DEFAULT
     2PP basis – the hero, the share card and this comment's consumers quote
     synthLatest; latest.alp2pp stays the respondent-allocated
     (= the houses' own published) basis beside it, and the flow-drift
     tracker below watches the gap between the two. What a fixed table
     cannot do is FOLLOW real preference drift after 2025: that is §7c's
     content, and a stale-flow table reads as level error, not movement. Its
     election anchor is likewise a consistency check, not a forecast
     agreement (the TPP table was built FROM that count, so it reproduces
     55.2 by construction – §1b). */
  const synth2pp = ${steady(agg2ppSynth)};
  const synthLatest = ${steady(synthNow ? { ...synthNow, ...synthChg, lnp: r1(100 - synthNow.alp), prev: synth1mo ? synth1mo.alp : null } : null)};
  /* Implied ALP–ON monthly series (gen-data §1d): every poll's primaries
     read through the ALP-v-ON frozen flow set (FP_ON, first-principles –
     no election count of the pairing exists) on the same estimator. This
     pairing's implied basis IS its default quoted basis (latest.onImp);
     the toggle restates it against the pollsters' own head-to-heads
     (alt2pp.alp_on/altLatest). It has no election anchor. ci95 is the
     month's MARGIN: its 95% sampling interval (cs) and the flow table's own
     range (cf) added in quadrature - a margin, never a "95% interval". */
  const synthOn = ${steady(agg2ppSynthOn)};
  /* What an opened poll is held against (gen-data §3c): the headline's
     estimator read along the term with its window open both ways, every 4
     days to the newest poll, per series (lnp, imp, onimp, onp) and for the
     national-direction net (dir). The poll's own comparison (its yd) leaves
     the poll out. */
  const yardLine = ${steady({ ...yardLine, dir: dirYard.line })};
  /* the published pairs' model lines once more, in the dataset's FIRST half
     (yardLine is a late table): Poll disagreement measures each poll's
     distance from them, and the More menu reads it before the late half can
     land. The implied lines it derives from tppLin and the flow table */
  const pubLine = ${steady(TPM ? { lnp: yardLine.lnp, onp: yardLine.onp } : null)};
  // the leader-gap lines the same way (§4c), keyed rival|question
  const ldYardLine = ${steady(ldYard.line)};
  // the first day under new office-holders on each of those lines: they break there
  const ldYardBreaks = ${steady(ldYard.breaks)};
  /* Flow-sensitivity bracket for the implied series above (gen-data §1c):
     each month's {lo, hi} = implied ALP 2PP with the ONP→ALP share at its
     last two COUNTED election tables (2022 and 2025, TPP cut). A
     sensitivity bracket, NOT an interval – its width is what the One
     Nation conversion is worth at that month's ONP primary. Only
     meaningful beside the implied line; the hero draws it with the
     basis comparison. */
  const flowSens = ${steady(synthBand)};
  /* The rival ruling month by month (§8's rivalWalk): Labor's main rival
     each month, margin-gated (2PP first, first preferences on a tie), with
     the test that decided it (why). Past cycles draws the
     sitting term's 2PP – line and dots – against this month's rival. */
  const rivalWalk = ${steady(rivalWalk)};
  /* The flow tables Past cycles reads each term through (flows.mjs FLOW_LEF,
     plus the sitting term's FLOW), for Info's show-the-working table: ALP
     shares per bucket, the one lumped flow where no split was published, and
     each table's miss on the next election's primaries (bt, ALP points). */
  /* how far each era's final poll (the last within 60 days of the vote)
     missed the official 2PP, against how far its Labor primary missed: the
     conversion through a flow table is the small error inside the poll's
     own (Info's "How well it works") */
  const lefPollMiss = ${steady((() => {
    const miss = (lo, hi) => {
      const v = Object.entries(cyclePolls).map(([cy, ps]) => {
        const e = ELECTIONS["e" + cy];
        if (!e || +cy < lo || +cy > hi) return null;
        const pre = ps.filter((p) => p.date < e.date && p.tpp_alp != null && !outOfNationalScope(p) && (Date.parse(e.date) - Date.parse(p.date)) / 864e5 <= 60)
          .sort((a, b) => (a.date < b.date ? -1 : 1));
        const last = pre[pre.length - 1];
        return last ? { tpp: Math.abs(last.tpp_alp - e.tpp_alp), prim: Math.abs(last.alp - e.alp) } : null;
      }).filter(Boolean);
      const avg = (k) => Math.round((v.reduce((s, x) => s + x[k], 0) / v.length) * 10) / 10;
      return v.length ? { n: v.length, tpp: avg("tpp"), prim: avg("prim") } : null;
    };
    return { pre: miss(0, 1984), post: miss(1985, 9999) };
  })())};
  const lefTables = ${steady([
    /* fit: the one flow each era election solved, the rest fixed (user
       review 2026-10-21) - "others" to 1954 (no headline minor yet), none
       in 1955 (the pooled DLP 27%: the solved 0.2% misread 1957-58), the
       DLP to 1975, the Democrats from 1977 (others 45% and, once its vote
       collapsed, the DLP 27% fixed); 1975's Democrat 50% is a debut guess */
    ...Object.entries(FLOW_ERAS).map(([y, t]) => ({ year: +y, era: true, dlp: t.dlp ?? null, dem: t.dem ?? null, oth: t.oth, bt: t.bt ?? null,
      fit: +y <= 1954 ? "oth" : +y === 1955 ? null : +y <= 1975 ? "dlp" : "dem", assumed: +y === 1975 ? "dem" : null })),
    ...Object.entries(FLOW_LEF).map(([y, t]) => ({ year: +y, grn: t.grn ?? null, onp: t.onp ?? null, oth: t.oth ?? null, minor: t.minor ?? null, bt: t.bt, anchor: t.anchor ?? 0 })),
    { year: 2025, grn: FLOW.grn, onp: FLOW.onp, oth: FLOW.oth, minor: null, bt: null },
  ])};
  /* The two frozen tables the implied figures are read through, as the
     share of each party's voters that reaches Labor: against the Coalition
     the counted one (flows.mjs FLOW, or the jurisdiction's), against One
     Nation the built one (flows.mjs FP_ON) with its ± range. One home, so
     All polls' implied sampling floors and Info's working read the numbers
     the estimator reads. */
  const flowTables = ${steady({
    lnp: { alp: 1, lnp: 0, grn: FLOW.grn, onp: FLOW.onp, oth: FLOW.oth },
    onp: { alp: 1, lnp: FP_ON.lnp, grn: FP_ON.grn, onp: 0, oth: FP_ON.oth },
    onBand: FP_ON_BAND,
    /* for the More menu's flow editor (pv-agg.js flowAgg), which re-reads
       every poll through a reader's own table: the three-cornered term the
       classic formula adds, and the 2022 One Nation cell §1c's band is
       drawn against (null where there is no band) */
    cnr: JUR ? (JUR.flows.threeCorner || 0) : FLOW_3CNR,
    onp22: synthBand ? ONP_FLOW_2022 : null,
  })};
  /* The preference-flow history chart's per-jurisdiction series: the share
     of each bucket's ballots that ended with Labor at each election, per
     cent. fed is the FLOW_HISTORY display table typed in flows.mjs; each
     state is aggregated here from data/state-flows.csv (the state-election
     parsers' one CSV) so the explainer's chart picks up a jurisdiction the
     day its rows land, and the Info glossary chart reads the same home. srcAs
     folds Nationals into others (a jurisdiction that counts them apart sets
     it false and names the columns instead). */
  const flowHistory = ${steady(flowHistory)};
  /* The primary-vote history behind the explainer chart's View: Primary
     votes flip – each party family's share of the formal first-preference
     vote at each federal election, national and per state, House and
     Senate; nulls are below the 4% fold, never zeros. */
  const primaryHistory = ${steady(primaryHistory)};
  /* The two-party-preferred history behind the explainer chart's View: 2PP
     flip – Labor's and the Coalition's 2PP shares at each federal election,
     national since 1972, per state and per seat class 1996–2025; the pair
     sums to 100 by construction. fed.sen is the IMPLIED Senate two-party
     (no official one exists – the AEC counts no 2PP in the Senate): ATL
     tallies only, the four post-GVT events 2016–2025, national plus the
     eight states, no classes, implied: true. */
  const twoPPHistory = ${steady(twoPPHistory)};
  /* The informal-vote history behind the explainer chart's View: Informal
     votes flip – informal ballots as a share of ballots cast (informal ÷
     formal+informal), per cent, per federal election. House national
     1901–2025 and per state; Senate 1903–2022 (no AEC machine-readable
     2025 Senate informal product yet); federal House by AEC seat class
     1996–2025 and by IRSAD and IEO quintile 2001–2025. */
  const informalHistory = ${steady(informalHistory)};
  // which measures carry a house-effect adjustment (drives the method labels)
  const adjusted = ${steady({ tpp: true, primary: true, alp_on: altAON.adjusted, lnp_on: altLON.adjusted, ppm: false, appr: true, synth: synthEffect.estimable })};
  /* Per-measure house effects, {firm: {v, n}} – snapshots read at t=Infinity,
     i.e. each firm's lean pooled over its whole history (the adjustment the
     estimator applies is read at each figure's own reference time instead;
     see houseEffectsFor). v = pp that firm runs above the cross-house
     consensus on THAT measure; n = readings behind the estimate.
     A firm absent from a map has too few readings to estimate – which the UI
     must show as "—", never as 0. */
  const houseEffects = ${steady({
    tpp: houseEffectM.snapshot(Infinity),
    /* federal: each house's lean today from the model, n its polls this term */
    primary: PRIMM ? Object.fromEntries(PRIMARY_KEYS.map((k) => [k, Object.fromEntries(Object.entries(PRIMM.leanNow)
      .map(([h, l]) => [h, { v: r1(l[k].v), n: PRIMM.fit.cnt[h] }]))]))
      : Object.fromEntries(Object.entries(primaryHE).map(([k, h]) => [k, h.snapshot(Infinity)])),
    alp_on: onpubEffectM.snapshot(Infinity),
    appr: Object.fromEntries(Object.entries(apprHE).map(([lk, h]) => [lk, h.snapshot(Infinity)])),
    synth: synthEffectM.snapshot(Infinity),
    /* the ALP-v-ON twin of synth: a house's lean on the implied ALP–ON
       reading (the pairing's default basis), so the tables' Lean / House
       effect columns and the breakdown's rows can follow that matchup
       instead of reading the classic pair whatever the page is showing */
    synthOn: synthOnEffectM.snapshot(Infinity),
  })};
  const houseLean = ${steady(houseLean)};
  /* Flow-drift residual tracker (gen-data §7c): each poll's published 2PP
     minus what its primaries imply under the flow table in flows.mjs, with
     every house's method offset removed against its own election-anchored
     baseline and the anomalies pooled monthly + nowcast. DIAGNOSTIC ONLY –
     see the Flow-drift panel's note; it adjusts no other figure. */
  const flowDrift = ${steady(flowDrift)};
  /* the same diagnostic for the ALP-v-ON head-to-head (§7d) – null when the
     published per-cohort splits that anchor its implied table are absent */
  const flowDriftOn = ${steady(flowDriftOn)};
  /* RedBridge/Accent's monthly "forced to choose" respondent splits, per
     contest, for the All-polls flow-drift section's two forced-choice line
     charts (gen-data §7db) – display data only */
  const flowForced = ${steady(flowForced)};
  const leaderMonths = ${steady(leaderMonths)};
  const direction = ${steady(direction)};
  /* The direction panel's GROUP views (§5): SEC Newgate's per-State
     state-direction series, the subgroup views as headline-anchored
     pooled group gaps (each poll differenced against its own wave
     first, so house lean never enters the pool), and Roy Morgan's
     latest printed state extremes note. */
  const directionStates = ${steady(directionStates)};
  const directionGroups = ${steady(directionGroups)};
  const directionStateNote = ${steady(directionStateNote)};
  /* §5t: trust in the federal government, hand-filed, never pooled */
  const trustGov = ${steady(trustGov)};
  const lifeSat = ${steady(lifeSat)};
  const directionHouseEffects = ${steady(DIRM ? DIRM.houseEffects : { right: dirHe.right.snapshot(Infinity), wrong: dirHe.wrong.snapshot(Infinity), net: dirHeNet.snapshot(Infinity) })};
  /* Ipsos' Global Average moved onto the panel's terms by Ipsos's lean on
     each wave's day (§5m), the main chart's dashed reference; null on /vic/ */
  const directionWorldAdj = ${steady(DIRM ? DIRM.worldAdj : null)};
  const directionHouses = ${steady(directionHouses)};
  /* name-list for the direction card's caption: the active houses plus any
     STOPPED contributor, listed last, labelled "(inactive)". Keep counting
     active houses off directionHouses (the How-to-read line). */
  const directionHousesAll = ${steady(directionHousesAll)};
  /* per stopped house, the month it went quiet on the direction question
     ("YYYY-MM", one past its last reading) – the caption's "became inactive
     in <Month YYYY>" date */
  const directionStoppedSince = ${steady(directionStoppedSince)};
  /* the net-FAVOURABILITY houses in the approval series, active first, a
     stopped house last as "Name (inactive)" – the approval card's fav-mode
     subtitle names them, so it can't drop a house that started (Spectre) */
  const favHouses = ${steady(favHouses)};
  /* the complement roster, net-APPROVAL houses of the same series, same
     window and "(inactive)" tail – the approval card's net-mode subtitle,
     the redesign leadership captions and its section meta name them, so
     none of those can fall behind a house that started or stopped */
  const apprHouses = ${steady(apprHouses)};
  const directionPolls = ${steady(directionPolls)};
  /* the direction question's back history (§5dh): per house, monthly means
     of its OWN printed waves — Roy Morgan from the GCR tables and archived
     releases, the live direction[] rows from where each house starts. The
     direction panel's history window and government strip read this; the
     pooled model above never covers these years. */
  const dirHistory = ${steady(dirHistory)};
  const directionPre = ${steady(directionPre)};
  const directionWorld = ${steady(directionWorld)};
  const directionLowy = ${steady(directionLowy)};
  /* direction readings with no voting-intention poll to join onto (SEC
     Newgate asks only this question), shaped as archive-table rows – the
     All-polls table's direction facet lists these beside the joined ones */
  const directionOnlyPolls = ${steady(directionOnlyPolls)};
  /* Ipsos's issues waves (§5i): the one house on the page with no voting-
     intention or direction row for its issue questions to ride on, so they
     are rows of their own for the All-polls table's issues facet – every
     other house's issues data hangs off its poll/direction rows via iss */
  const issuesOnlyPolls = ${steady(issuesOnlyPolls)};
  /* The confidence gauges' term releases (§5j) as rows of their own for the
     All-polls table's confidence facet – releases, not polls, so they
     never join the other facets' rows or the poll count */
  const confidenceOnlyPolls = ${steady(confidenceOnlyPolls)};
  const directionAvailable = ${direction.length > 0};
  const undecided = ${steady(undecided)};
  /* The confidence gauges (§5j): the consumer- and business-confidence
     series, 100 = neutral (NAB its own 0-neutral net balance), one
     publisher apiece – the published line, not an aggregate. */
  const confidence = ${steady(confidence)};
  /* The gauges' past-term context (§5k): per view-primary lane, each term
     aligned to its election month and the pooled middle-half / middle-80%
     band – what the "past terms" ribbon and draw-a-term lines read. */
  const confHistory = ${steady(confHistory)};
  /* the vote charts' history (§8v): each past term's lines drawn through its
     two counts, with the polls' own figures beside them - null off the
     federal page */
  const voteHistory = ${steady(voteHistory)};
  /* The history file as a calendar series (§5l): one {ym, v} point per
     survey month per lane, what the confidence panel's complete-history
     window draws behind the live lines. */
  const confDeep = ${steady(confDeep)};
  /* The ABS/OECD price and output series (§5m): the Economic sentiment
     panel's Inflation & growth view — published (or index-derived) annual
     changes, raw {date, v} rows. */
  const macro = ${steady(macro)};
  /* How firm each party's vote is (§5c2): RedBridge's vote-softness table,
     the share of each party's voters certain of their vote. */
  const firmness = ${steady(firmness)};
  /* The completed terms' decidedness readings: national soft share, Resolve
     age bands and RedBridge party cohorts, kept outside the current-term
     pools above. */
  const decidednessHistory = ${steady(decidednessHistory)};
  /* Where One Nation's gains came from (§5b): per wave, each 2025-vote
     group's part of what One Nation drew from outside its own 2025 vote,
     from DemosAU's and YouGov's vote-switching tables. */
  const onSources = ${steady(onSources)};
  /* The whole vote-switching table, pooled (§5b): points of the 2025 vote
     each party now holds from each 2025 group - the proportions the
     masthead dial's replay trades its bars' mass in. */
  const switchFlows = ${steady(switchFlows)};
  /* Current readings (gen-data currentReading): the leaders' nets and
     preferred PM, and the national direction – nowcasts, as the headline. */
  const leaderNow = ${steady(leaderNow)};
  const leaderLead = ${steady(leaderLead)};
  /* the leadership model (§4m): every series' monthly line back to 1971 –
     ratings per leader per office, preferred PM per pairing (the PM's lead
     among those who chose) – with this term's preferred-PM readouts; null
     off the federal page */
  const leaderModel = ${steady(leaderModel)};
  const directionNow = ${steady(directionNow)};
  /* The vote by group (§7g): per tab, each common group's
     pooled figure per party, with its margin, beside the current primaries. */
  const demographics = ${steady(demographics)};
  /* The income cut of the vote (§7g): its OWN payload, beside (never
     inside) demographics – the classic design's data-driven panel would
     draw any tab it found there. Each house's lowest and highest income
     bracket join as the pooled gaps from its own total. */
  const demoIncome = ${steady(demoIncome)};
  /* Composition trend (§7gb): per party, the groups that have moved toward
     or away from it out of proportion to the all-voters line. */
  const demoTrend = ${steady(demoTrend)};
  /* Gaps between groups (§7gb): per set, the pairs whose relative gap has
     moved since the election, Holm-adjusted across the set's pairs and
     parties, and how many were tested. */
  const demoGaps = ${steady(demoGaps)};
  /* The By-state panels' 2025 election marks (§7g): each group's result per
     party, in order, with the election's mid-month x. */
  const demoStateElection = ${steady(DEMO_STATE_ELECTION)};
  /* The By-location chart's 2025 election marks (§7g), same shape: one ring
     per classification line at May 2025. */
  const demoLocElection = ${steady(DEMO_LOC_ELECTION)};
  /* The Australian Election Study 2025's vote by group (§7g DEMO_AES,
     from its respondent file): election-time marks, never pooled. */
  const demoAes = ${steady(DEMO_AES)};
  /* The polls at the 2025 election (§7g DEMO_ELECTION): each group's figure
     over the six weeks before polling day, pooled as the current figures
     are - the baseline "since the election" reads from. */
  const demoElection = ${steady(DEMO_ELECTION)};
  /* The vote by group at the 2025 election (§7g DEMO_VOTE): the polls then
     and the AES in one estimate, the mark the charts draw at the election */
  const demoVote = ${steady(DEMO_VOTE)};
  /* The issues (§7h): per issue, who voters think is best (three-way,
     pooled) and how many put it in their top three, plus the top three by
     group. */
  const issues = ${steady(issues)};
  // the common groups, in the order a poll row's grp.v follows (the export's columns)
  const demoGroups = ${steady(DEMO_GROUPS)};
  const accuracy = ${steady(accuracy)};
  // each pollster's final polls against the count, per party (§ electionLean)
  const electionLean = ${steady(electionLean)};
  /* The external aggregates the hero can overlay (§6b): BludgerTrack's
     machine trend, and Kevin Bonham's line as a RECONSTRUCTION of his
     published method with his as-published sidebar stamps beside it –
     the One Nation shadow estimate rides AS PUBLISHED. */
  const extAgg = ${steady(extAgg)};
  const individualPolls = ${steady(individualPolls)};
  // what each house's primary shares are of: D / D+L / A (POLL_BASES)
  const pollBases = ${steady(pollBases)};
  /* samples the release didn't state, filed at the house's usual count
     (polls.json sampleNotStated): "date|pollster" keys; the tables print
     "~" before them and "sample unreported" beside them (user calls 2026-12-07, and
     2026-12-29 for the word) */
  const sampleNotStated = new Set(${steady([...SAMPLE_NOT_STATED])});
  const notStated = (p) => !!p && (p.sampleNotStated || sampleNotStated.has((p.released ?? p.date) + "|" + p.pollster));
  /* a sample as the tables print it: "1,500 D" - the count, then what the
     house's primary shares are of (pollBases); a house with no declared
     base prints the count alone. n overrides the count (an eff. sample). */
  const pollBaseOf = (house, facet, p) => {
    if (house === "DemosAU" && p?.undecided != null) return "D";
    const b = house && pollBases[house];
    if (!b) return null;
    return typeof b === "string" ? b : (b[facet] || b.primary);
  };
  // the plain-text form, for labels and titles
  const sampleTxt = (p, facet) => {
    const v = p && p.sample;
    if (v == null) return null;
    const b = pollBaseOf(p.pollster, facet, p);
    const ns = notStated(p);
    return (ns ? "~" : "") + (+v).toLocaleString() + (b ? "\u00a0" + b : "") + (ns ? " (sample unreported)" : "");
  };
  /* the rendered form: the letters set in small caps (.rd-smc, user call
     2026-11-20). facet "twopp" picks a house's two-party base where it has
     its own (Essential); anything else reads the primaries' base. */
  const sampleEl = (p, facet, noMark) => {
    const v = p && p.sample;
    if (v == null) return null;
    const b = pollBaseOf(p.pollster, facet, p), R = window.React;
    const n = (notStated(p) ? "~" : "") + (+v).toLocaleString();
    const ns = !noMark && notStated(p) ? R.createElement("span", { className: "rd-ns", title: "The release reports no sample: " + p.pollster + "’s usual count" }, " sample unreported") : null;
    return b || ns ? R.createElement(R.Fragment, null, n, b ? "\u00a0" : null, b ? R.createElement("span", { className: "rd-smc" }, b) : null, ns) : n;
  };
  const pollsterTable = ${steady(pollsterTable)};
  // where each eff-filing house posts its APC statements (the "eff. TBC"
  // link's targets; derived from PENDING_AT's method landings, gen-data-side)
  const effTbcUrls = ${steady(effTbcUrls)};
  const latest = ${steady(latest)};
  /* the Primary tab's in-browser pollster-subset recompute (pv-agg.js):
     the estimator constants it runs on (the source lines carry the drift
     rule: change a constant there, it tracks here) and the canonical
     house roster the menu lists (aggregable houses, first-seen order) */
  const aggSpec = ${steady(aggSpec)};
  const primModel = ${steady(primModel)};
  const pvHouses = ${steady(pvHouses)};
  const showWorking = ${steady(showWorking)};
  /* the implied two-party figures' linear summary of the primary model (§2t),
     for the flow editor */
  const tppLin = ${steady(tppLin)};
  const events = ${steady(events)};
  /* The Info tab's change log (gen-data §8d): poll additions, preference-
     flow assumption changes and significance findings, appended on each
     site refresh; null on a jurisdiction page. */
  const changelog = ${steady(changelog)};

  const CYCLE_DEFS = ${steady(CYCLE_DEFS)};
  /* Individual readings behind each past cycle's lines – its dots, and the
     Past-cycles download that makes the charts checkable rather than just
     assertions.

     At ~1MB it is too large to ship to every visitor, and only Past cycles
     and All polls' historical mode read it. It used to ride in the document as an inert
     <script type="application/json"> block: cheap to PARSE, since the HTML
     parser skips it, but every visitor still paid to DOWNLOAD it whether or
     not they ever opened either view. So it is a file now, fetched when a
     view asks for it, named by a hash of its own bytes so it caches immutably.

     Two doors, deliberately. loadCycleSource() is the async one the tab calls
     on mount; D.cycleSource stays a plain synchronous read so the render path
     is unchanged, answering {} until the file lands and the tab re-renders. A
     failed fetch is not fatal: the lines still draw from the aggregates, the
     CSV comes out short rather than the tab dying, and the tab reads the same
     emptiness to offer a retry. Two tries, one beat apart; on the second miss
     the promise is dropped (never settled to {}), so calling again really
     does refetch. */
  /* the past terms' primary vote by group (build.mjs's group-history sidecar),
     fetched the first time a group view opens a window behind this term;
     D.groupHistory answers null until it lands */
  let _groupHist = null, _groupHistPromise = null;
  const loadGroupHistory = () => {
    if (_groupHist) return Promise.resolve(_groupHist);
    if (!_groupHistPromise) {
      const url = window.AP_GROUP_HIST;
      _groupHistPromise = (url ? fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error("group history HTTP " + r.status)))) : Promise.resolve(null))
        .then((j) => { _groupHist = j; return j; })
        .catch((e) => { console.error("group history failed to load", e); _groupHistPromise = null; return null; });
    }
    return _groupHistPromise;
  };
  /* the issues' long view (build.mjs's issues-history sidecar), fetched the
     first time an Issues chart opens a window behind this term */
  let _issuesHist = null, _issuesHistPromise = null;
  const loadIssuesHistory = () => {
    if (_issuesHist) return Promise.resolve(_issuesHist);
    if (!_issuesHistPromise) {
      const url = window.AP_ISSUES_HIST;
      _issuesHistPromise = (url ? fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error("issue-history HTTP " + r.status)))) : Promise.resolve(null))
        .then((j) => { _issuesHist = j; return j; })
        .catch((e) => { console.error("issue-history sidecar failed to load", e); _issuesHistPromise = null; return null; });
    }
    return _issuesHistPromise;
  };
  let _cycleSource = null;
  let _cyclePromise = null;
  const loadCycleSource = () => {
    if (_cycleSource) return Promise.resolve(_cycleSource);
    if (!_cyclePromise) {
      const url = window.AP_CYCLE_SRC;
      const attempt = () => url
        ? fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error("cycle source HTTP " + r.status))))
        : Promise.resolve({});
      _cyclePromise = attempt()
        .catch(() => new Promise((res, rej) => setTimeout(() => attempt().then(res, rej), 1200)))
        .then((j) => { _cycleSource = j; return j; })
        .catch((e) => { console.error("cycle source failed to load", e); _cyclePromise = null; return {}; });
    }
    return _cyclePromise;
  };
  /* The questions behind the /public-opinion/ page – the same lazily
     fetched sidecar contract as cycle-source above, for the same reason: read
     by nothing outside that one tab's page. The app asset kicks this loader
     once the browser turns idle, so the page opens on a warm cache rather
     than its loading line; the promise is the one keeper either way. */
  let _oneOffs = null;
  let _oneOffsPromise = null;
  const loadOneOffs = () => {
    if (_oneOffs) return Promise.resolve(_oneOffs);
    if (!_oneOffsPromise) {
      const url = window.AP_ONEOFF_SRC;
      const attempt = () => url
        ? fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error("one-offs source HTTP " + r.status))))
        : Promise.resolve({});
      _oneOffsPromise = attempt()
        .catch(() => new Promise((res, rej) => setTimeout(() => attempt().then(res, rej), 1200)))
        .then((j) => { _oneOffs = j; return j; })
        .catch((e) => { console.error("one-offs source failed to load", e); _oneOffsPromise = null; return {}; });
    }
    return _oneOffsPromise;
  };
  /* Measured publication rhythm per house – drives "Next expected polls".
     The dates themselves are computed in the browser against the real current
     date, so the panel stays honest as the page ages. */
  const pollCadence = ${steady(pollCadence)};
  /* the same measure for each house's MRP or pooled series (subCadence,
     §cadence) - read only by the Latest-and-next table's compact sub-rows */
  const subCadence = ${steady(subCadence)};
  /* the /public-opinion/ page's count of topics (§8e) - null off the federal page */
  const publicOpinionTopics = ${steady(publicOpinionTopics)};
  /* its catalogue's newest wave (same contract) - the menu's "Latest entry" */
  const publicOpinionLatest = ${steady(publicOpinionLatest)};
  /* the House as it stands (/map/'s data) - the menu's Election map line; null off the federal page */
  const house = ${steady(house)};
  /* the seat model's latest run (/model/) - the menu's Election model line; null off the federal page */
  const seatModel = ${steady(seatModel)};
  /* which All-polls rows a public-opinion wave pairs to (§8e): rk → { h:
     the pollster's store key, n: questions, t: topic shorts }. The poll
     ledger's "Public opinion" line reads it - null off the federal page */
  const publicOpinionByRow = ${steady(oneOffsSource ? oneOffsSource.byRow : null)};
  const cycles = CYCLE_DEFS.map((c) => ({
    year: c.year, gov: c.gov, opp: c.opp, pm: c.pm, lead: c.lead, oppLead: c.oppLead, current: c.current, ...(c.voteModel ? { voteModel: true } : {}),
    eDate: c.eDate, ...(c.pmSpl ? { pmSpl: c.pmSpl } : {}), ...(c.oppSpl ? { oppSpl: c.oppSpl } : {}),
    ...(c.endRes ? { endRes: c.endRes } : {}),
    color: PARTIES[c.gov].color, span: c.months[c.months.length - 1],
    base: { tpp: c.tpp[0], primary: c.primary[0], net: c.net[0], oppnet: c.oppnet[0], han: c.han[0],
            oppr: c.oppr[0], onp: c.onp[0], ppmm: c.ppmm[0], ppmh: c.ppmh[0], pmlead: c.pmlead[0] },
    // han is sparse, so "end" is its last READING, not its last slot;
    // onp, ppmm and ppmh follow it — all grid as all-null on some cycles
    end: { tpp: c.tpp[c.tpp.length - 1], primary: c.primary[c.primary.length - 1], net: c.net[c.net.length - 1], oppnet: c.oppnet[c.oppnet.length - 1], han: [...c.han].reverse().find((v) => v != null) ?? null,
           oppr: c.oppr[c.oppr.length - 1], onp: [...c.onp].reverse().find((v) => v != null) ?? null,
           ppmm: [...c.ppmm].reverse().find((v) => v != null) ?? null,
           ppmh: [...c.ppmh].reverse().find((v) => v != null) ?? null,
           // grid-aligned like net, not held: the reverse-find is the cycle's
           // last measured month, not a slot beyond it */
           pmlead: [...c.pmlead].reverse().find((v) => v != null) ?? null },
    points: {
      tpp: c.months.map((m, i) => ({ x: m, y: c.tpp[i] })),
      primary: c.months.map((m, i) => ({ x: m, y: c.primary[i] })),
      net: c.months.map((m, i) => ({ x: m, y: c.net[i] })),
      oppnet: c.months.map((m, i) => ({ x: m, y: c.oppnet[i] })),
      han: c.months.map((m, i) => ({ x: m, y: c.han[i] })),
      oppr: c.months.map((m, i) => ({ x: m, y: c.oppr[i] })),
      onp: c.months.map((m, i) => ({ x: m, y: c.onp[i] })),
      ppmm: c.months.map((m, i) => ({ x: m, y: c.ppmm[i] })),
      ppmh: c.months.map((m, i) => ({ x: m, y: c.ppmh[i] })),
      pmlead: c.months.map((m, i) => ({ x: m, y: c.pmlead[i] })),
    },
    raw: { tpp: c.tpp, primary: c.primary, net: c.net, oppnet: c.oppnet, han: c.han, months: c.months, obs: c.obs,
           oppr: c.oppr, onp: c.onp, ppmm: c.ppmm, ppmh: c.ppmh, pmlead: c.pmlead,
           ...(c.netEras ? { netEras: c.netEras } : {}), ...(c.oppEras ? { oppEras: c.oppEras } : {}),
           ...(c.ppmEras ? { ppmEras: c.ppmEras } : {}), ...(c.ppmPair ? { ppmPair: c.ppmPair } : {}),
           ...(c.pmleadEras ? { pmleadEras: c.pmleadEras } : {}), ...(c.pmleadPair ? { pmleadPair: c.pmleadPair } : {}),
           ...(c.tppEras ? { tppEras: c.tppEras } : {}) },
  }));

  return {
    PARTIES, MONTHS, mx, monthName, monthNameFull,
    agg2pp, aggPrimary, tppLin, pubLine, LEADERS, leaderMonths, alt2pp, altLatest, synth2pp, synthLatest, synthOn, yardLine, ldYardLine, ldYardBreaks, flowSens, rivalWalk, lefTables, lefPollMiss, flowTables, flowHistory, primaryHistory, twoPPHistory, informalHistory, adjusted, houseEffects, houseLean, flowDrift, flowDriftOn, flowForced, direction, directionStates, directionGroups, directionStateNote, trustGov, lifeSat, directionAvailable, directionHouseEffects, directionHouses, directionHousesAll, directionStoppedSince, dirHistory, directionPre, directionWorld, directionWorldAdj, directionLowy, favHouses, apprHouses, directionPolls, directionOnlyPolls, issuesOnlyPolls, confidenceOnlyPolls, directionNow, leaderNow, leaderLead, leaderModel, undecided, confidence, confHistory, voteHistory, confDeep, macro, firmness, decidednessHistory, onSources, switchFlows, demographics, demoIncome, demoTrend, demoGaps, demoStateElection, demoLocElection, demoAes, demoElection, demoVote, demoGroups, issues, accuracy, electionLean,
    extAgg,
    individualPolls, pollBases, pollBaseOf, sampleTxt, sampleEl, notStated, pollsterTable, effTbcUrls, latest, cycles, events, showWorking, changelog, aggSpec, primModel, pvHouses,
    undecidedCellOf: (p) => {
      const base = pollBaseOf(p.pollster, "primary");
      if (base === "F") return { v: 0, included: null, label: "not allowed" };
      const v = typeof p.undIn === "number" ? p.undIn
        : p.undecidedLeaner != null ? p.undecidedLeaner
        : p.undecidedBasis === "soft" ? null : p.undecided;
      if (v == null) {
        if (["DemosAU (MRP)", "Newspoll (pooled)"].includes(p.pollster) && base === "D+L") return { v: null, included: false, label: "excluded" };
        return null;
      }
      const included = base === "A" || typeof p.undIn === "number";
      return ({ v: Math.round(v * 2) / 2, included, label: included ? "included" : "excluded" });
    },
    // a getter, so existing callers keep reading D.cycleSource unchanged –
    // empty until loadCycleSource() has resolved
    get cycleSource() { return _cycleSource || {}; },
    loadCycleSource,
    // null until loadGroupHistory() has resolved (federal; the sidecar build.mjs ships)
    get groupHistory() { return _groupHist; },
    loadGroupHistory,
    // null until loadIssuesHistory() has resolved (federal)
    get issuesHistory() { return _issuesHist; },
    loadIssuesHistory,
    // the /public-opinion/ page's questions, on the same contract
    get oneOffs() { return _oneOffs || {}; },
    loadOneOffs, publicOpinionTopics, publicOpinionLatest, publicOpinionByRow, house, seatModel,
    pollCadence, subCadence,
    domain: { x0: mx(MONTHS[0]) - 0.06, x1: mx(MONTHS[MONTHS.length - 1]) + 0.04 },${JUR ? `
    // the jurisdiction this page covers (absent on the federal page)
    jur: ${steady(JUR)},` : ""}
  };
})();
`;
writeAtomic(DATA_ASSET, out);
/* Sidecar, inlined by build.mjs as an application/json block. Kept out of the
   JS module on purpose – see the note beside loadCycleSource above. */
/* the quarterly releases, for the polls table only: no model or chart reads this key */
for (const [year, rows] of Object.entries(QUARTERLIES)) if (cycleSource[year]) cycleSource[year].quarterlies = rows;
writeAtomic(CYCLE_SOURCE_ASSET, steady(cycleSource));
/* The /public-opinion/ page's sidecar (§8e); federal-only – the Vic build's
   client never mounts the page, and its AP_ONEOFF_SRC is null. */
if (!JUR) writeAtomic(ONEOFFS_ASSET, steady(oneOffsSource));
/* the past terms by group (§7gm GROUP_HIST): build.mjs ships it as the
   lazily fetched group-history sidecar; "null" when the model couldn't run */
if (!JUR) writeAtomic(GROUP_HIST_ASSET, steady(GROUP_HIST));
/* the issues' long view (§7hm ISSUES_HIST): the lazily fetched issues-history sidecar */
if (!JUR) writeAtomic(ISSUES_HIST_ASSET, steady(ISSUES_HIST));
