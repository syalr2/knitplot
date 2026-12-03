import assert from "node:assert/strict";
import test from "node:test";
import { createStitchActions } from "./chart";
import { chartFloatRounds, circularFloats } from "./float-warnings";
import { createGarmentChart } from "./garment-studio";
import { yokeDocument } from "./yoke-document";
import { makeYokeFixture } from "./yoke-test-fixtures";

test("counts floats across a repeat join but skips single-yarn rounds", () => {
  assert.deepEqual(circularFloats(["a", "a"]), []);
  assert.deepEqual(circularFloats(["a", "a", "a", "b", "b", "a"]), [
    { yarn: "a", length: 2 },
    { yarn: "b", length: 4 },
  ]);
});

test("sock warnings label leg and foot in knitting order and skip no-stitch cells", () => {
  const sock = createGarmentChart(
    {
      kind: "sock",
      repeats: 8,
      trimRounds: 14,
      footLength: 24,
      heel: "short-row",
      brim: "none",
      brimYarn: "accent",
      footChartRows: 2,
    },
    8,
    2,
    32,
    44,
  );
  sock.cells[1][2] = "ink";
  sock.stitchActions = createStitchActions(sock.width, sock.height);
  sock.stitchActions[1][3] = "no-stitch";
  const rows = chartFloatRounds(sock);
  assert.deepEqual(
    rows.map(({ part, round }) => [part, round]),
    [
      ["Leg", 1],
      ["Leg", 2],
      ["Foot", 1],
      ["Foot", 2],
    ],
  );
  assert.equal(rows[2].yarns.find(({ id }) => id === "ink")?.length, 6);
});

test("a yoke round checks all worked repeats, not just the displayed one", () => {
  const yoke = makeYokeFixture();
  yoke.cells[0][2] = 1;
  const [first] = chartFloatRounds(yokeDocument(yoke, "Yoke floats"));
  assert.equal(first.part, "Yoke");
  assert.equal(first.round, 1);
  assert.equal(
    first.yarns.find(({ id }) => id === "1")?.length,
    yoke.cells[0].length - 1,
  );
});
