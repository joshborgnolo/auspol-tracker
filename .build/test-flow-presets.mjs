#!/usr/bin/env node
/* The preset flows in the front page's preference-flow panel
   (newtracker/flow-presets.mjs, dawn/flow-custom.js fcPreset, template.html
   #flow-presets):
   - each state's figures are the estimates filed in data/, to the tenth the
     boxes keep, and a contest a state never counted has none;
   - the page knows a preset by its figures, so a shared link or a typed set
     that equals one is named, and an edit or an inversion isn't;
   - in the page: one tap fills the boxes, the result and the address; the
     state with no Labor v One Nation estimate is off, with its reason;
   - the panel fits a small phone's screen, its buttons full size. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { coalitionOnpFlows, flowPresets } from "./newtracker/flow-presets.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const near = (a, b, tol, m) => { assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} vs ${b}`); checks++; };

/* ---- the figures, against the files they come from ---- */
const D = JSON.parse(read(".build/newtracker/assets/dawn-data.json")), P = D.flows.presets;
eq(P, JSON.parse(JSON.stringify(flowPresets(ROOT))), "the page is built on today's estimates");
const est = Object.fromEntries(read("data/state-flows-est.csv").trim().split(/\r?\n/).slice(1).map((l) => l.split(",")).map((c) => [c[0] + c[1] + c[2], c]));
const sets = Object.fromEntries(["lnp", "on", "ln"].map((c) => [c, Object.fromEntries(P[c].map((s) => [s.key, s]))]));
for (const [key, jur] of [["sa26", "sa2026"], ["vic26", "vic2026"]]) {
  const s = sets.lnp[key];
  for (const [k, party] of [["grn", "grn"], ["on", "onp"], ["oth", "oth"]]) near(s.f[k], +est[jur + party][6], 5.01e-4, `${key} ${k} v the Coalition`);
  eq(s.seats, +est[jur + "grn"][9], `${key}: the seats behind it`);
  eq(s.err == null, est[jur + "grn"][7] === "", `${key}: a margin only where the model was tested on so few seats`);
}
const C = JSON.parse(read("data/state-flows-backtest.json")).contests["sa-2026-alp-onp"];
for (const [k, m] of [["lnp", "lib"], ["grn", "grn"], ["oth", "oth"]]) near(sets.on.sa26.f[k], C.model[m] / 100, 5.01e-4, `SA ${k} v One Nation`);
eq(sets.on.sa26.seats, C.seats, "SA's Labor v One Nation seats");
eq(sets.on.vic26.f, null, "no Victorian estimate v One Nation");
/* Coalition v One Nation: the filed estimate, which reads the other contests as state-flows-est.csv does */
const LN = JSON.parse(read("data/coalition-onp-flows.json")), V = LN.elections["vic-2026"];
for (const k of ["alp", "grn", "oth"]) near(sets.ln.vic26.f[k], V[k].est / 100, 5.01e-4, `Victoria ${k}, Coalition v One Nation`);
eq([sets.ln.vic26.seats, sets.ln.vic26.seats >= 10], [V.seats, true], "on twenty or so seats");
eq([sets.ln.sa26.f, sets.ln.sa26.finals.length], [null, LN.elections["sa-2026"].seats], "SA's few such finals are too few");
for (const [k, party] of [["grn", "grn"], ["onp", "onp"], ["oth", "oth"]]) near(LN.same["vic-2026"][k], +est["vic2026" + party][6] * 100, 0.15, `the same fit still gives Victoria's ${k} v Labor`);
eq(D.flows.ln, JSON.parse(JSON.stringify(coalitionOnpFlows(ROOT).f)), "the site's own Coalition v One Nation flows");
ok(Object.values(D.flows.ln).every((f) => f > 0.5 && f < 1), "most of every group's preferences reach the Coalition");

