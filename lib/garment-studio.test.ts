import assert from "node:assert/strict";
import test from "node:test";
import { readChartDocument } from "./chart-schema";
import {
  compactSockChart,
  createGarmentChart,
  garmentChartLayout,
  garmentFitAlternatives,
  garmentSample,
  garmentSizing,
  hatCrown,
  hatBodyRounds,
  hatInstructions,
  newSockHeels,
  plannedSockFootRows,
  resolveSockYarn,
  reviseSockChart,
  sockInstructions,
  sockChartPart,
  sockFootLengthFromRounds,
  sockFootRoundsIncludingToe,
  sockPlanTrimsArtwork,
  sockShaping,
  sockToeStitchesAfterRounds,
  sockToeSchedule,
  updateSockChartPart,
} from "./garment-studio";
import { paintYarnCells } from "./chart";
import {
  hatCrownProfile,
  sockHeelPatch,
  sockPreviewGeometry,
  fitSockPreviewRounds,
} from "./garment-photo";
import { createSockStitchLayout } from "./sock-stitch-layout";
import { shortRowHeelTurnTip } from "./sock-flat-lay";

test("replanning a sock pads or crops without scaling chart stitches", () => {
  const plan = {
    kind: "sock" as const,
    repeats: 4,
    trimRounds: 14,
    footLength: 24,
    heel: "short-row" as const,
    brim: "none" as const,
    brimYarn: "accent",
    heelYarn: "#367358",
  };
  const chart = createGarmentChart(plan, 16, 66, 32, 44);
  chart.cells[20][0] = "ink";
  chart.cells[30][5] = "accent";
  assert.equal(compactSockChart(chart), true);
  assert.equal(sockPlanTrimsArtwork(chart, 20, 70), false);
  assert.equal(sockPlanTrimsArtwork(chart, 14, 66), true);
  assert.equal(
    sockPlanTrimsArtwork(createGarmentChart(plan, 16, 66, 32, 44), 14, 66),
    false,
  );
  const draft = createGarmentChart({ ...plan, footLength: 25 }, 20, 70, 30, 42);
  const revised = reviseSockChart(chart, draft);
  assert.equal(revised.cells[22][2], "ink");
  assert.equal(revised.cells[32][7], "accent");
  assert.equal(revised.cells[20][0], "background");
  assert.equal(chart.cells[20][0], "ink");
  assert.equal(revised.gaugeStitches, 30);
  assert.equal(revised.garment?.footLength, 25);
  assert.equal(revised.garment?.heelYarn, "#367358");
  assert.equal(revised.palette, chart.palette);
  assert.equal(
    compactSockChart(createGarmentChart(plan, 32, 66, 32, 44)),
    false,
  );
  const restored = readChartDocument(JSON.parse(JSON.stringify(revised)));
  assert.deepEqual(resolveSockYarn(restored, restored.garment?.heelYarn), {
    hex: "#367358",
    number: undefined,
  });
  assert.deepEqual(resolveSockYarn(restored, "accent"), {
    hex: "#476b83",
    number: 3,
  });
});

test("the heel cup reaches forward at the ankle rather than down the sole", () => {
  assert.ok(sockHeelPatch(202, 288, false).depth > 0);
  assert.ok(sockHeelPatch(202, 322, false).depth < 0);
  assert.ok(sockHeelPatch(158, 329, false).depth > 0);
  assert.ok(sockHeelPatch(160, 260, true).depth > 0);
  assert.ok(sockHeelPatch(189, 337, true).depth < 0);
});

