#!/usr/bin/env node
/* assimilate-morgan-both-modes.mjs — hold BOTH of Roy Morgan's federal series
   for the 1987–2004 terms, from data/bonham-additional-aeforecasts.csv.

     node .build/assimilate-morgan-both-modes.mjs           # dry-run
     node .build/assimilate-morgan-both-modes.mjs --apply

   The problem. Morgan polled face-to-face and by telephone side by side for
   most of these terms. cyclePolls held one series per term (its own table,
   or the F2F series upstream), and the generic aeforecasts import judged any
   upstream Morgan wave within 14 days and a loose figure tolerance of a filed
   row to be "the same wave re-keyed" (and any figure clash within 5 days a
   conflict, curated wins). That keeps real, separate waves out in two ways:
   the second mode's waves, and fortnightly F2F waves sitting next to a filed
   one with similar numbers.

   What this does.
   - Each term has a MAIN series, the one already filed as "Morgan" (figure
     matching against upstream settles it: F2F for 1987–1996, the phone series
     from the 1996 election on). A main-series upstream wave is filed as
     "Morgan" unless a filed "Morgan" row within 8 days has the same alp/lnp
     (±1) — one-to-one, so two adjacent waves cannot both be called the same
     filed row.
   - The OTHER series' waves are filed under "Morgan (second series)",
     matched one-to-one only against rows already under that label. The name
     says nothing about interview mode, which varies by year in the plain
     Morgan series too. Upstream's own names ("F2F Morgan", "Morgan Phone")
     do: they agree with Roy Morgan's 1996-2001 table in all 101 polls that can
     be matched (checked 21 Dec 2026).
   Row shapes follow the generic import: the 1987 term as era rows (Democrats
   and DLP itemised, implied last-election-flows 2PP), later terms with the
   upstream 2PP where printed, else null. Insert-only; re-runs are no-ops.

   Waves listed in data/morgan-f2f-quarantine.json (written by
   quarantine-morgan-f2f-copies.mjs: upstream F2F rows that copy a filed Morgan
   wave with an unsupported Coalition share) are skipped, not re-filed. */
import { readFileSync, existsSync } from "node:fs";
import { writeAtomic } from "./atomic-write.mjs";
import { classify } from "./quarantine-morgan-f2f-copies.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "./newtracker/flows.mjs";
import { correctMorganUpstream } from "./morgan-final-corrections.mjs";
import { correctOtherUpstream } from "./historical-final-corrections.mjs";

const APPLY = process.argv.includes("--apply");
const DAY = 86400000, ms = (d) => Date.parse(d + "T00:00:00Z");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
/* waves held out by quarantine-morgan-f2f-copies.mjs (copies of filed Morgan waves with an unsupported Coalition share): never re-filed */
const QUAR = existsSync("data/morgan-f2f-quarantine.json") ? JSON.parse(readFileSync("data/morgan-f2f-quarantine.json", "utf8")).rows : [];
const quarantined = (bucket, row) => QUAR.some((q) => q.bucket === bucket && q.row.firm === row.firm && q.row.date === row.date && q.row.alp === row.alp && q.row.lnp === row.lnp);

const BUCKETS = ["1987", "1990", "1993", "1996", "1998", "2001", "2004"];
const MAIN = { 1987: "F2F Morgan", 1990: "F2F Morgan", 1993: "F2F Morgan", 1996: "F2F Morgan", 1998: "Morgan Phone", 2001: "Morgan Phone", 2004: "Morgan Phone" };
const SECOND = "Morgan (second series)";
const LABEL = { "F2F Morgan": SECOND, "Morgan Phone": SECOND };
const MODE_NOTE = { "F2F Morgan": "face-to-face", "Morgan Phone": "telephone" };
const ERA = { 1987: "1984" };
const startOf = (y) => (y === "1987" ? D.elections.e1984.date : D.elections["e" + BUCKETS[BUCKETS.indexOf(y) - 1]].date);
const bucketOf = (d) => BUCKETS.find((y) => d <= D.elections["e" + y].date) ?? null;

