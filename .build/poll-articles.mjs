/* poll-articles.mjs – the saved newspaper pages behind the old polls: where each
   one is, and what a reader is sent to instead.

   Every scan, its text and its receipt live in .build/poll-articles/<folder>/, one
   folder a pollster or archive. A poll links to the article's own address (Trove,
   Google News, Newspapers.com, NewsBank), kept in addresses.json by file name, and to
   our copy. Every original article is published, one copy each: public.txt names them,
   written here as /poll-articles/<file name>. They are served from a site of their own, SCANS
   (imports/send-articles.mjs), and the deploy swaps in that address (stage-site.mjs). What isn't:
   second copies, and derived evidence no linked poll needs as its only retained copy.
   How to add one: .build/poll-articles/README.md. */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { SCANS, linkKey } from "./shared/ledger-links.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const ARTICLES = ".build/poll-articles";
/* lighter copies of the heaviest page scans, by the same names: the site carries these, the folders keep the scan as saved */
export const WEB_COPIES = ".build/poll-articles-web";
export const SITE = "https://auspoltracker.com/", PUBLIC_DIR = "poll-articles";
export const SCAN = /\.(?:pdf|jpe?g|png\d?|webp|gif|tiff?)$/i;

export { SCANS };
/* git's own fingerprint of a file, which the scans site lists beside each name in files.txt */
export const blobId = (bytes) => createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
export const parseList = (text) => new Map(String(text).split("\n").map((l) => /^([0-9a-f]{40}) (\S+)$/.exec(l)).filter(Boolean).map((m) => [m[2], m[1]]));

export function parsePublic(text) {
  return text.split("\n").map((line) => {
    const [name, ...why] = line.split("#");
    return { name: name.trim(), why: why.join("#").trim() };
  }).filter((r) => r.name);
}

let index, addresses, open;
/* file name -> path from the repo's root */
export function articleFiles() {
  if (index) return index;
  index = new Map();
  for (const folder of fs.readdirSync(path.join(ROOT, ARTICLES), { withFileTypes: true })) if (folder.isDirectory()) {
    for (const name of fs.readdirSync(path.join(ROOT, ARTICLES, folder.name))) {
      if (name.startsWith(".")) continue;   // the Mac's .DS_Store
      if (index.has(name)) throw new Error(`two saved articles are called ${name}: rename one`);
      index.set(name, `${ARTICLES}/${folder.name}/${name}`);
    }
  }
  return index;
}
export const articleAddresses = () => (addresses ??= JSON.parse(fs.readFileSync(path.join(ROOT, ARTICLES, "addresses.json"), "utf8")));
export const publicArticles = () => (open ??= new Set(parsePublic(fs.readFileSync(path.join(ROOT, ARTICLES, "public.txt"), "utf8")).map((r) => r.name)));

/* where an article is saved, by name or by any older path to it */
export function articlePath(file) {
  const name = path.posix.basename(String(file)), at = articleFiles().get(name);
  if (!at) throw new Error(`${name} is not in ${ARTICLES}`);
  return at;
}

/* the address a page may give for a file this repo holds, by name or path: our copy, or the
   article's own address. A file public.txt calls "beside its own address" gives that address,
   and the build puts our copy next to it (withCopies). Files outside poll-articles keep theirs. */
let beside;
const besideItsAddress = (name) => (beside ??= new Set(parsePublic(fs.readFileSync(path.join(ROOT, ARTICLES, "public.txt"), "utf8")).filter((r) => r.why.startsWith("beside its own address:")).map((r) => r.name))).has(name);
export function articleLink(file) {
  const name = path.posix.basename(String(file)), twin = name.replace(/\.(?:html|txt|receipt\.json|ocr\.json)$/, ".pdf");
  const at = articleAddresses()[name] || articleAddresses()[twin] || null;
  if (publicArticles().has(name) && !besideItsAddress(name)) return `${SITE}${PUBLIC_DIR}/${name}`;
  if (articleFiles().has(name) || !String(file).includes("/") || String(file).includes(`${ARTICLES}/`)) return at;
  return `${SITE}${String(file).replace(/^\/+/, "")}`;
}
/* only a copy we publish ourselves: for lists that name the article's own address beside it */
export const publicCopy = (file) => {
  const name = path.posix.basename(String(file));
  if (publicArticles().has(name)) return `${SITE}${PUBLIC_DIR}/${name}`;
  const link = articleLink(file);
  return link?.startsWith(SITE) ? link : null;
};
/* our published copies of the article at an address: { name, url } */
let byAddress;
export function copiesOf(href) {
  if (!byAddress) {
    byAddress = new Map();
    for (const name of publicArticles()) {
      const at = articleAddresses()[name];
      if (!at || !/\.pdf$/i.test(name)) continue;
      const key = linkKey(at);
      byAddress.set(key, [...(byAddress.get(key) || []), { name, url: `${SITE}${PUBLIC_DIR}/${name}` }]);
    }
  }
  return byAddress.get(linkKey(href)) || [];
}
/* a list of sources with our copy after each article we publish. A page that only says who a poll was for keeps that
   role on its copy: without it, one Canberra Times story stood as the report of 24 polls it doesn't print */
