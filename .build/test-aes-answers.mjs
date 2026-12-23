#!/usr/bin/env node
/* Every question on the AES trends page carries its own answers. The integrated file gives some
   questions a neighbour's: an environment question answered in prices, a cost question in approval.
   1. A scale whose words belong to one subject may only answer a question about that subject, and a
      question whose words promise an answer must be given it. This reads all the questions, so a
      new release of the file is checked too. It cannot see a borrowed agree/disagree scale on a
      question that could be a statement: those need the wave's own codebook.
   2. The questions corrected so far keep their corrections, and extract-all.py writes the same ones. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { aesSeries } from "./dawn/aes-lib.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.join(HERE, "..", "data", "aes-all");
const read = (v) => JSON.parse(fs.readFileSync(path.join(DIR, v + ".json"), "utf8"));

/* [words in an answer, words its question must have] */
const ANSWER = [
  [/\bapprove/i, /\bapprov/i],
  [/\bworried\b/i, /\bworr(y|ied)\b/i],
  [/\bworth\b/i, /\bworth\b/i],
  [/\bprices\b/i, /\bprices\b|\baims\b/i],
  [/\btaxes\b/i, /\btaxes\b/i],
  [/\bsatisfied\b/i, /\bsatisf/i],
  [/\burgent\b/i, /\burgent\b/i],
  [/\bconfidence\b/i, /\bconfidence\b/i],
  [/^(quite|extremely) important|^not an important issue/i, /^importance\b|^how important\b/i],
  [/\b(offshore|onshore)\b/i, /\basylum\b/i],
  [/^(increased|decreased|reduced|fallen)\b/i, /\bsince previous\b|\bincrease\b|\breduce\b|\beffect of\b/i],
  [/^(strongly )?(favour|oppose)$/i, /^feelings about\b|\bfavour\b|\boppose\b|^support\b/i],
];
/* [words in a question, words one of its answers must have] */
const QUESTION = [
  [/\bapprove of\b/i, /\bapprove/i],
  [/\bworr(y|ied)\b/i, /\bworried\b/i],
  [/\bworth the cost\b/i, /\bworth\b/i],
  [/^best way\b/i, /\b(process|none of these)\b/i],
  [/^importance of\b/i, /\bimportant\b/i],
  [/^satisf/i, /\bsatisfied\b/i],
  [/\burgent\b/i, /\burgent\b|^pollution$/i],
  [/\bconfidence\b/i, /\bconfidence\b/i],
  [/\bthreat to australian security\b/i, /\blikely\b/i],
  [/^party closest\b/i, /\blabor\b/i],
  [/^quiz\b/i, /^true$/i],
  [/\bpublic expenditure\b/i, /\bthan now\b/i],
  [/\b(number of immigrants|more or fewer)\b/i, /\breduced\b/i],
];
function wrongAnswers({ label, names }) {
  const out = [];
  for (const [a, q] of ANSWER) { const hit = names.find((n) => a.test(n)); if (hit && !q.test(label)) out.push(`"${label}" is answered "${hit}"`); }
  for (const [q, a] of QUESTION) if (q.test(label) && !names.some((n) => a.test(n))) out.push(`"${label}" has none of the answers it asks for: ${names.join(" / ")}`);
  return out;
}

/* the faults this is for, as the file has them */
const FILED = {
  imginc: ["Number of immigrants increased", ["Strongly agree", "Agree", "Neither agree nor disagree", "Disagree", "Strongly disagree"]],
  worenvp5: ["Worried about environment compared to 5 years ago", ["Increase prices to protect environment", "Keep prices down even if it damages environment", "Dont know"]],
  apphiraq: ["Approve of way Howard handled war in Iraq", ["Increased", "Stayed about the same", "Decreased"]],
  iraqcost: ["War in Iraq been worth the cost", ["Approve strongly", "Approve - not strongly"]],
  hdlbtrfg: ["Best way of handling asylum seekers", ["Strongly favour", "Favour", "Oppose", "Strongly oppose"]],
};
const inventory = JSON.parse(fs.readFileSync(path.join(HERE, "analysis", "aes-all", "inventory.json"), "utf8")).vars;
for (const [v, [label, names]] of Object.entries(FILED)) {
  assert.equal(inventory[v].label, label, `${v}: the inventory still says what the file says`);
  assert.deepEqual(Object.entries(inventory[v].values).filter(([c]) => +c > 0).map(([, n]) => n), names, `${v}: and its answers`);
  assert.ok(wrongAnswers({ label, names }).length, `${v}: the check catches it as filed`);
}

const index = JSON.parse(fs.readFileSync(path.join(DIR, "index.json"), "utf8")).vars;
const cats = Object.entries(index).filter(([, m]) => m.kind === "cat");
assert.ok(cats.length > 250, "the questions are there to check");
const wrong = [];
for (const [v, m] of cats) {
  const Q = read(v);
  assert.equal(Q.label, m.label, `${v}: the index and the question's own file name it alike`);
  assert.equal(Q.names.length, Q.codes.length, `${v}: a name for each answer`);
  wrong.push(...wrongAnswers(Q).map((s) => `${v}: ${s}`));
}
assert.deepEqual(wrong, [], "each question is given answers that fit it; check any listed here against that wave's codebook, then correct it in FIXES in extract-all.py");

