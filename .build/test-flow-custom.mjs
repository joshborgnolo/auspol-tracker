#!/usr/bin/env node
/* The reader's own preference flows (dawn/flow-custom.js, inlined into the
   front page at its FLOWCUSTOM slot): run in a vm against the built data.
   - with the site's flows nothing is recomputed: the series is the shipped
     one, to the last decimal;
   - each week's shipped covariance gives back the site's own sampling bands
     at the default flows, so the band under a reader's flows is the same
     calculation;
   - a hand-checked case on a small made-up week and poll;
   - the address round-trips and refuses what it cannot read;
   - the page carries the control, the panel and the inlined script. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(ROOT, ".build/dawn/flow-custom.js"), "utf8") +
  "\n;this.FC={fcDefaults,fcClean,fcWeek,fcPoll,fcSampling,fcFormat,fcParse,FC_ORDER};", ctx);
const { fcDefaults, fcClean, fcWeek, fcPoll, fcSampling, fcFormat, fcParse, FC_ORDER } = ctx.FC;
let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const near = (a, b, tol, m) => { assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} vs ${b}`); checks++; };

/* ---- the built data ---- */
const D = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/dawn-data.json"), "utf8"));
const DEF = fcDefaults(D.flows);
ok(Array.isArray(D.tpp.cov) && D.tpp.cov.length === D.tpp.imp.v.length, "a covariance for every two-party week");
ok(D.tpp.cov.every((c) => c.length === 15), "five parties' upper triangle each week");
eq(fcClean("lnp", { ...DEF.lnp }, DEF), null, "the site's own Coalition flows are not 'yours'");
eq(fcClean("on", { ...DEF.on }, DEF), null, "the site's own One Nation flows are not 'yours'");
for (let i = 1; i < D.weeks.length; i++) {
  const a = fcWeek(D, "lnp", null, i), b = fcWeek(D, "on", null, i);
  eq(a.v, D.tpp.imp.v[i - 1], `week ${i}: v Coalition is the shipped figure`);
  eq(a.ci, D.tpp.imp.ci[i - 1], `week ${i}: v Coalition band is the shipped band`);
  eq(b.v, D.tpp.on.v[i - 1], `week ${i}: v One Nation is the shipped figure`);
  eq(b.ci, Math.hypot(D.tpp.on.cs[i - 1], D.tpp.on.cf[i - 1]), `week ${i}: v One Nation band keeps the flow doubt`);
  /* the default flows passed in as if chosen: the line does not move, the band is sampling alone */
  eq(fcWeek(D, "lnp", { ...DEF.lnp }, i).v, D.tpp.imp.v[i - 1], `week ${i}: default flows move nothing`);
  eq(fcWeek(D, "on", { ...DEF.on }, i).v, D.tpp.on.v[i - 1], `week ${i}: default ON flows move nothing`);
  near(fcSampling(D, "lnp", DEF.lnp, i), D.tpp.imp.ci[i - 1], 0.011, `week ${i}: covariance gives back the Coalition sampling band`);
  near(fcSampling(D, "on", DEF.on, i), D.tpp.on.cs[i - 1], 0.011, `week ${i}: covariance gives back the One Nation sampling band`);
}
for (const p of D.polls) {
  eq(fcPoll(D, p, "lnp", null), p.i, "a poll's dot stands with the site's flows");
  eq(fcPoll(D, p, "on", null), p.io, "a poll's One Nation dot stands with the site's flows");
}

