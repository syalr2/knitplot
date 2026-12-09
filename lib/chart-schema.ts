import { z } from "zod";
import {
  cloneDocument,
  MAX_CHART_ROWS,
  MAX_CHART_STITCHES,
  type ChartDocument,
} from "./chart";
import { HttpError } from "./http";
import { yokeProjectSchema } from "./yoke-project";
import { yokeChart } from "./yoke-chart";
import { gaugeMeasurementSchema } from "./gauge-schema";
import {
  garmentChartLayout,
  hatCrown,
  hatCrownColours,
  hatCrownPlan,
  sockHeels,
} from "./garment-studio";
import { sockSectionSizes } from "./sock-knit-sections";
import { maxFloatLimit } from "./float-warnings";
import { knitTextures } from "./yarn-material";
import { MAX_COLOUR_NAME_LENGTH, MAX_PALETTE_COLOURS } from "./palette-colours";

import { stitchActionSchema, stitchPaletteActionSchema } from "./stitch-schema";
export { stitchActionSchema, stitchPaletteActionSchema } from "./stitch-schema";
const hex = z.string().regex(/^#[0-9a-f]{6}$/i);
const dimension = (max: number) => z.number().int().min(1).max(max);
export const chartDocumentSchema = z
  .object({
    name: z.string().max(200),
    chartClubSource: z
      .object({ id: z.uuid(), handle: z.string().regex(/^[a-z0-9_]{3,24}$/) })
      .optional(),
    yoke: yokeProjectSchema.optional(),
    garment: z
      .object({
        kind: z.enum(["hat", "sock"]),
        repeats: z.number().int().min(1).max(24),
        trimRounds: z.number().int().min(1).max(100),
        footLength: z.number().min(10).max(40),
        toeRounds: dimension(MAX_CHART_ROWS).optional(),
        footColourwork: z.boolean().optional(),
        footChartRows: dimension(MAX_CHART_ROWS).optional(),
        heel: z.enum(sockHeels),
        heelYarn: z.string().min(1).max(200).optional(),
        cuffYarn: z.string().min(1).max(200).optional(),
        toeYarn: z.string().min(1).max(200).optional(),
        brim: z.enum(["none", "solid", "chart"]),
        brimYarn: z.string().min(1).max(200),
        crownStyle: z.enum(["spiral", "paired", "centred"]).optional(),
        spiralPlainRounds: z.number().int().min(0).max(3).optional(),
        crownDecreaseRounds: z
          .array(dimension(MAX_CHART_ROWS))
          .min(1)
          .max(64)
          .optional(),
        crownStartOffset: z.number().int().min(0).max(63).optional(),
        crownColours: z
          .array(z.array(z.string().min(1).max(200)).max(256))
          .max(MAX_CHART_ROWS)
          .optional(),
        brimRib: z.enum(["1x1", "2x2", "stockinette"]).optional(),
        cuffRib: z.enum(["1x1", "2x2"]).optional(),
      })
      .optional(),
    width: dimension(MAX_CHART_STITCHES),
    height: dimension(MAX_CHART_ROWS),
    gaugeStitches: gaugeMeasurementSchema,
    gaugeRows: gaugeMeasurementSchema,
    gaugeMeasure: gaugeMeasurementSchema,
    gaugeUnit: z.enum(["cm", "in"]),
    instructions: z
      .object({
        technique: z.enum(["stranded", "intarsia", "duplicate"]),
        construction: z.enum(["flat", "round"]),
        patternUse: z.enum(["single", "repeat"]),
        trimBackground: z.boolean().optional(),
        showSymbols: z.boolean().optional(),
      })
      .optional(),
    guides: z
      .object({
        symmetry: z.enum(["none", "horizontal", "vertical", "both"]),
        showRepeatGuides: z.boolean(),
        repeatWidth: dimension(MAX_CHART_STITCHES),
        repeatHeight: dimension(MAX_CHART_ROWS),
      })
      .optional(),
    palette: z
      .array(
        z.object({
          id: z.string().min(1).max(200),
          hex,
          name: z.string().trim().min(1).max(MAX_COLOUR_NAME_LENGTH).optional(),
        }),
      )
      .min(2)
      .max(MAX_PALETTE_COLOURS),
    cells: z
      .array(z.array(z.string()).max(MAX_CHART_STITCHES))
      .max(MAX_CHART_ROWS),
    stitchActions: z
      .array(z.array(stitchActionSchema).max(MAX_CHART_STITCHES))
      .max(MAX_CHART_ROWS)
      .optional(),
    stitchPalette: z
      .array(stitchPaletteActionSchema)
      .max(MAX_CHART_STITCHES * MAX_CHART_ROWS)
      .refine((v) => new Set(v).size === v.length)
      .optional(),
    stitchColors: z.partialRecord(stitchPaletteActionSchema, hex).optional(),
    stitchCellColors: z
      .array(z.array(hex.nullable()).max(MAX_CHART_STITCHES))
      .max(MAX_CHART_ROWS)
      .optional(),
  })
  .superRefine((doc, ctx) => {
    const garment = doc.garment;
    if (garment?.crownColours) {
      const palette = new Set(doc.palette.map(({ id }) => id));
      if (
        !hatCrownColours(doc as ChartDocument) ||
        garment.crownColours.some((row) => row.some((id) => !palette.has(id)))
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["garment", "crownColours"],
          message:
            "Crown colours must match the live stitches and use the chart palette.",
        });
      }
    }
    if (
      garment?.crownDecreaseRounds ||
      garment?.crownStartOffset !== undefined
    ) {
      const stitches = doc.width * garment.repeats;
      const error =
        garment.kind !== "hat" ||
        stitches < 24 ||
        stitches > 256 ||
        stitches % 4
          ? "Custom crown shaping needs a supported hat cast-on."
          : hatCrown(stitches, garment.crownStyle, garment.spiralPlainRounds, {
              decreaseRounds: garment.crownDecreaseRounds,
              startOffset: garment.crownStartOffset,
            }).placementError;
      if (error)
        ctx.addIssue({ code: "custom", path: ["garment"], message: error });
    }
    if (
      doc.garment?.footChartRows &&
      (doc.garment.kind !== "sock" || doc.garment.footChartRows >= doc.height)
    )
      ctx.addIssue({
        code: "custom",
        path: ["garment", "footChartRows"],
        message: "A foot chart must leave at least one leg round.",
      });
    if (doc.yoke && doc.garment)
      ctx.addIssue({
        code: "custom",
        message: "A chart can only have one garment plan.",
      });
    if (doc.yoke) {
      let expected: ChartDocument;
      try {
        expected = cloneDocument(yokeChart(doc.yoke).document);
      } catch {
        ctx.addIssue({
          code: "custom",
          message: "Yoke chart exceeds the supported chart bounds.",
        });
        return;
      }
      const actual = cloneDocument(doc as ChartDocument);
      const fields = [
        "width",
        "height",
        "cells",
        "stitchActions",
        "palette",
        "gaugeStitches",
        "gaugeRows",
        "gaugeMeasure",
        "gaugeUnit",
        "stitchPalette",
        "stitchColors",
        "stitchCellColors",
      ] as const;
      if (
        fields.some(
          (key) =>
            !(
              key === "stitchPalette" &&
              doc.yoke?.version === 1 &&
              doc.yoke.stitchPalette === undefined
            ) && JSON.stringify(actual[key]) !== JSON.stringify(expected[key]),
        )
      )
        ctx.addIssue({
          code: "custom",
          message: "Yoke chart does not match its shaping plan.",
        });
    }
    const ids = new Set(doc.palette.map((entry) => entry.id));
    const validMatrix = (matrix: unknown[][] | undefined) =>
      !matrix ||
      (matrix.length === doc.height &&
        matrix.every((row) => row.length === doc.width));
    if (
      ids.size !== doc.palette.length ||
      !validMatrix(doc.cells) ||
      !doc.cells.every((row) => row.every((id) => ids.has(id))) ||
      !validMatrix(doc.stitchActions) ||
      !validMatrix(doc.stitchCellColors) ||
      (doc.guides &&
        (doc.guides.repeatWidth > doc.width ||
          doc.guides.repeatHeight > doc.height))
    ) {
      ctx.addIssue({ code: "custom", message: "Invalid chart matrix." });
    }
  });
