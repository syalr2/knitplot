function unit(value: number) {
  return Math.max(0, Math.min(1, value));
}

/** Move the colourwork, knit texture, and toe start together. The centre
 * of the join bows towards the foot; the two sides and tip stay fixed. */
export function flatSockToeShift(
  distance: number,
  across: number,
  toeStart: number,
  halfWidth: number,
) {
  const falloff = unit(1 - Math.abs(distance - toeStart) / (0.74 * halfWidth));
  if (!falloff) return 0;
  const cross = Math.min(1, Math.abs(across) / halfWidth);
  const acrossBow = (1 - cross * cross) ** 2;
  return 0.15 * halfWidth * acrossBow * falloff * falloff * (3 - 2 * falloff);
}

type HeelEdgePoint = { across: number; round: number };

/**
 * Tie chart courses to the same two edges that clip the heel pocket.
 * The old row number of each edge is sampled along the wales. Replace
 * it with a chart round at the opening, then release that shift into
 * the shaft and foot. Nothing here depends on the chart's colours.
 */
export function buildSockHeelEdgeJoin(
  upper: HeelEdgePoint[],
  lower: HeelEdgePoint[],
  tip: HeelEdgePoint,
  rowReach: number,
  legRows: number,
) {
  const smooth = (n: number) => {
    const t = unit(n);
    return t * t * (3 - 2 * t);
  };
  const legEdge = upper.slice().sort((a, b) => a.across - b.across);
  const footEdge = lower.slice().sort((a, b) => a.across - b.across);
  function sampleEdge(points: HeelEdgePoint[], across: number) {
    let low = 0;
    let high = points.length - 1;
    while (high - low > 1) {
      const mid = (low + high) >>> 1;
      if (points[mid].across < across) low = mid;
      else high = mid;
    }
    const a = points[low];
    const b = points[high];
    const t =
      a.across === b.across
        ? 0
        : unit((across - a.across) / (b.across - a.across));
    return a.round + t * (b.round - a.round);
  }
  function release(
    distance: number,
    shift: number,
    available = Infinity,
    above = false,
  ) {
    const reach = Math.min(
      Math.max(
        (above ? 0.69 : 1) * rowReach,
        (above ? 1.85 : 2.4) * Math.abs(shift),
      ),
      available,
    );
    return reach > 0 ? shift * (1 - smooth(distance / reach)) : 0;
  }
  const joinRow = 0.29;
  function upperShift(round: number, across: number) {
    if (across >= tip.across) {
      const shift =
        (joinRow - tip.round) * (1 - smooth((across - tip.across) / 24));
      return release(Math.abs(round - tip.round), shift, Infinity, true);
    }
    const edge = sampleEdge(legEdge, across);
    const awayFromTip = smooth((tip.across - across) / 16);
    const target = joinRow * (1 - awayFromTip) - 0.54 * awayFromTip;
    return release(edge - round, target - edge, edge + legRows, true);
  }
  function roundedUpperShift(round: number, across: number, edge: number) {
    const shift = upperShift(round, across);
    // Keep the course on the lip exact. A few courses above it, share
    // the nose's sharp change of tangent with the neighbouring wales.
    const soften =
      0.82 *
      smooth((edge - round - 0.9) / (0.32 * rowReach)) *
      (1 - smooth((Math.abs(across - tip.across) - 13) / 34));
    if (!soften) return shift;
    const spread = 18;
    const average =
      (upperShift(round, across - spread) +
        2 * shift +
        upperShift(round, across + spread)) /
      4;
    return shift + soften * (average - shift);
  }
  return (round: number, across: number) => {
    if (round <= -legRows || across >= tip.across + 24) return round;
    if (across >= tip.across) {
      if (round < tip.round) {
        return round + roundedUpperShift(round, across, tip.round);
      }
      const shift =
        (joinRow - tip.round) * (1 - smooth((across - tip.across) / 24));
      return round + release(round - tip.round, shift);
    }
    const a = sampleEdge(legEdge, across);
    const b = sampleEdge(footEdge, across);
    if (b < a) return round;
    // The two exposed rows meet at the tip rather than pinching a fixed
    // number of rounds into a vanishingly narrow gap.
    const aroundTip = smooth((tip.across - across) / 16);
    const opening = 0.54 * aroundTip;
    const centre = joinRow * (1 - aroundTip);
    if (round <= a) {
      return round + roundedUpperShift(round, across, a);
    }
    if (round >= b) return round + release(round - b, centre + opening - b);
    // Hidden by the heel fabric; keep the two fields ordered up to its edge.
    return centre - opening + (2 * opening * (round - a)) / (b - a);
  };
}

