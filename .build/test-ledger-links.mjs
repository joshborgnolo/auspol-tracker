/* Every link in the poll ledger (the sources of an opened poll) is named by one rule: whose page it opens, then in
   brackets where that page is kept when it isn't on its publisher's own site (shared/ledger-links.mjs). This reads
   every row the polls page can draw, this term's and every past term's. */
import assert from "node:assert/strict";
import fs from "node:fs";
import { ledgerRows } from "./ledger-rows.mjs";
import { SCANS, ledgerLinks, linkKey, linkName, originalMissing } from "./shared/ledger-links.mjs";

/* ---- the rule, a page at a time ---- */
const articles = { "ours:Polls_Age_1977-10-08_page-1.pdf": "The Age, 8 October 1977, page 1", "nla:nla.obj-1335338114": "The Bulletin, 1 December 1973" };
for (const [href, says] of [
  ["https://www.roymorgan.com/findings/x", "Roy Morgan’s release"],
  ["https://web.archive.org/web/20110228083203id_/http://www.roymorgan.com/news/polls/2011/4630/", "Roy Morgan’s release (archived copy)"],
  ["https://www.theaustralian.com.au/nation/x", "The Australian’s report"],
  ["https://www.afr.com/politics/x", "AFR report"],
  ["https://www.pollbludger.net/2012/03/19/x/", "Poll Bludger post"],
  ["https://www.crikey.com.au/wp-content/uploads/sites/3/2023/01/Essential-Report_290310.pdf", "Essential’s release (Crikey)"],
  ["https://auspoltracker.com/poll-articles/Polls_Age_1977-10-08_page-1.pdf", "The Age, 8 October 1977, page 1 (our copy)"],
  ["https://nla.gov.au/nla.obj-1335338114/view?sectionId=nla.obj-1335338114", "The Bulletin, 1 December 1973 (National Library of Australia)"],
  ["https://pyxispolling.com/api.php/images/document/1/NewspollMethodologyStatement4September2023byPyxis.pdf", "APC methodology"],
  [SCANS + "Polls_Age_1977-10-08_page-1.pdf", "The Age, 8 October 1977, page 1 (our copy)"],
]) assert.equal(linkName(href, articles).t, says, href);
assert.equal(linkKey(SCANS + "x.pdf"), linkKey("https://auspoltracker.com/poll-articles/x.pdf"), "a copy is one page at either address");
const primer = linkName("https://pro-assets.morningconsult.com/wp-uploads/2023/10/MCPI_MethodologyPrimer_Global.pdf");
assert.equal(primer.t, "Morning Consult’s global methodology primer", "the house's primer is named for itself, not a one-wave APC statement");
assert.equal(primer.statement, undefined, "the general primer never enters the wave-statement category");

const names = (links, more) => ledgerLinks(links, { articles, ...more }).map((l) => l.t);
assert.deepEqual(names([
  { k: "client", href: "https://insidestory.org.au/who-controls-opinion-polling-in-australia/" },
  { k: "direction", href: "https://web.archive.org/web/2012id_/http://www.roymorgan.com/news/polls/2011/4729/index.cfm?printversion=yes" },
  { k: "method", href: "https://web.archive.org/web/2011id_/http://www.roymorgan.com/news/polls/2011/4630/" },
  { k: "sample", href: "https://web.archive.org/web/2011id_/http://www.roymorgan.com/news/polls/2011/4630/index.cfm?printversion=yes" },
  { k: "release", href: "https://www.pollbludger.net/2011/02/11/x/" },
]), ["Roy Morgan’s release, with methodology (archived copy)", "Poll Bludger post", "Direction figures: Roy Morgan’s release (archived copy)", "Who commissioned it: Inside Story"],
"a part says which part, a finding and its print version are one page, and the poll's own release comes first");
assert.deepEqual(names([{ k: "direction", href: "https://www.secnewgate.com.au/x" }]), ["SEC Newgate’s release"], "on a row that is only a direction reading, its source is the poll's own");
assert.deepEqual(names([{ k: "release", href: "https://www.pollbludger.net/2012/03/19/a/" }, { k: "release", href: "https://www.pollbludger.net/2012/03/20/b/" }]),
  ["Poll Bludger post, 19 March 2012", "Poll Bludger post, 20 March 2012"], "two pages of one name are told apart by their dates");

/* ---- which link is the original, and what the others add ---- */
const placed = (links, more) => ledgerLinks(links, { articles: { ...articles, "ours:b.pdf": "SMH, 8 October 1977, page 2", "ours:c.pdf": "The Age, 20 December 1977, page 4", "trove:1": "The Canberra Times, 10 October 1977", "proquest.com/docview/5": "The Age, 8 October 1977, page 1" }, end: "1977-10-02", papers: ["The Age", "SMH"], ...more });
const COPY = "https://auspoltracker.com/poll-articles/", set = [{ k: "cite", href: COPY + "c.pdf" }, { k: "cite", href: "https://trove.nla.gov.au/newspaper/article/1" }, { k: "cite", href: COPY + "b.pdf" },
  { k: "cite", href: "https://www.proquest.com/docview/5" }, { k: "cite", href: COPY + "Polls_Age_1977-10-08_page-1.pdf" }, { k: "release", href: "https://www.roymorgan.com/findings/x" }, { k: "client", href: "https://insidestory.org.au/who-controls-opinion-polling-in-australia/" }];
const order = ["Original: The Age, 8 October 1977, page 1 (our copy)", "Original: The Age, 8 October 1977, page 1 (ProQuest, library sign-in)", "Also published: SMH, 8 October 1977, page 2 (our copy)", "Pollster’s own figures: Roy Morgan’s release",
  "Also reported: The Canberra Times, 10 October 1977 (Trove)", "Later report: The Age, 20 December 1977, page 4 (our copy)", "Who commissioned it: Inside Story"];
