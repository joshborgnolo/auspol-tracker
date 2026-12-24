/* crosstab-parse.mjs – the pure parsers behind data/vote-switching.json and
   data/demographics.json: tables in, the site's shapes out, no I/O. Kept
   apart from the builders (.build/vote-switching.mjs, .build/demographics.mjs,
   which fetch and write) so .build/test-crosstabs.mjs can hold every parser
   to a known source without touching the network. */
import { ygParty, decodeUx, is2025Vote, RESOLVE_PAGE } from "./crosstab-sources.mjs";

export const TERM_START = "2025-05-03";

// ---- YouGov: the crosstab's 2025-vote columns ------------------------------------
const GROUP = (h) => {
  const s = h.toLowerCase();
  if (!is2025Vote(s)) return null;
  if (/labor/.test(s)) return "alp";
  if (/coalition/.test(s)) return "lnp";
  if (/green/.test(s)) return "grn";
  if (/one nation/.test(s)) return "onp";
  if (/independent/.test(s)) return "ind";
  if (/other/.test(s)) return "oth";
  return null;
};
// party rows as the house names them (independents and other kept apart here:
// the 2025-vote weights split them)
const PARTY = (r) => {
  const s = r.toLowerCase().trim();
  if (s === "labor") return "alp";
  if (s === "coalition") return "lnp";
  if (s === "one nation") return "onp";
  if (/greens/.test(s)) return "grn";
  if (s === "independent") return "ind";
  if (s === "other") return "oth";
  return s.replace(/[^a-z]+/g, "-");
};
export function switchingOf(t) {
  const cols = t.head.map((h, n) => [GROUP(h), n]).filter(([g]) => g);
  const totalAt = t.head.findIndex((h) => /^total$/i.test(h));
  const rows = {}, total = {};
  for (const r of t.rows) {
    const p = PARTY(r[0]);
    if (totalAt >= 0 && r[totalAt] !== "") total[p] = +r[totalAt];
    for (const [g, n] of cols) {
      if (r[n] === "" || r[n] == null) continue;
      (rows[g] ||= {})[p] = +r[n];
    }
  }
  return { rows, total };
}

