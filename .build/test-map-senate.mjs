/* test-map-senate.mjs – pins the Election map's Senate (2026-10-26): today's Senate in the chamber
   view, from the Parliament's Senate seating plan and the AEC's Senators Elected lists
   (.build/map/senate.mjs). It checks
   - the senators: 76, twelve a state and two a territory, each in a seat of the filed floor, one
     President and the two leaders at the table, a term every one (the 2022 class to 2028, the 2025
     class to 2031, the territories to the next election), casual senators traced to a vacancy;
   - the floor: the plan's 90 senators' seats in three rows with the table's two chairs, the
     President's chair and six officers' chairs (Black Rod's among them);
   - each election's Senate (map/data/senate-<year>.json, .build/map/senate_past.py): 76 seats, twelve a
     state and two a territory (a vacant seat counted), one President and the two leaders, every term
     either the election's own (six years on) or up at the next;
   - the app: the Senate's part assembled into map.js, one renderer for both chambers, the Senate
     following the timeline.
   Run: node .build/test-map-senate.mjs */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const R = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const now = JSON.parse(R("map/data/senate-now.json"));
const floor = JSON.parse(R(`map/data/${now.floor}`));

// ---- the senators
const S = now.senators, V = now.vacant || [];
assert.equal(S.length + V.length, 76, "76 seats, with empty seats explicit");
const per = {};
for (const s of S) per[s.st] = (per[s.st] || 0) + 1;
for (const st of ["NSW", "VIC", "QLD", "WA", "SA", "TAS"]) assert.equal(per[st] + V.filter((v) => v.st === st).length, 12, `${st} has 12 seats`);
for (const st of ["ACT", "NT"]) assert.equal(per[st] + V.filter((v) => v.st === st).length, 2, `${st} has 2 senators`);
assert.equal(new Set(S.map((s) => s.n)).size, S.length, "every sitting senator named once (names key the chairs)");
assert.equal(new Set(S.map((s) => s.seat)).size, S.length, "every sitting senator in a seat of their own");
const seatIds = new Set(floor.seats.map((c) => c.id));
for (const v of V) {
  assert.ok(seatIds.has(v.seat) && !S.some((s) => s.seat === v.seat), `${v.n} old seat ${v.seat} is vacant on the floor`);
  assert.ok(v.term === 2028 || v.term === 2031 || v.term === "next", `${v.n} vacancy preserves the term`);
}
for (const s of S) assert.ok(seatIds.has(s.seat), `${s.n}'s seat ${s.seat} is on the floor`);
for (const [role, seat] of [["president", "president"], ["leader", "leader_of_the_government"], ["oppLeader", "leader_of_the_opposition"]]) {
  const x = S.filter((s) => s.role === role);
  assert.equal(x.length, 1, `one ${role}`);
  assert.equal(x[0].seat, seat, `the ${role} sits in ${seat}`);
}
for (const s of S) {
  const terr = s.st === "ACT" || s.st === "NT";
  if (terr) assert.equal(s.term, "next", `${s.n}: a territory senator's term ends at the next election`);
  else if (s.elected) assert.equal(s.term, s.elected === 2022 ? 2028 : 2031, `${s.n}: term from their election`);
  else assert.ok(s.casual && s.term === (s.casual.elected === 2022 ? 2028 : 2031), `${s.n}: a casual senator serves out the vacancy's term`);
}
assert.equal(S.filter((s) => s.term !== 2031).length + V.filter((v) => v.term !== 2031).length, 40, "40 seats up at the next election, including any current vacancy: 36 from 2022, 4 territory");
{
  const blyth = S.find((s) => s.n === "Leah Blyth");
  assert.equal(blyth.ab, "ON", "Blyth defected to One Nation on 26 November 2026");
  assert.equal(S.filter((s) => s.ab === "ON").length, 5, "Blyth is One Nation's fifth senator");
  assert.equal(blyth.term, 2028, "Blyth keeps Simon Birmingham's term");
  assert.deepEqual(blyth.casual, { for: "Simon Birmingham", elected: 2022, as: "LP" }, "Blyth filled Birmingham's Liberal vacancy before defecting");
}

