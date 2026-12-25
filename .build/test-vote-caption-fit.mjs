import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

/* A fitting caption remains verbatim; an overrun is simply a shorter note,
   with the long text on hover and no extra disclosure control underneath. */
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
let checked = 0;

const MEASURE = `(sel) => {
  const el = document.querySelector(sel);
  if (!el) return null;
  let short = el.querySelector(":scope > .caption-short") || el.nextElementSibling;
  while (short && !short.classList.contains("caption-short")) short = short.nextElementSibling;
  const shown = short && !short.hidden ? short : el;
  const css = getComputedStyle(shown), line = parseFloat(css.lineHeight) || parseFloat(css.fontSize) * 1.5;
  return {
    lines: shown.getClientRects().length ? Math.ceil(shown.getBoundingClientRect().height / line - 0.02) : 0,
    text: shown.innerText.replace(/\\s+/g, " ").trim(),
    fullText: el.dataset.fullNote || "",
    condensed: el.dataset.condensed === "true",
    fullHidden: el.hidden, shortHidden: short ? short.hidden : null,
    title: shown.title,
    disclosure: !!shown.querySelector(".caption-toggle,.caption-less"),
    live: shown.getAttribute("aria-live"),
    sourceLive: el.getAttribute("aria-live")
  };
}`;
async function measure(page, selector) {
  return page.evaluate(new Function("sel", "return (" + MEASURE + ")(sel)"), selector);
}
async function settle(page) {
  await page.evaluate(() => document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
}
async function checkCaption(page, selector, label) {
  const out = await measure(page, selector);
  assert.ok(out, `${label}: caption exists`);
  assert.ok(out.lines >= 1 && out.lines <= 3, `${label}: ${JSON.stringify(out)}`);
  assert.ok(out.fullText, `${label}: current full text is retained`);
  assert.equal(out.title, out.fullText, `${label}: hover offers the full wording`);
  assert.equal(out.disclosure, false, `${label}: no Full note or Less control is added`);
  if (!out.condensed) {
    assert.equal(out.text, out.fullText, `${label}: fitting text stays verbatim`);
    assert.equal(out.fullHidden, false, `${label}: original remains visible`);
  } else {
    assert.equal(out.shortHidden, false, `${label}: the short summary is the visible wording`);
    assert.ok(out.text.length < out.fullText.length, `${label}: the summary is genuinely shorter`);
    assert.equal(out.live, out.sourceLive, `${label}: the summary retains the source's live-announcement contract`);
  }
  checked++;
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
async function displayedLink(page, selector) {
  return page.evaluate(selector => {
    const source = document.querySelector(selector), short = source.nextElementSibling;
    const shown = short && short.classList.contains("caption-short") && !short.hidden ? short : source;
    return { text: shown.querySelector("a")?.textContent || null, source: source.outerHTML, shown: shown.outerHTML };
  }, selector);
}

const routes = [
  ["/decidedness/", "#undecided-src,#soft-src,#party-src,#age-src,#party .sp-key:not(.caption-short),#age .sp-key:not(.caption-short)", "#undecided-src"],
  ["/past-cycles/", "section[data-key] .src:not(.caption-short)", "section[data-key] .src"],
  ["/leadership-ratings/", "#ratings-src,#ppm-src,#fav-src", "#ratings-src"],
  ["/mood/", "#direction > .wrap > .src:not(.caption-short),#trust > .wrap > .src:not(.caption-short),#life > .wrap > .src:not(.caption-short),#cohesion > .wrap > .src:not(.caption-short)", "#direction .src"],
  ["/issues/", "#priorities > .wrap > .src:not(.caption-short),#ownership > .wrap > .src:not(.caption-short),#ownership-history-src,#over-time-src", "#priorities .src"],
  ["/demographics/", "section.chart-panel > .wrap > .foot > .src:not(.caption-short),#shifts-src", "#shifts-src"],
  ["/aes-trends/", "section[data-sec=aes] .src:not(.caption-short)", "section[data-sec=aes] .src"],
  ["/poll-disagreement/", "#split-src,#spread-src,#leans-src", "#split-src"],
  ["/polls-vs-results/", "#elections-src", "#elections-src"],
  ["/vote-switching/", "#sw-note,#flows > .src:not(.caption-short),#on-src,#kept-src,#gone-src", "#sw-note"],
  ["/preference-flows/", "#over-src,#counts-src,#record-src,#drift-src", "#over-src"],
  // (the map has a foot note only where a view needs one: a surface's is three sentences, marital status's one)
  ["/electoral-map/#y=2025&draw=surface&l=tpp", "#dm-notes > .lg-note:not(.caption-short),#dm-notes > .lg-dn:not(.caption-short)", "#dm-notes > .lg-note"],
  ["/electoral-map/#y=2025&l=seifa&i=mar", "#dm-notes > .lg-note:not(.caption-short),#dm-notes > .lg-dn:not(.caption-short)", "#dm-notes > .lg-note"],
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
      const label = `${width}px ${value || "all voters"}`;
      assert.ok(out.lines >= 1 && out.lines <= 3, `${label}: ${out.lines} lines — ${out.text}`);
      if (!out.condensed) assert.equal(out.text, out.fullText, `${label}: a fitting caption stays verbatim`);
      checked++;
      if ((value === "Lower earners (bottom 50%)" || value === "Higher earners (top 15%)") && out.fullText)
        assert.ok(out.fullText.includes("share of adults, set by its definition"), `${label}: its population-share definition is not lost`);
    }
    await checkCaption(page, "#votes-src", `${width}px Vote source summary`);
    await checkCaption(page, "#tpp-src", `${width}px two-party source summary`);
    await checkCaption(page, "#flow-src", `${width}px preference-source summary`);
    await checkCaption(page, "#flow-note", `${width}px preference-reading summary`);
    assert.deepEqual(errors, [], `${width}px: no caption runtime errors`);
    await page.close();
  }

  for (const width of [320, 1280]) {
    for (const [route, selectors, wait] of routes) {
      const { page, errors } = await openRoute(route, width, wait);
      if (route.startsWith("/electoral-map/")) {
        // the figures under the map are drawn when they're scrolled to
        await page.$eval("#dm-notes", el => el.scrollIntoView({ block: "center" }));
        await page.waitForFunction(() => [...document.querySelectorAll("#dm-notes > *")].some(el => el.innerText.trim()), { timeout: 20000, polling: 100 });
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
          assert.ok(await page.$eval("#" + id, el => el.getBoundingClientRect().height > 0), `${id}: Economy's existing full note is revealed`);
          await page.$eval("#" + id.slice(0, -4) + " .ec-about", el => el.click());
        } else {
          const out = await checkCaption(page, "#" + id, `${width}px ${route} #${id}`);
          if (out.condensed && route === "/past-cycles/" && ["primary", "tpp", "oppr"].includes(await page.$eval("#" + id, el => el.closest("section").dataset.key))) {
            assert.notEqual(out.text, "About the figures shown.", `${id}: no generic fallback on vote-cycle charts`);
            assert.match(out.text, /^Weekly .+ since each term’s election\. Small rank gaps are effectively level\./, `${id}: identifies the measure and ranking comparison`);
          }
        }
      }
      if (route === "/mood/") {
        assert.ok(await page.$("#direction .q-open"), "Mood's existing question guide remains available");
        await page.$eval("#direction .q-open", el => el.click());
        await page.waitForFunction(() => document.getElementById("questions-direction").open);
        await page.$eval("#questions-direction .pbtn", el => el.click());
        assert.equal(await page.$eval("#questions-direction", el => el.open), false, "Mood's question guide closes normally");
      }
      if (route === "/aes-trends/") {
        const link = await displayedLink(page, "#democracy-src");
        assert.equal(link.text, "Australian Election Study", `AES's source link survives shortening: ${JSON.stringify(link)}`);
      }
      if (route === "/economy/" && width === 1280) {
        await page.setViewport({ width: 721, height: 900 });
        await settle(page);
        assert.ok(await page.$(".ecp .caption-short:not([hidden])"), "Economy has a condensed caption at 721px");
        assert.equal(await page.$$eval(".ecp .caption-toggle,.ecp .caption-less", els => els.length), 0, "Economy gains no disclosure controls either");
      }
      if (route === "/past-cycles/") {
        await page.$eval(".cy-mode button[data-m=share]", el => el.click());
        await settle(page);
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
    await page.evaluate(() => [...document.querySelectorAll(".pubop-tracker .seg button")].find(b => b.textContent === "By pollster").click());
    await page.waitForFunction(oldId => !document.getElementById(oldId), {}, initial.id);
    await settle(page);
    await page.evaluate(() => [...document.querySelectorAll(".pubop-tracker .seg button")].find(b => b.textContent === "Model estimate").click());
    await page.waitForSelector(".pubop-tracker > .src:not(.caption-short)");
    await settle(page);
    const restored = await page.evaluate(oldId => {
      const tracker = [...document.querySelectorAll(".pubop-tracker")].find(row => row.querySelector(":scope > .src:not(.caption-short)"));
      return {
        newId: tracker.querySelector(":scope > .src:not(.caption-short)").id !== oldId,
        visible: [...tracker.querySelectorAll(":scope > .src.caption-short:not([hidden])")].length,
        toggles: tracker.querySelectorAll(".caption-toggle,.caption-less").length
      };
    }, initial.id);
    assert.equal(restored.newId, true, "the restored model gets a current source node");
    assert.equal(restored.visible, 1, "exactly one visible summary remains after the view round trip");
    assert.equal(restored.toggles, 0, "no disclosure control appears in Public opinion");
    assert.deepEqual(errors, [], "no page errors across Public-opinion view changes");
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
  console.log(`PASS: ${checked} short, hoverable chart captions across routes and widths, with no disclosure controls`);
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
/* reached only when every check has passed: Chrome's helpers can hold its output pipes open after it
   closes, which would keep the finished test running */
process.exit(0);
