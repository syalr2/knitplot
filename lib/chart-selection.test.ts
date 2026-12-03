import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cloneDocument,
  createStitchActions,
  defaultDocument,
  stitchFillTargets,
  yarnFillTargets,
  type ChartDocument,
  type CellSelection,
} from "./chart";
import {
  copySelectionBlock,
  reduceSelectionEdit,
  canRotateSelection,
} from "./chart-selection";
import { selectChartElement } from "./chart-element-selection";
import {
  copyChartSelection,
  pasteChartSelection,
  yarnOnlyClipboard,
} from "./chart-clipboard";

test("yoke clipboard keeps gaps transparent and leaves the destination stitch symbols alone", () => {
  const source = cloneDocument(defaultDocument);
  source.cells[0][0] = source.palette[1].id;
  source.stitchActions = createStitchActions(source.width, source.height);
  source.stitchActions[0][0] = "m1l";
  source.stitchActions[0][1] = "no-stitch";
  const area = { startRow: 0, endRow: 0, startColumn: 0, endColumn: 1 };
  const clip = yarnOnlyClipboard(copyChartSelection(source, area, "yoke")!);
  const target = cloneDocument(defaultDocument);
  target.cells[0][1] = target.palette[1].id;
  target.stitchActions = createStitchActions(target.width, target.height);
  target.stitchActions[0][0] = "purl";
  const result = pasteChartSelection(target, null, "sock", clip);
  assert.deepEqual(result.document.cells[0].slice(0, 2), [
    target.palette[1].id,
    target.palette[1].id,
  ]);
  assert.deepEqual(result.document.stitchActions, target.stitchActions);
  assert.deepEqual(result.selection?.mask, [[true, false]]);
});

test("row section fill stops at other yarns or gaps and never spreads above or below", () => {
  const doc = cloneDocument(defaultDocument);
  const [main, contrast] = doc.palette;
  doc.cells[2][2] = contrast.id;
  doc.stitchActions = createStitchActions(doc.width, doc.height);
  doc.stitchActions[2][5] = "no-stitch";
  const expected = [
    [2, 3],
    [2, 4],
  ];
  assert.deepEqual(yarnFillTargets(doc, 2, 3, true), expected);
  assert.deepEqual(stitchFillTargets(doc, 2, 3, true), expected);
  assert.ok(yarnFillTargets(doc, 2, 3).some(([r, c]) => r === 1 && c === 3));
  assert.equal(doc.cells[2][4], main.id);
});

function fixture(): ChartDocument {
  const doc = cloneDocument(defaultDocument);
  return {
    ...doc,
    width: 4,
    height: 3,
    cells: [
      ["a", "b", "c", "d"],
      ["e", "f", "g", "h"],
      ["i", "j", "k", "l"],
    ],
    palette: [
      { id: "background", hex: "#ffffff" },
      ..."abcdefghijkl".split("").map((id) => ({ id, hex: "#123456" })),
    ],
    stitchActions: [
      ["m1l", "purl", "knit", "knit"],
      ["ssk", "k2tog", "knit", "knit"],
      ["knit", "knit", "knit", "knit"],
    ],
    stitchCellColors: [
      ["#112233", "#445566", null, null],
      ["#778899", null, null, null],
      [null, null, null, null],
    ],
  };
}
const square: CellSelection = {
  startRow: 0,
  endRow: 1,
  startColumn: 0,
  endColumn: 1,
};

function motif() {
  const doc = fixture();
  doc.palette[1] = { ...doc.palette[1], hex: "#a13344", name: "Berry" };
  doc.cells = [
    ["a", "background", "background", "background"],
    ["background", "e", "background", "background"],
    ["background", "background", "background", "g"],
  ];
  return doc;
}