test("separate foot chart shares the document but preserves independent rows through edits and replanning", () => {
  const plan = {
    kind: "sock" as const,
    repeats: 8,
    trimRounds: 14,
    footLength: 24,
    heel: "short-row" as const,
    brim: "none" as const,
    brimYarn: "accent",
  };
  const footChartRows = plannedSockFootRows(64, 24, 44, "short-row");
  assert.equal(footChartRows, 83);
  const leg = createGarmentChart(plan, 8, 66, 32, 44);
  leg.cells[30][5] = "ink";
  const pair = reviseSockChart(
    leg,
    createGarmentChart({ ...plan, footChartRows }, 8, 66, 32, 44),
  );
  assert.equal(garmentChartLayout(pair)?.bodyRows, 66);
  assert.equal(sockChartPart(pair, "leg").cells[30][5], "ink");
  const edited = updateSockChartPart(pair, "foot", (section) =>
    paintYarnCells(section, [[footChartRows - 1, 0]], "accent"),
  );
  const reloaded = readChartDocument(JSON.parse(JSON.stringify(edited)));
  assert.deepEqual(sockChartPart(reloaded, "leg").cells, leg.cells);
  assert.equal(
    sockChartPart(reloaded, "foot").cells[footChartRows - 1][0],
    "accent",
  );
  assert.equal(sockPlanTrimsArtwork(reloaded, 8, 66, 0), true);
  assert.equal(sockPlanTrimsArtwork(reloaded, 8, 66, footChartRows), false);
  const resized = reviseSockChart(
    reloaded,
    createGarmentChart(
      { ...plan, footChartRows: footChartRows + 2 },
      8,
      66,
      32,
      44,
    ),
  );
  assert.deepEqual(sockChartPart(resized, "leg").cells, leg.cells);
  assert.equal(
    sockChartPart(resized, "foot").cells[footChartRows + 1][0],
    "accent",
  );
  const instructions = sockInstructions({
    ...plan,
    footChartRows,
    stitches: 64,
    rowGauge: 44,
    cuffRounds: 14,
    legRounds: 66,
    chartRows: 66,
  });
  assert.ok(
    instructions.sections.some(
      (section) =>
        section.chart === "foot" && section.text.includes("round 83"),
    ),
  );
  assert.match(
    instructions.sections.find(({ title }) => title === "Leg")?.text ?? "",
    /After the cuff and a few rounds of the leg colourwork, try pulling the sock over your heel/,
  );
});

test("toe allowance agrees across the foot chart, toe shaping, saved plan and fit preview", () => {
  const plan = {
    kind: "sock" as const,
    repeats: 8,
    trimRounds: 14,
    footLength: 24,
    heel: "short-row" as const,
    brim: "none" as const,
    brimYarn: "accent",
    toeRounds: 19,
  };
  assert.equal(sockToeSchedule(64).rounds, 23);
  assert.equal(plannedSockFootRows(64, 24, 44, "short-row", 19), 87);
  assert.equal(plannedSockFootRows(64, 24, 44, "forethought", 19), 64);
  const schedule = sockToeSchedule(64, 19);
  assert.equal(schedule.decreases.length, 12);
  assert.equal(schedule.decreases.at(-1), 19);
  assert.equal(sockToeStitchesAfterRounds(64, 19, 19), 16);
  assert.equal(sockToeSchedule(64, 11).valid, false);
  const doc = createGarmentChart({ ...plan, footChartRows: 87 }, 8, 96, 32, 44);
  const restored = readChartDocument(JSON.parse(JSON.stringify(doc)));
  assert.equal(restored.garment?.toeRounds, 19);
  const geometry = fitSockPreviewRounds(garmentChartLayout(restored)!, 87);
  assert.equal(geometry.toeRound - geometry.stitchLayout.firstFoot, 87);
  assert.ok(
    Math.abs(geometry.joinedInstep.toeStartRound - geometry.toeRound) < 0.001,
  );
  const { sock, joinedInstep } = geometry;
  const cos = 1 / Math.hypot(1, 1.15);
  const sin = 1.15 * cos;
  const at = (distance: number) =>
    sock.project(210 + distance * cos, 284 + distance * sin);
  const [toeX, toeY] = at(176);
  const [tipX, tipY] = at(249);
  assert.ok(
    Math.abs(joinedInstep.frame(tipX, tipY).round - geometry.toeRound - 19) <
      0.001,
  );
  const fromToe = (rounds: number) =>
    joinedInstep.frame(
      toeX - rounds * joinedInstep.rowPitch * cos,
      toeY - rounds * joinedInstep.rowPitch * sin,
    ).round;
  const gaps = [10, 18, 24, 30].map(
    (round) => fromToe(round) - fromToe(round + 1),
  );
  assert.ok(gaps.every((gap) => gap > 0 && gap < 1.2));
  assert.ok(Math.max(...gaps) - Math.min(...gaps) < 0.01);
  const instructions = sockInstructions({
    ...plan,
    footChartRows: 87,
    stitches: 64,
    rowGauge: 44,
    cuffRounds: 14,
    legRounds: 96,
    chartRows: 96,
  });
  assert.ok(
    instructions.sections.some(
      ({ title, text }) => title === "Toe" && text.includes("19 rounds"),
    ),
  );
  assert.ok(
    instructions.sections.some(
      ({ title, text }) => title === "Foot" && text.includes("round 87"),
    ),
  );
});

