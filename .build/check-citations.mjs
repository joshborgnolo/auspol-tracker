#!/usr/bin/env node
/* ====================================================================
   CITATION CHECK — the link-rot sweep over the archive's outbound
   URLs. Spec: .build/citation-check-spec.md.

   Every poll row's citation is provenance, and nothing else verifies
   the unique URLs across polls[].url, polls[].releaseUrl,
   polls[].methodUrl, polls[].tablesUrl, pollsterRules[].site,
   pollsterRules[].releaseHub and the second jurisdiction's
   vic-polls.json sourceUrl rows. Status codes lie on this
   archive in both
   directions — News Corp's mastheads answer anonymous GETs with a
   crawler-bot block page (403 to an honest UA today; the "No Cookies"
   200 to browserish UAs), news24.com.au 404s walled-but-alive pages,
   skynews.com.au lives only inside a News24 redirect — so
   classification is rule-based per host, never status-only.

   Verdicts: ok | wall (indeterminate, never an alarm) | moved (final
   URL differs — the redirect-drift headline, not a failure) | gone |
   error (DNS/TLS/timeout/429 — transient, never gone). A cross-host
   redirect wins over a wall match at the destination: the skynews
   citations land on News24's cookie wall, and "this citation now
   resolves via 3 hops to a different host" is the signal worth paying
   attention to while the mapping still exists.

   READ-ONLY against data/polls.json. The agent proposes; a human
   disposes. State lives in data/link-health.json and is written ONLY
   when some entry's verdict, finalUrl, redirect count or intermediate
   hops change (or the URL set itself changes) — lastChecked never
   dirties the file, same rule np-score.mjs follows for its identity
   tuple.

   THE WAYBACK ARCHIVING PASS (added 2026-10-09): detection alone only
   tells you a link died; the second half of the watchdog is making
   sure a copy exists BEFORE it does. When CITATION_CHECK_WAYBACK is
   set (the weekly workflow sets it; a bare manual run never fires 300
   saves), every ok/wall/moved entry without a wayback stamp is
   submitted to <BASE>/save/<citation-url> after classification lands.
   A 2xx/3xx — SPN redirects to the fresh capture — earns the entry a
   `wayback: "YYYY-MM-DD"` stamp, part of the identity tuple so the
   weekly commit-on-change lands exactly the new stamps. Skipped on an
   inconclusive sweep (a bad network day earns no stamps and makes
   none). Budget-capped, concurrency-3, one retry on 429/5xx/network,
   and a save failure NEVER crosses into an exit class: archiving is
   insurance, not evidence. Whatever the budget cuts stays unstamped
   and resumes next run — the mechanism, not any single run, is the
   backfill.

   The pass knocks on the CHEAP door first (2026-10-12): archive.org's
   availability API answers "is there already a capture, of anyone's,
   no older than the content it cites?" for one JSON GET — peers,
   crawlers and past saves included. A hit earns the stamp (the
   capture's own date, so the front-end's /web/<date>/ pointer lands
   exactly) and the heavyweight SPN crawl never fires for that url. An
   anonymous SPN save failed 4 times in 5 on the 2026-10-09/12 runs —
   throttling, not refusals — so the pre-check is also what retires the
   backlog in weeks, not months. The date floor (each url's earliest
   citing wave date) keeps a capture that predates the content from
   masquerading as its fallback. A pre-check miss — no capture, api
   down, whatever — simply falls through to the save, exactly as
   before; CITATION_CHECK_WAYBACK_AVAIL=0 pins the door shut.

   Exit classes (coverage-doctor.mjs conventions — check-coverage's
   `3` already means "actionable gap"; do not reuse it):

     0  no citation transitioned to gone
     1  INCONCLUSIVE — too many transient errors to judge (>20%)
     2  at least one URL is gone that the ledger did not already record
        as gone: one that used to work, or one added since that never did
        (a mistyped AFR link sat dead from 17 to 30 Dec 2026 because only
        the first kind fired). A recorded-gone link staying gone does not
        re-fire, nor does the first sweep of all, which has no ledger. A 404
        outranks an inconclusive sweep: the ledger records it either way,
        so an alarm withheld here would never be raised

   Usage:   node .build/check-citations.mjs

   ONLY WHAT A PUSH ADDED (30 Dec 2026): with CITATION_CHECK_BASE set to
   a folder holding an earlier commit's polls.json, issues.json and
   vic-polls.json, it checks just the URLs those files don't have. It
   writes nothing and archives nothing: the weekly sweep keeps the ledger.
   A 404 is asked for a second time after a pause, as a page can lag its
   own announcement. Exit 2 if one is gone; paywalls, redirects and
   timeouts are printed and pass. link-check.yml runs it after each push.

   Last stdout line: LINK_STATUS {json} — {verdict, checked, counts,
   newGone, newMoved, wayback?} — the wayback key {attempted, saved,
   failed, pending} is present only when the save pass ran.

   PAST TERMS (31 Dec 2026): with CITATION_CHECK_PAST set, it checks every
   link past terms' pages carry instead (cycle-source.json, as last built),
   about 3,800 of them. Sites are asked side by side and each site one link at a
   time, so the sweep takes minutes without hurrying anyone. NewsBank links
   are skipped, as they open a library's login whatever is behind them, and
   archive.org's, as it blocks robots and its captures last. A site
   that refuses ten in a row (The Australian, newspapers.com) is left alone. Its
   record, data/link-health-past.json, lists only the dead links, as that is
   all the alarm needs: exit 2 when a link is dead and not on the list. A
   404 is asked for twice. Nothing is archived. With no record yet, it
   writes one and passes.

   Env seams (testing):
     CITATION_CHECK_PAST        any value checks past terms' links (above)
     CITATION_CHECK_PAST_SOURCE cycle-source.json path
     CITATION_CHECK_PAST_STATE  link-health-past.json path
     CITATION_CHECK_PAST_LOG    write every verdict here as JSON
     CITATION_CHECK_ROOT        repo root (default: this file's repo root)
     CITATION_CHECK_POLLS       polls.json path
     CITATION_CHECK_STATE       link-health.json path
     CITATION_CHECK_ISSUES      issues.json path
     CITATION_CHECK_VIC         vic-polls.json path
     CITATION_CHECK_BASE        folder of an earlier commit's data (above)
     CITATION_CHECK_RECHECK_MS  pause before a new 404 is asked again (default 30000)
     CITATION_CHECK_DELAY_MS    inter-request delay (default 300)
     CITATION_CHECK_TIMEOUT_MS  per-hop fetch timeout (default 20000)
     CITATION_CHECK_429_BACKOFF_MS  retry wait after a 429 (default 5000)
     CITATION_CHECK_MAX         sweep only the first N URLs (smoke runs)
     CITATION_CHECK_WALL_JSON   replace the wall-rule table (json array)
     CITATION_CHECK_WAYBACK     any value enables the archiving pass
     CITATION_CHECK_WAYBACK_BASE       default https://web.archive.org
     CITATION_CHECK_WAYBACK_BUDGET_MS  pass time budget (default 30m)
     CITATION_CHECK_WAYBACK_CONCURRENCY  parallel saves (default 3)
     CITATION_CHECK_WAYBACK_TIMEOUT_MS per-save timeout (default 75000)
     CITATION_CHECK_WAYBACK_BACKOFF_MS retry wait (default 8000)
     CITATION_CHECK_WAYBACK_AVAIL      "0" skips the availability pre-check
     CITATION_CHECK_WAYBACK_AVAIL_BASE default https://archive.org/wayback/available
   ==================================================================== */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = process.env.CITATION_CHECK_ROOT ||
  fileURLToPath(new URL("../", import.meta.url));
