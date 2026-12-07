import type { ChartDocument } from "./chart";
import { renderHatPhoto, type HatPhotoView } from "./hat-photo";
import { renderSockPhoto } from "./sock-photo";

export {
  fitSockPreviewRounds,
  sockHeelPatch,
  sockPreviewGeometry,
  sockPreviewHeelAnchor,
} from "./sock-photo";

export function hatCrownProfile(progress: number, remaining: number) {
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const dome = Math.max(0, 1 - clamp(progress) ** 2.65) ** 0.44;
  return dome * (0.88 + 0.12 * Math.sqrt(clamp(remaining)));
}

export function renderGarmentPhoto(
  ctx: CanvasRenderingContext2D,
  relief: ImageData,
  chart: ChartDocument,
  angle: number,
  showBrim: boolean,
  hatView: HatPhotoView = "side",
  hatTilt?: number,
  hatInteractive = false,
) {
  return chart.garment?.kind === "hat"
    ? renderHatPhoto(
        ctx,
        relief,
        chart,
        angle,
        showBrim,
        hatView,
        [],
        hatTilt,
        hatInteractive,
      )
    : renderSockPhoto(ctx, relief, chart);
}
