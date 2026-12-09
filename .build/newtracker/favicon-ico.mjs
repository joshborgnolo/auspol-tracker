/* ICO's PNG-image form: one directory, then each screenshot's untouched bytes. */
export function icoFromPngs(images) {
  const sorted = [...images].sort((a, b) => a.size - b.size);
  if (!sorted.length || sorted.some(({ size, png }) => size < 1 || size > 256 || !Buffer.isBuffer(png))) {
    throw new Error("favicon ICO: each image needs a 1–256px size and a PNG buffer");
  }
  const header = Buffer.alloc(6 + 16 * sorted.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sorted.length, 4);
  let offset = header.length;
  const parts = [header];
  sorted.forEach(({ size, png }, i) => {
    const at = 6 + 16 * i;
    header[at] = size % 256;
    header[at + 1] = size % 256;
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(png.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    parts.push(png);
    offset += png.length;
  });
  return Buffer.concat(parts, offset);
}
