import type { ChartDocument } from "./chart";
import {
  garmentChartLayout,
  resolveSockYarn,
  hatCrown,
  sockShaping,
  sockPartRows,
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
  shortRowHeelUpperEdge,
} from "./sock-flat-lay";
import {
  createStitchReliefSampler,
  swatchReliefContrast,
} from "./stitch-relief";

type RGB = readonly [number, number, number];
const tau = 2 * Math.PI;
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
const sockFootWidth = 123;
const turnAngle = Math.atan2(footCos, footSin);

// The straight foot is defined in its own frame, not by guessing horizontal
// offsets on a diagonal silhouette. The toe only narrows past toeStart.
function footPoint(along: number, across: number): [number, number] {
  return [
    210 + along * footCos - across * footSin,
    284 + along * footSin + across * footCos,
  ];
}
const halfFoot = sockFootWidth / 2;
const sockOutline = [
  ["M", 143, 45],
  ["L", 276, 45],
  ["C", 274, 111, 272, 174, 275, 226],
] as const;
const sockInstepOutline = [
  ["C", 277, 253, 290, 275, ...footPoint(72, -halfFoot)],
] as const;
const flapInstepOutline = [
  ["C", 278, 253, 301, 282, ...footPoint(72, -halfFoot)],
] as const;
const sockFootOutline = [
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
const shortRowHeelOutline = [
  ["C", 203, 364, 187, 354, ...shortRowHeelCorner[0]],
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
) {
  const girth = clamp(circumference / 20, 0.55, 1.75);
  const legScale = clamp(legCm / (18 * girth), 0.07, 5);
  const footScale = clamp(footCm / (27 * girth), 0.36, 1.85);
  const legShift = sockLegSpan * (legScale - 1);
  function stretchFoot(x: number, y: number, scale: number): [number, number] {
    const along = (x - 210) * footCos + (y - 284) * footSin;
    const shift = Math.max(0, along - footStart) * (scale - 1);
    return [x + shift * footCos, y + shift * footSin];
  }
  function project(x: number, y: number): [number, number] {
    if (y < sockLegEnd) return [x, sockTop + (y - sockTop) * legScale];
    const [footX, footY] = stretchFoot(x, y, footScale);
    return [footX, footY + legShift];
  }
  function unproject(x: number, y: number): [number, number] {
    return y < sockLegEnd + legShift
      ? [x, sockTop + (y - sockTop) / legScale]
      : stretchFoot(x, y - legShift, 1 / footScale);
  }
  const points: Array<[number, number]> = [];
  const path =
    [
      ...sockOutline,
      ...(heel === "flap" ? flapInstepOutline : sockInstepOutline),
      ...sockFootOutline,
      ...(heel === "flap" ? flapHeelOutline : shortRowHeelOutline),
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
    footWidth: sockFootWidth,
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

export function renderGarmentPhoto(
  ctx: CanvasRenderingContext2D,
  relief: ImageData,
  chart: ChartDocument,
  angle: number,
  showBrim: boolean,
) {
  const layout = garmentChartLayout(chart);
  if (!layout?.valid) return;
  const { settings, stitches, bodyRows, brimRows, rowGauge, stitchGauge } =
    layout;
  const { width, height } = ctx.canvas;
  const px = width / 560;
  const colors = new Map(chart.palette.map(({ id, hex }) => [id, rgb(hex)]));
  const main = rgb(chart.palette[0].hex);
  const brim = colors.get(settings.brimYarn) ?? main;
  const heelYarn = rgb(resolveSockYarn(chart, settings.heelYarn).hex);
  const cuffYarn = rgb(resolveSockYarn(chart, settings.cuffYarn).hex);
  const toeYarn = rgb(resolveSockYarn(chart, settings.toeYarn).hex);
  const stitch = (round: number, col: number) =>
    colors.get(chart.cells[round]?.[wrap(Math.floor(col), chart.width)]) ??
    main;
  const sample = createStitchReliefSampler(relief);
  const hat = settings.kind === "hat";
  const sock = hat
    ? undefined
    : sockPreviewGeometry(
        ((bodyRows + settings.trimRounds) * 10) / rowGauge,
        settings.footLength,
        layout.finished,
        settings.heel,
      );
  const sockBox = sock?.bounds;
  const sockScale = sockBox
    ? Math.min(
        (width - 104) / (sockBox.right - sockBox.left),
        (height - 78) / (sockBox.bottom - sockBox.top),
      )
    : 1;
  const sockX = sockBox
    ? width / 2 - ((sockBox.left + sockBox.right) * sockScale) / 2
    : 0;
  const sockY = sockBox
    ? height / 2 - ((sockBox.top + sockBox.bottom) * sockScale) / 2
    : 0;
  ctx.clearRect(0, 0, width, height);
  if (sock) {
    const outline = new Path2D(sock.path);
    ctx.save();
    ctx.translate(sockX, sockY);
    ctx.scale(sockScale, sockScale);
    ctx.fillStyle = "#fff";
    ctx.fill(outline);
    ctx.restore();
  }
  const raster = hat
    ? ctx.createImageData(width, height)
    : ctx.getImageData(0, 0, width, height);
  const output = raster.data;
  const crown = hat ? hatCrown(stitches, settings.crownStyle) : undefined;
  const trim =
    hat && (!showBrim || settings.brim === "none") ? 0 : settings.trimRounds;
  const flatSock = Boolean(sock && settings.heel !== "flap");
  const hatRounds = bodyRows + (crown?.rounds ?? 0) + trim;
  const nativeRadius = hat
    ? clamp(154 + (layout.finished - 50) * 1.7, 125, 176)
    : 1;
  const nativeHeight = hat
    ? clamp(
        (nativeRadius * tau * hatRounds * stitchGauge) / (stitches * rowGauge),
        150,
        1100,
      )
    : 1;
  const hatScale = Math.min(1, 442 / nativeHeight);
  const radius0 = nativeRadius * hatScale;
  const height0 = nativeHeight * hatScale;
  const brimRatio = hat ? trim / (bodyRows + (crown?.rounds ?? 0) + trim) : 0;
  const crownRatio = hat
    ? (crown?.rounds ?? 0) / (bodyRows + (crown?.rounds ?? 0) + trim)
    : 0;
  const hatBottom = (height / px + height0) / 2 - 5;
  // The planned afterthought uses the same visual join as short-row;
  // its construction and written instructions are still separate.
  const joinedInstep = sock
    ? (() => {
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
          ? buildFlatSockJoin(
              turnAngle,
              radius,
              rowPitch,
              rowPitch,
              stitchPitch,
            )
          : undefined;
        const join =
          flatJoin ??
          buildSockInstepJoin(
            turnAngle,
            rowPitch,
            stitchPitch,
            true,
            true,
            true,
          );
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
        const frame = (x: number, y: number) => {
          const { round, across } = baseFrame(x, y);
          return {
            round: legRounds + (anchor ? anchor(round, across) : round),
            across,
          };
        };
        const [toeX, toeY] = sock.project(...footPoint(toeStart, 0));
        return {
          rowPitch,
          flapRowPitch,
          toeStartRound: frame(toeX, toeY).round,
          frame,
        };
      })()
    : undefined;
  const stitchLayout =
    sock && createSockStitchLayout(stitches, trim, bodyRows, settings.heel);
  const footChartRows = sockPartRows(chart);
  const toeCounts = sock
    ? Array.from(
        { length: sockShaping(stitches).wedgeRounds + 1 },
        (_, rounds) => sockToeStitchesAfterRounds(stitches, rounds),
      )
    : [];
  function hatRadius(v: number, x: number) {
    const start = clamp(1 - crownRatio * 1.16, 0.35, 0.84);
    const t = clamp((v - start) / (1 - start));
    const progress = crown
      ? clamp((v - (1 - crownRatio)) / crownRatio) * crown.rounds
      : 0;
    const round = Math.floor(progress);
    const remaining = crown
      ? mix(
          crown.counts[round],
          crown.counts[Math.min(round + 1, crown.rounds)],
          progress - round,
        ) / stitches
      : 1;
    const taper = hatCrownProfile(t, remaining);
    const roll =
      trim && v < brimRatio
        ? 1.022 + 0.017 * Math.sin(Math.PI * clamp(v / brimRatio))
        : 1;
    return radius0 * taper * roll * (1 + 0.012 * Math.sin(v * 13 + x * 0.016));
  }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const sx = x / px,
        sy = y / px;
      let alpha = 1,
        yarn = main,
        column = 0,
        course = 0,
        light = 1,
        rib = 0,
        flatCuff = false,
        heelFibre = 127,
        heelTextureWeight = 0;
      if (hat) {
        const dx = sx - 280;
        let v = (hatBottom - sy) / height0;
        if (v < -0.16 || v >= 1.008 || Math.abs(dx) > radius0 * 1.08) continue;
        // Invert the modest viewing tilt before sampling the stitch grid.
        let radius = hatRadius(v, dx);
        for (let k = 0; k < 3; k++) {
          const depth = Math.sqrt(Math.max(0, radius * radius - dx * dx));
          v = (hatBottom + depth * 0.15 - sy) / height0;
          radius = hatRadius(v, dx);
        }
        alpha = clamp(
          Math.min(radius - Math.abs(dx), v * height0, (1 - v) * height0) * px +
            0.45,
        );
        if (!alpha || !radius) continue;
        const lateral = clamp(dx / radius, -1, 1);
        const front = Math.sqrt(Math.max(0, 1 - lateral * lateral));
        const radial = (Math.asin(lateral) + angle) / tau;
        const bodyV = clamp(
          (v - brimRatio) / Math.max(0.03, 1 - brimRatio - crownRatio),
        );
        const onBrim = trim > 0 && v < brimRatio;
        const onCrown = v > 1 - crownRatio;
        const crownV = clamp(
          (v - (1 - crownRatio)) / Math.max(0.01, crownRatio),
        );
        const columns =
          onCrown && crown
            ? crown.counts[
                Math.min(crown.rounds, Math.floor(crownV * crown.rounds))
              ]
            : stitches;
        column = columns * radial;
        if (onBrim) {
          course = clamp(v / brimRatio) * trim;
          yarn = brimRows
            ? stitch(
                chart.height -
                  1 -
                  clamp(loopRound(course, column), 0, brimRows - 1),
                column,
              )
            : brim;
          rib =
            brimRows || settings.brimRib === "stockinette"
              ? 0
              : settings.brimRib === "2x2"
                ? 2
                : 1;
        } else if (onCrown) {
          course = trim + bodyRows + crownV * (crown?.rounds ?? 0);
        } else {
          course = trim + bodyV * bodyRows;
          yarn = stitch(
            bodyRows -
              1 -
              clamp(loopRound(bodyV * bodyRows, column), 0, bodyRows - 1),
            column,
          );
        }
        light =
          0.75 +
          0.26 * front -
          0.13 * lateral +
          0.13 * Math.sin(crownV * 2.3) * front;
        if (onCrown && crown) {
          const phase = radial * tau * crown.wedges;
          const direction =
            settings.crownStyle === "paired"
              ? 0
              : settings.crownStyle === "centred"
                ? Math.PI
                : crownV * 1.7;
          const fold = Math.max(0, Math.cos(phase + direction));
          light -=
            (settings.crownStyle === "centred" ? 0.095 : 0.07) *
            fold ** 6 *
            ease(crownV) *
            front;
        }
        if (trim)
          light -= onBrim
            ? 0.08 * Math.exp(-(((brimRatio - v) * 75) ** 2))
            : 0.1 * Math.exp(-(((v - brimRatio) * 70) ** 2));
      } else {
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
        const toeCourse = footDist + toeShift;
        // Past the heel, projection scales along the foot by footScale.
        // Use the same remap for colourwork and for the toe's first row.
        const projectedShift = toeShift * sock.footScale;
        const frame = joinedInstep.frame(
          lx + projectedShift * footCos,
          ly + projectedShift * footSin,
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
        } else if (toeCourse >= toeStart) {
          yarn = toeYarn;
          const progress = clamp((toeCourse - toeStart) / (toeTip - toeStart));
          const round = progress * (toeCounts.length - 1);
          const row = Math.floor(round);
          const live = mix(
            toeCounts[row],
            toeCounts[Math.min(row + 1, toeCounts.length - 1)],
            round - row,
          );
          const width = halfFoot * mix(1, 0.22, progress ** 2);
          column *= (live / stitches) * (halfFoot / width);
          course = footChartRows
            ? stitchLayout.firstFoot + footChartRows + round
            : joinedInstep.toeStartRound + round;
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
            // Keep the existing ankle join and toe curve; fit the planned courses
            // evenly between them so heel-side and toe-side artwork both survive.
            const first = stitchLayout.firstFoot;
            const extent = Math.max(1, joinedInstep.toeStartRound - first);
            course = first + ((course - first) * footChartRows) / extent;
            const row = clamp(
              loopRound(course, column) - first,
              0,
              footChartRows - 1,
            );
            yarn = stitch(footChartRows - 1 - row, address.column);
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
