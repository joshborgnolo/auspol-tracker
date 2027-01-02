import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tmp = mkdtempSync(join(tmpdir(), "foxhedgehog-cache-"));
try {
  mkdirSync(join(tmp, "bin"));
  const stub = join(tmp, "bin/pdftotext");
  writeFileSync(stub, "#!/bin/bash\nprintf 'cached report text\\n'\n");
  chmodSync(stub, 0o755);
  process.env.PATH = `${join(tmp, "bin")}:${process.env.PATH}`;
  process.env.FH_LIB = "1";
  process.env.FH_SRC_DIR = tmp;
  const { loadWave } = await import("./extract-foxhedgehog.mjs");

  let calls = 0;
  globalThis.fetch = async (url) => {
    calls++;
    return { ok: true, url: url === "https://example.test/report" ? "https://drive.google.test/file/d/resolved/view?usp=sharing" : url,
      arrayBuffer: async () => Buffer.from("%PDF-offline-fixture") };
  };

  const links = { report: "https://example.test/report", method: null, combined: true };
  const fresh = await loadWave("fresh", links, []);
  assert.equal(calls, 1, "the initial PDF request also supplies the canonical method URL");
  assert.equal(fresh.methodUrl, "https://drive.google.test/file/d/resolved/view");
  const record = JSON.parse(readFileSync(join(tmp, "fresh.json"), "utf8"));
  assert.equal(record.resolvedReportUrl, fresh.methodUrl);

  calls = 0;
  const cached = await loadWave("fresh", links, []);
  assert.equal(calls, 0, "a cached report with its resolved URL needs no network request");
  assert.equal(cached.methodUrl, fresh.methodUrl);

  calls = 0;
  writeFileSync(join(tmp, "legacy-report.txt"), "cached legacy text\n");
  writeFileSync(join(tmp, "legacy.json"), JSON.stringify({ report: links.report, method: null, combined: true }));
  const migrated = await loadWave("legacy", links, []);
  assert.equal(calls, 1, "a legacy cache gets one migration request");
  assert.equal(migrated.methodUrl, fresh.methodUrl);
  assert.equal(JSON.parse(readFileSync(join(tmp, "legacy.json"), "utf8")).resolvedReportUrl, fresh.methodUrl);
  calls = 0;
  await loadWave("legacy", links, []);
  assert.equal(calls, 0, "the migrated cache is subsequently offline");

  globalThis.fetch = async (url) => {
    calls++;
    const page = url === "https://tiny.test/report";
    return { ok: true, url: page ? "https://drive.google.com/file/d/document-id/view?usp=sharing" : url,
      arrayBuffer: async () => Buffer.from(page ? "<html>drive landing page" : "%PDF-offline-fixture") };
  };
  const drive = await loadWave("drive", { ...links, report: "https://tiny.test/report" }, []);
  assert.equal(calls, 2, "the Drive landing page and its PDF each need one fetch");
  assert.equal(drive.methodUrl, "https://drive.google.com/file/d/document-id/view", "the download URL must not replace the document URL");

  calls = 0;
  globalThis.fetch = async (url) => {
    calls++;
    return { ok: true, url,
      arrayBuffer: async () => Buffer.from(url.includes("confirm=") ? "%PDF-offline-fixture" : '<a href="/uc?export=download&confirm=yes">') };
  };
  const nonDrive = await loadWave("non-drive", { ...links, report: "https://tiny.test/interstitial" }, []);
  assert.equal(calls, 2, "the existing landing response must not be fetched again before confirmation");
  assert.equal(nonDrive.methodUrl, "https://tiny.test/interstitial");

  calls = 0;
  writeFileSync(join(tmp, "separate-report.txt"), "cached separate text\n");
  writeFileSync(join(tmp, "separate-method.txt"), "cached methodology text\n");
  writeFileSync(join(tmp, "separate.json"), JSON.stringify({ report: links.report, method: "https://example.test/method", combined: false }));
  const separate = await loadWave("separate", { ...links, method: "https://example.test/method", combined: false }, []);
  assert.equal(calls, 0);
  assert.equal(separate.methodUrl, "https://example.test/method", "explicit methodology links are untouched");

  console.log("PASS: Fox & Hedgehog combined-report resolution is cached without duplicate fetches");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