// ---- YouGov: crosstab columns → groups ------------------------------------------
export function ygGroup(h) {
  const s = h.replace(/\s+/g, " ").trim();
  let m;
  if (/^(gender: )?male$/i.test(s)) return ["gender", "Men"];
  if (/^(gender: )?female$/i.test(s)) return ["gender", "Women"];
  // "Age: 18-34" (Feb–Mar 2026), "Age 18-34" (Jun–Aug), "NET 18-34" beside a
  // bare "35 - 49" (24 Aug), "Aged 18-34" (Sep on)
  if ((m = s.match(/^(?:age:?|aged|net)?\s*(\d+)\s*-\s*(\d+)$/i))) return ["age", `${m[1]}–${m[2]}`];
  if ((m = s.match(/^(?:age:?|aged|net)?\s*(\d+)\s*\+$/i))) return ["age", `${m[1]}+`];
  // "Generation: GenZ" or "Generation GenZ", or the bare names
  if ((m = s.match(/^generation:?\s*(.+)$/i) || s.match(/^(gen\s?[zx]|millennials?|boomers?|silent(?: generation)?)$/i))) {
    const g = m[1].toLowerCase().replace(/\s+/g, "");
    return ["generation", /millen/.test(g) ? "Millennials" : /boomer/.test(g) ? "Boomers" : /silent/.test(g) ? "Silent"
      : /^(gen)?z$/.test(g) ? "Gen Z" : /^(gen)?x$/.test(g) ? "Gen X" : m[1].trim()];
  }
  if (/up to year 12/i.test(s)) return ["education", "Year 12 or less"];
  if (/tafe|college/i.test(s)) return ["education", "TAFE or college"];
  if (/tertiary|university/i.test(s)) return ["education", "University"];
  // where they live: "Region: Inner metro" (Feb–May 2026), "Inner Metropolitan" (Mar on)
  if ((m = s.match(/^(?:region:\s*)?(inner|outer) metro(?:politan)?$/i))) return ["location", /^i/i.test(m[1]) ? "Inner metro" : "Outer metro"];
  if (/^(?:region:\s*)?provincial$/i.test(s)) return ["location", "Provincial"];
  if (/^(?:region:\s*)?rural$/i.test(s)) return ["location", "Rural"];
  // state (Jun 2026 on): the three big states, then SA, WA and the rest together
  if ((m = s.match(/^(NSW|VIC|QLD|SA|WA)$/i))) return ["state", { NSW: "NSW", VIC: "Vic", QLD: "Qld", SA: "SA", WA: "WA" }[m[1].toUpperCase()]];
  if (/^ACT\s*\/\s*NT\s*\/\s*TAS$/i.test(s)) return ["state", "ACT/NT/Tas"];
  // "National" is the whole poll restated, not a group (27 Jan 2026, before
  // the switching columns appeared); it stays unmapped on purpose
  if (/^national$/i.test(s)) return null;
  // housing: "Own outright" (24 Mar 2026), "Housing: Own outright" (Apr–May),
  // "Own home outright" (Jun–3 Nov), "Own home" (17 Nov on) – mortgage likewise:
  // "Mortgage"/"Mortgage-holder" (Mar–May), "Mortgaging home" (Jun–3 Nov),
  // "Mortgage home" (17 Nov on)
  if (/^(?:housing:\s*)?own(?: home)?(?: outright)?$/i.test(s)) return ["housing", "Own outright"];
  if (/^(?:housing:\s*)?(?:mortgage(?:-holder| home)?|mortgaging home)$/i.test(s)) return ["housing", "Mortgage"];
  if (/^(?:housing:\s*)?(?:rent|renter|renting home)$/i.test(s)) return ["housing", "Renting"];
  // language spoken at home (Jun on)
  if (/^only english spoken at home$/i.test(s)) return ["language", "English only"];
  if (/^other language spoken at home$/i.test(s)) return ["language", "Other language"];
  // household income: the four-bracket "Household income <50k"–"150k+" set, or
  // the earlier two-bracket scheme ("Income less than $100k" – re-schemed
  // mid-2026, so the brackets themselves ride in the tidied label). These join
  // nothing across houses; they are read for the All-polls demographics facet,
  // which contrasts a poll's own groups and names the pair.
  if ((m = s.match(/^(?:household\s+)?income:?\s*(?:<|under|less than)\s*\$?(\d+)\s*k$/i))) return ["income", `Under $${m[1]}k`];
  if ((m = s.match(/^(?:household\s+)?income:?\s*(?:>|over|more than)\s*\$?(\d+)\s*k\s*\+?$/i))) return ["income", `$${m[1]}k or more`];
  if ((m = s.match(/^(?:household\s+)?income:?\s*\$?(\d+)\s*k?\s*-\s*\$?(\d+)\s*k$/i))) return ["income", `$${m[1]}–${m[2]}k`];
  if ((m = s.match(/^(?:household\s+)?income:?\s*\$?(\d+)\s*k\s*\+$/i))) return ["income", `$${m[1]}k+`];
  // News24's 17 Nov 2026 PV table drops the prefix entirely: a bare "<100k"/">100k" pair
  if ((m = s.match(/^<\s*\$?(\d+)\s*k$/i))) return ["income", `Under $${m[1]}k`];
  if ((m = s.match(/^>\s*\$?(\d+)\s*k\s*\+?$/i))) return ["income", `$${m[1]}k or more`];
  // children at home (24 Mar 2026 on): "No children" on 24 Mar, the long
  // "No, I am neither a parent or guardian" from 7 Apr; a "Parental Status: "
  // prefix dresses the 7 Apr–19 May set
  if (/^(?:parental status:\s*)?yes, children <18$/i.test(s)) return ["children", "Children under 18"];
  if (/^(?:parental status:\s*)?yes, children 18\+$/i.test(s)) return ["children", "Children 18+"];
  if (/^(?:parental status:\s*)?no children$/i.test(s)) return ["children", "No children"];
  if (/^(?:parental status:\s*)?no, i am neither a parent or guardian$/i.test(s)) return ["children", "No children"];
  // working status (2 Jun 2026 on): spelled "Full time employed"/"Part time
  // employed" through 10 Aug
  if (/^full time(?: employed)?$/i.test(s)) return ["working", "Full time"];
  if (/^part time(?: employed)?$/i.test(s)) return ["working", "Part time"];
  if (/^retired$/i.test(s)) return ["working", "Retired"];
  // self-assessed class (10 Feb 2026 on): "Class: " prefixed every wave but
  // 24 Mar, which prints the three groups bare
  if (/^(?:class:\s*)?well off$/i.test(s)) return ["class", "Well off"];
  if (/^(?:class:\s*)?middle class$/i.test(s)) return ["class", "Middle class"];
  if (/^(?:class:\s*)?working class$/i.test(s)) return ["class", "Working class"];
  return null;
}
export function youGovDims(t) {
  const dims = {}, total = {};
  // the all-voters column: headed "Total", or "National" pre-switching-columns
  // (27 Jan 2026); totalProblem then checks it against the poll row
  const totalAt = t.head.findIndex((h) => /^total$/i.test(h) || /^national$/i.test(h));
  const cols = t.head.map((h, n) => [ygGroup(h), n, h]).filter(([g]) => g);
  // a wave can print the same group as two columns (21 Apr 2026: "Household
  // income: <100k" beside an identical copy headed "Income: <100k") – the
  // first sighting of each column pair stands (checked row by row, so the
  // folded Independent/Other party rows are untouched); a copy that
  // disagrees is kept and piles up, tripping the gate's sum-to-100 instead
  const firstAt = new Map(), kept = [];
  for (const [g, n, h] of cols) {
    const k = g[0] + "|" + g[1];
    if (firstAt.has(k) && t.rows.every((r) => {
      const a = r[firstAt.get(k)], b = r[n];
      if (b === "" || b == null) return true;
      return a !== "" && a != null && Math.abs(+a - +b) <= 1;
    })) continue;
    if (!firstAt.has(k)) firstAt.set(k, n);
    kept.push([g, n, h]);
  }
  /* …except education, where a DISAGREEING duplicate resolves in favour of
     the column named with "education": News24's 3 Nov 2026 PV table printed
     its Year-12 group twice - a bare "Up to Year 12" beside the series'
     established "Up to Year 12 education", each a complete ~100 partition
     with differing cells - and the named column is the one every earlier
     wave carried. Only education gets the name preference; any other
     disagreeing duplicate still piles up and trips the gate. */
  for (const k of new Set(kept.map(([g]) => g[0] + "|" + g[1]))) {
    const inds = [...kept.keys()].filter((i) => kept[i] && kept[i][0][0] + "|" + kept[i][0][1] === k && kept[i][0][0] === "education");
    if (inds.length < 2) continue;
    const named = inds.filter((i) => /education/i.test(kept[i][2]));
    if (named.length) for (const i of inds) if (!named.includes(i)) kept[i] = null;
  }
  for (const r of t.rows) {
    const p = ygParty(r[0]);
    if (totalAt >= 0 && r[totalAt] !== "") total[p] = (total[p] || 0) + +r[totalAt];
    for (const e of kept) {
      if (!e) continue;
      const [[dim, label], n] = e;
      if (r[n] === "" || r[n] == null) continue;
      const g = ((dims[dim] ||= {})[label] ||= {});
      g[p] = (g[p] || 0) + +r[n];
    }
  }
  return { dims, total };
}

