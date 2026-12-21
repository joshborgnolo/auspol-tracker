#!/usr/bin/env node
/* the contact page in a browser: one sunrise panel as the votes page opens, the form on its sky inside it,
   framed boxes that show the sky through them, and the old /feedback/ address carrying ?msg= across */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";
import puppeteer from "puppeteer-core";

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
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  // the formspree post never leaves the test
  await page.setRequestInterception(true);
  page.on("request", (r) => (r.url().startsWith(origin) ? r.continue() : r.abort()));
  for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1280, 800], [1440, 900]]) {
    const phone = width < 900;
    await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone });
    await page.goto(`${origin}/contact/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => getComputedStyle(document.body).visibility === "visible");
    await page.waitForFunction(() => document.querySelector("#sky").style.getPropertyValue("--ty"));
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => dispatchEvent(new Event("resize")));
    await new Promise((r) => setTimeout(r, 100));
    const a = await page.evaluate(() => {
      const rect = (s) => document.querySelector(s).getBoundingClientRect();
      const box = getComputedStyle(document.querySelector("#fb-msg"));
      return {
        ext: getComputedStyle(document.getElementById("top")).getPropertyValue("--ext").trim(),
        heroH: document.getElementById("top").clientHeight, visible: innerHeight,
        heroBottom: rect("#top").bottom, skyBottom: rect("#sky").bottom,
        formBottom: rect("#fb").bottom, sendBottom: rect("#fb-send").bottom, sunTop: rect("#sun").top,
        h2: document.querySelector("#now h2").textContent, title: document.title,
        kinds: document.querySelectorAll('[name="kind"]').length, fields: [...document.querySelectorAll("#fb [name]")].map((el) => el.name),
        boxBg: box.backgroundColor, boxFrame: box.boxShadow, boxColour: box.color,
        sections: document.querySelectorAll("main > section").length, paper: !!document.querySelector(".fbk"),
        current: document.querySelector('#menu a[aria-current="page"]').textContent.replace(/^\d+/, ""),
        send: (() => { const b = document.querySelector("#fb-send"), cs = getComputedStyle(b); return { h: b.getBoundingClientRect().height, size: parseFloat(cs.fontSize), bg: cs.backgroundColor }; })(),
        said: document.querySelector("#fb-said").textContent,
        notes: document.body.textContent.includes("Nothing is published") || document.body.textContent.includes("checked against the pollster"),
        overflow: document.documentElement.scrollWidth - innerWidth,
        copyLeft: rect("#now h2").left, boxLeft: rect("#fb-msg").left, boxRight: rect("#fb-msg").right, width: innerWidth,
        col: (() => { const el = document.createElement("div"); el.style.cssText = "position:absolute;width:var(--col)"; document.body.append(el); const w = el.getBoundingClientRect().width; el.remove(); return w; })(),
      };
    });
    assert.equal(a.h2, "Contact", `${width}px: the page is called Contact`);
    assert.equal(a.title, "auspol tracker – contact", `${width}px: the document title`);
    assert.equal(a.current, "contact", `${width}px: the menu marks contact as this page`);
    assert.equal(a.sections, 1, `${width}px: one panel`);
    assert.equal(a.paper, false, `${width}px: no paper section under the sky`);
    assert.equal(a.kinds, 0, `${width}px: no topic chooser`);
    assert.deepEqual(a.fields, ["message", "email", "_gotcha"], `${width}px: one message box, the optional email and the trap`);
    assert.equal(a.notes, false, `${width}px: no notes under the form`);
    assert.ok(a.send.h <= 34 && a.send.size === 13.5 && a.send.bg === "rgba(0, 0, 0, 0)", `${width}px: Send is a small framed control like the votes hero's, not a big filled button (${JSON.stringify(a.send)})`);
    assert.equal(a.said, "Goes to my inbox.", `${width}px: the line under the form names no service`);
    assert.equal(a.boxBg, "rgba(0, 0, 0, 0)", `${width}px: the box shows the sky through it`);
    assert.match(a.boxFrame, /rgba\(255, 255, 255, 0\.2\)/, `${width}px: a thin white frame, as the subpopulation menu has`);
    assert.equal(a.boxColour, "rgb(246, 244, 255)", `${width}px: white type on the sky`);
    assert.ok(Math.abs(a.skyBottom - a.heroBottom) < 0.75, `${width}px: the sky fills the whole panel`);
    assert.ok(a.formBottom <= a.heroBottom, `${width}px: the panel holds the whole form`);
    assert.ok(a.overflow <= 0, `${width}px: no horizontal overflow`);
    assert.ok(Math.abs(a.copyLeft - a.col) < 0.75 && Math.abs(a.boxLeft - a.col) < 0.75, `${width}px: the title and the boxes start at the site's left margin, as the 404's copy does (${a.copyLeft}, ${a.boxLeft} versus ${a.col})`);
    assert.ok(a.boxRight <= a.width - 18 + 0.75, `${width}px: the boxes keep the right margin (${a.boxRight} of ${a.width})`);
    if (phone) {
      assert.equal(a.ext, "120px", `${width}px: the votes hero's strip below the screen`);
      assert.ok(a.heroH >= a.visible + 120 - 0.75, `${width}px: the panel runs past the screen's foot (${a.heroH} versus ${a.visible})`);
    } else assert.ok(a.heroH >= a.visible - 0.75, `${width}px: the panel fills the screen`);
    const backing = await page.evaluate(() => {
      const el = document.querySelector("#sky > .backing"), r = el.getBoundingClientRect(), s = getComputedStyle(el), sky = document.getElementById("sky").style;
      const hit = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
      return { position: s.position, z: s.zIndex, top: r.top, bottom: r.bottom, h: innerHeight, bg: s.backgroundImage + " " + s.backgroundColor,
        hidden: !el.contains(hit) && hit !== el };
    });
    assert.equal(backing.position, "fixed", `${width}px: the bounce's sky layer is fixed`);
    assert.equal(backing.z, "-1", `${width}px: the bounce's sky layer sits behind the panel`);
    assert.ok(backing.top <= -backing.h + 0.75 && backing.bottom >= 2 * backing.h - 0.75, `${width}px: the layer runs a screen past each end (${backing.top} to ${backing.bottom})`);
    assert.ok(backing.hidden, `${width}px: the panel covers the layer while it rests`);
    assert.match(backing.bg, /linear-gradient/, `${width}px: the layer paints the sky's foot colour below the middle`);
    const bounce = await page.evaluate(() => {
      const sky = document.getElementById("sky").style, edge = document.querySelector("#sky > .edge"), e = edge.getBoundingClientRect(), es = getComputedStyle(edge);
      const haze = document.querySelector("#sky > .haze").getBoundingClientRect(), over = document.elementsFromPoint(innerWidth / 2, 4);
      const flat = (c) => c.replace(/\s/g, "");
      return { body: flat(getComputedStyle(document.body).backgroundColor), root: flat(getComputedStyle(document.documentElement).backgroundColor),
        foot: flat(sky.getPropertyValue("--foot")), top: flat(sky.getPropertyValue("--z")), theme: flat(document.querySelector("meta[name=theme-color]").content),
        edge: { position: es.position, colour: flat(es.backgroundColor), clip: es.backgroundClip, top: e.top, width: e.width, height: e.height, z: +es.zIndex, navZ: +getComputedStyle(document.getElementById("nav")).zIndex },
        coarse: matchMedia("(pointer:coarse)").matches, w: document.documentElement.clientWidth, h: innerHeight, hazeTop: haze.top, hazeH: haze.height, taps: !over.includes(edge) };
    });
    assert.match(bounce.foot, /^rgb\(\d+,\d+,\d+\)$/, `${width}px: the sky's foot has a colour (${bounce.foot})`);
    assert.notEqual(bounce.foot, bounce.top, `${width}px: the foot's colour is not the top's`);
    for (const at of ["body", "root"]) assert.equal(bounce[at], bounce.coarse ? bounce.foot : bounce.top, `${width}px: ${at} has the colour Safari's bounce should show`);
    assert.equal(bounce.theme, bounce.top, `${width}px: theme-color keeps the sky's top colour`);
    /* what WebKit asks of a fixed element before the status bar takes its colour: the top edge, 90% of the width, over 10px tall, uppermost */
    assert.ok(bounce.edge.position === "fixed" && bounce.edge.top === 0 && bounce.edge.width >= bounce.w * 0.9 && bounce.edge.height > 10 && bounce.edge.z > bounce.edge.navZ, `${width}px: the top edge has its own fixed strip (${JSON.stringify(bounce.edge)})`);
    assert.equal(bounce.edge.colour, bounce.top, `${width}px: the strip gives the status bar the sky's top colour`);
    assert.equal(bounce.edge.clip, "content-box", `${width}px: the strip paints nothing itself`);
    assert.ok(bounce.taps, `${width}px: the strip takes no taps`);
    if (bounce.coarse) assert.ok(bounce.hazeH > 0 && bounce.hazeTop >= bounce.h, `${width}px: the fade at the foot is off the screen at rest (${bounce.hazeTop} versus ${bounce.h})`);
    else assert.equal(bounce.hazeH, 0, `${width}px: no fade where there is no strip`);
    /* a swipe down shows the whole sun, over the fade and not under it, at any hour, and goes no further than that */
    const swipe = await page.evaluate(() => {
      const hero = document.getElementById("top"), sunEl = document.getElementById("sun"), haze = document.querySelector("#sky > .haze"), sky = document.getElementById("sky").style;
      const P = Date.prototype, { getHours, getMinutes } = P, hours = [];
      const now = () => ({ end: document.documentElement.scrollHeight, more: parseFloat(getComputedStyle(hero).marginBottom),
        rim: hero.offsetHeight - (parseFloat(sky.getPropertyValue("--hz")) || 0) + parseFloat(sky.getPropertyValue("--ty")) + sunEl.offsetWidth * 0.66,
        copy: Math.max(...[...hero.querySelectorAll(".now")].map((el) => el.offsetTop + el.offsetHeight)) });
      const rest = now();
      P.getMinutes = () => 0;
      for (const h of [0, 6, 12, 18, 22]) { P.getHours = () => h; dispatchEvent(new Event("resize")); hours.push({ h, ...now() }); }
      Object.assign(P, { getHours, getMinutes }); dispatchEvent(new Event("resize"));
      return { rest, hours, heroH: hero.offsetHeight, h: innerHeight, behind: !!(haze.compareDocumentPosition(sunEl) & Node.DOCUMENT_POSITION_FOLLOWING) };
    });
    assert.ok(swipe.behind, `${width}px: the fade lies behind the sun`);
    assert.ok(Math.abs(swipe.rest.end - swipe.heroH - swipe.rest.more) < 1.5, `${width}px: the page ends where the sky does (${JSON.stringify(swipe.rest)})`);
    if (bounce.coarse) for (const at of swipe.hours) {
      assert.ok(at.end >= at.rim + 3, `${width}px at ${at.h}:00: the sun's rim is on the page (${at.rim} versus ${at.end})`);
      assert.ok(at.end <= Math.max(at.rim + 9, swipe.h + 49, at.copy + 2), `${width}px at ${at.h}:00: the page stops just under the sun (${at.rim} versus ${at.end})`);
    }
    else assert.equal(swipe.rest.more, 0, `${width}px: nothing is added below with a mouse`);
    /* a snap point at the top turned every swipe back, and a page caught on the way there would not scroll */
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType), "none", `${width}px: the page does not snap`);
    if (height >= 800) assert.ok(a.sendBottom < a.sunTop, `${width}px: Send sits above the sun (${a.sendBottom} versus ${a.sunTop})`);
    if (phone) {
      const touch = await page.createCDPSession(), settled = async () => { let y = -1, was; do { was = y; await new Promise((r) => setTimeout(r, 150)); y = await page.evaluate(() => scrollY); } while (y !== was); return y; };
      const pull = (yDistance) => touch.send("Input.synthesizeScrollGesture", { x: Math.round(width / 2), y: Math.round(height * 0.8), yDistance, speed: 1200, gestureSourceType: "touch" });
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      await pull(-60); const first = await settled();
      assert.ok(first >= 30, `${width}px: a short swipe down stays where it is let go (${first}px)`);
      await pull(-400); const second = await settled(), end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      assert.ok(second >= end - 1, `${width}px: another swipe reaches the page's end and stays (${second} of ${end}px)`);
      await pull(400); assert.equal(await settled(), 0, `${width}px: a swipe up brings the top back`);
      await touch.detach();
    }
  }
  /* the old address sends readers on, ?msg= and all, and the message box takes it */
  await page.goto(`${origin}/feedback/?msg=${encodeURIComponent("Resolve, 12 Aug – ")}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => location.pathname === "/contact/" && document.querySelector("#fb-msg"));
  assert.equal(await page.$eval("#fb-msg", (el) => el.value), "Resolve, 12 Aug – ", "/feedback/?msg= arrives in the contact page's box");
  /* a send goes with one subject and no topic */
  const sent = await page.evaluate(async () => {
    let body = null;
    window.fetch = async (url, init) => { body = init.body; return new Response("{}", { status: 200 }); };
    document.querySelector("#fb-send").click();
    await new Promise((r) => setTimeout(r, 50));
    return { subject: body && body.get("_subject"), kind: body && body.get("kind"), message: body && body.get("message"), done: !document.querySelector("#fb-done").hidden };
  });
  assert.deepEqual(sent, { subject: "auspol tracker – contact", kind: null, message: "Resolve, 12 Aug – ", done: true }, "a send carries the message under one subject, and thanks the reader");
  assert.deepEqual(errors, [], "no browser errors");
  console.log("PASS: Dawn contact – one sunrise panel with the form on its sky, framed boxes, /feedback/ carried across, at 320 to 1440px");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
