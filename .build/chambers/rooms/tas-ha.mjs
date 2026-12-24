// Tasmania's House of Assembly. The seats, their rows and the pairs are the Parliament's own seating plan (drawn there
// with the Speaker at the foot); the plan is a diagram, so the curves, desk widths, table and dais are set from the
// photograph beside it, taken from the gallery opposite the Speaker.
import { room, arc, straight, box, path, rect, circle, table, mace, along, books } from '../roomkit.mjs';
const R = room();
export default Object.assign(R, {
  id: 'tas-ha', title: 'House of Assembly', where: 'Tasmania', seats: 35, view: [-184, -252, 368, 432],
  colours: { carpet: '#1f4a2c', timber: '#3a1f14', wood2: '#6b4024', trim: '#c98a2c', nosing: '#c8b97a', hide: '#2c4038', hide2: '#22332d', hidearm: '#15201c', crease: '#54685f', inlay: '#d99c3c', tabletop: '#8a4f2a', wall: '#4a2718', wall2: '#e9e6da', door: '#2a140c', mace: '#cfd3d6' },
  sure: 'mixed', chair: 'Speaker', note: 'Thirty-four single chairs and the Speaker’s, as the official plan has them. The curves and the table are judged from a photograph.',
});
R.put('floor', rect('wall', -176, -244, 352, 416, 2), rect('carpet', -168, -236, 336, 400));
for (let y = -200; y < 140; y += 62) for (const s of [-1, 1]) R.put('floor', rect('wall2', s > 0 ? 171 : -174, y, 3, 36));
// the monogram in the aisle
R.put('floor', '<g transform="translate(0 96)"><circle r="12.5" class="gild"/><path class="gild" d="M-8 5Q-2 5 -1 -6Q0 -9 1 -6Q2 5 8 5M-7 -5Q-4 4 0 4Q4 4 7 -5M-4 1H4"/></g>');
const o = { type: 'high', w: 21, d: 22 };
for (const s of [-1, 1]) {
  const S = straight(s), A = arc(s);
  for (const [a, b] of [[-150, -102], [-80, -32]]) {
    const ys = [a + 12, b - 12];
    R.desk(S, 60, 74, a, b, 2, { trim: true }).chairs(S, 88, ys, { ...o, row: 1 });
    R.desk(S, 110, 124, a, b, 2, { trim: true }).chairs(S, 138, ys, { ...o, row: 2 });
  }
  R.desk(A, 60, 74, 0, 71, 3, { trim: true }).chairs(A, 88, [13, 38, 63], { ...o, row: 1 });
  R.desk(A, 110, 124, 0, 80, 6, { trim: true }).chairs(A, 138, [6, 17.5, 33.5, 45, 62, 74], { ...o, row: 2 });
  // low padded screens behind each pair of the back row
  for (const [a, b] of [[1, 23], [28, 51], [56, 80]]) { R.board(A, 152, 158, a, b, 'timber'); R.put('seats', path('hide', box(A, 153.2, 156.4, a, b))); }
  R.put('floor', path('nosing', `M${s * 22} 108V158`));
  // the officials' desk and green bench either side of the dais
  const C = along(s * 110, -222, -90); R.couch(C, -8, 10, -46, 46, 4, { count: false }); R.desk(along(s * 96, -196, -90), -5, 5, -30, 30, 1, { trim: true, mic: false, board: 2 });
  R.put('chair', rect('step', s > 0 ? 22 : -50, -232, 28, 48), rect('carpet', s > 0 ? 24 : -48, -230, 24, 45), path('nosing', [-222, -212, -202, -192].map((y) => `M${s * 24} ${y}H${s * 48}`).join('')));
}
for (const [x, c] of [[-46, '#26418a'], [-38, '#26418a'], [38, '#26418a'], [46, '#c0392b']]) R.put('chair', `<circle cx="${x}" cy="-230" r="3.4" style="fill:${c}"/>`, circle('brass', x, -230, 1));
R.put('chair', rect('timber', -26, -246, 52, 16, 1), rect('wood2', -22, -244, 44, 4));
R.seat('chair', 'throne', 0, -212, 0, 25, 24, 'chair');
R.put('chair', rect('shade', -24, -191, 50, 13), rect('timber', -25, -193, 50, 13, 1), rect('wood2', -22, -190.6, 44, 6));
for (const x of [-25, 0, 25]) R.seat('clerk', 'high', x, -161, 0, 22, 21, 'table');
R.put('table', table([[-41, -148], [41, -148], [51, -138], [43, -131], [38, -128], [-38, -128], [-43, -131], [-51, -138]], [[-37, -146, 74, 15]], { cls: 'inlay' }), rect('silver', -20, -140, 3, 6, .5), rect('silver', 14, -140, 3, 6, .5), mace(0, -137, 48));
for (const s of [-1, 1]) for (const y of [-108, -87, -66]) R.seat('table', 'high', s * 31, y, s * 90, 20, 20, 'table');
R.put('table', '<path class="shade" d="M-22 -126H22V-64A22 22 0 0 1 -22 -64Z" transform="translate(1.2 1.8)"/><path class="timber" d="M-22 -126H22V-64A22 22 0 0 1 -22 -64Z"/><path class="tabletop" d="M-19 -124H19V-64A19 19 0 0 1 -19 -64Z"/>', ...[[-16, -108], [6, -108], [-16, -86], [6, -86]].map(([x, y]) => rect('book', x, y, 10, 12)), rect('inlay', -7, -68, 14, 12, .8));
R.label('Speaker', 0, -212, 66, -228, 'start').label('Clerks', 25, -161, 62, -178, 'start').label('Silver mace', -22, -137, -62, -166, 'end');
