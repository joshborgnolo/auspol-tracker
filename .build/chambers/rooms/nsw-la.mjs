// NSW Legislative Assembly. The rows, the table, the dais and the galleries follow the Parliament's own
// chamber map at 1.15 units to a pixel of the copy read; it shows whole benches, not places, so the
// spacing of places along them is an estimate. The table top, benches and carpet are from two photographs
// on the Parliament's site, one of them looking straight down at the table.
import { room, arc, straight, box, path, rect, circle, table, both, mace, carpet, rack, lectern, jug, rope, books } from '../roomkit.mjs';
const R = room();
export default Object.assign(R, {
  id: 'nsw-la', title: 'Legislative Assembly', where: 'New South Wales', seats: 93, view: [-282, -352, 564, 640],
  colours: { carpet: '#2f5a49', mot1: '#b9c6ae', mot2: '#87a28a', timber: '#4a2117', wood2: '#8b3f25', nosing: '#c8b98d', hide: '#1f4a40', hide2: '#17392f', hidearm: '#122d26', crease: '#4d776a', inlay: '#1f9a4c', tabletop: '#27a650', wall: '#7d8a6d', wall2: '#c9b98e', door: '#6a2d1c' },
  sure: 'mixed', chair: 'Speaker', note: 'The Parliament’s map shows benches, not places, so the spacing along each bench is my estimate. No desks: members sit on open green benches.',
});
const curve = 'M-190 -300A92 92 0 0 1 -98 -330H98A92 92 0 0 1 190 -300V0Q190 60 214 150A268 268 0 0 1 -214 150Q-190 60 -190 0Z';
R.put('floor', path('wall', 'M-196 -304A98 98 0 0 1 -100 -337H100A98 98 0 0 1 196 -304V0Q196 60 221 152A276 276 0 0 1 -221 152Q-196 60 -196 0Z'));
R.put('floor', carpet('nswla', curve, 26, 30, '<g><path class="mot1" d="M4 6q5 -5 9 0q5 -4 7 2q-2 6 -8 4q-6 3 -8 -6zM15 20q4 -5 8 0q3 5 -3 6q-6 0 -5 -6z"/><path class="mot2" d="M2 20q3 -4 6 0q2 4 -3 5zM19 9q4 -2 5 3q-3 3 -5 -3z"/><path class="motl" d="M10 12q2 6 7 9M5 20q-1 -6 3 -9M22 14q3 3 1 6M12 28q4 -3 9 -1"/></g>', .62, .5));
for (const side of [-1, 1]) {
  const S = straight(side), A = arc(side), o = { style: 'button' };
  R.couch(S, 95, 121, -213, -25, 9, { ...o, row: 1 }).couch(S, 140, 166, -213, -25, 9, { ...o, row: 2 });
  R.couch(A, 95, 121, 1.5, 89.6, 7, { ...o, row: 1 }).couch(A, 140, 166, 1.5, 89.6, 10, { ...o, row: 2 });
  R.couch(A, 185, 211, 51, 83.4, 5, { ...o, row: 3 }).couch(A, 231, 258, 50.5, 89.7, 7, { ...o, row: 4 });
  // ministers' microphones and the step up to the second bench
  R.put('floor', path('nosing', `M${side * 134} -213V-25`));
}
// dais
R.put('floor', rect('timber', -74, -322, 148, 102, 3), rect('wood2', -70, -322, 140, 96, 2), rect('carpet', -66, -322, 132, 90), `<path d="M-66 -322H66V-232H-66Z" style="fill:url(#cp-nswla);opacity:.5"/>`);
R.put('chair', rect('timber', -44, -326, 88, 7, 1)); R.seat('chair', 'throne', 0, -286, 0, 21, 21, 'chair');
R.put('chair', rect('shade', -25, -264, 52, 22), rect('timber', -26, -266, 52, 22, 1.5), rect('tabletop', -22.5, -262.5, 45, 11, .8), rect('wood2', -26, -248, 52, 4));
// clerks
for (const x of [-21, 21]) R.seat('clerk', 'swivel', x, -199, 0, 21, 20, 'table');
const T = [[-48, -181], [-48, -4], [-44, 0]];
R.put('table', table(both(T), [[-42, -176, 84, 171]]),
  rect('timber', -34, -178, 68, 12, 1), rect('rackin', -31, -176, 62, 7), rect('screenpc', -30, -171, 14, 3, .6), rect('screenpc', 16, -171, 14, 3, .6),
  rack(-8, -152, 16, 100, 17), ...[-136, -102, -66].map((y) => lectern(-29, y, 20, 22)), ...[-126, -84].map((y) => lectern(29, y, 20, 22)),
  jug(-31, -40), jug(31, -40), jug(31, -105), jug(-31, -154), books(-24, -46, 11, 20, 9), books(13, -46, 11, 20, 9), rect('book', -8, -44, 14, 12, .5),
  rect('brass', -14, -20, 4, 5, 1), rect('brass', 10, -20, 4, 5, 1), mace(0, -17, 50));
// Deputy Serjeant-at-Arms, in the middle of the third row
R.seat('serjeant', 'button', 0, 199, 180, 24, 22);
// Hansard at the side, advisers and the Bar at the top corners, the gallery through the side wall
R.board(straight(1), 171, 186, -213, -125, 'timber', 'desks'); for (const y of [-192, -147]) R.seat('hansard', 'swivel', 178, y, 90, 15, 14, 'desks');
for (const s of [-1, 1]) {
  R.put('desks', rope([s * 84, -322], [s * 84, -236], [s * 84, -219]));
  for (const [x, k] of [[176, 'adviser'], [152, 'adviser']]) R.seat(k, 'side', s * (x - 40), -312, 0, 20, 19);
}
R.label('Speaker', 0, -286, 92, -332, 'start').label('Clerks', 21, -199, 70, -222, 'start').label('Mace', -20, -17, -70, 22).label('Deputy Serjeant', 0, 199, 0, 168);