const POLLS = process.env.CITATION_CHECK_POLLS || join(ROOT, "data/polls.json");
const STATE = process.env.CITATION_CHECK_STATE || join(ROOT, "data/link-health.json");
const ISSUES = process.env.CITATION_CHECK_ISSUES || join(ROOT, "data/issues.json");
const VIC = process.env.CITATION_CHECK_VIC || join(ROOT, "data/vic-polls.json");
const PAST = !!process.env.CITATION_CHECK_PAST;
const PAST_SOURCE = process.env.CITATION_CHECK_PAST_SOURCE || join(ROOT, ".build/newtracker/assets/cycle-source.json");
const PAST_STATE = process.env.CITATION_CHECK_PAST_STATE || join(ROOT, "data/link-health-past.json");
const REFUSALS = 10;   // this many failures running, and the rest of that site is left alone
/* a library's login, whatever is behind it; and archive.org, which after 100 requests asked robots to keep away (31 Dec 2026).
   Its captures don't disappear */
const PAST_SKIP = /(^|[.-])newsbank[.-]|^web\.archive\.org$/;
const BASE = process.env.CITATION_CHECK_BASE || "";
const RECHECK_MS = Number(process.env.CITATION_CHECK_RECHECK_MS ?? 30_000);
const DELAY_MS = Number(process.env.CITATION_CHECK_DELAY_MS ?? 300);
const TIMEOUT_MS = Number(process.env.CITATION_CHECK_TIMEOUT_MS ?? 20_000);
const BACKOFF_429_MS = Number(process.env.CITATION_CHECK_429_BACKOFF_MS ?? 5000);
const MAX = Number(process.env.CITATION_CHECK_MAX) || Infinity;
const ERROR_TOLERANCE = 0.2;
const MAX_HOPS = 10;
const UA = "auspol-citation-check (+https://github.com/joshborgnolo/auspol-tracker)";
const WAYBACK_SAVE = !!process.env.CITATION_CHECK_WAYBACK;
const WB_BASE = (process.env.CITATION_CHECK_WAYBACK_BASE || "https://web.archive.org").replace(/\/+$/, "");
const WB_BUDGET_MS = Number(process.env.CITATION_CHECK_WAYBACK_BUDGET_MS ?? 30 * 60_000);
const WB_CONCURRENCY = Number(process.env.CITATION_CHECK_WAYBACK_CONCURRENCY ?? 3);
const WB_TIMEOUT_MS = Number(process.env.CITATION_CHECK_WAYBACK_TIMEOUT_MS ?? 75_000);
const WB_BACKOFF_MS = Number(process.env.CITATION_CHECK_WAYBACK_BACKOFF_MS ?? 8000);
const WB_AVAIL = process.env.CITATION_CHECK_WAYBACK_AVAIL !== "0";
const WB_AVAIL_BASE = (process.env.CITATION_CHECK_WAYBACK_AVAIL_BASE || "https://archive.org/wayback/available").replace(/\/+$/, "");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = () => new Date().toISOString().slice(0, 10);

