/* Pins .build/newtracker/assets/pv-agg.js, the Primary tab's client-side
   pollster-subset recompute: with every house ticked its months and headline
   must reproduce the build's own D.aggPrimary and D.latest.primary (small
   tolerance - the client re-runs the estimator on the rounded emitted rows),
   a subset's months may only be months its houses polled in, and an empty
   poll set is the panel's dry state (no headline, no months), never a throw.
   Run after a build: node .build/test-pv-recompute.mjs */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { steady } from "./steady-json.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const A = (f) => path.join(ROOT, ".build", ["engine.js", "menu-lines.js"].includes(f) ? "shared" : "newtracker/assets", f);
const KEYS = ["alp", "lnp", "grn", "onp", "oth"];
const fresh = (mutate, data = A("9f09dca2-bd46-49a8-8ae1-51847608cf92.js")) => {
  const win = {};
  const ctx = vm.createContext({ window: win, React: {}, console });
  win.window = win;
  vm.runInContext(fs.readFileSync(data, "utf8"), ctx);
  vm.runInContext(fs.readFileSync(A("engine.js"), "utf8"), ctx);
  if (mutate) mutate(win.AP.D, win);
  vm.runInContext(fs.readFileSync(A("pm-engine.js"), "utf8"), ctx);
  vm.runInContext(fs.readFileSync(A("pv-agg.js"), "utf8"), ctx);
  return win.AP;
};

/* ---- the payload the panel gates the menu on */
{
  const AP = fresh();
  const { aggSpec, pvHouses } = AP.D;
  assert.ok(aggSpec && typeof aggSpec === "object", "aggSpec emitted");
  for (const k of ["window", "half", "taper", "deff", "sampleCap", "heWindow", "heHalf", "shrinkK"])
    assert.ok(Number.isFinite(aggSpec[k]), "aggSpec." + k + " is a number");
  assert.ok(Array.isArray(pvHouses) && pvHouses.length >= 5, "pvHouses names the aggregating houses");
  for (const h of pvHouses)
    assert.ok(AP.D.individualPolls.some((q) => q.pollster === h && !q.noAgg), h + " has aggregating rows");
  assert.equal(typeof AP.pvAgg, "function", "pv-agg.js installs window.AP.pvAgg");
}

/* ---- the browser's copy of the model is current with primary-model.mjs */
{
  const { makeEngineSource } = await import("./newtracker/pm-engine-src.mjs");
  assert.equal(fs.readFileSync(A("pm-engine.js"), "utf8"), makeEngineSource(), "assets/pm-engine.js is regenerated from primary-model.mjs (run the build)");
}

/* ---- federal (the model): every house ticked is the build's own figures,
   exactly; the browser's re-run on every house lands within a few tenths
   of them (it runs the settings' mode, the build summarises draws over
   them) */
{
  const AP = fresh();
  if (AP.D.primModel) {
    const exact = AP.pvAgg(AP.D.pvHouses), serverMonths = AP.D.aggPrimary.slice(1);
    assert.equal(JSON.stringify(exact.months), JSON.stringify(serverMonths), "every house: the build's months");
    for (const k of KEYS) assert.equal(exact.now[k], AP.D.latest.primary[k], "every house: the build's " + k);
    const prev = exact.nowAt(AP.D.primModel.t1 * 86400000 - 30 * 86400000);
    assert.deepEqual(prev, AP.D.primModel.prev, "a month ago: the build's");
    const eng = AP.pvAgg(AP.D.pvHouses, { engine: true });
    assert.equal(eng.months.length, serverMonths.length, "the re-run draws every month");
    for (let i = 0; i < serverMonths.length; i++) {
      for (const k of KEYS) assert.ok(Math.abs(eng.months[i][k] - serverMonths[i][k]) <= 0.4, `re-run ${serverMonths[i].ym} ${k}: ${eng.months[i][k]} ≈ ${serverMonths[i][k]}`);
      for (const k of KEYS) assert.ok(Math.abs(eng.months[i].ci[k] - serverMonths[i].ci[k]) <= 0.6, `re-run ${serverMonths[i].ym} ${k} ci: ${eng.months[i].ci[k]} ≈ ${serverMonths[i].ci[k]}`);
    }
    for (const k of KEYS) assert.ok(Math.abs(eng.now[k] - AP.D.latest.primary[k]) <= 0.4, `re-run now ${k}`);
    assert.ok(Math.abs(KEYS.reduce((s, k) => s + eng.now[k], 0) - 100) <= 0.3, "the model's shares add to 100");
  }
}

