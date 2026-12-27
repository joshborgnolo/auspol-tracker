/* changelog.mjs – the refresh change log behind the Info tab's "Change log"
   section. gen-data.mjs §8c computes the site's headline state on every
   build; a real site refresh (AUSPOL_SITE_REFRESH=1, set only by
   .build/git-push-main.sh's refresh_site) diffs it against the committed
   data/changelog.json and appends entries when something moved:
     - poll      — new waves landed, and what the 2PP estimate did
     - conf      — an economic-confidence gauge moved with a new release
                   (2026-10-20): the ANZ–Roy Morgan and Westpac–MI consumer
                   reads, Roy Morgan's and NAB's business confidence
     - flows     — the flows.mjs preference-flow assumptions changed
     - finding   — a statistical finding appeared or fell away (the Who
                   votes for whom proportionality breaks; the 2PP's own
                   month-on-month significance; since 2026-10-12 the same
                   month-on-month test on every measure that carries one –
                   the primaries, the leaders' ratings, preferred PM,
                   national direction, the issues, One Nation's sources)
   A poll entry also quotes, a → b since the last entry, the primary votes
   and leader ratings that moved and the polling houses' house effects.
     - lead      — Labor lost, or won back, the lead in the primary vote or
                   the two-party preferred (2026-12-09): set in large type
                   on the page. A tie at the top keeps the lead (Labor level
                   with the leader on the printed figures still leads); a
                   two-party reading of exactly 50.0 does too.
     - meta      — the headline pairing or basis switched
     - seed      — the day recording began
   Pure functions, no fs: gen-data hands in the parsed committed file and
   writes what comes back. Pinned by .build/test-changelog.mjs. */
import { createHash } from "node:crypto";

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const isoLabel = (iso) => `${+iso.slice(8, 10)} ${MONTH_SHORT[+iso.slice(5, 7) - 1]}`;
/* an entry's display date carries its year – the log outlives a year, and
   "12 Oct" alone stops saying which one (before 2026-10-12 it did) */
