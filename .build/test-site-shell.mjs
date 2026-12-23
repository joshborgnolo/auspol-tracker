/* test-site-shell.mjs – pins .build/site-shell.mjs: every satellite carries
   the current shell (a page edited around it, or a shell changed without
   re-applying, fails here rather than drifting on the live site), applying
   it is idempotent, it retires the old back pill and satellite note, it
   honours an explicit theme both ways, and nothing – shell or main page –
   links the pages the user wants left unlisted, /prediction/, /vic/ and
   /atlas/. Runs after the build in npm test (the shell's CSS names the
   wordmark font by the hash the build gives it). */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT, SHELL_PAGES, applyShell, shellDrift, shellCss, shellJs, shellHeader, shellFooter, mainChrome } from "./site-shell.mjs";

// ---- every listed page is current, and carries each part once --------------------------
assert.deepEqual(shellDrift(), [], "a satellite is out of step with its shell – run node .build/site-shell.mjs and commit the pages");
for (const p of SHELL_PAGES) {
  const html = fs.readFileSync(path.join(ROOT, p.file), "utf8");
  for (const r of ["head", "header", "footer"])
    assert.equal(html.split(`<!--shell:${r}-->`).length - 1, 1, `${p.file}: one shell ${r}`);
  assert.ok(!/class="ss-back"/.test(html), `${p.file}: the retired back pill is gone`);
  assert.ok(/<main id="sh-content"/.test(html), `${p.file}: the skip link has its target`);
  assert.equal((html.match(/an unofficial aggregator of published federal opinion polling/g) || []).length, 1,
    `${p.file}: the strap-line once, in the colophon`);
}

// ---- the markup's variants ----------------------------------------------------------
assert.ok(/href="\/contact\/"/.test(shellFooter({})), "the footer opens the contact page");
assert.ok(!/stored <a href="\/(archives|provenance)\/">here<\/a>/.test(shellFooter({ page: "archives" })), "an archive page doesn't point at the archives/provenance hub");
assert.ok(/estimates only\./.test(shellFooter({})), "the disclaimer rides the colophon");
assert.equal((shellHeader({}).match(/<a class="sh-tab[" ]/g) || []).length, 4, "the four views on the bar, and nothing else");
// the ☰ menu: the main page's menu pages, Info for the pinned phone bar – the
// preference-flows explainer joined the main-page set 2026-10-15 as the
// /flows-explained/ tab page, the one entry every satellite's menu now carries
{
  const h = shellHeader({});
  assert.ok(h.includes('class="sh-tab sh-menu-btn" aria-haspopup="menu"'), "the bar ends in the ☰ button");
  for (const href of ["/poll-disagreement/", "/preference-flows/", "/old/flows-explained/", "/public-opinion/", "/changelog/", "/old/info/"])
    assert.ok(new RegExp(`<a role="menuitem"[^>]*href="${href}"`).test(h), `the menu links ${href}`);
  assert.ok(!/sh-menu-sep/.test(h + shellCss()), "the menu's explainer separator is retired");
  assert.ok(/class="sh-menu-item sh-menu-info"/.test(h), "Info rides the menu for the pinned phone bar");
  /* the explainer's twin-row flow-table figure (menu-lines.js's fig.rows):
     the satellites' fillMenu must draw it, their CSS dress it - a satellite
     menu rendered as the plain chip instead means this mirror drifted */
  assert.ok(shellJs().includes("ln.fig.rows") && shellJs().includes("sh-menu-fr"), "fillMenu renders fig.rows");
  for (const cls of [".sh-menu-item.sh-menu-wide", ".sh-menu-fr", ".sh-menu-fv", ".sh-menu-fc"])
    assert.ok(shellCss().includes(cls), `shell CSS dresses ${cls}`);
  assert.ok(shellCss().includes(".sh-menu-f .tm-grn") && shellCss().includes(".sh-menu-f .tm-oth"), "the trio's party tones live in the shell CSS");
}

// ---- the unlisted pages stay unlisted ----------------------------------------------------
// a link a reader can follow: an <a href> in a page, an href: prop in the main page's
// compiled views (a page's own canonical <link> and og:url are not links)
const unlisted = /(?:<a\b[^>]*\bhref=|\bhref:\s*)"(?:https:\/\/auspoltracker\.com)?\/(?:prediction|atlas|vic)\//;
assert.ok(!unlisted.test(shellHeader({}) + shellFooter({})), "the shell links neither /prediction/, /atlas/ nor /vic/");
for (const f of ["index.html", ...SHELL_PAGES.map((p) => p.file)])
  assert.ok(!unlisted.test(fs.readFileSync(path.join(ROOT, f), "utf8")), `${f} links /prediction/ or /atlas/ or /vic/`);

