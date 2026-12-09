import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultDocument, paintStitchCells, paintYarnCells } from "./chart";
import { knitProgressSchema } from "./chart-schema";
import {
  cableRepeatBetween,
  cableRepeatPath,
  canMarkCableRepeat,
} from "./knit-cable-repeat";

test("repeat marking is only offered for single-yarn cable charts", () => {
  assert.equal(canMarkCableRepeat(defaultDocument), false);
  const cable = paintStitchCells(defaultDocument, [[1, 3]], "c6f");
  assert.equal(canMarkCableRepeat(cable), true);
  assert.equal(
    canMarkCableRepeat(paintYarnCells(cable, [[0, 0]], "ink")),
    false,
  );
});

test("a repeat remembers its two corners and draws only real edges across sections", () => {
  const repeat = cableRepeatBetween(
    { row: 23, column: 55 },
    { row: 0, column: 20 },
  );
  assert.deepEqual(
    knitProgressSchema.parse({ cableRepeat: repeat }).cableRepeat,
    repeat,
  );
  assert.equal(
    cableRepeatPath(repeat, { row: 0, column: 0, width: 49, height: 24 }, 1),
    "M20 0H49M20 24H49M20 0V24",
  );
  assert.equal(
    cableRepeatPath(repeat, { row: 0, column: 49, width: 48, height: 24 }, 1),
    "M0 0H7M0 24H7M7 0V24",
  );
  assert.equal(
    cableRepeatPath(repeat, { row: 2, column: 18, width: 40, height: 20 }, 1),
    "M2 0V20M38 0V20",
  );
});
