// All shares and intervals are the main site's fitted estimates.
import { steady } from "../steady-json.mjs";
import { combinedHead, earlierTwoWay, endToday, issueHistoryMonths } from "./issue-charts.mjs";
import { PARTIES, TRIAD, NEUTRAL, FULL, tile, ramp, partyVars } from "./tri-colour.mjs";
import { replayControl } from "./demographics.mjs";
import { whomView, whomMarkup, trustView } from "./issue-groups.mjs";
import { sigEstimate, sigDraw, sigSquare } from "./sig-triangle.mjs";
const parties = { alp: "Labor", lnp: "Coalition", onp: "One Nation", grn: "Greens" };
// one decimal throughout, as the votes charts print their figures
const pct = n => n.toFixed(1) + "%";

function bar(label, value, low, high, colour, scale = 100) {
  const interval = Number.isFinite(low) && Number.isFinite(high), position = value => 100*value/scale;
  const axis = scale === 100 ? "" : `, axis 0–${scale}%`;
  return `<div class="issue-row" title="${label}: ${pct(value)}${interval ? `, 95% credible interval ${pct(low)}–${pct(high)}` : ""}${axis}">
    <span>${label}</span><span class="issue-track" aria-hidden="true"><i style="width:${position(value)}%;background:${colour}"></i>
    ${interval ? `<b style="left:${position(low)}%;width:${position(high-low)}%"></b>` : ""}</span><strong>${pct(value)}</strong>
    ${interval ? `<span class="sr">95% credible interval ${pct(low)} to ${pct(high)}</span>` : ""}</div>`;
}

/* ---------- who is best on each issue: one tile an issue ----------
   Hue is the leader's, depth its lead over the runner-up (full at FULL points), the lead printed on the
   tile. A lead the model can't separate from the runner-up's says so in words, though its faint tint
   still leans the leader's way. Each tile carries its fill and text for both themes. A tap opens the
   issue's "Which gaps are real" triangle in the tiles' place, so the panel never grows. */
const SHORT = { alp: "ALP", lnp: "L/NP", onp: "ON", grn: "GRN" };
/* the model's own test of each pair, as { a, b, gap, m, sig } (gen-data's [a, b, gap, ±, sig]) */
const testsOf = o => (o.tests || []).map(([a, b, gap, m, sig]) => ({ a, b, gap, m, sig }));
/* the clear loser: the last eligible party, when the model's test finds every other eligible party
   ahead of it; the supplementary Greens estimate never determines this verdict */
