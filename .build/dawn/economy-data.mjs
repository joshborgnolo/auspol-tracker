/* The economy page's figures (/dawn/economy/), the main site's Economic sentiment section: the
   same releases (D.confidence), monthly histories (D.confDeep), past-term band (D.confHistory) and
   ABS and OECD series (D.macro). Nothing is estimated beyond the main site's own line:

   - A confidence gauge's line is its releases and, before its release file opens, its monthly
     history, through one symmetric half-life kernel (14 days for ANZ–Roy Morgan's weekly index,
     60 for the monthly ones), as rd-panels RdConfidence builds it. NAB's net balance is drawn 100
     points up and DemosAU's 50-neutral index doubled, so every gauge's neutral is the 100 line;
     every figure printed is the house's own.
   - The macro series are the prints, joined as they are.

   The heads, by rule:
   - Consumers: the average of ANZ–Roy Morgan's last four weekly readings against its monthly
     history since 1973. At or below the lowest month on record: "at its lowest on record"; within
     5 points of it: "close to the record low it set in <month>" (the weekly index's own noise is
     about 2 points a week); else "the weakest since <month>" when no month in the last year was
     lower; else on which side of neutral it sits.
   - Businesses: both surveys' latest below neutral, both above, or split.
   - Inflation: the latest monthly annual rate against the Reserve Bank's 2–3% band.
   - Living standards: the latest annual change of the picked measure, as printed; inequality, the
     latest HILDA reading.
   - Unemployment: risen or fallen when the rate is 0.4 points or more from a year earlier (it is a
     sample estimate, and a smaller gap is not read as a move), else about where it was. */

export const MONF = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MON = MONF.map((m) => m.slice(0, 3));
export const isoX = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  const len = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 366 : 365;
  return y + (Date.UTC(y, m - 1, d || 1) - Date.UTC(y, 0, 1)) / 86400000 / len;
};
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
const r4 = (v) => Math.round(v * 10000) / 10000;
const f1 = (v) => (v < 0 ? "−" : "") + Math.abs(v).toFixed(1);
const monthYear = (ym) => MONF[+ym.slice(5, 7) - 1] + " " + ym.slice(0, 4);
/* "April", or "April 2020" when it isn't this year */
const monthNear = (ym, asOf) => MONF[+ym.slice(5, 7) - 1] + (ym.slice(0, 4) === asOf.slice(0, 4) ? "" : " " + ym.slice(0, 4));
const dayWords = (iso) => +iso.slice(8, 10) + " " + MON[+iso.slice(5, 7) - 1] + " " + iso.slice(0, 4);
const quarterWords = (iso) => ({ "03": "March", "06": "June", "09": "September", "12": "December" })[iso.slice(5, 7)] + " quarter " + iso.slice(0, 4);
const fy = (iso) => +iso.slice(0, 4) - 1 + "–" + iso.slice(2, 4);

export const CONF_LANES = [
  { k: "consumer", view: "consumer", name: "ANZ–Roy Morgan", abbr: "ANZ–RM", color: "var(--kb)", hl: 14, shift: 0, scale: 1 },
  { k: "westpacConsumer", view: "consumer", name: "Westpac–MI", abbr: "Westpac", color: "var(--bt)", hl: 60, shift: 0, scale: 1 },
  { k: "demosauConsumer", view: "consumer", name: "DemosAU", abbr: "DemosAU", color: "var(--ink2)", hl: 60, shift: 0, scale: 2 },
  { k: "business", view: "business", name: "Roy Morgan", abbr: "Roy M.", color: "var(--kb)", hl: 60, shift: 0, scale: 1 },
  { k: "nabBusiness", view: "business", name: "NAB", abbr: "NAB", color: "var(--bt)", hl: 60, shift: 100, scale: 1 },
];

/* the main site's kernel: a symmetric half-life average over the raw readings, read at each */
export function smooth(pts, halfLifeDays) {
  const decay = Math.LN2 / (halfLifeDays / 365.25);
  return pts.map((p) => {
    let ws = 0, wt = 0;
    for (const q of pts) {
      const w = Math.exp(-decay * Math.abs(q.x - p.x));
      if (w < 0.02) continue;
      ws += w; wt += w * q.v;
    }
    return { x: p.x, v: wt / ws };
  });
}

