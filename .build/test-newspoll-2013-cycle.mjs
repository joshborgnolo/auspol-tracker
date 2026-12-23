import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { extractPublicationDate, getSource, primaryFromEvidence, localDate, backfillNewspoll2013 } from "./imports/backfill-newspoll-2013-cycle.mjs";
import { normaliseNewspollPrimaryLinks } from "./imports/normalise-newspoll-primary-links.mjs";
import { PRIMARY_LINKS } from "./imports/backfill-newspoll-2013-primary-links.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("publisher date formats retain their source day", () => {
  assert.equal(extractPublicationDate('"datePublished":"2010-11-23T07:35:25+11:00"'), "2010-11-23");
  assert.equal(extractPublicationDate('"datePublished":"2012-05-14T14:00:00Z"'), "2012-05-15");
  assert.equal(extractPublicationDate('<span class="datestamp">February 04, 2013</span>'), "2013-02-04");
  assert.equal(extractPublicationDate("less than 2 min read May 15, 2012 - 12:00AM"), "2012-05-15");
  assert.equal(extractPublicationDate("Published 23 November 2010 7:35 am"), "2010-11-23");
  assert.equal(extractPublicationDate("May 15 2012 - 12:00AM"), null);
  assert.equal(localDate("2012-11-25T23:00:00"), "2012-11-25");
  assert.equal(extractPublicationDate("A comment dated 2010-10-24", "2010-10-26"), "2010-10-26");
});

test("primary evidence requires the exact cited URL, not a related page", () => {
  const primaryUrl = "https://www.theaustralian.com.au/national-affairs/newspoll-example/story-fn59niix-1226001085688";
  const proof = { url: "https://www.pollbludger.net/2011/02/06/newspoll-example/" };
  const entry = { end: "2011-02-06", primaryUrl, proof };
  assert.equal(primaryFromEvidence(entry, {
    source: proof.url,
    doc: { links: [primaryUrl.replace(/^https:/, "http:")], text: "" },
  }), true, "a scheme-normalised exact primary link is accepted");
  assert.equal(primaryFromEvidence(entry, {
    source: proof.url,
    doc: { links: ["https://www.theguardian.com/something-else"], text: "Newspoll coverage" },
  }), false, "an unrelated article is not tolerated");
  assert.equal(primaryFromEvidence(entry, {
    source: `https://web.archive.org/web/20110301000000id_/${primaryUrl}`,
    doc: { links: [], text: "Newspoll" },
  }), true, "the original URL is recovered behind an archived capture");
  assert.throws(() => primaryFromEvidence({ ...entry, primaryUrl: "https://www.pollbludger.net/2011/page" }, {}), /not an Australian primary link/);
});