test("sock preview holds the heel-to-tip measurement independently of stored rounds", () => {
  const cos = 1 / Math.hypot(1, 1.15);
  const sin = 1.15 * cos;
  for (const [stitches, gauge, rowGauge, leg, length] of [
    [56, 32, 44, 66, 24],
    [64, 32, 44, 16, 24],
    [48, 24, 34, 51, 28],
  ]) {
    const plan = {
      kind: "sock" as const,
      repeats: 4,
      trimRounds: 12,
      footLength: length,
      heel: "short-row" as const,
      brim: "none" as const,
      brimYarn: "accent",
    };
    const chart = createGarmentChart(plan, stitches / 4, leg, gauge, rowGauge);
    const layout = garmentChartLayout(chart)!;
    const suggested = fitSockPreviewRounds(layout, 0);
    const older = fitSockPreviewRounds(layout, suggested.footRounds + 15);
    const customToe = fitSockPreviewRounds(
      { ...layout, settings: { ...plan, toeRounds: suggested.toe.rounds + 4 } },
      0,
    );
    for (const fitted of [suggested, older, customToe]) {
      const [hx, hy] = fitted.sock.project(
        shortRowHeelTurnTip.x,
        shortRowHeelTurnTip.y,
      );
      const [tx, ty] = fitted.sock.project(210 + 249 * cos, 284 + 249 * sin);
      const span = (tx - hx) * cos + (ty - hy) * sin;
      const measured = span / fitted.unitsPerCm;
      assert.ok(Math.abs(measured - length) < 1e-8);
      if (stitches === 56) {
        // The reference-style flat lay should not read as a long, thin tube.
        assert.ok(span / fitted.sock.footWidth < 2.5);
        assert.ok(fitted.sock.footWidth / fitted.sock.legWidth > 0.98);
      }
      assert.ok(
        Math.abs(fitted.joinedInstep.toeStartRound - fitted.toeRound) < 1e-8,
      );
    }
    assert.equal(suggested.sock.path, older.sock.path);
    assert.ok(customToe.sock.footScale < suggested.sock.footScale);
  }
});

test("entered foot rounds include the toe but not separately worked heels", () => {
  for (const heel of ["short-row", "forethought", "flap"] as const) {
    const length = sockFootLengthFromRounds(64, 100, 44, heel);
    assert.equal(sockFootRoundsIncludingToe(64, length, 44, heel), 100);
    assert.equal(plannedSockFootRows(64, length, 44, heel, 21), 79);
    assert.equal(plannedSockFootRows(64, length, 44, heel, 23), 77);
  }
  assert.equal(sockFootLengthFromRounds(64, 100, 40, "short-row"), 25);
  assert.ok(sockFootLengthFromRounds(64, 100, 40, "forethought") > 25);
});

test("numbered rows and columns follow the same instep stitches through pickups and decreases", () => {
  for (const stitches of [48, 64, 80, 100]) {
    const layout = createSockStitchLayout(stitches, 12, 50, "flap");
    const { half, gussetStart } = sockShaping(stitches);
    let extra = gussetStart - stitches;
    for (let r = 0; r <= layout.gussetRounds; r++) {
      assert.equal(layout.extraGussetStitches(r), extra);
      for (let lane = 0; lane < half; lane++) {
        assert.deepEqual(layout.address(62 + r, lane), {
          region: "foot",
          row: r,
          column: half + lane,
        });
      }
      assert.equal(
        layout.address(62 + r, -1).region,
        r < layout.gussetRounds ? "gusset" : "foot",
      );
      if (r % 2 === 0) extra = Math.max(0, extra - 2);
    }
    assert.equal(layout.address(61, 3).column, layout.address(62, 3).column);
    assert.equal(layout.address(112, 3).row, 0);
  }
});

test("short rows narrow and widen around the same held instep columns", () => {
  const layout = createSockStitchLayout(64, 12, 50, "short-row");
  assert.equal(layout.shortRowPairs, 10);
  assert.deepEqual(layout.shortRowBounds(0), { first: 0, end: 32 });
  assert.deepEqual(layout.shortRowBounds(10), { first: 10, end: 22 });
  assert.deepEqual(layout.shortRowBounds(11), { first: 9, end: 23 });
  assert.deepEqual(layout.shortRowBounds(20), { first: 0, end: 32 });
  assert.equal(layout.extraGussetStitches(0), 0);
});

