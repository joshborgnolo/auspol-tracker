#!/usr/bin/env node
/* The Gallup Poll (Roy Morgan for Australian Public Opinion Polls) as The Sun-Herald printed it, October 1958 to July 1973:
   thirty reports read by eye from Google News Archive's scans, recorded in data/sun-herald-gallup.json (date, page, headline,
   link, and what each says about each poll). This puts them on data/polls.json:
     add     polls the upstream table (F2F Morgan, data/bonham-additional-aeforecasts.csv) has no row for;
     swap    July, August, and September 1972, where that table has Labor and the Coalition the wrong way round;
     date    fieldwork the paper (or The Canberra Times, already on file) prints, for rows that only had a month;
     facts   publication date, sample, and the undecided share with the answers as given.
   Stored shares are otherwise left alone: the upstream table is Morgan's own later series, which can differ by a point (once,
   for the DLP in August 1963, two) from the figures printed at the time; each such difference is in the row's note.
   The report links reach the poll details through gen-data's CYC_REPORT_LINKS. Idempotent.
     node .build/imports/bootstrap-gallup-sun-herald-1958-73.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";

const apply = process.argv.includes("--apply");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const S = JSON.parse(readFileSync("data/sun-herald-gallup.json", "utf8"));
const r1 = (v) => Math.round(v * 10) / 10, LANES = ["alp", "lnp", "dem", "dlp", "oth"];
let changed = 0;

for (const w of S.polls) {
  const rows = D.cyclePolls[w.cycle], firm = w.firm || "Morgan";
  const at = (d) => rows.filter((r) => r.firm === firm && r.date === d);
  let p = at(w.date)[0] || (w.was ? at(w.was)[0] : null);
  if (!p) {
    if (!w.add) throw new Error(`${w.cycle} ${firm} ${w.was || w.date}: no such row`);
    p = { date: w.date, firm, lnp: w.printed.lnp, alp: w.printed.alp, grn: null, onp: null, dem: null, dlp: w.printed.dlp, oth: w.printed.oth, tpp_lnp: null, tpp_alp: null, tppEra: w.era };
    rows.push(p);
  }
  const before = JSON.stringify(p);
  p.date = w.date;
  if (w.start) p.dateStart = w.start;
  if (w.month) p.dateApprox = "month"; else delete p.dateApprox;
  if (w.swap) for (const k of ["alp", "lnp"]) p[k] = w.printed[k];
  if (w.published) p.published = w.published;
  if (w.sample) p.sample = w.sample;
  // the answers as given where the undecided were given to a party; the printed shares where they were left out
  const raw = w.undBasis === "decided" ? w.printed : w.undBasis === "raw" ? w.asked : null;
  if (raw) p.raw = { alp: raw.alp, lnp: raw.lnp, dlp: raw.dlp, oth: raw.oth };
  const und = w.asked?.und ?? w.und;
  if (und != null) { p.und = und; p.undBasis = w.undBasis; }
  if (w.url) p.url = w.url;
  p.sourceNote = w.note;
  // a poll printed only with its undecided in: its two-party figure is read from the shares with them taken out
  const sum = LANES.reduce((s, k) => s + (p[k] ?? 0), 0), inBase = p.undBasis === "raw" && p.raw.alp === p.alp && p.raw.lnp === p.lnp;
  if (w.add || w.swap) {
    p.tpp_alp = r1(impliedEraAlp2pp(FLOW_ERAS[p.tppEra], p) / (inBase ? sum / 100 : 1));
    p.tpp_lnp = r1(100 - p.tpp_alp);
  }
  if (JSON.stringify(p) !== before) { changed++; console.log(`${w.add ? "add " : w.swap ? "swap" : "edit"} ${w.cycle} ${w.was && w.was !== w.date ? w.was + " → " : ""}${w.date} ALP ${p.alp} L-CP ${p.lnp} DLP ${p.dlp} oth ${p.oth} 2PP ${p.tpp_alp}${p.sample ? " n " + p.sample : ""}`); }
}
for (const c of new Set(S.polls.map((w) => w.cycle))) D.cyclePolls[c].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
console.log(changed ? `${changed} rows` : "no changes");
if (apply && changed) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