// ---- applyShell on a page it has never seen ------------------------------------------------
const page = `<!DOCTYPE html>
<html><head>
<style>
:root { --bg: white; --ink: black; }
@media (prefers-color-scheme: dark) {
  :root { --bg: black; --ink: white; }
}
@media (prefers-color-scheme: dark) { .pos { color: pink; } .neg, .odd { color: blue; } }
/* ------- back to the interactive tracker (the static page's .ss-back pill) */
.ss-back { position: fixed; }
.ss-back:hover { border-color: red; }

p { margin: 0; }
</style>
</head>
<body>
<main class="frame-wrap">
  <h1>A page</h1>
  <p class="ss-note">A note of its own.</p>
  <p class="ss-note">This is a satellite archive page of <a href="/">auspol tracker</a>, an unofficial aggregator of published federal opinion polling. The live, interactive tracker carries the current aggregates, charts and per-poll archive.</p>
  <p class="ss-note">This is a satellite page of <a href="/">auspol tracker</a>, an unofficial aggregator of published federal opinion polling. Figures are computed from AEC results.</p>
</main>
<a class="ss-back" href="/">&larr; Back to the interactive tracker</a>
</body>
</html>
`;
const once = applyShell(page, { page: "archives" });
assert.equal(applyShell(once, { page: "archives" }), once, "idempotent");
assert.ok(!/ss-back/.test(once), "the pill, its rules and its comment are gone");
assert.ok(!/satellite archive page/.test(once), "the satellite note is gone");
assert.ok(/<p class="ss-note">Figures are computed from AEC results\.<\/p>/.test(once), "a note with more in it keeps the rest");
assert.ok(/<p class="ss-note">A note of its own\.<\/p>/.test(once), "an unrelated note stays");
// an explicit light choice switches the page's own dark rules off; an explicit dark one on
assert.ok(/:root:not\(\.sh-light\) \{ --bg: black; --ink: white; \}/.test(once), "the dark tokens are scoped");
assert.ok(/:root:not\(\.sh-light\) \.pos \{ color: pink; \}/.test(once), "so are the dark element rules");
assert.ok(/:root:not\(\.sh-light\) \.neg, :root:not\(\.sh-light\) \.odd \{/.test(once), "every selector of a list");
assert.ok(/:root\.sh-dark \{ --bg: black; --ink: white; \}/.test(once), "the dark tokens, for a chosen dark");
assert.ok(/:root\.sh-dark \.neg, :root\.sh-dark \.odd \{ color: blue; \}/.test(once), "the dark element rules, for a chosen dark");
assert.ok(/<body>\n<!--shell:header-->/.test(once) && /<!--\/shell:footer-->\n<\/body>/.test(once), "header opens the body, footer closes it");
assert.ok(/<!--\/shell:head-->\n<\/head>/.test(once), "the head part closes the head, after the page's own styles");

// ---- the published stylesheet names a font that exists ----------------------------------
const font = (shellCss().match(/url\("(\/assets\/fonts\/[^"]+)"\)/) || [])[1];
assert.ok(font && fs.existsSync(path.join(ROOT, font)), `the wordmark's face is on disk (${font})`);

// ---- the header's words: one copy (shared/site-header.mjs), used three ways --------------------------------
const chrome = mainChrome();
assert.equal(chrome.tabs[0].id, "now", "the parse carries the main page's tabs");
for (const [what, v] of [["wordmark name", chrome.wm.name], ["wordmark track", chrome.wm.track],
                         ["wordmark sr suffix", chrome.wm.sr],
                         ["status label 1", chrome.meta.k1], ["status label 2", chrome.meta.k2],
                         ["status label 3", chrome.meta.k3], ["published prefix", chrome.meta.published],
                         ["polls word", chrome.meta.polls], ["pollsters word", chrome.meta.pollsters],
                         ["compact head", chrome.compact.b], ["score eyebrow", chrome.score.eyebrow],
                         ["dial title", chrome.dial.title], ["dial action", chrome.dial.action],
                         ["skip link", chrome.skip]])
  assert.ok(typeof v === "string" && v.length > 0, `chrome lift: ${what} came through`);
assert.ok(chrome.meta.monthsAtMost.endsWith("at most"), "the months-at-most phrase lifted whole");
for (const t of ["light", "dark"]) {
  assert.ok(chrome.theme[t].svg.startsWith("<svg"), `the ${t}-theme artwork lifted`);
  assert.ok(chrome.theme[t].svg.includes("stroke-width"), `the ${t}-theme artwork is svg, not jsx (strokeWidth)`);
}
// the baked header carries the lifted words (the interpolation itself is pinned, not just the parse)
const head = shellHeader({});
for (const [what, v] of [["wordmark name", chrome.wm.name],
                         ["status label", chrome.meta.k1], ["skip link", chrome.skip],
                         ["light artwork", chrome.theme.light.svg], ["score eyebrow", chrome.score.eyebrow],
                         ["dial title", chrome.dial.title]])
  assert.ok(head.includes(v), `shellHeader bakes the lifted ${what}`);
// the colophon, lifted with the header: every sentence parses, bakes and overlays
for (const [what, v] of [["colophon lede", chrome.footer.lede], ["colophon disclaimer", chrome.footer.disc],
                         ["colophon info lead", chrome.footer.infoLead], ["colophon info word", chrome.footer.infoWord],
                         ["colophon feedback clause", chrome.footer.spot], ["colophon feedback link word", chrome.footer.linkWord],
                         ["colophon archives lead", chrome.footer.archLead], ["colophon archives word", chrome.footer.archWord],
                         ["colophon archives tail", chrome.footer.archTail], ["colophon archives href", chrome.footer.archHref]])
  assert.ok(typeof v === "string" && v.length > 0, `chrome lift: ${what} came through`);
const foot = shellFooter({});
for (const [what, v] of [["lede", chrome.footer.lede], ["disclaimer", chrome.footer.disc],
                         ["feedback clause", chrome.footer.spot], ["feedback link word", chrome.footer.linkWord],
                         ["archives lead", chrome.footer.archLead], ["archives tail", chrome.footer.archTail]])
  assert.ok(foot.includes(v), `shellFooter bakes the lifted ${what}`);
assert.ok(foot.includes(chrome.footer.infoLead + '<a href="/old/info/">' + chrome.footer.infoWord), "the Info signpost lands first in sh-fb");
assert.ok(foot.includes(`href="${chrome.footer.archHref}"`), "shellFooter bakes the lifted archives href");
assert.ok(shellJs().includes('querySelector(".sh-lede")') && shellJs().includes('querySelector(".sh-arch")'),
  "site-shell.js re-applies the colophon from the copy block");
// the runtime overlay shipped in the emitted js
assert.ok(shellJs().includes("var fillCopy = function (cp)"), "site-shell.js carries the copy overlay");
// …and its tab rebuild never reads an href from auspol-now.json, which carries words only
assert.ok(!shellJs().includes('setAttribute("href", t.href)'), "the runtime tab reconcile never writes t.href");
assert.ok(shellJs().includes("var h = TAB_HREFS[t.id];"), "the runtime tab href is the one the header was baked with");
// the baked header opens the live pages
for (const href of ["/", "/past-cycles/", "/polls/"]) assert.ok(head.includes(`class="sh-tab" href="${href}"`), `shellHeader's tab opens ${href}`);
// every page the header and footer open is there, and only two of them are the frozen design's
{
  const hrefs = [...new Set([...(head + shellFooter({})).matchAll(/href="(\/[^"#?]*)/g)].map((m) => m[1]))].filter((h) => h.endsWith("/"));
  for (const h of hrefs) assert.ok(fs.existsSync(path.join(ROOT, h, "index.html")), `${h} is a page`);
  assert.deepEqual(hrefs.filter((h) => h.startsWith("/old/")).sort(), ["/old/flows-explained/", "/old/info/"], "the live site has no page of its own for these two yet");
}
// auspol-now.json (emitted by the build that precedes this test) carries the SAME parse
const now = JSON.parse(fs.readFileSync(path.join(ROOT, "assets", "auspol-now.json"), "utf8"));
assert.deepEqual(now.copy, chrome, "auspol-now.json's copy block is the chrome contract verbatim");

assert.ok(/<loc>https:\/\/auspoltracker\.com\/changelog\/<\/loc>/.test(fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8")),
  "the sitemap lists /changelog/");

console.log(`PASS: site shell, ${SHELL_PAGES.length} pages current, idempotent, theme scoping, the unlisted pages unlisted, the header's words and links in one place`);
