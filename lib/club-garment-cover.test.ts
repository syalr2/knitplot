import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { defaultDocument } from "./chart";
import { createGarmentChart, type GarmentKind } from "./garment-studio";
import { readClubCover } from "./club-cover";
import { clubSnapshot, readClubShare } from "./chart-club";
import { renderClubShareArt } from "./club-share-art";

const request = {
  sourceId: "741eec8c-5d6a-4f10-85b6-98cbebbc042e",
  sourceVersion: 1,
  title: "My garment",
  confirmRights: true,
};
function garment(
  kind: GarmentKind,
  heel: "short-row" | "flap" | "forethought" = "short-row",
) {
  return createGarmentChart(
    {
      kind,
      repeats: 4,
      trimRounds: 12,
      footLength: 24,
      heel,
      brim: "solid",
      brimYarn: "accent",
      brimRib: "2x2",
    },
    24,
    40,
    20,
    28,
  );
}
for (const kind of ["hat", "sock"] as const) {
  test(`${kind} cover survives publication and retains an editable garment`, () => {
    const document = garment(kind);
    const cover = { kind: "garment", view: kind } as const;
    const snapshot = clubSnapshot(
      document,
      readClubShare({ ...request, cover }),
    );
    assert.deepEqual(snapshot.summary.cover, cover);
    assert.equal(snapshot.summary.coverRatio, 1);
    assert.equal(JSON.parse(snapshot.editableDocument).garment.kind, kind);
    assert.deepEqual(readClubCover(document, snapshot.summary.cover), cover);
    // Existing repeat covers retain their saved settings.
    const repeat = {
      kind: "chart",
      across: 2,
      down: 3,
      style: "mirrored",
    } as const;
    assert.deepEqual(readClubCover(document, repeat), repeat);
    assert.deepEqual(
      clubSnapshot(document, readClubShare({ ...request, cover: repeat }))
        .summary.cover,
      repeat,
    );
    assert.throws(
      () => clubSnapshot(defaultDocument, readClubShare({ ...request, cover })),
      /cover view/,
    );
    assert.throws(
      () =>
        clubSnapshot(
          garment(kind === "hat" ? "sock" : "hat"),
          readClubShare({ ...request, cover }),
        ),
      /cover view/,
    );
    assert.throws(
      () =>
        clubSnapshot(
          {
            ...document,
            garment: {
              ...document.garment!,
              brim: "chart",
              trimRounds: document.height,
              footChartRows: document.height,
            },
          },
          readClubShare({ ...request, cover }),
        ),
      /invalid|valid hat or sock/,
    );
  });
}
for (const [kind, heel] of [
  ["hat", "short-row"],
  ["sock", "short-row"],
  ["sock", "flap"],
  ["sock", "forethought"],
] as const) {
  test(`${kind}/${heel} share artwork renders a nonempty garment`, async () => {
    const art = await renderClubShareArt(garment(kind, heel), {
      kind: "garment",
      view: kind,
    });
    const { data, info } = await sharp(art.png)
      .raw()
      .toBuffer({ resolveWithObject: true });
    assert.equal(info.width, art.width);
    assert.equal(info.height, art.height);
    // Both the surrounding paper and the brown main yarn must be present.
    let fabric = 0,
      paper = 0;
    for (let i = 0; i < data.length; i += info.channels) {
      if (data[i] < 150 && data[i + 1] < 150) fabric++;
      if (data[i] === 248 && data[i + 1] === 246) paper++;
    }
    assert.ok(fabric > 1000);
    assert.ok(paper > 1000);
  });
}
