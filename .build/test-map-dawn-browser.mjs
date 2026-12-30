#!/usr/bin/env node
/* The electoral map page (/electoral-map/) as a reader meets it: a map and its figures in one panel, for
   both houses, at every election. A phone's touches, a wide screen's keyboard, a turned phone, full screen,
   and a slow or broken line. The page is the built one, in local Chrome. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the electoral map's test");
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
const SLOW = +(process.env.THROTTLE || 0); // (a slower machine, to try the waits: THROTTLE=4)
const nap = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), errors = [];
const PHONE = { width: 390, height: 844, isMobile: true, hasTouch: true }, WIDE = { width: 1440, height: 900 };
const data = (y) => new RegExp(`/map/data/(core|res|data)-${y}\\.`);

/* ---------- a page, and what can be done with it ----------
   slow: [[pattern, ms]] holds what matches back; shut(pattern) refuses it until shut(null) */
async function open(hash, { view = PHONE, slow = [], up = true } = {}) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage();
  let shut = null, held = null;
  page.on("pageerror", (e) => errors.push(`#${hash}: ${e.message}`));
  await page.setViewport(view);
  if (SLOW) await page.emulateCPUThrottling(SLOW);
  await page.setRequestInterception(true);
  page.on("request", async (r) => {
    if (shut && shut.test(r.url())) { r.abort(); return; }
    if (held && held.re.test(r.url())) { held.list.push(r); return; }
    const wait = slow.find(([re]) => re.test(r.url()));
    if (wait) await nap(wait[1]);
    r.continue().catch(() => {});
  });
  const p = {
    page,
    shut: (re) => { shut = re; },
    hold: (re) => { held = { re, list: [] }; },
    release: () => { const { list } = held; held = null; for (const r of list) r.continue(); },
    // up, and nothing on its way
    ready: () => page.waitForFunction(() => window.__map && document.querySelector("#loading").hidden && !document.querySelector("#map").classList.contains("soon") && document.querySelector("#story h2"), { polling: 60, timeout: 30000 }),
    at: () => page.evaluate(() => {
      const S = __map.S, m = __map.M(), q = (s) => document.querySelector(s), map = q("#map").getBoundingClientRect();
      return { y: S.year, house: S.house, tab: S.lens, view: S.view, draw: S.draw, level: S.sel.level, st: S.sel.st || null, seat: S.sel.level === "div" || S.sel.level === "booth" ? m.divs[S.sel.div].n : null, sen: S.ssel.level,
        head: q("#map-h").textContent, bar: q('[aria-controls="dm-year-pop"] .fd-text').textContent, up: !q("#dm-up").hidden, back: !q("#zback").hidden, scroll: Math.round(-map.top), url: location.hash };
    }),
    // a press on a control where it stands, once it has stopped moving and nothing covers it
    tap: async (sel) => {
      let xy = null, was = null;
      for (const end = Date.now() + 6000; Date.now() < end; await nap(60)) {
        xy = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = r.width ? document.elementFromPoint(x, y) : null; return { x, y, hit: !!top && (e.contains(top) || top.contains(e)) }; }, sel);
        if (xy && xy.hit && was && Math.abs(xy.x - was.x) + Math.abs(xy.y - was.y) < 0.5) { await page.touchscreen.tap(xy.x, xy.y); return; }
        was = xy && xy.hit ? xy : null;
      }
      assert.fail(`#${hash}: ${sel} can be pressed where it stands (${JSON.stringify(xy)})`);
    },
    // and on the map, once it has come to rest
    rest: async () => { let was = ""; for (let k = 0, i = 0; k < 4 && i < 100; i++) { const now = await page.evaluate(() => `${__map.T.k.toFixed(4)} ${__map.T.x.toFixed(1)} ${__map.T.y.toFixed(1)} ${scrollY} ${(__map.dmHits || []).length}`); k = now === was ? k + 1 : 0; was = now; await nap(60); } },
    tapSeat: async (n) => { await p.rest(); const [x, y] = await page.evaluate((n) => { const m = __map.M(), b = m.geo.bb[m.byName.get(n)], T = __map.T, c = document.querySelector("#cv").getBoundingClientRect(); return [c.left + ((b[0][0] + b[1][0]) / 2) * T.k + T.x, c.top + ((b[0][1] + b[1][1]) / 2) * T.k + T.y]; }, n); await page.touchscreen.tap(x, y); },
    tapDots: async (find) => { await p.rest(); const [x, y] = find(await p.dots()); await page.touchscreen.tap(x, y); },
    dots: () => page.evaluate(() => { const c = document.querySelector("#cv").getBoundingClientRect(), mid = (b) => [c.left + (b[0] + b[2]) / 2, c.top + (b[1] + b[3]) / 2]; return __map.dmHits.map((h) => ({ st: h.st, block: h.block && mid(h.block), box: h.box && mid(h.box) })); }),
    // what the page should come to; it has a while to get there
    sees: async (want, why) => { for (const end = Date.now() + 9000; ; await nap(80)) { try { like(await p.at(), want, why); return; } catch (e) { if (Date.now() > end) throw e; } } },
    // the election menu's own choice, as its options make it
    pick: (y) => page.evaluate((y) => { const s = document.querySelector("#dm-year"); s.value = y; s.dispatchEvent(new Event("change", { bubbles: true })); }, String(y)),
    toMap: async () => { await page.evaluate(() => document.querySelector("#map").scrollIntoView({ behavior: "instant" })); await nap(400); },
    close: () => ctx.close(),
  };
  await page.goto(base + (hash ? "#" + hash : ""), { waitUntil: "domcontentloaded", timeout: 60000 });
  if (up) { await p.ready(); await p.toMap(); }
  return p;
}
const like = (got, want, why) => { for (const [k, v] of Object.entries(want)) { if (v instanceof RegExp) assert.match(String(got[k]), v, `${why}: ${k}`); else assert.deepEqual(got[k], v, `${why}: ${k}`); } };

