#!/usr/bin/env node
/* The electoral map's chambers as a reader opens them: every election's two houses in the room each sat in, a place
   for every member and no two in one, who presided in the chair, and everyone at their own desk where a seating plan
   is filed. Then a phone's own window, a press on a member, the way from the map's dots to the seats, full screen, and a
   room that doesn't load. The page is the built one, in local Chrome. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the chambers' test");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (file.endsWith("/")) file += "index.html";
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT + path.sep) || !fs.existsSync(full)) { res.writeHead(404); res.end(); return; }
  res.setHeader("content-type", TYPES[path.extname(full)] || "application/octet-stream");
  fs.createReadStream(full).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}/electoral-map/`;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--hide-scrollbars"], protocolTimeout: 120000 });
const nap = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), errors = [], read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, "map/data", f), "utf8")), has = (f) => fs.existsSync(path.join(ROOT, "map/data", f));
const PHONE = { width: 390, height: 844, isMobile: true, hasTouch: true }, SAFARI = { ...PHONE, width: 393, height: 659 }, WIDE = { width: 1440, height: 900 }; // (SAFARI: what its bars leave of an iPhone 15)
// the frame a room is drawn in, from where two of its members are
function frameOf(c) {
  const [x0, y0, w, h] = read(`room-${c.room}.json`).view, a = c.members[0], b = c.members.reduce((m, q) => (Math.abs(q.at[0] - a.at[0]) > Math.abs(m.at[0] - a.at[0]) ? q : m)), s = (b.x - a.x) / (b.at[0] - a.at[0]);
  return { s, left: a.x + (x0 - a.at[0]) * s, right: a.x + (x0 + w - a.at[0]) * s, top: a.y + (y0 - a.at[1]) * s, bottom: a.y + (y0 + h - a.at[1]) * s };
}

async function open(hash, { view = WIDE, still = false } = {}) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage();
  let shut = null;
  page.on("pageerror", (e) => errors.push(`#${hash}: ${e.message}`));
  await page.setViewport(view);
  if (still) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.setRequestInterception(true);
  page.on("request", (r) => { if (shut && shut.test(r.url())) r.abort(); else r.continue().catch(() => {}); });
  await page.goto(base + "#" + hash, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__map && document.querySelector("#loading").hidden && document.querySelector("#story h2"), { polling: 60, timeout: 30000 });
  await page.evaluate(() => document.querySelector("#map").scrollIntoView({ behavior: "instant" })); await nap(400);
  return {
    page, close: () => ctx.close(), shut: (re) => { shut = re; },
    // everyone in the chamber, once they have stopped moving
    seated: async () => {
      let was = "", now = null;
      for (let k = 0, i = 0; k < 3 && i < 150; i++) { now = await page.evaluate(() => { __map.drawNow(); return __map.dmChamber; }); const s = JSON.stringify(now); k = now && s === was ? k + 1 : 0; was = s; await nap(50); }
      return now;
    },
    press: async (x, y) => { const c = await page.$eval("#cv", (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top]; }); if (view.hasTouch) await page.touchscreen.tap(c[0] + x, c[1] + y); else await page.mouse.click(c[0] + x, c[1] + y); await nap(350); },
    // on to another chamber, once it's up
    go: async (y, house) => {
      await page.evaluate(async (y, house) => { await __map.setYear(y); if (__map.S.house !== house) __map.dmGo(house, "winner"); if (__map.S.view !== "chamber") __map.setView("chamber"); }, y, house);
      for (const end = Date.now() + 9000; !(await page.evaluate((y, house) => __map.S.year === y && __map.S.house === house && !!__map.dmChamber && !document.querySelector(".mp-stamp").classList.contains("wait"), y, house)); await nap(60)) if (Date.now() > end) assert.fail(`${y}, ${house}: its chamber`);
    },
    head: () => page.$eval("#map-h", (e) => e.textContent),
    until: async (f, why, ...a) => { for (const end = Date.now() + 9000; ; await nap(60)) { if (await page.evaluate(f, ...a)) return; if (Date.now() > end) assert.fail(why); } },
  };
}

// who presided when each parliament first sat, or does today: the Speaker by their seat (by name in Tasmania and the ACT), the President by name
const CHAIR = {
  1993: "Cunningham, Kerry Sibraa", 1996: "Casey, Margaret Reid", 1998: "Wakefield, Margaret Reid", 2001: "Wakefield, Paul Calvert", 2004: "Wannon, Paul Calvert", 2007: "Scullin, John Hogg", 2010: "Scullin, John Hogg",
  2013: "Mackellar, Stephen Parry", 2016: "Casey, Stephen Parry", 2019: "Casey, Scott Ryan", 2022: "Oxley, Sue Lines", 2025: "Oxley, Sue Lines", now: "Oxley, Sue Lines",
  nsw15: "South Coast, Don Harwin", nsw19: "Davidson, John Ajaka", nsw23: "Lake Macquarie, Ben Franklin", nswnow: "Lake Macquarie",
  vic14: "Tarneit, Bruce Atkinson", vic18: "Bundoora, Shaun Leane", vic22: "Bendigo West, Shaun Leane", vic26: "Hawthorn, Renee Heath",
  qld17: "Mulgrave", qld20: "Mulgrave", qld24: "Condamine", qldnow: "Condamine",
  wa17: "Albany, Kate Doust", wa21: "Midland, Alanna Clohesy", wa25: "Forrestfield, Alanna Clohesy", wanow: "Forrestfield",
  sa18: "Hartley, Andrew McLachlan", sa22: "Kavel, Terry Stephens", sa26: "Hurtle Vale, Reggie Martin",
  tas14: "Elise Archer, Jim Wilkinson", tas18: "Sue Hickey, Jim Wilkinson", tas21: "Mark Shelton, Craig Farrell", tas24: "Michelle O'Byrne, Craig Farrell", tas25: "Jacquie Petrusma, Craig Farrell",
  act16: "Joy Burch", act20: "Joy Burch", act24: "Mark Parton", nt16: "Goyder", nt20: "Karama", nt24: "Araluen",
};
const jur = (y) => (/^\d+$|^now$/.test(y) ? "fed" : y.match(/^[a-z]+?(?=\d|now)/)[0]);
const roomOf = (y, up) => { const j = jur(y); return j === "fed" ? (up ? "senate" : "house") : ["qld", "nt", "act"].includes(j) ? j : `${j}-${up ? "lc" : j === "sa" || j === "tas" ? "ha" : "la"}`; };
const YEARS = fs.readdirSync(path.join(ROOT, "map/data")).flatMap((f) => { const m = f.match(/^core-(\w+)\.json$/); return m ? [m[1]] : []; });

const CHECKS = {
  async every() {
    const p0 = await open("y=2025"), ys = await p0.page.$$eval("#dm-year option", (os) => os.map((o) => o.value)); await p0.close();
    assert.ok(YEARS.every((y) => ys.includes(y)) && ys.includes("now"), "the menu holds every election");
    const queue = ys.slice(), rooms = {}, seen = { plans: 0, chambers: 0, both: 0 };
    await Promise.all([0, 1, 2, 3].map(async () => {
      const p = await open("y=2025&v=chamber", { still: true });
      while (queue.length) {
        const y = queue.shift();
        for (const up of [false, true]) {
          const o = await p.page.evaluate(async (y, up) => {
            const q = (s) => document.querySelector(s), nap = (ms) => new Promise((r) => setTimeout(r, ms));
            const settle = async (f) => { for (let i = 0; i < 300; i++) { if (q("#loading").hidden && !q("#map").classList.contains("soon") && f()) return true; await nap(30); } return false; };
            const yr = /^\d+$/.test(y) ? +y : y;
            if (!up) { if (__map.S.house !== "reps") { __map.dmGo("reps", "winner"); await settle(() => __map.S.house === "reps"); } await __map.setYear(yr); }
            else { if (q("#dm-house").hidden) return null; __map.dmGo("senate", "winner"); }
            await settle(() => String(__map.S.year) === y && __map.S.house === (up ? "senate" : "reps"));
            if (__map.S.view !== "chamber") __map.setView("chamber");
            const m = () => (up ? __map.SENM : __map.M()), out = [], modes = [...document.querySelectorAll('#dm-opts [data-dmset^="seat:"]')].map((b) => b.dataset.dmset.slice(5));
            for (const mode of modes.length ? [...new Set(modes)] : [""]) {
              if (mode) q(`[data-dmset="seat:${mode}"]`).click();
              const want = (c) => c && c.members.length > 14 && String(m().year) === y;
              await settle(() => { __map.drawNow(); return want(__map.dmChamber); }); await nap(40); __map.drawNow();
              const bar = Object.fromEntries([...((q("#story .dm-comp") || { getAttribute: () => "" }).getAttribute("aria-label") || "").replace(/^[A-Z][A-Za-z ]*: /, "").matchAll(/([A-Z][^,;]*?) (\d+)(?=[,;])/g)].map((x) => [x[1], +x[2]]));
              out.push({ mode, c: __map.dmChamber, bar, view: __map.S.view, foot: q("#story .st-foot") ? q("#story .st-foot").textContent : "" });
            }
            return out;
          }, y, up);
          assert.equal(!!o, !up || / *,/.test(CHAIR[y]), `${y}: ${up && !o ? "its upper house is offered" : "an upper house only where there is one"}`);
          if (!o) continue;
          for (const { mode, c, bar, view, foot } of o) {
            const at = `${y} ${up ? "upper" : "lower"} house${mode ? `, ${mode === "plan" ? "as seated" : "sorted"}` : ""}`, id = roomOf(y, up);
            assert.ok(c && view === "chamber", `${at}: a chamber`);
            const room = (rooms[id] ||= read(`room-${id}.json`)), [x0, y0, w, h] = room.view;
            assert.equal(c.room, id, `${at}: in its own room`);
            const total = Object.values(bar).reduce((a, n) => a + n, 0);
            assert.equal(c.members.length, total, `${at}: a place for each of the ${total} the card counts`);
            assert.equal(new Set(c.members.map((m) => m.n)).size, total, `${at}: each of them once`);
            assert.ok(c.members.every(({ at: [x, y] }) => x > x0 && x < x0 + w && y > y0 && y < y0 + h), `${at}: everyone inside the room`);
            let near = 99, pair = ""; c.members.forEach((a, i) => c.members.slice(i + 1).forEach((b) => { const d = Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]); if (d < near) { near = d; pair = `${a.n} and ${b.n}`; } }));
            assert.ok(near > 9, `${at}: ${pair} are ${near.toFixed(1)} apart`);
            const chair = c.members.filter((m) => m.chair); assert.equal(chair.length, 1, `${at}: one in the chair`);
            assert.ok(Math.hypot(chair[0].at[0] - room.chair[0], chair[0].at[1] - room.chair[1]) < 1, `${at}: the chair is the room's`);
            assert.equal(chair[0].n, (CHAIR[y] || "").split(", ")[+up], `${at}: who's in the chair`);
            assert.doesNotMatch(foot, /undefined|NaN/, `${at}: its note`); assert.match(foot, /The room is drawn from /, `${at}: what the room is drawn from`);
            if (mode === "plan") {
              // (today's Senate has each senator's desk beside their name)
              const plan = up && y === "now" ? { at: Object.fromEntries(read("senate-now.json").senators.filter((s) => s.role !== "president").map((s) => [s.n, s.seat])) } : read(`seats-${y}${up ? "-lc" : ""}.json`), plain = (s) => s.normalize("NFD").replace(/[^A-Za-z ,'-]/g, "").toLowerCase(), key = (s) => { const [a, b] = plain(s).split(", "); return b ? `${b} ${a}` : a; };
              const by = new Map(c.members.map((m) => [key(m.n), m])); let there = 0, sofa = 0;
              for (const [who, desk] of Object.entries(plan.at)) {
                if (id === "house" && /^[LR](a\d+|c1a\d+)$/.test(desk)) { sofa++; continue; }
                const m = by.get(key(who)), s = (room.extra || {})[desk] || room.seats[room.ids[desk]]; assert.ok(m, `${at}: ${who} is drawn`);
                assert.ok(Math.hypot(m.at[0] - s[0], m.at[1] - s[1]) < 0.6, `${at}: ${who} is at their own desk, ${desk}`); there++;
              }
              assert.ok(there + sofa + 1 >= total - 2, `${at}: the plan has nearly everyone (${there + sofa} of ${total})`);
              assert.match(foot, /seating plan of .*\d{4} puts them/, `${at}: the plan is named: ${foot}`); seen.plans++;
            }
            seen.chambers++;
          }
        }
      }
      await p.close();
    }));
    assert.deepEqual(ys.filter((y) => !CHAIR[y]), [], "every election in the menu is checked here");
    assert.ok(seen.plans >= 19, `every seating plan filed is used: ${seen.plans}`);
    return `${seen.chambers} chambers, ${seen.plans} by plan`;
  },

  /* ---------- a phone's own window: the room as big as it can be, the chair named over it, and the two sides under it ---------- */
  async phone() {
    const p = await open("y=2025&v=chamber", { view: SAFARI, still: true });
    const look = () => p.page.evaluate(() => {
      const c = document.querySelector("#cv").getBoundingClientRect(), k = document.querySelector("#dm-key"), line = (e) => e.innerText.trim().replace(/\s+/g, " "), at = (e) => { const r = e.getBoundingClientRect(); return { top: r.top - c.top, bottom: r.bottom - c.top }; };
      return { key: at(k), pill: at(document.querySelector("[data-dmas]")), card: at(document.querySelector("#dm-card")), sides: [...k.querySelectorAll(".k-side")].map(line), rest: [...k.querySelectorAll(".k-sw span")].filter((e) => e.offsetWidth).map(line) };
    });
    for (const [y, house] of [[2025, "reps"], ["now", "senate"], ["nsw23", "reps"], ["nsw23", "senate"], ["vic26", "reps"], ["vic22", "senate"], ["qld24", "reps"], ["sa26", "reps"], ["sa26", "senate"], ["wa25", "reps"], ["wa25", "senate"], ["tas25", "reps"], ["tas25", "senate"], ["act24", "reps"], ["nt24", "reps"]]) {
      await p.go(y, house);
      const c = await p.seated(), box = frameOf(c), o = await look(), at = `${y}, ${house}`, wide = box.right - box.left, tall = box.bottom - box.top;
      assert.ok(box.left >= 0 && box.right <= SAFARI.width && box.top >= o.pill.bottom - 1 && box.bottom <= o.key.top, `${at}: the room stands between the bar and the two sides (${JSON.stringify(box)})`);
      assert.ok(wide >= SAFARI.width * 0.95 || tall >= o.key.top - o.pill.bottom - 20, `${at}: and takes the room there is: ${wide.toFixed(0)} by ${tall.toFixed(0)}`);
      assert.ok(o.key.bottom <= o.card.top - 4, `${at}: the sides are clear of the card`);
      const n = [...o.sides, ...o.rest].map((t) => +t.match(/ (\d+)(?: |$)/)[1]);
      assert.equal(n.reduce((a, b) => a + b, 0), c.members.length, `${at}: the two sides and the rest are everyone (${[...o.sides, ...o.rest].join(", ")})`);
      if (y === 2025) assert.ok(wide > SAFARI.width * 0.8, `the House fills the phone: ${wide.toFixed(0)}px`);
      if (y === "vic26") assert.deepEqual([o.sides, o.rest], [["Coalition 74 Government", "Greens 9 Opposition"], ["Labor 3", "One Nation 2"]], "Victoria 2026: the Greens are the Opposition, and Labor is on the crossbench");
    }
    // from tab to tab, whatever the key has to say, the room holds still
    await p.go(2025, "reps"); const was = frameOf(await p.seated()), tabs = await p.page.$$eval("#dm-tabs [role=tab]", (ts) => ts.map((t) => t.dataset.dmlens)); assert.ok(tabs.length > 5, "the House's tabs");
    for (const t of tabs) {
      await p.page.evaluate((t) => document.querySelector(`#dm-t-${t}`).click(), t); const now = frameOf(await p.seated());
      for (const k of ["left", "top", "right", "bottom"]) assert.ok(Math.abs(now[k] - was[k]) < 1, `${t}: the room's ${k} goes from ${was[k].toFixed(1)} to ${now[k].toFixed(1)}`);
    }
    // a state's members, and what they're out of
    await p.page.evaluate(() => { document.querySelector("#dm-t-winner").click(); __map.goState("NSW"); }); await p.seated();
    assert.deepEqual((await look()).sides, ["Labor 28 of 94 Government", "Coalition 12 of 43 Opposition"], "New South Wales");
    await p.close();
  },

  /* ---------- a finger on a member ---------- */
  async press() {
    for (const [hash, k, want] of [["y=2025", 40, null], ["y=2025&c=senate", 30, null], ["y=vic22&c=senate", 12, null], ["y=wa25&c=senate", 20, null], ["y=tas25&c=senate", 5, null], ["y=tas25", 9, "hc"]]) {
      const p = await open(`${hash}&v=chamber`, { view: PHONE }), c = await p.seated(), m = c.members[k], from = await p.head(), top = () => p.page.$eval("#cv", (e) => e.getBoundingClientRect().top), was = await top(), edge = (s, k) => p.page.$eval(s, (e, k) => e.getBoundingClientRect()[k], k);
      await p.press(m.x, m.y); await nap(700);
      const got = await p.page.evaluate(() => ({ url: location.hash, sel: __map.S.sel.level === "div" ? __map.M().divs[__map.S.sel.div].n : null, sen: __map.S.ssel.level === "sen" ? __map.SENM.divs[__map.S.ssel.i].n : null })), head = await p.head(), now = await top(), shown = await p.page.$eval("#map-h", (e) => e.getBoundingClientRect().bottom < innerHeight);
      if (want === "hc") assert.ok(got.sel && head.includes(got.sel) && head !== from, `${hash}: ${m.n} pressed opens the electorate they sit for (${got.sel}, "${head}")`);
      else assert.ok((/c=senate/.test(hash) ? got.sen : got.sel) === m.n && head !== from, `${hash}: ${m.n} pressed is chosen (${got.sen || got.sel}, "${head}")`);
      assert.ok(shown && now <= was, `${hash}: the card comes up to say so (the chamber's top from ${was} to ${now})`);
      assert.ok(now + m.y > await edge("#dm-bar", "bottom") && now + m.y < await edge("#dm-card", "top"), `${hash}: and the member pressed is in sight between the bar and the card, at ${now + m.y}`);
      const after = await p.seated();
      assert.deepEqual(after.members.map((q) => q.at), c.members.map((q) => q.at), `${hash}: nobody moves`);
      if (want === "hc") assert.ok(after.members.filter((q) => q.a > 0.9).length === 7, `${hash}: the electorate's seven stand out`);
      await p.close();
    }
  },

  /* ---------- from the map to the seats and back, and from one parliament to the next ---------- */
  async motion() {
    for (const [hash, next] of [["y=2025&c=senate", 2022], ["y=sa26&c=senate", "sa22"], ["y=2025", 2022], ["y=act24", "act20"]]) {
      const q = await open(`${hash}&v=chamber`, { still: true }), rest = await q.seated(); await q.close();
      const p = await open(hash, { view: PHONE }); await p.page.evaluate(() => __map.setView("chamber"));
      const c = await p.seated(), spots = (s) => s.members.map((m) => [m.n, ...m.at]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
      assert.deepEqual(spots(c), spots(rest), `${hash}: everyone lands in the seat they'd have had`);
      await p.page.evaluate((y) => __map.setYear(y), next); await p.until((y) => String(__map.S.year) === String(y) && !!__map.dmChamber, `${hash}: on to ${next}`, next);
      const then = await p.seated(); assert.ok(then.members.length > 14 && then.members.every((m) => m.a > 0.99), `${next}: everyone's there once it has settled`);
      await p.page.evaluate(() => __map.setView("map")); await p.until(() => __map.S.view === "map" && !document.querySelector("#map").classList.contains("soon"), `${next}: back on the map`); await nap(900);
      assert.equal(await p.page.evaluate(() => __map.dmChamber), null, `${next}: and the chamber is gone`);
      await p.close();
    }
  },

  /* ---------- full screen: the year in the corner stands clear of the room, and the panel says who sits where ---------- */
  async full() {
    for (const view of [WIDE, { width: 1100, height: 720 }]) {
      const p = await open("y=wa25&c=senate&v=chamber&fs=1", { view });
      for (const [y, house] of [["wa25", "senate"], ["tas25", "senate"], ["sa26", "senate"], ["qld24", "reps"], ["now", "senate"]]) {
        await p.go(y, house); const box = frameOf(await p.seated());
        const year = await p.page.$eval(".mp-stamp", (e) => { const r = e.getBoundingClientRect(), c = document.querySelector("#cv").getBoundingClientRect(); return { left: r.left - c.left, right: r.right - c.left, top: r.top - c.top, bottom: r.bottom - c.top, on: e.classList.contains("on"), text: e.textContent }; });
        assert.ok(year.on && box.s > 0.3, `${y}: the year's up and the room is drawn`);
        assert.ok(box.left >= year.right || box.bottom <= year.top, `${view.width}, ${y}: the room (from ${box.left.toFixed(0)}, down to ${box.bottom.toFixed(0)}) is clear of its year (to ${year.right.toFixed(0)}, from ${year.top.toFixed(0)})`);
        assert.ok(box.right < view.width, `${view.width}, ${y}: and on the screen`);
      }
      // the panel's switch, and the note under the figures with it
      const foot = () => p.page.$eval("#story .st-foot", (e) => e.textContent);
      assert.match(await foot(), /Senators are where the Senate’s seating plan of /, "today's senators, as seated");
      await p.page.evaluate(() => document.querySelector('[data-seat="sort"]').click()); await nap(200);
      assert.match(await foot(), /Senators are sorted by party/, "sorted, and the note says so");
      await p.close();
    }
  },

  /* ---------- a room that doesn't load ---------- */
  async broken() {
    const p = await open("y=2025", { view: PHONE }); p.shut(/room-house/);
    await p.page.evaluate(() => __map.setView("chamber")); await p.until(() => /didn’t load/.test(document.querySelector("#loading").textContent) && !document.querySelector("#loading").hidden, "a room that doesn't load says so");
    assert.equal(await p.page.evaluate(() => __map.S.view), "map", "and the page stays on the map");
    p.shut(null); await p.page.evaluate(() => __map.setView("chamber"));
    await p.until(() => __map.S.view === "chamber" && !!__map.dmChamber && document.querySelector("#loading").hidden, "trying again opens it");
    assert.equal((await p.seated()).members.length, 150, "with all 150 in it");
    await p.close();
  },

  /* ---------- the earlier version of the map keeps its own floors, and offers only the councils it can draw ---------- */
  async earlier() {
    const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), asked = [];
    page.on("pageerror", (e) => errors.push(`/map/: ${e.message}`)); page.on("request", (r) => { if (/\/map\/data\/room-/.test(r.url())) asked.push(r.url()); });
    await page.setViewport(WIDE); await page.goto(base.replace("electoral-map/", "map/#y=2025&v=chamber"), { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.__map && document.querySelector("#loading").hidden, { polling: 60, timeout: 30000 }); await nap(500);
    for (const [y, council, plan] of [["2025", true, true], ["wa25", false, false], ["tas25", false, false], ["sa18", false, false], ["act24", false, false], ["nt24", false, false], ["sa26", true, true], ["vic22", true, true]]) {
      const o = await page.evaluate(async (y) => { await __map.setYear(/^\d+$/.test(y) ? +y : y); for (let i = 0; i < 100 && (!document.querySelector("#loading").hidden || String(__map.S.year) !== y); i++) await new Promise((r) => setTimeout(r, 40)); await new Promise((r) => setTimeout(r, 120)); return { house: !!document.querySelector('[data-house="senate"]'), plan: !!document.querySelector('[data-seat="plan"]'), view: __map.S.view }; }, y);
      assert.deepEqual([o.house, o.plan, o.view], [council, plan, "chamber"], `/map/ ${y}: its council, its plan`);
    }
    assert.deepEqual(asked, [], "and it fetches no room");
    await ctx.close();
  },
};

const want = process.argv.slice(2), queue = Object.entries(CHECKS).filter(([k]) => !want.length || want.includes(k)), failed = [], t0 = Date.now(), took = [];
await Promise.all(Array.from({ length: 3 }, async () => {
  while (queue.length) { const [name, run] = queue.shift(), t = Date.now(); try { const say = await run(); took.push(`${name}${say ? `: ${say}` : ""}, ${((Date.now() - t) / 1000).toFixed(0)}s`); } catch (e) { failed.push(`${name}: ${e.message}`); } }
}));
await browser.close(); server.close();
assert.deepEqual(failed, [], failed.join("\n\n"));
assert.deepEqual([...new Set(errors)], [], "no script errors on any page");
console.log(`PASS: every chamber, its room, and who sits where (${took.join("; ")}; ${((Date.now() - t0) / 1000).toFixed(0)}s)`);
process.exit(0);
