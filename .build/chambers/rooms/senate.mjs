// The Senate. Every bench, desk, chair and table edge is read off the Senate's own seating plan
// (a vector drawing, .build/map/src/senate-aph-2026-11-26/seating-plan.svg) at 0.42 of its size;
// the plan's curve is a little flat, so its centre here is the one that best fits its outer corners.
// Colours, the timber edge and the wall come from a photograph on Wikimedia Commons.
import { room, arc, straight, box, path, rect, pt, table, both, box2, glass, books } from '../roomkit.mjs';
const R = room(), O = { board: 3 };
export default Object.assign(R, {
  id: 'senate', title: 'Senate', where: 'Canberra', seats: 76, view: [-262, -398, 524, 650],
  colours: { carpet: '#a83c52', carpet2: '#b64c60', edging: '#7e2438', timber: '#6d2f1c', wood2: '#94502c', trim: '#c08a4a', nosing: '#c39a77', hide: '#96503d', hide2: '#7d3c2f', hidearm: '#5d2b22', crease: '#4f241d', inlay: '#a04a44', tabletop: '#c7a273', wall: '#b8434f', wall2: '#8c2f3d', door: '#c59a55' },
  sure: 'measured', chair: 'President', note: 'Drawn from the Senate’s own seating plan. Two-seat benches, each with its own desk, and one chair a side at the table.',
});
const sec = [[3, 24.2], [34.2, 54], [63.8, 84]], tiers = [[-281.4, -236.5], [-225, -180], [-168.5, -123.5], [-114, -69], [-59.6, -14.3]];
const cols = [[88.2, 102.9, 111.3, 134], [135.2, 149.9, 158.3, 181.5], [182.7, 197.4, 205.8, 230.6]];
// floor
R.put('floor', rect('wall', -258, -394, 516, 8), path('carpet', 'M-258 -386H258V0A258 258 0 0 1 -258 0Z'));
for (const s of [-1, 1]) R.put('floor', rect('door', s > 0 ? 66 : -84, -394, 18, 8));
R.put('floor', path('step', 'M-236.5 -300H-231L-230.6 0A230.6 230.6 0 0 0 230.6 0L231 -300H236.5L237 0A237 237 0 0 1 -237 0Z'));
let n = '';
for (const s of [-1, 1]) for (const [x] of cols) for (const [a, b] of [[-236.5, -225], [-180, -168.5], [-123.5, -114], [-69, -59.6], [-14.3, 4]]) n += `M${s * (x - 7)} ${a}V${b}`;
for (const [r] of cols) for (const s of [-1, 1]) { const A = arc(s); for (const [a, b] of [[24.2, 34.2], [54, 63.8], [84, 90]]) n += `M${pt(A.p(r - 7, a))}A${r - 7} ${r - 7} 0 0 ${s > 0 ? 1 : 0} ${pt(A.p(r - 7, b))}`; }
R.put('floor', path('nosing', n));
// senators' benches
for (const side of [-1, 1]) {
  const S = straight(side), A = arc(side);
  cols.forEach(([d0, d1, b0, b1], c) => {
    for (const [a, b] of tiers) { R.couch(S, b0, b1, a, b, 2, { divide: true, row: c + 1 }); R.desk(S, d0, d1, a, b, 2, O); }
    sec.forEach(([a, b]) => { const k = c ? 2 : 1; R.couch(A, b0, b1, a, b, k, { divide: true, row: c + 1 }); R.desk(A, d0, d1, a + .4, b - .4, k, O); });
    R.couch(S, b0, b1, -361, -315, 2, { divide: true, kind: 'adviser' }); R.desk(S, d0, d1, -361, -315, 2, O);
  });
  R.board(S, 86, 231, -311.5, -308.5);
}
// table, clerks, leaders, Hansard
for (const x of [-31, 0, 31]) R.seat('clerk', 'high', x, -296, 0, 21, 20, 'table');
for (const s of [-1, 1]) R.seat('member', 'high', s * 54, -196, s * 90, 20, 19, 'table', { row: 0 });
R.put('table', table(both([[-45.4, -282], [-45.4, -241], [-37.2, -241], [-37.2, -131.5]]), [[-41, -278, 26, 32], [-13, -278, 26, 32], [15, -278, 26, 32], [-33, -237, 32, 49], [1, -237, 32, 49], [-33, -186, 32, 50], [1, -186, 32, 50]]),
  books(-14, -232, 9, 40, 12), books(5, -232, 9, 40, 12), box2(-26, -246, 13, 8), box2(26, -246, 13, 8), glass(-4, -262), glass(0, -262), glass(4, -262));
for (const s of [-1, 1]) R.seat('hansard', 'swivel', s * 17.6, -69, 180, 19);
R.desk(straight(1), -29, 29, -109, -83, 1, { board: 0, mic: false });
R.put('desks', rect('screenpc', -9, -103, 18, 2.4, .6));
// President
R.put('floor', rect('step', -44, -386, 88, 68), rect('carpet2', -40, -386, 80, 64));
R.seat('chair', 'throne', 0, -369, 0, 20, 20, 'chair'); R.put('chair', rect('timber', -46, -386, 92, 4));
R.put('desks', rect('shade', -18, -351, 38, 23), rect('timber', -18.7, -352, 37.4, 21.5, 1), rect('inlay', -15.7, -349, 31.4, 13, .8), rect('wood2', -18.7, -333, 37.4, 2.5));
R.label('President', 0, -369, 62, -372, 'start').label('Clerks', 31, -296, 62, -318, 'start').label('Hansard', 0, -96, 0, -48);
