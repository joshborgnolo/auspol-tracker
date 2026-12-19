/* homes-peers.mjs – builds data/homes-peers.json: new homes approved per 1,000 residents in New
   Zealand, the United States, Canada and Europe, and homes completed in the United States, Canada
   and England, behind the Compare view of Dawn's housing chart (Australia's line
   there is data/population.json's). Never hand-entered.
     nz – Stats NZ, "Building consents issued": its own series of new dwellings consented per 1,000
          residents over 12 months, from the year to March 1966. It counts homes converted from
          non-residential buildings as new. The quarter-end months are kept.
     us – Census Bureau Building Permits Survey, through FRED: new privately owned housing units
          authorised, not seasonally adjusted (PERMITNSA), added over 12 months from 1960, with the
          population in the last of those months (POPTHM), both in thousands. It leaves out public
          housing, manufactured homes and homes created inside existing buildings.

     eu – Eurostat, building permits (sts_cobp_a, dwellings, indicator BPRM_DW, residential
          buildings except residences for communities), thousands, calendar years, beside the
          population on 1 January after each year (demo_gind), the nearest to the year's end. Each
          country in EUROPE, and the EU's 27 together (the total over their total population, not
          an average of countries). The United Kingdom's figures stop at 2019.

     ca – CMHC through Statistics Canada, table 34-10-0135 (all areas, quarterly, not seasonally
          adjusted), added over four quarters, with the population as the next quarter began
          (17-10-0009). `starts` is homes begun, not approved: Statistics Canada's permit tables
          don't run back unbroken. `completed` has had no figure after 2022.
     usDone – Census Bureau completions of privately owned units (FRED COMPUTNSA), as `us`.
     england – the housing department's live table 244: permanent new-build dwellings completed in
          the calendar year, over ONS's mid-year population (ENPOP, from 1971).

   Stats NZ puts each month's release at its own address, a 25 MB zip (bzip2, which Node can't read,
   so python3 takes the one file out). It is downloaded only when a release newer than the one on
   file is up; with it come the earlier months' revisions.

   Run by the daily crosstabs pass (.build/crosstabs-updater.sh).
   - exit 0 success; last line `HOMESPEERS_STATUS {json}`; exit 1 fetch/parse; exit 2 guard
   - --check never writes; --fixture-dir <dir> reads nz.csv, permits.csv, uspop.csv,
     permits-eu.json, pop-eu.json, usdone.csv, ca-homes.csv, ca-pop.csv, england.json and
     england-pop.csv there
     instead of the network (the release is then taken to be nz.release's text) */
import { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TRACKER_UA, FETCH_TRIES, FETCH_TIMEOUT_MS, writeAtomic } from "./extract-common.mjs";

const OUT = "data/homes-peers.json";
const NZ_MEMBER = "New dwellings consented per 1000 residents by region (Annual).csv";
/* ALFRED's current-vintage CSV is FRED's same series without its Akamai-blocked graph host. */
export const fredCsvUrl = (id) => "https://alfred.stlouisfed.org/graph/alfredgraph.csv?id=" + id;
const ESTAT = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/";
const EU_PERMITS = "sts_cobp_a?format=JSON&lang=en&indic_bt=BPRM_DW&cpa2_1=CPA_F41001_X_410014&unit=THS";
const EU_POP = "demo_gind?format=JSON&lang=en&indic_de=JAN";
/* Eurostat's code for each, and the name drawn. Cyprus and Malta, EU members of about a million and
   under, are left out: their permit rates swing far above everyone else's. The EU line is
   Eurostat's own total, so it still holds them */
export const EUROPE = { EU27_2020: "European Union", AT: "Austria", BE: "Belgium", BG: "Bulgaria", HR: "Croatia",
  CZ: "Czechia", DK: "Denmark", EE: "Estonia", FI: "Finland", FR: "France", DE: "Germany", EL: "Greece", HU: "Hungary",
  IE: "Ireland", IT: "Italy", LV: "Latvia", LT: "Lithuania", LU: "Luxembourg", NL: "Netherlands", NO: "Norway",
  PL: "Poland", PT: "Portugal", RO: "Romania", SK: "Slovakia", SI: "Slovenia", ES: "Spain", SE: "Sweden", TR: "Turkey",
  UK: "United Kingdom" };
