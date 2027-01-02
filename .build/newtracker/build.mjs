/* build.mjs: the full build. It checks the data, works out every figure, writes what all pages share, then draws
   the live site.

       node .build/newtracker/build.mjs

   The live pages alone, from the last full build's figures, take seconds: node .build/dawn/build.mjs

   The previous design (/old/) and the Victorian pages (/vic/) were frozen on 23 December 2026: their pages stand
   as they were last built, and nothing here writes them. .build/docs/frozen-pages.md says how to bring them back. */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { referencedAssets } from "../asset-refs.mjs";
import { stopOnLedgerFaults } from "../ledger-faults.mjs";
import { writeAtomic } from "../atomic-write.mjs";
import { readShared, sharedFile } from "../shared/read.mjs";
import { mainChrome, shellCss, shellDrift, shellJs } from "../site-shell.mjs";
import { steady } from "../steady-json.mjs";
import { demographicLossRankingsMarkdown } from "./demographic-loss-rankings.mjs";
import { buildFeed } from "./feed.mjs";
import { mastheadDial } from "./masthead-dial.mjs";
import { makeEngineSource } from "./pm-engine-src.mjs";
import { cardAltOf, cardContest, cardFigs, headlineView } from "./share-card.mjs";
import { sunGlyph } from "./sun-glyph.mjs";
import { rewriteTideArt } from "./tide-art.mjs";
import { run as updateLeaderSubgroups } from "../leader-rating-subgroups.mjs";
import { run as updateLeaderQuestions } from "../leader-questions-by-group.mjs";
import { validate } from "./validate.mjs";

const HERE = import.meta.dirname, ROOT = path.resolve(HERE, "..", "..");
const ASSETS = path.join(ROOT, "assets"), GEN_OUT = path.join(HERE, "assets");
const DATASET = "9f09dca2-bd46-49a8-8ae1-51847608cf92.js";
const DA = (f) => path.join(GEN_OUT, f);

/* og:image and the canonical links must be absolute, and match CNAME in the repo root. Change it if the site
   moves, or set SITE_URL. */
const SITE_URL = (process.env.SITE_URL || "https://auspoltracker.com/").replace(/\/*$/, "/");

/* A build names some files by their contents and removes the ones it no longer writes. It never removes one that
   a committed page still uses, the frozen pages included. Outside a git repo there is no such list, and no guard. */
let HEAD_REFS = null;
try { HEAD_REFS = referencedAssets("HEAD", ROOT); } catch { HEAD_REFS = null; }
const sweepKeep = (rel) => HEAD_REFS !== null && HEAD_REFS.has(rel);

/* ---- 1. the data must be sound before anything is built ---------------- */
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "polls.json"), "utf8"));
const { errors, exempted, orphans } = validate(DATA);
if (errors.length) {
  console.error(`\ndata/polls.json – ${errors.length} problem(s), build stopped:`);
  errors.forEach((e) => console.error(`  ${e.type.padEnd(13)} ${e.poll} – ${e.detail}`));
  process.exit(1);
}
console.log(`validated ${DATA.polls.length} polls · ${exempted.length} documented exceptions · ${orphans.length} leadership-only rows`);

/* ---- 1b. the leaders' ratings and preferred prime minister by group, from the tables the updaters save ----
   So a new poll's groups go up with the poll. A house whose tables can't be read, or whose old figures have changed,
   stays as it was and the site still builds: leader-groups-update.mjs, run daily, is what fails until someone looks. */
for (const [what, update] of [["leader ratings", updateLeaderSubgroups], ["leader questions", updateLeaderQuestions]]) {
  try {
    const r = await update();
    if (r.changed) console.log(`${what} by group: store rebuilt${r.added.length ? `, ${r.added.length} new` : ""}`);
    for (const p of r.problems) console.warn(`${what} by group: left as it was – ${p}`);
  } catch (e) { console.warn(`${what} by group: store left as it was – ${String(e && e.message || e).slice(0, 200)}`); }
}

