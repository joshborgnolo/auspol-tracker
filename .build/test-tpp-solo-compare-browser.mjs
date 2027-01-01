#!/usr/bin/env node
/* Published figures and outside estimates each measure one contest. While either is on, the 2PP chart
   is the picked contest alone: the other contest's line, its ring, its end tag and its number in the
   readout go, and its reach no longer sets the axis. Both comparisons off brings it all back. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the 2PP comparison regression");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (file.endsWith("/")) file += "index.html";
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("content-type", MIME[path.extname(full)] || "application/octet-stream");
  fs.createReadStream(full).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });

try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const page = await browser.newPage(), errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewport(viewport);
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 2);
    await page.evaluate(() => document.querySelector("#tpp").scrollIntoView());

    const state = () => page.evaluate(() => {
      const svg = document.querySelector("#tpp-svg"), stroke = (el) => el.style.stroke;
      const lines = [...svg.querySelectorAll("path.series")].map(stroke);
      const ticks = [...svg.querySelectorAll("text")].map((t) => t.textContent.replace("%", "")).filter((t) => /^\d\d$/.test(t)).map(Number);
      return {
        rival: document.querySelector("#tpp-svg .pickend[aria-pressed=true]")?.dataset.pick,
        tags: [...svg.querySelectorAll(".pickend")].map((g) => g.dataset.pick).sort(),
        lnpLines: lines.filter((c) => c === "var(--lnp)").length, onLines: lines.filter((c) => c === "var(--on)").length,
        outside: lines.filter((c) => /--(kb|bt|kbsh)\)/.test(c)).length,
        lnpRings: [...svg.querySelectorAll("circle.series-dot")].filter((c) => stroke(c) === "var(--lnp)").length,
        top: Math.max(...ticks),
      };
    });
    /* a week's readout: arrow keys step back from today */
    const readout = async () => {
      await page.evaluate(() => document.querySelector("#tpp-svg").focus());
      for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowLeft");
      const r = await page.evaluate(() => [...document.querySelectorAll("#tpp-svg text.dt")].map((t) => [t.textContent, t.style.fill]));
      await page.keyboard.press("Escape");
      return r;
    };
    const flip = (id) => page.evaluate((id) => document.querySelector(id).click(), id);
    const pick = async (rival) => {
      /* the end tags switch the contest while both are drawn; the preference panel's switch works always */
      await page.evaluate((r) => {
        if (document.querySelector("#tpp-svg .pickend[aria-pressed=true]")?.dataset.pick === r) return;
        const tag = document.querySelector(`#tpp-svg .pickend[data-pick="${r}"]`);
        if (tag) tag.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        else for (let i = 0; i < 2 && document.querySelector("#tpp-svg .pickend[aria-pressed=true]")?.dataset.pick !== r; i++) document.querySelector("#flow-pop-contest").click();
      }, rival);
      await page.waitForFunction((r) => document.querySelector("#tpp-svg .pickend[aria-pressed=true]")?.dataset.pick === r, {}, rival);
    };
    const where = viewport.width + "px";

    /* Labor v Coalition, nothing compared: both contests, both tags, the ring */
    await pick("lnp");
    const plain = await state();
    assert.doesNotMatch(await page.evaluate(() => document.querySelector("#tpp-svg").textContent), /⇄/, where + ": no switch mark while both contests are drawn");
    assert.deepEqual(plain.tags, ["lnp", "on"], where + ": both end tags with no comparison");
    assert.ok(plain.lnpLines >= 1 && plain.onLines >= 1, where + ": both contests are drawn with no comparison");
    assert.equal(plain.lnpRings, 1, where + ": the 2025 count's ring");
    const plainRead = await readout();
    assert.ok(plainRead.some(([, fill]) => fill === "var(--on)"), where + ": the readout gives the other contest with no comparison");

    for (const id of ["#cmp-ext", "#cmp-pub"]) {
      await flip(id);
      const s = await state();
      assert.deepEqual(s.tags, ["lnp"], where + " " + id + ": only the picked contest's tag");
      assert.equal(s.onLines, 0, where + " " + id + ": no One Nation line beside the Coalition's comparison");
      assert.ok(s.lnpLines >= 1, where + " " + id + ": the Coalition line stays");
      if (id === "#cmp-ext") assert.ok(s.outside >= 1, where + ": the outside estimates are drawn");
      assert.ok(s.top < plain.top, where + " " + id + ": the axis no longer reaches for One Nation's 2025 highs (" + s.top + " v " + plain.top + ")");
      const read = await readout();
      assert.ok(!read.some(([, fill]) => fill === "var(--on)"), where + " " + id + ": no unnamed One Nation figure in the readout");
      await flip(id);
      const back = await state();
      assert.deepEqual(back, plain, where + " " + id + ": turning it off brings back the chart as it was");
    }

    /* Labor v One Nation, with outside estimates: no Coalition line and no Coalition ring */
    await pick("on");
    const onPlain = await state();
    assert.ok(onPlain.lnpLines >= 1 && onPlain.lnpRings === 1, where + ": the Coalition line and ring under One Nation with no comparison");
    await flip("#cmp-ext");
    const onExt = await state();
    assert.equal(onExt.rival, "on", where + ": still Labor v One Nation");
    assert.deepEqual(onExt.tags, ["on"], where + ": only One Nation's tag");
    assert.equal(onExt.lnpLines, 0, where + ": no Coalition line beside One Nation's comparison");
    assert.equal(onExt.lnpRings, 0, where + ": no Coalition count ring beside One Nation's comparison");
    assert.ok(onExt.onLines >= 1 && onExt.outside >= 1, where + ": One Nation's line and Bonham's shadow estimate stay");
    const onRead = await readout();
    assert.ok(!onRead.some(([, fill]) => fill === "var(--lnp)"), where + ": no unnamed Coalition figure in the readout");
    /* the one tag is the switch while comparing (⇄, as on the Sankey), and the comparison goes with it */
    const sole = await page.evaluate(() => { const g = document.querySelector("#tpp-svg .pickend"); return { text: g.textContent, aria: g.getAttribute("aria-label"), mode: document.querySelector("#tpp-fig .tip").textContent }; });
    assert.match(sole.text, /⇄/, where + ": the sole tag shows the switch mark");
    assert.equal(sole.aria, "Switch to Labor v Coalition", where + ": the sole tag says what it switches to");
    assert.match(sole.mode, /Labor v One Nation, tap the tag to switch/, where + ": the readout says the tag switches");
    await page.evaluate(() => document.querySelector("#tpp-svg .pickend").dispatchEvent(new MouseEvent("click", { bubbles: true })));
    await page.waitForFunction(() => document.querySelector("#tpp-svg .pickend[aria-pressed=true]")?.dataset.pick === "lnp");
    assert.equal(await page.evaluate(() => document.querySelector("#cmp-ext").getAttribute("aria-checked")), "true", where + ": the comparison stays on through the switch");
    assert.match(await page.evaluate(() => document.querySelector("#ext-key").textContent), /Bowe/, where + ": the key moves to the Coalition's outside estimates");
    const switched = await state();
    assert.equal(switched.onLines, 0, where + ": the switch keeps the chart to one contest");
    assert.ok(switched.lnpLines >= 1 && switched.lnpRings === 1, where + ": the Coalition line and its ring are back with its contest");
    await flip("#cmp-ext");
    assert.deepEqual(await state(), plain, where + ": all comparisons off is the plain chart again");

    assert.deepEqual(errors, [], where + ": no page errors");
    await page.close();
  }
  console.log("PASS: a published or outside comparison leaves the 2PP chart to the picked contest, axis, readout and tags included, and the other contest returns when both are off");
} finally {
  await browser.close();
  server.close();
}
