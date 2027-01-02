/* stage-site.mjs – what the Pages deploy leaves behind, decided from the
   staged copy itself (pages-deploy.yml, after its rsync):

     node .build/stage-site.mjs pagesite           prune the stage, then check it
     node .build/stage-site.mjs pagesite --scans=files.txt    the same, given the scans site's list
     node .build/stage-site.mjs <dir> --dry-run    say what it would drop

   By 25 Dec 2026 newspaper scans had carried the published set to 914 MB of the
   deploy's 900. They now live in .build/poll-articles/, which never ships whole, and
   this step does four things:

     1. points each link to an original article (the ones named in
        .build/poll-articles/public.txt) at the scans site, which holds them
        (imports/send-articles.mjs). An article that site doesn't list yet, or lists
        in another version, is copied in as /poll-articles/<file name>, so a link
        works whether or not anyone remembered to send it;
     2. drops any other scan: a PDF or picture outside the folders in SHIPS is a
        scan filed in the wrong place, and is never published by accident;
     3. drops the receipts and notes under data/historical-polls/ that no published
        page, script or data file names;
     4. drops the Handbook years' second map file – geo-<year>-hi.json is
        byte-identical to its -lo twin, and the map never asks for it (loadYear
        aliases the lo geometry when the file says `handbook`).

   All of it stays in the repo; the list is worked out afresh each deploy, so a
   receipt ships from the first deploy after something links to it. Matching is by
   bare file name, decoded, anywhere in the published text: it errs towards keeping.
   The last step fails the deploy if a published file links to something that is
   in the repo but not in the stage. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ARTICLES, PUBLIC_DIR, SCAN, SCANS, WEB_COPIES, blobId, parseList, parsePublic } from "./poll-articles.mjs";

export const EVIDENCE = /^data\/historical-polls\/.+$/;
/* the article host's GitHub Pages address supplies its deploy inventory independently of the custom-domain DNS */
export const SCANS_INVENTORY = "https://joshborgnolo.github.io/auspol-tracker-articles/";
/* the only places a PDF or picture ships from */
export const SHIPS = /^(?:assets|data\/acnielsen|poll-articles)\/[^/]+$/;
const TEXT = /\.(?:html|js|mjs|css|json|jsonl|csv|tsv|txt|md|xml)$/i;
/* a run of name characters, tried once from its start: the lookbehind keeps the
   scan linear over the megabytes of figures with no file name in them */
const NAME = /(?<![A-Za-z0-9_.~&+%\-])[A-Za-z0-9_.~&+%\-]+\.(?:pdf|html?|txt|tsv|csv|jsonl?|md|jpe?g|png|webp|gif|tiff?)(?![A-Za-z0-9])/gi;
/* links to a receipt, and to any PDF or picture of ours by its full address */
const LINKS = [/(data\/historical-polls\/[A-Za-z0-9_.~&+%\/\-]+\.(?:html?|txt|tsv|csv|json))(?![A-Za-z0-9])/gi,
  /auspoltracker\.com\/([A-Za-z0-9_.~&+%\/\- ]{1,300}?\.(?:pdf|jpe?g|png|webp|gif|tiff?))(?![A-Za-z0-9])/gi];
const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

export function listFiles(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listFiles(p, base, out);
    else out.push(path.relative(base, p).split(path.sep).join("/"));
  }
  return out;
}

/* the names and evidence paths the published text mentions. Evidence files
   don't vouch for each other (a receipt naming its own PDF is no link a reader
   can follow), and nor does a working note under data/ (.txt, .md, .jsonl) that
   no page names. map/data is figures and outlines, never file names. */
export function mentions(dir, files) {
  const names = new Set(), links = new Set();
  const note = (f) => /^data\/.*\.(?:txt|md|jsonl)$/i.test(f);
  const read = files.filter((f) => !EVIDENCE.test(f) && !f.startsWith("map/data/") && TEXT.test(f));
  for (const f of [...read.filter((f) => !note(f)), ...read.filter(note)]) {
    if (note(f) && !names.has(path.posix.basename(f))) continue;
    const text = fs.readFileSync(path.join(dir, f), "utf8").replaceAll("\\/", "/").replaceAll("&amp;", "&");
    for (const m of text.match(NAME) || []) { names.add(m); names.add(decode(m)); }
    for (const re of LINKS) for (const m of text.matchAll(re)) links.add(decode(m[1]));
  }
  return { names, links };
}