/* ---- 2. the figures ---------------------------------------------------- */
/* run in this process, with its forty or so lines of diagnostics muted; `node gen-data.mjs` prints them */
const _mutelog = console.log, _mutewarn = console.warn;
console.log = console.warn = () => {};
let generated;
try { generated = await import("./gen-data.mjs"); }
finally { console.log = _mutelog; console.warn = _mutewarn; }
if (generated.DEMOGRAPHIC_LOSS_RANKINGS) {
  const rankings = JSON.parse(steady(generated.DEMOGRAPHIC_LOSS_RANKINGS));   // the table is written from the same figures as the file
  writeAtomic(path.join(ROOT, "data", "demographic-loss-rankings.json"), JSON.stringify(rankings, null, 2) + "\n");
  writeAtomic(path.join(ROOT, "data", "demographic-loss-rankings.md"), demographicLossRankingsMarkdown(rankings));
}
/* everything below reads these by name, so a missing one is reported here */
for (const rel of ["9f09dca2-bd46-49a8-8ae1-51847608cf92.js", "cycle-source.json",
                   "oneoffs-source.json", "group-history.json", "issues-history.json",
                                   "dawn-data.json", "dawn-hist.json", "dawn-groups.json", "dawn-polls.json",
                                   "dawn-leaders.json", "dawn-leader-groups.json", "dawn-mood.json", "dawn-cycles.json", "dawn-next.json", "dawn-switching.json", "dawn-group-gaps.json"]) {
  const exists = fs.existsSync(DA(rel));
  if (!exists || fs.statSync(DA(rel)).size === 0) {
    console.error(`\n.build/newtracker/${"assets/" + rel} is ${exists ? "empty" : "missing"} after gen-data – build stopped`);
    process.exit(1);
  }
}

/* the primary model's copy for the browser, made from primary-model.mjs */
{
  const eng = makeEngineSource(), at = DA("pm-engine.js");
  if (!fs.existsSync(at) || fs.readFileSync(at, "utf8") !== eng) fs.writeFileSync(at, eng);
}
/* loaded only now, because it may read the figures as it loads */
const { buildDawn, PAGE_DESC } = await import("../dawn/build.mjs");

/* one table of the dataset gen-data just wrote */
const dataset = fs.readFileSync(DA(DATASET), "utf8");
const grab = (name) => {
  const i = dataset.indexOf("const " + name + " = ");
  if (i < 0) throw new Error(name + " not found in dataset");
  return JSON.parse(dataset.slice(i + name.length + 9, dataset.indexOf("\n", i)).replace(/;$/, ""));
};
const latest = headlineView(grab("latest"), grab("synthLatest"));

/* ---- 3. what every page shares ----------------------------------------- */
/* the band that closes the outlying pages: its traces are coloured by chance at the current primary vote, drawn
   again each week (tide-art.mjs) */
{
  const tide = rewriteTideArt(readShared("site-header.css"), grab("latest").primary);
  if (tide.svgLight) {
    writeAtomic(path.join(ASSETS, "tile-art.svg"), tide.svgLight + "\n");
    writeAtomic(path.join(ASSETS, "tile-art-dark.svg"), tide.svgDark + "\n");
  }
}
/* the fonts, named by their contents so a browser can keep them for good */
const FONTS = [
  "crimsontext-400-latin.woff2",
  "lede-crimson400.woff2",
  "crimsontext-600-latin.woff2",
  "crimsontext-700-latin.woff2",
  "crimsontext-italic-400-latin.woff2",
  "crimsontext-italic-700-latin.woff2",
  "ibmplexsans-latin.woff2",
  "sourcesans3-latin.woff2",
  "ss3mark-wordmark.woff2",
  "ibmplexmono-400-latin.woff2",
  "ibmplexmono-600-latin.woff2",
];
const FONT_DIR = path.join(ASSETS, "fonts"), fontKeep = new Set();
fs.mkdirSync(FONT_DIR, { recursive: true });
for (const f of FONTS) {
  const buf = fs.readFileSync(path.join(HERE, "fonts", f));
  const name = f.replace(/\.woff2$/, `.${crypto.createHash("sha256").update(buf).digest("hex").slice(0, 8)}.woff2`);
  fontKeep.add(name);
  writeAtomic(path.join(FONT_DIR, name), buf);
}
for (const old of fs.readdirSync(FONT_DIR)) {
  if (/\.woff2$/.test(old) && !fontKeep.has(old) && !sweepKeep(`assets/fonts/${old}`)) fs.unlinkSync(path.join(FONT_DIR, old));
}

