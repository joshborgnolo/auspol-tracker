// All shares and intervals are the main site's fitted estimates.
const parties = { alp: "Labor", lnp: "Coalition", onp: "One Nation" };
const partyColour = k => k === "onp" ? "on" : k;
const month = ym => new Intl.DateTimeFormat("en-AU", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(ym + "-01T00:00:00Z"));
const pct = n => Number(n.toFixed(1)) + "%";

function bar(label, value, low, high, colour, scale = 100) {
  const interval = Number.isFinite(low) && Number.isFinite(high), position = value => 100*value/scale;
  const axis = scale === 100 ? "" : `, axis 0–${pct(scale)}`;
  return `<div class="issue-row" title="${label}: ${pct(value)}${interval ? `, 95% credible interval ${pct(low)}–${pct(high)}` : ""}${axis}">
    <span>${label}</span><span class="issue-track" aria-hidden="true"><i style="width:${position(value)}%;background:${colour}"></i>
    ${interval ? `<b style="left:${position(low)}%;width:${position(high-low)}%"></b>` : ""}</span><strong>${pct(value)}</strong>
    ${interval ? `<span class="sr">95% credible interval ${pct(low)} to ${pct(high)}</span>` : ""}</div>`;
}

function trend(rows) {
  const first = rows[0][0], last = rows.at(-1)[0];
  const index = ym => Number(ym.slice(0,4))*12 + Number(ym.slice(5));
  const x = ym => 38 + 406*(index(ym)-index(first))/Math.max(1,index(last)-index(first));
  const y = v => 166-1.5*v;
  const points = (series, col) => series.map(r => `${x(r[0])},${y(r[col])}`).join(" ");
  const grid = [0,25,50,75,100].map(v => `<path d="M38 ${y(v)}H444" stroke="var(--rule)"/><text x="30" y="${y(v)+4}" text-anchor="end">${v}%</text>`).join("");
  return `<svg class="issue-line" viewBox="0 0 458 195" role="img" aria-label="Estimated share naming the issue in their top three, from ${pct(rows[0][1])} in ${month(first)} to ${pct(rows.at(-1)[1])} in ${month(last)}">
    ${grid}<polygon points="${points(rows,3)} ${points(rows.slice().reverse(),4)}" fill="var(--bt)" opacity=".17"/>
    <polyline points="${points(rows,1)}" fill="none" stroke="var(--bt)" stroke-width="3"/>
    <text x="38" y="190">${month(first)}</text><text x="444" y="190" text-anchor="end">${month(last)}</text></svg>`;
}

function ownershipTrend(rows, label) {
  const keys = Object.keys(parties), first = rows[0][0], last = rows.at(-1)[0];
  const index = ym => Number(ym.slice(0,4))*12 + Number(ym.slice(5));
  const x = ym => 38 + 406*(index(ym)-index(first))/Math.max(1,index(last)-index(first));
  const values = rows.flatMap(r => keys.flatMap((q,i) => [r[1+i]-r[4+i],r[1+i]+r[4+i]]));
  const low = Math.max(0,Math.floor((Math.min(...values)-1)/10)*10);
  const high = Math.max(low+10,Math.min(100,Math.ceil((Math.max(...values)+1)/10)*10));
  const y = v => 166-140*(v-low)/(high-low);
  const line = (r,i) => `${x(r[0])},${y(r[1+i])}`;
  const grid = Array.from({length:(high-low)/10+1},(_,i) => low+i*10).map(v => `<path d="M38 ${y(v)}H444" stroke="var(--rule)"/><text x="30" y="${y(v)+4}" text-anchor="end">${v}%</text>`).join("");
  const chart = `<svg class="issue-line ownership-trend" viewBox="0 0 458 195" role="img" aria-label="Estimated best-party shares on ${label}, from ${month(first)} to ${month(last)}, among voters naming Labor, the Coalition or One Nation">
    ${grid}${keys.map((q,i) => { const colour = `var(--${partyColour(q)})`; return `<polygon points="${rows.map(r => `${x(r[0])},${y(r[1+i]+r[4+i])}`).join(" ")} ${rows.slice().reverse().map(r => `${x(r[0])},${y(r[1+i]-r[4+i])}`).join(" ")}" fill="${colour}" opacity=".12"/><polyline points="${rows.map(r => line(r,i)).join(" ")}" fill="none" stroke="${colour}" stroke-width="3"/>`; }).join("")}
    <text x="38" y="190">${month(first)}</text><text x="444" y="190" text-anchor="end">${month(last)}</text></svg>`;
  const key = `<div class="issue-party-key">${keys.map(q => `<span style="--party:var(--${partyColour(q)})">${parties[q]}</span>`).join("")}</div>`;
  const table = `<details><summary>Monthly estimates</summary><table><thead><tr><th>Month</th>${keys.map(q => `<th>${parties[q]}</th>`).join("")}</tr></thead><tbody>${rows.map(r =>
    `<tr><th>${month(r[0])}</th>${keys.map((q,i) => `<td>${pct(r[1+i])} ± ${pct(r[4+i])}</td>`).join("")}</tr>`).join("")}</tbody></table></details>`;
  return key + chart + table;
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
    ownershipHistory: () => picker(items.filter(i => i.own && i.monthly?.length > 1), "ownership-history", ({monthly: rows,label}) => ownershipTrend(rows,label)),
    history: () => picker(items.filter(i => i.salMonthly?.length), "trend", ({salMonthly: rows}) =>
      trend(rows) + `<details><summary>Monthly estimates</summary><table><thead><tr><th>Month</th><th>Top three</th><th>95% interval</th></tr></thead><tbody>${rows.map(r =>
        `<tr><th>${month(r[0])}</th><td>${pct(r[1])}</td><td>${pct(r[3])}–${pct(r[4])}</td></tr>`).join("")}</tbody></table></details>`),
  };
}
