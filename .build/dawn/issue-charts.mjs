const ISSUE_OWN_PARTIES = ["alp", "lnp", "onp"];
const ISSUE_GREENS = [...ISSUE_OWN_PARTIES, "grn"];
const ISSUE_NAMES = { alp: "Labor", lnp: "Coalition", onp: "One Nation", grn: "Greens" };
const ISSUE_SHORT = { alp: "ALP", lnp: "L/NP", onp: "ON", grn: "GRN" };
const ISSUE_COLOURS = { alp: "var(--alp)", lnp: "var(--lnp)", onp: "var(--on)", grn: "var(--grn)", sal: "var(--bt)" };
export function issueOwnParties(item) { return item?.own4 ? ISSUE_GREENS : ISSUE_OWN_PARTIES; }
const mx = ym => { const [y,m] = ym.split("-").map(Number); return y + (m - .5) / 12; };

/* This term's line ends on today's figure, the same one the cards print (own.v, imp.v): the model's
   month rows stop at a mid-month estimate, so today's takes the place of this month's, or follows
   the last. now is {x, ym}; without it the monthly rows stand. */
export function endToday(months, item, metric, now) {
  const cur = metric === "own" ? (item.own4 || item.own) : item.imp;
  if (!now || !cur || !months.length) return months;
  const parties = issueOwnParties(item);
  const ys = metric === "own" ? parties.map(k => cur.v[k]) : [cur.v];
  const lo = metric === "own" ? parties.map(k => cur.lo[k]) : [cur.lo];
  const hi = metric === "own" ? parties.map(k => cur.hi[k]) : [cur.hi];
  const kept = months.at(-1).ym === now.ym ? months.slice(0, -1) : months;
  return [...kept, { x: now.x, ym: now.ym, ys, lo, hi, today: true }];
}

export function issueHistoryMonths(item, history, metric, previousTerm) {
  if (previousTerm && !history) return [];
  if (metric === "own" && previousTerm) return (history.own?.months || []).map(m => ({
    x: mx(m[0]), ym: m[0], ys: [m[1], 100 - m[1]], lo: [m[2], 100 - m[3]], hi: [m[3], 100 - m[2]],
  }));
  if (metric === "own") {
    const parties = issueOwnParties(item), rows = parties.length === 4 ? item.monthly4 : item.monthly;
    return (rows || []).map(m => ({
      x: mx(m[0]), ym: m[0], ys: m.slice(1, 1 + parties.length),
      lo: m.slice(1, 1 + parties.length).map((v, i) => v - m[1 + parties.length + i]),
      hi: m.slice(1, 1 + parties.length).map((v, i) => v + m[1 + parties.length + i]),
    }));
  }
  const source = previousTerm ? history.sal?.months : item.salMonthly;
  return (source || []).map(m => ({ x: mx(m[0]), ym: m[0], ys: [m[1]],
    lo: [m.length === 5 ? m[3] : m[2]], hi: [m.length === 5 ? m[4] : m[3]] }));
}

/* A month within four months of a reading is polled and drawn solid; a stretch further from any
   reading is the model's bridge, drawn dotted (the main site's rule). Runs share their end months. */
export function polledAt(x, readings) { return readings.some(v => Math.abs(v - x) <= 1 / 3); }
export function dottedRuns(pts, readings) {
  const runs = [];
  for (const p of pts) {
    const bridge = !polledAt(p.x, readings), last = runs[runs.length - 1];
    if (last && last.bridge === bridge) last.pts.push(p);
    else runs.push({ bridge, pts: last ? [last.pts[last.pts.length - 1], p] : [p] });
  }
  return runs.filter(r => r.pts.length > 1);
}
const smoothRunOf = (run, sm) => ({ ...run, pts: sm ? smoothNow(run.pts, sm) : run.pts });
/* Smoothed party lines still form one whole: the model readouts remain raw,
   but a drawn month's independently fitted shares are renormalised to 100. */
function smoothShareRun(byParty, sm) {
  const fits = byParty.map(run => smoothRunOf(run, sm));
  fits[0].pts.forEach((p, i) => {
    const sum = fits.reduce((a, f) => a + f.pts[i].y, 0);
    if (sum > 0) for (const f of fits) f.pts[i] = { ...f.pts[i], y: 100 * f.pts[i].y / sum };
  });
  return fits;
}

/* This term's part of the two-way record, from the polls taken before one offered every party by
   name: { months, dots } in the long history's layout, or null. The issues page carries it, so this
   term's view never waits for the history. It starts in the month of the term's first poll: the
   weeks between the election and that poll stay empty. */