export function withCopies(sources) {
  const have = new Set(sources.map((s) => s.url)), out = [];
  for (const s of sources) {
    out.push(s);
    for (const { url } of s.url ? copiesOf(s.url) : []) if (!have.has(url)) { have.add(url); out.push({ label: "Self-hosted article PDF", url, ...(s.publisher && s.publisher !== "NewsBank" ? { publisher: s.publisher } : {}), ...(s.role ? { role: s.role } : {}) }); }
  }
  return out;
}
/* a PDF we made ourselves from an article's words or a quote from it. NewsBank's articles come as words, so its PDFs are the article */
function ownRender(name, bytes) {
  return /evidence|-OCR-/.test(name) || (bytes.includes("HeadlessChrome") && !/newsbank/.test(articleAddresses()[name] || ""));
}
/* the original articles saved and not published, one file for each: test-poll-articles.mjs holds this to none */
export function unpublishedOriginals() {
  const groups = new Map(), seen = new Map(), out = [];
  for (const [name, file] of articleFiles()) {
    if (!/\.pdf$/i.test(name) || !/^[A-Za-z0-9_.-]+$/.test(name)) continue;
    const bytes = fs.readFileSync(path.join(ROOT, file));
    if (ownRender(name, bytes)) continue;
    const at = articleAddresses()[name], hash = createHash("sha1").update(bytes).digest("hex"), key = at ? linkKey(at) : seen.get(hash) || "file:" + name;
    if (!seen.has(hash)) seen.set(hash, key);
    groups.set(key, [...(groups.get(key) || []), { name, size: bytes.length }]);
  }
  /* of two copies, the one named for its paper and day, then the fuller file */
  const dated = (n) => /\d{4}-\d\d-\d\d/.test(n) && !/demographics|-hi\.pdf$/.test(n);
  for (const copies of groups.values()) {
    if (copies.some((c) => publicArticles().has(c.name))) continue;
    out.push(copies.sort((a, b) => dated(b.name) - dated(a.name) || b.size - a.size || (a.name < b.name ? -1 : 1))[0].name);
  }
  return out.sort();
}
/* poll-linked originals missed when the saved packet is a browser print or an OCR rendition rather than
   the source's own PDF. One public copy per linked address; prefer a page capture, then a dated or fuller file. */
export function unpublishedPollSources() {
  const held = new Map();
  for (const [name, url] of Object.entries(articleAddresses())) if (url && /\.pdf$/i.test(name)) {
    const key = linkKey(url), size = fs.statSync(path.join(ROOT, articleFiles().get(name))).size;
    held.set(key, [...(held.get(key) || []), { name, size }]);
  }
  const used = new Set(), walk = (x) => {
    if (!x || typeof x !== "object") return;
    if (Array.isArray(x)) { x.forEach(walk); return; }
    for (const [key, value] of Object.entries(x)) {
      if (typeof value === "string" && /^https?:/.test(value) && /url/i.test(key)) used.add(linkKey(value));
      else if (value && typeof value === "object") walk(value);
    }
  };
  for (const file of ["data/polls.json", ".build/newtracker/assets/cycle-source.json"])
    walk(JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8")));
  const out = [], open = publicArticles();
  for (const key of used) {
    const copies = held.get(key) || [];
    if (!copies.length || copies.some((c) => open.has(c.name))) continue;
    const derived = (c) => /evidence|-OCR-/i.test(c.name), dated = (c) => /\d{4}-\d\d-\d\d/.test(c.name);
    copies.sort((a, b) => derived(a) - derived(b) || dated(b) - dated(a) || b.size - a.size || a.name.localeCompare(b.name));
    out.push(copies[0].name);
  }
  return out.sort();
}
/* a NewsBank article's receipt, by NewsBank's own number for it (news/0FC9A5122B760E7F) */
let byDocref;
export function newsBankReceipt(docref) {
  if (!byDocref) {
    byDocref = new Map();
    for (const [name, file] of articleFiles()) if (name.endsWith(".receipt.json")) {
      const d = JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8")).docref;
      if (d && !byDocref.has(d)) byDocref.set(d, file);
    }
  }
  return byDocref.get(docref) || null;
}
