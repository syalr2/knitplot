const smooth = (t: number) => {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
};

type HatLoop = {
  x: number;
  reliefX?: number;
  cell: number;
  tuck: number;
  join?: { x: number; strength: number };
  joinOther?: { x: number; strength: number };
};

type PhotoLoop = Pick<HatLoop, "x" | "reliefX" | "cell" | "tuck"> & {
  distance: number;
};

/** Give each visible loop its own stitch-sized crop. Only feather the
 * shared edges, so the photo's V remains intact through the decrease. */
export function photographedHatLoopRelief(
  course: number,
  row: (
    round: number,
    fromTop: number,
  ) => (PhotoLoop & { overlap: PhotoLoop }) | null,
  photo: (cell: number, round: number, x: number, y: number) => number,
) {
  const current = Math.floor(course);
  let total = 0;
  let coverage = 0;
  for (let round = current - 1; round <= current + 1; round++) {
    const fromTop = round + 1 - course;
    const weight =
      smooth((fromTop + 0.11) / 0.22) * smooth((1.11 - fromTop) / 0.22);
    if (!weight) continue;
    const loop = row(round, fromTop);
    if (!loop) continue;
    const other = loop.overlap;
    const y = Math.min(1, Math.max(0, fromTop));
    const shade = ({ x, reliefX, cell }: PhotoLoop) => {
      const read = (u: number) =>
        photo(cell, round, Math.min(1, Math.max(0, 0.5 + u)), y);
      const placed = read(reliefX ?? x);
      if (reliefX === undefined || placed >= -15) return placed;
      // Keep some yarn from the original foot as the upper loop turns.
      // Overlap fills an exposed pocket; it doesn't paint a second V.
      const underlying = read(x);
      const pocket =
        smooth((0.5 + x - 0.83) / 0.17) + smooth((0.17 - (0.5 + x)) / 0.17);
      return placed + pocket * Math.max(0, Math.min(-15, underlying) - placed);
    };
    const ratio =
      loop.distance / Math.max(1e-9, loop.distance + other.distance);
    const blend = 0.5 * smooth((ratio - 0.38) / 0.12);
    const a = (1 - blend) * loop.tuck;
    const b = blend * other.tuck;
    total += weight * (a * shade(loop) + b * shade(other));
    coverage += weight * (a + b);
  }
  return coverage ? total / coverage : 0;
}

/** Each yarn loop owns one course's coordinates, even where it overlaps
 * neighbouring courses. A decrease therefore never cuts off the visible
 * tips of the lower row just because the next row has fewer stitches. */
export function joinedHatLoopRelief(
  course: number,
  row: (
    round: number,
    source: number,
  ) => {
    column: number;
    lean: number;
    cinch?: number;
    parentColumn?: number;
    parentWeight?: number;
    widthScale?: number;
    stitch?: HatLoop & { overlap?: HatLoop };
  } | null,
) {
  const current = Math.floor(course);
  let open = 1;
  let surface = 0;
  for (let round = current - 1; round <= current + 1; round++) {
    const source = round + 1 - course;
    if (source <= -0.32 || source >= 1.35) continue;
    const frame = row(round, source);
    if (!frame) continue;
    // Gathered yarn tightens around the centre of its stitch rather than
    // stretching all the way across the radial distance to the next row.
    const at = 0.5 + (source - 0.5) * (frame.cinch ?? 1);
    const envelope =
      smooth((at + 0.32) / 0.44) *
      smooth((1.35 - at) / 0.45) *
      (frame.stitch?.tuck ?? 1);
    if (!envelope) continue;
    const cell = frame.stitch?.cell ?? Math.floor(frame.column);
    const x =
      frame.stitch?.reliefX ??
      frame.stitch?.x ??
      (frame.column - cell - 0.5) * (frame.widthScale ?? 1) -
        frame.lean * (at - 0.5);
    const leg = 0.31 - 0.25 * at + 0.037 * Math.sin(Math.PI * at);
    const left = x + leg;
    const right = x - leg;
    const d = Math.abs(left) < Math.abs(right) ? left : right;
    const irregular = Math.sin(cell * 15.19);
    const relief = (offset: number) => {
      const yarn = Math.exp(-((offset / (0.183 + 0.01 * irregular)) ** 4));
      const highlight = Math.exp(-(((offset - 0.026) / 0.111) ** 2));
      const ply = Math.sin(offset * 123 + at * 69 + irregular) * 1.35;
      return { yarn, light: yarn * (5 + 13 * highlight + ply) };
    };
    let { yarn, light } = relief(d);
    const addJoin = (loop: HatLoop | undefined) => {
      // Show the underlapping parents without stretching the receiving V.
      const addStrand = (join: HatLoop["join"], direction: number) => {
        if (!join) return;
        const strand = relief(join.x + direction * leg * 0.65);
        yarn = Math.max(yarn, strand.yarn * join.strength);
        light = Math.max(light, strand.light * join.strength * 0.85);
      };
      addStrand(loop?.join, 1);
      if (loop?.joinOther) addStrand(loop.joinOther, -1);
    };
    addJoin(frame.stitch);
    if (frame.stitch?.overlap) {
      const other = frame.stitch.overlap;
      const ox = other.reliefX ?? other.x;
      const delta =
        Math.abs(ox + leg) < Math.abs(ox - leg) ? ox + leg : ox - leg;
      const overlap = relief(delta);
      // Let yarn overlap at a tuck instead of clipping both loops
      // to their nearest centre and exposing a hole along the join.
      yarn = Math.max(yarn, (overlap.yarn * other.tuck) / frame.stitch.tuck);
      light = Math.max(light, (overlap.light * other.tuck) / frame.stitch.tuck);
      addJoin(other);
    }
    if (frame.parentColumn !== undefined && frame.parentWeight) {
      // Only the receiving loop branches at the decrease. Its two (or
      // three) feet stay in the lanes of the loops they knit through.
      const parentX = frame.parentColumn - Math.floor(frame.parentColumn) - 0.5;
      const parentLeft = parentX + leg;
      const parentRight = parentX - leg;
      const parentD =
        Math.abs(parentLeft) < Math.abs(parentRight) ? parentLeft : parentRight;
      const parent = relief(parentD);
      yarn += (parent.yarn - yarn) * frame.parentWeight;
      light += (parent.light - light) * frame.parentWeight;
    }
    open *= 1 - yarn * envelope;
    surface = Math.max(surface, light * envelope * (1 + 0.11 * irregular));
  }
  return surface - 14 * open;
}
