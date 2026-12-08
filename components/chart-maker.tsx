"use client";
import "@/app/yoke-designer/yoke.css";
import "@/app/garment-studio/garment-editor.css";

import Link from "next/link";
import { useSocialEditTracking } from "./use-social-edit-tracking";
import { MAX_PALETTE_COLOURS, nextPaletteColour } from "@/lib/palette-colours";
import { useChartEditorState } from "./use-chart-editor-state";
import { recordClubCopyEdited, recordUsage } from "@/lib/usage-analytics";
import { SharePreview } from "./share-preview";
import { stringifyKnitplot } from "@/lib/yoke-program-wire";
import { useSyncedDraft } from "@/components/use-synced-draft";
import { ColourPalettePanel } from "@/components/colour-palette-panel";
import { StitchPalettePanel } from "@/components/stitch-palette-panel";
import { ChartMeasurementsPanel } from "@/components/chart-measurements-panel";
import { AccountAvatar } from "@/components/account-avatar";
import { SetStateAction, useEffect, useMemo, useRef, useState } from "react";
import { ChartGrid } from "@/components/chart-grid";
import { YokeEditor } from "@/components/yoke-editor";
import { YokeKnittedPreview } from "@/components/yoke-knitted-preview";
import { restoreYokeHistoryDocument } from "@/lib/yoke-history";
import {
  emptyStitchDraft,
  type YokeStitchDraft,
} from "@/components/use-yoke-stitches";
import { YokePlanDialog } from "@/components/yoke-plan-dialog";
import { ExportTools } from "@/components/export-tools";
import { ImageImporter } from "@/components/image-importer";
import { InstructionsView } from "@/components/instructions-view";
import { ConnectedKnitPreview } from "@/components/connected-knit-preview";
import { PreviewZoom } from "@/components/preview-zoom";
import { StudioChartStack } from "@/components/studio-chart-stack";
import { ChartBarActions } from "@/components/chart-bar-actions";
import { ChartTabSwitcher } from "@/components/chart-tab-switcher";
import {
  defaultKnitProgress,
  KnitMode,
  KnitProgress,
} from "@/components/knit-mode";
import { OnboardingTour } from "@/components/onboarding-tour";
import { PatternChartImporter } from "@/components/pattern-chart-importer";
import {
  ChartDocument,
  cloneDocument,
  copyStitchCellColors,
  defaultDocument,
  flipGrid,
  hasCableStitches,
  hasUnrenderedStitches,
  isUnrenderedStitch,
  mirrorStitchLayers,
  paintYarnCells,
  recolourStitchType,
  yarnFillTargets,
  paintStitchCells,
  stitchFillTargets,
  MAX_CHART_ROWS,
  MAX_CHART_STITCHES,
  resizeCellsCentered,
  resizeStitchActionsCentered,
  rotateGridClockwise,
  scaleCells,
  scaleStitchActions,
  stitchActionOptions,
  stitchChartSpan,
  unsupportedStitchPreviewMessage,
  stitchPaletteFromActions,
  StitchAction,
  StitchPaletteAction,
} from "@/lib/chart";
import type { Viewer } from "@/lib/auth";
import {
  canRotateSelection,
  reduceSelectionEdit,
  type SelectionEdit,
} from "@/lib/chart-selection";
import { copyChartSelection, pasteChartSelection } from "@/lib/chart-clipboard";
import { cloudVersionToken } from "@/lib/cloud-revision";
import {
  tutorialExampleDocument,
  type TutorialExample,
} from "@/lib/tutorial-examples";

import {
  STORAGE_KEY,
  INITIAL_TAB_ID,
  MAX_CHART_TABS,
  readWorkspace,
  type ChartTab,
} from "@/lib/workspace";
import {
  createPreviewSettings,
  type PreviewSettings,
} from "@/lib/chart-schema";
import { remember, travelHistory, type TabHistory } from "@/lib/history";
import { useCloudSync } from "@/components/use-cloud-sync";
import { responseJson } from "@/lib/http";
import { tabSnapshot, workspaceSave } from "@/lib/workspace";
import { samePreviewFabric } from "@/lib/preview-freshness";
import { useLocalWorkspace } from "@/components/use-local-workspace";
import { useCloudRecovery } from "@/components/use-cloud-recovery";
import { FeedbackForm } from "@/components/feedback-form";
import { useChartEditorShortcuts } from "@/components/use-chart-editor-shortcuts";
import { ChartShortcutsDialog } from "@/components/chart-shortcuts-dialog";
import { SelectionResizeDialog } from "@/components/selection-resize-dialog";
import { useFloatingPlacement } from "@/components/use-floating-placement";
import { GarmentSetupDialog } from "@/components/garment-setup-dialog";
import {
  hatKnitChart,
  hatUnifiedChart,
  moveHatDecrease,
  updateHatUnifiedChart,
} from "@/lib/hat-crown-chart";
import { isTallNarrowChart } from "@/lib/compact-chart";
import { GarmentKnitPreview } from "@/components/garment-knit-preview";
import { GarmentInstructions } from "@/components/garment-instructions";
import { SockEditorSettings } from "@/components/sock-editor-settings";
import { FloatWarningsPanel } from "@/components/float-warnings-panel";
import { defaultFloatLimit } from "@/lib/float-warnings";
import { DrawingOrientationButton } from "@/components/drawing-orientation-button";
import {
  compactSockChart,
  garmentChartLayout,
  sockChartPart,
  sockPartRows,
  sockYarnFields,
  updateSockChartPart,
  type GarmentKind,
  type GarmentSettings,
  type SockChartPart,
} from "@/lib/garment-studio";

type RepeatStyle = "normal" | "mirrored";
function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

type ChartMakerProps = {
  viewer: Viewer | null;
  accountsEnabled: boolean;
  feedbackFormId?: string;
  localTestChart?: ChartDocument;
  /** Optional local observer; production defaults to privacy-gated analytics. */
  onDesignEditConfirmed?: () => void;
  onDownloadConfirmed?: () => void;
  initialGarment?: GarmentKind;
};

