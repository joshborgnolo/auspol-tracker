import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

/* Measure the visible presentation, not the original retained for the full
   note: a fitting caption keeps its own text; an overrun reveals it on request. */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
for (const [route, file] of [["/", "index.html"], ["/decidedness/", "decidedness/index.html"], ["/past-cycles/", "past-cycles/index.html"], ["/public-opinion/", "public-opinion/index.html"]]) {
  const built = fs.readFileSync(path.join(ROOT, file), "utf8");
  assert.equal(built.split("const CHART_NOTE_SELECTORS = {").length - 1, 1, `${route}: the shared caption fitter is emitted exactly once`);
  assert.ok(!built.includes("/*{{CAPTIONFIT}}*/"), `${route}: its caption-fit placeholder is filled`);
}
const require = createRequire(import.meta.url);
const puppeteer = require("puppeteer-core");
const mime = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".css": "text/css", ".png": "image/png", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", mime[path.extname(f)] || "application/octet-stream");
  fs.createReadStream(f).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new" });
let checked = 0, disclosed = 0;

const MEASURE = `(sel) => {
  const el = document.querySelector(sel);
  if (!el) return null;
  let short = el.nextElementSibling;
  while (short && !short.classList.contains("caption-short")) short = short.nextElementSibling;
  const shown = short && !short.hidden ? short : el;
  const css = getComputedStyle(shown), line = parseFloat(css.lineHeight) || parseFloat(css.fontSize) * 1.5;
  return {
    lines: shown.getClientRects().length ? Math.ceil(shown.getBoundingClientRect().height / line - 0.02) : 0,
    text: shown.innerText.replace(/\\s+/g, " ").trim(),
    fullText: el.dataset.fullNote || "",
    condensed: el.dataset.condensed === "true",
    fullHidden: el.hidden, shortHidden: short ? short.hidden : null,
    moreText: short ? short.querySelector(".caption-toggle")?.textContent : null,
    live: shown.getAttribute("aria-live"),
    sourceLive: el.getAttribute("aria-live"),
    lessHidden: short?.nextElementSibling?.classList.contains("caption-less") ? short.nextElementSibling.hidden : null
  };
}`;
async function measure(page, selector) {
  return page.evaluate(new Function("sel", "return (" + MEASURE + ")(sel)"), selector);
}
async function settle(page) {
  await page.evaluate(() => document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
}
async function checkCaption(page, selector, label, roundTrip = true) {
  const out = await measure(page, selector);
  assert.ok(out, `${label}: caption exists`);
  assert.ok(out.lines >= 1 && out.lines <= 3, `${label}: ${JSON.stringify(out)}`);
  assert.ok(out.fullText, `${label}: current full text is retained`);
  if (!out.condensed) {
    assert.equal(out.text, out.fullText, `${label}: fitting text stays verbatim`);
    assert.equal(out.fullHidden, false, `${label}: original remains visible`);
  } else {
    assert.equal(out.fullHidden, true, `${label}: the full original is replaced by its short view when closed`);
    assert.ok(out.text.length < out.fullText.length + " Full note".length, `${label}: the summary is shorter`);
    assert.equal(out.moreText, "Full note", `${label}: full note has a named control`);
    assert.equal(out.live, out.sourceLive, `${label}: the summary retains the source's live-announcement contract`);
  }
  checked++;
  if (out.condensed && roundTrip) {
    await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      let sibling = el.nextElementSibling;
      while (sibling && !sibling.classList.contains("caption-short")) sibling = sibling.nextElementSibling;
      sibling.querySelector(".caption-toggle").focus();
    }, selector);
    await page.keyboard.press("Enter");
    const opened = await measure(page, selector);
    assert.equal(opened.fullHidden, false, `${label}: Enter reveals the full original`);
    assert.equal(opened.shortHidden, true, `${label}: the short view closes`);
    assert.equal(opened.lessHidden, false, `${label}: Less is offered`);
    assert.ok(opened.lines >= 1, `${label}: the expanded full note is readable`);
    await page.keyboard.press("Enter");
    const closed = await measure(page, selector);
    assert.equal(closed.fullHidden, true, `${label}: Enter restores the three-line summary`);
    assert.ok(closed.lines <= 3, `${label}: the closed note stays within three lines`);
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "Full note", `${label}: focus returns to Full note`);
    disclosed++;
  }
  return out;
}
async function openRoute(route, width, wait = null) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.setViewport({ width, height: 900 });
  await page.goto(`http://127.0.0.1:${server.address().port}${route}`, { waitUntil: "domcontentloaded" });
  if (wait) await page.waitForSelector(wait, { timeout: 20000 });
  await settle(page);
  return { page, errors };
}

