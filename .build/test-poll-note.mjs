// The note under the polls table explains the table in view (owner's call, 30 Dec 2026): the key names exactly the sample
// letters that view's rows carry, for this term and past ones; two-party wording is in the 2PP view alone and true of the
// basis showing; it follows the view, the term and the basis, and stays open or closed as the reader left it.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";
import { BASES } from "./dawn/results-data.mjs";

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

const SHORT = { D: "D decided", "D+L": "D+L with leaners", A: "A all", F: "F forced choice", R: "R undecided redistributed" };
const FULL = { D: "D counts decided voters only", "D+L": "D+L decided voters and those leaning", A: "A every respondent", F: "F a forced choice with no undecided option", R: "R undecided voters redistributed by the pollster" };
assert.deepEqual(BASES.map(([k]) => k), Object.keys(SHORT), "a letter the site can print has a line in the note's key");
assert.equal(BASES.find(([k]) => k === "R")[1], "undecided redistributed by the pollster", "R means here what polls vs results says it means");

const TPP = /2PP|two-party|preference flows|flow estimates|\blean\b(?!ing|ers)/i;
try {
  for (const width of [390, 1280]) {
    const phone = width < 720, page = settled(await browser.newPage()), errors = [];
    page.setDefaultTimeout(45000);
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.setViewport({ width, height: 844 });
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "load" });
    await page.waitForSelector("tr.poll");
    const term = async (id) => {
      await page.select("#cycle", id);
      await page.waitForFunction(() => { const l = document.querySelector("#list"); return !l.hasAttribute("aria-busy") && !l.textContent.includes("Loading "); });
    };
    const view = (f) => page.$eval(`#tabs [data-f=${f}]`, (b) => b.click());
    const basis = async (want) => {
      if (!(await page.$eval("[data-basis-name]", (e) => e.textContent)).startsWith(want)) await page.$eval("#basis-toggle", (b) => b.click());
      assert((await page.$eval("[data-basis-name]", (e) => e.textContent)).startsWith(want), `${want} 2PP shows`);
    };
    const read = () => page.evaluate(() => ({
      short: document.querySelector("#note .nt-ph > span").textContent.trim(), full: document.querySelector("#note .nt-wide").textContent,
      subtitle: document.querySelector("#method-key").textContent, more: document.querySelector("#note button").textContent,
      letters: [...new Set([...document.querySelectorAll("#list tr.poll .sample-base")].map((e) => e.textContent))],
      shown: ["#note .nt-ph > span", "#note button", "#note .nt-wide"].map((s) => document.querySelector(s).getClientRects().length > 0),
    }));
    const check = async (where, tpp) => {
      const note = await read(), held = Object.keys(SHORT).filter((k) => note.letters.includes(k));
      assert(note.letters.every((k) => SHORT[k]), `${where}: every letter shown has a meaning (${note.letters})`);
      if (held.length) assert.equal(note.short, "n is the sample: " + held.map((k) => SHORT[k]).join(", ") + ".", `${where}: the short line is the key to the letters shown, and no more`);
      for (const k of Object.keys(FULL)) assert.equal(note.full.includes(FULL[k]), held.includes(k), `${where}: the full note ${held.includes(k) ? "explains" : "leaves out"} ${k}`);
      assert(!TPP.test(note.short), `${where}: no two-party wording in the short line`);
      assert.equal(TPP.test(note.full), tpp, `${where}: two-party wording in the full note only in the 2PP view`);
      return note;
    };

    for (const id of ["current", "2022", "1977", "1961", "all"]) {
      const now = id === "current", at = (v) => `${width}px, ${id}, ${v}`;
      await term(id);
      for (const f of ["primary", "leaders", "demographics"]) {
        if (!await page.$(`#tabs [data-f=${f}]`)) continue;
        await view(f);
        await check(at(f), false);
      }
      await view("twopp");
      await basis("Implied");
      const implied = await check(at("implied 2PP"), true);
      assert(implied.full.includes(now ? "An implied 2PP is the poll’s primary votes run through the 2025 election’s preference flows or, against One Nation, the site’s own flow estimates."
        : "An implied 2PP reads the poll’s primary votes through the preference flows counted at the election that opened its term, not today’s flows"), at("implied: whose flows"));
      assert(!/An implied figure/.test(implied.full), at("implied: nothing on the published basis"));
      if (id === "all") assert(implied.full.includes("the AES, asked after an election, uses that election’s"), at("the AES's own flows are named"));
      if (!now) {
        const flows = "according to the preference flows at " + (id === "all" ? "the election that opened each term" : "the last election"), head = (who = "Labor versus the Coalition") => `Share preferring ${who}, after preferences are distributed `;
        /* the subtitle explains the columns on screen: both, or the implied one alone in a term with nothing published.
           All terms on a wide screen has the Labor v One Nation columns too (owner, 30 Dec 2026), and says how those are worked out */
        const both = await page.$eval("#list .tp:not(.ref-ledger)", (t) => !!t.querySelector(".h-alt")), contests = !!(await page.$("#list .tp.lanes"));
        assert.equal(contests, id === "all" && !phone, at("which contests show"));
        const own = contests ? `implied, against the Coalition: ${flows}; estimated, against One Nation: according to preference-flow estimates, see votes` : `implied: ${flows}`;
        const theirs = "published: by an earlier election’s flows, respondent-allocated or a mix";
        /* it names One Nation from the first month whose table has the columns, which each basis starts at its own time */
        const who = async () => contests ? `Labor versus the Coalition and, since ${await page.$$eval("#list .tp.lanes:not(.ref-ledger) .month-title h2, #list .tp.lanes:not(.ref-ledger) h2", (hs) => hs.at(-1).textContent)}, One Nation` : undefined;
        assert.equal(implied.subtitle, both ? `${head(await who())}(${own}; ${theirs})` : head() + flows, at("subtitle"));
        if (contests) {
          await basis("Published");
          await page.waitForFunction(() => !document.querySelector("#list").hasAttribute("aria-busy"));
          assert.equal((await read()).subtitle, `${head(await who())}(${theirs}; ${own})`, at("subtitle, published first"));
          assert(/since June 2025, One Nation/.test(implied.subtitle), at("One Nation's estimates start in June 2025"));
          await basis("Implied");
        }
      }
      /* a term with no published figure on file has no such view (test-published-2pp.mjs) */
      if (id === "1961") { assert(await page.$eval("#basis-toggle", (b) => b.disabled), at("nothing published")); continue; }
      await basis("Published");
      const published = await check(at("published 2PP"), true);
      assert(/An implied figure/.test(published.full) && !/An implied 2PP/.test(published.full), at("published: the implied figure is the one in the next column"));
      assert(/lean is/i.test(published.full), at("published: lean is explained"));
      await basis("Implied");
      if (id === "2022") assert(implied.letters.includes("R"), "a past term's R shows, and so is explained");
    }

    /* the button is a phone's; the note stays as the reader left it when the view, the basis and the term change */
    await term("2022");
    await view("primary");
    assert.deepEqual((await read()).shown, phone ? [true, true, false] : [false, false, true], `${width}px: closed`);
    if (phone) {
      await page.$eval("#note button", (b) => b.click());
      for (const move of [() => {}, () => view("twopp"), () => basis("Published"), () => term("current")]) {
        await move();
        const note = await read();
        assert.deepEqual([note.shown, note.more], [[false, true, true], "Less"], "open stays open");
      }
      await page.$eval("#note button", (b) => b.click());
      await view("primary");
      const note = await read();
      assert.deepEqual([note.shown, note.more], [[true, true, false], "More"], "closed stays closed");
    }
    assert.deepEqual(errors, [], `${width}px: no page errors`);
    await page.close();
  }
  console.log("poll note: letters, two-party wording, basis and open state follow the view at 390px and 1280px");
} finally {
  await browser.close();
  server.close();
}
