import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { applyNewspoll2013PrimaryLinks, PRIMARY_LINKS, COMMENTARY, UNRESOLVED_ORIGINALS } from "./imports/backfill-newspoll-2013-primary-links.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("30 original Australian links are restored without changing other wave metadata", () => {
  const before = JSON.parse(execFileSync("git", ["show", "HEAD:data/polls.json"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
  const inputData = structuredClone(before);
  for (const row of inputData.cyclePolls["2013"]) {
    if (PRIMARY_LINKS.has(row.date)) row.url = null;
  }
  const result = applyNewspoll2013PrimaryLinks({ inputData });
  assert.equal(result.primaryLinks, 60);
  assert.equal(result.changes.length, 30);
  assert(result.changes.every((c) => c.field === "url" && c.after === PRIMARY_LINKS.get(c.end)));
  assert.deepEqual(result.unresolved, ["2012-03-25", "2012-04-15", "2012-06-24", "2012-07-08", "2012-09-02"]);

  const oldRows = new Map(before.cyclePolls["2013"].filter((r) => r.firm === "Newspoll").map((r) => [r.date, r]));
  const rows = result.rows;
  for (const row of rows) {
    const old = oldRows.get(row.date);
    assert(old);
    if (PRIMARY_LINKS.has(row.date)) assert.equal(row.url, PRIMARY_LINKS.get(row.date));
    else assert.equal(row.url, old.url);
    if (row.url) {
      const host = new URL(row.url).hostname;
      assert(/(^|\.)theaustralian\.com\.au$/.test(host) || /(^|\.)news\.com\.au$/.test(host));
      assert(!host.endsWith("pollbludger.net"));
    }
    for (const key of ["firm", "date", "dateStart", "published", "sample", "sampleEff", "alp", "lnp", "grn", "onp", "oth", "tpp_alp", "tpp_lnp"]) {
      assert.deepEqual(row[key], old[key], `${row.date}: ${key} must not be changed by the link recovery`);
    }
    if (old.releaseUrl) assert.equal(row.releaseUrl, old.releaseUrl);
  }
  for (const date of UNRESOLVED_ORIGINALS) {
    const row = rows.find((r) => r.date === date);
    assert(row && row.url === null, `${date}: do not present secondary coverage as the primary article`);
  }
  for (const source of COMMENTARY) {
    assert(new URL(source.url).hostname.endsWith("theaustralian.com.au"));
    assert(!PRIMARY_LINKS.has(source.end));
  }
  assert.equal(applyNewspoll2013PrimaryLinks({ inputData: { cyclePolls: { "2013": result.rows } } }).changes.length, 0, "re-run the result in-memory is a no-op");
  console.log("PASS: 30 newly recovered primary URLs, 60/69 now present; distinct commentary and unresolved witnesses");
});
