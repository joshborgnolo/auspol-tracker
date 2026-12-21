import assert from "node:assert/strict";
import fs from "node:fs";
import { merge, sources } from "./extract-leader-splits.mjs";
import { parseCsv } from "./build-trove-leadership.mjs";

const names = {
  john_gorton: "Gorton", william_mcmahon: "McMahon", gough_whitlam: "Whitlam",
  bill_snedden: "Snedden", malcolm_fraser: "Fraser", bill_hayden: "Hayden",
  bob_hawke: "Hawke", andrew_peacock: "Peacock", john_howard: "Howard",
  paul_keating: "Keating", john_hewson: "Hewson", alexander_downer: "Downer",
};
const records = (file) => {
  const rows = parseCsv(fs.readFileSync(file, "utf8"));
  const header = rows.shift();
  return rows.map(cells => Object.fromEntries(header.map((key, i) => [key, cells[i]])));
};
const raw = records("data/trove-leader-approval.csv");
const derived = records("data/leader-splits.csv");
const reconstruction = sources().find((r) => r.date === "2017-09-25" && r.house === "newspoll" && r.role === "opp");
assert.equal(reconstruction.source, "Reconstructed");
assert.equal(reconstruction.app, 33);
assert.equal(reconstruction.dis, 53);
assert.equal(reconstruction.leader, "Shorten");
assert.match(reconstruction.basis, /satisfaction 33% unchanged/);
assert.match(reconstruction.basis, /dissatisfaction 55% up two/);
assert.match(reconstruction.basis, /September's own article prints only net -20/);
const eligible = raw.filter(row => row.base === "all" && row.measure === "job-rating"
  && row.date >= "1971" && ["pm", "opposition"].includes(row.role)
  && names[row.leader] && row.approve !== "" && row.disapprove !== "");
assert.ok(eligible.length >= 60, "complete all-voter Trove ratings enter the derived reader");
for (const row of eligible) {
  const match = derived.some(out => out.date === row.date
    && out.leader === names[row.leader]
    && out.role === (row.role === "pm" ? "pm" : "opp")
    && Number(out.approve) === Number(row.approve)
    && Number(out.disapprove) === Number(row.disapprove));
  assert.ok(match, `derived split missing ${row.date}/${row.leader}/${row.role}`);
}
assert.ok(!derived.some(row => row.house === "anop" && row.date === "1972-08-15"), "unstated-base ANOP never enters national splits");
const keating = derived.find(row => row.date === "1992-12-20" && row.role === "pm" && row.house === "newspoll");
assert.equal(keating?.leader, "Keating", "identical corroborated Trove figures supply the missing leader name");
assert.equal(Number(keating?.approve), 32, "name enrichment cannot change approval");
assert.equal(Number(keating?.disapprove), 59, "name enrichment cannot change disapproval");
const conflict = merge([
  { rank: 1, date: "1992-12-20", house: "newspoll", role: "pm", leader: "", app: 32, dis: 59, source: "previous source" },
  { rank: 3, date: "1992-12-20", house: "newspoll", role: "pm", leader: "Keating", app: 32, dis: 61, source: "Trove" },
]);
assert.equal(conflict.length, 1);
assert.equal(conflict[0].leader, "", "conflicting figures never borrow a Trove leader name");
assert.equal(conflict[0].dis, 59, "conflicting figures are never changed to adopt the named source");

const user2019 = records(".build/leader-splits-src/newspoll-2019-user-splits.csv");
const net2019 = records("data/newspoll-leader-net-satisfaction.csv");
assert.equal(user2019.length, 14, "all seven dual-leader Newspoll waves carry a split");
for (const row of user2019) {
  const total = Number(row.approve) + Number(row.disapprove) + Number(row.uncommitted);
  assert.equal(total, 100, `${row.date}/${row.leader}: stated uncommitted completes the triplet`);
  const r = derived.find((out) => out.house === row.house && out.leader === row.leader
    && Math.abs(Date.parse(out.date) - Date.parse(row.date)) <= 3 * 86400000);
  assert.ok(r, `${row.date}/${row.role}: the raw wave exists within the extractor's three-day match window`);
  const net = Number(net2019.find((out) => Math.abs(Date.parse(out.date) - Date.parse(row.date)) <= 3 * 86400000)[row.role === "pm" ? "scott_morrison" : "bill_shorten"]);
  assert.ok(Math.abs(Number(r.approve) - Number(r.disapprove) - net) <= 1, `${row.date}/${row.role}: split stays within one point of the recorded net`);
}
const rendered = records("data/leader-splits.csv");
for (const row of user2019) assert.ok(rendered.some((out) => out.house === row.house && out.leader === row.leader
  && Math.abs(Date.parse(out.date) - Date.parse(row.date)) <= 3 * 86400000
  && Number(out.approve) === Number(row.approve) && Number(out.disapprove) === Number(row.disapprove) && Number(out.uncommitted) === Number(row.uncommitted)),
  `${row.date}/${row.role}: generated CSV preserves the stated uncommitted share`);

console.log(`Leader splits: all ${eligible.length} eligible Trove ratings represented; subgroup bases excluded; ${user2019.length} supplied 2019 uncommitted shares preserved`);
