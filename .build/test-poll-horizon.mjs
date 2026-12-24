#!/usr/bin/env node
/* test-poll-horizon.mjs – the hero's corner note (dawn/poll-horizon.mjs,
   dawn/horizon-copy.js) and the election-called check (check-election-called.mjs).
     1. the backtest: bands are runs read off the table, figures in range
     2. every branch of the note on mocked dates: each band, the countdown
        announced and not, the day itself, and nothing after it
     3. the note's words follow its figures (mutated tables)
     4. the AEC check: not called, called and unset, called and set, blind
     5. the built page carries the note, its data and its script */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { pollHorizon, pOfR } from "./dawn/poll-horizon.mjs";
import { readSetting, listedElections, officialElectionList, verdict } from "./check-election-called.mjs";
import { dataStepText } from "./shared/read.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "..");
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };

/* 1. the backtest */
eq(+pOfR(0.4329, 21).toFixed(3), 0.05, "p of r: the 5% critical r for 21 pairs");
eq(+pOfR(0.5324, 14).toFixed(3), 0.05, "p of r: the 5% critical r for 14 pairs");
const H = pollHorizon(JSON.parse(fs.readFileSync(path.join(ROOT, "data", "polls.json"), "utf8")));
ok(H.elections >= 21 && H.firstYear === 1972, "backtest: every election from 1972");
ok(H.raw >= 0 && H.signal > H.raw, "bands: polls beat no change nearer than they first show a signal");
for (let m = 0; m <= H.signal; m++) ok(H.months[m].pSwing < 0.05, `signal band: month ${m} significant`);
ok(H.months[H.signal + 1].pSwing >= 0.05, "signal band ends at the first month that is not");
for (let m = 0; m <= H.raw; m++) ok(H.months[m].maeRaw < H.months[m].maeNaive, `raw band: month ${m} beats no change`);
ok(H.months[H.raw + 1].maeRaw >= H.months[H.raw + 1].maeNaive, "raw band ends at the first month that does not");
ok(H.partialK > 0 && H.partialK < 1 && H.closeK > H.partialK && H.closeK < 1, "shares of the swing that lasted: between 0 and 1, larger nearer the day");

