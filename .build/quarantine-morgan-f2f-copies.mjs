#!/usr/bin/env node
/* quarantine-morgan-f2f-copies.mjs — take the mis-keyed `Morgan (F2F)` (now `Morgan (second series)`) waves
   of 1998-2004 out of cyclePolls and keep them, with the reason, in
   data/morgan-f2f-quarantine.json.

     node .build/quarantine-morgan-f2f-copies.mjs           # dry-run
     node .build/quarantine-morgan-f2f-copies.mjs --apply

   Why. The upstream "F2F Morgan" column (aeforecasts mirror) repeats the
   waves already filed as Morgan - same Labor, Greens, One Nation and Other
   shares and the same 2PP, dates within a few days (up to 12 where upstream's midpoint dating slipped) - but with a Coalition
   share 2.5-4 points higher, so the primaries sum to 102-105 (in 2001, 79 of
   86 waves above 102). Morgan's own printed table (the filed Morgan rows)
   sums to 100, and the sourced Roy Morgan finals agree with the filed row,
   not the upstream one (2001: Finding 3467 is L-NP 38.5, the filed Morgan
   row; the upstream F2F row says 42.5). These rows are not a second series:
   they are the same waves with an unsupported Coalition column, and the
   Coalition cannot be repaired from any source read, so nothing is guessed.

   Rule (applied to every `Morgan (second series)` row 1987-2004):
     quarantine when (a) a filed Morgan row within 12 days has the same
     alp/grn/onp/oth (±0.5) and the same 2PP - a copy of that wave - or
     (b) the primaries sum outside 98-102.
   The 1998 waves that are distinct from the filed series and sum to 100
   (56; a 57th, added by hand from the Age, was held out on 21 Dec 2026 as a
   repeat of the 19-20 Sep 1998 poll) and the two 1996 telephone waves stay. Insert-only on the data side:
   removed rows are written to the quarantine file first; re-runs are no-ops.
   assimilate-morgan-both-modes.mjs reads the same file and skips them. */
import { readFileSync, existsSync } from "node:fs";
import { writeAtomic } from "./atomic-write.mjs";

export const QUARANTINE_FILE = "data/morgan-f2f-quarantine.json";
const DAY = 86400000, ms = (d) => Date.parse(d + "T00:00:00Z");
const sumOf = (r) => ["alp", "lnp", "grn", "onp", "oth", "dem", "dlp"].reduce((s, k) => s + (r[k] ?? 0), 0);
const EXTRA = new Set(["Morgan (second series)"]);

export function classify(row, mainRows) {
  const near = mainRows.find((x) => Math.abs(ms(x.date) - ms(row.date)) <= 12 * DAY &&
    ["alp", "grn", "onp", "oth"].every((k) => Math.abs((row[k] ?? 0) - (x[k] ?? 0)) <= 0.5) && row.tpp_alp === x.tpp_alp);
  const s = Math.round(sumOf(row) * 10) / 10;
  if (near) return { why: "copy", main: near, sum: s };
  if (s < 98 || s > 102) return { why: "sum", main: null, sum: s };
  return null;
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], "file://").href) {
  const APPLY = process.argv.includes("--apply");
  const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
  const prior = existsSync(QUARANTINE_FILE) ? JSON.parse(readFileSync(QUARANTINE_FILE, "utf8")) : null;
  const held = prior?.rows ?? [];
  const out = [], tally = {};
  for (const [bucket, rows] of Object.entries(D.cyclePolls)) {
    if (!(bucket >= "1987" && bucket <= "2004")) continue;
    const main = rows.filter((r) => r.firm === "Morgan");
    for (const r of rows) {
      if (!EXTRA.has(r.firm)) continue;
      const c = classify(r, main);
      if (!c) continue;
      out.push({ bucket, why: c.why, sum: c.sum, row: r, ...(c.main ? { filedMorgan: { date: c.main.date, alp: c.main.alp, lnp: c.main.lnp, grn: c.main.grn, onp: c.main.onp, oth: c.main.oth, tpp_alp: c.main.tpp_alp } } : {}) });
      const k = `${bucket} ${r.firm} ${c.why}`; tally[k] = (tally[k] || 0) + 1;
    }
  }
  console.log(JSON.stringify(tally, null, 1), "to quarantine:", out.length, "already held:", held.length);
  if (APPLY && out.length) {
    const rows = [...held, ...out].sort((a, b) => (a.row.date < b.row.date ? -1 : a.row.date > b.row.date ? 1 : a.row.firm.localeCompare(b.row.firm)));
    writeAtomic(QUARANTINE_FILE, JSON.stringify({
      _note: "Morgan (second series) waves (filed as \"Morgan (F2F)\" until the relabel; upstream firm name \"F2F Morgan\", kept in each record as upstreamFirm) taken out of data/polls.json cyclePolls by .build/quarantine-morgan-f2f-copies.mjs. Each is either a copy of a filed Morgan wave (same Labor, Greens, One Nation, Other and 2PP, dates within 12 days) with a Coalition share 2.5-4 points above Morgan's own printed table, or has primaries outside 98-102. The Coalition column of the upstream F2F series could not be verified against any source, so the rows are held here, not repaired. Kept so nothing is lost; assimilate-morgan-both-modes.mjs skips them.",
      rows,
    }, null, 1) + "\n");
    const drop = new Set(out.map((o) => o.bucket + "|" + o.row.firm + "|" + o.row.date));
    for (const bucket of Object.keys(D.cyclePolls)) {
      D.cyclePolls[bucket] = D.cyclePolls[bucket].filter((r) => !drop.has(bucket + "|" + r.firm + "|" + r.date));
      for (const firm of EXTRA) if (D.cyclePollBases[bucket + "|" + firm] && !D.cyclePolls[bucket].some((r) => r.firm === firm)) delete D.cyclePollBases[bucket + "|" + firm];
    }
    writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  }
}
