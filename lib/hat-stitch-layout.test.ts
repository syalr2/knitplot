import assert from "node:assert/strict";
import { test } from "node:test";
import { hatCrown, hatBodyRounds, type CrownStyle } from "./garment-studio";
import {
  hatCrownRadius,
  hatCrownStitchLayout,
  fitHatCrownRadii,
  wrapHatTurn,
} from "./hat-stitch-layout";
import {
  hatDomeRadius,
  hatAutomaticCrownDimensions,
  centredGatherProgress,
  centredShoulderProgress,
  hatFabricCourses,
  hatPhotoDimensions,
  hatSpiralElevation,
  hatSpiralRadius,
} from "./hat-photo";
import { hatCameraTilt } from "./hat-projection";
import {
  joinedHatLoopRelief,
  photographedHatLoopRelief,
} from "./hat-loop-relief";
import { hatCentredWales, hatSpiralWales } from "./hat-spiral-wales";

test("live stitch counts shape the surface, without a width change at the shoulder", () => {
  const guide = Array.from({ length: 121 }, (_, i) => hatSpiralRadius(i / 120));
  const fast = hatCrownStitchLayout(80, "spiral", 0);
  const slow = hatCrownStitchLayout(80, "spiral", 2);
  const courses = guide.map((_, i) =>
    i < 70 ? i / 10 : 7 + ((i - 70) * (fast.rounds.length + 0.72 - 7)) / 50,
  );
  const a = fitHatCrownRadii(guide, courses, fast.counts);
  const b = fitHatCrownRadii(guide, courses, slow.counts);
  assert.equal(a[0], b[0]);
  assert.ok(
    a[60] < b[60],
    "at the same course a faster schedule has drawn in farther",
  );
  for (const fitted of [a, b]) {
    assert.ok(fitted.at(-1)! < 1e-10);
    for (let i = 1; i < fitted.length - 1; i++) {
      assert.ok(fitted[i] <= fitted[i - 1]);
      assert.ok(fitted[i] - fitted[i + 1] >= fitted[i - 1] - fitted[i] - 1e-12);
    }
  }
});

test("spiral wales end only at the two-to-one decrease before each marker", () => {
  for (const castOn of [48, 80, 96, 120, 160]) {
    const plan = hatCrownStitchLayout(castOn, "spiral");
    const { rows, sample } = hatSpiralWales(plan.rounds, plan.wedges);
    for (const [i, round] of plan.rounds.entries()) {
      const before = rows[i];
      const after = rows[i + 1];
      assert.equal(after.length, round.after);
      assert.deepEqual(
        after.flatMap((loop) => loop.parents),
        before.map((loop) => loop.lane),
      );
      assert.deepEqual(
        after.map((loop) => loop.parents.length),
        [...round.groups].reverse(),
      );
      assert.equal(after[0].lane, before[0].lane);
      if (round.before !== round.after) {
        assert.deepEqual(
          after[0].parents,
          before.slice(0, 2).map((loop) => loop.lane),
        );
        assert.ok(
          after[0].centre > before[0].centre,
          "every merge advances right",
        );
        const eaten = before[1];
        const turn = eaten.centre / plan.wedges;
        for (const fromTop of [0, 0.15, 0.35, 0.5]) {
          const view = sample(turn, i - 1, fromTop, 1);
          assert.equal(view.cell, eaten.lane);
          assert.ok(
            Math.abs(view.x) < 1e-9,
            "the swallowed wale stays upright",
          );
        }
      }
      for (const loop of after) {
        const turn = loop.centre / plan.wedges;
        assert.ok(Math.abs(sample(turn, i, 0.5, 1).x) < 1e-9);
        assert.equal(sample(turn, i, 0.5, 1).cell, loop.lane);
        assert.equal(sample(turn + 1, i, 0.5, 1).cell, loop.lane);
      }
    }
  }
});

test("regular spiral columns take up only a small share of the decrease shift", () => {
  for (const stitches of [48, 80, 120, 160, 256]) {
    const plan = hatCrownStitchLayout(stitches, "spiral");
    const { rows } = hatSpiralWales(plan.rounds, plan.wedges);
    for (
      let i = 1;
      i < rows.length && rows[i].length >= rows[0].length * 0.65;
      i++
    ) {
      for (const loop of rows[i].slice(1)) {
        const parent = rows[i - 1].find((old) => old.lane === loop.lane)!;
        const shiftInStitches =
          Math.abs(loop.centre - parent.centre) * rows[i].length;
        assert.ok(
          shiftInStitches < 0.27,
          `ordinary stitch shifted ${shiftInStitches} widths`,
        );
      }
    }
  }
});

