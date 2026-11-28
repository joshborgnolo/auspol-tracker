const ISSUE_OWN_PARTIES = ["alp", "lnp", "onp"];
const ISSUE_NAMES = { alp: "Labor", lnp: "Coalition", onp: "One Nation" };
const ISSUE_COLOURS = { alp: "var(--alp)", lnp: "var(--lnp)", onp: "var(--on)", sal: "var(--bt)" };
const mx = ym => { const [y,m] = ym.split("-").map(Number); return y + (m - .5) / 12; };

/* This term's line ends on today's figure, the same one the cards print (own.v, imp.v): the model's
   month rows stop at a mid-month estimate, so today's takes the place of this month's, or follows
   the last. now is {x, ym}; without it the monthly rows stand. */
export function endToday(months, item, metric, now) {
  const cur = metric === "own" ? item.own : item.imp;
  if (!now || !cur || !months.length) return months;
  const ys = metric === "own" ? ["alp", "lnp", "onp"].map(k => cur.v[k]) : [cur.v];
  const lo = metric === "own" ? ["alp", "lnp", "onp"].map(k => cur.lo[k]) : [cur.lo];
  const hi = metric === "own" ? ["alp", "lnp", "onp"].map(k => cur.hi[k]) : [cur.hi];
  const kept = months.at(-1).ym === now.ym ? months.slice(0, -1) : months;
  return [...kept, { x: now.x, ym: now.ym, ys, lo, hi, today: true }];
}

export function issueHistoryMonths(item, history, metric, previousTerm) {
  if (previousTerm && !history) return [];
  if (metric === "own" && previousTerm) return (history.own?.months || []).map(m => ({
    x: mx(m[0]), ym: m[0], ys: [m[1], 100 - m[1]], lo: [m[2], 100 - m[3]], hi: [m[3], 100 - m[2]],
  }));
  if (metric === "own") return (item.monthly || []).map(m => ({
    x: mx(m[0]), ym: m[0], ys: m.slice(1, 4), lo: m.slice(1, 4).map((v, i) => v - m[4 + i]), hi: m.slice(1, 4).map((v, i) => v + m[4 + i]),
  }));
  const source = previousTerm ? history.sal?.months : item.salMonthly;
  return (source || []).map(m => ({ x: mx(m[0]), ym: m[0], ys: [m[1]],
    lo: [m.length === 5 ? m[3] : m[2]], hi: [m.length === 5 ? m[4] : m[3]] }));
}