export function earlierTwoWay(item, history, election) {
  const all = history?.own, start = modernStart(item);
  const dots = (all?.dots || []).filter(d => d[2] > election && d[0] < start.split);
  if (!dots.length) return null;
  const first = dots.map(d => d[2].slice(0, 7)).sort()[0];
  const months = all.months.filter(m => m[0] >= first && m[0] < start.ym);
  return months.length > 1 ? { months, dots } : null;
}
/* Where the basis changes: ym is the first month with an estimate for every party, split the moment
   just before the first poll that offered them all (or that month, if it comes first), and said the
   month of that poll. */
export function modernStart(item) {
  const four = issueOwnParties(item).length === 4, rows = four ? item?.monthly4 : item?.monthly;
  if (!rows?.length) return { ym: "9999-12", x: Infinity, split: Infinity, said: null };
  const poll = ((four ? item.dots4 : item.dots) || []).reduce((a, d) => !a || d[0] < a[0] ? d : a, null);
  const x = mx(rows[0][0]);
  return { ym: rows[0][0], x, split: Math.min(x, poll ? poll[0] : x) - .01, said: poll && poll[0] < x + .05 ? poll[2].slice(0, 7) : rows[0][0] };
}
/* A window reaching into the modern ownership basis keeps Labor v Coalition before it: three ways
   where One Nation was offered, and four where the Greens were offered separately. */
export function joinedMonths(item, history, now) {
  const modern = endToday(issueHistoryMonths(item, null, "own", false), item, "own", now);
  if (!modern.length) return issueHistoryMonths(item, history, "own", true);
  const unused = Array(issueOwnParties(item).length - 2).fill(null);
  const two = issueHistoryMonths(item, history, "own", true).filter(m => m.ym < modern[0].ym)
    .map(m => ({ ...m, ys: [...m.ys, ...unused], lo: [...m.lo, ...unused], hi: [...m.hi, ...unused] }));
  return [...two, ...modern.map(m => ({ ...m, modern: true }))];
}

/* ---------- heads for the history charts ----------
   A window that ends today carries today's finding. One that ends earlier gets its own, from its
   own months. w: { over, through, name, endsNow, since, from, partial }. */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function ymWords(ym) { return MONTHS[+ym.slice(5, 7) - 1] + " " + ym.slice(0, 4); }
const upFirst = t => t.charAt(0).toUpperCase() + t.slice(1);
const lowFirst = t => t.charAt(0).toLowerCase() + t.slice(1);
/* Labor v the Coalition: a month is clearly one's when its 95% interval stays that side of 50 */
export function pastOwnHead(label, months, w) {
  const what = lowFirst(label);
  if (!months.length) return `No poll asked who was best on ${what} ${w.over}`;
  const side = m => m.lo[0] > 50 ? "alp" : m.hi[0] < 50 ? "lnp" : null;
  const who = k => k === "alp" ? "Labor" : "the Coalition", rival = k => who(k === "alp" ? "lnp" : "alp");
  const sides = months.map(side), end = sides[sides.length - 1];
  if (months.length > 1 && sides[0] && sides.every(k => k === sides[0]))
    return w.partial ? `${upFirst(who(end))} was ahead of ${rival(end)} on ${what} whenever polls asked ${w.over}`
      : `${upFirst(who(end))} stayed ahead of ${rival(end)} on ${what} ${w.through}`;
  if (sides.includes("alp") && sides.includes("lnp")) return `The lead on ${what} between Labor and the Coalition changed hands ${w.over}`;
  if (end) return `${upFirst(who(end))} was ahead of ${rival(end)} on ${what} by ${w.name ? "the end of " + w.name : w.to}`;
  const once = sides.find(k => k);
  if (once) return `${upFirst(who(once))} was ahead of ${rival(once)} on ${what} for part of ${w.name || w.span}, but not at the end`;
  return `Neither Labor nor the Coalition was clearly ahead on ${what} ${w.over}`;
}
/* a window that ends among the months offering every party: who was ahead at its end, on those shares
   alone. Nothing is said of the two-way months before them, which are shares of something else. A
   party is ahead when its 95% interval clears every other's. */
export function modernOwnHead(item, months, w) {
  const what = lowFirst(item.label), last = months[months.length - 1], parties = issueOwnParties(item);
  const at = last.ys.map((_, i) => i).sort((a, b) => last.ys[b] - last.ys[a])[0];
  const clear = last.lo.every((_, i) => i === at || last.lo[at] > last.hi[i]), k = parties[at];
  const name = { alp: "Labor", lnp: "The Coalition", onp: "One Nation", grn: "The Greens" }[k];
  return clear ? `${name} ${k === "grn" ? "were" : "was"} ahead on ${what} by ${w.to}` : `No party was clearly ahead on ${what} by ${w.to}`;
}
/* one issue's share: a rise or fall is named only when the two ends' 95% intervals don't overlap */
export function pastSalHead(label, months, w) {
  const what = lowFirst(label);
  if (!months.length) return `No poll asked how much ${what} mattered ${w.over}`;
  const a = months[0], b = months[months.length - 1], span = w.partial ? `between ${ymWords(a.ym)} and ${ymWords(b.ym)}` : w.over;
  const moved = months.length > 1 && (b.lo[0] > a.hi[0] ? "rose" : b.hi[0] < a.lo[0] ? "fell" : "");
  if (moved) return `The share putting ${what} in their top three ${moved} from ${Math.round(a.ys[0])}% to ${Math.round(b.ys[0])}% ${span}`;
  return `${Math.round(b.ys[0])}% of voters put ${what} among their top three concerns in ${ymWords(b.ym)}`;
}
/* every issue at once. Inside this term (w.move) the head names what has moved; over longer windows,
   what happened to the top concern. series: [{ label, months }], each inside the window. */
