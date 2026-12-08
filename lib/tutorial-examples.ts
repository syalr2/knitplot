import {
  ChartDocument,
  cloneDocument,
  defaultInstructionSettings,
} from "@/lib/chart";
import { yokeDocument } from "./yoke-document";
import {
  calculateYokeTargets,
  defaultYokeMeasurements,
  suggestYokeSchedule,
} from "./yoke-plan";
import { createYokeProject } from "./yoke-project";
import { withYokeProgram } from "./yoke-program-state";
import type { YokeStitchProgram } from "./yoke-stitch-program";
import {
  createGarmentChart,
  plannedSockFootRows,
  type GarmentKind,
  type GarmentSettings,
} from "./garment-studio";

export type TutorialExample = {
  id:
    | "dutch-bunny"
    | "simple-repeat"
    | "tidal-fish-yoke"
    | "star-sweater"
    | "love-me-not-socks"
    | "strawberry-latte-hat";
  title: string;
  tutorial: "chart" | "yoke" | GarmentKind;
  document: ChartDocument;
  previewRepeats: { x: number; y: number };
};

function makeDocument(input: {
  name: string;
  rows: string[];
  colors: string[];
  technique: ChartDocument["instructions"]["technique"];
  patternUse: ChartDocument["instructions"]["patternUse"];
  trimBackground: boolean;
}) {
  const palette = input.colors.map((hex, index) => ({
    id: `example-${input.name.toLowerCase().replace(/\s+/g, "-")}-${index}`,
    hex,
  }));
  return {
    name: input.name,
    width: input.rows[0].length,
    height: input.rows.length,
    gaugeStitches: 20,
    gaugeRows: 24,
    gaugeMeasure: 10,
    gaugeUnit: "cm" as const,
    instructions: {
      ...defaultInstructionSettings,
      technique: input.technique,
      patternUse: input.patternUse,
      trimBackground: input.trimBackground,
    },
    guides: {
      symmetry: "none" as const,
      showRepeatGuides: false,
      repeatWidth: input.rows[0].length,
      repeatHeight: input.rows.length,
    },
    palette,
    cells: input.rows.map((row) =>
      Array.from(row, (character) => palette[Number(character)].id),
    ),
  };
}

const dutchBunny = makeDocument({
  name: "Dutch Bunny",
  colors: ["#499248", "#f7f1e4", "#161616", "#ffbdbd"],
  technique: "intarsia",
  patternUse: "single",
  trimBackground: true,
  rows: [
    "0000000000000000000000000000000000000000000000000000000000000000000000",
    "0000000000000000000000000000000000000000000000000000000000000000000000",
    "0000000000000000000000000000000000000000000000000000000000000000000000",
    "0000000000000000000000000000000000000000000000000000000000000000000000",
    "0000000000000000000000000000000000000000000000000000000000000000000000",
    "0000000000000000000000000000000000000000022000000000000000000000000000",
    "0000000000000000000000000000000000000000022200000000000000000000000000",
    "0000000000000000000000000000000000000200022220000000000000000000000000",
    "0000000000000000000000000000000000002222002222000000000000000000000000",
    "0000000000000000000000000000000000002222222222200000000000000000000000",
    "0000000000000000000000000000000000002232222222200000000000000000000000",
    "0000000000000000000000000000000000002233322222200000000000000000000000",
    "0000000000000000000000000000000000000233332222220000000000000000000000",
    "0000000000000000000000000000000000000223333320220000000000000000000000",
    "0000000000000000000000000000000000000022333322222220000000000000000000",
    "0000000000000000000000000000000000000002233322222222100000000000000000",
    "0000000000000000000000000000000000000002222222222222111000000000000000",
    "0000000000000000000000000000000000000000002222222222211000000000000000",
    "0000000000000000000000000000000000000000000022222222221100000000000000",
    "0000000000000000001110002222200000000000000222222222221100000000000000",
    "0000000000000000011110222222222200000000000222212212221110000000000000",
    "0000000000000000111112222222222222000000001222221122221111000000000000",
    "0000000000000000111112222222222222220000011222222222221113300000000000",
    "0000000000000000011122222222222222222211111122222222211113000000000000",
    "0000000000000000011222222222222222222211111112222222211110000000000000",
    "0000000000000000000222222222222222222111111111222222111110000000000000",
    "0000000000000000002222222222222222221111111111122221111100000000000000",
    "0000000000000000002222222222222222221111111111111111100000000000000000",
    "0000000000000111112222222222222222211111111111111110000000000000000000",
    "0000000000001111122222222222222222211111111111111110000000000000000000",
    "0000000000011111222222222222111111111111111111111111000000000000000000",
    "0000000000111122222222222222111111111111111111111111111100000000000000",
    "0000000000111002222222222221111111111111111111111111111110000000000000",
    "0000000001110011222222222211111111111111111111111011111111100000000000",
    "0000000011110011122222222110011111111111111111111100011111110000000000",
    "0000000011100111112222111100000001111111101111111111100011110000000000",
    "0000000000001111111111111000000000011100000111111111111000110000000000",
    "0000000000011110011111100000000000000000000001111111111100000000000000",
    "0000000000011110000000000000000000000000000000001111111110000000000000",
    "0000000000111100000000000000000000000000000000000000111111000000000000",
    "0000000000111000000000000000000000000000000000000000011111000000000000",
    "0000000000110000000000000000000000000000000000000000000110000000000000",
    "0000000000000000000000000000000000000000000000000000000000000000000000",
    "0000000000000000000000000000000000000000000000000000000000000000000000",
    "0000000000000000000000000000000000000000000000000000000000000000000000",
    "0000000000000000000000000000000000000000000000000000000000000000000000",
    "0000000000000000000000000000000000000000000000000000000000000000000000",
    "0000000000000000000000000000000000000000000000000000000000000000000000",
    "0000000000000000000000000000000000000000000000000000000000000000000000",
    "0000000000000000000000000000000000000000000000000000000000000000000000",
  ],
});