test("the toe preview loses four stitches on each odd round and ends at the graft count", () => {
  for (const stitches of [48, 64, 80]) {
    const { toeEnd, wedgeRounds } = sockShaping(stitches);
    assert.equal(sockToeStitchesAfterRounds(stitches, 0), stitches);
    for (let round = 1; round <= wedgeRounds; round++) {
      assert.equal(
        sockToeStitchesAfterRounds(stitches, round - 1) -
          sockToeStitchesAfterRounds(stitches, round),
        round % 2 ? 4 : 0,
      );
    }
    assert.equal(sockToeStitchesAfterRounds(stitches, wedgeRounds), toeEnd);
  }
});

test("the afterthought uses the short-row silhouette, while a flap has its own", () => {
  const flap = sockPreviewGeometry(18, 24, 20, "flap");
  const short = sockPreviewGeometry(18, 24, 20, "short-row");
  const afterthought = sockPreviewGeometry(18, 24, 20, "forethought");
  assert.notEqual(short.path, flap.path);
  assert.equal(afterthought.path, short.path);
  assert.equal(afterthought.footWidth, short.footWidth);
  assert.equal(flap.footWidth, 123);
  assert.equal(flap.legWidth, short.legWidth);
});

test("the short-row heel meets the sole without a tangent kink at different foot lengths", () => {
  const cos = 1 / Math.hypot(1, 1.15);
  const sin = 1.15 * cos;
  for (const footScale of [0.6, 1.2, 2]) {
    const g = sockPreviewGeometry(18, 24, 20, "short-row", {
      footScale,
      toeScale: 0.9,
    });
    const halfWidth = g.footWidth / 2;
    const [joinX, joinY] = g.project(
      210 + 79 * cos - halfWidth * sin,
      284 + 79 * sin + halfWidth * cos,
    );
    const curves = Array.from(g.path.matchAll(/C([^A-Z]+)/g), ([, points]) =>
      points.trim().split(/\s+/).map(Number),
    );
    const i = curves.findIndex(
      ([, , , , x, y]) => Math.hypot(x - joinX, y - joinY) < 1e-8,
    );
    assert.ok(i >= 0);
    for (const index of [i, i + 1]) {
      const [, , x0, y0, x, y] = curves[index];
      const [x1, y1] = curves[index + 1];
      const a = [x - x0, y - y0];
      const b = [x1 - x, y1 - y];
      assert.ok(Math.abs(a[0] * b[1] - a[1] * b[0]) < 1e-8);
      assert.ok(a[0] * b[0] + a[1] * b[1] > 0);
    }
  }
});

test("new sock designs offer short-row and afterthought heels only", () => {
  assert.deepEqual(newSockHeels, ["short-row", "forethought"]);
});

test("sock cuff, heel and toe yarns survive export and are named independently", () => {
  const plan = {
    kind: "sock" as const,
    repeats: 8,
    trimRounds: 14,
    footLength: 24,
    heel: "flap" as const,
    brim: "none" as const,
    brimYarn: "main",
    cuffYarn: "accent",
    heelYarn: "ink",
    toeYarn: "accent",
  };
  const chart = garmentSample(createGarmentChart(plan, 8, 50, 32, 44));
  assert.deepEqual(
    readChartDocument(JSON.parse(JSON.stringify(chart))).garment,
    plan,
  );
  for (const heel of ["flap", "short-row", "forethought"] as const) {
    const copy = readChartDocument({ ...chart, garment: { ...plan, heel } });
    assert.equal(copy.garment?.heel, heel);
    const { sections, error } = sockInstructions({
      stitches: 64,
      repeats: plan.repeats,
      rowGauge: 44,
      cuffRounds: plan.trimRounds,
      legRounds: 50,
      footLength: plan.footLength,
      chartRows: 50,
      heel,
      cuffColour: "yarn 3",
      heelColour: "yarn 2",
      toeColour: "yarn 3",
    });
    assert.equal(error, undefined);
    assert.match(
      sections.find(({ title }) => title === "Toe")!.text,
      /Switch to yarn 3.*23 rounds.*12 decrease rounds.*16 stitches/,
    );
    assert.match(
      sections[0].text,
      /loosely in yarn 3.*Switch to the main colour for the leg/,
    );
    const heelSection = sections.find(
      ({ title }) =>
        title ===
        (heel === "flap"
          ? "Heel flap, turn and gusset"
          : heel === "short-row"
            ? "Short-row heel"
            : "Finish the heel"),
    );
    assert.match(heelSection!.text, /yarn 2/);
    if (heel === "flap") {
      assert.match(heelSection!.text, /Switch back to the main colour/);
    } else if (heel === "forethought") {
      assert.match(
        sections.find(({ title }) => title === "Place the heel")!.text,
        /does not count as a round.*Foot Round 1 across all 64 stitches/,
      );
    } else {
      assert.match(heelSection!.text, /encounter them on Foot Round 1/);
      assert.match(
        heelSection!.text,
        /10 wrapped stitches at each side and 12 unwrapped stitches/,
      );
      assert.match(
        sections.find(({ title }) => title === "Foot")!.text,
        /from the back of the heel/,
      );
      assert.ok(!sections.some(({ title }) => title === "Finish the heel"));
    }
  }
});

