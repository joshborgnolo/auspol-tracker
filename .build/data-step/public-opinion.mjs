/* public-opinion.mjs: The change log and the public opinion questions. */
import fs from "node:fs";
import path from "node:path";
import { writeAtomic } from "../atomic-write.mjs";
import { FP_ON, FP_ON_BAND } from "../newtracker/flows.mjs";
import { stateOf, flowsOf, initChangelog, diffChangelog } from "../changelog.mjs";
import { readStores as readOneOffStores, buildPublicOpinion, HOUSES as PUBOP_HOUSES } from "../newtracker/public-opinion.mjs";
import { HOUSE_RENAMES } from "../newtracker/house-renames.mjs";
import { pollsterLabel } from "../dawn/poll-heading.mjs";
import { ROOT, JUR, FLOW, POLLS, fwLabel } from "./polls.mjs";
import { HL_DEFF, PRIMARY_KEYS, houseEffectM, onpubEffectM, synthEffectM, synthOnEffectM } from "./averages.mjs";
import { leaderNow, ppmMarginNow, ppmHMarginNow } from "./leaders.mjs";
import { DIR, directionOnlyPolls } from "./direction.mjs";
import { issuesOnlyPolls, directionNow } from "./issue-waves.mjs";
import { confidence, CONF_LANES, confidenceOnlyPolls } from "./confidence.mjs";
import { onSources } from "./switching.mjs";
import { individualPolls } from "./poll-rows.mjs";
import { hlNow, synthNow, synthChg } from "./latest.mjs";
import { altLatest } from "./flow-drift.mjs";
import { primaryNow, primaryChg } from "./primary-now.mjs";
import { demoTrend } from "./party-makeup.mjs";
import { OWN3, issues } from "./issues-model.mjs";
import { onImp, rivalLead } from "./headline.mjs";
import { LDM } from "./leader-model.mjs";

/* ---- 8d. the change log ---------------------------------------------------
   The Info tab's change log: what moved the two-party preferred estimate,
   and which statistical findings appeared or fell away. Since 2026-10-12
   (user: the log "doesn't log changes in net favorability, subpopulation
   primary vote, even primary vote, or pollster lean"; then "national
   direction", "issues") each poll entry also quotes the primaries, leader
   ratings and direction that moved and the polling houses' house effects,
   and the findings cover every measure carrying a month-on-month test plus
   the issues' best-party verdicts. Subgroup primaries stay out as figures –
   hundreds of small-sample cells – their significance breaks are already
   findings. State is computed
   every build, but appended to data/changelog.json ONLY on a real site
   refresh (AUSPOL_SITE_REFRESH=1 – refresh_site's federal builds), never on
   quiet refreshes: the state stays frozen at the last logged refresh, so an
   entry's "moved a → b" reads entry to entry, and a drift-only run leaves
   the tree untouched (a dirty tree is what makes the unattended jobs refuse
   their slot). Every other caller – npm test, probes, dev builds, /vic/ –
   just carries the committed entries through to the page. */
