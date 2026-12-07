import assert from "node:assert/strict";
import { test } from "node:test";
import { hatBrimSpan, projectHatSurface } from "./hat-projection";

test("orbit projects the same physical crown from side, halfway and overhead", () => {
  const body = [
    { h: 0, radius: 8 },
    { h: 10, radius: 8 },
    { h: 16, radius: 5 },
    { h: 19, radius: 0 },
  ];
  const visible = [0.22, 0.8, Math.PI / 2].map((tilt) =>
    projectHatSurface(160, 180, 6, 90 + 57 * Math.cos(tilt), body, [], 1, tilt),
  );
  assert.notDeepEqual(visible[0].zones, visible[1].zones);
  assert.notDeepEqual(visible[1].zones, visible[2].zones);
  const centre = 90 * 160 + 80;
  assert.ok(visible[2].heights[centre] > visible[0].heights[centre]);
});

test("a rounder cross-section changes projected depth without widening the hat", () => {
  const width = 140;
  const height = 180;
  const body = [
    { h: 0, radius: 8 },
    { h: 13, radius: 8 },
    { h: 19, radius: 0 },
  ];
  const flat = projectHatSurface(width, height, 6, 132, body, [], 0.8).zones;
  const round = projectHatSurface(width, height, 6, 132, body, [], 1).zones;
  const column = (zones: Uint8Array) =>
    Array.from({ length: height }, (_, y) => zones[y * width + width / 2]);
  assert.ok(column(round).lastIndexOf(1) > column(flat).lastIndexOf(1));
  assert.deepEqual(
    round.slice(86 * width, 87 * width),
    flat.slice(86 * width, 87 * width),
  );
});

test("folding moves the same depth up over the chart without moving the crown", () => {
  assert.deepEqual(hatBrimSpan(5, false), { bottom: -5, top: 0 });
  assert.deepEqual(hatBrimSpan(5, true), { bottom: 0, top: 5 });
  const width = 140,
    height = 170,
    scale = 5,
    origin = 114;
  const body = [
    { h: 0, radius: 8 },
    { h: 10, radius: 8 },
    { h: 15, radius: 0 },
  ];
  function projection(folded: boolean) {
    const { bottom, top } = hatBrimSpan(5, folded);
    return projectHatSurface(width, height, scale, origin, body, [
      { h: bottom, radius: 8.25 },
      { h: top, radius: 8.25 },
    ]);
  }
  const down = projection(false),
    up = projection(true);
  function column(zones: Uint8Array) {
    return Array.from(
      { length: height },
      (_, y) => zones[y * width + width / 2],
    );
  }
  const a = column(down.zones),
    b = column(up.zones);
  assert.equal(a.indexOf(1), b.indexOf(1));
  assert.ok(a.lastIndexOf(2) - b.lastIndexOf(2) > 20);
  assert.ok(
    a.some((v, i) => v === 1 && b[i] === 2),
    "folded cuff occludes lower body colourwork",
  );
});
