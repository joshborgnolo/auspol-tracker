#!/usr/bin/env node
/* ====================================================================
   Fixture tests for check-site.mjs — the deployed-site watchdog's exit
   classes, driven end to end by a local HTTP server it cannot tell from
   GitHub Pages.

   The script's whole contract IS its exit classes, so each case is one
   environmental state served from here, one spawn of the real script
   against it, one SITE_STATUS line parsed off stdout:

     happy            every served file matches (the root four and the
                      sitemap's satellite page), all assets resolve -> 0
     index mismatch   live bytes differ -> 2, firstDiffAt is the real offset
     feed mismatch    index matches, feed.xml doesn't -> 2 naming the file
     satellite        a sitemap page's bytes differ -> 2 naming the page
     missing asset    html matches but a referenced asset 404s -> 2 naming it
     shared asset     the satellites' shell asset 404s -> 2 naming it
     unlisted page    the sitemap names a page the commit lacks -> 2 (the
                      2026-09-06..25 blind spot: a missing file crashed the
                      checker, and the crash read as inconclusive, green)
     unreachable      nothing on the port -> 1 locally and on workflow_run,
                      but 2 on the scheduled backstop (nothing is deploying)
     http 404         the same split for a wrong answer (a Pages 404 page)
     grace flip       Pages-mid-deploy: wrong bytes twice, then right -> 0
     dirty tree       uncommitted served file outside CI -> refuse with 1
     ahead of origin  committed but unpushed outside CI -> refuse with 1

   Run:  node .build/test-site-check.mjs        exits non-zero on failure
   ==================================================================== */

import { createServer } from "node:http";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { SCANS } from "./shared/ledger-links.mjs";
import { pointAtScans } from "./stage-site.mjs";

const execFileP = promisify(execFile);
const SCRIPT = fileURLToPath(new URL("./check-site.mjs", import.meta.url));

let fails = 0;
const ok = (name, cond, extra = "") => {
  if (!cond) fails++;
  console.log(`  ${cond ? "ok  " : "FAIL"} ${name}${cond ? "" : (extra ? `\n      ${extra}` : "")}`);
};

/* --- the canonical deployed site ------------------------------------- */
const INDEX = `<!doctype html><html><head><link rel="preload" href="assets/somefont-a1b2c3.woff2">` +
  `<meta property="og:image" content="/assets/auspol-card.png"></head>` +
  `<body><div id="root"></div><script>fetch("assets/cycle-source.fbdfeeb3.json")</script></body></html>`;
const SITE = {
  "index.html": INDEX,
  "old/index.html": "<!doctype html><html><body>the old front page</body></html>",
  "feed.xml": "<?xml version=\"1.0\"?><rss><channel/></rss>",
  "sitemap.xml": "<?xml version=\"1.0\"?><urlset>" +
    "<url><loc>https://auspoltracker.com/</loc></url>" +
    "<url><loc>https://auspoltracker.com/archives/house/</loc></url></urlset>",
  "robots.txt": "User-agent: *\nAllow: /\n",
  // a satellite: the shared shell, named root-absolute as the real ones do
  "archives/house/index.html": "<!doctype html><html><head><link rel=\"stylesheet\" href=\"/assets/site-shell.css\">" +
    "</head><body>archive</body></html>",
  "assets/somefont-a1b2c3.woff2": Buffer.from("woff2-font-bytes"),
  "assets/site-shell.css": Buffer.from(".shell{}"),
  "assets/cycle-source.fbdfeeb3.json": Buffer.from("{\"cycles\":[]}"),
  "assets/auspol-card.png": Buffer.from("png-bytes"),
};

/* a fixture server: a router takes the request path and returns
   [status, body]. Anything unanswered is a 404. */
