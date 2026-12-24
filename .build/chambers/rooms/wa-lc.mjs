// Western Australia's Legislative Council. The two rows are arcs about one centre: the composition diagram on
// Wikipedia's page for the Council fits that, at 0.41 units to a pixel of the copy read. Which places share a desk,
// the empty ones the diagram leaves out, the table, carpets and arms are from overhead photographs on a visitor's
// blog. The Parliament's own plan could not be opened from here.
import { room, arc, straight, path, rect, circle, table, both, blackRod, ledge, pt, box, along } from '../roomkit.mjs';
const R = room();
export default Object.assign(R, {
  id: 'wa-lc', title: 'Legislative Council', where: 'Western Australia', seats: 37, view: [-190, -246, 380, 424],
  colours: { carpet: '#b8402c', carpet2: '#4a1a26', border: '#33101c', border2: '#d2ab3a', timber: '#55301a', wood2: '#8a5a30', trim: '#e0c04a', nosing: '#d2ab3a', hide: '#b04a3f', hide2: '#983a32', hidearm: '#7d2d27', crease: '#d88a7a', inlay: '#c26a60', tabletop: '#c56b60', wall: '#7a4a28', wall2: '#5f8f7a', door: '#3c2010' },
  sure: 'mixed', chair: 'President', note: 'Members have single red swivel chairs at shared desks. Read off a seat diagram and photographs taken from the gallery; the state’s arms and swan are woven into the floor.',
});
R.put('floor', path('wall', 'M-180 -210A26 26 0 0 1 -154 -236H154A26 26 0 0 1 180 -210V170H-180Z'), path('carpet2', 'M-172 -208A20 20 0 0 1 -152 -228H152A20 20 0 0 1 172 -208V162H-172Z'));
for (let y = -190; y < 150; y += 36) for (const s of [-1, 1]) R.put('floor', rect('wall2', s > 0 ? 174 : -179, y, 5, 22, 1));
// the red floor down the middle, with an arm out to each gangway and one to the foot
const half = [[0, -228], [54, -228], [54, -11], [172, -11], [172, 11], [57, 11]];
let red = `M${half.map(pt).join('L')}A58 58 0 0 1 12 56.7V162H-12V56.7A58 58 0 0 1 -57 11H-172V-11H-54V-228Z`;
R.put('floor', path('carpet', red));
for (const s of [-1, 1]) { const b = `M${s * 58} -150V-14H${s * 170}M${s * 170} 14H${s * 61}A62 62 0 0 ${s > 0 ? 1 : 0} ${s * 16} 60V160`; R.put('floor', path('floral', b), path('floral2', b)); }
R.put('floor', path('nosing', `M${pt(arc(-1).p(104, 8))}A104 104 0 0 0 -16 102.8M${pt(arc(1).p(104, 8))}A104 104 0 0 1 16 102.8M-104 -172V-19M104 -172V-19`));
// the arms, upright to someone looking down the room from the President's chair
R.put('floor', `<g transform="translate(0 24) rotate(180)"><ellipse class="armsbg" rx="21" ry="27"/><path class="gild" d="M-15 -12q-6 12 1 22q7 11 14 13q7 -2 14 -13q7 -10 1 -22"/><circle class="blue" cy="-7" r="9"/><path class="shieldred" d="M-6 -12H6V-6Q5 1 0 3Q-5 1 -6 -6Z"/><path class="gold" d="M-6 -12H0V-5H-6zM0 -5H6Q5 0 0 3zM-5 -17Q0 -23 5 -17L4 -14H-4zM-17 -11q-3 -7 3 -9q6 1 5 8q3 7 -1 12q-6 0 -7 -11z"/><path class="silver" d="M17 -11q3 -7 -3 -9q-6 1 -5 8q-3 7 1 12q6 0 7 -11zM12 -20l2 -7l1 7z"/><path class="silver" d="M-9 13H9Q6 20 0 21Q-6 20 -9 13Z"/><path class="swan" d="M-5 14q-1 -7 -2 -7l3 1q3 3 3 5q5 -3 7 1q-5 4 -11 0z"/></g>`);
const D = { trim: true, board: 5 };
for (const s of [-1, 1]) {
  const S = straight(s), A = arc(s), pairs = [[-179, -131], [-123, -75], [-67, -19]];
  pairs.forEach(([a, b], i) => {
    const ys = [a + 11.5, b - 11.5];
    if (i) R.desk(S, 60, 78, a, b, 2, D).chairs(S, 88, ys, { type: 'high', w: 22, d: 23, row: 1 });
    R.desk(S, 110, 127, a, b, 2, D).chairs(S, 138, ys, { type: 'high', w: 22, d: 23, row: 2 });
  });
  R.desk(A, 63, 81, 14.5, 80, 4, D).chairs(A, 92, [22, 39, 56, 73.4], { type: 'high', w: 22, d: 23, row: 1 });
  for (const [a, b] of [[12, 33.5], [35.5, 56.5], [58.5, 80]]) R.desk(A, 111, 128, a, b, 2, D).chairs(A, 140, [a + (b - a) * .24, a + (b - a) * .76], { type: 'high', w: 22, d: 23, row: 2 });
  // advisers' long seats against the end wall, and the chairs beside the dais
  R.couch(along(0, 0, 90), 148, 160, s > 0 ? -96 : 22, s > 0 ? -22 : 96, 3, { count: false });
  R.seat('visitor', 'arm', s * 124, -208, 0, 25, 24).seat('visitor', 'side', s * 98, -208, 0, 18, 17).seat('visitor', 'side', s * 150, -208, 0, 18, 17);
}
// clerks' bench, table, President
for (const x of [-26, 0, 26]) R.seat('clerk', 'high', x, -140, 0, 22, 21, 'table');
R.put('table', table([[-47, -128], [47, -128], [47, -117], [38, -108], [-38, -108], [-47, -117]], [[-42, -125.5, 84, 9]]));
for (const x of [-11, 11]) R.seat('table', 'swivel', x, -97, 0, 16, 15, 'table');
for (const s of [-1, 1]) for (const y of [-56, -34]) R.seat('table', 'swivel', s * 23, y, s * 90, 17, 16, 'table');
R.put('table', table(both([[-30, -89], [-30, -73], [-18, -63], [-18, -13]]), [[-25, -85, 50, 15], [-13.6, -61, 27, 43]]), rect('screenpc', -14, -70, 28, 3, .6), rect('silver', -4, -47, 8, 5, .6), rect('brass', -11, -18, 2.4, 4, .5), rect('brass', 8.6, -18, 2.4, 4, .5), blackRod(0, -16, 32));
R.put('chair', rect('step', -42, -228, 84, 76, 2), rect('carpet', -37, -228, 74, 71), rect('timber', -44, -240, 88, 14, 1), rect('wood2', -40, -238, 80, 4));
R.seat('chair', 'throne', 0, -200, 0, 23, 23, 'chair'); for (const s of [-1, 1]) R.seat('visitor', 'side', s * 25, -203, 0, 18, 17, 'chair');
R.put('chair', rect('shade', -29, -181, 60, 15), rect('timber', -30, -183, 60, 15, 1), rect('tabletop', -26, -180.4, 52, 7.4, .6));
R.label('President', 0, -200, 58, -222, 'start').label('Clerks', 26, -140, 60, -160, 'start').label('Black Rod', -8, -16, -44, 10, 'end').label('State arms', 0, 30, 0, 122);
