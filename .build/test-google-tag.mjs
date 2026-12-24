import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { ensureGoogleTag } from "./google-tag.mjs";

const start = '<head>\n<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-PLSZ43VD"></script>';
const example = ensureGoogleTag("<!doctype html><html><head>\n<meta charset=\"utf-8\"></head></html>");
assert.ok(example.includes(start), "the helper puts the container immediately after <head>");
assert.equal(ensureGoogleTag(example), example, "a second build cannot duplicate the container");
// These are immutable source-evidence documents, not deployed app pages.
// Do not inject tracking into historical OCR citations.
const files = execFileSync("git", ["ls-files", "*.html"], { encoding: "utf8" }).trim().split("\n")
  .filter((f) => !f.startsWith(".build/") && !f.startsWith("data/early-gallup/") && !f.startsWith("data/historical-polls/") && !f.startsWith("downloads/APOP gallup articles/"));
for (const file of files) {
  const html = fs.readFileSync(file, "utf8");
  const scripts = html.split("gtm.js?id=GTM-PLSZ43VD").length - 1;
  const inits = html.split("gtag('js', new Date())").length - 1;
  assert.equal(scripts, 1, `${file}: one Google container script`);
  assert.equal(inits, 1, `${file}: one dataLayer initialisation`);
  assert.ok(html.includes(start), `${file}: the container follows <head> immediately`);
}
console.log(`test-google-tag: ok (${files.length} deployed HTML documents, one container each)`);