/* ---- /vic/ (on the model since 2026-11-23): the same parity, with the
   state build's two rules – no One Nation line before a poll printed it
   apart (others carries it there), and a line through months with no poll */
{
  const AP = fresh(null, path.join(ROOT, ".build", "vic", "out", "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"));
  const M = AP.D.primModel;
  assert.ok(M && M.carry === true && Number.isFinite(M.onFirst), "the Victorian build ships the model, its One Nation day and the carry rule");
  const serverMonths = AP.D.aggPrimary.slice(1);
  assert.equal(JSON.stringify(AP.pvAgg(AP.D.pvHouses).months), JSON.stringify(serverMonths), "vic every house: the build's months");
  const eng = AP.pvAgg(AP.D.pvHouses, { engine: true });
  assert.equal(eng.months.length, serverMonths.length, "vic re-run draws every month, empty ones included");
  for (let i = 0; i < serverMonths.length; i++) for (const k of KEYS) {
    const a = eng.months[i], b = serverMonths[i];
    if (b[k] == null) { assert.equal(a[k], null, `vic re-run ${b.ym} ${k}: no line, as the build`); continue; }
    // Exact one-decimal boundaries need a floating-point epsilon, not a wider tolerance.
    assert.ok(Math.abs(a[k] - b[k]) <= 0.4 + 1e-9, `vic re-run ${b.ym} ${k}: ${a[k]} ≈ ${b[k]}`);
    assert.ok(Math.abs(a.ci[k] - b.ci[k]) <= 0.6 + 1e-9, `vic re-run ${b.ym} ${k} ci: ${a.ci[k]} ≈ ${b.ci[k]}`);
  }
  const counts = new Map();
  for (const q of AP.D.individualPolls) if (!q.noAgg) counts.set(q.pollster, (counts.get(q.pollster) || 0) + 1);
  const [busy] = [...counts.entries()].sort((x, y) => y[1] - x[1])[0];
  const sub = AP.pvAgg([busy]), first = AP.D.individualPolls.filter((q) => q.pollster === busy && !q.noAgg).map((q) => q.ym).sort()[0];
  assert.equal(sub.months[0].ym, first, "a vic subset's line starts at its first poll");
  assert.equal(sub.months.length, serverMonths.filter((m) => m.ym >= first).length, "and carries through every month after");
  const onYm = new Date(M.onFirst * 86400000).toISOString().slice(0, 7);
  assert.ok(sub.months.filter((m) => m.ym < onYm).every((m) => m.onp == null && m.ci.onp == null && m.oth > 14), "no One Nation line in a subset before its first separate reading");
}

