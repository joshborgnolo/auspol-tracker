// The Northern Territory's one chamber. Who sits where, the T-shaped table with the mace across its foot and the
// Serjeant's place are from the Assembly's own seating plan (September 2026), which is a grid of portraits and gives
// no distances. Spacing, desks, chairs, the gold oval and the colours are judged from the photograph on its page.
import { room, arc, straight, about, path, rect, circle, table, both, mace, pt, books } from '../roomkit.mjs';
const R = room(), cy = -6;
export default Object.assign(R, {
  id: 'nt', title: 'Legislative Assembly', where: 'Northern Territory', seats: 25, view: [-190, -224, 380, 424],
  colours: { carpet: '#dcd9cb', carpet2: '#d3cfbf', timber: '#8a441b', wood2: '#c0702c', trim: '#c67a33', nosing: '#c6923a', hide: '#23282b', hide2: '#171b1d', hidearm: '#0e1112', crease: '#50595e', inlay: '#b5652a', tabletop: '#d08f3e', wall: '#5d7472', wall2: '#d38a35', door: '#1d2a2a' },
  sure: 'weaker', chair: 'Speaker', note: 'The seats are in the right order, but the official plan is a grid of portraits: the distances are judged from one small photograph.',
});
R.put('floor', path('wall', 'M-182 -196A20 20 0 0 1 -162 -216H162A20 20 0 0 1 182 -196V192H-182Z'), path('carpet', 'M-174 -194A14 14 0 0 1 -160 -208H160A14 14 0 0 1 174 -194V184H-174Z'));
for (let y = -190; y < 170; y += 30) for (const s of [-1, 1]) R.put('floor', rect('wall2', s > 0 ? 174 : -177, y + 1, 3, 26));
const oval = 'M-150 -196Q-164 -150 -164 -40A164 186 0 0 0 164 -40Q164 -150 150 -196Z';
R.put('floor', path('carpet2', oval), `<path d="${oval}" class="gild" style="stroke:var(--nosing);stroke-width:2.6"/><path d="M-52 40A52 44 0 0 0 52 40" class="gild" style="stroke:var(--nosing);stroke-width:1.2"/>`);
const ys = [-126, -98, -70, -42], o = { type: 'high', w: 23, d: 23 };
const pad = (F, r, ts) => ts.forEach((t) => { const [x, y] = F.p(r, t), a = F.angle(t); R.put('desks', `<rect class="screenpc" x="-4" y="-7.5" width="8" height="15" rx=".8" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(1)})" style="opacity:.62"/>`); });
for (const s of [-1, 1]) {
  const S = straight(s), A = about(arc(s), 0, cy);
  R.desk(S, 58, 75, -140, -28, 4, { mic: false, trim: true }).chairs(S, 88, ys, { ...o, row: 1 }); pad(S, 68, ys);
  R.desk(S, 107, 124, -140, -28, 4, { mic: false, trim: true }).chairs(S, 137, ys, { ...o, row: 2 }); pad(S, 117, ys);
  const i = [20, 57], u = [14, 42, 69];
  R.desk(A, 58, 75, 2, 74, 2, { mic: false, trim: true }).chairs(A, 88, i, { ...o, row: 1 }); pad(A, 68, i);
  R.desk(A, 107, 124, 1, 82, 3, { mic: false, trim: true }); pad(A, 117, u);
  // the place at the end of the opposition's back row is the Serjeant-at-Arms'
  R.chairs(A, 137, s > 0 ? u.slice(1) : u, { ...o, row: 2 }); if (s > 0) R.chairs(A, 137, [u[0]], { ...o, kind: 'serjeant' });
  R.put('floor', rect('step', s > 0 ? 40 : -66, -208, 26, 28), path('nosing', [-202, -195, -188].map((y) => `M${s * 40} ${y}H${s * 66}`).join('')));
  // the corners of the rail at the way in
  R.put('front', path('shade', `M${s * 173} 160H${s * 45}V184H${s * 60}V175H${s * 173}Z`), path('timber', `M${s * 174} 158H${s * 44}V184H${s * 59}V173H${s * 174}Z`), path('wood2', `M${s * 174} 160.6H${s * 46.6}V184H${s * 56.4}V170.4H${s * 174}Z`));
}
R.put('chair', rect('step', -40, -208, 80, 42, 2), rect('timber', -26, -219, 52, 13, 1), rect('wood2', -22, -217, 44, 5));
R.seat('chair', 'high', 0, -188, 0, 27, 27, 'chair');
R.put('chair', rect('shade', -25, -173, 52, 13), rect('timber', -26, -175, 52, 13, 1), rect('screenpc', -22, -172.6, 44, 6));
for (const x of [-22, 22]) R.seat('clerk', 'high', x, -149, 0, 22, 22, 'table');
R.put('table', table(both([[-40, -137], [-40, -116], [-19, -116], [-19, -44]]), [[-37.6, -134.6, 75.2, 16.2], [-16.6, -118, 33.2, 71.6]]), books(-11, -108, 9, 24, 7), books(2, -108, 9, 24, 7), rect('brass', -14, -56, 3, 6, .5), rect('brass', 11, -56, 3, 6, .5), mace(0, -53, 56));
R.label('Speaker', 0, -188, 74, -200, 'start').label('Clerks', 22, -149, 60, -164, 'start').label('Mace', -26, -53, -10, 34).label('Serjeant-at-Arms', ...about(arc(1), 0, cy).p(137, 14), 180, -12, 'end');
