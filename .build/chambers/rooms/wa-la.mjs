// Western Australia's Legislative Assembly. The rows are quarter-circles about two centres, one each side:
// the composition diagram on Wikipedia's page for the Assembly fits that to within a unit or two, at 0.56 units to a
// pixel of the copy read. Which seats share a bench, the gangways, desks, table and swans are from two photographs
// there, both looking down from the gallery (2012). The Parliament's own plan could not be opened from here.
import { room, arc, straight, about, along, box, path, rect, circle, table, both, mace, swan, box2, ledge, books, jug } from '../roomkit.mjs';
const R = room(), cx = 36, cy = 22;
export default Object.assign(R, {
  id: 'wa-la', title: 'Legislative Assembly', where: 'Western Australia', seats: 59, view: [-216, -290, 432, 540],
  colours: { carpet: '#2d5c88', carpet2: '#8fb0b4', border: '#d8c14a', border2: '#a8304a', timber: '#5a2412', wood2: '#b2662a', ledgein: '#c07a35', trim: '#b2662a', nosing: '#e3cf3e', hide: '#5f8285', hide2: '#4a6c70', hidearm: '#3f5c60', crease: '#90b0b0', inlay: '#6f8c8a', tabletop: '#6f8c8a', wall: '#8a4a22', wall2: '#5f8f7a', door: '#4a2010' },
  sure: 'mixed', chair: 'Speaker', note: 'Blue, where every other state’s lower house is green. Two-seat pews with a console between, read off two photographs taken from the gallery; four black swans are woven into the carpet.',
});
R.put('floor', path('wall', 'M-206 -250A28 28 0 0 1 -178 -278H178A28 28 0 0 1 206 -250V236H-206Z'), path('carpet', 'M-198 -248A22 22 0 0 1 -176 -270H176A22 22 0 0 1 198 -248V228H-198Z'));
for (let y = -220; y < 200; y += 38) for (const s of [-1, 1]) R.put('floor', rect('wall2', s > 0 ? 200 : -205, y, 5, 24, 1));
for (const s of [-1, 1]) R.put('floor', rect('door', s > 0 ? 198 : -204, -16, 6, 34));
// the floral border: round the swans, along both sides of each gangway
const edge = (s) => [`M${s * 196} -16H${s * 46}L${s * 28} -28`, `M${s * 196} 9H${s * 88}`, `M${s * 60} 6L${s * 34} 6V20L${s * 24} 42V226`].join('');
const bd = edge(-1) + edge(1); R.put('floor', path('floral', bd), path('floral2', bd));
R.put('floor', path('carpet2', 'M-14 -26H14L30 -8V16L16 34H-16L-30 16V-8Z'), ...[[-13, -9, 135], [13, -9, 225], [-13, 16, 45], [13, 16, 315]].map(([x, y, a]) => swan(x, y, a, .92)));
const o = { consoles: true, style: 'plain' };
for (const s of [-1, 1]) {
  const S = straight(s), A = about(arc(s), s * cx, cy), pair = [[-200, -149], [-140, -89], [-80, -29]];
  const lid = (F, r, a, b) => R.board(F, r, r + 6, a, b, 'timber', 'desks').put('desks', path('wood2', box(F, r + 1.6, r + 5, a, b)));
  pair.forEach(([a, b], i) => {
    if (i) { R.couch(S, 69, 95, a, b, 2, { ...o, row: 1 }); lid(S, 95, a, b); R.desk(S, 45, 58, a, b, 2, { trim: true }); } else R.desk(S, 95, 108, a, b, 2, { trim: true });
    R.couch(S, 115, 141, a, b, 2, { ...o, row: 2 }); lid(S, 141, a, b); R.couch(S, 161, 187, a, b, 2, { ...o, row: 3 });
  });
  R.couch(A, 33, 59, -9, 102, 3, { ...o, row: 1 }); lid(A, 59, -9, 102); R.desk(A, 10, 23, -4, 100, 3, { trim: true });
  for (const [a, b] of [[-7, 34], [57, 98]]) { R.couch(A, 79, 105, a, b, 2, { ...o, row: 2 }); lid(A, 105, a, b); }
  for (const [a, b] of [[-5, 19], [33, 58], [70, 96]]) { R.couch(A, 125, 151, a, b, 2, { ...o, row: 3 }); if (a > 20) lid(A, 151, a, b); }
  for (const [a, b] of [[37, 55], [73, 93]]) R.couch(A, 169, 195, a, b, 2, { ...o, row: 4 });
  let n = ''; for (const x of [106, 152]) n += `M${s * x} -148V-141M${s * x} -88V-81`; for (const [r, a, b] of [[69, 36, 55], [115, 20.6, 31.6], [115, 59.6, 68.6], [160, 54.4, 71.6]]) { const p = A.p(r, a), q = A.p(r, b); n += `M${p[0]} ${p[1]}A${r} ${r} 0 0 ${s > 0 ? 1 : 0} ${q[0]} ${q[1]}`; }
  R.put('floor', path('nosing', n.replace(/-?\d+\.\d{3,}/g, (v) => (+v).toFixed(1))));
  // officials' sofa and tub chair in the corner beside the dais
  const C = along(s * 122, -252, -90); R.couch(C, -6, 14, -26, 26, 2, { ...o, count: false }); R.seat('official', 'swivel', s * 166, -240, s * 38, 21, 20);
}
// clerks' bench, table, Speaker
for (const [x, k] of [[-28, 'clerk'], [0, 'clerk'], [28, 'clerk']]) R.seat(k, 'button', x, -164, 0, 23, 22, 'table');
R.put('table', table([[-44, -152], [44, -152], [44, -138], [35, -128], [-35, -128], [-44, -138]], [[-39, -150, 78, 11]]), rect('dbox', -7, -146, 14, 8, .8));
for (const x of [-11, 11]) R.seat('table', 'swivel', x, -119, 0, 17, 16, 'table');
for (const s of [-1, 1]) for (const y of [-78, -54]) R.seat('table', 'swivel', s * 29, y, s * 90, 18, 17, 'table');
R.put('table', table(both([[-37, -110], [-37, -99], [-24, -88], [-24, -32]]), [[-31, -106, 62, 10], [-19, -86, 38, 48]]), path('mic', 'M-5 -66v-5M0 -66v-6M5 -66v-5'), rect('brass', -12, -46, 3, 6, .6), rect('brass', 9, -46, 3, 6, .6), mace(0, -43, 38));
R.put('chair', path('step', 'M-46 -270V-196L-32 -184H32L46 -196V-270Z'), path('carpet', 'M-30 -270V-190H30V-270Z'), rect('timber', -42, -282, 84, 14, 1), rect('wood2', -38, -280, 76, 4));
let st = ''; for (const s of [-1, 1]) for (const y of [-226, -216, -206]) st += `M${s * 33} ${y}H${s * 44}`; R.put('chair', path('nosing', st));
R.seat('chair', 'button', 0, -236, 0, 27, 27, 'chair');
R.put('chair', path('shade', 'M-34 -212H36V-196L26 -186H-24L-34 -196Z'), path('timber', 'M-35 -214H35V-198L25 -188H-25L-35 -198Z'), path('wood2', 'M-31 -211H31V-199.4L23.4 -191.6H-23.4L-31 -199.4Z'), books(-29, -210, 8, 12, 4), books(21, -210, 8, 12, 4));
R.label('Speaker', 0, -236, 64, -256, 'start').label('Clerks', 28, -164, 66, -182, 'start').label('Mace', -14, -43, -34, 58, 'end').label('Black swans', 13, 16, 40, 66, 'start');
