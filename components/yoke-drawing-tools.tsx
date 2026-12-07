"use client";
import { useId, useRef, useState } from "react";
import type { YokeTools } from "./use-yoke-tools";
import { SelectionResizeDialog } from "./selection-resize-dialog";
const zoomLevels = [1, 5, 10, 15, 25, 50, 75, 100, 150, 200, 300, 400];

export function YokeChartZoom({
  zoom,
  minimumZoom,
  setZoom,
}: {
  zoom: number;
  minimumZoom: number;
  setZoom: (value: number) => void;
}) {
  const levels = [...new Set([...zoomLevels, zoom])].sort((a, b) => a - b);
  const lower = levels
    .filter((level) => level >= minimumZoom && level < zoom)
    .at(-1);
  const higher = levels.find((level) => level > zoom);
  return (
    <div
      className="zoom-controls yoke-zoom-controls"
      role="group"
      aria-label="Chart zoom"
    >
      <button
        type="button"
        aria-label="Zoom out"
        title="Zoom out of chart"
        disabled={lower === undefined}
        onClick={() => lower !== undefined && setZoom(lower)}
      >
        −
      </button>
      <select
        aria-label="Yoke zoom"
        value={zoom}
        onChange={(event) => setZoom(Number(event.target.value))}
      >
        {levels.map((level) => (
          <option key={level} value={level} disabled={level < minimumZoom}>
            {level}%
          </option>
        ))}
      </select>
      <button
        type="button"
        aria-label="Zoom in"
        title="Zoom in on chart"
        disabled={higher === undefined}
        onClick={() => higher !== undefined && setZoom(higher)}
      >
        +
      </button>
    </div>
  );
}

export function YokeDrawingTools({
  tools,
  color,
  onErase,
  onFillSelection,
  selectionLabel,
  moveIncreaseUnavailable,
  selectionMode,
  onSelectionMode,
  onToolChange,
  onMoveSelection,
}: {
  tools: YokeTools;
  color: number;
  onErase?: () => void;
  onFillSelection?: () => void;
  selectionLabel?: string;
  moveIncreaseUnavailable?: string;
  selectionMode: "area" | "element";
  onSelectionMode: (mode: "area" | "element") => void;
  onToolChange: (tool: YokeTools["tool"]) => void;
  onMoveSelection: (rows: number, columns: number) => void;
}) {
  const { selection } = tools;
  const [menuOpen, setMenuOpen] = useState(false);
  const [resizeOpen, setResizeOpen] = useState(false);
  const menuId = useId();
  const selectButton = useRef<HTMLButtonElement>(null);
  return (
    <div className="panel-heading editor-heading">
      <h1 className="visually-hidden">Yoke editor</h1>
      <div className="editor-actions">
        <div className="tool-group" aria-label="Drawing tools">
          {(
            [
              ["pencil", "Draw"],
              ["fill", "Fill"],
              ["row-fill", "Row fill"],
              ["eraser", "Erase"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              className={tools.tool === value ? "active" : ""}
              aria-label={value === "row-fill" ? "Fill row section" : undefined}
              title={value === "row-fill" ? "Fill row section" : undefined}
              onClick={() => {
                onToolChange(value);
                if (value === "eraser") onErase?.();
              }}
            >
              {label}
            </button>
          ))}
          <div
            className="file-menu"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget))
                setMenuOpen(false);
            }}
            onKeyDown={(event) => {
              if (!menuOpen || event.key !== "Escape") return;
              event.preventDefault();
              event.stopPropagation();
              setMenuOpen(false);
              selectButton.current?.focus();
            }}
          >
            <button
              type="button"
              ref={selectButton}
              className={tools.tool === "select" ? "active" : ""}
              aria-expanded={menuOpen}
              aria-controls={menuOpen ? menuId : undefined}
              onClick={() => {
                onToolChange("select");
                setMenuOpen((open) => !open);
              }}
            >
              Select
            </button>
            {menuOpen ? (
              <div
                id={menuId}
                className="file-menu-popover new-chart-dropdown selection-mode-options"
                role="group"
                aria-label="Selection mode"
              >
                {(["area", "element"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={mode === selectionMode}
                    onClick={() => {
                      onSelectionMode(mode);
                      setMenuOpen(false);
                      selectButton.current?.focus();
                    }}
                  >
                    {mode === "area" ? "Area" : "Element"}
                    {mode === selectionMode ? (
                      <span aria-hidden="true">✓</span>
                    ) : null}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <button
            aria-pressed={tools.tool === "move-increase"}
            className={tools.tool === "move-increase" ? "active" : ""}
            disabled={Boolean(moveIncreaseUnavailable)}
            title={
              moveIncreaseUnavailable ??
              "Pick an M1L or M1R, then choose its new cell"
            }
            onClick={() => {
              tools.setSelection(null);
              onToolChange("move-increase");
              onErase?.();
            }}
          >
            Move increase
          </button>
          <button onClick={tools.clearAll}>Clear</button>
        </div>
      </div>

      <div
        className="selection-toolbar yoke-selection-tools"
        role="group"
        aria-label="Selection actions"
        style={{
          display:
            tools.tool === "select" || selection || tools.clipboard
              ? undefined
              : "none",
        }}
      >
        <span className="selection-toolbar-label" aria-hidden="true">
          Selection
        </span>
        <button
          className="selection-fill-button"
          disabled={!selection}
          onClick={() =>
            onFillSelection
              ? onFillSelection()
              : tools.edit({ type: "fill-yarn", color: `yarn-${color}` })
          }
        >
          {selectionLabel ?? "Fill selection"}
        </button>
        <button disabled={!selection} onClick={tools.copy}>
          Copy
        </button>
        <button disabled={!selection} onClick={tools.cut}>
          Cut
        </button>
        <button
          type="button"
          disabled={!selection}
          aria-haspopup="dialog"
          onClick={() => setResizeOpen(true)}
        >
          Resize selection
        </button>
        <button disabled={!tools.clipboard} onClick={tools.paste}>
          Paste
        </button>
        <span className="selection-move-controls" aria-label="Move selection">
          {(
            [
              ["left", 0, -1, "←"],
              ["up", -1, 0, "↑"],
              ["down", 1, 0, "↓"],
              ["right", 0, 1, "→"],
            ] as const
          ).map(([label, rows, columns, icon]) => (
            <button
              key={label}
              disabled={!selection}
              aria-label={`Move selection ${label}`}
              data-selection-nudge
              onClick={() => onMoveSelection(rows, columns)}
            >
              {icon}
            </button>
          ))}
        </span>
        <button disabled={!selection} onClick={() => tools.setSelection(null)}>
          Deselect
        </button>
      </div>
      {resizeOpen && selection && (
        <SelectionResizeDialog
          selection={selection}
          maxWidth={tools.drawing.document.width}
          maxHeight={tools.drawing.document.height}
          onResize={tools.resizeSelection}
          onClose={() => setResizeOpen(false)}
        />
      )}
    </div>
  );
}