/* 2. every branch */
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(HERE, "dawn", "horizon-copy.js"), "utf8"), ctx);
const note = (E, today, h = H) => vm.runInContext(`horizonNote(${JSON.stringify(h)}, ${JSON.stringify(E)}, ${JSON.stringify(today)})`, ctx);
const shift = (iso, days) => new Date(Date.parse(iso + "T00:00:00Z") + days * 86400000).toISOString().slice(0, 10);
const U = { date: "2028-05-20", announced: false }, A = { date: "2028-03-25", announced: true };
const at = (E, mo) => shift(E.date, -Math.round(mo * 30.44));
const far = note(U, at(U, H.signal + 2));
eq(far.band, "none", "far out: the no-signal band");
eq(far.lead, `The election is at most ${H.signal + 2} months away.`, "far out: at most N months");
ok(/^History shows that polls conducted this far out have little predictive value\. Since 1972, the swing implied by polling at this stage has not been significantly correlated with the swing at the election\.$/.test(far.body), "far out: the words");
const mid = note(U, at(U, H.signal));
eq(mid.band, "partial", "at the signal edge: partly");
ok(mid.body.startsWith("Polls this far out partly predict election results. Since 1972, "), "partial: the words");
const near = note(U, at(U, H.raw));
eq(near.band, "close", "at the raw edge: close");
ok(/^Polls this close to the election have missed the result by about \d+ points? on average\. Even so, about (?:a )?[a-z-]+ of the swing they’ve implied has faded by the election\.$/.test(near.body), "close: the words");
eq(note(U, shift(U.date, -20)).lead, "The election is at most 3 weeks away.", "unannounced, under 2 months: weeks");
eq(note(U, shift(U.date, -5)).lead, "The election is at most 5 days away.", "unannounced, under 2 weeks: days");
eq(note(U, shift(U.date, -1)).lead, "The election is tomorrow at the latest.", "unannounced, a day out");
eq(note(A, shift(A.date, -53)).lead, "The election is in 8 weeks.", "announced: weeks");
eq(note(A, shift(A.date, -14)).lead, "The election is in 2 weeks.", "announced: 14 days is 2 weeks");
eq(note(A, shift(A.date, -13)).lead, "The election is in 13 days.", "announced: days under 2 weeks");
eq(note(A, shift(A.date, -2)).lead, "The election is in 2 days.", "announced: 2 days");
eq(note(A, shift(A.date, -1)).lead, "The election is tomorrow.", "announced: tomorrow");
eq(note(A, A.date).lead, "The election is today.", "polling day");
eq(note(A, A.date).band, "close", "polling day: the final-month figures");
eq(note(A, shift(A.date, 1)), null, "after polling day: no note");
eq(note(null, "2027-01-01"), null, "no data: no note");
ok(/^Tested on the \d+ federal elections from 1972 to \d{4}, using the polls’ implied two-party-preferred \(2PP\) vote/.test(far.how) && /, the correlation is (weak|moderate|strong)( negative)? (and|but)( not)? statistically significant \(r = -?\d\.\d\d, p [=<] [\d.]+; n = \d+\)\.$/.test(far.how), "the working: the test and this month's r");
ok(near.how.includes("In the final month, the correlation is ") || near.how.includes(" months out, the correlation is ") || near.how.includes(" month out, the correlation is "), "the working: the month in words");
/* the correlation's words follow its r and p */
const withRow = (o) => ({ ...H, months: H.months.map((r) => ({ ...r, ...o })) });
const rWords = (o) => note(U, at(U, H.signal + 2), withRow(o)).how.match(/the correlation is ([^(]+) \(/)[1];
eq(rWords({ rSwing: 0.36, pSwing: 0.12 }), "moderate but not statistically significant", "words: moderate, not significant");
eq(rWords({ rSwing: 0.62, pSwing: 0.003 }), "strong and statistically significant", "words: strong, significant");
eq(rWords({ rSwing: 0.2, pSwing: 0.4 }), "weak and not statistically significant", "words: weak, not significant");
eq(rWords({ rSwing: 0.28, pSwing: 0.04 }), "weak but statistically significant", "words: weak, significant");
eq(rWords({ rSwing: 0.55, pSwing: 0.08 }), "strong but not statistically significant", "words: strong, not significant");
eq(rWords({ rSwing: -0.35, pSwing: 0.2 }), "moderate negative but not statistically significant", "words: negative r");
eq(rWords({ rSwing: 0.5, pSwing: 0.02 }), "strong and statistically significant", "words: 0.5 is strong");

/* 3. the words follow the figures */
const mut = (o) => ({ ...H, ...o });
ok(note(U, at(U, H.signal), mut({ partialK: 0.3 })).body.includes("less than half the swing"), "partial: k 0.3 is less than half");
ok(note(U, at(U, H.signal), mut({ partialK: 0.5 })).body.includes("about half the swing"), "partial: k 0.5 is about half");
ok(note(U, at(U, H.signal), mut({ partialK: 0.62 })).body.includes("more than half the swing"), "partial: k 0.62 is more than half");
ok(note(U, at(U, 0), mut({ closeK: 0.75 })).body.includes("about a quarter of the swing"), "close: 1 − 0.75 is a quarter");
ok(note(U, at(U, 0), mut({ closeK: 0.5 })).body.includes("about half of the swing"), "close: 1 − 0.5 is half");
ok(note(U, at(U, 0), mut({ closeMiss: 1.2 })).body.includes("by about 1 point on average"), "close: one point, singular");
ok(note(U, at(U, 0), mut({ closeMiss: 2.6 })).body.includes("by about 3 points on average"), "close: the miss rounds to whole points");
eq(note(U, at(U, 10), mut({ signal: 8 })).band, "none", "a narrower signal band moves the claim with it");
eq(note(U, at(U, 4), mut({ raw: 5 })).band, "close", "a wider raw band moves the claim with it");

/* 4. the AEC check */
const page = (extra = "") => `<ul>${extra}<li><a href="2025/index.htm">2025 federal election &ndash; Saturday 3 May 2025</a></li><li><a href="2019/index.htm">2019 federal election &ndash; Saturday 18 May</a></li><li><a href="2014/index.htm">2014 WA Senate election &ndash; Saturday 5 April</a></li></ul>`;
eq(listedElections(page()), [{ year: 2025, date: "2025-05-03" }, { year: 2019, date: "2019-05-18" }], "AEC list: federal elections only, year from the heading when the date has none");
const called = page(`<li><a href="2028/index.htm">2028 federal election &ndash; Saturday 25 March 2028</a></li>`);
eq(verdict({ date: "2028-05-20", announced: false }, listedElections(page()), "2025-05-03").code, 0, "not called, not set: quiet");
const v2 = verdict({ date: "2028-05-20", announced: false }, listedElections(called), "2025-05-03");
eq(v2.code, 2, "called, still unset: alert");
ok(v2.msg.includes(`{ date: "2028-03-25", announced: true }`), "the alert says what to set");
eq(verdict({ date: "2028-04-01", announced: true }, listedElections(called), "2025-05-03").code, 2, "called, set to another date: alert");
eq(verdict({ date: "2028-03-25", announced: true }, listedElections(called), "2025-05-03").code, 0, "called and set: quiet");
eq(verdict({ date: "2028-05-20", announced: false }, listedElections("<p>redesigned</p>"), "2025-05-03").code, 1, "a page without the last election: blind");
{
  const realFetch = globalThis.fetch, realTimeout = globalThis.setTimeout;
  try {
    const replies = [new Response("denied", { status: 403 }), new Response("<p>denial page</p>"), new Response(page())];
    let calls = 0;
    globalThis.fetch = async () => { calls++; return replies.shift(); };
    globalThis.setTimeout = (fn) => { fn(); };
    eq(await officialElectionList("2025-05-03"), listedElections(page()), "AEC fetch: HTTP and anchor failures recover on bounded retries");
    eq(calls, 3, "AEC fetch: an HTTP denial and a denial page each retry once");
    calls = 0;
    globalThis.fetch = async () => { calls++; return new Response("<p>denial page</p>"); };
    await assert.rejects(officialElectionList("2025-05-03", { tries: 2 }), /no 2025-05-03 anchor/);
    eq(calls, 2, "AEC fetch: a permanently changed/blind response still fails after the bound");
    const why = async (...r) => { globalThis.fetch = async () => r.shift(); return officialElectionList("2025-05-03", { tries: 2 }).then(() => null, (e) => !!e.answered); };
    const gone = () => new Response("gone", { status: 404 }), redesigned = () => new Response("<p>redesigned</p>");
    eq(await why(gone(), gone()), false, "AEC fetch: refused on every try is no answer, which may pass for a week");
    eq(await why(redesigned(), gone()), true, "AEC fetch: a page without the last election on any try is blind, red at once");
    eq(await why(gone(), redesigned()), true, "AEC fetch: in either order");
  } finally {
    globalThis.fetch = realFetch;
    globalThis.setTimeout = realTimeout;
  }
}
const setting = readSetting(dataStepText());
ok(/^\d{4}-\d{2}-\d{2}$/.test(setting.date) && typeof setting.announced === "boolean", "the setting reads from gen-data");

/* 5. the built page */
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
ok(html.includes('<aside class="hz" id="hz"') && html.includes("function horizonNote(") && !html.includes("{{HZCOPY}}"), "built page: the note's markup and script");
const D = JSON.parse(/<script id="dawn-data" type="application\/json">([\s\S]*?)<\/script>/.exec(html)[1]);
eq(D.nextElection, { date: setting.date, announced: setting.announced }, "built page: the election from the setting");
eq(D.horizon.signal, H.signal, "built page: the backtest's bands");
/* every poll the hero places has a date: a TBC wave without one blanked the page (da3bc1b2) */
for (const p of D.polls) ok(/^\d{4}-\d{2}-\d{2}$/.test(p.m), `built page: poll ${p.k} has a date to place it at`);

console.log(`test-poll-horizon: ${n} checks passed`);
