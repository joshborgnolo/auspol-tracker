/* What the AES trends page and its build share: how a question's figures (data/aes-all/<variable>.json)
   become lines with their 95% intervals, the ten lead charts, and the sentences over them. Every claim
   in a heading is behind a two-sided 95% test. The page inlines this file as plain script. */
export const MIN_N = 30, HOLLOW = 100, Z = 1.96;       // respondents: under 30 nothing is drawn, under 100 a hollow dot
/* the comparisons: [key in the data, name on the chart, colour, the voters in a sentence, a phone's name] */
export const CUTS = [
  { id: "all", label: "Everyone" },
  { id: "vote", label: "By vote", g: [["vote:alp", "Labor", "var(--alp)", "Labor voters"], ["vote:lnp", "Coalition", "var(--lnp)", "Coalition voters"], ["vote:grn", "Greens", "var(--grn)", "Greens voters"], ["vote:onp", "One Nation", "var(--on)", "One Nation voters", "One Nat."]] },
  { id: "gender", label: "By gender", g: [["gender:Men", "Men", "var(--a2)", "Men"], ["gender:Women", "Women", "var(--a4)", "Women"]] },
  { id: "age", label: "By age", g: [["age:18–34", "18–34", "var(--a3)", "Voters aged 18–34"], ["age:35–54", "35–54", "var(--a2)", "Voters aged 35–54"], ["age:55+", "55+", "var(--a4)", "Voters aged 55 and over"]] },
  { id: "generation", label: "By generation", g: [["generation:Gen Z", "Gen Z", "var(--a3)", "Gen Z voters"], ["generation:Millennials", "Millennials", "var(--a2)", "Millennials", "Millen."], ["generation:Gen X", "Gen X", "var(--a5)", "Gen X voters"], ["generation:Boomers", "Boomers", "var(--a4)", "Boomers"]] },
  { id: "education", label: "By education", g: [["education:Year 12 or less", "Year 12 or less", "var(--a4)", "Voters with Year 12 or less", "Year 12"], ["education:TAFE or trade", "TAFE or trade", "var(--a3)", "Voters with a TAFE or trade qualification", "TAFE"], ["education:University", "University", "var(--a2)", "University graduates", "Uni"]] },
  { id: "housing", label: "By home", g: [["housing:Own outright", "Own outright", "var(--a4)", "Outright owners", "Owners"], ["housing:Mortgage", "Mortgage", "var(--a2)", "Voters with a mortgage"], ["housing:Renting", "Renting", "var(--a3)", "Renters"]] },
  { id: "working", label: "By work status", g: [["working:Full time", "Full time", "var(--a2)", "Full-time workers"], ["working:Part time", "Part time", "var(--a3)", "Part-time workers"], ["working:Retired", "Retired", "var(--a4)", "Retirees"]] },
  { id: "state", label: "By state", g: [["state:NSW", "NSW", "var(--a5)", "NSW voters"], ["state:Vic", "Vic", "var(--a2)", "Victorian voters"], ["state:Qld", "Qld", "var(--a6)", "Queensland voters"], ["state:SA", "SA", "var(--a4)", "South Australian voters"], ["state:WA", "WA", "var(--a3)", "Western Australian voters"], ["state:ACT/NT/Tas", "ACT, NT, and Tas", "var(--ink2)", "Voters in the ACT, NT, and Tasmania", "Other"]] },
];
export const cutOf = (id) => CUTS.find((c) => c.id === id);

/* ---- figures ---- */
/* one cell's share of the answers `on`, out of the answers `base`, with its Wilson interval on the effective
   sample (n over the weights' design effect), which stays inside 0–100 in a small group */
export function aesShare(D, w, key, on, base, deff) {
  const c = D.waves[w] && D.waves[w][key]; if (!c || !c.d) return null;
  const at = (codes) => codes.reduce((s, k) => s + (c.d[D.codes.indexOf(k)] || 0), 0), whole = at(base || D.codes);
  if (!whole) return null;
  const n = Math.round(c.n * Math.min(1, whole / 100)), e = n / (((deff || {})[w] || {})[key] || 1);
  if (n < MIN_N) return null;
  const p = Math.min(1, at(on) / whole), z2 = Z * Z, u = p * (1 - p) / e, mid = (p + z2 / (2 * e)) / (1 + z2 / e), h = Z * Math.sqrt(u + z2 / (4 * e * e)) / (1 + z2 / e);
  return { y: p * 100, lo: Math.max(0, mid - h) * 100, hi: Math.min(1, mid + h) * 100, v: u * 1e4, n };
}
/* the average on a 0–10 scale */
export function aesMean(D, w, key, base, deff) {
  const c = D.waves[w] && D.waves[w][key]; if (!c || !c.d) return null;
  let s = 0, m = 0, q = 0; base.forEach((k) => { const v = c.d[D.codes.indexOf(k)] || 0; s += v; m += v * k; q += v * k * k; });
  const n = Math.round(c.n * Math.min(1, s / 100)); if (!s || n < MIN_N) return null;
  const y = m / s, v = (q / s - y * y) / (n / (((deff || {})[w] || {})[key] || 1)), h = Z * Math.sqrt(v);
  return { y, lo: Math.max(0, y - h), hi: Math.min(10, y + h), v, n };
}
export const zed = (a, b) => (a.y - b.y) / Math.sqrt(a.v + b.v);
/* the two-sided 95% bar for the largest of k comparisons (Bonferroni) */
export function aesCrit(k) {
  const tail = (z) => { const t = 1 / (1 + 0.2316419 * z); return Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); };
  let a = 1, b = 6; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (tail(m) > 0.025 / Math.max(1, k)) a = m; else b = m; }
  return (a + b) / 2;
}
/* the elections whose answers fit the scale. Left out: one that put the question with other answers (over a tenth
   of them outside the scale), one that did not offer the middle, and one that recorded only those who ticked. */
export function aesWaves(D, q) {
  const part = (w, codes) => { const c = D.waves[w].all; return codes.reduce((s, k) => s + (c.d[D.codes.indexOf(k)] || 0), 0); };
  return Object.keys(D.waves).map(Number).sort((a, b) => a - b).filter((w) => {
    const c = D.waves[w].all; if (!c || !c.d || c.n < MIN_N) return false;
    if (q.base.length > 1 && Math.max(...c.d) >= 99.9) return false;
    if (part(w, [...q.base, ...(q.drop || [])]) < 90) return false;
    if (q.mean) return part(w, [q.base[0]]) > 0;
    return !q.mid || q.mid.every((k) => part(w, [k]) > 0);
  });
}

/* ---- the colours of a scale: side one from the foot, side two from the top, the middle grey ---- */
const S1 = "var(--s1)", S2 = "var(--s2)";
const tint = (c, k, n) => (n < 2 || k === 0 ? c : `color-mix(in srgb,${c} ${Math.round(100 - 58 * k / (n - 1))}%,var(--bg))`);
/* the order answers stack in, from the foot, each with its colour */
export function aesStack(q) {
  const a = q.foot, b = q.top;
  return [...a.map((k, i) => ({ k, c: tint(S1, i, a.length), t: S1, full: i === 0 })), ...(q.mid || []).map((k) => ({ k, c: "color-mix(in srgb,var(--ink) 13%,var(--bg))", t: "var(--ink2)" })),
    ...b.map((k, i) => ({ k, c: tint(S2, b.length - 1 - i, b.length), t: S2, full: i === b.length - 1 }))];
}

