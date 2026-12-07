import type { ChartDocument } from "./chart";
import { renderHatPhoto, type HatPhotoView } from "./hat-photo";
import {
  garmentChartLayout,
  resolveSockYarn,
  plannedSockFootRows,
  sockPartRows,
  sockToeSchedule,
  sockToeStitchesAfterRounds,
  type Heel,
} from "./garment-studio";
import { createSockStitchLayout } from "./sock-stitch-layout";
import { buildSockInstepJoin } from "./sock-instep-join";
import {
  buildFlatSockJoin,
  buildSockHeelEdgeJoin,
  flatHeelStitchFrame,
  flatSockRibFrame,
  flatSockToeShift,
  mapSockHeelCourses,
  shortRowHeelCorner,
  shortRowHeelLowerEdge,
  shortRowHeelPatchTip,
  shortRowHeelTurnTip,
  shortRowHeelUpperEdge,
} from "./sock-flat-lay";
import {
  createStitchReliefSampler,
  swatchReliefContrast,
} from "./stitch-relief";

type RGB = readonly [number, number, number];
const clamp = (n: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, n));
const wrap = (n: number, size: number) => ((n % size) + size) % size;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
// A knitted colour boundary follows the loop rather than a horizontal
// pixel-art edge. Keep the stitch count and direction unchanged.
function loopRound(course: number, column: number) {
  const across = Math.abs(wrap(column, 1) - 0.5);
  return Math.floor(course + 0.23 - 0.92 * across);
}
const ease = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
const rgb = (hex: string): RGB =>
  [1, 3, 5].map((i) =>
    Number.parseInt(hex.slice(i, i + 2), 16),
  ) as unknown as RGB;

const footSlope = 1.15;
const footCos = 1 / Math.hypot(1, footSlope);
const footSin = footSlope * footCos;
const footStart = 63;
const toeStart = 176;
const toeTip = 249;
const sockTop = 45;
const sockLegEnd = 237;
const sockLegSpan = sockLegEnd - sockTop;
const sockLegWidth = 133;
const flatSockFootWidth = 131;
const flapSockFootWidth = 123;
const turnAngle = Math.atan2(footCos, footSin);

// The straight foot is defined in its own frame, not by guessing horizontal
// offsets on a diagonal silhouette. The toe only narrows past toeStart.
function footPoint(along: number, across: number): [number, number] {
  return [
    210 + along * footCos - across * footSin,
    284 + along * footSin + across * footCos,
  ];
}
const sockOutline = [
  ["M", 143, 45],
  ["L", 276, 45],
  ["C", 274, 111, 272, 174, 275, 226],
] as const;
const sockInstepOutline = (halfFoot: number) => [
  ["C", 277, 253, 290, 275, ...footPoint(72, -halfFoot)],
] as const;
const flapInstepOutline = (halfFoot: number) => [
  ["C", 278, 253, 301, 282, ...footPoint(72, -halfFoot)],
] as const;
const sockFootOutline = (halfFoot: number) => [
  [
    "C",
    ...footPoint(106, -halfFoot),
    ...footPoint(147, -halfFoot),
    ...footPoint(toeStart, -halfFoot),
  ],
  [
    "C",
    ...footPoint(210, -halfFoot),
    ...footPoint(230, -49),
    ...footPoint(241, -26),
  ],
  [
    "C",
    ...footPoint(toeTip, -11),
    ...footPoint(toeTip, 2),
    ...footPoint(245, 16),
  ],
  [
    "C",
    ...footPoint(238, 42),
    ...footPoint(213, halfFoot),
    ...footPoint(toeStart, halfFoot),
  ],
  [
    "C",
    ...footPoint(146, halfFoot),
    ...footPoint(108, halfFoot),
    ...footPoint(79, halfFoot),
  ],
] as const;

