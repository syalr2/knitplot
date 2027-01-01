import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import {
  cloneDocument,
  createCells,
  defaultDocument,
  createStitchActions,
  recolourStitchType,
} from "../lib/chart";
import {
  MAX_CHART_TABS,
  newChartTab,
  STORAGE_KEY,
  workspaceSave,
} from "../lib/workspace";
import { yokeDocument } from "../lib/yoke-document";
import { makeYokeFixture } from "../lib/yoke-test-fixtures";
import { createGarmentChart } from "../lib/garment-studio";

test("retired service routes are absent in the public build", async ({
  request,
}) => {
  for (const path of [
    "/api/generate-chart",
    "/api/edit-chart",
    "/api/account/openai-key",
  ]) {
    expect((await request.post(path, { data: {} })).status()).toBe(404);
  }
});

test.beforeEach(async ({ page }) => {
  // Each test runs in an isolated browser context, with no user's stored charts.
  await page.addInitScript(() =>
    localStorage.setItem("knitplot-tutorial-v1", "seen"),
  );
});

test("single row and column edits shift a regular chart and can be undone", async ({
  page,
}) => {
  await page.goto("/");
  const open = page.getByRole("button", {
    name: "Edit rows & columns",
    exact: true,
  });
  const chart = (width: number, height: number) =>
    page.getByRole("img", {
      name: `${width} stitch by ${height} row colorwork chart`,
    });
  await expect(chart(18, 14)).toBeVisible();
  await open.click();
  const dialog = page.getByRole("dialog", { name: "Edit rows & columns" });
  await dialog.getByRole("button", { name: "Remove column" }).click();
  await expect(chart(17, 14)).toBeVisible();
  await open.click();
  await dialog.getByLabel("Edit a").selectOption("row");
  await dialog.getByLabel("Row number").fill("14");
  await dialog.getByRole("button", { name: "Add above" }).click();
  await expect(chart(17, 15)).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(chart(18, 14)).toBeVisible();
});

test("opening a KnitPlot file leaves the working chart untouched and never replaces a tab when full", async ({
  page,
}) => {
  const original = cloneDocument(defaultDocument);
  original.name = "Existing motif";
  original.cells[0][0] = original.palette[1].id;
  const working = newChartTab(original, "working-motif");
  working.preview.repeatX = 3;
  const tabs = [
    working,
    ...Array.from({ length: MAX_CHART_TABS - 2 }, (_, index) =>
      newChartTab(defaultDocument, `other-${index}`),
    ),
  ];
  await page.addInitScript(
    ({ key, value }) => localStorage.setItem(key, JSON.stringify(value)),
    { key: STORAGE_KEY, value: workspaceSave(tabs, working.id) },
  );
  await page.goto("/");
  const originalTab = page.getByRole("tab", {
    name: original.name,
    exact: true,
  });
  await expect(originalTab).toHaveAttribute("aria-selected", "true");

  const openFile = async () => {
    await page.getByRole("button", { name: "File", exact: true }).click();
    await page.getByRole("menuitem", { name: "Open KnitPlot file" }).click();
  };
  const fileChooser = page.waitForEvent("filechooser");
  await openFile();
  await (
    await fileChooser
  ).setFiles({
    name: "another-chart.knitplot",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        format: "colorwork-chart",
        version: 2,
        document: { ...defaultDocument, name: "Imported motif" },
      }),
    ),
  });
  const imported = page.getByRole("tab", {
    name: "Imported motif",
    exact: true,
  });
  await expect(imported).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab")).toHaveCount(MAX_CHART_TABS);
  await expect(originalTab).toBeAttached();

  await openFile();
  await expect(
    page.getByText("Close a chart tab before opening another project."),
  ).toBeVisible();
  await expect(imported).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab")).toHaveCount(MAX_CHART_TABS);

  await expect
    .poll(() =>
      page.evaluate(
        ({ key, id }) => {
          const saved = JSON.parse(localStorage.getItem(key)!);
          const tab = saved.tabs.find(
            (entry: { id: string }) => entry.id === id,
          );
          return [
            tab.document.name,
            tab.document.cells[0][0],
            tab.preview.repeatX,
          ];
        },
        { key: STORAGE_KEY, id: working.id },
      ),
    )
    .toEqual([original.name, original.palette[1].id, 3]);
});

test("tall flat charts fit the editor and place the preview beside it only when there is room", async ({
  page,
}) => {
  const tall = newChartTab(
    {
      ...defaultDocument,
      name: "Tall flat chart",
      width: 52,
      height: 140,
      cells: createCells(52, 140, defaultDocument.palette[0].id),
    },
    "tall-flat",
  );
  const standard = newChartTab(defaultDocument, "standard-flat");
  await page.addInitScript(
    ({ key, value }) => localStorage.setItem(key, JSON.stringify(value)),
    { key: STORAGE_KEY, value: workspaceSave([tall, standard], tall.id) },
  );
  await page.setViewportSize({ width: 1344, height: 800 });
  await page.goto("/");

  const stack = page.locator(".chart-stack");
  const chart = stack.locator(".chart-frame-compact .chart-svg");
  const editor = stack.locator(".editor");
  const preview = stack.locator(".preview");
  await expect(stack).toHaveCSS("display", "grid");
  await expect(chart).toBeVisible();
  expect((await chart.boundingBox())!.height).toBeLessThan(560);
  expect((await preview.boundingBox())!.x).toBeGreaterThanOrEqual(
    (await editor.boundingBox())!.x + (await editor.boundingBox())!.width,
  );
  const fittedHeight = (await chart.boundingBox())!.height;
  const zoom = page.getByRole("group", { name: "Chart zoom", exact: true });
  await zoom.getByRole("button", { name: "Zoom in", exact: true }).click();
  await expect
    .poll(async () => (await chart.boundingBox())!.height)
    .toBeGreaterThan(fittedHeight);
  await zoom.getByRole("button", { name: /Reset chart zoom/ }).click();

  await page.setViewportSize({ width: 740, height: 800 });
  await expect(stack).toHaveCSS("display", "flex");
  expect((await preview.boundingBox())!.y).toBeGreaterThan(
    (await editor.boundingBox())!.y,
  );
  expect((await chart.boundingBox())!.height).toBeLessThan(560);

  await page.setViewportSize({ width: 1344, height: 800 });
  await page
    .getByRole("tab", { name: defaultDocument.name, exact: true })
    .click();
  await expect(stack).toHaveCSS("display", "flex");
  await expect(chart).toHaveCount(0);
});

test("a new circular yoke saves adaptive short-row turns without a manual edit", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "+ New chart" }).click();
  await page
    .getByRole("button", { name: "Circular yoke", exact: true })
    .click();
  const plan = page.getByRole("dialog", { name: "Create circular yoke" });
  await plan.getByLabel("Extra back-neck height", { exact: false }).fill("3.5");
  await plan
    .getByRole("button", { name: "Calculate targets", exact: true })
    .click();
  await plan.getByRole("button", { name: "Preview yoke", exact: true }).click();
  await plan
    .locator("summary")
    .filter({ hasText: /^Neckline short rows$/ })
    .click();
  for (const [i, distance] of [22, 25, 28, 31, 34].entries())
    await expect(
      plan.getByLabel(`Pair ${i + 1}: stitches each side`),
    ).toHaveValue(String(distance));
  await plan.getByRole("button", { name: "Create yoke", exact: true }).click();
  await expect(plan).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate((key) => {
        const workspace = JSON.parse(localStorage.getItem(key)!);
        return workspace.tabs.find(
          (tab: { id: string }) => tab.id === workspace.activeTabId,
        )?.document.yoke?.shortRows?.distances;
      }, STORAGE_KEY),
    )
    .toEqual([22, 25, 28, 31, 34]);
});

test("the production menu opens Sock Studio and Hat Studio", async ({
  page,
}) => {
  await page.goto("/garment-studio/hats");
  const hat = page.getByRole("dialog", { name: "Plan your hat" });
  await expect(hat).toBeVisible();
  await hat.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "+ New chart" }).click();
  await expect(page.getByRole("button", { name: "Hat studio" })).toBeVisible();
  await page.getByRole("button", { name: "Sock studio" }).click();
  const plan = page.getByRole("dialog", { name: "Plan your socks" });
  await expect(plan).toBeVisible();
  await plan.getByRole("button", { name: "Open chart" }).click();
  await expect(
    page.getByRole("button", { name: "Edit sock plan" }),
  ).toBeVisible();
  await expect(page.getByLabel("Heel yarn")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Refresh preview" }),
  ).toBeVisible();
});