export const changelog = JUR ? null : (() => {
  let committed = { state: null, entries: [] };
  try { committed = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "changelog.json"), "utf8")); } catch { /* first ship: init below */ }
  const moves = {}, movesMeta = {};
  for (const [party, o] of Object.entries(demoTrend || {})) {
    for (const m of (o && o.moves) || []) {
      const k = `${party}|${m.set}|${m.group}`;
      moves[k] = m.dir > 0 ? 1 : -1;
      movesMeta[k] = { party, group: m.group, setLabel: m.setLabel, model: !!m.model,
        ...(Number.isFinite(m.r0) && Number.isFinite(m.r1) ? { r0: m.r0, r1: m.r1 } : {}) };
    }
  }
  const pollInfo = {};
  for (const p of POLLS) {
    pollInfo[`${p.date}|${p.pollster}`] = {
      name: p.pollster, label: pollsterLabel(p.pollster, p.date, p.dateStart),
      fw: p.fieldworkPending || !p.dateStart ? "fieldwork dates TBC" : fwLabel(p.dateStart, p.date),
      sample: p.sample ?? null,
      url: p.releaseUrl || p.url || null,
    };
  }
  const onNow = onImp ? onImp.a : (altLatest.alp_on ? altLatest.alp_on.a : null);
  const leadPair = rivalLead === "alp_on" ? "alp_on" : "alp_lnp";
  const leadBasis = rivalLead === "alp_on" ? (onImp ? "imp" : "pub") : (synthNow ? "imp" : "pub");
  /* the House effect column's figure on the headline's pairing and basis
     (the all-history snapshot the All polls table prints) */
  const leanHe = { "alp_on|imp": synthOnEffectM, "alp_on|pub": onpubEffectM, "alp_lnp|imp": synthEffectM, "alp_lnp|pub": houseEffectM }[`${leadPair}|${leadBasis}`];
  const lean = leanHe && typeof leanHe.snapshot === "function"
    ? { key: `${leadPair}|${leadBasis}`, v: Object.fromEntries(Object.entries(leanHe.snapshot(Infinity)).map(([h, o]) => [h, o.v])) }
    : null;
  /* every measure whose month-on-month move is significant, on the test
     its own panel reads: family|measure → ±1, and the label an entry names */
  const sig = {}, sigMeta = {};
  const putSig = (key, label, r) => {
    if (r && r.changeSig && r.chg) { sig[key] = r.chg > 0 ? 1 : -1; sigMeta[key] = label; }
  };
  const PRIM_LAB = { alp: "Labor’s", lnp: "the Coalition’s", grn: "the Greens’", onp: "One Nation’s", oth: "others’" };
  for (const k of PRIMARY_KEYS) putSig(`prim|${k}`, `${PRIM_LAB[k]} primary vote`, primaryChg && primaryChg[k]);
  const LEADERS = { alb: "Albanese", taylor: "Taylor", hanson: "Hanson" };
  const leaders = {};
  for (const [id, who] of Object.entries(LEADERS)) {
    for (const [metric, what] of [["net", "net approval"], ["fav", "net favourability"]]) {
      const r = leaderNow[`${id}_${metric}`];
      if (!r) continue;
      leaders[`${id}_${metric}`] = r.v;
      putSig(`lead|${id}_${metric}`, `${who}’s ${what}`, r);
    }
  }
  /* federally the model's lead among those who chose (§4m), the test the panel reads */
  putSig("ppm|alb_taylor", "Albanese’s preferred-PM margin over Taylor", LDM ? LDM.pnow.taylor && LDM.pnow.taylor.lead : ppmMarginNow);
  putSig("ppm|alb_hanson", "Albanese’s preferred-PM margin over Hanson", LDM ? LDM.pnow.hanson && LDM.pnow.hanson.lead : ppmHMarginNow);
  putSig("dir|net", "the right-track-minus-wrong-track net", directionNow);
  for (const it of (issues && issues.list) || []) {
    const lab = String(it.label || it.id).toLowerCase();
    putSig(`iss|${it.id}|imp`, `the share naming ${lab} a top-three issue`, it.imp);
    if (it.own) {
      for (const q of OWN3) {
        putSig(`iss|${it.id}|${q}`, `${PRIM_LAB[q]} share as the best party on ${lab}`,
          { chg: it.own.chg[q], changeSig: it.own.chgSig[q] });
      }
    }
  }
  /* the Who's trusted verdict per issue: the party that leads significantly
     as the best party, or "" where none does */
  const issLead = {}, issLabel = {};
  for (const it of (issues && issues.list) || []) {
    if (!it.own) continue;
    issLead[it.id] = it.own.leadSig ? it.own.lead : "";
    issLabel[it.id] = it.label || it.id;
  }
  for (const g of (onSources && onSources.series) || []) {
    const grp = g.label.replace(/ voters$/, "").replace(/^Other$/, "other");
    putSig(`onsrc|${g.id}`, `the share of One Nation’s gains drawn from 2025 ${grp} voters`, g.now);
    putSig(`onrate|${g.id}`, `the share of 2025 ${grp} voters now backing One Nation`, g.rate && g.rate.now);
  }
  const nextState = stateOf({
    lead: rivalLead === "alp_on"
      ? { pair: "alp_on", basis: onImp ? "imp" : "pub", alp: onNow }
      : { pair: "alp_lnp", basis: synthNow ? "imp" : "pub", alp: synthNow ? synthNow.alp : (hlNow ? hlNow.alp : null) },
    lead2pp: {
      alp_lnp: { basis: synthNow ? "imp" : "pub", alp: synthNow ? synthNow.alp : (hlNow ? hlNow.alp : null) },
      alp_on: { basis: onImp ? "imp" : "pub", alp: onNow },
    },
    imp: synthNow ? synthNow.alp : null,
    pub: hlNow && hlNow.alp != null ? hlNow.alp : null,
    on: onNow,
    momSig: !!(synthChg && synthChg.changeSig),
    flows: flowsOf(FLOW, FP_ON, FP_ON_BAND),
    polls: Object.keys(pollInfo),
    moves, movesMeta,
    prim: primaryNow ? Object.fromEntries(PRIMARY_KEYS.map((k) => [k, primaryNow[k]])) : null,
    leaders, lean, sig, sigMeta,
    dir: directionNow ? { right: directionNow.right, wrong: directionNow.wrong, net: directionNow.net } : null,
    issLead, issLabel,
    /* the four confidence gauges' latest printed readings (§5j): null when
       the file or a lane is absent – the log compares the field only when
       both sides carry it, so a state written before 2026-10-20 migrates
       with one widen entry */
    conf: confidence
      ? Object.fromEntries(CONF_LANES.map(([k]) => [k, confidence[k] && confidence[k].latest ? confidence[k].latest.v : null]))
      : null,
  });
  if (process.env.AUSPOL_SITE_REFRESH) {
    const iso = new Date().toLocaleDateString("sv-SE", { timeZone: "Australia/Sydney" });
    const file = path.join(ROOT, "data", "changelog.json");
    if (!committed.state) {
      const seeded = initChangelog(nextState, iso);
      writeAtomic(file, JSON.stringify(seeded, null, 2) + "\n");
      console.log(`changelog: seeded ${iso} (recording begins at ${seeded.state.lead ? seeded.state.lead.alp : "—"})`);
      return seeded.entries;
    }
    const d = diffChangelog(committed.state, committed.entries || [], nextState, iso, pollInfo, HOUSE_RENAMES);
    if (d.appended.length) {
      writeAtomic(file, JSON.stringify({ state: d.state, entries: d.entries }, null, 2) + "\n");
      console.log("changelog: +" + d.appended.map((e) => e.kind).join("+") + " →", d.appended.map((e) => e.text.length <= 72 ? e.text : e.text.slice(0, 69) + "…").join(" | "));
    } else {
      console.log("changelog: quiet refresh (state unchanged)");
    }
    return d.entries;
  }
  return committed.entries || [];
})();

