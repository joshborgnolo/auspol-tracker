#!/usr/bin/env node
/* Dawn leadership: a labelled second preferred-PM contest gets the spare phone cell. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const template = fs.readFileSync(path.join(ROOT, ".build/dawn/template-polls.html"), "utf8");
const definitions = template.slice(template.indexOf("const LEAD="), template.indexOf("/* ---------- facets ---------- */"));
const sorter = template.slice(template.indexOf("function measureSortValue("), template.indexOf("function comparePollRows("));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the leadership regression");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
/* each note in the preferred-PM column with how far its right edge, on every line it takes, falls from the last figure's above it */
const noteEdges = (page) => page.$$eval("#list tr.poll > td.other-cell", (cells) => {
  const rights = (el) => { const r = document.createRange(); r.selectNodeContents(el); return [...r.getClientRects()].filter((b) => b.width).map((b) => b.right); };
  return cells.flatMap((td) => [...td.querySelectorAll(".f")]).flatMap((f) => {
    const note = f.querySelector(":scope > .lab"), figures = f.querySelectorAll(":scope > b");
    if (!note || !note.getClientRects().length || !figures.length) return [];
    const edge = Math.max(...rights(figures[figures.length - 1]));
    return [{ text: note.textContent, second: !!f.closest(".ppm-secondary"), align: getComputedStyle(note).textAlign, off: Math.max(...rights(note).map((x) => Math.abs(x - edge))) }];
  });
});
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname), absolute = path.join(ROOT, pathname.endsWith("/") ? pathname + "index.html" : pathname);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
try {
  const page = settled(await browser.newPage()), errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  for (const width of [390, 320]) {
    await page.setViewport({ width, height: 900 });
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=leaders`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body.dataset.f === "leaders" && document.querySelectorAll("#list tr.poll").length > 10);
    assert.equal(await page.$eval("#measure", (el) => el.textContent.trim()), "Leadership ratings (%)", "the facet title");
    assert.equal(await page.$eval("#method-key", (el) => el.textContent.trim()), "Share preferring leaders as PM, net share approving of the job they’re doing, and net share holding a favourable opinion of them", "the facet subtitle");
    assert.ok(await page.$eval("#fdek", (el) => el.hidden && !el.textContent.trim()), "no note sits below the facet selector");
    for (const [id, three] of [["newspoll-2026-11-19", [44, 28, 28]], ["newspoll-2026-12-10", [42, 30, 28]]]) {
      const cells = await page.$$eval(`tr.poll[data-poll="${id}"] > td.other-cell`, (els) => els.map((el) => {
        const r = el.getBoundingClientRect(), c = getComputedStyle(el);
        return { text: el.textContent.replace(/\s+/g, " ").trim(), top: r.top, right: r.right, left: r.left,
          row: `${c.gridRowStart}/${c.gridRowEnd}`, column: `${c.gridColumnStart}/${c.gridColumnEnd}`, childClass: el.firstElementChild?.className };
      }));
      assert.equal(cells.length, 8, `${id}: PPM, 2PMP and six ratings fill the grid`);
      for (const n of three) assert.ok(cells[0].text.includes(String(n)), `${id}: the three-way figure ${n} remains`);
      assert.match(cells[0].text, /preferred PM/i, `${id}: the first column says preferred PM`);
      assert.match(cells[0].text, /three-way PPM/, `${id}: its three-way sublabel names the distinct measure`);
      assert.doesNotMatch(cells[0].text, /better PM/i, `${id}: no better-PM label remains`);
      assert.match(cells[7].text, /two-PM preferred/);
      assert.match(cells[7].text, /47/);
      assert.match(cells[7].text, /53/);
      assert.ok(cells[7].top > cells[0].top, `${id}: 2PMP sits beneath the three-way PPM`);
      for (const i of [1, 2, 3]) assert.ok(Math.abs(cells[i].top - cells[0].top) <= 1, `${id}: approval ${i} remains on the first row`);
      for (const [i, label] of [[4, 'Albanese fav.'], [5, 'Taylor fav.'], [6, 'Hanson fav.']]) {
        assert.ok(cells[i].text.startsWith(label), `${id}: ${label} keeps its fixed second-row position`);
        assert.ok(cells[i].text.includes('fav.'), `${id}: cell ${i} is a favourability figure, not approval or 2PMP`);
        assert.ok(Math.abs(cells[i].top - cells[4].top) <= 1, `${id}: ${label} shares the favourability row`);
        assert.ok(cells[i].left < cells[i + 1].left, `${id}: ${label} precedes the cell beside it`);
      }
      assert.ok(cells[7].left > cells[6].left, `${id}: 2PMP occupies the eighth, rightmost slot`);
      assert.ok(Math.abs(cells[7].top - cells[6].top) <= 1, `${id}: 2PMP is beneath Hanson favourability`);
      console.log(`PASS: ${id} ${width}px — PPM / approvals / favourabilities / 2PMP last`);
    }
    /* the phone row names each approval figure as approval, beside preferred PM (20 Dec 2026: the cells
       read "PM", "Opposition" and "Hanson" with no "appr.", so the approvals did not read as approvals in-row) */
    const yg = await page.$$eval('tr.poll[data-poll="yougov-2026-12-15"] > td.other-cell', (els) => els.filter((el) => getComputedStyle(el).display !== "none").map((el) => {
      const r = el.getBoundingClientRect(), i = el.querySelector(".f > i");
      return { label: i ? getComputedStyle(i).display !== "none" && i.textContent.trim() : null, figure: el.querySelector(".f > b")?.textContent.trim(), sub: el.querySelector(".lab")?.textContent.trim() || "", top: r.top, height: r.height };
    }));
    assert.deepEqual(yg.slice(0, 4).map((c) => c.label), ["preferred PM", "Albanese appr.", "Taylor appr.", "Hanson appr."], `${width}px: approval cells carry the leader's name and an appr. label on the phone (owner, 31 Dec 2026)`);
    assert.equal(yg[1].figure, "−31", `${width}px: YouGov's PM approval figure shows in-row`);
    assert.equal(yg[2].figure, "−3", `${width}px: YouGov's opposition approval figure shows in-row`);
    for (const i of [1, 2]) {
      assert.ok(Math.abs(yg[i].top - yg[0].top) <= 1 && yg[i].height > 0, `${width}px: approval ${i} shares the preferred-PM row`);
    }
    assert.equal(yg[0].sub, "PM v Opp.", `${width}px: a two-way preferred-PM contest names the leaders, not an approval (owner, 20 Dec 2026)`);
    /* an opened poll lists preferred PM by the leaders' names and each rating under its own measure */
    const leadersText = (key) => page.evaluate((k) => {
      const btn = document.querySelector(`tr.poll[data-poll="${k}"] .expand`);
      if (btn.getAttribute("aria-expanded") !== "true") btn.click();
      const det = document.getElementById(btn.getAttribute("aria-controls"));
      const h = [...det.querySelectorAll("h3")].find((x) => x.textContent === "Leaders");
      if (!h) return null; const out = []; for (let x = h.nextElementSibling; x && x.tagName === "P"; x = x.nextElementSibling) out.push(x.textContent); return out.join(" | ");
    }, key);
    const ygOpen = await leadersText("yougov-2026-12-15");
    assert.ok(ygOpen.includes("Albanese: 32 approve, 63 disapprove (net −31); Taylor: 40 approve, 43 disapprove (net −3)."), `${width}px: approvals by name; got ${ygOpen}`);
    assert.ok(ygOpen.includes("Preferred prime minister: Albanese 42, Taylor 38, uncommitted 20 (two-way); Albanese 49, Hanson 41, uncommitted 10 (two-way)."), `${width}px: YouGov's two contests by name; got ${ygOpen}`);
    assert.doesNotMatch(ygOpen, /appr\.|Better prime minister/, `${width}px: no approval label on a preferred-PM figure`);
    const npOpen = await leadersText("newspoll-2026-12-10");
    assert.ok(npOpen.includes("Albanese 42, Taylor 30, Hanson 28 (three-way); Albanese 47, Taylor 53 (two-PM preferred)"), `${width}px: Newspoll's contests by name; got ${npOpen}`);
    const rbOpen = await leadersText("redbridge-accent-2026-12-03");
    assert.ok(rbOpen.startsWith("Albanese: net favourability −24; Taylor: net favourability 0; Hanson: net favourability −12."), `${width}px: a favourability poll is not called approval; got ${rbOpen}`);
    const rbOpen2 = await leadersText("redbridge-accent-2026-11-06");
    assert.ok(rbOpen2.includes("Albanese: 28 favourable, 51 unfavourable (net −23)"), `${width}px: favourable and unfavourable, not approve and disapprove; got ${rbOpen2}`);
    console.log(`PASS: ${width}px — opened polls name preferred-PM contests and each rating's measure`);
    console.log(`PASS: yougov-2026-12-15 ${width}px — approvals labelled and in-row, two-way label`);
    const noPmp = await page.$$eval('tr.poll[data-poll="yougov-2026-12-15"] > td.other-cell', (els) => els.map((el) => {
      const r = el.getBoundingClientRect();
      return { text: el.textContent.replace(/\s+/g, " ").trim(), display: getComputedStyle(el).display, top: r.top, left: r.left };
    }));
    const empty = noPmp.find((c) => c.text.includes("not asked"));
    assert.ok(empty, "the desktop-only alignment placeholder is present in the table cell list");
    assert.equal(empty.display, "none", "a wave without 2PMP shows no vacant phone-grid position");
    const visible = noPmp.filter((c) => c.display !== "none");
    assert.equal(visible.length, 7, "the remaining seven figures fill the two phone rows without a spare cell");
    assert.match(visible[4].text, /\bfav\b/i, "the first favourability figure takes the absent 2PMP slot");
    assert.ok(visible[4].top > visible[0].top, "the first favourability figure remains on the second row");
    assert.ok(Math.abs(visible[4].left - visible[0].left) <= 1, "the first favourability figure fills the old placeholder's left edge");
    const headings = await page.$$eval("#list .measure-head", (els) => els.map((el) => el.textContent.replace(/\s+/g, " ")));
    assert.ok(headings.some((s) => /Preferred PM/.test(s)), "the desktop header says Preferred PM");
    assert.ok(headings.some((s) => /Two-PM preferred/.test(s)), "the desktop header includes Two-PM preferred");
    assert.ok(headings.every((s) => !/Better PM/.test(s)), "the old Better PM heading is gone everywhere");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px: the eight-cell grid causes no document overflow`);
    const row = { ppms: [{ alb: 42, taylor: 30, hanson: 28, unc: 0, label: "three-way" }, { alb: 47, taylor: 53, unc: 0, label: "Two-PM preferred" }] };
    const history = { ppms: [{ s: { PM: 60, Opposition: 40 } }] };
    const helper = vm.runInNewContext(`${definitions}\n${sorter}\n;({ lab: ppmOf(historyRow).lab, threeWay: ppmShape({ alb: 51, taylor: 26, hanson: 23 }).lab, twoPmp: measureSortValue(row, 7), fav: measureSortValue(row, 4), favNet: netOf(row, "alb", "fav")?.v ?? null })`,
      { CYCLE: "current", CYCLE_TERMS: [], F: "leaders", compact: { matches: true }, archiveRows: () => [row], row, historyRow: history, diffMoe: () => null });
    assert.equal(helper.lab, null, "historical PPM does not repeat 'Preferred prime minister' under its figures");
    assert.equal(helper.threeWay, "three-way PPM", "every generated three-way label is explicit regardless of house");
    assert.equal(helper.twoPmp, 47, "the 2PMP sort key is the extra PPM reading, not favourability");
    assert.equal(helper.fav ?? null, helper.favNet, "the next sort key remains Albanese's favourability net");

    await page.select("#cycle", "2022");
    await page.waitForFunction(() => document.querySelectorAll("#list tr.poll").length > 10);
    const pastRows = await page.$$eval("#list tr.poll", (els) => els.map((row) => [...row.querySelectorAll(":scope > td.other-cell")].map((el) => {
      const r = el.getBoundingClientRect();
      return { text: el.textContent.replace(/\s+/g, " ").trim(), top: r.top, left: r.left };
    })));
    const past = pastRows.find((cells) => cells.length === 5 && cells.every((c) => !c.text.includes("Two-PM preferred")) && cells[4].text.startsWith("Dutton fav."));
    assert.ok(past, "past-cycle opposition favourability names its leader, Dutton fav.");
    assert.ok(past[1].text.startsWith("Albanese appr."), "past-cycle prime-minister approval names its leader");
    assert.ok(past[2].text.startsWith("Dutton appr."), "past-cycle opposition approval names its leader");
    assert.ok(past[3].text.startsWith("Albanese fav."), "past-cycle PM favourability carries its full stop");
    assert.ok(past.every((cell) => !/hanson/i.test(cell.text)), "past-cycle rows have no Hanson column or figure slot");
    assert.ok(Math.abs(past[1].top - past[0].top) <= 1, "past-cycle approvals share the PPM row");
    assert.ok(Math.abs(past[2].top - past[0].top) <= 1, "past-cycle opposition approval shares the PPM row");
    assert.ok(past[3].top > past[0].top, "past-cycle PM favourability moves to the second row");
    assert.ok(past[4].top > past[0].top, "past-cycle opposition favourability is no longer stranded alone");
    assert.ok(Math.abs(past[3].top - past[4].top) <= 1, "both past-cycle favourabilities share a row");
    assert.ok(Math.abs(past[3].left - past[0].left) <= 1, "PM favourability remains below preferred PM");
    assert.ok(past[4].left > past[3].left, "Opposition favourability follows PM favourability");
    console.log(`PASS: past-cycle ${width}px — both favourabilities share the second row`);
    const pastOpen = await page.evaluate(() => {
      const row = [...document.querySelectorAll("#list tr.poll")].find((r) => /\d/.test(r.querySelector("td.other-cell")?.textContent || ""));
      const btn = row.querySelector(".expand"); btn.click();
      const det = document.getElementById(btn.getAttribute("aria-controls"));
      const h = [...det.querySelectorAll("h3")].find((x) => x.textContent === "Leaders");
      if (!h) return ""; const out = []; for (let x = h.nextElementSibling; x && x.tagName === "P"; x = x.nextElementSibling) out.push(x.textContent); return out.join(" | ");
    });
    assert.match(pastOpen, /Preferred prime minister: PM \d+(\.\d)?, Opposition \d+/, `${width}px: a past term's preferred PM is listed, not left empty; got ${pastOpen}`);
    assert.doesNotMatch(pastOpen, /appr\./, `${width}px: no approval label in a past term's opened poll`);
  }
  for (const width of [390, 1024]) {
    await page.setViewport({ width, height: 900 });
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=leaders`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body.dataset.f === "leaders" && document.querySelectorAll("#list tr.poll").length > 10);
    const notes = await noteEdges(page);
    assert.ok(notes.length && notes.every((n) => n.align === "left"), `${width}px: the compact rows keep their preferred-PM notes on the left`);
  }
  for (const width of [1280, 1440]) {
    await page.setViewport({ width, height: 900 });
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=leaders`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('tr.poll[data-poll="newspoll-2026-12-10"] > td.other-cell .ppm-secondary');
    const currentDesktop = await page.$$eval('tr.poll[data-poll="newspoll-2026-12-10"] > td.other-cell', (els) => els.map((el) => ({
      text: el.textContent.replace(/\s+/g, " "), second: el.querySelector(".ppm-secondary")?.getBoundingClientRect().top || null, top: el.getBoundingClientRect().top,
    })));
    /* the notes sat on the left of the column under figures on its right (owner, 29 Dec 2026) */
    const notes = await noteEdges(page);
    for (const text of ["three-way PPM", "not asked", "PM v Opp."]) assert.ok(notes.some((n) => n.text === text && !n.second), `${width}px: a "${text}" note is on the page`);
    assert.ok(notes.some((n) => n.text === "two-PM preferred" && n.second), `${width}px: a second contest's note is on the page`);
    assert.deepEqual(notes.filter((n) => n.off > 1), [], `${width}px: every preferred-PM note ends where its figures do`);
    assert.equal(currentDesktop.length, 7, `${width}px: desktop keeps PPM plus the six rating cells, not a separate 2PMP column`);
    assert.match(currentDesktop[0].text, /42 – 30 – 28/, `${width}px: the three-way PPM contest is in the first column`);
    assert.match(currentDesktop[0].text, /three-way PPM/, `${width}px: the three-way label is explicit in the first column`);
    assert.match(currentDesktop[0].text, /two-PM preferred/, `${width}px: the second contest is labelled two-PM preferred inside the first column`);
    assert.match(currentDesktop[0].text, /47 – 53/, `${width}px: the 47–53 reading stays in the first column`);
    assert.ok(currentDesktop[0].second > currentDesktop[0].top, `${width}px: 2PMP sits beneath the three-way figures`);
    for (const [index, label] of ["Albanese appr.", "Taylor appr.", "Hanson appr.", "Albanese fav.", "Taylor fav.", "Hanson fav."].entries()) {
      assert.ok(currentDesktop[index + 1].text.startsWith(label), `${width}px: ${label} is explicitly named on desktop; got ${currentDesktop[index + 1].text}`);
    }
    const proportions = await page.$eval('tr.poll[data-poll="newspoll-2026-12-10"]', (row) => ({
      date: row.querySelector(".date").getBoundingClientRect().width,
      ppm: row.querySelector("td.other-cell").getBoundingClientRect().width,
    }));
    assert.ok(proportions.date < proportions.ppm, `${width}px: the enlarged preferred-PM column is wider than fieldwork`);
    assert.ok(currentDesktop.slice(1).every((c) => !c.text.includes("Two-PM preferred")), `${width}px: no rating column contains the second PPM contest`);
    const desktopHeaders = await page.$$eval("#list .measure-head", (els) => els.map((el) => el.textContent));
    assert.ok(desktopHeaders.every((s) => !s.includes("Two-PM preferred")), `${width}px: no separate 2PMP column header`);
    await page.waitForSelector("#cycle option[value=\"2022\"]");
    await page.select("#cycle", "2022");
    await page.waitForFunction(() => document.querySelector("#cycle").value === "2022" && document.querySelectorAll("#list tr.poll").length > 10);
    await page.waitForFunction(() => [...document.querySelectorAll(".measure-head")].some((el) => /Dutton fav\./.test(el.textContent)));
    const pastNotes = await noteEdges(page);
    assert.ok(pastNotes.length, `${width}px: a past term has notes in its preferred-PM column`);
    assert.deepEqual(pastNotes.filter((n) => n.off > 1), [], `${width}px: a past term's notes end where the figures do`);
    const widths = await page.$$eval("#list .ledger", (els) => els.filter((el) => el.getBoundingClientRect().width && el.querySelector(".headings th:nth-child(4)")?.textContent.includes("Preferred PM")).map((el) => ({
      sample: el.querySelector(".headings th:nth-child(3)")?.getBoundingClientRect().width || 0,
      full: el.getBoundingClientRect().width,
    })));
    assert.ok(widths.length && widths.every((w) => w.sample / w.full > 0.08 && w.sample / w.full <= 0.095), `${width}px: sample gains a little width over the former 7% allocation`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px: no horizontal document overflow`);
    assert.ok(await page.$eval("#list .measure-head", (el) => !/Hanson/.test(el.textContent)), `${width}px: historical leadership has no Hanson header`);
    console.log(`PASS: ${width}px — 9% sample column and no historical Hanson column`);
  }
  assert.deepEqual(errors, [], "no page errors");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
console.log("PASS: Dawn leadership phone grid, labels, sorting and historical PPM sublabel");
