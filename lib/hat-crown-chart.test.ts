import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cloneDocument,
  paintYarnCells,
  rowStitchSteps,
  yarnFillTargets,
} from "./chart";
import { chartDocumentSchema } from "./chart-schema";
import {
  hatCrownChart,
  hatKnitChart,
  hatWrittenCrown,
  hatUnifiedChart,
  moveHatDecrease,
  updateHatUnifiedChart,
} from "./hat-crown-chart";
import {
  createGarmentChart,
  hatCrownColours,
  hatCrownPlan,
  hatCrownTaperPressure,
  hatPlanTrimsArtwork,
  reviseHatChart,
  type GarmentSettings,
} from "./garment-studio";
import {
  hatCentredWales,
  hatCentredShoulderRows,
  hatPairedShoulderRows,
  hatPairedWales,
  hatSpiralWales,
} from "./hat-spiral-wales";
import { hatCrownStitchLayout } from "./hat-stitch-layout";
import { knitChartPages } from "./knit-chart-pages";
import { newChartTab, readWorkspace, workspaceSave } from "./workspace";

test("Knit Mode follows the shifted crown marker, including across chart sections", () => {
  for (const crownStyle of ["spiral", "centred", "paired"] as const) {
    const plan = { ...settings, crownStyle, crownStartOffset: 7 };
    const hat = createGarmentChart(plan, 48, 30, 20, 28);
    const count = hat.width * plan.repeats;
    hat.cells[0][hat.width - 1] = "ink";
    const colourwork = hatCrownChart(count, plan).map((row) =>
      row.map(({ output }) =>
        output % 13 === 0 ? "ink" : output % 11 === 0 ? "accent" : "background",
      ),
    );
    hat.garment!.crownColours = colourwork;
    const edit = hatUnifiedChart(hat)!;
    const before = structuredClone(edit.document);
    const knitted = hatKnitChart(edit);
    assert.deepEqual(knitted.crownStart, { round: 43, offset: 7 });
    assert.deepEqual(
      knitted.document.cells.slice(edit.crownRows),
      before.cells.slice(edit.crownRows),
    );
    assert.deepEqual(
      knitted.document.stitchActions?.slice(edit.crownRows),
      before.stitchActions?.slice(edit.crownRows),
    );
    assert.deepEqual(
      knitted.document.stitchCellColors?.slice(edit.crownRows),
      before.stitchCellColors?.slice(edit.crownRows),
    );
    const pages = knitChartPages(knitted.document, 50)!;
    const steps = (round: ReturnType<typeof rowStitchSteps>) =>
      round.map(({ action, colorId }) => [action, colorId]);
    const written = hatWrittenCrown(count, hat.garment!, "background");
    for (const [i, round] of written.entries()) {
      const number = knitted.crownStart.round + i;
      const expected = round.runs.flatMap(({ action, yarn, count }) =>
        Array.from({ length: count }, () => [action, yarn]),
      );
      assert.deepEqual(
        steps(rowStitchSteps(knitted.document, number).reverse()),
        expected,
      );
      assert.deepEqual(
        steps(
          [...pages].reverse().flatMap((page) => page.rows[number - 1].steps),
        ),
        expected,
      );
    }
    assert.notDeepEqual(
      steps(rowStitchSteps(before, 43).reverse()),
      steps(rowStitchSteps(knitted.document, 43).reverse()),
    );
    assert.deepEqual(edit.document, before);
  }
});

test("saved hat progress includes brim and crown rounds and the full circumference", () => {
  const hat = createGarmentChart(
    { ...settings, crownStartOffset: 7 },
    64,
    300,
    22,
    30,
  );
  const tab = newChartTab(hat, "hat");
  const { document, crownStart } = hatKnitChart(hatUnifiedChart(hat)!);
  for (const [row, stitch] of [
    [1, 256],
    [crownStart.round, 220],
    [document.height, 8],
  ]) {
    tab.knitProgress = { ...tab.knitProgress, row, stitch };
    const { workspace } = readWorkspace(workspaceSave([tab], tab.id));
    assert.deepEqual(workspace.tabs[0].knitProgress, tab.knitProgress);
  }
});

