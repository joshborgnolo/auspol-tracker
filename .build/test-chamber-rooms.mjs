// The fourteen chambers other than the House of Representatives: enough places for the members, none on top of
// another, everything inside the picture, and every colour and class the drawings name defined.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { render } from './chambers/roomkit.mjs';
const dir = new URL('./chambers/rooms/', import.meta.url), css = readFileSync(new URL('./chambers/rooms.css', import.meta.url), 'utf8');
// Members in each, by the law or the official plan as at December 2026; true where the source marks every place.
const SEATS = { senate: 76, 'nsw-la': 93, 'nsw-lc': 42, 'vic-la': 88, 'vic-lc': 40, qld: [93, true], 'sa-ha': 47, 'sa-lc': 22, 'wa-la': 59, 'wa-lc': 37, 'tas-ha': [35, true], 'tas-lc': [15, true], nt: 25, act: 25 };
const ids = readdirSync(dir).map((f) => f.replace('.mjs', '')).sort();
assert.deepEqual(ids, Object.keys(SEATS).sort());
for (const id of ids) {
  const r = (await import(new URL(`${id}.mjs`, dir))).default, [n, exact] = [SEATS[id]].flat();
  assert.equal(r.seats, n, `${id}: members`);
  const m = r.places.filter((p) => p.kind === 'member'), chair = r.places.filter((p) => p.kind === 'chair');
  assert.equal(chair.length, 1, `${id}: one presiding officer's chair`);
  assert.ok(m.length + 1 >= n, `${id}: ${m.length} places and the chair for ${n}`);
  if (exact) assert.equal(m.length + 1, n, `${id}: the plan's own places`);
  const [x, y, w, h] = r.view, all = r.places;
  for (const p of all) assert.ok(p.x > x && p.x < x + w && p.y > y && p.y < y + h, `${id}: a ${p.kind} outside the picture`);
  for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) { const d = Math.hypot(all[i].x - all[j].x, all[i].y - all[j].y); assert.ok(d > 14, `${id}: a ${all[i].kind} and a ${all[j].kind} ${d.toFixed(1)} apart`); }
  assert.ok(chair[0].y < Math.min(...m.map((p) => p.y)) + 90 && Math.abs(chair[0].x) < 1, `${id}: the chair at the head`);
  const svg = render(r, { labels: true });
  assert.ok(!/NaN|undefined/.test(svg), `${id}: a broken number`);
  for (const c of new Set([...svg.matchAll(/class="([^"]+)"/g)].flatMap((k) => k[1].split(' ')))) assert.ok(['rm', 'lab'].includes(c) || css.includes(`.${c}{`) || css.includes(`.${c} `), `${id}: no style for ${c}`);
}
console.log('ok: fourteen chambers, seats, spacing and styles');