// ---- DemosAU: the Gender / Age / Education / Income / Location / Housing / Language charts ----
/* Location and Housing Tenure from the April 2026 report, Language Status
   from May; a report without one of them just has no such group. Its Income
   chart is personal income, "$K" brackets ("<$45K", "$45-125K", "$125K+") -
   it joins nothing across houses either and rides to the same facet as
   YouGov's household-income columns. */
export const DEMOS_DIM = { Gender: "gender", Age: "age", Education: "education", Income: "income",
  Location: "location", "Housing Tenure": "housing", "Language Status": "language" };
export function demosLabel(dim, label) {
  const s = label.replace(/\s+/g, " ").trim(), n = s.replace(/,/g, "");
  if (dim === "gender") return /^fem/i.test(s) ? "Women" : /^male/i.test(s) ? "Men" : s;
  if (dim === "income") {
    let mm;
    if ((mm = n.match(/^<\s*\$?(\d+)\s*k$/i))) return `Under $${mm[1]}k`;
    if ((mm = n.match(/^\$?(\d+)\s*k?\s*[-–]\s*\$?(\d+)\s*k$/i))) return `$${mm[1]}–${mm[2]}k`;
    if ((mm = n.match(/^\$?(\d+)\s*k\s*\+$/i))) return `$${mm[1]}k+`;
    return s;
  }
  if (dim === "age") return s.replace(/(\d)\s*-\s*(\d)/, "$1–$2");
  if (dim === "education") return /^school/i.test(s) ? "School" : /^tafe/i.test(s) ? "TAFE" : /^univ/i.test(s) ? "University" : s;
  // "Regional/Rural" is provincial and rural voters together
  if (dim === "location") return /^inner/i.test(s) ? "Inner metro" : /^outer/i.test(s) ? "Outer metro"
    : /regional|rural/i.test(s) ? "Regional or rural" : s;
  // the third bar was "Home Owner" (Apr–Jul 2026) beside Renter and Mortgage
  // Holder, then "Own Home Outright": the same people, relabelled
  if (dim === "housing") return /^rent/i.test(s) ? "Renting" : /mortgage/i.test(s) ? "Mortgage"
    : /outright|^home owner$/i.test(s) ? "Own outright" : s;
  // "English" / "English Only" / "English only"; "LOTE" / "Other Language at Home"
  if (dim === "language") return /^english/i.test(s) ? "English only" : /^lote$|other language/i.test(s) ? "Other language" : s;
  return s;
}