/* ---- the ten lead charts ----
   A chart has one or more modes; a mode has questions (v, and its scale: foot, mid, top, drop) and lines, each
   the share giving the answers `on`. `pick` lines can be compared across groups. `to` and `do` finish
   "are more likely to …" and "% of voters …". */
const LIB = { 1993: "Hewson", 1996: "Howard", 1998: "Howard", 2001: "Howard", 2004: "Howard", 2007: "Howard", 2010: "Abbott", 2013: "Abbott", 2016: "Turnbull", 2019: "Morrison", 2022: "Morrison", 2025: "Dutton" };
const ALP = { 1993: "Keating", 1996: "Keating", 1998: "Beazley", 2001: "Beazley", 2004: "Latham", 2007: "Rudd", 2010: "Gillard", 2013: "Rudd", 2016: "Shorten", 2019: "Shorten", 2022: "Albanese", 2025: "Albanese" };
const WON = { 1996: "lnp", 1998: "lnp", 2001: "lnp", 2004: "lnp", 2007: "alp", 2010: "alp", 2013: "lnp", 2016: "lnp", 2019: "lnp", 2022: "alp", 2025: "alp" };
/* a leader's quality: its name in the menu, and the words voters were given */
export const TRAITS = { strg: ["Strong leadership", "provides strong leadership"], int: ["Intelligent", "intelligent"], know: ["Knowledgeable", "knowledgeable"], sens: ["Sensible", "sensible"], hon: ["Honest", "honest"], trus: ["Trustworthy", "trustworthy"], comp: ["Compassionate", "compassionate"], insp: ["Inspiring", "inspiring"] };
const saw = (t, who) => (t === "strg" ? "saw strong leadership in " + who : "rated " + who + " " + TRAITS[t][1]);
const see = (t, who) => (t === "strg" ? "see strong leadership in " + who : "rate " + who + " " + TRAITS[t][1]);
const FAR = { names: ["Gone much too far", "Gone too far", "About right", "Not far enough", "Not nearly far enough"], abbr: ["Much too far", "Too far", "About right", "Not enough", "Nowhere near"] };
const AGREE = { names: ["Strongly agree", "Agree", "Neither", "Disagree", "Strongly disagree"], abbr: ["Agree, str.", "Agree", "Neither", "Disagree", "Disagr., str."] };
const LIKELY = { names: ["Very likely", "Fairly likely", "Not very likely"], abbr: ["Very", "Fairly", "Not very"] };
const threat = (v, who) => ({ v, foot: [1, 2], top: [3], ...LIKELY, ask: "how likely " + who + " is to be a security threat to Australia" });
export const LEADS = [
  { id: "democracy", own: "vote", modes: [{
    qs: [{ v: "stfaudem", foot: [1, 2], top: [3, 4], names: ["Very satisfied", "Fairly satisfied", "Not very satisfied", "Not at all satisfied"], abbr: ["Very", "Fairly", "Not very", "Not at all"], ask: "the way democracy works in Australia" }],
    lines: [{ q: 0, on: [1, 2], name: "Satisfied", color: S1, pick: 1, do: "are satisfied with democracy", to: "be satisfied with democracy" }],
    dek: "% very or fairly satisfied with the way democracy works in Australia" }] },
  { id: "immigration", own: "all", link: ["Polls on immigration since 1990", "../public-opinion/"], modes: [{
    qs: [{ v: "imginc", foot: [5, 4], mid: [3], top: [2, 1], names: ["Reduced a lot", "Reduced a little", "About the same", "Increased a little", "Increased a lot"], abbr: ["Cut a lot", "Cut a little", "The same", "Up a little", "Up a lot"], ask: "the number of immigrants allowed into Australia" }],
    lines: [{ q: 0, on: [5, 4], name: "Reduced", color: S1, pick: 1, do: "want fewer immigrants", to: "want fewer immigrants", dek: "% wanting the number of immigrants allowed into Australia reduced" },
      { q: 0, on: [3], name: "The same", abbr: "Same", color: "var(--mute)", thin: 1 },
      { q: 0, on: [2, 1], name: "Increased", abbr: "More", color: S2, pick: 1, do: "want more immigrants", to: "want more immigrants", dek: "% wanting the number of immigrants allowed into Australia increased" }],
    dek: "% wanting the number of immigrants allowed into Australia reduced, kept about the same, or increased" }] },
  { id: "leaders", own: "all", modeLabel: "Quality", modes: Object.entries(TRAITS).map(([t, [label, words]]) => {
    const q = (p, who) => ({ v: p + t, foot: [1, 2], top: [3, 4], names: ["Extremely well", "Quite well", "Not too well", "Not well at all"], abbr: ["Extremely", "Quite", "Not too", "Not at all"], ask: `how well “${words}” describes the ${who} leader` });
    return { label, trait: t, qs: [q("libl", "Liberal"), q("alpl", "Labor")],
      lines: [{ q: 0, on: [1, 2], name: "Liberal", color: "var(--lnp)", lead: LIB, pick: 1, dek: `% saying “${words}” describes the Liberal leader extremely or quite well` }, { q: 1, on: [1, 2], name: "Labor", color: "var(--alp)", lead: ALP, pick: 1, dek: `% saying “${words}” describes the Labor leader extremely or quite well` }],
      dek: `% saying “${words}” describes each party’s leader extremely or quite well`, note: "The study’s file has the two leaders’ 2001 ratings swapped; they are corrected here." }; }) },
  { id: "abroad", own: "all", modeLabel: "Question", modes: [
    { label: "Security threats", qs: [threat("srthtcn", "China"), threat("srthtid", "Indonesia"), threat("srthtus", "the United States")],
      lines: [["China", 0, "var(--a4)"], ["Indonesia", 1, "var(--a3)"], ["United States", 2, "var(--a2)", "US"]].map(([name, q, color, abbr]) => { const who = name === "United States" ? "the United States" : name; return { q, on: [1, 2], name, abbr, color, pick: 1, do: `see ${who} as a likely threat`, to: `see ${who} as a likely threat`, dek: `% calling ${who} a very or fairly likely security threat to Australia` }; }),
      dek: "% calling each country a very or fairly likely security threat to Australia", latest: 1 },
    { label: "Trust in the US", qs: [{ v: "auusdef", foot: [1, 2], top: [3, 4], names: ["A great deal", "A fair amount", "Not very much", "None at all"], abbr: ["Great deal", "Fair amount", "Not much", "None"], ask: "how much they trust the United States to defend Australia if it were threatened" }],
      lines: [{ q: 0, on: [1, 2], name: "Trust the US", abbr: "Trust", color: S1, pick: 1, do: "trust the United States to defend Australia", to: "trust the United States to defend Australia" }],
      dek: "% with a great deal or a fair amount of trust in the United States to defend Australia if it were threatened" }] },
  { id: "tax", own: "all", modes: [{
    qs: [{ v: "taxvsscl", foot: [1, 2], mid: [3], top: [4, 5], names: ["Lower taxes, strongly", "Lower taxes, mildly", "Depends", "More spending, mildly", "More spending, strongly"], abbr: ["Tax, strong", "Tax, mild", "Depends", "Spend, mild", "Spend, str."], ask: "reducing taxes or spending more on social services" }],
    lines: [{ q: 0, on: [1, 2], name: "Lower taxes", abbr: "Low tax", color: S1, pick: 1, to: "favour lower taxes", do: "favour lower taxes", dek: "% favouring lower taxes over more spending on social services" }, { q: 0, on: [3], name: "Depends", color: "var(--mute)", thin: 1 },
      { q: 0, on: [4, 5], name: "More social spending", abbr: "Spend", color: S2, pick: 1, to: "favour more social spending", do: "favour more social spending", dek: "% favouring more spending on social services over lower taxes" }],
    dek: "% favouring each when asked to choose between reducing taxes and spending more on social services" }] },
  { id: "land", own: "all", modes: [{
    qs: [{ v: "aborland", foot: [1, 2], mid: [3], top: [4, 5], ...FAR, ask: "land rights for Indigenous Australians" }],
    lines: [{ q: 0, on: [1, 2], name: "Too far", color: S1, pick: 1, do: "say Indigenous land rights have gone too far", to: "say Indigenous land rights have gone too far", dek: "% saying land rights for Indigenous Australians have gone too far or much too far" }, { q: 0, on: [3], name: "About right", color: "var(--mute)", thin: 1 },
      { q: 0, on: [4, 5], name: "Not far enough", abbr: "Not enough", color: S2, pick: 1, do: "say Indigenous land rights have not gone far enough", to: "say Indigenous land rights have not gone far enough", dek: "% saying land rights for Indigenous Australians have not gone far, or nearly far, enough" }],
    dek: "% saying land rights for Indigenous Australians have gone too far, are about right, or have not gone far enough" }] },
  { id: "women", own: "gender", modes: [{
    qs: [{ v: "eqoppwom", foot: [5, 4], mid: [3], top: [2, 1], names: FAR.names.slice().reverse(), abbr: FAR.abbr.slice().reverse(), ask: "equal opportunities for women" }],
    lines: [{ q: 0, on: [5, 4], name: "Not far enough", abbr: "Not enough", color: S1, pick: 1, do: "say equal opportunities for women have not gone far enough", to: "say equal opportunities for women have not gone far enough", dek: "% saying equal opportunities for women have not gone far, or nearly far, enough" }, { q: 0, on: [3], name: "About right", color: "var(--mute)", thin: 1 },
      { q: 0, on: [2, 1], name: "Too far", color: S2, pick: 1, do: "say equal opportunities for women have gone too far", to: "say equal opportunities for women have gone too far", dek: "% saying equal opportunities for women have gone too far or much too far" }],
    dek: "% saying equal opportunities for women have not gone far enough, are about right, or have gone too far", note: "In 1987 voters were offered three answers, not five." }] },
  { id: "power", own: "all", modes: [{
    qs: [{ v: "bigbsnpwr", foot: [1, 2], mid: [3], top: [4, 5], ...AGREE, ask: "whether big business has too much power" }, { v: "trupwr", foot: [1, 2], mid: [3], top: [4, 5], ...AGREE, ask: "whether trade unions have too much power" }],
    lines: [{ q: 0, on: [1, 2], name: "Big business", abbr: "Business", color: S2, pick: 1, do: "say big business has too much power", to: "say big business has too much power", dek: "% agreeing that big business has too much power" }, { q: 1, on: [1, 2], name: "Trade unions", abbr: "Unions", color: S1, pick: 1, do: "say trade unions have too much power", to: "say trade unions have too much power", dek: "% agreeing that trade unions have too much power" }],
    dek: "% agreeing that each has too much power" }] },
  { id: "social", own: "all", modes: [{
    qs: [{ v: "abortion", foot: [1], mid: [2], top: [3], drop: [4], names: ["Readily available", "Special circumstances", "Never allowed"], abbr: ["Readily", "Special", "Never"], ask: "abortion" }, { v: "marij", foot: [1, 2], mid: [3], top: [4, 5], drop: [6], ...AGREE, ask: "decriminalising marijuana" }, { v: "deathpt", foot: [1, 2], mid: [3], top: [4, 5], drop: [6], ...AGREE, ask: "bringing back the death penalty for murder" }],
    lines: [{ q: 0, on: [1], name: "Abortion", color: "var(--a2)", pick: 1, what: "abortion", do: "support readily available abortion", to: "support readily available abortion", dek: "% saying women should be able to obtain an abortion readily when they want one" }, { q: 1, on: [1, 2], name: "Marijuana", color: "var(--a3)", pick: 1, what: "decriminalising marijuana", do: "support decriminalising marijuana", to: "support decriminalising marijuana", dek: "% agreeing that smoking marijuana should be decriminalised" },
      { q: 2, on: [1, 2], name: "Death penalty", abbr: "Death pen.", color: "var(--a4)", pick: 1, what: "the death penalty", do: "support the death penalty for murder", to: "support the death penalty for murder", dek: "% agreeing that the death penalty should be brought back for murder" }],
    dek: "% who say abortion should be readily available, and who agree with decriminalising marijuana and bringing back the death penalty for murder", note: "“Don’t know” and “not sure” are left out." }] },
  { id: "cards", own: "all", modes: [{
    qs: [{ v: "vtcrdhor", foot: [1], top: [2], names: ["Followed a card", "Own preferences"], abbr: ["Card", "Own"], ask: "how they chose their preferences" }],
    lines: [{ q: 0, on: [1], name: "Followed a card", abbr: "Card", color: S1, pick: 1, do: "followed a how-to-vote card", to: "follow a how-to-vote card" }],
    dek: "% who followed a how-to-vote card for the House of Representatives, rather than deciding their own preferences" }] },
];
for (const c of LEADS) for (const m of c.modes) for (const q of m.qs) q.base = [...q.foot, ...(q.mid || []), ...q.top];

