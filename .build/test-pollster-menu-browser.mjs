// The polls table's pollster menu hangs a firm's other series under the firm (owner's call, 29 Dec 2026): straight after
// it, indented, behind a drawn grey L. Only pooled, MRP, SMS and exit-poll series nest, never under a firm that isn't
// listed; the option's words, what choosing it shows and the keys are as they were. The menu stays open for a second choice (the
// same night). The closed button names a lone series in full where there's room (owner's call, 30 Dec); "Resolve+" is
// for several of a firm's series together, or for a lone one that wouldn't fit.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let name = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (name.endsWith("/")) name += "index.html";
  const file = path.join(ROOT, name);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--disable-background-networking"] });
const KIND = / \((pooled|MRP|SMS|exit)\)$/, button = "#house ~ .fd-trigger";
const menu = (page) => page.$$eval("#house-pop .fd-opt", (os) => os.map((o) => ({ value: o.dataset.value, text: o.textContent, nest: o.dataset.nest || "" })));

/* every list the table can offer: a series is nested exactly when its firm is listed, in one run straight under it */
function check(list, where) {
  const values = new Set(list.map((o) => o.value));
  list.forEach((o, i) => {
    const firm = KIND.test(o.value) ? o.value.replace(KIND, "") : null;
    if (!firm || !values.has(firm)) return assert.equal(o.nest, "", `${where}: ${o.value} stands on its own`);
    let above = i - 1;
    while (list[above].nest) above--;
    assert.equal(list[above].value, firm, `${where}: ${o.value} hangs under ${firm}`);
    assert.equal(o.nest, list[i + 1]?.nest ? "mid" : "last", `${where}: ${o.value}'s line runs on only where another series follows`);
  });
}
try {
  for (const width of [320, 390, 1280]) {
    const small = width < 640, page = settled(await browser.newPage()), errors = [];
    page.setDefaultTimeout(45000);
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.setViewport({ width, height: 844, isMobile: small, hasTouch: small });
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "load" });
    await page.waitForSelector("tr.poll");
    let nested = 0, alone = 0;
    for (const cycle of ["current", "all"]) {
      await page.select("#cycle", cycle);
      await page.waitForFunction(() => { const l = document.querySelector("#list"); return !l.hasAttribute("aria-busy") && !l.textContent.includes("Loading "); });
      await page.$eval(button, (b) => b.click());
      for (const facet of await page.$$eval("#tabs button", (bs) => bs.map((b) => b.dataset.f))) {
        await page.evaluate((f, button) => {
          document.querySelector(`#tabs [data-f=${f}]`).click();
          if (document.querySelector("#house-pop").hidden) document.querySelector(button).click();
        }, facet, button);
        const list = await menu(page);
        check(list, `${width}px, ${cycle}, ${facet}`);
        nested += list.filter((o) => o.nest).length;
        alone += list.filter((o) => KIND.test(o.value) && !o.nest).length;
      }
      await page.$eval("#tabs [data-f=primary]", (b) => b.click());
      if (await page.$eval("#house-pop", (p) => p.hidden)) await page.$eval(button, (b) => b.click());
      const list = await menu(page), at = (v) => list.findIndex((o) => o.value === v);
      assert.equal(at("Resolve (pooled)"), at("Resolve") + 1, `${cycle}: Resolve's quarterly comes straight after Resolve`);
      if (cycle === "all") {
        for (const v of ["Ipsos (Fairfax)", "Ipsos (online and phone)", "YouGov Galaxy", "Gallup", "Nielsen"]) assert.equal(list[at(v)].nest, "", `${v} is an entry of its own`);
        assert.ok(at("YouGov Galaxy (exit)") === at("YouGov Galaxy") + 1, "YouGov Galaxy's exit poll is under YouGov Galaxy");
      }
      const drawn = await page.$eval('#house-pop [data-value="Resolve (pooled)"]', (o) => {
        const l = getComputedStyle(o, "::before"), firm = o.previousElementSibling, r = document.createRange(), pop = document.querySelector("#house-pop");
        r.selectNodeContents(o); const text = r.getBoundingClientRect().left; r.selectNodeContents(firm);
        return { words: l.content, left: l.borderLeftWidth, foot: l.borderBottomWidth, colour: l.borderLeftColor, indent: text - r.getBoundingClientRect().left,
          clear: text - o.getBoundingClientRect().left - parseFloat(l.left) - parseFloat(l.width), tall: o.offsetHeight, firmTall: firm.offsetHeight, fits: pop.scrollWidth <= pop.clientWidth, name: o.textContent };
      });
      assert.equal(drawn.words, '""', "the line is drawn, with nothing in it to read out");
      assert.ok(parseFloat(drawn.left) > 0 && parseFloat(drawn.foot) > 0 && !/, 0\)$/.test(drawn.colour), "an L: an upright and a foot, in a colour that shows");
      assert.ok(drawn.indent >= 16 && drawn.clear >= 4, `the series is set in from its firm, clear of the line (${drawn.indent}, ${drawn.clear})`);
      assert.ok(drawn.tall >= 28 && drawn.fits, "it is as tall to tap as any entry, and the menu needs no sideways scroll");
      assert.match(drawn.name, /^Resolve \(quarterly[,)]/, "the entry still says its whole name");
      assert.equal(await page.$$eval("#house-pop .fd-opt:not([data-nest])", (os) => os.filter((o) => getComputedStyle(o, "::before").content !== "none").length), 0, "no line before a firm");

      /* typing a name finds the firm first and its series next; the arrow keys step into the family */
      await page.$eval('#house-pop [data-value=""]', (o) => o.focus());
      const on = () => page.evaluate(() => document.activeElement.dataset.value);
      await page.keyboard.type("resolve");
      assert.equal(await on(), "Resolve", "a typed name goes to the firm");
      await page.keyboard.press("ArrowDown");
      assert.equal(await on(), "Resolve (pooled)", "the arrow goes on to its series");
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => !document.querySelector("#list").hasAttribute("aria-busy"));
      const label = () => page.$eval(button, (b) => b.textContent.trim()), ticked = () => page.$$eval('#house-pop [aria-selected="true"]', (os) => os.map((o) => o.textContent));
      const choose = async (v) => {
        await page.$eval(`#house-pop [data-value="${v}"]`, (o) => o.click());
        await page.waitForFunction(() => !document.querySelector("#list").hasAttribute("aria-busy"));
      };
      /* (with every term listed the name has its years, which go first; at 320 even the bare name would push the date switch off the line) */
      const name = width === 320 ? "Resolve+" : width === 1280 && cycle === "all" ? "Resolve (quarterly, 2021–)" : "Resolve (quarterly)";
      assert.equal(await label(), name, `${width}px: the button names a lone series in full where it fits`);
      const line = await page.evaluate(() => {
        const box = (e) => e.getBoundingClientRect(), bar = document.querySelector("#house").closest(".pick"), t = bar.querySelector(".fd-text");
        return { cut: t.scrollWidth > t.clientWidth + 1, over: box(bar).right > box(bar.parentElement).right + 0.5, wraps: box(document.querySelector("#sort-by")).top > box(bar).bottom };
      });
      assert.deepEqual(line, { cut: false, over: false, wraps: false }, `${width}px: and the name is whole, with the date switch beside it`);
      /* with no room, the firm and a plus */
      const tight = await page.evaluate(() => {
        const pick = document.querySelector("#house").closest(".pick"); pick.style.maxWidth = "110px"; pick.style.overflow = "hidden"; dispatchEvent(new Event("resize"));
        const said = pick.querySelector(".fd-text").textContent; pick.style.maxWidth = pick.style.overflow = ""; dispatchEvent(new Event("resize"));
        return [said, pick.querySelector(".fd-text").textContent];
      });
      assert.deepEqual(tight, ["Resolve+", name], `${width}px: shortened only while there is no room`);
      const said = await ticked();
      assert.ok(said.length === 1 && /^Resolve \(quarterly[,)]/.test(said[0]), `the menu, still open, ticks the series under its whole name (${said})`);
      assert.ok(await page.$$eval("tr.poll .expand", (bs) => bs.length && bs.every((b) => b.textContent.includes("Resolve (quarterly)"))), "a series chosen shows that series alone");
      await choose("Resolve");
      assert.equal((await ticked()).length, 2, "a second choice joins the first");
      assert.equal(await label(), "Resolve+", "a firm's series together are the firm and a plus");
      await choose("Resolve (pooled)");
      assert.match(await label(), /^Resolve(?! \(quarterly|\+)/, "the firm's main series alone has no plus");
      assert.ok(await page.$$eval("tr.poll .expand", (bs) => bs.length && !bs.some((b) => b.textContent.includes("quarterly"))), "a firm chosen shows its main series alone, as before");
      /* a seat model alone, cut short, must not read as the firm's ordinary polls */
      await choose("Resolve");
      await choose("RedBridge/Accent (MRP)");
      const mrp = await label();
      assert.ok(width === 1280 ? mrp.startsWith("RedBridge/Accent (MRP") : mrp === "RedBridge/Accent+", `${width}px: RedBridge/Accent's MRP alone says so (${mrp})`);
      await choose("");
      assert.equal(await label(), await page.$eval('#house-pop [data-value=""]', (o) => o.textContent), "back to every pollster");
    }
    assert.ok(nested >= 40, `the menus do nest (${nested})`);
    assert.ok(alone >= 1, `and one whose firm isn't in the list stands alone (${alone})`);
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log("PASS: the pollster menu hangs each firm's other series under the firm, and nothing else about it changes");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
