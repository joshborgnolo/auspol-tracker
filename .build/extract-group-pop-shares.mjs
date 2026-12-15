#!/usr/bin/env node
/* extract-group-pop-shares.mjs – build data/group-pop-shares.json: what share
   of ENROLLED VOTERS aged 18 and over each vote group makes up, drawn faint
   on the Dawn page's group chart.
     node .build/extract-group-pop-shares.mjs            from the cached counts
     node .build/extract-group-pop-shares.mjs --fetch    first re-read the AEC
       and ABS into .build/group-pop-src/ (needs `pdftotext` for 2010–2014)
     node .build/extract-group-pop-shares.mjs --fetch-census   re-read only the census
       and retirement-survey figures (the ABS's, no login)
     node .build/extract-group-pop-shares.mjs --fetch-early-census
       re-read the 1986–1996 education counts (AURIN_USER/AURIN_PASS or ~/.aurin.env)
   A new year: add its file to SNAPSHOTS and run with --fetch.

   THE ROLL. The AEC's counts (CC BY 4.0, © Commonwealth of Australia), one a
   year:
   - 2002–2006: its monthly page of each division's enrolment (old
     aec.gov.au/_content/what/enrolment/stats/, Internet Archive copies; July
     2002 and 2004, else June). No ages or genders, so these years give state
     and seat type only;
   - the 2004 election: the old site's page of its certified list by age and
     state (Internet Archive): age and generation only, from the nation's
     column. One cell is mistyped (Tasmania's 40–44) and put back from the
     printed totals; the 17-year-olds its footnote counts are taken out;
   - 2007–2009: "Elector count by division, age groups and gender", a PDF a
     state – 2007's the election's certified list (on the AEC's site), 2008's
     and 2009's each June (Internet Archive);
   - 2010 on: the same count in one file
     (aec.gov.au/Enrolling_to_vote/Enrolment_stats/elector_count/) – the
     close of the 2010 election's rolls, each 30 June, and the latest
     quarter. PDFs to 2014, CSVs from 2015.
   - BEFORE 2002 (roll-pre2002.json, read once in December 2026 and not re-read
     by --fetch; each count's source and date are in it): by division, the
     House elections of 1983 to 2001 (1983–1990 from Psephos, Adam Carr's
     election archive, sourced to the AEC; 1993–1998 from the AEC's election
     statistics CD; 2001 the AEC's), 1997's Constitutional Convention roll,
     1998's close of rolls (the one count with women and men, by division),
     1999's referendum and the AEC's gazettal-style pages of July 2000 to
     March 2002 (Internet Archive); by state alone, each House election from
     1949 to 1980 (Psephos). Enrolled 17-year-olds are in these counts (about
     0.1%). Each election's divisions add to the national total the AEC
     prints (the tests check). They give state shares back to 1949, seat type
     back to 1983 and gender in 1998. Seat type: the AEC's class lists begin
     at the 1996 election, so a count before it is classed by the 1996 list
     alone, each division as its namesake there; a division with no namesake
     (its seat has since gone: 7 of 148 in 1984, 1% to 7% of enrolment) is
     left out of the seat-type shares. The lists also change between
     elections, so the seat-type lines step where the list in use does.
   Enrolled under-18s are left out of the age counts. Every row's age bands must add to its
   printed total and every state's divisions to its printed state total, or
   the build stops; the 2007–2009 files must also add to the national total
   they print, and each division's genders to its own.
   - age (18–34, 35–54, 55+): the roll's own bands;
   - gender: its Male and Female rows over all enrolled (a few are filed as
     indeterminate or unknown, so the two fall just short of 100);
   - state: each division's state;
   - seat type: each division's AEC demographic class
     (data/division-classifications.json) at the election whose divisions the
     count uses, an odd renamed one from the nearest election that has it;
   - generation: AN ESTIMATE. The roll prints five-year bands (70 and over
     together), which cut across the birth years the site uses (Pew's:
     Boomers 1946–64, Gen X 1965–80, Millennials 1981–96, Gen Z 1997–2012).
     Each band is divided as the ABS's residents of those single years of age
     are (ERP_Q, that June; CC BY 4.0). Someone aged a at a month m of year y
     was born in the year to then: m/12 of them in y − a, the rest in
     y − a − 1.
   - income: the two groups are slices of adults by income, so their shares
     are the definition;
   - education, work status, language at home: the roll does not record them, so these are the CENSUS's shares,
     among those who answered, joined by straight lines. Education runs from 1986, work status from 2001 and language
     from 2006 (TableBuilder's census data begins in 2006, and 2001's tables have no citizenship). Stale lines are
     projected from their observed trend after the last (the labour-force lines instead follow their current survey
     to its latest quarter; education's forward trend is fitted from 2001, leaving its older classification join out).
     Education (University: a degree or graduate qualification; TAFE or trade: diploma or certificate; Year 12 or
     less: school only) and work status (full time, part time) come from the ABS's census time-series tables on
     data.api.abs.gov.au (T31 and T33, with the age tables), cached in .build/group-pop-src/census-series.json:
     every resident aged 18 and over (the tables have no citizenship). Their 15–19 band takes in 15–17-year-olds;
     how much of each class is 18–19 is read from 2021, where TableBuilder counts those 18 and over
     (.build/group-pop-src/census-2021.json), and held for the other years, so 2021 matches TableBuilder's count.
     Before 2001, education instead uses the ABS 1996 census's Time Series Community Profile (T11 qualifications and
     T02 ages): its 1986, 1991 and 1996 counts on the 1996 classification, cached in census-pre2001.json. T11 counts
     everyone aged 15 and over, with no age-by-qualification cross-tab. Each class's under-18s are estimated from
     2001's corresponding 15–17 rate, and its not-stated and inadequately-described levels are taken out of the base
     on the same estimate; Year 12 or less is the residual, including basic vocational and no qualification. The 2001
     census's new qualification classification is named in the chart note.
     Full and part time instead follow the ABS's Labour Force survey (labour-force.json: monthly since 1978, as
     quarterly means): its share of the civilian population aged 18 and over (the 15–19 band less its 15–17s, as
     above), multiplied by the ratio of the census's share to its own at each census night, read in a straight line
     between censuses and held beyond them. So the line is the census's at each census, moves with the survey
     between and beyond them, and before 2001 carries the 2001 census's level back to 1978.
     Language at home (English only, other) is Australian citizens aged 18 and over, read off TableBuilder for
     each census (.build/group-pop-src/census-language.json; the time-series tables have no citizenship): those
     who speak another language, over those who gave a language or said English only. A share above 60% is left
     out (English only, 82%: it would stretch the axis to 90 and flatten the party lines; Other language, its
     complement, is drawn).
   - retired: the ABS's Retirement and Retirement Intentions survey (cat. 6238.0, Table 2.1's data sheet): people
     aged 45 and over who have retired from the labour force, over the ABS's residents aged 18 and over, each
     survey from November 1997 (every two years from 2004–05), dated at its middle, cached in
     .build/group-pop-src/retired.json; it is projected from the whole survey series's trend after its latest
     wave. Its surveys of 1983–94 count those retired from full-time work, a different measure; November 1997
     has both, and their ratio (0.86) scales the earlier ones to the other.
   - housing (own outright, mortgage, renting): the ABS's Survey of Income and Housing (Housing Occupancy and
     Costs, Table 1.3), the share of HOUSEHOLDS by tenure, each survey from 1994–95 to 2019–20 (cached in
     .build/group-pop-src/sih-tenure.json), moved from households to adults. TableBuilder Basic has the
     census's tenure as a dwelling variable: only 2011's 'Persons in Private Dwellings' counts persons by age
     and tenure together (2006's persons dataset has no age; 2016's and 2021's count dwellings), so 2011's
     adults by tenure over its households by tenure (census-2011-tenure.json; the ABS's time-series table T18)
     gives each tenure's adults-per-household ratio, applied to every survey. Among the three tenures only.
     No newer survey: the line is projected from the whole survey series's trend after 2019–20.
   ESTIMATES WHERE THE ROLL HAS NO COUNT. The roll's age counts begin with
   the 2004 election and its gender counts with the 1998 close of rolls (then
   2007): earlier lists by age and gender were searched for (December 2026)
   and not found. Before them, age (18–34, 35–54, 55+), generation and gender
   are the ABS's residents aged 18 and over (single years of age, each 30
   June from 1982: erp-history.json), each group's share scaled by its
   roll-to-residents ratio where the roll begins (2004 for age, 2007 for
   gender), the three age bands then re-added to 100. The 1998 close of
   rolls' own count of women (51.8%) falls on the estimate (the tests check).
   The chart's note for each line says where it stands in for the roll.
   Lines start where their data does: state 1949, seat type 1983, age,
   generation and gender 1982 (the ABS's residents by single year of age are
   from 1981), the income groups at the chart's start. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeAtomic } from "./atomic-write.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, ".build", "group-pop-src", "rolls.json");
const CENSUS = path.join(ROOT, ".build", "group-pop-src", "census-2021.json");
const PRE2002 = path.join(ROOT, ".build", "group-pop-src", "roll-pre2002.json");
const ERP_HIST = path.join(ROOT, ".build", "group-pop-src", "erp-history.json");
const LABOUR = path.join(ROOT, ".build", "group-pop-src", "labour-force.json");
const CENSUS_TS = path.join(ROOT, ".build", "group-pop-src", "census-series.json");
const CENSUS_EARLY = path.join(ROOT, ".build", "group-pop-src", "census-pre2001.json");
const RETIRED = path.join(ROOT, ".build", "group-pop-src", "retired.json");
const CENSUS_LANGUAGE = path.join(ROOT, ".build", "group-pop-src", "census-language.json");
const SIH_TENURE = path.join(ROOT, ".build", "group-pop-src", "sih-tenure.json");
const CENSUS_2011_TENURE = path.join(ROOT, ".build", "group-pop-src", "census-2011-tenure.json");
const AEC = "https://www.aec.gov.au/Enrolling_to_vote/Enrolment_stats/elector_count/";
const WAYBACK = "https://web.archive.org/web/";
const OLD_PAGES = WAYBACK + "2007id_/http://www.aec.gov.au/_content/what/enrolment/stats/";
const archived = (u) => WAYBACK + "2010id_/http://www.aec.gov.au/Enrolling_to_vote/" + u;
/* before the one-file counts. 2002–2006: the AEC's monthly page of each division's enrolment (no ages or
   genders), one a year. 2007–2009: one PDF a state – 2007 the election's certified list, still on the
   AEC's site; 2008 and 2009 each June, from the Internet Archive */
