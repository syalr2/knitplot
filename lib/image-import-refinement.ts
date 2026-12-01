import type { PaletteColor } from "./chart";

export type ImportResult = { palette: PaletteColor[]; cells: string[][] };
export type PaletteEdit = { hex?: string; mergeInto?: string };

export function refineImageImport(
  source: ImportResult,
  edits: Readonly<Record<string, PaletteEdit>>,
  locked: ReadonlySet<string>,
  cleanSpeckles: boolean,
) {
  const { palette } = source;
  const byId = new Map(palette.map((color) => [color.id, color]));
  const kept = palette.filter((color) => {
    const target = edits[color.id]?.mergeInto;
    return locked.has(color.id) || !target || !byId.has(target);
  });
  const keptIds = new Set(kept.map((color) => color.id));
  const targets = new Map(
    palette.map(({ id }) => {
      let target = id;
      const seen = new Set<string>();
      while (!keptIds.has(target) && !seen.has(target)) {
        seen.add(target);
        target = edits[target]?.mergeInto ?? id;
      }
      return [id, keptIds.has(target) ? target : id];
    }),
  );
  const mapped = source.cells.map((row) =>
    row.map((id) => targets.get(id) ?? id),
  );
  let removedSpeckles = 0;
  const counts: Record<string, number> = {};
  function record(id: string) {
    counts[id] = (counts[id] ?? 0) + 1;
    return id;
  }
  const cells = mapped.map((row, y) =>
    row.map((id, x) => {
      if (!cleanSpeckles || locked.has(id)) return record(id);
      const above = mapped[y - 1];
      const below = mapped[y + 1];
      const neighbour = row[x - 1];
      if (
        neighbour === undefined ||
        neighbour === id ||
        row[x + 1] !== neighbour ||
        above?.[x] !== neighbour ||
        below?.[x] !== neighbour ||
        above[x - 1] === id ||
        above[x + 1] === id ||
        below[x - 1] === id ||
        below[x + 1] === id
      ) {
        return record(id);
      }
      removedSpeckles++;
      return record(neighbour);
    }),
  );
  return {
    palette: kept.map((color) => ({
      ...color,
      hex: locked.has(color.id)
        ? color.hex
        : (edits[color.id]?.hex ?? color.hex),
    })),
    cells,
    counts,
    removedSpeckles,
  };
}
