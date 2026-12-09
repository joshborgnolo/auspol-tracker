/* render-favicon.mjs – rasterise the masthead glyph for Google Search and the
   origin-level /favicon.ico Safari requests for directly opened PDFs.

   HTML pages link the PNG (which Google can crawl) and the live SVG (which a
   browser prefers). A PDF has no HTML head in which to declare either, so its
   tab needs the ICO at the fixed origin fallback address. All are drawn from
   assets/favicon.svg: no second glyph to drift.

   The PNG has a stable URL and is 192px, larger than Google's recommended
   48px and suitable as a home-screen icon. The ICO holds 16, 32 and 48px
   PNG-form images, covering ordinary and retina tab-strip sizes.

   Chrome and puppeteer-core are needed only when the glyph changed. The
   committed stamp gates that work; refresh_site() calls this renderer after
   every data build, and build.mjs also calls it best-effort when stale.

     node .build/newtracker/build.mjs           # writes assets/favicon.svg
     node .build/newtracker/render-favicon.mjs  # writes PNG + ICO + stamp
     node .build/newtracker/build.mjs           # links them

   Override the browser with CHROME=/path/to/chrome. */

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { squareGlyph } from "./sun-glyph.mjs";
import { icoFromPngs } from "./favicon-ico.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const SRC = path.join(ROOT, "assets", "favicon.svg");
const OUT = path.join(ROOT, "assets", "favicon-192.png");
const ICO = path.join(ROOT, "favicon.ico");
const STAMP = path.join(ROOT, "assets", "favicon-192.json");
const SIZE = 192, ICO_SIZES = [16, 32, 48];
const die = (msg) => { console.error("render-favicon: " + msg); process.exit(1); };

if (!fs.existsSync(SRC)) die("no assets/favicon.svg – run build.mjs first.");
const svg = fs.readFileSync(SRC, "utf8");
const svgSha = createHash("sha256").update(svg).digest("hex");

/* Hash the file bytes, not in-memory SVG: writeAtomic's final newline counts.
   A missing ICO also redraws, so upgrading an older checkout fills the
   direct-PDF fallback without artificial data churn. */
const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return null; } };
const drawn = readJson(STAMP);
if (drawn && drawn.svgSha256 === svgSha && fs.existsSync(OUT) && fs.existsSync(ICO)) {
  console.log("favicon current (glyph unchanged) – nothing to do");
  process.exit(0);
}

const require_ = createRequire(path.join(ROOT, "package.json"));
let puppeteer;
try { puppeteer = require_("puppeteer-core"); }
catch { die("puppeteer-core is not installed (npm install)."); }
const CHROME = process.env.CHROME
  || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
if (!fs.existsSync(CHROME)) die("no Chrome at " + CHROME + "\n  (set CHROME=/path/to/chrome).");

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--force-color-profile=srgb"],
});
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("  [page] " + e.message));
  const draw = async (size) => {
    await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
    await page.setContent(
      `<!doctype html><meta charset="utf-8">`
      + `<style>html,body{margin:0;padding:0}`
      + `svg{display:block;width:${size}px;height:${size}px}</style>`
      + squareGlyph(svg),
      { waitUntil: "load" });
    return page.screenshot({ type: "png" });
  };
  const buf = await draw(SIZE), images = [];
  for (const size of ICO_SIZES) images.push({ size, png: await draw(size) });
  fs.writeFileSync(OUT, buf);
  fs.writeFileSync(ICO, icoFromPngs(images));
  fs.writeFileSync(STAMP, JSON.stringify({
    svgSha256: svgSha,
    drawnISO: new Date().toISOString().slice(0, 10),
  }) + "\n");
  console.log(`drew assets/favicon-192.png · ${SIZE}x${SIZE} · `
    + (buf.length / 1024).toFixed(1) + " KB · stamped assets/favicon-192.json");
  console.log(`drew favicon.ico · ${ICO_SIZES.map((n) => n + "x" + n).join(" + ")}`);
} finally {
  await browser.close();
}
