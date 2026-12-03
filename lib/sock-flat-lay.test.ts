import assert from "node:assert/strict";
import test from "node:test";
import {
  sockHeelPatch,
  sockPreviewGeometry,
  sockPreviewHeelAnchor,
} from "./garment-photo";
import {
  buildFlatSockJoin,
  flatHeelStitchFrame,
  flatSockRibFrame,
  flatSockToeShift,
  mapSockHeelCourses,
  shortRowHeelTurnSlope,
  shortRowHeelTurnTip,
  shortRowHeelPatchTip,
} from "./sock-flat-lay";
import { createSockStitchLayout } from "./sock-stitch-layout";

const angle = Math.atan(1 / 1.15);
const radius = 128;
const sin = Math.sin(angle);
const cos = Math.cos(angle);
const mid = angle / 2;
const tangent = radius * Math.tan(mid);

test("the straight foot eases into a bowed toe without added or reversed rows", () => {
  const toe = 176;
  const half = 61.5;
  const shift = (along: number, across: number) =>
    flatSockToeShift(along, across, toe, half);
  const at = (along: number, across: number) => along + shift(along, across);
  assert.equal(at(toe, half), toe);
  assert.equal(at(toe, -half), toe);
  assert.equal(at(90, 0), 90);
  assert.equal(at(130, 0), 130);
  assert.equal(at(249, 0), 249);
  assert.ok(at(toe - 8, 0) > toe);
  assert.ok(at(toe - 10, 0) < toe);
  for (let across = -half; across <= half; across += 2) {
    for (let along = 48; along <= 249; along += 1) {
      const step = at(along + 1, across) - at(along, across);
      assert.ok(step > 0.69 && step < 1.31);
    }
  }
});

test("the actual heel boundary carries the last leg course and first foot course", () => {
  for (const [legCm, footCm, legRows, cuffRows] of [
    [18.6, 23, 33, 8],
    [18.6, 23, 66, 16],
    [9.5, 23, 30, 12],
    [18.6, 30, 66, 16],
  ]) {
    const geometry = sockPreviewGeometry(legCm, footCm, 20);
    const [x0, y0] = geometry.project(210, 284);
    const pitch = (y0 - 45 - tangent + radius * mid) / (legRows + cuffRows);
    const join = buildFlatSockJoin(angle, radius, pitch, pitch, 1);
    const base = (x: number, y: number) => {
      const { round, column } = join.frame(x - x0, y - y0);
      return {
        across: column,
        round: mapSockHeelCourses(round, column, radius, join.edgeRounds),
      };
    };
    const anchor = sockPreviewHeelAnchor(
      geometry.project,
      base,
      1.45 * join.edgeRounds,
      legRows,
    );
    const mapped = (x: number, y: number) => {
      const { round, across } = base(...geometry.project(x, y));
      return anchor(round, across);
    };
    for (const x of [143, 153, 169, 186, 194]) {
      const y = sockHeelPatch(x, 0, false).top;
      const edge = mapped(x, y);
      if (x <= 186) assert.ok(Math.abs(edge + 0.54) < 0.06);
      // The taper is allowed to round the nose within the contact row.
      assert.equal(Math.floor(edge), -1);
      assert.ok(mapped(x, y - 1) < edge);
    }
    for (const y of [311, 322, 334, 345]) {
      const x = sockHeelPatch(0, y, false).edge;
      const edge = mapped(x, y);
      assert.ok(Math.abs(edge - 0.54) < 0.06);
      assert.equal(Math.floor(edge), 0);
      assert.ok(mapped(x + 1, y) > edge);
    }
    assert.equal(anchor(-legRows, -45), -legRows);
    assert.equal(anchor(45, -45), 45);
  }
});

function mappedJoin(pitch: number) {
  const stitchPitch = 8;
  const join = buildFlatSockJoin(angle, radius, pitch, pitch, stitchPitch);
  const courseAt = (x: number, y: number) => {
    const { round, column } = join.frame(x, y);
    return mapSockHeelCourses(
      round,
      column * stitchPitch,
      radius,
      join.edgeRounds,
    );
  };
  const yAtCourse = (x: number, round: number) => {
    let low = -100;
    let high = 150;
    for (let step = 0; step < 30; step++) {
      const y = (low + high) / 2;
      if (courseAt(x, y) < round) low = y;
      else high = y;
    }
    return (low + high) / 2;
  };
  return { courseAt, yAtCourse, edgeRounds: join.edgeRounds };
}