test("sock stitch-count mode takes foot rounds including the toe, not centimetres", async ({
  page,
}) => {
  await page.goto("/?studio=sock");
  const plan = page.getByRole("dialog", { name: "Plan your socks" });
  const length = plan.getByLabel("Finished foot length (cm, including toe)");
  const counts = plan.getByRole("switch", { name: "Enter stitch counts" });
  const foot = plan.getByLabel("Foot rounds (including toe)");
  await expect(length).toHaveValue("24");
  await counts.check();
  await expect(length).toHaveCount(0);
  await expect(foot).toHaveValue("106");
  await plan.getByLabel("Cast-on stitches").fill("64");
  await foot.fill("100");
  await plan.getByLabel("Rounds per 10 cm").fill("40");
  await expect(foot).toHaveValue("100");
  await expect(plan.getByText(/25.0 cm heel to tip/)).toBeVisible();
  await counts.uncheck();
  await expect(length).toHaveValue("25");
  await counts.check();
  await expect(foot).toHaveValue("100");
  await plan.getByLabel("Use suggested toe rounds").uncheck();
  await plan.getByLabel("Toe rounds", { exact: true }).fill("21");
  await expect(
    plan.getByText(/79 rounds before the toe \+ 21 toe rounds/),
  ).toBeVisible();
  await plan.getByLabel("Foot colourwork").selectOption("separate");
  await plan.getByRole("button", { name: "Open chart" }).click();
  await expect(plan).toHaveCount(0);
  await expect(
    page.getByText("Foot chart", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit sock plan" }).click();
  const edit = page.getByRole("dialog", { name: "Edit sock plan" });
  await expect(edit.getByLabel("Foot rounds (including toe)")).toHaveValue(
    "100",
  );
  await expect(
    edit.getByText(/79 rounds before the toe \+ 21 toe rounds/),
  ).toBeVisible();
});

test("colour picks and gauge or plan changes can be undone and redone across chart types", async ({
  page,
}) => {
  const garmentSettings = {
    repeats: 8,
    trimRounds: 14,
    footLength: 24,
    heel: "short-row",
    brimYarn: "accent",
  } as const;
  const tabs = [
    newChartTab({ ...defaultDocument, name: "Undo chart" }, "undo-regular"),
    newChartTab(yokeDocument(makeYokeFixture(), "Undo yoke"), "undo-yoke"),
    newChartTab(
      createGarmentChart(
        { ...garmentSettings, kind: "sock", brim: "none", footChartRows: 36 },
        8,
        58,
        32,
        44,
      ),
      "undo-sock",
    ),
    newChartTab(
      createGarmentChart(
        { ...garmentSettings, kind: "hat", brim: "solid" },
        14,
        25,
        22,
        30,
      ),
      "undo-hat",
    ),
  ];
  await page.addInitScript(
    ({ key, value }) => localStorage.setItem(key, JSON.stringify(value)),
    { key: STORAGE_KEY, value: workspaceSave(tabs, tabs[0].id) },
  );
  await page.goto("/");
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  const redo = page.getByRole("button", { name: "Redo", exact: true });
  for (const { document } of tabs) {
    await page.getByRole("tab", { name: document.name, exact: true }).click();
    const picker = page.getByLabel("Change colour 1", { exact: true });
    const original = await picker.inputValue();
    await picker.evaluate((element) => {
      const input = element as HTMLInputElement;
      for (const hex of ["#112233", "#334455"]) {
        input.value = hex;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    await expect(undo).toBeDisabled();
    await picker.fill("#a1b2c3");
    await expect(undo).toBeEnabled();
    await picker.focus();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(picker).toHaveValue(original);
    await expect(undo).toBeDisabled();
    await redo.click();
    await expect(picker).toHaveValue("#a1b2c3");

    if (document.garment?.kind === "sock") {
      const editPlan = page.getByRole("button", { name: "Edit sock plan" });
      const size = page.getByText("32 stitches × 44 rounds per 10 cm");
      const plan = page.getByRole("dialog", { name: "Edit sock plan" });
      await editPlan.click();
      await plan.getByLabel("Stitches per 10 cm").fill("30");
      await plan.getByLabel("Leg rounds below cuff").fill("64");
      await plan.getByRole("button", { name: "Apply sock plan" }).click();
      await expect(size).toHaveCount(0);
      await undo.click();
      await expect(size).toBeVisible();
      await redo.click();
      await editPlan.click();
      await expect(plan.getByLabel("Leg rounds below cuff")).toHaveValue("64");
      await expect(plan.getByLabel("Stitches per 10 cm")).toHaveValue("30");
      await plan.getByRole("button", { name: "Cancel" }).click();

      await page.getByLabel("Change colour 2", { exact: true }).fill("#bc98aa");
      const heel = page.getByRole("combobox", { name: "Heel yarn" });
      const originalHeel = await heel.inputValue();
      await heel.selectOption({ label: "Custom colour…" });
      const custom = page.getByRole("dialog", { name: "Custom heel colour" });
      await custom.getByLabel("Hex code").fill("#5577aa");
      await custom.getByRole("button", { name: "Apply colour" }).click();
      await expect(heel.locator("option:checked")).toHaveText("#5577AA");
      await undo.click();
      await expect(heel).toHaveValue(originalHeel);
      await redo.click();
      await expect(heel.locator("option:checked")).toHaveText("#5577AA");
    } else if (document.garment?.kind === "hat") {
      const editPlan = page.getByRole("button", { name: "Edit hat plan" });
      const plan = page.getByRole("dialog", { name: "Edit hat plan" });
      const gauge = plan.getByLabel("Stitches per 10 cm");
      await editPlan.click();
      await expect(gauge).toHaveValue("22");
      await gauge.fill("24");
      await plan.getByRole("button", { name: "Apply hat plan" }).click();
      await expect(plan).toHaveCount(0);
      await undo.click();
      await editPlan.click();
      await expect(gauge).toHaveValue("22");
      await plan.getByRole("button", { name: "Cancel", exact: true }).click();
      await redo.click();
      await editPlan.click();
      await expect(gauge).toHaveValue("24");
      await plan.getByRole("button", { name: "Cancel", exact: true }).click();
    } else {
      const gauge = page.locator(".gauge-settings");
      const stitches = gauge.getByRole("spinbutton", {
        name: document.yoke ? "Gauge stitches" : "Stitches",
        exact: true,
      });
      const before = await stitches.inputValue();
      const after = String(Number(before) + 2);
      await stitches.fill(after);
      if (document.yoke)
        await gauge.getByRole("button", { name: "Update gauge" }).click();
      else await stitches.press("Enter");
      await undo.click();
      await expect(stitches).toHaveValue(before);
      await redo.click();
      await expect(stitches).toHaveValue(after);
      const units = gauge.getByRole("combobox");
      await units.selectOption("in");
      await undo.click();
      await expect(units).toHaveValue("cm");
      await redo.click();
      await expect(units).toHaveValue("in");
    }
  }
});

test("sock and yoke float warnings use separate saved limits", async ({
  page,
}) => {
  const sock = createGarmentChart(
    {
      kind: "sock",
      repeats: 8,
      trimRounds: 14,
      footLength: 24,
      heel: "short-row",
      brim: "none",
      brimYarn: "accent",
    },
    8,
    12,
    32,
    44,
  );
  sock.cells.at(-1)![2] = "ink";
  const yoke = makeYokeFixture();
  yoke.cells[0][2] = 1;
  const workspace = workspaceSave(
    [
      newChartTab(sock, "float-sock"),
      newChartTab(yokeDocument(yoke, "Float test yoke"), "float-yoke"),
    ],
    "float-sock",
  );
  await page.addInitScript(
    ({ key, workspace }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(workspace));
    },
    { key: STORAGE_KEY, workspace },
  );
  await page.goto("/");
  const summary = page.locator("summary").filter({ hasText: "Float warnings" });
  const input = page.getByRole("spinbutton", {
    name: "Warn above this many stitches",
  });
  const warnings = page.getByRole("list", { name: "Rounds with long floats" });
  await summary.click();
  await expect(warnings.getByText("Leg · Round 1")).toBeVisible();
  await expect(warnings.getByText("Colour 1: 7 sts")).toBeVisible();
  await input.fill("7");
  await expect(warnings).toHaveCount(0);
  await page.getByRole("tab", { name: "Float test yoke" }).click();
  await summary.click();
  await expect(input).toHaveValue("5");
  await expect(warnings.getByText("Yoke · Round 1")).toBeVisible();
  await page
    .getByRole("checkbox", { name: "Warn about long floats" })
    .uncheck();
  await expect(warnings).toHaveCount(0);
  await page.getByRole("tab", { name: "Untitled socks", exact: true }).click();
  if (!(await input.isVisible())) await summary.click();
  await expect(input).toHaveValue("7");
  await expect(
    page.getByRole("checkbox", { name: "Warn about long floats" }),
  ).toBeChecked();
});

test("sock Knit Mode caps the visible rounds, keeps its marker and separates leg and foot", async ({
  page,
}) => {
  const sock = createGarmentChart(
    {
      kind: "sock",
      repeats: 8,
      trimRounds: 14,
      footLength: 24,
      heel: "forethought",
      brim: "none",
      brimYarn: "accent",
      footChartRows: 83,
    },
    8,
    66,
    32,
    44,
  );
  const tab = newChartTab(sock, "knit-sock");
  tab.knitProgress.sockSectionRows = 10;
  const workspace = workspaceSave([tab], "knit-sock");
  await page.addInitScript(
    ({ key, workspace }) =>
      localStorage.setItem(key, JSON.stringify(workspace)),
    { key: STORAGE_KEY, workspace },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Knit mode", exact: true }).click();
  const mode = page.getByRole("dialog", { name: "Knit mode" });
  const cap = mode.getByLabel("Max rounds per section");
  const sections = mode.getByLabel("Chart section");
  const cells = mode.locator(".knit-mode-chart > g:first-child > rect");
  await expect(cap).toHaveValue("50");
  await expect(cells).toHaveCount(50 * 8);
  await expect(
    mode.getByText("Work this repeat 8 times per round."),
  ).toBeVisible();
  await cap.selectOption("25");
  await sections.selectOption("26");
  await expect(mode.getByText("Leg · Round 26 of 66")).toBeVisible();
  await cells.last().click();
  await expect(mode.getByText("Marker on stitch 1 of 8")).toBeVisible();
  await cap.selectOption("100");
  await expect(mode.getByText("Leg · Round 26 of 66")).toBeVisible();
  await expect(mode.getByText("Marker on stitch 1 of 8")).toBeVisible();
  await expect(cells).toHaveCount(66 * 8);
  await sections.selectOption("67");
  await expect(mode.getByText("Foot · Round 1 of 83")).toBeVisible();
  await expect(
    mode.getByText(
      "Place the waste yarn for the heel before working Foot Round 1.",
    ),
  ).toBeVisible();
  await expect(cells).toHaveCount(83 * 8);
  await cap.selectOption("25");
  await cells.first().click();
  await expect(mode.getByText("Foot · Round 25 of 83")).toBeVisible();
  await mode.getByRole("button", { name: "Next round", exact: true }).click();
  await expect(mode.getByText("Foot · Round 26 of 83")).toBeVisible();
});

test("a nudged motif leaves stripes intact and can be resized by a corner", async ({
  page,
}) => {
  const sock = createGarmentChart(
    {
      kind: "sock",
      repeats: 8,
      trimRounds: 14,
      footLength: 24,
      heel: "short-row",
      brim: "none",
      brimYarn: "accent",
      footChartRows: 83,
    },
    8,
    66,
    32,
    44,
  );
  sock.cells[3].fill("accent");
  sock.cells[5][2] = "ink";
  const workspace = workspaceSave(
    [newChartTab(sock, "floating-sock")],
    "floating-sock",
  );
  await page.addInitScript(
    ({ key, workspace }) =>
      localStorage.setItem(key, JSON.stringify(workspace)),
    { key: STORAGE_KEY, workspace },
  );
  await page.goto("/");
  const foot = page.getByRole("img", { name: /^Foot chart:/ });
  const cells = foot.locator(":scope > g:first-child > rect");
  const at = (row: number, column: number) => cells.nth(row * 8 + column);
  const savedCell = (row: number, column: number) =>
    page.evaluate(
      ({ key, row, column }) =>
        JSON.parse(localStorage.getItem(key)!).tabs[0].document.cells[row][
          column
        ],
      { key: STORAGE_KEY, row, column },
    );
  await expect(foot).toBeVisible();
  await page.keyboard.press("2");
  await page.getByRole("button", { name: "Select", exact: true }).click();
  await page.getByRole("button", { name: "Element", exact: true }).click();
  await at(5, 2).click();
  await page.keyboard.down("ArrowUp");
  await page.keyboard.down("ArrowUp"); // over the stripe, with the key still held
  await expect(at(3, 2)).toHaveAttribute("fill", "#eee2c9");
  expect(await savedCell(3, 2)).toBe("accent");
  await page.keyboard.down("ArrowUp");
  await page.keyboard.down("ArrowUp");
  await page.keyboard.up("ArrowUp");
  await expect(at(3, 2)).toHaveAttribute("fill", "#476b83");
  await expect.poll(() => savedCell(1, 2)).toBe("ink");
  expect(await savedCell(3, 2)).toBe("accent");

  const corner = foot.locator('[data-resize-corner="se"]');
  await corner.scrollIntoViewIfNeeded();
  await expect(corner).toHaveCSS("cursor", "nwse-resize");
  const start = (await corner.boundingBox())!;
  const end = (await at(2, 3).boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width * 0.9, end.y + end.height * 0.9, {
    steps: 4,
  });
  await expect(foot.locator(".chart-resize-preview")).toBeVisible();
  await page.mouse.up();
  await expect(at(1, 2)).toHaveAttribute("fill", "#eee2c9");
  await expect(at(2, 3)).toHaveAttribute("fill", "#eee2c9");
  await expect(at(3, 2)).toHaveAttribute("fill", "#476b83");
});

test("sock shortcuts act on the active drawing chart and leave text fields alone", async ({
  page,
}) => {
  const sock = createGarmentChart(
    {
      kind: "sock",
      repeats: 8,
      trimRounds: 14,
      footLength: 24,
      heel: "short-row",
      brim: "none",
      brimYarn: "accent",
      footChartRows: 83,
    },
    8,
    66,
    32,
    44,
  );
  const workspace = workspaceSave(
    [newChartTab(sock, "shortcut-sock")],
    "shortcut-sock",
  );
  await page.addInitScript(
    ({ key, workspace }) => {
      localStorage.setItem(key, JSON.stringify(workspace));
    },
    { key: STORAGE_KEY, workspace },
  );
  await page.goto("/");
  const leg = page.getByRole("img", { name: /^Leg chart:/ });
  const foot = page.getByRole("img", { name: /^Foot chart:/ });
  await expect(foot).toBeVisible();

  await page.keyboard.press("1");
  await expect(leg).toBeVisible();
  await expect(foot).toHaveCount(0);
  await page.keyboard.press("2");
  await expect(foot).toBeVisible();
  await expect(leg).toHaveCount(0);
  await page.keyboard.press("3");
  await expect(leg).toBeVisible();
  await expect(foot).toBeVisible();
  await page.keyboard.press("ControlOrMeta+a");
  await expect(foot.locator(".chart-selection")).toHaveAttribute(
    "height",
    "83",
  );
  await expect(leg.locator(".chart-selection")).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.keyboard.press("r");
  await expect(
    page.getByRole("button", { name: "Fill row section" }),
  ).toHaveAttribute("aria-pressed", "true");
  const cells = foot.locator(":scope > g:first-child > rect");
  await cells.nth(10).click();
  await expect(cells.nth(8)).toHaveAttribute("fill", "#eee2c9");
  await expect(cells.nth(2)).toHaveAttribute("fill", "#544339");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(cells.nth(8)).toHaveAttribute("fill", "#544339");

  await page.keyboard.press("u");
  await expect(foot).toHaveAttribute("data-orientation", "upside-down");
  await page.keyboard.press("d");
  await cells.nth(18).click();
  await page.keyboard.press("s");
  await cells.nth(18).click();
  await page
    .getByRole("button", { name: "Move selection up", exact: true })
    .click();
  await expect(cells.nth(26)).toHaveAttribute("fill", "#eee2c9");
  await expect(cells.nth(18)).toHaveAttribute("fill", "#544339");
  await page
    .getByRole("button", { name: "Move selection left", exact: true })
    .click();
  await expect(cells.nth(27)).toHaveAttribute("fill", "#eee2c9");
  await page.keyboard.press("Escape");
  const name = page.getByRole("textbox", { name: "Chart name" });
  await name.focus();
  await page.keyboard.press("End");
  await page.keyboard.type(" 1ru");
  await expect(name).toHaveValue("Untitled socks 1ru");
  await expect(leg).toBeVisible();
  await expect(foot).toHaveAttribute("data-orientation", "upside-down");
  await page.getByRole("button", { name: "Draw", exact: true }).click();
  await page.keyboard.press("?");
  const guide = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(guide.getByText("Sock Studio", { exact: true })).toBeVisible();
  await expect(
    guide.getByText("Fill row section", { exact: true }),
  ).toBeVisible();
});

test("From image can import a 20-colour palette", async ({ page }) => {
  const width = 180;
  const height = 120;
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 3;
      pixels[offset] = Math.floor(x / 36) * 63;
      pixels[offset + 1] = Math.floor(y / 30) * 85;
      pixels[offset + 2] = 128;
    }
  }
  const image = await sharp(pixels, { raw: { width, height, channels: 3 } })
    .png()
    .toBuffer();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "From image", exact: true }).click();
  await (
    await chooser
  ).setFiles({
    name: "twenty-swatches.png",
    mimeType: "image/png",
    buffer: image,
  });

  const dialog = page.getByRole("dialog", { name: "Import image" });
  const sourceImage = dialog.getByRole("img", { name: "Image crop preview" });
  const zoom = dialog.getByRole("slider", { name: "Image zoom" });
  const imageBounds = (await sourceImage.boundingBox())!;
  const zoomLabel = dialog.locator("label").filter({
    has: page.getByRole("slider", { name: "Image zoom" }),
  });
  const zoomBounds = (await zoomLabel.boundingBox())!;
  const gap = zoomBounds.y - (imageBounds.y + imageBounds.height);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThan(12);
  await zoom.press("ArrowRight");
  await expect(zoom).toHaveValue("1.05");
  await zoom.press("Home");
  await dialog.getByLabel("Number of colours").selectOption("20");
  await expect(dialog.getByRole("listitem")).toHaveCount(20);
  expect(
    await dialog.evaluate((element) => element.scrollWidth),
  ).toBeLessThanOrEqual(
    await dialog.evaluate((element) => element.clientWidth),
  );
  await dialog.getByRole("button", { name: "Create chart" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator(".palette-list .palette-hex")).toHaveCount(20);
});

test("From image previews, locks, replaces and merges before importing", async ({
  page,
}) => {
  const source = await sharp({
    create: { width: 180, height: 120, channels: 3, background: "#885544" },
  })
    .composite([
      {
        input: {
          create: {
            width: 65,
            height: 120,
            channels: 3,
            background: "#eeccaa",
          },
        },
        top: 0,
        left: 0,
      },
      {
        input: {
          create: {
            width: 70,
            height: 120,
            channels: 3,
            background: "#2244aa",
          },
        },
        top: 0,
        left: 110,
      },
    ])
    .png()
    .toBuffer();

  await page.goto("/");
  const trigger = page.getByRole("button", { name: "From image", exact: true });
  const chooser = page.waitForEvent("filechooser");
  await trigger.click();
  await (
    await chooser
  ).setFiles({
    name: "three-colours.png",
    mimeType: "image/png",
    buffer: source,
  });
  const dialog = page.getByRole("dialog", { name: "Import image" });
  await expect(dialog).toBeFocused();
  await dialog.getByLabel("Number of colours").selectOption("3");
  await expect(
    dialog.getByRole("img", { name: "Converted chart at your gauge" }),
  ).toBeVisible();

  await dialog
    .getByRole("button", { name: "Pick a colour from image" })
    .click();
  const crop = dialog.getByRole("img", { name: "Image crop preview" });
  const bounds = (await crop.boundingBox())!;
  await crop.click({
    position: { x: bounds.width * 0.9, y: bounds.height / 2 },
  });
  await expect(
    dialog.getByRole("button", { name: "Unlock #2244AA" }),
  ).toBeVisible();
  await dialog
    .getByRole("checkbox", { name: /Clean up isolated stitches/ })
    .check();
  const swatches = dialog.getByRole("region", { name: "Import palette" });
  await expect(swatches.getByRole("listitem")).toHaveCount(3);

  await swatches.locator('input[type="color"]').first().fill("#665533");
  await expect(
    swatches.getByRole("strong").filter({ hasText: "#665533" }),
  ).toBeVisible();
  const toMerge = swatches
    .getByRole("listitem")
    .filter({ has: page.locator('input[type="color"]') })
    .last();
  await toMerge.getByRole("combobox").selectOption({ label: "#665533" });
  await expect(swatches.getByRole("listitem")).toHaveCount(2);

  const knitted = dialog.getByRole("switch", { name: "Knitted preview" });
  const grid = dialog.locator(".image-import-chart-grid");
  await expect(knitted).not.toBeChecked();
  await expect(grid).toBeVisible();
  await expect(grid.locator("path").last()).toHaveAttribute("d", /M5 0V/);
  await knitted.press("Space");
  await expect(knitted).toBeChecked();
  await expect(grid).toHaveCount(0);
  await expect(
    dialog.getByRole("img", { name: "Photographic knitted fabric preview" }),
  ).toHaveAttribute("data-preview-state", "ready");
  await knitted.press("Space");
  await expect(knitted).not.toBeChecked();
  await expect(grid).toBeVisible();
  await expect(
    dialog.getByRole("img", { name: "Converted chart at your gauge" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Create chart" }).click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(page.locator(".palette-list .palette-hex")).toHaveCount(2);
  await expect(
    page.locator(".palette-list .palette-hex").filter({ hasText: "#2244AA" }),
  ).toHaveCount(1);
  await expect(
    page.locator(".palette-list .palette-hex").filter({ hasText: "#665533" }),
  ).toHaveCount(1);
});

test("a guest can send feedback from the footer and retry without losing their message", async ({
  page,
}) => {
  let requests = 0;
  await page.route("https://formspree.io/f/feedbackTest", (route) => {
    const request = route.request();
    requests += 1;
    expect(request.method()).toBe("POST");
    expect(request.headers().accept).toBe("application/json");
    expect(request.postData()).toContain("Bug report");
    expect(request.postData()).toContain("The stitch preview is blank.");
    return route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      status: requests === 1 ? 503 : 200,
      json: { ok: requests > 1 },
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const footer = page.locator(".support-footer");
  await expect(
    footer.getByRole("link", { name: "buy me a coffee" }),
  ).toBeVisible();
  const trigger = footer.getByRole("button", {
    name: "Request a feature or give feedback",
  });
  await trigger.click();
  const form = page.getByRole("dialog", { name: "KnitPlot feedback" });
  const message = form.getByRole("textbox", { name: "Message" });
  const submit = form.getByRole("button", { name: "Send feedback" });
  await form.getByLabel("Topic").selectOption("Bug report");
  await message.fill("   ");
  await submit.click();
  await expect(form.getByRole("alert")).toHaveText(
    "Enter a message before sending.",
  );
  expect(requests).toBe(0);
  await message.fill("The stitch preview is blank.");
  await submit.click();
  await expect(form.getByRole("alert")).toContainText(
    "Couldn’t send your feedback",
  );
  await expect(message).toHaveValue("The stitch preview is blank.");
  await submit.click();
  await expect(form.getByRole("status")).toHaveText("Thanks for the feedback!");
  await expect(message).toHaveValue("");
  await expect(page).toHaveURL("/");
  expect(requests).toBe(2);
  await page.keyboard.press("Escape");
  await expect(form).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

test("a guest can preview and download an uncredited share image without posting", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const tab = newChartTab(
    {
      ...defaultDocument,
      name: "Wide swatch",
      width: 60,
      height: 8,
      guides: { ...defaultDocument.guides, repeatWidth: 60, repeatHeight: 8 },
      cells: Array.from({ length: 8 }, () =>
        Array<string>(60).fill("background"),
      ),
    },
    "wide-share-preview",
  );
  await page.addInitScript(
    ({ key, workspace }) => localStorage.setItem(key, workspace),
    {
      key: STORAGE_KEY,
      workspace: JSON.stringify(workspaceSave([tab], tab.id)),
    },
  );
  await page.goto("/");
  await expect(page.getByRole("textbox", { name: "Chart name" })).toHaveValue(
    "Wide swatch",
  );
  await expect(page.locator(".preview-canvas")).toHaveAttribute(
    "data-preview-state",
    "ready",
  );
  const refresh = page.getByRole("button", { name: "Refresh preview" });
  const share = page.getByRole("button", { name: "Share preview" });
  expect((await refresh.boundingBox())!.y).toBeCloseTo(
    (await share.boundingBox())!.y,
    0,
  );
  const repeats = page.getByRole("group", { name: "Repeats" });
  await expect(repeats.getByRole("combobox", { name: "Style" })).toBeVisible();
  await share.click();
  const dialog = page.getByRole("dialog", {
    name: "Share your knitted preview",
  });
  await expect(dialog).toBeVisible();
  const card = dialog.getByRole("img", { name: "Share image preview" });
  await expect(card).toBeVisible();
  const size = () =>
    card.evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      return { width: canvas.width, height: canvas.height };
    });
  const credited = await size();
  const credit = dialog.getByRole("checkbox", { name: /Include/ });
  await expect(credit).toBeChecked();
  await credit.uncheck();
  const uncredited = await size();
  expect(uncredited.width / uncredited.height).toBeGreaterThan(4);
  expect(uncredited.width).toBe(credited.width);
  expect(uncredited.height).toBeLessThan(credited.height);
  const downloaded = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download share image" }).click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toMatch(/\.share\.png$/);
  const png = await readFile((await file.path())!);
  expect(png.readUInt32BE(16)).toBe(uncredited.width);
  expect(png.readUInt32BE(20)).toBe(uncredited.height);
  await expect(dialog).not.toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "Share image downloaded." }),
  ).toBeVisible();
});

test("an unavailable Chart Club post has no public share image", async ({
  request,
}) => {
  const image = await request.get(
    "/api/chart-club/share-image/00000000-0000-4000-8000-000000000000",
  );
  expect(image.status()).toBe(404);
  expect(image.headers()["cache-control"]).toBe("no-store");
});

test("the File menu lets a signed-out editor share an unsaved chart", async ({
  page,
}) => {
  const token = "k8J4qX";
  let revokeToken: string;
  let active = false;
  await page.route("**/api/chart-links/draft", (route) => {
    const payload = route.request().postDataJSON();
    if (route.request().method() === "POST") {
      expect(payload.document.name).toBe("Unsaved swatch");
      expect(payload.confirmRights).toBe(true);
      expect(payload.sourceId).toBeUndefined();
      expect(payload.revokeToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
      revokeToken = payload.revokeToken;
      active = true;
      return route.fulfill({
        status: 201,
        json: { token, slug: "unsaved-swatch" },
      });
    }
    expect(payload).toEqual({ token, revokeToken });
    active = false;
    return route.fulfill({ status: 204 });
  });
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "Chart name" })
    .fill("Unsaved swatch");
  async function open() {
    await page.getByRole("button", { name: "File", exact: true }).click();
    const exportHeading = page
      .getByRole("menu")
      .getByText("Export", { exact: true });
    expect(
      await exportHeading.evaluate(
        (element) => element.nextElementSibling?.textContent,
      ),
    ).toContain("Share a link");
    await page
      .getByRole("menuitem", { name: "Share a link", exact: true })
      .click();
    return page.getByRole("dialog", { name: "Share a link" });
  }
  const dialog = await open();
  await expect(
    dialog.getByRole("button", { name: "Create link" }),
  ).toBeDisabled();
  await dialog.getByRole("checkbox", { name: /permission/ }).check();
  await dialog.getByRole("button", { name: "Create link" }).click();
  const field = dialog.getByRole("textbox", { name: "Unlisted chart link" });
  await expect(field).toHaveValue(
    new RegExp("/shared-chart#unsaved-swatch~" + token + "$"),
  );
  expect(active).toBe(true);
  await dialog.getByRole("button", { name: "Close share link" }).click();
  await page.reload();
  await open();
  await expect(field).toHaveValue(
    new RegExp("/shared-chart#unsaved-swatch~" + token + "$"),
  );
  await dialog.getByRole("button", { name: "Turn off link…" }).click();
  await dialog
    .getByRole("button", { name: "Turn off link", exact: true })
    .click();
  await expect(dialog.getByRole("status")).toHaveText("Link turned off.");
  expect(active).toBe(false);
});

test("a lost guest-link response can be recovered from another chart or a private file", async ({
  page,
}) => {
  const token = "k8J4qX";
  const slug = "recovery-swatch";
  let key = "";
  await page.route("**/api/chart-links/draft", async (route) => {
    const request = route.request();
    const payload = request.postDataJSON();
    if (request.method() === "POST") {
      key = payload.revokeToken;
      const savedKey = await page.evaluate(() =>
        Object.keys(localStorage).find((key) =>
          key.startsWith("knitplot-guest-link-v2:"),
        ),
      );
      expect(savedKey).toBe("knitplot-guest-link-v2:" + key);
      await route.abort();
      return;
    }
    expect(payload.revokeToken).toBe(key);
    return route.fulfill({ json: { token, slug } });
  });
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "Chart name" })
    .fill("Recovery swatch");
  async function open() {
    await page.getByRole("button", { name: "File", exact: true }).click();
    await page
      .getByRole("menuitem", { name: "Share a link", exact: true })
      .click();
    return page.getByRole("dialog", { name: "Share a link" });
  }
  let dialog = await open();
  await dialog.getByRole("checkbox", { name: /permission/ }).check();
  await dialog.getByRole("button", { name: "Create link" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await dialog.getByRole("button", { name: "Close share link" }).click();
  await page.getByRole("button", { name: "+ New chart", exact: true }).click();
  await page.getByRole("button", { name: "Blank chart", exact: true }).click();
  dialog = await open();
  await dialog.getByText("Manage links", { exact: true }).click();
  await dialog
    .getByLabel("Links from this browser")
    .selectOption({ label: "Recovery swatch (pending)" });
  await dialog.getByRole("button", { name: "Check pending link" }).click();
  await expect(
    dialog.getByRole("textbox", { name: "Unlisted chart link" }),
  ).toHaveValue(new RegExp(`#${slug}~${token}$`));
  const downloaded = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download recovery file" }).click();
  const payload = await readFile((await (await downloaded).path())!);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  dialog = await open();
  await dialog.getByText("Manage links", { exact: true }).click();
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "link.json",
    mimeType: "application/json",
    buffer: payload,
  });
  await expect(dialog.getByRole("status")).toHaveText("Link recovered.");
  await expect(
    dialog.getByRole("textbox", { name: "Unlisted chart link" }),
  ).toHaveValue(new RegExp(`#${slug}~${token}$`));
});

