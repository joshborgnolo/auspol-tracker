import { inflateSync } from "node:zlib";

// 8-bit, non-interlaced PNG as embedded in ANUpoll's published report.
export function pngPixels(bytes) {
  if (bytes.toString("ascii", 1, 4) !== "PNG") throw new Error("chart image is not a PNG");
  let offset = 8, width, height, bitDepth, colour, interlace;
  const idat = [];
  while (offset < bytes.length) {
    const length = bytes.readUInt32BE(offset), type = bytes.toString("ascii", offset + 4, offset + 8);
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      bitDepth = data[8]; colour = data[9]; interlace = data[12];
    } else if (type === "IDAT") idat.push(data);
    offset += length + 12;
  }
  if (bitDepth !== 8 || !width || !height || interlace !== 0 || !idat.length)
    throw new Error("chart image is not an 8-bit, non-interlaced PNG");
  const channels = ({ 0: 1, 2: 3, 4: 2, 6: 4 })[colour];
  if (!channels) throw new Error("palette PNG needs decoding before confidence-image analysis");
  const bpp = channels, rows = inflateSync(Buffer.concat(idat)), out = Buffer.alloc(width * height * bpp);
  const paeth = (a, b, c) => {
    const p = a + b - c, aa = Math.abs(p - a), bb = Math.abs(p - b), cc = Math.abs(p - c);
    return aa <= bb && aa <= cc ? a : bb <= cc ? b : c;
  };
  for (let y = 0, at = 0; y < height; y++) {
    const filter = rows[at++];
    for (let x = 0; x < bpp * width; x++) {
      const v = rows[at++], left = x >= bpp ? out[y * bpp * width + x - bpp] : 0;
      const above = y ? out[(y - 1) * bpp * width + x] : 0;
      const corner = y && x >= bpp ? out[(y - 1) * bpp * width + x - bpp] : 0;
      const correction = filter === 1 ? left : filter === 2 ? above : filter === 3 ? Math.floor((left + above) / 2)
        : filter === 4 ? paeth(left, above, corner) : 0;
      if (filter > 4) throw new Error("unsupported PNG row filter");
      out[y * bpp * width + x] = (v + correction) & 255;
    }
  }
  return { width, height, channels, pixels: out };
}

export function confidenceFromPlot(png, labels, expectedMean) {
  const { width, height, channels, pixels } = png;
  const at = (x, y) => {
    const i = (Math.round(y) * width + Math.round(x)) * channels;
    return [pixels[i], pixels[i + 1] ?? pixels[i], pixels[i + 2] ?? pixels[i]];
  };
  const redLine = (rgb) => rgb[0] > Math.max(rgb[1] * 1.45, rgb[2] * 1.45) && rgb[0] > 110 && rgb[1] < 160;
  let endX = -1;
  for (let y = 0; y < height; y++) {
    for (let x = Math.floor(width * 0.35); x < width; x++) if (redLine(at(x, y))) endX = Math.max(endX, x);
  }
  if (endX < 0) throw new Error("no current ANUpoll trend point found");
  const lastYs = [];
  for (let x = Math.max(0, endX - 3); x <= endX; x++)
    for (let y = 0; y < height; y++) if (redLine(at(x, y))) lastYs.push(y);
  const endY = lastYs.reduce((a, y) => a + y, 0) / lastYs.length;
  const tickLabels = labels.filter((l) => l.x < 0.12 && /^-?\d+(?:\.\d+)?$/.test(l.text))
    .map((l) => ({ v: Number(l.text), y: (l.y + l.h / 2) * height }))
    .filter((l) => l.v >= 0 && l.v <= 80 && Math.abs(l.y - endY) < height / 2);
  const unique = [...new Map(tickLabels.map((l) => [l.v, l])).values()].sort((a, b) => a.y - b.y);
  if (process.env.ANUPOLL_TRUST_DEBUG) console.error("confidence geometry", { endX, endY, tickLabels, unique, labels });
  if (unique.length < 2) throw new Error("not enough plotted axis labels to calibrate the confidence interval");
  const mx = unique.reduce((a, t) => a + t.v, 0) / unique.length;
  const my = unique.reduce((a, t) => a + t.y, 0) / unique.length;
  const slope = unique.reduce((a, t) => a + (t.v - mx) * (t.y - my), 0) /
    unique.reduce((a, t) => a + (t.y - my) ** 2, 0);
  if (!(slope < 0)) throw new Error("the chart's values must decrease as pixel y increases");
  const maxResidual = Math.max(...unique.map((t) => Math.abs(t.v - (mx + slope * (t.y - my)))));
  if (maxResidual > 1.25) throw new Error("OCR tick labels do not fit a linear confidence scale");

  // ANUpoll's red point has a neutral grey interval stem, unlike the red line.
  // Search just the latest point, where adjacent caps cannot be confused with
  // a label or the axis. The gridlines are much lighter than the CI stem.
  const stems = [];
  for (let x = endX - 4; x <= endX + 4; x++) {
    const ys = [];
    for (let y = Math.max(0, Math.floor(endY - 45)); y < Math.min(height, Math.ceil(endY + 45)); y++) {
      const c = at(x, y), neutral = Math.max(...c) - Math.min(...c) < 24;
      if (neutral && c[0] < 175) ys.push(y);
    }
    if (!ys.length) continue;
    // The coloured estimate line may cover the middle of the neutral stem.
    // Respect its extremes only when they bracket that point; do not join
    // an unrelated fragment elsewhere in the plot.
    const top = Math.min(...ys), bottom = Math.max(...ys);
    if (top <= endY && bottom >= endY) stems.push({ x, top, bottom, count: ys.length });
  }
  if (!stems.length) throw new Error("the last point's confidence stem was not measurable");
  stems.sort((a, b) => Math.abs((a.top + a.bottom) / 2 - endY) - Math.abs((b.top + b.bottom) / 2 - endY) || a.x - b.x);
  const nearest = stems[0];
  if (process.env.ANUPOLL_TRUST_DEBUG) console.error("confidence stem", nearest);
  const top = nearest.top, bottom = nearest.bottom;
  const halfPointSpan = (bottom - top) / 2;
  const centre = (bottom + top) / 2;
  const centreMean = mx + slope * (centre - my);
  if (Math.abs(centreMean - expectedMean) > 0.65)
    throw new Error(`CI centre ${centreMean.toFixed(1)} does not match the printed mean ${expectedMean}`);
  return { ci: Math.round(halfPointSpan * Math.abs(slope) * 10) / 10, centreMean: Math.round(centreMean * 100) / 100, endX, centreHeight: centre, slope, top, bottom };
}
