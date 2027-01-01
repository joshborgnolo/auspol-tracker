// The polls table's 2PP rows (owner's pick, 30 Dec 2026): in each contest the implied and the published figure have a
// column each, then the lean and the house lean. Every heading sits over its own figures, the dashes of a column's pairs
// share one line, the leader is in bold and the leans aren't, and every column sorts by what it shows. A contest is named
// above its columns only where the list has two, this term and all terms; a past term has one, so nothing names it there
// but the table's own name, for a screen reader (owner, 1 Jan 2027).
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let name = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (name.endsWith("/")) name += "index.html";
  const file = path.join(ROOT, name);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
  /* the 2019 term is handed over with no published figure, to see a term that has none */
  if (/cycle-source\.2019\./.test(file)) return res.end(JSON.stringify(JSON.parse(fs.readFileSync(file, "utf8"), (k, v) => ["tpp_alp", "tpp_lnp", "tppRb"].includes(k) ? null : v)));
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--disable-background-networking"] });

/* the first tables on the page, measured from the ink: headings, pairs, dashes and leans, column by column */
const measure = () => {
  const ink = (el) => { const r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(); return { left: b.left, right: b.right, mid: (b.left + b.right) / 2 }; };
  return [...document.querySelectorAll("#list table.tp:not(.ref-ledger)")].slice(0, 4).map((t) => ({
    label: t.getAttribute("aria-label"), headRows: t.tHead.rows.length, titled: !!t.querySelector(".month-title"), marks: t.querySelectorAll(".groups").length,
    heads: [...t.querySelectorAll(".measure-head")].map((th) => ({ text: th.innerText.replace(/[▾▴]/, "").trim(), ...ink(th.querySelector("button > span")), end: ink(th.querySelector("button > span")).right })),
    groups: [...t.querySelectorAll(".groups [scope=colgroup]")].filter((g) => g.getClientRects().length).map((g) => ({ text: g.textContent, left: ink(g).left, right: g.getBoundingClientRect().right })),
    rows: [...t.querySelectorAll("tr.poll")].filter((tr) => tr.getClientRects().length).map((tr) => ({ key: tr.dataset.poll, height: tr.getBoundingClientRect().height, cells: [...tr.querySelectorAll("td.tp-c")].map((td) => {
      const box = td.getBoundingClientRect(), i = ink(td), [a, b] = td.querySelectorAll(".pr b"), dash = td.querySelector(".tp-dash");
      return { text: td.textContent, ...i, inside: i.left >= box.left - 0.75 && i.right <= box.right + 0.75, dash: dash && ink(dash).mid,
        pair: a && [a, b].map((x) => ({ v: +x.textContent, weight: +getComputedStyle(x).fontWeight })), lean: td.classList.contains("ln") && td.querySelector("b") ? +getComputedStyle(td.querySelector("b")).fontWeight : null };
    }) })),
  }));
};
function check(tables, { where, wide, contests, own, past = false }) {
  assert(tables.length > 0 && tables.some((t) => t.rows.length > 1), `${where}: there are rows to check`);
  for (const t of tables) {
    const implied = (c) => c === "Labor v One Nation" ? "Estimated" : "Implied";
    assert.deepEqual(t.heads.map((h) => h.text), contests.flatMap((c) => own ? [implied(c), "Published", "Lean", "House lean"] : ["Published", implied(c), "Lean", "House lean"]), `${where}: the headings`);
    if (past) {
      assert.deepEqual([t.groups.length, t.marks, t.headRows], [0, 0, t.titled ? 2 : 1], `${where}: the only contest isn't named above the columns, nor is a row left empty for it`);
      assert(t.label.includes(contests[0]), `${where}: the table's name says which parties the pairs are for: ${t.label}`);
    } else if (wide) {
      assert.deepEqual(t.groups.map((g) => g.text), contests, `${where}: each contest is named`);
      t.groups.forEach((g, i) => assert(g.left <= t.heads[i * 4].left && g.right >= t.heads[i * 4 + 3].right, `${where}: ${g.text} is over its own four columns`));
    } else assert.equal(t.groups.length, 0, `${where}: the switch names the contest on a phone`);
    for (let c = 0; c < t.heads.length; c++) {
      const cells = t.rows.map((r) => r.cells[c]), head = t.heads[c], pairs = cells.filter((x) => x.pair), kind = c % 4;
      assert(cells.every((x) => x.inside), `${where}: ${head.text}'s figures stay in their column`);
      if (kind < 2) {
        if (!wide && kind === 0) assert(cells.every((x) => Math.abs(x.left - head.left) < 2), `${where}: the first column starts under its heading`);
        else {
          assert(pairs.every((x) => Math.abs(x.dash - pairs[0].dash) < 0.75), `${where}: ${head.text}'s dashes share one line`);
          assert(cells.every((x) => Math.abs((x.dash ?? x.mid) - head.mid) < 6), `${where}: ${head.text} is centred over its figures`);
        }
        for (const x of pairs) {
          const [a, b] = x.pair, lead = Math.max(a.v, b.v);
          for (const side of x.pair) assert.equal(side.weight >= 600, side.v === lead, `${where}: ${x.text}: bold is the leader's alone, or both sides' when level`);
          if ((kind === 0) === own) assert.match(x.text, /^\d+\.\d–\d+\.\d$/, `${where}: the site's own figures carry a decimal`);
        }
      } else {
        assert(cells.every((x) => Math.abs(x.right - head.end) < 6), `${where}: ${head.text} ends where its figures do`);
        assert(cells.every((x) => /^(–|[+−]\d+\.\d|0\.0)$/.test(x.text) && (x.lean ?? 400) === 400), `${where}: a lean has its sign and a decimal, and isn't bold`);
      }
    }
  }
}