/* the corrected questions, as the codebooks have them */
const RIGHT = {
  imginc: ["Increase or reduce the number of immigrants", ["Increased a lot", "Increased a little", "Remain about the same", "Reduced a little", "Reduced a lot"]],
  worenvp5: ["Worried about environment compared to 5 years ago", ["More worried", "Less worried", "About the same"]],
  apphiraq: ["Effect of the Iraq war on the terrorist threat to Australia", ["Increased", "Stayed about the same", "Decreased"]],
  iraqcost: ["War in Iraq been worth the cost", ["Worth it", "Not worth it"]],
  hdlbtrfg: ["Best way of handling asylum seekers who come by boat", ["Process and resettle offshore", "Process offshore but resettle in Australia", "Process and resettle onshore in Australia", "None of these options"]],
};
const fixes = fs.readFileSync(path.join(HERE, "analysis", "aes-all", "extract-all.py"), "utf8");
for (const [v, [label, names]] of Object.entries(RIGHT)) {
  const Q = read(v);
  assert.equal(Q.label, label, `${v}: its question`);
  assert.deepEqual(Q.names, names, `${v}: its answers`);
  for (const s of [...(label === inventory[v].label ? [] : [label]), ...names, ...Q.short]) assert.ok(fixes.includes(JSON.stringify(s)), `${v}: the extractor writes "${s}" too`);
  const abbr = aesSeries(Q, "all", 0).lines.map((l) => l.abbr);
  assert.ok(new Set(abbr).size === names.length && abbr.every((s) => s.length <= 12), `${v}: on a phone each answer has a name of its own that fits`);
}

/* 2001's leader qualities, which the file has under the wrong leader: the AES's own report
   (Trends in Australian Political Opinion 1987-2025, "Leader characteristics") gives these, Howard then
   Beazley, for the share answering extremely or quite well */
const TRAITS_2001 = { int: [82, 83], know: [78, 76], sens: [74, 67], strg: [72, 45], comp: [54, 76], hon: [55, 63], trus: [50, 56], insp: [35, 36] };
const well = (v, w, cut) => { const d = read(v).waves[w][cut].d; return d[0] + d[1]; };
for (const [q, [howard, beazley]] of Object.entries(TRAITS_2001)) {
  /* the file's shares are cut to a decimal before they are added, so a half can round the other way */
  assert.ok(Math.abs(well("libl" + q, 2001, "all") - howard) < 0.65, `libl${q}: 2001 is Howard's rating`);
  assert.ok(Math.abs(well("alpl" + q, 2001, "all") - beazley) < 0.65, `alpl${q}: 2001 is Beazley's rating`);
}
/* at every election a party's own voters rate its leader above the other side's voters do */
for (const [p, own, other] of [["alpl", "alp", "lnp"], ["libl", "lnp", "alp"]]) for (const q of Object.keys(TRAITS_2001))
  for (const w of Object.keys(read(p + q).waves)) assert.ok(well(p + q, w, "vote:" + own) > well(p + q, w, "vote:" + other), `${p}${q} ${w}: rated higher by the leader's own voters`);
for (const s of ["df.aeswave == 2001", '"alpl" + _q, "libl" + _q']) assert.ok(fixes.includes(s), "the extractor puts 2001's leader qualities under their own leaders");

/* and the figures sit the right way round under them */
const at = (v, w, cut, name) => { const Q = read(v); return Q.waves[w][cut].d[Q.names.indexOf(name)]; };
assert.deepEqual(["Increased", "Stayed about the same", "Decreased"].map((n) => Math.round(at("apphiraq", 2004, "all", n))), [68, 31, 1], "the 2004 terrorist-threat figures are those published (Gibson and McAllister 2007, note 7)");
assert.equal(Math.round(at("iraqcost", 2004, "all", "Worth it")), 39, "39% thought the war worth it in 2004 (the same chapter)");
for (const w of [2004, 2007]) assert.ok(at("iraqcost", w, "vote:lnp", "Worth it") > 4 * at("iraqcost", w, "vote:grn", "Worth it"), `${w}: Coalition voters far likelier than Greens voters to think it worth it`);
/* 2019's asylum answers are not confirmed by that wave's own questionnaire: held in the file, on no page */
{
  const Q = read("hdlbtrfg");
  assert.deepEqual([Object.keys(Q.waves), index.hdlbtrfg.waves, Object.keys(Q.held)], [["2013", "2016"], [2013, 2016], ["2019"]], "hdlbtrfg: 2019 is held back");
  assert.ok(/"hold": \[2019\]/.test(fixes), "hdlbtrfg: and the extractor holds it back too");
}
for (const w of [2013, 2016]) {
  assert.ok(at("hdlbtrfg", w, "vote:grn", "Process and resettle onshore in Australia") > 50 && at("hdlbtrfg", w, "vote:lnp", "Process and resettle onshore in Australia") < 15, `${w}: onshore is the Greens voters' answer`);
  assert.ok(at("hdlbtrfg", w, "vote:lnp", "Process and resettle offshore") > 50 && at("hdlbtrfg", w, "vote:grn", "Process and resettle offshore") < 15, `${w}: offshore is the Coalition voters'`);
}
for (const w of [1993, 1996]) assert.ok(at("worenvp5", w, "vote:alp", "More worried") > at("worenvp5", w, "vote:lnp", "More worried"), `${w}: Labor voters likelier to be more worried`);

console.log(`AES answers: ${cats.length} questions checked, ${Object.keys(RIGHT).length} corrected ones pinned`);