// Keep the repeat fixture for the local texture comparison, not the gallery.
const simpleRepeat = makeDocument({
  name: "Simple Repeat",
  colors: ["#d7eef2", "#176b87", "#4f9d69"],
  technique: "stranded",
  patternUse: "repeat",
  trimBackground: false,
  rows: [
    "001222100001222100",
    "012000210012000210",
    "120000021120000021",
    "000010000000010000",
    "000111000000111000",
    "010111010010111010",
    "001111100001111100",
    "111121111111121111",
    "001111100001111100",
    "010111010010111010",
    "000111000000111000",
    "000010000000010000",
    "120000021120000021",
    "012000210012000210",
  ],
});

// One repeat of the supplied chart, indexed by round from the neckline.
const tidalFishRounds: Partial<Record<number, string>> = {
  5: "2222222222222222",
  7: "3333333333333333",
  30: "00000000000000022200000000000000",
  31: "00000000000000221200000000000000",
  32: "00000000000000111111000000000000",
  33: "00000220000011111111110000000000",
  34: "0000000222001111121111111100000000000",
  35: "0000000022211111211111110110000000000",
  36: "0000000002211111211111111111000000000",
  37: "0000000022211111211111111110000000000",
  38: "0000000222001111121111111100000000000",
  39: "0000000220000011111111110000000000000",
  40: "0000000000000000111111000000000000000",
  41: "0000000000000000022200000000000000000",
  47: "00022000000002200000000220000000022000000",
  48: "00200200000020020000002002000000200200000",
  49: "22000020000200002000020000200002000020000",
  50: "00000002002000000200200000020020000002002",
  51: "00000000220000000022000000002200000000220",
  55: "33333333333333333333333333333333333333333",
  57: "22222222222222222222222222222222222222222",
};

function makeExampleYoke() {
  const measurements = { ...defaultYokeMeasurements, repeats: 8 };
  const plan = calculateYokeTargets(measurements);
  const project = createYokeProject(
    measurements,
    suggestYokeSchedule(plan, measurements.repeats),
  );
  project.palette = ["#192e40", "#f3dec0", "#78b4aa", "#d49a55"];
  project.cells = project.cells.map((row, index) => {
    const motif = tidalFishRounds[index + 1];
    if (!motif) return row;
    return Array.from(motif.repeat(measurements.repeats), Number);
  });
  return yokeDocument(project, "Tidal Fish Yoke");
}

const tidalFishYoke = makeExampleYoke();