function loserOf(o, order) {
  const candidates = order.filter(k => k !== "grn"), last = candidates.at(-1);
  const t = testsOf(o).filter(x => candidates.includes(x.a) && candidates.includes(x.b) && (x.a === last || x.b === last));
  if (t.length === candidates.length - 1) return t.every(x => x.sig) ? last : null;
  return o.pairSig === true && o.third === last ? last : null;
}
const tidy = s => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
function ownershipTile({ id, label, own, own4, grnTop }) {
  const cur = own4 || own;
  const order = Object.keys(cur.v).sort((a, b) => cur.v[b] - cur.v[a]);
  const gap = cur.v[order[0]] - cur.v[order[1]], c = tile(order[0], gap);
  const verdict = cur.leadSig ? `${parties[order[0]]} +${gap.toFixed(1)}` : "No clear leader";
  /* no clear leader: the second line says who is clearly last, or that no one is; the party in full
     where the tile is wide and short where it isn't */
  const loser = cur.leadSig ? null : loserOf(cur, order);
  const second = cur.leadSig ? "" : loser
    ? `<span class="own-loser"><span class="own-full">${parties[loser]}</span><span class="own-abbr">${SHORT[loser]}</span> is the clear loser</span>`
    : `<span class="own-loser">No clear loser either</span>`;
  const shares = order.map(k => {
    const figure = `${SHORT[k]} ${Math.round(cur.v[k])}`;
    return `<span>${k === "grn" && order.at(-1) === k ? `(${figure})` : figure}</span>`;
  }).join("");
  const interval = k => Number.isFinite(cur.lo?.[k]) && Number.isFinite(cur.hi?.[k]) ? ` (95% credible interval ${pct(cur.lo[k])}–${pct(cur.hi[k])})` : "";
  const said = cur.leadSig ? `${parties[order[0]]} leads by ${gap.toFixed(1)} points`
    : cur.pairSig ? `${parties[cur.lead]} and ${parties[cur.runner]} lead ${parties[cur.third]}, with no clear leader between them`
    : `No clear leader; ${parties[order[0]]} is ${gap.toFixed(1)} points ahead`;
  const saidLoser = cur.leadSig ? "" : loser ? `; ${parties[loser]} is the clear loser` : "; no clear loser either";
  const greens = !own4 && grnTop ? `${grnTop.house} also offers the Greens, the first party named on it, by ${Math.round(grnTop.grn)}% of all voters.` : "";
  const full = `${label}${!own4 && grnTop ? ", among Labor, the Coalition and One Nation" : ""}: ${said}${saidLoser}. ${order.map(k => `${parties[k]} ${pct(cur.v[k])}${interval(k)}`).join(", ")}.${greens ? " " + greens : ""}`;
  return `<button type="button" class="own-tile${cur.leadSig ? " own-clear" : ""}" id="trust-${id}" data-issue="${id}" data-lead="${order[0]}" data-gap="${gap.toFixed(1)}"
    style="--tl:${c.light};--tli:${c.lightText};--td:${c.dark};--tdi:${c.darkText}" aria-expanded="false" aria-controls="own-gap" title="${tidy(full)}" aria-label="${tidy(full)} Show which gaps are real.">
    <span class="own-name">${label}${!own4 && grnTop ? '<i class="own-grn" aria-hidden="true"></i>' : ""}</span>
    <span class="own-mid"><strong class="own-verdict">${verdict}</strong>${second}</span><span class="own-shares" aria-hidden="true">${shares}</span></button>`;
}
/* the tapped issue's triangle: the model's estimate, its 95% region, and its own test of every pair.
   The Greens are left out where the model puts them clearly behind all three, as three of a square's
   six gaps would only repeat that; anywhere they compete (climate), a square of the six gaps instead.
   Its words are short: it has only the tiles' room. */
const greensLast = own4 => { const t = testsOf(own4).filter(x => x.a === "grn" || x.b === "grn"); return t.length === 3 && t.every(x => x.sig && x.b === "grn"); };
const NOTE3 = "<p>The dot is the model’s estimate, the blob its 95% credible region. Where the blob crosses a solid line, the parties either side can’t be told apart; a dashed line, second and third.</p>";
const NOTE3G = "<p>The Greens, clearly behind all three, are left out.</p>";
const NOTE4 = "<p>Each line joins two parties: solid where the model finds a real gap at 95%, dashed (≈) where they can’t be told apart. Figures are shares of voters naming one of the four.</p>";
function ownershipGap({ id, label, name = label, own, own4 }) {
  const what = lower(name);
  let body;
  const without = own4 && greensLast(own4);
  if (own4 && !without) {
    const order = Object.keys(own4.v).sort((a, b) => own4.v[b] - own4.v[a]);
    body = sigSquare(order.map(k => ({ id: k, name: parties[k], v: own4.v[k], fill: `var(--own-${k})`, text: `var(--own-${k}-t)` })), testsOf(own4), `sq-${id}`,
      { head: `${name}: which gaps are real`, notes: NOTE4 });
  } else {
    const given = testsOf(own);
    const tests = given.length ? given : [{ a: own.lead, b: own.runner, m: own.gapCi, sig: own.leadSig },
      ...(own.pairSig != null ? [{ a: own.runner, b: own.third, m: own.gap2Ci, sig: own.pairSig }] : [])];
    const T = sigEstimate(own.v, own.ci || {}, tests);
    if (!T) return "";
    body = sigDraw(T, `tri-${id}`, {
      head: `${name}: which gaps are real`, where: `on ${what}`, margin: "margin of error",
      fill: k => `var(--own-${k})`, label: () => "", dot: `of every 100 voters naming one of the three as best on ${what}`, notes: () => NOTE3 + (without ? NOTE3G : ""),
    });
  }
  if (!body) return "";
  return `<div class="own-gap-i" data-issue="${id}" hidden>${body}<p class="own-gap-act"><button type="button" class="own-close">All issues</button><a href="#ownership-history" class="own-hist" data-issue="${id}">How it has moved</a></p></div>`;
}
/* "Replay this term": the tiles run month by month through the model's monthly estimates, then settle on
   today's (the page's replay.js, as the demographics charts use). A frame is { ym, v, ci }, each [row][issue]:
   rows 0–3 the four-way shares in PARTIES order (from monthly4, or monthly where an issue offers no Greens),
   rows 4–6 the three-way Labor, Coalition and One Nation shares (from monthly) that the gaps triangle reads.
   null where an issue has no estimate that month (it shows as not yet asked). The last frame is today's
   figures exactly. Each pair's margin in a past month is its interval scale (√(ci_a² + ci_b²)) times today's
   ratio of the model's own margin to that scale (k four-way, k3 three-way), so the replay's "clear" calls
   end on the model's and drift with the intervals in between. An open gaps pane follows the replay: panes
   says which drawing each issue's pane makes today (it keeps it all the way through). null under two months. */
