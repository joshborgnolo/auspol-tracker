/* test-dawn.mjs – the canonical root site's pages (.build/dawn/, gen-data §13).
   1. its data ends on the site's own figures: the last week's primaries are
      latest.primary, and the two-party lines end on the site's implied lines;
   2. every branch of the copy rules (copy.mjs) on mutated data, so a head
      can only claim what clears its margin;
   3. the built page: every placeholder filled, its data parses, its past
      terms' sidecar is on disk, the heads are today's rules;
   4. the next-polls page: the site's projection (np-project.js) and its words
      (next-copy.js) evaluated together on mocked Sydney clocks across the
      coming weeks, every head on its rule, and the branches no schedule this
      year reaches on hand-built rows; np-score's report read whole.
   5. the leadership ratings page: today's figures are the site's own, its
      weeks and ranks hold together, every branch of its head, and the built
      page whole with the blocks it shares with the votes page; its
      favourability chart the same;
   6. the mood page: today's direction and trust are the site's own, every
      branch of its heads and dek, and the built page;
  12. the public opinion page: a slide a finding off the site's sidecar, the
      site's styles and component carried whole, and the built page.
   Run: node .build/test-dawn.mjs */
import { articlePath } from "./poll-articles.mjs";
import fs from "node:fs";
import { build as popBuild, tenureShares } from "./extract-group-pop-shares.mjs";
import { splitsTable } from "./extract-leader-splits.mjs";
import { ratingSeries, DEFF } from "./newtracker/leader-model.mjs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { votesHead, votesDek, tppStory, flowsHead, flowNote, verdicts, copyFor, leadersHead, leadersDek, leaderMoves, favHead, favDek, moodHead, moodDek, shiftHead, shiftDek, emapSenateChapeau, trustHead, trustDek, lifeHead, lifeDek, plainShare, tenthShare, ppmHead, ppmDek, cycleRank, cycleRankLine, cycleHead, cycleDek, cycleLit, cycleMode, cycleChapeau, cycleStatsHtml, cycleNow, CYCLE_STATS, splitChapeau, splitHead, splitDek, splitMonths, spreadHead, spreadDek, spreadNow } from "./dawn/copy.mjs";
import { latestPollLine, pollPublishedMs } from "./dawn/poll-meta.mjs";
import { menuPageShortcuts } from "./dawn/menu-shortcuts.mjs";
import { issuesMarkup, prioritiesHead, ownershipHead, ownerHead, salienceHead } from "./dawn/issues.mjs";
import { TRIAD, PARTIES, NEUTRAL, FULL, tile, ramp, deltaE, contrast, oklab } from "./dawn/tri-colour.mjs";
import { sigEstimate } from "./dawn/sig-triangle.mjs";
import { shiftsData } from "./dawn/demographics.mjs";
import { issueHistoryMonths, endToday, joinedMonths, earlierTwoWay, modernStart, modernOwnHead, polledAt, dottedRuns, pastOwnHead, pastSalHead, combinedHead } from "./dawn/issue-charts.mjs";
import { sharePosterior, credibleBounds, significantChange } from "./dawn/poll-intervals.mjs";
import { pollHeading, houseName, pollsterLabel, hidePreApcEffective } from "./dawn/poll-heading.mjs";
import { sigTriangle, sigMark } from "./dawn/sig-triangle.mjs";
import { dawnOptionLabel, grpName } from "./dawn/group-labels.mjs";
import { disagreeData, engine, engine as disagreeEngine } from "./dawn/disagree-data.mjs";
import { emapData, groupOf, GROUPS, YEARS } from "./dawn/emap-data.mjs";
import { heroSlides, newestPublished, rowQuestions, pubopCss, HERO_ROWS } from "./dawn/po-data.mjs";
import { emapChapeau, emapHead, opinionLede } from "./dawn/copy.mjs";
import { decidedData, decidedStory, partyStory, ageStory, ofHundred, oneIn, oneInShare } from "./dawn/decided-data.mjs";
import { buildDawn, flowTotals, readScore, sharedBlock, PAGE_DESC } from "./dawn/build.mjs";
import { dataStepText } from "./shared/read.mjs";
const indexed = (h) => /<link rel="canonical" href="https:\/\/auspoltracker\.com\/(?:[a-z-]+\/)?">/.test(h) && !/<meta name="robots"/.test(h);

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "..");
const A = path.join(HERE, "newtracker", "assets");
const D0 = JSON.parse(fs.readFileSync(path.join(A, "dawn-data.json"), "utf8"));
const clone = () => JSON.parse(JSON.stringify(D0));
const r1 = (v) => Math.round(v * 10) / 10;
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.equal(a, b, m); n++; };
const near = (a, b, tol, m) => { assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} v ${b}`); n++; };
const PRIM_ = ["alp", "lnp", "grn", "onp", "oth"];

/* Dawn is the required root build, not an optional alternate view */
{
  const coordinator = fs.readFileSync(path.join(HERE, "newtracker", "build.mjs"), "utf8");
  const generator = dataStepText();
  const required = [["dawn-data", "front-page and poll"], ["dawn-hist", "front-page and poll"], ["dawn-groups", "front-page and poll"], ["dawn-polls", "front-page and poll"],
                    ["dawn-leaders", "leadership"], ["dawn-mood", "mood"], ["dawn-cycles", "past-cycles"], ["dawn-next", "next-poll"], ["dawn-switching", "vote-switching"], ["dawn-group-gaps", "group-gap"]];
  for (const [name, section] of required) {
    ok(coordinator.includes(`"${name}.json"`), `${name} is checked after data generation`);
    ok(generator.includes(`throw new Error("Dawn ${section} data failed: `), `${section} data fails the build instead of staying stale`);
  }
  ok(coordinator.includes("card: { url: cardUrl, alt: cardAlt }"), "the shared card reaches Dawn directly");
}

/* demographics' comparison sentences name every party in its Dawn colour */
{
  const css = fs.readFileSync(path.join(HERE, "dawn", "template-demographics.html"), "utf8");
  const { demographicsMarkup: markupOf, demographicCharts, apart, curves, panelHead } = await import("./dawn/demographics.mjs");
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(A, "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8"), ctx);
  const demo = ctx.window.AUSPOL.demographics;
  const demographicsMarkup = markupOf(demo, D0.asOf), charts = demographicCharts(demo);
  ok(/\.takeaway \.party-name\{[^}]*color:#fff[;}]/.test(css), "comparison party names have white lettering");
  for (const key of ["alp", "onp", "lnp", "grn", "oth"]) {
    const rule = css.split(".finding .party-name." + key + "{")[1]?.split("}")[0];
    const hex = /background:#([0-9a-f]{6})/.exec(rule)?.[1];
    ok(hex, key + " has a party-coloured background");
    const linear = hex.match(/../g).map(pair => parseInt(pair, 16) / 255)
      .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
    ok(1.05 / (luminance + 0.05) >= 4.5, key + " has sufficient contrast with white");
  }
  const findings = demographicsMarkup.findings().split('<div id="finding-').slice(1);
  eq(findings.length, 9, "one comparison per facet, including work status and gender");
  const buttons = demographicsMarkup.buttons();
  eq([...buttons.matchAll(/aria-controls="finding-([^"]+)"/g)].map((m) => m[1]).join(","),
    "generation,age,housing,seat-type,working,education,state-territory,language,gender", "demographic facets and panels run from the strongest determinant of voting intention to the weakest, including Others");
  eq([...buttons.matchAll(/aria-controls="finding-[^"]+">([^<]+)/g)].map((m) => m[1]).join(","),
    "Generation,Age,Housing,Rurality,Employment,Education,State/territory,Language,Gender", "demographic facet labels match the primaries menu's category names");
  const pop = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "group-pop-shares.json"), "utf8")), work = demographicCharts(demo, pop).find((c) => c.id === "working");
  eq(work.groups.join(","), "Full time,Part time,Retired", "work status carries all three common groups");
  eq(work.labels.join(","), "full-time workers,part-time workers,retirees", "work-status display labels match the primaries menu without changing the model keys");
  eq(work.share.join(","), work.groups.map((g) => pop.fixed[g].share).join(","), "work-status percentages come from the ABS share store, not the AEC roll");
  ok(work.reference && work.frames?.length > 1 && work.shareBasis.includes("Labour Force surveys") && work.shareBasis.includes("retirement surveys"), "work status has replay and names its ABS work and retirement sources");
  const gender = charts.find((c) => c.id === "gender");
  eq(gender.groups.join(","), "Women,Men", "the gender facet compares women with men");
  const housing = charts.find((c) => c.id === "housing");
  eq(housing.groups.join(","), "Own outright,Mortgage,Renting", "housing tenure compares all three tenure groups");
  ok(housing.reference && housing.frames?.length > 1, "housing tenure has the interactive line chart and election replay");
  const income = demographicCharts(demo, pop, ctx.window.AUSPOL.demoIncome).find((c) => c.id === "income");
  eq(income.labels.join(","), "lower-income earners (bottom 50%),higher-income earners (top 15%)", "income labels come from the full primaries IDs rather than their shorter bare aliases");
  /* each replay says when it starts: the election, unless its groups were first polled later */
  const monthOf = (ym) => new Date(ym + "-01T00:00Z").toLocaleString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  const starts = new Map(demographicCharts(demo, pop, ctx.window.AUSPOL.demoIncome).map((c) => [c.id, c.frames[0].ym]));
  const page = markupOf(demo, D0.asOf, pop, ctx.window.AUSPOL.demoIncome).panels();
  const replays = [...page.matchAll(/<section id="([^"]+)"[\s\S]*?<button type="button" class="rp-d"([^>]*)>[\s\S]*?<span class="rp-t">([^<]*)<\/span>/g)];
  eq(replays.length, starts.size, "every demographic chart has a replay button");
  for (const [, id, attrs, words] of replays) {
    eq(words, starts.get(id) === "2025-05" ? "Replay since the election" : "Replay since " + monthOf(starts.get(id)), `${id}: the replay button names the month its replay starts from`);
    ok(!/aria-label/.test(attrs), `${id}: a screen reader hears the replay button's visible words`);
  }
  eq(replays.find(([, id]) => id === "income")[3], "Replay since Aug 2025", "income's replay starts from its first estimate, not the election");
  /* the state chart's small print says where its scale starts only when that isn't zero */
  const states = JSON.parse(page.match(/class="st" data-st="([^"]+)"/)[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
  eq(page.match(/The scale starts at [^.]*\./)?.[0], states.start > 0 ? `The scale starts at ${states.start}%, not zero.` : undefined, "the state chart's note on its scale is true, and absent when the scale starts at zero");
  const lifted = structuredClone(demo);
  for (const g of lifted.tabs.flatMap((t) => t.sets).find((st) => st.id === "state").groups) for (const k in g.v) g.v[k] += 20;
  ok(/The scale starts at (1\d|2\d)%, not zero\. ACT/.test(markupOf(lifted, D0.asOf, pop, ctx.window.AUSPOL.demoIncome).panels()), "and it returns when the scale starts higher");
  ok(/@media\(min-width:1000px\)\{[\s\S]*?\.party-label\{font-size:16px\}[\s\S]*?\.bar-line b\{font-size:15px\}/.test(css), "only large-screen hero plots upsize their labels and row heights");
  const panels = demographicsMarkup.panels();
  ok(panels.includes('<th scope="row">over-55s</th>') && panels.includes('<th scope="row"><span class="gm-full">Queenslanders</span><span class="gm-short">Queensland</span></th>'), "demographics' tables use the primaries menu's names and responsive state labels");
  ok(!panels.includes('<th scope="row">55+</th>') && !panels.includes('<th scope="row">Qld</th>'), "the short data IDs are not shown as demographics labels");
  const widths = [...panels.matchAll(/class="gg-whisker" d="M([\d.]+) [\d.]+H([\d.]+)/g)];
  eq(widths.length, 0, "one whisker per estimate left (no bar panels remain)");
  const lineFig = JSON.parse(panels.match(/class="gl" data-line="([^"]+)"/)[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
  eq(lineFig.groups.join(","), "Gen Zers,Millennials,Gen Xers,Boomers", "the interactive chart carries the shared generation labels");
  eq(lineFig.parties.map((p) => p.key).join(","), "grn,alp,oth,lnp,onp", "the demographic line lanes run left to right from Greens to One Nation, with Others in the middle");
  eq(lineFig.parties.length * lineFig.groups.length, 20, "every lane includes Others and every generation");
  ok(lineFig.parties.every((p) => p.v.length === 4 && p.ci.length === 4 && p.ci.every((c) => c > 0)), "each line point, including Others, has its 95% interval");
  eq(lineFig.parties.map((p) => p.v[0]).join(","), charts[0].votes.map((v) => v[0]).join(","), "the reorder keeps each party's vote attached to its key");
  eq(lineFig.frames.at(-1).v.map((v) => v[0]).join(","), lineFig.parties.map((p) => p.v[0]).join(","), "the replay's last frame aligns with the reordered lanes");
  eq(lineFig.frames.at(-1).ci.map((v) => v[0]).join(","), lineFig.parties.map((p) => p.ci[0]).join(","), "and the replay carries the right intervals into those lanes");
  ok(widths.every(match => Number(match[2]) > Number(match[1])), "every plotted interval has positive width");
  eq((panels.match(/<svg class="gg-party"/g) || []).length, 0, "no ggplot bar panels remain: every facet has its own chart");
  ok(!/<(?:img|image)\b/.test(panels), "plots are drawn directly in the page");
  const shortNames = { alp: "ALP", onp: "ON", lnp: "L/NP", grn: "GRN", oth: "OTH" };
  for (const [i, finding] of findings.entries()) {
    const c = charts[i], [base, target] = c.comparison || [0, c.groups.length - 1];
    const passes = [0, 1, 2, 3, 4].filter((p) => apart(c, p, base, target)).map((p) => c.votes[p][target] > c.votes[p][base]);
    eq((finding.match(/class="party-name (alp|onp|lnp|grn|oth)"/g) || []).length, passes.includes(true) + passes.includes(false),
      c.id + ": the sentence names the furthest party each way, only where the gap passes");
    for (const [, key, name] of finding.matchAll(/<span class="party-name (alp|onp|lnp|grn|oth)">([^<]+)<\/span>/g))
      eq(name, shortNames[key], `${key} is abbreviated only in the comparison sentence`);
  }
}

/* the demographic panels are the group model's figures for today, with their claims gated */
{
  const { demographicCharts, demographicsMarkup, apart, curves, panelHead, monthWords } = await import("./dawn/demographics.mjs");
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(A, "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8"), ctx);
  const demo = ctx.window.AUSPOL.demographics, sets = new Map(demo.tabs.flatMap((t) => t.sets.map((st) => [st.id, st])));
  const panels = demographicsMarkup(demo, D0.asOf).panels();
  for (const c of demographicCharts(demo)) {
    c.groups.forEach((label, i) => {
      const g = sets.get(c.set).groups.find((q) => q.label === label);
      ok(["grn", "alp", "oth", "lnp", "onp"].every((k, p) => c.votes[p][i] === g.v[k] && c.halfWidths[p][i] === g.ci[k]), `demographics: ${c.id} ${label} is the model's figure and interval, including Others`);
    });
    c.pairs.forEach((links, p) => {
      ok(links.every(([i, j]) => apart(c, p, i, j)), `demographics: ${c.id} draws a curve only between groups that differ`);
      const root = c.groups.map((_, i) => i), find = (i) => (root[i] === i ? i : find(root[i]));
      for (const [i, j] of links) root[find(j)] = find(i);
      ok(c.groups.every((_, i) => c.groups.every((__, j) => j <= i || !apart(c, p, i, j) || find(i) === find(j))), `demographics: ${c.id} leaves no differing pair unjoined`);
      ok(links.length < c.groups.length, `demographics: ${c.id} draws no redundant curve`);
    });
  }
  for (const [, type, encoded] of panels.matchAll(/class="(dp|st)" data-(?:dp|st)="([^"]+)"/g)) {
    const d = JSON.parse(encoded.replace(/&quot;/g, '"').replace(/&amp;/g, "&")), series = type === "dp" ? d.blocks : d.panels;
    eq(series.map((p) => p.key).join(","), "grn,alp,oth,lnp,onp", `demographics: ${type} carries the five parties in the same lane order`);
    eq(series.map((p) => p.v[0]).join(","), d.frames.at(-1).v.map((v) => v[0]).join(","), `demographics: ${type} replay frames keep the party mapping`);
    eq(series.map((p) => p.ci[0]).join(","), d.frames.at(-1).ci.map((v) => v[0]).join(","), `demographics: ${type} replay intervals follow those parties`);
  }
  eq([...panels.matchAll(/<th scope="col">(Greens|Labor|Others|Coalition|One Nation)<\/th>/g)].map((m) => m[1]).join(","),
    Array(9).fill(["Greens", "Labor", "Others", "Coalition", "One Nation"]).flat().join(","), "the demographic tables use the lane order too, including Others");
  /* every head, by rule: each claim falls away when the figures stop carrying it */
  const flat = (n, v = 25) => [0, 1, 2, 3].map(() => Array(n).fill(v));
  const real = new Map(demographicCharts(demo).map((c) => [c.id, c]));
  /* These sentence fixtures name the old [alp,onp,lnp,grn] parties, plus optional Others.
     Map the values, rather than changing the sentence being tested. A flat fifth lane is
     represented explicitly where the "only one party is steady" claim depends on it. */
  const made = (id, votes, ci = 2) => {
    const rest = votes[4] || votes[0].map(() => votes.every((r) => r.every((v) => v === 25)) ? 25 : 0);
    const rows = [votes[3], votes[0], rest, votes[2], votes[1]];
    const c = { ...real.get(id), votes: rows, halfWidths: rows.map((v) => v.map(() => ci)) }; c.headline = panelHead(c); return c;
  };
  eq(made("generation", [[27, 27, 27, 27], [10, 20, 30, 30], [14, 20, 26, 32], [34, 18, 9, 4], [10, 20, 30, 30]]).headline, "Labor is the only party with even intergenerational appeal");
  eq(made("generation", [[27, 27, 27, 27], [25, 25, 25, 25], [14, 20, 26, 32], [34, 18, 9, 4]]).headline,
    "The Greens poll at 4.0% among Boomers and 34.0% among Gen Z", "demographics: two even parties are not 'the only one'");
  eq(made("generation", [[34, 28, 22, 16], [10, 20, 30, 30], [14, 20, 26, 32], [13, 13, 13, 13], [10, 20, 30, 30]]).headline, "The Greens are the only party with even intergenerational appeal", "demographics: the Greens take a plural verb");
  eq(made("age", flat(3)).headline, "No party’s support differs clearly by age");
  eq(curves(made("age", flat(3)), 0).length, 0, "demographics: no curve without a gap that passes");
  eq(made("education", [[25, 25, 31], [22, 31, 21], [25, 24, 26], [13, 12, 15]]).headline, "One Nation polls at 21.0% among university graduates and 31.0% among TAFE- or trade-trained voters",
    "demographics: 'lowest' needs a clear gap from every other group");
  eq(made("state-territory", [flat(6)[0], [25, 24, 31, 30, 24, 19], flat(6)[0], flat(6)[0]]).headline, "One Nation polls at 19.0% in the ACT, NT and Tasmania and 31.0% in Queensland",
    "demographics: 'highest in Queensland' needs a clear gap from every state");
  eq(made("language", [[25, 25], [27, 17], [25, 25], [13, 13]]).headline, "One Nation polls higher among voters who speak only English at home");
  const none = demographicsMarkup({ ...demo, tabs: demo.tabs.map((t) => ({ ...t, sets: t.sets.map((st) => ({ ...st, groups: st.groups.map((g) => ({ ...g, v: { alp: 25, lnp: 25, onp: 25, grn: 12, oth: 12 } })) })) })) }, "2027-02-03");
  ok(!none.findings().includes("<li>") && none.findings().includes("The polls show no clear difference between Boomers and Gen Zers in backing any party."), "demographics: with no gap that passes, no party is named");
  eq(none.demoMonth(), "February 2027", "demographics: the month follows the data");
  /* each subtitle, by rule: a party is named only where it clearly differs in one direction from every group compared */
  const { subtitle } = await import("./dawn/demographics.mjs");
  const sub = (id, votes, ci = 2) => subtitle(made(id, votes, ci));
  eq(sub("generation", [[34, 28, 22, 16], [10, 20, 30, 30], [14, 20, 26, 32], [13, 13, 13, 13], [10, 20, 30, 30]]), "Only the Greens’ support holds steady across generations");
  eq(sub("generation", flat(4)), null, "demographics: no party differs, so none is singled out as steady");
  eq(sub("generation", [[27, 27, 27, 27], [10, 20, 30, 30], [14, 20, 26, 32], [13, 13, 13, 13]]), null, "demographics: two steady parties, no 'only'");
  eq(sub("age", [[28, 26, 22], [17, 27, 31], [19, 23, 32], [27, 13, 5]]), "Older voters: Less Labor and Green, more Coalition and One Nation");
  eq(sub("age", [[28, 28, 28], [17, 27, 31], [19, 23, 32], [27, 13, 5]]), "Older voters: Less Green, more Coalition and One Nation", "demographics: a party that doesn't clearly move is left out");
  eq(sub("age", flat(3)), null);
  eq(sub("education", [[25, 25, 31], [22, 31, 21], [25, 24, 26], [13, 12, 15]]), "Graduates: More Labor", "demographics: graduates must clear every other group, so One Nation (clear of TAFE only) is left out");
  eq(sub("education", [[23, 24, 29], [29, 29, 17], [25, 24, 25], [13, 11, 16]], 1), "Graduates: Less One Nation, more Labor and Green");
  eq(sub("language", [[24, 31], [28, 18], [26, 26], [13, 17]]), "Other languages at home: Less One Nation, more Labor and Green");
  eq(sub("seat-type", [[28, 28, 28, 17], [18, 26, 27, 33], [25, 25, 25, 26], [18, 12, 13, 9]], 1), "Rural seats: One Nation up, Labor and Greens down");
  eq(sub("seat-type", [[28, 28, 28, 28], [18, 26, 27, 33], [25, 25, 25, 26], [18, 12, 13, 18]], 1), "Rural seats: One Nation up");
  eq(sub("state-territory", [[27, 23, 23, 31, 27, 29], [25, 24, 31, 23, 26, 19], [24, 30, 23, 23, 25, 21], [11, 15, 12, 16, 13, 13]], 1), "One Nation leads in Queensland, the Coalition in Victoria, and Labor in South Australia");
  eq(sub("state-territory", flat(6)), null, "demographics: no state leads when none stands clear");

  /* which demographic leads, and whether the lead can be trusted */
  const { rankFacets } = await import("./dawn/demographics.mjs");
  const grp = (share, alp, onp, lnp, grn, ci = 1) => ({ share, v: { alp, onp, lnp, grn, oth: 13 }, ci: { alp: ci, onp: ci, lnp: ci, grn: ci, oth: ci } });
  const flatF = [grp(.5, 26, 25, 25, 12), grp(.5, 26, 25, 25, 12)];
  const bigF = [grp(.5, 40, 10, 15, 20), grp(.5, 15, 35, 35, 5)];
  const midF = [grp(.5, 31, 20, 20, 15), grp(.5, 22, 30, 30, 8)];
  const clearLead = rankFacets([flatF, bigF, midF]);
  eq(clearLead.lead.join(), "1", "demographics: a facet far ahead of the rest leads alone");
  eq(clearLead.items.map((x) => x.rank).join(), "3,1,2", "demographics: ranks follow the scores");
  ok(clearLead.items[1].lo < clearLead.items[1].score && clearLead.items[1].score < clearLead.items[1].hi, "demographics: the score sits inside its range");
  const tie = rankFacets([midF, [grp(.5, 31.5, 19.5, 20, 15), grp(.5, 22, 30.5, 30, 8)], flatF], 4000);
  eq(tie.lead.toSorted().join(), "0,1", "demographics: two facets that can't be told apart share the lead, the flat one stays out");
  ok(rankFacets([bigF, bigF, bigF]).lead.length === 3, "demographics: three identical facets all lead");
  const charts = [...real.values()], lead2 = charts.filter((c) => c.lead);
  ok(lead2.length >= 1 && lead2.every((c) => /strongest determinants? of voting intention$/.test(c.lead)), "demographics: the leading panels say so, and only those");
  ok(charts.every((c) => c.rankInfo && c.rank >= 1 && c.of === 9), "demographics: every panel carries its rank, including work status and gender");
  const popShares = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "group-pop-shares.json"), "utf8"));
  const housed = demographicCharts(demo, popShares).find((c) => c.id === "housing");
  eq(housed.share.join(","), housed.groups.map((g) => popShares.fixed[g].share).join(","), "demographics: every tenure group carries its adult population share");
  ok(housed.shareBasis.includes("share of adults by housing tenure") && housed.shareBasis.includes("Survey of Income and Housing"), "demographics: the tenure population-share note uses its ABS survey base, not education");
  ok(none.panels().includes("Estimated first preferences, February 2027, from"), "demographics: and so do the footnotes");
  eq(monthWords("2026-11-29"), "November 2026");
  ok(!/halfWidths: \[|votes: \[\[|November 2026\./.test(fs.readFileSync(path.join(HERE, "dawn", "demographics.mjs"), "utf8")), "demographics: no typed figures left");
}

/* the reference labels: each stays on its own side of its line, whatever is in the way */
{
  const src = fs.readFileSync(path.join(HERE, "dawn", "template.html"), "utf8");
  const code = src.slice(src.indexOf("function settleOutcomeLabels("), src.indexOf("const pollHref="));
  /* a reference line at 110: ▲ starts at 103 and ▼ at 126; labels are 14 tall on a baseline y, the data flat strokes */
  const mark = (text, y) => { const o = { textContent: text, y, getAttribute: () => String(o.y), setAttribute: (_, v) => { o.y = +v; }, getBBox: () => ({ x: 0, y: o.y - 11, width: 100, height: 14 }) }; return o; };
  const shape = (d, band) => ({ tagName: "path", matches: (q) => !!band && q === ".series-band", getAttribute: (k) => (k === "d" ? d : null) });
  const stroke = (y, band) => shape("M0 " + y + "L100 " + y, band);
  const clear = (l, ys) => ys.every((y) => y < l.y - 13 || y > l.y + 5);
  const settle = (shapes, up = 40, down = 220, at = [103, 126]) => {
    const labels = [mark("▲ A", at[0]), mark("▼ B", at[1])];
    vm.runInNewContext(code + ";settleOutcomeLabels", { $$: (q) => (q === ".rf" ? labels : shapes), getComputedStyle: () => ({ strokeWidth: "2" }) })(null, up, down);
    return labels;
  };
  let ys = [98, 128], [up, dn] = settle(ys.map((y) => stroke(y, false)));
  ok(up.y < 103 && dn.y > 126 && clear(up, ys) && clear(dn, ys), "labels: each moves away from the line to clear space");
  /* its own side full, the other side empty: it stays all the same */
  [up, dn] = settle(Array.from({ length: 20 }, (_, i) => stroke(30 + 5 * i, false)));
  ok(up.y <= 103 && dn.y >= 126, "labels: ▲ never goes below its line, however crowded above");
  [up, dn] = settle(Array.from({ length: 24 }, (_, i) => stroke(118 + 5 * i, false)));
  ok(up.y <= 103 && dn.y >= 126, "labels: nor ▼ above it, however crowded below");
  /* a line near the chart's edge: the limit is already passed, and must not drag the label across */
  [up, dn] = settle([stroke(100, false), stroke(130, false)], 108, 120);
  ok(up.y === 103 && dn.y === 126, "labels: a limit already passed leaves the label at home");
  /* a line is checked along its whole length, and along a curve between its ends; the page is never
     asked for points on a path (the fake paths here have no getPointAtLength to ask) */
  [up, dn] = settle([shape("M900 128L500 128L0 128")]);
  ok(dn.y - 11 > 130, "labels: the far end of a line counts too");
  [up, dn] = settle([shape("M-300 40C-100 149.33 200 149.33 400 40")]);
  ok(dn.y - 11 > 124 && up.y === 103, "labels: so does the belly of a curve whose ends are far from the label");
  /* a dot is a disc of its own radius */
  [up, dn] = settle([{ tagName: "circle", matches: () => false, getAttribute: (k) => ({ cx: 50, cy: 140, r: 9 })[k] }]);
  ok(dn.y - 11 > 151, "labels: a dot is steered round");
  /* nowhere clear of everything on its side: a faint band is taken before a line */
  const band = Array.from({ length: 20 }, (_, i) => stroke(135 + 5 * i, true));
  [up, dn] = settle([stroke(128, false), ...band]);
  ok(dn.y - 11 > 130, "labels: over a band rather than across a line");
}

/* the latest poll's publication age, rounded in the unit the reader is given */
{
  const P = { latestPoll: { h: "Essential", pub: "2026-11-25T01:00" } };
  const at = pollPublishedMs(P.latestPoll.pub), age = (ms) => latestPollLine(P, at + ms);
  eq(at, Date.parse("2026-11-24T14:00:00Z"), "the publication stamp is Sydney wall time, in daylight saving");
  eq(pollPublishedMs("2026-07-25T01:00"), Date.parse("2026-07-24T15:00:00Z"), "and outside daylight saving");
  eq(pollPublishedMs("2026-11-25T01:00:00+11:00"), at, "an explicit zone reads the same instant");
  eq(age(29000), "Latest poll is Essential’s, published zero minutes ago.");
  eq(age(31000), "Latest poll is Essential’s, published a minute ago.");
  eq(age(59 * 60000 + 29000), "Latest poll is Essential’s, published 59 minutes ago.");
  eq(age(59 * 60000 + 31000), "Latest poll is Essential’s, published 60 minutes ago.");
  eq(age(3600000), "Latest poll is Essential’s, published an hour ago.");
  eq(age(3 * 3600000 + 31 * 60000), "Latest poll is Essential’s, published four hours ago.");
  eq(age(23 * 3600000 + 31 * 60000), "Latest poll is Essential’s, published 24 hours ago.");
  eq(age(86400000), "Latest poll is Essential’s, published yesterday.");
  eq(age(36 * 3600000), "Latest poll is Essential’s, published two days ago.");
  eq(age(9 * 86400000), "Latest poll is Essential’s, published nine days ago.");
  eq(age(10 * 86400000), "Latest poll is Essential’s, published 10 days ago.");
  for (const pub of [undefined, null, "", "2026-11-25"]) eq(latestPollLine({ latestPoll: { h: "Essential", pub } }, at), "Latest poll is Essential’s.", "no age when the clock time is unknown");
  /* a kind in brackets reads as words in the sentence (owner's call, 28 Dec 2026) */
  for (const [h, line] of [["Newspoll (quarterly)", "Newspoll’s quarterly breakdown"], ["DemosAU (MRP)", "DemosAU’s quarterly MRP"], ["RedBridge/Accent (MRP)", "RedBridge/Accent’s MRP"],
    ["YouGov (MRP)", "YouGov’s MRP"], ["Newspoll (pooled)", "Newspoll’s pooled breakdown"], ["Roy Morgan (SMS)", "Roy Morgan’s SMS poll"], ["EMRS (Tas)", "EMRS’s Tasmanian poll"], ["Wolf & Smith", "Wolf & Smith’s"]])
    eq(latestPollLine({ latestPoll: { h, pub: P.latestPoll.pub } }, at + 86400000), `Latest poll is ${line}, published yesterday.`);
  eq(latestPollLine({}, at), "", "no latest-poll clause when no poll is on record");
}

/* subgroup categories are presentation-only; option values are untouched */
{
  const src = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "dawn/template.html"), "utf8");
  const split = vm.runInNewContext(src.slice(src.indexOf("function dawnSubgroups("), src.indexOf("const grpHeroSel=")) + ";dawnSubgroups", {})([
    { label: "Age", groups: ["18–34", "35–54", "55+", "Gen Z", "Millennials", "Gen X", "Boomers"] },
    { label: "Place", groups: ["NSW", "Vic", "Qld", "SA", "WA", "ACT/NT/Tas", "Non-NSW/Vic/Qld", "Inner metro", "Outer metro", "Provincial", "Rural"] },
    { label: "Home", groups: ["Own outright", "Mortgage", "Renting", "English only", "Other language", "Full time", "Part time", "Retired"] },
  ]);
  const options = label => split.find(t => t.label === label)?.groups || [];
  eq(split.map(t => t.label).join("|"), "Age group|Generation|State or territory|Seat type|Home|Work status|Language at home", "separate menu headings");
  eq(options("Age group").join("|"), "18–34|35–54|55+", "age bands stay out of Generations");
  eq(options("Generation").join("|"), "Gen Z|Millennials|Gen X|Boomers", "named generations stay together");
  eq(options("State or territory").join("|"), "NSW|Vic|Qld|SA|WA|ACT/NT/Tas|Non-NSW/Vic/Qld", "states and the combined remainder stay geographic");
  eq(options("Seat type").join("|"), "Inner metro|Outer metro|Provincial|Rural", "seat types have their own group");
  eq(options("Home").join("|"), "Own outright|Mortgage|Renting", "Home retains only the tenure options");
  eq(options("Work status").join("|"), "Full time|Part time|Retired", "the three employment options get their own category");
  eq(options("Language at home").join("|"), "English only|Other language", "languages get their own category");
  eq(options("Home").includes("English only"), false, "English only does not stay in Home");
  eq(options("Home").includes("Other language"), false, "Other language does not stay in Home");
  const optionLabel = dawnOptionLabel;
  const ordinary = ["All voters", "All pollsters", "Men", "Women", "Inner metro", "Outer metro", "Provincial", "Rural", "Non-NSW/Vic/Qld", "Renting", "Full time", "Part time", "Retired", "Year 12 or less", "University", "Other language"];
  eq(ordinary.map(optionLabel).join("|"), "all voters|all pollsters|men|women|inner metro|outer metro|provincial|rural|non-NSW/Vic/Qld|renting|full time|part time|retired|year 12 or less|university|other language", "ordinary menu labels start lowercase");
  const proper = ["Gen Z", "Millennials", "Gen X", "Boomers", "Silent", "NSW", "Vic", "Qld", "SA", "WA", "ACT/NT/Tas", "English only", "TAFE or trade"];
  eq(proper.map(optionLabel).join("|"), proper.join("|"), "proper nouns and abbreviations retain their capital letters");
}

/* a group's All starts where that group's data actually starts */
{
  const source = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "dawn/template.html"), "utf8").match(/function groupFrom\(label\)\{[\s\S]*?const REACH=[\s\S]*?\n\};/)[0];
  const base = { HIST: { terms: [{ a: 1946 }] }, CUR: { a: 2025.34 }, ELX: 2025.34, NOWX: 2026.9, ymX2: (x) => x, isoX: (x) => x };
  const start = (ctx, call = "REACH()") => vm.runInNewContext(`${source};${call}`, { ...base, ...ctx }).lo;
  eq(start({}), 1946, "All voters still span the whole primary history");
  const byName = { Men: { setId: "gender" }, Renting: { setId: "tenure" }, English: { setId: "language" }, Earners: { setId: "income", monthly: [[2025.625], [2025.708]] } };
  const GROUPS = { counted: {}, groups: ["Earners"], polls: [] };
  const history = { terms: [{ a: 1946 }, { a: 1987.5, sets: { gender: { Men: { open: [1], months: [[1987.6]] } } } }, { a: 2004.4, sets: { tenure: { Renting: { open: [1], months: [[2004.5]] } } } }, { a: 2022.38, sets: { language: { English: { months: [[2022.79]] } } } }] };
  const ctx = (GRP) => ({ GRP, GROUPS, GHIST: history, GIDX: byName });
  eq(start(ctx("Men")), 1987.5, "All follows a demographic's first available term, not the global first term");
  eq(start(ctx("Renting")), 2004.4, "changing demographic follows that selector's own history, not the longest group's");
  eq(start(ctx("English")), 2022.79, "a history with no polling-day figure opens on its first month, not the term's start");
  eq(start(ctx("Earners")), 2025.625, "a group with no past terms opens on its own first reading");
  eq(start({ ...ctx("Earners"), GROUPS: { ...GROUPS, polls: [{ m: 2025.59, v: [[30]], t: [31] }] } }), 2025.59, "or on its first poll's dot, if that is earlier");
  eq(start(ctx("Earners"), "REACH('')"), 1946, "the two-party chart asks for every voter's reach whatever the votes chart's group");
}

/* the comparison switch only offers a rival where that series has readings */
{
  const src = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "dawn/template.html"), "utf8");
  const logic = src.slice(src.indexOf("const hasTppRival="), src.indexOf("/* the two-party series start"));
  const available = (start, end, v) => vm.runInNewContext(logic + ";hasTppRival()", { WIN: { a: start, b: end }, winRange: w => [w.a, w.b], CUR: { a: 2025 }, TPP: { on: { v } }, GX: [2025, 2026] });
  eq(available(2022, 2024, [50.8]), false, "a past term with no One Nation comparison is Coalition-only");
  eq(available(2025, 2026, [50.8]), true, "a current One Nation series keeps the switch available");
  eq(available(2025, 2026, [null]), false, "a window with no One Nation reading does not enable it");
}

/* a completed term does not repeat a month across its two dates */
{
  const src = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "dawn/template.html"), "utf8");
  const helpers = src.slice(src.indexOf("const MON="), src.indexOf("const PK=DATA.parties"));
  const terms = src.slice(src.indexOf("const TERMS="), src.indexOf("let HIST="));
  const bounds = src.slice(src.indexOf("const REACH="), src.indexOf("let WIN="));
  const range = src.slice(src.indexOf("const winRange="), src.indexOf("const inCur="));
  const words = src.slice(src.indexOf("function winWords("), src.indexOf("const winActive="));
  const escSrc = src.slice(src.indexOf("const esc="), src.indexOf("\n", src.indexOf("const esc=")));
  const label = vm.runInNewContext(helpers + terms + escSrc + "const HIST=null,NOWX=isoX(DATA.asOf);" + bounds + range + words + ";(w)=>winWords(w)", { DATA: { terms: D0.terms, asOf: D0.asOf } });
  eq(label({ kind: "term", year: 2019 }).sub, "Morrison, May 2019–2022", "the end month is omitted when it repeats the opening month");
  eq(label({ kind: "term", year: 2016 }).sub, "Turnbull, then Morrison, Jul 2016–May 2019", "different months are kept in full");
  eq(label({ kind: "term", year: 2025 }).sub, "Albanese, since May 2025", "the current term keeps its open-ended wording");
  // the caption's prime ministers are bold and in their own party's colour (Josh, 17 Dec 2026)
  eq(label({ kind: "term", year: 2016 }).subHtml, '<b class="pm" style="color:var(--lnp)">Turnbull, then Morrison</b>, Jul 2016–May 2019', "one same-party run, including 'then', takes the Coalition colour");
  eq(label({ kind: "term", year: 2010 }).subHtml.split(", then ").length, 2, "a two-PM term names both");
  ok(label({ kind: "term", year: 2010 }).subHtml.startsWith('<b class="pm" style="color:var(--alp)">Gillard, then Rudd</b>'), "a same-party Labor run takes the Labor colour as one phrase");
  ok(label({ kind: "term", year: 1940 }).subHtml.includes('style="color:var(--alp)">Curtin</b>') && label({ kind: "term", year: 1940 }).subHtml.includes('style="color:var(--lnp)">Menzies</b>'), "a term that changed hands still colours each prime minister by their own party");
}

/* which gaps are real: the ternary calculation, pinned where it matched the previous design's own copy */
{
  const PINS = [
    [null, {"s":79.5,"pr":[0.46540881,0.38993711,0.14465409],"m":[0.06407558,0.04950548,0.04788036],"sig":"111","lo":5,"of100":"47,39,14"}],
    [{ label: "excluded", v: 10 }, {"s":79.5,"pr":[0.46540881,0.38993711,0.14465409],"m":[0.06754159,0.05218336,0.05047033],"sig":"111","lo":5,"of100":"47,39,14"}],
    [{ label: "included", v: 10 }, {"s":79.5,"pr":[0.46540881,0.38993711,0.14465409],"m":[0.06407558,0.04950548,0.04788036],"sig":"111","lo":5,"of100":"47,39,14"}],
  ];
  const near3 = (a, b, m) => a.forEach((v, i) => near(v, b[i], 1e-6, m + " " + i));
  for (const [u, want] of PINS) {
    const t = sigTriangle({ h: "Essential", k: "verify", p: { alp: 37, lnp: 31, onp: 11.5, grn: 7 }, u }, 1000), label = "with " + (u ? u.label : "no undecided share");
    near(t.s, want.s, 1e-6, "the three-way combined share " + label);
    near3(t.pr, want.pr, "renormalised share " + label);
    near3(t.pairs.map((x) => x.m), want.m, "pairwise margin " + label);
    eq(t.pairs.map((x) => (x.sig ? 1 : 0)).join(""), want.sig, "which margins are significant " + label);
    near(t.lo, want.lo, 1e-6, "the zoom " + label);
    eq(t.of100.join(","), want.of100, "three whole shares " + label);
    eq(t.of100.reduce((a, v) => a + v, 0), 100, "the rounded shares sum to exactly 100");
  }
  for (const p of [{}, { alp: 34, lnp: 33 }, { alp: 0, lnp: 33, onp: 22 }]) eq(sigTriangle({ h: "Essential", p }, 1000), null, "no triangle without all three positive shares");
  eq(sigTriangle({ h: "DemosAU (MRP)", p: { alp: 34, lnp: 33, onp: 22 } }, 1000), null, "a modelled-region projection is not a sampled poll triangle");
  eq(sigTriangle({ h: "Essential", p: { alp: 34, lnp: 33, onp: 22 } }, 0), null, "nor without a sample");
  eq(sigMark({ h: "Essential", p: { alp: 34, lnp: 33, onp: 22 } }, 0), "", "no empty diagram where no sample exists");
  const m = sigMark({ h: "Essential", k: "x", p: { alp: 40, lnp: 30, onp: 25 } }, 1200);
  ok(m.includes("Which gaps are real") && m.includes('role="img"'), "the diagram and its accessible label");
  ok(m.includes("Labor 42, Coalition 32, One Nation 26"), "the three rounded shares read correctly out of their combined 95");
  eq((m.match(/class="tri-blob"/g) || []).length, 3, "the ellipse is clipped into each party's corner");
  eq((m.match(/class="tri-blobline"/g) || []).length, 1, "with one outline for the whole ellipse");
  ok(m.includes("Labor is ahead of both, beyond the margin"), "the narrative reads off the pairwise tests");
}

/* an opened poll's header, in the main ledger's sentence form */
{
  const E = { h: "Essential", c: "The Guardian", d: "2026-11-24", f: "19–24 Nov", pub: "2026-11-25", n: 1017, b: "A", se: 793 };
  eq(pollHeading(E), 'Conducted on 19–24 Nov from a sample of <span class="nocaps">1,017 (<span class="sample-base">A</span>) (eff. 793)</span>, commissioned and published by The Guardian on Wed 25 Nov.');
  for (const eb of [null, "~790"]) {
    ok(pollHeading({ ...E, se: null, eb }).includes("(eff. unreported)"), "a sample with no pending effective-sample badge stays unreported, including " + eb);
  }
  const noTags = (h) => h.replace(/<[^>]+>/g, "");
  ok(noTags(pollHeading({ ...E, se: null, eb: "missing" })).includes("(eff. missing)"), "a house that files one, past its grace, reads missing");
  ok(pollHeading({ ...E, se: null, eb: "missing" }).includes('href="https://essentialreport.com.au/methodology"'), "missing links to where the house files its statements");
  ok(pollHeading({ ...E, h: "YouGov", se: null, eb: "missing" }).includes('href="https://yougov.com/about/methodology/australian-polling-council"'), "YouGov's missing links to its APC page");
  ok(!pollHeading({ ...E, h: "Ipsos", se: null, eb: "missing" }).includes("<a "), "a house with no filing page stays unlinked");
  {
    const MM = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "poll-methods.json"), "utf8")).houses, polls = fs.readFileSync(path.join(ROOT, "polls", "index.html"), "utf8");
    ok(Object.values(MM).every((m) => m.sampling == null || /^(Quota sample|Online panel)/.test(m.sampling)) && Object.values(MM).every((m) => !/weight|pureprofile/i.test(m.sampling || "")), "sampling says how respondents were selected, never how the figures were weighted or who supplied the panel");
    ok(Object.values(MM).every((m) => m.mode == null || (/^(Online|Telephone|Face-to-face|SMS)(,| and |$)/.test(m.mode) && !/panel|CATI|CAWI/i.test(m.mode))), "modes use one plain vocabulary: panels are sampling, CATI and CAWI are jargon");
    ok(Object.values(MM).every((m) => (m.mode || m.sampling || m.weighting) && /^https:\/\//.test(m.url) && ["stated", "era"].includes(m.tier)), "every listed house has at least one sourced fact, a tier and an https source");
    ok(Object.values(MM).every((m) => !/^Weighted \(method not stated\) on /.test(m.weighting || "")), "a weighting with no named method reads 'Weighted on X (method not stated)'");
    ok(Object.values(MM).filter((m) => m.tier === "stated" && m.weighting === undefined).length === 0 && Object.values(MM).every((m) => m.weighting == null || /weight/i.test(m.weighting)), "each house's weighting is stated or explicitly null");
    ok(polls.includes("function methodLine(p)") && polls.includes("b.push(methodLine(p));"), "the opened poll's Sources and fieldwork gives interview mode and sampling");
    ok(polls.includes('"methods":{"YouGov"'), "the polls data carries the per-house methods");
    const at = polls.indexOf("function methodLine(p)"), end = polls.indexOf("function detail(p)", at), methodSrc = polls.slice(at, end);
    const methodFor = (p) => vm.runInNewContext(methodSrc + "\nmethodLine(P)", { P: p, esc: String, DATA: { methods: {
      DemosAU: { mode: "Online", sampling: "Online panel", weighting: "Rim weighted", url: "https://example.test/ordinary.pdf", of: "2026-11-22", tier: "stated" },
      Newspoll: { mode: "Online", sampling: "Online panel", weighting: "Rim weighted", url: "https://example.test/newspoll.pdf", of: "2026-11-19", tier: "stated" },
      "Roy Morgan": { mode: "Online", url: "https://example.test/chapter.pdf", of: "general", tier: "era" },
    } } });
    const pending = methodFor({ h: "DemosAU (MRP)", links: [{ k: "cite", href: "https://example.test/report" }] });
    ok(pending.includes("Interview mode, sampling and weighting: not stated") && !pending.includes("ordinary.pdf"), "an MRP without its own statement never borrows the ordinary house methodology");
    for (const link of [{ k: "method", href: "https://example.test/mrp.pdf" }, { k: "release", t: "DemosAU’s release, with methodology", href: "https://example.test/mrp-combined.pdf" }]) {
      const out = methodFor({ h: "DemosAU (MRP)", links: [link] });
      ok(out.includes(link.href) && !out.includes("ordinary.pdf"), "an MRP's own method source wins over the ordinary house fallback: " + link.k);
    }
    /* a poll never opens another poll's statement (Josh, 28 Dec 2026); test-method-statements.mjs reads every real one */
    eq(methodFor({ h: "DemosAU", d: "2026-10-26" }), "<p>DemosAU’s usual method, not a statement about this poll. Interview mode: Online. Sampling: Online panel. Weighting: Rim weighted.</p>", "a poll with no statement shows its house's usual method, says so, and links nothing");
    ok(methodFor({ h: "DemosAU", d: "2026-11-22" }).includes("ordinary.pdf") && !methodFor({ h: "DemosAU", d: "2026-11-22" }).includes("usual method"), "the poll that statement is about opens it");
    ok(methodFor({ h: "Newspoll (pooled)", d: "2026-12-10" }).startsWith("<p>Newspoll’s usual method, not a statement about this poll. ") && !methodFor({ h: "Newspoll (pooled)", d: "2026-12-10" }).includes("<a "), "a quarterly shares its house's usual method, not its statement");
    ok(methodFor({ h: "Newspoll (pooled)", d: "2026-12-10", links: [{ k: "method", href: "https://example.test/quarterly.pdf" }] }).includes("quarterly.pdf"), "and opens its own once it has one");
    ok(/usual method.*chapter\.pdf"[^>]*>last disclosed/.test(methodFor({ h: "Roy Morgan", d: "2026-12-13" })), "a general account of a house's polling is still linked, as last disclosed");
    const dawnData = JSON.parse(fs.readFileSync(path.join(ROOT, ".build", "newtracker", "assets", "dawn-polls.json"), "utf8"));
    const builtMethodFor = (p) => vm.runInNewContext(methodSrc + "\nmethodLine(P)", { P: p, esc: String, DATA: dawnData });
    for (const [h, d, mode, sampling, weighting] of [
      ["RedBridge/Accent (MRP)", "2026-12-03", "Online", "Quota sample from an online panel", "Multilevel regression and post-stratification"],
      ["DemosAU (MRP)", "2026-12-02", "Online", "Online panel", "Multilevel regression and post-stratification"],
      ["DemosAU (MRP)", "2026-09-19", "Online and random device engagement", "Online panel (98%) and random device engagement (2%)", "Multilevel regression and post-stratification"],
      ["DemosAU (MRP)", "2026-07-11", "Online and random device engagement", "Online panel (98%) and random device engagement (2%)", "Multilevel regression and post-stratification"],
      ["RedBridge/Accent (MRP)", "2026-05-14", "Online", "Quota sample from an online panel", "Multilevel regression and post-stratification"],
      ["DemosAU (MRP)", "2026-03-03", "Online", "Online panel", "Multivariate regression and post-stratification"],
      ["DemosAU (MRP)", "2025-11-11", "Online", "Online panel", "Multivariate regression and post-stratification"],
    ]) {
      const wave = dawnData.polls.find((p) => p.h === h && p.d === d);
      ok(wave, `${h} ${d} is in the emitted polls data`);
      const url = wave.links.find((l) => l.k === "method" || (l.k === "release" && /with methodology/i.test(l.t))).href;
      eq(builtMethodFor(wave), `<p>Interview mode: ${mode}. Sampling: ${sampling}. Weighting: ${weighting}. <a href="${url}" target="_blank" rel="noopener noreferrer">methodology ↗︎</a></p>`, `${h} ${d} prints its own stated interview mode, sampling, weighting and methodology link`);
    }
    const unresolved = [...dawnData.polls, ...dawnData.conf].filter((p) => {
      if (!(p.links || []).some((l) => l.k === "method" || (l.k === "release" && /with methodology/i.test(l.t)))) return false;
      const line = builtMethodFor(p);
      return /(?:Interview mode|Sampling|Weighting): not stated\./.test(line);
    }).map((p) => `${p.h} ${p.d}`);
    eq(unresolved.join(", "), "", "no linked methodology statement is accompanied by an unstated method field");
  }
  ok(noTags(pollHeading({ ...E, se: null, eb: "TBC" })).includes("(eff. TBC)"), "a pending effective sample reads TBC in the expanded header");
  ok(!pollHeading({ ...E, se: null, eb: "~790" }).includes("Estimated from the raw sample"), "no model-estimate tooltip remains on the raw sample");
  ok(pollHeading({ ...E, se: null, eb: null, h: "Roy Morgan", c: "Self-published", n: 1500 }, 1.5).includes("(eff. unreported)"), "a design-effect estimate is not presented as the house's figure");
  ok(pollHeading({ ...E, c: "Self-published" }).includes("published by Essential"), "a self-published wave names its house, not Self-published");
  ok(pollHeading({ ...E, c: "NEWS24" }).includes("commissioned and published by the NEWS24"), "an unlisted client takes the article, as on the main ledger");
  ok(pollHeading({ ...E, c: "News24" }).includes("commissioned and published by News24"), "bare client names do not acquire an article");
  ok(pollHeading({ ...E, c: "Crikey", pub: null }).endsWith("published by Crikey."), "Crikey does not acquire an article in the expanded poll source line");
  ok(pollHeading({ ...E, c: "Blueprint Institute" }).includes("commissioned by the Blueprint Institute"), "a non-masthead client commissions a poll, named with the main ledger's article");
  ok(pollHeading({ ...E, tbc: true }).startsWith("Conducted on dates TBC from a sample"), "pending fieldwork uses the main header's exact form");
  ok(pollHeading({ ...E, n: null }).includes("an unpublished sample") && !pollHeading({ ...E, n: null }).includes("null"), "a withheld sample stays unpublished, not zero or null");
  ok(!pollHeading({ ...E, n: null, eb: "TBC" }).includes("(eff."), "no effective tag hangs off an unpublished sample");
  for (const [clock, says] of [["13:00", "1 pm"], ["09:38", "9:38 am"], ["12:05", "12:05 pm"], ["00:00", "12 am"], ["00:07", "12:07 am"], ["23:45", "11:45 pm"]])
    ok(pollHeading({ ...E, pub: "2026-11-25T" + clock }).endsWith("Wed 25 Nov, " + says + "."), `a release at ${clock} reads ${says}: the minutes on file, none on the hour`);
  ok(!pollHeading({ ...E, pub: null }).includes("published by The Guardian on "), "no invented publication date");
  ok(pollHeading({ ...E, c: "Consumer Confidence", h: "Roy Morgan", conf: { v: 90 } }).includes("published by Roy Morgan"), "a confidence lane does not present its product line as a publisher");
  /* past pollsters' names (owner's call, 20 Dec 2026): Gallup always with the firm that ran it, and only the papers' own poll */
  for (const [stored, date, shown] of [["Morgan", "1943-08-15", "Gallup (Roy Morgan)"], ["Morgan", "1973-06-30", "Gallup (Roy Morgan)"], ["Morgan", "1973-06-15", "Roy Morgan"], ["Morgan", "1973-07-15", "Roy Morgan"],
    ["APOP Gallup", "1946-09-15", "Gallup (Roy Morgan)"], ["Morgan Gallup", "1971-04-15", "Gallup (Roy Morgan)"], ["Morgan Gallup", "1980-01-12", "Roy Morgan"], ["Gallup", "1962-09-15", "Gallup (Roy Morgan)"], ["Gallup", "1980-09-14", "Gallup (McNair Anderson)"],
    ["McNair Anderson", "1973-07-15", "Gallup (McNair Anderson)"], ["McNair Anderson", "1985-12-15", "Gallup (McNair Anderson)"], ["McNair Anderson", "1975-11-27", "Gallup (McNair Anderson)"], ["McNair Anderson", "1987-07-01", "McNair Anderson"], ["McNair Anderson", "1987-07-09", "McNair Anderson"],
    ["AGB McNair", "1990-02-17", "AGB McNair"], ["ACNielsen", "1996-05-05", "AGB McNair"], ["ACNielsen", "1997-05-25", "AGB McNair"], ["ACNielsen", "1997-08-17", "ACNielsen"], ["ACNielsen", "1998-10-01", "ACNielsen"], ["Nielsen", "2007-08-11", "ACNielsen"], ["ACNielsen", "2007-09-08", "Nielsen"], ["ACNielsen", "2008-05-17", "Nielsen"], ["ACNielsen", null, "Nielsen"], ["Galaxy", "2017-12-10", "Galaxy"], ["Galaxy", "2019-03-28", "YouGov Galaxy"], ["YouGov-Galaxy", "2019-05-15", "YouGov Galaxy"], ["Nielsen", "2013-09-05", "Nielsen"], ["Morgan (second series)", "1998-09-27", "Roy Morgan"], ["Saulwick", "1972-10-29", "ASRB"], ["Saulwick", "1975-10-26", "ASRB"], ["Saulwick", "1975-11-30", "Saulwick"], ["Saulwick", null, "Saulwick"], ["ANOP", "1974-05-05", "ANOP"], ["Roy Morgan", "2026-12-13", "Roy Morgan"]])
    eq(pollsterLabel(stored, date), shown, `names: ${stored}, ${date}`);
  eq([houseName("Newspoll-YouGov"), houseName("EMRS (Tas)"), houseName("Roy Morgan"), houseName("Gallup")].join("|"), "Newspoll|EMRS|Roy Morgan|Gallup", "names: a name with no date is left whole, and the brand names still shorten");
}

/* The ledger prints percentile bounds. A change uses the uncertainty in both waves. */
{
  const [low, high] = credibleBounds([1, 1]);
  ok(Math.abs(low - 2.5) < 1e-7 && Math.abs(high - 97.5) < 1e-7, "equal-tailed bounds of a uniform posterior");
  const old = sharePosterior(25, 900, 1, 1);
  eq(significantChange(sharePosterior(26, 900, 1, 1), old), false, "one point is inside this change interval");
  eq(significantChange(sharePosterior(35, 900, 1, 1), old), true, "a clear rise");
  eq(significantChange(old, sharePosterior(35, 900, 1, 1)), true, "reversing the waves gives a clear fall");
  eq(significantChange(old, sharePosterior(25, 0, 1, 1)), null, "no verdict without both samples");
  ok(credibleBounds(sharePosterior(0, 900, 1, 1))[1] < 1, "a sampled zero has a small upper bound");
}

/* ---- 1. the data ends on the site's figures ---------------------------- */
const asset = fs.readFileSync(path.join(A, "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8");
const grab = (name) => { const m = asset.match(new RegExp(`const ${name} = (.*);\\n`)); assert.ok(m, "data asset lacks " + name); return JSON.parse(m[1]); };
const latest = grab("latest"), synth = grab("synth2pp"), synthOn = grab("synthOn"), events = grab("events");
const L = D0.weeks.length - 1;
for (const k of D0.parties) {
  eq(r1(D0.prim[k].v[L]), latest.primary[k], `last week's ${k} is the site's headline`);
  eq(D0.prim[k].v.length, D0.weeks.length, `${k}: one value a week`);
  ok(D0.prim[k].lo.every((lo, i) => lo <= D0.prim[k].v[i] && D0.prim[k].v[i] <= D0.prim[k].hi[i]), `${k}: every week inside its band`);
}
eq(D0.weeks[L], latest.updatedISO, "the last week is the newest poll's day");
eq(D0.tpp.imp.v.length, L, "two-party weeks start a week after polling day");
{
  /* outside lines end on data dates: Bonham's current figure is dated by his posting day, so it is drawn no
     later than the newest poll's day (the same mid-month day convention as Bowe's), never past our own line */
  const [y, m, d] = D0.weeks[L].split("-").map(Number), lastX = y + (m - 0.5) / 12 + (d - 15) / 365;
  for (const k of ["kb", "kbsh", "bt"]) if (D0.ext[k]) ok(D0.ext[k].at(-1)[0] <= lastX + 1e-4, `${k}: the outside line ends no later than the newest poll's day (${D0.ext[k].at(-1)[0]} v ${lastX.toFixed(4)})`);
}
eq(r1(D0.tpp.imp.v[L - 1]), synth[synth.length - 1].alp, "implied v Coalition ends on the site's line");
eq(r1(D0.tpp.on.v[L - 1]), synthOn[synthOn.length - 1].a, "implied v One Nation ends on the site's line");
eq(D0.events.length, events.filter((e) => e.major || ["2026-02-12", "2025-12-08"].includes(e.date)).length, "the events the site's charts mark");
const T = flowTotals(D0);
eq(r1(T.lnp), r1(D0.tpp.imp.v[L - 1]), "the flow diagram's total is the chart's last implied figure");
eq(r1(T.on), r1(D0.tpp.on.v[L - 1]), "against One Nation too");
ok(D0.rank.length === D0.weeks.length && D0.rank.every((r) => r.length === D0.parties.length), "a ranking every week");

/* ---- 2. the copy rules, branch by branch -------------------------------- */
/* set today's primaries: { k: [v, lo, hi] }, the count left as it is */
const withNow = (o) => { const D = clone(); for (const [k, [v, lo, hi]] of Object.entries(o)) { D.prim[k].v[L] = v; D.prim[k].lo[L] = lo; D.prim[k].hi[L] = hi; } return D; };
const E = Object.fromEntries(D0.parties.map((k) => [k, D0.prim[k].v[0]]));   // the count
const flat = () => Object.fromEntries(D0.parties.map((k) => [k, [E[k], E[k] - 1, E[k] + 1]]));
eq(votesHead(withNow(flat())).head, "The primary vote is much where it was at the election", "nothing clears: much the same");
const grow = (k, f, lo) => withNow({ ...flat(), [k]: [E[k] * f, E[k] * lo, E[k] * f + 2] });
eq(votesHead(grow("onp", 2.6, 2.1)).head, "One Nation’s vote has more than doubled", "doubled, read off the interval's lower end");
{
  const set = (D, k, x, lo, hi) => { D.prim[k].v[L] = x; D.prim[k].lo[L] = lo; D.prim[k].hi[L] = hi; };
  const D = grow("onp", 3.9, 3.6);
  set(D, "alp", 26, 24.5, 27.5); set(D, "lnp", 26, 24.5, 27.5); set(D, "onp", 26, 24.5, 27.5); set(D, "grn", 10, 9, 11);
  eq(votesHead(D).head, "Labor, the Coalition, and One Nation are neck and neck as the Coalition enjoys a rate-rise boost", "three overlapping top parties: neck and neck");
  set(D, "alp", 35, 34, 36);
  eq(votesHead(D).head, "One Nation’s vote has more than tripled, but the Coalition is enjoying a rate-rise bounce", "Labor clear of the others: the tripled head");
}
eq(votesHead(grow("onp", 3.9, 3.6)).head, "One Nation’s vote has more than tripled, but the Coalition is enjoying a rate-rise bounce", "tripled, followed by the Coalition's rate-rise bounce");
eq(votesHead(grow("onp", 4.6, 4.2)).head, "One Nation’s vote has more than quadrupled", "quadrupled");
eq(votesHead(grow("onp", 6, 5.4)).head, "One Nation’s vote has grown more than fivefold", "fivefold");
eq(votesHead(grow("onp", 2.2, 1.9)).head, "One Nation is up " + r1(E.onp * 1.2).toFixed(1) + " points since the election", "a point estimate past double whose interval is not: points");
const fall = (k, v, hi) => withNow({ ...flat(), [k]: [v, v - 1, hi] });
eq(votesHead(fall("lnp", E.lnp * 0.4, E.lnp * 0.48)).head, "The Coalition has lost more than half of its election vote", "half, read off the upper end");
eq(votesHead(fall("lnp", E.lnp * 0.6, E.lnp * 0.66)).head, "The Coalition has lost more than a third of its election vote", "a third");
eq(votesHead(fall("lnp", E.lnp * 0.7, E.lnp * 0.74)).head, "The Coalition has lost more than a quarter of its election vote", "a quarter");
eq(votesHead(fall("lnp", E.lnp * 0.76, E.lnp * 0.8)).head, "The Coalition has lost more than a fifth of its election vote", "a fifth");
eq(votesHead(fall("lnp", E.lnp - 3, E.lnp - 1)).head, "The Coalition is down 3.0 points since the election", "a small fall: points");
eq(votesHead(fall("grn", E.grn - 3, E.grn - 1)).head, "The Greens are down 3.0 points since the election", "a plural name takes a plural verb");
{
  const D = withNow({ ...flat(), onp: [E.onp * 3, E.onp * 2.5, E.onp * 3.5], alp: [E.alp - 5, E.alp - 6, E.alp - 4], lnp: [E.lnp - 4, E.lnp - 5, E.lnp - 3] });
  eq(votesDek(D), "% of each party’s first-preference vote", "no secondary movement sentence or election-era qualifier");
  const D2 = withNow({ ...flat(), onp: [E.onp * 3, E.onp * 2.5, E.onp * 3.5], alp: [E.alp - 5, E.alp - 6, E.alp - 4], grn: [E.grn + 2, E.grn + 1, E.grn + 3] });
  eq(votesDek(D2), votesDek(D), "the caption stays one measure-label sentence under mixed changes");
  const D3 = withNow({ ...flat(), onp: [E.onp * 3, E.onp * 2.5, E.onp * 3.5] });
  eq(votesDek(D3), votesDek(D), "the measure label stays the same across vote movements");
}
/* the two-party story's curated heading (owner's wording, 25 Nov 2026) */
{
  const st = (onLast, coLast, ciOn = 1, ciCo = 1) => { const D = clone(); const m = D.months; m.on[m.on.length - 1] = [m.on[m.on.length - 1][0], onLast, ciOn]; m.imp[m.imp.length - 1] = [m.imp[m.imp.length - 1][0], coLast, ciCo]; return tppStory(D).head; };
  const LOST = "Labor has lost its clear 2PP lead", KEPT = "Labor retains a narrow 2PP lead over both rivals";
  eq(st(51, 51.5), LOST, "inside the interval Labor's lead is no longer clear");
  eq(st(50, 53, 1, 1), LOST, "not clear against One Nation");
  eq(st(54, 51, 1, 1), LOST, "not clear against the Coalition");
  eq(st(52.5, 52.5, 1, 1), KEPT, "clear over both rivals");
  eq(tppStory(D0).dek, "% preferring Labor over its rivals after preferences are distributed in the two major two-party-preferred contests", "the subtitle names the measure, not the lines' movement");
}
/* the flow diagram's curated heading; its numerical verdicts stay live */
{
  const set = (lnp, on) => { const D = clone(); const i = D.tpp.imp.v.length - 1; D.tpp.imp.v[i] = lnp[0]; D.tpp.imp.ci[i] = lnp[1]; D.tpp.on.v[i] = on[0]; D.tpp.on.cs[i] = on[1]; D.tpp.on.cf[i] = 0; return D; };
  const L_ = [54, 1], T_ = [50.5, 1.4], R_ = [46, 1];
  const cases = [[L_, L_], [T_, T_], [R_, R_], [L_, T_], [T_, L_], [L_, R_], [R_, L_], [R_, T_], [T_, R_]];
  for (const [a, b] of cases) eq(flowsHead(set(a, b)), "Two-party preferred", "flows heading " + JSON.stringify([a, b]));
  ok(verdicts(set(T_, T_)).lnp.margin === 2.8, "the margin as the site prints it: twice the interval");
}
/* the note under the diagram */
{
  const D = clone(), two = flowTotals(D).lnp, note = flowNote(D, "lnp", two);
  const one = r1(D.nowShares.alp) - r1(D.nowShares.lnp), lead2 = r1(two) - r1(100 - two);
  const leadStill = /^Preferences (widen|narrow) Labor’s lead over the Coalition from \d+\.\d points on first preferences to \d+\.\d/;
  const leadGone = /^Preferences turn Labor’s \d+\.\d-point lead over the Coalition on first preferences into a \d+\.\d-point deficit/;
  const rivalLeads = /^Preferences (widen|narrow) the Coalition’s lead over Labor from \d+\.\d points on first preferences to \d+\.\d/;
  const deficitTurned = /^Preferences turn Labor’s \d+\.\d-point deficit against (?:the Coalition|One Nation) on first preferences into a \d+\.\d-point lead/;
  const expected = one >= 0 && lead2 >= 0 ? leadStill : one < 0 && lead2 < 0 ? rivalLeads : one < 0 ? deficitTurned : leadGone;
  ok(expected.test(note), "today's note follows first preferences and the two-party share for either party, above or below 50: total=" + two + ", note=" + note);
  D.nowShares = { ...D.nowShares, alp: 24, lnp: 26 };
  ok(/^Preferences turn Labor’s 2\.0-point deficit against the Coalition on first preferences into a/.test(flowNote(D, "lnp", 52)), "a deficit turned: " + flowNote(D, "lnp", 52));
  /* 50.6 prints as a 1.2-point lead, whatever today's own two-party figure is */
  ok(/inside the ±/.test(flowNote(D0, "lnp", 50.6)) === (1.2 <= verdicts(D0).lnp.margin), "inside the margin exactly when the printed lead is within it");
}

/* ---- 3. the built page --------------------------------------------------- */
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dawn-"));
  fs.mkdirSync(path.join(tmp, "assets", "fonts"), { recursive: true });
  const font = fs.readdirSync(path.join(ROOT, "assets", "fonts")).find((f) => /^commissioner-latin\./.test(f));
  ok(!!font, "the site serves the face the page asks for");
  fs.copyFileSync(path.join(ROOT, "assets", "fonts", font), path.join(tmp, "assets", "fonts", font));
  fs.mkdirSync(path.join(tmp, "data"), { recursive: true });
  if (fs.existsSync(path.join(ROOT, "data", "np-report.md"))) fs.copyFileSync(path.join(ROOT, "data", "np-report.md"), path.join(tmp, "data", "np-report.md"));
  fs.copyFileSync(path.join(ROOT, "data", "polls.json"), path.join(tmp, "data", "polls.json"));
  const generated = path.join(tmp, "generated");
  fs.mkdirSync(generated);
  for (const f of fs.readdirSync(A)) if (f !== "site-card.json" && fs.statSync(path.join(A, f)).isFile()) fs.symlinkSync(path.join(A, f), path.join(generated, f));
  const sourceCard = path.join(A, "site-card.json"), beforeCard = fs.existsSync(sourceCard) ? fs.readFileSync(sourceCard, "utf8") : null;
  const card = { url: "https://auspoltracker.com/assets/auspol-card.png?v=dawn-primary-test", alt: "Dawn shared-card fixture" };
  fs.writeFileSync(path.join(generated, "site-card.json"), JSON.stringify(card));
  const r = buildDawn({ root: tmp, assets: generated });
  eq(beforeCard === null || fs.readFileSync(sourceCard, "utf8"), beforeCard, "the scratch card fixture never writes through to the shared assets");
  const html = fs.readFileSync(r.file, "utf8");
  eq(r.file, path.join(tmp, "index.html"), "Dawn is the scratch root's own front page");
  ok(!fs.existsSync(path.join(tmp, "old")), "the complete root build needs no /old/ document or directory");
  eq((html.match(/<meta property="og:image" content="([^"]+)">/) || [])[1], card.url, "the root head reads the shared card URL");
  eq((html.match(/<meta property="og:image:alt" content="([^"]*)">/) || [])[1], card.alt, "and the same card's alt text");
  ok(!/\{\{[A-Za-z]+\}\}|\/\*\{\{STARS\}\}\*\//.test(html), "every placeholder filled");
  ok(fs.existsSync(path.join(tmp, r.hist)), "the past terms' sidecar is beside the page");
  ok(html.includes(`href="${r.hist}"`), "and the page names it");
  ok(/^issueshist\.[0-9a-f]{8}\.json$/.test(r.issuesHist), "the long issue history has its own hashed sidecar");
  eq(fs.readFileSync(path.join(tmp, r.issuesHist), "utf8"), fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/issues-history.json"), "utf8"), "Dawn carries the model's long issue history verbatim");
  const builtIssues = fs.readFileSync(r.issues, "utf8");
  ok(builtIssues.includes(`href="/${r.issuesHist}"`), "the issue page points at its matching long-history sidecar");
  ok(html.includes(`/assets/fonts/${font}`), "the face from the site's fonts");
  const data = JSON.parse(html.match(/<script id="dawn-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  eq(data.weeks.length, D0.weeks.length, "the page carries the data");
  /* the bar's backdrop is the sky drawn again inside .sky (so it inherits the sky's colours), clipped as the hero
     is, slid one px per px of scroll; this term's lines open on the 2025 count; lines stop at the plot's edges */
  ok(/<div class="sky"[\s\S]*?<div class="twin"><div class="tsky"[\s\S]*?<\/div>\s*<div class="grain" id="grain"/.test(html), "the bar's sky sits inside the hero's sky");
  ok(/\.tsky\{[^}]*overflow:hidden/.test(html) && /translateY\(-8192px\)/.test(html) && /animation-range:0px 8192px/.test(html), "the bar's sky is clipped like the hero and slides with the scroll");
  ok(/\.attop \.twin\{opacity:0\}/.test(html) && html.includes('.menu-on .twin{opacity:1;background:#0b1433}') && !/\.nav\{[^}]*background:var\(--bg\)/.test(html), "the open menu's bar is the menu's own ground; the bar itself has no fill");
  /* every page's menu numbers its actual links, and one shared key handler works open or closed */
  {
    const timers = new Map(); let nextTimer = 0, keydown = null, capture = null, selector = null, hint = null;
    const element = () => ({ attrs: {}, children: [], textContent: "",
      setAttribute(name, value) { this.attrs[name] = value; },
      prepend(child) { this.children.unshift(child); },
    });
    const doc = { createElement: element };
    doc.defaultView = {
      addEventListener(name, handler, options) { if (name === "keydown") { capture = options; keydown = handler; } },
      setTimeout(fn, delay) { timers.set(++nextTimer, { fn, delay }); return nextTimer; },
      clearTimeout(id) { timers.delete(id); },
    };
    const links = Array.from({ length: 12 }, () => Object.assign(element(), { clicks: 0, click() { this.clicks++; } }));
    const menu = { ownerDocument: doc, querySelectorAll(s) { selector = s; return links; }, append(el) { hint = el; } };
    const clear = menuPageShortcuts(menu);
    eq(selector, "a[href]", "menu: number only real page links, not soon entries");
    eq(links.map(a => a.children[0].textContent).join(","), Array.from({ length: 12 }, (_, i) => i + 1).join(","), "menu: links are numbered in menu order");
    eq(links.map(a => a.children[0].attrs["aria-hidden"]).join(), "true,true,true,true,true,true,true,true,true,true,true,true", "menu: decorative numbers are not repeated in link names");
    eq(hint.textContent, "Type a page's number to go there", "menu: the exact desktop hint is installed");
    eq(capture, true, "menu: the global key handler uses capture");
    const press = (key, extra = {}) => { const ev = { key, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...extra }; keydown(ev); return ev; };
    const flush = () => { const jobs = [...timers.values()]; timers.clear(); for (const job of jobs) job.fn(); };
    const first = press("1");
    eq([first.defaultPrevented, timers.size, [...timers.values()][0].delay].join(), "true,1,600", "menu: a single page number waits for a possible second digit");
    flush(); eq(links[0].clicks, 1, "menu: one digit navigates from outside the menu");
    press("3", { target: links[0] }); flush(); eq(links[2].clicks, 1, "menu: a digit also navigates while the menu is open");
    press("1"); press("0"); eq([links[0].clicks, links[9].clicks].join(), "1,1", "menu: typing 10 navigates to page 10 without first taking page 1");
    eq(timers.size, 0, "menu: a complete two-digit sequence leaves no delayed navigation");
    press("4"); press("Escape"); flush(); eq(links[3].clicks, 0, "menu: Escape cancels an incomplete shortcut");
    press("2"); clear(); flush(); eq(links[1].clicks, 0, "menu: closing the menu cancels its unfired shortcut");
    const text = press("2", { target: { closest() { return { tagName: "INPUT" }; } } });
    eq([text.defaultPrevented, timers.size, links[1].clicks].join(), "false,0,0", "menu: number keys still work normally in inputs");
    press("2", { ctrlKey: true }); press("3", { isComposing: true });
    eq([timers.size, links[1].clicks, links[2].clicks].join(), "0,0,1", "menu: modifier-key and IME input are left alone");
    eq(typeof clear, "function", "menu: the page exposes its shortcut cancellation to menu controls");
    /* the Issues best-party panel: one tile an issue, 2×4 on a phone and 4×2 wider */
    const issueCss = fs.readFileSync(path.join(HERE, "dawn", "template-issues.html"), "utf8");
    ok(issueCss.includes(".issue-section{height:auto;min-height:100svh"), "issues: the ownership section keeps its full viewport height");
    ok(issueCss.includes(".own-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))"), "issues: the tiles sit two across on a phone");
    ok(/@media\(min-width:680px\)\{\s*\.own-grid\{grid-template-columns:repeat\(4,minmax\(0,1fr\)\)\}/.test(issueCss), "issues: and four across from 680px");
    ok(issueCss.includes(":root[data-theme=dark] .own-tile{background:var(--td);color:var(--tdi)}"), "issues: a dark theme takes each tile's dark fill and text");
    ok(issueCss.includes(".own-gap{position:absolute;inset:0;") && issueCss.includes("overflow:auto"), "issues: the gaps triangle opens over the tiles, in their room, never past it");
    ok(!issueCss.includes("data-issue-picker") && !issueCss.includes(".ownership-dot{"), "issues: the old one-issue picker and verdict dots are gone");
    const ownership = { v: { alp: 25, lnp: 40, onp: 48 }, lo: { alp: 22, lnp: 36, onp: 44 }, hi: { alp: 28, lnp: 44, onp: 52.4 }, ci: { alp: 3, lnp: 4, onp: 4.2 } };
    const trustFor = own => issuesMarkup({ list: [{ id: "economic-management", label: "Economic management", own: { ...ownership, ...own } }] }).trust();
    const trust = trustFor({ leadSig: true, lead: "onp", runner: "lnp", third: "alp", gapCi: 5.5 });
    const shade = tile("onp", 8);
    ok(trust.includes('<button type="button" class="own-tile own-clear" id="trust-economic-management" data-issue="economic-management" data-lead="onp" data-gap="8.0"'), "issues: a clear lead's tile is a button keeping the issue's anchor");
    ok(trust.includes(`style="--tl:${shade.light};--tli:${shade.lightText};--td:${shade.dark};--tdi:${shade.darkText}" aria-expanded="false" aria-controls="own-gap"`), "issues: the tile carries its fill and text for both themes, and opens the gaps panel");
    ok(trust.includes('<span class="own-name">Economic mgmt</span>') && trust.includes('<strong class="own-verdict">One Nation +8.0</strong>'), "issues: the shorter name, and the leader with its lead to one decimal");
    ok(trust.includes('<span>ON 48</span><span>L/NP 40</span><span>ALP 25</span>'), "issues: the three shares follow, largest first, as ALP, L/NP and ON");
    ok(!trust.includes("own-loser"), "issues: a clear leader gets no second line");
    ok(trust.includes("One Nation 48.0% (95% credible interval 44.0%–52.4%)"), "issues: the tile's label keeps the figures and their intervals");
    ok(trust.includes('class="own-key"') && trust.includes(`full colour at ${FULL}+ points`), "issues: the key names what the shade measures");
    ok(/<div class="own-stage" style="--own-alp-l:[^"]+"><div class="own-grid">[\s\S]*<div class="own-key"[\s\S]*<div class="own-gap" id="own-gap" role="region" aria-label="Which gaps are real" hidden>/.test(trust), "issues: the gaps panel shares the tiles' and key's stage");
    ok(trust.includes('<div class="own-gap-i" data-issue="economic-management" hidden>') && trust.includes("Economic management: which gaps are real"), "issues: one triangle an issue, named in full");
    ok(trust.includes("One Nation is ahead of both, beyond the margin of error") && trust.includes('<button type="button" class="own-close">All issues</button>'), "issues: it reads off the tests, with a way back");
    const noLeader = issuesMarkup({ list: [{ id: "immigration", label: "Immigration", own: { ...ownership, leadSig: false, lead: "onp", runner: "lnp", third: "alp", gapCi: 9 } }] }).trust();
    ok(noLeader.includes('<strong class="own-verdict">No clear leader</strong>') && !noLeader.includes("own-clear"), "issues: no clear lead says so in words");
    ok(noLeader.includes("No clear leader; One Nation is 8.0 points ahead"), "issues: and its label still says who is ahead, and by how much");
    ok(noLeader.includes("One Nation is ahead on immigration, but not clearly: the blob reaches into the Coalition’s corner"), "issues: the triangle takes the model's lead test over its own ellipse");
    const paired = trustFor({ leadSig: false, pairSig: true, lead: "lnp", runner: "alp", third: "onp" });
    ok(paired.includes("Coalition and Labor lead One Nation, with no clear leader between them"), "issues: the paired verdict names both parties for assistive readers");
    /* no clear leader: a second line names the clear loser, from the model's tests, or says there is none */
    {
      const T = (lead, runner, third, sig12, sig13, sig23) => ({ ...ownership, leadSig: false, lead, runner, third, tests: [[lead, runner, 1, 4, sig12], [lead, third, 9, 4, sig13], [runner, third, 8, 4, sig23]] });
      const tileFor = own => issuesMarkup({ list: [{ id: "economy", label: "Economic management", own }] }).trust();
      const lost = tileFor(T("onp", "lnp", "alp", false, true, true));
      ok(lost.includes('<span class="own-mid"><strong class="own-verdict">No clear leader</strong><span class="own-loser"><span class="own-full">Labor</span><span class="own-abbr">ALP</span> is the clear loser</span></span>'),
        "issues: last behind both others on the model's tests: the clear loser, in full where wide and ALP where narrow");
      ok(lost.includes("; Labor is the clear loser."), "issues: its label says so too");
      const notLost = tileFor(T("onp", "lnp", "alp", false, true, false));
      ok(notLost.includes('<span class="own-loser">No clear loser either</span>') && notLost.includes("; no clear loser either."), "issues: last but not clearly behind the runner-up: no clear loser either");
      ok(tileFor({ ...ownership, leadSig: false, lead: "onp", runner: "lnp", third: "alp", pairSig: true }).includes("is the clear loser"), "issues: without the full tests, the runner-up–third test stands in");
    }
    /* the party colours: in each theme, every party's full colour the same distance from that theme's
       neutral, so a given lead is the same depth whoever holds it; the three main parties as far apart as
       their names and that rule allow */
    {
      for (const th of ["light", "dark"]) {
        const R = PARTIES.map(k => deltaE(TRIAD[th][k], NEUTRAL[th]));
        ok(Math.max(...R) - Math.min(...R) < 0.001 && Math.min(...R) > 0.3, `issues: ${th}, all four parties sit equally far from the neutral (${R.map(x => x.toFixed(3)).join(", ")})`);
        const d = [["alp", "lnp"], ["alp", "onp"], ["lnp", "onp"]].map(([a, b]) => deltaE(TRIAD[th][a], TRIAD[th][b]));
        ok(Math.min(...d) > 0.18, `issues: ${th}, the three main parties stay well apart (${d.map(x => x.toFixed(3)).join(", ")})`);
        /* at any lead the four tiles are equally deep, and a bigger lead is always deeper */
        for (const gap of [3, 8]) {
          const at = PARTIES.map(k => deltaE(tile(k, gap)[th], NEUTRAL[th]));
          ok(Math.max(...at) - Math.min(...at) < 0.002, `issues: ${th}, a ${gap}-point lead is the same depth for every party`);
        }
        ok(Math.min(...PARTIES.map(k => deltaE(tile(k, FULL)[th], NEUTRAL[th]))) > Math.max(...PARTIES.map(k => deltaE(tile(k, FULL - 2)[th], NEUTRAL[th]))), `issues: ${th}, any party's full lead reads deeper than any party's lead two points short`);
        eq(ramp("onp", th).at(-1), TRIAD[th].onp, `issues: ${th}, the key's ramp ends on the theme's full colour`);
      }
      for (const th of ["light", "dark"]) { const [, a, b] = oklab(NEUTRAL[th]); ok(Math.hypot(a, b) < 0.01, `issues: the ${th} neutral is near-grey, leaning to no party (${Math.hypot(a, b).toFixed(3)})`); }
      ok(deltaE("#cf3a2f", "#dc6a16") < 0.11, "issues: where the site's own red and orange nearly touch");
      eq(tile("alp", 0).light, NEUTRAL.light, "issues: a tie is the neutral");
      eq(tile("lnp", 0).dark, NEUTRAL.dark, "issues: in both themes");
      eq(tile("lnp", FULL + 5).dark, TRIAD.dark.lnp, "issues: a lead of FULL points or more is the party's full colour");
      eq(tile("onp", FULL + 5).light, TRIAD.light.onp, "issues: in its theme");
      let worst = 99;
      for (const k of PARTIES) for (let i = 0; i <= 100; i++) for (const th of ["light", "dark"]) {
        const c = tile(k, FULL * i / 100); worst = Math.min(worst, contrast(c[th], c[th + "Text"]));
      }
      ok(worst >= 4.5, `issues: tile text reads at 4.5:1 or better at every depth (${worst.toFixed(2)})`);
    }
    /* "Replay this term": the tiles' frames, month by month, ending on today's figures exactly */
    {
      const own4 = { v: { alp: 30, lnp: 40, onp: 20, grn: 10 }, ci: { alp: 3, lnp: 4, onp: 3, grn: 2 }, leadSig: true, lead: "lnp", runner: "alp", third: "onp",
        tests: [["lnp", "alp", 10, 6, true], ["lnp", "onp", 20, 6, true], ["lnp", "grn", 30, 5, true], ["alp", "onp", 10, 5, true], ["alp", "grn", 20, 4, true], ["onp", "grn", 10, 4, true]] };
      const item = { id: "housing", label: "Housing", own: { ...ownership, leadSig: true, lead: "onp", runner: "lnp", third: "alp" }, own4,
        monthly4: [["2026-10", 35, 35, 20, 10, 3, 3, 3, 2], ["2026-11", 31, 39, 20, 10, 3, 4, 3, 2]] };
      const late = { id: "crime", label: "Crime", own: { ...ownership, leadSig: false, lead: "onp", runner: "lnp", third: "alp" }, own4, monthly4: [["2026-11", 31, 39, 20, 10, 3, 4, 3, 2]] };
      const m = issuesMarkup({ list: [item, late] }), html = m.trust();
      const R = JSON.parse(html.match(/data-rpl="([^"]*)"/)[1].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&amp;/g, "&"));
      eq(R.frames.map(f => f.ym).join(), "2026-10,2026-11", "issues replay: a frame for every month any issue has");
      eq(R.frames[0].v[PARTIES.indexOf("alp")].join(), "35,", "issues replay: an issue with no estimate yet that month carries none");
      eq(R.frames.at(-1).v.slice(0, 4).map(r => r[0]).join(), "30,40,20,10", "issues replay: the last frame is today's figures exactly");
      eq(R.frames.at(-1).v.slice(4).map(r => r[0]).join(), "25,40,48", "issues replay: and the triangle's three-way shares too");
      eq(R.panes.map(p => `${p.square}/${p.without}`).join(), "false/true,false/true", "issues replay: each pane keeps today's drawing (the Greens, clearly last, left out)");
      ok(Math.abs(R.k[0]["alp|lnp"] - 6 / 5) < 1e-3, "issues replay: each pair's margin scales from the model's own margin today");
      ok(m.trustReplay().includes('<span class="rp-t">Replay this term</span>') && m.trustReplay().includes('class="rp-d"'), "issues replay: the demographics charts' button, named Replay this term");
      eq(issuesMarkup({ list: [{ ...item, monthly4: [item.monthly4[1]] }] }).trustReplay(), "", "issues replay: no button with under two months");
      const tmpl = fs.readFileSync(path.join(HERE, "dawn", "template-issues.html"), "utf8");
      ok(tmpl.includes("{{trustReplay}}</header>") && tmpl.includes("/*{{REPLAYJS}}*/"), "issues replay: the button under the subtitle, run by the shared replay code");
      ok(fs.readFileSync(path.join(HERE, "dawn", "template-demographics.html"), "utf8").includes("/*{{REPLAYJS}}*/"), "demographics: the same replay code");
    }
    /* the gaps triangle from a model estimate: covariance from the intervals, the model's tests first */
    {
      const T = sigEstimate({ alp: 39.3, lnp: 32.9, onp: 27.9 }, { alp: 2.8, lnp: 2.9, onp: 2.8 }, [{ a: "alp", b: "lnp", m: 5.1, sig: true }]);
      eq(Math.round(T.pairs[0].m * 1000) / 10, 5.1, "issues: a supplied test's margin stands");
      ok(Math.abs(T.pairs[2].m * 100 - 4.97) < 0.05, "issues: an untested pair's margin follows from the intervals");
      ok(Math.abs(T.cov.flat().reduce((a, v) => a + v, 0)) < 1e-12, "issues: the shares' covariance keeps them summing to 100");
      eq(sigEstimate({ alp: 40, lnp: 30, onp: 30 }, { alp: 2, lnp: 0, onp: 2 }), null, "issues: no triangle without every interval");
    }
    const item = { monthly: [["2026-11",30,40,30,2,3,4]], salMonthly: [["2026-11",38,4,34,42]] };
    const longHistory = { own: { months: [["2019-01",42,38.5,45.5]] }, sal: { months: [["2019-01",31,26,36]] } };
    const currentOwn = issueHistoryMonths(item, null, "own", false)[0];
    assert.deepEqual(currentOwn.ys, [30,40,30], "issues: the current ownership chart retains all three parties");
    assert.deepEqual(currentOwn.lo, [28,37,26], "issues: current party intervals use their own half-widths");
    const climateMonths = issueHistoryMonths({ own4: {}, monthly4: [["2025-11", 25, 15, 20, 40, 1, 2, 3, 4]] }, null, "own", false)[0];
    assert.deepEqual(climateMonths.ys, [25,15,20,40], "issues: climate keeps the Greens fourth, not folded into One Nation");
    assert.deepEqual(climateMonths.lo, [24,13,17,36], "issues: the four parties' intervals keep their own columns");
    const oldOwn = issueHistoryMonths(item, longHistory, "own", true)[0];
    assert.deepEqual(oldOwn.ys, [42,58], "issues: historical ownership recombines Labor and the Coalition to 100%, with no fake One Nation zero");
    assert.deepEqual(oldOwn.lo, [38.5,54.5], "issues: the Coalition's interval is mirrored from Labor's in the two-party view");
    assert.deepEqual(oldOwn.hi, [45.5,61.5], "issues: the mirrored interval even preserves fractional points");
    eq(issueHistoryMonths(item, null, "own", true).length, 0, "issues: no history yields no misleading current-basis line in a previous term");
    eq(issueHistoryMonths(item, longHistory, "sal", true)[0].lo[0], 26, "issues: long salience reads its lower interval from the long-series layout");
    /* this term's line ends on the figure the cards print */
    {
      const it = { own: { v: { alp: 31, lnp: 39, onp: 30 }, lo: { alp: 28, lnp: 36, onp: 27 }, hi: { alp: 34, lnp: 42, onp: 33 } }, imp: { v: 25, lo: 22, hi: 28 } };
      const rows = [{ x: 2026.79, ym: "2026-10", ys: [1, 2, 3], lo: [1, 2, 3], hi: [1, 2, 3] }, { x: 2026.875, ym: "2026-11", ys: [4, 5, 6], lo: [4, 5, 6], hi: [4, 5, 6] }];
      const now = { x: 2026.897, ym: "2026-11" };
      const out = endToday(rows, it, "own", now);
      assert.deepEqual([out.length, out.at(-1).ys, out.at(-1).x], [2, [31, 39, 30], 2026.897], "issues: today's figures take the place of this month's row"); n++;
      eq(endToday(rows.slice(0, 1), it, "sal", now).length, 2, "issues: and follow the last row when this month has none");
      eq(endToday(rows, {}, "own", now), rows, "issues: with no current figure the months stand");
      const four = endToday(rows, { ...it, own4: { v: { alp: 20.8, lnp: 18.4, onp: 19.6, grn: 41.2 },
        lo: { alp: 19, lnp: 16, onp: 17, grn: 38 }, hi: { alp: 23, lnp: 21, onp: 22, grn: 45 } } }, "own", now).at(-1).ys;
      assert.deepEqual(four, [20.8,18.4,19.6,41.2], "issues: today's climate estimate selects the four-party, not three-party, card figures");
    }
    /* the heads: each claim only where the model's own test carries it */
    {
      const sal = (label, v, lo, hi) => ({ label, imp: { v, lo, hi } });
      eq(prioritiesHead([sal("Cost of living", 72, 68, 76), sal("Housing", 34, 30, 38)]), "Cost of living is far ahead of every other concern", "issues: far ahead needs a ten-point clear gap");
      eq(prioritiesHead([sal("Cost of living", 40, 37, 43), sal("Housing", 34, 31, 36)]), "Cost of living tops voters’ concerns", "issues: a clear but small lead tops");
      eq(prioritiesHead([sal("Cost of living", 36, 32, 40), sal("Housing", 34, 31, 37)]), "Cost of living and housing lead voters’ concerns", "issues: overlapping intervals share the lead");
      const own = (label, lead, leadSig, pairSig) => ({ label, own: { lead, runner: lead === "alp" ? "lnp" : "alp", leadSig, pairSig } });
      eq(ownershipHead([own("Health", "alp", true), own("Immigration", "onp", true), own("Climate change", "alp", true), own("Crime", "lnp", false)]),
         "Labor leads on health and climate change, One Nation on immigration", "issues: only significant leads are named");
      eq(ownershipHead([own("Crime", "lnp", false)]), "No party has a clear lead on any of the main issues", "issues: and none when none is significant");
      eq(ownerHead(own("Crime", "lnp", false, true)), "The Coalition and Labor are ahead on crime, with neither clearly first", "issues: a clear pair is named as a pair");
      eq(salienceHead({ label: "Housing", imp: { v: 33.9, chg: 2.4, changeSig: false } }), "34% of voters put housing among their top three concerns", "issues: an unproven monthly move is not named");
      eq(salienceHead({ label: "Housing", imp: { v: 33.9, chg: -2.4, changeSig: true } }), "34% of voters put housing among their top three concerns, down 2.4 points in a month", "issues: a significant one is");
    }
    /* an offered Greens first on an issue: no head or verdict claims the lead without saying so */
    {
      const own = { v: { alp: 40, lnp: 28, onp: 32 }, lo: { alp: 37, lnp: 25, onp: 29 }, hi: { alp: 43, lnp: 31, onp: 35 }, lead: "alp", runner: "onp", third: "lnp", leadSig: true };
      const grnTop = { house: "RedBridge", grn: 29, next: "alp", nextV: 14 };
      const climate = { id: "climate", label: "Climate change", own, grnTop };
      const health = { id: "health", label: "Health", own };
      eq(ownershipHead([health, climate]), "Labor leads on health", "issues: a Greens-first issue stays out of a party's list of leads");
      eq(ownershipHead([climate]), "Among the three, Labor leads only on climate change, where the Greens come first when offered", "issues: and is never turned into 'no party leads'");
      eq(ownerHead(climate), "Labor leads the three on climate change, but the Greens come first when offered", "issues: its own head says both");
      eq(ownerHead({ ...climate, own: { ...own, leadSig: false } }), "No party has a clear lead on climate change; the Greens come first when offered", "issues: with no clear leader among the three too");
      const card = issuesMarkup({ list: [climate] }).trust();
      ok(card.includes('Climate change<i class="own-grn" aria-hidden="true"></i>') && card.includes("Climate change, among Labor, the Coalition and One Nation: Labor leads"), "issues: the tile marks the Greens and limits its lead to the three");
      ok(issuesMarkup({ list: [climate] }).trustNote().includes("RedBridge also offers the Greens, the first party named on climate change, by 29% of all voters."), "issues: the note carries the Greens figure");
      const own4 = { v: { alp: 21, lnp: 18, onp: 20, grn: 41 }, lo: { alp: 19, lnp: 16, onp: 18, grn: 38 }, hi: { alp: 23, lnp: 20, onp: 22, grn: 44 },
        lead: "grn", runner: "alp", third: "onp", leadSig: true, gapCi: 4 };
      const fourClimate = { ...climate, own: { ...own, ci: { alp: 3, lnp: 3, onp: 3 } }, own4 };
      eq(ownerHead(fourClimate), "The Greens lead on climate change", "issues: a four-party estimate takes its own, fully sourced head");
      eq(ownershipHead([health, fourClimate]), "Labor leads on health, the Greens on climate change", "issues: the overview names a four-party Greens lead without duplicating the verb");
      const fourCard = issuesMarkup({ list: [fourClimate] }).trust();
      ok(fourCard.includes('data-lead="grn"') && fourCard.includes("Greens +20.0") && fourCard.includes("<span>GRN 41</span>") && !fourCard.includes("(GRN 41)"), "issues: the climate tile carries the fourth party without parenthesising its leading share");
      ok(issuesMarkup({ list: [fourClimate] }).trustNote().includes("The Greens use only polls that named them separately"), "issues: the Greens note explains the separate source pool");
      /* the Greens clearly behind all three: the tile keeps them parenthesised and cannot call them the clear loser */
      const last4 = { v: { alp: 29, lnp: 31, onp: 27, grn: 13 }, lo: own4.lo, hi: own4.hi, lead: "lnp", runner: "alp", third: "onp", gap: 2, leadSig: false, pairSig: false,
        tests: [["lnp", "alp", 2, 4, false], ["lnp", "onp", 4, 5, false], ["lnp", "grn", 18, 3, true], ["alp", "onp", 2, 5, false], ["alp", "grn", 16, 3, true], ["onp", "grn", 14, 4, true]] };
      const col4 = { ...fourClimate, id: "col", label: "Cost of living", own: ownership, own4: last4 };
      const colCard = issuesMarkup({ list: [col4] }).trust();
      ok(colCard.includes('id="trust-col"') && colCard.includes("<span>(GRN 13)</span>") && colCard.includes('<span class="own-loser">No clear loser either</span>') && colCard.includes('id="tri-col-h">Cost of living: which gaps are real</h3>') && !colCard.includes('id="sq-col-h"') && colCard.includes("The Greens, clearly behind all three, are left out."),
        "issues: a last-place Greens share is parenthesised and excluded from the clear-loser verdict, while the panel says it is left out");
      const majorLast4 = { ...last4, tests: last4.tests.map(t => t[1] === "onp" ? [...t.slice(0, 4), true] : t) };
      const majorLastCard = issuesMarkup({ list: [{ ...col4, own4: majorLast4 }] }).trust();
      ok(majorLastCard.includes("One Nation</span><span class=\"own-abbr\">ON</span> is the clear loser") && majorLastCard.includes("; One Nation is the clear loser."), "issues: One Nation can still be the clear loser among the three, with the Greens' tests set aside");
      const near4 = { ...last4, tests: last4.tests.map(t => t[0] === "onp" && t[1] === "grn" ? ["onp", "grn", 3, 4, false] : t) };
      ok(issuesMarkup({ list: [{ ...col4, own4: near4 }] }).trust().includes('id="sq-col-h"'), "issues: Greens level with any of the three bring the square back, on any issue");
      /* four parties: a square of the six gaps, each from the model's own test */
      const tests4 = [["grn", "alp", 20, 4.8, true], ["grn", "onp", 21, 5, true], ["grn", "lnp", 23, 4.6, true], ["alp", "onp", 1, 3.3, false], ["alp", "lnp", 3, 2.6, true], ["onp", "lnp", 2, 3.5, false]];
      const sq = issuesMarkup({ list: [{ ...fourClimate, own4: { ...own4, tests: tests4 } }] }).trust();
      ok(sq.includes('id="sq-climate-h">Climate change: which gaps are real</h3>') && !sq.includes('id="tri-climate-h"'), "issues: climate's panel is a square, not the triangle");
      eq((sq.match(/class="sq-edge real"/g) || []).length, 4, "issues: four real gaps drawn solid");
      eq((sq.match(/class="sq-edge tie"/g) || []).length, 2, "issues: and two that can't be told apart, dashed");
      ok(sq.includes("The Greens are clearly ahead of all three. Labor is clearly ahead of the Coalition."), "issues: its sentence reads off the six tests");
      eq((sq.match(/class="sq-node"/g) || []).length, 4, "issues: one corner a party");
    }
    /* a month stands solid only within four months of a poll */
    {
      ok(polledAt(2020, [2020.3]) && !polledAt(2020, [2020.4]), "issues: four months is the reach of a reading");
      const runs = dottedRuns([2020, 2020.25, 2020.5, 2020.75, 2021, 2021.25].map(x => ({ x, y: 1 })), [2020, 2021.25]);
      assert.deepEqual(runs.map(r => [r.bridge, r.pts[0].x, r.pts.at(-1).x]), [[false, 2020, 2020.25], [true, 2020.25, 2020.75], [false, 2020.75, 2021.25]], "issues: unpolled stretches are their own runs, sharing their end months"); n++;
    }
    /* a window reaching from earlier terms into this one keeps One Nation */
    {
      const it = { monthly: [["2025-11", 43, 37, 20, 3, 3, 3]], own: { v: { alp: 32, lnp: 36, onp: 32 }, lo: { alp: 29, lnp: 33, onp: 29 }, hi: { alp: 35, lnp: 39, onp: 35 } } };
      const h = { own: { months: [["2025-10", 54.8, 52, 58], ["2025-11", 54.1, 51, 57], ["2025-12", 53, 50, 56]] } };
      const out = joinedMonths(it, h, { x: 2026.9, ym: "2026-11" });
      assert.deepEqual(out.map(m => [m.ym, m.ys, !!m.modern]), [["2025-10", [54.8, 45.2, null], false], ["2025-11", [43, 37, 20], true], ["2026-11", [32, 36, 32], true]],
        "issues: two parties up to the first One Nation month, then all three, ending on today's figures"); n++;
    }
    /* this term's own part of the two-way record, and where the parties' basis changes */
    {
      const it = { own4: {}, monthly4: [["2026-04", 29, 31, 32, 8, 2, 2, 2, 1]], dots4: [[2026.23, "RedBridge/Accent", "2026-03-27", 30, 30, 32, 8]], dots: [] };
      eq(JSON.stringify([modernStart(it).ym, modernStart(it).split.toFixed(2), modernStart(it).said]), '["2026-04","2026.22","2026-03"]', "issues: the rule stands just before the first poll offering all four, which is named, not the model's first month");
      const h = { own: { months: [["2025-05", 45, 41, 49], ["2025-07", 50, 46, 54], ["2026-03", 48, 45, 51], ["2026-04", 48, 45, 51]],
        dots: [[2025.32, "Resolve", "2025-04-28", 39.7], [2025.54, "Resolve", "2025-07-18", 51], [2026.2, "Resolve", "2026-03-14", 44], [2026.24, "Ipsos", "2026-03-30", 50]] } };
      const own2 = earlierTwoWay(it, h, "2025-05-03");
      assert.deepEqual([own2.months.map(m => m[0]), own2.dots.map(d => d[2])], [["2025-07", "2026-03"], ["2025-07-18", "2026-03-14"]],
        "issues: from the month of the term's first poll up to the change, never back to polling day and never past the change"); n++;
      eq(earlierTwoWay(it, { own: { months: h.own.months, dots: h.own.dots.slice(0, 1) } }, "2025-05-03"), null, "issues: no poll this term, no two-way lines");
      const end = (lo, hi) => [{ ys: lo.map((v, i) => (v + hi[i]) / 2), lo, hi }], label = { ...it, label: "Crime" };
      eq(modernOwnHead(label, end([25, 26, 33, 6], [30, 31, 38, 9]), { to: "Jun 2026" }), "One Nation was ahead on crime by Jun 2026", "issues: a window ending among the four-way months names who was clear of every other");
      eq(modernOwnHead(label, end([25, 26, 30, 6], [30, 31, 35, 9]), { to: "Jun 2026" }), "No party was clearly ahead on crime by Jun 2026", "issues: and nobody where the intervals meet");
    }
    /* the history heads for windows that end before today */
    {
      const w = { over: "in the 2022 term", through: "throughout the 2022 term", name: "the 2022 term", span: "May 2022–May 2025", from: "May 2022", to: "May 2025", partial: false };
      const o = (lo, hi) => ({ ym: "2023-01", lo: [lo], hi: [hi], ys: [(lo + hi) / 2] });
      eq(pastOwnHead("Health", [o(52, 58), o(51, 57)], w), "Labor stayed ahead of the Coalition on health throughout the 2022 term", "issues past: ahead in every month");
      eq(pastOwnHead("Health", [o(52, 58), o(51, 57)], { ...w, partial: true }), "Labor was ahead of the Coalition on health whenever polls asked in the 2022 term", "issues past: but only whenever polled, if the polls leave gaps");
      eq(pastOwnHead("Health", [o(52, 58), o(42, 48)], w), "The lead on health between Labor and the Coalition changed hands in the 2022 term", "issues past: a clear lead each way");
      eq(pastOwnHead("Health", [o(47, 53), o(42, 48)], w), "The Coalition was ahead of Labor on health by the end of the 2022 term", "issues past: ahead at the end");
      eq(pastOwnHead("Health", [o(42, 48), o(47, 53)], w), "The Coalition was ahead of Labor on health for part of the 2022 term, but not at the end", "issues past: ahead for a while");
      eq(pastOwnHead("Health", [o(47, 53)], w), "Neither Labor nor the Coalition was clearly ahead on health in the 2022 term", "issues past: never clear");
      eq(pastOwnHead("Health", [], w), "No poll asked who was best on health in the 2022 term", "issues past: never polled");
      const s = (ym, v, ci = 3, x = 0) => ({ ym, x, ys: [v], lo: [v - ci], hi: [v + ci] });
      eq(pastSalHead("Health", [s("2022-06", 45), s("2025-04", 36)], w), "The share putting health in their top three fell from 45% to 36% in the 2022 term", "issues past: a fall clear of both intervals");
      eq(pastSalHead("Health", [s("2022-06", 45), s("2025-04", 41)], w), "41% of voters put health among their top three concerns in Apr 2025", "issues past: overlapping ends claim no move");
      eq(pastSalHead("Health", [], w), "No poll asked how much health mattered in the 2022 term", "issues past: never polled");
      /* every issue at once */
      const ser = (label, a, b, ci = 2) => ({ label, months: [s("2025-05", a, ci, 2025.37), s("2026-11", b, ci, 2026.87)] });
      const now = { move: true, endsNow: true, since: "the election", from: "May 2025" };
      eq(combinedHead([ser("Immigration", 16, 23), ser("Health", 36, 26), ser("Housing", 39, 37)], now), "Since the election, immigration has risen most and health has fallen most", "issues all: the biggest significant rise and fall");
      eq(combinedHead([ser("Immigration", 16, 23), ser("Health", 36, 26, 8), ser("Crime", 30, 25)], now), "Since the election, immigration has risen most and crime has fallen", "issues all: no 'most' where another issue's estimate moved further");
      eq(combinedHead([ser("Immigration", 22, 23), ser("Health", 27, 26)], now), "No concern has risen or fallen significantly since the election", "issues all: nothing moved");
      const long = { move: false, endsNow: true, from: "Nov 2016", over: "between Nov 2016 and Nov 2026" };
      const two = (label, pts) => ({ label, months: pts.map(([ym, v]) => s(ym, v)) });
      eq(combinedHead([two("Health", [["2016-11", 42], ["2026-11", 26]]), two("Cost of living", [["2016-11", 29], ["2026-11", 72]])], long),
        "Cost of living has overtaken health as voters’ top concern", "issues all: a change at the top, clear at both ends");
      eq(combinedHead([two("Health", [["2016-11", 42], ["2026-11", 26]]), two("Cost of living", [["2016-11", 39], ["2026-11", 72]])], long),
        "Cost of living is voters’ top concern, though it hasn’t been throughout", "issues all: a close start names only the end");
      eq(combinedHead([two("Health", [["2016-11", 42], ["2026-11", 36]]), two("Cost of living", [["2016-11", 29], ["2026-11", 37]])], long),
        "How voters’ concerns have shifted since Nov 2016", "issues all: a close finish names nobody");
      eq(combinedHead([two("Health", [["2022-05", 46], ["2025-04", 37]]), two("Cost of living", [["2022-05", 61], ["2025-04", 69]])], { ...long, endsNow: false, through: "throughout the 2022 term" }),
        "Cost of living was voters’ top concern throughout the 2022 term", "issues all: on top in every month");
    }
    const issueBuilt = fs.readFileSync(path.join(ROOT, "issues", "index.html"), "utf8");
    for (const id of ["ownership-history", "over-time"]) {
      const section = issueBuilt.match(new RegExp(`<section class="sec" id="${id}"[\\s\\S]*?<\\/section>`))[0];
      ok(section.includes('class="wrap votes"') && section.includes(`id="${id}-fig"`) && section.includes("data-win"), `issues: ${id} uses the full-screen Votes chart layout and its window`);
      ok(section.includes(`id="${id}-issue"`) && section.includes(`id="${id}-table"`), `issues: ${id} has its own issue selector and accessible monthly table`);
      ok(section.includes('data-smooth hidden'), `issues: ${id} carries the shared Smoothed switch`);
    }
    const issuePayload = JSON.parse(issueBuilt.match(/<script id="issue-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    const currentOwned = issuePayload.list.filter(i => i.own);
    ok(currentOwned.every(i => i.own4 && i.monthly4.length > 1 && i.dots4.length > 1 && i.own4.tests.length === 6),
      "issues: every current ownership card has a four-party estimate, its monthly history, offered-party dots and six pairwise tests");
    ok(currentOwned.every(i => i.dots4.every(d => d[1] !== "Resolve")),
      "issues: Resolve never lends its combined-other waves to the Greens lane");
    for (const item of currentOwned) {
      ok(item.own4.ci.grn > 0 && item.own4.lo.grn >= 0 && item.own4.hi.grn <= 100, `issues: ${item.id} has a credible Greens estimate and interval`);
      const greensLast = item.own4.tests.filter(t => t.includes("grn")).every(([, b, , , sig]) => sig && b === "grn");
      ok(issueBuilt.includes(`id="${greensLast ? "tri" : "sq"}-${item.id}-h">`) && !issueBuilt.includes(`id="${greensLast ? "sq" : "tri"}-${item.id}-h">`), `issues: ${item.id}'s tile opens a triangle where the Greens are clearly last, otherwise a square`);
      for (const m of item.monthly4) {
        eq(m.length, 9, "issues: a four-party month has four estimates and four interval half-widths");
        ok(Math.abs(m.slice(1, 5).reduce((a, v) => a + v, 0) - 100) <= 0.4, `issues: ${item.id} ${m[0]} four-party shares sum to 100`);
      }
      ok(item.dots4.every(d => d.length === 7 && Math.abs(d.slice(3).reduce((a, v) => a + v, 0) - 100) <= 0.4), `issues: every ${item.id} published Greens dot has all four shares on one denominator`);
    }
    for (const item of currentOwned) {
      const start = modernStart(item);
      ok(item.own2?.months.length > 1 && item.own2.months.every(m => m[0] < start.ym) && item.own2.dots.every(d => d[0] < start.split && d[2] > "2025-05-03"),
        `issues: ${item.id} carries this term's Labor v Coalition months from before every party was offered`);
    }
    const cost = currentOwned.find(i => i.id === "col");
    ok(cost && cost.own4.tests.some(([a, b]) => [a, b].includes("grn") && [a, b].includes("lnp")), "issues: cost of living tests the Coalition–Greens gap too");
    ok(issueBuilt.includes("One Nation was not offered before late 2025"), "issues: the source explains why older ownership windows use a different denominator");
    ok(issueBuilt.includes("id=\"issue-data\"") && issueBuilt.includes("data-issueshist"), "issues: current data and the long-history sidecar are wired into the page");
    ok(issueBuilt.includes('<option value="${ALL}">All issues</option>') && /--iss-col:#1d1b33;[^}]*--iss-security:#996df0\}/.test(issueBuilt) && issueBuilt.includes("data-pick="), "issues: the importance chart can show every issue, in its own colours, with names that pick a line out");
    ok(/<h2 id="over-time-heading">(Since the election|No concern has)/.test(issueBuilt), "issues: it opens on every issue's head over this term");
  }
  /* the demographic shifts: exactly the main site's significant changes, drawn from polling day to today */
  {
    const ctx = { window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(A, "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8"), ctx);
    const S = ctx.window.AUSPOL, sets = shiftsData(S);
    const want = Object.entries(S.demoGaps).flatMap(([id, f]) => f.pass.map((r) => `${id}:${r.a}|${r.b}:${r.party}`)).sort();
    const got = sets.flatMap((s) => s.pairs.flatMap((p) => p.lines.map((l) => `${p.id}:${l.party}`))).sort();
    assert.deepEqual(got, want, "shifts: every significant change, and only those"); n++;
    for (const s of sets) for (const p of s.pairs) for (const l of p.lines) {
      const r = S.demoGaps[s.id].pass.find((q) => q.a === p.a && q.b === p.b && q.party === l.party);
      ok(l.points[0][0] === "2025-05" && l.points[0][1] === r.r0 && l.points.at(-1)[1] === r.r1, `shifts: ${p.id} ${l.party} runs from the tested polling-day ratio to today's`);
      ok(l.points.every((q) => q[2] <= q[1] && q[1] <= q[3]), `shifts: ${p.id} ${l.party} sits inside its band`);
    }
    const page = fs.readFileSync(path.join(ROOT, "demographics", "index.html"), "utf8");
    ok(!page.includes('id="demographic-shifts" class="sec shifts"') && !/<th scope="col">Change<\/th>/.test(page), "shifts: a chart, not the old table");
    const first = sets[0].pairs[0], named = { ...first, a: grpName(first.a), b: grpName(first.b) };
    ok(page.includes('id="shifts-svg"') && page.includes(">" + shiftHead(named) + "</h2>"), "shifts: opens on the strongest change, its head uses the shared group names");
    ok(page.includes(grpName(first.a) + " v " + grpName(first.b)), "the shift selector uses the shared group names too");
    const pair = (r0, r1, party = "onp") => ({ a: "Gen Z", b: "Boomers", lines: [{ party, r0, r1 }] });
    eq(shiftHead(pair(0.21, 0.39)), "The One Nation gap between Gen Z and Boomers has narrowed", "shifts: towards 1× narrows");
    eq(shiftHead(pair(1.43, 1.72, "lnp")), "The Coalition gap between Gen Z and Boomers has widened", "shifts: away from 1× widens");
    eq(shiftHead(pair(1.09, 0.92, "lnp")), "Gen Z have lost ground to Boomers in backing the Coalition", "shifts: across 1× says who gained");
    ok(shiftDek(pair(0.21, 0.39), "2025-05-03").startsWith("Gen Z were 0.21× as likely as Boomers to back One Nation at the May 2025 election, and are 0.39× now."), "shifts: the dek quotes both ends");
  }
  /* the AES trends page: ten lead charts under tested headings, then a box that opens any other question */
  {
    const aes = fs.readFileSync(path.join(tmp, "aes-trends", "index.html"), "utf8");
    const P = JSON.parse(aes.match(/<script id="dawn-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    const L = await import("./dawn/aes-lib.mjs"), AD = path.join(HERE, "..", "data", "aes-all"), files = {};
    const get = (v) => files[v] || (files[v] = JSON.parse(fs.readFileSync(path.join(AD, v + ".json"), "utf8")));
    ok(!/\/Users\/|_get/.test(aes) && !/\{\{[A-Za-z]+\}\}/.test(aes), "AES trends: no local path in the page, every placeholder filled");
    const secs = [...aes.matchAll(/<section class="sec" id="([a-z]+)" data-sec="aes"/g)].map((m) => m[1]);
    eq(secs.join(), [...L.LEADS.map((c) => c.id), "explore"].join(), "AES trends: the ten lead charts in order, then the explorer");
    eq(L.LEADS.length, 10, "AES trends: ten lead charts");
    const plain = (s) => s.replace(/<[^>]+>/g, "");
    for (const c of L.LEADS) {
      const m = c.modes[0], h = plain(aes.match(new RegExp(`<h2 id="${c.id}-h">(.*?)</h2>`))[1]);
      eq(h, L.aesHead(c.id, m, c.own, m.lines.findIndex((l) => l.pick), get, P.deff), `AES trends: ${c.id} opens on its own tested heading`);
      /* a question last asked before 2025 says so, whichever way it is headed */
      for (const mode of c.modes) mode.lines.forEach((l, i) => { const last = L.wavesOf(mode, l, get).at(-1); if (l.pick && last < 2025 && mode.qs.length > 1) ok(L.aesHead(c.id, mode, "all", i, get, P.deff, true).includes(" in " + last), `AES trends: ${l.name}'s own heading gives its year, ${last}`); });
      /* each view a reader can reach has a heading, a note of what is counted, and names for every answer */
      for (const mode of c.modes) {
        for (const q of mode.qs) { const D = get(q.v); ok(q.names.length === q.base.length && q.abbr.length === q.base.length && q.base.every((k) => D.codes.includes(k)), `AES trends: ${q.v} names each answer it stacks`); }
        for (const cut of L.CUTS) mode.lines.forEach((l, i) => { if (!l.pick) return;
          const t = L.aesHead(c.id, mode, cut.id, i, get, P.deff); ok(t && !/undefined|NaN|null/.test(t + L.aesDek(c.id, mode, cut.id, i, false, get, P.deff)), `AES trends: ${c.id} by ${cut.id}: ${t}`); });
      }
    }
    const qs = P.topics.flatMap((t) => t.qs), vs = qs.map((q) => q[0]);
    ok(P.n === qs.length && P.n > 300 && new Set(vs).size === vs.length && new Set(qs.map((q) => q[1])).size === qs.length, "AES trends: every question once, each under a title of its own");
    ok(!vs.includes("vthor") && !vs.includes("age") && vs.includes("vtcrdhor") && vs.includes(P.opens), "AES trends: the vote and group variables other pages chart are out, the rest are in");
    ok(!vs.some((v) => secs.includes(v)), "AES trends: a link to #variable can't be mistaken for a section");
    for (const v of vs) { const m = L.aesMode(v, get(v)); ok(m && m.lines.every((l) => l.name && !/undefined|…/.test(l.name + (l.abbr || ""))), `AES trends: ${v}'s answers are named in full`); }
    for (const c of L.LEADS) for (const m of c.modes) for (const q of m.qs) ok(vs.includes(q.v), `AES trends: ${q.v} can be searched for too`);
    const st = aes.match(/<div class="st">(.*?)<\/div>/s)[1], links = [...st.matchAll(/<a href="#([a-z]+)">/g)].map((m) => m[1]);
    ok(links.length === 6 && links.every((id) => secs.includes(id)), "AES trends: six figures on the opening screen, each opening its chart");
    ok(!plain(aes.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "")).includes("How to Vote card"), "AES trends: the codebook's vote-card capitals are absent from the copy");
  }
  /* what the figures become: shares, intervals, the elections that can be compared, the claims */
  {
    const L = await import("./dawn/aes-lib.mjs");
    const Q = (waves, names = ["Strongly agree", "Agree", "Neither agree nor disagree", "Disagree", "Strongly disagree"]) => ({ label: "Q", kind: "cat", codes: names.map((n, i) => i + 1), names, waves });
    const all = (n, d) => ({ all: { n, d } });
    const D = Q({ 1990: all(1000, [20, 20, 0, 30, 30]), 1993: all(1000, [20, 30, 20, 20, 10]), 1996: all(1000, [30, 30, 20, 10, 10]) }), m = L.aesMode("x", D), get = () => D;
    eq(L.wavesOf(m, m.lines[0], get).join(), "1993,1996", "AES lines: an election that offered no middle answer is left out");
    const s = L.lineAt(m, m.lines[0], 1996, "all", get, {});
    ok(Math.abs(s.y - 60) < 1e-9 && s.lo > 56.8 && s.lo < 57 && s.hi > 62.9 && s.hi < 63.1, "AES lines: a share with its 95% interval");
    const w = L.lineAt(m, m.lines[0], 1996, "all", get, { 1996: { all: 2 } });
    ok(w.hi - w.lo > (s.hi - s.lo) * 1.39, "AES lines: unequal weights widen the interval");
    eq(L.aesFinding(m, "all", 0, get, {}), "“Agree”: 50% in 1993, 60% in 1996.", "AES finding: a significant change is just its two ends");
    const B = Q({ 1993: all(300, [20, 20, 20, 20, 20]), 1996: { ...all(1800, [25, 25, 20, 15, 15]), "gender:Men": { n: 900, d: [20, 20, 20, 20, 20] }, "gender:Women": { n: 900, d: [30, 30, 20, 10, 10] } } }), bm = L.aesMode("x", B);
    eq(L.aesFinding(bm, "gender", 0, () => B, {}), "“Agree” in 1996: women 60%, men 40%.", "AES finding: the group with most, then the group with least");
    const F = Q({ 1993: all(300, [25, 25, 20, 20, 10]), 1996: all(300, [26, 26, 20, 18, 10]) }), fm = L.aesMode("x", F);
    ok(L.aesFinding(fm, "all", 0, () => F, {}).endsWith(", not a significant change."), "AES finding: one that isn't says so");
    const T = Q({ 2010: all(800, [0, 100]), 2016: all(800, [60, 40]), 2019: all(800, [70, 30]) }, ["Not selected", "Selected"]); T.codes = [0, 1];
    const tm = L.aesMode("x", T); eq(tm.lines.map((l) => l.name).join() + L.wavesOf(tm, tm.lines[0], () => T).join(), "Yes2016,2019", "AES lines: a year that recorded only those who ticked is left out, and the No is not drawn");
    ok(Math.abs(L.aesCrit(1) - 1.96) < 0.001 && Math.abs(L.aesCrit(6) - 2.638) < 0.001, "AES tests: the bar for one comparison, and for the widest of six");
    eq(L.aesHeadHtml("a how-to-vote card <b"), 'a <span style="white-space:nowrap">how-to-vote</span> card &lt;b', "AES headings: how-to-vote stays on one line");
  }
  const titles = {
    "": "auspol tracker – Australian federal election polling",
    polls: "auspol tracker – polls", next: "auspol tracker – next polls", "leadership-ratings": "auspol tracker – Leadership ratings",
    mood: "auspol tracker – Mood", "public-opinion": "auspol tracker – Public opinion", issues: "auspol tracker – Issues",
    demographics: "auspol tracker – Demographics", "past-cycles": "auspol tracker – Past cycles", "poll-disagreement": "auspol tracker – Poll disagreement",
    "polls-vs-results": "auspol tracker – Polls vs results", decidedness: "auspol tracker – Decidedness", "electoral-map": "auspol tracker – Electoral map",
    contact: "auspol tracker – contact", downloads: "auspol tracker – downloads", "aes-trends": "auspol tracker – AES trends",
    "vote-switching": "auspol tracker – Vote switching", "preference-flows": "auspol tracker – Preference flows",
    economy: "auspol tracker – Economy", changelog: "auspol tracker – Changelog",
  };
  for (const dir of ["", "polls", "next", "leadership-ratings", "mood", "public-opinion", "issues", "demographics", "past-cycles", "poll-disagreement", "polls-vs-results", "decidedness", "electoral-map", "contact", "downloads", "aes-trends", "vote-switching", "preference-flows", "economy", "changelog"]) {
    const page = fs.readFileSync(path.join(path.dirname(r.file), dir, "index.html"), "utf8");
    const title = page.match(/<title>([^<]*)<\/title>/)[1];
    eq(title, titles[dir], `${dir || "votes"}: the brand leads the document title`);
    eq(page.match(/<meta property="og:title" content="([^"]*)">/)[1], title, `${dir || "votes"}: the Open Graph title matches the document title`);
    eq((page.match(/function menuPageShortcuts\(menu\)/g) || []).length, 1, `menu shortcuts embedded exactly once in ${dir || "votes"}`);
    /* two menus once linked a feedback page that was never built: every menu lists the contact page, and
       every menu link lands on a page this build wrote */
    const menu = (page.match(/<div class="menu" id="menu"[\s\S]*?<\/ul>/) || [""])[0];
    ok(/>contact<\/a>/.test(menu) && !/>feedback<\/a>/.test(menu), `the ${dir || "votes"} menu lists contact`);
    ok(/>downloads<\/a>/.test(menu), `the ${dir || "votes"} menu lists downloads`);
    ok(/>AES trends<\/a>/.test(menu), `the ${dir || "votes"} menu lists AES trends`);
    ok(/white-space:nowrap;min-width:max-content/.test(fs.readFileSync(path.join(tmp, dir, "index.html"), "utf8")), `the ${dir || "votes"} menu keeps each title on one line`);
    for (const [, href] of menu.matchAll(/href="([^"#]+)/g))
      ok(fs.existsSync(path.join(path.dirname(r.file), dir, href, "index.html")), `the ${dir || "votes"} menu's link ${href} is a page`);
  }
  /* respondents' own preferences: the run since 1993, the final polls and One Nation, on the flows page */
  for (const [dir, id] of [["preference-flows", "finals"], ["preference-flows", "onflow"], ["preference-flows", "flows"]]) {
    const page = fs.readFileSync(path.join(path.dirname(r.file), dir, "index.html"), "utf8");
    ok(new RegExp(`<section class="sec" id="${id}"[\\s\\S]*?<h2 id="${id}-h">[^<{]+</h2>`).test(page) && page.includes(`id="${id}-svg"`), `${dir}: the respondent preferences panel, with its headline`);
    for (const [, js] of page.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(js);
    n++;
  }
  /* the contact page sends to the same inbox as the site's own, as one sunrise panel with the form on its sky */
  {
    const page = fs.readFileSync(r.contact, "utf8");
    const inbox = /https:\/\/formspree\.io\/f\/\w+/;
    eq(page.match(inbox)[0], "https://formspree.io/f/myzkjdnp", "contact: the site's own inbox");
    ok(indexed(page), "contact: indexed under its own address");
    ok(!page.includes(":root{scroll-snap-type:none;") && !page.includes('class="fbk"') && /<section class="hero" id="top"[^>]*>\s*<i class="snap"/.test(page) && /<div class="now" id="now">[\s\S]*<form class="fb"[\s\S]*<\/form>[\s\S]*<\/section>/.test(page),
      "contact: one sunrise panel, the form inside it");
    ok(page.includes("get('msg')") && ['name="message"', 'name="email"', 'name="_gotcha"'].every((s) => page.includes(s)) && !page.includes('name="kind"'), "contact: one message box, no topic chooser, and ?msg= fills the box");
    ok(!page.includes("Nothing is published") && !page.includes("checked against the pollster"), "contact: no notes under the form");
    const downloads = fs.readFileSync(path.join(path.dirname(r.contact), "..", "downloads", "index.html"), "utf8");
    ok(!downloads.includes('class="fbk"') && (downloads.match(/<section /g) || []).length === 1 && /<section class="hero" id="top"[^>]*>\s*<i class="snap"/.test(downloads), "downloads: one sunrise panel, as contact is");
    for (const [name, html] of [["contact", page], ["downloads", downloads], ["404", fs.readFileSync(path.join(path.dirname(r.contact), "..", "404.html"), "utf8")]])
      ok(/<div class="sky" id="sky"[^>]*>\s*<i class="edge"><\/i><div class="backing" aria-hidden="true"><\/div>/.test(html) && html.includes('<i class="haze"></i>')
        && /\.edge\{position:fixed;top:0;[^}]*background-clip:content-box\}/.test(html) && html.includes("tintTo=(top)=>{") && !html.includes("BOUNCE") && !html.includes("overscroll-behavior-y"),
        `${name}: body takes the sky's foot colour for Safari's bounce, and a top-edge strip holds the status bar's`);
    const stub = fs.readFileSync(path.join(path.dirname(r.contact), "..", "feedback", "index.html"), "utf8");
    ok(stub.includes('location.replace("/contact/" + location.search + location.hash)') && stub.includes('url=/contact/') && stub.includes('name="robots" content="noindex"'), "contact: the old /feedback/ address sends readers on, ?msg= and all");
  }
  ok(/\.menu-shortcut-hint\{display:none/.test(html) && /@media\(min-width:960px\)\{\.menu-shortcut-hint\{display:block\}\}/.test(html), "the shortcut hint appears only on big screens");
  ok(/if\(i0===0&&iS<=1\)\{const c=NATIONAL_EST\[k\]\[0\]\.m;pts\.push\(\{x:ELX,y:c\}\)/.test(html) && /const open=\(c,a,band\)=>c==='lnp'&&cnt0!=null/.test(html), "this term's primary and Labor v Coalition lines open on the independent national 2025 count, even with a hero subgroup selected");
  ok(/<clipPath id="\$\{cid\}"><rect x="\$\{ML\}" y="\$\{MT-8\}" width="\$\{PW\}"/.test(html), "lines and bands clip at the plot's edges");
  ok(!html.includes("cursor:crosshair"), "chart hover has no crosshair cursor");
  ok(html.includes('svg .vv{font-family:var(--sans);font-style:normal;fill:var(--mute)}'), "the chart's v separators use upright Commissioner");
  ok(!html.includes("data-duel") && !html.includes("tpp-rival-toggle") && !html.includes('id="rival-toggle"') && (html.match(/class="rival-toggle"/g) || []).length === 1, "the 2PP heading carries no contest pill: the phone Sankey margin keeps the only opponent switch");
  ok(html.includes("pickend") && html.includes('class="endpill"') && /mk=\(c,y\)=>\(\{[^}]*key:c,pressed:c===mc,pill:true/.test(html.replace(/\s+/g, " ")) && html.includes("pick:k=>{if(k!=='lnp'&&k!=='on')return;if(k!==RIV)setRiv(k);"), "the 2PP chart's two end tags are the contest switch, and picking one runs the shared setRiv");
  ok(html.includes("name:'Bowe'") && html.includes(">Bowe ${last(EXT.bt)}") && !html.includes("name:'BludgerTrack'"), "the BludgerTrack comparison is labelled Bowe in the chart and its key, keeping its feed link");
  ok(html.includes("const solo=curOnly&&(CMP_PUB||CMP_EXT)") && html.includes("S.ends=[mk(mc,mv),...(solo?[]:[mk(oc,ov)])]") && html.includes("if(!solo)S.lines.push({color:RCOL[curOnly?OTH:'on']") && html.includes("((CMP_PUB||CMP_EXT)?', tap the tag to switch':', tap the other tag to switch')") && html.includes("else if((CMP_PUB||CMP_EXT)&&tppTags())setRiv(RIV==='lnp'?'on':'lnp')"), "published and outside comparisons leave the chart to the selected contest: its end tag alone, no other line, whose ⇄ switches contest, and no mention of the hidden one (drawn in test-tpp-solo-compare-browser)");
  ok(html.includes("--kbsh:#b27a12") && (html.match(/--kbsh:#e6b44a/g) || []).length === 2 && html.includes("color:'var(--kbsh)',pts:EXT.kbsh") && html.includes('style="--c:var(--kbsh)"'), "Bonham's One Nation shadow and its key use the gold token in both themes, not the Coalition's purple");
  ok(!html.includes(".hd-sw") && !html.includes('id="flow-ctl"'), "the old title-box pill and its now-empty header-control box are gone");
  ok(/#flow-margin-head \.rival-toggle\{display:inline;[^}]*padding:0;border:0;border-radius:0;background:none;[^}]*font:inherit/.test(html) && !html.includes(".rival-toggle::before"), "the phone opponent control inherits the summary font as inline text, without the old pill or party dot");
  const polls = fs.readFileSync(path.join(path.dirname(r.file), "polls/index.html"), "utf8");
  ok(/<label class="pick"><span class="pl">Take&nbsp;<\/span><select id="house">/.test(polls) && /\.pick\{position:relative/.test(polls), "the polls page's pollster menu uses Take");
  ok(polls.includes('<option value="">all pollsters</option>') && !/Every pollster|\(\$\{n\}\)/.test(polls), "the polls page's pollster menu carries no counts");
  ok(html.includes('Math.round(fB*.4)'), "the Sankey separator uses the smaller size");
  ok(!html.includes("placeRival") && html.includes("S.endGap=narrow?24:46"), "the end tags keep their own gap, and nothing moves a pill about the page");
  ok(html.includes('#tpp:has(#cmp-pub[aria-checked="true"]):has(#cmp-ext[aria-checked="true"])') && html.includes("var(--ext) + 57px") && !html.includes(".tpp .keys{min-height:84px"), "comparison rows expand their panel instead of shrinking the originally taller plot");
  ok(html.includes("svg.onclick=e=>") && html.includes("if(i===chosen)clear()") && html.includes("if(!svg.contains(e.target))clear()"), "repeat and outside clicks clear a selected ribbon");
  ok(html.includes("const MT=TIPH+EVH+GVH+(evs.length&&!narrow?8:0)") && html.includes("const GVH=S.evRich&&"), "eight extra pixels after desktop event labels, and only there");
  const scale = html.match(/S\.y0=0;S\.y1=([^;]+);/);
  ok(!!scale, "the primaries chart's y-axis rule is in the page");
  const primaryYMax = new Function("ys", `return ${scale[1]}`);
  eq(primaryYMax([59.76]), 60, "July 1975's measured peak leaves the All-view axis at 60, not 70");
  eq(primaryYMax([59.32]), 60, "the inferred support peak uses the same axis");
  eq(primaryYMax([60.01]), 70, "a reading actually above 60 still reaches the next rung");
  ok(html.includes('<div class="pv-h"><button type="button" class="wsw" id="whisk-sw"') && html.includes('<span id="wsw-t">Change this term</span>') && html.indexOf('id="whisk-sw"') < html.indexOf('id="pv"') && html.indexOf('id="pv"') < html.indexOf('<div class="pv-f"><button type="button" class="rp rp-l" id="replay"') && !html.includes('id="seg-ci"') && !html.includes('id="pv-whisker-mode"'), "the whiskers' reading is a right-aligned header switch over the change column, with replay under the primaries");
  ok(html.includes("wswT.textContent=ciMode?'95% credible interval':'C'+change.slice(1)") && html.includes(".wsw{display:inline-flex;align-items:center;gap:5px;min-height:28px;padding:0;border:0;background:none;color:rgb(238 238 255/.72);font:500 13.5px/1.35 var(--sans)"), "the switch reads the column it heads and is set like the Among filter");
  ok(html.includes(".pb s::before,.pb s::after,.pb s>b{content:\"\";position:absolute;top:-5.25px;width:1.5px;height:12px;") && html.includes(".pb s.up::before,.pb s.dn::after,.pb s.ci>b{transform:scaleY(1)}") && html.includes("<s><b></b></s>"), "intervals carry caps at both ends and a central mean marker, all parts of one persistent shape");
  ok(html.includes(".pb s.ci::before,.pb s.ci::after{transform:scaleY(.6667)}"), "interval end caps stay shorter (8px) than the central marker (12px)");
  ok(/\.pb s::before,\.pb s::after,\.pb s>b\{[^}]*transform:scaleY\(0\);transition:transform \.35s var\(--e\),left \.35s var\(--e\)\}/.test(html) && html.includes("--e:cubic-bezier(.22,1,.36,1)"), "switching readings morphs the whisker's parts rather than swapping them");
  ok(html.includes(".pv.live .pb s::before,.pv.live .pb s::after,.pv.live .pb s>b{transition:none}") && html.includes("@media (prefers-reduced-motion:reduce){.pb s,.pb s::before,.pb s::after,.pb s>b{transition:none}}"), "the replay and reduced motion skip the morph");
  ok(html.includes("else{rpPaused=!rpPaused;rpState(rpPaused?'pause':'play')}") && html.match(/rpRaf=requestAnimationFrame\(tick\)/g)?.length === 2 && html.includes(".rp[data-st=idle] .i1,.rp[data-st=play] .i2,.rp[data-st=pause] .i3{display:block}") && html.includes(".rp::before{content:\"\";position:absolute;inset:-13px}") && html.includes("touch-action:manipulation"), "one animation loop runs the hero: the replay pauses on the tap, resumes from there, swaps its icon at once and keeps a 44px tap target");
  ok(html.includes('<span class="rp-t" id="rp-t">Replay this term</span></button>') && html.includes("$('#rp-t').textContent=st==='play'?'Pause the replay':st==='pause'?'Resume the replay':'Replay this term'"), "the primaries' replay says what a tap does, as the Issues and demographics replays do");
  ok(html.includes("[['W',curW],['Lo',curLo],['Hi',curHi],['Half',curHalf]]") && html.includes("({W:TEN,Lo:LOW,Hi:HIGH,Half:HALF,Th:THEN,"), "the interval bounds and half-widths travel with the replay");
  const drawWhisk = (ciMode, snap = false, half = 12.8) => {
    const style = () => ({ values: {}, setProperty(k, v) { this.values[k] = v; } });
    const row = style(), mark = style(), sb = { alp: { className: "", style: mark } }, ds = { alp: {} }, dv = { alp: {} }, fn = html.match(/function renderW\(snap=false\)\{[\s\S]*?\n\}/)[0];
    let delta = 0, plusMinus = false;
    const odoSet = (el, w, pm) => { if (el === dv.alp) { delta = w; plusMinus = pm; } };
    vm.runInNewContext(fn + ";renderW(" + snap + ")", { PK: ["alp"], curW: { alp: 264.8 }, curLo: { alp: 251.9 }, curHi: { alp: 277.5 }, curHalf: { alp: half }, ciMode, heroSince: "", THEN: { alp: 340 }, curTh: { alp: 340 }, RV: { alp: {} }, DV: dv, DS: ds, SB: sb, rowOf: { alp: { style: row } }, odoSet, sgn: (v) => v.toFixed(1), f1: (v) => v.toFixed(1), pc: (v) => v });
    return { left: +row.values["--l"].toFixed(2), width: +row.values["--d"].toFixed(2), middle: parseFloat(mark.values["--m"]), klass: sb.alp.className, delta: +delta.toFixed(2), plusMinus, sr: ds.alp.textContent };
  };
  const electionWhisk = drawWhisk(false), intervalWhisk = drawWhisk(true), settledWhisk = drawWhisk(true, true, 6.5);
  eq(electionWhisk.left, 26.48, "the default starts at the estimate against the 2025 result");
  eq(electionWhisk.width, 7.52, "the default spans from the estimate to the 2025 result");
  eq(electionWhisk.klass, "dn", "the default marker points down from a lower estimate");
  eq(electionWhisk.delta, -75.2, "the default figure stays a change on 2025");
  eq(electionWhisk.plusMinus, false, "the default figure is signed, not an interval");
  eq(intervalWhisk.left, 25.19, "interval mode starts at the lower bound");
  eq(intervalWhisk.width, 2.56, "interval mode spans low to high");
  eq(intervalWhisk.middle, 50.39, "the mean marker sits within the interval");
  eq(intervalWhisk.klass, "ci", "the interval marker takes the mean-position style");
  eq(intervalWhisk.delta, 12.8, "the interval figure is half the low-to-high span");
  eq(intervalWhisk.plusMinus, true, "the interval figure uses the plus-minus sign");
  eq(intervalWhisk.sr, "±1.3 percentage points, 95% credible interval", "the interval figure is named for screen readers");
  eq(settledWhisk.delta, 7, "a settled half-width snaps to a whole tenth");
  eq(settledWhisk.sr, "±0.7 percentage points, 95% credible interval", "the settled figure names the snapped tenth");
  const C = copyFor(D0);
  eq((html.match(/S\.govShade=1/g) || []).length, 2, "the primary and 2PP scenes both retain government shading under long-window events");
  for (const k of ["votesHead", "votesDek", "tppHead", "tppDek", "flowsHead"]) ok(html.includes(C[k].replace(/&/g, "&amp;")), k + " in the page");
  ok(html.includes(".tpp .hd>.dek{text-wrap:wrap}"), "the 2PP measure may end a line after either hyphen");
  ok(html.replace(/<[^>]+>/g, "").includes("% of the vote received by Labor versus the Coalition after preferences are distributed under preference-flow assumptions"), "the two-party explanatory dek names its rival and preference-flow assumptions");
  ok(html.includes(".flow-match h3{margin:0 0 10px;font:500 19.5px var(--sans);color:var(--mute)}") && html.includes(".flow-phone-title{margin:0 0 10px;font:500 19.5px var(--sans)}"), "the Sankey margin heading is 1.5× its former 13px size on both layouts");
  ok(html.includes(".votes .ctl{display:flex;align-items:center;flex-wrap:wrap;gap:8px 18px}") && html.includes(".votes .ctl .opts{margin-top:0;flex-shrink:0}"), "the time window and chart filters share a wrapping row");
  ok(/<div class="pick"><span class="pl">Taking&nbsp;<\/span><button[^>]+id="pv-btn"[^>]*><b id="pv-name">all pollsters<\/b><\/button>/.test(html), "Taking is a separate prefix, not text inside the pollster button");
  ok(!/\.votes \.pick \.pl[^{]*\{[^}]*display:none/.test(html), "the filters' lead words stay visible on small screens");
  ok(!html.includes('content:" pollsters"'), "a multiple-pollster selection ends at the pollsters' names");
  const primaryHtml = html.slice(html.indexOf('<section class="sec" id="votes"'), html.indexOf('<section class="sec" id="flows"'));
  ok(primaryHtml.indexOf("data-measured") > primaryHtml.indexOf('id="votes-fig"'), "the primary inference toggle sits beneath its chart");
  ok(html.includes('.now-title-row{display:flex;align-items:baseline;flex-wrap:nowrap;gap:12px}'), "the Primaries heading and hero subpopulation label share a text baseline");
  ok(html.includes('label:"all pollsters"'), "the first pollster menu option uses lowercase all pollsters");
  ok(html.includes('<option value="">all voters</option>') && !html.includes('<option value="">All voters</option>'), "the all-voters option is sentence case");
  ok(html.includes('<option value="${esc(g)}"${sh?` data-short="${esc(sh)}"`:\'\'}>${esc(grpName(g))}</option>'), "menu labels are formatted separately from canonical option values");
  {
    const words = vm.runInNewContext(html.slice(html.indexOf("const dawnOptionLabel="), html.indexOf("const grpHeroSel=")) + ";({grpName,GRP_WORDS,GRP_HEADS})", { esc: (s) => s });
    eq(["Gen Z", "55+", "Own outright", "Inner metro", "Full time", "Year 12 or less", "Vic", "English only", "Lower earners (bottom 50%)", "Higher earners (top 15%)", "Men"].map(words.grpName).join("|"),
      "Gen Zers|over-55s|outright homeowners|inner-metro voters|full-time workers|voters educated to Year 12 or below|Victorians|voters who speak only English at home|lower-income earners (bottom 50%)|higher-income earners (top 15%)|men",
      "subpopulation menus use the owner's names, read after Among");
    ok(Object.values(words.GRP_WORDS).every(([name, short]) => !short || short.split("|").every((f, i, all) => f.length < name.length && (!i || f.length < all[i - 1].length))), "every short form is shorter than its name, and each fallback shorter again");
    eq(words.GRP_WORDS["English only"][1] + " / " + words.GRP_WORDS["Other language"][1], "English-only speakers|English only / other-language speakers|other language", "the language groups' short names are people, falling back to the old labels");
    eq(words.GRP_HEADS["Seat type"] + "|" + words.GRP_HEADS["Work status"], "Rurality|Employment", "the menus' categories are the owner's");
  }
  ok(html.includes(".hero-voters .fd-pop,.votes .fd-pop{width:max-content;max-width:min(13.75rem,100vw - 32px);gap:4px}") && html.includes("text-wrap:balance;white-space:normal}"), "long subpopulation names wrap in an evenly balanced second line, not a wider menu");
  ok(html.includes('for (const form of short.split("|"))'), "a closed menu tries each short form in turn");
  ok(html.includes(".now-title-row .hero-voters .fd-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.35}") && html.includes(".fd-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.35}"), "a closed menu's clipped title is tall enough for descenders");
  ok(html.includes('<optgroup label="Overall"><option value="">all voters</option></optgroup>'), "all voters sits under Overall");
  ok(html.includes('summaryShort:()=>') && html.includes('short = (cfg.summaryShort ? cfg.summaryShort(shown) : o.short) || "";'), "a closed menu that overflows its line shows the short form");
  ok(html.includes('<span data-party="alp" style="color:var(--alp)">Labor</span>') && html.includes('against ${RIV===\'lnp\'?\'the \':\'\'}<button type="button" class="rival-toggle"') && html.includes('data-rival-name>${FNAME[RIV]}</span> <span aria-hidden="true">⇄</span></button>'), "the Sankey margin preserves 'the Coalition' and puts the rival name and switch glyph on its inline button");
  ok(html.includes('role="switch" aria-checked="${RIV===\'on\'}" aria-label="Switch to ${RIV===\'lnp\'?\'One Nation\':\'Coalition\'}" data-r="${RIV}"'), "the inline opponent button carries the current checked state and the other rival in its accessible label");
  ok(html.includes("document.addEventListener('click',e=>{const toggle=e.target.closest('#flow-margin-head .rival-toggle');if(toggle)setRiv(RIV==='lnp'?'on':'lnp')});") && !html.includes("$$('.rival-toggle').forEach(toggle=>toggle.addEventListener('click'"), "one delegated click handler reaches the dynamically redrawn phone switch through the shared setRiv transition");
  ok(html.includes("const name=toggle.querySelector('[data-rival-name]');if(name)name.textContent=FNAME[r]"), "later opponent updates replace only the stable name span, preserving the switch glyph");
  ok(html.includes("const header=fig.id==='flow-fig'?$('#flow-margin-head'):null"), "the two desktop Sankeys keep their static figure headings, with no duplicate opponent controls");
  ok(html.includes("color:var(--${lead>0?'alp':RIV})") && html.includes("header.style.color='var(--mute)'"), "the signed lead follows the winner, with the other connecting words neutral");
  ok(indexed(html), "the front page: indexed under its own address");
  ok(/const STARS=\[/.test(html), "the sky's stars");
  ok(!/\.hero\{[^}]*cursor:pointer/.test(html), "the non-clickable sun and hero do not show a pointer cursor");
  ok(html.includes("function settleOutcomeLabels(svg, upLimit, dnLimit)") && html.includes("if (!touches(home)) continue;"), "2PP labels keep their normal positions unless a data series touches them");
  ok(!html.includes(".skyset") && !html.includes('role="radiogroup" aria-label="Sky"'), "Sky’s Auto, Sunrise and Sunset controls are absent");
  ok(html.includes("const pickMode=") && html.includes("sky.dataset.mode=mode"), "Sky stays automatic by local time instead of a menu choice");
  ok(/window\.AP\.pmEngine\s*=/.test(html), "the browser copy of the model, for the pollster menu");
  ok(!!r.groups && fs.existsSync(path.join(tmp, r.groups)) && html.includes(`href="${r.groups}"`), "the vote-by-group sidecar beside the page, named by it");
  ok(/^ghist\.[0-9a-f]{8}\.json$/.test(r.ghist) && fs.existsSync(path.join(tmp, r.ghist)) && html.includes(`href="${r.ghist}"`), "the groups' past terms in a sidecar of the page's own");
  ok(!/href="#lead"/.test(html) && /href="polls\/"/.test(html), "one votes link, and the polls page");
  /* the polls page: every poll a dot can open has its row */
  ok(!!r.polls && fs.existsSync(r.polls), "the polls page is built");
  const ph = fs.readFileSync(r.polls, "utf8");
  ok(!/\{\{[A-Za-z]+\}\}/.test(ph), "every polls-page placeholder filled");
  ok(ph.includes("body:is([data-f=issues],[data-f=leaders]) :is(.poll,.ref-row) .f b{color:color-mix(in srgb,var(--c,var(--ink)) 77%,var(--ink))}"), "Issues and Leaders use Primary and 2PP's party-and-ink colour mix");
  ok(ph.includes("<h1>Federal opinion polls</h1>"), "the polls-page heading survives regeneration");
  ok(ph.includes('<p class="dek"><span id="cycle-for">For the</span> <span class="dek-pick" id="cycle-pick"><select id="cycle" aria-label="Election cycle"></select></span>. <span id="poll-action">Click</span> a poll for details.</p>'), "the polls-page dek, with its inline term filter, survives regeneration");
  ok(ph.includes("@media(max-width:40em){.ctl .search{flex:1 0 100%;max-width:none}.ctl .pick .pl{display:none}}"), "phone search is full-width above the compact pollster and date filters");
  const effFor = vm.runInNewContext(ph.slice(ph.indexOf("const effTxt="), ph.indexOf("const tabs=")) + ";effTxt", { hidePreApcEffective, facetSample: (p) => ({ sample: p.n, sampleEff: p.se }), effN: (v) => Math.round(v).toLocaleString("en-AU") });
  eq(effFor({ se: null, eb: "TBC" }), "eff. TBC", "the row marks a pending effective sample TBC");
  eq(effFor({ se: null, eb: "missing" }), "eff. missing", "a sample beyond pending grace reads missing");
  eq(effFor({ se: null, eb: null }), "eff. unreported", "a house that files none reads unreported");
  eq(effFor({ se: 802, eb: "missing" }), "eff. 802", "a house-filed effective sample takes precedence");
  eq(effFor({ h: "Essential", d: "2021-05-10", se: 1000 }), "", "a pre-code wave hides effective-sample text, even if a value is stored");
  eq(effFor({ h: "Essential", d: "2021-05-23", se: 1006 }), "eff. 1,006", "the Essential pre-code exception stays visible");
  ok(ph.includes('<div class="measure-line"><h2 id="measure-plain" hidden></h2><h2 class="fopt" data-for="primary"><button type="button" class="vote-flip" id="vote-mode"'), "the primary measure heading carries the voting-mode toggle");
  ok(ph.includes('<h2 class="fopt" data-for="confidence"><button type="button" class="vote-flip" id="conf-pick"'), "the confidence measure heading carries the same toggle form");
  const filterMarkup = ph.slice(ph.indexOf('<div class="ctl">'), ph.indexOf('<div class="measure-line">'));
  ok(!filterMarkup.includes('id="vote-mode"'), "the filters do not duplicate the primary heading's toggle");
  ok(!filterMarkup.includes('id="conf-pick"'), "the filters do not duplicate the confidence heading's toggle");
  const pollScript = ph.match(/<script>([\s\S]*?)<\/script>/);
  ok(!!pollScript, "the ledger's whole client is present");
  new vm.Script(pollScript[1]);
  ok(ph.includes("primary:'Voting intention (%)'") && ph.includes("const measure=showingConsideration?'Voting consideration (%)':F==='demographics'?'Demographic gaps':F==='issues'?issueTitle:facetTitle[F]"), "the primary facet names voting intention and voting consideration beside the independent issue measures");
  ok(ph.includes("$('#method-key').innerHTML=showingConsideration?'Share of voters who say that they <em>would consider</em> supporting each party':F==='primary'?'Share of lower-house first preferences were an election held now'+(electionRef()?openingRef()?', and the previous and eventual election results':', and the eventual election result':openingRef()?', and the previous election result':''):"), "the primary subtitles distinguish first preferences with an italic would-consider phrase; a term adds the election results at its ends (owner, 20 Dec 2026 and 1 Jan 2027)");
  const undecidedFor = vm.runInNewContext(ph.slice(ph.indexOf("function undecidedShare(p){"), ph.indexOf("function resultCells(p")) + ";undecided", { num: String });
  eq(undecidedFor({ h: "Resolve", b: "F", u: { v: 0, label: "not allowed" } }), "0%, forced choice", "Resolve shows its forced-choice zero");
  eq(undecidedFor({ h: "Resolve (pooled)", b: "F", u: { v: 0, label: "not allowed" } }), "0%, forced choice", "Resolve's quarterly subseries shows its forced-choice zero");
  eq(undecidedFor({ h: "Another house", b: "F", u: { v: 0, label: "not allowed" } }), "Forced choice", "the Resolve wording change does not leak to other houses");
  eq(undecidedFor({ h: "AES" }), "Informal- and non-voting share unreported, excluded", "AES reports its unreported informal and non-voting share instead of an undecided treatment");
  eq(undecidedFor({}), "Unreported", "an unreported undecided value is unchanged");
  eq(undecidedFor({ b: "D" }), "Share unreported, excluded", "a decided-only base names the exclusion in the compact cell");
  eq(undecidedFor({ u: { v: null, label: "excluded" } }), "Share unreported, excluded", "a known basis whose share is unreported uses a comma");
  eq(undecidedFor({ u: { v: 5, label: "included" } }), "5%, included", "a known included share takes a comma before its basis");
  eq(undecidedFor({ u: { v: 6.5, label: "excluded" } }), "6.5%, excluded", "a known excluded share takes a comma before its basis");
  const undIntervalFor = vm.runInNewContext(ph.slice(ph.indexOf("function undecidedShare(p){"), ph.indexOf("function resultCells(p")) + ";undecidedWithInterval", { num: String });
  const inferredFixture = { b: "D+L", u: { v: 4.7462260301917585, or: [4, 5], inferred: true, label: "excluded" } };
  eq(undecidedFor(inferredFixture), "4% or 5% (inferred), excluded", "an inferred whole-share range names both possible published figures");
  eq(undIntervalFor(inferredFixture, "3.9–5.7"), "4% or 5% (3.9–5.7%), excluded", "the interval replaces the compact label's inference note, after both possible figures");
  eq(undIntervalFor(inferredFixture, "3.9–5.7", true), "4% or 5% undecided (3.9–5.7%), excluded after leaner", "the phone label takes the same interval form");
  ok(ph.includes("html.replace(' ('+range+'%)',' <em>('+range+'%)</em>')"), "the undecided interval keeps the markup the intervals toggle controls");
  eq(undecidedFor({ u: { label: "TBC" } }), "TBC", "a pending undecided value says TBC");
  const phraseFor = vm.runInNewContext(ph.slice(ph.indexOf("function undecidedShare(p){"), ph.indexOf("function resultCells(p")) + ";undecidedPhrase", { num: String });
  eq(phraseFor({ h: "AES" }), "Informal- and non-voting share unreported, excluded", "AES names the unreported shares excluded from its formal-vote base");
  eq(phraseFor({ u: { v: 6.5, label: "excluded" } }), "6.5% undecided excluded", "phones: an excluded share reads as one phrase");
  eq(phraseFor({ b: "D+L", u: { v: 5, label: "excluded" } }), "5% undecided excluded after leaner", "phones: a leaner question is named");
  eq(phraseFor({ b: "D+L", u: { v: null, label: "excluded" } }), "Undecided excluded after leaner, share unreported", "phones: leaner, size unreported");
  eq(phraseFor({ b: "D", u: { v: 6.5, label: "excluded" } }), "6.5% undecided excluded", "phones: no leaner, no mention");
  eq(phraseFor({ u: { v: 5, label: "included" } }), "5% undecided included (primaries sum to only ~95%)", "phones: an included share reads as one phrase, with what the primaries sum to");
  eq(phraseFor({ u: { v: 16, label: "allocated" } }), "16% undecided allocated to the parties", "phones: a share the pollster shared out before printing says so");
  eq(phraseFor({ b: "D", u: { v: 4, label: "excluded", leaner: true } }), "4% undecided excluded after leaner", "phones: a share read after a leaner question names it, whatever the base letter");
  ok(ph.includes("(from published '+(p.trn||'2PP+')+' of '+num(p.tr[0])+'–'+num(p.tr[1])+', assuming undecided voters split proportionally)"), "ledger: an Essential-style 2PP+ is named beside the rebased 2PP");
  {
    // past terms: Essential's 2PP+ era (mid-2020 on) keeps its undecided in the base,
    // and the history rows rebase its printed pair and name it, as the current term does
    const cs = JSON.parse(fs.readFileSync(path.join(A, "cycle-source.json"), "utf8"));
    const ess = Object.values(cs).flatMap((c) => (c.polls || []).filter((q) => q.firm === "Essential" && q.und != null));
    ok(ess.length > 100 && ess.every((q) => q.undIn === true && q.date >= "2020-06-01"), "past Essential rows with an undecided share are marked as including it, and all date from its 2PP+ era");
    ok(ess.filter((q) => q.tpp_alp + q.tpp_lnp < 99.5).length > 100, "past Essential 2PP+ pairs keep their printed figures in the history source");
    ok(ph.includes("t:plus?(p.tppRb?p.tppRb[0]:Math.round(p.tpp_alp/(p.tpp_alp+p.tpp_lnp)*1000)/10)") && ph.includes("tr:[p.tpp_alp,p.tpp_lnp]") && ph.includes("u:p.undShown||null")
      && ess.every((q) => q.undShown && q.undShown.label === "included" && q.undShown.v === q.und), "history rows rebase an Essential 2PP+, carry the printed pair, and read its undecided as included");
    // Some Ipsos and Dynata rows keep their undecided in; the one Ipsos 2PP printed with
    // the undecided in (2 Apr 2022, 51-42) is rebased like a 2PP+ but not called one
    const ipd = Object.values(cs).flatMap((c) => (c.polls || []).filter((q) => (q.firm === "Ipsos" || q.firm === "Dynata") && q.und != null));
    const ipIncluded = ipd.filter((q) => q.undIn === true);
    ok(ipIncluded.length >= 5 && ipIncluded.every((q) => q.undShown?.label === "included"), "past Ipsos and Dynata rows that included the undecided keep that treatment");
    /* where each past poll's undecided went (gen-data cycUndPlace and the readings joined from
       data/undecided-history.json, 2026-12-21): what the poll detail says, and the votes chart's
       dots, which rescale only a base that kept them in */
    const at = (y, firm, date) => cs[y].polls.find((q) => q.firm === firm && q.date === date);
    const said = (y, firm, date) => { const u = at(y, firm, date)?.undShown; return u ? `${u.v} ${u.label}${u.leaner ? " after leaner" : ""}` : null; };
    const ipFinal = (date) => Object.values(cs).flatMap((c) => c.polls || []).find((q) => q.firm === "Ipsos" && q.date === date);
    const ip22 = ipFinal("2022-05-18");
    eq(ip22.und, 5, "Ipsos final 2022: the report's 5% undecided is not left unreported");
    eq(ip22.undBasis, "decided", "Ipsos final 2022: the published primaries exclude the undecided");
    eq(ip22.sampleBase, "D+L", "Ipsos final 2022: its primary base is decided plus leaners, not R");
    eq(ip22.tppMethod, "2019-election preference flows, with undecided reallocated on recalled 2019 vote", "Ipsos final 2022: the separate 2PP allocation method is recorded");
    for (const date of ["2016-06-29", "2019-05-15", "2022-05-18"]) {
      const u = ipFinal(date)?.undShown;
      eq(u?.label, "excluded", `Ipsos final ${date.slice(0, 4)}: the published primaries exclude the undecided`);
      eq(u?.v, ({ 2016: 8, 2019: 7, 2022: 5 })[date.slice(0, 4)], `Ipsos final ${date.slice(0, 4)}: the reported undecided share reaches the row`);
      ok(/already total 100 without them/.test(ipFinal(date)?.sourceNote || ""), `Ipsos final ${date.slice(0, 4)}: the row's own note says its shares leave the undecided out`);
    }
    for (const [y, firm, date, want, why] of [
      ["1943", "Morgan", "1946-05-15", "15 allocated", "a Gallup estimate, whose undecided Gallup shared out before printing"],
      ["1946", "Morgan", "1947-11-15", "8 allocated", "a printed share beside figures other than its raw intentions"],
      ["1949", "Morgan", "1951-03-15", "6 included", "a printed share beside the raw intentions it was printed with"],
      ["1951", "Morgan", "1954-05-23", "5 allocated", "Gallup's forecast, its undecided shared out by recalled vote"],
      ["1987", "Saulwick", "1990-02-07", "3 allocated", "Saulwick's \"3% ... distributed according to intended party support\""],
      ["1987", "AGB McNair", "1990-02-17", "11 included", "an incomplete raw table"],
      ["1987", "Saulwick", "1990-02-26", "6 excluded", "decided shares that already total 100"],
      ["1996", "Morgan", "1998-09-10", "6.5 excluded", "Morgan's telephone poll, as Finding 3125 prints it"],
      ["2007", "ACNielsen", "2008-06-14", "4 allocated", "uncommitted voters redistributed (base R)"],
      ["2010", "Newspoll", "2010-09-12", "4 excluded after leaner", "a reading taken after the leaner question"],
      ["2022", "Resolve Strategic", "2022-12-04", "0 not allowed", "Resolve's forced choice, consistently with the current series"]]) eq(said(y, firm, date), want, `past polls' undecided: ${firm} ${date}, ${why}`);
    const resolves = Object.values(cs).flatMap((c) => (c.polls || []).filter((q) => /^Resolve(?: Strategic)?(?: \(pooled\))?$/.test(q.firm)));
    ok(resolves.length > 0 && resolves.every((q) => q.sampleBase === "F" && q.und == null && q.undShown?.v === 0 && q.undShown.label === "not allowed"), "every historical Resolve row uses the current series' forced-choice treatment");
    ok(Object.values(cs).every((c) => (c.polls || []).every((q) => q.und == null || (q.undShown && q.undShown.v === q.und))), "past polls' undecided: every printed or residual share is shown, at its own size");
    const H = JSON.parse(fs.readFileSync(path.join(A, "dawn-hist.json"), "utf8")).polls, dot = (y, date) => H[y].find((r) => r[0] === date).slice(3, 5);
    eq(dot("1946", "1947-11-15").join(), "46,50", "dots: shares that already total 100 are drawn as printed, not scaled up by the undecided");
    eq(dot("1987", "1990-02-07").join(), "40,37", "dots: shares the pollster allocated are drawn as printed");
    eq(dot("1951", "1954-05-23").join(), "51,48", "dots: a forecast that shared its undecided out is drawn as printed");
    eq(dot("1949", "1951-03-15").join(), "46.8,52.1", "dots: a raw table printed with its undecided is put on a decided basis");
    ok(ipd.some((q) => q.firm === "Ipsos" && q.tpp_alp + q.tpp_lnp < 99.5), "the Ipsos 2PP printed with the undecided in keeps its printed pair");
    // the AFR printed Ipsos's own rebased pair beside the undecided-in one in April and May 2022: shown as printed
    const rb = ipd.filter((q) => q.tppRb);
    ok(rb.length === 2 && rb.every((q) => q.tpp_alp + q.tpp_lnp < 99.5 && q.tppRb[0] + q.tppRb[1] === 100), "the two Ipsos polls printed both ways carry the house's own rebased pair");
    ok(ph.includes("const plus=p.undIn&&") && ph.includes("trn:'2PP (undecided kept in)'"), "history rows rebase any pair printed with the undecided in, naming a non-Essential one plainly");
  }
  eq(phraseFor({ h: "Resolve", b: "F", u: { v: 0, label: "not allowed" } }), "No undecided (choice forced)", "phones: a forced choice");
  eq(phraseFor({}), "Undecided share unreported", "phones: an unreported share");
  eq(phraseFor({ b: "D" }), "Undecided excluded, share unreported", "phones: a decided-only base establishes exclusion without an undecided record");
  eq(phraseFor({ u: { v: null, label: "excluded" } }), "Undecided excluded, share unreported", "phones: excluded, size unreported");
  eq(phraseFor({ u: { label: "TBC" } }), "Undecided TBC", "phones: pending");
  ok(!ph.includes("Undecided · "), "no 'Undecided ·' label is left on the polls page");
  const PL = JSON.parse(ph.match(/<script id="polls-data" type="application\/json">([\s\S]*?)<\/script>/)[1]).polls;
  eq(undecidedFor(PL.find((q) => q.k === "yougov-2026-10-20")), "Share unreported, excluded", "the YouGov row's compact cell names its decided-only basis");
  eq(phraseFor(PL.find((q) => q.k === "yougov-2026-10-20")), "Undecided excluded, share unreported", "a YouGov row whose statement prints no share names its decided-only basis");
  eq(phraseFor(PL.find((q) => q.k === "yougov-2026-12-15")), "9% undecided excluded", "a YouGov row whose statement prints the share shows it, excluded");
  const pooled = PL.filter((q) => q.h === "Newspoll (pooled)"), rawPolls = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "polls.json"), "utf8")).polls;
  ok(pooled.length > 0 && pooled.every((q) => q.u?.inferred && q.u.label === "excluded" && q.u.or?.length === 2), "every Newspoll quarterly has an inferred exclusion and its two whole-share bounds");
  for (const q of pooled) {
    const cons = rawPolls.filter((p) => p.pollster === "Newspoll" && p.date >= q.fieldStart && p.date <= q.d), n = cons.reduce((sum, p) => sum + p.sample, 0), v = cons.reduce((sum, p) => sum + p.sample * p.undecidedLeaner, 0) / n;
    eq(n, q.n, `${q.d}: the quarterly sample is the sum of its component waves`);
    near(q.u.v, v, 1e-8, `${q.d}: the inferred exclusion is sample-weighted from every component wave, to the payload's precision`);
    eq(q.u.or.join(), [Math.round(v - 0.5), Math.round(v + 0.5)].join(), `${q.d}: whole-share bounds include the component figures' rounding`);
    eq(undecidedFor(q), `${q.u.or[0]}% or ${q.u.or[1]}% (inferred), excluded`, `${q.d}: the compact inferred label`);
  }
  const lastPooled = pooled.find((q) => q.d === "2026-12-10"), lastCi = credibleBounds(sharePosterior(lastPooled.u.v, lastPooled.se, 1, 1)).map((v) => Math.round(v * 10) / 10).join("–");
  eq(lastCi, "3.9–5.7", "the latest quarterly's 95% interval uses its inferred point and pooled effective sample");
  eq(undIntervalFor(lastPooled, lastCi), "4% or 5% (3.9–5.7%), excluded", "the latest quarterly's interval-toggle label");
  eq(phraseFor(lastPooled), "4% or 5% undecided (inferred), excluded after leaner", "the latest quarterly's phone label without intervals");
  const resolveRows = PL.filter((q) => /^Resolve(?: \(pooled\))?$/.test(q.h));
  ok(resolveRows.length > 0 && resolveRows.every((q) => q.b === "F" && q.u?.v === 0 && q.u.label === "not allowed" && undecidedFor(q) === "0%, forced choice"), "every current Resolve and Resolve pooled row uses forced choice");
  const keys = new Set(PL.map((q) => q.k));
  eq(keys.size, PL.length, "each poll's address is its own");
  ok(D0.polls.every((q) => keys.has(q.k)), "every chart poll's dot has a row to open");
  ok(PL.every((q, i) => !i || PL[i - 1].d >= q.d), "newest first");
  ok(/href="\.\.\/#votes"/.test(ph), "the polls page leads back to the votes pages");
  /* the pages point inside dawn/ but for the favicon and the face: a site
     asset renamed by a commit made without this page would tear the tree */
  ok(!!r.next && fs.existsSync(r.next), "the next-polls page is built");
  const nh = fs.readFileSync(r.next, "utf8");
  ok(!/\{\{[A-Za-z]+\}\}/.test(nh), "every next-page placeholder filled");
  ok(nh.includes(".dek:empty{display:none}"), "next: an empty summary takes no room");
  ok((nh.match(/<section class="sec" /g) || []).length === 4 && (nh.match(/<i class="snap" /g) || []).length === 4 && nh.includes("scroll-snap-type:y mandatory") && nh.includes(".snap{position:absolute;") && nh.includes("the last panel's pull:"), "next: four panels that snap as the votes page's do (test-snap-panels-browser.mjs looks at them drawn)");
  ok(/window\.AP\.nextPolls\s*=\s*npProject/.test(nh) && /AP\.nextWords\s*=/.test(nh), "the site's projection and its words, inlined");
  const NX = JSON.parse(nh.match(/<script id="next-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  ok(NX.pollCadence.length >= 5 && NX.pollCadence.every((c) => c.tracked !== "confidence"), "every house on a pattern, the confidence gauges left out");
  ok(!!NX.score && NX.score.overall.n > 0, "np-score's record rides along");
  ok(/href="\.\.\/next\/"/.test(ph) && /href="\.\.\/polls\/"/.test(nh) && !/>next polls</.test(html + ph + nh), "the two polls pages link each other through their tabs; no menu lists next polls");
  const outside = [html, ph, nh].flatMap((h) => [...h.matchAll(/(?:href|src)="(\/[^"]*)"/g)].map((m) => m[1]))
    .filter((u) => !["/assets/favicon.svg", "/assets/favicon-192.png", "/favicon.ico", `/assets/fonts/${font}`].includes(u));
  eq(outside.length, 0, "every local reference stays inside the front pages' own files " + outside.join(", "));
  ok(/class="logo"/.test(html) && /class="logo"/.test(ph) && /\.nav:not\(\.over\) \.logo\{/.test(html), "the mark's sun, shown once the hero has gone");
  /* the bar's countdown: one sidecar, on every page with the menu, running the site's own roll
     behind a private window so a page's own window.AP is left alone */
  const pages = [path.join(tmp, "index.html"), ...fs.readdirSync(tmp, { withFileTypes: true })
    .filter((d) => d.isDirectory()).map((d) => path.join(tmp, d.name, "index.html")).filter((f) => fs.existsSync(f) && fs.readFileSync(f, "utf8").includes('id="menu"'))];
  const tickers = pages.map((f) => {
    const m = fs.readFileSync(f, "utf8").match(/<script defer src="([^"]*ticker\.[0-9a-f]{8}\.js)"(?: data-ticker="economy")?><\/script>/);
    return m ? path.resolve(path.dirname(f), m[1]) : "";
  });
  ok(pages.length > 3 && new Set(tickers).size === 1 && fs.existsSync(tickers[0]), "every page loads the one countdown script");
  const tk = fs.readFileSync(tickers[0], "utf8");
  new vm.Script(tk); n++;
  const own = { mine: 1 }, tctx = vm.createContext({ Intl, console, URL, AP: own,
    document: { currentScript: { src: "https://x.test/dawn/t.js", getAttribute: () => null }, querySelector: () => null } });
  tctx.window = tctx;
  vm.runInContext(tk, tctx);
  ok(tctx.AP === own && Object.keys(own).join() === "mine", "the countdown leaves the page's own window.AP alone");
  ok(pages.every((f) => /<style>\n\/\* the next-polls countdown[\s\S]*?<\/style>\n<\/head>/.test(fs.readFileSync(f, "utf8"))) && !tk.includes('createElement("style")') && !tk.includes('el("style")'),
    "the countdown's styles are in each page's head, none added by its script");
  const sunPages = pages.map((f) => fs.readFileSync(f, "utf8")).filter((h) => h.includes('id="tsky"'));
  ok(sunPages.length > 3 && sunPages.every((h) => h.includes(".attop .twin{opacity:0}") && h.includes(".menu-on .twin{opacity:1;background:#0b1433}") && !/\.twin[^{}]*\{visibility:hidden\}|\.tsky\{visibility:hidden\}/.test(h) && h.includes("toggle('attop',scrollY<1)")), "at the top, no copy of the sky behind the bar; the copy goes clear, never hidden");
  eq(pages.filter((f) => fs.readFileSync(f, "utf8").includes('data-ticker="economy"')).map((f) => path.basename(path.dirname(f))).join(), "economy",
    "the economy page alone counts down economic releases");
  /* the bar's words as the script writes them, on a bare stand-in for the page with the clock held
     (`at` is UTC; in the summer used here Sydney is eleven hours ahead) */
  const barAt = (at, kind) => {
    const node = (tag) => ({ tag, className: "", textContent: "", children: [], offsetWidth: 0, clientWidth: 1e6, classList: { add() {}, remove() {}, toggle() {} },
      get lastChild() { return this.children.at(-1) || null; }, appendChild(c) { this.children.push(c); return c; },
      insertBefore(c) { this.children.push(c); }, removeChild(c) { this.children.splice(this.children.indexOf(c), 1); },
      setAttribute() {}, querySelectorAll() { return []; } });
    const nav = node("nav"), links = {};
    nav.querySelector = () => links;
    const ms = Date.parse(at), Clock = class extends Date { constructor(...a) { super(...(a.length ? a : [ms])); } static now() { return ms; } };
    const c = vm.createContext({ Intl, console, URL, Date: Clock, setInterval: () => 0, getComputedStyle: () => ({ columnGap: "0" }),
      document: { currentScript: { src: "https://x.test/dawn/t.js", getAttribute: () => kind }, head: node("head"), createElement: node,
        querySelector: () => nav, addEventListener() {} } });
    c.window = c;
    vm.runInContext(tk, c);
    const box = nav.children[0], words = (e) => e.textContent + e.children.map(words).join("");
    return { label: words(box.children[0]), items: box.children.slice(1).map((it) => it.children.map(words).join(" | ")) };
  };
  const abs = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "abs-releases.json"), "utf8")).publications;
  const first = abs.flatMap((p) => p.releases.map((r) => ({ name: p.name, date: r.date }))).sort((a, b) => (a.date < b.date ? -1 : 1))
    .find((r) => /-(0[123]|1[012])-/.test(r.date));
  const before = barAt(first.date + "T09:30:00+11:00", "economy");
  const after = barAt(first.date + "T12:00:00+11:00", "economy");
  eq(before.label, "Next releases", "the economy bar's label");
  ok(before.items.some((t) => t === first.name + "↗︎ | 2 hours"), `an ABS release counts down to 11.30 on its day: ${before.items.slice(0, 3)}`);
  ok(!after.items.includes(first.name + "↗︎ | 2 hours") && !after.items.some((t) => t.startsWith(first.name + "↗︎ | today")), `and leaves once it is out: ${after.items.slice(0, 3)}`);
  const ns = new Set(before.items.map((t) => t.split("↗︎")[0]));
  ok(ns.size === before.items.length, "one date a series");
  ok(abs.filter((p) => p.releases.some((r) => r.date >= first.date)).every((p) => ns.has(p.name)), "every ABS publication on the bar");
  ok([...ns].some((x) => /confidence|sentiment|business/.test(x)), "with the confidence surveys among them");
  const pollBar = barAt(first.date + "T09:30:00+11:00", null);
  ok(pollBar.label === "Next polls" && !pollBar.items.some((t) => /^ABS |confidence|sentiment/.test(t)), "the other pages still count down polls alone");
  fs.rmSync(tmp, { recursive: true, force: true });
}
/* ---- 4. the next-polls page: the projection and its words on mocked clocks -------- */
{
  const ND = JSON.parse(fs.readFileSync(path.join(A, "dawn-next.json"), "utf8"));
  const ctx = vm.createContext({ Intl, console });
  ctx.window = ctx;
  ctx.AP = { D: { pollCadence: ND.pollCadence, subCadence: ND.subCadence } };
  vm.runInContext(fs.readFileSync(path.join(HERE, "shared", "np-project.js"), "utf8"), ctx, { filename: "np-project.js" });
  vm.runInContext(fs.readFileSync(path.join(HERE, "dawn", "next-copy.js"), "utf8"), ctx, { filename: "next-copy.js" });
  const W = ctx.AP.nextWords, DAY = 86400000;
  const score = readScore(path.join(ROOT, "data", "np-report.md"));
  if (fs.existsSync(path.join(ROOT, "data", "np-report.md"))) {
    ok(!!score, "np-score's report reads: its overall line has the shape the reader expects");
    ok(score.overall.n >= score.overall.h && Object.keys(score.houses).length > 0 && Object.keys(score.ledger).length > 0 && !!score.sinceLabel, "its houses, its ledger and when it began");
  }
  const RULE = {
    today: /^.+ (is|are) due (tonight|this afternoon|this morning|today)$/,
    notout: /^.+ (was due today and isn’t out yet|were due today and aren’t out yet)$/,
    late: /^.+ (is|are) (a day |\w+ days )?late$/,
    next: /^.+ (is|are) due (tomorrow|on (Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day|on \d{1,2} [A-Z][a-z]+)$/,
    window: /^(.+ is expected \d{1,2}[–\d ]*[A-Z][a-z]+.*|.+’s window is open)$/,
    summer: /^Polls return after the summer break$/,
    none: /^No polls are scheduled$/,
  };
  /* sweep eleven weeks at four times of day, the clock as the page reads it (Sydney). Which heads a
     sweep meets turns on the schedule and the day it starts: from 22 Dec 2026 the summer break left no
     "due today" in reach, and the live schedule changes daily. So the reach is pinned: a snapshot of the
     schedule (.build/fixtures/next-polls-2026-12-21.json) swept from 21 Dec 2026, when every head was
     in reach. The live schedule is still swept from today, held to the same rules but not to any reach. */
  const sweep = (D, start) => {
    ctx.AP.D = { pollCadence: D.pollCadence, subCadence: D.subCadence };
    const seen = {};
    for (let d = 0; d < 77; d++) for (const mins of [6 * 60, 12 * 60 + 30, 19 * 60, 22 * 60 + 30]) {
      const proj = ctx.AP.nextPolls({ day: start + d * DAY, mins }, { horizonDays: 49, includeTracked: true });
      const c = W.copy(proj, score);
      assert.ok(RULE[c.kind] && RULE[c.kind].test(c.head), `head off its rule (${c.kind}): ${c.head}`);
      assert.ok(!/next four weeks|own rhythm|slipping a week/.test(c.dek), "the dek omits the removed projection and accuracy summaries: " + c.dek);
      assert.ok(!proj.rows.filter((r) => r.tracked).some((r) => c.lead.includes(r.pollster)), "no direction or issues survey is ever the next poll");
      (seen[c.kind] ||= c.head);
    }
    ctx.AP.D = { pollCadence: ND.pollCadence, subCadence: ND.subCadence };
    return seen;
  };
  const PINNED = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "next-polls-2026-12-21.json"), "utf8"));
  const today = Date.UTC(2026, 11, 21);
  const seen = sweep(PINNED, today);
  n++;
  for (const k of ["today", "next", "summer"]) ok(!!seen[k], `the pinned sweep reaches the ${k} head (${Object.keys(seen).join(", ")})`);
  ok(!!(seen.late || seen.notout), "the pinned sweep reaches a slot passed with no poll on record");
  const live = sweep(ND, Date.UTC(...new Date().toISOString().slice(0, 10).split("-").map((v, i) => +v - (i === 1 ? 1 : 0))));
  ok(Object.keys(live).length > 0, `the live schedule's heads keep to their rules from today (${Object.keys(live).join(", ")})`);
  /* the branches no schedule this year need reach, on hand-built rows */
  const T = today, row = (o) => ({ ahead: 0, loose: false, overdue: false, missed: false, inDays: 0, release: T, spread: 0, winHalf: 0, opensIn: 0, closesIn: 0, cadence: 14, ...o });
  const C = (rows) => W.copy({ rows, t0: T, nowMs: T + 9 * 3600000 }, null);
  eq(C([row({ pollster: "A", releaseFrom: 19 * 60, releaseTo: 20 * 60 }), row({ pollster: "B", releaseFrom: 18 * 60, releaseTo: 18 * 60 })]).head, "A and B are due tonight", "two due tonight");
  eq(C([row({ pollster: "A", releaseFrom: 9 * 60, releaseTo: 10 * 60 }), row({ pollster: "B", releaseFrom: 18 * 60, releaseTo: 18 * 60 })]).head, "A and B are due today", "hours that straddle the day: today");
  eq(C([row({ pollster: "A" })]).head, "A is due today", "an untimed house: today");
  eq(C([row({ pollster: "A", overdue: true, releaseFrom: 480, releaseTo: 480 })]).head, "A was due today and isn’t out yet", "its hour passed");
  eq(C([row({ pollster: "A", inDays: -1, overdue: true, missed: true, release: T - DAY }), row({ pollster: "B", inDays: -2, overdue: true, release: T - 2 * DAY })]).head, "A and B are late", "late by different days");
  eq(C([row({ pollster: "A", inDays: 3, release: T + 3 * DAY })]).head, "A is due on " + W.WDF[new Date(T + 3 * DAY).getUTCDay()], "inside the week: the weekday");
  eq(C([row({ pollster: "A", inDays: 12, release: T + 12 * DAY })]).head, "A is due on " + W.dmf(T + 12 * DAY), "further out: the date");
  eq(C([row({ pollster: "A", loose: true, inDays: 9, release: T + 9 * DAY, spread: 4, opensIn: 5, closesIn: 13 })]).head, "A is expected " + W.spanF(T + 5 * DAY, T + 13 * DAY), "a window ahead");
  eq(C([row({ pollster: "A", loose: true, inDays: 2, release: T + 2 * DAY, spread: 4, opensIn: -2, closesIn: 6 })]).head, "A’s window is open", "a window open");
  eq(C([row({ pollster: "A", loose: true, summer: true, inDays: 40, release: T + 40 * DAY, spread: 11, opensIn: 29, closesIn: 51 })]).head, "Polls return after the summer break", "the summer break");
  eq(C([]).head, "No polls are scheduled", "nothing on the schedule");
  eq(C([row({ pollster: "A", tracked: "direction", inDays: 1, release: T + DAY }), row({ pollster: "B", inDays: 5, release: T + 5 * DAY })]).lead.join(), "B", "a direction survey is no next poll");
  eq(C([row({ pollster: "A" }), row({ pollster: "B" }), row({ pollster: "C" }), row({ pollster: "D" })]).head, "Four polls are due today", "four or more are counted");
  /* each pollster's name goes to where it publishes */
  {
    const own = new Map([...ND.pollCadence, ...ND.subCadence].map((c) => [c.pollster, c.site]));
    const without = [...own.keys()].filter((h) => !/^https:\/\/\S+$/.test(own.get(h) || own.get(h.replace(/\s+\((MRP|pooled)\)$/, "")) || ""));
    eq(without.join(), "", "next: every pollster on the schedule has a publishing page, its own or its parent’s (add its site to pollsterRules)");
    const tpl = fs.readFileSync(path.join(HERE, "dawn", "template-next.html"), "utf8");
    ok(tpl.includes('<h2 id="rh-h">Pollster calendars</h2>'), "next: the calendar section is titled Pollster calendars");
    ok(tpl.includes("<b>${named(r.pollster)}</b>") && tpl.includes("<b>${named(h)}</b>") && tpl.includes("<td>${named(h)}</td>"), "next: the weeks ahead, each pollster’s row and the record all write the name as that link");
    ok(/const named=[^\n]*class="pn" href="\$\{esc\(u\)\}" target="_blank" rel="noopener noreferrer"/.test(tpl), "next: the link opens the publisher in its own tab");
    ok(!/<button[^`]*named\(/.test(tpl) && !tpl.includes("rw>button") && tpl.includes('.rw .tg::after{content:"";position:absolute;inset:0') && /a\.pn\{[^}]*z-index:1/.test(tpl),
      "next: no link sits inside a button: the date’s button covers the row, and the name sits above it");
  }
}
/* the leadership ratings */
{
  const L0 = JSON.parse(fs.readFileSync(path.join(A, "dawn-leaders.json"), "utf8")), copy = () => JSON.parse(JSON.stringify(L0));
  const data = fs.readFileSync(path.join(A, "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8");
  const now = JSON.parse(data.match(/const leaderNow = (.*);\n/)[1]);
  const KEY = { Albanese: "alb_net", Taylor: "taylor_net", Hanson: "hanson_net" }, LW = L0.weeks.length - 1;
  const running = L0.series.filter((x) => !x.to);
  eq(running.length, 3, "three leaders today");
  for (const x of running) {
    eq(r1(x.v[x.v.length - 1]), now[KEY[x.person]].v, `${x.person}'s last week is the site's figure`);
    eq(x.i0 + x.v.length - 1, LW, `${x.person}'s line reaches the last week`);
  }
  for (const x of L0.series) ok(x.v.length === x.lo.length && x.v.length === x.hi.length && x.v.every((v, i) => x.lo[i] <= v && v <= x.hi[i]), `${x.id}: each week inside its interval`);
  eq(L0.rank.length, L0.weeks.length, "a ranking for every week");
  for (const o of ["pm", "opp"]) ok(L0.weeks.every((w, i) => L0.series.filter((x) => x.role === o && i >= x.i0 && i < x.i0 + x.v.length).length <= 1), `one ${o} a week`);
  ok(L0.polls.every((p) => L0.series[p.s] && Number.isFinite(p.net)) && L0.past.every((p) => L0.people[p[2]]), "every dot belongs to a leader");
  ok(L0.history.every((h) => h.m.every((m) => m[0] < 2025.4)), "the past lines stop at the election");
  /* the head: only a change whose interval clears zero, the largest first */
  const flat = copy(); for (const x of flat.series) x.since = { chg: 3, lo: -2, hi: 8 };
  eq(leadersHead(flat).head, "The leaders’ ratings are much where they started", "nothing clears");
  const one = copy(); for (const x of one.series) x.since = { chg: -30, lo: -40, hi: 1 };
  const han = one.series.find((x) => x.person === "Hanson"); han.since = { chg: 12.34, lo: 1, hi: 20 };
  ok(/^Hanson’s net rating has risen 12\.3 points since [A-Z][a-z]+ 20\d\d$/.test(leadersHead(one).head), "a smaller change that clears beats larger ones that don't; a first rating after polling day dates its start");
  const took = copy(); for (const x of took.series) x.since = { chg: 0, lo: -1, hi: 1 }; took.series.find((x) => x.person === "Taylor").since = { chg: -9, lo: -15, hi: -3 };
  eq(leadersHead(took).head, "Taylor’s net rating has fallen 9.0 points since taking the job", "a leader who took over");
  const pm = copy(); for (const x of pm.series) x.since = { chg: 0, lo: -1, hi: 1 }; pm.series.find((x) => x.person === "Albanese").since = { chg: -20, lo: -28, hi: -12 };
  eq(leadersHead(pm).head, "Albanese’s net rating has fallen 20.0 points since the election", "a line from polling day");
  ok(leaderMoves(L0).every((m) => m.person !== "Ley"), "a leader who has gone leads no head");
  /* favourability: the same lines read through the favourability pollsters */
  const KF = { Albanese: "alb_fav", Taylor: "taylor_fav", Hanson: "hanson_fav" };
  for (const x of L0.fav.series.filter((q) => !q.to)) {
    if (now[KF[x.person]]) eq(r1(x.v[x.v.length - 1]), now[KF[x.person]].v, `${x.person}'s favourability today is the site's figure`);
    eq(x.i0 + x.v.length - 1, LW, `${x.person}'s favourability reaches the last week`);
  }
  for (const x of L0.fav.series) ok(x.v.length === x.lo.length && x.v.every((v, i) => x.lo[i] <= v && v <= x.hi[i]), `${x.id}: favourability inside its interval`);
  ok(L0.fav.polls.every((p) => L0.fav.series[p.s] && Number.isFinite(p.net)) && L0.fav.past.every((p) => L0.people[p[2]]), "every favourability dot belongs to a leader");
  const nofav = copy(); for (const x of nofav.fav.series) x.since = { chg: 2, lo: -3, hi: 7 };
  eq(favHead(nofav).head, "The leaders’ favourability is much where it started", "no favourability change clears");
  const fall = copy(); for (const x of fall.fav.series) x.since = { chg: 0, lo: -1, hi: 1 }; fall.fav.series.find((x) => x.person === "Albanese").since = { chg: -12, lo: -18, hi: -6 };
  eq(favHead(fall).head, "Albanese’s net favourability has fallen 12.0 points since the election", "the favourability head");
  eq(leadersDek(L0), "% approving each leader’s job performance less % disapproving, since the May 2025 election", "the owner's wording, job performance");
  eq(favDek(L0), "% having a favourable opinion of each leader less % unfavourable, since the May 2025 election", "the owner's wording, favourability");
  /* a side's view is dated from its first line, not the election, and its title is about that side */
  for (const [head, dek, series, side, words] of [[leadersHead, leadersDek, L0.series, "approval", "% approving each leader’s job performance"], [leadersHead, leadersDek, L0.series, "disapproval", "% disapproving of each leader’s job performance"],
    [favHead, favDek, L0.fav.series, "favourability", "% having a favourable opinion of each leader"], [favHead, favDek, L0.fav.series, "unfavourability", "% having an unfavourable opinion of each leader"]]) {
    const first = Math.min(...series.filter((s) => s.parts?.[side]?.v.length).map((s) => s.parts[side].i0));
    const month = new Date(L0.weeks[first] + "T00:00:00Z").toLocaleDateString("en-AU", { month: "long", year: "numeric", timeZone: "UTC" });
    eq(dek(L0, side), words + ", since " + month, side + "-only wording, from its first week");
    for (const s of series) { const p = s.parts?.[side]; if (!p?.v.length) continue;
      ok(p.since.lo <= p.since.hi && Math.abs(p.since.chg - (r1(p.v[p.v.length - 1]) - r1(p.v[0]))) < 0.051, `${s.person}'s ${side} change is its line's, with an interval`); }
    const h = head(L0, side);
    if (h.lead) ok(h.lead.sig && new RegExp("^" + h.lead.person + "’s " + side + " has (risen|fallen) [0-9.]+ points since [A-Z][a-z]+ 20\\d\\d$").test(h.head), side + " title names the side, its change and its start month: " + h.head);
    else eq(h.head, "The leaders’ " + side + " is much where it started", "no " + side + " change clears");
  }
  {
    const flatSides = copy(); for (const s of [...flatSides.series, ...flatSides.fav.series]) for (const p of Object.values(s.parts || {})) if (p?.since) p.since = { chg: 2, lo: -3, hi: 7 };
    eq(leadersHead(flatSides, "disapproval").head, "The leaders’ disapproval is much where it started", "a side with no clear change says so");
    eq(favHead(flatSides, "unfavourability").head, "The leaders’ unfavourability is much where it started", "the same for favourability");
  }
  for (const [src, field] of [["approval", "disapproval"], ["favourability", "unfavourability"]]) {
    const series = field === "approval" || field === "disapproval" ? L0.series : L0.fav.series;
    ok(series.some(s => s.parts?.[field]?.v.length), `approval and favourability have their own ${field} series`);
  }
  ok(L0.fav.series.some(s => s.parts?.favourability?.v.length && s.parts?.unfavourability?.v.length), "favourability has both component series");
  ok(L0.polls.some(p => Number.isFinite(p.approval) && Number.isFinite(p.disapproval)) && L0.fav.polls.some(p => Number.isFinite(p.favourability) && Number.isFinite(p.unfavourability)), "both metrics retain published component dots");
  for (const s of [...L0.series, ...L0.fav.series]) for (const metric of ["approval", "disapproval", "favourability", "unfavourability"]) {
    const p = s.parts?.[metric]; if (!p?.v?.length) continue;
    ok(Number.isInteger(p.i0) && p.i0 >= 0 && p.i0 + p.v.length <= L0.weeks.length, `${s.person}'s ${metric} has its own valid week offset`);
  }
  ok(L0.fav.series.some(s => s.parts?.favourability?.i0 > s.i0), "the later-starting favourability component keeps its later offset");
  for (const h of [...L0.history, ...L0.fav.history]) for (const field of ["approval", "disapproval", "favourability", "unfavourability"]) {
    const row = h.parts?.[field]; if (!row) continue;
    ok(row.every(p => Number.isFinite(p[1]) && p[1] >= 0 && p[1] <= 100), `published ${field} history is a percentage share, not net approval`);
  }
  /* a side's line stops where the leader's does: no past line runs on past its splits (they once ran to 2025) */
  for (const h of [...L0.history, ...L0.fav.history]) for (const [field, row] of Object.entries(h.parts || {})) {
    ok(row.length && row[row.length - 1][0] <= h.m[h.m.length - 1][0] + 0.1, `${h.person}'s past ${field} line ends with the leader's own`);
    ok(row.every((p) => p[2] > 0 && p[2] < 20), `${h.person}'s past ${field} band is a poll model's, not an open forecast`);
  }
  /* one share is surer than the difference of two: an approval side's band is no wider than its net
     line's. Net favourability also learns from the approval polls, so a favourability side may be a
     little wider than it – but nowhere near the ±17 of a fit with no regular house */
  const mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  for (const s of [...L0.series, ...L0.fav.series]) for (const [field, p] of Object.entries(s.parts || {})) {
    if (!p?.v.length) continue;
    const half = mid(p.hi.map((h, i) => (h - p.lo[i]) / 2));
    if (/^(dis)?approval$/.test(field)) ok(half <= mid(s.hi.map((h, i) => (h - s.lo[i]) / 2)), `${s.person}'s ${field} band is no wider than the net one`);
    else ok(half < 6, `${s.person}'s ${field} band is a poll model's`);
    if (!s.to) eq(p.i0 + p.v.length - 1, LW, `${s.person}'s ${field} line reaches the last week`);
  }
  /* each side's fit has regular houses to hold its level, by its own question, however few its readings */
  {
    const row = (house, k, extra) => ({ day: 20000 + 7 * k, house, role: "pm", person: "A", party: "alp", series: "s", metric: "fav", net: 40, R: 40, W: 45, U: 15, n: 1000, ...extra });
    const side = (rows) => ratingSeries(rows, { share: true, coreMetric: "fav", minCore: 3 })[0];
    eq(side([0, 1, 2].map((k) => row("X", k)).concat(row("Y", 3))).core.join(), "X", "favourability's regulars come from favourability readings");
    eq(side([row("X", 0), row("Y", 1)]).core.sort().join(), "X,Y", "with no regular, every house asking counts");
    const o = side([row("X", 0)]).obs[0];
    ok(Math.abs(o.v - DEFF * 0.4 * 0.6 / 1000) < 1e-12, "a share's sampling variance is p(1 − p)");
  }
  /* the shares behind past nets: a past dot's two shares make its net (a split is attached only to a net
     it reproduces), and the prime minister's are on file for nearly every rating since 1992 */
  ok(L0.past.every((r) => r[4] == null || Math.abs(r[4] - r[5] - r[3]) <= 1.01), "every past dot's shares reproduce its net");
  {
    const pm = L0.past.filter((r) => r[0] >= "1992-01-01" && L0.people[r[2]].role === "pm");
    ok(pm.filter((r) => r[4] != null).length / pm.length > 0.9, "past prime ministers' shares are on file");
  }
  /* data/leader-splits.csv is what the extractor makes of its cached sources */
  {
    const was = fs.readFileSync(path.join(HERE, "..", "data", "leader-splits.csv"), "utf8");
    eq(splitsTable(), was, "leader-splits.csv rebuilds from its sources");
  }
  /* preferred prime minister: today's shares are the site's, and the head's every branch */
  const SITE_PPM = { "pm-opp": "alb_prefD", "alb-han": "alb_prefHD" };
  for (const p of L0.ppm.series.filter((q) => !q.to)) {
    eq(r1(p.v[p.v.length - 1]), now[SITE_PPM[p.contest]].v, `Albanese v ${p.opp} today is the site's figure`);
    eq(p.i0 + p.v.length - 1, LW, `Albanese v ${p.opp} reaches the last week`);
  }
  ok(L0.ppm.polls.every((p) => L0.ppm.series[p.s] && p.v > 0 && p.v < 100), "every preferred-PM dot belongs to a pairing, on the two-way basis");
  const pair = (contest, opp, lo, hi, to) => ({ contest, pm: "Albanese", opp, lead: { v: (lo + hi) / 2, lo, hi }, ...(to ? { to } : {}) });
  const PH = (...series) => ppmHead({ ppm: { series } });
  eq(PH(pair("alb-han", "Hanson", 6, 20), pair("pm-opp", "Taylor", -9, 5)), "Albanese and Taylor are level as preferred prime minister; Albanese leads Hanson", "level and ahead, the opposition first");
  eq(PH(pair("pm-opp", "Taylor", 2, 12), pair("alb-han", "Hanson", 6, 20)), "Albanese leads both Taylor and Hanson as preferred prime minister");
  eq(PH(pair("pm-opp", "Taylor", -14, -2), pair("alb-han", "Hanson", -3, 5)), "Taylor leads Albanese as preferred prime minister; Albanese and Hanson are level");
  eq(PH(pair("pm-opp", "Ley", 2, 12, "2026-02-13"), pair("pm-opp", "Taylor", -9, 5)), "Albanese and Taylor are level as preferred prime minister", "a pairing that has ended says nothing");
  eq(PH(), "Preferred prime minister");
  eq(ppmDek(L0), "% preferring each as prime minister, of those who chose one of the two, since the May 2025 election");
  /* the built page and its mode controls */
  const leaderTemplate = fs.readFileSync(path.join(HERE, "dawn", "template-leaders.html"), "utf8");
  for (const [id, names] of [["ratings", { net: "Net approval", approval: "Approval only", disapproval: "Disapproval only" }], ["fav", { net: "Net favourability", favourability: "Favourability only", unfavourability: "Unfavourability only" }]]) {
    ok(leaderTemplate.includes(`class="seg view-switch" id="${id}-view" role="radiogroup"`), `${id} exposes every measure in one segmented switch`);
    for (const [mode, label] of Object.entries(names)) ok(new RegExp(`role="radio" data-view="${mode}" aria-checked="${mode === "net"}"(?: tabindex="-1")?>${label}</button>`).test(leaderTemplate), `${id}: ${label} is directly selectable`);
  }
  ok(!/class="flip" id="(?:ratings|fav)-view"/.test(leaderTemplate) && !leaderTemplate.includes("nextView") && !leaderTemplate.includes("flipLabel"), "neither leadership measure cycles through a next-view flip");
  ok(leaderTemplate.includes("paintViewChoices(id,M)") && leaderTemplate.includes("b.tabIndex=on?0:-1") && /ArrowLeft','ArrowRight','Home','End/.test(leaderTemplate), "measure choices expose selection state, keyboard focus and arrow/Home/End navigation");
  ok(/VIEW\[id\]='net';\s*paintWords\(id,'net'\);\s*paintViewChoices\(id,M\)/.test(leaderTemplate), "an unavailable component falls back to net before its choices are redrawn");
  const choiceSource = leaderTemplate.match(/const paintViewChoices=\(id,M\)=>\{[\s\S]*?^};$/m)[0];
  const VIEW_NAMES = new Function("return " + leaderTemplate.match(/const VIEW_NAMES=(\{ratings:.*?\});\n/)[1])();
  for (const id of ["ratings", "fav"]) {
    for (const selected of Object.keys(VIEW_NAMES[id])) {
      const VIEW = { [id]: selected }, group = {};
      const buttons = Object.keys(VIEW_NAMES[id]).map((mode) => ({ dataset: { view: mode }, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }));
      new Function("$", "$$", "VIEW_NAMES", "VIEW", "offersComponent", `${choiceSource};return paintViewChoices;`)(
        () => group, () => buttons, VIEW_NAMES, VIEW, () => true)(id, {});
      eq(buttons.filter((b) => b.attrs["aria-checked"] === "true" && b.tabIndex === 0).map((b) => b.dataset.view).join(), selected, `${id}: ${selected} alone is checked and in the tab order`);
    }
    const VIEW = { [id]: "net" }, group = {}, buttons = Object.keys(VIEW_NAMES[id]).map((mode) => ({ dataset: { view: mode }, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }));
    new Function("$", "$$", "VIEW_NAMES", "VIEW", "offersComponent", `${choiceSource};return paintViewChoices;`)(
      () => group, () => buttons, VIEW_NAMES, VIEW, (M, mode) => false)(id, {});
    ok(buttons.find((b) => b.dataset.view === "net").tabIndex === 0 && buttons.slice(1).every((b) => b.disabled), `${id}: unavailable side-only choices are disabled, not skipped`);
  }
  const idxStart = leaderTemplate.indexOf("const idx=[]");
  ok(idxStart > 0 && idxStart < leaderTemplate.indexOf("for(const id of ['ratings','fav'])paintView"), "the first mode render has a month index to read");
  const disagreementTemplate = fs.readFileSync(path.join(HERE, "dawn", "template-disagree.html"), "utf8");
  ok(disagreementTemplate.includes('class="flip" id="lean-base"') && disagreementTemplate.includes('class="flip-label"'), "Against other pollsters uses the same flip formatting");
  const base = fs.readFileSync(path.join(HERE, "dawn", "template.html"), "utf8");
  ok(base.includes("@media(max-width:560px){.view-switch{display:flex;width:100%}") && base.includes(".view-switch button{flex:1 1 0"), "leadership measure switches share the phone width and wrap their labels");
  eq((leaderTemplate.match(/data-smooth hidden/g) || []).length, 3, "all three leadership charts have the smoothing switch");
  eq((leaderTemplate.match(/aria-checked="true" data-smooth/g) || []).length, 3, "all three leadership switches default on");
  eq((leaderTemplate.match(/mode==='net'\?-Infinity:0/g) || []).length, 2, "net ratings pass their unbounded basis to both smoothing paths");
  ok(leaderTemplate.includes("/*{{SHARED:smoothing}}*/") && leaderTemplate.includes("let SMOOTH=true"), "leadership reuses the vote smoother and its default");
  {
    const S = vm.runInNewContext(`let SMOOTH=true;${sharedBlock(base, "smoothing")};(()=>{
      const p=[10,80,15,70,20].map((y,x)=>({x,y,ci:3})),q=smoothNow(p,.5),fit=smoothRun(p,.5),mirror=smoothRun(p.map(r=>({...r,y:100-r.y})),.5);
      const n=[-10,-35,-25,-30,-20].map((y,x)=>({x,y,ci:3})),neg=smoothRun(n,.5,-Infinity),negNow=smoothNow(n,.5,-Infinity),clamped=smoothRun(n,.5);
      return {offSame:smoothRun(p,0)===p,offSpan:(SMOOTH=false,smoothSpan(10,1000)),onSpan:(SMOOTH=true,smoothSpan(10,1000)),first:q[0].y,last:q.at(-1).y,middle:q[2].y,sums:fit.map((r,i)=>r.y+mirror[i].y),neg:neg.map(r=>r.y),negNow:negNow.map(r=>r.y),clamped:clamped.map(r=>r.y)};
    })()`);
    eq(S.offSame, true, "zero smoothing leaves the points untouched");
    eq(S.offSpan, 0, "the switch turns the display smoother off");
    ok(S.onSpan > 0 && S.onSpan <= .5, "the shared smoother prices the visible span");
    eq(S.first, 10, "a current series' first point stays put"); eq(S.last, 20, "a current series' latest point stays put");
    ok(Math.abs(S.middle - 15) > 1e-6, "an interior point responds to the display smoother");
    ok(S.sums.every(v => Math.abs(v - 100) < 1e-8), "preferred-PM's complementary sides still sum to 100 after smoothing");
    ok(S.neg.every(y => y < 0) && S.negNow.every(y => y < 0), "smoothing never clamps a net rating's subzero values to zero");
    ok(S.clamped.every(y => y >= 0), "vote-share smoothing keeps its zero floor");
  }
  /* each group's share of enrolled voters, from the AEC's roll: only what the roll records, adding up as it must */
  {
    const text = fs.readFileSync(path.join(HERE, "..", "data", "group-pop-shares.json"), "utf8");
    eq(popBuild(), text, "group-pop-shares.json rebuilds from the cached counts");
    const P = JSON.parse(text), at = (g, i) => P.series[g][i][1];
    const projected = (g, x) => { const F = P.fixed[g], [lx, ly] = F.pts.at(-1); return ly + F.trend * (x - lx); };
    /* the roll's counts: House elections from 1949 and the counts between (state), from 1983 (seat type), every year from 2002; each set adds to 100 */
    const years = (g) => P.series[g].map((p) => p[0]);
    for (const [set, from] of [[["NSW", "Vic", "Qld", "SA", "WA", "ACT/NT/Tas"], 1950], [["Inner metro", "Outer metro", "Provincial", "Rural"], 1983.25], [["18–34", "35–54", "55+"], 1982.5]]) {
      ok(set.every((g) => P.series[g].length === P.series[set[0]].length && years(g).every((x, i) => x === years(set[0])[i])) && years(set[0])[0] === from && years(set[0]).at(-1) > 2026 && years(set[0]).every((x, i) => !i || x > years(set[0])[i - 1]), `${set[0]}…: the same dates in each, from ${from}, in order, to now`);
      ok(P.series[set[0]].every((_, i) => Math.abs(set.reduce((a, g) => a + at(g, i), 0) - 100) <= 0.2), `${set[0]}…: the shares add to 100 at every count`);
    }
    ok(P.series["Non-NSW/Vic/Qld"].every((p, i) => Math.abs(p[1] - (at("SA", i) + at("WA", i) + at("ACT/NT/Tas", i))) <= 0.2), "Non-NSW/Vic/Qld is the other three");
    /* the roll before 2002, read once from its sources: each count's divisions add to the printed national total */
    const pre = JSON.parse(fs.readFileSync(path.join(HERE, "group-pop-src", "roll-pre2002.json"), "utf8")), tot = (c) => Object.values(c.divisions).reduce((a, d) => a + d.n, 0);
    const printed = { "1984-12": 9869217, "1987-07": 10353229, "1993-03": 11384638, "1996-03": 11740568, "1997-10": 11989682, "1998-09": 12056625, "1999-11": 12392040, "2001-11": 12708837 };
    ok(Object.entries(printed).every(([w, n]) => tot(pre.counts.find((c) => c.when === w)) === n), "the pre-2002 counts add to the AEC's printed national totals");
    ok(pre.counts.every((c) => Object.values(c.divisions).every((d) => ["NSW", "VIC", "QLD", "SA", "WA", "TAS", "ACT", "NT"].includes(d.s) && d.n > 20000 && (d.f == null || d.f + d.m === d.n))) && pre.counts.every((c, i) => !i || c.when > pre.counts[i - 1].when), "each division has a state, a plausible enrolment and (1998) women and men adding to it; counts in order");
    ok(pre.states.length === 14 && pre.states[0].when === "1949-12" && pre.states.at(-1).when === "1980-10" && pre.states.every((e, i) => e.counts.NSW > 1.9e6 && Object.keys(e.counts).length === (i < 7 ? 6 : 8) && (!i || e.when > pre.states[i - 1].when)), "the 1949–1980 elections' state enrolments are all there");
    /* before the roll counts ages (2004) and genders (1998, 2007) the lines are the ABS's residents aged 18 and over, scaled to the roll where it begins */
    const roll04 = P.series["18–34"].find((p) => p[0] > 2004.7)[0];
    ok(roll04 === 2004.8333 && P.series["18–34"].some((p) => p[0] === 2004.5), "age: the 2004 election's count follows the residents' June 2004 figure");
    ok(["18–34", "35–54", "55+", "Boomers", "Gen X", "Millennials"].every((g) => { const a = P.series[g].find((p) => p[0] === 2004.5)[1], b = P.series[g].find((p) => p[0] === roll04)[1]; return Math.abs(a - b) < 0.7; }), "age: no jump where the roll's own count takes over from the residents' figure (the fastest-growing generation moves about 0.5 point in the four months between)");
    { const w = P.series.Women, real = w.find((p) => p[0] === 1998.75), a = w.find((p) => p[0] === 1997.5), b = w.find((p) => p[0] === 1999.5);
      ok(real && real[1] === 51.8 && Math.abs(real[1] - (a[1] + b[1]) / 2) < 0.3, "gender: the residents' figure runs through the 1998 close of rolls' own count of women (51.8%)");
      ok(P.series.Women.every((q, i) => { const t = q[1] + at("Men", i); return t > 99 && t <= 100.1; }) && P.series.Women.length === P.series.Men.length, "women and men are all but the whole roll"); }
    ok(Object.keys(P.series).every((g) => P.notes[g] && /^this group’s share of enrolled voters aged 18 and over \(the AEC’s electoral roll/.test(P.notes[g]) && P.notes[g].includes("held flat since")), "every roll line has its own note and its short tail is explicitly held flat");
    ok(["18–34", "Gen X", "Women"].every((g) => /scaled to the roll/.test(P.notes[g])) && !/scaled to the roll/.test(P.notes.NSW) && /1996 namesake/.test(P.notes.Rural), "the notes say where a line stands in for the roll or borrows a class");
    ok(P.estimated.join() === "Gen Z,Millennials,Gen X,Boomers", "the generations are marked as estimates");
    for (const g of P.estimated) ok(P.series[g].every(([, v]) => v >= 0.5 && v < 50), `${g}: a share of the roll`);
    /* language: citizens, four censuses, TableBuilder's own counts */
    const lang = JSON.parse(fs.readFileSync(path.join(HERE, "group-pop-src", "census-language.json"), "utf8")), OL = P.fixed["Other language"];
    ok(OL.pts.length === 4 && OL.unit === "% of citizens" && OL.from === OL.pts[0][0] && OL.share === OL.pts.at(-1)[1] && OL.trend > 0 && OL.note.includes("2006, 2011, 2016 and 2021 censuses") && OL.note.includes("projected after August 2021 from the 2006–2021 census trend"), "Other language: the four censuses of citizens and their forward trend");
    ok(Object.entries(lang.years).every(([y, v], i) => { const other = v.other.reduce((a, b) => a + b, 0) + v.otherNoProficiency; return OL.pts[i][1] === +(100 * other / (other + v.english)).toFixed(1) && Math.abs(other + v.english + v.bothNotStated - v.printedTotal) < 100; }), "Other language: each census's other-language citizens over everyone who gave a language, the counts adding to their printed total");
    ok(OL.pts.every((p, i) => !i || p[1] > OL.pts[i - 1][1]), "Other language: more with each census");
    /* housing: households by tenure from the ABS survey, moved to adults by the 2011 census's persons aged 18+ */
    const sih = JSON.parse(fs.readFileSync(path.join(HERE, "group-pop-src", "sih-tenure.json"), "utf8")), c11 = JSON.parse(fs.readFileSync(path.join(HERE, "group-pop-src", "census-2011-tenure.json"), "utf8"));
    const H = ["Own outright", "Mortgage", "Renting"];
    ok(H.every((g) => P.fixed[g] && P.fixed[g].basis === "survey" && P.fixed[g].pts.length === sih.surveys.length && P.fixed[g].from === 1995 && P.fixed[g].share === P.fixed[g].pts.at(-1)[1] && Number.isFinite(P.fixed[g].trend) && P.fixed[g].unit === "% of adults" && /Survey of Income and Housing/.test(P.fixed[g].note) && /2011 census/.test(P.fixed[g].note) && /projected after the 2019–20 one/.test(P.fixed[g].note)), "housing: each tenure has a line from 1994–95's survey to the last, then a described trend projection");
    ok(sih.surveys.length >= 16 && sih.surveys[0].label === "1994–95" && sih.surveys.at(-1).label === "2019–20" && sih.surveys.every((x, i) => !i || x.x > sih.surveys[i - 1].x), "housing: the survey runs 1994–95 to 2019–20, dated in order");
    for (let i = 0; i < sih.surveys.length; i++) ok(Math.abs(H.reduce((a, g) => a + P.fixed[g].pts[i][1], 0) - 100) <= 0.2, `housing: the three shares add to 100 at survey ${i + 1}`);
    ok(Math.abs(H.reduce((a, g) => a + projected(g, 2026.95), 0) - 100) < 1e-5, "housing: the three trend-projected shares still add to 100 in December 2026");
    ok(P.fixed["Own outright"].pts[0][1] > P.fixed["Own outright"].pts.at(-1)[1] + 10 && P.fixed.Mortgage.pts.at(-1)[1] > P.fixed.Mortgage.pts[0][1] + 5 && P.fixed.Renting.pts.at(-1)[1] > P.fixed.Renting.pts[0][1] + 3, "housing: fewer own outright, more with a mortgage and more renting since 1995");
    { /* a survey that found exactly 2011's households by tenure comes out as 2011's adults by tenure */
      const hh = sih.households2011, T = hh.outright + hh.mortgage + hh.rent, o = tenureShares({ households2011: hh, surveys: [{ label: "2010–11", x: 2011, outright: 100 * hh.outright / T, mortgage: 100 * hh.mortgage / T, rent: 100 * hh.rent / T }] }, c11);
      const c = c11.counts, adults = { "Own outright": c["Owned outright"], Mortgage: c["Owned with a mortgage"], Renting: c11.groups.Renting.reduce((a, k) => a + c[k], 0) }, N = adults["Own outright"] + adults.Mortgage + adults.Renting;
      ok(H.every((g) => Math.abs(o[g].share - 100 * adults[g] / N) <= 0.06), "housing: households as 2011 counted them come out as its adults, 32.9 / 38.4 / 28.7");
      ok(Math.abs(o["Own outright"].share - 32.9) < 0.1 && Math.abs(o.Mortgage.share - 38.4) < 0.1 && Math.abs(o.Renting.share - 28.7) < 0.1, "housing: those 2011 shares"); }
    ok(Object.values(c11.counts).reduce((a, b) => a + b, 0) - c11.printedTotal < 100 && sih.households2011.outright > 2e6 && sih.households2011.mortgage > 2e6 && sih.households2011.rent > 2e6, "housing: the 2011 counts add to their printed total");
    /* education reaches back to the 1996 census's time-series profile for 1986–1996, then the newer census tables;
       every early trio adds to 100, while every modern value and the post-2021 trend remain fixed */
    const cen = JSON.parse(fs.readFileSync(path.join(HERE, "group-pop-src", "census-2021.json"), "utf8"));
    ok(!P.fixed["English only"] && P.fixed["Other language"].share > 15 && P.fixed["Other language"].share < 20, "English only (82%) has no line, as it would flatten the chart; Other language does");
    const edu = ["University", "TAFE or trade", "Year 12 or less"], work = ["Full time", "Part time"];
    const modernEdu = { University: "15.5,19.6,23,26.6,31.1", "TAFE or trade": "22.8,26.3,28.3,29.7,30", "Year 12 or less": "61.7,54.1,48.7,43.6,38.9" };
    const modernTrend = { University: 0.764381, "TAFE or trade": 0.356538, "Year 12 or less": -1.12092 };
    for (const g of edu) {
      const F = P.fixed[g], yrs = F.pts.map((p) => Math.floor(p[0]));
      ok(F.basis === "census" && yrs.join() === "1986,1991,1996,2001,2006,2011,2016,2021" && F.from === F.pts[0][0] && F.share === F.pts.at(-1)[1], `${g}: all eight censuses, latest share and first date`);
      ok(F.trend === modernTrend[g] && F.note.includes("1986, 1991, 1996, 2001, 2006, 2011, 2016 and 2021 censuses") && F.note.includes("projected after August 2021 from the 2001–2021 census trend"), `${g}: history leaves the 2001–2021 forward trend untouched`);
      ok(F.note.includes("15-and-over counts are rebased to adults with the 2001 census’s age pattern") && F.note.includes("2001 joins to a new qualification classification"), `${g}: its age adjustment and 2001 coding join are named`);
      ok(F.pts.slice(3).map((p) => p[1]).join() === modernEdu[g], `${g}: every observation from 2001 is unchanged`);
      ok(F.pts.every((p, i) => !i || p[0] > F.pts[i - 1][0]) && F.pts.every((p) => p[1] > 5 && p[1] < 80) && F.unit === "% of adults", `${g}: dated in order, each a plausible share of adults`);
    }
    /* full and part time ride the Labour Force survey's quarters, set to the census's share at every census night */
    const lf = JSON.parse(fs.readFileSync(path.join(HERE, "group-pop-src", "labour-force.json"), "utf8"));
    ok(lf.quarters[0] === "1978-Q2" && lf.quarters.length > 190 && ["ft1599", "ft1519", "pt1599", "pt1519", "pop1599", "pop1519"].every((k) => lf[k].length === lf.quarters.length && lf[k].every((v) => v > 0)), "labour force: every quarter since 1978 has all six series");
    for (const g of work) {
      const F = P.fixed[g];
      ok(F.basis === "census" && F.pts.length === lf.quarters.length && F.from === F.pts[0][0] && F.from < 1978.5 && F.share === F.pts.at(-1)[1] && F.trend === undefined && /Labour Force survey/.test(F.note) && F.note.includes("held flat after") && F.note.includes("2001, 2006, 2011, 2016 and 2021 censuses") && F.unit === "% of adults", `${g}: a line for every labour force quarter, benchmarked to the five censuses, with only its short tail held flat`);
      ok(F.pts.every((p, i) => !i || p[0] > F.pts[i - 1][0]) && F.pts.every((p) => p[1] > 5 && p[1] < 60), `${g}: dated in order, each a share between 5 and 60`);
    }
    ok(P.fixed["Full time"].pts[0][1] > P.fixed["Full time"].pts.find((p) => p[0] > 2021.6)[1] + 3 && P.fixed["Part time"].pts[0][1] < P.fixed["Part time"].pts.find((p) => p[0] > 2021.6)[1] - 8, "work: fewer full time and many more part time than in 1978");
    const earlyEdu = JSON.parse(fs.readFileSync(path.join(HERE, "group-pop-src", "census-pre2001.json"), "utf8")).years, censusSeries = JSON.parse(fs.readFileSync(path.join(HERE, "group-pop-src", "census-series.json"), "utf8")).years;
    const c01 = censusSeries[2001], youth01 = c01.pop.p1819 / (c01.pop.p1517 + c01.pop.p1819), underRate = (codes) => codes.reduce((a, k) => a + c01.education[k][0], 0) * (1 - youth01) / c01.pop.p1517;
    const under = { uni: underRate(["PG", "GD", "BA"]), tafe: underRate(["AD", "C34"]), in: underRate(["IN"]), ns: underRate(["NS"]) }, nativeKeys = ["higherDegree", "postGradDip", "bachelor", "diploma", "skilledVocational", "basicVocational", "inadequatelyDescribed", "notStated", "notApplicable"];
    for (const [i, y] of [1986, 1991, 1996].entries()) {
      const { pop, education: e } = earlyEdu[y];
      eq(nativeKeys.reduce((a, k) => a + e[k], 0), e.total, `${y}: native qualification classes cover the whole 15+ population`);
      eq(e.male + e.female, e.total, `${y}: women and men add to the whole 15+ population`);
      ok(pop.p1517 > 0 && pop.p1819 > 0 && pop.p1517 + pop.p1819 < e.total, `${y}: native age counts fit the same total`);
      const base = e.total - pop.p1517 - (e.inadequatelyDescribed - pop.p1517 * under.in) - (e.notStated - pop.p1517 * under.ns);
      const expected = { University: 100 * (e.higherDegree + e.postGradDip + e.bachelor - pop.p1517 * under.uni) / base,
        "TAFE or trade": 100 * (e.diploma + e.skilledVocational - pop.p1517 * under.tafe) / base };
      expected["Year 12 or less"] = 100 - expected.University - expected["TAFE or trade"];
      for (const g of edu) eq(P.fixed[g].pts[i][1], +expected[g].toFixed(1), `${y} ${g}: native 15+ counts less 2001's class-specific 15–17 rate`);
    }
    for (let i = 0; i < 8; i++) ok(Math.abs(edu.reduce((a, g) => a + P.fixed[g].pts[i][1], 0) - 100) <= 0.2, `education: the three shares add to 100 at census ${i + 1}`);
    ok(Math.abs(edu.reduce((a, g) => a + projected(g, 2026.95), 0) - 100) < 1e-5, "education: the three trend-projected shares still add to 100 in December 2026");
    ok(P.fixed.University.pts.every((p, i) => !i || p[1] > P.fixed.University.pts[i - 1][1]) && P.fixed["Year 12 or less"].pts.every((p, i) => !i || p[1] < P.fixed["Year 12 or less"].pts[i - 1][1]), "each census has more graduates and fewer who left at school than the last");
    const E = cen.education.counts, share = (n, d) => 100 * n / d;
    ok(Math.abs(P.fixed.University.share - share(E["Postgraduate Degree Level"] + E["Graduate Diploma and Graduate Certificate Level"] + E["Bachelor Degree Level"], Object.entries(E).filter(([k]) => k !== "Not stated" && k !== "Supplementary Codes").reduce((a, [, v]) => a + v, 0))) < 0.1, "University 2021 is degrees over everyone with a stated level, as TableBuilder counts them");
    const W = cen.work.counts, answered = Object.entries(W).filter(([k]) => k !== "Not stated").reduce((a, [, v]) => a + v, 0);
    ok(["Full time", "Part time"].every((g, i) => Math.abs(P.fixed[g].pts.find((p) => p[0] === 2021.625)[1] - share(W[i ? "Employed, worked part-time" : "Employed, worked full-time"], answered)) < 0.1), "work at the 2021 census quarter is TableBuilder's full and part time over adults who gave a status");
    ok(P.fixed["Full time"].pts.every((p, i) => p[1] + P.fixed["Part time"].pts[i][1] < 70) && P.fixed["Full time"].share > P.fixed["Part time"].share, "full time and part time are shares of all adults, not of workers");
    /* retirees: the ABS's retirement survey, those retired aged 45+ over adults 18+, from November 1997 */
    const ret = JSON.parse(fs.readFileSync(path.join(HERE, "group-pop-src", "retired.json"), "utf8")), R = P.fixed.Retired;
    const early = ret.earlier.filter((e) => e.label !== "1997 Nov"), k = ret.surveys[0].retired / ret.earlier.find((e) => e.label === "1997 Nov").retired;
    ok(R && R.basis === "survey" && R.pts.length === early.length + ret.surveys.length && ret.surveys[0].label === "1997 Nov" && early[0].label === "1983 Sep" && R.from === early[0].x && R.share === R.pts.at(-1)[1] && Number.isFinite(R.trend) && R.unit === "% of adults" && /scaled to the other measure/.test(R.note) && /projected after the 2024-25 one from the 1983–2024-25 survey trend/.test(R.note), "Retired: surveys from September 1983, the early measure scaled, then the described forward trend");
    ok(k > 0.8 && k < 0.9 && early.every((e, i) => R.pts[i][1] === +(100 * e.retired * k * 1000 / e.adults).toFixed(1)), "Retired: the surveys before 1997 are scaled by the two measures' ratio in November 1997 (0.86)");
    ok(ret.surveys.every((s, i) => R.pts[early.length + i][1] === +(100 * s.retired * 1000 / s.adults).toFixed(1)) && R.pts.every((p, i) => p[1] > 15 && p[1] < 25 && (!i || p[0] > R.pts[i - 1][0])), "Retired: each survey's retirees over its quarter's adults, between 15% and 25%");
    ok([...ret.earlier, ...ret.surveys].every((s) => s.adults > 8e6 && s.adults < 23e6 && s.retired > 1500 && s.retired < 5000), "Retired: the cached surveys are of the right size");
    ok(P.fixed["Other language"].unit === "% of citizens" && P.fixed.University.unit === "% of adults" && P.fixed["Lower earners (bottom 50%)"].from === undefined, "units: the language line is of citizens, the others adults; income is held across the window");
    /* each cached count re-adds: 150-odd divisions, every state's sum its printed row (checked at fetch) */
    const src = JSON.parse(fs.readFileSync(path.join(HERE, "group-pop-src", "rolls.json"), "utf8"));
    const nat = src.rolls.filter((r) => r.national);
    ok(nat.length === 1 && nat[0].when === "2004-10" && nat[0].national.reduce((a, b) => a + b, 0) === 13021230 - 13803 && nat[0].national[5] === 1306927 + 4995, "2004's count is the printed total less its 17-year-olds, the mistyped 40–44 cell put back");
    ok(src.rolls.filter((r) => !r.national).every((r) => { const d = Object.values(r.divisions); return d.length >= 148 && d.length <= 152 && d.every((v) => { if (!v.b) return v.n > 0; const t = v.b.reduce((a, b) => a + b, 0); return v.f + v.m <= t && v.f + v.m > t * 0.99; }); }), "each division's women and men are its enrolment, all but a few");
    const named = fs.readFileSync(path.join(HERE, "dawn", "build.mjs"), "utf8");
    ok(named.includes('side("dawn-groups.json", "groups"') && named.includes("pop: popShares()") && named.includes("notes: p.notes"), "the shares travel with the group figures the page loads");
    /* all eight stale census/survey series project; current roll/labour-force and definition-based lines do not */
    const trended = Object.keys(P.fixed).filter((g) => P.fixed[g].trend != null).sort();
    eq(trended.join("|"), ["Other language", "Retired", "University", "TAFE or trade", "Year 12 or less", "Own outright", "Mortgage", "Renting"].sort().join("|"), "every stale census/survey line, and only those, has a trend");
    const along = new Function(base.match(/^const along=.*$/m)[0] + ";return along;")();
    const popAt = new Function("GROUPS", "along", base.match(/^function popAt\(label,x\)\{[\s\S]*?^}/m)[0] + ";return popAt;")({ pop: P }, along);
    for (const g of trended) ok(Math.abs(popAt(g, 2026.95) - projected(g, 2026.95)) < 1e-9 && /projected/.test(P.fixed[g].note), `${g}: the chart extends the stated trend, not a flat tail`);
    eq(popAt("Gen Z", 2026.95), P.series["Gen Z"].at(-1)[1], "Gen Z's roll line holds after September 2026, with no age data invented for October or November");
    for (const g of ["Full time", "Part time"]) eq(popAt(g, 2026.95), P.fixed[g].pts.at(-1)[1], `${g}'s current-survey line holds only after its latest quarter`);
    eq(popAt("Lower earners (bottom 50%)", 2026.95), 50, "income shares stay true to their definition");
    ok(popAt("University", 1986.49) === null && popAt("University", 1990) > 6.2 && popAt("University", 1990) < 9.2 && popAt("University", 2000) > 12.5 && popAt("University", 2000) < 15.5, "nothing before 1986, then interpolation through the earlier censuses");
  }
  /* a generation's reading, clicked: the page's own helpers lining each generation up by age */
  {
    const tpl = fs.readFileSync(path.join(HERE, "dawn", "template.html"), "utf8");
    const region = tpl.match(/\/\*@compare\*\/([\s\S]*?)\/\*@end compare\*\//), born = tpl.match(/^const BORN=(\{.*\});$/m);
    const near = (v, w, tol, m) => ok(Math.abs(v - w) < tol, `${m}: ${v}`);
    ok(region && born, "the age comparison's helpers sit between their markers");
    const H = new Function("BORN", "GIDX", "GROUPS", "ELX", "PK", "along", "groupVH", "ymX2", region[1] + "; return { agesNum, sameAgeX, GENS, readingAt };")(eval("(" + born[1] + ")"), {}, null, 2025.35, ["alp"], () => null, () => null, () => 0);
    eq(H.agesNum("Gen Z", 2026.9).join("–"), "13–29", "Gen Z in late 2026 is 13–29, as the readout says");
    near(H.sameAgeX("Gen Z", "Millennials", 2026.9), 2010.9, 1e-9, "Millennials are read 16 years before Gen Z");
    near(H.sameAgeX("Gen Z", "Gen X", 2026.9), 1994.9, 1e-9, "Gen X, 32 years before");
    near(H.sameAgeX("Gen Z", "Boomers", 2026.9), 1977.4, 1e-9, "Boomers, 49 and a half years before");
    ok(["Millennials", "Gen X"].every((g) => H.agesNum(g, H.sameAgeX("Gen Z", g, 2026.9)).join("–") === "13–29"), "each is then the same 13–29");
    eq(H.GENS.join(), "Boomers,Gen X,Millennials,Gen Z", "oldest to youngest, left to right");
    ok(H.readingAt("Gen Z", 2026.9) === null, "no group data loaded, no reading");
    ok(tpl.includes("stopGo:st=>openCompare(st.x)") && tpl.includes("S.compare=GRP") && !tpl.includes("S.compare=PVSEL"), "only a generation's line takes the click");
    ok(/if\(CMP&&CMP\.key!==GRP\+'\|'\+JSON\.stringify\(WIN\)\)closeCompare\(\)/.test(tpl) && tpl.includes("e.key==='Escape'") && tpl.includes("cmp-back"), "a change of group or window, Escape and the Back button all return to the lines");
  }
  /* a group's chart reads out every month of its line: run the page's own line that lists the stops over a
     year of mid-month points, then find each stop's point as the page does */
  {
    const line = base.match(/^ *const xs=\[\.\.\.new Map\(PK\.flatMap.*$/m);
    ok(line, "the group chart's stop list is where the test reads it");
    const ym = (m) => 2025 + (m - 0.5) / 12, pts = { alp: Array.from({ length: 24 }, (_, i) => ({ x: ym(i + 1) })) };
    const xs = new Function("PK", "pts", line[0] + ";return xs")(["alp"], pts);
    eq(xs.filter((x) => pts.alp.some((q) => Math.abs(q.x - x) < 1e-6)).length, 24, "every month of a group's line has a readout");
  }
  ok(base.includes(".now-mode .flip:hover .flip-label"), "flip-label hover styling is shared");
  ok(/\.now-mode \.flip\{[^}]*color:inherit\}/.test(base) && base.includes(".now .now-mode .flip{color:#f6f4ff}"), "flip controls use the panel's ink while keeping the hero's white");
  ok(base.includes("white-space:nowrap;min-width:max-content"), "desktop menu labels keep their own column width instead of wrapping");
  for (const k of ["css", "logo", "sky", "dates", "window", "chart", "events", "odometer", "nav"]) ok(sharedBlock(base, k).length > 100, `template.html marks the shared block ${k}`);
  /* only the votes page has the hero's subpopulation-menu sky */
  {
    const sharedSky = sharedBlock(base, "sky");
    const copyLine = sharedSky.split("\n").find((line) => line.includes("const hc="));
    const grainBlock = sharedSky.match(/\{const N=256,[\s\S]*?\n x\.putImageData[^\n]+\}/)?.[0];
    ok(copyLine && grainBlock, "the shared sky's optional hero-menu copies are isolated for testing");
    const target = { style: {}, getContext: () => ({ drawImage() {} }) };
    const skyCv = { ...target, width: 800, height: 600 };
    vm.runInNewContext(copyLine, { W: 1000, H: 800, skyCv, $: (q) => q === "#twin-cv" ? target : null });
    ok(true, "a page without the hero-menu canvas still draws the shared sky");
    const grains = { "#grain": { style: {} }, "#twin-grain": { style: {} } };
    const canvas = { getContext: () => ({ createImageData: () => ({ data: new Uint8ClampedArray(4) }), putImageData() {} }), toDataURL: () => "grain" };
    vm.runInNewContext(grainBlock.replace("const N=256", "const N=1"), { document: { createElement: () => canvas }, $: (q) => grains[q] || null });
    eq(grains["#grain"].style.backgroundImage, "url(grain)", "a page without the hero-menu grain still paints its shared grain");
  }
  assert.throws(() => sharedBlock(base, "missing")); n++;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dawn-lead-"));
  fs.mkdirSync(path.join(tmp, "assets", "fonts"), { recursive: true });
  for (const f of fs.readdirSync(path.join(ROOT, "assets", "fonts"))) if (f.startsWith("commissioner")) fs.writeFileSync(path.join(tmp, "assets", "fonts", f), "");
  fs.mkdirSync(path.join(tmp, "data"));
  fs.copyFileSync(path.join(ROOT, "data", "np-report.md"), path.join(tmp, "data", "np-report.md"));
  fs.copyFileSync(path.join(ROOT, "data", "polls.json"), path.join(tmp, "data", "polls.json"));
  const built = fs.readFileSync(buildDawn({ root: tmp, assets: A }).leaders, "utf8");
  fs.rmSync(tmp, { recursive: true, force: true });
  ok(!/\{\{[A-Za-z:]+\}\}/.test(built), "every placeholder filled");
  eq(JSON.parse(built.match(/<script id="dawn-data" type="application\/json">(.*?)<\/script>/s)[1]).asOf, L0.asOf, "its data parses");
  const js = built.slice(built.lastIndexOf("<script>") + 8, built.lastIndexOf("</script>"));
  new vm.Script(js); n++;
  ok(built.includes(leadersHead(L0).head) && built.includes(leadersDek(L0)), "the head and dek are today's rules");
  ok(built.includes(favHead(L0).head) && built.includes(favDek(L0)) && /id="fav-svg"/.test(built), "the favourability chart and its words");
  eq((built.match(/data-win aria-label/g) || []).length, 3, "three charts, a window each");
  ok(built.indexOf('id="ratings-svg"') < built.indexOf('id="ppm-svg"') && built.indexOf('id="ppm-svg"') < built.indexOf('id="fav-svg"'), "preferred PM sits between job performance and favourability");
  ok(built.includes(ppmHead(L0)) && built.includes(ppmDek(L0)), "the preferred-PM words");
  ok(built.includes("function windowedChart("), "each chart its own window");
  ok(indexed(built), "indexed under its own address");
  ok(built.includes("const POLLS_HREF='../polls/'"), "its dots open the polls page");
  ok(built.includes("tip.addEventListener('mousedown',e=>e.preventDefault());"), "the readout's link survives its own press");
  ok(built.includes("direct:true};") && built.includes("q:'?facet=leaders'"), "a pressed dot opens its poll on the Leaders view");
  const rows = new Set(JSON.parse(fs.readFileSync(path.join(A, "dawn-polls.json"), "utf8")).polls.map((p) => p.k));
  ok(L0.polls.concat(L0.fav.polls, L0.ppm.polls).every((p) => rows.has(p.k)), "every rating dot this term has a row in the polls table");
  ok(/<div class="cols still" id="pv"/.test(built) && /\.cl-bar\{/.test(built) && built.includes("r.style.transform=`translateX("), "the hero is a column chart that trades places sideways");
  for (const f of ["template.html", "template-polls.html", "template-next.html"]) ok(/href="(\.\.\/)?leadership-ratings\/">leadership ratings</.test(fs.readFileSync(path.join(HERE, "dawn", f), "utf8")), `${f}'s menu lists the page`);
}
/* the mood */
{
  const M0 = JSON.parse(fs.readFileSync(path.join(A, "dawn-mood.json"), "utf8")), copy = () => JSON.parse(JSON.stringify(M0));
  const data = fs.readFileSync(path.join(A, "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8");
  const grabM = (name) => JSON.parse(data.match(new RegExp(`const ${name} = (.*);\n`))[1]);
  const dir = grabM("directionNow"), tg = grabM("trustGov"), W = M0.weeks.length - 1;
  eq(r1(M0.right.v[W]), dir.right, "today's right direction is the site's");
  eq(r1(M0.wrong.v[W]), dir.wrong, "today's wrong track is the site's");
  eq(M0.unsure[W], dir.unsure, "today's unsure is the site's");
  eq(M0.trust.now.v, tg.model.now.v, "today's trust is the site's");
  eq(M0.life.now.v, grabM("lifeSat").model.now.v, "today's life satisfaction is the site's");
  const lf = copy(); lf.life.now = { v: 6.3, lowest: null, election: { date: "2025-05-03", chg: -0.12, sig: false }, year: { chg: -0.12, sig: false } };
  lf.life.latestPrint = { ym: "2026-06", v: 6.22, lowest: true };
  eq(lifeHead(lf), "Australians rate their lives 6.3 out of 10", "no superlative the model doesn't carry");
  ok(lifeDek(lf).includes("Not significantly changed since just after the May 2025 election."), "no change claimed inside the interval");
  ok(lifeDek(lf).endsWith("printed 6.22 in June 2026, the lowest of any wave on file."), "ANUpoll's own low is its prints'");
  lf.life.latestPrint.lowest = false; lf.life.now.lowest = { since: "2020-04" }; lf.life.now.election = { date: "2025-05-03", chg: -0.3, sig: true };
  eq(lifeHead(lf), "Australians rate their lives 6.3 out of 10, the lowest since April 2020", "the model's own superlative");
  ok(lifeDek(lf).includes("Down 0.30 points since just after the May 2025 election.") && lifeDek(lf).endsWith("in June 2026."), "a significant fall is named, and no low claimed");
  eq(M0.weeks[0], M0.election.date, "the weeks open on polling day");
  for (const k of ["right", "wrong"]) ok(M0[k].v.length === M0.weeks.length && M0[k].v.every((v, i) => M0[k].lo[i] <= v && v <= M0[k].hi[i]), `${k}: a figure a week, inside its interval`);
  ok(M0.weeks.every((w, i) => Math.abs(M0.right.v[i] + M0.wrong.v[i] + M0.unsure[i] - 100) < 0.2), "the bar's three parts make the whole every week");
  ok(M0.polls.every((p) => p.m >= M0.election.date && p.r > 0 && p.w > 0) && M0.pastPolls.every((p) => p[0] < M0.election.date), "the dots divide at the election");
  /* the heads: plain fractions, and a superlative only when the line bears it out */
  eq(plainShare(62), "More than three in five"); eq(plainShare(58.9), "Almost three in five"); eq(plainShare(25.2), "About one in four"); eq(plainShare(50.1), "About half of");
  const top = copy(); top.wrong.v = top.wrong.v.map(() => 55); top.right.v = top.right.v.map(() => 30); top.wrong.v[W] = 62;
  eq(moodHead(top), "More than three in five say Australia is on the wrong track, the most this term", "today's is the term's highest");
  top.wrong.v[3] = 63;
  eq(moodHead(top), "More than three in five say Australia is on the wrong track", "a higher week drops the claim");
  const sunny = copy(); sunny.right.v = sunny.right.v.map(() => 70); sunny.right.v[W] = 58; sunny.wrong.v = sunny.wrong.v.map(() => 30);
  eq(moodHead(sunny), "Almost three in five say Australia is heading in the right direction", "the right direction ahead");
  const t = copy(); t.trust.now = { v: 26, low2020: null, year: { chg: -1, sig: false } };
  eq(trustHead(t), "Fewer than three in ten Australians say people in government can be trusted to do the right thing");
  for (const [v, w] of [[27.4, "Fewer than three in ten"], [25, "Fewer than three in ten"], [24.9, "More than two in ten"], [30.4, "About three in ten"], [29.6, "About three in ten"], [32, "More than three in ten"], [4, "Fewer than one in ten"], [7, "Fewer than one in ten"]]) eq(tenthShare(v), w, "trust in tenths at " + v);
  ok(trustDek(t).endsWith("Not significantly changed on a year earlier."), "no change claimed inside the interval");
  t.trust.now = { v: 26, low2020: { since: "2020-01" }, year: { chg: 5.25, sig: true } };
  ok(trustHead(t).endsWith(", the lowest since January 2020"), "the model's own superlative");
  ok(trustDek(t).endsWith("Up 5.3 points on a year earlier."), "a significant rise is named");
  /* the built page */
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dawn-mood-"));
  fs.mkdirSync(path.join(tmp, "assets", "fonts"), { recursive: true });
  for (const f of fs.readdirSync(path.join(ROOT, "assets", "fonts"))) if (f.startsWith("commissioner")) fs.writeFileSync(path.join(tmp, "assets", "fonts", f), "");
  fs.mkdirSync(path.join(tmp, "data"));
  fs.copyFileSync(path.join(ROOT, "data", "np-report.md"), path.join(tmp, "data", "np-report.md"));
  fs.copyFileSync(path.join(ROOT, "data", "polls.json"), path.join(tmp, "data", "polls.json"));
  const built = fs.readFileSync(buildDawn({ root: tmp, assets: A }).mood, "utf8");
  fs.rmSync(tmp, { recursive: true, force: true });
  ok(!/\{\{[A-Za-z:]+\}\}/.test(built), "mood: every placeholder filled");
  ok(!built.includes('id="range-label"') && !built.includes("$('#range-label')"), "mood: no right-aligned intervals/since-2025 label");
  const moodData = JSON.parse(built.match(/<script id="dawn-data" type="application\/json">(.*?)<\/script>/s)[1]);
  eq(moodData.asOf, M0.asOf, "mood: its data parses");
  const guide = built.match(/<dialog class="q-panel" id="questions-life".*?<\/dialog>/s)[0];
  const sections = guide.split('<section class="q-survey">').slice(1);
  const part = (house) => sections.find((x) => x.startsWith("<h3>" + house)) || "";
  ok(part("Buchanan and Cantril tension study (1948)").includes("1–3 scale: 1948, 2.02 (6.68 out of 10)"), "mood: the 1948 three-category reading is listed with the archive's conversion");
  ok(part("Australian Unity / Deakin (phone)").includes("June 2024, 75"), "mood: the 2024 phone sample is listed");
  ok(part("Australian Unity / Deakin (online)").includes("June 2024, 67.7"), "mood: and the parallel online sample beside it");
  ok(part("HILDA").includes("2001, 7.95") && part("Scanlon").includes("July 2024, 6.8."), "mood: HILDA and Scanlon are listed with their readings");
  ok(sections.every((x) => /In the line\.|Not in the line\./.test(x)) && sections.filter((x) => x.includes(">In the line.")).map((x) => x.slice(4, x.indexOf("</h3>"))).join() === "ANUpoll,ABS General Social Survey", "mood: the guide says which surveys are in the line");
  ok(!/chart reading|DemosAU/i.test(guide), "mood: no chart readings or index scores beside 0-10 means");
  eq(moodData.life.months[0][4], "2019-10", "historical dots do not extend the fitted line");
  eq(moodData.lifeHistory, undefined, "mood: no older survey is drawn on the life chart");
  ok(built.includes("const lifeFirst=LF.months[0][0];") && !/LF\.scanlon\.(filter|map)/.test(built), "mood: All opens where the line does");
  ok(built.includes("let HILDA=false;") && !/color:'var\(--(alp|lnp|grn|on)\)'[^\n]*(HILDA|lifeKeys)/.test(built), "mood: HILDA is off until asked, and wears no party's colour");
  new vm.Script(built.slice(built.lastIndexOf("<script>") + 8, built.lastIndexOf("</script>"))); n++;
  eq(moodDek(), "% saying the country is heading in the right direction and % saying it is on the wrong track", "the owner's wording, no start date");
  ok(built.includes(`<p class="dek" id="direction-dek">${moodDek()}</p>`), "the direction subtitle is that sentence and nothing after it");
  ok([moodHead(M0), moodDek(), trustHead(M0), trustDek(M0), lifeHead(M0), lifeDek(M0)].every((w) => built.includes(w)), "mood: its words are today's rules");
  ok(built.includes('id="life-svg"') && built.includes("wLife=windowedChart"), "mood: life satisfaction has its own chart window");
  eq((built.match(/aria-checked="true" data-smooth hidden/g) || []).length, 4, "all four long-series mood charts have a default-on display smoother");
  ok(built.includes("let SMOOTH=true;") && !built.includes("/*{{SHARED:smoothing}}*/"), "mood reuses the vote page's display smoother and default");
  eq((built.match(/S\.govShade=1/g) || []).length, 3, "direction, trust and life satisfaction opt into retained government shading under long-window events");
  for (const id of ["direction", "trust", "life", "cohesion"]) {
    ok(built.includes('aria-controls="questions-' + id + '"') && built.includes('<dialog class="q-panel" id="questions-' + id + '"'), "mood: question link opens the guide for " + id);
  }
  ok(built.includes('class="seg" role="radiogroup" aria-label="Cohesion measure"'), "mood: cohesion uses the Dawn segmented control");
  ok(built.includes("S.events=winEvents("), "mood: every long-range mood view has event data, including cohesion's all-history view");
  ok(built.includes("S.govs&&(!evs.length||S.govShade)"), "the shared renderer can preserve government fills under event rules");
  ok(built.includes("if(evs.length&&!S.evRich)B.forEach(v=>v.nm='')"), "government names yield to event names, save where a scene gives both their own rows");
  ok(indexed(built), "mood: indexed under its own address");
  ok(built.includes("direct:true};") && built.includes("q:'?facet=direction'"), "mood: a pressed dot opens its poll on the Direction view");
  const rows = new Set(JSON.parse(fs.readFileSync(path.join(A, "dawn-polls.json"), "utf8")).polls.map((p) => p.k));
  ok(M0.polls.every((p) => (p.k ? rows.has(p.k) : p.h === "Ipsos" || p.h === "McKinnon" || p.h === "ANUpoll")), "mood: only Ipsos, McKinnon and ANUpoll, which the polls table doesn't carry, have no row");
  ok(/class="md-bar"[^>]*><i class="y"><\/i><i class="u"><\/i><i class="n"><\/i><\/div>/.test(built) && /\.md-bar\{[^}]*border-radius:999px;overflow:hidden/.test(built), "the hero is one rounded bar: right, unsure, wrong");
  ok(/--yes:#0b8f8c;--no:#8e1f41;--neu:#a7a2ae/.test(built), "turquoise, burgundy and grey");
  for (const f of ["template.html", "template-polls.html", "template-next.html", "template-leaders.html"]) ok(/href="(\.\.\/)?mood\/">mood</.test(fs.readFileSync(path.join(HERE, "dawn", f), "utf8")), `${f}'s menu lists the mood page`);
}
/* past cycles */
{
  const C0 = JSON.parse(fs.readFileSync(path.join(A, "dawn-cycles.json"), "utf8")), N = cycleNow(C0);
  const data = fs.readFileSync(path.join(A, "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8");
  const defs = JSON.parse(data.match(/const CYCLE_DEFS = (.*);\n/)[1]), site = defs.find((c) => c.current), cur = C0.terms.find((x) => x.current);
  const last = (a) => a[a.length - 1];
  for (const k of ["tpp", "primary", "oppr"]) eq(cur[k][N], r1(last(site[k]) - site[k][0]), `this term's ${k} change is the site's`);
  eq(cur.net[N], last(site.net), "this term's net approval is the site's");
  eq(cur.oppnet[N], last(site.oppnet), "this term's opposition leader net approval is the site's");
  eq(cur.ppmm[N], last(site.ppmm), "this term's preferred-PM lead is the site's");
  /* week by week to the day */
  ok(C0.days.every((d, i) => (i < N ? d === 7 * i : d >= 7 * (i - 1) && d < 7 * i + 1)), "a point a week, the last at the day this term has reached");
  eq(C0.days[N], Math.round((Date.parse(C0.asOf.slice(0, 10)) - Date.parse(C0.election.date)) / 864e5), "that day is the newest poll's");
  ok(C0.terms.every((x) => ["tpp", "primary", "oppr", "net", "ppmm", "oppnet"].every((k) => x[k].length === C0.days.length)), "every term on the same grid");
  ok(C0.terms.filter((x) => !x.current).every((x) => ["tpp", "primary", "oppr", "net", "ppmm", "oppnet"].every((k) => {
    const line = C0.tail.terms[x.year]?.[k];
    return Array.isArray(line) && (line.length === 0 || line.length === C0.tail.days.length);
  })), "all six measures, including 2PP, carry a full-term tail");
  eq(C0.tail.terms[cur.year], undefined, "the current term has no figures beyond today");
  const pastTppTail = C0.tail.terms[2022].tpp;
  eq(pastTppTail.length, C0.tail.days.length, "the last completed term's 2PP tail uses the full grid");
  ok(pastTppTail.some((v) => v != null) && pastTppTail.at(-1) == null, "the 2PP line continues to the last term's close, then stops");
  const t49 = C0.terms.find((x) => x.year === 1949), t72 = C0.terms.find((x) => x.year === 1972);
  ok(t49.primary[N] == null && t72.primary[N] == null, "a term that had ended has no figure");
  const t74 = C0.terms.find((x) => x.year === 1974);
  eq(t74.govLead, "Whitlam", "a vote line is the elected government's, not the caretaker's");
  ok(t74.brk.net.length >= 1, "a line breaks where the leader changes");
  eq(cycleChapeau(C0), C0.months + " months in:", "said in whole months");
  /* every branch of the rank */
  const mk = (vals, now, key = "primary") => ({ months: 18, days: [0, 7], terms: [...vals.map((v, i) => ({ base: { primary: 100, tpp: 100, oppr: 100 }, year: 1990 + 3 * i, govLead: "L" + i, pm: "L" + i, oppParty: "O" + i, oppLeader: "O" + i, [key]: [0, v] })), { base: { primary: 100, tpp: 100, oppr: 100 }, year: 2025, current: 1, govLead: "Now", pm: "Now", oppParty: "Opp", [key]: [0, now] }] });
  const line = (vals, now, key) => cycleRankLine(cycleRank(mk(vals, now, key), key || "primary"));
  eq(line([1, -2, 3, 0], -5), "Worst on record, back to 1990");
  eq(line([-9, 2, 1, 0], -5), "Worst since 1990 (L0)");
  eq(line([-9, 2, 1, 0, 3, 4, -6], -5), "Second worst since 1990 (L0)", "only the last term was worse since then");
  eq(line([1, 2, 3, 0, -6], -5), "Second worst on record, back to 1990");
  eq(line([-9, -8, -7, 1], -5), "4th worst of 5 terms");
  eq(line([-9, 2], 1.5), "No decline", "a vote that rose is unranked");
  eq(line([-9, 20, 30, 10], 4, "net"), "Worst since 1990 (L0)", "a leader figure ranks whatever its sign");
  eq(line([-5, 2, 3, 4], -5), "Worst since 1990 (L0)", "a tie counts against this term");
  eq(cycleHead(mk([1, 2, 3], -5), "primary", "points"), "No government on record has lost this much primary vote 18 months in", "the record head");
  eq(cycleHead(mk([1, 2, 3], -5, "tpp"), "tpp", "points"), "No government on record has lost this much two-party-preferred vote 18 months in");
  eq(cycleHead(mk([1, 2, 3], 2, "tpp"), "tpp", "points"), "The government’s two-party-preferred vote has not fallen since the election, 18 months in");
  eq(cycleHead(mk([1, 2, 3], -5, "tpp"), "tpp"), "No government on record has lost a larger share of its two-party-preferred vote 18 months in");
  eq(cycleHead(mk([1, 2, 3], -5), "primary"), "No government on record has lost a larger share of its primary vote 18 months in", "the primary charts open on the share");
  eq(cycleHead(mk([1, 2, 3, -5], -5), "primary"), "Only one government on record has lost a larger share of its primary vote 18 months in", "the second-place headline uses larger too");
  eq(cycleHead(mk([-9, 2, 1, 0], -5), "primary", "points"), "Not since L0’s 1990 term has a government lost this much primary vote 18 months in");
  eq(cycleHead(mk([-9, 2, 1, 0], -5), "primary"), "Not since L0’s 1990 term has a government lost this large a share of its primary vote 18 months in");
  eq(cycleHead(mk([-9, 2, 1, 0, -6], -5, "net"), "net"), "Only one prime minister since L0’s 1990 term has been rated lower 18 months in");
  eq(cycleHead(mk([-9, 2, 1, 0], 2), "primary"), "The government’s primary vote has not fallen since the election, 18 months in");
  /* 10 points from 50 is a smaller share than 8 from 32 */
  const two = mk([-10, 2, 1], -8);
  two.terms[0].base = { primary: 50 }; two.terms[3].base = { primary: 32 };
  eq(cycleRankLine(cycleRank(two, "primary", "points")), "Worst since 1990 (L0)", "in points the bigger fall is worse");
  eq(cycleRankLine(cycleRank(two, "primary")), "Worst on record, back to 1990", "as a share the smaller start loses more");
  ok(cycleDek(two, "primary").endsWith(". L0’s 1990 term lost more points by this stage, but from a larger starting vote."), "the share dek names a term that lost more points");
  ok(!cycleDek(two, "primary", "points").includes("starting vote"), "and the points dek has no need to");
  eq(cycleHead(mk([-9, 2, 1, 0], -5, "oppnet"), "oppnet"), "Not since O0’s 1990 term has an opposition leader been rated this low 18 months in");
  eq(cycleMode("net") + cycleMode("tpp") + cycleMode("ppmm"), "pointssharepoints", "the three vote measures open as shares, the leader measures stay in points");
  for (const k of ["primary", "tpp", "oppr"]) {
    ok(C0.terms.every((x) => x[k][N] == null || x.base[k] > 0), `${k}: every term read has its starting vote`);
    eq(r1(cur.base[k]), r1(site[k][0]), `this term's ${k} starting vote is the site's`);
  }
  for (const k of ["primary", "tpp", "net", "ppmm", "oppr", "oppnet"]) {
    const lit = cycleLit(C0, k), prev = C0.terms.filter((x) => !x.current).slice(-1)[0], r = cycleRank(C0, k);
    ok(lit[0] === cur.year && lit.includes(prev.year) && (!r.W || lit.includes(r.W.year)) && lit.length === 5 && new Set(lit).size === 5, `${k}: this term, last term and the one the rank names are brought out`);
  }
  eq(CYCLE_STATS.map((x) => x.key).join(), "tpp,primary,net,ppmm,oppr,oppnet", "the hero's six figures");
  /* the built page */
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dawn-cyc-"));
  fs.mkdirSync(path.join(tmp, "assets", "fonts"), { recursive: true });
  for (const f of fs.readdirSync(path.join(ROOT, "assets", "fonts"))) if (f.startsWith("commissioner")) fs.writeFileSync(path.join(tmp, "assets", "fonts", f), "");
  fs.mkdirSync(path.join(tmp, "data"));
  fs.copyFileSync(path.join(ROOT, "data", "np-report.md"), path.join(tmp, "data", "np-report.md"));
  fs.copyFileSync(path.join(ROOT, "data", "polls.json"), path.join(tmp, "data", "polls.json"));
  const built = fs.readFileSync(buildDawn({ root: tmp, assets: A }).cycles, "utf8");
  fs.rmSync(tmp, { recursive: true, force: true });
  ok(!/\{\{[A-Za-z:]+\}\}/.test(built), "cycles: every placeholder filled");
  for (const script of built.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) if (!script[1].includes("application/json") && script[2].trim()) { new vm.Script(script[2]); n++; }
  ok(built.includes(cycleStatsHtml(C0)) && built.includes(cycleChapeau(C0)) && ["primary", "tpp", "net", "ppmm", "oppr", "oppnet"].every((k) => built.includes(cycleHead(C0, k)) && built.includes(cycleDek(C0, k))), "cycles: its words are today's rules");
  const order = ["primary", "tpp", "net", "ppmm", "oppr", "oppnet"].map((k) => built.indexOf(`id="${k}-svg"`));
  ok(order.every((v, i) => v > 0 && (!i || v > order[i - 1])), "the six panels in order");
  ok(indexed(built), "cycles: indexed under its own address");
  eq((built.match(/class="seg cy-mode"/g) || []).length, 3, "all three vote charts carry the share-of-starting-vote / points switch");
  const PG = JSON.parse(built.match(/<script id="dawn-data" type="application\/json">(.*?)<\/script>/s)[1]), V = PG.views;
  eq(PG.lit.tpp.join(), cycleLit(C0, "tpp").join(), "the 2PP chart opens with the terms its rank names");
  for (const k of ["primary", "tpp", "oppr"]) for (const m of ["share", "points"]) ok(V[k][m].head === cycleHead(C0, k, m) && V[k][m].dek === cycleDek(C0, k, m) && V[k][m].lit.join() === cycleLit(C0, k, m).join(), `${k} ${m}: the switch's words and terms`);
  const weekly = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "vote-history-weekly.json"), "utf8")), model = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "vote-history-model.json"), "utf8"));
  eq(weekly.input, model.input, "the weekly history is built from the same inputs as the monthly model");
  for (const f of ["template.html", "template-polls.html", "template-next.html", "template-leaders.html", "template-mood.html"]) ok(/href="(\.\.\/)?past-cycles\/">past cycles</.test(fs.readFileSync(path.join(HERE, "dawn", f), "utf8")), `${f}'s menu lists past cycles`);
}
/* poll disagreement */
{
  const P = disagreeData(A), E = engine(A);
  /* the figures are the main site's own: its engine, read straight */
  const last = (rows) => rows[rows.length - 1];
  for (const s of P.spread.primary.concat(P.spread.twopp).filter((x) => x.id !== "split")) {
    const want = E.AP.discord(s.id).filter((d) => d.sigma != null).pop(), got = last(s.m);
    ok(Math.abs(got[1] - want.sigma) < 0.006 && Math.abs(got[2] - want.floor) < 0.006, `${s.name}: the site's spread and chance floor`);
  }
  for (const [key, view, onM, pub] of [["split", "split"], ["tpp-lnp-imp", "tpp", false, false], ["tpp-on-pub", "tpp", true, true], ["lnp", "lnp", true, false], ["grn", "grn", true, false]]) {
    const story = E.AP.leanStory(view, !!onM, !!pub);
    eq(P.leans[key].head, story.head, `${key}: the site's lean head`);
    eq(P.leans[key].rows.length, E.AP.leanRows(E.AP.leanKey(view, !!onM, !!pub)).length, `${key}: every pollster the site lists`);
  }
  /* the split: One Nation's lean less the Coalition's, and its own spread */
  const HL = E.AP.leanSeries();
  for (const r of P.hero) eq(r.v, last(HL.split[r.h]).v, `${r.h}: the split lean`);
  ok(P.hero.every((r, i) => !i || P.hero[i - 1].v >= r.v), "the opening panel runs widest towards One Nation first");
  const sp = P.spread.primary.find((x) => x.id === "split"), sum = P.spread.primary.find((x) => x.id === "rd_right");
  ok(sp && sp.m.length && last(sp.m)[2] > last(sum.m)[2], "the split's sampling floor is a difference's, wider than the sum's");
  /* the multinomial variance of the difference, checked by hand on one poll's shares */
  const a = 0.25, b = 0.22, F = { onp: 1, lnp: -1, alp: 0, grn: 0, oth: 0 }, shares = { alp: 28, lnp: 22, onp: 25, grn: 13, oth: 12 };
  const e1 = Object.entries(F).reduce((t, [k, v]) => t + (shares[k] / 100) * v, 0), e2 = Object.entries(F).reduce((t, [k, v]) => t + (shares[k] / 100) * v * v, 0);
  ok(Math.abs((e2 - e1 * e1) - (a + b - (a - b) ** 2)) < 1e-12, "the swapped table gives the difference's variance");
  ok(P.record && P.record.parties.grn.every((r) => !r.sig || r.p < 0.05), "an election-record lean is called only when its test passes");
  /* the words */
  const row = (h, ...vals) => ({ h, s: vals.map((v, i) => ["2025-0" + (6 + i), v]) });
  const six = (a, b, c) => ({ hero: [row("A", a[0], b[0], c[0]), row("B", a[1], b[1], c[1]), ...["C", "D", "E", "F"].map((h) => row(h, 0, 0, 0))] });
  eq(splitHead(six([1, -1], [2, -2], [2, -2])), "Pollsters are further apart on the split than in June");
  eq(splitHead(six([1, -1], [4, -4], [2.5, -1.5])), "Pollsters are further apart on the split than in June, though closer than at July’s peak");
  eq(splitHead(six([3, -3], [2, -2], [1, -1])), "Pollsters are closer on the split than in June");
  eq(splitHead(six([1, -1], [1, -1], [1.3, -1.1])), "Pollsters are about as far apart on the split as in June", "under a point is no change");
  eq(splitChapeau(P), splitMonths(P).slice(-1)[0].gap.toFixed(1) + " points apart:");
  const fake = (spl, other) => ({ siteHead: "The site’s head", spread: { primary: [{ id: "split", m: [["2026-11", ...spl]] }, { id: "p_lnp", m: [["2026-11", ...other]] }, { id: "rd_right", m: [["2026-11", 1.5, 1.5]] }] } });
  eq(spreadHead(fake([3, 2], [2, 1.5])), "Pollsters differ most on One Nation v the Coalition", "the split leads when it is furthest beyond chance in points");
  eq(spreadHead(fake([2.2, 2], [3, 1.5])), "The site’s head", "else the main site's");
  eq(spreadHead(fake([2.2, 2], [1.5, 1.5])), "The site’s head", "a split within chance is never headlined");
  ok(!spreadDek(fake([3, 2], [2, 1.5])).includes("combined"), "the combined vote is mentioned only when it too is beyond chance");
  /* the built page */
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dawn-dis-"));
  fs.mkdirSync(path.join(tmp, "assets", "fonts"), { recursive: true });
  for (const f of fs.readdirSync(path.join(ROOT, "assets", "fonts"))) if (f.startsWith("commissioner")) fs.writeFileSync(path.join(tmp, "assets", "fonts", f), "");
  fs.mkdirSync(path.join(tmp, "data"));
  fs.copyFileSync(path.join(ROOT, "data", "np-report.md"), path.join(tmp, "data", "np-report.md"));
  fs.copyFileSync(path.join(ROOT, "data", "polls.json"), path.join(tmp, "data", "polls.json"));
  const built = fs.readFileSync(buildDawn({ root: tmp, assets: A }).disagree, "utf8");
  fs.rmSync(tmp, { recursive: true, force: true });
  ok(!/\{\{[A-Za-z:]+\}\}/.test(built), "disagreement: every placeholder filled");
  new vm.Script(built.slice(built.lastIndexOf("<script>") + 8, built.lastIndexOf("</script>"))); n++;
  ok([splitHead(P), splitDek(P), spreadHead(P), spreadDek(P), splitChapeau(P)].every((w) => built.includes(w)), "disagreement: its words are today's rules");
  ok(!/class="pd still"/.test(built) && /class="pdl still" id="pv"/.test(built), "the opening table doesn't take the votes page's .pd styles");
  ok(/--cy7:/.test(built), "the pollsters' line colours are defined here");
  ok(indexed(built), "disagreement: indexed under its own address");
  for (const f of ["template.html", "template-polls.html", "template-next.html", "template-leaders.html", "template-mood.html", "template-cycles.html"]) ok(/href="(\.\.\/)?poll-disagreement\/">poll disagreement</.test(fs.readFileSync(path.join(HERE, "dawn", f), "utf8")), `${f}'s menu lists poll disagreement`);
}
/* polls vs results: the main site's How the final polls have done */
{
  const M = await import("./dawn/results-data.mjs");
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(A, "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8"), ctx);
  const SRC = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "polls.json"), "utf8"));
  const SIZES = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "final-poll-sizes.json"), "utf8"));
  const BASES = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "final-poll-bases.json"), "utf8"));
  const LINKS = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "final-poll-links.json"), "utf8"));
  const METHODS = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "final-poll-methods.json"), "utf8"));
  const STATES = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "state-final-elections.json"), "utf8"));
  const VIC = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "vic-polls.json"), "utf8"));
  const D = ctx.window.AUSPOL, P = M.resultsData(D, SRC, SIZES, BASES, LINKS, METHODS, STATES, VIC), R = P.readings.pub, S = D.accuracy;
  /* the record (accuracy.mjs) holds back an election's published average when any final poll gave no two-party figure;
     the page averages the ones that did, so the two agree wherever the record has an average (test-results-misses.mjs) */
  for (const c of R.cycles) { const s = S.cycles.find((q) => q.year === c.year); ok(s.err == null || (c.err === s.err && c.mean === s.mean && c.oneWay === s.sameSide), `results ${c.year}: the average is the record's`); }
  for (const c of P.readings.imp.cycles) { const s = S.cycles.find((q) => q.year === c.year); ok(c.err === s.errImp && c.mean === s.meanImp && c.oneWay === s.sameSideImp, `results ${c.year}: and on last-election flows`); }
  eq(P.readings.imp.meanAbs, S.meanAbsImp, "results: the average miss on last-election flows is the record's");
  const measured = S.cycles.filter((c) => c.houses.some((h) => h.alp2pp != null));
  eq(R.cycles.length, measured.length, "results: every election with a two-party figure");
  eq(R.polls, measured.reduce((t, c) => t + c.houses.filter((h) => h.alp2pp != null).length, 0), "results: every final poll with a two-party figure");
  ok(R.high + R.low <= R.polls && R.cycles.every((c, i) => !i || c.year < R.cycles[i - 1].year), "results: newest first");
  ok(R.cycles.every((c) => !c.oneWay || c.houses.length > 1), "results: one poll is never all one way");
  ok(R.current.length === R.cycles[0].houses.length && R.repeat.every((f) => f.n > 1), "results: the last election's list holds every pollster scored in it, and the other every one with two elections");
  /* the heads' rules */
  /* a record is its misses, election by election; a place is claimed only past a paired test on the elections shared */
  const f = (name, ...errs) => ({ name, n: errs.length, miss: errs.reduce((t, e) => t + Math.abs(e), 0) / errs.length, s: errs.map((e, i) => [2025 - 3 * i, e]) });
  const good = f("A", 1, -1.1, .9, 1), mid = f("B", 2, 2.2, -2, 2.1), bad = f("C", 4, -4.1, 4.2, 4);
  ok(M.closerThan(good, mid) && !M.closerThan(mid, good), "results: a steady gap over four shared elections is past chance, one way only");
  ok(!M.closerThan(f("A", 1, 1), f("B", 3, 3)), "results: two shared elections can't tell two pollsters apart");
  ok(!M.closerThan(f("A", 1, 3, 1), f("B", 3, 1, 2)), "results: nor can a gap that comes and goes");
  eq(M.pollsterHead([good, mid, bad]), "A has come closest; C has missed by most", "results: both ends, tested");
  eq(M.pollsterHead([good, mid, bad, f("Y", 5)]), "A has come closest", "results: a lone election listed further out ends the claim of most");
  eq(M.pollsterHead([f("Y", .2), good, mid, bad]), "C has missed by most", "results: or of closest");
  eq(M.pollsterHead([f("A", 1, 1), f("B", 3, 3)]), "A has the smallest average miss, but not by more than chance", "results: a lead that can't be tested is not called closest");
  eq(M.pollsterHead([f("A", 1, 1), f("B", 1, 1.04), f("C", 3, 3)]), "A and B have the smallest average miss, but not by more than chance", "results: level to the tenth share a place");
  eq(M.pollsterHead([f("Y", 1), f("A", 1, 1.02), f("B", 3, 3)]), "No pollster’s record stands apart", "results: nor is a lead named that a lone election prints level with");
  eq(M.pollsterHead([f("A", 1, 1), f("B", 1, -1)]), "No pollster’s record stands apart", "results: all level");
  eq(M.pollsterHead([f("A", 1, 1)]), "How each pollster has done", "results: one record ranks nothing");
  const cyc = (year, err, oneWay, n = 2) => ({ year, err, oneWay, houses: Array.from({ length: n }, () => ({ err })) });
  const rd = (...cycles) => ({ meanAbs: 1, cycles });
  eq(M.recordHead(rd(cyc(2025, -2, true), cyc(2022, 1, true))), "The final polls’ average has missed by 1.0 point an election, in both directions", "results: both ways");
  eq(M.recordHead(rd(cyc(2025, -2, true), cyc(2022, 1, false))), "The final polls’ average has missed by 1.0 point an election", "results: one way alone");
  eq(M.recordDek(rd(cyc(2025, -2, true), cyc(2022, 1, true))), "In 2025 all two pollsters understated Labor, by 2.0 points on average; in 2022 all two overstated it.", "results: the dek's two elections");
  eq(M.recordDek(rd(cyc(2025, -2, false))), "In 2025 the final polls’ average understated Labor by 2.0 points.", "results: a split field");
  eq(M.recordDek(rd(cyc(2025, .01, false))), "In 2025 the final polls’ average matched the result.", "results: on the result");
  /* each final poll's primaries: found for every poll the record scores, and the same poll */
  const PR = P.primaries;
  eq(PR.length, S.cycles.length, "primaries: every election");
  eq(PR.reduce((t, c) => t + c.rows.length, 0), S.cycles.reduce((t, c) => t + c.houses.length, 0), "primaries: every final poll, including primary-only waves");
  for (const c of PR) {
    const acc = S.cycles.find((q) => q.year === c.year);
    ok(c.tpp === acc.result && c.rows.every((x) => acc.houses.some((h) => h.firm === x.firm && h.date === x.date && h.alp2pp === x.tpp.pub[0])), `primaries ${c.year}: the record's own polls`);
    ok(c.rows.every((x, i) => (!i || !!c.rows[i - 1].partial < !!x.partial || (!!c.rows[i - 1].partial === !!x.partial && c.rows[i - 1].avg <= x.avg)) && x.v.alp > 0 && x.v.lnp > 0), `primaries ${c.year}: both majors, closest first, with a poll that printed only those two last`);
    /* a total far from 100 would mean the wrong row, or a party dropped from it */
    ok(c.rows.every((x) => {
      const t = M.PRIM.reduce((a, k) => a + (x.v[k] || 0), 0);
      if (x.partial) return x.v.oth === null && x.und === null && t < 98;
      if (!x.und) return t >= 98 && t <= 102;
      if (x.base === "A" || (!x.base && !x.sourcedUnd)) return Math.abs(t + x.und - 100) < 0.02;
      const rounding = x.base === "R" ? 1.01 : 0.11;
      return Math.abs(t - 100) < rounding;
    }), `primaries ${c.year}: each poll adds up, with explicit excluded/redistributed shares and rounding not double-counted`);
  }
  const primary90 = PR.find((c) => c.year === 1990);
  eq(primary90.rows.length, 4, "1990: all four sourced final primary tables");
  /* only Saulwick's last-night poll prints a two-party figure (SMH 24 Mar 1990 p1: Labor 53.6, Lib/Nat 46.4);
     the other three finals are primaries only, and none is given one from flows */
  ok(primary90.rows.filter((r) => r.firm !== "Saulwick").every((r) => [...r.tpp.pub, ...r.tpp.imp].every((v) => v === null)), "1990: no published or implied 2PP is invented for the three primary-only finals");
  eq(primary90.rows.find((r) => r.firm === "Saulwick").tpp.pub[0], 53.6, "1990 Saulwick: the printed two-party figure is carried");
  ok(primary90.rows.every((r) => r.und === null && (/19900701-1\.pdf$/.test(r.url) || (r.firm === "Saulwick" && r.url === "https://auspoltracker.com/poll-articles/Saulwick_SMH_1990-03-24_page-1.pdf"))), "1990: no invented undecided share; the source table or Saulwick's verified self-hosted report is linked");
  ok(primary90.rows.every((r) => r.modeTier === (r.firm === "Saulwick" ? "stated" : "era")), "1990: sources support Saulwick's exact mode while the others remain era-only");
  eq(primary90.rows.find((r) => r.firm === "Roy Morgan").mode, "Face-to-face and telephone", "1990 Morgan: preserve the nearby wave's mixed mode rather than claim telephone only");
  for (const [firm, alp, lnp, oth, field] of [
    ["Roy Morgan", 40, 42, 18, "23 Mar"], ["AGB McNair", 42, 41, 17, "22 Mar"],
    ["Saulwick", 40, 39, 20, "23 Mar"], ["Newspoll", 41.5, 39.5, 19, "20–22 Mar"],
  ]) {
    const r = primary90.rows.find((q) => q.firm === firm);
    eq(r?.v.alp, alp, `1990 ${firm}: printed Labor primary`);
    eq(r?.v.lnp, lnp, `1990 ${firm}: printed Coalition primary`);
    eq(r?.v.oth, oth, `1990 ${firm}: Democrats plus Others retained in the comparison`);
    eq(r?.field, field, `1990 ${firm}: sourced fieldwork dates`);
    eq(r?.n, firm === "Saulwick" ? 2000 : null, `1990 ${firm}: no unsourced exact sample invented`);
  }
  const newspaper90 = primary90.rows.find((r) => r.firm === "Newspoll");
  eq(newspaper90.nText, "almost 2,000", "1990 Newspoll: approximate sample stays textual");
  eq(newspaper90.n, null, "1990 Newspoll: almost 2,000 does not become a false exact n or margin");
  const s = primary90.rows.find((r) => r.firm === "Saulwick");
  eq(Object.values(s.v).reduce((t, v) => t + (v || 0), 0), 99, "1990 Saulwick: preserve its documented printed total, without inventing a missing point");
  const score90 = S.cycles.find((c) => c.year === 1990);
  ok(score90.houses.filter((h) => h.firm !== "Saulwick").every((h) => h.alp2pp === null && h.err === null && h.alp2ppImp === null), "1990: the primary-only finals keep null two-party score fields");
  const sScore90 = score90.houses.find((h) => h.firm === "Saulwick");
  ok(sScore90.alp2pp === 53.6 && sScore90.err === 3.7 && sScore90.primaryOnly === false, "1990 Saulwick: scored on its printed 53.6 against the 49.9 count");
  ok(score90.mean === null && score90.err === null, "1990: the record holds back a field average from one house of four");
  const board90 = R.cycles.find((c) => c.year === 1990);
  ok(board90 && board90.houses.length === 1 && board90.houses[0].firm === "Saulwick" && board90.mean === 53.6 && board90.err === 3.7 && !board90.oneWay && board90.without.length === 3, "1990: the scoreboard holds the one printed figure, at its own miss and not at zero, and names the three finals without one");
  const count = M.primaryResult({ alp: 40, lnp: 40, grn: 10, onp: 4, oth: 6 });
  eq(M.primaryRow({ alp: 42, lnp: 38, grn: 10, onp: null, oth: 10 }, count).miss.oth, 0, "primaries: One Nation the poll left in its others is scored against the count's with them");
  eq(M.primaryRow({ alp: 42, lnp: 38, grn: 10, onp: 3, oth: 7 }, { ...count, onp: null, oth: 10 }).miss.oth, 0, "primaries: and the other way round");
  eq(M.primaryRow({ alp: 40, lnp: 40, grn: null, onp: null, oth: 9, dlp: 5, dem: 6 }, count).v.oth, 20, "primaries: the DLP and Democrats are in Other");
  eq(M.primaryResult({ alp: 50, lnp: 45, grn: 0, onp: 0, oth: 5 }).grn, null, "primaries: no vote, no column");
  const short = M.primaryRow({ alp: 36, lnp: 36, grn: 9, onp: 3.6, oth: 5.4 }, count);
  ok(short.und === 10 && short.miss.alp === 0 && short.v.alp === 36, "primaries: undecided shared out to score, printed as published");
  ok(short.sharedOut === true && M.primaryRow({ alp: 40, lnp: 40, grn: 10, onp: 4, oth: 6 }, count).sharedOut === false, "primaries: the row says whether scoring shared anything out");
  const row = (firm, alp, lnp) => ({ firm, miss: { alp, lnp, grn: null, onp: null, oth: 0 } });
  eq(M.primaryHead(2000, [row("A", .5, -.5), row("B", .2, -.2)]), "In 2000 the final polls’ average was within a point on every primary vote", "primaries: all close");
  eq(M.primaryHead(2000, [row("A", -3, 1), row("B", -2, -1)]), "In 2000 both final polls understated Labor’s vote, by 2.5 points on average", "primaries: one way");
  eq(M.primaryHead(2000, [row("A", 4, 1), row("B", -1, 0), row("C", 3, 0)]), "In 2000 the final polls’ biggest primary miss was on Labor: 2.0 points too high on average", "primaries: mixed");
  eq(M.primaryHead(2000, [row("A", 1, -3)]), "In 2000 A’s final poll missed most on the Coalition, by 3.0 points", "primaries: a lone poll");
  eq(M.primaryHead(2000, [row("A", .5, -.9)]), "In 2000 A’s final poll was within a point on every primary vote", "primaries: a lone poll close");
  /* the five error measures, checked by hand on a two-party case: a poll at 60-40 of a 50-50 count */
  const two = M.errorsOf({ alp: 60, lnp: 0, grn: null, onp: null, oth: 40 }, { alp: 50, lnp: 0, grn: null, onp: null, oth: 50 }, ["alp", "oth"]);
  ok(two.mis === 10 && two.mae === 10 && two.rmse === 10 && two.max === 10, "errors: ten points moved");
  ok(Math.abs(two.kl - 100 * (0.5 * Math.log(0.5 / 0.6) + 0.5 * Math.log(0.5 / 0.4))) < 1e-4, "errors: the count's divergence from the poll, times 100");
  const same = M.errorsOf({ alp: 36, lnp: 36, grn: 9, onp: 3.6, oth: 5.4 }, count, M.PRIM);
  ok(same.mis === 0 && same.rmse === 0 && Math.abs(same.kl) < 1e-9, "errors: undecided shared out, a matching poll scores nothing");
  eq(M.errorsOf({ alp: 0, lnp: 50, grn: null, onp: null, oth: 50 }, { alp: 10, lnp: 45, grn: null, onp: null, oth: 45 }, ["alp", "lnp", "oth"]).kl, null, "errors: no divergence from a share of nothing");
  eq(M.errorParties([{ v: { alp: 1, lnp: 1, grn: 1, onp: null, oth: 1 } }], count).join(), "alp,lnp,grn,oth", "errors: a party a poll left unnamed is in Other");
  for (const c of PR) for (const x of c.rows) {
    const e = x.err;
    ok(e.mae <= e.rmse + 1e-3 && e.rmse <= e.max + 1e-3 && e.max <= e.mis + 1e-3 && Math.abs(e.mis - (e.mae * c.errParties.length) / 2) < 1e-3 && e.kl >= -1e-9, `errors ${c.year} ${x.firm}: the measures keep their order`);
  }
  /* state tabs: the same final-poll rule and error measures, but primary votes only */
  eq(Object.keys(P.statePrimaries).join(), "vic2026,sa2026", "states: the two requested elections, in tab order");
  const vic26 = P.statePrimaries.vic2026, sa26 = P.statePrimaries.sa2026;
  for (const c of [vic26, sa26]) {
    ok(c.state && c.id.endsWith("2026") && c.year === 2026 && c.tpp === null && c.agg === null, `${c.id}: primary-only state comparison`);
    ok(c.rows.length === new Set(c.rows.map((r) => r.firm)).size, `${c.id}: one final poll per house`);
    ok(c.rows.every((r) => (Date.parse(c.date) - Date.parse(r.date)) / 86400000 >= 0 && (Date.parse(c.date) - Date.parse(r.date)) / 86400000 <= 14), `${c.id}: every poll is within the standard 14-day window`);
    ok(c.rows.every((r) => [...r.tpp.pub, ...r.tpp.imp].every((v) => v === null) && /^https:\/\//.test(r.url)), `${c.id}: no invented 2PP, and every poll is sourced`);
  }
  eq(vic26.rows.length, 9, "Vic 2026: the nine final statewide readings");
  eq(vic26.result.alp, 17.9315, "Vic 2026: Labor's VEC-count share");
  eq(vic26.result.lnp, 35.2814, "Vic 2026: Liberal plus National, not just the Liberals");
  eq(vic26.result.oth, 11.2867, "Vic 2026: every independent and other minor party in Other");
  const undVic = (firm) => vic26.rows.find((r) => r.firm === firm);
  eq(undVic("Newspoll").und, 2, "Vic Newspoll: its published 2% residual undecided exclusion is explicit");
  eq(undVic("Newspoll").base, "D+L", "Vic Newspoll: leaners first, remaining undecided excluded");
  eq(undVic("DemosAU/Premier National").und, 7, "Vic DemosAU: the report's 7% undecided exclusion is not lost");
  ok(undVic("YouGov").und === null && undVic("Resolve").und === null, "Vic: no residual percentage is invented for a release without one");
  ok(sa26.rows.every((r) => r.und === (r.firm === "Fox & Hedgehog" ? 5 : null)), "SA: the one reported undecided share is carried, and the rest stay unknown, never inferred from the rounded totals");
  eq(undVic("Newspoll").sampleEff, 1130, "Vic Newspoll: the linked statement's effective n reaches its row");
  eq(undVic("DemosAU/Premier National").sampleEff, 1321, "Vic DemosAU: its effective sample is not its raw sample");
  eq(undVic("Agenda C Synesis/Antenna").sampleEff, 1381, "Vic Agenda C: the published effective sample is retained");
  eq(undVic("YouGov").sampleEff, null, "Vic YouGov: no effective sample is inferred from its raw count");
  eq(sa26.rows.find((r) => r.firm === "DemosAU/Ace Strategies").sampleEff, 836, "SA DemosAU: the methodology statement's 836 effective sample reaches the row");
  const vyg = vic26.rows.find((r) => r.firm === "YouGov");
  ok(vyg, "Vic 2026: YouGov's published statewide topline is included");
  ok(!vic26.rows.some((r) => /MRP/i.test(r.firm)), "Vic 2026: no MRP model is a labelled poll row");
  eq([vyg.v.alp, vyg.v.lnp, vyg.v.grn, vyg.v.onp, vyg.v.oth].join(), "20,31,16,21,13", "Vic YouGov: published statewide figures, not Jackman's seat-weighted MRP estimates");
  eq(vyg.n, 3890, "Vic YouGov: the first release's sample, not the later seat-model release");
  ok(vyg.methodEvidence.includes("not its seat-level MRP"), "Vic YouGov: its Details panel distinguishes topline from seat projections");
  eq(sa26.rows.length, 5, "SA 2026: Resolve is not missed by a four-house press summary");
  eq(sa26.rows.map((r) => r.firm).sort().join(), "DemosAU/Ace Strategies,Fox & Hedgehog,Newspoll,Resolve,YouGov", "SA 2026: all five final houses");
  near(sa26.result.lnp, 212551 * 100 / 1115864, 0.0001, "SA 2026: enough precision to avoid double-rounding Liberal 19.048%");
  near(sa26.result.lnp, 19.0481, 0.00001, "SA 2026: the page's one-decimal result is 19.0, not 19.1");
  const officialSa = JSON.parse(fs.readFileSync(path.join(ROOT, "map", "data", "data-sa26.json"), "utf8")).agg.AUS;
  eq(STATES.sa2026.resultVotes.formal, officialSa.formal, "SA 2026: formal count matches the electoral map's ECSA source");
  for (const k of M.PRIM) eq(STATES.sa2026.resultVotes[k], k === "oth" ? officialSa.prim.ind + officialSa.prim.oth : officialSa.prim[k], `SA 2026 ${k}: vote total matches the electoral map's ECSA source`);
  ok(sa26.rows.find((r) => r.firm === "Resolve").mode === "Interactive AI voice" && sa26.rows.find((r) => r.firm === "Resolve").methodEvidence.includes("experimental"), "SA Resolve: its experimental method stays explicit");
  eq([vic26, sa26].every((c) => M.PRIM.reduce((t, k) => t + c.result[k], 0) > 99.95 && M.PRIM.reduce((t, k) => t + c.result[k], 0) < 100.05), true, "states: result shares total 100 aside from stored rounding");
  const picks = M.statePolls({ date: "2026-11-28" }, [
    { firmRaw: "Old", fwEnd: "2026-11-13" }, { firmRaw: "Repeat", fwEnd: "2026-11-22" },
    { firmRaw: "Repeat", fwEnd: "2026-11-25" }, { firmRaw: "Other (MRP)", fwEnd: "2026-11-27" },
    { firmRaw: "YouGov (MRP)", fwEnd: "2026-11-23" }, { firmRaw: "Future", fwEnd: "2026-11-29" },
  ]);
  eq(picks.map((p) => p.firmRaw).join(), "Repeat,YouGov (MRP)", "state final picks: last per house inside the window, with YouGov's statewide wave but no other MRP");
  eq(picks[0].fwEnd, "2026-11-25", "state final picks: source order cannot supersede the later wave");
  const methodOf = (year, firm) => PR.find((c) => c.year === year)?.rows.find((r) => r.firm === firm);
  eq(new Set(METHODS.polls.map((s) => `${s.year}|${s.firm.toLowerCase().replace(/[^a-z]/g, "")}`)).size, METHODS.polls.length, "methods: each year and pollster has one record, never first duplicate wins");
  for (const m of METHODS.polls) {
    const r = methodOf(m.year, m.firm);
    ok(r && /^https?:\/\/\S+$/.test(m.methodUrl || m.usualMethodSource) && !(m.methodUrl && m.usualMethodSource) && m.evidence && (!m.modeTier || ["stated", "era"].includes(m.modeTier)) && (!m.samplingTier || ["stated", "era"].includes(m.samplingTier)), `methods ${m.year} ${m.firm}: located with evidence and finite evidence tiers`);
    if (r) {
      if (m.usualMethodSource) ok(!r.methodUrl && !r.methodLinks.length, `methods ${m.year} ${m.firm}: another poll's document is never linked as this one's`);
      eq(r.mode, m.mode, `methods ${m.year} ${m.firm}: interview mode reaches the row`);
      eq(r.weighting ?? null, m.weighting ?? null, `methods ${m.year} ${m.firm}: weighting reaches the row`);
      ok(!/CATI|CAWI|IVR|panel/i.test(m.mode || ""), `methods ${m.year} ${m.firm}: the mode is in the polls table's plain vocabulary`);
      eq(r.sampling ?? null, m.sampling ?? null, `methods ${m.year} ${m.firm}: selection design reaches the row`);
      ok((!!r.modeTier) === !!r.mode, `methods ${m.year} ${m.firm}: the mode evidence tier matches discovery`);
      ok((!!r.samplingTier) === !!r.sampling, `methods ${m.year} ${m.firm}: the selection tier matches discovery`);
      eq(r.sampleEff ?? null, m.sampleEff ?? null, `methods ${m.year} ${m.firm}: published effective sample reaches the row only where supplied`);
      eq(r.sampleEffQuote ?? null, m.sampleEffQuote ?? null, `methods ${m.year} ${m.firm}: its evidence stays with it`);
    }
  }
  eq(PR.flatMap((c) => c.rows).length, METHODS.polls.length, "methods: every final poll has a method record");
  eq(PR.flatMap((c) => c.rows).filter((r) => !r.mode).map((r) => `${r.firm} ${PR.find((c) => c.rows.includes(r)).year}`).join(","), "McNair Anderson 1984,Spectrum 1984,McNair Anderson 1980,Saulwick 1980,Saulwick 1977,McNair Anderson 1977,ANOP 1977,McNair Anderson 1975,Saulwick 1975", "methods: each house whose report omits interview mode remains explicitly unknown");
  eq(methodOf(2013, "Roy Morgan").mode, "SMS, online, and telephone", "methods: Morgan 2013's three channels are not collapsed into a sampling design");
  eq(methodOf(2013, "Roy Morgan").sampling, null, "methods: Morgan 2013 explicitly leaves selection unstated");
  eq(methodOf(2019, "Ipsos").mode, "Telephone", "methods: Ipsos 2019 does not inherit the 2022 or 2025 online arm");
  eq(methodOf(2019, "Ipsos").sampling, "Quota sample from random digit dialling of landline and mobile numbers", "methods: Ipsos 2019 distinguishes RDD from its quota design");
  eq(methodOf(1946, "Roy Morgan").samplingTier, "era", "methods: the early Gallup quota design is clearly named as era evidence");
  eq(methodOf(2016, "Newspoll").sampling, "Online panel and random digit dialling", "methods: Newspoll 2016 preserves the split between its panel and RDD sampling arms");
  eq(methodOf(2016, "ReachTEL").samplingTier, "stated", "methods: ReachTEL's exact-wave random number/respondent wording is not watered down to era");
  const templateSrc = fs.readFileSync(path.join(ROOT, ".build", "dawn", "template-results.html"), "utf8"), methodScript = templateSrc.slice(templateSrc.indexOf("const pvIndex={}"), templateSrc.indexOf("function primaryTable("));
  const methodCtx = { esc: (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c]) };
  const run = (fn, row, year) => vm.runInNewContext(`${methodScript}\n${fn}(ROW, YEAR)`, { ...methodCtx, ROW: row, YEAR: year });
  for (const [year, filename] of [[1998, "Newspoll_TheAustralian_1998-10-03_page-1.pdf"], [2001, "Newspoll_WeekendAustralian_2001-11-10_page-1_text.pdf"], [2001, "Newspoll_WeekendAustralian_2001-11-10_preferences-pollsters-page-22.pdf"], [2001, "Newspoll_TheAustralian_2002-07-02_page-2.pdf"], [2004, "Newspoll_WeekendAustralian_2004-10-09_page-1_text.pdf"], [2007, "Newspoll_WeekendAustralian_2007-11-24_page-1_text.pdf"], [2010, "Newspoll_WeekendAustralian_2010-08-21_page-1_text.pdf"]]) {
    const r = methodOf(year, "Newspoll"), panel = run("methodPanel", r, year);
    ok(fs.readFileSync(path.join(ROOT, articlePath(filename))).subarray(0, 5).toString("ascii") === "%PDF-", `sources: Newspoll ${year}'s ${filename} is a real saved PDF`);
    ok(r.methodLinks.some((q) => q.url.endsWith(`/poll-articles/${filename}`)) && panel.includes(filename), `sources: Newspoll ${year}'s self-hosted PDF ${filename} reaches its Details-panel links`);
    ok(r.methodLinks.every((q) => q.label.includes("NewsBank text PDF")), `sources: Newspoll ${year}'s text exports are distinguished from photographic page scans`);
  }
  eq(methodOf(2010, "Newspoll").n, 2507, "sources: the original 2010 article's differing sample wording doesn't silently replace main's n");
  ok(run("methodPanel", methodOf(2010, "Newspoll"), 2010).includes("reports 2,500"), "sources: the 2010 sample-wording discrepancy is explicit beside the retained 2,507 sample");
  const bulletin83 = "https://nla.gov.au/nla.obj-1604878659";
  for (const [firm, n, field, mode] of [["Spectrum", null, "2 Mar", "Telephone"], ["McNair Anderson", null, "3–4 Mar", "Telephone"]]) {
    const r = methodOf(1983, firm);
    eq(r.n, n, `1983 ${firm}: the Bulletin comparison does not replace the dated row's sample`);
    eq(r.mode, mode, `1983 ${firm}: the published mode is not assigned from a different wave`);
    eq(r.field, field, `1983 ${firm}: the newspaper's own fieldwork dates`);
    ok(r.methodLinks.some((q) => q.url === bulletin83 && q.label.includes("15 Mar 1983")) && run("methodPanel", r, 1983).includes(bulletin83), `1983 ${firm}: the Bulletin's post-election comparison reaches its Details panel`);
  }
  const spectrum83 = methodOf(1983, "Spectrum");
  eq(spectrum83.mode, "Telephone", "1983 Spectrum: the Bulletin supports telephone as a mode");
  eq(spectrum83.modeTier, "stated", "1983 Spectrum: the Bulletin calls the 2 March poll a telephone survey");
  eq(spectrum83.n, null, "1983 Spectrum: no sample is printed for the 2 March poll, and the 27 February one is not borrowed");
  eq(spectrum83.field, "2 Mar", "1983 Spectrum: the Age dates the last poll to Wednesday night");
  ok(spectrum83.sampling === null && spectrum83.weighting === null, "1983 Spectrum: the later report supplies no selection design or weighting");
  ok(spectrum83.methodEvidence.includes("conducted on 2 March") && spectrum83.methodEvidence.includes("ALP 52, L-NCP 42"), "1983 Spectrum: the dated telephone report and its figures are documented");
  ok(spectrum83.methodLinks.some((q) => q.url === bulletin83 && q.label.includes("2 Mar Spectrum")), "1983 Spectrum: the Bulletin evidence is explicitly linked in its Details panel");
  ok(methodOf(1983, "McNair Anderson").methodEvidence.includes("ALP 51, L-NCP 43"), "1983: McNair Anderson's distinct Bulletin primaries are also preserved, not averaged with the SMH figures");
  const smhFile = "Saulwick_SMH_1990-03-24_page-1.pdf", smhUrl = `https://auspoltracker.com/poll-articles/${smhFile}`;
  ok(fs.readFileSync(path.join(ROOT, articlePath(smhFile))).subarray(0, 5).toString("ascii") === "%PDF-", "sources: the recovered 1990 SMH file is a real saved PDF");
  const saul90 = methodOf(1990, "Saulwick"), saulPanel = run("methodPanel", saul90, 1990);
  eq(saul90.n, 2000, "sources: Saulwick 1990 records the report's exact 2,000, not a rounded or prior-wave sample");
  eq(saul90.mode, "Telephone", "sources: Saulwick 1990's exact-wave report establishes telephone");
  eq(saul90.modeTier, "stated", "sources: Saulwick 1990 is no longer qualified as era-only telephoning");
  eq(saul90.field, "23 Mar", "sources: the last-night report preserves Saulwick's 23 March fieldwork");
  eq(saul90.v.alp + saul90.v.lnp + saul90.v.oth, 99, "1990: Saulwick's published 99 total is retained, including its 15-point Democrat share");
  eq(saul90.und, null, "1990: Saulwick's missing undecided point is never inferred from the 99");
  ok(saul90.sampling === null && saul90.weighting === null, "1990: sample and interview mode do not supply missing selection or weighting details");
  ok(saulPanel.includes("<b>Fieldwork:</b> 23 Mar") && saulPanel.includes("<b>Sample:</b> n = 2,000") && saulPanel.includes("<b>Interview mode:</b> Telephone"), "sources: the exact Saulwick 1990 sample and fieldwork reach its details panel");
  ok(saulPanel.includes(smhUrl) && saul90.methodLinks.some((q) => q.url === smhUrl && q.label.includes("NewsBank text PDF")), "sources: Saulwick 1990's self-hosted text PDF reaches its details panel");
  const morgan90 = methodOf(1990, "Roy Morgan");
  eq(morgan90.n, null, "1990: the conflicting Morgan reports are not used to invent a sample");
  eq(morgan90.modeTier, "era", "1990: Morgan's mixed mode remains era-only despite the contemporary conflicting reports");
  ok(morgan90.methodEvidence.includes("21–22 March telephone fieldwork") && morgan90.methodEvidence.includes("39.5"), "1990: Morgan's differing contemporary fieldwork and primaries remain documented");
  ok(morgan90.methodLinks.some((q) => q.url === smhUrl && q.label.includes("21–22 Mar Morgan") && q.label.includes("NewsBank text PDF")), "sources: the 1990 Morgan contradiction cites the same saved SMH page");
  ok(PR.find((c) => c.year === 1990).avg.tpp.pub.every((v) => v === null) && PR.find((c) => c.year === 1990).rows.filter((r) => r.firm !== "Saulwick").every((r) => [...r.tpp.pub, ...r.tpp.imp].every((v) => v === null)), "1990: the election result is never turned into a two-party poll or poll average");
  const ageFile93 = "RoyMorgan_TheAge_1993-03-13_page-1.pdf";
  for (const [year, firm, filename] of [[1993, "Roy Morgan", ageFile93], [1993, "Saulwick", ageFile93], [1996, "AGB McNair", "AGBMcNair_TheAge_1996-03-02_page-1.pdf"], [1998, "Quadrant", "Quadrant_CanberraTimes_1998-10-02_page-11.pdf"], [1998, "Quadrant", "Quadrant_CourierMail_1998-10-01_page-1.pdf"]]) {
    const r = methodOf(year, firm), panel = run("methodPanel", r, year);
    ok(fs.readFileSync(path.join(ROOT, articlePath(filename))).subarray(0, 5).toString("ascii") === "%PDF-", `sources: ${firm} ${year}'s local newspaper text PDF is a real saved PDF`);
    ok(r.methodLinks.some((q) => q.url.endsWith(`/poll-articles/${filename}`) && q.label.includes("NewsBank text PDF")) && panel.includes(filename), `sources: ${firm} ${year}'s saved newspaper text PDF reaches its details panel`);
  }
  const morgan93 = methodOf(1993, "Roy Morgan");
  eq(morgan93.field, "10–11 Mar", "sources: the 1993 Age front page dates Morgan's final wave to 10–11 March");
  eq(morgan93.n, null, "sources: the 1993 fieldwork evidence does not invent Morgan's sample size");
  ok(morgan93.methodEvidence.includes("10–11 March") && morgan93.methodLinks.some((q) => q.url.endsWith(`/poll-articles/${ageFile93}`) && q.label.includes("final-wave dates")), "sources: Morgan's contemporaneous date evidence and link agree");
  const saul93 = methodOf(1993, "Saulwick");
  eq(saul93.field, "12 Mar", "sources: the additional Saulwick source does not shift its stated final-day fieldwork");
  eq(saul93.n, 1000, "sources: the distinct Age report does not replace the SMH sample of 1,000");
  eq(saul93.v.alp, 46, "1993: Saulwick's stored primary remains 46, matching both contemporary front pages");
  eq(saul93.v.lnp, 44, "1993: Saulwick's stored Coalition primary remains 44, with the undecided discrepancy documented separately");
  ok(saul93.methodEvidence.includes("6% couldn't say") && saul93.methodEvidence.includes("46/44 primary split matches the SMH table") && saul93.undText.includes("about 8%"), "1993: the shared primary split and differing undecided readings remain explicit rather than being reconciled silently");
  const mcnair96 = methodOf(1996, "AGB McNair");
  eq(mcnair96.field, "26–29 Feb", "1996: AGB McNair's four-night aggregate remains distinct from the separate last-night report");
  eq(mcnair96.n, 3000, "1996: the separate n=1,525 last-night report never replaces the aggregate sample");
  eq(mcnair96.nApprox, true, "1996: AGB McNair's nearly-3,000 wording stays approximate");
  eq(mcnair96.nText, "nearly 3,000", "1996: the exact approximate wording survives the added source");
  ok(mcnair96.methodEvidence.includes("last-night poll of 1,525") && mcnair96.methodEvidence.includes("not transferred to the four-night aggregate"), "1996: the supplementary Age sample is explicitly a separate reading");
  const quadrant98 = methodOf(1998, "Quadrant");
  eq(quadrant98.n, null, "1998: the new original-paper reports still do not invent Quadrant's sample size");
  eq(quadrant98.und, null, "1998: the extra reports supply neither a numerical undecided share nor a residual inference");
  eq(quadrant98.field, "30 Sep–1 Oct", "1998: the later-row fieldwork is not replaced by the earlier 28–29 September report");
  eq(Object.values(quadrant98.v).filter(Number.isFinite).reduce((sum, n) => sum + n, 0), 102, "1998: the new comparisons leave the retrospective 102-point primary total untouched");
  ok(quadrant98.methodEvidence.includes("Labor 43, Coalition 41") && quadrant98.methodEvidence.includes("Morgan's retrospective 42/42"), "1998: both Quadrant figures remain distinct instead of being harmonised");
  ok(quadrant98.methodEvidence.includes("28–29 September") && quadrant98.methodEvidence.includes("Labor 51 / Coalition 49"), "1998: the Courier-Mail period and published two-party figure are preserved");
  const quadrants98 = JSON.parse(fs.readFileSync(path.join(ROOT, "data/polls.json"), "utf8")).cyclePolls["1998"], olderQ98 = quadrants98.find((r) => r.firm === "Quadrant" && r.date === "1998-09-29");
  eq(olderQ98.alp, 43, "1998: the Courier-Mail primary maps to the pre-existing 29 September wave's ALP 43");
  eq(olderQ98.lnp, 41, "1998: the same older wave already holds the Coalition 41 from the original article");
  eq(olderQ98.tpp_alp, 51, "1998: the older row already carries the original Labor 51 on two-party");
  eq(olderQ98.tpp_lnp, 49, "1998: the original Coalition 49 is retained on two-party rather than inventing an undecided split");
  const old46 = methodOf(1946, "Roy Morgan"), oldPanel = run("methodPanel", old46, 1946);
  ok(oldPanel.includes("<h4>Gallup (Roy Morgan), 1946</h4>") && oldPanel.includes("<b>Fieldwork:</b>") && oldPanel.includes("<b>Interview mode:</b> Face-to-face (typical)") && oldPanel.includes("<b>Sampling:</b> Quota sample (typical)") && oldPanel.includes("<b>Weighting:</b> not stated") && oldPanel.includes("href=") && oldPanel.includes("Tap anywhere to close"), "methods: the Details panel holds fieldwork, mode, sampling, and weighting, early data qualified as typical, linked to evidence");
  const old54 = methodOf(1954, "Roy Morgan");
  eq(old54.n, 2000, "sample: Morgan 1954's nearly-2,000 count is represented as 2,000 for calculation");
  eq(old54.nApprox, true, "sample: the 2,000 value stays explicitly approximate, not a claim of an exact reported n");
  eq(old54.moe.alp, M.moeOf(old54.share.alp, 2000), "moe: Morgan 1954's approximately 2,000 interviewees give a numeric margin on the same normalised share used for scoring");
  ok(run("methodPanel", old54, 1954).includes("<b>Sample:</b> n ≈ 2,000"), "sample: Morgan 1954 displays n approximately 2,000");
  eq(old54.nText, "nearly 2,000", "sample: the source's approximate interview-count wording remains in the evidence record");
  ok(run("undCell", { und: null, base: "F" }).includes("<b>0</b>") && run("undCell", { und: null, base: "D" }).includes("–") && run("undCell", { und: 5, base: "D+L" }).includes("<b>5</b>") && !run("undCell", { und: 5 }).includes("<small>"), "undecided column: a forced choice reads 0%, an unknown share stays a dash, the column holds only the share");
  ok(run("undFact", { und: null, base: "F", basePhrase: "No undecided (choice forced)" })[1].startsWith("0%") && run("undFact", { und: null })[1].startsWith("not published"), "undecided: its handling sits in the Details panel");
  const demoPanel = run("methodPanel", methodOf(2025, "DemosAU"), 2025);
  ok(demoPanel.includes("<b>Effective sample:</b> n = 2,871") && demoPanel.includes("Effective sample size after weighting 2,871"), "federal details show its reported effective sample with the statement's evidence");
  ok(!run("methodPanel", methodOf(2025, "Resolve"), 2025).includes("<b>Effective sample:</b>"), "federal details invent no effective sample for a house that filed none");
  const spectralPanel = run("methodPanel", methodOf(2025, "Spectre"), 2025);
  ok(spectralPanel.includes("<b>Interview mode:</b> Online") && spectralPanel.includes("<b>Sampling:</b> Online panel") && spectralPanel.includes("Dynata"), "methods: an unsupported mode/vendor class is never filled by inference");
  ok(run("detailsButton", { firm: "DemosAU" }, { id: "2025", year: 2025 }).includes('data-k="2025|DemosAU"') && run("detailsButton", { firm: "DemosAU" }, { id: "2025", year: 2025 }).includes("<span class=\"pd-b\">More details</span>"), "methods: each pollster gets a Details button");
  ok(run("detailsButton", { firm: "DemosAU" }, { id: "vic2026", year: 2026 }).includes('data-k="vic2026|DemosAU"') && run("detailsButton", { firm: "DemosAU" }, { id: "sa2026", year: 2026 }).includes('data-k="sa2026|DemosAU"'), "methods: same-year state details cannot collide");
  const tpl = fs.readFileSync(path.join(ROOT, ".build", "dawn", "template-results.html"), "utf8");
  ok(tpl.includes("Fieldwork ${r.field}") && tpl.includes('class="poll-fw nb"') && /@media\(min-width:760px\)\{[^@]*?\.pv-tbl \.poll-fw,\.pv-tbl \.pd-b\{display:inline\}\.pv-tbl \.pd-s\{display:none\}\}/.test(tpl) && !tpl.includes("mcol"), "methods: fieldwork keeps the first column on big screens, labelled; there is no method column");
  ok(tpl.includes("pop.hidden=false") && tpl.includes("Escape") && tpl.includes(".pm-pop{position:fixed;inset:0"), "methods: the Details panel opens on the screen and a tap or Escape closes it");
  const er = (firm, mis, mae, rmse, max, kl, maeSd = 0.05) => ({ firm, err: { mis, mae, rmse, max, kl, maeSd } });
  /* Misallocated and MAE always agree on the order, so the head goes by the one, and calls nothing closest that sampling error could explain */
  eq(M.errorHead(2000, [er("A", 1, 1, 1, 1, 1), er("B", 2, 2, 2, 2, 2)]), "In 2000 A’s final poll was closest, with 1.0% of the vote with the wrong party", "errors: one poll leads");
  eq(M.errorHead(2000, [er("A", 1, 1, 3, 3, 3), er("B", 2, 2, 1, 1, 1)]), "In 2000 A’s final poll was closest, with 1.0% of the vote with the wrong party", "errors: the other three measures don't outvote it");
  eq(M.errorHead(2000, [er("A", 1, 1, 1, 1, 1), er("B", 1.01, 1.01, 2, 2, 2)]), "In 2000 both final polls put 1.0% of the vote with the wrong party", "errors: two polls, level as printed");
  eq(M.errorHead(2000, [er("A", 1, 1, 1, 1, 1), er("B", 1.01, 1.01, 2, 2, 2), er("C", 3, 3, 3, 3, 3)]), "In 2000 A and B were closest, with 1.0% of the vote with the wrong party", "errors: level as printed is joint");
  eq(M.errorHead(2000, [er("A", 1, 1, 1, 1, 1), er("B", 1, 1, 2, 2, 2), er("C", 1, 1, 3, 3, 3), er("D", 3, 3, 3, 3, 3)]), "In 2000 no one final poll came closest", "errors: three level");
  eq(M.errorHead(2000, [er("A", 3.44, 1, 1, 1, 1)]), "In 2000 A’s final poll put 3.4% of the vote with the wrong party", "errors: a lone poll");
  eq(M.errorLeaders([er("A", 1.95, 1, 1, 1, 1), er("B", 2.04, 2, 2, 2, 2)]).join(","), "A,B", "errors: the same half-tie rule ranks and prints");
  eq(M.errorHead(2000, [er("A", 1.95, 1, 1, 1, 1), er("B", 2.04, 2, 2, 2, 2)]), "In 2000 both final polls put 2.0% of the vote with the wrong party", "errors: both half-ties print 2.0");
  eq(M.errorHead(1974, []), "In 1974 no final poll reported enough party votes to score", "errors: a set with only partial polls has no error leader");
  /* sampling error: each poll's own sample and the share it found */
  near(M.moeOf(50, 1000), 3.0996, 1e-3, "moe: 50% on 1,000 is the familiar 3.1");
  near(M.moeOf(6.5, 1368), 1.3064, 1e-3, "moe: a small share on its own poll's sample");
  ok(M.moeOf(33, 4100) < M.moeOf(33, 1000) && M.moeOf(6, 1500) < M.moeOf(30, 1500), "moe: shrinks with the sample, grows with the share");
  eq(M.moeOf(33, null), null, "moe: no sample size, no margin");
  eq(M.moeOf(null, 1000), null, "moe: no share, no margin");
  eq(M.errorHead(2000, [er("A", 1, 1, 1, 1, 1, 0.5), er("B", 2, 2, 2, 2, 2, 0.5)]), "In 2000 A’s final poll was nearest, but not by more than sampling error", "errors: a lead inside the noise is not closest");
  eq(M.errorHead(2000, [er("A", 1, 1, 1, 1, 1, null), er("B", 2, 2, 2, 2, 2)]), "In 2000 A’s final poll was nearest, with 1.0% of the vote with the wrong party", "errors: untestable lead is only nearest");
  ok(/can’t be tested/.test(M.errorDek([er("A", 1, 1, 1, 1, 1, null), er("B", 2, 2, 2, 2, 2)])) && !/can’t be tested/.test(M.errorDek([er("A", 1, 1, 1, 1, 1), er("B", 2, 2, 2, 2, 2)])), "errors: the dek says when the test could not be run");
  /* the sizes file: every entry is a real final poll, with a source */
  for (const s of SIZES.polls) {
    const c = PR.find((q) => q.year === s.year), r = c && c.rows.find((x) => x.firm.toLowerCase().replace(/[^a-z]/g, "") === s.firm.toLowerCase().replace(/[^a-z]/g, ""));
    ok(r && Number.isInteger(s.n) && s.n >= 500 && s.source.length > 0, `sizes ${s.year} ${s.firm}: a final poll in the table, an integer n, a source`);
    if (r) eq(r.n, s.n, `sizes ${s.year} ${s.firm}: carried to the row`);
  }
  /* the pollster names: an exact-poll release or citation where the record has one */
  const linked = PR.flatMap((c) => c.rows).filter((r) => r.url);
  eq(linked.length, 103, "links: every final poll has a source, including closing 1943 and 1955");
  eq(PR.reduce((n, c) => n + c.rows.filter((r) => !r.url).length, 0), 0, "links: no final poll remains unlinked");
  eq(PR.flatMap((c) => c.rows.filter((r) => !r.url).map((r) => `${c.year}|${r.firm}`)).join(","), "", "links: only rows without defensible exact-wave evidence stay unlinked");
  eq(PR.find((c) => c.year === 1993).rows.find((r) => r.firm === "AGB McNair").url, "https://auspoltracker.com/poll-articles/AGB-McNair_TheAge_1993-03-13_page-1.pdf", "links: AGB's exact-wave Age scan is archived locally, not a credential-gated viewer URL");
  eq(LINKS.polls.find((s) => s.year === 1993 && s.firm === "AGB McNair").corroboration, "https://www.afr.com/politics/pilloried-mackerras-proved-the-poll-star-19930316-k5chz", "links: AGB's AFR corroboration stays with the archived source");
  ok(PR.every((c) => c.rows.every((r) => r.url == null || /^https?:\/\/\S+$/.test(r.url))), "links: annotated source notes never become a href");
  eq(PR.find((c) => c.year === 2025).rows.find((r) => r.firm === "DemosAU").url, "https://demosau.com/wp-content/uploads/2025/05/DemosAU-Report-Final-Poll-May-2025-Australian-Election-1.pdf", "links: DemosAU's final poll report, not its earlier-wave methodology");
  eq(PR.find((c) => c.year === 2025).rows.find((r) => r.firm === "RedBridge").url, "https://www.accent-research.com/projects/federal-election-campaign-final-week", "links: the row's own release takes precedence over secondary sources");
  eq(PR.find((c) => c.year === 2025).rows.find((r) => r.firm === "Essential").url, "https://essentialreport.com.au/wp-content/uploads/2025/04/Essential-Report-Disclosure-Statement-29_04_25-Full-Questionnaire.pdf", "links: an annotated first source is skipped for the clean URL");
  eq(PR.find((c) => c.year === 2025).rows.find((r) => r.firm === "Freshwater").url, "https://www.afr.com/politics/federal/labor-fighting-to-retain-majority-government-20250501-p5lvkp", "links: Freshwater uses the AFR/Freshwater final report, not the syndicated copy");
  const fieldOf = (y, f) => PR.find((c) => c.year === y).rows.find((r) => r.firm === f);
  eq(new Set(LINKS.polls.map((s) => `${s.year}|${s.firm.toLowerCase().replace(/[^a-z]/g, "")}`)).size, LINKS.polls.length, "fieldwork: one evidence record per election and house, never first duplicate wins");
  for (const s of LINKS.polls) {
    const c = PR.find((q) => q.year === s.year), r = c && c.rows.find((x) => x.firm.toLowerCase().replace(/[^a-z]/g, "") === s.firm.toLowerCase().replace(/[^a-z]/g, ""));
    ok(r && /^https?:\/\/\S+$/.test(s.url) && s.evidence, `fieldwork ${s.year} ${s.firm}: an exact-wave source and evidence`);
    if (s.n != null) ok(Number.isInteger(s.n) && s.n >= 500 && r.n === s.n, `fieldwork ${s.year} ${s.firm}: exact sample size recovered`);
    if (s.und != null) eq(r.und, s.und, `fieldwork ${s.year} ${s.firm}: explicit undecided share reaches the row`);
    if (s.undText) eq(r.undText, s.undText, `fieldwork ${s.year} ${s.firm}: explicit component wording reaches the row`);
    if (s.fieldStart && s.fieldEnd) ok(s.fieldStart <= s.fieldEnd && r.field, `fieldwork ${s.year} ${s.firm}: a coherent dated range`);
  }
  eq(fieldOf(2010, "ACNielsen").n, 2040, "fieldwork: ACNielsen 2010 annual table n=2,040");
  eq(fieldOf(2010, "ACNielsen").mode, "Telephone", "fieldwork: ACNielsen 2010 retains its printed nationwide telephone mode");
  eq(fieldOf(2010, "ACNielsen").field, "17–19 Aug", "fieldwork: ACNielsen 2010 keeps its exact 17–19 August window");
  eq(fieldOf(2010, "ACNielsen").base, "R", "fieldwork: ACNielsen 2010 retains its redistributed response base, not an invented share");
  eq(fieldOf(2004, "ACNielsen").n, 2029, "fieldwork: Nielsen 2004 sample size");
  eq(fieldOf(2001, "ACNielsen").n, 2024, "fieldwork: Nielsen 2001 sample size");
  eq(fieldOf(2001, "ACNielsen").und, 5, "fieldwork: Nielsen 2001's detailed table prints 5% redistributed");
  eq(fieldOf(1998, "ACNielsen").n, 2025, "fieldwork: Nielsen 1998 sample size");
  eq(BASES.polls.find((s) => s.year === 1998 && s.firm === "Newspoll").code, "D+L", "fieldwork: 1998 Newspoll keeps its leaner-then-exclusion basis");
  eq(BASES.polls.find((s) => s.year === 1998 && s.firm === "Newspoll").tier, "bracketed", "fieldwork: the leaner method is house evidence, not claimed from the missing wave text");
  eq(fieldOf(1998, "Newspoll").field, "30 Sep–1 Oct", "fieldwork: 1998 Newspoll's actual 30 September–1 October window");
  eq(fieldOf(1998, "Newspoll").und, null, "fieldwork: no 1998 undecided share is invented without an exact-wave publication");
  eq(fieldOf(1998, "Newspoll").url, "https://www.afr.com/politics/newspoll-surge-tips-beazley-for-lodge-19981003-k8egc", "fieldwork: 1998 Newspoll links the contemporaneous AFR report matching its 44–40 primary lead");
  eq(LINKS.polls.find((r) => r.year === 1998 && r.firm === "Newspoll").publisherArchive, "https://infogram.com/federal-newspoll-archive-1gv4m7ejjndop18", "fieldwork: the publisher archive remains in the source record beside the AFR article for the full 1998 release");
  eq(fieldOf(1993, "Newspoll").url, "https://trove.nla.gov.au/newspaper/article/127201406", "fieldwork: 1993 Newspoll links the election-day report identifying the Weekend Australian release");
  eq(fieldOf(1993, "Newspoll").field, "10–11 Mar", "fieldwork: 1993 Newspoll's Wednesday and Thursday nights, calendar-resolved");
  eq(fieldOf(1993, "Newspoll").n, 3600, "fieldwork: 1993 Newspoll's reported 3,600-person sample");
  eq(fieldOf(1993, "Newspoll").und, null, "fieldwork: the 1993 Saturday report does not supply an undecided share to invent");
  eq(LINKS.polls.find((r) => r.year === 1993 && r.firm === "Newspoll").publisherArchive, "https://infogram.com/federal-newspoll-archive-1gv4m7ejjndop18", "fieldwork: the 1993 national totals remain traceable to the publisher archive");
  eq(fieldOf(1984, "Roy Morgan").n, 3415, "fieldwork: Morgan 1984's later final-wave sample replaces the earlier 1,211");
  eq(fieldOf(1984, "Roy Morgan").field, "24–25 Nov", "fieldwork: Morgan 1984's actual final campaign weekend, without its selected view's redundant year");
  eq(fieldOf(1984, "Roy Morgan").und, 3, "fieldwork: Morgan 1984's final-wave 3% exclusion");
  eq(fieldOf(1984, "Roy Morgan").v.alp, 51, "fieldwork: Morgan 1984's final-wave ALP figure");
  eq(fieldOf(1984, "Roy Morgan").tpp.pub[0], 56, "fieldwork: Morgan 1984's implied 2PP follows the final primaries");
  eq(fieldOf(1987, "Roy Morgan").n, 1542, "fieldwork: Morgan 1987's last wave (the Herald's 13 July table) is 1,542 phone respondents");
  eq(fieldOf(1987, "Roy Morgan").field, "8–9 Jul", "fieldwork: Morgan 1987's last wave is Wednesday and Thursday night, 8–9 July");
  eq(fieldOf(1987, "Roy Morgan").v.alp, 46, "fieldwork: Morgan 1987's last-wave ALP figure");
  eq(fieldOf(1987, "Roy Morgan").label, null, "labels: Morgan's own Gallup poll goes by the firm's name");
  ok(!PR.find((c) => c.year === 1983).rows.some((r) => r.firm === "ANOP"), "1983: ANOP polled the capital cities only, so its final is not scored");
  eq(["Spectrum", "McNair Anderson"].map((f) => { const r = fieldOf(1983, f); return [r.field, r.n, r.v.alp].join("|"); }).join(";"), "2 Mar||52;3–4 Mar||51", "fieldwork: the Age's 5 March 1983 page dates Spectrum's last poll, whose sample isn't printed; its 5 March front page gives McNair Anderson's final 3–4 March telephone wave, no sample printed");
  eq(["ANOP", "McNair Anderson", "Saulwick"].map((f) => { const r = fieldOf(1977, f); return [r.field, r.v.lnp, r.v.alp].join("|"); }).join(";"), "1–2 Dec|43|42.5;3–4 Dec|46|41;3–7 Dec|47|39.7", "fieldwork: the Age's 1977 round-up adds ANOP, the Gallup Poll (APOP) and the Age Poll");
  const agb96 = fieldOf(1996, "AGB McNair");
  eq([agb96.field, agb96.n, agb96.v.alp, agb96.v.lnp, agb96.tpp.pub[0]].join("|"), "26–29 Feb|3000|39|47|47", "fieldwork: the Herald-AGB McNair 1996 final (SMH 1 Mar, p28) is the 26–29 February wave, nearly 3,000, Labor 39, Coalition 47, 2PP 47");
  const g61 = fieldOf(1961, "Roy Morgan");
  eq([g61.field, g61.n, g61.v.alp, g61.v.lnp, g61.base, g61.und].join("|"), "2–3 Dec|1700|47|47|R|6", "fieldwork: the 1961 Gallup final (Herald, 8 Dec) is the 2–3 December wave, n 1,700, allocated 47/47/6 with 6% undecided");
  const m77 = fieldOf(1977, "Roy Morgan");
  eq([m77.field, m77.v.alp, m77.v.lnp, m77.url].join("|"), "3–4 Dec|43|46|https://auspoltracker.com/poll-articles/RoyMorgan_TheAge_1977-12-12_page-15.pdf", "fieldwork: Morgan 1977's scored row is the final wave the Age (12 Dec) reports, sampled 3–4 December");
  eq(fieldOf(1946, "Roy Morgan").label, "Gallup (Roy Morgan)", "labels: Morgan's 1946 row was the papers' Gallup Poll");
  eq(fieldOf(1996, "Roy Morgan").label, null, "labels: later rows keep the house name");
  eq([fieldOf(1998, "Roy Morgan").label, fieldOf(1998, "Roy Morgan (second series)").label].join("|"), "Roy Morgan (telephone)|Roy Morgan (face-to-face)", "labels: Morgan's two 1998 finals are told apart by how they were taken");
  eq([fieldOf(1998, "Roy Morgan").mode, fieldOf(1998, "Roy Morgan (second series)").mode].join("|"), "Telephone|Face-to-face", "labels: and each matches its own method record");
  eq([1975, 1977, 1980, 1983, 1984, 1987].map((y) => fieldOf(y, "McNair Anderson").label || "McNair Anderson").join("|"), "Gallup (McNair Anderson)|Gallup (McNair Anderson)|Gallup (McNair Anderson)|Gallup (McNair Anderson)|Gallup (McNair Anderson)|McNair Anderson", "labels: McNair's finals are the papers' Gallup Poll, but for 1987, which no report calls Gallup");
  for (const c of PR) for (const r of c.rows) ok(!!r.nameNote === (r.label === "Gallup (McNair Anderson)"), `labels: ${c.year} ${r.firm}: the note on the Gallup name sits with McNair's polls alone`);
  ok(run("methodPanel", fieldOf(1980, "McNair Anderson"), 1980).includes("By convention, only McNair Anderson’s is called Gallup here."), "labels: the Details panel says the name is a convention");
  for (const R2 of [P.readings.pub, P.readings.imp]) {
    const names = R2.repeat.map((f) => f.name);
    eq(R2.repeat.find((f) => f.name === "Nielsen").s.map(([y]) => y).join(","), "1998,2001,2004,2007,2010,2013", "records: ACNielsen and Nielsen are one company over six elections");
    ok(!names.some((n) => /Gallup|ACNielsen|second series/.test(n)), "records: a record over many elections goes by the firm");
    ok(R2.cycles.every((c) => c.houses.every((h) => h.label !== h.firm)), "readings: a label is set only where it differs");
  }
  /* and by the name of its day: ACNielsen to August 2007, Nielsen after (23 Dec 2026) */
  for (const c of PR) ok(![c.head, c.errHead].some((h) => (c.year < 2007 ? /Gallup|\bNielsen|second series/ : /Gallup|ACNielsen|second series/).test(h)), `heads: ${c.year} names firms by the name of the day, not stored names`);
  eq(["Newspoll", "McNair Anderson", "Saulwick"].map((f) => fieldOf(1987, f).n).join(","), "1884,1882,1586", "fieldwork: the Herald's 13 July table supplies every 1987 house's final wave and sample");
  eq(fieldOf(1996, "Roy Morgan").n, 1535, "fieldwork: Morgan 1996's actual final-wave sample");
  eq(fieldOf(1996, "Roy Morgan").field, "1 Mar", "fieldwork: Morgan 1996's later pre-election phone wave, with the selected year omitted");
  eq(fieldOf(1996, "Roy Morgan").date, "1996-03-01", "fieldwork: Morgan 1996's final-wave date supersedes 29 February");
  eq(fieldOf(1996, "Roy Morgan").v.alp, 38, "fieldwork: Morgan 1996's final-wave ALP primary");
  eq(fieldOf(1996, "Roy Morgan").v.lnp, 45, "fieldwork: Morgan 1996's final-wave Coalition primary");
  eq(fieldOf(1996, "Roy Morgan").tpp.pub[0], 47.5, "fieldwork: Morgan 1996's final-wave published 2PP");
  eq(fieldOf(1996, "Newspoll").n, 4000, "fieldwork: Newspoll 1996 sample from contemporaneous Pollwatch, not a neighbouring wave");
  eq(fieldOf(1996, "Newspoll").field, null, "fieldwork: 'several nights' is not promoted to an exact fieldwork window");
  eq(fieldOf(1993, "AGB McNair").field, "10–11 Mar", "fieldwork: AGB's named Wednesday–Thursday report resolves the fieldwork window");
  eq(fieldOf(1993, "AGB McNair").undText, "about 7% reported undecided", "fieldwork: AGB's reported undecided share stays explicitly approximate");
  eq(fieldOf(1993, "AGB McNair").und, null, "fieldwork: AGB's about-7% report is never converted to a precise numeric residual");
  eq(fieldOf(1993, "AGB McNair").base, null, "fieldwork: AGB's undecided allocation rule remains unstated");
  ok(!LINKS.polls.find((s) => s.year === 1993 && s.firm === "AGB McNair").n, "fieldwork: AGB's full contemporary accounting still supplies no exact sample");
  eq(fieldOf(1993, "Roy Morgan").url, "https://trove.nla.gov.au/newspaper/article/127202080", "links: Morgan 1993 links the report explicitly naming its final poll and published 2PP");
  eq(fieldOf(1993, "Roy Morgan").field, "10–11 Mar", "fieldwork: Morgan 1993's Wednesday–Thursday Age report supplies the explicit 10–11 March window");
  const morgan66 = fieldOf(1966, "Roy Morgan"), morgan69 = fieldOf(1969, "Roy Morgan");
  eq(morgan66.field, "18–20 Nov", "fieldwork: Morgan 1966 has the collected 18–20 November window, not a month midpoint");
  eq(morgan66.n, 2100, "sample: Morgan 1966 records the reported 2,100 interviews");
  eq(morgan66.v.alp, 37, "Morgan 1966: ALP 37 from the contemporaneous table");
  eq(morgan66.v.lnp, 52, "Morgan 1966: Liberal–Country 52 from the contemporaneous table");
  eq(morgan66.v.oth, 11, "Morgan 1966: display Other folds DLP 9 and Others 2 without hiding the separate canonical dlp field");
  const raw1966 = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "polls.json"), "utf8")).cyclePolls["1966"].find((r) => r.date === "1966-11-20");
  eq(raw1966.dlp, 9, "Morgan 1966: canonical source keeps DLP separately");
  ok(!raw1966.dateApprox, "Morgan 1966: the sourced exact-day wave is not assigned a month approximation");
  eq(morgan66.tmoe.pub, M.moeOf(morgan66.tpp.pub[0], 2100), "moe: the reported 1966 sample gives a nonblank margin");
  eq(morgan69.field, "18 Oct", "fieldwork: Morgan 1969 keeps its exact 18 October date");
  eq(morgan69.n, null, "sample: Morgan 1969's at-least-2,000 description is not treated as an exact n");
  eq(morgan69.nText, "at least 2,000", "sample: Morgan 1969's series minimum is retained as the sample description");
  eq(morgan69.tmoe.pub, null, "moe: Morgan 1969 gets no exact-sample margin from the minimum count");
  ok(run("methodPanel", morgan69, 1969).includes("<b>Sample:</b> at least 2,000"), "details: Morgan 1969 shows its sourced minimum, without inventing an exact n");
  eq(fieldOf(2001, "Newspoll").url, "https://books.google.com/books?id=HRl9GyjSOB8C&pg=PA67", "links: Newspoll 2001 links the complete final-wave table, not only the aggregate archive");
  eq(BASES.polls.find((s) => s.year === 2001 && s.firm === "Newspoll").tier, "stated", "fieldwork: Newspoll 2001's actual leaner wording is stated, not merely bracketed");
  eq(fieldOf(1998, "Newspoll").n, 2618, "fieldwork: Newspoll 1998 sample recovered from Goot");
  eq(fieldOf(2001, "Newspoll").n, 2500, "fieldwork: Newspoll 2001 sample recovered from Goot");
  eq(fieldOf(2007, "Roy Morgan").und, 3, "fieldwork: Morgan 2007 prints 3% not naming a party");
  eq(fieldOf(1998, "ARS").base, "A", "fieldwork: ARS 1998 kept its undecided as a separate category");
  eq(fieldOf(1998, "Quadrant").v.alp, 42, "fieldwork: Quadrant 1998's later final wave replaces the 29 September reading");
  eq(fieldOf(1998, "Quadrant").tpp.pub[0], 50, "fieldwork: Quadrant 1998's final published 2PP is 50–50");
  eq(fieldOf(2007, "Galaxy").base, "D", "fieldwork: Galaxy 2007's surrounding releases bracket direct exclusion");
  eq(fieldOf(1951, "Roy Morgan").n, 1700, "fieldwork: Morgan 1951 sample size");
  eq(fieldOf(1949, "Roy Morgan").n, 1900, "fieldwork: Morgan 1949 sample size");
  eq(fieldOf(2004, "ACNielsen").field, "5–7 Oct", "fieldwork: multi-day range in one month");
  eq(fieldOf(1998, "ACNielsen").field, "30 Sep–1 Oct", "fieldwork: a range across month boundaries");
  eq(fieldOf(1983, "Roy Morgan").field, "3 Mar", "fieldwork: exact one-day poll");
  eq(fieldOf(1951, "Roy Morgan").field, "to 22 Apr", "fieldwork: a documented endpoint without a separate start");
  eq(fieldOf(1949, "Roy Morgan").field, "2–4 Dec", "fieldwork: a range distinct from the row's midpoint date");
  eq(fieldOf(2001, "Roy Morgan").und, 2.5, "fieldwork: Morgan 2001 is 2.5% non-namers, not 5%");
  eq(fieldOf(2001, "Roy Morgan").field, "3–4 Nov", "fieldwork: Morgan 2001's actual 3–4 November range");
  eq(fieldOf(2001, "Roy Morgan").base, "D+L", "fieldwork: Morgan's leaner-then-exclusion treatment replaces the blank");
  eq(fieldOf(2022, "Essential").n, 1599, "fieldwork: exact 2022 Essential sample, not the rounded secondary figure");
  eq(fieldOf(1972, "Roy Morgan").n, 2836, "fieldwork: exact 1972 sample size");
  eq(fieldOf(1972, "Roy Morgan").field, "25–26 Nov", "fieldwork: exact 1972 weekend, not a retrospective's missing dates");
  eq(fieldOf(1972, "Roy Morgan").und, 6, "fieldwork: explicit 1972 six-percent exclusion");
  eq(fieldOf(1975, "Roy Morgan").field, "6–7 Dec", "fieldwork: the 1975 pre-election weekend is not artificially one day");
  eq(fieldOf(2013, "Newspoll").undText, "3% uncommitted + 1% refused", "fieldwork: 2013 Newspoll's two excluded components remain distinct");
  eq(fieldOf(2016, "Essential").undText, "6% already voted / 7% not yet voted", "fieldwork: 2016 Essential cohorts are not forced into one undecided share");
  eq(fieldOf(2019, "Newspoll").field, "to 16 May", "fieldwork: The Australian's final interviews ended 16 May, the day before publication");
  eq(fieldOf(2013, "Roy Morgan").v.lnp, 44, "fieldwork: 2013 Morgan's Coalition figure is corrected to the final table");
  eq(fieldOf(2013, "Roy Morgan").v.grn, 10.5, "fieldwork: 2013 Morgan's Greens figure is corrected to the final table");
  eq(fieldOf(2013, "Roy Morgan").tpp.pub[0], 46.5, "fieldwork: respondent allocation is the published Morgan 2PP");
  eq(fieldOf(2013, "Roy Morgan").und, 1.5, "fieldwork: 2013 Morgan's explicit excluded non-naming share");
  eq(fieldOf(2013, "Roy Morgan").field, "4–6 Sep", "fieldwork: 2013 Morgan's exact final weekend");
  eq(fieldOf(2010, "Roy Morgan").n, 1220, "fieldwork: 2010's election-day n replaces the earlier-wave sample");
  eq(fieldOf(2010, "Roy Morgan").field, "21 Aug", "fieldwork: 2010 election day, not the earlier recontact set");
  eq(fieldOf(2010, "Roy Morgan").url, "https://web.archive.org/web/20100907200640/http://www.roymorgan.com/news/polls/2010/4571/", "fieldwork: 2010's actual election-day Finding 4571 replaces 4568");
  eq(fieldOf(2013, "Lonergan").date, "2013-09-05", "fieldwork: Lonergan 2013 uses its sourced fieldwork endpoint");
  eq(fieldOf(2013, "Lonergan").field, "4–5 Sep", "fieldwork: Lonergan 2013 includes the Guardian's 4 September interviews");
  eq(fieldOf(2013, "Lonergan").v.alp, 34, "fieldwork: Lonergan 2013's ALP figure follows the Guardian and ANU, not the stale mirror");
  eq(fieldOf(2004, "Galaxy").date, "2004-10-06", "fieldwork: Galaxy 2004 is dated by its fieldwork endpoint, not its publication-day placeholder");
  eq(fieldOf(2016, "Galaxy").n, 1768, "fieldwork: Galaxy 2016 keeps two contemporaneous samples over ANU's conflicting 1,786");
  ok(LINKS.polls.find((s) => s.year === 2010 && s.firm === "Essential").evidence.includes("Friday 13 to Thursday 19 August"), "fieldwork: Essential 2010's final wave is the 13–19 August report, not the one before it");
  eq(fieldOf(2025, "DemosAU").field, "27–30 Apr", "fieldwork: the selected view's year is not printed twice");
  ok(PR.every((c) => c.rows.every((r) => !r.field || !r.field.endsWith(" " + c.year))), "fieldwork: no label repeats the selected election year");
  eq(M.fieldworkOf({}), null, "fieldwork: no invented window when the record gives none");
  /* the site's aggregate going into each election: the history's polling-day estimate, the count plus its miss */
  const VT = D.voteHistory.terms;
  for (const c of PR) {
    const t = VT.find((q) => q.src === c.year), usable = t && t.miss.alp != null && t.miss.lnp != null && t.miss.oth != null;
    eq(!!c.agg, !!usable, `aggregate ${c.year}: a row exactly where the history measured a polling-day estimate`);
    if (!c.agg) continue;
    const vs = M.PRIM.map((k) => c.agg.v[k]).filter((x) => x != null);
    near(vs.reduce((s, x) => s + x, 0), 100, 0.1, `aggregate ${c.year}: shares total 100`);
    for (const k of ["alp", "lnp"]) near(c.agg.v[k] - c.result[k], c.agg.miss[k], 0.011, `aggregate ${c.year} ${k}: the miss is the aggregate less the count`);
    if (c.agg.tpp) near(c.agg.tpp[0] - c.tpp, c.agg.tpp[1], 0.011, `aggregate ${c.year}: the 2PP miss is the aggregate less the count`);
  }
  ok(PR.find((q) => q.year === 2025).agg && PR.find((q) => q.year === 2025).agg.tpp, "aggregate: present for 2025, with its 2PP");
  eq(PR.find((q) => q.year === 2019).rows.find((x) => x.firm === "Roy Morgan").n, 1265, "sizes: Roy Morgan 2019 from its release");
  eq(PR.find((q) => q.year === 2019).rows.find((x) => x.firm === "Newspoll").n, 3008, "sizes: Newspoll 2019 is 3,008, not the repo’s 3,038");
  for (const c of PR) for (const x of c.rows) {
    if (!x.n) { ok(x.err.out == null && x.err.maeSd == null && PRIM_.every((k) => x.moe[k] == null), `margins ${c.year} ${x.firm}: no size, no margin or count`); continue; }
    const again = c.errParties.filter((k) => Math.round(Math.abs(x.miss[k]) * 10) / 10 > Math.round(x.moe[k] * 10) / 10).length;
    eq(x.err.out, again, `margins ${c.year} ${x.firm}: past-margin count as the cells shade it`);
    ok(x.err.out >= 0 && x.err.out <= c.errParties.length, `margins ${c.year} ${x.firm}: count within the parties scored`);
    for (const k of PRIM_) if (x.share[k] != null) near(x.moe[k], 1.96 * Math.sqrt((x.share[k] / 100) * (1 - x.share[k] / 100) / x.n) * 100, 1e-9, `margins ${c.year} ${x.firm} ${k}: from its own share and sample`);
  }
  /* the built page */
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dawn-pvr-"));
  fs.mkdirSync(path.join(tmp, "assets", "fonts"), { recursive: true });
  for (const f of fs.readdirSync(path.join(ROOT, "assets", "fonts"))) if (f.startsWith("commissioner")) fs.writeFileSync(path.join(tmp, "assets", "fonts", f), "");
  fs.mkdirSync(path.join(tmp, "data"));
  fs.copyFileSync(path.join(ROOT, "data", "np-report.md"), path.join(tmp, "data", "np-report.md"));
  fs.copyFileSync(path.join(ROOT, "data", "polls.json"), path.join(tmp, "data", "polls.json"));
  const built = fs.readFileSync(buildDawn({ root: tmp, assets: A }).results, "utf8");
  fs.rmSync(tmp, { recursive: true, force: true });
  const nameFor = vm.runInNewContext(built.slice(built.indexOf("function pollsterName(r){"), built.indexOf("function primaryTable(){")) + ";pollsterName", { esc: (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]) });
  /* the undecided share as Details tells it: the share, then what was done with it */
  const undFor = (r) => run("undFact", r)[1];
  eq(undFor({ basePhrase: "undecided excluded after leaner", und: 2.5 }), "2.5%; excluded after leaner", "undecided: an explicit share is named with that wave's method");
  eq(undFor({ basePhrase: null, und: 5, sharedOut: true }), "5%; shared out for scoring", "undecided: a share with no stated method says only what scoring did");
  eq(undFor({ basePhrase: null, und: 5 }), "5%; treatment not stated", "undecided: a share printed beside figures that already total 100 is not shared out again");
  eq(undFor(fieldOf(2025, "Ipsos")), "5%; shared out for scoring", "Ipsos 2025: its published primary figures include the 5%; scoring shares them out");
  for (const [y, f, u] of [[1998, "Roy Morgan", 5], [1998, "Roy Morgan (second series)", 5], [2016, "Ipsos", 8]]) {
    const r = fieldOf(y, f);
    ok(r.sharedOut === false && Math.abs(PRIM_.reduce((s, k) => s + (r.v[k] || 0), 0) - 100) < 0.05, `${f} ${y}: its shares already total 100, so scoring shares nothing out`);
    eq(undFor(r), `${u}%; treatment not stated`, `${f} ${y}: the printed share and its unknown treatment, with no scoring step claimed`);
  }
  eq(undFor(fieldOf(2013, "Newspoll")), "3%; uncommitted + 1% refused; excluded after leaner", "undecided: distinct non-response components are preserved");
  eq(undFor(fieldOf(2016, "Essential")), "6% already voted / 7% not yet voted; excluded after leaner", "undecided: two shares given are not called unpublished");
  eq(undFor(fieldOf(1993, "Roy Morgan")), "about 6% undecided; treatment not stated", "undecided: nor is one given in words");
  ok(run("undCell", fieldOf(1993, "Roy Morgan")).includes("<b>≈6</b>"), "undecided: and the column shows it as approximate");
  ok(run("undCell", { und: 6 }, true).includes('<b>6<span aria-hidden="true">.0</span></b>') && run("undCell", { und: 4.8 }, true).includes("<b>4.8</b>"), "undecided: whole shares line up with a column's decimals, unseen");
  const anchor = nameFor({ firm: 'A&B <Local>', url: 'https://example.com/poll?a=1&b="two"' });
  ok(anchor.startsWith('<a class="poll-name" href="https://example.com/poll?a=1&amp;b=&quot;two&quot;" target="_blank" rel="noopener noreferrer">') && anchor.includes(">A&amp;B <") && anchor.endsWith('<span class="nb">&lt;Local&gt;<i aria-hidden="true">↗︎</i></span></a>'), "links: escaped name and URL, a safe new tab, a decorative arrow that can't leave the last word");
  ok(nameFor({ firm: "RedBridge/Accent", url: "https://example.com/" }).includes('RedBridge/<wbr><span class="nb">Accent<i'), "links: a joint name can break after its slash on a phone");
  eq(nameFor({ firm: "No link" }), "No link", "links: a missing URL leaves only the name");
  eq(nameFor({ firm: "<unsafe>", url: "javascript:alert(1)" }), "&lt;unsafe&gt;", "links: a non-HTTP URL cannot inject a link or markup");
  eq(nameFor({ firm: "Whitespace", url: "   " }), "Whitespace", "links: a blank URL is no link");
  ok(built.split("${nameCell(r,c").length - 1 === 2 && built.split("${pollsterName(r)}").length - 1 === 1, "links: both per-poll tables use the shared name cell");
  eq(built.split('class="seg pv-jur"').length - 1, 2, "states: both primary tables carry the jurisdiction tabs");
  ok(built.includes('data-j="fed"') && built.includes('data-j="vic2026"') && built.includes('data-j="sa2026"') && built.includes("radios('pv-jur','j',setJur)"), "states: Federal, Vic and SA tabs share one selector");
  ok(built.includes("showTpp=!c.state") && built.includes("STATE_PRIMARIES=DATA.statePrimaries"), "states: the renderer hides two-party cells and uses its state payload");
  ok(built.includes(".pv-tbl .poll-name{font:inherit;color:inherit;text-decoration:none}") && !built.includes('<a class="pn"'), "links: the generic .pn size cannot override the pre-link 13.5px phone/15px desktop type");
  ok(/--pv-in:rgba\(46,157,91/.test(built) && /--pv-out:rgba\(214,69,58/.test(built) && built.includes(".pv-tbl .in,.k-in{--t:var(--pv-in)}") && built.includes(".pv-tbl .out,.k-out{--t:var(--pv-out)}") && built.includes("mk('in','Miss inside '+mg)") && built.includes("seen.has('in')?'Beyond it':'Miss beyond '+mg"), "results: misses inside the margin are green, beyond it red, and the key says which is which");
  ok(/:root:not\(\[data-theme=light\]\)\{--pv-in:/.test(built) && /:root\[data-theme=dark\]\{--pv-in:/.test(built), "results: the tints are set for a dark device and for a dark choice alike");
  /* the base letters: what each poll's shares are of, only where a source says so */
  {
    const codes = new Set(M.BASES.map((b) => b[0]));
    for (const s of BASES.polls) {
      const c = P.primaries.find((q) => q.year === s.year), r = c && c.rows.find((x) => x.firm.toLowerCase().replace(/[^a-z]/g, "") === s.firm.toLowerCase().replace(/[^a-z]/g, ""));
      ok(r && codes.has(s.code) && ["stated", "bracketed"].includes(s.tier) && s.source.length > 0, `bases ${s.year} ${s.firm}: a final poll in the table, a known code and tier, a source`);
      if (r) eq(r.base, s.code, `bases ${s.year} ${s.firm}: carried to the row`);
    }
    const base = (y, f) => P.primaries.find((q) => q.year === y).rows.find((x) => x.firm === f).base;
    eq(base(2025, "YouGov"), "F", "bases: YouGov 2025 is a forced choice, not the site's earlier D");
    eq(base(2025, "Ipsos"), "A", "bases: Ipsos 2025 kept undecided in");
    eq(base(2025, "Essential"), "R", "bases: Essential's final 2025 set is redistributed");
    eq(base(2019, "Ipsos"), "D+L", "bases: Ipsos 2019 asked a leaner (the inquiry's Table 8)");
    ok(P.primaries.every((c) => c.rows.every((r) => r.base == null || r.base !== "A" || r.und || c.year < 2000 || r.firm === "Essential")), "bases: an A poll's figures add to under 100 where the table can see it");
    eq(base(2025, "Roy Morgan"), "R", "bases: Roy Morgan 2025 allocated its undecided on 'like to see win' (Goot, Table 20.3)");
    eq(M.BASES.find(([k]) => k === "D")[1], "undecided excluded", "bases: decided-only wording matches /polls/");
    eq(M.BASES.find(([k]) => k === "D+L")[1], "undecided excluded after leaner", "bases: leaner wording matches /polls/");
    eq(M.BASES.find(([k]) => k === "A")[1], "undecided included", "bases: included wording matches /polls/");
    eq(M.BASES.find(([k]) => k === "F")[1], "No undecided (choice forced)", "bases: forced-choice wording matches /polls/");
    eq(M.BASES.find(([k]) => k === "R")[1], "undecided redistributed by the pollster", "bases: redistribution is named in words");
    eq(PR.find((c) => c.year === 2025).rows.find((r) => r.firm === "Roy Morgan").basePhrase, "undecided allocated to the side they wanted to win", "bases: Morgan's preferred-winner allocation is specific");
    eq(PR.find((c) => c.year === 2025).rows.find((r) => r.firm === "Essential").basePhrase, "undecided redistributed; allocation rule not stated", "bases: Essential's unpublished allocation rule is not invented");
    eq(fieldOf(1951, "Roy Morgan").basePhrase, "undecided allocated on recalled 1949 vote", "bases: Morgan 1951 allocated on recalled 1949 voting");
    eq(fieldOf(1949, "Roy Morgan").basePhrase, "undecided allocated on recalled 1946 vote", "bases: Morgan 1949 allocated on recalled 1946 voting");
    ok(P.primaries.every((c) => c.rows.every((r) => {
      const s = BASES.polls.find((q) => q.year === c.year && q.firm.toLowerCase().replace(/[^a-z]/g, "") === r.firm.toLowerCase().replace(/[^a-z]/g, ""));
      return r.basePhrase === (s?.phrase || M.BASES.find(([k]) => k === r.base)?.[1] || null);
    })), "bases: row-specific methods override the generic phrase only where recorded");
  }
  /* the footnote after a headline, and how undecided voters and omitted parties are labelled */
  {
    const h = M.headHtml("In 2025 all ten final polls understated Labor’s vote, by 2.7 points on average", "x");
    ok(/^In 2025 all ten final polls <span class="fn-w">understated<sup class="fn"><button[^>]*aria-controls="x"[^>]*>1<\/button><\/sup><\/span> Labor’s vote,/.test(h), "footnote: the marker follows the word that makes the comparison");
    eq(M.headHtml("nothing to compare", "x"), "nothing to compare", "footnote: no marker where no comparison is made");
    ok(M.headHtml("In 1946 A’s final poll put 4.6% of the vote with the wrong party", "x").includes('the wrong <span class="fn-w">party<sup'), "footnote: the single-poll error head carries one too");
    ok(M.headHtml("In 2025 A and B were nearest, but not by more than sampling error", "x").includes('<span class="fn-w">nearest,<sup'), "footnote: the marker follows a comma, and can't leave its word");
    ok(/understated<sup class="fn">/.test(built) && /pv-caveat-p/.test(built) && /pv-caveat-e/.test(built), "footnote: built page has both markers and both cards");
    ok(/A final poll’s estimate should be compared with the election result only with caution/.test(built) && /measurement and weighting error/.test(built) && /not strictly applicable to non-probability samples/.test(built), "footnote: the caution is on the page");
    for (const c of P.primaries) ok(!/<sup/.test(c.head) && (c.headHtml.match(/<sup/g) || []).length <= 1 && (c.errHeadHtml.match(/<sup/g) || []).length <= 1, `footnote ${c.year}: at most one marker a headline`);
    ok(/shared out for scoring/.test(built) && /Undecided voters left in a poll’s figures are shared out in proportion before scoring/.test(built), "undecided: the row distinguishes the poll from scoring, and the note explains the latter");
    ok(built.includes("undTreatment(r)") && built.includes("c.rows.some(r=>r.sharedOut)") && !built.includes("BASEKEY") && !built.includes("D+L: leaners asked first"), "bases: words, not letters and a key, show in the primary and error views");
    ok(built.includes("'in Other'") && built.includes("'not given'") && /which no final poll gave separately/.test(built), "omissions: a party a poll leaves out is labelled in its cell and explained");
  }
  ok(/data-v="moe"[^>]*>± margin</.test(built) && /Past<br class="sm"> margin/.test(built), "results: the margin view and the past-margin column are on the page");
  ok(!/Roy Morgan.{0,80}±\s*NaN|NaN/.test(built.split("<script id=\"dawn-data\"")[0]), "results: no NaN in the markup");
  ok(!/\{\{[A-Za-z:]+\}\}/.test(built), "results: every placeholder filled");
  new vm.Script(built.slice(built.lastIndexOf("<script>", built.indexOf("function electionChart")) + 8, built.indexOf("</script>", built.indexOf("function electionChart")))); n++;
  const E = P.heads.pub;
  ok([E.elections.head, E.elections.dek, E.pollsters.current.head, M.resultsMarkup(P).chapeau, M.resultsMarkup(P).tally].every((w) => built.includes(w)), "results: its words are today's rules");
  ok(indexed(built), "results: indexed under its own address");
  ok(built.includes(PR[0].errHead) && built.includes('id="errors-table"'), "errors: the screen");
  ok(built.includes(PR[0].head) && PR.every((c) => built.includes(`<option value="${c.year}">`)) && built.includes("function filterSelect"), "primaries: the screen, every election in its menu");
  /* the shared More menu, including the 404's, carries the polls-v-results link */
  for (const t of fs.readdirSync(path.join(HERE, "dawn")).filter((t) => /^template.*\.html$/.test(t)))
    ok(/(?:href="#top"|href="(?:\.\.\/|\/)?polls-vs-results\/")[^>]*>polls vs results</.test(fs.readFileSync(path.join(HERE, "dawn", t), "utf8")), `${t}'s menu lists polls vs results`);
}
/* decidedness */
{
  const rows = new Set(JSON.parse(fs.readFileSync(path.join(A, "dawn-polls.json"), "utf8")).polls.map((p) => p.k));
  const K = (h, released) => h.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + released;
  const P = decidedData(A, { keys: rows, key: K }), D = engine(A).D, U = D.undecided;
  const by = Object.fromEntries(U.series.map((x) => [x.id, x]));
  for (const x of P.und.concat(P.soft)) { eq(x.now, by[x.id].now.v, `${x.name}: today's figure is the site's`); eq(x.m.length, by[x.id].monthly.length, `${x.name}: every month`); }
  /* of every 100, the site's arithmetic */
  const o = ofHundred(by.first.now.v, by.soft.now.v);
  eq(o.und, Math.round(by.first.now.v)); eq(o.soft, Math.round((by.soft.now.v * (100 - by.first.now.v)) / 100)); eq(o.firm + o.soft + o.und, 100, "a hundred voters");
  ok(["firm", "soft", "und"].every((k) => P.hero.now[k] === o[k]), "the opening bar ends on today");
  ok(P.hero.months.every((m) => m.firm + m.soft + m.und === 100), "every month's bar makes a hundred");
  eq(oneIn(6.5), "about one voter in twenty"); eq(oneInShare(27), "about one in four"); eq(oneInShare(25.4), "one in four"); eq(oneIn(5.1), "one voter in twenty");
  /* heads on their rules */
  const line = (id, v, sig, chg = 0) => ({ id, now: { v, since: { sig, chg, from: "2025-06" } } });
  const FF = (a, b) => ({ now: { onp: a, alp: b } });
  const U0 = { series: [line("first", 5, false), line("leaner", 6, false), line("tpp", 12, false), line("soft", 25, false), line("softRB", 50, false)] };
  const st = decidedStory(U0, FF({ v: 60, ci95: 2 }, { v: 50, ci95: 2 }));
  eq(st.head, "One voter in twenty is undecided, one in four might change their mind, and the One Nation vote is firmest");
  eq(st.dek, "None of the five measures has moved significantly since the 2025 election.");
  ok(!decidedStory(U0, FF({ v: 52, ci95: 3 }, { v: 50, ci95: 3 })).head.includes("firmest"), "a party is firmest only when apart from the next");
  U0.series[3] = line("soft", 25, true, -3);
  eq(decidedStory(U0, null).dek, "Resolve’s soft share has fallen significantly since the 2025 election.");
  const now = (v, ci95 = 2) => ({ v, ci95 });
  const F0 = { now: { alp: now(50), lnp: now(44), onp: now(58), grn: now(44), oth: now(35), all: now(48) }, base: { alp: now(51), lnp: now(59), onp: now(51), grn: now(45), oth: now(36), all: now(52), from: "a", to: "b" } };
  F0.now.from = "c"; F0.now.to = "d";
  eq(partyStory(F0).head, "Coalition voters have softened since July 2025, while One Nation voters have hardened");
  const flat = { now: { ...F0.now }, base: { ...F0.now, from: "a", to: "b" } };
  eq(partyStory(flat).head, "No party’s voters have softened significantly since July 2025", "nothing claimed without a change that clears");
  const age = (a, b, c) => ({ now: { "18-34": now(a), "35-54": now(b), "55+": now(c) }, base: { "18-34": now(a), "35-54": now(b), "55+": now(c) } });
  eq(ageStory(age(34, 27, 20)).head, "Young voters are the least firm");
  eq(ageStory(age(29, 28, 20)).head, "Young voters are less firm than older voters");
  eq(ageStory(age(26, 25, 24)).head, "No age group is clearly less firm than the others");
  /* the dots open real rows */
  const keys = P.und.concat(P.soft).flatMap((x) => x.polls.filter((q) => q[4]).map((q) => q[4]));
  ok(keys.length > 50 && keys.every((k) => rows.has(k)), "a dot's poll is a row of the polls table");
  /* the built page */
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dawn-dec-"));
  fs.mkdirSync(path.join(tmp, "assets", "fonts"), { recursive: true });
  for (const f of fs.readdirSync(path.join(ROOT, "assets", "fonts"))) if (f.startsWith("commissioner")) fs.writeFileSync(path.join(tmp, "assets", "fonts", f), "");
  fs.mkdirSync(path.join(tmp, "data"));
  fs.copyFileSync(path.join(ROOT, "data", "np-report.md"), path.join(tmp, "data", "np-report.md"));
  fs.copyFileSync(path.join(ROOT, "data", "polls.json"), path.join(tmp, "data", "polls.json"));
  const built = fs.readFileSync(buildDawn({ root: tmp, assets: A }).decided, "utf8");
  fs.rmSync(tmp, { recursive: true, force: true });
  ok(!/\{\{[A-Za-z:]+\}\}/.test(built), "decidedness: every placeholder filled");
  new vm.Script(built.slice(built.lastIndexOf("<script>") + 8, built.lastIndexOf("</script>"))); n++;
  const S = decidedStory(U, D.firmness);
  ok([S.head, S.dek, partyStory(D.firmness).head, ageStory(U.softAge).head].every((w) => built.includes(w)), "decidedness: its heads are today's rules");
  ok(/class="dc-bar"[^>]*><i[^>]*><\/i><i[^>]*><\/i><i[^>]*><\/i><\/div>/.test(built) && /\.dc-bar\{[^}]*border-radius:999px;overflow:hidden/.test(built), "the opening panel is one rounded bar: firm, soft, undecided");
  ok(indexed(built), "decidedness: indexed under its own address");
  for (const f of ["template.html", "template-polls.html", "template-next.html", "template-leaders.html", "template-mood.html", "template-cycles.html", "template-disagree.html"]) ok(/href="(\.\.\/)?decidedness\/">decidedness</.test(fs.readFileSync(path.join(HERE, "dawn", f), "utf8")), `${f}'s menu lists decidedness`);
}
/* electoral map */
{
  const E = emapData(ROOT);
  const core = JSON.parse(fs.readFileSync(path.join(ROOT, "map", "data", "core-2025.json"), "utf8"));
  eq(E.seats.length, 150, "every 2025 seat");
  for (const D of core.divs) {
    const s = E.seats.find((q) => q.n === D.n), t = D.tcp.map((q) => q[1]);
    eq(s.votes, Math.abs(t[0] - t[1]), `${D.n}: the lead in votes`);
    ok(Math.abs(s.m - (100 * Math.max(...t)) / (t[0] + t[1]) + 50) <= 0.006 && s.m >= 0, `${D.n}: the margin is the winner's share over 50`);
  }
  /* the House: the seat bar is the map's own count, at every election */
  eq(E.history.length, YEARS.length);
  const bar = Object.fromEntries(GROUPS.map(([k]) => [k, E.seats.filter((s) => groupOf(s.ab) === k).length]));
  eq(JSON.stringify(E.history.at(-1).seats), JSON.stringify(bar), "the 2025 bar is the map's seats counted");
  ok(E.history.every((h) => h.total >= 147 && h.total <= 151), "each House is whole");
  eq(Object.values(E.today.seats).reduce((a, b) => a + b, 0), 150, "today's House");
  /* every Senate cohort, classified exactly as the main map classifies its members */
  const senFamily = vm.runInNewContext(fs.readFileSync(path.join(ROOT, ".build", "map", "app", "app-1-base.js"), "utf8").match(/const FAM = \(ab\) =>[^\n]+/)[0] + "; FAM", {});
  for (const row of [...E.senate.history, { y: "now", ...E.senate.today }]) {
    const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "map", "data", row.y === "now" ? "senate-now.json" : `senate-${row.y}.json`), "utf8"));
    const counted = Object.fromEntries(GROUPS.map(([k]) => [k, 0]));
    for (const senator of raw.senators) if (senator.ab != null) counted[senFamily(senator.ab)]++;
    eq(JSON.stringify(row.seats), JSON.stringify(counted), `electoral map: Senate ${row.y} matches the member ledger`);
    /* (a seat vacant that day is one of the 76 a majority is counted from: Queensland's in 1998, New South Wales's in 2013) */
    const vacant = (raw.vacant || []).length;
    eq(row.total, raw.seatsN || raw.senators.length + vacant, `electoral map: Senate ${row.y} retains the chamber's total`);
    eq(row.total, 76, `electoral map: Senate ${row.y} is the whole chamber`);
    eq(row.asOf, raw.asOf, `electoral map: Senate ${row.y} keeps its composition date`);
    eq(Object.values(row.seats).reduce((a, b) => a + b, 0) + vacant, row.total, `electoral map: Senate ${row.y} accounts for every seat`);
  }
  eq(Math.floor(E.senate.today.total / 2) + 1, 39, "Senate majority is 39 of 76");
  ok(E.senate.history.length === E.history.length && E.senate.history.every((row, i) => row.y === E.history[i].y), "Senate and House histories share one year order");
  const victoria = E.frames.vic26;
  eq(victoria.assembly.total, 88, "Victoria's Assembly has its own total, not the federal 150");
  const vicSeats = JSON.parse(JSON.stringify(victoria.assembly.seats));
  eq(JSON.stringify(vicSeats), JSON.stringify({ alp: 3, lnp: 74, grn: 9, onp: 2, ind: 0, oth: 0 }), "Victoria's seat families join the Coalition correctly");
  for (const [party, count] of Object.entries(JSON.parse(fs.readFileSync(path.join(ROOT, "map", "data", "res-vic26.json"), "utf8")).agg.VIC.seats)) {
    const family = groupOf(party), expected = { alp: 3, lnp: 74, grn: 9, onp: 2, ind: 0, oth: 0 };
    eq(vicSeats[family], expected[family], `Victoria 2026 ${party}: the joined family still reads the VEC aggregate`);
  }
  eq(victoria.upperHouse.total, 40, "all eight regions return five Council members");
  eq(JSON.stringify(victoria.upperHouse.seats), JSON.stringify({ alp: 6, lnp: 16, grn: 9, onp: 9, ind: 0, oth: 0 }), "Victoria's Council is the complete VEC result");
  eq(emapHead({ history: [victoria.assembly] }), "The Coalition won a majority: 74 seats to the Greens’ 9", "Victoria's headline follows its own final count");
  /* heads on their rules */
  const H = (seats) => ({ history: [{ seats }] });
  eq(emapHead(H({ alp: 94, lnp: 43, ind: 10 })), "Labor won a majority: 94 seats to the Coalition’s 43");
  eq(emapHead(H({ alp: 72, lnp: 73, ind: 5 })), "No party won a majority in the House", "73 of 150 is no majority");
  eq(emapChapeau(H({ alp: 49, lnp: 95, ind: 4 })), "The Coalition won 95 of 148 seats:");
  /* the built page */
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dawn-map-"));
  fs.mkdirSync(path.join(tmp, "assets", "fonts"), { recursive: true });
  for (const f of fs.readdirSync(path.join(ROOT, "assets", "fonts"))) if (f.startsWith("commissioner")) fs.writeFileSync(path.join(tmp, "assets", "fonts", f), "");
  fs.mkdirSync(path.join(tmp, "data"));
  fs.copyFileSync(path.join(ROOT, "data", "np-report.md"), path.join(tmp, "data", "np-report.md"));
  fs.copyFileSync(path.join(ROOT, "data", "polls.json"), path.join(tmp, "data", "polls.json"));
  const built = fs.readFileSync(buildDawn({ root: tmp, assets: A }).emap, "utf8");
  fs.rmSync(tmp, { recursive: true, force: true });
  ok(!/\{\{[A-Za-z:]+\}\}/.test(built), "electoral map: every placeholder filled");
  ok(built.includes("section.hero{margin-top:0}"), "electoral map: map.css's own .hero rule can't push the sunrise down");
  ok(built.includes(".sunk .tsky{opacity:0}") && built.includes("classList.toggle('sunk'"), "electoral map: past the sunrise the bar can't show the sky copy");
  const own = built.lastIndexOf("<script>") + 8;
  new vm.Script(built.slice(own, built.indexOf("</script>", own))); n++;
  /* the map is /map/'s own engine, in Dawn's dress, with the page's menus and rows around it */
  ok(/classList\.add\('mp-dawn'\)/.test(built) && /<script src="\/map\/map\.js\?v=[0-9a-f]{8}"><\/script>/.test(built) && /href="\/map\/map\.css\?v=[0-9a-f]{8}"/.test(built), "electoral map: runs the full map's own script and styles");
  /* one panel: a bar over the map (the election, the chamber, the search, how it's drawn), and the card of figures with the tabs that drive both */
  for (const id of ["dm-bar", "dm-prev", "dm-year", "dm-next", "dm-house", "dm-find", "dm-finder", "dm-places", "dm-as", "dm-card", "dm-tabs", "dm-trail", "dm-opts", "dm-key", "dm-notes", "dm-up", "stage", "cv", "story", "legend", "q", "sugg", "map-h", "em-house", "em-senate", "em-senate-bar", "em-senate-list", "em-senate-maj"]) ok(built.includes(`id="${id}"`), `electoral map: #${id}`);
  for (const id of ["dm-basis", "dm-filters", "dm-side", "em-close"]) ok(!built.includes(`id="${id}"`), `electoral map: the old second panel's #${id} is gone`);
  ok(built.includes(".fd-trigger{") && built.includes(".fd-pop{") && built.includes("const filterSelect=") && built.includes("yearMenu.refresh();") && built.includes("window.__dm={filterSelect,"), "electoral map: Election uses the polls' shared popover and follows the engine, which builds the place menus from the same one");
  ok(built.includes(">" + emapSenateChapeau(E) + "</p>") && /^[A-Z].* held \d+ of 76 Senate seats( each)?:$/.test(emapSenateChapeau(E)), "electoral map: the Senate's line is a whole sentence, painted at build");
  ok(built.includes("' of '+total+' '+name+' seats'"), "electoral map: both chambers' lines name their house");
  ok(built.indexOf('id="replay"') < built.indexOf('class="em-chambers"'), "electoral map: the replay sits over both houses, so the bars start level");
  ok(built.includes("const tick=()=>{paintFederal(i,false);") && built.includes("function finish(){clearTimeout(rpTimer);rpSay(false);paint();paintNow()}"), "electoral map: the replay runs through both chambers, and ends on the election the map is on");
  ok(built.includes(".em-hero{height:auto;min-height:") && built.includes(".em-hero>.now{position:relative") && built.includes("width:100%;max-width:none"), "electoral map: the two stacked chambers use the available width and stay inside a hero with a full viewport minimum");
  ok(built.includes('.em-chambers{grid-template-columns:repeat(2,minmax(0,1fr));gap:36px}'), "electoral map: the chambers sit beside one another on wide screens");
  /* big screens, and a phone turned sideways: the square map, and the figures in the column beside it. The engine asks the stylesheet's question */
  const engine = fs.readFileSync(path.join(ROOT, "map", "map.js"), "utf8"), big = "(min-width:900px),(min-width:600px) and (max-height:560px)";
  ok(built.includes(`@media ${big}{`) && engine.includes(`matchMedia("${big}")`), "electoral map: the layout and the script switch on the same screens");
  ok(built.includes("main .dm .dm-view.mp-view{grid-column:2;grid-row:2;") && built.includes(".dm-card{grid-column:1;grid-row:2;"), "electoral map: the big screen's map is on the right, its figures on the left");
  ok(built.indexOf('id="dm-bar"') < built.indexOf('id="view"') && built.indexOf('id="view"') < built.indexOf('id="dm-card"') && built.indexOf('id="dm-card"') < built.indexOf('id="story"'), "electoral map: a phone reads the bar, the map, then its figures");
  ok(engine.includes('new CustomEvent("dawn-map"') && engine.includes("if (dawnOn()) dawnTheme(T);"), "electoral map: the engine carries its Dawn half");
  const data = JSON.parse(built.match(/<script id="dawn-data" type="application\/json">(.*?)<\/script>/s)[1]);
  for (const y of [...YEARS, "now"]) ok(typeof data.heads[y] === "string" && data.heads[y].length > 20, `electoral map: a heading for ${y}`);
  eq(data.heads.vic26, emapHead({ history: [victoria.assembly] }), "the selected Victorian election reaches the built heading table");
  eq(Object.keys(data).sort().join(), "heads,history,senate,today", "the page carries what its own script reads: seats and state elections come with the engine");
  ok(!/ won /.test(data.heads.now), "electoral map: today's House holds, it didn't win");
  ok([emapHead(E), emapChapeau(E)].every((w) => built.includes(w)), "electoral map: its heads are today's rules");
  ok(!built.includes('href="/map/"') && indexed(built), "electoral map: no link to the version before it (user call 2026-12-25), indexed");
  ok(Buffer.byteLength(built) < 200e3, "electoral map: the page stays light");
  for (const f of ["template.html", "template-polls.html", "template-next.html", "template-leaders.html", "template-mood.html", "template-cycles.html", "template-disagree.html", "template-decided.html"]) {
    const src = fs.readFileSync(path.join(HERE, "dawn", f), "utf8");
    ok(/href="(\.\.\/)?electoral-map\/">electoral map</.test(src) && !/seats <small>soon/.test(src), `${f}'s menu lists the electoral map`);
  }
  for (const f of fs.readdirSync(path.join(HERE, "dawn")).filter(f => /^template.*\.html$/.test(f))) {
    const src = fs.readFileSync(path.join(HERE, "dawn", f), "utf8");
    ok(!/<li><span class="soon">states\b/.test(src), `${f}'s menu omits the inactive States item`);
  }
}
/* 12. the public opinion page: the site's own catalogue component, styles and
   sidecar under a sunrise of its findings */
{
  const src = JSON.parse(fs.readFileSync(path.join(A, "oneoffs-source.json"), "utf8"));
  const topics = src.topics.filter((t) => t.finding);
  const slides = heroSlides(src);
  eq(slides.length, topics.length, "opinion: a slide for every topic's finding");
  const share = (v) => v == null || (Number.isFinite(v) && v >= 0 && v <= 100);
  for (const [i, sl] of slides.entries()) {
    const t = topics[i], b = t.blocks.find((x) => x.id === t.finding.of);
    ok(sl.id === t.id && sl.text === t.finding.text && sl.meta === t.finding.meta && b, `opinion: ${t.id} states the site's finding over the block it reads`);
    ok(sl.of.startsWith(b.title), `opinion: ${t.id} names the figures under it`);
    if (sl.kind === "two") ok(sl.a === b.a && sl.b === b.b, `opinion: ${t.id}'s two shares are the block's`);
    else {
      ok(sl.rows.length > 0 && sl.rows.length <= HERO_ROWS, `opinion: ${t.id}'s rows fit the sunrise`);
      ok(sl.rows.every((r) => sl.kind === "list" ? share(r.v) && r.v != null : share(r.a) && r.a != null && share(r.b)), `opinion: ${t.id}'s rows carry shares`);
    }
    if (sl.kind === "pairs") eq(sl.rows.length + sl.more, b.kind === "tracker" ? b.panels.length : b.rows.length, `opinion: ${t.id} counts the polls it leaves below`);
  }
  const tcss = pubopCss(fs.readFileSync(path.join(HERE, "shared", "public-opinion.css"), "utf8"));
  ok(/\.pubop-bar\s*\{/.test(tcss) && /@media[^{]*\{[^@]*\.pubop-row\s*\{/.test(tcss) && !tcss.includes(".pubop-ss"), "opinion: the site's rules come across, media queries kept, the static article's left out");
  eq((tcss.match(/\{/g) || []).length, (tcss.match(/\}/g) || []).length, "opinion: the lifted rules are whole");
  const file = path.join(ROOT, "public-opinion", "index.html");
  const built = fs.readFileSync(file, "utf8");
  ok(indexed(built), "opinion: indexed under its own address");
  ok(!/\{\{[A-Za-z:]+\}\}/.test(built), "opinion: every placeholder filled");
  ok(built.includes(opinionLede(src, newestPublished(src))), "opinion: today's lede");
  const data = JSON.parse(built.match(/<script id="dawn-data" type="application\/json">(.*?)<\/script>/s)[1]);
  const im = data.immigration;
  ok(im.rows.some(r => r.key === "scanlon-telephone") && im.rows.some(r => r.key === "scanlon-current"), "immigration: separate Scanlon methods");
  const at = (year, method) => im.rows.find(r => r.house === "scanlon" && r.label === year && r.method === method)?.v;
  assert.deepEqual([at("2018", "telephone"), at("2018", "lia"), at("2025", "lia"), at("2025", "blended"), at("2026", "blended")], [44, 44, 50, 52, 59], "immigration: both side-by-side surveys, each filed under its own method (Scanlon 2026, figure 17)"); n++;
  ok(im.rows.filter(r => r.key === "scanlon-current").every(r => r.method === "blended"), "immigration: the line's terms are the blended survey's alone");
  {
    /* the Australian Election Study: "gone too far" is in the line, "should be reduced" beside it and never in it.
       Both as the study prints them (Trends in Australian Political Opinion 1987-2025, charts 132 and 133) */
    const round = (rows) => Object.fromEntries(rows.map((r) => [r.label, Math.round(r.v)])), aes = im.rows.filter((r) => r.house === "aes");
    assert.deepEqual(round(aes), { 1990: 58, 1993: 70, 1996: 63, 1998: 44, 2001: 35, 2004: 31, 2007: 40, 2010: 52, 2013: 42, 2016: 40, 2019: 45, 2022: 26 }, "immigration: the Election Study's too-far shares are chart 132's"); n++;
    assert.deepEqual(round(im.policy), { 1996: 63, 1998: 48, 2001: 37, 2004: 35, 2007: 46, 2010: 52, 2013: 41, 2016: 42, 2019: 49, 2022: 30, 2025: 53 }, "immigration: its should-be-reduced shares are chart 133's"); n++;
    ok(im.policy.every((r) => r.key === "aes-reduce") && !im.rows.some((r) => r.key === "aes-reduce"), "immigration: one sample is never counted twice: the policy question stays out of the line");
    /* the integrated file labels this question's answers agree/disagree; the extractor corrects them, so a re-extract keeps the correction */
    const inc = JSON.parse(fs.readFileSync(path.join(HERE, "..", "data", "aes-all", "imginc.json"), "utf8")), fixes = fs.readFileSync(path.join(HERE, "analysis", "aes-all", "extract-all.py"), "utf8");
    assert.deepEqual(inc.names, ["Increased a lot", "Increased a little", "Remain about the same", "Reduced a little", "Reduced a lot"], "aes-trends: the immigration numbers question carries its own answers"); n++;
    ok([inc.label, ...inc.names, ...inc.short].every((s) => fixes.includes(JSON.stringify(s))), "aes-trends: and the extractor writes the same ones");
    { const { aesMode } = await import("./dawn/aes-lib.mjs"); eq(new Set(aesMode("imginc", inc).qs[0].abbr).size, 5, "aes-trends: on a phone its five answers have five different names"); }
    ok(aes.every((r) => r.key === (+r.label < 2019 ? "aes-paper" : "aes-online")), "immigration: the Election Study's paper-first and online-first waves are separate methods");
    ok(Math.floor(im.trend[0].x) === 1990 && im.sources.aes.startsWith("https://australianelectionstudy.org/"), "immigration: the line starts with the 1990 election, its source named");
    const jsx = fs.readFileSync(path.join(HERE, "shared", "rd-public-opinion.jsx"), "utf8");
    ok(jsx.includes("Should be reduced (Election Study), not in the line") && jsx.includes("marks.map("), "immigration: the policy dots are named over the chart, where a phone shows it");
  }
  ok(im.scores.filter(r => r.house === "scanlon" && r.label === "2025").every(r => r.v === 51), "immigration: the backtest scores 2025 as first printed, and never a figure published a year late");
  ok(im.trend.every((r,i) => (!i || r.x > im.trend[i-1].x) && 0 < r.lo && r.lo < r.v && r.v < r.hi && r.hi < 100), "immigration: chronological estimates within their probability intervals");
  ok(im.scores.some(r => r.last != null) && im.scores.every(r => Number.isFinite(r.expanded.v) && Number.isFinite(r.direct.v)), "immigration: both models tested on the same targets");
  {
    const { SETTINGS, accuracyNote, leanNote } = await import("./dawn/immigration-model.mjs");
    ok(Object.values(SETTINGS).every((g) => g.length >= 6 && g.every((v, i) => !i || v > g[i - 1])), "immigration: all three settings are weighed over a range, none fixed");
    ok(im.check.accuracy.n >= 20 && im.check.accuracy.model > 0 && im.check.accuracy.last > 0, "immigration: the accuracy claim rests on every past reading it can be tried on, not a handful");
    assert.deepEqual(im.notes, [accuracyNote(im.check.accuracy), leanNote(im.check.lean)], "immigration: the page's two verdicts are the rules' own"); n++;
    ok(Object.keys(im.check.lean.without).sort().join() === [...new Set(im.rows.map((r) => r.house))].sort().join() && im.check.lean.all === im.trend.at(-1).v, "immigration: today's figure is retried without each survey in turn");
    /* each verdict, only where its figures carry it */
    ok(accuracyNote({ n: 23, model: 5.65, last: 5.26, t: 0.54 }).includes("did no better or worse than repeating that survey’s last figure: missing by 5.7 points on average against 5.3, not a significant difference."), "immigration: a gap within chance is called neither way");
    ok(accuracyNote({ n: 23, model: 3.1, last: 5.2, t: -2.4 }).includes("came closer than repeating that survey’s last figure, missing by 3.1 points"), "immigration: closer only when significant");
    ok(accuracyNote({ n: 23, model: 6.9, last: 5.2, t: 2.1 }).includes("did worse than repeating"), "immigration: and worse when it is");
    eq(leanNote({ all: 54.47, without: { scanlon: 55.29, secnewgate: 57.44, resolve: 54.52 } }), "Today’s figure leans most on SEC Newgate: without its readings it would be 57.4%, not 54.5%.");
    eq(leanNote({ all: 54.47, without: { scanlon: 55.29, secnewgate: 53.9 } }), "Leaving out any one survey moves today’s figure by less than a point.");
    ok(/model\.notes\.map\(\(s\) => <p key=\{s\}>/.test(fs.readFileSync(path.join(HERE, "shared", "rd-public-opinion.jsx"), "utf8")), "immigration: both verdicts are printed under Surveys and method");
  }
  {
    const { ANCHOR, SETTINGS, leanNote, trumpModel } = await import("./dawn/trump-model.mjs");
    const { accuracyNote } = await import("./dawn/immigration-model.mjs");
    const block = src.topics.find((t) => t.id === "trump-us").blocks.find((b) => b.id === "trump"), tm = data.trump;
    eq(JSON.stringify(tm), JSON.stringify(trumpModel(block)), "trump: the page's model is the sidecar's readings, refitted");
    ok(tm.trend.every((r) => r.fav.lo < r.fav.v && r.fav.v < r.fav.hi && r.unf.lo < r.unf.v && r.unf.v < r.unf.hi && r.fav.v > 0 && r.unf.v < 100), "trump: favourable and unfavourable each sit within their interval");
    ok(tm.trend.every((r) => { const t = tm.rows.length && r.fav.v + r.unf.v; return t > 50 && t < 100 && Math.abs((r.fav.v - r.unf.v) - r.v) < 0.02; }), "trump: the two shares always difference to the net line");
    eq(tm.rows.length, block.panels.reduce((s, p) => s + p.points.length, 0), "trump: every reading on the site's chart reaches the model");
    ok(Object.values(SETTINGS).every((g) => g.length >= 6 && g.every((v, i) => !i || v > g[i - 1])), "trump: all three settings are weighed over a range, none fixed");
    ok(tm.trend.every((r, i) => (!i || r.x > tm.trend[i - 1].x) && -100 < r.lo && r.lo < r.v && r.v < r.hi && r.hi < 100), "trump: chronological estimates within their probability intervals");
    ok(Math.abs(tm.trend.at(-1).x - Math.max(...tm.rows.map((r) => r.x))) < 1e-3 && tm.asOf === tm.rows.at(-1).field.end, "trump: the line ends on the newest reading");
    assert.deepEqual(tm.anchor, ["freshwater", "redbridge", "secnewgate"], "trump: the line's terms are the three that offer a middle answer"); n++;
    eq(trumpModel({ ...block, panels: block.panels.filter((p) => p.house !== ANCHOR[0]) }), null, "trump: no line without all three");
    /* a pollster new to the question gets a lean of its own and does not move the terms much */
    const extra = { house: "newcomer", points: [{ ...block.panels[0].points.at(-1), v: -20 }] };
    ok(Math.abs(trumpModel({ ...block, panels: [...block.panels, extra] }).trend.at(-1).v - tm.trend.at(-1).v) < 3, "trump: one reading from a new pollster 30 points off barely moves today");
    assert.deepEqual(tm.notes, [accuracyNote(tm.check.accuracy, "pollster"), leanNote(tm.check.lean)], "trump: the page's two verdicts are the rules' own"); n++;
    ok(Object.keys(tm.check.lean.without).sort().join() === [...new Set(tm.rows.map((r) => r.house))].sort().join() && tm.check.lean.all === tm.trend.at(-1).v, "trump: today's figure is retried without each pollster in turn");
    eq(leanNote({ all: -56.26, without: { secnewgate: -51.78, essential: -56.65 } }), "Today’s figure leans most on SEC Newgate: without its readings it would be −51.8, not −56.3.");
    eq(leanNote({ all: -56.26, without: { secnewgate: -55.9 } }), "Leaving out any one pollster moves today’s figure by less than a point.");
    ok(accuracyNote({ n: 12, model: 4.95, last: 5.49, t: -0.5 }, "pollster").includes("did no better or worse than repeating that pollster’s last figure: missing by 5.0 points"), "trump: a gap within chance is called neither way");
  }
  eq(JSON.stringify(data.slides), JSON.stringify(slides), "opinion: the page's slides are today's");
  const po = built.match(/href="\.\.\/(po\.[0-9a-f]{8}\.json)"/)[1], app = built.match(/src="\.\.\/(po-app\.[0-9a-f]{8}\.js)"/)[1];
  eq(fs.readFileSync(path.join(ROOT, po), "utf8"), fs.readFileSync(path.join(A, "oneoffs-source.json"), "utf8"), "opinion: its sidecar is the site's own");
  const code = fs.readFileSync(path.join(ROOT, app), "utf8");
  new vm.Script(code); n++;
  ok(code.includes("PublicOpinionBody") && code.includes("function rdTabsKey("), "opinion: its script is the site's component and the helpers it borrows");
  /* every global the component takes from the app it was written for, the page provides */
  const jsx = fs.readFileSync(path.join(HERE, "shared", "rd-public-opinion.jsx"), "utf8");
  for (const g of ["TrendChart", "useNarrow", "MQ_PHONE"]) ok(!jsx.includes(g) || built.includes(`window.${g}=`), `opinion: the page provides ${g}`);
  const polls = new Set(JSON.parse(fs.readFileSync(path.join(A, "dawn-polls.json"), "utf8")).polls.map((p) => p.k));
  ok(data.rows.length > 0 && data.rows.every((k) => polls.has(k)), "opinion: a chart's dot links only a poll the polls page has");
  const own = built.indexOf("<script>\n{") + 8;
  new vm.Script(built.slice(own, built.indexOf("</script>", own))); n++;
  for (const f of ["template.html", "template-polls.html", "template-next.html", "template-leaders.html", "template-mood.html", "template-cycles.html", "template-disagree.html", "template-decided.html", "template-emap.html"])
    ok(/href="(\.\.\/)?public-opinion\/">public opinion</.test(fs.readFileSync(path.join(HERE, "dawn", f), "utf8")), `${f}'s menu lists public opinion`);
  /* each release that asked more links to its questions from its poll */
  const by = rowQuestions(src), pollsPage = fs.readFileSync(path.join(ROOT, "polls", "index.html"), "utf8");
  eq([...by.keys()].filter((k) => !polls.has(k)).join(" "), "", "opinion: every release with questions has its row on the polls page");
  const carried = JSON.parse(pollsPage.match(/<script id="polls-data" type="application\/json">(.*?)<\/script>/s)[1]).polls.filter((p) => p.po);
  ok(by.size > 0 && carried.length === by.size && carried.every((p) => JSON.stringify(p.po) === JSON.stringify(by.get(p.k))), "opinion: the polls page carries each release's questions");
  ok(pollsPage.includes('href="../public-opinion/?pollster=') && built.includes("window.AP.pubopGo('pubop-p-'+from"), "opinion: a poll's link, and the trip that answers it");
  ok(jsx.includes("window.AP.pubopGo = (h, wave)"), "opinion: the component still offers the trip");
}
/* the front pages are listed, each with its own description; the old site is not */
{
  const sm = fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8");
  for (const dir of Object.keys(PAGE_DESC)) {
    const url = "https://auspoltracker.com/" + (dir ? dir + "/" : "");
    const page = fs.readFileSync(path.join(ROOT, dir, "index.html"), "utf8");
    ok(sm.includes(`<loc>${url}</loc>`) && page.includes(`<link rel="canonical" href="${url}">`) && indexed(page), `/${dir}: in the sitemap and indexed`);
  }
}
/* ---- vote switching, economy, preference flows and the change log ---------- */
{
  const vmCtx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(A, "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8"), vmCtx);
  const M = vmCtx.window.AUSPOL;
  const S0 = JSON.parse(fs.readFileSync(path.join(A, "dawn-switching.json"), "utf8"));
  const C = await import("./dawn/copy.mjs");
  const sw = () => JSON.parse(JSON.stringify(S0));
  /* the page quotes the main site's own switching figures */
  for (const g of M.onSources.going) for (const d of g.dests) eq(S0.rows[g.id].dests[d.id].v, d.now.v, `switching: ${g.id} ${d.id} is the main site's figure`);
  eq(S0.rows.onp.dests.kept.v, M.onSources.kept.v ?? M.onSources.kept.now.v, "switching: One Nation's kept share is the main site's");
  for (const sr of M.onSources.series) eq(S0.toOn[sr.id].v, sr.rate.now.v, `switching: ${sr.id}'s rate to One Nation is the main site's`);
  eq(JSON.stringify(S0.flows), JSON.stringify(M.switchFlows.flows), "switching: the flow diagram draws the model's table");
  ok(S0.months.length === S0.rows.lnp.dests.kept.m.length && S0.months.length === S0.rows.onp.dests.onp?.m.length || S0.months.length === S0.rows.onp.dests.kept.m.length, "switching: every row runs the same months");
  eq(S0.months.at(-1).x.toFixed(2), (() => { const [y, mo, d] = S0.asOf.split("-").map(Number); return (y + (Date.UTC(y, mo - 1, d) - Date.UTC(y, 0, 1)) / 86400000 / 365).toFixed(2); })(), "switching: the lines end today");
  /* every branch of the flow head */
  let S = sw(); S.gains.lnp = { ...S.gains.lnp, v: 60, lo: 52, hi: 68 };
  eq(C.switchGainStory(S).head, "Most of One Nation’s new voters came from the Coalition", "switching: a majority only when the low end clears half");
  S = sw(); S.gains.lnp = { ...S.gains.lnp, v: 55, lo: 45, hi: 63 }; S.gains.alp = { ...S.gains.alp, v: 22, lo: 16, hi: 28 }; S.gains.oth.hi = 25; S.gains.oth.v = 20;
  eq(C.switchGainStory(S).head, "The Coalition is One Nation’s biggest source of new voters", "switching: else the biggest source, clear of the next");
  S = sw(); S.gains.lnp = { ...S.gains.lnp, v: 40, lo: 30, hi: 50 }; S.gains.alp = { ...S.gains.alp, v: 35, lo: 25, hi: 45 };
  eq(C.switchGainStory(S).head, "One Nation’s new voters have come from several parties", "switching: else no single source");
  /* a share is never said more precisely than its margin */
  eq(C.swShare(34.6, 6.8), "About one in three", "switching: inside the interval reads About");
  eq(C.swShare(38.5, 1), "Almost two in five", "switching: clear of the fraction says which side");
  S = sw(); S.compare.apart = false;
  eq(C.switchOnHead(S), "Coalition and Labor voters have moved to One Nation at much the same rate", "switching: rates not apart");
  /* a party's own head: a change only when it passes */
  S = sw(); S.rows.lnp.dests.kept.trend = { ...S.rows.lnp.dests.kept.trend, sig: true, chg: -6 };
  eq(C.switchGoHead(S, "lnp"), "The Coalition is keeping fewer of its 2025 voters than in February", "switching: a clear fall");
  S = sw(); S.rows.grn.dests.kept.trend = { ...S.rows.grn.dests.kept.trend, sig: false };
  ok(/^The Greens have kept .+ of their 2025 voters, with no clear change since February$/.test(C.switchGoHead(S, "grn")), "switching: no clear change, plural verb: " + C.switchGoHead(S, "grn"));
  S = sw(); for (const d of Object.values(S.rows.lnp.dests)) d.trend.sig = false;
  eq(C.switchGoNote(S, "lnp"), "No move to another party has clearly changed since February.", "switching: no moves");
  /* the retention head names only a party apart from all three others */
  S = sw(); for (const k of Object.keys(S.keptApart)) S.keptApart[k] = false;
  eq(C.switchKeptHead(S), "No party stands out for keeping its 2025 voters, or for losing them", "switching: nobody apart");
  S = sw(); for (const k of Object.keys(S.keptApart)) S.keptApart[k] = /(^lnp\||\|lnp$)/.test(k);
  S.rows.lnp.dests.kept.v = 40;
  eq(C.switchKeptHead(S), "The Coalition has lost more of its 2025 voters than any other party", "switching: only the worst apart");
  const swPage = fs.readFileSync(path.join(ROOT, "vote-switching", "index.html"), "utf8");
  ok(!/\{\{[A-Za-z]+\}\}/.test(swPage) && swPage.includes(C.switchGainStory(S0).head), "switching: the built page carries its head");
  const pollsKeys = new Set(JSON.parse(fs.readFileSync(path.join(A, "dawn-polls.json"), "utf8")).polls.map((q) => q.k));
  eq(S0.polls.filter((q) => q.k && !pollsKeys.has(q.k)).length, 0, "switching: every dot's link has a row on the polls page");

  /* economy: the main site's releases and prints, and the heads' branches */
  const E = await import("./dawn/economy-data.mjs");
  const POPDATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "population.json"), "utf8"));
  const POPHIST = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "population-history.json"), "utf8"));
  const PEERDATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "homes-peers.json"), "utf8"));
  const PRICEDATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "house-prices.json"), "utf8"));
  const TAXDATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "tax-burden.json"), "utf8"));
  const DEBTDATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "public-debt.json"), "utf8"));
  const SPENDDATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "gov-spending.json"), "utf8"));
  const NOMLOOK = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "nom-outlook.json"), "utf8"));
  const EC = E.economyData(M, D0, POPDATA, POPHIST, PEERDATA, PRICEDATA, TAXDATA, DEBTDATA, SPENDDATA, NOMLOOK, null, JSON.parse(fs.readFileSync(path.join(ROOT, "data", "spend-functions.json"), "utf8")));
  /* where the federal dollar goes: every row's parts make the whole, and the newest year on file is the last row */
  if (!EC.budget.rows.every((r) => Math.abs(r.v.reduce((s, v) => s + v, 0) - 100) < 0.01 && r.v.every((v) => v >= 0))) throw new Error("budget chart: a row's parts don't make 100%");
  if (EC.budget.rows[0].y !== 1965 || EC.budget.rows.at(-1).y < 2026) throw new Error("budget chart: the rows' span");
  const jobYouth = EC.jobs.lanes.find((l) => l.id === "youth");
  ok(jobYouth && jobYouth.dates.at(-1) === M.macro.youthUnemp.rows.at(-1).date && jobYouth.line.at(-1)[1] === M.macro.youthUnemp.rows.at(-1).v, "economy: youth unemployment is its own 15–24 labour-force lane");
  const cash = EC.inflation.rate.find((l) => l.id === "cashRate");
  ok(cash && cash.observed === M.macro.cashRate.rows.at(-1).v, "economy: smoothed cash line keys the unsmoothed latest target");
  eq(cash.line.at(-1)[1], M.macro.cashRateSmooth.rows.at(-1).v, "economy: the plotted cash figure is the renormalised smoothed read");
  const tsyInfl = EC.inflation.rate.find((l) => l.id === "tsyFc");
  ok(tsyInfl && tsyInfl.dates.length === 5 && tsyInfl.dates[1] === "2027-06-30" && tsyInfl.dates.at(-1) === "2030-06-30" && tsyInfl.line.at(-1)[1] === 2.5, "economy: all four Treasury CPI forecasts join the measured print, through June 2030");
  eq(EC.inflation.gap.find((l) => l.id === "tsyFc").line.at(-1)[1], 0, "economy: the same Treasury forecast reads as 0 excess on the 2.5% target-gap view");
  ok(EC.jobs.forecastNote.includes("December 2026 mid-year update") && !EC.jobs.forecastNote.includes("AFR"), "economy: unemployment forecast provenance no longer points to pre-release reporting");
  /* population: the printed series, their shares, and the heads' branches */
  const Pop = await import("./population.mjs");
  eq(Pop.populationGuard(POPDATA.rows).length, 0, "population: the filed series passes its guard");
  for (const id of Object.keys(Pop.HOMES)) eq(Pop.homesGuard(id, POPDATA[id]).length, 0, `population: the filed ${id} series passes its guard`);
  ok(Pop.populationGuard(POPDATA.rows.slice(0, -1), POPDATA.rows).length > 0, "population: a shorter pull is refused");
  const months = "TIME_PERIOD,OBS_VALUE,UNIT_MULT\n2025-01,1,0\n2025-02,2,0\n2025-03,3,0\n2025-04,4,0\n";
  eq(JSON.stringify(Pop.homeRows(months)), JSON.stringify([["2025-03-31", 6]]), "population: months add into whole quarters only");
  const PO = EC.population, last = POPDATA.rows.at(-1), yearAgo = POPDATA.rows.at(-5);
  eq(PO.lanes[0].line.at(-1)[1], Math.round((last[1] - yearAgo[1]) / yearAgo[1] * 1e6) / 1e4, "population: growth is the change over a year");
  eq(PO.sums[0].line.at(-1)[1], Math.round(last[1] * 10) / 1e4, "population: the totals end on the ABS count");
  eq(PO.sums[1].line[0][1] + PO.sums[2].line[0][1], 0, "population: each source is added up from zero");
  eq(PO.lanes[0].dates[0], "1861-12-31", "population: growth starts with the split, in 1861");
  ok(E.POP_BREAKS.every((y) => !PO.lanes[0].dates.includes(y + "-12-31") && PO.lanes[2].dates.includes(y + "-12-31")), "population: a year the counting changed has sources and no total");
  ok(PO.lanes[0].dates.every((d, i, a) => !i || d > a[i - 1]), "population: calendar years hand over to rolling years in order");
  eq(PO.split.s, "New migration count (+25%)", "population: the rule is labelled with the ABS's measured difference");
  /* NOM outlooks join Growth only: observed years, totals and the actual-only head remain untouched */
  const POActual = E.populationData(POPDATA, POPHIST);
  assert.deepEqual(PO.sums, POActual.sums, "population outlook: no forecast amounts enter population sums");
  assert.deepEqual(PO.lanes.slice(0, 3), POActual.lanes, "population outlook: every observed growth lane stays unchanged");
  eq(PO.head, POActual.head, "population outlook: the latest-actual long-run head does not advance");
  const absLook = PO.lanes.find((L) => L.id === "nomAbsLeading"), tsyLook = PO.lanes.find((L) => L.id === "nomTreasuryForecast");
  eq(NOMLOOK.abs.annual.nomPeople, 254400, "population outlook: ABS annual indicator remains the sourced 254,400 people");
  eq(NOMLOOK.abs.quarterly.nomPeople, 53930, "population outlook: its 53,930 quarterly amount stays a separate record");
  near(absLook.line.at(-1)[1], 254400 / 1000 / POPDATA.rows.find((r) => r[0] === "2025-09-30")[1] * 100, 0.0001, "population outlook: ABS rate is derived against September 2025 population");
  eq(absLook.basis[0].denominatorThousands, 27710.8, "population outlook: ABS matches its denominator to the preceding same-quarter end");
  assert.deepEqual(tsyLook.basis.map((r) => r.denominatorThousands), [27614, 28012, 28364, 28700, 29036], "population outlook: every Treasury year gets its own preceding-financial-year denominator");
  assert.deepEqual(tsyLook.line.map((p) => p[1]), [1.0683, 0.8746, 0.7933, 0.784, 0.7749], "population outlook: Treasury's derived forecast rates retain all five sourced NOM records");
  ok(absLook.fc > absLook.line[0][0] && absLook.dash && absLook.fcLabel.includes("leading indicator") && tsyLook.fcLabel.includes("Budget forecast"), "population outlook: ABS and Treasury stay distinct dashed future labels");
  ok(PO.note.includes("early ABS modelling") && PO.note.includes("Budget forecasts, not targets") && PO.note.includes("derived, not published as a rate"), "population outlook: source note makes model, forecast-not-target and derived-rate status explicit");
  /* why the older migration isn't scaled up: between censuses the sources already outrun the count */
  for (const [a, b] of [["1986-09-30", "1991-06-30"], ["1991-09-30", "1996-06-30"], ["1996-09-30", "2001-06-30"], ["2001-09-30", "2006-06-30"]]) {
    const over = POPDATA.rows.reduce((s, r, i) => (r[0] >= a && r[0] <= b ? s + r[2] + r[3] - (r[1] - POPDATA.rows[i - 1][1]) : s), 0);
    ok(over > 0, `population: ${a.slice(0, 4)}–${b.slice(0, 4)}'s sources already exceed its growth`);
  }
  /* the ABS's calendar years and its quarterly count are one series where both run */
  eq(Math.round(POPHIST.rows.at(-1)[1] / 100), Math.round(POPDATA.rows.find((r) => r[0] === "1981-12-31")[1] * 10), "population: the two files agree where they meet");
  /* sources add up exactly in a quiet year of the old record */
  const y1951 = POPHIST.rows.findIndex((r) => r[0] === 1951), [, pop51, b51, d51, m51] = POPHIST.rows[y1951];
  eq(pop51 - POPHIST.rows[y1951 - 1][1], b51 - d51 + m51, "population: 1951's two sources make its growth");
  /* the long-run heads: a record, else a thirty-year mark, else the distance from the average */
  const yr2 = (vals, from = 1950) => vals.map((v, i) => [from + i + "-12-31", v]);
  const flat = Array(40).fill(10);
  eq(E.longHead("Home completions per person", yr2([...flat, 7]), true), "Home completions per person are at a record low, 30% below their post-1950 average", "long: a record low");
  eq(E.longHead("Population growth", yr2([...flat, 11]), false), "Population growth is at a record high, 10% above its post-1950 average", "long: a record high");
  eq(E.longHead("Population growth", yr2([...flat, 9.5]), false), "Population growth is at a record low for the years since 1950", "long: a record close to the average");
  eq(E.longHead("Population growth", yr2([5, ...flat, 7]), false), "Population growth is the lowest since 1950", "long: lowest in 30 years or more");
  eq(E.longHead("Population growth", yr2([15, ...flat, 13]), false), "Population growth is the highest since 1950", "long: highest in 30 years or more");
  eq(E.longHead("Population growth", yr2([5, 15, ...flat, 5, 15, 7]), false), "Population growth is 30% below its post-1950 average", "long: else the average");
  eq(E.longHead("Home completions", yr2([5, 15, ...flat, 5, 15, 10.5]), true), "Home completions are in line with their post-1950 average", "long: in line");
  eq(E.longAverage([["2000-12-31", 1], ["2001-03-31", 50], ["2001-12-31", 3], ["2002-03-31", 9]]), 2, "long: the average is of calendar years");
  /* the average may start after the record does; the record is still the whole record */
  eq(E.longAverage([["1999-12-31", 90], ["2000-12-31", 1], ["2001-12-31", 3], ["2002-03-31", 9]], 2000), 2, "long: an average from a year of its own");
  eq(E.longHead("Population growth", yr2([30, 2, ...flat, 5, 15, 7]), false, 1952), "Population growth is 30% below its post-1952 average", "long: the average is named for the year it starts");
  eq(E.longHead("Population growth", yr2([30, 2, ...flat, 31]), false, 1952), "Population growth is at a record high, 210% above its post-1952 average", "long: a record is of every year on file, before the average starts too");
  eq(E.longHead("Population growth", yr2([30, 2, ...flat, 29]), false, 1952), "Population growth is the highest since 1950", "long: and so is the highest since");
  eq(PO.avgFrom, 1946, "population: growth is set against the years from 1946");
  const from46 = PO.lanes[0].dates.map((d, i) => [d, PO.lanes[0].line[i][1]]).filter(([d]) => d.endsWith("-12-31") && d >= "1946" && d < PO.lanes[0].dates.at(-1)).map((q) => q[1]);
  near(PO.avg, from46.reduce((s, v) => s + v, 0) / from46.length, 0.0002, "population: the dashed line is the mean of the calendar years from 1946");
  ok(!/post-1861/.test(PO.head) && PO.note.includes("calendar years from 1946"), "population: the head and the note name the same average");
  eq(E.totalsHead(27.9, 1.15, 1860), "Australia’s population is 24 times what it was in 1860", "long: the totals");
  ok(EC.housing.person.every((l) => l.line.length > 190 && l.dates[0].slice(0, 4) <= "1956"), "housing: per person runs from the first homes");
  ok(EC.housing.person.length === 2 && EC.housing.counts.length === 3, "housing: the homes views hold the homes alone");
  { const [apt, pub] = EC.housing.mix, sum = (rows) => rows.slice(-4).reduce((t, q) => t + q[1], 0), near = (v) => Math.round(v * 1e4) / 1e4;
    eq(apt.dates[0], "1992-06-30", "housing: the apartment share starts with the first whole year of apartments");
    eq(apt.line.at(-1)[1], near(sum(POPDATA.apartments) / sum(POPDATA.approved) * 100), "housing: apartments are a share of all homes approved in the same year");
    ok(pub.dates[0].startsWith("1956") && pub.line.every((p) => p[1] >= 0 && p[1] < 35), "housing: the public share runs from the first whole year");
    const done = POPDATA.completed.filter((q) => q[0] <= POPDATA.privateCompleted.at(-1)[0]);
    eq(pub.line.at(-1)[1], near((1 - sum(POPDATA.privateCompleted) / sum(done)) * 100), "housing: public is what private leaves of all completed"); }
  { const Peers = await import("./homes-peers.mjs");
    const realFetch = globalThis.fetch, realTimeout = globalThis.setTimeout;
    try {
      const waits = [];
      globalThis.setTimeout = (fn, ms) => { waits.push(ms); fn(); };
      let calls = 0;
      globalThis.fetch = async () => new Response("blocked", { status: ++calls < 3 ? 403 : 200 });
      ok((await Peers.get("https://example.test/fred.csv")).ok && calls === 3, "peers: a transient 403 is retried successfully");
      eq(waits.join(","), "1500,3000", "peers: retries pause between attempts");
      calls = 0;
      globalThis.fetch = async () => { calls++; return new Response("blocked", { status: 403 }); };
      await assert.rejects(Peers.get("https://example.test/fred.csv"), /HTTP 403/);
      eq(calls, 3, "peers: a persistent 403 still fails after the bounded retries");
      eq(waits.join(","), "1500,3000,1500,3000", "peers: no wait follows the final failed attempt");
    } finally {
      globalThis.fetch = realFetch;
      globalThis.setTimeout = realTimeout;
    }
    for (const id of Object.keys(Peers.PEERS)) eq(Peers.peerGuard(id, PEERDATA[id]).length, 0, `peers: the filed ${id} series passes its guard`);
    ok(Peers.peerGuard("nz", PEERDATA.nz.slice(0, -1), PEERDATA.nz).length > 0, "peers: a shorter pull is refused");
    ok(Peers.peerGuard("us", PEERDATA.us.filter((r, i) => i !== 40)).length > 0, "peers: a missing quarter is refused");
    const months = new Map(Array.from({ length: 15 }, (_, i) => [new Date(Date.UTC(1999, 9 + i, 1)).toISOString().slice(0, 7), 10]));
    eq(JSON.stringify(Peers.usRows(months, new Map([["2000-09", 1000], ["2000-12", 1000]]))), JSON.stringify([["2000-09-30", 120, 1000], ["2000-12-31", 120, 1000]]), "peers: permits are added over twelve months");
    eq(JSON.stringify([...Peers.fredMonths("observation_date,PERMITNSA_20261219\n1959-01-01,75.7\n1959-02-01,79.0")]), '[["1959-01",75.7],["1959-02",79]]', "peers: ALFRED's current-vintage CSV column reads");
    eq(Peers.fredCsvUrl("PERMITNSA"), "https://alfred.stlouisfed.org/graph/alfredgraph.csv?id=PERMITNSA", "peers: the accessible St Louis Fed CSV host");
    eq(JSON.stringify(Peers.nzRows("Period,Data_value,Series_title_1\n2000.02,5,New Zealand\n2000.03,6,New Zealand\n2000.03,9,Otago Region")), JSON.stringify([["2000-03-31", 6]]), "peers: the country's quarter ends alone");
    eq(Peers.nzReleaseUrl("2026-09").split("/").at(-1), "building-consents-issued-september-2026.zip", "peers: a release's address");
    const [au, nz, us] = EC.housing.compare;
    eq(au.line.at(-1)[1], EC.housing.person[1].line.at(-1)[1], "compare: Australia is the approvals per person");
    eq(nz.line.at(-1)[1], PEERDATA.nz.at(-1)[1], "compare: New Zealand is Stats NZ's own rate");
    eq(us.line.at(-1)[1], Math.round(Peers.usPer1000(PEERDATA.us.at(-1)) * 1e4) / 1e4, "compare: the US is permits over population");
    eq(Peers.euGuard(PEERDATA.eu).length, 0, "peers: the filed European series pass their guard");
    ok(Peers.euGuard({ ...PEERDATA.eu, DE: PEERDATA.eu.DE.slice(0, -1) }, PEERDATA.eu).length > 0, "peers: a shorter European series is refused");
    ok(Peers.euGuard({ ...PEERDATA.eu, FR: undefined }).length > 0, "peers: a missing country is refused");
    const stat = { id: ["freq", "geo", "time"], size: [1, 2, 2], dimension: { geo: { category: { index: { DE: 0, FR: 1 } } }, time: { category: { index: { 2024: 0, 2025: 1 } } } }, value: { 0: 5, 3: 8 } };
    eq(JSON.stringify(Peers.estatTable(stat)), JSON.stringify({ DE: { 2024: 5 }, FR: { 2025: 8 } }), "peers: Eurostat's flat values find their country and year");
    eq(JSON.stringify(Peers.euRows({ DE: { 2024: 200, 2025: 210 } }, { DE: { 2025: 80000000 } }).DE), JSON.stringify([["2024-12-31", 200, 80000000]]), "peers: a year takes the population as the next began");
    const fr = EC.housing.compare.find((L) => L.id === "fr");
    eq(fr.line.at(-1)[1], Math.round(Peers.euPer1000(PEERDATA.eu.FR.at(-1)) * 1e4) / 1e4, "compare: a European line is permits over population");
    ok(EC.housing.compare.length === 4 + Object.keys(Peers.EUROPE).length && fr.annual && !au.annual && new Set(EC.housing.compare.map((L) => L.id)).size === EC.housing.compare.length, "compare: every country once, Europe's marked as calendar years");
    for (const id of Object.keys(Peers.MORE)) eq(Peers.moreGuard(id, PEERDATA[id]).length, 0, `peers: the filed ${id} series passes its guard`);
    ok(Peers.moreGuard("england", PEERDATA.england.filter((r, i) => i !== 9)).length > 0, "peers: England with a year missing is refused");
    eq(JSON.stringify(Peers.caRows(new Map([["2000-01", 1], ["2000-04", 2], ["2000-07", 3], ["2000-10", 4]]), new Map([["2001-01", 500]]))), JSON.stringify([["2000-12-31", 10, 500]]), "peers: Canada's four quarters over the population as the next began");
    eq(JSON.stringify([...Peers.statcanSeries('"REF_DATE","GEO","VALUE"\n"2000-01-01","Canada","7"\n"2000-01-01","Ontario, east","9"', { GEO: "Canada" })]), '[["2000-01",7]]', "peers: Statistics Canada's quoted rows");
    eq(JSON.stringify(Peers.englandRows([["Calendar year", "All Starts", "All Completions"], ["2001", "5", "1,200"], ["2002 [x]", "5", "1,300"]], '"Title","x"\n"2001","100000"\n"2002","101000"')), JSON.stringify([["2001-12-31", 1200, 100000], ["2002-12-31", 1300, 101000]]), "peers: England's completions beside ONS's population");
    const [dau, dus, dca, deng] = EC.housing.compareDone;
    eq(dau.line.at(-1)[1], EC.housing.person[0].line.at(-1)[1], "compare: completed, Australia is its completions per person");
    ok(dus.id === "us" && dca.dates.at(-1).startsWith("2022") && deng.annual, "compare: completed holds the US, Canada to 2022 and England");
    eq(E.compareHead(EC.housing.compare), EC.housing.head.compare, "compare: the approved head");
    ok(EC.housing.head.compareDone.includes("Australia completed"), "compare: the completed head says completed");
    const L = (id, v, y = "2025") => ({ id, dates: [y + "-12-31", "2026-03-31"], line: [[2026, v], [2026.2, 99]] });
    const said = (a, ...others) => E.compareHead([L("au", a), L("eu", 100), L("zz", 1, "2019"), { ...L("ca", 100), starts: true }, ...others.map((v, k) => ({ ...L("c" + k, v), name: "C" + k }))]);
    eq(said(7, 5, 4, 3, 2), "In 2025 Australia approved more homes per person than any of the 4 other countries here", "compare: first, without the EU, Canada's starts or a country that stopped");
    eq(said(1, 5, 4, 3, 2), "In 2025 Australia approved fewer homes per person than any of the 4 other countries here", "compare: last");
    eq(said(7, 5, 4, 3, 9), "In 2025 Australia approved more homes per person than 3 of the 4 other countries here", "compare: ahead of most");
    eq(said(5, 4, 8, 9, 6), "In 2025 Australia approved fewer homes per person than 3 of the 4 other countries here", "compare: behind most");
    eq(said(7, 5, 4), "In 2025 Australia approved more homes per person than C0 or C1", "compare: a few are named");
    eq(said(3, 5, 4), "In 2025 Australia approved fewer homes per person than C0 or C1", "compare: a few, all ahead");
    eq(said(5, 4, 8, 3), "In 2025 Australia approved more homes per person than C0 and C2, and fewer than C1", "compare: a few, either side"); }
  eq(EC.housing.ratio[0].dates.at(-1), [last[0], POPDATA.completed.at(-1)[0]].sort()[0], "housing: the ratio ends where both series do");
  const hh = EC.housing.ratio.find((l) => l.census);
  ok(hh && hh.line.length === hh.said.length && hh.line.every((p, i) => p[1] === +hh.said[i] && p[1] > 2 && p[1] < 4) && hh.dates.every((d, i) => !i || d > hh.dates[i - 1]), "housing: household size is each census as printed, in order");
  ok(![...EC.housing.person, ...EC.housing.counts].some((l) => l.census), "housing: household size is only beside people per home");
  ok(EC.housing.note.ratio.includes("It ends at the " + E.HOUSEHOLD_SIZE.at(-1)[0] + " census.") && EC.housing.note.ratio.includes("Where Per home completed is above it")
    && EC.housing.note.ratio.includes("Being below it doesn’t show there were enough homes") && EC.housing.ratio[0].name === "Per home completed", "housing: the note says how to read household size, and how not to");
  const ecPage = fs.readFileSync(path.join(ROOT, "economy", "index.html"), "utf8");
  ok(ecPage.includes(EC.housing.head.person) && ecPage.includes(EC.population.head), "economy: the built page carries the long-run heads");
  ok(ecPage.includes("nomAbsLeading") && ecPage.includes("nomTreasuryForecast") && ecPage.includes("early ABS modelling") && ecPage.includes("Budget forecasts, not targets"), "economy: the built page keeps both sourced NOM outlooks and their explicit status");
  ok(ecPage.includes("ABS leading migration indicator") && ecPage.includes("derived rate") && ecPage.includes("L.fcLabel||'forecast'"), "economy: the overlay's accessible label, derived markers and per-lane tooltip wording are rendered");
  ok(!hh.dash && /L\.census\)\{for\(const p of L\.line\).*S\.rings\.push/.test(ecPage) && ecPage.includes(".ec-reads i.rings{") && !ecPage.includes("dotted is household size"),
    "economy: household size is unbroken with a ring at each census, unlike the dotted event rules and the dashed average");
  ok(/id="cmp-stage" hidden>/.test(ecPage) && ecPage.includes(".seg[hidden]{display:none}"), "economy: the approved and completed switch starts hidden, and hidden means gone");
  for (const [, code] of ecPage.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    let broke = null; try { new Function(code); } catch (e) { broke = e.message; }
    ok(broke === null, "economy: the built page's script parses: " + broke);
  }
  /* all homes standing, beside everyone */
  { const { census, quarters } = E.standing(POPDATA, POPHIST);
    eq(Pop.stockGuard(POPDATA.stock).length, 0, "standing: the filed stock passes its guard");
    ok(Pop.stockGuard(POPDATA.stock.slice(0, -1), POPDATA.stock).length > 0, "standing: a shorter pull is refused");
    eq(census.map((r) => r[0].slice(0, 4)).join(), "1911,1921,1933,1947,1954,1961", "standing: six censuses with their empty homes");
    eq(census.at(-1)[2].toFixed(2), (10508186 / 2976059).toFixed(2), "standing: 1961 is its people over occupied and empty homes");
    ok(census.every((r) => r[1] > 150 && r[1] < 350 && r[2] > 3 && r[2] < 5.5) && quarters.every((r) => r[1] > 350 && r[1] < 500 && r[2] > 2 && r[2] < 3), "standing: both runs in range");
    const last = quarters.at(-1), n = POPDATA.stock.find((r) => r[0] === last[0])[1], people = POPDATA.rows.find((r) => r[0] === last[0])[1];
    eq(last[1].toFixed(3), (n / people * 1000).toFixed(3), "standing: a quarter is its homes over its residents");
    const v = EC.housing.standing;
    /* the estimate, 1961 to the quarterly count */
    const C = E.CENSUS_ALL_DWELLINGS, S0 = POPDATA.stock[0], E1 = E.dwellingEstimate(POPDATA), { estimate, scale } = E.standing(POPDATA, POPHIST);
    eq(C.map((r) => r[0].slice(0, 4)).join(), "1961,1966,1971,1976,1981,1986,1991,1996,2001,2006,2011,2016,2021", "estimate: every census from 1961");
    eq(C.map((r) => r[1]).slice(0, 6).join(), "2976059,3419213,4009610,4571721,5138651,5808055", "estimate: 1961 to 1986 add up as the Year Book prints them, 1986 with its caravan parks");
    /* occupied and empty homes, as QuickStats and the occupied counts above give them */
    eq(C[9][1] - 830376, 7596183, "estimate: 2006 is its occupied and empty homes");
    ok(Math.abs(C[10][1] - 934470 - E.CENSUS_2011_OLD[1]) < 5 && Math.abs(C[12][1] - 1043776 - E.CENSUS_HOMES.at(-1)[1]) < 5, "estimate: 2011 and 2021 agree with the occupied homes counted for What’s built");
    ok(C.every((r, i) => !i || r[1] > C[i - 1][1]), "estimate: each census counts more than the last");
    ok(C.every((r) => Math.abs(E1.at(r[0]) / E1.scale / r[1] - 1) < 1e-9 || r[0] > "2016-12-31"), "estimate: before its scaling it is each census at that census");
    ok(Math.abs(E1.at(S0[0]) / (S0[1] * 1000) - 1) < 1e-9 && E1.join === S0[0] && scale === E1.scale, "estimate: it meets the ABS count at that count’s first quarter");
    eq(estimate[0][0], "1961-12-31", "estimate: from the end of 1961");
    eq(estimate.at(-1)[0], S0[0], "estimate: to the count’s first quarter");
    eq(estimate.at(-1)[1].toFixed(6), quarters[0][1].toFixed(6), "estimate: the two lines join");
    ok(estimate.every((r, i) => !i || (r[0] > estimate[i - 1][0] && Math.abs(r[1] / estimate[i - 1][1] - 1) < 0.035)), "estimate: in order, with no jump over 3.5% between points");
    ok(estimate[0][1] > 260 && estimate[0][1] < 300, "estimate: 1961 in range");
    const miss = E.estimateMiss(POPDATA.completed);
    ok(miss.n === 11 && miss.mean < 0.75 && miss.worst < 2, "estimate: left out one at a time, the censuses come back close (mean " + miss.mean.toFixed(2) + "%, worst " + miss.worst.toFixed(2) + "%)");
    { /* censuses that follow completions exactly are found exactly */
      const flat = Array.from({ length: 90 }, (_, i) => [new Date(Date.UTC(1955, 3 * i + 3, 0)).toISOString().slice(0, 10), 100]);
      const even = ["1961-06-30", "1966-06-30", "1971-06-30"].map((d, i) => [d, 1000 + i * 2000]);
      ok(E.estimateMiss(flat, even).worst < 1e-9, "estimate: censuses in step with completions miss by nothing"); }
    ok((() => { try { E.dwellingEstimate({ ...POPDATA, stock: [[S0[0], S0[1] * 1.1], ...POPDATA.stock.slice(1)] }); return false; } catch (e) { return /no longer meet/.test(e.message); } })(), "estimate: a count the censuses don’t meet fails the build");
    ok(Math.abs(E.populationStep(POPHIST) - 2.29) < 0.01, "estimate: the 1971 change of population count");
    ok(v.person.lanes.length === 3 && v.ratio.lanes.length === 2, "standing: the count and the estimate, and the OECD beside homes per person");
    for (const k of ["person", "ratio"]) {
      const [count, est] = v[k].lanes;
      ok(est.id === "stockEstimate" && est.dash && est.noEnd && !count.dash && count.dates[0] === S0[0] && est.dates[0] === "1961-12-31", "standing: " + k + ": the estimate is dashed, named and ends where the count starts");
      ok(v[k].split.s === "New population count" && Math.abs(v[k].split.x - 1971.5) < 0.01, "standing: " + k + ": 1971 is marked");
      ok(v[k].note.includes("our own figure") && v[k].note.includes(miss.mean.toFixed(1) + "% out on average and " + miss.worst.toFixed(1) + "% at most")
        && v[k].note.includes("lowers them all by " + ((1 - scale) * 100).toFixed(1) + "%") && v[k].note.includes("about 2% lower") && v[k].note.includes("1.3% of homes"), "standing: " + k + ": the note says whose figure it is, how it is made and how far out it ran");
    }
    ok(v.person.note.includes("homes per 1,000 residents rose from " + Math.round(census[0][1]) + " in 1911 to " + Math.round(census.at(-1)[1]) + " in 1961")
      && v.ratio.note.includes("residents per home fell from " + census[0][2].toFixed(2) + " in 1911 to " + census.at(-1)[2].toFixed(2) + " in 1961"), "standing: the notes say the long change the censuses show");
    const med = E.oecdMedians(), oecd = v.person.lanes[2];
    eq(E.OECD_STOCK.length, 33, "standing: the later edition's 33 countries are filed");
    const panel = E.oecdPanel();
    eq(E.OECD_STOCK_EARLY.length, 22, "standing: the earlier edition's countries");
    ok(panel.length === 22 && panel.every((c) => c.early.length === 3 && c.late.length === 3) && !panel.some((c) => /UK|United Kingdom/.test(c.name)),
      "standing: one set of countries along the whole OECD line, each with every year, the United Kingdom out as its geography changes");
    eq(med.map((r) => r[0]).join(), "1990,2000,2011,2018,2022", "standing: the OECD line from around 1990");
    eq(med.map((r) => r[1].toFixed(1)).join(), "393.0,417.3,443.9,478.6,492.8", "standing: the OECD median of those countries");
    { const meet = E.oecdJoin(["New Zealand", "Chile"]);
      eq([meet.was, meet.now].map((x) => x.toFixed(1)).join(), "440.6,443.9", "standing: where the two editions meet");
      ok(Math.abs(meet.was / meet.now - 1) < 0.02, "standing: the editions meet within 2%");
      ok(v.person.note.includes("put these countries’ median at 441 and 444, though the earlier one has New Zealand 14% and Chile 13% lower")
        && v.person.note.includes("the same 22 OECD countries with a figure around 1990, 2000, 2011, 2018 and in 2022") && v.person.note.includes("2017 edition"), "standing: the note says there are two editions, and how they meet"); }
    eq(E.OECD_STOCK.find((r) => r[0] === "Australia").slice(1).join(), "403,411.1,420", "standing: Australia as the OECD has it");
    ok(oecd.id === "oecdStock" && oecd.points && oecd.line.map((p) => p[1]).join() === med.map((r) => Math.round(r[1] * 100) / 100).join(), "standing: the OECD line is those medians, read at their own years");
    ok(v.person.note.includes("Australia had 377, 407, 403, 411 and 420 in those years; its 1990 and 2000 figures are on census counts") && !v.ratio.note.includes("OECD"), "standing: the OECD note is the per-person view's alone");
    const head = (a, b, k) => E.standingHead([["1961-12-31", a, a]], [["2026-03-31", b, b]], k);
    eq(head(279.2, 420, "person"), "There were 420 homes for every 1,000 residents in March 2026, up from about 280 in 1961", "standing: up, the estimate said round");
    eq(head(3.58, 2.43, "ratio"), "There were 2.43 residents for every home in March 2026, down from about 3.6 in 1961", "standing: down");
    eq(head(400, 407, "person"), "There were 407 homes for every 1,000 residents in March 2026, about the same as in 1961", "standing: within the estimate’s roughness is level");
    eq(v.person.head, E.standingHead(estimate, quarters, "person"), "standing: the page’s head is that rule’s"); }
  /* all homes, by census */
  { const [flats, social] = EC.housing.stock.lanes, at = (L) => L.line.map((p) => p[1].toFixed(1)).join(" ");
    eq(social.dates.map((d) => d.slice(0, 4)).join(), "2001,2006,2011,2016,2021", "stock: five censuses");
    eq(at(social), "5.4 5.1 4.5 4.1 3.8", "stock: social housing among homes of stated tenure");
    eq(at(flats), "13.2 14.2 14.2 13.7 14.5", "stock: flats among homes of stated type");
    const last = E.CENSUS_HOMES.at(-1);
    eq([last[5], last[6], last[1]].join(), "277534,74608,9808428", "stock: 2021 is the ABS's housing data summary, table 3");
    ok(EC.housing.stock.note.includes("0.3 points higher"), "stock: the older table's difference is said");
    ok(/id="mix-stage" hidden>/.test(fs.readFileSync(path.join(ROOT, "economy", "index.html"), "utf8")), "stock: the new or all homes switch starts hidden"); }
  /* house prices (their chart's quarters are "2000-06-30" even where a head says "June quarter") */
  { const HP = await import("./house-prices.mjs"), P = EC.prices;
    eq(HP.guard(PRICEDATA).filter((x) => PRICEDATA.incomes || !x.startsWith("incomes")).length, 0, "prices: the filed series pass the guard");
    ok(HP.guard({ ...PRICEDATA, real: { ...PRICEDATA.real, AU: { from: "1990-03-31", v: PRICEDATA.real.AU.v.slice(80) } } }, PRICEDATA).length > 0, "prices: a series that loses its start is refused");
    ok(HP.guard({ ...PRICEDATA, incomes: null }, { ...PRICEDATA, incomes: { from: "1970-03-31", v: [1] } }).length > 0, "prices: incomes, once read, may not be lost");
    const csv = 'REF_AREA,TIME_PERIOD,OBS_VALUE,MEASURE,Label\nAU,2000-Q2,2,X,"a, b"\nAU,2000-Q1,1,X,c\nAU,2000-Q1,9,Y,d\nNZ,2000-Q1,,X,e';
    eq(JSON.stringify(HP.quarterly(csv, { MEASURE: "X" })), JSON.stringify({ AU: [["2000-03-31", 1], ["2000-06-30", 2]] }), "prices: quarters in order, the measure asked for alone");
    const oxml = '<message:GenericData xmlns:generic="urn:sdmx"><message:DataSet>'
      + '<generic:Series><generic:SeriesKey><generic:Value id="REF_AREA" value="AU"/><generic:Value id="MEASURE" value="X"/></generic:SeriesKey>'
      + '<generic:Obs><generic:ObsDimension id="TIME_PERIOD" value="2000-Q2"/><generic:ObsValue value="2"/></generic:Obs>'
      + '<generic:Obs><generic:ObsDimension id="TIME_PERIOD" value="2000-Q1"/><generic:ObsValue value="1"/></generic:Obs>'
      + '<generic:Obs><generic:ObsDimension id="TIME_PERIOD" value="2000-Q3"/><generic:ObsValue/></generic:Obs></generic:Series>'
      + '<generic:Series><generic:SeriesKey><generic:Value id="REF_AREA" value="AU"/><generic:Value id="MEASURE" value="Y"/></generic:SeriesKey>'
      + '<generic:Obs><generic:ObsDimension id="TIME_PERIOD" value="2000-Q1"/><generic:ObsValue value="9"/></generic:Obs></generic:Series>'
      + '</message:DataSet></message:GenericData>';
    eq(JSON.stringify(HP.quarterlyXml(oxml, { MEASURE: "X" })), JSON.stringify({ AU: [["2000-03-31", 1], ["2000-06-30", 2]] }), "prices: the OECD's native XML reads like its CSV");
    eq(JSON.stringify(HP.run([["2000-03-31", 1], ["2000-09-30", 2], ["2000-12-31", 3]])), JSON.stringify({ from: "2000-09-30", v: [2, 3] }), "prices: a gap ends a series");
    const unread = { incomes: null, real: "2026-06-30" };
    eq(HP.staleSeries(unread, Date.parse("2026-12-01")).join(), "", "prices: unread incomes don't fail the daily pass before their day");
    eq(HP.staleSeries(unread, Date.parse("2026-12-20")).join(), "incomes", "prices: after it they do");
    eq(HP.staleSeries({ incomes: "2025-06-30", real: "2026-06-30" }, Date.parse("2026-12-01")).join(), "incomes", "prices: an old series is stale");
    eq(HP.quarterEnd("2000-12-31", 5), "2002-03-31", "prices: quarters count across years");
    ok(HP.bisOutageError({ httpStatus: 503, sourceUrl: HP.URLS.bis }), "prices: a BIS server outage keeps the filed rows");
    ok(!HP.bisOutageError({ httpStatus: 404, sourceUrl: HP.URLS.bis }) && !HP.bisOutageError({ httpStatus: 503, sourceUrl: HP.URLS.oecd }), "prices: URL changes and other hosts stay fatal");
    eq(P.first, PRICEDATA.incomes ? "incomes" : "real", "prices: the chart opens on incomes once they are on file");
    eq(P.real[0].line[0][1], 100, "prices: Australia starts at 100");
    eq(P.countries.length, Object.keys(PRICEDATA.real).length, "prices: every economy is sent");
    ok(P.countries.every((c) => HP.AREAS[c.id === "ea" ? "XM" : c.id.toUpperCase()] === c.name), "prices: every economy is named");
    const q = (vals) => vals.map((v, i) => [HP.quarterEnd("2000-03-31", i), v]);
    eq(E.incomesHead(q([90, 120, 130])), "Australian house prices are 30% higher against incomes than their average since 2000, a record high", "prices: above its average at a record");
    eq(E.incomesHead(q([90, 130, 105])), "Australian house prices are in line with their average since 2000", "prices: near its average");
    eq(E.realHead(q([100, 300, 453])), "After inflation, Australian house prices are 4.5 times their 2000 level, a record high", "prices: a record");
    eq(E.realHead(q([100, 300, 299])), "After inflation, Australian house prices are 3.0 times their 2000 level, just off the record set in the June quarter of 2000", "prices: just off");
    eq(E.realHead(q([100, 200, 150])), "After inflation, Australian house prices are 50% above their 2000 level, 25% below the record set in the June quarter of 2000", "prices: well off");
    const ab = (au, ...o) => E.pricesAbroadHead({ AU: q([100, au]), XM: q([100, 999]), ...Object.fromEntries(o.map((v, i) => ["C" + i, q([100, v])])) });
    eq(ab(150, 120, 130, 180), "Since 2000 real house prices have risen more in Australia than in 2 of 3 other countries", "prices: most rose less, the euro area aside");
    eq(ab(110, 120, 130, 105), "Since 2000 real house prices have risen less in Australia than in 2 of 3 other countries", "prices: most rose more");
    for (const [, code] of fs.readFileSync(path.join(ROOT, "economy", "index.html"), "utf8").matchAll(/id="dawn-data" type="application\/json">([\s\S]*?)<\/script>/g)) ok(JSON.parse(code).prices.countries.length > 50, "prices: the built page carries the countries"); }
  /* tax: the OECD's tax-to-GDP and tax wedge */
  { const TB = await import("./tax-burden.mjs"), T = EC.tax;
    eq(TB.guard(TAXDATA).length, 0, "tax: the filed series pass the guard");
    ok(TB.guard({ ...TAXDATA, share: { ...TAXDATA.share, AUS: { from: 1990, v: TAXDATA.share.AUS.v.slice(25) } } }, TAXDATA).length > 0, "tax: a series that loses its start is refused");
    ok(TB.guard({ ...TAXDATA, kinds: { ...TAXDATA.kinds, goods: { ...TAXDATA.kinds.goods, v: TAXDATA.kinds.goods.v.map((v) => v + 1) } } }).length > 0, "tax: kinds that stop adding to the total are refused");
    const csv = 'REF_AREA,TIME_PERIOD,OBS_VALUE,X\nAUS,2000,1.234,a\nAUS,2001,2,a\nAUS,2001,9,b\nNZL,2000,,a';
    eq(JSON.stringify(Object.fromEntries(Object.entries(TB.yearly(csv, "REF_AREA", { X: "a" })).map(([k, m]) => [k, [...m]]))), JSON.stringify({ AUS: [[2000, 1.23], [2001, 2]] }), "tax: years in order, the rows asked for alone");
    eq(JSON.stringify(TB.run(new Map([[2000, 1], [2002, 2], [2003, 3]]))), JSON.stringify({ from: 2002, v: [2, 3] }), "tax: a gap ends a series");
    eq(TB.staleSeries({ share: 2021, wedge: 2023 }, 2027).join(), "", "tax: Australia's file runs behind by years and isn't stale for it");
    eq(TB.staleSeries({ share: 2021, wedge: 2023 }, 2028).join(), "share", "tax: past six years it is");
    ok(Object.keys(T.head).every((k) => T.head[k] && T.note[k]), "tax: every view has a head and a note");
    const au = T.share.find((L) => L.id === "au"), avg = T.share.find((L) => L.id === "oecd"), sh = TAXDATA.share;
    eq(au.line.at(-1)[1], sh.AUS.v.at(-1), "tax: Australia's line ends on the filed figure");
    eq(au.dates.at(-1), (sh.AUS.from + sh.AUS.v.length - 1) + "-07-01", "tax: a year is drawn at its 1 July");
    ok(T.share.concat(T.kinds, T.wedge, T.abroad, T.wedgeAbroad).every((L) => L.annual), "tax: every line is yearly, so nothing is read between two years");
    eq(T.abroad.filter((L) => L.id === "au").length, 1, "tax: Australia is on the countries chart once");
    eq(T.abroad.length, Object.keys(TB.AREAS).length + 1, "tax: every member country and the average");
    ok(T.abroad.concat(T.wedgeAbroad).every((L) => L.id === "oecd" || L.id === "au" || TB.AREAS[L.id.toUpperCase()] === L.name), "tax: every country is named");
    for (let i = 0; i < au.dates.length; i++) { const total = sh.AUS.v[i], parts = T.kinds.reduce((t, L) => t + L.line[i][1], 0); ok(Math.abs(parts - total) < 0.3, "tax: " + au.dates[i] + " kinds add to the total"); }
    const yr = (L, y) => L.line[L.dates.indexOf(y + "-07-01")][1].toFixed(1);
    eq(E.taxShareHead({ from: 2000, v: [30, 28] }, { from: 2000, v: [33, 34] }), "Tax was 28.0% of Australia’s GDP in 2001–02, 6.0 points below the OECD average of 34.0% for 2001", "tax: below the average");
    eq(E.taxShareHead({ from: 2000, v: [34.5] }, { from: 2000, v: [34] }), "Tax was 34.5% of Australia’s GDP in 2000–01, about the same as the OECD average of 34.0% for 2000", "tax: within a point is the same");
    eq(E.taxShareHead({ from: 2000, v: [30, 36] }, { from: 2000, v: [33] }), "Tax was 30.0% of Australia’s GDP in 2000–01, 3.0 points below the OECD average of 33.0% for 2000", "tax: the newest year both have");
    eq(E.taxKindsHead({ income: { from: 2001, v: [6] }, goods: { from: 2001, v: [3] }, property: { from: 2001, v: [1] }, payroll: { from: 2001, v: [0] } }, { from: 2001, v: [10] }), "In 2001–02 taxes on income and profits raised 60% of Australia’s tax, and on goods and services 30%", "tax: the two biggest kinds");
    const ab = (au, ...o) => E.taxShareAbroadHead({ AUS: { from: 2000, v: [au] }, OECD_REP: { from: 2000, v: [99] }, ...Object.fromEntries(o.map((v, i) => ["C" + i, { from: 2000, v: [v] }])) });
    eq(ab(30, 20, 40, 41), "In 2000 Australia’s tax was a smaller share of GDP than in 2 of 3 other OECD countries", "tax: most are above");
    eq(ab(30, 20, 21, 41), "In 2000 Australia’s tax was a larger share of GDP than in 2 of 3 other OECD countries", "tax: most are below, the average aside");
    eq(ab(10, 20, 21), "In 2000 Australia’s tax was the smallest share of GDP among the 3 OECD countries here", "tax: the lowest of all");
    eq(E.taxWedgeAbroadHead({ AUS: { from: 2000, v: [30] }, C: { from: 2000, v: [20] }, D: { from: 2000, v: [21] }, F: { from: 2000, v: [40] } }), "In 2000 a single average worker’s tax wedge was larger in Australia than in 2 of 3 other OECD countries", "tax: the wedge says it in its own words");
    /* financial years, the newest OECD edition, and the ABS's count */
    ok(au.fy && T.kinds.every((L) => L.fy) && T.abroad.every((L) => !L.fy) && T.wedge.every((L) => !L.fy), "tax: Australia's share and kinds are named by financial year; the countries and the wedge keep the OECD's labels");
    eq(E.fyOf(2023), "2023–24", "tax: the OECD's 2023 for Australia is 2023–24");
    ok(T.head.share.includes(E.fyOf(sh.AUS.from + sh.AUS.v.length - 1)), "tax: the share head names Australia's financial year");
    eq(TB.newestVersion('<structure:Dataflow id="X" version="2.9"/><structure:Dataflow id="X" version="2.10"/><structure:Dataflow id="X" version="1.0"/>'), "2.10", "tax: the newest edition is the highest version, 2.10 above 2.9");
    eq(TB.newestVersion("<html>busy</html>"), null, "tax: no listing, no version (the pinned one stands)");
    ok(TB.urlFor("share", { rs: "3.0" }).includes("DF_RSOECD,3.0/") && TB.urlFor("wedge").includes("DF_TW_COMP," + TB.FLOWS.tw[1] + "/"), "tax: the edition read is the newest found, else the pin");
    const AB = TAXDATA.abs;
    ok(AB && T.levels && T.levels.length === 4 && T.levels.every((L) => L.fy), "tax: the ABS's four levels are drawn by financial year");
    eq(T.share.find((L) => L.id === "abs").line.at(-1)[1], AB.all.v.at(-1), "tax: the ABS's line on Share of GDP ends on its newest figure");
    ok(AB.all.from + AB.all.v.length - 1 > sh.AUS.from + sh.AUS.v.length - 1, "tax: the ABS reaches past the OECD's Australia");
    eq(E.taxLevelsHead({ all: { from: 2024, v: [30.21] }, federal: { from: 2024, v: [24.31] } }), "In 2024–25 tax was 30.2% of GDP across all governments, and 24.3% for the federal government alone", "tax: the levels head");
    ok(TB.guard({ ...TAXDATA, abs: { ...AB, state: { ...AB.state, v: AB.state.v.map((v) => v + 2) } } }).some((m) => /levels sum/.test(m)), "tax: levels that stop adding to the whole are refused");
    ok(TB.guard({ ...TAXDATA, abs: { ...AB, all: { ...AB.all, v: AB.all.v.map((v) => v + 2) }, federal: { ...AB.federal, v: AB.federal.v.map((v) => v + 2) } } }).some((m) => /the OECD's/.test(m)), "tax: an ABS figure far from the OECD's for the same year is refused");
    eq(JSON.stringify(TB.mergeYears({ from: 2013, v: [1, 2, 3] }, new Map([[2014, 9], [2015, 4], [2016, 5]]))), JSON.stringify({ from: 2013, v: [1, 9, 4, 5] }), "tax: the release's years replace the filed ones, older filed years stay");
    const t6 = [["Table 6"], [null, "2023-24", "2024-25"], ["Commonwealth government"], ["1. Taxation revenue collected", "1", "2"], ["As % of GDP", "0.24", "0.2431"], ["6. Adjusted", "1", "1"], ["As % of GDP", "0.18", "0.18"],
      ["Total state government"], ["As % of GDP", "0.05", "0.0506"], ["Total local government"], ["As % of GDP", "0.009", "0.0088"], ["Total all levels of government"], ["Gross Domestic Product", "2", "3"], ["As % of GDP", "0.299", "0.3021"]];
    eq(JSON.stringify(Object.fromEntries(Object.entries(TB.absTable6(t6)).map(([k2, m]) => [k2, [...m]]))), JSON.stringify({ federal: [[2023, 24], [2024, 24.31]], state: [[2023, 5], [2024, 5.06]], local: [[2023, 0.9], [2024, 0.88]], all: [[2023, 29.9], [2024, 30.21]] }), "tax: Table 6's first % of GDP under each level, keyed by the year a financial year starts");
    /* the events quote the chart's own figures: reword them if the OECD revises */
    const ev = (c, d) => EC.events[c].find((e) => e.d === d).t;
    eq([yr(au, 2000), yr(au, 2001)].join(), "30.4,28.8", "tax: the GST event's share of GDP");
    ok(ev("taxShare", "2000-07-01").includes("30.4% of GDP in 2000–01, its highest") && ev("taxShare", "2000-07-01").includes("28.8% in 2001–02") && yr(au, 2000) === Math.max(...au.line.map((p) => p[1])).toFixed(1), "tax: the GST sentence quotes its figures, and 2000 is the highest");
    const k = Object.fromEntries(T.kinds.map((L) => [L.id, L]));
    eq([yr(k.goods, 1999), yr(k.goods, 2001), yr(k.income, 1999), yr(k.income, 2001)].join(), "7.8,8.8,17.8,16.2", "tax: the GST event's kinds");
    eq([yr(au, 2007), yr(au, 2010), yr(avg, 2007), yr(avg, 2010), yr(k.income, 2007), yr(k.income, 2010), yr(k.goods, 2007), yr(k.goods, 2010)].join(), "29.4,25.1,32.9,31.5,17.5,14.3,7.9,7.2", "tax: the GFC event's share and kinds");
    ok(ev("taxShare", "2008-09-15").includes("29.4% of GDP in 2007–08 to 25.1% in 2010–11, against 32.9% to 31.5% across the OECD from 2007 to 2010") && ev("taxKinds", "2008-09-15").includes("17.5% of GDP in 2007–08 to 14.3% in 2010–11") && ev("taxKinds", "2008-09-15").includes("7.9% to 7.2%"), "tax: the GFC sentences carry them");
    const lane = (set, id) => set.find((L) => L.id === id);
    eq(["au", "nzl", "usa", "gbr"].map((id) => yr(lane(T.abroad, id), 2007) + "," + yr(lane(T.abroad, id), 2010)).join(" "), "29.4,25.1 33.9,30.2 26.7,23.4 33.0,32.0", "tax: the GFC event's countries");
    ok(ev("taxAbroad", "2008-09-15").includes("29.4% to 25.1% of GDP in Australia, 33.9% to 30.2% in New Zealand, 26.7% to 23.4% in the US and 33.0% to 32.0% in the UK"), "tax: the countries sentence carries them");
    eq(["au", "nzl", "usa", "gbr"].map((id) => yr(lane(T.wedgeAbroad, id), 2007) + "," + yr(lane(T.wedgeAbroad, id), 2010)).join(" "), "27.7,26.8 21.1,17.0 30.9,30.8 34.1,32.6", "tax: the wedge countries");
    eq([yr(T.wedge[0], 2000), yr(T.wedge[0], 2001)].join(), "31.0,27.6", "tax: the wedge at the GST");
    const page = fs.readFileSync(path.join(ROOT, "economy", "index.html"), "utf8");
    ok(page.includes(T.head.share) && page.includes('id="tax-btn"'), "tax: the built page carries the tax chart and its head");
    const taxPath = path.join(ROOT, "data", "tax-burden.json"), filed = fs.readFileSync(taxPath, "utf8");
    const realFetch = globalThis.fetch, realTimeout = globalThis.setTimeout, realLog = console.log, lines = [];
    try {
      console.log = (line) => lines.push(line);
      globalThis.fetch = async () => new Response("Internal server error", { status: 500 });
      globalThis.setTimeout = (fn) => { fn(); };
      await TB.main();
    } finally {
      console.log = realLog;
      globalThis.fetch = realFetch;
      globalThis.setTimeout = realTimeout;
    }
    ok(lines.includes("warning DSD_REV_COMP_OECD@DF_RSOECD versions not read (HTTP 500); reading " + TB.FLOWS.rs[1]), "tax: an unreadable edition list falls back to the pinned edition, with a warning");
    ok(lines.includes("warning OECD not read (share: HTTP 500); the figures on file stand"), "tax: an OECD outage keeps the filed figures with a warning");
    ok(lines.some((l) => /^warning ABS not read \(.*HTTP 500\); its filed years stand$/.test(l)), "tax: an ABS outage keeps its filed years with a warning");
    ok(lines.at(-1).startsWith('TAXBURDEN_STATUS {"changed":false'), "tax: an OECD outage leaves the series unchanged");
    try {
      console.log = (line) => lines.push(line);
      globalThis.fetch = async () => new Response("not csv", { status: 200 });
      await assert.rejects(TB.main(), /no column REF_AREA/);
    } finally {
      console.log = realLog;
      globalThis.fetch = realFetch;
    }
    eq(fs.readFileSync(taxPath, "utf8"), filed, "tax: failed reads never rewrite the file"); }
  /* debt: the IMF's government debt as a share of GDP */
  { const PD = await import("./public-debt.mjs"), Dt = EC.debt, last = DEBTDATA.projectFrom - 1;
    eq(PD.guard(DEBTDATA, null, DEBTDATA.projectFrom).length, 0, "debt: the filed series pass the guard");
    ok(PD.guard({ ...DEBTDATA, long: { AUS: { from: 1900, v: DEBTDATA.long.AUS.v.slice(39) } } }, DEBTDATA, DEBTDATA.projectFrom).length > 0, "debt: a long record that loses its start is refused");
    ok(PD.guard({ ...DEBTDATA, net: { ...DEBTDATA.net, AUS: { ...DEBTDATA.net.AUS, v: DEBTDATA.net.AUS.v.map((v) => v + 99) } } }, null, DEBTDATA.projectFrom).length > 0, "debt: net debt above gross is refused");
    ok(PD.guard({ ...DEBTDATA, projectFrom: 2019 }, null, 2026).length > 0, "debt: a projection year that isn't this year's or last is refused");
    const js = { values: { X: { AUS: { 1990: 1.04, 1991: 2, 1993: 3, 1994: 4 }, NZL: { 1990: null } } } };
    eq(JSON.stringify(PD.series(js, "X", ["AUS", "NZL", "ZZZ"])), JSON.stringify({ AUS: { from: 1993, v: [3, 4] } }), "debt: a gap ends a series, an empty or missing country is left out");
    eq(PD.staleSeries({ long: 2024, gross: 2031, net: 2031 }, 2027).join(), "", "debt: the long record may be three years old");
    eq(PD.staleSeries({ long: 2024, gross: 2031, net: 2031 }, 2028).join(), "long", "debt: older, it is stale");
    eq(PD.staleSeries({ long: 2027, gross: 2026, net: 2027 }, 2027).join(), "gross", "debt: the Fiscal Monitor must reach the present, as it projects");
    ok(Object.keys(Dt.head).every((k) => Dt.head[k] && Dt.note[k]), "debt: every view has a head and a note");
    ok(Dt.long.concat(Dt.recent, Dt.abroad, Dt.netAbroad).every((L) => L.annual), "debt: every line is yearly");
    const [gross, net] = Dt.recent, at = (L, y) => L.line[L.dates.indexOf(y + "-07-01")][1];
    eq(gross.line.length, DEBTDATA.gross.AUS.v.length, "debt: gross runs through its projections");
    eq(Dt.recent[0].projX, Math.round(E.isoX(DEBTDATA.projectFrom + "-07-01") * 1e4) / 1e4, "debt: projections are marked from the vintage's year");
    ok(Dt.abroad.concat(Dt.netAbroad).filter((L) => L.id !== "oecd").every((L) => +L.dates.at(-1).slice(0, 4) <= last), "debt: the countries stop before the projections");
    ok(Dt.abroad.concat(Dt.netAbroad).filter((L) => L.id !== "oecd").every((L) => L.id === "au" || PD.AREAS[L.id.toUpperCase()] === L.name), "debt: every country is named");
    eq(Dt.abroad.find((L) => L.id === "oecd").name, "Advanced economies", "debt: the IMF's group is named as the IMF has it");
    eq(E.debtLongHead({ from: 2000, v: [10, 40, 30] }), "Australia’s gross public debt was 30.0% of GDP in 2002, against a record of 40.0% in 2001", "debt: below the record");
    eq(E.debtLongHead({ from: 2000, v: [10, 40, 50] }), "Australia’s gross public debt was 50.0% of GDP in 2002, a record high", "debt: at the record");
    eq(E.debtRecentHead({ from: 2000, v: [10, 20] }, { from: 2000, v: [-1, 5] }, 2001), "In 2001 Australian government gross debt was 20.0% of GDP and net debt 5.0%", "debt: gross and net");
    const ab = (au, ...o) => E.debtAbroadHead({ AUS: { from: 2000, v: [au] }, ...Object.fromEntries(o.map((v, i) => ["C" + i, { from: 2000, v: [v] }])) }, "gross");
    eq(ab(30, 20, 40, 41), "In 2000 Australia’s gross debt was a smaller share of GDP than in 2 of 3 other OECD countries", "debt: most are above");
    eq(ab(30, 20, 21, 41), "In 2000 Australia’s gross debt was a larger share of GDP than in 2 of 3 other OECD countries", "debt: most are below");
    eq(ab(10, 20, 21), "In 2000 Australia’s gross debt was the smallest share of GDP among the 3 OECD countries here", "debt: the smallest of all");
    /* the events quote the chart's own figures: reword them if the IMF revises */
    const ev = (c, d) => EC.events[c].find((e) => e.d === d).t, lg = Dt.long[0], f = (v) => v.toFixed(1);
    eq([1914, 1918, 1929, 1932, 1939, 1946, 1990, 1995, 2007, 2011, 2019, 2020].map((y) => f(at(lg, y))).join(), "38.1,61.6,63.8,98.2,71.2,92.5,16.4,31.1,9.7,24.0,46.7,57.1", "debt: the long-run events' figures");
    ok(f(Math.max(...lg.line.map((p) => p[1]))) === "98.2" && lg.line.filter((p) => p[1] <= at(lg, 2007) + 1e-9).map((p) => Math.floor(p[0])).join() === "1861,1862,1863,2007", "debt: 2007 is the lowest since 1863 and 1932 the record");
    ok(ev("debtLong", "1914-07-28").includes("38.1% of GDP in 1914 to 61.6% in 1918") && ev("debtLong", "1930-01-01").includes("63.8% of GDP in 1929 to a record 98.2% in 1932") && ev("debtLong", "1939-09-03").includes("71.2% of GDP in 1939 to 92.5% in 1946")
      && ev("debtLong", "1991-03-01").includes("16.4% of GDP in 1990 to 31.1% in 1995") && ev("debtLong", "2008-09-15").includes("9.7% of GDP in 2007, its lowest since 1863, to 24.0% in 2011") && ev("debtLong", "2020-03-20").includes("46.7% of GDP in 2019 to 57.1% in 2020"), "debt: the long-run sentences carry them");
    const ng = (L, y) => (L.line[L.dates.indexOf(y + "-07-01")][1]).toFixed(1).replace("-", "−");
    eq([gross, net].map((L) => [1990, 1994, 2007, 2012, 2019, 2020].map((y) => ng(L, y)).join(" ")).join(" | "), "16.4 31.7 9.6 27.4 46.5 56.9 | 9.6 23.2 −7.2 13.7 27.8 36.0", "debt: gross and net at the events");
    ok(ev("debtRecent", "1991-03-01").includes("16.4% of GDP in 1990 to 31.7% in 1994") && ev("debtRecent", "2008-09-15").includes("9.6% of GDP in 2007 to 27.4% in 2012") && ev("debtRecent", "2008-09-15").includes("from −7.2%") && ev("debtRecent", "2008-09-15").includes("to 13.7%")
      && ev("debtRecent", "2020-03-20").includes("46.5% of GDP in 2019 to 56.9% in 2020") && ev("debtRecent", "2020-03-20").includes("27.8% to 36.0%"), "debt: the gross-and-net sentences carry them");
    const pair = (set, id, a, b) => ng(set.find((L) => L.id === id), a) + " to " + ng(set.find((L) => L.id === id), b);
    eq(["au", "nzl", "usa", "gbr"].map((id) => pair(Dt.abroad, id, 2007, 2012)).join(", "), "9.6 to 27.4, 16.3 to 35.7, 65.0 to 103.7, 43.1 to 84.0", "debt: the countries' gross debt through the GFC");
    eq(["au", "nzl", "usa", "gbr"].map((id) => pair(Dt.abroad, id, 2019, 2020)).join(", "), "46.5 to 56.9, 31.8 to 43.2, 108.8 to 132.6, 84.5 to 104.4", "debt: the countries' gross debt through COVID");
    eq(["au", "nzl", "usa", "gbr"].map((id) => pair(Dt.netAbroad, id, 2007, 2012)).join(", "), "−7.2 to 13.7, −0.7 to 8.5, 44.1 to 77.8, 38.0 to 75.6", "debt: the countries' net debt through the GFC");
    eq(["au", "nzl", "usa", "gbr"].map((id) => pair(Dt.netAbroad, id, 2019, 2020)).join(", "), "27.8 to 36.0, 6.9 to 10.3, 81.6 to 96.0, 74.8 to 91.9", "debt: the countries' net debt through COVID");
    ok(ev("debtAbroad", "2008-09-15").includes("9.6% to 27.4% of GDP in Australia, 16.3% to 35.7% in New Zealand, 65.0% to 103.7% in the US and 43.1% to 84.0% in the UK") && ev("debtAbroad", "2020-03-20").includes("46.5% to 56.9% of GDP in Australia, 31.8% to 43.2% in New Zealand, 108.8% to 132.6% in the US and 84.5% to 104.4% in the UK")
      && ev("debtNetAbroad", "2008-09-15").includes("−7.2% to 13.7% of GDP in Australia, −0.7% to 8.5% in New Zealand, 44.1% to 77.8% in the US and 38.0% to 75.6% in the UK") && ev("debtNetAbroad", "2020-03-20").includes("27.8% to 36.0% of GDP in Australia, 6.9% to 10.3% in New Zealand, 81.6% to 96.0% in the US and 74.8% to 91.9% in the UK"), "debt: the countries' sentences carry them");
    const page = fs.readFileSync(path.join(ROOT, "economy", "index.html"), "utf8");
    ok(page.includes(Dt.head.long) && page.includes('id="debt-btn"'), "debt: the built page carries the debt chart and its head"); }
  /* spending: the IMF's government expenditure as a share of GDP */
  { const GS = await import("./gov-spending.mjs"), Sp = EC.spend, last = SPENDDATA.projectFrom - 1, brk = GS.SPEND_BREAK;
    eq(GS.guard(SPENDDATA, null, SPENDDATA.projectFrom).length, 0, "spend: the filed series pass the guard");
    const L0 = SPENDDATA.long.AUS, smooth = { ...L0, v: L0.v.map((v, i) => (L0.from + i < brk ? v * 2 : v)) };
    ok(GS.guard({ ...SPENDDATA, long: { AUS: smooth } }, null, SPENDDATA.projectFrom).some((m) => /no break/.test(m)), "spend: a long record without its 1960 break is refused, to be read again");
    ok(GS.guard({ ...SPENDDATA, recent: { ...SPENDDATA.recent, AUS: { ...SPENDDATA.recent.AUS, v: SPENDDATA.recent.AUS.v.map((v) => v + 99) } } }, null, SPENDDATA.projectFrom).length > 0, "spend: a figure over 100% of GDP is refused");
    ok(GS.guard({ ...SPENDDATA, projectFrom: 2019 }, null, 2026).length > 0, "spend: a projection year that isn't this year's or last is refused");
    eq(GS.staleSeries({ long: 2024, recent: 2031 }, 2027).join(), "", "spend: the long record may be three years old");
    eq(GS.staleSeries({ long: 2024, recent: 2026 }, 2027).join(), "recent", "spend: the Fiscal Monitor must reach the present");
    ok(Object.keys(Sp.head).every((k) => Sp.head[k] && Sp.note[k]), "spend: every view has a head and a note");
    ok(Sp.long.concat(Sp.recent, Sp.abroad).every((L) => L.annual), "spend: every line is yearly");
    const au = Sp.long.find((L) => L.id === "au"), early = Sp.long.find((L) => L.id === "early");
    ok(au.dates[0] === brk + "-07-01" && early.dates.at(-1) === brk - 1 + "-07-01" && early.noEnd, "spend: the long record is drawn apart at the break, the early part unlabelled at its end");
    eq(Sp.recent[0].projX, Math.round(E.isoX(SPENDDATA.projectFrom + "-07-01") * 1e4) / 1e4, "spend: projections are marked from the vintage's year");
    ok(Sp.abroad.concat(Sp.recent.slice(1)).every((L) => +L.dates.at(-1).slice(0, 4) <= last), "spend: the countries and the advanced economies stop before the projections");
    ok(Sp.abroad.filter((L) => L.id !== "oecd").every((L) => L.id === "au" || GS.AREAS[L.id.toUpperCase()] === L.name), "spend: every country is named");
    eq(E.spendLongHead({ from: 1958, v: [10, 11, 30, 40, 35] }, 1960), "Australian governments spent 35.0% of GDP in 1962, against a peak of 40.0% in 1961", "spend: below the peak since the break");
    eq(E.spendLongHead({ from: 1958, v: [50, 11, 30, 40, 45] }, 1960), "Australian governments spent 45.0% of GDP in 1962, the most since the IMF’s count widened in 1960", "spend: the early count is never the record");
    eq(E.spendRecentHead({ from: 2000, v: [39.6] }, { from: 2000, v: [40.9] }, 2000), "Australian governments spent 39.6% of GDP in 2000, 1.3 points below the advanced economies’ 40.9%", "spend: against the advanced economies");
    eq(E.spendRecentHead({ from: 2000, v: [40.2] }, { from: 2000, v: [40.9] }, 2000), "Australian governments spent 40.2% of GDP in 2000, about the same as the advanced economies’ 40.9%", "spend: under a point is about the same");
    const ab = (a, ...o) => E.spendAbroadHead({ AUS: { from: 2000, v: [a] }, ...Object.fromEntries(o.map((v, i) => ["C" + i, { from: 2000, v: [v] }])) });
    eq(ab(30, 20, 40, 41), "In 2000 Australian governments spent a smaller share of GDP than in 2 of 3 other OECD countries", "spend: most are above");
    eq(ab(50, 20, 40), "In 2000 Australian governments spent the largest share of GDP among the 3 OECD countries here", "spend: the largest of all");
    /* the events quote the chart's own figures: reword them if the IMF revises */
    const ev = (c, d) => EC.events[c].find((e) => e.d === d).t, f = (v) => v.toFixed(1);
    const yr = (L, y) => f(L.line[L.dates.indexOf(y + "-07-01")][1]);
    eq([1914, 1919, 1939, 1944].map((y) => yr(early, y)).concat([1973, 1975, 2007, 2010, 2019, 2020].map((y) => yr(au, y))).join(), "2.8,9.4,5.4,24.8,26.6,33.0,33.6,37.2,38.9,44.4", "spend: the long-run events' figures");
    eq(f(Math.max(...au.line.map((p) => p[1]))), "44.4", "spend: 2020 is the peak since 1960");
    ok(ev("spendLong", "1914-07-28").includes("2.8% of GDP in 1914 to 9.4% in 1919") && ev("spendLong", "1939-09-03").includes("5.4% of GDP in 1939 to 24.8% in 1944") && ev("spendLong", "1972-12-05").includes("26.6% of GDP in 1973 to 33.0% in 1975")
      && ev("spendLong", "2008-09-15").includes("33.6% of GDP in 2007 to 37.2% in 2010") && ev("spendLong", "2020-03-20").includes("38.9% of GDP in 2019 to 44.4% in 2020, the peak since 1960"), "spend: the long-run sentences carry them");
    const pair = (set, id, a, b) => yr(set.find((L) => L.id === id), a) + " to " + yr(set.find((L) => L.id === id), b);
    eq([pair(Sp.recent, "au", 1990, 1993), pair(Sp.recent, "au", 2007, 2009), pair(Sp.recent, "oecd", 2007, 2009), pair(Sp.recent, "au", 2019, 2020)].join(", "), "30.4 to 34.1, 34.2 to 37.6, 38.3 to 43.9, 38.7 to 44.3", "spend: the since-1990 events' figures");
    ok(ev("spendRecent", "1991-03-01").includes("30.4% of GDP in 1990 to 34.1% in 1993") && ev("spendRecent", "2008-09-15").includes("34.2% of GDP in 2007 to 37.6% in 2009, against 38.3% to 43.9%") && ev("spendRecent", "2020-03-20").includes("38.7% of GDP in 2019 to 44.3% in 2020"), "spend: the since-1990 sentences carry them");
    eq(["au", "nzl", "usa", "gbr"].map((id) => pair(Sp.abroad, id, 2007, 2009)).join(", "), "34.2 to 37.6, 37.0 to 40.3, 34.6 to 41.4, 38.5 to 44.3", "spend: the countries through the GFC");
    eq(["au", "nzl", "usa", "gbr"].map((id) => pair(Sp.abroad, id, 2019, 2020)).join(", "), "38.7 to 44.3, 38.8 to 41.9, 35.8 to 44.7, 38.1 to 49.1", "spend: the countries through COVID");
    ok(ev("spendAbroad", "2008-09-15").includes("34.2% to 37.6% of GDP in Australia, 37.0% to 40.3% in New Zealand, 34.6% to 41.4% in the US and 38.5% to 44.3% in the UK")
      && ev("spendAbroad", "2020-03-20").includes("38.7% to 44.3% of GDP in Australia, 38.8% to 41.9% in New Zealand, 35.8% to 44.7% in the US and 38.1% to 49.1% in the UK"), "spend: the countries' sentences carry them");
    /* federal: the Budget's historical table */
    const F = SPENDDATA.federal, fd = Sp.federal[0];
    eq(F.from, 1971, "spend: federal payments start in 1970–71");
    eq(fd.dates[0], "1970-07-01", "spend: a financial year sits at its 1 July");
    eq(fd.projX, Math.round(E.isoX(F.est - 1 + "-07-01") * 1e4) / 1e4, "spend: the Budget's estimates are marked from its first (e) row");
    ok(fd.fy && fd.annual, "spend: the federal line is read by financial year");
    ok(GS.guard({ ...SPENDDATA, federal: { ...F, v: F.v.map((v) => v + 30) } }, null, SPENDDATA.projectFrom).some((m) => /not below all governments/.test(m)), "spend: federal payments above all governments' spending are refused");
    ok(GS.guard({ ...SPENDDATA, federal: { ...F, est: 2019 } }, null, SPENDDATA.projectFrom).some((m) => /estimates/.test(m)), "spend: estimates that don't start near the present are refused");
    eq(E.spendFederalHead({ from: 2024, v: [25.1, 26.2, 26.6], est: 2026, by: "budget" }, 24.7, 1.15), "Federal government payments were 26.2% of GDP in 2024–25, 1.5 points higher than the 1975–2019 average (std dev 1.15 points); the Budget expects 26.6% in 2025–26", "spend: the federal head, against the average in points, then the outlook's next year");
    eq(E.spendFederalHead({ from: 2024, v: [25.1, 26.2, 26.6], est: 2026, by: "myefo" }, 24.7, 1.15).split("; ")[1], "the mid-year update expects 26.6% in 2025–26", "spend: a MYEFO outlook is named as the mid-year update");
    eq(E.spendFederalHead({ from: 2024, v: [25.1, 23.1, 26.6], est: 2026, by: "budget" }, 24.7, 1.15), "Federal government payments were 23.1% of GDP in 2024–25, 1.6 points lower than the 1975–2019 average (std dev 1.15 points); the Budget expects 26.6% in 2025–26", "spend: below the average");
    eq(E.spendFederalHead({ from: 2024, v: [25.1, 25.3, 26.6], est: 2026, by: "budget" }, 24.7, 1.15), "Federal government payments were 25.3% of GDP in 2024–25, about the same as the 1975–2019 average of 24.7% (std dev 1.15 points); the Budget expects 26.6% in 2025–26", "spend: within a point is about the same");
    ok(EC.spend.head.federal === E.spendFederalHead(SPENDDATA.federal), "spend: the federal head");
    const row = (y, p, e) => `<w:tr><w:tc><w:t>${y}${e ? " (e)" : ""}</w:t></w:tc>` + ["1", "2", "", "3", "4", String(p), "", "5", "", "6", "7"].map((c) => `<w:tc><w:t>${c}</w:t></w:tc>`).join("") + "</w:tr>";
    const xml = "<w:t>Table 11.1: Australian Government general government sector receipts, payments, net Future Fund earnings</w:t><w:tbl>" + row("1970-71", 18.3) + row("1971-72", 18.5) + "</w:tbl><w:tbl>" + row("1970-71", 18.3) + row("1972-73", 18.8, true) + "</w:tbl><w:t>Table 11.2: other</w:t><w:tbl>" + row("1973-74", 99) + "</w:tbl>";
    eq(JSON.stringify(GS.federalRows(xml)), JSON.stringify({ from: 1971, v: [18.3, 18.5, 18.8], est: 1973 }), "spend: the table's rows, its continuation's repeats folded, the next table left out, the first (e) row as est");
    let threw = false; try { GS.federalRows(xml.replace("1971-72", "1971-73")); } catch { threw = true; }
    ok(threw, "spend: a row that isn't one financial year is refused");
    /* Budget, Final Budget Outcome and MYEFO: ordered by release from their tables, the newest outlook
       with any later outcome's actuals over it */
    const xmlB = xml.replace(/Table 11\.(\d)/g, "Table B.$1");
    eq(JSON.stringify(GS.federalRows(xmlB)), JSON.stringify({ from: 1971, v: [18.3, 18.5, 18.8], est: 1973 }), "spend: an appendix's lettered tables (B.1, B.2) end where the next begins");
    const doc = (kind, from, v, est) => ({ kind, from, v, est, url: kind + from });
    const bud26 = doc("budget", 2020, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 2026), fbo26 = doc("fbo", 2020, [1, 2, 3, 4, 5, 6, 6.5], null), fbo25 = doc("fbo", 2020, [1, 2, 3, 4, 5, 5.5], null);
    const myefo27 = doc("myefo", 2020, [1, 2, 3, 4, 5, 6, 6.5, 8.5, 9.5, 10.5], 2027), myefo26 = doc("myefo", 2020, [1, 2, 3, 4, 5, 6, 7, 8, 9], 2026);
    eq([bud26, fbo26, myefo27, myefo26, fbo25].map((d) => GS.releaseKey(d).join(".")).join(), "2027.0,2027.1,2027.2,2026.2,2026.1", "spend: release order: MYEFO 2025–26, then the 2026–27 Budget, its year's outcome, its MYEFO");
    const m1 = GS.mergeFederal([myefo26, bud26, fbo25]);
    eq(JSON.stringify([m1.by, m1.est, m1.v]), JSON.stringify(["budget", 2026, bud26.v]), "spend: from May the Budget stands; an outcome released before it adds nothing");
    const m2 = GS.mergeFederal([bud26, fbo26, myefo26]);
    eq(JSON.stringify([m2.by, m2.est, m2.v.slice(5, 8), m2.urls.outcome]), JSON.stringify(["budget", 2027, [6, 6.5, 8], "fbo2020"]), "spend: from September the year just ended is the outcome, estimates start the year after");
    const m3 = GS.mergeFederal([bud26, fbo26, myefo27]);
    eq(JSON.stringify([m3.by, m3.est, m3.v.slice(6, 8), m3.urls.outcome]), JSON.stringify(["myefo", 2027, [6.5, 8.5], undefined]), "spend: from December the mid-year update's estimates replace the Budget's");
    let threw2 = false; try { GS.mergeFederal([fbo26]); } catch { threw2 = true; }
    ok(threw2, "spend: an outcome alone is no outlook");
    const L1 = GS.editionLinks("fbo", '<a href="download/.docx">x</a><a href="https://archive.budget.gov.au/2024-25/">a</a><a href="https://archive.budget.gov.au/2025-26/">b</a>', GS.PAGES.fbo);
    eq(JSON.stringify(L1), JSON.stringify({ direct: [], archive: "https://archive.budget.gov.au/2025-26/" }), "spend: a filed edition is found in the newest archive year the page links; an empty link is no document");
    const L2 = GS.editionLinks("myefo", '<a href="download/12_App_E.docx">', GS.PAGES.myefo);
    eq(JSON.stringify(L2), JSON.stringify({ direct: ["https://budget.gov.au/content/myefo/download/12_App_E.docx"], archive: null }), "spend: a current edition's documents are read from its page");
    ok(GS.guard({ ...SPENDDATA, federal: { ...F, by: "fbo" } }, null, SPENDDATA.projectFrom).some((m) => /federal: from fbo/.test(m)), "spend: the outlook must be a Budget or MYEFO");
    ok(["budget", "myefo"].includes(F.by) && SPENDDATA.sources.federal.outlook, "spend: the filed figures name their outlook");
    const fy = (y) => fd.line[fd.dates.indexOf(y - 1 + "-07-01")][1].toFixed(1);
    eq([1973, 1976, 1990, 1994, 2008, 2010, 2019, 2021].map(fy).join(), "18.8,24.2,22.8,26.0,23.0,25.7,24.4,31.2", "spend: the federal events' figures");
    eq(Math.max(...F.v).toFixed(1), "31.2", "spend: 2020–21 is the federal record");
    eq(E.fedAverage(F).toFixed(1), "24.7", "spend: the 1975–76 to 2018–19 federal average");
    eq(E.fedAverage({ from: 2000, v: [1, 2, 3, 6] }, [2001, 2003]).toFixed(2), "3.67", "spend: the average takes exactly its years");
    eq(E.fedStdDev(F).toFixed(2), "1.13", "spend: the federal average's sample standard deviation");
    eq(E.fedStdDev({ from: 2000, v: [1, 2, 3, 6] }, [2001, 2003]).toFixed(2), "2.08", "spend: the standard deviation takes exactly the average's years");
    ok(Sp.federalAvg.label === "1975–76 to 2018–19 average" && Math.abs(Sp.federalAvg.v - E.fedAverage(F)) < 0.01 && Sp.note.federal.includes("1975–76 to 2018–19, 24.7%"), "spend: the federal view's rule is named and in the note");
    ok(ev("spendFederal", "1972-12-05").includes("18.8% of GDP in 1972–73 to 24.2% in 1975–76") && ev("spendFederal", "1991-03-01").includes("22.8% of GDP in 1989–90 to 26.0% in 1993–94")
      && ev("spendFederal", "2008-09-15").includes("23.0% of GDP in 2007–08 to 25.7% in 2009–10") && ev("spendFederal", "2020-03-20").includes("24.4% of GDP in 2018–19 to 31.2% in 2020–21, the most on the Budget’s record"), "spend: the federal sentences carry them");
    const page = fs.readFileSync(path.join(ROOT, "economy", "index.html"), "utf8");
    ok(page.includes(Sp.head.federal) && page.includes('id="spend-btn"'), "spend: the built page opens the spending chart on the federal view's head"); }
  /* the charts' events */
  const EV = await import("./dawn/econ-events.mjs");
  ok(["hpReal", "hpIncomes"].every((c) => EC.events[c].some((e) => e.d === "1999-09-21" && e.rank === 1) && EC.events[c].some((e) => e.d === "2026-05-12")), "economy: house prices mark the capital gains discount, and the budget that changed it");
  { const au = EC.prices.real[0], at = (d) => au.line[au.dates.indexOf(d)][1];
    eq(Math.round((at("2003-12-31") / at("1999-09-30") - 1) * 100), 55, "economy: the discount event quotes the chart's own rise; reword it if the figures are revised"); }
  eq(Object.keys(EC.events).join(), EV.ECON_CHARTS.join(), "economy: a list of events for every chart");
  for (const [chart, list] of Object.entries(EC.events)) {
    ok(list.length > 0 && list.every((e, i) => /^\d{4}-\d\d-\d\d$/.test(e.d) && e.s && e.l && e.t && /[.]$/.test(e.t) && (e.rank === 1 || e.rank === 2) && (!i || e.d >= list[i - 1].d)), `economy: ${chart}'s events are dated, worded, ranked and in order`);
    ok(list.every((e) => e.s.length <= 18), `economy: ${chart}'s marker names are short`);
  }
  ok(EV.ECON_EVENTS.every((e) => Object.keys(e.on).every((c) => EV.ECON_CHARTS.includes(c)) && Object.keys(e.for || {}).every((c) => e.on[c])), "economy: no event names a chart that isn't there");
  ok(["population", "housing", "homes"].every((c) => EC.events[c].some((e) => e.d === "2020-03-20" && e.rank === 1)), "economy: COVID is first-ranked on population and homes");
  { let threw = false; try { EV.econEvents([]); } catch { threw = true; } ok(threw, "economy: a site event that goes missing stops the build"); }
  const [hInf, hJobs, hInc] = EC.hero.stats;
  eq(EC.hero.stats.map((q) => q.to).join(), "inflation,jobs,living", "economy: the three opening figures");
  eq(hInf.v, M.macro.cpiMonthly.rows.at(-1).v.toFixed(1) + "%", "economy: inflation is the latest print");
  eq(hJobs.v, M.macro.unemp.rows.at(-1).v.toFixed(1) + "%", "economy: the opening unemployment is the latest print");
  ok(hInc.said.length === 1 && hInf.said.length === 1 && hJobs.said.length >= 1, "economy: each figure has something to set it against");
  const m = (d, v) => ({ date: d, v });
  eq(E.oecdLine([m("2026-09-30", 4.3), m("2026-10-31", 4.9)], [m("2026-09-30", 3.4)]), "Sep: 4.3% v OECD median 3.4%", "economy: the OECD is set beside its own month");
  eq(E.oecdLine([m("2026-10-31", 4.9)], [m("2025-12-31", 3.4)]), "OECD median, Dec 2025: 3.4%", "economy: no Australian figure that month");
  eq(E.unempMoveLine([m("2025-10-31", 4.3), m("2026-10-31", 4.6)]), null, "economy: a small move is not said");
  eq(E.unempMoveLine([m("2025-10-31", 4.9), m("2026-10-31", 4.5)]), "Down from 4.9% a year earlier", "economy: a fall is said");
  eq(EC.jobs.lanes[0].line.at(-1)[1], M.macro.unemp.rows.at(-1).v, "economy: unemployment ends on the ABS print");
  const deep = [{ ym: "1990-01", v: 70 }, { ym: "2020-04", v: 60 }, { ym: "2026-01", v: 90 }];
  const polls = (v) => [v, v, v, v].map((x) => ({ v: x }));
  eq(E.consumerHead(polls(59), deep, "2026-11-24"), "Consumer confidence is at its lowest on record", "economy: a new low");
  eq(E.consumerHead(polls(63), deep, "2026-11-24"), "Consumer confidence is close to the record low it set in April 2020", "economy: near the low");
  eq(E.consumerHead(polls(65), deep, "2026-11-24"), "Consumer confidence is close to the record low it set in April 2020", "economy: five points counts as close");
  eq(E.consumerHead(polls(75), deep, "2026-11-24"), "Consumer confidence is the weakest since April 2020", "economy: weakest since");
  eq(E.consumerHead(polls(95), deep, "2026-11-24"), "Pessimists still outnumber optimists among consumers", "economy: lower within the year says the side");
  eq(E.businessHead(81, -15), "Pessimists lead among businesses on both surveys", "economy: both below");
  eq(E.businessHead(105, -2), "The two business surveys fall either side of neutral", "economy: split");
  eq(E.inflationHead(2.5), "Inflation is 2.5%, within the Reserve Bank’s 2–3% target", "economy: within the band");
  eq(E.inflationHead(1.9), "Inflation is 1.9%, below the Reserve Bank’s 2–3% target", "economy: below");
  eq(E.livingHead("Real full-time weekly earnings", -0.3), "Real full-time weekly earnings are down 0.3% on a year earlier", "economy: earnings are plural");
  eq(E.livingHead("Real GDP per person", 0), "Real GDP per person is unchanged on a year earlier", "economy: no change");
  const yr = (a, b) => [{ date: "2025-10-31", v: a }, { date: "2026-10-31", v: b }];
  eq(E.unempHead(yr(4.6, 4.9)), "Unemployment is 4.9%, about where it was a year earlier", "economy: a gap under 0.4 is not a move");
  eq(E.unempHead(yr(4.5, 4.9)), "Unemployment has risen to 4.9%, from 4.5% a year earlier", "economy: 0.4 or more is");
  eq(E.unempHead(yr(5.4, 4.9)), "Unemployment has fallen to 4.9%, from 5.4% a year earlier", "economy: a fall");
  /* forecasts: dashed lanes that start at the latest print and carry the forecasters' own figures */
  {
    const fc = (lanes, id) => lanes.find((l) => l.id === id);
    const jr = fc(EC.jobs.lanes, "rbaFc"), jt = fc(EC.jobs.lanes, "tsyFc"), ir = fc(EC.inflation.rate, "rbaFc"), ig = fc(EC.inflation.gap, "rbaFc");
    eq(jr.line.at(-1)[1] + "," + jr.dates.at(-1), "5.1,2028-12-31", "economy: the RBA's unemployment forecast ends at 5.1 in December 2028");
    eq(jr.dates[jr.dates.indexOf("2028-06-30")] && jr.line[jr.dates.indexOf("2028-06-30")][1], 5, "economy: the RBA has 5.0 by June 2028");
    eq(jt.line.at(-1)[1] + "," + jt.dates.at(-1), "4.5,2030-06-30", "economy: Treasury's unemployment forecast extends to June 2030");
    const er = fc(EC.living.find((m) => m.id === "earn").lanes, "rbaFc");
    eq(er.line.at(-1)[1] + "," + er.line[1][1] + "," + er.dates.at(-1), "0.5,-1,2028-12-31", "economy: the RBA's real wage forecast opens at -1.0 and ends at 0.5 in December 2028");
    const implied = fc(EC.living.find((m) => m.id === "earn").lanes, "tsyRealWpi");
    eq(implied.line.slice(1).map((r) => r[1]).join(), "0,0.7,0.5,0.7", "economy: Treasury's real-WPI forecast is implied from matched nominal WPI and CPI rows");
    eq(implied.dates.slice(1).join(), "2027-06-30,2028-06-30,2029-06-30,2030-06-30", "economy: real-WPI forecast keeps the full MYEFO horizon");
    eq(ir.line.at(-1)[1], 2.4, "economy: the RBA's inflation forecast ends at 2.4");
    eq(ig.line.at(-1)[1], -0.1, "economy: its gap from the 2.5 midpoint is -0.1");
    eq([jr, jt, ir, ig].every((l) => l.dash && l.fc > l.line[0][0] && l.dates[0] === EC.jobs.lanes[0].dates.at(-1) || l.dates[0] === EC.inflation.rate[0].dates.at(-1) || l.dates[0] === EC.inflation.gap[0].dates.at(-1)), true, "economy: each forecast is dashed and joins the latest print");
    const nw = EC.living.find((m) => m.id === "earnNominal");
    eq(nw.lanes.find((l) => l.id === "tsyNominalWpi").line.slice(1).map((r) => r[1]).join(), "3.5,3.25,3,3.25", "economy: nominal WPI carries each MYEFO estimate through 2029–30");
    eq(nw.unit, "pct");
    eq(EC.livingActual.earnNominal.unit, "idx");
    const fg = EC.living.find((m) => m.id === "gdpFy");
    eq(fg.when, "2025–26", "economy: total-GDP values use financial-year labels, not per-capita quarter ends");
    eq(fg.lanes.find((l) => l.id === "tsyRealGdp").line.slice(1).map((r) => r[1]).join(), "1.5,1.75,2.5,2.5", "economy: real-GDP forecast keeps its published financial-year values");
    eq(fg.lanes.find((l) => l.id === "tsyNominalGdp").line.slice(1).map((r) => r[1]).join(), "5,2.75,4.75,5.25", "economy: nominal-GDP forecast keeps its published financial-year values");
    const ge = fc(EC.employmentGrowth.lanes, "tsyEmployment");
    eq(ge.line.slice(1).map((r) => r[1]).join(), "1.25,1.25,1.75,2", "economy: employment growth carries its four June-quarter forecasts");
    eq(EC.employmentGrowth.head, "Employment grew 1.2% in the year to September quarter 2026");
  }
  ok(EC.living.every((m) => m.lanes.every((l) => l.everyPrint === undefined || l.everyPrint === true)) && EC.living.every((m) => m.lanes.every((l) => !Array.isArray(l.dots))), "economy: macro lanes carry no survey dots");
  const earnActual = EC.livingActual.earn;
  const wpiLatest = M.macro.wpiRealLevel.rows.at(-1);
  eq(earnActual.unit, "idx", "economy: Earnings Actual is an index, not an annual change");
  eq(earnActual.lanes.length, 2, "economy: Actual holds rates of pay and weekly earnings, not the differently based OECD annual-wage comparator");
  eq(earnActual.lanes[0].dates[0], M.macro.wpiRealLevel.rows[0].date, "economy: Actual starts at the first real rates-of-pay level, September 1997");
  eq(earnActual.lanes[0].line.at(-1)[1], wpiLatest.v, "economy: Actual ends on the latest real rates-of-pay level");
  ok(Math.abs(earnActual.lanes[1].line.find((p) => p[0] > 2012.3 && p[0] < 2012.5)[1] - 100) < 0.05, "economy: weekly earnings start level at 100 in May 2012");
  eq(earnActual.when, EC.living.find((m) => m.id === "earn").when, "economy: both Earnings views date to the same quarter");
  const wrows = (a, b) => [{ date: "2019-12-31", v: a }, { date: "2026-09-30", v: b }];
  eq(E.realWageHead(wrows(102.8, 98.3)), "The real Wage Price Index is 4.4% below its level at the end of 2019", "economy: below the end-2019 level");
  eq(E.realWageHead(wrows(100, 103)), "The real Wage Price Index is 3.0% above its level at the end of 2019", "economy: above it");
  eq(E.realWageHead(wrows(100, 99.7)), "The real Wage Price Index is about where it was at the end of 2019", "economy: under half a percent is about the same");
  assert.deepEqual(E.impliedRealWpiRows([{ date: "2027-06-30", v: 3.5 }, { date: "2028-06-30", v: 3.25 }], [{ date: "2027-06-30", v: 3.5 }, { date: "2028-06-30", v: 2.5 }]), [{ date: "2027-06-30", v: 0 }, { date: "2028-06-30", v: 0.7 }], "real WPI is derived by deflating nominal growth, not subtracting percentages");
  assert.throws(() => E.impliedRealWpiRows([{ date: "2030-06-30", v: 3.25 }], []), /no CPI row/, "a nominal forecast without same-quarter CPI is refused");
  eq(E.employmentGrowthHead({ date: "2026-09-30", v: 1.3 }), "Employment grew 1.3% in the year to September quarter 2026");
  eq(E.gdpFyHead({ date: "2026-06-30", v: 2.3 }, { date: "2026-06-30", v: 5.5 }), "Real GDP grew 2.3% and nominal GDP 5.5% in 2025–26");
  /* the other three measures' Actual views: the ABS levels behind each rate */
  for (const [id, key, mul, unit] of [["hhdi", "hhdiLevel", 4, "aud"], ["gdppc", "gdppcLevel", 4, "aud"]]) {
    const A_ = EC.livingActual[id], src = M.macro[key].rows;
    eq(A_.unit, unit, "economy: " + id + " Actual unit");
    eq(A_.lanes.length, 1, "economy: " + id + " Actual is the one Australian line");
    eq(A_.lanes[0].dates[0], src[0].date, "economy: " + id + " Actual opens at the first printed level");
    ok(Math.abs(A_.lanes[0].line.at(-1)[1] - src.at(-1).v * mul) < 0.01, "economy: " + id + " Actual ends on the latest level (x" + mul + ")");
    eq(A_.when, EC.living.find((m) => m.id === id).when, "economy: " + id + " both views date to the same quarter");
    ok(/ (is about where it was|is \d+\.\d% (below|above) its level) at the end of 2019$/.test(A_.head), "economy: " + id + " Actual head sets it against the end of 2019: " + A_.head);
  }
  /* Productivity: Australia beside the euro area, the United States, Japan and Korea */
  {
    const pa = EC.livingActual.prod, pi = EC.living.find((m) => m.id === "prod");
    const ids = ["au", "prodEaLevel", "prodUsLevel", "prodJpLevel", "prodKrLevel"];
    eq(pa.lanes.map((l) => l.id).join(), ids.join(), "economy: productivity Actual draws all five economies");
    eq(pa.unit, "idx", "economy: productivity Actual is an index");
    for (const l of pa.lanes) eq(l.line[l.dates.indexOf("2019-12-31")][1], 100, "economy: " + l.id + " is 100 at the end of 2019");
    eq(pi.lanes.map((l) => l.id).join(), "au," + ids.slice(1).join() + ",oecdProdMed", "economy: productivity Increase adds the four to the OECD median");
    const us = pi.lanes.find((l) => l.id === "prodUsLevel"), usRows = M.macro.prodUsLevel.rows, n = usRows.length - 1;
    eq(us.line.at(-1)[1], Math.round((usRows[n].v / usRows[n - 4].v - 1) * 1000) / 10, "economy: the US line ends on its year-on-year change");
    for (const view of [pi, pa]) {
      const aus = view.lanes.find((l) => l.id === "au");
      for (const l of view.lanes.filter((x) => ids.includes(x.id) && x.id !== "au")) ok(l.dates[0] >= aus.dates[0], "economy: " + l.id + " starts no earlier than Australia's line (" + l.dates[0] + " v " + aus.dates[0] + ")");
    }
    ok(pi.lanes.find((l) => l.id === "prodUsLevel").dates[0] > M.macro.prodUsLevel.rows[0].date, "economy: the US line is trimmed to Australia's start, the data is not");
    eq(JSON.stringify(E.since([{ date: "1950-03-31", v: 1 }, { date: "1980-03-31", v: 2 }], "1979-09-30")), JSON.stringify([{ date: "1980-03-31", v: 2 }]), "economy: since drops the earlier rows");
    eq(JSON.stringify(E.yoyRows([{ date: "2025-06-30", v: 100 }, { date: "2026-06-30", v: 102 }])), JSON.stringify([{ date: "2026-06-30", v: 2 }]), "economy: a year-on-year change needs its year-ago quarter");
    eq(JSON.stringify(E.rebaseRows([{ date: "2019-12-31", v: 50 }, { date: "2020-03-31", v: 55 }], "2019-12-31")), JSON.stringify([{ date: "2019-12-31", v: 100 }, { date: "2020-03-31", v: 110.00000000000001 }]), "economy: rebase puts the chosen quarter at 100");
    eq(E.rebaseRows([{ date: "2020-03-31", v: 55 }], "2019-12-31"), null, "economy: no base quarter, no rebased lane");
  }
  eq(E.rentHead({ date: "2026-09-30", rent: 3.6, wage: -0.2 }), "Rents rose 3.6% in the year to September quarter 2026, and wages fell 0.2%", "economy: rents head");
  eq(E.rentLevelHead([{ v: 110 }], [{ v: 100 }]), "Rents are 10.0% higher against wages than at the end of 2019");
  eq(E.rentLevelHead([{ v: 100.2 }], [{ v: 100 }]), "Rents have risen about as much as wages since the end of 2019");
  eq(E.empPopHead([{ date: "2025-11-30", v: 64 }, { date: "2026-11-30", v: 63.3 }]), "63.3% of people aged 15 and over have a job, down from 64.0% a year earlier");
  eq(E.unempHead([{ date: "2025-11-30", v: 6.2 }, { date: "2026-11-30", v: 6.3 }], "Underemployment"), "Underemployment is 6.3%, about where it was a year earlier");
  /* the ten-year views of income, wages, GDP per person, and rents */
  for (const [id, key, lanes] of [["hhdi", "hhdiLevel", "au,oecdHhdi10"], ["gdppc", "gdppcLevel", "au,oecdGdppc10"], ["earn", "wpiRealLevel", "au,awe,oecdWage10Med"], ["rents", "rentLevel", "au,wpi,oecdRent10Med"]]) {
    const v = EC.livingTen[id], q = M.macro[key].rows, n = q.length - 1;
    eq(v.lanes.map((l) => l.id).join(), lanes, "economy: " + id + " ten-year lines");
    eq(v.lanes[0].line.at(-1)[1], Math.round(((q[n].v / q[n - 40].v) ** 0.1 - 1) * 1e4) / 100, "economy: " + id + " ten-year average");
    ok(v.lanes.every((l) => l.dates[0] >= v.lanes[0].dates[0]), "economy: " + id + ": no ten-year line starts before Australia's");
    ok(/over the past ten years/.test(v.head) && v.note, "economy: " + id + " ten-year head and note");
  }
  eq(E.rentTenHead(2.46, 2.78), "Rents have grown 2.5% a year over the past ten years, and wages 2.8%");
  eq(E.rentTenHead(-0.3, 2.78), "Rents have fallen 0.3% a year over the past ten years, and wages have grown 2.8% a year");
  eq(JSON.stringify(E.tenYearChain(Array.from({ length: 11 }, (_, i) => ({ date: 2015 + i + "-06-30", v: 2 })))), JSON.stringify([{ date: "2024-06-30", v: 2 }, { date: "2025-06-30", v: 2 }]), "economy: a chain needs all ten year changes");
  /* Productivity's ten-year view */
  {
    const pt = EC.livingTen.prod, rows = M.macro.prodLevel.rows, n = rows.length - 1;
    eq(pt.lanes.map((l) => l.id).join(), "au,prodEaLevel,prodUsLevel,prodJpLevel,prodKrLevel,oecdProd10Med", "economy: the ten-year view draws the same economies as Increase");
    eq(pt.lanes[0].line.at(-1)[1], Math.round(((rows[n].v / rows[n - 40].v) ** 0.1 - 1) * 1e4) / 100, "economy: Australia's ten-year average");
    ok(pt.lanes.every((l) => l.dates[0] >= pt.lanes[0].dates[0]), "economy: no ten-year line starts before Australia's");
    eq(JSON.stringify(E.tenYearRows([{ date: "2016-09-30", v: 100 }, { date: "2026-06-30", v: 105 }, { date: "2026-09-30", v: 100 * 1.02 ** 10 }])), JSON.stringify([{ date: "2026-09-30", v: 2 }]), "economy: a ten-year average needs its quarter ten years before");
    eq(E.tenYearHead("Productivity", 0.23), "Productivity has grown 0.2% a year over the past ten years");
    eq(E.tenYearHead("Productivity", -0.04), "Productivity has been flat over the past ten years");
    eq(E.sectorTenHead(0.6, -0.5), "Market productivity has grown 0.6% a year over the past ten years; non-market productivity has fallen 0.5% a year");
    eq(EC.livingSplit.prod.ten.lanes.map((l) => l.id).join(), "au,market,nonmarket", "economy: the sectors have a ten-year view too");
  }
  /* the sector view of Productivity */
  {
    const sp = EC.livingSplit.prod;
    eq(sp.rate.lanes.map((l) => l.id).join(), "au,market,nonmarket", "economy: the sector view draws whole economy, market, non-market");
    eq(sp.actual.lanes.map((l) => l.id).join(), "au,market,nonmarket");
    for (const l of sp.actual.lanes) eq(l.line[l.dates.indexOf("2019-12-31")][1], 100, "economy: " + l.id + " is 100 at the end of 2019 in the sector view");
    const mk = M.macro.prodMarketLevel.rows, n = mk.length - 1;
    eq(sp.rate.lanes[1].line.at(-1)[1], Math.round((mk[n].v / mk[n - 4].v - 1) * 1000) / 10, "economy: the market line ends on its year-on-year change");
    eq(sp.rate.when, sp.actual.when, "economy: both sector views date to the same quarter");
    eq(E.sectorRateHead(2.5, -0.6), "Market productivity is up 2.5% on a year earlier; non-market productivity is down 0.6%", "economy: sector rate head");
    eq(E.sectorRateHead(0.02, -1), "Market productivity is unchanged on a year earlier; non-market productivity is down 1.0%", "economy: an unchanged group says so");
    eq(E.sectorLevelHead(3, -1.8), "Market productivity is 3.0% above its end-2019 level; non-market productivity is 1.8% below its end-2019 level", "economy: sector level head");
    eq(E.sectorLevelHead(0.2, -0.4), "Market productivity is about at its end-2019 level; non-market productivity is about at its end-2019 level", "economy: under half a percent is about at it");
  }
  eq(E.levelHead("Real GDP per person", [{ date: "2019-12-31", v: 100 }, { date: "2026-09-30", v: 104 }], "x"), "Real GDP per person is 4.0% above its level at the end of 2019", "economy: level head above");
  eq(E.levelHead("Real GDP per person", [{ date: "2020-03-31", v: 100 }, { date: "2026-09-30", v: 104 }], "no reference"), "no reference", "economy: no end-2019 level files the fallback");
  eq(E.livingHead("The real Wage Price Index", -0.4), "The real Wage Price Index is down 0.4% on a year earlier", "economy: the index is singular");

  /* preference flows */
  const P = await import("./dawn/prefs-data.mjs");
  const PF = P.prefsData(A, D0);
  const co = PF.contests.find((c) => c.id === "co"), on = PF.contests.find((c) => c.id === "on");
  eq(on.cohorts.find((k) => k.id === "coal").assume, r1(M.flowTables.onp.lnp * 100), "prefs: the assumption is the site's table");
  eq(co.cohorts.find((k) => k.id === "grn").rb.at(-1).v, M.flowForced.vsCoal.at(-1).grn, "prefs: the newest RedBridge answer as printed");
  const mv = (ck, up) => ({ ck, up, from: 20, to: up ? 30 : 10, ym: "2026-02" });
  eq(P.movedHead({ a: "alp" }, [], true), "No group’s answer has clearly changed since the first polls", "prefs: nothing moved");
  eq(P.movedHead({ a: "alp" }, [], false), "Too few polls yet to say whether these answers have moved", "prefs: too few to test");
  eq(P.movedHead({ a: "alp" }, [mv("onp", false)], true), "One Nation voters say they would now send Labor fewer preferences than in February", "prefs: one group");
  eq(P.movedHead({ a: "alp" }, [mv("coal", true), mv("oth", true)], true), "Coalition and other voters have all moved towards Labor since February".replace("other", "Other"), "prefs: two the same way");
  eq(P.movedHead({ a: "alp" }, [mv("coal", true), mv("oth", false)], true), "Voters’ answers have moved since February, in different directions", "prefs: two ways");
  eq(P.countsHead({ id: "on" }, [{ kind: "count" }, { kind: "est" }]), "Only one federal seat has counted Labor against One Nation", "prefs: one count");
  eq(P.countsHead({ id: "ln" }, []), "At the 2025 federal election, only Maranoa counted the Coalition against One Nation", "prefs: the Coalition against One Nation has a count");
  /* Maranoa's figures against the AEC's file: the one seat it has ending LNP v One Nation */
  const tcp = fs.readFileSync(path.join(ROOT, "data", "aec-2025-tcp-flow-by-division.csv"), "utf8").split(/\r?\n/).slice(2)
    .map((l) => l.split(",")).filter((c) => c[2] === "Maranoa" && c[4] && c[10] === "LNP");
  const toLnp = (parties) => { const rows = tcp.filter((c) => parties.includes(c[4])); return r1(100 * rows.reduce((a, c) => a + +c[15], 0) / rows.reduce((a, c) => a + Math.round((+c[15] * 100) / +c[16]), 0)); };
  eq(toLnp(["ALP"]), P.MARANOA.alp, "prefs: Maranoa's Labor voters");
  eq(toLnp(["GRN"]), P.MARANOA.grn, "prefs: Maranoa's Greens voters");
  eq(toLnp(["GRPF", "LTP", "FFP", "CYA"]), P.MARANOA.oth, "prefs: Maranoa's other voters");
  /* Coalition voters, Labor v One Nation: the head's rules, and every count and answer on the line */
  eq(P.coalHead(null, false, "2026-02"), "Too few polls to say whether Coalition voters have shifted", "prefs coalition: too few");
  eq(P.coalHead(null, true, "2026-02"), "Coalition voters haven’t significantly shifted since February", "prefs coalition: no change");
  eq(P.coalHead(mv("coal", true), true, "2026-02"), "More Coalition voters now put Labor ahead of One Nation than in February", "prefs coalition: up");
  eq(P.coalHead(mv("coal", false), true, "2026-02"), "Fewer Coalition voters now put Labor ahead of One Nation than in February", "prefs coalition: down");
  const coalK = on.cohorts.find((k) => k.id === "coal");
  eq(PF.coal.points.length, coalK.counts.length + coalK.rb.length + coalK.dm.length, "prefs coalition: every reading");
  ok(PF.coal.points.every((q, i, a) => Number.isFinite(q.x) && q.v > 0 && q.v < 100 && (!i || a[i - 1].x <= q.x)), "prefs coalition: dated and in order");
  eq(PF.coal.used, coalK.assume, "prefs coalition: the site's figure");
  eq(P.driftHead({ v: -3, ci: 2 }, { v: 1, ci: 2.8 }), "Against the Coalition, pollsters’ own figures have moved towards the Coalition", "prefs: a clear move");
  eq(P.driftHead({ v: -1, ci: 2 }, { v: 1, ci: 2.8 }), "Pollsters’ own two-party figures haven’t clearly moved from fixed flows", "prefs: neither clear");

  /* the counts at past elections, and their head's rules */
  const F = M.flowHistory.fed, REC = PF.record;
  eq(REC.groups.find((g) => g.id === "grn").pts.at(-1).v, F.grn.at(-1), "prefs record: the newest count as the main site has it");
  eq(REC.groups.flatMap((g) => g.pts).length, [...F.grn, ...F.onp, ...F.oth].filter((v) => v != null).length, "prefs record: every figure, no gap filled");
  ok(REC.groups.every((g) => g.pts.every((p) => (p.err != null) === F.estYears.includes(p.y))), "prefs record: estimates alone carry a miss");
  const rec = (grn, onp, oth) => P.flowRecord({ years: [2016, 2019, 2022, 2025], grn, onp, oth });
  eq(P.histHead(rec([80, 81, 82, 85], [40, 38, 36, 25], [40, 50, 45, 46])), "In 2025 the Greens’ flow to Labor was the highest counted, and One Nation’s the lowest", "prefs record: a high and a low");
  eq(P.histHead(rec([80, 81, 82, 85], [40, 38, 36, 37], [40, 44, 45, 46])), "In 2025 the Greens’ and other voters’ flows to Labor were the highest counted", "prefs record: two highs");
  eq(P.histHead(rec([80, 86, 82, 83], [40, 24, 36, 30], [40, 50, 45, 46])), "In 2025 the biggest change was in One Nation’s flow to Labor: down 6.0 points on 2022", "prefs record: no end of the range");
  /* an estimate is no count: it neither sets nor blocks a record */
  eq(P.histHead(P.flowRecord({ years: [1993, 2019, 2022, 2025], estYears: [1993], grn: [90, 81, 82, 85], grnErr: [3], onp: [null, null, null, null], onpErr: [null], oth: [40, 50, 45, 46], othErr: [2] })),
    "In 2025 the Greens’ flow to Labor was the highest counted", "prefs record: counts alone");

  /* the change log: every entry drawn, none reworded */
  const L = await import("./dawn/changelog-data.mjs");
  const log = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "changelog.json"), "utf8"));
  const gist = disagreeEngine(A, A).AP.changelogGist;
  const CL = L.changelogData(log, gist);
  eq((CL.markup.match(/<li class="lg-e /g) || []).length, log.entries.length, "changelog: every entry");
  eq(CL.counts.lead + CL.counts.poll + CL.counts.finding + CL.counts.conf + CL.counts.method, log.entries.length, "changelog: the five filters cover every kind");
  /* a lead changing hands is the day's first entry, its figures under the headline */
  const lp = log.entries.find((e) => e.kind === "lead" && /primary-vote/.test(e.text));
  ok(lp && lp.text === "Labor loses primary-vote lead" && lp.date === "2026-12-07", "changelog: Labor's primary-vote lead loss is logged on 7 Dec");
  const lnpWin = log.entries.find((e) => e.kind === "lead" && e.party === "lnp");
  ok(lnpWin && CL.markup.includes(`<p class="lg-head" data-party="lnp">${lnpWin.text}</p>`), "changelog: the gaining party's token colours the lead headline");
  ok(fs.readFileSync(path.join(ROOT, "changelog", "index.html"), "utf8").includes(".k-lead .lg-head[data-party=lnp]{color:var(--lnp)}"), "changelog: the built page has the Coalition rule");
  ok(CL.markup.indexOf('class="lg-e k-lead"') < CL.markup.indexOf('class="lg-e k-poll"', CL.markup.indexOf('datetime="2026-12-07"')), "changelog: a lead change sits first in its day");
  for (const e of log.entries) eq(L.sentences(e.text).join(" "), e.text.replace(/\.\s+/g, ". "), "changelog: the sentence split keeps the words");
  ok(CL.markup.indexOf(`datetime="${log.entries.at(-1).date}"`) < CL.markup.indexOf(`datetime="${log.entries[0].date}"`), "changelog: newest first");
}
/* the votes chart: a generation's ages in the readout, and a group's window opening on its own data */
{
  const votes = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const born = new Function("return " + votes.match(/const BORN=(\{.*?\});/)[1])();
  const extractor = fs.readFileSync(path.join(HERE, "extract-group-pop-shares.mjs"), "utf8");
  assert.deepEqual(born, new Function("return " + extractor.match(/const BORN = (\{.*?\});/)[1])(), "votes: the readout's birth years are the share lines'"); n++;
  const agesAt = new Function("BORN", "return " + votes.match(/const agesAt=(.*);\n/)[1])(born);
  eq(agesAt("Millennials", 2019.375), "22–38 years old", "votes: ages at the 2019 election");
  eq(agesAt("Gen Z", 2026.875), "13–29 years old", "votes: ages this November");
  eq(agesAt("Boomers", 1987.5), "22–41 years old", "votes: ages in 1987");
  eq(agesAt("Gen Z", 2007.9), "0–10 years old", "votes: no negative ages");
  ok(votes.includes("if(g&&BORN[GRP]){S.compare=GRP;S.stops.forEach"), "votes: every readout of a generation carries its ages");
  /* groupFrom on the built page's own files */
  const read = (re) => JSON.parse(fs.readFileSync(path.join(ROOT, votes.match(re)[0]), "utf8"));
  const GROUPS = read(/groups\.[0-9a-f]{8}\.json/), GHIST = read(/ghist\.[0-9a-f]{8}\.json/);
  const GIDX = {}; GROUPS.tabs.forEach((t) => t.sets.forEach((st) => st.groups.forEach((g) => { GIDX[g.label] = { ...g, setId: st.id }; })));
  const isoX = (d) => +d.slice(0, 4) + (Date.parse(d.slice(0, 10)) - Date.UTC(+d.slice(0, 4), 0, 1)) / 31557600000;
  const ymX2 = (ym) => { const [y, m] = ym.split("-").map(Number); return y + (m - .5) / 12; };
  const ELX = isoX("2025-05-03");
  const groupFrom = new Function("GIDX", "GHIST", "GROUPS", "ELX", "ymX2", "isoX", votes.match(/function groupFrom\(label\)\{[\s\S]*?\n\}\n/)[0] + "return groupFrom")(GIDX, GHIST, GROUPS, ELX, ymX2, isoX);
  for (const label of Object.keys(GIDX)) {
    const from = groupFrom(label), term = GHIST.terms.find((t) => t.sets?.[GIDX[label].setId]?.[label]);
    if (!term) {
      const first = Math.min(...GIDX[label].monthly.map((r) => ymX2(r[0])).filter((x) => x > ELX));
      ok(from > ELX && from <= first, `votes: ${label} has no past terms, so its widest window opens on its first reading`);
    } else {
      const c = term.sets[GIDX[label].setId][label], open = c.open && c.open.slice(0, 5).some((v) => v != null);
      eq(from, open ? term.a : c.months[0][0], `votes: ${label}'s widest window opens on its first point`);
    }
  }
}
console.log(`PASS: dawn – ${n} checks: data ends on the site's figures, every copy branch, the built pages, the next polls on mocked clocks`);
