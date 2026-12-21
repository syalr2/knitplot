import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultDocument } from "./chart";
import {
  canPlaceYokeChartBesidePreview,
  isTallNarrowChart,
} from "./compact-chart";

test("yoke charts wider than the old 32-column limit can share space with a preview", () => {
  const chart = {
    ...defaultDocument,
    width: 48,
    height: 80,
    gaugeStitches: 22,
    gaugeRows: 30,
  };
  assert.equal(isTallNarrowChart(chart), false);
  assert.equal(canPlaceYokeChartBesidePreview(chart), true);
  assert.equal(canPlaceYokeChartBesidePreview(chart, true), false);
});
test("displayed aspect ratio includes gauge and sideways orientation", () => {
  const chart = {
    ...defaultDocument,
    width: 90,
    height: 30,
    gaugeStitches: 20,
    gaugeRows: 28,
  };
  assert.equal(canPlaceYokeChartBesidePreview(chart), false);
  assert.equal(canPlaceYokeChartBesidePreview(chart, true), true);
  assert.equal(
    canPlaceYokeChartBesidePreview({ ...chart, width: 30, height: 40 }),
    true,
  );
});
