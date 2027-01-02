/* test-poll-articles.mjs – the saved newspaper pages (.build/poll-articles/README.md):
   none is filed where the deploy would ship it by accident, each has an address or a stated
   gap, every original article is published once, and each published one is linked. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { ARTICLES, PUBLIC_DIR, SCAN, SITE, articleAddresses, articleFiles, articleLink, copiesOf, newsBankReceipt, parsePublic, publicArticles, unpublishedOriginals, unpublishedPollSources, WEB_COPIES, withCopies } from "./poll-articles.mjs";
import { savedArticlesCsv } from "./article-names.mjs";
import { NOT_SITE } from "./asset-refs.mjs";
import { SHIPS } from "./stage-site.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 }).split("\0").filter((f) => f && fs.existsSync(path.join(ROOT, f)));
const site = tracked.filter((f) => !NOT_SITE.test(f) && !/^[^/]+\.md$/.test(f));

const strays = site.filter((f) => SCAN.test(f) && !SHIPS.test(f));
assert.deepEqual(strays, [], `scans filed where the site would publish them: move them into ${ARTICLES}/ (its README.md says how)`);

const files = articleFiles(), addresses = articleAddresses(), open = publicArticles(), scans = [...files.keys()].filter((n) => SCAN.test(n));
assert.ok(scans.length > 1800, "the saved articles are all here");
assert.deepEqual(scans.filter((n) => !(n in addresses)), [], "every scan is in addresses.json: its article's own address, or null where none is known");
assert.deepEqual(Object.keys(addresses).filter((n) => !files.has(n)), [], "addresses.json names only files that are here");
for (const [n, u] of Object.entries(addresses)) if (u !== null) assert.ok(/^https:\/\//.test(u) && !u.startsWith(SITE), `${n}: an outside address`);
for (const { name, why } of parsePublic(fs.readFileSync(path.join(ROOT, ARTICLES, "public.txt"), "utf8"))) {
  assert.ok(files.has(name), `public.txt: ${name} is in one of the folders`);
  assert.ok(why, `public.txt: ${name} says why it is public`);
  assert.ok(/^[A-Za-z0-9_.-]+$/.test(name), `public.txt: ${name} makes a plain address`);
}

const again = "run node .build/imports/publish-article-scans.mjs --apply";
assert.deepEqual(unpublishedOriginals(), [], `every original article is published: ${again}`);
assert.deepEqual(unpublishedPollSources(), [], `every linked poll article with a retained copy is published: ${again}`);
assert.equal(fs.readFileSync(path.join(ROOT, "data/saved-articles.csv"), "utf8"), savedArticlesCsv(), `the downloads page lists the articles as they are: ${again}`);
const cycleSource = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/cycle-source.json"), "utf8")), missingRendered = [];
for (const [term, cycle] of Object.entries(cycleSource)) for (const kind of ["polls", "approval", "direction"]) for (const row of cycle[kind] || []) {
  const sources = row.sources || [];
  for (const url of [...sources.map((s) => s.url), row.url, row.releaseUrl, row.methodUrl]) if (url) for (const copy of copiesOf(url))
    if (!sources.some((s) => s.url === copy.url)) missingRendered.push(`${term}|${kind}|${row.date}|${row.firm}: ${copy.name}`);
}
assert.deepEqual(missingRendered.slice(0, 20), [], "every retained source is emitted beside its public copy");
for (const n of fs.readdirSync(path.join(ROOT, WEB_COPIES))) assert.ok(open.has(n), `${WEB_COPIES}/${n} is a lighter copy of a published article`);

/* what the published text links to */
const linked = new Set(), bad = [];
for (const f of site) {
  if (!/\.(?:html|js|json|csv|xml)$/i.test(f) || f.startsWith("map/data/")) continue;
  const text = fs.readFileSync(path.join(ROOT, f), "utf8").replaceAll("\\/", "/");
  for (const m of text.matchAll(/https:\/\/auspoltracker\.com\/([A-Za-z0-9_.~&+%/\- ]{1,300}?\.(?:pdf|jpe?g|png|webp|gif|tiff?))(?![A-Za-z0-9])/gi)) {
    if (m[1].startsWith(`${PUBLIC_DIR}/`) && open.has(m[1].slice(PUBLIC_DIR.length + 1))) linked.add(m[1].slice(PUBLIC_DIR.length + 1));
    else if (!SHIPS.test(m[1]) || !fs.existsSync(path.join(ROOT, m[1]))) bad.push(`${f}: ${m[1]}`);
  }
  for (const m of text.matchAll(/(?:href=\\?"|"(?:url|href|source|sourceUrl|methodUrl|releaseUrl)": ?")(?:https:\/\/auspoltracker\.com\/)?((?:\.\.\/)?\.build\/[^"\\]+)/g)) bad.push(`${f}: ${m[1]}`);
}
assert.deepEqual([...new Set(bad)].slice(0, 20), [], "no page or data file links to a scan the site doesn't publish");
assert.deepEqual([...open].filter((n) => !linked.has(n)), [], "public.txt holds only scans that something published links to");

/* the address a page is given; a second copy, or a file we made ourselves, keeps the article's own */
const shut = scans.find((n) => addresses[n] && !open.has(n)), shown = [...open][0], free = [...open].find((n) => n.endsWith(".pdf") && addresses[n] && articleLink(n) === addresses[n]);
assert.equal(articleLink(`data/${shut}`), addresses[shut]);
assert.equal(articleLink(files.get(shown)), `${SITE}${PUBLIC_DIR}/${shown}`);
assert.equal(articleLink(files.get(free)), addresses[free], "an article published beside its address keeps that address");
assert.deepEqual(withCopies([{ url: addresses[free] }]).map((s) => s.url), [addresses[free], `${SITE}${PUBLIC_DIR}/${free}`], "and our copy goes beside it");
assert.equal(articleLink("Never_saved.pdf"), null);
assert.equal(articleLink("data/acnielsen/ACNielsenPoll2010.pdf"), `${SITE}data/acnielsen/ACNielsenPoll2010.pdf`);
assert.ok(files.has(path.basename(newsBankReceipt("news/11BCF379362E9330"))));
console.log(`PASS: poll articles – ${scans.length} files saved, ${open.size} published`);
