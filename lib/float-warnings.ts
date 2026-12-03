import { stitchActionAt, type ChartDocument } from "./chart";
import { sockChartPart, sockPartRows } from "./garment-studio";
import { sockPaletteName } from "./palette-colours";

export const defaultFloatLimit = 5;
export const maxFloatLimit = 999;

/** A float spans the stitches between successive uses of the same yarn.
 * One-colour rounds don't imply that any other yarn is carried. */
export function circularFloats<T>(stitches: readonly T[]) {
  const uses = new Map<T, { first: number; last: number; longest: number }>();
  stitches.forEach((yarn, index) => {
    const use = uses.get(yarn);
    if (use) {
      use.longest = Math.max(use.longest, index - use.last - 1);
      use.last = index;
    } else uses.set(yarn, { first: index, last: index, longest: 0 });
  });
  if (uses.size < 2) return [];
  return [...uses].map(([yarn, { first, last, longest }]) => ({
    yarn,
    length: Math.max(longest, stitches.length - 1 - last + first),
  }));
}

export function chartFloatRounds(chart: ChartDocument) {
  const yoke = chart.yoke;
  if (yoke) {
    // Canonical worked rounds, already expanded across all repeats. Unlike
    // the editing grid they contain no synthetic no-stitch spacing.
    return yoke.cells.map((row, index) => ({
      part: "Yoke",
      round: index + 1,
      yarns: circularFloats(row).map(({ yarn, length }) => ({
        id: String(yarn),
        name:
          yoke.paletteNames?.[yarn] ??
          (yarn ? `Colour ${yarn + 1}` : "Background"),
        hex: yoke.palette[yarn],
        length,
      })),
    }));
  }
  if (chart.garment?.kind !== "sock") return [];
  const palette = new Map(
    chart.palette.map((entry, index) => [
      entry.id,
      { name: sockPaletteName(entry, index), hex: entry.hex },
    ]),
  );
  const parts = sockPartRows(chart)
    ? (["leg", "foot"] as const)
    : (["leg"] as const);
  return parts.flatMap((part) => {
    const panel = sockChartPart(chart, part);
    return Array.from({ length: panel.height }, (_, index) => {
      const r = panel.height - 1 - index;
      const row = panel.cells[r].filter(
        (_, c) => stitchActionAt(panel, r, c) !== "no-stitch",
      );
      // Repeating a tile leaves its longest circular gap unchanged.
      return {
        part:
          part === "foot"
            ? "Foot"
            : chart.garment?.footColourwork
              ? "Leg / foot repeat"
              : "Leg",
        round: index + 1,
        yarns: circularFloats(row).map(({ yarn, length }) => ({
          id: yarn,
          ...(palette.get(yarn) ?? { name: yarn, hex: "#000000" }),
          length,
        })),
      };
    });
  });
}
