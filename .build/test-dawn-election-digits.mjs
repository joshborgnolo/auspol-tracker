#!/usr/bin/env node
/* The election graphics' year: every part of a digit that shows beside the faces in the light drawing also shows
   in the pale one, which small screens take in the dark theme. 2022's right-hand foot was missing until Jan 2027. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ASSETS = path.resolve(fileURLToPath(new URL("../assets", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the election-digits check");
const years = fs.readdirSync(ASSETS).map((f) => /^election-(\d\d)\.svg$/.exec(f)?.[1]).filter(Boolean);
const read = (y, kind) => fs.readFileSync(path.join(ASSETS, `election-${y}${kind}.svg`), "utf8");
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
try {
  const page = await browser.newPage(), bad = [];
  let pieces = 0;
  for (const y of years) {
    const got = await page.evaluate(({ light, pale, year, one }) => {
      const W = 544, H = 479, K = W / 2156;   // the small screens' crop of the light drawing, which the pale one is drawn to
      const draw = (svg, box, at = [0, 0, W, H]) => {
        const c = document.createElement("canvas"); c.width = W; c.height = H;
        const g = c.getContext("2d"), [vx, vy, vw, vh] = box || svg.match(/viewBox="([^"]*)"/)[1].split(" ").map(Number);
        g.setTransform(at[2] / vw, 0, 0, at[3] / vh, at[0] - vx * at[2] / vw, at[1] - vy * at[3] / vh);
        g.fill(new Path2D(svg.match(/ d="([^"]*)"/)[1]), "evenodd");
        const d = g.getImageData(0, 0, W, H).data;
        return Array.from({ length: W * H }, (_, i) => d[i * 4 + 3] > 127);
      };
      const [x0, x1] = one === 0 ? [160, 2276] : one === 1 ? [124, 2235] : [124, 2276];
      const ink = draw(light, [122, 512, 2156, 1896]), lit = draw(pale), digit = draw(year, null, [(x0 - 122) * K, 2 * K, (x1 - x0) * K, 1296 * K]);
      const beside = (p) => [p % W ? p - 1 : -1, p % W < W - 1 ? p + 1 : -1, p - W, p + W].filter((q) => q >= 0 && q < W * H);
      const rim = new Set();
      digit.forEach((v, p) => { if (v && (beside(p).length < 4 || beside(p).some((q) => !digit[q]))) for (const q of [p, ...beside(p)]) rim.add(q); });
      const seen = new Uint8Array(W * H), out = [];
      for (let s = 0; s < W * H; s++) if (ink[s] && !seen[s]) {
        const part = [s]; seen[s] = 1;
        for (let i = 0; i < part.length; i++) for (const q of beside(part[i])) if (ink[q] && !seen[q]) { seen[q] = 1; part.push(q); }
        /* a piece of a digit lies in its shape and shares its outline; a shadow on a face does not */
        const edge = part.filter((p) => beside(p).length < 4 || beside(p).some((q) => !ink[q]));
        if (part.length < 200 || part.filter((p) => digit[p]).length < part.length * 0.93 || edge.filter((p) => rim.has(p)).length < edge.length * 0.4) continue;
        out.push({ x: Math.min(...part.map((p) => p % W)), y: Math.floor(part[0] / W), shown: part.filter((p) => lit[p]).length / part.length });
      }
      return out;
    }, { light: read(y, ""), pale: read(y, "-pale"), year: read(y, "-year"), one: y.indexOf("1") });
    assert.ok(got.length >= 2, `${y}: both digits found in the light drawing`);
    pieces += got.length;
    for (const g of got) if (g.shown < 0.93) bad.push(`${y}: the piece of the year at ${g.x},${g.y} shows ${Math.round(g.shown * 100)}% in the pale drawing`);
  }
  assert.deepEqual(bad, [], "every visible part of every year is in the pale drawing");
  console.log(`PASS: ${pieces} pieces of ${years.length} years all show in the pale drawings`);
} finally { await browser.close(); }
