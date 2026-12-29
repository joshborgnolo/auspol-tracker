#!/usr/bin/env node
/* ====================================================================
   Fixture tests for check-citations.mjs — the citation sweep's verdicts
   and exit classes, driven end to end by local HTTP servers it cannot
   tell from the open web.

   The script's whole contract IS its exit classes plus its per-host
   wall rules, so each case is one fixture state, one spawn of the real
   script against it, one LINK_STATUS line parsed off stdout. Wall rules
   are host-keyed, so the fixtures lean on two facts: `127.0.0.1` and
   `localhost` are DIFFERENT hostnames that resolve to the same server
   (enough to build a cross-host redirect chain), and the rules accept
   a host:port pin so several independent rule-sets can coexist.

     australian-style wall   200 + "No Cookies" title -> wall, never ok
     news24-style wall       404 + "Nocookies" title  -> wall, never gone
     any2xx shell            200 at an any2xx host    -> wall
     plain ok / gone         200 -> ok, 404  -> gone
     pdf identity            application/pdf -> ok; text/html -> error
     redirect drift          127.0.0.1 -(301,302,302)-> localhost wall -> moved,
                             intermediates ledgered as hops (mapping first)
     pre-wall hops           same-host chain into a wall keeps its middle hop
     one-hop move            a single redirect has no intermediates to record
     transitions             ok/wall/moved/error -> gone fires exit 2
     born dead               a link added since the last sweep that is gone fires too
     past terms              CITATION_CHECK_PAST: a list of the dead, and what isn't on it fires
     added only              CITATION_CHECK_BASE checks just what a push added
     steady gone             gone staying gone stays green (exit 0)
     inconclusive            everything refuses -> exit 1
     error carry-forward     a transient error keeps the old verdict
     state idempotence       a no-change run leaves the file byte-identical
     direction + issues      SEC direction[] and Ipsos issues.json rows are
                             swept beside the poll rows

   Run:  node .build/test-citation-check.mjs    exits non-zero on failure
   ==================================================================== */

import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileP = promisify(execFile);
const SCRIPT = fileURLToPath(new URL("./check-citations.mjs", import.meta.url));

let fails = 0;
const ok = (name, cond, extra = "") => {
  if (!cond) fails++;
  console.log(`  ${cond ? "ok  " : "FAIL"} ${name}${cond ? "" : (extra ? `\n      ${extra}` : "")}`);
};

/* --- fixture infrastructure -------------------------------------------- */
function serve(router) {
  const server = createServer((req, res) => {
    const out = router(req.url, req.headers.host);
    if (!out) { res.writeHead(404); return res.end("not found"); }
    const [status, body, headers = {}] = out;
    res.writeHead(status, { "content-type": "text/html", ...headers });
    res.end(body);
  });
  // listen dual-stack: the drift case introduces `localhost` as a second
  // hostname, and localhost may resolve to ::1
  return new Promise((resolve) => server.listen(0, () =>
    resolve({ server, port: server.address().port })));
}

const AUS_WALL = "<html><head><title>No Cookies | The Australian</title></head><body>walled</body></html>";
const N24_WALL = "<html><head><title>Nocookies</title></head><body>walled</body></html>";
const PAGE = "<html><head><title>Some poll coverage</title></head><body>story</body></html>";
const SHELL = "<html><head><title>JavaScript is required</title></head><body></body></html>";
const NC_BOT = "<html><body><h2>You might have been detected and blocked as a crawler bot!</h2></body></html>";
const CF_SHELL = "<html><head><title>Just a moment...</title></head><body>challenge</body></html>";

