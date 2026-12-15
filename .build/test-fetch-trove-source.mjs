import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fetchTroveSource } from "./fetch-trove-source.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trove-source-cache-"));
const id = "123456789";
process.env.TROVE_OFFLINE = "1";
process.env.TROVE_CACHE_DIR = tmp;
const html = `<html><body><div class='zone'><p>Verified OCR words and figures 51.9 41.9.</p></div></body></html>`;
fs.writeFileSync(path.join(tmp, `${id}.txt`), html);
const out = await fetchTroveSource(id, path.join(tmp, "report"));
assert.equal(fs.readFileSync(out.html, "utf8"), html);
assert.equal(out.pdfKind, "trove-text-rendition");
assert.equal(fs.readFileSync(out.pdf).subarray(0, 5).toString(), "%PDF-");

await assert.rejects(fetchTroveSource("987654321", path.join(tmp, "missing")), /no cached OCR/);
const wallId = "111111111";
fs.writeFileSync(path.join(tmp, `${wallId}.txt`), "<html><title>Making sure you're not a bot</title></html>");
await assert.rejects(fetchTroveSource(wallId, path.join(tmp, "wall")), /OCR rendition is not its HTML document/);

fs.rmSync(tmp, { recursive: true, force: true });
delete process.env.TROVE_OFFLINE;
delete process.env.TROVE_CACHE_DIR;
console.log("Trove source cache and wall validation ok");
