import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cohesionData, cohesionModel, cohesionMonths } from './dawn/cohesion-model.mjs';
import { cohesionHead, cohesionIndexHead } from './dawn/copy.mjs';
import { steady } from "./steady-json.mjs";

const page = fs.readFileSync(new URL('../mood/index.html', import.meta.url), 'utf8');
assert.ok(page.indexOf('id="cohesion"') > page.indexOf('id="life"'));
const { cohesion } = JSON.parse(page.match(/<script[^>]*id="dawn-data"[^>]*>(.*?)<\/script>/s)[1]);
const { sec, months, scanlon, domains, heads } = cohesion;
const trend = months.filter(r => r.g != null);
assert.equal(trend.length, sec.length);
// the page's rows are the two data files', and the newest SEC wave anywhere on the site is among them
const data = f => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url)));
const merged = cohesionData(data('social-cohesion.json'), data('sec-social-cohesion.json'), data('scanlon-cohesion.json'));
assert.deepEqual(sec, merged.sec);
assert.equal(cohesion.secSource, merged.secSource);
assert.equal(sec.at(-1)[0], data('polls.json').direction.filter(r => r.pollster === 'SEC Newgate').map(r => r.date.slice(0, 7)).sort().at(-1),
  'a new SEC Newgate wave has no cohesion figures (extract-secnewgate.mjs)');
assert.ok(sec.every((r, i) => r.length === 4 && (!i || r[0] > sec[i - 1][0]) && (r[3] == null || Math.abs(r[1] + r[2] + r[3] - 100) <= 2)));
// "fair" is the printed answer where a report prints it, not 100 less the other two
assert.deepEqual(['2025-02', '2026-05', '2026-07'].map(m => sec.find(r => r[0] === m)[3]), [33, 36, 37]);
assert.ok(page.includes("fair??'about '+(100-g-p)"));
// the index head never reaches back across the 2018 move online to 2007's 100
const yr = (...v) => v.map((x, i) => [2018 + i, x]);
assert.equal(cohesionIndexHead('Overall', yr(82, 84, 78, 78, 78)), 'Scanlon’s cohesion index has held at 78 since 2020');
assert.equal(cohesionIndexHead('Overall', yr(82, 84, 78, 78)), 'Scanlon’s cohesion index is 4 points below its 2018 level');
assert.equal(cohesionIndexHead('Participation', yr(95, 96)), 'Scanlon’s score for participation is 1 point above its 2018 level');
assert.equal(cohesionIndexHead('Worth', yr(77, 80, 77)), 'Scanlon’s score for worth is back at its 2018 level');
assert.ok(heads.index.every(h => !h.includes('2007')));
assert.deepEqual(scanlon, data('scanlon-cohesion.json').scanlon);
assert.equal(cohesion.scanlonSource, data('scanlon-cohesion.json').source);
assert.equal(cohesion.scanlonDecline, data('scanlon-cohesion.json').decline);
// every month from the first survey to the last, in order
const k = d => 12 * +d.slice(0, 4) + +d.slice(5, 7);
assert.equal(months.length, k(sec.at(-1)[0]) - k(sec[0][0]) + 1);
assert.ok(months.every((r, i) => !i || k(r.date) === k(months[i - 1].date) + 1));
assert.ok(scanlon.every(r => r.length === domains.length + 1));
const polls = JSON.parse(fs.readFileSync(new URL('../data/polls.json', import.meta.url))).direction;
const waves = sec.map(([d,g,b]) => {
  const p = polls.find(r => r.pollster === 'SEC Newgate' && r.date.startsWith(d));
  return [d,g,b,p?.sampleEff || (p?.sample || 1500)/1.6];
});
assert.deepEqual(JSON.parse(steady(cohesionModel(waves))), trend);
assert.deepEqual(JSON.parse(steady(cohesionMonths(waves))), months);
for (const r of trend) {
  for (const q of [r.good, r.poor]) assert.ok(0 < q.lo && q.lo <= q.v && q.v <= q.hi && q.hi < 100);
  assert.ok(r.good.v + r.poor.v < 100);
}
for (const r of months) {
  for (const q of [r.good, r.poor]) assert.ok(0 < q.lo && q.lo <= q.v && q.v <= q.hi && q.hi < 100);
  assert.ok(r.net.lo <= r.net.v && r.net.v <= r.net.hi && Math.abs(r.net.v - (r.good.v - r.poor.v)) < 0.2, 'net is good less poor');
}
// the head's rules: a lean only when the net's interval clears zero, a change only when the two months' intervals part
const mk = (net, good, before = [44, 50]) => [{ date: '2025-04', g: 1, good: { lo: before[0], hi: before[1] } },
  { date: '2026-11', g: 1, net: { lo: net[0], hi: net[1] }, good: { lo: good[0], hi: good[1] } }];
const E = '2025-05-03';
assert.equal(cohesionHead(mk([2, 10], [45, 48]), E), 'More Australians rate social cohesion good than poor');
assert.equal(cohesionHead(mk([2, 10], [35, 40]), E), 'More Australians rate social cohesion good than poor, but fewer call it good than before the 2025 election');
assert.equal(cohesionHead(mk([-3, 4], [35, 40]), E), 'Australians are split on whether social cohesion is good or poor, and fewer call it good than before the 2025 election');
assert.equal(cohesionHead(mk([-12, -4], [52, 56]), E), 'More Australians rate social cohesion poor than good, but more call it good than before the 2025 election');
assert.equal(heads.sec, cohesionHead(months, E));
assert.ok(page.includes('>' + heads.sec + '</h2>'));
assert.equal(heads.index.length, domains.length);
const prefix = cohesionModel(waves.slice(0, 4));
assert.deepEqual(JSON.parse(steady(prefix[3].forecast)), trend[3].forecast, 'future waves cannot affect a forecast');
const mae = previous => trend.slice(1).reduce((sum,r,i) => {
  const f = previous ? [trend[i].g, trend[i].b] : r.forecast;
  return sum + Math.abs(f[0]-r.g) + Math.abs(f[1]-r.b);
}, 0)/(2*(trend.length-1));
console.log('Forecast MAE (points): model', mae(false).toFixed(2), 'previous wave', mae(true).toFixed(2));
for (const speed of [.04,.09,.18,.36]) {
  const rows = cohesionModel(waves,[speed]);
  console.log('Monthly logit SD', speed, 'latest two good shares', rows.slice(-2).map(r=>r.good.v));
}
