import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  refineImageImport,
  type ImportResult,
} from "./image-import-refinement";

const palette = [
  { id: "patch", hex: "#885544" },
  { id: "blue", hex: "#2244aa" },
  { id: "shadow", hex: "#775544" },
  { id: "other-shadow", hex: "#664433" },
];

test("replaces and merges swatches without modifying the original conversion", () => {
  const source: ImportResult = {
    palette,
    cells: [["other-shadow", "shadow", "blue", "patch"]],
  };
  const result = refineImageImport(
    source,
    {
      "other-shadow": { mergeInto: "shadow" },
      shadow: { mergeInto: "patch" },
      patch: { hex: "#775566" },
    },
    new Set(),
    false,
  );
  assert.deepEqual(result.cells, [["patch", "patch", "blue", "patch"]]);
  assert.deepEqual(
    result.palette.map(({ hex }) => hex),
    ["#775566", "#2244aa"],
  );
  assert.deepEqual(result.counts, { patch: 3, blue: 1 });
  assert.equal(source.palette[0].hex, "#885544");
  assert.equal(source.cells[0][0], "other-shadow");
});

test("cleans isolated stitches but preserves a locked detail and diagonal outlines", () => {
  const cells = Array.from({ length: 7 }, () => Array<string>(7).fill("patch"));
  cells[1][1] = "shadow";
  cells[1][4] = "blue";
  cells[4][4] = "shadow";
  cells[5][5] = "shadow";
  const source = { palette, cells };
  const result = refineImageImport(source, {}, new Set(["blue"]), true);
  assert.equal(result.removedSpeckles, 1);
  assert.equal(result.cells[1][1], "patch");
  assert.equal(result.cells[1][4], "blue");
  assert.equal(result.cells[4][4], "shadow");
  assert.equal(result.cells[5][5], "shadow");
  assert.equal(
    refineImageImport(source, {}, new Set(), false).cells[1][1],
    "shadow",
  );
});
