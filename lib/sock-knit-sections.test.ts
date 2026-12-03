import assert from "node:assert/strict";
import test from "node:test";
import { sockKnitSections, sockSectionSize } from "./sock-knit-sections";

test("50 rounds is the default, including for retired settings below 25", () => {
  assert.equal(sockSectionSize(), 50);
  assert.equal(sockSectionSize(10), 50);
  assert.equal(sockSectionSize(25), 25);
  assert.equal(sockSectionSize(100), 100);
});

test("vertical pages keep global rounds in order and reset visible numbering at the foot", () => {
  const pages = sockKnitSections(149, 83, 25);
  assert.deepEqual(
    pages.map(({ part, start, end, firstRound, lastRound }) => [
      part,
      start,
      end,
      firstRound,
      lastRound,
    ]),
    [
      ["Leg", 1, 25, 1, 25],
      ["Leg", 26, 50, 26, 50],
      ["Leg", 51, 66, 51, 66],
      ["Foot", 1, 25, 67, 91],
      ["Foot", 26, 50, 92, 116],
      ["Foot", 51, 75, 117, 141],
      ["Foot", 76, 83, 142, 149],
    ],
  );
  assert.ok(sockKnitSections(66, 0, 15).every(({ part }) => part === "Leg"));
});