test("centred wale tracks keep the middle parent and carry ordinary stitches through the join", () => {
  for (const stitches of [24, 68, 96, 120, 160, 256]) {
    for (const pace of [0, 1, 2]) {
      const { rounds, wedges } = hatCrownStitchLayout(
        stitches,
        "centred",
        pace,
      );
      const { rows, sample } = hatCentredWales(rounds, wedges);
      for (const [r, { groups, after }] of rounds.entries()) {
        assert.equal(rows[r + 1].length, after);
        assert.deepEqual(
          rows[r + 1].flatMap((loop) => loop.parents),
          rows[r].map((loop) => loop.lane),
        );
        for (const [i, loop] of rows[r + 1].entries()) {
          assert.equal(loop.parents.length, groups[i]);
          assert.equal(loop.lane, loop.parents[Math.floor(groups[i] / 2)]);
          assert.ok(i === 0 || loop.centre > rows[r + 1][i - 1].centre);
          const turn = loop.centre / wedges;
          const frame = sample(turn, r, 0.5, 1);
          assert.equal(frame.cell, loop.lane);
          assert.ok(Math.abs(frame.x) < 1e-9);
          assert.equal(sample(turn + 1, r, 0.5, 1).cell, loop.lane);
          assert.equal(Boolean(frame.join), groups[i] === 3);
          assert.equal(Boolean(frame.joinOther), groups[i] === 3);
        }
      }
    }
  }
});

test("centred decreases leave wales away from the join in their existing lanes", () => {
  const { rounds, wedges } = hatCrownStitchLayout(96, "centred", 1);
  const { rows } = hatCentredWales(rounds, wedges);
  const first = rounds.findIndex((round) => round.after < round.before);
  const parents = rows[first];
  const children = rows[first + 1];
  const retained = children.find((loop) => loop.parents.length === 3)!;
  const motion = (loop: (typeof children)[number]) =>
    Math.abs(loop.centre - parents[loop.lane].centre) * parents.length;
  for (const loop of children.filter(
    (loop) => Math.abs(loop.lane - retained.lane) >= 6,
  ))
    assert.ok(motion(loop) < 0.15);
  assert.ok(motion(retained) < 0.1);
});

test("the mapped crown accounts for every parent and child from the written schedules", () => {
  const styles: CrownStyle[] = ["spiral", "paired", "centred"];
  for (const style of styles) {
    for (let stitches = 24; stitches <= 256; stitches += 4) {
      const { wedges, rounds, counts, column } = hatCrownStitchLayout(
        stitches,
        style,
      );
      assert.deepEqual(counts, hatCrown(stitches, style).counts);
      for (const [row, round] of rounds.entries()) {
        assert.equal(round.groups.length * wedges, counts[row + 1]);
        assert.equal(
          round.groups.reduce((a, b) => a + b, 0) * wedges,
          counts[row],
        );
        for (const [i, left] of round.parentEdges.slice(0, -1).entries()) {
          const midpoint = (left + round.groups[i] / 2) / round.before / wedges;
          assert.ok(Math.abs(column(midpoint, row) - i - 0.5) < 1e-10);
        }
      }
    }
  }
});

test("crown columns wrap after a full turn", () => {
  assert.equal(wrapHatTurn(1), 0);
  const sample = hatCrownStitchLayout(80, "spiral");
  const turn = 0.3125;
  assert.equal(sample.column(turn, 0.25), sample.column(turn + 1, 0.25));
});

test("rounded silhouette leaves the side with no change in tangent or curvature", () => {
  assert.equal(hatDomeRadius(0), 1);
  assert.equal(hatDomeRadius(1), 0);
  assert.ok((1 - hatDomeRadius(0.001)) / 0.001 ** 2 < 0.1);
  for (let i = 1; i <= 100; i++)
    assert.ok(hatDomeRadius(i / 100) < hatDomeRadius((i - 1) / 100));
});

