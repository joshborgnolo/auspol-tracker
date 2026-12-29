// Extract the latest YouGov "Public Data" fortnightly federal poll (the
// series News24 Pulse reports) and append rows to data/polls.json: voting
// intention into `polls`, preferred-PM into `ppm`, leader nets into
// `approval`.
//
// Canonical source = YouGov's own editorial releases on yougov.com (the
// series News24 Pulse reports). Discovery is the global YouGov RSS feed
// (yougov.com/en/rss — regional feeds 404; the global feed's ~200 items
// include every AU federal poll article). Candidate titles are pre-screened,
// then each article is verified against the series' distinctive methodology
// sentence ("The YouGov Public Data poll surveyed N Australian voters online
// between …"), which excludes UK polls ("British voters") and state polls
// without needing title keywords.
//
// Figure sources, in order of robustness:
//   primaries/TPP – the article's embedded Datawrapper charts: public
//                   machine-readable TSV at datawrapper.dwcdn.net/{id}/{rev}/
//                   dataset.csv. The VI chart carries "Headline voting
//                   intention" rows and BOTH "Two-party preferred vote vs
//                   Coalition" (kept) and "vs PHON" (ignored) rows. Tracker
//                   convention for this series: `ind` = the "Independents"
//                   row; `oth` = sum of all other headline rows (Community
//                   Strong Australia, Other) — verified against the hand
//                   -curated 2026-07-14 canon row (Ind 6 → ind 6; CSA 2 +
//                   Other 6 → oth 8).
//   satisfaction  – the leader-satisfaction Datawrapper chart (first data
//                   row is the latest wave; cells may carry <span> arrows)
//   ppm           – a "Column/Total" Datawrapper chart when the article has
//                   one (the March 2026 article did); otherwise the prose
//                   pair ("leading 44% to 35%"), which the July article
//                   needed. Prose values equal chart values where both exist.
//   dates/sample  – the Methodology paragraph ("surveyed 1,468 Australian
//                   voters online between 7 and 14 July 2026"); `published`
//                   from the article JSON embedded in the page's transfer
//                   state ("data":{"id":<num>,…"published_at":"isoZ"}),
//                   converted to AEST.
//
// News24 fallback waves additionally run the Infogram rung
// (.build/newspoll-infogram-rung.md): each article's six anonymous `_/`
// embeds (crosstab + dedicated tables) are authoritative for the figures
// they carry; prose keeps sample/published, Wikipedia fills what all
// charts+prose lack, and every cross-source disagreement >0.5pp is logged to
// problems, never silently swapped. The horserace time-series chart is
// corroboration-only (proven Σ=94/102 columns, Σ-guarded). The article DOM
// sits behind Akamai's cookie check — a 302 to check_cookie.html that sets a
// cookie and bounces back — which fetchWithCookies passes like a browser
// does, so CI reads News24 too (2026-10-05); the logged-in Chrome is the
// fallback. status.news24 gains `sources` (which leg served each DOM) and
// `infogram` (per-wave ids/kinds/problems); provenance files carry the
// parsed Infogram record so rows re-derive without re-fetching.
//
// Row shapes mirror the existing canon YouGov rows: polls
// {date,published,dateStart,pollster:"YouGov",client:"News24",sample,alp,
// lnp,grn,onp,ind,oth,tpp_alp,tpp_lnp,url}; ppm {date,firm,alb,opp,oppName,
// han:null,extra:null}; approval {date,firm,alb,opp,oppName,han:null,
// detail{alb:{app,dis},opp:{app,dis}}}.
//
// Fallback source: news24.com.au for waves YouGov never self-releases, read
// by a cookie-keeping fetch (or NEWSIE_CHROME=1's logged-in Chrome). Waves
// are discovered two ways: the Wikipedia poll table (candidate URLs plus a
// rounded sample) and News24's own Pulse topic page (PULSE_TOPIC), which
// lists a release before Wikipedia does. A Pulse-found wave takes its
// figures from the article's Infogram embeds and, when the article states no
// sample, files with samplePending until extract-sampleeff.mjs fills n from
// YouGov's APC methodology statement — the authority for YouGov samples.
// News24 supplies published time; any failure degrades to the
// Wikipedia-only path, not exit 1.
// Fallback rows can now also populate `altTpp` and `ppmHeadToHead` when the
// News24 article names them. At most 4 fallback waves per run; more trips the
// safety guard.
//
// Provenance: parsed figures per wave are saved to .build/news24-src/
// release-<dateIso>.json (yougov.com), news24-<dateIso>.json (news24.com.au
// + Wikipedia gap-fill) or wiki-<dateIso>.json (Wikipedia only) and committed
// alongside.
//
// Usage: node .build/extract-news24.mjs [--check] [--url <yougov-url>]
//   --url parses one YouGov article and prints the record without touching
//   polls.json – development/regression hook (oracle: article 55192,
//   fieldwork end 2026-07-14, expects sample 1468, 28/20/12/26/6/8, TPP
//   53/47, nets -18/-16, ppm 44/35). --news24 parses one News24 URL through
//   Chrome with NEWSIE_CHROME=1 (or N24_NEWS24_FILE for a saved page).
//
// Automation contract (safe to schedule in launchd):
//   - idempotent: re-running with unchanged upstream data writes nothing
//   - exit 0 = success (changed or not); final stdout line is
//     `N24_STATUS {json}` with changed, added, skipped_existing — machine-greppable
//   - exit 1 = fetch/parse error; exit 2 = a safety guard tripped —
//     upstream layout changed; nothing is written
//   - --check computes everything, prints N24_STATUS, never writes
//   - writes are atomic (.tmp + rename)
//   - test hooks: N24_OUT redirects the write target; N24_SRC_DIR redirects
//     provenance; N24_WIKI_FILE parses local wikitext; N24_WIKI_DEBUG prints
//     parsed fallback waves; N24_NEWS24_FILE parses a saved News24 page;
//     N24_IG_DIR reads Infogram embeds from ig-<id>.html fixture captures
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fetchText, fetchWithCookies, MONTHS, clean, writeAtomic, pool } from "./extract-common.mjs";
import { IG_EMBED } from "./infogram.mjs";
import { n24IdsOf, n24InfogramFetch, n24Figures, n24Corroborate } from "./news24-infogram.mjs";
import { melbourneMinute } from "./melbourne-time.mjs";
import { auditN24OneOffs, unfiledWarning } from "./news24-oneoffs-audit.mjs";

const argv = process.argv.slice(2);
const CHECK = argv.includes("--check");
const URL_OF = (i => i >= 0 ? argv[i + 1] : null)(argv.indexOf("--url"));
const NEWS24_OF = (i => i >= 0 ? argv[i + 1] : null)(argv.indexOf("--news24"));
const OUT = process.env.N24_OUT || "data/polls.json"; // N24_OUT: test hook only
const SRC_DIR = process.env.N24_SRC_DIR || ".build/news24-src";
const RSS = "https://yougov.com/en/rss";
const DAY = 86400000;

// Newspoll releases and this series publish ~05:00 AEST/AEDT; canon
// `published` strings are local-without-offset — Melbourne-local conversion
// lives in ./melbourne-time.mjs (a fixed UTC+10 was wrong half the year).

// Fallback wave source: the Wikipedia poll table's wikitext. Used only for
// waves with no yougov.com release — historically the norm (an Aug 2026
// audit found releases for 2 of 18 waves since Dec 2025). Env overrides are
// test hooks: N24_WIKI_FILE parses a local snapshot, N24_WIKI_DEBUG prints
// parsed waves to stderr.
const WIKI_TITLE = "Opinion_polling_for_the_next_Australian_federal_election";
const WIKI_RAW = `https://en.wikipedia.org/w/index.php?title=${WIKI_TITLE}&action=raw`;
// Wikimedia asks a client to say who it is. From 27 Nov 2026 it answered the
// CI runner's browser string HTTP 429; this is the label check-coverage.mjs sends.
const WIKI_UA = "auspol-tracker poll updater (contact via github.com/joshborgnolo/auspol-tracker)";
const WIKI_FILE = process.env.N24_WIKI_FILE ?? null;
const WIKI_DEBUG = !!process.env.N24_WIKI_DEBUG;
export const MAX_WIKI_ADDS = 4; // fortnightly series: >4 new fallback waves in one run = upstream layout shift

/* Witness-date corrections: a wave the witnesses date X that YouGov's own
   APC methodology statement — the fieldwork authority — dates Y is filed at
   Y, and every candidate lane canonicalises the witness date to the filed
   date before any dedupe match or write, so Wikipedia's and News24's
   unrevised pages can never re-file the wave next run. One home, exported
   for healer.mjs's dedupe (the second consumer — keep them together).
   2026-09-21 -> 2026-09-22: News24's article and Wikipedia's table say the
   wave's fieldwork ended 21 Sep; News24_Pulse_22_09_26_APC_Methodology_
   Statement.pdf states "Fieldwork dates 15th September – 22nd September
   2026" — user call 2026-11-12 trusts the statement for fieldwork dates.
   2026-08-10 -> 2026-08-11: the 12 Aug statement ends fieldwork on 11 Aug,
   while the witnesses say 10 Aug.
   2026-12-08 -> 2026-12-07: the 15 Dec statement opens fieldwork on 7 Dec,
   while News24's article and embeds say 8 Dec. */
export const WITNESS_DATE_FIX = { "2026-08-10": "2026-08-11", "2026-09-21": "2026-09-22" };
export const WITNESS_START_FIX = { "2026-12-08": "2026-12-07" };
/* Wikipedia lists YouGov's pool of 25 September to 29 October 2025 (n = 4,578) as an Australia Institute poll of
   23–30 October. It is on file as "YouGov (pooled)", so a wave with a pool's sample and primaries is that pool under
   whatever dates and client a witness gives it, and is never filed as a poll. healer.mjs asks too. */
export const isPooledRelease = (polls, w) => polls.some((p) => p.pollster === "YouGov (pooled)" && p.sample === w.sample
  && ["alp", "lnp", "grn", "onp"].every((k) => p[k] === (w.vi ?? w)[k]));
const canonWaveDate = (d) => WITNESS_DATE_FIX[d] ?? d;
export const canonWaveStart = (d) => WITNESS_START_FIX[d] ?? d;
const NEWS24_FILE = process.env.N24_NEWS24_FILE ?? null;
// News24's own Pulse topic page lists each release the morning it lands —
// usually before Wikipedia does — so it is a second discovery source beside
// the Wikipedia table (2026-10-05). The newest PULSE_MAX stories not already
// cited by a YouGov row are read each run (~1s each; no ledger, so a run
// leaves nothing behind to dirty the runner clone).
const PULSE_TOPIC = "https://www.news24.com.au/topics/news24-pulse";
const POLITICS_SECTION = "https://www.news24.com.au/politics/australian-politics";
const PULSE_MAX = 6;

// Candidate-title pre-screen (cheap; the methodology sentence is the gate).
const TITLE_HIT = /yougov public data poll|primary vote|albanese|coalition|one nation|\blabor\b/i;
const TITLE_MISS = /south australia|queensland|victoria\b|new south wales|western australia|tasmania|by-election|state election|britain|british|trump|canada|new zealand/i;

// Leadership era — identical to extract-newspoll.mjs; YouGov ppm/approval
// rows only exist in the Albanese era; the current OL surname keys the ppm
// and satisfaction chart columns.
const LEADERS = {
  pm: { name: "Albanese", oppName: null, from: "2022-05-23" },
  ols: [
    { surname: "dutton", oppName: "Dutton", from: "2022-05-30", to: "2025-05-12" },
    { surname: "ley", oppName: "Ley", from: "2025-05-13", to: "2026-02-08" },
    { surname: "taylor", oppName: "Taylor", from: "2026-02-09", to: null },
  ],
};
const olFor = (date) => LEADERS.ols.find((o) => date >= o.from && (!o.to || date <= o.to)) ?? null;

// ---------------------------------------------------------------- fetching
// fetchText comes from ./extract-common.mjs (shared retry/UA/wall-break).

function fetchNews24Chrome(url) {
  if (NEWS24_FILE) return readFileSync(NEWS24_FILE, "utf8");
  if (!process.env.NEWSIE_CHROME) return null;
  let host;
  try { host = new URL(url).hostname.toLowerCase(); } catch { return null; }
  if (!/(^|\.)news24\.com\.au$/.test(host)) return null;
  try {
    return execFileSync("node", [".build/chrome-article.mjs", url],
      { encoding: "utf8", timeout: 180_000, maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "inherit"] });
  } catch {
    return null;
  }
}

// ----------------------------------------------------- News24 Infogram rung
// (spec: .build/newspoll-infogram-rung.md) Each News24 Pulse article embeds
// six static Infogram projects (`_/` ids, fresh per wave); the embeds fetch
// anonymously. The ARTICLE DOM sits behind Akamai's cookie check, which a
// cookie-keeping fetch passes (fetchWithCookies); the logged-in Chrome is
// the fallback should the check ever demand more than a cookie.
const IG_DIR = process.env.N24_IG_DIR ?? null; // test hook: dir of ig-<id>.html captures
const igCache = new Map();
async function fetchIgEmbed(id) {
  if (IG_DIR) return readFileSync(`${IG_DIR}/ig-${id.replace("_/", "")}.html`, "utf8");
  if (!igCache.has(id)) igCache.set(id, (await fetchText(IG_EMBED(id))).text);
  return igCache.get(id);
}

