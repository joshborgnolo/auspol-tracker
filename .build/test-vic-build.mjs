#!/usr/bin/env node
/* /vic/ is the main page's own build on Victorian data (BUILD_JUR=vic, since
   2026-10-05). This builds it to a scratch file and pins what makes it
   Victorian, and that it writes nothing of the federal page's.
   Run: node .build/test-vic-build.mjs */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { pollRowCoversWitness } from "./vic-watch.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dated = { firm: "example", fwEnd: "2026-11-15", published: "2026-11-20" };
assert.ok(pollRowCoversWitness(dated, { firm: "example", fwEnd: "2026-11-15" }), "fieldwork-end match");
assert.ok(pollRowCoversWitness(dated, { firm: "example", fwEnd: "2026-11-20" }), "publication-date match");
assert.ok(!pollRowCoversWitness(dated, { firm: "other", fwEnd: "2026-11-20" }), "a different house never matches");
assert.ok(!pollRowCoversWitness({ firm: "example", fwEnd: "2026-11-13" }, { firm: "example", fwEnd: "2026-11-20" }), "nearby waves do not merge without an explicit publication date");
assert.ok(pollRowCoversWitness({ firm: "yougov-mrp", fwEnd: "2026-11-23" }, { firm: "yougov", fwEnd: "2026-11-23" }), "YouGov's MRP matches its firm-only witnesses");
assert.ok(pollRowCoversWitness({ firm: "agenda-c-synesis-antenna", fwEnd: "2026-11-18" }, { firm: "agenda-c-synesis", fwEnd: "2026-11-18" }), "Agenda C's full name covers the CSV's abbreviated firm");
const SCRATCH = fs.mkdtempSync(path.join(os.tmpdir(), "vic-build-"));
const OUT = path.join(SCRATCH, "index.html");
const FED = ["index.html", "old/index.html", "feed.xml", "sitemap.xml", "robots.txt", "assets/favicon.svg", "favicon.ico",
             "assets/masthead-dial.svg", "assets/auspol-now.json", "assets/auspol-latest.json",
             "assets/site-shell.css", "assets/site-shell.js",
             // the federal per-tab pages (real-URL tabs since 2026-10-10) are
             // the federal build's alone
             "old/cycles/index.html", "old/allpolls/index.html", "old/info/index.html",
             "old/disagreement/index.html", "old/leans/index.html", "old/flows/index.html"];
const before = FED.map((f) => [f, fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f)) : null]);
execFileSync(process.execPath, [path.join(ROOT, ".build/newtracker/build.mjs")],
  { cwd: ROOT, env: { ...process.env, BUILD_JUR: "vic", BUILD_OUT: OUT }, stdio: "pipe" });
for (const [f, was] of before)
  assert.ok(was == null ? !fs.existsSync(path.join(ROOT, f)) : fs.readFileSync(path.join(ROOT, f)).equals(was), `the Vic build left ${f} alone`);

