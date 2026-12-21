#!/usr/bin/env node
/** A swipe down on a page's last panel brings it back. On a touch screen the page does that itself (.pulls): Safari's
 * own bounce stuttered the first time after each arrival. Where the pull does not run (short screens, a panel with
 * more in it than fits, no script) the panel is the end of the page, without the strip below (--ext) that the others
 * scroll through, and Safari's bounce brings it back. Nothing scripts the page's scroll. Checks the template, the
 * pull's script against a stand-in panel, and every built page with snapping panels (no browser). */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RULE = "main>section.sec:last-child{--ext:0px}";
let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };
const tpl = fs.readFileSync(path.join(ROOT, ".build/dawn/template.html"), "utf8");
ok(tpl.includes(RULE), "the template ends the page at the last panel");
ok(/\.sec\{[^}]*height:calc\(100lvh \+ var\(--ext\)\)/.test(tpl), "panels take their height from --ext, so the last panel is one screen tall");
ok(/\.sec\{[^}]*padding:[^}]*var\(--ext\)\)/.test(tpl), "the strip is padding below the content, so the last panel's content box matches the others'");
// The bounce rests where the page ends, so the page ends exactly at the panel's top in both toolbar states: the
// panel is the live screen tall, and its foot padding takes the toolbar's current share so its content box is
// the others' (svh based). The 2PP key's extra rows come out of that padding, not as extra height.
const DVH = tpl.match(/@supports \(height:100dvh\)\{@media \(min-height:601px\)\{([\s\S]*?)\}\}/)?.[1] || "";
ok(/main>section\.sec:last-child\{height:100dvh;min-height:100dvh;padding-bottom:calc\(12px \+ env\(safe-area-inset-bottom\) \+ 100dvh - 100svh - var\(--more,0px\)\)\}/.test(DVH), "the last panel is the live screen tall, its foot padding taking the toolbar's share");
ok(/--more:25\.5px;height:100dvh/.test(DVH) && /--more:57px;height:100dvh/.test(DVH), "the 2PP panel's expanded key takes its rows from the padding, not from extra height");
// content box: others lvh - (12 + safe + (lvh - svh)) = svh - 12 - safe; last dvh - (12 + safe + dvh - svh - more) = svh - 12 - safe + more
for (const [lvh, svh, dvh] of [[844, 760, 760], [844, 760, 844], [844, 760, 802]]) {
  const other = lvh - (12 + (lvh - svh)), last = dvh - (12 + dvh - svh);
  ok(other === last, `content box matches the other panels at a ${dvh}px screen`);
}
// The last panel follows the toolbar, so the body's height moves as Safari's toolbar shows and hides. The sky
// copy's slide restarts only when the content grows: its measure leaves out the last panel's foot padding, which
// takes up the toolbar's movement, or the bar's colour flickers each time the toolbar moves between panels.
const RESTART = tpl.match(/\{let tall=0;[\s\S]*?\.observe\(document\.body\)\}/)?.[0] || "";
ok(/lastSec=\$\('main>section\.sec:last-child'\)/.test(RESTART) && /paddingBottom/.test(RESTART) && /offsetHeight-lastSec\.clientHeight/.test(RESTART), "the slide's restart measure leaves out the last panel's toolbar-driven padding");
ok(!/const h=document\.body\.offsetHeight;if\(h===tall\)/.test(RESTART), "the slide no longer restarts on the body's raw height");
// with height dvh and foot padding 12 + (dvh - svh), the measure (body - padding) is the same in every toolbar state
for (const dvh of [760, 802, 844]) {
  const top = 5000, svh = 760, pad = 12 + dvh - svh, body = top + dvh;
  ok(body - pad === top + svh - 12, `the measure holds still at a ${dvh}px screen`);
}
// On a touch screen the page carries on past the last panel, so Safari never meets the page's end there (it brings its
// toolbar back at the end and drops its bounce), and the pull is the page's own. The content box stays the others'.
const PULLS = tpl.match(/@media \(pointer:coarse\) and \(min-height:601px\)\{\n([\s\S]*?)\n\}/)?.[1] || "";
ok(/\.pulls main>section\.sec:last-child\{--ext:120px;height:calc\(100lvh \+ var\(--ext\)\);min-height:calc\(100lvh \+ var\(--ext\)\)/.test(PULLS), "with its own pull, the last panel is as tall as the others");
ok(/\.pulls main::after\{[^}]*height:100lvh\}/.test(PULLS), "and the page carries on a screen past it");
ok(!/dvh/.test(PULLS), "nothing in that layout follows the toolbar");
for (const [lvh, svh] of [[754, 714], [844, 760]]) for (const more of [0, 25.5, 57]) {
  const box = lvh + 120 - (Math.max(0, 12 - more) + (lvh - svh) + 120), shown = svh - Math.max(0, 12 - more);
  ok(box === shown, `the content box is the bounce layout's with the toolbar showing (${svh}px screen, key ${more}px)`);
}
/* the pull itself, run against a stand-in panel: a flick up lifts it and springs back; any other touch is left alone */
const PULL = tpl.match(/\{\n  const last=\$\('main>section\.sec:last-child'\),body=last[\s\S]*?\n\}\n(?=\/\* \?debug=scroll)/)?.[0] || "";
ok(PULL, "the pull's script is in the template");
{
  const on = {}, runs = [], cls = new Set(), body = { scrollHeight: 646, clientHeight: 646, children: [], style: { translate: "" } };
  body.animate = (frames, o) => { const r = { frames, o, state: "running", play() { r.state = "running"; }, pause() { r.state = "paused"; }, cancel() { r.state = "gone"; }, }; r.finished = new Promise((end) => (r.end = end)); runs.push(r); return r; };
  const last = { offsetTop: 2622, offsetHeight: 874, contains: (e) => e === target, addEventListener: (k, f) => (on[k] = on[k] || []).push(f), querySelector: () => body };
  const root = { style: {}, classList: { contains: (c) => cls.has(c), toggle: (c, v) => (v ? cls.add(c) : cls.delete(c), v) } };
  ok(/CSS\.supports\('-webkit-touch-callout','none'\)/.test(PULL), "only Safari on a phone or tablet, which has the fault, takes it");
  const win = { CSS: { supports: () => true } }, sent = [], page = {}, asked = [];
  const waits = [];
  let scrolled = 2622, clock = 0;
  // the page's scroll position moves during the test, so the script reads it through a getter
  const scope = { get scrollY() { return scrolled; }, performance: { now: () => clock }, setTimeout: (f, ms) => waits.push({ f, ms }), clearTimeout() {}, scrollTo: (o) => asked.push(o), addEventListener: (k, f) => (page[k] = page[k] || []).push(f) };
  new Function("scope", "$", "matchMedia", "window", "CSS", "getComputedStyle", "ResizeObserver", "root", "innerHeight", "menuOpen", "PointerEvent", `with(scope){${PULL}}`)(
    scope, (q) => (q === "main>section.sec:last-child" ? last : body), () => ({ matches: true, addEventListener() {} }), win, win.CSS,
    (el) => (el === body ? { translate: body.style.translate || "none" } : { minHeight: "874px", overflowY: "visible" }), class { observe() {} }, root, 754, false, class { constructor(k) { this.type = k; } });
  ok(cls.has("pulls"), "a panel that fits the screen takes the pull");
  const target = { parentElement: last, scrollHeight: 10, clientHeight: 10, dispatchEvent: (e) => sent.push(e.type) };
  const lifted = (raw) => 754 * (1 - 1 / (raw * .55 / 754 + 1)), drag = (x) => x / (.55 * (1 - x / 754));
  const fire = (k, t, y, x = 300, more = {}) => { let held = false; const e = { timeStamp: t, target, cancelable: true, touches: k === "touchend" ? [] : [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }], preventDefault: () => (held = true), ...more }; [...(page[k] || []), ...on[k]].forEach((f) => f(e)); return held; };
  const scrollBy = (y) => { scrolled = y; page.scroll.forEach((f) => f()); };
  fire("touchstart", 0, 640);
  const held = [[16, 632], [32, 616], [48, 596], [64, 570]].map(([t, y]) => fire("touchmove", t, y));
  ok(held.every(Boolean), "a flick up the screen is held from Safari from its first move");
  ok(sent.join() === "pointercancel", "a chart under the finger hears the scroll's cancel, once");
  const lift = -parseFloat(body.style.translate.split(" ")[1]);
  ok(lift > 30 && lift < 40, `the drag gives way as Safari's does (${lift.toFixed(1)}px for 70px)`);
  fire("touchend", 70);
  const y = runs[0].frames.map((f) => -parseFloat(f.translate.split(" ")[1])), top = y.indexOf(Math.max(...y));
  ok(Math.abs(y[0] - lift) < .1 && y.at(-1) === 0, "the return starts where the finger left it and ends at rest");
  ok(y.slice(top).every((v, i, a) => !i || v <= a[i - 1]), "it turns once and never reverses");
  ok(runs[0].o.duration > 450 && runs[0].o.duration < 800, `it takes about as long as Safari's (${Math.round(runs[0].o.duration)}ms)`);
  ok(body.style.translate === "", "nothing is left on the panel");
  fire("touchstart", 200, 600); ok(runs[0].state === "paused", "a finger stops the return");
  ok(!fire("touchmove", 216, 620) && runs[0].state === "running", "a swipe the other way is Safari's, and the return carries on");
  fire("touchend", 230);
  fire("touchstart", 1000, 600); ok(!fire("touchmove", 1016, 596, 330), "a sideways drag is the chart's"); fire("touchend", 1030);
  // a first move too short to tell its direction is kept from Safari, and the next one decides
  fire("touchstart", 1100, 600); ok(fire("touchmove", 1108, 597, 305) && !body.style.translate, "a short slanted first move is held, and lifts nothing"); ok(!fire("touchmove", 1116, 594, 330), "it is the chart's if it goes on sideways"); fire("touchend", 1130);
  fire("touchstart", 2000, 600); ok(!fire("touchmove", 2016, 580, 300, { cancelable: false }), "a swipe Safari has already taken is left with it"); fire("touchend", 2030);
  ok(runs.length === 1, "none of those moved the panel");
  fire("touchstart", 2100, 600); fire("touchmove", 2108, 597, 305); ok(fire("touchmove", 2116, 570, 306) && body.style.translate, "and a pull if it goes on up"); fire("touchend", 2130); ok(runs.length === 2, "which springs back like any other");
  // Safari tells the page nothing of a finger that comes down as a panel glides in, so the last pixels are the page's own
  // smooth scroll, with the panel moved by the difference: once per arrival, and never under a finger or on the way up
  runs[1].end(); await null; await null;
  for (const y of [1748, 2300, 2597, 2608]) scrollBy(y);
  ok(!asked.length, "the glide in is Safari's until its last pixels");
  scrollBy(2611);
  ok(asked.length === 1 && asked[0].top === 2622 && asked[0].behavior === "smooth" && root.style.scrollSnapType === "none", "then the page asks for the rest, with snapping off");
  const by = runs.at(-1).frames.map((f) => parseFloat(f.translate.split(" ")[1]));
  ok(by[0] === 0 && by.at(-1) === 0 && !body.style.translate && Math.abs(runs.at(-1).o.duration - (by.length - 1) / 60 * 1000) < .01, "the panel starts and ends in its place, a step a frame");
  // Safari's smooth scroll: 18 frames, slow at both ends. It starts up to 2.5 frames late, with what its glide has left by then
  const drift = (f) => 15.7 * Math.exp(-f / 5.5) + 7.8 * Math.exp(-f / 25);
  for (const late of [0, .5, 1, 1.5, 2, 2.5]) {
    let f0 = 0; while (drift(f0) > 11 * .95) f0 += .01;
    const rest = drift(f0 + late), seen = by.map((b, k) => b + (k < late ? drift(f0 + k) : k - late < 18 ? rest * (1 + Math.cos(Math.PI * (k - late) / 18)) / 2 : 0));
    const off = seen.slice(1).map((v, k) => Math.abs(seen[k] - v - (drift(f0 + k) - drift(f0 + k + 1))));
    ok(seen.every((v, k) => !k || v <= seen[k - 1] + .06) && Math.max(...off) < 1.2, `what is seen keeps to Safari's glide when it starts ${late} frames late (worst step ${Math.max(...off).toFixed(2)}px out)`);
  }
  for (const y of [2614, 2618]) scrollBy(y);
  ok(asked.length === 1 && root.style.scrollSnapType === "none", "word of the scroll on its way starts nothing");
  scrollBy(2622); ok(root.style.scrollSnapType === "", "and snapping is back as soon as the page is in its place");
  // a finger that comes down meanwhile takes the panel from where it is
  root.style.scrollSnapType = "none"; scrolled = 2619; body.style.translate = "0px 2px"; fire("touchstart", 3000, 640);
  ok(runs.at(-1).state === "paused" && fire("touchmove", 3016, 638) && runs.at(-1).state === "gone", "a finger stops the glide, and has its pull");
  ok(asked.length === 2 && asked[1].behavior === "instant" && root.style.scrollSnapType === "", "the page is put right, with snapping back on");
  ok(body.style.translate === "0px 3.00px", `and the panel goes on from where it was seen (${body.style.translate})`);
  scrolled = 2622; fire("touchmove", 3032, 600); ok(-parseFloat(body.style.translate.split(" ")[1]) > 10, "then it lifts as usual");
  fire("touchend", 3040); ok(runs.at(-1).frames.at(-1).translate === "0px 0.00px", "and it springs back to its place");
  runs.at(-1).end(); await null; await null; clock += 1000;
  for (const y of [2618, 2612, 2500]) scrollBy(y);
  ok(asked.length === 2, "leaving the panel starts nothing");
  page.touchstart.forEach((f) => f({ touches: [{}], target })); scrollBy(2612); page.touchend.forEach((f) => f({ touches: [] }));
  ok(asked.length === 2, "nor does a drag under the finger");
  // anything else a finger does during a landing has its snapping
  const arrive = async () => { runs.at(-1).end(); await null; await null; clock += 1000; scrolled = 2500; page.scroll.forEach((f) => f()); scrollBy(2614); };
  await arrive(); ok(asked.length === 3 && root.style.scrollSnapType === "none", "the next arrival is finished the same way");
  fire("touchstart", 5000, 500); fire("touchmove", 5016, 520); ok(root.style.scrollSnapType === "", "a swipe back up the page has its snapping from its first move"); fire("touchend", 5050, 560);
  await arrive(); ok(root.style.scrollSnapType === "none", "and again");
  page.touchstart.forEach((f) => f({ touches: [{}], target: {} })); ok(root.style.scrollSnapType === "", "a finger elsewhere on the screen has it at once"); page.touchend.forEach((f) => f({ touches: [] }));
  await arrive(); ok(root.style.scrollSnapType === "none" && waits.at(-1).ms < 500, "and failing all else");
  waits.at(-1).f(); ok(root.style.scrollSnapType === "", "it is back within half a second");
  // a pull Safari kept from the page carries it past its place: it is brought back, once for each time it moves on away
  runs.at(-1).end(); await null; await null; clock += 1000; scrolled = 2622; page.scroll.forEach((f) => f());
  const n = asked.length; scrollBy(2700);
  ok(asked.length === n + 1 && asked[n].top === 2622 && asked[n].behavior === "smooth", "a page carried past its place glides back");
  clock += 16; scrollBy(2760); ok(asked.length === n + 1, "once, not every frame");
  clock += 100; scrollBy(2700); clock += 100; scrollBy(2650); scrollBy(2630); ok(asked.length === n + 1, "and nothing as it comes back");
  clock += 100; scrollBy(2700); ok(asked.length === n + 2, "but again if it is carried off once more");
  page.touchstart.forEach((f) => f({ touches: [{}], target: {} })); clock += 200; scrollBy(2800); ok(asked.length === n + 2, "nothing while a finger is down");
  page.touchend.forEach((f) => f({ touches: [] })); clock += 16; scrollBy(2850); ok(asked.length === n + 3, "and as soon as it lifts");
  // a finger that lands as it glides back, a little past its place, has its pull from there
  scrolled = 2624; body.style.translate = ""; fire("touchstart", 9000, 600); ok(fire("touchmove", 9016, 590), "a finger as it glides back has its pull");
  ok(asked.length === n + 4 && asked.at(-1).top === 2622 && asked.at(-1).behavior === "instant", "the page is put in its place");
  ok(Math.abs(-parseFloat(body.style.translate.split(" ")[1]) - lifted(drag(2) + 10)) < .05, `and the panel lifted from where it was seen (${body.style.translate})`); fire("touchend", 9040);
}
const pages = ["index.html", ...fs.readdirSync(ROOT).filter((d) => fs.existsSync(path.join(ROOT, d, "index.html")) && !d.startsWith(".")).map((d) => `${d}/index.html`)];
let panelled = 0;
for (const f of pages) {
  const html = fs.readFileSync(path.join(ROOT, f), "utf8");
  const main = html.match(/<main[^>]*>([\s\S]*)<\/main>/)?.[1] || "";
  const sections = [...main.matchAll(/<section class="sec"[^>]*>\s*<i class="snap/g)];
  if (!sections.length) continue;
  panelled++;
  ok(html.includes(RULE), `${f}: the page ends at its last panel`);
  ok(!/addEventListener\('touchend',[^\n]*scrollTo|bounceFinal|finalBounce/.test(html), `${f}: no scripted return fights Safari's flick`);
  ok(html.includes(PULL) && html.includes(".pulls main::after{"), `${f}: it has the last panel's pull`);
}
ok(panelled >= 10, `the panelled pages were found (${panelled})`);
console.log(`PASS: dawn last panel – ${checks} checks: each panelled page's last panel springs back, by its own pull or Safari's bounce`);
