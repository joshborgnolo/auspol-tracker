/* Fixture test for extract-news24.mjs's Wikipedia leg — the parser that
   discovers News24-only YouGov waves (candidate URL, sample, primaries, 2PP)
   from the federal polling table. Pins BOTH table layouts the page has used:
   form A (until Sep 2026: `!` header date cell, six primary cells with IND
   and OTH separate) and form C (since Sep 2026: rowspan data date cell, the
   leading 2PP in a `!` cell, IND+OTH merged into one "Others" cell with the
   split in an {{efn}} footnote) — the change that blinded this leg for
   twelve days. Run: node .build/test-news24-wiki.mjs */
import assert from "node:assert/strict";

process.env.N24_LIB = "1";
const { parseWikiYouGov, wikiOthersSplit, waveFromCells, n24ConflictPlan, n24KeepHand, n24Prefer, n24PrevWave, news24Sat, parseSatisfaction, canonWaveStart } = await import("./extract-news24.mjs");

// The 15 Dec News24 wave's start is 7 Dec on YouGov's own APC statement;
// News24's unrevised article and embed captions still say 8 Dec.
assert.equal(canonWaveStart("2026-12-08"), "2026-12-07");
assert.equal(canonWaveStart("2026-12-07"), "2026-12-07");
assert.equal(canonWaveStart("2026-09-01"), "2026-09-01", "unlisted witness starts are untouched");

const head = `==Voting intention==
===2026===
{| class="wikitable sortable"
! rowspan="5" | Date
! rowspan="5" | Polling firm
! colspan="6" | Primary vote
! colspan="3" |[[Two-party-preferred vote|2PP vote]]
`;

// ---- form C: the current layout, verbatim shape of the 9 Sep 2026 row -------------
const formC = head + `|-
| rowspan="2" | 1–8 Sept
| align=left rowspan="2" | [[YouGov]]<ref name="September9YouGov">{{cite news|title=One Nation surges|url=https://www.news24.com.au/politics/australian-politics/one-nation-surges/news-story/334ce8596f4b51edb853c103514385a0|date=9 September 2026|access-date=9 September 2026}}</ref>
| rowspan="2" | [https://www.news24.com.au/politics/australian-politics/one-nation-surges/news-story/334ce8596f4b51edb853c103514385a0 ''News24'']
| rowspan="2" | Online
| rowspan="2" | 1,500
| rowspan="2" | 26%
| rowspan="2" colspan=2 | 18%
| rowspan="2" | 12%
| rowspan="2" style="background:#FFC7A8" | '''30%'''
| rowspan="2" | 14%{{efn|name=yougov9sept|7% [[Independent politicians in Australia|Independent]], 2% [[Community Strong Australia]] and 5% Other}}
! style="background:#FFB6B6" | 52%
| 48%
| {{N/A}}
|-
! style="background:#FFB6B6" | 53%
| {{n/a}}
|-
| rowspan="2" | 18–24 Aug
| align=left rowspan="2" | [[YouGov]]<ref>{{cite news|title=x|url=https://www.news24.com.au/politics/australian-politics/x/news-story/d04bde51f5545775296ce13f7e15515e|date=25 August 2026}}</ref>
| rowspan="2" | [https://www.news24.com.au/politics/australian-politics/x/news-story/d04bde51f5545775296ce13f7e15515e ''News24'']
| rowspan="2" | Online
| rowspan="2" | 1,510
| rowspan="2" style="background:#FFB6B6" | '''29%'''
| rowspan="2" colspan=2 | 21%
| rowspan="2" | 12%
| rowspan="2" | 26%
| rowspan="2" | 12%{{efn|name=yougov24aug| 5% Independent, 2% [[Community Strong Australia]] and 5% Other}}
! style="background:#FFB6B6" | 53%
| 47%
| {{N/A}}
|-
! style="background:#FFB6B6" | 56%
| {{n/a}}
|}
`;
let r = parseWikiYouGov(formC);
assert.equal(r.waves.length, 2, JSON.stringify(r));
const sep = r.waves.find((w) => w.date === "2026-09-08");
assert.ok(sep, "9 Sep wave found: " + JSON.stringify(r.waves.map((w) => w.date)));
assert.equal(sep.dateStart, "2026-09-01");
assert.equal(sep.sample, 1500);
assert.equal(sep.client, "News24");
assert.match(sep.url, /news-story\/334ce8596f4b51edb853c103514385a0$/);
// canon row 2026-09-08: ind 7 (Independent), oth 7 (CSA 2 + Other 5)
assert.deepEqual(sep.vi, { alp: 26, lnp: 18, grn: 12, onp: 30, ind: 7, oth: 7, tpp_alp: 52, tpp_lnp: 48 });
const aug = r.waves.find((w) => w.date === "2026-08-24");
assert.deepEqual(aug.vi, { alp: 29, lnp: 21, grn: 12, onp: 26, ind: 5, oth: 7, tpp_alp: 53, tpp_lnp: 47 }, "bare 'Independent' wording, bold leader cell");
assert.deepEqual(r.unparsed, []);

