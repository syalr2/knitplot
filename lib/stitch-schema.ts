import { z } from "zod";
import { cableActions, MAX_CHART_STITCHES } from "./chart";
import { isCrossCableAction, type CrossCableAction } from "./cable-cross";

const baseStitchPaletteActionSchema = z.enum([
  "purl",
  "no-stitch",
  "cast-on",
  "m1l",
  "m1r",
  "kfb",
  "inc",
  "ssk",
  "k2tog",
  "cdd",
  "dec",
  "bind-off",
  "ktbl",
  "yo",
  "ssk3",
  "k3tog",
  "p2tog",
  "lt",
  "rt",
  ...cableActions,
]);
export const stitchPaletteActionSchema = z.union([
  baseStitchPaletteActionSchema,
  z.custom<CrossCableAction>((value) =>
    isCrossCableAction(value, MAX_CHART_STITCHES),
  ),
]);
export const stitchActionSchema = z.union([
  z.literal("knit"),
  stitchPaletteActionSchema,
]);
