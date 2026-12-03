"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { ChartDocument } from "@/lib/chart";
import {
  garmentChartLayout,
  sockChartPart,
  sockPartRows,
} from "@/lib/garment-studio";
import { renderGarmentPhoto } from "@/lib/garment-photo";
import { ConnectedKnitPreview } from "./connected-knit-preview";

let texture: Promise<ImageData> | undefined;
function yarnTexture() {
  texture ??= new Promise<ImageData>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) return reject(new Error("Canvas is unavailable."));
      context.drawImage(image, 0, 0);
      resolve(context.getImageData(0, 0, canvas.width, canvas.height));
    };
    image.onerror = () => reject(new Error("Could not load the yarn texture."));
    image.src = "/textures/merino-relief.png";
  }).catch((error) => {
    texture = undefined;
    throw error;
  });
  return texture;
}

export function GarmentKnitPreview({
  chart,
  canvasRef,
  stale,
  onRefresh,
}: {
  chart: ChartDocument;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  stale: boolean;
  onRefresh: () => void;
}) {
  const [requestedView, setView] = useState<"repeat" | "garment" | "foot">(
    chart.garment?.kind === "sock" ? "garment" : "repeat",
  );
  const separateFoot = sockPartRows(chart) > 0;
  const view =
    requestedView === "foot" && !separateFoot ? "garment" : requestedView;
  const [angle, setAngle] = useState(0);
  const [showBrim, setShowBrim] = useState(true);
  const [error, setError] = useState("");
  const drag = useRef<{ x: number; angle: number } | null>(null);
  const layout = garmentChartLayout(chart);
  const hat = layout?.settings.kind === "hat";
  const folded = hat && layout?.settings.brim !== "none";
  const valid = Boolean(layout?.valid);
  useEffect(() => {
    if (view !== "garment" || !valid) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let inactive = false;
    let request = 0;
    void yarnTexture().then(
      (relief) => {
        if (inactive) return;
        request = requestAnimationFrame(() => {
          if (inactive) return;
          try {
            const context = canvas.getContext("2d", {
              willReadFrequently: true,
            });
            if (!context) throw new Error("Canvas is unavailable.");
            renderGarmentPhoto(
              context,
              relief,
              chart,
              (angle * Math.PI) / 180,
              showBrim,
            );
            canvas.dataset.previewState = "ready";
            setError("");
          } catch {
            canvas.dataset.previewState = "error";
            setError("The garment preview could not render.");
          }
        });
      },
      () => {
        if (!inactive) setError("Could not load the yarn texture.");
      },
    );
    return () => {
      inactive = true;
      cancelAnimationFrame(request);
    };
  }, [angle, canvasRef, chart, showBrim, valid, view]);
  return (
    <div className="preview-content">
      <div className="repeat-controls preview-toolbar">
        <div className="preview-repeat-options">
          <label className="garment-photo-view">
            View
            <select
              value={view}
              onChange={(e) => setView(e.target.value as typeof view)}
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
            </select>
          </label>
          {view === "garment" && folded && (
            <label>
              <input
                type="checkbox"
                checked={showBrim}
                onChange={(e) => setShowBrim(e.target.checked)}
              />{" "}
              Show folded brim
            </label>
          )}
        </div>
        <button
          className="primary-button refresh-preview-button"
          onClick={onRefresh}
        >
          Refresh preview
        </button>
      </div>
      {stale && (
        <p className="preview-stale-note" role="status">
          Preview needs a refresh.
        </p>
      )}
      {view !== "garment" ? (
        <ConnectedKnitPreview
          document={sockChartPart(chart, view === "foot" ? "foot" : "leg")}
          canvasRef={canvasRef}
          showDiagnostics={false}
        />
      ) : !valid ? (
        <p role="status">
          These chart dimensions do not match the garment stitch count or brim.
        </p>
      ) : (
        <>
          <div className="preview-stage garment-preview-stage">
            <canvas
              ref={canvasRef}
              width={672}
              height={hat ? 648 : 660}
              className="garment-photo"
              role="img"
              aria-label={
                hat ? "Rotatable knitted hat preview" : "Knitted sock preview"
              }
              data-preview-state="rendering"
              style={hat ? { cursor: "grab", touchAction: "pan-y" } : undefined}
              onPointerDown={
                hat
                  ? (e) => {
                      if (e.button !== 0) return;
                      drag.current = { x: e.clientX, angle };
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }
                  : undefined
              }
              onPointerMove={
                hat
                  ? (e) => {
                      if (!drag.current) return;
                      setAngle(
                        (((drag.current.angle -
                          (e.clientX - drag.current.x) * 1.2) %
                          360) +
                          360) %
                          360,
                      );
                    }
                  : undefined
              }
              onLostPointerCapture={() => {
                drag.current = null;
              }}
            />
          </div>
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
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </div>
  );
}