/* ---- a mode's figures ---- `get(v)` gives a question's file */
export const lineAt = (m, l, w, key, get, deff) => { const q = m.qs[l.q], D = get(q.v); return q.mean ? aesMean(D, w, key, q.base, deff) : aesShare(D, w, key, l.on, q.base, deff); };
export const wavesOf = (m, l, get) => { const q = m.qs[l.q]; let ws = aesWaves(get(q.v), q);
  /* an answer nobody gave at one election was not on offer there */
  if (l.nominal) ws = ws.filter((w) => { const s = aesShare(get(q.v), w, "all", l.on, q.base); return s && s.y > 0; });
  return ws; };
export const modeWaves = (m, get) => [...new Set(m.lines.flatMap((l) => wavesOf(m, l, get)))].sort((a, b) => a - b);
export const hasCut = (m, cut, get) => cut === "all" || m.lines.some((l) => wavesOf(m, l, get).some((w) => cutOf(cut).g.filter((g) => lineAt(m, l, w, g[0], get)).length > 1));

/* ---- the words ---- */
const inline = (s) => (/^(Labor|Coalition|Greens|One Nation|Gen |Millenn|Boomers|NSW|Victorian|Queensland|South|Western)/.test(s) ? s : s[0].toLowerCase() + s.slice(1));
const r0 = (v) => Math.round(v) + "%";
const list = (a) => (a.length < 3 ? a.join(" and ") : a.slice(0, -1).join(", ") + ", and " + a[a.length - 1]);
/* "x% of voters …, up from y% in year": the year is the significant difference that is largest, or the election before */
function trendHead(m, l, get, deff, back) {
  const ws = wavesOf(m, l, get), L = ws[ws.length - 1], now = lineAt(m, l, L, "all", get, deff), old = (back ? ws.slice(-2, -1) : ws.slice(0, -1)).map((w) => ({ w, s: lineAt(m, l, w, "all", get, deff) }));
  const crit = aesCrit(old.length), far = old.filter((o) => Math.abs(zed(now, o.s)) > crit).sort((a, b) => Math.abs(b.s.y - now.y) - Math.abs(a.s.y - now.y))[0];
  return r0(now.y) + " of voters " + (L < 2025 ? l.do.replace(/^support /, "supported ") + " in " + L : l.do) + (far ? ", " + (now.y > far.s.y ? "up" : "down") + " from " + r0(far.s.y) + " in " + far.w : "");
}
/* solo: one question of several is on show (every answer to it), so the heading is about that one */
export function aesHead(id, m, cut, pick, get, deff, solo) {
  const l = m.lines[pick], ws = wavesOf(m, l, get), L = ws[ws.length - 1], at = (ln, w, key) => lineAt(m, ln, w, key, get, deff);
  if (cut === "all" && solo && m.qs.length > 1) return l.lead ? r0(at(l, L, "all").y) + " of voters " + saw(m.trait, l.lead[L]) : trendHead(m, l, get, deff);
  if (cut === "all") {
    if (id === "tax") {
      const [A, , B] = m.lines, D = get("taxvsscl"), q = m.qs[0];
      const d = (w) => { const a = at(A, w, "all").y / 100, b = at(B, w, "all").y / 100, e = D.waves[w].all.n / (((deff || {})[w] || {}).all || 1); return (a - b) / Math.sqrt((a + b - (a - b) ** 2) / e); }, now = d(L);
      if (Math.abs(now) < Z) return "Voters are split between lower taxes and more social spending";
      const rev = ws.filter((w) => Math.abs(d(w)) > Z && d(w) * now < 0).pop(), n = ["lower taxes", "more social spending"]; if (now < 0) n.reverse();
      return "Voters favour " + n[0] + " over " + n[1] + (rev ? ", the reverse of " + rev : "");
    }
    if (id === "leaders") {
      const t = m.trait, me = LIB[L], a = at(m.lines[0], L, "all"), b = at(m.lines[1], L, "all"), others = ws.filter((w) => LIB[w] !== me).map((w) => at(m.lines[0], w, "all"));
      const inn = t === "strg" ? "in " : "";
      if (others.every((o) => zed(o, a) > Z)) return "Fewer voters " + saw(t, me) + " than " + inn + "any other Liberal leader since " + ws[0];
      const z = zed(b, a); if (Math.abs(z) < Z) return "No significant difference between " + ALP[L] + " and " + me + " on “" + TRAITS[t][1] + "”";
      const [h, o] = z > 0 ? [ALP[L], me] : [me, ALP[L]]; return "More voters " + saw(t, h) + " than " + inn + o;
    }
    if (id === "power") {
      const [a, b] = m.lines.map((ln) => at(ln, L, "all"));
      if (Math.abs(zed(a, b)) < Z) return "No significant difference between the shares who say big business and trade unions have too much power";
      return r0(a.y) + " of voters say big business has too much power; " + r0(b.y) + " say trade unions do";
    }
    if (id === "social") {
      const up = [], down = [];
      m.lines.forEach((ln) => { const w = wavesOf(m, ln, get), z = zed(at(ln, w[w.length - 1], "all"), at(ln, w[0], "all")); if (Math.abs(z) > Z) (z > 0 ? up : down).push(ln.what); });
      if (!up.length && !down.length) return "No significant change in support for abortion, decriminalising marijuana, or the death penalty";
      return "Support has " + [up.length ? "grown for " + list(up) : "", down.length ? "fallen for " + list(down) : ""].filter(Boolean).join(", and ");
    }
    if (m.latest) {
      /* the line that moved most since the election before, if any moved significantly */
      const mv = m.lines.map((ln) => { const w = wavesOf(m, ln, get), z = [at(ln, w[w.length - 1], "all"), at(ln, w[w.length - 2], "all")]; return { ln, d: Math.abs(z[0].y - z[1].y), z: Math.abs(zed(...z)) }; }).filter((o) => o.z > aesCrit(m.lines.length)).sort((a, b) => b.d - a.d)[0];
      return trendHead(m, mv ? mv.ln : m.lines[0], get, deff, !!mv);
    }
    return trendHead(m, l, get, deff);
  }
  const say = (a, b, w) => { const late = w < 2025; return a + (id === "leaders" || late ? " were" : " are") + " more likely than " + inline(b) + " to " + (id === "leaders" ? see(m.trait, l.lead[w]) : l.to) + (late ? " in " + w : ""); };
  const group = (w) => cutOf(cut).g.map((g) => ({ k: g[0], nm: g[3], s: at(l, w, g[0]) })).filter((g) => g.s && g.s.n >= HOLLOW);
  const W = ws.slice().reverse().find((w) => group(w).length > 1); if (!W) return trendHead(m, l, get, deff);
  if (id === "democracy" && cut === "vote") {
    const P = ws[ws.indexOf(W) - 1], [a, b] = ["vote:alp", "vote:lnp"].map((c) => zed(at(l, W, c), at(l, P, c))).map((z) => (z > Z ? "rose" : z < -Z ? "fell" : ""));
    if (a && b && a !== b) return "Satisfaction with democracy " + a + " among Labor voters and " + b + " among Coalition voters in " + W;
  }
  const gs = group(W).sort((x, y) => y.s.y - x.s.y), k = gs.length * (gs.length - 1) / 2, crit = aesCrit(k);
  /* by vote the two main parties first; otherwise the highest group against the lowest */
  const two = cut === "vote" ? gs.filter((g) => /alp|lnp/.test(g.k)) : [];
  if (two.length === 2 && zed(two[0].s, two[1].s) > crit) return say(two[0].nm, two[1].nm, W);
  if (zed(gs[0].s, gs[gs.length - 1].s) > crit) return say(gs[0].nm, gs[gs.length - 1].nm, W);
  return "No significant difference " + cutOf(cut).label.toLowerCase() + " in the share who " + (id === "leaders" ? saw(m.trait, l.lead[W]) : W < 2025 ? l.do.replace(/^support /, "supported ") : l.do) + (W < 2025 ? " in " + W : "");
}
/* a heading as markup: a how-to-vote card is never split across lines */
export const aesHeadHtml = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c])).replace(/how-to-vote/g, '<span style="white-space:nowrap">how-to-vote</span>');
export function aesDek(id, m, cut, pick, all, get, deff) {
  const l = m.lines[pick];
  if (all) return "% giving each answer on " + m.qs[l.q].ask;
  let d = cut === "all" ? m.dek : l.dek || m.dek;
  if (id === "democracy" && cut === "vote") {
    const ws = wavesOf(m, l, get), at = (w, p) => lineAt(m, l, w, "vote:" + p, get, deff), n = ws.filter((w) => zed(at(w, WON[w]), at(w, WON[w] === "alp" ? "lnp" : "alp")) > Z).length;
    d += ". The winning side’s voters were the more satisfied after " + n + " of the " + ws.length + " elections";
  }
  return d;
}