/* the one country whose figures are known to have stopped */
const EU_ENDED = { UK: "2019" };

/* a Eurostat JSON-stat reply → { geo: { period: value } }; every other dimension must hold one value */
export function estatTable(d) {
  const { id, size, value } = d;
  if (id.some((k, i) => k !== "geo" && k !== "time" && size[i] !== 1)) throw new Error("Eurostat: more than one series per country");
  const codes = (k) => Object.entries(d.dimension[k].category.index).sort((a, b) => a[1] - b[1]).map(([c]) => c);
  const geo = codes("geo"), time = codes("time"), gi = id.indexOf("geo"), ti = id.indexOf("time");
  const out = {};
  for (const [key, v] of Object.entries(value)) {
    let n = +key;
    const at = new Array(size.length);
    for (let i = size.length - 1; i >= 0; i--) { at[i] = n % size[i]; n = Math.floor(n / size[i]); }
    (out[geo[at[gi]]] ||= {})[time[at[ti]]] = v;
  }
  return out;
}
/* { geo: [[year's end, homes permitted in thousands, residents at the end]] }, the countries named */
export function euRows(permits, pop) {
  const out = {};
  for (const g of Object.keys(EUROPE)) {
    const years = Object.keys(permits[g] || {}).sort();
    out[g] = years.filter((y) => pop[g]?.[+y + 1] != null).map((y) => [y + "-12-31", permits[g][y], pop[g][+y + 1]]);
  }
  return out;
}
export const euPer1000 = ([, thousands, pop]) => thousands * 1000 / pop * 1000;
export function euGuard(eu, before = {}) {
  const bad = [];
  const newest = Object.values(eu).map((r) => r?.at(-1)?.[0] || "").sort().at(-1);
  for (const g of Object.keys(EUROPE)) {
    const rows = eu[g] || [];
    if (rows.length < Math.max(10, (before[g] || []).length)) bad.push(`eu ${g}: only ${rows.length} years (had ${(before[g] || []).length})`);
    rows.forEach((r, i) => {
      const v = euPer1000(r);
      if (!(v > 0.1 && v < 40)) bad.push(`eu ${g} ${r[0]}: ${v} homes per 1,000`);
      if (i && +r[0].slice(0, 4) !== +rows[i - 1][0].slice(0, 4) + 1) bad.push(`eu ${g}: a year is missing before ${r[0]}`);
    });
    if (rows.length && !EU_ENDED[g] && +newest.slice(0, 4) - +rows.at(-1)[0].slice(0, 4) > 1) bad.push(`eu ${g}: stops at ${rows.at(-1)[0]}`);
  }
  return bad;
}

const STATCAN = (pid) => `https://www150.statcan.gc.ca/n1/tbl/csv/${pid}-eng.zip`;
const GOVUK = "https://www.gov.uk/api/content/government/statistical-data-sets/live-tables-on-house-building";
const ONS_POP = "https://www.ons.gov.uk/generator?format=csv&uri=/peoplepopulationandcommunity/populationandmigration/populationestimates/timeseries/enpop/pop";
/* the series beyond nz, us and eu: [where it starts, plausible per 1,000, days its newest may age
   (null: known to have ended)] */
export const MORE = {
  caStarts: { first: "1948-12-31", min: 280, lo: 2, hi: 20, stale: 220 },
  caCompleted: { first: "1948-12-31", min: 280, lo: 2, hi: 20, stale: null },
  usDone: { first: "1968-12-31", min: 200, lo: 1, hi: 12, stale: 150 },
  england: { first: "1971-12-31", min: 50, lo: 1, hi: 12, stale: 550, yearly: true },
};

