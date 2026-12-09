import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = fs.readFileSync(path.join(ROOT, ".build", "dawn", "template-downloads.html"), "utf8");
const marker = source.indexOf("/* ---------- the downloads ---------- */");
const start = source.indexOf("(function () {", marker);
const last = "window.__downloads = { FILES: FILES, JOBS: JOBS, zip: zip };\n})();";
const end = source.indexOf(last, start);
assert.ok(marker >= 0 && start >= 0 && end >= 0, "the downloads client is present");
const context = {
  window: {},
  document: { getElementById: () => ({ textContent: "" }), addEventListener: () => {} },
  fetch: async (url) => {
    if (url.endsWith(".json")) {
      const name = url.slice("/data/".length);
      return { ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(ROOT, "data", name), "utf8")) };
    }
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(0) };
  },
  Blob, TextEncoder, Uint8Array, DataView, ArrayBuffer, URL, setTimeout,
};
vm.runInNewContext(source.slice(start, end + last.length), context, { filename: "template-downloads.html" });
const { FILES, JOBS } = context.window.__downloads;

function csvRows(text) {
  const records = [];
  let record = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (c === "," && !quoted) {
      record.push(field); field = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      record.push(field); field = "";
      if (record.length > 1 || record[0]) records.push(record);
      record = [];
    } else field += c;
  }
  const head = records.shift();
  return records.map((values) => Object.fromEntries(head.map((key, i) => [key, values[i] ?? ""])));
}

const expectedNames = {
  vote: "auspol_voting_intention.csv",
  altTpp: "auspol_labor_v_one_nation.csv",
  direction: "auspol_national_direction.csv",
  leadership: "auspol_leadership.csv",
  economy: "auspol_economy.csv",
};
for (const [key, name] of Object.entries(expectedNames)) assert.equal(FILES[key].name, name, `${key} uses its underscore filename`);
const displayed = [...source.matchAll(/<div class="fl">([^<]+)<\/div>/g)].map((m) => m[1]);
assert.ok(displayed.length >= 20, "every download has a displayed filename");
for (const name of displayed) assert.ok(!name.includes("-"), `displayed filename uses underscores: ${name}`);
for (const m of source.matchAll(/<div class="fl">([^<]+)<\/div><\/div><a\b[^>]*\bdownload="([^"]+)"/g))
  assert.equal(m[2], m[1], `direct download keeps its displayed filename: ${m[1]}`);

const rows = csvRows(await FILES.vote.build());
const current = rows.find((r) => r.series === "this term" && r.house === "YouGov");
assert.ok(current, "the CSV has a current YouGov poll");
assert.equal(current.survey_mode, "Online", "current poll exports its survey mode");
assert.equal(current.sampling_method, "Quota sample from an online panel", "current poll exports its sampling method");
assert.ok(current.weighting.startsWith("Rim weighting"), "current poll exports its weighting");
assert.ok(current.method_url.includes("APC_Methodology"), "current poll exports its methodology URL");
const currentMrp = rows.find((r) => r.series === "this term" && r.house === "YouGov (MRP)");
assert.ok(currentMrp && currentMrp.survey_mode === "Online", "MRP rows use their house's method, as on the polls page");
const redbridge = rows.find((r) => r.series === "this term" && r.house === "Redbridge");
assert.ok(!redbridge || redbridge.survey_mode === "Online", "the historical Redbridge spelling finds the same house method");

const final2025 = rows.find((r) => r.series === "past cycle" && r.cycle === "2025" && r.house === "DemosAU" && r.end === "2025-04-30");
assert.ok(final2025, "the 2025 DemosAU final poll is present");
assert.equal(final2025.survey_mode, "Online", "2025 final poll exports its exact-wave mode");
assert.equal(final2025.survey_mode_basis, "stated", "2025 final poll keeps the mode's stated basis");
assert.equal(final2025.weighting_basis, "era", "2025 final poll keeps weighting's separate era basis");
assert.ok(final2025.method_url.includes("DemosAU-Report-Final-Poll"), "2025 final poll exports its method source");
const history2025 = rows.find((r) => r.series === "history" && r.house === "DemosAU" && r.end === "2025-04-30");
assert.ok(history2025 && history2025.survey_mode === "Online", "the overlapping history series gets the same final-poll method");
const final1946 = rows.find((r) => r.series === "past cycle" && r.cycle === "1946" && r.end === "1946-09-27");
assert.ok(final1946, "Morgan's 1946 final poll is present");
assert.equal(final1946.survey_mode, "Face-to-face", "1946 final poll exports its interview mode");
assert.equal(final1946.sampling_method, "Quota sample", "1946 final poll exports its sampling method");
assert.equal(final1946.sampling_method_basis, "era", "1946 sampling remains explicitly era-level evidence");
const ordinary1946 = rows.find((r) => r.series === "past cycle" && r.cycle === "1946" && r.end === "1946-07-15");
assert.ok(ordinary1946, "an earlier 1946 poll is present");
assert.equal(ordinary1946.survey_mode, "", "final-poll methods do not spread to the whole cycle");
assert.equal(ordinary1946.sampling_method, "", "non-final polling has no invented sampling method");

const methods = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "final-poll-methods.json"), "utf8")).polls;
const canon = { Morgan: "Roy Morgan", "Newspoll-YouGov": "Newspoll", "Resolve Strategic": "Resolve", "Freshwater Strategy": "Freshwater", "RedBridge/Accent": "RedBridge", "Spectre Strategy": "Spectre" };
for (const method of methods) {
  const house = canon[method.firm] || method.firm;
  assert.ok(rows.some((r) => r.series === "past cycle" && r.cycle === String(method.year) && (canon[r.house] || r.house) === house && r.method_url === method.methodUrl),
    `method store row lands in the CSV: ${method.year} ${method.firm}`);
}

const archive = await JOBS["zip-archives"]();
assert.equal(archive.name, "auspol_archives.zip", "the archive zip uses underscores");
const zipBytes = Buffer.from(await archive.blob.arrayBuffer()).toString("latin1");
assert.ok(zipBytes.includes("roymorgan_primary_weekly_2013_2022.csv"), "archive zip entries use underscores");
assert.ok(!/[a-z0-9]+-[a-z0-9_-]+\.(csv|jsonl)/i.test(zipBytes), "no dashed filenames survive inside the archive zip");
assert.ok(source.includes('name: "auspol_poll_data.zip"'), "the poll-data zip uses underscores");
console.log(`ok ${rows.length} voting-intention rows; ${methods.length} final-poll methods; ${displayed.length} displayed filenames`);
