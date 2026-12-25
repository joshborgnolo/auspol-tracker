// The map headline's primary breakdowns: counted vote pools, consistent
// comparison columns, cycle/list navigation, and frame-specific availability.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), "utf8");
const FAMS = ["alp", "lnp", "grn", "onp", "ind", "oth"];
const CLS = ["Inner Metropolitan", "Outer Metropolitan", "Provincial", "Rural"];
const STATES = ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"];
const names = { NSW: "New South Wales", VIC: "Victoria", QLD: "Queensland", WA: "Western Australia", SA: "South Australia", TAS: "Tasmania", ACT: "Australian Capital Territory", NT: "Northern Territory" };
const labels = { alp: "Labor", lnp: "Coalition", grn: "Greens", onp: "One Nation", ind: "Independents", oth: "Others" };
let current, focusCount = 0;
const vmS = { year: 2025, f: { st: null, cls: null } };
const ctx = vm.createContext({
  FAMS, CLS, STATES, STATE_TITLE: names, STATE_NAME: names, CLS_SHORT: Object.fromEntries(CLS.map((c) => [c, c.replace(" Metropolitan", " metro")])),
  STATE_YEARS: new Set(["nsw23"]), S: vmS, TH: { party: Object.fromEntries([...FAMS,"nxt","dem"].map((f) => [f,f])) },
  SA_YEARS: new Set(), VIC_YEARS: new Set(), WA_YEARS: new Set(), QLD_YEARS: new Set(), NT_YEARS: new Set(), TAS_YEARS: new Set(), ACT_YEARS: new Set(),
  css: (c) => c, esc: (s) => String(s).replace(/&/g,"&amp;").replace(/"/g,"&quot;"), f1: (n) => n.toFixed(1), sgn: (n) => (n >= 0 ? "+" : "−") + Math.abs(n).toFixed(1),
  famLeg: (f) => labels[f], partyShort: (ab,pn) => pn || ab,
  prevYearOf: (y) => (y === 2025 ? 2022 : null), flowSeat: (d) => !!d.flowOk, ds: (s) => String(s), int: (v) => Math.round(v).toLocaleString("en-AU"), f0: (v) => Math.round(v).toString(),
  rest1: (v) => (100 - +v.toFixed(1)).toFixed(1), rest0: (v) => (100 - Math.round(v)).toString(), votesN: (n) => `${Math.round(n).toLocaleString("en-AU")} ${Math.round(n) === 1 ? "vote" : "votes"}`,
  SP_PAIRS: { AC: ["alp", "lnp"], AO: ["alp", "onp"], CO: ["lnp", "onp"], GO: ["grn", "onp"], GA: ["grn", "alp"], GC: ["grn", "lnp"] },
  SP_DONORS: { AC: ["grn", "onp", "oth"], AO: ["lnp", "grn", "oth"], CO: ["alp", "grn", "oth"], GO: ["alp", "lnp", "oth"], GA: ["lnp", "onp", "oth"], GC: ["alp", "onp", "oth"] },
  SPD: {}, spOf: (m) => (m && m.spData) || ctx.SPD[2025] || null, spAbsent: () => null, spGvtYear: (y) => (vmS.gvt ? 2013 : null),
  spName: (fam) => (fam === "alp" ? "Labor" : fam === "onp" ? "One Nation" : "the Coalition"),
  isNowY: (y) => y === "now", frameBaseY: () => 2025, M: () => current, FS: { on: false }, dawnOn: () => false,
  $: () => ({ focus() { focusCount++; } }),
});
vm.runInContext(read(".build/map/app/app-4-story.js"), ctx, { filename: "app-4-story.js" });
const api = vm.runInContext("({statClassArea,statPrimaryCols,statOthersRows,statPrimaryGrid,statScopeOf,statFold,statBreakdownRows,statBreakdownView,statBreakdown,statBreakdownClick,statBreakdowns,seatPrimariesStat,areaFlowRows,areaSpRows,senTwoStat,senChangeNote,seatSpRows,boothSpRows})",ctx);
function model(year) {
  const res = JSON.parse(read(`map/data/core-${year}.json`));
  const divs = res.divs.map((d,i) => ({i, cls:d.cls, st:d.st, formal:d.c.reduce((n,c) => n+c[4],0), c:d.c.map((c) => ({ab:c[1],pn:c[2],fam:c[3],v:c[4]}))}));
  const areas = Object.fromEntries(Object.entries(res.agg).map(([st,a]) => [st, {
    idx:divs.filter((d) => st === "AUS" || d.st === st).map((d) => d.i), formal:a.formal,
    fp:Object.fromEntries(FAMS.map((f) => [f,100*a.prim[f]/a.formal])),
    fpSw:Object.fromEntries(FAMS.map((f) => [f,a.pformal ? 100*a.prim[f]/a.formal-100*a.pprim[f]/a.pformal : null])),
    tpp:a.tpp[0]+a.tpp[1] ? 100*a.tpp[0]/(a.tpp[0]+a.tpp[1]) : null,
  }]));
  return {year,res,divs,areas};
}
const close = (a,b,note) => assert.ok(Math.abs(a-b)<1e-8,`${note}: ${a} versus ${b}`);
current = model(2025);
const groups = api.statBreakdownRows(current,"AUS");
assert.equal(groups.states.length,8);
assert.equal(groups.classes.length,4);
assert.equal(groups.states[0].label,"New South Wales");
assert.equal(api.statBreakdownView(current,"AUS","states").mode,"closed");
for (const r of [...groups.states,...groups.classes]) {
  close(api.statPrimaryCols(current,r.A).reduce((n,c) => n+c[1],0),100,`${r.label} primary shares sum to 100`);
  const raw = r.A.idx.map((i) => current.res.divs[i]);
  const t = raw.reduce((a,d) => [a[0]+(d.tpp?.[0] || 0),a[1]+(d.tpp?.[1] || 0)],[0,0]);
  close(r.A.tpp,100*t[0]/(t[0]+t[1]),`${r.label} uses counted two-party votes`);
}
// A smaller final count must not be weighted as if every formal vote reached it.
const partial = {res:{divs:[{c:[["a","ALP","Labor","alp",100]],tpp:[40,10]},{c:[["b","ALP","Labor","alp",900]],tpp:[90,810]}]}};
close(api.statClassArea(partial,[0,1]).tpp,100*130/950,"2PP denominator is counted 2PP, not primary formal");
partial.res.divs[1].tpp = null;
assert.equal(api.statClassArea(partial,[0,1]).nTpp,1);
close(api.statClassArea(partial,[0,1]).tpp,80,"missing counts are excluded");
partial.res.divs[0].tpp = null;
assert.equal(api.statClassArea(partial,[0,1]).tpp,null);

function click(kind,action,index) {
  const el = {dataset:{pvKind:kind,pvArea:"AUS"},outerHTML:""};
  api.statBreakdownClick({dataset:{pvAction:action,pvIndex:index},closest:() => el});
  return el.outerHTML;
}
let html = click("states","cycle");
assert.match(html,/NSW primaries/);
assert.match(html,/NSW 2PP/);
assert.ok(html.indexOf("NSW primaries")<html.indexOf("NSW 2PP"));
assert.match(html,/55\.3/);
for(let i=0;i<8;i++) html=click("states","cycle");
assert.match(html,/NSW primaries/,"cycle wraps around");
html=click("states","list");
assert.equal((html.match(/data-pv-action="pick"/g)||[]).length,8);
assert.match(html,/aria-expanded="true"/);
html=click("states","pick","5");
assert.match(html,/Tasmania primaries/);
assert.match(html,/Tasmania 2PP/);
click("states","list");
assert.match(click("states","list"),/id="st-pv-states" hidden/,"list can collapse");
assert.equal(api.statBreakdownView(current,"AUS","classes").mode,"closed","groups are independent");
assert.match(click("classes","cycle"),/Inner-metro 2PP/);
assert.ok(focusCount>0,"replacing a group restores keyboard focus");

const now = model(2025); now.year="now";
// A later by-election must not leak into the base-election primaries or 2PP.
now.divs[0]={...now.divs[0],formal:1,c:[{fam:"oth",ab:"X",pn:"Example",v:1}],by:{prev:now.divs[0]}};
const nowRows=api.statBreakdownRows(now,"AUS");
for(let i=0;i<4;i++) close(nowRows.classes[i].A.tpp,groups.classes[i].A.tpp,"Now keeps election-class 2PP");
assert.deepEqual(JSON.parse(JSON.stringify(api.statPrimaryCols(now,nowRows.states[0].A))),JSON.parse(JSON.stringify(api.statPrimaryCols(current,groups.states[0].A))));
assert.equal(api.statBreakdownRows(model(1993),"AUS").classes.length,0,"unclassified elections omit seat types");
assert.equal(api.statBreakdownRows(model("nsw23"),"AUS").states.length,0,"state elections omit a redundant state selector");
assert.equal(api.statBreakdownRows(current,"NSW").states.length,0,"a selected state does not repeat all states");
const old=model(2016), oldRows=api.statBreakdownRows(old,"AUS").states;
const keys=[...new Set(oldRows.flatMap((r)=>api.statPrimaryCols(old,r.A).map((c)=>c[4])))].filter((k)=>!["alp","lnp","oth"].includes(k));
assert.ok(keys.some((k)=>k.startsWith("party:")),"regional parties above 10% get a column");
const order=api.statPrimaryCols(old,oldRows[0].A,keys).map((c)=>c[4]).join("|");
for(const r of oldRows) {
  const cols=api.statPrimaryCols(old,r.A,keys);
  assert.equal(cols.map((c)=>c[4]).join("|"),order,"every comparison row has the same party order");
  close(cols.reduce((n,c)=>n+c[1],0),100,"shared columns preserve the primary total");
}
// the head's "Others" figure opens into the bloc inside it
const cols25=api.statPrimaryCols(current,current.areas.AUS),oth25=cols25[cols25.length-1][1];
const rows25=api.statOthersRows(current.areas.AUS,cols25);
close(rows25.reduce((n,r)=>n+r[1],0),oth25,"the Others breakdown reproduces the Others figure");
assert.deepEqual(JSON.parse(JSON.stringify(rows25.map((r)=>r[3]))),["Independents","One Nation","All other parties"]);
assert.ok(!rows25.some((r)=>r[4]==="grn"),"the Greens' own column stays out of the breakdown");
let g=api.statPrimaryGrid(current,current.areas.AUS,"",true);
// (2026-11-13: the primaries are rows — name, bar, share, change — and the Others ROW is the opener)
assert.match(g,/class="st-fpr st-othb"/,"the Others row carries its opener when shut");
assert.match(g,/class="st-fprs st-n4 /,"the block typesets as rows");
for(const c of cols25) assert.ok(g.includes(`<span class="nm">${c[3]}</span>`),`every row names its party: ${c[3]}`);
assert.equal((g.match(/<span class="bar"/g)||[]).length,cols25.length,"a bar a row");
assert.ok(g.includes(`width:${(100*cols25[0][1]/50).toFixed(1)}%`),"the bars share a scale that ends at 50%");
assert.match(g,/aria-expanded="false"/);
assert.ok(g.includes(`<b>${oth25.toFixed(1)}</b>`),"the shut figure shows the Others total");
assert.ok(!g.includes("st-othx"),"nothing lists while shut");
api.statFold.open=true;
g=api.statPrimaryGrid(current,current.areas.AUS,"",true);
assert.match(g,/class="st-fpr st-othb" data-othx aria-expanded="true"/,"the Others row stays as the way back once open");
assert.ok(g.includes(`<b>${oth25.toFixed(1)}</b>`),"the open row still shows the Others total");
assert.match(g,/class="st-othx"/);
const inside=g.slice(g.indexOf('class="st-othx"'));
for(const r of rows25) {
  assert.ok(inside.includes(`<span class="nm">${r[3]}</span>`)&&inside.includes(`<b>${r[1].toFixed(1)}</b>`),`open list shows ${r[3]}`);
  assert.ok(inside.includes(`>${(r[2]>=0?"+":"−")+Math.abs(r[2]).toFixed(1)}</small>`),`open list shows ${r[3]}'s change`);
}
assert.equal((inside.match(/class="st-fpr st-fpr-sub"/g)||[]).length,rows25.length,"one indented row for each party inside Others");
assert.ok(!api.statPrimaryGrid(current,current.areas.AUS).includes("st-othb"),"the breakdown cycle view's grid keeps a plain figure");
api.statFold.open=false;
api.statFold.open=true;
const gNow=api.statPrimaryGrid(now,now.areas.AUS,"",true);
assert.ok(gNow.includes("st-othx"),"an as-it-stands frame lists its Others too");
assert.ok(gNow.includes("<small"),"an as-it-stands frame carries its base election's change figures too (user call, 2026-11-07)");
api.statFold.open=false;
const colsSa16=api.statPrimaryCols(old,old.areas.SA),nxt16=colsSa16.find((c)=>c[4].startsWith("party:"));
assert.ok(nxt16,"Xenophon stands out of South Australia's Others");
const rowsSa16=api.statOthersRows(old.areas.SA,colsSa16);
close(rowsSa16.reduce((n,r)=>n+r[1],0),colsSa16[colsSa16.length-1][1],"SA's breakdown reproduces its Others figure");
close(rowsSa16.find((r)=>r[4]==="oth")[1],old.areas.SA.fp.oth-nxt16[1],"the lump excludes the broken-out party");
assert.equal(rowsSa16.find((r)=>r[4]==="oth")[2],null,"a lump beside a breakout carries no change");
// a seat whose micro-party pool passes ten per cent still takes ONE Others
// column: the pool folds into the residual like on the head. O'Connor 2025
// shipped "two Others" (the 10.7 pool beside a floored 0.1 ghost whose change
// was the swings' closed sum) before the pool stopped standing as a column.
{
  const res = JSON.parse(read("map/data/core-2025.json"));
  const src = res.divs.find((d) => d.n === "O'Connor");
  const div = { i: 0, n: src.n, win: { fam: "lnp" }, run: { fam: "alp" }, winPct: 63.3, classic: true, tppSw: null,
    c: src.c.map((c) => ({ fam: c[3], v: c[4], sw: c[5] })) };
  const p = api.seatPrimariesStat({ year: 2025, res: { prev: 2022 }, divs: [div] }, div);
  assert.equal((p.match(/title="Others[."]/g) || []).length, 1, "one Others column — the pool never stands beside the residual");
  assert.ok(!p.includes(">0.1<"), "no floored dust column");
  assert.ok(!p.includes("+3.3"), "the ghost column's closed-sum change is gone");
  assert.ok(p.includes(">10.7<"), "the 10.7% pool");
  assert.ok(p.includes("+6.3"), "the residual's change closes the shown swings");
  assert.equal((p.match(/<small title="Change since/g) || []).length, 5, "five changes for five rows");
  assert.match(p, /st-n5 /, "the block typesets five rows");
  assert.ok(p.includes('<b>Primaries</b> <small class="st-lab-r">change since 2022</small>'), "the label's end names what the changes are on, a space apart for a reader of the text");
}
// the preferences lens's chart beside a whole view of seats: every bloc's
// piles pooled over the seats whose count matches the matchup, split to Labor
// and the rival (the seat story's block, aggregated)
{
  vmS.vs = "lnp";
  const fm = { divs: [
    { flowOk: true, alpSide: 0, flows: [{ cand: { b: "grn" }, ta: 60, tb: 40 }, { cand: { b: "ind" }, ta: 10, tb: 90 }] },
    { flowOk: true, alpSide: 1, flows: [{ cand: { b: "grn" }, ta: 10, tb: 40 }] },
    { flowOk: false, alpSide: 0, flows: [{ cand: { b: "grn" }, ta: 99, tb: 1 }] },
  ] };
  const af = api.areaFlowRows(fm, [0, 1, 2]);
  assert.ok(af.includes("Greens") && af.includes(">150 votes<") && af.includes(">67%<"), "a bloc's piles pool across seats and split to Labor");
  assert.ok(af.includes(">33%<"), "the rival's share reads off the same bar");
  assert.ok(af.includes("Independents") && af.includes(">100 votes<") && af.includes(">10%<"), "a second bloc pools too");
  assert.ok(af.includes("to Labor") && af.includes("Coalition"), "the side names are parties, not a seat's candidates");
  assert.ok(!af.includes("99"), "seats outside the matchup stay out");
  assert.equal(api.areaFlowRows({ divs: [{ flowOk: false, alpSide: 0, flows: [{ cand: { b: "grn" }, ta: 1, tb: 1 }] }] }, [0]), "", "no eligible seats, no chart");
  delete vmS.vs;
}
// the Senate-ballot reading carries its own pooled chart: one row per donor
// cohort in the lens's contest, tallies gathered over the view's seats from
// the same cell slots spCells()'s walk indexes
{
  vmS.spPair = "AC"; vmS.spFrom = "grn";
  const lens = [["AC", "grn"], ["AC", "onp"], ["AC", "oth"], ["AO", "lnp"], ["AO", "grn"], ["AO", "oth"], ["CO", "alp"], ["CO", "grn"], ["CO", "oth"]];
  const arr = (rows) => { const a = new Array(54).fill(0); for (const [p, d, x, y] of rows) { const k = 3 * lens.findIndex(([q, e]) => q === p && e === d); a[k] = x; a[k + 1] = y; } return a; };
  const spm = { year: 2025, spData: { divs: {
    A: arr([["AC", "grn", 60, 40]]),
    B: arr([["AC", "grn", 30, 20], ["AC", "oth", 10, 5], ["AC", "onp", 7, 3]]),
  } }, divs: [{ n: "A" }, { n: "B" }] };
  const sr = api.areaSpRows(spm, [0, 1]);
  assert.ok(sr.includes("Greens") && sr.includes(">150 ballots<") && sr.includes(">60%<") && sr.includes(">40%<"), "a donor cohort pools across the view's seats, split to the contest's parties");
  assert.ok(sr.includes("Others and independents") && sr.includes(">15 ballots<") && sr.includes(">67%<"), "the others-and-independents cohort pools too");
  assert.ok(sr.includes("One Nation") && sr.includes(">10 ballots<") && sr.includes(">70%<"), "a second named cohort");
  assert.ok(sr.includes("to Labor") && sr.includes("<span>Coalition <b"), "the bar's ends wear the contest's parties, with no article before a figure");
  assert.ok(sr.includes(">67%<") && sr.includes(">33%<") && !sr.includes(">34%<"), "a row's two shares add to 100 as printed");
  assert.ok(!sr.includes("tickets"), "a ballot-era year reads ballots");
  vmS.gvt = true;
  assert.ok(api.areaSpRows(spm, [0, 1]).includes("tickets"), "the ticket era reads as tickets");
  delete vmS.gvt;
  assert.equal(api.areaSpRows({ divs: [] }, [0]), "", "no Senate deck, no chart");
  delete vmS.spPair; delete vmS.spFrom;
}
// the Senate lens's two-party row: the whole ballot's ranked split, pooled by
// division from the deck's tp triplets (by-election seats sit out), with the
// previous election's deck as its delta
{
  ctx.SPD[2025] = { tp: { A: [600, 400, 50], B: [700, 300, 0] } };
  ctx.SPD[2022] = { tp: { A: [500, 500, 0], B: [550, 450, 0] } };
  const partial = api.senTwoStat({ year: 2025, res: { prev: 2022 }, divs: [{ n: "A" }, { n: "B", by: true }] }, [0, 1]);
  assert.ok(Math.abs(partial.v - 60) < 1e-9, "a by-election seat sits out: the pool is whole ballots, 60%");
  assert.ok(Math.abs(partial.sw - 10) < 1e-9, "the delta rides the previous deck (60% − 50%)");
  const full = api.senTwoStat({ year: 2025, res: { prev: 2022 }, divs: [{ n: "A" }, { n: "B" }] }, [0, 1]);
  assert.ok(Math.abs(full.v - 65) < 1e-9, "pools every division: 65% ranked Labor ahead");
  assert.ok(Math.abs(full.sw - 12.5) < 1e-9, "delta over the pooled previous split (65% − 52.5%)");
  assert.equal(api.senTwoStat({ year: 2025, res: {}, divs: [] }, []), null, "no eligible divisions, no figure");
}
// the Now chamber's movements note reads the hand-checked change list, scoped
// the figure pool's way: every move of the window, net-zero joins and
// replacements alike, national or per state (user call 2026-11-10)
{
  const mStub = { senChanges: [
    { date: "2025-05-08", kind: "joined", who: "P Roomer", st: "NT", to: "LP", text: "moved from the Nationals to the Liberal party room" },
    { date: "2025-05-27", kind: "replaced", who: "R Stander", st: "TAS", to: "ALP", replaces: "R Leaver", text: "joined Labor in the Senate, replacing R Leaver" },
    { date: "2025-06-02", kind: "left", who: "D Cox", st: "WA", from: "GRN", to: "ALP", text: "left the Greens for Labor" },
    { date: "2025-09-18", kind: "replaced", who: "S Bell", st: "NSW", to: "ON", replaces: "W Stacey", text: "replaced W Stacey for One Nation" },
    { date: "2026-05-14", kind: "joined", who: "T Joiner", st: "TAS", to: "ALP", text: "joined Labor" },
    { date: "2026-08-13", kind: "replaced", who: "C Gatenby", st: "TAS", to: "LP", replaces: "W Askew", text: "replaced W Askew for the Liberals" },
    { date: "2026-08-20", kind: "replaced", who: "V Bleyer", st: "TAS", to: "GRN", replaces: "P Whish", text: "replaced P Whish for the Greens" },
  ] };
  assert.equal(
    api.senChangeNote(mStub, 2025, "AUS").trim(),
    "These figures are the 2025 election’s Senate, adjusted for changes since then. P Roomer moved from the Nationals to the Liberal party room. D Cox left the Greens for Labor. T Joiner joined Labor. Labor, One Nation, the Liberals and the Greens replaced a senator each."
  );
  assert.equal(
    api.senChangeNote(mStub, 2025, "TAS").trim(),
    "These figures are the 2025 election’s Senate, adjusted for changes since then in Tasmania. T Joiner joined Labor. Labor, the Liberals and the Greens replaced a senator each."
  );
  assert.equal(api.senChangeNote(mStub, 2025, "NSW").trim(), "These figures are the 2025 election’s Senate, adjusted for changes since then in New South Wales. One Nation replaced a senator.", "scoped: a state's own moves, net-zero included");
  assert.equal(api.senChangeNote(mStub, 2025, "VIC"), "", "a state the window never touched carries no note");
  assert.equal(api.senChangeNote({ senChanges: null }, 2025, "AUS"), "", "a chamber with no list carries no note");
}
// a seat's and a polling place's flows chart reads the Senate's own ballots
// where the lane reads them — seat cells, place cells, same split bars
{
  vmS.spPair = "AC";
  const macArr = (rows) => { const a = new Array(54).fill(0); for (const [d, x, y] of rows) { const k = { grn: 0, onp: 3, oth: 6 }[d]; a[k] = x; a[k + 1] = y; } return a; };
  const deck = {
    divs: { Braddon: macArr([["grn", 80, 20], ["onp", 30, 70], ["oth", 10, 10]]) },
    booths: { 4848: macArr([["grn", 3, 7]]) },
  };
  const sm = { year: 2025, spData: deck, divs: [{ n: "Braddon" }], booth: { id: [4848] } };
  const sp = api.seatSpRows(sm, sm.divs[0]);
  assert.ok(sp.includes("Greens") && sp.includes(">100 ballots<") && sp.includes(">80%<"), "a seat's Senate flows split the seat's own deck cells");
  assert.ok(sp.includes("One Nation") && sp.includes(">70%<") && sp.includes("Others and independents") && sp.includes(">20 ballots<") && sp.includes(">50%<"), "every donor cohort of the cell");
  const sb = api.boothSpRows(sm, 0);
  assert.ok(sb.includes("Greens") && sb.includes(">10 ballots<") && sb.includes(">30%<"), "a polling place's own Senate-flow cells");
  assert.equal(api.seatSpRows({ year: 2025, spData: {}, divs: [{ n: "Braddon" }] }, { n: "Braddon" }), "", "no deck cell, no seat chart");
  delete vmS.spPair;
}
console.log("Map primary breakdowns: counted pools, scope labels, cycle/list navigation, Others expansion, historical and Now frames passed.");
