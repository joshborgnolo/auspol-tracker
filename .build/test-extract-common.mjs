import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchBuffer, pdfToText, TRACKER_UA } from "./extract-common.mjs";

let seen;
globalThis.fetch = async (url, options) => {
  seen = { url, ...options };
  return { ok: true, url: "https://example.test/resolved.pdf", arrayBuffer: async () => new Uint8Array([0, 1, 2, 3]) };
};
const direct = await fetchBuffer("https://example.test/report");
assert.equal(direct.finalUrl, "https://example.test/resolved.pdf");
assert.deepEqual(direct.buf, Buffer.from([0, 1, 2, 3]));
assert.equal(seen.headers["user-agent"], TRACKER_UA);
assert.equal(seen.redirect, "follow");

let attempts = 0;
globalThis.fetch = async () => {
  attempts++;
  if (attempts === 1) return { ok: false, status: 503 };
  return { ok: true, url: "https://example.test/second", arrayBuffer: async () => new Uint8Array([4]) };
};
assert.equal((await fetchBuffer("https://example.test/retry")).finalUrl, "https://example.test/second");
assert.equal(attempts, 2, "a transient failure retries once");

attempts = 0;
globalThis.fetch = async () => {
  attempts++;
  return { ok: false, status: 503 };
};
await assert.rejects(fetchBuffer("https://example.test/exhausted", { tries: 2 }), /fetch failed/);
assert.equal(attempts, 2, "retry exhaustion stops at the requested count");

const tmp = mkdtempSync(join(tmpdir(), "extract-common-"));
try {
  const stub = join(tmp, "pdftotext");
  writeFileSync(stub, "#!/bin/sh\necho 'fixture -layout text'\n");
  chmodSync(stub, 0o755);
  process.env.PATH = `${tmp}:${process.env.PATH}`;
  assert.equal(pdfToText(Buffer.from("%PDF-fixture"), "wave", "house"), "fixture -layout text\n");
  console.log("PASS: shared binary fetch, retry and PDF-text helpers");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
