const ease = (value: number) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

/**
 * Join two equal-width grids on the angle bisector of their axes.
 * In leg coordinates a wale offset of u reaches the join at -k*u;
 * in foot coordinates the same wale reaches it at +k*u. These are
 * the same physical point, and both row gradients match there.
 */
export function buildSockInstepJoin(
  turnAngle: number,
  rowPitch: number,
  stitchPitch: number,
  upperBow = false,
  balanceStitches = false,
  flapExit = false,
) {
  const sin = Math.sin(turnAngle);
  const cos = Math.cos(turnAngle);
  const k = Math.tan(turnAngle / 2);
  const seamLift = (x: number) =>
    upperBow ? -24 * (1 - ease((x + 70) / 89)) + 17 * ease((x - 5) / 62) : 0;
  const seamPoint = (column: number) => {
    const x = column * stitchPitch;
    return { x, y: -k * x + seamLift(x) };
  };

  function restorePitch(
    along: number,
    stagger: number,
    fromSeam: number,
    sole = 0,
  ) {
    // Offset the row origins on the seam, then release the stagger far
    // enough away that it cannot fold or run backwards along a wale.
    const settle =
      (10 - 8 * sole) * rowPitch + (2.6 - 0.56 * sole) * Math.abs(stagger);
    return (
      (along - stagger * (1 - ease(Math.abs(fromSeam) / settle))) / rowPitch
    );
  }

  const knee = 9;
  const settleAt = 34;
  const smoothRun = (t: number, span: number, m0: number, m1: number) =>
    span * ease(t) + t * (1 - t) * ((1 - t) * m0 - t * m1);

  function upperCourse(x: number, depth: number) {
    // Lay out a guide ROW above the join, not a displacement per pixel.
    // Its heel-side end is farther from the join. At the front it dips
    // toward the adjacent foot rows before easing into the shared tangent.
    const seamOffset = (k * x) / rowPitch;
    const d = depth / rowPitch;
    const scale = 1.27 - 0.4 * ease((x + 46) / 77);
    const guideDepth = knee * scale;
    const tail = settleAt + 1.8 * Math.abs(seamOffset);
    const tailDepth = tail - seamOffset;
    if (d >= tailDepth) return d + seamOffset;
    const near = d < guideDepth;
    const spanRows = near ? knee : tail - knee;
    const spanDepth = near ? guideDepth : tailDepth - guideDepth;
    const otherSlope = (tailDepth - guideDepth) / (tail - knee);
    const guideSlope = (2 * scale * otherSlope) / (scale + otherSlope);
    const m0 = (near ? 1 : guideSlope) * spanRows;
    const m1 = (near ? guideSlope : 1) * spanRows;
    const target = near ? d : d - guideDepth;
    let lo = 0,
      hi = 1;
    for (let step = 0; step < 27; step++) {
      const t = (lo + hi) / 2;
      if (smoothRun(t, spanDepth, m0, m1) < target) lo = t;
      else hi = t;
    }
    return (near ? 0 : knee) + (spanRows * (lo + hi)) / 2;
  }

  function rawFrame(x: number, y: number) {
    // Move the common seam, not either panel on its own. Both grids
    // share its position and tangent under this transformation.
    const lift = seamLift(x);
    const sole = flapExit ? 1 - ease((x + 32) / 45) : 0;
    if (lift) {
      const distance = y + k * x - lift;
      const release = distance > 0 && lift < 0 ? sole : 0;
      y -=
        lift *
        (1 -
          ease(
            Math.abs(distance) /
              (28 - 22 * release + (7 - 4.4 * release) * Math.abs(lift)),
          ));
    }
    const legAcross = x;
    const footAcross = cos * x - sin * y;
    const footAlong = sin * x + cos * y;
    const side = y + k * x;
    if (Math.abs(side) < 1e-10)
      return { round: 0, column: legAcross / stitchPitch };
    const leg =
      upperBow && side < 0
        ? -upperCourse(x, -side)
        : restorePitch(y, -k * legAcross, side);
    const foot = restorePitch(footAlong, k * footAcross, side, sole);
    const turn = ease(0.5 + side / (8 * rowPitch));
    return {
      round: side < 0 ? leg : foot,
      column: (legAcross + (footAcross - legAcross) * turn) / stitchPitch,
    };
  }

  // The stripe paths are fixed here. Redistribute the stitch columns
  // along each course to share the change in cell dimensions at the heel
  // rather than squeezing both dimensions through the same spot.
  const halfColumns = 23;
  const dx = 4;
  const dr = 0.5;
  const minCourse = -48;
  const height = 195;
  const width = 2 * halfColumns + 1;
  let laneTable: Float64Array[] | undefined;

  function buildLaneTable() {
    const yByColumn = Array.from({ length: width }, (_, i) => {
      const x = (i - halfColumns) * dx;
      const ys = new Float64Array(height);
      const step = Math.min(0.8, rowPitch / 3);
      let y = (minCourse - 12) * rowPitch - 85;
      let prior = rawFrame(x, y - step).round;
      let next = rawFrame(x, y).round;
      for (let r = 0; r < height; r++) {
        const course = minCourse + r * dr;
        while (next < course) {
          prior = next;
          y += step;
          next = rawFrame(x, y).round;
        }
        ys[r] = y - (step * (next - course)) / (next - prior);
      }
      return ys;
    });

    return Array.from({ length: height }, (_, r) => {
      const cols = new Float64Array(width);
      const r0 = Math.max(0, r - 1);
      const r1 = Math.min(height - 1, r + 1);
      const density = yByColumn.map((ys, i) => {
        const a = Math.max(0, i - 1);
        const b = Math.min(width - 1, i + 1);
        const slope = (yByColumn[b][r] - yByColumn[a][r]) / ((b - a) * dx);
        const rowHeight = (ys[r1] - ys[r0]) / ((r1 - r0) * dr);
        return Math.sqrt((rowHeight / rowPitch) * Math.hypot(1, slope));
      });
      cols[halfColumns] = rawFrame(0, yByColumn[halfColumns][r]).column;
      for (const dir of [-1, 1]) {
        for (let i = halfColumns + dir; i >= 0 && i < width; i += dir) {
          cols[i] =
            cols[i - dir] +
            (dir * dx * (density[i] + density[i - dir])) / (2 * stitchPitch);
        }
      }
      return cols;
    });
  }

  return {
    seamPoint,
    frame(x: number, y: number) {
      const frame = rawFrame(x, y);
      if (!balanceStitches) return frame;
      const r = (frame.round - minCourse) / dr;
      const c = x / dx + halfColumns;
      if (r < 0 || r >= height - 1 || c < 0 || c >= width - 1) return frame;
      const strength =
        0.73 *
        ease(Math.abs(frame.round) / 2.4) *
        (1 - ease((Math.abs(frame.round) - 32) / 15)) *
        (1 - ease((Math.abs(x) - 81) / 11));
      if (!strength) return frame;
      const table = (laneTable ??= buildLaneTable());
      const a = Math.floor(r);
      const b = Math.floor(c);
      const at = (row: number) =>
        table[row][b] + (table[row][b + 1] - table[row][b]) * (c - b);
      const column = at(a) + (at(a + 1) - at(a)) * (r - a);
      return {
        round: frame.round,
        column: frame.column + (column - frame.column) * strength,
      };
    },
  };
}