test("written crown rounds use the same operations as the chart and consume the full round", () => {
  for (const crownStyle of ["spiral", "centred", "paired"] as const) {
    for (const stitches of [24, 68, 96, 120, 256]) {
      for (const custom of [false, true]) {
        const spec = { ...settings, crownStyle, crownStartOffset: 2 };
        const plan = hatCrownPlan(spec, stitches);
        const configured = {
          ...spec,
          crownDecreaseRounds: custom
            ? plan.decreaseRounds.map((round) => round + 2)
            : undefined,
        };
        const chart = hatCrownChart(stitches, configured);
        const written = hatWrittenCrown(stitches, configured, "background");
        for (const [i, round] of written.entries()) {
          const section = round.runs.flatMap(({ action, count }) =>
            Array(count).fill(action),
          );
          assert.deepEqual(
            Array.from({ length: round.repeat }, () => section).flat(),
            [...chart[i]].reverse().map(({ action }) => action),
          );
          assert.equal(section.length * round.repeat, round.after);
          assert.equal(
            section.reduce(
              (sum, action) =>
                sum + (action === "cdd" ? 3 : action === "knit" ? 1 : 2),
              0,
            ) * round.repeat,
            round.before,
          );
          if (
            crownStyle === "paired" &&
            round.before !== round.after &&
            i < written.length - 1
          ) {
            assert.deepEqual(
              section.filter((action) => action !== "knit"),
              ["ssk", "k2tog"],
            );
          }
          if (crownStyle === "paired" && i === written.length - 1) {
            assert.deepEqual(
              section,
              plan.terminal === 5
                ? ["k2tog", "k2tog", "knit"]
                : ["k2tog", "k2tog"],
            );
          }
        }
        if (custom)
          assert.equal(
            written.find(({ before, after }) => before !== after)?.number,
            3,
          );
      }
    }
  }
});

test("a crown decrease and its output yarn are written in knitting order", () => {
  const spec = {
    ...settings,
    crownStyle: "paired" as const,
    crownStartOffset: 3,
  };
  const rounds = hatCrownChart(24, spec);
  const colours = rounds.map((row) => row.map(() => "background"));
  const start = [...rounds[0]].reverse();
  assert.equal(start[1].action, "ssk");
  colours[0][start[1].output] = "ink";
  const [first] = hatWrittenCrown(
    24,
    { ...spec, crownColours: colours },
    "background",
  );
  assert.equal(first.repeat, 1);
  assert.deepEqual(first.runs.slice(0, 3), [
    { action: "knit", yarn: "background", count: 1 },
    { action: "ssk", yarn: "ink", count: 1 },
    { action: "k2tog", yarn: "background", count: 1 },
  ]);
});

const settings: GarmentSettings = {
  kind: "hat",
  repeats: 4,
  trimRounds: 12,
  brim: "solid",
  brimYarn: "background",
  footLength: 24,
  heel: "short-row",
};

test("the crown chart contains exactly one colour cell for each resulting loop", () => {
  for (const crownStyle of ["spiral", "centred", "paired"] as const) {
    for (const stitches of [24, 68, 96, 120, 256]) {
      const spec = { ...settings, crownStyle, crownStartOffset: 2 };
      const plan = hatCrownPlan(spec, stitches);
      const rows = hatCrownChart(stitches, spec);
      assert.deepEqual(
        rows.map((row) => row.length),
        plan.counts.slice(1),
      );
      for (const [r, row] of rows.entries()) {
        assert.equal(
          row.reduce((sum, cell) => sum + cell.size, 0),
          plan.counts[r],
        );
        assert.ok(
          row.every(
            (cell, i) =>
              cell.output === i && (i === 0 || row[i - 1].lane < cell.lane),
          ),
        );
      }
    }
  }
});

