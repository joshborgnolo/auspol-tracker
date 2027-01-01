#!/usr/bin/env node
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
const VERSE = [
  "How small, of all that human hearts endure,",
  "That part which laws or kings can cause or cure!",
  "Still to ourselves in every place consign’d,",
  "Our own felicity we make or find…",
];
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  const file = path.join(ROOT, pathname === "/a-link-that-does-not-exist/" ? "404.html" : pathname);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404, { "content-type": "text/plain" }); res.end("missing"); return;
  }
  res.writeHead(pathname === "/a-link-that-does-not-exist/" ? 404 : 200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const origin = `http://127.0.0.1:${port}`;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
const errors = [];
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1280, 800], [1440, 900]]) {
    await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: width < 900, hasTouch: width < 900 });
    const response = await page.goto(`${origin}/a-link-that-does-not-exist/`, { waitUntil: "domcontentloaded" });
    assert.equal(response.status(), 404, `${width}px: a faulty link really is a 404, not a redirect or a 200`);
    await page.waitForSelector("#now h1");
    await page.waitForFunction(() => getComputedStyle(document.body).visibility === "visible");
    await page.waitForFunction(() => document.querySelector("#sky").style.getPropertyValue("--ty") && document.querySelector("#stars canvas")?.width > 0);
    await page.waitForFunction(() => document.querySelector(".nf-verse-anchor").style.bottom !== "");
    await page.evaluate(() => document.fonts.ready);
    const actual = await page.evaluate(() => {
      const text = (sel) => document.querySelector(sel).textContent;
      const h1 = document.querySelector("h1"), hero = h1.getBoundingClientRect(), style = getComputedStyle(h1);
      return {
        title: h1.textContent,
        h1Font: style.fontFamily, h1Weight: style.fontWeight, h1Size: parseFloat(style.fontSize),
        h1Left: hero.left, h1Top: hero.top, h1Bottom: hero.bottom, h1Transform: style.transform, textAlign: style.textAlign,
        navBottom: document.querySelector("#nav").getBoundingClientRect().bottom,
        coarse: matchMedia("(pointer:coarse)").matches,
        visibleHeight: innerHeight,
        heroHeight: document.getElementById("top").clientHeight,
        isLastPanel: document.getElementById("top") === document.querySelector("main > section:last-child"),
        panelExtension: getComputedStyle(document.getElementById("top")).getPropertyValue("--ext"),
        panelPaddingBottom: parseFloat(getComputedStyle(document.getElementById("top")).paddingBottom),
        scrollRange: document.documentElement.scrollHeight - innerHeight,
        heroBottom: document.getElementById("top").getBoundingClientRect().bottom,
        skyBottom: document.getElementById("sky").getBoundingClientRect().bottom,
        visibleSunTop: document.getElementById("sun").getBoundingClientRect().top,
        verseBlock: (() => {
          const el = document.querySelector(".nf-verse-anchor"), r = el.getBoundingClientRect();
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, centre: r.left + r.width / 2, textAlign: getComputedStyle(el).textAlign };
        })(),
        creditBottom: document.querySelector(".nf-credit").getBoundingClientRect().bottom,
        noonSunTop: (() => {
          const d = document.getElementById("sun").offsetWidth;
          const H = document.getElementById("top").clientHeight;
          const off = parseFloat(document.getElementById("sky").style.getPropertyValue("--hz")) || 0;
          const now = document.getElementById("now");
          const rise = Math.min(H * 0.13, Math.max(0, H - off - (now.offsetTop + now.offsetHeight) - 16 - d * 0.66));
          return H - d * 0.5 + off - rise;
        })(),
        sunCentre: (() => { const r = document.getElementById("sun").getBoundingClientRect(); return r.left + r.width / 2; })(),
        copyLeft: document.querySelector("#now").getBoundingClientRect().left,
        subtitle: (() => {
          const r = document.querySelector(".now-d").getBoundingClientRect();
          const style = getComputedStyle(document.querySelector(".now-d"));
          return { text: document.querySelector(".now-d").textContent, top: r.top, bottom: r.bottom, fontSize: parseFloat(style.fontSize), fontStyle: style.fontStyle };
        })(),
        creditTop: document.querySelector(".nf-credit").getBoundingClientRect().top,
        creditBoxLeft: document.querySelector(".nf-credit").getBoundingClientRect().left,
        creditPadding: parseFloat(getComputedStyle(document.querySelector(".nf-credit")).paddingLeft),
        creditFontSize: parseFloat(getComputedStyle(document.querySelector(".nf-credit")).fontSize),
        creditLeft: (() => {
          const r = document.createRange(); r.selectNodeContents(document.querySelector(".nf-credit"));
          return r.getBoundingClientRect().left;
        })(),
        creditLines: (() => {
          const walker = document.createTreeWalker(document.querySelector(".nf-credit"), NodeFilter.SHOW_TEXT), lines = [];
          while (walker.nextNode()) {
            const range = document.createRange(); range.selectNodeContents(walker.currentNode);
            for (const r of range.getClientRects()) {
              if (!r.width) continue;
              const line = lines.find((x) => Math.abs(x.top - r.top) < 2);
              if (line) line.left = Math.min(line.left, r.left);
              else lines.push({ top: r.top, left: r.left });
            }
          }
          return lines.sort((a, b) => a.top - b.top);
        })(),
        verse: [...document.querySelectorAll(".nf-line")].map((el) => {
          const r = document.createRange(); r.selectNodeContents(el);
          return { text: el.textContent, left: el.getBoundingClientRect().left, top: el.getBoundingClientRect().top, lines: r.getClientRects().length, fontSize: parseFloat(getComputedStyle(el).fontSize), align: getComputedStyle(el).textAlign };
        }),
        attribution: text(".nf-credit"),
        citationStyle: getComputedStyle(document.querySelector(".nf-credit cite")).fontStyle,
        overflow: document.documentElement.scrollWidth - innerWidth,
        skyGradient: getComputedStyle(document.querySelector("#paint")).backgroundImage,
        stars: document.querySelector("#stars canvas").width,
        pages: document.querySelectorAll("main section.hero").length,
        navPosition: getComputedStyle(document.querySelector("#nav")).position,
        navTop: document.querySelector("#nav").getBoundingClientRect().top,
        mark: document.querySelector("#nav .mk-l").textContent,
        navLinks: [...document.querySelectorAll("#nav .links a")].map((a) => a.getAttribute("href")),
        menuHidden: document.querySelector("#menu").hidden,
        expanded: document.querySelector("#burger").getAttribute("aria-expanded"),
        footer: !!document.querySelector("footer"),
        themeHead: document.documentElement.dataset.theme || null,
      };
    });
    assert.equal(actual.title, "Nothing’s here", `${width}px: heading text, with no ellipsis`);
    assert.ok(actual.h1Font.includes("Georgia"), `${width}px: the same Georgia hero-face as Primaries, not a fallback sans`);
    assert.equal(actual.h1Weight, "400", `${width}px: Primaries' weight`);
    assert.ok(actual.h1Size >= 30 && actual.h1Size <= 52, `${width}px: the shared hero heading scale, not the browser's default h1 styling`);
    assert.equal(actual.h1Left, actual.copyLeft, `${width}px: heading starts at the page's left content edge`);
    const expectedH1Top = actual.navBottom + Math.min(40, Math.max(8, height * 0.024));
    assert.ok(Math.abs(actual.h1Top - expectedH1Top) < 0.75, `${width}px: the title uses the standard Dawn hero-title position, not a custom lift (${actual.h1Top} versus ${expectedH1Top})`);
    assert.equal(actual.h1Transform, "none", `${width}px: no extra heading offset remains`);
    assert.equal(actual.subtitle.text, "This page doesn’t exist, except to the extent that it does. So enjoy this poem passage.", `${width}px: the subtitle invites the reader to the poem`);
    assert.equal(actual.subtitle.fontStyle, "normal", `${width}px: the subtitle is roman rather than italic`);
    assert.equal(actual.subtitle.fontSize, width >= 900 ? 15 : 14, `${width}px: the subtitle keeps Dawn's smaller now-d type`);
    assert.ok(Math.abs(actual.subtitle.top - actual.h1Bottom - 6) < 0.75, `${width}px: the subtitle is directly below the hero title`);
    const wantGap = Math.min(28, Math.max(12, height * 0.03));
    assert.ok(actual.verse[0].top >= actual.subtitle.bottom + 8 - 0.75, `${width}px: the independent verse does not collide with the title or subtitle`);
    if (width >= 900) {
      assert.ok(Math.abs(actual.noonSunTop - actual.creditBottom - wantGap) < 0.75, `${width}px: the credit ends right above the noon sun (${actual.noonSunTop - actual.creditBottom}px versus ${wantGap}px)`);
      assert.ok(actual.noonSunTop > actual.creditBottom, `${width}px: the verse and credit stay above, not on, the highest sun`);
      assert.ok(actual.verse.every((line) => line.fontSize >= 24 && line.fontSize <= 34), `${width}px: the verse is large enough to read on a laptop`);
      assert.ok(actual.creditFontSize >= 14 && actual.creditFontSize <= 17, `${width}px: the laptop credit is legible without rivalling the verse`);
      assert.ok(Math.abs(actual.verseBlock.centre - actual.sunCentre) < 0.75, `${width}px: the whole verse block is centred over the sun`);
      assert.equal(actual.verseBlock.textAlign, "left", `${width}px: within the centred block, the laptop verse is left-aligned`);
    } else {
      assert.equal(actual.coarse, true, `${width}px: narrow tests reproduce real phone pointer/media behaviour`);
      assert.equal(actual.panelExtension, "120px", `${width}px: the one panel keeps the votes hero's strip below the screen, so a pull shows sky`);
      assert.ok(actual.heroHeight >= actual.visibleHeight + 120 - 0.75, `${width}px: the panel runs past the foot of the screen, as the votes hero does (${actual.heroHeight}px versus ${actual.visibleHeight}px)`);
      assert.ok(Math.abs(actual.skyBottom - actual.heroBottom) < 0.75, `${width}px: the sky fills the whole panel, strip included`);
      assert.ok(actual.creditBottom <= actual.visibleHeight - 16, `${width}px: the credit remains on screen (${actual.creditBottom}px versus ${actual.visibleHeight}px)`);
      const phoneGap = Math.min(100, Math.max(64, height * 0.12));
      /* the smallest screen has no room for the whole gap at noon: the verse then stops 8px under the subtitle */
      const clearance = actual.visibleSunTop - actual.creditBottom, noRoom = actual.verseBlock.top - actual.subtitle.bottom < 8.75;
      assert.ok(Math.abs(clearance - phoneGap) < 0.75 || (noRoom && clearance >= 40), `${width}px: the phone verse keeps its restored sun clearance (${actual.visibleSunTop - actual.creditBottom}px versus ${phoneGap}px)`);
      assert.ok(actual.verse.every((line) => line.top >= 0 && line.top < actual.visibleHeight), `${width}px: all four verse lines remain visible`);
      assert.ok(Math.abs(actual.verseBlock.left - actual.h1Left) < 0.5, `${width}px: the phone verse keeps its existing left edge`);
    }
    assert.ok(["left", "start"].includes(actual.textAlign), `${width}px: the shared Dawn text alignment keeps copy on the left`);
    assert.deepEqual(actual.verse.map((line) => line.text), VERSE, `${width}px: all four requested verse lines`);
    assert.ok(actual.verse.every((line) => line.lines === 1), `${width}px: each verse line remains one line`);
    actual.verse.forEach((line, i) => {
      if (width < 900) assert.ok(Math.abs(line.left - actual.h1Left) < 0.5, `${width}px: verse ${i + 1} shares the heading's left edge`);
      else assert.equal(line.align, "left", `${width}px: verse ${i + 1} is left-aligned within the centred block`);
      if (i) assert.ok(line.top > actual.verse[i - 1].top, `${width}px: verse ${i + 1} follows its predecessor`);
    });
    assert.ok(actual.attribution.trim().startsWith("– Samuel Johnson, for Oliver Goldsmith’s The Traveler; or, a Prospect of Society (1764), 429–32."), `${width}px: the en-dash credit now cites lines 429–32`);
    assert.ok(actual.creditLeft > actual.h1Left, `${width}px: the attribution is indented past the verse lines`);
    assert.ok(Math.abs(actual.creditPadding - 2 * actual.creditFontSize) < 0.01, `${width}px: the credit keeps its 2em indent`);
    if (width < 900) assert.ok(Math.abs(actual.creditLeft - actual.h1Left - actual.creditPadding) < 0.5, `${width}px: the phone credit begins at its 2em indent`);
    for (const line of actual.creditLines) assert.ok(Math.abs(line.left - actual.creditBoxLeft - actual.creditPadding) < 0.5, `${width}px: every attribution line starts at the same indented margin (${JSON.stringify(actual.creditLines)})`);
    if (width === 320) assert.ok(actual.creditLines.length > 1, `${width}px: the alignment check really sees a wrapped attribution`);
    assert.equal(actual.citationStyle, "italic", `${width}px: the book title carries real typographic emphasis`);
    assert.equal(actual.pages, 1, `${width}px: exactly one sunrise pane`);
    assert.equal(actual.navPosition, "fixed", `${width}px: the standard fixed Dawn navbar`);
    assert.equal(actual.navTop, 0, `${width}px: the navbar is at the top of the sunset pane`);
    assert.equal(actual.mark, "auspol tracker", `${width}px: the shared wordmark is present`);
    assert.deepEqual(actual.navLinks, ["/#votes", "/polls/"], `${width}px: the standard votes and polls links`);
    assert.equal(actual.menuHidden, true, `${width}px: the menu is hidden at rest`);
    assert.equal(actual.expanded, "false", `${width}px: the burger starts closed`);
    assert.equal(actual.footer, false, `${width}px: no extra footer pane`);
    assert.match(actual.skyGradient, /gradient/, `${width}px: the Dawn sky is painted behind the text`);
    assert.ok(actual.stars > 0, `${width}px: the Hipparcos star canvas draws`);
    assert.ok(actual.overflow <= 0, `${width}px: no horizontal overflow (${actual.overflow})`);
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
      const haze = document.querySelector("#paint > .haze").getBoundingClientRect(), over = document.elementsFromPoint(innerWidth / 2, 4);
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
    /* the page runs on behind Safari's toolbar as the votes hero does, plain sky to 70px past the screen; below that lies
       the rest of the sun, over the fade and not under it, with room for the pull to lift it clear at any hour */
    const foot = await page.evaluate(() => {
      const hero = document.getElementById("top"), sunEl = document.getElementById("sun"), haze = document.querySelector("#paint > .haze"), sky = document.getElementById("sky").style;
      const P = Date.prototype, { getHours, getMinutes } = P, hours = [], px = (v) => parseFloat(v) || 0;
      P.getMinutes = () => 0;
      for (const h of [0, 6, 12, 18, 22]) {
        P.getHours = () => h; dispatchEvent(new Event("resize"));
        hours.push({ h, deep: px(getComputedStyle(hero).getPropertyValue("--deep")), hazeTop: haze.getBoundingClientRect().top, hazeEnd: haze.getBoundingClientRect().bottom - hero.getBoundingClientRect().bottom, rim: px(sky.getPropertyValue("--ty")) + sunEl.offsetWidth * 0.66 });
      }
      Object.assign(P, { getHours, getMinutes }); dispatchEvent(new Event("resize"));
      return { hours, h: innerHeight, range: document.documentElement.scrollHeight - innerHeight, reads: document.documentElement.classList.contains("reads"), behind: !!(haze.compareDocumentPosition(sunEl) & Node.DOCUMENT_POSITION_FOLLOWING), snap: getComputedStyle(document.documentElement).scrollSnapType };
    });
    assert.ok(foot.behind, `${width}px: the fade lies behind the sun`);
    if (bounce.coarse) {
      assert.ok(Math.abs(foot.range - 120) < 1, `${width}px: the page runs 120px past the screen, behind Safari's toolbar (${foot.range}px)`);
      for (const at of foot.hours) {
        assert.ok(at.hazeTop >= foot.h + 69, `${width}px at ${at.h}:00: what shows behind the toolbar is the sky itself, not the fade (${at.hazeTop} versus ${foot.h})`);
        assert.ok(at.deep >= at.rim + 39 && at.hazeEnd >= at.deep - 1, `${width}px at ${at.h}:00: the pull lifts the sun's rim clear of the toolbar, with sky under it (${JSON.stringify(at)})`);
        assert.ok(at.deep <= Math.max(at.rim + 41, 81), `${width}px at ${at.h}:00: and goes no further (${JSON.stringify(at)})`);
      }
      /* a drag that does reach Safari's own scroll still ends at the top */
      assert.equal(foot.reads, false, `${width}px: the copy fits the screen`);
      assert.match(foot.snap, /^y( mandatory)?$/, `${width}px: the top is the page's one resting place (${foot.snap})`);
      await page.evaluate(() => scrollTo({ top: 100, behavior: "instant" }));
      await page.waitForFunction(() => scrollY === 0, { timeout: 4000 }).catch(() => {});
      assert.equal(await page.evaluate(() => scrollY), 0, `${width}px: a page scrolled part-way comes back to its top`);
    }
    if (width < 900) {
      const small = await pullPage(page, 60), big = await pullPage(page, height * 0.6), flick = await pullPage(page, 40, { steps: 2, gap: 4 }), down = await pullPage(page, -120);
      assert.ok(small.held > 45 && small.held <= 60, `${width}px: the page follows a finger (${JSON.stringify(small)})`);
      assert.ok(big.held > big.furthest * 0.8 && big.peak <= big.furthest + 0.5, `${width}px: a long pull eases off at the whole sun (${JSON.stringify(big)})`);
      assert.ok(flick.peak > 25, `${width}px: a quick flick moves the page too (${JSON.stringify(flick)})`);
      for (const [name, at] of Object.entries({ small, big, flick, down }))
        assert.ok(Math.abs(at.rest) < 0.05 && !at.wrongWay && at.scrollY === 0 && !at.pulled, `${width}px: it springs back to the top and stays (${name}: ${JSON.stringify(at)})`);
      assert.ok(Math.abs(down.held) < 0.05, `${width}px: a drag the other way is left to the browser, for pull to refresh (${JSON.stringify(down)})`);
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    }
    await page.click("#burger");
    await page.waitForFunction(() => !document.querySelector("#menu").hidden);
    const opened = await page.evaluate(() => ({
      expanded: document.querySelector("#burger").getAttribute("aria-expanded"),
      numbered: document.querySelectorAll("#menu .menu-page-number").length,
      links: document.querySelectorAll("#menu li a").length,
      themeButtons: document.querySelectorAll("#menu .menu-theme-g button").length,
      smallest: Math.min(...[...document.querySelectorAll("#menu a, #menu button")].map((el) => Math.round(el.getBoundingClientRect().height))),
    }));
    assert.ok(opened.smallest >= 44, `${width}px: every row and button in the menu is at least 44px tall, not ${opened.smallest}`);
    assert.equal(opened.expanded, "true", `${width}px: the burger opens its menu with the correct aria state`);
    assert.ok(opened.numbered === opened.links && opened.links > 10, `${width}px: every page link gets its keyboard number`);
    assert.ok(opened.themeButtons >= 2, `${width}px: the shared theme selector is constructed`);
    await page.click('#menu .menu-theme-g button[data-theme="dark"]');
    const theme = await page.evaluate(() => ({
      selected: document.documentElement.dataset.theme,
      chosen: document.querySelector('#menu .menu-theme-g button[data-theme="dark"]').getAttribute("aria-pressed"),
      stored: localStorage.getItem("apt-theme"),
    }));
    assert.equal(theme.selected, "dark", `${width}px: the shared theme control changes the page theme`);
    assert.equal(theme.chosen, "true", `${width}px: the menu's Dark button is selected`);
    assert.equal(theme.stored, "dark", `${width}px: the default theme preference is stored by the existing control`);
    await page.keyboard.press("Escape");
    assert.equal(await page.$eval("#menu", (el) => el.hidden), true, `${width}px: Escape closes the menu`);
    assert.equal(await page.$eval("#burger", (el) => el.getAttribute("aria-expanded")), "false", `${width}px: Escape restores the burger's contracted state`);
    const nf = await page.$eval("meta[name=robots]", (el) => el.content);
    assert.equal(nf, "noindex", `${width}px: the error page must not be indexed`);
    assert.equal(await page.$("link[rel=canonical]"), null, `${width}px: no stand-in content-page canonical`);
    assert.equal(await page.$$eval('script[src*="gtm.js?id="]', (els) => els.length), 1, `${width}px: exactly one Google container script`);
    assert.equal(await page.evaluate(() => typeof window.gtag), "function", `${width}px: exactly one Google-tag initialiser`);
  }
  await page.evaluate(() => localStorage.setItem("apt-theme", "dark"));
  await page.reload({ waitUntil: "domcontentloaded" });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark", "the established Dawn theme preference is respected without adding a menu");
  assert.deepEqual(errors, [], "no browser errors while painting the 404's sky");
  console.log("PASS: Dawn 404 — real 404 status, shared sunrise, Georgia hero and four intact verses at 320, 390, 768 and 1440px");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