test("leg courses dip above the heel while foot courses turn beside it", () => {
  const pitch = 6;
  const { yAtCourse, edgeRounds } = mappedJoin(pitch);
  const lastLeg = (x: number) => yAtCourse(x, -0.65 * edgeRounds);
  const firstFoot = (x: number) => yAtCourse(x, 0.38 * edgeRounds);
  // The upper stripe still dips, but without a deep trough on the heel
  // side; the real flat-laid samples turn more gently than the old draft.
  assert.ok(lastLeg(-20) - lastLeg(-62) > 3);
  assert.ok(lastLeg(-20) - lastLeg(-62) < 10);
  assert.ok(lastLeg(-20) - lastLeg(60) > 20);
  // The foot guide starts steep and becomes roughly parallel to the leg
  // guide on the instep; the two rows never swap or cross.
  assert.ok(firstFoot(-20) - firstFoot(12) > 22);
  assert.ok(firstFoot(25) - firstFoot(60) < 28);
  assert.ok(firstFoot(-20) - lastLeg(-20) - (firstFoot(60) - lastLeg(60)) > 30);
  assert.ok(firstFoot(60) - lastLeg(60) > pitch);
});

test("steep upper and shallow lower wales share stitch IDs along the turn", () => {
  const frame = (x: number, y: number) => flatHeelStitchFrame(x, y, 4, 6);
  const slope = shortRowHeelTurnSlope;
  const norm = Math.hypot(1, slope);
  assert.equal(frame(shortRowHeelTurnTip.x, shortRowHeelTurnTip.y).turn, 1);
  const { x: tipX, y: tipY } = shortRowHeelPatchTip;
  const patch = sockHeelPatch(tipX, tipY, false);
  assert.ok(Math.abs(patch.top - tipY) < 1e-9);
  assert.ok(Math.abs(patch.edge - tipX) < 1e-9);
  assert.equal(frame(tipX, tipY).turn, 1);
  assert.ok(frame(205, 296.42).turn < 0.03);
  assert.ok(
    frame(shortRowHeelTurnTip.x, shortRowHeelTurnTip.y - 5).turn < 0.01,
  );
  for (const x of [shortRowHeelTurnTip.x, 132, 150, 174, 194, tipX]) {
    const y = shortRowHeelTurnTip.y - slope * (x - shortRowHeelTurnTip.x);
    const onTurn = frame(x, y);
    const upper = frame(
      x + ((0.63 - slope) * 0.3) / norm,
      y - ((1 + 0.63 * slope) * 0.3) / norm,
    );
    const lower = frame(
      x + ((1.58 + slope) * 0.3) / norm,
      y + ((1 - 1.58 * slope) * 0.3) / norm,
    );
    assert.ok(onTurn.course < 1e-8);
    assert.ok(Math.abs(upper.column - onTurn.column) < 1e-8);
    assert.ok(Math.abs(lower.column - onTurn.column) < 0.01);
    assert.ok(upper.course > 0 && lower.course > 0);
  }
});

test("cuff ribbing fits the same count and alternates knit with purl", () => {
  for (const rib of [1, 2]) {
    for (const band of [-3, -1, 0, 1, 3]) {
      const start = band * 2 * rib;
      assert.deepEqual(flatSockRibFrame(start, rib), {
        column: start,
        purl: false,
      });
      const knit = flatSockRibFrame(start + 0.6 * rib, rib);
      const purl = flatSockRibFrame(start + 1.6 * rib, rib);
      assert.equal(knit.purl, false);
      assert.equal(purl.purl, true);
      assert.ok(knit.column < start + rib);
      assert.ok(purl.column > start + rib && purl.column < start + 2 * rib);
    }
  }
});

