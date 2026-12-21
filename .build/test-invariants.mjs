#!/usr/bin/env node
/* test-invariants.mjs – pins the six 2026-10-13 audit fixes that guard silent
   data/display degradation (S2/T4/T5/T6/T7/T8 in the audit; T8's build half
   is an np-project source grep). Every assertion here failed (or could have)
   before its fix landed; none of them drift with new data — each has the
   structural property pinned, not a figure.

   Runs after the build in npm test's chain (it reads the built documents
   and the committed data/emitters). */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

// ---- the data bundle, evaluated -----------------------------------------------------------
const assetDir = path.join(ROOT, ".build", "newtracker", "assets");
const bundleName = fs.readdirSync(assetDir).find((f) => f.startsWith("9f09dca2-") && f.endsWith(".js"));
assert.ok(bundleName, "the 9f09dca2 data asset exists");
const sandbox = {};
{
  const src = read(path.join(".build", "newtracker", "assets", bundleName));
  assert.ok(src.includes("window.AUSPOL = ("), "the data asset keeps its window.AUSPOL wrapper");
  const window = sandbox;                       // the bundle assigns onto `window`
  eval(src);                                    // local-only, repo-generated code
  sandbox.AUSPOL = window.AUSPOL;
}
const A = sandbox.AUSPOL;
assert.ok(A && typeof A === "object" && A.cycles, "the data bundle evaluates to a window.AUSPOL object");

function walkNumber(v, label) {
  assert.ok(typeof v === "number" && Number.isFinite(v), `${label}: finite number expected`);
}

// ---- T4: no cycle line may outrun its term ----------------------------------------------
/* A cycle's drawn line used to stop at a flat 36 months while endRes ringed
   the closing election past it (1998/2004/2010 ran 36.5–37.5). gen-data now
   caps a term at its own length: series carry every month from 0 through
   the integer `span`, and the closing election ring (endRes.x, fractional)
   sits within half a month of the line's last point — never ~1.5 months
   past where the line stopped. */
assert.ok(A.cycles && A.cycles.length >= 10, "the cycles array is populated");
for (const c of A.cycles) {
  assert.ok(Number.isInteger(c.span) && c.span > 0, `cycle ${c.year}: integer month span`);
  assert.ok(c.points && Array.isArray(c.points.tpp) && Array.isArray(c.points.primary),
    `cycle ${c.year}: the two-party and primary lines are present`);
  for (const id of ["tpp", "primary"]) {
    const s = c.points[id];
    assert.equal(s[0].x, 0, `cycle ${c.year} ${id}: the line starts at the term's opening`);
    assert.equal(s[s.length - 1].x, c.span, `cycle ${c.year} ${id}: the line runs the term's full length`);
    for (const p of s) walkNumber(p.y, `cycle ${c.year} ${id} y`);
  }
  if (c.current) continue;                      // no closing election yet
  assert.ok(Number.isFinite(c.endRes?.x), `cycle ${c.year}: endRes.x is finite`);
  assert.ok(c.endRes.x - c.span < 1.0,
    `cycle ${c.year}: closing election ring sits by the line's end (endRes.x ${c.endRes.x} vs span ${c.span})`);
}

