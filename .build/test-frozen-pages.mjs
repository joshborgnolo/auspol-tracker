/* The previous design (/old/) and the Victorian pages (/vic/) are final snapshots, frozen 23 Dec 2026
   (.build/docs/frozen-pages.md): every page says so, nothing builds them, and the old addresses at the
   root open the live pages. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, ".."), R = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const walk = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(d + "/" + e.name) : e.name === "index.html" ? [d + "/" + e.name] : []);

// ---- every page is there, says it has stopped, and points at the live one
const pages = [...walk("old"), ...walk("vic")];
const old = pages.filter((f) => f.startsWith("old/")), vic = pages.filter((f) => f.startsWith("vic/"));
assert.equal(vic.length, 6, "the Victorian pages: now, all polls, disagreement, leans, flows and info");
for (const f of pages) {
  const html = R(f);
  if (f === "old/feedback/index.html") {
    assert.ok(html.includes('location.replace("/contact/')
      && html.includes('content="0; url=/contact/"'), "the old feedback form sends people to the live one");
    continue;
  }
  const notes = html.match(/<div role="note" data-frozen[^>]*>[\s\S]*?<\/div>/g) || [];
  assert.equal(notes.length, 1, `${f}: one note that the page has stopped`);
  assert.ok(f.startsWith("vic/") ? /no longer updates/.test(notes[0]) && notes[0].includes('href="/"')
    : /stopped updating on 23 December 2026/.test(notes[0]) && notes[0].includes('href="/"'), `${f}: the note says when, and links the live page`);
  assert.ok(html.indexOf(notes[0]) < html.indexOf("<body") + 400, `${f}: the note comes first on the page`);
}

// ---- nothing writes or commits them
for (const f of [".build/newtracker/build.mjs", ".build/dawn/build.mjs", ".build/git-push-main.sh", ...fs.readdirSync(path.join(ROOT, ".github/workflows")).map((w) => ".github/workflows/" + w)]) {
  const src = R(f);
  assert.ok(!/BUILD_JUR|build:vic|vic-watch/.test(src), `${f} builds or watches nothing Victorian`);
}
const siteFiles = R(".build/git-push-main.sh").match(/SITE_FILES=\(([\s\S]*?)\)/)[1].split(/\s+/);
assert.deepEqual(siteFiles.filter((f) => /^(old|vic)\//.test(f)), [], "a data refresh commits neither");

// ---- the root's old addresses open the live pages; Info and the flows explainer have no newer page yet
for (const [from, to] of Object.entries({ cycles: "/past-cycles/", allpolls: "/polls/", disagreement: "/poll-disagreement/", leans: "/poll-disagreement/", flows: "/preference-flows/",
  info: "/old/info/", "flows-explained": "/old/flows-explained/", retro: "/old/retro/", "cycles/retro": "/old/cycles/retro/", "allpolls/retro": "/old/allpolls/retro/", "info/retro": "/old/info/retro/" })) {
  const stub = R(from + "/index.html");
  assert.ok(stub.includes(`content="0; url=${to}"`) && stub.includes(`location.replace("${to}"`), `/${from}/ sends people to ${to}`);
  assert.ok(fs.existsSync(path.join(ROOT, to, "index.html")), `${to} is a page`);
  if (to.startsWith("/old/")) assert.ok(stub.includes(" + location.search + location.hash)"), `/${from}/ keeps the anchor`);
}
assert.ok(!R("sitemap.xml").includes("auspoltracker.com/old/"), "the previous design stays out of the sitemap");
console.log(`PASS: frozen pages, ${old.length} old and ${vic.length} Victorian, each says it has stopped; nothing rebuilds them; the old addresses open the live pages`);