test("painting the unified chart shares body repeats but keeps each crown stitch independent", () => {
  const chart = createGarmentChart(
    { ...settings, crownStyle: "centred", crownStartOffset: 3 },
    24,
    30,
    20,
    28,
  );
  const grid = hatUnifiedChart(chart)!;
  const start = grid.crownRows - 1;
  const merge = grid.document.stitchActions![start].indexOf("cdd");
  const aGap = grid.document.stitchActions![start].indexOf("no-stitch");
  assert.ok(merge >= 0 && aGap >= 0);
  const next = updateHatUnifiedChart(chart, (section) =>
    paintYarnCells(
      section,
      [
        [start, merge],
        [start, aGap],
        [grid.crownRows, 25],
        [section.height - 1, 0],
      ],
      "ink",
    ),
  );
  const painted = hatUnifiedChart(next)!;
  assert.equal(next.cells[0][1], "ink");
  assert.equal(painted.document.cells[grid.crownRows][1], "ink");
  assert.equal(painted.document.cells[grid.crownRows][25], "ink");
  assert.equal(
    hatCrownColours(next)![0].filter((id) => id === "ink").length,
    1,
  );
  assert.equal(painted.document.cells[start][aGap], "background");
  assert.equal(painted.document.cells.at(-1)?.[0], "background");
});

test("crown moves and plan edits preserve paint on surviving lanes", () => {
  const chart = createGarmentChart(
    { ...settings, crownStyle: "centred" },
    24,
    30,
    20,
    28,
  );
  const grid = hatUnifiedChart(chart)!;
  const start = grid.crownRows - 1;
  const merge = grid.document.stitchActions![start].indexOf("cdd");
  const painted = updateHatUnifiedChart(chart, (section) =>
    paintYarnCells(section, [[start, merge]], "ink"),
  );
  const moved = moveHatDecrease(painted, 1, 2).chart!;
  assert.deepEqual(
    hatUnifiedChart(moved)!.plan.decreaseRounds.slice(0, 2),
    [2, 3],
  );
  assert.equal(hatUnifiedChart(moved)!.document.cells[start][merge], "ink");
  const taller = createGarmentChart(moved.garment!, 24, 38, 22, 32);
  assert.equal(hatPlanTrimsArtwork(moved, taller), false);
  assert.deepEqual(
    hatCrownColours(reviseHatChart(moved, taller)),
    hatCrownColours(moved),
  );
  const narrower = createGarmentChart(
    { ...settings, crownStyle: "centred" },
    20,
    30,
    20,
    28,
  );
  assert.equal(hatPlanTrimsArtwork(moved, narrower), true);
  assert.equal(hatCrownColours(reviseHatChart(moved, narrower)), undefined);
});

test("hat fills follow live stitches across gaps without colouring placeholders", () => {
  for (const crownStyle of ["spiral", "paired", "centred"] as const) {
    const chart = createGarmentChart(
      { ...settings, repeats: 8, crownStyle, crownStartOffset: 2 },
      14,
      30,
      22,
      30,
    );
    chart.cells[0].fill("accent");
    const grid = hatUnifiedChart(chart)!;
    const start = grid.crownRows - 1;
    const column = grid.document.stitchActions![start].indexOf("knit");
    for (const rowOnly of [true, false]) {
      const targets = yarnFillTargets(
        grid.document,
        start,
        column,
        rowOnly,
        grid.crownRows,
      );
      const painted = updateHatUnifiedChart(chart, (section) =>
        paintYarnCells(section, targets, "ink"),
      );
      const output = hatUnifiedChart(painted)!;
      for (const [row, columns] of output.source.entries()) {
        for (const [col, cell] of columns.entries()) {
          const isFilled =
            cell?.part === "crown" && (!rowOnly || row === start);
          assert.equal(
            output.document.cells[row][col],
            isFilled ? "ink" : grid.document.cells[row][col],
            `${crownStyle}, row ${row}, column ${col}`,
          );
        }
      }
      assert.deepEqual(
        output.document.stitchActions,
        grid.document.stitchActions,
      );
    }
  }
});

test("fast decreases can exceed the smooth taper budget for the same gauge", () => {
  const fast = hatCrownPlan({ ...settings, spiralPlainRounds: 0 }, 112);
  const slow = hatCrownPlan({ ...settings, spiralPlainRounds: 2 }, 112);
  assert.ok(hatCrownTaperPressure(fast.counts, 22, 32) > 1.15);
  assert.ok(hatCrownTaperPressure(slow.counts, 22, 32) < 1.15);
});