test("element selection follows connected colours and leaves gaps and other motifs alone", () => {
  const doc = motif();
  const selection = selectChartElement(doc, 0, 0)!;
  const mask = [
    [true, false],
    [false, true],
  ];
  assert.deepEqual(selection, { ...square, mask });
  assert.equal(selectChartElement(doc, 0, 1), null);
  assert.deepEqual(copySelectionBlock(doc, selection)?.mask, mask);
  const next = reduceSelectionEdit(
    { document: doc, selection },
    { type: "cut" },
  );
  assert.deepEqual(next.document.cells, [
    ["background", "background", "background", "background"],
    ["background", "background", "background", "background"],
    ["background", "background", "background", "g"],
  ]);
  assert.equal(next.document.stitchActions?.[0][1], "purl");
  const rotated = reduceSelectionEdit(
    { document: doc, selection },
    { type: "transform", transform: "rotate" },
  );
  assert.deepEqual(rotated.selection?.mask, [
    [false, true],
    [true, false],
  ]);
  assert.equal(rotated.document.stitchActions?.[0][1], "m1l");
});

test("cross-chart paste remaps yarns, preserves stitch dimensions and leaves gaps transparent", () => {
  const doc = motif();
  const clip = copyChartSelection(
    doc,
    selectChartElement(doc, 0, 0),
    "source",
  )!;
  const target = cloneDocument(defaultDocument);
  // Same ID as the source, different hex. Another source hex already exists.
  target.palette = [
    { id: "background", hex: "#eeeeee" },
    { id: "a", hex: "#123456" },
  ];
  target.gaugeStitches = 15;
  target.gaugeRows = 30;
  const anchor = { startRow: 1, endRow: 1, startColumn: 2, endColumn: 2 };
  const next = pasteChartSelection(target, anchor, "target", clip);
  assert.equal(next.document.palette.length, 3);
  assert.equal(next.document.palette[2].name, "Berry");
  assert.equal(next.document.cells[1][2], next.document.palette[2].id);
  assert.equal(next.document.cells[2][3], "a");
  assert.equal(next.document.cells[1][3], target.cells[1][3]);
  assert.equal(next.document.cells[2][2], target.cells[2][2]);
  assert.equal(next.document.stitchActions?.[1][2], "m1l");
  assert.equal(next.document.stitchCellColors?.[1][2], "#112233");
  assert.equal(next.document.gaugeStitches, 15);
  assert.deepEqual(next.selection?.mask, [
    [true, false],
    [false, true],
  ]);
  const replacement = pasteChartSelection(target, anchor, "source", clip);
  assert.equal(
    replacement.document.cells[1][2],
    replacement.document.palette[2].id,
  );
  assert.equal(
    replacement.document.palette[2].hex,
    next.document.palette[2].hex,
  );
  assert.throws(
    () =>
      pasteChartSelection(
        target,
        {
          startRow: 0,
          endRow: 0,
          startColumn: target.width - 1,
          endColumn: target.width - 1,
        },
        "target",
        clip,
      ),
    /won’t fit/,
  );
  const full = {
    ...target,
    palette: [
      ...target.palette,
      ...Array.from({ length: 18 }, (_, i) => ({
        id: `extra-${i}`,
        hex: "#ffffff",
      })),
    ],
  };
  assert.throws(
    () => pasteChartSelection(full, anchor, "target", clip),
    /exceed 20/,
  );
  assert.equal(full.palette.length, 20);
});

test("a painted backdrop is excluded even in interior gaps and restored when moving", () => {
  const source = cloneDocument(defaultDocument);
  const [white, ink, red] = source.palette.map(({ id }) => id);
  source.cells = source.cells.map((row) => row.map(() => red));
  source.cells[1][1] = ink;
  source.cells[1][2] = white;
  source.cells[2][1] = ink;
  const selection = selectChartElement(source, 1, 1)!;
  assert.deepEqual(selection.mask, [
    [true, true],
    [true, false],
  ]);
  assert.equal(selectChartElement(source, 2, 2), null);
  const moved = reduceSelectionEdit(
    { document: source, selection },
    { type: "move", rows: 0, columns: 3 },
  );
  assert.equal(moved.document.cells[1][1], red);
  assert.equal(moved.document.cells[1][2], red);
  const target = cloneDocument(defaultDocument);
  target.palette = [{ id: white, hex: "#111111" }, source.palette[1]];
  const pasted = pasteChartSelection(
    target,
    null,
    "target",
    copyChartSelection(source, selection, "source")!,
  );
  assert.equal(pasted.document.cells[1][1], white);
  assert.equal(
    pasted.document.palette.some(({ hex }) => hex === source.palette[2].hex),
    false,
  );
});