/* one gauge's line: its monthly history before the steady run of releases, then the releases, one
   kernel over both (rd-panels laneData: a gap of over a quarter hands the months back to history) */
export function confLine(spec, series, deep) {
  const plot = (v) => v * spec.scale + spec.shift;
  const P = series.polls;
  let s0 = 0;
  if (deep && deep.length > 1) for (let i = 1; i < P.length; i++) if (P[i].x - P[i - 1].x > 0.25) s0 = i;
  const live = P.slice(s0), live0 = live[0].x;
  const hist = deep && deep.length > 1 ? deep.map((r) => ({ x: +r.ym.slice(0, 4) + (+r.ym.slice(5, 7) - 1) / 12, v: r.v })).filter((p) => p.x < live0) : [];
  const all = smooth((hist.length > 1 ? hist : []).concat(live), spec.hl);
  return {
    line: all.map((p) => [r4(p.x), r2(plot(p.v))]),
    dots: P.map((p) => [r4(p.x), r2(plot(p.v)), p.v, p.released, p.dateLabel || ""]),
  };
}

const lane = (rows, o) => (rows && rows.length ? { ...o, line: rows.map((r) => [r4(isoX(r.date)), r2(r.v * (o.mul || 1))]), dates: rows.map((r) => r.date) } : null);
const yearBefore = (rows, iso) => { const want = (+iso.slice(0, 4) - 1) + iso.slice(4, 7); return rows.find((r) => r.date.slice(0, 7) === want) || null; };

/* ---------- the heads ---------- */
export function consumerHead(polls, deep, asOf) {
  const last = polls.slice(-4), now = last.reduce((s, p) => s + p.v, 0) / last.length;
  const months = deep.filter((r) => r.ym < asOf.slice(0, 7));
  const low = months.reduce((m, r) => (r.v < m.v ? r : m), months[0]);
  if (now <= low.v) return "Consumer confidence is at its lowest on record";
  if (now - low.v <= 5) return "Consumer confidence is close to the record low it set in " + monthNear(low.ym, asOf);
  const lower = [...months].reverse().find((r) => r.v <= now);
  const yearAgo = (+asOf.slice(0, 4) - 1) + asOf.slice(4, 7);
  if (lower && lower.ym < yearAgo) return "Consumer confidence is the weakest since " + monthYear(lower.ym);
  return now < 100 ? "Pessimists still outnumber optimists among consumers" : "Optimists outnumber pessimists among consumers";
}
export function businessHead(rm, nab) {
  const a = rm < 100, b = nab < 0;
  if (a && b) return "Pessimists lead among businesses on both surveys";
  if (!a && !b) return "Optimists lead among businesses on both surveys";
  return "The two business surveys fall either side of neutral";
}
export function inflationHead(v) {
  return "Inflation is " + f1(v) + "%, " + (v > 3 ? "above" : v < 2 ? "below" : "within") + " the Reserve Bank’s 2–3% target";
}
export const LIVING = [
  { id: "hhdi", chip: "Household income", the: "Real household income per person", k: "hhdi", oecd: [], q: true },
  { id: "earn", chip: "Earnings", the: "Real full-time weekly earnings", k: "aweReal", oecd: [["oecdWageMed", "OECD median wage"]] },
  { id: "gdppc", chip: "GDP per person", the: "Real GDP per person", k: "gdppc", oecd: [["oecdGdppc", "OECD"]], q: true },
  { id: "prod", chip: "Productivity", the: "Productivity, GDP per hour worked,", k: "prod", oecd: [["oecdProdMed", "OECD median per worker"]], q: true },
];
export function livingHead(the, v) {
  const pl = /earnings/.test(the);
  if (Math.abs(v) < 0.05) return the + (pl ? " are" : " is") + " unchanged on a year earlier";
  return the + (pl ? " are " : " is ") + (v > 0 ? "up " : "down ") + f1(Math.abs(v)) + "% on a year earlier";
}
export const giniHead = (r) => "Income inequality was " + r.v.toFixed(3) + " on HILDA’s latest reading, for " + fy(r.date);
export const UNEMP_MOVE = 0.4;
export function unempHead(rows) {
  const now = rows.at(-1), then = yearBefore(rows, now.date);
  const d = then ? r1(now.v - then.v) : 0;
  if (then && Math.abs(d) >= UNEMP_MOVE) return "Unemployment has " + (d > 0 ? "risen" : "fallen") + " to " + f1(now.v) + "%, from " + f1(then.v) + "% a year earlier";
  return "Unemployment is " + f1(now.v) + "%, about where it was a year earlier";
}

