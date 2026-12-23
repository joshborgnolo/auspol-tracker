/* The AES trends page: ten lead charts (aes-lib.mjs says what each draws and what its heading may claim),
   then one chart that opens any other question. The questions come from data/aes-all/index.json (every
   question in the Australian Election Study integrated file, cut by wave, vote and group:
   .build/analysis/aes-all/extract-all.py); the figures are read in the browser from
   data/aes-all/<variable>.json as a chart nears the screen. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CUTS, LEADS, aesDek, aesFinding, aesHead, aesHeadHtml, aesMode, lineAt, wavesOf } from "./aes-lib.mjs";
import { aesTitle } from "./aes-titles.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..", "..");

/* not offered: what other pages chart (the vote and the groups it is cut by), a second copy of a question
   already here, and the survey's own bookkeeping */
export const LEFT_OUT = new Set(["vthor", "sex", "yrbth", "age", "agecat10", "hiqual", "ownhome", "mainstat", "state", "version", "panelmbr",
  "prfdvdbtb", "inceqlty", "polutlaw2", "xreligio", "agelftsch", "hh18plus", "enrvote", "enrvotpr"]);
const R = (re) => new RegExp("^(?:" + re + ")$");
/* [heading, the variable names]. First match wins; the order is the menu's */
export const TOPICS = [
  ["How people decided to vote", "dcdvote|vtearly|vtcrdhor|prfhor|vtsen|prfsnt|pbprfsnt|prevt.*|vtch|impvtdcd|majbthhs|vtcomp|vtntcomp|vtage|prtid|strprtid|faptid14|moptid14"],
  ["Trust and democracy", "stfaudem|govtrust|govintr|tstfedgv|fedptknw|pwrdiff|votediff|pplplcy|polcorr|polharmd|peopbigc|gdundpol|gdjbpbo|conf.*|prtcare|prtsyswk|trstppl|prtgdbd|govperf|diffprty"],
  ["Importance of issues", "imp(?:tax|edu|unemp|iftn|intrt|gst|indrlo|hlth|emngt|govde|govsp|super|costlv|immi|rfg|env|gblwrm|def|trr|natsc|iraqw|asia)"],
  ["Party closest on issues", "prt(?:tax|edu|unemp|iftn|intrt|gst|indrlo|hlth|emngt|priv|govde|super|costlv|immi|rfg|env|gblwrm|def|trr|natsc|iraqw|asia)"],
  ["Immigration and asylum seekers", "eqoppmig|numimmig|kpethnid|hdlbtrfg|btbkrfg|img.*"],
  ["Indigenous Australians", "aborland|benindig|indigrec|indigsid"],
  ["Economy and household finances", "fnsh.*|gpol.*|fnscnt.*|sataueco|hhmbue|easyjob|jobpvsf|worintra|impsl|findjobf|spfnjobf|[a-z]+pre|owniprop|smsuper|ownshare"],
  ["Tax, spending, and power", "taxwrk|trupwr|bigbsnpwr|incred|lwtru|empcind|symstrik|spredpov|taxvsscl|govhnd|sp(?!endenv)[a-z]+"],
  ["Parties and leaders", "fl.*|[a-z]+idea|alpl.*|libl.*"],
  ["Social values", "nudsex|eqoppwom|gctrlarms|abortion|samesexm|deathpt|marij|brklw|wmntrt|euthan|bsnwmn|polpow|pilltest|women.*|aussoc"],
  ["Environment and energy", "env.*|urgenvc.*|mbenvgrp|prcenv|worenvp5|taxenv|nukneed|umng|nature|polutlaw|spendenv|thtglbwrm"],
  ["Defence and foreign affairs", "anzus|au(?:us|sa|ss|md|mlttrr|vstrr).*|srth.*|audef10|srauid|auslfdef|trdfasia|apphiraq|iraqcost|conttrf|jpnotus|jpninf|limitimp|tchflang|ausfint|forownld|rlasia"],
  ["Republic and national aims", "impqueen|aurpblc|vtrpblc|chauflag|ausaim.|tenyaim."],
  ["The campaign and the media", "elc.*|intrelc|dspl.*|dsvote.*|ptp(?:wkprt|meet|mny).*|prfdvdbt.*|cndvt.*|cont(?:libs|alp|nats|grn|oth)|netelct|web.*|onprt.*|prtywin"],
  ["Taking part in politics", "polintr|conteml|contmp|protest|wrkothrs|signwpet|signepet|unionmem|volwork"],
  ["Political knowledge", "qz.*"],
  ["Voters’ lives", ".*"],
].map(([label, re]) => ({ label, re: R(re) }));
/* what the explorer opens on */
export const OPENS = "unionmem";

/* the six figures on the opening screen: [the chart it opens, its mode, its line] */
const HERO = [["democracy", 0, 0], ["immigration", 0, 0], ["abroad", 0, 2], ["land", 0, 0], ["women", 0, 0], ["cards", 0, 0]];
/* election day of each Australian Election Study wave */
export const AES_DATES = { 1987: "1987-07-11", 1990: "1990-03-24", 1993: "1993-03-13", 1996: "1996-03-02", 1998: "1998-10-03",
  2001: "2001-11-10", 2004: "2004-10-09", 2007: "2007-11-24", 2010: "2010-08-21", 2013: "2013-09-07",
  2016: "2016-07-02", 2019: "2019-05-18", 2022: "2022-05-21", 2025: "2025-05-03" };

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const dataDir = (root) => [root, REPO].map((r) => path.join(r, "data", "aes-all")).find((d) => fs.existsSync(path.join(d, "index.json")));

