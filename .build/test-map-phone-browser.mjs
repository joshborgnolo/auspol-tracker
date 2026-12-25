#!/usr/bin/env node
/* The electoral map on a phone, as a finger finds it: a member, row or dot that's pressed stays in sight between the page's
   bar and the card that comes up; a chart is drawn big enough to read, however small the window, with its smaller print under
   it or in its note; nothing is wider than the screen, at any width; and a window smaller than the map's own margins still
   has a map. The page is the built one, in local Chrome.
   (`node .build/test-map-phone-browser.mjs charts` runs one check.) */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the phone's test");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (file.endsWith("/")) file += "index.html";
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT + path.sep) || !fs.existsSync(full)) { res.writeHead(404); res.end(); return; }
  res.setHeader("content-type", TYPES[path.extname(full)] || "application/octet-stream");
  fs.createReadStream(full).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}/electoral-map/`;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--hide-scrollbars"], protocolTimeout: 120000 });
const nap = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), errors = [];
// what Safari's bars leave of an iPhone 15 and of an SE, and the narrowest phone
const phone = (width, height) => ({ width, height, isMobile: true, hasTouch: true }), P15 = phone(393, 659), SE = phone(375, 553), SMALL = phone(320, 568);

async function open(hash, view) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`#${hash}: ${e.message}`));
  await page.setViewport(view);
  await page.goto(base + "#" + hash, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__map && document.querySelector("#loading").hidden && document.querySelector("#story h2"), { polling: 60, timeout: 30000 });
  await page.evaluate(() => { if (!document.querySelector(".fs-on, #fs.on, .fs")) document.querySelector("#map").scrollIntoView({ behavior: "instant" }); });
  // a reading of the page, once it has read the same three times running
  const still = async (f, ...a) => { let was = "", now; for (let k = 0, i = 0; k < 3 && i < 120; i++) { now = await page.evaluate(f, ...a); const s = JSON.stringify(now); k = now && s === was ? k + 1 : 0; was = s; await nap(70); } return now; };
  return { page, still, close: () => ctx.close() };
}

