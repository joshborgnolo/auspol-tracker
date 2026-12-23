/* What the AES trends page and its build share: how a question's figures
   (data/aes-all/<variable>.json) become lines, and the one sentence that
   says what they show. The page inlines this file as plain script. */
export const MIN_N = 30;                       // respondents a plotted point rests on
export const CUTS = [
  { id: "all", label: "Everyone" },
  { id: "vote", label: "By vote at that election", g: [["vote:alp", "Labor", "var(--alp)"], ["vote:lnp", "Coalition", "var(--lnp)"], ["vote:onp", "One Nation", "var(--on)"], ["vote:grn", "Greens", "var(--grn)"], ["vote:oth", "Others", "var(--oth)"]] },
  { id: "gender", label: "By gender", g: [["gender:Men", "Men"], ["gender:Women", "Women"]] },
  { id: "age", label: "By age group", g: [["age:18–34", "18–34"], ["age:35–54", "35–54"], ["age:55+", "55+"]] },
  { id: "generation", label: "By generation", g: [["generation:Gen Z", "Gen Z"], ["generation:Millennials", "Millennials"], ["generation:Gen X", "Gen X"], ["generation:Boomers", "Boomers"]] },
  { id: "education", label: "By education", g: [["education:Year 12 or less", "Year 12 or less"], ["education:TAFE or trade", "TAFE or trade"], ["education:University", "University"]] },
  { id: "housing", label: "By home", g: [["housing:Own outright", "Own outright"], ["housing:Mortgage", "Mortgage"], ["housing:Renting", "Renting"]] },
  { id: "working", label: "By work status", g: [["working:Full time", "Full time"], ["working:Part time", "Part time"], ["working:Retired", "Retired"]] },
  { id: "state", label: "By state", g: [["state:NSW", "NSW"], ["state:Vic", "Vic"], ["state:Qld", "Qld"], ["state:SA", "SA"], ["state:WA", "WA"], ["state:ACT/NT/Tas", "ACT, NT and Tas"]] },
];
export const aesCell = (D, w, id) => { const c = D.waves[String(w)] && D.waves[String(w)][id]; return c && c.n >= MIN_N && c.d ? c : null; };
export const aesHasCut = (D, cut) => cut.id === "all" || cut.g.some((g) => Object.keys(D.waves).some((w) => aesCell(D, w, g[0])));
const PAL = ["var(--a1)", "var(--a2)", "var(--a3)", "var(--a4)", "var(--a5)", "var(--a6)"];
/* the codebook's labels, as a reader would say them: its [LEADER] placeholders named, its jargon dropped */
const AES_SENTENCE_NOUNS = new Map([
  ["Industrial Relations", "industrial relations"],
  ["Health and Medicare", "health and Medicare"],
  ["Management of the economy", "management of the economy"],
  ["Government debt", "government debt"],
  ["Superannuation", "superannuation"],
]);
export function aesLabel(s) {
  let label = s.replace(/\[PREVIOUS ALP LEADER\]/g, "the previous Labor leader").replace(/\[PREVIOUS LIBERAL LEADER\]/g, "the previous Liberal leader")
    .replace(/\[ALP LEADER\]/g, "the Labor leader").replace(/\[LIBERAL LEADER\]/g, "the Liberal leader").replace(/\[PRIME MINISTER\]/g, "the prime minister")
    .replace(/\[ONE NATION PARTY LEADER\]/g, "the One Nation leader").replace(/\[DEMOCRATS LEADER\]/g, "the Democrats leader").replace(/\[GREENS LEADER\]/g, "the Greens leader")
    .replace(/ - ASCRG ver 3$/, "").replace(/\bH of R\b/g, "the House of Representatives").replace(/^Statement describes (.+?) - /, "Statement describes $1: ")
    .replace(/ - Over past 5 yrs have you done to express views$/, ", in the past five years").replace(/^Quiz /, "Quiz: ")
    .replace(/\bHow to Vote card\b/g, "how-to-vote card");
  for (const [formal, sentence] of AES_SENTENCE_NOUNS) label = label.replaceAll(formal, sentence);
  return label;
}

/* Both the build and browser readers use this, so a question change keeps
   its label and answer text on the same wording. Raw survey labels stay intact. */
export function aesQuestion(Q) {
  Q.label = aesLabel(Q.label);
  if (Q.names) Q.names = Q.names.map(aesLabel);
  return Q;
}
const short = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/* the lines of one question under one comparison: { ws, lines:[{name, short, color, pts:[{w,y,n}]}], trimmed }.
   "Everyone" draws the six most-chosen answers; a group comparison draws one answer for each group.
   With some 2,000 respondents an answer others choose has no exact 0.0% share: a wave that shows one is a
   wave that did not offer (or did not code) that answer. Those points are left out, so the line breaks
   there instead of collapsing to nothing. */
