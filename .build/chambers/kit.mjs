// Shared parts for the top-down chamber drawings: benches, desks, chairs, the mace.
// Every shape is laid out in "strip" coordinates (r, t) and turned into plan x, y by a frame:
//   arc(side)      r = radius from the curve's centre, t = degrees round from the side wall
//   straight(side) r = distance from the centre line,  t = y, negative toward the Speaker
// side is -1 for the government (left as drawn), +1 for the opposition.
const f = (n) => (Math.round(n * 100) / 100).toString();
export const pt = (p) => `${f(p[0])} ${f(p[1])}`;
const rad = Math.PI / 180;

export const arc = (side) => ({
  side, curved: true,
  p: (r, t) => [side * r * Math.cos(t * rad), r * Math.sin(t * rad)],
  // a length along the row, as a change in t
  dt: (len, r) => len / r / rad,
  angle: (t) => (side > 0 ? t : 180 - t), // which way "outward" points, in degrees
});
export const straight = (side) => ({
  side, curved: false,
  p: (r, t) => [side * r, t],
  dt: (len) => len,
  angle: () => (side > 0 ? 0 : 180),
});

// The outline of a strip r0..r1 by t0..t1.
export function box(F, r0, r1, t0, t1) {
  if (!F.curved) return `M${pt(F.p(r0, t0))}L${pt(F.p(r1, t0))}L${pt(F.p(r1, t1))}L${pt(F.p(r0, t1))}Z`;
  const sw = F.side > 0 ? 1 : 0;
  return `M${pt(F.p(r0, t0))}L${pt(F.p(r1, t0))}A${f(r1)} ${f(r1)} 0 0 ${sw} ${pt(F.p(r1, t1))}` +
    `L${pt(F.p(r0, t1))}A${f(r0)} ${f(r0)} 0 0 ${1 - sw} ${pt(F.p(r0, t0))}Z`;
}
export const line = (F, r0, t0, r1, t1) => `M${pt(F.p(r0, t0))}L${pt(F.p(r1, t1))}`;
export const path = (cls, d, extra = '') => `<path class="${cls}" d="${d}"${extra}/>`;
export const rect = (cls, x, y, w, h, rx = 0, extra = '') =>
  `<rect class="${cls}" x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}"${rx ? ` rx="${rx}"` : ''}${extra}/>`;

// Where the n seats of a run sit: the middle of each, in (r, t).
export function seats(F, r, t0, t1, n) {
  return Array.from({ length: n }, (_, i) => { const t = t0 + (t1 - t0) * (i + 0.5) / n; return { t, r, xy: F.p(r, t), angle: F.angle(t) }; });
}

// A member's bench: green leather front roll and head band, pale fabric seat and back, leather arms.
export function bench(F, r0, r1, t0, t1, n, { back = true } = {}) {
  const d = r1 - r0, e = F.dt(1.1, (r0 + r1) / 2), at = (k) => r0 + d * k, o = [];
  o.push(path('shade', box(F, r0 - 1.2, r1, t0 - e * .6, t1 + e * 1.4)));
  o.push(path('timber', box(F, at(.06), r1, t0, t1)));
  o.push(path('leather', box(F, r0, at(.3), t0 + e, t1 - e)));
  o.push(path('fabric', box(F, at(.27), at(.62), t0 + e, t1 - e)));
  o.push(path('fabricback', box(F, at(.62), at(.88), t0 + e, t1 - e)));
  o.push(path('headband', box(F, at(.84), r1 - .4, t0 + e, t1 - e)));
  for (let i = 1; i < n; i++) { const t = t0 + (t1 - t0) * i / n; o.push(path('seam', line(F, at(.3), t, at(.84), t))); }
  if (back) for (const t of [t0, t1]) {
    const w = F.dt(3, r0 + d / 2), a = t === t0 ? t0 : t1 - w;
    o.push(path('arm', box(F, at(.12), at(.72), a, a + w)));
  }
  return o.join('');
}