try {
  for (const width of [320, 390, 1040, 1280]) {
    const wide = width > 1024, page = settled(await browser.newPage()), errors = [], BOTH = ["Labor v Coalition", "Labor v One Nation"];
    page.setDefaultTimeout(45000);
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.setViewport({ width, height: 900 });
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=twopp`, { waitUntil: "load" });
    await page.waitForFunction(() => document.body.dataset.f === "twopp" && document.querySelector("tr.poll"));
    await page.evaluate(() => document.fonts.ready.then(() => 0));
    const at = (s) => `${width}px, ${s}`;
    const first = await page.evaluate(measure);
    check(first, { where: at("implied"), wide, contests: wide ? BOTH : BOTH.slice(0, 1), own: true });
    if (!wide) {
      const heights = first.flatMap((t) => t.rows.map((r) => r.height)).sort((a, b) => a - b);
      assert(heights[heights.length >> 1] < 75, at(`a poll takes its name and one line of figures (${heights[heights.length >> 1]}px)`));
      await page.$eval("#rival", (b) => b.click());
      check(await page.evaluate(measure), { where: at("One Nation"), wide, contests: BOTH.slice(1), own: true });
      await page.$eval("#rival", (b) => b.click());
    }
    await page.$eval("#basis-toggle", (b) => b.click());
    check(await page.evaluate(measure), { where: at("published"), wide, contests: wide ? BOTH : BOTH.slice(0, 1), own: false });
    await page.$eval("#basis-toggle", (b) => b.click());

    /* every column sorts by what it shows, polls without a figure last */
    for (let c = 0; c < (wide ? 8 : 4); c++) {
      await page.evaluate((c) => document.querySelector(`#list [data-sort=m${c}]`).click(), c);
      const got = await page.evaluate((c) => ({ label: document.querySelector("#list table").getAttribute("aria-label"), sort: document.querySelector(`#list [data-sort=m${c}]`).closest("th").getAttribute("aria-sort"),
        v: [...document.querySelectorAll("#list tr.poll")].map((r) => r.querySelectorAll("td.tp-c")[c]).map((td) => { const t = (td.querySelector("b") ?? td).textContent.replace("−", "-"); return t === "–" ? null : +t; }) }), c);
      const some = got.v.filter((v) => v != null), sign = got.sort === "descending" ? -1 : 1;
      assert(some.length > 5 && got.v.slice(some.length).every((v) => v == null), at(`column ${c}: polls without the figure are last`));
      assert(some.every((v, i) => !i || sign * (v - some[i - 1]) >= 0), at(`column ${c} is in order, ${got.sort}`));
      if (wide) assert(got.label.endsWith(BOTH[c < 4 ? 0 : 1]), at(`column ${c}: the table says which contest it is sorted by`));
    }
    if (wide) check(await page.evaluate(measure), { where: at("sorted"), wide, contests: BOTH, own: true });

    /* a row still opens */
    await page.$eval("#list tr.poll td.tp-c", (td) => td.click());
    assert.equal(await page.$eval("#list tr.poll + tr.extra", (x) => x.hidden), false, at("a tap on a figure opens the poll"));

    /* a past term has one contest, and its election's result the same pair */
    await page.select("#cycle", "2022");
    await page.waitForFunction(() => document.querySelector("#list .ref-ledger") && document.querySelector("#list table:not(.ref-ledger) tr.poll"));
    const pastTerm = async (name) => {
      const where = at(name), past = { wide, contests: BOTH.slice(0, 1), own: true, past: true };
      check(await page.evaluate(measure), { ...past, where });
      const ref = await page.$eval("#list .ref-ledger", (t) => ({ text: t.textContent, label: t.getAttribute("aria-label"), head: t.querySelector(".measure-head").textContent }));
      assert(!ref.text.includes("Labor v") && ref.head === "2PP" && ref.label.endsWith(BOTH[0]), `${where}: the election's pair is headed 2PP: ${JSON.stringify([ref.head, ref.label])}`);
      await page.evaluate(() => document.querySelector("#list [data-sort=m0]").click());
      const sorted = await page.evaluate(measure);
      assert(sorted.length === 1 && !sorted[0].titled, `${where}: sorted, the polls are one table`);
      check(sorted, { ...past, where: where + ", sorted" });
      await page.$eval("#sort-by", (b) => { b.click(); b.click(); });
    };
    await pastTerm("2022–25");
    await page.select("#cycle", "1998");
    await page.waitForFunction(() => document.querySelector("#list .ref-ledger")?.textContent.includes("2001") && document.querySelectorAll("#list table:not(.ref-ledger) tr.poll").length > 20);
    await pastTerm("1998–2001");
    await page.select("#cycle", "2022");
    await page.waitForFunction(() => document.querySelector("#list .ref-ledger")?.textContent.includes("2025") && document.querySelector("#list table:not(.ref-ledger) tr.poll"));
    const result = await page.$eval("#list .ref-row", (r) => [...r.querySelectorAll("td.tp-c")].map((td) => td.textContent));
    assert(/^\d+\.\d–\d+\.\d$/.test(result[0]) && result.slice(1).every((t) => t === ""), at("the election's own pair, with no published figure or lean"));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), at("nothing runs off the side"));

    /* a term whose polls have no published figure loses that column and the switch to it, and a reader who had picked
       published figures gets them back in the next term that has them */
    await page.$eval("#basis-toggle", (b) => b.click());
    assert.equal(await page.$eval("[data-basis-name]", (e) => e.textContent), "Published 2PP", at("published, before"));
    await page.select("#cycle", "2019");
    await page.waitForFunction(() => document.querySelector("#basis-toggle").disabled && document.querySelectorAll("#list table:not(.ref-ledger) tr.poll").length > 20);
    await page.evaluate(() => finishTables());   // the opening election goes in after the last poll
    const bare = await page.evaluate(() => ({ heads: [...document.querySelectorAll("#list table:not(.ref-ledger)")].map((t) => [...t.querySelectorAll(".measure-head")].map((h) => h.textContent.trim()).join()), cells: [...document.querySelectorAll("#list tr.poll")].slice(0, 30).map((r) => r.querySelectorAll("td.tp-c").length),
      ref: [...document.querySelectorAll("#list .ref-row")].map((r) => r.querySelectorAll("td.tp-c").length), named: /Labor v/.test(document.querySelector("#list").textContent), name: document.querySelector("[data-basis-name]").textContent, off: document.querySelector("#basis-toggle").disabled, wide: document.documentElement.scrollWidth <= innerWidth }));
    assert(bare.heads.length > 3 && bare.heads.every((h) => h === "Implied,Lean,House lean") && bare.cells.every((n) => n === 3) && bare.ref.join() === "3,3" && bare.wide, at("no empty Published column: " + JSON.stringify(bare).slice(0, 200)));
    assert(!bare.named, at("nor the name of its only contest"));
    assert(bare.name === "Implied 2PP" && bare.off, at("and no switch to an empty list"));
    assert.equal(await page.$eval("#method-key", (e) => e.textContent), "Share preferring Labor versus the Coalition, after preferences are distributed according to the preference flows at the last election", at("nor a word on published figures in the subtitle"));
    await page.select("#cycle", "current");
    await page.waitForFunction(() => document.querySelector("[data-basis-name]").textContent === "Published 2PP" && !document.querySelector("#basis-toggle").disabled);
    if (width === 1280) {
      await page.select("#cycle", "all");
      await page.waitForFunction(() => !document.querySelector("#list").textContent.includes("Loading historical"));
      await page.evaluate(() => finishTables());
      check(await page.evaluate(measure), { where: at("all terms"), wide: true, contests: BOTH, own: false });
      const latestON = await page.evaluate(() => {
        const source = JSON.parse(document.querySelector("#polls-data").textContent).polls.find((p) => p.io != null || p.to != null);
        const row = [...document.querySelectorAll("#list tr.poll")].find((r) => r.dataset.poll === source.k);
        return [...row.querySelectorAll("td.tp-c")].map((td) => td.textContent);
      });
      assert.equal(latestON.length, 8, "all terms: an actual ALP-v-ON reading takes the second four cells");
      assert(latestON.slice(4, 6).some((text) => text !== "–"), "all terms: actual current-term ON figures are present");
      /* a month with no Labor v One Nation figure has no columns for one (owner, 30 Dec 2026): the One Nation
         contest starts in June 2025, so May 2025's polls and the 2025 result above them have the Coalition alone */
      const allResult = await page.$eval("#list .ref-row", (row) => [...row.querySelectorAll("td.tp-c")].map((td) => td.textContent));
      assert.equal(allResult.length, 4, "all terms: the 2025 result, in a month with no One Nation figure, has the Coalition contest alone");
      const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      const monthsSeen = async (basis) => {
        const lanes = await page.$$eval("#list table.tp:not(.ref-ledger)", (ts) => ts.map((t) => {
          const rows = [...t.querySelectorAll("tr.poll")];
          return { month: t.querySelector(".month-title h2")?.textContent, lanes: t.classList.contains("lanes"), heads: t.querySelectorAll(".measure-head").length,
            groups: [...t.querySelectorAll(".groups [scope=colgroup]")].map((g) => g.textContent),
            on: rows.some((r) => [...r.querySelectorAll("td.tp-c")].slice(4).some((td) => td.textContent !== "–")) };
        }));
        assert(lanes.length > 100, `all terms, ${basis}: every month's table is in`);
        for (const t of lanes) {
          if (t.lanes) assert(t.on && t.heads === 8, `all terms, ${basis}: ${t.month} shows One Nation's columns only with a figure for them`);
          else assert.deepEqual([t.heads, t.groups], [4, ["Labor v Coalition"]], `all terms, ${basis}: ${t.month} has the Coalition contest alone`);
          const [m, y] = t.month.split(" "), ym = +y * 12 + MONTHS.indexOf(m);
          if (ym < 2025 * 12 + 5) assert(!t.lanes, `all terms, ${basis}: ${t.month}, before One Nation's figures, has no columns for them`);
        }
        assert(lanes.filter((t) => t.lanes).length >= 12, `all terms, ${basis}: the months with One Nation figures keep both contests`);
      };
      await monthsSeen("published");
      await page.$eval("#basis-toggle", (b) => b.click());
      await page.waitForFunction(() => document.querySelector("[data-basis-name]").textContent === "Implied 2PP");
      await page.evaluate(() => finishTables());
      await monthsSeen("implied");
      await page.$eval("#basis-toggle", (b) => b.click());
      await page.waitForFunction(() => document.querySelector("[data-basis-name]").textContent === "Published 2PP");
      await page.select("#cycle", "current");
    }
    assert.deepEqual(errors, [], at("no page errors"));
    await page.close();
  }
  console.log("PASS: the 2PP rows' columns line up under their headings, lead in bold, sort and open, at four widths");
} finally {
  await browser.close();
  server.close();
}
