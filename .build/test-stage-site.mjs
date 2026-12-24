/* test-stage-site.mjs – the deploy's pruning (stage-site.mjs): what it drops,
   what it must keep, and the check that no page links to a dropped file.
   A small made-up site for the rules, then the real map pairs and a real link. */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { brokenLinks, listFiles, plan } from "./stage-site.mjs";

const ROOT = path.resolve(import.meta.dirname, ".."), CLI = path.join(import.meta.dirname, "stage-site.mjs");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stage-site-"));
const put = (f, body) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), body); };
try {
  put("index.html", `<a href="https://auspoltracker.com/data/historical-polls/newsbank/age/Linked_Age_1998.pdf#page=2">x</a> <a href="/data/early-gallup/With%20space.pdf">y</a> <a href="https://auspoltracker.com/downloads/APOP gallup articles/Linked_Gallup.pdf">z</a>`);
  put("downloads/APOP gallup articles/Linked_Gallup.pdf", "1");
  put("downloads/APOP gallup articles/Orphan_Gallup.pdf", "1");
  put("downloads/APOP gallup articles/Archived_Gallup.html", `<a href="Orphan_Gallup.pdf">a source packet's own asset must not vouch for it</a>`);
  put("polls/index.html", `{"src":"\\/data\\/Escaped_SMH.pdf","v":[${Array(20000).fill("0.123456789").join(",")}]}`);
  put("data/list.csv", "file\nNamed_by_csv.pdf\n");
  put("data/notes.txt", "Named_by_note.pdf");
  put("data/public-notes.txt", "Named_by_public_note.pdf");
  put("downloads/index.html", `<a href="../data/public-notes.txt">notes</a>`);
  put("data/historical-polls/newsbank/age/Linked_Age_1998.pdf", "1");
  put("data/historical-polls/newsbank/age/Linked_Age_1998.html", "text twin");
  put("data/historical-polls/newsbank/age/Linked_Age_1998.receipt.json", `{"pdf":"Only_a_receipt_names_me.pdf"}`);
  for (const f of ["Escaped_SMH", "Named_by_csv", "Named_by_note", "Named_by_public_note", "Only_a_receipt_names_me", "Orphan_SMH"]) put(`data/${f}.pdf`, "1");
  put("data/early-gallup/With space.pdf", "1");
  put("data/unnamed-series.json", "{}");
  put("map/data/geo-1996-lo.json", `{"handbook":true}`); put("map/data/geo-1996-hi.json", `{"handbook":true}`);
  put("map/data/geo-2025-lo.json", `{"a":1}`); put("map/data/geo-2025-hi.json", `{"a":1}`);
  put("map/data/geo-1998-lo.json", `{"handbook":true,"x":1}`); put("map/data/geo-1998-hi.json", `{"handbook":true,"x":2}`);

  const p = plan(dir), names = (rows) => rows.map((r) => r.f).sort();
  assert.deepEqual(names(p.unlinked), ["data/Named_by_note.pdf", "data/Only_a_receipt_names_me.pdf", "data/Orphan_SMH.pdf",
    "data/historical-polls/newsbank/age/Linked_Age_1998.html", "data/historical-polls/newsbank/age/Linked_Age_1998.receipt.json",
    "downloads/APOP gallup articles/Archived_Gallup.html", "downloads/APOP gallup articles/Orphan_Gallup.pdf"],
  "only evidence no page, script or published data file names is dropped, including unlinked packet pages");
  assert.ok(p.unlinked.some((r) => r.f === "downloads/APOP gallup articles/Orphan_Gallup.pdf"), "unlinked archived Gallup packets are pruned too");
  assert.ok(!p.unlinked.some((r) => r.f === "downloads/APOP gallup articles/Linked_Gallup.pdf"), "a linked Gallup PDF stays in the published set");
  assert.deepEqual(names(p.twins), ["map/data/geo-1996-hi.json"], "a hi outline goes only when it is the lo file's twin and the map aliases it");

  const before = listFiles(dir).length, run = (...a) => spawnSync(process.execPath, [CLI, dir, ...a], { encoding: "utf8" });
  assert.equal(run("--dry-run").status, 0); assert.equal(listFiles(dir).length, before, "a dry run deletes nothing");
  assert.equal(run().status, 0); assert.equal(listFiles(dir).length, before - 8);
  assert.notEqual(spawnSync(process.execPath, [CLI, ROOT], { encoding: "utf8" }).status, 0, "it refuses to prune the repo itself");

  /* a link to a file the repo holds and the stage lacks fails the deploy; one to a file nobody holds only warns */
  const real = execFileSync("git", ["ls-files", "data/historical-polls/newsbank"], { cwd: ROOT, encoding: "utf8" }).split("\n").find((f) => f.endsWith(".pdf"));
  put("mood/index.html", `<a href="/${real}">a</a><a href="/data/Never_held.pdf">b</a>`);
  assert.deepEqual(brokenLinks(dir, ROOT), { cut: [real], gone: ["data/Never_held.pdf"] });
  const torn = run(); assert.equal(torn.status, 1); assert.match(torn.stderr, /leaves out 1 files/);
} finally { fs.rmSync(dir, { recursive: true, force: true }); }

/* the map must go on aliasing exactly the frames whose hi file is dropped */
const app = fs.readFileSync(path.join(ROOT, "map/map.js"), "utf8");
assert.ok(/if \(\w+\.handbook\) \w+\.geoHi = \w+\.geo;/.test(app), "map.js draws a Handbook frame's lo outline at every zoom, so its hi file is never fetched");
const flow = fs.readFileSync(path.join(ROOT, ".github/workflows/pages-deploy.yml"), "utf8");
assert.ok(flow.indexOf("rsync -a") < flow.indexOf("stage-site.mjs pagesite") && flow.indexOf("stage-site.mjs pagesite") < flow.indexOf('test "$mb" -lt 900'), "pages-deploy prunes the stage before it weighs it");
console.log("PASS: stage-site – unlinked evidence and duplicate outlines stay out of the deploy, linked files stay in, a cut link fails it");