/* ---- all houses ticked: the client recompute reproduces the build's own figures */
{
  const AP = fresh();
  const all = AP.pvAgg(AP.D.pvHouses);
  const serverMonths = AP.D.aggPrimary.slice(1); // [0] is the election row, which the client layer never carries
  assert.equal(all.months.length, serverMonths.length, "every month the server aggregates, the subset layer does");
  for (let i = 0; i < serverMonths.length; i++) {
    const a = all.months[i], b = serverMonths[i];
    assert.equal(a.ym, b.ym, "month " + i + " aligns");
    for (const k of KEYS) assert.ok(Math.abs(a[k] - b[k]) <= 0.2, `${a.ym} ${k}: ${a[k]} ≈ ${b[k]}`);
    for (const k of KEYS) assert.ok(Math.abs((a.ci[k] || 0) - (b.ci[k] || 0)) <= 0.35, `${a.ym} ${k} ci ≈`);
  }
  assert.ok(all.now, "a full-house headline exists");
  for (const k of KEYS) assert.ok(Math.abs(all.now[k] - AP.D.latest.primary[k]) <= 0.2, `now ${k}: ${all.now[k]} ≈ ${AP.D.latest.primary[k]}`);
  assert.ok(Math.abs(KEYS.reduce((s, k) => s + all.now[k], 0) - 100) <= 1.5, "the headline still sums to 100");
}

/* ---- a subset only aggregates its own houses' months */
{
  const AP = fresh();
  const counts = new Map();
  for (const q of AP.D.individualPolls) if (!q.noAgg) counts.set(q.pollster, (counts.get(q.pollster) || 0) + 1);
  const [busy] = [...counts.entries()].sort((x, y) => y[1] - x[1])[0];
  const sub = AP.pvAgg([busy]);
  const houseYms = new Set(AP.D.individualPolls.filter((q) => q.pollster === busy && !q.noAgg).map((q) => q.ym));
  assert.ok(sub.months.length > 0, "a frequent house yields months");
  for (const m of sub.months) {
    assert.ok(houseYms.has(m.ym), m.ym + " is a month " + busy + " actually polled in");
    for (const k of KEYS) assert.ok(Number.isFinite(m[k]) && m[k] >= 0 && m[k] <= 100, `${m.ym} ${k} is a sane figure`);
  }
  assert.ok(sub.months.length <= houseYms.size, "no invented months either");
  assert.equal(sub.refNow, AP.pvAgg(AP.D.pvHouses).refNow, "refNow tracks the whole emitted set, not the subset");
}

/* ---- the dry state: nothing in the set -> no headline, no months, no throw */
{
  const AP = fresh((D) => { D.individualPolls = []; });
  const out = AP.pvAgg(AP.D.pvHouses);
  assert.equal(out.now, null, "no polls, no headline (the panel renders headers without figures)");
  assert.equal(out.months.length, 0, "no polls, no months");
}