const TOTALS = ["2002-07", "2003-06", "2004-07", "2005-06", "2006-06"].map((when) => [when, OLD_PAGES + when.replace("-", "/") + ".htm"]);
const BY_STATE = [
  ["2007-10", (s) => AEC + "2007/" + s + ".pdf"],
  ["2008-06", (s) => archived("pdf/elector_count/2008/06/" + s + ".pdf")],
  ["2009-06", (s) => archived("Enrolment_stats/elector_count/2009/06/" + s + (/^(vic|wa|tas|nt)$/.test(s) ? ".PDF" : ".pdf"))],
];
/* the 2004 election's certified list by age and state: no genders, no divisions. The same figures are in
   both of the Archive's copies (December 2004 and April 2005) */
const NATIONAL_2004 = WAYBACK + "20041205060929id_/http://www.aec.gov.au:80/_content/What/enrolment/age_list.htm";
/* [year-month of the count, the AEC's file] */
const SNAPSHOTS = [
  ["2010-07", "2010/elector-count-election-2010.pdf"],
  ["2011-06", "2011/elector-count-06-2011.pdf"], ["2012-06", "2012/elector-count-06-2012.pdf"],
  ["2013-06", "2013/elector-count-6-2013.pdf"], ["2014-06", "2014/elector-count-6-2014.pdf"],
  ...[2015, 2016, 2017].map((y) => [`${y}-06`, `${y}/elector-count-6-${y}.csv`]),
  ...[2018, 2019, 2020, 2021, 2022, 2023].map((y) => [`${y}-06`, `${y}/elector-count-jun-${y}.csv`]),
  ["2024-06", "2024/Elector Count Jun 2024.csv"], ["2025-06", "2025/Elector-Count-Jun-2025.csv"],
  ["2026-06", "2026/Elector-Count-Jun-2026.csv"], ["2026-09", "2026/Elector-Count-Sep-2026.csv"],
];
/* the youngest age of each band from 18; the last is open */
const BANDS = [18, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70];
const STATES = ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"];

