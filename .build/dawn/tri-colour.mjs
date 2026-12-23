/* The issues tiles' party colours, one set for each theme.

   A tile is the leader's colour mixed in OKLab with the theme's neutral by the lead over the runner-up,
   full at FULL points, so a tile's distance from the neutral is (lead / FULL) times the distance of that
   party's full colour from it. Depth means the same lead for every party only if all four full colours
   sit the same distance from the neutral, and the neutral is a different colour in each theme, so each
   theme has its own set. The first triad (one set for both themes, #9b0013 / #3e83fc / #fea741) was
   spaced equally from each other but not from either neutral: at a full lead it sat 0.52 / 0.36 / 0.19
   from the light neutral and 0.22 / 0.34 / 0.51 from the dark one (ALP / L/NP / ON), so a full Labor lead
   read weaker in dark mode than an 8-point One Nation lead, and the reverse in light mode.

   Each set was searched in OKLab: all four colours exactly the same distance from the neutral (to 0.0002),
   each held to its name in OKLCH hue (red 18–32°, blue 245–268°, orange 48–72°, green 140–170°, with
   chroma enough to read as itself), maximising the smallest gap between the three main parties in normal
   vision while keeping protanopia and deuteranopia gaps at least half that (Machado 2009, full severity).
   The neutrals are near-grey (OKLCH chroma 0.006 light, 0.004 dark); the old dark neutral's navy tint
   (0.051) had leant every faint tile towards L/NP.

   Something had to give. Equal distance from a light neutral holds every colour to mid lightness, and
   from a dark one too, so red and orange, near in hue, can no longer differ much in lightness: the
   ALP–ON gap falls from 0.38 to about 0.2, and under deuteranopia to about 0.08, where the two read
   mostly by lightness. Each tile prints its leader's name, so nobody depends on hue alone. Allowing the
   distances to differ by 15% bought almost nothing in light mode. ΔE OK (ALP–L/NP / ALP–ON / L/NP–ON):
     light, from the neutral 0.318 each: normal 0.351 / 0.190 / 0.311; protanopia 0.226 / 0.093 / 0.299;
       deuteranopia 0.274 / 0.079 / 0.307. Greens to ALP / L/NP / ON 0.353 / 0.262 / 0.188.
     dark, from the neutral 0.326 each: normal 0.337 / 0.217 / 0.295; protanopia 0.287 / 0.199 / 0.285;
       deuteranopia 0.249 / 0.085 / 0.298. Greens 0.378 / 0.219 / 0.207.
   The site-wide party colours are unchanged: these are the tiles' and the gaps panel's only. A blend of
   all three colours by share would run red into blue as purple and a near tie into grey-brown, neither of
   which says who leads; mixing keeps the hue the leader's and lets depth carry the margin, with the
   figure printed on the tile. */
export const TRIAD = {
  light: { alp: "#fe4462", lnp: "#328cf7", onp: "#b17307", grn: "#0ea158" },
  dark: { alp: "#f4014e", lnp: "#7196f9", onp: "#d18a08", grn: "#20b78c" },
};
export const PARTIES = Object.keys(TRIAD.light);
export const NEUTRAL = { light: "#e1ddda", dark: "#47474a" };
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
  const t = depth(gap), light = mix(NEUTRAL.light, TRIAD.light[party], t), dark = mix(NEUTRAL.dark, TRIAD.dark[party], t);
  return { light, lightText: textOn(light), dark, darkText: textOn(dark) };
}
/* the key's ramps, stepped so no browser's gradient space bends them */
export const ramp = (party, theme, steps = 6) =>
  Array.from({ length: steps }, (_, i) => mix(NEUTRAL[theme], TRIAD[theme][party], i / (steps - 1)));
/* the gaps panel's party fills and their text in both themes, as custom properties (--own-alp-l, its
   text --own-alp-lt; -d and -dt dark); the issues page's CSS picks the theme's into --own-alp, --own-alp-t */
export const partyVars = () => ["light", "dark"].flatMap(th => PARTIES.map(k =>
  `--own-${k}-${th[0]}:${TRIAD[th][k]};--own-${k}-${th[0]}t:${textOn(TRIAD[th][k])}`)).join(";");
