import assert from "node:assert/strict";
import test from "node:test";

import { createPreviewSettings } from "./chart-schema";
import {
  knitTextures,
  makeYarnRelief,
  mohairFibreColour,
  mohairFlyaways,
} from "./yarn-material";

test("yarn materials produce distinct deterministic relief without changing alpha or dimensions", () => {
  const width = 96;
  const height = 72;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    const grey = 128 + 38 * Math.sin(i / 5);
    data.set([grey, grey, grey, i % 255], i);
  }
  const original = data.slice();
  const outputs = knitTextures.map((texture) => {
    const surface = makeYarnRelief({ width, height, data }, texture);
    assert.equal(surface.width, width);
    assert.equal(surface.height, height);
    for (let i = 3; i < data.length; i += 4) {
      assert.equal(surface.data[i], original[i]);
    }
    assert.deepEqual(surface, makeYarnRelief({ width, height, data }, texture));
    return surface.data;
  });
  assert.deepEqual(data, original);
  for (let i = 0; i < outputs.length; i++) {
    for (const other of outputs.slice(i + 1)) {
      assert.notDeepEqual(outputs[i], other);
    }
  }
});

test("saved previews accept all yarn materials and older saves remain valid", () => {
  assert.equal(createPreviewSettings({}).knitTexture, undefined);
  for (const knitTexture of knitTextures) {
    assert.equal(
      createPreviewSettings({ knitTexture }).knitTexture,
      knitTexture,
    );
  }
  const legacy = createPreviewSettings({ knitTexture: "blown", repeatX: 3 });
  assert.equal(legacy.knitTexture, "wool");
  assert.equal(legacy.repeatX, 3);
});

test("black mohair has dark fibres and coloured mohair retains the yarn hue", () => {
  assert.deepEqual(mohairFibreColour([0, 0, 0], true), [71, 71, 71]);
  assert.deepEqual(mohairFibreColour([42, 25, 117], false), [26, 16, 74]);
  const [r, g, b] = mohairFibreColour([42, 25, 117], true);
  assert.ok(b > r && r > g);
});

test("mohair hairs start on yarn and cross stitch edges at varied heights", () => {
  const tile = mohairFlyaways(0, 0, false);
  const strands = [...tile, ...mohairFlyaways(1, 3, false)];
  assert.deepEqual(tile, mohairFlyaways(0, 0, false));
  assert.notDeepEqual(tile, mohairFlyaways(1, 3, false));
  assert.ok(strands.every(({ x, y }) => x > 0 && x < 1 && y > 0 && y < 1));
  assert.ok(strands.some(({ tx }) => tx < 0));
  assert.ok(strands.some(({ tx }) => tx > 1));
  assert.ok(strands.some(({ ty }) => ty < 0 || ty > 1));
});
