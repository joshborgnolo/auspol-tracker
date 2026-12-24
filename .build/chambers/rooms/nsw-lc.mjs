// NSW Legislative Council. Positions follow the Parliament's own layout diagram
// (.build/map/src/nsw23-lc-plan) at 0.38 units to a pixel of a 1,414-pixel-wide copy. It shows whole benches,
// not places, so the spacing of places is an estimate. Colours and materials are from the photograph on its page.
import { room, arc, straight, along, box, path, rect, circle, table, both, blackRod, carpet, rope, books, lectern, jug, box2 } from '../roomkit.mjs';
const R = room();
export default Object.assign(R, {
  id: 'nsw-lc', title: 'Legislative Council', where: 'New South Wales', seats: 42, view: [-190, -284, 380, 588],
  colours: { carpet: '#8f1d2c', mot1: '#5f1220', mot2: '#b8434a', timber: '#4b2015', wood2: '#8a4526', nosing: '#c79a55', hide: '#7a3329', hide2: '#5e251e', hidearm: '#4a1c17', crease: '#b0705a', inlay: '#a3203a', tabletop: '#b3233f', wall: '#b88a42', wall2: '#7c2a2a', door: '#4b2015', velvet: '#b3202c' },
  sure: 'mixed', chair: 'President', note: 'The Parliament’s layout shows benches, not places, so the spacing along each bench is my estimate. The crossbench runs across the foot, with the public gallery behind it.',
});
const m1 = '<path class="mot1" d="M9 2q5 5 0 10q-5 -5 0 -10zM2 9q5 5 0 10q-3 -5 0 -10zM16 9q5 5 0 10q-4 -5 0 -10z"/><circle class="mot2" cx="9" cy="16" r="1.4"/>';
R.put('floor', rect('wall', -160, -272, 320, 566), carpet('nswlc', 'M-154 -258H154V288H-154Z', 18, 20, m1, .7, .55));
for (const y of [-190, -70, 50]) for (const s of [-1, 1]) R.put('floor', rect('wall2', s > 0 ? 154 : -160, y, 6, 62));
R.put('floor', rect('door', -176, -255, 22, 32), rect('door', -11.8, 288, 23.6, 8), rect('door', -160, 156, 6, 24));
// the galleries over the dais
R.put('floor', rect('timber', -147, -262, 294, 8));
const D = 'M-52.4 -229L-51.5 -177C-51.5 -150 -30 -138 -23.6 -138H23.6C30 -138 51 -150 51 -177L52.4 -229Z';
R.put('floor', path('wood2', D), `<path d="${D}" style="fill:url(#cp-nswlc);opacity:.5" transform="translate(0 -10) scale(.92 .94)"/>`, path('nosing', 'M-41 -181C-41 -212 -24 -227 0 -227S41 -212 41 -181Z'), path('carpet', 'M-41 -181C-41 -212 -24 -227 0 -227S41 -212 41 -181Z'));
R.put('chair', '<g style="--hide:var(--velvet);--hide2:var(--velvet)">'); R.seat('viceregal', 'throne', 0, -207, 0, 24, 24, 'chair'); R.put('chair', '</g>');
R.seat('chair', 'button', 0, -153, 0, 26, 24, 'chair');
R.put('chair', rect('shade', -22.6, -137, 48, 14), rect('timber', -23.6, -138, 47.2, 14.4, 1), rect('tabletop', -20, -135, 40, 7, .6));
// President's gallery, either side
for (const s of [-1, 1]) {
  const G = along(0, 0, -90), o = { style: 'button', count: false };
  const [a, b] = s < 0 ? [-146, -55.5] : [55.5, 146];
  R.couch(G, 211, 223, a, b, 4, o).couch(G, 195.5, 207, s < 0 ? -126.5 : 55.5, s < 0 ? -55.5 : 126.5, 3, o);
  R.seat('staff', 'side', s * 106.4, -147, 0, 20, 20);
  R.put('desks', rope([s * 54, -129], [s * 72, -128], [s * 90, -129]));
  // government on the left, opposition on the right, two long benches each
  const S = straight(s), y1 = s < 0 ? 150 : 177, n = s < 0 ? 11 : 12;
  R.couch(S, 95, 118.6, -121.6, -109.8, 1, { arms: false, style: 'button', whip: true, row: 1 });
  R.couch(S, 95, 118.6, -108, y1, n, { style: 'button', row: 1 }).couch(S, 123, 146.3, -133, y1, n + 1, { style: 'button', row: 2 });
  let m = ''; for (let i = 0; i < 4; i++) { const y = -78 + i * 62; m += rect('timber', s * 88 - 1.4, y - 1.4, 2.8, 2.8, 1) + path('mic', `M${s * 88} ${y}L${s * 94} ${y - 7}`); } R.put('desks', m);
  // crossbench and the public gallery across the foot
  const X = along(0, 0, 90), [c, d] = s < 0 ? [30.8, 146.3] : [-146.3, -30.8];
  R.couch(X, 183, 207, c, d, 5, { style: 'button', row: 'cross', side: s });
  R.couch(X, 213, 236, c, d, 5, { style: 'plain', count: false }).couch(X, 243, 267, c, d, 5, { style: 'plain', count: false });
}
// table
for (const [x, k] of [[-46.4, 'clerk'], [0, 'committees'], [46.4, 'clerk']]) R.seat(k, 'button', x, -78, 0, 23, 22, 'table');
for (const s of [-1, 1]) for (const y of [-2.6, 26]) R.seat('member', 'high', s * 46.4, y, s * 90, 23, 22, 'table', { row: 0 });
const half = [[-58, -61], [-58, -20.5], [-30.8, -20.5], [-30.8, 54], [-28, 64], [-21, 71.5], [-11, 75.6]];
R.put('table', table(both(half), [[-53, -56, 34, 31], [-16, -56, 32, 31], [19, -56, 34, 31], [-26.4, -16, 25, 66], [1.4, -16, 25, 66]]),
  rect('timber', -34, -56, 68, 9, 1), books(-10, -30, 9, 34, 11), books(1, -30, 9, 34, 11), lectern(-17, 14, 15, 17), lectern(17, 14, 15, 17), jug(0, 30), box2(-19, 38, 11, 8), box2(19, 38, 11, 8), blackRod(0, 54, 37));
R.seat('usher', 'button', 0, 93, 180, 23, 22, 'table');
R.label('President', 0, -153, 74, -180, 'start').label('Vice-regal chair', 0, -207, -62, -246, 'end').label('Clerks', 46.4, -78, 74, -98, 'start').label('Black Rod', 14, 54, 44, 74, 'start').label('Usher', 0, 93, 34, 112, 'start').label('Crossbench', 90, 196, 90, 166);