/* ---- naming a set of flows ---- */
const ctx = vm.createContext({});
vm.runInContext(read(".build/dawn/flow-custom.js") + "\n;this.FC={fcDefaults,fcPreset,fcPresetNote,fcFormat,fcParse};", ctx);
const { fcDefaults, fcPreset, fcPresetNote, fcFormat, fcParse } = ctx.FC, DEF = fcDefaults(D.flows);
for (const c of ["lnp", "on", "ln"]) {
  eq(fcPreset(c, null, DEF, P), "site", `${c}: untouched flows are the site's`);
  for (const s of P[c].filter((x) => x.f)) {
    eq(fcPreset(c, { ...s.f }, DEF, P), s.key, `${c}: ${s.key} is known by its figures`);
    const back = fcParse(fcFormat({ [c]: s.f }), DEF)[c];
    eq(fcPreset(c, back, DEF, P), s.key, `${c}: a shared ${s.key} link still is`);
    eq(fcPreset(c, { ...s.f, grn: s.f.grn - 0.001 }, DEF, P), null, `${c}: a tenth of a point off ${s.key} is the reader's own`);
  }
}
const note = { lnp: fcPresetNote("lnp", P), on: fcPresetNote("on", P), ln: fcPresetNote("ln", P) };
for (const n of Object.values(note)) ok(/estimated/.test(n) && !/undefined|null|NaN/.test(n), `the note calls them estimates: ${n}`);
ok(note.lnp.includes(`SA is estimated from ${sets.lnp.sa26.seats} seats`) && note.lnp.includes(`Victoria from ${sets.lnp.vic26.seats}`), "how many seats each rests on");
ok(sets.on.vic26.finals.every((n) => sets.on.vic26.finals.length > 1 || note.on.includes(n)) && /Victorian seats?\b.* finished this way/.test(note.on), "why Victoria is off");
ok(note.ln.includes(`Victoria is estimated from ${V.seats} seats, give or take`) && /Only four South Australian seats finished this way/.test(note.ln), "and why SA is, the other way round");

/* ---- the page ---- */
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
const S = D.nowShares, points = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Math.round(v * 1000) / 10]));
const labor = { lnp: (f) => S.alp + f.grn * S.grn + f.on * S.onp + f.oth * S.oth + D.flows.cnr, on: (f) => S.alp + f.lnp * S.lnp + f.grn * S.grn + f.oth * S.oth,
  ln: (f) => S.lnp + f.alp * S.alp + f.grn * S.grn + f.oth * S.oth };