/* ---- a hand-checked week ---- */
const H = {
  parties: ["alp", "lnp", "grn", "onp", "oth"],
  flows: { lnp: { grn: 0.88, onp: 0.25, oth: 0.55 }, on: { lnp: 0.27, grn: 0.91, oth: 0.55 }, onBand: { lnp: 0.04, grn: 0.025, oth: 0.04 }, cnr: 0.072 },
  prim: { alp: { v: [0, 30] }, lnp: { v: [0, 30] }, grn: { v: [0, 12] }, onp: { v: [0, 15] }, oth: { v: [0, 13] } },
  /* 30 + .88·12 + .25·15 + .55·13 + .072 = 51.532; 30 + .27·30 + .91·12 + .55·13 = 56.17 */
  tpp: { imp: { v: [51.532], ci: [9] }, on: { v: [56.17], cs: [9], cf: [9] },
    /* variances alp 1, lnp .4, grn .5, onp .5, oth .5; no covariances */
    cov: [[1, 0, 0, 0, 0, 0.4, 0, 0, 0, 0.5, 0, 0, 0.5, 0, 0.5]] },
};
const half = { grn: 0.5, on: 0.5, oth: 0.5 };
/* 30 + .5·12 + .5·15 + .5·13 + .072 = 50.072 */
near(fcWeek(H, "lnp", half, 1).v, 50.072, 1e-9, "half of every bucket to Labor v Coalition");
/* var 1 + .25·.5·3 = 1.375 */
near(fcWeek(H, "lnp", half, 1).ci, 1.96 * Math.sqrt(1.375), 1e-9, "sampling band at those flows");
/* the Coalition from .27 to .40: + .13·30 = 3.9 */
near(fcWeek(H, "on", { lnp: 0.4, grn: 0.91, oth: 0.55 }, 1).v, 60.07, 1e-9, "Coalition voters warmer to Labor v One Nation");
/* var 1 + .16·.4 + .8281·.5 + .3025·.5 = 1.6293; One Nation's own share carries no weight */
near(fcWeek(H, "on", { lnp: 0.4, grn: 0.91, oth: 0.55 }, 1).ci, 1.96 * Math.sqrt(1.6293), 1e-9, "sampling band v One Nation");
/* a poll with undecided in it: 36/26/9/15/7 sums to 93, so its shares count at 100/93 */
const poll = { i: 54.9, io: 58.6, p: [36, 26, 9, 15, 7] };
near(fcPoll(H, poll, "on", { lnp: 0.4, grn: 0.91, oth: 0.55 }), 58.6 + 0.13 * 26 * 100 / 93, 1e-9, "a poll's dot moves by its own shares");
eq(fcPoll(H, { io: 50 }, "on", { lnp: 0.4, grn: 0.91, oth: 0.55 }), null, "a dot with no primaries on file is not guessed");

/* ---- the address ---- */
const mine = { lnp: { grn: 0.5, on: 0.333, oth: 0.6 }, on: null };
const s = fcFormat(mine);
eq(s, "lnp:50,33.3,60", "written in points, a tenth kept");
const back = fcParse(s, DEF);
eq(back.on, null, "a contest left alone stays the site's");
for (const k of FC_ORDER.lnp) near(back.lnp[k], { grn: 0.5, on: 0.333, oth: 0.6 }[k], 1e-12, `address round-trips ${k}`);
eq(fcFormat({ lnp: null, on: null }), "", "no flows of your own: no address");
eq(fcParse("lnp:101,20,20", DEF).lnp, null, "over 100 refused");
eq(fcParse("lnp:50,20", DEF).lnp, null, "a short list refused");
eq(fcParse("xyz:1,2,3|on:40,91,55", DEF).on.lnp, 0.4, "a bad part does not spoil a good one");
eq(fcParse(`lnp:${Math.round(DEF.lnp.grn * 1000) / 10},${Math.round(DEF.lnp.on * 1000) / 10},${Math.round(DEF.lnp.oth * 1000) / 10}`, DEF).lnp, null,
  "the site's flows, as an address writes them, are the site's");

/* ---- the page ---- */
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
ok(!html.includes("{{FLOWCUSTOM}}"), "the script is inlined");
ok(html.includes("function fcWeek("), "flow-custom.js is on the page");
ok(/<button type="button" class="flow-edit" id="flow-edit" aria-expanded="false" aria-controls="flow-pop" aria-haspopup="dialog">preference-flow assumptions<\/button>/.test(html), "the dek's words open the panel");
ok(/id="flow-pop" role="dialog" aria-labelledby="flow-pop-h" hidden/.test(html), "the panel is a labelled dialog, shut at first");
ok(html.includes('id="flow-mine" hidden>Using your assumptions · <button type="button" data-flow-reset>Reset</button>'), "'Using your assumptions · Reset' under the headline");
ok(html.includes('id="tpp-mine" hidden>Custom flows · <button type="button" data-flow-reset>Reset</button>'), "the chart says when its flows are custom");
ok(/\.fp-row input\[type=range\]\{[^}]*height:44px/.test(html) && /\.fp-x\{[^}]*width:44px;height:44px/.test(html), "44px targets in the panel");

console.log(`test-flow-custom: ${checks} checks passed`);
