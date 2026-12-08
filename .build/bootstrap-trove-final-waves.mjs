#!/usr/bin/env node
/* Recover exact-day Morgan Gallup final waves using the established era-based model.
   Records preserve the reported primaries, including DLP as a distinct field.
   A dated wave is not created from a month placeholder, and modelled 2PP is not treated as published 2PP. */
import { readFileSync } from "node:fs";
import { writeAtomic } from "./atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "./newtracker/flows.mjs";

const APPLY = process.argv.includes("--apply");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const log = [];
const set = (obj, k, v, where) => {
  if (obj[k] === v) return;
  log.push(`${where}.${k}: ${JSON.stringify(obj[k])} → ${JSON.stringify(v)}`);
  obj[k] = v;
};

const NEW = [
  { bucket: "1946", date: "1946-09-27", lnp: 44, alp: 54, oth: 2, tppEra: "1943" },
  { bucket: "1951", date: "1951-04-22", lnp: 52, alp: 47, oth: 1, tppEra: "1949" },
  { bucket: "1954", date: "1954-05-23", lnp: 46, alp: 48, oth: 1, tppEra: "1951" },
  { bucket: "1966", date: "1966-11-20", lnp: 52, alp: 37, dlp: 9, oth: 2, tppEra: "1963" },
  { bucket: "1969", date: "1969-10-18", lnp: 44, alp: 46, dlp: 7, oth: 3, tppEra: "1966" },
];

for (const n of NEW) {
  const rows = D.cyclePolls[n.bucket];
  if (!rows) throw new Error("no cyclePolls bucket " + n.bucket);
  const e = D.elections["e" + n.bucket];
  if (!e || n.date >= e.date) throw new Error(`${n.date} is not inside the term that closes ${e.date}`);
  let p = rows.find((r) => r.date === n.date && r.firm === "Morgan");
  if (!p) {
    p = { date: n.date, firm: "Morgan", lnp: null, alp: null, grn: null, onp: null, dem: null, dlp: null, oth: null, tpp_lnp: null, tpp_alp: null };
    const at = rows.findIndex((r) => r.firm === "Election");
    rows.splice(at < 0 ? rows.length : at, 0, p);
    log.push(`cyclePolls.${n.bucket}[${n.date}] inserted (pre-Election sentinel)`);
  }
  const w = "cyclePolls." + n.bucket + "[" + n.date + "]";
  set(p, "alp", n.alp, w);
  set(p, "lnp", n.lnp, w);
  set(p, "dlp", n.dlp ?? p.dlp, w);
  set(p, "oth", n.oth, w);
  set(p, "tppEra", n.tppEra, w);
  set(p, "tpp_alp", Math.round(impliedEraAlp2pp(FLOW_ERAS[n.tppEra], { ...p, alp: n.alp, oth: n.oth }) * 10) / 10, w);
  set(p, "tpp_lnp", Math.round((100 - p.tpp_alp) * 10) / 10, w);
  if (p.dateApprox) log.splice(0, 0, `WARN: ${w} carries dateApprox — real-week waves must not`);
}

const ADD = {
  "1946|Morgan": " The election-eve wave of 1946-09-27 (decided voters only) files from the hand-curated Trove corpus (data/trove-primary-vote.csv, Trove article 78267350), not the mirror; the publication week is real, so no dateApprox.",
  "1951|Morgan": " The weekend-before wave of 1951-04-22 files Gallup's allocated estimate (LCP 52, Lab 47, 1 independent; the raw 49/43 with 7 undecided stays in data/trove-primary-vote.csv), from the Trove corpus (Trove article 45695923); a real publication week, so no dateApprox.",
  "1954|Morgan": " The weekend-before wave of 1954-05-23 is contested seats only (114 of them; 5 uncommitted, so its primaries sum 95, not ~100), from the Trove corpus (Trove article 230779504); a real publication week, so no dateApprox.",
  "1966|Morgan": " The final national Morgan Gallup wave of 18–20 November 1966 comes from the 26 November Canberra Times (Trove article 106948605), contemporaneously reporting n=2,100, L-CP 52, ALP 37, DLP 9 and Others 2, with the ADA archive's collected period 18–20 November (doi:10.26193/1c8ptu) and Morgan's 1985 retrospective confirming those primary shares. The exact-day evidence replaces neither the month placeholder nor its vote lines; it supplies a distinct later national wave. The undecided share and treatment are unstated.",
  "1969|Morgan": " The final national Morgan Gallup wave of 18 October 1969 comes from the 25 October Canberra Times (Trove article 107899871), reporting ALP 46 and Government 44, and Australian United Press's full table in the Sunraysia Daily (Trove article 293607209), supplying DLP 7 and Others 3. Morgan's 1985 retrospective confirms those primary shares. The series summary gives at least 2,000 personal in-home interviews, not an exact wave n. The undecided share and treatment are unstated.",
};
for (const [k, s] of Object.entries(ADD)) {
  if (D.cyclePollBases[k] == null) throw new Error("no cyclePollBases note for " + k);
  set(D.cyclePollBases, k, D.cyclePollBases[k].includes(s.trim().slice(0, 40)) ? D.cyclePollBases[k] : D.cyclePollBases[k] + s, "cyclePollBases");
}

console.log(`bootstrap-trove-final-waves ${APPLY ? "APPLY" : "dry-run"}: ${log.length} change(s)`);
for (const l of log) console.log("  " + (l.length > 200 ? l.slice(0, 200) + "…" : l));
if (APPLY && log.length) {
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  console.log("wrote data/polls.json");
}
