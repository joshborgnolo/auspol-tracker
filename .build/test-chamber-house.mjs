// The top-down drawing of the House: its seats are the official plan's, and nothing overlaps.
import assert from 'node:assert/strict';
import { G, places, seatMembers, svg, members } from './chambers/house.mjs';
const n = (f) => places.filter(f).length;
for (const side of [-1, 1]) {
  assert.equal(n((p) => p.kind === 'front' && p.side === side), side < 0 ? 16 : 15);
  assert.equal(n((p) => p.kind === 'block' && p.side === side), 32);
  [5, 6, 8, 8, 12].forEach((k, i) => assert.equal(n((p) => ['curve', 'serjeant'].includes(p.kind) && p.side === side && p.row === i + 1), k, `row ${i + 1}`));
  assert.equal(n((p) => p.kind === 'table' && p.side === side), 2);
}
for (const [k, c] of [['serjeant', 1], ['speaker', 1], ['clerk', 2], ['hansard', 2]]) assert.equal(n((p) => p.kind === k), c, k);
const m = seatMembers();
assert.equal(m.length, 150);
assert.equal(new Set(m.map((x) => x.place)).size, 150, 'two members share a place');
assert.ok(Math.max(...m.map((x) => x.miss)) < 26, 'a member sits far from their printed name');
for (const x of m) {
  if (x.side === 'speaker') assert.equal(x.place.kind, 'speaker');
  if (x.side === 'opposition') assert.equal(x.place.side, 1, x.member);
}
const pm = m.filter((x) => x.place.kind === 'table').map((x) => x.member).sort();
assert.deepEqual(pm, ['Angus Taylor', 'Anthony Albanese']);
// people are at least a shoulder apart
const at = members();
for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(at[i].x - at[j].x, at[i].y - at[j].y) > 15.5, `${at[i].name} and ${at[j].name} overlap`);
// aisles stay open, and the drawing holds no broken numbers
for (const secs of G.deskT) for (let i = 1; i < secs.length; i++) assert.ok(secs[i][0] > secs[i - 1][1] + 3);
assert.ok(!/NaN|undefined|Infinity/.test(svg()));
console.log('ok: House chamber, 150 members in 150 places');