test("the centre stripe retains room across the visible instep", () => {
  for (const pitch of [3, 6]) {
    const { courseAt, yAtCourse, edgeRounds } = mappedJoin(pitch);
    const step = 0.01;
    for (let x = 20; x <= 65; x += 5) {
      for (const phase of [-0.26, -0.13, 0, 0.13, 0.26]) {
        const y = yAtCourse(x, phase * edgeRounds);
        // The inverse gradient length is row pitch perpendicular to the
        // bands, rather than the distance along a vertical screen line.
        const gradient =
          Math.hypot(
            courseAt(x + step, y) - courseAt(x - step, y),
            courseAt(x, y + step) - courseAt(x, y - step),
          ) /
          (2 * step);
        assert.ok(1 / gradient > 0.55 * pitch);
      }
    }
  }
});

test("heel chart mapping preserves round order and leaves the straight grids unchanged", () => {
  for (const edge of [4, 8, 16, 24]) {
    for (let offset = -80; offset <= 80; offset += 2) {
      const course = (r: number) =>
        mapSockHeelCourses(r * edge, offset, radius, edge);
      assert.equal(course(-1.9), -1.9 * edge);
      assert.equal(course(2.2), 2.2 * edge);
      for (let r = -1.9; r <= 2.2; r += 0.02) {
        const slope = (course(r + 0.001) - course(r)) / (0.001 * edge);
        assert.ok(slope > 0.4 && slope < 3.3, `round slope ${slope}`);
      }
    }
  }
});

test("flat lay keeps the same stitch identity through both tangent joins", () => {
  for (const count of [32, 56, 64, 104]) {
    const width = 266 / count;
    const join = buildFlatSockJoin(angle, radius, 3, 3, width);
    const layout = createSockStitchLayout(count, 10, 40, "short-row");
    for (let lane = -Math.floor(count / 4); lane <= count / 4; lane++) {
      const offset = (lane + 0.5) * width;
      const radial = radius - offset;
      for (const t of [0, 0.001, mid, angle - 0.001, angle]) {
        const point = join.frame(
          radius - radial * Math.cos(t),
          -tangent + radial * Math.sin(t),
        );
        assert.ok(Math.abs(point.column - (lane + 0.5)) < 1e-9);
        if (t === mid) {
          assert.ok(Math.abs(point.round) < 1e-9);
          assert.equal(
            layout.address(layout.firstFoot - 1, Math.floor(point.column))
              .column,
            layout.address(layout.firstFoot, Math.floor(point.column)).column,
          );
        }
      }
    }
  }
});

test("the shaft and foot outside the ankle have straight, evenly spaced rounds", () => {
  const legPitch = 4;
  const footPitch = 3;
  const join = buildFlatSockJoin(angle, radius, legPitch, footPitch, 4);
  for (const offset of [-66, -32, 0, 32, 66]) {
    const leg = join.frame(offset, -132);
    assert.equal(leg.round, join.frame(0, -132).round);
    assert.ok(Math.abs(join.frame(offset, -128).round - leg.round - 1) < 1e-9);
    const foot = (distance: number) =>
      join.frame(distance * sin + offset * cos, distance * cos - offset * sin);
    assert.ok(Math.abs(foot(140).round - foot(143).round + 1) < 1e-9);
    assert.ok(
      Math.abs(foot(140).round - join.frame(140 * sin, 140 * cos).round) < 1e-9,
    );
  }
});

test("the bend preserves row order and redistributes extreme stripe spacing", () => {
  const pitch = 3;
  const join = buildFlatSockJoin(angle, radius, pitch, pitch, 4);
  const delta = 0.0001;
  for (let offset = -66; offset <= 66; offset += 3) {
    const radial = radius - offset;
    for (let t = delta; t < angle - delta; t += 0.02) {
      const course = (theta: number) =>
        join.frame(
          radius - radial * Math.cos(theta),
          -tangent + radial * Math.sin(theta),
        ).round;
      const density =
        ((course(t + delta) - course(t - delta)) * pitch) /
        (2 * delta * radial);
      assert.ok(density > 0.6 && density < 2.2, `row density ${density}`);
      // The centre of the visible instep is where untreated bands pinch.
      // Check that zone separately from the outer tangent transitions.
      if (Math.abs(t - mid) < angle / 6) {
        assert.ok(density < 1.6, `instep density ${density}`);
      }
    }
  }
  const course = (t: number) =>
    join.frame(radius - 62 * Math.cos(t), -tangent + 62 * Math.sin(t)).round;
  const frontDensity =
    ((course(mid + delta) - course(mid - delta)) * pitch) / (2 * delta * 62);
  assert.ok(frontDensity < 1.35);
});