const routes = [
  ["/decidedness/", "#undecided-src,#soft-src,#party-src,#age-src,#party .sp-key:not(.caption-short),#age .sp-key:not(.caption-short)", "#undecided-src"],
  ["/past-cycles/", "section[data-key] .src:not(.caption-short)", "section[data-key] .src"],
  ["/leadership-ratings/", "#ratings-src,#ppm-src,#fav-src", "#ratings-src"],
  ["/mood/", "#direction > .wrap > .src:not(.caption-short),#trust > .wrap > .src:not(.caption-short),#life > .wrap > .src:not(.caption-short),#cohesion > .wrap > .src:not(.caption-short)", "#direction .src"],
  ["/issues/", "#priorities > .wrap > .src:not(.caption-short),#ownership > .wrap > .src:not(.caption-short),#ownership-history-src,#over-time-src", "#priorities .src"],
  ["/demographics/", "section.chart-panel > .wrap > .src:not(.caption-short):not(.st-key),#shifts-src", "#shifts-src"],
  ["/aes-trends/", "section[data-sec=aes] .src:not(.caption-short)", "section[data-sec=aes] .src"],
  ["/poll-disagreement/", "#split-src,#spread-src,#leans-src", "#split-src"],
  ["/polls-vs-results/", "#elections-src", "#elections-src"],
  ["/vote-switching/", "#sw-note,#flows > .src:not(.caption-short),#on-src,#kept-src,#gone-src", "#sw-note"],
  ["/preference-flows/", "#over-src,#counts-src,#record-src,#drift-src", "#over-src"],
  ["/electoral-map/", "#dm-notes > .lg-note:not(.caption-short),#dm-notes > .lg-dn:not(.caption-short)", "#em-close button"],
  ["/public-opinion/", ".pubop-tracker > .src:not(.caption-short),.pubop-tchart > .pubop-note:not(.caption-short),.pubop-lr > .pubop-note:not(.caption-short)", ".pubop-chart"],
  ["/economy/", ".ecp > .src:not(.caption-short)", "#consumers-src"],
];
try {
  for (const width of [320, 360, 390, 640, 1280]) {
    const { page, errors } = await openRoute("/", width, "#grp-sel option[value]");
    const options = await page.$$eval("#grp-sel option", els => els.map(el => el.value));
    assert.ok(options.length > 25, "the full group menu is populated");
    for (const value of options) {
      await page.evaluate(v => {
        const select = document.getElementById("grp-sel");
        select.value = v;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }, value);
      await settle(page);
      const out = await measure(page, "#votes-src");
      const label = `${width}px ${options.includes(value) && value ? value : "all voters"}`;
      assert.ok(out.lines >= 1 && out.lines <= 3, `${label}: ${out.lines} lines — ${out.text}`);
      if (!out.condensed) assert.equal(out.text, out.fullText, `${label}: a fitting caption stays verbatim`);
      checked++;
      if ((value === "Lower earners (bottom 50%)" || value === "Higher earners (top 15%)") && out.fullText)
        assert.ok(out.fullText.includes("share of adults, set by its definition"), `${label}: its population-share definition is not lost`);
    }
    await checkCaption(page, "#votes-src", `${width}px full-note disclosure`);
    await checkCaption(page, "#tpp-src", `${width}px two-party caption`);
    await checkCaption(page, "#flow-src", `${width}px preference-source caption`);
    await checkCaption(page, "#flow-note", `${width}px preference-reading caption`);
    assert.deepEqual(errors, [], `${width}px: no caption runtime errors`);
    await page.close();
  }

  for (const width of [320, 1280]) {
    for (const [route, selectors, wait] of routes) {
      const { page, errors } = await openRoute(route, width, wait);
      if (route === "/electoral-map/") {
        await page.$eval("#em-close button", el => el.click());
        await page.waitForSelector("#dm-notes .lg-shapes", { timeout: 20000 });
        await page.$eval("button[data-base=flow]", el => el.click());
        await page.waitForSelector("#dm-notes .lg-note", { timeout: 20000 });
        await settle(page);
      }
      const els = await page.$$eval(selectors, nodes => nodes.filter(el => !el.classList.contains("caption-short")).map(el => el.id));
      assert.ok(els.length, `${route}: chart captions are registered`);
      for (const id of els) {
        if (route === "/aes-trends/") {
          await page.evaluate(id => document.getElementById(id).closest("section").scrollIntoView({ block: "center" }), id);
          await page.waitForFunction(id => document.getElementById(id).textContent.trim().length > 0, { timeout: 20000 }, id);
          await settle(page);
        }
        if (route === "/economy/" && width === 320) {
          await page.evaluate(id => {
            const source = document.getElementById(id);
            [...source.parentElement.children].find(el => el.classList.contains("ec-about")).click();
          }, id);
          assert.equal(await page.$eval("#" + id.slice(0, -4) + " .ec-about", el => el.getAttribute("aria-expanded")), "true", `${id}: Economy's own phone disclosure opens`);
          assert.ok(await page.$eval("#" + id, el => el.getBoundingClientRect().height > 0), `${id}: its full note is revealed`);
          await page.$eval("#" + id.slice(0, -4) + " .ec-about", el => el.click());
        } else await checkCaption(page, "#" + id, `${width}px ${route} #${id}`);
      }
      if (route === "/mood/") {
        const direction = await measure(page, "#direction > .wrap > .src:not(.caption-short)");
        if (direction.condensed) await page.evaluate(() => document.querySelector("#direction > .wrap > .src:not(.caption-short)").nextElementSibling.querySelector(".caption-toggle").click());
        assert.ok(await page.$("#direction .q-open"), "Mood's question-guide control remains in the original paragraph");
        await page.$eval("#direction .q-open", el => el.click());
        await page.waitForFunction(() => document.getElementById("questions-direction").open);
        await page.$eval("#questions-direction .pbtn", el => el.click());
        assert.equal(await page.$eval("#questions-direction", el => el.open), false, "Mood's question guide closes normally");
      }
      if (route === "/aes-trends/") assert.equal(await page.$eval("#vote-src a", el => el.textContent), "Australian Election Study", "AES's source link survives fitting");
      if (route === "/economy/" && width === 1280) {
        await page.setViewport({ width: 721, height: 900 });
        await settle(page);
        assert.ok(await page.$(".ecp .caption-short:not([hidden])"), "Economy has a condensed caption at 721px");
        const noteId = await page.$eval(".ecp .caption-short:not([hidden]) .caption-toggle", el => {
          const id = el.getAttribute("aria-controls");
          el.click();
          return id;
        });
        const order = await page.evaluate(id => {
          const source = document.getElementById(id);
          const less = document.querySelector(`.caption-less[aria-controls="${id}"]`);
          return { sourceBottom: source.getBoundingClientRect().bottom, lessTop: less.getBoundingClientRect().top };
        }, noteId);
        assert.ok(order.lessTop >= order.sourceBottom - 0.5, `Economy's Less follows its full note: ${JSON.stringify(order)}`);
      }
      if (route === "/past-cycles/") {
        await page.$eval(".cy-mode button[data-m=share]", el => el.click());
        await settle(page);
        const mode = await page.$eval(`[data-m="share"]`, el => el.getAttribute("aria-checked"));
        assert.equal(mode, "true", "Past-cycle mode changed");
        for (const id of els) await checkCaption(page, "#" + id, `${width}px Past-cycles share mode #${id}`);
        await page.$eval(".cy-full", el => el.click());
        await settle(page);
        for (const id of els) await checkCaption(page, "#" + id, `${width}px Past-cycles full terms #${id}`);
      }
      assert.deepEqual(errors, [], `${width}px ${route}: no caption runtime errors`);
      await page.close();
    }
  }
  {
    const { page, errors } = await openRoute("/public-opinion/", 320, ".pubop-tracker > .src.caption-short:not([hidden])");
    const initial = await page.evaluate(() => {
      const tracker = [...document.querySelectorAll(".pubop-tracker")].find(row => {
        const labels = [...row.querySelectorAll(".seg button")].map(b => b.textContent);
        return row.querySelector(":scope > .src.caption-short:not([hidden])") && labels.includes("Model estimate") && labels.includes("By pollster");
      });
      return { id: tracker.querySelector(":scope > .src:not(.caption-short)").id };
    });
    await page.evaluate(oldId => {
      const short = [...document.querySelectorAll(".pubop-tracker > .caption-short")].find(el => el.querySelector(".caption-toggle")?.getAttribute("aria-controls") === oldId);
      const tracker = short.closest(".pubop-tracker");
      [...tracker.querySelectorAll(".seg button")].find(b => b.textContent === "By pollster").click();
    }, initial.id);
    await page.waitForFunction(oldId => !document.getElementById(oldId), {}, initial.id);
    await settle(page);
    assert.equal(await page.evaluate(oldId => !!document.querySelector(`.caption-toggle[aria-controls="${oldId}"]`), initial.id), false, "a removed React view leaves no orphaned Full note control");
    await page.evaluate(() => [...document.querySelectorAll(".pubop-tracker .seg button")].find(b => b.textContent === "Model estimate").click());
    await page.waitForSelector(".pubop-tracker > .src:not(.caption-short)");
    await settle(page);
    const restored = await page.evaluate(() => {
      const trackers = [...document.querySelectorAll(".pubop-tracker")];
      const tracker = trackers.find(row => row.querySelector(":scope > .src:not(.caption-short)"));
      const source = tracker.querySelector(":scope > .src:not(.caption-short)");
      return {
        id: source.id,
        visible: [...tracker.querySelectorAll(":scope > .src.caption-short:not([hidden])")].map(el => el.querySelector(".caption-toggle").getAttribute("aria-controls")),
        summaries: [...tracker.querySelectorAll(":scope > .src.caption-short")].filter(el => !el.hidden).length
      };
    });
    assert.equal(restored.visible.length, 1, "one visible summary remains after returning to the model");
    assert.equal(restored.visible[0], restored.id, "the restored summary belongs to the restored source");
    assert.ok(await page.evaluate(id => !!document.getElementById(id), restored.id), "the restored Full note control resolves to a connected source");
    assert.deepEqual(errors, [], "no page errors across Public-opinion view changes");
    await page.close();
  }
  {
    const { page, errors } = await openRoute("/", 1280, "#grp-sel option[value]");
    await page.setViewport({ width: 320, height: 900 });
    await settle(page);
    const condensed = await measure(page, "#tpp-src");
    assert.equal(condensed.condensed, true, "the two-party note condenses on a phone for the focus case");
    await page.evaluate(() => document.querySelector("#tpp-src").nextElementSibling.querySelector(".caption-toggle").click());
    await page.setViewport({ width: 1280, height: 900 });
    await settle(page);
    await page.evaluate(() => document.querySelector("#tpp-src").nextElementSibling.nextElementSibling.click());
    const unfitted = await measure(page, "#tpp-src");
    assert.equal(unfitted.condensed, false, "Less leaves the naturally fitting desktop note uncondensed");
    assert.equal(await page.evaluate(() => document.activeElement.id), "tpp-src", "focus moves to the full note rather than falling to body");
    assert.deepEqual(errors, [], "no runtime errors in the fitting-focus transition");
    await page.close();
  }
  {
    const { page, errors } = await openRoute("/", 1280, "#grp-sel option[value]");
    const initial = await measure(page, "#votes-src");
    await page.setViewport({ width: 320, height: 900 });
    await settle(page);
    await checkCaption(page, "#votes-src", "same page resized desktop to phone");
    await page.setViewport({ width: 1280, height: 900 });
    await settle(page);
    const restored = await measure(page, "#votes-src");
    assert.equal(restored.text, initial.text, "the same full caption returns on resizing back to desktop");
    assert.equal(restored.condensed, initial.condensed, "the desktop presentation is restored");
    assert.deepEqual(errors, [], "no runtime errors through the resize restoration");
    await page.close();
  }
  console.log(`PASS: ${checked} fitted chart captions across routes and widths; ${disclosed} keyboard full-note round trips`);
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