test("an editable garment chart keeps its plan and independent brim through serialization", () => {
  const plan = {
    kind: "hat" as const,
    repeats: 1,
    trimRounds: 15,
    footLength: 24,
    heel: "flap" as const,
    brim: "chart" as const,
    brimYarn: "accent",
  };
  const blank = createGarmentChart(plan, 112, 42, 22, 30);
  const loaded = readChartDocument(
    JSON.parse(JSON.stringify(garmentSample(blank))),
  );
  const layout = garmentChartLayout(loaded);
  assert.deepEqual(loaded.garment, plan);
  assert.equal(layout?.stitches, 112);
  assert.equal(layout?.brimRows, 15);
  assert.equal(layout?.bodyRows, 42);
  assert.ok(
    loaded.cells.slice(-15).every((row) => row.every((id) => id === "accent")),
  );
  assert.ok(
    loaded.cells
      .slice(0, 42)
      .some(
        (row) =>
          row.slice(0, 56).includes("ink") && !row.slice(56).includes("ink"),
      ),
  );
  assert.equal(garmentChartLayout({ ...loaded, width: 111 })?.valid, false);
});

test("cast-on suggestions close the repeat and both sock halves", () => {
  const sock = garmentSizing(22, 10, 32, 8);
  assert.equal(sock.stitches, 64);
  assert.equal(sock.repeatWidth, 8);
  assert.equal(sock.finished, 20);
  assert.equal(garmentSizing(56, 8, 22, 1).repeatWidth, 112);
  assert.equal(garmentSizing(56, 8, 22, 7, 112).valid, true);
  assert.equal(garmentSizing(56, 8, 22, 7, 110).valid, false);
});

test("fit alternatives can keep either the stitch count or the repeats", () => {
  const fit = garmentFitAlternatives(56, 5);
  assert.deepEqual(fit, { stitches: 60, repeats: 4 });
  assert.equal(garmentSizing(22, 10, 32, 5, 55).valid, false);
  assert.equal(garmentSizing(22, 10, 32, 5, fit.stitches).valid, true);
  assert.equal(garmentSizing(22, 10, 32, fit.repeats!, 56).valid, true);
  assert.equal(garmentFitAlternatives(251, 7).stitches, 252);
  assert.equal(garmentFitAlternatives(250, 24).stitches, 240);
  assert.deepEqual(garmentFitAlternatives(Number.NaN, 5), {});
});

test("sock heel and toe counts balance for all supported cast-ons", () => {
  for (let stitches = 24; stitches <= 256; stitches += 4) {
    const s = sockShaping(stitches);
    assert.equal(s.heelMiddle + 2 * s.heelSides, s.half);
    assert.equal(s.half + s.heelMiddle + 2 * s.pickup, s.gussetStart);
    assert.equal(s.gussetStart - 2 * s.gussetDecreaseRounds, stitches);
    assert.equal(stitches - 4 * s.decreaseRounds, s.toeEnd);
    assert.ok(s.toeEnd >= 8 && s.toeEnd % 4 === 0);
  }
});

test("hat crown decreases finish with one live stitch in each wedge", () => {
  for (let stitches = 24; stitches <= 256; stitches += 4) {
    const c = hatCrown(stitches);
    assert.equal(stitches - (c.slow + c.fast) * c.wedges, c.wedges);
    assert.equal(c.width * c.wedges, stitches);
  }
});