// Trace the reference heel's low back apex and the shallow reverse curve
// into the sole. Keep the variable-width and variable-length zones intact.
const flapHeelOutline = [
  ["C", 201, 365, 186, 354, 157, 345],
  ["C", 134, 338, 119, 322, 123, 300],
  ["C", 129, 268, 141, 251, 141, 219],
] as const;
const shortRowHeelOutline = (halfFoot: number) => [
  [
    "C",
    // Match the straight sole's tangent before easing into the heel.
    // Keep this handle on the foot side of the axial scaling break.
    ...footPoint(footStart + 2, halfFoot),
    // Continue into the existing heel pocket along its own tangent.
    ...shortRowHeelCorner[0].map(
      (value, axis) => value + 1.3 * (value - shortRowHeelCorner[1][axis]),
    ),
    ...shortRowHeelCorner[0],
  ],
  [
    "C",
    ...shortRowHeelCorner[1],
    ...shortRowHeelCorner[2],
    ...shortRowHeelCorner[3],
  ],
  ["C", 129, 276, 141, 266, 141, 219],
] as const;
const sockBack = [["C", 144, 156, 143, 100, 143, 45]] as const;

export function sockHeelPatch(x: number, y: number, flap: boolean) {
  const top = flap ? 248 + 0.2 * (x - 140) : shortRowHeelUpperEdge(x);
  const edge = flap
    ? 184 - 0.12 * (y - 258) - 5 * ease((y - 304) / 30)
    : shortRowHeelLowerEdge(y);
  return { top, edge, depth: Math.min(y - top, edge - x) };
}

export function hatCrownProfile(progress: number, remaining: number) {
  const dome = Math.max(0, 1 - clamp(progress) ** 2.65) ** 0.44;
  // Decreases still affect the outline, but the fabric does not collapse
  // straight to the live-stitch circumference at each round.
  return dome * (0.88 + 0.12 * Math.sqrt(clamp(remaining)));
}

/** Scale the leg above the ankle separately from the foot past the heel.
 * Stretch the foot along its axis, never across it: after the gusset, the
 * leg and foot represent the same circumference. Keep the heel pocket. */
export function sockPreviewGeometry(
  legCm: number,
  footCm: number,
  circumference: number,
  heel: Heel = "short-row",
  shaped?: { footScale: number; toeScale: number },
) {
  const girth = clamp(circumference / 20, 0.55, 1.75);
  const legScale = clamp(legCm / (18 * girth), 0.07, 5);
  const footScale =
    shaped?.footScale ?? clamp(footCm / (27 * girth), 0.36, 1.85);
  const toeScale = shaped?.toeScale ?? footScale;
  const legShift = sockLegSpan * (legScale - 1);
  const footWidth = heel === "flap" ? flapSockFootWidth : flatSockFootWidth;
  const halfFoot = footWidth / 2;
  function stretchFoot(
    x: number,
    y: number,
    inverse = false,
  ): [number, number] {
    const along = (x - 210) * footCos + (y - 284) * footSin;
    const split = footStart + (toeStart - footStart) * footScale;
    const mapped =
      along <= footStart
        ? along
        : inverse
          ? along < split
            ? footStart + (along - footStart) / footScale
            : toeStart + (along - split) / toeScale
          : along < toeStart
            ? footStart + (along - footStart) * footScale
            : split + (along - toeStart) * toeScale;
    const shift = mapped - along;
    return [x + shift * footCos, y + shift * footSin];
  }
  function project(x: number, y: number): [number, number] {
    if (y < sockLegEnd) return [x, sockTop + (y - sockTop) * legScale];
    const [footX, footY] = stretchFoot(x, y);
    return [footX, footY + legShift];
  }
  function unproject(x: number, y: number): [number, number] {
    return y < sockLegEnd + legShift
      ? [x, sockTop + (y - sockTop) / legScale]
      : stretchFoot(x, y - legShift, true);
  }
  const points: Array<[number, number]> = [];
  const path =
    [
      ...sockOutline,
      ...(heel === "flap"
        ? flapInstepOutline(halfFoot)
        : sockInstepOutline(halfFoot)),
      ...sockFootOutline(halfFoot),
      ...(heel === "flap" ? flapHeelOutline : shortRowHeelOutline(halfFoot)),
      ...sockBack,
    ]
      .map(([command, ...coordinates]) => {
        const mapped = [];
        for (let i = 0; i < coordinates.length; i += 2) {
          const p = project(coordinates[i], coordinates[i + 1]);
          points.push(p);
          mapped.push(p.join(" "));
        }
        return command + mapped.join(" ");
      })
      .join(" ") + " Z";
  const xs = points.map(([x]) => x),
    ys = points.map(([, y]) => y);
  return {
    path,
    project,
    unproject,
    legScale,
    footScale,
    legWidth: sockLegWidth,
    footWidth,
    bounds: {
      left: Math.min(...xs),
      right: Math.max(...xs),
      top: Math.min(...ys),
      bottom: Math.max(...ys),
    },
  };
}