// ---- DemosAU (MRP): the demographic trend pages in the MRP report's text ----------
/* From the May–Jul 2026 MRP the report prints Gender, Age, Education, Annual
   Income, Location and State/Territory as one stacked-bar chart per group,
   with a row for every MRP since Oct–Nov 2025 ("Oct-Nov 25" … "Aug-Sept 26")
   and every label in native text. pdftotext -layout gives each row as the
   period and then the five shares, in the legend's left-to-right order (ALP
   GRN OTH LNP ONP in both 2026 reports). The report's own model is each
   chart's last row. The earlier rows reprint the earlier models; they come
   back as `history`, so the tests can hold them to the hand entries. The Oct–
   Nov 2025 and Feb–Mar 2026 reports used one chart per dimension, which this
   reader does not read (they are hand-entered in demographics.mjs). An
   unknown group, a row without one share per legend party, or a period
   missing from a group is an error: a new layout is a reader fix, never a
   guess. Group names are the ones DEMOSAU_MRP_DEMO files under, so the MRP
   waves line up in the facet. */
const MRP_SECTIONS = { Gender: "gender", Age: "age", Education: "education", "Annual Income": "income",
  Location: "location", "State/Territory": "state" };
const MRP_END = /^(Past Federal Vote|Questions in this Poll|A Note on Preferences)\b/;
const MRP_PARTY = { ALP: "alp", LNP: "lnp", "L/NP": "lnp", GRN: "grn", ONP: "onp", ON: "onp", OTH: "oth" };
// keys as mrpKey() leaves the printed titles: straight apostrophes, no "$" or ","
const MRP_GROUPS = {
  gender: { Males: "Men", Females: "Women" },
  age: { "18-34": "18–34", "35-54": "35–54", "55 and Over": "55+" },
  education: { "Didn't Finish G12": "Less than year 12", "Grade 12": "Year 12", TAFE: "TAFE",
    "Undergraduate Degree": "Undergraduate", "Postgraduate Degree": "Postgraduate" },
  income: { "Under 45000": "Under $45k", "45001-75000": "$45–75k", "75001-125000": "$75–125k",
    "125001-200000": "$125–200k", "200001+": "$200k+" },
  location: { "Inner Metro": "Inner metro", "Outer Metro": "Outer metro", "Rural/Regional": "Reg & Rur" },
  state: { NSW: "NSW", Victoria: "Vic", Queensland: "Qld", "South Australia": "SA", "Western Australia": "WA",
    Tasmania: "Tas", "Australian Capital Territory": "ACT", "Northern Territory": "NT" },
};
const mrpKey = (s) => s.replace(/[‘’]/g, "'").replace(/[$,]/g, "").replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
export function demosauMrpDemo(txt) {
  const byPeriod = {}, periods = [];
  let dim = null, group = null, cols = null, title = null;
  for (const raw of txt.split("\n")) {
    const s = raw.replace(/\f/g, "").trim();
    if (!s) continue;
    if (MRP_SECTIONS[s]) { dim = MRP_SECTIONS[s]; group = cols = title = null; continue; }
    if (MRP_END.test(s)) { dim = null; continue; }
    if (!dim) continue;
    const toks = s.split(/\s+/);
    // the legend: its group's title is the text line just above it
    if (toks.length >= 5 && toks.every((t) => MRP_PARTY[t])) {
      cols = toks.map((t) => MRP_PARTY[t]);
      if (new Set(cols).size !== 5) return { error: `the ${dim} legend "${s}" doesn't name the five parties once each` };
      group = title != null ? MRP_GROUPS[dim][mrpKey(title)] : null;
      if (!group) return { error: `${dim}: group "${title}" above the legend isn't one this reader knows` };
      title = null;
      continue;
    }
    const first = toks.findIndex((t) => /^\d+%$/.test(t));
    // an axis ("0%  20% … 100%") or a title line
    if (first <= 0) { if (first < 0) title = s; continue; }
    const period = toks.slice(0, first).join(" ");
    if (!/^[A-Z][a-z]+-[A-Z][a-z]+ \d\d$/.test(period)) { title = s; continue; }
    if (!group) return { error: `${dim}: a ${period} row before any legend` };
    const shares = toks.slice(first);
    if (shares.length !== cols.length || !shares.every((t) => /^\d+%$/.test(t)))
      return { error: `${dim} ${group} ${period}: "${shares.join(" ")}" isn't one share per legend party` };
    if (!byPeriod[period]) { byPeriod[period] = {}; periods.push(period); }
    const sh = (byPeriod[period][dim] ||= {})[group] = {};
    cols.forEach((k, i) => { sh[k] = parseInt(shares[i], 10); });
  }
  if (!periods.length) return { error: "no demographic trend pages (Gender, Age, Education, …) in the report" };
  // every period must carry every group the report charts
  const groupsOf = (p) => Object.entries(byPeriod[p]).flatMap(([dm, g]) => Object.keys(g).map((x) => `${dm}/${x}`));
  const all = new Set(periods.flatMap(groupsOf));
  for (const p of periods)
    if (groupsOf(p).length !== all.size) return { error: `the ${p} rows don't cover every charted group` };
  const period = periods[periods.length - 1];
  return { period, dims: byPeriod[period], history: Object.fromEntries(periods.slice(0, -1).map((p) => [p, byPeriod[p]])) };
}

