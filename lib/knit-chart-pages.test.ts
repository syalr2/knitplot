import assert from "node:assert/strict";
import { test } from "node:test";
import { createCells, defaultDocument, paintStitchCells } from "./chart";
import { knitChartPages } from "./knit-chart-pages";

function chart(width: number) {
  return {
    ...defaultDocument,
    width,
    height: 2,
    cells: createCells(width, 2, defaultDocument.palette[0].id),
  };
}

test("the closest balanced split moves away from a cable, with one step for its entire span", () => {
  const document = paintStitchCells(chart(97), [[1, 48]], "c4f");
  const pages = knitChartPages(document, 50)!;
  assert.deepEqual(
    pages.map(({ start, end }) => [start, end]),
    [
      [0, 48],
      [48, 97],
    ],
  );
  const right = pages[1].rows[0];
  assert.equal(right.steps.length, 46);
  assert.equal(right.steps.at(-1)?.sourceStep, 46);
  for (let c = 0; c < 4; c++)
    assert.equal(right.atColumn.get(c), right.atColumn.get(0));
  assert.equal(pages[0].rows[0].steps[0].sourceStep, 47);
});

test("it adds a section when no two-section split satisfies the maximum", () => {
  const document = paintStitchCells(chart(97), [[1, 46]], "c6f");
  const pages = knitChartPages(document, 50)!;
  assert.equal(pages.length, 3);
  assert.ok(pages.every(({ start, end }) => end - start <= 50));
  assert.ok(pages.some(({ start, end }) => start <= 46 && end >= 52));
});

test("overlapping cables across rows can force one wider section or prevent any split", () => {
  const document = paintStitchCells(
    paintStitchCells(chart(100), [[1, 10]], "c40f"),
    [[0, 30]],
    "c40b",
  );
  const pages = knitChartPages(document, 50)!;
  assert.ok(pages.some(({ start, end }) => start === 10 && end === 70));
  const fullWidth = paintStitchCells(chart(60), [[1, 0]], "c60f");
  assert.equal(knitChartPages(fullWidth, 50), null);
});