// Waves News24 has released that neither Wikipedia nor polls.json has yet:
// each fresh Pulse story is read (cookie fetch), and one whose Infogram
// embeds carry the voting-intention crosstab and a fieldwork window becomes
// a wave record shaped like a Wikipedia one (figures from the embeds — the
// same ones the Wikipedia path's enrichment overlays — sample from prose if
// stated, else null until Wikipedia lists it). Spin-off stories can embed
// the same wave's charts, so one wave per window: the earliest published.
const storyId = (u) => (String(u ?? "").match(/news-story\/([0-9a-f]{32})/) || [])[1] ?? null;
const isNews24Url = (u) => {
  try { return /(^|\.)news24\.com\.au$/.test(new URL(u ?? "").hostname) ? u : null; }
  catch { return null; }
};
async function pulseWaves(D, wikiWaves, notes, alarms) {
  if (process.env.N24_PULSE === "0" || WIKI_FILE || NEWS24_FILE || IG_DIR) return []; // test runs stay offline
  const yg = D.polls.filter((p) => p.pollster === "YouGov");
  const known = new Set([...yg.map((p) => p.url), ...wikiWaves.map((w) => w.url)].map(storyId).filter(Boolean));
  const knownDates = new Set([...yg.map((p) => p.date), ...wikiWaves.map((w) => w.date)]);
  let html;
  try { html = (await fetchWithCookies(PULSE_TOPIC)).text; }
  catch (e) { notes.push(`Pulse topic page unavailable (${e.message})`); return []; }
  const urls = [...new Set([...html.matchAll(/href="((?:https:\/\/www\.news24\.com\.au)?\/[a-z0-9\/-]+\/news-story\/[0-9a-f]{32})"/g)]
    .map((m) => new URL(m[1], "https://www.news24.com.au").href))];
  const fresh = urls.filter((u) => !known.has(storyId(u))).slice(0, PULSE_MAX);
  const byDate = new Map(), unmatched = new Map();
  for (const url of fresh) {
    const id = storyId(url);
    const art = await fetchNews24Article(url);
    if (!art.html) { notes.push(`Pulse story ${id.slice(0, 8)}: unreadable`); continue; }
    const parsed = parseNews24Article(art.html, url);
    const ids = n24IdsOf(art.html);
    const fig = ids.length ? n24Figures(await n24InfogramFetch(fetchIgEmbed, ids)) : null;
    if (!fig?.window || !fig.vi) continue; // a spin-off without the voting-intention embeds
    if (knownDates.has(fig.window.end)) continue;
    // a new wave's crosstab in a story the series sentence doesn't match is
    // either a spin-off or new wording: held until every story is read
    if (!parsed) { unmatched.set(fig.window.end, id); continue; }
    const cand = { date: fig.window.end, dateStart: fig.window.start, sample: parsed.sample ?? null,
      vi: { ...fig.vi, ...(fig.tpp ?? {}) }, url, client: "News24", source: "news24", published: parsed.published };
    const prev = byDate.get(cand.date);
    if (!prev || (cand.published ?? "9") < (prev.published ?? "9")) byDate.set(cand.date, cand);
  }
  // no other story filed that wave: alarm, or the wave goes missing behind a
  // green run (1 Dec 2026)
  for (const [end, id] of unmatched)
    if (!byDate.has(end))
      alarms.push(`Pulse story ${id.slice(0, 8)} carries the unfiled ${end} wave's voting-intention chart, but the series sentence didn't match`);
  return [...byDate.values()];
}

// the same story can surface from the Pulse scan AND the Wikipedia table in
// one run – fetch its DOM once (igCache above does the same for the embeds)
const artCache = new Map();
async function fetchNews24Article(url) {
  if (NEWS24_FILE) return { html: readFileSync(NEWS24_FILE, "utf8"), via: "file" };
  if (artCache.has(url)) return artCache.get(url);
  // The Akamai "wall" is a cookie check (302 to check_cookie.html, which
  // sets a cookie and bounces back): a fetch that keeps the cookie reads the
  // article with no browser, so CI and agents get it too (2026-10-05).
  let out;
  try {
    const { text } = await fetchWithCookies(url);
    if (/News24 Pulse/i.test(text) || n24IdsOf(text).length) out = { html: text, via: "anon" };
  } catch { /* wall changed or site down; Chrome is the fallback */ }
  if (!out) {
    const html = fetchNews24Chrome(url);
    out = html ? { html, via: "chrome" } : { html: null, via: null };
  }
  artCache.set(url, out);
  return out;
}

// Figure precedence inside a News24 wave: Infogram crosstab + dedicated
// tables are authoritative for what they carry; prose then Wikipedia fill
// only what charts lack (sample, published, candidate discovery). Returns
// problems (BLOCKING — figure/window/era disagreements >0.5pp that must not
// be written silently) separately from notes (corroboration-only signals:
// the hand-maintained horserace's Σ-guarded exclusions and value drift,
// which carry proven errors and can never block a wave). Mutates `wave`
// (vi/dateStart) and `prose` (the parsed News24 rec: sat/ppm/alt/
// ppmHeadToHead, which derived rows read).
// Embed-vs-prose precedence for one figure group (owner's rule, 2026-10-07).
// An embed that repeats the previous wave's figures is stale: News24
// re-titles and re-saves last wave's project without new data (the 6 Oct
// 2026 PPM embed, "06102026", carried 21 Sep's 41/22/37 and 50/12/38 while
// the wave's real figures were 40/21/39 and 50/10/40). Stale -> the prose
// figure, else nothing (a person fills it). Fresh embed vs this week's
// prose -> the prose. The exception is prose that contradicts itself
// (6 Oct: Taylor "-16, with 31 satisfied and 51 dissatisfied"), which
// cannot be the better source: the fresh embed stands. Returns
// { use: "ig" | "prose" | "none", why }.
function n24Prefer({ hasIg, hasProse, stale, disagree, proseContradicts }) {
  if (stale) return hasProse && !proseContradicts
    ? { use: "prose", why: "embed repeats the previous wave" }
    : { use: "none", why: "embed repeats the previous wave; no usable prose figure" };
  if (!hasIg) return { use: hasProse ? "prose" : "none", why: null };
  if (!hasProse) return { use: "ig", why: null };
  if (proseContradicts) return { use: "ig", why: "prose contradicts itself" };
  if (disagree) return { use: "prose", why: "prose disagrees with the embed" };
  return { use: "ig", why: null };
}

// The previous YouGov wave's figures, for the stale-embed check: its
// primaries, 2PP pair, alt-2PP pair, PPM pairs and approval splits as filed.
function n24PrevWave(D, date) {
  const prev = (D?.polls ?? []).filter((p) => p.pollster === "YouGov" && p.date < date)
    .sort((a, b) => (a.date < b.date ? -1 : 1)).pop();
  if (!prev) return null;
  const row = (key) => (D[key] ?? []).find((r) => r.firm === "YouGov" && r.date === prev.date) ?? null;
  return { date: prev.date, vi: prev, ppm: row("ppm"), han: row("ppmHeadToHead"), appr: row("approval"), alt: row("altTpp") };
}

async function infogramEnrichNews24(html, wave, prose, prevOf = null) {
  const problems = [], notes = [], warnings = [];
  const ids = n24IdsOf(html);
  if (!ids.length) return { ig: null, problems, notes, warnings };
  const projects = await n24InfogramFetch(fetchIgEmbed, ids);
  const fig = n24Figures(projects);
  // the wave's date may come only from the embed window (prose-only parse)
  const prev = prevOf ? prevOf(wave.date ?? fig.window?.end ?? null) : null;
  // An embed the pipeline has no shape for used to vanish without a trace
  // (the 6 Oct 2026 ALP-v-ONP 2PP, filed "unmodelled" and silently lost).
  // Genuinely unknown kinds now page a person via status.warnings — the
  // wave still files from the modelled embeds (a decorative new chart must
  // not suppress a wave), and the known-benign issues chart is classified
  // in news24-infogram.mjs and never reaches this list.
  for (const p of projects) {
    if (p.kind === "unmodelled") warnings.push(`embed ${p.id} ("${p.title ?? "?"}") is unmodelled — decide the kind or fold it into news24-infogram.mjs`);
    else if (p.state === "note") warnings.push(`embed ${p.id} unread: ${p.why}`);
  }
  for (const p of fig.problems) (/^horserace .* sums to/.test(p) ? notes : problems).push(p);
  // Snapshot pre-overlay values so every crosscheck names its source.
  const pv = prose?.vi ?? {};
  const wasV = (k) => pv[k] != null ? ["News24 prose", pv[k]]
    : wave !== prose && wave.vi?.[k] != null ? ["Wikipedia", wave.vi[k]] : null;
  const wasP = (v) => (v != null ? ["News24 prose", v] : null);
  const shift = (label, igV, was) => {
    if (igV != null && was && Math.abs(igV - was[1]) > 0.5)
      problems.push(`Infogram ${label} ${igV} != ${was[0]} ${was[1]}`);
  };

  // a crosstab repeating the previous wave's six primaries is a stale
  // embed; the headline figures stop for a person rather than file it
  const VI = ["alp", "lnp", "grn", "onp", "ind", "oth"];
  const viStale = !!(fig.vi && prev?.vi && VI.every((k) => fig.vi[k] != null && fig.vi[k] === prev.vi[k]));
  if (viStale) problems.push(`Infogram crosstab repeats the ${prev.date} wave's primaries (stale embed)`);
  if (fig.vi && !viStale) for (const k of VI) {
    if (fig.vi[k] == null) continue;
    // this week's prose beats this week's embed; Wikipedia still blocks
    if (pv[k] != null && Math.abs(fig.vi[k] - pv[k]) > 0.5) {
      notes.push(`${k}: prose ${pv[k]} kept over Infogram ${fig.vi[k]} (prose disagrees with the embed)`);
      wave.vi[k] = pv[k];
      continue;
    }
    shift(k, fig.vi[k], wasV(k));
    wave.vi[k] = fig.vi[k];
  }
  // 2PP embeds can be stale exactly like the PPM one was on 2026-10-06
  // (News24 re-saves last wave's project under today's title): the owner's
  // stale-embed rule — prose if stated, nothing otherwise — applies to the
  // 2PP pair and the ALP-v-ONP pair too. "Nothing" leaves the wave's own
  // value (Wikipedia's for the fallback path) and pages via warnings;
  // exact-pair repeats of a fresh wave are rare but possible, so nothing
  // here blocks silently.
  if (fig.tpp) {
    const hasIg = fig.tpp.tpp_alp != null && fig.tpp.tpp_lnp != null;
    const hasProse = pv.tpp_alp != null && pv.tpp_lnp != null;
    const stale = hasIg && prev?.vi?.tpp_alp != null
      && fig.tpp.tpp_alp === prev.vi.tpp_alp && fig.tpp.tpp_lnp === prev.vi.tpp_lnp;
    const disagree = hasIg && hasProse && Math.abs(fig.tpp.tpp_alp - pv.tpp_alp) > 0.5;
    const pick = n24Prefer({ hasIg, hasProse, stale, disagree, proseContradicts: false });
    if (stale) warnings.push(`2PP embed repeats the ${prev.date} wave's ${fig.tpp.tpp_alp}/${fig.tpp.tpp_lnp} (${pick.why})`);
    else if (pick.why) notes.push(`2PP: ${pick.use === "ig" ? "Infogram" : pick.use} used (${pick.why}; Infogram ${fig.tpp.tpp_alp}/${fig.tpp.tpp_lnp}, prose ${pv.tpp_alp ?? "?"}/${pv.tpp_lnp ?? "?"})`);
    if (pick.use === "ig") {
      shift("tpp_alp", fig.tpp.tpp_alp, wasP(pv.tpp_alp));
      wave.vi.tpp_alp = fig.tpp.tpp_alp;
      wave.vi.tpp_lnp = fig.tpp.tpp_lnp;
    } else if (pick.use === "prose") {
      wave.vi.tpp_alp = pv.tpp_alp;
      wave.vi.tpp_lnp = pv.tpp_lnp;
    }
  }
  if (fig.altTpp) {
    const hasIg = fig.altTpp.alpVsOnp_alp != null && fig.altTpp.alpVsOnp_onp != null;
    const hasProse = prose?.altAlp != null && prose?.altOnp != null;
    const stale = hasIg && prev?.alt?.alpVsOnp_alp != null
      && fig.altTpp.alpVsOnp_alp === prev.alt.alpVsOnp_alp;
    const disagree = hasIg && hasProse && Math.abs(fig.altTpp.alpVsOnp_alp - prose.altAlp) > 0.5;
    const pick = n24Prefer({ hasIg, hasProse, stale, disagree, proseContradicts: false });
    if (stale) warnings.push(`ALP-v-ONP 2PP embed repeats the ${prev.date} wave's ${fig.altTpp.alpVsOnp_alp}/${fig.altTpp.alpVsOnp_onp} (${pick.why})`);
    else if (pick.why) notes.push(`ALP-v-ONP 2PP: ${pick.use === "ig" ? "Infogram" : pick.use} used (${pick.why}; Infogram ${fig.altTpp.alpVsOnp_alp}/${fig.altTpp.alpVsOnp_onp}, prose ${prose?.altAlp ?? "?"}/${prose?.altOnp ?? "?"})`);
    if (prose) {
      if (pick.use === "ig") { prose.altAlp = fig.altTpp.alpVsOnp_alp; prose.altOnp = fig.altTpp.alpVsOnp_onp; }
      else if (pick.use === "none") { prose.altAlp = null; prose.altOnp = null; }
    }
  }
  const net = (p) => (p?.app != null && p?.dis != null ? Math.round((p.app - p.dis) * 10) / 10 : null);
  if (fig.approval?.alb) {
    const pa = prev?.appr?.detail;
    const same = (ig, p) => !!(ig && p && ig.app === p.app && ig.dis === p.dis);
    const apprStale = same(fig.approval.alb, pa?.alb) && same(fig.approval.opp, pa?.opp);
    const ps = prose?.sat ?? {};
    const out = {};
    for (const [L, ig, pre] of [["PM", fig.approval.alb, "pm"], ["OL", fig.approval.opp, "opp"]]) {
      const pr = { app: ps[pre + "App"] ?? null, dis: ps[pre + "Dis"] ?? null, net: ps[pre + "Net"] ?? null, stated: ps[pre + "Stated"] ?? null };
      const igNet = net(ig);
      const contradicts = pr.stated != null && pr.app != null && pr.dis != null && Math.abs(pr.stated - (pr.app - pr.dis)) > 0.5;
      const disagree = pr.net != null && igNet != null && Math.abs(pr.net - igNet) > 0.5
        || ["app", "dis"].some((k) => pr[k] != null && ig?.[k] != null && Math.abs(pr[k] - ig[k]) > 0.5);
      const pick = n24Prefer({ hasIg: igNet != null, hasProse: pr.net != null, stale: apprStale, disagree, proseContradicts: contradicts });
      if (pick.why) notes.push(`${L} approval: ${pick.use === "ig" ? "Infogram" : pick.use} used (${pick.why}; Infogram ${ig?.app ?? "?"}/${ig?.dis ?? "?"}, prose ${pr.app ?? "?"}/${pr.dis ?? "?"} net ${pr.stated ?? pr.net ?? "?"})`);
      const v = pick.use === "ig" ? { app: ig.app, dis: ig.dis, net: igNet }
        : pick.use === "prose" ? { app: pr.app, dis: pr.dis, net: pr.stated ?? pr.net }
        : { app: null, dis: null, net: null };
      out[pre + "App"] = v.app ?? null; out[pre + "Dis"] = v.dis ?? null; out[pre + "Net"] = v.net ?? null;
    }
    if (prose) prose.sat = out;
    // Era drift detector: charts name the OL; LEADERS is a hand-kept table.
    const eraNow = olFor(wave.date ?? today());
    if (fig.approval.oppName && eraNow && fig.approval.oppName !== eraNow.surname)
      problems.push(`Infogram charts name OL "${fig.approval.oppName}" but LEADERS says ${eraNow.surname}`);
  }
  const olTable = fig.ppm.find((p) => p.alb != null && !/hanson/i.test(p.oppRaw ?? ""));
  const hanTable = fig.ppm.find((p) => /hanson/i.test(p.oppRaw ?? ""));
  // both PPM tables ride one embed project, so it is stale as a whole:
  // every table it carries repeats the previous wave's pair
  const seen = [[olTable, prev?.ppm, "opp"], [hanTable, prev?.han, "han"]].filter(([t]) => t);
  const ppmStale = seen.length > 0 && seen.every(([t, p, k]) => p && t.alb === p.alb && t.opp === p[k]);
  for (const [t, L, aK, oK] of [[olTable, "PPM v OL", "ppmA", "ppmO"], [hanTable, "PPM v Hanson", "ppmHan", "ppmHanOpp"]]) {
    if (!t) continue;
    const pr = [prose?.[aK] ?? null, prose?.[oK] ?? null];
    const hasProse = pr[0] != null && pr[1] != null;
    const disagree = hasProse && (Math.abs(pr[0] - t.alb) > 0.5 || Math.abs(pr[1] - t.opp) > 0.5);
    const pick = n24Prefer({ hasIg: t.alb != null && t.opp != null, hasProse, stale: ppmStale, disagree, proseContradicts: false });
    if (pick.why) notes.push(`${L}: ${pick.use === "ig" ? "Infogram" : pick.use} used (${pick.why}; Infogram ${t.alb}/${t.opp}, prose ${pr[0] ?? "?"}/${pr[1] ?? "?"})`);
    if (!prose) continue;
    if (pick.use === "ig") { prose[aK] = t.alb; prose[oK] = t.opp; }
    else if (pick.use === "none") { prose[aK] = null; prose[oK] = null; }
  }
  if (fig.window) {
    if (wave.date && fig.window.end !== wave.date)
      problems.push(`Infogram window end ${fig.window.end} != wave date ${wave.date}`);
    if (wave.dateStart && fig.window.start !== wave.dateStart)
      problems.push(`Infogram window start ${fig.window.start} != dateStart ${wave.dateStart}`);
    if (!wave.dateStart) wave.dateStart = fig.window.start;
  }
  if (fig.horserace?.length)
    notes.push(...n24Corroborate(fig.horserace, wave.date, wave.vi));

  const ig = {
    ids, kinds: projects.map((p) => p.kind ?? p.state),
    window: fig.window ?? null,
    vi: fig.vi, tpp: fig.tpp, altTpp: fig.altTpp,
    approval: fig.approval, ppm: fig.ppm.length ? fig.ppm : null,
  };
  return { ig, problems, notes, warnings };
}

