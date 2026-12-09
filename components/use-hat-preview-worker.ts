"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { ChartDocument } from "@/lib/chart";
import type {
  HatPreviewFrame,
  HatPreviewRequest,
  HatPreviewResponse,
} from "@/lib/hat-preview.worker";
import { createHatOrbit } from "@/lib/hat-orbit";

const width = 672;
const height = 648;
type Camera = Pick<HatPreviewFrame, "angle" | "tilt" | "interactive">;

export function useHatPreviewWorker(
  active: boolean,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  chart: ChartDocument,
  folded: boolean,
  loadRelief: () => Promise<ImageData>,
  { angle, tilt, interactive }: Camera,
) {
  const session = useRef<((camera: Camera) => void) | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const target = canvasRef.current;
    if (!active || !target || fallback) return;
    const canvas: HTMLCanvasElement = target;
    canvas.dataset.previewState = "rendering";
    let stopped = false;
    let worker: Worker;
    try {
      worker = new Worker(
        new URL("../lib/hat-preview.worker.ts", import.meta.url),
        { type: "module" },
      );
    } catch {
      queueMicrotask(() => {
        if (!stopped) setFallback(true);
      });
      return () => {
        stopped = true;
      };
    }
    let ready = false;
    let bakeWorker: Worker | undefined;
    let orbit: ReturnType<typeof createHatOrbit> = null;
    const orbitCanvas = document.createElement("canvas");
    orbitCanvas.width = width;
    orbitCanvas.height = height;
    let id = 0;
    let wanted: HatPreviewFrame | undefined;
    let pending: HatPreviewFrame | undefined;
    const post = (data: HatPreviewRequest) => worker.postMessage(data);
    function present(frame: HatPreviewFrame) {
      if (!frame.interactive || !orbit?.render(frame.angle, frame.tilt))
        return false;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return false;
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(orbitCanvas, 0, 0);
      canvas.dataset.previewState = "ready";
      canvas.dataset.renderQuality = "orbit";
      return true;
    }
    function send() {
      if (stopped || !ready || pending || !wanted) return;
      pending = wanted;
      post(pending);
    }
    function fail() {
      if (!stopped) setFallback(true);
    }
    session.current = (camera) => {
      wanted = {
        ...camera,
        id: ++id,
        width,
        height,
      };
      if (present(wanted)) return;
      if (camera.interactive) {
        // While the reusable mesh warms up (or if WebGL isn't available),
        // render the visible pixels in the worker, not a tiny proxy bitmap.
        const liveWidth = Math.min(
          width,
          Math.max(
            320,
            Math.ceil(
              canvas.clientWidth * Math.min(window.devicePixelRatio, 1.25),
            ),
          ),
        );
        wanted.width = liveWidth;
        wanted.height = Math.round((liveWidth * height) / width);
      }
      send();
    };
    worker.onmessage = ({ data }: MessageEvent<HatPreviewResponse>) => {
      if (stopped || pending?.id !== data.id) return;
      const frame = pending;
      pending = undefined;
      if (!data.image) return fail();
      if (wanted && present(wanted)) return;
      if (frame === wanted || (frame.interactive && wanted?.interactive)) {
        if (
          canvas.width !== data.image.width ||
          canvas.height !== data.image.height
        ) {
          canvas.width = data.image.width;
          canvas.height = data.image.height;
        }
        const ctx = canvas.getContext("2d");
        if (!ctx) return fail();
        ctx.putImageData(data.image, 0, 0);
        canvas.dataset.previewState = "ready";
        canvas.dataset.renderQuality = frame.interactive ? "moving" : "full";
      }
      if (wanted === frame) wanted = undefined;
      send();
    };
    worker.onerror = fail;
    worker.onmessageerror = fail;
    void loadRelief().then((relief) => {
      if (stopped) return;
      post({ chart, relief, folded });
      ready = true;
      send();
      try {
        orbit = createHatOrbit(orbitCanvas);
        if (!orbit) return;
        bakeWorker = new Worker(
          new URL("../lib/hat-preview.worker.ts", import.meta.url),
          { type: "module" },
        );
        const finished = () => {
          bakeWorker?.terminate();
          bakeWorker = undefined;
        };
        bakeWorker.onmessage = ({ data }: MessageEvent<HatPreviewResponse>) => {
          try {
            if (!stopped && data.model && data.image && orbit) {
              orbit.upload(data.model, data.image);
              canvas.dataset.orbitState = "ready";
              if (wanted) present(wanted);
            }
          } finally {
            finished();
          }
        };
        bakeWorker.onerror = finished;
        bakeWorker.postMessage({
          chart,
          relief,
          folded,
          bake: true,
        } satisfies HatPreviewRequest);
      } catch {
        // A browser without working WebGL can still render on the CPU worker.
        orbit?.dispose();
        orbit = null;
      }
    }, fail);
    return () => {
      stopped = true;
      session.current = null;
      worker.terminate();
      bakeWorker?.terminate();
      orbit?.dispose();
      delete canvas.dataset.orbitState;
    };
  }, [active, canvasRef, chart, fallback, folded, loadRelief]);

  useEffect(() => {
    if (active && !fallback) session.current?.({ angle, tilt, interactive });
  }, [active, angle, chart, fallback, folded, interactive, loadRelief, tilt]);
  return active && !fallback;
}
