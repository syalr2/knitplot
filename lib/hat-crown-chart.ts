import { hatCrownStitchLayout } from "./hat-stitch-layout";
import {
  copyStitchCellColors,
  type ChartDocument,
  type StitchAction,
} from "./chart";
import {
  garmentChartLayout,
  hatCrownColours,
  hatCrownPlan,
  resolveSockYarn,
  type GarmentSettings,
} from "./garment-studio";

/** Use the cast-on lanes as a stable chart grid. A cell owns one output
 * stitch; its other input lanes disappear into that stitch at a decrease. */
export function hatCrownChart(stitches: number, settings: GarmentSettings) {
  const style = settings.crownStyle ?? "spiral";
  const { rounds, wedges } = hatCrownStitchLayout(
    stitches,
    style,
    settings.spiralPlainRounds,
    {
      decreaseRounds: settings.crownDecreaseRounds,
      startOffset: settings.crownStartOffset,
    },
  );
  const width = stitches / wedges;
  let lanes = Array.from({ length: width }, (_, i) => i);
  return rounds.map(({ groups }, row) => {
    const counts = style === "spiral" ? [...groups].reverse() : groups;
    let input = 0;
    const cells = counts.map((size, i) => {
      const lane = lanes[input + Math.floor((size - 1) / 2)];
      input += size;
      const action: StitchAction =
        size === 3
          ? "cdd"
          : size === 2
            ? style === "paired" &&
              row !== rounds.length - 1 &&
              i === counts.length - 2
              ? "ssk"
              : "k2tog"
            : "knit";
      return { lane, size, action };
    });
    lanes = cells.map(({ lane }) => lane);
    return Array.from({ length: wedges }, (_, wedge) =>
      cells.map(({ lane, size, action }, col) => ({
        lane: wedge * width + lane,
        output: wedge * cells.length + col,
        size,
        action,
      })),
    ).flat();
  });
}

export function hatWrittenCrown(
  stitches: number,
  settings: GarmentSettings,
  main: string,
) {
  const plan = hatCrownPlan(settings, stitches);
  return hatCrownChart(stitches, settings).map((row, i) => {
    const colourwork = settings.crownColours?.[i];
    const usesContrast = colourwork?.some((yarn) => yarn !== main) ?? false;
    // The chart is stored left to right; written rounds start at the
    // right edge (shifted with the marker in the unified chart).
    const repeat = usesContrast ? 1 : plan.wedges;
    const stitchesToWrite = row.slice(-row.length / repeat).reverse();
    const runs: { action: StitchAction; yarn: string; count: number }[] = [];
    for (const { action, output } of stitchesToWrite) {
      const yarn = colourwork?.[output] ?? main;
      const previous = runs.at(-1);
      if (previous?.action === action && previous.yarn === yarn)
        previous.count++;
      else runs.push({ action, yarn, count: 1 });
    }
    return {
      number: i + 1,
      before: plan.counts[i],
      after: plan.counts[i + 1],
      usesContrast,
      runs,
      repeat,
    };
  });
}

type HatCell = { part: "crown" | "body"; row: number; column: number };

