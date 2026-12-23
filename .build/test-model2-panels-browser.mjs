#!/usr/bin/env node
/* /model2/ as snapping panels, in the browser: at phone, tablet and laptop sizes every panel, in every state it can be put in
   (its switches, a seat opened, each part of the working), fits one screen; a scroll comes to rest on a panel's top; links,
   rotation and resizing keep to a panel; and a panel that can't fit grows and is read by scrolling, with nothing cut off. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the model2 panels browser test");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (file.endsWith("/")) file += "index.html";
  const absolute = path.join(ROOT, file);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const URL_ = `http://127.0.0.1:${server.address().port}/model2/`;
const PANELS = ["top", "seats", "each", "changes", "prefs", "parties", "educated", "try", "record", "victoria", "outside", "how", "sure", "working"];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: process.env.CHROME_HEADLESS || "new", args: ["--no-sandbox"] });
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; }, eq = (a, b, msg) => { assert.deepEqual(a, b, msg); n++; };
const errors = [], over = [];
/* sizes and states are all looked at before any overflow is reported */
const fits = async (page, msg) => { for (const m of await misfits(page)) over.push(`${msg}: ${m}`); n++; };
async function open(v, theme = "light", hash = "") {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(`${v.width}×${v.height}: ${e.stack || e}`));
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: theme }, { name: "prefers-reduced-motion", value: "reduce" }]);
  await page.setViewport({ width: v.width, height: v.height, isMobile: !!v.touch, hasTouch: !!v.touch });
  await page.goto(URL_ + hash, { waitUntil: "networkidle0" });
  await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
  return page;
}
/* panels whose content runs past the screen, or that had to grow */
const misfits = (page) => page.evaluate(async () => {
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const bad = [];
  for (const s of document.querySelectorAll("main>section.sec")) {
    const w = s.querySelector(":scope>.wrap"), top = s.getBoundingClientRect().top;
    const end = Math.max(...[...w.querySelectorAll("*")].filter((e) => !e.closest(".sr,svg,.tip2") && e.getClientRects().length).map((e) => e.getBoundingClientRect().bottom));
    if (s.classList.contains("tall")) bad.push(s.id + " grew");
    else if (end - top > innerHeight + 0.5) bad.push(`${s.id} ends at ${Math.round(end - top)} of ${innerHeight}`);
  }
  if (document.documentElement.scrollWidth > innerWidth) bad.push("wider than the screen");
  return bad;
});
const press = (page, sel) => page.evaluate((q) => { const e = document.querySelector(q); if (!e) throw new Error("no " + q); e.click(); }, sel);
const settle = (page) => page.evaluate(() => new Promise((r) => { let y = scrollY, still = 0; const t = () => { still = Math.abs(scrollY - y) < 0.5 ? still + 1 : 0; y = scrollY; still > 8 ? r() : requestAnimationFrame(t); }; t(); }));
const at = (page) => page.evaluate(() => { const s = [...document.querySelectorAll("main>section")].map((e) => [e.id, Math.abs(e.getBoundingClientRect().top)]).sort((a, b) => a[1] - b[1])[0]; return { id: s[0], off: Math.round(s[1]) }; });

