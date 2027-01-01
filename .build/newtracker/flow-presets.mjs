/* flow-presets.mjs – the state elections a reader can try in the front page's
   preference-flow panel (dawn/template.html, #flow-presets), read from the
   estimates already in data/ so a re-run of the estimator carries through.

   A preset fills the panel's three boxes with one state's flows: shares of each
   bucket reaching Labor, to the tenth of a point the boxes and the address
   keep, so what a reader sees, what is calculated and what a shared link gives
   back are the same figures.

   v the Coalition: data/state-flows-est.csv (estimate-state-flows.py's model),
     over the seats whose count ended Labor v Coalition. err90 is blank where
     the seats are fewer than the model was ever tested on (SA 2026's 13); the
     panel says so.
   v One Nation: data/state-flows-backtest.json's contests. Only SA 2026 has
     one. Victoria 2026 is listed without flows and with the seats that did
     finish that way, so the panel can say why it is off.

   Not data/sa26-flows.json: that store is the map's, one district at a time.
   Its "oth" counts are written once for each such candidate in the district
   (write_sa), which leaves a district's share right and a sum over districts
   wrong: 53.1 v the Coalition, where each ballot counted once gives 55.4.
   "oth" in both files used here is independents and every other minor party,
   as in the site's Others. */
import fs from "node:fs";
import path from "node:path";

export const FLOW_PRESET_STATES = Object.freeze([
  { key: "sa26", jur: "sa", year: 2026, button: "SA 2026", state: "SA", adj: "South Australian", of: "South Australia’s 2026" },
  { key: "vic26", jur: "vic", year: 2026, button: "Victoria 2026", state: "Victoria", adj: "Victorian", of: "Victoria’s 2026" },
]);

const tenth = (share) => Math.round(share * 1000) / 1000;
/* the smallest and largest of the 90% errors, in whole points; null when any is untested */
const errSpan = (errs) => (errs.every((e) => e > 0) ? [Math.round(Math.min(...errs)), Math.round(Math.max(...errs))] : null);

export function flowPresets(root) {
  const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
  const [head, ...lines] = read("data/state-flows-est.csv").trim().split(/\r?\n/).map((l) => l.split(","));
  const est = lines.map((l) => Object.fromEntries(head.map((h, i) => [h, l[i]])));
  const contests = JSON.parse(read("data/state-flows-backtest.json")).contests || {};
  const out = { lnp: [], on: [] };
  for (const { key, jur, year, button, state, adj, of } of FLOW_PRESET_STATES) {
    const name = { key, button, state, adj, of };
    const row = (party) => {
      const r = est.find((x) => x.jurisdiction === jur && +x.year === year && x.party === party);
      if (!r || r.est_flow_to_alp === "") throw new Error(`flow-presets: no ${jur} ${year} ${party} flow in data/state-flows-est.csv`);
      return r;
    };
    const g = row("grn"), n = row("onp"), o = row("oth");
    out.lnp.push({ ...name, f: { grn: tenth(+g.est_flow_to_alp), on: tenth(+n.est_flow_to_alp), oth: tenth(+o.est_flow_to_alp) },
      seats: +g.n_classic, err: errSpan([+g.err90, +n.err90, +o.err90]) });
    const c = contests[`${jur}-${year}-alp-onp`];
    if (c) out.on.push({ ...name, f: { lnp: tenth(c.model.lib / 100), grn: tenth(c.model.grn / 100), oth: tenth(c.model.oth / 100) },
      seats: c.seats, err: errSpan([c.err90.lib, c.err90.grn, c.err90.oth]) });
    else out.on.push({ ...name, f: null, finals: labOnFinals(JSON.parse(read(`.build/map/${jur}${year % 100}/data-${jur}${year % 100}.json`))) });
  }
  return out;
}

/* the districts whose final two were Labor and One Nation, from the map's record of the count */
export const labOnFinals = (map) => map.divs
  .filter((d) => (d.tcp || []).map(([i]) => d.c[i][3]).sort().join() === "alp,onp").map((d) => d.n);
