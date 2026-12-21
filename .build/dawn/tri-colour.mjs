/* The issues tiles' three party colours and the three-way spectrum between them.

   The triad was searched in OKLab for the largest equal distance between all three pairs, with each
   colour held to its name (red 18–32°, blue 245–268°, orange 48–66° in OKLCH hue, enough chroma to read
   as itself) and with white or black text at 4.5:1 or better on it. Equal distance leaves red and
   orange apart in lightness as well as hue: a dark crimson, a mid blue, a light amber.
   ΔE OK, normal vision: 0.383 / 0.382 / 0.382; protanopia 0.401 / 0.420 / 0.327; deuteranopia
   0.331 / 0.365 / 0.397 (Machado 2009, full severity). The site-wide party colours sit 0.31 / 0.10 /
   0.34 apart, red and orange nearly touching.

   The spectrum places an issue's three shares in a triangle and turns the point into a colour:
   - zoom: the triangle runs from a three-way tie to one party on 60% and the others on 20% (LO), the
     range issues fall in; a share under LO counts as LO;
   - hue: the direction from the tie, each corner its party's hue, each edge's middle half-way round
     the hue wheel between its two (Labor–Coalition purple, Coalition–One Nation green, Labor–One
     Nation vermilion). A straight OKLab blend of the three would leave the tie a dusky rose, as the
     crimson and amber outweigh the blue, and send a Coalition–One Nation tie to a grey-violet close to
     the Labor–Coalition purple;
   - chroma: the distance from the tie, as a share of the way to the triangle's edge, raised to
     STRETCH (0.7), so a 6-point lead tints visibly while a 2-point one stays near grey; full at the edge;
   - lightness: the three colours' lightness blended by the same weights, grey at a tie.
   Each fill is held inside sRGB by giving up chroma, never hue. */
export const TRIAD = { alp: "#9b0013", lnp: "#3e83fc", onp: "#fea741" };
export const PARTIES = ["alp", "lnp", "onp"];
export const LO = 0.2, STRETCH = 0.7;
const TEXT = { light: "#ffffff", dark: "#000000" };

const toLin = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const toGamma = c => c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(c, 0) ** (1 / 2.4) - 0.055;
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const hex = c => "#" + c.map(v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0")).join("");

export function oklab(h) {
  const [r, g, b] = rgb(h).map(toLin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
function linear([L, A, B]) {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.2914855480 * B) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
}
export const deltaE = (a, b) => Math.hypot(...oklab(a).map((v, i) => v - oklab(b)[i]));
const luminance = h => rgb(h).map(toLin).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => p - q);
  return (y + 0.05) / (x + 0.05);
}
/* the text colour that reads best on a fill; black, not the page ink, which falls short on some fills */
export const textOn = fill => contrast(fill, TEXT.light) >= contrast(fill, TEXT.dark) ? TEXT.light : TEXT.dark;

const LCH = PARTIES.map(k => { const [L, a, b] = oklab(TRIAD[k]); return [L, Math.hypot(a, b), (Math.atan2(b, a) * 180 / Math.PI + 360) % 360]; });
/* hue at the corners, going round the wheel the way the triangle goes round: Labor → Coalition → One
   Nation → Labor, each step the hue falling, 360° in all */
const HUES = [LCH[0][2], LCH[1][2] - 360, LCH[2][2] - 360, LCH[0][2] - 360];
const ANGLE = [90, 210, 330].map(a => a * Math.PI / 180);

/* where three shares (any scale) sit in the zoomed triangle: weights summing to 1 */
export function place(shares) {
  const raw = PARTIES.map(k => Math.max(0, +shares[k] || 0)), t = raw.reduce((a, v) => a + v, 0);
  if (!(t > 0)) return [1 / 3, 1 / 3, 1 / 3];
  const w = raw.map(v => Math.max(0, (v / t - LO) / (1 - 3 * LO))), s = w.reduce((a, v) => a + v, 0);
  return s > 0 ? w.map(v => v / s) : [1 / 3, 1 / 3, 1 / 3];
}
/* a point's colour: weights summing to 1 */
export function colourAt(w) {
  const d = w.map(v => v - 1 / 3), r = Math.min(1, 3 * Math.max(0, ...d.map(v => -v)));
  const rr = r > 0 ? r ** STRETCH : 0, w2 = d.map(v => 1 / 3 + (r > 0 ? v * rr / r : 0));
  const x = w2.reduce((s, v, i) => s + v * Math.cos(ANGLE[i]), 0), y = w2.reduce((s, v, i) => s + v * Math.sin(ANGLE[i]), 0);
  let th = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  if (th < 90) th += 360;
  const seg = Math.min(2, Math.floor((th - 90) / 120)), f = (th - 90 - 120 * seg) / 120;
  const hue = (HUES[seg] + (HUES[seg + 1] - HUES[seg]) * f) * Math.PI / 180;
  const L = w2.reduce((s, v, i) => s + v * LCH[i][0], 0);
  let ch = rr * w2.reduce((s, v, i) => s + v * LCH[i][1], 0), lin = linear([L, ch * Math.cos(hue), ch * Math.sin(hue)]);
  while (ch > 0 && lin.some(v => v < -5e-4 || v > 1 + 5e-4)) { ch = Math.max(0, ch - 0.002); lin = linear([L, ch * Math.cos(hue), ch * Math.sin(hue)]); }
  return hex(lin.map(toGamma));
}
/* an issue's tile: its fill and the text on it */
export function issueColour(shares) {
  const fill = colourAt(place(shares));
  return { fill, text: textOn(fill) };
}