/* ---- the explorer: any question, given a scale from its answers ----
   [the answers in order, as the file words them; the answers for the foot / middle / top, strongest first at the foot
   and last at the top; the two sides' names; the two sides' names on a phone] */
const SCALES = [
  [/^strongly ag+ree\|agree\|neither/, "12/3/45", "Agree", "Disagree"],
  [/^extremely well\|/, "12//34", "Well", "Not well"],
  [/^extremely important\|quite important\|not very important/, "1/2/34", "Extremely important", "Not important", "Extremely", "Not"],
  [/^very important\|fairly important\|not very important/, "12//34", "Important", "Not important", "Important", "Not"],
  [/^a great deal of confidence\|/, "12//34", "Confident", "Not confident", "Confident", "Not"],
  [/^a great deal\|a fair amount\|/, "12//34", "A great deal or a fair amount", "Not much or none", "Fair amount +", "Not much"],
  [/^a good deal\|some\|not much\|/, "12//34", "A good deal or some", "Not much or none", "Some or more", "Not much"],
  [/^frequently\|occasionally\|/, "12//34", "Frequently or occasionally", "Rarely or not at all", "At times", "Rarely"],
  [/^very likely\|fairly likely\|not very/, "12//3", "Likely", "Not very likely", "Likely", "Not very"],
  [/^very likely\|somewhat likely\|/, "12//34", "Likely", "Unlikely"],
  [/^much more than now\|/, "12/3/45", "More than now", "Less than now", "More", "Less"],
  [/^gone much too far\|/, "12/3/45", "Too far", "Not far enough", "Too far", "Not enough"],
  [/^a lot better\|/, "12/3/45", "Better", "Worse"],
  [/^increased a lot\|increased a little\|stayed/, "12/3/45", "Increased", "Fallen"],
  [/^increased a lot\|increased a little\|remain/, "54/3/21", "Reduced", "Increased"],
  [/^increased\|stayed/, "1/2/3", "Increased", "Decreased"],
  [/^a good effect\|/, "1/2/3", "A good effect", "A bad effect", "Good", "Bad"],
  [/^very satisfied\|/, "12//34", "Satisfied", "Not satisfied", "Satisfied", "Not"],
  [/^1 not urgent\|/, "54/3/21", "Urgent", "Not urgent"],
  [/^very serious\|/, "12//34", "Serious", "Not serious"],
  [/^very worried\|somewhat worried\|/, "12//3", "Worried", "Not worried"],
  [/^very worried\|quite worried\|/, "12//34", "Worried", "Not worried"],
  [/^more worried\|/, "1/3/2", "More worried", "Less worried"],
  [/^very easy\|/, "12//34", "Easy", "Hard"],
  [/^strongly favour compulsory/, "12//34", "Compulsory", "Voluntary"],
  [/^definitely would have voted\|/, "12/3/45", "Would have voted", "Would not", "Would vote", "Would not"],
  [/^definitely lowered/, "12//34", "Lower to 16", "Stay at 18"],
  [/^strongly favour becoming republic/, "12//34", "Republic", "Keep the monarch", "Republic", "Monarch"],
  [/^strongly favour election by voters/, "12//34", "Elected by voters", "Elected by Parliament", "Voters", "Parliament"],
  [/^strongly favour flag/, "12//34", "Change the flag", "Keep the flag", "Change", "Keep"],
  [/^strongly favour reducing taxes/, "12/3/45", "Lower taxes", "More social spending", "Low tax", "Spend"],
  [/^strongly (favour|support)\|/, "12//34", "Support", "Oppose"],
  [/^doing a very good job/, "12/3/45", "A good job", "A bad job", "Good", "Bad"],
  [/^a very good job/, "12//34", "A good job", "A bad job", "Good", "Bad"],
  [/^a good deal of difference/, "12//34", "Some or a good deal", "Not much or none", "Some +", "Not much"],
  [/^just about always/, "12//34", "Always or mostly", "Sometimes or never", "Mostly", "Rarely"],
  [/^usually look after/, "43//21", "Can be trusted", "Look after themselves", "Trusted", "Themselves"],
  [/^entirely run for the big/, "12/3/45", "For big interests", "For the benefit of all", "Interests", "All"],
  [/^best years definitely behind/, "12//34", "Best years behind", "Best years to come", "Behind", "To come"],
  [/^more employee control/, "1/2/3", "More", "Less"],
  [/^usually for strikers/, "1/2/3", "For strikers", "Against strikers", "For", "Against"],
  [/^much better when government controls/, "12/3/45", "Controls both", "Does not control both", "Both", "Not both"],
  [/^(alp leader|prime minister) did much/, "12/3/45", null, null],
  [/^women should be able/, "1/2/3", "Readily available", "Never allowed", "Readily", "Never"],
  [/^political parties in australia care|^1 - political parties in australia care/, "12/3/45", "Parties care", "Parties don’t care", "Care", "Don’t care"],
  [/^1 - political parties are necessary/, "12/3/45", "Parties are necessary", "Parties are not needed", "Necessary", "Not needed"],
  [/^federal politicians know/, "12/3/45", "Politicians know", "Politicians don’t know", "Know", "Don’t know"],
  [/^1 - (it makes|who people vote for can)/, "12/3/45", "Makes a big difference", "Makes no difference", "Big", "None"],
  [/^followed a how to vote/, "1//2", "Followed a card", "Own preferences", "Card", "Own"],
  [/^worth it/, "1//2", "Worth it", "Not worth it", "Worth it", "Not"],
  [/^true\|false/, "TF", "", ""],
];
/* the scales whose answers are too long, or too alike once cut, to name as the file does: in the order they stack, each with a phone's name */
const STACKS = [
  [/^alp leader did/, "Labor leader· by a lot|Labor· lot, Labor leader· somewhat|Labor· bit, About equal|Equal, Liberal leader· somewhat|Liberal· bit, Liberal leader· by a lot|Liberal· lot"],
  [/^strongly favour compulsory/, "Compulsory· strongly|Comp.· str., Compulsory|Compulsory, Voluntary|Voluntary, Voluntary· strongly|Vol.· str."],
  [/^definitely would have voted/, "Definitely would|Def. would, Probably would|Prob. would, Might or might not|Might, Probably would not|Prob. not, Definitely would not|Def. not"],
  [/^definitely lowered/, "Definitely lower to 16|Def. 16, Probably lower to 16|Prob. 16, Probably stay at 18|Prob. 18, Definitely stay at 18|Def. 18"],
  [/^political parties in australia care/, "Parties care|Care, 2, 3, 4, Parties don’t care|Don’t care"], [/^1 - political parties in australia care/, "Parties care|Care, 2, 3, 4, Parties don’t care|Don’t care"],
  [/^1 - political parties are necessary/, "Necessary, 2, 3, 4, Not needed"],
  [/^federal politicians know/, "Politicians know|Know, 2, 3, 4, Politicians don’t know|Don’t know"],
  [/^1 - (it makes|who people vote for can)/, "Makes a big difference|Big, 2, 3, 4, Makes no difference|None"],
  [/^doing a very good job/, "A very good job|Very good, A good job|Good, Neither|Neither, A bad job|Bad, A very bad job|Very bad"],
  [/^a very good job/, "A very good job|Very good, A good job|Good, A bad job|Bad, A very bad job|Very bad"],
  [/^a good deal of difference/, "A good deal, Some, Not much, None"],
  [/^followed a how to vote/, "Followed a card|Card, Own preferences|Own"],
  [/^much better when government controls/, "Much better with both|Much better, Better with both|Better, Doesn’t matter|Neither, Better without both|Worse, Much better without both|Much worse"],
  [/^usually look after/, "Usually can be trusted|Usually yes, Sometimes can be trusted|Some yes, Sometimes look after themselves|Some no, Usually look after themselves|Usually no"],
  [/^entirely run for the big/, "Entirely for big interests|All big, Mostly for big interests|Mostly big, About half and half|Half, Mostly for all|Mostly all, Entirely for all|Everyone"],
  [/^just about always/, "Just about always|Always, Most of the time|Mostly, Only some of the time|Sometimes, Never"],
  [/^usually for strikers/, "For strikers|For, Depends, Against strikers|Against"],
  [/^more employee control/, "More control|More, About the same|Same, Less control|Less"],
  [/^strongly favour reducing taxes/, "Lower taxes· strongly|Tax· str., Lower taxes· mildly|Tax· mild, Depends, More spending· mildly|Spend· mild, More spending· strongly|Spend· str."],
  [/^a lot better/, "A lot better|Lot better, A little better|Bit better, About the same|Same, A little worse|Bit worse, A lot worse|Lot worse"],
  [/^a good effect/, "A good effect|Good, Not much difference|Little, A bad effect|Bad"],
  [/^best years definitely behind/, "Definitely behind|Def. behind, Probably behind|Prob. behind, Probably to come|Prob. come, Definitely to come|Def. come"],
  [/^women should be able/, "Readily available|Readily, Special circumstances|Special, Never allowed|Never"],
  [/^strongly favour\|favour\|oppose/, "Strongly favour|Favour· str., Favour, Oppose, Strongly oppose|Oppose· str."], [/^strongly support/, "Strongly support|Support· str., Support, Oppose, Strongly oppose|Oppose· str."],
  [/^strongly favour becoming/, "Republic· strongly|Republic· str., Republic, Monarch, Monarch· strongly|Monarch· str."],
  [/^strongly favour election by voters/, "Voters· strongly|Voters· str., Voters, Parliament, Parliament· strongly|Parl.· str."],
  [/^strongly favour flag/, "Change it· strongly|Change· str., Change it|Change, Keep it|Keep, Keep it· strongly|Keep· str."],
  [/^very likely\|somewhat likely/, "Very likely, Somewhat likely|Likely, Somewhat unlikely|Unlikely, Very unlikely"],
  [/^very easy\|somewhat easy\|somewhat difficult/, "Very easy, Somewhat easy|Easy, Somewhat difficult|Hard, Very difficult|Very hard"],
  [/^very easy/, "Very easy, Somewhat easy|Easy, Somewhat hard|Hard, Very hard"],
  [/^very worried\|somewhat/, "Very worried, Somewhat worried|Somewhat, Not at all worried|Not at all"], [/^very worried\|quite/, "Very worried, Quite worried, Not very worried|Not very, Not worried at all|Not at all"],
];
const PARTY = [[/^greens, other parties and independents$/i, "Greens and all others", "var(--oth)", "Greens + all"], [/coalition|liberal-national/i, "Coalition", "var(--lnp)"], [/liberal/i, "Liberal", "var(--lnp)"], [/^(yes, to )?(australian )?labor( party)?$/i, "Labor", "var(--alp)"], [/green/i, "Greens", "var(--grn)"], [/one nation/i, "One Nation", "var(--on)"], [/national party/i, "Nationals", "var(--a4)"], [/democratic labor/i, "Democratic Labor", "var(--a5)", "DLP"], [/democrat/i, "Democrats", "var(--a3)"]];
const PAL = ["var(--a2)", "var(--a3)", "var(--a4)", "var(--a5)", "var(--a6)", "var(--a1)"];
const cutName = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
/* the file's answers, as a reader would say them */
export const aesAnswer = (s) => (s === "Selected" ? "Yes" : s === "Not selected" ? "No" : s)
  .replace(/\bag+ree\b/g, "agree").replace(/\bDont\b/g, "Don’t").replace(/\bdont\b/g, "don’t").replace(/\bdidnt\b/gi, "didn’t").replace(/\bdoesnt\b/g, "doesn’t").replace(/\bCant\b/g, "Can’t")
  .replace(/^\d+ - /, "").replace(/^\d+ (?=[A-Z])/, "").replace(/^Yes - to (?=[A-Z])/, "Yes, to ").replace(/^Yes - /, "Yes, ").replace(/^Yes, (?!to )([A-Z])/, (m, c) => "Yes, " + c.toLowerCase()).replace(/\bHow to Vote card\b/g, "how-to-vote card").replace(/^Multiple response - /, "Several: ").replace(/^Labor ALP$/, "Labor").replace(/^Liberal National Coalition$/, "Coalition");