export function hatUnifiedChart(chart: ChartDocument, repeat?: number) {
  const layout = garmentChartLayout(chart);
  if (layout?.settings.kind !== "hat" || !layout.valid) return undefined;
  const { stitches, settings } = layout;
  const plan = hatCrownPlan(settings, stitches);
  const crown = hatCrownChart(stitches, settings);
  const crownColours = hatCrownColours(chart);
  const main = chart.palette[0].id;
  const source: (HatCell | undefined)[][] = [];
  const cells: string[][] = [];
  const stitchActions: StitchAction[][] = [];
  const stitchCellColors: (string | null)[][] = [];
  for (let row = crown.length - 1; row >= 0; row--) {
    const output = Array<string>(stitches).fill(main);
    const actions = Array<StitchAction>(stitches).fill("no-stitch");
    const targets = Array<HatCell | undefined>(stitches).fill(undefined);
    for (const cell of crown[row]) {
      const column = (cell.lane - plan.startOffset + stitches) % stitches;
      output[column] = crownColours?.[row]?.[cell.output] ?? main;
      actions[column] = cell.action;
      targets[column] = { part: "crown", row, column: cell.output };
    }
    cells.push(output);
    stitchActions.push(actions);
    source.push(targets);
    stitchCellColors.push(Array<null>(stitches).fill(null));
  }
  for (let row = 0; row < chart.height; row++) {
    const columns = Array.from({ length: stitches }, (_, i) => i % chart.width);
    cells.push(columns.map((column) => chart.cells[row][column]));
    stitchActions.push(
      columns.map((column) => chart.stitchActions?.[row]?.[column] ?? "knit"),
    );
    stitchCellColors.push(
      columns.map((column) => chart.stitchCellColors?.[row]?.[column] ?? null),
    );
    source.push(columns.map((column) => ({ part: "body", row, column })));
  }
  if (settings.brim === "solid") {
    const yarn = resolveSockYarn(chart, settings.brimYarn);
    for (let row = 0; row < settings.trimRounds; row++) {
      cells.push(
        Array<string>(stitches).fill(chart.palette[(yarn.number ?? 1) - 1].id),
      );
      stitchCellColors.push(Array<string>(stitches).fill(yarn.hex));
      const rib =
        settings.brimRib === "2x2"
          ? 2
          : settings.brimRib === "stockinette"
            ? 0
            : 1;
      stitchActions.push(
        Array.from({ length: stitches }, (_, i) =>
          rib && Math.floor(i / rib) % 2 ? "purl" : "knit",
        ),
      );
      source.push(Array<undefined>(stitches).fill(undefined));
    }
  }
  const shownWidth = repeat === undefined ? stitches : chart.width;
  const firstColumn =
    repeat === undefined
      ? 0
      : Math.max(0, Math.min(settings.repeats - 1, repeat)) * chart.width;
  const visible = <T>(rows: T[][]) =>
    shownWidth === stitches
      ? rows
      : rows.map((row) => row.slice(firstColumn, firstColumn + shownWidth));
  const document: ChartDocument = {
    ...chart,
    width: shownWidth,
    height: cells.length,
    cells: visible(cells),
    stitchActions: visible(stitchActions),
    stitchCellColors: visible(stitchCellColors),
    guides: {
      ...chart.guides,
      symmetry: "none",
      repeatWidth: shownWidth,
      repeatHeight: cells.length,
      showRepeatGuides: false,
    },
  };
  return { document, source: visible(source), crownRows: crown.length, plan };
}

export function hatKnitChart(
  grid: NonNullable<ReturnType<typeof hatUnifiedChart>>,
) {
  const { document, crownRows, plan } = grid;
  const offset = plan.startOffset;
  // The editing chart aligns the crown with the body. In Knit Mode the
  // right edge is the first stitch to work, so unwrap the crown at its
  // own beginning of round instead. Keep brim and body rows as they are.
  const alignCrown = <T>(rows: T[][]) =>
    !offset
      ? rows
      : rows.map((row, i) =>
          i < crownRows
            ? [...row.slice(-offset), ...row.slice(0, -offset)]
            : row,
        );
  return {
    document: {
      ...document,
      instructions: {
        ...document.instructions,
        technique: "stranded",
        construction: "round",
      },
      cells: alignCrown(document.cells),
      stitchActions:
        document.stitchActions && alignCrown(document.stitchActions),
      stitchCellColors:
        document.stitchCellColors && alignCrown(document.stitchCellColors),
    } satisfies ChartDocument,
    crownStart: { round: document.height - crownRows + 1, offset },
  };
}

