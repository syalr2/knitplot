import {
  copyStitchCellColors,
  createStitchActions,
  flipGrid,
  mirrorStitchLayers,
  paintStitchCells,
  paintYarnCells,
  rotateGridClockwise,
  stitchActionAt,
  stitchAnchor,
  stitchChartSpan,
  visibleStitchSpan,
  type CellSelection,
  type ChartDocument,
  type StitchAction,
} from "./chart";
import { elementBackground } from "./chart-element-selection";

export type SelectionBlock = {
  cells: string[][];
  stitchActions: StitchAction[][];
  stitchCellColors: (string | null)[][];
  mask?: boolean[][];
};
type SelectionState = {
  document: ChartDocument;
  selection: CellSelection | null;
  backgroundColor?: string;
};
export type SelectionEdit =
  | { type: "cut" }
  | { type: "erase-yarn" }
  | { type: "paste"; block: SelectionBlock; yarnOnly?: boolean }
  | { type: "move"; rows: number; columns: number }
  | {
      type: "resize";
      width: number;
      height: number;
      anchor?: { row: number; column: number };
    }
  | { type: "transform"; transform: "horizontal" | "vertical" | "rotate" }
  | { type: "fill-yarn"; color: string }
  | { type: "fill-stitch"; stitch: StitchAction };

function bounds(selection: CellSelection | null) {
  return (
    selection && {
      ...selection,
      startRow: Math.min(selection.startRow, selection.endRow),
      endRow: Math.max(selection.startRow, selection.endRow),
      startColumn: Math.min(selection.startColumn, selection.endColumn),
      endColumn: Math.max(selection.startColumn, selection.endColumn),
    }
  );
}
export function selectionSize(selection: CellSelection) {
  return {
    width: Math.abs(selection.endColumn - selection.startColumn) + 1,
    height: Math.abs(selection.endRow - selection.startRow) + 1,
  };
}
function inside(document: ChartDocument, area: CellSelection) {
  return (
    area.startRow >= 0 &&
    area.startColumn >= 0 &&
    area.endRow < document.height &&
    area.endColumn < document.width
  );
}
function targets(area: CellSelection) {
  const cells: [number, number][] = [];
  for (let row = area.startRow; row <= area.endRow; row++)
    for (let column = area.startColumn; column <= area.endColumn; column++)
      if (
        !area.mask ||
        area.mask[row - area.startRow]?.[column - area.startColumn]
      )
        cells.push([row, column]);
  return cells;
}
export function copySelectionBlock(
  document: ChartDocument,
  selection: CellSelection | null,
): SelectionBlock | null {
  const area = bounds(selection);
  if (!area || !inside(document, area)) return null;
  return {
    ...(area.mask ? { mask: area.mask.map((row) => [...row]) } : {}),
    cells: document.cells
      .slice(area.startRow, area.endRow + 1)
      .map((row) => row.slice(area.startColumn, area.endColumn + 1)),
    stitchCellColors: copyStitchCellColors(document)
      .slice(area.startRow, area.endRow + 1)
      .map((row) => row.slice(area.startColumn, area.endColumn + 1)),
    stitchActions: Array.from(
      { length: area.endRow - area.startRow + 1 },
      (_, row) =>
        Array.from(
          { length: area.endColumn - area.startColumn + 1 },
          (_, column) => {
            const r = area.startRow + row;
            const c = area.startColumn + column;
            const action = stitchActionAt(document, r, c);
            const span = stitchChartSpan(action);
            return span > 1 &&
              (c + span - 1 > area.endColumn ||
                visibleStitchSpan(document.stitchActions?.[r], c) !== span ||
                (area.mask &&
                  Array.from(
                    { length: span },
                    (_, i) => area.mask?.[row]?.[column + i],
                  ).some((covered) => !covered)))
              ? "knit"
              : action;
          },
        ),
    ),
  };
}
export function canRotateSelection(
  document: ChartDocument,
  selection: CellSelection | null,
) {
  const area = bounds(selection);
  return (
    !!area &&
    inside(document, area) &&
    !targets(area).some(
      ([row, column]) =>
        stitchChartSpan(
          stitchActionAt(
            document,
            row,
            stitchAnchor(document.stitchActions?.[row], column),
          ),
        ) > 1,
    ) &&
    area.startRow + area.endColumn - area.startColumn + 1 <= document.height &&
    area.startColumn + area.endRow - area.startRow + 1 <= document.width
  );
}
function editableLayers(document: ChartDocument) {
  return {
    cells: document.cells.map((row) => [...row]),
    stitchCellColors: copyStitchCellColors(document),
    stitchActions: (
      document.stitchActions ??
      createStitchActions(document.width, document.height)
    ).map((row) => [...row]),
  };
}
function clear(
  layers: SelectionBlock,
  area: CellSelection,
  background: string,
  yarnOnly = false,
) {
  for (const [row, column] of targets(area)) {
    if (yarnOnly && layers.stitchActions[row][column] === "no-stitch") continue;
    layers.cells[row][column] = background;
    layers.stitchCellColors[row][column] = null;
    if (!yarnOnly) {
      const anchor = stitchAnchor(layers.stitchActions[row], column);
      layers.stitchActions[row][anchor] = "knit";
      layers.stitchCellColors[row][anchor] = null;
    }
  }
}
function write(
  layers: SelectionBlock,
  block: SelectionBlock,
  startRow: number,
  startColumn: number,
  yarnOnly: boolean,
) {
  if (!yarnOnly) {
    block.cells.forEach((row, dy) =>
      row.forEach((_, dx) => {
        if (block.mask && !block.mask[dy]?.[dx]) return;
        const line = layers.stitchActions[startRow + dy];
        const column = startColumn + dx;
        if (!line || column >= line.length) return;
        const anchor = stitchAnchor(line, column);
        if (stitchChartSpan(line[anchor]) > 1) {
          line[anchor] = "knit";
          layers.stitchCellColors[startRow + dy][anchor] = null;
        }
      }),
    );
  }
  block.cells.forEach((row, dy) =>
    row.forEach((color, dx) => {
      const y = startRow + dy,
        x = startColumn + dx;
      if (block.mask && !block.mask[dy]?.[dx]) return;
      if (layers.cells[y]?.[x] === undefined) return;
      layers.cells[y][x] = color;
      if (!yarnOnly) {
        const action = block.stitchActions[dy]?.[dx] ?? "knit";
        layers.stitchActions[y][x] =
          x + stitchChartSpan(action) <= layers.stitchActions[y].length
            ? action
            : "knit";
      }
      layers.stitchCellColors[y][x] = yarnOnly
        ? null
        : (block.stitchCellColors[dy]?.[dx] ?? null);
    }),
  );
}

