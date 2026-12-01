/* The site's icon: the sun on its sky that stands beside "auspol tracker" in the
   front pages' bar. It is read out of .build/dawn/template.html, so the logo and
   the tab icon are one drawing. The page repaints the logo's sky by the reader's
   clock; an icon file can't, so it takes the sunrise colours, the stylesheet's
   own :root --lz/--lm/--ll/--lh. */
import fs from "node:fs";

export function sunGlyph() {
  const src = fs.readFileSync(new URL("../dawn/template.html", import.meta.url), "utf8");
  const svg = (src.match(/<svg class="logo"[\s\S]*?<\/svg>/) || [])[0];
  const sky = (src.match(/^:root\{(--lz:[^}]*)\}/m) || [])[1];
  if (!svg || !sky) throw new Error("sun-glyph: the logo or its sunrise colours are gone from dawn/template.html");
  const ink = Object.fromEntries(sky.split(";").filter(Boolean).map((d) => d.split(":")));
  return svg
    .replace(/^<svg [^>]*>/, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">')
    .replace(/style="stop-color:var\((--l[zmlh])\)"/g, (m, k) => {
      if (!ink[k]) throw new Error("sun-glyph: no sunrise colour for " + k);
      return `stop-color="${ink[k]}"`;
    });
}

/* the same sun on a full square of sky, for the raster copy: a home-screen icon
   must be opaque (iOS paints transparency black) and rounds its own corners */
export const squareGlyph = (svg) => {
  const out = svg.replace(/(<clipPath id="lgK">)<circle [^>]*\/>/, '$1<rect width="32" height="32"/>');
  if (out === svg) throw new Error("sun-glyph: the icon's round clip is gone");
  return out;
};
