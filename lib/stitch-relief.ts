// merino-relief.png contains four stitches across and four rows down.
export const RELIEF_CELLS_PER_SIDE = 4;

/** Soften photographed shadows/highlights on pale swatch yarns, keeping
 * contrast in darker yarns and preserving the stitch geometry. */
export function swatchReliefContrast(red: number, green: number, blue: number) {
  const lightness = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  const t = Math.max(0, Math.min(1, (lightness - 125) / 105));
  return 1 - 0.49 * t * t * (3 - 2 * t);
}

/**
 * Pick from the existing stitch-sized photo crops without imposing the
 * photo sheet's grid on the fabric. Coordinates are in the rendered fabric,
 * including repeat offsets, not the chart cells that supplied the colours.
 */
export function stitchReliefIndex(
  column: number,
  row: number,
  samples: number,
) {
  let hash =
    Math.imul(Math.floor(column) + 1, 0x9e3779b1) ^
    Math.imul(Math.floor(row) + 1, 0x85ebca77);
  hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
  hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b);
  return ((hash ^ (hash >>> 16)) >>> 0) % samples;
}

/**
 * Sample the atlas in continuous stitch coordinates for the sweater photo.
 * Feather only near cell edges, so different crops meet without hard seams.
 */
export function createStitchReliefSampler({
  data,
  width,
  height,
}: {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}) {
  const side = RELIEF_CELLS_PER_SIDE;
  const samples = side * side;
  const feather = 0.12;
  const cellWidth = width / side;
  const cellHeight = height / side;
  function texel(column: number, row: number, x: number, y: number) {
    const sample = stitchReliefIndex(column, row, samples);
    const u = ((sample % side) + x) * cellWidth - 0.5;
    const v = (Math.floor(sample / side) + y) * cellHeight - 0.5;
    let px = Math.floor(u);
    let py = Math.floor(v);
    const fx = u - px;
    const fy = v - py;
    if (px < 0) px += width;
    if (px >= width) px -= width;
    if (py < 0) py += height;
    if (py >= height) py -= height;
    const nextX = px + 1 === width ? 0 : px + 1;
    const nextY = py + 1 === height ? 0 : py + 1;
    const a = data[(py * width + px) * 4];
    const b = data[(nextY * width + px) * 4];
    const top = a + fx * (data[(py * width + nextX) * 4] - a);
    const bottom = b + fx * (data[(nextY * width + nextX) * 4] - b);
    return top + fy * (bottom - top);
  }
  function weight(distance: number) {
    const t = 1 - distance / feather;
    return 0.5 * t * t * (3 - 2 * t);
  }
  const sample = (stitch: number, course: number) => {
    const column = Math.floor(stitch);
    const row = Math.floor(course);
    const x = stitch - column;
    const y = course - row;
    const dx = x < feather ? -1 : x > 1 - feather ? 1 : 0;
    const dy = y < feather ? -1 : y > 1 - feather ? 1 : 0;
    const a = texel(column, row, x, y);
    if (!dx && !dy) return a;
    const wx = dx ? weight(dx < 0 ? x : 1 - x) : 0;
    const wy = dy ? weight(dy < 0 ? y : 1 - y) : 0;
    const top = dx ? a + wx * (texel(column + dx, row, x - dx, y) - a) : a;
    if (!dy) return top;
    const b = texel(column, row + dy, x, y - dy);
    const bottom = dx
      ? b + wx * (texel(column + dx, row + dy, x - dx, y - dy) - b)
      : b;
    return top + wy * (bottom - top);
  };
  // Layouts with overlapping stitch-sized crops already own their edge
  // blending. Read the selected photo cell without feathering twice.
  return Object.assign(sample, { crop: texel });
}