test("every crown chart cell maps to the same cast-on lane and output in the preview", () => {
  for (const crownStyle of ["spiral", "centred", "paired"] as const) {
    const stitches = 96;
    const spec = { ...settings, crownStyle, crownStartOffset: 2 };
    const layout = hatCrownStitchLayout(stitches, crownStyle, undefined, {
      startOffset: 2,
    });
    const tracked =
      crownStyle === "centred"
        ? hatCentredWales(layout.rounds, layout.wedges)
        : crownStyle === "paired"
          ? hatPairedWales(layout.rounds, layout.wedges)
          : hatSpiralWales(layout.rounds, layout.wedges);
    const rows = hatCrownChart(stitches, spec);
    for (const [r, row] of rows.entries()) {
      for (const [wedge, repeat] of Array.from(
        { length: layout.wedges },
        () => tracked.rows[r + 1],
      ).entries()) {
        for (const stitch of repeat) {
          const turn = (wedge + stitch.centre) / layout.wedges - 2 / stitches;
          const frame = tracked.sample(layout.relativeTurn(turn), r, 0.5, 1);
          assert.equal(row[frame.output].lane, frame.cell);
          assert.ok(Math.abs(frame.x) < 1e-9);
        }
      }
    }
  }
});

test("the editor shows one repeat while body edits repeat and crown edits keep their actual output", () => {
  const chart = createGarmentChart(
    { ...settings, repeats: 8, crownStyle: "centred", crownStartOffset: 2 },
    14,
    38,
    22,
    30,
  );
  const full = hatUnifiedChart(chart)!;
  const repeat = 5;
  const view = hatUnifiedChart(chart, repeat)!;
  assert.equal(view.document.width, 14);
  assert.equal(full.document.width, 112);
  assert.deepEqual(
    view.source.map((row) => row.length),
    full.source.map(() => 14),
  );
  const crownRow = view.crownRows - 1;
  const col = view.source[crownRow].findIndex((cell) => cell?.part === "crown");
  const target = full.source[crownRow][repeat * 14 + col]!;
  const next = updateHatUnifiedChart(
    chart,
    (doc) =>
      paintYarnCells(
        doc,
        [
          [crownRow, col],
          [view.crownRows, 1],
        ],
        "ink",
      ),
    repeat,
  );
  assert.deepEqual(
    next.garment?.crownColours?.[target.row].flatMap((id, output) =>
      id === "ink" ? [output] : [],
    ),
    [target.column],
  );
  assert.equal(next.cells[0][1], "ink");
  assert.equal(
    hatUnifiedChart(next, 0)?.document.cells[view.crownRows][1],
    "ink",
  );
});

test("fabric-aligned centred loop relief preserves the chart owner and raised merge", () => {
  for (const stitches of [24, 52, 112, 144, 256]) {
    const style = { ...settings, crownStyle: "centred" as const };
    const suggestion = hatCrownPlan(style, stitches);
    for (const decreaseRounds of [
      suggestion.decreaseRounds,
      suggestion.decreaseRounds.map((_, i) => i + 1),
    ]) {
      const plan = hatCrownStitchLayout(stitches, "centred", undefined, {
        decreaseRounds,
      });
      const chart = hatCrownChart(stitches, {
        ...style,
        crownDecreaseRounds: [...decreaseRounds],
      });
      const shoulder = Array.from(
        { length: hatCentredShoulderRows },
        (_, i) => 1 - 0.05 * (i / hatCentredShoulderRows) ** 2,
      );
      const radii = plan.rounds.map(
        (round) =>
          (round.after + (round.before - round.after) * 0.35) /
          plan.rounds[0].before,
      );
      const adjusted = hatCentredWales(
        plan.rounds,
        plan.wedges,
        radii,
        shoulder,
      );
      for (const [r, row] of adjusted.rows.slice(1).entries()) {
        assert.ok(
          row.every((loop, i) => i === 0 || loop.centre > row[i - 1].centre),
        );
        for (const [i, loop] of row.entries()) {
          const turn = loop.centre / plan.wedges;
          const centre = adjusted.sample(turn, r, 0.5, radii[r]);
          assert.equal(centre.output, i);
          assert.equal(centre.cell, chart[r][i].lane);
          assert.ok(Math.abs(centre.x) < 1e-9);
          const leg = adjusted.sample(turn, r, 0.25, radii[r] * 0.985);
          assert.ok(Number.isFinite(leg.reliefX ?? leg.x));
          if (loop.parents.length === 3)
            assert.equal(centre.reliefX, undefined);
        }
      }
    }
  }
});