/* --- the wall rules ---------------------------------------------------
   Title-based, so the fetch needs the first kilobytes of the body, not
   just headers. These are the same detections the newspoll and news24
   extractors already carry; the numbers that justified them are the
   spec's table. Each rule carries an optional expected status, an
   optional <title> regex, or any2xx — tests replace the whole table via
   CITATION_CHECK_WALL_JSON (fixture servers live on 127.0.0.1, and the
   rules key off hostnames). Evaluated against the FINAL response of the
   redirect chain. bodyRe sees the first 16KB of the body, so <title> is
   always in range — prefer a bodyRe that matches both of a wall's
   incarnations over two status-pinned rules when the wall page's STATUS
   is unstable (News Corp's is: a status-pinned rule silently matches
   nothing the week the wall re-skins). */
const WALL_RULES = JSON.parse(process.env.CITATION_CHECK_WALL_JSON || "null") || [
  // News Corp's mastheads answer an anonymous GET with their own block
  // page ("You might have been detected and blocked as a crawler bot!")
  // — 403 to an honest UA since at least 2026-09, 200 with a "No
  // Cookies" title to browserish UAs before that. The body string is
  // the constant across both, so key on it, never on the status
  { host: "theaustralian.com.au", bodyRe: "crawler bot|no cookies" },
  { host: "heraldsun.com.au", bodyRe: "crawler bot" },
  { host: "dailytelegraph.com.au", bodyRe: "crawler bot" },
  { host: "couriermail.com.au", bodyRe: "crawler bot" },
  { host: "thechronicle.com.au", bodyRe: "crawler bot" },
  { host: "news.com.au", bodyRe: "crawler bot" },
  { host: "news24.com.au", status: 404, titleRe: "nocookies" },
  { host: "skynews.com.au", status: 404, titleRe: "nocookies" },
  // Cloudflare's challenge shell ("Just a moment...") — thenewdaily's wall
  { host: "thenewdaily.com.au", titleRe: "^just a moment" },
  // a JS shell / access-denied view is byte-identical to the real thing;
  // nothing short of a logged-in session can tell, so a 2xx proves nothing
  { host: "x.com", any2xx: true },
  { host: "drive.google.com", any2xx: true },
];

function wallMatch(host, port, status, title, body) {
  // a rule host may pin a port ("127.0.0.1:8080" — the test seam); the live
  // table never does, so production matching is port-free hostname only
  const strip = (h) => h.replace(/^www\./, "");
  const h = strip(host);
  const hp = port ? `${h}:${port}` : h;
  for (const r of WALL_RULES) {
    const rh = strip(r.host);
    if (!(hp === rh || h === rh || h.endsWith("." + rh))) continue;
    if (r.any2xx && status >= 200 && status < 300) return r.host;
    if (r.status != null && status !== r.status) continue;
    if (r.titleRe != null && !new RegExp(r.titleRe, "i").test(title)) continue;
    if (r.bodyRe != null && !new RegExp(r.bodyRe, "i").test(body || "")) continue;
    if (r.status != null || r.titleRe != null || r.bodyRe != null) return r.host;
  }
  return null;
}