/* one line of CSV → its fields, quoted or not */
export const csvFields = (line) => [...line.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)].map((m) => m[1].replace(/^"|"$/g, "").replace(/""/g, '"'));
/* Statistics Canada's long CSV → Map "YYYY-MM" → value, of the rows whose columns match `want` */
export function statcanSeries(csv, want) {
  const [head, ...lines] = csv.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const col = csvFields(head);
  const at = (n) => { const i = col.indexOf(n); if (i < 0) throw new Error("no column " + n); return i; };
  const keys = Object.entries(want).map(([k, v]) => [at(k), v]), d = at("REF_DATE"), v = at("VALUE");
  const out = new Map();
  for (const line of lines) {
    const c = csvFields(line);
    if (c[v] === "" || keys.some(([i, w]) => c[i] !== w)) continue;
    const ym = c[d].slice(0, 7);
    if (out.has(ym)) throw new Error("two Canadian series at " + ym);
    out.set(ym, Number(c[v]));
  }
  return out;
}
/* quarters keyed by their first month → [[quarter end, units over the four to it, population as the
   next quarter began]] */
export function caRows(homes, pop) {
  const keys = [...homes.keys()].sort(), out = [];
  const plus = (ym, n) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
  keys.forEach((k, i) => {
    if (i < 3 || !pop.has(plus(k, 3))) return;
    if (keys[i - 3] !== plus(k, -9)) throw new Error("Canada: a quarter is missing before " + k);
    const end = String(+k.slice(5, 7) + 2).padStart(2, "0");
    out.push([k.slice(0, 4) + "-" + END[end], keys.slice(i - 3, i + 1).reduce((s, m) => s + homes.get(m), 0), pop.get(plus(k, 3))]);
  });
  return out;
}
/* table 244's rows (cells in their columns) and ONS's CSV → [[year's end, completions, residents]] */
export function englandRows(sheet, popCsv) {
  const head = sheet.find((r) => r.includes("All Completions"));
  if (!head) throw new Error("England: no All Completions column");
  const at = head.indexOf("All Completions");
  const pop = new Map(popCsv.trim().split(/\r?\n/).map(csvFields).filter(([y, v]) => /^\d{4}$/.test(y) && v !== "").map(([y, v]) => [y, Number(v)]));
  return sheet.map((r) => {
    const y = /^(\d{4})(?:\D|$)/.exec((r[0] || "").trim()), n = Number(String(r[at] || "").replace(/,/g, "").replace(/\[.*$/, "").trim());
    return y && n > 0 && pop.has(y[1]) ? [y[1] + "-12-31", n, pop.get(y[1])] : null;
  }).filter(Boolean);
}
export const morePer1000 = ([, units, pop]) => units / pop * 1000;
export function moreGuard(id, rows, before = []) {
  const s = MORE[id], bad = [];
  if (!rows?.length || rows[0][0] !== s.first) bad.push(`${id}: no longer starts at ${s.first}`);
  if ((rows?.length || 0) < Math.max(s.min, before.length)) bad.push(`${id}: only ${rows?.length || 0} readings (had ${before.length})`);
  (rows || []).forEach((r, i) => {
    /* the US figure is in thousands of both, so the ratio is the same */
    const v = morePer1000(r);
    if (!(v > s.lo && v < s.hi)) bad.push(`${id} ${r[0]}: ${v} homes per 1,000`);
    if (!i) return;
    if (s.yearly ? +r[0].slice(0, 4) !== +rows[i - 1][0].slice(0, 4) + 1 : !nextQuarter(rows[i - 1][0], r[0])) bad.push(`${id} ${rows[i - 1][0]} → ${r[0]}: a reading is missing`);
  });
  return bad;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const END = { "03": "03-31", "06": "06-30", "09": "09-30", 12: "12-31" };
/* each series: where it starts, a plausible figure per 1,000, and how old its newest quarter may
   grow (a quarter's last month is out about six weeks on) */
export const PEERS = {
  nz: { first: "1966-03-31", lo: 1.5, hi: 16, stale: 150 },
  us: { first: "1960-12-31", lo: 1, hi: 13, stale: 150 },
};
export const usPer1000 = ([, units, pop]) => units / pop * 1000;

export const nzReleaseUrl = (ym) => {
  const m = MONTHS[+ym.slice(5, 7) - 1], y = ym.slice(0, 4);
  return `https://www.stats.govt.nz/assets/Uploads/Building-consents-issued/Building-consents-issued-${m}-${y}/Download-data/building-consents-issued-${m.toLowerCase()}-${y}.zip`;
};

/* Stats NZ's long CSV → [[quarter end, per 1,000 over the year to it]] for the whole country.
   Its fields hold no commas in the rows read here */
export function nzRows(csv) {
  const [head, ...lines] = csv.replace(/^﻿/, "").trim().split(/\r?\n/);
  const col = head.split(",");
  const at = (n) => { const i = col.indexOf(n); if (i < 0) throw new Error("no column " + n); return i; };
  const [p, v, area] = ["Period", "Data_value", "Series_title_1"].map(at);
  const by = new Map();
  for (const line of lines) {
    const c = line.split(",");
    if (c[area] !== "New Zealand" || c[v] === "") continue;
    const q = /^(\d{4})\.(\d\d)$/.exec(c[p]);
    if (!q) throw new Error("not a month: " + c[p]);
    if (!END[q[2]]) continue;
    const date = q[1] + "-" + END[q[2]];
    if (by.has(date)) throw new Error("two New Zealand figures at " + date);
    by.set(date, Number(c[v]));
  }
  return [...by.keys()].sort().map((d) => [d, by.get(d)]);
}

/* FRED CSV → Map "YYYY-MM" → value */
export function fredMonths(csv) {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  if (!/^observation_date,/.test(head)) throw new Error("not a FRED CSV: " + head.slice(0, 60));
  return new Map(lines.map((l) => l.split(",")).filter(([, v]) => v !== "" && v !== ".").map(([d, v]) => [d.slice(0, 7), Number(v)]));
}
/* [[quarter end, units authorised over the 12 months to it, population in its last month]], where
   all twelve months and the population are there */
export function usRows(permits, pop, first = PEERS.us.first) {
  const keys = [...permits.keys()].sort();
  const out = [];
  keys.forEach((k, i) => {
    const month = k.slice(5, 7);
    if (!END[month] || i < 11 || k < first.slice(0, 7) || !pop.has(k)) return;
    const year = keys.slice(i - 11, i + 1);
    const span = (+k.slice(0, 4) - +year[0].slice(0, 4)) * 12 + +month - +year[0].slice(5, 7);
    if (span !== 11) throw new Error("permits: a month is missing before " + k);
    out.push([k.slice(0, 4) + "-" + END[month], Math.round(year.reduce((s, m) => s + permits.get(m), 0) * 10) / 10, pop.get(k)]);
  });
  return out;
}

const nextQuarter = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + +b.slice(5, 7) - +a.slice(5, 7) === 3;
export function peerGuard(id, rows, before = []) {
  const s = PEERS[id], bad = [];
  if (!rows.length || rows[0][0] !== s.first) bad.push(`${id}: no longer starts at ${s.first}`);
  if (rows.length < Math.max(240, before.length)) bad.push(`${id}: only ${rows.length} quarters (had ${before.length})`);
  rows.forEach((r, i) => {
    const v = id === "us" ? usPer1000(r) : r[1];
    if (!(v > s.lo && v < s.hi)) bad.push(`${id} ${r[0]}: ${v} homes per 1,000`);
    if (i && !nextQuarter(rows[i - 1][0], r[0])) bad.push(`${id} ${rows[i - 1][0]} → ${r[0]}: not the next quarter`);
  });
  return bad;
}

export async function get(url, method = "GET") {
  let last;
  for (let n = 0; n < FETCH_TRIES; n++) {
    try {
      const res = await fetch(url, { method, headers: { "user-agent": TRACKER_UA }, signal: AbortSignal.timeout(Math.max(FETCH_TIMEOUT_MS, 90000)) });
      if (res.ok || res.status === 404) return res;
      throw new Error("HTTP " + res.status);
    } catch (e) { last = e; }
    if (n + 1 < FETCH_TRIES) await new Promise((resolve) => setTimeout(resolve, 1500 * (n + 1)));
  }
  throw new Error(url + ": " + last.message);
}

/* the newest release up after the one on file ("YYYY-MM"), looking back no further than six months;
   null when there is none */
async function newerRelease(have, now = new Date()) {
  for (let back = 0; back < 6; back++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1)), ym = d.toISOString().slice(0, 7);
    if (have && ym <= have) return null;
    const res = await get(nzReleaseUrl(ym), "HEAD");
    if (res.ok && /zip/.test(res.headers.get("content-type") || "")) return ym;
  }
  if (!have) throw new Error("no Stats NZ release in six months");
  return null;
}