const TRI = ["alp", "lnp", "onp"];
const NOTE3R = "<p>The dot is the model’s estimate for that month, the blob its 95% credible region. Gaps are judged by that month’s intervals, scaled as the model’s tests are today.</p>";
const NOTE4R = "<p>Each line joins two parties: solid where the gap clears that month’s intervals, scaled as the model’s tests are today; dashed (≈) where it doesn’t.</p>";
function ownershipReplay(owned) {
  const rows4 = i => (i.own4 ? i.monthly4 : i.monthly) || [];
  const keys4 = i => i.own4 ? ["alp", "lnp", "onp", "grn"] : TRI;
  const months = [...new Set(owned.flatMap(i => [...rows4(i), ...(i.monthly || [])].map(r => r[0])))].sort();
  if (months.length < 2) return null;
  const R = PARTIES.length + TRI.length;
  const frames = months.map(ym => ({ ym, v: Array.from({ length: R }, () => []), ci: Array.from({ length: R }, () => []) }));
  const fill = (n, rowsOf, keys, base, list) => {
    const K = keys.length, rows = new Map(rowsOf.map(r => [r[0], r]));
    frames.forEach(f => {
      const r = rows.get(f.ym);
      list.forEach((k, q) => { const j = keys.indexOf(k); f.v[base + q][n] = r && j >= 0 ? r[1 + j] : null; f.ci[base + q][n] = r && j >= 0 ? r[1 + K + j] : null; });
    });
  };
  owned.forEach((item, n) => {
    fill(n, rows4(item), keys4(item), 0, PARTIES);
    fill(n, item.monthly || [], TRI, PARTIES.length, TRI);
    const cur = item.own4 || item.own, last = frames.at(-1);
    PARTIES.forEach((k, p) => { last.v[p][n] = cur.v[k] ?? null; last.ci[p][n] = cur.ci?.[k] ?? null; });
    TRI.forEach((k, q) => { last.v[PARTIES.length + q][n] = item.own.v[k] ?? null; last.ci[PARTIES.length + q][n] = item.own.ci?.[k] ?? null; });
  });
  const ratios = o => {
    const out = {};
    for (const [a, b, , m] of o?.tests || []) {
      const scale = Math.hypot(o.ci[a], o.ci[b]);
      if (scale > 0 && Number.isFinite(m)) out[[a, b].sort((x, y) => PARTIES.indexOf(x) - PARTIES.indexOf(y)).join("|")] = +(m / scale).toFixed(4);
    }
    return out;
  };
  const panes = owned.map(({ id, label, name = label, own4 }) => {
    const without = !!own4 && greensLast(own4);
    return { id, name, what: lower(name), square: !!own4 && !without, without };
  });
  return { frames, k: owned.map(i => ratios(i.own4 || i.own)), k3: owned.map(i => ratios(i.own)), panes,
    notes: { tri: NOTE3R, triGreens: NOTE3G, square: NOTE4R }, triad: TRIAD, neutral: NEUTRAL, full: FULL, names: parties, short: SHORT };
}
/* the key: each party's ramp from a tie to a lead of FULL points or more */
function ownershipKey() {
  const stops = (k, theme) => ramp(k, theme).map(c => `<i style="background:${c}"></i>`).join("");
  return `<div class="own-key" aria-hidden="true">${PARTIES.map(k =>
    `<span class="own-key-p"><b>${parties[k]}</b><span class="own-ramp own-ramp-l">${stops(k, "light")}</span><span class="own-ramp own-ramp-d">${stops(k, "dark")}</span></span>`).join("")}
    <p class="own-key-t">Shade: runner-up lead, full colour at ${FULL}+ points</p></div>`;
}
function ownershipGreens(items) {
  if (items.some(i => i.own4)) return " The Greens use only polls that named them separately.";
  const g = items.find(i => i.grnTop);
  return g ? ` <i class="own-grn" aria-hidden="true"></i> ${g.grnTop.house} also offers the Greens, the first party named on ${lower(g.label)}, by ${Math.round(g.grnTop.grn)}% of all voters.` : "";
}