// ---- T5: no pooled figure may be NaN/±Infinity -------------------------------------------
/* The by-band firm/other pools divided by a zero total weight and emitted
   NaN v/ci95 into the bundle, which the panel then rendered literally. Every
   aggregate-emitted figure is now guarded and must stay finite (when the
   measure exists for that cohort at all). */
{
  const f = A.firmness;
  assert.ok(f && f.now && f.base, "the firmness block is present");
  for (const [era, blk] of Object.entries({ now: f.now, base: f.base }))
    for (const [k, rec] of Object.entries(blk)) {
      if (k === "from" || k === "to") continue;
      walkNumber(rec.n, `firmness.${era}.${k}.n`);
      if (rec.v == null) continue;              // absent cohort, absent figure — fine
      walkNumber(rec.v, `firmness.${era}.${k}.v`);
      walkNumber(rec.ci95, `firmness.${era}.${k}.ci95`);
      assert.ok(rec.v >= 0 && rec.v <= 100, `firmness.${era}.${k}.v is a share`);
    }
  assert.ok(A.issues && Array.isArray(A.issues.list) && A.issues.list.length >= 5,
    "the issues list is populated");
  for (const it of A.issues.list) {
    if (it.imp != null) {                       // salience read is pooled only where two houses agree on a question
      assert.ok(Number.isFinite(it.imp.v) && Number.isFinite(it.imp.ci),
        `issue ${it.id}: salience v/ci are finite when present`);
      if (it.imp.by != null)
        for (const r of it.imp.by) walkNumber(r.v, `issue ${it.id} salience wave`);
    }
    assert.ok(it.own && typeof it.own === "object", `issue ${it.id}: ownership pooled`);
    for (const k of ["alp", "lnp", "onp"]) {
      walkNumber(it.own.v[k], `issue ${it.id} own ${k}`);
      walkNumber(it.own.ci[k], `issue ${it.id} own ${k} ci`);
      assert.ok(it.own.v[k] >= 0 && it.own.v[k] <= 100, `issue ${it.id} own ${k} is a share`);
    }
    walkNumber(it.own.gap, `issue ${it.id} lead gap`);
    assert.ok(["alp", "lnp", "onp"].includes(it.own.lead), `issue ${it.id}: a named owner leads`);
    // the What-matters trend view's line and dots ride the same row
    if (it.imp != null) {
      assert.ok(Array.isArray(it.salMonthly) && it.salMonthly.length >= 2,
        `issue ${it.id}: a current salience estimate has its monthly line`);
      assert.ok(Array.isArray(it.salDots) && it.salDots.length >= 2,
        `issue ${it.id}: a current salience estimate has its poll dots`);
    }
    if (it.salMonthly != null) {
      const yms = it.salMonthly.map((m) => m[0]);
      assert.deepEqual(yms, [...yms].sort(), `issue ${it.id} salMonthly months run in order`);
      for (const [ym, v, ci] of it.salMonthly) {
        assert.ok(/^\d{4}-\d{2}$/.test(ym), `issue ${it.id} salMonthly month key ${ym}`);
        walkNumber(v, `issue ${it.id} salMonthly v`);
        walkNumber(ci, `issue ${it.id} salMonthly ci`);
        assert.ok(v >= 0 && v <= 100 && ci > 0, `issue ${it.id} salMonthly share and interval are sane`);
      }
      for (const [x, house, date, v, n] of it.salDots) {
        /* the verbatim poll name, so the client can join the dot to its
           archive row by pollster|released */
        assert.ok(typeof house === "string" && house.length > 2 && !/^\(/.test(house), `issue ${it.id} salDot names its pollster`);
        assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(date), `issue ${it.id} salDot wave date`);
        walkNumber(v, `issue ${it.id} salDot share`);
        assert.ok(v >= 0 && v <= 100 && n > 0, `issue ${it.id} salDot share and n are sane`);
      }
    }
  }
  assert.ok(Array.isArray(A.direction) && A.direction.length >= 10,
    "the direction series is populated");
  for (const d of A.direction) {
    if (d.unsure == null) continue;
    assert.ok(d.unsure >= 0 && d.unsure <= 100,
      `direction ${d.date}: unsure ${d.unsure} is a floored share, never negative`);
  }
}

// ---- T6: the feed never leaks machine vocabulary -----------------------------------
/* feed.xml's bits() folds YouGov's community-strong[-australia] machine
   codes into OTH (summing), drops und/dnr residue cells, and the item body
   never prints "L/NP null" for a one-sided share2pp row. The residue-cell
   patterns need cell context – the printed cohort label "2025 dnr voters
   now:" and the sentence "Undecided 4%." are legitimate copy that must not
   trip these greps. */
{
  const feed = read("feed.xml");
  assert.ok(!feed.includes("community-strong"),
    "no community-strong machine codes in the feed");
  assert.ok(!feed.includes("L/NP null"),
    "no 'L/NP null' complement placeholder in the feed");
  const cellLeak = feed.match(/[ ·](?:und|dnr) [0-9]+(?:[ ·<]|$)/) || [];
  assert.equal(cellLeak.length, 0,
    `no und/dnr figure cells leak into the feed (found ${cellLeak.length}: ${cellLeak[0] || ""})`);
  assert.ok(feed.includes("Ind/Oth"), "the top-line Ind/Oth cell is printed");
  assert.ok(/[ ·]OTH [0-9]+/.test(feed),
    "cohort lines print their OTH cell (the feed's party vocabulary)");
  assert.ok(/Undecided [0-9.]+%\./.test(feed),
    "the printed 'Undecided N%.' sentence survives (a clause, not a cell)");
  /* any cohort: the didn't-vote one comes and goes with the waves in the feed's window */
  assert.ok(/2025 [^:<]+ voters now:/.test(feed),
    "past-vote cohorts keep their printed group labels");
}

