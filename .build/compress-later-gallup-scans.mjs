#!/usr/bin/env node
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { GALLUP_DOWNLOAD_DIR } from "./early-gallup-table-sources.mjs";

const only = new Set(process.argv.filter((id) => id.startsWith("nla.obj-")));
for (const name of fs.readdirSync(GALLUP_DOWNLOAD_DIR).filter((name) => /^APOP-Gallup-nla\.obj-[^/]+\.pdf$/.test(name))) {
  const id = name.slice("APOP-Gallup-".length, -".pdf".length);
  if (only.size && !only.has(id)) continue;
  const pdf = path.join(GALLUP_DOWNLOAD_DIR, name);
  const before = execFileSync("pdfinfo", [pdf], { encoding: "utf8" });
  const pages = +before.match(/^Pages:\s*(\d+)/m)[1], tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gallup-compress-"));
  try {
    execFileSync("pdftoppm", ["-scale-to", "1200", "-jpeg", "-jpegopt", "quality=75", pdf, path.join(tmp, "page")], { stdio: "ignore" });
    const images = fs.readdirSync(tmp).filter((file) => file.endsWith(".jpg")).sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0])).map((file) => path.join(tmp, file));
    assert.equal(images.length, pages, `${id}: render page count`);
    const compressed = path.join(tmp, "compressed.pdf");
    execFileSync("img2pdf", ["-o", compressed, ...images]);
    assert.equal(fs.statSync(compressed).size > 20, true);
    assert.equal(fs.readFileSync(compressed).subarray(0, 5).toString(), "%PDF-", `${id}: compressed PDF signature`);
    assert.equal(+execFileSync("pdfinfo", [compressed], { encoding: "utf8" }).match(/^Pages:\s*(\d+)/m)[1], pages, `${id}: compressed page count preserved`);
    fs.copyFileSync(compressed, pdf);
    console.log(`${id}: ${fs.statSync(pdf).size} bytes`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