test("a guest can open an unlisted snapshot without publishing or exposing the link in a request URL", async ({
  page,
}) => {
  const token = "abcdefghijklmno_0123456789abcdef";
  await page.route("**/api/chart-links/open", (route) => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().url()).not.toContain(token);
    expect(route.request().postDataJSON()).toEqual({ token });
    return route.fulfill({
      json: {
        format: "colorwork-chart",
        version: 2,
        document: { ...defaultDocument, name: "Friend's swatch" },
      },
    });
  });
  const response = await page.goto(`/shared-chart#${token}`);
  expect(response?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  expect(response?.headers()["referrer-policy"]).toBe("no-referrer");
  await expect(
    page.getByRole("heading", { name: "Friend's swatch" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Read-only chart" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Heart chart" })).toHaveCount(
    0,
  );
  await page
    .getByRole("button", { name: "Open a copy in Chart Maker" })
    .click();
  await expect(page.getByRole("textbox", { name: "Chart name" })).toHaveValue(
    "Friend's swatch",
  );
});

test("the chart maker links straight to My Charts beside Chart Club on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/");
  const toolbar = page.locator(".file-actions");
  const club = toolbar.getByRole("link", { name: "Chart Club", exact: true });
  const mine = toolbar.getByRole("link", { name: "My Charts", exact: true });
  await expect(mine).toHaveAttribute("href", "/my-charts");
  const clubBox = (await club.boundingBox())!;
  const mineBox = (await mine.boundingBox())!;
  expect(mineBox.x).toBeGreaterThan(clubBox.x + clubBox.width);
  expect(mineBox.y).toBe(clubBox.y);
  expect(mineBox.x + mineBox.width).toBeLessThanOrEqual(320);
  await mine.click();
  await expect(page).toHaveURL("/my-charts");
  await expect(page.getByRole("heading", { name: "My Charts" })).toBeVisible();
  await expect(page.getByText("Keep your charts together")).toBeVisible();
});

