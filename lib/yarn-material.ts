import { RELIEF_CELLS_PER_SIDE } from "./stitch-relief";

export const knitTextures = ["wool", "mohair"] as const;
export type KnitTexture = (typeof knitTextures)[number];
export const defaultKnitTexture: KnitTexture = "wool";
export const knitTextureLabels: Record<KnitTexture, string> = {
  wool: "Less fuzzy",
  mohair: "More fuzzy",
};

type Relief = {
  data: Uint8ClampedArray;
  width: number;
  height: number;
};

const materials = {
  wool: {
    body: 1.04,
    detail: 1.55,
    fibres: 20,
    length: 0.28,
    curl: 0.04,
    light: 12,
    spread: 0.85,
  },
  mohair: {
    body: 0.94,
    detail: 0.72,
    fibres: 25,
    length: 1.28,
    curl: 0.33,
    light: 41,
    spread: 0.82,
  },
} satisfies Record<KnitTexture, Record<string, number>>;

function randomSequence(seed: number) {
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 2 ** 32;
  };
}

/** Curves in stitch units, anchored on a yarn leg, never the cell grid.
 * Keep the pattern stable and vary it with the same tile as the yarn photo. */
export function mohairFlyaways(column: number, row: number, purl: boolean) {
  const next = randomSequence(0x67c421d3 ^ ((column + 17 * row) * 0x45d9f3b));
  return Array.from({ length: 6 + Math.floor(next() * 6) }, () => {
    const side = next() < 0.5 ? -1 : 1;
    const y = purl ? 0.63 + (next() - 0.5) * 0.15 : 0.1 + next() * 0.78;
    const x = purl
      ? 0.19 + next() * 0.62
      : 0.5 + side * (0.28 - y * 0.18 + (next() - 0.5) * 0.11);
    const length = 0.38 + next() ** 1.4 * 1.26;
    const angle = (next() - 0.52) * 2.65;
    const dx = side * length * Math.cos(angle);
    const dy = length * Math.sin(angle);
    const curl = (next() - 0.5) * 0.88;
    return {
      x,
      y,
      cx: x + dx * 0.42 - dy * curl,
      cy: y + dy * 0.35 + dx * curl,
      tx: x + dx,
      ty: y + dy,
      bright: next() > 0.25,
      alpha: 0.29 + next() * 0.4,
    };
  });
}

/** Lift highlights relative to the fibre's yarn rather than painting white lint. */
export function mohairFibreColour(
  colour: readonly [number, number, number],
  bright: boolean,
) {
  return colour.map((channel) =>
    Math.round(bright ? channel + (255 - channel) * 0.28 : channel * 0.63),
  );
}

/** Build a neutral material once per atlas, without moving the photographed
 * stitch centres. The renderer continues to own colour, gauge and geometry. */
export function makeYarnRelief(
  { data, width, height }: Relief,
  texture: KnitTexture,
): Relief {
  const material = materials[texture];
  const wrap = (i: number, size: number) => ((i % size) + size) % size;
  const at = (x: number, y: number) => wrap(y, height) * width + wrap(x, width);
  const value = (x: number, y: number) => data[at(x, y) * 4];
  const relief = new Float32Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const base = value(x, y);
      const fine =
        (4 * base +
          value(x - 2, y) +
          value(x + 2, y) +
          value(x, y - 2) +
          value(x, y + 2)) /
        8;
      relief[y * width + x] =
        128 + (fine - 128) * material.body + (base - fine) * material.detail;
    }

  const cellW = width / RELIEF_CELLS_PER_SIDE;
  const cellH = height / RELIEF_CELLS_PER_SIDE;
  const cellSize = Math.min(cellW, cellH);
  const next = randomSequence(0x48d2173b);
  const brush = cellSize / 75;
  const radius = Math.max(0.6, brush * material.spread);
  const radiusSquared = radius ** 2;
  for (let col = 0; col < RELIEF_CELLS_PER_SIDE; col++)
    for (let row = 0; row < RELIEF_CELLS_PER_SIDE; row++)
      for (let f = 0; f < material.fibres; f++) {
        const u = next();
        const x0 = (col + u) * cellW;
        const y0 = (row + next()) * cellH;
        // Align spun fibres with the two arms of the knit V. Loftier
        // materials drift across the strand and lose a little definition.
        const angle =
          Math.PI / 2 +
          (u < 0.5 ? -0.42 : 0.42) +
          (next() - 0.5) * (texture === "wool" ? 0.48 : 2.5);
        const length = cellSize * material.length * (0.35 + next() * 0.65);
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        const bend = cellW * material.curl * (next() - 0.5);
        const brightness =
          material.light * (0.45 + next() * 0.55) * (next() < 0.69 ? 1 : -0.8);
        const samples = Math.max(2, Math.ceil(length / Math.max(0.65, radius)));
        for (let step = 1; step < samples; step++) {
          const t = step / samples;
          const arc = Math.sin(Math.PI * t) * bend;
          const amount = brightness * Math.sin(Math.PI * t) * 0.62;
          const x = x0 + length * t * dx - arc * dy;
          const y = y0 + length * t * dy + arc * dx;
          for (let sy = Math.ceil(y - radius); sy <= y + radius; sy++)
            for (let sx = Math.ceil(x - radius); sx <= x + radius; sx++) {
              const distance = ((sx - x) ** 2 + (sy - y) ** 2) / radiusSquared;
              if (distance < 1) relief[at(sx, sy)] += amount * (1 - distance);
            }
        }
      }

  const output = new Uint8ClampedArray(data.length);
  for (let i = 0; i < relief.length; i++) {
    const p = i * 4;
    output[p] = output[p + 1] = output[p + 2] = relief[i];
    output[p + 3] = data[p + 3];
  }
  return { data: output, width, height };
}
