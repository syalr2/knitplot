import type { ChartDocument } from "./chart";
import { renderHatPhoto, type HatOrbitModel } from "./hat-photo";

export type HatPreviewFrame = {
  id: number;
  width: number;
  height: number;
  angle: number;
  tilt: number;
  interactive: boolean;
};
export type HatPreviewRequest =
  | { chart: ChartDocument; relief: ImageData; folded: boolean; bake?: boolean }
  | HatPreviewFrame;
export type HatPreviewResponse = {
  id: number;
  image?: ImageData;
  model?: HatOrbitModel;
};

let model: Extract<HatPreviewRequest, { chart: ChartDocument }> | undefined;
const worker = self as unknown as {
  onmessage: ((event: MessageEvent<HatPreviewRequest>) => void) | null;
  postMessage: (
    response: HatPreviewResponse,
    transfer?: Transferable[],
  ) => void;
};

worker.onmessage = ({ data }) => {
  if ("chart" in data) {
    model = data;
    if (data.bake) {
      try {
        let mesh: HatOrbitModel | undefined;
        renderHatPhoto(
          {
            canvas: { width: 1024, height: 1024 },
            createImageData: (w, h) => new ImageData(w, h),
            putImageData: (image) =>
              worker.postMessage({ id: 0, image, model: mesh }, [
                image.data.buffer,
              ]),
          },
          data.relief,
          data.chart,
          0,
          data.folded,
          "side",
          [],
          undefined,
          true,
          (geometry) => {
            mesh = geometry;
          },
        );
      } catch {
        worker.postMessage({ id: 0 });
      }
    }
    return;
  }
  if (!model) return;
  try {
    const { id, width, height, angle, tilt, interactive } = data;
    renderHatPhoto(
      {
        canvas: { width, height },
        createImageData: (w, h) => new ImageData(w, h),
        putImageData: (image) =>
          worker.postMessage({ id, image }, [image.data.buffer]),
      },
      model.relief,
      model.chart,
      angle,
      model.folded,
      "side",
      [],
      tilt,
      interactive,
    );
  } catch {
    worker.postMessage({ id: data.id });
  }
};