// ------------------------------------------------------------ text helpers
// MONTHS/clean come from ./extract-common.mjs.
const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const dateIso = (d) => iso(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
const today = () => dateIso(new Date());
// Datawrapper pages carry the cell HTML inside JSON strings; \u003C is the
// escaped '<' that clean() can't see otherwise.
const unescapeJson = (s) => s.replace(/\\u003C/gi, "<").replace(/\\u003E/gi, ">").replace(/\\u0026/gi, "&");

// ------------------------------------------------------------- News24 parse
// News24 articles are prose-only. They omit independents/others, which the
// Wikipedia wave record fills after these figures are overlaid.
const N24_PCT = "(\\d{1,2}(?:\\.\\d+)?)";
const N24_PAIR = `${N24_PCT}\\s*[-–]\\s*${N24_PCT}`;

function normaliseNews24(t) {
  return t
    .replace(/(\d[\d.]*)\s*per\s*cent\b/gi, "$1%")
    .replace(/minus-\s*(\d+(?:\.\d+)?)/gi, "-$1")
    .replace(/\b(?:up|down|rose|fell|climbed|increased|decreased)\s+(?:by\s+)?[\d.]+\s*(?:%|percentage points|points)\s+(?=to\b)/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function news24Published(html) {
  const byline = html.match(/id="publish-date"[^>]*>\s*([^<]+?)\s*<\/div>/i)?.[1];
  const display = byline?.match(/([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})\s+-\s+(\d{1,2}):(\d{2})(AM|PM)/i);
  if (display) {
    const mo = MONTHS[display[1].toLowerCase()];
    let hour = +display[4];
    if (/pm/i.test(display[6]) && hour < 12) hour += 12;
    if (/am/i.test(display[6]) && hour === 12) hour = 0;
    if (mo != null) {
      const date = iso(+display[3], mo, +display[2]);
      return { published: `${date}T${String(hour).padStart(2, "0")}:${display[5]}`, pubIso: date };
    }
  }
  const raw = html.match(/"datePublished"\s*:\s*"([^"]+)"/i)?.[1];
  const t = raw ? new Date(raw) : null;
  if (!t || isNaN(t)) return { published: null, pubIso: null };
  const published = melbourneMinute(t);
  return published ? { published, pubIso: published.slice(0, 10) } : { published: null, pubIso: null };
}

// ------------------------------------------------------ provisional stamps
// News24 drops its waves ~9pm Sydney and its CMS REWRITES the displayed
// byline overnight to the next-morning edition stamp ("November 4, 2026 -
// 5:00AM"; the JSON-LD datePublished keeps the true instant in parallel —
// the 8 Sep 2026 wave was the first observed rewrite). Canon `published` is
// the FINAL display byline (the T05:00 series). Until 3 Nov 2026 every wave
// was filed after the rewrite, so the provisional form never reached canon;
// with the evening comb filing waves hours after they drop, the provisional
// stamp can land — and this leg keeps the row honest afterwards: every run
// re-reads a fresh evening-stamped YouGov row until the byline takes its
// final form, then stops (the rewrite habit is overnight, so tries stop
// after RESTAMP_DAYS rather than re-fetching forever).
const N24_PRO_STAMP = /T(?:1[89]|2[0-3]):\d{2}$/;
const RESTAMP_DAYS = 10;
function needsRestamp(date, published, todayIso) {
  if (!published || !N24_PRO_STAMP.test(published)) return false;
  const age = Math.round((Date.parse(`${todayIso}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86400000);
  return age >= 0 && age <= RESTAMP_DAYS;
}
// Adopt only a stamp inside the wave's plausible window — a byline landing
// outside [wave day − 1, wave day + 3] is a parse fault, not a rewrite.
function restampOk(date, next) {
  const d = Date.parse(`${date}T00:00:00Z`);
  const n = Date.parse(`${String(next).slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(n) && n >= d - 86400000 && n <= d + 3 * 86400000;
}
// fetchArticle(url) -> article html or null. Mutates rows it re-stamps and
// returns the dates it changed; a wave whose byline still shows the
// provisional stamp is retried on later runs. Never throws: a hiccup retry
// is cheaper than a red run over a display stamp.
async function restampProvisional(rows, { fetchArticle, todayIso }) {
  const out = [];
  for (const row of rows) {
    if (!needsRestamp(row.date, row.published, todayIso)) continue;
    try {
      const html = await fetchArticle(row.url);
      if (!html) continue;
      const { published } = news24Published(html);
      if (!published || published === row.published || !restampOk(row.date, published)) continue;
      row.published = published;
      out.push(row.date);
    } catch { /* a fetch/parse hiccup retries quietly next run */ }
  }
  return out;
}

function news24Window(t, pubIso) {
  const m = t.match(/(?:poll|polling|survey)[^.]{0,160}?conducted(?:\s+online)?\s+(?:between|from)\s+([A-Za-z]+)\.?\s+(\d{1,2})\s*(?:and|to|[-–])\s*(?:([A-Za-z]+)\.?\s+)?(\d{1,2})(?:\s+(\d{4}))?/i);
  if (!m) return { date: null, dateStart: null };
  const y = m[5] ? +m[5] : pubIso ? +pubIso.slice(0, 4) : new Date().getUTCFullYear();
  const m1 = MONTHS[m[1].toLowerCase().replace(/\.$/, "")];
  const m2 = m[3] ? MONTHS[m[3].toLowerCase().replace(/\.$/, "")] : m1;
  if (m1 == null || m2 == null) return { date: null, dateStart: null };
  return {
    date: iso(y, m2, +m[4]),
    dateStart: iso(m1 > m2 ? y - 1 : y, m1, +m[2]),
  };
}

function news24Percentage(scope, names) {
  const m = scope.match(new RegExp(`\\b(?:${names})(?:'s)?\\b[^%.]{0,180}?${N24_PCT}\\s*%`, "i"));
  return m ? parseFloat(m[1]) : null;
}

function news24Sat(s) {
  if (!s) return null;
  const net = s.match(/net(?:\s+(?:approval|satisfaction)(?:\s+rating)?)?\s*(?:of\s+)?\s*(-?\d+(?:\.\d+)?)/i)?.[1];
  const app = s.match(/(\d+(?:\.\d+)?)\s*%\s+satisfied\b/i)?.[1];
  const dis = s.match(/(\d+(?:\.\d+)?)\s*%\s+dissatisfied\b/i)?.[1];
  // a net stated bare ("an all-time low of -16 per cent", normalised to
  // "-16%") counts as stated, so the prose can be checked against itself
  const bare = net == null ? s.match(/(?:^|[\s(])([-−]\d+(?:\.\d+)?)\s*%/)?.[1]?.replace("−", "-") : null;
  const stated = net ?? bare;
  const pm = {
    app: app == null ? null : +app,
    dis: dis == null ? null : +dis,
    net: stated == null ? null : +stated,
    stated: stated == null ? null : +stated,
  };
  if (pm.net == null && pm.app != null && pm.dis != null)
    pm.net = Math.round((pm.app - pm.dis) * 10) / 10;
  return pm;
}

function parseNews24Article(html, url) {
  const { published, pubIso } = news24Published(html);
  const t = normaliseNews24(clean(html));
  // Series gate, the house styles seen in the wild: the original
  // "News24[.com.au] Pulse / YouGov poll" methodology sentence, the
  // Sept 2026 style "News24.com.au/YouGov poll" (Pulse unstated; the Pulse
  // branding survives in the News24 Pulse Infogram embeds downstream),
  // the Nov 2026 style "News24 Pulse/YouGov results" (3 Nov 2026 wave),
  // the mid-Nov style "News24 Pulse/YouGov survey" (17 Nov 2026 wave), and
  // the early-2026 co-branding "The Sky News Pulse / YouGov poll" (the
  // 10 Feb and 24 Mar 2026 waves — the series went by Sky News Pulse then).
  const gate = t.match(/(?:news24(?:\.com\.au)?|sky news)(?:\s+Pulse)?\s*\/\s*YouGov\s+(?:poll|results|survey)/i)
    // the 1 Dec 2026 style: "News24.com.au Pulse poll, conducted by YouGov"
    ?? t.match(/news24(?:\.com\.au)?\s+Pulse\s+(?:poll|results|survey),?\s+conducted\s+by\s+YouGov/i);
  if (!gate) return null;

  // A party's share of its caucus, of a state's seats or of one group's vote
  // is not its primary vote (1 Dec 2026: "27 ... are held by Labor MPs, who
  // account for about 29 per cent of the federal Labor caucus").
  const block = t.slice(gate.index, gate.index + 2200).split(/(?<=[.!?])\s+/)
    .filter((s) => !/\bcaucus\b|\bamong\s+Victorian\b/i.test(s)).join(" ");
  const fw = news24Window(t, pubIso);
  const sample = t.match(/(?:(?:poll|survey)\s+of|\bsurveyed)\s+([\d,]+)\s+voters\b/i)?.[1];
  const tpp = t.match(new RegExp(`Labor[^%.]{0,140}?Coalition\\s+${N24_PAIR}`, "i"));
  // subject order fixes the pair order: "…and/beat One Nation X-Y" is
  // ALP-first by the lead clause it follows; "the government's advantage
  // over One Nation has also widened to X-Y" (17 Nov 2026 style) is itself
  // an ALP-subject phrase. A One Nation-subject paraphrase ("One Nation's
  // advantage over Labor") would flip the order — match neither form then.
  const alt = t.match(new RegExp(`(?:and|beat)\\s+One Nation(?:,?\\s+with a result of)?\\s+${N24_PAIR}`, "i"))
    ?? t.match(new RegExp(`government['\u2018\u2019]?s\\s+advantage\\s+over\\s+One\\s+Nation\\b[^.]{0,60}?${N24_PAIR}`, "i"));
  const S = t.split(/(?<=[.!?])\s+/);

  const era = olFor(fw.date ?? pubIso ?? today()) ?? LEADERS.ols[LEADERS.ols.length - 1];
  const pmS = S.find((s) => /\balbanese\b/i.test(s) && /satisfied|satisfaction|approval/i.test(s));
  const oppRe = new RegExp(`\\b${era.surname}\\b`, "i");
  const oppS = S.find((s) => oppRe.test(s) && /satisfied|satisfaction|approval|negative rating/i.test(s));
  const pm = news24Sat(pmS), opp = news24Sat(oppS);

  const ppmS = S.find((s) => /preferred prime minister/i.test(s) && /\balbanese\b/i.test(s));
  const ppmPair = ppmS?.match(new RegExp(`(?:moving to|leading(?:\\s+(?:mr\\s+)?${era.surname})?\\s+)?${N24_PCT}\\s*%\\s*(?:compared with|to)\\s+${N24_PCT}\\s*%`, "i"));
  // Subject decides the figure order: Albanese-subject styles put the PM's
  // figure first, but an OL-subject style ("with Mr Taylor leading 41% to
  // 40%", the 17 Nov 2026 wave — written that way because the OL leads)
  // puts the OL's first.
  const ppmSwap = ppmS != null
    && new RegExp(`\\b(?:mr\\s+)?${era.surname}\\s+leading\\s+${N24_PCT}\\s*%`, "i").test(ppmS);
  const ppmH = t.match(new RegExp(`led\\s+(?:One Nation leader\\s+)?Pauline Hanson\\s+${N24_PAIR}`, "i"))
    ?? t.match(new RegExp(`Pauline Hanson[^.]{0,180}?led\\s+${N24_PCT}\\s*%\\s+to\\s+${N24_PCT}\\s*%`, "i"));

  return {
    url, date: fw.date, dateStart: fw.dateStart,
    sample: sample ? parseInt(sample.replace(/,/g, ""), 10) : null,
    published,
    vi: {
      alp: news24Percentage(block, "labor|the alp|alp"),
      lnp: news24Percentage(block, "the coalition|coalition"),
      grn: news24Percentage(block, "the greens|greens"),
      onp: news24Percentage(block, "one nation"),
      ind: null, oth: null,
      tpp_alp: tpp ? parseFloat(tpp[1]) : null,
      tpp_lnp: tpp ? parseFloat(tpp[2]) : null,
    },
    sat: (pm || opp) ? {
      pmApp: pm?.app ?? null, pmDis: pm?.dis ?? null, pmNet: pm?.net ?? null, pmStated: pm?.stated ?? null,
      oppApp: opp?.app ?? null, oppDis: opp?.dis ?? null, oppNet: opp?.net ?? null, oppStated: opp?.stated ?? null,
    } : null,
    ppmA: ppmPair ? parseFloat(ppmPair[ppmSwap ? 2 : 1]) : null,
    ppmO: ppmPair ? parseFloat(ppmPair[ppmSwap ? 1 : 2]) : null,
    ppmHan: ppmH ? parseFloat(ppmH[1]) : null,
    ppmHanOpp: ppmH ? parseFloat(ppmH[2]) : null,
    altAlp: alt ? parseFloat(alt[1]) : null,
    altOnp: alt ? parseFloat(alt[2]) : null,
  };
}

function mergeNews24Wave(w, n) {
  if (!n) return { wave: w, news24: null, problems: [] };
  const problems = [];
  // A missing News-side window is absence, not disagreement: News24 dropped
  // its fieldwork methodology sentence in Sep 2026, so n.date is null on
  // new-format articles. Defer to the wave's (Wikipedia/Infogram
  // corroborated) dates; only a conflicting News-side window blocks.
  if (n.date && n.date !== w.date) problems.push(`News24 date ${n.date} != Wikipedia ${w.date}`);
  if (n.dateStart && w.dateStart && n.dateStart !== w.dateStart)
    problems.push(`News24 dateStart ${n.dateStart} != Wikipedia ${w.dateStart}`);
  if (!n.published) problems.push("missing News24 published timestamp");
  if (n.sample != null && w.sample != null && n.sample !== w.sample)
    problems.push(`News24 sample ${n.sample} != Wikipedia ${w.sample}`);
  for (const k of ["alp", "lnp", "grn", "onp"]) {
    if (n.vi[k] != null && w.vi[k] != null && Math.abs(n.vi[k] - w.vi[k]) > 0.75)
      problems.push(`News24 ${k} ${n.vi[k]} != Wikipedia ${w.vi[k]}`);
  }
  const vi = { ...w.vi };
  for (const [k, v] of Object.entries(n.vi ?? {})) if (v != null) vi[k] = v;
  const wave = {
    ...w,
    dateStart: n.dateStart ?? w.dateStart,
    sample: n.sample ?? w.sample,
    published: n.published ?? null,
    client: "News24", url: n.url ?? w.url, vi,
    sat: n.sat, ppmA: n.ppmA, ppmO: n.ppmO, ppmHan: n.ppmHan,
    altAlp: n.altAlp, altOnp: n.altOnp, news24: n,
  };
  return { wave, news24: n, problems };
}

// ------------------------------------------------- Datawrapper chart parse
// Fetch and classify each embedded chart's public dataset. Returns rows as
// arrays of trimmed cells. clean() is NOT applied here — its whitespace
// collapse (\s+ -> " ") would destroy the tab-separated structure before
// the \t split. The <span> arrows appear as literal HTML in the raw CSV.
async function chartRows(url) {
  const { text } = await fetchText(url);
  return unescapeJson(text)
    .replace(/<[^>]+>/g, "")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => line.split("\t").map((c) => c.replace(/%/g, "").trim()));
}

// VI chart: rows are [scope, label, value] with a "Headline voting
// intention" scope and "Two-party preferred vote vs …" scopes.
function parseVi(rows) {
  const head = rows.filter((r) => r[0] === "Headline voting intention");
  const tppC = rows.filter((r) => r[0] === "Two-party preferred vote vs Coalition");
  if (!head.length || !tppC.length) return null;
  const get = (label) => head.find((r) => r[1] === label);
  const num = (r) => (r ? parseFloat(r[2]) : null);
  const known = ["Labor", "Coalition", "The Greens", "PHON", "Independents"];
  const others = head.filter((r) => !known.includes(r[1])).reduce((a, r) => a + (parseFloat(r[2]) || 0), 0);
  const tppA = tppC.find((r) => r[1] === "Labor");
  const tppB = tppC.find((r) => r[1] === "Coalition");
  return {
    alp: num(get("Labor")), lnp: num(get("Coalition")), grn: num(get("The Greens")),
    onp: num(get("PHON")), ind: num(get("Independents")),
    oth: others ? Math.round(others * 10) / 10 : null,
    tpp_alp: num(tppA), tpp_lnp: num(tppB),
  };
}

// Leader-satisfaction chart: header cells carry "<Leader> Satisfaction" and
// "<Leader> Dissatisfaction"; the first data row is the latest wave. The
// leader may be labelled with a given name ("Anthony Albanese
// Satisfaction") or the bare surname, so match the surname word-bounded
// anywhere before the kind.
function parseSatisfaction(rows, olSurname) {
  const head = rows[0] ?? [];
  const col = (who, kind) => head.findIndex((c) => new RegExp(`(?:^|\\s)${who} ${kind}$`, "i").test(c));
  const pmS = col("Albanese", "Satisfaction"), pmD = col("Albanese", "Dissatisfaction");
  const opS = col(olSurname, "Satisfaction"), opD = col(olSurname, "Dissatisfaction");
  if ([pmS, pmD, opS, opD].some((i) => i < 0)) return null;
  const row = rows.slice(1).find((r) => r.length > Math.max(pmS, pmD, opS, opD) && /\d/.test(r[pmS]));
  if (!row) return null;
  const v = (i) => parseFloat(row[i]);
  const app = (s, d) => ({ app: v(s), dis: v(d) });
  const pm = app(pmS, pmD), op = app(opS, opD);
  return {
    pmApp: pm.app, pmDis: pm.dis, oppApp: op.app, oppDis: op.dis,
    pmNet: Math.round((pm.app - pm.dis) * 10) / 10,
    oppNet: Math.round((op.app - op.dis) * 10) / 10,
  };
}

// ppm chart (present in some articles): rows [label, total] with leader
// full names and a "Don't know" row.
function parsePpmChart(rows, olSurname) {
  if (!rows.length || rows[0].length < 2 || !/column/i.test(rows[0][0])) return null;
  const find = (who) => rows.find((r) => new RegExp(who, "i").test(r[0]));
  const a = find("Albanese"), o = find(olSurname[0].toUpperCase() + olSurname.slice(1));
  if (!a || !o) return null;
  return { ppmA: parseFloat(a[1]), ppmO: parseFloat(o[1]) };
}

// ------------------------------------------------------------- article parse
// One article URL -> a release record (or null if it's not the federal
// Public Data series). Fetches the page plus its Datawrapper datasets.
async function parseArticle(url, id) {
  const { text: html0 } = await fetchText(url);
  const html = unescapeJson(html0);
  const txt = clean(html);

  // Series gate: the methodology sentence is THE identifier of the federal
  // Public Data series — "surveyed NAustralian voters online between …".
  // ("eligible/enrolled" may precede "Australian voters"; some releases omit
  // the year from the fieldwork window — then it's inferred from the
  // article's published_at.)
  const meth = txt.match(/surveyed\s+[\d,]+\s+(?:eligible\s+|enrolled\s+)?Australian\s+voters\s+online\s+between\s+[^.]{0,60}/i);
  if (!meth) return null;
  const sm = meth[0].match(/surveyed\s+([\d,]+)/i);
  const sample = sm ? parseInt(sm[1].replace(/,/g, ""), 10) : null;
  const fm = meth[0].match(/between\s+(?:([A-Za-z]+)\.?\s+)?(\d{1,2})\s*(?:and|to|[-–])\s*(?:([A-Za-z]+)\.?\s+)?(\d{1,2})\s+([A-Za-z]+)\.?(?:\s+(\d{4}))?/i);

  // published_at: the article's own JSON block inside the transfer state.
  // Needed up-front because yearless fieldwork windows are dated from it.
  let published = null, pubIso = null;
  const pi0 = html.indexOf(`"id":${id}`);
  if (pi0 >= 0) {
    const pm = html.slice(pi0, pi0 + 6000).match(/"published_at":"([^"]+)"/);
    if (pm) {
      const t = new Date(pm[1]);
      if (!isNaN(t)) {
        published = melbourneMinute(t);
        pubIso = published ? published.slice(0, 10) : null;
      }
    }
  }

  // Phrasing observed: "between 7 and 14 July 2026" (one trailing month) —
  // allow "between 29 December 2025 and 4 January 2026" and, like the March
  // 2026 release, "between 23 and 30 June" with no year at all.
  let dateStart = null, date = null;
  if (fm) {
    let y2 = fm[6] ? +fm[6] : (pubIso ? +pubIso.slice(0, 4) : new Date().getUTCFullYear());
    const m2 = MONTHS[fm[5].toLowerCase()], d2 = +fm[4];
    let mo1 = fm[3] ? MONTHS[fm[3].toLowerCase()]
      : fm[1] ? MONTHS[fm[1].toLowerCase()]
      : m2;
    if (m2 != null && mo1 != null) {
      // Yearless windows straddling Dec/Jan: the end month resolves to the
      // occurrence nearest the publication date (published a few days after
      // fieldwork end, 0–10d lag enforced downstream).
      if (!fm[6] && pubIso) {
        const cand = [y2 - 1, y2, y2 + 1].map((y) => iso(y, m2, d2))
          .sort((a, b) => Math.abs(new Date(a) - new Date(pubIso)) - Math.abs(new Date(b) - new Date(pubIso)));
        y2 = +cand[0].slice(0, 4);
      }
      date = iso(y2, m2, d2);
      let yr1 = y2;
      if (mo1 > m2) yr1 = y2 - 1;
      dateStart = iso(yr1, mo1, +fm[2]);
    }
  }
  if (!date) return null;

  // Datawrapper charts: VI + satisfaction (+optional ppm), rev pinned as embedded.
  const ids = [...new Set([...html.matchAll(/datawrapper\.dwcdn\.net\/([A-Za-z0-9]+)\/(\d+)/g)]
    .map((m) => `${m[1]}/${m[2]}`))];
  const era = olFor(date) ?? LEADERS.ols[LEADERS.ols.length - 1];
  let vi = null, sat = null, ppmChart = null;
  const charts = {};
  // chart pulls three at a time; the parse below still walks them in embed
  // order, so ??= first-match precedence (vi > sat > ppm) and a failure
  // throwing at its chart behave exactly as the serial walk did
  const pulled = await pool(ids, 3, (cid) =>
    chartRows(`https://datawrapper.dwcdn.net/${cid}/dataset.csv`).then((rows) => ({ rows }), (error) => ({ error })));
  ids.forEach((cid, i) => {
    if (pulled[i].error) throw pulled[i].error;
    const rows = pulled[i].rows;
    charts[cid] = rows;
    vi ??= parseVi(rows);
    sat ??= parseSatisfaction(rows, era.surname);
    ppmChart ??= parsePpmChart(rows, era.surname);
  });
  if (!vi) return null;

  // ppm prose fallback ("leading 44% to 35%" or "leading 44% versus 35%"
  // after the names). Only used when no ppm chart is embedded.
  let ppmA = ppmChart?.ppmA ?? null, ppmO = ppmChart?.ppmO ?? null;
  if (ppmA == null || ppmO == null) {
    const s = txt.match(/preferred Prime Minister[^.]{0,240}?(\d{1,2})\s*%\s*(?:to|versus|vs\.?|–|-)\s*(\d{1,2})\s*%/i);
    if (s) { ppmA = ppmA ?? +s[1]; ppmO = ppmO ?? +s[2]; }
  }

  return { url, id, date, dateStart, sample, published, vi, sat, ppmA, ppmO, charts };
}

// ---------------------------------------------------------------- guard
// requirePublished/requireTpp hold for yougov.com releases; fallback waves
// may legitimately lack a publish timestamp (Wikipedia-only) or a 2PP.
function guard(rec, { requirePublished = true, requireTpp = true, spanMin = 1, requireSample = true } = {}) {
  const errs = [];
  const check = (n, ok) => { if (!ok) errs.push(n); };
  const { vi, sat } = rec;
  const core = { date: rec.date, dateStart: rec.dateStart, ...(requireSample ? { sample: rec.sample } : {}) };
  if (requirePublished) core.published = rec.published;
  for (const [k, v] of Object.entries(core))
    if (v == null) errs.push(`missing ${k}`);
  const viReq = ["alp", "lnp", "grn", "onp", "ind"];
  if (requireTpp) viReq.push("tpp_alp", "tpp_lnp");
  for (const k of viReq) if (vi[k] == null) errs.push(`missing ${k}`);
  if (vi.ind == null && vi.oth == null) errs.push("missing others bucket");
  for (const k of ["alp", "lnp", "grn", "onp", "ind", "oth"])
    if (vi[k] != null) check(`${k}=${vi[k]} in 1–70`, vi[k] >= 1 && vi[k] <= 70);
  const parts = [vi.alp, vi.lnp, vi.grn, vi.onp, vi.ind, vi.oth].filter((v) => v != null);
  if (parts.length >= 5) {
    const sum = Math.round(parts.reduce((a, b) => a + b, 0) * 10) / 10;
    check(`primaries Σ=${sum} ~100`, Math.abs(sum - 100) <= 1.5);
  }
  if (vi.tpp_alp != null && vi.tpp_lnp != null)
    check(`2pp Σ=${(vi.tpp_alp + vi.tpp_lnp).toFixed(1)} ~100`, Math.abs(vi.tpp_alp + vi.tpp_lnp - 100) <= 1);
  if (rec.ppmA != null) check(`ppmA=${rec.ppmA} in 15–80`, rec.ppmA >= 15 && rec.ppmA <= 80);
  if (rec.ppmO != null) check(`ppmO=${rec.ppmO} in 5–70`, rec.ppmO >= 5 && rec.ppmO <= 70);
  if (rec.ppmA != null && rec.ppmA === rec.ppmO) errs.push(`ppm tie ${rec.ppmA}/${rec.ppmO} — parse suspect`);
  if (rec.ppmHan != null) check(`ppmHan=${rec.ppmHan} in 15–90`, rec.ppmHan >= 15 && rec.ppmHan <= 90);
  if (rec.ppmHanOpp != null) check(`ppmHan other=${rec.ppmHanOpp} in 5–70`, rec.ppmHanOpp >= 5 && rec.ppmHanOpp <= 70);
  if (rec.altAlp != null) check(`alt TPP ALP=${rec.altAlp} in 25–90`, rec.altAlp >= 25 && rec.altAlp <= 90);
  if (rec.altOnp != null) check(`alt TPP ONP=${rec.altOnp} in 10–75`, rec.altOnp >= 10 && rec.altOnp <= 75);
  if (rec.altAlp != null && rec.altOnp != null)
    check(`alt TPP Σ=${(rec.altAlp + rec.altOnp).toFixed(1)} ~100`, Math.abs(rec.altAlp + rec.altOnp - 100) <= 1.5);
  if (sat) {
    for (const [k, v] of Object.entries({ pmNet: sat.pmNet, oppNet: sat.oppNet })) if (v != null) check(`${k}=${v} in −80..80`, v >= -80 && v <= 80);
  }
  check(`date ${rec.date} not future`, rec.date <= today());
  const span = (new Date(rec.date) - new Date(rec.dateStart)) / DAY;
  check(`field span ${span}d in ${spanMin}–14`, span >= spanMin && span <= 14);
  if (rec.published) {
    const lag = (new Date(rec.published.slice(0, 10)) - new Date(rec.date)) / DAY;
    check(`release lag ${lag}d in 0–10`, lag >= 0 && lag <= 10);
  }
  if (rec.date < LEADERS.pm.from) errs.push("pre-Albanese-era date");
  if (rec.sample != null) check(`sample=${rec.sample} in 1000–2500`, rec.sample >= 1000 && rec.sample <= 2500);
  return errs;
}

// ------------------------------------------------------ Wikipedia fallback
// Parse the federal VI table's wikitext into wave records as a stand-in for
// waves YouGov never releases on yougov.com. A poll's TPP-vs-Coalition triple
// sits at the end of its own chunk (rowspan=2 layouts) or trailing the
// primaries (single-row 2025-era layout); the continuation chunk (TPP vs
// PHON) and non-VI tables are ignored. Only [[YouGov]] rows count; MRP rows
// are excluded.
const wikiMonth = (s) => MONTHS[s.toLowerCase().replace(/\.$/, "")] ?? null;
function parseWikiDate(cell, fallbackYear) {
  // Editors type fieldwork dates in half a dozen ways, and the Oct 2026
  // section-sweep introduced most of them in one table: ordinals ("7th
  // Apr"), a comma before the year ("15–21 Sept, 2026"), a duplicated year
  // ("29 Sept–6 Oct 2026, 2026") and month-lead ranges ("Feb 3–10 2026",
  // "May 26 – Jun 2 2026"). Tidy those, then match the wikitext-canonical
  // day-lead shapes and finally the month-lead ones.
  const s = cell
    .replace(/\[\[|\]\]/g, "")
    .replace(/\b(\d{1,2})(st|nd|rd|th)\b/gi, "$1")
    .replace(/,\s*(\d{4})\b/g, " $1")
    .replace(/(\b(?:19|20)\d\d)\s+\1\b/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  let m = s.match(/^(\d{1,2})\s*(?:([A-Za-z]{3,9})\.?)?\s*[–—-]\s*(\d{1,2})\s+([A-Za-z]{3,9})\.?(?:\s+(\d{4}))?$/);
  if (!m) {
    m = s.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\.?(?:\s+(\d{4}))?$/);
    if (!m) {
      m = s.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2})\s*[–—-]\s*(?:([A-Za-z]{3,9})\.?\s+)?(\d{1,2})(?:\s+(\d{4}))?$/);
      if (!m) return null;
      const m2 = wikiMonth(m[3] ?? m[1]), m1 = wikiMonth(m[1]);
      const y2 = m[5] ? +m[5] : fallbackYear;
      if (m1 == null || m2 == null || y2 == null) return null;
      return { date: iso(y2, m2, +m[4]), dateStart: iso(m1 > m2 ? y2 - 1 : y2, m1, +m[2]) };
    }
    const mo = wikiMonth(m[2]), d = +m[1], y = m[3] ? +m[3] : fallbackYear;
    if (mo == null || y == null) return null;
    const dt = iso(y, mo, d);
    return { date: dt, dateStart: dt };
  }
  const m2 = wikiMonth(m[4]), m1 = m[2] ? wikiMonth(m[2]) : m2;
  const y2 = m[5] ? +m[5] : fallbackYear;
  if (m1 == null || m2 == null || y2 == null) return null;
  return { date: iso(y2, m2, +m[3]), dateStart: iso(m1 > m2 ? y2 - 1 : y2, m1, +m[1]) };
}

// Cell content = text after the final "|" (attributes precede it); refs and
// templates, which contain pipes, are stripped beforehand — except
// {{nowrap|…}}, which merely protects its contents (the subpopulation tables
// wrap date cells in it since Oct 2026) and is unwrapped rather than
// dropped. Citation data (url, client) must be harvested from the raw chunk
// before this runs.
function wikiCells(chunk) {
  const t = chunk
    .replace(/<ref[^>]*\/>/g, " ")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, " ")
    .replace(/\{\{nowrap\|([^{}]*)\}\}/gi, "$1")
    .replace(/\{\{[^{}]*\}\}/g, " ")
    .replace(/\{\{[^{}]*\}\}/g, " ");
  const cells = [];
  for (const l of t.split("\n")) {
    const c = l.match(/^([|!])(.*)$/);
    if (!c) continue;
    const pipe = c[2].lastIndexOf("|");
    cells.push({ hdr: c[1] === "!", content: (pipe >= 0 ? c[2].slice(pipe + 1) : c[2]).trim() });
  }
  return cells;
}

const near100 = (sum) => Math.abs(sum - 100) <= 2.5;
const WIKI_PCT = /^'{0,3}(\d{1,2}(?:\.\d{1,2})?)%'{0,3}$/;

/* Named {{efn}} footnotes live page-wide: the FIRST use carries the body
   ("{{efn|name=6ind6oth|6% Independent and 6% Other}}"), every later use is
   an elided "{{efn|name=6ind6oth}}" with no body. A row's chunk therefore
   sees elided references only — the split figures the row needs sit in a
   DIFFERENT row's chunk. Inventory the whole wikitext once so a chunk can
   resolve its elided names. Both "{{efn|name=x|body}}" and
   "{{efn|body|name=x}}" orders occur; an unnamed body's row can also be
   read from the machine name itself ("5ind6oth" = 5 ind, 6 oth), verified
   by the printed row's own sum before use. */
function wikiEfns(text) {
  const map = new Map();
  for (const m of text.matchAll(/\{\{efn\|([^{}]*)\}\}/gi)) {
    const parts = m[1].split("|").map((p) => p.trim());
    let name = null;
    const body = [];
    for (const p of parts) {
      const nm = p.match(/^name\s*=\s*(.+)$/i);
      if (nm) name = nm[1].trim();
      else body.push(p);
    }
    if (name && body.length && !map.has(name.toLowerCase())) map.set(name.toLowerCase(), body.join("|"));
  }
  return (name) => map.get(name.toLowerCase()) ?? null;
}

// The ind/oth split carried by ONE efn body ("6% Independent … 5% Other").
function othersSplitFromBody(body) {
  const indM = body.match(/(\d{1,2}(?:\.\d)?)%\s*(?:\[\[[^\]]*Independent[^\]]*\]\]|Independents?)/i);
  if (!indM) return null;
  const ind = parseFloat(indM[1]);
  let oth = 0, any = false;
  for (const m of body.matchAll(/(\d{1,2}(?:\.\d)?)%\s*(?:\[\[Community Strong Australia[^\]]*\]\]|CSA\b|Others?\b)/gi)) { oth += parseFloat(m[1]); any = true; }
  return any ? { ind, oth: Math.round(oth * 10) / 10 } : { ind, oth: null };
}

