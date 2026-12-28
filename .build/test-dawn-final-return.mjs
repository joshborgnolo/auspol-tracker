#!/usr/bin/env node
/** A swipe down on a page's last panel brings it back. In Safari on a phone or tablet the page runs on past the panel
 * (.pulls): Safari's own bounce at the page's end stuttered the first time after each arrival. The pull is then Safari's
 * own scroll into that space, a scroll-linked animation gives it its stretch, and the script only asks for the page
 * back. Where that does not run (short screens, no script) the panel is the end of
 * the page, without the strip below (--ext) that the others scroll through, and Safari's bounce brings it back. Checks
 * the template, the script against a stand-in page, and every built page with snapping panels (no browser). */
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
// In Safari on a touch screen the page carries on past the last panel, so Safari never meets the page's end there (it
// brings its toolbar back at the end and drops its bounce). The content box stays the others'.
const PULLS = tpl.match(/@media \(pointer:coarse\) and \(min-height:601px\)\{\n([\s\S]*?)\n\}/)?.[1] || "";
ok(/\.pulls main>section\.sec:last-child\{--ext:120px;height:calc\(100lvh \+ var\(--ext\)\);min-height:calc\(100lvh \+ var\(--ext\)\)/.test(PULLS), "with the page running on, the last panel is as tall as the others");
ok(/\.pulls main::after\{[^}]*height:calc\(100lvh \+ var\(--spare,0px\)\)\}/.test(PULLS), "and the page carries on a screen past it");
// Without a snap area over that space Safari drops the page back in one frame as the finger lifts. It has to cover the
// screen at every place the page can stop there, and end inside the page or it would lengthen one that does not clip.
ok(/\.pulls main>section\.sec:last-child>\.snap::after\{[^}]*top:1px;[^}]*height:calc\(200lvh \+ var\(--ext\) \+ var\(--long,0px\) - 2px\);scroll-snap-align:start\}/.test(PULLS), "the space past the panel is a place the scroll may rest");
for (const [lvh, screen] of [[874, 754], [874, 714], [754, 754]]) {
  const end = 1 + 200 / 100 * lvh + 120 - 2, page = 2 * lvh + 120, most = page - screen;
  ok(end <= page && end >= most - 1 + screen, `it covers a ${screen}px screen all the way down, and ends inside the page`);
}
// The stretch: held back from the scroll so that what is seen is Safari's own, h(1 - 1/(.55 raw/h + 1))
ok(/>\.wrap\{will-change:translate;animation:stretch 1ms linear both;animation-duration:auto;animation-timeline:scroll\(root block\);animation-range:var\(--at,0px\) calc\(var\(--at,0px\) \+ 150lvh\)\}/.test(PULLS), "the stretch follows the scroll from the panel's place");
{
  const keys = [...(tpl.match(/@keyframes stretch\{(.*)\}\n/)?.[1] || "").matchAll(/([\d.]+%|to)\{translate:0 ([\d.]+)(?:lvh)?\}/g)].map(([, k, v]) => [k === "to" ? 1.5 : parseFloat(k) / 100 * 1.5, v / 100]);
  ok(keys.length === 12 && keys[0].every((v) => v === 0), "it starts from nothing");
  const held = (q) => { const i = Math.max(1, keys.findIndex(([k]) => k >= q)), [k0, v0] = keys[i - 1], [k1, v1] = keys[i]; return v0 + (v1 - v0) * (q - k0) / (k1 - k0); };
  let worst = 0, last = 0, still = true;
  for (let q = .002; q <= .5; q += .002) { const seen = q - held(q); worst = Math.max(worst, Math.abs(seen - (1 - 1 / (.55 * q + 1)))); still = still && seen > last; last = seen; }
  ok(worst * 874 < 1, `what is seen keeps to Safari's stretch (${(worst * 874).toFixed(2)}px out at most)`);
  ok(still, "and never turns back as the page goes on");
}
ok(/height:calc\(100lvh \+ var\(--ext\) \+ var\(--long,0px\)\)!important/.test(PULLS), "a panel with more in it than fits is longer by just that much");
ok(!/dvh/.test(PULLS), "nothing in that layout follows the toolbar");
for (const [lvh, svh] of [[754, 714], [844, 760]]) for (const more of [0, 25.5, 57]) {
  const box = lvh + 120 - (Math.max(0, 12 - more) + (lvh - svh) + 120), shown = svh - Math.max(0, 12 - more);
  ok(box === shown, `the content box is the bounce layout's with the toolbar showing (${svh}px screen, key ${more}px)`);
}
/* the script, run against a stand-in page whose scroll is moved by hand */
const PULL = tpl.match(/\{\n  const last=\$\('main>section\.sec:last-child'\),body=last[\s\S]*?\n\}\n(?=\/\* \?debug=scroll)/)?.[0] || "";
ok(PULL, "the pull's script is in the template");
ok(/CSS\.supports\('-webkit-touch-callout','none'\)/.test(PULL), "only Safari on a phone or tablet, which has the fault, takes it");
ok(/CSS\.supports\('animation-timeline','scroll\(\)'\)/.test(PULL), "and only one that can link the stretch to the scroll");
// A listener that could hold a touch makes Safari's scroll wait on the page, and a finger is drawn at 60 frames a second
ok(!/preventDefault|passive:false|requestAnimationFrame|\.animate\(|scrollSnapType/.test(PULL), "nothing in it holds a touch, draws the pull or turns snapping off");
ok([...PULL.matchAll(/addEventListener\('?(touch\w+|k)\b/g)].length === 3 && (PULL.match(/\{passive:true,capture:true\}/g) || []).length === 3, "each touch listener is passive");
{
  const TOP = 2622, ABOVE = 1748, page = {}, asked = [], waits = new Map(), cls = new Set(), set = {};
  let y = TOP, clock = 0, id = 0, snap = true, active = null;
  const body = { scrollHeight: 646, clientHeight: 646, children: [], style: {} };
  const above = { offsetTop: ABOVE };
  const last = { offsetHeight: 994, previousElementSibling: above, style: { setProperty: (k, v) => (set[k] = v) }, getBoundingClientRect: () => ({ top: TOP - y }), addEventListener() {} };
  const root = { scrollHeight: 4490, style: { setProperty() {}, removeProperty() {} }, classList: { contains: (c) => cls.has(c), toggle: (c, v) => (v ? cls.add(c) : cls.delete(c)) } };
  const scope = { get scrollY() { return y; }, get visualViewport() { return win.visualViewport; }, performance: { now: () => clock }, setTimeout: (f, ms) => (waits.set(++id, { f, at: clock + ms }), id), clearTimeout: (n) => waits.delete(n),
    scrollTo: (o) => asked.push(o), addEventListener: (k, f) => (page[k] = page[k] || []).push(f), document: { body: {}, get activeElement() { return active; } } };
  const win = { CSS: { supports: () => true } };
  new Function("scope", "$", "matchMedia", "window", "CSS", "getComputedStyle", "ResizeObserver", "root", `with(scope){${PULL}}`)(
    scope, (q, el) => (q === "main>section.sec:last-child" ? last : el === above ? (snap ? {} : null) : body), () => ({ matches: true, addEventListener() {} }), win, win.CSS, () => ({ minHeight: "994px" }), class { observe() {} }, root);
  ok(cls.has("pulls") && set["--at"] === "2622.00px", "a panel that fits the screen runs on, and its stretch starts at its place");
  const fire = (k, e = {}) => (page[k] || []).forEach((f) => f({ timeStamp: clock, ...e }));
  const touch = (k, at) => fire(k, { touches: k === "touchend" ? [] : [{ clientY: at }] });
  const run = (ms) => { const end = clock + ms; for (;;) { const next = [...waits].filter(([, w]) => w.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; waits.delete(next[0]); clock = Math.max(clock, next[1].at); next[1].f(); } clock = end; };
  const to = (v, ms = 16) => { run(ms); y = v; fire("scroll"); };
  const rest = () => { y = TOP; fire("scroll"); run(1000); asked.length = 0; };
  const swipe = (from, by, ms = 96) => { touch("touchstart", from); for (let i = 1; i <= 8; i++) { run(ms / 8); touch("touchmove", from + by * i / 8); } run(4); touch("touchend"); };
  const home = (n, m) => { ok(asked.length === n && asked.at(-1).top === TOP && asked.at(-1).behavior === "smooth", m); };
  // arriving is Safari's own from start to finish
  for (const v of [1748, 2300, 2597, 2608, 2614, 2620, 2622]) to(v);
  run(500); ok(!asked.length, "the glide in is left to Safari to the last pixel");
  // a pull at rest
  touch("touchstart", 600); for (const v of [8, 30, 60, 90]) to(TOP + v); ok(!asked.length, "nothing is asked for while the finger is down");
  touch("touchend"); for (const v of [120, 145, 165]) to(TOP + v); ok(!asked.length, "the page runs on as the finger lets go");
  run(60); home(1, "then it is asked back, a tenth of a second on");
  for (const v of [190, 170, 120, 60, 20, 4]) to(TOP + v); ok(asked.length === 1, "once, not at every step of the way");
  rest();
  // word of the scroll can be 100ms late
  swipe(600, -150); run(110); ok(!asked.length, "a pull the page has not yet heard of asks for nothing"); to(TOP + 180, 0); home(1, "and is brought back as soon as it does");
  rest();
  // a pull made while the panel still glides in, which Safari hides: only the scroll is heard
  for (const v of [-40, -38, -5, 25, 58, 92]) to(TOP + v); ok(!asked.length, "a hidden pull is left alone while it moves");
  for (const v of [122, 146, 164]) to(TOP + v); ok(!asked.length, "and as it starts to slow"); to(TOP + 175); home(1, "and is brought back once it has slowed well down");
  // filmed on the phone: the first a hidden pull shows is a jump, then the finger's own pace
  rest(); for (const v of [-3, 43, 64, 85, 106]) to(TOP + v); ok(!asked.length, "a pull that starts with a jump is not taken for one that has slowed"); for (const v of [123, 137, 145]) to(TOP + v); home(1, "until it does");
  rest();
  to(TOP + 70, 100); to(TOP + 200, 100); run(119); ok(!asked.length, "with word every 100ms it is given that long"); run(2); home(1, "and brought back when nothing more is heard");
  // hard behind the swipe that brought the panel in, which has nothing to do with the pull
  rest(); y = ABOVE; swipe(600, -300); for (const v of [-500, -300, -150, -60, -20]) to(TOP + v); to(TOP + 12); ok(!asked.length, "a pull close behind the arriving swipe is not called back at its first word");
  for (const v of [45, 80, 112]) to(TOP + v); ok(!asked.length, "nor while the finger is moving it"); for (const v of [135, 150, 159]) to(TOP + v); home(1, "but once it has let go");
  // nothing leaves the page out of its place
  to(TOP + 300, 360); ok(asked.length === 1, "a move while it is on its way back is waited on"); run(100); home(2, "and put right after");
  rest(); y = TOP + 1; fire("scroll"); run(121); home(1, "a page left one pixel out is brought back too");
  // after a still moment the first word of a pull seems slow, having the whole wait in it: the finger may be down yet
  rest(); run(2000); to(TOP + 60, 0); ok(!asked.length, "the first word of a hidden pull asks for nothing"); to(TOP + 100); ok(!asked.length, "nor does the next while it moves on"); run(121); home(1, "and it is brought back when it stops");
  rest(); touch("touchstart", 600); for (const v of [30, 60]) to(TOP + v); run(400); ok(!asked.length, "a pull held still is held"); touch("touchend"); run(101); home(1, "until it is let go");
  rest(); y = TOP + 220; fire("pageshow"); run(301); home(1, "and one that opens out of its place");
  rest();
  // a swipe back up the page from a panel still out of its place, which Safari would stop at the panel
  y = TOP + 120; swipe(330, 190); ok(asked.length === 1 && asked[0].top === ABOVE && asked[0].behavior === "smooth", "a swipe back up as it returns goes to the panel above");
  run(1000); rest();
  y = TOP + 120; touch("touchstart", 330); run(50); touch("touchmove", 380); run(300); touch("touchmove", 382); touch("touchend"); run(101); home(1, "a finger that only drags it down and stops does not");
  rest(); swipe(330, 190); run(200); ok(!asked.length, "a swipe up from rest is Safari's");
  y = ABOVE; fire("scroll"); run(1000); swipe(600, -150); run(300); ok(!asked.length, "and so is anything on the panels above");
  rest(); snap = false; y = TOP + 120; swipe(330, 190); run(101); home(1, "with no panel above to snap to, it just comes back"); snap = true;
  // Safari moves the page to show a field in use, and a zoomed page is read by moving it
  rest(); active = { matches: () => true }; to(TOP + 200); run(500); ok(!asked.length, "a field in use keeps the page where Safari put it");
  active = null; fire("focusout"); run(301); home(1, "until it is left");
  rest(); win.visualViewport = { scale: 2 }; to(TOP + 200); run(500); ok(!asked.length, "a zoomed page is left alone"); delete win.visualViewport;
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
  ok(html.includes(PULL) && html.includes(".pulls main::after{") && html.includes("@keyframes stretch{"), `${f}: it has the last panel's pull and its stretch`);
}
ok(panelled >= 10, `the panelled pages were found (${panelled})`);
console.log(`PASS: dawn last panel – ${checks} checks: each panelled page's last panel comes back, by Safari's own scroll or its bounce`);