const num = (s) => {
  const t = String(s ?? "").trim();
  if (!t) return null;
  const v = Number(t);
  return isFinite(v) ? Math.round(v * 10) / 10 : null;
};
const lines = readFileSync("data/bonham-additional-aeforecasts.csv", "utf8").replace(/^﻿/, "").trim().replace(/\r/g, "").split("\n").map((l) => l.split(","));
const col = Object.fromEntries(lines[0].map((h, i) => [h, i]));

const cands = [];
for (const l of lines.slice(1)) {
  const remote = l[col.Firm];
  if (!(remote in LABEL)) continue;
  const date = l[col.MidDate];
  const bucket = bucketOf(date);
  if (!bucket || date <= startOf(bucket)) continue;
  const tpp = num(l[col["@TPP"]]);
  const alp = num(l[col["ALP FP"]]), lnp = num(l[col["LNP FP"]]);
  if (alp == null && lnp == null) continue;
  const minor = ["NXT FP", "UAP FP", "DEM FP", "DLP FP"].map((k) => num(l[col[k]]));
  const othRaw = num(l[col["OTH FP"]]);
  const grn = num(l[col["GRN FP"]]), onp = num(l[col["ONP FP"]]);
  const oth = minor.some((m) => m != null) || othRaw != null
    ? Math.round((minor.reduce((s, m) => s + (m ?? 0), 0) + (othRaw ?? 0)) * 10) / 10 : null;
  const c = correctOtherUpstream(correctMorganUpstream({
    remote, date, dateApprox: false, alp, lnp, grn, onp, oth,
    rawDem: minor[2], rawDlp: minor[3], rawOth: othRaw,
    tpp_alp: tpp, tpp_lnp: tpp == null ? null : Math.round((100 - tpp) * 10) / 10,
  }));
  cands.push({ bucket, c, comment: l[col.Comments] || "" });
}

const rowOf = ({ bucket, c }, firm) => {
  if (ERA[bucket]) {
    const implied = impliedEraAlp2pp(FLOW_ERAS[ERA[bucket]], { alp: c.alp, dem: c.rawDem, dlp: c.rawDlp, oth: c.rawOth });
    const tA = implied == null ? null : Math.round(implied * 10) / 10;
    return { date: c.date, firm, lnp: c.lnp, alp: c.alp, grn: null, onp: null, dem: c.rawDem, dlp: c.rawDlp, oth: c.rawOth,
      tpp_lnp: tA == null ? null : Math.round((100 - tA) * 10) / 10, tpp_alp: tA, tppEra: ERA[bucket] };
  }
  return { date: c.date, firm, lnp: c.lnp, alp: c.alp, grn: c.grn, onp: c.onp, oth: c.oth, tpp_lnp: c.tpp_lnp, tpp_alp: c.tpp_alp };
};

