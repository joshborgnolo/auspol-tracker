#!/usr/bin/env node
/* The polls page's election graphic on a small screen: a see-through tint in the colour of the party in
   government going into that election, no stronger than the 16% of ink it replaced. Each leader's surname sits under the
   face with a "v" between, on a small screen in the gap above the tabs, from 360px up (owner, 1 Jan 2027). */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the election-tint regression");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname), absolute = path.join(ROOT, pathname.endsWith("/") ? pathname + "index.html" : pathname);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
/* unhinted, so that letters keep their true widths, as on a phone: hinting on Linux rounds each to a whole pixel */
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--font-render-hinting=none"] });

/* terms whose government changed hands before the election: Labor took over from the Coalition in 1941,
   and the Coalition was caretaker from November 1975 (blue by the owner's word, 1 Jan 2027) */
const CHANGED = { 1943: "alp", 1975: "lnp" };

const rgb = (s) => s.match(/[\d.]+/g).slice(0, 3).map(Number);
const lum = (c) => c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
const over = (c, ground, a) => c.map((v, i) => v * a + ground[i] * (1 - a));
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

try {
  const page = await browser.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "load" });
  const terms = await page.evaluate(() => JSON.parse(document.querySelector("#polls-data").textContent).cycleTerms);
  /* each term's election is the year the next one opened; this term's is the graphic shown on arrival */
  const now = await page.evaluate(() => [...document.querySelectorAll(".eg")].find((el) => getComputedStyle(el).display !== "none").className.match(/e(\d\d)/)[1]);
  const elections = terms.map((t, i) => ({ id: t.current ? "current" : String(t.year), art: t.current ? now : String(terms[i + 1].year).slice(-2), gov: CHANGED[terms[i + 1]?.year] || t.gov }));
  assert.equal(await page.$$eval(".eg", (els) => els.length), elections.length, "one graphic an election");

  const read = (id) => page.evaluate((id) => {
    if (id === "current") delete document.body.dataset.term; else document.body.dataset.term = id;
    const shown = [...document.querySelectorAll(".eg")].filter((el) => getComputedStyle(el).display !== "none"), s = getComputedStyle(shown[0], "::before"), probe = document.createElement("i");
    document.body.append(probe);
    const colour = (v) => { probe.style.color = `var(--${v})`; return getComputedStyle(probe).color; };
    const got = { art: shown.map((el) => el.className), colour: s.backgroundColor, opacity: Number(s.opacity), alp: colour("alp"), lnp: colour("lnp"), ink: colour("ink"), ground: colour("bg") };
    probe.remove();
    return got;
  }, id);

  for (const theme of ["light", "dark"]) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
    for (const [width, grey] of [[390, 0.16], [820, 0.16], [340, 0.12]]) {
      await page.setViewport({ width, height: 844 });
      for (const { id, art, gov } of elections) {
        const got = await read(id), at = `${art} at ${width}px, ${theme}`;
        assert.deepEqual(got.art, [`eg e${art}`], `${at}: its own graphic, alone`);
        assert.equal(got.colour, got[gov], `${at}: the colour of ${gov}, in government going into it`);
        assert.ok(got.opacity > 0.1 && got.opacity < 0.35, `${at}: see-through, not ${got.opacity}`);
        const ground = rgb(got.ground), tint = contrast(over(rgb(got.colour), ground, got.opacity), ground), was = contrast(over(rgb(got.ink), ground, grey), ground);
        assert.ok(tint <= was * 1.01, `${at}: stands out ${tint.toFixed(2)}:1 from the page, more than the grey's ${was.toFixed(2)}:1`);
      }
    }
  }
  console.log(`PASS: ${elections.length} election graphics are see-through in the governing party's colour, no stronger than the grey was`);

  /* the surnames: whole, in the page's muted grey, clear of the art, the intro's words, the tabs and each other */
  const names = (id) => page.evaluate((id) => {
    if (id === "current") delete document.body.dataset.term; else document.body.dataset.term = id;
    const el = [...document.querySelectorAll(".eg")].find((e) => getComputedStyle(e).display !== "none"), box = (x) => { const { left, right, top, bottom } = x.getBoundingClientRect(); return { left, right, top, bottom }; };
    const words = document.createRange(), probe = document.createElement("i"); words.selectNodeContents(document.querySelector(".dek"));
    document.body.append(probe); probe.style.color = "var(--mute)"; const mute = getComputedStyle(probe).color; probe.style.color = "var(--bg)"; const ground = getComputedStyle(probe).color; probe.remove();
    return { label: el.getAttribute("aria-label"), art: box(el), tabs: box(document.querySelector(".tabs")), intro: [...words.getClientRects()].map(({ left, right, top, bottom }) => ({ left, right, top, bottom })), mute, ground, width: document.documentElement.clientWidth,
      names: [...el.querySelectorAll("span")].filter((s) => s.getClientRects().length).map((s) => ({ text: s.textContent, colour: getComputedStyle(s).color, size: parseFloat(getComputedStyle(s).fontSize), ...box(s) })),
      vs: [...el.querySelectorAll("i")].filter((s) => s.getClientRects().length).map((s) => { const r = document.createRange(); r.selectNodeContents(s.firstChild); return { text: s.textContent, colour: getComputedStyle(s).color, size: parseFloat(getComputedStyle(s).fontSize), ...box(r) }; }) };
  }, id);
  const apart = (a, b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
  for (const theme of ["light", "dark"]) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t; return document.fonts.ready; }, theme);
    for (const width of [360, 375, 390, 430, 820, 1024, 1025, 1280, 1920]) {
      await page.setViewport({ width, height: 844 });
      for (const { id, art } of elections) {
        const got = await names(id), at = `${art} at ${width}px, ${theme}`, leaders = got.label.replace(/^.*?: /, "").split(/, | and /).map((n) => n.split(" ").at(-1));
        assert.deepEqual(got.names.map((n) => n.text), leaders, `${at}: every leader in the drawing is named, left to right`);
        got.names.forEach((n, i) => {
          assert.ok(n.size >= 10 && n.colour === got.mute && contrast(rgb(n.colour), rgb(got.ground)) >= 4.5, `${at}: ${n.text} can be read (${n.size}px, ${n.colour})`);
          assert.ok(n.left >= 0 && n.right <= got.width, `${at}: ${n.text} is not cut off`);
          assert.ok(n.top >= got.art.bottom && (n.bottom <= got.tabs.top || apart(n, got.tabs)), `${at}: ${n.text} is under the drawing, clear of the tabs`);
          assert.ok(got.intro.every((r) => apart(n, r)), `${at}: ${n.text} is clear of the intro`);
          if (i) assert.ok(n.left - got.names[i - 1].right >= 6, `${at}: ${n.text} is clear of ${got.names[i - 1].text}`);
          /* under its own face: the middle of its share of the drawing, give or take */
          const share = (got.art.right - got.art.left) / leaders.length, off = (n.left + n.right) / 2 - got.art.left - share * (i + 0.5);
          assert.ok(Math.abs(off) <= share * 0.12, `${at}: ${n.text} is under the face, not ${Math.round(off)}px off`);
        });
        assert.deepEqual(got.vs.map((v) => v.text), leaders.slice(1).map(() => "v"), `${at}: a "v" between each pair of names`);
        got.vs.forEach((v, i) => {
          const room = leaders.length > 2 ? 3 : 8, before = v.left - got.names[i].right, after = got.names[i + 1].left - v.right;
          assert.ok(before >= room && after >= room, `${at}: the "v" after ${got.names[i].text} stands apart (${before.toFixed(1)}px, ${after.toFixed(1)}px)`);
          assert.ok(Math.abs(before - after) <= 1.5, `${at}: the "v" after ${got.names[i].text} is halfway (${before.toFixed(1)}px, ${after.toFixed(1)}px)`);
          assert.ok(v.colour === got.names[i].colour && v.size === got.names[i].size && Math.abs(v.top + v.bottom - got.names[i].top - got.names[i].bottom) <= 2, `${at}: the "v" is set as the names are`);
        });
      }
    }
    await page.setViewport({ width: 340, height: 844 });
    const narrow = await names("current");
    assert.deepEqual([...narrow.names, ...narrow.vs], [], `no names under 360px, where the year is alone, ${theme}`);
  }
  console.log("PASS: every leader is named under the face with a v between, clear of everything around");

  /* a phone that is dark by its own setting, not the page's switch, takes the dark tint too */
  await page.setViewport({ width: 390, height: 844 });
  await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
  const chosen = await read("current");
  await page.evaluate(() => { delete document.documentElement.dataset.theme; });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
  const system = await read("current");
  assert.deepEqual([system.colour, system.opacity], [chosen.colour, chosen.opacity], "the device's dark setting gives the same tint as the page's");
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
  await page.setViewport({ width: 1280, height: 900 });
  const wide = await read("current");
  assert.deepEqual([wide.colour, wide.opacity], ["rgb(29, 27, 51)", 1], "a wide screen keeps its solid ink drawing");
  assert.deepEqual(errors, [], "the page has no script errors");
  console.log("PASS: the device's dark setting matches, and wide screens are unchanged");
} finally {
  await browser.close();
  server.close();
}