test("resizing a motif keeps its gaps transparent and leaves stitch symbols in place", () => {
  const document = cloneDocument(defaultDocument);
  const [background, ink, accent] = document.palette;
  document.cells[0][0] = ink.id;
  document.cells[0][1] = ink.id;
  document.cells[1][0] = ink.id;
  document.cells[3][3] = accent.id;
  document.stitchActions = createStitchActions(document.width, document.height);
  document.stitchActions[0][0] = "m1l";
  document.stitchActions[3][0] = "purl";
  const selection = selectChartElement(document, 0, 0);
  const result = reduceSelectionEdit(
    { document, selection },
    { type: "resize", width: 4, height: 4 },
  );
  assert.deepEqual(result.document.cells[3].slice(0, 4), [
    ink.id,
    ink.id,
    background.id,
    accent.id,
  ]);
  assert.deepEqual(result.selection?.mask?.[3], [true, true, false, false]);
  assert.deepEqual(result.document.stitchActions, document.stitchActions);
  assert.equal(result.document.width, document.width);
  assert.equal(result.document.height, document.height);
  document.stitchActions[3][0] = "no-stitch";
  assert.throws(
    () =>
      reduceSelectionEdit(
        { document, selection },
        { type: "resize", width: 4, height: 4 },
      ),
    /no-stitch/,
  );
});
function frozenState(selection: CellSelection | null = square) {
  const state = { document: fixture(), selection };
  function freeze(value: unknown) {
    if (value && typeof value === "object") {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
  }
  freeze(state);
  return state;
}
test("copy normalizes reverse drags and copies all three layers independently", () => {
  const doc = fixture();
  const block = copySelectionBlock(doc, {
    startRow: 1,
    endRow: 0,
    startColumn: 1,
    endColumn: 0,
  })!;
  assert.deepEqual(block.cells, [
    ["a", "b"],
    ["e", "f"],
  ]);
  assert.deepEqual(block.stitchActions, [
    ["m1l", "purl"],
    ["ssk", "k2tog"],
  ]);
  block.cells[0][0] = "changed";
  block.stitchActions[0][0] = "knit";
  block.stitchCellColors[0][0] = null;
  assert.equal(doc.cells[0][0], "a");
  assert.equal(doc.stitchActions![0][0], "m1l");
  assert.equal(doc.stitchCellColors![0][0], "#112233");
});
test("cut clears yarn, symbols and display overrides without moving the selection", () => {
  const state = frozenState();
  const next = reduceSelectionEdit(state, { type: "cut" });
  assert.deepEqual(next.document.cells, [
    ["background", "background", "c", "d"],
    ["background", "background", "g", "h"],
    ["i", "j", "k", "l"],
  ]);
  assert.equal(next.document.stitchActions, undefined);
  assert.equal(next.document.stitchCellColors![0][0], null);
  assert.deepEqual(next.selection, square);
});
test("paste clips at chart edges and carries symbols and display overrides", () => {
  const doc = fixture();
  const block = copySelectionBlock(doc, square)!;
  const state = frozenState({
    startRow: 2,
    endRow: 2,
    startColumn: 3,
    endColumn: 3,
  });
  const next = reduceSelectionEdit(state, { type: "paste", block });
  assert.equal(next.document.cells[2][3], "a");
  assert.equal(next.document.stitchActions![2][3], "m1l");
  assert.equal(next.document.stitchCellColors![2][3], "#112233");
  assert.deepEqual(next.selection, state.selection);
  assert.equal(next.document.cells[1][3], "h");
});
test("paste without a selection starts at the top-left", () => {
  const block = copySelectionBlock(fixture(), {
    startRow: 2,
    endRow: 2,
    startColumn: 2,
    endColumn: 3,
  })!;
  const next = reduceSelectionEdit(frozenState(null), { type: "paste", block });
  assert.deepEqual(next.document.cells[0], ["k", "l", "c", "d"]);
  assert.deepEqual(next.selection, {
    startRow: 0,
    endRow: 0,
    startColumn: 0,
    endColumn: 1,
  });
});
test("overlapping moves use an intact source block, leaving only vacated cells blank", () => {
  const next = reduceSelectionEdit(frozenState(), {
    type: "move",
    rows: 0,
    columns: 1,
  });
  assert.deepEqual(next.document.cells[0], ["background", "a", "b", "d"]);
  assert.deepEqual(next.document.stitchActions![0], [
    "knit",
    "m1l",
    "purl",
    "knit",
  ]);
  assert.deepEqual(next.document.stitchCellColors![0], [
    null,
    "#112233",
    "#445566",
    null,
  ]);
  assert.deepEqual(next.selection, {
    startRow: 0,
    endRow: 1,
    startColumn: 1,
    endColumn: 2,
  });
});
test("out-of-bounds moves and missing selections are no-ops", () => {
  const state = frozenState();
  assert.equal(
    reduceSelectionEdit(state, { type: "move", rows: -1, columns: 0 }),
    state,
  );
  const empty = frozenState(null);
  assert.equal(reduceSelectionEdit(empty, { type: "cut" }), empty);
});
for (const transform of ["horizontal", "vertical"] as const) {
  test(`${transform} flip reorders every layer without changing stitch meanings`, () => {
    const next = reduceSelectionEdit(frozenState(), {
      type: "transform",
      transform,
    });
    assert.equal(
      next.document.cells[0][0],
      transform === "horizontal" ? "b" : "e",
    );
    assert.equal(
      next.document.stitchActions![0][0],
      transform === "horizontal" ? "purl" : "ssk",
    );
    assert.equal(
      next.document.stitchCellColors![0][0],
      transform === "horizontal" ? "#445566" : "#778899",
    );
    assert.equal(next.document.cells[2][3], "l");
  });
}
test("rectangular rotation clears the old footprint and updates selection dimensions", () => {
  const selection = { startRow: 0, endRow: 1, startColumn: 0, endColumn: 2 };
  assert.equal(canRotateSelection(fixture(), selection), true);
  const next = reduceSelectionEdit(frozenState(selection), {
    type: "transform",
    transform: "rotate",
  });
  assert.deepEqual(next.document.cells, [
    ["e", "a", "background", "d"],
    ["f", "b", "background", "h"],
    ["g", "c", "k", "l"],
  ]);
  assert.deepEqual(next.selection, {
    startRow: 0,
    endRow: 2,
    startColumn: 0,
    endColumn: 1,
  });
  assert.equal(next.document.stitchActions![0][0], "ssk");
  assert.equal(next.document.stitchCellColors![0][1], "#112233");
});
test("a rotation that would extend beyond the chart is a no-op", () => {
  const state = frozenState({
    startRow: 1,
    endRow: 2,
    startColumn: 1,
    endColumn: 3,
  });
  assert.equal(canRotateSelection(state.document, state.selection), false);
  assert.equal(
    reduceSelectionEdit(state, { type: "transform", transform: "rotate" }),
    state,
  );
});
test("yarn fill retains symbols and clears their display overrides", () => {
  const next = reduceSelectionEdit(frozenState(), {
    type: "fill-yarn",
    color: "c",
  });
  assert.equal(next.document.cells[0][0], "c");
  assert.equal(next.document.stitchActions![0][0], "m1l");
  assert.equal(next.document.stitchCellColors![0][0], null);
  assert.equal(next.selection, null);
});
test("stitch fill retains underlying yarn colours and deselects", () => {
  const next = reduceSelectionEdit(frozenState(), {
    type: "fill-stitch",
    stitch: "purl",
  });
  assert.deepEqual(next.document.cells, fixture().cells);
  assert.equal(next.document.stitchActions![1][1], "purl");
  assert.equal(next.selection, null);
});