const starSweaterRounds: Partial<Record<number, string>> = {
  16: "00020000002000",
  17: "00222000022200",
  18: "00020000002000",
  21: "00220022002200220022",
  22: "22002200220022002200",
  24: "00000000011000000000",
  25: "00000001111110000000",
  26: "00001111000011110000",
  27: "00001000000000010000",
  28: "00011020000002011000",
  29: "00110020000002001100",
  30: "00100022000022000100",
  31: "01100022200222000110",
  32: "01000022222222000010",
  33: "01022222222222222010",
  34: "01002222222222220010",
  35: "01000222200222200010",
  36: "01000022022022000010",
  37: "01000022022022000010",
  38: "01000022022022000010",
  39: "01000222200222200010",
  40: "01002222222222220010",
  41: "01022222222222222010",
  42: "01000022222222000010",
  43: "01100022200222000110",
  44: "00100022000022000100",
  45: "00110020000002001100",
  46: "00011020000002011000",
  47: "00001000000000010000",
  48: "00001111000011110000",
  49: "00000001111110000000",
  50: "00000000011000000000",
  53: "00220022002200220022",
  54: "00220022002200220022",
  55: "00220022002200220022",
  56: "22002200220022002200",
  57: "22002200220022002200",
  58: "22002200220022002200",
  62: "01111111111011111111110",
  63: "00111001110001110011100",
  64: "00010000100000100001000",
};

// The uploaded chart has two increases moved away from the plan's rounds.
// Keep the actual stitch instructions as well as the original shaping plan.
const starSweaterIncreases: Partial<Record<number, number[]>> = {
  3: [2, 6],
  7: [2],
  8: [6, 9],
  13: [2, 7, 12],
  19: [2, 5, 8, 12, 15, 18],
  59: [6, 17],
  61: [12],
};

function makeStarSweater() {
  const measurements = {
    ...defaultYokeMeasurements,
    measurementMode: "finished" as const,
    gaugeStitches: 23,
    gaugeRows: 29,
    neck: 43,
    chest: 107,
    upperArm: 36,
    underarm: 4.5,
    depth: 23.5,
    bodyEase: 0,
    sleeveEase: 0,
    repeats: 16,
  };
  const project = createYokeProject(measurements, [
    { round: 3, count: 128, placements: [2, 6] },
    { round: 8, count: 176, placements: [2, 6, 9] },
    { round: 13, count: 224, placements: [2, 7, 12] },
    { round: 19, count: 320, placements: [2, 5, 8, 12, 15, 18] },
    { round: 59, count: 352, placements: [6, 17] },
    { round: 64, count: 368, placements: [12] },
  ]);
  project.shortRows = { distances: [29, 34, 38] };
  project.palette = ["#38251f", "#214cce", "#f3e3bd"];
  const startWidth = project.cells[0].length / measurements.repeats;
  let width = startWidth;
  let serial = 0;
  const program: YokeStitchProgram = {
    revision: 3,
    startingCounts: Array<number>(measurements.repeats).fill(startWidth),
    rounds: project.cells.map((_, index) => {
      const increases = starSweaterIncreases[index + 1] ?? [];
      const motif = starSweaterRounds[index + 1];
      width += increases.length;
      return Array.from({ length: measurements.repeats }, () =>
        Array.from({ length: width }, (_, column) => ({
          id: `star-${(serial++).toString(36)}`,
          action: increases.includes(column) ? "m1l" : "knit",
          color: Number(motif?.[column] ?? 0),
        })),
      );
    }),
  };
  return yokeDocument(withYokeProgram(project, program), "Star Sweater");
}

const starSweater = makeStarSweater();

// The artwork reads top to bottom; the sock preview starts at the
// last stored leg row (the cuff edge), so look these up in reverse.
const sockWildflower = [
  "0000000000000000",
  "0000010101000000",
  "0000011111000000",
  "0000001010000000",
  "0000001110000000",
  "0000000200000000",
  "0002200200000000",
  "0000220200000000",
  "0000022200001000",
  "0000000200011100",
  "0000000200021000",
  "0000000200220000",
  "0000000202200000",
  "0000000222000000",
  "0000000200000000",
  "0000000200000000",
  "0000000000000000",
];

// The coloured rounds in the uploaded hat chart, in stored row order.
const latteHatBand = [
  "212121212121",
  "222222222222",
  "111111111111",
  "111111111111",
  "112111112111",
  "122211122211",
  "221221221221",
  "221221221221",
  "122211122211",
  "112111112111",
  "111111111111",
  "111111111111",
  "222222222222",
  "121212121212",
];