function initIssueCharts() {
  const ISSUES = JSON.parse($("#issue-data").textContent);
  const ISSUE_ASOF = DATA.asOf, TODAY = { x: NOWX, ym: DATA.asOf.slice(0, 7) };
  let HISTORY = null, historyPromise = null, historyUnavailable = false;
  function loadHistory() {
    if (HISTORY) return Promise.resolve(HISTORY);
    if (historyPromise) return historyPromise;
    const url = $("link[data-issueshist]")?.href;
    historyPromise = fetch(url).then(r => r.ok ? r.json() : null).catch(() => null).then(h => { HISTORY = h; historyUnavailable = !h; return h; });
    return historyPromise;
  }
  const mxLabel = ym => xMonth(mx(ym));
  const namesFor = (metric, previous) => metric === "sal" ? ["All voters"] : (previous ? ISSUE_OWN_PARTIES.slice(0, 2) : ISSUE_OWN_PARTIES).map(p => ISSUE_NAMES[p]);
  const coloursFor = (metric, previous) => metric === "sal" ? [ISSUE_COLOURS.sal] : (previous ? ISSUE_OWN_PARTIES.slice(0, 2) : ISSUE_OWN_PARTIES).map(p => ISSUE_COLOURS[p]);
  function sceneFor(c) {
    const [a, b] = winRange(c.w.win), span = b - a, curOnly = a >= CUR.a - 1e-6;
    const x0 = curOnly && c.w.win.kind === "term" ? CUR.a - .01 : a, x1 = b;
    const item = ISSUES.list.find(i => i.id === c.issue), previous = !curOnly, history = previous && HISTORY?.issues?.[c.issue];
    const months = previous ? issueHistoryMonths(item, history, c.metric, previous)
      : endToday(issueHistoryMonths(item, history, c.metric, previous), item, c.metric, TODAY);
    const colours = coloursFor(c.metric, previous), short = ["ALP", "L/NP", "ON"];
    const S = { x0, x1, ys: 5, lines: [], bands: [], dots: [], rings: [], stops: [], refs: [], ends: [], direct: true };
    const stops = new Map();
    S.lines = colours.map((colour, i) => ({ color: colour, pts: months.filter(m => m.x >= x0 - .06 && m.x <= x1 + .05).map(m => ({ x: m.x, y: m.ys[i] })) }))
      .filter(line => line.pts.length > 1);
    for (const line of S.lines) {
      if (span <= 12) S.bands.push({ color: line.color, pts: months.filter(m => m.x >= x0 - .06 && m.x <= x1 + .05)
        .map(m => ({ x: m.x, lo: m.lo[colours.indexOf(line.color)], hi: m.hi[colours.indexOf(line.color)] })), smooth: true });
      Object.assign(line, { smooth: true, w: span > 12 ? 1.3 : 2.5, thin: span > 12 });
    }
    const visible = months.filter(m => m.x >= x0 && m.x <= x1);
    if (visible.length) {
      const last = visible[visible.length - 1];
      S.endX = last.x;
      S.ends = colours.map((color, i) => ({ color, y: last.ys[i], name: c.metric === "sal" ? "All voters" : namesFor(c.metric, previous)[i], abbr: c.metric === "sal" ? "All" : short[i], v: last.ys[i] })).sort((p, q) => q.v - p.v);
    }
    if (span <= 4.6) {
      const dots = previous ? (history?.[c.metric]?.dots || []) : (item[c.metric === "own" ? "dots" : "salDots"] || []);
      for (const d of dots) {
        if (d[0] < x0 || d[0] > x1) continue;
        const poll = { who: d[1], when: fdate(d[2]) };
        if (c.metric === "own") {
          const values = previous ? [d[3], 100 - d[3]] : d.slice(3, 6);
          values.forEach((y, i) => S.dots.push({ x: d[0], y, color: colours[i], poll, txt: `${i === 0 ? "ALP" : i === 1 ? "L/NP" : "ON"} ${f1(y)}` }));
        } else S.dots.push({ x: d[0], y: d[5] != null ? d[5] : d[3], color: colours[0], poll, txt: `Top three ${f1(d[3])}` });
      }
    }
    for (const m of visible) {
      const lab = m.today ? "Today, " + fdate(ISSUE_ASOF) : mxLabel(m.ym), stop = { x: m.x, label: lab, sub: "", items: m.ys.map((v, i) => ({ color: colours[i], tc: colours[i], y: v, v, txt: `${namesFor(c.metric, previous)[i]} ${f1(v)}` })) };
      stop.items.sort((p, q) => q.v - p.v); stops.set(m.x, stop);
    }
    S.stops = [...stops.values()].sort((p, q) => p.x - q.x);
    if (span > 8) S.govs = govBlocks(a, b);
    S.events = !curOnly && S.govs ? [] : winEvents(curOnly ? x0 : a, curOnly ? x1 : b, curOnly);
    const values = S.lines.flatMap(line => line.pts.map(p => p.y)).concat(S.bands.flatMap(band => band.pts.flatMap(p => [p.lo, p.hi])), S.dots.map(d => d.y));
    const hi = Math.max(10, ...values), low = Math.min(100, ...values), step = hi > 40 ? 10 : 5;
    S.ys = step; S.y0 = Math.max(0, Math.floor((low - 2) / step) * step); S.y1 = Math.ceil((hi + 2) / step) * step;
    return S;
  }
  function noteFor(c) {
    c.w.use();
    const [a, b] = winRange(c.w.win), previous = !inCur(c.w.win), item = ISSUES.list.find(i => i.id === c.issue);
    const bands = b - a <= 12 ? ", shaded with their 95% intervals" : "", dots = b - a <= 4.6 ? " Dots are individual polls." : "";
    const salDots = b - a <= 4.6 ? " Dots are polls, moved onto the line’s terms." : "";
    let text = c.metric === "sal" ? `Model estimate of voters naming ${item.label.toLowerCase()} among their three most important issues; the line is monthly, ending on today’s estimate${b - a <= 12 ? ", with its 95% band" : ""}.${salDots}` :
      previous ? `One Nation was not offered before late 2025. Historical windows compare Labor and the Coalition among voters naming one of those two; lines are model estimates${bands}.${dots}` :
      `Each party’s share of voters naming Labor, the Coalition or One Nation as best on ${item.label.toLowerCase()}; lines are monthly model estimates, ending on today’s${bands}.${dots} They start when pollsters first offered One Nation by name.`;
    if (previous && !HISTORY) text = historyUnavailable ? "The earlier issue history could not be loaded." : "Loading the earlier issue history…";
    $(`#${c.sectionId}-src`).textContent = text;
    $(`#${c.sectionId}-heading`).textContent = item.heads?.[c.metric] || $(`#${c.sectionId}-heading`).textContent;
    $(`#${c.sectionId}-dek`).textContent = c.metric === "sal" ? `% naming ${item.label.toLowerCase()} among their three most important issues` : `% naming each party best on ${item.label.toLowerCase()}, of those naming one of the three`;
    const months = issueHistoryMonths(item, previous && HISTORY?.issues?.[c.issue], c.metric, previous), names = namesFor(c.metric, previous);
    const [lo, hi] = winRange(c.w.win);
    $(`#${c.sectionId}-table`).innerHTML = `<caption>${esc(item.label)}: monthly estimates in this window</caption><tr><th>Month</th>${names.map(n => `<th>${n}</th>`).join("")}</tr>` + months.filter(m => m.x >= lo && m.x <= hi).map(m => `<tr><td>${mxLabel(m.ym)}</td>${m.ys.map(v => `<td>${f1(v)}%</td>`).join("")}</tr>`).join("");
  }
  const specs = [
    { sectionId: "ownership-history", metric: "own", present: item => item.monthly?.length > 1 },
    { sectionId: "over-time", metric: "sal", present: item => item.salMonthly?.length > 1 },
  ];
  const charts = specs.map(spec => {
    const items = ISSUES.list.filter(spec.present), section = $(`#${spec.sectionId}`), select = $(`#${spec.sectionId}-issue`);
    if (!items.length) { section.hidden = true; return []; }
    select.innerHTML = items.map(item => `<option value="${item.id}">${esc(item.label)}</option>`).join("");
    filterSelect({ select, label: "Issue" });
    const c = { issue: items[0].id, metric: spec.metric, sectionId: spec.sectionId };
    c.w = windowedChart({ section, lo: 1990, src: () => { if (c.w) noteFor(c); }, load: () => loadHistory(),
      make: use => chart({ fig: $(`#${spec.sectionId}-fig`), svg: $(`#${spec.sectionId}-svg`), scene: () => sceneFor(c), use }) });
    noteFor(c);
    select.addEventListener("change", () => {
      c.issue = select.value; ACTIVE = c.w; c.w.use();
      const redraw = () => { noteFor(c); c.w.chart.clear(); c.w.chart.draw(); };
      if (!inCur(c.w.win)) loadHistory().then(redraw); else redraw();
    });
    return c.w.chart;
  }).filter(Boolean);
  if (document.fonts?.ready) document.fonts.ready.then(() => charts.forEach(c => c.draw()));
}

if (typeof document !== "undefined") initIssueCharts();
