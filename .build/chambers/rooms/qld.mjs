// Queensland's Legislative Assembly. The Parliament's own seating plan could not be opened (its site was down for
// maintenance), so the rows, their angles and the count of places are read off the composition diagram on
// Wikipedia's page for the Assembly, at 0.51 units to a pixel of the copy read. The seats, desks and colours are
// from a 2008 photograph there. The table, dais and walls are estimates.
import { room, arc, straight, path, rect, circle, table, both, mace, carpet, books, box2, jug, pt } from '../roomkit.mjs';
const R = room();
export default Object.assign(R, {
  id: 'qld', title: 'Legislative Assembly', where: 'Queensland', seats: 93, view: [-250, -262, 500, 572],
  colours: { carpet: '#3f7a3c', mot1: '#234f2a', mot2: '#79a552', timber: '#a25d1f', wood2: '#cf8a3c', trim: '#c98236', nosing: '#d9b169', hide: '#46573a', hide2: '#35442c', hidearm: '#2a3722', crease: '#8fa077', inlay: '#5b6b45', tabletop: '#c58a45', wall: '#e9dfae', wall2: '#cdbb74', door: '#8a4a1c' },
  sure: 'weaker', chair: 'Speaker', note: 'The Parliament’s site is down for maintenance, so the rows come from a diagram on Wikipedia and the detail from one photograph. The table and dais are estimates.',
});
R.put('floor', rect('wall', -244, -254, 488, 556), carpet('qld', 'M-236 -246H236V294H-236Z', 20, 20, '<path class="mot1" d="M2 5q4 -6 8 -1q5 -3 6 2q-3 5 -7 3q-5 3 -7 -4zM11 14q3 -4 7 0q1 4 -4 4q-4 0 -3 -4z"/><path class="mot2" d="M1 15q3 -3 5 0q1 3 -3 3zM14 2q2 -1 3 1q-2 2 -3 -1z"/>', .8, .6));
for (const x of [-190, -120, 120, 190]) R.put('floor', rect('wall2', x - 18, 294, 36, 8)); R.put('floor', rect('door', -17, 294, 34, 8));
const D = { trim: true, board: 3 }, st = (px) => (px - 435) * .51, B = { style: 'button', divide: false };
const rows = [
  { r: 108, straight: true, arcs: [[-6, 30, 3], [42, 78, 3]] }, { r: 150, straight: true, arcs: [[-4.4, 30.8, 4], [38.6, 81.8, 5]] },
  { r: 193, arcs: [[24.8, 53.8, 4], [60.6, 82.6, 3]] }, { r: 237, arcs: [[35.4, 56, 3], [62.7, 83.4, 3]] }, { r: 279, arcs: [[39.8, 58.8, 3], [64.8, 83.6, 3]] }];
let n = '';
for (const s of [-1, 1]) {
  const S = straight(s), A = arc(s);
  rows.forEach(({ r, straight: str, arcs }, k) => {
    if (str) for (const [a, b] of [[125, 257], [270, 401]]) R.couch(S, r - 13, r + 12, st(a), st(b), 3, { ...B, row: k + 1 }).desk(S, r - (k ? 29 : 34), r - (k ? 16 : 21), st(a), st(b), 3, D);
    for (const [a, b, c] of arcs) R.couch(A, r - 13, r + 12, a, b, c, { ...B, row: k + 1 }).desk(A, r - (k ? 29.6 : 34), r - (k ? 16 : 21), a, b, c, D);
    if (k > 1) n += `M${pt(A.p(r - 33, 22))}A${r - 33} ${r - 33} 0 0 ${s > 0 ? 1 : 0} ${pt(A.p(r - 33, 90))}`;
  });
}
R.put('floor', path('nosing', n));
// table and clerks
for (const x of [-20, 20]) R.seat('clerk', 'button', x, -166, 0, 23, 22, 'table');
R.put('table', table(both([[-38, -150], [-38, -40], [-34, -36]]), [[-33, -145, 66, 103]]), rect('timber', -30, -147, 60, 9, 1), books(-10, -130, 9, 46, 14), books(1, -130, 9, 46, 14), box2(-22, -104, 13, 9), box2(22, -104, 13, 9), jug(-23, -72), jug(23, -72),
  rect('wood2', -14, -58, 5, 10, 1), rect('wood2', 9, -58, 5, 10, 1), mace(0, -53, 46));
// Speaker
R.put('chair', rect('step', -40, -246, 80, 62, 2), rect('carpet', -36, -246, 72, 58)); R.seat('chair', 'throne', 0, -222, 0, 24, 23, 'chair');
R.put('chair', rect('timber', -34, -252, 68, 9, 1), rect('shade', -25, -203, 52, 17), rect('timber', -26, -205, 52, 17, 1), rect('tabletop', -22, -202, 44, 9, .6), rect('wood2', -26, -191, 52, 3));
R.label('Speaker', 0, -222, 70, -236, 'start').label('Clerks', 20, -166, 70, -184, 'start').label('Mace', -16, -53, -36, -12);
