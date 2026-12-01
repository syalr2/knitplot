import assert from "node:assert/strict";
import { test } from "node:test";
import { isSelectedCell } from "./chart-element-selection";
import {
  copyYokeSelection,
  editYokeSelection,
  yokeDrawing,
} from "./yoke-editing";
import {
  calculateYokeTargets,
  defaultYokeMeasurements as measurements,
  suggestYokeSchedule,
} from "./yoke-plan";
import { createYokeProject } from "./yoke-project";
import { selectAllYokeYarn, selectYokeElement } from "./yoke-selection";

const make = () =>
  createYokeProject(
    measurements,
    suggestYokeSchedule(
      calculateYokeTargets(measurements),
      measurements.repeats,
    ),
  );

test("element selection crosses chart placeholders between real stitches without selecting them", () => {
  const project = make();
  const blank = yokeDrawing(project, 0);
  let gap: { round: number; first: number; a: number; b: number } | undefined;
  for (const [round, cells] of project.cells.entries()) {
    for (
      let first = 0;
      first < cells.length / measurements.repeats - 1;
      first++
    ) {
      const a = blank.chartCell(round, first).column;
      const b = blank.chartCell(round, first + 1).column;
      if (b > a + 1) {
        gap = { round, first, a, b };
        break;
      }
    }
    if (gap) break;
  }
  assert.ok(gap, "fixture needs an internal increase gap");
  const { round, first, a, b } = gap;
  project.cells[round][first] = 1;
  project.cells[round][first + 1] = 2;
  const d = yokeDrawing(project, 0);
  const { row } = d.chartCell(round, first);
  const element = selectYokeElement(project, d, false, row, a);
  assert.ok(element);
  assert.ok(isSelectedCell(element, row, a));
  assert.ok(isSelectedCell(element, row, b));
  assert.ok(!isSelectedCell(element, row, a + 1));
  assert.equal(selectYokeElement(project, d, false, row, a + 1), null);
  const block = copyYokeSelection(d.document, element);
  assert.deepEqual(block?.mask, element.mask);
  const erased = editYokeSelection(
    project,
    d,
    element,
    { type: "erase-yarn" },
    false,
  ).project;
  assert.equal(erased.cells[round][first], 0);
  assert.equal(erased.cells[round][first + 1], 0);
  assert.deepEqual(erased.events, project.events);
  assert.deepEqual(
    yokeDrawing(erased, 0).document.stitchActions,
    d.document.stitchActions,
  );
});

test("select all honours the repeat scope and excludes no-stitch cells", () => {
  const project = make();
  const group = [1, 3];
  const drawing = yokeDrawing(project, null);
  const selection = selectAllYokeYarn(project, drawing, group, 1);
  assert.ok(selection);
  for (const [round, cells] of project.cells.entries())
    for (let c = 0; c < cells.length; c++) {
      const { row, column } = drawing.chartCell(round, c);
      const repeat = Math.floor(c / (cells.length / measurements.repeats));
      assert.equal(
        isSelectedCell(selection, row, column),
        group.includes(repeat),
      );
    }
  assert.ok(
    drawing.document.stitchActions!.every((row, r) =>
      row.every(
        (action, c) =>
          action !== "no-stitch" || !isSelectedCell(selection, r, c),
      ),
    ),
  );
});
