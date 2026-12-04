/* The AES trends page's question index, from data/aes-all/index.json (every
   question in the Australian Election Study integrated file, cut by wave, vote
   and group: .build/analysis/aes-all/extract-all.py). The page lists the
   questions the site's other pages don't chart, grouped by topic; the figures
   themselves are read in the browser from data/aes-all/<variable>.json. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/* what the other pages already show: the vote and the groups it is cut by */
export const CHARTED_ELSEWHERE = new Set(["vthor", "sex", "yrbth", "age", "agecat10", "hiqual", "ownhome", "mainstat", "state", "version", "panelmbr"]);

const R = (re) => new RegExp("^(?:" + re + ")$");
/* first match wins */
export const TOPICS = [
  ["campaign", "The campaign and the media", R("elc.*|intrelc|dspl.*|dsvote.*|ptp(?:wkprt|meet|mny).*|prfdvdbt.*|cndvt.*|cont(?:no|libs|alp|nats|grn|oth|skip)|netelct|web.*|onprt.*|onunofcl|prtywin")],
  ["environment", "The environment and energy", R("env.*|urgenvc.*|mbenvgrp|prcenv|worenvp5|taxenv|nukneed|umng|nature|polutlaw2?|spendenv|thtglbwrm|impenv|prtenv|impgblwrm|prtgblwrm|spenvir")],
  ["immigration", "Immigration, asylum and Indigenous Australians", R("eqoppmig|numimmig|kpethnid|hdlbtrfg|btbkrfg|img.*|impimmi|prtimmi|imprfg|prtrfg|aborland|benindig|indigrec|indigsid")],
  ["identity", "The republic and national identity", R("impqueen|aurpblc|vtrpblc|chauflag|ausaim.|tenyaim.|aussoc")],
  ["foreign", "Foreign policy and defence", R("anzus|au(?:us|sa|ss|md|mlttrr|vstrr).*|auusben|auusdef|srth.*|audef10|srauid|auslfdef|trdfasia|aumlttrr|apphiraq|iraqcost|conttrf|jpnotus|jpninf|limitimp|tchflang|ausfint|forownld|impdef|prtdef|spdef|imptrr|prttrr|impnatsc|prtnatsc|impiraqw|prtiraqw|impasia|prtasia|rlasia")],
  ["knowledge", "Political knowledge", R("qz.*")],
  ["trust", "Trust and satisfaction with democracy", R("stfaudem|govtrust|govintr|tstfedgv|fedptknw|pwrdiff|votediff|pplplcy|polcorr|polharmd|peopbigc|gdundpol|gdjbpbo|conf.*|prtcare|prtsyswk|trstppl|prtgdbd|govperf|diffprty")],
  ["participation", "Political participation", R("polintr|conteml|contmp|protest|wrkothrs|signwpet|signepet|unionmem|volwork")],
  ["leaders", "Parties and leaders", R("fl.*|selfidea|[a-z]+idea|alpl.*|libl.*")],
  ["vote", "How people decided to vote", R("dcdvote|vtearly|vtcrdhor|prfhor|vtsen|prfsnt|pbprfsnt|prevt.*|vtch|impvtdcd|majbthhs|vtcomp|vtntcomp|vtage|enrvote|enrvotpr|prtid|strprtid|faptid14|moptid14")],
  ["issues", "The issues that matter and who handles them", R("imp(?:tax|edu|unemp|iftn|intrt|gst|indrlo|hlth|emngt|govde|govsp|super|costlv)|prt(?:tax|edu|unemp|iftn|intrt|gst|indrlo|hlth|emngt|priv|govde|super|costlv)|issue.")],
  ["economy", "The economy and household finances", R("fnsh.*|gpol.*|fnscnt.*|sataueco|hhmbue|easyjob|jobpvsf|worintra|impsl|findjobf|spfnjobf|[a-z]+pre|owniprop|smsuper|ownshare")],
  ["government", "The role of government and spending", R("taxwrk|trupwr|bigbsnpwr|incred|lwtru|inceqlty|piprofit|empcind|symstrik|spredpov|taxvsscl|govhnd|sp[a-z]+")],
  ["values", "Social values", R("nudsex|eqoppwom|gctrlarms|abortion|samesexm|deathpt|marij|brklw|wmntrt|euthan|bsnwmn|polpow|pilltest|women.*")],
];
const OTHER = ["life", "Voters' lives and circumstances"];

export function aesTrendsData(root, asOf) {
  /* a scratch root (the tests build into one) has no data/: read the repo's */
  const at = [root, REPO].map((r) => path.join(r, "data", "aes-all", "index.json")).find((f) => fs.existsSync(f));
  const idx = JSON.parse(fs.readFileSync(at, "utf8"));
  const byTopic = new Map([...TOPICS.map((t) => [t[0], []]), [OTHER[0], []]]);
  let n = 0, first = 9999, last = 0;
  for (const [v, m] of Object.entries(idx.vars)) {
    if (CHARTED_ELSEWHERE.has(v) || m.kind !== "cat" || m.waves.length < 2) continue;
    const t = TOPICS.find((x) => x[2].test(v));
    byTopic.get(t ? t[0] : OTHER[0]).push({ v, l: m.label, w: [m.waves[0], m.waves[m.waves.length - 1], m.waves.length] });
    n++; first = Math.min(first, m.waves[0]); last = Math.max(last, m.waves[m.waves.length - 1]);
  }
  const topics = [...TOPICS.map((t) => [t[0], t[1]]), OTHER].map(([id, label]) => ({ id, label, qs: byTopic.get(id) })).filter((t) => t.qs.length);
  return { asOf, n, first, last, waves: idx.waves, topics };
}