/* the answer that is right, for the quiz on politics */
export const QUIZ = { qzaufed: "True", qzhor: "False", qzcnst: "False", qzsnt: "True", qzprl: "True" };
/* what a reader needs told about one question */
export const ASIDE = { qzelcyr: "The answers moved some 25 points in 2025 after eight steady elections, so that year’s wording may have differed.", prevthor: "From 2019 the file pools every party outside Labor, the Liberals and Nationals, independents included. Those answers are shown together as “Greens and all others”; no separate shares are inferred." };
/* the longer answers, named to fit beside a line and on a phone */
const BRIEF = Object.fromEntries(`
Have access but didn’t use it for election information|Had access, did not use it|Not used
Don’t have access to the internet|No internet access|No access
Yes, once or twice|Once or twice|Once, twice
Yes, on several occasions|Several times|Several
Yes, many times|Many times|Many
Very strong supporter|Very strong|Very
Fairly strong supporter|Fairly strong|Fairly
Not very strong supporter|Not very strong|Not very
A long time ago|A long time ago|Long ago
A few months ago before election day was announced|Before the election was called|Before call
About the time the election was announced|When it was called|At the call
In the first few weeks of the campaign|Early in the campaign|Early
A few days before election day|In the last few days|Last days
On election day|On election day|On the day
Voted in person on election day|On election day|On the day
Voted in person before election day|In person, early|Early
Cast postal vote before election day|By post|By post
Voted by phone before election day|By phone, early|Phone early
Voted by phone on election day|By phone on the day|Phone, day
Ticked a party box above the line|Above the line|Above
Decided my own preferences below the line|Below the line|Below
Other party or Independent|Other or independent|Other
Yes, to Other party or Independent|Other or independent|Other
The party leaders|Party leaders|Leaders
The policy issues|Policy issues|Policies
The candidates in your electorate|Local candidates|Candidates
The parties taken as a whole|Parties as a whole|Parties
Neither - doesn’t matter|Doesn’t matter|Neither
Abortion should be allowed only in special circumstances|Special circumstances|Special
Process and resettle offshore|Process and resettle offshore|Offshore
Process and resettle onshore in Australia|Process and resettle onshore|Onshore
Process offshore but resettle in Australia|Process offshore, resettle here|A mix
None of these options|None of these|None
Most people can be trusted|Can be trusted|Trusted
Can’t be too careful|Can’t be too careful|Careful
Maintain order in the nation|Keep order|Order
Fight rising prices|Fight rising prices|Prices
Protect freedom of speech|Protect free speech|Speech
A stable economy|A stable economy|Economy
The fight against crime|Fight crime|Crime
The Greenhouse effect|Greenhouse effect|Greenhouse
Destruction of wildlife|Loss of wildlife|Wildlife
Logging of forests|Logging|Logging
Waste disposal|Waste disposal|Waste
Soil degradation|Soil degradation|Soil
Overpopulation|Overpopulation|Population
I am a member|Members|Members
Have considered joining|Have considered joining|Considered
Have not considered joining|Have not considered joining|Have not
Would not join|Would not join|Would not
Now married OR de facto|Married or de facto|Married
Never married|Never married|Never
Divorced OR separated|Divorced or separated|Divorced
Government school|Government|Government
Catholic school|Catholic|Catholic
Other non government school|Other non-government|Other
Other non government|Other non-government|Other
No children|No children|None
Working full time for pay|Full-time work|Full time
Working part time for pay|Part-time work|Part time
Retired from paid work|Retired|Retired
A school or university student|Student|Student
Neither a good nor bad job|Neither good nor bad|Neither
Other parties|Other parties|Other
Not sure or don’t know|Not sure|Not sure
Unemployed - looking for full time work|Seeking full-time work|Seeking
Family or caring responsibilities|Family or caring|Caring
Worked for pay|Worked for pay|Worked
Never worked for pay|Never worked for pay|Never
Clerical and Administrative Workers|Clerical and administrative|Clerical
Technicians and Trades Workers|Technicians and trades|Trades
Community and Personal Service Workers|Community and personal service|Community
Sales Workers|Sales workers|Sales
Machinery Operators and Drivers|Machine operators and drivers|Drivers
Professionals|Professionals|Profess.
Non-supervisory|Not a supervisor|Not superv.
Supervisory|Supervisor|Supervisor
Upper managerial|Upper manager|Upper
Middle managerial|Middle manager|Middle
Lower managerial|Lower manager|Lower
Employee in private company or business|Private business|Private
Employee of Federal/State/Local Government|Government|Government
Employee in family business or farm|Family business or farm|Family
Self-employed|Self-employed|Self
Federal Government|Federal government|Federal
State Government|State government|State
Local Government|Local government|Local
Western Catholic|Catholic|Catholic
Uniting Church or Methodist|Uniting Church or Methodist|Uniting
At least once a week|Weekly or more|Weekly
At least once a month|Monthly or more|Monthly
Several times a year|Several times a year|Some a year
At least once a year|Once a year or more|Yearly
Less than once a year|Less than once a year|Less
A major city (over 100,000 people)|A major city|City
A large town (over 25,000 people)|A large town|Large town
A larger country town (over 10,000 people)|A larger country town|Larger ctry
A small country town (under 10,000 people)|A small country town|Small ctry
A rural area or village|A rural area or village|Rural
Several times a day|Several times a day|Many a day
About once a day|About once a day|Daily
Three to five days a week|Three to five days a week|3–5 a week
One to two days a week|One or two days a week|1–2 a week
Every few weeks|Every few weeks|Few weeks
Do not use the internet|Do not use it|Do not use
More than three years ago|Over three years ago|Over 3 yrs
Two or three years ago|Two or three years ago|2–3 yrs
About a year ago|About a year ago|A year
Within the last six months|In the last six months|6 months
Middle class|Middle class|Middle
Working class|Working class|Working
Upper class|Upper class|Upper
No religion|No religion|None
The same as now|The same as now|Same
Neither agree nor disagree|Neither|Neither
Stayed the same|Stayed the same|Same
About the same|About the same|Same
About same as now|About the same|Same
Stayed about the same|About the same|Same
Remain about the same|About the same|Same
Not much difference|Not much difference|Little
About half and half|About half and half|Half
Might or might not have voted|Might have voted|Might
Quite important|Quite important|Quite
Fairly urgent|Fairly urgent|Fairly
About equal|About equal|Equal
Not very satisfied|Not very satisfied|Not very
Very satisfied|Very satisfied|Very
Fairly satisfied|Fairly satisfied|Fairly
Not at all satisfied|Not at all satisfied|Not at all
Not too well|Not too well|Not too
Not very likely|Not very likely|Not very
Fairly likely|Fairly likely|Fairly
Extremely well|Extremely well|Extremely
Not well at all|Not well at all|Not at all
Fairly important|Fairly important|Fairly
Not at all important|Not at all important|Not at all
Fairly serious|Fairly serious|Fairly
Not very serious|Not very serious|Not very
Not at all serious|Not at all serious|Not at all
A great deal|A great deal|Great deal
A fair amount|A fair amount|Fair amount
Not very much|Not very much|Not much
Very important|Very important|Very
No difference|No difference|No diff.
No difference between the parties|No difference|No diff.
Strongly agree|Strongly agree|Agree, str.
Strongly disagree|Strongly disagree|Disagr., str.
Extremely important|Extremely important|Extremely
Not very important|Not very important|Not very
Not an important issue|Not an important issue|Not at all
Gone much too far|Gone much too far|Much too far
Gone too far|Gone too far|Too far
About right|About right|Right
Not gone far enough|Not far enough|Not enough
Not gone nearly far enough|Not nearly far enough|Nowhere near
Much more than now|Much more than now|Much more
Somewhat more than now|Somewhat more than now|A bit more
Somewhat less than now|Somewhat less than now|A bit less
Much less than now|Much less than now|Much less
Increased a lot|Increased a lot|Up a lot
Increased a little|Increased a little|Up a little
Fallen a little|Fallen a little|Down a little
Fallen a lot|Fallen a lot|Down a lot
Reduced a little|Reduced a little|Cut a little
Reduced a lot|Reduced a lot|Cut a lot
A great deal of confidence|A great deal|Great deal
Quite a lot of confidence|Quite a lot|Quite a lot
Not very much confidence|Not very much|Not much
Don’t know|Don’t know|Don’t know`.trim().split("\n").map((l) => l.split("|")).map(([k, a, b]) => [k.toLowerCase(), [a, b]]));
/* and those the file words too long to list whole, by how they start */
const STARTS = [[/^have access but/i, "Had access, did not use it", "Not used"], [/^a few months ago/i, "Before the election was called", "Before call"], [/^voted in person before/i, "In person, early", "Early"], [/^give people more say/i, "Give people more say", "More say"], [/^maintain a high level of econ/i, "Economic growth", "Growth"], [/^make sure this country has strong/i, "Strong defence", "Defence"], [/^see that people have more/i, "More say for people", "More say"], [/^try to make our cities/i, "Better cities and countryside", "Cities"], [/^progress toward a less/i, "A more humane society", "Humane"], [/^progress toward a society/i, "Ideas over money", "Ideas"], [/^increase prices to/i, "Higher prices for it", "Higher"], [/^keep prices down/i, "Keep prices down", "Lower"], [/^higher taxes to/i, "Higher taxes for it", "Higher"], [/^lower taxes even/i, "Lower taxes", "Lower"], [/^ticked a party box/i, "Above the line", "Above"], [/^decided my own preferences below/i, "Below the line", "Below"]];
export const aesBrief = (n) => { const b = BRIEF[n.toLowerCase()] || (STARTS.find((s) => s[0].test(n)) || []).slice(-2); return b.length ? b : [cutName(n, 30), cutName(n, 12)]; };

