"use client";
import { useState, type ReactNode } from "react";
import type { ChartDocument } from "@/lib/chart";
import type { ChartClipboard } from "@/lib/chart-clipboard";
import { calculateYokeTargets, type YokeMeasurements } from "@/lib/yoke-plan";
import { type YokeProject } from "@/lib/yoke-project";
import { yokeDocument } from "@/lib/yoke-document";
import type { YokeView } from "@/lib/yoke-layout";
import { ColourPalettePanel } from "./colour-palette-panel";
import { YokeCanvas } from "./yoke-canvas";
import { YokeStandardChart } from "./yoke-standard-chart";
import { DrawingOrientationButton } from "./drawing-orientation-button";
import { yokeDrawing } from "@/lib/yoke-editing";
import { YokeGaugePanel } from "./yoke-gauge-panel";
import { YokePlanDialog } from "./yoke-plan-dialog";
import { useYokeTools } from "./use-yoke-tools";
import { useChartEditorShortcuts } from "./use-chart-editor-shortcuts";
import { selectAllYokeYarn, selectYokeElement } from "@/lib/yoke-selection";
import { YokeChartZoom, YokeDrawingTools } from "./yoke-drawing-tools";
import { StudioChartStack } from "./studio-chart-stack";
import { ChartBarActions } from "./chart-bar-actions";
import { YokeRepeatControls } from "./yoke-repeat-controls";
import { StitchPalettePanel } from "./stitch-palette-panel";
import { useYokeStitches, type YokeStitchDraft } from "./use-yoke-stitches";
import { YokeStitchRevisionDialog } from "./yoke-stitch-revision-dialog";
import { withYokeProgram } from "@/lib/yoke-program-state";
import { useYokeIncreaseMove } from "./use-yoke-increase-move";
import { MAX_PALETTE_COLOURS, nextPaletteColour } from "@/lib/palette-colours";
import {
  isTallNarrowChart,
  canPlaceYokeChartBesidePreview,
} from "@/lib/compact-chart";

