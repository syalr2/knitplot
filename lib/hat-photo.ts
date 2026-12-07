import type { ChartDocument } from "./chart";
import {
  garmentChartLayout,
  hatCrownColours,
  resolveSockYarn,
} from "./garment-studio";
import {
  hatBrimSpan,
  hatCameraTilt,
  hatDepthRatio,
  projectHatSurface,
} from "./hat-projection";
import {
  joinedHatLoopRelief,
  photographedHatLoopRelief,
} from "./hat-loop-relief";
import {
  hatCentredShoulderRows,
  hatCentredWales,
  hatPairedShoulderRows,
  hatPairedWales,
  hatSpiralWales,
} from "./hat-spiral-wales";
import {
  hatCrownRadius,
  hatCrownStitchLayout,
  fitHatCrownRadii,
  wrapHatTurn,
} from "./hat-stitch-layout";
import {
  createStitchReliefSampler,
  swatchReliefContrast,
} from "./stitch-relief";

type RGB = readonly [number, number, number];
export type HatPhotoView = "side" | "crown";
export type HatOrbitModel = {
  body: { h: number; radius: number }[];
  brim: { h: number; radius: number }[];
  brimMin: number;
  brimMax: number;
  brimHeight: number;
  modelHeight: number;
  depthRatio: number;
  scale: number;
  paired: boolean;
};
export const hatOrbitBrimStart = 0.75;
const tau = 2 * Math.PI;
const unit = (value: number) => Math.max(0, Math.min(1, value));
const fraction = (value: number) => value - Math.floor(value);
const knitColourCourse = (course: number, column: number) =>
  course + 0.18 - 0.36 * (2 * Math.abs(fraction(column) - 0.5)) ** 1.75;
const knitColourRound = (course: number, column: number) =>
  Math.floor(knitColourCourse(course, column));
const rgb = (hex: string) =>
  [1, 3, 5].map((i) =>
    Number.parseInt(hex.slice(i, i + 2), 16),
  ) as unknown as RGB;

export function hatPhotoDimensions(
  circumference: number,
  rowGauge: number,
  bodyRows: number,
  crownRows: number,
  visibleBrimRows: number,
) {
  return {
    flatWidth: circumference * 0.475,
    bodyHeight: (10 * bodyRows) / rowGauge,
    crownHeight: (10 * crownRows) / rowGauge,
    brimHeight: (10 * visibleBrimRows) / rowGauge,
  };
}

const crownExponent = 2.35;

export function hatDomeRadius(elevation: number) {
  return Math.sqrt(Math.max(0, 1 - unit(elevation) ** crownExponent));
}

/** At the rim this has the same gentle shoulder as the dome. At the
 * tip it keeps a shallow slope instead of flattening into a hemisphere. */
export function hatSpiralElevation(radius: number, tip = 0.36) {
  return spiralElevation(radius, crownExponent, tip);
}

function spiralElevation(radius: number, exponent: number, tip: number) {
  const r = unit(radius);
  const round = (1 - r * r) ** (1 / exponent);
  const tuck = tip * r * (1 - r) ** 0.9;
  return round - tuck;
}

function automaticSpiralElevation(radius: number) {
  // An almost elliptical cap distributes the change of slope from
  // shoulder to apex. Concentrate the draw-through tuck close to the tip
  // so the last few loops don't have to fill a flat disc.
  const r = unit(radius);
  return Math.sqrt(1 - r * r) - 0.15 * r * (1 - r) ** 3;
}

const spiralProfileSteps = 1024;
const spiralRadiusTable = (elevation: (radius: number) => number) =>
  Array.from({ length: spiralProfileSteps + 1 }, (_, i) => {
    if (i === 0) return 1;
    if (i === spiralProfileSteps) return 0;
    const target = i / spiralProfileSteps;
    let lo = 0;
    let hi = 1;
    for (let j = 0; j < 23; j++) {
      const radius = (lo + hi) / 2;
      if (elevation(radius) > target) lo = radius;
      else hi = radius;
    }
    return (lo + hi) / 2;
  });

const spiralRadii = spiralRadiusTable(hatSpiralElevation);
const automaticSpiralRadii = spiralRadiusTable(automaticSpiralElevation);
export function hatSpiralRadius(elevation: number, automatic = false) {
  const position = unit(elevation) * spiralProfileSteps;
  const step = Math.min(Math.floor(position), spiralProfileSteps - 1);
  const table = automatic ? automaticSpiralRadii : spiralRadii;
  return table[step] + (position - step) * (table[step + 1] - table[step]);
}

export function hatAutomaticCrownDimensions(
  bodyHeight: number,
  crownHeight: number,
  rowPitch: number,
  cameraDepth: number,
) {
  const shoulderLead = Math.min(
    bodyHeight * 0.52,
    crownHeight * 1.04,
    rowPitch * 13,
  );
  const targetRise = crownHeight + rowPitch * 0.38;
  let height = crownHeight;
  for (let i = 0; i < 12; i++) {
    const rim = hatSpiralRadius(shoulderLead / (height + shoulderLead), true);
    height = Math.max(crownHeight * 0.52, targetRise - cameraDepth * rim);
  }
  return { height, shoulderLead };
}

/** The last few three-to-one merges need to land closer to the draw-through.
 * Re-space those courses rather than stretching the yarn across the gaps. */
export function centredGatherProgress(progress: number, totalCourses: number) {
  const span = Math.min(0.4, 4 / totalCourses);
  const start = 1 - span;
  if (progress <= start || progress >= 1) return progress;
  const t = (progress - start) / span;
  return progress - 0.54 * span * t * t * (1 - t);
}

