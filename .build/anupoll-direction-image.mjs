import { pngPixels } from "./anupoll-trust-image.mjs";

const round1 = (v) => Math.round(v * 10) / 10;

/* Figure 4 is a native chart bitmap, but the PDF also carries a blank mask.
   pdftocairo puts the mask first and the visible chart last. */
export function directionPlotFromSvg(svg) {
  const images = [...svg.matchAll(/<image\b[^>]*?xlink:href="data:image\/png;base64,([^"]+)"[^>]*>/g)];
  if (!images.length) throw new Error("the direction figure has no PNG chart");
  const png = Buffer.from(images.at(-1)[1], "base64");
  return { png, decoded: pngPixels(png) };
}

/* Read ANU's printed point centres, without estimating from their CI height.
   Error bars are symmetric around each estimate, so the centre of every
   vertical stem is another reading of that same estimate. */
export function directionFromPlot(png, labels, waveCount) {
  if (!Number.isInteger(waveCount) || waveCount < 2) throw new Error("direction wave count is invalid");
  const { width: W, height: H, channels, pixels } = png;
  const at = (x, y) => {
    const i = (Math.round(y) * W + Math.round(x)) * channels;
    return [pixels[i], pixels[i + 1] ?? pixels[i], pixels[i + 2] ?? pixels[i]];
  };
  const neutral = (c, lo, hi) => Math.max(...c) - Math.min(...c) < 20 && c.reduce((a, v) => a + v, 0) / 3 >= lo && c.reduce((a, v) => a + v, 0) / 3 <= hi;
  const red = (c) => c[0] > 170 && c[1] < 70 && c[2] < 70;
  const series = (c) => red(c) || neutral(c, 0, 100);
  const rows = [];
  for (let y = 4; y < H - 4; y++) {
    let n = 0;
    for (let x = Math.floor(W * 0.07); x < Math.ceil(W * 0.985); x++) if (neutral(at(x, y), 175, 240)) n++;
    if (n > W * 0.55) rows.push(y);
  }
  const groups = [];
  for (const y of rows) {
    if (groups.length && y - groups.at(-1).at(-1) <= 1) groups.at(-1).push(y);
    else groups.push([y]);
  }
  const grid = groups.filter((g) => g[0] > 10 && g.at(-1) < H - 10).map((g) => g.reduce((a, y) => a + y, 0) / g.length);
  if (grid.length !== 10 || grid[0] >= grid.at(-1) || grid.at(-1) - grid[0] < H * 0.65)
    throw new Error(`expected ten 0–90 direction gridlines, found ${grid.length}`);

  const ticks = labels.filter((l) => l.x < 0.12)
    .map((l) => ({ ...l, text: l.text.replace(/o/gi, "0"), y: (l.y + l.h / 2) * H }))
    .filter((l) => /^\d+(?:\.0)?$/.test(l.text) && Number(l.text) % 10 === 0 && Number(l.text) >= 0 && Number(l.text) <= 90)
    .map((l) => ({ ...l, value: Number(l.text), row: grid.map((y, i) => [Math.abs(y - l.y), i]).sort((a, b) => a[0] - b[0])[0][1] }));
  const tickRows = new Map();
  for (const tick of ticks) if (Math.abs(grid[tick.row] - tick.y) < 18 && !tickRows.has(tick.row)) tickRows.set(tick.row, tick.value);
  if (tickRows.size < 5) throw new Error("not enough OCR axis ticks agree with the direction gridlines");
  for (const [row, value] of tickRows) if (value !== 90 - row * 10) throw new Error("the direction chart's y axis is not the expected 0–90 scale");

  const yTop = grid[0], yBottom = grid.at(-1);
  const minY = Math.floor(yTop), maxY = Math.ceil(yBottom);
  let first = -1, last = -1;
  for (let x = Math.floor(W * 0.07); x < Math.floor(W * 0.5); x++) {
    let found = false;
    for (let y = minY; y <= maxY && !found; y++) found = series(at(x, y));
    if (found) { first = x; break; }
  }
  for (let x = Math.ceil(W * 0.99); x > Math.floor(W * 0.55); x--) {
    let found = false;
    for (let y = minY; y <= maxY && !found; y++) found = red(at(x, y));
    if (found) { last = x; break; }
  }
  if (first < 0 || last < 0) throw new Error("the direction trend's endpoints are absent");

  const centre = (candidates) => {
    const counts = candidates.map((x) => {
      let n = 0;
      for (let y = minY; y <= maxY; y++) if (series(at(x, y))) n++;
      return { x, n };
    });
    const top = Math.max(...counts.map((c) => c.n));
    const tied = counts.filter((c) => c.n === top);
    return tied.reduce((a, c) => a + c.x, 0) / tied.length;
  };
  const x0 = centre(Array.from({ length: 20 }, (_, i) => first + i));
  const x1 = centre(Array.from({ length: 21 }, (_, i) => last - 20 + i));
  if (!(x1 - x0 > W * 0.65)) throw new Error("the direction trend's stem centres are implausible");

  const values = [];
  for (let i = 0; i < waveCount; i++) {
    const x = x0 + (x1 - x0) * i / (waveCount - 1), ys = [];
    for (let xx = Math.round(x) - 1; xx <= Math.round(x) + 1; xx++)
      for (let y = minY; y <= maxY; y++) if (series(at(xx, y))) ys.push(y);
    if (!ys.length) throw new Error(`direction wave ${i + 1} has no point or confidence stem`);
    const y = (Math.min(...ys) + Math.max(...ys)) / 2;
    values.push({ x, y, raw: 90 * (yBottom - y) / (yBottom - yTop), value: round1(Math.max(0, Math.min(100, 90 * (yBottom - y) / (yBottom - yTop)))) });
  }
  return { values, grid, tickRows: Object.fromEntries(tickRows), x0, x1, yTop, yBottom };
}
