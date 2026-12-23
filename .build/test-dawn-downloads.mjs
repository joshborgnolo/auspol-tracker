#!/usr/bin/env node
/* the downloads page in a browser: the contact page's one sunrise panel, the six poll files as thumb-high rows in its
   thin frame, and every archive file and note a tap away in a sheet that scrolls on its own */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";
import puppeteer from "puppeteer-core";
import { pullPage } from "./touch-drag.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME || (os.platform() === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/google-chrome");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".ico": "image/x-icon" };
const server = http.createServer((req, res) => {
  let pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (pathname.endsWith("/")) pathname += "index.html";
  const file = path.join(ROOT, pathname);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404, { "content-type": "text/plain" }); res.end("missing"); return;
  }
  res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
const errors = [];
const settle = (ms) => new Promise((r) => setTimeout(r, ms));
/* [width, height, status bar]: the smallest iPhones with Safari's bars, two larger ones, then desktop */
const SIZES = [[320, 568, 0], [375, 628, 20], [390, 786, 47], [430, 874, 59], [768, 1024, 0], [1280, 800, 0], [1440, 900, 0]];
async function open(page, dir, [width, height, top], theme) {
  const phone = width < 900;
  await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: theme }]);
  const cdp = await page.createCDPSession();
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top, bottom: top > 20 ? 34 : 0 } }).catch(() => {});
  await page.goto(`${origin}/${dir}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => getComputedStyle(document.body).visibility === "visible" && document.querySelector("#sky").style.getPropertyValue("--ty"));
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => dispatchEvent(new Event("resize")));
  await settle(100);
}
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  /* noon, when the sun stands highest under the controls */
  await page.evaluateOnNewDocument(() => { Date.prototype.getHours = () => 12; Date.prototype.getMinutes = () => 0; });
  for (const theme of ["light", "dark"]) for (const size of SIZES) {
    const [width, height] = size, phone = width < 900, at = `${width}x${height} ${theme}`;
    const look = () => {
      const now = document.querySelector("#now"), h2 = now.querySelector("h2"), dek = now.querySelector(".now-d"), hero = document.querySelector("#top");
      const css = (el, ...k) => k.map((x) => getComputedStyle(el)[x]).join(" "), r = h2.getBoundingClientRect();
      const frame = document.querySelector("#fb-msg, .dl .files"), pill = document.querySelector("#fb-send, .dl .pill"), lab = document.querySelector(".fl > span, .dl .lab");
      return { title: css(h2, "font", "color", "letterSpacing"), at: [r.left, r.top], dek: css(dek, "font", "color"), hero: hero.offsetHeight, ext: getComputedStyle(hero).getPropertyValue("--ext"),
        frame: css(frame, "boxShadow", "borderRadius", "backgroundColor"), frameX: [frame.getBoundingClientRect().left, frame.getBoundingClientRect().right],
        pill: css(pill, "font", "minHeight", "borderRadius", "boxShadow", "color", "backgroundColor"), label: css(lab, "font", "color"),
        sun: [document.querySelector("#sun").offsetWidth, getComputedStyle(document.querySelector("#sun")).left], page: document.documentElement.scrollHeight };
    };
    await open(page, "contact", size, theme);
    const contact = await page.evaluate(look);
    await open(page, "downloads", size, theme);
    assert.deepEqual(await page.evaluate(look), contact, `${at}: the title, frame, pills, sun and panel are the contact page's (the sun's height follows the copy above it)`);
    const a = await page.evaluate(() => {
      const box = (e) => { const r = e.getBoundingClientRect(); return { n: e.textContent.trim(), l: r.left, t: r.top, r: r.right, b: r.bottom, h: r.height }; };
      const hits = (e, dy) => { const r = e.getBoundingClientRect(), y = r.top + r.height / 2 + dy; return e.contains(document.elementFromPoint(r.left + r.width / 2, y)); };
      /* the orange rim, and the red disc inside it */
      const top = (s) => document.querySelector("#sun ." + s).getBoundingClientRect().top;
      return { sections: document.querySelectorAll("main > section").length, paper: !!document.querySelector(".fbk"), rows: [...document.querySelectorAll(".dl .row")].map(box),
        wraps: [...document.querySelectorAll(".dl .row .tx, .dl .row .yr, .dl .pill")].filter((e) => { const g = document.createRange(); g.selectNodeContents(e); return new Set([...g.getClientRects()].map((r) => Math.round(r.top))).size > 1; }).map((e) => e.textContent),
        pills: [...document.querySelectorAll(".dl .pill")].map((e) => ({ ...box(e), taps: hits(e, -20) && hits(e, 20) })), rim: top("limb"), disc: top("core"), h: innerHeight, w: innerWidth,
        over: document.documentElement.scrollWidth - innerWidth, reads: document.documentElement.classList.contains("reads"),
        small: [...document.querySelectorAll("#now *, .sheet *")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12.5).map((e) => e.textContent.slice(0, 30)),
        sheets: [...document.querySelectorAll(".sheet")].map((s) => s.open) };
    });
    assert.ok(a.sections === 1 && !a.paper, `${at}: one panel, with no paper under it`);
    assert.equal(a.rows.length, 6, `${at}: the six poll files are on the panel`);
    for (const r of a.rows) assert.ok(r.h >= (height <= 640 ? 40 : 43) - 0.1, `${at}: a row is thumb-high (${r.n}, ${r.h})`);
    assert.deepEqual(a.pills.map((p) => p.taps), [true, true, true], `${at}: each pill takes a tap 20px either side of its middle`);
    assert.ok(new Set(a.pills.map((p) => p.t)).size === 1, `${at}: the pills share one line`);
    assert.deepEqual(a.wraps, [], `${at}: no row or pill wraps`);
    assert.deepEqual(a.small, [], `${at}: no tiny type`);
    assert.ok(Math.max(...a.pills.map((p) => p.b)) < a.h && a.over <= 0 && !a.reads, `${at}: it all fits one screen`);
    const sun = height >= 700 ? a.rim : a.disc;
    assert.ok(a.pills[0].b < sun, `${at}: the controls keep clear of the sun (${a.pills[0].b} versus ${sun})`);
    assert.deepEqual(a.sheets, [false, false], `${at}: the sheets start closed`);
    if (theme === "light" && phone) {
      const pull = await pullPage(page, 60);
      assert.ok(pull.held > 45 && Math.abs(pull.rest) < 0.05 && !pull.wrongWay && pull.scrollY === 0 && !pull.pulled, `${at}: the panel follows a finger and springs back, as contact does (${JSON.stringify(pull)})`);
    }
    for (const id of ["archive", "about"]) {
      await page[phone ? "tap" : "click"](`[aria-controls="${id}"]`);
      await page.waitForFunction((id) => document.getElementById(id).open, {}, id);
      const s = await page.evaluate((id) => {
        const el = document.getElementById(id), r = el.getBoundingClientRect(), close = el.querySelector(".pill").getBoundingClientRect();
        el.scrollTop = 1e6; const end = el.scrollTop, stuck = Math.abs(el.querySelector("header").getBoundingClientRect().top - r.top) < 2; el.scrollTop = 0;
        return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: innerWidth, h: innerHeight, end, stuck, wide: el.scrollWidth - el.clientWidth, close: close.height, rows: [...el.querySelectorAll(".row")].map((e) => e.offsetHeight) };
      }, id);
      assert.ok(s.l >= 15 && s.r <= s.w - 15 && s.t > 0 && s.b < s.h && s.wide <= 0, `${at}: the ${id} sheet sits inside the screen (${JSON.stringify(s)})`);
      assert.ok(s.end > 0 && s.stuck, `${at}: the ${id} sheet scrolls under its own heading`);
      assert.ok(s.rows.every((h) => h >= 44), `${at}: the ${id} rows are thumb-high`);
      if (id === "archive") assert.equal(s.rows.length, 20, `${at}: nineteen archive files and their zip`);
      if (phone && theme === "light") {
        const pull = await pullPage(page, 60);
        assert.ok(!pull.pulled && Math.abs(pull.held) < 0.05, `${at}: a swipe in the ${id} sheet leaves the panel still (${JSON.stringify(pull)})`);
      }
      /* Close, then a tap on the panel behind */
      if (theme === "light") await page.click(`#${id} .pill`);
      else await page.mouse.click(4, height - 4);
      await page.waitForFunction((id) => !document.getElementById(id).open, {}, id);
      assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-controls")), id, `${at}: closing the ${id} sheet goes back to its button`);
    }
  }
  /* what each button saves: the row says it is working, then is itself again */
  await open(page, "downloads", [390, 786, 47], "light");
  await page.evaluate(() => { window.saved = []; HTMLAnchorElement.prototype.click = function () { saved.push(this.download); }; });
  const press = async (key) => page.evaluate(async (key) => {
    const b = document.querySelector(`[data-dl="${key}"]`), says = b.querySelector(".yr") || b, was = says.textContent, n = saved.length, h = b.offsetHeight;
    b.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    const during = [says.textContent, b.disabled, b.offsetHeight === h];
    while (b.disabled) await new Promise((r) => setTimeout(r, 20));
    return { during, back: says.textContent === was, saved: saved.slice(n), err: document.getElementById("dl-err").textContent + document.getElementById("arc-err").textContent };
  }, key);
  for (const [key, name] of Object.entries({ vote: "auspol_voting_intention.csv", model: "auspol_voting_intention_model.csv", altTpp: "auspol_labor_v_one_nation.csv", direction: "auspol_national_direction.csv",
    leadership: "auspol_leadership.csv", economy: "auspol_economy.csv", "zip-polls": "auspol_poll_data.zip", "zip-archives": "auspol_archives.zip" }))
    assert.deepEqual(await press(key), { during: ["Preparing…", true, true], back: true, saved: [name], err: "" }, `${key} saves ${name}`);
  /* a failure is said beside the button that was pressed */
  const failed = await page.evaluate(async () => {
    window.fetch = async () => new Response("", { status: 500 });
    document.querySelector('[data-dl="zip-archives"]').dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 100));
    return [document.getElementById("arc-err").textContent, document.getElementById("dl-err").textContent, document.querySelector('[data-dl="zip-archives"]').disabled];
  });
  assert.match(failed[0], /^That download didn’t work: .*500/); assert.deepEqual(failed.slice(1), ["", false], "the archives' error stays in their sheet, and the button can be pressed again");
  /* without script the archive files and notes still read */
  const plain = await browser.newPage(); await plain.setJavaScriptEnabled(false);
  await plain.setViewport({ width: 390, height: 786 }); await plain.goto(`${origin}/downloads/`, { waitUntil: "domcontentloaded" });
  const html = await plain.$$eval("#archive a.row, #about .notes li", (els) => els.map((e) => e.getBoundingClientRect().height));
  assert.ok(html.length === 29 && html.every((h) => h > 0), "without JavaScript every archive link and note shows on the page");
  assert.deepEqual(errors, [], "no browser errors");
  console.log("PASS: Dawn downloads – contact's one panel, thumb-high rows, archives and notes in sheets, every file saves, at 320 to 1440px in both themes");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
