import {
  hasCableStitches,
  rowStitchSteps,
  stitchChartSpan,
  type ChartDocument,
} from "./chart";

export function knitRightToLeft(document: ChartDocument, row: number) {
  return (
    document.instructions.technique !== "duplicate" &&
    (document.instructions.construction === "round" || row % 2 === 1)
  );
}

function columnLimit(columns: number) {
  return Math.max(25, Math.min(200, Math.round(columns)));
}

export function knitColumnSections(width: number, columns: number) {
  const count = Math.ceil(width / columnLimit(columns));
  const size = Math.floor(width / count);
  const remainder = width % count;
  return Array.from({ length: count }, (_, page) => {
    const start = page * size + Math.min(page, remainder);
    return { start, end: start + size + Number(page < remainder) };
  });
}

function cableSafeSections(
  width: number,
  columns: number,
  rows: ReturnType<typeof rowStitchSteps>[],
) {
  const blocked = new Uint8Array(width + 1);
  for (const steps of rows)
    for (const { column, action } of steps)
      for (let c = column + 1; c < column + stitchChartSpan(action); c++)
        blocked[c] = 1;
  const boundaries = Array.from({ length: width + 1 }, (_, c) => c).filter(
    (c) => !blocked[c],
  );
  // Overlapping cables on different rows can force a wider indivisible span.
  // Only relax the requested maximum as much as that span requires.
  const limit = boundaries.reduce(
    (max, end, i) => Math.max(max, end - (boundaries[i - 1] ?? 0)),
    columnLimit(columns),
  );
  const last = boundaries.length - 1;
  const best = Array.from({ length: last + 1 }, () => ({
    count: Infinity,
    cost: Infinity,
    next: last,
  }));
  best[last] = { count: 0, cost: 0, next: last };
  for (let i = last - 1; i >= 0; i--) {
    for (let j = i + 1; j <= last; j++) {
      const size = boundaries[j] - boundaries[i];
      if (size > limit) break;
      const count = best[j].count + 1;
      const cost = best[j].cost + size ** 2;
      // Use the fewest sections, then the most balanced widths. Prefer the
      // larger left-hand section to match the regular balanced split on ties.
      if (
        count < best[i].count ||
        (count === best[i].count && cost <= best[i].cost)
      )
        best[i] = { count, cost, next: j };
    }
  }
  const ranges = [];
  for (let i = 0; i < last; i = best[i].next)
    ranges.push({ start: boundaries[i], end: boundaries[best[i].next] });
  return ranges;
}

export function knitChartPages(document: ChartDocument, columns: number) {
  if (document.width <= columnLimit(columns)) return null;
  const rows = document.cells.map((_, index) => {
    const row = index + 1;
    const steps = rowStitchSteps(document, row);
    if (knitRightToLeft(document, row)) steps.reverse();
    return steps.map((step, i) => ({
      ...step,
      sourceSection: 0,
      sourceStep: i + 1,
    }));
  });
  const ranges = hasCableStitches(document.stitchActions)
    ? cableSafeSections(document.width, columns, rows)
    : knitColumnSections(document.width, columns);
  if (ranges.length === 1) return null;
  return ranges.map(({ start, end }) => ({
    start,
    end,
    document: {
      ...document,
      width: end - start,
      cells: document.cells.map((row) => row.slice(start, end)),
      stitchActions: document.stitchActions?.map((row) =>
        row.slice(start, end),
      ),
      stitchCellColors: document.stitchCellColors?.map((row) =>
        row.slice(start, end),
      ),
    },
    rows: rows.map((steps) => {
      const visible = steps
        .filter((step) => step.column >= start && step.column < end)
        .map((step) => ({ ...step, column: step.column - start }));
      return {
        steps: visible,
        atColumn: new Map(
          visible.flatMap(({ column, action }, i) =>
            Array.from(
              { length: stitchChartSpan(action) },
              (_, offset) => [column + offset, i + 1] as const,
            ),
          ),
        ),
      };
    }),
  }));
}