const CHECKS = {
  /* ---------- every election, both houses ---------- */
  async elections() {
    const ys = await (async () => { const p = await open("y=2025", { view: WIDE }), ys = await p.page.$$eval("#dm-year option", (os) => os.map((o) => o.value)); await p.close(); return ys; })();
    assert.ok(ys.length >= 43 && ys.includes("now") && ys.includes("1993") && ys.includes("vic26"), "the menu holds every election and Parliament today");
    const queue = ys.slice();
    await Promise.all([0, 1, 2].map(async () => {
      const p = await open("y=2025", { view: WIDE });
      while (queue.length) {
        const y = queue.shift();
        const o = await p.page.evaluate(async (y) => {
          const q = (s) => document.querySelector(s), text = (s) => { const e = q(s); return e ? e.textContent.replace(/\s+/g, " ").trim() : ""; }, S = __map.S;
          const settle = async () => { for (let i = 0; i < 200; i++) { await new Promise((r) => setTimeout(r, 30)); if (q("#loading").hidden && !q("#map").classList.contains("soon")) return; } };
          const bar = (s) => { const l = ((q(s) && q(s).getAttribute("aria-label")) || "").replace(/^[A-Z][A-Za-z ]*: /, ""); return { n: Object.fromEntries([...l.matchAll(/([A-Z][^,;]*?) (\d+)(?=[,;])/g)].map((m) => [m[1], +m[2]])), need: +(l.match(/; (\d+) /) || [])[1] }; };
          const senate = (await (__map.dmGo("reps", "winner")), S.house);
          await __map.setYear(/^\d+$/.test(y) ? +y : y); await settle();
          const m = __map.M(), out = { senate, year: String(S.year), menu: q("#dm-year").value, url: location.hash, head: text("#map-h"), hero: bar("#em-bar"), card: bar("#story .dm-comp"), chapeau: text("#em-chapeau"), two: !q("#dm-house").hidden, seats: m.divs.length };
          // every census option on offer has a figure for at least half the seats
          const bad = [], half = m.divs.length / 2, lists = { cob: m.cobKeys, rel: m.relKeys, ten: m.tenKeys, anc: m.ancKeys, occ: m.occKeys, ind: m.indKeys, mar: m.marKeys };
          for (const [k, keys] of Object.entries(lists)) for (const o of keys || []) { const n = m.divs.filter((d) => d.demo && d.demo[k] && d.demo[k][o] != null).length; if (n < half) bad.push(`${k} ${o}: ${n}`); }
          out.bad = bad;
          if (out.two) {
            await __map.dmGo("senate", "winner"); await settle();
            // (drawn here and now: on a busy machine the frame on screen can still be the Senate before's)
            const dots = () => { __map.drawNow(); return (__map.dmHits || []).filter((h) => h.i != null || h.box).length; };
            for (let i = 0; i < 100 && dots() < __map.SENM.divs.length; i++) await new Promise((r) => setTimeout(r, 30));
            Object.assign(out, { house: S.house, head2: text("#map-h"), hero2: bar("#em-senate-bar"), card2: bar("#story .dm-comp"), dots: dots(), members: __map.SENM.divs.length });
          }
          out.heroTwo = !q("#em-senate").hidden; // (a state's council joins the opening screen as its members arrive)
          return out;
        }, y);
        // (the opening screen has six groups: a small party the card names is one of its Others)
        const same = (hero, card, why) => {
          assert.ok(Object.keys(hero).length === 6 && Object.keys(card).length > 1, `${y}: ${why} is read`);
          let rest = 0; for (const [k, n] of Object.entries(card)) { if (k !== "Others" && k in hero) assert.equal(hero[k], n, `${y}: ${why}, ${k}`); else rest += n; }
          assert.equal(hero.Others, rest, `${y}: ${why}, everyone else`);
          for (const [k, n] of Object.entries(hero)) if (n && k !== "Others") assert.equal(card[k], n, `${y}: ${why}, ${k} on the card`);
        };
        const good = (s) => /^[A-Z].{14,}[^\s.,;:]$/.test(s) && !/undefined|NaN|null|\bin {2}|Speaker undefined/.test(s);
        assert.equal(o.year, y, `${y}: the map goes to it`);
        assert.equal(o.menu, y, `${y}: the menu names it`);
        assert.ok(new RegExp(`^#y=${y}(&|$)`).test(o.url), `${y}: so does the address, ${o.url}`);
        assert.ok(good(o.head), `${y}: a heading, "${o.head}"`);
        same(o.hero.n, o.card.n, "the opening screen's seats and the card's");
        assert.equal(o.hero.need, o.card.need, `${y}: and its majority`);
        assert.equal(o.two, o.heroTwo, `${y}: a second house on both or neither`);
        assert.deepEqual(o.bad, [], `${y}: every census option offered has figures`);
        if (!o.two) continue;
        assert.equal(o.house, "senate", `${y}: the switch goes to the upper house`);
        assert.ok(good(o.head2), `${y}: the upper house has a heading, "${o.head2}"`);
        same(o.hero2.n, o.card2.n, "the upper house on both");
        assert.equal(o.hero2.need, o.card2.need, `${y}: and its majority`);
        assert.ok(o.dots >= o.members, `${y}: a dot for each of the ${o.members} members (${o.dots})`);
        if (/^\d+$|^now$/.test(y)) assert.equal(o.hero2.need, 39, `${y}: 39 of the Senate's 76, with a seat vacant or without`);
      }
      await p.close();
    }));
  },

  /* ---------- a phone: the map, the menus, the tabs, and the way back ---------- */
  async house() {
    const p = await open("y=2025");
    await p.sees({ level: "aus", scroll: 0, head: "Labor won a majority: 94 seats to the Coalition’s 43", bar: "2025" }, "opened");
    await p.tapSeat("Maranoa");
    await p.sees({ level: "div", seat: "Maranoa", head: "David Littleproud held Maranoa", scroll: 0, back: true }, "a seat pressed on the map");
    assert.equal(await p.page.$eval("#dm-trail", (e) => [...e.querySelectorAll(".fd-trigger .fd-text")].map((x) => x.textContent).join(" › ")), "Queensland › Maranoa", "the menus read as the way there");
    await p.tap('[data-dmlens="tpp"]');
    await p.sees({ tab: "tpp", seat: "Maranoa", head: /two-party vote in Maranoa$/ }, "a tab drives the map and its figures");
    await p.tap("#dm-prev");
    await p.sees({ y: 2022, tab: "tpp", seat: "Maranoa", bar: "2022" }, "the election before keeps the seat and the tab");
    await p.tap("#dm-next");
    await p.sees({ y: 2025, seat: "Maranoa" }, "and the one after");
    await p.tap("#dm-stw .fd-trigger");
    await p.tap('#dm-stw .fd-pop .fd-opt[data-value=""]');
    await p.sees({ level: "aus", tab: "tpp", scroll: 0 }, "the state menu goes home");
    await p.tap("#dm-find");
    await p.page.waitForFunction(() => document.activeElement.id === "q", { polling: 60 });
    await p.page.keyboard.type("Dickson");
    await p.page.waitForFunction(() => /Dickson/.test((document.querySelector("#sugg [role=option]") || {}).textContent), { polling: 60 });
    await p.tap("#sugg [role=option]");
    await p.sees({ seat: "Dickson", scroll: 0 }, "the search finds a seat");
    await p.tap("#zback");
    await p.sees({ level: "aus", back: false }, "the way back goes where the reader came from: the country");
    await p.tap("#dm-stw .fd-trigger");
    await p.tap('#dm-stw .fd-pop .fd-opt[data-value="NSW"]');
    await p.sees({ level: "state", st: "NSW" }, "a state from its menu");
    await p.tapSeat("Farrer");
    await p.sees({ seat: "Farrer" }, "a state, then a seat in it");
    await p.tap("#zback");
    await p.sees({ level: "state", st: "NSW" }, "so the way back is the state first");
    await p.tap("#zback");
    await p.sees({ level: "aus", back: false }, "then the country");
    await p.page.evaluate(() => { __map.goState("NSW"); __map.goDiv(__map.M().byName.get("Farrer")); }); await p.rest();
    await p.page.evaluate(() => { for (let i = 0; i < 2; i++) document.querySelector("#zback").click(); });
    await p.sees({ level: "aus" }, "two presses at once are two steps, though the map is still flying from the first");
    // the figures cover the map, and a pill brings it back
    await p.page.evaluate(() => scrollBy({ top: 900, behavior: "instant" }));
    await p.sees({ up: true }, "read past the map");
    await p.tap("#dm-up");
    await p.sees({ up: false, scroll: 0 }, "↑ Map");
    await p.close();
  },
  async senate() {
    const p = await open("y=2025");
    await p.tap('[data-dmhouse="senate"]');
    await p.sees({ house: "senate", tab: "winner", level: "aus", url: /c=senate/ }, "the Senate");
    await p.rest();
    assert.equal((await p.dots()).filter((h) => h.block).length, 8, "eight states and territories, each with its senators");
    await p.tapDots((d) => d.find((h) => h.block && h.st === "NSW").block);
    await p.sees({ level: "state", st: "NSW", head: "The Coalition held five of New South Wales’s 12 seats" }, "a state's dots open the state");
    await p.rest();
    assert.equal((await p.dots()).filter((h) => h.box).length, 12, "its twelve senators, each a row to press");
    await p.tapDots((d) => d.find((h) => h.box).box);
    await p.sees({ sen: "sen", head: /, senator for New South Wales$/ }, "a senator pressed is named");
    await p.tap("#dm-prev");
    await p.sees({ y: 2022, house: "senate", st: "NSW" }, "the election before stays in the Senate and the state");
    await p.tap('[data-dmhouse="reps"]');
    await p.sees({ house: "reps", st: "NSW", head: /New South Wales’s 47 seats$/ }, "the House keeps the state and the election");
    await p.pick("qld24"); await p.ready(); await nap(300);
    assert.equal(await p.page.$eval("#dm-house", (e) => e.hidden), true, "Queensland has one house, so no switch");
    await p.close();
  },
  /* ---------- the state councils: every member's own card, and every dot within reach ---------- */
  async members() {
    const p = await open("y=sa26&c=senate");
    await p.sees({ y: "sa26", house: "senate", back: false }, "a council opened: there is nowhere to go back to");
    for (const y of ["nsw15", "nsw23", "sa26", "vic22", 2025, "vic26"]) {
      await p.pick(y); await p.sees({ y, house: "senate" }, `${y}`); await p.ready();
      const { n, odd } = await p.page.evaluate(() => {
        const sm = __map.SENM, odd = [];
        for (const d of sm.divs) {
          __map.selectSen({ level: "sen", st: d.st, i: d.i });
          const t = `${document.querySelector("#story").textContent} ${__map.tipFor({ kind: "sen", i: d.i })}`, hed = document.querySelector("#map-h").textContent;
          if (/undefined|NaN/.test(t) || !hed.startsWith(d.n.split(" ")[0]) || (sm.lc && /Senate|senator/.test(t))) odd.push(`${d.n}: ${hed}, ${t.slice(0, 160)}`);
        }
        return { n: sm.divs.length, odd };
      });
      assert.ok(n >= 22, `${y}: a full house`); assert.deepEqual(odd, [], `${y}: every member's card and label reads, and none calls a council the Senate`);
    }
    assert.match((await p.at()).head, /, member for [A-Z]/, "a Victorian member stands for a region");
    await p.tap("#zback"); await p.sees({ sen: "aus", back: false }, "the way back from a member is all of them");
    assert.deepEqual(await p.page.$$eval(".dm-rg h4", (hs) => hs.map((h) => h.nextElementSibling.children.length)), Array(8).fill(5), "Victoria's list: eight regions of five");
    const centres = () => p.page.evaluate(() => __map.dmHits.filter((h) => h.box).map((h) => [Math.round(h.x * 10) / 10, Math.round(h.y * 10) / 10]));
    await p.rest(); const before = await centres();
    await p.tapDots((d) => d[17].box); await p.sees({ sen: "sen", back: true }, "a dot pressed names its member"); await p.rest();
    assert.deepEqual(await centres(), before, "and the dots hold still");
    // nothing that stands on the map covers a dot, whichever way the phone is held
    for (const [w, h] of [[390, 844], [320, 568], [844, 390]]) {
      await p.page.setViewport({ width: w, height: h, isMobile: true, hasTouch: true }); await nap(700); await p.toMap();
      for (const y of ["vic22", "vic26", "nsw23", "sa26"]) {
        await p.pick(y); await p.sees({ y }, `${y}`); await p.ready(); await p.page.evaluate(() => __map.selectSen({ level: "aus" })); await p.rest();
        // (measured, as the key lets a press through: a dot under it could be pressed but not seen)
        const lost = await p.page.evaluate(() => {
          const c = document.querySelector("#cv").getBoundingClientRect(), over = ["#dm-key", "[data-dmas]", "#zoomer", ".dm-yr", "#dm-house", "#dm-find", "#dm-card"].flatMap((q) => { const e = document.querySelector(q), r = e && e.getBoundingClientRect(); return r && r.width && r.height ? [[q, r]] : []; });
          return __map.dmHits.flatMap((h) => { const x = c.left + h.x, y = c.top + h.y; return over.filter(([, r]) => Math.hypot(x - Math.max(r.left, Math.min(x, r.right)), y - Math.max(r.top, Math.min(y, r.bottom))) < h.r).map(([q]) => `${__map.SENM.divs[h.i].n} under ${q}`); });
        });
        assert.deepEqual(lost, [], `${w}×${h}, ${y}: nothing stands on a dot`);
      }
    }
    await p.close();
  },
  async drawn() {
    const p = await open("y=2025");
    const show = async (k, want, why) => { await p.tap("[data-dmas]"); await p.tap(`[data-dmshow="${k}"]`); await p.sees(want, why); await p.rest(); };
    await show("chamber", { view: "chamber" }, "the chamber"); await show("list", { view: "list" }, "the list");
    await show("balloons", { view: "map", draw: "balloons" }, "balloons"); await show("seats", { view: "map", draw: "seats" }, "seats");
    await p.close();
  },

  /* ---------- a census choice comes back after an election without it ---------- */
  async census() {
    const p = await open("y=2025&l=seifa&i=imm&mv=anc&an=lebanese");
    const first = await p.at();
    for (const y of [2004, "nsw23", 1998, 2025]) { await p.pick(y); await p.ready(); await nap(150); assert.doesNotMatch((await p.at()).head, /undefined|NaN|–%/, `${y}: a heading for whatever it shows instead`); }
    await p.sees({ head: first.head, url: first.url }, "Lebanese ancestry, by way of three elections that don't have it");
    await p.close();
  },

  /* ---------- what an election's card says of the seat since the last one ---------- */
  async words() {
    const p = await open("y=2019&s=Wentworth", { view: WIDE }), seat = async (y, n, head) => { await p.page.evaluate(async (y, n) => { await __map.setYear(y); __map.goDiv(__map.M().byName.get(n)); }, y, n); await p.sees({ y, seat: n, head }, `${y} ${n}, which knows about by-elections and new seats`); };
    await p.sees({ head: "Dave Sharma won Wentworth from the independent Kerryn Phelps" }, "2019 Wentworth, after its by-election of 2018");
    await seat(2025, "Aston", "Mary Doyle held Aston"); await seat("sa18", "Black", /\bnew seat of Black$/); await seat("now", "Farrer", /Farrer/);
    await p.close();
  },

  /* ---------- the page holds still as its data arrives ---------- */
  async still() {
    const PARTS = ["#dm-bar", ".dm-yr", "#dm-house", ".dm-as .t", "#stage", "#dm-card", "#dm-tabs", "#dm-tabs [role=tab]:nth-child(2)", "#dm-stw", "#map-h"];
    for (const view of [PHONE, WIDE, { width: 844, height: 390, isMobile: true, hasTouch: true }]) {
      const p = await open("", { view, up: false, slow: [] });
      await p.page.goto("about:blank"); p.hold(/\/map\/data\/(core|res|data)-/); await p.page.goto(base, { waitUntil: "domcontentloaded" }); await nap(1800);
      await p.toMap();
      const at = () => p.page.evaluate((PARTS) => PARTS.map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.top, r.width, q === "#dm-card" ? 0 : r.height]; }), PARTS);
      const before = await at(); p.release(); await p.ready(); await nap(900); const after = await at();
      PARTS.forEach((q, i) => assert.ok(before[i].every((v, k) => Math.abs(v - after[i][k]) <= 0.6), `${view.width}×${view.height}: ${q} stays where it was: ${before[i]} to ${after[i]}`));
      await p.close();
    }
  },

  /* ---------- the tab bar is solid over the figures that scroll beneath it, its faded ends and the join above it too ---------- */
  async bar() {
    // (join: only the bare band where it meets the bar above. A phone whose pixels aren't whole ones can open a hairline there)
    for (const [hash, view, join] of [["y=2025&l=fp", PHONE], ["y=2025", { width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 1.5 }, true]]) {
      const p = await open(hash, { view }), shots = [];
      for (let i = 0; i < 8; i++) {
        const clip = await p.page.evaluate((past, join) => {
          const t = document.querySelector("#dm-tabs"), bar = [t, t.parentElement].find((e) => getComputedStyle(e).position === "sticky"), card = document.querySelector("#dm-card");
          document.documentElement.style.scrollSnapType = "none";
          scrollTo({ top: card.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(bar).top) + past, behavior: "instant" });
          const r = bar.getBoundingClientRect(); return join ? { x: r.left, y: r.top + scrollY - 3, width: r.width, height: 6 } : { x: r.left, y: r.top + scrollY, width: r.width, height: r.height };
        }, 40 + i * 31, !!join);
        await nap(90); shots.push(await p.page.screenshot({ clip, captureBeyondViewport: false, encoding: "base64" }));
      }
      const off = await p.page.evaluate(async (shots) => {
        const px = await Promise.all(shots.map(async (s) => { const im = new Image(); im.src = "data:image/png;base64," + s; await im.decode(); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const g = c.getContext("2d"); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; }));
        return Math.max(...px.slice(1).map((d) => d.reduce((m, v, i) => Math.max(m, Math.abs(v - px[0][i])), 0)));
      }, shots);
      assert.ok(off <= 6, `#${hash}: nothing shows ${join ? "above" : "through"} the tab bar as the figures pass under it (${off} of 255)`);
      await p.close();
    }
  },

  /* ---------- a slow line, and a broken one ---------- */
  async slow() {
    const p = await open("", { slow: [[data(2022), 2500], [data(2019), 4000]] });
    await p.tap("#dm-prev"); await p.tap("#dm-prev");
    like(await p.at(), { y: 2025, bar: "2019", head: /^Labor won a majority: 94/ }, "two presses of ‹: the bar names the one on its way, and the map holds still");
    await p.ready(); await nap(300);
    await p.sees({ y: 2019, bar: "2019" }, "it lands on the second, not the first to arrive");
    await p.close();
    const q = await open("", { slow: [[data(2016), 1500]] });
    await q.pick(2016); await nap(150); await q.pick(2025); await nap(2200);
    await q.sees({ y: 2025, bar: "2025" }, "back to the election already up: the other is dropped");
    q.shut(data(2013)); await q.pick(2013); await nap(700);
    assert.equal(await q.page.$eval("#loading", (e) => e.hidden ? "" : e.textContent), "That election didn’t load. Try again.", "a line that fails says so");
    await q.sees({ y: 2025, bar: "2025" }, "and the page stays on what it has");
    q.shut(null); await q.pick(2013); await q.ready(); await nap(200);
    await q.sees({ y: 2013, bar: "2013" }, "trying again works");
    await q.close();
  },

  /* ---------- a turned phone keeps its place, and so does full screen ---------- */
  async turned() {
    const SIDE = { width: 844, height: 390, isMobile: true, hasTouch: true, isLandscape: true };
    const p = await open("y=2025");
    await p.page.setViewport(SIDE); await nap(900); await p.sees({ scroll: 0 }, "turned on its side at the map");
    await p.page.setViewport(PHONE); await nap(900); await p.sees({ scroll: 0 }, "and back");
    await p.page.evaluate(() => scrollBy({ top: 700, behavior: "instant" })); await nap(400); const read = await p.at();
    await p.page.setViewport(SIDE); await nap(900); const part = await p.page.evaluate(() => { const u = document.querySelector("#dm-tabs").getBoundingClientRect().bottom; return [...document.querySelector("#story").children].findIndex((e) => e.getBoundingClientRect().bottom > u + 8); });
    assert.ok(part >= 0, "turned in the figures, it is still in the figures");
    await p.page.setViewport(PHONE); await nap(900); assert.ok(Math.abs((await p.at()).scroll - read.scroll) <= 2, "and comes back to the same line");
    await p.toMap(); await p.tap("[data-dmas]"); await p.tap("[data-dmfs]"); await p.page.waitForFunction(() => __map.fs.on, { polling: 60 }); await nap(500); await p.rest();
    const fs1 = await p.page.evaluate(() => ({ on: __map.fs.on, y: Math.round(__map.T.y), rail: (() => { const r = document.querySelector("#fs .fs-rail"), a = r.getBoundingClientRect(), b = r.querySelector(".on").getBoundingClientRect(); return b.left >= a.left - 1 && b.right <= a.right + 1; })() }));
    assert.ok(fs1.on && fs1.rail, "full screen opens with its timeline at the election shown");
    await p.page.setViewport(SIDE); await nap(700); await p.page.setViewport(PHONE); await nap(1000);
    assert.ok(Math.abs((await p.page.evaluate(() => __map.T.y)) - fs1.y) <= 2, "and with the map framed as it is after a turn");
    await p.page.evaluate(() => __map.fs.exit()); await nap(1100); await p.sees({ scroll: 0 }, "closed, it is back at the map");
    await p.close();
  },

  /* ---------- the keyboard, on a wide screen ---------- */
  async keys() {
    const p = await open("y=2025", { view: WIDE }), key = async (k, wait = 400) => { await p.page.keyboard.press(k); await nap(wait); };
    await p.page.focus('#dm-tabs [aria-selected="true"]'); await key("ArrowRight"); await p.sees({ tab: "tpp" }, "→ along the tabs");
    await key("Home"); await p.sees({ tab: "winner" }, "Home");
    await p.page.focus('#dm-house [aria-checked="true"]'); await key("ArrowRight"); await p.sees({ house: "senate" }, "→ to the Senate"); await key("ArrowLeft"); await p.sees({ house: "reps" }, "← to the House");
    await p.page.focus("#dm-stw .fd-trigger"); await key("Enter", 250); await key("ArrowDown", 80); await key("ArrowDown", 80); await key("Enter");
    await p.sees({ level: "state" }, "a state from its menu");
    await p.page.evaluate(() => document.activeElement.blur()); await key("Escape"); await p.sees({ level: "aus" }, "Escape steps back");
    await key("ArrowLeft"); await p.sees({ y: 2022 }, "← is the election before");
    await key("/", 300); await p.page.keyboard.type("Fowler"); await nap(500); await key("Enter"); await p.sees({ seat: "Fowler" }, "/ searches");
    await p.close();
  },

  /* ---------- the opening screen: its switch moves the map, and its replay can be seen ---------- */
  async opening() {
    const p = await open("", { view: WIDE });
    await p.page.evaluate(() => scrollTo({ top: 0, behavior: "instant" })); await nap(300);
    const icon = await p.page.$eval("#replay .i1", (e) => { const r = e.getBoundingClientRect(); return r.width > 8 && r.height > 8 && getComputedStyle(e).display !== "none"; });
    assert.ok(icon, "the replay's icon is there to press");
    await p.page.click("#pv-whisker-mode"); await nap(300); await p.ready();
    await p.sees({ y: "now", url: /^#y=now/ }, "today, on the map as on the opening screen");
    assert.match(await p.page.$eval("#em-chapeau", (e) => e.textContent), /^[A-Z].* holds? \d+ of 150 House seats/, "and the count in the present tense");
    await p.page.click("#pv-whisker-mode"); await nap(300); await p.ready(); await p.sees({ y: 2025 }, "and back");
    await p.close();
  },
};

/* ---------- a phone's sea behind the page's bar ---------- */
CHECKS.sea = async () => {
  const p = await open("y=2025");
  const see = () => p.page.evaluate(() => { const q = (s) => document.querySelector(s), r = (s) => q(s).getBoundingClientRect(); return { on: document.documentElement.classList.contains("at-sea"), top: Math.round(r("#cv").top), nav: Math.round(r("#nav").bottom), view: Math.round(r("#view").top), ground: getComputedStyle(q(".twin")).backgroundColor, tint: q("meta[name=theme-color]").content, land: Math.min(...__map.M().geo.bb.map((b) => b[0][1])) * __map.T.k + __map.T.y }; });
  const clear = "rgba(0, 0, 0, 0)";
  await p.toMap(); await p.rest(); await nap(400);
  let v = await see();
  assert.ok(v.on && v.top <= 0 && v.view === v.nav, `the canvas starts behind the bar and its frame under it (${JSON.stringify(v)})`);
  assert.ok(v.ground === clear && v.tint === "#ecebf6", "the bar lets the sea through, and the status bar's strip is the sea's");
  assert.ok(v.top + v.land > v.nav + 40, "the country is still fitted clear of both bars");
  await p.page.evaluate(() => scrollBy({ top: document.querySelector("#dm-card").getBoundingClientRect().top, behavior: "instant" })); await nap(500);
  v = await see(); assert.ok(!v.on && v.ground !== clear && v.tint === "#fbf6f1", "the card's words never run behind the bar's");
  await p.page.setViewport(WIDE); await nap(700); await p.toMap(); await nap(400);
  v = await see(); assert.ok(!v.on && v.top > v.nav && v.ground !== clear, "a wide screen's bar keeps its own ground");
};

/* a few at a time: a browser full of maps draws each one late */
const want = process.argv.slice(2), queue = Object.entries(CHECKS).filter(([k]) => !want.length || want.includes(k)), failed = [];
const t0 = Date.now(), took = [];
await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length) { const [name, run] = queue.shift(), t = Date.now(); try { await run(); took.push(`${name} ${((Date.now() - t) / 1000).toFixed(0)}s`); } catch (e) { failed.push(`${name}: ${e.message}`); } }
}));
await browser.close(); server.close();
assert.deepEqual(failed, [], failed.join("\n\n"));
assert.deepEqual([...new Set(errors)], [], "no script errors on any page");
console.log(`PASS: the electoral map page, one panel for both houses at every election (${took.join(", ")}; ${((Date.now() - t0) / 1000).toFixed(0)}s)`);
process.exit(0);
