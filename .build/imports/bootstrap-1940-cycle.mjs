#!/usr/bin/env node
/* Add the 1940–43 term's structural shell; .build/imports/assimilate-early-gallup.mjs
   files its sourced waves afterwards. Idempotent and insert-only for modern
   data: the only new election/cycle keys are e1940, 1940 and closing-1943.
   The run is a dry-run until --apply. */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";

export function bootstrap1940Cycle(D) {
  if (!D?.elections?.e1943) throw new Error("bootstrap-1940-cycle: the existing 1943 closing election is required");
  const log = [];
  const election = {
    date: "1940-09-21", lnp: 43.75, alp: 40.16, grn: 0, onp: 0, oth: 16.09,
    tpp_lnp: 49.7, tpp_alp: 50.3,
  };
  const sentinel = {
    firm: "Election", date: "1943-08-21",
    alp: D.elections.e1943.alp, lnp: D.elections.e1943.lnp,
    oth: +(100 - D.elections.e1943.alp - D.elections.e1943.lnp - D.elections.e1943.onp - D.elections.e1943.grn).toFixed(2),
    tpp_alp: D.elections.e1943.tpp_alp, tpp_lnp: D.elections.e1943.tpp_lnp,
  };
  if (!D.elections.e1940) { D.elections.e1940 = election; log.push("elections.e1940"); }
  D.elections = Object.fromEntries(Object.entries(D.elections).sort((a, b) => b[0].localeCompare(a[0])));
  D.cyclePollBases ||= {};
  D.cyclePolls ||= {};
  D.cycleApproval ||= {};
  if (!D.cyclePollBases["1943|Morgan"]) {
    D.cyclePollBases["1943|Morgan"] = "Morgan Gallup face-to-face waves, 1940–43; no published pollster 2PP. Implied LEF 2PP uses FLOW_ERAS[1940]. Primaries are results-table percentages (Psephos/Wikipedia); both election 2PP endpoints are Mackerras ESTIMATES, NOT an AEC national preferred-minor or TCP count (1940 50.3 ALP, 1943 58.2); two-party error is NOT the estimator's ±0.6 contemporaneous error budget, and the 1940 opening-era flow set reproduces 1943 +4.08 too high. No 2PP era backtest is a claim of measured preference flows pre-1987: FLOW_ERAS[1940] = {oth:.6302}, solved to 1940's estimate. Old dates carry either actual publication/report dates or dateApprox month; the 15th is only storage. May/June's Others combines minor parties and undecided; no split is invented. The raw 14 August wave is distinct from the true 20 August final, self-hosted under data/early-gallup/.";
    log.push("cyclePollBases.1943|Morgan");
  }
  if (!D.cyclePolls["1943"]) { D.cyclePolls["1943"] = [sentinel]; log.push("cyclePolls.1943 closing Election sentinel"); }
  for (const row of D.cyclePolls["1943"]) {
    if (row.firm === "Election" && row.ind === 0) {
      delete row.ind;
      log.push("cyclePolls.1943 removes an unsourced independent zero from the historical sentinel");
    }
  }
  D.cyclePolls = Object.fromEntries(Object.entries(D.cyclePolls).sort((a, b) => +b[0] - +a[0]));
  if (!D.cycleApproval["1940"]) { D.cycleApproval["1940"] = []; log.push("cycleApproval.1940 (empty; no all-elector job-rating series)"); }
  D.cycleApproval = Object.fromEntries(Object.entries(D.cycleApproval).sort((a, b) => +b[0] - +a[0]));
  return log;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const APPLY = process.argv.includes("--apply");
  const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
  const log = bootstrap1940Cycle(D);
  for (const item of log) console.log(item);
  console.log(`bootstrap-1940-cycle ${APPLY ? "apply" : "dry-run"}: ${log.length} changes`);
  if (APPLY && log.length) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
}
