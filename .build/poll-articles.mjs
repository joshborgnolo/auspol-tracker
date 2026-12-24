/* poll-articles.mjs – the saved newspaper pages behind the old polls: where each
   one is, and what a reader is sent to instead.

   Every scan, its text and its receipt live in .build/poll-articles/<folder>/, one
   folder a pollster or archive. Nothing under .build is published. A poll links to
   the article's own address (Trove, Google News, Newspapers.com, NewsBank), kept in
   addresses.json by file name. The few scans no reader could open anywhere else are
   named in public.txt, and the deploy copies those to /poll-articles/<file name>
   (stage-site.mjs). How to add one: .build/poll-articles/README.md. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const ARTICLES = ".build/poll-articles";
export const SITE = "https://auspoltracker.com/", PUBLIC_DIR = "poll-articles";
export const SCAN = /\.(?:pdf|jpe?g|png\d?|webp|gif|tiff?)$/i;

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

/* the address a page may give for a file this repo holds, by name or path: the public
   copy, or the article's own address. Files outside poll-articles keep theirs. */
export function articleLink(file) {
  const name = path.posix.basename(String(file)), twin = name.replace(/\.(?:html|txt|receipt\.json|ocr\.json)$/, ".pdf");
  if (publicArticles().has(name)) return `${SITE}${PUBLIC_DIR}/${name}`;
  if (articleFiles().has(name) || !String(file).includes("/") || String(file).includes(`${ARTICLES}/`)) return articleAddresses()[name] || articleAddresses()[twin] || null;
  return `${SITE}${String(file).replace(/^\/+/, "")}`;
}
/* only a copy we publish ourselves: for lists that name the article's own address beside it */
export const publicCopy = (file) => {
  const link = articleLink(file);
  return link?.startsWith(SITE) ? link : null;
};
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