/* runs a short Python program on a downloaded archive, kept in a folder of its own */
async function onDownload(url, label, program, ...args) {
  const res = await get(url);
  if (!res.ok) throw new Error(label + ": HTTP " + res.status);
  const dir = mkdtempSync(join(tmpdir(), "homes-peers-"));
  try {
    const file = join(dir, "download.zip");
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    /* -I: nothing is imported from the download's folder */
    return execFileSync("python3", ["-I", "-c", program, file, ...args], { maxBuffer: 256 * 1024 * 1024 }).toString("utf8");
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const MEMBER = "import sys,zipfile; sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]))";
/* the header and the whole-of-Canada rows alone: the tables hold every province */
const CANADA = "import sys,zipfile,io\nf=io.TextIOWrapper(zipfile.ZipFile(sys.argv[1]).open(sys.argv[2]),encoding='utf-8-sig')\nsys.stdout.write(next(f))\nfor line in f:\n    if ',\"Canada\",' in line: sys.stdout.write(line)";
/* an .ods sheet holding "All Completions" → rows of cells, each in its own column */
const ODS = `import sys,zipfile,json
import xml.etree.ElementTree as E
T='{urn:oasis:names:tc:opendocument:xmlns:table:1.0}'
root=E.fromstring(zipfile.ZipFile(sys.argv[1]).read('content.xml'))
for table in root.iter(T+'table'):
    rows=[]
    for tr in table.iter(T+'table-row'):
        row=[]
        for c in tr:
            if c.tag not in (T+'table-cell',T+'covered-table-cell'): continue
            row+=[' '.join(''.join(c.itertext()).split())]*min(int(c.get(T+'number-columns-repeated','1')),40)
        if any(row): rows.append(row)
    if any('All Completions' in r for r in rows):
        print(json.dumps(rows)); break
else: sys.exit('no sheet with All Completions')`;
const nzCsv = (ym) => onDownload(nzReleaseUrl(ym), "Stats NZ " + ym, MEMBER, NZ_MEMBER);

const block = (key, rows) => ' "' + key + '": [\n  ' + rows.map((r) => JSON.stringify(r)).join(",\n  ") + "\n ]";

async function main() {
  const f = process.argv.indexOf("--fixture-dir");
  const fixture = f >= 0 ? (name) => readFileSync(process.argv[f + 1] + "/" + name, "utf8") : null;
  const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
  const release = fixture ? fixture("nz.release").trim() : await newerRelease(old?.nzRelease);
  const nz = release ? nzRows(fixture ? fixture("nz.csv") : await nzCsv(release)) : old.nz;
  const fred = async (name, id) => {
    if (fixture) return fixture(name);
    const res = await get(fredCsvUrl(id));
    if (!res.ok) throw new Error("FRED " + id + ": HTTP " + res.status);
    return res.text();
  };
  const us = usRows(fredMonths(await fred("permits.csv", "PERMITNSA")), fredMonths(await fred("uspop.csv", "POPTHM")));
  const estat = async (name, query) => {
    if (fixture) return JSON.parse(fixture(name));
    const res = await get(ESTAT + query);
    if (!res.ok) throw new Error("Eurostat " + query.split("?")[0] + ": HTTP " + res.status);
    return res.json();
  };
  const eu = euRows(estatTable(await estat("permits-eu.json", EU_PERMITS)), estatTable(await estat("pop-eu.json", EU_POP)));
  const usDone = usRows(fredMonths(await fred("usdone.csv", "COMPUTNSA")), fredMonths(await fred("uspop.csv", "POPTHM")), MORE.usDone.first);
  const statcan = (name, pid) => (fixture ? fixture(name) : onDownload(STATCAN(pid), "Statistics Canada " + pid, CANADA, pid + ".csv"));
  const caHomes = await statcan("ca-homes.csv", "34100135"), caPop = statcanSeries(await statcan("ca-pop.csv", "17100009"), { GEO: "Canada" });
  const caOf = (estimate) => caRows(statcanSeries(caHomes, { GEO: "Canada", "Housing estimates": estimate, "Type of unit": "Total units", "Seasonal adjustment": "Unadjusted" }), caPop);
  const text = async (url, label) => { const res = await get(url); if (!res.ok) throw new Error(label + ": HTTP " + res.status); return res.text(); };
  let sheet;
  if (fixture) sheet = JSON.parse(fixture("england.json"));
  else {
    /* the table's address changes with each release: gov.uk's page names the current one */
    const page = JSON.parse(await text(GOVUK, "gov.uk"));
    const table = page.details.attachments.find((a) => /^Table 244\b/.test(a.title || ""));
    if (!table) throw new Error("gov.uk: no table 244");
    sheet = JSON.parse(await onDownload(table.url, "table 244", ODS));
  }
  const england = englandRows(sheet, fixture ? fixture("england-pop.csv") : await text(ONS_POP, "ONS ENPOP"));
  const more = { caStarts: caOf("Housing starts"), caCompleted: caOf("Housing completions"), usDone, england };
  const bad = [...Object.keys(MORE).flatMap((id) => moreGuard(id, more[id], old?.[id])), ...peerGuard("nz", nz, old?.nz), ...peerGuard("us", us, old?.us), ...euGuard(eu, old?.eu)];
  if (bad.length) { console.error(bad.slice(0, 8).join("\n")); process.exit(2); }
  const about = "Behind the Compare view of Dawn’s housing chart: new homes approved per 1,000 residents. nz: [quarter end, new dwellings consented per 1,000 residents over the year to it], Stats NZ’s own series, from the release named in nzRelease. us: [quarter end, new privately owned units authorised over the year to it, population in its last month], both in thousands (Census Bureau via FRED, PERMITNSA and POPTHM). eu: by Eurostat country code, [year’s end, dwellings permitted in the calendar year in thousands, residents on 1 January after it] (sts_cobp_a and demo_gind). caStarts and caCompleted: [quarter end, dwellings over the year to it, residents as the next quarter began] (Statistics Canada 34-10-0135 and 17-10-0009). usDone: as us, completions (COMPUTNSA). england: [year’s end, new dwellings completed, mid-year residents] (live table 244; ONS ENPOP). Built by .build/homes-peers.mjs, never hand-edit.";
  const next = '{\n "_about": ' + JSON.stringify(about) + ',\n "nzRelease": ' + JSON.stringify(release || old.nzRelease) + ",\n" + [block("nz", nz), block("us", us), ...Object.entries(more).map(([k, r]) => block(k, r)), ' "eu": {\n  ' + Object.entries(eu).map(([g, r]) => JSON.stringify(g) + ": " + JSON.stringify(r)).join(",\n  ") + "\n }"].join(",\n") + "\n}\n";
  const changed = !old || JSON.stringify([old.nz, old.us, old.nzRelease, old.eu, ...Object.keys(MORE).map((k) => old[k])]) !== JSON.stringify([nz, us, release || old.nzRelease, eu, ...Object.keys(MORE).map((k) => more[k])]);
  if (changed && !process.argv.includes("--check")) writeAtomic(OUT, next);
  console.log("HOMESPEERS_STATUS " + JSON.stringify({ changed,
    newest: { nz: nz.at(-1)[0], us: us.at(-1)[0], eu: eu.EU27_2020.at(-1)[0] },
    /* a year's figures are out in its next spring at the latest */
    stale: Object.entries({ nz, us }).filter(([k, rows]) => (Date.now() - Date.parse(rows.at(-1)[0])) / 864e5 > PEERS[k].stale).map(([k]) => k)
      .concat((Date.now() - Date.parse(eu.EU27_2020.at(-1)[0])) / 864e5 > 550 ? ["eu"] : [])
      .concat(Object.keys(MORE).filter((k) => MORE[k].stale && (Date.now() - Date.parse(more[k].at(-1)[0])) / 864e5 > MORE[k].stale)) }));
}
if (process.argv[1] && process.argv[1].endsWith("homes-peers.mjs")) main().catch((e) => { console.error(e.message); process.exit(1); });