test("the spiral tip tapers continuously into the rounded shoulder", () => {
  assert.equal(hatSpiralElevation(0), 1);
  assert.equal(hatSpiralElevation(1), 0);
  assert.ok((1 - hatSpiralElevation(0.01)) / 0.01 > 0.34);
  assert.ok((1 - hatSpiralRadius(0.001)) / 0.001 ** 2 < 0.1);
  let lastSlope = 0;
  for (let i = 1; i <= 100; i++) {
    const radius = i / 100;
    const z = hatSpiralElevation(radius);
    const slope = z - hatSpiralElevation((i - 1) / 100);
    assert.ok(
      slope < lastSlope,
      "no shelf behind the point or hinge at the shoulder",
    );
    assert.ok(Math.abs(hatSpiralRadius(z) - radius) < 1e-5);
    lastSlope = slope;
  }
});

test("automatic crown reserves the same front-facing pitch as body rows", () => {
  for (const [stitches, widthGauge, rowGauge] of [
    [80, 16, 24],
    [96, 20, 28],
    [120, 24, 34],
  ]) {
    const rowPitch = 10 / rowGauge;
    const depth =
      Math.tan(hatCameraTilt) *
      ((stitches * 10) / widthGauge / (2 * Math.PI)) *
      1.21;
    const rounds = hatCrown(stitches).rounds;
    const { height, shoulderLead } = hatAutomaticCrownDimensions(
      11,
      rounds * rowPitch,
      rowPitch,
      depth,
    );
    const rim = hatSpiralRadius(shoulderLead / (height + shoulderLead), true);
    const pitch = (height + depth * rim) / (rounds + 0.38);
    assert.ok(Math.abs(pitch / rowPitch - 1) < 0.001);
  }
});

test("the automatic dome turns in early and keeps a curved shoulder through the gather", () => {
  const radius = (z: number) => hatSpiralRadius(z, true);
  assert.equal(radius(0), 1);
  assert.equal(radius(1), 0);
  assert.ok(1 - radius(0.01) < 0.0001, "no kink where the dome starts");
  assert.ok(radius(0.35) < 0.94, "the shoulder starts curving below the crown");
  assert.ok(radius(0.85) > 0.45, "the upper crown stays round, not conical");
  assert.ok(radius(0.99) < 0.07, "only the final gather bends into the tip");
  let previous = 0;
  for (let i = 1; i <= 100; i++) {
    const shrink = radius((i - 1) / 100) - radius(i / 100);
    assert.ok(shrink > previous, "curvature must not turn into a shelf");
    previous = shrink;
  }
});

test("paired body and crown share one physical row pitch with no jump or lost courses", () => {
  const shoulder = 15;
  const radius = (h: number) => (h <= shoulder ? 9 : 24 - h);
  for (const castOn of [24, 68, 112, 160, 256]) {
    const rounds = 36 + hatCrown(castOn, "paired").counts.length - 1 + 0.72;
    const map = hatFabricCourses(24, rounds, radius);
    const distanceAt = (h: number) =>
      h < shoulder ? h : shoulder + (h - shoulder) * Math.SQRT2;
    const expected = distanceAt(24) / rounds;
    assert.equal(map.at(0), 0);
    assert.equal(map.at(24), rounds);
    for (let round = 1; round < rounds; round++) {
      const lower = map.heightAtCourse(round - 1);
      const upper = map.heightAtCourse(round);
      assert.ok(Math.abs(map.at(upper) - round) < 1e-9);
      assert.ok(
        Math.abs(distanceAt(upper) - distanceAt(lower) - expected) < 1e-9,
      );
    }
  }
});

test("centred crown gathers closer at the top without moving its shoulder or losing rounds", () => {
  for (const courses of [5, 11, 21, 45, 82]) {
    const start = 1 - Math.min(0.4, 4 / courses);
    assert.equal(centredGatherProgress(start, courses), start);
    assert.equal(centredGatherProgress(1, courses), 1);
    let last = 0;
    for (let i = 1; i <= 500; i++) {
      const position = i / 500;
      const mapped = centredGatherProgress(position, courses);
      assert.ok(mapped > last);
      assert.ok(mapped <= position);
      last = mapped;
    }
    const nearTip = 1 - 0.5 / courses;
    assert.ok(1 - centredGatherProgress(nearTip, courses) > 0.65 / courses);
  }
});