export function readChartDocument(value: unknown): ChartDocument {
  const parsed = chartDocumentSchema.safeParse(value);
  if (!parsed.success) {
    const yokeIssue = parsed.error.issues.find(
      (issue) =>
        issue.code === "custom" &&
        issue.path.length === 1 &&
        issue.path[0] === "yoke",
    );
    throw new HttpError(
      yokeIssue?.message ??
        "The chart contains invalid colours, stitches, or dimensions.",
    );
  }
  // Supply defaults for older files only after validating their contents.
  return cloneDocument(parsed.data as ChartDocument);
}
export const previewSettingsSchema = z
  .object({
    yokeView: z.enum(["whole", "repeat", "chart", "front", "back"]).optional(),
    sockChartView: z.enum(["leg", "foot", "both"]).optional(),
    hatChartView: z.enum(["repeat", "whole"]).optional(),
    hatViewingRepeat: z.number().int().min(0).max(255).optional(),
    hatEditScope: z.enum(["one", "all"]).optional(),
    drawingUpsideDown: z.boolean().optional(),
    floatWarningsEnabled: z.boolean().optional(),
    floatWarningLimit: z.number().int().min(1).max(maxFloatLimit).optional(),
    knitTexture: z
      .union([z.enum(knitTextures), z.literal("blown")])
      .transform((texture) => (texture === "blown" ? "wool" : texture))
      .optional(),
    repeatX: z.number().int().min(1).max(3).default(1),
    repeatY: z.number().int().min(1).max(3).default(1),
    repeatStyle: z.enum(["normal", "mirrored"]).default("normal"),
    renderedRepeatX: z.number().int().min(1).max(3).optional(),
    renderedRepeatY: z.number().int().min(1).max(3).optional(),
    renderedRepeatStyle: z.enum(["normal", "mirrored"]).optional(),
  })
  .transform((v) => ({
    ...v,
    renderedRepeatX: v.renderedRepeatX ?? v.repeatX,
    renderedRepeatY: v.renderedRepeatY ?? v.repeatY,
    renderedRepeatStyle: v.renderedRepeatStyle ?? v.repeatStyle,
  }));