test("the source reader uses cached evidence offline without a network fallback", async (t) => {
  const url = "https://www.pollbludger.net/wp-json/wp/v2/comments?post=unit-test";
  const primaryUrl = "https://resources.news.com.au/files/2011/unit-newspoll.pdf";
  const file = path.join(ROOT, ".build", "newspoll-2013-src", createHash("sha256").update(`${url}\n${primaryUrl}`).digest("hex").slice(0, 16) + ".json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  assert.equal(fs.existsSync(file), false, "fixture must not replace cached source evidence");
  fs.writeFileSync(file, JSON.stringify({
    url, expected: primaryUrl,
    text: "Newspoll comment linking the original publication",
    links: [primaryUrl], published: "2011-02-07",
  }, null, 2));
  t.after(() => fs.unlinkSync(file));
  const { doc, write } = await getSource(url, primaryUrl, true);
  assert.equal(doc.text, "Newspoll comment linking the original publication");
  assert.deepEqual(doc.links, [primaryUrl]);
  assert.equal(doc.published, "2011-02-07");
  assert.equal(typeof write, "function", "an offline read has a no-op writer");
  const before = fs.readFileSync(file);
  write();
  assert.deepEqual(fs.readFileSync(file), before, "offline writes leave cached evidence byte-identical");
  const onlineRead = await getSource(url, primaryUrl, false);
  assert.deepEqual(onlineRead.doc, doc, "cached reads have the same document shape as fresh reads");
  assert.equal(onlineRead.write, undefined);
});

test("offline reads never fall through to a network fetch for missing evidence", async () => {
  await assert.rejects(() => getSource("https://invalid.example/no-cached-receipt", "https://example.invalid/no-poll", true), /cached evidence not available offline/);
});

test("2010–13 cycle retains raw samples, fieldwork and votes; only sourced publication metadata lands", async () => {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, "data/polls.json"), "utf8"));
  const history = JSON.parse(fs.readFileSync(path.join(ROOT, "data/history-polls-2004-2025.json"), "utf8"));
  const baseline = JSON.parse(execFileSync("git", ["show", "HEAD:data/polls.json"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
  const beforeByDate = new Map(baseline.cyclePolls["2013"].filter((p) => p.firm === "Newspoll").map((p) => [p.date, p]));
  const historyByDate = new Map(history.polls.filter((p) => p.house === "Newspoll").map((p) => [p.end, p]));
  const rows = data.cyclePolls["2013"].filter((p) => p.firm === "Newspoll");
  assert.equal(rows.length, 69);
  const missingPublication = [];
  for (const row of rows) {
    const h = historyByDate.get(row.date);
    assert(h && h.start <= h.end && h.end === row.date, `${row.date}: fieldwork span is retained exactly`);
    assert(Number.isInteger(h.n) && h.n > 0, `${row.date}: raw sample is retained, not inferred`);
    const before = beforeByDate.get(row.date);
    for (const key of ["firm", "date", "dateStart", "sample", "sampleEff", "alp", "lnp", "grn", "onp", "ind", "oth", "tpp_alp", "tpp_lnp", "tpp_flows"]) {
      assert.deepEqual(row[key], before[key], `${row.date}: unchanged ${key}`);
    }
    if (row.url) {
      if (PRIMARY_LINKS.has(row.date)) assert.equal(row.url, PRIMARY_LINKS.get(row.date), `${row.date}: the exact supplied Australian article remains the primary URL, not an older PDF substitute`);
      assert(!row.url.includes("pollbludger.net"), `${row.date}: Poll Bludger is not the primary link`);
      assert(/theaustralian\.com\.au|news\.com\.au/.test(row.url), `${row.date}: Australian primary source retained`);
    } else {
      assert(row.releaseUrl && row.releaseUrl.includes("pollbludger.net"), `${row.date}: independent witness preserved`);
    }
    const published = row.published || h.published;
    if (!published) missingPublication.push(row.date);
    else assert.match(published, /^\d{4}-\d{2}-\d{2}$/) && assert(published >= row.date, `${row.date}: publication follows fieldwork`);
  }
  assert.equal(missingPublication.length, 0, "every original publication gap has source-backed metadata");

  const idempotent = await backfillNewspoll2013({ apply: false, offline: true });
  assert.deepEqual(idempotent.changes, [], "accepted source evidence can be replayed without new metadata changes");

  const oldHistory = JSON.parse(execFileSync("git", ["show", "HEAD:data/history-polls-2004-2025.json"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
  for (const row of history.polls.filter((p) => p.house === "Newspoll" && p.end >= "2010-09-12" && p.end <= "2013-09-05")) {
    const before = oldHistory.polls.find((p) => p.house === row.house && p.end === row.end);
    assert.equal(row.start, before.start, `${row.end}: fieldwork start unchanged`);
    assert.equal(row.n, before.n, `${row.end}: raw sample unchanged`);
    assert.equal(row.nEff, before.nEff, `${row.end}: no effective sample inferred for a pre-code wave`);
  }
});

test("primary-link normalisation preserves this cycle and separate Poll Bludger witnesses", () => {
  const url = "http://www.theaustralian.com.au/national-affairs/coalition-takes-lead-newspoll/story-fn59niix-1225943446993";
  const witness = "https://www.pollbludger.net/2010/10/25/newspoll-52-48-to-coalition/";
  const data = { cyclePolls: { "2013": [
    { firm: "Newspoll", date: "2010-10-24", url, releaseUrl: witness },
    { firm: "Newspoll", date: "2010-11-07", url: null, releaseUrl: witness },
  ] }, polls: [] };
  const result = normaliseNewspollPrimaryLinks(data);
  assert.equal(result.changes.length, 0);
  assert.equal(data.cyclePolls["2013"][0].url, url);
  assert.equal(data.cyclePolls["2013"][1].url, null);
  assert.equal(data.cyclePolls["2013"][1].releaseUrl, witness);
});

test("the built cycle pairs each hosted PDF with its original authenticated NewsBank document", () => {
  const bundle = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/cycle-source.json"), "utf8"));
  const receipts = JSON.parse(fs.readFileSync(path.join(ROOT, "data/newspoll-newsbank-receipts.json"), "utf8"));
  for (const receipt of receipts.waves) {
    const row = bundle["2010"].polls.find((p) => p.firm === receipt.firm && p.date === receipt.fieldworkEnd);
    assert(row, `${receipt.fieldworkEnd}: exact historical wave emits in the archive`);
    assert.equal(row.published, receipt.published);
    assert(row.sources.some((s) => s.url === `https://auspoltracker.com/${receipt.pdf}`), `${receipt.fieldworkEnd}: public self-hosted PDF is attached`);
    assert(row.sources.some((s) => s.url === receipt.newsBankUrl && s.publisher === "NewsBank"), `${receipt.fieldworkEnd}: exact NewsBank docref link retained independently`);
  }
});