test("each crown schedule accounts for every stitch and every round", () => {
  for (const style of ["spiral", "paired", "centred"] as const) {
    for (let stitches = 24; stitches <= 256; stitches += 4) {
      const c = hatCrown(stitches, style);
      assert.equal(c.counts[0], stitches);
      assert.equal(c.counts.at(-1), c.remaining);
      assert.equal(c.counts.length, c.rounds + 1);
      assert.equal(
        c.rounds,
        2 * c.slow - 1 + c.fast + Number(style === "paired"),
      );
      for (let i = 1; i < c.counts.length; i++) {
        assert.ok(c.counts[i] > 0);
        assert.ok(
          [0, c.wedges * (style === "spiral" ? 1 : 2)].includes(
            c.counts[i - 1] - c.counts[i],
          ),
        );
      }
    }
    const body = hatBodyRounds(21, 30, 112, 15, style);
    assert.equal(body + 15 + hatCrown(112, style).rounds, 63);
  }
});

test("a chosen spiral pace drives preview counts, body height, and instructions", () => {
  for (const stitches of [48, 80, 96, 120]) {
    for (const gap of [0, 1, 2, 3]) {
      const plan = hatCrown(stitches, "spiral", gap);
      assert.equal(plan.rounds, plan.decreases + (plan.decreases - 1) * gap);
      assert.equal(plan.counts.at(-1), plan.wedges);
      for (let i = 0; i < plan.rounds; i++)
        assert.equal(
          plan.counts[i] - plan.counts[i + 1],
          i % (gap + 1) === 0 ? plan.wedges : 0,
        );
      assert.equal(
        hatBodyRounds(22, 40, stitches, 12, "spiral", gap) + 12 + plan.rounds,
        88,
      );
      const { sections } = hatInstructions({
        stitches,
        repeats: 1,
        bodyRounds: 45,
        brimRounds: 12,
        chartRows: 45,
        brim: "solid",
        crownStyle: "spiral",
        spiralPlainRounds: gap,
      });
      assert.ok(
        sections
          .find((s) => s.title === "Crown")
          ?.text.includes(`Work the ${plan.rounds} crown rounds`),
      );
    }
  }
  const chart = createGarmentChart(
    {
      kind: "hat",
      repeats: 1,
      trimRounds: 12,
      footLength: 24,
      heel: "short-row",
      brim: "solid",
      brimYarn: "background",
      crownStyle: "spiral",
      spiralPlainRounds: 2,
    },
    80,
    45,
    16,
    24,
  );
  const reloaded = readChartDocument(JSON.parse(JSON.stringify(chart)));
  assert.equal(reloaded.garment?.spiralPlainRounds, 2);
});

test("a chart keeps custom crown placement and uses it in the written pattern", () => {
  const stitches = 96;
  const crownDecreaseRounds = hatCrown(stitches, "centred").decreaseRounds.map(
    (round) => round + 1,
  );
  const crown = {
    crownStyle: "centred" as const,
    crownDecreaseRounds,
    crownStartOffset: 3,
  };
  const doc = createGarmentChart(
    {
      ...crown,
      kind: "hat",
      repeats: 6,
      trimRounds: 10,
      footLength: 24,
      heel: "short-row",
      brim: "solid",
      brimYarn: "accent",
    },
    16,
    34,
    20,
    28,
  );
  const loaded = readChartDocument(JSON.parse(JSON.stringify(doc)));
  assert.deepEqual(loaded.garment?.crownDecreaseRounds, crownDecreaseRounds);
  assert.equal(loaded.garment?.crownStartOffset, 3);
  const pattern = hatInstructions({
    ...crown,
    stitches,
    repeats: 6,
    bodyRounds: 34,
    brimRounds: 10,
    chartRows: 34,
    brim: "solid",
  });
  const text = pattern.sections.find(
    (section) => section.title === "Crown",
  )!.text;
  assert.ok(text.includes("knit 3 stitches"));
  assert.ok(text.includes("Before Crown Round 1"));
  assert.throws(() =>
    readChartDocument({
      ...doc,
      garment: { ...doc.garment, crownDecreaseRounds: [1] },
    }),
  );
});

