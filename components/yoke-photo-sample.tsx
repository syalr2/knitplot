"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { ChartDocument } from "@/lib/chart";
import { renderSweaterPhoto } from "@/lib/yoke-photo-preview";
import { requestStillPreview } from "@/lib/still-preview-request";
import { loadKnitTexturePixels } from "@/lib/browser-knit-texture";
import { defaultKnitTexture, type KnitTexture } from "@/lib/yarn-material";

type SweaterSource = {
  photo: ImageData;
  lighting: Uint8ClampedArray;
};
let sweaterSource: Promise<SweaterSource> | undefined;

function loadSweaterSource() {
  if (sweaterSource) return sweaterSource;
  const image = new Image();
  image.src = "/images/yoke/photo-sweater-front.webp";
  sweaterSource = image
    .decode()
    .then(() => {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas is unavailable.");
      context.drawImage(image, 0, 0);
      const photo = context.getImageData(0, 0, canvas.width, canvas.height);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.filter = "blur(9px)";
      context.drawImage(image, 0, 0);
      const lighting = context.getImageData(
        0,
        0,
        canvas.width,
        canvas.height,
      ).data;
      return { photo, lighting };
    })
    .catch((error) => {
      sweaterSource = undefined;
      throw error;
    });
  return sweaterSource;
}

export function YokePhotoSample({
  document,
  canvasRef,
  ariaLabel,
  thumbnail,
  texture = defaultKnitTexture,
}: {
  document: ChartDocument;
  canvasRef?: RefObject<HTMLCanvasElement | null>;
  ariaLabel?: string;
  thumbnail?: boolean;
  texture?: KnitTexture;
}) {
  const internalRef = useRef<HTMLCanvasElement>(null);
  const canvas = canvasRef ?? internalRef;
  const [failedDocument, setFailedDocument] = useState<ChartDocument | null>(
    null,
  );
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    if (canvas.current) canvas.current.dataset.previewState = "rendering";
    void Promise.all([loadSweaterSource(), loadKnitTexturePixels(texture)])
      .then(async ([source, relief]) => {
        if (signal.aborted) return;
        let image = await requestStillPreview(
          { ...source, relief, kind: "sweater", chart: document },
          signal,
        );
        const element = canvas.current;
        if (signal.aborted || !element) return;
        if (!image) {
          const { photo, lighting } = source;
          image = new ImageData(
            new Uint8ClampedArray(photo.data),
            photo.width,
            photo.height,
          );
          renderSweaterPhoto(image, lighting, relief, document);
        }
        element.width = image.width;
        element.height = image.height;
        const context = element.getContext("2d");
        if (!context) throw new Error("Canvas is unavailable.");
        context.putImageData(image, 0, 0);
        element.dataset.ready = "true";
        element.dataset.previewState = "ready";
      })
      .catch(() => {
        if (!signal.aborted) {
          if (canvas.current) canvas.current.dataset.previewState = "error";
          setFailedDocument(document);
        }
      });
    return () => controller.abort();
  }, [document, canvas, texture]);
  return (
    <>
      {failedDocument === document ? (
        <p role="alert">Could not render the sweater photo.</p>
      ) : null}
      <canvas
        ref={canvas}
        role="img"
        aria-label={
          ariaLabel ??
          (canvasRef
            ? "Photographic knitted fabric preview"
            : "Front sweater photo mockup")
        }
        style={
          thumbnail
            ? undefined
            : {
                display: "block",
                width: "100%",
                height: "auto",
                aspectRatio: "3 / 2",
              }
        }
      />
    </>
  );
}
