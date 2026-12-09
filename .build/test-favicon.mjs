#!/usr/bin/env node
/* The HTML pages declare assets/favicon.svg, but a directly opened PDF cannot.
   Safari asks the origin for /favicon.ico there, so that file must carry the
   same Dawn glyph and travel with every data refresh. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { icoFromPngs } from "./newtracker/favicon-ico.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p));
const ico = read("favicon.ico");
assert.equal(ico.readUInt16LE(0), 0, "ICO reserved word");
assert.equal(ico.readUInt16LE(2), 1, "ICO image type");
assert.equal(ico.readUInt16LE(4), 3, "16px, 32px and 48px tab images");
const sizes = [16, 32, 48], images = [];
let next = 6 + 16 * sizes.length;
for (let i = 0; i < sizes.length; i++) {
  const at = 6 + 16 * i, size = sizes[i];
  assert.equal(ico[at], size, `entry ${i}: width`);
  assert.equal(ico[at + 1], size, `entry ${i}: height`);
  assert.equal(ico.readUInt16LE(at + 4), 1, `entry ${i}: colour planes`);
  assert.equal(ico.readUInt16LE(at + 6), 32, `entry ${i}: bit depth`);
  const n = ico.readUInt32LE(at + 8), offset = ico.readUInt32LE(at + 12);
  assert.equal(offset, next, `entry ${i}: contiguous PNG payload`);
  const png = ico.subarray(offset, offset + n);
  assert.equal(png.length, n, `entry ${i}: complete payload`);
  assert.equal(png.subarray(1, 4).toString(), "PNG", `entry ${i}: PNG signature`);
  assert.equal(png.readUInt32BE(16), size, `entry ${i}: PNG width`);
  assert.equal(png.readUInt32BE(20), size, `entry ${i}: PNG height`);
  images.push({ size, png });
  next += n;
}
assert.equal(next, ico.length, "no trailing bytes");
assert.ok(icoFromPngs(images).equals(ico), "the renderer reproduces the committed ICO byte for byte");

const svg = read("assets/favicon.svg"), stamp = JSON.parse(read("assets/favicon-192.json"));
assert.equal(stamp.svgSha256, crypto.createHash("sha256").update(svg).digest("hex"), "the rasters and stamp name today's Dawn glyph");
assert.ok(read("index.html").includes('<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">'), "the Dawn pages declare the Safari fallback");
const files = read(".build/git-push-main.sh").toString().match(/SITE_FILES=\(([\s\S]*?)\)/)[1];
assert.ok(/(^|\s)favicon\.ico(\s|$)/.test(files), "every data refresh carries favicon.ico");
console.log("PASS: favicon – current Dawn SVG, PNG and three-size ICO; direct-PDF fallback declared and committed by refreshes");