/* The Others cell's footnote, where the table carries one: since Sep 2026
   Wikipedia prints ONE "Others" column and moves the split into an efn —
   "7% [[Independent politicians in Australia|Independent]], 2% [[Community
   Strong Australia]] and 5% Other". Tracker convention for this series is
   ind = Independents, oth = everything else (CSA + Other), so the footnote
   is read off the RAW chunk before wikiCells strips templates. efns
   resolves the elided names (see wikiEfns); as a last resort the name's
   own digits ("5ind6oth") supply the split, always verified against the
   printed Others cell at wikiPrims. */
function wikiOthersSplit(chunk, efns = null) {
  const inline = chunk.match(/\{\{efn\|[^{}]*?(\d{1,2}(?:\.\d)?)%\s*(?:\[\[[^\]]*Independent[^\]]*\]\]|Independents?)[^{}]*\}\}/i);
  if (inline) {
    const ind = parseFloat(inline[1]);
    let oth = 0, any = false;
    for (const m of inline[0].matchAll(/(\d{1,2}(?:\.\d)?)%\s*(?:\[\[Community Strong Australia[^\]]*\]\]|CSA\b|Others?\b)/gi)) { oth += parseFloat(m[1]); any = true; }
    if (any) return { ind, oth: Math.round(oth * 10) / 10 };
    return { ind, oth: null };
  }
  if (efns) {
    for (const m of chunk.matchAll(/\{\{efn\|name\s*=\s*([^|}]+)\s*\}\}/gi)) {
      const body = efns(m[1]);
      const split = body ? othersSplitFromBody(body) : null;
      if (split) return split;
      const digits = m[1].match(/^(\d{1,2}(?:\.\d)?)ind(\d{1,2}(?:\.\d)?)oth$/i);
      if (digits) return { ind: parseFloat(digits[1]), oth: parseFloat(digits[2]) };
    }
  }
  return null;
}

