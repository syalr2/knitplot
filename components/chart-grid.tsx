"use client";

import { PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import type { ChartPoint } from "@/lib/yoke-move-increase";
import {
  cellAspectRatio,
  CellSelection,
  ChartDocument,
  contrastTextColor,
  stitchActionAt,
  stitchActionLabel,
  stitchActionSymbol,
  stitchChartSpan,
  visibleStitchSpan,
  chartCellDisplayColor,
  StitchAction,
  Tool,
} from "@/lib/chart";
import {
  elementSelectionOutline,
  isSelectedCell,
  selectChartElement,
} from "@/lib/chart-element-selection";

type Props = {
  document: ChartDocument;
  fitHeight?: boolean;
  fitHeightRows?: number;
  chartLabel?: string;
  upsideDown?: boolean;
  hideToolHint?: boolean;
  tool?: Tool;
  structureAction?: StitchAction | null;
  selectedColor?: string;
  zoom: number;
  selection?: CellSelection | null;
  selectionMode?: "area" | "element";
  onYarnPick?: (id: string) => void;
  onSelectionChange?: (selection: CellSelection | null) => void;
  onSelectionMove?: (rows: number, columns: number) => void;
  onSelectionResize?: (size: {
    width: number;
    height: number;
    anchor: ChartPoint;
  }) => void;
  onStrokeStart?: () => void;
  onPaint?: (row: number, column: number, flood: boolean) => void;
  yarnOnly?: boolean;
  onStrokeEnd?: () => void;
  onCellPick?: (point: ChartPoint) => void;
  onElementSelect?: (point: ChartPoint) => void;
  onCellPoint?: (point: ChartPoint | null) => void;
  moveTarget?: ChartPoint;
  garmentChart?: boolean;
  sectionBreakRows?: readonly number[];
  canPaint?: (row: number, column: number) => boolean;
};

export function ChartGrid({
  document,
  fitHeight,
  fitHeightRows,
  chartLabel,
  upsideDown = false,
  hideToolHint,
  tool = "pencil",
  structureAction,
  zoom,
  selection,
  selectionMode = "area",
  onYarnPick,
  onSelectionChange,
  onSelectionMove,
  onSelectionResize,
  onStrokeStart,
  onPaint,
  yarnOnly = false,
  onStrokeEnd,
  onCellPick,
  onElementSelect,
  onCellPoint,
  moveTarget,
  garmentChart,
  sectionBreakRows,
  canPaint,
}: Props) {
  const readOnly = !onPaint && !onCellPick;
  const svgRef = useRef<SVGSVGElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!garmentChart || !frameRef.current) return;
    frameRef.current.scrollLeft = frameRef.current.scrollWidth;
    frameRef.current.scrollTop = frameRef.current.scrollHeight;
  }, [garmentChart]);
  const drawing = useRef(false);
  const strokeActive = useRef(false);
  const selecting = useRef(false);
  const selectionStart = useRef<{ row: number; column: number } | null>(null);
  const selectionDrag = useRef<(ChartPoint & { pointerId: number }) | null>(
    null,
  );
  const selectionOverlay = useRef<SVGGElement>(null);
  const resizeDrag = useRef<{
    pointerId: number;
    north: boolean;
    west: boolean;
    fixed: ChartPoint;
  } | null>(null);
  const [resizePreview, setResizePreview] = useState<
    Parameters<NonNullable<Props["onSelectionResize"]>>[0] | null
  >(null);
  const previousCell = useRef("");
  const aspect = cellAspectRatio(document);
  const selectionOutline = useMemo(
    () => selection && elementSelectionOutline(selection, aspect),
    [selection, aspect],
  );
  const palette = new Map(
    document.palette.map((color) => [color.id, color.hex]),
  );
  const columnStep = document.width > 40 ? 10 : 5;
  const showEveryRow = document.height <= 24;
  const chartWidth = document.width * aspect;
  const chartTransform = upsideDown
    ? `translate(${chartWidth},${document.height}) rotate(180)`
    : undefined;

  function pointFromPointer(event: PointerEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    if (!svg) return null;
    const screenMatrix = svg.getScreenCTM();
    if (!screenMatrix) return null;
    const pointer = svg.createSVGPoint();
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    return pointer.matrixTransform(screenMatrix.inverse());
  }

  function cellFromPointer(event: PointerEvent<SVGSVGElement>, limit = false) {
    const local = pointFromPointer(event);
    if (!local) return null;
    const screenColumn = Math.floor(local.x / aspect);
    const screenRow = Math.floor(local.y);
    const column = upsideDown
      ? document.width - 1 - screenColumn
      : screenColumn;
    const row = upsideDown ? document.height - 1 - screenRow : screenRow;
    if (limit)
      return {
        row: Math.max(0, Math.min(row, document.height - 1)),
        column: Math.max(0, Math.min(column, document.width - 1)),
      };
    if (
      row < 0 ||
      row >= document.height ||
      column < 0 ||
      column >= document.width
    )
      return null;
    return { row, column };
  }

  function handlePointerDown(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    const corner =
      event.target instanceof SVGElement
        ? event.target.getAttribute("data-resize-corner")
        : null;
    if (corner && selectionBounds && onSelectionResize) {
      const north = corner.startsWith("n");
      const west = corner.endsWith("w");
      resizeDrag.current = {
        pointerId: event.pointerId,
        north,
        west,
        fixed: {
          row: selectionBounds.row + (north ? selectionBounds.rows : 0),
          column: selectionBounds.column + (west ? selectionBounds.columns : 0),
        },
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    const cell = cellFromPointer(event);
    if (!cell) return;
    if (onSelectionMove) event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    if (onCellPick) {
      onCellPick(cell);
      return;
    }
    if (onYarnPick) {
      if (stitchActionAt(document, cell.row, cell.column) !== "no-stitch")
        onYarnPick(document.cells[cell.row][cell.column]);
      return;
    }
    if (tool === "select") {
      if (
        onSelectionMove &&
        selection &&
        isSelectedCell(selection, cell.row, cell.column)
      ) {
        selectionDrag.current = { ...cell, pointerId: event.pointerId };
        return;
      }
      if (selectionMode === "element") {
        if (onElementSelect) {
          onElementSelect(cell);
          return;
        }
        onSelectionChange?.(
          selectChartElement(document, cell.row, cell.column),
        );
        return;
      }
      selecting.current = true;
      drawing.current = false;
      selectionStart.current = cell;
      onSelectionChange?.({
        startRow: cell.row,
        startColumn: cell.column,
        endRow: cell.row,
        endColumn: cell.column,
      });
      return;
    }
    if (canPaint && !canPaint(cell.row, cell.column)) return;
    onStrokeStart?.();
    strokeActive.current = true;
    const fill = tool === "fill" || tool === "row-fill";
    drawing.current =
      !fill && (!structureAction || stitchChartSpan(structureAction) === 1);
    previousCell.current = `${cell.row}:${cell.column}`;
    onPaint?.(cell.row, cell.column, fill);
  }

  function handlePointerMove(event: PointerEvent<SVGSVGElement>) {
    if (resizeDrag.current) {
      setResizePreview(sizeFromPointer(event));
      return;
    }
    if (onCellPick) {
      if (event.pointerType !== "touch") onCellPoint?.(cellFromPointer(event));
      return;
    }
    if (selectionDrag.current) {
      const offset = dragOffset(event);
      if (offset) {
        event.preventDefault();
        selectionOverlay.current?.setAttribute(
          "transform",
          `translate(${offset.columns * aspect},${offset.rows})`,
        );
      }
      return;
    }
    if (drawing.current || selecting.current) event.preventDefault();
    if (selecting.current && selectionStart.current) {
      const cell = cellFromPointer(event);
      if (!cell) return;
      onSelectionChange?.({
        startRow: selectionStart.current.row,
        startColumn: selectionStart.current.column,
        endRow: cell.row,
        endColumn: cell.column,
      });
      return;
    }
    if (!drawing.current) return;
    const cell = cellFromPointer(event);
    if (!cell) return;
    const key = `${cell.row}:${cell.column}`;
    if (key === previousCell.current) return;
    previousCell.current = key;
    onPaint?.(cell.row, cell.column, false);
  }

  function dragOffset(event: PointerEvent<SVGSVGElement>) {
    const origin = selectionDrag.current;
    if (!origin || origin.pointerId !== event.pointerId || !selectionBounds)
      return null;
    const pointer = cellFromPointer(event, true);
    if (!pointer) return null;
    const { row, column, rows, columns } = selectionBounds;
    return {
      rows: Math.max(
        -row,
        Math.min(pointer.row - origin.row, document.height - row - rows),
      ),
      columns: Math.max(
        -column,
        Math.min(
          pointer.column - origin.column,
          document.width - column - columns,
        ),
      ),
    };
  }

  function endPointerAction(event: PointerEvent<SVGSVGElement>) {
    if (resizeDrag.current?.pointerId === event.pointerId) {
      const size = event.type === "pointerup" ? sizeFromPointer(event) : null;
      resizeDrag.current = null;
      setResizePreview(null);
      if (size) onSelectionResize?.(size);
      return;
    }
    if (selectionDrag.current) {
      if (selectionDrag.current.pointerId !== event.pointerId) return;
      const offset = event.type === "pointerup" ? dragOffset(event) : null;
      selectionDrag.current = null;
      selectionOverlay.current?.removeAttribute("transform");
      if (offset && (offset.rows || offset.columns))
        onSelectionMove?.(offset.rows, offset.columns);
      return;
    }
    const finish = strokeActive.current;
    strokeActive.current = false;
    drawing.current = false;
    selecting.current = false;
    selectionStart.current = null;
    if (finish) onStrokeEnd?.();
  }

  function sizeFromPointer(event: PointerEvent<SVGSVGElement>) {
    const drag = resizeDrag.current;
    const point = pointFromPointer(event);
    if (!drag || !point || drag.pointerId !== event.pointerId) return null;
    const x = Math.round(point.x / aspect);
    const y = Math.round(point.y);
    const col = upsideDown ? document.width - x : x;
    const row = upsideDown ? document.height - y : y;
    const movingColumn = drag.west
      ? Math.max(0, Math.min(col, drag.fixed.column - 1))
      : Math.min(document.width, Math.max(col, drag.fixed.column + 1));
    const movingRow = drag.north
      ? Math.max(0, Math.min(row, drag.fixed.row - 1))
      : Math.min(document.height, Math.max(row, drag.fixed.row + 1));
    return {
      width: Math.abs(movingColumn - drag.fixed.column),
      height: Math.abs(movingRow - drag.fixed.row),
      anchor: {
        row: Math.min(movingRow, drag.fixed.row),
        column: Math.min(movingColumn, drag.fixed.column),
      },
    };
  }

  const selectionBounds = selection
    ? {
        row: Math.min(selection.startRow, selection.endRow),
        column: Math.min(selection.startColumn, selection.endColumn),
        rows: Math.abs(selection.endRow - selection.startRow) + 1,
        columns: Math.abs(selection.endColumn - selection.startColumn) + 1,
      }
    : null;

  return (
    <div
      ref={frameRef}
      className={`chart-frame${readOnly ? " chart-frame-readonly" : ""}${fitHeight ? " chart-frame-compact" : ""}${garmentChart ? " chart-frame-hat" : ""}`}
      data-tour={readOnly ? undefined : "chart-canvas"}
    >
      <div
        className="chart-content"
        style={{
          width:
            garmentChart && !fitHeight
              ? `max(100%, ${Math.round(29 + document.width * 11 * (zoom / 100))}px)`
              : readOnly
                ? `min(${zoom}%, calc(29px + var(--readonly-chart-fit-height, 500px) * ${(document.width * aspect * zoom) / (document.height * 100)}))`
                : fitHeight
                  ? `min(${zoom}%, calc(29px + var(--chart-fit-height) * ${(document.width * aspect * zoom) / ((fitHeightRows ?? document.height) * 100)}))`
                  : `${zoom}%`,
        }}
      >
        <div
          className="chart-column-numbers"
          aria-hidden="true"
          style={{ gridTemplateColumns: `repeat(${document.width}, 1fr)` }}
        >
          {Array.from({ length: document.width }, (_, index) => {
            const number =
              upsideDown !== Boolean(garmentChart)
                ? document.width - index
                : index + 1;
            return (
              <span key={index}>{number % columnStep === 0 ? number : ""}</span>
            );
          })}
        </div>
        <div className="chart-body">
          <div
            className="chart-row-numbers"
            aria-hidden="true"
            style={{
              gridTemplateRows: `repeat(${document.height}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: document.height }, (_, index) => {
              const number = upsideDown ? index + 1 : document.height - index;
              return (
                <span key={index}>
                  {showEveryRow || number % 5 === 0 ? number : ""}
                </span>
              );
            })}
          </div>
          <svg
            ref={svgRef}
            className={onCellPick ? "chart-svg chart-svg-move" : "chart-svg"}
            viewBox={`0 0 ${document.width * aspect} ${document.height}`}
            style={{
              aspectRatio: `${document.width * aspect} / ${document.height}`,
            }}
            role="img"
            data-orientation={upsideDown ? "upside-down" : undefined}
            tabIndex={onSelectionMove ? -1 : undefined}
            aria-label={`${chartLabel ? `${chartLabel}: ` : ""}${document.width} stitch by ${document.height} row colorwork chart`}
            onPointerDown={readOnly ? undefined : handlePointerDown}
            onPointerMove={readOnly ? undefined : handlePointerMove}
            onPointerUp={readOnly ? undefined : endPointerAction}
            onPointerCancel={readOnly ? undefined : endPointerAction}
            onLostPointerCapture={readOnly ? undefined : endPointerAction}
          >
            <g shapeRendering="crispEdges" transform={chartTransform}>
              {document.cells.flatMap((row, rowIndex) =>
                row.map((colorId, columnIndex) => {
                  const action = stitchActionAt(
                    document,
                    rowIndex,
                    columnIndex,
                  );
                  return (
                    <rect
                      key={`${rowIndex}-${columnIndex}`}
                      className={
                        action === "no-stitch" ? "chart-no-stitch" : undefined
                      }
                      x={columnIndex * aspect}
                      y={rowIndex}
                      width={aspect}
                      height="1"
                      fill={chartCellDisplayColor(
                        document,
                        rowIndex,
                        columnIndex,
                        palette.get(colorId),
                      )}
                    />
                  );
                }),
              )}
            </g>
            <g
              className="chart-action-symbols"
              pointerEvents="none"
              transform={chartTransform}
            >
              {document.cells.flatMap((row, rowIndex) =>
                row.map((_, columnIndex) => {
                  const action = stitchActionAt(
                    document,
                    rowIndex,
                    columnIndex,
                  );
                  if (
                    action === "knit" ||
                    (garmentChart && action === "no-stitch")
                  )
                    return null;
                  const span = visibleStitchSpan(
                    document.stitchActions?.[rowIndex],
                    columnIndex,
                  );
                  if (span !== stitchChartSpan(action)) return null;
                  const background = chartCellDisplayColor(
                    document,
                    rowIndex,
                    columnIndex,
                    palette.get(document.cells[rowIndex][columnIndex]),
                  );
                  return (
                    <g key={`${rowIndex}-${columnIndex}`}>
                      {span > 1 && (
                        <rect
                          x={(columnIndex + 0.06) * aspect}
                          y={rowIndex + 0.07}
                          width={(span - 0.12) * aspect}
                          height={0.86}
                          rx={0.08}
                          fill={background}
                          stroke={contrastTextColor(background)}
                          strokeWidth={0.06}
                        />
                      )}
                      <text
                        style={{ fill: contrastTextColor(background) }}
                        x={(columnIndex + span / 2) * aspect}
                        y={rowIndex + 0.69}
                        transform={
                          upsideDown
                            ? `rotate(180 ${(columnIndex + span / 2) * aspect} ${rowIndex + 0.5})`
                            : undefined
                        }
                        textAnchor="middle"
                        fontSize={Math.min(0.48, aspect * span * 0.42)}
                      >
                        {stitchActionSymbol(action)}
                      </text>
                    </g>
                  );
                }),
              )}
            </g>
            <g
              className="grid-lines"
              transform={chartTransform}
              shapeRendering="crispEdges"
              pointerEvents="none"
            >
              {Array.from({ length: document.width + 1 }, (_, column) => (
                <line
                  key={`column-${column}`}
                  x1={column * aspect}
                  x2={column * aspect}
                  y1="0"
                  y2={document.height}
                  className={
                    column % 5 === 0 ? "grid-line grid-line-major" : "grid-line"
                  }
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {Array.from({ length: document.height + 1 }, (_, row) => (
                <line
                  key={`row-${row}`}
                  x1="0"
                  x2={document.width * aspect}
                  y1={row}
                  y2={row}
                  className={
                    sectionBreakRows?.includes(row)
                      ? "grid-line chart-section-break"
                      : row % 5 === 0
                        ? "grid-line grid-line-major"
                        : "grid-line"
                  }
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </g>
            {!readOnly && document.guides.symmetry !== "none" ? (
              <g
                className="symmetry-guide-lines"
                pointerEvents="none"
                transform={chartTransform}
              >
                {document.guides.symmetry === "horizontal" ||
                document.guides.symmetry === "both" ? (
                  <line
                    x1={(document.width * aspect) / 2}
                    x2={(document.width * aspect) / 2}
                    y1="0"
                    y2={document.height}
                    vectorEffect="non-scaling-stroke"
                  />
                ) : null}
                {document.guides.symmetry === "vertical" ||
                document.guides.symmetry === "both" ? (
                  <line
                    x1="0"
                    x2={document.width * aspect}
                    y1={document.height / 2}
                    y2={document.height / 2}
                    vectorEffect="non-scaling-stroke"
                  />
                ) : null}
              </g>
            ) : null}
            {selectionBounds ? (
              <g transform={chartTransform}>
                <g ref={selectionOverlay} pointerEvents="none">
                  {selectionOutline ? (
                    <path
                      className="chart-selection chart-element-selection"
                      d={selectionOutline}
                      vectorEffect="non-scaling-stroke"
                    />
                  ) : (
                    <rect
                      className="chart-selection"
                      x={selectionBounds.column * aspect}
                      y={selectionBounds.row}
                      width={selectionBounds.columns * aspect}
                      height={selectionBounds.rows}
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </g>
                {tool === "select" &&
                  onSelectionResize &&
                  !onCellPick &&
                  !onYarnPick && (
                    <>
                      {resizePreview && (
                        <rect
                          className="chart-resize-preview"
                          x={resizePreview.anchor.column * aspect}
                          y={resizePreview.anchor.row}
                          width={resizePreview.width * aspect}
                          height={resizePreview.height}
                          vectorEffect="non-scaling-stroke"
                          pointerEvents="none"
                        />
                      )}
                      {(["nw", "ne", "sw", "se"] as const).map((corner) => (
                        <circle
                          key={corner}
                          data-resize-corner={corner}
                          className="chart-resize-handle"
                          cx={
                            (selectionBounds.column +
                              (corner.endsWith("w")
                                ? 0.14
                                : selectionBounds.columns - 0.14)) *
                            aspect
                          }
                          cy={
                            selectionBounds.row +
                            (corner.startsWith("n")
                              ? 0.14
                              : selectionBounds.rows - 0.14)
                          }
                          r={Math.min(aspect, 1) * 0.17}
                          vectorEffect="non-scaling-stroke"
                          style={{
                            cursor:
                              corner === "nw" || corner === "se"
                                ? "nwse-resize"
                                : "nesw-resize",
                          }}
                        />
                      ))}
                    </>
                  )}
              </g>
            ) : null}
            {moveTarget ? (
              <rect
                className="chart-increase-target"
                transform={chartTransform}
                x={moveTarget.column * aspect}
                y={moveTarget.row}
                width={aspect}
                height={1}
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
              />
            ) : null}
          </svg>
        </div>
        {!readOnly && !onCellPick && !hideToolHint ? (
          <p className="chart-hint">
            {tool === "select" && selectionMode === "element"
              ? "Click a motif to select its connected stitches. Background stays unselected."
              : structureAction === "knit"
                ? "Click and drag to remove stitch symbols, keeping yarn colours. With Fill, click a connected group of symbols to remove them."
                : structureAction
                  ? stitchChartSpan(structureAction) > 1
                    ? `Click the leftmost of ${stitchChartSpan(structureAction)} cells to place ${stitchActionLabel(structureAction)}.`
                    : tool === "fill"
                      ? `Click an area to fill it with ${stitchActionLabel(structureAction)}.`
                      : `Click and drag to mark cells as ${stitchActionLabel(structureAction)}${document.guides.symmetry !== "none" ? " with live symmetry" : ""}.`
                  : tool === "fill"
                    ? "Click an area to fill its yarn colour. Stitch symbols stay in place."
                    : tool === "select"
                      ? yarnOnly
                        ? "Drag a rectangle to fill, copy, cut, paste or move yarn colours."
                        : "Drag a rectangle to fill, copy, cut, paste, move, or apply a stitch action."
                      : `Click and drag to ${tool === "eraser" ? "erase the yarn colour" : "paint"}${document.guides.symmetry !== "none" ? " with live symmetry" : ""}.`}
            {document.stitchActions && !structureAction && !yarnOnly
              ? " Use Remove stitch to erase symbols without changing yarn colours."
              : ""}
          </p>
        ) : null}
      </div>
    </div>
  );
}