test("Chart Club navigation fits narrow phones with usable touch targets", async ({
  page,
}) => {
  for (const width of [320, 375, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/chart-club");
    const navigation = page.locator(".library-main-nav");
    await expect(
      navigation.getByRole("link", { name: "My Charts", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    for (const link of await navigation.getByRole("link").all()) {
      const bounds = await link.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.height).toBeGreaterThanOrEqual(44);
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    }
  }
});

test("Chart Club is browsable without exposing moderation to guests", async ({
  page,
}) => {
  await page.goto("/chart-club");
  await expect(page.getByRole("heading", { name: "Chart Club" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Review reports" })).toHaveCount(
    0,
  );
  await page.goto("/chart-club/moderation");
  await expect(
    page.getByRole("heading", { name: "Chart Club reports" }),
  ).toHaveCount(0);
});

test("a two-colour chart can add a valid colour and paint with it", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Remove colour 3" }).click();
  await page.getByRole("button", { name: "Add colour" }).click();
  await expect(page.getByLabel("Change colour 3")).toHaveValue("#d6a84b");
  const cell = page.locator(".chart-svg g").first().locator("rect").first();
  await cell.click();
  await expect(cell).toHaveAttribute("fill", "#d6a84b");
});

test("a 20-colour chart can use its last colour and preserves it after reload", async ({
  page,
}) => {
  await page.goto("/");
  const add = page.getByRole("button", { name: "Add colour" });
  for (let count = 3; count < 20; count++) await add.click();
  await expect(add).toBeDisabled();

  const picker = page.getByLabel("Change colour 20");
  await expect(picker).toHaveAttribute("type", "color");
  await picker.fill("#a1b2c3");
  const cell = page.locator(".chart-svg g").first().locator("rect").first();
  await cell.click();
  await expect(cell).toHaveAttribute("fill", "#a1b2c3");
  await page.reload();
  await expect(picker).toHaveValue("#a1b2c3");
  await expect(cell).toHaveAttribute("fill", "#a1b2c3");
});

for (const yoke of [false, true]) {
  test(`colour names can be saved and reset in a ${yoke ? "yoke" : "regular chart"}`, async ({
    page,
  }) => {
    if (yoke) {
      const tab = newChartTab(
        yokeDocument(makeYokeFixture()),
        "named-yarn-yoke",
      );
      await page.addInitScript(
        ({ key, workspace }) => {
          if (!localStorage.getItem(key)) localStorage.setItem(key, workspace);
        },
        {
          key: STORAGE_KEY,
          workspace: JSON.stringify(workspaceSave([tab], tab.id)),
        },
      );
    }
    await page.goto("/");

    const palette = page.locator(".palette-list");
    const swatch = palette.getByRole("button", { name: "Use colour 2" });
    const picker = palette.getByLabel("Change colour 2");
    await expect(picker).toHaveAttribute("type", "color");
    const hex = await picker.inputValue();
    const dialog = page.getByRole("dialog", { name: "Rename colour" });
    if (yoke) await swatch.dblclick();
    else await swatch.press("F2");
    await dialog
      .getByRole("textbox", { name: "Colour name" })
      .fill(" Midnight blue ");
    await dialog.getByRole("button", { name: "Save name" }).click();
    await expect(
      palette.getByRole("button", { name: "Use Midnight blue" }),
    ).toBeVisible();
    await expect(picker).toHaveValue(hex);
    await expect
      .poll(() =>
        page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY),
      )
      .toContain("Midnight blue");
    await page.reload();
    const named = palette.getByRole("button", { name: "Use Midnight blue" });
    await named.click({ modifiers: ["Control"] });
    await expect(
      dialog.getByRole("textbox", { name: "Colour name" }),
    ).toHaveValue("Midnight blue");
    await dialog.getByRole("textbox", { name: "Colour name" }).fill("");
    await dialog.getByRole("button", { name: "Save name" }).click();
    await expect(
      palette.getByRole("button", { name: "Use colour 2" }),
    ).toBeVisible();
    await swatch.click();
    await expect(dialog).not.toBeVisible();
    await expect(
      page.getByRole("button", { name: "Rename selected colour" }),
    ).toHaveCount(0);
  });
}

test("chart cell boundaries stay visible at fractional sizes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1103, height: 900 });
  await page.goto("/");
  const chart = page.locator(".chart-svg");
  await expect(chart.locator(".grid-line").first()).toHaveCSS(
    "shape-rendering",
    "geometricprecision",
  );

  // Sample the rendered pixels rather than just checking that SVG lines exist.
  const png = await chart.screenshot({ scale: "css" });
  const missing = await page.evaluate(
    async ({ png, columns, rows }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, image.width, image.height);
      const red = (x: number, y: number) => data[4 * (y * image.width + x)];
      const sampleX = Math.round(image.width / columns / 2);
      const sampleY = Math.round(image.height / rows / 2);
      const threshold = red(sampleX, sampleY) - 12;
      const misses: string[] = [];
      for (let column = 1; column < columns; column++) {
        const x = Math.round((column * image.width) / columns);
        if (
          Math.min(red(x - 1, sampleY), red(x, sampleY), red(x + 1, sampleY)) >
          threshold
        )
          misses.push(`column ${column}`);
      }
      for (let row = 1; row < rows; row++) {
        const y = Math.round((row * image.height) / rows);
        if (
          Math.min(red(sampleX, y - 1), red(sampleX, y), red(sampleX, y + 1)) >
          threshold
        )
          misses.push(`row ${row}`);
      }
      return misses;
    },
    {
      png: png.toString("base64"),
      columns: defaultDocument.width,
      rows: defaultDocument.height,
    },
  );
  expect(missing).toEqual([]);

  await page.getByRole("button", { name: "Knit mode", exact: true }).click();
  await expect(page.locator(".knit-mode-grid line").first()).toHaveCSS(
    "shape-rendering",
    "geometricprecision",
  );
});

test("Knit Mode zooms and follows the start of a flat row on a tablet", async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  const doc = cloneDocument(defaultDocument);
  doc.instructions = {
    ...doc.instructions,
    technique: "intarsia",
    construction: "flat",
  };
  doc.stitchActions = createStitchActions(doc.width, doc.height);
  doc.stitchActions[doc.height - 1][doc.width - 1] = "no-stitch";
  await page.addInitScript(
    (workspace) => {
      localStorage.setItem("colorwork-chart-v1", JSON.stringify(workspace));
    },
    workspaceSave([newChartTab(doc, "knitting")], "knitting"),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Knit mode", exact: true }).click();
  const knitMode = page.getByRole("dialog", { name: "Knit mode" });
  const frame = knitMode.locator(".knit-mode-chart-frame");
  const chart = frame.locator("svg");
  const arrow = chart.locator(".knit-mode-row-start");
  await expect(arrow).toHaveAttribute(
    "aria-label",
    "Start here, work right to left",
  );
  const fitWidth = (await chart.boundingBox())!.width;
  await knitMode.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.getByRole("button", { name: "Fit chart" })).toHaveText(
    "150%",
  );
  expect((await chart.boundingBox())!.width).toBeGreaterThan(fitWidth);
  const frameBox = (await frame.boundingBox())!;
  const beforeDrag = await frame.evaluate((el) => el.scrollLeft);
  await page.mouse.move(
    frameBox.x + frameBox.width / 2,
    frameBox.y + frameBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    frameBox.x + frameBox.width / 2 + 100,
    frameBox.y + frameBox.height / 2,
    { steps: 8 },
  );
  await page.mouse.up();
  expect(await frame.evaluate((el) => el.scrollLeft)).toBeLessThan(beforeDrag);
  await expect(knitMode.getByText(/Marker on/)).toHaveCount(0);
  await page.getByRole("button", { name: "Next row", exact: true }).click();
  await expect(arrow).toHaveAttribute(
    "aria-label",
    "Start here, work left to right",
  );
  await expect
    .poll(async () => {
      const bounds = (await frame.boundingBox())!;
      const marker = (await arrow.boundingBox())!;
      return (
        marker.x >= bounds.x &&
        marker.x + marker.width <= bounds.x + bounds.width
      );
    })
    .toBe(true);
  await page.getByRole("button", { name: "Fit chart" }).click();
  await expect(page.getByRole("button", { name: "Fit chart" })).toHaveText(
    "100%",
  );
});

