import assert from "node:assert/strict";
import test from "node:test";
import { buildSockInstepJoin } from "./sock-instep-join";
import { createSockStitchLayout } from "./sock-stitch-layout";

const angle = Math.atan(1 / 1.15);

test("the two panels share physical stitch centres and stitch IDs on the joining row", () => {
  for (const count of [44, 48, 64, 80, 104]) {
    const join = buildSockInstepJoin(angle, 3, 260 / count, true, true);
    for (let c = -count / 4; c <= count / 4; c++) {
      const { x, y } = join.seamPoint(c);
      const node = join.frame(x, y);
      assert.ok(Math.abs(node.round) < 1e-9);
      assert.ok(Math.abs(node.column - c) < 1e-9);
      const above = join.frame(x, y - 0.001);
      const below = join.frame(x, y + 0.001);
      assert.ok(Math.abs(above.round + below.round) < 1e-7);
    }
  }
});

test("row and column order stay intact through the visible instep", () => {
  for (const pitch of [1.6, 2.5, 4.8]) {
    const join = buildSockInstepJoin(angle, pitch, 4, true, true);
    for (let x = -65; x <= 65; x += 4) {
      let previous = join.frame(x, -85).round;
      for (let y = -84; y <= 86; y++) {
        const next = join.frame(x, y).round;
        assert.ok(next > previous);
        assert.ok(next - previous < 1.6 / pitch);
        assert.ok(join.frame(x + 1, y).column > join.frame(x, y).column);
        previous = next;
      }
    }
  }
});

test("re-spacing the columns keeps the stripe path and reduces cell-area distortion near the heel tip", () => {
  const pitch = 3;
  const stitchPitch = 4.15;
  const raw = buildSockInstepJoin(angle, pitch, stitchPitch, true);
  const balanced = buildSockInstepJoin(angle, pitch, stitchPitch, true, true);
  const area = (
    join: ReturnType<typeof buildSockInstepJoin>,
    x: number,
    y: number,
  ) => {
    const h = 0.005;
    const c = join.frame(x, y);
    const a = join.frame(x + h, y);
    const b = join.frame(x, y + h);
    return (
      (((a.column - c.column) * (b.round - c.round) -
        (a.round - c.round) * (b.column - c.column)) *
        pitch *
        stitchPitch) /
      (h * h)
    );
  };
  for (const x of [-25, 0, 30, 55]) {
    const seam = raw.seamPoint(x / stitchPitch);
    for (const distance of [8, 16, 24, 36]) {
      const y = seam.y + distance;
      assert.equal(raw.frame(x, y).round, balanced.frame(x, y).round);
      const before = Math.abs(1 - area(raw, x, y));
      const after = Math.abs(1 - area(balanced, x, y));
      assert.ok(after < before);
    }
  }
});

test("the joined panels keep the same pitch away from the heel", () => {
  for (const pitch of [1.6, 2.5, 4.8]) {
    for (const flap of [false, true]) {
      const join = buildSockInstepJoin(angle, pitch, 4, true, true, flap);
      const byFootDistance = (d: number, lane = 0) =>
        join.frame(
          d * Math.sin(angle) + lane * Math.cos(angle),
          d * Math.cos(angle) - lane * Math.sin(angle),
        );
      const legRun = join.frame(0, -190).round - join.frame(0, -214).round;
      const footRun = byFootDistance(214).round - byFootDistance(190).round;
      assert.ok(Math.abs(legRun - 24 / pitch) < 1e-9);
      assert.ok(Math.abs(footRun - legRun) < 1e-9);
      assert.ok(
        Math.abs(
          byFootDistance(214, 4).column - byFootDistance(214).column - 1,
        ) < 1e-9,
      );
    }
  }
});

test("the patterned sole resumes without reversing or stretching the rows at the gusset exit", () => {
  const pitch = 3;
  const stitchPitch = 4.15;
  const baseline = buildSockInstepJoin(angle, pitch, stitchPitch, true, true);
  const flap = buildSockInstepJoin(angle, pitch, stitchPitch, true, true, true);
  const rowAdvance = (join: typeof flap, x: number, y: number) =>
    ((join.frame(x, y + 0.02).round - join.frame(x, y).round) * pitch) / 0.02;
  const atRound = (join: typeof flap, x: number, row: number) => {
    let low = -5;
    let high = 150;
    for (let i = 0; i < 24; i++) {
      const middle = (low + high) / 2;
      if (join.frame(x, middle).round < row) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  };
  const firstPatterned = createSockStitchLayout(
    64,
    14,
    72,
    "flap",
  ).gussetRounds;
  for (const x of [-35, -24, -13]) {
    const seam = flap.seamPoint(x / stitchPitch);
    assert.deepEqual(seam, baseline.seamPoint(x / stitchPitch));
    for (let row = firstPatterned; row < firstPatterned + 6; row++) {
      const old = rowAdvance(baseline, x, atRound(baseline, x, row));
      const next = rowAdvance(flap, x, atRound(flap, x, row));
      assert.ok(
        Math.abs(next - Math.cos(angle)) <= Math.abs(old - Math.cos(angle)),
      );
    }
  }
  for (const pitch of [1.6, 2.5, 4.8]) {
    const join = buildSockInstepJoin(
      angle,
      pitch,
      stitchPitch,
      true,
      true,
      true,
    );
    const step = 0.02;
    for (let x = -65; x <= 65; x += 5) {
      for (let y = -48; y <= 86; y += 2) {
        const c = join.frame(x, y);
        const a = join.frame(x + step, y);
        const b = join.frame(x, y + step);
        assert.ok(b.round > c.round);
        // The two stitch axes cannot flip or fold along the join.
        const det =
          (a.column - c.column) * (b.round - c.round) -
          (a.round - c.round) * (b.column - c.column);
        assert.ok(det > 0);
      }
    }
  }
});
