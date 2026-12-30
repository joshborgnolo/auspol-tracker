#!/usr/bin/env node
/** One poll, one record: every facet row of a past term's poll (leaders, direction,
 * demographic cuts) reads the same fieldwork, publication date, sample, method and
 * source links as the poll's voting-intention row. Runs the polls page's own
 * coupling code (template-polls.html) offline on the committed cycle source. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tpl = fs.readFileSync(path.join(ROOT, ".build/dawn/template-polls.html"), "utf8");
const start = tpl.indexOf("const WAVE_META=");
const fnStart = tpl.indexOf("function mapHistory(");
assert.ok(start > 0 && fnStart > start, "template keeps the coupling code just before mapHistory");
const end = tpl.indexOf("\n}\n", fnStart) + 3;
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const ctx = {
  FINALS: new Set(),
  MONF: ["January","February","March","April","May","June","July","August","September","October","November","December"],
  fday: (iso) => { const [, m, d] = iso.slice(0, 10).split("-").map(Number); return d + " " + MON[m - 1]; },
  PK: ["alp","lnp","grn","onp","oth"], cycleSourceYear: (id) => id, console,
};
vm.createContext(ctx);
vm.runInContext(tpl.slice(start, end) + ";globalThis.mapHistory=mapHistory;globalThis.WAVE_META=WAVE_META;globalThis.NEAR_WAVES=NEAR_WAVES;globalThis.PART_WAVES=PART_WAVES;", ctx);

const csName = fs.readdirSync(path.join(ROOT, "assets")).filter((f) => /^cycle-source\.[0-9a-f]+\.json$/.test(f))
  .sort((a, b) => fs.statSync(path.join(ROOT, "assets", b)).mtimeMs - fs.statSync(path.join(ROOT, "assets", a)).mtimeMs)[0];
const cs = JSON.parse(fs.readFileSync(path.join(ROOT, "assets", csName), "utf8"));
let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };

const ALIAS = { Morgan: "Roy Morgan", "Morgan Gallup": "Roy Morgan", ACNielsen: "Nielsen", "Newspoll-YouGov": "Newspoll",
  "Freshwater Strategy": "Freshwater", "Resolve Strategic": "Resolve", "RedBridge Group": "RedBridge", "RedBridge/Accent": "RedBridge" };
const house = (h) => ALIAS[h] || h;
const isVi = (r) => !!(r.p && Object.values(r.p).some((v) => v != null));
const startOf = (r) => r.start || r.fieldStart || null;

function checkRows(rows, label) {
  const byHouse = new Map();
  for (const r of rows) { if (r.conf || !r.h) continue; const h = house(r.h); if (!byHouse.has(h)) byHouse.set(h, []); byHouse.get(h).push(r); }
  let linked = 0;
  // 1. A facet row ending the same day as exactly one of its house's polls, with no
  //    fieldwork start stated against it, belongs to that poll.
  for (const rs of byHouse.values()) {
    const vi = rs.filter(isVi);
    for (const r of rs) {
      if (isVi(r)) continue;
      if (r.iss?.batteries?.length) {
        ok(!r.wave, `${label}: ${r.k} keeps its source-wave identity instead of inheriting a voting poll's metadata`);
        continue;
      }
      if ((ctx.PART_WAVES[house(r.h)]?.[r.ap ? "lead" : r.dir ? "dir" : "dem"] || "").split(" ").includes(r.d)) continue;
      const m = vi.filter((v) => v.d === r.d);
      if (m.length !== 1) continue;
      const own = r.start, theirs = startOf(m[0]);
      if (own && theirs && own !== theirs) { ok(!r.wave || r.wave !== m[0].k, `${label}: ${r.k} states its own start, so it stays apart`); continue; }
      if (r.pub && String(r.pub).slice(0, 10) < m[0].d && !(m[0].pub && String(m[0].pub).slice(0, 10) < m[0].d)) { ok(r.wave !== m[0].k, `${label}: ${r.k} was printed before ${m[0].k} ended, so it is an earlier wave`); continue; }
      ok(r.wave, `${label}: ${r.k} (${r.h} ${r.d}) is linked to ${m[0].k}`);
      linked++;
    }
  }
  // 2. Every row of a wave has what any sibling has.
  const waves = new Map();
  for (const r of rows) if (r.wave) { if (!waves.has(r.wave)) waves.set(r.wave, []); waves.get(r.wave).push(r); }
  for (const [w, rs] of waves) {
    // fieldStart/fieldEnd are each row's own dates; the fieldwork text f is checked only
    // where a start is stated (a demographic cut with no stated start prints its end day alone).
    // A row linked as "own" (one sample whose two lists record different days) keeps its own dates.
    const dated = rs.filter((r) => r.waveMode !== "own");
    for (const f of ctx.WAVE_META.filter((f) => f !== "fieldStart" && f !== "fieldEnd")) {
      if (!rs.some((r) => r[f] != null)) continue;
      for (const r of rs) ok(r[f] != null, `${label}: ${r.k} lacks ${f}, which another row of ${w} has`);
    }
    if (dated.some(startOf)) for (const r of dated) {
      ok(startOf(r), `${label}: ${r.k} lacks the fieldwork start of ${w}`);
      ok(r.f != null, `${label}: ${r.k} lacks the fieldwork text of ${w}`);
    }
    const hrefs = (r) => (r.links || []).map((l) => l.href).sort().join(" ");
    for (const r of rs) eq(hrefs(r), hrefs(rs[0]), `${label}: ${r.k} carries the same source links as the rest of ${w}`);
  }
  return { linked, waves: waves.size };
}

const all = ctx.mapHistory(cs, "all");
const sum = checkRows(all, "all terms");
ok(sum.waves > 1900 && sum.linked > 2000, `coupling still reaches most past polls (${sum.waves} waves, ${sum.linked} rows)`);
let terms = 0;
for (const id of Object.keys(cs).filter((k) => /^\d{4}$/.test(k))) { checkRows(ctx.mapHistory(cs, id), id); terms++; }
ok(terms > 25, `each past term checked on its own (${terms})`);

// Josh's example: Freshwater Strategy, 29 April to 1 May 2025.
const fw = all.filter((r) => house(r.h) === "Freshwater" && r.d === "2025-05-01");
const fwVi = fw.find(isVi), fwLead = fw.find((r) => !isVi(r) && (r.ap || r.ppms?.length));
ok(fwVi && fwLead, "Freshwater 1 May 2025 has a voting-intention row and a leaders row");
eq(fwLead.wave, fwVi.k, "Freshwater leaders row belongs to the voting-intention poll");
eq(fwLead.f, "29 Apr–1 May", "Freshwater leaders row shows the fieldwork");
eq(fwLead.n, 2055, "Freshwater leaders row shows the sample");
eq(fwLead.pub, "2025-05-01", "Freshwater leaders row shows the publication date");

// Same survey, dates recorded apart: every checked pair in NEAR_WAVES must still find its two rows.
let pairs = 0, linkedNear = 0;
for (const houses of Object.values(ctx.NEAR_WAVES)) for (const facets of Object.values(houses)) for (const list of Object.values(facets)) pairs += list.split(" ").length;
for (const id of Object.keys(cs).filter((k) => /^\d{4}$/.test(k))) linkedNear += ctx.mapHistory(cs, id).filter((r) => r.waveMode).length;
eq(linkedNear, pairs, "every checked same-survey pair links its facet row to its poll");
const at = (h, d, pred) => all.find((r) => house(r.h) === h && r.d === d && pred(r));
// Morgan Gallup, weekends of 15 and 22 Feb 1975 (Morgan's trend table, The Bulletin): the poll ends on its
// second weekend and its leader ratings share the record.
const mg = at("Roy Morgan", "1975-02-22", (r) => r.ap), mgv = at("Roy Morgan", "1975-02-22", isVi);
ok(mgv && startOf(mgv) === "1975-02-15" && mg.wave === mgv.k && mg.f === "15–22 Feb", "Morgan Gallup leader ratings read the two-weekend wave");
// Morgan Gallup, one weekend (23–24 Nov 1991): the leader row takes the poll's start, keeps its Sunday.
const m1 = at("Roy Morgan", "1991-11-24", (r) => r.ap);
ok(m1.wave && startOf(m1) === "1991-11-23" && all.differ.some((x) => x.row === m1.k && x.field === "fieldEnd"), "a one-weekend Morgan wave's two recorded ends are listed");
// Newspoll leaders dated by publication read the poll's fieldwork and sample.
const np = at("Newspoll", "2017-06-19", (r) => r.ap);
ok(np.wave && np.n === 1786 && np.f === "15–18 Jun", "Newspoll leader ratings read their poll's fieldwork and sample");
// Resolve, Wednesday to Saturday 12–15 Jul 2023, sample 1610: the cut keeps its days, the poll gains the sample.
const rd = at("Resolve", "2023-07-15", (r) => r.dem && !isVi(r)), rv = at("Resolve", "2023-07-16", isVi);
ok(rd.wave === rv.k && startOf(rd) === "2023-07-12" && rv.n === 1610 && !startOf(rv), "Resolve's demographic cut and poll share a sample, each keeps its own days");
// Kept apart: a report printed before the poll's fieldwork ended (Morgan's preferred-PM report of 24 Jul 1991,
// inside the 20 and 27 Jul wave) is an earlier wave, and the poll does not take its publication date.
const pp = at("Roy Morgan", "1991-07-24", (r) => r.ap || r.ppms?.length), pv = at("Roy Morgan", "1991-07-27", isVi);
ok(pp && !pp.wave && pv && !(pv.pub && pv.pub < pv.d), "a report printed mid-fieldwork stays its own record");
// Kept apart: Morgan's 17 Nov 1990 leader figures are the second weekend alone.
ok(!at("Roy Morgan", "1990-11-17", (r) => r.ap).wave, "a second-weekend sub-sample stays its own record");

// A differently timed survey ending the same day stays its own record (Roy Morgan's
// government confidence rating, 8–12 Dec 2010, beside the 11–12 Dec voting intention).
const rm = all.find((r) => r.k === "2010|direction|Roy Morgan|2010-12-12|10");
ok(rm && !rm.wave && rm.n === 1078, "Roy Morgan confidence rating of 12 Dec 2010 keeps its own fieldwork and sample");
ok(all.apart.length > 0 && Array.isArray(all.differ), "kept-apart rows and per-facet differences are listed");

// Current term: rows are built one per poll already; check no facet row ends with a
// same-house poll it should share a record with. One known exception: Resolve's
// 12 Feb 2026 leader ratings sit inside the 8–14 Feb voting-intention wave but were
// published as a separate post-spill reading of Ley, so they keep their own record.
const html = fs.readFileSync(path.join(ROOT, "polls/index.html"), "utf8");
const data = JSON.parse(html.match(/<script id="polls-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const cur = data.polls.filter((r) => r.h && !r.conf);
for (const r of cur.filter((r) => !isVi(r))) {
  const twin = cur.find((v) => v !== r && isVi(v) && house(v.h) === house(r.h) && v.d === r.d);
  ok(!twin, `current term: ${r.h} ${r.d} facet row is a separate record from a same-day poll`);
}
console.log(`poll-coupling: ${checks} checks passed (${sum.waves} waves, ${sum.linked} linked facet rows)`);
