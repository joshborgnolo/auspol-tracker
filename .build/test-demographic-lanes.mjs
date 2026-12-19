#!/usr/bin/env node
/* The lane order is a visual contract, not merely the order of data keys. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the demographic-lane regression");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = new URL(req.url, "http://localhost").pathname;
  if (file.endsWith("/")) file += "index.html";
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT) || !fs.existsSync(full)) { res.writeHead(404); res.end(); return; }
  res.setHeader("content-type", TYPES[path.extname(full)] || "application/octet-stream");
  fs.createReadStream(full).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port, errors = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  for (const width of [1280, 390]) {
    await page.setViewport({ width, height: 900 });
    await page.goto(`http://127.0.0.1:${port}/demographics/`, { waitUntil: "domcontentloaded" });
    await page.$eval("#generation .gl", (el) => el.scrollIntoView({ behavior: "instant", block: "center" }));
    await page.waitForFunction(() => document.querySelectorAll('#generation .gl polyline[stroke-width="2.25"]').length === 5);
    const compactLists = await page.evaluate(() => ({
      geography: clearList(["outer-metro voters", "provincial voters", "rural voters"]),
      working: clearList(["part-time workers", "full-time workers"]),
      unmatched: clearList(["university graduates", "men"]),
    }));
    assert.deepEqual(compactLists, {
      geography: "outer-metro, provincial, and rural voters",
      working: "part- and full-time workers",
      unmatched: "university graduates and men",
    }, `${width}px: comparison lists share repeated suffixes and leave unmatched labels intact`);
    await page.hover("#seat-type .gl rect[data-i='0']");
    const geographyTip = await page.$eval("#seat-type .gl .tip", (el) => el.textContent);
    assert.ok(geographyTip.includes("Clearly differs from outer-metro, provincial, and rural voters"), `${width}px: geography hover compacts its shared voter suffix: ${geographyTip}`);
    assert.equal(await page.$eval("#heading-seat-type", (el) => el.textContent), "Rurality", `${width}px: Rurality's heading has no source-note parenthetical`);
    const subtitle = await page.$eval("#seat-type header.hd > p.src", (el) => ({
      text: el.textContent, display: getComputedStyle(el).display, fontSize: getComputedStyle(el).fontSize,
    }));
    assert.deepEqual(subtitle, { text: "Following the AEC demographic classification.", display: "block", fontSize: width <= 720 ? "12px" : "13px" },
      `${width}px: the AEC classification is a visible, small subtitle under the title`);
    const ruralityText = await page.$eval("#seat-type", (el) => el.textContent);
    assert.ok(!ruralityText.includes("The classes are the AEC demographic classification."), `${width}px: the footer does not duplicate the heading attribution`);
    assert.ok(await page.$eval("#seat-type header.hd", (hd) => hd.querySelector(".dek").getBoundingClientRect().top >= hd.querySelector("p.src").getBoundingClientRect().bottom - 1),
      `${width}px: the subtitle stays above the deck without overlap`);
    await page.hover("#working .gl rect[data-i='2']");
    const workingTip = await page.$eval("#working .gl .tip", (el) => el.textContent);
    assert.ok(workingTip.includes("Clearly differs from full- and part-time workers"), `${width}px: work-status hover keeps the suspended hyphen: ${workingTip}`);
    const educationCase = await page.$eval("#education .dp", (fig) => {
      const D = JSON.parse(fig.dataset.dp);
      const rows = D.blocks.flatMap((b, k) => b.clear.flatMap((clear, i) => clear.length ? [{ k, i, list: clearList(clear.map((j) => D.groups[j])), count: clear.length }] : []));
      return rows.find((row) => row.count > 1) || rows[0];
    });
    assert.ok(educationCase, `${width}px: education has a comparison to exercise`);
    await page.hover(`#education .dp rect[data-k='${educationCase.k}'][data-i='${educationCase.i}']`);
    const educationTip = await page.$eval("#education .dp .tip", (el) => el.textContent);
    assert.ok(educationTip.includes("Clearly differs from " + educationCase.list), `${width}px: education hover uses the shared list formatter: ${educationTip}`);
    const lanes = await page.$$eval('#generation .gl polyline[stroke-width="2.25"]', (lines) => ["--grn", "--alp", "--oth", "--lnp", "--on"].map((token) => {
      const line = lines.find((el) => el.getAttribute("stroke") === `var(${token})`);
      return line && { key: token, x: Number(line.getAttribute("points").split(" ")[0].split(",")[0]) };
    }));
    assert.ok(lanes.every(Boolean), `${width}px: every lane, including Others, draws a line`);
    assert.ok(lanes.every((lane, i) => !i || lane.x > lanes[i - 1].x), `${width}px: Greens → Labor → Others → Coalition → One Nation occupy increasing x lanes`);
    const lineLabels = await page.$$eval("#generation .gl-end", (els) => els.map((el) => el.querySelector(".nm")?.textContent || el.textContent));
    assert.deepEqual(lineLabels.toSorted(), width < 520 ? ["ALP", "GRN", "L/NP", "ON", "OTH"] : ["Coalition", "Greens", "Labor", "One Nation", "Others"], `${width}px: every lane has its own party label in the Votes chart's form`);
    const stateNames = await page.$$eval("#state-territory .st-name", (els) => els.map((el) => el.textContent));
    assert.deepEqual(stateNames, ["Greens", "Labor", "Others", "Coalition", "One Nation"], `${width}px: state panels keep the order`);
    const educationNames = await page.$$eval("#education .dp-name", (els) => els.map((el) => el.textContent));
    assert.deepEqual(educationNames, ["Greens", "Labor", "Others", "Coalition", "One Nation"], `${width}px: education panels keep the order`);
    const educationShares = await page.$eval("#education .dp svg", (svg) => {
      const rows = [];
      let party = null;
      for (const el of svg.children) {
        if (el.classList.contains("dp-name")) party = el.textContent;
        if (el.classList.contains("dp-g")) rows.push({ party, label: el.childNodes[0].textContent, share: Boolean(el.querySelector(".dp-sh")) });
      }
      return rows;
    });
    assert.equal(educationShares.length, 15, `${width}px: every education group label is present for every party`);
    assert.ok(educationShares.every((row) => row.share === (row.party === "Greens")), `${width}px: Greens' first block carries each education share once, and the other blocks repeat bare labels`);
    assert.deepEqual(educationShares.filter((row) => row.party === "Labor").map((row) => row.label),
      width < 520 ? ["Year 12 or below", "TAFE or trade", "uni graduates"] : ["voters educated to Year 12 or below", "TAFE- or trade-qualified voters", "university graduates"],
      `${width}px: education uses its short group names only on phones`);
    const educationLabelOverflow = await page.$$eval("#education .dp-g", (els) => innerWidth >= 520 ? [] : els.flatMap((el) => {
      const box = el.getBBox(), right = box.x + box.width;
      return right > 132.5 ? [{ text: el.textContent, right: Math.round(right * 10) / 10 }] : [];
    }));
    assert.deepEqual(educationLabelOverflow, [], `${width}px: education group labels, including phone shares, stay left of the chart`);
    const stateTable = await page.$eval("#state-territory details", (details) => ({
      heading: document.querySelector("#heading-state-territory").textContent,
      column: details.querySelector("thead th").textContent,
      rows: [...details.querySelectorAll("tbody th")].map((th) => {
        const full = th.querySelector(".gm-full"), short = th.querySelector(".gm-short");
        return { full: full.textContent, short: short.textContent, fullDisplay: getComputedStyle(full).display, shortDisplay: getComputedStyle(short).display };
      }),
    }));
    assert.equal(stateTable.heading, "State/territory", `${width}px: the state panel has its full title`);
    assert.equal(stateTable.column, "State/territory", `${width}px: the vote shares table's first column carries the full title`);
    assert.deepEqual(stateTable.rows.map((row) => width <= 720 ? row.short : row.full),
      width <= 720 ? ["NSW", "Victoria", "Queensland", "SA", "WA", "ACT/NT/Tas"] : ["NSW voters", "Victorians", "Queenslanders", "South Australians", "Western Australians", "ACT/NT/Tas voters"],
      `${width}px: the vote shares table swaps long state labels for short names on compact screens`);
    assert.ok(stateTable.rows.every((row) => width <= 720 ? row.fullDisplay === "none" && row.shortDisplay === "inline" : row.fullDisplay === "inline" && row.shortDisplay === "none"),
      `${width}px: only the appropriate vote-share label form displays`);
    const stateShares = await page.$eval("#state-territory .st", (fig) => {
      const count = JSON.parse(fig.dataset.st).groups.length;
      return [...fig.querySelectorAll(".st-g")].map((el, i) => ({ first: Math.floor(i / count) === 0, label: el.childNodes[0].textContent, share: Boolean(el.querySelector(".st-sh")) }));
    });
    assert.ok(stateShares.every((row) => row.share === (width >= 520 && row.first)), `${width}px: state shares appear only beside the first desktop label set`);
    assert.equal(await page.$$eval("#state-territory .st-sh", (els) => els.length), width < 520 ? 0 : 6, `${width}px: phones carry no separate state-share labels either`);
    assert.deepEqual(stateShares.filter((row) => row.first).map((row) => row.label),
      width < 520 ? ["NSW", "Victoria", "Queensland", "SA", "WA", "ACT/NT/Tas"] : ["NSW voters", "Victorians", "Queenslanders", "South Australians", "Western Australians", "ACT/NT/Tas voters"],
      `${width}px: state groups use short place names only on phones`);
    const stateLabelOverflow = await page.$$eval("#state-territory .st-g", (els) => innerWidth >= 520 ? [] : els.flatMap((el) => {
      const box = el.getBBox(), right = box.x + box.width;
      return right > 74.5 ? [{ text: el.textContent, right: Math.round(right * 10) / 10 }] : [];
    }));
    assert.deepEqual(stateLabelOverflow, [], `${width}px: state labels stay left of the phone charts`);
    await page.waitForSelector("#income .db .db-name");
    const income = await page.$eval("#income", (sec) => {
      const data = JSON.parse(sec.querySelector(".db").dataset.db);
      return { groups: data.groups, frames: data.frames.length, names: [...sec.querySelectorAll(".db-name")].map((el) => el.textContent),
        key: sec.querySelector(".db-key").textContent, source: sec.querySelector(".src").textContent,
        comparisons: document.querySelectorAll("#finding-income .party-row").length };
    });
    assert.deepEqual(income.groups, ["lower-income earners (bottom 50%)", "higher-income earners (top 15%)"], `${width}px: income uses the two standard bands with their full shared labels`);
    assert.deepEqual(income.names.toSorted(), ["Coalition", "Greens", "Labor", "One Nation", "Others"], `${width}px: income draws all five parties`);
    assert.ok(income.frames > 1 && income.comparisons === 5, `${width}px: income has its replay and comparison card`);
    assert.equal(income.key, "lower-income earners (bottom 50%)higher-income earners (top 15%)", `${width}px: income band labels do not repeat their electorate shares`);
    assert.match(income.source, /household or personal income brackets.*bottom 50% and top 15%/s, `${width}px: income explains its standardised brackets`);
    const labelsFit = await page.$$eval("#generation .gl-end", (els) => els.every((el) => el.getBoundingClientRect().right <= innerWidth + 1));
    assert.ok(labelsFit, `${width}px: all five line-ending labels fit within the viewport`);
    const labelStyles = (selector) => page.$$eval(selector, (els) => els.map((el) => {
      const s = getComputedStyle(el);
      return Object.fromEntries(["fill", "fontFamily", "fontSize", "fontStyle", "fontWeight", "letterSpacing", "paintOrder", "stroke", "strokeWidth"].map((k) => [k, s[k]]));
    }).toSorted((a, b) => `${a.fill}|${a.fontSize}`.localeCompare(`${b.fill}|${b.fontSize}`)));
    const democratic = width < 520 ? ".gl-end.ab" : ".gl-end .nm, #generation .gl-end .vl";
    const actual = await labelStyles(`#generation ${democratic}`);
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#votes-svg .ends");
    const expected = await labelStyles(width < 520 ? "#votes-svg .ends .ab" : "#votes-svg .ends .nm, #votes-svg .ends .vl");
    assert.deepEqual(actual, expected, `${width}px: demographic end labels match the Votes chart's computed label styling`);
  }
  assert.deepEqual(errors, [], "no page errors");
  console.log("PASS: demographic lanes — desktop and phone draw Greens, Labor, Others, Coalition, One Nation with intervals, fitting labels and Votes-style end tags");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