export function ChartMaker({
  viewer,
  accountsEnabled,
  feedbackFormId,
  localTestChart,
  onDesignEditConfirmed,
  onDownloadConfirmed,
  initialGarment,
}: ChartMakerProps) {
  const [tabs, setTabs] = useState<ChartTab[]>([
    {
      id: INITIAL_TAB_ID,
      document: cloneDocument(defaultDocument),
      knitProgress: { ...defaultKnitProgress },
      preview: createPreviewSettings(),
    },
  ]);
  const [activeTabId, setActiveTabId] = useState(INITIAL_TAB_ID);
  const [yokeStitchDrafts, setYokeStitchDrafts] = useState<
    Record<string, YokeStitchDraft>
  >({});
  const hasPendingYokeStitches = tabs.some(
    (tab) => yokeStitchDrafts[tab.id]?.edits.length,
  );
  function confirmLeavingEditor(event: { preventDefault(): void }) {
    if (
      hasPendingYokeStitches &&
      !window.confirm(
        "You have unapplied shaping changes. Leave without applying them?",
      )
    )
      event.preventDefault();
  }
  useEffect(() => {
    if (!hasPendingYokeStitches) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasPendingYokeStitches]);
  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? tabs[0];
  const document = activeTab.document;
  const previewUnsupported = useMemo(
    () => hasUnrenderedStitches(document),
    [document],
  );
  const hasCables = useMemo(
    () => hasCableStitches(document.stitchActions),
    [document.stitchActions],
  );
  const garment = garmentChartLayout(document);
  const isSock = garment?.settings.kind === "sock";
  const isHat = garment?.settings.kind === "hat";
  const compactSock = compactSockChart(document);
  const splitSock = sockPartRows(document) > 0;
  const {
    tool,
    setTool,
    structureAction,
    setStructureAction,
    stitchPickerOpen,
    setStitchPickerOpen,
    selectedColor,
    setSelectedColor,
    chartZoom,
    setChartZoom,
    selection,
    setSelection,
    selectionMode,
    setSelectionMode,
    selectionMenuOpen,
    setSelectionMenuOpen,
    selectionMenuRef,
    selectionMenuButtonRef,
    selectionClipboard,
    setSelectionClipboard,
    pasteError,
    setPasteError,
    pickingYarn,
    setPickingYarn,
    chooseDrawingTool: selectDrawingTool,
    resetChartEditor,
  } = useChartEditorState();
  const [histories, setHistories] = useState<Record<string, TabHistory>>({
    [INITIAL_TAB_ID]: { past: [], future: [] },
  });
  const [previewDocuments, setPreviewDocuments] = useState<
    Record<string, ChartDocument>
  >(() => ({ [INITIAL_TAB_ID]: tabs[0].document }));
  const preview = activeTab.preview;
  const upsideDown = preview.drawingUpsideDown ?? false;
  const previewDocument = previewDocuments[activeTabId] ?? document;
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [knitModeOpen, setKnitModeOpen] = useState(false);
  const [newChartOpen, setNewChartOpen] = useState(false);
  const newChartMenuRef = useRef<HTMLDivElement>(null);
  const newChartButtonRef = useRef<HTMLButtonElement>(null);
  const [loaded, setLoaded] = useState(false);
  const tabListRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = tabListRef.current;
    if (!list) return;
    const showActive = () => {
      const selected = list.querySelector(".chart-tab.active");
      if (!selected) return;
      const viewport = list.getBoundingClientRect();
      const tab = selected.getBoundingClientRect();
      if (tab.left < viewport.left) list.scrollLeft += tab.left - viewport.left;
      else if (tab.right > viewport.right)
        list.scrollLeft += tab.right - viewport.right;
    };
    showActive();
    const resize = new ResizeObserver(showActive);
    resize.observe(list);
    return () => resize.disconnect();
  }, [activeTabId, loaded, tabs.length]);
  const [newYokeOpen, setNewYokeOpen] = useState(false);
  const [newGarment, setNewGarment] = useState(initialGarment);
  const [editingSockTab, setEditingSockTab] = useState<string | null>(null);
  const [moveDecrease, setMoveDecrease] = useState<{
    tab: string;
    from?: number;
  } | null>(null);
  const hatRepeatCount = garment?.settings.repeats ?? 1;
  const hatChartView = preview.hatChartView ?? "repeat";
  const hatRepeat = Math.min(preview.hatViewingRepeat ?? 0, hatRepeatCount - 1);
  const shownHatRepeat = hatChartView === "repeat" ? hatRepeat : undefined;
  const linkHatRepeats =
    shownHatRepeat !== undefined && preview.hatEditScope === "all";
  const fullHatGrid = useMemo(
    () => (isHat ? hatUnifiedChart(document) : undefined),
    [document, isHat],
  );
  const hatKnitView = useMemo(
    () => (knitModeOpen && fullHatGrid ? hatKnitChart(fullHatGrid) : undefined),
    [knitModeOpen, fullHatGrid],
  );
  const hatGrid = useMemo(() => {
    if (!isHat) return undefined;
    return shownHatRepeat === undefined || hatRepeatCount === 1
      ? fullHatGrid
      : hatUnifiedChart(document, shownHatRepeat);
  }, [document, fullHatGrid, isHat, shownHatRepeat, hatRepeatCount]);
  const compactDrawing =
    !isSock && isTallNarrowChart(hatGrid?.document ?? document);
  function studioDrawable(chart: ChartDocument, part: SockChartPart) {
    return (
      hatUnifiedChart(chart, shownHatRepeat)?.document ||
      sockChartPart(chart, part)
    );
  }
  function updateStudioDrawable(
    chart: ChartDocument,
    part: SockChartPart,
    update: (section: ChartDocument) => ChartDocument,
  ) {
    return chart.garment?.kind === "hat"
      ? updateHatUnifiedChart(chart, update, shownHatRepeat, linkHatRepeats)
      : updateSockChartPart(chart, part, update);
  }
  const [activeSockPart, setActiveSockPart] = useState<SockChartPart>("leg");
  const sockChartView = preview.sockChartView ?? "both";
  const showBothSockCharts = splitSock && sockChartView === "both";
  const editPart = splitSock
    ? sockChartView === "both"
      ? activeSockPart
      : sockChartView
    : "leg";
  const editDocument = hatGrid?.document ?? sockChartPart(document, editPart);
  function chooseDrawingTool(tool: Parameters<typeof selectDrawingTool>[0]) {
    if (moveDecrease?.tab === activeTabId) {
      setMoveDecrease(null);
      setPasteError("");
    }
    selectDrawingTool(tool);
  }
  const placement = useFloatingPlacement<{
    base: ChartDocument;
    part: SockChartPart;
    result: ReturnType<typeof reduceSelectionEdit>;
  }>();
  const floating =
    placement.value?.base === document && placement.value.part === editPart
      ? placement.value.result
      : null;
  const [tourFileOpen, setTourFileOpen] = useState(false);
  const [patternImporterOpen, setPatternImporterOpen] = useState(false);
  const [dimensionDraft, setDimensionDraft] = useSyncedDraft(
    `${activeTabId}:${document.width}:${document.height}`,
    {
      width: String(document.width),
      height: String(document.height),
    },
  );
  const [gaugeDraft, setGaugeDraft] = useSyncedDraft(
    `${activeTabId}:${document.gaugeStitches}:${document.gaugeRows}:${document.gaugeMeasure}`,
    {
      stitches: String(document.gaugeStitches),
      rows: String(document.gaugeRows),
      measure: String(document.gaugeMeasure),
    },
  );
  const [resizeDialogOpen, setResizeDialogOpen] = useState(false);
  const [selectionResizeOpen, setSelectionResizeOpen] = useState(false);
  const [closingTabId, setClosingTabId] = useState<string | null>(null);
  const [closingBusy, setClosingBusy] = useState(false);
  const [cloudSaveState, setCloudSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [cloudSaveMessage, setCloudSaveMessage] = useState("");
  const [restoreError, setRestoreError] = useState("");
  const [storageReady, setStorageReady] = useState(false);
  const [initialStorageValue, setInitialStorageValue] = useState<string | null>(
    null,
  );
  const localWorkspace = useLocalWorkspace(
    tabs,
    activeTabId,
    loaded && storageReady,
    initialStorageValue,
  );
  const cloudStatus = useCloudSync(
    tabs,
    activeTabId,
    loaded && !!viewer,
    setTabs,
  );
  const recovery = useCloudRecovery({
    workspace: workspaceSave(tabs, activeTabId),
    persist: localWorkspace.persist,
    canRecover: cloudStatus.canRecover,
    clearConflict: cloudStatus.forgetFailed,
    commit: (next) => {
      const incoming = next.tabs.find(
        (tab) => !tabs.some((existing) => existing.id === tab.id),
      )!;
      setTabs(next.tabs);
      setActiveTabId(next.activeTabId);
      setPreviewDocuments((current) => ({
        ...current,
        [incoming.id]: incoming.document,
      }));
      if (next.activeTabId !== activeTabId) prepareTabView(incoming.document);
    },
  });
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!newChartOpen && !selectionMenuOpen) return;
    function dismissOutside(event: PointerEvent) {
      if (!(event.target instanceof Node)) return;
      if (newChartOpen && !newChartMenuRef.current?.contains(event.target))
        setNewChartOpen(false);
      if (
        selectionMenuOpen &&
        !selectionMenuRef.current?.contains(event.target)
      )
        setSelectionMenuOpen(false);
    }
    window.addEventListener("pointerdown", dismissOutside);
    return () => window.removeEventListener("pointerdown", dismissOutside);
  }, [newChartOpen, selectionMenuOpen, selectionMenuRef, setSelectionMenuOpen]);

  const history = histories[activeTabId] ?? { past: [], future: [] };
  const past = history.past;
  const future = history.future;

  function setDocument(update: SetStateAction<ChartDocument>) {
    setTabs((currentTabs) =>
      currentTabs.map((tab) => {
        if (tab.id !== activeTabId) return tab;
        const nextDocument =
          typeof update === "function"
            ? (update as (current: ChartDocument) => ChartDocument)(
                tab.document,
              )
            : update;
        return { ...tab, document: nextDocument };
      }),
    );
  }

  function updatePreviewSettings(update: Partial<PreviewSettings>) {
    setTabs((currentTabs) =>
      currentTabs.map((tab) =>
        tab.id === activeTabId
          ? { ...tab, preview: { ...tab.preview, ...update } }
          : tab,
      ),
    );
  }

  function floatWarningsPanel() {
    return (
      <FloatWarningsPanel
        key={activeTabId}
        document={document}
        enabled={preview.floatWarningsEnabled ?? true}
        limit={preview.floatWarningLimit ?? defaultFloatLimit}
        onEnabledChange={(floatWarningsEnabled) =>
          updatePreviewSettings({ floatWarningsEnabled })
        }
        onLimitChange={(floatWarningLimit) =>
          updatePreviewSettings({ floatWarningLimit })
        }
      />
    );
  }

  function clampActiveKnitProgress(width: number, height: number) {
    setTabs((current) =>
      current.map((tab) =>
        tab.id === activeTabId
          ? {
              ...tab,
              knitProgress: {
                ...tab.knitProgress,
                row: clamp(tab.knitProgress.row, 1, height),
                stitch: clamp(tab.knitProgress.stitch, 0, width),
              },
            }
          : tab,
      ),
    );
  }

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Browser storage can only be restored after hydration; this runs once, not on edits.
      setInitialStorageValue(raw);
      if (raw) {
        const { workspace, rejectedTabs } = readWorkspace(JSON.parse(raw));
        if (rejectedTabs) {
          // Keep the original intact for recovery before replacing it with validated tabs.
          window.localStorage.setItem(STORAGE_KEY + "-recovery", raw);
          setRestoreError(
            "Some saved tabs could not be read. Their original data is kept in browser storage for recovery.",
          );
        }
        setTabs(workspace.tabs);
        setActiveTabId(workspace.activeTabId);
        setHistories(
          Object.fromEntries(
            workspace.tabs.map((tab) => [tab.id, { past: [], future: [] }]),
          ),
        );
        setPreviewDocuments(
          Object.fromEntries(
            workspace.tabs.map((tab) => [tab.id, tab.document]),
          ),
        );
        const active = workspace.tabs.find(
          (tab) => tab.id === workspace.activeTabId,
        )!;
        setSelectedColor(
          active.document.palette[1]?.id ?? active.document.palette[0].id,
        );
      }
      setStorageReady(true);
    } catch {
      setRestoreError(
        "Your saved workspace could not be read and has not been overwritten. Download any new work from File before closing this page.",
      );
    } finally {
      setLoaded(true);
    }
  }, [setSelectedColor]);

  const stitchPalette =
    document.stitchPalette ?? stitchPaletteFromActions(document.stitchActions);

  function rememberCurrent() {
    setHistories((current) => ({
      ...current,
      [activeTabId]: remember(
        current[activeTabId] ?? { past: [], future: [] },
        document,
      ),
    }));
  }

  function commit(update: (current: ChartDocument) => ChartDocument) {
    rememberCurrent();
    setDocument((current) => update(current));
  }

  function changeGarmentSetting<K extends keyof GarmentSettings>(
    field: K,
    value: GarmentSettings[K],
  ) {
    if (!document.garment || document.garment[field] === value) return;
    const update = (current: ChartDocument) =>
      current.garment
        ? { ...current, garment: { ...current.garment, [field]: value } }
        : current;
    commit(update);
    setPreviewDocuments((current) => {
      const preview = current[activeTabId] ?? document;
      // Keep pending chart edits separate from the live garment controls.
      const addedYarn =
        typeof value === "string" &&
        !preview.palette.some((p) => p.id === value)
          ? document.palette.find((p) => p.id === value)
          : undefined;
      const next = update(preview);
      return {
        ...current,
        [activeTabId]: addedYarn
          ? { ...next, palette: [...next.palette, addedYarn] }
          : next,
      };
    });
  }

  function applySockPlan(next: ChartDocument) {
    commit(() => next);
    setPreviewDocuments((current) => ({ ...current, [activeTabId]: next }));
    if (isHat) {
      setSelection(null);
      setMoveDecrease(null);
      const full = hatUnifiedChart(next)?.document;
      if (full) clampActiveKnitProgress(full.width, full.height);
      return;
    }
    if (
      next.width !== document.width ||
      next.height !== document.height ||
      sockPartRows(next) !== sockPartRows(document)
    ) {
      clampActiveKnitProgress(next.width, next.height);
      setSelection(null);
    }
  }

  function pickHatDecrease(row: number) {
    if (!hatGrid || !moveDecrease || moveDecrease.tab !== activeTabId) return;
    const round = hatGrid.crownRows - row;
    if (round < 1) {
      setPasteError("Choose a round in the crown above the body.");
      return;
    }
    if (moveDecrease.from === undefined) {
      if (!hatGrid.plan.decreaseRounds.includes(round)) {
        setPasteError("Choose a crown round with a decrease symbol.");
        return;
      }
      setMoveDecrease({ tab: activeTabId, from: round });
      setPasteError("");
      return;
    }
    if (round === moveDecrease.from) {
      setMoveDecrease({ tab: activeTabId });
      return;
    }
    const next = moveHatDecrease(document, moveDecrease.from, round);
    if (next.chart) {
      applySockPlan(next.chart);
      setPasteError("");
    } else setPasteError(next.error);
  }

  function activateSockPart(part: SockChartPart) {
    setActiveSockPart(part);
    if (part !== editPart) {
      setSelection(null);
      setPasteError("");
    }
  }

  function changeSockChartView(
    view: NonNullable<PreviewSettings["sockChartView"]>,
  ) {
    activateSockPart(view === "both" ? editPart : view);
    updatePreviewSettings({ sockChartView: view });
  }

  function changeHatEditorView(update: Partial<PreviewSettings>) {
    placement.cancel();
    setSelection(null);
    setPasteError("");
    setMoveDecrease(null);
    setPickingYarn(false);
    updatePreviewSettings(update);
  }

  const requestSocialEdit = useSocialEditTracking(
    document,
    activeTabId,
    onDesignEditConfirmed,
  );

  function recordDrawingEdit() {
    requestSocialEdit();
    recordClubCopyEdited(activeTabId);
    recordUsage({
      account: viewer ? "signed_in" : "guest",
      chart_type: document.yoke ? "yoke" : "regular",
    });
  }

  function commitDrawing(update: (current: ChartDocument) => ChartDocument) {
    commit(update);
    recordDrawingEdit();
  }

  function stepHistory(direction: "undo" | "redo") {
    if (!(direction === "undo" ? past : future).length) return;
    const next = travelHistory(history, document, direction);
    const restored = restoreYokeHistoryDocument(document, next.document);
    setHistories((current) => ({ ...current, [activeTabId]: next.history }));
    setDocument(restored);
    const resized =
      restored.width !== document.width ||
      restored.height !== document.height ||
      sockPartRows(restored) !== sockPartRows(document);
    if (resized) {
      setSelection(null);
      clampActiveKnitProgress(restored.width, restored.height);
    }

    const before = document.garment;
    const after = restored.garment;
    if (before?.kind === "hat" && after?.kind === "hat") {
      const crown = (settings: GarmentSettings) => ({
        crownStyle: settings.crownStyle,
        spiralPlainRounds: settings.spiralPlainRounds,
        crownDecreaseRounds: settings.crownDecreaseRounds,
        crownStartOffset: settings.crownStartOffset,
        crownColours: settings.crownColours,
      });
      const fitChanged =
        resized ||
        restored.gaugeStitches !== document.gaugeStitches ||
        restored.gaugeRows !== document.gaugeRows ||
        restored.gaugeMeasure !== document.gaugeMeasure ||
        restored.gaugeUnit !== document.gaugeUnit ||
        before.repeats !== after.repeats ||
        before.trimRounds !== after.trimRounds ||
        before.brim !== after.brim ||
        before.brimRib !== after.brimRib;
      if (fitChanged) {
        setPreviewDocuments((current) => ({
          ...current,
          [activeTabId]: restored,
        }));
      } else if (
        before.brimYarn !== after.brimYarn ||
        JSON.stringify(crown(before)) !== JSON.stringify(crown(after))
      ) {
        setPreviewDocuments((current) => {
          const rendered = current[activeTabId] ?? document;
          if (samePreviewFabric(rendered, document))
            return { ...current, [activeTabId]: restored };
          if (rendered.garment?.kind !== "hat") return current;
          // Update the crown without refreshing pending body paint.
          const yarns = new Set(after.crownColours?.flat());
          const palette = [
            ...rendered.palette,
            ...restored.palette.filter(
              ({ id }) =>
                yarns.has(id) &&
                !rendered.palette.some((yarn) => yarn.id === id),
            ),
          ];
          return {
            ...current,
            [activeTabId]: {
              ...rendered,
              garment: {
                ...rendered.garment,
                ...crown(after),
                brimYarn: after.brimYarn,
              },
              palette,
            },
          };
        });
      }
      return;
    }
    if (before?.kind !== "sock" || after?.kind !== "sock") return;
    const planChanged =
      resized ||
      restored.gaugeStitches !== document.gaugeStitches ||
      restored.gaugeRows !== document.gaugeRows ||
      restored.gaugeMeasure !== document.gaugeMeasure ||
      restored.gaugeUnit !== document.gaugeUnit ||
      before.repeats !== after.repeats ||
      before.trimRounds !== after.trimRounds ||
      before.cuffRib !== after.cuffRib ||
      before.heel !== after.heel ||
      before.footLength !== after.footLength ||
      before.footColourwork !== after.footColourwork;
    if (planChanged) {
      // Sock plans are previewed immediately when applied; history should do
      // the same so an obsolete heel, gauge, or chart split isn’t left visible.
      setPreviewDocuments((current) => ({
        ...current,
        [activeTabId]: restored,
      }));
      return;
    }
    const changedYarns = sockYarnFields.filter(
      (field) => before[field] !== after[field],
    );
    if (!changedYarns.length) return;
    setPreviewDocuments((current) => {
      const rendered = current[activeTabId] ?? document;
      if (!rendered.garment) return current;
      if (samePreviewFabric(rendered, document))
        return { ...current, [activeTabId]: restored };
      // Keep unrefreshed artwork pending when restoring a live section colour.
      const settings = { ...rendered.garment };
      const palette = [...rendered.palette];
      for (const field of changedYarns) {
        settings[field] = after[field];
        const yarn = restored.palette.find(({ id }) => id === after[field]);
        if (yarn && !palette.some(({ id }) => id === yarn.id))
          palette.push(yarn);
      }
      return {
        ...current,
        [activeTabId]: { ...rendered, garment: settings, palette },
      };
    });
  }

  function undo() {
    stepHistory("undo");
  }

  function redo() {
    stepHistory("redo");
  }

  function paint(
    row: number,
    column: number,
    shouldFill: boolean,
    part = editPart,
  ) {
    if (hatGrid && !hatGrid.source[row]?.[column]) return;
    const drawingDocument = studioDrawable(document, part);
    const setDrawingDocument = (
      update: (current: ChartDocument) => ChartDocument,
    ) => setDocument((current) => updateStudioDrawable(current, part, update));
    if (structureAction && stitchChartSpan(structureAction) > 1) {
      if (shouldFill) return;
      if (column + stitchChartSpan(structureAction) > drawingDocument.width) {
        setPasteError("That cable needs more room to the right.");
        return;
      }
      setPasteError("");
      recordDrawingEdit();
      setDrawingDocument((current) =>
        paintStitchCells(current, [[row, column]], structureAction),
      );
      return;
    }
    // Record intentional chart edits, without serializing all cells on every render.
    const colorId = tool === "eraser" ? document.palette[0].id : selectedColor;
    if (
      structureAction
        ? (drawingDocument.stitchActions?.[row]?.[column] ?? "knit") !==
          structureAction
        : drawingDocument.cells[row]?.[column] !== colorId ||
          drawingDocument.stitchCellColors?.[row]?.[column]
    )
      recordDrawingEdit();
    if (structureAction) {
      setDrawingDocument((current) => {
        if (shouldFill) {
          return paintStitchCells(
            current,
            stitchFillTargets(current, row, column, tool === "row-fill"),
            structureAction,
          );
        }
        const targets = new Set([`${row}:${column}`]);
        if (
          current.guides.symmetry === "horizontal" ||
          current.guides.symmetry === "both"
        )
          targets.add(`${row}:${current.width - column - 1}`);
        if (
          current.guides.symmetry === "vertical" ||
          current.guides.symmetry === "both"
        )
          targets.add(`${current.height - row - 1}:${column}`);
        if (current.guides.symmetry === "both")
          targets.add(
            `${current.height - row - 1}:${current.width - column - 1}`,
          );
        return paintStitchCells(
          current,
          [...targets].map(
            (target) => target.split(":").map(Number) as [number, number],
          ),
          structureAction,
        );
      });
      return;
    }
    setDrawingDocument((current) => {
      if (shouldFill) {
        return paintYarnCells(
          current,
          yarnFillTargets(
            current,
            row,
            column,
            tool === "row-fill",
            hatGrid?.crownRows,
          ),
          colorId,
        );
      }
      const targets = new Set([`${row}:${column}`]);
      if (
        current.guides.symmetry === "horizontal" ||
        current.guides.symmetry === "both"
      ) {
        targets.add(`${row}:${current.width - column - 1}`);
      }
      if (
        current.guides.symmetry === "vertical" ||
        current.guides.symmetry === "both"
      ) {
        targets.add(`${current.height - row - 1}:${column}`);
      }
      if (current.guides.symmetry === "both") {
        targets.add(
          `${current.height - row - 1}:${current.width - column - 1}`,
        );
      }
      return paintYarnCells(
        current,
        [...targets].map(
          (target) => target.split(":").map(Number) as [number, number],
        ),
        colorId,
      );
    });
  }

  function applyGaugeDraft(field: "stitches" | "rows" | "measure") {
    const fallback =
      field === "stitches"
        ? document.gaugeStitches
        : field === "rows"
          ? document.gaugeRows
          : document.gaugeMeasure;
    const parsed =
      gaugeDraft[field].trim() === "" ? Number.NaN : Number(gaugeDraft[field]);
    const next = Number.isFinite(parsed) ? clamp(parsed, 1, 100) : fallback;
    const documentField =
      field === "stitches"
        ? "gaugeStitches"
        : field === "rows"
          ? "gaugeRows"
          : "gaugeMeasure";
    if (next !== fallback)
      commit((current) => ({ ...current, [documentField]: next }));
    setGaugeDraft((current) => ({ ...current, [field]: String(next) }));
  }

  function applySelectionEdit(action: SelectionEdit) {
    const state = { document: editDocument, selection };
    const next = reduceSelectionEdit(state, action);
    if (next === state) return;
    commit((current) =>
      updateStudioDrawable(current, editPart, (section) =>
        current === document
          ? next.document
          : reduceSelectionEdit({ document: section, selection }, action)
              .document,
      ),
    );
    setSelection(next.selection);
    recordDrawingEdit();
  }

  function fillSelection() {
    applySelectionEdit({ type: "fill-yarn", color: selectedColor });
  }

  function applyStructureToSelection() {
    if (structureAction)
      applySelectionEdit({ type: "fill-stitch", stitch: structureAction });
  }

  function copySelection() {
    const copied = copyChartSelection(editDocument, selection, activeTabId);
    if (copied) setSelectionClipboard(copied);
    setPasteError("");
  }

  function cutSelection() {
    copySelection();
    applySelectionEdit({ type: "cut" });
  }

  function pasteSelection() {
    if (!selectionClipboard) return;
    try {
      if (
        garment &&
        selectionClipboard.block.stitchActions.some((row) =>
          row.some(isUnrenderedStitch),
        )
      ) {
        throw new Error(
          "Cable and lace stitches can only be placed in regular charts.",
        );
      }
      const next = pasteChartSelection(
        editDocument,
        selection,
        activeTabId,
        selectionClipboard,
      );
      if (next.document !== editDocument)
        commitDrawing((current) =>
          updateStudioDrawable(current, editPart, () => next.document),
        );
      setSelection(next.selection);
      chooseDrawingTool("select");
      setPasteError("");
    } catch (error) {
      setPasteError(
        error instanceof Error ? error.message : "Couldn’t paste here.",
      );
    }
  }

  function moveSelection(rows: number, columns: number) {
    applySelectionEdit({ type: "move", rows, columns });
  }

  function moveSelectionInView(rows: number, columns: number) {
    if (!selection) return;
    const direction = isSock && upsideDown ? -1 : 1;
    const pending = placement.current();
    const previous =
      pending?.base === document && pending.part === editPart
        ? pending.result.selection
        : null;
    const delta = (
      start: number,
      end: number,
      nextStart: number,
      nextEnd: number,
    ) => Math.min(nextStart, nextEnd) - Math.min(start, end);
    const result = reduceSelectionEdit(
      { document: editDocument, selection },
      {
        type: "move",
        rows:
          rows * direction +
          (previous
            ? delta(
                selection.startRow,
                selection.endRow,
                previous.startRow,
                previous.endRow,
              )
            : 0),
        columns:
          columns * direction +
          (previous
            ? delta(
                selection.startColumn,
                selection.endColumn,
                previous.startColumn,
                previous.endColumn,
              )
            : 0),
      },
    );
    if (result.document === editDocument) {
      placement.cancel();
      return;
    }
    placement.schedule({ base: document, part: editPart, result }, (next) => {
      commitDrawing((current) =>
        current === next.base
          ? updateStudioDrawable(current, next.part, () => next.result.document)
          : current,
      );
      setSelection(next.result.selection);
    });
  }

  function changeChartZoom(step: number) {
    setChartZoom((value) => clamp(value + step * 50, 100, 400));
  }

  useChartEditorShortcuts(loaded && !knitModeOpen, (event) => {
    const key = event.key.toLowerCase();
    if (key === "escape" && moveDecrease?.tab === activeTabId) {
      setMoveDecrease(null);
      setPasteError("");
      return true;
    }
    if (key === "?" && !event.metaKey && !event.ctrlKey) {
      setShortcutsOpen(true);
      return true;
    }
    if (document.yoke) return false;
    if (event.metaKey || event.ctrlKey) {
      if (key === "z" || key === "y") {
        if (key === "y" || event.shiftKey) redo();
        else undo();
        return true;
      }
      if (event.shiftKey) return false;
      if (key === "a") {
        setSelectionMode("area");
        setSelectionMenuOpen(false);
        chooseDrawingTool("select");
        setSelection({
          startRow: 0,
          startColumn: 0,
          endRow: editDocument.height - 1,
          endColumn: editDocument.width - 1,
        });
        setPasteError("");
        return true;
      }
      if (
        (key === "c" || key === "x") &&
        selection &&
        !window.getSelection()?.toString()
      ) {
        if (key === "c") copySelection();
        else cutSelection();
        return true;
      }
      if (key === "v" && selectionClipboard) {
        pasteSelection();
        return true;
      }
      return false;
    }
    if (key === "escape" && pickingYarn) {
      setPickingYarn(false);
      return true;
    }
    if (key === "escape" && selection) {
      setSelection(null);
      setPasteError("");
      return true;
    }
    if (key === "[" || key === "]") {
      const index = document.palette.findIndex(
        ({ id }) => id === selectedColor,
      );
      const length = document.palette.length;
      setSelectedColor(
        document.palette[
          (Math.max(0, index) + (key === "]" ? 1 : -1) + length) % length
        ].id,
      );
      setStructureAction(null);
      setStitchPickerOpen(false);
      return true;
    }
    switch (key) {
      case "r":
        if (!isSock && !isHat) return false;
        chooseDrawingTool("row-fill");
        setSelectionMenuOpen(false);
        return true;
      case "u":
        if (!isSock) return false;
        if (!event.repeat) toggleDrawingOrientation();
        return true;
      case "1":
      case "2":
      case "3":
        if (!splitSock) return false;
        if (!event.repeat)
          changeSockChartView(
            key === "1" ? "leg" : key === "2" ? "foot" : "both",
          );
        return true;
      case "d":
      case "f":
      case "e":
      case "s":
        chooseDrawingTool(
          ({ d: "pencil", f: "fill", e: "eraser", s: "select" } as const)[key],
        );
        setSelectionMenuOpen(false);
        return true;
      case "i":
        if (!event.repeat) {
          setPickingYarn((active) => !active);
          setSelectionMenuOpen(false);
        }
        return true;
      case "+":
      case "=":
        changeChartZoom(1);
        return true;
      case "-":
        changeChartZoom(-1);
        return true;
      case "0":
        setChartZoom(100);
        return true;
    }
    if (!selection) return false;
    const distance = event.shiftKey ? 5 : 1;
    switch (key) {
      case "backspace":
      case "delete":
        applySelectionEdit({ type: "erase-yarn" });
        return true;
      case "arrowup":
        moveSelectionInView(-distance, 0);
        return true;
      case "arrowdown":
        moveSelectionInView(distance, 0);
        return true;
      case "arrowleft":
        moveSelectionInView(0, -distance);
        return true;
      case "arrowright":
        moveSelectionInView(0, distance);
        return true;
      default:
        return false;
    }
  });

  function toggleDrawingOrientation() {
    updatePreviewSettings({ drawingUpsideDown: !upsideDown });
  }

  function selectionRotationFits() {
    return canRotateSelection(editDocument, selection);
  }

  function transformSelection(transform: "horizontal" | "vertical" | "rotate") {
    applySelectionEdit({ type: "transform", transform });
  }

  function flipChart(direction: "horizontal" | "vertical") {
    if (selection) {
      transformSelection(direction);
      return;
    }
    commitDrawing((current) =>
      updateStudioDrawable(current, editPart, (section) => ({
        ...section,
        cells: flipGrid(section.cells, direction),
        ...(direction === "horizontal" && section.stitchActions
          ? mirrorStitchLayers(
              section.stitchActions,
              copyStitchCellColors(section),
            )
          : {
              stitchCellColors: flipGrid(
                copyStitchCellColors(section),
                direction,
              ),
              stitchActions: section.stitchActions
                ? flipGrid(section.stitchActions, direction)
                : undefined,
            }),
      })),
    );
    setSelection(null);
  }

  function rotateChartClockwise() {
    if (selection) {
      transformSelection("rotate");
      return;
    }
    if (
      isSock ||
      isHat ||
      hasCables ||
      document.width > MAX_CHART_ROWS ||
      document.height > MAX_CHART_STITCHES
    )
      return;
    commitDrawing((current) => ({
      ...current,
      width: current.height,
      height: current.width,
      guides: {
        ...current.guides,
        repeatWidth: Math.min(current.height, current.guides.repeatHeight),
        repeatHeight: Math.min(current.width, current.guides.repeatWidth),
      },
      cells: rotateGridClockwise(current.cells),
      stitchCellColors: rotateGridClockwise(copyStitchCellColors(current)),
      stitchActions: current.stitchActions
        ? rotateGridClockwise(current.stitchActions)
        : undefined,
    }));
    clampActiveKnitProgress(document.height, document.width);
    setSelection(null);
  }

  function refreshPreview() {
    setPreviewDocuments((current) => ({
      ...current,
      // Give the renderer a fresh reference so the button can also retry a failure.
      [activeTabId]: { ...document },
    }));
    updatePreviewSettings({
      renderedRepeatX: preview.repeatX,
      renderedRepeatY: preview.repeatY,
      renderedRepeatStyle: preview.repeatStyle,
    });
  }

  const draftWidth = clamp(
    Math.round(Number(dimensionDraft.width) || 0),
    1,
    MAX_CHART_STITCHES,
  );
  const draftHeight = clamp(
    Math.round(Number(dimensionDraft.height) || 0),
    1,
    MAX_CHART_ROWS,
  );
  const dimensionsChanged =
    draftWidth !== document.width || draftHeight !== document.height;
  const dimensionsValid =
    Number(dimensionDraft.width) >= 1 &&
    Number(dimensionDraft.width) <= MAX_CHART_STITCHES &&
    Number(dimensionDraft.height) >= 1 &&
    Number(dimensionDraft.height) <= MAX_CHART_ROWS;

  function applyResize(mode: "canvas" | "scale") {
    if (isSock || !dimensionsValid || !dimensionsChanged) return;
    if (mode === "scale" && document.stitchActions) return;
    commitDrawing((current) => ({
      ...current,
      width: draftWidth,
      height: draftHeight,
      stitchCellColors:
        mode === "scale"
          ? scaleCells(copyStitchCellColors(current), draftWidth, draftHeight)
          : resizeCellsCentered<string | null>(
              copyStitchCellColors(current),
              draftWidth,
              draftHeight,
              null,
            ),
      cells:
        mode === "scale"
          ? scaleCells(current.cells, draftWidth, draftHeight)
          : resizeCellsCentered(
              current.cells,
              draftWidth,
              draftHeight,
              current.palette[0].id,
            ),
      stitchActions:
        mode === "scale"
          ? scaleStitchActions(current.stitchActions, draftWidth, draftHeight)
          : resizeStitchActionsCentered(
              current.stitchActions,
              current.width,
              current.height,
              draftWidth,
              draftHeight,
            ),
      guides: {
        ...current.guides,
        repeatWidth: Math.min(current.guides.repeatWidth, draftWidth),
        repeatHeight: Math.min(current.guides.repeatHeight, draftHeight),
      },
    }));
    clampActiveKnitProgress(draftWidth, draftHeight);
    setSelection(null);
    setResizeDialogOpen(false);
  }

  function changePaletteColor(id: string, hex: string) {
    if (document.palette.find((color) => color.id === id)?.hex === hex) return;
    commitDrawing((current) => ({
      ...current,
      palette: current.palette.map((color) =>
        color.id === id ? { ...color, hex } : color,
      ),
    }));
  }

  function renameColor(id: string, name: string | undefined) {
    commit((current) => ({
      ...current,
      palette: current.palette.map((color) =>
        color.id === id ? { ...color, name } : color,
      ),
    }));
  }

  function addColor() {
    if (document.palette.length >= MAX_PALETTE_COLOURS) return;
    const id = `color-${Date.now()}`;
    const hex = nextPaletteColour(document.palette.map((color) => color.hex));
    commit((current) => ({
      ...current,
      palette: [...current.palette, { id, hex }],
    }));
    setSelectedColor(id);
    setStructureAction(null);
    setStitchPickerOpen(false);
  }

  function selectStitchAction(action: StitchAction) {
    setStructureAction(action);
    if (tool !== "fill" || stitchChartSpan(action) > 1) setTool("pencil");
  }

  function addStitchToPalette(action: StitchPaletteAction) {
    commit((current) => ({
      ...current,
      stitchPalette: current.stitchPalette?.includes(action)
        ? current.stitchPalette
        : [
            ...(current.stitchPalette ??
              stitchPaletteFromActions(current.stitchActions)),
            action,
          ],
    }));
    selectStitchAction(action);
    setStitchPickerOpen(false);
  }

  function removeStitchFromPalette(action: StitchPaletteAction) {
    commit((current) => ({
      ...current,
      stitchPalette: (
        current.stitchPalette ?? stitchPaletteFromActions(current.stitchActions)
      ).filter((item) => item !== action),
    }));
    if (structureAction === action) setStructureAction(null);
  }

  function changeStitchColor(action: StitchPaletteAction, hex: string) {
    commitDrawing((current) => recolourStitchType(current, action, hex));
    selectStitchAction(action);
  }

  function resetStitchColor(action: StitchPaletteAction) {
    commitDrawing((current) => recolourStitchType(current, action, null));
    selectStitchAction(action);
  }

  function removeColor(id: string) {
    if (document.palette.length <= 2 || id === document.palette[0].id) return;
    const backgroundId = document.palette[0].id;
    if (document.cells.some((row) => row.includes(id))) recordDrawingEdit();
    commit((current) => ({
      ...current,
      palette: current.palette.filter((color) => color.id !== id),
      ...(current.garment?.crownColours
        ? {
            garment: {
              ...current.garment,
              crownColours: current.garment.crownColours.map((row) =>
                row.map((cell) => (cell === id ? backgroundId : cell)),
              ),
            },
          }
        : {}),
      cells: current.cells.map((row) =>
        row.map((cell) => (cell === id ? backgroundId : cell)),
      ),
    }));
    if (selectedColor === id) setSelectedColor(backgroundId);
  }

  function clearChart() {
    commitDrawing((current) =>
      updateStudioDrawable(current, editPart, (section) => ({
        ...section,
        cells: section.cells.map((row) => row.map(() => section.palette[0].id)),
      })),
    );
  }

  function importImage(palette: ChartDocument["palette"], cells: string[][]) {
    const width = cells[0]?.length ?? document.width;
    const height = cells.length;
    const imported = (current: ChartDocument): ChartDocument => ({
      ...current,
      width,
      height,
      palette,
      cells,
      stitchActions: undefined,
      stitchCellColors: undefined,
      stitchPalette: [],
      stitchColors: {},
      guides: {
        ...current.guides,
        repeatWidth: Math.min(current.guides.repeatWidth, width),
        repeatHeight: Math.min(current.guides.repeatHeight, height),
      },
    });
    if (isSock || document.garment?.kind === "hat") {
      if (
        !addDocumentTab(imported({ ...defaultDocument, name: "Image chart" }))
      )
        throw new Error("Close a chart tab before importing another chart.");
      return;
    }
    commitDrawing(imported);
    clampActiveKnitProgress(width, height);
    resetChartEditor(palette);
  }

  function importPatternChart(
    palette: ChartDocument["palette"],
    cells: string[][],
    stitchActions: StitchAction[][],
    construction: ChartDocument["instructions"]["construction"],
    name?: string,
  ) {
    const width = cells[0]?.length ?? document.width;
    const height = cells.length;
    const imported = (current: ChartDocument): ChartDocument => ({
      ...current,
      name: name?.trim() || current.name,
      width,
      height,
      palette,
      cells,
      stitchActions,
      stitchCellColors: undefined,
      stitchPalette: stitchPaletteFromActions(stitchActions),
      stitchColors: {},
      instructions: {
        ...current.instructions,
        technique: "stranded",
        construction,
        patternUse: "repeat",
        trimBackground: false,
      },
      guides: { ...current.guides, repeatWidth: width, repeatHeight: height },
    });
    if (isSock || document.garment?.kind === "hat") {
      if (!addDocumentTab(imported(defaultDocument)))
        throw new Error("Close a chart tab before importing another chart.");
      return;
    }
    commitDrawing(imported);
    clampActiveKnitProgress(width, height);
    resetChartEditor(palette);
  }

  function openProject(nextDocument: ChartDocument) {
    if (nextDocument.yoke || document.yoke) {
      if (!addDocumentTab(cloneDocument(nextDocument)))
        throw new Error("Close a chart tab before opening another project.");
      return;
    }
    commit(() => cloneDocument(nextDocument));
    prepareTabView(nextDocument);
    clampActiveKnitProgress(nextDocument.width, nextDocument.height);
  }

  function prepareTabView(nextDocument: ChartDocument) {
    resetChartEditor(nextDocument.palette);
    setActiveSockPart("leg");
    setResizeDialogOpen(false);
  }

  function switchTab(id: string) {
    if (id === activeTabId) return;
    const nextTab = tabs.find((tab) => tab.id === id);
    if (!nextTab) return;
    setActiveTabId(id);
    prepareTabView(nextTab.document);
  }

  function addDocumentTab(nextDocument: ChartDocument) {
    if (tabs.length >= MAX_CHART_TABS) return false;
    const id = `chart-${crypto.randomUUID()}`;
    setTabs((current) => [
      ...current,
      {
        id,
        document: nextDocument,
        knitProgress: { ...defaultKnitProgress },
        preview: createPreviewSettings(),
      },
    ]);
    setPreviewDocuments((current) => ({
      ...current,
      [id]: nextDocument,
    }));
    setHistories((current) => ({ ...current, [id]: { past: [], future: [] } }));
    setActiveTabId(id);
    prepareTabView(nextDocument);
    return true;
  }
  function addTab() {
    addDocumentTab(cloneDocument(defaultDocument));
  }

  function duplicateTab() {
    if (tabs.length >= MAX_CHART_TABS) return;
    const id = `chart-${crypto.randomUUID()}`;
    const nextDocument = {
      ...document,
      name: `${document.name || "Untitled chart"} copy`,
    };
    setTabs((current) => [
      ...current,
      {
        id,
        document: nextDocument,
        knitProgress: { ...defaultKnitProgress },
        preview: { ...preview },
      },
    ]);
    setPreviewDocuments((current) => ({
      ...current,
      [id]: current[activeTabId] ?? document,
    }));
    setHistories((current) => ({ ...current, [id]: { past: [], future: [] } }));
    setActiveTabId(id);
    prepareTabView(nextDocument);
  }

  function openTutorialExample(exampleId: TutorialExample["id"]) {
    if (tabs.length >= MAX_CHART_TABS) return;
    const example = tutorialExampleDocument(exampleId);
    if (!example) return;
    const id = `chart-${crypto.randomUUID()}`;
    const nextPreview = createPreviewSettings({
      repeatX: example.previewRepeats.x,
      repeatY: example.previewRepeats.y,
      renderedRepeatX: example.previewRepeats.x,
      renderedRepeatY: example.previewRepeats.y,
    });
    setTabs((current) => [
      ...current,
      {
        id,
        document: example.document,
        knitProgress: { ...defaultKnitProgress },
        preview: nextPreview,
      },
    ]);
    setPreviewDocuments((current) => ({
      ...current,
      [id]: example.document,
    }));
    setHistories((current) => ({ ...current, [id]: { past: [], future: [] } }));
    setActiveTabId(id);
    prepareTabView(example.document);
  }

  async function saveActiveChartToCloud() {
    if (!viewer) return;
    setCloudSaveState("saving");
    setCloudSaveMessage("Saving to My Charts…");
    try {
      const response = await fetch("/api/charts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: stringifyKnitplot({
          document,
          knitProgress: activeTab.knitProgress,
          preview: activeTab.preview,
        }),
      });
      const result = await responseJson<{ id: string; version: number }>(
        response,
      );
      if (!result.id) throw new Error("Cloud save failed.");
      const cloudVersion = cloudVersionToken(result);
      setTabs((current) =>
        current.map((tab) =>
          tab.id === activeTabId
            ? {
                ...tab,
                cloudId: result.id,
                cloudVersion,
                cloudSnapshot: tabSnapshot(activeTab),
              }
            : tab,
        ),
      );
      setCloudSaveState("saved");
      setCloudSaveMessage("Saved to My Charts");
    } catch (error) {
      setCloudSaveState("error");
      setCloudSaveMessage(
        error instanceof Error ? error.message : "Cloud save failed.",
      );
    }
  }

  function updateKnitProgress(progress: KnitProgress) {
    setTabs((current) =>
      current.map((tab) =>
        tab.id === activeTabId ? { ...tab, knitProgress: progress } : tab,
      ),
    );
  }

  function updateInstructionSettings(
    instructions: ChartDocument["instructions"],
  ) {
    const readingDirectionChanged =
      instructions.technique !== document.instructions.technique ||
      instructions.construction !== document.instructions.construction;
    setDocument((current) => ({ ...current, instructions }));
    if (readingDirectionChanged) {
      setTabs((current) =>
        current.map((tab) =>
          tab.id === activeTabId
            ? { ...tab, knitProgress: { ...tab.knitProgress, stitch: 0 } }
            : tab,
        ),
      );
    }
  }

  function closeTab(id: string) {
    setClosingTabId(id);
  }

  async function confirmCloseTab() {
    if (!closingTabId || closingBusy) return;
    const id = closingTabId;
    const closing = tabs.find((tab) => tab.id === id);
    if (closing?.cloudId && viewer) {
      setClosingBusy(true);
      const saved = await cloudStatus.flushChart(closing.cloudId);
      setClosingBusy(false);
      if (!saved) {
        switchTab(id);
        setClosingTabId(null);
        return;
      }
      cloudStatus.forgetSaved(closing.cloudId);
    }
    const closingIndex = tabs.findIndex((tab) => tab.id === id);
    const remainingTabs = tabs.filter((tab) => tab.id !== id);
    if (closingIndex < 0 || !remainingTabs.length) {
      setClosingTabId(null);
      return;
    }
    setTabs((current) => current.filter((tab) => tab.id !== id));
    setYokeStitchDrafts((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    setHistories((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    setPreviewDocuments((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    if (id === activeTabId) {
      const nextTab =
        remainingTabs[Math.min(closingIndex, remainingTabs.length - 1)];
      setActiveTabId(nextTab.id);
      prepareTabView(nextTab.document);
    }
    setClosingTabId(null);
  }

  const previewMatchesChart = useMemo(
    () => samePreviewFabric(document, previewDocument),
    [document, previewDocument],
  );
  const previewOutdated =
    !previewMatchesChart ||
    (!document.yoke &&
      (preview.repeatX !== preview.renderedRepeatX ||
        preview.repeatY !== preview.renderedRepeatY ||
        preview.repeatStyle !== preview.renderedRepeatStyle));
  const knitProgress =
    tabs.find((tab) => tab.id === activeTabId)?.knitProgress ??
    defaultKnitProgress;

  if (!loaded) {
    return (
      <main
        className="app-shell chart-maker-loading"
        aria-busy="true"
        aria-label="Loading your KnitPlot workspace"
      >
        <span className="brand-mark" aria-hidden="true" />
        <p>Opening your charts…</p>
      </main>
    );
  }

  return (
    <main className="app-shell">
      {restoreError || localWorkspace.error ? (
        <p role="alert">{restoreError || localWorkspace.error}</p>
      ) : null}
      {activeTab.cloudId && cloudStatus.state === "error" ? (
        <p role="alert">
          {cloudStatus.message}{" "}
          <button disabled={recovery.busy} onClick={cloudStatus.retry}>
            Retry save
          </button>{" "}
          {cloudStatus.conflict ? (
            <>
              <button
                disabled={recovery.busy}
                onClick={() =>
                  void recovery.load(activeTabId, activeTab.cloudId!)
                }
              >
                {recovery.busy
                  ? "Loading cloud version…"
                  : "Load cloud version"}
              </button>{" "}
            </>
          ) : null}
          <button
            disabled={recovery.busy}
            onClick={() => {
              cloudStatus.forgetFailed(activeTab.cloudId!);
              setTabs((current) =>
                current.map((tab) =>
                  tab.id === activeTabId
                    ? {
                        ...tab,
                        cloudId: undefined,
                        cloudVersion: undefined,
                        cloudSnapshot: undefined,
                      }
                    : tab,
                ),
              );
            }}
          >
            Keep as a separate chart
          </button>
        </p>
      ) : null}
      {recovery.error ? <p role="alert">{recovery.error}</p> : null}
      <header className="topbar">
        <div className="project-bar">
          <div className="brand-lockup" aria-label="KnitPlot">
            <span className="brand-mark" aria-hidden="true" />
            <span>KnitPlot</span>
          </div>
          <span className="brand-divider" aria-hidden="true" />
          <div className="project-identity">
            <label htmlFor="project-name">Working file</label>
            {document.chartClubSource && (
              <Link
                className="text-button"
                href={`/chart-club/creators/${document.chartClubSource.handle}`}
                onNavigate={confirmLeavingEditor}
              >
                From @{document.chartClubSource.handle}
              </Link>
            )}
            <input
              id="project-name"
              className="project-name"
              value={document.name}
              aria-label="Chart name"
              onChange={(event) =>
                setDocument((current) => ({
                  ...current,
                  name: event.target.value,
                }))
              }
            />
          </div>
        </div>
        <div className="topbar-actions">
          <div className="workflow-actions" data-tour="workflow-actions">
            {process.env.NODE_ENV === "development" && localTestChart ? (
              <button
                className="secondary-button"
                disabled={
                  !storageReady ||
                  (tabs.length >= MAX_CHART_TABS &&
                    !tabs.some(
                      (tab) => tab.document.name === localTestChart.name,
                    ))
                }
                title="Opens as a separate tab. Close an unused chart tab if the workspace is full."
                onClick={() => {
                  const existing = tabs.find(
                    (tab) => tab.document.name === localTestChart.name,
                  );
                  if (existing) switchTab(existing.id);
                  else openProject(localTestChart);
                }}
              >
                Open Idun test chart
              </button>
            ) : null}
            <button
              className="primary-button knit-mode-button"
              onClick={() => setKnitModeOpen(true)}
            >
              Knit mode
            </button>
            {!document.yoke ? (
              <ImageImporter document={document} onImport={importImage} />
            ) : null}
            {garment ? (
              <GarmentInstructions chart={document} key={activeTabId} />
            ) : (
              <InstructionsView
                document={document}
                onSettingsChange={updateInstructionSettings}
              />
            )}
          </div>
          <div className="utility-actions">
            <ExportTools
              onDownloadConfirmed={onDownloadConfirmed}
              tabId={activeTabId}
              document={document}
              imageDocument={fullHatGrid?.document}
              previewCanvasRef={previewCanvasRef}
              onOpenProject={openProject}
              accountsEnabled={accountsEnabled}
              signedIn={Boolean(viewer)}
              cloudId={activeTab.cloudId}
              cloudSaveState={
                activeTab.cloudId ? cloudStatus.state : cloudSaveState
              }
              cloudSaveMessage={
                activeTab.cloudId ? cloudStatus.message : cloudSaveMessage
              }
              onSaveToCloud={saveActiveChartToCloud}
              onImportPattern={() => setPatternImporterOpen(true)}
              onNewBlank={addTab}
              onNewYoke={() => setNewYokeOpen(true)}
              tourOpen={tourFileOpen}
              tabsFull={tabs.length >= MAX_CHART_TABS}
              onNavigateAway={confirmLeavingEditor}
            />
            <OnboardingTour
              onTourFileOpen={setTourFileOpen}
              tabsFull={tabs.length >= MAX_CHART_TABS}
              onOpenExample={openTutorialExample}
              onShowShortcuts={() => setShortcutsOpen(true)}
            />
            {accountsEnabled ? (
              <div className="account-actions">
                {viewer ? (
                  <>
                    <Link
                      className="account-chip"
                      href="/account"
                      onNavigate={confirmLeavingEditor}
                      title={viewer.email ?? "Account"}
                    >
                      <AccountAvatar avatar={viewer.avatar} />
                    </Link>
                  </>
                ) : (
                  <Link
                    className="header-link sign-in-link"
                    href="/sign-in"
                    onNavigate={confirmLeavingEditor}
                  >
                    Sign in
                  </Link>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <div className="chart-tabs-bar" data-tour="chart-tabs">
        <ChartTabSwitcher
          tabs={tabs}
          active={activeTabId}
          onSwitch={switchTab}
        />
        <div
          className="chart-tabs"
          ref={tabListRef}
          role="tablist"
          aria-label="Open charts"
          onKeyDown={(event) => {
            if (
              !(event.target instanceof HTMLButtonElement) ||
              event.target.getAttribute("role") !== "tab"
            )
              return;
            const buttons = Array.from(
              event.currentTarget.querySelectorAll<HTMLButtonElement>(
                '[role="tab"]',
              ),
            );
            const current = buttons.indexOf(event.target);
            const count = buttons.length;
            const next =
              {
                Home: 0,
                End: count - 1,
                ArrowLeft: (current - 1 + count) % count,
                ArrowRight: (current + 1) % count,
              }[event.key] ?? -1;
            if (next < 0) return;
            event.preventDefault();
            event.stopPropagation();
            switchTab(tabs[next].id);
            buttons[next]?.focus({ preventScroll: true });
          }}
        >
          {tabs.map((tab) => (
            <div
              className={`chart-tab ${tab.id === activeTabId ? "active" : ""}`}
              key={tab.id}
            >
              <button
                className="chart-tab-select"
                role="tab"
                aria-selected={tab.id === activeTabId}
                tabIndex={tab.id === activeTabId ? 0 : -1}
                title={tab.document.name.trim() || "Untitled chart"}
                onClick={() => switchTab(tab.id)}
              >
                {tab.document.name.trim() || "Untitled chart"}
              </button>
              <button
                type="button"
                className="chart-tab-close"
                aria-label={`Close ${tab.document.name.trim() || "Untitled chart"}`}
                tabIndex={tab.id === activeTabId ? 0 : -1}
                onClick={() => closeTab(tab.id)}
                disabled={tabs.length === 1}
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <div className="chart-tab-actions">
          <button
            className="new-chart-tab"
            onClick={duplicateTab}
            disabled={tabs.length >= MAX_CHART_TABS}
            title={
              tabs.length >= MAX_CHART_TABS
                ? "Close a chart before duplicating"
                : "Duplicate active chart"
            }
          >
            Duplicate
          </button>
          <div
            className="file-menu"
            ref={newChartMenuRef}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget))
                setNewChartOpen(false);
            }}
            onKeyDown={(event) => {
              if (!newChartOpen || event.key !== "Escape") return;
              event.preventDefault();
              event.stopPropagation();
              setNewChartOpen(false);
              newChartButtonRef.current?.focus();
            }}
          >
            <button
              ref={newChartButtonRef}
              type="button"
              className="new-chart-tab new-chart-trigger"
              data-tour="new-chart"
              aria-label="+ New chart"
              aria-expanded={newChartOpen}
              aria-controls={newChartOpen ? "new-chart-options" : undefined}
              onClick={() => setNewChartOpen((open) => !open)}
              disabled={tabs.length >= MAX_CHART_TABS}
              title={
                tabs.length >= MAX_CHART_TABS
                  ? "Close a chart to make room for another"
                  : "Open a new chart"
              }
            >
              <span aria-hidden="true">+</span>{" "}
              <span className="new-chart-label">New chart</span>
            </button>
            {newChartOpen ? (
              <div
                id="new-chart-options"
                className="file-menu-popover new-chart-dropdown"
                role="group"
                aria-label="New chart options"
              >
                <button
                  type="button"
                  onClick={() => {
                    setNewChartOpen(false);
                    newChartButtonRef.current?.focus();
                    addTab();
                  }}
                >
                  Blank chart
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewChartOpen(false);
                    setNewYokeOpen(true);
                  }}
                >
                  Circular yoke
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewChartOpen(false);
                    setNewGarment("sock");
                  }}
                >
                  Sock studio
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewChartOpen(false);
                    setNewGarment("hat");
                  }}
                >
                  Hat studio
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="workspace">
        {document.yoke ? (
          <>
            <YokeEditor
              key={activeTabId}
              tabId={activeTabId}
              clipboard={selectionClipboard}
              onClipboardChange={setSelectionClipboard}
              keyboardEnabled={loaded && !knitModeOpen}
              stitchDraft={yokeStitchDrafts[activeTabId] ?? emptyStitchDraft}
              onStitchDraftChange={(next) =>
                setYokeStitchDrafts((old) => ({ ...old, [activeTabId]: next }))
              }
              document={document}
              onChange={setDocument}
              onDrawingEdit={recordDrawingEdit}
              onCreate={addDocumentTab}
              onStrokeStart={rememberCurrent}
              undo={undo}
              redo={redo}
              canUndo={past.length > 0}
              canRedo={future.length > 0}
              tabsFull={tabs.length >= MAX_CHART_TABS}
              view={preview.yokeView ?? "chart"}
              onViewChange={(yokeView) => updatePreviewSettings({ yokeView })}
              upsideDown={upsideDown}
              onFlipView={toggleDrawingOrientation}
              sidebarExtra={floatWarningsPanel()}
            >
              <YokeKnittedPreview
                document={previewDocument}
                canvasRef={previewCanvasRef}
                stale={previewOutdated}
                onRefresh={refreshPreview}
                shareName={document.name}
              />
            </YokeEditor>
          </>
        ) : (
          <>
            <aside className="sidebar panel">
              <ColourPalettePanel
                document={document}
                selectedColor={selectedColor}
                structureAction={structureAction}
                setSelectedColor={setSelectedColor}
                setStructureAction={setStructureAction}
                setStitchPickerOpen={setStitchPickerOpen}
                addColor={addColor}
                changePaletteColor={changePaletteColor}
                renameColor={renameColor}
                removeColor={removeColor}
              />
              {(isSock || isHat) && (
                <SockEditorSettings
                  document={document}
                  onPlan={() => setEditingSockTab(activeTabId)}
                  onYarn={changeGarmentSetting}
                />
              )}
              {isSock && floatWarningsPanel()}
              {!isHat && (
                <StitchPalettePanel
                  document={document}
                  structureAction={structureAction}
                  stitchPickerOpen={stitchPickerOpen}
                  stitchPalette={stitchPalette}
                  setStructureAction={setStructureAction}
                  setStitchPickerOpen={setStitchPickerOpen}
                  addStitchToPalette={addStitchToPalette}
                  selectStitchAction={selectStitchAction}
                  changeStitchColor={changeStitchColor}
                  removeStitchFromPalette={removeStitchFromPalette}
                  resetStitchColor={resetStitchColor}
                />
              )}
              <ChartMeasurementsPanel
                hideSizing={isSock || isHat}
                document={document}
                setDocument={setDocument}
                dimensionDraft={dimensionDraft}
                setDimensionDraft={setDimensionDraft}
                gaugeDraft={gaugeDraft}
                setGaugeDraft={setGaugeDraft}
                applyGaugeDraft={applyGaugeDraft}
                changeGaugeUnit={(gaugeUnit) => {
                  if (gaugeUnit !== document.gaugeUnit)
                    commit((current) => ({ ...current, gaugeUnit }));
                }}
                setResizeDialogOpen={setResizeDialogOpen}
                dimensionsValid={dimensionsValid}
                dimensionsChanged={dimensionsChanged}
              />
            </aside>

            <StudioChartStack
              className={
                compactSock
                  ? "chart-stack sock-chart-stack"
                  : splitSock && document.width <= 24
                    ? `chart-stack sock-chart-stack-split${document.width <= 12 ? " sock-chart-stack-tiny" : ""}`
                    : `chart-stack${compactDrawing ? " chart-stack--side-preview" : ""}`
              }
            >
              <section className="editor panel">
                <div className="chart-editor-controls">
                  <div className="panel-heading editor-heading">
                    <h1 className="visually-hidden">Chart editor</h1>
                    <div className="editor-actions">
                      <div
                        className="tool-group"
                        data-tour="drawing-tools"
                        aria-label="Drawing tools"
                      >
                        <button
                          className={tool === "pencil" ? "active" : ""}
                          onClick={() => chooseDrawingTool("pencil")}
                        >
                          Draw
                        </button>
                        <button
                          className={tool === "fill" ? "active" : ""}
                          onClick={() => chooseDrawingTool("fill")}
                        >
                          Fill
                        </button>
                        {(isSock || isHat) && (
                          <button
                            type="button"
                            className={tool === "row-fill" ? "active" : ""}
                            aria-label="Fill row section"
                            aria-pressed={tool === "row-fill"}
                            aria-keyshortcuts="R"
                            title="Fill the connected section of this row (R)"
                            onClick={() => chooseDrawingTool("row-fill")}
                          >
                            Row fill
                          </button>
                        )}
                        <button
                          className={
                            tool === "eraser" && !structureAction
                              ? "active"
                              : ""
                          }
                          onClick={() => chooseDrawingTool("eraser")}
                        >
                          Erase
                        </button>
                        <div
                          className="file-menu"
                          ref={selectionMenuRef}
                          onBlur={(event) => {
                            if (
                              !event.currentTarget.contains(event.relatedTarget)
                            )
                              setSelectionMenuOpen(false);
                          }}
                          onKeyDown={(event) => {
                            if (!selectionMenuOpen || event.key !== "Escape")
                              return;
                            event.preventDefault();
                            event.stopPropagation();
                            setSelectionMenuOpen(false);
                            selectionMenuButtonRef.current?.focus();
                          }}
                        >
                          <button
                            type="button"
                            ref={selectionMenuButtonRef}
                            className={tool === "select" ? "active" : ""}
                            aria-expanded={selectionMenuOpen}
                            aria-controls={
                              selectionMenuOpen
                                ? "selection-mode-options"
                                : undefined
                            }
                            onClick={() => {
                              chooseDrawingTool("select");
                              setSelectionMenuOpen((open) => !open);
                            }}
                          >
                            Select
                          </button>
                          {selectionMenuOpen ? (
                            <div
                              id="selection-mode-options"
                              className="file-menu-popover new-chart-dropdown selection-mode-options"
                              role="group"
                              aria-label="Selection mode"
                            >
                              {(["area", "element"] as const).map((mode) => (
                                <button
                                  key={mode}
                                  type="button"
                                  aria-pressed={selectionMode === mode}
                                  onClick={() => {
                                    if (selectionMode !== mode)
                                      setSelection(null);
                                    setSelectionMode(mode);
                                    setPasteError("");
                                    setSelectionMenuOpen(false);
                                    selectionMenuButtonRef.current?.focus();
                                  }}
                                >
                                  {mode === "area" ? "Area" : "Element"}
                                  {selectionMode === mode ? (
                                    <span aria-hidden="true">✓</span>
                                  ) : null}
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </div>
                        {hatGrid && (
                          <button
                            type="button"
                            className={
                              moveDecrease?.tab === activeTabId ? "active" : ""
                            }
                            aria-pressed={moveDecrease?.tab === activeTabId}
                            onClick={() => {
                              placement.cancel();
                              setMoveDecrease(
                                moveDecrease?.tab === activeTabId
                                  ? null
                                  : { tab: activeTabId },
                              );
                              setSelection(null);
                              setPasteError("");
                            }}
                          >
                            Move decrease
                          </button>
                        )}
                        <button
                          onClick={clearChart}
                          title={
                            splitSock ? `Clear ${editPart} chart` : undefined
                          }
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                    {(selection || selectionClipboard) && (
                      <div
                        className="selection-toolbar"
                        role="group"
                        aria-label="Selection actions"
                      >
                        <span
                          className="selection-toolbar-label"
                          aria-hidden="true"
                        >
                          Selection
                        </span>
                        {selection && !structureAction ? (
                          <button
                            className="selection-fill-button"
                            onClick={fillSelection}
                          >
                            Fill selection
                          </button>
                        ) : null}
                        {selection &&
                        structureAction &&
                        stitchChartSpan(structureAction) === 1 ? (
                          <button
                            className="selection-fill-button"
                            onClick={applyStructureToSelection}
                          >
                            Apply{" "}
                            {
                              stitchActionOptions.find(
                                (option) => option.value === structureAction,
                              )?.shortLabel
                            }
                          </button>
                        ) : null}
                        {selection ? (
                          <button onClick={copySelection}>Copy</button>
                        ) : null}
                        {selection ? (
                          <button onClick={cutSelection}>Cut</button>
                        ) : null}
                        {selection && (
                          <button
                            type="button"
                            aria-haspopup="dialog"
                            onClick={() => setSelectionResizeOpen(true)}
                          >
                            Resize selection
                          </button>
                        )}
                        {selectionClipboard ? (
                          <button
                            onClick={pasteSelection}
                            title="Paste stitch-for-stitch at the top left of the selection or chart"
                          >
                            Paste
                          </button>
                        ) : null}
                        {selection ? (
                          <span
                            className="selection-move-controls"
                            aria-label="Move selection"
                          >
                            <button
                              aria-label="Move selection left"
                              data-selection-nudge
                              onClick={() => moveSelectionInView(0, -1)}
                            >
                              ←
                            </button>
                            <button
                              aria-label="Move selection up"
                              data-selection-nudge
                              onClick={() => moveSelectionInView(-1, 0)}
                            >
                              ↑
                            </button>
                            <button
                              aria-label="Move selection down"
                              data-selection-nudge
                              onClick={() => moveSelectionInView(1, 0)}
                            >
                              ↓
                            </button>
                            <button
                              aria-label="Move selection right"
                              data-selection-nudge
                              onClick={() => moveSelectionInView(0, 1)}
                            >
                              →
                            </button>
                          </span>
                        ) : null}
                        {selection ? (
                          <button onClick={() => setSelection(null)}>
                            Deselect
                          </button>
                        ) : null}
                      </div>
                    )}
                  </div>
                  {pasteError ? (
                    <p className="selection-paste-error" role="alert">
                      {pasteError}
                    </p>
                  ) : null}
                  {pickingYarn ? (
                    <p className="chart-hint" role="status">
                      Click a stitch to pick its yarn colour. Esc cancels.
                    </p>
                  ) : null}
                  {isHat && garment && (
                    <>
                      {hatRepeatCount > 1 && (
                        <div className="chart-editor-view-controls">
                          <div
                            className="yoke-view-tabs"
                            role="group"
                            aria-label="Hat drawing view"
                          >
                            <div className="tool-group">
                              {(
                                [
                                  ["repeat", "One repeat"],
                                  ["whole", "Whole hat"],
                                ] as const
                              ).map(([view, label]) => (
                                <button
                                  key={view}
                                  type="button"
                                  className={
                                    hatChartView === view ? "active" : ""
                                  }
                                  aria-pressed={hatChartView === view}
                                  aria-label={label}
                                  onClick={() =>
                                    changeHatEditorView({ hatChartView: view })
                                  }
                                >
                                  {view === "repeat" ? "Repeat" : label}
                                </button>
                              ))}
                            </div>
                          </div>
                          {hatChartView === "repeat" && (
                            <div className="yoke-editing-scope">
                              <label>
                                Repeat
                                <select
                                  aria-label="Viewing repeat"
                                  value={hatRepeat}
                                  onChange={(event) =>
                                    changeHatEditorView({
                                      hatViewingRepeat: Number(
                                        event.target.value,
                                      ),
                                    })
                                  }
                                >
                                  {Array.from(
                                    { length: hatRepeatCount },
                                    (_, i) => (
                                      <option key={i} value={i}>
                                        {i + 1} of {hatRepeatCount}
                                      </option>
                                    ),
                                  )}
                                </select>
                              </label>
                              <label>
                                Crown
                                <select
                                  aria-label="Edit crown"
                                  value={preview.hatEditScope ?? "one"}
                                  title="Body edits always repeat around the hat. Crown edits apply only where the corresponding stitch exists."
                                  onChange={(event) =>
                                    changeHatEditorView({
                                      hatEditScope:
                                        event.target.value === "all"
                                          ? "all"
                                          : "one",
                                    })
                                  }
                                >
                                  <option value="one">This repeat</option>
                                  <option value="all">All repeats</option>
                                </select>
                              </label>
                            </div>
                          )}
                        </div>
                      )}
                      <div className="garment-chart-note">
                        <span className="hat-chart-summary">
                          {garment.stitches} stitches around · brim to crown
                        </span>
                        {hatRepeatCount > 1 && (
                          <span className="hat-chart-summary">
                            Body edits repeat around the hat.
                          </span>
                        )}
                        {moveDecrease?.tab === activeTabId && (
                          <span role="status">
                            {moveDecrease.from === undefined
                              ? "Choose a crown decrease round."
                              : `Moving crown round ${moveDecrease.from}. Choose a plain crown round.`}
                          </span>
                        )}
                      </div>
                    </>
                  )}
                  {splitSock && (
                    <div className="sock-chart-view-bar">
                      <>
                        <span>Chart view</span>
                        <div
                          className="tool-group"
                          role="group"
                          aria-label="Sock chart view"
                        >
                          {(["leg", "foot", "both"] as const).map(
                            (view, index) => (
                              <button
                                key={view}
                                type="button"
                                className={
                                  sockChartView === view ? "active" : ""
                                }
                                aria-pressed={sockChartView === view}
                                aria-keyshortcuts={String(index + 1)}
                                onClick={() => changeSockChartView(view)}
                              >
                                {view === "leg"
                                  ? "Leg"
                                  : view === "foot"
                                    ? "Foot"
                                    : "Both"}
                              </button>
                            ),
                          )}
                        </div>
                      </>
                    </div>
                  )}
                </div>
                <div className="chart-editor-drawing">
                  <div className="chart-display-bar">
                    <div className="chart-display-tools">
                      <ChartBarActions
                        transformLabel={
                          selection ? "Transform selection" : "Transform chart"
                        }
                        transforms={[
                          {
                            icon: "↔",
                            label: `Mirror ${selection ? "selection" : "chart"} left to right`,
                            onClick: () => flipChart("horizontal"),
                          },
                          {
                            icon: "↕",
                            label: `Flip ${selection ? "selection" : "chart"} upside down`,
                            onClick: () => flipChart("vertical"),
                          },
                          {
                            icon: "90°",
                            label: `Rotate ${selection ? "selection" : "chart"} 90 degrees clockwise`,
                            onClick: rotateChartClockwise,
                            disabled: selection
                              ? !selectionRotationFits()
                              : isHat ||
                                isSock ||
                                hasCables ||
                                document.width > MAX_CHART_ROWS ||
                                document.height > MAX_CHART_STITCHES,
                            title:
                              !selection && hasCables
                                ? "Cables can be mirrored, but not rotated onto their sides"
                                : selection && !selectionRotationFits()
                                  ? "This selection cannot be rotated in place"
                                  : !selection && (isSock || isHat)
                                    ? "Change dimensions in the garment plan"
                                    : !selection &&
                                        document.width > MAX_CHART_ROWS
                                      ? `Rotation would exceed ${MAX_CHART_ROWS} rows`
                                      : undefined,
                          },
                        ]}
                        undo={undo}
                        redo={redo}
                        canUndo={past.length > 0}
                        canRedo={future.length > 0}
                      />
                      {isSock && (
                        <DrawingOrientationButton
                          compact
                          upsideDown={upsideDown}
                          shortcut="U"
                          onToggle={toggleDrawingOrientation}
                        />
                      )}
                    </div>
                    <div
                      className="zoom-controls"
                      role="group"
                      aria-label="Chart zoom"
                    >
                      <button
                        type="button"
                        aria-label="Zoom out"
                        title="Zoom out of chart"
                        onClick={() => changeChartZoom(-1)}
                        disabled={chartZoom === 100}
                      >
                        −
                      </button>
                      <button
                        type="button"
                        className="zoom-percent"
                        title="Reset chart zoom"
                        aria-label={`Reset chart zoom (${chartZoom}%)`}
                        disabled={chartZoom === 100}
                        onClick={() => setChartZoom(100)}
                      >
                        {chartZoom}%
                      </button>
                      <button
                        type="button"
                        aria-label="Zoom in"
                        title="Zoom in on chart"
                        onClick={() => changeChartZoom(1)}
                        disabled={chartZoom === 400}
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div
                    className={`chart-paint-stage${splitSock ? ` sock-chart-pair${showBothSockCharts ? "" : " is-single"}` : ""}`}
                  >
                    {(showBothSockCharts
                      ? (["leg", "foot"] as const)
                      : [editPart]
                    ).map((part) => (
                      <div
                        key={part}
                        className={splitSock ? "sock-chart-part" : undefined}
                      >
                        {showBothSockCharts && (
                          <button
                            type="button"
                            className="sock-chart-part-heading text-button"
                            aria-pressed={part === editPart}
                            onClick={() => activateSockPart(part)}
                          >
                            {part === "leg" ? "Leg chart" : "Foot chart"}
                          </button>
                        )}
                        <div
                          className={
                            splitSock ? "sock-chart-part-grid" : undefined
                          }
                          onPointerDownCapture={
                            splitSock ? () => activateSockPart(part) : undefined
                          }
                        >
                          <ChartGrid
                            upsideDown={isSock && upsideDown}
                            hideToolHint={isSock || isHat}
                            garmentChart={Boolean(hatGrid)}
                            sectionBreakRows={
                              hatGrid && garment
                                ? [
                                    hatGrid.crownRows,
                                    hatGrid.crownRows + garment.bodyRows,
                                  ]
                                : undefined
                            }
                            canPaint={
                              hatGrid
                                ? (row, column) =>
                                    Boolean(hatGrid.source[row]?.[column])
                                : undefined
                            }
                            onCellPick={
                              moveDecrease?.tab === activeTabId
                                ? ({ row }) => pickHatDecrease(row)
                                : undefined
                            }
                            document={
                              part === editPart && floating
                                ? floating.document
                                : (hatGrid?.document ??
                                  sockChartPart(document, part))
                            }
                            chartLabel={
                              isHat
                                ? "Hat chart: brim, body and crown"
                                : splitSock
                                  ? part === "leg"
                                    ? "Leg chart"
                                    : "Foot chart"
                                  : undefined
                            }
                            fitHeight={
                              compactSock || splitSock || compactDrawing
                            }
                            fitHeightRows={
                              showBothSockCharts
                                ? Math.max(
                                    garment?.bodyRows ?? 0,
                                    sockPartRows(document),
                                  )
                                : undefined
                            }
                            tool={tool}
                            structureAction={structureAction}
                            selectedColor={selectedColor}
                            zoom={chartZoom}
                            selection={
                              part === editPart
                                ? (floating?.selection ?? selection)
                                : null
                            }
                            selectionMode={selectionMode}
                            onYarnPick={
                              pickingYarn
                                ? (id) => {
                                    setSelectedColor(id);
                                    setStructureAction(null);
                                    setStitchPickerOpen(false);
                                    setPickingYarn(false);
                                  }
                                : undefined
                            }
                            onSelectionMove={moveSelection}
                            onSelectionResize={(size) => {
                              try {
                                applySelectionEdit({ type: "resize", ...size });
                                setPasteError("");
                              } catch (error) {
                                setPasteError(
                                  error instanceof Error
                                    ? error.message
                                    : "Could not resize the selection.",
                                );
                              }
                            }}
                            onSelectionChange={(next) => {
                              setSelection(next);
                              setPasteError("");
                            }}
                            onStrokeStart={rememberCurrent}
                            onPaint={(row, column, fill) =>
                              paint(row, column, fill, part)
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              <details
                className="preview panel"
                data-tour="knitted-preview"
                open
              >
                <summary className="panel-heading collapsible-heading">
                  <div className="preview-heading-copy">
                    <h1>Knitted up</h1>
                    <span>approximate fabric at your gauge</span>
                  </div>
                  <span className="collapse-label">
                    Show / hide <span aria-hidden="true">⌄</span>
                  </span>
                </summary>
                {previewUnsupported ? (
                  <div className="preview-content">
                    <p className="preview-stale-note" role="status">
                      {unsupportedStitchPreviewMessage}
                    </p>
                  </div>
                ) : garment ? (
                  <GarmentKnitPreview
                    key={activeTabId}
                    chart={previewDocument}
                    canvasRef={previewCanvasRef}
                    stale={previewOutdated}
                    onRefresh={refreshPreview}
                  />
                ) : (
                  <div className="preview-content">
                    <div className="repeat-controls preview-toolbar">
                      <div
                        className="preview-repeat-options"
                        role="group"
                        aria-label="Repeats"
                      >
                        <span>Repeats</span>
                        <label className="repeat-style">
                          Style
                          <select
                            value={preview.repeatStyle}
                            onChange={(event) =>
                              updatePreviewSettings({
                                repeatStyle: event.target.value as RepeatStyle,
                              })
                            }
                          >
                            <option value="normal">Normal</option>
                            <option value="mirrored">Mirrored</option>
                          </select>
                        </label>
                        <label>
                          Across
                          <select
                            value={preview.repeatX}
                            onChange={(event) =>
                              updatePreviewSettings({
                                repeatX: Number(event.target.value),
                              })
                            }
                          >
                            <option>1</option>
                            <option>2</option>
                            <option>3</option>
                          </select>
                        </label>
                        <label>
                          Down
                          <select
                            value={preview.repeatY}
                            onChange={(event) =>
                              updatePreviewSettings({
                                repeatY: Number(event.target.value),
                              })
                            }
                          >
                            <option>1</option>
                            <option>2</option>
                            <option>3</option>
                          </select>
                        </label>
                      </div>
                      <div className="preview-toolbar-actions">
                        <button
                          className="primary-button refresh-preview-button"
                          onClick={refreshPreview}
                        >
                          Refresh preview
                        </button>
                        <SharePreview
                          key={activeTabId}
                          canvasRef={previewCanvasRef}
                          name={document.name}
                          view="swatch"
                          stale={previewOutdated}
                        />
                      </div>
                    </div>
                    {previewOutdated ? (
                      <p className="preview-stale-note" role="status">
                        Preview needs a refresh.
                      </p>
                    ) : null}
                    <PreviewZoom key={activeTabId}>
                      <ConnectedKnitPreview
                        document={previewDocument}
                        repeatX={preview.renderedRepeatX}
                        repeatY={preview.renderedRepeatY}
                        repeatStyle={preview.renderedRepeatStyle}
                        canvasRef={previewCanvasRef}
                        showDiagnostics={false}
                      />
                    </PreviewZoom>
                  </div>
                )}
              </details>
            </StudioChartStack>
          </>
        )}
      </div>

      {newYokeOpen ? (
        <YokePlanDialog
          tabsFull={tabs.length >= MAX_CHART_TABS}
          onClose={() => setNewYokeOpen(false)}
          onCommit={(next) => addDocumentTab(next)}
        />
      ) : null}

      {newGarment && (
        <GarmentSetupDialog
          key={newGarment}
          kind={newGarment}
          onClose={() => setNewGarment(undefined)}
          onCreate={addDocumentTab}
        />
      )}
      {(isSock || isHat) && editingSockTab === activeTabId && (
        <GarmentSetupDialog
          key={editingSockTab}
          kind={isHat ? "hat" : "sock"}
          existing={document}
          onClose={() => setEditingSockTab(null)}
          onCreate={addDocumentTab}
          onApply={applySockPlan}
        />
      )}

      {!knitModeOpen ? (
        <footer className="support-footer">
          {feedbackFormId && <FeedbackForm formId={feedbackFormId} />}
          <div className="support-footer-note">
            <p>KnitPlot is free and open source.</p>
            <p>
              <a
                href="https://ko-fi.com/syalr2"
                target="_blank"
                rel="noopener noreferrer"
              >
                buy me a coffee <span aria-hidden="true">☕</span>
              </a>
            </p>
          </div>
        </footer>
      ) : null}

      {selectionResizeOpen && selection && (
        <SelectionResizeDialog
          selection={selection}
          maxWidth={editDocument.width}
          maxHeight={editDocument.height}
          onResize={(width, height) =>
            applySelectionEdit({ type: "resize", width, height })
          }
          onClose={() => setSelectionResizeOpen(false)}
        />
      )}
      {resizeDialogOpen ? (
        <div className="modal-backdrop" role="presentation">
          <section
            className="import-dialog resize-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="resize-dialog-title"
          >
            <div className="import-dialog-heading">
              <div>
                <p className="eyebrow">Resize chart</p>
                <h1 id="resize-dialog-title">How should the design fit?</h1>
              </div>
              <button
                className="close-dialog"
                aria-label="Close resize dialog"
                onClick={() => setResizeDialogOpen(false)}
              >
                ×
              </button>
            </div>
            <p className="import-note">
              Change from {document.width} × {document.height} to {draftWidth} ×{" "}
              {draftHeight}.
            </p>
            <div className="resize-options">
              <button
                className="resize-choice recommended"
                onClick={() => applyResize("canvas")}
              >
                <strong>Add or crop space</strong>
                <span>
                  Keeps every stitch the same size and centres the design. New
                  space uses the background colour.
                </span>
                <small>Recommended</small>
              </button>
              <button
                className="resize-choice"
                onClick={() => applyResize("scale")}
                disabled={Boolean(document.stitchActions)}
              >
                <strong>Scale design to fit</strong>
                <span>
                  {document.stitchActions
                    ? "Unavailable for imported instruction charts because stretching could duplicate or remove increases."
                    : "Stretches or shrinks the whole design to fill the new chart size."}
                </span>
              </button>
            </div>
            <div className="import-actions">
              <button onClick={() => setResizeDialogOpen(false)}>Cancel</button>
            </div>
          </section>
        </div>
      ) : null}

      {knitModeOpen ? (
        <KnitMode
          document={hatKnitView?.document ?? document}
          hatCrownStart={hatKnitView?.crownStart}
          progress={knitProgress}
          onProgressChange={updateKnitProgress}
          onSettingsChange={updateInstructionSettings}
          onShowShortcuts={() => setShortcutsOpen(true)}
          onClose={() => setKnitModeOpen(false)}
        />
      ) : null}

      {shortcutsOpen ? (
        <ChartShortcutsDialog
          mode={
            knitModeOpen
              ? "knit"
              : document.yoke
                ? "yoke"
                : isSock || isHat
                  ? "sock"
                  : "chart"
          }
          onClose={() => setShortcutsOpen(false)}
        />
      ) : null}

      <PatternChartImporter
        open={patternImporterOpen}
        document={document}
        onClose={() => setPatternImporterOpen(false)}
        onOpenKnitMode={() => setKnitModeOpen(true)}
        onImport={importPatternChart}
      />

      {closingTabId ? (
        <div className="modal-backdrop" role="presentation">
          <section
            className="import-dialog close-tab-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="close-tab-title"
          >
            <div className="import-dialog-heading">
              <div>
                <p className="eyebrow">Close chart</p>
                <h1 id="close-tab-title">Remove this chart tab?</h1>
              </div>
              <button
                type="button"
                className="close-dialog"
                aria-label="Cancel closing chart"
                disabled={closingBusy}
                onClick={() => setClosingTabId(null)}
              >
                ×
              </button>
            </div>
            <p className="import-note">
              “
              {tabs.find((tab) => tab.id === closingTabId)?.document.name ||
                "Untitled chart"}
              ” will be removed from this browser workspace. Save an editable
              project first if you want to keep a separate copy.
            </p>
            {yokeStitchDrafts[closingTabId]?.edits.length ? (
              <p role="alert">
                This tab has pending shaping edits. Review them before closing
                if you want to keep them; they are not included in saved files
                yet.
              </p>
            ) : null}
            <div className="import-actions">
              <button
                type="button"
                disabled={closingBusy}
                onClick={() => setClosingTabId(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="danger-button"
                onClick={confirmCloseTab}
                disabled={closingBusy}
              >
                {closingBusy ? "Saving…" : "Close chart"}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </main>
  );
}
