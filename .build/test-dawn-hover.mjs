#!/usr/bin/env node
/* A chart's end-tag is a control, not another value under the pointer. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import puppeteer from "puppeteer-core";
import { historyViews, historyViewAfterHouse } from "./dawn/prefs-data.mjs";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for this hover regression");
/* The preference history's catalogue: federal states and four classes, Senate and
   NSW LC; no unsupported territory or upper-house series, no SEIFA spillover. */
{
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8"), context);
  const views = historyViews(context.window.AUSPOL.flowHistory), byId = Object.fromEntries(views.map((v) => [v.id, v]));
  assert.deepEqual(views.filter((v) => v.type === "fedClass").map((v) => v.id), ["fedcl:inner", "fedcl:outer", "fedcl:provincial", "fedcl:rural"], "the selector holds the four AEC seat types, no SEIFA lanes");
  assert.equal(byId.fedS.label, "Senate, national", "the national option keeps its scope instead of falling back to the Senate bank label");
  assert.equal(byId.fedS.group, "Federal Senate", "the national upper-house optgroup names the Federal Senate");
  assert.equal(byId["fedS:nsw"].group, "Federal Senate by state or territory", "the state upper-house optgroup names the Federal Senate");
  for (const k of ["nsw", "vic", "qld", "wa", "sa", "tas", "act", "nt"]) {
    assert.ok(byId["fed:" + k], "federal lower house covers " + k);
    assert.ok(byId["fedS:" + k], "Senate covers " + k);
  }
  for (const k of ["nsw", "vic", "qld", "wa", "sa"]) assert.ok(byId[k], k + " has its supported lower-house series");
  for (const k of ["tas", "act", "nt"]) assert.ok(!byId[k], k + " does not invent a state lower-house flow series");
  assert.ok(byId.nswlc && !views.some((v) => v.house === "sen" && v.type === "lc" && v.id !== "nswlc"), "NSW is the sole state upper-house bank");
  assert.equal(byId["fedS:act"].groups.length, 2, "a group with no ACT Senate ballots is a gap, not a zero line");
  for (const v of views) {
    assert.ok(v.head && v.dek && v.source, v.id + " carries its own headline, measure and methodology");
    if (v.estimated) {
      assert.match(v.head, /^Estimated preference flows/, v.id + " never calls a modelled series a count");
      assert.match(v.source, /^Estimated from/, v.id + " names its estimate basis");
    }
    if (v.upper) {
      assert.ok(v.groups.every((g) => g.pts.every((p) => p.nei != null)), v.id + " carries the named-neither share at every point");
      assert.match(v.dek, /above-the-line/, v.id + " exposes its ballot basis in the dek");
    }
  }
  let id = "fed:nsw";
  id = historyViewAfterHouse(views, id, "sen"); assert.equal(id, "fedS:nsw", "NSW federal House maps to NSW Senate");
  id = historyViewAfterHouse(views, id, "rep"); assert.equal(id, "fed:nsw", "and maps back without losing geography");
  id = historyViewAfterHouse(views, "nsw", "sen"); assert.equal(id, "nswlc", "NSW Assembly maps to its Council");
  id = historyViewAfterHouse(views, id, "rep"); assert.equal(id, "nsw", "and back again");
  assert.equal(historyViewAfterHouse(views, "qld", "sen"), "fedS", "a state with no upper bank falls back to national Senate");
  assert.equal(historyViewAfterHouse(views, "fedcl:inner", "sen"), "fedS", "a House-only class falls back to Senate");
}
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
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 2);
  await browser.defaultBrowserContext().overridePermissions(`http://127.0.0.1:${port}`, ["clipboard-read", "clipboard-write"]);
  await page.waitForSelector("#pv .pr .rv.rest .rl-t");
  const expected = await page.$eval("#pv .pr", (row) => {
    const range = document.createRange();
    range.selectNodeContents(row);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return { value: row.querySelector(".pval .rl-t").textContent, change: row.querySelector(".pd .rl-t").textContent };
  });
  assert.ok(await page.$eval("#pv .pval .rl-t", (el) => getComputedStyle(el).userSelect === "text" && getComputedStyle(el).opacity === "1"), "the settled visible primary value highlights");
  assert.ok(await page.$eval("#pv .pd .rl-t", (el) => getComputedStyle(el).userSelect === "text" && getComputedStyle(el).opacity === "1"), "the settled visible change highlights");
  assert.ok(await page.$eval("#pv .pval .sr", (el) => getComputedStyle(el).userSelect === "none"), "the longer screen-reader reading stays out of the selection");
  assert.ok(await page.evaluate(() => document.execCommand("copy")), "the selected row exposes a browser copy");
  const selected = await page.evaluate(() => getSelection().toString()), copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(selected.includes(expected.value) && selected.includes(expected.change), "a selected row carries its visible value and change: " + JSON.stringify({ selected, expected }));
  assert.ok(copied.includes(expected.value + "%") && copied.includes(expected.change), "a copied row carries its visible value and change: " + JSON.stringify({ copied, expected }));
  assert.equal(copied.split(expected.value + "%").length - 1, 1, "the primary value and one percent sign arrive once, without reel frames");
  assert.doesNotMatch(copied, /%%|ranked (?:equal )?\d|since 2025/, "the hidden rank and per-row since-2025 readings do not leak into a copy: " + copied);
  assert.doesNotMatch(copied, /[0-9]\r?\n[0-9]\r?\n[0-9]\r?\n[0-9]/, "none of the odometer's consecutive frames leak into a copy");
  await page.click("#replay");
  await page.waitForFunction((value) => document.querySelector("#pv .pr .pval .rl-t").textContent !== value, {}, expected.value);
  await page.click("#replay");
  await page.waitForFunction(() => document.querySelector("#replay").getAttribute("aria-pressed") === "false" && document.querySelectorAll("#pv .rv.rest").length === 10);
  /* the primaries' replay names what a tap does, beside its icon, without growing the hero on a phone */
  for (const v of [{ width: 390, height: 844 }, { width: 375, height: 667 }]) {
    await page.setViewport(v);
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#pv .pr .rv.rest .rl-t");
    await page.evaluate(() => document.fonts?.ready);
    const look = () => page.evaluate(() => {
      const b = document.querySelector("#replay"), r = b.getBoundingClientRect(), row = document.querySelector(".pv-f").getBoundingClientRect(), now = document.querySelector("#now").getBoundingClientRect();
      return { text: b.textContent.trim(), name: b.getAttribute("aria-label"), pressed: b.getAttribute("aria-pressed"), h: r.height, right: r.right, left: r.left, row: row.height, now: Math.round(now.bottom + scrollY), vw: innerWidth, vh: innerHeight };
    });
    const states = [];
    states.push(await look());
    await page.click("#replay");
    states.push(await look());
    await page.click("#replay");
    states.push(await look());
    assert.equal(states.map((s) => s.text).join(" / "), "Replay this term / Pause the replay / Resume the replay", `${v.width}×${v.height}: the replay's words follow its state`);
    assert.ok(states.every((s) => s.name === null) && states[1].pressed === "true" && states[2].pressed === "false", `${v.width}×${v.height}: its words are its name`);
    assert.ok(states.every((s) => s.h <= 19 && s.row <= 19 && s.right <= s.vw && s.left >= 0), `${v.width}×${v.height}: one line, in the row's old 18px, inside the screen: ${JSON.stringify(states)}`);
    assert.ok(states.every((s) => s.now === states[0].now), `${v.width}×${v.height}: and the hero keeps its height while it plays: ${states.map((s) => s.now)}`);
    console.log(`${v.width}×${v.height}: hero ends ${states.map((s) => s.now).join(" / ")} of ${v.height}px (idle / playing / paused); replay row ${states.map((s) => s.row).join(" / ")}px`);
  }
  await page.setViewport({ width: 1280, height: 900 });
  await page.$eval("#tpp-fig", (el) => el.scrollIntoView({ behavior: "instant", block: "center" }));
  const point = async (x, y) => { await page.mouse.move(x, y, { steps: 2 }); await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))); };
  // Chrome ends its sentence with a full stop and Puppeteer's own messages have none,
  // so an exact match missed the real error and the retry never ran (23 Dec 2026). Puppeteer
  // can also leave a line of its own stack after the sentence, so only the first line counts.
  const isSvgLifetimeError = (error) => [
    "Node is either not clickable or not an Element",
    "Node is detached from document",
    "Failed to execute 'observe' on 'IntersectionObserver': parameter 1 is not of type 'Element'",
  ].includes(error.message.split("\n")[0].replace(/\.$/, ""));
  const clickSvgControl = async (selector) => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try { await page.click(selector); return; }
      catch (e) {
        if (!isSvgLifetimeError(e)) throw e;
        if (attempt < 2) {
          // Redraws replace SVG nodes; reacquire after settling.
          await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          continue;
        }
        // The scroll check can cause the redraw itself. Exercise the delegated
        // control on a fresh node rather than chase another detached handle.
        await page.waitForSelector(selector);
        await page.$eval(selector, (el) => el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
        return;
      }
    }
  };
  const plot = await page.$eval("#tpp-svg", (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width * 0.45, y: r.y + r.height * 0.5 }; });
  await point(plot.x, plot.y);
  assert.equal(await page.$eval("#tpp-svg .ends", (el) => getComputedStyle(el).opacity), "0.2", "chart-value hover still fades the end labels");
  assert.notEqual(await page.$eval("#tpp-fig .tip", (el) => el.className), "tip idle", "chart-value hover still shows its week readout");
  const tag = await page.$eval("#tpp-svg .pickend", (el) => { const r = el.getBoundingClientRect(); return { x: r.x + Math.min(30, r.width / 2), y: r.y + r.height / 2 }; });
  await point(tag.x, tag.y);
  assert.equal(await page.$eval("#tpp-svg .ends", (el) => getComputedStyle(el).opacity), "1", "hovering an end-tag restores its full opacity");
  assert.equal(await page.$eval("#tpp-svg .scrub", (el) => el.childNodes.length), 0, "hovering an end-tag clears the value guide");
  assert.equal(await page.$eval("#tpp-fig .tip", (el) => el.className), "tip idle", "hovering an end-tag clears the value readout");
  assert.match(await page.$eval("#tpp-fig .tip", (el) => el.textContent), /tap the other tag to switch/, "the switch's own instruction remains visible");
  await point(plot.x, plot.y);
  assert.equal(await page.$eval("#tpp-svg .ends", (el) => getComputedStyle(el).opacity), "0.2", "leaving the tag restores chart-value hovering");
  await page.mouse.click(tag.x, tag.y);
  await page.waitForFunction(() => document.querySelector('#tpp-svg [data-pick="on"]')?.getAttribute("aria-pressed") === "true");
  assert.match(await page.$eval("#tpp-fig .tip", (el) => el.textContent), /Labor v One Nation/, "an end-tag click still switches contests");
  await page.click("#cmp-pub");
  await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 1 && document.querySelector('#tpp-svg [data-pick="on"]'));
  assert.doesNotMatch(await page.$eval("#tpp-fig .tip", (el) => el.textContent), /tap the other tag/, "published 2PP also hides the inactive tag and its invitation");
  await page.click("#cmp-pub");
  await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 2);
  await page.click("#cmp-ext");
  await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 1 && document.querySelector('#tpp-svg [data-pick="on"]'));
  assert.match(await page.$eval("#ext-key", (el) => el.textContent), /Bonham/, "One Nation's outside estimate remains identified");
  assert.ok(await page.$$eval("#tpp-svg .series", (paths) => paths.some((el) => el.style.stroke === "var(--kbsh)")), "One Nation's Bonham line is yellow, not coalition-purple");
  assert.equal(await page.$eval("#ext-key .sw", (el) => el.style.getPropertyValue("--c")), "var(--kbsh)", "its legend swatch shares the yellow");
  assert.doesNotMatch(await page.$eval("#tpp-fig .tip", (el) => el.textContent), /tap the other tag/, "the readout does not direct readers to a hidden switch");
  await page.click("#cmp-ext");
  await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 2);
  await clickSvgControl('#tpp-svg [data-pick="lnp"]');
  await page.waitForFunction(() => document.querySelector('#tpp-svg [data-pick="lnp"]')?.getAttribute("aria-pressed") === "true");
  await page.click("#cmp-ext");
  await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 1 && document.querySelector('#tpp-svg [data-pick="lnp"]'));
  assert.match(await page.$eval("#ext-key", (el) => el.textContent), /Bonham.*Bowe/, "Coalition mode still names both outside estimates");
  await page.click("#cmp-ext");
  await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 2);
  await page.click("#cmp-pub");
  await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 1 && document.querySelector('#tpp-svg [data-pick="lnp"]'));
  await page.click("#cmp-pub");
  await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 2);
  const tags = await page.$$eval("#tpp-svg .pickend", (els) => els.map((el) => { const r = el.getBoundingClientRect(); return { x: r.x + Math.min(30, r.width / 2), y: r.y + r.height / 2 }; }));
  await point(tags[0].x, tags[0].y);
  await page.evaluate(() => {
    window.__tagFlashes = [];
    document.querySelector("#tpp-svg").addEventListener("pointermove", (e) => {
      if (document.querySelector("#tpp-svg .scrub").childNodes.length) window.__tagFlashes.push({ x: e.clientX, y: e.clientY });
    });
  });
  await page.mouse.move(tags[1].x, tags[1].y, { steps: 16 });
  await page.mouse.move(tags[0].x, tags[0].y, { steps: 16 });
  assert.deepEqual(await page.evaluate(() => window.__tagFlashes), [], "moving directly between contest tags never draws the chart's vertical guide");
  await page.goto(`http://127.0.0.1:${port}/polls/?facet=twopp`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("table.lanes .groups th");
  const titles = await page.$$eval("table.lanes .groups th", (els) => els.map((el) => ({ text: el.textContent, top: getComputedStyle(el).paddingTop, bottom: getComputedStyle(el).borderBottomWidth })));
  assert.ok(titles.length >= 2 && titles.length % 2 === 0, "each month's wide 2PP table has both contest titles");
  assert.deepEqual(titles.slice(0, 2).map((t) => t.text), ["Labor v Coalition", "Labor v One Nation"], "the first pair is the Coalition then One Nation contest");
  assert.ok(titles.every((t) => t.top === "5px" && t.bottom === "0px"), "the titles shift down by the old 3px border and have no rule beneath them");
  const rules = await page.$eval("table.lanes .headings", (row) => [...row.children].slice(3).map((el) => [getComputedStyle(el).borderBottomColor, getComputedStyle(el).borderBottomWidth]));
  assert.deepEqual(rules, Array(3).fill(["rgb(42, 92, 180)", "3px"]).concat(Array(3).fill(["rgb(220, 106, 22)", "3px"])), "Coalition-blue and One-Nation-orange rules now replace the column-header border");
  for (const route of ["leadership-ratings", "mood", "vote-switching"]) {
    await page.goto(`http://127.0.0.1:${port}/${route}/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => {
      const els = [...document.querySelectorAll(".rv .rl-t")];
      return els.length && els.every((el) => getComputedStyle(el).userSelect === "text" && getComputedStyle(el).opacity === "1");
    });
  }
  /* Leadership's three charts share one display smoother; its readouts stay on the model. */
  await page.goto(`http://127.0.0.1:${port}/leadership-ratings/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => ["ratings", "ppm", "fav"].every((id) => document.querySelectorAll(`#${id}-svg .series`).length));
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.ok(await page.$$eval("[data-smooth]", (els) => els.length === 3 && els.every((el) => el.hidden && el.getAttribute("aria-checked") === "true")), "current leadership windows hide three default-on switches");
  const leadershipState = () => page.evaluate(() => Object.fromEntries(["ratings", "ppm", "fav"].map((id) => {
    const svg = document.querySelector(`#${id}-svg`);
    return [id, { paths: [...svg.querySelectorAll(".series")].map((el) => el.getAttribute("d")),
      ticks: [...svg.querySelectorAll(".ax")].map((el) => el.textContent), ends: svg.querySelector(".ends")?.textContent || "",
      source: document.querySelector(`#${id}-src`).textContent, table: document.querySelector(`#${id}-table`).textContent }];
  })));
  const weekly = await leadershipState();
  for (const id of ["ratings", "ppm", "fav"]) await page.click(`#${id} [data-w="10"]`);
  await page.waitForFunction(() => [...document.querySelectorAll("[data-smooth]")].every((el) => !el.hidden && el.getAttribute("aria-checked") === "true"));
  const smoothed = await leadershipState();
  for (const [id, state] of Object.entries(smoothed)) assert.match(state.source, /Smoothed across months for display/, id + " names display smoothing");
  await page.click('#ratings [data-smooth]');
  await page.waitForFunction(() => [...document.querySelectorAll("[data-smooth]")].every((el) => el.getAttribute("aria-checked") === "false"));
  const monthly = await leadershipState();
  for (const id of ["ratings", "ppm", "fav"]) {
    assert.notDeepEqual(monthly[id].paths, smoothed[id].paths, id + " switches between smoothed and monthly paths");
    assert.deepEqual(monthly[id].ticks, smoothed[id].ticks, id + " keeps its scale through the switch");
    assert.deepEqual(monthly[id].ends, smoothed[id].ends, id + " keeps its end figures through the switch");
    assert.deepEqual(monthly[id].table, smoothed[id].table, id + " keeps the model's accessible figures through the switch");
    assert.doesNotMatch(monthly[id].source, /Smoothed across months for display/, id + " says when monthly estimates are unsmoothed");
  }
  await page.click('#ppm [data-smooth]');
  await page.waitForFunction(() => [...document.querySelectorAll("[data-smooth]")].every((el) => el.getAttribute("aria-checked") === "true"));
  assert.deepEqual(await leadershipState(), smoothed, "another chart's switch restores all three smoothed charts");
  for (const id of ["ratings", "ppm", "fav"]) await page.click(`#${id} [data-w="term"]`);
  await page.waitForFunction(() => [...document.querySelectorAll("[data-smooth]")].every((el) => el.hidden));
  assert.deepEqual(await leadershipState(), weekly, "a current-only window returns to the untouched weekly model");
  /* The two issue histories share a display smoother. Greens are present in
     every offered-party ownership chart, while the model's own figures never move. */
  await page.goto(`http://127.0.0.1:${port}/issues/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelectorAll("#ownership-history-svg .series, #over-time-svg .series").length);
  await page.evaluate(() => { const s = document.querySelector("#ownership-history-issue"); s.value = "climate"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await page.waitForFunction(() => document.querySelectorAll("#ownership-history-svg .series").length >= 4);
  await page.evaluate(() => document.fonts.ready);
  const issueState = () => page.evaluate(() => Object.fromEntries(["ownership-history", "over-time"].map((id) => {
    const svg = document.querySelector(`#${id}-svg`);
    return [id, { paths: [...svg.querySelectorAll(".series")].map((el) => el.getAttribute("d")),
      ticks: [...svg.querySelectorAll(".ax")].map((el) => el.textContent), ends: svg.querySelector(".ends")?.textContent || "",
      source: document.querySelector(`#${id}-src`).textContent, table: document.querySelector(`#${id}-table`).textContent }];
  })));
  assert.ok(await page.$$eval("[data-smooth]", els => els.length === 2 && els.every(el => el.hidden && el.getAttribute("aria-checked") === "true")), "issue histories hide two default-on switches on current windows");
  const currentIssues = await issueState();
  assert.match(currentIssues["ownership-history"].table, /Greens/, "the climate model table names the fourth party");
  assert.match(currentIssues["ownership-history"].ends, /Greens/, "the Greens line carries its end label");
  for (const id of ["ownership-history", "over-time"]) await page.click(`#${id} [data-w="10"]`);
  await page.waitForFunction(() => [...document.querySelectorAll("[data-smooth]")].every(el => !el.hidden && el.getAttribute("aria-checked") === "true"));
  const issueSmooth = await issueState();
  for (const [id, state] of Object.entries(issueSmooth)) assert.match(state.source, /Smoothed across months for display/, id + " names display smoothing");
  await page.click("#ownership-history [data-smooth]");
  await page.waitForFunction(() => [...document.querySelectorAll("[data-smooth]")].every(el => el.getAttribute("aria-checked") === "false"));
  const issueMonthly = await issueState();
  for (const id of ["ownership-history", "over-time"]) {
    assert.notDeepEqual(issueMonthly[id].paths, issueSmooth[id].paths, id + " switches between smoothed and monthly paths");
    assert.deepEqual(issueMonthly[id].ticks, issueSmooth[id].ticks, id + " keeps its scale through the switch");
    assert.deepEqual(issueMonthly[id].ends, issueSmooth[id].ends, id + " keeps its end figures through the switch");
    assert.deepEqual(issueMonthly[id].table, issueSmooth[id].table, id + " keeps the model's accessible figures through the switch");
    assert.doesNotMatch(issueMonthly[id].source, /Smoothed across months for display/, id + " says when its model is unsmoothed");
  }
  await page.click("#over-time [data-smooth]");
  await page.waitForFunction(() => [...document.querySelectorAll("[data-smooth]")].every(el => el.getAttribute("aria-checked") === "true"));
  assert.deepEqual(await issueState(), issueSmooth, "the other issue chart's switch restores both smoothed charts");
  for (const id of ["ownership-history", "over-time"]) await page.click(`#${id} [data-w="term"]`);
  await page.waitForFunction(() => [...document.querySelectorAll("[data-smooth]")].every(el => el.hidden));
  assert.deepEqual(await issueState(), currentIssues, "issue histories return to untouched current estimates");
  await page.evaluate(() => { const s = document.querySelector("#ownership-history-issue"); s.value = "col"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await page.waitForFunction(() => document.querySelector("#ownership-history-heading").textContent.includes("cost of living"));
  const costIssue = await issueState();
  assert.match(costIssue["ownership-history"].table, /Greens/, "cost of living names the fourth party in its accessible series");
  assert.match(costIssue["ownership-history"].ends, /Greens/, "cost of living draws the Greens' end label");
  assert.match(await page.$eval("#ownership-history-dek", el => el.textContent), /split two ways before \w{3} \d{4}, four ways since/, "cost of living's basis is four-party, not the old three-party denominator, and two-party before it");
  assert.match(costIssue["ownership-history"].source, /The Greens lane uses only waves that offered the party/, "cost of living explains why Resolve is absent from its Greens series");
  await page.click("#trust-col");
  await page.waitForFunction(() => document.querySelector("#trust-col").getAttribute("aria-expanded") === "true" && !document.querySelector("#own-gap").hidden);
  assert.equal(await page.$eval('.own-gap-i[data-issue="col"] h3', el => el.textContent), "Cost of living: which gaps are real", "cost of living opens its own gaps panel");
  await page.click(".own-close");
  /* Mood offers the same display smoother on its long windows and all-history
     series, but never on the yearly Scanlon readings. */
  await page.goto(`http://127.0.0.1:${port}/mood/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => ["direction", "trust", "life", "cohesion"].every((id) => document.querySelectorAll(`#${id}-svg .series`).length));
  await page.evaluate(() => document.fonts.ready);
  const moodState = () => page.evaluate(() => Object.fromEntries(["direction", "trust", "life", "cohesion"].map((id) => {
    const svg = document.querySelector(`#${id}-svg`);
    return [id, { paths: [...svg.querySelectorAll(".series")].map((el) => el.getAttribute("d")),
      ticks: [...svg.querySelectorAll(".ax")].map((el) => el.textContent), ends: svg.querySelector(".ends")?.textContent || "",
      source: document.querySelector(`#${id === "cohesion" ? "cohesion-note" : id + "-src"}`).textContent,
      table: document.querySelector(`#${id}-table`).textContent }];
  })));
  const moodCurrent = await moodState();
  const moodButtons = await page.$$eval("[data-smooth]", (els) => els.map((el) => ({ hidden: el.hidden, on: el.getAttribute("aria-checked") })));
  assert.deepEqual(moodButtons, [{ hidden: true, on: "true" }, { hidden: true, on: "true" }, { hidden: true, on: "true" }, { hidden: false, on: "true" }], "mood defaults current-only switches hidden and all-history smoothing on");
  for (const id of ["direction", "trust", "life"]) await page.click(`#${id} [data-w="10"]`);
  await page.waitForFunction(() => [...document.querySelectorAll("[data-smooth]")].every((el) => !el.hidden && el.getAttribute("aria-checked") === "true"));
  const moodSmoothed = await moodState();
  for (const id of ["direction", "trust", "life"]) assert.match(moodSmoothed[id].source, /Smoothed across months for display/, id + " names display smoothing");
  await page.click("#direction [data-smooth]");
  await page.waitForFunction(() => [...document.querySelectorAll("[data-smooth]")].every((el) => el.getAttribute("aria-checked") === "false"));
  const moodRaw = await moodState();
  for (const id of ["direction", "trust", "life", "cohesion"]) {
    assert.notDeepEqual(moodRaw[id].paths, moodSmoothed[id].paths, id + " switches between smoothed and monthly views");
    assert.deepEqual(moodRaw[id].ticks, moodSmoothed[id].ticks, id + " keeps its scale through the switch");
    assert.deepEqual(moodRaw[id].ends, moodSmoothed[id].ends, id + " keeps its published end figures");
    assert.deepEqual(moodRaw[id].table, moodSmoothed[id].table, id + " keeps its raw accessible figures");
    assert.doesNotMatch(moodRaw[id].source, /Smoothed across months for display/, id + " says when the estimate is unsmoothed");
  }
  await page.click('#cohesion-view [data-measure="index"]');
  assert.equal(await page.$eval('#cohesion [data-smooth]', (el) => el.hidden), true, "yearly Scanlon scores never offer smoothing");
  const indexState = await moodState();
  await page.click("#trust [data-smooth]");
  await page.waitForFunction(() => [...document.querySelectorAll("[data-smooth]")].every((el) => el.getAttribute("aria-checked") === "true"));
  assert.deepEqual((await moodState()).cohesion, indexState.cohesion, "another chart's switch leaves yearly Scanlon readings untouched");
  await page.click('#cohesion-view [data-measure="sec"]');
  assert.deepEqual(await moodState(), moodSmoothed, "another mood chart's switch restores the smoothed set");
  for (const id of ["direction", "trust", "life"]) await page.click(`#${id} [data-w="term"]`);
  await page.waitForFunction(() => [...document.querySelectorAll("[data-smooth]")].slice(0, 3).every((el) => el.hidden));
  assert.deepEqual(await moodState(), moodCurrent, "mood returns to untouched current-term models except all-history cohesion");
  await page.click("#cohesion [data-smooth]");
  await page.waitForFunction(() => [...document.querySelectorAll("[data-smooth]")].every((el) => el.getAttribute("aria-checked") === "false"));
  const cohesionRaw = (await moodState()).cohesion;
  assert.deepEqual(cohesionRaw.table, moodCurrent.cohesion.table, "all-history cohesion leaves the accessible readings raw");
  assert.notDeepEqual(cohesionRaw.paths, moodCurrent.cohesion.paths, "cohesion's switch changes its rendered lines");
  await page.click("#cohesion [data-smooth]");
  /* The preference history selector: every flip carries all of a view's words,
     basis, key and accessible figures with it, including repeated flips. */
  await page.goto(`http://127.0.0.1:${port}/preference-flows/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('#record-controls [aria-controls="record-view-pop"]');
  assert.ok(await page.$eval('#record-view', (el) => el.hidden), "the native record select leaves the shared filter trigger in charge");
  assert.equal(await page.$eval('#record-controls .fd-trigger', (el) => el.getAttribute("role")), "combobox", "the record uses the primary chart's combobox chrome");
  assert.equal(await page.$eval('#record-controls .fd-trigger', (el) => el.getAttribute("aria-label")), "Election and region", "the custom trigger has an accessible name");
  async function expectRecord(id) {
    try { await page.waitForFunction((wanted) => document.querySelector("#record-view").value === wanted, { timeout: 3000 }, id); }
    catch (error) {
      console.error("Preference switch diagnostic", id, await page.evaluate(() => ({ selected: document.querySelector("#record-view").value,
        options: [...document.querySelectorAll("#record-view option")].map((o) => o.value), head: document.querySelector("#record-h").textContent,
        houses: [...document.querySelectorAll("#record-house button")].map((b) => [b.dataset.house, b.getAttribute("aria-checked")]) })), errors);
      throw error;
    }
    const got = await page.evaluate((wanted) => {
      const model = JSON.parse(document.querySelector("#dawn-data").textContent);
      const view = model.record.views.find((v) => v.id === wanted);
      return { id: document.querySelector("#record-view").value,
        house: document.querySelector('#record-house button[aria-checked="true"]').dataset.house, expected: view,
        head: document.querySelector("#record-h").textContent, dek: document.querySelector("#record-dek").textContent,
        src: document.querySelector("#record-src").textContent, key: document.querySelector("#record-key").textContent,
        table: document.querySelector("#record-table").textContent, aria: document.querySelector("#record-svg").getAttribute("aria-label"),
        reads: document.querySelectorAll("#record-reads > span").length, upperChecked: document.querySelector('#record-house [data-house="sen"]').getAttribute("aria-checked"),
        selected: document.querySelector("#record-view").value, trigger: document.querySelector("#record-controls .fd-text").textContent,
        exhHidden: document.querySelector("#record-exh").hidden };
    }, id);
    assert.equal(got.id, id, id + " is the active view");
    assert.equal(got.selected, id, id + " is selected in the menu");
    assert.equal(got.trigger, got.expected.label, id + " refreshes the shared trigger's label");
    assert.equal(got.house, got.expected.house, id + " selects its own chamber");
    assert.equal(got.upperChecked, String(got.house === "sen"), id + " checks the right chamber control");
    assert.equal(got.head, got.expected.head, id + " replaces the headline");
    assert.equal(got.dek, got.expected.dek, id + " replaces the measure and scope");
    assert.ok(got.src.includes(got.expected.source) && got.table.includes(got.expected.source) && got.aria.includes(got.expected.source), id + " carries the same methodology in prose, table and aria label");
    assert.ok(got.table.includes(got.expected.dek + ". " + got.expected.source), id + " has a fully scoped table caption");
    assert.equal(got.reads, got.expected.groups.length, id + " draws only groups with real figures");
    assert.equal(got.exhHidden, !got.expected.opv.length, id + " exposes exhaustion adjustment only where it applies");
    if (got.expected.estimated) assert.ok(!got.key.includes("Count"), id + " never keys a model-only view as a count");
    return got;
  }
  await expectRecord("fed");
  await page.click('#record-controls .fd-trigger');
  await page.waitForSelector('#record-view-pop:not([hidden])');
  assert.ok(await page.$eval('#record-view-pop', (el) => el.classList.contains("fd-pop") && el.querySelectorAll(".fd-group").length >= 3), "the trigger opens the shared grouped popover");
  await page.click('#record-view-pop [data-value="fed:nsw"]');
  await page.waitForFunction(() => document.querySelector('#record-controls .fd-trigger').getAttribute("aria-expanded") === "false");
  assert.equal(await page.$eval('#record-view-pop [data-value="fed:nsw"]', (el) => el.getAttribute("aria-selected")), "true", "the custom option records the picked view");
  await expectRecord("fed:nsw");
  await page.click('#record-house [data-house="sen"]'); const sen = await expectRecord("fedS:nsw");
  assert.ok(sen.table.includes("named neither major"), "Senate figures carry named-neither shares accessibly");
  await page.$eval("#record-svg", (el) => el.focus()); await page.keyboard.press("End");
  assert.match(await page.$eval("#record-fig .tip", (el) => el.textContent), /named neither major/, "the Senate year readout reports named-neither shares");
  await page.select("#record-view", "nswlc"); await expectRecord("nswlc");
  await page.click('#record-house [data-house="rep"]'); await expectRecord("nsw");
  const adjusted = await page.$eval("#record-reads", (el) => el.textContent);
  await page.click("#record-exh");
  assert.equal(await page.$eval("#record-exh", (el) => el.getAttribute("aria-checked")), "false", "the exhaustion switch reports its off state");
  assert.notEqual(await page.$eval("#record-reads", (el) => el.textContent), adjusted, "turning exhaustion adjustment off redraws the figures");
  await page.click("#record-exh"); await expectRecord("nsw");
  await page.click('#record-house [data-house="sen"]'); await expectRecord("nswlc");
  await page.click('#record-controls .fd-trigger');
  await page.waitForSelector('#record-view-pop:not([hidden])');
  assert.equal(await page.$('#record-view-pop [data-value="fedcl:inner"]'), null, "the upper-house popover drops House-only seat classes");
  assert.deepEqual(await page.$$eval('#record-view-pop .fd-group', (els) => els.map((el) => el.textContent)), ["Federal Senate", "Federal Senate by state or territory", "State upper houses"], "the open menu uses the Federal Senate optgroup names");
  await page.click('#record-view-pop [data-value="fedS:vic"]'); await expectRecord("fedS:vic");
  await page.click('#record-house [data-house="rep"]'); await expectRecord("fed:vic");
  await page.select("#record-view", "vic"); const vicFlows = await expectRecord("vic");
  assert.equal(vicFlows.expected.last, 2026, "Victoria's preference-flow series reaches the 2026 election");
  assert.ok(vicFlows.expected.years.every((year) => year <= 2026) && vicFlows.expected.years.includes(2026), "Victoria’s chart contains its last complete election");
  for (const group of vicFlows.expected.groups) {
    const point = group.pts.find((point) => point.y === 2026);
    assert.ok(point && point.v > 0 && point.v < 100, `${group.id} has a real 2026 flow share`);
    assert.ok(point.err > 0, `${group.id} carries the 90% miss for 2026`);
  }
  assert.match(vicFlows.table, /2026 · Labor-v-Coalition seats only/, "the 2026 basis is explicit in the accessible table");
  await page.select("#record-view", "fedcl:inner"); const cls = await expectRecord("fedcl:inner");
  assert.match(cls.src, /AEC’s per-seat results.*own classification/, "a seat-type view names its classification basis");
  assert.match(cls.key, /Estimated seat-type split/, "a class view exposes its estimated-cell legend");
  await page.select("#record-view", "qld"); await expectRecord("qld");
  await page.click('#record-house [data-house="sen"]'); const national = await expectRecord("fedS");
  assert.equal(national.trigger, "Senate, national", "the national option displays its scope in the shared trigger");
  await page.select("#record-view", "fedS:act"); const act = await expectRecord("fedS:act");
  assert.equal(act.reads, 2, "ACT Senate does not invent an One Nation line");
  await page.click('#record-house [data-house="rep"]'); await expectRecord("fed:act");
  await page.select("#record-view", "fed"); await expectRecord("fed");
  await page.setViewport({ width: 390, height: 844 });
  await page.waitForFunction(() => document.querySelector("#record-controls").getBoundingClientRect().right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth);
  await page.click('#record-controls .fd-trigger');
  await page.waitForSelector('#record-view-pop:not([hidden])');
  const popBounds = await page.$eval('#record-view-pop', (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, viewport: innerWidth }; });
  assert.ok(popBounds.left >= 0 && popBounds.right <= popBounds.viewport, "the open filter popover stays inside the phone viewport: " + JSON.stringify(popBounds));
  await page.keyboard.press("Escape");
  assert.equal(await page.$eval('#record-controls .fd-trigger', (el) => el.getAttribute("aria-expanded")), "false", "Escape closes the shared filter popover");
  /* The electoral map's Election menu uses the same shared trigger and listbox. Its hidden select still
     owns the map's election, including programmatic updates. The chamber, the tabs, and how the map is
     drawn are the page's own controls, and follow the engine as well as drive it. */
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`http://127.0.0.1:${port}/electoral-map/#y=2025`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__map && document.querySelectorAll("#dm-year option").length > 1 && document.querySelector("#dm-year-pop") && document.querySelector('[aria-controls="dm-year-pop"] .fd-text').textContent.includes("2025 election"));
  async function expectMapSearch(width, height, want) {
    await page.setViewport({ width, height });
    // a phone's search is behind the bar's magnifying glass, on the map: a window made narrow keeps its place, which may be further down
    if (width < 600) {
      await new Promise((resolve) => setTimeout(resolve, 600));
      await page.$eval("#map", (el) => el.scrollIntoView({ behavior: "instant" }));
      await page.click("#dm-find");
      await page.waitForFunction(() => document.querySelector("#q").getBoundingClientRect().width > 0);
    }
    const got = await page.evaluate(() => {
      const label = document.querySelector(".dm-ctl .mp-search label"), input = document.querySelector("#q"), icon = label.querySelector("svg"), ls = getComputedStyle(label), cs = getComputedStyle(input), r = label.getBoundingClientRect();
      return { height: r.height, inputHeight: input.getBoundingClientRect().height, fontSize: cs.fontSize, fontWeight: cs.fontWeight, radius: ls.borderRadius, icon: [icon.getBoundingClientRect().width, icon.getBoundingClientRect().height], inset: input.getBoundingClientRect().left - r.left, resultsTop: parseFloat(getComputedStyle(document.querySelector("#sugg")).top), fits: r.left >= 0 && r.right <= innerWidth };
    });
    assert.deepEqual(got, { ...want, fontWeight: "400", radius: "999px", icon: [14, 14], fits: true }, `${width}×${height}: search is the site's pill, icon, inset and typography`);
    if (width < 600) { await page.click("#dm-find"); await page.waitForFunction(() => !document.querySelector("#q").getBoundingClientRect().width); }
  }
  await expectMapSearch(1280, 900, { height: 36, inputHeight: 34, fontSize: "15px", inset: 35, resultsTop: 42 });
  assert.equal(await page.$eval("#dm-year", (el) => el.hidden), true, "the Election menu keeps its native select hidden behind the shared control");
  assert.equal(await page.$eval('[aria-controls="dm-year-pop"]', (el) => el.getAttribute("role")), "combobox", "the Election menu uses the polls' combobox chrome");
  assert.equal(await page.$eval("#dm-year-pop", (el) => el.getAttribute("role")), "listbox", "the Election menu uses the shared listbox");
  async function expectMapYear(value, label) {
    await page.waitForFunction((value, label) => {
      const select = document.querySelector("#dm-year"), trigger = document.querySelector('[aria-controls="dm-year-pop"]');
      return select.value === value && String(window.__map.S.year) === value && trigger.querySelector(".fd-text").textContent === label && trigger.getAttribute("aria-expanded") === "false";
    }, {}, value, label);
  }
  async function pickMapYear(value, label) {
    await page.click('[aria-controls="dm-year-pop"]');
    await page.waitForSelector("#dm-year-pop:not([hidden])");
    await page.click(`#dm-year-pop .fd-opt[data-value="${value}"]`);
    await expectMapYear(value, label);
  }
  const mapHead = () => page.$eval("#map-h", (el) => el.textContent);
  const expectMapTab = (lens) => page.waitForFunction((lens) => window.__map.S.lens === lens && document.querySelector('#dm-tabs [aria-selected="true"]').dataset.dmlens === lens && document.querySelectorAll('#dm-tabs [aria-selected="true"]').length === 1, {}, lens);
  const expectMapDraw = (view, draw, label) => page.waitForFunction((view, draw, label) => window.__map.S.view === view && (view !== "map" || window.__map.S.draw === draw) && document.querySelector("[data-dmas]").textContent.trim() === label, {}, view, draw, label);
  await page.click('[aria-controls="dm-year-pop"]');
  await page.waitForSelector('#dm-year-pop:not([hidden])');
  assert.deepEqual(await page.$$eval('#dm-year-pop .fd-group', (els) => els.map((el) => el.textContent)), ["Federal elections", "Victorian state elections", "New South Wales state elections", "Queensland state elections", "Tasmanian state elections", "ACT general elections", "South Australian state elections", "Western Australian state elections", "Northern Territory general elections"], "the Election popover names every jurisdiction group in full, including Federal");
  await page.click('#dm-year-pop .fd-opt[data-value="2022"]');
  await expectMapYear("2022", "2022 election");
  assert.equal(await mapHead(), "Labor won a majority: 77 seats to the Coalition’s 58", "the headline follows the selected 2022 election");
  await page.click('#dm-tabs [data-dmlens="tpp"]');
  await expectMapTab("tpp");
  await page.click("[data-dmas]");
  await page.waitForSelector('[data-dmshow="list"]', { visible: true });
  await page.click('[data-dmshow="list"]');
  await expectMapDraw("list", null, "List");
  await page.evaluate(() => window.__map.setView("map"));
  await expectMapDraw("map", "seats", "Seats");
  await page.evaluate(() => window.__map.setLens("fp"));
  await expectMapTab("fp");
  await page.evaluate(async () => { await window.__map.setYear(2025); });
  await expectMapYear("2025", "2025 election");
  await page.click('#dm-tabs [data-dmlens="winner"]');
  await expectMapTab("winner");
  assert.equal(await mapHead(), "Labor won a majority: 94 seats to the Coalition’s 43", "returning to 2025 restores its own headline");
  await pickMapYear("vic26", "Victoria 2026 election");
  assert.equal(await mapHead(), "The Coalition won a majority: 74 seats to the Greens’ 9", "Victoria 2026 has its own heading, not the last federal headline");
  assert.equal(await page.$eval("#em-chapeau", (el) => el.textContent), "The Coalition won 74 of 88 Assembly seats:", "the Assembly count is Victoria’s own 88-seat total");
  assert.equal(await page.$eval("#em-senate-chapeau", (el) => el.textContent), "The Coalition held 16 of 40 Council seats:", "the Council count is its own 40-seat total and Coalition family");
  assert.equal(await page.$eval("#em-maj span", (el) => el.textContent), "45 for a majority", "the Assembly majority line is not hardcoded at 76");
  assert.equal(await page.$eval("#em-senate-maj span", (el) => el.textContent), "21 for a majority", "the Council majority line is its own 21 seats");
  assert.match(await page.$eval("#pv-whisker-label", (el) => el.textContent), /Victoria 2026 election/, "the timeline control describes the selected state election");
  assert.deepEqual(await page.$$eval("#dm-house [role=radio]", (els) => els.map((el) => el.textContent)), ["Assembly", "Council"], "a state's switch names its own two houses");
  await pickMapYear("2022", "2022 election");
  assert.equal(await mapHead(), "Labor won a majority: 77 seats to the Coalition’s 58", "returning to 2022 restores its actual headline");
  assert.equal(await page.$eval("#em-chapeau", (el) => el.textContent), "Labor won 77 of 151 House seats:", "returning to federal 2022 restores the lower-house totals too");
  assert.equal(await page.$eval("#em-senate-chapeau", (el) => el.textContent), "The Coalition held 32 of 76 Senate seats:", "returning to federal 2022 restores the Senate totals too");
  assert.equal(await page.$eval("#em-maj span", (el) => el.textContent), "76 for a majority", "the federal lower-house majority resets to 76");
  await page.evaluate(async () => { await window.__map.setYear(2025); });
  await expectMapYear("2025", "2025 election");

  await page.focus('[aria-controls="dm-year-pop"]');
  await page.keyboard.press("ArrowDown");
  await page.waitForSelector('#dm-year-pop:not([hidden])');
  const mapOptAt = () => page.evaluate(() => [...document.querySelectorAll("#dm-year-pop .fd-opt")].indexOf(document.activeElement));
  const optFrom = await mapOptAt();
  assert.ok(optFrom >= 0, "opening the menu from the keyboard puts the focus on an option");
  await page.keyboard.press("ArrowDown");
  assert.equal(await mapOptAt(), optFrom + 1, "the arrow keys walk the open menu one option at a time");
  assert.equal(await page.$eval("#dm-year", (el) => el.value), "2025", "walking the popover's options does not also choose them");
  assert.equal(await page.evaluate(() => window.__map.S.year), 2025, "the popover's arrow keys leave the election alone");
  await page.keyboard.press("Escape");
  assert.equal(await page.$eval('[aria-controls="dm-year-pop"]', (el) => el.getAttribute("aria-expanded")), "false", "Escape closes the map's shared popover");
  const phoneSearch = { height: 42, inputHeight: 38, fontSize: "16px", inset: 36, resultsTop: 48 };
  await expectMapSearch(390, 844, phoneSearch);
  const insidePhone = async (sel, what) => { const at = await page.$eval(sel, (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, viewport: innerWidth }; }); assert.ok(at.left >= 0 && at.right <= at.viewport && at.right > at.left, what + " stays inside the phone viewport: " + JSON.stringify(at)); };
  await page.click('[aria-controls="dm-year-pop"]');
  await page.waitForSelector('#dm-year-pop:not([hidden])');
  await insidePhone("#dm-year-pop", "the Election popover");
  await page.keyboard.press("Escape");
  await page.click("[data-dmas]");
  await page.waitForSelector('[data-dmshow="list"]', { visible: true });
  await insidePhone("#dm-as [role=menu]", "the menu of ways to draw the map, at the right-hand edge,");
  await page.keyboard.press("Escape");
  await expectMapSearch(390, 650, phoneSearch);

  await page.goto(`http://127.0.0.1:${port}/demographics/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('.facets [aria-controls="finding-working"]');
  await page.click('.facets [aria-controls="finding-working"]');
  assert.equal(await page.$eval('.facets [aria-controls="finding-working"]', (el) => el.getAttribute("aria-pressed")), "true", "Work status is a selectable demographic facet");
  assert.equal(await page.$eval("#finding-working", (el) => el.hidden), false, "its comparison is the one on show");
  assert.equal(await page.$$eval("#working table tbody th[scope='row']", (rows) => rows.map((r) => r.textContent).join("|")), "full-time workers|part-time workers|retirees", "the work-status table carries all three groups");
  const workLine = await page.$$eval("#working figure.gl", (els) => els.map((el) => JSON.parse(el.dataset.line)));
  assert.equal(workLine.length, 1, "work status gets its own chart, not another facet's");
  assert.ok(workLine[0].frames.length > 1, "the work-status replay has real monthly model rows");
  assert.match(await page.$eval("#working .foot > .src:not(.caption-short)", (el) => el.dataset.fullNote || el.textContent), /ABS census and Labour Force surveys for work; retirement surveys for retirees/, "its population-share footnote keeps the ABS work and retirement sources on hover");
  await page.click('.facets [aria-controls="finding-gender"]');
  assert.equal(await page.$eval("#finding-gender", (el) => el.hidden), false, "the next facet switch still works");
  assert.equal(await page.$eval("#finding-working", (el) => el.hidden), true, "work status closes again without stale state");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the added facet and three work groups fit the phone");

  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#tpp .snap");
  /* the last panel comes back from a swipe down. In Safari on a phone the page carries on a screen past it (.pulls), so
     Safari never meets the page's end there, and the pull is the page's own scroll, stretched as Safari's bounce is; a short screen reads down its content and leaves the
     bounce to Safari. Every other browser keeps its own way, with the page ending at the panel */
  const plain = await page.evaluate(() => ({ own: document.documentElement.classList.contains("pulls"), past: document.documentElement.scrollHeight - innerHeight - document.querySelector("main>section.sec:last-child").offsetTop }));
  assert.ok(!plain.own && Math.abs(plain.past) <= 1, `outside Safari the page ends at its last panel (${plain.past}px past it)`);
  const asSafari = await page.evaluateOnNewDocument(() => { const real = CSS.supports.bind(CSS); CSS.supports = (...a) => a[0] === "-webkit-touch-callout" || real(...a); });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#tpp .snap");
  const expectFinalBounce = async (expanded, short = false) => {
    const label = `${expanded ? "expanded" : "default"}${short ? " short" : ""}`;
    const { top, max, panel, screen, own, others } = await page.evaluate(() => {
      const last = document.querySelector("main>section.sec:last-child");
      return { top: last.offsetTop, max: document.documentElement.scrollHeight - innerHeight, panel: last.offsetHeight, screen: innerHeight,
        own: document.documentElement.classList.contains("pulls"), others: document.querySelector("#flows").offsetHeight };
    });
    if (short) { assert.ok(!own && max >= top && panel >= screen, `${label}: a tall last panel can still be read down to its foot`); return; }
    assert.ok(own, `${label}: the page runs on past the last panel`);
    assert.equal(panel, others, `${label}: it is as tall as the other panels`);
    assert.ok(max - top >= screen, `${label}: the page carries on past it (${max - top}px)`);
    await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), top);
    await page.waitForFunction((y) => Math.abs(scrollY - y) <= 1, {}, top);
    const cdp = await page.createCDPSession(), touch = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 330, y }] });
    const lift = () => page.evaluate(() => { const w = document.querySelector("#tpp>.wrap"); return { seen: w.offsetTop - w.getBoundingClientRect().top, raw: scrollY - document.querySelector("#tpp").offsetTop }; });
    await touch("touchStart", 700);
    /* in small steps, as a finger goes: Chrome can lose the whole of a 34px jump, and the page then stops short */
    for (let y = 695; y >= 630; y -= 5) await touch("touchMove", y);
    /* held still first, so Chrome has no fling to carry on under the return */
    await new Promise((r) => setTimeout(r, 200));
    const held = await lift(), stretch = 874 * (1 - 1 / (held.raw * 0.55 / 874 + 1));
    assert.ok(held.raw > 35 && held.raw < 80 && Math.abs(held.seen - stretch) < 1.5, `${label}: a 70px drag scrolls the page and the panel gives way as Safari's does (${JSON.stringify(held)})`);
    await touch("touchEnd");
    await page.waitForFunction((y) => Math.abs(scrollY - y) < 0.5, { timeout: 3000 }, top);
    assert.ok(Math.abs((await lift()).seen) < 0.5, `${label}: the page comes back and the panel is in its place`);
    await cdp.detach();
  };
  await expectFinalBounce(false);
  await page.click("#cmp-ext");
  await page.waitForFunction(() => document.querySelector("#cmp-ext").getAttribute("aria-checked") === "true" && !document.querySelector("#ext-key").hidden);
  await expectFinalBounce(true);
  await page.setViewport({ width: 390, height: 560, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#tpp", { visible: true });
  await expectFinalBounce(false, true);
  await page.removeScriptToEvaluateOnNewDocument(asSafari.identifier);

  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#tpp .snap");
  await page.evaluateOnNewDocument(() => {
    window.__sankeyFrames = [];
    const t0 = performance.now();
    const sample = () => {
      const fig = document.querySelector("#flow-fig"), t = performance.now() - t0, rect = fig?.getBoundingClientRect();
      window.__sankeyFrames.push({ t, y: scrollY, top: rect ? rect.top + scrollY : null, height: rect?.height ?? null });
      if (t < 600) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  const refreshSankeySteady = async () => {
    await page.evaluate(() => document.querySelector("#tpp").scrollIntoView({ behavior: "instant", block: "start" }));
    await page.waitForFunction(() => Math.abs(scrollY - document.querySelector("#tpp").offsetTop) < 1);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 750)));
    const frames = await page.evaluate(() => window.__sankeyFrames);
    const final = frames.at(-1);
    assert.ok(final && final.height > 0, "the restored Sankey has a drawn frame");
    const comparable = frames.filter((frame) => frame.height > 0 && frame.y === final.y);
    assert.ok(comparable.every((frame) => Math.abs(frame.top - final.top) <= 1 && Math.abs(frame.height - final.height) <= 1), `Sankey holds its box through a 2PP refresh: ${JSON.stringify(comparable)}`);
  };
  await refreshSankeySteady();
  await page.click("#flow-margin-head .rival-toggle");
  await page.waitForFunction(() => document.querySelector("#flow-margin-head [data-rival-name]").textContent.includes("One Nation"));
  await refreshSankeySteady();

  const expectExactRefresh = async (route, part) => {
    await page.goto(`http://127.0.0.1:${port}${route}`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !document.documentElement.classList.contains("wait") && !!document.querySelector("main>section.sec"));
    const before = await page.evaluate((place) => {
      const panel = document.querySelector(place === "hero" ? "#top" : "main>section.sec");
      panel.scrollIntoView({ block: "start", behavior: "instant" });
      return scrollY;
    }, part);
    await page.waitForFunction(() => Number(sessionStorage.getItem("dawn-scroll:" + location.pathname)) === scrollY);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !document.documentElement.classList.contains("wait"));
    const after = await page.evaluate(() => scrollY);
    assert.ok(Math.abs(after - before) <= 1.5, `${route}: refresh must restore ${before}px, not a different whole pane (got ${after}px)`);
  };
  await expectExactRefresh("/", "section");
  await expectExactRefresh("/leadership-ratings/", "section");

  const expectHashThenScroll = async () => {
    await page.goto(`http://127.0.0.1:${port}/#votes`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !document.documentElement.classList.contains("wait") && Math.abs(scrollY - document.querySelector("#votes").offsetTop) <= 1);
  };
  await expectHashThenScroll();
  /* the position must persist even when a browser omits pagehide on reload */
  await page.evaluateOnNewDocument(() => {
    const add = window.addEventListener.bind(window);
    window.addEventListener = (type, fn, options) => { if (type !== "pagehide") add(type, fn, options); };
  });
  const panelIds = await page.$$eval("main>section.sec", (els) => els.map((el) => el.id).filter(Boolean));
  for (const id of panelIds) {
    await page.$eval(`#${id}`, (el) => el.scrollIntoView({ block: "start", behavior: "instant" }));
    await page.waitForFunction(() => Number(sessionStorage.getItem("dawn-scroll:" + location.pathname)) === scrollY);
    const before = await page.evaluate(() => ({ y: scrollY, hash: location.hash, saved: sessionStorage.getItem("dawn-scroll:" + location.pathname) }));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !document.documentElement.classList.contains("wait"));
    const after = await page.evaluate(() => scrollY);
    assert.ok(Math.abs(after - before.y) <= 1.5, `/#votes at #${id}: refresh must restore ${before.y}px, not the votes pane (got ${after}px)`);
    assert.equal(await page.evaluate(() => location.hash), "", "the restored position has consumed the old fragment");
  }
  await expectHashThenScroll();
  const currentPick = await page.$eval('#tpp-svg .pickend[aria-pressed="true"]', (el) => el.dataset.pick);
  const forcedSelector = `#tpp-svg [data-pick="${currentPick === "on" ? "lnp" : "on"}"]`;
  const realClick = page.click;
  let forcedFailures = 0;
  try {
    page.click = async () => {
      forcedFailures++;
      throw new Error("Failed to execute 'observe' on 'IntersectionObserver': parameter 1 is not of type 'Element'.");
    };
    await clickSvgControl(forcedSelector);
    await page.waitForFunction((selector) => document.querySelector(selector).getAttribute("aria-pressed") === "true", {}, forcedSelector);
  } finally {
    page.click = realClick;
  }
  assert.equal(forcedFailures, 3, "three Puppeteer failures are enough: the delegated click takes over instead of failing the suite");
  assert.equal(isSvgLifetimeError(new Error("Node is either not clickable or not an Element")), true, "the original stale SVG handle retries");
  assert.equal(isSvgLifetimeError(new Error("Node is detached from document")), true, "the newer detached SVG handle retries too");
  assert.equal(isSvgLifetimeError(new Error("Failed to execute 'observe' on 'IntersectionObserver': parameter 1 is not of type 'Element'.")), true, "Puppeteer's IntersectionObserver stale SVG handle retries too");
  assert.equal(isSvgLifetimeError(new Error("Failed to execute 'observe' on 'IntersectionObserver': parameter 1 is not of type 'Element'.\nvisibleRatio (pptr:evaluate;ElementHandle.isIntersectingViewport:1:1)")), true, "and with a line of Puppeteer's stack after it");
  assert.equal(isSvgLifetimeError(new Error("navigation failed")), false, "an unrelated browser error never retries silently");
  assert.deepEqual(errors, [], "no page errors");
  console.log("PASS: settled odometer values highlight and copy once; reels resume on replay; preference histories and map selectors share Dawn's menu chrome across every switch; work status opens in demographics; the final panel immediately returns to its top; the Sankey stays steady on refresh");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