export function economyData(D, base) {
  const M = D.confidence, X = D.macro;
  const lanes = (view) => CONF_LANES.filter((s) => s.view === view && M[s.k] && M[s.k].polls.length)
    .map((s) => ({ id: s.k, name: s.name, abbr: s.abbr, color: s.color, shift: s.shift, scale: s.scale,
      ...confLine(s, M[s.k], D.confDeep && D.confDeep[s.k]) }));
  const band = (k) => {
    const h = D.confHistory && D.confHistory[k];
    return h && h.band && h.band.length ? h.band.map((r) => [r.m, r.mean, r.q1, r.q3]) : null;
  };
  const bandTerms = (k) => ((D.confHistory && D.confHistory[k] && D.confHistory[k].terms) || []).length;
  const terms = base.terms, election = base.election;
  /* the newest release of any gauge, for the opening line */
  const newest = CONF_LANES.map((s) => M[s.k] && { name: s.name, r: M[s.k].latest }).filter((q) => q && q.r)
    .reduce((a, b) => (!a || b.r.released > a.r.released ? b : a), null);
  const asOf = [base.asOf, newest ? newest.r.released : ""].sort().at(-1);

  const cpiLatest = X.cpiMonthly.rows.at(-1), unemp = X.unemp.rows.at(-1), hh = X.hhdi.rows.at(-1);
  const monthOf = (iso) => MON[+iso.slice(5, 7) - 1] + " " + iso.slice(0, 4);
  const hero = {
    gauges: [
      ["consumer", "Consumers", "ANZ–Roy Morgan", 100, "weekly"],
      ["westpacConsumer", "Consumers", "Westpac–MI", 100, "monthly"],
      ["demosauConsumer", "Consumers", "DemosAU", 50, "monthly"],
      ["business", "Businesses", "Roy Morgan", 100, "monthly"],
      ["nabBusiness", "Businesses", "NAB", 0, "monthly"],
    ].filter(([k]) => M[k] && M[k].latest).map(([k, who, house, neutral]) => {
      const L = M[k].latest, spec = CONF_LANES.find((s) => s.k === k);
      /* points from neutral on the shared 100 scale */
      return { who, house, v: L.v, neutral, off: r1(L.v * spec.scale + spec.shift - 100), released: L.released,
        said: (k === "nabBusiness" ? (L.v > 0 ? "+" : L.v < 0 ? "−" : "") + Math.abs(L.v) : L.v.toFixed(1)) };
    }),
    stats: [
      { v: f1(cpiLatest.v) + "%", label: "inflation", when: "year to " + monthOf(cpiLatest.date), to: "inflation" },
      { v: f1(unemp.v) + "%", label: "unemployment", when: monthOf(unemp.date), to: "jobs" },
      { v: (hh.v > 0 ? "+" : "") + f1(hh.v) + "%", label: "household income per person", when: "year to " + monthOf(hh.date), to: "living" },
    ],
  };

  /* the RBA's band, shaded from the target's adoption in August 1996 */
  const RBA_FROM = 1996 + 7 / 12;
  const mo = X.cpiMonthly.rows, cut = isoX(mo[0].date);
  const cpiRows = X.cpi.rows.filter((r) => isoX(r.date) < cut).concat(mo);
  const au = (rows, name, o = {}) => lane(rows, { id: "au", name, abbr: o.abbr || "Aus.", color: o.color || "var(--kb)", ...o });
  const oecd = (key, name, o = {}) => lane(X[key] && X[key].rows, { id: key, name, abbr: "OECD", color: "var(--mute)", dash: "4 3", ...o });
  const inflation = {
    rate: [au(cpiRows, "Australia"), oecd("oecdCpiMed", "OECD median")].filter(Boolean),
    gap: [au(X.ausGap && X.ausGap.rows, "Australia"), oecd("oecdCpiGap", "OECD median")].filter(Boolean),
    rbaFrom: r4(RBA_FROM),
  };
  const living = LIVING.filter((m) => X[m.k]).map((m) => {
    const rows = X[m.k].rows, now = rows.at(-1);
    return { id: m.id, chip: m.chip, head: livingHead(m.the, now.v),
      dek: "% change on a year earlier, after inflation" + (m.q ? ", quarterly" : m.id === "earn" ? "" : ""),
      when: m.id === "earn" ? monthOf(now.date) : quarterWords(now.date),
      unit: "pct", lanes: [au(rows, "Australia"), ...m.oecd.map(([k, n]) => oecd(k, n))].filter(Boolean) };
  });
  if (X.giniHilda) living.push({ id: "gini", chip: "Inequality", head: giniHead(X.giniHilda.rows.at(-1)),
    dek: "Gini coefficient of household income after tax, adjusted for household size; higher is less equal",
    unit: "gini", lanes: [au(X.giniHilda.rows, "HILDA survey", { abbr: "HILDA", everyPrint: true }),
      lane(X.giniSih && X.giniSih.rows, { id: "sih", name: "ABS income survey", abbr: "ABS", color: "var(--bt)", everyPrint: true }),
      oecd("oecdGiniMed", "OECD median country", { everyPrint: true })].filter(Boolean) });

  const med = X.oecdCpiMed && X.oecdCpiMed.rows.at(-1), umed = X.oecdUnempMed && X.oecdUnempMed.rows.at(-1);
  return {
    asOf, election, terms, events: base.events,
    newest: newest ? { house: newest.name, released: newest.r.released, line: "The newest reading is " + newest.name + "’s, released " + dayWords(newest.r.released) + "." } : null,
    hero,
    consumer: { lanes: lanes("consumer"), band: band("consumer"), bandTerms: bandTerms("consumer"), head: consumerHead(M.consumer.polls, D.confDeep.consumer, asOf) },
    business: { lanes: lanes("business"), band: band("business"), bandTerms: bandTerms("business"), head: businessHead(M.business.latest.v, M.nabBusiness.latest.v) },
    inflation: { ...inflation, head: inflationHead(cpiLatest.v),
      note: med ? "The median OECD country’s was " + f1(med.v) + "% in the year to " + monthYear(med.date.slice(0, 7)) + "." : "" },
    living,
    jobs: { lanes: [au(X.unemp.rows, "Australia"), oecd("oecdUnempMed", "OECD median")].filter(Boolean), head: unempHead(X.unemp.rows),
      note: umed ? "The median OECD country’s rate was " + f1(umed.v) + "% in " + monthYear(umed.date.slice(0, 7)) + "." : "" },
  };
}