/* the icon of every page is the front page's sun; the dial is the outlying pages' header's */
const sun = sunGlyph() + "\n", dial = mastheadDial(grab);
console.log("  favicon: the sun · dial:", dial.note);
writeAtomic(path.join(ASSETS, "favicon.svg"), sun);
writeAtomic(path.join(ASSETS, "masthead-dial.svg"), dial.masthead.svg + "\n");
/* Google Search, Safari and a phone's home screen need the icon as a picture, which render-favicon.mjs draws. */
const FAV_PNG = path.join(ROOT, "assets", "favicon-192.png");
const FAV_ICO = path.join(ROOT, "favicon.ico");
const FAV_STAMP = path.join(ROOT, "assets", "favicon-192.json");
/* render-favicon.mjs records the hash of the file it drew from */
const FAV_SVG_SHA = crypto.createHash("sha256").update(sun).digest("hex");
const favPngState = () => {
  if (!fs.existsSync(FAV_PNG) || !fs.existsSync(FAV_ICO)) return "absent";
  try {
    return JSON.parse(fs.readFileSync(FAV_STAMP, "utf8")).svgSha256 === FAV_SVG_SHA ? null : "stale";
  } catch (_) { return "stale"; }
};
/* A changed icon is drawn again here, where there is a Chrome to draw it with; without one the build goes on and
   says what is left to do. */
const favWas = favPngState();
if (favWas) {
  try { execFileSync(process.execPath, [path.join(HERE, "render-favicon.mjs")], { cwd: ROOT, stdio: "ignore" }); }
  catch (_) { /* no Chrome, no puppeteer-core - the report below says what's left */ }
}
const favNow = favPngState();
if (favWas && !favNow) console.log("  favicon PNG: drawn again for the current icon");
if (favNow === "absent") console.log("  favicon PNG: absent – run render-favicon.mjs (Google Search shows no icon without it)");
if (favNow === "stale") console.log("  favicon PNG: drawn from an older glyph – run render-favicon.mjs to re-rasterise");

/* The outlying pages' header (.build/site-shell.mjs): its styles and script, and the figures it shows. A page
   reads the figures as it loads, so those pages follow each build without being written again. */
writeAtomic(path.join(ASSETS, "site-shell.css"), shellCss());
writeAtomic(path.join(ASSETS, "site-shell.js"), shellJs());
const shellNow = (() => {
  const L = grab("latest");
  /* the newest release by publication, the one the main page's Header
     names (gen-data's latest.newest; its url is already releaseUrl over a
     media citation), with the same "TBC" for fieldwork not yet published */
  const newest = L.newest || null;
  return { latest: { published: L.published, publishedISO: L.publishedISO, nextElectionDue: L.nextElectionDue, nextElectionFixed: !!L.nextElectionFixed,
                     pollsTracked: L.pollsTracked, housesTracked: L.housesTracked,
                     fact: newest ? newest.label + ", " + (newest.fieldPending ? "TBC" : newest.field) : null,
                     factUrl: newest ? newest.url : null,
                     // a TBC links where the fieldwork dates will appear, as on the main page
                     ...(newest && newest.fieldPending ? { factHouse: newest.pollster, factTbcUrl: newest.fieldUrl || null } : {}) },
           pollCadence: grab("pollCadence") };
})();
/* each menu page's headline and figure (.build/shared/menu-lines.js), worked out here as a page would */
let shellMenu = null;
try {
  const win = {};
  const ctx = vm.createContext({ window: win, React: {}, console });
  win.window = win;
  for (const f of [DA(DATASET), sharedFile("engine.js"), sharedFile("menu-lines.js")]) {
    vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: path.basename(f) });
  }
  shellMenu = win.AP.menuLines();
} catch (e) {
  console.warn(`  site shell: menu lines missed (${e.message}) – the outlying pages' menu keeps each page's tip`);
}
writeAtomic(path.join(ASSETS, "auspol-now.json"), JSON.stringify({ ...dial.score, dial: dial.masthead.spec, ...shellNow, copy: mainChrome(), ...(shellMenu ? { menu: shellMenu } : {}) }) + "\n");
{
  const drift = shellDrift();
  if (drift.length) console.warn(`  site shell out of step on ${drift.join(", ")} – run node .build/site-shell.mjs and commit the pages`);
}

