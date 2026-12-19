#!/usr/bin/env node
/** A page's last panel is the end of the page: it drops the strip below (--ext) that the other panels scroll
 * through, so a swipe down on it meets the page's end and Safari's own bounce brings it back. Nothing is scripted
 * on touch to fight the flick. Checks the template and every built page with snapping panels (no browser). */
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
}
ok(panelled >= 10, `the panelled pages were found (${panelled})`);
console.log(`PASS: dawn last panel – ${checks} checks: each panelled page ends at its last panel, with Safari's own bounce and no touch script`);
