import { hasCableStitches, type ChartDocument } from "./chart";
import type { KnitProgress } from "./chart-schema";

type Point = { row: number; column: number };
type Repeat = NonNullable<KnitProgress["cableRepeat"]>;

export function canMarkCableRepeat(document: ChartDocument) {
  if (
    document.garment ||
    document.yoke ||
    !hasCableStitches(document.stitchActions)
  )
    return false;
  let yarn: string | undefined;
  return document.cells.every((row, r) =>
    row.every((id, c) => {
      if (document.stitchActions?.[r]?.[c] === "no-stitch") return true;
      yarn ??= id;
      return yarn === id;
    }),
  );
}

export function cableRepeatBetween(first: Point, second: Point): Repeat {
  return {
    startRow: Math.min(first.row, second.row),
    endRow: Math.max(first.row, second.row),
    startColumn: Math.min(first.column, second.column),
    endColumn: Math.max(first.column, second.column),
  };
}

/** Render only the original perimeter; a section edge is not a repeat edge. */
export function cableRepeatPath(
  repeat: Repeat,
  view: { row: number; column: number; height: number; width: number },
  aspect: number,
) {
  const left = repeat.startColumn - view.column;
  const right = repeat.endColumn + 1 - view.column;
  const top = repeat.startRow - view.row;
  const bottom = repeat.endRow + 1 - view.row;
  const x0 = Math.max(0, left) * aspect;
  const x1 = Math.min(view.width, right) * aspect;
  const y0 = Math.max(0, top);
  const y1 = Math.min(view.height, bottom);
  if (x0 >= x1 || y0 >= y1) return "";
  return [
    top >= 0 ? `M${x0} ${y0}H${x1}` : "",
    bottom <= view.height ? `M${x0} ${y1}H${x1}` : "",
    left >= 0 ? `M${x0} ${y0}V${y1}` : "",
    right <= view.width ? `M${x1} ${y0}V${y1}` : "",
  ].join("");
}