test("centred shaping starts at body pitch and eases into the original crown spacing", () => {
  const courses = 21.72;
  const boundary = 4 / courses;
  for (const ratio of [0.65, 0.9, 1, 1.2, 1.5]) {
    assert.equal(centredShoulderProgress(0, ratio, courses), 0);
    assert.ok(
      Math.abs(centredShoulderProgress(1e-7, ratio, courses) / 1e-7 - ratio) <
        1e-6,
    );
    assert.equal(centredShoulderProgress(boundary, ratio, courses), boundary);
    assert.equal(centredShoulderProgress(0.9, ratio, courses), 0.9);
    let previous = 0;
    for (let i = 1; i <= 500; i++) {
      const course = centredShoulderProgress(i / 500, ratio, courses);
      assert.ok(course > previous);
      previous = course;
    }
  }
});

test("the first centred merge takes its parent yarn directly from the body lanes", () => {
  const stitches = 96;
  const layout = hatCrownStitchLayout(stitches, "centred", undefined, {
    startOffset: 5,
  });
  for (let i = 1; i < 240; i++) {
    const turn = (i + 0.1) / 240;
    const edge = layout.loopFrame(turn, 0, 0);
    const justAbove = layout.loopFrame(turn, 0, 1e-5);
    assert.ok(
      Math.abs(edge.parentColumn - layout.relativeTurn(turn) * stitches) < 1e-9,
    );
    assert.ok(Math.abs(justAbove.parentColumn - edge.parentColumn) < 1e-6);
  }
});

test("every supported hat size shares one decrease plan and can shift its balanced sections", () => {
  for (let stitches = 24; stitches <= 256; stitches += 4) {
    for (const style of ["spiral", "paired", "centred"] as const) {
      const standard = hatCrown(stitches, style);
      const placement = {
        decreaseRounds: Array.from(
          { length: standard.decreases },
          (_, i) => 2 + i * 3,
        ),
        startOffset: Math.min(3, standard.width - 1),
      };
      const plan = hatCrown(stitches, style, undefined, placement);
      const layout = hatCrownStitchLayout(
        stitches,
        style,
        undefined,
        placement,
      );
      const unshifted = hatCrownStitchLayout(stitches, style, undefined, {
        decreaseRounds: placement.decreaseRounds,
      });
      assert.equal(plan.placementError, undefined);
      assert.deepEqual(layout.counts, plan.counts);
      assert.equal(plan.remaining, standard.remaining);
      assert.deepEqual(
        plan.counts.flatMap((count, i) =>
          i > 0 && count < plan.counts[i - 1] ? [i] : [],
        ),
        style === "paired"
          ? [...placement.decreaseRounds, plan.rounds]
          : placement.decreaseRounds,
      );
      for (const [i, row] of layout.rounds.entries()) {
        assert.equal(row.parentEdges.at(-1), row.before);
        assert.equal(row.groups.length, row.after);
        assert.ok(row.groups.every((group) => group >= 1 && group <= 3));
        const turn = 0.12;
        const moved = layout.loopFrame(turn, i, 0.5);
        const original = unshifted.loopFrame(
          turn + placement.startOffset / stitches,
          i,
          0.5,
        );
        assert.ok(Math.abs(moved.column - original.column) < 1e-9);
        assert.ok(Math.abs(moved.parentColumn - original.parentColumn) < 1e-9);
      }
    }
  }
});

test("custom crown plans reject missing decreases, out-of-order rounds and invalid offsets", () => {
  const rounds = hatCrown(96).decreaseRounds;
  for (const placement of [
    { decreaseRounds: rounds.slice(1) },
    { decreaseRounds: [5, ...rounds.slice(1)] },
    { decreaseRounds: [1, 1, ...rounds.slice(2)] },
    { decreaseRounds: [1, 7, ...rounds.slice(2)] },
    { startOffset: 12 },
  ]) {
    const invalid = hatCrown(96, "spiral", undefined, placement);
    assert.ok(invalid.placementError);
    assert.deepEqual(invalid.counts, hatCrown(96).counts);
  }
});

