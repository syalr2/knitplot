import type { ChartDocument } from "./chart";
import { garmentChartLayout, hatCrown } from "./garment-studio";
import { renderSockPhoto } from "./sock-photo";
import {
  createStitchReliefSampler,
  swatchReliefContrast,
} from "./stitch-relief";
export {
  fitSockPreviewRounds,
  sockHeelPatch,
  sockPreviewGeometry,
  sockPreviewHeelAnchor,
} from "./sock-photo";

type RGB = readonly [number, number, number];
const tau = 2 * Math.PI;
const clamp = (n: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, n));
const wrap = (n: number, size: number) => ((n % size) + size) % size;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
// A knitted colour boundary follows the loop rather than a horizontal
// pixel-art edge. Keep the stitch count and direction unchanged.
function loopRound(course: number, column: number) {
  const across = Math.abs(wrap(column, 1) - 0.5);
  return Math.floor(course + 0.23 - 0.92 * across);
}
const ease = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
const rgb = (hex: string): RGB =>
  [1, 3, 5].map((i) =>
    Number.parseInt(hex.slice(i, i + 2), 16),
  ) as unknown as RGB;

export function hatCrownProfile(progress: number, remaining: number) {
  const dome = Math.max(0, 1 - clamp(progress) ** 2.65) ** 0.44;
  // Decreases still affect the outline, but the fabric does not collapse
  // straight to the live-stitch circumference at each round.
  return dome * (0.88 + 0.12 * Math.sqrt(clamp(remaining)));
}

