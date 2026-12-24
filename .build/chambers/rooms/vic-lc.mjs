// Victoria's Legislative Council. Seats, tables, levels, columns, the Governor's canopy and the gallery benches
// are at the positions in the Parliament's own interactive plan (.build/map/src/vic22-lc-plan), at 0.37 of its size.
// Which seats share a velvet bench, the small desks and the colours come from the photograph on its page.
import { room, arc, straight, about, box, path, rect, circle, table, both, carpet, books, rack, ledge, pt, jug, lectern } from '../roomkit.mjs';
const R = room(), K = .37, X = (x) => (x - 580) * K, Y = (y) => (y - 1066) * K;
export default Object.assign(R, {
  id: 'vic-lc', title: 'Legislative Council', where: 'Victoria', seats: 40, view: [-196, -374, 392, 664],
  colours: { carpet: '#94203a', carpet2: '#a52c46', mot1: '#6c1128', mot2: '#c25a6a', timber: '#4a1c12', wood2: '#7c3b20', nosing: '#c9a066', hide: '#c01f35', hide2: '#9c1529', hidearm: '#74101f', crease: '#e06a72', inlay: '#8a2b34', tabletop: '#96303a', wall: '#efe4c8', wall2: '#c7a35a', door: '#4a1c12', plinth: '#a8b48e' },
  sure: 'measured', chair: 'President', note: 'Positions are those in the Parliament’s interactive plan. The front row has a desk to each member; the second row sits between the columns.',
});
R.put('floor', rect('wall', X(92), Y(92), 976 * K, 1726 * K), rect('door', X(520), Y(1806), 120 * K, 12 * K));
R.put('floor', carpet('viclc', `M${X(104)} ${Y(104)}h${952 * K}v${1702 * K}h${-952 * K}Z`, 16, 16, '<path class="mot1" d="M3 4q4 -5 8 0q-1 5 -4 4q-4 1 -4 -4z"/><path class="mot2" d="M11 11q2 -2 3 1q-2 2 -3 -1zM2 12q1 -2 3 0q-1 2 -3 0z"/>', .7, .55));
// the two steps up from the floor: the front row's level, and the second row's behind it
const lv1 = `M${X(239)} ${Y(200)}V${Y(955)}H${X(355)}V${Y(427)}H${X(505)}V${Y(447)}H${X(655)}V${Y(427)}H${X(805)}V${Y(955)}H${X(921)}V${Y(200)}`;
const ring = (r, t0, t1, s) => { const A = arc(s); return `M${pt(A.p(r, t0))}A${r} ${r} 0 0 ${s > 0 ? 1 : 0} ${pt(A.p(r, t1))}`; };
R.put('floor', path('nosing', lv1 + [-1, 1].map((s) => ring(82, 0, 74, s) + ring(126, 0, 78, s)).join('') + `M${X(513)} ${Y(1392)}V${Y(1806)}M${X(647)} ${Y(1392)}V${Y(1806)}`));
// columns
const col = (x, y) => R.put('desks', rect('shade', X(x) + 1, Y(y) + 2, 96 * K, 96 * K), rect('plinth', X(x), Y(y), 96 * K, 96 * K, 1), circle('column', X(x + 48), Y(y + 48), 38 * K), circle('column', X(x + 48), Y(y + 48), 30 * K));
for (const y of [435, 753, 1071, 1389]) { col(104, y); col(960, y); } for (const y of [104, 1710]) { col(278, y); col(786, y); }
for (const [x, y, a, b] of [[104, 104, 1, 1], [1056, 104, -1, 1], [104, 1806, 1, -1], [1056, 1806, -1, -1]]) { const p = (u, v) => `${X(x + a * u)} ${Y(y + b * v)}`, L = (m, e, i) => `M${p(m, m)}L${p(e, m)}L${p(e, i)}L${p(i, i)}L${p(i, e)}L${p(m, e)}Z`; R.put('desks', path('plinth', L(0, 146, 96)), path('column', L(13, 133, 83))); }
for (const side of [-1, 1]) {
  const S = straight(side), A = arc(side);
  // front row: a velvet bench in two lengths, a small desk to each member, a ledge along its back
  const seatY = [355, 445, 535, 625, 715, 805, 895].map(Y);
  R.couch(S, 93, 117, Y(309), Y(673), 4, { row: 1 }).couch(S, 93, 117, Y(677), Y(942), 3, { row: 1 });
  R.board(S, 118.5, 124.5, Y(305), Y(946), 'timber', 'desks'); R.put('desks', path('wood2', box(S, 120.4, 122.6, Y(305), Y(946))));
  for (const y of seatY) R.desk(S, 70, 83, y - 12.5, y + 12.5, 1, { board: 2.4 });
  // second row, between the columns
  for (const [a, b, n] of [[291, 433, 2], [541, 750, 3], [859, 1068, 3]]) {
    R.couch(S, 147, 170, Y(a), Y(b), n, { row: 2, kind: side < 0 && n === 2 ? 'adviser' : 'member' });
    R.board(S, 170.5, 173.5, Y(a), Y(b));
    for (let i = 0; i < n; i++) { const y = Y(a + (b - a) * (i + .5) / n); R.put('desks', lectern(side * 133.5, y, 11, 16)); }
  }
  // the curved rows at the foot
  R.couch(A, 53, 73, -9, 74, 3, { row: 3 }); R.board(A, 73.6, 80, -9, 74, 'timber', 'desks'); R.put('desks', path('wood2', box(A, 75.6, 78, -9, 74)));
  for (const t of [4.8, 32.5, 60]) { const [x, y] = A.p(41, t); R.put('desks', `<g transform="rotate(${A.angle(t)} ${x} ${y})">${lectern(x, y, 11, 13)}</g>`); }
  R.couch(A, 91, 115, 2, 74.5, 4, { row: 4 }); R.board(A, 116, 121, 2, 76, 'timber', 'desks'); R.put('desks', path('wood2', box(A, 117.6, 119.6, 2, 76)));
  for (const t of [2, 26, 51, 76]) { const [x, y] = A.p(118.5, t); R.put('desks', circle('timber', x, y, 3.6), circle('wood2', x, y, 2)); }
  // the seat on its own behind them, with a table
  const [x, y] = A.p(144.6, 26.6); R.seat('member', 'swivel', x, y, A.angle(26.6) + 90, 20, 20, 'seats', { side, row: 5 }); const [u, v] = A.p(130.5, 26.6); R.put('desks', `<g transform="rotate(${A.angle(26.6)} ${u} ${v})">${rect('timber', u - 5, v - 11, 10, 22, .6)}${rect('inlay', u - 3.6, v - 9.4, 7.2, 18.8)}</g>`);
  // public gallery: two bowed benches on the same centre, cut square at the side
  R.couch(A, 172, 198, 48.5, 81.5, 5, { count: false }).couch(A, 214, 240, 57.5, 83.6, 5, { count: false });
}
// the canopy over the Governor's chair
const G = `M${X(513)} ${Y(140)}H${X(647)}V${Y(203)}H${X(620)}V${Y(168)}H${X(608)}V${Y(154)}H${X(552)}V${Y(168)}H${X(540)}V${Y(203)}H${X(513)}Z`;
R.put('floor', rect('carpet2', X(497), Y(140), 166 * K, 300 * K));
R.seat('viceregal', 'throne', 0, Y(195), 0, 21, 20, 'chair');
R.put('chair', `<path class="shade" d="${G}" transform="translate(1 2)"/>`, path('canopy', G));
for (const s of [-1, 1]) R.put('chair', `<path class="canopyarc" d="M${X(580 + s * 67)} ${Y(168)}H${X(580 + s * 90)}C${X(580 + s * 122)} ${Y(172)} ${X(580 + s * 128)} ${Y(205)} ${X(580 + s * 113)} ${Y(228)}"/>`, rect('canopy', X(580 + s * 109) - 8, Y(227), 16, 21 * K), circle('column', X(580 + s * 118), Y(237), 3), circle('column', X(580 + s * 100), Y(237), 3));
// President, clerks, table
R.seat('chair', 'high', 0, Y(342.5), 0, 23, 22, 'chair');
R.put('chair', rect('shade', X(510) + 1, Y(379) + 2, 140 * K, 64 * K), rect('timber', X(510), Y(379), 140 * K, 64 * K, 1), rect('tabletop', X(518), Y(386), 124 * K, 36 * K, .8), rect('wood2', X(510), Y(428), 140 * K, 5));
for (const x of [542.2, 618]) R.seat('clerk', 'high', X(x), Y(498), 0, 21, 20, 'table');
for (const s of [-1, 1]) R.seat('table', 'swivel', s * 34, Y(688.5), s * 90, 20, 20, 'table');
R.put('table', table(both([[X(490), Y(535)], [X(490), Y(635)], [X(525), Y(637)], [X(525), Y(959)]]), [[X(498), Y(552), 164 * K, 70 * K], [X(533), Y(650), 94 * K, 296 * K]]),
  rect('timber', X(502), Y(538), 156 * K, 6, 1), books(-11, Y(655), 10, 62, 20), books(1, Y(655), 10, 62, 20), jug(-20, Y(585)), jug(20, Y(585)), rect('book', -13, Y(850), 9, 12), rect('book', 3, Y(870), 9, 12), rect('screenpc', -16, Y(562), 12, 2.4, .5));
R.label('Governor’s chair', 0, Y(195), 78, -352, 'start').label('President', 0, Y(342.5), 66, -276, 'start').label('Clerks', X(618), Y(498), 52, -222, 'start').label('Public gallery', 80, Y(1590), 80, 246);