test("Knit Mode splits a wide cable chart without splitting a cable", async ({
  page,
}) => {
  const doc = cloneDocument(defaultDocument);
  doc.width = 97;
  doc.cells = doc.cells.map(() => Array(doc.width).fill(doc.palette[0].id));
  doc.stitchActions = createStitchActions(doc.width, doc.height);
  doc.stitchActions[doc.height - 1][49] = "c6f";
  const coloured = recolourStitchType(doc, "c6f", "#aa4d76");
  await page.addInitScript(
    (workspace) => {
      localStorage.setItem("colorwork-chart-v1", JSON.stringify(workspace));
    },
    workspaceSave([newChartTab(coloured, "wide-cables")], "wide-cables"),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Knit mode", exact: true }).click();
  const knitMode = page.getByRole("dialog", { name: "Knit mode" });
  const max = knitMode.getByRole("combobox", {
    name: "Max columns per section",
  });
  await max.selectOption("50");
  await expect(knitMode.getByText("Columns 50–97")).toBeVisible();
  const cells = knitMode.locator(".knit-mode-chart > g:first-child > rect");
  const bottom = (await cells.count()) - 48;
  const cableFill = knitMode.locator(".knit-mode-action-symbols rect");
  await expect(cableFill).toHaveCount(1);
  await expect(cableFill).toHaveAttribute("fill", "#aa4d76");
  const cellWidth = Number(await cells.nth(bottom).getAttribute("width"));
  expect(Number(await cableFill.getAttribute("width")) / cellWidth).toBeCloseTo(
    5.88,
  );
  await cells.nth(bottom + 5).click();
  await expect(knitMode.locator(".knit-current-step strong")).toHaveText("C6F");
  await knitMode
    .getByRole("button", { name: "Next step", exact: true })
    .click();
  await expect(knitMode.getByText("Columns 1–49")).toBeVisible();
  await expect(knitMode.locator(".knit-current-step strong")).toHaveText(
    "Knit MC",
  );
  await max.selectOption("100");
  await expect(knitMode.getByText("Columns 1–49")).toHaveCount(0);
  await expect(knitMode.locator(".knit-current-step strong")).toHaveText(
    "Knit MC",
  );
});

test("Knit Mode can mark a cable repeat across sections without changing the stitch marker", async ({
  page,
}) => {
  const doc = cloneDocument(defaultDocument);
  doc.width = 97;
  doc.cells = doc.cells.map(() => Array(doc.width).fill(doc.palette[0].id));
  doc.stitchActions = createStitchActions(doc.width, doc.height);
  doc.stitchActions[doc.height - 1][49] = "c6f";
  const tab = newChartTab(doc, "cable-repeat");
  await page.addInitScript(
    ({ saved, key }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(saved));
    },
    { saved: workspaceSave([tab], tab.id), key: STORAGE_KEY },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Knit mode", exact: true }).click();
  const knit = page.getByRole("dialog", { name: "Knit mode" });
  await knit
    .getByRole("combobox", { name: "Max columns per section" })
    .selectOption("50");
  const cells = knit.locator(".knit-mode-chart > g:first-child > rect");
  const rowspan = (doc.height - 1) * 48;
  await cells.nth(rowspan + 5).click();
  await expect(knit.locator(".knit-current-step strong")).toHaveText("C6F");
  const markRepeat = knit.getByRole("button", { name: "Mark pattern repeat" });
  await expect(markRepeat).toBeVisible();
  expect((await markRepeat.boundingBox())?.height).toBeLessThanOrEqual(36);
  await markRepeat.click();
  await cells.nth(rowspan + 7).click();
  await expect(knit.getByText(/Select the opposite corner/)).toBeVisible();
  await knit.getByRole("button", { name: "Next section" }).click();
  await cells.nth(20).click();
  await expect(knit.getByText("Pattern repeat marked in red.")).toBeVisible();
  await expect(knit.getByText(/Rows 1–14 · Columns 21–57/)).toBeVisible();
  await expect(knit.locator(".knit-cable-repeat-outline path")).toHaveCount(1);
  await knit.getByRole("button", { name: "Go to marker" }).click();
  await expect(knit.locator(".knit-cable-repeat-outline path")).toHaveCount(1);
  await expect(knit.locator(".knit-current-step strong")).toHaveText("C6F");
  await page.reload();
  await page.getByRole("button", { name: "Knit mode", exact: true }).click();
  await expect(knit.locator(".knit-cable-repeat-outline path")).toHaveCount(1);
  await knit.getByRole("button", { name: "Clear repeat", exact: true }).click();
  await expect(knit.locator(".knit-cable-repeat-outline path")).toHaveCount(0);
  await expect(knit.locator(".knit-current-step strong")).toHaveText("C6F");
});

test("wide flat charts work balanced sections in row direction", async ({
  page,
}) => {
  const doc = cloneDocument(defaultDocument);
  doc.width = 110;
  doc.cells = doc.cells.map(() => Array(110).fill(doc.palette[0].id));
  doc.instructions = {
    ...doc.instructions,
    technique: "intarsia",
    construction: "flat",
  };
  await page.addInitScript(
    (workspace) => {
      localStorage.setItem("colorwork-chart-v1", JSON.stringify(workspace));
    },
    workspaceSave([newChartTab(doc, "wide-knitting")], "wide-knitting"),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Knit mode", exact: true }).click();
  const knitMode = page.getByRole("dialog", { name: "Knit mode" });
  await expect(knitMode.getByText("Columns 56–110")).toBeVisible();
  await knitMode.getByRole("button", { name: "Next section" }).click();
  await expect(knitMode.getByText("Columns 1–55")).toBeVisible();
  await knitMode.getByRole("button", { name: "Next row" }).click();
  await expect(knitMode.getByText("Columns 1–55")).toBeVisible();
  await expect(knitMode.locator(".knit-mode-row-start")).toHaveAttribute(
    "aria-label",
    "Start here, work left to right",
  );
  await knitMode
    .getByRole("combobox", { name: "Max columns per section" })
    .selectOption("150");
  await expect(knitMode.getByText("Columns 1–55")).toHaveCount(0);
});

test("first visit and Help offer the yoke tour and an editable example", async ({
  context,
}) => {
  const page = await context.newPage();
  await page.goto("/");
  const welcome = page.getByRole("dialog", {
    name: "Plot something wonderful.",
  });
  const example = welcome
    .getByRole("article")
    .filter({ hasText: "Star Sweater" });
  await expect(example.getByRole("img")).toBeVisible();
  await welcome.getByRole("button", { name: "Show me around" }).click();
  const yokeStep = page.getByRole("heading", {
    name: "Open the Yoke Design Studio",
  });
  for (let i = 0; i < 9; i++) {
    await page.getByRole("button", { name: "Next", exact: true }).click();
  }
  await expect(yokeStep).toBeVisible();
  await expect(page.getByText(/Choose File → Circular yoke/)).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Circular yoke", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.setViewportSize({ width: 900, height: 440 });
  await page.getByRole("button", { name: "Help and examples" }).click();
  await example.getByRole("button", { name: "Yoke tutorial" }).click();
  await expect(yokeStep).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Back", exact: true }),
  ).toHaveCount(0);
  for (const title of [
    "Start with your measurements",
    "Move or spread out increases",
    "Preview the shape and short rows",
    "Choose a drawing view",
    "Choose which repeats to edit",
    "Refine your shaping as you draw",
  ]) {
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    const scene = page.locator("[data-yoke-tour-scene]");
    await expect(scene).toBeAttached();
    if (title === "Start with your measurements")
      await expect(
        scene.getByText("Measurement input", { exact: true }),
      ).toBeVisible();
    if (title === "Move or spread out increases")
      await expect(
        scene.locator('[data-tour="yoke-increase-schedule"]'),
      ).toBeVisible();
    if (title === "Preview the shape and short rows")
      await expect(
        scene.locator('[data-tour="yoke-short-rows"]'),
      ).toBeVisible();
    if (title === "Choose which repeats to edit")
      await expect(
        scene.locator('select[aria-label="Edit scope"]'),
      ).toBeVisible();
  }
  const finish = page.getByRole("button", { name: "Start creating" });
  const lastStep = page.getByRole("dialog", { name: "Tutorial step 7 of 7" });
  await expect(lastStep).toBeInViewport({ ratio: 1 });
  await expect(finish).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 390, height: 500 });
  await expect(lastStep).toBeInViewport({ ratio: 1 });
  await expect(finish).toBeInViewport({ ratio: 1 });
  await finish.click();
  await expect(page.locator("[data-yoke-tour-scene]")).toHaveCount(0);
  await expect(page.getByRole("tab")).toHaveCount(1);
  await page.getByRole("button", { name: "Help and examples" }).click();
  await example.getByRole("button", { name: "Open example" }).click();
  await expect(page.getByRole("textbox", { name: "Chart name" })).toHaveValue(
    "Star Sweater",
  );
  await expect(
    page.getByRole("button", { name: "Whole yoke", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("tab", { name: "Untitled chart", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Yoke tutorial: drawing", { exact: true }),
  ).toHaveCount(0);
});

test("placing a yoke increase previews placeholders and can be undone", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Help and examples" }).click();
  await page
    .getByRole("article")
    .filter({ hasText: "Star Sweater" })
    .getByRole("button", { name: "Open example" })
    .click();
  await page
    .getByRole("button", { name: "Move increase", exact: true })
    .click();
  await page.getByLabel("Edit scope").selectOption("one");
  const chart = page.locator(".yoke-standard-chart .chart-svg");
  const increase = chart
    .locator('text[y^="49."]')
    .filter({ hasText: "M1L" })
    .first();
  const x = await increase.getAttribute("x");
  const cells = chart.locator("g").first().locator("rect");
  const sourceCells = cells.and(page.locator('rect[y="49"]'));
  const col = await sourceCells.evaluateAll(
    (rects, textX) =>
      rects.findIndex(
        (rect) =>
          Math.abs(
            Number(rect.getAttribute("x")) +
              Number(rect.getAttribute("width")) / 2 -
              Number(textX),
          ) < 0.01,
      ),
    x,
  );
  expect(col).toBeGreaterThanOrEqual(0);
  const from = sourceCells.nth(col);
  const to = cells.and(page.locator('rect[y="48"]')).nth(col);
  await from.click();
  await to.hover();
  await expect(chart.locator(".chart-increase-target")).toBeVisible();
  await expect(from).toHaveClass("chart-no-stitch");
  await to.click();
  await expect(chart.locator(".chart-increase-target")).toHaveCount(0);
  await expect(from).toHaveClass("chart-no-stitch");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(from).not.toHaveClass("chart-no-stitch");
});

test("yoke and regular charts offer different stitch choices", async ({
  page,
}) => {
  await page.goto("/");
  const add = page.getByRole("button", { name: "+ Add stitch", exact: true });
  await add.click();
  await expect(
    page.getByRole("button", { name: "SSK", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Help and examples" }).click();
  await page
    .getByRole("article")
    .filter({ hasText: "Star Sweater" })
    .getByRole("button", { name: "Open example" })
    .click();
  await add.click();
  const choices = page.locator(".stitch-picker button");
  expect(await choices.allTextContents()).toEqual(["Purl", "M1R"]);
  await expect(
    page.getByRole("button", { name: "Draw Make 1 left", exact: true }),
  ).toBeVisible();
});

test("supported stitch symbols still make knitted previews and undo restores previews after lace", async ({
  page,
}) => {
  await page.goto("/");
  const add = page.getByRole("button", { name: "+ Add stitch", exact: true });
  const canvas = page.locator("details.preview canvas.preview-canvas");
  const image = () =>
    canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL());
  const unsupported = page.getByText(/Knitted previews don’t support/);
  const cells = page.locator(".chart-svg > g:first-child > rect");
  const width = defaultDocument.width;
  const bottom = (defaultDocument.height - 1) * width;
  await expect(canvas).toHaveAttribute("data-preview-state", "ready");
  for (const [name, index] of [
    ["CO", bottom + 1],
    ["M1L", bottom - width + 5],
    ["Purl", bottom + 4],
    ["k2tog", bottom - 2 * width + 5],
    ["BO", 5],
  ] as const) {
    const before = await image();
    await add.click();
    await page.getByRole("button", { name, exact: true }).click();
    await cells.nth(index).click();
    await expect(unsupported).toHaveCount(0);
    await expect.poll(image).not.toBe(before);
    await expect(canvas).toHaveAttribute("data-preview-state", "ready");
  }

  await add.click();
  await page.getByRole("button", { name: "YO", exact: true }).click();
  await expect(canvas).toHaveAttribute("data-preview-state", "ready");
  await cells.nth(bottom + 7).click();
  await expect(unsupported).toBeVisible();
  await expect(canvas).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(unsupported).toHaveCount(0);
  await expect(canvas).toHaveAttribute("data-preview-state", "ready");
});

test("swatch paint, palette changes and repeats update the knitted preview automatically", async ({
  page,
}) => {
  await page.goto("/");
  const canvas = page.locator("details.preview canvas.preview-canvas");
  const image = () =>
    canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL());
  await expect(canvas).toHaveAttribute("data-preview-state", "ready");
  const before = await image();
  await page.locator(".chart-svg > g:first-child > rect").first().click();
  await expect.poll(image).not.toBe(before);
  const painted = await image();
  await page.getByLabel("Change colour 2", { exact: true }).fill("#e65749");
  await expect.poll(image).not.toBe(painted);
  const recoloured = await image();
  await page
    .getByRole("group", { name: "Repeats" })
    .getByLabel("Across")
    .selectOption("2");
  await expect.poll(image).not.toBe(recoloured);
});

test("yarn textures change the swatch without changing the chart or preview size", async ({
  page,
}) => {
  await page.goto("/");
  const canvas = page.locator("details.preview canvas.preview-canvas");
  const texture = page.getByLabel("Yarn texture");
  const image = () =>
    canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL());
  const size = () =>
    canvas.evaluate(({ width, height }: HTMLCanvasElement) => ({
      width,
      height,
    }));
  const chart = page.locator(".chart-svg").first();
  await expect(canvas).toHaveAttribute("data-preview-state", "ready");
  await expect(texture).toHaveValue("wool");
  const wool = await image();
  const dimensions = await size();
  const layout = await chart.innerHTML();

  await texture.selectOption("mohair");
  await expect.poll(image).not.toBe(wool);
  await expect(canvas).toHaveAttribute("data-preview-state", "ready");
  // Check the halo lands outside the original fabric, rather than simply
  // changing the texture of pixels that were already part of a stitch.
  const hairsBeyondWool = await canvas.evaluate(
    async (node: HTMLCanvasElement, original) => {
      const woolImage = new Image();
      woolImage.src = original;
      await woolImage.decode();
      const baseline = window.document.createElement("canvas");
      baseline.width = node.width;
      baseline.height = node.height;
      const ctx = baseline.getContext("2d")!;
      ctx.drawImage(woolImage, 0, 0);
      const before = ctx.getImageData(0, 0, node.width, node.height).data;
      const after = node
        .getContext("2d")!
        .getImageData(0, 0, node.width, node.height).data;
      let hairs = 0;
      for (let offset = 0; offset < before.length; offset += 4) {
        if (
          before[offset] === 255 &&
          before[offset + 1] === 255 &&
          before[offset + 2] === 255 &&
          Math.min(after[offset], after[offset + 1], after[offset + 2]) < 249
        )
          hairs++;
      }
      return hairs;
    },
    wool,
  );
  expect(hairsBeyondWool).toBeGreaterThan(10);
  await expect(texture.getByRole("option")).toHaveCount(2);
  expect(await image()).not.toBe(wool);
  expect(await size()).toEqual(dimensions);
  expect(await chart.innerHTML()).toBe(layout);
  await page.reload();
  await expect(texture).toHaveValue("mohair");
});

test("the sock preview updates after leg paint and a heel colour change", async ({
  page,
}) => {
  await page.goto("/?studio=sock");
  await page
    .getByRole("dialog", { name: "Plan your socks" })
    .getByRole("button", { name: "Open chart" })
    .click();
  const canvas = page.getByRole("img", {
    name: "Knitted sock preview",
    exact: true,
  });
  const image = () =>
    canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL());
  await expect(canvas).toHaveAttribute("data-preview-state", "ready");
  const original = await image();
  await page.getByRole("button", { name: "Draw", exact: true }).click();
  await page.locator(".chart-svg > g:first-child > rect").first().click();
  await expect.poll(image).not.toBe(original);
  const painted = await image();
  const heel = page.getByRole("combobox", { name: "Heel yarn" });
  const alternative = await heel.locator("option").evaluateAll((options) => {
    const items = options as HTMLOptionElement[];
    return items.find(
      (option) =>
        option.value &&
        !option.selected &&
        !option.textContent?.includes("Custom"),
    )?.value;
  });
  expect(alternative).toBeTruthy();
  await heel.selectOption(alternative!);
  await expect.poll(image).not.toBe(painted);
});

test("custom cables and lace disable only the preview and still work in Knit Mode", async ({
  page,
}) => {
  await page.goto("/");
  const add = page.getByRole("button", { name: "+ Add stitch", exact: true });
  const previewNotice = page.getByText(/Knitted previews don’t support/);
  await add.click();
  await page.getByRole("button", { name: "YO", exact: true }).click();
  await expect(previewNotice).toHaveCount(0);
  await add.click();
  const cableWidth = page.getByRole("spinbutton", { name: "Cable stitches" });
  await cableWidth.fill("9");
  await expect(
    page.getByRole("button", { name: "Add cable", exact: true }),
  ).toBeDisabled();
  await cableWidth.fill("10");
  await page
    .getByRole("combobox", { name: "Hold", exact: true })
    .selectOption("b");
  await page.getByRole("button", { name: "Add C10B", exact: true }).click();
  await expect(previewNotice).toHaveCount(0);

  const chart = page.locator(".chart-svg").first();
  await chart
    .locator("g")
    .first()
    .locator("rect")
    .nth((defaultDocument.height - 1) * defaultDocument.width + 1)
    .click();
  await expect(chart.getByText("C10B", { exact: true })).toBeVisible();
  await expect(previewNotice).toBeVisible();
  await expect(page.locator(".preview-canvas")).toHaveCount(0);
  await page.getByRole("button", { name: "Knit mode", exact: true }).click();
  const knitChart = page.locator(".knit-mode-chart");
  const cells = knitChart.locator("g").first().locator("rect");
  const lastRowStart = (await cells.count()) - defaultDocument.width;
  await cells.nth(lastRowStart + 10).click();
  await expect(page.locator(".knit-current-step strong")).toHaveText("C10B");
  await expect(page.locator(".knit-current-step small")).toContainText(
    "Hold 5 stitches in back",
  );
  await page.getByRole("button", { name: "Next step", exact: true }).click();
  await expect(page.locator(".knit-current-step strong")).toHaveText("Knit MC");
});

test("purl and uneven crosses retain their proper knitting steps", async ({
  page,
}) => {
  await page.goto("/");
  const add = page.getByRole("button", { name: "+ Add stitch", exact: true });
  const type = page.getByRole("combobox", { name: "Cable type" });
  const cross = page.getByRole("combobox", { name: "Cross", exact: true });
  const chart = page.locator(".chart-svg").first();
  const cells = chart.locator("g").first().locator("rect");
  const lastRow = (defaultDocument.height - 1) * defaultDocument.width;

  await add.click();
  await type.selectOption("split");
  await cross.selectOption("r");
  await page.getByRole("button", { name: "Add 2/1 RPC", exact: true }).click();
  await cells.nth(lastRow + 1).click();
  await expect(chart.getByText("2/1 RPC", { exact: true })).toBeVisible();

  await add.click();
  await page.getByRole("combobox", { name: "Work under" }).selectOption("k");
  await page.getByRole("spinbutton", { name: "Stitches over" }).fill("3");
  await page.getByRole("button", { name: "Add 3/1 RC", exact: true }).click();
  await cells.nth(lastRow + 4).click();
  await expect(chart.getByText("3/1 RC", { exact: true })).toBeVisible();

  await add.click();
  await type.selectOption("three");
  await cross.selectOption("l");
  await page
    .getByRole("button", { name: "Add 2/1/2 LPC", exact: true })
    .click();
  await cells.nth(lastRow + 8).click();
  await expect(chart.getByText("2/1/2 LPC", { exact: true })).toBeVisible();
  await expect(page.getByText(/Knitted previews don’t support/)).toBeVisible();

  await page.getByRole("button", { name: "Knit mode", exact: true }).click();
  const knitCells = page
    .locator(".knit-mode-chart")
    .locator("g")
    .first()
    .locator("rect");
  const bottom = (await knitCells.count()) - defaultDocument.width;
  await knitCells.nth(bottom + 11).click();
  await expect(page.locator(".knit-current-step strong")).toHaveText(
    "2/1/2 LPC",
  );
  await expect(page.locator(".knit-current-step small")).toContainText(
    "second cable needle",
  );
  const next = page.getByRole("button", { name: "Next step", exact: true });
  await next.click();
  await expect(page.locator(".knit-current-step strong")).toHaveText("3/1 RC");
  await next.click();
  await expect(page.locator(".knit-current-step strong")).toHaveText("2/1 RPC");
  await expect(page.locator(".knit-current-step small")).toContainText(
    "purl 1 from the cable needle",
  );
});

test("anonymous editor supports draw, undo, redo, and immediate save/reload", async ({
  page,
}) => {
  await page.goto("/");
  const name = page.getByRole("textbox", { name: "Chart name" });
  await name.fill("Browser smoke test");
  await page.getByRole("button", { name: "Use colour 3", exact: true }).click();
  const cell = page.locator(".chart-svg > g:first-child > rect").nth(100);
  await cell.click();
  await expect(cell).toHaveAttribute("fill", "#c86f52");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(cell).toHaveAttribute("fill", "#f2eadf");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(cell).toHaveAttribute("fill", "#c86f52");
  await page.reload();
  await expect(name).toHaveValue("Browser smoke test");
  await expect(cell).toHaveAttribute("fill", "#c86f52");
  await expect(
    page.getByRole("button", { name: "Generate with AI", exact: true }),
  ).toHaveCount(0);
});

test("the production chart editor still renders the photographic swatch", async ({
  page,
}) => {
  await page.goto("/");
  const canvas = page.getByRole("img", {
    name: "Photographic knitted fabric preview",
    exact: true,
  });
  await expect(canvas).toHaveAttribute("data-preview-state", "ready", {
    timeout: 30_000,
  });
  expect(
    await canvas.evaluate((el) => (el as HTMLCanvasElement).width),
  ).toBeGreaterThan(100);
});

test("a large plain preview varies the photographed grain without changing on refresh", async ({
  page,
}, testInfo) => {
  const tab = newChartTab(
    {
      ...defaultDocument,
      name: "Large plain swatch",
      width: 96,
      height: 64,
      cells: Array.from({ length: 64 }, () =>
        Array<string>(96).fill("background"),
      ),
    },
    "texture-test",
  );
  await page.addInitScript(
    ({ key, value }) => localStorage.setItem(key, value),
    { key: STORAGE_KEY, value: JSON.stringify(workspaceSave([tab], tab.id)) },
  );
  await page.goto("/");
  await expect(page.getByRole("textbox", { name: "Chart name" })).toHaveValue(
    tab.document.name,
  );
  const canvas = page.getByRole("img", {
    name: "Photographic knitted fabric preview",
    exact: true,
  });
  await expect(canvas).toHaveAttribute("data-preview-state", "ready", {
    timeout: 30_000,
  });
  const png = await canvas.evaluate((element) =>
    (element as HTMLCanvasElement).toDataURL(),
  );
  await testInfo.attach("plain fabric", {
    body: Buffer.from(png.split(",")[1], "base64"),
    contentType: "image/png",
  });
  const { differences, spread } = await canvas.evaluate((element) => {
    const ctx = (element as HTMLCanvasElement).getContext("2d")!;
    const patch = (dx: number, dy: number) =>
      ctx.getImageData(200 + dx, 200 + dy, 180, 180).data;
    const base = patch(0, 0);
    // The old texture repeated at four columns/rows. This fixture renders
    // at 12 by 10 backing pixels per stitch with the desktop test settings.
    const differences = [
      [48, 0],
      [0, 40],
    ].map(([dx, dy]) => {
      const shifted = patch(dx, dy);
      let changed = 0;
      for (let i = 0; i < base.length; i += 4) {
        if (Math.abs(base[i] - shifted[i]) > 3) changed++;
      }
      return changed / (base.length / 4);
    });
    let sum = 0;
    let squares = 0;
    for (let i = 0; i < base.length; i += 4) {
      sum += base[i];
      squares += base[i] ** 2;
    }
    const count = base.length / 4;
    return {
      differences,
      spread: Math.sqrt(squares / count - (sum / count) ** 2),
    };
  });
  for (const difference of differences) expect(difference).toBeGreaterThan(0.2);
  // Before the final tuning the cream swatch measured about 12.6; a
  // flat texture would be near 0.
  expect(spread).toBeLessThan(12);
  expect(spread).toBeGreaterThan(8);
  await page.getByRole("button", { name: "Refresh preview" }).click();
  await expect(canvas).toHaveAttribute("data-preview-state", "ready", {
    timeout: 30_000,
  });
  expect(
    await canvas.evaluate((element) =>
      (element as HTMLCanvasElement).toDataURL(),
    ),
  ).toBe(png);
});

test("missing Clerk configuration never grants private chart access", async ({
  request,
}) => {
  const response = await request.get(
    "/api/charts/a21d4c9a-1122-4234-8234-123456789abc",
  );
  expect(response.status()).toBe(401);
});

test("chart image downloads offer grid lines on or off without changing the chart", async ({
  page,
}) => {
  await page.goto("/");
  const cell = page.locator(".chart-svg > g:first-child > rect").first();
  const originalColor = await cell.getAttribute("fill");
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page
    .getByRole("menuitem", { name: "Download chart image", exact: true })
    .click();

  const images: number[][] = [];
  for (const showGrid of [true, false]) {
    const downloadEvent = page.waitForEvent("download");
    await page
      .getByRole("menuitem", {
        name: showGrid ? "With grid" : "Without grid",
        exact: true,
      })
      .click();
    const download = await downloadEvent;
    expect(download.suggestedFilename()).toMatch(
      showGrid ? /\.chart\.png$/ : /\.chart-no-grid\.png$/,
    );
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
    images.push(
      await page.evaluate(async (base64) => {
        const image = new Image();
        image.src = `data:image/png;base64,${base64}`;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext("2d")!;
        context.drawImage(image, 0, 0);
        // Left edge of the chart, away from labels and horizontal grid lines.
        return [
          image.width,
          image.height,
          ...context.getImageData(54, 80, 1, 1).data,
          ...context.getImageData(60, 80, 1, 1).data,
        ];
      }, Buffer.concat(chunks).toString("base64")),
    );
  }
  expect(images[0].slice(0, 2)).toEqual(images[1].slice(0, 2));
  expect(images[0].slice(2, 6)).not.toEqual(images[0].slice(6, 10));
  expect(images[1].slice(2, 6)).toEqual(images[1].slice(6, 10));
  await expect(cell).toHaveAttribute("fill", originalColor!);
});

test("development samples are not production routes", async ({ request }) => {
  const response = await request.get("/stitch-samples/yarn");
  expect(response.status()).toBe(404);
  expect((await request.get("/e2e/harness")).status()).toBe(404);
  expect((await request.get("/yoke-designer")).status()).toBe(404);
  expect((await request.get("/yoke-designer/samples")).status()).toBe(404);
  expect((await request.get("/stitch-samples/yoke-shaping")).status()).toBe(
    404,
  );
});

test("chart dimensions allow typing intermediate values and reset on tab changes", async ({
  page,
}) => {
  await page.goto("/");
  const rows = page
    .locator('[data-tour="chart-size"]')
    .getByRole("spinbutton", { name: "Rows", exact: true });
  await rows.fill("1");
  await expect(rows).toHaveValue("1");
  await rows.pressSequentially("18");
  await expect(rows).toHaveValue("118");
  await page.getByRole("button", { name: "+ New chart", exact: true }).click();
  await page
    .getByRole("group", { name: "New chart options" })
    .getByRole("button", { name: "Blank chart", exact: true })
    .click();
  await expect(rows).toHaveValue("14");
});

test("New chart can open the circular yoke planner without creating a tab", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const chartTabs = page
    .getByRole("tablist", { name: "Open charts" })
    .getByRole("tab");
  const add = page.getByRole("button", { name: "+ New chart", exact: true });
  const chooser = page.getByRole("group", { name: "New chart options" });
  await add.click();
  await expect(chooser).toBeVisible();
  await expect(add).toHaveAttribute("aria-expanded", "true");
  const triggerBounds = (await add.boundingBox())!;
  const dropdownBounds = (await chooser.boundingBox())!;
  expect(dropdownBounds.y).toBeGreaterThanOrEqual(
    triggerBounds.y + triggerBounds.height,
  );
  expect(dropdownBounds.x).toBeGreaterThanOrEqual(0);
  expect(dropdownBounds.x + dropdownBounds.width).toBeLessThanOrEqual(390);
  await page.keyboard.press("Tab");
  await expect(
    chooser.getByRole("button", { name: "Blank chart" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(chooser).toHaveCount(0);
  await expect(add).toBeFocused();

  await add.click();
  await page.mouse.click(1, 1);
  await expect(chooser).toHaveCount(0);

  await add.click();
  await chooser
    .getByRole("button", { name: "Circular yoke", exact: true })
    .click();
  const planner = page.getByRole("dialog", { name: "Create circular yoke" });
  await expect(planner).toBeVisible();
  await expect(chooser).toHaveCount(0);
  await expect(chartTabs).toHaveCount(1);
  await planner.getByRole("button", { name: "Close yoke planning" }).click();
  await expect(chartTabs).toHaveCount(1);
});

for (const structural of [false, true]) {
  test(`stitch bitmap exports exact yarn pixels${structural ? " with explicit no-stitch handling" : " at 114 × 300"}`, async ({
    page,
  }) => {
    const doc = cloneDocument(defaultDocument);
    doc.width = 114;
    doc.height = structural ? 150 : 300;
    doc.palette = [
      { id: "pink", hex: "#ff809a" },
      { id: "green", hex: "#123456" },
    ];
    doc.cells = Array.from({ length: doc.height }, (_, row) =>
      Array.from({ length: 114 }, (_, column) =>
        (row + column) % 3 === 0 ? "pink" : "green",
      ),
    );
    if (structural) {
      doc.stitchActions = createStitchActions(114, 150);
      doc.stitchActions[0][0] = "no-stitch";
      doc.stitchActions[0][1] = "m1l";
      doc.stitchColors = { m1l: "#abcdef" };
    }
    await page.addInitScript(
      (workspace) => {
        localStorage.setItem("colorwork-chart-v1", JSON.stringify(workspace));
      },
      workspaceSave([newChartTab(doc, "bitmap")], "bitmap"),
    );
    await page.goto("/");
    await page.getByRole("button", { name: "File", exact: true }).click();
    const downloadEvent = structural ? null : page.waitForEvent("download");
    await page
      .getByRole("menuitem", {
        name: "Download stitch bitmap · 1 pixel per stitch",
        exact: true,
      })
      .click();
    let download;
    if (structural) {
      await expect(
        page.getByText(
          "Yarn colours only. Stitch actions and shaping are not included.",
          { exact: true },
        ),
      ).toBeVisible();
      const confirm = page.getByRole("menuitem", {
        name: "Download colour-only bitmap",
        exact: true,
      });
      await expect(confirm).toBeDisabled();
      await page.getByLabel("Fill no-stitch cells with").selectOption("green");
      const event = page.waitForEvent("download");
      await confirm.click();
      download = await event;
    } else {
      download = await downloadEvent!;
    }
    expect(download.suggestedFilename()).toMatch(/\.stitch-bitmap\.png$/);
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
    const result = await page.evaluate(
      async ({ base64, structural }) => {
        const image = new Image();
        image.src = `data:image/png;base64,${base64}`;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext("2d")!;
        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(
          0,
          0,
          image.width,
          image.height,
        ).data;
        let mismatches = 0;
        const colors = new Set<string>();
        for (let row = 0; row < image.height; row++) {
          for (let column = 0; column < image.width; column++) {
            const offset = (row * image.width + column) * 4;
            const actual = Array.from(pixels.slice(offset, offset + 4)).join(
              ",",
            );
            const pink =
              (row + column) % 3 === 0 &&
              !(structural && row === 0 && column === 0);
            if (actual !== (pink ? "255,128,154,255" : "18,52,86,255"))
              mismatches++;
            colors.add(actual);
          }
        }
        return {
          width: image.width,
          height: image.height,
          mismatches,
          colours: colors.size,
        };
      },
      { base64: Buffer.concat(chunks).toString("base64"), structural },
    );
    expect(result).toEqual({
      width: 114,
      height: doc.height,
      mismatches: 0,
      colours: 2,
    });
  });
}