/* --- redirects --------------------------------------------------------
   `redirect: "follow"` collapses the chain; the hop count IS the drift
   signal, so follow manually. Range on every hop: we only classify from
   status + title and PDFs need a content-type, not a body.

   Every fetched URL is remembered in `visited` (original … terminal).
   When the chain runs more than one redirect, the INTERMEDIATE hops are
   written to the ledger as `hops`: the terminal hop of a walled chain is
   the wall endpoint (news24's /nocookies) but the FIRST hop's Location
   is the publisher's own 301 mapping — the rewrite candidate a human
   acts on. Recording only `finalUrl` throws exactly that hop away. */
async function readPrefix(res, max = 16384) {
  const reader = res.body.getReader();
  const chunks = [];
  let n = 0;
  try {
    while (n < max) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      n += value.length;
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  return Buffer.concat(chunks).toString("utf8");
}

class CitationError extends Error {}

async function fetchFinal(url) {
  let current = url;
  const visited = [current];
  for (let hops = 0; hops <= MAX_HOPS; hops++) {
    let res;
    try {
      res = await fetch(current, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { "user-agent": UA, range: "bytes=0-16383" },
      });
    } catch (e) {
      throw new CitationError(e.cause?.message || e.message || String(e));
    }
    if ([301, 302, 303, 307, 308].includes(res.status) && res.headers.get("location")) {
      current = new URL(res.headers.get("location"), current).href;
      visited.push(current);
      continue;
    }
    let type = res.headers.get("content-type") || "";
    // PDF identity comes from the header, not the magic bytes
    const body = /pdf/i.test(type) ? "" : await readPrefix(res);
    const title = (body.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [null, ""])[1];
    return { status: res.status, finalUrl: current, redirects: hops, type, title, body, visited };
  }
  throw new CitationError(`too many redirects (>${MAX_HOPS})`);
}

/* moved = the URL that ultimately served differs from the one recorded,
   past benign normalisation (scheme upgrade, case, trailing slash).
   Compared on host+path+query, never fragment. */
function normUrl(u) {
  try {
    const p = new URL(u);
    const path = p.pathname.replace(/\/+$/, "") || "/";
    return `${p.hostname.toLowerCase()}${path}${p.search}`;
  } catch { return u; }
}

/* one retry on 429 before calling it an error */
async function fetchWithBackoff(url) {
  try {
    const got = await fetchFinal(url);
    if (got.status !== 429) return got;
  } catch (e) {
    if (!/429/.test(e.message)) throw e;
  }
  await sleep(BACKOFF_429_MS);
  return fetchFinal(url);
}

/* --- the wayback save pass --------------------------------------------
   One GET to <BASE>/save/<citation-url> per unstamped ok/wall/moved
   entry: Wayback follows whatever redirects the citation takes today and
   lands the capture at the destination, so the ORIGINAL url goes in the
   request, not finalUrl. A 2xx or 3xx (SPN's answer is a redirect to the
   fresh capture) earns the stamp; anything else — or a budget cut —
   leaves the entry for the next run. Failures never propagate. */
async function saveOnce(url) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    let res = null;
    try {
      res = await fetch(`${WB_BASE}/save/${url}`, {
        redirect: "manual",
        signal: AbortSignal.timeout(WB_TIMEOUT_MS),
        headers: { "user-agent": UA },
      });
    } catch {
      /* a network miss is transient — worth the one retry */
      if (attempt < 2) { await sleep(WB_BACKOFF_MS); continue; }
      return false;
    }
    res.body?.cancel().catch(() => {});
    if (res.status >= 200 && res.status < 400) return true;
    /* a flat 4xx (not 429) is Wayback declining this url — a retry in
       ten seconds will not change its mind; next week might */
    if (!(res.status === 429 || res.status >= 500)) return false;
    if (attempt < 2) await sleep(WB_BACKOFF_MS);
  }
  return false;
}

/* the cheap door first: archive.org's availability API answers whether
   ANYONE's crawler has already captured this url — one JSON GET against
   the heavyweight SPN crawl. A capture only counts as THIS content's
   copy when its timestamp clears the url's earliest citing wave date
   (a homepage capture from years before the poll is no fallback); a
   2xx-status hit stamps the capture's own date. No hit, an api error or
   a refusal all return null and leave the entry to the save queue. */
