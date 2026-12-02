import assert from "node:assert/strict";
import test from "node:test";
import {
  createStitchReliefSampler,
  stitchReliefIndex,
  swatchReliefContrast,
} from "./stitch-relief";

test("swatch relief gently reduces contrast for paler yarns without flattening them", () => {
  assert.equal(swatchReliefContrast(45, 55, 62), 1);
  const mid = swatchReliefContrast(174, 170, 178);
  const cream = swatchReliefContrast(242, 234, 223);
  assert.ok(cream < mid && mid < 1);
  assert.equal(cream, 0.51);
});

test("photo crop selection is stable and stays within the stitch atlas", () => {
  const counts = Array<number>(16).fill(0);
  for (let row = 0; row < 96; row++) {
    for (let col = 0; col < 120; col++) {
      const sample = stitchReliefIndex(col, row, 16);
      assert.equal(stitchReliefIndex(col, row, 16), sample);
      assert.ok(sample >= 0 && sample < counts.length);
      counts[sample]++;
    }
  }
  assert.ok(counts.every((count) => count > 640 && count < 800));
});

test("sweater photo samples vary without hard seams, including negative sleeve coordinates", () => {
  const width = 32;
  const height = 32;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++)
      data[(y * width + x) * 4] =
        100 + (Math.floor(y / 8) * 4 + Math.floor(x / 8)) * 6;
  }
  const sample = createStitchReliefSampler({ data, width, height });
  let horizontal = 0;
  let vertical = 0;
  for (let i = -12; i < 12; i++) {
    for (let j = -12; j < 12; j++) {
      const center = sample(i + 0.5, j + 0.5);
      assert.equal(center, 100 + stitchReliefIndex(i, j, 16) * 6);
      horizontal += Number(center !== sample(i + 4.5, j + 0.5));
      vertical += Number(center !== sample(i + 0.5, j + 4.5));
      for (const [x, y] of [
        [i, j + 0.5],
        [i + 0.5, j],
        [i, j],
      ]) {
        const values = [sample(x - 1e-6, y - 1e-6), sample(x + 1e-6, y + 1e-6)];
        assert.ok(values.every(Number.isFinite));
        assert.ok(Math.abs(values[0] - values[1]) < 0.01);
      }
    }
  }
  assert.ok(horizontal > 500 && vertical > 500);
});

test("the photo crop sequence does not tile every four stitches or at a repeat boundary", () => {
  for (const [dx, dy] of [
    [4, 0],
    [0, 4],
    [24, 0],
    [0, 24],
  ]) {
    let matches = 0;
    for (let row = 0; row < 80; row++) {
      for (let col = 0; col < 80; col++) {
        if (
          stitchReliefIndex(col, row, 16) ===
          stitchReliefIndex(col + dx, row + dy, 16)
        )
          matches++;
      }
    }
    assert.ok(matches < 640, `too much repetition at offset ${dx}, ${dy}`);
  }
});