/** Project the visible heel edges into the same stitch grid as the leg and foot. */
export function sockPreviewHeelAnchor(
  project: ReturnType<typeof sockPreviewGeometry>["project"],
  frame: (x: number, y: number) => { round: number; across: number },
  reach: number,
  bodyRows: number,
) {
  const source = (x: number, y: number) => frame(...project(x, y));
  const { x: tipX, y: tipY } = shortRowHeelPatchTip;
  const tip = source(tipX, tipY);
  const upper = [tip];
  const lower = [tip];
  for (let i = 1; i <= 72; i++) {
    const t = i / 72;
    const x = mix(tipX, 104, t);
    const y = mix(tipY, 385, t);
    upper.push(source(x, sockHeelPatch(x, 0, false).top));
    lower.push(source(sockHeelPatch(0, y, false).edge, y));
  }
  return buildSockHeelEdgeJoin(upper, lower, tip, reach, bodyRows);
}

export function fitSockPreviewRounds(
  layout: NonNullable<ReturnType<typeof garmentChartLayout>>,
  footChartRows: number,
) {
  const { settings, stitches, bodyRows, rowGauge } = layout;
  const legCm = ((bodyRows + settings.trimRounds) * 10) / rowGauge;
  const trim = settings.trimRounds;
  const flatSock = settings.heel !== "flap";
  const toe = sockToeSchedule(stitches, settings.toeRounds);
  const footRounds = Math.max(
    1,
    footChartRows ||
      plannedSockFootRows(
        stitches,
        settings.footLength,
        rowGauge,
        settings.heel,
        settings.toeRounds,
      ),
  );
  const stitchLayout = createSockStitchLayout(
    stitches,
    trim,
    bodyRows,
    settings.heel,
  );
  const toeRound = stitchLayout.firstFoot + footRounds;

  // Finished length includes the distance behind the ankle as well as the toe.
  // The flat lay is a relaxed illustration, not a fit diagram. The narrowest
  // plans get a little visual width in both panels, without changing stitch
  // counts. Ease out the allowance on wider socks to keep sizing discernible.
  const slenderness = (2 * settings.footLength) / layout.finished;
  const spread = flatSock ? 1 + 0.12 * ease((slenderness - 2) / 0.75) : 1;
  const illustratedCircumference = layout.finished * spread;
  const unitsPerCm = (2 * sockLegWidth) / illustratedCircumference;
  const heelBack = flatSock ? shortRowHeelTurnTip : { x: 123, y: 300 };
  const heelAlong =
    (heelBack.x - 210) * footCos + (heelBack.y - 284) * footSin;
  const measuredSpan = Math.max(
    (toeTip - footStart) * 0.2,
    heelAlong + settings.footLength * unitsPerCm - footStart,
  );
  const toeSpan = Math.min(
    measuredSpan * 0.8,
    (toe.rounds * 10 * unitsPerCm) / rowGauge,
  );
  const sock = sockPreviewGeometry(
    legCm,
    settings.footLength,
    illustratedCircumference,
    settings.heel,
    {
      footScale: (measuredSpan - toeSpan) / (toeStart - footStart),
      toeScale: toeSpan / (toeTip - toeStart),
    },
  );
  // The planned afterthought uses the same visual join as short-row;
  // its construction and written instructions are still separate.
  const buildJoin = (sock: ReturnType<typeof sockPreviewGeometry>) => {
    const [originX, originY] = sock.project(210, 284);
    const legRounds = trim + bodyRows;
    let rowPitch = (originY - sockTop) / legRounds;
    // The independent flap grid ends earlier than the front leg.
    // Keep the prior pitch for its slipped rows and pickup texture.
    const flapRowPitch =
      ((284 - (132 * (1 - footSin)) / footCos - sockTop) * sock.legScale +
        132 * 0.135) /
      (trim + bodyRows);
    const stitchPitch = (2 * sockLegWidth) / stitches;
    const radius = 128;
    if (flatSock) {
      // The straight shaft plus the first half of the bend contain
      // exactly the cuff and leg rounds. Do not borrow rows from the foot.
      const halfArc = (radius * turnAngle) / 2;
      const tangent = radius * Math.tan(turnAngle / 2);
      rowPitch = (originY - sockTop - tangent + halfArc) / legRounds;
    }
    const flatJoin = flatSock
      ? buildFlatSockJoin(turnAngle, radius, rowPitch, rowPitch, stitchPitch)
      : undefined;
    const join =
      flatJoin ??
      buildSockInstepJoin(turnAngle, rowPitch, stitchPitch, true, true, true);
    const baseFrame = (x: number, y: number) => {
      const { round, column } = join.frame(x - originX, y - originY);
      const across = column * stitchPitch;
      return {
        round: flatJoin
          ? mapSockHeelCourses(round, across, radius, flatJoin.edgeRounds)
          : round,
        across,
      };
    };
    const anchor = flatJoin
      ? sockPreviewHeelAnchor(
          sock.project,
          baseFrame,
          1.45 * flatJoin.edgeRounds,
          bodyRows,
        )
      : undefined;
    const rawRound = (x: number, y: number) => {
      const { round, across } = baseFrame(x, y);
      return anchor ? anchor(round, across) : round;
    };
    const [toeX, toeY] = sock.project(...footPoint(toeStart, 0));
    const [tipX, tipY] = sock.project(...footPoint(toeTip, 0));
    const toeCourse = Math.max(0.01, rawRound(toeX, toeY));
    const tipCourse = Math.max(toeCourse + 0.01, rawRound(tipX, tipY));
    // Keep the heel lip and leg registered. Share any pitch correction over
    // the foot instead of stretching the outline or pinching a few courses.
    const transition = Math.min(3, toeCourse / 2, footRounds / 2);
    const slope = (footRounds - transition / 2) / (toeCourse - transition / 2);
    const footCourse = (round: number) => {
      if (round <= 0) return round;
      if (round >= toeCourse)
        return footRounds + ((round - toeCourse) * toe.rounds) / (tipCourse - toeCourse);
      if (round < transition)
        return round + ((slope - 1) * round * round) / (2 * transition);
      return transition + ((slope - 1) * transition) / 2 + (round - transition) * slope;
    };
    const frame = (x: number, y: number) => {
      const { round, across } = baseFrame(x, y);
      return {
        round: legRounds + footCourse(anchor ? anchor(round, across) : round),
        across,
      };
    };
    return {
      rowPitch,
      flapRowPitch,
      toeStartRound: frame(toeX, toeY).round,
      frame,
    };
  };
  return {
    sock,
    joinedInstep: buildJoin(sock),
    stitchLayout,
    toe,
    toeRound,
    footRounds,
    unitsPerCm,
  };
}

