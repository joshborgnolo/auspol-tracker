/* The AES trends page: one chart per topic, each with a question to choose. The questions come from
   data/aes-all/index.json (every question in the Australian Election Study integrated file, cut by
   wave, vote and group: .build/analysis/aes-all/extract-all.py); the figures are read in the browser
   from data/aes-all/<variable>.json when a chart nears the screen. What the other pages already chart
   (the vote and the groups it is cut by) is left out. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CUTS, aesSeries, aesFinding, aesLabel, aesRun } from "./aes-lib.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..", "..");

export const CHARTED_ELSEWHERE = new Set(["vthor", "sex", "yrbth", "age", "agecat10", "hiqual", "ownhome", "mainstat", "state", "version", "panelmbr"]);
const R = (re) => new RegExp("^(?:" + re + ")$");
/* [id, heading, the variable names, the question each chart opens on]. First match wins; the order is the page's.
   Each default is the question whose main answer has moved furthest over the longest run of elections,
   among questions a general reader can follow (checked against the figures, not chosen by a rule alone). */
export const TOPICS = [
  ["vote", "How people decided to vote", "dcdvote|vtearly|vtcrdhor|prfhor|vtsen|prfsnt|pbprfsnt|prevt.*|vtch|impvtdcd|majbthhs|vtcomp|vtntcomp|vtage|enrvote|enrvotpr|prtid|strprtid|faptid14|moptid14", "vtcrdhor"],
  ["trust", "Trust and satisfaction with democracy", "stfaudem|govtrust|govintr|tstfedgv|fedptknw|pwrdiff|votediff|pplplcy|polcorr|polharmd|peopbigc|gdundpol|gdjbpbo|conf.*|prtcare|prtsyswk|trstppl|prtgdbd|govperf|diffprty", "stfaudem"],
  ["issues", "The issues that matter and who handles them", "imp(?:tax|edu|unemp|iftn|intrt|gst|indrlo|hlth|emngt|govde|govsp|super|costlv)|prt(?:tax|edu|unemp|iftn|intrt|gst|indrlo|hlth|emngt|priv|govde|super|costlv)|issue.", "imphlth"],
  ["immigration", "Immigration, asylum and Indigenous Australians", "eqoppmig|numimmig|kpethnid|hdlbtrfg|btbkrfg|img.*|impimmi|prtimmi|imprfg|prtrfg|aborland|benindig|indigrec|indigsid", "numimmig"],
  ["economy", "The economy and household finances", "fnsh.*|gpol.*|fnscnt.*|sataueco|hhmbue|easyjob|jobpvsf|worintra|impsl|findjobf|spfnjobf|[a-z]+pre|owniprop|smsuper|ownshare", "fnshhold"],
  ["participation", "Political participation", "polintr|conteml|contmp|protest|wrkothrs|signwpet|signepet|unionmem|volwork", "unionmem"],
  ["campaign", "The campaign and the media", "elc.*|intrelc|dspl.*|dsvote.*|ptp(?:wkprt|meet|mny).*|prfdvdbt.*|cndvt.*|cont(?:no|libs|alp|nats|grn|oth|skip)|netelct|web.*|onprt.*|onunofcl|prtywin", "elctv"],
  ["leaders", "Parties and leaders", "fl.*|selfidea|[a-z]+idea|alpl.*|libl.*", "liblint"],
  ["values", "Social values", "nudsex|eqoppwom|gctrlarms|abortion|samesexm|deathpt|marij|brklw|wmntrt|euthan|bsnwmn|polpow|pilltest|women.*", "marij"],
  ["government", "The role of government and spending", "taxwrk|trupwr|bigbsnpwr|incred|lwtru|inceqlty|piprofit|empcind|symstrik|spredpov|taxvsscl|govhnd|sp[a-z]+", "taxvsscl"],
  ["environment", "The environment and energy", "env.*|urgenvc.*|mbenvgrp|prcenv|worenvp5|taxenv|nukneed|umng|nature|polutlaw2?|spendenv|thtglbwrm|impenv|prtenv|impgblwrm|prtgblwrm|spenvir", "impenv"],
  ["identity", "The republic and national identity", "impqueen|aurpblc|vtrpblc|chauflag|ausaim.|tenyaim.|aussoc", "aurpblc"],
  ["foreign", "Foreign policy and defence", "anzus|au(?:us|sa|ss|md|mlttrr|vstrr).*|auusben|auusdef|srth.*|audef10|srauid|auslfdef|trdfasia|aumlttrr|apphiraq|iraqcost|conttrf|jpnotus|jpninf|limitimp|tchflang|ausfint|forownld|impdef|prtdef|spdef|imptrr|prttrr|impnatsc|prtnatsc|impiraqw|prtiraqw|impasia|prtasia|rlasia", "srthtcn"],
  ["knowledge", "Political knowledge", "qz.*", "qzelcyr"],
  ["life", "Voters’ lives and circumstances", ".*", "religion"],
].map(([id, label, re, def]) => ({ id, label, re: R(re), def }));