// ---- the floor
const rows = [1, 2, 3].map((r) => floor.seats.filter((c) => c.row === r).length);
assert.equal(rows.reduce((a, b) => a + b, 0), 89, "89 senators' seats on the benches (the plan's 90, Black Rod's C01 apart)");
assert.ok(!seatIds.has("C01"), "Black Rod's chair is not a senator's seat");
assert.equal(floor.seats.filter((c) => c.row === 0).length, 2, "the table's two chairs");
assert.equal(floor.seats.filter((c) => c.row === -1).length, 1, "the President's chair");
assert.deepEqual(floor.officers.map((o) => o.k).sort(), ["blackRod", "chair", "clerk", "clerk", "hansard", "hansard"], "the officers' six chairs");
for (const c of floor.seats) assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.fa) && c.W > 0 && c.D > 0 && /^M/.test(c.d), `seat ${c.id} has a chair and an outline`);
for (const c of floor.seats.filter((c) => c.row > 0 && c.fa % Math.PI === 0)) assert.ok(c.box && c.box.length === 4, `straight bench seat ${c.id} has its box, for the benches`);
assert.ok(floor.furniture.blackRod.length === 1 && floor.furniture.blackRod[0].box, "Black Rod's bench");
assert.ok(!floor.furniture.outlines, "the plan's line work left out, as the House's drawing leaves out its desks");

// ---- Victoria's council: five members to each of eight regions, each member's own on file
for (const y of ["vic14", "vic18", "vic22", "vic26"]) {
  const per = {}; for (const s of JSON.parse(R(`map/data/senate-${y}.json`)).senators) per[s.rg] = (per[s.rg] || 0) + 1;
  const east = y === "vic14" || y === "vic18" ? "Eastern Metropolitan" : "North-Eastern Metropolitan"; // (renamed at the redistribution of 2021)
  assert.deepEqual(per, Object.fromEntries(["Eastern Victoria", "Northern Victoria", "Western Victoria", east, "Northern Metropolitan", "South-Eastern Metropolitan", "Southern Metropolitan", "Western Metropolitan"].map((r) => [r, 5])), `${y}: five members from each of eight regions`);
}

// ---- the app
const js = R("map/map.js");
const part = R(".build/map/app/app-3b-senate.js");
// Victoria 2026 has three parties large enough to supply the Coalition's missing five votes alone;
// the Greens count even though the model names them the opposition, and Labor's six seats count too.
{
  const raw = JSON.parse(R("map/data/senate-vic26.json")), base = R(".build/map/app/app-1-base.js"), chamber = R(".build/map/app/app-3-chamber.js");
  const slice = (a, b) => part.slice(part.indexOf(a), part.indexOf(b));
  const rules = slice("function senCounts", "// (a party by its name") + slice("const crossName", "const crossPoss") + slice("function senBalance", "function senHedDek");
  const defs = base.match(/const FAM = .*;/)[0] + "\n" + base.match(/const holdFam = .*;/)[0] + "\n" + chamber.match(/const OPP = .*;\nconst oppOf = .*;/)[0];
  const ctx = { raw, theParty: (k) => k === "ONP" ? "One Nation" : k };
  vm.runInNewContext(`${defs}\n${rules}\nthis.model = { ...raw, divs: raw.senators.map((x, i) => ({ i, n: x.n, hold: { ab: x.ab, pn: x.pn, fam: FAM(x.ab) } })) };\nthis.balance = senBalance(model);\nthis.partners = balance.enough.map(crossName);`, ctx);
  assert.equal(ctx.balance.G, 16, "the Coalition's 16 seats");
  assert.equal(ctx.balance.need, 5, "five more votes reach 21");
  assert.equal(ctx.balance.C, 15, "the crossbench stays the 15 outside the Coalition and Greens");
  assert.deepEqual(Array.from(ctx.partners), ["the Greens", "One Nation", "Labor"], "every party with at least five seats can pass a bill with the Coalition");
}
assert.ok(js.includes(part.trim()), "map.js carries app-3b-senate.js as is (run node .build/map/assemble.mjs)");
assert.ok(part.includes("const at = x.casual.as || d.hold.ab"), "a casual senator's defection does not rewrite the party whose vacancy she filled");
assert.ok(js.includes('const chamberGeom = (m) => (dawnOn() ? dmRoomOf(m).geom : m && VIC_YEARS.has(m.year) ? (m.house === "senate" ? vicLCGeom() : vicGeom()) : m && NSW_YEARS.has(m.year) && m.house !== "senate" ? nswGeom() : m && QLD_YEARS.has(m.year) ? qldGeom() : m && STATE_YEARS.has(m.year) ? saGeom(saFloorOf(m)) : m && m.house === "senate" ? senateGeom() : houseGeom());'), "the Dawn page's chambers are rooms of their own (test-map-rooms-browser.mjs); on /map/, one renderer, the chamber's geometry chosen by the model (every Victorian frame's Legislative Council on its own floor, its Assembly on the House-style floor, every NSW Assembly on its Macquarie Street floor, Queensland's frames on their own Brisbane floor, the other state frames on their own floors)");
assert.ok(js.includes('S.house === "senate" ? [loadSenate(y)] : []'), "an election on the timeline loads its Senate in the Senate's chamber");
assert.ok(js.includes('if (p.get("c") === "senate") {'), "a Senate URL may name any election");
assert.ok(js.includes('loadSenate("now"),'), "today's senators load with the key's measures, so the switch moves nothing");

