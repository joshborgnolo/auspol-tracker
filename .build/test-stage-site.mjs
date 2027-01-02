/* test-stage-site.mjs – the deploy's pruning (stage-site.mjs): what it adds, what it
   drops, what it must keep, and the check that no page links to a dropped file.
   A small made-up site for the rules, then the real map pairs and real scans. */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { SHIPS, SCANS_INVENTORY, addPublicArticles, brokenLinks, listFiles, plan, pointAtScans } from "./stage-site.mjs";
import { articleFiles, blobId, parseList, publicArticles, SCAN, SCANS } from "./poll-articles.mjs";

const ROOT = path.resolve(import.meta.dirname, ".."), CLI = path.join(import.meta.dirname, "stage-site.mjs");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stage-site-")), small = fs.mkdtempSync(path.join(os.tmpdir(), "stage-source-"));
const at = (root) => (f, body) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), body); };
const put = at(dir), src = at(small);
try {
  const shown = [...publicArticles()][0], shut = [...articleFiles().keys()].find((n) => SCAN.test(n) && !publicArticles().has(n));
  put("index.html", `<a href="https://auspoltracker.com/data/historical-polls/receipts/Linked_1998.html#top">x</a> <a href="https://auspoltracker.com/poll-articles/${shown}">y</a>`);
  put("polls/index.html", `{"src":"\\/data\\/historical-polls\\/web\\/Escaped.html","v":[${Array(20000).fill("0.123456789").join(",")}]}`);
  put("data/list.csv", "file\nNamed_by_csv.txt\n");
  put("data/notes.txt", "Named_by_note.txt");
  put("data/public-notes.txt", "Named_by_public_note.txt");
  put("downloads/index.html", `<a href="../data/public-notes.txt">notes</a>`);
  put("data/historical-polls/receipts/Linked_1998.html", `<a href="Only_a_receipt_names_me.txt">a receipt can't vouch for another</a>`);
  put("data/historical-polls/web/Escaped.html", "1");
  for (const f of ["Named_by_csv", "Named_by_note", "Named_by_public_note", "Only_a_receipt_names_me", "Orphan"]) put(`data/historical-polls/receipts/${f}.txt`, "1");
  put("assets/card.png", "1"); put("data/acnielsen/ACNielsenPoll2007.pdf", "1");
  put("data/Polls_SMH_1999-01-01_page-1.pdf", "1"); put("downloads/New gallup articles/scan.png2", "1"); put("downloads/New gallup articles/scan.pdf", "1");
  put("data/unnamed-series.json", "{}");
  put("map/data/geo-1996-lo.json", `{"handbook":true}`); put("map/data/geo-1996-hi.json", `{"handbook":true}`);
  put("map/data/geo-2025-lo.json", `{"a":1}`); put("map/data/geo-2025-hi.json", `{"a":1}`);
  put("map/data/geo-1998-lo.json", `{"handbook":true,"x":1}`); put("map/data/geo-1998-hi.json", `{"handbook":true,"x":2}`);

  const p = plan(dir), names = (rows) => rows.map((r) => r.f).sort();
  assert.deepEqual(names(p.unlinked), ["Named_by_note", "Only_a_receipt_names_me", "Orphan"].map((f) => `data/historical-polls/receipts/${f}.txt`),
    "only receipts no page, script or published data file names are dropped");
  assert.deepEqual(names(p.strays), ["data/Polls_SMH_1999-01-01_page-1.pdf", "downloads/New gallup articles/scan.pdf", "downloads/New gallup articles/scan.png2"],
    "a scan filed outside the folders that ship is never published, whatever folder it is in");
  assert.deepEqual(names(p.twins), ["map/data/geo-1996-hi.json"], "a hi outline goes only when it is the lo file's twin and the map aliases it");
  assert.ok(SHIPS.test("poll-articles/x.pdf") && !SHIPS.test("poll-articles/deep/x.pdf"));

  /* the public scans, from .build into the stage */
  src(".build/poll-articles/Newspoll articles/A.pdf", "a"); src(".build/poll-articles/Newspoll articles/B.pdf", "b");
  src(".build/poll-articles/public.txt", "A.pdf  # the only source\n");
  const mini = path.join(small, "stage");
  assert.deepEqual(addPublicArticles(mini, small).added, ["A.pdf"]); assert.deepEqual(listFiles(mini), ["poll-articles/A.pdf"], "only the named scan is copied in");
  /* an article on the scans site is linked there and not shipped; one it lacks, or holds in another version, still ships */
  src(".build/poll-articles/public.txt", "A.pdf\nB.pdf\n");
  const two = path.join(small, "stage2"), list = parseList(`${blobId(Buffer.from("a"))} A.pdf\n${blobId(Buffer.from("old"))} B.pdf\n`);
  assert.equal(blobId(Buffer.from("a")), "2e65efe2a145dda7ee51d1741299f848e5bf752e", "git's own fingerprint");
  const split = addPublicArticles(two, small, list);
  assert.deepEqual([split.added, [...split.sent]], [["B.pdf"], ["A.pdf"]]); assert.deepEqual(listFiles(two), ["poll-articles/B.pdf"]);
  const page = (base) => `<a href="${base}A.pdf">a</a> see ${base}A.pdf. {"u":"${base.replaceAll("/", "\\/")}A.pdf"}`, home = "https://auspoltracker.com/poll-articles/", kept = `<a href="${home}B.pdf">b</a> f("${home}"+n)`;
  fs.writeFileSync(path.join(two, "index.html"), page(home) + kept);
  assert.equal(pointAtScans(two, split.sent), 3);
  assert.equal(fs.readFileSync(path.join(two, "index.html"), "utf8"), page(SCANS) + kept);
  src(".build/poll-articles/public.txt", "Gone.pdf  # a typo\n");
  assert.throws(() => addPublicArticles(mini, small), /Gone\.pdf/, "a public scan that isn't in the folders fails the deploy");

  const before = listFiles(dir).length, run = (...a) => spawnSync(process.execPath, [CLI, dir, ...a], { encoding: "utf8" });
  assert.equal(run("--dry-run").status, 1, "a dry run adds nothing, so the public scan reads as cut"); assert.equal(listFiles(dir).length, before, "a dry run changes nothing");
  const done = run(); assert.equal(done.status, 0, done.stderr); assert.match(done.stdout, /::warning::3 scans/);
  assert.equal(listFiles(dir).length, before - 7 + publicArticles().size);
  assert.ok(fs.existsSync(path.join(dir, "poll-articles", shown)));
  assert.notEqual(spawnSync(process.execPath, [CLI, ROOT], { encoding: "utf8" }).status, 0, "it refuses to prune the repo itself");

  /* a link to a file the repo holds and the stage lacks fails the deploy; one to a file nobody holds only warns */
  const real = execFileSync("git", ["ls-files", "data/historical-polls/receipts"], { cwd: ROOT, encoding: "utf8" }).split("\n")[0];
  put("mood/index.html", `<a href="/${real}">a</a><a href="https://auspoltracker.com/poll-articles/${shut}">b</a><a href="https://auspoltracker.com/data/Never_held.pdf">c</a>`);
  assert.deepEqual(brokenLinks(dir, ROOT), { cut: [real, `poll-articles/${shut}`], gone: ["data/Never_held.pdf"] });
  const torn = run(); assert.equal(torn.status, 1); assert.match(torn.stderr, /leaves out 2 files/);
} finally { fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(small, { recursive: true, force: true }); }

