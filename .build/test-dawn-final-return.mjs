#!/usr/bin/env node
/** A page's last panel eases back to its top when it is let go past it (no browser needed): the shared nav
 * script's return is run against a stub window, frame by frame. */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const tpl = fs.readFileSync(new URL("./dawn/template.html", import.meta.url), "utf8");
const a = tpl.indexOf("const finalBounce="), b = tpl.indexOf("addEventListener('scroll',()=>bounceFinal(false),{passive:true});");
assert.ok(a > 0 && b > a, "the last-panel return is in the shared nav script");
const code = tpl.slice(a, b + "addEventListener('scroll',()=>bounceFinal(false),{passive:true});".length);
let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };

function world({ top = 3000, slackPanel = true, coarse = true, reduce = false, max = 3200 } = {}) {
  const listeners = {}, frames = [], timers = [], calls = [];
  let now = 0;
  const snapEl = { display: slackPanel ? "block" : "none" };
  const last = { offsetTop: top };
  const root = { style: { scrollSnapType: "" }, scrollHeight: max + 800 };
  const ctx = {
    scrollY: top, innerHeight: 800, document: { documentElement: root },
    root, performance: { now: () => now },
    $: (s, r) => (s === "main>section.sec:last-child" ? last : s === ".snap" ? snapEl : null),
    getComputedStyle: (el) => ({ display: el.display }),
    matchMedia: (q) => ({ matches: /coarse/.test(q) ? coarse : /reduce/.test(q) ? reduce : false }),
    addEventListener: (t, f) => { (listeners[t] ||= []).push(f); },
    requestAnimationFrame: (f) => frames.push(f),
    setTimeout: (f, ms) => { timers.push({ f, at: now + ms }); return timers.length; },
    clearTimeout: (id) => { if (id) timers[id - 1] = null; },
    scrollTo: (o) => { calls.push({ ...o, snap: root.style.scrollSnapType }); ctx.scrollY = o.top; },
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  const fire = (t) => (listeners[t] || []).forEach((f) => f());
  const run = (ms) => { // advance the clock, running frames (16ms) and timers
    const end = now + ms;
    while (now < end) {
      now += 16;
      for (const [i, t] of timers.entries()) if (t && t.at <= now) { timers[i] = null; t.f(); }
      const due = frames.splice(0); due.forEach((f) => f(now));
    }
  };
  return { ctx, root, fire, run, calls };
}

// A swipe down on the last panel, let go past its top: the return starts at release and eases back.
{
  const w = world();
  w.fire("touchstart"); w.ctx.scrollY = 3090; w.fire("scroll");
  ok(w.calls.length === 0, "nothing moves while the finger is down");
  w.fire("touchend");
  ok(w.calls.length === 1 && w.calls[0].top === 3090 && w.root.style.scrollSnapType === "none", "release starts the return at once, with native snap set aside");
  w.run(700);
  const tops = w.calls.map((c) => c.top);
  ok(tops.at(-1) === 3000, "it lands on the panel's top");
  ok(tops.every((t, i) => !i || t <= tops[i - 1]) && tops.length > 10, "it eases back frame by frame, never overshooting down");
  const first = tops[0] - tops[1], late = tops.at(-3) - tops.at(-2);
  ok(first > late, "fast at first, slow into the top, like a snap");
  ok(w.calls.every((c) => c.behavior === "instant" && c.snap === "none"), "every frame is placed directly while snap is off");
  ok(w.root.style.scrollSnapType === "", "native snap comes back once it has landed");
}
// Wheel or trackpad, no release: the return waits for the scrolling to stop.
{
  const w = world();
  w.ctx.scrollY = 3050; w.fire("scroll"); w.run(48);
  w.ctx.scrollY = 3080; w.fire("scroll"); w.run(48);
  ok(w.calls.length === 0, "no return while the wheel is still turning");
  w.run(700);
  ok(w.calls.at(-1)?.top === 3000, "a stopped wheel eases back to the top");
}
// At rest on the panel's top, and a finger that comes back down mid-return.
{
  const w = world();
  w.fire("scroll"); w.fire("touchstart"); w.fire("touchend"); w.run(300);
  ok(w.calls.length === 0, "a panel already at its top is left alone");
  w.ctx.scrollY = 3150; w.fire("touchend"); w.run(80);
  const n = w.calls.length;
  w.fire("touchstart"); w.run(200);
  ok(w.calls.length <= n + 1 && w.root.style.scrollSnapType === "", "a new touch stops the return and gives snap back");
}
// A short screen, where the last panel is as tall as its content: only the very foot turns back.
{
  const w = world({ slackPanel: false });
  w.ctx.scrollY = 3100; w.fire("touchend"); w.run(300);
  ok(w.calls.length === 0, "reading down a tall last panel is not interrupted");
  w.ctx.scrollY = 3200; w.fire("touchend"); w.run(700);
  ok(w.calls.at(-1)?.top === 3000, "its foot still returns to the top");
}
// Reduced motion lands in one step; a mouse never triggers it.
{
  const w = world({ reduce: true });
  w.ctx.scrollY = 3090; w.fire("touchend");
  ok(w.calls.length === 1 && w.calls[0].top === 3000, "reduced motion returns in one step");
  const m = world({ coarse: false });
  m.ctx.scrollY = 3090; m.fire("scroll"); m.run(300);
  ok(m.calls.length === 0, "a fine pointer has no foot to return from");
}
console.log(`PASS: dawn last panel – ${checks} checks: release eases back to the top, wheel waits for the stop, a touch interrupts, short screens and reduced motion`);
