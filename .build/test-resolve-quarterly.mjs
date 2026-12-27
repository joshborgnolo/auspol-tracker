import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseChart, proseTotals, readQuarterly, run } from "./extract-resolve-quarterly.mjs";

const gender = `2026 Oct - Dec\tMale\tFemale
Green\t12%\t13%
Labor Party\t27%\t27%
Independents\t6%\t6%
Others\t4%\t6%
Liberal-National Coalition\t25%\t22%
One Nation\t26%\t25%`;
const age = `2026 Oct - Dec\t18-34 years\t35-54 years\t55+ years
Green\t24%\t12%\t5%
Labor Party\t33%\t28%\t23%
Independents\t5%\t6%\t7%
Others\t6%\t6%\t4%
Liberal-National Coalition\t17%\t22%\t30%
One Nation\t16%\t27%\t32%`;
const income = `2026 Oct - Dec\tLower income\tMiddle income\tHigher income
Green\t10%\t13%\t14%
Labor Party\t25%\t28%\t31%
Independents\t7%\t6%\t5%
Others\t6%\t4%\t4%
Liberal-National Coalition\t24%\t22%\t24%
One Nation\t27%\t27%\t21%`;

const g = parseChart(gender, "gender");
assert.deepEqual(g.Men, { alp: 27, lnp: 25, grn: 12, onp: 26, oth: 10 });
assert.deepEqual(g.Women, { alp: 27, lnp: 22, grn: 13, onp: 25, oth: 12 });
const a = parseChart(age, "age");
assert.deepEqual(a["18–34"], { alp: 33, lnp: 17, grn: 24, onp: 16, oth: 11 });
const i = parseChart(income, "income");
assert.deepEqual(i["Lower income"], { alp: 25, lnp: 24, grn: 10, onp: 27, oth: 13 });
assert.throws(() => parseChart(gender.replace("26%\t25%", "60%\t25%"), "gender"), /shares sum/);
console.log("1. complete table parsing, independent folding and rounded sums: OK");

const prose = [
  "By the December quarter of 2026, that primary vote was down to just 27 per cent.",
  "By the end of 2026, it had improved by just 1 point to 24 per cent in the December quarter.",
  "Pauline Hanson's party quadrupled its support among Australian voters this year. The populist party's climb from negligible 6 per cent support just after the last federal election to 25 per cent now is the story of the political year.",
  "down to 30 per cent in the December quarter of this year.",
  "But by the December quarter, as Labor's economic woes increased, Taylor recovered 4 percentage points to end the year on 24 per cent.",
  "One in four Australians want her to be prime minister.",
  "sample size of 6750 people",
  "and a 4 per cent primary vote for the Greens.",
].join(" ");
const p = proseTotals(prose);
assert.deepEqual(p, { total: { alp: 27, lnp: 24, onp: 25 }, ppm: { alb: 30, opp: 24, oppName: "Taylor", han: null } });
assert.throws(() => proseTotals(prose.replace("end the year on 24 per cent", "end the year on 23 per cent")), /Taylor preferred-PM/);
console.log("2. exact published clause guards: OK");

const sources = { "datawrapper-chart-Tg93r": [64108, "Male v Female vote", "https://datawrapper.dwcdn.net/Tg93r/2/", gender], "datawrapper-chart-ULy5H": [64135, "Vote by age", "https://datawrapper.dwcdn.net/ULy5H/1/", age], "datawrapper-chart-bRo6W": [64141, "Vote by income", "https://datawrapper.dwcdn.net/bRo6W/1/", income] };
const json = (config) => JSON.stringify(config);
const html = `{"datePublished":"2026-12-27T18:00:00Z"} ${prose} ${Object.values(sources).map(([id]) => `configs/graphic-embed/${id}.json`).join(" ")}`;
const fetchText = async (url) => {
  if (url.endsWith("-p61mji.html")) return html;
  for (const [, [id, headline, stem, csv]] of Object.entries(sources))
    if (url.endsWith(`graphic-embed/${id}.json`)) return json({ config: { headline }, data: [{ label: "Survey Oct - Dec, 2026", desktopGraphicSource: stem }] });
  if (url.endsWith("Tg93r/2/dataset.csv")) return gender;
  if (url.endsWith("ULy5H/1/dataset.csv")) return age;
  if (url.endsWith("bRo6W/1/dataset.csv")) return income;
  throw new Error(`unexpected fetch ${url}`);
};
const monthly = [
  { date: "2026-10-10", dateStart: "2026-10-06", pollster: "Resolve", sample: 2250 },
  { date: "2026-11-07", dateStart: "2026-11-02", pollster: "Resolve", sample: 2250 },
  { date: "2026-12-05", dateStart: "2026-12-01", pollster: "Resolve", sample: 2250 },
];
const direct = await readQuarterly({ fetchText, polls: monthly });
assert.equal(direct.wave.sample, 6750);
assert.equal(direct.wave.published, "2026-12-28T05:00");
assert.equal(direct.wave.dateStart, "2026-10-06");
assert.equal(direct.wave.grn, null);
assert.deepEqual(direct.storeWave.dims, { gender: g, age: a, income: i });
assert.deepEqual(Object.keys(direct.storeWave.sources), ["gender", "age", "income"]);
console.log("3. fetched article, config and table integration: OK");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "resolve-quarterly-test-"));
const pollsPath = path.join(dir, "polls.json"), outPath = path.join(dir, "quarterly.json");
fs.writeFileSync(pollsPath, JSON.stringify({ polls: monthly, ppm: [] }));
const first = await run({ fetchText, pollsPath, outPath });
assert.equal(first.changed, true);
assert.deepEqual(first.filed, ["Resolve (pooled)|2026-12-05"]);
assert.equal(first.ppmAdded, true);
const doc = JSON.parse(fs.readFileSync(pollsPath, "utf8"));
const pooled = doc.polls.find((row) => row.pollster === "Resolve (pooled)");
assert.equal(pooled.date, "2026-12-05");
assert.equal(pooled.sample, 6750);
assert.equal(pooled.grn, null);
assert.equal(pooled.ind, null);
assert.equal(pooled.oth, null);
assert.equal(pooled.alp, 27);
assert.equal(pooled.lnp, 24);
assert.equal(pooled.onp, 25);
assert.equal(doc.ppm.length, 1);
assert.equal(doc.ppm[0].alb, 30);
assert.equal(doc.ppm[0].han, null);
const second = await run({ fetchText, pollsPath, outPath });
assert.equal(second.changed, false);
fs.rmSync(dir, { recursive: true, force: true });
console.log("4. partial national fidelity, preferred-PM and idempotence: OK");
