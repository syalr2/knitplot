import type { ChartDocument } from "./chart";
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) || Array.isArray(b))
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, i) => same(item, b[i]))
    );
  const left = Object.entries(a).filter(([, value]) => value !== undefined);
  const right = b as Record<string, unknown>;
  return (
    left.length ===
      Object.values(right).filter((v) => v !== undefined).length &&
    left.every(([key, value]) => same(value, right[key]))
  );
}
/** Compared locally after an intentional edit, never serialized to analytics.
 * Name, gauge, guides, selection and preview refresh aren't chart edits. */
export function chartDesignChanged(a: ChartDocument, b: ChartDocument) {
  return (
    a.width !== b.width ||
    a.height !== b.height ||
    !same(a.cells, b.cells) ||
    !same(a.palette, b.palette) ||
    !same(a.stitchActions, b.stitchActions) ||
    !same(a.stitchCellColors, b.stitchCellColors) ||
    !same(a.stitchColors, b.stitchColors) ||
    !same(a.garment?.crownColours, b.garment?.crownColours) ||
    !same(a.yoke?.palette, b.yoke?.palette) ||
    !same(a.yoke?.stitchColors, b.yoke?.stitchColors) ||
    !same(a.yoke?.program, b.yoke?.program) ||
    !same(a.yoke?.cells, b.yoke?.cells)
  );
}