/** Match the last body row's pitch at the first crown row, then fade the
 * correction out so the schedule and gather keep their existing positions. */
export function centredShoulderProgress(
  progress: number,
  bodyPitchRatio: number,
  totalCourses: number,
) {
  const span = Math.min(0.42, 4 / totalCourses);
  if (progress <= 0 || progress >= span) return progress;
  const correction = Math.min(0.85, Math.max(-0.85, bodyPitchRatio - 1));
  const fade = 1 - progress / span;
  return progress + correction * progress * fade * fade;
}

/** Measure courses along the surface, not in screen space. The full
 * body and crown share a pitch; the brim and camera are independent. */
export function hatFabricCourses(
  height: number,
  totalCourses: number,
  radius: (height: number) => number,
  steps = 1440,
) {
  const lengthAt = [0];
  const rise = height / steps;
  let prior = radius(0);
  for (let i = 1; i <= steps; i++) {
    const next = radius(i * rise);
    lengthAt.push(lengthAt[i - 1] + Math.hypot(rise, prior - next));
    prior = next;
  }
  const length = lengthAt[steps];
  const courses = lengthAt.map(
    (distance) => (totalCourses * distance) / length,
  );
  const at = (h: number) => {
    const index = unit(h / height) * steps;
    const lo = Math.min(steps - 1, Math.floor(index));
    return courses[lo] + (index - lo) * (courses[lo + 1] - courses[lo]);
  };
  const heightAtCourse = (course: number) => {
    let lo = 0;
    let hi = steps;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (courses[mid] < course) lo = mid;
      else hi = mid;
    }
    const t = unit((course - courses[lo]) / (courses[hi] - courses[lo]));
    return (lo + t) * rise;
  };
  return { at, heightAtCourse };
}

/** The closing yarn crosses the last loops at the centre. The two small
 * curved strands are bounded in body-stitch units, not a screen-space disc. */
export function hatDrawThroughRelief(x: number, y: number) {
  const curl = (
    u: number,
    v: number,
    rx: number,
    ry: number,
    width: number,
  ) => {
    const distance = (Math.hypot(u / rx, v / ry) - 1) * ry;
    const cover = Math.exp(-((distance / width) ** 2));
    const highlight = Math.exp(-(((distance + 0.025) / (0.57 * width)) ** 2));
    return { cover, light: cover * (25 * highlight - 9) };
  };
  const u = 0.86 * x + 0.51 * y;
  const v = 0.86 * y - 0.51 * x;
  const lower = curl(
    0.54 * u + 0.84 * v - 0.1,
    0.54 * v - 0.84 * u + 0.1,
    0.42,
    0.21,
    0.11,
  );
  const upper = curl(u + 0.07, v - 0.04, 0.49, 0.19, 0.13);
  return {
    cover: 1 - (1 - lower.cover) * (1 - upper.cover),
    light: upper.light + (1 - upper.cover) * lower.light,
  };
}