export function combinedHead(series, w) {
  const list = series.filter(s => s.months.length > 1);
  if (!list.length) return "What has mattered to voters";
  const first = s => s.months[0], last = s => s.months[s.months.length - 1];
  const lead = w.endsNow ? `Since ${w.since}` : upFirst(w.over);
  if (w.move) {
    const start = Math.min(...list.map(s => first(s).x));
    const span = list.filter(s => first(s).x <= start + .5).map(s => ({ s, d: last(s).ys[0] - first(s).ys[0],
      up: last(s).lo[0] > first(s).hi[0], down: last(s).hi[0] < first(s).lo[0] }));
    const pick = (dir, key) => span.filter(m => m[key]).sort((p, q) => dir * (q.d - p.d))[0];
    /* "most" only where no other issue's estimate moved further that way */
    const clause = (m, dir) => `${lowFirst(m.s.label)} ${w.endsNow ? "has " : ""}${dir > 0 ? (w.endsNow ? "risen" : "rose") : (w.endsNow ? "fallen" : "fell")}${span.every(o => dir * o.d <= dir * m.d) ? " most" : ""}`;
    const up = pick(1, "up"), down = pick(-1, "down");
    const parts = [up && clause(up, 1), down && clause(down, -1)].filter(Boolean);
    if (parts.length) return `${lead}, ${parts.join(" and ")}`;
    return w.endsNow ? `No concern has risen or fallen significantly since ${w.since}` : `No concern rose or fell significantly ${w.over}`;
  }
  const byMonth = new Map();
  for (const s of list) for (const m of s.months) { if (!byMonth.has(m.ym)) byMonth.set(m.ym, []); byMonth.get(m.ym).push({ s, m }); }
  const yms = [...byMonth.keys()].sort();
  const topAt = ym => byMonth.get(ym).reduce((a, b) => b.m.ys[0] > a.m.ys[0] ? b : a).s;
  const at = (s, ym) => byMonth.get(ym).find(r => r.s === s)?.m;
  const was = topAt(yms[0]), now = topAt(yms[yms.length - 1]);
  if (yms.every(ym => topAt(ym) === now))
    return w.endsNow ? `${now.label} has been voters’ top concern throughout, since ${w.from}` : `${now.label} was voters’ top concern ${w.through}`;
  /* a change at the top is named only when each was clearly ahead of the other at its own end */
  const clearly = (a, b, ym) => { const p = at(a, ym), q = at(b, ym); return !!p && (!q || p.lo[0] > q.hi[0]); };
  const end = yms[yms.length - 1];
  if (was !== now && at(was, end) && clearly(now, was, end) && clearly(was, now, yms[0]))
    return w.endsNow ? `${now.label} has overtaken ${lowFirst(was.label)} as voters’ top concern` : `${now.label} overtook ${lowFirst(was.label)} as voters’ top concern ${w.over}`;
  /* no clean handover to name: say who was clearly on top at the end, if one was */
  if (byMonth.get(end).every(r => r.s === now || clearly(now, r.s, end)))
    return w.endsNow ? `${now.label} is voters’ top concern, though it hasn’t been throughout` : `${now.label} was clearly voters’ top concern by ${w.name ? "the end of " + w.name : w.to}`;
  return w.endsNow ? `How voters’ concerns have shifted since ${w.from}` : `How voters’ concerns shifted ${w.over}`;
}

