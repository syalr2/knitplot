"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  cellAspectRatio,
  ChartDocument,
  contrastTextColor,
  hasStructuralStitches,
  hasUnrenderedStitches,
  isUnrenderedStitch,
  InstructionSettings,
  rowStitchMath,
  rowStitchSteps,
  stitchActionAt,
  stitchActionMath,
  stitchActionSymbol,
  stitchOption,
  stitchAnchor,
  stitchChartSpan,
  visibleStitchSpan,
  chartCellDisplayColor,
  copyStitchCellColors,
} from "@/lib/chart";
import type { KnitProgress } from "@/lib/chart-schema";
import { sockPartRows } from "@/lib/garment-studio";
import {
  sockKnitSections,
  sockSectionSize,
  sockSectionSizes,
} from "@/lib/sock-knit-sections";
import { rowSequence, workedStepLabel } from "@/lib/knit-sequence";
import { knitChartPages, knitRightToLeft } from "@/lib/knit-chart-pages";
import {
  cableRepeatBetween,
  cableRepeatPath,
  canMarkCableRepeat,
} from "@/lib/knit-cable-repeat";
import { useKnitChartPan } from "./use-knit-chart-pan";
import {
  moveYokeKnitStep,
  moveYokeKnitPage,
  yokeKnitModel,
  yokeKnitPages,
} from "@/lib/yoke-knit";
import { planYokeShortRows, shortRowInstructions } from "@/lib/yoke-short-rows";
export type { KnitProgress } from "@/lib/chart-schema";

export type MarkerStyle = "none" | "flower" | "heart" | "star" | "yarn";

export const defaultKnitProgress: KnitProgress = {
  row: 1,
  stitch: 0,
  trimBorder: false,
  markerStyle: "flower",
};

const MARKERS: Array<{ id: MarkerStyle; label: string; symbol: string }> = [
  { id: "none", label: "No marker", symbol: "—" },
  { id: "flower", label: "Flower", symbol: "✿" },
  { id: "heart", label: "Heart", symbol: "♥" },
  { id: "star", label: "Star", symbol: "★" },
  { id: "yarn", label: "Yarn ball", symbol: "◎" },
];
const KNIT_ZOOM_LEVELS = [100, 150, 200, 300, 400, 600] as const;

type Props = {
  document: ChartDocument;
  hatCrownStart?: { round: number; offset: number };
  progress: KnitProgress;
  onProgressChange: (progress: KnitProgress) => void;
  onSettingsChange: (settings: InstructionSettings) => void;
  onClose: () => void;
  onShowShortcuts?: () => void;
};

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function majorColumnBoundary(column: number, width: number, offset = 0) {
  return column > 0 && column < width && (column + offset) % 10 === 0;
}

function majorRowBoundary(chartRow: number, height: number) {
  const completedRows = height - chartRow;
  return chartRow > 0 && chartRow < height && completedRows % 10 === 0;
}

function knitRegion(document: ChartDocument, shouldTrim: boolean) {
  const untrimmed = { document, trimmed: false, left: 0, top: 0 };
  if (!shouldTrim) return untrimmed;
  const backgroundId = document.palette[0]?.id;
  let minimumRow = document.height;
  let maximumRow = -1;
  let minimumColumn = document.width;
  let maximumColumn = -1;

  document.cells.forEach((chartRow, rowIndex) =>
    chartRow.forEach((colorId, columnIndex) => {
      if (
        colorId === backgroundId &&
        stitchActionAt(document, rowIndex, columnIndex) === "knit"
      )
        return;
      minimumRow = Math.min(minimumRow, rowIndex);
      maximumRow = Math.max(maximumRow, rowIndex);
      minimumColumn = Math.min(minimumColumn, columnIndex);
      maximumColumn = Math.max(
        maximumColumn,
        columnIndex +
          visibleStitchSpan(document.stitchActions?.[rowIndex], columnIndex) -
          1,
      );
    }),
  );

  if (maximumRow < minimumRow || maximumColumn < minimumColumn)
    return untrimmed;
  const width = maximumColumn - minimumColumn + 1;
  const height = maximumRow - minimumRow + 1;
  if (width === document.width && height === document.height) return untrimmed;
  return {
    document: {
      ...document,
      width,
      height,
      cells: document.cells
        .slice(minimumRow, maximumRow + 1)
        .map((chartRow) => chartRow.slice(minimumColumn, maximumColumn + 1)),
      stitchCellColors: copyStitchCellColors(document)
        .slice(minimumRow, maximumRow + 1)
        .map((row) => row.slice(minimumColumn, maximumColumn + 1)),
      stitchActions: document.stitchActions
        ?.slice(minimumRow, maximumRow + 1)
        .map((chartRow) => chartRow.slice(minimumColumn, maximumColumn + 1)),
    },
    trimmed: true,
    left: minimumColumn,
    top: minimumRow,
  };
}

const subscribeToStaticCapability = () => () => {};
const wakeLockAvailable = () => "wakeLock" in navigator;

