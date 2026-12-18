import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const puppeteer = require("puppeteer-core");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = new URL(req.url, "http://localhost").pathname;
  if (file.endsWith("/")) file += "index.html";
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", types[path.extname(full)] || "application/octet-stream");
  fs.createReadStream(full).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new" });
try {
  for (const width of [1280, 390, 320]) {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewport({ width, height: 900 });
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "networkidle0" });
    await page.waitForSelector("#hero-grp-sel + .fd-trigger, .hero-voters .fd-trigger", { timeout: 15000 });
    const choose = (selectId, group) => page.evaluate((id, value) => {
      const trigger = document.getElementById(id).closest(".pick").querySelector(".fd-trigger");
      if (trigger.getAttribute("aria-expanded") !== "true") trigger.click();
      const option = [...document.querySelectorAll(`#${id}-pop .fd-opt`)].find((el) => el.dataset.value === value);
      if (!option) throw new Error(`${id}: missing option ${value}`);
      option.click();
    }, selectId, group);
    const read = () => page.evaluate(() => ({
      hero: [...document.querySelectorAll("#pv .pr")].map((el) => ({ party: el.dataset.k, figure: el.querySelector(".pval .rv")._t.textContent, rank: el.querySelector(".pn .sr").textContent })),
      chart: document.getElementById("votes-svg").innerHTML,
      note: document.getElementById("votes-src").textContent,
      controls: ["hero-grp-sel", "grp-sel"].map((id) => ({ id, value: document.getElementById(id).value })),
    }));

    const initial = await read();
    await choose("hero-grp-sel", "Retired");
    await page.waitForFunction((before) => document.querySelector("#pv [data-k='lnp'] .pval .sr").textContent !== before, {}, initial.hero[0].figure);
    const heroRetired = await read();
    assert.notDeepEqual(heroRetired.hero, initial.hero, `${width}px: the hero selector changes the hero's model`);
    assert.deepEqual(heroRetired.chart, initial.chart, `${width}px: that choice leaves the chart pane's series alone`);

    await choose("grp-sel", "Women");
    await page.waitForFunction((before) => document.getElementById("votes-svg").innerHTML !== before, {}, heroRetired.chart);
    const chartWomen = await read();
    assert.deepEqual(chartWomen.hero, heroRetired.hero, `${width}px: choosing a different chart subgroup cannot overwrite the hero`);
    assert.notEqual(chartWomen.chart, heroRetired.chart, `${width}px: the chart has its own subgroup series`);

    const overlayBefore = await page.evaluate(() => {
      const trigger = document.querySelector(".hero-voters .fd-trigger");
      if (trigger.getAttribute("aria-expanded") !== "true") trigger.click();
      const popup = document.getElementById("hero-grp-sel-pop"), rect = popup.getBoundingClientRect(), anchor = trigger.getBoundingClientRect();
      const target = innerHeight;
      document.scrollingElement.scrollTop = target;
      return { top: rect.top, left: rect.left, right: rect.right, menuWidth: rect.width, triggerLeft: anchor.left, triggerRight: anchor.right,
        target, position: getComputedStyle(popup).position, background: getComputedStyle(popup).backgroundColor };
    });
    await page.waitForFunction(() => scrollY === innerHeight, { timeout: 5000 });
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const overlayAfter = await page.evaluate(() => {
      const popup = document.getElementById("hero-grp-sel-pop"), rect = popup.getBoundingClientRect();
      const backdrop = document.getElementById("hv-twin"), bounds = backdrop.getBoundingClientRect(), style = getComputedStyle(backdrop);
      return { top: rect.top, left: rect.left, right: rect.right, position: getComputedStyle(popup).position,
        background: getComputedStyle(popup).backgroundColor,
        backdrop: { top: bounds.top, left: bounds.left, right: bounds.right, width: rect.width, height: rect.height,
          backdropWidth: bounds.width, backdropHeight: bounds.height, opacity: style.opacity,
          background: style.backgroundColor, hasSky: !!backdrop.querySelector(".tsky") }, scroll: scrollY };
    });
    assert.ok(overlayBefore.menuWidth < width, `${width}px: the submenu retains its intrinsic width rather than becoming viewport-wide (${overlayBefore.menuWidth})`);
    assert.ok(overlayBefore.left >= 0 && overlayBefore.right <= width, `${width}px: the entire submenu is on-screen (${overlayBefore.left}–${overlayBefore.right})`);
    assert.ok(Math.abs(overlayBefore.left - overlayBefore.triggerLeft) < 1 || Math.abs(overlayBefore.right - overlayBefore.triggerRight) < 1,
      `${width}px: an edge of the submenu aligns with its selector (${JSON.stringify(overlayBefore)})`);
    assert.equal(overlayBefore.position, "fixed", `${width}px: the opened submenu has a fixed viewport position over the content`);
    assert.equal(overlayAfter.position, "fixed", `${width}px: that position remains fixed while the page scrolls`);
    assert.ok(Math.abs(overlayAfter.top - overlayBefore.top) < 1, `${width}px: text scrolls beneath the submenu instead of carrying it off-screen (${overlayBefore.top} → ${overlayAfter.top})`);
    assert.ok(Math.abs(overlayAfter.left - overlayBefore.left) < 1 && Math.abs(overlayAfter.right - overlayBefore.right) < 1,
      `${width}px: the submenu's horizontal position remains anchored as text scrolls underneath`);
    assert.equal(overlayAfter.scroll, overlayBefore.target, `${width}px: the background content really did scroll`);
    assert.equal(overlayAfter.background, "rgba(0, 0, 0, 0)", `${width}px: the submenu is transparent to its separate sky/night layer`);
    assert.ok(overlayAfter.backdrop.hasSky, `${width}px: the menu's separate backdrop carries the sky`);
    assert.equal(overlayAfter.backdrop.opacity, "1", `${width}px: the separate backdrop is visible while the menu is open`);
    assert.notEqual(overlayAfter.backdrop.background, "rgba(0, 0, 0, 0)", `${width}px: the separate backdrop has an opaque night ground`);
    assert.ok(Math.abs(overlayAfter.backdrop.top - overlayAfter.top) < 1 && Math.abs(overlayAfter.backdrop.left - overlayAfter.left) < 1,
      `${width}px: the backdrop's top-left edge covers the menu after scrolling`);
    assert.equal(overlayAfter.backdrop.right, overlayAfter.right, `${width}px: the backdrop and menu share the right edge`);
    assert.ok(Math.abs(overlayAfter.backdrop.backdropWidth - overlayAfter.backdrop.width) < 1 && Math.abs(overlayAfter.backdrop.backdropHeight - overlayAfter.backdrop.height) < 1,
      `${width}px: the sky/night layer covers the whole menu, rather than showing the page through gaps`);
    await page.evaluate(() => { const trigger = document.querySelector(".hero-voters .fd-trigger"); if (trigger.getAttribute("aria-expanded") === "true") trigger.click(); });
    await page.evaluate(() => document.scrollingElement.scrollTop = 0);
    await page.waitForFunction(() => scrollY === 0);
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

    await choose("hero-grp-sel", "Gen Z");
    await page.waitForFunction((before) => document.querySelector("#pv [data-k='lnp'] .pval .sr").textContent !== before, {}, chartWomen.hero[0].figure);
    await page.waitForFunction(() => !document.getElementById("pv").classList.contains("live"));
    const genZ = await read();
    const menuStyle = await page.evaluate(async () => {
      const trigger = document.querySelector("#hero-grp-sel").closest(".pick").querySelector(".fd-trigger");
      trigger.click();
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const popup = document.querySelector("#hero-grp-sel-pop");
      const option = popup.querySelector('.fd-opt[aria-selected="true"]');
      const backdrop = document.getElementById("hv-twin"), backdropStyle = getComputedStyle(backdrop);
      return { background: getComputedStyle(popup).backgroundColor,
        backdropBackground: backdropStyle.backgroundColor,
        backdropOpacity: backdropStyle.opacity, backdropOn: backdrop.classList.contains("on"),
        colour: getComputedStyle(option).color, popupColour: getComputedStyle(popup).color,
        pageInk: getComputedStyle(document.body).color,
        triggerBackground: getComputedStyle(trigger).backgroundColor, pageWidth: document.documentElement.scrollWidth,
        shadow: getComputedStyle(popup).boxShadow, border: getComputedStyle(popup).borderTopWidth };
    });
    assert.equal(menuStyle.background, "rgba(0, 0, 0, 0)", `${width}px: the transparent submenu carries its clipped sky/night layer`);
    assert.ok(menuStyle.backdropOn, `${width}px: the sky/night layer is enabled`);
    assert.equal(menuStyle.backdropOpacity, "1", `${width}px: that layer is visible`);
    assert.notEqual(menuStyle.backdropBackground, "rgba(0, 0, 0, 0)", `${width}px: that layer has an opaque night ground`);
    assert.equal(menuStyle.colour, menuStyle.popupColour, `${width}px: the selected option inherits that readable ink`);
    assert.equal(menuStyle.triggerBackground, "rgba(0, 0, 0, 0)", `${width}px: the low-key selector itself stays clear against the sky`);
    assert.ok(menuStyle.pageWidth <= width, `${width}px: the open submenu creates no horizontal document overflow (${menuStyle.pageWidth})`);
    assert.equal(menuStyle.shadow, "none", `${width}px: the submenu has no white-panel shadow`);
    assert.equal(menuStyle.border, "0px", `${width}px: the submenu has no panel edge`);
    await page.evaluate(() => { const trigger = document.querySelector(".hero-voters .fd-trigger"); if (trigger.getAttribute("aria-expanded") === "true") trigger.click(); });
    const greens = genZ.hero.find((row) => row.party === "grn");
    assert.ok(greens, `${width}px: Greens have a hero row for Gen Z`);
    assert.ok(/ranked (?:equal )?1:/.test(greens.rank), `${width}px: Greens rank first for Gen Z, not fourth on the all-voters ranking (${greens.rank})`);
    for (const row of genZ.hero) {
      const next = [...genZ.hero].filter((candidate) => candidate.party !== row.party && Number(candidate.figure) > Number(row.figure));
      assert.ok(next.every((candidate) => Number(candidate.rank.match(/\d+/)?.[0]) <= Number(row.rank.match(/\d+/)?.[0])), `${width}px: every party ranking matches the selected cohort's figures (${row.party}; ${JSON.stringify(genZ.hero)})`);
    }
    const genZChartAfter = (await read()).hero;
    assert.deepEqual(genZChartAfter, genZ.hero, `${width}px: Gen Z remains separate from the chart's Women selection`);
    const ranksFont = await page.evaluate(() => ({ selected: getComputedStyle(document.querySelector(".now-title-row .hero-voters .fd-trigger")).fontSize,
      prefix: getComputedStyle(document.querySelector(".now-title-row .hero-voters .pl")).fontSize }));
    assert.equal(ranksFont.selected, ranksFont.prefix, `${width}px: subgroup choice matches the Among prefix's point size (${ranksFont.selected} vs ${ranksFont.prefix})`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px: no horizontal overflow with both controls`);
    assert.deepEqual(errors, [], `${width}px: no script errors across independent selectors`);

    await page.close();
  }
  console.log("PASS: independent hero and chart subgroup controls, subgroup-correct Greens rank for Gen Z, and matching small dropdown type");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