test("paired wales keep live stitches ordered across plain rounds, merges and section joins", () => {
  for (const stitches of [24, 68, 96, 112, 160, 256]) {
    const suggested = hatCrownPlan(
      { ...settings, crownStyle: "paired" },
      stitches,
    );
    for (const schedule of [
      undefined,
      suggested.decreaseRounds.map((round) => round + 1),
    ]) {
      const plan = hatCrownStitchLayout(stitches, "paired", undefined, {
        decreaseRounds: schedule,
      });
      // Stress a crown whose fitted radius shrinks more slowly than its
      // count. The correction must never reorder or remap painted loops.
      const radii = plan.rounds.map(({ after }) =>
        Math.min(1, (1.2 * after) / plan.rounds[0].before),
      );
      const nominal = hatPairedWales(plan.rounds, plan.wedges);
      const tracked = hatPairedWales(
        plan.rounds,
        plan.wedges,
        radii,
        Array.from(
          { length: hatPairedShoulderRows },
          (_, i) => 1 - 0.055 * (i / (hatPairedShoulderRows - 1)) ** 2,
        ),
      );
      const entry = tracked.rows[0];
      const middleEntry = Math.floor(entry.length / 2);
      assert.ok(
        entry[middleEntry].centre - entry[middleEntry - 1].centre >
          1 / entry.length,
      );
      for (const [r, row] of tracked.rows.slice(1).entries()) {
        const previous = tracked.rows[r];
        assert.deepEqual(
          row.flatMap((loop) => loop.parents),
          previous.map(({ lane }) => lane),
        );
        assert.ok(
          row.every((loop, i) => !i || loop.centre > row[i - 1].centre),
        );
        const middle = Math.floor(row.length / 2);
        const prior = nominal.rows[r + 1];
        const priorPitch =
          prior[middle].centre - prior[Math.max(0, middle - 1)].centre;
        if (
          row.length > 2 &&
          radii[r] * plan.rounds[0].before * priorPitch > 1.001
        )
          assert.ok(
            row[middle].centre - row[middle - 1].centre <
              prior[middle].centre - prior[middle - 1].centre,
          );
        for (const [i, loop] of row.entries()) {
          const turn = loop.centre / plan.wedges;
          const sample = tracked.sample(turn, r, 0.5, radii[r]);
          assert.equal(sample.output, i);
          assert.equal(sample.cell, prior[i].lane);
        }
        for (const height of [0, 0.25, 0.5, 0.75, 1]) {
          const sample = tracked.sample(0.997, r, height, 0.6);
          assert.ok(Number.isFinite(sample.x));
          assert.equal(
            sample.output,
            tracked.sample(-0.003, r, height, 0.6).output,
          );
        }
      }
    }
  }
});

test("crown paint round-trips, deep clones, and can be read in knitting order", () => {
  const chart = createGarmentChart(
    { ...settings, crownStyle: "centred" },
    24,
    40,
    20,
    28,
  );
  const frame = hatCrownChart(96, chart.garment!);
  chart.garment!.crownColours = frame.map((row, r) =>
    row.map(({ size }) => (r === 0 && size === 3 ? "ink" : "background")),
  );
  const result = chartDocumentSchema.parse(JSON.parse(JSON.stringify(chart)));
  assert.deepEqual(result.garment?.crownColours, chart.garment!.crownColours);
  const copy = cloneDocument(chart);
  copy.garment!.crownColours![0][0] = "accent";
  assert.notEqual(
    copy.garment!.crownColours![0][0],
    chart.garment!.crownColours![0][0],
  );
  copy.garment!.crownColours![0].pop();
  assert.equal(hatCrownColours(copy), undefined);
  assert.equal(chartDocumentSchema.safeParse(copy).success, false);
});
