import type { CellSelection } from "./chart";
import type { yokeDrawing } from "./yoke-editing";
import { yokeRepeatWidths } from "./yoke-program-state";
import type { YokeProject } from "./yoke-project";
import type { YokeRepeatScope } from "./yoke-repeat-scope";

type Drawing = ReturnType<typeof yokeDrawing>;

function selectionMask(
  points: readonly [number, number][],
): CellSelection | null {
  if (!points.length) return null;
  let startRow = Infinity,
    startColumn = Infinity,
    endRow = -1,
    endColumn = -1;
  for (const [r, c] of points) {
    startRow = Math.min(startRow, r);
    endRow = Math.max(endRow, r);
    startColumn = Math.min(startColumn, c);
    endColumn = Math.max(endColumn, c);
  }
  const mask = Array.from({ length: endRow - startRow + 1 }, () =>
    Array<boolean>(endColumn - startColumn + 1).fill(false),
  );
  for (const [r, c] of points) mask[r - startRow][c - startColumn] = true;
  return { startRow, endRow, startColumn, endColumn, mask };
}

function allowedRepeat(
  scope: YokeRepeatScope,
  active: number,
  section: number,
) {
  return (
    scope === true ||
    (scope === false ? section === active : scope.includes(section))
  );
}

function sectionLookup(project: YokeProject) {
  const sections = yokeRepeatWidths(project).map((widths) =>
    widths.flatMap((width, section) => Array<number>(width).fill(section)),
  );
  return (row: number, column: number): number | undefined =>
    sections[row]?.[column];
}

/** Select yarn on real loops, without selecting gaps or stitch actions. */
export function selectAllYokeYarn(
  project: YokeProject,
  drawing: Drawing,
  scope: YokeRepeatScope,
  active: number,
) {
  const points: [number, number][] = [];
  const sectionAt = sectionLookup(project);
  project.cells.forEach((round, r) =>
    round.forEach((_, c) => {
      const section = sectionAt(r, c);
      if (section === undefined || !allowedRepeat(scope, active, section))
        return;
      if (drawing.repeatScope !== null && section !== drawing.repeatScope)
        return;
      const point = drawing.chartCell(r, c);
      if (drawing.yokeCell(point.row, point.column))
        points.push([point.row, point.column]);
    }),
  );
  return selectionMask(points);
}

/** Flood across neighbouring foreground stitches, including diagonals.
 * Horizontal neighbours are actual loops, so placeholder gaps made by
 * shaping don't break a motif into separate pieces. */
export function selectYokeElement(
  project: YokeProject,
  drawing: Drawing,
  scope: YokeRepeatScope,
  row: number,
  column: number,
): CellSelection | null {
  const origin = drawing.yokeCell(row, column);
  if (!origin) return null;
  const sectionAt = sectionLookup(project);
  const initial = sectionAt(origin.row, origin.column);
  if (initial === undefined) return null;
  const sourceSection: number = initial;
  const { document } = drawing;
  const ground = document.palette[0].hex.toLowerCase();
  const yarns = new Map(
    document.palette.map(({ id, hex }) => [id, hex.toLowerCase()]),
  );
  const seen = new Uint8Array(document.height * document.width);
  const points: [number, number][] = [];
  function visit(r: number, c: number) {
    if (r < 0 || c < 0 || r >= document.height || c >= document.width) return;
    const index = r * document.width + c;
    if (seen[index]) return;
    seen[index] = 1;
    const cell = drawing.yokeCell(r, c);
    if (!cell || yarns.get(document.cells[r][c]) === ground) return;
    const section = sectionAt(cell.row, cell.column);
    if (section === undefined || !allowedRepeat(scope, sourceSection, section))
      return;
    points.push([r, c]);
  }
  visit(row, column);
  for (let i = 0; i < points.length; i++) {
    const [r, c] = points[i];
    for (const dx of [-1, 1])
      for (let x = c + dx; x >= 0 && x < document.width; x += dx)
        if (drawing.yokeCell(r, x)) {
          visit(r, x);
          break;
        }
    for (const dy of [-1, 1])
      for (const dx of [-1, 0, 1]) visit(r + dy, c + dx);
  }
  return selectionMask(points);
}
