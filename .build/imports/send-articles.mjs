#!/usr/bin/env node
/* send-articles.mjs – puts the published articles (public.txt) on their own Pages site,
   github.com/joshborgnolo/auspol-tracker-articles, so they take no room in this one's deploy.

     node .build/imports/send-articles.mjs             send what that site lacks or holds in another version
     node .build/imports/send-articles.mjs --dry-run   say what it would send
     node .build/imports/send-articles.mjs --remove    also take off the ones public.txt no longer names

   It uses this computer's own GitHub sign-in. files.txt there lists each file with git's fingerprint of
   it; the deploy reads the live copy (stage-site.mjs). An older checkout run by mistake removes nothing,
   which is why --remove is asked for. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { blobId, parseList } from "../poll-articles.mjs";
import { publicFiles } from "../stage-site.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."), REPO = "https://github.com/joshborgnolo/auspol-tracker-articles.git";
const dry = process.argv.includes("--dry-run"), remove = process.argv.includes("--remove"), MAX_MB = 950;
const files = publicFiles(ROOT), odd = [...files.keys()].filter((n) => !/^[A-Za-z0-9_.~+-]+$/.test(n));
if (odd.length) throw new Error("rename these, their names won't make plain addresses: " + odd.join(", "));

/* the repo's list of files without the files: nothing already there is downloaded */
const work = fs.mkdtempSync(path.join(os.tmpdir(), "articles-"));
const git = (args, input) => execFileSync("git", ["-C", work, ...args], { input, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["pipe", "pipe", "inherit"] });
try {
  execFileSync("git", ["clone", "-q", "--depth=1", "--filter=blob:none", "--no-checkout", REPO, work], { stdio: "inherit" });
  git(["read-tree", "HEAD"]);
  for (const k of ["user.name", "user.email"]) git(["config", k, execFileSync("git", ["-C", ROOT, "config", k], { encoding: "utf8" }).trim()]);
  const there = parseList(git(["show", "HEAD:files.txt"])), list = new Map(there), send = [];
  for (const [n, file] of files) { const id = blobId(fs.readFileSync(file)); if (there.get(n) !== id) { send.push(n); list.set(n, id); } }
  const off = remove ? [...there.keys()].filter((n) => !files.has(n)) : [];
  for (const n of off) list.delete(n);
  const mb = Math.round([...files.values()].reduce((s, f) => s + fs.statSync(f).size, 0) / 1048576);
  console.log(`${dry ? "would send" : "sending"} ${send.length} articles and remove ${off.length}; ${list.size} on the site, ${mb} MB`);
  if (mb >= MAX_MB) throw new Error(`${mb} MB is too near the 1 GB a Pages site can publish`);
  if (!dry && send.length + off.length) {
    for (const n of send) fs.copyFileSync(files.get(n), path.join(work, n));
    fs.writeFileSync(path.join(work, "files.txt"), [...list].sort(([a], [b]) => (a < b ? -1 : 1)).map(([n, id]) => `${id} ${n}\n`).join(""));
    git(["-c", "core.autocrlf=false", "update-index", "--add", "--stdin"], [...send, "files.txt"].join("\n") + "\n");
    if (off.length) git(["update-index", "--force-remove", "--stdin"], off.join("\n") + "\n");
    git(["commit", "-q", "-m", `Articles: ${send.length} sent, ${off.length} removed`]);
    git(["push", "-q", "origin", "HEAD"]);
    console.log("sent; the site shows them in a few minutes");
  }
} finally { fs.rmSync(work, { recursive: true, force: true }); }
