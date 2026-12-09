import type { ChartDocument } from "./chart";

type Source = { chart: ChartDocument; relief: ImageData };
export type StillPreviewRequest =
  | (Source & { kind: "sock"; width: number; height: number })
  | (Source & {
      kind: "sweater";
      photo: ImageData;
      lighting: Uint8ClampedArray;
    });

export type StillPreviewResponse =
  { image: ImageData | null } | { error: true };

/** Null means the platform cannot render this preview off-thread. */
export function requestStillPreview(
  request: StillPreviewRequest,
  signal: AbortSignal,
): Promise<ImageData | null> {
  return new Promise((resolve, reject) => {
    const cancelled = () => new DOMException("Preview cancelled", "AbortError");
    if (signal.aborted) return reject(cancelled());
    let worker: Worker;
    try {
      worker = new Worker(
        new URL("./still-preview.worker.ts", import.meta.url),
        {
          type: "module",
        },
      );
    } catch {
      resolve(null);
      return;
    }
    function cleanup() {
      clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
      worker.terminate();
    }
    function abort() {
      cleanup();
      reject(cancelled());
    }
    function fail() {
      cleanup();
      reject(new Error("Could not render the knitted preview."));
    }
    const timeout = setTimeout(fail, 60000);
    signal.addEventListener("abort", abort, { once: true });
    worker.onmessage = ({ data }: MessageEvent<StillPreviewResponse>) => {
      if ("error" in data) return fail();
      cleanup();
      resolve(data.image);
    };
    worker.onerror = fail;
    worker.onmessageerror = fail;
    try {
      worker.postMessage(request);
    } catch {
      cleanup();
      resolve(null);
    }
  });
}