export function renderGarmentPhoto(
  ctx: CanvasRenderingContext2D,
  relief: ImageData,
  chart: ChartDocument,
  angle: number,
  showBrim: boolean,
) {
  if (chart.garment?.kind !== "hat") return renderSockPhoto(ctx, relief, chart);

  const layout = garmentChartLayout(chart);
  if (!layout?.valid) return;
  const { settings, stitches, bodyRows, brimRows, rowGauge, stitchGauge } =
    layout;
  const { width, height } = ctx.canvas;
  const px = width / 560;
  const colors = new Map(chart.palette.map(({ id, hex }) => [id, rgb(hex)]));
  const main = rgb(chart.palette[0].hex);
  const brim = colors.get(settings.brimYarn) ?? main;

  const stitch = (round: number, col: number) =>
    colors.get(chart.cells[round]?.[wrap(Math.floor(col), chart.width)]) ??
    main;
  const sample = createStitchReliefSampler(relief);

  ctx.clearRect(0, 0, width, height);
  const raster = ctx.createImageData(width, height);
  const output = raster.data;
  const crown = hatCrown(stitches, settings.crownStyle);
  const trim = !showBrim || settings.brim === "none" ? 0 : settings.trimRounds;

  const hatRounds = bodyRows + (crown?.rounds ?? 0) + trim;
  const nativeRadius = clamp(154 + (layout.finished - 50) * 1.7, 125, 176);
  const nativeHeight = clamp(
    (nativeRadius * tau * hatRounds * stitchGauge) / (stitches * rowGauge),
    150,
    1100,
  );
  const hatScale = Math.min(1, 442 / nativeHeight);
  const radius0 = nativeRadius * hatScale;
  const height0 = nativeHeight * hatScale;
  const brimRatio = trim / (bodyRows + (crown?.rounds ?? 0) + trim);
  const crownRatio =
    (crown?.rounds ?? 0) / (bodyRows + (crown?.rounds ?? 0) + trim);
  const hatBottom = (height / px + height0) / 2 - 5;

  function hatRadius(v: number, x: number) {
    const start = clamp(1 - crownRatio * 1.16, 0.35, 0.84);
    const t = clamp((v - start) / (1 - start));
    const progress = crown
      ? clamp((v - (1 - crownRatio)) / crownRatio) * crown.rounds
      : 0;
    const round = Math.floor(progress);
    const remaining = crown
      ? mix(
          crown.counts[round],
          crown.counts[Math.min(round + 1, crown.rounds)],
          progress - round,
        ) / stitches
      : 1;
    const taper = hatCrownProfile(t, remaining);
    const roll =
      trim && v < brimRatio
        ? 1.022 + 0.017 * Math.sin(Math.PI * clamp(v / brimRatio))
        : 1;
    return radius0 * taper * roll * (1 + 0.012 * Math.sin(v * 13 + x * 0.016));
  }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const sx = x / px,
        sy = y / px;
      let alpha = 1,
        yarn = main,
        column = 0,
        course = 0,
        light = 1,
        rib = 0;

      const dx = sx - 280;
      let v = (hatBottom - sy) / height0;
      if (v < -0.16 || v >= 1.008 || Math.abs(dx) > radius0 * 1.08) continue;
      // Invert the modest viewing tilt before sampling the stitch grid.
      let radius = hatRadius(v, dx);
      for (let k = 0; k < 3; k++) {
        const depth = Math.sqrt(Math.max(0, radius * radius - dx * dx));
        v = (hatBottom + depth * 0.15 - sy) / height0;
        radius = hatRadius(v, dx);
      }
      alpha = clamp(
        Math.min(radius - Math.abs(dx), v * height0, (1 - v) * height0) * px +
          0.45,
      );
      if (!alpha || !radius) continue;
      const lateral = clamp(dx / radius, -1, 1);
      const front = Math.sqrt(Math.max(0, 1 - lateral * lateral));
      const radial = (Math.asin(lateral) + angle) / tau;
      const bodyV = clamp(
        (v - brimRatio) / Math.max(0.03, 1 - brimRatio - crownRatio),
      );
      const onBrim = trim > 0 && v < brimRatio;
      const onCrown = v > 1 - crownRatio;
      const crownV = clamp((v - (1 - crownRatio)) / Math.max(0.01, crownRatio));
      const columns =
        onCrown && crown
          ? crown.counts[
              Math.min(crown.rounds, Math.floor(crownV * crown.rounds))
            ]
          : stitches;
      column = columns * radial;
      if (onBrim) {
        course = clamp(v / brimRatio) * trim;
        yarn = brimRows
          ? stitch(
              chart.height -
                1 -
                clamp(loopRound(course, column), 0, brimRows - 1),
              column,
            )
          : brim;
        rib =
          brimRows || settings.brimRib === "stockinette"
            ? 0
            : settings.brimRib === "2x2"
              ? 2
              : 1;
      } else if (onCrown) {
        course = trim + bodyRows + crownV * (crown?.rounds ?? 0);
      } else {
        course = trim + bodyV * bodyRows;
        yarn = stitch(
          bodyRows -
            1 -
            clamp(loopRound(bodyV * bodyRows, column), 0, bodyRows - 1),
          column,
        );
      }
      light =
        0.75 +
        0.26 * front -
        0.13 * lateral +
        0.13 * Math.sin(crownV * 2.3) * front;
      if (onCrown && crown) {
        const phase = radial * tau * crown.wedges;
        const direction =
          settings.crownStyle === "paired"
            ? 0
            : settings.crownStyle === "centred"
              ? Math.PI
              : crownV * 1.7;
        const fold = Math.max(0, Math.cos(phase + direction));
        light -=
          (settings.crownStyle === "centred" ? 0.095 : 0.07) *
          fold ** 6 *
          ease(crownV) *
          front;
      }
      if (trim)
        light -= onBrim
          ? 0.08 * Math.exp(-(((brimRatio - v) * 75) ** 2))
          : 0.1 * Math.exp(-(((v - brimRatio) * 70) ** 2));

      const contrast = swatchReliefContrast(...yarn);
      const fibre = (sample(column, course) - 127) * (0.65 + 0.35 * contrast);

      if (rib) {
        const channel = (1 - Math.cos((column * Math.PI) / rib)) / 2;
        light *= 0.74 + 0.27 * channel ** 0.52;
      }

      for (let channel = 0; channel < 3; channel++)
        output[i + channel] =
          yarn[channel] * (light + fibre * 0.0074) + Math.max(0, fibre) * 0.2;
      output[i + 3] = 255 * alpha;
    }
  ctx.putImageData(raster, 0, 0);
}