// ---- each election's Senate
for (const y of [1993, 1996, 1998, 2001, 2004, 2007, 2010, 2013, 2016, 2019, 2022, 2025]) {
  const p = JSON.parse(R(`map/data/senate-${y}.json`)), ss = p.senators, vac = p.vacant || [];
  assert.equal(ss.length + vac.length, 76, `${y}: 76 seats`);
  const by = {};
  for (const s of [...ss, ...vac]) by[s.st] = (by[s.st] || 0) + 1;
  for (const st of ["NSW", "VIC", "QLD", "WA", "SA", "TAS"]) assert.equal(by[st], 12, `${y}: ${st} has 12 seats`);
  for (const st of ["ACT", "NT"]) assert.equal(by[st], 2, `${y}: ${st} has 2 seats`);
  for (const r of ["president", "leader", "oppLeader"]) assert.equal(ss.filter((s) => s.role === r).length, 1, `${y}: one ${r}`);
  assert.equal(p.later, +p.asOf.slice(0, 4) + 6, `${y}: the election's own senators sit six years`);
  for (const s of ss) assert.ok(s.term === "next" ? s.st === "ACT" || s.st === "NT" : s.term === p.later || s.term === +p.asOf.slice(0, 4) + 3, `${y}: ${s.n}'s term`);
  assert.equal(ss.filter((s) => s.term !== p.later).length, 40, `${y}: 40 seats up at the next election`);
  assert.equal(new Set(ss.map((s) => s.n)).size, ss.length, `${y}: names key the chairs`);
}
// the Handbook's totals, checked by the builder; the new Senates it can be held to exactly
const coal = (y) => JSON.parse(R(`map/data/senate-${y}.json`)).senators.filter((s) => ["LP", "NP", "LNP", "CLP"].includes(s.ab)).length;
assert.deepEqual([2004, 2016, 2019, 2022, 2025].map(coal), [39, 30, 35, 32, 27], "the Coalition's seats: 2005's majority, then as the Handbook gives each new Senate");
// ---- the Senate lens: each seat's and polling place's Senate vote (.build/map/senate_vote.py)
for (const y of [1993, 1996, 1998, 2001, 2004, 2007, 2010, 2013, 2016, 2019, 2022, 2025]) {
  const sv = JSON.parse(R(`map/data/senate-vote-${y}.json`)), res = JSON.parse(R(`map/data/res-${y}.json`));
  assert.deepEqual(sv.fams, ["alp", "lnp", "grn", "onp", "ind", "oth"], `${y}: the families in the map's order`);
  for (const d of res.divs) assert.ok(sv.divs[d.n], `${y}: ${d.n} has its Senate vote`);
  for (const [n, r] of Object.entries(sv.divs)) assert.equal(r.slice(1).reduce((a, b) => a + b, 0), r[0], `${y}: ${n}'s families add to its formal votes`);
  const ids = res.booths.id.map(String), hit = ids.filter((i) => sv.booths[i]).length;
  if (y === 2004) assert.equal(Object.keys(sv.booths).length, 0, "2004: no Senate counts by polling place (the AEC never served them)");
  else if (y < 2004) assert.equal(hit, {1993:7885,1996:7905,1998:7775,2001:7699}[y], `${y}: exact named-place joins; Senate hospital/mobile aggregates are not allocated to individual House teams`);
  else assert.ok(hit / ids.length > 0.97, `${y}: ${hit} of ${ids.length} House polling places have a Senate count`);
}
assert.ok(js.includes('{ id: "senate", label: "Senate" }'), "the Senate is a lens");
assert.ok(js.includes("getJSON(`/map/data/senate-vote-${k}.json`, bg)"), "the lens loads each election's Senate votes (bg: the background preload's, at low priority)");
// ---- the Senate lens's own informal count (.build/map/senate_informal.py; the AEC's
// informal-by-division product — 2007–2025, none earlier, never the House's figure)
const SEN_INF = { 2007: 2.55, 2010: 3.75, 2013: 2.96, 2016: 3.94, 2019: 3.81, 2022: 3.42, 2025: 3.45 };
for (const y of Object.keys(SEN_INF).map(Number)) {
  const si = JSON.parse(R(`map/data/senate-informal-${y}.json`)), sv = JSON.parse(R(`map/data/senate-vote-${y}.json`));
  assert.deepEqual(Object.keys(si.divs).sort(), Object.keys(sv.divs).sort(), `${y}: informal covers exactly the vote deck's divisions`);
  let f = 0, i = 0;
  for (const r of Object.values(si.divs)) { f += r[0]; i += r[1]; assert.ok(r[0] > 0 && r[1] >= 0, `${y}: counts parse`); }
  assert.equal(Math.round((10000 * i) / (f + i)) / 100, SEN_INF[y], `${y}: the AEC's national Senate informal share`);
}
assert.ok(!fs.existsSync(path.join(ROOT, "map", "data", "senate-informal-2004.json")), "no informal product for 2004 — an earlier Senate lane carries no count");
assert.ok(js.includes("getJSON(`/map/data/senate-informal-${k}.json`, bg)"), "the Senate lens loads the chamber's own informal count");
// ---- the Senate's own "Since the election" list (build_map_data.py's senChanges → data-now.json →
// storyArea's senate-lane rendering)
const senChanges = JSON.parse(R("map/data/data-now.json")).senChanges;
assert.equal(senChanges.length, 8, "eight senate changes since the 2025 election");
assert.deepEqual(senChanges.map((c) => c.date), ["2025-05-08", "2025-05-27", "2025-06-02", "2025-09-18", "2026-05-14", "2026-08-13", "2026-08-20", "2026-11-26"], "the eight dates (Handbook casual vacancies + announcements)");
{
  const inDeck = new Set(JSON.parse(R("map/data/senate-now.json")).senators.map((s) => s.n));
  for (const c of senChanges) assert.ok(inDeck.has(c.who), `${c.who} sits in the deck its row links to`);
  assert(senChanges.some((c) => /Dorinda Cox left the Greens for Labor/.test(c.text)), "Cox's defection");
  assert(senChanges.some((c) => /Tammy Tyrrell.*joined Labor/.test(c.text)), "Tyrrell's defection");
  assert(senChanges.some((c) => /Leah Blyth left the Liberals for One Nation/.test(c.text)), "Blyth's defection");
  assert.equal(senChanges.filter((c) => c.kind === "replaced").length, 4, "four same-party replacements");
}
assert.ok(js.includes("m.senChanges = now.senChanges || null"), "the senate change list rides the data-now payload into the model");

console.log(`test-map-senate: ok – ${S.length} senators as at ${now.asOf}, floor ${floor.plan}`);
