#!/usr/bin/env node
/* The reader's own preference flows (dawn/flow-custom.js, inlined into the
   front page at its FLOWCUSTOM slot): run in a vm against the built data.
   - with the site's flows nothing is recomputed: the series is the shipped
     one, to the last decimal;
   - each week's shipped covariance gives back the site's own sampling bands
     at the default flows, so the band under a reader's flows is the same
     calculation;
   - a hand-checked case on a small made-up week and poll;
   - the address round-trips and refuses what it cannot read;
   - the page carries the control, the panel and the inlined script;
   - its three party-coloured fields stay on one line and edit in place. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(ROOT, ".build/dawn/flow-custom.js"), "utf8") +
  "\n;this.FC={fcDefaults,fcClean,fcWeek,fcPoll,fcSampling,fcFormat,fcParse,FC_ORDER};", ctx);
const { fcDefaults, fcClean, fcWeek, fcPoll, fcSampling, fcFormat, fcParse, FC_ORDER } = ctx.FC;
let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const near = (a, b, tol, m) => { assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} vs ${b}`); checks++; };

/* ---- the built data ---- */
const D = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/dawn-data.json"), "utf8"));
const DEF = fcDefaults(D.flows);
ok(Array.isArray(D.tpp.cov) && D.tpp.cov.length === D.tpp.imp.v.length, "a covariance for every two-party week");
ok(D.tpp.cov.every((c) => c.length === 15), "five parties' upper triangle each week");
eq(fcClean("lnp", { ...DEF.lnp }, DEF), null, "the site's own Coalition flows are not 'yours'");
eq(fcClean("on", { ...DEF.on }, DEF), null, "the site's own One Nation flows are not 'yours'");
for (let i = 1; i < D.weeks.length; i++) {
  const a = fcWeek(D, "lnp", null, i), b = fcWeek(D, "on", null, i);
  eq(a.v, D.tpp.imp.v[i - 1], `week ${i}: v Coalition is the shipped figure`);
  eq(a.ci, D.tpp.imp.ci[i - 1], `week ${i}: v Coalition band is the shipped band`);
  eq(b.v, D.tpp.on.v[i - 1], `week ${i}: v One Nation is the shipped figure`);
  eq(b.ci, Math.hypot(D.tpp.on.cs[i - 1], D.tpp.on.cf[i - 1]), `week ${i}: v One Nation band keeps the flow doubt`);
  /* the default flows passed in as if chosen: the line does not move, the band is sampling alone */
  eq(fcWeek(D, "lnp", { ...DEF.lnp }, i).v, D.tpp.imp.v[i - 1], `week ${i}: default flows move nothing`);
  eq(fcWeek(D, "on", { ...DEF.on }, i).v, D.tpp.on.v[i - 1], `week ${i}: default ON flows move nothing`);
  near(fcSampling(D, "lnp", DEF.lnp, i), D.tpp.imp.ci[i - 1], 0.011, `week ${i}: covariance gives back the Coalition sampling band`);
  near(fcSampling(D, "on", DEF.on, i), D.tpp.on.cs[i - 1], 0.011, `week ${i}: covariance gives back the One Nation sampling band`);
}
for (const p of D.polls) {
  eq(fcPoll(D, p, "lnp", null), p.i, "a poll's dot stands with the site's flows");
  eq(fcPoll(D, p, "on", null), p.io, "a poll's One Nation dot stands with the site's flows");
}