/* the map must go on aliasing exactly the frames whose hi file is dropped */
const app = fs.readFileSync(path.join(ROOT, "map/map.js"), "utf8");
assert.ok(/if \(\w+\.handbook\) \w+\.geoHi = \w+\.geo;/.test(app), "map.js draws a Handbook frame's lo outline at every zoom, so its hi file is never fetched");
const flow = fs.readFileSync(path.join(ROOT, ".github/workflows/pages-deploy.yml"), "utf8");
assert.ok(flow.indexOf("rsync -a") < flow.indexOf("stage-site.mjs pagesite") && flow.indexOf("stage-site.mjs pagesite") < flow.search(/test "\$mb" -lt \d+/), "pages-deploy prunes the stage before it weighs it");
assert.ok(flow.includes(`${SCANS_INVENTORY}files.txt`), "the deploy reads the scans site's own list");
assert.ok(fs.readFileSync(path.join(ROOT, "404.html"), "utf8").includes(`location.replace('${SCANS}'+location.pathname.slice(15)`), "an old link to a scan follows it");
assert.ok(flow.includes("--exclude=/.build"), "nothing under .build ships");
console.log("PASS: stage-site – saved scans, unlinked receipts and duplicate outlines stay out of the deploy, linked files stay in, a cut link fails it");