/** Pure document/selection reducer. History, tab ownership and clipboard lifetime stay with the editor. */
export function reduceSelectionEdit(
  state: SelectionState,
  action: SelectionEdit,
): SelectionState {
  const { document } = state;
  const area = bounds(state.selection);
  if (area && !inside(document, area)) return state;
  if (action.type !== "paste" && !area) return state;
  if (action.type === "erase-yarn") {
    const background =
      state.backgroundColor ??
      (area!.mask ? elementBackground(document) : document.palette[0].id);
    return {
      ...state,
      document: paintYarnCells(document, targets(area!), background),
    };
  }
  if (action.type === "fill-yarn" || action.type === "fill-stitch") {
    return {
      document:
        action.type === "fill-yarn"
          ? paintYarnCells(document, targets(area!), action.color)
          : paintStitchCells(document, targets(area!), action.stitch),
      selection: null,
    };
  }
  let selection = state.selection;
  const layers = editableLayers(document);
  const background =
    state.backgroundColor ??
    (area?.mask && action.type !== "paste"
      ? elementBackground(document)
      : document.palette[0].id);
  if (action.type === "cut") clear(layers, area!, background);
  else {
    let startRow = area?.startRow ?? 0,
      startColumn = area?.startColumn ?? 0;
    let block =
      action.type === "paste"
        ? action.block
        : copySelectionBlock(document, area)!;
    if (!block.cells.length || !block.cells[0]?.length) return state;
    if (action.type === "move") {
      startRow += Math.min(
        document.height - 1 - area!.endRow,
        Math.max(-startRow, action.rows),
      );
      startColumn += Math.min(
        document.width - 1 - area!.endColumn,
        Math.max(-startColumn, action.columns),
      );
      if (startRow === area!.startRow && startColumn === area!.startColumn)
        return state;
    }
    if (action.type === "transform") {
      if (action.transform === "rotate" && !canRotateSelection(document, area))
        return state;
      const transform = <T>(grid: T[][]) =>
        action.transform === "rotate"
          ? rotateGridClockwise(grid)
          : flipGrid(grid, action.transform);
      block = {
        cells: transform(block.cells),
        ...(action.transform === "horizontal"
          ? mirrorStitchLayers(block.stitchActions, block.stitchCellColors)
          : {
              stitchActions: transform(block.stitchActions),
              stitchCellColors: transform(block.stitchCellColors),
            }),
        ...(block.mask ? { mask: transform(block.mask) } : {}),
      };
    }
    const resize = action.type === "resize";
    if (resize) {
      const { width, height } = action;
      const previous = selectionSize(area!);
      if (width === previous.width && height === previous.height) return state;
      if (
        !Number.isInteger(width) ||
        !Number.isInteger(height) ||
        width < 1 ||
        height < 1 ||
        width > document.width ||
        height > document.height
      )
        throw new Error("The resized selection must fit within the chart.");

      // Use whole-stitch samples at cell centers: no blended yarns or symbols.
      const sample = <T>(grid: T[][]) =>
        Array.from({ length: height }, (_, r) =>
          Array.from(
            { length: width },
            (_, c) =>
              grid[Math.floor(((r + 0.5) * previous.height) / height)][
                Math.floor(((c + 0.5) * previous.width) / width)
              ],
          ),
        );
      const sourceMask = block.stitchActions.map((row, r) =>
        row.map(
          (stitch, c) =>
            stitch !== "no-stitch" && (block.mask?.[r]?.[c] ?? true),
        ),
      );
      const mask = sample(sourceMask);
      if (!mask.some((row) => row.some(Boolean)))
        throw new Error(
          "That size would remove the whole motif. Try a larger size.",
        );
      startRow =
        action.anchor?.row ??
        Math.min(
          document.height - height,
          Math.max(0, startRow + Math.floor((previous.height - height) / 2)),
        );
      startColumn =
        action.anchor?.column ??
        Math.min(
          document.width - width,
          Math.max(0, startColumn + Math.floor((previous.width - width) / 2)),
        );
      if (
        !Number.isInteger(startRow) ||
        !Number.isInteger(startColumn) ||
        startRow < 0 ||
        startColumn < 0 ||
        startRow + height > document.height ||
        startColumn + width > document.width
      )
        throw new Error("The resized selection must fit within the chart.");
      block = { ...block, cells: sample(block.cells), mask };
      if (
        mask.some((row, r) =>
          row.some(
            (stitch, c) =>
              stitch &&
              stitchActionAt(document, startRow + r, startColumn + c) ===
                "no-stitch",
          ),
        )
      )
        throw new Error(
          "The resized motif would touch a no-stitch cell. Move it first or try a smaller size.",
        );
    }
    if (action.type !== "paste") clear(layers, area!, background, resize);
    write(
      layers,
      block,
      startRow,
      startColumn,
      resize || (action.type === "paste" && !!action.yarnOnly),
    );
    selection = {
      startRow,
      startColumn,
      endRow:
        startRow + Math.min(block.cells.length, document.height - startRow) - 1,
      endColumn:
        startColumn +
        Math.min(block.cells[0].length, document.width - startColumn) -
        1,
      ...(block.mask
        ? {
            mask: block.mask
              .slice(0, document.height - startRow)
              .map((row) => row.slice(0, document.width - startColumn)),
          }
        : {}),
    };
  }
  return {
    document: {
      ...document,
      ...layers,
      stitchActions: layers.stitchActions.some((row) =>
        row.some((stitch) => stitch !== "knit"),
      )
        ? layers.stitchActions
        : undefined,
    },
    selection,
  };
}