function serve(router) {
  const server = createServer((req, res) => {
    const path = req.url.replace(/^\//, "");
    const out = router(path, req);
    if (!out) { res.writeHead(404); return res.end(); }
    res.writeHead(out[0] ?? 200, { "content-type": /\.html?$|^$/.test(path) ? "text/html" : "application/octet-stream" });
    res.end(out[1]);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () =>
    resolve({ server, url: `http://127.0.0.1:${server.address().port}/` })));
}
const wholeSite = (over = {}) => (path) =>
  path in { ...SITE, ...over } ? [200, { ...SITE, ...over }[path]] : null;

function rootWith(over = {}) {
  const dir = mkdtempSync(join(tmpdir(), "site-check-root-"));
  const files = { ...SITE, ...over };
  for (const f of ["index.html", "old/index.html", "feed.xml", "sitemap.xml", "robots.txt", "archives/house/index.html"]) {
    if (files[f] == null) continue; // a case that leaves a file out of the commit
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), files[f]);
  }
  return dir;
}

/* the child runs ASYNC: spawnSync would freeze this process's event loop,
   and with it the fixture server the child is trying to fetch from */
async function run(url, root, extraEnv = {}) {
  /* Local semantics unless a case opts in. GITHUB_EVENT_NAME goes too: the
     daily `tests` run is itself a schedule event, and inheriting it turned
     every "local" unreachable case into the scheduled backstop (class 2). */
  const env = { ...process.env };
  delete env.GITHUB_ACTIONS;
  delete env.GITHUB_EVENT_NAME;
  Object.assign(env, extraEnv);
  const opts = {
    env: {
      ...env,
      SITE_CHECK_URL: url,
      SITE_CHECK_ROOT: root,
      SITE_CHECK_GRACE_MS: extraEnv.SITE_CHECK_GRACE_MS ?? "6000",
      SITE_CHECK_SLEEP_MS: "600",
    },
    maxBuffer: 4 << 20,
  };
  let code = 0, stdout = "", stderr = "";
  try {
    ({ stdout, stderr } = await execFileP(process.execPath, [SCRIPT], opts));
  } catch (e) {
    code = e.code; stdout = e.stdout || ""; stderr = e.stderr || "";
  }
  const m = stdout.match(/SITE_STATUS (\{.*\})/);
  return { code, stdout, stderr, status: m ? JSON.parse(m[1]) : null };
}

