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