const CHECKS = {
  // the lowest thing there is to press, then the highest: each is still in sight once the card is up, and its heading can be read
  async sight() {
    const spots = (kind) => {
      const box = (s) => document.querySelector(s).getBoundingClientRect(), cv = box("#cv"), bar = box("#dm-bar").bottom, card = box("#dm-card").top, pill = box("#dm-as .t");
      const all = kind === "chamber" ? ((__map.drawNow(), __map.dmChamber) || { members: [] }).members.map((q) => [cv.left + q.x, cv.top + q.y]) : [...document.querySelectorAll(kind === "list" ? ".ls-row" : ".ch-dot")].map((e) => { const r = e.getBoundingClientRect(); return [r.left + Math.min(r.width / 2, 60), r.top + r.height / 2]; });
      const up = document.querySelector(".ls-head"), from = kind === "list" && up ? up.getBoundingClientRect().bottom + 4 : bar + 6;
      return all.filter(([x, y]) => y > from && y < card - 8 && !(x > pill.left - 8 && y < pill.bottom + 6)).sort((a, b) => a[1] - b[1]).map(([x, y]) => [Math.round(x), Math.round(y)]);
    };
    const chosen = (kind) => {
      const box = (e) => e.getBoundingClientRect(), $ = (s) => document.querySelector(s), S = __map.S;
      let y = null;
      if (kind === "chamber") { const c = (__map.drawNow(), __map.dmChamber), m = S.house === "senate" ? __map.SENM : __map.M(), i = S.house === "senate" ? S.ssel.i : S.sel.div, q = c && i != null && c.members.find((q) => q.n === m.divs[i].n); y = q ? box($("#cv")).top + q.y : null; }
      else { const e = $(kind === "list" ? ".ls-row.on" : ".ch-sel"); y = e ? box(e).top + box(e).height / 2 : null; }
      return { y: y == null ? null : Math.round(y), bar: Math.round(box($("#dm-bar")).bottom), card: Math.round(box($("#dm-card")).top), head: Math.round(box($("#map-h")).bottom), tall: innerHeight };
    };
    await Promise.all([["y=2025&v=chamber", "chamber", P15], ["y=2025&c=senate&v=chamber", "chamber", SE], ["y=vic26&v=chamber", "chamber", SMALL], ["y=2025&v=list", "list", P15], ["y=2025&l=tpp&draw=chart", "chart", P15], ["y=2025&l=seifa&draw=chart", "chart", SE]].map(async ([hash, kind, view]) => {
      const t = await open(hash, view), at = `#${hash} at ${view.width}×${view.height}`;
      for (const end of ["lowest", "highest"]) {
        const xs = await t.still(spots, kind); assert.ok(xs.length > 3, `${at}: there's something to press`);
        await t.page.touchscreen.tap(...xs[end === "lowest" ? xs.length - 1 : 0]);
        await nap(350); // (the card starts up)
        const r = await t.still(chosen, kind);
        assert.ok(r.y != null, `${at}: pressing the ${end} opens it`);
        assert.ok(r.y > r.bar + 4 && r.y < r.card - 8, `${at}: the ${end} pressed stands in sight, at ${r.y} between the bar's ${r.bar} and the card's ${r.card}`);
        assert.ok(r.head < r.tall, `${at}: its heading ends at ${r.head} of ${r.tall}`);
      }
      // back at the map's top, everything stands where it did
      await t.page.evaluate(() => document.querySelector("#map").scrollIntoView({ behavior: "instant" }));
      const top = await t.still(() => { const v = document.querySelector("#view").getBoundingClientRect(), b = document.querySelector("#dm-bar").getBoundingClientRect(); return [Math.round(v.top), Math.round(b.top)]; });
      assert.equal(top[0], top[1], `${at}: the frame is back under the header`);
      await t.close();
    }));
  },

  // every kind of chart, in a small window, on a phone's side and in full screen
  async charts() {
    // (each kind, the marks it draws, and the way to it from the one before)
    const KINDS = [["two-party", 150], ["how votes were cast", 6, '[data-chtpp="cast"]'], ["postal", 100, '[data-chvs="post"]'], ["primary", 140, "fp"], ["census", 150, "seifa"], ["seat type", 150, '[data-chsplit="1"]']];
    const read = () => {
      const el = document.querySelector(".mp-chart"), plot = el && el.querySelector(".ch-plot"), dek = el && el.querySelector(".ch-dek"), svg = plot && plot.querySelector("svg"); if (!svg) return { h: plot ? plot.clientHeight : 0, dots: 0 };
      const names = [...svg.querySelectorAll(".ch-name, .ch-rname, .ch-lab, .ch-tick text")].map((e) => [e.textContent, e.getBoundingClientRect()]), hits = [];
      for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { const [a, p] = names[i], [b, q] = names[j]; if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 4) hits.push(`${a} / ${b}`); }
      return { h: plot.clientHeight, dots: svg.querySelectorAll(".ch-dot, .ch-open").length, hits, over: el.scrollHeight - el.clientHeight, first: !dek || !!(plot.compareDocumentPosition(dek) & Node.DOCUMENT_POSITION_FOLLOWING), note: !!el.querySelector(".ch-fold summary") };
    };
    await Promise.all([["", SE], ["", SMALL], ["", phone(844, 390)], ["&fs=1", P15]].map(async ([more, view]) => {
      const t = await open(`y=2025&l=tpp&draw=chart${more}`, view); await t.still(read);
      for (const [kind, least, way] of KINDS) {
        if (way) { await t.page.evaluate((w) => { if (w[0] === "[") document.querySelector(".mp-chart " + w).click(); else __map.setLens(w); }, way); await nap(120); }
        const at = `the ${kind} chart at ${view.width}×${view.height}${more ? " in full screen" : ""}`, r = await t.still(read);
        assert.ok(r.dots >= least, `${at} draws ${r.dots} marks`);
        assert.ok(r.h >= 130, `${at} is ${r.h} tall`);
        assert.deepEqual(r.hits, [], `${at} prints nothing over anything`);
        assert.ok(r.first && r.note, `${at} comes before its smaller print`);
        if (!more && view !== SE && view.height < 500) assert.ok(r.over >= 0); else if (!more) assert.ok(r.over <= 1, `${at} fits its box`);
        if (more) assert.equal(await t.page.evaluate(() => (document.querySelector('[data-lg-val^="draw:"][aria-checked="true"]') || { dataset: {} }).dataset.lgVal), "draw:chart", `${at}: its menu says what's drawn`);
      }
      await t.close();
    }));
  },

  // nothing past the right-hand edge, from the narrowest phone to a big screen
  async width() {
    await Promise.all(["y=now", "y=2025&c=senate", "y=2025&v=chamber", "y=2025&v=list", "y=2025&l=tpp", "y=vic26&v=chamber"].map(async (hash) => {
      const t = await open(hash, { width: 393, height: 800 });
      for (const w of [320, 340, 375, 412, 480, 560, 599, 600, 612, 640, 720, 860, 899, 900, 1024, 1280, 1920]) {
        await t.page.setViewport({ width: w, height: 800 }); await nap(90);
        const [have, need] = await t.page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]);
        assert.ok(need <= have, `#${hash} is ${need} wide on a ${have} screen`);
      }
      await t.close();
    }));
  },

  // no window is this small for long, but Chrome's own screenshots pass through one: the map's margins left it less than no room there, and its zoom went below zero
  async sliver() {
    await Promise.all(["y=2025&l=tpp&s=Sydney", "y=2025&c=senate", "y=vic26"].map(async (hash) => {
      const t = await open(hash, { width: 1280, height: 900 });
      for (const [width, height] of [[10, 900], [844, 120], [1280, 900]]) {
        await t.page.setViewport({ width, height });
        const k = await t.still(() => __map.T.k);
        assert.ok(k > 0, `#${hash} is drawn at a zoom of ${k} in a ${width}×${height} window`);
      }
      await t.close();
    }));
  },
};

const only = process.argv.slice(2);
try {
  await Promise.all(Object.entries(CHECKS).filter(([k]) => !only.length || only.includes(k)).map(([, f]) => f()));
  assert.deepEqual(errors, [], "no errors on the page");
  console.log(`map phone tests: ${only.length ? only.join(", ") : Object.keys(CHECKS).join(", ")} ok`);
} finally { await browser.close(); server.close(); }
