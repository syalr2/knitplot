import assert from "node:assert/strict";
import test from "node:test";
import { buildSockShortRowTopology } from "./sock-short-row-topology";

test("instep stitches are held and resume one for one on the first foot round", () => {
  for (const count of [24, 44, 48, 64, 80, 104, 160]) {
    const { heelRows, firstFoot, heelWidth, firstFootId } =
      buildSockShortRowTopology(count);
    assert.equal(firstFoot.length, count);
    const live = Array.from({ length: count }, (_, i) => i);
    for (const row of heelRows) {
      row.worked.forEach(({ column, parent }, i) => {
        assert.ok(column < heelWidth);
        assert.equal(parent, live[column]);
        live[column] = row.firstId + i;
      });
      assert.ok(row.worked.every(({ column }) => column !== row.wrapColumn));
    }
    for (const { column, parent } of firstFoot) {
      assert.equal(parent, live[column]);
      if (column >= heelWidth) assert.equal(parent, column);
      else assert.ok(parent >= count && parent < firstFootId);
    }
  }
});

test("both directions turn inward, reverse the shaping and wrap the instep edges at the end", () => {
  const { heelRows, heelWidth } = buildSockShortRowTopology(64);
  assert.equal(heelRows.length, 40);
  const knit = heelRows.filter(({ direction }) => direction === "knit");
  const purl = heelRows.filter(({ direction }) => direction === "purl");
  assert.deepEqual(
    knit.slice(0, 10).map(({ wrapColumn }) => wrapColumn),
    Array.from({ length: 10 }, (_, i) => 31 - i),
  );
  assert.deepEqual(
    purl.slice(0, 10).map(({ wrapColumn }) => wrapColumn),
    Array.from({ length: 10 }, (_, i) => i),
  );
  assert.equal(knit.at(-1)?.wrapColumn, heelWidth);
  assert.equal(purl.at(-1)?.wrapColumn, 63);
  assert.equal(purl.at(-1)?.worked.length, heelWidth);
});