function makeLatteHat(): ChartDocument {
  const chart = createGarmentChart(
    {
      kind: "hat",
      repeats: 8,
      trimRounds: 15,
      footLength: 23,
      heel: "short-row",
      brim: "solid",
      brimRib: "2x2",
      brimYarn: "accent",
      cuffYarn: "blue",
      toeYarn: "blue",
      heelYarn: "blue",
      footColourwork: false,
      crownStyle: "spiral",
    },
    12,
    35,
    22,
    30,
  );
  const colors = ["#a95865", "#f3e3bd", "#38251f"];
  return {
    ...chart,
    name: "Strawberry Latte Hat",
    palette: chart.palette.map(({ id }, index) => ({ id, hex: colors[index] })),
    cells: chart.cells.map((row, y) =>
      row.map(
        (_, x) => chart.palette[Number(latteHatBand[y - 8]?.[x] ?? 0)].id,
      ),
    ),
  };
}

function makeExampleSocks(): ChartDocument {
  const width = 16;
  const repeats = 4;
  const bodyRows = 48;
  const trimRounds = 12;
  const rowGauge = 42;
  const footLength = 23;
  const footChartRows = plannedSockFootRows(
    width * repeats,
    footLength,
    rowGauge,
    "short-row",
  );
  const settings: GarmentSettings = {
    kind: "sock",
    repeats,
    trimRounds,
    footLength,
    heel: "short-row",
    brim: "none",
    brimRib: "2x2",
    brimYarn: "background",
    cuffYarn: "blue",
    toeYarn: "blue",
    heelYarn: "blue",
    footChartRows,
  };
  const chart = createGarmentChart(settings, width, bodyRows, 32, rowGauge);
  const colors = ["#f3e3bd", "#a95865", "#499248", "#3455a8"];
  const yarnIds = [...chart.palette.map(({ id }) => id), "blue"];
  const cells = chart.cells.map((row, y) =>
    row.map((_, x) => {
      if (y < footChartRows) {
        return y < 14 && (y === 4 || y === 9) && x % 4 < 2
          ? "blue"
          : "background";
      }
      const legRow = y - footChartRows;
      if (legRow === 8 || legRow === 34)
        return x % 4 === 1 ? "ink" : "background";
      const flowerRow = sockWildflower.length - 1 - (legRow - 12);
      return yarnIds[Number(sockWildflower[flowerRow]?.[x] ?? "0")];
    }),
  );
  return {
    ...chart,
    name: "Love-Me-Not Socks",
    garment: settings,
    palette: yarnIds.map((id, i) => ({ id, hex: colors[i] })),
    cells,
  };
}

const loveMeNotSocks = makeExampleSocks();
const latteHat = makeLatteHat();

export const tutorialExamples: TutorialExample[] = [
  {
    id: "dutch-bunny",
    title: "Dutch Bunny",
    tutorial: "chart",
    document: dutchBunny,
    previewRepeats: { x: 1, y: 1 },
  },
  {
    id: "star-sweater",
    title: starSweater.name,
    tutorial: "yoke",
    document: starSweater,
    previewRepeats: { x: 1, y: 1 },
  },
  {
    id: "strawberry-latte-hat",
    title: latteHat.name,
    tutorial: "hat",
    document: latteHat,
    previewRepeats: { x: 1, y: 1 },
  },
  {
    id: "love-me-not-socks",
    title: loveMeNotSocks.name,
    tutorial: "sock",
    document: loveMeNotSocks,
    previewRepeats: { x: 1, y: 1 },
  },
];

export function tutorialExampleDocument(id: TutorialExample["id"]) {
  if (id === "tidal-fish-yoke") {
    return {
      id,
      title: tidalFishYoke.name,
      tutorial: "yoke" as const,
      document: cloneDocument(tidalFishYoke),
      previewRepeats: { x: 1, y: 1 },
    };
  }
  if (id === "simple-repeat") {
    return {
      id,
      title: simpleRepeat.name,
      tutorial: "chart" as const,
      document: cloneDocument(simpleRepeat),
      previewRepeats: { x: 2, y: 2 },
    };
  }
  const example = tutorialExamples.find((item) => item.id === id);
  if (!example) return null;
  return { ...example, document: cloneDocument(example.document) };
}
