import assert from "node:assert/strict";
import { test } from "node:test";
import {
  distanceFromPhotoCollar,
  fitsSweaterPhoto,
  photoCoursePosition,
  photoDetailWeight,
  photoSleeveWeight,
  photoStitchPitch,
  renderSweaterPhoto,
  sweaterPhotoYarns,
} from "./yoke-photo-preview";
import { yokeFabric } from "./yoke-fabric-preview";
import { yokeProgramFromProject } from "./yoke-program-from-project";
import { withYokeProgram } from "./yoke-program-state";
import { reflectYokeSections } from "./yoke-mirror";
import { makeYokeFixture } from "./yoke-test-fixtures";
import { yokeDocument } from "./yoke-document";
import { createYokeProject } from "./yoke-project";
import { yokePreviewYarn, sameYokePreviewGeometry } from "./preview-freshness";
import {
  calculateYokeTargets,
  defaultYokeMeasurements,
  suggestYokeSchedule,
} from "./yoke-plan";

test("cached planned geometry reads the exact latest yarns in every yoke view", () => {
  const measurements = defaultYokeMeasurements;
  const plan = calculateYokeTargets(measurements);
  const project = createYokeProject(
    measurements,
    suggestYokeSchedule(plan, measurements.repeats, undefined, "edges"),
  );
  const original = yokeDocument(project);
  const recoloured = yokeDocument({
    ...project,
    palette: ["#ffeedd", "#113355", "#ffddee"],
    cells: project.cells.map((row, r) => row.map((_, c) => (r * 3 + c) % 3)),
  });
  assert.equal(sameYokePreviewGeometry(original, recoloured), true);
  assert.equal(
    sameYokePreviewGeometry(original, { ...recoloured, gaugeRows: 40 }),
    false,
  );
  assert.equal(
    sameYokePreviewGeometry(
      original,
      yokeDocument(
        createYokeProject(
          measurements,
          suggestYokeSchedule(plan, measurements.repeats),
        ),
      ),
    ),
    false,
  );
  for (const view of ["whole", "front", "back", "repeat"] as const) {
    const old = yokeFabric(original, view, 2, false);
    const fresh = yokeFabric(recoloured, view, 2, false);
    assert.deepEqual(
      old.loops.map((node) => yokePreviewYarn(recoloured, node)),
      fresh.loops.map((node) => node.yarn),
    );
  }
  assert.deepEqual(
    sweaterPhotoYarns(recoloured),
    yokeFabric(recoloured, "front", 0, false)
      .rows.slice(0, plan.rounds)
      .reverse()
      .map((row) =>
        row.toSorted((a, b) => b.packed - a.packed).map((node) => node.yarn),
      ),
  );
});

test("edited and mirrored repeats reuse geometry for yarn changes, not stitch changes", () => {
  const project = makeYokeFixture();
  const initial = reflectYokeSections(yokeProgramFromProject(project), [1, 3]);
  const original = yokeDocument(withYokeProgram(project, initial));
  const recolouredProgram = {
    ...initial,
    rounds: initial.rounds.map((row, r) =>
      row.map((section, s) =>
        section.map((op, i) => ({
          ...op,
          color: (r + s + i) % project.palette.length,
        })),
      ),
    ),
  };
  const recoloured = yokeDocument(withYokeProgram(project, recolouredProgram));
  assert.ok(sameYokePreviewGeometry(original, recoloured));
  for (const view of ["whole", "repeat"] as const) {
    const old = yokeFabric(original, view, 1, false);
    const fresh = yokeFabric(recoloured, view, 1, false);
    assert.deepEqual(
      old.loops.map((node) => yokePreviewYarn(recoloured, node)),
      fresh.loops.map((node) => node.yarn),
    );
  }
  const changed = structuredClone(recolouredProgram);
  changed.rounds[0][0][0].action = "purl";
  assert.ok(
    !sameYokePreviewGeometry(
      original,
      yokeDocument(withYokeProgram(project, changed)),
    ),
  );
});

test("a deep but valid yoke is ineligible for the sweater preview", () => {
  const input = {
    ...defaultYokeMeasurements,
    depth: 90,
    gaugeRows: 14,
    backRise: 0,
  };
  const plan = calculateYokeTargets(input);
  const document = yokeDocument(
    createYokeProject(input, suggestYokeSchedule(plan, input.repeats)),
  );
  assert.equal(fitsSweaterPhoto(document), false);
  assert.equal(fitsSweaterPhoto(yokeDocument(makeYokeFixture())), true);
});

test("planner rejects gauge the chart document cannot store", () => {
  for (const key of ["gaugeStitches", "gaugeRows", "gaugeMeasure"]) {
    assert.throws(() =>
      calculateYokeTargets({ ...defaultYokeMeasurements, [key]: 101 }),
    );
  }
});

