// South Australia's House of Assembly. Which seats stand together, their spacing and the two curves are from the
// Parliament's own chamber map (.build/map/src/sa-hoa-2024-12-28, 0.43 units to a pixel); the map squeezes the
// aisle, so the width of the floor, the desks between the rows, the columns and the colours are from its photograph.
import { room, arc, straight, about, box, path, rect, circle, table, mace, carpet, glass, box2, books, pt } from '../roomkit.mjs';
const R = room(), cx = 80;
export default Object.assign(R, {
  id: 'sa-ha', title: 'House of Assembly', where: 'South Australia', seats: 47, view: [-232, -368, 464, 518],
  colours: { carpet: '#4f9150', mot1: '#2f6f3c', mot2: '#8fc07c', timber: '#3d1c12', wood2: '#7a3a20', trim: '#a9632f', nosing: '#b3202c', hide: '#1f5a49', hide2: '#17473a', hidearm: '#3d1c12', crease: '#4f8d79', inlay: '#2f8a5a', tabletop: '#2f8a5a', wall: '#e9d9b0', wall2: '#cf9e62', door: '#3d1c12', plinth: '#e2cb98' },
  sure: 'mixed', chair: 'Speaker', note: 'Benches and curves from the Parliament’s chamber map; the floor’s width is from a photograph, because the map narrows it. The table is short and wide, with the floor open below it.',
});
R.put('floor', rect('wall', -222, -358, 444, 500));
R.put('floor', carpet('saha', 'M-212 -346H212V134H-212Z', 24, 24, '<path class="motl" d="M7 0h10l7 7v10l-7 7h-10l-7 -7v-10z"/><path class="motl" d="M9 4h6l5 5v6l-5 5h-6l-5 -5v-6z"/><circle class="mot2" cx="12" cy="12" r="2.4"/><circle class="mot1" cx="12" cy="12" r="1"/><path class="mot2" d="M0 0l2.4 0l-2.4 2.4zM24 0v2.4l-2.4 -2.4zM0 24v-2.4l2.4 2.4zM24 24h-2.4l2.4 -2.4z"/>', .92, .7));
for (const s of [-1, 1]) {
  const S = straight(s), A = about(arc(s), s * cx, 0), D = { trim: true, board: 2.6 };
  // the red lines before the front desks
  R.put('floor', path('nosing', `M${s * 53} -212V-26M${s * 53} 6V48M${s * 53} 62V104`));
  const front = s < 0 ? [[-216.7, -19.3, 9]] : [[-216.7, -129, 4], [-107, -19.3, 4]];
  for (const [a, b, n] of front) R.couch(S, 78, 102, a, b, n, { style: 'rib', row: 1 }).desk(S, 58, 70.5, a, b, n, D).desk(S, 102.5, 115, a, b, n, D);
  for (const [a, b] of [[-216.7, -129], [-107, -19.3]]) R.couch(S, 122, 146, a, b, 3, { style: 'rib', row: 2 }).desk(S, 146.5, 159, a, b, 3, D).couch(S, 166, 190, a, b, 3, { style: 'rib', row: 3 });
  R.desk(A, 18, 31, 4, 104, 4, D).couch(A, 42, 66, -4, 101, 4, { style: 'rib', row: 2 }).desk(A, 66.5, 79, -2, 45, 3, D).desk(A, 66.5, 79, 51, 99, 3, D);
  R.couch(A, 88, 112, 2, 45, 3, { style: 'rib', row: 3 }).couch(A, 88, 112, 51, 97, 3, { style: 'rib', row: 3 });
  // the side columns on their bases
  for (const y of [-10, -118, -232, -322]) R.put('desks', rect('shade', s > 0 ? 193 : -217, y - 12, 25, 26), rect('plinth', s > 0 ? 193 : -217, y - 13, 24, 26, 1), circle('column', s * 205, y, 9.4), circle('column', s * 205, y, 7.4));
  for (const x of [46, 122]) R.put('desks', rect('shade', s * x - 12, -357, 26, 24), rect('plinth', s * x - 13, -358, 26, 23, 1), circle('column', s * x, -346.5, 9), circle('column', s * x, -346.5, 7));
  R.put('floor', rect('door', s * 84 - 17, -358, 34, 13)); R.put('seats', rect('timber', s * 170 - 22, -350, 44, 12, 1), rect('inlay', s * 170 - 19, -347.6, 38, 7));
  R.seat('attendant', 'side', s * 128, -300, s * 40, 20, 20).seat('attendant', 'side', s * 154, -300, s * 40, 20, 20);
}
// Speaker under the timber canopy, clerks and Chairman of Committees, table
R.put('chair', rect('step', -34, -346, 68, 46, 2), rect('carpet', -30, -346, 60, 43)); R.seat('chair', 'throne', 0, -326, 0, 23, 22, 'chair');
R.put('chair', rect('shade', -31, -357, 64, 11), rect('timber', -32, -358, 64, 12, 1), rect('wood2', -28, -356, 56, 4), rect('shade', -25, -307, 52, 15), rect('timber', -26, -309, 52, 15, 1), rect('tabletop', -22, -306.4, 44, 7.6, .6));
for (const [x, k] of [[-30, 'clerk'], [0, 'committees'], [30, 'clerk']]) R.seat(k, 'high', x, -270, 0, 22, 21, 'table');
R.put('table', table([[-49, -257], [49, -257], [49, -223], [-49, -223]], [[-44, -252, 28, 19], [-14, -252, 28, 19], [16, -252, 28, 19]]), rect('wood2', -49, -227, 98, 4), books(-41, -250, 9, 13, 5), books(32, -250, 9, 13, 5), glass(-4, -248), glass(0, -248), glass(4, -248), rect('brass', -14, -233.6, 3, 4.6, .6), rect('brass', 11, -233.6, 3, 4.6, .6), mace(0, -231, 46));
R.put('floor', rect('timber', -10, -186, 20, 9, 1));
R.label('Speaker', 0, -326, 84, -330, 'start').label('Clerks', 30, -270, 84, -284, 'start').label('Mace', -16, -231, -60, -198, 'end');