// a footnote whose split does not add to the Others cell is not trusted:
// the cell's figure stays as oth, ind absent
r = parseWikiYouGov(formC.replace("7% [[Independent politicians in Australia|Independent]], 2%", "9% [[Independent politicians in Australia|Independent]], 2%"));
assert.deepEqual(r.waves.find((w) => w.date === "2026-09-08").vi.ind, null);
assert.equal(r.waves.find((w) => w.date === "2026-09-08").vi.oth, 14);
assert.deepEqual(wikiOthersSplit("x{{efn|name=a|7% Independents, 3% Other}}y"), { ind: 7, oth: 3 });
assert.equal(wikiOthersSplit("no footnote here"), null);

// ---- form A: the layout until Sep 2026 (header date cell, six primaries) ---------
const formA = head + `|-
! 7–14 July
| [[YouGov]]<ref>{{cite news|title=y|url=https://www.news24.com.au/politics/australian-politics/y/news-story/abc|date=15 July 2026}}</ref>
| [https://www.news24.com.au/politics/australian-politics/y/news-story/abc ''News24'']
| Online
| 1,468
| 28%
| colspan=3 | 22%
| 13%
| 25%
| 6%
| 6%
| 53%
| 47%
|-
| colspan="11" | (the parser closes a table on the chunk carrying |}, so a row must not share it)
|}
`;
r = parseWikiYouGov(formA);
assert.equal(r.waves.length, 1, JSON.stringify(r));
assert.deepEqual(r.waves[0].vi, { alp: 28, lnp: 22, grn: 13, onp: 25, ind: 6, oth: 6, tpp_alp: 53, tpp_lnp: 47 });
assert.equal(r.waves[0].date, "2026-07-14");

// The 6 Oct section-sweep shape, one wave row with its own variants below;
// the canon row is 2026-01-27 = 31/20/12/25/6/6 where 20 = LIB 14 + NAT 2 +
// LNPQ 4. $EFNS marks where a named-efn body (or nothing) goes.
const formDShell = (efnsBefore, efnsRow) => `==Voting intention==
===2026===
{| class="wikitable sortable"
! rowspan="2" | Date
! rowspan="2" | Polling firm
! colspan="6" | Primary vote
! colspan="2" | 2PP
|-
| ${efnsBefore}
| filler-elsewhere
|-
! rowspan="2" | {{nowrap|20–27 Jan 2026}}
| rowspan="2" | [[YouGov]]<ref name="sky27jan">{{cite web |title=t|url=https://www.skynews.com.au/australia-news/politics/x/news-story/43b93b2bc0936232a70553f2cea09a83|date=27 January 2026}}</ref>
| rowspan="2" | [https://www.skynews.com.au/australia-news/politics/x/news-story/43b93b2bc0936232a70553f2cea09a83 ''Sky News'']
| rowspan="2" | Online
| rowspan="2" | 1,500
| rowspan="2" style="background:#FFB6B6" |'''31%'''
| rowspan="2" | 14%${efnsRow.lnp}
| rowspan="2" | 2%
| rowspan="2" | 12%
| rowspan="2" | 25%
| rowspan="2" | 12%${efnsRow.oth}
! style=background:#FFB6B6 | 55%
| 45%
| {{N/A}}
|-
! style=background:#FFB6B6 | 58%
| {{n/a}}
|}
`;
const formDWant = { alp: 31, lnp: 20, grn: 12, onp: 25, ind: 6, oth: 6, tpp_alp: 55, tpp_lnp: 45 };