// The standalone national-MRP dashboard carries the same tables natively in
// script#poll-data, including the current wave's five-party total. Its
// recalled-2025-vote table belongs to vote-switching, not the demographics
// store; every demographic group must still map and sum exactly.
export function demosauMrpInteractiveDemo(data) {
  const current = Array.isArray(data?.national) ? data.national[data.national.length - 1] : null;
  if (!current?.wave || !current.values) return { error: "the MRP dashboard has no current national wave" };
  const shares = (values, where) => {
    const out = {};
    for (const [party, value] of Object.entries(values || {})) {
      const k = MRP_PARTY[party];
      if (!k || out[k] != null || !Number.isFinite(value) || value < 0 || value > 100)
        return { error: `${where}: invalid or duplicate party ${party}` };
      out[k] = value;
    }
    const sum = Object.values(out).reduce((a, b) => a + b, 0);
    if (Object.keys(out).length !== 5 || Math.abs(sum - 100) > 1)
      return { error: `${where}: the five party shares sum to ${sum}, not 100` };
    return { shares: out };
  };
  const total = shares(current.values, `national ${current.wave}`);
  if (total.error) return total;
  const dims = {};
  for (const section of Array.isArray(data.demo) ? data.demo : []) {
    const dim = section?.dim;
    if (dim === "pastvote") continue;
    const names = MRP_GROUPS[dim];
    if (!names || !Array.isArray(section.groups)) return { error: `unmapped demographic dimension ${dim}` };
    const byName = new Map(Object.entries(names).map(([printed, canonical]) => [printed.toLowerCase(), canonical]));
    const aliases = dim === "gender" ? { men: "Men", women: "Women" }
      : dim === "education" ? { "didn't finish year 12": "Less than year 12", "year 12": "Year 12" }
      : dim === "income" ? { "200001 and over": "$200k+" }
      : dim === "location" ? { "regional and rural": "Reg & Rur" }
      : dim === "state" ? { act: "ACT" } : {};
    for (const group of section.groups) {
      const printed = mrpKey(group?.label || "").toLowerCase();
      const canonical = aliases[printed] || byName.get(printed);
      if (!canonical) return { error: `${dim}: group "${group?.label}" isn't one this reader knows` };
      if (dims[dim]?.[canonical]) return { error: `${dim} ${canonical}: duplicate group` };
      const row = shares(group.waves?.[current.wave], `${dim} ${canonical} ${current.wave}`);
      if (row.error) return row;
      (dims[dim] ||= {})[canonical] = row.shares;
    }
    const expected = Object.values(names).sort(), got = Object.keys(dims[dim] || {}).sort();
    if (expected.join("|") !== got.join("|")) return { error: `${dim}: expected groups ${expected.join("/")}, got ${got.join("/") || "none"}` };
  }
  for (const dim of Object.keys(MRP_GROUPS)) if (!dims[dim]) return { error: `the ${current.wave} dashboard has no ${dim} table` };
  return { wave: current.wave, period: current.label, dims, total: total.shares };
}

