import assert from "node:assert/strict";
import { altAON, altLON, monthlyAdj, monthWithSe } from "./data-step/averages.mjs";

for (const series of [altAON, altLON]) {
  const plain = monthlyAdj(series.rows, series.he), measured = monthlyAdj(series.rows, series.he, true);
  assert.ok(plain.length > 0);
  for (const [i, d] of plain.entries()) {
    const r = monthWithSe(series.rows, series.he, d.ym);
    assert.deepEqual(measured[i], { ...d, se: r.se });
    assert.equal("se" in d, false, "the default monthly row shape is unchanged");
    assert.equal(d.v, r.v);
    assert.equal(d.k, r.n);
  }
}
console.log("PASS: monthlyAdj preserves its default output and can retain the estimator's standard error");
