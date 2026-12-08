import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cableAction,
  defaultDocument,
  hasUnrenderedStitches,
  copyStitchCellColors,
  mirrorStitchLayers,
  paintStitchCells,
  rowStitchMath,
  rowStitchSteps,
  stitchAnchor,
  stitchActionMath,
  stitchActionLabel,
  stitchOption,
  stitchPaletteFromActions,
} from "./chart";
import { chartDocumentSchema, readChartDocument } from "./chart-schema";
import { copySelectionBlock, reduceSelectionEdit } from "./chart-selection";
import { threeGroupCableAction, twoGroupCableAction } from "./cable-cross";
import { stitchPaletteActionSchema } from "./stitch-schema";

test("uneven, purl, and three-group crosses preserve widths, labels, colours and mirrored direction", () => {
  const purlLeft = twoGroupCableAction(2, 1, "l", "p", 18)!;
  const purlRight = twoGroupCableAction(2, 1, "r", "p", 18)!;
  const uneven = twoGroupCableAction(3, 1, "r", "k", 18)!;
  const three = threeGroupCableAction("l");
  const row = defaultDocument.height - 1;
  let chart = {
    ...defaultDocument,
    stitchPalette: [purlLeft, uneven, three],
    stitchColors: { [purlLeft]: "#ff0022" },
  } as typeof defaultDocument;
  chart = paintStitchCells(chart, [[row, 1]], purlLeft);
  chart = paintStitchCells(chart, [[row, 4]], uneven);
  chart = paintStitchCells(chart, [[row, 8]], three);
  const saved = readChartDocument(JSON.parse(JSON.stringify(chart)));
  assert.deepEqual(saved.stitchPalette, [purlLeft, uneven, three]);
  assert.deepEqual(stitchPaletteFromActions(saved.stitchActions), [
    purlLeft,
    uneven,
    three,
  ]);
  assert.equal(saved.stitchColors?.[purlLeft], "#ff0022");
  assert.equal(stitchAnchor(saved.stitchActions?.[row], 12), 8);
  assert.equal(rowStitchSteps(saved, 1).length, chart.width - 9);
  assert.equal(rowStitchMath(saved, 1).change, 0);
  assert.equal(hasUnrenderedStitches(saved), true);
  assert.equal(stitchActionLabel(uneven), "3/1 RC");
  assert.match(
    stitchOption(purlLeft)!.help,
    /Hold 2 stitches in front, purl 1/,
  );
  assert.match(
    stitchOption(purlRight)!.help,
    /Hold 1 stitch in back, knit 2.*purl 1/,
  );
  assert.match(
    stitchOption(three)!.help,
    /Hold the next stitch in back on a second cable needle/,
  );
  const mirrored = mirrorStitchLayers(
    saved.stitchActions!,
    copyStitchCellColors(saved),
  );
  assert.equal(mirrored.stitchActions[row][chart.width - 4], purlRight);
  assert.equal(mirrored.stitchCellColors[row][chart.width - 4], "#ff0022");
  assert.equal(
    mirrored.stitchActions[row][chart.width - 13],
    threeGroupCableAction("r"),
  );
});

test("cross codes reject invalid splits and widths", () => {
  assert.equal(twoGroupCableAction(7, 4, "l", "p", 10), null);
  assert.equal(twoGroupCableAction(1.5, 2, "l", "k", 10), null);
  for (const action of [
    "x02-1-l-p",
    "x0-1-l-k",
    "x200-1-l-k",
    "x212-f",
    "x2-1-l-q",
  ])
    assert.equal(stitchPaletteActionSchema.safeParse(action).success, false);
});