/* the opening screen: every survey as a bar from its own neutral point (the shared 100 scale), then
   the three headline official figures, each a link to its chart */
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
export function economyMarkup(E) {
  const gauges = '<div class="gz-axis" aria-hidden="true"><span></span><span><em style="font-style:normal">← gloomier</em><em style="font-style:normal">sunnier →</em></span><span></span></div>'
    + E.hero.gauges.map((g) => {
      const w = Math.min(50, Math.abs(g.off)), up = g.off > 0;
      return `<div class="gz-r" role="row"><span class="gz-n" role="rowheader">${esc(g.who)}<small>${esc(g.house)}</small></span>`
        + `<span class="gz-t" role="cell" aria-label="${f1(Math.abs(g.off))} points ${up ? "above" : "below"} neutral on a 100 scale"><i class="${up ? "up" : ""}" style="--c:${up ? "#5fd8c4" : "#ffab7f"};left:${up ? 50 : r2(50 - w)}%;width:${r2(w)}%"></i></span>`
        + `<span class="gz-v" role="cell">${esc(g.said)}</span></div>`;
    }).join("");
  const stats = E.hero.stats.map((s) => `<a href="#${s.to}"><b>${esc(s.v)}</b><span>${esc(s.label)}</span><small>${esc(s.when)}</small></a>`).join("");
  return { gauges, stats };
}
