"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import type { ChartDocument } from "@/lib/chart";
import {
  garmentChartLayout,
  sockChartPart,
  sockPartRows,
} from "@/lib/garment-studio";
import { renderGarmentPhoto } from "@/lib/garment-photo";
import { requestStillPreview } from "@/lib/still-preview-request";
import { hatCameraTilt } from "@/lib/hat-projection";
import { ConnectedKnitPreview } from "./connected-knit-preview";
import { useHatPreviewWorker } from "./use-hat-preview-worker";
import { PreviewZoom, type PreviewTextureChoice } from "./preview-zoom";
import { loadKnitTexturePixels } from "@/lib/browser-knit-texture";
import { defaultKnitTexture } from "@/lib/yarn-material";

export const loadGarmentTexture = loadKnitTexturePixels;

export function GarmentKnitPreview({
  chart,
  canvasRef,
  onRefresh,
  texture,
}: {
  chart: ChartDocument;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  onRefresh: () => void;
  texture?: PreviewTextureChoice;
}) {
  const material = texture?.value ?? defaultKnitTexture;
  const loadRelief = useCallback(
    () => loadGarmentTexture(material),
    [material],
  );
  const [requestedView, setView] = useState<
    "repeat" | "garment" | "foot" | "crown"
  >("garment");
  const separateFoot = sockPartRows(chart) > 0;
  const view =
    requestedView === "foot" && !separateFoot ? "garment" : requestedView;
  const [angle, setAngle] = useState(0);
  const [tilt, setTilt] = useState(hatCameraTilt);
  const [orbiting, setOrbiting] = useState(false);
  const [foldedBrim, setFoldedBrim] = useState(true);
  const [error, setError] = useState("");
  const drag = useRef<{
    x: number;
    y: number;
    angle: number;
    tilt: number;
  } | null>(null);
  const orbitRequest = useRef(0);
  const orbitPosition = useRef<{ angle: number; tilt: number } | null>(null);
  useEffect(() => () => cancelAnimationFrame(orbitRequest.current), []);
  const layout = garmentChartLayout(chart);
  const hat = layout?.settings.kind === "hat";
  const folded = hat && layout?.settings.brim !== "none";
  const valid = Boolean(layout?.valid);
  const swatchView = view === "repeat" || view === "foot";
  const useWorker = useHatPreviewWorker(
    hat && valid && (view === "garment" || view === "crown"),
    canvasRef,
    chart,
    foldedBrim,
    loadRelief,
    { angle: (angle * Math.PI) / 180, tilt, interactive: orbiting },
  );
  useEffect(() => {
    if (useWorker || (view !== "garment" && view !== "crown") || !valid) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const controller = new AbortController();
    const { signal } = controller;
    let request = 0;
    canvas.dataset.previewState = "rendering";
    function fail(message: string) {
      if (signal.aborted || !canvas) return;
      canvas.dataset.previewState = "error";
      setError(message);
    }
    void loadRelief()
      .then(
        async (relief) => {
          if (signal.aborted) return;
          if (!hat) {
            const image = await requestStillPreview(
              {
                kind: "sock",
                chart,
                relief,
                width: canvas.width,
                height: canvas.height,
              },
              signal,
            );
            if (signal.aborted) return;
            if (image) {
              const context = canvas.getContext("2d");
              if (!context) throw new Error("Canvas is unavailable.");
              context.putImageData(image, 0, 0);
              canvas.dataset.previewState = "ready";
              setError("");
              return;
            }
          }
          request = requestAnimationFrame(() => {
            if (signal.aborted) return;
            try {
              const context = canvas.getContext("2d", {
                willReadFrequently: true,
              });
              if (!context) throw new Error("Canvas is unavailable.");
              // Keep the full bitmap if workers are unavailable.
              if (hat && canvas.width !== 672) {
                canvas.width = 672;
                canvas.height = 648;
              }
              renderGarmentPhoto(
                context,
                relief,
                chart,
                (angle * Math.PI) / 180,
                foldedBrim,
                "side",
                hat ? tilt : undefined,
                hat && orbiting,
              );
              canvas.dataset.previewState = "ready";
              setError("");
            } catch {
              fail("The garment preview could not render.");
            }
          });
        },
        () => {
          fail("Could not load the yarn texture.");
        },
      )
      .catch(() => fail("The garment preview could not render."));
    return () => {
      controller.abort();
      cancelAnimationFrame(request);
    };
  }, [
    angle,
    canvasRef,
    chart,
    foldedBrim,
    hat,
    loadRelief,
    orbiting,
    tilt,
    useWorker,
    valid,
    view,
  ]);
  function endOrbit() {
    if (!drag.current) return;
    drag.current = null;
    cancelAnimationFrame(orbitRequest.current);
    orbitRequest.current = 0;
    if (orbitPosition.current) {
      setAngle(orbitPosition.current.angle);
      setTilt(orbitPosition.current.tilt);
    }
    orbitPosition.current = null;
    setOrbiting(false);
  }
  return (
    <div className="preview-content">
      <div className="repeat-controls preview-toolbar">
        <div className="preview-repeat-options">
          <label className="garment-photo-view">
            View
            <select
              value={view}
              onChange={(e) => {
                const next = e.target.value as typeof view;
                setView(next);
                if (hat && next === "crown") setTilt(Math.PI / 2);
                else if (hat && next === "garment") setTilt(hatCameraTilt);
              }}
            >
              <option value="repeat">
                {separateFoot
                  ? "Leg chart"
                  : layout?.settings.repeats === 1
                    ? "Flat chart"
                    : "One repeat"}
              </option>
              {separateFoot && <option value="foot">Foot chart</option>}
              <option value="garment">{hat ? "Hat" : "Sock"}</option>
              {hat && <option value="crown">Crown from above</option>}
            </select>
          </label>
          {(view === "garment" || view === "crown") && folded && (
            <label>
              <input
                type="checkbox"
                checked={foldedBrim}
                onChange={(e) => setFoldedBrim(e.target.checked)}
              />{" "}
              Fold brim up
            </label>
          )}
        </div>
        <div className="preview-toolbar-actions">
          <button
            className="primary-button refresh-preview-button"
            onClick={onRefresh}
          >
            Refresh preview
          </button>
        </div>
      </div>
      {!valid && !swatchView ? (
        <p role="status">
          These chart dimensions do not match the garment stitch count or brim.
        </p>
      ) : (
        <PreviewZoom texture={texture}>
          {swatchView ? (
            <ConnectedKnitPreview
              document={sockChartPart(chart, view === "foot" ? "foot" : "leg")}
              canvasRef={canvasRef}
              texture={material}
              showDiagnostics={false}
            />
          ) : (
            <div className="preview-stage garment-preview-stage">
              <canvas
                ref={canvasRef}
                width={672}
                height={hat ? 648 : 660}
                className={hat ? "garment-photo hat-photo" : "garment-photo"}
                role="img"
                aria-label={
                  hat
                    ? view === "crown"
                      ? "Knitted crown from above"
                      : "Rotatable knitted hat preview"
                    : "Knitted sock preview"
                }
                data-preview-state="rendering"
                style={
                  hat
                    ? {
                        cursor: orbiting ? "grabbing" : "grab",
                        touchAction: "none",
                      }
                    : undefined
                }
                onPointerDown={
                  hat
                    ? (e) => {
                        if (e.button !== 0) return;
                        drag.current = {
                          x: e.clientX,
                          y: e.clientY,
                          angle,
                          tilt,
                        };
                        e.currentTarget.setPointerCapture(e.pointerId);
                      }
                    : undefined
                }
                onPointerMove={
                  hat
                    ? (e) => {
                        if (!drag.current) return;
                        const dx = e.clientX - drag.current.x;
                        const dy = e.clientY - drag.current.y;
                        if (!orbitPosition.current && Math.hypot(dx, dy) < 2)
                          return;
                        orbitPosition.current = {
                          angle:
                            (((drag.current.angle - dx * 1.2) % 360) + 360) %
                            360,
                          tilt: Math.max(
                            0,
                            Math.min(
                              Math.PI / 2,
                              drag.current.tilt + dy * 0.012,
                            ),
                          ),
                        };
                        if (!orbitRequest.current)
                          orbitRequest.current = requestAnimationFrame(() => {
                            orbitRequest.current = 0;
                            const next = orbitPosition.current;
                            if (!next) return;
                            setOrbiting(true);
                            setAngle(next.angle);
                            setTilt(next.tilt);
                          });
                      }
                    : undefined
                }
                onPointerUp={endOrbit}
                onPointerCancel={endOrbit}
                onLostPointerCapture={endOrbit}
              />
            </div>
          )}
        </PreviewZoom>
      )}
      {valid && !swatchView && (
        <>
          {hat && (
            <p className="hat-orbit-hint">
              Drag sideways to turn the hat. Drag down to look from above.
            </p>
          )}
          {hat && (
            <label className="garment-rotation">
              Rotate hat{" "}
              <input
                type="range"
                min="0"
                max="359"
                value={Math.floor(angle)}
                onChange={(e) => setAngle(Number(e.target.value))}
              />
            </label>
          )}
          {hat && (
            <label className="garment-rotation">
              Tilt view{" "}
              <input
                type="range"
                min="0"
                max="90"
                value={Math.round((tilt * 180) / Math.PI)}
                onChange={(e) =>
                  setTilt((Number(e.target.value) * Math.PI) / 180)
                }
              />
            </label>
          )}
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </div>
  );
}