async function availStamp(url, since) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(`${WB_AVAIL_BASE}?url=${encodeURIComponent(url)}`, {
        redirect: "manual",
        signal: AbortSignal.timeout(WB_TIMEOUT_MS),
        headers: { "user-agent": UA },
      });
      if (res.status === 429 || res.status >= 500) {
        if (attempt < 2) { await sleep(WB_BACKOFF_MS); continue; }
        return null;
      }
      if (res.status < 200 || res.status >= 300) return null;
      const j = await res.json().catch(() => null);
      const c = j?.archived_snapshots?.closest;
      const ts = c && String(c.timestamp || "");
      if (c?.available !== true || !/^\d{14}$/.test(ts)) return null;
      const status = Number(c.status);
      if (!(status >= 200 && status < 300)) return null;
      if (since && ts.slice(0, 8) < since.replace(/-/g, "")) return null;
      return `${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}`;
    } catch {
      /* transient — the same one retry a save gets */
      if (attempt < 2) { await sleep(WB_BACKOFF_MS); continue; }
      return null;
    }
  }
  return null;
}

async function waybackSavePhase(entries, sinceOf) {
  const eligible = entries.filter((e) => ["ok", "wall", "moved"].includes(e.verdict) && !e.wayback);
  const wb = { attempted: 0, existing: 0, saved: 0, failed: 0, pending: 0 };
  if (!eligible.length) return wb;
  const deadline = Date.now() + WB_BUDGET_MS;
  const queue = eligible.slice();
  const stamp = today();
  const worker = async () => {
    while (queue.length && Date.now() < deadline) {
      const e = queue.shift();
      wb.attempted++;
      const have = WB_AVAIL && (await availStamp(e.url, sinceOf?.get(e.url)));
      if (have) {
        e.wayback = have;
        wb.existing++;
        console.log(`citation-check: wayback existing [${wb.attempted}/${eligible.length}] (${have}) ${e.url}`);
        continue;
      }
      const okSave = await saveOnce(e.url);
      if (okSave) { e.wayback = stamp; wb.saved++; } else { wb.failed++; }
      console.log(`citation-check: wayback ${okSave ? "saved " : "FAILED"} [${wb.attempted}/${eligible.length}] ${e.url}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(WB_CONCURRENCY, eligible.length) }, worker));
  wb.pending = eligible.length - wb.attempted;
  console.log(`citation-check: wayback pass — ${wb.existing} already captured, ${wb.saved} saved, ${wb.failed} failed, ${wb.pending} pending over budget`);
  return wb;
}

/* classify one URL against its fetched response */
function classify(url, got) {
  const fin = new URL(got.finalUrl);
  const wall = wallMatch(fin.hostname, fin.port, got.status, got.title, got.body);
  const hostMoved = normUrl(new URL(url).host) !== normUrl(new URL(got.finalUrl).host);
  // a wall match at ANY status is never an alarm — the page is alive
  // behind the wall; only the cross-host redirect refines it to moved
  if (wall) {
    if (hostMoved) return { verdict: "moved", note: `resolves via ${got.redirects} redirect(s) into the ${wall} wall` };
    return { verdict: "wall", note: `${wall} wall` };
  }
  if (got.status === 404 || got.status === 410) {
    return { verdict: "gone", note: `http ${got.status}` };
  }
  if (got.status >= 200 && got.status < 300) {
    if (/\.pdf(?:[?#]|$)/i.test(url) && !/pdf/i.test(got.type)) {
      // not proof of death — viewers and interstitials exist — so never gone
      return { verdict: "error", note: `expected pdf, got ${got.type || "unknown"}` };
    }
    if (normUrl(url) !== normUrl(got.finalUrl)) {
      return { verdict: "moved", note: `${got.redirects} redirect(s)` };
    }
    return { verdict: "ok", note: "" };
  }
  return { verdict: "error", note: `http ${got.status}` };
}

/* --- collect the sweep list --------------------------------------------
   Every outbound URL the pages cite. Each url also carries its earliest
   citing wave date (`since`): the availability pre-check dates a capture
   against it, so a snapshot from BEFORE the content existed never counts
   as its copy. Hub pages (site/releaseHub) have no such date — any
   capture of a rolling page is a capture. */
function collect(files = { polls: POLLS, issues: ISSUES, vic: VIC }) {
  const data = JSON.parse(readFileSync(files.polls, "utf8"));
  const byUrl = new Map(); // url -> {url, fields:Set}
  const since = new Map(); // url -> earliest citing date, "YYYY-MM-DD"
  const add = (u, field) => {
    if (!u || typeof u !== "string") return;
    if (!byUrl.has(u)) byUrl.set(u, { url: u, fields: new Set() });
    byUrl.get(u).fields.add(field);
  };
  const cite = (u, field, date) => {
    add(u, field);
    if (!u || !/^\d{4}-\d{2}-\d{2}/.test(date || "")) return;
    const d = date.slice(0, 10);
    if (!since.has(u) || d < since.get(u)) since.set(u, d);
  };
  for (const p of data.polls || []) {
    cite(p.url, "url", p.date);
    cite(p.releaseUrl, "releaseUrl", p.date);
    cite(p.methodUrl, "methodUrl", p.date);
    // the wave's demographic-tables supplement (Newspoll (pooled)'s URL
    // on The Australian's origin CDN) — a citation like any other
    cite(p.tablesUrl, "tablesUrl", p.date);
  }
  // the direction-only rows (SEC Newgate) carry the same outbound pair
  for (const d of data.direction || []) {
    cite(d.url, "url", d.date);
    cite(d.methodUrl, "methodUrl", d.date);
  }
  // Ipsos's issues waves (polled by nobody else) cite their report PDF and
  // APC statement from issues.json, not polls.json
  if (existsSync(files.issues)) {
    const iss = JSON.parse(readFileSync(files.issues, "utf8"));
    for (const w of [...(iss.salience || []), ...(iss.ownership || [])]) {
      cite(w.source, "issues.source", w.date);
      cite(w.methodUrl, "methodUrl", w.date);
    }
  }
  // pollsterRules is an object keyed by pollster name
  for (const rule of Object.values(data.pollsterRules || {})) {
    if (rule && rule.site) add(rule.site, "site");
    // the rolling report collection page rides beside `site` (Essential's
    // Federal Political Insights) — roving, so the sweep covers it too
    if (rule && rule.releaseHub) add(rule.releaseHub, "releaseHub");
  }
  // the second jurisdiction: vic-polls.json rows cite their sources too,
  // per wave and per leadership/first-preference reading alike. A row's
  // own date is approxDate/fwEnd when no release date is curated at all
  if (existsSync(files.vic)) {
    const vic = JSON.parse(readFileSync(files.vic, "utf8"));
    for (const list of [vic.polls, vic.threeParty, vic.leadership]) {
      for (const v of list || []) {
        cite(v.sourceUrl, "vic.sourceUrl", v.date || v.approxDate || v.fwEnd);
      }
    }
  }
  return { targets: [...byUrl.values()], since };
}

function emit(code, payload) {
  console.log(`LINK_STATUS ${JSON.stringify(payload)}`);
  process.exit(code);
}

async function verdictFor(url) {
  try { return classify(url, await fetchWithBackoff(url)); }
  catch (e) { return { verdict: "error", note: e.message }; }
}

/* only the URLs a push added: see the header */
async function checkAdded() {
  const had = new Set(collect({ polls: join(BASE, "polls.json"), issues: join(BASE, "issues.json"), vic: join(BASE, "vic-polls.json") }).targets.map((t) => t.url));
  const added = collect().targets.filter((t) => !had.has(t.url));
  console.log(`citation-check: ${added.length} URL(s) added since the last check`);
  const seen = [];
  for (const [i, t] of added.entries()) {
    if (i) await sleep(DELAY_MS);
    seen.push({ url: t.url, fields: [...t.fields].sort(), ...(await verdictFor(t.url)) });
  }
  if (seen.some((e) => e.verdict === "gone")) await sleep(RECHECK_MS);
  const counts = { ok: 0, wall: 0, moved: 0, gone: 0, error: 0 };
  for (const e of seen) {
    if (e.verdict === "gone") Object.assign(e, await verdictFor(e.url));
    counts[e.verdict]++;
    console.log(`citation-check: ${e.verdict.toUpperCase()} ${e.url} (${e.fields.join(", ")})${e.note ? " — " + e.note : ""}`);
  }
  const newGone = seen.filter((e) => e.verdict === "gone").map((e) => e.url);
  if (newGone.length) console.log(`citation-check: ${newGone.length} new link(s) already dead: look for a typo`);
  emit(newGone.length ? 2 : 0, { verdict: newGone.length ? 2 : 0, checked: seen.length, counts, newGone });
}

/* every link past terms' pages carry, less this term's (the main sweep has those) and a page's #fragment */
function collectPast() {
  const here = new Set(collect().targets.map((t) => t.url)), found = new Map();
  let skipped = 0;
  const walk = (x, term, firm) => {
    if (Array.isArray(x)) for (const y of x) walk(y, term, firm);
    else if (x && typeof x === "object") {
      const who = x.firm || x.house || x.pollster, name = who ? `${who} ${x.date || x.released || ""}`.trim() : firm;
      for (const y of Object.values(x)) walk(y, term, name);
    } else if (typeof x === "string" && /^https?:\/\/\S+$/.test(x)) {
      const url = x.replace(/#.*$/, "");
      if (!URL.canParse(url) || here.has(x) || here.has(url) || found.has(url)) return;
      if (PAST_SKIP.test(new URL(url).hostname)) { skipped++; return; }
      found.set(url, `${term} term${firm ? ", " + firm : ""}`);
    }
  };
  for (const [term, page] of Object.entries(JSON.parse(readFileSync(PAST_SOURCE, "utf8")))) walk(page, term, "");
  return { targets: [...found].map(([url, on]) => ({ url, on })), skipped };
}

async function checkPast() {
  const { targets, skipped } = collectPast();
  const hosts = new Map();
  for (const t of targets) {
    const h = new URL(t.url).host;
    hosts.set(h, [...(hosts.get(h) || []), t]);
  }
  console.log(`citation-check: ${targets.length} past-term URLs on ${hosts.size} sites (${skipped} NewsBank and archive.org links skipped)`);
  const known = existsSync(PAST_STATE) ? JSON.parse(readFileSync(PAST_STATE, "utf8")).gone : null;
  await Promise.all([...hosts.values()].map(async (list) => {
    let refused = 0;
    for (const [i, t] of list.entries()) {
      if (refused >= REFUSALS) { Object.assign(t, { verdict: "error", note: "site refused the ones before it" }); continue; }
      if (i) await sleep(DELAY_MS);
      Object.assign(t, await verdictFor(t.url));
      refused = t.verdict === "error" && !/^expected pdf/.test(t.note) ? refused + 1 : 0;
    }
    const dead = list.filter((t) => t.verdict === "gone");
    if (dead.length) await sleep(RECHECK_MS);
    for (const t of dead) { Object.assign(t, await verdictFor(t.url)); await sleep(DELAY_MS); }
  }));
  if (process.env.CITATION_CHECK_PAST_LOG) writeFileSync(process.env.CITATION_CHECK_PAST_LOG, JSON.stringify(targets, null, 1));
  const counts = { ok: 0, wall: 0, moved: 0, gone: 0, error: 0 }, gone = {}, newGone = [];
  for (const t of targets) {
    counts[t.verdict]++;
    /* a site having a bad day says nothing about a link already known to be dead */
    if (t.verdict === "error" && known?.[t.url]) gone[t.url] = known[t.url];
    if (t.verdict !== "gone") continue;
    gone[t.url] = known?.[t.url] || { since: today(), note: t.note, on: t.on };
    if (known && !known[t.url]) { newGone.push(t.url); console.log(`citation-check: GONE ${t.url} (${t.on}) — ${t.note}`); }
  }
  const text = JSON.stringify({ version: 1, gone: Object.fromEntries(Object.entries(gone).sort(([a], [b]) => (a < b ? -1 : 1))) }, null, 1) + "\n";
  if (!existsSync(PAST_STATE) || readFileSync(PAST_STATE, "utf8") !== text) writeFileSync(PAST_STATE, text);
  const failing = [...hosts].map(([h, l]) => [h, l.filter((t) => t.verdict === "error").length, l.length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  for (const [h, n, all] of failing.slice(0, 15)) console.log(`citation-check: couldn't judge ${n} of ${all} on ${h}`);
  console.log(`citation-check: ok ${counts.ok}, wall ${counts.wall}, moved ${counts.moved}, gone ${counts.gone}, error ${counts.error}; ${newGone.length} newly gone`);
  emit(newGone.length ? 2 : 0, { verdict: newGone.length ? 2 : 0, checked: targets.length, counts, newGone });
}

async function main() {
  if (BASE) return checkAdded();
  if (PAST) return checkPast();
  const sw = collect();
  const targets = sw.targets.slice(0, MAX === Infinity ? undefined : MAX);
  console.log(`citation-check: ${targets.length} unique URLs from ${POLLS}`);

  const prev = existsSync(STATE)
    ? new Map(JSON.parse(readFileSync(STATE, "utf8")).links.map((e) => [e.url, e]))
    : new Map();

  const entries = [];
  const counts = { ok: 0, wall: 0, moved: 0, gone: 0, error: 0 };
  for (const [i, t] of targets.entries()) {
    const stamp = today();
    let got = null, verdict = "error", note = "";
    try {
      got = await fetchWithBackoff(t.url);
      ({ verdict, note } = classify(t.url, got));
    } catch (e) {
      note = e.message;
    }
    // a transient error must not overwrite a verdict worth alarming on
    // later: carry the previous one forward and remember the failure
    const base = prev.get(t.url);
    const entry = {
      url: t.url,
      fields: [...t.fields].sort(),
      lastChecked: stamp,
      verdict: verdict === "error" && base && base.verdict !== "error" ? base.verdict : verdict,
      finalUrl: got ? got.finalUrl : base?.finalUrl || t.url,
      redirects: got ? got.redirects : base?.redirects ?? 0,
      status: got ? got.status : 0,
      note,
    };
    // intermediate hops only — original and terminal are url/finalUrl.
    // hops[0] is the publisher's own first Location: the rewrite candidate
    const via = got ? got.visited.slice(1, -1) : base?.hops || [];
    if (via.length) entry.hops = via;
    // a wayback stamp, once earned, rides the entry forever — an old
    // capture never stops existing, and re-saving weekly would waste
    // exactly the courtesy this pass depends on
    if (base?.wayback) entry.wayback = base.wayback;
    // lastError carries no timestamp so an identical outage is a stable
    // identity tuple — it is part of the change-detection below
    if (verdict === "error") entry.lastError = note;
    counts[verdict]++;
    entries.push(entry);
    const tag = verdict === "ok" ? "ok  " : verdict.toUpperCase();
    console.log(`citation-check: [${i + 1}/${targets.length}] ${tag} ${t.url}${note ? " — " + note : ""}`);
    if (i < targets.length - 1) await sleep(DELAY_MS);
  }

  /* anything gone that the ledger didn't already call gone fires: a link that
     worked, one that had only ever errored, or one added since the last sweep.
     With no ledger every link is new, so the first sweep of all only records. */
  const newGone = entries
    .filter((e) => {
      return e.verdict === "gone" && prev.size > 0 && prev.get(e.url)?.verdict !== "gone";
    })
    .map((e) => e.url);
  const newMoved = entries
    .filter((e) => {
      const was = prev.get(e.url);
      return e.verdict === "moved" && (!was || was.verdict !== "moved" || was.finalUrl !== e.finalUrl);
    })
    .map((e) => e.url);

  /* state writes are change-triggered, not run-triggered: compare the
     identity tuple (url set + per-entry verdict/finalUrl/redirects/hops/
     lastError/wayback) */
  const identity = (list) =>
    JSON.stringify(list.map((e) => [e.url, e.verdict, e.finalUrl, e.redirects, e.hops || [], e.lastError || "", e.wayback || ""]).sort());
  const prevList = [...prev.values()];
  const inconclusive = counts.error / entries.length > ERROR_TOLERANCE;
  const writeState = () =>
    writeFileSync(STATE, JSON.stringify({ version: 1, generated: today(), links: entries }, null, 2) + "\n");
  /* classification lands FIRST: if a hung save or the runner's timeout
     kills the process from here on, the week's verdicts are already on
     disk. The wayback pass then mutates entries in place (stamps) and a
     second identity compare decides whether anything new needs writing. */
  const dirty = prevList.length !== entries.length || identity(prevList) !== identity(entries);
  if (dirty) {
    writeState();
    console.log(`citation-check: state changed — wrote ${STATE}`);
  } else {
    console.log("citation-check: no state change — link-health.json untouched");
  }
  const writtenIdentity = identity(entries);

  let wayback = null;
  if (WAYBACK_SAVE && !inconclusive) {
    wayback = await waybackSavePhase(entries, sw.since);
    if (identity(entries) !== writtenIdentity) {
      writeState();
      console.log("citation-check: wayback stamps landed — wrote link-health.json");
    }
  }

  const status = {
    verdict: 0,
    checked: entries.length,
    counts,
    newGone,
    newMoved,
  };
  if (wayback) status.wayback = wayback;
  if (newGone.length) {
    console.log(`citation-check: ${newGone.length} citation(s) newly gone`);
    status.verdict = 2;
    emit(2, status);
  }
  if (inconclusive) {
    console.log(`citation-check: ${counts.error}/${entries.length} errored — inconclusive, not an alarm`);
    status.verdict = 1;
    emit(1, status);
  }
  console.log(`citation-check: ok ${counts.ok}, wall ${counts.wall}, moved ${counts.moved}, gone ${counts.gone}, error ${counts.error}`);
  emit(0, status);
}

main().catch((e) => {
  console.error("citation-check: internal error: " + (e && e.message ? e.message : e));
  emit(1, { verdict: 1, reason: "internal error", error: String(e && e.message ? e.message : e) });
});