try {
  /* 1. every panel, in every state, on one screen */
  await Promise.all([
    { width: 390, height: 664, touch: 1 },   // iPhone 13–16, Safari's bars showing
    { width: 375, height: 667, touch: 1 },
    { width: 360, height: 640, touch: 1 },
    { width: 430, height: 740, touch: 1 },
    { width: 768, height: 1024, touch: 1 },
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
  ].flatMap((v) => (v.width === 390 ? ["light", "dark"] : ["light"]).map((t) => [v, t])).map(async ([v, theme]) => {
    const page = await open(v, theme), size = `${v.width}×${v.height} ${theme}`;
    eq(await page.$$eval("main>section", (s) => s.filter((e) => !e.hidden).map((e) => e.id)), PANELS, `${size}: the panels, in order`);
    await fits(page, `${size}: every panel fits as it opens`);
    for (const q of ["#mode [data-v=forecast]", "#show [data-v=close]", "#show [data-v=changed]", "#show [data-v=all]", "#since [data-v='2026']"]) { await press(page, q); await fits(page, `${size}: fits after ${q}`); }
    if (v.width < 960) for (const q of ["#steps-half [data-v=b]", "#parties-half [data-v=b]", "#try-half [data-v=b]", "#om-sw [data-v=a]", "#om-sw [data-v=b]"]) { await press(page, q); await fits(page, `${size}: fits after ${q}`); }
    for (let i = 1; i <= 6; i++) { await press(page, `.wk details:nth-child(${i})>summary`); await page.evaluate((k) => { document.querySelectorAll(".wk details")[k].open = true; }, i - 1); await fits(page, `${size}: the working fits with part ${i} open`); }
    const seats = await page.$$eval("#tg button", (b) => b.map((e) => e.dataset.n));
    eq(seats.length, 150, "150 seats");
    for (const i of [0, 40, 75, 110, 149]) {
      await press(page, `#tg button[data-n="${seats[i]}"]`);
      const c = await page.evaluate(() => { const c = document.querySelector("#card"), b = document.querySelector("#tg button[aria-pressed=true]").getBoundingClientRect(), r = c.getBoundingClientRect(); return { name: c.querySelector("h3").firstChild.data, seen: r.height > 0, over: r.top < b.bottom - 1 && r.bottom > b.top + 1 && r.left < b.right && r.right > b.left }; });
      eq(c, { name: seats[i], seen: true, over: false }, `${size}: ${seats[i]} opens without covering its own tile`);
      await fits(page, `${size}: fits with ${seats[i]} open`);
    }
    if (v.width < 600) {
      await press(page, "#card .x");
      ok(await page.$eval("#card", (c) => !c.offsetHeight), `${size}: the seat closes`);
      await press(page, "#to-new");
      eq(await page.$$eval("#tg button", (b) => b.filter((e) => e.offsetWidth).length), await page.evaluate(() => JSON.parse(document.querySelector("#dawn-data").textContent).R.changed.length), `${size}: "new favourite" shows just those seats`);
    }
    await page.close();
  }));

  eq(over, [], "panels that run past the screen");

  /* 2. a phone's scroll rests on a panel, links go to one, and turning the phone stays on one */
  const phone = { width: 390, height: 664, touch: 1 }, page = await open(phone);
  ok(/mandatory/.test(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType)), "a phone snaps to each panel");
  for (const [i, id] of PANELS.entries()) for (const f of [-0.2, 0.2]) {
    if ((!i && f < 0) || (i === PANELS.length - 1 && f > 0)) continue;
    await page.evaluate((q, k) => { const e = document.getElementById(q); scrollTo(0, e.getBoundingClientRect().top + scrollY + k * innerHeight); }, id, f);
    await settle(page); eq(await at(page), { id, off: 0 }, `a scroll let go ${f} screens from ${id} rests on it`);
  }
  for (const id of ["each", "try", "working"]) {
    const p = await open(phone, "light", "#" + id); await settle(p); eq(await at(p), { id, off: 0 }, `#${id} opens on its panel`);
    await p.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true }); await new Promise((r) => setTimeout(r, 500)); await settle(p);
    eq((await at(p)).id, id, `${id}: still there on its side`);
    ok(await p.evaluate(() => [...document.querySelectorAll("main>section.sec")].every((s) => s.scrollHeight <= s.clientHeight + 1)), `${id}: nothing cut off on its side`);
    await p.setViewport({ width: 390, height: 664, isMobile: true, hasTouch: true }); await new Promise((r) => setTimeout(r, 500)); await settle(p);
    eq(await at(p), { id, off: 0 }, `${id}: and back upright`); await fits(p, `${id}: every panel fits again upright`);
    await p.close();
  }

  /* 3. a panel that can't fit grows, and its foot can be read */
  await page.addStyleTag({ content: "#how.big .p{font-size:26px!important}" });
  await page.evaluate(() => document.querySelector("#how").classList.add("big"));
  await page.waitForFunction(() => document.querySelector("#how").classList.contains("tall"));
  const low = await page.evaluate(async () => { const e = document.querySelector("#how .prose").lastElementChild; scrollTo(0, e.getBoundingClientRect().bottom + scrollY - innerHeight + 20); await new Promise((r) => setTimeout(r, 400)); return innerHeight - e.getBoundingClientRect().bottom; });
  ok(low >= 0 && low < 60, `the foot of a grown panel stays put to be read (${low})`);
  await page.evaluate(() => document.querySelector("#how").classList.remove("big"));
  await page.waitForFunction(() => !document.querySelector("#how").classList.contains("tall")); n++;

  /* 4. the charts and the model still answer */
  for (const id of ["dist", "on", "edu"]) {
    await page.evaluate((q) => document.getElementById(q).closest("section").scrollIntoView(), id); await settle(page);
    const b = await page.$eval(`#${id} svg`, (s) => { const r = (s.querySelector("circle") || s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await page.touchscreen.tap(...b); ok(await page.$eval(`#${id} .tip2`, (t) => !t.hidden && t.textContent.length > 5), `${id} answers a tap`);
  }
  const was = await page.$eval("#res", (e) => e.textContent);
  await page.evaluate(() => { const i = document.querySelectorAll("#votes-f input")[0]; i.value = 40; i.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.waitForFunction((t) => { const r = document.querySelector("#res"); return !r.classList.contains("busy") && r.textContent !== t; }, { timeout: 60000 }, was);
  await fits(page, "fits with the reader's own numbers run"); await press(page, "#reset"); eq(await page.$eval("#res", (e) => e.textContent), was, "Reset goes back");
  /* the laptop's lighter snap is the shared rule for a mouse, which a headless Chrome doesn't report having */
  const css = fs.readFileSync(path.join(ROOT, "model2/index.html"), "utf8");
  ok(/pointer:fine\)\{html\{scroll-snap-type:y proximity\}\}/.test(css) && !/scroll-snap-type:none/.test(css), "a laptop snaps as the site's other pages do, and nothing switches the snap off");
  eq(over, [], "panels that run past the screen, turned or with new numbers"); eq(errors, [], "no page errors");
  console.log(`model2 panels: ${n} checks passed`);
} finally { await browser.close(); server.close(); }