try {
  const page = await browser.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const settle = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const state = () => page.evaluate(() => {
    const q = (s) => document.querySelector(s), pop = q("#flow-pop").getBoundingClientRect();
    return {
      buttons: [...document.querySelectorAll("#flow-presets button")].map((b) => ({ key: b.dataset.preset, text: b.textContent, on: b.getAttribute("aria-pressed") === "true",
        off: b.disabled, h: b.getBoundingClientRect().height, over: b.scrollWidth > b.clientWidth })),
      boxes: Object.fromEntries([...document.querySelectorAll("#flow-rows .fp-row")].map((r) => [r.dataset.k, +r.querySelector("input").value])),
      labor: parseFloat([...document.querySelectorAll("#flow-svg .big2")][0].textContent), recipient: q("#flow-recipient").textContent,
      says: q("#flow-note").textContent, src: q("#flow-src").textContent, tag: q("#tpp-mine").hidden ? null : q("#tpp-mine").textContent, mine: !q("#flow-mine").hidden,
      note: q("#flow-pop-note").textContent, bottom: pop.bottom, top: pop.top, screen: innerHeight, wide: document.documentElement.scrollWidth > innerWidth,
    };
  });
  const pressed = (s) => s.buttons.filter((b) => b.on).map((b) => b.key).join();
  const tap = async (k) => { await page.click(`#flow-presets [data-preset=${k}]`); await settle(); return state(); };
  const flip = async (sel) => { await page.click(sel); await settle(); return state(); };
  const url = () => `http://127.0.0.1:${server.address().port}/`;
  const openPanel = async () => {
    await page.evaluate(() => document.querySelector("#flows").scrollIntoView({ behavior: "instant" }));
    await settle(); await page.click("#flow-edit"); await page.waitForSelector("#flow-pop:not([hidden]) #flow-rows input"); await settle();
  };
  for (const [w, h] of [[390, 760], [375, 667], [320, 568]]) {
    await page.setViewport({ width: w, height: h });
    await page.goto(url(), { waitUntil: "domcontentloaded" });
    await openPanel();
    let s = await state();
    const at = `${w}px`;
    eq(pressed(s), "site", `${at}: opens on the site's flows`);
    eq(s.buttons.map((b) => b.text), ["2025 election", ...P.lnp.map((x) => x.button)], `${at}: the three presets`);
    const fits = (x, what) => {
      ok(x.top >= 0 && x.bottom <= x.screen && !x.wide, `${at} ${what}: the panel stays on the screen (${x.bottom} of ${x.screen})`);
      ok(x.buttons.every((b) => b.h >= 44 && !b.over), `${at} ${what}: full-size buttons, no name cut`);
    };
    fits(s, "v Coalition");
    for (const c of ["lnp", "on", "ln"]) {
      if (c !== "lnp") { s = await flip("#flow-pop-contest"); fits(s, c); eq(pressed(s), "site", `${at} ${c}: opens on the site's own`); ok(!/election/.test(s.buttons[0].text), `${at} ${c}: these weren't counted across the country in 2025, and the button doesn't say so`); }
      eq(s.note, note[c], `${at} ${c}: the note`);
      const before = s.bottom;
      for (const set of P[c]) {
        const b = s.buttons.find((x) => x.key === set.key);
        eq(b.off, !set.f, `${at} ${c}: ${set.key} is ${set.f ? "on" : "off"} offer`);
        if (!set.f) continue;
        s = await tap(set.key);
        eq(pressed(s), set.key, `${at} ${c}: ${set.key} is the one in use`);
        eq(s.boxes, points(set.f), `${at} ${c}: one tap fills the three boxes`);
        near(s.labor, labor[c](set.f), 0.0501, `${at} ${c}: the first party's total under ${set.key}`);
        ok(s.says.startsWith(`Under ${set.of} flows,`) && s.src.includes(`estimates from ${set.of} election`), `${at} ${c}: the words name the state: ${s.says} ${s.src}`);
        eq(s.mine, false, `${at} ${c}: a preset isn't called the reader's own`);
        near(s.bottom, before, 0.5, `${at} ${c}: choosing one doesn't move the panel`);
      }
    }
  }
  /* a tap, an edit, an inversion and the way back */
  await page.setViewport({ width: 390, height: 760 });
  await page.goto(url(), { waitUntil: "domcontentloaded" });
  await openPanel();
  let s = await tap("vic26");
  eq(s.tag, "Victoria 2026 flows · Reset", "the chart says whose flows it runs on");
  await page.waitForFunction((v) => new URL(location.href).searchParams.get("flows") === v, {}, fcFormat({ lnp: sets.lnp.vic26.f, on: null }));
  s = await flip("#flow-invert");
  eq([pressed(s), s.mine, s.tag], ["", true, "Custom flows · Reset"], "Victoria turned about is no longer Victoria");
  s = await flip("#flow-invert");
  eq([pressed(s), s.mine], ["vic26", false], "and turned back, it is");
  await page.$eval("#fp-lnp-grn", (el) => { el.value = "70"; el.dispatchEvent(new Event("input", { bubbles: true })); });
  await settle(); s = await state();
  eq([pressed(s), s.mine, s.tag], ["", true, "Custom flows · Reset"], "an edited box is the reader's own");
  await flip("#flow-invert");
  s = await tap("sa26");
  eq([pressed(s), s.recipient], ["sa26", "Labor"], "a preset taken while inverted comes the right way round");
  eq(s.boxes, points(sets.lnp.sa26.f), "with its own figures");
  s = await tap("site");
  eq([pressed(s), s.mine, s.tag], ["site", false, null], "the first preset is the site's flows again");
  await page.waitForFunction(() => !new URL(location.href).searchParams.has("flows"));
  await tap("sa26"); s = await flip("#flow-pop .fp-foot [data-flow-reset]");
  eq(pressed(s), "site", "Reset goes back to it too");
  /* a shared link */
  await page.goto(url() + "?flows=" + encodeURIComponent(fcFormat({ lnp: sets.lnp.sa26.f, on: sets.on.sa26.f })), { waitUntil: "domcontentloaded" });
  await openPanel(); s = await state();
  eq([pressed(s), s.tag], ["sa26", "SA 2026 flows · Reset"], "a shared link opens on its preset");
  s = await flip("#flow-pop-contest");
  eq(pressed(s), "sa26", "in both contests");
  await page.goto(url() + "?flows=" + encodeURIComponent(fcFormat({ ln: sets.ln.vic26.f })), { waitUntil: "domcontentloaded" });
  await openPanel(); s = await state();
  eq([pressed(s), s.recipient, s.tag], ["vic26", "the Coalition", null], "a link to Coalition v One Nation opens on it, and Labor's chart says nothing of it");
  eq(errors, [], "no page errors");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
console.log(`test-flow-presets: ${checks} checks passed`);