// The tightest bend on this rounded silhouette is at about t = 0.62.
// Share the curve with the renderer so the stitch turn meets the outline.
export const shortRowHeelCorner = [
  [152, 343],
  [126, 335],
  [113, 326],
  [121, 301],
] as const;
const heelBend = 0.62;
const heelBendRest = 1 - heelBend;
const heelBendWeights = [
  heelBendRest ** 3,
  3 * heelBendRest ** 2 * heelBend,
  3 * heelBendRest * heelBend ** 2,
  heelBend ** 3,
];
export const shortRowHeelTurnTip = {
  x: shortRowHeelCorner.reduce(
    (sum, [x], i) => sum + x * heelBendWeights[i],
    0,
  ),
  y: shortRowHeelCorner.reduce(
    (sum, [, y], i) => sum + y * heelBendWeights[i],
    0,
  ),
};
const heelUpperSlope = 0.51;
const heelUpperIntercept = 251 - heelUpperSlope * 140;
const heelLowerSlope = 0.5;
const heelLowerIntercept = 211 + heelLowerSlope * 287;

export function shortRowHeelUpperEdge(x: number) {
  return heelUpperIntercept + heelUpperSlope * x;
}

export function shortRowHeelLowerEdge(y: number) {
  const t = unit((y - 300) / 46);
  return heelLowerIntercept - heelLowerSlope * y + 2 * t * t * (3 - 2 * t);
}

// The upper edge and the straight part of the lower edge intersect before
// y = 300, where the lower edge begins to soften towards the sole.
const heelPointX =
  (heelLowerIntercept - heelLowerSlope * heelUpperIntercept) /
  (1 + heelLowerSlope * heelUpperSlope);
export const shortRowHeelPatchTip = {
  x: heelPointX,
  y: shortRowHeelUpperEdge(heelPointX),
};

// Share the point where the two colour boundaries meet. A separate visual
// anchor would end the stitch turn early, partway along the lower edge.
export const shortRowHeelTurnSlope =
  (shortRowHeelTurnTip.y - shortRowHeelPatchTip.y) /
  (shortRowHeelPatchTip.x - shortRowHeelTurnTip.x);

/** Two short-row stitch fields share one wale index at the heel turn. */
export function flatHeelStitchFrame(
  x: number,
  y: number,
  pitch: number,
  width: number,
) {
  const dx = x - shortRowHeelTurnTip.x;
  const dy = y - shortRowHeelTurnTip.y;
  const slope = shortRowHeelTurnSlope;
  const base = Math.hypot(1, slope);
  const along = (dx - slope * dy) / base;
  const normal = (slope * dx + dy) / base;
  const distance = Math.abs(normal);
  // Project each wale back onto the line where the short rows turn.
  // Above it, wales rise steeply. Below it, they run flatter into the sole.
  const lean = normal < 0 ? 0.63 : 1.58;
  const run = Math.hypot(1, lean);
  const across = along - lean * distance;
  // The lower field meets the turn at an oblique angle. Give those
  // loops room to open up once clear of the shared wale positions.
  const phase = unit(normal / 22);
  const release = phase * phase * (3 - 2 * phase);
  const hinge = 12;
  const column = hinge + (across - hinge) / (1 + 0.62 * release);
  const course =
    distance * run + (0.48 * release * (across - hinge) * lean) / run;
  return {
    column: column / width,
    course: course / pitch,
    turn: Math.exp(-((distance / (0.42 * pitch)) ** 2)),
  };
}

/** A contracted rib shows wider knit ribs and narrow purl gutters. */
export function flatSockRibFrame(column: number, rib: number) {
  const band = Math.floor(column / (2 * rib));
  const within = column - band * 2 * rib;
  const knitWidth = 1.19 * rib;
  const purl = within >= knitWidth;
  const lane = purl ? rib + (within - knitWidth) / 0.81 : within / 1.19;
  return { column: band * 2 * rib + lane, purl };
}

/**
 * Re-space the chart's courses on either side of the heel opening.
 * The leg guide dips at the heel tip before rising towards the instep.
 * The foot guide follows the heel edge before turning into the foot.
 * These are guides for every colour and knit loop, not a stripe effect.
 */