export function KnitMode({
  document,
  hatCrownStart,
  progress,
  onProgressChange,
  onSettingsChange,
  onClose,
  onShowShortcuts,
}: Props) {
  const [keepScreenAwake, setKeepScreenAwake] = useState(false);
  const [zoomIndex, setZoomIndex] = useState(0);
  const [repeatPick, setRepeatPick] = useState<{
    first?: { row: number; column: number };
  } | null>(null);
  const canOutlineRepeat = useMemo(
    () => canMarkCableRepeat(document),
    [document],
  );
  const chartFrame = useRef<HTMLDivElement>(null);
  const rowStart = useRef<SVGGElement>(null);
  const zoom = KNIT_ZOOM_LEVELS[zoomIndex];
  const pan = useKnitChartPan(zoom > 100);
  const wakeLockSupported = useSyncExternalStore(
    subscribeToStaticCapability,
    wakeLockAvailable,
    () => false,
  );
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const yoke = document.yoke;
  const sock = document.garment?.kind === "sock" ? document.garment : null;
  const hat = document.garment?.kind === "hat";
  const allowFlatChartOptions = !yoke && !sock && !hat;
  const showShapingYarn = Boolean(yoke) || hat;
  const model = useMemo(() => (yoke ? yokeKnitModel(yoke) : null), [yoke]);
  const region = useMemo(
    () => knitRegion(document, allowFlatChartOptions && progress.trimBorder),
    [document, allowFlatChartOptions, progress.trimBorder],
  );
  const sectionColumns = progress.sectionColumns ?? 100;
  const pages = useMemo(
    () =>
      yoke && model
        ? yokeKnitPages(yoke, model, sectionColumns)
        : knitChartPages(region.document, sectionColumns),
    [yoke, model, region, sectionColumns],
  );
  const pageCount = pages?.length ?? 1;
  const widestSection = pages
    ? Math.max(...pages.map(({ start, end }) => end - start))
    : region.document.width;
  // Regular flat rows alternate which physical panel is worked first.
  function workIndex(row: number, index: number) {
    return !yoke && knitRightToLeft(region.document, row)
      ? pageCount - 1 - index
      : index;
  }
  const pageRounds = useMemo(
    () =>
      pages?.[0].rows.map((_, r) => {
        const lengths = pages.map((page) => page.rows[r].steps.length);
        if (!yoke && knitRightToLeft(region.document, r + 1)) lengths.reverse();
        return { lengths };
      }) ?? null,
    [region, yoke, pages],
  );
  const roundNumber = clamp(progress.row, 1, region.document.height);
  const markerSourceSection =
    !model || model.identical ? 0 : (progress.section ?? 0);
  const markerPage =
    pages?.findIndex((page) =>
      page.rows[roundNumber - 1].steps.some(
        (step) =>
          step.sourceSection === markerSourceSection &&
          step.sourceStep === progress.stitch,
      ),
    ) ?? -1;
  const requestedPage = clamp(
    progress.viewSection ??
      (markerPage >= 0 ? markerPage : workIndex(roundNumber, 0)),
    0,
    (pages?.length ?? 1) - 1,
  );
  const lengths = pageRounds?.[roundNumber - 1].lengths;
  const requestedWork = workIndex(roundNumber, requestedPage);
  const firstWork = lengths?.findIndex((length) => length > 0) ?? -1;
  const followingWork =
    lengths?.findIndex((length, i) => i > requestedWork && length > 0) ?? -1;
  const section =
    lengths?.[requestedWork] === 0 && firstWork >= 0
      ? workIndex(roundNumber, followingWork >= 0 ? followingWork : firstWork)
      : requestedPage;
  const sectionChart = pages?.[section] ?? null;
  const shortRows = useMemo(() => {
    if (!yoke?.measurements.backRise) return null;
    try {
      const plan = planYokeShortRows(yoke.measurements, yoke.shortRows);
      return plan.extraRows ? shortRowInstructions(plan) : null;
    } catch {
      return [
        "Review the back-neck turns in Edit shaping before starting Round 1.",
      ];
    }
  }, [yoke]);
  const activeDocument = useMemo(() => {
    if (!sectionChart) return region.document;
    const chart = sectionChart.document;
    if (!yoke) return chart;
    // Yoke program columns run in work order. Reflect only the chart display,
    // not the stitch operations or the saved marker.
    return {
      ...chart,
      cells: chart.cells.map((row) => [...row].reverse()),
      stitchActions: chart.stitchActions?.map((row) => [...row].reverse()),
      stitchCellColors: chart.stitchCellColors?.map((row) =>
        [...row].reverse(),
      ),
    };
  }, [region, sectionChart, yoke]);
  const aspect = cellAspectRatio(activeDocument);
  const palette = new Map(
    activeDocument.palette.map((color) => [color.id, color.hex]),
  );
  const row = clamp(progress.row, 1, activeDocument.height);
  const sockSectionRows = sockSectionSize(progress.sockSectionRows);
  const sockSections = sock
    ? sockKnitSections(
        activeDocument.height,
        sockPartRows(document),
        sockSectionRows,
      )
    : [];
  const sockSection = sockSections.find(
    (item) => row >= item.firstRound && row <= item.lastRound,
  );
  const visibleTopRound = sockSection?.lastRound ?? activeDocument.height;
  const visibleHeight = sockSection
    ? sockSection.lastRound - sockSection.firstRound + 1
    : activeDocument.height;
  const chartRowOffset = activeDocument.height - visibleTopRound;
  const repeatView = {
    row: region.top + chartRowOffset,
    column: region.left + (sectionChart?.start ?? 0),
    width: activeDocument.width,
    height: visibleHeight,
  };
  const savedRepeat = canOutlineRepeat ? progress.cableRepeat : undefined;
  const repeatPath = savedRepeat
    ? cableRepeatPath(savedRepeat, repeatView, aspect)
    : "";
  const repeatFirst = canOutlineRepeat ? repeatPick?.first : undefined;
  const firstCornerPath = repeatFirst
    ? cableRepeatPath(
        cableRepeatBetween(repeatFirst, repeatFirst),
        repeatView,
        aspect,
      )
    : "";
  const visibleCells = activeDocument.cells.slice(
    chartRowOffset,
    chartRowOffset + visibleHeight,
  );
  const displayedRound = row - (sockSection?.offset ?? 0);
  const structural = Boolean(yoke) || hasStructuralStitches(region.document);
  const textureChart = useMemo(
    () => hasUnrenderedStitches(region.document),
    [region.document],
  );
  const textureWrongSide =
    textureChart &&
    region.document.instructions.construction === "flat" &&
    row % 2 === 0;
  const rowSteps =
    sectionChart?.rows[row - 1].steps ?? rowStitchSteps(activeDocument, row);
  const rowMath = model?.rounds[row - 1] ?? rowStitchMath(region.document, row);
  const rightToLeft = Boolean(yoke) || knitRightToLeft(activeDocument, row);
  const orderedRowSteps =
    sectionChart?.rows[row - 1].steps ??
    (rightToLeft ? [...rowSteps].reverse() : rowSteps);
  const stitch = sectionChart
    ? sectionChart.rows[row - 1].steps.findIndex(
        (step) =>
          step.sourceSection === markerSourceSection &&
          step.sourceStep === progress.stitch,
      ) + 1
    : clamp(progress.stitch, 0, orderedRowSteps.length);
  const activeStep = stitch > 0 ? orderedRowSteps[stitch - 1] : undefined;
  const activeStepLabel =
    activeStep?.action === "ktbl"
      ? textureWrongSide
        ? "Purl through the back loop"
        : "Knit through the back loop"
      : activeStep
        ? workedStepLabel(activeDocument, activeStep, showShapingYarn)
        : "";
  const activeStepMath = activeStep
    ? stitchActionMath(activeStep.action)
    : undefined;
  const rowIndex = visibleTopRound - row;
  const markerColumn =
    stitch > 0 ? (orderedRowSteps[stitch - 1]?.column ?? -1) : -1;
  const markerX =
    (yoke
      ? activeDocument.width - markerColumn - 0.5
      : markerColumn + stitchChartSpan(activeStep?.action ?? "knit") / 2) *
    aspect;
  const marker =
    MARKERS.find((choice) => choice.id === progress.markerStyle) ?? MARKERS[1];
  const sequence = rowSequence(
    activeDocument,
    orderedRowSteps,
    showShapingYarn,
  );
  const workSection = workIndex(row, section);
  const position = { row, section: workSection, stitch };
  const nextYokeStep =
    pageRounds && pages
      ? moveYokeKnitStep(pageRounds, pageCount, position, 1)
      : null;
  const previousYokeStep =
    pageRounds && pages
      ? moveYokeKnitStep(pageRounds, pageCount, position, -1)
      : null;
  const pageLengths = pageRounds?.map((round) => round.lengths);
  const nextPageInOrder = pageLengths
    ? moveYokeKnitPage(pageLengths, row, workSection, 1)
    : null;
  const previousPageInOrder = pageLengths
    ? moveYokeKnitPage(pageLengths, row, workSection, -1)
    : null;
  const nextPage = nextPageInOrder && {
    ...nextPageInOrder,
    section: workIndex(nextPageInOrder.row, nextPageInOrder.section),
  };
  const previousPage = previousPageInOrder && {
    ...previousPageInOrder,
    section: workIndex(previousPageInOrder.row, previousPageInOrder.section),
  };
  const isDuplicate = activeDocument.instructions.technique === "duplicate";
  const unitName = isDuplicate
    ? "Row"
    : activeDocument.instructions.construction === "round"
      ? "Round"
      : "Row";
  const chartWidth = activeDocument.width * aspect;
  const labelSize = Math.max(0.5, Math.min(0.9, visibleHeight / 35));
  const arrowDirection = rightToLeft ? -1 : 1;
  const startX = orderedRowSteps.length
    ? rightToLeft
      ? chartWidth
      : 0
    : undefined;
  const leftMargin = 4.3;
  const rightMargin = 2.35;
  const topMargin = labelSize * 1.8;
  const chartRatio =
    (chartWidth + leftMargin + rightMargin) / (visibleHeight + topMargin);
  const columnStep =
    activeDocument.width <= 24 ? 1 : activeDocument.width <= 50 ? 5 : 10;
  const rowStep = visibleHeight <= 24 ? 1 : 5;

  useLayoutEffect(() => {
    const frame = chartFrame.current;
    const arrow = rowStart.current;
    if (!frame || !arrow) return;
    const target = arrow.getBoundingClientRect();
    const bounds = frame.getBoundingClientRect();
    const x = (target.left + target.right) / 2;
    const y = (target.top + target.bottom) / 2;
    if (x < bounds.left + 12 || x > bounds.right - 12)
      frame.scrollLeft += x - (bounds.left + bounds.width / 2);
    if (y < bounds.top + 12 || y > bounds.bottom - 12)
      frame.scrollTop += y - (bounds.top + bounds.height / 2);
  }, [rowIndex, startX, section, zoom, chartRatio]);

  useEffect(() => {
    if (!keepScreenAwake || !wakeLockSupported) return;
    let cancelled = false;

    async function requestWakeLock() {
      if (
        cancelled ||
        window.document.visibilityState !== "visible" ||
        wakeLockRef.current
      )
        return;
      try {
        const wakeLock = await navigator.wakeLock.request("screen");
        if (cancelled) {
          await wakeLock.release();
          return;
        }
        wakeLockRef.current = wakeLock;
        wakeLock.addEventListener("release", () => {
          if (wakeLockRef.current === wakeLock) wakeLockRef.current = null;
        });
      } catch {
        // Wake locks are advisory and the browser may decline a request. Keep
        // the user's preference enabled and try again when the page is active.
      }
    }

    function handleVisibilityChange() {
      if (window.document.visibilityState === "visible") void requestWakeLock();
    }

    void requestWakeLock();
    window.document.addEventListener(
      "visibilitychange",
      handleVisibilityChange,
    );
    return () => {
      cancelled = true;
      window.document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange,
      );
      const wakeLock = wakeLockRef.current;
      wakeLockRef.current = null;
      if (wakeLock && !wakeLock.released)
        void wakeLock.release().catch(() => undefined);
    };
  }, [keepScreenAwake, wakeLockSupported]);

  function update(nextRow: number, nextStitch: number, nextSection = section) {
    const clampedRow = clamp(nextRow, 1, activeDocument.height);
    const maximumStep =
      pages?.[nextSection].rows[clampedRow - 1].steps.length ??
      rowStitchSteps(activeDocument, clampedRow).length;
    if (pages) {
      const page = pages[nextSection];
      const local = clamp(nextStitch, 0, maximumStep);
      const step = local
        ? page.rows[clampedRow - 1].steps[local - 1]
        : undefined;
      onProgressChange({
        ...progress,
        ...(yoke ? { shortRowNoteSeen: true } : {}),
        row: clampedRow,
        viewSection: nextSection,
        section: step?.sourceSection ?? 0,
        stitch: step?.sourceStep ?? 0,
      });
      return;
    }
    onProgressChange({
      ...progress,
      row: clampedRow,
      stitch: clamp(nextStitch, 0, maximumStep),
      ...(yoke ? { section: nextSection } : {}),
    });
  }

  function changeRow(amount: number) {
    const next = amount > 0 ? nextPage : previousPage;
    if (next) {
      navigate(next.row, next.section);
      return;
    }
    update(row + amount, 0, 0);
  }

  function navigate(nextRow: number, nextSection: number) {
    onProgressChange({
      ...progress,
      ...(yoke ? { shortRowNoteSeen: true } : {}),
      row: nextRow,
      viewSection: nextSection,
      ...(nextRow !== row ? { section: 0, stitch: 0 } : {}),
    });
  }

  function changeStitch(amount: number) {
    const yokeStep = amount > 0 ? nextYokeStep : previousYokeStep;
    if (yokeStep) {
      update(
        yokeStep.row,
        yokeStep.stitch,
        workIndex(yokeStep.row, yokeStep.section),
      );
      return;
    }
    const next = stitch + amount;
    if (next > orderedRowSteps.length && row < activeDocument.height)
      update(row + 1, 0);
    else if (next < 0 && row > 1)
      update(row - 1, rowStitchSteps(activeDocument, row - 1).length);
    else update(row, next);
  }

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        window.document.querySelector("dialog.chart-shortcuts[open]")
      )
        return;
      if (event.key === "Escape") {
        if (canOutlineRepeat && repeatPick) setRepeatPick(null);
        else onClose();
      } else if (
        event.target instanceof HTMLElement &&
        (event.target.closest(
          "input, select, textarea, summary, [contenteditable=true]",
        ) ||
          (event.key === " " && event.target.closest("button")))
      )
        return;
      else if (
        event.key === "?" &&
        onShowShortcuts &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      )
        onShowShortcuts();
      else if (event.key === "ArrowRight" || event.key === " ") changeStitch(1);
      else if (event.key === "ArrowLeft") changeStitch(-1);
      else if (event.key === "ArrowUp") changeRow(1);
      else if (event.key === "ArrowDown") changeRow(-1);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  const progressionControls = (
    <div className="knit-row-controls">
      <button
        onClick={() => changeRow(-1)}
        disabled={
          previousPage
            ? previousPage.row === row && previousPage.section === section
            : row === 1
        }
      >
        Previous{" "}
        {previousPage?.row === row && previousPage.section !== section
          ? "section"
          : yoke || sock || hat
            ? "round"
            : "row"}
      </button>
      <button
        className="primary-button"
        onClick={() => changeRow(1)}
        disabled={
          nextPage
            ? nextPage.row === row && nextPage.section === section
            : row === activeDocument.height
        }
      >
        Next{" "}
        {nextPage?.row === row && nextPage.section !== section
          ? "section"
          : yoke || sock || hat
            ? "round"
            : "row"}
      </button>
    </div>
  );
  const sectionSizeControl = (
    <label className="knit-section-size">
      Max columns per section
      <select
        value={sectionColumns}
        onChange={(event) => {
          const columns = Number(event.target.value);
          const next =
            yoke && model
              ? yokeKnitPages(yoke, model, columns)
              : knitChartPages(region.document, columns);
          const anchor = pages?.[section]?.start;
          const viewSection =
            anchor === undefined
              ? undefined
              : next?.findIndex(
                  (page) => page.start <= anchor && page.end > anchor,
                );
          onProgressChange({
            ...progress,
            sectionColumns: columns,
            viewSection:
              viewSection === undefined ? undefined : Math.max(0, viewSection),
          });
        }}
      >
        {[50, 75, 100, 150, 200].map((value) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
      </select>
    </label>
  );
  const jumpControl = pages ? (
    <details className="knit-jump-control">
      <summary>Jump to…</summary>
      <div className="knit-jump-fields">
        <label>
          {unitName}
          <select
            value={row}
            onChange={(event) => {
              const target = Number(event.target.value);
              const first =
                pageLengths?.[target - 1].findIndex((length) => length > 0) ??
                0;
              navigate(target, workIndex(target, Math.max(0, first)));
            }}
          >
            {Array.from({ length: activeDocument.height }, (_, i) => (
              <option key={i} value={i + 1}>
                {sock
                  ? i < activeDocument.height - sockPartRows(document)
                    ? `Leg · ${i + 1}`
                    : `Foot · ${i + 1 - (activeDocument.height - sockPartRows(document))}`
                  : i + 1}
              </option>
            ))}
          </select>
        </label>
        {pageCount > 1 && (
          <label>
            Section
            <select
              value={section}
              onChange={(event) => navigate(row, Number(event.target.value))}
            >
              {pages.map((page, i) => (
                <option
                  key={i}
                  value={i}
                  disabled={!page.rows[row - 1].steps.length}
                >
                  {workIndex(row, i) + 1} / {pages.length}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </details>
  ) : null;

  return (
    <section
      className="knit-mode"
      role="dialog"
      aria-modal="true"
      aria-label="Knit mode"
    >
      <header className="knit-mode-header">
        <div>
          <p className="eyebrow">Knit mode</p>
          <h1>{document.name || "Untitled chart"}</h1>
        </div>
        <div className="knit-mode-status">
          <strong>
            {sockSection && `${sockSection.part} · `}
            {unitName} {displayedRound} of{" "}
            {sockSection?.length ?? activeDocument.height}
          </strong>
          {pages && pages.length > 1 ? (
            <span>
              Section {workSection + 1} of {pages.length}
            </span>
          ) : null}
          {markerPage >= 0 && markerPage !== section ? (
            <span>
              Marker saved in section {workIndex(row, markerPage) + 1}
            </span>
          ) : null}
          <span>
            {stitch > 0
              ? progress.markerStyle === "none"
                ? `${structural ? "Step" : "Stitch"} ${stitch} of ${orderedRowSteps.length} selected`
                : `Marker on ${structural ? "step" : "stitch"} ${stitch} of ${orderedRowSteps.length}`
              : `Click a ${structural ? "step" : "stitch"} to mark your place`}
          </span>
        </div>
        <div className="knit-mode-header-actions">
          <button className="secondary-button" onClick={onClose}>
            Exit knit mode
          </button>
        </div>
      </header>

      <div className="knit-mode-body">
        <div className="knit-mode-chart-area">
          <div className="knit-mode-zoom" role="group" aria-label="Chart zoom">
            <button
              type="button"
              aria-label="Zoom out"
              disabled={zoomIndex === 0}
              onClick={() => setZoomIndex(zoomIndex - 1)}
            >
              −
            </button>
            <button
              type="button"
              aria-label="Fit chart"
              title="Fit chart"
              onClick={() => setZoomIndex(0)}
            >
              {zoom}%
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              disabled={zoomIndex === KNIT_ZOOM_LEVELS.length - 1}
              onClick={() => setZoomIndex(zoomIndex + 1)}
            >
              +
            </button>
          </div>
          <div
            className={`knit-mode-chart-frame${zoom > 100 ? " can-pan" : ""}`}
            data-picking-repeat={
              canOutlineRepeat && repeatPick ? true : undefined
            }
            ref={chartFrame}
            {...pan}
          >
            <svg
              className="knit-mode-chart"
              viewBox={`${-leftMargin} ${-topMargin} ${chartWidth + leftMargin + rightMargin} ${visibleHeight + topMargin}`}
              style={{
                aspectRatio: chartRatio,
                width: `calc(min(100cqw, 100cqh * ${chartRatio}) * ${zoom / 100})`,
              }}
              role="img"
              aria-label={`${sockSection ? `${sockSection.part} chart with round ${displayedRound}` : `Chart with row ${row}`} highlighted${stitch > 0 && progress.markerStyle !== "none" ? ` and a marker on stitch ${stitch}` : ""}`}
            >
              <g shapeRendering="crispEdges">
                {visibleCells.flatMap((chartRow, chartRowIndex) =>
                  chartRow.map((colorId, columnIndex) => {
                    const action = stitchActionAt(
                      activeDocument,
                      chartRowOffset + chartRowIndex,
                      yoke
                        ? activeDocument.width - 1 - columnIndex
                        : columnIndex,
                    );
                    return (
                      <rect
                        key={`${chartRowIndex}-${columnIndex}`}
                        className={
                          action === "no-stitch"
                            ? "knit-mode-no-stitch"
                            : undefined
                        }
                        x={columnIndex * aspect}
                        y={chartRowIndex}
                        width={aspect}
                        height="1"
                        fill={chartCellDisplayColor(
                          activeDocument,
                          chartRowOffset + chartRowIndex,
                          columnIndex,
                          palette.get(colorId),
                        )}
                        onClick={() => {
                          if (canOutlineRepeat && repeatPick) {
                            const corner = {
                              row: repeatView.row + chartRowIndex,
                              column: repeatView.column + columnIndex,
                            };
                            if (!repeatPick.first)
                              setRepeatPick({ first: corner });
                            else {
                              onProgressChange({
                                ...progress,
                                cableRepeat: cableRepeatBetween(
                                  repeatPick.first,
                                  corner,
                                ),
                              });
                              setRepeatPick(null);
                            }
                            return;
                          }
                          if (action === "no-stitch") return;
                          const nextRow = visibleTopRound - chartRowIndex;
                          if (sectionChart) {
                            const step =
                              sectionChart.rows[nextRow - 1].atColumn.get(
                                columnIndex,
                              );
                            if (step !== undefined) update(nextRow, step);
                            return;
                          }
                          const steps = rowStitchSteps(activeDocument, nextRow);
                          const orderedSteps = knitRightToLeft(
                            activeDocument,
                            nextRow,
                          )
                            ? [...steps].reverse()
                            : steps;
                          const selectedStitch =
                            orderedSteps.findIndex(
                              (step) =>
                                step.column ===
                                stitchAnchor(
                                  activeDocument.stitchActions?.[
                                    chartRowOffset + chartRowIndex
                                  ],
                                  columnIndex,
                                ),
                            ) + 1;
                          if (selectedStitch > 0)
                            update(nextRow, selectedStitch);
                        }}
                      />
                    );
                  }),
                )}
              </g>
              <g className="knit-mode-action-symbols" pointerEvents="none">
                {visibleCells.flatMap((chartRow, chartRowIndex) =>
                  chartRow.map((_, columnIndex) => {
                    const action = stitchActionAt(
                      activeDocument,
                      chartRowOffset + chartRowIndex,
                      columnIndex,
                    );
                    if (action === "knit") return null;
                    const span = visibleStitchSpan(
                      activeDocument.stitchActions?.[
                        chartRowOffset + chartRowIndex
                      ],
                      columnIndex,
                    );
                    if (span !== stitchChartSpan(action)) return null;
                    const background = chartCellDisplayColor(
                      activeDocument,
                      chartRowOffset + chartRowIndex,
                      columnIndex,
                      palette.get(chartRow[columnIndex]),
                    );
                    const foreground = contrastTextColor(background);
                    return (
                      <g key={`${chartRowIndex}-${columnIndex}`}>
                        {span > 1 && (
                          <rect
                            x={(columnIndex + 0.06) * aspect}
                            y={chartRowIndex + 0.07}
                            width={(span - 0.12) * aspect}
                            height={0.86}
                            rx={0.08}
                            fill={background}
                            stroke={foreground}
                            strokeWidth={0.06}
                          />
                        )}
                        <text
                          style={{ fill: foreground }}
                          x={(columnIndex + span / 2) * aspect}
                          y={chartRowIndex + 0.7}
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
              <rect
                className="knit-mode-row-dimmer top"
                x="0"
                y="0"
                width={activeDocument.width * aspect}
                height={rowIndex}
              />
              <rect
                className="knit-mode-row-dimmer bottom"
                x="0"
                y={rowIndex + 1}
                width={activeDocument.width * aspect}
                height={visibleHeight - rowIndex - 1}
              />
              <rect
                className="knit-mode-current-row"
                x="0"
                y={rowIndex}
                width={activeDocument.width * aspect}
                height="1"
              />
              <g
                className="knit-mode-grid"
                shapeRendering="crispEdges"
                pointerEvents="none"
              >
                {Array.from(
                  { length: activeDocument.width + 1 },
                  (_, column) => (
                    <line
                      key={`column-${column}`}
                      className={
                        majorColumnBoundary(
                          column,
                          activeDocument.width,
                          yoke
                            ? -(sectionChart?.end ?? 0)
                            : sectionChart?.start,
                        )
                          ? "major"
                          : undefined
                      }
                      x1={column * aspect}
                      x2={column * aspect}
                      y1="0"
                      y2={visibleHeight}
                      vectorEffect="non-scaling-stroke"
                    />
                  ),
                )}
                {Array.from({ length: visibleHeight + 1 }, (_, chartRow) => (
                  <line
                    key={`row-${chartRow}`}
                    className={
                      majorRowBoundary(
                        chartRow,
                        visibleTopRound - (sockSection?.offset ?? 0),
                      )
                        ? "major"
                        : undefined
                    }
                    x1="0"
                    x2={activeDocument.width * aspect}
                    y1={chartRow}
                    y2={chartRow}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </g>
              {repeatPath || firstCornerPath ? (
                <g className="knit-cable-repeat-outline" pointerEvents="none">
                  {repeatPath ? (
                    <path d={repeatPath} vectorEffect="non-scaling-stroke" />
                  ) : null}
                  {firstCornerPath ? (
                    <path
                      className="repeat-first-corner"
                      d={firstCornerPath}
                      vectorEffect="non-scaling-stroke"
                    />
                  ) : null}
                </g>
              ) : null}
              {stitch > 0 && progress.markerStyle !== "none" ? (
                <g
                  className={`knit-mode-stitch-marker ${progress.markerStyle}`}
                  pointerEvents="none"
                >
                  <circle
                    cx={markerX}
                    cy={rowIndex + 0.5}
                    r={Math.min(0.43, aspect * 0.35)}
                    vectorEffect="non-scaling-stroke"
                  />
                  <text
                    x={markerX}
                    y={rowIndex + 0.72}
                    textAnchor="middle"
                    fontSize={Math.min(0.68, aspect * 0.54)}
                  >
                    {marker.symbol}
                  </text>
                </g>
              ) : null}
              <g className="knit-mode-chart-labels" pointerEvents="none">
                {Array.from(
                  { length: activeDocument.width },
                  (_, columnIndex) =>
                    ((yoke
                      ? activeDocument.width - columnIndex
                      : columnIndex + 1) +
                      (sectionChart?.start ?? 0)) %
                      columnStep ===
                    0 ? (
                      <text
                        key={`column-label-${columnIndex}`}
                        x={(columnIndex + 0.5) * aspect}
                        y={-labelSize * 0.45}
                        textAnchor="middle"
                        fontSize={labelSize}
                      >
                        {(yoke
                          ? activeDocument.width - columnIndex
                          : columnIndex + 1) + (sectionChart?.start ?? 0)}
                      </text>
                    ) : null,
                )}
                {Array.from({ length: visibleHeight }, (_, chartRowIndex) => {
                  const rowNumber =
                    visibleTopRound -
                    chartRowIndex -
                    (sockSection?.offset ?? 0);
                  return rowNumber % rowStep === 0 ||
                    (sockSection && chartRowIndex === visibleHeight - 1) ? (
                    <text
                      key={`row-label-${chartRowIndex}`}
                      x={-2.4}
                      y={chartRowIndex + 0.7}
                      textAnchor="end"
                      fontSize={labelSize}
                    >
                      {rowNumber}
                    </text>
                  ) : null;
                })}
              </g>
              {startX !== undefined ? (
                <g
                  ref={rowStart}
                  className="knit-mode-row-start"
                  transform={`translate(${startX} ${rowIndex + 0.5}) scale(${arrowDirection} 1)`}
                  role="img"
                  aria-label={`Start here, work ${rightToLeft ? "right to left" : "left to right"}`}
                  pointerEvents="none"
                >
                  <path
                    d="M-2.05 0H-.2m-.55-.4.55.4-.55.4"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              ) : null}
            </svg>
          </div>
        </div>

        <aside className="knit-mode-controls">
          {wakeLockSupported ? (
            <div className="knit-wake-row">
              <label className="knit-wake-toggle">
                <span>Keep screen awake</span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={keepScreenAwake}
                  onChange={(event) => setKeepScreenAwake(event.target.checked)}
                />
                <span className="knit-toggle-track" aria-hidden="true" />
              </label>
            </div>
          ) : null}
          {(!sock || region.document.width > 50) && sectionSizeControl}
          {allowFlatChartOptions && widestSection > sectionColumns && (
            <small>
              {pages
                ? `A section needs ${widestSection} columns to keep the cables whole.`
                : "This chart stays in one section because no split keeps every cable whole."}
            </small>
          )}
          {sockSection && (
            <>
              <label className="knit-section-size">
                Max rounds per section
                <select
                  value={sockSectionRows}
                  onChange={(event) => {
                    const next = sockSectionSizes.find(
                      (size) => size === Number(event.target.value),
                    );
                    if (next)
                      onProgressChange({ ...progress, sockSectionRows: next });
                  }}
                >
                  {sockSectionSizes.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </label>
              {sockSections.length > 1 && (
                <label className="knit-section-size">
                  Chart section
                  <select
                    value={sockSection.firstRound}
                    onChange={(event) =>
                      update(
                        Number(event.target.value),
                        0,
                        workIndex(Number(event.target.value), 0),
                      )
                    }
                  >
                    {sockSections.map(({ part, start, end, firstRound }) => (
                      <option key={firstRound} value={firstRound}>
                        {part} · Rounds {start}–{end}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </>
          )}
          {sectionChart ? (
            <div className="knit-section-location">
              {pageCount > 1 && (
                <span>
                  Columns {sectionChart.start + 1}–{sectionChart.end}
                </span>
              )}
              {jumpControl}
            </div>
          ) : null}
          {canOutlineRepeat ? (
            <div
              className="knit-repeat-controls"
              role="group"
              aria-label="Pattern repeat"
            >
              <div>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setRepeatPick(repeatPick ? null : {})}
                >
                  {repeatPick
                    ? "Cancel repeat selection"
                    : savedRepeat
                      ? "Change pattern repeat"
                      : "Mark pattern repeat"}
                </button>
                {savedRepeat && !repeatPick ? (
                  <button
                    type="button"
                    className="text-button"
                    onClick={() =>
                      onProgressChange({ ...progress, cableRepeat: undefined })
                    }
                  >
                    Clear repeat
                  </button>
                ) : null}
              </div>
              {repeatPick ? (
                <small role="status">
                  {repeatPick.first
                    ? "Select the opposite corner of the repeat. You can switch sections if needed."
                    : "Select the first corner of the repeat on the chart."}
                </small>
              ) : savedRepeat ? (
                <small>
                  Pattern repeat marked in red. Rows{" "}
                  {document.height - savedRepeat.endRow}–
                  {document.height - savedRepeat.startRow} · Columns{" "}
                  {savedRepeat.startColumn + 1}–{savedRepeat.endColumn + 1}.
                </small>
              ) : null}
            </div>
          ) : null}
          <div className="knit-mode-options">
            {sock && sock.repeats > 1 ? (
              <p>
                Work{" "}
                {pageCount > 1 ? "all sections of this repeat" : "this repeat"}{" "}
                {sock.repeats} times per round.
              </p>
            ) : sock ? (
              <p>
                This chart shows the full circumference. Work it once per round.
              </p>
            ) : model?.identical ? (
              <p>
                Work{" "}
                {pages && pages.length > 1
                  ? "all sections of this repeat"
                  : "this repeat"}{" "}
                {model.program.startingCounts.length} times per round.
              </p>
            ) : null}
            {markerPage >= 0 && markerPage !== section ? (
              <button onClick={() => navigate(row, markerPage)}>
                Go to marker
              </button>
            ) : null}
            {allowFlatChartOptions ? (
              <>
                <div
                  className={`knit-mode-settings-grid ${isDuplicate ? "single" : ""}`}
                >
                  <label>
                    Technique
                    <select
                      value={document.instructions.technique}
                      onChange={(event) =>
                        onSettingsChange({
                          ...document.instructions,
                          technique: event.target
                            .value as InstructionSettings["technique"],
                        })
                      }
                    >
                      <option value="stranded">Stranded colourwork</option>
                      <option value="intarsia">Intarsia</option>
                      <option value="duplicate">Duplicate stitch</option>
                    </select>
                  </label>
                  {!isDuplicate ? (
                    <label>
                      Construction
                      <select
                        value={document.instructions.construction}
                        onChange={(event) =>
                          onSettingsChange({
                            ...document.instructions,
                            construction: event.target
                              .value as InstructionSettings["construction"],
                          })
                        }
                      >
                        <option value="flat">Worked flat</option>
                        <option value="round">In the round</option>
                      </select>
                    </label>
                  ) : null}
                </div>
                <label className="knit-trim-option">
                  <input
                    type="checkbox"
                    checked={progress.trimBorder}
                    onChange={(event) =>
                      onProgressChange({
                        ...progress,
                        trimBorder: event.target.checked,
                        row: 1,
                        stitch: 0,
                      })
                    }
                  />{" "}
                  Trim empty border
                </label>
              </>
            ) : null}
            <div className="marker-picker" aria-label="Stitch marker style">
              <span>Marker</span>
              {MARKERS.map((choice) => (
                <button
                  key={choice.id}
                  className={
                    progress.markerStyle === choice.id ? "selected" : ""
                  }
                  aria-label={`${choice.label} stitch marker`}
                  title={choice.label}
                  onClick={() =>
                    onProgressChange({ ...progress, markerStyle: choice.id })
                  }
                >
                  {choice.symbol}
                </button>
              ))}
            </div>
            {allowFlatChartOptions && progress.trimBorder && !region.trimmed ? (
              <small>There is no empty outer border to trim.</small>
            ) : null}
          </div>
          <p className="knit-direction">
            {yoke
              ? "Start at centre back and work right to left, in section order."
              : isDuplicate
                ? "Follow each chart row from left to right, or work the duplicate stitches in any order that feels comfortable."
                : `Work this ${activeDocument.instructions.construction === "round" ? "round" : "row"} ${rightToLeft ? "right to left" : "left to right"}.`}{" "}
            {structural
              ? "Skip no-stitch cells and work special stitch actions as shown."
              : "Click any stitch to place your marker there."}
          </p>
          {structural ? (
            <div
              className="knit-row-math"
              aria-label={`${unitName} stitch count`}
            >
              <div>
                <span>Start</span>
                <strong>{rowMath.startingStitches}</strong>
              </div>
              <div
                className={
                  rowMath.change > 0
                    ? "increase"
                    : rowMath.change < 0
                      ? "decrease"
                      : ""
                }
              >
                <span>Change</span>
                <strong>
                  {rowMath.change > 0 ? `+${rowMath.change}` : rowMath.change}
                </strong>
              </div>
              <div>
                <span>End</span>
                <strong>{rowMath.endingStitches}</strong>
              </div>
            </div>
          ) : null}
          {sockSection?.part === "Foot" && displayedRound === 1 && (
            <p className="knit-short-row-prelude">
              {sock?.heel === "forethought"
                ? "Place the waste yarn for the heel before working Foot Round 1."
                : sock?.heel === "flap"
                  ? "Follow the heel and gusset instructions. Work the foot chart on the instep during the gusset."
                  : "Work the short-row heel before starting the foot chart."}
            </p>
          )}
          {hatCrownStart &&
            hatCrownStart.offset > 0 &&
            row === hatCrownStart.round && (
              <p className="knit-short-row-prelude">
                Before Crown Round 1, knit {hatCrownStart.offset}{" "}
                {hatCrownStart.offset === 1 ? "stitch" : "stitches"} in MC and
                move the beginning-of-round marker here. Start at the right edge
                of the first chart section.
              </p>
            )}
          {activeStep ? (
            <div
              className={`knit-current-step ${activeStep.action !== "knit" ? "shaping" : ""}`}
            >
              <span>Current {structural ? "step" : "stitch"}</span>
              <strong>
                {activeStep.action === "knit" && activeStepLabel !== "Skip"
                  ? textureChart
                    ? textureWrongSide
                      ? "Purl "
                      : "Knit "
                    : "Work "
                  : ""}
                {textureWrongSide && activeStep.action === "purl"
                  ? "Knit"
                  : activeStepLabel}
              </strong>
              {activeStep.action === "purl" ? (
                <small>
                  {textureWrongSide
                    ? "Knit this stitch on the wrong side."
                    : "Work one purl stitch as marked."}
                </small>
              ) : activeStep.action === "ktbl" ? null : isUnrenderedStitch(
                  activeStep.action,
                ) ? (
                <small>
                  {textureWrongSide && stitchChartSpan(activeStep.action) > 1
                    ? "Follow your pattern’s wrong-side instructions for this cross."
                    : stitchOption(activeStep.action)?.help}
                </small>
              ) : activeStep.action !== "knit" && activeStepMath ? (
                <small>
                  {activeStepMath.consumes} stitch
                  {activeStepMath.consumes === 1 ? "" : "es"} in →{" "}
                  {activeStepMath.produces} out.
                  {showShapingYarn ? "" : " This is not an MC stitch."}
                </small>
              ) : null}
            </div>
          ) : null}
          {shortRows &&
          !progress.shortRowNoteSeen &&
          row === 1 &&
          section === 0 &&
          progress.stitch === 0 ? (
            <div
              className="knit-short-row-prelude"
              aria-label="Before Round 1 instructions"
            >
              <p>First, work the back-neck short rows.</p>
              <details>
                <summary>Written steps</summary>
                {shortRows.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </details>
            </div>
          ) : null}
          <div
            className="knit-sequence"
            aria-label="Current row colour sequence"
          >
            {sequence.map((run, index) => (
              <span
                key={`${run.action}-${run.colorId}-${index}`}
                className={run.action === "knit" ? "" : "stitch-action"}
              >
                {run.action === "knit" ? (
                  <i style={{ background: palette.get(run.colorId) }} />
                ) : null}
                {run.label} {run.showCount ? run.count : ""}
              </span>
            ))}
          </div>
          {progressionControls}
          <div className="knit-step-controls">
            <button
              onClick={() => changeStitch(-1)}
              disabled={
                pages
                  ? previousYokeStep === position
                  : row === 1 && stitch === 0
              }
            >
              Previous {structural ? "step" : "stitch"}
            </button>
            <button
              onClick={() => changeStitch(1)}
              disabled={
                pages
                  ? nextYokeStep === position
                  : row === activeDocument.height &&
                    stitch === orderedRowSteps.length
              }
            >
              Next {structural ? "step" : "stitch"}
            </button>
          </div>
          <button className="knit-reset" onClick={() => update(1, 0, 0)}>
            Start again from {yoke || sock ? "round" : "row"} 1
          </button>
          <p className="knit-keyboard-hint">
            Use the left and right arrow keys for{" "}
            {structural ? "steps" : "stitches"}, the up and down arrow keys for
            {yoke ? "sections and rounds" : "rows"}, or press Space for the next{" "}
            {structural ? "step" : "stitch"}. Your place is remembered for this
            chart.
          </p>
        </aside>
      </div>
    </section>
  );
}