/* ---- the More menu's flow editor (flowAgg / setFlows): at the site's own
   table it reproduces every implied figure the build emitted, exactly; a
   reader's table moves them as the arithmetic says; a reset puts back
   precisely what was built */
{
  const AP = fresh();
  const D = AP.D, J = steady;   // the build files figures at nine significant digits
  const o = AP.flowAgg(D.flowTables);
  assert.equal(J(o.synth2pp), J(D.synth2pp), "synth2pp (§1b) reproduced");
  assert.equal(J(o.synthLatest), J(D.synthLatest), "synthLatest (§7b) reproduced");
  assert.equal(J(o.flowSens), J(D.flowSens), "flowSens (§1c) reproduced");
  assert.equal(J(o.synthOn), J(D.synthOn), "synthOn (§1d) reproduced");
  assert.equal(J(o.onImp), J(D.latest.onImp), "latest.onImp (§7f) reproduced");
  assert.equal(J(o.rivalWalk), J(D.rivalWalk), "rivalWalk (§8) reproduced");
  assert.equal(o.rivalLead, D.latest.rivalLead, "rivalLead reproduced");
  let polls = 0;
  for (const q of [...D.individualPolls, ...(D.pollsterTable || [])]) {
    const r = o.pollImp(q);
    if (!r) continue;
    polls++;
    assert.equal(r.alpImp, q.alpImp, q.pollster + " " + q.released + " alpImp");
    if (q.alpOnImp != null) assert.equal(r.alpOnImp, q.alpOnImp, q.pollster + " " + q.released + " alpOnImp");
  }
  assert.ok(polls > 100, "every poll's implied pair re-read (" + polls + ")");
  /* All polls' yardsticks (§3c yd, yardLine) and pulls (§3b eff) on the
     two implied series - every entry the build emitted, the Latest table's
     rows read through their archive twins */
  assert.equal(J(o.yardLine.imp), J(D.yardLine.imp), "yardLine.imp reproduced");
  assert.equal(J(o.yardLine.onimp), J(D.yardLine.onimp), "yardLine.onimp reproduced");
  let yards = 0;
  for (const q of [...D.individualPolls, ...(D.pollsterTable || [])]) {
    const y = o.pollYard(q);
    for (const k of ["imp", "onimp"]) {
      if (q.yd && q.yd[k]) { yards++; assert.equal(J(y.yd[k]), J(q.yd[k]), `${q.pollster} ${q.released} yd.${k}`); }
      if (q.eff && q.eff[k]) { yards++; assert.equal(J(y.eff[k]), J(q.eff[k]), `${q.pollster} ${q.released} eff.${k}`); }
    }
  }
  assert.ok(yards > 300, "yardsticks and pulls checked (" + yards + ")");
  /* Pollster leans on the implied series: the monthly walk and the snapshot */
  assert.equal(J(o.houseLean.imp), J(D.houseLean.imp), "houseLean.imp reproduced");
  assert.equal(J(o.houseLean.onimp), J(D.houseLean.onimp), "houseLean.onimp reproduced");
  assert.equal(J(o.houseEffects.synth), J(D.houseEffects.synth), "houseEffects.synth reproduced");
  assert.equal(J(o.houseEffects.synthOn), J(D.houseEffects.synthOn), "houseEffects.synthOn reproduced");

  /* Greens 10 points lower: the Labor v Coalition level falls by about a
     tenth of the Greens primary; the One Nation contest's table is untouched */
  const before = { s: D.synthLatest, on: D.latest.onImp, ft: D.flowTables };
  assert.equal(AP.setFlows({ lnp: { grn: D.flowTables.lnp.grn - 0.1 } }), true, "setFlows runs");
  const drop = before.s.alp - D.synthLatest.alp, g = D.latest.primary.grn / 10;
  assert.ok(Math.abs(drop - g) < 0.4, `Greens -10: ${drop.toFixed(2)} pts down v ~${g.toFixed(2)}`);
  assert.equal(J(D.latest.onImp), J(before.on), "the other table's figures stand");
  assert.ok(AP.flowsUser && D.flowTables !== before.ft, "the reader's table is in the data");
  assert.equal(AP.flowsSite(), before.ft, "the site's table is kept aside");
  AP.setFlows(null);
  assert.equal(AP.flowsUser, null, "reset");
  assert.equal(D.synthLatest, before.s, "reset restores the built object itself");
  assert.equal(D.flowTables, before.ft);
  const q0 = D.individualPolls.find((q) => q.yd && q.yd.imp && q.eff && q.eff.imp);
  const k0 = { yd: q0.yd, eff: q0.eff, line: D.yardLine };
  AP.setFlows({ onp: { lnp: 0.5 } });
  assert.notEqual(J(q0.yd.onimp), J(k0.yd.onimp), "a reader's One Nation table moves the poll's yardstick on it");
  assert.equal(J(q0.yd.imp), J(k0.yd.imp), "and leaves the classic one");
  AP.setFlows(null);
  assert.ok(q0.yd === k0.yd && q0.eff === k0.eff && D.yardLine === k0.line, "reset hands back the built yardsticks");
  /* typing the site's own cell back is the site's table, not a custom one */
  AP.setFlows({ lnp: { grn: before.ft.lnp.grn } });
  assert.equal(AP.flowsUser, null, "a table equal to the site's is no table of the reader's");
}

console.log("PASS: pv recompute – all-house parity with the build's estimator, subset month scoping, the dry state, the flow editor's exact parity");