export const isoLabelYear = (iso) => `${isoLabel(iso)} ${iso.slice(0, 4)}`;
export const isoLabelLong = (iso) => `${+iso.slice(8, 10)} ${MONTH_LONG[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;

const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
const r1 = (v) => Math.round(v * 10) / 10;

export const PARTY_NAME = {
  alp: "Labor", lnp: "the Coalition", grn: "the Greens",
  onp: "One Nation", oth: "others", ind: "independents",
};
const pairName = (pair) => (pair === "alp_on" ? "Labor v One Nation" : "Labor v the Coalition");
const basisName = (basis) => (basis === "imp" ? "implied flows" : "published figures");

/* The flows summary, hashed so any change to flows.mjs's tables (the counted
   FLOW set, or the ALP-v-ON FP_ON set and its band) registers as a `flows`
   entry next refresh; the summary doubles as the entry text's figures. */
export function flowsOf(flow, fpOn, band) {
  const summary = {
    grn: r1(flow.grn * 100), onp: r1(flow.onp * 100), oth: r1(flow.oth * 100),
    on: { lnp: r1(fpOn.lnp * 100), grn: r1(fpOn.grn * 100), oth: r1(fpOn.oth * 100) },
    /* flows.mjs's FP_ON_BAND is per cell ({lnp, grn, oth}); a bare number
       is still read as one band for all three. Before 2026-10-12 the object
       was multiplied as a number – NaN, stored as null – so band edits never
       registered; diffChangelog compares bands only when both sides have
       one, so the old null state migrates without a phantom entry. */
    band: band == null ? null
      : typeof band === "number" ? r1(band * 100)
      : Object.fromEntries(["lnp", "grn", "oth"].filter((k) => band[k] != null).map((k) => [k, r1(band[k] * 100)])),
  };
  return { ...summary, hash: createHash("sha1").update(JSON.stringify(summary)).digest("hex").slice(0, 12) };
}

/* Canonical state. Everything is rounded at the boundary so a recomputation
   from identical data is byte-identical: identical state ⇒ no entries, and
   gen-data leaves the committed file untouched (quiet refreshes must not
   dirty the tree or the unattended jobs refuse to run). */
export function stateOf(raw) {
  return {
    lead: raw.lead && raw.lead.alp != null
      ? { pair: raw.lead.pair, basis: raw.lead.basis, alp: r1(raw.lead.alp) }
      : null,
    lead2pp: raw.lead2pp ? Object.fromEntries(Object.entries(raw.lead2pp)
      .filter(([, v]) => v && v.alp != null)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([pair, v]) => [pair, { basis: v.basis, alp: r1(v.alp) }])) : null,
    imp: raw.imp != null ? r1(raw.imp) : null,
    pub: raw.pub != null ? r1(raw.pub) : null,
    on: raw.on != null ? r1(raw.on) : null,
    momSig: !!raw.momSig,
    flows: raw.flows || null,
    polls: [...(raw.polls || [])].sort(),
    moves: Object.fromEntries(Object.entries(raw.moves || {}).sort(([a], [b]) => (a < b ? -1 : 1))),
    movesMeta: Object.fromEntries(Object.entries(raw.movesMeta || {}).sort(([a], [b]) => (a < b ? -1 : 1))),
    /* Since 2026-10-12. Each is null when the raw state has none, and the
       diff compares a field only when both sides carry it, so a state
       written before these existed migrates with one "start" entry rather
       than a burst of phantom moves.
         prim    — the headline primaries {alp, lnp, grn, onp, oth}
         leaders — the leader readouts {alb_net, taylor_fav, …}, as printed
         lean    — {key: "pair|basis", v: {house: lean}} – the House effect
                   column's figure on the headline's pairing and basis
         dir     — national direction {right, wrong, net}, as printed
         issLead — {issue: party} – who leads significantly as the best
                   party on each issue ("" where no one does: the Who's
                   trusted verdict), issLabel its name
         sig     — {measure: ±1} for each measure whose month-on-month move
                   is significant (its sign the move's), sigMeta its label
       Since 2026-10-20:
         conf    — the four confidence gauges' latest printed readings
                   {consumer, westpacConsumer, business, nabBusiness}, each
                   lane's published level (NAB stays its printed net balance,
                   not the panel's +100 shift) */
    prim: raw.prim ? sortObj(raw.prim, r1) : null,
    leaders: raw.leaders ? sortObj(raw.leaders, r1) : null,
    lean: raw.lean ? { key: raw.lean.key, v: sortObj(raw.lean.v, r1) } : null,
    dir: raw.dir ? { right: r1(raw.dir.right), wrong: r1(raw.dir.wrong), net: r1(raw.dir.net) } : null,
    issLead: raw.issLead ? sortObj(raw.issLead, (x) => x) : null,
    issLabel: raw.issLead ? sortObj(raw.issLabel || {}, (x) => x) : null,
    sig: raw.sig ? sortObj(raw.sig, (d) => (d > 0 ? 1 : -1)) : null,
    sigMeta: raw.sig ? sortObj(raw.sigMeta || {}, (x) => x) : null,
    conf: raw.conf ? sortObj(raw.conf, r1) : null,
  };
}
function sortObj(o, f) {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v != null)
    .sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, f(v)]));
}

/* `url` for a one-poll entry; `links` ([{name, url}], one per poll that has
   a release) when several polls land in one entry – a single link there
   named only the first */
const entry = (iso, kind, text, url, links) => ({
  date: iso, label: isoLabelYear(iso), kind, text,
  ...(url ? { url } : {}),
  ...(links && links.length ? { links } : {}),
});

/* Polls are known by "date|pollster" – polls.json carries no id – so a
   corrected end date or a house rename makes a key vanish and another
   appear. Pair each such appearance with a vanished key of the same house
   (the same name, or the name HOUSE_RENAMES maps the old one to) within
   CORRECTION_DAYS, nearest first: those are corrections, not new polls,
   and log nothing. What is left over is genuinely new. */
const CORRECTION_DAYS = 7;
export function newPollKeys(prevKeys, nextKeys, renames = {}) {
  const prev = new Set(prevKeys || []);
  const added = (nextKeys || []).filter((k) => !prev.has(k)).sort();
  const next = new Set(nextKeys || []);
  const gone = (prevKeys || []).filter((k) => !next.has(k));
  const split = (k) => { const i = k.indexOf("|"); return [k.slice(0, i), k.slice(i + 1)]; };
  const days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
  const used = new Set();
  return added.filter((k) => {
    const [d, house] = split(k);
    let best = null, bestGap = Infinity;
    for (const g of gone) {
      if (used.has(g)) continue;
      const [gd, gh] = split(g);
      if ((renames[gh] || gh) !== house) continue;
      const gap = days(d, gd);
      if (gap <= CORRECTION_DAYS && gap < bestGap) { best = g; bestGap = gap; }
    }
    if (best) { used.add(best); return false; }
    return true;
  });
}

export function initChangelog(nextState, iso) {
  const leadTxt = nextState.lead
    ? ` — the two-party preferred estimate is ${f1(nextState.lead.alp)} (${pairName(nextState.lead.pair)}, ${basisName(nextState.lead.basis)})`
    : "";
  return {
    state: nextState,
    entries: [entry(iso, "seed",
      `The change log starts here${leadTxt}.${standingText(nextState)} From today, every movement in these figures and every statistical finding that comes or goes is recorded here.`)],
  };
}

/* The confidence gauges (2026-10-20): display names in the lanes' panel
   order, and each lane's level as the house prints it – the three indexes
   to one decimal, NAB's net balance whole. Negatives take the log's minus
   sign, as a net leader rating does. */
const CONF_ORDER = ["consumer", "westpacConsumer", "business", "nabBusiness"];
const CONF_NAME = {
  consumer: "ANZ–Roy Morgan consumer confidence",
  westpacConsumer: "Westpac–MI consumer sentiment",
  business: "Roy Morgan business confidence",
  nabBusiness: "NAB business confidence",
};
const confFmt = (k, v) =>
  (v < 0 ? "−" : "") + (k === "nabBusiness" ? String(Math.round(Math.abs(v))) : f1(Math.abs(v)));
const confStanding = (conf) =>
  CONF_ORDER.filter((k) => conf[k] != null).map((k) => `${CONF_NAME[k]} ${confFmt(k, conf[k])}`).join("; ");

/* where everything the widened log follows stands (2026-10-12): the seed's
   opening reading, and the one-off entry a state written before the
   widening migrates with. "" for a state with none of it. */
function standingText(st) {
  if (!st.prim) return "";
  const P = st.prim, L = st.leaders || {};
  const prim = PRIM_ORDER.filter((k) => P[k] != null).map((k) => `${PRIM_NAME[k]} ${f1(P[k])}`).join(", ");
  const lead = LEADER_ORDER.filter((k) => L[k] != null).map((k) => `${leaderName(k)} ${sgn(L[k], f1)}`).join(", ");
  const D = st.dir;
  const IL = st.issLead || {};
  const leads = Object.keys(IL).filter((k) => IL[k]).map((k) => `${PRIM_NAME[IL[k]]} on ${issueName(st, k)}`);
  const sig = Object.keys(st.sig || {}).sort(sigOrder).map((k) => `${(st.sigMeta || {})[k] || k} (${st.sig[k] > 0 ? "up" : "down"})`);
  return ` Primary votes: ${prim}.` +
    (lead ? ` Leader ratings: ${lead}.` : "") +
    (D ? ` National direction: right track ${f1(D.right)}, wrong track ${f1(D.wrong)} (net ${sgn(D.net, f1)}).` : "") +
    (st.issLead ? (leads.length ? ` Leading significantly as the best party: ${leads.join("; ")}.` : " No party leads significantly as the best party on any issue.") : "") +
    (sig.length ? ` Moving significantly over the past month: ${sig.join("; ")}.` : " No measure is moving significantly over the past month.") +
    (st.conf ? ` Economic sentiment: ${confStanding(st.conf)}.` : "");
}

/* "moved 52.2 → 52.3", or "held at 52.3", or null when either side is
   missing (a basis that only just appeared has nothing to move FROM). */
const moveTxt = (a, b) => {
  if (a == null || b == null) return null;
  return f1(a) === f1(b) ? `held at ${f1(b)}` : `moved ${f1(a)} → ${f1(b)}`;
};
const leadClause = (prev, next) => {
  const t = prev && next && prev.pair === next.pair && prev.basis === next.basis ? moveTxt(prev.alp, next.alp) : null;
  if (!t) return next ? `the estimate reads ${f1(next.alp)} (${pairName(next.pair)}, ${basisName(next.basis)})` : null;
  return `the two-party preferred estimate ${t} (${pairName(next.pair)}, ${basisName(next.basis)})`;
};

/* The figures a poll entry quotes besides the 2PP (since 2026-10-12): every
   primary and leader rating that moved since the last entry, and each
   polling house's house effect. Null where nothing is there to say. */
const PRIM_ORDER = ["alp", "lnp", "onp", "grn", "oth"];
const PRIM_NAME = { alp: "Labor", lnp: "the Coalition", onp: "One Nation", grn: "the Greens", oth: "others" };
const LEADER_ORDER = ["alb_net", "alb_fav", "taylor_net", "taylor_fav", "hanson_net", "hanson_fav"];
export const leaderName = (k) => {
  const [who, metric] = k.split("_");
  return `${{ alb: "Albanese", taylor: "Taylor", hanson: "Hanson" }[who] || who}’s net ${metric === "fav" ? "favourability" : "approval"}`;
};
/* signed as the site prints a net or a lean: +3.0, −8.4, 0.0 */
const sgn = (v, f = (x) => String(x)) => (v > 0 ? "+" : v < 0 ? "−" : "") + f(Math.abs(v));
const primClause = (A, B) => {
  if (!A || !B) return null;
  const bits = PRIM_ORDER.filter((k) => A[k] != null && B[k] != null && f1(A[k]) !== f1(B[k]))
    .map((k) => `${PRIM_NAME[k]} ${f1(A[k])} → ${f1(B[k])}`);
  return bits.length ? `Primary votes: ${bits.join(", ")}.` : "Primary votes held.";
};
const leaderClause = (A, B) => {
  if (!A || !B) return null;
  const bits = LEADER_ORDER.filter((k) => A[k] != null && B[k] != null && f1(A[k]) !== f1(B[k]))
    .map((k) => `${leaderName(k)} ${sgn(A[k], f1)} → ${sgn(B[k], f1)}`);
  return bits.length ? `Leader ratings: ${bits.join(", ")}.` : null;
};
const dirClause = (A, B) => {
  if (!A || !B || (f1(A.right) === f1(B.right) && f1(A.wrong) === f1(B.wrong))) return null;
  const mv = (a, b) => (f1(a) === f1(b) ? `held at ${f1(b)}` : `${f1(a)} → ${f1(b)}`);
  return `National direction: right track ${mv(A.right, B.right)}, wrong track ${mv(A.wrong, B.wrong)} (net ${sgn(A.net, f1)} → ${sgn(B.net, f1)}).`;
};
const leanClause = (A, B, houses) => {
  if (!B || !houses.length) return null;
  const same = A && A.key === B.key;
  const s1 = (v) => sgn(v, f1);
  const bits = [...new Set(houses)].filter((h) => B.v[h] != null).map((h) => {
    const a = same ? A.v[h] : null, b = B.v[h];
    if (a == null) return `${h} ${s1(b)}`;
    return f1(a) === f1(b) ? `${h} held at ${s1(b)}` : `${h} ${s1(a)} → ${s1(b)}`;
  });
  if (!bits.length) return null;
  const [pair, basis] = B.key.split("|");
  return `House effect${bits.length > 1 ? "s" : ""} (${pairName(pair)}, ${basisName(basis)}; positive leans Labor): ${bits.join(", ")}.`;
};

const cap = (t) => t[0].toUpperCase() + t.slice(1);
const issueName = (st, k, alt) => String((st.issLabel || {})[k] || ((alt && alt.issLabel) || {})[k] || k).toLowerCase();

/* significance keys are "family|measure"; entries list the headline's
   inputs first */
const SIG_FAMILIES = ["prim", "lead", "ppm", "dir", "iss", "onsrc", "onrate"];
const sigOrder = (a, b) => {
  const fa = SIG_FAMILIES.indexOf(a.split("|")[0]), fb = SIG_FAMILIES.indexOf(b.split("|")[0]);
  return fa !== fb ? (fa < 0 ? 99 : fa) - (fb < 0 ? 99 : fb) : (a < b ? -1 : a > b ? 1 : 0);
};

/* Does Labor lead the primary vote? Level with the top on the printed
   figures counts as leading. Null when the state has no primaries. */
export function laborLeadsPrimary(prim) {
  if (!prim || prim.alp == null) return null;
  const top = Math.max(...PRIM_ORDER.filter((k) => prim[k] != null).map((k) => r1(prim[k])));
  return r1(prim.alp) >= top;
}
/* Labor's two-party lead: 50.0 or more on the printed figure, whichever
   pairing it is (each pairing's figure is Labor's share). */
export const laborLeads2pp = (lead) => (lead && lead.alp != null ? r1(lead.alp) >= 50 : null);
const primRank = (prim) => PRIM_ORDER.filter((k) => prim[k] != null).sort((a, b) => r1(prim[b]) - r1(prim[a]));
export function leadEntries(prevState, nextState, iso) {
  const out = [];
  const P = laborLeadsPrimary(prevState.prim), N = laborLeadsPrimary(nextState.prim);
  if (P != null && N != null && P !== N) {
    const pr = nextState.prim;
    const order = primRank(pr).map((k) => `${PRIM_NAME[k]} ${f1(pr[k])}`).join(", ");
    out.push({ ...entry(iso, "lead", N ? "Labor regains primary-vote lead" : "Labor loses primary-vote lead"),
      detail: N
        ? `Labor is level with or ahead of every other party on the primary vote again: ${order}.`
        : `Labor now trails ${primRank(pr).filter((k) => k !== "alp" && r1(pr[k]) > r1(pr.alp)).map((k) => PRIM_NAME[k]).join(" and ")} on the primary vote: ${order}.` });
  }
  /* Both pairings are tracked independently as soon as the new state has
     lead2pp. On its first appearance, the older imp/pub/on readings supply
     the comparison; otherwise a crossing on that very refresh would be lost. */
  const nextLeads = nextState.lead2pp
    ? Object.entries(nextState.lead2pp).map(([pair, L]) => ({ pair, ...L }))
    : nextState.lead ? [nextState.lead] : [];
  for (const L of nextLeads) {
    const mapped = nextState.lead2pp && prevState.lead2pp && prevState.lead2pp[L.pair];
    const legacy = !nextState.lead2pp ? null : L.pair === "alp_on" ? prevState.on : L.basis === "imp" ? prevState.imp : prevState.pub;
    const prev = mapped ? { pair: L.pair, ...mapped }
      : legacy != null ? { pair: L.pair, basis: L.basis, alp: legacy }
      : prevState.lead && prevState.lead.pair === L.pair ? prevState.lead : null;
    const p2 = laborLeads2pp(prev), n2 = laborLeads2pp(L);
    if (p2 == null || n2 == null || !prev || prev.basis !== L.basis || p2 === n2) continue;
    const v = pairName(L.pair).replace("Labor v ", "");
    out.push({ ...entry(iso, "lead", `Labor ${n2 ? "regains" : "loses"} two-party-preferred lead over ${v}`),
      party: n2 ? "alp" : L.pair === "alp_on" ? "onp" : "lnp",
      detail: `The two-party preferred estimate is ${f1(L.alp)} for Labor and ${f1(100 - L.alp)} for ${v} (${pairName(L.pair)}, ${basisName(L.basis)}).` });
  }
  return out;
}

/* prevState / nextState as canonicalised by stateOf; committed entries are
   returned in `entries` with any new ones appended. pollInfo maps each new
   poll's "date|pollster" key to { name, fw, sample, url }. */
export function diffChangelog(prevState, committed, nextState, iso, pollInfo = {}, renames = {}) {
  const appended = [];
  const addedKeys = newPollKeys(prevState.polls, nextState.polls, renames);

  /* the first refresh after the log widened (2026-10-12): say so once, with
     where everything stands, rather than logging every figure as a move */
  if (!prevState.prim && nextState.prim) {
    appended.push(entry(iso, "seed",
      "From today the log also records the primary votes, the leaders’ ratings, national direction and the house effect of each pollster that publishes, " +
      "every measure whose month-on-month move becomes, or stops being, statistically significant, and changes in which party leads significantly as the best on each issue." +
      standingText(nextState)));
  }

  /* the first refresh after the confidence gauges joined (2026-10-20):
     likewise one entry with where each gauge stands */
  if (!prevState.conf && nextState.conf) {
    appended.push(entry(iso, "seed",
      "From today the log also records the four published economic-confidence gauges as each new release moves them: " +
      confStanding(nextState.conf) + "."));
  }

  /* the headline pairing or its basis switched */
  if (prevState.lead && nextState.lead &&
      (prevState.lead.pair !== nextState.lead.pair || prevState.lead.basis !== nextState.lead.basis)) {
    if (prevState.lead.pair !== nextState.lead.pair) {
      appended.push(entry(iso, "meta",
        `The headline pairing is now ${pairName(nextState.lead.pair)} (it was ${pairName(prevState.lead.pair)}); the estimate reads ${f1(nextState.lead.alp)} (${basisName(nextState.lead.basis)}).`));
    } else {
      appended.push(entry(iso, "meta",
        `The headline two-party figure is now on ${basisName(nextState.lead.basis)} (it was on ${basisName(prevState.lead.basis)}); the estimate reads ${f1(nextState.lead.alp)}.`));
    }
  }

  /* the preference-flow assumptions moved: every figure that changed,
     both tables, then what the headline did (and the implied Labor v the
     Coalition figure too when the headline is another pairing and the
     counted table moved). Decided on the figures, not the hash, so a
     change of the state's own shape never logs an empty update. */
  if (prevState.flows && nextState.flows && prevState.flows.hash !== nextState.flows.hash) {
    const A = prevState.flows, B = nextState.flows, bits = [];
    const cmp = (a, b, lab, unit = "%") => {
      if (a != null && b != null && f1(a) !== f1(b)) bits.push(`${lab} ${f1(a)}${unit} → ${f1(b)}${unit}`);
    };
    for (const [k, lab] of [["grn", "Greens voters’ preferences to Labor"], ["onp", "One Nation voters’ preferences to Labor"], ["oth", "other voters’ preferences to Labor"]]) cmp(A[k], B[k], lab);
    const classicMoved = bits.length > 0;
    for (const [k, lab] of [["lnp", "Coalition"], ["grn", "Greens"], ["oth", "other"]]) {
      cmp(A.on && A.on[k], B.on && B.on[k], `${lab} voters’ preferences to Labor over One Nation`);
    }
    const bandOf = (b, k) => (b == null ? null : typeof b === "number" ? b : b[k]);
    if (A.band != null && B.band != null) {
      for (const [k, lab] of [["lnp", "Coalition"], ["grn", "Greens"], ["oth", "other"]]) {
        const a = bandOf(A.band, k), b = bandOf(B.band, k);
        if (a != null && b != null && f1(a) !== f1(b)) bits.push(`the doubt allowed on ${lab} voters’ flow to Labor over One Nation ±${f1(a)} → ±${f1(b)} points`);
      }
    }
    if (bits.length) {
      /* polls landing the same refresh move the estimate too, so the poll
         entry reports the move (once, crediting this update) and this one
         lists the figures alone */
      const lead = addedKeys.length ? null : leadClause(prevState.lead, nextState.lead);
      const headlineIsClassicImp = nextState.lead && nextState.lead.pair === "alp_lnp" && nextState.lead.basis === "imp";
      const imp = !addedKeys.length && classicMoved && !headlineIsClassicImp && prevState.imp != null && nextState.imp != null
        ? ` The implied-basis Labor v the Coalition estimate ${moveTxt(prevState.imp, nextState.imp)}.` : "";
      appended.push(entry(iso, "flows",
        `The preference-flow assumptions were updated: ${bits.join("; ")}.` +
        (lead ? ` ${lead[0].toUpperCase()}${lead.slice(1)}.` : "") + imp));
    }
  }

  /* polls added since the last logged state (addedKeys, above: corrections
     already paired off) */
  if (addedKeys.length) {
    const ps = addedKeys.map((k) => pollInfo[k] ||
      { name: (k.split("|")[1] || k), fw: null, sample: null, url: null });
    /* gen-data's fw is either a range ("8–10 Oct") or the whole phrase
       "fieldwork dates TBC" – prefix only the range */
    const shown = (p) => p.label || p.name;   // the name a reader sees; `name` is the stored one
    const descr = (p) => shown(p) + (p.fw
      ? ` (${/^fieldwork\b/.test(p.fw) ? p.fw : `fieldwork ${p.fw}`}${p.sample != null ? `, n=${p.sample.toLocaleString("en-AU")}` : ""})`
      : "");
    const flowsToo = appended.some((e) => e.kind === "flows");
    const clause0 = leadClause(prevState.lead, nextState.lead);
    const clause = clause0 && flowsToo ? `${clause0}, with the preference-flow update the same day` : clause0;
    const figs = [
      primClause(prevState.prim, nextState.prim),
      leaderClause(prevState.leaders, nextState.leaders),
      dirClause(prevState.dir, nextState.dir),
      leanClause(prevState.lean, nextState.lean, ps.map((p) => p.name)),
    ].filter(Boolean);
    const text = (ps.length === 1
      ? `${descr(ps[0])} added` + (clause ? ` — ${clause}.` : ".")
      : `${ps.length} polls added — ${ps.map(descr).join("; ")}` + (clause ? ` — ${clause}.` : ".")) +
      figs.map((t) => ` ${t}`).join("");
    if (ps.length === 1) appended.push(entry(iso, "poll", text, ps[0].url || null));
    else appended.push(entry(iso, "poll", text, null, ps.filter((p) => p.url).map((p) => ({ name: shown(p), url: p.url }))));
  }

  /* the leads (2026-12-09): one entry per lead that changed hands, after the
     poll entry that moved it so the newest-first page sets it on top. Decided
     on the printed one-decimal figures, ties at the top counting as leading. */
  appended.push(...leadEntries(prevState, nextState, iso));

  /* a confidence gauge moved (2026-10-20): one entry a refresh naming every
     lane that moved, each a → b since the last logged reading. A lane that
     prints its previous level again is no entry; a lane arriving later
     (absent from the old state) reads as a level, not a move. */
  if (prevState.conf && nextState.conf) {
    const A = prevState.conf, B = nextState.conf;
    const bits = CONF_ORDER.map((k) => {
      const a = A[k], b = B[k];
      if (b == null) return null;                                  // the lane lapsed: say nothing
      if (a == null) return `${CONF_NAME[k]} ${confFmt(k, b)}`;    // a lane new to the log
      return f1(a) === f1(b) ? null : `${CONF_NAME[k]} ${confFmt(k, a)} → ${confFmt(k, b)}`;
    }).filter(Boolean);
    if (bits.length) appended.push(entry(iso, "conf", `Economic sentiment: ${bits.join("; ")}.`));
  }

  /* the two-party's month-on-month significance flipped */
  if (prevState.momSig !== nextState.momSig) {
    appended.push(entry(iso, "finding", nextState.momSig
      ? "The two-party preferred’s move over the past month is now statistically significant (implied basis)."
      : "The two-party preferred’s month-on-month move is no longer statistically significant (implied basis)."));
  }

  /* every other measure's month-on-month significance (since 2026-10-12):
     a flip of direction ends one finding and starts another, as the Who
     votes for whom breaks do below */
  if (prevState.sig && nextState.sig) {
    const A = prevState.sig, B = nextState.sig;
    const labelOf = (k) => nextState.sigMeta[k] || (prevState.sigMeta || {})[k] || k;
    const ended = (k) => entry(iso, "finding",
      `The month-on-month ${A[k] > 0 ? "rise" : "fall"} in ${labelOf(k)} is no longer statistically significant.`);
    const began = (k) => entry(iso, "finding",
      `The ${B[k] > 0 ? "rise" : "fall"} in ${labelOf(k)} over the past month is now statistically significant.`);
    const keys = [...new Set([...Object.keys(A), ...Object.keys(B)])].sort(sigOrder);
    for (const k of keys) {
      if (A[k] === B[k]) continue;
      if (A[k] != null) appended.push(ended(k));
      if (B[k] != null) appended.push(began(k));
    }
  }

  /* who leads significantly as the best party on each issue (the Who's
     trusted verdict) changed hands, appeared or lapsed */
  if (prevState.issLead && nextState.issLead) {
    const A = prevState.issLead, B = nextState.issLead;
    for (const k of Object.keys(B)) {
      if (A[k] == null || A[k] === B[k]) continue;    // an issue new to the panel has no verdict to change
      const issue = issueName(nextState, k, prevState);
      const a = A[k] ? PRIM_NAME[A[k]] : null, b = B[k] ? PRIM_NAME[B[k]] : null;
      appended.push(entry(iso, "finding", b
        ? `${cap(b)} now leads significantly as the best party on ${issue}` + (a ? `, taking over from ${a}.` : ".")
        : `No party leads significantly as the best party on ${issue} any more (${a} did).`));
    }
  }

  /* Who votes for whom relative-move findings came or went */
  const prevMoves = prevState.moves || {}, nextMoves = nextState.moves || {};
  const metaOf = (k) => nextState.movesMeta[k] || prevState.movesMeta[k] || {};
  /* demoTrend's set labels mix "Education" and "By state" forms - the parenthesis
     wants the bare dimension name either way */
  const whoOf = (k) => {
    const m = metaOf(k);
    const party = PARTY_NAME[m.party] || m.party || k.split("|")[0];
    const set = m.setLabel ? m.setLabel.toLowerCase().replace(/^by /, "") : null;
    const who = `${m.group || k.split("|")[2] || "?"}${set ? ` voters (by ${set})` : " voters"}`;
    return { party, who, model: m.model, r0: m.r0, r1: m.r1 };
  };
  const moveFinding = (k, dir, present) => {
    const { party, who, model, r0, r1 } = whoOf(k);
    const period = model === false ? "over the measured period" : "since polling day";
    const ratio = present && Number.isFinite(r0) && Number.isFinite(r1)
      ? ` (${r0.toFixed(2)}× → ${r1.toFixed(2)}× the national share)` : "";
    return `${who} ${present ? "now" : "no longer"} show a significant move ${dir > 0 ? "toward" : "away from"} ${party} relative to all voters ${period}${ratio}.`;
  };
  for (const k of Object.keys(nextMoves).sort()) {
    const dir = nextMoves[k];
    if (prevMoves[k] === dir) continue;
    if (prevMoves[k] != null) {
      /* a direction flip: the old finding ended and a new one began */
      appended.push(entry(iso, "finding", moveFinding(k, prevMoves[k], false)));
    }
    appended.push(entry(iso, "finding", moveFinding(k, dir, true)));
  }
  for (const k of Object.keys(prevMoves).sort()) {
    if (nextMoves[k] != null) continue;
    appended.push(entry(iso, "finding", moveFinding(k, prevMoves[k], false)));
  }

  return {
    state: nextState,
    entries: [...committed, ...appended],
    appended,
  };
}