// ---- T7: the changelog page is a full-share citizen ---------------------------------------
{
  const ch = read(path.join("old", "changelog", "index.html"));
  assert.ok(ch.includes('<html lang="en-AU">'), "changelog/ declares en-AU like the other documents");
  for (const tag of [
    '<meta property="og:site_name" content="auspoltracker.com">',
    '<meta property="og:locale" content="en_AU">',
    '<meta property="og:url" content="https://auspoltracker.com/old/changelog/">',
    '<meta property="og:image" content="https://auspoltracker.com/assets/auspol-card.png?v=',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:alt"',
    '<meta name="twitter:card" content="summary_large_image">',
  ])
    assert.ok(ch.includes(tag), `changelog/ carries ${tag.slice(0, 60)}`);
  assert.ok(read("sitemap.xml").includes("<loc>https://auspoltracker.com/changelog/</loc>"),
    "the sitemap lists /changelog/");
  const head = read("index.html");
  assert.ok(head.includes('<meta property="og:image:alt"'),
    "the federal document keeps its own og:image:alt twin");
}

// ---- T8: the Next-polls projection never mutates its shared memoised rows ----------------
/* npProject memoises byDate/wk rows by cadence key and the panel used to
   trim the returned array in place; the pin is on the plain-layer source:
   a handed-out array is sliced, never length-trimmed. */
{
  const np = read(path.join(".build", "newtracker", "assets", "np-project.js"));
  assert.ok(!/rows\.length\s*=\s*Math\.min/.test(np),
    "np-project.js never trims a handed-out rows array in place");
  assert.ok(np.includes(".slice("),
    "the projection hands out sliced copies");
}

// ---- T9: every past poll row says what its shares are of ---------------------------------
/* The source-polls download carried five party columns, so a 1958–87 row whose
   DLP or Democrats rode their own lane read short of 100 – as if undecideds
   were mixed in – and the validator skipped any row with no Greens or One
   Nation figure, which hid three typos and 13 short Morgan rows (2026-11-20).
   Pinned: in gen-data's cycle-source rows, a row with a remainder to total
   adds to 100 within rounding once its dlp/dem/und lanes count, or carries
   `sum`; an `und` row is beyond rounding and its term names the house's
   declared reason; and the download's columns carry those lanes. */
{
  const src = JSON.parse(read(path.join(".build", "newtracker", "assets", "cycle-source.json")));
  const LANES = ["alp", "lnp", "grn", "onp", "oth", "dlp", "dem"];
  let rows = 0, und = 0, dem = 0, dlp = 0;
  for (const [year, term] of Object.entries(src)) {
    for (const p of term.polls) {
      if (p.firm === "Election" || p.alp == null || p.lnp == null) continue;
      if (p.oth == null && p.dlp == null && p.dem == null && (p.grn == null || p.onp == null)) continue;
      rows++;
      if (p.dem != null) dem++;
      if (p.dlp != null) dlp++;
      const sum = LANES.reduce((s, k) => s + (p[k] ?? 0), 0);
      const where = `cycle-source ${year} ${p.date} ${p.firm}`;
      if (p.undBasis === "decided") {
        und++;
        assert.ok(p.raw && typeof p.sourceNote === "string", `${where}: decided-basis primaries ship their source note`);
        const reported = p.raw.alp == null && p.raw.lnp == null ? p : p.raw;
        const rawSum = LANES.reduce((s, k) => s + (reported[k] ?? 0), 0) + (reported.ap ?? 0);
        assert.ok(Math.abs(rawSum - 100) < 0.05, `${where}: decided-basis party shares total 100; reported ${p.und}% undecided is not added`);
        assert.ok(p.und > 0 && p.sourceNote.includes("already total 100"), `${where}: separately reported undecided is documented outside the party-share base`);
      } else if (p.undBasis === "partial") {
        und++;
        assert.ok(p.raw && typeof p.sourceNote === "string", `${where}: partial-basis primaries ship their source note`);
        const reported = p.raw.alp == null && p.raw.lnp == null ? p : p.raw;
        const rawSum = LANES.reduce((s, k) => s + (reported[k] ?? 0), 0) + (reported.ap ?? 0);
        assert.ok(p.oth == null && rawSum <= 100, `${where}: partial-basis shares do not invent an Other cohort or an over-100 primary`);
        assert.ok(p.und > 0 && p.sourceNote.includes("Incomplete party cohorts"), `${where}: partial cohorts and separate undecided are explicitly explained`);
      } else if (p.undBasis === "raw") {
        und++;
        assert.ok(p.raw && typeof p.sourceNote === "string", `${where}: explicitly marked raw undecided ships its raw primaries and source note`);
        assert.ok(Number.isFinite(p.raw.alp) && Number.isFinite(p.raw.lnp), `${where}: a raw basis has both raw major-party shares`);
        const rawSum = LANES.reduce((s, k) => s + (p.raw[k] ?? 0), 0) + (p.raw.ap ?? 0);
        assert.ok(Math.abs(rawSum + p.und - 100) < 0.05, `${where}: raw primaries + und total 100 (${rawSum} + ${p.und}); canonical-primaries total may differ by allocation`);
        assert.ok(p.und > 0 && Number.isFinite(p.und), `${where}: raw und is an actual measured share`);
      } else if (p.und != null) {
        und++;
        assert.ok(p.und > 2 && Math.abs(sum + p.und - 100) < 0.05, `${where}: und ${p.und} completes a row short of 100 beyond rounding (Σ ${sum})`);
        assert.ok(term.notes && term.notes[p.firm], `${where}: an undecided row's term names the house's declared basis`);
      } else if (p.sum != null) {
        assert.ok(Math.abs(p.sum - sum) < 0.05 && Math.abs(sum - 100) > 2, `${where}: sum ${p.sum} is the row's own total, off 100 beyond rounding`);
      } else {
        assert.ok(Math.abs(sum - 100) <= 2, `${where}: shares add to ${sum} with no und or sum to say why`);
      }
    }
  }
  assert.ok(rows > 3000 && und > 50 && dem > 50 && dlp > 50, `the past rows carry their lanes (${rows} rows, ${und} undecided, ${dem} Democrats, ${dlp} DLP)`);
  const tabs = read(path.join(".build", "newtracker", "assets", "d1a1d215-370c-4ebc-878b-7eeea9ad8102.js"));
  assert.ok(tabs.includes('"primary_dlp", "primary_dem", "primary_undecided", "primary_note",'), "the source-polls header ends with the four base columns");
  assert.ok(tabs.includes("p.dlp ?? null, p.dem ?? null, p.und ?? null, pastNote(p, src),"), "each past voting-intention row fills them");
}