/* ------------------------------------------------------------- reading a count */
const csvCells = (line) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)].map((m) => m[1].replace(/^"|"$/g, "").trim());
const figure = (t) => (t === "" || t === "-" ? 0 : +t.replace(/,/g, ""));
/* one row of a count: its label and every figure after it, a dash or a blank being nought */
function rowsOf(text, isCsv) {
  if (isCsv) return text.split(/\r?\n/).map(csvCells).map(([label, ...rest]) => ({ label: label || "", figs: rest }));
  return text.split("\n").map((line) => {
    const m = line.trim().match(/^([A-Za-z][A-Za-z'’\-. /]*?)\s+((?:(?:\d[\d,]*|-)(?:\s+|$))+)$/);
    return m ? { label: m[1].trim(), figs: m[2].trim().split(/\s+/) } : { label: "", figs: [] };
  });
}
function parseCount(text, isCsv, when) {
  /* a column before 18–19 ("16-17", or 2011's "17" alone) is the under-18s: left out */
  const young = /(16\s*-\s*17|(^|[\s,])17)["\s,]+18\s*-\s*19/m.test(text), n = BANDS.length + (young ? 1 : 0) + 1; // the figures a full row carries, total last
  const divisions = {}, printed = {};
  let state = null, current = null;
  for (const { label, figs } of rowsOf(text, isCsv)) {
    const name = label.trim(), values = (isCsv ? figs.slice(0, n) : figs).map(figure);
    if (values.length !== n || values.some((v) => !Number.isFinite(v))) continue;
    const total = values[n - 1];
    if (/^indeterminate|^unknown/i.test(name)) continue;                    // not used: the genders are read from their own rows
    /* a state's row is "NSW", or in the 2010 count "VIC Total"; the national row is not used */
    const asState = name.replace(/\s+total$/i, "");
    if (!total || (/total/i.test(name) && !STATES.includes(asState))) continue;
    const bands = values.slice(young ? 1 : 0, n - 1), sum = values.slice(0, n - 1).reduce((a, b) => a + b, 0);
    if (sum !== total) throw new Error(`${when}: ${name}'s age bands add to ${sum}, not its printed ${total}`);
    if (STATES.includes(asState)) { state = asState; printed[state] = bands; current = null; continue; }
    if (/^(female|male)$/i.test(name)) {
      if (current) divisions[current][name[0].toLowerCase() === "f" ? "f" : "m"] = bands.reduce((a, b) => a + b, 0);
      continue;
    }
    if (!state) continue;
    current = name.toLowerCase().replace(/’/g, "'");
    if (divisions[current]) throw new Error(`${when}: ${name} is printed twice`);
    divisions[current] = { s: state, b: bands };
  }
  for (const s of STATES) {
    const of = Object.values(divisions).filter((d) => d.s === s);
    if (!printed[s] || !of.length) throw new Error(`${when}: no ${s}`);
    BANDS.forEach((_, i) => {
      const sum = of.reduce((a, d) => a + d.b[i], 0);
      if (sum !== printed[s][i]) throw new Error(`${when}: ${s}'s divisions add to ${sum} in band ${BANDS[i]}, its row says ${printed[s][i]}`);
    });
  }
  const count = Object.keys(divisions).length;
  if (count < 148 || count > 152) throw new Error(`${when}: ${count} divisions`);
  for (const [d, v] of Object.entries(divisions)) if (!(v.f > 0 && v.m > 0)) throw new Error(`${when}: ${d} lacks its Female or Male row`);
  return divisions;
}

/* the 2007–2009 counts, a PDF a state: each division's Female, Male and Indeterminate rows and its
   "<name> Total" row, then the state's own total and the nation's */
function parseStateFiles(texts, when) {
  const divisions = {};
  let national = null, summed = null;
  for (const [file, text] of Object.entries(texts)) {
    const state = file.toUpperCase(), young = /(16\s*-\s*17|(^|\s)17)\s+18\s*-\s*19/m.test(text), n = BANDS.length + (young ? 1 : 0) + 1;
    let part = "divisions", parts = {}, stateTotal = null;
    const own = {};
    /* line by line, for the "State Totals" and "National Totals" headings that open the closing blocks
       (2007's rows there carry no prefix) */
    for (const line of text.split("\n")) {
      if (/^\s*State Totals\s*$/i.test(line)) { part = "state"; continue; }
      if (/^\s*National Totals\s*$/i.test(line)) { part = "national"; continue; }
      const [{ label, figs }] = rowsOf(line, false);
      if (!label || figs.length !== n) continue;
      const v = figs.map(figure), bands = v.slice(young ? 1 : 0, n - 1);
      if (v.slice(0, n - 1).reduce((a, b) => a + b, 0) !== v[n - 1]) throw new Error(`${when} ${state}: ${label}'s bands don't add to its total`);
      const sex = label.match(/^(?:[A-Z]{2,3}: |National: )?(Female|Male|Indeterminate)/i);
      if (/^National:/i.test(label)) { part = "national"; continue; }
      if (new RegExp("^" + state + ":", "i").test(label)) { part = "state"; continue; }
      if (sex) { if (part === "divisions") parts[sex[1][0].toLowerCase()] = bands; continue; }
      if (/^total$/i.test(label)) {
        if (part !== "national") { if (stateTotal && stateTotal.join() !== bands.join()) throw new Error(`${when} ${state}: two different state totals`); stateTotal = bands; }
        else if (part === "national") { if (national && national.join() !== bands.join()) throw new Error(`${when}: the state files print different national totals`); national = bands; }
        continue;
      }
      const div = label.match(/^(.*?)\s+Total$/i);
      if (!div || part !== "divisions") continue;
      const name = div[1].toLowerCase().replace(/’/g, "'");
      BANDS.forEach((_, i) => { const g = ["f", "m", "i"].reduce((a, k) => a + (parts[k] ? parts[k][i] : 0), 0);
        if (g !== bands[i]) throw new Error(`${when}: ${name}'s women, men and others add to ${g} in band ${BANDS[i]}, its total row says ${bands[i]}`); });
      own[name] = { s: state, b: bands, f: parts.f.reduce((a, b) => a + b, 0), m: parts.m.reduce((a, b) => a + b, 0) };
      parts = {};
    }
    if (!stateTotal || !Object.keys(own).length) throw new Error(`${when} ${state}: no divisions or no state total`);
    BANDS.forEach((_, i) => { const sum = Object.values(own).reduce((a, d) => a + d.b[i], 0);
      if (sum !== stateTotal[i]) throw new Error(`${when}: ${state}'s divisions add to ${sum} in band ${BANDS[i]}, its total says ${stateTotal[i]}`); });
    Object.assign(divisions, own);
  }
  const count = Object.keys(divisions).length;
  if (count < 148 || count > 152) throw new Error(`${when}: ${count} divisions`);
  if (!national) throw new Error(`${when}: no national total to check against`);
  summed = BANDS.map((_, i) => Object.values(divisions).reduce((a, d) => a + d.b[i], 0));
  if (summed.join() !== national.join()) throw new Error(`${when}: the states add to ${summed}, the national total is ${national}`);
  return divisions;
}
/* a 2002–2006 page: eight tables in the page's order of states, each division's enrolment, then "Totals" */
function parseTotalsPage(html, when) {
  const clean = (c) => c.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&#39;|&#8217;|&rsquo;|’/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const order = ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"], divisions = {};
  let k = 0, sum = 0;
  for (const tr of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...tr[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => clean(m[1]));
    if (cells.length < 2 || !/^[\d,]+$/.test(cells[1])) continue;
    const [name, n] = [cells[0], figure(cells[1])];
    if (/^average/i.test(name)) continue;
    if (/^totals?$/i.test(name)) {
      if (n !== sum) throw new Error(`${when}: ${order[k]}'s divisions add to ${sum}, its Totals row says ${n}`);
      k++; sum = 0; continue;
    }
    if (!order[k]) throw new Error(`${when}: a division after the eighth state's totals`);
    divisions[name.toLowerCase()] = { s: order[k], n };
    sum += n;
  }
  const count = Object.keys(divisions).length;
  if (k !== 8 || count < 148 || count > 152) throw new Error(`${when}: ${k} state totals, ${count} divisions`);
  return divisions;
}

/* that page: a row an age band, a column a state and a total, then a TOTAL row. Every row must add across.
   One cell is mistyped – Tasmania's 40–44 repeats its 35–39, and the row total was added from it – so the
   columns are checked too: only Tasmania's and the total's may miss, by the same amount, which the printed
   TOTAL row puts back. The first row's enrolled 17-year-olds, counted in its footnote, are taken out */
function parseNational2004(html, when) {
  const clean = (c) => c.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  const labels = ["18*", "19", "20-24", "25-29", "30-34", "35-39", "40-44", "45-49", "50-54", "55-59", "60-64", "65-69", "70+", "TOTAL"], rows = {};
  for (const tr of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...tr[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => clean(m[1]));
    if (cells.length === 10 && labels.includes(cells[0])) rows[cells[0]] = cells.slice(1).map(figure);
  }
  if (Object.keys(rows).length !== labels.length) throw new Error(`${when}: ${Object.keys(rows).length} of ${labels.length} rows`);
  for (const [label, v] of Object.entries(rows)) if (v.slice(0, 8).reduce((a, b) => a + b, 0) !== v[8]) throw new Error(`${when}: row ${label} doesn't add across`);
  const ages = labels.slice(0, -1), miss = rows.TOTAL.map((t, i) => t - ages.reduce((a, l) => a + rows[l][i], 0)), tas = STATES.indexOf("TAS"), short = miss[8];
  if (miss.some((d, i) => d !== (i === tas || i === 8 ? short : 0)) || (short && rows["40-44"][tas] !== rows["35-39"][tas])) throw new Error(`${when}: the columns are out by ${miss.join()}, not by the one known cell`);
  const young = html.replace(/\s+/g, " ").match(/\* includes ([\d,]+) enrolled 17 year olds/);
  if (!young) throw new Error(`${when}: no count of the 17-year-olds in the first row`);
  const of = (l) => rows[l][8];
  const bands = [of("18*") - figure(young[1]) + of("19"), ...ages.slice(2).map((l) => of(l) + (l === "40-44" ? short : 0))];
  if (bands.length !== BANDS.length || bands.reduce((a, b) => a + b, 0) !== rows.TOTAL[8] - figure(young[1])) throw new Error(`${when}: the bands don't add to the printed total`);
  return bands;
}

async function fetchSources() {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "elector-count-")), rolls = [];
  /* the AEC answers at once; the Internet Archive refuses a fast client, so it is asked slowly and again */
  /* AUSPOL_ROLL_CACHE=dir keeps the downloads, so a run the Archive cuts short resumes where it stopped */
  const cache = process.env.AUSPOL_ROLL_CACHE;
  const get = async (url) => {
    const slow = url.startsWith(WAYBACK), kept = cache && path.join(cache, url.replace(/[^A-Za-z0-9.]+/g, "_").slice(-160));
    if (kept && existsSync(kept)) return readFileSync(kept);
    for (let attempt = 1; ; attempt++) {
      const res = await fetch(url, { headers: { "User-Agent": "auspol-tracker" } }).catch(() => null);
      await new Promise((r) => setTimeout(r, slow ? 6000 : 1200));
      if (res && res.ok) {
        const bytes = Buffer.from(await res.arrayBuffer());
        if (kept) { mkdirSync(cache, { recursive: true }); writeFileSync(kept, bytes); }
        return bytes;
      }
      if (attempt === 6) throw new Error(`${res ? res.status : "no answer"} for ${url}`);
      await new Promise((r) => setTimeout(r, 30000 * attempt));
    }
  };
  const pdfText = (bytes, name) => {
    const pdf = path.join(tmp, name + ".pdf");
    writeFileSync(pdf, bytes);
    return execFileSync("pdftotext", ["-layout", pdf, "-"], { encoding: "utf8", maxBuffer: 64e6 });
  };
  for (const [when, url] of TOTALS) {
    rolls.push({ when, file: url, divisions: parseTotalsPage((await get(url)).toString("latin1"), when) });
    if (when === "2004-07") rolls.push({ when: "2004-10", file: NATIONAL_2004, national: parseNational2004((await get(NATIONAL_2004)).toString("latin1"), "2004-10") });
  }
  for (const [when, urlOf] of BY_STATE) {
    const texts = {};
    for (const state of STATES) texts[state] = pdfText(await get(urlOf(state.toLowerCase())), `${when}-${state}`);
    rolls.push({ when, file: urlOf("<state>"), divisions: parseStateFiles(texts, when) });
  }
  for (const [when, file] of SNAPSHOTS) {
    const bytes = await get(AEC + encodeURI(file)), isCsv = file.endsWith(".csv");
    const text = isCsv ? bytes.toString("latin1") : pdfText(bytes, when);
    rolls.push({ when, file, divisions: parseCount(text, isCsv, when) });
  }
  /* the ABS's residents by single year of age at each June, to divide the roll's bands by birth year */
  const url = "https://data.api.abs.gov.au/rest/data/ABS,ERP_Q,1.0.0/1.3..AUS.Q?startPeriod=2004-Q2";
  const res = await fetch(url, { headers: { Accept: "application/vnd.sdmx.data+csv" } });
  if (!res.ok) throw new Error(`ABS data API ${res.status}`);
  const [head, ...lines] = (await res.text()).trim().split(/\r?\n/).map((l) => l.split(","));
  const at = (k) => head.indexOf(k), erp = {};
  for (const r of lines) {
    const age = r[at("AGE")], q = r[at("TIME_PERIOD")];
    /* single years only: the API also codes bands as numbers ("8599" is 85–99) */
    if (!/^\d+$/.test(age) || +age < 18 || +age > 100) continue;
    (erp[q] ||= Array(83).fill(null))[+age - 18] = +r[at("OBS_VALUE")];
  }
  const latest = Object.keys(erp).sort().at(-1), ages = {};
  for (const { when, divisions, national } of rolls) {
    if (!national && !Object.values(divisions)[0].b) continue;
    const q = when.slice(0, 4) + "-Q2", use = erp[q] ? q : latest;
    if (erp[use].some((v) => v == null)) throw new Error(`ERP ${use}: a single year is missing`);
    ages[when] = { quarter: use, byAge: erp[use] };
  }
  writeFileSync(SRC, JSON.stringify({ _about: "Built by .build/extract-group-pop-shares.mjs --fetch: the AEC's elector counts (per division: state, enrolled by age band from 18, women, men; 2002–2006 each division's enrolment alone, and 2004-10 the nation's by age band alone) and ABS residents by single year of age 18–100.", bands: BANDS, rolls, ages }) + "\n");
}


/* ------------------------------------------------------------- the census 2006–2021 and the retirement survey */
/* census night: month, day */
const NIGHT = { 1986: [6, 30], 1991: [8, 6], 1996: [8, 6], 2001: [8, 7], 2006: [8, 8], 2011: [8, 9], 2016: [8, 9], 2021: [8, 10] };
const nightX = (y) => +(y + (NIGHT[y][0] - 1 + NIGHT[y][1] / 31) / 12).toFixed(4);
const ABS_DATA = "https://data.api.abs.gov.au/rest/data/ABS,";
async function sdmx(flow, key, tail = "") {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${ABS_DATA}${flow},1.0.0/${key}${tail}`, { headers: { Accept: "application/vnd.sdmx.data+csv" } }).catch(() => null);
    if (res && res.ok) {
      const [head, ...lines] = (await res.text()).trim().split(/\r?\n/).map((l) => l.split(","));
      return lines.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
    }
    if (attempt === 4) throw new Error(`ABS data API ${res ? res.status : "no answer"} for ${flow}`);
    await new Promise((r) => setTimeout(r, 5000 * attempt));
  }
}
/* the census's time-series tables for the nation, persons: 2006 from the 2016 set (which carries 2006, 2011, 2016), 2011 on from the 2021
   set (2011, 2016, 2021). [flow, key (the nation, persons), class dimension, age dimension] */
const TS = {
  old: { edu: ["ABS_C16_T31_TS_SA", "3....AUS.0", "QALLP_C16", "AGE"], work: ["ABS_C16_T33_TS_SA", "3....AUS.0", "LFSP_C16", "AGE"], age: ["ABS_C16_T01_TS_SA", "3...AUS.0", "AGE"], total: "TOT", band19: "A15" },
  new: { edu: ["C21_T31_SA2", "3...AUS..", "QALLP", "AGEP"], work: ["C21_T33_SA2", "3...AUS..", "LFSP", "AGEP"], age: ["C21_T03_SA2", ".3.AUS..", "AGEINGP"], total: "_T", band19: "15_19" },
};
/* each class's code in the old and the new set */
const EDU_CODES = { PG: ["1", "1"], GD: ["2", "2"], BA: ["3", "3"], AD: ["4", "4"], C34: ["51", "51"], CN: ["50", "50"], IN: ["0", "0"], NS: ["Z", "_N"] };
const WORK_CODES = { FT: ["1", "1"], PT: ["2", "2"], NS: ["Z", "_N"] };
/* 1986, 1991 and 1996 on the 1996 census's own classification: T11 qualifications and T02 ages. Only their
   national sums are kept. Fetch this explicitly, not on every census refresh: the historical print is stable. */
async function fetchEarlyCensus() {
  const conf = { ...process.env };
  if (!(conf.AURIN_USER && conf.AURIN_PASS)) {
    const env = path.join(os.homedir(), ".aurin.env");
    if (existsSync(env)) for (const line of readFileSync(env, "utf8").split(/\r?\n/)) {
      const m = line.match(/^(AURIN_USER|AURIN_PASS)=(.*)$/);
      if (m) conf[m[1]] = m[2].trim();
    }
  }
  if (!(conf.AURIN_USER && conf.AURIN_PASS)) throw new Error("historical census: set AURIN_USER and AURIN_PASS, or provide ~/.aurin.env");
  const auth = "Basic " + Buffer.from(`${conf.AURIN_USER}:${conf.AURIN_PASS}`).toString("base64");
  const workspace = "datasource-AU_Govt_ABS_Census-UoM_AURIN_DB_Census1996";
  const records = async (layer, properties) => {
    const query = new URLSearchParams({ service: "WFS", version: "2.0.0", request: "GetFeature", typenames: `${workspace}:${layer}`, outputFormat: "csv", propertyName: properties.join(","), count: "50000" });
    for (let attempt = 1; ; attempt++) {
      const res = await fetch("https://adp.aurin.org.au/geoserver/wfs?" + query, { headers: { Authorization: auth, "User-Agent": "auspol-tracker census fetch" } }).catch(() => null);
      if (res && res.ok) {
        const text = (await res.text()).replace(/^\uFEFF/, "");
        const lines = [];
        let row = [], cell = "", quoted = false;
        for (let i = 0; i <= text.length; i++) {
          const c = text[i];
          if (quoted) {
            if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
            else if (c === '"') quoted = false;
            else cell += c || "";
          } else if (c === '"') quoted = true;
          else if (c === "," || c === "\n" || i === text.length) {
            row.push(cell); cell = "";
            if (c === "\n" || i === text.length) { if (row.some((v) => v !== "")) lines.push(row); row = []; }
          } else if (c !== "\r") cell += c;
        }
        const [head, ...rows] = lines;
        if (!head || !rows.length || head.length < properties.length) throw new Error(`${layer}: the WFS did not return a table`);
        return rows.map((cells) => {
          if (cells.length !== head.length) throw new Error(`${layer}: a row has ${cells.length} cells, its header has ${head.length}`);
          return Object.fromEntries(head.map((h, i) => [h, cells[i] ?? ""]));
        }).filter((r) => {
          for (const p of properties) if (r[p] == null) throw new Error(`${layer}: missing ${p}`);
          return true;
        });
      }
      if (attempt === 4) throw new Error(`${layer}: AURIN WFS ${res ? res.status : "no answer"}`);
      await new Promise((r) => setTimeout(r, 5000 * attempt));
    }
  };
  const classes = [
    ["higherDegree", "higher_degree"], ["postGradDip", "post_grad_dip"], ["bachelor", "bach_degree"],
    ["diploma", "tot_undrg_assoc_d"], ["skilledVocational", "skilld_voc_qual"], ["basicVocational", "basic_voc_qual"],
    ["inadequatelyDescribed", "inadeq_desc"], ["notStated", "not_stated"], ["notApplicable", "nat_appl"], ["total", "total"],
  ];
  const sumRows = (rows, properties) => {
    const out = Object.fromEntries(properties.map((p) => [p, 0]));
    for (const r of rows) for (const p of properties) {
      const v = r[p] === "" ? 0 : Number(r[p]);
      if (!Number.isFinite(v) || v < 0) throw new Error(`historical census: bad ${p}`);
      out[p] += v;
    }
    return out;
  };
  const years = {}, rowCounts = new Set();
  for (const y of [1986, 1991, 1996]) {
    const yy = String(y).slice(2), table = classes.map(([, code]) => `c${yy}_${code}_persons`);
    const rows = await records("lga_t11_census_1996", ["lga_code", ...table, `c${yy}_total_male`, `c${yy}_total_female`]);
    if (new Set(rows.map((r) => r.lga_code)).size !== rows.length) throw new Error(`${y}: duplicate LGA`);
    for (const r of rows) {
      if (table.slice(0, -1).reduce((a, p) => a + (+r[p] || 0), 0) !== +r[table.at(-1)]) throw new Error(`${y} ${r.lga_code}: qualification classes do not add to the printed total`);
      if ((+r[`c${yy}_total_male`] || 0) + (+r[`c${yy}_total_female`] || 0) !== +r[`c${yy}_total_persons`]) throw new Error(`${y} ${r.lga_code}: women and men do not add to persons`);
    }
    const agg = sumRows(rows, [...table, `c${yy}_total_male`, `c${yy}_total_female`]);
    const education = Object.fromEntries(classes.map(([name, code], i) => [name, agg[table[i]]]));
    education.male = agg[`c${yy}_total_male`]; education.female = agg[`c${yy}_total_female`];
    const age = async (part, a) => {
      const property = `c${yy}_aged_${a}_${a === 1 ? "year" : "years"}_persons`, rows = await records(`lga_t02${part}_census_1996`, ["lga_code", property]);
      if (rowCounts.size && rows.length !== [...rowCounts][0]) throw new Error(`${y}: age and qualification LGA counts differ`);
      rowCounts.add(rows.length);
      return sumRows(rows, [property])[property];
    };
    const counts = {};
    for (const a of [15, 16, 17, 18]) counts[a] = await age("a", a);
    counts[19] = await age("b", 19);
    years[y] = { pop: { p1517: counts[15] + counts[16] + counts[17], p1819: counts[18] + counts[19] }, education };
  }
  if (rowCounts.size !== 1 || [...rowCounts][0] < 600) throw new Error("historical census: the LGA coverage changed between tables");
  const source = `ABS 1996 Census Time Series Community Profile, T11 (Qualification (Highest) Level by Sex) and T02A/B (Age by Sex), ${workspace}, national sums of ${[...rowCounts][0]} LGAs on the 1996 boundaries.`;
  writeFileSync(CENSUS_EARLY, JSON.stringify({ _about: "Native census counts aged 15 and over only; no adult estimates are stored here. Built by .build/extract-group-pop-shares.mjs --fetch-early-census from " + source + " T11's nat_appl is no non-school qualification. ABS census data supplied by AURIN (© Commonwealth of Australia, CC BY 2.5 AU).", years }, null, 1) + "\n");
  for (const y of Object.keys(years)) console.log(`  ${y}: ${years[y].education.total.toLocaleString("en-AU")} people aged 15 and over`);
}
async function fetchCensus() {
  const years = {};
  for (const [which, list] of [["old", [2006]], ["new", [2011, 2016, 2021]]]) {
    const T = TS[which], at = which === "old" ? 0 : 1;
    const [edu, work, age] = await Promise.all([sdmx(T.edu[0], T.edu[1]), sdmx(T.work[0], T.work[1]), sdmx(T.age[0], T.age[1])]);
    for (const y of list) {
      const grid = (rows, classDim, ageDim) => {
        const o = {};
        for (const r of rows) if (r.TIME_PERIOD === String(y)) (o[r[classDim]] ||= {})[r[ageDim]] = +r.OBS_VALUE;
        return o;
      };
      /* [the 15–19 band, every age from 15] of a class: the bands add up, so the total is their sum */
      const pair = (g, code) => {
        if (!g[code] || g[code][T.band19] == null) throw new Error(`census ${y}: no ${code} row`);
        return [g[code][T.band19], Object.entries(g[code]).filter(([a]) => a !== T.total).reduce((s, [, v]) => s + v, 0)];
      };
      const pick = (g, codes) => Object.fromEntries(Object.entries(codes).map(([k, c]) => [k, pair(g, c[at])]));
      const byAge = {};
      for (const r of age) if (r.TIME_PERIOD === String(y)) byAge[r[T.age[2]]] = +r.OBS_VALUE;
      const singles = (a, b) => { let s = 0; for (let i = a; i <= b; i++) { if (byAge[i] == null) throw new Error(`census ${y}: no count aged ${i}`); s += byAge[i]; } return s; };
      years[y] = {
        pop: { p1517: singles(15, 17), p1819: singles(18, 19), p18: byAge[T.total] - singles(0, 17) },
        education: pick(grid(edu, T.edu[2], T.edu[3]), EDU_CODES),
        work: pick(grid(work, T.work[2], T.work[3]), WORK_CODES),
      };
    }
  }
  /* 2001: the 2011 census's time-series tables (2001, 2006, 2011): T30 highest non-school qualification (age band in the MEASURE
     dimension, level in HEAP), T32 labour force status by age, T03 age by sex (single years to 79, then 80–84 and 85 and over) */
  {
    const [edu, work, age] = await Promise.all([sdmx("ABS_CENSUS2011_T30", "..3.0.AUS.."), sdmx("ABS_CENSUS2011_T32", "..3.0.AUS.."), sdmx("ABS_CENSUS2011_T03", "3..0.AUS..")]);
    const mine = (rows) => rows.filter((r) => r.TIME_PERIOD === "2001"), eduG = {}, workG = {}, byAge = {};
    for (const r of mine(edu)) (eduG[r.HEAP] ||= {})[r.MEASURE] = +r.OBS_VALUE;
    for (const r of mine(work)) (workG[r.MEASURE] ||= {})[r.AGE] = +r.OBS_VALUE;
    for (const r of mine(age)) byAge[r.AGE] = +r.OBS_VALUE;
    const pair = (g, code, total, optional) => {
      if (!g[code]) { if (optional) return [0, 0]; throw new Error(`census 2001: no ${code} row`); }
      return [g[code].A15, Object.entries(g[code]).filter(([a]) => a !== total).reduce((t, [, v]) => t + v, 0)];
    };
    const sing = (a, b) => { let t = 0; for (let i = a; i <= b; i++) { if (byAge[i] == null) throw new Error(`census 2001: no count aged ${i}`); t += byAge[i]; } return t; };
    years[2001] = {
      pop: { p1517: sing(15, 17), p1819: sing(18, 19), p18: sing(18, 79) + byAge.A80 + byAge.O85 },
      education: Object.fromEntries(Object.entries(EDU_CODES).map(([k, c]) => [k, pair(eduG, c[0], "TT", k === "IN")])),
      work: Object.fromEntries(Object.entries(WORK_CODES).map(([k, c]) => [k, pair(workG, c[0], "TOT")])),
    };
  }
  writeFileSync(CENSUS_TS, JSON.stringify({ _about: "Built by .build/extract-group-pop-shares.mjs --fetch from the ABS's census time-series tables on data.api.abs.gov.au (© Commonwealth of Australia, CC BY 4.0), the nation, persons: T31 highest non-school qualification by level and age, T33 labour force status by age, and the age tables T01 (2006) and T03 (2011–2021). Per census year: pop = residents aged 15–17, 18–19 and 18 and over; education and work = for each class [the 15–19 band, all ages from 15]. 2001 is from the 2011 set (ABS_CENSUS2011_T30, T32, T03: 2001, 2006, 2011), 2006 from the 2016 set (ABS_C16_T*_TS_SA), 2011–2021 from the 2021 set (C21_T*_SA2). Classes: PG postgraduate, GD graduate diploma or certificate, BA bachelor, AD advanced diploma or diploma, C34 certificate III and IV, CN certificate not further defined, IN level inadequately described, NS not stated; work FT full time, PT part time, NS not stated.", years }, null, 1) + "\n");
}
/* the ABS's residents by single year of age, 18 to 100 and over, each 30 June (ERP_Q's June quarter): persons 1982–2004, women and men
   1982–2007. They stand in for the roll's age and gender where it has no count: before 2004 (age) and 2007 (gender). */
async function fetchErpHistory() {
  const out = { persons: {}, women: {}, men: {} };
  const take = async (key, end, into) => {
    for (const r of await sdmx("ERP_Q", key, `?startPeriod=1982-Q2&endPeriod=${end}-Q2`)) {
      if (!/-Q2$/.test(r.TIME_PERIOD) || !/^\d+$/.test(r.AGE) || +r.AGE < 18 || +r.AGE > 100) continue;
      const y = r.TIME_PERIOD.slice(0, 4), set = into(r.SEX);
      (set[y] ||= Array(83).fill(null))[+r.AGE - 18] = +r.OBS_VALUE;
    }
  };
  await take("1.3..AUS.Q", 2004, () => out.persons);
  await take("1.1+2..AUS.Q", 2007, (sex) => (sex === "2" ? out.women : out.men));
  for (const [k, set] of Object.entries(out)) for (const [y, v] of Object.entries(set)) if (v.some((n) => n == null)) throw new Error(`ERP ${k} ${y}: a single year is missing`);
  writeFileSync(ERP_HIST, JSON.stringify({ _about: "Built by .build/extract-group-pop-shares.mjs --fetch: the ABS's estimated resident population (ERP_Q, data.api.abs.gov.au, CC BY 4.0, © Commonwealth of Australia) by single year of age 18–100 and over, at each 30 June (the June quarter): persons 1982–2004, women and men 1982–2007. Each list is ages 18, 19 … 100.", ...out }) + "\n");
}
/* the ABS's Labour Force survey (LF_AGES, original series, persons): employed full-time and part-time and the civilian population,
   for those 15 and over and for the 15–19s, monthly from February 1978, as quarterly means (thousands). The survey has no single
   year of age, so the 15–17s inside the 15–19 band are taken out where the line is worked (see censusShares). */
async function fetchLabourForce() {
  const names = { "M1.1599": "ft1599", "M1.1519": "ft1519", "M2.1599": "pt1599", "M2.1519": "pt1519", "M11.1599": "pop1599", "M11.1519": "pop1519" };
  const monthly = Object.fromEntries(Object.values(names).map((k) => [k, {}]));
  for (const r of await sdmx("LF_AGES", "M1+M2+M11.3.1599+1519.10.AUS.M")) monthly[names[`${r.MEASURE}.${r.AGE}`]][r.TIME_PERIOD] = +r.OBS_VALUE;
  const out = { quarters: [], ...Object.fromEntries(Object.values(names).map((k) => [k, []])) }, last = Object.keys(monthly.ft1599).sort().at(-1);
  for (let y = 1978; y <= +last.slice(0, 4); y++) for (let q = 1; q <= 4; q++) {
    const ms = [0, 1, 2].map((i) => `${y}-${String(3 * q - 2 + i).padStart(2, "0")}`);
    if (!Object.values(names).every((k) => ms.every((m) => monthly[k][m] != null))) continue;
    out.quarters.push(`${y}-Q${q}`);
    for (const k of Object.values(names)) out[k].push(+(ms.reduce((t, m) => t + monthly[k][m], 0) / 3).toFixed(3));
  }
  if (out.quarters.length < 150) throw new Error(`labour force: ${out.quarters.length} quarters`);
  writeFileSync(LABOUR, JSON.stringify({ _about: "Built by .build/extract-group-pop-shares.mjs --fetch from the ABS's Labour Force survey (LF_AGES on data.api.abs.gov.au, CC BY 4.0, © Commonwealth of Australia), the original series, persons, Australia: employed full-time (M1) and part-time (M2) and the civilian population (M11), for all 15 and over (1599) and the 15–19s (1519), as the mean of each quarter's three months, in thousands. Quarters with all three months, from 1978's second.", ...out }) + "\n");
}
/* the ABS's Retirement and Retirement Intentions (cat. 6238.0) time series, Table 2.1's data sheet: the people aged 45 and over who
   have retired from the labour force, each survey since November 1997. A new survey (every two years): change the folder. */
const RRI = "https://www.abs.gov.au/statistics/labour/employment-and-unemployment/retirement-and-retirement-intentions-australia/2024-25/62380_Table02.xlsx";
function xlsxSheet(file, sheet) {
  const part = (n) => execFileSync("unzip", ["-p", file, n], { encoding: "utf8", maxBuffer: 512 << 20 });
  const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w:]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
  const book = [...part("xl/workbook.xml").matchAll(/<sheet\b[^>]*>/g)].map((m) => attrs(m[0])).find((a) => a.name === sheet);
  const rel = [...part("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b[^>]*>/g)].map((m) => attrs(m[0])).find((a) => book && a.Id === book["r:id"]);
  if (!rel) throw new Error(`${file}: no sheet called ${sheet}`);
  const strings = [...part("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'"));
  const rows = [];
  for (const m of part("xl/" + rel.Target.replace(/^\/?(xl\/)?/, "")).matchAll(/<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const v = m[4] && m[4].match(/<v>([\s\S]*?)<\/v>/);
    if (v) ((rows[+m[2]] ||= {})[m[1]] = /t="s"/.test(m[3]) ? strings[+v[1]] : +v[1]);
  }
  return rows;
}
async function fetchRetired() {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "rri-")), file = path.join(tmp, "rri.xlsx");
  const res = await fetch(RRI, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`${res.status} for ${RRI}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  const sheet = xlsxSheet(file, "Data 2.1"), found = [], earlierFound = [];
  for (const row of sheet) {
    /* Retirement type, Year, Age, State, Sex, Estimate ('000) */
    if (!row || row.C !== "People aged 45 years and over" || row.D?.trim() !== "Australia" || row.E?.trim() !== "Persons") continue;
    if (row.A === "Retired from the labour force") found.push({ label: row.B, retired: row.F });
    else if (row.A === "Retired from full-time work" && row.F > 0 && /^\d{4} [A-Z][a-z]{2}$/.test(row.B)) earlierFound.push({ label: row.B, retired: row.F });
  }
  if (found.length < 10 || found[0].label !== "1997 Nov") throw new Error(`${RRI}: found ${found.length} surveys, the first ${found[0]?.label}`);
  if (!earlierFound.some((f) => f.label === "1997 Nov") || earlierFound.length < 6) throw new Error(`${RRI}: ${earlierFound.length} earlier surveys`);
  /* the residents aged 18 and over each survey's quarter: November 1997 is the December quarter; a financial year's middle is its December quarter */
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const quarter = (label) => (/^\d{4} [A-Z]/.test(label) ? `${label.slice(0, 4)}-Q${Math.ceil((MONTHS.indexOf(label.slice(5, 8)) + 1) / 3)}` : `${label.slice(0, 4)}-Q4`);
  const erp = {};
  for (const r of await sdmx("ERP_Q", "1.3..AUS.Q", "?startPeriod=1983-Q1")) {
    if (/^\d+$/.test(r.AGE) && +r.AGE >= 18 && +r.AGE <= 100) erp[r.TIME_PERIOD] = (erp[r.TIME_PERIOD] || 0) + +r.OBS_VALUE;
  }
  const dated = (f) => {
    const q = quarter(f.label), y = +f.label.slice(0, 4), monthly = /^\d{4} [A-Z]/.test(f.label);
    if (!erp[q]) throw new Error(`no residents for ${q}`);
    return { label: f.label, x: monthly ? +(y + (MONTHS.indexOf(f.label.slice(5, 8)) + 0.5) / 12).toFixed(4) : y + 1, quarter: q, retired: f.retired, adults: erp[q] };
  };
  const surveys = found.map(dated), earlier = earlierFound.map(dated);
  writeFileSync(RETIRED, JSON.stringify({ _about: "Built by .build/extract-group-pop-shares.mjs --fetch. The ABS's Retirement and Retirement Intentions, Australia (cat. 6238.0) data cube " + RRI + ", sheet 'Data 2.1': retired = thousands of people aged 45 and over who have retired from the labour force (Retirement type 'Retired from the labour force', Age 'People aged 45 years and over', Australia, Persons) at each survey; adults = the ABS's estimated resident population aged 18 and over (ERP_Q, single years 18–100) at the December quarter of the survey (November 1997; the middle of a financial-year survey). x = the survey's date as a decimal year (a financial year's middle is 1 January). earlier: the cube's surveys of 1983–97 count those retired from full-time work, a different measure, which retiredShare scales to the labour-force measure by the two at November 1997, the one survey with both.", surveys, earlier }, null, 1) + "\n");
}

/* the ABS's Survey of Income and Housing (Housing Occupancy and Costs), Table 1.3: the share of households that own outright, own with
   a mortgage and rent, each survey since 1994–95. A new release: change the folder. Beside it, the 2011 census's households by tenure
   from the ABS's time-series table (national, every dwelling structure), to set against TableBuilder's persons by tenure */
const SIH = "https://www.abs.gov.au/statistics/people/housing/housing-occupancy-and-costs/2019-20/1.%20Housing%20occupancy%20and%20costs%2C%20Australia%2C%201994%E2%80%9395%20to%202019%E2%80%9320.xlsx";
async function fetchTenure() {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "sih-")), file = path.join(tmp, "sih.xlsx");
  const res = await fetch(SIH, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`${res.status} for ${SIH}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  const sheet = xlsxSheet(file, "Table 1.3");
  const cols = Object.entries(sheet[5] || {}).filter(([, v]) => /^\d{4}–\d{2}$/.test(String(v)));
  if (cols.length < 10) throw new Error(`${SIH}: ${cols.length} survey years in Table 1.3`);
  const row = (label) => {
    for (let i = 8; i < sheet.length; i++) if (sheet[i] && String(sheet[i].A || "").trim() === label) return sheet[i];
    throw new Error(`${SIH}: no row ${label}`);
  };
  const r = { outright: row("Owner without a mortgage"), mortgage: row("Owner with a mortgage"), rent: row("Total renters (b)") };
  const surveys = cols.map(([k, label]) => ({ label, x: +label.slice(0, 4) + 1, outright: r.outright[k], mortgage: r.mortgage[k], rent: r.rent[k] }));
  /* 2011's households: dwelling structure 'TOT' (all), national (STATE 0), tenure 1 outright, 2 mortgage, 3_8 rented */
  const hh = {};
  for (const x of await sdmx("ABS_CENSUS2011_T18", "...AUS..")) if (x.MEASURE === "TOT" && x.STATE === "0" && x.TIME_PERIOD === "2011") hh[x.TENLLD] = +x.OBS_VALUE;
  if (!(hh["1"] > 1e6 && hh["2"] > 1e6 && hh["3_8"] > 1e6)) throw new Error("no 2011 households by tenure");
  writeFileSync(SIH_TENURE, JSON.stringify({ _about: "Built by .build/extract-group-pop-shares.mjs --fetch. surveys: the ABS's Survey of Income and Housing, Housing Occupancy and Costs 2019–20, Table 1.3 (" + SIH + "): the % of households that own without a mortgage, own with a mortgage and rent (total renters), each survey year (July to June; x = its middle, 1 January of the second year). Each survey's 95% margin of error on these is about 1 point. households2011: the 2011 census's occupied and unoccupied private dwellings by tenure, nation (the ABS's census time-series table T18 on data.api.abs.gov.au, ABS_CENSUS2011_T18): outright, mortgage and rented (all landlord types).", surveys, households2011: { outright: hh["1"], mortgage: hh["2"], rent: hh["3_8"] } }, null, 1) + "\n");
}

/* ------------------------------------------------------------- the shares */
const read = (f) => JSON.parse(readFileSync(path.join(ROOT, "data", f), "utf8"));
/* the July 2004 page misprints Paterson */
const MISPRINT = { patterson: "paterson" };
const letters = (s) => { const k = s.toLowerCase().replace(/[^a-z]/g, ""); return MISPRINT[k] || k; };
const SEAT = { "Inner Metropolitan": "Inner metro", "Outer Metropolitan": "Outer metro", Provincial: "Provincial", Rural: "Rural" };
/* the census's shares, among those who answered: [group → { share (the latest), basis, from, pts, unit, note }]. pts are the
   censuses 2006–2021 (census-series.json, the ABS's time-series tables); the count checked against its printed total is
   TableBuilder's 2021 (census-2021.json), which also says how much of the tables' 15–19 band is 18–19 */
const r1 = (v) => +v.toFixed(1);
const trendPerYear = (pts) => {
  if (pts.length < 2) return 0;
  const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  return +(pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0)).toFixed(6);
};
const jointTrends = (series) => {
  const slopes = Object.values(series).map(trendPerYear), correction = slopes.reduce((a, b) => a + b, 0) / slopes.length;
  return Object.fromEntries(Object.keys(series).map((g, i) => [g, +(slopes[i] - correction).toFixed(6)]));
};
const joined = (list) => (list.length > 1 ? list.slice(0, -1).join(", ") + " and " + list.at(-1) : String(list[0]));
export function censusShares(c, ts, lang, lf, early) {
  const sum = (o, keys) => keys.reduce((a, k) => a + o[k], 0), out = {};
  for (const set of ["education", "work"]) if (Math.abs(sum(c[set].counts, Object.keys(c[set].counts)) - c[set].printedTotal) > 100) throw new Error(`census ${set}: the counts miss the printed total`);
  const Y = Object.keys(ts.years).map(Number).sort((a, b) => a - b), end = ts.years[2021], EY = Object.keys(early?.years || {}).map(Number).sort((a, b) => a - b);
  if (!end) throw new Error("census series: no 2021");
  if (EY.join() !== "1986,1991,1996") throw new Error(`early census series: expected 1986, 1991 and 1996, got ${EY.join()}`);
  /* the tables' 15–19 band takes in the 15–17s, who aren't adults. How much of a class's band is 18–19 is read from 2021, where
     TableBuilder counts those 18 and over, and held for the other censuses (these classes barely moved in it) */
  const keep = (pair, tb, what) => {
    const k = pair[0] ? (tb - (pair[1] - pair[0])) / pair[0] : 1;
    if (!(k > 0.2 && k < 1.05)) throw new Error(`census 2021 ${what}: ${k.toFixed(2)} of its 15–19 band would be 18–19`);
    return k;
  };
  const adult = ([band, all], k) => all - band + k * band;
  const tbE = c.education.counts, tbW = c.work.counts;
  const kW = { FT: keep(end.work.FT, tbW["Employed, worked full-time"], "full time"), PT: keep(end.work.PT, tbW["Employed, worked part-time"], "part time"), NS: keep(end.work.NS, tbW["Not stated"], "work not stated") };
  const kE = { AD: keep(end.education.AD, tbE["Advanced Diploma and Diploma Level"], "diploma"), C34: keep(end.education.C34, tbE["Certificate III & IV Level"], "certificate III–IV") };
  /* the adults who gave a level of education, before TableBuilder's few "supplementary codes" (which the tables don't separate) */
  const baseRaw = (y) => {
    const d = ts.years[y], young = d.pop.p1819 / (d.pop.p1517 + d.pop.p1819), e = d.education;
    return d.pop.p18 - adult(e.NS, young) - adult(e.IN, young) - adult(e.CN, 1);
  };
  const K = sum(tbE, Object.keys(tbE).filter((k) => k !== "Not stated" && k !== "Supplementary Codes")) / baseRaw(2021);
  const pts = { University: [], "TAFE or trade": [], "Year 12 or less": [], "Full time": [], "Part time": [] };
  for (const y of Y) {
    const d = ts.years[y], x = nightX(y), e = d.education, w = d.work, base = K * baseRaw(y), workBase = d.pop.p18 - adult(w.NS, kW.NS);
    const uni = 100 * (adult(e.PG, 1) + adult(e.GD, 1) + adult(e.BA, 1)) / base, tafe = 100 * (adult(e.AD, kE.AD) + adult(e.C34, kE.C34)) / base;
    pts.University.push([x, r1(uni)]);
    pts["TAFE or trade"].push([x, r1(tafe)]);
    pts["Year 12 or less"].push([x, r1(100 - uni - tafe)]);
    pts["Full time"].push([x, r1(100 * adult(w.FT, kW.FT) / workBase)]);
    pts["Part time"].push([x, r1(100 * adult(w.PT, kW.PT) / workBase)]);
  }
  /* T11's 15-and-over counts have no age-by-qualification cross-tab. Estimate their under-18s from 2001's
     qualification-specific 15–17 rates, keeping the historical counts themselves separate in census-pre2001.json. */
  const d01 = ts.years[2001], young01 = d01.pop.p1819 / (d01.pop.p1517 + d01.pop.p1819);
  const underRate = (codes) => codes.reduce((a, k) => a + d01.education[k][0], 0) * (1 - young01) / d01.pop.p1517;
  const under = { uni: underRate(["PG", "GD", "BA"]), tafe: underRate(["AD", "C34"]), in: underRate(["IN"]), ns: underRate(["NS"]) };
  for (const y of EY) {
    const { pop, education: e } = early.years[y], native = ["higherDegree", "postGradDip", "bachelor", "diploma", "skilledVocational", "basicVocational", "inadequatelyDescribed", "notStated", "notApplicable"];
    if (native.reduce((a, k) => a + e[k], 0) !== e.total) throw new Error(`census ${y}: classes do not add to its printed total`);
    if (!(pop.p1517 > 0 && pop.p1819 > 0 && pop.p1517 + pop.p1819 < e.total)) throw new Error(`census ${y}: the age counts do not fit the 15-and-over total`);
    const base = e.total - pop.p1517 - (e.inadequatelyDescribed - pop.p1517 * under.in) - (e.notStated - pop.p1517 * under.ns);
    const uniN = e.higherDegree + e.postGradDip + e.bachelor - pop.p1517 * under.uni, tafeN = e.diploma + e.skilledVocational - pop.p1517 * under.tafe;
    if (!(uniN >= 0 && tafeN >= 0 && uniN + tafeN <= base && base > 0)) throw new Error(`census ${y}: the adult adjustment leaves an impossible stated-education population`);
    pts.University.push([nightX(y), r1(100 * uniN / base)]);
    pts["TAFE or trade"].push([nightX(y), r1(100 * tafeN / base)]);
    pts["Year 12 or less"].push([nightX(y), r1(100 * (base - uniN - tafeN) / base)]);
  }
  pts.University.sort((a, b) => a[0] - b[0]); pts["TAFE or trade"].sort((a, b) => a[0] - b[0]); pts["Year 12 or less"].sort((a, b) => a[0] - b[0]);
  /* Full and part time move with the ABS's Labour Force survey (quarterly means of the monthly series, 1978 on). Its share of the civilian
     population aged 18 and over (the 15–19 band less the 15–17s, as the censuses' are) is benchmarked to each census: the ratio of the
     census's share to the survey's at census night is read in a straight line between censuses and held outside them, so the line is
     the census's at every census, the survey's movement between and beyond them, and its level before 2001 is the 2001 census's. */
  const young = end.pop.p1819 / (end.pop.p1517 + end.pop.p1819), qx = (q) => +(+q.slice(0, 4) + (+q.slice(6) - 1) / 4 + 0.125).toFixed(4);
  const L = (i, key) => (lf[key + "1599"][i] - (1 - kW[key.toUpperCase()]) * lf[key + "1519"][i]) / (lf.pop1599[i] - (1 - young) * lf.pop1519[i]);
  const exact = { "Full time": {}, "Part time": {} };
  for (const y of Y) {
    const d = ts.years[y], workBase = d.pop.p18 - adult(d.work.NS, kW.NS);
    exact["Full time"][y] = adult(d.work.FT, kW.FT) / workBase; exact["Part time"][y] = adult(d.work.PT, kW.PT) / workBase;
  }
  for (const [g, key] of [["Full time", "ft"], ["Part time", "pt"]]) {
    const anchors = Y.map((y) => { const i = lf.quarters.indexOf(`${y}-Q3`); if (i < 0) throw new Error(`labour force: no ${y} Q3`); return [qx(`${y}-Q3`), exact[g][y] / L(i, key)]; });
    const ratioAt = (x) => {
      if (x <= anchors[0][0]) return anchors[0][1];
      if (x >= anchors.at(-1)[0]) return anchors.at(-1)[1];
      const j = anchors.findIndex((a) => a[0] >= x), [x0, r0] = anchors[j - 1], [x1, r1_] = anchors[j];
      return r0 + (r1_ - r0) * (x - x0) / (x1 - x0);
    };
    pts[g] = lf.quarters.map((q, i) => [qx(q), r1(100 * L(i, key) * ratioAt(qx(q)))]);
  }
  const how = `all residents, not only citizens; the ${joined([...EY, ...Y])} censuses, joined by straight lines and projected after August ${Y.at(-1)} from the ${Y[0]}–${Y.at(-1)} census trend; before 2001 the censuses’ 15-and-over counts are rebased to adults with the 2001 census’s age pattern, and 2001 joins to a new qualification classification`;
  const lastQ = lf.quarters.at(-1), lfHow = `all residents, not only citizens; the ${joined(Y)} censuses, with the ABS’s Labour Force survey’s share of the civilian population aged 18 and over carrying the line between them, before 2001 and since 2021, to the ${["March", "June", "September", "December"][+lastQ.slice(6) - 1]} quarter of ${lastQ.slice(0, 4)}, held flat after`;
  const educationTrend = jointTrends(Object.fromEntries(["University", "TAFE or trade", "Year 12 or less"].map((g) => [g, pts[g].filter(([x]) => x >= nightX(2001))])));
  for (const [g, p] of Object.entries(pts)) {
    const work = /time$/.test(g);
    out[g] = { share: p.at(-1)[1], basis: "census", from: p[0][0], pts: p, ...(work ? {} : { trend: educationTrend[g] }), unit: "% of adults", note: `the census’s share of adults with a stated ${work ? "labour force status" : "level of education"} (${work ? lfHow : how})` };
  }
  /* language: Australian citizens aged 18 and over, TableBuilder's counts (census-language.json) – the time-series tables have no
     citizenship. Other language = speaks another language at home (and English very well, well, not well or not at all, or the
     proficiency is blank), over everyone who gave a language or said English only. A share above 60% is left out: it would stretch the
     chart's axis to 90 and flatten every party's line (English only, 82% – Other language, its complement, is drawn) */
  const LY = Object.keys(lang.years).map(Number).sort((a, b) => a - b), langPts = { "English only": [], "Other language": [] };
  for (const y of LY) {
    const v = lang.years[y], other = sum(v.other, v.other.map((_, i) => i)) + v.otherNoProficiency, base = v.english + other;
    if (Math.abs(base + v.bothNotStated - v.printedTotal) > 100) throw new Error(`census ${y} language: the counts miss the printed total`);
    langPts["English only"].push([nightX(y), r1(100 * v.english / base)]);
    langPts["Other language"].push([nightX(y), r1(100 * other / base)]);
  }
  for (const [g, p] of Object.entries(langPts)) {
    if (p.some((q) => q[1] > 60)) continue;
    out[g] = { share: p.at(-1)[1], basis: "census", from: p[0][0], pts: p, trend: trendPerYear(p), unit: "% of citizens", note: `the census’s share of Australian citizens aged 18 and over who gave a language (the ${joined(LY)} censuses, joined by straight lines and projected after August ${LY.at(-1)} from the ${LY[0]}–${LY.at(-1)} census trend)` };
  }
  return out;
}
/* housing: the survey's share of households by tenure, moved to adults by the 2011 census. Adults aren't spread over homes as households
   are (mortgage homes hold more of them, rented homes fewer): TableBuilder counts persons aged 18 and over by tenure in 2011 only
   (census-2011-tenure.json), and 2011's ratio of adults to households in each tenure is applied to every survey. Among the three tenures,
   so the others (boarders, and the 2% who say something else) are left out. */
export function tenureShares(sih, c11) {
  const sum = (o, keys) => keys.reduce((a, k) => a + o[k], 0);
  if (Math.abs(sum(c11.counts, Object.keys(c11.counts)) - c11.printedTotal) > 100) throw new Error("census 2011 tenure: the counts miss the printed total");
  const adults = Object.fromEntries(Object.entries(c11.groups).map(([g, keys]) => [g, sum(c11.counts, keys)])), N = sum(adults, Object.keys(adults));
  const hh = { "Own outright": sih.households2011.outright, Mortgage: sih.households2011.mortgage, Renting: sih.households2011.rent }, H = sum(hh, Object.keys(hh));
  /* each tenure's adults per household in 2011, relative to the three together */
  const k = Object.fromEntries(Object.keys(hh).map((g) => [g, (adults[g] / N) / (hh[g] / H)]));
  const key = { "Own outright": "outright", Mortgage: "mortgage", Renting: "rent" }, pts = { "Own outright": [], Mortgage: [], Renting: [] };
  for (const s of sih.surveys) {
    const w = Object.fromEntries(Object.keys(pts).map((g) => [g, s[key[g]] * k[g]])), T = sum(w, Object.keys(w));
    for (const g of Object.keys(pts)) pts[g].push([s.x, r1(100 * w[g] / T)]);
  }
  const first = sih.surveys[0].label, last = sih.surveys.at(-1).label, out = {}, trends = jointTrends(pts);
  for (const [g, p] of Object.entries(pts)) {
    out[g] = { share: p.at(-1)[1], basis: "survey", from: p[0][0], pts: p, trend: trends[g], unit: "% of adults", note: `the share of adults living in ${g === "Renting" ? "rented homes" : g === "Mortgage" ? "homes with a mortgage" : "homes owned outright"}: the ABS’s Survey of Income and Housing’s share of households (${first} to ${last}, joined by straight lines and projected after the ${last} one from the ${first} to ${last} survey trend), moved from households to adults by the 2011 census, the one census whose TableBuilder counts adults by tenure; among those who own outright, have a mortgage or rent` };
  }
  return out;
}
/* the ABS's retirement survey: those retired from the labour force over residents 18 and over, at each survey */
export function retiredShare(r) {
  /* the surveys before 1997 count those retired from full-time work; the one with both measures (November 1997) sets their ratio to the
     labour-force measure, and the earlier ones are scaled by it */
  const both = r.earlier.find((e) => e.label === "1997 Nov"), k = r.surveys[0].retired / both.retired;
  const all = [...r.earlier.filter((e) => e.label !== "1997 Nov").map((e) => ({ ...e, retired: e.retired * k })), ...r.surveys];
  const pts = all.map((s) => [s.x, r1(100 * s.retired * 1000 / s.adults)]), first = all[0].label, last = r.surveys.at(-1).label;
  return { Retired: { share: pts.at(-1)[1], basis: "survey", from: pts[0][0], pts, trend: trendPerYear(pts), unit: "% of adults", note: `the share of adults who have retired: the ABS’s count of people aged 45 and over retired from the labour force, over residents aged 18 and over (its retirement survey, ${first.slice(0, 4)} to ${last}, joined by straight lines and projected after the ${last} one from the ${first.slice(0, 4)}–${last} survey trend; the surveys before 1997 count those retired from full-time work, scaled to the other measure by the two in November 1997)` } };
}
export function shares(src, classes, census, ts, retired, tenure, lang, earlier) {
  const BORN = { "Gen Z": [1997, 2012], Millennials: [1981, 1996], "Gen X": [1965, 1980], Boomers: [1946, 1964] };
  const AGE = { "18–34": [18, 34], "35–54": [35, 54], "55+": [55, 200] };
  const STATE = { NSW: ["NSW"], Vic: ["VIC"], Qld: ["QLD"], SA: ["SA"], WA: ["WA"], "ACT/NT/Tas": ["ACT", "NT", "TAS"], "Non-NSW/Vic/Qld": ["SA", "WA", "TAS", "ACT", "NT"] };
  const series = {}, used = [];
  /* the counts before the AEC's monthly pages: House elections 1949–1980 by state alone, then 1983–2002 by division (roll-pre2002.json) */
  const stateNames = ["NSW", "VIC", "QLD", "SA", "WA", "TAS", "ACT", "NT"];
  const before = [
    ...earlier.pre.states.map((e) => ({ when: e.when, stateOnly: true, divisions: Object.fromEntries(Object.entries(e.counts).map(([st, n]) => [st, { s: st, n }])) })),
    ...earlier.pre.counts.map((c) => ({ when: c.when, divisions: Object.fromEntries(Object.entries(c.divisions).map(([k, d]) => [k, { s: d.s, n: d.n, ...(d.f != null ? { f: d.f, m: d.m } : {}) }])) })),
  ];
  for (const roll of [...before, ...src.rolls]) {
    const y = +roll.when.slice(0, 4), m = +roll.when.slice(5), x = +(y + m / 12).toFixed(4);
    const born = (band) => {
      const byAge = src.ages[roll.when].byAge;
      for (const [g, [first, last]] of Object.entries(BORN)) {
        const inside = (yr) => (yr >= first && yr <= last ? 1 : 0);
        (series[g] ||= []).push([x, +(100 * band.reduce((total, v, i) => {
          const lo = BANDS[i], hi = i + 1 < BANDS.length ? BANDS[i + 1] - 1 : 100;
          let weight = 0, of = 0;
          for (let a = lo; a <= hi; a++) { const w = byAge[a - 18]; weight += w; of += w * ((m / 12) * inside(y - a) + (1 - m / 12) * inside(y - a - 1)); }
          return total + v * of / weight;
        }, 0) / band.reduce((a, b) => a + b, 0)).toFixed(1)]);
      }
    };
    const ageGroups = (band) => {
      const N = band.reduce((a, b) => a + b, 0);
      for (const [g, [lo, hi]] of Object.entries(AGE)) (series[g] ||= []).push([x, +(100 * band.reduce((a, v, i) => a + (BANDS[i] >= lo && BANDS[i] <= hi ? v : 0), 0) / N).toFixed(1)]);
    };
    /* the 2004 election's count is the nation's by age alone */
    if (roll.national) { ageGroups(roll.national); born(roll.national); continue; }
    const divs = Object.entries(roll.divisions), sum = (keep, get) => divs.reduce((a, [n, d]) => a + (keep(n, d) ? get(d) : 0), 0);
    /* a count by age and gender, or (2002–2006) each division's enrolment alone */
    const byAge_ = !!divs[0][1].b, all = (d) => (d.b ? d.b.reduce((a, b) => a + b, 0) : d.n), N = sum(() => true, all);
    const push = (g, v) => (series[g] ||= []).push([x, +(100 * v / N).toFixed(1)]);
    const band = byAge_ ? BANDS.map((_, i) => sum(() => true, (d) => d.b[i])) : null;
    if (byAge_) ageGroups(band);
    /* the roll's own count of women and men: the elections' lists don't give them, the 1998 close of rolls and 2007 on do */
    if (divs[0][1].f != null) {
      push("Women", sum(() => true, (d) => d.f));
      push("Men", sum(() => true, (d) => d.m));
    }
    for (const [g, list] of Object.entries(STATE)) push(g, sum((_, d) => list.includes(d.s), all));
    if (roll.stateOnly) continue;
    /* seat type: each division's class from the nearest election that has it. The main table is the one
       naming most of the count's divisions; a count taken between redistributions (Clark in June 2018)
       borrows the odd one from the nearest other */
    const tables = Object.entries(classes).map(([year, table]) => {
      /* matched on letters alone: the 2002 page runs "WIDEBAY" together, and apostrophes differ */
      const of = Object.entries(table).filter(([k]) => !k.startsWith("_")), names = new Map(of.map(([k, v]) => [letters(k), v.classification]));
      if (names.size !== of.length) throw new Error(`seat classes ${year}: two divisions share their letters`);
      return { year: +year, names, missing: divs.filter(([n]) => !names.has(letters(n))).length };
    });
    /* the AEC's class lists begin with the 1996 election. A count before it is classed by the 1996 list alone, each division as its
       namesake there; a division with no namesake (its seat has gone since) is left out of the seat-type shares */
    const early = roll.when < "1996";
    const order = [...tables].sort((a, b) => a.missing - b.missing || Math.abs(a.year - x) - Math.abs(b.year - x));
    const main = early ? tables.find((t) => t.year === 1996) : order[0], near = early ? [main] : [main, ...order.slice(1).sort((a, b) => Math.abs(a.year - x) - Math.abs(b.year - x))];
    const classOf = new Map(), borrowed = [], left = [];
    for (const [n] of divs) {
      const from = near.find((t) => t.names.has(letters(n)));
      if (!from || !SEAT[from.names.get(letters(n))]) {
        if (early) { left.push(n); continue; }
        throw new Error(`${roll.when}: no AEC seat class for ${n}`);
      }
      classOf.set(n, from.names.get(letters(n)));
      if (from !== main) borrowed.push(`${n} (${from.year})`);
    }
    if (borrowed.length > 6) throw new Error(`${roll.when}: ${borrowed.length} divisions are not in the ${main.year} classes: ${borrowed.join(", ")}`);
    if (left.length > 10) throw new Error(`${roll.when}: ${left.length} divisions have no 1996 namesake`);
    used.push([roll.when, main.year + (borrowed.length ? " + " + borrowed.join(", ") : "") + (left.length ? ` – ${left.length} without a namesake left out` : "")]);
    const seatN = sum((n) => classOf.has(n), all);
    for (const [cls, g] of Object.entries(SEAT)) (series[g] ||= []).push([x, +(100 * sum((n) => classOf.get(n) === cls, all) / seatN).toFixed(1)]);
    if (byAge_) born(band);
  }
  /* The roll counts ages from the 2004 election and women and men from September 1998 and from 2007. Where it doesn't, these lines are
     the ABS's residents aged 18 and over each 30 June (single years of age, so generations are cut exactly), each group's share scaled by
     its roll-to-residents ratio where the roll begins (the young are enrolled less, the old more), the three age bands then re-added to
     100. It is a stand-in for a count that wasn't made: the roll's own by-age lists before 2004 were not found. */
  const { erp } = earlier, total = (a) => a.reduce((t, v) => t + v, 0);
  const ageShares = (arr) => { const T = total(arr); return { "18–34": total(arr.slice(0, 17)) / T, "35–54": total(arr.slice(17, 37)) / T, "55+": total(arr.slice(37)) / T }; };
  const bornShare = (arr, yr, mo, [first, last]) => {
    const inside = (b) => (b >= first && b <= last ? 1 : 0);
    return arr.reduce((t, w, i) => t + w * ((mo / 12) * inside(yr - 18 - i) + (1 - mo / 12) * inside(yr - 18 - i - 1)), 0) / total(arr);
  };
  const joinAt = series["18–34"][0], jy = Math.floor(joinAt[0]), jm = Math.round((joinAt[0] - jy) * 12);
  const ratio = { ...Object.fromEntries(Object.entries(ageShares(erp.persons[jy])).map(([g, v]) => [g, series[g][0][1] / 100 / v])), ...Object.fromEntries(Object.entries(BORN).map(([g, b]) => [g, bornShare(erp.persons[jy], jy, jm, b) > 0 ? series[g][0][1] / 100 / bornShare(erp.persons[jy], jy, jm, b) : null])) };
  const early = { ...Object.fromEntries(Object.keys(AGE).map((g) => [g, []])), ...Object.fromEntries(Object.keys(BORN).map((g) => [g, []])) };
  for (const yr of Object.keys(erp.persons).map(Number).filter((v) => v <= jy).sort((a, b) => a - b)) {
    const sh = ageShares(erp.persons[yr]), raw = Object.fromEntries(Object.keys(AGE).map((g) => [g, sh[g] * ratio[g]])), T = total(Object.values(raw));
    for (const g of Object.keys(AGE)) early[g].push([yr + 0.5, r1(100 * raw[g] / T)]);
    for (const [g, b] of Object.entries(BORN)) if (ratio[g] != null) early[g].push([yr + 0.5, r1(100 * bornShare(erp.persons[yr], yr, 6, b) * ratio[g])]);
  }
  for (const [g, pts] of Object.entries(early)) series[g] = [...pts, ...series[g]];
  /* women and men: the ABS's share of the residents, scaled to the roll in 2007, wherever there is no count of the roll's own */
  const wShare = (yr) => total(erp.women[yr]) / (total(erp.women[yr]) + total(erp.men[yr])), mShare = (yr) => 1 - wShare(yr);
  const w0 = series.Women.find((q) => q[0] >= 2007), m0 = series.Men.find((q) => q[0] >= 2007), jyG = Math.floor(w0[0]);
  const rW = w0[1] / 100 / wShare(jyG), rM = m0[1] / 100 / mShare(jyG);
  for (const [g, f, k] of [["Women", wShare, rW], ["Men", mShare, rM]]) {
    const real = series[g].filter((q) => q[0] < 2007), pts = [];
    for (const yr of Object.keys(erp.women).map(Number).filter((v) => v <= jyG).sort((a, b) => a - b)) if (!real.some((q) => Math.abs(q[0] - (yr + 0.5)) < 0.75)) pts.push([yr + 0.5, r1(100 * f(yr) * k)]);
    series[g] = [...pts, ...series[g]].sort((a, b) => a[0] - b[0]);
  }
  /* a generation's line starts once it is worth a reading */
  for (const g of Object.keys(BORN)) series[g] = series[g].slice(series[g].findIndex((p) => p[1] >= 0.5));
  /* what the chart says about each line */
  const [lastY, lastM] = [src.rolls.at(-1).when.slice(0, 4), +src.rolls.at(-1).when.slice(5)], now = `${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][lastM - 1]} ${lastY}`;
  const notes = {}, words = "this group’s share of enrolled voters aged 18 and over";
  for (const g of Object.keys(STATE)) notes[g] = `${words} (the AEC’s electoral roll: every House election since 1949, the counts between them, then yearly from 2002, to ${now}, held flat since)`;
  for (const g of Object.values(SEAT)) notes[g] = `${words} (the AEC’s electoral roll: every House election since 1983, the counts between them, then yearly from 2002, to ${now}, held flat since; its class lists begin in 1996, so a division before it takes its 1996 namesake’s class and the few with none are left out)`;
  for (const g of Object.keys(AGE)) notes[g] = `${words} (the AEC’s electoral roll: the 2004 election, then yearly from 2007, to ${now}, held flat since; before 2004 the ABS’s residents aged 18 and over, each June, scaled to the roll’s share in 2004)`;
  for (const g of Object.keys(BORN)) notes[g] = `${words} (the AEC’s electoral roll: the 2004 election, then yearly from 2007, to ${now}, held flat since, its age bands divided by birth year as the ABS’s residents of each single year of age are; before 2004 the ABS’s residents aged 18 and over, each June, scaled to the roll’s share in 2004)`;
  for (const g of ["Women", "Men"]) notes[g] = `${words} (the AEC’s electoral roll: the 1998 close of rolls, then yearly from 2007, to ${now}, held flat since; otherwise the ABS’s residents aged 18 and over, each June, scaled to the roll’s share in 2007)`;
  const fixed = { "Lower earners (bottom 50%)": { share: 50, basis: "by definition" }, "Higher earners (top 15%)": { share: 15, basis: "by definition" }, ...censusShares(census, ts, lang, earlier.lf, earlier.early), ...retiredShare(retired), ...tenureShares(tenure.sih, tenure.c11) };
  return { latest: src.rolls.at(-1).when, series, fixed, estimated: Object.keys(BORN), notes, classYears: used };
}
export function build() {
  const json = (f) => JSON.parse(readFileSync(f, "utf8"));
  const out = shares(json(SRC), read("division-classifications.json").elections, json(CENSUS), json(CENSUS_TS), json(RETIRED), { sih: json(SIH_TENURE), c11: json(CENSUS_2011_TENURE) }, json(CENSUS_LANGUAGE), { pre: json(PRE2002), erp: json(ERP_HIST), lf: json(LABOUR), early: json(CENSUS_EARLY) });
  return JSON.stringify({
    _about: "Each vote group's share (%) of voters aged 18 and over. Built by .build/extract-group-pop-shares.mjs, whose header gives the sources, how generations and pre-2001 education shares are estimated, and what is deliberately absent. series: from the AEC's electoral roll, [year as a decimal at the count's month, share]. fixed: every other group, with share = its latest observed share, unit = what it is a share of, note = what the Dawn chart says about it; the income groups are by definition (no pts), the rest carry pts = [year as a decimal at the census night, survey's middle or count, share], read straight between observations, and from = the first. Pre-2001 education points use native census counts aged 15 and over, adjusted to adults by the 2001 census's qualification-specific 15–17 rates. Forward education trends are fitted from 2001; other stale census/survey trends use all their observations. Trends are centred to sum to zero within the education and tenure sets; the roll and current labour-force lines are held flat instead. AEC elector counts, CC BY 4.0; ABS Estimated Resident Population, Census of Population and Housing, Survey of Income and Housing and Retirement and Retirement Intentions, CC BY 4.0, © Commonwealth of Australia. Historical census data supplied by AURIN, CC BY 2.5 AU.",
    ...out,
  }) + "\n";
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--fetch")) await fetchSources();
  if (process.argv.includes("--fetch") || process.argv.includes("--fetch-census")) { await fetchCensus(); await fetchRetired(); await fetchTenure(); await fetchErpHistory(); await fetchLabourForce(); }
  if (process.argv.includes("--fetch-early-census")) await fetchEarlyCensus();
  const text = build(), out = JSON.parse(text);
  writeAtomic(path.join(ROOT, "data", "group-pop-shares.json"), text);
  console.log(`group-pop-shares: ${Object.keys(out.series).length} series from the roll to ${out.latest}`);
  console.log("  seat classes used:", out.classYears.map((c) => c.join("→")).join("  "));
  for (const [g, s] of Object.entries(out.series)) console.log(`  ${g.padEnd(16)} ${String(s[0][1]).padStart(5)} (${s[0][0]}) … ${s.at(-1)[1]}`);
}