const same = (a, b) => ["alp", "lnp"].every((k) => a[k] == null || b[k] == null || Math.abs(a[k] - b[k]) <= 1);
const SLACK = 8 * DAY;
const summary = [], filed = [], conflicts = [];
for (const bucket of BUCKETS) {
  const rows = D.cyclePolls[bucket];
  const mine = cands.filter((x) => x.bucket === bucket).sort((a, b) => (a.c.date < b.c.date ? -1 : 1));
  const stats = {};
  for (const mode of Object.keys(LABEL)) {
    const firm = mode === MAIN[bucket] ? "Morgan" : LABEL[mode];
    const pool = rows.filter((r) => r.firm === firm).map((r) => ({ r, used: false }));
    const list = mine.filter((x) => x.c.remote === mode);
    let matched = 0, added = 0;
    // greedy one-to-one: closest pair first, so a wave claims its own filed row
    const pairs = [];
    list.forEach((x, i) => pool.forEach((p, j) => {
      const d = Math.abs(ms(x.c.date) - ms(p.r.date));
      if (d <= SLACK && same(rowOf(x, firm), p.r)) pairs.push({ i, j, d });
    }));
    pairs.sort((a, b) => a.d - b.d);
    const claimedX = new Set(), claimedP = new Set();
    for (const { i, j } of pairs) if (!claimedX.has(i) && !claimedP.has(j)) { claimedX.add(i); claimedP.add(j); matched++; }
    // a telephone wave in a term whose filed series is face-to-face may be
    // that very wave already held under Morgan (the table mixed a few phone
    // waves in): an exact alp/lnp/2PP match within 5 days is dropped
    const mainPool = rows.filter((r) => r.firm === "Morgan");
    const alreadyMain = (row) => mode === "Morgan Phone" && MAIN[bucket] === "F2F Morgan" &&
      mainPool.some((r) => Math.abs(ms(r.date) - ms(row.date)) <= 5 * DAY && Math.abs((r.alp ?? -99) - (row.alp ?? -77)) <= 0.5 &&
        Math.abs((r.lnp ?? -99) - (row.lnp ?? -77)) <= 0.5);
    list.forEach((x, i) => {
      if (claimedX.has(i)) return;
      const row = rowOf(x, firm);
      if (alreadyMain(row)) { matched++; return; }
      if (quarantined(bucket, row) || (firm !== "Morgan" && classify(row, rows.filter((r) => r.firm === "Morgan") ))) { matched++; return; }
      if (filed.some((f) => f.bucket === bucket && f.row.firm === firm && f.row.date === row.date)) { conflicts.push(bucket + " " + row.date + " · " + firm + ": two upstream waves on one date, first kept"); return; }
      if (rows.some((r) => r.firm === firm && r.date === row.date)) { conflicts.push(`${bucket} ${row.date} · ${firm}: date already filed with other figures`); return; }
      filed.push({ bucket, row, mode, comment: x.comment });
      added++;
    });
    stats[firm + " <- " + MODE_NOTE[mode]] = `${list.length} upstream, ${matched} already filed, +${added}`;
  }
  summary.push([bucket, stats]);
}
for (const [b, s] of summary) console.log(b, JSON.stringify(s));
filed.forEach((f)=>console.log("  NEW",f.bucket,JSON.stringify(f.row)));
console.log("total new", filed.length, "conflicts", conflicts.length);
conflicts.slice(0, 10).forEach((c) => console.log("  conflict", c));

if (APPLY && filed.length) {
  const byBucket = {};
  for (const f of filed) (byBucket[f.bucket] ||= []).push(f);
  for (const [bucket, list] of Object.entries(byBucket)) {
    const rows = D.cyclePolls[bucket];
    for (const f of list) rows.push(f.row);
    rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.firm === "Election" ? 1 : b.firm === "Election" ? -1 : a.firm.localeCompare(b.firm)));
    for (const mode of Object.keys(LABEL)) {
      if (mode === MAIN[bucket]) continue;
      const n = list.filter((f) => f.mode === mode).length;
      if (!n) continue;
      const key = bucket + "|" + LABEL[mode];
      D.cyclePollBases[key] = "Roy Morgan's second federal series for this term, filed beside the series held as Morgan, from the aeforecasts mirror (Hirst's database; no per-wave metadata upstream). The series name comes only from upstream's firm name (\"" + mode + "\"): the interview mode of these waves is not established wave by wave, and the sourced Morgan finals show the mode of the plain Morgan series varies by year (1987 telephone, 1990 mixed, 1993 telephone, 1996 telephone, 1998 telephone, 2001 face-to-face, 2004 telephone; see final-poll-methods.json). The two series are held apart so neither stands in for the other. " +
        (ERA[bucket] ? "Morgan published no national 2PP this far back, so tpp is implied last-election-flows (FLOW_ERAS[" + ERA[bucket] + "]), as for the Morgan rows of the term. "
          : "Where upstream prints no 2PP it is left null for the implied-2PP pass; upstream's Other column is held in oth. ") +
        "Dates are upstream's fieldwork midpoints.";
    }
  }
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
}
