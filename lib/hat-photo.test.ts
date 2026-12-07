import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createGarmentChart,
  hatCrownPlan,
  type CrownStyle,
} from "./garment-studio";
import { hatDrawThroughRelief, renderHatPhoto } from "./hat-photo";
import type { ChartDocument } from "./chart";

function render(
  chart: ChartDocument,
  tilt: number,
  { width = 112, height = 104, folded = true, interactive = false } = {},
) {
  let output: Uint8ClampedArray | undefined;
  const fakeCanvas = {
    canvas: { width, height },
    createImageData: (w: number, h: number) => ({
      width: w,
      height: h,
      data: new Uint8ClampedArray(w * h * 4),
    }),
    putImageData: (image: ImageData) => {
      output = image.data;
    },
  } as unknown as CanvasRenderingContext2D;
  const relief = {
    width: 256,
    height: 256,
    data: Uint8ClampedArray.from(
      { length: 256 * 256 * 4 },
      (_, i) => ((i * 23) % 111) + 66,
    ),
  } as ImageData;
  renderHatPhoto(
    fakeCanvas,
    relief,
    chart,
    Math.PI / 4,
    folded,
    "side",
    [],
    tilt,
    interactive,
  );
  assert.ok(output?.some((value, i) => i % 4 === 3 && value > 0));
  return output;
}

test("folded brim joins the body with a visible cuff and no transparent ring overhead", () => {
  const width = 336;
  const height = 324;
  const chart = createGarmentChart(
    {
      kind: "hat",
      repeats: 8,
      brim: "solid",
      brimYarn: "accent",
      brimRib: "2x2",
      trimRounds: 15,
      footLength: 24,
      heel: "short-row",
      crownStyle: "spiral",
    },
    14,
    38,
    22,
    30,
  );
  for (const tilt of [1.42, Math.PI / 2]) {
    for (const interactive of [false, true]) {
      const raster = render(chart, tilt, { width, height, interactive })!;
      for (const y of [height / 2 - 2, height / 2, height / 2 + 2]) {
        const indices = Array.from(
          { length: width },
          (_, x) => 4 * (y * width + x),
        );
        const first = indices.findIndex((i) => raster[i + 3] === 255);
        const last = indices.findLastIndex((i) => raster[i + 3] === 255);
        assert.ok(first >= 0 && last > first);
        assert.ok(
          indices.slice(first, last + 1).every((i) => raster[i + 3] === 255),
        );
        const isBrim = (i: number) => raster[i + 2] > raster[i];
        assert.ok(indices.slice(first, first + 3).every(isBrim));
        assert.ok(indices.slice(last - 2, last + 1).every(isBrim));
      }
    }
  }
});

test("matching preset and manual crown schedules yield pixel-identical previews", () => {
  const styles: [CrownStyle, number | undefined][] = [
    ["spiral", undefined],
    ["spiral", 0],
    ["spiral", 1],
    ["spiral", 2],
    ["spiral", 3],
    ["paired", undefined],
    ["centred", undefined],
  ];
  for (const [crownStyle, pace] of styles) {
    const chart = createGarmentChart(
      {
        kind: "hat",
        repeats: 8,
        brim: "solid",
        brimYarn: "accent",
        brimRib: "2x2",
        trimRounds: 15,
        footLength: 24,
        heel: "short-row",
        crownStyle,
        spiralPlainRounds: pace,
      },
      14,
      38,
      22,
      30,
    );
    const spec = chart.garment!;
    const plan = hatCrownPlan(spec, 112);
    // Paint actual crown stitches so this checks relief and yarn mapping,
    // not only the silhouette mask.
    spec.crownColours = plan.counts
      .slice(1)
      .map((live, row) =>
        Array.from({ length: live }, (_, column) =>
          (column + row) % 7 < 2 ? "ink" : "background",
        ),
      );
    const manual = {
      ...chart,
      garment: {
        ...spec,
        spiralPlainRounds: undefined,
        crownDecreaseRounds: [...plan.decreaseRounds],
      },
    };
    for (const tilt of [0.22, 1.35])
      assert.deepEqual(
        render(chart, tilt),
        render(manual, tilt),
        crownStyle + ":" + pace,
      );
  }
});

test("the draw-through has crossing relief and does not extend beyond neighbouring loops", () => {
  const centre = hatDrawThroughRelief(0, 0);
  const thread = hatDrawThroughRelief(0.2, 0.33);
  const far = hatDrawThroughRelief(1.6, 1.6);
  assert.ok(thread.cover > centre.cover);
  assert.ok(far.cover < 0.001);
});

test("all styles render a rotated crown at both cast-on limits and with an uneven schedule", () => {
  for (const crownStyle of ["spiral", "paired", "centred"] as const) {
    for (const [stitches, gauge, rowGauge, width] of [
      [24, 6, 9, 6],
      [144, 28, 38, 18],
      [256, 47, 63, 32],
    ]) {
      const chart = createGarmentChart(
        {
          kind: "hat",
          repeats: stitches / width,
          brim: "solid",
          brimYarn: "accent",
          brimRib: "2x2",
          trimRounds: Math.ceil(rowGauge / 2.5),
          footLength: 24,
          heel: "short-row",
          crownStyle,
        },
        width,
        Math.ceil(rowGauge * 1.3),
        gauge,
        rowGauge,
      );
      const plan = hatCrownPlan(chart.garment!, stitches);
      let course = 0;
      chart.garment!.crownDecreaseRounds = plan.decreaseRounds.map((_, i) => {
        course += i % 3 === 0 ? 1 : i % 3 === 1 ? 4 : 2;
        return course;
      });
      chart.garment!.crownStartOffset = Math.floor(plan.width / 2);
      assert.equal(
        hatCrownPlan(chart.garment!, stitches).placementError,
        undefined,
      );
      render(chart, 1.35);
    }
  }
});
