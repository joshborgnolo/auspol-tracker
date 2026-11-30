/* homes-peers.mjs – builds data/homes-peers.json: new homes approved per 1,000 residents in New
   Zealand and the United States, behind the Compare view of Dawn's housing chart (Australia's line
   there is data/population.json's). Never hand-entered.
     nz – Stats NZ, "Building consents issued": its own series of new dwellings consented per 1,000
          residents over 12 months, from the year to March 1966. It counts homes converted from
          non-residential buildings as new. The quarter-end months are kept.
     us – Census Bureau Building Permits Survey, through FRED: new privately owned housing units
          authorised, not seasonally adjusted (PERMITNSA), added over 12 months from 1960, with the
          population in the last of those months (POPTHM), both in thousands. It leaves out public
          housing, manufactured homes and homes created inside existing buildings.

   Stats NZ puts each month's release at its own address, a 25 MB zip (bzip2, which Node can't read,
   so python3 takes the one file out). It is downloaded only when a release newer than the one on
   file is up; with it come the earlier months' revisions.

   Run by the daily crosstabs pass (.build/crosstabs-updater.sh).
   - exit 0 success; last line `HOMESPEERS_STATUS {json}`; exit 1 fetch/parse; exit 2 guard
   - --check never writes; --fixture-dir <dir> reads nz.csv, permits.csv and uspop.csv there
     instead of the network (the release is then taken to be nz.release's text) */
import { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TRACKER_UA, FETCH_TRIES, FETCH_TIMEOUT_MS, writeAtomic } from "./extract-common.mjs";

const OUT = "data/homes-peers.json";
const NZ_MEMBER = "New dwellings consented per 1000 residents by region (Annual).csv";
const FRED = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=";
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
export function usRows(permits, pop) {
  const keys = [...permits.keys()].sort();
  const out = [];
  keys.forEach((k, i) => {
    const month = k.slice(5, 7);
    if (!END[month] || i < 11 || k < PEERS.us.first.slice(0, 7) || !pop.has(k)) return;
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

async function get(url, method = "GET") {
  let last;
  for (let n = 0; n < FETCH_TRIES; n++) {
    try {
      const res = await fetch(url, { method, headers: { "user-agent": TRACKER_UA }, signal: AbortSignal.timeout(Math.max(FETCH_TIMEOUT_MS, 90000)) });
      if (res.ok || res.status === 404) return res;
      throw new Error("HTTP " + res.status);
    } catch (e) { last = e; }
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

async function nzCsv(ym) {
  const res = await get(nzReleaseUrl(ym));
  if (!res.ok) throw new Error("Stats NZ " + ym + ": HTTP " + res.status);
  const dir = mkdtempSync(join(tmpdir(), "nz-consents-"));
  try {
    const zip = join(dir, "release.zip");
    writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
    /* -I: nothing is imported from the download's folder */
    return execFileSync("python3", ["-I", "-c", "import sys,zipfile; sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]))", zip, NZ_MEMBER],
      { maxBuffer: 64 * 1024 * 1024 }).toString("utf8");
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const block = (key, rows) => ' "' + key + '": [\n  ' + rows.map((r) => JSON.stringify(r)).join(",\n  ") + "\n ]";

async function main() {
  const f = process.argv.indexOf("--fixture-dir");
  const fixture = f >= 0 ? (name) => readFileSync(process.argv[f + 1] + "/" + name, "utf8") : null;
  const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
  const release = fixture ? fixture("nz.release").trim() : await newerRelease(old?.nzRelease);
  const nz = release ? nzRows(fixture ? fixture("nz.csv") : await nzCsv(release)) : old.nz;
  const fred = async (name, id) => {
    if (fixture) return fixture(name);
    const res = await get(FRED + id);
    if (!res.ok) throw new Error("FRED " + id + ": HTTP " + res.status);
    return res.text();
  };
  const us = usRows(fredMonths(await fred("permits.csv", "PERMITNSA")), fredMonths(await fred("uspop.csv", "POPTHM")));
  const bad = [...peerGuard("nz", nz, old?.nz), ...peerGuard("us", us, old?.us)];
  if (bad.length) { console.error(bad.slice(0, 8).join("\n")); process.exit(2); }
  const about = "Behind the Compare view of Dawn’s housing chart: new homes approved per 1,000 residents. nz: [quarter end, new dwellings consented per 1,000 residents over the year to it], Stats NZ’s own series, from the release named in nzRelease. us: [quarter end, new privately owned units authorised over the year to it, population in its last month], both in thousands (Census Bureau via FRED, PERMITNSA and POPTHM). Built by .build/homes-peers.mjs, never hand-edit.";
  const next = '{\n "_about": ' + JSON.stringify(about) + ',\n "nzRelease": ' + JSON.stringify(release || old.nzRelease) + ",\n" + [block("nz", nz), block("us", us)].join(",\n") + "\n}\n";
  const changed = !old || JSON.stringify([old.nz, old.us, old.nzRelease]) !== JSON.stringify([nz, us, release || old.nzRelease]);
  if (changed && !process.argv.includes("--check")) writeAtomic(OUT, next);
  console.log("HOMESPEERS_STATUS " + JSON.stringify({ changed,
    newest: { nz: nz.at(-1)[0], us: us.at(-1)[0] },
    stale: Object.entries({ nz, us }).filter(([k, rows]) => (Date.now() - Date.parse(rows.at(-1)[0])) / 864e5 > PEERS[k].stale).map(([k]) => k) }));
}
if (process.argv[1] && process.argv[1].endsWith("homes-peers.mjs")) main().catch((e) => { console.error(e.message); process.exit(1); });
