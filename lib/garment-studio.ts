import {
  cloneDocument,
  createCells,
  copyStitchCellColors,
  defaultDocument,
  MAX_CHART_ROWS,
  MAX_CHART_STITCHES,
  resizeCellsCentered,
  resizeStitchActionsCentered,
  type ChartDocument,
} from "./chart";

export type GarmentKind = "sock" | "hat";
export const sockHeels = ["flap", "short-row", "forethought"] as const;
// Keep the full set for saved charts; the setup picker only offers these two.
export const newSockHeels = ["short-row", "forethought"] as const;
export type Heel = (typeof sockHeels)[number];
export const sockHeelLabels: Record<Heel, string> = {
  flap: "Heel flap and gusset",
  "short-row": "Short-row heel",
  forethought: "Planned afterthought heel",
};
export type Brim = "none" | "solid" | "chart";
export type CrownStyle = "spiral" | "paired" | "centred";
export type EdgeStitch = "1x1" | "2x2" | "stockinette";

export type GarmentSettings = {
  kind: GarmentKind;
  repeats: number;
  trimRounds: number;
  footLength: number;
  toeRounds?: number;
  footColourwork?: boolean;
  footChartRows?: number;
  heel: Heel;
  heelYarn?: string;
  cuffYarn?: string;
  toeYarn?: string;
  brim: Brim;
  brimYarn: string;
  crownStyle?: CrownStyle;
  spiralPlainRounds?: number;
  crownDecreaseRounds?: number[];
  crownStartOffset?: number;
  /** Crown rounds in knitting order, one yarn ID per live output stitch. */
  crownColours?: string[][];
  brimRib?: EdgeStitch;
  cuffRib?: Exclude<EdgeStitch, "stockinette">;
};

export const sockYarnFields = ["heelYarn", "toeYarn", "cuffYarn"] as const;
export type SockYarnField = (typeof sockYarnFields)[number];
export type SockChartPart = "leg" | "foot";
const knitRows = (width: number, height: number) =>
  Array.from({ length: height }, () => Array<"knit">(width).fill("knit"));

// The foot occupies the first rows in storage, so Knit Mode reads the leg first.
export function sockPartRows(chart: ChartDocument) {
  return chart.garment?.kind === "sock"
    ? (chart.garment.footChartRows ?? 0)
    : 0;
}

export function sockChartPart(chart: ChartDocument, part: SockChartPart) {
  const split = sockPartRows(chart);
  if (!split) return chart;
  const start = part === "foot" ? 0 : split;
  const end = part === "foot" ? split : chart.height;
  return {
    ...chart,
    height: end - start,
    garment: undefined,
    cells: chart.cells.slice(start, end),
    stitchActions: chart.stitchActions?.slice(start, end),
    stitchCellColors: chart.stitchCellColors?.slice(start, end),
    guides: {
      ...chart.guides,
      repeatHeight: Math.min(chart.guides.repeatHeight, end - start),
    },
  };
}

export function updateSockChartPart(
  chart: ChartDocument,
  part: SockChartPart,
  update: (section: ChartDocument) => ChartDocument,
): ChartDocument {
  const split = sockPartRows(chart);
  if (!split) return update(chart);
  const before = sockChartPart(chart, part);
  const next = update(before);
  if (
    next === before ||
    next.height !== before.height ||
    next.width !== before.width
  )
    return chart;
  const join = <T>(previous: T[][], changed: T[][]) =>
    part === "foot"
      ? [...changed, ...previous.slice(split)]
      : [...previous.slice(0, split), ...changed];
  return {
    ...chart,
    cells: join(chart.cells, next.cells),
    stitchActions:
      chart.stitchActions || next.stitchActions
        ? join(
            chart.stitchActions ?? knitRows(chart.width, chart.height),
            next.stitchActions ?? knitRows(chart.width, next.height),
          )
        : undefined,
    stitchCellColors:
      chart.stitchCellColors || next.stitchCellColors
        ? join(copyStitchCellColors(chart), copyStitchCellColors(next))
        : undefined,
    palette: next.palette,
    stitchPalette: next.stitchPalette,
    stitchColors: next.stitchColors,
  };
}

function sockHeelLengthAllowance(stitches: number, heel: Heel) {
  return heel === "forethought" ? sockShaping(stitches).wedgeRounds : 0;
}

export function sockFootRoundsIncludingToe(
  stitches: number,
  footLength: number,
  rowGauge: number,
  heel: Heel,
) {
  return (
    Math.round((footLength * rowGauge) / 10) -
    sockHeelLengthAllowance(stitches, heel)
  );
}

export function sockFootLengthFromRounds(
  stitches: number,
  footRounds: number,
  rowGauge: number,
  heel: Heel,
) {
  return (
    ((footRounds + sockHeelLengthAllowance(stitches, heel)) * 10) / rowGauge
  );
}

