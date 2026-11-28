// All shares and intervals are the main site's fitted estimates.
import { combinedHead, endToday, issueHistoryMonths } from "./issue-charts.mjs";
const parties = { alp: "Labor", lnp: "Coalition", onp: "One Nation" };
const partyColour = k => k === "onp" ? "on" : k;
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

function picker(items, id, render, grid = false) {
  if (!items.length) return "<p>No estimates are available.</p>";
  const options = items.map(i => `<option value="${id}-${i.id}">${i.label}</option>`).join("");
  return `<div class="issue-choice pick"><span class="pl">Issue&nbsp;</span><select data-issue-picker aria-label="Issue">${options}</select></div>
    <div${grid ? ' class="ownership-grid"' : ""}>${items.map((item, i) => `<div class="issue-result" id="${id}-${item.id}"${i && !grid ? " hidden" : ""}>${render(item)}</div>`).join("")}</div>`;
}

/* grnTop: a pollster that offers the Greens has them first on this issue, which the three-party
   shares leave out, so no claim about the three goes without saying so */
function greensNote({ grnTop: g }) {
  return g ? `<p class="ownership-grn"><i class="ownership-dot" style="--party:var(--grn)" aria-hidden="true"></i>${g.house} also offers the Greens, who come first: ${Math.round(g.grn)}% of all voters to ${parties[g.next]}’s ${Math.round(g.nextV)}%.</p>` : "";
}

function ownershipVerdict(own, grnTop) {
  const dots = qs => `<span class="ownership-dots" aria-hidden="true">${qs.map(q => `<i class="ownership-dot" style="--party:var(--${partyColour(q)})"></i>`).join("")}</span>`;
  if (own.leadSig) return `<p class="ownership-verdict">${dots([own.lead])}${parties[own.lead]} leads${grnTop ? " these three" : ""}</p>`;
  if (own.pairSig) {
    const label = `${parties[own.lead]} and ${parties[own.runner]} lead ${parties[own.third]}, with no clear leader between them`;
    return `<p class="ownership-verdict" aria-label="${label}" title="${label}">${dots([own.lead,own.runner])}No clear leader</p>`;
  }
  return `<p class="ownership-verdict">No clear leader</p>`;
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
  const owned = items.filter(i => i.own).map(i => ({...i, label: i.label === "Economic management" ? "Economic mgmt" : i.label}));
  const ownershipValues = owned.flatMap(({own: o}) => [...Object.values(o.v), ...Object.values(o.hi || {})]).filter(Number.isFinite);
  const ownershipScale = ownershipValues.length ? Math.max(10,Math.ceil(Math.max(...ownershipValues)/10)*10) : 100;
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
    trust: () => picker(owned, "trust", ({own,label,grnTop}) =>
      `<h3>${label}</h3>${ownershipVerdict(own,grnTop)}` +
      Object.entries(parties).map(([k,name]) => bar(name,own.v[k],own.lo[k],own.hi[k],`var(--${partyColour(k)})`,ownershipScale)).join("") + greensNote({grnTop}), true),
  };
}
