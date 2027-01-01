#!/usr/bin/env node
/* The phone Sankey margin owns the opponent switch; the three desktop
   figures stay static. Labor's two contests share their state with the trend
   chart; Coalition v One Nation is the diagram's own, and the chart stays put. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the inline opponent-switch regression");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (file.endsWith("/")) file += "index.html";
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("content-type", MIME[path.extname(full)] || "application/octet-stream");
  fs.createReadStream(full).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
const one = (v) => (Math.round(v * 10) / 10).toFixed(1);
const marginOf = (lab) => {
  const lead = lab - 50;
  if (Math.abs(lead) < 0.05) return "even";
  return (lead > 0 ? "+" : "") + one(lead);
};

try {
  const page = await browser.newPage(), errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#flow-margin-head .rival-toggle");
  await page.waitForFunction(() => document.querySelectorAll("#flow-svg .big2").length === 2 && document.querySelectorAll("#tpp-svg .pickend").length === 2);
  /* Comparisons make the shared 2PP key visible, so the opponent switch has to
     carry the legend as well as the selected end tag and its source wording. */
  await page.click("#cmp-ext");
  await page.waitForFunction(() => !document.querySelector("#ext-key").hidden && document.querySelectorAll("#tpp-svg .pickend").length === 1);

  const phoneState = () => page.evaluate(() => {
    const text = (el) => el ? el.textContent.replace(/\s+/g, " ").trim() : "";
    const header = document.querySelector("#flow-margin-head"), button = header.querySelector(".rival-toggle");
    const style = getComputedStyle(button), headStyle = getComputedStyle(header);
    const model = JSON.parse(document.querySelector("#dawn-data").textContent), shares = model.nowShares, rival = button.dataset.r;
    const lab = rival === "lnp"
      ? shares.alp + shares.grn * model.flows.lnp.grn + shares.onp * model.flows.lnp.onp + shares.oth * model.flows.lnp.oth + model.flows.cnr
      : shares.alp + shares.grn * model.flows.on.grn + shares.lnp * model.flows.on.lnp + shares.oth * model.flows.on.oth;
    const rows = [...document.querySelectorAll("#flow-table tr")].map((row) => [...row.cells].map(text));
    const total = rows.find((row) => row[0] === "Total after preferences");
    const probe = document.createElement("span");
    probe.style.color = `var(--${rival})`; document.body.append(probe);
    const partyColor = getComputedStyle(probe).color; probe.remove();
    const svg = document.querySelector("#flow-svg");
    const picked = document.querySelector('#tpp-svg .pickend[aria-pressed="true"]');
    return {
      rival, name: text(button.querySelector("[data-rival-name]")), buttonText: text(button),
      type: button.getAttribute("type"), role: button.getAttribute("role"), checked: button.getAttribute("aria-checked"), aria: button.getAttribute("aria-label"),
      glyphHidden: button.querySelector('span[aria-hidden="true"]')?.textContent === "⇄",
      headerText: text(header), margin: text(header.querySelector("[data-margin]")) || (header.textContent.includes(" even ") ? "even" : ""),
      lab, totals: total.slice(2).map(Number), caption: text(document.querySelector("#flow-table caption")),
      svgAria: svg.getAttribute("aria-label"), figures: [...svg.querySelectorAll(".big2")].map(text),
      footRivals: [...svg.querySelectorAll('text.nm[text-anchor="end"]')].map(text),
      display: style.display, font: [style.fontFamily, style.fontSize, style.fontWeight, style.lineHeight], headFont: [headStyle.fontFamily, headStyle.fontSize, headStyle.fontWeight, headStyle.lineHeight],
      background: style.backgroundColor, borderWidths: [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth], radius: [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius],
      pseudo: getComputedStyle(button, "::before").content, color: style.color, partyColor,
      oldControls: document.querySelectorAll("#flow-ctl, #rival-toggle").length,
      tppPick: picked?.dataset.pick, tppPressed: picked?.getAttribute("aria-pressed"), tppMode: text(document.querySelector("#tpp-fig .tip")), tppSource: text(document.querySelector("#tpp-src")),
      extKey: text(document.querySelector("#ext-key")), note: text(document.querySelector("#flow-note")), flowDek: text(document.querySelector("#flow-dek")),
      visibleSwitches: [...document.querySelectorAll(".rival-toggle")].filter((el) => el.getClientRects().length).length,
    };
  });
  const checkPhone = async (expected) => {
    const s = await phoneState(), rivalName = expected === "lnp" ? "Coalition" : "One Nation", next = expected === "lnp" ? "Labor v One Nation" : "Coalition v One Nation";
    assert.equal(s.rival, expected, "the summary button carries the current opponent");
    assert.equal(s.oldControls, 0, "the old phone pill and its title box are absent");
    assert.equal(s.visibleSwitches, 1, "the phone has exactly one visible opponent switch");
    assert.equal(s.type, "button", "the inline switch is a native button");
    assert.deepEqual([s.role, s.checked], [null, null], "three contests are no on-off switch");
    assert.equal(s.aria, `${rivalName}. Switch to ${next}`, "the accessible action names the contest it goes to");
    assert.equal(s.name, rivalName, "the stable child span names the current opponent");
    assert.equal(s.buttonText, `${rivalName} ⇄`, "the visible name is followed by the site's switch glyph");
    assert.ok(s.glyphHidden, "the decorative switch glyph stays out of the accessible name");
    assert.ok(s.headerText.includes(`against ${expected === "lnp" ? "the " : ""}${rivalName} ⇄`), "the rendered sentence keeps 'the' only before Coalition");
    assert.equal(s.flowDek, `% of the vote received by Labor versus ${expected === "lnp" ? "the " : ""}${rivalName} after preferences are distributed under preference-flow assumptions`, "the flow dek names the selected opponent with 'the' only before Coalition");
    assert.equal(s.margin, marginOf(s.lab), "the lead is the model's Labor total minus 50");
    assert.ok(s.headerText.startsWith(`Labor is ${s.margin} against `), "the summary uses the same model lead");
    assert.deepEqual(s.totals, [Number(one(s.lab)), Number(one(100 - s.lab))], "the accessible Sankey totals keep the unrounded model calculation");
    assert.deepEqual(s.figures, [one(s.lab) + "%", one(100 - s.lab) + "%"], "the two large Sankey figures match those totals");
    assert.deepEqual(s.footRivals, [rivalName], "the Sankey's facing end label is the selected opponent");
    assert.equal(s.caption, `Preference flows, Labor v ${rivalName}, points of the vote`, "the accessible Sankey table follows the opponent");
    assert.equal(s.svgAria, `Sankey diagram: after preferences, Labor ${one(s.lab)}%, ${rivalName} ${one(100 - s.lab)}%.`, "the Sankey's accessible label carries the same opponent and figures");
    assert.equal(s.display, "inline", "the opponent control is inline text, not a separate control box");
    assert.deepEqual(s.font, s.headFont, "the opponent control inherits the summary heading font");
    assert.equal(s.background, "rgba(0, 0, 0, 0)", "the inline switch has no pill background");
    assert.ok(s.borderWidths.every((v) => v === "0px") && s.radius.every((v) => v === "0px"), "the inline switch has neither a pill rule nor rounded corners");
    assert.equal(s.pseudo, "none", "the old party-dot pseudo-element is gone");
    assert.equal(s.color, s.partyColor, "the inline switch takes the current rival's party colour");
    assert.equal(s.tppPick, expected, "the 2PP chart's selected end tag follows the same opponent state");
    assert.equal(s.tppPressed, "true", "that 2PP end tag is the pressed one");
    assert.ok(s.tppMode.includes(`Labor v ${rivalName}`), "the 2PP readout names the selected pairing");
    if (expected === "lnp") {
      assert.ok(s.tppSource.includes("2025 election’s preference flows"), "the 2PP source uses the Coalition flow basis");
      assert.ok(s.extKey.includes("Bonham") && s.extKey.includes("Bowe"), "the comparison key shows both Coalition external estimates");
    } else {
      assert.ok(s.tppSource.includes("site’s flows for Labor against One Nation"), "the 2PP source uses the One Nation flow basis");
      assert.ok(s.extKey.includes("Bonham") && !s.extKey.includes("Bowe"), "the comparison key switches to One Nation's external estimate alone");
    }
    return s;
  };

  const coalition = await checkPhone("lnp");
  for (const width of [391, 389, 390]) {
    await page.setViewport({ width, height: 844 });
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  }
  await page.click("#flow-margin-head .rival-toggle");
  await page.waitForFunction(() => document.querySelector("#flow-margin-head .rival-toggle")?.dataset.r === "on");
  const oneNation = await checkPhone("on");
  assert.notEqual(oneNation.margin, coalition.margin, "one click after repeated Sankey redraws changes the summary lead exactly once");
  assert.notDeepEqual(oneNation.figures, coalition.figures, "the Sankey's large figures change with the opponent");
  assert.notEqual(oneNation.note, coalition.note, "the flow explanation changes with the opponent too");

  for (const width of [392, 390]) {
    await page.setViewport({ width, height: 844 });
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  }
  /* the third contest: the diagram's alone */
  const chart = () => page.evaluate(() => ({ svg: document.querySelector("#tpp-svg").innerHTML, pressed: document.querySelector('#tpp-svg .pickend[aria-pressed="true"]')?.dataset.pick, src: document.querySelector("#tpp-src").textContent }));
  const chartBefore = await chart();
  await page.click("#flow-margin-head .rival-toggle");
  await page.waitForFunction(() => document.querySelector("#flow-margin-head .rival-toggle")?.dataset.con === "ln");
  const ln = await page.evaluate(() => {
    const text = (s) => document.querySelector(s).textContent.replace(/\s+/g, " ").trim(), M = JSON.parse(document.querySelector("#dawn-data").textContent), S = M.nowShares, F = M.flows.ln;
    return { coal: S.lnp + S.alp * F.alp + S.grn * F.grn + S.oth * F.oth, head: text("#flow-margin-head"), dek: text("#flow-dek"), note: text("#flow-note"), caption: text("#flow-table caption"),
      figures: [...document.querySelectorAll("#flow-svg .big2")].map((e) => e.textContent), aria: document.querySelector("#flow-margin-head .rival-toggle").getAttribute("aria-label"), wide: document.documentElement.scrollWidth > innerWidth };
  });
  assert.equal(ln.head, `The Coalition is ${marginOf(ln.coal)} against One Nation ⇄`, "the summary turns to the Coalition and One Nation");
  assert.deepEqual(ln.figures, [one(ln.coal) + "%", one(100 - ln.coal) + "%"], "the big figures are the Coalition's and One Nation's");
  assert.equal(ln.dek, "% of the vote received by the Coalition versus One Nation after preferences are distributed under preference-flow assumptions");
  assert.equal(ln.caption, "Preference flows, Coalition v One Nation, points of the vote");
  assert.equal(ln.aria, "One Nation. Switch to Labor v Coalition");
  assert.ok(/the Coalition|One Nation/.test(ln.note) && !/Labor/.test(ln.note), `the line beneath is about these two: ${ln.note}`);
  assert.equal(ln.wide, false, "and it fits the phone");
  assert.deepEqual(await chart(), chartBefore, "the trend chart, its tag and its source stay with Labor v One Nation");
  await page.click("#flow-margin-head .rival-toggle");
  await page.waitForFunction(() => document.querySelector("#flow-margin-head .rival-toggle")?.dataset.con === "lnp");
  await checkPhone("lnp");
  const phoneSankeyHeight = await page.$eval("#flow-fig", (el) => el.getBoundingClientRect().height);
  const phoneSankeyDocTop = await page.$eval("#flow-fig", (el) => el.getBoundingClientRect().top + scrollY);

  await page.click("#flow-edit");
  await page.waitForFunction(() => !document.querySelector("#flow-pop").hidden);
  const checkPanel = async (expected, custom = false) => {
    const s = await page.evaluate(() => {
      const button = document.querySelector("#flow-pop-contest"), style = getComputedStyle(button), text = (el) => el.textContent.replace(/\s+/g, " ").trim();
      const probe = document.createElement("span");
      probe.style.color = `var(--${button.dataset.r})`; document.body.append(probe);
      const partyColor = getComputedStyle(probe).color; probe.remove();
      return {
        text: text(document.querySelector("#flow-pop-h")), name: text(button.querySelector("[data-flow-contest-name]")),
        checked: button.getAttribute("aria-checked"), aria: button.getAttribute("aria-label"), labelledBy: document.querySelector("#flow-pop").getAttribute("aria-labelledby"),
        rows: [...document.querySelectorAll("#flow-rows .fp-row")].map((row) => row.dataset.k),
        background: style.backgroundColor, radius: style.borderRadius, border: style.borderWidth,
        font: [style.fontSize, style.fontWeight], color: style.color, partyColor,
        dot: getComputedStyle(button, "::before").content,
      };
    });
    const headingName = expected === "lnp" ? "the Coalition" : "One Nation", switchName = expected === "lnp" ? "Coalition" : "One Nation";
    const sources = expected === "lnp" ? "the Greens, One Nation, and others" : "the Greens, the Coalition, and others";
    assert.equal(await page.$eval("#flow-dek", (el) => getComputedStyle(el).visibility), "hidden", "the explanatory dek is hidden without collapsing its space");
    assert.ok(await page.evaluate(() => Math.abs(document.querySelector("#flow-pop").getBoundingClientRect().top - document.querySelector("#flow-dek").getBoundingClientRect().top) <= 1), "the popup directly covers the explanatory dek");
    assert.equal(s.text, `Share of preferences from ${sources} reaching Labor versus ${headingName}`, "the dynamic heading names the flow sources, recipient and opponent in full");
    assert.equal(s.labelledBy, "flow-pop-h", "that complete heading is the dialog's accessible title");
    assert.equal(s.name, switchName, "the panel switch names only the current rival");
    assert.equal(s.checked, null, "three contests are no on-off switch");
    assert.ok(s.aria.includes(switchName), "the accessible name follows the visible contest");
    assert.deepEqual(s.rows, expected === "lnp" ? ["grn", "on", "oth"] : ["grn", "lnp", "oth"], "the flow inputs put Greens before either Coalition party listed, then the other source");
    assert.equal(s.background, "rgba(0, 0, 0, 0)", "the panel switch has no pill background");
    assert.equal(s.radius, "0px", "the panel switch has no rounded pill outline");
    assert.equal(s.border, "0px", "the panel switch has no border");
    assert.deepEqual(s.font, ["13.5px", "500"], "the panel switch matches the polls table's compact type");
    assert.equal(s.dot, "none", "the panel switch has no party dot");
    assert.equal(s.color, s.partyColor, "the panel switch takes the current party's colour");
    const height = await page.$eval("#flow-fig", (el) => el.getBoundingClientRect().height);
    assert.ok(height >= phoneSankeyHeight - 0.1, `the settings panel does not compress the phone Sankey: ${height} vs ${phoneSankeyHeight}`);
    const docTop = await page.$eval("#flow-fig", (el) => el.getBoundingClientRect().top + scrollY);
    assert.ok(Math.abs(docTop - phoneSankeyDocTop) < 0.1, `the settings panel leaves the two-party figures in place: ${docTop} vs ${phoneSankeyDocTop}`);
    if (!custom) await checkPhone(expected);
  };
  await checkPanel("lnp");
  await page.$eval("#fp-lnp-grn", (el) => { el.value = Math.max(0, Number(el.value) - 1); el.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await checkPanel("lnp", true);
  await page.$eval("#flow-pop .fp-foot [data-flow-reset]", (el) => el.click());
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.click("#flow-pop-contest");
  await checkPanel("on");
  await page.click("#flow-pop-contest");
  assert.deepEqual(await page.evaluate(() => [document.querySelector("#flow-pop-h").textContent.replace(/\s+/g, " ").trim(), document.querySelector("#flow-pop-contest [data-flow-contest-name]").textContent.replace(/\s+/g, " ").trim(), [...document.querySelectorAll("#flow-rows .fp-row")].map((r) => r.dataset.k).join()]),
    ["Share of preferences from the Greens, Labor, and others reaching the Coalition versus One Nation", "Coalition v One Nation", "grn,alp,oth"], "the panel's third contest");
  await page.click("#flow-pop-contest");
  await checkPanel("lnp");
  await page.click("#flow-pop-done");
  assert.equal(await page.$eval("#flow-dek", (el) => getComputedStyle(el).visibility), "visible", "Done restores the explanatory dek and its opener");

  /* Resizing hides the phone's one switch; it never turns the desktop's three
     static figure headings into another pair of opponent controls. */
  await page.setViewport({ width: 1280, height: 900 });
  await page.waitForFunction(() => !document.querySelector("#flow-pair").hidden && document.querySelector("#flow-fig").hidden);
  assert.equal(await page.$$eval("#flow-pair .rival-toggle", (els) => els.length), 0, "the desktop pair contains no opponent buttons");
  assert.equal(await page.$$eval(".rival-toggle", (els) => els.filter((el) => el.getClientRects().length).length), 0, "no small-screen switch remains visible on desktop");
  assert.deepEqual(await page.$$eval("#flow-pair h3", (els) => els.map((el) => el.textContent)), ["Labor v Coalition", "Labor v One Nation", "Coalition v One Nation"], "the desktop figures keep their ordinary static headings");

  /* A fresh desktop load never even creates the phone's dynamic button. */
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelectorAll("#flow-svg-lnp .big2").length === 2 && document.querySelectorAll("#flow-svg-on .big2").length === 2 && document.querySelectorAll("#flow-svg-ln .big2").length === 2);
  assert.deepEqual(await page.$$eval("#flow-pair h3", (els) => els.map((el) => el.textContent)), ["Labor v Coalition", "Labor v One Nation", "Coalition v One Nation"], "fresh desktop Sankeys retain all three static figure headings after drawing");
  assert.equal(await page.$$eval(".rival-toggle, #flow-ctl, #rival-toggle", (els) => els.length), 0, "fresh desktop contains neither an opponent switch nor the old pill");
  const beforePanel = await page.$$eval("#flow-lnp, #flow-on, #flow-ln", (els) => els.map((el) => el.getBoundingClientRect().height));
  const beforeTops = await page.$$eval("#flow-lnp, #flow-on, #flow-ln", (els) => els.map((el) => el.getBoundingClientRect().top + scrollY));
  await page.click("#flow-edit");
  await page.waitForFunction(() => !document.querySelector("#flow-pop").hidden);
  await page.$eval("#fp-lnp-grn", (el) => { el.value = Math.max(0, Number(el.value) - 1); el.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const afterPanel = await page.$$eval("#flow-lnp, #flow-on, #flow-ln", (els) => els.map((el) => el.getBoundingClientRect().height));
  const afterTops = await page.$$eval("#flow-lnp, #flow-on, #flow-ln", (els) => els.map((el) => el.getBoundingClientRect().top + scrollY));
  afterPanel.forEach((height, i) => assert.ok(height >= beforePanel[i] - 0.1, `the flow panel does not compress desktop Sankey ${i + 1}`));
  afterTops.forEach((top, i) => assert.ok(Math.abs(top - beforeTops[i]) < 0.1, `desktop Sankey ${i + 1} does not move vertically when the dialog opens`));
  await page.click("#flow-pop-done");
  /* the longest summary shrinks to keep its one line, so the switch never moves the diagram */
  for (const width of [360, 375, 390]) {
    await page.setViewport({ width, height: 844 });
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#flow-margin-head .rival-toggle");
    await page.evaluate(() => document.fonts.ready);
    const tops = [];
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      tops.push(await page.evaluate(() => document.querySelector("#flow-fig").offsetTop));
      await page.click("#flow-margin-head .rival-toggle");
    }
    assert.ok(Math.max(...tops) - Math.min(...tops) <= 1, `${width}px: the diagram stays put through all three contests: ${tops}`);
  }
  assert.deepEqual(errors, [], "no page errors during phone/desktop opponent switches and redraws");
  console.log(`PASS: phone inline Coalition ⇄ / One Nation ⇄ switch drives the model lead, Sankey, 2PP and keys; desktop keeps three static headings (Coalition ${coalition.margin}, One Nation ${oneNation.margin})`);
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
