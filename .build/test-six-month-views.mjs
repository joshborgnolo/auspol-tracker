#!/usr/bin/env node
/* Six months is offered only where they hold three measured figures at different dates (chart-windows.js), on the mood
   page's charts and on preferred prime minister: the buttons against the pages' own polls, for all voters and each group;
   a group too thin for six months opens on the term, and they come back with one that has them; nor can a reader step back
   to six months that hold too few. The economy page's are in test-economy-views.mjs. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the six-month views test");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (file.endsWith("/")) file += "index.html";
  const absolute = path.join(ROOT, file);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const dataOf = (dir) => JSON.parse(fs.readFileSync(path.join(ROOT, dir, "index.html"), "utf8").match(/<script id="dawn-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const MOOD = dataOf("mood"), LEAD = dataOf("leadership-ratings");
const year = (iso) => { const y = +iso.slice(0, 4), a = Date.UTC(y, 0, 1); return y + (Date.parse(iso) - a) / (Date.UTC(y + 1, 0, 1) - a); };
/* the different dates, as years, in the six months to a page's last week */
const dates = (xs, D) => { const hi = year(D.weeks.at(-1)) + 0.02; return new Set(xs.filter((x) => x >= hi - 0.5 && x <= hi).map((x) => x.toFixed(3))).size; };

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; }, eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; }, errors = [];
const open = async (dir) => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: process.env.CHROME_HEADLESS || "new", args: ["--no-sandbox"], env: process.env });
  const page = (await browser.pages())[0] || await browser.newPage(); page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`http://127.0.0.1:${server.address().port}/${dir}/`, { waitUntil: "load" });
  await page.waitForFunction(() => document.querySelector("[data-win] .seg button") && !document.documentElement.classList.contains("wait"));
  return { page, close: () => browser.close(),
    bar: (id) => page.evaluate((i) => { const all = [...document.querySelectorAll(`#${i} [data-win] .seg button`)]; return { six: !all.find((b) => b.dataset.w === "6").hidden, on: all.find((b) => b.getAttribute("aria-checked") === "true").dataset.w }; }, id),
    press: (id, w) => page.evaluate((i, k) => document.querySelector(`#${i} [data-w="${k}"]`).click(), id, w),
    /* a group's figures may have to be fetched: the chart's caption names whose they are once they are in */
    pick: async (id, g) => { await page.evaluate((i, v) => { const s = document.querySelector(`#${i}-grp`); s.value = v; s.dispatchEvent(new Event("change", { bubbles: true })); }, id, g);
      await page.waitForFunction((i, v) => / among /.test(document.querySelector(`#${i} caption`).textContent) === !!v, { timeout: 9000 }, id, g); await new Promise((r) => setTimeout(r, 250)); } };
};
/* six months, then each group and all voters again: the button, and the view it leaves the reader on */
async function groups(p, id, counts) {
  eq((await p.bar(id)).six, counts.get("") >= 3, `${id}: all voters, ${counts.get("")} dates`);
  if (counts.get("") < 3) return;
  await p.press(id, "6");
  for (const [g, k] of counts) { if (!g) continue;
    await p.pick(id, g);
    eq(await p.bar(id), { six: k >= 3, on: k >= 3 ? "6" : "term" }, `${id}: ${g}, ${k} dates in six months`);
  }
  await p.pick(id, ""); eq(await p.bar(id), { six: true, on: "6" }, `${id}: all voters again, on the six months the reader chose`);
}

await Promise.all([(async () => {
  const p = await open("mood");
  await groups(p, "direction", new Map([["", dates(MOOD.polls.map((q) => year(q.m)), MOOD)], ...MOOD.groups.map((g) => [g.group, dates(g.polls.map((q) => year(q.m)), MOOD)])]));
  for (const id of ["trust", "life"]) { const k = dates(MOOD[id].dots.map((d) => d.x), MOOD); eq((await p.bar(id)).six, k >= 3, `${id}: ${k} dates in six months`); }
  /* back as far as the arrow goes, every six months shown has three dates drawn */
  await p.press("direction", "6");
  const least = await p.page.evaluate(() => { let least = Infinity, steps = 0; for (;;) { least = Math.min(least, new Set([...document.querySelectorAll("#direction-svg .series-dot")].map((c) => c.getAttribute("cx"))).size); const s = document.querySelector('#direction .step[data-d="-1"]'); if (s.disabled || steps > 90) return { least, steps }; s.click(); steps++; } });
  ok(least.least >= 3 && least.steps > 5, `direction: no step back lands on fewer than three dates ${JSON.stringify(least)}`);
  await p.close();
})(), (async () => {
  const p = await open("leadership-ratings");
  const html = fs.readFileSync(path.join(ROOT, "leadership-ratings", "index.html"), "utf8"), file = JSON.parse(fs.readFileSync(path.join(ROOT, html.match(/href="\/(leadgroups\.[0-9a-f]{8}\.json)"/)[1]), "utf8")).groups;
  const vs = (S) => dates(S.polls.filter((q) => S.series[q.s]?.contest === "pm-opp").map((q) => year(q.m)), LEAD);
  await groups(p, "ppm", new Map([["", vs(LEAD.ppm)], ...file.filter((g) => g.ppm).map((g) => [g.group, vs(g.ppm)])]));
  await p.close();
})()]);
eq(errors, [], "no errors on the pages");
server.close();
console.log(`PASS: six-month views – ${n} checks`);
