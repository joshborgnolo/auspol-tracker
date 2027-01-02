// Shared helpers for the extract-*.mjs poll agents. One home for the pieces
// every extractor was carrying its own copy of: the retrying fetch, the
// month-name map, the HTML-to-text normaliser, and the .tmp+rename atomic
// write. Push a fix here and every house gets it — that's the point.
// Melbourne-date helpers ride along so a watcher or extractor can import
// one module for both text and date conventions.
import { writeFileSync, renameSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
export { melbourneDate, melbourneMinute } from "./melbourne-time.mjs";

export const FETCH_TIMEOUT_MS = 30_000;
export const FETCH_TRIES = 3;

// Paywalled/bot-walled sources check for a real browser string; the rest are
// happier with an honest crawler UA. Pick per call site (`ua` option).
export const BROWSER_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
export const TRACKER_UA = "Mozilla/5.0 (auspol-tracker data update)";

// Retrying text fetch. Resolves { url, text } so click-through redirects see
// their final URL. err.status is attached on HTTP failure; statuses in
// `fatalStatuses` (403/429 by default — walls don't lift on retry) break the
// loop instead of backing off. Backoff is 1.5s, 3s, … between tries.
export async function fetchText(url,
  { tries = FETCH_TRIES, timeoutMs = FETCH_TIMEOUT_MS, ua = BROWSER_UA,
    fatalStatuses = [403, 429] } = {}) {
  let lastErr;
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { "user-agent": ua },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: "follow",
      });
      if (!res.ok) {
        const e = new Error(`HTTP ${res.status}`);
        e.status = res.status;
        throw e;
      }
      return { url: res.url, text: await res.text() };
    } catch (err) {
      lastErr = err;
      if (fatalStatuses.includes(err.status)) break;
      if (i < tries) await new Promise((r) => setTimeout(r, 1500 * i));
    }
  }
  throw lastErr;
}

// fetchText's binary counterpart for the PDF-report agents, including the
// redirect target and their existing 60-second, retry-every-status behaviour.
export async function fetchBuffer(url, { tries = FETCH_TRIES, timeoutMs = 60_000, ua = TRACKER_UA } = {}) {
  let lastErr;
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { "user-agent": ua },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: "follow",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { buf: Buffer.from(await res.arrayBuffer()), finalUrl: res.url || url };
    } catch (err) {
      lastErr = err;
      if (i < tries) await new Promise((r) => setTimeout(r, 1500 * i));
    }
  }
  throw new Error(`fetch failed: ${url}: ${lastErr.message}`);
}

export function pdfToText(buf, slug, prefix) {
  const pdfPath = join(tmpdir(), `${prefix}-${slug}.pdf`);
  writeFileSync(pdfPath, buf);
  const bins = ["pdftotext", "/opt/homebrew/bin/pdftotext", "/usr/local/bin/pdftotext", "/usr/bin/pdftotext"];
  let lastErr;
  for (const bin of bins) {
    try {
      return execFileSync(bin, ["-layout", pdfPath, "-"], { encoding: "utf8", maxBuffer: 1 << 26 });
    } catch (err) {
      if (err.code === "ENOENT") { lastErr = err; continue; }
      throw new Error(`pdftotext failed on ${slug}: ${err.message.slice(0, 200)}`);
    }
  }
  throw lastErr;
}

// fetchText's sibling for sites that gate pages behind a cookie-check
// redirect: news24.com.au's Akamai front answers a cookieless request with
// a 302 to /remote/check_cookie.html that sets a cookie and redirects back,
// and fetch() drops Set-Cookie between hops, so the check never passes
// (plain fetch ended on a 404 "Nocookies" page). A browser keeps the cookie;
// this does the same with a per-call jar and manual redirects. No login, no
// paywall: the articles are free to read in any browser.
export async function fetchWithCookies(url,
  { tries = FETCH_TRIES, timeoutMs = FETCH_TIMEOUT_MS, ua = BROWSER_UA, maxHops = 8 } = {}) {
  let lastErr;
  for (let i = 1; i <= tries; i++) {
    try {
      const jar = new Map();
      let cur = url;
      for (let hop = 0; ; hop++) {
        if (hop > maxHops) throw new Error(`more than ${maxHops} redirects from ${url}`);
        const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
        const res = await fetch(cur, {
          headers: { "user-agent": ua, accept: "text/html,application/xhtml+xml,*/*;q=0.8", "accept-language": "en-AU,en;q=0.9",
            ...(cookie ? { cookie } : {}) },
          redirect: "manual", signal: AbortSignal.timeout(timeoutMs),
        });
        for (const sc of res.headers.getSetCookie?.() ?? []) {
          const kv = sc.split(";")[0], eq = kv.indexOf("=");
          if (eq > 0) jar.set(kv.slice(0, eq).trim(), kv.slice(eq + 1).trim());
        }
        const loc = res.headers.get("location");
        if (res.status >= 300 && res.status < 400 && loc) { cur = new URL(loc, cur).href; continue; }
        if (!res.ok) { const e = new Error(`HTTP ${res.status}`); e.status = res.status; throw e; }
        return { url: cur, text: await res.text() };
      }
    } catch (err) {
      lastErr = err;
      if (i < tries) await new Promise((r) => setTimeout(r, 1500 * i));
    }
  }
  throw lastErr;
}

// Month names → 0-indexed month number (full and abbreviation forms, plus
// the "sept" Australians actually write).
export const MONTHS = { january: 0, jan: 0, february: 1, feb: 1, march: 2, mar: 2, april: 3, apr: 3,
  may: 4, june: 5, jun: 5, july: 6, jul: 6, august: 7, aug: 7, september: 8, sep: 8, sept: 8,
  october: 9, oct: 9, november: 10, nov: 10, december: 11, dec: 11 };

// HTML → plain text: drop script/style, tags to spaces, decode the entities
// poll prose actually carries, straighten curly quotes so downstream
// ASCII-based regexes can rely on a single quote shape, collapse whitespace.
export function clean(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&rsquo;|&lsquo;|&#8217;/gi, "'")
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/&mdash;/gi, "—")
    .replace(/&ndash;/gi, "–")
    .replace(/\s+/g, " ")
    .trim();
}

// Atomic write: data files must never sit half-written between the tmp open
// and the rename. Same "<path>.tmp + rename" convention every writer uses,
// hosted once instead of copied to a dozen places.
export function writeAtomic(path, str) {
  writeFileSync(path + ".tmp", str);
  renameSync(path + ".tmp", path);
}

// Bounded fan-out: `job(item, i)` over `items` with at most `limit` promises
// in flight, results in item order. A rejection propagates (and drops the
// run) unless the caller's job wrapper handles it, matching the serial loops
// these replace. Fetch fan-outs stay at 2–3 — one wedged host response
// (FETCH_TIMEOUT_MS) then costs seconds of overlap, not a stalled run, and
// the pollster's server still sees a trickle rather than a burst.
export async function pool(items, limit, job) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await job(items[i], i);
    }
  }));
  return out;
}