/* ---- a hand-checked week ---- */
const H = {
  parties: ["alp", "lnp", "grn", "onp", "oth"],
  flows: { lnp: { grn: 0.88, onp: 0.25, oth: 0.55 }, on: { lnp: 0.27, grn: 0.91, oth: 0.55 }, onBand: { lnp: 0.04, grn: 0.025, oth: 0.04 }, cnr: 0.072 },
  prim: { alp: { v: [0, 30] }, lnp: { v: [0, 30] }, grn: { v: [0, 12] }, onp: { v: [0, 15] }, oth: { v: [0, 13] } },
  /* 30 + .88·12 + .25·15 + .55·13 + .072 = 51.532; 30 + .27·30 + .91·12 + .55·13 = 56.17 */
  tpp: { imp: { v: [51.532], ci: [9] }, on: { v: [56.17], cs: [9], cf: [9] },
    /* variances alp 1, lnp .4, grn .5, onp .5, oth .5; no covariances */
    cov: [[1, 0, 0, 0, 0, 0.4, 0, 0, 0, 0.5, 0, 0, 0.5, 0, 0.5]] },
};
const half = { grn: 0.5, on: 0.5, oth: 0.5 };
/* 30 + .5·12 + .5·15 + .5·13 + .072 = 50.072 */
near(fcWeek(H, "lnp", half, 1).v, 50.072, 1e-9, "half of every bucket to Labor v Coalition");
/* var 1 + .25·.5·3 = 1.375 */
near(fcWeek(H, "lnp", half, 1).ci, 1.96 * Math.sqrt(1.375), 1e-9, "sampling band at those flows");
/* the Coalition from .27 to .40: + .13·30 = 3.9 */
near(fcWeek(H, "on", { lnp: 0.4, grn: 0.91, oth: 0.55 }, 1).v, 60.07, 1e-9, "Coalition voters warmer to Labor v One Nation");
/* var 1 + .16·.4 + .8281·.5 + .3025·.5 = 1.6293; One Nation's own share carries no weight */
near(fcWeek(H, "on", { lnp: 0.4, grn: 0.91, oth: 0.55 }, 1).ci, 1.96 * Math.sqrt(1.6293), 1e-9, "sampling band v One Nation");
/* a poll with undecided in it: 36/26/9/15/7 sums to 93, so its shares count at 100/93 */
const poll = { i: 54.9, io: 58.6, p: [36, 26, 9, 15, 7] };
near(fcPoll(H, poll, "on", { lnp: 0.4, grn: 0.91, oth: 0.55 }), 58.6 + 0.13 * 26 * 100 / 93, 1e-9, "a poll's dot moves by its own shares");
eq(fcPoll(H, { io: 50 }, "on", { lnp: 0.4, grn: 0.91, oth: 0.55 }), null, "a dot with no primaries on file is not guessed");

/* ---- the address ---- */
const mine = { lnp: { grn: 0.5, on: 0.333, oth: 0.6 }, on: null };
const s = fcFormat(mine);
eq(s, "lnp:50,33.3,60", "written in points, a tenth kept");
const back = fcParse(s, DEF);
eq(back.on, null, "a contest left alone stays the site's");
for (const k of FC_ORDER.lnp) near(back.lnp[k], { grn: 0.5, on: 0.333, oth: 0.6 }[k], 1e-12, `address round-trips ${k}`);
eq(fcParse("ln:60,88,70", { ...DEF }).ln.alp, 0.6, "Coalition v One Nation has an address too");
eq(fcFormat({ lnp: null, on: null }), "", "no flows of your own: no address");
eq(fcParse("lnp:101,20,20", DEF).lnp, null, "over 100 refused");
eq(fcParse("lnp:50,20", DEF).lnp, null, "a short list refused");
eq(fcParse("xyz:1,2,3|on:40,91,55", DEF).on.lnp, 0.4, "a bad part does not spoil a good one");
eq(fcParse(`lnp:${Math.round(DEF.lnp.grn * 1000) / 10},${Math.round(DEF.lnp.on * 1000) / 10},${Math.round(DEF.lnp.oth * 1000) / 10}`, DEF).lnp, null,
  "the site's flows, as an address writes them, are the site's");

/* ---- the page ---- */
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
ok(!html.includes("{{FLOWCUSTOM}}"), "the script is inlined");
ok(html.includes("function fcWeek("), "flow-custom.js is on the page");
ok(/<button type="button" class="flow-edit" id="flow-edit" aria-expanded="false" aria-controls="flow-pop" aria-haspopup="dialog">preference-flow assumptions<\/button>/.test(html), "the dek's words open the panel");
ok(/id="flow-pop" role="dialog" aria-labelledby="flow-pop-h" hidden/.test(html), "the dynamically titled dialog is shut at first");
ok(html.includes('id="flow-mine" hidden>Using your assumptions · <button type="button" data-flow-reset>Reset</button>'), "'Using your assumptions · Reset' under the headline");
ok(html.includes('id="tpp-mine" hidden>Custom flows · <button type="button" data-flow-reset>Reset</button>'), "the chart says when its flows are custom");
ok(!html.includes('<input type="range"'), "the flow panel carries no sliders");
ok(/#flow-rows\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/.test(html), "the three flow figures share one grid row");
ok(/\.fp-row input\[type=number\]\{[^}]*min-height:64px/.test(html) && /\.fp-x\{[^}]*width:44px;height:44px/.test(html), "the big number inputs and close button keep full-size targets");

const CHROME = process.env.CHROME || (os.platform() === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/google-chrome");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = new URL(req.url, "http://localhost").pathname;
  if (file.endsWith("/")) file += "index.html";
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(full)] || "application/octet-stream");
  fs.createReadStream(full).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