// Since Oct 2026 the table splits the Coalition vote into LIB and NAT
// columns; polls whose print excludes LNP (Qld) carry its share in an efn
// on the LIB cell — "{{efn|name=4lnp|4% for the [[Liberal National Party of
// Queensland]] vote distributed between both Liberal and National}}". The
// coalition total is LIB + NAT + that share (polls.json canon checks it:
// 2026-01-27 20 = 14+2+4). Body text beats the name slug; both are verified
// by the row sum at wikiPrims.
function wikiLnpQld(chunk, efns = null) {
  const body = chunk.match(/\{\{efn\|[^{}]*?(\d{1,2}(?:\.\d)?)% for the \[\[Liberal National Party/i)
    ?? chunk.match(/\{\{efn\|[^{}]*?(\d{1,2}(?:\.\d)?)% for the .*?Liberal National Party/i);
  if (body) return parseFloat(body[1]);
  for (const m of chunk.matchAll(/\{\{efn\|name\s*=\s*([^|}]+)\s*\}\}/gi)) {
    if (efns) {
      const b = efns(m[1]);
      const bm = b && b.match(/(\d{1,2}(?:\.\d)?)%\s+(?:for the )?(?:\[\[[^\]]*\]\]\s*)*of Queensland/i);
      if (bm) return parseFloat(bm[1]);
    }
    const digits = m[1].match(/^(\d{1,2}(?:\.\d)?)lnp$/i);
    if (digits) return parseFloat(digits[1]);
  }
  return 0;
}

// Legacy rows fold undecideds into the Others cell, noted as
// "{{efn|name=und7|7% undecided}}" — 2025-09-30 canon keeps the printed 14
// (34+27+12+12+8+14 = 107; the 7 means the decided share sums 100).
function wikiUndecided(chunk, efns = null) {
  const inline = chunk.match(/\{\{efn\|[^{}]*?(\d{1,2}(?:\.\d)?)%\s*[Uu]ndecided[^{}]*\}\}/i);
  if (inline) return parseFloat(inline[1]);
  for (const m of chunk.matchAll(/\{\{efn\|name\s*=\s*([^|}]+)\s*\}\}/gi)) {
    if (efns) {
      const b = efns(m[1]);
      const bm = b && b.match(/(\d{1,2}(?:\.\d)?)%\s*[Uu]ndecided/i);
      if (bm) return parseFloat(bm[1]);
    }
    const digits = m[1].match(/^und(\d{1,2}(?:\.\d)?)$/i);
    if (digits) return parseFloat(digits[1]);
  }
  return 0;
}

// The Coalition shares one colspan cell in this series (form A: six
// primary cells, IND and OTH separate — the layout until Sep 2026); tolerate
// pollsters' lib/lnp/nat triple (form B); since Sep 2026 form C: FIVE
// cells with IND+OTH merged into "Others", split by footnote
// (wikiOthersSplit); and since Oct 2026 form D: SIX cells with the Coalition
// SPLIT into LIB and NAT columns ("Others" still merged + footnote), plus a
// 3-column 2PP block (the third column is the ALP-v-ONP continuation row —
// the first two 2PP cells remain the ALP-v-Coalition pair). Form D needs
// the split evidence (the merged Others footnote) to fire, so a legacy
// six-cell row keeps reading as form A. The LNP (Qld) share, when the
// pollster's print excludes it, rides an efn on the LIB cell (wikiLnpQld)
// and joins the coalition total; a legacy row carrying undecided inside
// Others reads as form A with the undecided share backing off the sum.
// extras = {split, lnpq, und} from the chunk's efns.
function wikiPrims(tokens, extras = {}) {
  const { split = null, lnpq = 0, und = 0 } = extras;
  if (tokens.length >= 5) {
    const p = tokens.slice(0, 5);
    if (p.every((v) => v != null) && near100(p.reduce((a, b) => a + b, 0))) {
      const others = p[4];
      const ok = split && split.ind != null && split.oth != null && Math.abs(split.ind + split.oth - others) <= 0.6;
      return { alp: p[0], lnp: p[1], grn: p[2], onp: p[3], ind: ok ? split.ind : null, oth: ok ? split.oth : others, used: 5 };
    }
  }
  if (tokens.length >= 6) {
    const p = tokens.slice(0, 6);
    if (p.every((v) => v != null)) {
      const raw = p.reduce((a, b) => a + b, 0);
      // form D: ALP LIB NAT GRN ONP OTH(merged, efn-split) — lnp = LIB+NAT+lnpQ
      if (split && split.ind != null && split.oth != null && Math.abs(split.ind + split.oth - p[5]) <= 0.6) {
        const lnp = Math.round((p[1] + p[2] + lnpq) * 10) / 10;
        if (near100(p[0] + lnp + p[3] + p[4] + p[5]))
          return { alp: p[0], lnp, grn: p[3], onp: p[4], ind: split.ind, oth: split.oth, used: 6 };
      }
      // form A: ALP LNP GRN ONP IND OTH as printed (und covers legacy rows
      // whose Others cell still folds in the undecided share)
      if (near100(raw) || (und > 0 && near100(raw - und)))
        return { alp: p[0], lnp: p[1], grn: p[2], onp: p[3], ind: p[4], oth: p[5], used: 6 };
    }
  }
  if (tokens.length >= 8) {
    const coal = tokens.slice(1, 4).filter((v) => v != null);
    const rest = tokens.slice(4, 8);
    if (tokens[0] != null && coal.length && rest.every((v) => v != null)) {
      const lnp = Math.round(coal.reduce((a, b) => a + b, 0) * 10) / 10;
      if (near100(tokens[0] + lnp + rest.reduce((a, b) => a + b, 0)))
        return { alp: tokens[0], lnp, grn: rest[0], onp: rest[1], ind: rest[2], oth: rest[3], used: 8 };
    }
  }
  return null;
}

function waveFromCells(cells, extras = {}) {
  const si = cells.findIndex((c) => !c.hdr && /^\d[\d,]{2,}$/.test(c.content));
  if (si < 0) return { fail: "no sample cell" };
  const sample = +cells[si].content.replace(/,/g, "");
  const tokens = [];
  for (const c of cells.slice(si + 1)) {
    const m = c.content.match(WIKI_PCT);
    if (m) tokens.push(parseFloat(m[1]));
    else if (c.content === "") tokens.push(null); // voids where templates sat
    else return { fail: `unexpected cell "${c.content.slice(0, 40)}"` };
    if (tokens.length >= 11) break;
  }
  const prims = wikiPrims(tokens, extras);
  if (!prims) return { fail: `primaries don't sum ~100 [${tokens.join(",")}]` };
  const [ta, tb] = tokens.slice(prims.used, prims.used + 2);
  const tpp = ta != null && tb != null && Math.abs(ta + tb - 100) <= 2
    ? { tpp_alp: ta, tpp_lnp: tb }
    : { tpp_alp: null, tpp_lnp: null };
  const { used, ...vi } = prims;
  return { sample, vi: { ...vi, ...tpp } };
}

function parseWikiYouGov(text) {
  const out = [], unparsed = [];
  const efns = wikiEfns(text);
  let year = null, inVi = false;
  for (const chunk of text.split(/^\|-[^\n]*$/m)) {
    for (const h of chunk.matchAll(/^={2,4}\s*([^=]+?)\s*={2,4}\s*$/gm)) {
      const y = h[1].match(/\b(20\d\d)\b/);
      if (y) year = +y[1];
    }
    if (/\{\|/.test(chunk)) inVi = /Primary vote/i.test(chunk) && /2PP|Two-party.preferred/i.test(chunk);
    else if (/\|\}/.test(chunk)) inVi = false;
    if (!inVi || !/\[\[YouGov\]\]/.test(chunk) || /\bMRP\b/.test(chunk)) continue;
    const um = chunk.match(/\|\s*url\s*=\s*(https?:\/\/[^\s|}\]]+)/);
    const bm = chunk.match(/\[(https?:\/\/[^\s\]]+)\s/);
    let url = um?.[1] ?? bm?.[1] ?? null;
    if (url && /wikipedia\.org/.test(url)) url = null;
    const cm = chunk.match(/\[\S+\s+''([^'']{3,40})''\]/);
    const clientTxt = `${cm?.[1] ?? ""} ${um?.[1] ?? ""}`;
    const client = /australia[ -]?institute/i.test(clientTxt) ? "Australia Inst." : "News24";
    const cells = wikiCells(chunk);
    // the fieldwork cell was a `!` header cell until Sep 2026 and is a
    // rowspan data cell since — either kind, first one that parses
    const dd = cells.find((c) => parseWikiDate(c.content, year));
    if (!dd) { unparsed.push("no parseable date cell"); continue; }
    const fw = parseWikiDate(dd.content, year);
    const w = waveFromCells(cells, {
      split: wikiOthersSplit(chunk, efns),
      lnpq: wikiLnpQld(chunk, efns),
      und: wikiUndecided(chunk, efns),
    });
    if (w.fail) { unparsed.push(`${fw.date}: ${w.fail}`); continue; }
    out.push({ ...fw, sample: w.sample, url, client, vi: w.vi });
  }
  const seen = new Set(), waves = [];
  for (const w of out) if (!seen.has(w.date)) { seen.add(w.date); waves.push(w); }
  // The page repeats each house across subpopulation tables (by gender, age,
  // generation, language) that carry no sample column, so a wave read
  // perfectly from the voting-intention table also lands here as "no sample
  // cell" from half a dozen others. Reporting those as failures buries a real
  // one: every recent wave sat in `unparsed` while every recent wave had in
  // fact been parsed correctly. Keep only dates we genuinely never got.
  const got = new Set(waves.map((w) => w.date));
  const realFails = unparsed.filter((u) => {
    const d = /^(\d{4}-\d{2}-\d{2}):/.exec(u);
    return !d || !got.has(d[1]);
  });
  return { waves, unparsed: realFails };
}

// A News24 merge blocked by a cross-source conflict: the article's
// publication stamp is transfer-state metadata, not a checked figure, so it
// still lands (the All-polls "eff. TBC" gate keys off it — the 2026-10-06
// wave lost both to an oth/OL-net conflict). An existing row takes the stamp
// and NOTHING else: the conflict is exactly the case where Wikipedia's
// figures may be the wrong side, so they must not overwrite the row. A new
// wave still files from Wikipedia, as before, now carrying the stamp. A
// stamp dated before the fieldwork ends is a misread and is dropped.
function n24ConflictPlan({ existing, wave, articlePublished }) {
  const ok = typeof articlePublished === "string" && articlePublished.slice(0, 10) >= wave.date;
  if (existing) return { fileWave: false, stamp: !existing.published && ok ? articlePublished : null };
  return { fileWave: true, stamp: !wave.published && ok ? articlePublished : null };
}

// A source record's section a person filled by hand carries a `note`
// (the 2026-10-06 PPM, entered from the owner when the embed was stale);
// a re-run that rewrites the record keeps those sections as they are.
function n24KeepHand(oldText, newText) {
  let o, n;
  try { o = JSON.parse(oldText); n = JSON.parse(newText); } catch { return newText; }
  let kept = false;
  for (const [k, v] of Object.entries(o ?? {}))
    if (v && typeof v === "object" && typeof v.note === "string") { n[k] = v; kept = true; }
  return kept ? JSON.stringify(n, null, 2) + "\n" : newText;
}
const readOr = (f) => { try { return readFileSync(f, "utf8"); } catch { return null; } };

// --------------------------------------------------------------- entry
// N24_LIB=1: import the parsers and guards (tests, the layout healer's
// acceptance step) without running the extraction.
export { parseWikiYouGov, wikiOthersSplit, wikiEfns, wikiLnpQld, wikiUndecided, waveFromCells, wikiCells, guard, n24ConflictPlan, n24KeepHand, n24Prefer, n24PrevWave, news24Sat, parseSatisfaction, needsRestamp, restampProvisional, WIKI_RAW };
if (!process.env.N24_LIB) {
const status = { changed: false, check: CHECK, added: [], skipped_existing: [], candidates: [], releaseFilled: [], warnings: [] };

if (NEWS24_OF) { // dev oracle: parse one News24 article, print the record, exit
  const art = await fetchNews24Article(NEWS24_OF);
  if (!art.html) { console.error("News24 fetch failed: set NEWSIE_CHROME=1 or N24_NEWS24_FILE"); process.exit(1); }
  const rec = parseNews24Article(art.html, NEWS24_OF);
  if (!rec) { console.error("not a News24 Pulse / YouGov federal-poll article"); process.exit(1); }
  const { ig, problems, notes, warnings } = await infogramEnrichNews24(art.html, rec, rec,
    (d) => d && n24PrevWave(JSON.parse(readFileSync(OUT, "utf8")), d));
  console.log(JSON.stringify({
    url: rec.url, via: art.via, date: rec.date, dateStart: rec.dateStart, sample: rec.sample,
    published: rec.published, vi: rec.vi, sat: rec.sat,
    ppmA: rec.ppmA, ppmO: rec.ppmO, ppmHan: rec.ppmHan, ppmHanOpp: rec.ppmHanOpp,
    altAlp: rec.altAlp, altOnp: rec.altOnp,
    infogram: ig, igProblems: problems, igNotes: notes, igWarnings: warnings,
  }, null, 2));
  process.exit(0);
}

if (URL_OF) { // dev oracle: parse one article, print the record, exit
  const id = +(URL_OF.match(/articles\/(\d+)/) ?? [])[1];
  const rec = await parseArticle(URL_OF, id || 0);
  if (!rec) { console.error("not a YouGov Public Data federal-poll article"); process.exit(1); }
  console.log(JSON.stringify({ url: rec.url, date: rec.date, dateStart: rec.dateStart, sample: rec.sample, published: rec.published, vi: rec.vi, sat: rec.sat, ppmA: rec.ppmA, ppmO: rec.ppmO }, null, 2));
  process.exit(0);
}

try {
  const orig = readFileSync(OUT, "utf8");
  const D = JSON.parse(orig);
  const ygDates = new Set(D.polls.filter((p) => p.pollster === "YouGov").map((p) => p.date));
  const latestYg = [...ygDates].sort().pop();
  const youGovByDate = new Map(D.polls.filter((p) => p.pollster === "YouGov").map((p) => [p.date, p]));
  // Waves still waiting on a self-release link (releaseUrl absent, source not
  // already a yougov.com release): keep RSS candidates this old alive so a
  // release published after the wave landed gets backfilled — mirror of the
  // RedBridge extractor's filledRelease logic.
  const fillableFloor = [...youGovByDate.values()]
    .filter((p) => !p.releaseUrl && !(p.url ?? "").startsWith("https://yougov.com/"))
    .map((p) => p.date).sort()[0];

  const rss = (await fetchText(RSS)).text;
  const items = [];
  for (const m of rss.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const b = m[1];
    const title = b.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>/)?.[1]?.trim();
    const link = b.match(/<link>(https:\/\/yougov\.com\/articles\/[^<]+)<\/link>/)?.[1]?.trim();
    const pubIso = b.match(/<pubDate>([^<]+)<\/pubDate>/)?.[1];
    if (!title || !link) continue;
    if (!TITLE_HIT.test(title) || TITLE_MISS.test(title)) continue;
    items.push({ title, link, pubIso: pubIso ? dateIso(new Date(pubIso)) : null });
  }
  // A wave publishes within days of fieldwork end; the RSS item's pubDate
  // pre-screen drops articles older than the latest known wave — unless a
  // canon wave still lacks its releaseUrl (releases are occasional and can
  // post-date the wave, which usually lands via the Wikipedia path first).
  const cands = items.filter((i) =>
    !i.pubIso || i.pubIso >= (latestYg ?? "") || (fillableFloor && i.pubIso >= fillableFloor));

  const recs = [];
  const seen = new Set();
  const work = [];
  for (const it of cands) {
    const id = +(it.link.match(/articles\/(\d+)/) ?? [])[1];
    if (!id || seen.has(id)) continue;
    seen.add(id);
    work.push({ it, id });
  }
  // articles read two at a time; status records are replayed in candidate
  // order below, so the STATUS JSON a run emits stays deterministic
  const pulled = await pool(work, 2, async ({ it, id }) => {
    try { return { rec: await parseArticle(it.link, id) }; }
    catch (e) { return { note: `N24_NOTE fetch/parse failed ${it.link}: ${e.message}` }; }
  });
  for (let i = 0; i < work.length; i++) {
    const { it } = work[i], p = pulled[i];
    status.candidates.push(it.title.slice(0, 90));
    if (p.note) { console.error(p.note); continue; }
    if (!p.rec) continue; // not the federal Public Data series
    status.candidates.push(`  -> parsed ${p.rec.date}`);
    recs.push(p.rec);
  }

  // Witness dates the APC statement overruled are canonicalised before any
  // match or write (WITNESS_DATE_FIX / WITNESS_START_FIX) — otherwise News24's
  // unrevised page would re-file the wave under its own stated window next run.
  for (const rec of recs) {
    const c = canonWaveDate(rec.date);
    if (c !== rec.date) {
      console.error(`N24_NOTE witness fieldwork end ${rec.date} filed as ${c} (APC statement is the fieldwork authority)`);
      rec.date = c;
    }
    const start = canonWaveStart(rec.dateStart);
    if (start !== rec.dateStart) {
      console.error(`N24_NOTE witness fieldwork start ${rec.dateStart} filed as ${start} (APC statement is the fieldwork authority)`);
      rec.dateStart = start;
    }
  }

  const guardFails = [];
  const newPolls = [], newPpm = [], newAppr = [], newAlt = [], newPpmH = [], sources = [];
  for (const rec of recs.sort((a, b) => (a.date < b.date ? -1 : 1))) {
    if (ygDates.has(rec.date)) {
      status.skipped_existing.push(rec.date);
      const hit = youGovByDate.get(rec.date);
      if (hit && !hit.releaseUrl && hit.url !== rec.url) {
        hit.releaseUrl = rec.url;
        status.releaseFilled.push(rec.date);
      }
      continue;
    }
    const errs = guard(rec);
    if (errs.length) { guardFails.push(`${rec.date}: ${errs.join(" | ")}`); continue; }
    const era = olFor(rec.date);
    newPolls.push({
      date: rec.date, published: rec.published, dateStart: rec.dateStart,
      pollster: "YouGov", client: "News24", sample: rec.sample,
      alp: rec.vi.alp, lnp: rec.vi.lnp, grn: rec.vi.grn, onp: rec.vi.onp,
      ind: rec.vi.ind, oth: rec.vi.oth,
      tpp_alp: rec.vi.tpp_alp, tpp_lnp: rec.vi.tpp_lnp, url: rec.url,
    });
    if (rec.ppmA != null && rec.ppmO != null)
      newPpm.push({ date: rec.date, firm: "YouGov", alb: rec.ppmA, opp: rec.ppmO, oppName: era?.oppName ?? null, han: null, extra: null });
    if (rec.sat) {
      newAppr.push({
        date: rec.date, firm: "YouGov", alb: rec.sat.pmNet, opp: rec.sat.oppNet,
        oppName: era?.oppName ?? null, han: null,
        detail: {
          alb: { app: rec.sat.pmApp, dis: rec.sat.pmDis },
          opp: { app: rec.sat.oppApp, dis: rec.sat.oppDis },
        },
      });
    }
    sources.push({
      date: rec.date, file: `release-${rec.date}.json`,
      json: JSON.stringify({
        url: rec.url, id: rec.id, published: rec.published,
        fieldwork: { date: rec.date, dateStart: rec.dateStart, sample: rec.sample },
        vi: rec.vi, satisfaction: rec.sat, ppm: { alb: rec.ppmA, opp: rec.ppmO },
      }, null, 2) + "\n",
    });
    status.added.push({ date: rec.date, primaries: `${rec.vi.alp}/${rec.vi.lnp}/${rec.vi.grn}/${rec.vi.onp}/${rec.vi.ind}`, tpp: `${rec.vi.tpp_alp}/${rec.vi.tpp_lnp}`, ppm: rec.ppmA == null ? null : `${rec.ppmA}/${rec.ppmO}`, pmNet: rec.sat?.pmNet ?? null, oppNet: rec.sat?.oppNet ?? null });
  }

  // Adjudicated cross-source disagreements: exact `date|problem` strings a
  // human has verified against the source text (the live embed tables and
  // the article prose) and ruled for the higher-precedence figure. They
  // stop their own wave from re-blocking; any disagreement not listed here
  // — a different wave, different figure, different values — still blocks.
  // 2026-10-06 OL net: News24's Taylor sentence is self-contradictory
  // ("all-time low of -16 per cent, with 31 per cent satisfied and 51 per
  // cent dissatisfied" — 31−51=−20, not −16); the Infogram approvals table
  // (taylor 34/51/15, albanese 33/61/6, both Σ=100, leader-named rows) is
  // the authoritative record, and the embed has precedence over prose.
  // (The 2026-10-06 OL-net entry retired once n24Prefer took self-
  // contradicting prose as the embed's case; the set stays for the next.)
  // 2026-10-20 caption drift: the ppm and unemployment-expectations
  // projects carry a stale October 6 start caption (News24 re-saves
  // projects under today's title — its documented habit). The wave's other
  // three windowed embeds (crosstab, 2PP Labor v One Nation, approvals) all
  // carry October 13-20, matching Wikipedia's row and the house's
  // fortnightly seven-day cadence (Sep 29-Oct 6, then Oct 13-20). The ppm
  // FIGURES are fresh — Taylor 41/20/39 and Hanson 50/8/42 against the
  // 6 Oct wave's filed 40/19/39 and 50/-/40 — so this is a caption
  // mis-stamp on two projects, not stale data or a real window dispute; the
  // wave keeps Wikipedia's Oct 13-20 fieldwork window.
  const N24_ADJUDICATED = new Set([
    "2026-10-20|caption window drift: 2026-10-06 (_/eV94Fuhrp3iWc2qYhN6U) != 2026-10-13",
    "2026-10-20|caption window drift: 2026-10-06 (_/yUQea8IIbSHL6pdQOURK) != 2026-10-13",
    // 2026-12-01: the same slip on the one ppm project (titled 01122026,
    // captioned 10-17 November). Its figures are this wave's: the article
    // gives Taylor 45-37, and Albanese's lead over Hanson cut to six points.
    "2026-12-01|caption window drift: 2026-11-10 (_/vUBzZiZSHbK7H2gSNUYQ) != 2026-11-24",
    "2026-12-01|caption window drift: 2026-11-17 (_/vUBzZiZSHbK7H2gSNUYQ) != 2026-12-01",
  ]);
  // Fallback: waves YouGov never released on yougov.com. Wikipedia discovers
  // the wave and its canonical article URL; with NEWSIE_CHROME=1, News24 then
  // enriches that wave before Wikipedia fills the fields News24 omits.
  status.fallback = { source: "wikipedia", checked: 0, added: [], skipped_existing: 0, unparsed: [] };
  status.news24 = {
    enabled: !!(process.env.NEWSIE_CHROME || NEWS24_FILE),
    attempted: 0, enriched: [], skipped: [], problems: [], adjudicated: [], stamped: [],
    sources: {}, // date -> "anon"|"chrome"|"file" (which leg served the article DOM)
    infogram: {}, // date -> {ids, kinds, problems}
  };
  try {
    let waves = [], unparsed = [];
    try {
      const wikiText = WIKI_FILE ? readFileSync(WIKI_FILE, "utf8") : (await fetchText(WIKI_RAW, { ua: WIKI_UA })).text;
      ({ waves, unparsed } = parseWikiYouGov(wikiText));
    } catch (e) {
      console.error(`N24_NOTE Wikipedia unavailable (${e.message}) — News24 Pulse discovery only`);
      status.fallback.wikiError = String(e?.message || e);
    }
    const pulseNotes = [];
    const pulse = await pulseWaves(D, waves, pulseNotes, status.warnings);
    for (const n of pulseNotes) console.error(`N24_NOTE ${n}`);
    status.fallback.pulse = pulse.map((w) => w.date);
    waves = [...waves, ...pulse].filter((w) => !isPooledRelease(D.polls, w));
    // same witness-date canonicalisation as the RSS lane — Wikipedia and the
    // Pulse page both still carry the wave's unrevised window
    for (const w of waves) {
      const c = canonWaveDate(w.date);
      if (c !== w.date) {
        console.error(`N24_NOTE witness fieldwork end ${w.date} filed as ${c} (APC statement is the fieldwork authority)`);
        w.date = c;
      }
      const start = canonWaveStart(w.dateStart);
      if (start !== w.dateStart) {
        console.error(`N24_NOTE witness fieldwork start ${w.dateStart} filed as ${start} (APC statement is the fieldwork authority)`);
        w.dateStart = start;
      }
    }
    if (WIKI_DEBUG) console.error("N24_WIKI " + JSON.stringify(waves));
    status.fallback.checked = waves.length;
    status.fallback.unparsed = unparsed.slice(0, 10);
    status.news24.upgraded = [];
    const existingByDate = new Map(D.polls.filter((p) => p.pollster === "YouGov").map((p) => [p.date, p]));
    const newDates = new Set(newPolls.map((p) => p.date));
    const firmRowExists = (key, date) => (D[key] ?? []).some((r) => r.date === date && r.firm === "YouGov");
    const addDerived = (key, rows, row) => {
      if (!firmRowExists(key, row.date)) rows.push(row);
    };
    // Unfinished upgrades, walk-back (2026-10-07): this gate once upgraded
    // the LATEST wave alone, so a wave whose enrichment leg failed two
    // fortnights running could never catch up. Any existing News24-client
    // wave from Apr 2026 on — every News24 wave since carries ppm, approval
    // and ALP-v-ONP 2PP derived rows alongside the publication stamp — that
    // is missing the stamp or one of those rows queues here, newest first,
    // capped per run so a backlog drains over a few runs.
    // The era starts in April: the co-branded "Sky News Pulse" fortnights
    // of 10 Feb and 24 Mar 2026 cannot ever drain. Their news24.com.au
    // articles are working-class spin-offs, not the releases of record —
    // 24 Mar's carries no satisfaction/PPM figures at all, and 10 Feb's
    // prose states the topline primaries only inside its class-breakdown
    // sentences, which parse to crosstab figures that (rightly) trip the
    // merge guard. Both waves retried and warned on every run from the
    // moment Wikipedia's table linked them (first red 2026-11-18); their
    // missing rows were never published on the site, so there is nothing
    // for the walk-back to catch up.
    const TRIO_ERA = "2026-04-01";
    const MAX_UPGRADES = 3;
    const upgradeSet = new Set(waves
      .filter((w) => {
        const ex = existingByDate.get(w.date);
        return ex && ex.client === "News24" && w.date >= TRIO_ERA && isNews24Url(w.url)
          && (!ex.published || ["ppm", "approval", "altTpp"].some((k) => !firmRowExists(k, w.date)));
      })
      .map((w) => w.date).sort().reverse().slice(0, MAX_UPGRADES));
    for (const wikiWave of waves) {
      const existing = existingByDate.get(wikiWave.date) ?? null;
      const news24Url = isNews24Url(wikiWave.url);
      const canUpgrade = !!existing && upgradeSet.has(wikiWave.date);
      if ((existing || newDates.has(wikiWave.date)) && !canUpgrade) { status.fallback.skipped_existing++; continue; }

      let h = wikiWave, n24 = null, ig = null, stampOnly = false;
      if (news24Url) {
        status.news24.attempted++;
        const art = await fetchNews24Article(news24Url);
        const parsed = art.html ? parseNews24Article(art.html, news24Url) : null;
        if (parsed) {
          const merged = mergeNews24Wave(wikiWave, parsed);
          const enriched = await infogramEnrichNews24(art.html, merged.wave, merged.news24, (d) => d && n24PrevWave(D, d));
          status.news24.sources[wikiWave.date] = art.via;
          if (enriched.ig)
            status.news24.infogram[wikiWave.date] = {
              ids: enriched.ig.ids.length, kinds: enriched.ig.kinds,
              problems: enriched.problems, notes: enriched.notes,
            };
          if (enriched.notes.length) console.error(`N24_NOTE ${wikiWave.date}: ${enriched.notes.join(" | ")}`);
          for (const w of enriched.warnings) status.warnings.push(`${wikiWave.date}: ${w}`);
          const rawProblems = [...merged.problems, ...enriched.problems];
          const allProblems = rawProblems.filter((p) => !N24_ADJUDICATED.has(`${wikiWave.date}|${p}`));
          if (allProblems.length !== rawProblems.length)
            status.news24.adjudicated.push(
              ...rawProblems.filter((p) => !allProblems.includes(p)).map((p) => `${wikiWave.date}: ${p}`));
          if (allProblems.length) {
            status.news24.problems.push(`${wikiWave.date}: ${allProblems.join(" | ")}`);
            status.warnings.push(`${wikiWave.date}: figure merge blocked — ${allProblems[0]}`);
            // the stamp still lands; an existing row takes nothing else
            const plan = n24ConflictPlan({ existing, wave: wikiWave, articlePublished: parsed.published });
            if (!plan.fileWave) {
              stampOnly = true;
              if (plan.stamp) { existing.published = plan.stamp; status.news24.stamped.push(wikiWave.date); }
            } else if (plan.stamp) h = { ...wikiWave, published: plan.stamp };
          } else {
            h = merged.wave;
            n24 = merged.news24;
            ig = { via: art.via, ...enriched.ig };
            status.news24.enriched.push(h.date);
          }
        } else {
          status.news24.skipped.push(`${wikiWave.date}: News24 ${art.via ?? "fetch"}/parse failed`);
          status.warnings.push(`${wikiWave.date}: News24 ${art.via ?? "fetch"}/parse failed — enrichment leg down`);
        }
      }
      if (stampOnly || (canUpgrade && !n24)) continue;

      // a wave found on the Pulse page may have no stated sample (the Sep 2026
      // article style dropped the methodology line): it files with
      // samplePending, validate's adjudicated case for these waves — YouGov's
      // APC methodology statement is the authority for n, and
      // extract-sampleeff.mjs fills it and clears the flag when the
      // statement posts (gen-data prices the gap at n=1200 meanwhile)
      const errs = guard(h, { requirePublished: !!n24, requireTpp: false, spanMin: 0, requireSample: h.source !== "news24" || !n24 });
      if (errs.length) { status.fallback.unparsed.push(`${h.date}: ${errs.join(" | ")}`); continue; }
      const era = olFor(h.date);
      const pollRow = {
        date: h.date, dateStart: h.dateStart,
        pollster: "YouGov", client: h.client, sample: h.sample,
        alp: h.vi.alp, lnp: h.vi.lnp, grn: h.vi.grn, onp: h.vi.onp,
        ind: h.vi.ind, oth: h.vi.oth,
        tpp_alp: h.vi.tpp_alp, tpp_lnp: h.vi.tpp_lnp,
        ...(h.sample == null ? { samplePending: true } : {}),
        ...(h.published ? { published: h.published } : {}),
        ...(h.url ? { url: h.url } : {}),
      };
      if (existing) {
        // Upgrade in place, but never let a figure this run did not read
        // erase one already filed (a fallback wave's sample can still be
        // null here while the canon row carries one).
        for (const [k, v] of Object.entries(pollRow)) if (v != null) existing[k] = v;
        // the pending flag resolves the moment a real sample lands, whether
        // from extract-sampleeff or from this upgrade itself
        if (existing.sample != null) delete existing.samplePending;
        status.news24.upgraded.push(h.date);
      } else {
        newPolls.push(pollRow);
        newDates.add(h.date);
      }
      if (n24?.ppmA != null && n24.ppmO != null)
        addDerived("ppm", newPpm, { date: h.date, firm: "YouGov", alb: n24.ppmA, opp: n24.ppmO, oppName: era?.oppName ?? null, han: null, extra: null });
      if (n24?.sat && (n24.sat.pmNet != null || n24.sat.oppNet != null)) {
        const detail = {};
        const addSplit = (key, app, dis) => {
          const out = {};
          if (app != null) out.app = app;
          if (dis != null) out.dis = dis;
          if (Object.keys(out).length) detail[key] = out;
        };
        addSplit("alb", n24.sat.pmApp, n24.sat.pmDis);
        addSplit("opp", n24.sat.oppApp, n24.sat.oppDis);
        addDerived("approval", newAppr, {
          date: h.date, firm: "YouGov", alb: n24.sat.pmNet, opp: n24.sat.oppNet,
          oppName: era?.oppName ?? null, han: null,
          detail: Object.keys(detail).length ? detail : null,
        });
      }
      if (n24?.altAlp != null && n24.altOnp != null)
        addDerived("altTpp", newAlt, { date: h.date, firm: "YouGov", alpVsOnp_alp: n24.altAlp, lnpVsOnp_lnp: null });
      if (n24?.ppmHan != null && n24.ppmHanOpp != null)
        addDerived("ppmHeadToHead", newPpmH, { date: h.date, firm: "YouGov", alb: n24.ppmHan, han: n24.ppmHanOpp });
      sources.push({
        date: h.date, file: `${n24 ? "news24" : "wiki"}-${h.date}.json`,
        json: JSON.stringify({
          source: h.source === "news24" ? "news24 (Pulse topic page)" : n24 ? "news24+wikipedia" : "wikipedia",
          ...(h.source === "news24" ? {} : { title: WIKI_TITLE }), url: h.url,
          published: h.published ?? null,
          fieldwork: { date: h.date, dateStart: h.dateStart, sample: h.sample }, vi: h.vi,
          satisfaction: n24?.sat ?? null,
          ppm: n24 ? { alb: n24.ppmA, opp: n24.ppmO, albVsHanson: n24.ppmHan, hanson: n24.ppmHanOpp } : null,
          altTpp: n24 ? { alpVsOnp_alp: n24.altAlp, alpVsOnp_onp: n24.altOnp } : null,
          infogram: ig ?? null,
        }, null, 2) + "\n",
      });
      if (existing) continue;
      status.fallback.added.push(h.date);
      status.added.push({
        date: h.date,
        primaries: `${h.vi.alp}/${h.vi.lnp}/${h.vi.grn}/${h.vi.onp}/${h.vi.ind}`,
        tpp: h.vi.tpp_alp == null ? null : `${h.vi.tpp_alp}/${h.vi.tpp_lnp}`,
        ppm: n24?.ppmA == null ? null : `${n24.ppmA}/${n24.ppmO}`,
        pmNet: n24?.sat?.pmNet ?? null, oppNet: n24?.sat?.oppNet ?? null,
        via: h.source === "news24" ? "news24" : n24 ? "news24+wikipedia" : "wikipedia",
      });
    }
    if (status.fallback.added.length > MAX_WIKI_ADDS)
      guardFails.push(`wiki fallback: ${status.fallback.added.length} new waves > cap ${MAX_WIKI_ADDS}`);
  } catch (e) {
    console.error(`N24_NOTE wiki fallback skipped: ${e.message}`);
    status.fallback.error = String(e?.message || e);
    // A throw here abandons every wave after it, so it pages like a wave not
    // filed: 20 Oct 2026's YouGov wave sat behind "enriched.warnings is not
    // iterable" for a fortnight of green runs.
    status.warnings.push(`wiki/News24 fallback threw: ${status.fallback.error}`);
  }
  // Every wave that hit the fallback and did not file is page-worthy: the
  // run's output is green otherwise and these vanish into the log tail.
  for (const u of status.fallback?.unparsed ?? []) status.warnings.push(`wave not filed: ${u}`);

  // Re-stamp a provisional evening publication stamp with the FINAL display
  // byline News24 writes overnight (restampProvisional) — the evening comb
  // can file a wave hours before the rewrite lands, and canon is the final
  // stamp. Offline-kept test runs skip it like the Pulse-topic legs.
  if (!WIKI_FILE && !NEWS24_FILE && !IG_DIR && process.env.N24_RESTAMP !== "0") {
    try {
      const dates = await restampProvisional(
        D.polls.filter((p) => p.pollster === "YouGov" && isNews24Url(p.url)),
        {
          fetchArticle: async (url) => {
            try { return (await fetchNews24Article(url)).html; } catch { return null; }
          },
          todayIso: today(),
        });
      if (dates.length) status.news24.restamped = dates;
    } catch (e) {
      console.error(`N24_NOTE restamp: ${e?.message ?? e}`);
    }
  }

  // One-off questions (Beyond the vote) are filed by hand into
  // data/news24-one-offs.json, and companion stories carry some of each
  // wave's — so each run audits the Pulse stories since the latest wave
  // closed and pages per unfiled one-off embed (news24-oneoffs-audit.mjs).
  if (process.env.N24_PULSE !== "0" && !WIKI_FILE && !NEWS24_FILE && !IG_DIR) {
    try {
      const waveEnd = D.polls.filter((p) => p.pollster === "YouGov").map((p) => p.date).sort().pop() ?? null;
      const store = JSON.parse(readFileSync("data/news24-one-offs.json", "utf8"));
      const audit = await auditN24OneOffs({
        waveEnd, store,
        fetchTopic: async () => (await fetchWithCookies(PULSE_TOPIC)).text,
        // Pulse stories filed only under Australian politics (6 Dec 2026)
        fetchMore: [async () => (await fetchWithCookies(POLITICS_SECTION)).text],
        fetchArticle: async (url) => (await fetchNews24Article(url)).html,
        idsOf: n24IdsOf,
        classify: (ids) => n24InfogramFetch(fetchIgEmbed, ids),
      });
      status.oneOffs = { waveEnd, stories: audit.stories.length, unfiled: audit.unfiled.map((u) => u.id), notes: audit.notes };
      for (const n of audit.notes) console.error(`N24_NOTE one-off audit: ${n}`);
      for (const u of audit.unfiled) status.warnings.push(unfiledWarning(u));
    } catch (e) {
      status.warnings.push(`one-off audit threw: ${e?.message ?? e}`);
    }
  }

  if (guardFails.length) {
    console.error("N24_GUARD " + guardFails.join(" || "));
    status.guard = guardFails;
    console.log("N24_STATUS " + JSON.stringify(status));
    process.exit(2);
  }

  if (sources.length || status.releaseFilled.length || status.news24?.stamped?.length || status.news24?.restamped?.length) {
    if (newPolls.length) D.polls = [...D.polls, ...newPolls].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    for (const [key, rows] of [["ppm", newPpm], ["approval", newAppr], ["altTpp", newAlt], ["ppmHeadToHead", newPpmH]]) {
      if (!rows.length) continue;
      D[key] ??= [];
      D[key] = [...D[key], ...rows].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    }
    const trailingNl = orig.endsWith("\n") ? "\n" : "";
    const next = JSON.stringify(D, null, 2) + trailingNl;
    status.changed = next !== orig;
    if (status.changed && !CHECK) {
      writeAtomic(OUT, next);
      mkdirSync(SRC_DIR, { recursive: true });
      for (const s of sources) writeFileSync(`${SRC_DIR}/${s.file}`, n24KeepHand(readOr(`${SRC_DIR}/${s.file}`), s.json));
      const parts = [];
      if (newPolls.length) parts.push(`+${newPolls.length} YouGov wave(s): ${status.added.map((a) => a.date).join(", ")}`);
      if (status.news24.upgraded.length) parts.push(`enriched latest News24 wave: ${status.news24.upgraded.join(", ")}`);
      if (status.news24?.stamped?.length) parts.push(`published stamp only (source conflict): ${status.news24.stamped.join(", ")}`);
      if (status.news24?.restamped?.length) parts.push(`restamped final publication byline: ${status.news24.restamped.join(", ")}`);
      if (status.releaseFilled.length) parts.push(`releaseUrl filled: ${status.releaseFilled.join(", ")}`);
      console.log(`wrote ${OUT}: ${parts.join(", ")}`);
    }
  }
  console.log("N24_STATUS " + JSON.stringify(status));
} catch (err) {
  console.error("N24_ERROR " + (err?.message || err));
  status.error = String(err?.message || err);
  console.log("N24_STATUS " + JSON.stringify(status));
  process.exit(1);
}
} // N24_LIB