/* ---- §8e Public opinion (/public-opinion/) ---------------------------------
   The /public-opinion/ page (the ☰ menu page that was the /ad-hocs/
   catalogue, and until 2026-10-21 /beyond-the-vote/): what the pollsters
   ask beyond voting intention, by topic.
   public-opinion.mjs reads the twelve hand-curated one-off stores
   (data/*-one-offs.json), files every question on adhoc-themes.mjs's topic
   map (an unmapped id throws, so a new wave fails the build rather than
   landing unsorted), and builds the page's trackers and cards with their
   figures and margin rules – the same design effect as the aggregate's, so a
   "level" on that page means what it means here. The static article in
   build.mjs reads this same payload. Federal only. */
/* The /public-opinion/ tracker dots open their wave's All-polls row when
   the wave sits behind one of the four emitted row sets. PUBOP_HOUSES maps
   each one-off store key to the pollster name its rows carry in the row
   sets ("RedBridge/Accent" for the redbridge store, "YouGov" and
   "SEC Newgate" for the news24 and secnewgate stores' short forms...), and
   a wave pairs with a row on (store key, fieldwork end) or, when the
   store's date is the release day beside the row's fieldwork end
   (Essential's direction catalogue runs a day behind the store), (store
   key, fieldwork start). Each key answers the row's exact client
   pollRowKey string and the archive facet its set opens on; the poll facet
   wins a wave two sets both hold */
const pubopRowKeys = new Map();
if (!JUR) {
  /* the emitted rows shed their source datum's dateStart, but Essential's
     store waves sit a day AFTER their poll/direction row (its direction
     catalogue runs a day behind the store), so the start-date key space
     needs the raw datum beside each row. Only the poll and direction row
     sets are readable this way – and only they can ever match a one-off
     store, so no other source is spanned */
  const pubopSrcStart = new Map();
  for (const src of [POLLS, DIR]) for (const p of src)
    if (p.dateStart) { const k = p.pollster + "|" + p.date; if (!pubopSrcStart.has(k)) pubopSrcStart.set(k, p.dateStart); }
  const rowSets = [[individualPolls, "twopp"], [directionOnlyPolls || [], "direction"], [issuesOnlyPolls || [], "issues"], [confidenceOnlyPolls || [], "confidence"]];
  for (const [storeKey, def] of Object.entries(PUBOP_HOUSES)) {
    for (const [rows, facet] of rowSets) {
      for (const r of rows) {
        if (r.pollster !== def.full && r.pollster !== def.short) continue;
        const pay = { rk: r.pollster + "|" + r.released, fk: facet };
        const ek = storeKey + "|e|" + r.released;
        if (!pubopRowKeys.has(ek)) pubopRowKeys.set(ek, pay);
        const ds0 = r.dateStart || pubopSrcStart.get(pay.rk);
        if (ds0) { const sk = storeKey + "|s|" + ds0; if (!pubopRowKeys.has(sk)) pubopRowKeys.set(sk, pay); }
      }
    }
  }
}
export const oneOffsSource = JUR ? null : buildPublicOpinion(readOneOffStores(ROOT), { deff: HL_DEFF, rowKeys: pubopRowKeys });
/* the page's count of topics, counted as its own topic list counts them
   (a topic with neither cards nor a list is left off): the main bundle's
   copy of it, for the page's dek and the More menu's line, which render
   before the sidecar has loaded, or without it */