// ---- RedBridge: the first-preference table in the cached report text ---------------
export const RB_SECTIONS = { "Vote softness": "softness", Generation: "generation", Gender: "gender", Location: "location",
                      Education: "education", "Home ownership": "housing" };
export function rbLabel(dim, label) {
  const s = label.replace(/\s+/g, " ").trim();
  if (dim === "generation") return { "Gen-Z": "Gen Z", "Gen-X": "Gen X", "Baby Boomers": "Boomers" }[s] || s;
  if (dim === "education") return { "Less than year 12": "Below Year 12", "Year 12 or equivalent": "Year 12",
    "TAFE, trade or vocational": "TAFE or trade", "University degree": "University" }[s] || s;
  if (dim === "location") return { "Inner Metropolitan": "Inner metro", "Outer Metropolitan": "Outer metro" }[s] || s;
  // "Renting and other" keeps its name: it is wider than renters
  if (dim === "housing") return { "Owned outright": "Own outright", "Owned with a mortgage": "Mortgage" }[s] || s;
  return s;
}
/* The party columns, read off the table's own header: the first line under
   the title that starts "Labor", split where two or more spaces part the
   cells. Reports have printed the Coalition as one column (May 2026 on) and
   as its parts (February: Liberal, Liberal National, National; April adds
   Country Liberal) – the parts are summed. The columns after the parties
   (two-party shares, N) are not read. Null when a cell isn't a party this
   knows: a new layout is a reader fix, never a guess. */
