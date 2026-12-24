/* stage-site.mjs – what the Pages deploy leaves behind, decided from the
   staged copy itself (pages-deploy.yml, after its rsync):

     node .build/stage-site.mjs pagesite           prune the stage, then check it
     node .build/stage-site.mjs <dir> --dry-run    say what it would drop

   Two kinds of file sit in the repo that no reader can reach, and by
   23 Dec 2026 they had helped carry the published set to 838 MB of the
   deploy's 900:

     1. evidence nothing links to – newspaper scans, article text and receipts
        under data/historical-polls/, data/early-gallup/, data/*.pdf and the
        archived Gallup packets that no published page, script or data file names;
     2. the Handbook years' second map file – geo-<year>-hi.json is
        byte-identical to its -lo twin, and the map never asks for it (loadYear
        aliases the lo geometry when the file says `handbook`).

   Both stay in the repo; the list is worked out afresh each deploy, so a file
   ships from the first deploy after something links to it. Matching is by bare
   file name, decoded, anywhere in the published text: it errs towards keeping.
   The last step fails the deploy if a published file links to evidence that is
   in the stage's source but not in the stage. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const EVIDENCE = /^(?:data\/(?:(?:historical-polls|early-gallup)\/.+|[^/]+\.pdf)|downloads\/APOP gallup articles\/.+)$/;
const TEXT = /\.(?:html|js|mjs|css|json|jsonl|csv|tsv|txt|md|xml)$/i;
/* a run of name characters, tried once from its start: the lookbehind keeps the
   scan linear over the megabytes of figures with no file name in them */
const NAME = /(?<![A-Za-z0-9_.~&+%\-])[A-Za-z0-9_.~&+%\-]+\.(?:pdf|html?|txt|tsv|csv|jsonl?|md|jpe?g|png|webp|gif|tiff?)(?![A-Za-z0-9])/gi;
const LINK = /(?:data\/(?:(?:historical-polls|early-gallup)\/[A-Za-z0-9_.~&+%\/\-]+|[A-Za-z0-9_.~&+%\-]+)\.(?:pdf|html?|txt|tsv|csv|json)|downloads\/APOP gallup articles\/[A-Za-z0-9_.~&+%\/\-]+\.(?:pdf|jpe?g|png))(?![A-Za-z0-9])/gi;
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
    for (const m of text.match(LINK) || []) links.add(decode(m));
  }
  return { names, links };
}

/* what to drop, each with its size */
export function plan(dir, files = listFiles(dir)) {
  const { names } = mentions(dir, files), size = (f) => fs.statSync(path.join(dir, f)).size;
  /* a name holding a character NAME can't carry can't be ruled out: keep it */
  const unlinked = files.filter((f) => EVIDENCE.test(f) && !names.has(path.posix.basename(f)) && /^[A-Za-z0-9_.~&+%-]+$/.test(path.posix.basename(f))).map((f) => ({ f, bytes: size(f) }));
  const twins = files.filter((f) => /^map\/data\/geo-\w+-hi\.json$/.test(f)).flatMap((f) => {
    const lo = path.join(dir, f.replace(/-hi\.json$/, "-lo.json"));
    if (!fs.existsSync(lo) || fs.statSync(lo).size !== size(f)) return [];
    const body = fs.readFileSync(lo);
    return body.equals(fs.readFileSync(path.join(dir, f))) && JSON.parse(body).handbook === true ? [{ f, bytes: size(f) }] : [];
  });
  return { unlinked, twins };
}

/* links to evidence the stage lacks: `cut` are files the source tree holds
   (the deploy would break them), `gone` never existed here */
export function brokenLinks(dir, source, files = listFiles(dir)) {
  const have = new Set(files), missing = [...mentions(dir, files).links].filter((l) => EVIDENCE.test(l) && !have.has(l));
  const cut = missing.filter((l) => fs.existsSync(path.join(source, l)));
  return { cut, gone: missing.filter((l) => !cut.includes(l)) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2], dry = process.argv.includes("--dry-run");
  if (!dir || !fs.existsSync(path.join(dir, "index.html"))) { console.error("usage: node .build/stage-site.mjs <staged site> [--dry-run]"); process.exit(1); }
  const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  if (!dry && path.resolve(dir) === source) { console.error("refusing to prune the repo itself: stage a copy first"); process.exit(1); }
  const mb = (rows) => (rows.reduce((s, r) => s + r.bytes, 0) / 1048576).toFixed(0) + " MB";
  const { unlinked, twins } = plan(dir);
  if (!dry) for (const { f } of [...unlinked, ...twins]) fs.unlinkSync(path.join(dir, f));
  console.log(`${dry ? "would leave" : "left"} out ${unlinked.length} evidence files nothing links to (${mb(unlinked)}) and ${twins.length} duplicate map files (${mb(twins)})`);
  const { cut, gone } = brokenLinks(dir, source);
  if (gone.length) console.log(`::warning::${gone.length} published links name evidence the repo doesn't hold: ${gone.slice(0, 5).join(", ")}`);
  if (cut.length) { console.error(`::error::the deploy leaves out ${cut.length} files that published pages link to: ${cut.slice(0, 10).join(", ")}`); process.exit(1); }
}