export function mapSockHeelCourses(
  round: number,
  offset: number,
  radius: number,
  edgeRounds: number,
) {
  const row = round / edgeRounds;
  const start = -1.88;
  const end = 2.1;
  if (row <= start || row >= end) return round;

  // Offsets measured in bend radii make the guides independent of gauge.
  const towardInstep = offset / radius;
  const rear = unit((0.18 - towardInstep) / 0.76);
  const front = unit((towardInstep - 0.03) / 0.6);
  const rearBend = rear * rear * (3 - 2 * rear);
  const frontBend = front * front * (3 - 2 * front);
  const legPath = -0.26 - 0.54 * rearBend - 0.39 * frontBend;
  const footPath = 0.04 + 0.7 * rearBend - 0.26 * frontBend;
  // Open the space around the two paths' midpoint only where they would
  // crowd the same chart rows. The heel-side opening needs no extra room.
  const gap = footPath - legPath;
  const opening = 0.6 * Math.exp(-(((gap - 0.3) / 0.5) ** 2));
  const legGuide = legPath - opening / 2;
  const footGuide = footPath + opening / 2;

  // A monotone interpolant carries all intermediate courses between the
  // guides; fixed end values and slopes leave the straight panels alone.
  const legRow = -0.47;
  const footRow = 0.38;
  const a = (legRow - start) / (legGuide - start);
  const b = (footRow - legRow) / (footGuide - legGuide);
  const c = (end - footRow) / (end - footGuide);
  const legSlope = (2 * a * b) / (a + b);
  const footSlope = (2 * b * c) / (b + c);
  const span = (
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    d0: number,
    d1: number,
  ) => {
    const width = x1 - x0;
    const t = (row - x0) / width;
    return (
      (y0 +
        (y1 - y0) * t * t * (3 - 2 * t) +
        width * t * (1 - t) * ((1 - t) * d0 - t * d1)) *
      edgeRounds
    );
  };
  const mapped =
    row < legGuide
      ? span(start, legGuide, start, legRow, 1, legSlope)
      : row < footGuide
        ? span(legGuide, footGuide, legRow, footRow, legSlope, footSlope)
        : span(footGuide, end, footRow, end, footSlope, 1);
  return round + 0.86 * (mapped - round);
}

/** A side-on leg and foot joined by a tangent bend. Each stitch column
 * keeps the same offset across the leg, bend and foot. Only courses inside
 * the bend fan out towards the heel. */
export function buildFlatSockJoin(
  angle: number,
  radius: number,
  legPitch: number,
  footPitch: number,
  stitchPitch: number,
) {
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const tangentDistance = radius * Math.tan(angle / 2);
  const mid = angle / 2;
  const arcPitch = (legPitch + footPitch) / 2;
  const halfArc = mid * radius;
  const edgeRounds = halfArc / arcPitch;

  function courses(round: number, offset: number) {
    // Concentric arcs alone pack almost twice as many rows per centimetre
    // into the front of the ankle. Share part of that turn with the rows
    // immediately before/after the bend. The fade and its slope reach zero
    // together, so the straight grids stay untouched outside this window.
    const range = Math.min(1, Math.abs(round) / (2.06 * edgeRounds));
    const strength =
      offset >= 0
        ? 0.68 * Math.min(0.65, offset / radius)
        : 0.28 * Math.max(-0.65, offset / radius);
    return round * (1 - strength * (1 - range * range) ** 2);
  }

  return {
    edgeRounds,
    tangentDistance,
    frame(x: number, y: number) {
      const footAlong = sin * x + cos * y;
      if (y <= -tangentDistance) {
        return {
          round: courses(-edgeRounds + (y + tangentDistance) / legPitch, x),
          column: x / stitchPitch,
        };
      }
      if (footAlong >= tangentDistance) {
        const offset = cos * x - sin * y;
        return {
          round: courses(
            edgeRounds + (footAlong - tangentDistance) / footPitch,
            offset,
          ),
          column: offset / stitchPitch,
        };
      }
      const dx = radius - x;
      const dy = y + tangentDistance;
      const offset = radius - Math.hypot(dx, dy);
      return {
        round: courses(
          ((Math.atan2(dy, dx) - mid) * radius) / arcPitch,
          offset,
        ),
        column: offset / stitchPitch,
      };
    },
  };
}
