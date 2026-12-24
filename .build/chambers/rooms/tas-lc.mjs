// Tasmania's Legislative Council. Every seat, desk and table is at its place on the Parliament's own seating plan, at
// 0.28 of the size it was read. Which places share a couch and a desk, and everything's colour, are from the one
// photograph found, taken from the Bar on a visitor's blog.
import { room, straight, along, box, path, rect, circle, table, both, carpet, ledge, books, jug } from '../roomkit.mjs';
const R = room(), P = 24.4, Y = (i) => -36 + P * i;
const half = 'M0 -13q4 3 0 6q-4 -3 0 -6zM13 0q-3 4 -6 0q3 -4 6 0zM0 13q-4 -3 0 -6q4 3 0 6zM-13 0q3 -4 6 0q-3 4 -6 0z';
export default Object.assign(R, {
  id: 'tas-lc', title: 'Legislative Council', where: 'Tasmania', seats: 15, view: [-164, -168, 328, 352],
  colours: { carpet: '#a3242c', mot1: '#d9b48c', mot2: '#7a1720', timber: '#4a2212', wood2: '#8a4c22', trim: '#8a4c22', nosing: '#c9a24a', hide: '#c2202a', hide2: '#a11a24', hidearm: '#8c1620', crease: '#e8737a', inlay: '#6b3418', tabletop: '#3f6b56', wall: '#8a4f24', wall2: '#5a2d14', door: '#3a1a0c' },
  sure: 'mixed', chair: 'President', note: 'The smallest chamber: fourteen places on red buttoned couches, and the President. Positions are the official plan’s; the couches are read from a photograph.',
});
R.put('floor', rect('wall', -156, -160, 312, 336, 2), carpet('taslc', 'M-149 -153H149V169H-149Z', 40, 40, `<g transform="translate(20 20)"><circle class="motl" r="14" stroke-width="3"/><circle class="mot2" r="5"/><path class="mot1" d="${half}"/><circle class="mot1" r="2.4"/></g><path class="mot1" d="M0 0h6q-1 5 -6 6zM40 0v6q-5 -1 -6 -6zM40 40h-6q1 -5 6 -6zM0 40v-6q5 1 6 6z"/><path class="motl" d="M20 0q-3 3 0 6M20 40q3 -3 0 -6M0 20q3 3 6 0M40 20q-3 -3 -6 0"/>`, .7, .45));
for (let y = -130; y < 150; y += 38) for (const s of [-1, 1]) R.put('floor', rect('wall2', s > 0 ? 151 : -154, y, 3, 26));
for (const s of [-1, 1]) {
  const S = straight(s), groups = s < 0 ? [[0, 1], [2, 3], [4, 5], [6]] : [[0], [1, 2], [3, 4], [5, 6]];
  for (const g of groups) {
    const a = Y(g[0]) - P / 2 + .4, b = Y(g.at(-1)) + P / 2 - .4;
    R.couch(S, 88, 114, a, b, g.length, { style: 'button', row: 1 });
    R.desk(S, 72, 84, a + 2, b - 2, g.length, { mic: false, board: 3.4 });
  }
  // the long carved table behind them
  R.board(S, 118, 131, -48, 96, 'timber'); R.put('seats', path('wood2', box(S, 120, 129, -46, 94)));
  for (const y of [4, 58]) R.put('seats', rect('book', s * 124.5 - 4, y, 8, 11));
  // the brass Bar, bowed in to the way through
  const q = (x, y) => `${s * x} ${y}`; R.put('front', path('rail', `M${q(147, 104)}L${q(118, 122)}L${q(72, 144)}L${q(24, 150)}`), ...[[118, 122], [72, 144], [26, 149.8]].map(([x, y]) => circle('shade', s * x + 1, y + 1.4, 3.2) + circle('brass', s * x, y, 3.2)));
}
R.couch(along(108, -138, -90), -11, 11, -32, 32, 3, { style: 'button', count: false });
R.desk(along(-108, -128, -90), -7, 7, -28, 28, 1, { mic: false }); for (const x of [-120, -98]) R.seat('official', 'side', x, -143, 0, 17, 16);
// President under the cedar canopy
R.put('chair', rect('step', -34, -154, 68, 62, 1.5), rect('shade', -33, -159, 68, 19), rect('timber', -34, -161, 68, 19, 1), rect('wood2', -30, -159, 60, 6), circle('wood2', -28, -145, 3), circle('wood2', 28, -145, 3));
R.seat('chair', 'throne', 0, -120, 0, 24, 23, 'chair');
R.put('chair', rect('shade', -22, -102.4, 46, 15), rect('timber', -23, -104, 46, 15, 1), rect('wood2', -20, -101.6, 40, 8));
for (const x of [-26, 0, 26]) R.seat('clerk', 'high', x, -71, 0, 21, 21, 'table');
R.put('table', table([[-37, -58], [37, -58], [37, -44], [-37, -44]], [[-34, -56, 68, 8.6]], { cls: 'inlay' }));
// the table, its reading stand at the foot, side desks and chairs
R.seat('official', 'high', -50, 3, -90, 20, 20, 'table');
for (const s of [-1, 1]) for (const y of [24, 42]) R.seat('table', 'side', s * 25, y, s * 90, 17, 17, 'table');
for (const [x, y] of [[-30, -24], [30, -24], [-30, 3]]) R.put('table', rect('shade', x - 4, y - 8.4, 10, 20), rect('timber', x - 5, y - 10, 10, 20, .6), rect('wood2', x - 3.4, y - 8.4, 6.8, 16.8));
R.put('table', table([[-18, -36], [18, -36], [18, 51], [-18, 51]], [[-15, -33, 30, 81]]), rect('shade', -9, 47, 20, 25), rect('timber', -10, 46, 20, 25, 1), rect('wood2', -8, 48, 16, 14), rect('wood2', -9, 28, 18, 14, .8), books(3, -18, 9, 20, 5), rect('book', 4, 8, 9, 7), rect('book', 5, 19, 8, 6), jug(-8, -22));
R.label('President', 0, -120, 44, -146, 'start').label('Clerks', 26, -71, 52, -88, 'start').label('The Bar', 72, 144, 76, 161, 'start');