/* ---------- the heads, each a finding the model's own tests carry ----------
   What matters: the top issue is "far ahead" only when its 95% interval clears the runner-up's by
   more than ten points, "tops" when it clears it at all, else the two lead together. Who is best:
   a party "leads" an issue only where the model's leadSig says so (ahead of the runner-up in 97.5%
   of draws), and never on one where an offered Greens come first. One issue's share over time: a monthly change is named only when changeSig. */
const lower = s => s.charAt(0).toLowerCase() + s.slice(1);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const list = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a.at(-1);
const IN_WORDS = k => k === "lnp" ? "the Coalition" : k === "grn" ? "the Greens" : parties[k];
export function prioritiesHead(ranked) {
  const [top, next] = ranked;
  if (!top) return "What matters to voters";
  if (!next) return `${top.label} is voters’ top concern`;
  if (top.imp.lo > next.imp.hi + 10) return `${top.label} is far ahead of every other concern`;
  if (top.imp.lo > next.imp.hi) return `${top.label} tops voters’ concerns`;
  return `${top.label} and ${lower(next.label)} lead voters’ concerns`;
}
export function ownershipHead(items) {
  const owned = items.filter(i => i.own), led = {};
  for (const i of owned) {
    const own = i.own4 || i.own;
    if (own.leadSig && !(i.grnTop && !i.own4)) (led[own.lead] ||= []).push(lower(i.label));
  }
  const ranked = Object.entries(led).sort((a, b) => b[1].length - a[1].length);
  if (!ranked.length) {
    const g = owned.find(i => !i.own4 && i.own.leadSig && i.grnTop);
    return g ? `Among the three, ${IN_WORDS(g.own.lead)} leads only on ${lower(g.label)}, where the Greens come first when offered`
      : "No party has a clear lead on any of the main issues";
  }
  const parts = ranked.map(([k, names], j) => `${j ? IN_WORDS(k) : cap(IN_WORDS(k))}${j ? " on " : (k === "grn" ? " lead on " : " leads on ")}${list(names)}`);
  return parts.join(", ");
}
export function ownerHead(item) {
  const o = item.own4 || item.own, what = lower(item.label);
  if (!o) return `Who is best on ${what}?`;
  if (item.grnTop && !item.own4) {
    const among = ownerHead({ ...item, grnTop: null });
    return o.leadSig ? `${cap(IN_WORDS(o.lead))} leads the three on ${what}, but the Greens come first when offered` : `${among}; the Greens come first when offered`;
  }
  if (o.leadSig) return `${cap(IN_WORDS(o.lead))}${o.lead === "grn" ? " lead" : " leads"} on ${what}`;
  if (o.pairSig) return `${cap(IN_WORDS(o.lead))} and ${IN_WORDS(o.runner)} are ahead on ${what}, with neither clearly first`;
  return `No party has a clear lead on ${what}`;
}
export function salienceHead(item) {
  const m = item.imp, what = lower(item.label);
  if (!m) return `How ${what} has ranked among voters’ concerns`;
  const moved = m.changeSig ? `, ${m.chg > 0 ? "up" : "down"} ${Math.abs(m.chg).toFixed(1)} points in a month` : "";
  return `${Math.round(m.v)}% of voters put ${what} among their top three concerns${moved}`;
}
/* each issue with this term's Labor v Coalition months, from before a poll offered every party (own2) */
export const withEarlierTwoWay = (data, history, election) => ({ ...data, list: (data?.list || []).map(i => {
  const own2 = earlierTwoWay(i, history?.issues?.[i.id], election);
  return own2 ? { ...i, own2 } : i;
}) });
/* what the page carries: `groups` is the previous design's table, unread here */
export const issueHeads = ({ groups, ...data } = {}) => ({ ...data, whom: whomView(data), trust: trustView(data), list: (data.list || []).map(i => ({ ...i, heads: { own: ownerHead(i), sal: salienceHead(i) } })) });

