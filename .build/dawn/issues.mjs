// All shares and intervals are the main site's fitted estimates.
import { combinedHead, endToday, issueHistoryMonths } from "./issue-charts.mjs";
import { TRIAD, LO, place, colourAt, issueColour } from "./tri-colour.mjs";
import { sigEstimate, sigDraw } from "./sig-triangle.mjs";
const parties = { alp: "Labor", lnp: "Coalition", onp: "One Nation" };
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
   Each tile is coloured by where its three shares sit in a triangle (tri-colour.mjs): its hue the way
   the shares lean, towards a party or a pair, its depth how far from a three-way tie. The lead is
   printed only where the model's test carries it. A tap opens that issue's "Which gaps are real"
   triangle beneath the tile's row, drawn from the model's intervals and its own pairwise tests. */
const SHORT = { alp: "Lab", lnp: "Coal", onp: "ON" };
const tidy = s => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
function ownershipTile({ id, label, own, grnTop }, i) {
  const order = Object.keys(parties).sort((a, b) => own.v[b] - own.v[a]);
  const gap = own.v[order[0]] - own.v[order[1]], c = issueColour(own.v);
  const verdict = own.leadSig ? `${parties[order[0]]} +${gap.toFixed(1)}` : "No clear leader";
  const shares = order.map(k => `<span>${SHORT[k]} ${Math.round(own.v[k])}</span>`).join("");
  const interval = k => Number.isFinite(own.lo?.[k]) && Number.isFinite(own.hi?.[k]) ? ` (95% credible interval ${pct(own.lo[k])}–${pct(own.hi[k])})` : "";
  const said = own.leadSig ? `${parties[order[0]]} leads by ${gap.toFixed(1)} points`
    : own.pairSig ? `${parties[own.lead]} and ${parties[own.runner]} lead ${parties[own.third]}, with no clear leader between them`
    : `No clear leader; ${parties[order[0]]} is ${gap.toFixed(1)} points ahead`;
  const greens = grnTop ? `${grnTop.house} also offers the Greens, the first party named on it, by ${Math.round(grnTop.grn)}% of all voters.` : "";
  const full = `${label}${grnTop ? ", among Labor, the Coalition and One Nation" : ""}: ${said}. ${order.map(k => `${parties[k]} ${pct(own.v[k])}${interval(k)}`).join(", ")}.${greens ? " " + greens : ""}`;
  return `<button type="button" class="own-tile${own.leadSig ? " own-clear" : ""}" id="trust-${id}" data-issue="${id}" data-lead="${order[0]}" data-gap="${gap.toFixed(1)}"
    style="--tl:${c.fill};--tli:${c.text};order:${2 * i}" aria-expanded="false" aria-controls="own-gap" title="${tidy(full)}" aria-label="${tidy(full)} Show which gaps are real.">
    <span class="own-name">${label}${grnTop ? '<i class="own-grn" aria-hidden="true"></i>' : ""}</span>
    <strong class="own-verdict">${verdict}</strong><span class="own-shares" aria-hidden="true">${shares}</span></button>`;
}
/* the tapped issue's triangle: the model's estimate, its 95% region, and its own tests of the gaps
   between first and second and between second and third */