test("a sweater preview accepts 30% depth but not the next round beyond it", () => {
  for (const [gaugeStitches, gaugeRows, upperArm, underarm, repeats] of [
    [20, 30, 33, 4, 10],
    [8, 20, 30, 5, 8],
  ] as const) {
    for (const [depth, fits] of [
      [30, true],
      [30 + 10 / gaugeRows, false],
    ] as const) {
      const input = {
        ...defaultYokeMeasurements,
        measurementMode: "finished" as const,
        chest: 100,
        upperArm,
        underarm,
        repeats,
        gaugeStitches,
        gaugeRows,
        depth,
        backRise: 0,
      };
      const plan = calculateYokeTargets(input);
      assert.equal(plan.actualBody, 100);
      const project = createYokeProject(
        input,
        suggestYokeSchedule(plan, repeats),
      );
      assert.equal(fitsSweaterPhoto(yokeDocument(project)), fits);
    }
  }
});

test("three rounds have the same depth across the collar and shoulder", () => {
  const document = yokeDocument(makeYokeFixture());
  const { row } = photoStitchPitch(document);
  // Sample along the normals to a nearly horizontal and a sloped segment.
  for (const [x, y, dx, dy] of [
    [30, 150.5, 5, 60],
    [119, 127, 20, 38],
  ]) {
    const length = Math.hypot(dx, dy);
    for (const offset of [-0.25, 0.5, 1.5, 2.5, 3.1]) {
      const distance = distanceFromPhotoCollar(
        x + (dx * offset * row) / length,
        y + (dy * offset * row) / length,
      );
      assert.ok(Math.abs(distance / row - offset) < 0.001);
    }
  }
});

test("stitches turn outwards at the upper sleeve while the torso stays vertical", () => {
  for (const side of [-1, 1]) {
    assert.equal(photoSleeveWeight(side * 350, 290), 1);
    assert.equal(photoSleeveWeight(side * 250, 290), 0);
    assert.equal(photoSleeveWeight(side * 355, 650), 0);
    assert.equal(photoSleeveWeight(side * 550, 650), 1);
  }
});

test("the photo preserves the back-neck purls and only the cuff side of each seam", () => {
  assert.equal(photoDetailWeight(768, 90), 1);
  assert.equal(photoDetailWeight(768, 157), 0);
  for (const [x, seam] of [
    [102, 848],
    [153, 856],
    [1366, 861],
    [1416, 850],
  ]) {
    assert.equal(photoDetailWeight(x, seam - 1), 0);
    assert.equal(photoDetailWeight(x, seam + 2), 0.5);
    assert.equal(photoDetailWeight(x, seam + 5), 1);
  }
});

test("steeper shoulder stitches use less horizontal width for the same arc length", () => {
  // The last quarter of the projected width spans twice as much fabric.
  const arc = Float32Array.of(0, 10, 20, 30, 50);
  assert.equal(photoCoursePosition(0.5, arc), 0.4);
  assert.equal(photoCoursePosition(0.75, arc), 0.6);
  assert.equal(photoCoursePosition(0.875, arc), 0.8);
  assert.equal(photoCoursePosition(-0.875, arc), -0.8);
  assert.equal(photoCoursePosition(1, arc), 1);
});

test("halving stitch and row gauge doubles the mockup's knit texture pitch", () => {
  const chunky = photoStitchPitch(
    yokeDocument(
      makeYokeFixture({
        gaugeStitches: 14,
        gaugeRows: 20,
        repeats: 8,
        backRise: 0,
      }),
    ),
  );
  const fine = photoStitchPitch(
    yokeDocument(
      makeYokeFixture({
        gaugeStitches: 28,
        gaugeRows: 40,
        repeats: 8,
        backRise: 0,
      }),
    ),
  );
  assert.ok(Math.abs(chunky.stitch / fine.stitch - 2) < 0.02);
  assert.ok(Math.abs(chunky.row / fine.row - 2) < 0.02);
});

test("the sweater torso does not repeat the source photo every four stitches or courses", () => {
  const document = yokeDocument(
    makeYokeFixture({
      measurementMode: "finished",
      chest: 104,
      gaugeStitches: 20,
      gaugeRows: 25,
      repeats: 8,
      backRise: 0,
    }),
  );
  assert.deepEqual(photoStitchPitch(document), { stitch: 7.5, row: 6 });
  const width = 768;
  const height = 512;
  const photo = new Uint8ClampedArray(width * height * 4).fill(255);
  const lighting = new Uint8ClampedArray(photo.length).fill(140);
  const atlasSize = 32;
  const atlas = new Uint8ClampedArray(atlasSize ** 2 * 4);
  for (let y = 0; y < atlasSize; y++) {
    for (let x = 0; x < atlasSize; x++)
      atlas[(y * atlasSize + x) * 4] =
        93 + (Math.floor(x / 8) + Math.floor(y / 8) * 4) * 4;
  }
  renderSweaterPhoto(
    { data: photo, width, height },
    lighting,
    { data: atlas, width: atlasSize, height: atlasSize },
    document,
  );
  for (const [dx, dy] of [
    [15, 0],
    [0, 12],
  ]) {
    let changed = 0;
    for (let y = 300; y < 360; y++) {
      for (let x = 325; x < 425; x++) {
        const a = photo[(y * width + x) * 4];
        const b = photo[((y + dy) * width + x + dx) * 4];
        if (Math.abs(a - b) > 2) changed++;
      }
    }
    assert.ok(changed > 3000);
  }
});
