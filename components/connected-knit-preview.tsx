"use client";

import { RefObject, useEffect, useRef, useState } from "react";
import {
  ChartDocument,
  StitchAction,
  hasUnrenderedStitches,
  unsupportedStitchPreviewMessage,
} from "@/lib/chart";
import { requestPreviewLayout } from "@/lib/preview-layout-request";
import type { ConnectedFabric, ConnectedLoop } from "@/lib/connected-preview";
import {
  isYokeSweaterView,
  type YokePreviewView,
} from "@/lib/yoke-preview-view";
import {
  makeReliefSource,
  makeStitchSprite,
  makeSwatchReliefSource,
} from "./knit-preview";
import { stitchReliefIndex } from "@/lib/stitch-relief";
import {
  loadKnitTextureCanvas,
  loadOriginalKnitTexture,
} from "@/lib/browser-knit-texture";
import { defaultKnitTexture, type KnitTexture } from "@/lib/yarn-material";
import { previewDamage, saveStitchBounds } from "@/lib/preview-damage";
import {
  yokePreviewYarn,
  sameYokePreviewGeometry,
} from "@/lib/preview-freshness";

type ReliefBuilder = typeof makeReliefSource;
const initialLoadingDelay = 500;

function yieldPreview() {
  return new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      port2.close();
      resolve();
    };
    port2.postMessage(null);
  });
}
const reliefSources = new WeakMap<
  ReliefBuilder,
  Map<KnitTexture | "original", Promise<ReturnType<ReliefBuilder>>>
>();

function loadRelief(build: ReliefBuilder, texture: KnitTexture | "original") {
  let sources = reliefSources.get(build);
  if (!sources) {
    sources = new Map();
    reliefSources.set(build, sources);
  }
  let source = sources.get(texture);
  if (!source) {
    source = (
      texture === "original"
        ? loadOriginalKnitTexture()
        : loadKnitTextureCanvas(texture)
    )
      .then((image) => ({
        ...build(image),
        material: texture === "original" ? undefined : texture,
      }))
      .catch((error) => {
        sources.delete(texture);
        throw error;
      });
    sources.set(texture, source);
  }
  return source;
}

type Props = {
  document: ChartDocument;
  texture?: KnitTexture;
  repeatX?: number;
  repeatY?: number;
  mirrored?: boolean;
  repeatStyle?: "normal" | "mirrored";
  canvasRef?: RefObject<HTMLCanvasElement | null>;
  showDiagnostics?: boolean;
  thumbnail?: boolean;
  ariaLabel?: string;
  /** Diagnostic sample scale; editor uses its normal automatic size. */
  stitchSize?: number;
  yokeView?: YokePreviewView;
  yokeRepeat?: number;
  /** Optional texture override for local swatch comparisons. */
  buildRelief?: typeof makeReliefSource;
};

/** A yarn-coloured backing under each visible loop closes subpixel seams
 * without painting across real openings or outside the garment. */
function paintSweaterBacking(
  ctx: CanvasRenderingContext2D,
  fabric: ConnectedFabric,
  unit: number,
  bleed: number,
  rowHeight: number,
) {
  for (const row of fabric.rows)
    for (const node of row) {
      if (!node.yarn || node.action === "bind-off") continue;
      const w = node.span * unit * 1.09;
      const h = rowHeight * (node.heightScale ?? 1) * 1.12;
      ctx.save();
      ctx.translate(
        bleed + (node.x - fabric.minX) * unit,
        bleed + (node.y - fabric.minY) * unit,
      );
      ctx.rotate(node.angle);
      ctx.fillStyle = node.yarn;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.15);
      ctx.fill();
      ctx.restore();
    }
}

export function ConnectedKnitPreview(props: Props) {
  if (hasUnrenderedStitches(props.document))
    return (
      <p className="preview-stale-note" role="status">
        {unsupportedStitchPreviewMessage}
      </p>
    );
  return <RenderedKnitPreview {...props} />;
}

