import { wrapHatTurn } from "./hat-stitch-layout";

type Round = { before: number; after: number; groups?: readonly number[] };
type Loop = { lane: number; parents: number[]; centre: number };
export const hatCentredShoulderRows = 8;
export const hatPairedShoulderRows = 9;

/** One wedge viewed from the outside. The knitting order runs right to
 * left here, so the k2tog before the marker is at the left of the wedge.
 * Its decrease track travels to the right across the ordinary wales. */
export function hatSpiralWales(plan: readonly Round[], wedges: number) {
  return hatCrownWales(plan, wedges, false);
}

export function hatCentredWales(
  plan: readonly (Round & { groups: readonly number[] })[],
  wedges: number,
  courseRadii?: readonly number[],
  shoulderRadii?: readonly number[],
) {
  return hatCrownWales(plan, wedges, true, false, courseRadii, shoulderRadii);
}

export function hatPairedWales(
  plan: readonly (Round & { groups: readonly number[] })[],
  wedges: number,
  courseRadii?: readonly number[],
  shoulderRadii?: readonly number[],
) {
  return hatCrownWales(plan, wedges, false, true, courseRadii, shoulderRadii);
}

function hatCrownWales(
  plan: readonly Round[],
  wedges: number,
  centred: boolean,
  paired = false,
  courseRadii?: readonly number[],
  shoulderRadii?: readonly number[],
) {
  const width = plan[0].before;
  const rows: Loop[][] = [
    Array.from({ length: width }, (_, lane) => ({
      lane,
      parents: [],
      centre: (lane + 0.5) / width,
    })),
  ];
  for (const round of plan) {
    const old = rows[rows.length - 1];
    const decreases = round.before !== round.after;
    // Fit the row phase to the unchanged columns, not to the decrease
    // marker. Anchoring the marker made all ordinary columns lean.
    const phase =
      old
        .slice(decreases ? 2 : 0)
        .reduce(
          (sum, loop, i) =>
            sum + loop.centre - (i + (decreases ? 1 : 0) + 0.5) / round.after,
          0,
        ) / Math.max(1, round.after - (decreases ? 1 : 0));
    // Regular stitches prefer the meridian they already occupy. Open
    // up spacing gradually only as the remaining fabric gets smaller.
    const relax = 0.7 + 0.2 * (1 - round.after / width) ** 2;
    let parentIndex = 0;
    const mergeIndex = centred ? (round.groups?.indexOf(3) ?? -1) : -1;
    rows.push(
      Array.from({ length: round.after }, (_, i) => {
        if (centred || paired) {
          const size = round.groups?.[i] ?? 1;
          const parents = old.slice(parentIndex, parentIndex + size);
          parentIndex += size;
          if (paired) {
            const even = (i + 0.5) / round.after;
            const nearLeft = i <= (round.after - 1) / 2;
            const receiving =
              size === 2
                ? parents[0].centre +
                  (nearLeft ? 0.62 : 0.38) *
                    (parents[1].centre - parents[0].centre)
                : parents[0].centre;
            // Keep the lanes close to the live round's pitch. Tracking
            // each parent across several courses below spreads the lean
            // instead of pivoting the whole panel on the decrease row.
            const relax = size === 2 ? 0.9 : 0.82;
            return {
              lane: parents[0].lane,
              parents: parents.map(({ lane }) => lane),
              centre: receiving + (even - receiving) * relax,
            };
          }
          const retained = parents[Math.floor(size / 2)];
          const even = (i + 0.5) / round.after;
          // Keep the original lane away from the merge. The closest
          // neighbours take up the released space first; the rest only
          // relax enough to keep the fabric from bunching over many rounds.
          const gap = mergeIndex < 0 ? Infinity : Math.abs(i - mergeIndex);
          const relax =
            round.after === 1
              ? 1
              : size === 3
                ? 0.27
                : 0.26 + 0.7 * Math.exp(-(((gap - 1) / 2.1) ** 2));
          return {
            lane: retained.lane,
            parents: parents.map(({ lane }) => lane),
            centre: retained.centre + relax * (even - retained.centre),
          };
        }
        const parents =
          decreases && i === 0
            ? old.slice(0, 2)
            : [old[i + (decreases ? 1 : 0)]];
        const previous = parents[0].centre;
        const evenlySpaced = phase + (i + 0.5) / round.after;
        return {
          lane: parents[0].lane,
          parents: parents.map(({ lane }) => lane),
          centre:
            parents.length === 2
              ? round.after === 1
                ? previous + 0.5 * (parents[1].centre - previous)
                : Math.max(
                    previous + 0.16 * (parents[1].centre - previous),
                    Math.min(parents[1].centre, evenlySpaced),
                  )
              : previous + (evenlySpaced - previous) * relax,
        };
      }),
    );
  }
  const lead = centred
    ? hatCentredShoulderRows - 1
    : paired
      ? hatPairedShoulderRows - 1
      : 0;
  const centredRadii =
    centred && courseRadii && shoulderRadii?.length === lead + 1
      ? [...shoulderRadii, ...courseRadii]
      : undefined;
  const centredSector = (2 * Math.PI) / wedges;
  const firstCentredMerge = centred
    ? plan.find((round) => round.groups?.includes(3))
    : undefined;
  const centredRailLane = (firstCentredMerge?.groups?.indexOf(3) ?? 0) + 1;
  const centredRail = (centredRailLane + 0.5) / width;
  // Hide no new decreases here: these full-width body rows only let
  // surviving wales begin turning before the first merge.
  if (lead) {
    for (let i = 0; i < lead; i++)
      rows.unshift(rows[0].map((loop) => ({ ...loop })));
  }
  // Follow the same wale through neighbouring courses, rather than
  // redistributing the stitch cell afresh on each decrease row.
  for (let pass = 0; pass < (centred ? 8 : paired ? 5 : 2); pass++) {
    const previous = rows.map(
      (row) => new Map(row.map((loop) => [loop.lane, loop.centre])),
    );
    for (let r = 1; r < rows.length - 1; r++)
      for (const loop of rows[r]) {
        const lower = previous[r - 1].get(loop.lane);
        const upper = previous[r + 1].get(loop.lane);
        if (lower !== undefined && upper !== undefined)
          loop.centre = 0.25 * lower + 0.5 * loop.centre + 0.25 * upper;
      }
    if (centred) {
      // Close excess spacing right beside the retained stitch. Repeating
      // this during relaxation spreads the adjustment up and down the
      // same wales; it doesn't stretch their loops to fill the empty lane.
      for (const row of rows) {
        const middle = row.findIndex((loop) => loop.parents.length === 3);
        if (middle < 0) continue;
        const pitch = 1 / row.length;
        const centre = row[middle].centre;
        for (const side of [-1, 1]) {
          const neighbour = row[middle + side];
          if (!neighbour) continue;
          const excess = Math.abs(neighbour.centre - centre) - 1.04 * pitch;
          if (excess > 0)
            neighbour.centre -= side * Math.min(0.08 * pitch, 0.45 * excess);
        }
      }
    }
  }
  // An evenly spaced angular lattice can still fan out if the fitted
  // surface loses circumference more slowly than the row loses stitches.
  // Hold the middle of the wedge to its body pitch in fabric coordinates.
  // Fade the correction toward the decrease rails so the joins stay put
  // and the extra pitch doesn't all turn into a gap beside one stitch.
  if (paired && courseRadii) {
    for (let r = shoulderRadii ? 1 : lead + 1; r < rows.length; r++) {
      const row = rows[r];
      const radius = r <= lead ? shoulderRadii?.[r] : courseRadii[r - lead - 1];
      if (!radius || row.length < 3) continue;
      const middle = Math.floor(row.length / 2);
      const angularPitch = row[middle].centre - row[middle - 1].centre;
      const pitchRatio = Math.max(
        0.84,
        Math.min(
          shoulderRadii ? 1.065 : 1,
          1 / (width * radius * angularPitch),
        ),
      );
      const blend = r <= lead ? r / (lead + 1) : 1;
      for (const loop of row) {
        const offset = loop.centre - 0.5;
        loop.centre +=
          blend * offset * (pitchRatio - 1) * (1 - (2 * offset) ** 4);
      }
    }
  }
  if (paired && courseRadii && shoulderRadii?.length === lead + 1) {
    const radii = [...shoulderRadii, ...courseRadii];
    const sector = (2 * Math.PI) / wedges;
    const lateral = (r: number, loop: Loop) =>
      radii[r] * Math.sin(sector * (loop.centre - 0.5));
    const byLane = rows.map(
      (row) => new Map(row.map((loop) => [loop.lane, loop])),
    );
    const targets = rows.map(() => new Map<number, number>());
    for (const body of rows[0]) {
      // Join the body's direction to the ordinary wale already established
      // in the crown. Stop before a merge: the slanted receiving stitches
      // and the consumed legs still belong to the decrease itself.
      let end = 1;
      for (; end <= lead + 4 && end < rows.length; end++) {
        const loop = byLane[end].get(body.lane);
        if (!loop || loop.parents.length > 1) break;
      }
      end--;
      if (end <= lead + 1) continue;
      const a = lateral(0, body);
      const b = lateral(end, byLane[end].get(body.lane)!);
      const average = (b - a) / end;
      const before = shoulderRadii[0] >= 0.999 ? 0 : lateral(1, body) - a;
      const next = byLane[end + 1]?.get(body.lane);
      const after =
        next && next.parents.length === 1
          ? lateral(end + 1, next) - b
          : b - lateral(end - 1, byLane[end - 1].get(body.lane)!);
      const tangent = (slope: number) =>
        slope * average <= 0
          ? 0
          : Math.sign(slope) *
            Math.min(Math.abs(slope), 1.4 * Math.abs(average));
      for (let r = 1; r < end; r++) {
        const t = r / end;
        const mix = t * t * (3 - 2 * t);
        const x =
          a +
          (b - a) * mix +
          end * t * (1 - t) * ((1 - t) * tangent(before) - t * tangent(after));
        const angle =
          Math.asin(Math.max(-1, Math.min(1, x / radii[r]))) / sector;
        targets[r].set(body.lane, 0.5 + angle);
      }
    }
    for (let r = 1; r < targets.length; r++) {
      const row = rows[r];
      const original = row.map((loop) => loop.centre);
      for (const [i, loop] of row.entries()) {
        const next = targets[r].get(loop.lane);
        if (next === undefined) continue;
        const available =
          next < original[i]
            ? original[i] - (original[i - 1] ?? original.at(-1)! - 1)
            : (original[i + 1] ?? original[0] + 1) - original[i];
        const limit = 0.36 * available;
        loop.centre += Math.max(-limit, Math.min(limit, next - original[i]));
      }
    }
  }
  if (centredRadii) {
    const radii = centredRadii;
    const sector = centredSector;
    const railLane = centredRailLane;
    const rail = centredRail;
    const original = rows.map((row) => row.map((loop) => loop.centre));
    const shifts = rows.map((row) => row.map(() => 0));
    const columns = new Map<
      number,
      { row: number; index: number; x: number }[]
    >();
    for (const [r, row] of rows.entries()) {
      for (const [i, loop] of row.entries()) {
        if (loop.lane === railLane || loop.parents.length > 1) continue;
        const track = columns.get(loop.lane) ?? [];
        track.push({
          row: r,
          index: i,
          x: radii[r] * Math.sin(sector * (loop.centre - rail)),
        });
        columns.set(loop.lane, track);
      }
    }
    for (const track of columns.values()) {
      const last = track.at(-1)!;
      const start = Math.max(1, lead - 4);
      const first = track[start];
      if (!first || last.row <= lead + 1) continue;
      // Follow each surviving column in fabric coordinates. Only the last
      // few stitches should bend sharply into the three-to-one join.
      const steps = last.row - first.row;
      for (const { row, index, x } of track.slice(start + 1, -1)) {
        const t = (row - first.row) / steps;
        const blend = Math.min(1, (row - first.row) / 4, (last.row - row) / 2);
        const eased = blend * blend * (3 - 2 * blend);
        const target =
          x + eased * (first.x + (last.x - first.x) * t ** 1.55 - x);
        const wanted =
          rail +
          Math.asin(Math.max(-1, Math.min(1, target / radii[row]))) / sector;
        const centres = original[row];
        const centre = centres[index];
        const pitch =
          wanted < centre
            ? centre - (centres[index - 1] ?? centres.at(-1)! - 1)
            : (centres[index + 1] ?? centres[0] + 1) - centre;
        // The next wedge starts immediately beside this one. Leave its
        // outer wales in phase instead of opening a dotted seam between
        // sections every time a neighbouring column ends at the rail.
        const edge = Math.max(
          0,
          Math.min(1, (Math.min(centre, 1 - centre) - 0.035) / 0.13),
        );
        const seamWeight = edge * edge * (3 - 2 * edge);
        const maxShift = 0.82 * pitch;
        shifts[row][index] =
          seamWeight * Math.max(-maxShift, Math.min(maxShift, wanted - centre));
      }
    }
    // Bound how much adjacent columns can separate, including across the
    // wedge seam. Don't trade the fan for an empty lane beside a wale.
    for (const [r, row] of rows.entries()) {
      const moves = shifts[r];
      const centres = original[r];
      for (let pass = 0; pass < 7; pass++) {
        for (let k = 0; k < row.length; k++) {
          const i = pass % 2 ? row.length - k - 1 : k;
          const j = (i + 1) % row.length;
          const separation = centres[j] + (j === 0 ? 1 : 0) - centres[i];
          const budget = 0.19 * separation;
          if (Math.abs(moves[i] - moves[j]) <= budget) continue;
          if (Math.abs(moves[i]) > Math.abs(moves[j]))
            moves[i] = moves[j] + Math.sign(moves[i] - moves[j]) * budget;
          else moves[j] = moves[i] + Math.sign(moves[j] - moves[i]) * budget;
        }
      }
      row.forEach((loop, i) => {
        loop.centre += moves[i];
      });
    }
  }
  const tracks = rows.map((row, r) =>
    row.map((loop) => {
      const child = rows[r + 1]?.find((next) =>
        next.parents.includes(loop.lane),
      );
      const parent = rows[r - 1]?.find((old) => old.lane === loop.lane);
      return {
        lane: loop.lane,
        centre: loop.centre,
        lower: parent?.centre ?? loop.centre,
        upper: child?.lane === loop.lane ? child.centre : loop.centre,
        ends: !!child && child.lane !== loop.lane,
        fabricTangent:
          centredRadii &&
          loop.lane !== centredRailLane &&
          loop.parents.length <= 1 &&
          child?.lane === loop.lane
            ? Math.tan(centredSector * (loop.centre - centredRail)) /
              centredSector
            : undefined,
        tuckTowards:
          (centred || paired) && child && child.lane !== loop.lane
            ? child.centre
            : undefined,
        joinFrom:
          loop.parents.length === 3
            ? rows[r - 1].find((old) => old.lane === loop.parents[0])?.centre
            : loop.parents.length === 2
              ? rows[r - 1].find((old) => old.lane === loop.parents[1])?.centre
              : undefined,
        joinOther:
          loop.parents.length === 3
            ? rows[r - 1].find((old) => old.lane === loop.parents[2])?.centre
            : undefined,
      };
    }),
  );
  const derivatives = tracks.map((row) =>
    row.map(({ lower, centre, upper, ends }) => {
      const a = centre - lower;
      const b = upper - centre;
      return !ends && a * b > 0 ? (2 * a * b) / (a + b) : 0;
    }),
  );
  const curve = (a: number, b: number, da: number, db: number, t: number) =>
    a +
    t * (da + t * (3 * (b - a) - 2 * da - db + t * (2 * (a - b) + da + db)));
  const lanes = rows.map(
    (row) => new Map(row.map((loop, index) => [loop.lane, index])),
  );

  function sample(turn: number, row: number, fromTop: number, radius: number) {
    row += lead;
    const visible = tracks[row + 1];
    const wrapped = wrapHatTurn(turn) * wedges;
    const y = Math.max(0, Math.min(1, 1 - fromTop));
    const centreAt = (index: number) => {
      const loop = visible[index];
      const current = derivatives[row + 1][index];
      if (y < 0.5) {
        const from = lanes[row]?.get(loop.lane);
        const lower = from === undefined ? 0 : derivatives[row][from];
        return curve(loop.lower, loop.centre, lower, current, y + 0.5);
      }
      if (loop.ends) {
        if (loop.tuckTowards === undefined) return loop.centre;
        // Only the consumed parent leans into the raised centre loop.
        // Tuck its tip under the merger instead of leaving it in a
        // separate lane or pulling the surviving V wider.
        const intoJoin = 2 * y - 1;
        return (
          loop.centre +
          0.39 * intoJoin * intoJoin * (loop.tuckTowards - loop.centre)
        );
      }
      const to = lanes[row + 2]?.get(loop.lane);
      const upper = to === undefined ? 0 : derivatives[row + 2][to];
      return curve(loop.centre, loop.upper, current, upper, y - 0.5);
    };
    const wedge = Math.floor(wrapped - centreAt(0));
    const x = wrapped - wedge;
    let start = 0;
    let end = visible.length;
    while (start < end) {
      const mid = (start + end) >> 1;
      if (centreAt(mid) < x) start = mid + 1;
      else end = mid;
    }
    const yarn = (candidate: number) => {
      const index = (candidate + visible.length) % visible.length;
      const repeat = candidate < 0 ? -1 : candidate >= visible.length ? 1 : 0;
      const centre = centreAt(index) + repeat;
      const dx = x - centre;
      const cell =
        ((((wedge + repeat) % wedges) + wedges) % wedges) * width +
        visible[index].lane;
      const next =
        centreAt((index + 1) % visible.length) +
        (index + 1 === visible.length ? 1 : 0);
      const prior =
        centreAt((index + visible.length - 1) % visible.length) -
        (index === 0 ? 1 : 0);
      const pitch = 0.5 * (next - prior);
      const loop = visible[index];
      let reliefX: number | undefined;
      const tuck = visible[index].ends
        ? 1 - (centred || paired ? 0.35 : 0.24) * Math.max(0, 2 * y - 1)
        : 1;
      // Work in yarn-width units, not the width of a distorted cell.
      const scale =
        centred || paired
          ? Math.max(1 / pitch, Math.min(1.22 / pitch, width * radius))
          : Math.max(1 / pitch, width * radius);
      const rowRadius = centredRadii?.[row + 1];
      if (loop.fabricTangent !== undefined && rowRadius && radius > 0.04) {
        // Take ordinary loop orientation from its fabric column rather than
        // stretching the photographed legs diagonally with the cell. The
        // retained loop and the legs that end at it still lean into the join.
        const upright =
          loop.centre + loop.fabricTangent * (rowRadius / radius - 1);
        const limit = 0.32 * pitch;
        const shift = Math.max(
          -limit,
          Math.min(limit, upright - (centre - repeat)),
        );
        const inset = Math.max(
          0,
          Math.min(1, (0.62 - Math.abs(dx) / pitch) / 0.22),
        );
        const edge = Math.max(
          0,
          Math.min(1, (Math.min(loop.centre, 1 - loop.centre) - 0.05) / 0.16),
        );
        const tips = Math.min(1, Math.max(0, (visible.length - 2) / 8));
        // The photographed legs must still interlock at the boundary of
        // the course. Ease out the directional correction at both ends,
        // and leave intact the gather and joins across the wedge edges.
        const middle = 4 * y * (1 - y);
        const blend =
          0.98 *
          (0.48 + 0.52 * middle * middle) *
          tips *
          edge *
          edge *
          (3 - 2 * edge) *
          inset *
          inset *
          (3 - 2 * inset);
        reliefX = (dx - blend * shift) * scale;
      }
      const joinFrom = visible[index].joinFrom;
      const through = Math.max(0, Math.min(1, (y - 0.1) / 0.47));
      const makeJoin = (parent: number | undefined) =>
        parent === undefined || through === 1
          ? undefined
          : {
              x:
                (dx -
                  (centred || paired ? 0.85 : 1) *
                    (1 - through) ** 2 *
                    (parent + repeat - centre)) *
                scale,
              strength:
                (centred || paired ? 0.49 : 0.7) *
                (1 - through * through * (3 - 2 * through)),
            };
      return {
        x: dx * scale,
        reliefX,
        cell,
        output:
          ((((wedge + repeat) % wedges) + wedges) % wedges) * visible.length +
          index,
        tuck,
        distance: Math.abs(dx),
        join: makeJoin(joinFrom),
        joinOther: makeJoin(visible[index].joinOther),
      };
    };
    const a = yarn(start - 1);
    const b = yarn(start);
    const [near, far] = a.distance < b.distance ? [a, b] : [b, a];
    return { ...near, overlap: far };
  }
  return { rows: rows.slice(lead), sample };
}