/* ---- 4. the share card -------------------------------------------------- */
/* render-card.mjs draws it (it needs Chrome), and records what it drew in assets/auspol-card.json. This writes
   what the card should say now, and points og:image at the card on file. The ?v= changes when the picture does,
   because sites that show previews keep a copy by its full address. */
const cardNow = cardContest(grab), dataStamp = cardNow.publishedISO;
writeAtomic(path.join(ASSETS, "auspol-latest.json"), JSON.stringify({ publishedISO: dataStamp, fig: cardFigs(cardNow) }) + "\n");
let cardStamp = null, cardFigsDrawn = null;
try {
  const drawn = JSON.parse(fs.readFileSync(path.join(ROOT, "assets", "auspol-card.json"), "utf8"));
  cardStamp = drawn.publishedISO;
  cardFigsDrawn = drawn.fig || null;
} catch (_) { /* no stamp: reported below */ }
if (cardStamp !== dataStamp) {
  /* Warn-only locally: the unattended pipelines build on every new poll and
     redraw the card in a separate step, so a hard fail would stop data
     updates over a stale preview image. In the tests workflow the mismatch
     IS the signal that a card redraw was committed without its stamp (or a
     data update landed without one) - fail there so the run goes red. */
  if (process.env.CI && process.env.GITHUB_WORKFLOW === "tests") {
    console.error(`\nshare card is drawn for ${cardStamp || "an unrecorded date"}, data is ${dataStamp}`);
    console.error(`redraw it: node .build/newtracker/render-card.mjs, then build again\n`);
    process.exit(1);
  }
  console.warn(`\n  ! share card is drawn for ${cardStamp || "an unrecorded date"}, data is ${dataStamp}`);
  console.warn(`    it will preview figures that are not the ones on the page.`);
  console.warn(`    redraw it: node .build/newtracker/render-card.mjs, then build again\n`);
} else if (cardFigsDrawn && JSON.stringify(cardFigsDrawn) !== JSON.stringify(cardFigs(cardNow))) {
  /* Same poll date, but what the card SHOWS has moved (decay drift, a cured
     wave). Advisory only, not a tests-gate red: figure staleness heals on
     the daily prediction-refresh redraw, and correcting commits shouldn't
     have to spin Chrome. render-card's gate uses the same comparison. */
  console.warn(`\n  ! share card figures moved since it was drawn (date still current);`);
  console.warn(`    the next gated render-card run will redraw it.\n`);
} else {
  console.log(`  share card: current (${cardStamp})`);
}
/* The bust key is the STAMP, not the current data: the URL must change exactly
   when the card's pixels change. Date alone misses figure-only redraws, so
   when the stamp carries a fig block it joins the key. */
const cardFigKey = cardFigsDrawn
  ? "-" + crypto.createHash("sha1").update(JSON.stringify(cardFigsDrawn)).digest("hex").slice(0, 8)
  : "";
const cardUrl = `${SITE_URL}assets/auspol-card.png?v=${(cardStamp || dataStamp) + cardFigKey}`;
/* the alt text says what the card on file shows, even when that is an earlier wave */
const cardAlt = cardStamp && cardStamp !== dataStamp && cardFigsDrawn
  ? cardAltOf(cardFigsDrawn, cardStamp) : cardAltOf(cardFigs(cardNow));
writeAtomic(DA("site-card.json"), JSON.stringify({ url: cardUrl, alt: cardAlt }) + "\n");

/* ---- 5. feed.xml, sitemap.xml and robots.txt --------------------------- */
const { feed, waves } = buildFeed({ DATA, root: ROOT, SITE_URL, updatedISO: latest.updatedISO });
writeAtomic(path.join(ROOT, "feed.xml"), feed);
/* the poll archives are edited by hand, so whoever changes one bumps this date */
const ARCHIVE_STAMP = "2026-10-24";
/* prediction/ is not hand-maintained: it regenerates daily via
   .build/refresh-prediction.mjs, which bumps this stamp itself. Dating those
   runs with ARCHIVE_STAMP would falsely datestamp the hand-maintained pages. */