export function issuesMarkup(data) {
  const items = data?.list || [];
  const ranked = items.filter(i => Number.isFinite(i.imp?.v)).sort((a,b) => b.imp.v-a.imp.v);
  const top = ranked[0], next = ranked[1];
  const owned = items.filter(i => i.own).map(i => ({...i, name: i.label, label: i.label === "Economic management" ? "Economic mgmt" : i.label}));
  const first = key => items.find(i => (key === "own" ? i.monthly : i.salMonthly)?.length > 1);
  const replay = ownershipReplay(owned);
  /* the importance chart opens on every issue, over this term: its head before the script runs */
  const together = items.filter(i => i.salMonthly?.length > 1).map(i => {
    const ym = i.salMonthly.at(-1)[0], [y, m] = ym.split("-").map(Number);
    return { label: i.label, months: endToday(issueHistoryMonths(i, null, "sal", false), i, "sal", { x: y + (m - .5) / 12, ym }) };
  });
  return {
    prioritiesHead: () => prioritiesHead(ranked),
    ownershipHead: () => ownershipHead(items),
    ownerHead: () => (first("own") ? ownerHead(first("own")) : "Who is best on each issue over time?"),
    salienceHead: () => (together.length > 1 ? combinedHead(together, { move: true, endsNow: true, since: "the election" })
      : first("sal") ? salienceHead(first("sal")) : "How priorities have changed"),
    overview: () => top ? `<p class="issue-big">${pct(top.imp.v)}</p><p class="issue-lead">put ${top.label.toLowerCase()} among their three most important issues.</p>
      ${next ? `<p class="issue-next">${next.label} ranks second at ${pct(next.imp.v)}.</p>` : ""}` : "<p>No current estimates.</p>",
    priorities: () => ranked.map(i => bar(i.label,i.imp.v,i.imp.lo,i.imp.hi,"var(--bt)")).join(""),
    ...whomMarkup(data),
    trust: () => owned.length ? `<div class="own-stage" style="${partyVars()}"${replay ? ` data-rpl="${tidy(steady(replay))}"` : ""}><div class="own-grid">${owned.map(ownershipTile).join("")}</div>${ownershipKey()}<div class="own-gap" id="own-gap" role="region" aria-label="Which gaps are real" hidden>${owned.map(ownershipGap).join("")}</div></div>` : "<p>No estimates are available.</p>",
    trustNote: () => ownershipGreens(owned),
    trustReplay: () => (owned.length && replay ? replayControl("Replay this term") : ""),
  };
}
