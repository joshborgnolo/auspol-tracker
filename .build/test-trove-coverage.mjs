import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "trove-coverage-"));
const textDir = path.join(fixture, ".matilda", "trove-harvest", "text");
fs.mkdirSync(textDir, { recursive: true });
fs.mkdirSync(path.join(fixture, "data"), { recursive: true });
fs.mkdirSync(path.join(fixture, ".build", "evidence"), { recursive: true });

const ids = Array.from({ length: 8 }, (_, index) => String(900000001 + index));
for (const id of ids) {
  const questions = {
    "900000001": "The federal government had a Keating approval rating of 47 per cent.",
    "900000002": "Hewson had a federal approval rating of 62 per cent.",
    "900000003": "Hewson had a leadership approval rating of 61 per cent.",
    "900000004": "The federal electorate voted 45 per cent Labor.",
    "900000005": "The federal government had an approval rating of 48 per cent.",
    "900000006": "This summer, 46 per cent of men and women expect to go on holidays.",
    "900000007": "Serena Morgan received 49 per cent of the vote for sports captain.",
    "900000008": "The federal poll gave Keating an approval rating of 25 per cent.",
  };
  fs.writeFileSync(path.join(textDir, `${id}.txt`), `<div class="zone"><p>The Gallup poll found: ${questions[id]}</p></div>`);
}
const indexRows = ids.map(id => `${id},1992-01-15,https://trove.nla.gov.au/newspaper/article/${id}`).join("\n");
fs.writeFileSync(path.join(fixture, "data", "trove-poll-articles.csv"), `id,date,title\n${indexRows}\n`);
fs.writeFileSync(path.join(fixture, "data", "trove-text.jsonl"), JSON.stringify({ id: "900000008", url: "https://trove.nla.gov.au/newspaper/article/900000008" }));
fs.writeFileSync(path.join(fixture, "data", "trove-mentions-monthly.csv"), `${ids.join(",")}\n`);

fs.writeFileSync(path.join(fixture, "data", "evidence.json"), JSON.stringify({
  sources: [
    { articleId: "900000002", url: "https://trove.nla.gov.au/newspaper/article/900000002" },
    { article_id: "900000003", url: "https://trove.nla.gov.au/newspaper/article/900000003" },
  ],
}));
fs.writeFileSync(path.join(fixture, ".build", "evidence", "candidates.json"), JSON.stringify([
  { id: "slashless-link", url: "https://trove.nla.gov.au/newspaper/article900000004" },
  { id: "numeric-property", troveId: "900000005" },
]));
fs.writeFileSync(path.join(fixture, ".build", "trove-coverage-review-1992.json"), JSON.stringify(
  ids.map(id => ({ id, url: `https://trove.nla.gov.au/newspaper/article/${id}`, status: "unresolved" }))
));

function audit(...args) {
  return execFileSync(process.execPath, [path.join(ROOT, ".build/imports", "audit-trove-coverage.mjs"), ...args], {
    cwd: ROOT,
    env: { ...process.env, TROVE_COVERAGE_ROOT: fixture },
    encoding: "utf8",
  });
}

try {
  const candidates = audit("--ids").trim().split("\n");
  assert.deepEqual(candidates, ["900000001", "900000007", "900000008"], "the index cannot mark its own candidates represented; substantive evidence can");
  const { summary } = JSON.parse(audit("--summary-only"));
  assert.deepEqual(summary, { texts: 8, representedSources: 4, unreviewed: 3, fromYear: null, toYear: null });
  const scoped = JSON.parse(audit("--from=1990", "--to=1995", "--summary-only"));
  assert.equal(scoped.summary.unreviewed, 3, "the publication-year map is honoured");
  assert.equal(JSON.parse(audit("--from=1993", "--summary-only")).summary.unreviewed, 0);
  assert.equal(audit("--from=1993", "--ids").trim(), "", "sources dated 1992 do not leak into a later period");

  const modern = audit("--from=1996", "--summary-only");
  assert.equal(JSON.parse(modern).summary.unreviewed, 0, "scope filtering does not create a later-era candidate");
  console.log("Trove coverage scanner: corpus indices excluded, canonical source links retained, ambiguous evidence reviewable");
} finally {
  fs.rmSync(fixture, { recursive: true, force: true });
}
