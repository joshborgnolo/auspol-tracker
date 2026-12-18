import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { buildDawn } from "../../.build/dawn/build.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const out = await fs.mkdtemp(path.join(os.tmpdir(), "dawn-poll-controls-"));
let browser;
let server;
const errors = [];
const near = (a, b, label, tolerance = 0.75) => assert.ok(Math.abs(a - b) <= tolerance, `${label}: ${a} vs ${b}`);
const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const centre = (r) => r.top + r.height / 2;

try {
  await fs.mkdir(path.join(out, "assets", "fonts"), { recursive: true });
  const font = (await fs.readdir(path.join(ROOT, "assets", "fonts"))).find((name) => /^commissioner-latin\.[0-9a-f]+\.woff2$/.test(name));
  assert.ok(font, "Commissioner font is available");
  await fs.copyFile(path.join(ROOT, "assets", "fonts", font), path.join(out, "assets", "fonts", font));
  await buildDawn({ root: out, assets: path.join(ROOT, ".build", "newtracker", "assets") });
  const mime = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2" };
  server = createServer(async (req, res) => {
    try {
      let pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
      if (pathname.endsWith("/")) pathname += "index.html";
      const content = await fs.readFile(path.join(out, pathname));
      res.writeHead(200, { "content-type": mime[path.extname(pathname)] || "application/octet-stream" });
      res.end(content);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });

  for (const width of [390, 414]) {
    const page = await browser.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewport({ width, height: 900, isMobile: true, hasTouch: true });
    await page.goto(`http://127.0.0.1:${port}/polls/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".tabs button[data-f=twopp]");
    await page.$eval(".tabs button[data-f=twopp]", (button) => button.click());
    await page.waitForFunction(() => document.body.dataset.f === "twopp");
    await page.evaluate(() => document.fonts.ready);
    await page.$eval("#count", (node) => { node.textContent = "4,022 polls"; });
    const geom = await page.evaluate(() => {
      const box = (selector) => {
        const r = document.querySelector(selector).getBoundingClientRect();
        return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
      };
      return { basis: box(".basis-pick"), rival: box(".rival-pick"), count: box(".count"), ctl: box(".ctl"), scrollWidth: document.documentElement.scrollWidth };
    });
    near(centre(geom.basis), centre(geom.rival), `${width}: basis and rival share a line`);
    near(centre(geom.rival), centre(geom.count), `${width}: rival and count share a line`);
    near(geom.count.right, geom.ctl.right, `${width}: count is right-aligned`, 0.1);
    assert.ok(geom.count.left - geom.rival.right > 1, `${width}: a long count has a gap after the rival`);
    assert.ok(geom.scrollWidth <= width, `${width}: long count does not overflow horizontally`);
    await page.close();
  }

  for (const width of [320, 360, 375]) {
    const page = await browser.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewport({ width, height: 900, isMobile: true, hasTouch: true });
    await page.goto(`http://127.0.0.1:${port}/polls/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".tabs button[data-f=twopp]");
    await page.$eval(".tabs button[data-f=twopp]", (button) => button.click());
    await page.waitForFunction(() => document.body.dataset.f === "twopp");
    await page.evaluate(() => document.fonts.ready);
    await page.$eval("#count", (node) => { node.textContent = "4,022 polls"; });
    const result = await page.evaluate(() => {
      const rect = (selector) => {
        const r = document.querySelector(selector).getBoundingClientRect();
        return { top: r.top, left: r.left, right: r.right, bottom: r.bottom };
      };
      const count = document.querySelector(".count");
      return { boxes: [rect(".basis-pick"), rect(".rival-pick"), rect(".count")], scrollWidth: document.documentElement.scrollWidth, alignment: getComputedStyle(count).textAlign };
    });
    assert.ok(result.scrollWidth <= width, `${width}: natural wrapping must not overflow`);
    assert.ok(result.boxes.every((a, i) => result.boxes.slice(i + 1).every((b) => !overlaps(a, b))), `${width}: control boxes do not overlap`);
    assert.equal(result.alignment, "right", `${width}: count stays right-aligned when it wraps`);
    await page.close();
  }

  const page = await browser.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`http://127.0.0.1:${port}/polls/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".tabs button[data-f=twopp]");
  await page.$eval(".tabs button[data-f=twopp]", (button) => button.click());
  await page.waitForFunction(() => document.body.dataset.f === "twopp");
  const desktop = await page.evaluate(() => ({
    gap: getComputedStyle(document.querySelector(".basis-pick .vote-flip")).gap,
    columnGap: getComputedStyle(document.querySelector(".ctl")).columnGap,
  }));
  assert.equal(desktop.gap, "6px", "desktop basis-control spacing is unchanged");
  assert.equal(desktop.columnGap, "12px", "desktop control-column spacing is unchanged");
  await page.setViewport({ width: 390, height: 900, isMobile: true, hasTouch: true });
  await page.$eval(".tabs button[data-f=primary]", (button) => button.click());
  await page.waitForFunction(() => document.body.dataset.f === "primary");
  const primary = await page.evaluate(() => ({
    basisHidden: document.querySelector(".basis-pick").hidden,
    countMargin: getComputedStyle(document.querySelector(".count")).marginLeft,
  }));
  assert.equal(primary.basisHidden, true, "2PP controls stay hidden on the primary facet");
  assert.equal(primary.countMargin, "0px", "another facet's count keeps its original layout");
  await page.close();
  assert.deepEqual(errors, [], "the rendered page reports no script errors");
  console.log("dawn-poll-controls: ok (390/414 long-count rows, smaller-phone wrapping, desktop and other facets)");
} finally {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  await fs.rm(out, { recursive: true, force: true });
}