/* caption-fit.js asks for a note's shorter wordings, longest first */
function chartNoteCandidates(el) {
  if (!el.shortNotes) return [];
  const { keep, list } = el.shortNotes, said = captionSentences(el.dataset.fullNote || el.textContent), trims = [];
  for (let i = said.length - 1; i >= keep; i--) trims.push(said.slice(0, i).join(" "));
  return [...trims, ...list];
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
  /* every issue on one chart: its option, its colours (none a party's), and the short names a phone's margin takes */
  const ALL = "all", ALL_FROM = 2008, REDBRIDGE_X = 2025 + 11 / 12;
  const END_NAME = { economy: "Economy", security: "Security", climate: "Climate" };
  const SHORT = { col: "Cost", housing: "Housing", crime: "Crime", health: "Health", economy: "Economy", immigration: "Migration", climate: "Climate", security: "Security" };
  const ink = id => `var(--iss-${id})`;
  const DOT_FORM = { first: "the one most important issue", top5: "pick five", open: "open question, any number of mentions" };
  const salItems = () => ISSUES.list.filter(i => i.salMonthly?.length > 1);

  /* one issue's months, readings and which basis they're on, for the chart's window */
  function windowData(c, id) {
    const [a, b] = winRange(c.w.win), previous = a < CUR.a - 1e-6, endsNow = b >= NOWX - 1 / 24;
    const item = ISSUES.list.find(i => i.id === id), history = previous ? HISTORY?.issues?.[id] : null;
    const parties = issueOwnParties(item), start = modernStart(item), reaches = b > start.x + .05;
    /* the two-way record behind the window: the long history's, or this term's own part of it */
    const earlier = c.metric !== "own" ? null : previous ? history : item.own2 && { own: item.own2 };
    const before = !!earlier && (previous || !reaches || earlier.own.months.some(m => mx(m[0]) >= a - 1e-6));
    const joined = before && reaches, two = c.metric === "own" && !joined && (previous || before);
    const currentDots = parties.length === 4 ? item.dots4 : item.dots;
    let months, dots;
    if (joined) {
      months = joinedMonths(item, earlier, TODAY);
      dots = [...(earlier.own?.dots || []).filter(d => d[0] < start.split).map(d => ({ d, two: true })), ...(currentDots || []).map(d => ({ d }))];
    } else if (previous || two) {
      months = issueHistoryMonths(item, two ? earlier : history, c.metric, true);
      if (c.metric === "sal" && endsNow) months = endToday(months, item, "sal", TODAY);
      dots = ((two ? earlier : history)?.[c.metric]?.dots || []).map(d => ({ d, two }));
    } else {
      months = endToday(issueHistoryMonths(item, null, c.metric, false), item, c.metric, TODAY);
      dots = ((c.metric === "own" ? currentDots : item.salDots) || []).map(d => ({ d }));
    }
    const inside = months.filter(m => m.x >= a - 1e-6 && m.x <= b + 1e-6);
    return { a, b, previous, endsNow, item, parties, joined, start, months, inside, dots, readings: dots.map(r => r.d[0]), two };
  }
  function headWords(c, d) {
    const w = c.w.win, term = w.kind === "term", year = term ? (TERMS.find(t => t.year === w.year) || CUR) : null;
    const name = term ? (year.current ? "this term" : `the ${year.year} term`) : null;
    const from = xMonth(d.a), to = xMonth(Math.min(d.b, NOWX));
    return { name, from, to, span: `${from}–${to}`, endsNow: d.endsNow, since: term && year.current ? "the election" : from,
      over: term ? `in ${name}` : `between ${from} and ${to}`, through: term ? `throughout ${name}` : `throughout ${from}–${to}` };
  }
  /* the months a poll stands behind, and whether they leave part of the window unpolled */
  function polledMonths(d) {
    const months = d.inside.filter(m => m.today || polledAt(m.x, d.readings));
    const partial = !months.length || months[0].x > d.a + .5 || months[months.length - 1].x < Math.min(d.b, NOWX) - .5;
    return { months, partial };
  }
  const bridged = d => d.b - d.a > 0 && d.inside.some(m => !m.today && !polledAt(m.x, d.readings));
  const namesFor = (metric, previous, item) => metric === "sal" ? ["All voters"] : (previous ? ISSUE_OWN_PARTIES.slice(0, 2) : issueOwnParties(item)).map(p => ISSUE_NAMES[p]);
  const coloursFor = (metric, previous, item) => metric === "sal" ? [ISSUE_COLOURS.sal] : (previous ? ISSUE_OWN_PARTIES.slice(0, 2) : issueOwnParties(item)).map(p => ISSUE_COLOURS[p]);
  const countWord = n => ["zero", "one", "two", "three", "four"][n];
  function allScene(c, W = 600) {
    const per = salItems().map(item => ({ id: item.id, item, d: windowData(c, item.id) }));
    const d0 = per[0].d, { a, b, previous } = d0, span = b - a, curOnly = !previous, sm = previous ? smoothSpan(span, W) : 0;
    const x0 = curOnly && c.w.win.kind === "term" ? CUR.a - .01 : a, x1 = b;
    const S = { x0, x1, ys: 10, lines: [], bands: [], dots: [], rings: [], stops: [], refs: [], ends: [], direct: true, endGap: 22 };
    const stops = new Map(), ys = [];
    /* the picked line is drawn last, over the others */
    for (const { id, item, d } of per.slice().sort((p, q) => (p.id === c.focus) - (q.id === c.focus))) {
      const faded = c.focus && c.focus !== id, on = c.focus === id, color = ink(id), name = END_NAME[id] || item.label;
      const part = d.months.filter(m => m.x >= x0 - .06 && m.x <= x1 + .05), pts = part.map(m => ({ x: m.x, y: m.ys[0], ci: (m.hi[0] - m.lo[0]) / 2 }));
      for (const r of dottedRuns(pts, d.readings).map(run => smoothRunOf(run, sm)))
        S.lines.push({ color, pts: r.pts, smooth: true, w: on ? 3 : span > 12 ? 1.4 : 2, thin: span > 12, ...(faded ? { op: .16 } : {}), ...(r.bridge ? { dash: "0.5 4", w: on ? 2.2 : 1.4 } : {}) });
      if (on && span <= 12) S.bands.push({ color, pts: part.map(m => ({ x: m.x, lo: m.lo[0], hi: m.hi[0] })), smooth: true });
      ys.push(...pts.map(p => p.y));
      if (on && span <= 12) ys.push(...part.flatMap(m => [m.lo[0], m.hi[0]]));
      const last = d.inside[d.inside.length - 1];
      if (last && last.x > Math.min(x1, NOWX) - .25) {
        S.ends.push({ key: id, color, y: last.ys[0], v: null, name: `${name} ${f1(last.ys[0])}`, abbr: `${SHORT[id] || name} ${f1(last.ys[0])}`, pressed: on, ...(faded ? { op: .3 } : {}) });
        S.endX = Math.max(S.endX || 0, last.x);
      }
      if (!faded) for (const m of d.inside) {
        if (!stops.has(m.ym)) stops.set(m.ym, { x: m.x, label: m.today ? "Today, " + fdate(ISSUE_ASOF) : mxLabel(m.ym), sub: "", items: [] });
        const stop = stops.get(m.ym);
        if (m.today) Object.assign(stop, { x: m.x, label: "Today, " + fdate(ISSUE_ASOF) });
        stop.items.push({ color, tc: color, y: m.ys[0], v: m.ys[0], txt: `${name} ${f1(m.ys[0])}` });
      }
    }
    S.ends.sort((p, q) => q.y - p.y);
    S.stops = [...stops.values()].sort((p, q) => p.x - q.x);
    S.stops.forEach(t => t.items.sort((p, q) => q.v - p.v));
    if (span > 8) S.govs = govBlocks(a, b);
    S.events = !curOnly && S.govs ? [] : winEvents(curOnly ? x0 : a, curOnly ? x1 : b, curOnly);
    S.y0 = 0; S.y1 = Math.ceil((Math.max(10, ...ys) + 2) / 10) * 10;
    return S;
  }
  function sceneFor(c, W = 600) {
    if (c.issue === ALL) return allScene(c, W);
    const d = windowData(c, c.issue), { a, b, previous, joined, two: basis, months } = d, span = b - a, curOnly = !previous, sm = previous ? smoothSpan(span, W) : 0;
    const x0 = curOnly && c.w.win.kind === "term" ? CUR.a - .01 : a, x1 = b;
    const colours = coloursFor(c.metric, basis, d.item), names = namesFor(c.metric, basis, d.item), short = d.parties.map(p => ISSUE_SHORT[p]);
    const S = { x0, x1, ys: 5, lines: [], bands: [], dots: [], rings: [], stops: [], refs: [], ends: [], direct: true };
    const inView = months.filter(m => m.x >= x0 - .06 && m.x <= x1 + .05);
    /* a joined window draws its two bases apart: no line crosses the change of base */
    const parts = joined ? [inView.filter(m => !m.modern), inView.filter(m => m.modern)] : [inView];
    for (const part of parts) {
      const tracks = colours.map((color, i) => {
        const has = part.filter(m => m.ys[i] != null);
        const pts = has.map(m => ({ x: m.x, y: m.ys[i], ci: m.lo[i] == null ? null : (m.hi[i] - m.lo[i]) / 2 }));
        return { color, has, runs: has.length < 2 ? [] : dottedRuns(pts, d.readings) };
      });
      /* Older bases leave their unoffered parties absent, not zero: only the
         parties present in this part form its compositional whole. */
      const present = tracks.filter(t => t.runs.length);
      for (let j = 0; j < (present[0]?.runs.length || 0); j++) {
        const fit = c.metric === "own" ? smoothShareRun(present.map(t => t.runs[j]), sm) : present.map(t => smoothRunOf(t.runs[j], sm));
        present.forEach(({ color }, i) => S.lines.push({ color, pts: fit[i].pts, smooth: true,
          w: span > 12 ? 1.3 : 2.5, thin: span > 12, ...(fit[i].bridge ? { dash: "0.5 4", w: span > 12 ? 1.2 : 1.5 } : {}) }));
      }
      tracks.forEach(({ color, has }, i) => {
        if (has.length >= 2 && span <= 12) S.bands.push({ color, pts: has.map(m => ({ x: m.x, lo: m.lo[i], hi: m.hi[i] })), smooth: true });
      });
    }
    if (joined) S.split = { x: d.start.split, s: d.parties.length === 4 ? "One Nation + Greens offered" : "One Nation offered", abbr: d.parties.length === 4 ? "ON + Greens offered" : "ON offered" };
    const last = d.inside[d.inside.length - 1];
    if (last) {
      S.endX = last.x;
      S.ends = colours.map((color, i) => ({ color, y: last.ys[i], name: c.metric === "sal" ? "All voters" : names[i], abbr: c.metric === "sal" ? "All" : short[i], v: last.ys[i] }))
        .filter(e => e.v != null).sort((p, q) => q.v - p.v);
    }
    if (span <= 4.6) {
      for (const { d: r, two } of d.dots) {
        if (r[0] < x0 || r[0] > x1) continue;
        const poll = { who: r[1], when: fdate(r[2]) };
        if (c.metric === "own") {
          const values = two ? [r[3], 100 - r[3]] : r.slice(3, 3 + d.parties.length);
          values.forEach((y, i) => S.dots.push({ x: r[0], y, color: colours[i], poll, txt: `${short[i]} ${f1(y)}` }));
        } else if (!r[7]) {
          /* a yearly average isn't a poll; a poll that asked another way is quoted with its own question */
          S.dots.push({ x: r[0], y: r[5] != null ? r[5] : r[3], color: colours[0], poll, txt: DOT_FORM[r[6]] ? `Printed ${f1(r[3])} (${DOT_FORM[r[6]]})` : `Top three ${f1(r[3])}` });
        }
      }
    }
    S.stops = d.inside.map(m => {
      const said = m.modern ? namesFor(c.metric, false, d.item) : names;
      return { x: m.x, label: m.today ? "Today, " + fdate(ISSUE_ASOF) : mxLabel(m.ym), sub: joined ? (m.modern ? `of the ${countWord(d.parties.length)}` : "Labor v Coalition") : "",
        items: m.ys.map((v, i) => v == null ? null : { color: colours[i], tc: colours[i], y: v, v, txt: `${said[i]} ${f1(v)}` }).filter(Boolean).sort((p, q) => q.v - p.v) };
    });
    if (span > 8) S.govs = govBlocks(a, b);
    S.events = !curOnly && S.govs ? [] : winEvents(curOnly ? x0 : a, curOnly ? x1 : b, curOnly);
    const values = S.lines.flatMap(line => line.pts.map(p => p.y)).concat(inView.flatMap(m => m.ys).filter(v => v != null), S.bands.flatMap(band => band.pts.flatMap(p => [p.lo, p.hi])), S.dots.map(p => p.y));
    const hi = Math.max(10, ...values), low = Math.min(100, ...values), step = hi > 40 ? 10 : 5;
    S.ys = step; S.y0 = Math.max(0, Math.floor((low - 2) / step) * step); S.y1 = Math.ceil((hi + 2) / step) * step;
    return S;
  }
  const waiting = () => historyUnavailable ? "The earlier issue history could not be loaded." : "Loading the earlier issue history…";
  const table = (c, caption, names, rows) => {
    $(`#${c.sectionId}-table`).innerHTML = `<caption>${esc(caption)}</caption><tr><th>Month</th>${names.map(n => `<th>${n}</th>`).join("")}</tr>` +
      rows.map(r => `<tr><td>${mxLabel(r.ym)}</td>${r.cells.map(v => `<td>${v == null ? "–" : f1(v) + "%"}</td>`).join("")}</tr>`).join("");
  };
  const smoothSaid = previous => previous && SMOOTH ? " Smoothed across months for display." : "";
  function paintSmooth(c) {
    const b = $(`#${c.sectionId} [data-smooth]`);
    if (!b) return;
    b.hidden = inCur(c.w.win);
    b.setAttribute("aria-checked", String(SMOOTH));
    b.title = SMOOTH ? "Show past terms month by month" : "Smooth past terms across months (a sudden move then shows as a slope)";
  }
  function allNote(c) {
    const per = salItems().map(item => ({ item, d: windowData(c, item.id) }));
    const d = per[0].d, heading = $(`#${c.sectionId}-heading`), loading = d.previous && !HISTORY;
    $(`#${c.sectionId}-dek`).textContent = "% naming each issue among their three most important";
    if (loading) { $(`#${c.sectionId}-src`).textContent = waiting(); table(c, "Every issue", [], []); return; }
    const w = headWords(c, d);
    heading.textContent = combinedHead(per.map(p => ({ label: p.item.label, months: p.d.inside })), { ...w, move: !d.previous });
    const picked = c.focus && ISSUES.list.find(i => i.id === c.focus);
    let text = `Model estimates, monthly${d.endsNow ? ", ending on today’s" : ""}. `;
    text += picked ? `${picked.label} is picked out${d.b - d.a <= 12 ? " with its 95% band" : ""}; tap its name again to show every line.` : "Tap a name at a line’s end to pick it out.";
    if (per.some(p => bridged(p.d))) text += " Dotted where no poll asked for months.";
    if (d.a < REDBRIDGE_X) text += " Before December 2025, climate change follows Ipsos’s broader environment question, so compare it with the others loosely.";
    if (c.w.win.kind === "all") text += ` All starts in ${ALL_FROM}; some single issues go back further.`;
    text += smoothSaid(d.previous);
    $(`#${c.sectionId}-src`).textContent = text;
    const yms = [...new Set(per.flatMap(p => p.d.inside.map(m => m.ym)))].sort();
    table(c, "Every issue: monthly estimates in this window", per.map(p => esc(p.item.label)),
      yms.map(ym => ({ ym, cells: per.map(p => p.d.inside.find(m => m.ym === ym)?.ys[0]) })));
  }
  function noteFor(c) {
    c.w.use();
    paintSmooth(c);
    if (c.issue === ALL) return allNote(c);
    const d = windowData(c, c.issue), { item, previous, joined, two, endsNow } = d, span = d.b - d.a, what = item.label.toLowerCase();
    const bands = span <= 12 ? ", shaded with their 95% intervals" : "", dots = span <= 4.6 ? " Dots are individual polls." : "";
    const salDots = span <= 4.6 ? " Dots are polls, moved onto the line’s terms." : "";
    const ends = endsNow ? ", ending on today’s" : "", onWords = d.start.said ? ymWords(d.start.said) : "";
    const loading = previous && !HISTORY, four = d.parties.length === 4;
    const currentSet = four ? "Labor, the Coalition, One Nation or the Greens" : "Labor, the Coalition or One Nation";
    let text = c.metric === "sal" ? `Model estimate of voters naming ${what} among their three most important issues; the line is monthly${endsNow ? ", ending on today’s estimate" : ""}${span <= 12 ? ", with its 95% band" : ""}.${salDots}` :
      joined ? `${four ? "One Nation and the Greens" : "One Nation"} join in ${onWords}, when a poll on this issue first offered all ${countWord(d.parties.length)} by name. Labor and the Coalition step down at the dashed line only because voters are then split ${countWord(d.parties.length)} ways. Lines are monthly model estimates${ends}${bands}.${dots}` :
      two ? `${d.b > REDBRIDGE_X - .05 ? `No poll on this issue offered all ${countWord(d.parties.length)} by name before ${onWords}` : "One Nation was not offered before late 2025"}, so this window compares Labor with the Coalition among voters naming one of those two. Lines are monthly model estimates${bands}.${dots}` :
      `Each party’s share of voters naming ${currentSet} as best on ${what}; lines are monthly model estimates${ends}${bands}.${dots}${d.a < d.start.split ? ` They start when pollsters first offered all ${countWord(d.parties.length)} by name.` : ""}`;
    if (!loading && bridged(d)) text += " Dotted where no poll asked for months.";
    if (c.metric === "sal" && c.issue === "climate" && d.a < REDBRIDGE_X) text += " Before December 2025 the line follows Ipsos’s question about the environment, which doesn’t name climate change.";
    if (c.metric === "own" && !previous && (joined || two) && d.inside.length && d.a < d.inside[0].x - .1) text += ` No poll asked between the election and ${xMonth(d.inside[0].x)}.`;
    if (four && c.metric === "own" && !two) text += " The Greens lane uses only waves that offered the party, with RedBridge its regular source.";
    const grn = item.grnTop;
    if (c.metric === "own" && !previous && !two && grn && !item.own4) text += ` ${grn.house} also offers the Greens, who come first: ${Math.round(grn.grn)}% of all voters to ${ISSUE_NAMES[grn.next]}’s ${Math.round(grn.nextV)}%.`;
    text += smoothSaid(previous);
    if (loading) text = waiting();
    /* where the full note runs past three lines (caption-fit.js): as many of its sentences as still
       reach the reason for the drop, else that reason alone */
    const why = joined ? `Labor and the Coalition drop at the dashed line only because voters are then split ${countWord(d.parties.length)} ways, not two.`
      : two && !loading ? `This window compares Labor with the Coalition only: One Nation ${d.b > d.start.split ? `joins in ${onWords}` : "was not yet offered"}.` : "";
    $(`#${c.sectionId}-src`).shortNotes = why ? { keep: joined ? 2 : 1, list: [`${why} Lines are monthly model estimates${dots ? "; dots are polls" : ""}.`, why] } : null;
    $(`#${c.sectionId}-src`).textContent = text;
    /* the head: today's finding when the window ends today, else the window's own */
    if (!loading) {
      const w = headWords(c, d), p = polledMonths(d);
      $(`#${c.sectionId}-heading`).textContent = endsNow ? item.heads[c.metric]
        : c.metric === "own" && !two && d.inside.length ? modernOwnHead(item, d.inside, w)
        : (c.metric === "own" ? pastOwnHead : pastSalHead)(item.label, p.months, { ...w, partial: p.partial });
    }
    $(`#${c.sectionId}-dek`).textContent = c.metric === "sal" ? `% naming ${what} among their three most important issues`
      : joined ? `% naming each party best on ${what}: split two ways before ${onWords}, ${countWord(d.parties.length)} ways since`
      : two ? `% naming Labor or the Coalition best on ${what}, of those naming either`
      : `% naming each party best on ${what}, of those naming one of the ${countWord(d.parties.length)}`;
    const names = namesFor(c.metric, two, item);
    table(c, `${item.label}: monthly estimates in this window`, names, d.inside.map(m => ({ ym: m.ym, cells: m.ys })));
  }
  const specs = [
    { sectionId: "ownership-history", metric: "own", present: item => (item.own4 ? item.monthly4 : item.monthly)?.length > 1 },
    { sectionId: "over-time", metric: "sal", present: item => item.salMonthly?.length > 1 },
  ];
  /* how far back this chart's own series goes, so All and the arrows stop there */
  function reach(c) {
    if (!HISTORY) return 1990;
    if (c.issue === ALL) return ALL_FROM;
    const first = HISTORY.issues?.[c.issue]?.[c.metric]?.months?.[0]?.[0];
    return first ? mx(first) - .05 : 1990;
  }
  /* a window set on one issue may start before the next one's first month */
  function fitWindow(c) {
    const lo = reach(c), w = c.w.win;
    if (w.kind === "term") {
      const t = TERMS.find(x => x.year === w.year) || CUR;
      if (t.b != null && t.b <= lo + .1) c.w.win = { kind: "all" };
    } else if (w.kind === "span" && w.a < lo - 1e-6) {
      const width = w.b - w.a, hi = NOWX + .02;
      c.w.win = width >= hi - lo ? { kind: "all" } : { ...w, a: lo, b: lo + width };
    }
  }
  const charts = specs.map(spec => {
    const items = ISSUES.list.filter(spec.present), section = $(`#${spec.sectionId}`), select = $(`#${spec.sectionId}-issue`);
    if (!items.length) { section.hidden = true; return []; }
    const together = spec.metric === "sal" && items.length > 1;
    select.innerHTML = (together ? `<option value="${ALL}">All issues</option>` : "") + items.map(item => `<option value="${item.id}">${esc(item.label)}</option>`).join("");
    filterSelect({ select, label: "Issue" });
    const c = { issue: together ? ALL : items[0].id, metric: spec.metric, sectionId: spec.sectionId, focus: null };
    const svg = $(`#${spec.sectionId}-svg`);
    /* a name at a line's end picks that line out; pressing it again lets the others back */
    const pick = id => {
      const held = document.activeElement?.getAttribute?.("data-pick") === id;
      c.focus = c.focus === id ? null : id;
      ACTIVE = c.w; noteFor(c); c.w.chart.clear(); c.w.chart.draw();
      if (held) svg.querySelector(`[data-pick="${id}"]`)?.focus();
    };
    c.w = windowedChart({ section, lo: () => reach(c), src: () => { if (c.w) noteFor(c); }, load: () => loadHistory(),
      make: use => chart({ fig: $(`#${spec.sectionId}-fig`), svg, scene: (n, W) => sceneFor(c, W), use, pick }) });
    noteFor(c);
    select.addEventListener("change", () => {
      c.issue = select.value; c.focus = null; ACTIVE = c.w; c.w.use();
      const redraw = () => { fitWindow(c); c.w.use(); paintWindow(c.w); noteFor(c); c.w.chart.clear(); c.w.chart.draw(); };
      if (!inCur(c.w.win)) loadHistory().then(redraw); else redraw();
    });
    return c.w.chart;
  }).filter(Boolean);
  $$('[data-smooth]').forEach(b => b.addEventListener('click', () => {
    SMOOTH = !SMOOTH;
    for (const w of WINDOWS) { w.use(); w.src(); w.chart.clear(); w.chart.draw(); }
  }));
  if (document.fonts?.ready) document.fonts.ready.then(() => charts.forEach(c => c.draw()));
}

if (typeof document !== "undefined") initIssueCharts();
