// Victoria's Legislative Assembly. Every chair, ledge, step, column and table edge is read off the architect's
// drawing inside the Parliament's own seating plan PDF (.build/map/src/vic22-seating), at 0.29 of its pixels.
// The table's fittings and the colours come from two photographs on the Parliament's page about the chamber.
import { room, path, rect, circle, table, both, mace, carpet, rack, box2, ledge, run, pt, jug } from '../roomkit.mjs';
const R = room(), K = .29, X = (x) => (x - 754) * K, Y = (y) => (y - 1100) * K, P = ([x, y]) => [X(x), Y(y)];
export default Object.assign(R, {
  id: 'vic-la', title: 'Legislative Assembly', where: 'Victoria', seats: 88, view: [-226, -334, 452, 578],
  colours: { carpet: '#3f8a4e', mot1: '#2c6d3c', mot2: '#69a86a', timber: '#54220f', wood2: '#8e4a24', ledgein: '#a5602f', nosing: '#c79f63', hide: '#2b6b5a', hide2: '#1f5447', hidearm: '#17443a', crease: '#7fb09f', inlay: '#2f9a52', tabletop: '#2f9a52', wall: '#e8dcc0', wall2: '#c4a15a', door: '#54220f' },
  sure: 'measured', chair: 'Speaker', note: 'Traced from the architect’s drawing in the Parliament’s own seating plan: single armchairs in three horseshoe rows, with a ledge for the row behind.',
});
R.put('floor', rect('wall', X(0), Y(0), 1516 * K, 1941 * K), carpet('vicla', `M${X(30)} ${Y(10)}H${X(1480)}V${Y(1790)}H${X(825)}V${Y(1941)}H${X(683)}V${Y(1790)}H${X(30)}Z`, 12, 12, '<path class="mot1" d="M1 3q3 -3 5 0q-1 4 -4 3zM7 8q3 -2 4 1q-2 3 -4 1z"/><path class="mot2" d="M8 2q2 -1 2 1q-1 2 -2 -1zM2 9q2 -1 2 1q-1 1 -2 -1z"/>', .8, .6));
for (const y of [21, 444, 864, 1286, 1706]) for (const x of [0, 1481]) R.put('floor', rect('wall2', X(x), Y(y), 30 * K, 72 * K));
// aisle, steps between the blocks, the gallery screen and its benches
let n = '';
for (const [a, b] of [[190, 265], [351, 427], [1082, 1157], [1243, 1318]]) for (const [y0, y1] of [[457, 534], [861, 937]]) n += `M${X(a)} ${Y(y0)}V${Y(y1)}M${X(b)} ${Y(y0)}V${Y(y1)}`;
for (const m of [0, 1]) { const M = (x) => X(m ? 1508 - x : x); n += `M${M(365)} ${Y(1222)}L${M(412)} ${Y(1305)}M${M(446)} ${Y(1198)}L${M(478)} ${Y(1260)}M${M(222)} ${Y(1282)}L${M(290)} ${Y(1392)}M${M(292)} ${Y(1250)}L${M(345)} ${Y(1352)}M${M(655)} ${Y(1460)}L${M(560)} ${Y(1782)}M${M(683)} ${Y(1377)}L${M(675)} ${Y(1782)}M${M(610)} ${Y(1612)}L${M(682)} ${Y(1624)}M${M(588)} ${Y(1696)}L${M(677)} ${Y(1708)}`; }
R.put('floor', path('nosing', n));
for (const [a, b] of [[17, 235], [352, 680], [828, 1155], [1255, 1326]]) R.put('seats', rect('timber', X(a), Y(1842), (b - a) * K, 55 * K, 1), rect('hide', X(a) + 1, Y(1842) + 1, (b - a) * K - 2, 34 * K, 1));
R.put('seats', rect('timber', X(17), Y(1786), 666 * K, 8 * K), rect('timber', X(825), Y(1786), 540 * K, 8 * K));
for (const x of [205, 361, 526, 683, 824, 981, 1137, 1293]) R.put('seats', rect('wood2', X(x - 12), Y(1778), 24 * K, 24 * K, .5));
// columns on their plinths either side of the door behind the Chair
R.put('floor', rect('door', X(670), Y(0), 168 * K, 10 * K));
for (const [a, xs] of [[351, [405, 512]], [931, [996, 1103]]]) R.put('desks', rect('shade', X(a), Y(12), 228 * K, 126 * K), rect('column', X(a), Y(8), 226 * K, 120 * K, 1), ...xs.map((x) => circle('column', X(x), Y(62), 40 * K) + circle('column', X(x), Y(62), 31 * K)));
// ledges behind the first and second rows
const half1 = [[[345, 205], [345, 457]], [[345, 534], [345, 861]], [[345, 937], [345, 1090], [350, 1160], [364, 1224]], [[415, 1306], [478, 1382], [566, 1441], [672, 1465]]];
const half2 = [[[181, 205], [181, 457]], [[181, 534], [181, 861]], [[181, 937], [181, 1100], [189, 1190], [213, 1276]], [[282, 1404], [360, 1500], [470, 1580], [598, 1620]]];
const back = [[30, 1125], [48, 1240], [90, 1370], [160, 1495], [258, 1605], [385, 1702], [470, 1748], [556, 1780]];
for (const m of [0, 1]) {
  const M = (ps) => ps.map(([x, y]) => P([m ? 1508 - x : x, y]));
  half1.forEach((l) => R.put('desks', ledge(M(l), 7.4)));
  half2.forEach((l, i) => R.put('desks', ledge(M(m && !i ? [[181, 357], [181, 457]] : l), 7.4)));
  R.put('desks', ledge(M(back), 3.4));
  const c1 = [[83, 1170], [98, 1251], [122, 1329], [156, 1403], [201, 1472], [253, 1535], [313, 1591], [379, 1638], [452, 1677], [529, 1706]];
  const at = (x, ys) => ys.map((y) => [x, y]), S = (ps, row) => run(R, 'arm', M(ps), [0, -40], 21.6, 26, { row });
  S(at(80, m ? [408, 483, 558, 634, 710, 786, 861, 937, 1013, 1088] : [256, 332, 408, 483, 558, 634, 710, 786, 861, 937, 1013, 1088]), 3); S(c1, 3);
  S(at(77, m ? [59] : [79, 155]).concat(m ? [] : []), 3);
  S(at(241, m ? [405] : [256, 332, 408]), 2); S(at(241, [583, 660, 736, 811]), 2); S([...at(241, [988, 1063]), [242, 1138], [255, 1212]], 2); S([[357, 1411], [417, 1468], [485, 1513], [559, 1548]], 2);
  S(at(402, [256, 332, 408]), 1); S(at(402, [583, 660, 736, 811]), 1); S([[402, 988], [402, 1068], [404, 1151]], 1); S([[487, 1315], [553, 1369], [634, 1402]], 1);
  for (const y of [823, 935, 1049]) { const [x, yy] = M([[606, y]])[0]; R.seat('member', 'swivel', x, yy, m ? 90 : -90, 20, 20, 'table', { row: 0 }); }
}
// the reporters' box by the second row on the right
R.put('desks', rect('timber', X(1183), Y(205), 310 * K, 4 * K), rect('timber', X(1179), Y(205), 4 * K, 150 * K), rect('timber', X(1179), Y(350), 313 * K, 5 * K), rect('wood2', X(1186), Y(285), 305 * K, 60 * K, .8));
for (const x of [1236, 1336, 1438]) R.seat('hansard', 'swivel', X(x), Y(248), 0, 16, 15, 'desks');
// Speaker
R.put('chair', rect('shade', X(612) + 1, Y(216) + 2, 284 * K, 204 * K, 8), rect('timber', X(612), Y(216), 284 * K, 201 * K, 8), rect('carpet', X(621), Y(220), 20 * K, 190 * K, 4), rect('carpet', X(867), Y(220), 20 * K, 190 * K, 4), rect('wood2', X(643), Y(216), 222 * K, 196 * K, 6), rect('carpet', X(676), Y(216), 156 * K, 190 * K));
R.seat('chair', 'high', X(754), Y(303), 0, 24, 24, 'chair');
R.put('chair', rect('timber', X(690), Y(376), 128 * K, 46 * K, 1.5), rect('tabletop', X(702), Y(383), 104 * K, 28 * K, .8), circle('brass', X(694), Y(414), 1.6), circle('brass', X(814), Y(414), 1.6));
// clerks and the table
for (const x of [653, 754, 854]) R.seat('clerk', 'high', X(x), Y(505), 0, 21, 20, 'table');
R.put('table', table(both([P([590, 549]), P([590, 727]), P([641, 727]), P([641, 1146])]), [[X(604), Y(562), 92 * K, 150 * K], [X(706), Y(562), 96 * K, 150 * K], [X(812), Y(562), 92 * K, 150 * K], [X(653), Y(742), 48 * K, 390 * K], [X(807), Y(742), 48 * K, 390 * K], [X(712), Y(1040), 84 * K, 92 * K]]),
  rect('timber', -14, Y(700), 28, 6, 1), rack(-12, Y(735), 24, 40, 12), rack(-12, Y(735) + 46, 24, 38, 12), box2(-24, Y(700), 13, 9), box2(24, Y(700), 13, 9), jug(-29, Y(610)), jug(29, Y(610)),
  rect('brass', -12, Y(1092) - 1, 3, 5, .6), rect('brass', 9, Y(1092) - 1, 3, 5, .6), mace(0, Y(1097), 46));
R.label('Speaker', 0, Y(303), 62, -262, 'start').label('Clerks', X(854), Y(505), 62, -186, 'start').label('Mace', -14, Y(1097), -52, 32).label('Hansard', X(1336), Y(248), X(1336), Y(130));