// ---- Newspoll's publisher overview rides beside every wave's report --------------------
{
  const href = "https://www.theaustralian.com.au/topics/newspoll";
  const isNewspoll = (p) => p.pollster.replace(/\s*\(.*\)$/, "") === "Newspoll";
  const canonicalCount = JSON.parse(read("data/polls.json")).polls.filter(isNewspoll).length;
  for (const [label, rows] of [["All polls", A.individualPolls], ["Latest polls", A.pollsterTable]]) {
    const newspolls = rows.filter(isNewspoll);
    assert.ok(newspolls.length > 0, `${label} has Newspoll rows`);
    if (label === "All polls") assert.equal(newspolls.length, canonicalCount, "every canonical Newspoll row is covered, pooled waves included");
    for (const p of newspolls) {
      const cite = p.links.findIndex((l) => l.k === "cite");
      assert.ok(cite >= 0, `${label} ${p.pollster} ${p.released}: report link is present`);
      const overview = p.links[cite + 1];
      assert.equal(overview?.k, "overview", `${label} ${p.pollster} ${p.released}: overview follows the report`);
      assert.equal(overview.t, "Newspoll landing-page overview");
      assert.equal(overview.href, href);
      assert.equal(p.links.filter((l) => l.k === "overview").length, 1, "one overview link per row");
    }
  }
  assert.ok(A.individualPolls.every((p) => isNewspoll(p) || p.links.every((l) => l.k !== "overview")),
    "the Newspoll-only overview does not leak onto another house");
}