// ---- the page --------------------------------------------------------------------------
const html = fs.readFileSync(OUT, "utf8");
assert.match(html, /<title>vicpol tracker – Victorian state election polling<\/title>/, "its own title");
assert.match(html, /<link rel="canonical" href="https:\/\/auspoltracker\.com\/vic\/">/, "its own canonical URL");
assert.ok(!/(?:href|url\()=?"assets\//.test(html), "shared assets are referenced from the site root");
assert.ok(!/og:image|application\/rss\+xml/.test(html), "no share card or feed of its own");
// but it IS structured data and it DOES carry the site's raster icon (2026-10-13):
// Googlebot-Image and iOS home-screens can't read the data-URI SVG icon, so the
// federal PNG link must ride Vic's head too, and a WebPage JSON-LD files Vic
// under the federal site so crawlers don't invent a second site
assert.match(html, /"@type":"WebPage"/, "Vic carries its own WebPage JSON-LD");
assert.ok(html.includes('"isPartOf":{"@type":"WebSite","name":"auspol tracker"'), "Vic's JSON-LD files it under the federal site");
assert.ok(html.includes('<link rel="icon" type="image/png" sizes="192x192" href="https://auspoltracker.com/assets/favicon-192.png">')
  && html.includes('<link rel="apple-touch-icon" href="https://auspoltracker.com/assets/favicon-192.png">'),
  "the committed raster favicon is linked from Vic's head");
assert.match(html, /<h1>vicpol tracker<\/h1>/, "the plain-text article is Victorian");
assert.ok(!html.includes("window.AP_INITIAL_TAB="), "the Now document carries no initial-tab constant");

// ---- the per-tab pages the same run emits beside OUT ------------------------------------
// real-URL tabs (2026-10-10): Vic gets All polls and Info pages of its own,
// written beside BUILD_OUT, and a Past cycles page only once a term closes –
// Victoria has none yet, so cycles/ must NOT exist in the scratch dir
for (const [id, label] of [["allpolls", "All polls"], ["disagreement", "Poll disagreement"],
                           ["leans", "Pollster leans"], ["flows", "Respondent-allocated preference flows"], ["info", "Info"]]) {
  const t = fs.readFileSync(path.join(SCRATCH, id, "index.html"), "utf8");
  assert.match(t, new RegExp(`<title>vicpol tracker – ${label}</title>`), `vic/${id}/ has its own title`);
  assert.ok(t.includes(`<link rel="canonical" href="https://auspoltracker.com/vic/${id}/">`), `vic/${id}/ has its own canonical`);
  assert.ok(t.includes(`<meta property="og:url" content="https://auspoltracker.com/vic/${id}/">`)
    && t.includes(`<meta property="og:title" content="vicpol tracker – ${label}">`), `vic/${id}/ has its own og tags`);
  assert.ok(t.includes(`window.AP_INITIAL_TAB=${JSON.stringify(id)};`), `vic/${id}/ opens straight into the ${id} tab`);
  assert.ok(!/(?:href|url\()=?"assets\//.test(t), `vic/${id}/ references no relative assets`);
  assert.ok(t.includes('AP_CYCLE_SRC=null'), `vic/${id}/ keeps the Vic build's null cycle source`);
}
assert.ok(!fs.existsSync(path.join(SCRATCH, "cycles")), "no Past cycles page while Victoria has no past terms");

// ---- the dataset -------------------------------------------------------------------------
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, ".build/vic/out/9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8"), ctx);
const D = ctx.window.AUSPOL;
assert.equal(typeof D.undecidedCellOf, "function", "the shared All-polls UND helper ships on every jurisdiction");
assert.equal(D.jur.id, "vic");
assert.equal(D.jur.brand, "vicpol", "the user's wordmark: vicpol tracker");
assert.equal(D.latest.nextElectionISO, "2026-11-28");
assert.ok(!D.cycles.some((c) => !c.current), "no past terms yet, so no Past cycles tab");
// Roy Morgan's Victorian waves are all SMS polls; the user call 2026-10-30
// is full inclusion: plain "Roy Morgan", in every aggregate (there is no
// non-SMS Victorian series to distinguish it from)
const rm = D.individualPolls.filter((q) => /Roy Morgan/.test(q.pollster));
assert.ok(rm.length > 0 && rm.every((q) => q.pollster === "Roy Morgan" && !q.noAgg), "Roy Morgan files plain and counts in the aggregates");
// One Nation was folded into others before 2026: no month reads it as 0
assert.ok(!D.aggPrimary.some((m) => !m.election && m.onp === 0), "an unreported party-month is null, never 0");
// a one-day poll reads "13 Sep", never "13–13 Sep"
assert.ok(!D.individualPolls.some((q) => /^(\d+)–\1 /.test(q.field || "")), "no same-day ranges");
// each office's holders, month by month and poll by poll
const albWho = D.leaderMonths.filter((r) => r.alb_who).map((r) => r.alb_who);
assert.equal(albWho[0], "Andrews");
assert.equal(albWho[albWho.length - 1], D.jur.eras.alb[D.jur.eras.alb.length - 1].name, "the latest month names the current Premier");
const asked = D.individualPolls.filter((q) => q.ppm || q.ppmSets || (q.appr && q.appr.albNet != null));
assert.ok(asked.length && asked.every((q) => q.who && q.who.alb && q.who.opp), "every leadership poll names who held each office");
const early = asked.find((q) => q.released < "2023-09-27");
if (early) assert.equal(early.who.alb, "Andrews", "a 2023 poll asks about Andrews, not today's Premier");
// the lines are the primary-vote model's (gen-data §2m, since 2026-11-23;
// the Kalman trend of §1a before), and say so
assert.equal(D.latest.method.kind, "model", "Victoria's figures are the model's");
assert.ok(D.latest.primaryModel && D.latest.primaryModel.method === "bayes", "the primary model's summary ships");
const youGovVic = D.individualPolls.find((q) => q.pollster === "YouGov (MRP)" && q.released === "2026-11-23");
assert.equal(JSON.stringify(youGovVic?.tpp3), JSON.stringify({ alp: 38, lnp: 37, onp: 25 }), "YouGov's MRP three-party split survives the schema fold");
for (const [slot, v] of [["alb", 19], ["taylor", 34], ["hanson", 19], ["unc", 28]])
  assert.equal(youGovVic?.ppm[slot], v, `YouGov's preferred-Premier ${slot} joins its poll`);
const agendaVic = D.individualPolls.find((q) => q.pollster === "Agenda C Synesis" && q.released === "2026-11-18");
assert.equal(agendaVic?.sampleEff, 1381, "Agenda C's published effective sample rides the row");
/* the line sits among the polls: through the long stretch when Victoria's
   pollsters folded One Nation into others (2023–25), the polls average
   within a point and a half of the line on each party they printed – the
   extended filter's straight-line reading of a folded poll is redrawn at
   the smoothed path (filterSmooth), without which Labor's line ran 4–9
   points under every poll */
const lineBy = new Map(D.aggPrimary.filter((m) => !m.election).map((m) => [m.ym, m]));
for (const k of ["alp", "lnp", "grn"]) {
  const res = D.individualPolls.filter((q) => q.p && q.p[k] != null && q.ym < "2026-01" && lineBy.has(q.ym))
    .map((q) => q.p[k] - lineBy.get(q.ym)[k]);
  const m = res.reduce((a, b) => a + b, 0) / res.length;
  assert.ok(res.length > 30 && Math.abs(m) < 1.5, `2023–25 polls average ${m.toFixed(2)} pts off the ${k} line (${res.length} polls)`);
}
/* no One Nation line before a poll printed it apart; others includes it there */
const onYm = D.individualPolls.filter((q) => q.p && q.p.onp != null).map((q) => q.ym).sort()[0];
const months = [...lineBy.values()];
assert.ok(months.filter((m) => m.ym < onYm).every((m) => m.onp == null && m.oth > 14), "before One Nation's first separate reading the line has none, and others carries it");
assert.ok(months.filter((m) => m.ym > onYm).every((m) => m.onp > 0), "after it, One Nation has a line of its own");
const line = D.synth2pp.filter((m) => !m.election);
assert.equal(line[line.length - 1].alp, D.synthLatest.alp, "the 2PP line ends on the headline");
const moves = line.slice(1).map((m, i) => Math.abs(m.alp - line[i].alp));
const meanMove = moves.reduce((a, b) => a + b, 0) / moves.length;
assert.ok(meanMove < 1.0, `the 2PP trend moves ${meanMove.toFixed(2)} pts a month on average (the monthly average moved 1.7)`);
assert.ok(line.every((m) => m.ci95 > 0), "every month carries the trend's interval, empty months included");
assert.ok(D.individualPolls.filter((q) => q.eff && q.eff.imp).every((q) => q.eff.imp.w === 1), "every poll counts in the trend");
assert.ok(D.synthLatest.changeSe > 0 && typeof D.synthLatest.changeSig === "boolean", "the month's change is tested");
/* the federal election-history banks ride every build (the Vic page shows
   them beside its own line, the same as the flow history's federal
   table): the 2PP file's implied Senate bank (2026-10-24) comes too, so
   the explainer's House: control offers Upper on the Vic page as well */
assert.ok(D.twoPPHistory && D.twoPPHistory.fed && D.twoPPHistory.fed.sen && D.twoPPHistory.fed.sen.implied === true
    && D.twoPPHistory.nswLc && D.twoPPHistory.nswLc.implied === true && D.twoPPHistory.nswLc.years.length === 4,
  "the Vic build carries the federal 2PP history, implied Senate and NSW council banks and all");
assert.ok(D.primaryHistory && D.primaryHistory.fed, "the Vic build carries the federal primary history");
console.log(`vic build ok: ${D.individualPolls.length} polls, ${rm.length} Roy Morgan polls in the aggregates, Premier now ${albWho[albWho.length - 1]}`);
