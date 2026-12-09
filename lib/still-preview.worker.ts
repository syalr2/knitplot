import { renderSockPhoto } from "./sock-photo";
import { renderSweaterPhoto } from "./yoke-photo-preview";
import type {
  StillPreviewRequest,
  StillPreviewResponse,
} from "./still-preview-request";

const worker = self as unknown as {
  onmessage: ((event: MessageEvent<StillPreviewRequest>) => void) | null;
  postMessage: (
    response: StillPreviewResponse,
    transfer?: Transferable[],
  ) => void;
};

worker.onmessage = ({ data }) => {
  try {
    let image: ImageData;
    if (data.kind === "sock") {
      const context =
        typeof OffscreenCanvas !== "undefined" && typeof Path2D !== "undefined"
          ? new OffscreenCanvas(data.width, data.height).getContext("2d", {
              willReadFrequently: true,
            })
          : null;
      if (!context) return worker.postMessage({ image: null });
      renderSockPhoto(context, data.relief, data.chart);
      image = context.getImageData(0, 0, data.width, data.height);
    } else {
      image = data.photo;
      renderSweaterPhoto(image, data.lighting, data.relief, data.chart);
    }
    worker.postMessage({ image }, [image.data.buffer]);
  } catch {
    worker.postMessage({ error: true });
  }
};
