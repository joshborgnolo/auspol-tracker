/* share-card.mjs: what the share card (assets/auspol-card.png) says, worked out from the dataset. make-card.js
   draws the card and render-card.mjs photographs it; build.mjs compares the figures here with the ones the card
   was drawn for, and says when it needs redrawing.

   grab(name) reads one table of the dataset. */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const HERE = import.meta.dirname;

/* the headline figure is the one worked out from primary votes at fixed preference flows (synthLatest), where
   there is one; the pollsters' own figures come along as pub */
export const headlineView = (L, S) => {
  const v = (S && S.alp != null)
    ? { ...L,
        alp2pp: S.alp, lnp2pp: S.lnp, alp2ppCi95: S.ci95, alp2ppNEff: S.nEff,
        alp2ppPrev: S.prev != null ? S.prev : L.alp2ppPrev, changeSig: S.changeSig,
        method: { ...L.method, nPolls: S.n },
        basis: "imp",
        pub: { alp2pp: L.alp2pp, lnp2pp: L.lnp2pp, alp2ppCi95: L.alp2ppCi95 } }
    : { ...L, basis: "pub",
        pub: { alp2pp: L.alp2pp, lnp2pp: L.lnp2pp, alp2ppCi95: L.alp2ppCi95 } };
  /* Fail closed on a missing interval: downstream interpolations print it
     raw ("±null" into the meta description) or crash mid-template
     (toFixed on null), and only some of them do the noisier thing. */
  if (v.alp2ppCi95 == null)
    throw new Error("headline interval missing: alp2ppCi95 is null (basis " + v.basis + ")");
  return v;
};

/* The contest the card quotes. The card draws Labor against the rival the
   site leads with - gen-data's rivalLead, the margin-gated ruling over the
   implied series that also picks the hero's contest and the favicon's
   needle. When that rival is One Nation the figures are latest.onImp's
   (the pairing's only quoted level; its ± is the margin of the polls'
   sampling interval and the flow table's range), and the pollsters' published head-to-heads the
   only fallback. make-card.js's Q builds this same view from the same
   dataset - the two must never disagree about what the card says, or the
   stamp below calls a current card stale. */
export function cardContest(grab) {
  const L = grab("latest"), S = grab("synthLatest"), alt = grab("altLatest");
  /* the ladder's margins: the latest month's 95% intervals, as the
     primary-vote panel's level test reads them */
  const AP = grab("aggPrimary");
  const hv = { ...headlineView(L, S), primCi: (AP[AP.length - 1] || {}).ci || {} };
  const onImp = L.onImp && L.onImp.a != null ? L.onImp : null;
  const onPub = alt && alt.alp_on && alt.alp_on.a != null ? alt.alp_on : null;
  if (L.rivalLead !== "alp_on" || (!onImp && !onPub))
    return { ...hv, vs: "lnp", oppLab: "Coalition" };
  const s = onImp || onPub;
  return { ...hv, vs: "onp", oppLab: "One Nation",
           alp2pp: s.a, lnp2pp: s.b,
           alp2ppCi95: onImp ? (s.ci95 != null ? s.ci95 : s.band) : s.ci95,
           alp2ppPrev: s.aPrev, changeSig: !!s.changeSig,
           method: { ...hv.method, nPolls: s.n },
           basis: onImp ? "imp" : "pub" };
}
/* The card's figure block: everything the scoreboard prints, in exactly the
   shape and key order make-card.js stamps into assets/auspol-card.json –
   mirror any change in both files. The two-party score and its verdict, the
   month's move, the basis, the date, the ladder's inputs (the five
   primaries and their margins, slash-joined in CARD_IDS order), and the
   next election's latest date, which sets the month's /N; the places and
   ties follow from those. Written out as a machine-readable sidecar so
   render-card's staleness gate (and any future consumer) reads it here
   instead of string-splitting the dataset asset the way grabLatest does. */
