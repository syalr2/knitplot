import type { ChartDocument } from "./chart";
import type { ConnectedLoop } from "./connected-preview";
import type { YokeStitchProgram } from "./yoke-stitch-program";

function sameContent(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) || Array.isArray(b))
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((value, index) => sameContent(value, b[index]))
    );
  const left = Object.entries(a).filter(([, value]) => value !== undefined);
  const right = b as Record<string, unknown>;
  return (
    left.length ===
      Object.values(right).filter((value) => value !== undefined).length &&
    left.every(([key, value]) => sameContent(value, right[key]))
  );
}

function sameProgramGeometry(a: YokeStitchProgram, b: YokeStitchProgram) {
  return (
    a === b ||
    (a.mirrored === b.mirrored &&
      sameContent(a.mirroredSections, b.mirroredSections) &&
      sameContent(a.startingCounts, b.startingCounts) &&
      a.rounds.length === b.rounds.length &&
      a.rounds.every((round, r) => {
        const other = b.rounds[r];
        return (
          round === other ||
          (round.length === other.length &&
            round.every((section, s) => {
              const next = other[s];
              return (
                section === next ||
                (section.length === next.length &&
                  section.every(
                    (op, i) =>
                      op.id === next[i].id && op.action === next[i].action,
                  ))
              );
            }))
        );
      }))
  );
}

/** A yoke's loop geometry follows the shaping, not the yarn. */
export function sameYokePreviewGeometry(a: ChartDocument, b: ChartDocument) {
  const left = a.yoke;
  const right = b.yoke;
  return !!(
    left &&
    right &&
    a.height === b.height &&
    a.gaugeStitches / a.gaugeRows === b.gaugeStitches / b.gaugeRows &&
    sameContent(left.measurements, right.measurements) &&
    sameContent(left.shortRows, right.shortRows) &&
    (left.program && right.program
      ? sameProgramGeometry(left.program, right.program)
      : !left.program &&
        !right.program &&
        sameContent(left.events, right.events)) &&
    (left.cells === right.cells ||
      (left.cells.length === right.cells.length &&
        left.cells.every(
          (row, index) => row.length === right.cells[index].length,
        )))
  );
}

export function yokePreviewYarn(
  document: ChartDocument,
  {
    yarnColumn,
    yarnOperation,
    row,
  }: Pick<ConnectedLoop, "yarnColumn" | "yarnOperation" | "row">,
) {
  const project = document.yoke;
  if (!project) return undefined;
  const round = project.cells.length - 1 - row;
  if (yarnOperation !== undefined) {
    const operation =
      project.program?.rounds[round]?.[yarnOperation >> 8]?.[
        yarnOperation & 255
      ];
    return operation ? project.palette[operation.color] : undefined;
  }
  if (yarnColumn === undefined) return undefined;
  return yarnColumn < 0
    ? project.palette[0]
    : project.palette[project.cells[round]?.[yarnColumn]];
}

/** Compare render inputs. Shared references are a fast path, not proof that
 * independently restored copies (such as Undo) changed the knitted fabric. */
export function samePreviewFabric(a: ChartDocument, b: ChartDocument) {
  if (a === b) return true;
  if (
    a.gaugeStitches / a.gaugeRows !== b.gaugeStitches / b.gaugeRows ||
    a.height !== b.height
  )
    return false;

  if (a.yoke && b.yoke) {
    return (
      sameContent(a.yoke.palette, b.yoke.palette) &&
      sameContent(a.yoke.measurements, b.yoke.measurements) &&
      sameContent(a.yoke.shortRows, b.yoke.shortRows) &&
      sameContent(a.yoke.program, b.yoke.program) &&
      (Boolean(a.yoke.program) ||
        (sameContent(a.yoke.cells, b.yoke.cells) &&
          sameContent(a.yoke.events, b.yoke.events)))
    );
  }
  if (a.yoke || b.yoke) return false;
  if (!sameContent(a.garment, b.garment)) return false;

  return (
    a.width === b.width &&
    a.palette.length === b.palette.length &&
    a.palette.every(
      ({ id, hex }, index) =>
        id === b.palette[index].id && hex === b.palette[index].hex,
    ) &&
    sameContent(a.cells, b.cells) &&
    (a.stitchActions && b.stitchActions
      ? sameContent(a.stitchActions, b.stitchActions)
      : !(a.stitchActions ?? b.stitchActions)?.some((row) =>
          row.some((action) => action !== "knit"),
        ))
  );
}