// The long ribbed-leather front bench.
export function sofa(F, r0, r1, t0, t1) {
  const d = r1 - r0, at = (k) => r0 + d * k, o = [];
  o.push(path('shade', box(F, r0 - 1.2, r1, t0, t1)));
  o.push(path('timber', box(F, at(.04), r1, t0, t1)));
  const e = F.dt(1, r0 + d / 2);
  o.push(path('rib', box(F, r0, at(.6), t0 + e, t1 - e)));
  o.push(path('ribback', box(F, at(.6), r1 - .4, t0 + e, t1 - e)));
  const step = F.dt(3.3, r0 + d / 2); let ds = '';
  for (let t = t0 + e + step; t < t1 - e - step * .5; t += step) ds += line(F, r0 + .8, t, r1 - 1.2, t);
  o.push(path('ribs', ds));
  const w = F.dt(3, r0 + d / 2);
  for (const a of [t0, t1 - w]) o.push(path('arm', box(F, at(.1), at(.72), a, a + w)));
  return o.join('');
}

// A desk: red-brown timber, a leather panel for each place, a microphone at each.
export function desk(F, r0, r1, t0, t1, n, { mic = true } = {}) {
  const o = [], rm = (r0 + r1) / 2, e = F.dt(1.3, rm), g = F.dt(.75, rm); let m = '';
  o.push(path('shade', box(F, r0, r1 + 1.4, t0 - e * .5, t1 + e)));
  o.push(path('timber', box(F, r0, r1, t0, t1)));
  for (let i = 0; i < n; i++) {
    const a = t0 + (t1 - t0) * i / n + (i ? g : e), b = t0 + (t1 - t0) * (i + 1) / n - (i < n - 1 ? g : e);
    o.push(path('inlay', box(F, r0 + 2.4, r1 - 1.1, a, b)));
    if (mic) { const t = b - (b - a) * .16; m += line(F, r0 + 1.6, t, r0 + 5.6, t - F.dt(1.6, rm)); }
  }
  if (m) o.push(path('mic', m));
  return o.join('');
}

// An office chair on castors, facing down the page at angle 0. deg turns it clockwise.
export function chair(x, y, deg, { w = 17, d = 16 } = {}) {
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(deg)})">` +
    rect('shade', -w / 2 + .6, -d / 2 + 1, w, d, 4) +
    rect('chairarm', -w / 2, -d / 2 + 3.6, w, d * .56, 2.2) +
    rect('chairseat', -w / 2 + 2.2, -d / 2 + 2, w - 4.4, d - 2.4, 3) +
    `<path class="chairback" d="M${f(-w / 2 + 1)} ${f(-d / 2 + 3.8)}Q0 ${f(-d / 2 - 3)} ${f(w / 2 - 1)} ${f(-d / 2 + 3.8)}L${f(w / 2 - 2)} ${f(-d / 2 + 6)}Q0 ${f(-d / 2 + .6)} ${f(-w / 2 + 2)} ${f(-d / 2 + 6)}Z"/></g>`;
}

// The mace, lying along x with its crowned head at -len/2.
export function mace(x, y, len, flip = 1) {
  const L = len / 2;
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${flip} 1)">` +
    `<path class="shade" d="M${-L} 1.6H${L}" style="fill:none;stroke-width:2.4;stroke:var(--shade)"/>` +
    `<path class="maceshaft" d="M${-L + 8} 0H${L - 1}"/>` +
    `<path class="macehead" d="M${-L + 9} -1.1L${-L + 6.5} -3.1Q${-L + 2} -4 ${-L + .8} -1.8L${-L - 1.8} 0L${-L + .8} 1.8Q${-L + 2} 4 ${-L + 6.5} 3.1L${-L + 9} 1.1Z"/>` +
    `<path class="macering" d="M${-L + 4} -3.3V3.3M${-L + 15} -1.6V1.6M${-L + 24} -1.6V1.6M${L - 8} -1.6V1.6"/>` +
    `<circle class="macehead" cx="${L}" cy="0" r="1.7"/></g>`;
}

// A person from above: shoulders and head, in the colour of the class given.
export function person(x, y, deg, cls, title = '') {
  return `<g class="who ${cls}" transform="translate(${f(x)} ${f(y)}) rotate(${f(deg)})">${title ? `<title>${title}</title>` : ''}` +
    `<ellipse class="sh" rx="5.2" ry="8"/><circle class="hd" cx="-.8" r="3.7"/></g>`;
}