// ---- Newspoll's 2PMP is not the traditional preferred-PM chart pair ---------------
const twoPmpWaves = [
  { date: "2026-11-19", threeWay: [44, 28, 28], traditional: [41, 42] },
  { date: "2026-12-10", threeWay: [42, 30, 28], traditional: [39, 44] },
];
for (const [label, rows] of [["All polls", A.individualPolls], ["Latest polls", A.pollsterTable]]) {
  for (const w of twoPmpWaves) {
    const p = rows.find((q) => q.pollster === "Newspoll" && q.released === w.date);
    /* Latest polls keeps only each house's newest release, so older waves leave it */
    if (!p && label === "Latest polls") continue;
    assert.ok(p, `${label} carries the ${w.date} Newspoll`);
    const twoPmp = p.ppmSets.find((s) => s.label === "Two-PM preferred");
    assert.ok(twoPmp, `${label} ${w.date} names the separate forced-choice contest`);
    assert.deepEqual([twoPmp.alb, twoPmp.taylor, twoPmp.unc], [47, 53, 0], `${label} ${w.date} reports the article's 53–47 2PMP result`);
    assert.ok(!p.ppmSets.some((s) => s.alb === w.traditional[0] && s.taylor === w.traditional[1]), `${label} ${w.date} drops the traditional chart pair from the 2PMP slot`);
    const three = p.ppmSets.find((s) => s.label == null && s.hanson != null && s.taylor != null);
    assert.deepEqual([three?.alb, three?.taylor, three?.hanson], w.threeWay, `${label} ${w.date} keeps the distinct three-way result`);
  }
}
{
  const src = read(path.join(".build", "newtracker", "assets", "rd-allpolls.jsx"));
  assert.ok(src.includes("if (s.label) return s.label;"), "the expanded leadership table honours the 2PMP label");
}

// ---- DemosAU's interactive releases name their running data series ---------------------
for (const [label, rows] of [["All polls", A.individualPolls], ["Latest polls", A.pollsterTable]]) {
  const oct = rows.find((p) => p.pollster === "DemosAU" && p.released === "2026-10-26");
  const nov = rows.find((p) => p.pollster === "DemosAU" && p.released === "2026-11-22");
  for (const [p, hasMethod] of [[oct, false], [nov, true]]) {
    if (!p) { assert.equal(label, "Latest polls"); continue; }
    const release = p.links.find((l) => l.k === "release");
    assert.equal(release?.t, "DemosAU’s release (with running data series)", `${label} ${p.released}: release label`);
    const method = p.links.find((l) => l.k === "method");
    assert.equal(Boolean(method), hasMethod, `${label} ${p.released}: methodology link only when DemosAU published one`);
    if (hasMethod) assert.equal(method.t, "APC methodology");
  }
  const sep = rows.find((p) => p.pollster === "DemosAU" && p.released === "2026-09-14");
  if (sep) assert.ok(!sep.links.some((l) => l.t.includes("running data series")), `${label}: older releases keep their old label`);
  const mrp = rows.find((p) => p.pollster === "DemosAU (MRP)" && p.released === "2026-12-02");
  assert.ok(mrp, `${label}: the Q4 MRP is present`);
  assert.equal(mrp.links.find((l) => l.k === "release")?.t, "DemosAU’s release", `${label}: MRPs never inherit the regular running-series label`);
  assert.ok(!mrp.links.some((l) => l.t.includes("running data series")), `${label}: Q4 MRP has no series text anywhere`);
}

// ---- Auxiliary-measure waves feed their own facets, never VI ------------
{
  const ess = A.individualPolls.find((p) => p.pollster === "Essential" && p.released === "2026-11-24");
  assert.deepEqual([ess.appr.albNet, ess.appr.taylorNet], [-28, -7]);
  assert.deepEqual([ess.appr.alb.app, ess.appr.alb.dis, ess.appr.taylor.app, ess.appr.taylor.dis], [32, 60, 35, 42]);
  assert.equal(ess.dir.right, 24);
  assert.deepEqual([ess.alp, ess.lnp, ess.p.alp, ess.p.lnp, ess.p.grn, ess.p.onp], [45, 51, 26, 25, 13, 26]);
  assert.ok(ess.releaseUrl && ess.published, "the running-series wave keeps its provenance");
  assert.ok(!A.directionOnlyPolls.some((p) => p.pollster === "Essential" && p.released === ess.released), "a real VI wave suppresses auxiliary duplication");
  const latest = A.pollsterTable.find((p) => p.pollster === "Essential");
  assert.equal(latest.released, "2026-12-15");
  assert.equal((latest.leadershipLatest || latest).released, "2026-12-15", "Latest follows the measure instead of replacing VI");
  /* the model ends at the newest reading or poll on file, so later releases move it past this wave */
  assert.ok(A.leaderModel.t1 >= ess.released, "the leadership model reaches newer measure-only waves");
  // Each wave's source cohorts form all seven dimensions and 19 groups.
  const dem = JSON.parse(read("data/demographics.json")).waves.find((w) => w.pollster === "DemosAU" && w.date === "2026-11-22");
  assert.deepEqual(Object.keys(dem.dims).sort(), ["age", "education", "gender", "housing", "income", "language", "location"].sort());
  assert.equal(Object.values(dem.dims).flatMap((g) => Object.keys(g)).length, 19);
}