function rbColumns(line) {
  const cols = [];
  for (const c of line.trim().split(/\s{2,}/)) {
    // the first two-party column ends the party list ("vs. Coalition", "N",
    // or the Dec-2025/Jan-2026 layout's combined "LABOR 2PP" cell)
    if (/^vs\.?(\s|$)|^N$|\b2pp\b/i.test(c)) break;
    const s = c.toLowerCase();
    const k = s === "labor" ? "alp" : /^(liberal|liberal national|national|country|country liberal|coalition)$/.test(s) ? "lnp"
      : /^one( nation)?$/.test(s) ? "onp" : s === "greens" ? "grn" : /^other/.test(s) ? "oth" : null;
    if (!k) return null;
    cols.push(k);
  }
  return ["alp", "lnp", "onp", "grn", "oth"].every((k) => cols.includes(k)) ? cols : null;
}
export function redbridgeTable(txt) {
  const lines = txt.split("\n");
  // from February 2026 the table subtitles itself "First preference vote
  // intention"; the December 2025 and January 2026 reports take no subtitle,
  // so their numbered-table title is the anchor. Two same-worded neighbours
  // must not anchor it: the Figure caption above, and the wave-history table
  // ("Table N: …, by wave of the AFR/RedBridge/Accent Research poll")
  const start = lines.findIndex((l) => /First preference vote intention|Table \d+: Federal vote intention for the House of Representatives, by demographic characteristics/.test(l));
  if (start < 0) return null;
  // the header line: a two-or-more-space gap after "Labor" rules the
  // title's own "Labor two-party vote share" continuation out
  const head = lines.slice(start + 1, start + 8).find((l) => /^Labor\s{2}/.test(l.trim()));
  const cols = head && rbColumns(head);
  if (!cols) return null;
  /* No blank-line end-of-table heuristic: the September 2026 PDF paginated
     mid-table (a standalone page number + blank lines between Women and Men)
     and such a heuristic truncated the read there. The real terminator is
     below: a section title seen again is the next chart's title. The 90-line
     cap is the backstop, and a junk row that does slip in fails the
     sum-to-100 gate downstream rather than saving a wrong figure.
     Blank lines and standalone page numbers are skipped. */
  const dims = {}; let cur = null, total = null;
  for (let i = start + 1; i < Math.min(lines.length, start + 90); i++) {
    const t = lines[i].trim();
    if (!t || /^\d+$/.test(t)) continue;
    if (RB_SECTIONS[t]) {
      if (dims[RB_SECTIONS[t]]) break;               // a section seen again is the next chart's title
      cur = RB_SECTIONS[t]; continue;
    }
    // "<label>  <party columns…> <two-party columns…>" – a page number the
    // text layer glued to the front of a row is dropped
    const m = t.match(/^(?:\d+\s+)?([A-Za-z][A-Za-z0-9 ,.'’\-]*?)\s{2,}(\d+(?:\s+\d+)*)$/);
    if (!m) continue;
    const nums = m[2].split(/\s+/).map(Number);
    if (nums.length < cols.length) continue;
    const sh = { alp: 0, lnp: 0, onp: 0, grn: 0, oth: 0 };
    cols.forEach((k, n) => { sh[k] += nums[n]; });
    if (/^all voters$/i.test(m[1].trim())) { total = sh; continue; }
    if (!cur) continue;
    (dims[cur] ||= {})[rbLabel(cur, m[1])] = sh;
  }
  return Object.keys(dims).length ? { dims, total, columns: cols } : null;
}
// ---- Resolve: the age, gender and state series, every month of the term -----------
const RS_PARTY = { ALP: "alp", LNP: "lnp", GRN: "grn", ONP: "onp", IND: "oth", OTH: "oth" };
/* The interactive's `states` series are NSW, Vic, Qld and Rest of Australia
   beside National (the whole poll, not a group). They move month to month
   the way a single wave's subsample does, not like a two-month pool. */
const RS_GROUP = { "age-18-34": ["age", "18–34"], "age-35-54": ["age", "35–54"], "age-55+": ["age", "55+"],
                   Male: ["gender", "Men"], Female: ["gender", "Women"],
                   NSW: ["state", "NSW"], Vic: ["state", "Vic"], Qld: ["state", "Qld"],
                   "Rest of Australia": ["state", "Rest of Australia"] };
/* Points in the series that are not polls. 12 Feb 2026 is the Ley scenario:
   that month's wave also asked how people would vote were Ley still leader,
   and the interactive plots the answer as a point of its own two days before
   the real wave (14 Feb). extract-resolve-rpm.mjs moves the same point out
   of its primary vote ("defect 5"); this does the same. */
const RESOLVE_SCENARIO_DATES = new Set(["2026-02-12"]);
export function resolveWaves(q) {
  const byDate = new Map();
  const iso = (d) => { const [dd, mm, yy] = d.split("/"); return `${yy}-${mm}-${dd}`; };
  for (const a of q.answers || []) {
    const p = RS_PARTY[a.answer];
    if (!p) continue;
    for (const g of [...(a.age || []), ...(a.gender || []), ...(a.states || [])]) {
      const grp = RS_GROUP[g.key];
      if (!grp) continue;                          // National; a stray "QLD" key in the gender list
      for (const t of g.timeseries || []) {
        const date = iso(t.date);
        if (date < TERM_START || RESOLVE_SCENARIO_DATES.has(date)) continue;
        const w = byDate.get(date) || { dims: {} };
        const sh = ((w.dims[grp[0]] ||= {})[grp[1]] ||= {});
        sh[p] = Math.round(((sh[p] || 0) + decodeUx(t.value)) * 100) / 100;
        byDate.set(date, w);
      }
    }
  }
  return [...byDate.entries()].map(([date, w]) => ({
    pollster: "Resolve", date, source: RESOLVE_PAGE, read: "published series", dims: w.dims,
  }));
}

// ---- the gate every table passes before it is saved ---------------------------------
/* Shares finite, 0–100, and each group's summing to 100 give or take
   rounding: the published tables land within 3 points (Resolve's decoded
   series), a misread column lands tens of points off – February and April
   2026's RedBridge rows summed to 37–90 before the reader learned their
   split Coalition columns. */
export const SUM_TOLERANCE = 5;
export function sharesProblem(groups) {
  for (const [g, sh] of Object.entries(groups || {})) {
    const v = Object.values(sh || {});
    if (!v.length || v.some((x) => typeof x !== "number" || !Number.isFinite(x) || x < 0 || x > 100))
      return `${g}: a share that isn't a number from 0 to 100`;
    const sum = v.reduce((a, b) => a + b, 0);
    if (Math.abs(sum - 100) > SUM_TOLERANCE) return `${g}: shares sum to ${+sum.toFixed(1)}`;
  }
  return null;
}
export function dimsProblem(dims) {
  if (!dims || !Object.keys(dims).length) return "no groups";
  for (const [dim, groups] of Object.entries(dims)) {
    const e = sharesProblem(groups);
    if (e) return `${dim} ${e}`;
  }
  return null;
}
/* A wave's crossed cuts (demographics.json `subgroups`): each a pair of
   dims, every cell gated like any group (shares 0–100 summing to 100). */
export function subgroupsProblem(subgroups) {
  if (subgroups == null) return null;
  if (!Array.isArray(subgroups) || !subgroups.length) return "subgroups: not a list of crossings";
  for (const sg of subgroups) {
    if (!Array.isArray(sg.by) || sg.by.length !== 2 || !sg.cells || !Object.keys(sg.cells).length) return "subgroups: a crossing without two dims and its cells";
    for (const [outer, inner] of Object.entries(sg.cells)) {
      const e = sharesProblem(inner);
      if (e) return `subgroups ${sg.by.join("×")} ${outer} ${e}`;
    }
  }
  return null;
}
/* A table's all-voters column against the wave's published primaries: the
   same respondents, so anything past a point of rounding is a misread. Every
   table read so far matches exactly. */
export function totalProblem(total, poll) {
  if (!total || !poll) return null;
  for (const k of ["alp", "lnp", "onp", "grn"]) {
    if (total[k] == null || poll[k] == null) continue;
    if (Math.abs(total[k] - poll[k]) > 1) return `the table's ${k} total ${total[k]} against the published ${poll[k]}`;
  }
  return null;
}

// ---- Essential: the Primary Vote+ visuals already in data/essential-report.csv ----
/* extract-essential-report.mjs crawls every report weekly and keeps each
   wave's "Primary Vote" chart as Overall, Male/Female and 18-34/35-54/55+
   bars – the demographics file reads the same CSV the assimilator reads.
   Independents/other party is oth; the Undecided bar is kept beside the
   parties as `und`, never folded into oth, so a cell is the shares as
   printed (summing to 100 with und) and every reader that takes the five
   parties to 100 (demoNorm, harmonize, the group model's log-ratios) sets
   the undecided aside – the decided-voter basis the poll rows have had
   since 2026-11-21 (undecidedIn, gen-data poolPrim). */
const ESS_ANSWER = { Labor: "alp", "TOTAL: Coalition": "lnp", Greens: "grn", "One Nation": "onp" };
const ESS_VISUAL = { Male: ["gender", "Men"], Female: ["gender", "Women"],
  "18-34": ["age", "18–34"], "35-54": ["age", "35–54"], "55+": ["age", "55+"] };
export function essentialWaves(csvText) {
  const lines = csvText.trim().split("\n");
  const header = lines[0].split(",");
  const ix = (name) => header.indexOf(name);
  const waves = new Map();
  for (const line of lines.slice(1)) {
    const f = line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((x) => x.replace(/^"|"$/g, ""));
    if (f[ix("dataset")] !== "primary" || !f[ix("question")].startsWith("Primary Vote+")) continue;
    const w = waves.get(f[ix("date")]) || { total: {}, dims: {} };
    const vis = f[ix("visual")], answer = f[ix("answer")], pct = +f[ix("value_pct")];
    const target = vis === "Overall" ? w.total
      : ESS_VISUAL[vis] ? (((w.dims[ESS_VISUAL[vis][0]] ||= {})[ESS_VISUAL[vis][1]] ||= {})) : null;
    if (target && ESS_ANSWER[answer]) target[ESS_ANSWER[answer]] = pct;
    else if (target && answer === "Independent or Other Party") target.oth = pct;
    else if (target && answer === "Undecided") target.und = pct;
    waves.set(f[ix("date")], w);
  }
  return waves;
}
/* The CSV dates a wave at publication and the poll row at fieldwork's end –
   match within five days, keeping the wave whose Overall agrees with the
   row's published primaries (they are the one fieldwork). */
export function essentialMatch(waves, poll) {
  let best = null;
  for (const [date, w] of waves) {
    const dd = Math.abs(Date.parse(date) - Date.parse(poll.date)) / 864e5;
    if (dd > 5) continue;
    const off = ["alp", "lnp", "onp", "grn"].reduce((m, k) =>
      Math.max(m, Math.abs((w.total[k] ?? NaN) - (poll[k] ?? NaN))), 0);
    if (off <= 0.6 && (!best || off < best.off || (off === best.off && dd < best.dd))) best = { date, off, dd };
  }
  return best && best.date;
}
