/* YouGov's pool of 25 September to 29 October 2025 (n = 4,578) is one row, sourced to the post that announced it,
   and counts nowhere: its people very likely include those of the poll of 25–30 September, which does count.
   Until 29 December 2026 it carried an Australia Institute survey's dates and client, and its leader ratings counted. */
import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, cpSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), HOUSE = "YouGov (pooled)", DAY = "2025-10-29";
const json = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
const D = json("data/polls.json");

/* the store: one release, as posted */
const rows = D.polls.filter((p) => p.pollster === HOUSE);
assert.equal(rows.length, 1, "one pooled YouGov release; a second needs its own note in NO_AGG_NOTE, which names this one's dates");
assert.deepEqual(rows[0], { date: DAY, published: "2025-11-04T09:38", dateStart: "2025-09-25", pollster: HOUSE, client: "—", publisherPerson: "Amir Daftari",
  sample: 4578, sampleEff: 3113, undecided: 8, alp: 33, lnp: 27, grn: 12, onp: 13, ind: 7, oth: 8, tpp_alp: 56, tpp_lnp: 44,
  url: "https://x.com/AnalyseDis/status/1985476608057356648" });
for (const k of ["approval", "ppm"]) assert.equal(D[k].filter((r) => r.firm === HOUSE && r.date === DAY).length, 1, `${k}: keyed to the pool`);
assert.ok(!["polls", "approval", "ppm"].some((k) => D[k].some((r) => (r.pollster || r.firm) === "YouGov" && r.date > "2025-09-30" && r.date < "2025-11-17")), "and nothing under plain YouGov");

/* the averages: the pool is out of every one, and September's poll is in */
const POLLS = await import("./data-step/polls.mjs");
const pool = POLLS.POLLS.find((p) => p.pollster === HOUSE), sept = POLLS.POLLS.find((p) => p.pollster === "YouGov" && p.date === "2025-09-30");
assert.ok(POLLS.noAggPoll(pool) && !POLLS.noAggPoll(sept));
for (const k of ["apprAgg", "ppmAgg"]) {
  assert.ok(!POLLS[k].some((r) => r.firm === HOUSE), `${k} leaves the pool out`);
  assert.ok(POLLS[k].some((r) => r.firm === "YouGov" && r.date === "2025-09-30"), `${k} keeps September's poll`);
}
const note = POLLS.noAggNoteFor(pool);
assert.match(note, /25 September to 29 October 2025.*very likely.*25–30 September/);

/* the pages: opened, it says so; on the leadership page it is no reading */
const A = ".build/newtracker/assets/", live = json(A + "dawn-polls.json").polls.filter((q) => q.h === HOUSE);
assert.equal(live.length, 1, "in the polls table once");
assert.equal(live[0].na, note, "with the reason it counts nowhere");
assert.ok(!fs.readFileSync(path.join(ROOT, A, "dawn-leaders.json"), "utf8").includes(HOUSE), "not among the leadership page's readings");
assert.ok(!json(A + "dawn-next.json").pollCadence.some((c) => c.pollster === HOUSE), "no next release is expected of it");

const { pollHeading } = await import("./dawn/poll-heading.mjs");
assert.match(pollHeading(live[0]), /^Conducted on 25 Sep–29 Oct .*published by YouGov’s Amir Daftari, with no client, on Tue 4 Nov, 9:38 am\.$/, "only his own post put it out, at 9:38 am");
const own = json(A + "dawn-polls.json").polls.find((q) => q.h === "YouGov" && q.d === "2025-09-30");
assert.match(pollHeading(own), /published by YouGov, with no client, on Tue 30 Sep, 9:39 am\.$/, "September's has a statement YouGov filed, so the firm is named alone");
assert.equal(json("data/polls.json").polls.filter((p) => p.publisherPerson).length, 1, "nobody else is credited by name");

/* the Australia Institute's own survey keeps its dates, sample and report on the public opinion page */
const inst = json("data/ausinst-one-offs.json").entries.filter((e) => e.waveDate === "2025-10-30");
assert.ok(inst.length && inst.every((e) => e.dateStart === "2025-10-23" && e.sample === 1500 && /australiainstitute\.org\.au/.test(e.url)));

/* Wikipedia calls it an Australia Institute poll of 23–30 October: the updater mustn't file that, nor the coverage check miss it */
process.env.N24_LIB = "1";
const { isPooledRelease } = await import("./extract-news24.mjs");
const wiki = { date: "2025-10-30", dateStart: "2025-10-23", sample: 4578, client: "Australia Inst.", vi: { alp: 33, lnp: 27, grn: 12, onp: 13, ind: 7, oth: 8 } };
assert.ok(isPooledRelease(D.polls, wiki));
assert.ok(!isPooledRelease(D.polls, { ...wiki, sample: 1500 }) && !isPooledRelease(D.polls, { ...wiki, vi: { ...wiki.vi, alp: 34 } }), "another poll is still filed");
assert.match(fs.readFileSync(path.join(ROOT, ".build/extract-news24.mjs"), "utf8"), /\.filter\(\(w\) => !isPooledRelease\(D\.polls, w\)\)/, "the updater asks before it files");

const dir = mkdtempSync(path.join(tmpdir(), "pool-"));
mkdirSync(path.join(dir, "data")); mkdirSync(path.join(dir, ".build"));
for (const f of ["check-coverage.mjs", "melbourne-time.mjs"]) cpSync(path.join(ROOT, ".build", f), path.join(dir, ".build", f));
cpSync(path.join(ROOT, "data/polls.json"), path.join(dir, "data/polls.json"));
const row = (dates) => `|-\n| rowspan="2" | ${dates}\n| rowspan="2" | [[YouGov]]<ref>a</ref>\n| rowspan="2" | —\n| rowspan="2" | Online\n| rowspan="2" | 4,578\n| 33%\n| 27%\n| 12%\n| 13%\n| 7%\n| 8%\n| 56% || 44%\n`;
const page = `==Voting intention==\n===2025===\n{| class="wikitable"\n! rowspan="5" | Date\n! rowspan="5" | Polling firm\n! colspan="6" | Primary vote\n! colspan="3" | 2PP vote\n`
  + row("23–30 Oct") + Array.from({ length: 21 }, (_, i) => row(`${1 + i}–${2 + i} Jul`)).join("") + "|}\n" + "x".repeat(60000);
writeFileSync(path.join(dir, "wiki.txt"), page);
const out = spawnSync(process.execPath, [".build/check-coverage.mjs", "--json", "--wiki", "wiki.txt"], { cwd: dir, encoding: "utf8" }).stdout;
const status = JSON.parse(out.match(/^COVERAGE_STATUS (.*)$/m)[1]);
assert.equal(status.error ?? null, null, "the made-up page reads");
assert.ok(status.missing.length && !status.missing.some((m) => m.date === "2025-10-30"), "the coverage check knows the pool, and still misses what isn't on file");
fs.rmSync(dir, { recursive: true });
console.log("YouGov's pooled poll: one row, as posted, and in no average");