// ---- Provisional samples are marked, never false precision ---------------
{
  const y = A.pollsterTable.find((p) => p.pollster === "YouGov" && p.released === "2026-12-15");
  const raw = JSON.parse(read("data/polls.json")).polls.find((p) => p.pollster === "YouGov" && p.date === "2026-12-15");
  assert.ok(raw.sample > 0 && raw.sampleEff > 0, "the exact YouGov wave documents both raw and effective samples");
  assert.equal(y.sample, raw.sample, "latest YouGov carries its disclosed raw sample");
  assert.equal(y.sampleEff, raw.sampleEff, "the disclosed effective sample reaches the live table");
  assert.ok(!A.notStated(y) && !y.samplePending, "the disclosed sample is neither provisional nor pending");
  const base = A.pollBaseOf(y.pollster, undefined, y);
  assert.equal(A.sampleTxt(y), y.sample.toLocaleString() + (base ? `\u00a0${base}` : ""));
  assert.equal(A.sampleTxt({ pollster: "YouGov", sample: 1500, sampleNotStated: true }), "~1,500\u00a0D (sample undisclosed)");
  const dawn = JSON.parse(read(".build/newtracker/assets/dawn-polls.json")).polls.find((p) => p.h === "YouGov" && p.d === "2026-12-15");
  assert.equal(dawn.n, raw.sample);
  assert.equal(dawn.se, raw.sampleEff, "the ledger carries the disclosed effective sample");
  assert.notEqual(dawn.eb, "TBC", "a disclosed effective sample is no longer marked forthcoming");
  const essential = A.pollsterTable.find((p) => p.pollster === "Essential");
  assert.equal(essential.sample, 1010, "Essential keeps its Guardian-confirmed sample");
}

// ---- Only an explicitly included respondent-reusing MRP aggregates --------
{
  const rb = A.individualPolls.find((p) => p.pollster === "RedBridge/Accent (MRP)" && p.released === "2026-12-03");
  assert.equal(rb.noAgg, undefined, "the December RedBridge MRP rejoins the aggregates");
  assert.ok(rb.peff, "its aggregate effect is attached");
  const latest = A.pollsterTable.find((p) => p.pollster === rb.pollster);
  assert.ok(latest && !latest.noAgg && latest.seats, "Latest shows it included, still with its seat projection");
  // DemosAU confirmed that every MRP includes its regular-poll responses.
  // November 2025 pins the former date-containment loophole: no regular
  // DemosAU wave sits inside its fieldwork window, but respondents still recur.
  const why = "This model’s fieldwork dates span those of DemosAU’s regular polls, which already count. DemosAU has said its regular polls’ respondents are included in its MRPs, so it stays out of all aggregates to avoid double-counting them.";
  const excluded = A.individualPolls.filter((p) => p.pollster === "DemosAU (MRP)");
  assert.ok(excluded.some((p) => p.released === "2025-11-11"), "November 2025 is present as the no-contained-wave fixture");
  for (const dm of excluded) {
    assert.equal(dm.noAgg, true, `${dm.released}: DemosAU's confirmed respondent reuse excludes the MRP`);
    assert.equal(dm.peff, undefined, `${dm.released}: an excluded MRP carries no aggregate effect`);
    assert.equal(dm.noAggWhy, why, `${dm.released}: the exclusion reports documented respondent reuse, not an assumption`);
  }
  const nov = excluded.find((p) => p.released === "2025-11-11");
  assert.equal(nov.grp?.x, "reuse", "November 2025's demographic splits stay out of the pooled group figures too");
  const dawnNov = JSON.parse(read(".build/newtracker/assets/dawn-polls.json")).polls.find((p) => p.h === "DemosAU (MRP)" && p.d === "2025-11-11");
  assert.ok(dawnNov?.seats && dawnNov.p, "November 2025 keeps its archive voting figures and seat projection");
  assert.equal(dawnNov.na, why, "Dawn's archive carries the exclusion without removing the MRP");
}

console.log(`PASS: invariants – ${A.cycles.length} cycles inside their caps, finite-figure sweep, feed vocabulary, changelog tags, np-project purity, past rows' bases, Newspoll overview links and separate 2PMP`);