try {
  const page = await browser.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "domcontentloaded" });
  const previousDekBottom = await page.$eval("#flow-dek", (el) => el.getBoundingClientRect().bottom + scrollY);
  const previousDekTop = await page.$eval("#flow-dek", (el) => el.getBoundingClientRect().top + scrollY);
  const keyboardSnap = await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType);
  ok(keyboardSnap.split(" ").includes("y"), "desktop starts with y-axis scroll snapping enabled");
  await page.click("#flow-edit");
  await page.waitForSelector("#flow-pop:not([hidden]) #flow-rows input[type=number]");
  eq(await page.evaluate(() => document.activeElement.id), "fp-lnp-grn", "opening focuses the first editable figure");
  eq(await page.$eval("#flow-dek", (el) => getComputedStyle(el).visibility), "hidden", "the explanatory dek is invisible, but its space stays reserved");
  near(await page.$eval("#flow-pop", (el) => el.getBoundingClientRect().top + scrollY), previousDekTop, 1, "the dialog opens exactly over the explanatory sentence");
  near(await page.$eval("#flow-dek", (el) => el.getBoundingClientRect().bottom + scrollY), previousDekBottom, 0.1, "hiding the dek does not collapse the header or move the content beneath it");
  const keyboardY = await page.evaluate(() => scrollY);
  eq(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType), keyboardSnap, "opening preserves the desktop scroll-snap setting");
  await page.$eval("#fp-lnp-on", (el) => el.focus());
  eq(await page.evaluate(() => scrollY), keyboardY, "moving between editable figures does not move the document");
  eq(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType), keyboardSnap, "the new focus also leaves snap enabled");
  const checkFocusOutline = async () => {
    const ring = await page.evaluate(() => {
      const input = document.activeElement, rect = input.getBoundingClientRect(), style = getComputedStyle(input);
      const pct = input.parentElement.querySelector("span[aria-hidden]").getBoundingClientRect();
      const width = parseFloat(style.outlineWidth), offset = parseFloat(style.outlineOffset);
      return { width, offset, style: style.outlineStyle, inputRight: rect.right,
        outlineRight: rect.right + offset + width / 2, percentLeft: pct.left };
    });
    eq(ring.width, 1, "the selected number takes the requested 1px outline");
    eq(ring.offset, -2, "the outline sits inside the selected number's own box");
    eq(ring.style, "solid", "focus stays an unmistakable solid indicator");
    ok(ring.outlineRight < ring.inputRight && ring.outlineRight <= ring.percentLeft, `the inset outline cannot cross the percent glyph: ${JSON.stringify(ring)}`);
  };
  await checkFocusOutline();
  const audit = (groups) => page.evaluate((expected) => {
    const partyVar = { alp: "--alp", grn: "--grn", lnp: "--lnp", on: "--on", oth: "--oth" };
    const expectedColour = (party) => {
      const probe = document.createElement("span");
      probe.style.color = `var(${partyVar[party]})`;
      probe.style.display = "none";
      document.body.append(probe);
      const colour = getComputedStyle(probe).color;
      probe.remove();
      return colour;
    };
    const rows = [...document.querySelectorAll("#flow-rows .fp-row")].map((row) => {
      const input = row.querySelector("input[type=number]"), label = row.querySelector("label"), rect = input.getBoundingClientRect();
      return { key: row.dataset.k, label: label.textContent, labelFor: label.htmlFor, inputId: input.id,
        inputColour: getComputedStyle(input).color, labelColour: getComputedStyle(label).color, partyColour: expectedColour(row.dataset.party),
        fontSize: parseFloat(getComputedStyle(input).fontSize), height: rect.height, top: rect.top, left: rect.left,
        overflow: row.scrollWidth > row.clientWidth, labelled: input.getAttribute("aria-label") };
    });
    const title = [...document.querySelectorAll("#flow-pop-h [data-party], #flow-pop-contest")].map((el) => ({
      text: el.textContent.replace(/\s+/g, " ").trim(), party: el.dataset.party || el.dataset.r,
      colour: getComputedStyle(el).color, partyColour: expectedColour(el.dataset.party || el.dataset.r),
    }));
    const pop = document.querySelector("#flow-pop").getBoundingClientRect();
    const row = document.querySelector(".fp-contest-row").getBoundingClientRect();
    const contest = document.querySelector("#flow-pop-contest"), invert = document.querySelector("#flow-invert");
    const cr = contest.getBoundingClientRect(), ir = invert.getBoundingClientRect();
    const controlRow = { left: cr.left, right: ir.right, rowLeft: row.left, rowRight: row.right,
      centre: (cr.top + cr.bottom) / 2, invertCentre: (ir.top + ir.bottom) / 2,
      contestRight: cr.right, invertLeft: ir.left, invertHeight: ir.height, labelledBy: document.querySelector("#flow-pop").getAttribute("aria-labelledby"),
      contestText: contest.querySelector("[data-flow-contest-name]").textContent, contestName: contest.getAttribute("aria-label") };
    return { rows, title, controlRow, expected, rangeCount: document.querySelectorAll("#flow-pop input[type=range]").length,
      panelRight: pop.right, viewport: innerWidth, documentWidth: document.documentElement.scrollWidth };
  }, groups);
  const checkAudit = (a, width) => {
    eq(a.rangeCount, 0, `${width}px: no slider survives`);
    eq(a.rows.length, 3, `${width}px: exactly three preference figures`);
    eq(a.rows.map((r) => r.key).join(","), a.expected.join(","), `${width}px: the contest's three sources`);
    ok(a.rows.every((r) => r.fontSize >= 32 && r.height >= 64), `${width}px: large editable digits and touch targets`);
    ok(a.rows.every((r) => r.inputColour === r.partyColour && r.labelColour === r.partyColour), `${width}px: each figure and label uses its source party's colour`);
    ok(a.rows.every((r) => r.labelFor === r.inputId && r.labelled), `${width}px: every input keeps its accessible party label`);
    ok(a.rows.every((r) => Math.abs(r.top - a.rows[0].top) < 1), `${width}px: all three figures sit on one line`);
    ok(a.rows.every((r, i) => !i || r.left > a.rows[i - 1].left), `${width}px: the figures read left to right`);
    ok(a.rows.every((r) => !r.overflow), `${width}px: no editor overflows its cell`);
    const titleParties = a.expected[1] === "on" ? ["grn", "on", "oth", "alp", "lnp", "lnp"] : ["grn", "lnp", "oth", "alp", "on", "on"];
    eq(a.title.map((r) => r.party).join(","), titleParties.join(","), `${width}px: every source, Labor, the opponent and its switch use their party names`);
    ok(a.title.every((r) => r.colour === r.partyColour), `${width}px: every party name in the title uses its party colour`);
    const c = a.controlRow, contestLabel = a.expected[1] === "on" ? "Coalition" : "One Nation";
    eq(c.contestText, contestLabel, `${width}px: the contest switch says ${contestLabel}, never the Coalition`);
    ok(c.contestName.startsWith(`Labor versus ${contestLabel}`), `${width}px: the switch's accessible name matches its visible label: ${c.contestName}`);
    eq(c.labelledBy, "flow-pop-h", `${width}px: the complete dynamic heading labels the dialog`);
    ok(Math.abs(c.left - c.rowLeft) < 1 && Math.abs(c.right - c.rowRight) < 1, `${width}px: switch left, Invert right`);
    ok(Math.abs(c.centre - c.invertCentre) < 1 && c.invertLeft > c.contestRight && c.invertHeight >= 44, `${width}px: both controls share one touch-sized row`);
    ok(a.panelRight <= width && a.documentWidth <= width, `${width}px: the panel and document do not overflow`);
  };
  checkAudit(await audit(["grn", "on", "oth"]), 1280);
  const values = () => page.$$eval("#flow-rows input[type=number]", (els) => els.map((el) => Number(el.value)));
  const copyState = () => page.evaluate(() => ({
    recipient: document.querySelector("#flow-recipient").textContent,
    inverted: document.querySelector("#flow-recipient").textContent !== "Labor",
    title: document.querySelector("#flow-pop-h").textContent.replace(/\s+/g, " ").trim(),
    labels: [...document.querySelectorAll("#flow-rows input[type=number]")].map((el) => el.getAttribute("aria-label")),
    defaults: [...document.querySelectorAll("#flow-rows .fp-def")].map((el) => el.textContent),
  }));
  const addressValues = (contest) => page.evaluate((c) => {
    const part = (new URL(location.href).searchParams.get("flows") || "").split("|").find((p) => p.startsWith(c + ":"));
    return part ? part.slice(c.length + 1).split(",").map(Number) : null;
  }, contest);
  const exerciseInversion = async (contest) => {
    const before = await values(), svg = "#flow-svg-" + contest;
    const beforeAddress = await page.evaluate(() => new URL(location.href).searchParams.get("flows"));
    const modelDefaults = await page.evaluate((c) => {
      const flows = JSON.parse(document.querySelector("#dawn-data").textContent).flows;
      return (c === "lnp" ? ["grn", "onp", "oth"] : ["grn", "lnp", "oth"]).map((k) => flows[c][k] * 100);
    }, contest);
    const beforeStored = (await addressValues(contest)) || modelDefaults;
    const rival = contest === "lnp" ? "the Coalition" : "One Nation", nameOf = { grn: "Greens", on: "One Nation", oth: "Others", lnp: "Coalition" };
    const order = contest === "lnp" ? ["grn", "on", "oth"] : ["grn", "lnp", "oth"], editedIndex = contest === "on" ? 1 : 0;
    const checkDirection = async (inverted) => {
      const s = await copyState(), recipient = inverted ? rival : "Labor", opponent = inverted ? "Labor" : rival;
      const sources = contest === "lnp" ? "the Greens, One Nation, and others" : "the Greens, the Coalition, and others";
      eq(s.inverted, inverted, `${contest}: direction state follows Invert`);
      eq(s.title, `Share of preferences from ${sources} reaching ${recipient} versus ${opponent}`, `${contest}: the heading reverses its recipient and opponent`);
      eq(s.recipient, recipient, `${contest}: the coloured recipient follows the direction`);
      for (const [i, k] of order.entries()) {
        eq(s.labels[i], `${nameOf[k]} to ${recipient}, percent`, `${contest}: ${k} is labelled to ${recipient}`);
        const shownDefault = Math.round((inverted ? 100 - modelDefaults[i] : modelDefaults[i]) * 10) / 10;
        ok(s.defaults[i].includes(shownDefault + "%"), `${contest}: ${k}'s default uses its recipient's basis: ${JSON.stringify({ expected: shownDefault, actual: s.defaults[i], baseline: modelDefaults[i], inverted })}`);
      }
    };
    await checkDirection(false);
    const beforeLabel = await page.$eval(svg, (el) => el.getAttribute("aria-label"));
    await page.click("#flow-invert");
    await checkDirection(true);
    const inverted = await values();
    await page.waitForFunction((c, prior) => {
      const part = (new URL(location.href).searchParams.get("flows") || "").split("|").find((p) => p.startsWith(c + ":"));
      return part && Math.abs(Number(part.slice(c.length + 1).split(",")[0]) - (100 - prior[0])) <= 0.051;
    }, {}, contest, beforeStored);
    const afterStored = await addressValues(contest);
    for (const [i, value] of before.entries()) {
      near(inverted[i] + value, 100, 0.1, `${contest}: Invert visibly complements the displayed figure`);
      near(afterStored[i], 100 - beforeStored[i], 0.051, `${contest}: the stored Labor share is complemented`);
    }
    eq(await page.$eval("#flow-mine", (el) => el.hidden), !beforeAddress, `${contest}: a preset inversion preserves, but never creates, custom ownership`);
    eq(await page.$eval("#tpp-mine", (el) => el.hidden), !beforeAddress, `${contest}: the chart keeps the same ownership banner state`);
    if (!beforeAddress) ok(!(await page.$eval("#flow-note", (el) => el.textContent)).includes("Under your flows"), `${contest}: a preset alone does not claim manual ownership`);
    await page.waitForFunction(() => !!new URL(location.href).searchParams.get("flows"));
    ok(await page.$eval(svg, (el, old) => el.getAttribute("aria-label") !== old, {}, beforeLabel), `${contest}: inversion redraws the Sankey`);
    if (contest === "on") {
      await page.click("#flow-pop-contest");
      eq((await copyState()).recipient, "the Coalition", "the third contest keeps its own direction too");
      await page.click("#flow-pop-contest");
      eq((await copyState()).inverted, false, "the Coalition contest keeps its own direction while One Nation is inverted");
      await page.click("#flow-pop-contest");
      eq((await copyState()).inverted, true, "returning to One Nation restores its inverted copy");
    }
    await page.$eval("#flow-rows input[type=number]", (el) => { el.value = "41.2"; el.dispatchEvent(new Event("input", { bubbles: true })); });
    await page.waitForFunction((c, ix) => {
      const part = (new URL(location.href).searchParams.get("flows") || "").split("|").find((p) => p.startsWith(c + ":"));
      return part && Math.abs(Number(part.slice(c.length + 1).split(",")[ix]) - 41.2) < 1e-9;
    }, {}, contest, editedIndex);
    near((await addressValues(contest))[editedIndex], 41.2, 1e-9, `${contest}: an inverted edit stores the displayed share at its stable URL position`);
    await page.waitForFunction(() => !document.querySelector("#flow-mine").hidden && !document.querySelector("#tpp-mine").hidden);
    eq(await page.evaluate(() => document.querySelector("#flow-mine").hidden && document.querySelector("#tpp-mine").hidden), false, `${contest}: a real numeric edit does disclose custom assumptions`);
    await page.$eval("#flow-rows input[type=number]", (el, value) => { el.value = String(value); el.dispatchEvent(new Event("input", { bubbles: true })); }, inverted[0]);
    await page.click("#flow-invert");
    await checkDirection(false);
    const restored = await values();
    for (const [i, value] of before.entries()) near(restored[i], value, 1e-9, `${contest}: a second inversion restores the share`);
    await page.waitForFunction((selector, old) => document.querySelector(selector).getAttribute("aria-label") === old, {}, svg, beforeLabel);
    await page.waitForFunction((expected) => new URL(location.href).searchParams.get("flows") === expected, {}, beforeAddress);
    eq(await page.$eval("#flow-mine", (el) => el.hidden), !beforeAddress, `${contest}: restored defaults stay uncustomised; prior edits remain disclosed`);
  };
  await exerciseInversion("lnp");
  await page.$eval("#fp-lnp-grn", (el) => { el.focus(); el.value = ""; });
  await page.keyboard.type("55.5");
  await page.waitForFunction(() => new URL(location.href).searchParams.get("flows")?.startsWith("lnp:55.5"));
  eq(await page.$eval("#flow-mine", (el) => el.hidden), false, "editing a big digit marks the flows as mine");
  await page.click("#flow-pop-contest");
  checkAudit(await audit(["grn", "lnp", "oth"]), 1280);
  ok((await page.$eval("#flow-pop-note", (el) => el.textContent)).startsWith("No federal election has counted this pair."), "the One Nation note specifies no federal election");
  await page.$eval("#fp-on-lnp", (el) => { el.focus(); el.value = ""; });
  await page.keyboard.type("44.4");
  await page.waitForFunction(() => new URL(location.href).searchParams.get("flows")?.includes("on:44.4"));
  const beforeInvertUrl = await page.evaluate(() => new URL(location.href).searchParams.get("flows"));
  await exerciseInversion("on");
  await page.waitForFunction((expected) => new URL(location.href).searchParams.get("flows") === expected, {}, beforeInvertUrl);
  eq(await page.evaluate(() => new URL(location.href).searchParams.get("flows")), beforeInvertUrl, "inverting one contest preserves the other's flows and restores its address");
  await page.setViewport({ width: 390, height: 844 });
  checkAudit(await audit(["grn", "lnp", "oth"]), 390);
  await page.$eval("#fp-on-oth", (el) => el.focus());
  await checkFocusOutline();
  await page.click("#flow-invert");
  eq((await copyState("on")).inverted, true, "One Nation is inverted before the reset check");
  await page.click('#flow-pop .fp-foot [data-flow-reset]');
  eq((await copyState("on")).inverted, false, "reset also clears the presentation direction");
  await page.waitForFunction(() => !new URL(location.href).searchParams.has("flows"));
  eq(await page.$eval("#flow-mine", (el) => el.hidden), true, "reset returns to the site's flows");
  /* Coalition v One Nation: its own three boxes, about the Coalition, and nothing of Labor's line */
  await page.click("#flow-pop-contest");
  const ln = () => page.evaluate(() => ({ keys: [...document.querySelectorAll("#flow-rows .fp-row")].map((r) => r.dataset.k).join(), labels: [...document.querySelectorAll("#flow-rows input")].map((e) => e.getAttribute("aria-label")),
    boxes: [...document.querySelectorAll("#flow-rows input")].map((e) => Number(e.value)), big: [...document.querySelectorAll("#flow-svg .big2")].map((e) => parseFloat(e.textContent)), recipient: document.querySelector("#flow-recipient").textContent,
    mine: !document.querySelector("#flow-mine").hidden, tag: !document.querySelector("#tpp-mine").hidden, chart: document.querySelector("#tpp-svg").innerHTML }));
  const lnBefore = await ln(), LN = D.flows.ln, NS = D.nowShares;
  eq(lnBefore.keys, "grn,alp,oth", "Coalition v One Nation: Greens, Labor and others");
  eq(lnBefore.labels.join("; "), "Greens to the Coalition, percent; Labor to the Coalition, percent; Others to the Coalition, percent", "each box is the share to the Coalition");
  eq(lnBefore.boxes.join(), [LN.grn, LN.alp, LN.oth].map((x) => Math.round(x * 1000) / 10).join(), "opening on the site's estimate");
  near(lnBefore.big[0], NS.lnp + NS.alp * LN.alp + NS.grn * LN.grn + NS.oth * LN.oth, 0.0501, "the Coalition's total");
  await page.$eval("#fp-ln-alp", (el) => { el.value = "60"; el.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.waitForFunction((want) => new URL(location.href).searchParams.get("flows") === want, {}, `ln:60,${Math.round(LN.grn * 1000) / 10},${Math.round(LN.oth * 1000) / 10}`);
  const lnAfter = await ln();
  near(lnAfter.big[0], NS.lnp + NS.alp * 0.6 + NS.grn * LN.grn + NS.oth * LN.oth, 0.0501, "the edit moves the Coalition's total");
  eq(lnAfter.mine && !lnAfter.tag, true, "the diagram says the flows are the reader's; Labor's chart has none of them");
  eq(lnAfter.chart, lnBefore.chart, "and doesn't move");
  await page.click("#flow-invert");
  eq((await ln()).recipient, "One Nation", "Invert turns it to One Nation");
  await page.click('#flow-pop .fp-foot [data-flow-reset]');
  await page.waitForFunction(() => !new URL(location.href).searchParams.has("flows"));
  eq((await ln()).big[0], lnBefore.big[0], "reset brings the site's estimate back");
  await page.click("#flow-pop-contest");
  checkAudit(await audit(["grn", "on", "oth"]), 390);
  await page.click("#flow-pop-done");
  eq(await page.$eval("#flow-dek", (el) => getComputedStyle(el).visibility), "visible", "closing restores the explanatory dek");
  eq(await page.evaluate(() => document.documentElement.classList.contains("flow-editing")), false, "closing restores the ordinary scroll container");
  eq(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType), "y mandatory", "closing also restores mandatory snap on a phone");
  eq(await page.evaluate(() => document.activeElement.id), "flow-edit", "closing returns focus to the opener without barrelling through the page");
  eq(errors.length, 0, "the flow panel runs without page errors");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

console.log(`test-flow-custom: ${checks} checks passed`);
