import {
  hatCrown,
  type CrownStyle,
  type HatCrownPlacement,
} from "./garment-studio";

export function wrapHatTurn(turn: number) {
  return turn - Math.floor(turn);
}

/** One output stitch for each group of adjacent inputs (bottom to top).
 * Plain and decrease rounds use the same counts as the written instructions.
 * Each wedge repeats the same operations, so the seam stays on a stitch edge.
 */
export function hatCrownStitchLayout(
  stitches: number,
  style: CrownStyle,
  plainRounds?: number,
  placement?: HatCrownPlacement,
) {
  const { wedges, counts, startOffset } = hatCrown(
    stitches,
    style,
    plainRounds,
    placement,
  );
  const relativeTurn = (turn: number) =>
    wrapHatTurn(turn + startOffset / stitches);
  const rounds = counts.slice(1).map((count, row) => {
    const before = counts[row] / wedges;
    const after = count / wedges;
    const groups = Array<number>(after).fill(1);
    if (before > after) {
      if (style === "spiral") groups[after - 1] = 2;
      if (style === "centred") groups[Math.floor((after - 1) / 2)] = 3;
      if (style === "paired" && row === counts.length - 2) {
        groups[after - 1] = 2;
        groups[after - 2] = 2;
      } else if (style === "paired") {
        groups[1] = 2;
        groups[after - 2] = 2;
      }
    }
    let total = 0;
    const parentEdges = [0, ...groups.map((size) => (total += size))];
    return { before, after, groups, parentEdges };
  });
  // Centre the small sideways movement of surviving wales across a wedge
  // instead of pinning one edge and leaning the whole wedge in one direction.
  const phases = [0];
  const boundaries = [
    Array.from(
      { length: counts[0] / wedges + 1 },
      (_, i) => i / (counts[0] / wedges),
    ),
  ];
  for (const round of rounds) {
    const shift = round.groups.reduce(
      (sum, size, i) =>
        sum +
        (round.parentEdges[i] + size / 2) / round.before -
        (i + 0.5) / round.after,
      0,
    );
    phases.push(phases[phases.length - 1] + shift / round.after / wedges);
    const inherited = boundaries[boundaries.length - 1];
    // The yarn nearer a decrease takes up more of the change, then the
    // next rounds gradually settle, including when no new stitch is lost.
    const settle = Math.min(1, (boundaries.length - 1) / 4);
    const weight = style === "centred" ? 0.3 + 0.32 * settle : 0.62;
    boundaries.push(
      round.parentEdges.map((parent, i) =>
        style === "centred"
          ? (1 - weight) * inherited[parent] + (weight * i) / round.after
          : 0.38 * inherited[parent] + (0.62 * i) / round.after,
      ),
    );
  }

  function frame(turn: number, course: number) {
    const row = Math.max(0, Math.min(rounds.length - 1, Math.floor(course)));
    const round = rounds[row];
    if (!round)
      return {
        column: relativeTurn(turn) * stitches,
        parentColumn: 0,
        parentWeight: 0,
      };
    const t = Math.max(0, Math.min(1, course - row));
    const span = relativeTurn(turn) * wedges;
    const wedge = Math.floor(span);
    const x = span - wedge;
    if (round.before === round.after)
      return {
        column: span * round.after,
        parentColumn: 0,
        parentWeight: 0,
      };
    // Invert the widening across each pair of parents. At the next edge
    // the surviving columns are evenly spaced, ready to feed the next round.
    const edge = (i: number) =>
      (1 - t) * (round.parentEdges[i] / round.before) + t * (i / round.after);
    let left = 0;
    let right = round.after;
    while (right - left > 1) {
      const middle = Math.floor((left + right) / 2);
      if (edge(middle) <= x) left = middle;
      else right = middle;
    }
    const lo = edge(left);
    const within = (x - lo) / (edge(right) - lo);
    const parentCount = round.groups[left];
    const merge = Math.max(0, Math.min(1, (t - 0.35) / 0.6));
    return {
      column: wedge * round.after + left + within,
      parentColumn:
        wedge * round.before + round.parentEdges[left] + within * parentCount,
      // Keep both parent loops visible before they merge into one. Sampling
      // only the receiving loop here stretches one V across both stitches.
      parentWeight: parentCount > 1 ? 1 - merge * merge * (3 - 2 * merge) : 0,
    };
  }

  const column = (turn: number, course: number) => frame(turn, course).column;
  function loopFrame(turn: number, round: number, height: number) {
    // Easing at both edges lets the loop leave and enter its neighbouring
    // rounds in parallel with their stitch lanes. Between edges a surviving
    // loop travels from its actual input column, not the new row's regrid.
    const t = Math.max(0, Math.min(1, height));
    const eased =
      style === "centred"
        ? t * t * (3 - 2 * t)
        : t * (0.5 + 0.5 * t * (3 - 2 * t));
    const phase = phases[round] + (phases[round + 1] - phases[round]) * eased;
    const span = wrapHatTurn(relativeTurn(turn) - phase) * wedges;
    const wedge = Math.floor(span);
    const x = span - wedge;
    const plan = rounds[round];
    const previous = boundaries[round];
    const next = boundaries[round + 1];
    const edge = (i: number) =>
      (1 - eased) * previous[plan.parentEdges[i]] + eased * next[i];
    let left = 0;
    let right = plan.after;
    while (right - left > 1) {
      const middle = Math.floor((left + right) / 2);
      if (edge(middle) <= x) left = middle;
      else right = middle;
    }
    const lo = edge(left);
    const within = (x - lo) / (edge(right) - lo);
    const parentCount = plan.groups[left];
    const firstParent = plan.parentEdges[left];
    const parentSpan =
      previous[firstParent + parentCount] - previous[firstParent];
    const parentEdge = (i: number) =>
      ((1 - eased) * (previous[firstParent + i] - previous[firstParent])) /
        parentSpan +
      (eased * i) / parentCount;
    let parent = 0;
    while (parent + 1 < parentCount && parentEdge(parent + 1) <= within)
      parent++;
    const parentLocal =
      (within - parentEdge(parent)) /
      (parentEdge(parent + 1) - parentEdge(parent));
    const merge = Math.max(0, Math.min(1, (t - 0.18) / 0.66));
    return {
      column: wedge * plan.after + left + within,
      parentColumn: wedge * plan.before + firstParent + parent + parentLocal,
      parentWeight: parentCount > 1 ? 1 - merge * merge * (3 - 2 * merge) : 0,
      widthTurns: (edge(right) - lo) / wedges,
    };
  }
  const closurePhase = phases[phases.length - 1];
  return {
    rounds,
    counts,
    wedges,
    column,
    frame,
    loopFrame,
    closurePhase,
    relativeTurn,
  };
}