const made = [];
const close = (server, ...dirs) => server.close(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

/* --- happy path --------------------------------------------------------- */
{
  const { server, url } = await serve(wholeSite());
  const root = rootWith();
  const r = await run(url, root);
  ok("happy: exit 0", r.code === 0, r.stdout + r.stderr);
  ok("happy: verdict 0, 4 assets checked (the satellite's shell too), no failures", r.status?.verdict === 0 &&
    r.status?.assets?.checked === 4 && r.status?.assets?.failed?.length === 0,
    JSON.stringify(r.status));
  ok("happy: the sitemap's satellite page was compared", /archives\/house\/index\.html ok/.test(r.stdout), r.stdout);
  ok("happy: byte counts agree", r.status?.liveBytes === INDEX.length && r.status?.localBytes === INDEX.length);
  close(server, root);
}

/* --- third-party asset-looking citations are not our deployed files --- */
{
  const html = INDEX.replace("</body>", '<a href="https://acestrategies.au/assets/repository/documents/poll.pdf">Methodology</a></body>');
  const router = wholeSite();
  let url;
  const { server, url: bound } = await serve((path, req) => path === "index.html"
    ? [200, html.replace('content="/assets/auspol-card.png"', `content="${url}assets/auspol-card.png"`)]
    : router(path, req));
  url = bound;
  const rooted = html.replace('content="/assets/auspol-card.png"', `content="${url}assets/auspol-card.png"`);
  const root = rootWith({ "index.html": rooted });
  const r = await run(url, root);
  ok("off-site asset URL: same-host absolute URLs still checked, off-site ones skipped", r.code === 0 &&
    r.status?.assets?.checked === 4 && r.status?.assets?.failed?.length === 0,
    JSON.stringify(r.status) + r.stdout + r.stderr);
  close(server, root);
}

/* --- index mismatch: class 2 with the real first-diff offset ----------- */
{
  const tampered = INDEX.replace("<div id=\"root\">", "<div id=\"root\"X");
  // first actual byte difference, derived by comparing the strings directly
  let expectedOff = 0;
  while (INDEX[expectedOff] === tampered[expectedOff]) expectedOff++;
  const { server, url } = await serve(wholeSite({ "index.html": Buffer.from(tampered) }));
  const root = rootWith(); // clean local copy == SERVER'S other files
  const r = await run(url, root, { SITE_CHECK_GRACE_MS: "1800" });
  ok("index mismatch: exit 2", r.code === 2, r.stdout + r.stderr);
  ok("index mismatch: firstDiffAt is the tampered byte", r.code === 2 &&
    r.status?.firstDiffAt === expectedOff,
    `expected ${expectedOff}, got ${r.status?.firstDiffAt}`);
  ok("index mismatch: file named", r.status?.file === "index.html");
  close(server, root);
}

/* --- the deploy points our article links at the articles' own site (stage-site.mjs, 30 Dec 2026): the same page,
       until a link names another article or anything else moves ----------- */
{
  const ours = "https://auspoltracker.com/poll-articles/Polls_Age_1977-10-08_page-1.pdf";
  const page = `<!doctype html><html><body>é <a href="${ours}">scan</a><script>const a=${JSON.stringify(ours).replaceAll("/", "\\/")}</script></body></html>`;
  const stage = mkdtempSync(join(tmpdir(), "site-check-stage-"));
  writeFileSync(join(stage, "page.html"), page);
  const links = pointAtScans(stage, new Set(["Polls_Age_1977-10-08_page-1.pdf"])), served = readFileSync(join(stage, "page.html"), "utf8");
  ok("article links: the deploy's own step changed both", links === 2 && !served.includes("poll-articles"), served);
  const escapedOnly = served.replace(`href="${SCANS}Polls_Age_1977-10-08_page-1.pdf"`, `href="${ours}"`);
  for (const [name, live, code] of [["pointed at the articles' site", served, 0], ["escaped URLs only", escapedOnly, 0], ["another article", served.replace("page-1.pdf\"", "page-2.pdf\""), 2], ["other text", served.replace(">scan<", ">scam<"), 2]]) {
    const { server, url } = await serve(wholeSite({ "archives/house/index.html": Buffer.from(live) }));
    const root = rootWith({ "archives/house/index.html": page });
    const r = await run(url, root, { SITE_CHECK_GRACE_MS: "1800" });
    ok(`article links, ${name}: exit ${code}`, r.code === code, r.stdout + r.stderr);
    close(server, root);
  }
  rmSync(stage, { recursive: true, force: true });
}

/* --- secondary-file mismatch: class 2, index itself clean -------------- */
{
  const { server, url } = await serve(wholeSite({ "feed.xml": Buffer.from("<rss>older bytes</rss>") }));
  const root = rootWith();
  const r = await run(url, root, { SITE_CHECK_GRACE_MS: "1800" });
  ok("feed mismatch: exit 2 naming feed.xml", r.code === 2 && r.status?.file === "feed.xml",
    r.stdout + r.stderr);
  close(server, root);
}

/* --- missing hashed asset: class 2 naming the asset -------------------- */
{
  // the deployed html references an asset the server doesn't have (as if the
  // rename emitted index.html but not cycle-source.<hash>.json)
  const router = wholeSite();
  const { server, url } = await serve((path, req) =>
    path === "assets/cycle-source.fbdfeeb3.json" ? null : router(path, req));
  const root = rootWith();
  const r = await run(url, root, { SITE_CHECK_GRACE_MS: "1800" });
  ok("missing asset: exit 2", r.code === 2, r.stdout + r.stderr);
  ok("missing asset: failed[] names cycle-source", r.code === 2 &&
    r.status?.assets?.failed?.includes("assets/cycle-source.fbdfeeb3.json"),
    JSON.stringify(r.status?.assets));
  close(server, root);
}

/* --- a satellite page from the sitemap is stale: class 2 naming it ------ */
{
  const { server, url } = await serve(wholeSite({ "archives/house/index.html": Buffer.from("<html>older archive</html>") }));
  const root = rootWith();
  const r = await run(url, root, { SITE_CHECK_GRACE_MS: "1800" });
  ok("satellite mismatch: exit 2 naming the page", r.code === 2 && r.status?.file === "archives/house/index.html",
    r.stdout + r.stderr);
  close(server, root);
}

/* --- the shell asset every satellite loads is gone: class 2 naming it --- */
{
  const router = wholeSite();
  const { server, url } = await serve((path, req) =>
    path === "assets/site-shell.css" ? null : router(path, req));
  const root = rootWith();
  const r = await run(url, root, { SITE_CHECK_GRACE_MS: "1800" });
  ok("shared asset missing: exit 2 naming assets/site-shell.css", r.code === 2 &&
    r.status?.assets?.failed?.includes("assets/site-shell.css"), JSON.stringify(r.status));
  close(server, root);
}

/* --- the sitemap names a page this commit doesn't carry: class 2, not a
       crash filed as inconclusive (which is how auspol-polling.html's
       deletion blinded the watchdog from 2026-09-06 to 09-25) ------------- */
{
  const { server, url } = await serve(wholeSite());
  const root = rootWith({ "archives/house/index.html": null });
  const r = await run(url, root);
  ok("unlisted page: exit 2", r.code === 2, r.stdout + r.stderr);
  ok("unlisted page: names the file and why", r.status?.file === "archives/house/index.html" &&
    r.status?.reason === "served file missing from the commit", JSON.stringify(r.status));
  close(server, root);
}

/* --- unreachable, local/ad-hoc run: class 1 (a deploy may be in flight) - */
{
  const { server, url } = await serve(() => null);
  server.close(); // nothing on the port
  const root = rootWith();
  const r = await run(url, root);
  ok("unreachable (local): exit 1", r.code === 1, r.stdout + r.stderr);
  ok("unreachable (local): verdict 1 with reason", r.status?.verdict === 1 && !!r.status?.reason);
  rmSync(root, { recursive: true, force: true });
}

/* --- unreachable on workflow_run: still class 1 (Pages may be building) - */
{
  const { server, url } = await serve(() => null);
  server.close();
  const root = rootWith();
  const r = await run(url, root, { GITHUB_EVENT_NAME: "workflow_run" });
  ok("unreachable (workflow_run): exit 1", r.code === 1, r.stdout + r.stderr);
  rmSync(root, { recursive: true, force: true });
}

/* --- unreachable on the scheduled backstop: class 2, nothing is deploying */
{
  const { server, url } = await serve(() => null);
  server.close();
  const root = rootWith();
  const r = await run(url, root, { GITHUB_EVENT_NAME: "schedule" });
  ok("unreachable (schedule): exit 2", r.code === 2, r.stdout + r.stderr);
  ok("unreachable (schedule): verdict 2, reason unreachable", r.status?.verdict === 2 &&
    r.status?.reason === "unreachable", JSON.stringify(r.status));
  rmSync(root, { recursive: true, force: true });
}

/* --- a wrong answer: inconclusive on a deploy, a defect on the backstop - */
{
  // a Pages 404 (site unpublished, domain detached) arrives as text/html
  const { server, url } = await serve((path) => (path === "index.html" ? [404, "<html>404</html>"] : null));
  const root = rootWith();
  const onDeploy = await run(url, root, { GITHUB_EVENT_NAME: "workflow_run" });
  ok("http 404 (workflow_run): exit 1", onDeploy.code === 1, onDeploy.stdout + onDeploy.stderr);
  const backstop = await run(url, root, { GITHUB_EVENT_NAME: "schedule" });
  ok("http 404 (schedule): exit 2, reason http 404", backstop.code === 2 &&
    backstop.status?.reason === "http 404", JSON.stringify(backstop.status));
  close(server, root);
}

/* --- nonexistent host, local: DNS failure is also class 1 --------------- */
{
  const root = rootWith();
  const r = await run("https://this-host-does-not-exist.invalid/", root);
  ok("nonexistent host (local): exit 1", r.code === 1, r.stdout + r.stderr);
  rmSync(root, { recursive: true, force: true });
}

/* --- an asset answered 503: asked again, and missing only if it stays so -- */
for (const [name, bad, code] of [["503 once", 1, 0], ["503 every time", Infinity, 2]]) {
  let hits = 0;
  const router = wholeSite();
  const { server, url } = await serve((path, req) => {
    if (path !== "assets/site-shell.css") return router(path, req);
    return ++hits <= bad ? [503, "busy"] : router(path, req);
  });
  const root = rootWith();
  const r = await run(url, root);
  ok(`asset ${name}: exit ${code}`, r.code === code && hits === (code ? 3 : 2), `hits=${hits} code=${r.code}\n${r.stdout}`);
  ok(`asset ${name}: failed[] agrees`, JSON.stringify(r.status?.assets?.failed) === (code ? '["assets/site-shell.css"]' : "[]"), JSON.stringify(r.status));
  close(server, root);
}

/* --- grace flip: Pages finishes mid-check => retry then pass ------------ */
{
  let hits = 0;
  const router = wholeSite();
  const { server, url } = await serve((path, req) => {
    if (path !== "index.html") return router(path, req);
    hits++;
    return [200, hits <= 2 ? Buffer.from(SITE["index.html"] + "<!-- stale -->") : Buffer.from(SITE["index.html"])];
  });
  const root = rootWith();
  const r = await run(url, root, { SITE_CHECK_GRACE_MS: "20000" });
  ok("grace flip: retries then exits 0", r.code === 0 && hits >= 3,
    `hits=${hits} code=${r.code}\n${r.stdout}`);
  close(server, root);
}

/* --- dirty tree: local run refuses -------------------------------------- */
{
  const { server, url } = await serve(wholeSite());
  const root = rootWith();
  const git = (args) => execFileSync("git", args, { cwd: root, stdio: "pipe" });
  git(["init", "-q"]);
  git(["-c", "user.name=t", "-c", "user.email=t@t", "add", "."]);
  git(["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x"]);
  writeFileSync(join(root, "index.html"), SITE["index.html"] + "<!-- uncommitted rebuild -->");
  const r = await run(url, root);
  ok("dirty tree: refuses with exit 1", r.code === 1, r.stdout + r.stderr);
  ok("dirty tree: reason explains", /working tree dirty/.test(r.stdout));
  close(server, root);
}

/* --- committed but unpushed: local run refuses the same way ------------- */
{
  const { server, url } = await serve(wholeSite());
  const root = rootWith();
  const git = (args) => execFileSync("git", args, { cwd: root, stdio: "pipe" });
  git(["init", "-q"]);
  git(["-c", "user.name=t", "-c", "user.email=t@t", "add", "."]);
  git(["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x"]);
  // origin/main is the deployed state; HEAD carries one unpushed commit —
  // comparing it would read as a stale deploy, spurious class 2
  git(["update-ref", "refs/remotes/origin/main", "HEAD"]);
  writeFileSync(join(root, "index.html"), SITE["index.html"] + "<!-- unpushed commit -->");
  git(["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qam", "y"]);
  const r = await run(url, root);
  ok("ahead of origin: refuses with exit 1", r.code === 1, r.stdout + r.stderr);
  ok("ahead of origin: reason explains", /ahead of origin\/main/.test(r.stdout));
  close(server, root);
}

console.log(fails ? `\n${fails} FAILED` : "\nsite-check test: all expectations held");
process.exit(fails ? 1 : 0);