export function YokeEditor({
  document,
  onChange,
  onDrawingEdit,
  onCreate,
  onStrokeStart,
  undo,
  redo,
  canUndo,
  canRedo,
  tabsFull,
  view,
  onViewChange,
  upsideDown = false,
  onFlipView,
  tabId = "yoke",
  clipboard,
  onClipboardChange,
  stitchDraft,
  onStitchDraftChange,
  keyboardEnabled = true,
  children,
  sidebarExtra,
}: {
  stitchDraft: YokeStitchDraft;
  onStitchDraftChange: (next: YokeStitchDraft) => void;
  keyboardEnabled?: boolean;
  view: YokeView;
  onViewChange: (view: YokeView) => void;
  upsideDown?: boolean;
  onFlipView?: () => void;
  tabId?: string;
  clipboard?: ChartClipboard | null;
  onClipboardChange?: (clipboard: ChartClipboard) => void;
  document: ChartDocument;
  onChange: (document: ChartDocument) => void;
  onDrawingEdit: () => void;
  onCreate: (document: ChartDocument) => boolean;
  children?: ReactNode;
  sidebarExtra?: ReactNode;
  onStrokeStart: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  tabsFull: boolean;
}) {
  const project = document.yoke!;
  const target = calculateYokeTargets(project.measurements);
  function setView(next: YokeView) {
    tools.setSelection(null);
    setPickingYarn(false);
    if (next !== "chart" && tools.tool === "move-increase")
      tools.setTool("pencil");
    onViewChange(next);
  }
  const [selected, setSelected] = useState("yarn-1");
  const [selectionMode, setSelectionMode] = useState<"area" | "element">(
    "area",
  );
  const [pickingYarn, setPickingYarn] = useState(false);
  const tools = useYokeTools(
    project,
    view,
    changeDrawing,
    stitchDraft.edits.length > 0,
    { tabId, clipboard, onCopy: onClipboardChange },
  );
  const stitches = useYokeStitches(
    document,
    tools.drawing,
    tools.scope,
    onChange,
    onStrokeStart,
    stitchDraft,
    onStitchDraftChange,
    onDrawingEdit,
  );
  const floatingDrawing = tools.floating
    ? yokeDrawing(tools.floating.project, tools.drawing.repeatScope).document
    : null;
  function beginStroke() {
    if (stitches.action) stitches.begin();
    else onStrokeStart();
  }
  function selectStitch(action: import("@/lib/chart").StitchAction) {
    stitches.select(action);
    if (tools.tool === "eraser" || tools.tool === "move-increase")
      tools.setTool("pencil");
  }
  const [otherZoom, setOtherZoom] = useState(100);
  const [repeatZoom, setRepeatZoom] = useState(100);
  const [chartZoom, setChartZoom] = useState(100);
  const zoom =
    view === "chart" ? chartZoom : view === "repeat" ? repeatZoom : otherZoom;
  const setZoom =
    view === "chart"
      ? setChartZoom
      : view === "repeat"
        ? setRepeatZoom
        : setOtherZoom;
  const [repeatSideways, setRepeatSideways] = useState(false);
  const [chartSideways, setChartSideways] = useState(false);
  const sideways = view === "chart" ? chartSideways : repeatSideways;
  const setSideways = view === "chart" ? setChartSideways : setRepeatSideways;
  const [repeatFitRequest, setRepeatFitRequest] = useState(0);
  const [chartFitRequest, setChartFitRequest] = useState(1);
  const fitRequest = view === "chart" ? chartFitRequest : repeatFitRequest;
  const setFitRequest =
    view === "chart" ? setChartFitRequest : setRepeatFitRequest;
  const narrowChart = isTallNarrowChart(tools.drawing.document);
  const sidePreview =
    view === "chart"
      ? canPlaceYokeChartBesidePreview(tools.drawing.document, sideways)
      : view === "repeat" && narrowChart && !sideways;
  const visibleZoom = zoom;
  const [planning, setPlanning] = useState<{
    measurements?: YokeMeasurements;
  } | null>(null);
  const color = Math.min(
    project.palette.length - 1,
    Number(selected.replace("yarn-", "")) || 0,
  );
  function change(next: YokeProject, remember = true) {
    if (remember) onStrokeStart();
    onChange(yokeDocument(next, document.name));
  }
  function changeDrawing(next: YokeProject, remember = true) {
    change(next, remember);
    onDrawingEdit();
  }
  const moveIncreaseUnavailable =
    view !== "chart"
      ? "Switch to Standard chart to move increases."
      : stitches.draft.edits.length
        ? "Apply or discard pending shaping changes first."
        : undefined;
  const moving = tools.tool === "move-increase";
  const move = useYokeIncreaseMove(
    project,
    tools.repeat,
    tools.scope,
    moving && !moveIncreaseUnavailable,
    changeDrawing,
  );
  function chooseTool(tool: typeof tools.tool) {
    setPickingYarn(false);
    if (tool !== "select") tools.setSelection(null);
    if (tool === "eraser" || tool === "move-increase") stitches.setAction(null);
    tools.setTool(tool);
  }
  function pickYarn(id: string) {
    setSelected(id);
    stitches.setAction(null);
    stitches.setPicker(false);
    setPickingYarn(false);
  }
  function selectElement(point: { row: number; column: number }) {
    tools.setSelection(
      selectYokeElement(
        project,
        tools.drawing,
        tools.scope,
        point.row,
        point.column,
      ),
    );
  }
  function history(step: "undo" | "redo") {
    tools.setSelection(null);
    if (step === "undo") undo();
    else redo();
  }
  function moveSelectionInView(rows: number, columns: number, distance = 1) {
    const direction = upsideDown ? -1 : 1;
    tools.nudgeSelection(
      (view === "chart" && sideways ? columns : rows) * direction,
      (view === "chart" && sideways ? -rows : columns) * direction,
      distance,
    );
  }
  useChartEditorShortcuts(keyboardEnabled, (event) => {
    const key = event.key.toLowerCase();
    if (event.metaKey || event.ctrlKey) {
      if (key === "z" || key === "y") {
        history(key === "y" || event.shiftKey ? "redo" : "undo");
        return true;
      }
      if (event.shiftKey) return false;
      if (key === "a") {
        chooseTool("select");
        setSelectionMode("area");
        tools.setSelection(
          selectAllYokeYarn(project, tools.drawing, tools.scope, tools.repeat),
        );
        return true;
      }
      if (
        (key === "c" || key === "x") &&
        tools.selection &&
        !window.getSelection()?.toString()
      ) {
        if (key === "c") tools.copy();
        else tools.cut();
        return true;
      }
      if (key === "v" && tools.clipboard) {
        tools.paste();
        chooseTool("select");
        return true;
      }
      return false;
    }
    if (key === "escape") {
      if (pickingYarn) setPickingYarn(false);
      else if (moving) chooseTool("pencil");
      else if (tools.selection) tools.setSelection(null);
      else return false;
      return true;
    }
    if (key === "[" || key === "]") {
      const count = project.palette.length;
      pickYarn(`yarn-${(color + (key === "]" ? 1 : -1) + count) % count}`);
      return true;
    }
    switch (key) {
      case "d":
      case "f":
      case "e":
      case "s":
        chooseTool(
          ({ d: "pencil", f: "fill", e: "eraser", s: "select" } as const)[key],
        );
        return true;
      case "i":
        if (!event.repeat) {
          if (moving) chooseTool("pencil");
          setPickingYarn(!pickingYarn);
        }
        return true;
      case "+":
      case "=":
      case "-":
        setZoom(
          Math.max(1, Math.min(400, visibleZoom + (key === "-" ? -50 : 50))),
        );
        return true;
      case "0":
        setZoom(100);
        return true;
    }
    if (!tools.selection) return false;
    if (key === "delete" || key === "backspace") {
      tools.edit({ type: "erase-yarn" });
      return true;
    }
    const distance = event.shiftKey ? 5 : 1;
    switch (key) {
      case "arrowup":
        moveSelectionInView(-1, 0, distance);
        return true;
      case "arrowdown":
        moveSelectionInView(1, 0, distance);
        return true;
      case "arrowleft":
        moveSelectionInView(0, -1, distance);
        return true;
      case "arrowright":
        moveSelectionInView(0, 1, distance);
        return true;
      default:
        return false;
    }
  });
  const selectingElement =
    tools.tool === "select" && selectionMode === "element";
  return (
    <>
      <aside className="sidebar panel">
        <ColourPalettePanel
          document={document}
          selectedColor={`yarn-${color}`}
          structureAction={stitches.action}
          setSelectedColor={setSelected}
          setStructureAction={stitches.setAction}
          setStitchPickerOpen={stitches.setPicker}
          addColor={() => {
            if (project.palette.length >= MAX_PALETTE_COLOURS) return;
            change({
              ...project,
              palette: [...project.palette, nextPaletteColour(project.palette)],
            });
          }}
          changePaletteColor={(id, hex) =>
            changeDrawing({
              ...project,
              palette: project.palette.map((old, i) =>
                id === `yarn-${i}` ? hex : old,
              ),
            })
          }
          renameColor={(id, name) => {
            const paletteNames = project.palette.map((_, i) =>
              id === `yarn-${i}`
                ? (name ?? null)
                : (project.paletteNames?.[i] ?? null),
            );
            change({
              ...project,
              paletteNames: paletteNames.some(Boolean)
                ? paletteNames
                : undefined,
            });
          }}
          removeColor={(id) => {
            const index = Number(id.replace("yarn-", ""));
            const palette = project.palette.filter((_, i) => i !== index);
            const paletteNames = project.paletteNames?.filter(
              (_, i) => i !== index,
            );
            if (project.program) {
              const program = structuredClone(project.program);
              program.rounds.forEach((round) =>
                round.forEach((ops) =>
                  ops.forEach((op) => {
                    op.color =
                      op.color === index
                        ? 0
                        : op.color > index
                          ? op.color - 1
                          : op.color;
                  }),
                ),
              );
              changeDrawing(
                withYokeProgram({ ...project, palette, paletteNames }, program),
              );
            } else
              changeDrawing({
                ...project,
                palette,
                paletteNames,
                cells: project.cells.map((row) =>
                  row.map((c) => (c === index ? 0 : c > index ? c - 1 : c)),
                ),
              });
          }}
        />
        <StitchPalettePanel
          document={document}
          structureAction={stitches.action}
          stitchPickerOpen={stitches.picker}
          stitchPalette={stitches.palette}
          setStructureAction={stitches.setAction}
          setStitchPickerOpen={stitches.setPicker}
          addStitchToPalette={(action) => {
            stitches.add(action);
            if (tools.tool === "eraser") tools.setTool("pencil");
          }}
          selectStitchAction={selectStitch}
          changeStitchColor={(action, hex) => stitches.changeColor(action, hex)}
          removeStitchFromPalette={stitches.remove}
          resetStitchColor={(action) => stitches.changeColor(action)}
        />
        <details className="settings-group" open>
          <summary>
            Yoke plan <span aria-hidden="true">⌄</span>
          </summary>
          <div className="settings-content studio-plan-summary">
            <p>
              {project.program
                ? project.program.startingCounts.reduce((a, b) => a + b, 0)
                : target.neck}{" "}
              → {project.cells.at(-1)!.length} stitches
            </p>
            <p>
              {target.rounds} rounds · {project.measurements.repeats} repeats
            </p>
            <p>
              {target.actualDepth.toFixed(1)} {project.measurements.unit} deep ·{" "}
              {target.shortRowPairs} short-row pairs
            </p>
            <button
              className="secondary-button sidebar-action"
              onClick={() => setPlanning({})}
            >
              Edit shaping
            </button>
          </div>
        </details>
        {sidebarExtra}
        <YokeGaugePanel
          key={JSON.stringify(project.measurements)}
          document={document}
          onChange={(next) => {
            onStrokeStart();
            onChange(next);
          }}
          onRecalculate={(measurements) => setPlanning({ measurements })}
        />
      </aside>
      <StudioChartStack
        className={`chart-stack${sidePreview ? " chart-stack--side-preview" : ""}`}
      >
        <section className="editor panel yoke-editor-panel">
          <div className="chart-editor-controls">
            <YokeDrawingTools
              tools={tools}
              moveIncreaseUnavailable={moveIncreaseUnavailable}
              color={color}
              onErase={() => stitches.setAction(null)}
              selectionMode={selectionMode}
              onSelectionMode={(mode) => {
                if (mode !== selectionMode) tools.setSelection(null);
                setSelectionMode(mode);
              }}
              onToolChange={chooseTool}
              onMoveSelection={moveSelectionInView}
              selectionLabel={
                stitches.action ? `Apply ${stitches.label}` : undefined
              }
              onFillSelection={
                stitches.action
                  ? () => stitches.applySelection(tools.selection)
                  : undefined
              }
            />
            {pickingYarn ? (
              <p className="yoke-edit-note" role="status">
                Click a stitch to pick its yarn colour. Press Esc to cancel.
              </p>
            ) : null}
            <div className="chart-editor-view-controls">
              <div
                className="yoke-view-tabs"
                data-tour="yoke-views"
                role="group"
                aria-label="Yoke drawing view"
              >
                <div
                  className="tool-group"
                  role="group"
                  aria-label="Yoke views"
                >
                  {(
                    [
                      ["chart", "Chart", "Standard chart"],
                      ["repeat", "Repeat", "One repeat"],
                      ["front", "Half", "Half yoke"],
                      ["whole", "Whole", "Whole yoke"],
                    ] as const
                  ).map(([value, label, fullLabel]) => (
                    <button
                      key={value}
                      aria-label={fullLabel}
                      title={fullLabel}
                      className={
                        view === value || (value === "front" && view === "back")
                          ? "active"
                          : ""
                      }
                      aria-pressed={
                        view === value || (value === "front" && view === "back")
                      }
                      onClick={() => setView(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {view === "front" || view === "back" ? (
                  <select
                    aria-label="Half-yoke side"
                    value={view}
                    onChange={(event) =>
                      setView(event.target.value as "front" | "back")
                    }
                  >
                    <option value="front">Front-facing half</option>
                    <option value="back">Back-facing half</option>
                  </select>
                ) : null}
                {view === "repeat" || view === "chart" ? (
                  <div className="yoke-repeat-navigation">
                    <div
                      className="tool-group"
                      role="group"
                      aria-label={
                        view === "chart"
                          ? "Chart orientation"
                          : "Repeat orientation"
                      }
                    >
                      <button
                        className={!sideways ? "active" : ""}
                        aria-pressed={!sideways}
                        onClick={() => {
                          setSideways(false);
                          setFitRequest((value) => value + 1);
                        }}
                      >
                        Upright
                      </button>
                      <button
                        className={sideways ? "active" : ""}
                        aria-pressed={sideways}
                        onClick={() => {
                          setSideways(true);
                          setFitRequest((value) => value + 1);
                        }}
                      >
                        Sideways
                      </button>
                    </div>
                    <button
                      className="secondary-button"
                      aria-label={
                        view === "chart"
                          ? "Fit whole chart"
                          : "Fit whole repeat"
                      }
                      title={
                        view === "chart"
                          ? "Fit whole chart"
                          : "Fit whole repeat"
                      }
                      onClick={() => setFitRequest((value) => value + 1)}
                    >
                      Fit
                    </button>
                  </div>
                ) : null}
              </div>
              <YokeRepeatControls
                count={project.measurements.repeats}
                tools={tools}
              />
            </div>
            {moving && (moveIncreaseUnavailable || move.source) ? (
              <div className="increase-move-hint">
                <span className="yoke-hint">
                  {moveIncreaseUnavailable ??
                    "Point at a cell to preview, then click to place."}
                </span>
                {move.source ? (
                  <button onClick={move.cancel}>Cancel move</button>
                ) : null}
                {move.source ? (
                  <button disabled={!move.chart} onClick={move.apply}>
                    Apply move
                  </button>
                ) : null}
              </div>
            ) : null}
            {move.error ? (
              <p className="error-message increase-move-hint" role="alert">
                {move.error}
              </p>
            ) : null}
            {stitches.error ? <p role="alert">{stitches.error}</p> : null}
            {tools.error ? (
              <p role="alert" className="error-message">
                {tools.error}
              </p>
            ) : null}
            {stitches.draft.edits.length || stitches.draft.future.length ? (
              <div
                className="yoke-pending-shaping"
                role="region"
                aria-label="Pending shaping changes"
              >
                <span>
                  {stitches.draft.edits.length} pending shaping edits · not
                  applied yet
                </span>
                <button
                  className="secondary-button"
                  disabled={!stitches.draft.past.length}
                  onClick={stitches.undoDraft}
                >
                  Undo shaping edit
                </button>
                <button
                  className="secondary-button"
                  disabled={!stitches.draft.future.length}
                  onClick={stitches.redoDraft}
                >
                  Redo shaping edit
                </button>
                <button className="secondary-button" onClick={stitches.discard}>
                  Discard shaping edits
                </button>
                <button
                  className="primary-button"
                  disabled={!stitches.draft.edits.length}
                  onClick={stitches.review}
                >
                  Review shaping changes
                </button>
              </div>
            ) : null}
          </div>
          <div className="chart-editor-drawing">
            <div className="chart-display-bar">
              <div className="chart-display-tools">
                <ChartBarActions
                  transformLabel={
                    tools.selection ? "Transform selection" : "Transform design"
                  }
                  transforms={[
                    {
                      icon: "↔",
                      label: tools.selection
                        ? "Mirror selection left to right"
                        : "Mirror design left to right",
                      title: tools.selection
                        ? "Mirror selection"
                        : tools.allRepeats
                          ? "Mirror the whole yoke"
                          : tools.group.length > 1
                            ? "Mirror each repeat in the group"
                            : `Mirror repeat ${tools.repeatNumber} only`,
                      onClick: () => tools.transform("horizontal"),
                    },
                  ]}
                  undo={() => history("undo")}
                  redo={() => history("redo")}
                  canUndo={canUndo}
                  canRedo={canRedo}
                />
                {onFlipView && (
                  <DrawingOrientationButton
                    compact
                    upsideDown={upsideDown}
                    onToggle={onFlipView}
                  />
                )}
              </div>
              <YokeChartZoom
                zoom={visibleZoom}
                minimumZoom={1}
                setZoom={setZoom}
              />
            </div>
            <div className="chart-paint-stage">
              {view === "chart" ? (
                <YokeStandardChart
                  sideways={sideways}
                  fitRequest={fitRequest}
                  onZoomChange={setZoom}
                  upsideDown={upsideDown}
                  project={project}
                  zoom={visibleZoom}
                  selectedColor={tools.tool === "eraser" ? 0 : color}
                  drawing={
                    move.chart
                      ? { ...stitches.markedDrawing, document: move.chart }
                      : floatingDrawing
                        ? {
                            ...stitches.markedDrawing,
                            document: {
                              ...stitches.markedDrawing.document,
                              cells: floatingDrawing.cells,
                              stitchCellColors:
                                floatingDrawing.stitchCellColors,
                            },
                          }
                        : stitches.markedDrawing
                  }
                  tool={
                    tools.tool === "row-fill"
                      ? "fill"
                      : tools.tool === "move-increase"
                        ? "pencil"
                        : tools.tool
                  }
                  onCellPick={moving ? move.click : undefined}
                  onYarnPick={pickingYarn ? pickYarn : undefined}
                  onElementSelect={selectingElement ? selectElement : undefined}
                  onSelectionMove={tools.moveSelection}
                  onSelectionResize={(size) =>
                    tools.edit({ type: "resize", ...size })
                  }
                  onCellPoint={moving ? move.pointAt : undefined}
                  moveTarget={move.target}
                  selection={
                    move.source
                      ? {
                          startRow: move.source.row,
                          endRow: move.source.row,
                          startColumn: move.source.column,
                          endColumn: move.source.column,
                        }
                      : (tools.floating?.selection ?? tools.selection)
                  }
                  onSelectionChange={tools.setSelection}
                  onPaint={(row, column) => tools.paint(row, column, color)}
                  onChartPaint={
                    stitches.action
                      ? (row, column) =>
                          stitches.collectChart(
                            row,
                            column,
                            tools.tool === "fill" || tools.tool === "row-fill",
                          )
                      : undefined
                  }
                  onStrokeStart={beginStroke}
                  onStrokeEnd={stitches.action ? stitches.finish : undefined}
                />
              ) : (
                <YokeCanvas
                  fitOnRepeatEntry={narrowChart}
                  upsideDown={upsideDown}
                  sideways={sideways}
                  fitRequest={view === "repeat" ? fitRequest : 0}
                  onZoomChange={setZoom}
                  marks={stitches.marks}
                  project={tools.floating?.project ?? project}
                  view={view}
                  zoom={zoom}
                  repeat={tools.repeat}
                  select={tools.tool === "select"}
                  selection={tools.floating?.selection ?? tools.selection}
                  onSelectionChange={tools.setSelection}
                  onCellPick={
                    pickingYarn
                      ? (point) =>
                          pickYarn(
                            tools.drawing.document.cells[point.row][
                              point.column
                            ],
                          )
                      : selectingElement
                        ? selectElement
                        : undefined
                  }
                  highlight={!tools.allRepeats}
                  onPaint={(row, column) =>
                    stitches.action
                      ? stitches.paint(
                          row,
                          column,
                          tools.tool === "fill" || tools.tool === "row-fill",
                        )
                      : tools.paint(row, column, color)
                  }
                  onStrokeStart={beginStroke}
                  onStrokeEnd={stitches.action ? stitches.finish : undefined}
                />
              )}
            </div>
          </div>
        </section>
        {children}
      </StudioChartStack>
      {stitches.pending ? (
        <YokeStitchRevisionDialog
          base={stitches.pending.base}
          proposal={stitches.pending.document}
          current={document}
          repeat={stitches.pending.repeat}
          tabsFull={tabsFull}
          onApply={(next) => {
            onStrokeStart();
            onChange(next);
            onDrawingEdit();
            tools.setSelection(null);
            stitches.discard();
          }}
          onCreate={(next) => {
            const created = onCreate(next);
            if (created) stitches.discard();
            return created;
          }}
          onClose={() => stitches.setPending(null)}
        />
      ) : null}
      {planning ? (
        <YokePlanDialog
          document={document}
          initialMeasurements={planning.measurements}
          tabsFull={tabsFull}
          onClose={() => setPlanning(null)}
          onCommit={(next, newTab) => {
            if (newTab) return onCreate(next);
            onStrokeStart();
            onChange(next);
            return true;
          }}
        />
      ) : null}
    </>
  );
}
