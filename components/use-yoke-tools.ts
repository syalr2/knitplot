"use client";
import { useMemo, useState } from "react";
import { type CellSelection, type Tool } from "@/lib/chart";
import { canRotateSelection, type SelectionEdit } from "@/lib/chart-selection";
import {
  copyChartSelection,
  yarnOnlyClipboard,
  type ChartClipboard,
} from "@/lib/chart-clipboard";
import {
  yokeDrawing,
  editYokeSelection,
  pasteYokeChartSelection,
  fillYoke,
  copyYokeRepeat,
} from "@/lib/yoke-editing";
import {
  paintYoke,
  yokeProjectSchema,
  type YokeProject,
} from "@/lib/yoke-project";
import type { YokeView } from "@/lib/yoke-layout";
import { yokeCellRepeat } from "@/lib/yoke-program-state";
import { mirrorYoke } from "@/lib/yoke-mirror";
import { mirrorYokeRepeat } from "@/lib/yoke-repeat-mirror";
import type { YokeRepeatScope } from "@/lib/yoke-repeat-scope";
import { yokeRepeatNumber } from "@/lib/yoke-repeat-labels";
import { useFloatingPlacement } from "./use-floating-placement";

export type YokeTool = Tool | "row-fill" | "move-increase";
export function useYokeTools(
  project: YokeProject,
  view: YokeView,
  change: (next: YokeProject, remember?: boolean) => void,
  hasPendingShaping: boolean,
  {
    clipboard,
    onCopy,
    tabId,
  }: {
    clipboard?: ChartClipboard | null;
    onCopy?: (clipboard: ChartClipboard) => void;
    tabId: string;
  },
) {
  const [tool, setTool] = useState<YokeTool>("pencil");
  const [editScope, setEditScope] = useState<YokeRepeatScope>(true);
  const [repeat, setRepeat] = useState(0);
  const activeRepeat = Math.min(repeat, project.measurements.repeats - 1);
  const allRepeats = editScope === true;
  const group =
    typeof editScope === "boolean"
      ? []
      : editScope.filter((s) => s < project.measurements.repeats);
  const scope: YokeRepeatScope = allRepeats || (group.length ? group : false);
  const single = view === "chart" || view === "repeat";
  const drawing = useMemo(
    () => yokeDrawing(project, single ? activeRepeat : null),
    [project, single, activeRepeat],
  );
  const [selection, setSelection] = useState<CellSelection | null>(null);
  const placement = useFloatingPlacement<{
    base: YokeProject;
    result: ReturnType<typeof editYokeSelection>;
  }>();
  const floating =
    placement.value?.base === project ? placement.value.result : null;
  const [error, setError] = useState("");
  function applyEdit(action: SelectionEdit) {
    const next = editYokeSelection(project, drawing, selection, action, scope);
    if (next.project !== project) change(next.project);
    setSelection(next.selection);
    setError("");
  }
  function edit(action: SelectionEdit) {
    try {
      applyEdit(action);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not edit selection.",
      );
    }
  }
  function copy() {
    const copied = copyChartSelection(drawing.document, selection, tabId);
    if (!copied) return false;
    const yarn = yarnOnlyClipboard(copied);
    if (yarn.block.mask && !yarn.block.mask.some((row) => row.some(Boolean))) {
      setError("Select at least one knitted stitch to copy.");
      return false;
    }
    onCopy?.(yarn);
    setError("");
    return true;
  }
  function moveSelection(rows: number, columns: number, distance = 1) {
    if (!selection) return;
    let next: ReturnType<typeof editYokeSelection> | undefined;
    let blocked: unknown;
    // Try each intervening step so Shift+arrow cannot jump over a gap.
    for (let step = 1; step <= distance; step++) {
      try {
        const candidate = editYokeSelection(
          project,
          drawing,
          selection,
          {
            type: "move",
            rows: rows * step,
            columns: columns * step,
          },
          scope,
        );
        if (candidate.selection === selection) break;
        next = candidate;
      } catch (error) {
        blocked = error;
        break;
      }
    }
    if (next) {
      if (next.project !== project) change(next.project);
      setSelection(next.selection);
      setError("");
    } else if (blocked instanceof Error) setError(blocked.message);
  }
  function nudgeSelection(rows: number, columns: number, distance = 1) {
    if (!selection) return;
    const pending = placement.current();
    const previous =
      pending?.base === project ? pending.result.selection : null;
    const r = previous
      ? Math.min(previous.startRow, previous.endRow) -
        Math.min(selection.startRow, selection.endRow)
      : 0;
    const c = previous
      ? Math.min(previous.startColumn, previous.endColumn) -
        Math.min(selection.startColumn, selection.endColumn)
      : 0;
    let result: ReturnType<typeof editYokeSelection> | undefined;
    for (let step = 1; step <= distance; step++) {
      try {
        const dr = r + rows * step,
          dc = c + columns * step;
        const next = editYokeSelection(
          project,
          drawing,
          selection,
          { type: "move", rows: dr, columns: dc },
          scope,
        );
        if (next.selection === selection && (dr || dc)) break;
        result = next;
      } catch (error) {
        if (!result && error instanceof Error) setError(error.message);
        break;
      }
    }
    if (!result) return;
    if (result.selection === selection) {
      placement.cancel();
      return;
    }
    setError("");
    placement.schedule({ base: project, result }, ({ result: next }) => {
      if (next.project !== project) change(next.project);
      setSelection(next.selection);
    });
  }
  function transform(transform: "horizontal" | "vertical" | "rotate") {
    try {
      if (!selection) {
        if (transform !== "horizontal") return;
        if (hasPendingShaping)
          throw new Error(
            "Apply or discard pending shaping edits before mirroring the yoke.",
          );
        change(
          yokeProjectSchema.parse(
            allRepeats
              ? mirrorYoke(project)
              : mirrorYokeRepeat(project, group.length ? group : activeRepeat),
          ),
        );
        setError("");
        return;
      }
      const next = editYokeSelection(
        project,
        drawing,
        selection,
        { type: "transform", transform },
        scope,
      );
      if (next.project !== project) change(next.project);
      setSelection(next.selection);
      setError("");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not transform design.",
      );
    }
  }
  return {
    copyRepeatTo: (targets: readonly number[]) => {
      const next = copyYokeRepeat(project, activeRepeat, targets);
      if (next !== project) change(next);
    },
    group,
    scope,
    setScope: (next: YokeRepeatScope) => {
      setEditScope(next);
      if (
        typeof next !== "boolean" &&
        next.length &&
        !next.includes(activeRepeat)
      )
        setRepeat(next[0]);
      setSelection(null);
    },
    tool,
    setTool,
    allRepeats,
    repeat: activeRepeat,
    repeatNumber: yokeRepeatNumber(activeRepeat, project.measurements.repeats),
    setRepeat: (value: number) => {
      setRepeat(value);
      setSelection(null);
    },
    drawing,
    floating,
    selection,
    setSelection,
    error,
    clipboard,
    edit,
    resizeSelection: (width: number, height: number) =>
      applyEdit({ type: "resize", width, height }),
    moveSelection,
    nudgeSelection,
    copy,
    transform,
    cut: () => {
      if (copy()) edit({ type: "cut" });
    },
    paste: () => {
      if (!clipboard) return;
      try {
        const next = pasteYokeChartSelection(
          project,
          drawing,
          selection,
          scope,
          tabId,
          clipboard,
        );
        if (next.project !== project) change(next.project);
        setSelection(next.selection);
        setError("");
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "Could not paste the selection.",
        );
      }
    },
    canRotate: !!selection && canRotateSelection(drawing.document, selection),
    clear: () => edit({ type: "fill-yarn", color: "yarn-0" }),
    clearAll: () => {
      const next = editYokeSelection(
        project,
        drawing,
        {
          startRow: 0,
          startColumn: 0,
          endRow: drawing.document.height - 1,
          endColumn: drawing.document.width - 1,
        },
        { type: "fill-yarn", color: "yarn-0" },
        scope,
      );
      if (next.project !== project) change(next.project);
      setSelection(null);
    },
    paint: (row: number, column: number, color: number) => {
      const value = tool === "eraser" ? 0 : color;
      if (!single) {
        const cell = yokeCellRepeat(project, row, column);
        if (
          cell &&
          (!group.length || allRepeats || group.includes(cell.section))
        )
          setRepeat(cell.section);
      }
      const next =
        tool === "fill" || tool === "row-fill"
          ? fillYoke(
              project,
              drawing,
              row,
              column,
              value,
              scope,
              tool === "row-fill",
            )
          : paintYoke(project, row, column, value, scope);
      if (next !== project) change(next, false);
    },
  };
}
export type YokeTools = ReturnType<typeof useYokeTools>;