const PREDICTION_STAMP = "2027-01-02";
/* /map/ is hand-built (.build/map/): its data is the House as at this date (the
   "Now" overlay's asOf); bump it with each rebuild of map/data */
const MAP_STAMP = "2026-11-07";
/* model/ is the seat model's page (.build/model/): dated by its latest official run, read from the
   run itself, so the daily model refresh moves it with no stamp to bump */
const MODEL_STAMP = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "seat-model-2028-nowcast.json"), "utf8"))._provenance.generated; } catch { return "2026-11-01"; } })();
/* the front pages took these addresses on 1 Dec 2026, so none is dated before that; /old/ carries noindex and
   stays out */
const FRONT_STAMP = dataStamp > "2026-12-01" ? dataStamp : "2026-12-01";
const FRONT_DIRS = Object.keys(PAGE_DESC);
/* the newest Victorian poll's last day in the field */
const VIC_FROZEN = "2026-11-26";
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${FRONT_DIRS.map((dir) => `  <url>
    <loc>${SITE_URL}${dir ? dir + "/" : ""}</loc>
    <lastmod>${FRONT_STAMP}</lastmod>
  </url>`).join("\n")}
  <url>
    <loc>${SITE_URL}provenance/</loc>
    <lastmod>${ARCHIVE_STAMP}</lastmod>
  </url>
  <url>
    <loc>${SITE_URL}downloads/</loc>
    <lastmod>${dataStamp}</lastmod>
  </url>
  <url>
    <loc>${SITE_URL}archives/newspoll/</loc>
    <lastmod>${ARCHIVE_STAMP}</lastmod>
  </url>
  <url>
    <loc>${SITE_URL}archives/acnielsen/</loc>
    <lastmod>${ARCHIVE_STAMP}</lastmod>
  </url>
  <url>
    <loc>${SITE_URL}archives/morgan/</loc>
    <lastmod>${ARCHIVE_STAMP}</lastmod>
  </url>
  <url>
    <loc>${SITE_URL}archives/galaxy/</loc>
    <lastmod>${ARCHIVE_STAMP}</lastmod>
  </url>
  <url>
    <loc>${SITE_URL}archives/aeforecasts/</loc>
    <lastmod>${ARCHIVE_STAMP}</lastmod>
  </url>
  <url>
    <loc>${SITE_URL}archives/trove/</loc>
    <lastmod>${ARCHIVE_STAMP}</lastmod>
  </url>
  <url>
    <loc>${SITE_URL}atlas/</loc>
    <lastmod>${ARCHIVE_STAMP}</lastmod>
  </url>
  <url>
    <loc>${SITE_URL}map/</loc>
    <lastmod>${MAP_STAMP}</lastmod>
  </url>
  <url>
    <loc>${SITE_URL}model/</loc>
    <lastmod>${MODEL_STAMP}</lastmod>
  </url>
  <url>
    <loc>${SITE_URL}prediction/</loc>
    <lastmod>${PREDICTION_STAMP}</lastmod>
  </url>
  <url>
    <loc>${SITE_URL}vic/</loc>
    <lastmod>${VIC_FROZEN}</lastmod>
  </url>${["allpolls", "disagreement", "leans", "flows", "info"].map((id) => `
  <url>
    <loc>${SITE_URL}vic/${id}/</loc>
    <lastmod>${VIC_FROZEN}</lastmod>
  </url>`).join("")}
</urlset>
`;
writeAtomic(path.join(ROOT, "sitemap.xml"), sitemapXml);
writeAtomic(path.join(ROOT, "robots.txt"),
  `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`);

/* ---- 6. the live site --------------------------------------------------- */
const r = buildDawn({ root: ROOT, assets: GEN_OUT, card: { url: cardUrl, alt: cardAlt }, keep: sweepKeep, write: (f, s) => writeAtomic(f, s) });
console.log(`built index.html · ${(r.bytes / 1024).toFixed(0)} KB · ${r.weeks} weeks`);
console.log(`built feed.xml · ${waves.length} waves, newest ${waves[0].date} ${waves[0].house}`);
console.log(`built sitemap.xml · lastmod ${dataStamp}`);

/* ---- 7. no poll goes up with our own notes, a wrong link or a wrong date ---- */
stopOnLedgerFaults();