/* the six figures on the opening screen: [question, the answer, what it counts, the chart it opens] */
const HERO = [
  ["vtcrdhor", "Followed a How to Vote card", "followed a How to Vote card", "vote"],
  ["stfaudem", "Very satisfied", "are very satisfied with how democracy works", "trust"],
  ["imphlth", "Extremely important", "call health and Medicare extremely important", "issues"],
  ["unionmem", "Yes", "belong to a trade union or staff association", "participation"],
  ["religion", "No religion", "say they have no religion", "life"],
  ["srthtcn", "Very likely", "think China a very likely threat to Australia’s security", "foreign"],
];
/* election day of each Australian Election Study wave (as extract-aes-groups.py dates them) */
export const AES_DATES = { 1987: "1987-07-11", 1990: "1990-03-24", 1993: "1993-03-13", 1996: "1996-03-02", 1998: "1998-10-03",
  2001: "2001-11-10", 2004: "2004-10-09", 2007: "2007-11-24", 2010: "2010-08-21", 2013: "2013-09-07",
  2016: "2016-07-02", 2019: "2019-05-18", 2022: "2022-05-21", 2025: "2025-05-03" };

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const dataDir = (root) => [root, REPO].map((r) => path.join(r, "data", "aes-all")).find((d) => fs.existsSync(path.join(d, "index.json")));
const readQ = (dir, v) => { const Q = JSON.parse(fs.readFileSync(path.join(dir, v + ".json"), "utf8")); Q.label = aesLabel(Q.label); return Q; };

export function aesTrendsData(root, D) {
  const dir = dataDir(root), idx = JSON.parse(fs.readFileSync(path.join(dir, "index.json"), "utf8"));
  const by = new Map(TOPICS.map((t) => [t.id, []]));
  let n = 0, first = 9999, last = 0;
  for (const [v, m] of Object.entries(idx.vars)) {
    if (CHARTED_ELSEWHERE.has(v) || m.kind !== "cat" || m.waves.length < 2) continue;
    by.get(TOPICS.find((t) => t.re.test(v)).id).push({ v, l: aesLabel(m.label), w: [m.waves[0], m.waves[m.waves.length - 1], m.waves.length] });
    n++; first = Math.min(first, m.waves[0]); last = Math.max(last, m.waves[m.waves.length - 1]);
  }
  const topics = TOPICS.map((t) => ({ id: t.id, label: t.label, def: t.def, qs: by.get(t.id) })).filter((t) => t.qs.length);
  for (const t of topics) if (!t.qs.some((q) => q.v === t.def)) throw new Error(`aes-trends: default ${t.def} is not in ${t.id}`);
  /* what the page script needs; the questions and the data directory are for the markup alone */
  const P = { asOf: D.asOf, election: D.election, terms: D.terms, events: {}, dates: AES_DATES, n, first, last,
    topics: topics.map((t) => Object.defineProperty({ id: t.id, label: t.label, def: t.def }, "qs", { value: t.qs })) };
  return Object.defineProperty(P, "_dir", { value: dir });
}

/* the opening screen's figures and the topic sections' markup, written from the figures */
export function aesTrendsMarkup(P) {
  const dir = P._dir, get = (v) => readQ(dir, v);
  const stats = HERO.map(([v, answer, label, to]) => {
    const Q = get(v), i = Q.names.indexOf(answer);
    if (i < 0) throw new Error(`aes-trends: ${v} has no answer "${answer}"`);
    const V = aesSeries(Q, "all", 0), line = V.lines.find((l) => l.i === i);
    const run = line ? aesRun(V, line) : [];
    if (run.length < 2) throw new Error(`aes-trends: ${v} "${answer}" has no unbroken stretch to compare`);
    const a = run[0], b = run[run.length - 1];
    return `<a href="#${to}"><b>${Math.round(b.y)}%</b><span>${esc(label)}</span><small>${b.w} · ${Math.round(a.y)}% in ${a.w}</small></a>`;
  }).join("");
  const sections = P.topics.map((t) => {
    const Q = get(t.def), V = aesSeries(Q, "all", 0);
    const opts = t.qs.map((q) => `<option value="${esc(q.v)}"${q.v === t.def ? " selected" : ""}>${esc(q.l)}</option>`).join("");
    const cuts = CUTS.map((c) => `<option value="${c.id}">${esc(c.label)}</option>`).join("");
    return `<section class="sec" id="${t.id}" data-sec="aes" aria-labelledby="${t.id}-h">
  <i class="snap" aria-hidden="true"></i>
  <div class="wrap votes at">
    <header class="hd"><h2 id="${t.id}-h">${esc(t.label)}</h2><p class="dek" id="${t.id}-dek">${esc(aesFinding(Q, V, "all", 0))}</p></header>
    <div class="ctl at-ctl"><div class="pick"><select id="${t.id}-q" aria-label="Question">${opts}</select></div><div class="pick"><select id="${t.id}-cut" aria-label="Compare">${cuts}</select></div><div class="pick" hidden><select id="${t.id}-ans" aria-label="Answer"></select></div></div>
    <div class="fig" id="${t.id}-fig"><div class="tip" aria-live="polite"></div><svg id="${t.id}-svg" tabindex="0" aria-label="${esc(Q.label)}. Use the left and right arrow keys to read each election."></svg></div>
    <p class="src" id="${t.id}-src"></p>
    <div class="sr"><table id="${t.id}-table"></table></div>
  </div>
</section>`;
  }).join("\n");
  return { stats, sections, lib: fs.readFileSync(path.join(HERE, "aes-lib.mjs"), "utf8").replaceAll("export const", "const").replaceAll("export function", "function") };
}