/** Fit the outer surface to the actual live loops. Smooth over adjacent
 * courses so a decrease is not drawn as a ledge in the silhouette. */
export function fitHatCrownRadii(
  guide: readonly number[],
  courses: readonly number[],
  counts: readonly number[],
) {
  const n = counts.length - 1;
  const shoulder = guide[0];
  const countAt = (course: number) => {
    if (course <= 0) return counts[0];
    if (course >= n) return counts[n] * Math.max(0, 1 - (course - n) / 0.72);
    const row = Math.floor(course);
    return counts[row] + (course - row) * (counts[row + 1] - counts[row]);
  };
  const radii = guide.map((radius, index) => {
    const course = courses[index];
    const ease = Math.min(1, course / 3.5);
    const weight = 0.3 * ease * ease * (3 - 2 * ease);
    const count =
      (countAt(course - 1.25) + 2 * countAt(course) + countAt(course + 1.25)) /
      4;
    const liveRadius = (shoulder * count) / counts[0];
    // The final gather must go all the way to the tip, including on
    // coarse hats with relatively few rounds in the crown.
    const gather = Math.min(1, Math.max(0, (course - n + 0.5) / 1.22));
    return radius + weight * (liveRadius - radius) * (1 - gather);
  });
  // Project the fit onto a continuously tapering silhouette: the rate
  // of inward travel can increase, but it can't reverse and leave a
  // little ledge at an especially fast block of decreases.
  const groups: { total: number; size: number }[] = [];
  for (let i = 1; i < radii.length; i++) {
    groups.push({ total: radii[i - 1] - radii[i], size: 1 });
    while (groups.length > 1) {
      const right = groups[groups.length - 1];
      const left = groups[groups.length - 2];
      if (left.total / left.size <= right.total / right.size) break;
      left.total += right.total;
      left.size += right.size;
      groups.pop();
    }
  }
  const slopes = groups.flatMap(({ total, size }) =>
    Array<number>(size).fill(total / size),
  );
  const fade = Math.max(1, Math.round(slopes.length * 0.125));
  const rounded = slopes.map((_, i) => {
    let sum = 0;
    for (let d = -fade; d <= fade; d++)
      sum += slopes[Math.max(0, Math.min(slopes.length - 1, i + d))];
    return sum / (2 * fade + 1);
  });
  const total = rounded.reduce((a, b) => a + b, 0);
  let accumulated = 0;
  return [
    shoulder,
    ...rounded.map((slope) => {
      accumulated += slope;
      return Math.max(0, shoulder * (1 - accumulated / total));
    }),
  ];
}

/** Radius follows the actual live loop count. A one-round smoothing window
 * rounds off alternate decrease/plain steps without changing the schedule. */
export function hatCrownRadius(counts: readonly number[], gather = 0.72) {
  const last = counts.length - 1;
  const radii = counts.map(
    (count, i) =>
      (i === 0 || i === last
        ? count
        : (counts[i - 1] + 2 * count + counts[i + 1]) / 4) / counts[0],
  );
  function at(course: number) {
    if (course >= last + gather) return 0;
    // Ease the first two courses into the shoulder instead of introducing
    // the full decrease slope all at once.
    course -= 0.64 * course * Math.exp(-course / 1.12);
    if (course >= last)
      return radii[last] * Math.max(0, 1 - (course - last) / gather);
    const lower = Math.max(0, Math.floor(course));
    const t = course - lower;
    const width = radii[lower + 1] - radii[lower];
    const neighbour = (index: number) => radii[index + 1] - radii[index];
    // Monotone interpolation rounds off the silhouette without a bulge.
    const slope = (a: number, b: number) =>
      a * b > 0 ? (2 * a * b) / (a + b) : 0;
    const before = lower ? slope(neighbour(lower - 1), width) : width;
    const after =
      lower + 1 < last
        ? slope(width, neighbour(lower + 1))
        : slope(width, -radii[last] / gather);
    return (
      radii[lower] +
      t *
        (before +
          t *
            (3 * width - 2 * before - after + t * (before + after - 2 * width)))
    );
  }
  return { at, totalCourses: last + gather };
}