export function aesSeries(D, cutId, ans) {
  let ws = Object.keys(D.waves).map(Number).sort((a, b) => a - b);
  /* a tick-box question some elections recorded only for those who ticked: that wave is one answer at 100%
     while the question's other waves split. Such a wave says nothing about the rest, so it is left out. */
  const top = (w) => { const c = aesCell(D, w, "all"); return c ? Math.max(...c.d) : 0; };
  const ticked = D.codes.length > 1 && ws.some((w) => top(w) < 97) ? ws.filter((w) => top(w) >= 99.9) : [];
  ws = ws.filter((w) => !ticked.includes(w));
  let lines, trimmed = false;
  if (cutId === "all") {
    const mean = D.codes.map((c, i) => { let s = 0, k = 0; ws.forEach((w) => { const c0 = aesCell(D, w, "all"); if (c0) { s += c0.d[i]; k++; } }); return k ? s / k : 0; });
    const order = mean.map((m, i) => i).sort((a, b) => mean[b] - mean[a]).slice(0, 6);
    lines = order.map((i, k) => {
      let pts = ws.map((w) => { const c0 = aesCell(D, w, "all"); return c0 ? { w, y: c0.d[i], n: c0.n } : null; }).filter(Boolean);
      if (pts.some((p) => p.y > 0)) {
        const before = pts.length;
        pts = pts.filter((p) => p.y > 0);
        if (pts.length < before) trimmed = true;
      }
      const name = D.names[i] || "Answer " + D.codes[i];
      return { i, name, short: short(name, 30), abbr: (D.short && D.short[i]) || short(name, 11), color: PAL[k % PAL.length], pts };
    });
  } else {
    const set = CUTS.filter((c) => c.id === cutId)[0];
    lines = set.g.map((g, k) => ({
      name: g[1], short: g[1], abbr: short(g[1], 11), color: g[2] || PAL[k % PAL.length],
      pts: ws.map((w) => { const c0 = aesCell(D, w, g[0]); return c0 ? { w, y: c0.d[ans], n: c0.n } : null; }).filter(Boolean),
    }));
  }
  lines = lines.filter((l) => l.pts.length);
  /* a sub-answer asked at one election alone is a dot, not a trend: left out while other answers have a run */
  if (lines.some((l) => l.pts.length > 1)) lines = lines.filter((l) => l.pts.length > 1);
  const used = ws.filter((w) => lines.some((l) => l.pts.some((p) => p.w === w)));
  return { ws: used, lines, trimmed, ticked };
}
const pc = (v) => Math.round(v) + "%";
/* a line's latest unbroken stretch: the run of elections up to its last point with none missing between, which is
   all two readings can fairly be compared across */
export function aesRun(V, l) {
  const idx = (p) => V.ws.indexOf(p.w);
  let k = l.pts.length - 1;
  while (k > 0 && idx(l.pts[k - 1]) === idx(l.pts[k]) - 1) k--;
  return l.pts.slice(k);
}
/* the answer that moved furthest across its latest unbroken stretch (a tie goes to the answer listed first) */
export function aesBest(V) {
  const mv = (l) => { const r = aesRun(V, l); return r.length > 1 ? Math.round(Math.abs(r[r.length - 1].y - r[0].y) * 10) : -1; };
  return V.lines.slice().sort((a, b) => mv(b) - mv(a) || a.i - b.i)[0];
}
/* one sentence, only what the two ends of the figures say */
export function aesFinding(D, V, cutId, ans) {
  if (!V.lines.length) return D.label + ".";
  const last = (l) => l.pts[l.pts.length - 1];
  if (cutId === "all") {
    const best = aesBest(V), run = aesRun(V, best), f = run[0], l = run[run.length - 1];
    return D.label + ": " + (f.w === l.w ? "“" + best.name + "” " + pc(l.y) + " in " + l.w + "." : "“" + best.name + "” " + pc(f.y) + " in " + f.w + ", " + pc(l.y) + " in " + l.w + ".");
  }
  for (let j = V.ws.length - 1; j >= 0; j--) {
    const at = V.lines.map((l) => ({ n: l.name, p: l.pts.filter((p) => p.w === V.ws[j])[0] })).filter((o) => o.p).sort((a, b) => b.p.y - a.p.y);
    if (at.length < 2) continue;
    return D.label + ", answering “" + D.names[ans] + "” in " + V.ws[j] + ": " + at[0].n + " " + pc(at[0].p.y) + ", " + at[at.length - 1].n + " " + pc(at[at.length - 1].p.y) + ".";
  }
  return D.label + ".";
}