export function renderHatPhoto(
  ctx: {
    canvas: { width: number; height: number };
    createImageData: (width: number, height: number) => ImageData;
    putImageData: (image: ImageData, x: number, y: number) => void;
  },
  relief: ImageData,
  chart: ChartDocument,
  angle: number,
  foldedBrim: boolean,
  view: HatPhotoView = "side",
  diagnosticCrownRounds: readonly number[] = [],
  cameraTilt = hatCameraTilt,
  interactive = false,
  material?: (model: HatOrbitModel) => void,
) {
  const layout = garmentChartLayout(chart);
  if (!layout?.valid || layout.settings.kind !== "hat") return;
  const { settings, stitches, bodyRows, brimRows, rowGauge, finished } = layout;
  const crownColours = hatCrownColours(chart);
  const crown = hatCrownStitchLayout(
    stitches,
    settings.crownStyle ?? "spiral",
    settings.spiralPlainRounds,
    {
      decreaseRounds: settings.crownDecreaseRounds,
      startOffset: settings.crownStartOffset,
    },
  );
  const spiral =
    (settings.crownStyle ?? "spiral") === "spiral" && crown.rounds.length
      ? hatSpiralWales(crown.rounds, crown.wedges)
      : null;
  const centred = settings.crownStyle === "centred";
  // Preview geometry depends on the rounds that are knitted, not on
  // whether those rounds came from a preset or were entered by hand.
  const fastSpiral = Boolean(
    spiral && crown.rounds.every(({ before, after }) => before > after),
  );
  const shoulderRows = centred ? hatCentredShoulderRows : hatPairedShoulderRows;
  // A draw-through is a tuck, not the width of a second knit round.
  const crownRadius = hatCrownRadius(crown.counts, centred ? 0.46 : undefined);
  const trim = settings.brim === "none" ? 0 : settings.trimRounds;
  const folded = trim > 0 && foldedBrim;
  const { bodyHeight, crownHeight, brimHeight } = hatPhotoDimensions(
    finished,
    rowGauge,
    bodyRows,
    crown.rounds.length,
    trim,
  );
  // The crown's knitted length includes fabric travelling inward along the
  // dome. In side projection it doesn't all add to vertical height.
  // Give the spiral crown a deeper, round-on-head volume instead of
  // compressing its decreasing courses into a shallow cap.
  const depthRatio = spiral ? 1 : hatDepthRatio;
  const modelRadius = (finished / (Math.PI * 2)) * 1.21;
  const depthRise = Math.tan(hatCameraTilt) * depthRatio * modelRadius;
  // A generous continuous shoulder is shared by all decrease styles.
  // Preset spiral paces retain their distinct silhouettes.
  const automaticDimensions = hatAutomaticCrownDimensions(
    bodyHeight,
    crownHeight,
    10 / rowGauge,
    depthRise,
  );
  const domeRise = automaticDimensions.height;
  // A slightly shallower centred crown sends more of the same rounds
  // around the dome, rather than stacking them vertically over the body.
  const projectedCrownHeight = centred
    ? domeRise * 0.86
    : fastSpiral
      ? domeRise * 0.9
      : domeRise;
  const modelHeight = bodyHeight + projectedCrownHeight;
  // On a head, the fabric has already started to curve before the
  // first decrease. Begin bending a few full-width rows earlier, while
  // keeping their stitches, chart coordinates and knitting instructions.
  const shoulderLead = automaticDimensions.shoulderLead;
  const domeStart = bodyHeight - shoulderLead;
  const domeHeight = modelHeight - domeStart;
  const profile = (elevation: number) => hatSpiralRadius(elevation, true);
  const crownRim = profile(shoulderLead / domeHeight);
  const surfaceRadius = (h: number) => profile((h - domeStart) / domeHeight);
  const radiusAtElevation = (elevation: number) =>
    surfaceRadius(bodyHeight + projectedCrownHeight * elevation);
  const radiusForCourse = (progress: number) => {
    const fitted = crownRadius.at(progress * crownRadius.totalCourses);
    const eased = Math.cos((progress * Math.PI) / 2);
    // Place the courses by live stitch count, but spread out the first
    // decrease and absorb a little tension across the dome.
    const radius = fitted * 0.45 + eased * 0.55;
    const gathered = unit((progress - 0.57) / 0.43);
    return radius * (1 - 0.4 * gathered * gathered);
  };
  const { width, height } = ctx.canvas;
  // Frame for brim down in both modes, so folding never zooms the camera.
  const scale = Math.min(
    (width * 0.84) / (2 * modelRadius),
    (height * 0.87) /
      (bodyHeight + crownHeight + brimHeight + modelRadius * 0.34),
  );
  const crownOnly = view === "crown";
  const crownCinch = crown.rounds.map((_, round) => {
    const start = round / crownRadius.totalCourses;
    const end = (round + 1) / crownRadius.totalCourses;
    const rim = radiusForCourse(start);
    const inside = radiusForCourse(end);
    const radialPitch = rim - inside;
    const stitchWidth = ((rim + inside) * Math.PI) / crown.counts[round + 1];
    return (
      1 +
      unit((start - 0.6) / 0.28) *
        Math.max(0, Math.min(0.37, radialPitch / (0.67 * stitchWidth) - 1))
    );
  });
  const rx = Math.min(width, height) * 0.385;
  const ry = rx * depthRatio;
  const origin =
    height / 2 +
    ((modelHeight - brimHeight) * scale * 0.976 * Math.cos(cameraTilt)) /
      (2 * Math.cos(hatCameraTilt));
  const bodyRadius = (h: number) => modelRadius * surfaceRadius(h);
  const span = hatBrimSpan(brimHeight, folded);
  const bodySegments = interactive ? 10 : 24;
  const crownSegments = interactive ? 38 : 88;
  const brimSegments = interactive ? 16 : 32;
  const brimRings = trim
    ? Array.from({ length: brimSegments + 1 }, (_, i) => {
        const t = i / brimSegments;
        const h = span.bottom + (span.top - span.bottom) * t;
        const edge = Math.min(t, 1 - t);
        const lip = folded
          ? 0.036 - 0.017 * Math.exp(-(((edge * brimHeight) / 0.24) ** 2))
          : -0.024 * (1 - t) ** 2;
        return { h, radius: bodyRadius(Math.max(0, h)) + lip * modelRadius };
      })
    : [];
  if (folded) {
    // Turn the cuff back into the body. A disconnected outer wall leaves a
    // transparent annulus from above and shows only a sliver of folded yarn.
    const top = bodyRadius(span.top);
    const overlap = Math.min(0.19, brimHeight * 0.13);
    brimRings.push(
      { h: span.top + overlap * 0.5, radius: top + 0.01 * modelRadius },
      { h: span.top, radius: top - 0.009 * modelRadius },
    );
  }
  const ringsFor = (radius: (elevation: number) => number) => [
    ...Array.from({ length: bodySegments + 1 }, (_, i) => {
      const h = (bodyHeight * i) / bodySegments;
      return { h, radius: bodyRadius(h) };
    }),
    ...Array.from({ length: crownSegments }, (_, i) => {
      const elevation = (i + 1) / crownSegments;
      return {
        h: bodyHeight + projectedCrownHeight * elevation,
        radius: modelRadius * radius(elevation),
      };
    }),
  ];
  const raster = ctx.createImageData(width, height);
  const output = raster.data;
  const colors = new Map(chart.palette.map(({ id, hex }) => [id, rgb(hex)]));
  const main = rgb(chart.palette[0].hex);
  const trimYarn = rgb(resolveSockYarn(chart, settings.brimYarn).hex);
  const sample = createStitchReliefSampler(relief);
  const rotation = wrapHatTurn(angle / tau);
  const radialSteps = 720;
  // Parameterize the same rounded surface by fabric distance. With an
  // inverse count-only map the near-vertical shoulder spent too much of
  // that distance on its first course before the circumference changed.
  let distance = 0;
  const arc = [0];
  for (let i = 1; i <= radialSteps; i++) {
    const a = (i - 1) / radialSteps;
    const b = i / radialSteps;
    distance += Math.hypot(
      projectedCrownHeight / radialSteps,
      modelRadius * (radiusAtElevation(a) - radiusAtElevation(b)),
    );
    arc.push(distance);
  }
  const frontHeight = projectedCrownHeight + depthRise * crownRim;
  const arcWeight = 0.04;
  const guideMap = Array.from({ length: radialSteps + 1 }, (_, index) => {
    const coordinate = index / radialSteps;
    const target = radiusAtElevation(coordinate);
    if (target === crownRim) return 0;
    if (target === 0) return 1;
    const elevation = coordinate;
    const step = elevation * radialSteps;
    const lower = Math.floor(step);
    const fraction = step - lower;
    const arcFraction =
      (arc[lower] + fraction * (arc[lower + 1] - arc[lower])) / distance;
    const frontFraction =
      (projectedCrownHeight * elevation + depthRise * (crownRim - target)) /
      frontHeight;
    // An equal share of surface arc isn't an equal share of visible
    // height under the tilted camera. Balance with the front rise so
    // the loops on the shoulder don't suddenly look a size taller.
    const pitch = frontFraction * (1 - arcWeight) + arcFraction * arcWeight;
    // The forward-facing path has already been fitted to the body gauge.
    const alongFabric = pitch - 0.08 * pitch ** 6 * (1 - pitch);
    let lo = 0,
      hi = 1;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (radiusForCourse(mid) * crownRim > target) lo = mid;
      else hi = mid;
    }
    // Fade the mixed coordinate in after the first few courses. The
    // entry derivative is exactly the same row pitch as the body.
    const blend = unit((arcFraction - 0.08) / 0.32);
    const stitchCountBlend = 0.025 * blend * blend * (3 - 2 * blend);
    return (
      alongFabric * (1 - stitchCountBlend) + ((lo + hi) / 2) * stitchCountBlend
    );
  });
  const guideRadii = guideMap.map((_, i) => radiusAtElevation(i / radialSteps));
  const fittedRadii = guideRadii
    ? fitHatCrownRadii(
        guideRadii,
        guideMap.map((progress) => progress * crownRadius.totalCourses),
        crown.counts,
      ).map((fitted, index) => {
        // Let the rounded head profile lead at the shoulder; the live
        // stitch count has more influence once the crown is underway.
        const progress = index / radialSteps;
        const ease = unit((progress - 0.1) / 0.62);
        const blend = 0.12 + 0.65 * ease * ease * (3 - 2 * ease);
        // Share a tangent with the body surface instead of turning inward
        // an extra amount at the exact point the centred decreases begin.
        const entry = unit((progress * crownRadius.totalCourses) / 2);
        return (
          guideRadii[index] +
          (fitted - guideRadii[index]) * blend * entry * entry * (3 - 2 * entry)
        );
      })
    : null;
  const sampleTable = (table: readonly number[], fraction: number) => {
    const step = unit(fraction) * radialSteps;
    const i = Math.min(radialSteps - 1, Math.floor(step));
    return table[i] + (step - i) * (table[i + 1] - table[i]);
  };
  const fittedRadius = (elevation: number) =>
    fittedRadii
      ? sampleTable(fittedRadii, elevation)
      : radiusAtElevation(elevation);
  const unanchoredMap = guideMap.map((guide, i) => {
    const elevation = i / radialSteps;
    const rise =
      projectedCrownHeight * elevation +
      depthRise * (crownRim - fittedRadius(elevation));
    const pitch = rise / frontHeight;
    // Anchor the visible round centres to the finished mesh, not
    // the provisional outline used to lay out the decrease plan.
    let progress = 0.92 * pitch + 0.08 * guide;
    if (i === radialSteps) return 1;
    if (centred || fastSpiral) {
      // The front pitch alone left too few stitches around the upper
      // crown. Pull the round placement toward the circumference its
      // live stitch count can actually cover, clear of the shoulder.
      const blend = fastSpiral
        ? unit(progress / 0.25)
        : unit((progress - 0.12) / 0.38);
      let lo = 0;
      let hi = crownRadius.totalCourses;
      const radius = fittedRadius(elevation) / crownRim;
      for (let step = 0; step < 16; step++) {
        const course = (lo + hi) / 2;
        if (crownRadius.at(course) > radius) lo = course;
        else hi = course;
      }
      const countProgress = (lo + hi) / (2 * crownRadius.totalCourses);
      const tipBlend = unit((progress - 0.55) / 0.4);
      const countWeight = fastSpiral
        ? 0.38 + 0.34 * tipBlend * tipBlend * (3 - 2 * tipBlend)
        : 0.46;
      progress +=
        countWeight *
        blend *
        blend *
        (3 - 2 * blend) *
        (countProgress - progress);
      if (centred)
        return centredGatherProgress(progress, crownRadius.totalCourses);
    }
    return progress;
  });
  const sideMap = centred
    ? unanchoredMap.map((progress) =>
        centredShoulderProgress(
          progress,
          (projectedCrownHeight * rowGauge) /
            (10 * crownRadius.totalCourses * radialSteps) /
            unanchoredMap[1],
          crownRadius.totalCourses,
        ),
      )
    : unanchoredMap;
  // Keep one course-spacing field from the brim through the shoulder.
  // Fitting the crown in isolation forces its longer path onto too few
  // rounds, even if the very first crown round matches the body gauge.
  const fabricRadius = (h: number) =>
    h < bodyHeight
      ? surfaceRadius(h)
      : fittedRadius((h - bodyHeight) / projectedCrownHeight);
  const surfaceCourses =
    settings.crownStyle === "paired" || spiral || centred
      ? hatFabricCourses(
          modelHeight,
          bodyRows + crownRadius.totalCourses,
          (h) => modelRadius * depthRatio * fabricRadius(h),
        )
      : undefined;
  const pairedWales =
    settings.crownStyle === "paired" && surfaceCourses
      ? hatPairedWales(
          crown.rounds,
          crown.wedges,
          crown.rounds.map((_, round) =>
            fabricRadius(surfaceCourses.heightAtCourse(bodyRows + round + 0.5)),
          ),
          Array.from({ length: hatPairedShoulderRows }, (_, i) =>
            fabricRadius(
              surfaceCourses.heightAtCourse(
                bodyRows - hatPairedShoulderRows + 0.5 + i,
              ),
            ),
          ),
        )
      : undefined;
  const centredWales =
    centred && surfaceCourses
      ? hatCentredWales(
          crown.rounds,
          crown.wedges,
          crown.rounds.map((_, round) =>
            fabricRadius(surfaceCourses.heightAtCourse(bodyRows + round + 0.5)),
          ),
          Array.from({ length: hatCentredShoulderRows }, (_, i) =>
            fabricRadius(
              surfaceCourses.heightAtCourse(
                bodyRows - hatCentredShoulderRows + 0.5 + i,
              ),
            ),
          ),
        )
      : undefined;
  const paired = settings.crownStyle === "paired";
  const trackedShoulder = centredWales ?? pairedWales;
  const photoWales = trackedShoulder ?? spiral;
  const map =
    crownOnly && fittedRadii
      ? sideMap.map((_, i) => {
          const radius = (i * crownRim) / radialSteps;
          if (i === 0) return 1;
          if (i === radialSteps)
            return surfaceCourses
              ? (surfaceCourses.at(bodyHeight) - bodyRows) /
                  crownRadius.totalCourses
              : 0;
          let lo = 0;
          let hi = radialSteps;
          while (hi - lo > 1) {
            const mid = (lo + hi) >> 1;
            if (fittedRadii[mid] > radius) lo = mid;
            else hi = mid;
          }
          const fraction = unit(
            (fittedRadii[lo] - radius) / (fittedRadii[lo] - fittedRadii[hi]),
          );
          if (surfaceCourses)
            return (
              (surfaceCourses.at(
                bodyHeight +
                  ((lo + fraction) * projectedCrownHeight) / radialSteps,
              ) -
                bodyRows) /
              crownRadius.totalCourses
            );
          return sideMap[lo] + fraction * (sideMap[hi] - sideMap[lo]);
        })
      : sideMap;
  const bodyRings = crownOnly ? [] : ringsFor(fittedRadius);
  const projected =
    crownOnly || material
      ? undefined
      : projectHatSurface(
          width,
          height,
          scale,
          origin,
          bodyRings,
          brimRings,
          depthRatio,
          cameraTilt,
          interactive ? 96 : undefined,
        );
  const brimMin = span.bottom;
  const brimMax = Math.max(span.top, ...brimRings.map(({ h }) => h));
  const atlasBrimRow = Math.round(height * hatOrbitBrimStart);
  if (material)
    material({
      body: bodyRings,
      brim: brimRings,
      brimMin,
      brimMax,
      brimHeight,
      modelHeight,
      depthRatio,
      scale: Math.min(
        (672 * 0.84) / (2 * modelRadius),
        (648 * 0.87) /
          (bodyHeight + crownHeight + brimHeight + modelRadius * 0.34),
      ),
      paired,
    });
  // Sample the tangent of the actual surface across the body/crown join.
  // Lighting by stitch-round progress made a flat band appear around
  // the shoulder even when its outline was already smooth.
  const surfaceSlope = crownOnly
    ? undefined
    : Array.from({ length: 257 }, (_, i) => {
        const h = (i * modelHeight) / 256;
        const radius = (at: number) =>
          at <= bodyHeight
            ? bodyRadius(Math.max(0, at))
            : modelRadius *
              fittedRadius((at - bodyHeight) / projectedCrownHeight);
        const a = Math.max(0, h - 0.22);
        const b = Math.min(modelHeight, h + 0.22);
        return (radius(a) - radius(b)) / (b - a);
      });
  const spiralPitch =
    spiral && surfaceCourses && !crownOnly
      ? crown.rounds.map((_, round) => {
          const lower = surfaceCourses.heightAtCourse(bodyRows + round);
          const upper = surfaceCourses.heightAtCourse(bodyRows + round + 1);
          const front =
            upper -
            lower +
            depthRise * (fabricRadius(lower) - fabricRadius(upper));
          // Let the surrounding loops interlock. Removing too much of
          // their height exposes the underlying fabric as a dark band.
          return Math.max(1, Math.min(1.26, (front * rowGauge) / 10));
        })
      : null;
  const ribSize =
    settings.brimRib === "stockinette" || brimRows
      ? 0
      : settings.brimRib === "2x2"
        ? 2
        : 1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pixel = y * width + x;
      const atlasBrim = Boolean(material && y >= atlasBrimRow);
      const zone = material
        ? atlasBrim
          ? brimRings.length
            ? 2
            : 0
          : 1
        : projected?.zones[pixel];
      if (!crownOnly && !zone) continue;
      const h = material
        ? atlasBrim
          ? brimMin +
            ((y + 0.5 - atlasBrimRow) / (height - atlasBrimRow)) *
              (brimMax - brimMin)
          : ((y + 0.5) / atlasBrimRow) * modelHeight
        : (projected?.heights[pixel] ?? modelHeight);
      const brim = zone === 2;
      const dx = (x + 0.5 - width / 2) / rx;
      const dy = (y + 0.5 - height / 2) / ry;
      const radius = Math.hypot(dx, dy);
      const alpha = crownOnly ? unit((1 - radius) * ry + 0.5) : 1;
      if (!alpha) continue;
      const worldTurn = material
        ? (x + 0.5) / width
        : (projected?.turns[pixel] ?? Math.atan2(dx, dy) / tau);
      const lateral = Math.sin(worldTurn * tau);
      const cosine = Math.cos(worldTurn * tau);
      const facing = Math.max(0, cosine);
      const turn = wrapHatTurn(rotation + worldTurn);
      const lookup =
        unit(crownOnly ? radius : (h - bodyHeight) / projectedCrownHeight) *
        radialSteps;
      const sampleIndex = Math.min(radialSteps - 1, Math.floor(lookup));
      const mapped =
        map[sampleIndex] +
        (lookup - sampleIndex) * (map[sampleIndex + 1] - map[sampleIndex]);
      const surfaceCourse =
        surfaceCourses && !brim
          ? crownOnly
            ? bodyRows + mapped * crownRadius.totalCourses
            : surfaceCourses.at(h)
          : undefined;
      const onCrown =
        surfaceCourse === undefined
          ? crownOnly || (!brim && h >= bodyHeight)
          : surfaceCourse >= bodyRows;
      const crownProgress =
        surfaceCourse !== undefined
          ? unit((surfaceCourse - bodyRows) / crownRadius.totalCourses)
          : onCrown
            ? mapped
            : 0;
      const crownCourse = crownProgress * crownRadius.totalCourses;
      const shapingCourse = Math.min(crown.rounds.length - 0.001, crownCourse);
      const localSurfaceRadius = crownOnly
        ? radius * crownRim
        : fabricRadius(h);
      let column = turn * stitches;
      const localCourse = brim
        ? unit(folded ? 1 - h / brimHeight : 1 + h / brimHeight) * trim
        : (surfaceCourse ?? (h * rowGauge) / 10);
      const course = brim
        ? localCourse
        : onCrown
          ? trim + bodyRows + crownCourse
          : trim + localCourse;
      let yarn = main;
      const markedCrownRound = knitColourRound(
        crownCourse,
        onCrown ? crown.column(turn, shapingCourse) : column,
      );
      if (onCrown && diagnosticCrownRounds.includes(markedCrownRound))
        yarn = colors.get(chart.palette[1]?.id) ?? main;
      const bodyColumn = turn * stitches;
      if (!crownOnly || surfaceCourse !== undefined) {
        const rounded = knitColourRound(localCourse, bodyColumn);
        const row = brim
          ? chart.height - 1 - Math.max(0, Math.min(brimRows - 1, rounded))
          : bodyRows - 1 - Math.max(0, Math.min(bodyRows - 1, rounded));
        if (brim && !brimRows) yarn = trimYarn;
        else if (!onCrown || rounded < bodyRows) {
          let yarnColumn = Math.floor(bodyColumn);
          const shoulderRow = rounded - bodyRows;
          if (
            !brim &&
            trackedShoulder &&
            shoulderRow >= -shoulderRows &&
            shoulderRow < 0
          ) {
            const { cell } = trackedShoulder.sample(
              crown.relativeTurn(turn),
              shoulderRow,
              rounded + 1 - localCourse,
              crownOnly ? radius * crownRim : fabricRadius(h),
            );
            yarnColumn =
              (cell + stitches - Math.round(crown.relativeTurn(0) * stitches)) %
              stitches;
          }
          yarn =
            colors.get(chart.cells[row]?.[yarnColumn % chart.width]) ?? main;
        }
      }
      if (onCrown && crownColours) {
        const underColour = yarn;
        const surface = localSurfaceRadius;
        const lanes = trackedShoulder ?? spiral;
        const last = crown.rounds.length - 1;
        const stitchAt = (round: number) => {
          const source = round + 1 - crownCourse;
          if (lanes) {
            const loop = lanes.sample(
              crown.relativeTurn(turn),
              round,
              source,
              surface,
            );
            return { output: loop.output, x: unit(loop.x + 0.5) };
          }
          const frame = crown.loopFrame(turn, round, 1 - source);
          return {
            output: Math.floor(frame.column),
            x: fraction(frame.column),
          };
        };
        const geometric = Math.min(last, Math.floor(crownCourse));
        const first = stitchAt(geometric);
        // Follow the curve of a loop where colours meet between rounds,
        // instead of drawing a straight stripe through the yarn legs.
        const colourCourse = knitColourCourse(
          crownCourse,
          Math.min(0.9999, first.x),
        );
        const getYarn = (index: number) => {
          const round = Math.min(last, Math.max(0, index));
          const { output } = round === geometric ? first : stitchAt(round);
          return colors.get(crownColours[round]?.[output]) ?? main;
        };
        const round = Math.floor(colourCourse);
        yarn = getYarn(round);
        // Soften only the narrow contact between two yarn loops. The
        // rest of the loop keeps the chart colour, even at a decrease.
        const edge = Math.round(colourCourse);
        const edgeDistance = colourCourse - edge;
        if (edge > 0 && edge <= last && Math.abs(edgeDistance) < 0.06) {
          const below = getYarn(edge - 1);
          const above = getYarn(edge);
          if (below !== above) {
            const t = (edgeDistance + 0.06) / 0.12;
            const mix = t * t * (3 - 2 * t);
            yarn = [
              below[0] + mix * (above[0] - below[0]),
              below[1] + mix * (above[1] - below[1]),
              below[2] + mix * (above[2] - below[2]),
            ];
          }
        }
        if (fastSpiral && round >= 0 && round <= last) {
          const active = crown.rounds[round];
          const owner = round === geometric ? first : stitchAt(round);
          if (
            active.before > active.after &&
            owner.output % active.after === 0
          ) {
            // A decrease stitches through two loops: near the foot of the
            // new V their outer legs are still visible in the old colours.
            // Do not paint the entire two-parent footprint with the new yarn.
            const foot = unit((round + 0.72 - crownCourse) / 0.46);
            const outer = unit((Math.abs(owner.x - 0.5) - 0.24) / 0.25);
            const cover = 0.84 * foot * outer * outer * (3 - 2 * outer);
            if (cover) {
              const under = round === 0 ? underColour : getYarn(round - 1);
              if (under !== yarn)
                yarn = [
                  yarn[0] + cover * (under[0] - yarn[0]),
                  yarn[1] + cover * (under[1] - yarn[1]),
                  yarn[2] + cover * (under[2] - yarn[2]),
                ];
            }
          }
        }
      }
      // The orbit shader adds camera light. Keep the fabric's own shadows
      // (recessed purls and the folded edge) baked into its texture.
      let light = material ? 1 : 0.971 - 0.095 * dx - 0.055 * dy;
      if (surfaceSlope && !material) {
        const at = unit(h / modelHeight) * 256;
        const i = Math.min(255, Math.floor(at));
        const up = brim
          ? 0
          : surfaceSlope[i] +
            (at - i) * (surfaceSlope[i + 1] - surfaceSlope[i]);
        const forward = cosine / depthRatio;
        const length = Math.sqrt(
          lateral * lateral + forward * forward + up * up,
        );
        if (paired && !brim) {
          // A broad, high frontal light lets the whole dome read as one
          // surface. Base it on the normal, not the location of a decrease,
          // so the highlight does not track a wedge as the hat turns.
          const diffuse =
            (-0.15 * lateral + 0.72 * forward + 0.68 * up) / length;
          light = 0.77 + 0.27 * Math.max(0, diffuse);
        } else {
          const diffuse =
            (-0.23 * lateral + 0.82 * forward + 0.52 * up) / length;
          light = 0.89 + 0.145 * diffuse;
        }
      }
      if (!crownOnly && folded) {
        const lip = h - span.top;
        if (brim) light += 0.054 * Math.exp(-(((lip + 0.05) / 0.18) ** 2));
        else if (lip >= 0) light -= 0.044 * Math.exp(-((lip / 0.16) ** 2));
      }
      if (brim && ribSize) {
        // Purl columns are recessed and narrower than the raised knit ribs.
        const width = ribSize * 2;
        const repeat = Math.floor(column / width);
        const within = column - repeat * width;
        column =
          repeat * width +
          (within < ribSize * 1.13
            ? within / 1.13
            : ribSize + (within - ribSize * 1.13) / 0.87);
      }
      // Chart rounds are counted bottom-up; the relief atlas is read top-down.
      const sampleCourse = -course;
      let fibre = sample(column, sampleCourse) - 127;
      if (!brim) {
        const fromShoulder = onCrown ? crownCourse : localCourse - bodyRows;
        const localRadius = localSurfaceRadius;
        // Keep the chart's photographed loops during a drag. Only skip
        // the secondary procedural relief, which is costly and subtle.
        const structure = interactive
          ? 0
          : joinedHatLoopRelief(fromShoulder, (round, source) => {
              const row = crown.rounds[round];
              // After the final active round there is only the draw-through,
              // not a duplicate row of knit Vs stretched across the apex.
              if (round >= crown.rounds.length) return null;
              if (spiral && round >= -1 && round <= crown.rounds.length) {
                const laneRound = Math.min(round, crown.rounds.length - 1);
                return {
                  column,
                  lean: 0,
                  cinch: Math.max(
                    crownCinch[round] ?? 1,
                    1 + ((spiralPitch?.[round] ?? 1) - 1) * facing,
                  ),
                  stitch: spiral.sample(
                    crown.relativeTurn(turn),
                    laneRound,
                    source,
                    localRadius,
                  ),
                };
              }
              if (
                trackedShoulder &&
                round >= -shoulderRows &&
                round < crown.rounds.length
              ) {
                return {
                  column,
                  lean: 0,
                  cinch: crownCinch[round],
                  stitch: trackedShoulder.sample(
                    crown.relativeTurn(turn),
                    round,
                    source,
                    localRadius,
                  ),
                };
              }
              if (!row)
                return round > crown.rounds.length
                  ? null
                  : {
                      column:
                        round < 0
                          ? turn * stitches
                          : wrapHatTurn(
                              crown.relativeTurn(turn) - crown.closurePhase,
                            ) * crown.counts.at(-1)!,
                      lean: 0,
                    };
              const frame = crown.loopFrame(turn, round, 1 - source);
              return {
                ...frame,
                lean: 0,
                cinch: crownCinch[round],
                // Width is measured against the body yarn on the surface,
                // not the unusually broad cell a decrease may be joining.
                widthScale: Math.max(
                  1,
                  Math.min(
                    1.14 + 0.51 * frame.parentWeight,
                    frame.widthTurns * localRadius * stitches,
                  ),
                ),
              };
            });
        const shoulderBlend = unit((fromShoulder + 3) / 3);
        // Only fine yarn grain past the shoulder: a second full knit grid
        // would ghost across the loops when the stitch count changes.
        const grain = sample(turn * stitches * 4.13, sampleCourse * 4.71) - 127;
        const atlasWeight = 0.3 * (1 - shoulderBlend);
        const gather = unit((crownProgress - 0.85) / 0.15);
        fibre =
          fibre * atlasWeight +
          grain * (0.1 + 0.13 * shoulderBlend) +
          structure * (0.9 - atlasWeight) * (1 - 0.6 * gather * gather);
        if (photoWales) {
          const start = trackedShoulder ? -shoulderRows : -1;
          const photoBlend = unit(fromShoulder - start + 0.35);
          const base = sample(column, sampleCourse) - 127;
          const offset = Math.round(crown.relativeTurn(0) * stitches);
          const photographed = photoBlend
            ? photographedHatLoopRelief(
                fromShoulder,
                (round, source) =>
                  round >= start && round < crown.rounds.length
                    ? photoWales.sample(
                        crown.relativeTurn(turn),
                        round,
                        source,
                        localRadius,
                      )
                    : null,
                (cell, round, x, y) =>
                  sample.crop(
                    (cell + stitches - offset) % stitches,
                    -trim - bodyRows - round - 1,
                    x,
                    y,
                  ) - 127,
              )
            : 0;
          fibre =
            (base * (1 - photoBlend) + photographed * photoBlend) *
              (1 - 0.45 * gather * gather) +
            structure * (0.08 + 0.14 * gather);
        }
      }
      if (
        brim &&
        ((folded && settings.brimRib === "stockinette" && !brimRows) ||
          (ribSize > 0 &&
            Math.floor(column / ribSize) % 2 === (folded ? 0 : 1)))
      ) {
        const x = fraction(column) - 0.5;
        const y = fraction(sampleCourse);
        const variation =
          sample(Math.floor(column) + 0.5, Math.floor(sampleCourse) + 0.5) -
          127;
        const arc = 0.46 + 0.71 * x * x + variation * 0.0016;
        const thread = Math.exp(-((x / 0.36) ** 4));
        const highlight = Math.exp(-(((y - arc + 0.075) / 0.16) ** 2));
        const shadow = Math.exp(-(((y - arc - 0.13) / 0.14) ** 2));
        fibre = fibre * 0.48 + thread * (19 * highlight - 15 * shadow);
        light *= 0.91;
      }
      if (crownOnly)
        fibre *= 0.42 + 0.58 * unit(radius / (centred ? 0.045 : 0.075));
      if (paired && !brim && fibre < 0) {
        // Fill the darkest yarn pockets under the same broad light without
        // losing the highlights that distinguish a knitted V from its join.
        const deepShadow = Math.max(0, -fibre - 5);
        fibre /= 1 + 0.014 * deepShadow;
      }
      if (onCrown) {
        // Close the centre with actual crossing strands rather than a blank
        // patch or another row of oversized Vs. The knot is fixed to the hat
        // as it rotates and has the same physical size at any gauge.
        const inStitches = (localSurfaceRadius * stitches) / tau;
        const aperture = unit((0.86 - inStitches) / 0.22);
        const gathering = aperture * aperture * (3 - 2 * aperture);
        if (gathering > 0) {
          const phase = crown.relativeTurn(turn) * tau;
          const u = Math.sin(phase) * inStitches;
          const v = Math.cos(phase) * inStitches;
          const strand = hatDrawThroughRelief(u, v);
          const grain = sample(2.5 + 2.1 * u, 2.5 + 2.1 * v) - 127;
          const tuft = strand.light + grain * (0.24 + 0.55 * strand.cover) - 4;
          fibre += gathering * (tuft - fibre);
        }
      }
      if (!crownOnly && !material) {
        // At a small display size the two yarn legs can fall below pixel
        // resolution. Soften relief (not chart colours) before those
        // repeated highlights alias into bands across the knit.
        const live = onCrown
          ? crown.counts[
              Math.max(
                1,
                Math.min(crown.rounds.length, Math.floor(crownCourse) + 1),
              )
            ]
          : stitches;
        const tangent = Math.hypot(
          cosine,
          lateral * depthRatio * Math.sin(cameraTilt),
        );
        const pixelPitch =
          (scale * modelRadius * tau * localSurfaceRadius * tangent) / live;
        const clear = unit((pixelPitch - 1.5) / 3);
        fibre *= 0.24 + 0.76 * clear * clear * (3 - 2 * clear);
      }
      const i = (y * width + x) * 4;
      const contrast = swatchReliefContrast(...yarn);
      for (let channel = 0; channel < 3; channel++)
        output[i + channel] =
          yarn[channel] *
            (light + fibre * 0.0071 * (0.65 + 0.35 * contrast)) +
          Math.max(0, fibre) * 0.19;
      output[i + 3] = alpha * 255;
    }
  }
  ctx.putImageData(raster, 0, 0);
}