assert.deepEqual(placed(set).map((l) => l.t), order, "the first paper that published the poll is the original, and each other link says what it is beside it");
assert.deepEqual(placed(set).map((l) => !!l.copy), [false, true, false, false, false, false, false], "one article kept in two places is one entry");
assert.equal(placed(set)[1].short, "ProQuest, library sign-in");
assert.equal(placed(set, { papers: ["self"] })[0].t, "Original: Roy Morgan’s release", "a pollster that published its own poll is the original");
assert.equal(originalMissing(placed([set[0]]), { said: "The Age", access: "not online" }), "The original report, in The Age, isn’t online.", "a table printed ten weeks later is not the original");
assert.equal(originalMissing(placed(set), { said: "The Age" }), "");
assert.equal(placed([{ ...set[2], says: "leaders only" }, set[4]])[1].t, "Also published, leaders only: SMH, 8 October 1977, page 2 (our copy)", "a page that prints part of the poll says which");

/* ---- every row the page can draw ---- */
const { page, rows: all, linksOf } = ledgerRows();
assert.ok(page.includes("const {ledgerLinks,clientLinks,originalMissing,publisherOf,isPooled}=(()=>{") && page.includes("ledgerLinks(p.links,"), "the page names its links with this same file");
const KEPT = [[/^https:\/\/auspoltracker\.com\//, "our copy"], [/^https?:\/\/web\.archive\.org\//, "archived copy"], [/^https:\/\/trove\.nla\.gov\.au\//, "Trove"],
  [/^https:\/\/nla\.gov\.au\//, "National Library of Australia"], [/^https:\/\/news\.google\.com\//, "Google News"], [/^https:\/\/www\.newspapers\.com\//, "Newspapers.com, subscription"],
  [/^https:\/\/infoweb-newsbank-com\./, "NewsBank, library sign-in"], [/^https:\/\/www\.proquest\.com\//, "ProQuest, library sign-in"], [/^https:\/\/drive\.google\.com\//, "Google Drive"]];
let rows = 0, links = 0, kept = 0;
for (const p of all) {
  const out = linksOf(p), where = `${p.k}`;
  rows++;
  assert.equal(new Set(out.map((l) => l.t)).size, out.length, `${where}: two links share a label: ${out.map((l) => l.t).join(" | ")}`);
  assert.equal(new Set(out.filter((l) => !l.pending).map((l) => linkKey(l.href))).size, out.filter((l) => !l.pending).length, `${where}: two links open one page`);
  for (const l of p.links || []) assert.ok(l.pending || out.some((x) => linkKey(x.href) === linkKey(l.href)), `${where}: ${l.href} fell out of the list`);
  for (const l of out) {
    links++;
    assert.match(l.href, /^https?:\/\/\S+$/, `${where}: one address a link, not ${JSON.stringify(l.href)}`);
    assert.doesNotMatch(l.t, /^(Source|Report on |Report \(|Our copy of the report)|source release|self-hosted|record$/i, `${where}: ${l.href} has no name of its own: say in shared/ledger-links.mjs or article-names.mjs whose page it is`);
    if (l.pending) continue;
    const at = KEPT.find(([re]) => re.test(l.href))?.[1];
    if (at) { kept++; assert.ok(l.t.includes(at), `${where}: "${l.t}" doesn't say it opens ${at}: ${l.href}`); }
    for (const [re, says] of KEPT) if (l.t.includes(`(${says})`)) assert.match(l.href, re, `${where}: "${l.t}" promises ${says}`);
  }
}
/* verified original publications recovered for the current term: pollster registrations, archived Morning Consult
   releases, YouGov's self-published X posts, and Resolve's SMH report */
for (const id of [
  "sec-newgate-2025-07-16", "sec-newgate-2025-09-15", "sec-newgate-2025-11-03", "sec-newgate-2026-02-09",
  "sec-newgate-2026-05-18", "sec-newgate-2026-07-13", "sec-newgate-2026-09-14", "sec-newgate-2026-11-23",
  "ipsos-2025-12-07", "ipsos-2026-01-13", "ipsos-2026-02-09", "ipsos-2026-03-10", "ipsos-2026-04-15",
  "ipsos-2026-05-20", "ipsos-2026-06-12", "ipsos-2026-07-14", "ipsos-2026-08-13", "ipsos-2026-09-16",
  "ipsos-2026-10-15", "ipsos-2026-11-17", "morning-consult-2025-05-08", "morning-consult-2025-07-10",
  "yougov-2025-09-30", "yougov-pooled-2025-10-29", "resolve-2026-02-12",
]) {
  const p = all.find((r) => r.k === id);
  assert.ok(p, `${id}: current-term row is readable`);
  assert.ok(linksOf(p).some((l) => l.original), `${id}: its verified original publication is labelled Original`);
}

/* a saved article filed on a poll reaches its row */
const drawn = new Set(all.flatMap((p) => linksOf(p).map((l) => l.href)));
const filed = Object.values(JSON.parse(fs.readFileSync(new URL("../data/polls.json", import.meta.url), "utf8")).cyclePolls).flat()
  .flatMap((p) => (p.sources || []).filter((s) => s.label === "Self-hosted article PDF" && !/\/trove-demographics-/.test(s.url)).map((s) => s.url));
assert.deepEqual(filed.filter((u) => !drawn.has(u)), [], "saved articles filed on a poll but missing from its row");
assert.ok(rows > 9000 && links > 15000 && kept > 4000, `the ledger was read whole (${rows} rows, ${links} links, ${kept} kept copies)`);
console.log(`ledger links: ${links} in ${rows} rows, one rule`);
