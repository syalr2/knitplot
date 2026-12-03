import { sockShortRowPairs } from "./garment-studio";

type ShortRowStitch = { column: number; parent: number };

/**
 * Stitch connections around a cuff-down wrap-and-turn heel, before any
 * projection. Node IDs are consecutive: the last leg round starts at 0,
 * followed by the heel rows in working order, then the first foot round.
 * Wrapping a stitch doesn't knit a new loop, so it does not replace its parent.
 */
export function buildSockShortRowTopology(stitches: number) {
  if (!Number.isInteger(stitches) || stitches < 8 || stitches % 2)
    throw new RangeError("A short-row heel needs an even stitch count");

  const heelWidth = stitches / 2;
  const pairCount = sockShortRowPairs(stitches);
  const parents = Array.from({ length: stitches }, (_, i) => i);
  let nextId = stitches;
  const rows: {
    direction: "knit" | "purl";
    phase: "narrow" | "widen";
    firstId: number;
    wrapColumn: number;
    worked: ShortRowStitch[];
  }[] = [];

  function addRow(
    first: number,
    end: number,
    direction: "knit" | "purl",
    phase: "narrow" | "widen",
  ) {
    const firstId = nextId;
    const worked = Array.from({ length: end - first }, (_, i) => {
      const column = direction === "knit" ? first + i : end - 1 - i;
      const parent = parents[column];
      parents[column] = nextId++;
      return { column, parent };
    });
    rows.push({
      direction,
      phase,
      firstId,
      wrapColumn:
        (direction === "knit" ? end : first - 1 + stitches) % stitches,
      worked,
    });
  }

  for (let p = 0; p < pairCount; p++) {
    addRow(p, heelWidth - p - 1, "knit", "narrow");
    addRow(p + 1, heelWidth - p - 1, "purl", "narrow");
  }
  for (let p = pairCount; p > 0; p--) {
    addRow(p, heelWidth - p + 1, "knit", "widen");
    addRow(p - 1, heelWidth - p + 1, "purl", "widen");
  }

  return {
    heelWidth,
    heelRows: rows,
    firstFootId: nextId,
    firstFoot: parents.map((parent, column) => ({ column, parent })),
  };
}