export function plannedSockFootRows(
  stitches: number,
  footLength: number,
  rowGauge: number,
  heel: Heel,
  toeRounds?: number,
) {
  return (
    sockFootRoundsIncludingToe(stitches, footLength, rowGauge, heel) -
    sockToeSchedule(stitches, toeRounds).rounds
  );
}

/** A solid sock section can reference a chart yarn or own a literal hex.
 * Custom colours do not consume a drawing-palette slot. */
export function resolveSockYarn(chart: ChartDocument, value?: string) {
  const index = chart.palette.findIndex(({ id }) => id === value);
  if (index >= 0) return { hex: chart.palette[index].hex, number: index + 1 };
  if (value && /^#[\da-f]{6}$/i.test(value))
    return { hex: value, number: undefined };
  return { hex: chart.palette[0].hex, number: 1 };
}

export function compactSockChart(chart: ChartDocument) {
  return (
    chart.garment?.kind === "sock" &&
    !sockPartRows(chart) &&
    chart.width <= 24 &&
    chart.height >= chart.width * 1.65
  );
}

/** Detect material edits that a centered resize would remove. */
export function sockPlanTrimsArtwork(
  chart: ChartDocument,
  width: number,
  height: number,
  footRows = 0,
  verticalAnchor: "center" | "end" = "center",
): boolean {
  if (sockPartRows(chart))
    return (
      sockPlanTrimsArtwork(sockChartPart(chart, "leg"), width, height) ||
      sockPlanTrimsArtwork(
        sockChartPart(chart, "foot"),
        width,
        footRows,
        0,
        "end",
      )
    );
  if (width >= chart.width && height >= chart.height) return false;
  const left = -Math.floor((width - chart.width) / 2);
  const top =
    verticalAnchor === "end"
      ? chart.height - height
      : -Math.floor((height - chart.height) / 2);
  const main = chart.palette[0].id;
  return chart.cells.some((row, y) =>
    row.some(
      (id, x) =>
        (x < left || x >= left + width || y < top || y >= top + height) &&
        (id !== main ||
          (chart.stitchActions?.[y]?.[x] ?? "knit") !== "knit" ||
          Boolean(chart.stitchCellColors?.[y]?.[x])),
    ),
  );
}

export function reviseSockChart(chart: ChartDocument, draft: ChartDocument) {
  if (chart.garment?.kind !== "sock" || draft.garment?.kind !== "sock")
    return chart;
  const { width, height } = draft;
  const footRows = sockPartRows(draft);
  const legRows = height - footRows;
  const oldFootRows = sockPartRows(chart);
  const sizeChanged =
    chart.width !== width ||
    chart.height !== height ||
    oldFootRows !== footRows;
  const resizePart = (part: SockChartPart, rows: number) => {
    const verticalAnchor = part === "foot" ? "end" : "center";
    const from =
      part === "foot" && !oldFootRows
        ? sockChartPart(draft, "foot")
        : sockChartPart(chart, part);
    return {
      cells:
        part === "foot" && !oldFootRows
          ? createCells(width, rows, chart.palette[0].id)
          : resizeCellsCentered(
              from.cells,
              width,
              rows,
              chart.palette[0].id,
              verticalAnchor,
            ),
      actions:
        resizeStitchActionsCentered(
          from.stitchActions,
          from.width,
          from.height,
          width,
          rows,
          verticalAnchor,
        ) ?? knitRows(width, rows),
      colours: resizeCellsCentered(
        copyStitchCellColors(from),
        width,
        rows,
        null,
        verticalAnchor,
      ),
    };
  };
  const resized = sizeChanged
    ? {
        leg: resizePart("leg", legRows),
        foot: footRows ? resizePart("foot", footRows) : undefined,
      }
    : undefined;
  return {
    ...chart,
    width,
    height,
    gaugeStitches: draft.gaugeStitches,
    gaugeRows: draft.gaugeRows,
    gaugeMeasure: draft.gaugeMeasure,
    gaugeUnit: draft.gaugeUnit,
    garment: {
      ...chart.garment,
      ...draft.garment,
      footChartRows: footRows || undefined,
    },
    ...(resized
      ? {
          cells: [...(resized.foot?.cells ?? []), ...resized.leg.cells],
          stitchActions: chart.stitchActions
            ? [...(resized.foot?.actions ?? []), ...resized.leg.actions]
            : undefined,
          stitchCellColors: [
            ...(resized.foot?.colours ?? []),
            ...resized.leg.colours,
          ],
          guides: {
            ...chart.guides,
            repeatWidth:
              chart.guides.repeatWidth === chart.width
                ? width
                : Math.min(width, chart.guides.repeatWidth),
            repeatHeight:
              chart.guides.repeatHeight === chart.height
                ? height
                : Math.min(height, chart.guides.repeatHeight),
          },
        }
      : {}),
  };
}

export function createGarmentChart(
  settings: GarmentSettings,
  width: number,
  bodyRounds: number,
  gauge: number,
  rowGauge: number,
): ChartDocument {
  const base = defaultDocument;
  const brimRows =
    settings.kind === "hat" && settings.brim === "chart"
      ? settings.trimRounds
      : 0;
  const footRows = settings.kind === "sock" ? (settings.footChartRows ?? 0) : 0;
  const height = bodyRounds + brimRows + footRows;
  const palette = [
    {
      id: "background",
      hex: "#544339",
      name: settings.kind === "hat" ? "Main colour" : undefined,
    },
    {
      id: "ink",
      hex: "#eee2c9",
      name: settings.kind === "hat" ? "Contrast" : undefined,
    },
    {
      id: "accent",
      hex: "#476b83",
      name: settings.kind === "hat" ? "Brim / cuff" : undefined,
    },
  ];
  return cloneDocument({
    ...base,
    garment: { ...settings },
    name: settings.kind === "hat" ? "Untitled hat" : "Untitled socks",
    width,
    height,
    gaugeStitches: gauge,
    gaugeRows: rowGauge,
    instructions: {
      ...base.instructions,
      construction: "round",
      technique: "stranded",
      patternUse: "repeat",
    },
    guides: { ...base.guides, repeatWidth: width, repeatHeight: height },
    palette,
    cells: [
      ...createCells(width, bodyRounds + footRows, "background"),
      ...createCells(width, brimRows, settings.brimYarn),
    ],
  });
}

export function garmentChartLayout(chart: ChartDocument) {
  const settings = chart.garment;
  if (!settings) return undefined;
  const stitches = chart.width * settings.repeats;
  const brimRows =
    settings.kind === "hat" && settings.brim === "chart"
      ? settings.trimRounds
      : 0;
  const bodyRows = chart.height - brimRows - sockPartRows(chart);
  const unit = chart.gaugeUnit === "in" ? 2.54 : 1;
  const rowGauge = (10 * chart.gaugeRows) / (chart.gaugeMeasure * unit);
  const stitchGauge = (10 * chart.gaugeStitches) / (chart.gaugeMeasure * unit);
  const fit = garmentSizing(50, 0, stitchGauge, settings.repeats, stitches);
  const valid = chart.width <= MAX_CHART_STITCHES && fit.valid && bodyRows > 0;
  return {
    settings,
    stitches,
    brimRows,
    bodyRows,
    rowGauge,
    stitchGauge,
    finished: fit.finished,
    valid,
  };
}

export function hatCrownPlanMatches(a: ChartDocument, b: ChartDocument) {
  if (a.garment?.kind !== "hat" || b.garment?.kind !== "hat") return false;
  const first = a.width * a.garment.repeats;
  const next = b.width * b.garment.repeats;
  if (
    first !== next ||
    (a.garment.crownStyle ?? "spiral") !== (b.garment.crownStyle ?? "spiral")
  )
    return false;
  const left = hatCrownPlan(a.garment, first);
  const right = hatCrownPlan(b.garment, next);
  return (
    left.startOffset === right.startOffset &&
    left.counts.join() === right.counts.join()
  );
}

export function hatPlanTrimsArtwork(
  chart: ChartDocument,
  draft: ChartDocument,
) {
  const a = garmentChartLayout(chart);
  const b = garmentChartLayout(draft);
  if (a?.settings.kind !== "hat" || b?.settings.kind !== "hat") return false;
  if (hatCrownColours(chart) && !hatCrownPlanMatches(chart, draft)) return true;
  const slice = (start: number, end: number) => ({
    ...chart,
    height: end - start,
    cells: chart.cells.slice(start, end),
    stitchActions: chart.stitchActions?.slice(start, end),
    stitchCellColors: chart.stitchCellColors?.slice(start, end),
  });
  return (
    sockPlanTrimsArtwork(
      slice(0, a.bodyRows),
      draft.width,
      b.bodyRows,
      0,
      "end",
    ) ||
    sockPlanTrimsArtwork(
      slice(a.bodyRows, chart.height),
      draft.width,
      b.brimRows,
      0,
      "end",
    )
  );
}

export function reviseHatChart(
  chart: ChartDocument,
  draft: ChartDocument,
): ChartDocument {
  const a = garmentChartLayout(chart);
  const b = garmentChartLayout(draft);
  if (a?.settings.kind !== "hat" || b?.settings.kind !== "hat") return chart;
  const { width, height } = draft;
  const main = chart.palette[0].id;
  const brim = chart.palette.some(({ id }) => id === b.settings.brimYarn)
    ? b.settings.brimYarn
    : main;
  const resize = <T>(rows: T[][], fill: T) => [
    ...resizeCellsCentered(
      rows.slice(0, a.bodyRows),
      width,
      b.bodyRows,
      fill,
      "end",
    ),
    ...(b.brimRows
      ? resizeCellsCentered(
          rows.slice(a.bodyRows),
          width,
          b.brimRows,
          fill,
          "end",
        )
      : []),
  ];
  const cells = resize(chart.cells, main);
  if (b.brimRows && !a.brimRows)
    for (let r = b.bodyRows; r < height; r++)
      cells[r] = Array<string>(width).fill(brim);
  return {
    ...chart,
    width,
    height,
    gaugeStitches: draft.gaugeStitches,
    gaugeRows: draft.gaugeRows,
    gaugeUnit: draft.gaugeUnit,
    gaugeMeasure: draft.gaugeMeasure,
    garment: {
      ...b.settings,
      crownColours: hatCrownPlanMatches(chart, draft)
        ? hatCrownColours(chart)
        : undefined,
    },
    cells,
    stitchActions: chart.stitchActions
      ? resize(chart.stitchActions, "knit")
      : undefined,
    stitchCellColors: chart.stitchCellColors
      ? resize(chart.stitchCellColors, null)
      : undefined,
    guides: { ...chart.guides, repeatWidth: width, repeatHeight: height },
  };
}

/** Local editor example, kept separate from blank garment creation. */
export function garmentSample(chart: ChartDocument): ChartDocument {
  const layout = garmentChartLayout(chart);
  if (!layout?.valid) return chart;
  const { bodyRows } = layout;
  const { width } = chart;
  const period =
    layout.settings.repeats === 1 && width >= 40
      ? width / Math.max(2, Math.round(width / 14))
      : width;
  const motif = [
    "......#......",
    ".....###.....",
    "....#.#.#....",
    ".#.#..#..#.#.",
    "..#..###..#..",
    "####.###.####",
    "..#..###..#..",
    ".#.#..#..#.#.",
    "....#.#.#....",
    ".....###.....",
    "......#......",
  ];
  const first = Math.max(0, Math.floor((bodyRows - motif.length) / 2));
  return {
    ...chart,
    name:
      layout.settings.kind === "hat"
        ? "Sample · Winter beanie"
        : "Sample · Winter socks",
    cells: chart.cells.map((row, y) =>
      y >= bodyRows
        ? row
        : row.map((id, x) => {
            const local = (x % period) / period;
            if (
              (y === first - 3 || y === first + motif.length + 2) &&
              x % 2 === 0
            )
              return "accent";
            if (
              motif[y - first]?.[Math.min(12, Math.floor(local * 13))] === "#"
            )
              return layout.settings.repeats === 1 && x >= width / 2
                ? "accent"
                : "ink";
            return id;
          }),
    ),
  };
}

export const garmentDefaults = {
  sock: { circumference: 22, ease: 10, stitches: 32, rounds: 44, repeats: 8 },
  hat: { circumference: 56, ease: 8, stitches: 22, rounds: 30, repeats: 8 },
};

/** Multiple of four keeps 2×2 rib, sock halves and four crown wedges valid.
 * Taking the LCM also keeps the colourwork seam a full repeat. */
export function garmentStitchStep(repeats: number): number {
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  return (repeats * 4) / gcd(repeats, 4);
}

export function garmentSizing(
  target: number,
  ease: number,
  gauge: number,
  repeats: number,
  override?: number,
) {
  const step = garmentStitchStep(repeats);
  const intended = (target * (1 - ease / 100) * gauge) / 10;
  const stitches =
    override ?? Math.max(step, Math.round(intended / step) * step);
  return {
    stitches,
    intended,
    repeatWidth: stitches / repeats,
    finished: (10 * stitches) / gauge,
    valid:
      Number.isInteger(stitches) &&
      stitches >= 24 &&
      stitches <= 256 &&
      stitches % step === 0,
    step,
  };
}

/** Offer a small sizing change, or keep the size and change repeat count. */
export function garmentFitAlternatives(stitches: number, repeats: number) {
  if (
    !Number.isInteger(stitches) ||
    stitches < 24 ||
    stitches > 256 ||
    !Number.isInteger(repeats) ||
    repeats < 1 ||
    repeats > 24
  )
    return {};

  const step = garmentStitchStep(repeats);
  const lower = Math.floor(stitches / step) * step;
  const upper = Math.ceil(stitches / step) * step;
  const nearest = (values: number[], target: number) =>
    values.sort((a, b) => Math.abs(a - target) - Math.abs(b - target))[0];

  return {
    stitches: nearest(
      [lower, upper].filter(
        (n) =>
          n !== stitches &&
          n >= 24 &&
          n <= 256 &&
          n / repeats <= MAX_CHART_STITCHES,
      ),
      stitches,
    ),
    repeats: nearest(
      Array.from({ length: 24 }, (_, index) => index + 1).filter(
        (n) =>
          n !== repeats &&
          stitches % garmentStitchStep(n) === 0 &&
          stitches / n <= MAX_CHART_STITCHES,
      ),
      repeats,
    ),
  };
}

export function sockShaping(stitches: number) {
  const half = stitches / 2;
  const heelMiddle = Math.max(4, 2 * Math.round(half / 6));
  const heelSides = (half - heelMiddle) / 2;
  const toeEnd = Math.max(8, 4 * Math.round(stitches / 16));
  const decreaseRounds = (stitches - toeEnd) / 4;
  return {
    half,
    heelMiddle,
    heelSides,
    pickup: half / 2,
    gussetStart: stitches + heelMiddle,
    gussetDecreaseRounds: heelMiddle / 2,
    toeEnd,
    decreaseRounds,
    wedgeRounds: 2 * decreaseRounds - 1,
  };
}

export function sockToeSchedule(stitches: number, requested?: number) {
  const { decreaseRounds, wedgeRounds, toeEnd } = sockShaping(stitches);
  const min = decreaseRounds;
  const max = MAX_CHART_ROWS;
  const rounds = requested ?? wedgeRounds;
  const valid = Number.isInteger(rounds) && rounds >= min && rounds <= max;
  const actual = valid ? rounds : wedgeRounds;
  const decreases = Array.from({ length: decreaseRounds }, (_, i) =>
    decreaseRounds === 1
      ? 1
      : 1 + Math.round((i * (actual - 1)) / (decreaseRounds - 1)),
  );
  return {
    rounds: actual,
    decreases,
    toeEnd,
    min,
    max,
    valid,
    suggested: wedgeRounds,
  };
}

export function sockToeStitchesAfterRounds(
  stitches: number,
  rounds: number,
  requested?: number,
) {
  return (
    stitches -
    4 *
      sockToeSchedule(stitches, requested).decreases.filter((i) => i <= rounds)
        .length
  );
}

export function sockShortRowPairs(stitches: number) {
  return Math.floor(stitches / 6);
}

export const MAX_HAT_PLAIN_GAP = 3;
export type HatCrownPlacement = {
  decreaseRounds?: readonly number[];
  startOffset?: number;
};

export function hatCrownPlan(settings: GarmentSettings, stitches: number) {
  return hatCrown(stitches, settings.crownStyle, settings.spiralPlainRounds, {
    decreaseRounds: settings.crownDecreaseRounds,
    startOffset: settings.crownStartOffset,
  });
}

/** A smooth crown cannot lose more radius than the length knitted along
 * its surface. Use a short window so a single decrease between plain
 * rounds can borrow space from either side. This is a fit hint, not an
 * instruction check: real fabric can gather or change gauge. */
export function hatCrownTaperPressure(
  counts: readonly number[],
  stitchGauge: number,
  rowGauge: number,
) {
  const span = Math.min(3, counts.length - 1);
  if (span < 1 || stitchGauge <= 0 || rowGauge <= 0) return 0;
  let fastest = 0;
  // The last two rounds can draw in sharply without a whole-crown fit issue.
  const end = Math.max(span + 1, counts.length - 2);
  for (let i = span; i < end; i++)
    fastest = Math.max(fastest, (counts[i - span] - counts[i]) / span);
  return (fastest * rowGauge) / (2 * Math.PI * stitchGauge);
}

export function hatCrownColours(chart: ChartDocument) {
  const settings = chart.garment;
  if (settings?.kind !== "hat" || !settings.crownColours) return undefined;
  const stitches = chart.width * settings.repeats;
  if (stitches < 24 || stitches > 256 || stitches % 4) return undefined;
  const { counts } = hatCrownPlan(settings, stitches);
  return settings.crownColours.length === counts.length - 1 &&
    settings.crownColours.every((row, i) => row.length === counts[i + 1])
    ? settings.crownColours
    : undefined;
}

export function hatCrown(
  stitches: number,
  style: CrownStyle = "spiral",
  spiralPlainRounds?: number,
  placement?: HatCrownPlacement,
) {
  const paired = style === "paired";
  const centred = style === "centred";
  const wedges =
    paired || centred
      ? 4
      : ([8, 6, 4].find((count) => stitches % count === 0) ?? 4);
  const width = stitches / wedges;
  const terminal = paired ? 4 + (width % 2) : centred ? 2 - (width % 2) : 1;
  const decrease = paired || centred ? 2 : 1;
  const steps = (width - terminal) / decrease;
  const slow = centred
    ? steps
    : Math.min(
        steps,
        Math.max(1, Math.ceil((width - (paired ? 8 : 4)) / decrease)),
      );
  const fast = steps - slow;
  const custom =
    style === "spiral" &&
    Number.isInteger(spiralPlainRounds) &&
    spiralPlainRounds! >= 0 &&
    spiralPlainRounds! <= 3
      ? spiralPlainRounds
      : undefined;
  const suggestedRounds: number[] = [];
  let round = 1;
  for (let i = 0; i < steps; i++) {
    suggestedRounds.push(round);
    const plain =
      custom === undefined
        ? i < slow - 1
          ? 1
          : 0
        : i < steps - 1
          ? custom
          : 0;
    round += 1 + plain;
  }
  const requested = placement?.decreaseRounds;
  const offset = placement?.startOffset ?? 0;
  const validOffset = Number.isInteger(offset) && offset >= 0 && offset < width;
  const placementError = !validOffset
    ? `Shift the crown by 0 to ${width - 1} stitches within one section.`
    : requested !== undefined && requested.length !== steps
      ? `Enter exactly ${steps} decrease rounds for this crown.`
      : requested?.some((value, i) => {
            const gap = value - (requested[i - 1] ?? 0);
            return (
              !Number.isInteger(value) ||
              value > MAX_CHART_ROWS ||
              gap < 1 ||
              gap > MAX_HAT_PLAIN_GAP + 1
            );
          })
        ? `List the decrease rounds in increasing order, with at most ${MAX_HAT_PLAIN_GAP} plain rounds before or between decreases.`
        : undefined;
  const customRounds = !placementError ? requested : undefined;
  const decreaseRounds = customRounds ?? suggestedRounds;
  const counts = [stitches];
  for (const [i, at] of decreaseRounds.entries()) {
    while (counts.length < at) counts.push(counts.at(-1)!);
    counts.push((width - (i + 1) * decrease) * wedges);
  }
  if (paired) counts.push((terminal - 2) * wedges);
  return {
    wedges,
    width,
    slow,
    fast,
    rounds: counts.length - 1,
    counts,
    terminal,
    remaining: counts.at(-1)!,
    plainRounds: custom,
    decreases: steps,
    decreaseRounds,
    customRounds,
    startOffset: validOffset ? offset : 0,
    placementError,
  };
}

export function hatBodyRounds(
  wornHeight: number,
  rowGauge: number,
  stitches: number,
  visibleBrimRounds: number,
  style?: CrownStyle,
  spiralPlainRounds?: number,
  placement?: HatCrownPlacement,
) {
  return (
    Math.round((wornHeight * rowGauge) / 10) -
    visibleBrimRounds -
    hatCrown(stitches, style, spiralPlainRounds, placement).rounds
  );
}

export type PatternSection = {
  title: string;
  text: string;
  chart?: "body" | "brim" | "foot";
};

export function sockInstructions(settings: {
  stitches: number;
  repeats: number;
  rowGauge: number;
  cuffRounds: number;
  legRounds: number;
  footLength: number;
  chartRows: number;
  heel: Heel;
  footColourwork?: boolean;
  footChartRows?: number;
  cuffRib?: "1x1" | "2x2";
  cuffColour?: string;
  heelColour?: string;
  toeColour?: string;
  toeRounds?: number;
}): { sections: PatternSection[]; error?: string } {
  const {
    stitches,
    repeats,
    rowGauge,
    cuffRounds,
    legRounds,
    footLength,
    chartRows,
    heel,
  } = settings;
  const s = sockShaping(stitches);
  const toe = sockToeSchedule(stitches, settings.toeRounds);
  const wedge = (schedule: ReturnType<typeof sockToeSchedule>) =>
    `Divide the stitches equally into two halves. On a decrease round work (k1, ssk, knit to 3 stitches before the end of the half, k2tog, k1) on each half. ${schedule.rounds === schedule.suggested ? `Work ${s.decreaseRounds} decrease rounds with one plain round between them, ending on a decrease round.` : `Decrease on rounds ${schedule.decreases.join(", ")}; knit all other rounds plain.`} Graft the remaining ${s.toeEnd} stitches (${s.toeEnd / 2} on each needle) with Kitchener stitch.`;
  const toeLength = (10 * toe.rounds) / rowGauge;
  const beforeToeDistance = Math.max(
    0,
    footLength -
      toeLength -
      (heel === "forethought" ? (10 * s.wedgeRounds) / rowGauge : 0),
  ).toFixed(1);
  const cuffColour = settings.cuffColour ?? "the main colour";
  const heelColour = settings.heelColour ?? "main colour";
  const toeColour = settings.toeColour ?? "the main colour";
  const usingFootChart = Boolean(
    settings.footChartRows || settings.footColourwork,
  );
  const sections: PatternSection[] = [
    {
      title: "Cuff",
      text: `Cast on ${stitches} stitches loosely in ${cuffColour}. Join in the round without twisting. Mark the beginning of the round. Work ${cuffRounds} rounds of ${settings.cuffRib === "1x1" ? "k1, p1" : "k2, p2"} rib.${settings.cuffColour ? " Switch to the main colour for the leg." : ""}`,
    },
    {
      title: "Leg",
      chart: "body",
      text: `Work ${legRounds - chartRows} plain rounds, then work the chart once vertically and ${repeats} times around. After the cuff and a few rounds of the leg colourwork, try pulling the sock over your heel before knitting the rest of the leg. Both the cast-on edge and the colourwork should slide over your heel comfortably. If the cuff fits but the colourwork doesn’t, check your float tension before continuing.`,
    },
  ];
  if (heel === "flap") {
    sections.push({
      title: "Heel flap, turn and gusset",
      text: `Work the heel over the first ${s.half} stitches; hold the remaining ${s.half} instep stitches. ${settings.heelColour ? `Join ${heelColour}. ` : ""}Work ${s.half} rows in ${heelColour}: on right-side rows repeat slip 1 purlwise with yarn in back, knit 1; on wrong-side rows slip 1 purlwise with yarn in front, then purl to the end. Finish on a wrong-side row.\nTurn a square heel: knit ${s.heelSides + s.heelMiddle - 1}, ssk, turn. Slip 1 purlwise with yarn in front, purl ${s.heelMiddle - 2}, p2tog, turn. Alternate right-side rows (slip 1 purlwise with yarn in back, knit ${s.heelMiddle - 2}, ssk, turn) and wrong-side rows (slip 1 purlwise with yarn in front, purl ${s.heelMiddle - 2}, p2tog, turn) until the side stitches are used. Finish on a wrong-side row with ${s.heelMiddle} heel stitches.\n${settings.heelColour ? "Switch back to the main colour. " : ""}Knit across the heel, pick up and knit ${s.pickup} stitches down the first edge, place a marker, work the held instep stitches${usingFootChart ? " in round 1 of the foot colourwork" : " in the main colour"}, place a marker, and pick up and knit ${s.pickup} stitches along the other edge. Mark the middle of the heel as the new beginning of round. There are ${s.gussetStart} stitches. On decrease rounds, knit to 3 stitches before the first instep marker, k2tog, k1, knit the instep, k1, ssk, then knit to the end. Work ${s.gussetDecreaseRounds} decrease rounds, with one plain round between, to return to ${stitches} stitches.${usingFootChart ? " Advance the chart on the instep every round, including the plain rounds between decreases. Keep the chart columns aligned with the leg, not the new round marker. Keep the heel, gusset and sole stitches in the main colour until the gusset decreases are complete." : ""}`,
    });
  } else if (heel === "short-row") {
    const wraps = sockShortRowPairs(stitches);
    sections.push({
      title: "Short-row heel",
      text: [
        `Work back and forth over the first ${s.half} stitches in ${heelColour}. Leave the ${s.half} instep stitches on hold.`,
        "Wrap and turn: bring the yarn to the opposite side of the work, slip the next stitch purlwise, move the yarn back, return the slipped stitch to the left needle, and turn.",
        `Knit to one stitch before the far edge of the heel and wrap and turn. Purl to one stitch before the near edge and wrap and turn. On each following row, stop before the nearest wrapped stitch and wrap and turn the next unwrapped stitch. Stop after ${wraps} pairs of rows: ${wraps} wrapped stitches at each side and ${s.half - 2 * wraps} unwrapped stitches in the middle.`,
        `Now work outward. On each row, work through the nearest wrapped stitch, working the stitch and all its wraps together as one. Wrap and turn the following stitch. Work ${wraps} pairs this way. For the last pair, the stitch you wrap and turn is the adjacent held instep stitch on each side of the heel.`,
        "To resolve a wrap on a knit row, lift it onto the left needle and knit it with its stitch. On a purl row, lift the wrap from the back of the work and purl it together with its stitch.",
        "Turn to the right side and resume knitting in the round, starting at the beginning-of-round marker. Work the two remaining instep wraps together with their stitches as you encounter them on Foot Round 1. Use the yarn or chart specified for the foot below. The stitch count is unchanged.",
      ].join("\n"),
    });
  } else {
    sections.push({
      title: "Place the heel",
      text: `With smooth waste yarn, knit the first ${s.half} stitches. Slip them back to the left needle. The waste yarn marks the heel opening and does not count as a round. Work Foot Round 1 across all ${stitches} stitches as described below, knitting over the waste yarn.`,
    });
  }
  sections.push(
    {
      title: "Foot",
      chart: settings.footChartRows ? "foot" : undefined,
      text: settings.footChartRows
        ? `${heel === "flap" ? "Continue the foot chart from the next instep round, now using it around the whole foot." : "Begin with round 1 of the foot chart."} Work through round ${settings.footChartRows}, repeating the chart ${repeats} times around. Keep its columns aligned with the leg. The chart length is an estimate. Before starting the toe, aim for ${beforeToeDistance} cm measured from ${heel === "forethought" ? "the waste-yarn line (leaving room for both the heel and toe)" : "the back of the heel (leaving room for the toe)"}. Add plain rounds or finish the chart early on a complete round if needed. Then work the toe in ${toeColour}; it adds approximately ${toeLength.toFixed(1)} cm.`
        : `${usingFootChart ? `${heel === "flap" ? "Continue the chart from the next instep round, now repeating it around the whole foot." : "Start the leg chart again at round 1 and repeat it around and vertically."} Stop at the toe length below, even if the last vertical repeat is partial.` : "Work in plain stockinette in the main colour."} Work until ${heel !== "forethought" ? "the foot from the back of the heel measures" : "the distance from the waste-yarn line to the needles is"} ${beforeToeDistance} cm. Work the toe in ${toeColour}; it adds approximately ${toeLength.toFixed(1)} cm.`,
    },
    {
      title: "Toe",
      text: `${settings.toeColour ? `Switch to ${toeColour}. ` : ""}Shape the wedge toe over ${toe.rounds} rounds. ${wedge(toe)}`,
    },
  );
  if (heel === "forethought") {
    sections.push({
      title: "Finish the heel",
      text: `Place the ${s.half} stitches above and the ${s.half} stitches below the waste yarn onto two needles before removing it. Join ${heelColour}. Pick up and knit one additional stitch at each end of each half. On the next round work k2tog at the start and ssk at the end of each half to return to ${stitches} stitches. Then shape the heel as follows: ${wedge(sockToeSchedule(stitches))}`,
    });
  }
  sections.push({
    title: "Finish",
    text: "Weave in ends and make a second sock to match. Block gently without stretching the cuff out of shape.",
  });
  return {
    sections,
    error:
      chartRows > legRounds
        ? "The chart is taller than the leg. Add leg length or reduce chart rounds."
        : !toe.valid
          ? `Choose ${toe.min} to ${toe.max} toe rounds for this stitch count.`
          : plannedSockFootRows(
                stitches,
                footLength,
                rowGauge,
                heel,
                settings.toeRounds,
              ) < 1
            ? "The foot is too short for the planned shaping. Check foot length and round gauge."
            : undefined,
  };
}

export function hatInstructions(settings: {
  stitches: number;
  repeats: number;
  bodyRounds: number;
  brimRounds: number;
  chartRows: number;
  brim: Brim;
  brimRib?: EdgeStitch;
  crownStyle?: CrownStyle;
  spiralPlainRounds?: number;
  crownDecreaseRounds?: number[];
  crownStartOffset?: number;
  crownColourwork?: boolean;
}): { sections: PatternSection[]; error?: string } {
  const { stitches, repeats, bodyRounds, brimRounds, chartRows, brim } =
    settings;
  const crown = hatCrown(
    stitches,
    settings.crownStyle,
    settings.spiralPlainRounds,
    {
      decreaseRounds: settings.crownDecreaseRounds,
      startOffset: settings.crownStartOffset,
    },
  );
  const paired = settings.crownStyle === "paired";
  const centred = settings.crownStyle === "centred";
  const rib =
    settings.brimRib === "stockinette"
      ? "stockinette"
      : settings.brimRib === "2x2"
        ? "k2, p2 rib"
        : "k1, p1 rib";
  const sections: PatternSection[] = [];
  if (brim === "none") {
    sections.push({
      title: "Cast on",
      text: `Cast on ${stitches} stitches in main colour and join in the round without twisting. Mark the beginning of round. This brimless stockinette edge will roll slightly.`,
    });
  } else {
    sections.push({
      title: "Foldable brim",
      chart: brim === "chart" ? "brim" : undefined,
      text: `Cast on ${stitches} stitches in ${brim === "chart" ? "MC" : "the brim colour"}. Join in the round without twisting and mark the beginning. ${brim === "chart" ? `Work the brim chart for ${brimRounds} rounds, working each chart round ${repeats === 1 ? "once" : `${repeats} times`} around.` : `Work ${brimRounds} rounds in ${rib} in the brim colour.`} Continue with the body on the same ${stitches} stitches. After finishing, wear the brim down or turn it up over the lower body; the reverse of the brim faces out when folded.`,
    });
  }
  sections.push(
    {
      title: "Body",
      chart: "body",
      text: `${bodyRounds > chartRows ? `Knit ${bodyRounds - chartRows} plain rounds in MC first. ` : ""}Work the ${chartRows} rounds of the body chart from bottom to top. Work each chart round ${repeats === 1 ? "once" : `${repeats} times`} around. Keep floats loose.`,
    },
    {
      title: "Crown",
      text: [
        `${crown.startOffset ? `Before Crown Round 1, knit ${crown.startOffset} stitch${crown.startOffset === 1 ? "" : "es"} in MC and move the beginning-of-round marker here. ` : ""}Divide the hat into ${crown.wedges} sections of ${crown.width} stitches, starting at the beginning-of-round marker. Place a marker between sections and slip the markers as you come to them.`,
        `Work the ${crown.rounds} crown rounds below in order. Switch to double-pointed needles or magic loop when the stitches no longer fit comfortably on your circular needle.`,
        settings.crownColourwork
          ? "Use MC unless marked otherwise. A colour in parentheses beside a decrease is the yarn for the new stitch, not for the stitches it consumes."
          : "Work the crown in MC.",
        centred
          ? "CDD: Slip the next 2 stitches together knitwise, knit 1, then pass both slipped stitches over the knit stitch (2 stitches decreased)."
          : paired
            ? "SSK: Slip 2 stitches knitwise, one at a time, then knit them together through the back loops. K2tog: Knit the next 2 stitches together."
            : "K2tog: Knit the next 2 stitches together.",
      ].join("\n"),
    },
    {
      title: "Finish",
      text: `Cut the yarn, leaving a tail. Thread it through the remaining ${crown.remaining} stitches, take the stitches off the needles and pull the opening closed. Secure the tail on the inside, weave in the ends and block.`,
    },
  );
  return {
    sections,
    error:
      crown.placementError ??
      (chartRows > bodyRounds
        ? "The chart is taller than the hat body. Add height or reduce chart rounds."
        : undefined),
  };
}
