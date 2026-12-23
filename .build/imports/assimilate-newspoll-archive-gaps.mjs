#!/usr/bin/env node
/* assimilate-newspoll-archive-gaps.mjs — file every Newspoll wave in
   data/newspoll-primary-vote.csv (the archive's own table, from 1985-11) that
   cyclePolls does not hold yet, 1985–2004.

     node .build/imports/assimilate-newspoll-archive-gaps.mjs           # dry-run
     node .build/imports/assimilate-newspoll-archive-gaps.mjs --apply   # write polls.json

   Why this exists. The per-term drills (assimilate-1996/1998/2001-cycle-csv)
   joined the archive's primary table to its two-party table and DROPPED any
   wave without a printed 2PP, because the 2PP table is empty between 1993 and
   the 2001 campaign. That left the 1996–98 term with 5 of 70 Newspoll waves
   and the 1998–2001 term with 6 of 79. The 1990, 1993 and 1996 buckets had
   already shown the better rule: a wave with no printed 2PP is filed with
   tpp null (the site's implied-2PP pass reads it from the opening election's
   flows), nothing inferred and nothing dropped. This applies that rule to the
   waves still missing.

   Row shapes follow each bucket's existing Newspoll rows:
   - 1990 onwards: {date, firm, lnp, alp, grn, onp, oth, tpp_lnp, tpp_alp};
     oth = printed Others + Democrats (the 1998-cycle drill's fold), grn and
     onp as printed (blank before the column exists = null), the printed
     2PP pair where the archive has one, else null.
   - 1987 bucket (the term after the 1984 election): era rows like the
     Morgan ones there — Democrats itemised in dem, oth = printed Others,
     tppEra "1984" with the implied last-election-flows 2PP (FLOW_ERAS[1984]).
   Dedupe: a Newspoll row on file within 3 days of a candidate wins; waves are
   keyed to the term-END election's bucket like every cyclePolls row.
   Insert-only, re-runs are no-ops. */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";

const APPLY = process.argv.includes("--apply");
const DAY = 86400000;
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const csv = (f) => readFileSync(f, "utf8").trim().split("\n").map((l) => l.split(","));
const pct = (c) => (/^\s*-?\d+(\.\d+)?\s*$/.test(c ?? "") ? +c : null);
const n0 = (c) => pct(c) ?? 0;
const ms = (d) => Date.parse(d + "T00:00:00Z");

const BUCKETS = ["1987", "1990", "1993", "1996", "1998", "2001", "2004"];
const bucketOf = (d) => BUCKETS.find((y) => d <= D.elections["e" + y].date) ?? null;
const startOf = (y) => (y === "1987" ? D.elections.e1984.date : D.elections["e" + BUCKETS[BUCKETS.indexOf(y) - 1]].date);

const tpp = Object.fromEntries(csv("data/newspoll-two-party-preferred.csv").slice(1)
  .map((c) => [c[0], { alp: pct(c[1]), lnp: pct(c[2]) }]));

const build = (bucket, c) => {
  const t = tpp[c[0]];
  if (bucket === "1987") {
    const r = { date: c[0], firm: "Newspoll", lnp: pct(c[1]), alp: pct(c[2]), grn: pct(c[3]), onp: pct(c[6]),
      dem: pct(c[5]), dlp: null, oth: n0(c[4]), tpp_lnp: null, tpp_alp: null, tppEra: "1984" };
    r.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1984"], r) * 10) / 10;
    r.tpp_lnp = Math.round((100 - r.tpp_alp) * 10) / 10;
    return r;
  }
  return { date: c[0], firm: "Newspoll", lnp: pct(c[1]), alp: pct(c[2]), grn: pct(c[3]), onp: pct(c[6]),
    oth: n0(c[4]) + n0(c[5]), tpp_lnp: t ? t.lnp : null, tpp_alp: t ? t.alp : null };
};

// sanity: the construction must reproduce every Newspoll row already on file
let reproduced = 0, drift = [];
const fresh = {}, guard = [];
for (const c of csv("data/newspoll-primary-vote.csv").slice(1)) {
  const bucket = bucketOf(c[0]);
  if (!bucket || c[0] <= startOf(bucket)) continue;
  const row = build(bucket, c);
  if (row.lnp == null || row.alp == null) { guard.push(`${c[0]} no lnp/alp`); continue; }
  const sum = row.lnp + row.alp + (row.grn ?? 0) + (row.onp ?? 0) + (row.dem ?? 0) + row.oth;
  if (sum < 97 || sum > 101) guard.push(`${c[0]} sums ${sum}`);
  if ((row.tpp_alp == null) !== (row.tpp_lnp == null)) { guard.push(`${c[0]} half a 2PP`); continue; }
  const have = D.cyclePolls[bucket].filter((p) => p.firm === "Newspoll" && Math.abs(ms(p.date) - ms(c[0])) <= 3 * DAY);
  if (have.length) {
    const same = have.find((p) => p.date === row.date);
    if (same) {
      reproduced++;
      const keys = ["lnp", "alp", "grn", "onp", "oth", "tpp_lnp", "tpp_alp"];
      const bad = keys.filter((k) => (same[k] ?? null) !== (row[k] ?? null) && !(bucket === "1987"));
      if (bad.length) drift.push(`${bucket} ${row.date}: ${bad.map((k) => `${k} ${same[k]} vs ${row[k]}`).join(", ")}`);
    }
    continue;
  }
  (fresh[bucket] ||= []).push(row);
}
if (guard.length) { console.error("guard:\n  " + guard.join("\n  ")); process.exit(1); }

let total = 0;
for (const y of BUCKETS) {
  const rows = fresh[y] || [];
  total += rows.length;
  console.log(`${y}: +${rows.length}  (${rows.filter((r) => r.tpp_alp != null && r.tppEra == null).length} with a printed 2PP)  on file Newspoll ${D.cyclePolls[y].filter((p) => p.firm === "Newspoll").length}`);
  if (!APPLY) continue;
  D.cyclePolls[y] = D.cyclePolls[y].concat(rows).toSorted((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.firm === "Election" ? 1 : b.firm === "Election" ? -1 : a.firm.localeCompare(b.firm));
}
console.log(`reproduced ${reproduced} rows already on file; drift ${drift.length}`);
drift.slice(0, 15).forEach((d) => console.log("  drift", d));
console.log(`total new ${total}`);
if (APPLY && total) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