/* a question as a chart: one mode, as the lead charts have. Null for one with nothing to draw */
export function aesMode(v, D) {
  if (D.kind !== "cat") return null;
  const raw = D.names, used = D.codes.filter((k, i) => Object.values(D.waves).some((c) => c.all && c.all.d[i] > 0));
  const nm = (k) => aesAnswer(raw[D.codes.indexOf(k)] || String(k)), isDk = (k) => /^(don’t know|not sure|not sure or don’t know|do not have a .+)$/i.test(nm(k)), key = D.codes.filter((k) => used.includes(k)).map((k) => raw[D.codes.indexOf(k)]).join("|").toLowerCase();
  const fin = (m) => { m.qs.forEach((q) => { q.base = q.base || [...q.foot, ...(q.mid || []), ...q.top]; }); m.lines = m.lines.filter((l) => wavesOf(m, l, () => D).length > (m.lines.length > 1 || l.nominal ? 1 : 0)); return m.lines.length && modeWaves(m, () => D).length > 1 ? m : null; };
  /* 0 to 10: the average */
  if (used.includes(0) && used.includes(10) && used.length > 9) {
    const lo = nm(0), hi = nm(10);
    return fin({ qs: [{ v, mean: 1, base: used.filter((k) => k >= 0 && k <= 10), drop: used.filter((k) => k > 10) }], lines: [{ q: 0, name: "Average", color: S1, pick: 1 }], mean: 1, dek: `On a scale from 0 (${lo.toLowerCase()}) to 10 (${hi.toLowerCase()})` });
  }
  const sc = SCALES.find((s) => s[0].test(key));
  if (sc && sc[1] === "TF") return fin({ qs: [{ v, foot: [1], top: [2], drop: [], base: used, names: ["True", "False"], abbr: ["True", "False"] }],
    lines: [1, 2, 3].filter((k) => used.includes(k)).map((k) => { const right = nm(k) === QUIZ[v]; return { q: 0, on: [k], name: nm(k) + (right ? " (right)" : ""), abbr: right ? nm(k) + " ✓" : k === 3 ? "Not sure" : nm(k), color: right ? S1 : k === 3 ? "var(--mute)" : S2, thin: k === 3 ? 1 : 0, pick: 1, nominal: 1 }; }), flat: 1, dek: "% giving each answer" });
  if (sc) {
    const [foot, mid, top] = sc[1].split("/").map((s) => [...s].map(Number).filter((k) => used.includes(k)));
    if (foot.length && top.length) {
      const lead = /^(alp leader|prime minister)/.test(key), a = lead ? (/^alp/.test(key) ? "Labor leader" : "Prime minister") : sc[2], b = lead ? (/^alp/.test(key) ? "Liberal leader" : "Opposition leader") : sc[3];
      const order = lead ? { foot: [1, 2], mid: [3], top: [5, 4] } : { foot, mid: mid.length ? mid : undefined, top }, all = [...order.foot, ...(order.mid || []), ...order.top];
      const own = (STACKS.find((x) => x[0].test(key)) || [])[1], two = own ? own.split(", ").map((x) => { const [n, b] = x.replace(/·/g, ",").split("|"); return [n, b || n]; }) : all.map((k) => aesBrief(nm(k)));
      const q = { v, ...order, drop: used.filter((k) => isDk(k)), names: two.map((x) => x[0]), abbr: two.map((x) => cutName(x[1], 14)) };
      const lines = [{ q: 0, on: order.foot, name: a, abbr: cutName(lead ? a.split(" ")[0] : sc[4] || a, 13), color: S1, pick: 1 }];
      if (order.mid) lines.push({ q: 0, on: order.mid, name: nm(order.mid[0]).length < 4 ? "In between" : aesBrief(nm(order.mid[0]))[0], abbr: nm(order.mid[0]).length < 4 ? "Between" : aesBrief(nm(order.mid[0]))[1], color: "var(--mute)", thin: 1 });
      /* with no middle the second side is the first upside down, so it is not drawn */
      if (order.mid) lines.push({ q: 0, on: order.top, name: b, abbr: cutName(lead ? b.split(" ")[0] : sc[5] || b, 13), color: S2, pick: 1 });
      const m = fin({ qs: [q], lines, dek: "", dk: q.drop.length > 0 });
      return m;
    }
  }
  /* yes or no, and a "yes" that some elections split in two */
  const yes = used.filter((k) => /^yes\b/i.test(nm(k)) && !/^yes, to /i.test(nm(k))), no = used.filter((k) => /^no\b/i.test(nm(k)) && !/^no (difference|qual|child|relig)/i.test(nm(k)));
  if (yes.length && no.length && yes.length + no.length + used.filter(isDk).length === used.length)
    return fin({ qs: [{ v, foot: yes, top: no, drop: used.filter(isDk) }], lines: [{ q: 0, on: yes, name: "Yes", color: S1, pick: 1 }], flat: 1, dek: "" });
  /* no order to them: a line for each of the six most given */
  const mean = (k) => { const i = D.codes.indexOf(k), c = Object.values(D.waves).filter((w) => w.all); return c.reduce((s, w) => s + w.all.d[i], 0) / c.length; };
  if (used.length < 2) return null;
  const top6 = used.slice().sort((a, b) => mean(b) - mean(a)).slice(0, used.length === 2 ? 1 : 6);
  const partyish = used.filter((k) => PARTY.some((p) => p[0].test(nm(k)))).length > 1;
  const lines = top6.map((k, i) => { const p = partyish && PARTY.find((x) => x[0].test(nm(k))), grey = isDk(k) || /^(no difference|none|no|neither)$/i.test(nm(k)); return { q: 0, on: [k], name: p ? p[1] : aesBrief(nm(k))[0], abbr: p ? p[3] || p[1] : aesBrief(nm(k))[1], color: p ? p[2] : grey ? "var(--mute)" : PAL[i % 6], thin: isDk(k) ? 1 : 0, pick: 1, nominal: 1 }; });
  return fin({ qs: [{ v, base: used, foot: [], top: [] }], lines, flat: 1, dek: "", six: used.length > 6 });
}
/* what the explorer says of the question shown: the two ends of the line that moved most, or the groups at the latest election */
export function aesFinding(m, cut, pick, get, deff) {
  const at = (l, w, key) => lineAt(m, l, w, key, get, deff), f = m.mean ? (v) => v.toFixed(1) : r0, said = (l) => (m.mean ? "Average" : "“" + l.name + "”");
  if (cut === "all") {
    const ends = m.lines.map((l) => { const ws = wavesOf(m, l, get); return { l, a: ws[0], b: ws[ws.length - 1] }; }).filter((o) => o.a !== o.b).map((o) => ({ ...o, x: at(o.l, o.a, "all"), y: at(o.l, o.b, "all") })).sort((p, q) => Math.abs(q.y.y - q.x.y) - Math.abs(p.y.y - p.x.y));
    const o = ends[0]; if (!o) return "";
    return said(o.l) + ": " + f(o.x.y) + " in " + o.a + ", " + f(o.y.y) + " in " + o.b + (Math.abs(zed(o.y, o.x)) > aesCrit(ends.length) ? "." : ", not a significant change.");
  }
  const l = m.lines[pick], ws = wavesOf(m, l, get), group = (w) => cutOf(cut).g.map((g) => ({ nm: g[3], s: at(l, w, g[0]) })).filter((g) => g.s && g.s.n >= HOLLOW), W = ws.slice().reverse().find((w) => group(w).length > 1);
  if (!W) return said(l) + ".";
  const gs = group(W).sort((a, b) => b.s.y - a.s.y), hi = gs[0], lo = gs[gs.length - 1], sig = zed(hi.s, lo.s) > aesCrit(gs.length * (gs.length - 1) / 2);
  return said(l) + " in " + W + ": " + (sig ? inline(hi.nm) + " " + f(hi.s.y) + ", " + inline(lo.nm) + " " + f(lo.s.y) + "." : "no significant difference " + cutOf(cut).label.toLowerCase() + ".");
}
