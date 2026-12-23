/* The tests behind what the demographics page says has changed or differs. Run after a build. */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const context = { window: {} };
vm.runInNewContext(fs.readFileSync(".build/newtracker/assets/9f09dca2-bd46-49a8-8ae1-51847608cf92.js", "utf8"), context);
const D = context.window.AUSPOL, T = D.demographics;
const tabs = [...T.tabs, D.demoIncome].filter(Boolean);
/* gen-data's tests: the change copy and the gap cards may only cite what
   passed Holm's correction, on the relative (log-ratio) change */
for (const [party, dt] of Object.entries(D.demoTrend)) {
  const live = dt.rows.filter((r) => Number.isFinite(r.p));
  assert.equal(dt.tested, live.length, `${party}: the family is every group with a test`);
  for (const r of live) {
    const p = r.pRaw, padj = r.padjRaw;
    assert(Number.isFinite(p) && Number.isFinite(padj), `${party}/${r.group}: the tests keep the unrounded probabilities`);
    assert(padj >= p * 0.999 && padj <= 1, `${party}/${r.group}: Holm never lowers a p`);
    assert.equal(r.sig, padj < 0.05, `${party}/${r.group}: significant means Holm-adjusted p under 0.05`);
    assert.equal(r.sigAlone, p < 0.05);
    if (r.sig) assert(r.lrLo > 0 || r.lrHi < 0, `${party}/${r.group}: a significant change's interval excludes no change`);
  }
  const ranked = live.slice().sort((x, y) => x.pRaw - y.pRaw);
  ranked.forEach((r, i) => { if (i) assert(r.padj >= ranked[i - 1].padj * 0.999, `${party}: Holm keeps rank order`); });
  for (const m of dt.moves) {
    assert(m.sig && !(m.check && m.check.conflict), `${party}/${m.group}: a move is significant and not withheld`);
    assert.equal(Math.sign(m.lr), m.dir, `${party}/${m.group}: the direction is the relative change's`);
    assert(Math.abs(Math.log(m.r1 / m.r0) - m.lr) < 0.02, `${party}/${m.group}: the quoted ratios carry the tested change`);
  }
}
const NEST = { SA: "Non-NSW/Vic/Qld", WA: "Non-NSW/Vic/Qld", "ACT/NT/Tas": "Non-NSW/Vic/Qld" };
for (const tab of tabs) for (const st of tab.sets) {
  const g = D.demoGaps[st.id];
  assert(g, `${st.id}: the gap test ran`);
  const labels = st.groups.map((x) => x.label);
  const pairs = labels.flatMap((a, i) => labels.slice(i + 1).filter((b) => NEST[a] !== b && NEST[b] !== a)).length;
  assert.equal(g.tested, pairs * T.order.length, `${st.id}: every pair (never a state against its own bucket) times every party`);
  for (const r of g.pass) {
    assert(labels.includes(r.a) && labels.includes(r.b) && labels.indexOf(r.a) < labels.indexOf(r.b), `${st.id}: a pass is stored once, in the set's order`);
    assert(r.padj < 0.05 && (r.lo > 0 || r.hi < 0), `${st.id}/${r.a}/${r.b}/${r.party}: passes Holm and its interval excludes no change`);
    assert(Math.abs(Math.log(r.r1 / r.r0) - r.lr) < 0.03, `${st.id}/${r.a}/${r.b}/${r.party}: the ratios carry the tested change`);
  }
}
const sets = tabs.reduce((n, tab) => n + tab.sets.length, 0);
assert(sets >= 10, "age, generation, gender, education, states, location, housing, language, work and income are covered");
console.log(`PASS: demographic gaps, ${sets} sets: Holm's correction, the moves quoted and the pairs offered`);
