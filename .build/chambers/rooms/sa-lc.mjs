// South Australia's Legislative Council. The numbered places are those of the Parliament's own chamber map
// (.build/map/src/sa-chambers/lc-2026-10-26.json.gz); the widths, desks, columns, table and colours are from the
// photograph on its site, looking from the foot of the room.
import { room, arc, straight, about, path, rect, circle, table, carpet, blackRod, box2, books, glass } from '../roomkit.mjs';
const R = room();
export default Object.assign(R, {
  id: 'sa-lc', title: 'Legislative Council', where: 'South Australia', seats: 22, view: [-206, -306, 412, 448],
  colours: { carpet: '#c21a2f', mot1: '#5a0f1e', mot2: '#8f1426', timber: '#4b2b17', wood2: '#7c4e2a', trim: '#c79a4c', nosing: '#c79a4c', hide: '#d21f2f', hide2: '#b01626', hidearm: '#8a101d', crease: '#ef6a6a', inlay: '#c8283a', tabletop: '#cb2438', wall: '#5b3a22', wall2: '#e9e2c8', door: '#2e1a10', plinth: '#4b2b17' },
  sure: 'mixed', chair: 'President', note: 'Places from the Parliament’s chamber map; the distances between rows are read off a photograph. Like the Assembly, a wide table at the head and an open floor.',
});
R.put('floor', rect('wall', -198, -296, 396, 430), carpet('salc', 'M-190 -286H190V126H-190Z', 16, 16, '<path class="motl" d="M0 0L16 16M16 0L0 16"/><path class="mot1" d="M8 1q3 2 0 4q-3 -2 0 -4zM5.4 3h5.2v1.4h-5.2zM0 8.6q2 1.6 0 3.4zM16 8.6q-2 1.6 0 3.4z"/>', .9, .42));
for (const s of [-1, 1]) {
  const S = straight(s), A = about(arc(s), s * 78, -14), D = { trim: true, board: 2.6 }, B = { style: 'rib' };
  for (const [a, b, n] of [[-155, -130, 1], [-119, -48, 3]]) R.desk(S, 52, 65, a, b, n, D).couch(S, 74, 98, a, b, n, { ...B, row: 1 }).desk(S, 98.5, 111.5, a, b, n, D);
  for (const [a, b] of [[-203, -132], [-119, -48]]) R.couch(S, 121, 145, a, b, 3, { ...B, row: 2 });
  R.desk(S, 98.5, 111.5, -200, -166, 1, D);
  R.desk(A, 19, 32, 2, 112, 2, D).couch(A, 43, 67, 0, 108, 3, { ...B, row: 3 }).board(A, 67.4, 71, 0, 108, 'timber', 'seats');
  // the last place each side, at its own desk behind the curve
  R.desk(straight(1), s > 0 ? 52 : -96, s > 0 ? 96 : -52, 63, 76, 1, { board: 0, trim: false }); R.seat('member', 'side', s * 74, 90, 180, 21, 20, 'seats', { side: s, row: 4 });
  // columns, with the public's chairs behind them
  for (const y of [-217, -125.5, -36, 62]) R.put('desks', rect('shade', s > 0 ? 147 : -171, y - 11, 25, 25), rect('plinth', s > 0 ? 147 : -171, y - 12, 24, 24, 1), circle('column', s * 159, y, 9.6), circle('column', s * 159, y, 7.6));
  for (const x of [38, 98]) R.put('desks', rect('plinth', s * x - 11, -291, 22, 22, 1), circle('column', s * x, -280, 9), circle('column', s * x, -280, 7));
  for (let y = -196; y < 40; y += 17) R.seat('public', 'side', s * 181, y, s * 90, 14, 14);
  R.put('floor', rect('door', s * 68 - 14, -296, 28, 12)); R.board(S, 118, 123, -238, -208); 
}
R.desk(straight(1), -44, -8, 74, 88, 1, { board: 0 });
R.put('chair', rect('wood2', -46, -286, 92, 42, 1), rect('carpet', -42, -286, 84, 38), rect('timber', -34, -293, 68, 9, 1));
R.seat('chair', 'throne', 0, -270, 0, 23, 22, 'chair'); for (const s of [-1, 1]) R.seat('attendant', 'side', s * 26, -271, 0, 18, 18, 'chair');
R.put('chair', rect('shade', -25, -253, 52, 15), rect('timber', -26, -255, 52, 15, 1), rect('tabletop', -22, -252, 44, 8, .6), rect('timber', -48, -243, 96, 4));
for (const [x, k] of [[-28, 'clerk'], [0, 'committees'], [28, 'clerk']]) R.seat(k, 'button', x, -222, 0, 22, 21, 'table');
R.put('table', table([[-50, -209], [50, -209], [50, -177], [-50, -177]], [[-45, -204, 29, 18], [-14, -204, 28, 18], [16, -204, 29, 18]]), rect('wood2', -50, -181, 100, 4), books(-24, -201, 8, 11, 4), books(16, -201, 8, 11, 4), box2(0, -199, 14, 8), glass(-36, -196), glass(-31, -196), blackRod(0, -174, 40));
R.label('President', 0, -270, 60, -294, 'start').label('Clerks', 28, -222, 62, -240, 'start').label('Black Rod', 14, -174, 0, -142);
