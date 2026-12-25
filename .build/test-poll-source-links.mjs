/* The pages found for polls the ledger had no source for (data/poll-source-links.json): each one prints the poll it is
   linked to, with the figures the site holds, and the poll's list of sources shows it. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isSource, ledgerRows } from "./ledger-rows.mjs";
import { pollSourceLinks } from "./poll-source-links.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { rows, linksOf } = ledgerRows(), at = new Map();
const idOf = (p) => {
  const m = /^(\d{4})\|(?:(leader|dem|issues|confidence|direction)\|)?/.exec(p.k);
  return m ? `${m[1]}|${m[2] || "vote"}|${p.h}|${p.d}` : `now|${p.ap && !p.p ? "leader" : "vote"}|${p.h}|${p.d}`;
};
for (const p of rows) at.set(idOf(p), [...(at.get(idOf(p)) || []), p]);

const hirst = fs.readFileSync(path.join(ROOT, "archives/aeforecasts/index.html"), "utf8");
const near = (a, b, tol) => a == null || b == null || Math.abs(a - b) <= tol + 1e-9;
/* a net made from two rounded shares can be a point off the net another paper printed */
let polls = 0;
for (const s of pollSourceLinks()) {
  assert.match(s.url, /^https:\/\/[^#]+$/, "a source's own address, with no place in it");
  const ours = /^https:\/\/auspoltracker\.com\/(.*)$/.exec(s.url);
  if (ours) assert.ok(fs.existsSync(path.join(ROOT, ours[1])), s.url + " is a page of ours that isn't there");
  assert.ok(s.read, s.url + " says how it was read");
  for (const [id, prints] of Object.entries(s.polls)) {
    const url = s.url + (prints.at ? "#" + prints.at : "");
    if (prints.at) assert.ok(hirst.includes(` id="${prints.at}"`), id + ": no line " + prints.at + " on the page");
    const row = (at.get(id) || []).find((p) => linksOf(p).some((l) => l.href === url && isSource(l)));
    assert.ok(row, id + ": its opened poll doesn't show " + url);
    const net = (who) => row.ap?.[who]?.net ?? null, best = Object.assign({}, ...(row.ppms || []).map((x) => x.s || {}));
    const men = row.dem?.gender?.Men, women = row.dem?.gender?.Women, asked = (row.iss?.batteries || []).map((b) => b.question);
    if (prints.question) { assert.ok(asked.includes(prints.question), `${id}: the page asks "${prints.question}", the site holds ${asked.join("; ")}`); polls++; continue; }
    const holds = { alp: row.p?.alp, lnp: row.p?.lnp, grn: row.p?.grn, pmNet: row.ap?.nets?.alb ?? net("pm"), oppNet: row.ap?.nets?.taylor ?? net("opp"), pmPpm: row.ppm?.alb ?? best.PM, oppPpm: row.ppm?.ley ?? best.Opposition,
      menAlp: men?.alp.share, menLnp: men?.lnp.share, womenAlp: women?.alp.share, womenLnp: women?.lnp.share };
    for (const [k, v] of Object.entries(holds)) if (typeof prints[k] === "number")
      assert.ok(near(prints[k], v, /Net$/.test(k) ? 1 : 0.05), `${id}: the page prints ${k} ${prints[k]}, the site holds ${v}`);
    assert.ok(Object.entries(holds).some(([k, v]) => typeof prints[k] === "number" && v != null), id + ": nothing on the page to hold it to");
    polls++;
  }
}
const without = rows.filter((p) => /^\d{4}\|/.test(p.k) && !/\|confidence\|/.test(p.k) && !linksOf(p).some(isSource));
/* the ones looked for and not found; a poll added to a past term comes with its source */
const LEFT = 70;
assert.ok(without.length <= LEFT, `${without.length} past polls show no page that prints them, up from ${LEFT}: ${without.slice(0, 8).map(idOf).join("; ")}`);
console.log(`poll source links: ${polls} polls held to the pages found for them, ${without.length} past polls still without one`);