export function renderGarmentPhoto(
  ctx: CanvasRenderingContext2D,
  relief: ImageData,
  chart: ChartDocument,
  angle: number,
  showBrim: boolean,
  hatView: HatPhotoView = "side",
  hatTilt?: number,
  hatInteractive = false,
) {
  if (chart.garment?.kind === "hat")
    return renderHatPhoto(ctx, relief, chart, angle, showBrim, hatView, [], hatTilt, hatInteractive);
  const layout = garmentChartLayout(chart);
  if (!layout?.valid) return;
  const { settings, stitches, bodyRows } = layout;
  const { width, height } = ctx.canvas;
  const colors = new Map(chart.palette.map(({ id, hex }) => [id, rgb(hex)]));
  const main = rgb(chart.palette[0].hex);
  const heelYarn = rgb(resolveSockYarn(chart, settings.heelYarn).hex);
  const cuffYarn = rgb(resolveSockYarn(chart, settings.cuffYarn).hex);
  const toeYarn = rgb(resolveSockYarn(chart, settings.toeYarn).hex);
  const stitch = (round: number, col: number) =>
    colors.get(chart.cells[round]?.[wrap(Math.floor(col), chart.width)]) ??
    main;
  const sample = createStitchReliefSampler(relief);
  const footChartRows = sockPartRows(chart);
  const { sock, joinedInstep, stitchLayout, toe, toeRound } =
    fitSockPreviewRounds(layout, footChartRows);
  const halfFoot = sock.footWidth / 2;
  const flatSock = settings.heel !== "flap";
  const sockBox = sock.bounds;
  const sockScale = Math.min(
    (width - 104) / (sockBox.right - sockBox.left),
    (height - 78) / (sockBox.bottom - sockBox.top),
  );
  const sockX = width / 2 - ((sockBox.left + sockBox.right) * sockScale) / 2;
  const sockY = height / 2 - ((sockBox.top + sockBox.bottom) * sockScale) / 2;
  ctx.clearRect(0, 0, width, height);
  const outline = new Path2D(sock.path);
  ctx.save();
  ctx.translate(sockX, sockY);
  ctx.scale(sockScale, sockScale);
  ctx.fillStyle = "#fff";
  ctx.fill(outline);
  ctx.restore();
  const raster = ctx.getImageData(0, 0, width, height);
  const output = raster.data;
  const toeCounts = sock
    ? Array.from({ length: toe.rounds + 1 }, (_, rounds) =>
        sockToeStitchesAfterRounds(stitches, rounds, settings.toeRounds),
      )
    : [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      let alpha = 1,
        yarn = main,
        column = 0,
        course = 0,
        light = 1,
        rib = 0,
        flatCuff = false,
        heelFibre = 127,
        heelTextureWeight = 0;
      {
        alpha = output[i + 3] / 255;
        if (!alpha || !sock || !joinedInstep || !stitchLayout) continue;
        const lx = (x - sockX) / sockScale;
        const ly = (y - sockY) / sockScale;
        const [sx, sy] = sock.unproject(lx, ly);
        const dx = sx - 210,
          dy = sy - 284;
        const footDist = dx * footCos + dy * footSin;
        const footCross = dy * footCos - dx * footSin;
        const flap = settings.heel === "flap";
        const toeShift = flatSock
          ? flatSockToeShift(footDist, footCross, toeStart, halfFoot)
          : 0;
        // Past the heel, projection scales along the foot by footScale.
        // Use the same remap for colourwork and for the toe's first row.
        const [toeX, toeY] = sock.project(
          sx + toeShift * footCos,
          sy + toeShift * footSin,
        );
        const frame = joinedInstep.frame(
          toeShift ? toeX : lx,
          toeShift ? toeY : ly,
        );
        const cross = clamp(frame.across / (sockLegWidth / 2), -1, 1);
        const stitchPitch = (2 * sockLegWidth) / stitches;
        column = frame.across / stitchPitch;
        course = frame.round;
        const chartRound = loopRound(course, column);
        const footRound = chartRound - stitchLayout.firstFoot;
        const address = stitchLayout.address(chartRound, Math.floor(column));
        const { top, edge, depth } = sockHeelPatch(sx, sy, flap);
        const onHeel = footDist < footStart && depth > 0;

        if (address.region === "cuff") {
          yarn = cuffYarn;
          rib = settings.cuffRib === "1x1" ? 1 : 2;
          flatCuff = true;
        } else if (onHeel) {
          yarn = heelYarn;
          // The heel owns its stitch directions right up to the pickup or
          // turn line. It never borrows the underlying colourwork texture.
          heelTextureWeight = 1;
          if (flap) {
            const turn = ease((sy - 299) / 30);
            const flapColumn = (sx - 140) / stitchPitch;
            const flapCourse = (sy - top) / joinedInstep.flapRowPitch;
            const slipped = (1 - Math.cos(Math.PI * flapColumn)) / 2;
            const knit = sample(flapColumn, flapCourse * (1 - 0.49 * slipped));
            const heelFloor = sample(
              (sy - 305) / stitchPitch,
              (sx - 140 + 0.24 * (sy - 305)) / joinedInstep.flapRowPitch,
            );
            heelFibre = mix(knit - 8 * slipped, heelFloor, turn);
          } else {
            const heel = flatHeelStitchFrame(
              sx,
              sy,
              joinedInstep.rowPitch,
              stitchPitch,
            );
            heelFibre =
              127 +
              (sample(heel.column, heel.course) - 127) * 1.05 -
              5 * heel.turn;
          }
        } else if (chartRound >= toeRound) {
          yarn = toeYarn;
          const progress = clamp((course - toeRound) / toe.rounds);
          const round = progress * (toeCounts.length - 1);
          const row = Math.floor(round);
          const live = mix(
            toeCounts[row],
            toeCounts[Math.min(row + 1, toeCounts.length - 1)],
            round - row,
          );
          const width = halfFoot * mix(1, 0.22, progress ** 2);
          column *= (live / stitches) * (halfFoot / width);
          course = toeRound + round;
          const decreaseTrack = (halfFoot - 13) * (live / stitches) ** 0.56;
          const line = Math.exp(
            -(((Math.abs(footCross) - decreaseTrack) / 2.7) ** 2),
          );
          light *=
            1 - 0.1 * line * ease(round) * (1 - ease((progress - 0.87) / 0.13));
        } else if (address.region === "leg") {
          yarn = stitch(
            footChartRows + bodyRows - 1 - address.row,
            address.column,
          );
        } else if (address.region === "gusset") {
          // Picked-up stitches leave the flap's side edge, then meet the
          // foot grid as the gusset decreases consume the extra stitches.
          const reach = Math.max(0, sx - edge);
          heelTextureWeight =
            (stitchLayout.extraGussetStitches(footRound) /
              stitchLayout.extraGussetStitches(0)) *
            (1 - ease(reach / 40)) *
            ease((sy - top) / 13);
          heelFibre = sample(
            (sy - top) / (2 * joinedInstep.flapRowPitch),
            reach / joinedInstep.flapRowPitch,
          );
        } else if (address.region === "foot") {
          if (footChartRows) {
            yarn = stitch(footChartRows - 1 - footRound, address.column);
          } else if (settings.footColourwork) {
            yarn = stitch(
              wrap(bodyRows - 1 - address.row, bodyRows),
              address.column,
            );
          }
        }
        if (!flatSock) {
          light *=
            0.82 +
            0.22 * Math.sqrt(Math.max(0, 1 - cross * cross)) -
            0.04 * cross;
          light *= 1 - 0.045 * ease((sy - 247) / 35) * ease((211 - sx) / 42);
        }
      }
      const contrast = swatchReliefContrast(...yarn);
      let texture = sample(column, course);
      if (flatCuff && flatSock) {
        const ribFrame = flatSockRibFrame(column, rib);
        const relief = sample(ribFrame.column, course) - 127;
        if (ribFrame.purl) {
          // A purl presents the horizontal crown of the loop to the
          // viewer rather than the legs of the knit V.
          const x = wrap(ribFrame.column, 1) - 0.5;
          const y = wrap(course, 1);
          const variation =
            sample(
              Math.floor(ribFrame.column) + 0.5,
              Math.floor(course) + 0.5,
            ) - 127;
          const arc = 0.46 + 0.58 * x * x + 0.0013 * variation;
          const body = Math.exp(-((x / 0.37) ** 4));
          const highlight = Math.exp(-(((y - arc + 0.075) / 0.17) ** 2));
          const shadow = Math.exp(-(((y - arc - 0.14) / 0.14) ** 2));
          texture = 127 + relief * 0.37 + body * (27 * highlight - 22 * shadow);
          light *= 0.93;
        } else {
          texture = 127 + relief * 1.2;
          light *= 1.027;
        }
      } else if (flatCuff) {
        const phase = Math.sin((column * Math.PI) / rib);
        const ridge = ease(0.5 + phase);
        const raised = 127 + (texture - 127) * 1.24;
        const recessed =
          127 + (sample(-column + 0.5, -course + 0.5) - 127) * 0.79;
        texture = mix(recessed, raised, ridge);
        light *= 0.82 + 0.22 * Math.sqrt((1 + phase) / 2);
      }
      const fibre =
        (mix(texture, heelFibre, heelTextureWeight) - 127) *
        (0.65 + 0.35 * contrast);
      if (rib && !flatCuff) {
        const channel = (1 - Math.cos((column * Math.PI) / rib)) / 2;
        light *= 0.74 + 0.27 * channel ** 0.52;
      }
      for (let channel = 0; channel < 3; channel++)
        output[i + channel] =
          yarn[channel] * (light + fibre * 0.0074) + Math.max(0, fibre) * 0.2;
      output[i + 3] = 255 * alpha;
    }
  ctx.putImageData(raster, 0, 0);
}