// A. inline bodies on the wave row (live 3–10 Feb style: "{{efn|name=4lnp|4%
// for the [[Liberal National Party of Queensland]] vote distributed…}}")
r = parseWikiYouGov(formDShell("x", {
  lnp: "{{efn|name=4lnp|4% for the [[Liberal National Party of Queensland]] vote distributed between both Liberal and National}}",
  oth: "{{efn|name=6ind6oth|6% Independent and 6% Other}}",
}));
assert.equal(r.waves.length, 1, JSON.stringify(r));
assert.deepEqual(r.waves[0].vi, formDWant, "inline efn bodies (form D)");
assert.equal(r.waves[0].date, "2026-01-27");
assert.equal(r.waves[0].dateStart, "2026-01-20");
assert.equal(r.waves[0].sample, 1500);
assert.equal(r.waves[0].client, "News24", "Sky News rows still file as News24");
assert.deepEqual(r.unparsed, []);

// B. elided names on the wave row, bodies carried by a DIFFERENT row's chunk
// (live 27 Jan: "6ind6oth"'s body is line 912, "4lnp"'s line 1677)
r = parseWikiYouGov(formDShell(
  "{{efn|name=6ind6oth|6% Independent and 6% Other}}{{efn|name=4lnp|4% for the [[Liberal National Party of Queensland]] vote distributed between both Liberal and National}}",
  { lnp: "{{efn|name=4lnp}}", oth: "{{efn|name=6ind6oth}}" },
));
assert.equal(r.waves.length, 1, JSON.stringify(r));
assert.deepEqual(r.waves[0].vi, formDWant, "elided named efns resolve page-wide");
assert.deepEqual(r.unparsed, []);

// C. elided names with NO body anywhere — the name's own digits carry it
// ("4lnp", "6ind6oth"), verified by the printed row sum before use
r = parseWikiYouGov(formDShell("y", { lnp: "{{efn|name=4lnp}}", oth: "{{efn|name=6ind6oth}}" }));
assert.equal(r.waves.length, 1, JSON.stringify(r));
assert.deepEqual(r.waves[0].vi, formDWant, "name-slug digits verify against the printed sum");