test("custom cable sizes round-trip, count correctly and mirror like the original sizes", () => {
  assert.equal(cableAction(9, "f"), null);
  assert.equal(cableAction(0, "b"), null);
  assert.equal(cableAction(202, "b"), null);
  const cable = cableAction(12, "f")!;
  const row = defaultDocument.height - 1;
  const chart = paintStitchCells(
    { ...defaultDocument, stitchPalette: [cable] },
    [[row, 1]],
    cable,
  );
  const saved = readChartDocument(JSON.parse(JSON.stringify(chart)));
  assert.deepEqual(saved.stitchPalette, ["c12f"]);
  assert.equal(stitchAnchor(saved.stitchActions?.[row], 12), 1);
  assert.equal(rowStitchSteps(saved, 1).length, chart.width - 11);
  assert.deepEqual(stitchActionMath(cable), {
    consumes: 12,
    produces: 12,
    change: 0,
  });
  assert.equal(
    mirrorStitchLayers(saved.stitchActions!, copyStitchCellColors(saved))
      .stitchActions[row][chart.width - 13],
    "c12b",
  );
});

test("a cable occupies its full width and is worked as one step", () => {
  const row = defaultDocument.height - 1;
  const chart = paintStitchCells(
    defaultDocument,
    [
      [row, 1],
      [row, 7],
    ],
    "c6f",
  );
  assert.equal(chartDocumentSchema.safeParse(chart).success, true);
  assert.equal(hasUnrenderedStitches(chart), true);
  assert.equal(rowStitchSteps(chart, 1).length, chart.width - 10);
  assert.deepEqual(rowStitchMath(chart, 1), {
    startingStitches: chart.width,
    endingStitches: chart.width,
    change: 0,
  });
  assert.equal(stitchAnchor(chart.stitchActions?.[row], 5), 1);
  assert.equal(stitchAnchor(chart.stitchActions?.[row], 12), 7);

  const removed = paintStitchCells(
    chart,
    [
      [row, 5],
      [row, 12],
    ],
    "knit",
  );
  assert.equal(hasUnrenderedStitches(removed), false);
  assert.equal(rowStitchSteps(removed, 1).length, chart.width);
});

test("cables that cannot fit are not stamped; adding tools alone does not block a preview", () => {
  const chart = paintStitchCells(
    defaultDocument,
    [[0, defaultDocument.width - 1]],
    "c6b",
  );
  assert.equal(
    hasUnrenderedStitches({ ...chart, stitchPalette: ["c6b", "yo"] }),
    false,
  );
});

test("yarn overs and lace decreases have real stitch counts", () => {
  const row = defaultDocument.height - 1;
  const yo = paintStitchCells(defaultDocument, [[row, 1]], "yo");
  const balanced = paintStitchCells(yo, [[row, 2]], "ssk");
  assert.equal(hasUnrenderedStitches(yo), true);
  assert.equal(rowStitchMath(balanced, 1).change, 0);
  assert.deepEqual(stitchActionMath("yo"), {
    consumes: 0,
    produces: 1,
    change: 1,
  });
  assert.deepEqual(stitchActionMath("k3tog"), {
    consumes: 3,
    produces: 1,
    change: -2,
  });
});

test("mirroring and copying a cable preserve its full stitch width", () => {
  const row = defaultDocument.height - 1;
  const chart = paintStitchCells(defaultDocument, [[row, 2]], "c6f");
  const mirrored = {
    ...chart,
    ...mirrorStitchLayers(chart.stitchActions!, copyStitchCellColors(chart)),
  };
  const crossing = rowStitchSteps(mirrored, 1).find(
    ({ action }) => action === "c6b",
  );
  assert.equal(crossing?.column, chart.width - 2 - 6);
  assert.equal(rowStitchMath(mirrored, 1).endingStitches, chart.width);
  const source = { startRow: row, endRow: row, startColumn: 2, endColumn: 7 };
  const fullCable = copySelectionBlock(chart, source)!;
  const clipped = copySelectionBlock(chart, { ...source, endColumn: 6 })!;
  assert.equal(clipped.stitchActions[0][0], "knit");
  const pasted = reduceSelectionEdit(
    { document: defaultDocument, selection: source },
    { type: "paste", block: fullCable },
  ).document;
  assert.equal(
    rowStitchSteps(pasted, 1).find(({ action }) => action === "c6f")?.column,
    2,
  );
});