/* a temp dir holding a polls fixture + optional state seed; returns paths */
function fixtureDir(links, seed) {
  const dir = mkdtempSync(join(tmpdir(), "cite-check-"));
  const polls = {
    polls: links.map((l) => ({ url: l })),
    pollsterRules: {},
  };
  writeFileSync(join(dir, "polls.json"), JSON.stringify(polls));
  const state = join(dir, "link-health.json");
  if (seed) writeFileSync(state, JSON.stringify({ version: 1, generated: "2026-08-24", links: seed }, null, 2));
  return {
    dir, state,
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}
const seedEntry = (url, verdict, over = {}) =>
  ({ url, fields: ["url"], lastChecked: "2026-08-24", verdict, finalUrl: url, redirects: 0, status: 200, note: "", ...over });

async function run(dir, wallRules, extraEnv = {}) {
  const env = {
    ...process.env,
    CITATION_CHECK_POLLS: join(dir, "polls.json"),
    CITATION_CHECK_STATE: join(dir, "link-health.json"),
    // the script's default is the repo's own issues.json — never the fixture's
    CITATION_CHECK_ISSUES: join(dir, "issues.json"),
    // same for the second jurisdiction's data file
    CITATION_CHECK_VIC: join(dir, "vic-polls.json"),
    CITATION_CHECK_DELAY_MS: "0",
    CITATION_CHECK_TIMEOUT_MS: "8000",
    CITATION_CHECK_429_BACKOFF_MS: "20",
    CITATION_CHECK_WALL_JSON: JSON.stringify(wallRules),
    ...extraEnv,
  };
  let code = 0, stdout = "", stderr = "";
  try {
    ({ stdout, stderr } = await execFileP(process.execPath, [SCRIPT], { env, maxBuffer: 4 << 20 }));
  } catch (e) {
    code = e.code; stdout = e.stdout || ""; stderr = e.stderr || "";
  }
  const m = stdout.match(/LINK_STATUS (\{.*\})/);
  return { code, stdout, stderr, status: m ? JSON.parse(m[1]) : null };
}
const verdictOf = (dir, url) => JSON.parse(readFileSync(join(dir, "link-health.json"), "utf8")).links.find((e) => e.url === url);

/* --- core verdict battery ---------------------------------------------- */
{
  /* three rule-sets on three ports: s1 proves both title rules (200-wall
     and 404-wall on the same port, told apart by status), s2 any2xx, s3 none */
  const s1 = await serve((path) =>
    path === "/aus" ? [200, AUS_WALL] :
    path === "/n24" ? [404, N24_WALL] : null);
  const s2 = await serve((path) => path === "/shell" ? [200, SHELL] : null);
  const s3 = await serve((path) =>
    path === "/ok" ? [200, PAGE] :
    path === "/doc.pdf" ? [200, "%PDF-1.4 fake-bytes", { "content-type": "application/pdf" }] :
    path === "/fake.pdf" ? [200, PAGE] :
    path === "/dead" ? [404, PAGE] : null);
  /* the News-Corp-flavoured wall: the block page arrives at 403 with NO
     title tag, so only a body regex can see it */
  const s4 = await serve((path) =>
    path === "/nc-bot" ? [403, NC_BOT] :
    path === "/cf" ? [403, CF_SHELL] : null);
  const u = (p, path) => `http://127.0.0.1:${p}${path}`;
  const links = [
    u(s1.port, "/aus"), u(s1.port, "/n24"), u(s2.port, "/shell"),
    u(s3.port, "/ok"), u(s3.port, "/doc.pdf"), u(s3.port, "/fake.pdf"), u(s3.port, "/dead"),
    u(s4.port, "/nc-bot"), u(s4.port, "/cf"),
  ];
  const rules = [
    { host: `127.0.0.1:${s1.port}`, status: 200, titleRe: "no cookies" },
    { host: `127.0.0.1:${s1.port}`, status: 404, titleRe: "nocookies" },
    { host: `127.0.0.1:${s2.port}`, any2xx: true },
    { host: `127.0.0.1:${s4.port}`, bodyRe: "crawler bot" },
    { host: `127.0.0.1:${s4.port}`, titleRe: "^just a moment" },
  ];
  const fx = fixtureDir(links);
  const r = await run(fx.dir, rules);
  ok("battery: exit 0", r.code === 0, r.stdout + r.stderr);
  const c = r.status?.counts || {};
  ok("battery: 200+No Cookies -> wall", verdictOf(fx.dir, u(s1.port, "/aus"))?.verdict === "wall",
    JSON.stringify(verdictOf(fx.dir, u(s1.port, "/aus"))));
  ok("battery: 404+Nocookies -> wall (not gone)", verdictOf(fx.dir, u(s1.port, "/n24"))?.verdict === "wall",
    JSON.stringify(verdictOf(fx.dir, u(s1.port, "/n24"))));
  ok("battery: any2xx shell -> wall", verdictOf(fx.dir, u(s2.port, "/shell"))?.verdict === "wall");
  ok("battery: 403 crawler-bot body -> wall (bodyRe, status-free)", verdictOf(fx.dir, u(s4.port, "/nc-bot"))?.verdict === "wall",
    JSON.stringify(verdictOf(fx.dir, u(s4.port, "/nc-bot"))));
  ok("battery: 403 Cloudflare challenge title -> wall", verdictOf(fx.dir, u(s4.port, "/cf"))?.verdict === "wall",
    JSON.stringify(verdictOf(fx.dir, u(s4.port, "/cf"))));
  ok("battery: a wall with no redirects carries no hops key", !("hops" in verdictOf(fx.dir, u(s4.port, "/nc-bot"))),
    JSON.stringify(verdictOf(fx.dir, u(s4.port, "/nc-bot"))));
  ok("battery: plain 200 -> ok", verdictOf(fx.dir, u(s3.port, "/ok"))?.verdict === "ok");
  ok("battery: real pdf -> ok", verdictOf(fx.dir, u(s3.port, "/doc.pdf"))?.verdict === "ok");
  ok("battery: pdf url serving html -> error, never gone", verdictOf(fx.dir, u(s3.port, "/fake.pdf"))?.verdict === "error",
    JSON.stringify(verdictOf(fx.dir, u(s3.port, "/fake.pdf"))));
  ok("battery: plain 404 -> gone", verdictOf(fx.dir, u(s3.port, "/dead"))?.verdict === "gone");
  /* a first-run gone is reported but fires no transition; 1/9 errors is
     under the inconclusive bar */
  ok("battery: no newGone, no alarm on a seeded-file-free first run", r.status?.newGone?.length === 0 && r.code === 0,
    JSON.stringify(r.status));

  /* idempotence: second run against the same fixtures writes nothing */
  const before = readFileSync(fx.state, "utf8");
  const r2 = await run(fx.dir, rules);
  ok("idempotent: second run exits 0 and leaves state byte-identical",
    r2.code === 0 && readFileSync(fx.state, "utf8") === before, r2.stdout);
  s1.server.close(); s2.server.close(); s3.server.close(); s4.server.close();
  fx.cleanup();
}

/* --- redirect drift: 127.0.0.1 to localhost is a cross-host chain ------
   Mirrors the live skynews -> news24 shape: the ORIGINAL host 301s to the
   article on the new host (the publisher's own mapping — the actionable
   hop), which then 302s into the wall machinery and lands on the wall. */
{
  const srv = await serve((path) => {
    if (path === "/sky")
      return [301, "", { location: `http://localhost:${srv.port}/australia-news/politics/slug/news-story/abc123` }];
    if (path === "/australia-news/politics/slug/news-story/abc123")
      return [302, "", { location: `/remote/check_cookie.html?url=${encodeURIComponent(`http://localhost:${srv.port}/australia-news/politics/slug/news-story/abc123`)}` }];
    if (path.startsWith("/remote/check_cookie.html"))
      return [302, "", { location: "/nocookies?a=A.flavipes" }];
    if (path.startsWith("/nocookies")) return [404, N24_WALL];
    return null;
  });
  const url = `http://127.0.0.1:${srv.port}/sky`;
  const mapping = `http://localhost:${srv.port}/australia-news/politics/slug/news-story/abc123`;
  const rules = [{ host: `localhost:${srv.port}`, status: 404, titleRe: "nocookies" }];
  const fx = fixtureDir([url]);
  const r = await run(fx.dir, rules);
  const e = verdictOf(fx.dir, url);
  ok("drift: cross-host chain into a wall -> moved, not wall, not gone", r.code === 0 && e?.verdict === "moved",
    `verdict=${e?.verdict} code=${r.code}\n${r.stdout}`);
  ok("drift: three redirects counted, finalUrl lands on the wall endpoint",
    e?.redirects === 3 && new URL(e.finalUrl).hostname === "localhost" && e.finalUrl.includes("nocookies"),
    JSON.stringify(e));
  ok("drift: hops records the intermediate chain, publisher mapping first",
    Array.isArray(e?.hops) && e.hops.length === 2 && e.hops[0] === mapping &&
    e.hops[1].startsWith(`http://localhost:${srv.port}/remote/check_cookie.html`),
    JSON.stringify(e?.hops));
  ok("drift: appears in newMoved headline", r.status?.newMoved?.includes(url), JSON.stringify(r.status));
  /* and once recorded, a steady chain is not re-reported */
  const before2 = readFileSync(fx.state, "utf8");
  const r2 = await run(fx.dir, rules);
  ok("drift: steady chain does not re-fire newMoved", r2.status?.newMoved?.length === 0, JSON.stringify(r2.status));
  ok("drift: steady chain leaves state byte-identical", readFileSync(fx.state, "utf8") === before2);
  srv.server.close();
  fx.cleanup();
}

/* --- a same-host wall reached through a redirect keeps its middle hop --- */
{
  const srv = await serve((path) => {
    if (path === "/start") return [302, "", { location: "/mid" }];
    if (path === "/mid") return [302, "", { location: "/walled" }];
    if (path === "/walled") return [403, NC_BOT];
    return null;
  });
  const url = `http://127.0.0.1:${srv.port}/start`;
  const rules = [{ host: `127.0.0.1:${srv.port}`, bodyRe: "crawler bot" }];
  const fx = fixtureDir([url]);
  const r = await run(fx.dir, rules);
  const e = verdictOf(fx.dir, url);
  ok("prewall: same-host redirect chain into a wall -> wall", r.code === 0 && e?.verdict === "wall",
    `verdict=${e?.verdict}\n${r.stdout}`);
  ok("prewall: the one intermediate hop is recorded",
    JSON.stringify(e?.hops) === JSON.stringify([`http://127.0.0.1:${srv.port}/mid`]), JSON.stringify(e));
  srv.server.close();
  fx.cleanup();
}

/* --- a one-redirect move has no intermediates to record ----------------- */
{
  const srv = await serve((path) => {
    if (path === "/old") return [301, "", { location: "/new" }];
    if (path === "/new") return [200, PAGE];
    return null;
  });
  const url = `http://127.0.0.1:${srv.port}/old`;
  const fx = fixtureDir([url]);
  const r = await run(fx.dir, []);
  const e = verdictOf(fx.dir, url);
  ok("one-hop move: moved, finalUrl is the target, no hops key",
    r.code === 0 && e?.verdict === "moved" && e.finalUrl.endsWith("/new") && !("hops" in e),
    JSON.stringify(e));
  srv.server.close();
  fx.cleanup();
}

/* --- transitions fire exit 2 ------------------------------------------- */
for (const [name, seedVerdict] of [["ok", "ok"], ["wall", "wall"], ["moved", "moved"], ["error", "error"]]) {
  const srv = await serve(() => [404, PAGE]);
  const url = `http://127.0.0.1:${srv.port}/was-${name}`;
  const fx = fixtureDir([url], [seedEntry(url, seedVerdict)]);
  const r = await run(fx.dir, []);
  ok(`transition ${name}->gone: exit 2 naming the url`,
    r.code === 2 && r.status?.newGone?.includes(url),
    `code=${r.code} ${JSON.stringify(r.status)}\n${r.stdout}${r.stderr}`);
  ok(`transition ${name}->gone: state now records gone`, verdictOf(fx.dir, url)?.verdict === "gone");
  srv.server.close();
  fx.cleanup();
}

/* --- steady gone stays green -------------------------------------------- */
{
  const srv = await serve(() => [404, PAGE]);
  const url = `http://127.0.0.1:${srv.port}/already-known-dead`;
  const fx = fixtureDir([url], [seedEntry(url, "gone", { status: 404 })]);
  const r = await run(fx.dir, []);
  ok("steady gone: exit 0, no newGone", r.code === 0 && r.status?.newGone?.length === 0,
    `code=${r.code} ${JSON.stringify(r.status)}`);
  srv.server.close();
  fx.cleanup();
}

/* --- a link that was dead when it was added ------------------------------
   Wolf & Smith's 13 May 2026 link was mistyped on 17 Dec (p5zaxa for p5zxaa)
   and two sweeps logged it "gone" without a word, as it had never worked. */
{
  const srv = await serve((path) => (path === "/typo" ? [404, PAGE] : [200, PAGE]));
  const u = (p) => `http://127.0.0.1:${srv.port}${p}`;
  const fx = fixtureDir([u("/known"), u("/typo")], [seedEntry(u("/known"), "ok")]);
  const r = await run(fx.dir, []);
  ok("born dead: exit 2 naming the new url", r.code === 2 && JSON.stringify(r.status?.newGone) === JSON.stringify([u("/typo")]),
    `code=${r.code} ${JSON.stringify(r.status)}`);
  const r2 = await run(fx.dir, []);
  ok("born dead: said once, not every week", r2.code === 0 && r2.status?.newGone?.length === 0, JSON.stringify(r2.status));
  srv.server.close();
  fx.cleanup();
}

/* --- a 404 in a sweep full of errors still fires: the ledger records it as
   gone now, so next week's sweep would say nothing */
{
  const srv = await serve((path) => (path === "/dead" ? [404, PAGE] : [500, PAGE]));
  const u = (p) => `http://127.0.0.1:${srv.port}${p}`;
  const fx = fixtureDir([u("/a"), u("/b"), u("/dead")], [seedEntry(u("/a"), "ok"), seedEntry(u("/b"), "ok"), seedEntry(u("/dead"), "ok")]);
  const r = await run(fx.dir, []);
  ok("errors all round: the 404 still fires", r.code === 2 && r.status?.newGone?.length === 1, `code=${r.code} ${JSON.stringify(r.status)}`);
  srv.server.close();
  fx.cleanup();
}

/* --- only what a push added ---------------------------------------------- */
{
  const asked = [];
  let slow = 0;
  const srv = await serve((path) => {
    asked.push(path);
    if (path === "/typo" || path === "/old-dead") return [404, PAGE];
    if (path === "/slow") return slow++ ? [200, PAGE] : [404, PAGE];
    if (path === "/walled") return [403, NC_BOT];
    if (path === "/broken") return [500, PAGE];
    return [200, PAGE];
  });
  const u = (p) => `http://127.0.0.1:${srv.port}${p}`;
  const rules = [{ host: `127.0.0.1:${srv.port}`, bodyRe: "crawler bot" }];
  const added = async (before, after) => {
    const was = fixtureDir(before.map(u)), now = fixtureDir(after.map(u));
    asked.length = 0;
    const r = await run(now.dir, rules, { CITATION_CHECK_BASE: was.dir, CITATION_CHECK_RECHECK_MS: "10", CITATION_CHECK_WAYBACK: "1", CITATION_CHECK_WAYBACK_BASE: u("/wb") });
    const wrote = existsSync(now.state);
    was.cleanup(); now.cleanup();
    return { ...r, asked: [...asked], wrote };
  };
  const typo = await added(["/a", "/old-dead"], ["/a", "/old-dead", "/typo", "/b"]);
  ok("added: a new dead link exits 2 and is named", typo.code === 2 && JSON.stringify(typo.status?.newGone) === JSON.stringify([u("/typo")]), `code=${typo.code} ${typo.stdout}`);
  ok("added: links that were there before are not asked for", !typo.asked.includes("/a") && !typo.asked.includes("/old-dead"), typo.asked.join(" "));
  ok("added: a 404 is asked for twice before it counts", typo.asked.filter((p) => p === "/typo").length === 2, typo.asked.join(" "));
  ok("added: no ledger written, nothing archived", !typo.wrote && !typo.asked.some((p) => p.startsWith("/wb")), typo.asked.join(" "));
  const fine = await added(["/a"], ["/a", "/slow", "/walled", "/broken"]);
  ok("added: a paywall, an error and a page that was late all pass", fine.code === 0 && fine.status?.counts?.wall === 1 && fine.status.counts.error === 1 && fine.status.counts.ok === 1,
    `code=${fine.code} ${fine.stdout}`);
  const none = await added(["/a", "/b"], ["/a"]);
  ok("added: nothing new asks for nothing", none.code === 0 && none.asked.length === 0, `code=${none.code} ${none.asked}`);
  srv.server.close();
}

/* --- past terms' links --------------------------------------------------- */
{
  const asked = [], down = new Set(["/typo", "/old-dead"]);
  let ill = false;
  const srv = await serve((path) => {
    asked.push(path);
    if (path.startsWith("/refuse")) return [403, PAGE];
    if (ill) return [500, PAGE];
    return down.has(path) ? [404, PAGE] : [200, PAGE];
  });
  const u = (p) => `http://127.0.0.1:${srv.port}${p}`, alt = (p) => `http://localhost:${srv.port}${p}`;
  const fx = fixtureDir([u("/this-term")]), source = join(fx.dir, "cycle-source.json"), state = join(fx.dir, "past.json");
  const past = async (links) => {
    writeFileSync(source, JSON.stringify({ 2019: { polls: links.map((url, i) => (i % 2 ? { firm: "Galaxy", date: "2019-04-25", sources: [{ url, label: "x" }] } : { firm: "Galaxy", date: "2019-04-25", url })) } }));
    asked.length = 0;
    const r = await run(fx.dir, [], { CITATION_CHECK_PAST: "1", CITATION_CHECK_PAST_SOURCE: source, CITATION_CHECK_PAST_STATE: state, CITATION_CHECK_RECHECK_MS: "10", CITATION_CHECK_WAYBACK: "1", CITATION_CHECK_WAYBACK_BASE: u("/wb") });
    return { ...r, asked: [...asked], gone: Object.keys(JSON.parse(readFileSync(state, "utf8")).gone) };
  };
  const old = [u("/a"), u("/old-dead"), u("/this-term"), u("/page#one"), u("/page#two"), "https://infoweb-newsbank-com.ezproxy.sl.nsw.gov.au/x?docref=1", "https://web.archive.org/web/2017/http://x.au/"];
  const first = await past(old);
  ok("past: with no record yet, the dead are listed and nothing fires", first.code === 0 && JSON.stringify(first.gone) === JSON.stringify([u("/old-dead")]), `code=${first.code} ${first.stdout}`);
  ok("past: this term's links, NewsBank's and archive.org's are left out, and a page is asked for once", first.status?.checked === 3 && !first.asked.includes("/this-term"), first.asked.join(" "));
  ok("past: a 404 is asked for twice", first.asked.filter((p) => p === "/old-dead").length === 2, first.asked.join(" "));
  ok("past: this term's ledger is not written, and nothing is archived", !existsSync(fx.state) && !first.asked.some((p) => p.startsWith("/wb")));
  const typo = await past([...old, u("/typo")]);
  ok("past: a dead link not on the list exits 2 and names its poll", typo.code === 2 && JSON.stringify(typo.status?.newGone) === JSON.stringify([u("/typo")]) && /typo \(2019 term, Galaxy 2019-04-25\)/.test(typo.stdout), `code=${typo.code} ${typo.stdout}`);
  ok("past: said once", (await past([...old, u("/typo")])).code === 0);
  ill = true;
  const bad = await past([...old, u("/typo")]);
  ok("past: a site's bad day neither fires nor clears the list", bad.code === 0 && bad.gone.length === 2, `code=${bad.code} ${bad.gone}`);
  ill = false; down.delete("/old-dead");
  ok("past: a link that comes back, or is replaced, leaves the list", (await past(old)).gone.length === 0);
  const many = await past(Array.from({ length: 25 }, (_, i) => u("/refuse" + i)).concat(alt("/b")));
  ok("past: a site that refuses ten running is left alone, others go on", many.code === 0 && many.asked.filter((p) => p.startsWith("/refuse")).length === 10 && many.asked.includes("/b"), many.asked.join(" "));
  srv.server.close();
  fx.cleanup();
}

/* --- inconclusive when the sweep is mostly errors ----------------------- */
{
  const srv = await serve(() => [200, PAGE]);
  srv.server.close(); // nothing on the port
  const url = `http://127.0.0.1:${srv.port}/unreachable`;
  const fx = fixtureDir([url], [seedEntry(url, "ok")]);
  const r = await run(fx.dir, []);
  ok("inconclusive: exit 1, never 2", r.code === 1, `code=${r.code}\n${r.stdout}${r.stderr}`);
  ok("inconclusive: errored entry carries its previous verdict forward",
    verdictOf(fx.dir, url)?.verdict === "ok" && !!verdictOf(fx.dir, url)?.lastError,
    JSON.stringify(verdictOf(fx.dir, url)));
  fx.cleanup();
}

/* --- a lone gone inside a healthy sweep is just one entry --------------- */
{
  const srv = await serve((path) => (path === "/dead" ? [404, PAGE] : [200, PAGE]));
  const port = srv.port;
  const oks = Array.from({ length: 5 }, (_, i) => `http://127.0.0.1:${port}/ok${i}`);
  const gone = `http://127.0.0.1:${port}/dead`;
  const fx = fixtureDir([...oks, gone]);
  // six urls: one 404 and five ok -> 0 errors, exit 0 even though one is gone
  const r = await run(fx.dir, []);
  ok("small sweep: with no ledger yet, a gone is recorded and fires nothing", r.code === 0 && r.status?.counts?.gone === 1,
    `code=${r.code} ${JSON.stringify(r.status)}`);
  const state = JSON.parse(readFileSync(fx.state, "utf8"));
  ok("small sweep: state holds all six entries", state.links.length === 6);
  srv.server.close();
  fx.cleanup();
}

/* --- direction-only and issues rows join the sweep ----------------------
   SEC Newgate's direction[] waves and Ipsos's issues.json waves cite the
   same outbound pair (report + APC statement); a rot there is exactly as
   silent as a rot in polls[].url */
{
  const srv = await serve((path) => path.endsWith(".pdf")
    ? [200, "%PDF-simulated-bytes", { "content-type": "application/pdf" }]
    : [200, PAGE]);
  const port = srv.port;
  const dir = mkdtempSync(join(tmpdir(), "cite-check-"));
  writeFileSync(join(dir, "polls.json"), JSON.stringify({
    polls: [],
    direction: [{ url: `http://127.0.0.1:${port}/dir-story`, methodUrl: `http://127.0.0.1:${port}/dir-statement.pdf` }],
    pollsterRules: {},
  }));
  writeFileSync(join(dir, "issues.json"), JSON.stringify({
    salience: [{ source: `http://127.0.0.1:${port}/ipsos-report.pdf`, methodUrl: `http://127.0.0.1:${port}/ipsos-statement.pdf` }],
    ownership: [],
  }));
  const r = await run(dir, []);
  ok("direction+issues: exit 0, all four urls swept", r.code === 0 && r.status?.checked === 4,
    `code=${r.code} ${JSON.stringify(r.status)}\n${r.stdout}${r.stderr}`);
  ok("direction+issues: statement urls land in the ledger",
    !!verdictOf(dir, `http://127.0.0.1:${port}/dir-statement.pdf`) &&
    !!verdictOf(dir, `http://127.0.0.1:${port}/ipsos-statement.pdf`));
  ok("direction+issues: issues report tagged issues.source",
    verdictOf(dir, `http://127.0.0.1:${port}/ipsos-report.pdf`)?.fields?.includes("issues.source"));
  srv.server.close();
  rmSync(dir, { recursive: true, force: true });
}

/* --- tablesUrl and the second jurisdiction's sources join the sweep ----
   Newspoll (pooled)'s demographic-tables supplement lives on The
   Australian's origin CDN; a rot there would sit silent beside the
   article citation. And vic-polls.json is the archive's second ledger —
   its sourceUrl rows are provenance the same way polls[].url is. */
{
  const srv = await serve((path) => path.endsWith(".pdf")
    ? [200, "%PDF-simulated-bytes", { "content-type": "application/pdf" }]
    : [200, PAGE]);
  const port = srv.port;
  const dir = mkdtempSync(join(tmpdir(), "cite-check-"));
  writeFileSync(join(dir, "polls.json"), JSON.stringify({
    polls: [{
      url: `http://127.0.0.1:${port}/story`,
      tablesUrl: `http://127.0.0.1:${port}/tables.pdf`,
      date: "2026-09-01",
    }],
    pollsterRules: {},
  }));
  writeFileSync(join(dir, "vic-polls.json"), JSON.stringify({
    polls: [{ sourceUrl: `http://127.0.0.1:${port}/vic-wave`, date: "2026-10-01" }],
    threeParty: [{ sourceUrl: `http://127.0.0.1:${port}/vic-3cp`, fwEnd: "2026-10-05" }],
    leadership: [{ sourceUrl: `http://127.0.0.1:${port}/vic-leader`, date: "2026-10-03" }],
  }));
  const r = await run(dir, []);
  ok("tables+vic: exit 0, all five urls swept", r.code === 0 && r.status?.checked === 5,
    `code=${r.code} ${JSON.stringify(r.status)}\n${r.stdout}${r.stderr}`);
  ok("tables+vic: tables pdf tagged tablesUrl",
    verdictOf(dir, `http://127.0.0.1:${port}/tables.pdf`)?.fields?.includes("tablesUrl"));
  ok("tables+vic: vic rows swept from all three lists",
    ["vic-wave", "vic-3cp", "vic-leader"].every((s) => !!verdictOf(dir, `http://127.0.0.1:${port}/${s}`)),
    r.status?.checked + " checked");
  ok("tables+vic: vic rows tagged vic.sourceUrl",
    verdictOf(dir, `http://127.0.0.1:${port}/vic-3cp`)?.fields?.includes("vic.sourceUrl"));
  srv.server.close();
  rmSync(dir, { recursive: true, force: true });
}

console.log(fails ? `\n${fails} FAILED` : "\ncitation-check test: all expectations held");
process.exit(fails ? 1 : 0);
