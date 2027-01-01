import assert from "node:assert/strict";
import { test } from "node:test";
import { createCells, defaultDocument, type ChartDocument } from "./chart";
import { editChartLine } from "./chart-line-edit";

const chart: ChartDocument = {
  ...defaultDocument,
  width: 3,
  height: 2,
  cells: [
    ["background", "ink", "accent"],
    ["ink", "accent", "background"],
  ],
  stitchActions: [
    ["knit", "purl", "knit"],
    ["ssk", "knit", "knit"],
  ],
  stitchCellColors: [
    [null, "#ffffff", null],
    [null, null, "#123456"],
  ],
  guides: { ...defaultDocument.guides, repeatWidth: 3, repeatHeight: 2 },
};

test("column removal moves yarn, symbols and display overrides together", () => {
  const result = editChartLine(chart, {
    axis: "column",
    number: 1,
    operation: "remove",
  });
  assert.equal(result.width, 2);
  assert.deepEqual(result.cells, [
    ["ink", "accent"],
    ["accent", "background"],
  ]);
  assert.deepEqual(result.stitchActions, [
    ["purl", "knit"],
    ["knit", "knit"],
  ]);
  assert.deepEqual(result.stitchCellColors, [
    ["#ffffff", null],
    [null, "#123456"],
  ]);
  assert.equal(result.guides.repeatWidth, 2);
  assert.equal(chart.cells[0][0], "background");
});

test("row numbering is bottom-up and insertions add a blank row or column", () => {
  const top = editChartLine(chart, {
    axis: "row",
    number: 2,
    operation: "before",
  });
  assert.deepEqual(top.cells, [
    ["background", "background", "background"],
    ...chart.cells,
  ]);
  const bottom = editChartLine(chart, {
    axis: "row",
    number: 1,
    operation: "after",
  });
  assert.deepEqual(bottom.stitchActions?.at(-1), ["knit", "knit", "knit"]);
  assert.deepEqual(bottom.stitchCellColors?.at(-1), [null, null, null]);
  assert.deepEqual(
    editChartLine(chart, { axis: "row", number: 1, operation: "remove" }).cells,
    [chart.cells[0]],
  );
  assert.deepEqual(
    editChartLine(chart, { axis: "column", number: 3, operation: "after" })
      .cells[0],
    [...chart.cells[0], "background"],
  );
});

test("can move a complete cable but cannot insert or remove a column through it", () => {
  const cable: ChartDocument = {
    ...chart,
    width: 6,
    cells: createCells(6, 2, "background"),
    stitchActions: [
      ["knit", "c4f", "knit", "knit", "knit", "knit"],
      ["knit", "knit", "knit", "knit", "knit", "knit"],
    ],
  };
  assert.throws(
    () =>
      editChartLine(cable, { axis: "column", number: 2, operation: "after" }),
    /split a cable/,
  );
  assert.throws(
    () =>
      editChartLine(cable, { axis: "column", number: 5, operation: "remove" }),
    /split a cable/,
  );
  assert.equal(
    editChartLine(cable, { axis: "column", number: 1, operation: "remove" })
      .stitchActions?.[0][0],
    "c4f",
  );
  assert.equal(
    editChartLine(cable, { axis: "row", number: 2, operation: "remove" })
      .height,
    1,
  );
  assert.throws(
    () => editChartLine(chart, { axis: "row", number: 0, operation: "remove" }),
    /number/,
  );
});