export function aesTrendsData(root, D) {
  const dir = dataDir(root), cache = {}, get = (v) => cache[v] || (cache[v] = JSON.parse(fs.readFileSync(path.join(dir, v + ".json"), "utf8")));
  const by = TOPICS.map(() => []);
  let n = 0;
  for (const [v, m] of Object.entries(get("index").vars)) {
    /* a question with nothing to chart (asked once, or only those who ticked were recorded) is not offered; nor
       is one last asked before the study itself began in 1987 */
    if (LEFT_OUT.has(v) || m.kind !== "cat" || m.waves.length < 2 || !aesMode(v, get(v))) continue;
    const title = aesTitle(v);
    if (!title) throw new Error(`aes-trends: ${v} ("${m.label}") needs a title in aes-titles.mjs, or a place in LEFT_OUT`);
    by[TOPICS.findIndex((t) => t.re.test(v))].push([v, title]); n++;
  }
  const topics = TOPICS.map((t, i) => ({ label: t.label, qs: by[i] })).filter((t) => t.qs.length);
  const first = Math.min(...LEADS.flatMap((c) => c.modes.flatMap((m) => m.lines.flatMap((l) => wavesOf(m, l, get)))));
  const P = { asOf: D.asOf, election: D.election, terms: D.terms, events: {}, dates: AES_DATES, n, first, opens: OPENS, deff: get("design-effects"), topics };
  return Object.defineProperty(P, "_get", { value: get });
}

/* the opening screen's figures and the sections, with the headings the charts open on */
export function aesTrendsMarkup(P) {
  const get = P._get, deff = P.deff;
  const stats = HERO.map(([id, mi, li]) => {
    const m = LEADS.find((c) => c.id === id).modes[mi], l = m.lines[li], ws = wavesOf(m, l, get), [a, b] = [ws[0], ws[ws.length - 1]], y = (w) => Math.round(lineAt(m, l, w, "all", get, deff).y);
    return `<a href="#${id}"><b>${y(b)}%</b><span>${esc(l.do)}</span><small>${b} · ${y(a)}% in ${a}</small></a>`;
  }).join("");
  const pick = (id, k, label, hide) => `<div class="pick"${hide ? " hidden" : ""}><select id="${id}-${k}" aria-label="${label}"></select></div>`;
  const seg = (id, k, label) => `<div class="seg" role="radiogroup" aria-label="${label}" id="${id}-${k}" hidden></div>`;
  const section = (id, h, dek, first, more = "") => `<section class="sec" id="${id}" data-sec="aes" aria-labelledby="${id}-h">
  <i class="snap" aria-hidden="true"></i>
  <div class="wrap votes at">
    <header class="hd"><h2 id="${id}-h">${aesHeadHtml(h)}</h2><p class="dek" id="${id}-dek">${esc(dek)}</p></header>
    <div class="ctl at-ctl">${first}<div class="pick"><select id="${id}-cut" aria-label="Compare all charts">${CUTS.map((c) => `<option value="${c.id}">${esc(c.label)}</option>`).join("")}</select></div>${seg(id, "side", "Answer shown")}${pick(id, "line", "Answer shown", 1)}${pick(id, "grp", "Voters shown", 1)}${seg(id, "view", "Answers")}<button type="button" class="rst" id="${id}-reset" hidden>Reset all charts</button></div>
    <div class="fig" id="${id}-fig"><div class="tip" aria-live="polite"></div><svg id="${id}-svg" tabindex="0" aria-label="${esc(h)}. Use the left and right arrow keys to read each election."></svg></div>
    <p class="src" id="${id}-src"></p>
    <div class="sr"><table id="${id}-table"></table></div>${more}
  </div>
</section>`;
  const leads = LEADS.map((c) => { const m = c.modes[0], k = m.lines.findIndex((l) => l.pick);
    return section(c.id, aesHead(c.id, m, c.own, k, get, deff), aesDek(c.id, m, c.own, k, false, get, deff), c.modes.length > 2 ? pick(c.id, "mode", c.modeLabel) : c.modes.length > 1 ? seg(c.id, "mode", c.modeLabel) : ""); });
  const m = aesMode(OPENS, get(OPENS));
  const explore = section("explore", aesTitle(OPENS), aesFinding(m, "all", 0, get, deff),
    `<div class="aq" id="aq"><input type="search" id="aq-in" role="combobox" aria-expanded="false" aria-controls="aq-pop" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Search all ${P.n} questions" aria-label="Search all ${P.n} questions"><div class="fd-pop aq-pop" id="aq-pop" role="listbox" aria-label="Questions" hidden></div></div>`);
  return { stats, sections: [...leads, explore].join("\n"), lib: fs.readFileSync(path.join(HERE, "aes-lib.mjs"), "utf8").replaceAll("export const", "const").replaceAll("export function", "function") };
}