// D. without any efn the row must NOT file: 14+2 without the LNPQ share and
// the Others cell without its split leave the sum at 96
r = parseWikiYouGov(formDShell("z", { lnp: "", oth: "" }));
assert.equal(r.waves.length, 0, JSON.stringify(r));
assert.equal(r.unparsed.length, 1);
assert.match(r.unparsed[0], /2026-01-27: primaries don't sum/);

// an lnpq efn attached where the row does not split LIB/NAT is ignored
// (legacy row keeps reading as form A)
r = parseWikiYouGov(formA.replace("| 6%\n| 6%", "| 6%{{efn|name=4lnp|4% for the [[Liberal National Party of Queensland]] vote}}\n| 6%"));
assert.equal(r.waves.length, 1, JSON.stringify(r));
assert.deepEqual(r.waves[0].vi, { alp: 28, lnp: 22, grn: 13, onp: 25, ind: 6, oth: 6, tpp_alp: 53, tpp_lnp: 47 }, "6-token form A ignores lnpq");

// ---- legacy row with undecided folded into Others ("14%{{efn|7% undecided}}") —
// the 2025-09-30 canon shape (34+27+12+12+8+14 − 7 = 100)
const und = `==Voting intention==
===2025===
{| class="wikitable sortable"
! rowspan="2" | Date
! colspan="6" | Primary vote
! colspan="2" | 2PP
|-
| rowspan="2"; style="text-align:center;" | 25–30 Sep
| rowspan="2"; align=left | [[YouGov]]<ref>{{cite tweet|title=y|date=30 September 2025}}</ref>
| {{n/a}}
| Online
| 1,329
| style="background:#FFB6B6" |'''34%'''
| 27%
| 12%
| 12%
| 8%
| 14%{{efn|7% undecided|name=und7}}
| style=background:#FFB6B6 | '''56%'''
| 44%
|-
| filler
|}
`;
r = parseWikiYouGov(und);
assert.equal(r.waves.length, 1, JSON.stringify(r));
assert.equal(r.waves[0].date, "2025-09-30");
assert.deepEqual(r.waves[0].vi, { alp: 34, lnp: 27, grn: 12, onp: 12, ind: 8, oth: 14, tpp_alp: 56, tpp_lnp: 44 },
  "undecided folded into Others kept at its printed value");
assert.deepEqual(r.unparsed, []);

// ---- the date orthographies the sweep introduced in one table -----------------
for (const [dateCell, want] of [
  ["Feb 3–10 2026", ["2026-02-03", "2026-02-10"]],
  ["17-24th Feb 2026", ["2026-02-17", "2026-02-24"]],
  ["31 Mar – 7th Apr 2026", ["2026-03-31", "2026-04-07"]],
  ["15–21 Sept, 2026", ["2026-09-15", "2026-09-21"]],
  ["June 23–30, 2026", ["2026-06-23", "2026-06-30"]],
  ["May 26 – Jun 2 2026", ["2026-05-26", "2026-06-02"]],
  ["29 Sept–6 Oct 2026, 2026", ["2026-09-29", "2026-10-06"]],
  ["{{nowrap|29 Sept–6 Oct 2026}}", ["2026-09-29", "2026-10-06"]],
  ["26 Nov – 2 Dec", ["2026-11-26", "2026-12-02"]],
]) {
  const page = head + `|-
| rowspan="2" | ${dateCell}
| rowspan="2" | [[YouGov]]<ref>{{cite news|title=t|url=https://www.news24.com.au/politics/x/news-story/abc|date=2 July 2026}}</ref>
| rowspan="2" | [https://www.news24.com.au/politics/x/news-story/abc ''News24'']
| rowspan="2" | Online
| rowspan="2" | 1,500
| rowspan="2" | 30%
| rowspan="2" colspan=2 | 25%
| rowspan="2" | 13%
| rowspan="2" | 20%
| rowspan="2" | 12%{{efn|name=6ind6oth|6% Independent and 6% Other}}
! 55%
| 45%
| {{N/A}}
|-
| filler
|}
`;
  const w = parseWikiYouGov(page).waves[0];
  assert.deepEqual(
    w && [w.dateStart, w.date],
    want,
    `date cell ${JSON.stringify(dateCell)}`,
  );
}

// ---- an MRP row and a non-YouGov row are ignored ------------------------------------
const noise = head + `|-
| rowspan="2" | 1–8 Sept
| rowspan="2" | [[Newspoll]]<ref>z</ref>
| rowspan="2" | 1,244
| rowspan="2" | 27%
|-
! 14–20 Sept
| [[YouGov]] MRP<ref>m</ref>
| 10,000
| 30%
|-
| filler
|}
`;
r = parseWikiYouGov(noise);
assert.equal(r.waves.length, 0, JSON.stringify(r));

// ---- a News24 merge blocked by a source conflict (n24ConflictPlan) -------------
// The 2026-10-06 shape: the row exists unstamped, Wikipedia and the embed
// disagree. The row takes the article's stamp and none of Wikipedia's
// figures - here Wikipedia's oth is the deliberately wrong side.
{
  const existing = { date: "2026-10-06", oth: 6, published: undefined };
  const wave = { date: "2026-10-06", vi: { oth: 9 } };
  let plan = n24ConflictPlan({ existing, wave, articlePublished: "2026-10-07T05:00" });
  assert.deepEqual(plan, { fileWave: false, stamp: "2026-10-07T05:00" }, "existing row: stamp only, no figure write");
  plan = n24ConflictPlan({ existing: { ...existing, published: "2026-10-07T05:00" }, wave, articlePublished: "2026-10-07T06:10" });
  assert.deepEqual(plan, { fileWave: false, stamp: null }, "an existing stamp is never replaced");
  plan = n24ConflictPlan({ existing, wave, articlePublished: "2026-09-30T05:00" });
  assert.equal(plan.stamp, null, "a stamp before fieldwork ends is a misread");
  plan = n24ConflictPlan({ existing, wave, articlePublished: null });
  assert.deepEqual(plan, { fileWave: false, stamp: null }, "no article stamp: still no figure write");
  // a wave not yet on file still files from Wikipedia, carrying the stamp
  plan = n24ConflictPlan({ existing: null, wave, articlePublished: "2026-10-07T05:00" });
  assert.deepEqual(plan, { fileWave: true, stamp: "2026-10-07T05:00" });
}

// ---- embed vs prose precedence (n24Prefer, owner's rule 2026-10-07) -------------
{
  const P = (o) => n24Prefer({ hasIg: true, hasProse: true, stale: false, disagree: false, proseContradicts: false, ...o }).use;
  // the 6 Oct PPM embed repeated 21 Sep's tables: prose if any, else nothing
  assert.equal(P({ stale: true }), "prose", "stale embed: the prose figure");
  assert.equal(P({ stale: true, hasProse: false }), "none", "stale embed, no prose: left for a person");
  assert.equal(P({ stale: true, proseContradicts: true }), "none", "stale embed, self-contradicting prose: nothing");
  // this week's embed vs this week's prose: the prose
  assert.equal(P({ disagree: true }), "prose", "a fresh embed loses to disagreeing prose");
  // ...unless the prose contradicts itself (Taylor -16 with 31/51)
  assert.equal(P({ disagree: true, proseContradicts: true }), "ig", "self-contradicting prose: the fresh embed stands");
  assert.equal(P({}), "ig", "agreeing sources: the embed's fuller figures");
  assert.equal(P({ hasProse: false }), "ig");
  assert.equal(P({ hasIg: false }), "prose");
  // the prose's own net is read even when "net" is unsaid
  const t = news24Sat("Opposition Leader Angus Taylor’s performance was also at an all-time low of -16%, with 31% satisfied and 51% dissatisfied.");
  assert.deepEqual(t, { app: 31, dis: 51, net: -16, stated: -16 }, "bare stated net captured beside the split");
  const a = news24Sat("Satisfaction with Prime Minister Anthony Albanese was dismally low at -28%, with 1 in 3 voters satisfied and about 2 in 3 voters dissatisfied.");
  assert.deepEqual(a, { app: null, dis: null, net: -28, stated: -28 });
  assert.equal(news24Sat("Mr Albanese had 35% satisfied and 58% dissatisfied.").net, -23, "no stated net: derived, not stated");
  assert.equal(news24Sat("Mr Albanese had 35% satisfied and 58% dissatisfied.").stated, null);
  // the previous wave the stale check compares against
  const D = {
    polls: [{ pollster: "YouGov", date: "2026-09-08" }, { pollster: "YouGov", date: "2026-09-21", tpp_alp: 52, tpp_lnp: 48 }, { pollster: "Newspoll", date: "2026-10-01" }],
    ppm: [{ firm: "YouGov", date: "2026-09-21", alb: 41, opp: 37 }],
    ppmHeadToHead: [{ firm: "YouGov", date: "2026-09-21", alb: 50, han: 38 }],
    altTpp: [{ firm: "YouGov", date: "2026-09-21", alpVsOnp_alp: 55, lnpVsOnp_lnp: null }],
  };
  const pw = n24PrevWave(D, "2026-10-06");
  assert.equal(pw.date, "2026-09-21");
  assert.deepEqual([pw.ppm.alb, pw.ppm.opp, pw.han.alb, pw.han.han], [41, 37, 50, 38]);
  assert.deepEqual([pw.vi.tpp_alp, pw.vi.tpp_lnp], [52, 48], "prev tpp pair available for the stale 2PP check");
  assert.equal(pw.alt?.alpVsOnp_alp, 55, "prev altTpp row available for the stale ALP-v-ONP check");
  assert.equal(pw.appr, null);
  assert.equal(n24PrevWave(D, "2026-09-08"), null, "no earlier wave");
}

// ---- satisfaction chart headers: surname word-bounded (given-name forms ok)
{
  const rows = [
    ["Wave", "Anthony Albanese Satisfaction", "Anthony Albanese Dissatisfaction", "Angus Taylor Satisfaction", "Angus Taylor Dissatisfaction"],
    ["Sep 21", "35", "59", "33", "49"],
  ];
  const s = parseSatisfaction(rows, "taylor");
  assert.deepEqual([s.pmApp, s.pmDis, s.oppApp, s.oppDis, s.pmNet, s.oppNet], [35, 59, 33, 49, -24, -16],
    "given-name headers read (\"Anthony Albanese Satisfaction\")");
  const bare = parseSatisfaction([
    ["Wave", "Albanese Satisfaction", "Albanese Dissatisfaction", "Taylor Satisfaction", "Taylor Dissatisfaction"],
    ["Sep 21", "35", "59", "33", "49"],
  ], "taylor");
  assert.deepEqual([bare.pmNet, bare.oppNet], [-24, -16], "bare-surname headers still read");
  assert.equal(parseSatisfaction([["Wave", "Satisfaction"], ["Sep 21", "35"]], "taylor"), null, "no leader columns: decline");
}

// ---- a re-run keeps hand-entered source sections (n24KeepHand)
{
  const old = JSON.stringify({ ppm: { alb: 40, opp: 39, note: "hand-entered" }, altTpp: { alpVsOnp_alp: null } });
  const fresh = JSON.stringify({ ppm: { alb: null, opp: null }, altTpp: { alpVsOnp_alp: 53 } });
  const out = JSON.parse(n24KeepHand(old, fresh));
  assert.deepEqual(out.ppm, { alb: 40, opp: 39, note: "hand-entered" }, "hand section kept");
  assert.deepEqual(out.altTpp, { alpVsOnp_alp: 53 }, "machine section refreshed");
  assert.equal(n24KeepHand(null, fresh), fresh, "no old record: the new one as written");
}

console.log("test-news24-wiki: ok");