function RenderedKnitPreview({
  document,
  repeatX = 1,
  repeatY = 1,
  mirrored = false,
  repeatStyle,
  canvasRef,
  showDiagnostics = true,
  thumbnail = false,
  ariaLabel,
  stitchSize,
  yokeView,
  yokeRepeat,
  texture,
  buildRelief: overrideRelief,
}: Props) {
  const buildRelief =
    overrideRelief ??
    (isYokeSweaterView(yokeView) ? makeReliefSource : makeSwatchReliefSource);
  const reliefTexture =
    texture ?? (overrideRelief ? "original" : defaultKnitTexture);
  const internalRef = useRef<HTMLCanvasElement>(null),
    ref = canvasRef ?? internalRef;
  const [status, setStatus] = useState("");
  const [failed, setFailed] = useState(false);
  const hasFrame = useRef(false);
  const stitchCache = useRef<{
    source: ReturnType<ReliefBuilder>;
    sprites: Parameters<typeof makeStitchSprite>[6];
    masks: Parameters<typeof makeStitchSprite>[7];
  } | null>(null);
  const plannedLayout = useRef<{
    view: YokePreviewView | undefined;
    repeat: number | undefined;
    fabric: ConnectedFabric;
  } | null>(null);
  const painted = useRef<{
    source: ReturnType<ReliefBuilder>;
    fabric: ConnectedFabric;
    document: ChartDocument;
    key: string;
    bounds: Float32Array;
    canvas: HTMLCanvasElement;
    target: HTMLCanvasElement;
  } | null>(null);
  const scratch = useRef<HTMLCanvasElement | null>(null);
  const yokeFrames = useRef<{
    document: ChartDocument;
    buildRelief: typeof makeReliefSource;
    frames: Map<
      string,
      { canvas: HTMLCanvasElement; width: number; height: number }
    >;
  } | null>(null);
  const reflect =
    repeatStyle === undefined ? mirrored : repeatStyle === "mirrored";
  const down = Math.max(1, Math.min(3, Math.round(repeatY) || 1));
  useEffect(() => {
    function display(canvas: HTMLCanvasElement, width: number, height: number) {
      const target = ref.current;
      if (!target) return;
      target.width = canvas.width;
      target.height = canvas.height;
      if (!thumbnail) {
        target.style.width = `${Math.min(width, 1400)}px`;
        target.style.height = "auto";
        target.style.aspectRatio = `${width}/${height}`;
      }
      const context = target.getContext("2d");
      if (!context) throw new Error("Canvas is unavailable.");
      // Rotate the actual output pixels so the PNG also has the neckline up.
      if (yokeView && !isYokeSweaterView(yokeView))
        context.setTransform(-1, 0, 0, -1, canvas.width, canvas.height);
      context.drawImage(canvas, 0, 0);
      context.resetTransform();
      target.dataset.previewState = "ready";
      hasFrame.current = true;
    }
    const key = `${reliefTexture}:${yokeView}:${yokeRepeat}:${stitchSize}:${repeatX}:${down}:${reflect}:${window.devicePixelRatio}`;
    if (
      yokeView &&
      (yokeFrames.current?.document !== document ||
        yokeFrames.current.buildRelief !== buildRelief)
    )
      yokeFrames.current = { document, buildRelief, frames: new Map() };
    const frames = yokeView ? yokeFrames.current?.frames : undefined;
    const cached = frames?.get(key);
    if (cached && frames) {
      frames.delete(key);
      frames.set(key, cached);
      display(cached.canvas, cached.width, cached.height);
      if (painted.current?.canvas !== cached.canvas) painted.current = null;
      setStatus("");
      setFailed(false);
      return;
    }
    const controller = new AbortController();
    let cancelled = false;
    const loadingTimer =
      !hasFrame.current && !thumbnail
        ? window.setTimeout(() => setStatus("Rendering…"), initialLoadingDelay)
        : undefined;
    setFailed(false);
    if (ref.current) ref.current.dataset.previewState = "rendering";
    const stored = plannedLayout.current;
    const planarYoke = document.yoke && !isYokeSweaterView(yokeView);
    const layout =
      stored &&
      planarYoke &&
      stored.view === yokeView &&
      stored.repeat === yokeRepeat &&
      sameYokePreviewGeometry(stored.fabric.document, document)
        ? stored.fabric
        : requestPreviewLayout(
            document,
            repeatX,
            reflect,
            controller.signal,
            yokeView,
            yokeRepeat,
          );
    void Promise.all([
      loadRelief(buildRelief, reliefTexture).catch(() => {
        throw new Error("Could not load the photographic yarn texture.");
      }),
      layout,
    ])
      .then(async ([source, fabric]) => {
        if (cancelled || !ref.current) return;
        if (planarYoke && fabric.loops.length <= 100_000)
          plannedLayout.current = {
            view: yokeView,
            repeat: yokeRepeat,
            fabric,
          };
        else plannedLayout.current = null;
        const unit =
          stitchSize === undefined
            ? Math.max(
                12,
                Math.min(30, Math.floor(1100 / fabric.document.width)),
              )
            : Math.max(12, Math.min(56, stitchSize));
        const rowHeight = (unit * document.gaugeStitches) / document.gaugeRows,
          bleed = unit;
        // Adjacent plain repeats have the same row pitch as the chart itself.
        // Shaped swatches remain separate laid-out pieces, not fake joins
        // between unrelated necklines/edges.
        const shaped =
          fabric.loops.some(
            (n) => n.action !== "knit" && n.action !== "purl",
          ) || fabric.rows.some((row) => row.length !== fabric.rows[0].length);
        const verticalPitch = shaped
          ? fabric.height
          : (document.height * document.gaugeStitches) / document.gaugeRows;
        const width = Math.ceil(fabric.width * unit + bleed * 2),
          height = Math.ceil(
            (fabric.height + (down - 1) * verticalPitch) * unit + bleed * 2,
          );
        // Keep both full-sweater sides in the same bounded preview cache.
        const renderLimit = isYokeSweaterView(yokeView) ? 2400 : 3600;
        const scale = Math.min(
          2,
          window.devicePixelRatio || 1,
          renderLimit / width,
          renderLimit / height,
        );
        // Paint a staging canvas, then commit atomically. Cancelling a refresh
        // must not leave half a swatch in the visible preview or PNG export.
        const bitmapWidth = Math.max(1, Math.round(width * scale));
        const bitmapHeight = Math.max(1, Math.round(height * scale));
        const previous = painted.current;
        const canPatch =
          planarYoke && down === 1 && fabric.loops.length <= 100_000;
        let damage: ReturnType<typeof previewDamage> | undefined;
        let bounds: Float32Array | undefined;
        if (
          canPatch &&
          previous?.fabric === fabric &&
          previous.source === source &&
          previous.key === key &&
          previous.target === ref.current &&
          previous.canvas.width === bitmapWidth &&
          previous.canvas.height === bitmapHeight
        ) {
          const changes = previewDamage(
            bitmapWidth,
            bitmapHeight,
            previous.bounds,
          );
          for (const row of fabric.rows)
            for (const node of row)
              if (
                yokePreviewYarn(previous.document, node) !==
                yokePreviewYarn(document, node)
              )
                changes.add(node.id);
          if (changes.usePartial) {
            damage = changes;
            bounds = previous.bounds;
          }
        }
        // A small brush update completes without yielding. Reuse its scratch
        // buffer, and touch only its tiles in the backing and visible canvases.
        const smallPatch = damage?.small === true;
        const canvas = smallPatch
          ? (scratch.current ??= window.document.createElement("canvas"))
          : window.document.createElement("canvas");
        if (canvas.width !== bitmapWidth) canvas.width = bitmapWidth;
        if (canvas.height !== bitmapHeight) canvas.height = bitmapHeight;
        const ctx = canvas.getContext("2d")!;
        if (damage) {
          ctx.save();
          damage.clip(ctx);
        }
        if (canPatch && !bounds)
          bounds = new Float32Array(fabric.loops.length * 4);
        ctx.scale(scale, scale);
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, width, height);
        if (isYokeSweaterView(yokeView))
          paintSweaterBacking(ctx, fabric, unit, bleed, rowHeight);
        const palette = new Map(document.palette.map((c) => [c.id, c.hex]));
        if (stitchCache.current?.source !== source)
          stitchCache.current = {
            source,
            sprites: new Map(),
            masks: new Map(),
          };
        const { sprites, masks } = stitchCache.current;
        // Composite loose fibres after all the knit loops; otherwise the next
        // loop in paint order cuts the hair off at the edge of its own stitch.
        const flyaways: [
          HTMLCanvasElement,
          number,
          number,
          number,
          number,
          number,
          number,
          number,
          number,
        ][] = [];
        const rowDistance = (a: ConnectedLoop, b: ConnectedLoop) =>
          document.yoke ? Math.abs(a.packed - b.packed) : Math.abs(a.x - b.x);
        let lastYield = performance.now();
        for (let tile = down - 1; tile >= 0; tile--)
          for (let r = fabric.rows.length - 1; r >= 0; r--) {
            const verticalMirror = reflect && tile % 2 === 1;
            const row = fabric.rows[r],
              special = row.filter(
                (n) => n.kind === "bar" || n.kind === "merge",
              );
            for (const node of [
              ...row.filter((n) => !special.includes(n)),
              ...special,
            ]) {
              if (damage && !damage.touches(node.id)) continue;
              if (!smallPatch && performance.now() - lastYield > 10) {
                // Yield between short drawing batches, including on browsers
                // where sprite generation is expensive. A chart switch/refresh
                // can abort here without committing the unfinished canvas.
                await yieldPreview();
                if (cancelled) return;
                lastYield = performance.now();
              }
              const hex =
                (planarYoke ? yokePreviewYarn(document, node) : undefined) ??
                node.yarn ??
                palette.get(fabric.document.cells[r]?.[node.column]) ??
                document.palette[0]?.hex ??
                "#f2eadf";
              const nearby = special.reduce<typeof node | undefined>(
                (best, n) =>
                  rowDistance(n, node) < 2.1 &&
                  (!best || rowDistance(n, node) < rowDistance(best, node))
                    ? n
                    : best,
                undefined,
              );
              const mirror =
                nearby?.action === "m1r" || nearby?.action === "k2tog";
              let action: StitchAction = node.action;
              if (mirror)
                action =
                  action === "m1r"
                    ? "m1l"
                    : action === "k2tog"
                      ? "ssk"
                      : action;
              const widthScale =
                node.action === "cast-on"
                  ? 0.86
                  : node.action === "bind-off"
                    ? 1.08
                    : 1;
              const hScale =
                (node.heightScale ?? 1) *
                (node.action === "cast-on"
                  ? 0.72
                  : node.action === "bind-off"
                    ? 0.5
                    : 1);
              const span = Math.round(node.span * widthScale * 16) / 16,
                renderWidth = unit * span;
              const cos = Math.cos(node.angle),
                sin = Math.sin(node.angle);
              const offsets = node.parents
                .map((id) => {
                  const parent = fabric.loops[id];
                  return (
                    Math.round(
                      (((parent.x - node.x) * cos + (parent.y - node.y) * sin) /
                        span) *
                        16,
                    ) / 16
                  );
                })
                .map((offset) =>
                  document.yoke
                    ? Math.max(-2.5, Math.min(2.5, offset))
                    : offset,
                );
              // Reflected vertical tiles are decorative pattern repeats, not
              // another working sequence with reversed stitch ancestry.
              const sources = verticalMirror
                ? []
                : mirror
                  ? offsets.map((x) => -x).reverse()
                  : offsets;
              // Use packed loop positions across the full repeat layout. A
              // chart repeat (even a mirrored one) repeats the motif, not the
              // photo crop sequence, and placeholders do not shift the grain.
              const photoRow =
                tile * fabric.rows.length +
                (verticalMirror ? r : fabric.rows.length - 1 - r);
              const side = source.cellsPerSide;
              const sample = stitchReliefIndex(
                node.packed,
                photoRow,
                side * side,
              );
              const sprite = makeStitchSprite(
                source,
                hex,
                sample % side,
                Math.floor(sample / side),
                renderWidth,
                rowHeight * hScale,
                sprites,
                masks,
                action,
                sources,
                undefined,
                !document.yoke && !yokeView,
              );
              const verticalOffset =
                (node.heightScale ?? 1) *
                (node.action === "cast-on"
                  ? rowHeight * 0.28
                  : node.action === "bind-off"
                    ? rowHeight * 0.08
                    : 0);
              const localY = node.y - fabric.minY;
              const x = bleed + (node.x - fabric.minX) * unit;
              const y =
                bleed +
                (tile * verticalPitch +
                  (verticalMirror ? fabric.height - localY : localY)) *
                  unit;
              const left = -renderWidth / 2 - sprite.margin;
              const top = -rowHeight / 2 + verticalOffset - sprite.margin;
              if (bounds && !damage) {
                const radius = Math.hypot(
                  Math.max(Math.abs(left), Math.abs(left + sprite.width)),
                  Math.max(Math.abs(top), Math.abs(top + sprite.height)),
                );
                // A conservative circle covers rotation, reflection and any
                // antialiasing at the sprite edge, regardless of yarn colour.
                saveStitchBounds(
                  bounds,
                  node.id,
                  x * scale,
                  y * scale,
                  radius * scale + 2,
                );
              }
              const sx = mirror ? -scale : scale;
              const turn = verticalMirror ? -sin : sin;
              ctx.setTransform(
                cos * sx,
                turn * sx,
                -turn * scale,
                cos * scale,
                x * scale,
                y * scale,
              );
              ctx.drawImage(sprite.canvas, left, top);
              if (sprite.fibres)
                flyaways.push([
                  sprite.fibres,
                  left,
                  top,
                  cos * sx,
                  turn * sx,
                  -turn * scale,
                  cos * scale,
                  x * scale,
                  y * scale,
                ]);
            }
          }
        for (const [fibres, left, top, a, b, c, d, x, y] of flyaways) {
          ctx.setTransform(a, b, c, d, x, y);
          ctx.drawImage(fibres, left, top);
          if (!smallPatch && performance.now() - lastYield > 20) {
            await yieldPreview();
            if (cancelled) return;
            lastYield = performance.now();
          }
        }
        if (damage) ctx.restore();
        const target = ref.current;
        if (cancelled || !target) return;
        if (loadingTimer !== undefined) window.clearTimeout(loadingTimer);
        let backing = canvas;
        if (damage && previous && target === previous.target) {
          const back = previous.canvas.getContext("2d");
          const front = target.getContext("2d");
          if (!back || !front) throw new Error("Canvas is unavailable.");
          damage.copy(canvas, back);
          damage.copy(
            canvas,
            front,
            !!yokeView && !isYokeSweaterView(yokeView),
          );
          backing = previous.canvas;
          target.dataset.previewState = "ready";
        } else {
          display(canvas, width, height);
        }
        painted.current = bounds
          ? { source, fabric, document, key, bounds, canvas: backing, target }
          : null;
        if (frames) {
          // Bound backing-store memory even when browsing many repeats.
          frames.set(key, { canvas: backing, width, height });
          let pixels = [...frames.values()].reduce(
            (sum, frame) => sum + frame.canvas.width * frame.canvas.height,
            0,
          );
          for (const [oldKey, frame] of frames) {
            if (frames.size <= 5 && pixels <= 12_000_000) break;
            frames.delete(oldKey);
            pixels -= frame.canvas.width * frame.canvas.height;
          }
        }
        setStatus(
          [
            fabric.unresolvedRows.length
              ? `${fabric.unresolvedRows.length} row transitions have incomplete connections.`
              : "",
            fabric.inferredRows.length
              ? `${fabric.inferredRows.length} rows contain inferred stitch births at newly occupied chart cells (missing increase symbols).`
              : "",
            fabric.inputCountDecreaseRows.length
              ? `${fabric.inputCountDecreaseRows.length} decrease rows use the input-count chart convention; consumed companion cells are combined in this preview only.`
              : "",
          ]
            .filter(Boolean)
            .join(" "),
        );
      })
      .catch((error) => {
        if (cancelled) return;
        if (loadingTimer !== undefined) window.clearTimeout(loadingTimer);
        scratch.current = null;
        painted.current = null;
        if (ref.current) ref.current.dataset.previewState = "error";
        setFailed(true);
        setStatus(
          error instanceof Error
            ? error.message
            : "Could not render the knitted preview.",
        );
      });
    return () => {
      cancelled = true;
      if (loadingTimer !== undefined) window.clearTimeout(loadingTimer);
      controller.abort();
    };
  }, [
    document,
    repeatX,
    down,
    reflect,
    stitchSize,
    ref,
    yokeView,
    yokeRepeat,
    buildRelief,
    reliefTexture,
    thumbnail,
  ]);
  return (
    <div className={thumbnail ? "tutorial-swatch" : undefined}>
      <div
        className="preview-stage"
        style={{
          overflow: "auto",
          maxHeight: showDiagnostics ? 620 : undefined,
          background: "white",
          textAlign: "center",
        }}
      >
        <canvas
          ref={ref}
          className="preview-canvas"
          role="img"
          aria-label={
            ariaLabel ??
            (showDiagnostics
              ? "Connected photographic garment preview"
              : "Photographic knitted fabric preview")
          }
          style={
            thumbnail
              ? undefined
              : {
                  display: "inline-block",
                  maxWidth: "100%",
                  height: "auto",
                  verticalAlign: "top",
                }
          }
        />
      </div>
      {status &&
      (showDiagnostics || failed || (!thumbnail && status === "Rendering…")) ? (
        <p role={failed ? "alert" : "status"} style={{ fontSize: 13 }}>
          {status}
        </p>
      ) : null}
    </div>
  );
}