test("matching finished sizes retain their proportions at contrasting gauges", () => {
  const dimensions = [
    [16, 24],
    [24, 34],
  ].map(([gauge, rowGauge]) => {
    const stitches = 5 * gauge;
    const trim = Math.round(rowGauge / 2);
    const body = hatBodyRounds(20.5, rowGauge, stitches, trim);
    return hatPhotoDimensions(
      50,
      rowGauge,
      body,
      hatCrown(stitches).rounds,
      trim,
    );
  });
  assert.equal(dimensions[0].flatWidth, dimensions[1].flatWidth);
  for (const d of dimensions) {
    assert.ok(
      Math.abs(d.bodyHeight + d.crownHeight + d.brimHeight - 20.5) < 0.3,
    );
    assert.equal(d.brimHeight, 5);
  }
});

test("the spiral crown keeps comparable stitch width through each decrease round", () => {
  for (const stitches of [80, 120]) {
    const crown = hatCrownStitchLayout(stitches, "spiral");
    const radius = hatCrownRadius(crown.counts);
    for (const [round, live] of crown.counts.entries()) {
      const widthPerStitch = (radius.at(round) * stitches) / live;
      assert.ok(
        widthPerStitch > 0.93 && widthPerStitch < 1.07,
        `round ${round}: ${widthPerStitch}`,
      );
    }
    for (let i = 1; i <= 256; i++)
      assert.ok(
        radius.at((i * radius.totalCourses) / 256) <=
          radius.at(((i - 1) * radius.totalCourses) / 256),
      );
    assert.equal(radius.at(radius.totalCourses), 0);
    const joining = crown.frame((crown.rounds[0].before - 1) / stitches, 0);
    assert.equal(joining.parentWeight, 1);
    assert.ok(
      Math.abs(joining.parentColumn - (crown.rounds[0].before - 1)) < 1e-9,
    );
  }
});

test("receiving loops use the exact outgoing lanes of the previous round", () => {
  for (const style of ["spiral", "paired", "centred"] as const) {
    const crown = hatCrownStitchLayout(80, style);
    for (let row = 0; row < crown.rounds.length; row++)
      for (let i = 0; i < 161; i++) {
        const turn = (i + 0.5) / 161;
        const expected =
          row === 0 ? turn * 80 : crown.loopFrame(turn, row - 1, 1).column;
        const incoming = crown.loopFrame(turn, row, 0);
        assert.ok(Math.abs(incoming.parentColumn - expected) < 1e-9);
      }
  }
  const crown = hatCrownStitchLayout(80, "spiral");
  assert.equal(crown.loopFrame(0.005, 0, 0).parentWeight, 0);
  assert.equal(crown.loopFrame(0.117, 0, 0).parentWeight, 1);
  assert.equal(crown.loopFrame(0.117, 0, 1).parentWeight, 0);
});

test("photo stitches keep their crop centres and feather across both seams", () => {
  const sample = (turn: number, course: number) =>
    photographedHatLoopRelief(
      course,
      () => {
        const left = { x: turn, cell: 0, tuck: 1, distance: turn };
        const right = { x: turn - 1, cell: 1, tuck: 1, distance: 1 - turn };
        return turn <= 0.5
          ? { ...left, overlap: right }
          : { ...right, overlap: left };
      },
      (cell, round, x, y) => cell * 100 + round * 10 + 2 * x + y,
    );
  assert.equal(sample(0, 0.5), 1.5);
  assert.equal(sample(1, 0.5), 101.5);
  assert.ok(
    Math.abs(sample(0.5 - 1e-6, 0.5) - sample(0.5 + 1e-6, 0.5)) < 0.001,
  );
  assert.ok(Math.abs(sample(0.25, 1 - 1e-6) - sample(0.25, 1 + 1e-6)) < 0.001);
});

test("overlapping yarn does not break at the edge of a decrease round", () => {
  const crown = hatCrownStitchLayout(80, "spiral");
  for (let i = 0; i < 233; i++) {
    const turn = i / 233;
    const frame = (round: number, source: number) => ({
      ...(round < 0
        ? { column: turn * 80 }
        : crown.loopFrame(turn, round, 1 - source)),
      lean: 0,
    });
    assert.ok(
      Math.abs(
        joinedHatLoopRelief(1 - 1e-6, frame) -
          joinedHatLoopRelief(1 + 1e-6, frame),
      ) < 0.002,
    );
  }
});
