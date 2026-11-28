// All shares and intervals are the main site's fitted estimates.
const parties = { alp: "Labor", lnp: "Coalition", onp: "One Nation" };
const partyColour = k => k === "onp" ? "on" : k;
const pct = n => Number(n.toFixed(1)) + "%";

function bar(label, value, low, high, colour, scale = 100) {
  const interval = Number.isFinite(low) && Number.isFinite(high), position = value => 100*value/scale;
  const axis = scale === 100 ? "" : `, axis 0–${pct(scale)}`;
  return `<div class="issue-row" title="${label}: ${pct(value)}${interval ? `, 95% credible interval ${pct(low)}–${pct(high)}` : ""}${axis}">
    <span>${label}</span><span class="issue-track" aria-hidden="true"><i style="width:${position(value)}%;background:${colour}"></i>
    ${interval ? `<b style="left:${position(low)}%;width:${position(high-low)}%"></b>` : ""}</span><strong>${pct(value)}</strong>
    ${interval ? `<span class="sr">95% credible interval ${pct(low)} to ${pct(high)}</span>` : ""}</div>`;
}

function picker(items, id, render, grid = false) {
  if (!items.length) return "<p>No estimates are available.</p>";
  const options = items.map(i => `<option value="${id}-${i.id}">${i.label}</option>`).join("");
  return `<label class="issue-choice">Issue <select data-issue-picker>${options}</select></label>
    <div${grid ? ' class="ownership-grid"' : ""}>${items.map((item, i) => `<div class="issue-result" id="${id}-${item.id}"${i && !grid ? " hidden" : ""}>${render(item)}</div>`).join("")}</div>`;
}

function ownershipVerdict(own) {
  const dots = qs => `<span class="ownership-dots" aria-hidden="true">${qs.map(q => `<i class="ownership-dot" style="--party:var(--${partyColour(q)})"></i>`).join("")}</span>`;
  if (own.leadSig) return `<p class="ownership-verdict">${dots([own.lead])}${parties[own.lead]} leads</p>`;
  if (own.pairSig) {
    const label = `${parties[own.lead]} and ${parties[own.runner]} lead ${parties[own.third]}, with no clear leader between them`;
    return `<p class="ownership-verdict" aria-label="${label}" title="${label}">${dots([own.lead,own.runner])}No clear leader</p>`;
  }
  return `<p class="ownership-verdict">No clear leader</p>`;
}

export function issuesMarkup(data) {
  const items = data?.list || [];
  const ranked = items.filter(i => Number.isFinite(i.imp?.v)).sort((a,b) => b.imp.v-a.imp.v);
  const top = ranked[0], next = ranked[1];
  const owned = items.filter(i => i.own).map(i => ({...i, label: i.label === "Economic management" ? "Economic mgmt" : i.label}));
  const ownershipValues = owned.flatMap(({own: o}) => [...Object.values(o.v), ...Object.values(o.hi || {})]).filter(Number.isFinite);
  const ownershipScale = ownershipValues.length ? Math.max(10,Math.ceil(Math.max(...ownershipValues)/10)*10) : 100;
  return {
    overview: () => top ? `<p class="issue-big">${pct(top.imp.v)}</p><p class="issue-lead">put ${top.label.toLowerCase()} among their three most important issues.</p>
      ${next ? `<p class="issue-next">${next.label} ranks second at ${pct(next.imp.v)}.</p>` : ""}` : "<p>No current estimates.</p>",
    priorities: () => ranked.map(i => bar(i.label,i.imp.v,i.imp.lo,i.imp.hi,"var(--bt)")).join(""),
    trust: () => picker(owned, "trust", ({own,label}) =>
      `<h3>${label}</h3>${ownershipVerdict(own)}` +
      Object.entries(parties).map(([k,name]) => bar(name,own.v[k],own.lo[k],own.hi[k],`var(--${partyColour(k)})`,ownershipScale)).join(""), true),
  };
}