/* the published articles' files, by name: the lighter copy of a heavy scan where there is one */
export function publicFiles(source) {
  const home = path.join(source, ARTICLES), names = parsePublic(fs.readFileSync(path.join(home, "public.txt"), "utf8")).map((r) => r.name);
  const held = new Map(listFiles(home).map((f) => [path.posix.basename(f), path.join(home, f)]));
  const lost = names.filter((n) => !held.has(n));
  if (lost.length) throw new Error(`${ARTICLES}/public.txt names ${lost.length} files that aren't in its folders: ${lost.slice(0, 5).join(", ")}`);
  return new Map(names.map((n) => { const light = path.join(source, WEB_COPIES, n); return [n, fs.existsSync(light) ? light : held.get(n)]; }));
}
/* the articles the scans site lacks, from .build into the stage. `listed`: its files.txt, name -> fingerprint */
export function addPublicArticles(dir, source, listed = new Map()) {
  const added = [], sent = new Set();
  for (const [n, file] of publicFiles(source)) {
    if (listed.has(n) && listed.get(n) === blobId(fs.readFileSync(file))) { sent.add(n); continue; }
    fs.mkdirSync(path.join(dir, PUBLIC_DIR), { recursive: true });
    fs.copyFileSync(file, path.join(dir, PUBLIC_DIR, n));
    added.push(n);
  }
  return { added, sent };
}
/* every link to an article the scans site holds, pointed there: plain, or with a script's escaped slashes */
const OURS = /https:(\\?\/)\1auspoltracker\.com\1poll-articles\1([A-Za-z0-9_.~+%-]+)/g;
export function pointAtScans(dir, sent, files = listFiles(dir)) {
  let links = 0;
  if (sent.size) for (const f of files) {
    if (f.startsWith("map/data/") || !TEXT.test(f)) continue;
    const text = fs.readFileSync(path.join(dir, f), "utf8");
    if (!text.includes("poll-articles")) continue;
    const to = text.replace(OURS, (all, slash, name) => {
      const bare = name.replace(/\.+$/, "");
      if (!sent.has(decode(bare))) return all;
      links++;
      return SCANS.replaceAll("/", () => slash) + name;
    });
    if (to !== text) fs.writeFileSync(path.join(dir, f), to);
  }
  return links;
}

/* what to drop, each with its size */
export function plan(dir, files = listFiles(dir)) {
  const { names } = mentions(dir, files), size = (f) => fs.statSync(path.join(dir, f)).size;
  /* a name holding a character NAME can't carry can't be ruled out: keep it */
  const unlinked = files.filter((f) => EVIDENCE.test(f) && !names.has(path.posix.basename(f)) && /^[A-Za-z0-9_.~&+%-]+$/.test(path.posix.basename(f))).map((f) => ({ f, bytes: size(f) }));
  const strays = files.filter((f) => SCAN.test(f) && !SHIPS.test(f)).map((f) => ({ f, bytes: size(f) }));
  const twins = files.filter((f) => /^map\/data\/geo-\w+-hi\.json$/.test(f)).flatMap((f) => {
    const lo = path.join(dir, f.replace(/-hi\.json$/, "-lo.json"));
    if (!fs.existsSync(lo) || fs.statSync(lo).size !== size(f)) return [];
    const body = fs.readFileSync(lo);
    return body.equals(fs.readFileSync(path.join(dir, f))) && JSON.parse(body).handbook === true ? [{ f, bytes: size(f) }] : [];
  });
  return { unlinked, strays, twins };
}

/* links to files the stage lacks: `cut` are ones the source tree holds
   (the deploy would break them), `gone` never existed here */
export function brokenLinks(dir, source, files = listFiles(dir)) {
  const have = new Set(files), missing = [...mentions(dir, files).links].filter((l) => !have.has(l));
  const saved = new Set(listFiles(path.join(source, ARTICLES)).map((f) => `${PUBLIC_DIR}/${path.posix.basename(f)}`));
  const cut = missing.filter((l) => saved.has(l) || fs.existsSync(path.join(source, l)));
  return { cut, gone: missing.filter((l) => !cut.includes(l)) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2], dry = process.argv.includes("--dry-run");
  if (!dir || !fs.existsSync(path.join(dir, "index.html"))) { console.error("usage: node .build/stage-site.mjs <staged site> [--dry-run]"); process.exit(1); }
  const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  if (!dry && path.resolve(dir) === source) { console.error("refusing to prune the repo itself: stage a copy first"); process.exit(1); }
  const mb = (rows) => (rows.reduce((s, r) => s + r.bytes, 0) / 1048576).toFixed(0) + " MB";
  if (!dry) {
    const list = process.argv.find((a) => a.startsWith("--scans="))?.slice(8), listed = list && fs.existsSync(list) ? parseList(fs.readFileSync(list, "utf8")) : new Map();
    const { added, sent } = addPublicArticles(dir, source, listed);
    console.log(`pointed ${pointAtScans(dir, sent)} links at the ${sent.size} articles on ${SCANS}`);
    if (list && added.length) console.log(`::warning::${added.length} saved articles aren't on ${SCANS} as they are here, so this deploy carries them. Send them: node .build/imports/send-articles.mjs`);
    console.log(`added ${added.length} saved articles (${mb(added.map((n) => ({ bytes: fs.statSync(path.join(dir, PUBLIC_DIR, n)).size })))})`);
  }
  const { unlinked, strays, twins } = plan(dir);
  if (!dry) for (const { f } of [...unlinked, ...strays, ...twins]) if (fs.existsSync(path.join(dir, f))) fs.unlinkSync(path.join(dir, f));
  console.log(`${dry ? "would leave" : "left"} out ${unlinked.length} receipts nothing links to (${mb(unlinked)}) and ${twins.length} duplicate map files (${mb(twins)})`);
  if (strays.length) console.log(`::warning::${strays.length} scans (${mb(strays)}) are filed where the site would publish them, and were left out. Move them into ${ARTICLES}/ (its README.md says how): ${strays.slice(0, 5).map((r) => r.f).join(", ")}`);
  const { cut, gone } = brokenLinks(dir, source);
  if (gone.length) console.log(`::warning::${gone.length} published links name files the repo doesn't hold: ${gone.slice(0, 5).join(", ")}`);
  if (cut.length) { console.error(`::error::the deploy leaves out ${cut.length} files that published pages link to: ${cut.slice(0, 10).join(", ")}. Link to the article's own address, or name the scan in ${ARTICLES}/public.txt`); process.exit(1); }
}