export const publicOpinionTopics = oneOffsSource ? oneOffsSource.topics.filter((t) => t.blocks.length || t.more.length).length : null;
/* the catalogue's newest entry, on the same contract, for the More menu's
   "Latest entry" date beside its line: the max of every tracker's and
   listed question's publication date (`pub`), with the fieldwork dates
   (`last`/`wave`) beneath as the fallback for a store that files none - the
   figure names the day the reading reached the page, not the day fieldwork
   ended (ISO strings sort lexicographically) */
export const publicOpinionLatest = oneOffsSource
  ? oneOffsSource.topics
      .filter((t) => t.blocks.length || t.more.length)
      .flatMap((t) => [...t.blocks.map((b) => [b.pub, b.last, b.wave]), ...t.more.map((m) => [m.pub, m.last, m.wave])].flat())
      .filter(Boolean)
      .sort()
      .at(-1) ?? null
  : null;

/* the House as it stands, for the More menu's Election map line (/map/): who
   holds each seat today - the 2025 count's winners, then every change since
   (the Farrer by-election, members who changed party), read off the map's own
   committed data (map/data, built by .build/map/). Seats by party family as
   the map colours them (Community Strong with the independents), and how many
   seats have changed hands or party since the election. The Senate sits
   beside it (senate-now.json, the APH seating plan's party per senator), so
   the menu's figure can give the leader's share of each chamber. Federal
   only; null when the map's House data is absent */
export const house = (() => {
  if (JUR) return null;
  try {
    const res = JSON.parse(fs.readFileSync(path.join(ROOT, "map", "data", "res-2025.json"), "utf8"));
    const now = JSON.parse(fs.readFileSync(path.join(ROOT, "map", "data", "data-now.json"), "utf8"));
    const fam = (ab) => (ab === "ALP" ? "alp" : ["LP", "LNP", "NP", "CLP", "NAT", "LNQ"].includes(ab) ? "lnp" : ab === "GRN" ? "grn"
      : ab === "ON" || ab === "HAN" ? "onp" : ["IND", "", "NAFD", "CSA"].includes(ab) ? "ind" : "oth");
    const seats = { alp: 0, lnp: 0, grn: 0, onp: 0, ind: 0, oth: 0 };
    let changed = 0;
    for (const d of res.divs) {
      const won = d.c.find((c) => c[6]);
      const h = now.holders[d.n];
      const ab = h ? h.ab : won[1];
      if (h && (h.n !== won[0] || h.ab !== won[1])) changed++;
      seats[fam(ab)]++;
    }
    /* today's Senate, tallied on the same party families: its own try so a
       missing floor file costs only the Senate figure, never the House line */
    const senate = (() => {
      try {
        const sen = JSON.parse(fs.readFileSync(path.join(ROOT, "map", "data", "senate-now.json"), "utf8"));
        const s = { alp: 0, lnp: 0, grn: 0, onp: 0, ind: 0, oth: 0 };
        for (const m of sen.senators) s[fam(m.ab)]++;
        return { asOf: sen.asOf, total: sen.senators.length, seats: s };
      } catch (e) { console.warn("gen-data: the map's Senate data is unreadable (" + e.message + ")"); return null; }
    })();
    return { asOf: now.asOf, total: res.divs.length, seats, changed, ...(senate ? { senate } : {}) };
  } catch (e) { console.warn("gen-data: the map's House data is unreadable (" + e.message + ")"); return null; }
})();

/* the seat model's latest official run, for the More menu's Election model line (/model/, built by
   .build/analysis/seat-model and .build/model): its headline (written by the page's own rules,
   .build/model/views.mjs, and stored in the run), the leading parties' average seats and chances, and the
   date its polls run to. /vic/ quotes the Victorian run (the page's Victorian view); any other
   jurisdiction has none; null when the run is absent */
export const seatModel = (() => {
  const file = JUR ? (JUR.id === "vic" ? "seat-model-vic-2026.json" : null) : "seat-model-2028-nowcast.json";
  if (!file) return null;
  try {
    const r = JSON.parse(fs.readFileSync(path.join(ROOT, "data", file), "utf8"));
    const n = r.national;
    return { headline: n.headline || null, pollsTo: r.meta.window ? r.meta.window.to : r.meta.pollsTo || null, draws: r.meta.draws,
      expectedSeats: n.expectedSeats, mostSeats: n.mostSeats, majority: n.majority };
  } catch (e) { console.warn("gen-data: the seat model's run is unreadable (" + e.message + ")"); return null; }
})();