export function updateHatUnifiedChart(
  chart: ChartDocument,
  update: (section: ChartDocument) => ChartDocument,
  repeat?: number,
  linkRepeats = false,
) {
  const grid = hatUnifiedChart(chart, repeat);
  if (!grid || !chart.garment) return chart;
  const next = update(grid.document);
  if (
    next === grid.document ||
    next.height !== grid.document.height ||
    next.width !== grid.document.width
  )
    return chart;
  const allowed = new Set(next.palette.map(({ id }) => id));
  const linkedSource =
    linkRepeats && repeat !== undefined
      ? hatUnifiedChart(chart)?.source
      : undefined;
  const main = next.palette[0].id;
  const cells = chart.cells.map((row) => [...row]);
  const localColours = chart.stitchCellColors
    ? copyStitchCellColors(chart)
    : undefined;
  const crown = grid.plan.counts
    .slice(1)
    .map((count, row) => [
      ...(chart.garment?.crownColours?.[row] ??
        Array<string>(count).fill(main)),
    ]);
  let changed = false;
  for (const [row, columns] of grid.source.entries())
    for (const [col, target] of columns.entries()) {
      const ink = next.cells[row]?.[col];
      const overridesChanged =
        target?.part === "body" &&
        localColours &&
        next.stitchCellColors?.[row]?.[col] !==
          grid.document.stitchCellColors?.[row]?.[col];
      if (
        !target ||
        (!overridesChanged && ink === grid.document.cells[row][col]) ||
        !allowed.has(ink)
      )
        continue;
      if (target.part === "crown") {
        crown[target.row][target.column] = ink;
        // Apply only changed cells to the same cast-on lane in other repeats.
        // A lane may already have decreased away in a differently shaped repeat.
        const linkedRow = linkedSource?.[row];
        if (linkedRow)
          for (let lane = col; lane < linkedRow.length; lane += chart.width) {
            const match = linkedRow[lane];
            if (match?.part === "crown") crown[match.row][match.column] = ink;
          }
      } else {
        cells[target.row][target.column] = ink;
        if (localColours)
          localColours[target.row][target.column] =
            next.stitchCellColors?.[row]?.[col] ?? null;
      }
      changed = true;
    }
  if (!changed && next.palette === grid.document.palette) return chart;
  return {
    ...chart,
    cells,
    stitchCellColors: localColours,
    palette: next.palette,
    garment: {
      ...chart.garment,
      crownColours: crown.some((row) => row.some((id) => id !== main))
        ? crown
        : undefined,
    },
  };
}

export function moveHatDecrease(
  chart: ChartDocument,
  from: number,
  to: number,
) {
  const layout = garmentChartLayout(chart);
  if (layout?.settings.kind !== "hat" || !layout.valid)
    return { error: "Use a valid hat plan." };
  const { settings, stitches } = layout;
  const before = hatCrownPlan(settings, stitches);
  if (
    !before.decreaseRounds.includes(from) ||
    (before.counts[to] !== undefined &&
      before.counts[to] !== before.counts[to - 1])
  )
    return { error: "Choose a plain crown round for this decrease." };
  const nextSettings = {
    ...settings,
    crownDecreaseRounds: before.decreaseRounds
      .map((round) => (round === from ? to : round))
      .sort((a, b) => a - b),
  };
  const after = hatCrownPlan(nextSettings, stitches);
  if (after.placementError) return { error: after.placementError };
  const oldColours = hatCrownColours(chart);
  if (oldColours) {
    const main = chart.palette[0].id;
    const old = hatCrownChart(stitches, settings);
    const rows = hatCrownChart(stitches, nextSettings);
    let lostPaint = false;
    nextSettings.crownColours = rows.map((row, r) => {
      const painted = new Map(
        old[r]?.map(({ lane, output }) => [
          lane,
          oldColours[r]?.[output] ?? main,
        ]),
      );
      const colours = row.map(({ lane }) => {
        const yarn = painted.get(lane) ?? main;
        painted.delete(lane);
        return yarn;
      });
      if (Array.from(painted.values()).some((yarn) => yarn !== main))
        lostPaint = true;
      return colours;
    });
    if (
      lostPaint ||
      oldColours.slice(rows.length).some((row) => row.some((id) => id !== main))
    )
      return {
        error:
          "That move would remove painted stitches. Erase those stitches first, or open a revised copy from Hat plan.",
      };
  }
  return { chart: { ...chart, garment: nextSettings } };
}
