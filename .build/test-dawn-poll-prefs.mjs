#!/usr/bin/env node
/* A poll's preference answers: on its opened row, on the preference flows page's table, and linked both ways. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const page = (dir) => fs.readFileSync(path.join(ROOT, dir, "index.html"), "utf8");
const dataOf = (html) => JSON.parse(html.match(/<script id="(?:polls|dawn)-data" type="application\/json">([^]*?)<\/script>/)[1]);
const store = JSON.parse(fs.readFileSync(path.join(ROOT, "data/polls.json"), "utf8")).polls
  .filter((p) => p.tpp_split || p.tpp_split_on || p.pref_flows);
const slug = (p) => p.pollster.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + p.date;
const rows = new Map(dataOf(page("polls")).polls.map((p) => [p.k, p]));
const contests = dataOf(page("preference-flows")).contests;

assert.ok(store.length >= 12);
assert.equal([...rows.values()].filter((p) => p.fl).length, store.length, "every poll that asked shows its answers, and no other does");
for (const p of store) {
  const fl = rows.get(slug(p)).fl, pf = p.pref_flows;
  if (p.tpp_split) assert.deepEqual(fl.co, p.tpp_split, slug(p) + " Labor v Coalition");
  if (p.tpp_split_on) assert.deepEqual(fl.on, { coal: p.tpp_split_on.lnp, grn: p.tpp_split_on.grn, oth: p.tpp_split_on.oth }, slug(p) + " Labor v One Nation");
  if (pf) {
    assert.equal(fl.co.onp, pf.onp_alp_lnp);
    ["inner", "outer", "regional"].forEach((r, i) => {
      assert.deepEqual(fl.by.on[i], { coal: pf.alp_onp[r].lnp, grn: pf.alp_onp[r].grn, oth: pf.alp_onp[r].oth });
      assert.deepEqual(fl.by.ln[i], pf.lnp_onp[r]);
    });
    assert.ok(fl.wt, "a national figure weighted here says so");
  }
}
/* the two pages give one poll one answer, and every row of the table leads to a poll that exists */
for (const c of contests) for (const k of c.cohorts) for (const w of [...k.rb, ...k.dm]) {
  assert.ok(rows.has(w.k), "no poll row for " + w.k);
  assert.equal(rows.get(w.k).fl[c.id][k.id], w.v, `${w.k} ${c.id} ${k.id}`);
}
console.log(`ok – ${store.length} polls' preference answers agree across the two pages`);
