"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChartDocument } from "@/lib/chart";
import { garmentChartLayout } from "@/lib/garment-studio";
import { loadKnitTexturePixels } from "@/lib/browser-knit-texture";
import { defaultKnitTexture } from "@/lib/yarn-material";
import { requestStillPreview } from "@/lib/still-preview-request";
import { renderGarmentPhoto } from "@/lib/garment-photo";
import { hatCameraTilt } from "@/lib/hat-projection";
import { useHatPreviewWorker } from "./use-hat-preview-worker";

/** A still of the same garment shown in the editor, without editor controls. */
export function ClubGarmentCover({ document }: { document: ChartDocument }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState("");
  const layout = garmentChartLayout(document);
  const hat = document.garment?.kind === "hat";
  const loadRelief = useCallback(
    () => loadKnitTexturePixels(defaultKnitTexture),
    [],
  );
  const worker = useHatPreviewWorker(
    Boolean(hat && layout?.valid),
    canvasRef,
    document,
    true,
    loadRelief,
    { angle: 0, tilt: hatCameraTilt, interactive: false },
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !layout?.valid || worker) return;
    const controller = new AbortController();
    canvas.dataset.previewState = "rendering";
    void loadRelief()
      .then(async (relief) => {
        if (controller.signal.aborted) return;
        const image = hat
          ? null
          : await requestStillPreview(
              {
                kind: "sock",
                chart: document,
                relief,
                width: canvas.width,
                height: canvas.height,
              },
              controller.signal,
            );
        if (controller.signal.aborted) return;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas is unavailable.");
        if (image) context.putImageData(image, 0, 0);
        else renderGarmentPhoto(context, relief, document, 0, true);
        canvas.dataset.previewState = "ready";
        setError("");
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        canvas.dataset.previewState = "error";
        setError("Could not load the garment preview.");
      });
    return () => controller.abort();
  }, [document, hat, layout?.valid, loadRelief, worker]);

  if (!layout?.valid)
    return (
      <p role="status">These chart dimensions do not match the garment plan.</p>
    );
  return (
    <div className="preview-stage club-garment-cover">
      <canvas
        ref={canvasRef}
        width={672}
        height={hat ? 648 : 660}
        className="garment-photo"
        role="img"
        aria-label={
          hat ? "Knitted hat gallery cover" : "Knitted sock gallery cover"
        }
        data-preview-state="rendering"
      />
      {error && <p role="status">{error}</p>}
    </div>
  );
}
