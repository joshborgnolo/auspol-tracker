/* data-stamp.mjs – each Election map data file's content hash, stamped into map.js.

   The data files keep their names (map/data/res-2025.json …) and Pages serves them with a ten-minute
   cache, while map.js itself is fetched by a hashed URL. A release that changes a file's shape could
   pair the new script with a browser's cached older copy and draw nothing (the Senate's floor,
   2026-10-26: the new script read a field the cached file didn't have). So assemble.mjs writes every
   tracked data file's hash into map.js, where getJSON asks for `<file>?v=<hash>`: a script only ever
   reads the data it shipped with. Rebuilding a data file changes its hash, so re-run
   node .build/map/assemble.mjs after it (test-map-page fails until you do). */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

export const TOKEN = "/*@data-stamps*/{}";
// the tracked JSON files only: a session's untracked build output must not change what map.js says
export function dataStamps(root) {
  let files;
  try { files = execFileSync("git", ["ls-files", "map/data/*.json"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean); }
  catch { files = fs.readdirSync(path.join(root, "map/data")).filter((f) => f.endsWith(".json")).map((f) => "map/data/" + f); }
  const out = {};
  for (const f of files.filter((f) => path.dirname(f) === "map/data").sort()) {
    const p = path.join(root, f);
    if (fs.existsSync(p)) out[path.basename(f)] = crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex").slice(0, 8);
  }
  return out;
}
export function stampData(js, stamps) {
  if (!js.includes(TOKEN)) throw new Error(`map.js has no ${TOKEN} to stamp (app-1-base.js)`);
  return js.replace(TOKEN, `/*@data-stamps*/${JSON.stringify(stamps)}`);
}

/* each election's and each Senate's eyebrow facts (the date, seats and polling places the meta
   line names), stamped into map.js the same way: the eyebrow holds the height of its longest line
   (holdEyebrow, app-6-ui.js) before the reader has loaded any election but the first, and a
   stand-in line can only guess — too long, the floor leaves a blank line for good; too short, a
   walk still moves the map. And a state election's seats by family (mix), for the timeline's
   make-up glyph over its stop: the federal years' come from summary.json, which has none of them.
   An electorate of several members counts them all (Tasmania's and the ACT's). And the readings an
   election has nothing for (none), so its tab is left out before the file is fetched */
export const META_TOKEN = "/*@meta-facts*/{}";
export function metaFacts(root) {
  const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(root, "map/data", f), "utf8")); } catch { return null; } };
  const house = {}, senate = {}, mix = {}, none = {};
  for (const f of fs.readdirSync(path.join(root, "map/data")).sort()) {
    let m = f.match(/^res-(\w+)\.json$/);
    if (m) {
      const r = read(f);
      if (r) house[m[1]] = [r.date, r.divs.length, r.booths ? r.booths.n.length : 0];
      // (the winner is the candidate flagged elected; their family is the colour the map gives them)
      if (r && !/^\d+$/.test(m[1])) for (const w of r.divs.flatMap((d) => d.c.filter((c) => c[6] === 1))) { const x = (mix[m[1]] ??= {}); x[w[3]] = (x[w[3]] || 0) + 1; }
      if (r) { const no = [["tpp", (d) => d.tpp], ["flow", (d) => d.fl && d.fl.length], ["cls", (d) => d.cls]].filter(([, has]) => !r.divs.some(has)).map(([id]) => id); if (no.length) none[m[1]] = no; }
      continue;
    }
    m = f.match(/^senate-(\w+)\.json$/);
    if (m) { const r = read(f); if (r) senate[m[1]] = [r.asOf, r.senators.length]; }
  }
  // each "as it stands" overlay inherits its base election's House line with
  // its own as-of date (the same year-key <-> overlay-file <-> base-year table
  // the app's NOW_OF/NOW_DATA and assemble's warm script carry)
  const NOW_OF = { now: "2025", nswnow: "nsw23", qldnow: "qld24", wanow: "wa25" }, NOW_DATA = { now: "data-now.json", nswnow: "data-now-nsw.json", qldnow: "data-now-qld.json", wanow: "data-now-wa.json" };
  for (const [y, base] of Object.entries(NOW_OF)) {
    const n = read(NOW_DATA[y]);
    if (n && n.asOf && house[base]) house[y] = [n.asOf, house[base][1], house[base][2]];
  }
  return { house, senate, mix, none };
}
export function stampMeta(js, facts) {
  if (!js.includes(META_TOKEN)) throw new Error(`map.js has no ${META_TOKEN} to stamp (app-6-ui.js)`);
  return js.replace(META_TOKEN, `/*@meta-facts*/${JSON.stringify(facts)}`);
}
