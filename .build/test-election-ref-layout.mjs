/* the election reference row in the browser (the one that opened the term has test-dawn-previous-election.mjs): on a past term it heads the Primary and 2PP lists, its
   figures sit in the polls' columns on a laptop and a phone, a tap opens the state and Senate tables, an old election's included, and the current term has none */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (file.endsWith("/")) file += "index.html";
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", types[path.extname(full)] || "application/octet-stream");
  fs.createReadStream(full).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, args: ["--no-sandbox"] });
const errors = [];
try {
  for (const [width, height] of [[1280, 850], [390, 714]]) {
    const page = settled(await browser.newPage());
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.setViewport({ width, height });
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "networkidle0", timeout: 90000 });
    assert.equal(await page.$(".ref-ledger:not(.opens)"), null, `${width}px: the current term has no result of its own`);
    await page.select("#cycle", "2022");
    await page.waitForFunction(() => document.querySelector("#list > .ref-ledger") && !document.querySelector("#list").textContent.includes("Loading historical"));
    const ref = await page.evaluate(() => JSON.parse(document.querySelector("#polls-data").textContent).electionRefs["2022"]);
    assert.equal(ref.year, 2025, "the 2025 view's row is the 2025 election");
    assert.equal(await page.$eval("#list", (l) => l.firstElementChild.classList.contains("ref-ledger")), true, `${width}px: the row heads the list`);
    assert.equal(await page.$eval(".ref-ledger .month-title span", (e) => e.textContent), "2025 federal election: Labor re-elected", `${width}px: the title line says who won`);
    assert.equal(await page.$eval(".ref-ledger .headings .measure-head:last-child > span", (e) => e.textContent), "Informal", `${width}px: the election-result column is renamed`);
    assert.match(await page.$eval("#list table:not(.ref-ledger) .headings .measure-head:last-child", (e) => e.textContent), /Undecided/, `${width}px: ordinary polls keep their Undecided heading`);
    /* Primary: each figure in its party's column, as the first poll below it */
    const cols = await page.evaluate(() => {
      const centre = (el) => { const r = el.getBoundingClientRect(); return (r.left + r.right) / 2; };
      const refCells = [...document.querySelector(".ref-row").querySelectorAll(":scope > td.value")], poll = document.querySelector("#list table:not(.ref-ledger) tr.poll");
      const pollCells = [...poll.querySelectorAll(":scope > td.value")];
      return { n: refCells.length, m: pollCells.length, off: refCells.map((c, i) => Math.abs(centre(c) - centre(pollCells[i]))),
        text: refCells.map((c) => c.textContent.trim()), party: refCells.map((c) => c.dataset.party) };
    });
    assert.equal(cols.n, cols.m, `${width}px Primary: one figure a party column`);
    assert.ok(cols.off.every((d) => d < 1), `${width}px Primary: figures sit in the polls' columns (${cols.off.map((d) => d.toFixed(1))})`);
    const want = { "L/NP": ref.p.lnp, ALP: ref.p.alp, GRN: ref.p.grn, ON: ref.p.onp, OTH: ref.p.oth };
    cols.party.forEach((p, i) => assert.equal(Number(cols.text[i]), want[p], `${width}px Primary: ${p} reads the record`));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px: no sideways overflow`);
    /* set apart by a dark line above and larger figures, not a tint: same ground and left edge as a poll (owner, 1 Jan 2027) */
    const look = await page.evaluate(() => {
      const ref = document.querySelector(".ref-row"), poll = document.querySelector("#list table:not(.ref-ledger) tr.poll"), css = (el) => getComputedStyle(el);
      const line = [document.querySelector(".ref-ledger .headings"), document.querySelector(".ref-ledger .headings th")].map(css).find((c) => parseFloat(c.borderBottomWidth) > 0);
      return { ground: css(ref).backgroundColor, left: ref.querySelector(".expand").getBoundingClientRect().left - poll.querySelector(".expand").getBoundingClientRect().left,
        bigger: parseFloat(css(ref.querySelector(".number")).fontSize) - parseFloat(css(poll.querySelector(".number")).fontSize), line: line?.borderBottomColor, width: line?.borderBottomWidth, ink: css(document.body).color };
    });
    assert.deepEqual([look.ground, look.left, look.line, look.width], ["rgba(0, 0, 0, 0)", 0, look.ink, "2px"], `${width}px: the count sits on the polls' ground and edge under a dark line (${JSON.stringify(look)})`);
    assert.ok(look.bigger >= 3, `${width}px: its figures are larger than a poll's`);
    /* the compact and phone notes give the informal share and turnout, with the phone naming informal */
    const basis = await page.$eval(".ref-row > td.basis", (td) => {
      const shown = [...td.querySelectorAll(".basis-short,.basis-long")].find((e) => e.getClientRects().length), cast = shown.querySelector(".ref-cast");
      const r = td.getBoundingClientRect(), c = cast.getBoundingClientRect();
      return { text: shown.textContent, short: shown.classList.contains("basis-short"), lines: cast.getClientRects().length, inside: c.right <= r.right + 0.5 };
    });
    assert.equal(basis.text, `${ref.informal.toFixed(1)}%${basis.short ? "" : " informal"}, from a turnout of ${ref.turnout.toFixed(1)}%`, `${width}px: the responsive basis line gives the informal share and turnout (${basis.text})`);
    if (width < 1024) assert.ok(basis.lines === 1 && basis.inside, `${width}px: the informal share and turnout sit together inside the row`);
    /* opened: the House by state first in Primary, every line inside the screen; closed again on a second tap */
    await page.click(".ref-row > td.value");
    const opened = await page.$eval("#d-ref", (x) => ({ hidden: x.hidden, head: x.querySelector("h3")?.textContent, rows: [...x.querySelectorAll("h3 + .scroll tbody tr")].map((r) => r.firstElementChild.textContent),
      fits: x.getBoundingClientRect().right <= innerWidth + 0.5 }));
    assert.deepEqual(opened, { hidden: false, head: "House primary vote by state (%)", rows: ["Australia", "NSW", "Vic", "Qld", "WA", "SA", "Tas", "ACT", "NT"], fits: true }, `${width}px: the row opens to the House by state`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px: no sideways overflow when opened`);
    await page.click(".ref-row > td.value");
    assert.equal(await page.$eval("#d-ref", (x) => x.hidden), true, `${width}px: a second tap closes it`);
    assert.equal(await page.$$eval("#list tr.poll + tr.extra:not([hidden])", (e) => e.length), 0, `${width}px: no poll opens with it`);
    /* sorting and filtering leave it where it is */
    if (width > 1024) {
      await page.click("#list table:not(.ref-ledger) button[data-sort^='party:']");
      assert.equal(await page.$eval("#list", (l) => l.firstElementChild.classList.contains("ref-ledger")), true, "a column sort keeps the row on top");
    }
    /* 2PP: the result's pair, no lean */
    await page.$eval("#tabs button[data-f=twopp]", (b) => b.click());
    await page.waitForFunction(() => document.body.dataset.f === "twopp" && document.querySelector(".ref-ledger"));
    const tp = await page.$$eval(".ref-ledger:not(.opens) .ref-row > td.value", (cs) => cs.map((c) => c.textContent.replace(/\s+/g, "")));
    assert.equal(tp[0], `${ref.tpp.toFixed(1)}–${(100 - ref.tpp).toFixed(1)}`, `${width}px 2PP: the result's pair`);
    assert.ok(tp.slice(1).every((t) => t === ""), `${width}px 2PP: no lean on the result`);
    /* Leaders: none */
    if (await page.$("#tabs button[data-f=leaders]")) {
      await page.$eval("#tabs button[data-f=leaders]", (b) => b.click());
      await page.waitForFunction(() => document.body.dataset.f === "leaders");
      assert.equal(await page.$(".ref-ledger"), null, `${width}px: no election row on Leaders`);
    }
    /* One Nation's sub-4% national shares are still measured results, not missing values. */
    await page.$eval("#tabs button[data-f=primary]", (b) => b.click());
    await page.select("#cycle", "2001");
    await page.waitForFunction(() => /^2004/.test(document.querySelector(".ref-ledger .month-title span")?.textContent || ""));
    const ref2004 = await page.$eval(".ref-ledger", (table) => ({
      heads: [...table.querySelectorAll(".headings .measure-head abbr")].map((el) => el.textContent),
      parties: [...table.querySelectorAll(".ref-row > td.value[data-party]")].map((el) => el.dataset.party),
      cells: table.querySelector(".ref-row").children.length,
      span: table.querySelector("#d-ref > td").colSpan,
    }));
    for (const parties of [ref2004.heads, ref2004.parties]) assert.deepEqual(parties, ["L/NP", "ON", "ALP", "GRN", "OTH"], `${width}px: the 2004 summary includes One Nation's measured national share`);
    assert.equal(ref2004.cells, ref2004.span, `${width}px: the 2004 summary and detail span the same table`);
    await page.click(".ref-row .expand");
    const states2004 = await page.$eval("#d-ref", (detail) => {
      const table = detail.querySelector("h3 + .scroll table.tb");
      const heads = [...table.querySelectorAll("thead th")].map((el) => el.textContent);
      return { heads, widths: [...table.tBodies[0].rows].map((row) => row.children.length),
        national: [...table.tBodies[0].rows[0].cells].map((el) => el.textContent) };
    });
    assert.deepEqual(states2004.heads, ["", "L/NP", "ON", "ALP", "GRN", "OTH"], `${width}px: the 2004 state table also carries One Nation`);
    assert.deepEqual(states2004.national, ["Australia", "46.7", "1.2", "37.6", "7.2", "7.3"], `${width}px: the surviving figures retain their party columns`);
    assert.ok(states2004.widths.every((n) => n === states2004.heads.length), `${width}px: every state row follows the header`);
    await page.select("#cycle", "2013");
    await page.waitForFunction(() => /^2016/.test(document.querySelector(".ref-ledger .month-title span")?.textContent || ""));
    const ref2016 = await page.$eval(".ref-ledger", (table) => ({
      heads: [...table.querySelectorAll(".headings .measure-head abbr")].map((el) => el.textContent),
      cells: [...table.querySelectorAll(".ref-row > td.value")].map((el) => el.textContent.trim()),
    }));
    assert.deepEqual(ref2016.heads, ["L/NP", "ON", "ALP", "GRN", "OTH"], `${width}px: the 2016 compact row includes One Nation nationally`);
    assert.deepEqual(ref2016.cells, ["42", "1.3", "34.7", "10.2", "11.7"], `${width}px: One Nation's 2016 share comes out of Others`);
    await page.click(".ref-row .expand");
    const states2016 = await page.$eval("#d-ref", (detail) => {
      const table = detail.querySelector("h3 + .scroll table.tb"), heads = [...table.querySelectorAll("thead th")].map((el) => el.textContent);
      return { heads, national: table.tBodies[0].rows[0].textContent, qld: [...table.tBodies[0].rows].find((row) => row.cells[0].textContent === "Qld").textContent };
    });
    assert.deepEqual(states2016.heads, ["", "L/NP", "ON", "ALP", "GRN", "OTH"], `${width}px: the expanded 2016 state table keeps One Nation`);
    assert.ok(!states2016.national.includes("–") && !states2016.qld.includes("–"), `${width}px: the expanded 2016 national and Queensland rows both have One Nation's share`);
    /* an election before the AEC's downloads opens too, in both facets, with its notes and its source */
    await page.select("#cycle", "1958");
    await page.waitForFunction(() => /^1961/.test(document.querySelector(".ref-ledger .month-title span")?.textContent || ""));
    for (const [facet, head, count] of [["primary", "House primary vote by state (%)", 3], ["twopp", "Two-party preferred by state (%)", 3]]) {
      await page.$eval(`#tabs button[data-f=${facet}]`, (b) => b.click());
      await page.waitForFunction((f) => document.body.dataset.f === f && document.querySelector(".ref-ledger"), {}, facet);
      await page.click(".ref-row .expand");
      const old = await page.$eval("#d-ref", (x) => { x.querySelectorAll("details").forEach((d) => { d.open = true; });
        return { hidden: x.hidden, head: x.querySelector("h3")?.textContent, tables: x.querySelectorAll("table").length, text: x.textContent, link: x.querySelector("a")?.href,
          fits: [...x.querySelectorAll("p,table")].every((n) => n.getBoundingClientRect().right <= innerWidth + 0.5) }; });
      assert.ok(!old.hidden && old.fits, `${width}px ${facet}: 1961 opens inside the screen`);
      assert.equal(old.head, head, `${width}px ${facet}: 1961 leads with the open facet's table`);
      assert.equal(old.tables, count, `${width}px ${facet}: 1961 has House, Senate and two-party tables`);
      assert.match(old.text, /Estimates: preferences were not all counted until 1983/, `${width}px ${facet}: 1961's two-party figures are called estimates`);
      assert.match(old.link, /federal_elections_to_2010_parl_library\.pdf$/, `${width}px ${facet}: 1961 links its source`);
    }
    /* every past term (owner, 1 Jan 2027): the count has a figure for each party the term's polls have a column for, and no
       other, so Others holds the same parties in both; the figures make 100 and agree with the opened national line */
    if (width < 1024) {
      await page.$eval("#tabs button[data-f=primary]", (b) => b.click());
      const terms = await page.$$eval("#cycle option", (o) => o.map((x) => x.value).filter((v) => /^\d{4}$/.test(v)));
      assert.ok(terms.length > 25, `every past term is in the menu (${terms.length})`);
      for (const term of terms) {
        await page.select("#cycle", term);
        await page.waitForFunction((t) => document.body.dataset.term === t && document.querySelector("#list tr.ref-row") && document.querySelector("#list tr.poll") && !document.querySelector("#list").textContent.includes("Loading "), {}, term);
        await page.click(".ref-row .expand");
        const t = await page.evaluate(() => {
          const words = (root, s) => [...root.querySelectorAll(s)].map((el) => el.textContent.trim()), ref = document.querySelector(".ref-ledger"), opened = ref.querySelector("#d-ref table");
          return { year: ref.querySelector(".month-title span").textContent.slice(0, 4), heads: words(ref, ".headings .measure-head abbr"), values: words(ref, ".ref-row > td.value"),
            /* the election study is in the count's own table, so its parties are read off its row */
            polled: [...new Set([...[...document.querySelectorAll("#list table:not(.ref-ledger)")].flatMap((el) => words(el, ".headings .measure-head abbr")), ...[...ref.querySelectorAll("tr.poll > td[data-party]")].filter((td) => td.querySelector(".number")).map((td) => td.dataset.party)])],
            opened: Object.fromEntries(words(opened, "thead th").map((h, i) => [h, opened.tBodies[0].rows[0].cells[i].textContent])) };
        });
        assert.deepEqual([...t.heads].sort(), t.polled.sort(), `${t.year}: the count's parties are the polls' parties`);
        assert.ok(t.values.every((v) => /^\d/.test(v)), `${t.year}: each has a figure (${t.values})`);
        assert.ok(Math.abs(t.values.reduce((a, v) => a + Number(v), 0) - 100) < 0.16, `${t.year}: the figures make 100 (${t.values})`);
        /* 1943's sources differ on the Coalition, as its opened row says */
        if (t.year !== "1943") t.heads.forEach((h, i) => assert.ok(Math.abs(Number(t.opened[h]) - Number(t.values[i])) < 0.11, `${t.year} ${h}: ${t.values[i]} in the row, ${t.opened[h]} opened`));
      }
    }
    await page.close();
  }
  /* who won, in words beside the heading, in every term and every view with a result (owner, 1 Jan 2027): one line at any
     width, beside the heading everywhere but the longest, 2010's, and the longer "Previous election" on the narrowest phones, and no taller than a month's
     heading; the party's name readable in its colour in both themes, and the table's own name saying it too */
  {
    const page = settled(await browser.newPage());
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.setViewport({ width: 390, height: 844 });
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelectorAll("#list tr.poll").length > 5);
    const terms = await page.$$eval("#cycle option", (o) => o.map((x) => x.value).filter((v) => /^\d{4}$/.test(v)));
    for (const facet of ["primary", "twopp", "seats"]) for (const term of facet === "seats" ? ["2022", "all"] : [...terms, "all"]) {
      await page.select("#cycle", term);
      await page.waitForFunction((f) => document.querySelector(`#tabs button[data-f=${f}]`), {}, facet);
      await page.$eval(`#tabs button[data-f=${facet}]`, (b) => b.click());
      const least = term !== "all" ? 1 : facet === "seats" ? 2 : terms.length;
      await page.waitForFunction((t, f, n) => document.body.dataset.term === t && document.body.dataset.f === f && document.querySelectorAll("#list .ref-ledger").length >= n && !document.querySelector("#list").textContent.includes("Loading "), { timeout: 60000 }, term, facet, least);
      for (const width of [320, 375, 430, 820, 1280]) {
        await page.setViewport({ width, height: 844 });
        const seen = await page.evaluate(() => {
          for (const el of document.querySelectorAll("#list .shut, #list .far")) el.classList.remove("shut", "far");
          const refs = JSON.parse(document.querySelector("#polls-data").textContent).electionRefs, month = document.querySelector("#list table:not(.ref-ledger) .month-title")?.getBoundingClientRect().height;
          return [...document.querySelectorAll("#list .ref-ledger")].map((t) => {
            const r = refs[t.querySelector(".ref-row").dataset.election], h = t.querySelector("h2").getBoundingClientRect(), span = t.querySelector(".month-title span"), s = span.getBoundingClientRect();
            return { year: r.year, opens: t.matches(".opens"), want: { alp: "Labor", lnp: "Coalition" }[r.won.k] + " " + r.won.how, text: span.innerText, label: t.getAttribute("aria-label"), beside: s.top < h.bottom - 2, lines: span.querySelector("b").getClientRects().length,
              lineH: s.height, right: s.right, tall: t.querySelector(".month-title").getBoundingClientRect().height, month };
          });
        });
        for (const r of seen) {
          const where = `${width}px ${facet} ${term}, ${r.year}`, year = term === "all" ? "" : width < 449 ? `${r.year}: ` : `${r.year} federal election: `;
          assert.equal(r.text, year + r.want, `${where}: says who won`);
          assert.ok(r.label.includes(`${r.year}, ${r.want}`), `${where}: so does the table's name (${r.label})`);
          assert.ok(r.lineH < 24 && r.right <= width, `${where}: on one line, on the screen`);
          assert.ok(r.beside || ((r.year === 2010 || r.opens) && width < 375) || (r.opens && r.year === 2010 && width < 430), `${where}: beside the heading`);
          if (r.beside && r.month) assert.ok(Math.abs(r.tall - r.month) < 3, `${where}: as tall as a month's heading (${r.tall} v ${r.month})`);
        }
      }
    }
    for (const theme of ["light", "dark"]) {
      await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: theme }]);
      for (const term of ["1996", "2022"]) {
        await page.select("#cycle", term);
        await page.waitForFunction((t) => document.body.dataset.term === t && document.querySelector("#list .ref-ledger"), {}, term);
        const ratio = await page.$eval(".ref-ledger .month-title b", (b) => {
          const cv = document.createElement("canvas").getContext("2d");
          const light = (c) => { cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const [r, g, b] = [...cv.getImageData(0, 0, 1, 1).data].map((v) => (v / 255 <= 0.03928 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
          const [x, y] = [light(getComputedStyle(b).color), light(getComputedStyle(document.body).backgroundColor)].sort((a, b) => b - a);
          return (x + 0.05) / (y + 0.05);
        });
        assert.ok(ratio >= 4.5, `${theme} ${term}: the winner's name is readable in its colour (${ratio.toFixed(2)}:1)`);
      }
    }
    await page.close();
  }
  /* a result with fewer parties than its term's polls still fills a phone's width, in as many columns as it has parties
     and under its own headings, and lines up with any month below it that has as many (owner, 1 Jan 2027) */
  {
    const page = settled(await browser.newPage());
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.setViewport({ width: 390, height: 844 });
    for (const [facet, term, least] of [["primary", "1987", 1], ["primary", "1972", 1], ["primary", "1998", 1], ["primary", "all", 25], ["seats", "2022", 1], ["seats", "all", 2]]) {
      await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=${facet}`, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => document.querySelectorAll("#list tr.poll").length > 5);
      await page.select("#cycle", term);
      await page.waitForFunction((least) => document.querySelectorAll("#list .ref-ledger").length >= least && !document.querySelector("#list").textContent.includes("Loading "), { timeout: 60000 }, least);
      for (const width of [430, 390, 375, 320]) {
        await page.setViewport({ width, height: 844 });
        const rows = await page.evaluate(() => {
          for (const el of document.querySelectorAll("#list .shut, #list .far")) el.classList.remove("shut", "far");
          const edges = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.right]; };
          const shown = (els) => [...els].filter((el) => el.getClientRects().length).map(edges);
          const months = [...document.querySelectorAll("#list table:not(.ref-ledger)")].slice(0, 12).map((t) => shown(t.querySelector("tr.poll").querySelectorAll(":scope > td.value")));
          return [...document.querySelectorAll("#list .ref-ledger")].map((t) => ({ year: t.querySelector(".ref-row").dataset.election, row: edges(t.querySelector(".ref-row")),
            heads: shown(t.querySelectorAll(".measure-head")), cells: shown(t.querySelectorAll(".ref-row > td.value")), months }));
        });
        const near = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x[0] - b[i][0]) < 1 && Math.abs(x[1] - b[i][1]) < 1);
        for (const r of rows) {
          const where = `${width}px ${facet} ${term}, the ${r.year} term's result`;
          assert.ok(Math.abs(r.cells[0][0] - r.row[0]) < 1 && Math.abs(r.cells.at(-1)[1] - r.row[1]) < 1, `${where} runs the row's whole width: ${JSON.stringify(r.cells)} in ${r.row}`);
          assert.ok(near(r.heads, r.cells), `${where} has each figure under its heading`);
          for (const m of r.months) if (m.length === r.cells.length) assert.ok(near(m, r.cells), `${where} shares the columns of a month with as many parties`);
        }
      }
    }
    await page.close();
  }
  assert.deepEqual(errors, [], "no page errors");
  console.log("PASS: the election row heads past terms' Primary and 2PP lists, in the polls' columns at 1280px and 390px");
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