function ownershipGap({ id, label, name = label, own }) {
  const tests = [{ a: own.lead, b: own.runner, m: own.gapCi, sig: own.leadSig }];
  if (own.pairSig != null) tests.push({ a: own.runner, b: own.third, m: own.gap2Ci, sig: own.pairSig });
  const T = sigEstimate(own.v, own.ci || {}, tests);
  if (!T) return "";
  const what = lower(name);
  const body = sigDraw(T, `tri-${id}`, {
    head: `Which gaps are real on ${what}`, where: `on ${what}`, margin: "margin of error",
    fill: k => TRIAD[k], label: () => "", dot: `of every 100 voters naming one of the three as best on ${what}`,
    notes: (t, shares, step) => `<p>The white dot is the model’s estimate: ${shares} of every 100 voters naming Labor, the Coalition or One Nation as best on ${what}. The nearer a corner, the bigger that party’s share; each shaded corner is where that party leads, and the faint lines are ${step} points apart${t.lo ? `, with the triangle showing only where each party has at least ${t.lo}` : ""}.</p>`
      + "<p>The blob is the estimate’s 95% credible region. Where it crosses a solid line, the two parties either side can’t be told apart; a dashed line does the same for second and third place. The gaps between first and second, and between second and third, follow the model’s own tests.</p>",
  });
  return `<div class="own-gap-i" data-issue="${id}" hidden>${body}<p class="own-gap-act"><a href="#ownership-history" class="own-hist" data-issue="${id}">How ${what} has moved</a><button type="button" class="own-close">Close</button></p></div>`;
}
/* the key: the colour triangle itself, with each issue placed in it */
const KEY_N = 14;
function ownershipKey(items) {
  const W = 200, S = 168, H0 = 14, h = S * Math.sqrt(3) / 2;
  const V = [[W / 2, H0], [W / 2 - S / 2, H0 + h], [W / 2 + S / 2, H0 + h]];
  const at = w => [0, 1].map(r => w.reduce((t, v, i) => t + v * V[i][r], 0));
  const pt = w => at(w).map(v => v.toFixed(1)).join(",");
  let cells = "";
  for (let u = 0; u < KEY_N; u++) for (let v = 0; u + v < KEY_N; v++) {
    const tri = [[u, v], [u + 1, v], [u, v + 1]], down = [[u + 1, v], [u, v + 1], [u + 1, v + 1]];
    for (const t of u + v <= KEY_N - 2 ? [tri, down] : [tri]) {
      const w = t.map(([a, b]) => [(KEY_N - a - b) / KEY_N, a / KEY_N, b / KEY_N]);
      const c = w.reduce((s, x) => s.map((y, i) => y + x[i] / 3), [0, 0, 0]);
      cells += `<polygon points="${w.map(pt).join(" ")}" fill="${colourAt(c)}" stroke="${colourAt(c)}" stroke-width=".6"/>`;
    }
  }
  const dots = items.map(i => { const [x, y] = at(place(i.own.v)); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" class="own-key-dot" data-issue="${i.id}"><title>${i.label}</title></circle>`; }).join("");
  const top = Math.round((1 - 2 * LO) * 100), low = Math.round(LO * 100);
  return `<div class="own-key"><svg class="own-key-tri" viewBox="0 0 ${W} ${(H0 + h + 18).toFixed(0)}" role="img" aria-label="Colour key: a triangle with Labor crimson at the top, the Coalition blue at bottom left and One Nation amber at bottom right, grey in the middle, with each issue placed in it">${cells}${dots}
    <text x="${V[0][0]}" y="${V[0][1] - 4}" text-anchor="middle" class="own-key-v">Labor</text><text x="${V[1][0] + 2}" y="${V[1][1] + 14}" text-anchor="start" class="own-key-v">Coalition</text><text x="${V[2][0] - 2}" y="${V[2][1] + 14}" text-anchor="end" class="own-key-v">One Nation</text></svg>
    <p class="own-key-t">The colour is where an issue’s three shares sit in this triangle, its dots the eight issues. Grey is a three-way tie; a corner is one party on ${top}% and the others on ${low}%. Two parties level and ahead of the third give purple (Labor and the Coalition), green (the Coalition and One Nation) or vermilion (Labor and One Nation).</p></div>`;
}
function ownershipGreens(items) {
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
const IN_WORDS = k => k === "lnp" ? "the Coalition" : parties[k];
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
  for (const i of owned) if (i.own.leadSig && !i.grnTop) (led[i.own.lead] ||= []).push(lower(i.label));
  const ranked = Object.entries(led).sort((a, b) => b[1].length - a[1].length);
  if (!ranked.length) {
    const g = owned.find(i => i.own.leadSig && i.grnTop);
    return g ? `Among the three, ${IN_WORDS(g.own.lead)} leads only on ${lower(g.label)}, where the Greens come first when offered`
      : "No party has a clear lead on any of the main issues";
  }
  const parts = ranked.map(([k, names], j) => `${j ? IN_WORDS(k) : cap(IN_WORDS(k))}${j ? " on " : " leads on "}${list(names)}`);
  return parts.join(", ");
}
export function ownerHead(item) {
  const o = item.own, what = lower(item.label);
  if (!o) return `Who is best on ${what}?`;
  if (item.grnTop) {
    const among = ownerHead({ ...item, grnTop: null });
    return o.leadSig ? `${cap(IN_WORDS(o.lead))} leads the three on ${what}, but the Greens come first when offered` : `${among}; the Greens come first when offered`;
  }
  if (o.leadSig) return `${cap(IN_WORDS(o.lead))} leads on ${what}`;
  if (o.pairSig) return `${cap(IN_WORDS(o.lead))} and ${IN_WORDS(o.runner)} are ahead on ${what}, with neither clearly first`;
  return `No party has a clear lead on ${what}`;
}
export function salienceHead(item) {
  const m = item.imp, what = lower(item.label);
  if (!m) return `How ${what} has ranked among voters’ concerns`;
  const moved = m.changeSig ? `, ${m.chg > 0 ? "up" : "down"} ${Math.abs(m.chg).toFixed(1)} points in a month` : "";
  return `${Math.round(m.v)}% of voters put ${what} among their top three concerns${moved}`;
}
export const issueHeads = data => ({ ...data, list: (data?.list || []).map(i => ({ ...i, heads: { own: ownerHead(i), sal: salienceHead(i) } })) });

export function issuesMarkup(data) {
  const items = data?.list || [];
  const ranked = items.filter(i => Number.isFinite(i.imp?.v)).sort((a,b) => b.imp.v-a.imp.v);
  const top = ranked[0], next = ranked[1];
  const owned = items.filter(i => i.own).map(i => ({...i, name: i.label, label: i.label === "Economic management" ? "Economic mgmt" : i.label}));
  const first = key => items.find(i => (key === "own" ? i.monthly : i.salMonthly)?.length > 1);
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
    trust: () => owned.length ? `<div class="own-grid">${owned.map(ownershipTile).join("")}<div class="own-gap" id="own-gap" role="region" aria-label="Which gaps are real" hidden>${owned.map(ownershipGap).join("")}</div></div>${ownershipKey(owned)}` : "<p>No estimates are available.</p>",
    trustNote: () => ownershipGreens(owned),
  };
}
