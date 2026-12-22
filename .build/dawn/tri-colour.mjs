/* The issues tiles' party colours and the spectrum between them.

   The original triad was searched in OKLab for the largest equal distance between all three pairs, with each
   colour held to its name (red 18–32°, blue 245–268°, orange 48–66° in OKLCH hue, enough chroma to read
   as itself) and with white or black text at 4.5:1 or better on it. Equal distance leaves red and
   orange apart in lightness as well as hue: a dark crimson, a mid blue, a light amber.
   ΔE OK, normal vision: 0.383 / 0.382 / 0.382; protanopia 0.401 / 0.420 / 0.327; deuteranopia
   0.331 / 0.365 / 0.397 (Machado 2009, full severity). The site-wide party colours sit 0.31 / 0.10 /
   0.34 apart, red and orange nearly touching.

   A tile is the leader's colour mixed in OKLab with a neutral by the lead over the runner-up, full at
   FULL points. A blend of all three colours by share would run red into blue as purple and a near tie
   into grey-brown, neither of which says who leads; this keeps the hue the leader's and lets depth
   carry the margin, with the figure printed on the tile. */
export const TRIAD = { alp: "#9b0013", lnp: "#3e83fc", onp: "#fea741", grn: "#137c4b" };
export const NEUTRAL = { light: "#ebe4dc", dark: "#34314e" };
export const FULL = 15;
/* black, not the page ink, is the dark text: ink falls to 4.1:1 on some crimson and amber mixes */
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
function fromOklab([L, A, B]) {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.2914855480 * B) ** 3;
  return hex([4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s].map(toGamma));
}
export const deltaE = (a, b) => Math.hypot(...oklab(a).map((v, i) => v - oklab(b)[i]));
export function mix(a, b, t) {
  const p = oklab(a), q = oklab(b);
  return fromOklab(p.map((v, i) => v + (q[i] - v) * t));
}
const luminance = h => rgb(h).map(toLin).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => p - q);
  return (y + 0.05) / (x + 0.05);
}
/* the text colour that reads best on a fill */
export const textOn = fill => contrast(fill, TEXT.light) >= contrast(fill, TEXT.dark) ? TEXT.light : TEXT.dark;
export const depth = gap => Math.min(1, Math.max(0, gap / FULL));
/* a tile's fill and text in each theme */
export function tile(party, gap) {
  const t = depth(gap), light = mix(NEUTRAL.light, TRIAD[party], t), dark = mix(NEUTRAL.dark, TRIAD[party], t);
  return { light, lightText: textOn(light), dark, darkText: textOn(dark) };
}
/* the key's ramps, stepped so no browser's gradient space bends them */
export const ramp = (party, theme, steps = 6) =>
  Array.from({ length: steps }, (_, i) => mix(NEUTRAL[theme], TRIAD[party], i / (steps - 1)));