test("sock preview changes leg and foot proportions independently", () => {
  const ankle = sockPreviewGeometry(4, 24, 20);
  const knee = sockPreviewGeometry(35, 24, 20);
  const longFoot = sockPreviewGeometry(4, 31, 20);
  const toe = [411, 410] as const;
  const cuff = [143, 45] as const;
  const heel = [125, 250] as const;
  const legDepth = (g: typeof ankle) =>
    g.project(...heel)[1] - g.project(...cuff)[1];
  const footReach = (g: typeof ankle) =>
    g.project(...toe)[0] - g.project(...heel)[0];
  assert.ok(legDepth(knee) > 4 * legDepth(ankle));
  assert.equal(footReach(knee), footReach(ankle));
  assert.equal(legDepth(longFoot), legDepth(ankle));
  assert.ok(footReach(longFoot) > footReach(ankle));
  for (const g of [ankle, knee, longFoot])
    for (const p of [toe, cuff, heel]) {
      const result = g.unproject(...g.project(p[0], p[1]));
      assert.ok(
        Math.abs(result[0] - p[0]) < 1e-9 && Math.abs(result[1] - p[1]) < 1e-9,
      );
    }
});

test("the unshaped foot stays close to leg width even when foot length changes", () => {
  const slope = 1.15;
  const cos = 1 / Math.hypot(1, slope);
  const sin = slope * cos;
  const cross = (p: [number, number]) => p[1] * cos - p[0] * sin;
  const geometry = (length: number) => sockPreviewGeometry(18, length, 20);
  const width = (length: number) => {
    const g = geometry(length);
    const x = 210 + 160 * cos;
    const y = 284 + 160 * sin;
    const half = g.footWidth / 2;
    return (
      cross(g.project(x - sin * half, y + cos * half)) -
      cross(g.project(x + sin * half, y - cos * half))
    );
  };
  const legWidth = geometry(24).legWidth;
  assert.ok(width(24) > legWidth * 0.9 && width(24) < legWidth);
  assert.ok(Math.abs(width(16) - width(33)) < 1e-9);
});

test("the beanie dome stays round without hiding crown shaping", () => {
  assert.equal(hatCrownProfile(0, 1), 1);
  assert.equal(hatCrownProfile(1, 0.1), 0);
  assert.ok(hatCrownProfile(0.8, 0.18) > 0.64);
  assert.ok(hatCrownProfile(0.8, 0.4) > hatCrownProfile(0.8, 0.18));
});

test("pattern sections follow the selected heel or brim and reject oversized charts", () => {
  const sock = {
    stitches: 64,
    repeats: 8,
    rowGauge: 44,
    cuffRounds: 14,
    legRounds: 50,
    footLength: 24,
    chartRows: 10,
  };
  assert.ok(
    sockInstructions({ ...sock, heel: "flap" }).sections.some((x) =>
      x.title.includes("gusset"),
    ),
  );
  assert.ok(
    sockInstructions({ ...sock, heel: "forethought" }).sections.some(
      (x) => x.title === "Finish the heel",
    ),
  );
  assert.match(
    sockInstructions({
      ...sock,
      heel: "flap",
      footColourwork: true,
    }).sections.find((x) => x.title === "Foot")!.text,
    /Continue the chart from the next instep round/,
  );
  assert.ok(
    sockInstructions({
      ...sock,
      heel: "forethought",
      footLength: 10,
      rowGauge: 20,
    }).error,
  );
  const hat = {
    stitches: 112,
    repeats: 1,
    bodyRounds: 42,
    brimRounds: 15,
    chartRows: 10,
  };
  assert.equal(
    hatInstructions({ ...hat, brim: "none" }).sections.filter(
      (x) => x.chart === "brim",
    ).length,
    0,
  );
  assert.equal(
    hatInstructions({ ...hat, brim: "chart" }).sections.filter(
      (x) => x.chart === "brim",
    ).length,
    1,
  );
  assert.ok(hatInstructions({ ...hat, bodyRounds: 9, brim: "solid" }).error);
  assert.match(
    hatInstructions({ ...hat, brim: "solid" }).sections[0].text,
    /k1, p1 rib/,
  );
  assert.match(
    hatInstructions({ ...hat, brim: "solid", brimRib: "2x2" }).sections[0].text,
    /Work 15 rounds in k2, p2 rib.*wear the brim down or turn it up/,
  );
  assert.match(
    hatInstructions({ ...hat, brim: "solid", brimRib: "stockinette" })
      .sections[0].text,
    /stockinette/,
  );
  assert.match(
    sockInstructions({ ...sock, heel: "flap", cuffRib: "1x1" }).sections[0]
      .text,
    /k1, p1 rib/,
  );
});