const CARD_IDS = ["alp", "lnp", "grn", "onp", "oth"];
/* The card's design, last in the block: a hash of make-card.js and its face,
   so a redesign redraws the card and moves the og:image ?v= key even when no
   figure has moved. render-card.mjs adds it to the stamp from the same two
   files (make-card.js itself can't see its own source). */
const CARD_DESIGN = crypto.createHash("sha1")
  .update(fs.readFileSync(path.join(HERE, "make-card.js")))
  .update(fs.readFileSync(path.join(HERE, "fonts", "doto-card.woff2")))
  .digest("hex").slice(0, 8);
export function cardFigs(L) {
  return { vs: L.vs, alp: L.alp2pp.toFixed(1), lnp: L.lnp2pp.toFixed(1),
           ci: L.alp2ppCi95.toFixed(1),
           mom: (L.alp2pp - (L.alp2ppPrev != null ? L.alp2ppPrev : L.alp2pp)).toFixed(1),
           sig: !!L.changeSig,
           basis: L.basis,
           date: L.publishedISO,
           prim: CARD_IDS.map((id) => (L.primary[id] != null ? L.primary[id].toFixed(1) : "-")).join("/"),
           pci: CARD_IDS.map((id) => (L.primCi[id] != null ? (+L.primCi[id]).toFixed(1) : "-")).join("/"),
           due: L.nextElectionDue || "",
           design: CARD_DESIGN };
}
/* The scoreboard in words, for og:image:alt, built from a fig block so the
   alt can follow whichever card was drawn. The verdict and the ladder's
   level groups are make-card.js's, in sentences: a lead no bigger than its
   margin is too close to call, and a party joins the group above it while
   the gap to that group's first party is inside their margins combined. */
export function cardAltOf(f, stampISO) {
  const NAME = { alp: "Labor", lnp: "Coalition", grn: "Greens", onp: "One Nation", oth: "Others" };
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August",
                  "September", "October", "November", "December"];
  const rival = f.vs === "onp" ? "One Nation" : "Coalition";
  const lead = +(f.alp - f.lnp).toFixed(1), margin = +(2 * f.ci).toFixed(1);
  const who = lead > 0 ? "Labor" : rival, by = Math.abs(lead).toFixed(1), pm = "±" + margin.toFixed(1);
  const verdict = Math.abs(lead) > margin ? `${who} ahead by ${by}, outside the ${pm} margin`
    : lead ? `too close to call, ${who}\u2019s ${by}-point lead inside the ${pm} margin`
    : `level, inside the ${pm} margin`;
  const [y, m, d] = String(f.date || stampISO || "").split("-").map(Number);
  const when = d ? ` for ${d} ${MONTHS[m - 1]} ${y}` : "";
  let ladder = "";
  if (f.prim && f.pci) {
    const v = f.prim.split("/"), c = f.pci.split("/");
    const rows = CARD_IDS.map((id, i) => ({ id, v: +v[i], ci: +c[i] || 0 }))
      .filter((r) => !Number.isNaN(r.v)).sort((p, q) => q.v - p.v);
    const groups = [];
    rows.forEach((r) => {
      const g = groups[groups.length - 1];
      if (g && g[0].v - r.v < Math.hypot(g[0].ci, r.ci)) g.push(r); else groups.push([r]);
    });
    const list = (a) => a.length < 3 ? a.join(" and ") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
    ladder = " First preferences: " + groups.map((g) => list(g.map((r) => `${NAME[r.id]} ${r.v.toFixed(1)}`))
      + (g.length > 1 ? ", level inside the margin" : "")).join("; ") + ".";
  }
  return `auspol tracker scoreboard${when}. Two-party preferred${f.basis === "imp" ? " on implied preference flows" : ""}: `
    + `Labor ${f.alp}, ${rival} ${f.lnp}, ${verdict}.${ladder}`;
}