export type PreviewSettings = z.output<typeof previewSettingsSchema>;
export function createPreviewSettings(value: unknown = {}): PreviewSettings {
  return previewSettingsSchema.parse(value);
}
export const knitProgressSchema = z.object({
  // A hat combines a stored chart, up to 100 solid brim rounds and
  // up to MAX_CHART_ROWS crown rounds plus the paired finishing round.
  row: z
    .number()
    .int()
    .min(1)
    .max(MAX_CHART_ROWS * 2 + 101)
    .default(1),
  stitch: z
    .number()
    .int()
    .min(0)
    .max(Math.max(MAX_CHART_STITCHES, 256))
    .default(0),
  section: z.number().int().min(0).max(39).optional(),
  viewSection: z.number().int().min(0).max(319).optional(),
  sectionColumns: z.number().int().min(25).max(200).optional(),
  cableRepeat: z
    .object({
      startRow: z
        .number()
        .int()
        .min(0)
        .max(MAX_CHART_ROWS - 1),
      endRow: z
        .number()
        .int()
        .min(0)
        .max(MAX_CHART_ROWS - 1),
      startColumn: z
        .number()
        .int()
        .min(0)
        .max(MAX_CHART_STITCHES - 1),
      endColumn: z
        .number()
        .int()
        .min(0)
        .max(MAX_CHART_STITCHES - 1),
    })
    .optional(),
  // Keep earlier workspace values readable; Knit Mode uses the new default.
  sockSectionRows: z.literal([...sockSectionSizes, 10, 15, 20]).optional(),
  shortRowNoteSeen: z.boolean().optional(),
  trimBorder: z.boolean().default(false),
  markerStyle: z
    .enum(["none", "flower", "heart", "star", "yarn"])
    .default("flower"),
});
export type KnitProgress = z.output<typeof knitProgressSchema>;
export function clampKnitProgress(
  progress: KnitProgress,
  document: ChartDocument,
): KnitProgress {
  const { section, ...rest } = progress;
  if (document.garment?.kind === "hat") {
    const layout = garmentChartLayout(document);
    if (layout?.valid) {
      const { settings, stitches } = layout;
      const crown = hatCrownPlan(settings, stitches);
      const baseRounds =
        document.height + (settings.brim === "solid" ? settings.trimRounds : 0);
      const row = Math.min(progress.row, baseRounds + crown.rounds);
      const endingStitches = crown.counts[Math.max(0, row - baseRounds)];
      return {
        ...rest,
        row,
        stitch: Math.min(progress.stitch, endingStitches),
      };
    }
  }
  return {
    ...rest,
    row: Math.min(progress.row, document.height),
    stitch: Math.min(
      progress.stitch,
      document.yoke ? MAX_CHART_STITCHES : document.width,
    ),
    ...(document.yoke && section !== undefined
      ? { section: Math.min(section, document.yoke.measurements.repeats - 1) }
      : {}),
  };
}
