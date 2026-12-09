import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { defaultDocument, type ChartDocument } from "../lib/chart";
import { hatCrownChart, hatUnifiedChart } from "../lib/hat-crown-chart";
import { createGarmentChart } from "../lib/garment-studio";
import { newChartTab, STORAGE_KEY, workspaceSave } from "../lib/workspace";
import { yokeDocument } from "../lib/yoke-document";
import { makeYokeFixture } from "../lib/yoke-test-fixtures";

test("the example gallery offers an editable example and a focused tour for each chart type", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  const help = page.getByRole("button", { name: "Help and examples" });
  const gallery = page.getByRole("dialog", {
    name: "Plot something wonderful.",
  });
  const card = (title: string) =>
    gallery.getByRole("article").filter({
      has: page.getByRole("heading", { name: title, exact: true }),
    });
  await expect(gallery.getByRole("article")).toHaveCount(4);
  await expect(gallery.getByRole("article").getByRole("heading")).toHaveText([
    "Dutch Bunny",
    "Star Sweater",
    "Strawberry Latte Hat",
    "Love-Me-Not Socks",
  ]);
  await expect(gallery.getByText("Simple Repeat", { exact: true })).toHaveCount(
    0,
  );
  await expect(gallery.locator(".tutorial-welcome-actions button")).toHaveText([
    "Show me around",
    "I’ll explore myself",
  ]);
  for (const [title, tutorial] of [
    ["Dutch Bunny", "Chart tutorial"],
    ["Star Sweater", "Yoke tutorial"],
    ["Love-Me-Not Socks", "Sock tutorial"],
    ["Strawberry Latte Hat", "Hat tutorial"],
  ]) {
    await expect(
      card(title).getByRole("img", { name: `Knitted preview of ${title}` }),
    ).toHaveAttribute("data-preview-state", "ready", { timeout: 15_000 });
    await expect(
      card(title).getByRole("button", { name: tutorial, exact: true }),
    ).toBeVisible();
    await expect(
      card(title).getByRole("button", { name: "Open example", exact: true }),
    ).toBeEnabled();
  }
  await gallery.screenshot({
    path: testInfo.outputPath("gallery-desktop.png"),
  });
  const bunny = card("Dutch Bunny").getByRole("img");
  const slot = card("Dutch Bunny").locator(".tutorial-example-art");
  const bunnyBox = (await bunny.boundingBox())!;
  const slotBox = (await slot.boundingBox())!;
  expect(Math.abs(bunnyBox.y - slotBox.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(bunnyBox.height - slotBox.height)).toBeLessThanOrEqual(1);
  await card("Dutch Bunny")
    .getByRole("button", { name: "Chart tutorial" })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Tutorial step 1 of 9" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Skip tour", exact: true }).click();

  for (const [title, plan, preview] of [
    ["Love-Me-Not Socks", "Edit sock plan", "Knitted sock preview"],
    ["Strawberry Latte Hat", "Edit hat plan", "Rotatable knitted hat preview"],
  ]) {
    await help.click();
    await expect(card(title).getByRole("img")).toHaveAttribute(
      "data-preview-state",
      "ready",
    );
    await card(title).getByRole("button", { name: "Open example" }).click();
    await expect(
      page.getByRole("tab", { name: title, selected: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: plan, exact: true }),
    ).toBeVisible();
    const knitted = page.getByRole("img", { name: preview, exact: true });
    await expect(knitted).toHaveAttribute("data-preview-state", "ready");
    if (title === "Strawberry Latte Hat") {
      await knitted.screenshot({
        path: testInfo.outputPath("strawberry-latte-hat.png"),
      });
    }
  }
  await page.setViewportSize({ width: 390, height: 750 });
  await help.click();
  await expect(
    gallery.locator('canvas[data-preview-state="ready"]'),
  ).toHaveCount(4);
  expect(
    await gallery.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await gallery.screenshot({ path: testInfo.outputPath("gallery-mobile.png") });
  await gallery.getByRole("button", { name: "Keyboard shortcuts" }).click();
  await expect(
    page.getByRole("dialog", { name: "Keyboard shortcuts" }),
  ).toBeVisible();
});

test("the Sock and Hat Studio tours walk through samples without changing the workspace", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto("/");
  const help = page.getByRole("button", { name: "Help and examples" });
  const welcome = page.getByRole("dialog", {
    name: "Plot something wonderful.",
  });
  const card = page.getByRole("dialog", { name: /^Tutorial step/ });
  const next = card.getByRole("button", { name: "Next", exact: true });
  const scene = page.locator("[data-garment-tour-scene]");
  const tabs = page
    .getByRole("tablist", { name: "Open charts" })
    .getByRole("tab");
  await expect(tabs).toHaveCount(1);
  const originalTab = await tabs.first().textContent();

  await welcome
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Love-Me-Not Socks" }) })
    .getByRole("button", { name: "Sock tutorial", exact: true })
    .click();
  await expect(
    card.getByRole("heading", { name: "Open Sock Studio" }),
  ).toBeVisible();
  await next.click();
  await expect(scene).toHaveAttribute(
    "data-garment-tour-scene",
    "garment-plan",
  );
  await expect(scene.locator('[data-tour="garment-plan-input"]')).toBeVisible();
  await next.click();
  await expect(
    card.getByRole("heading", { name: "Plan the heel, foot and toe" }),
  ).toBeVisible();
  await expect(scene.locator('[data-tour="sock-heel-style"]')).toBeVisible();
  await next.click();
  await expect(
    scene.locator("h3").filter({ hasText: /^Leg chart$/ }),
  ).toBeVisible();
  await expect(
    scene.locator("h3").filter({ hasText: /^Foot chart$/ }),
  ).toBeVisible();
  await next.click();
  await expect(
    card.getByRole("heading", {
      name: "Choose colours for the cuff, heel and toe",
    }),
  ).toBeVisible();
  await next.click();
  await expect(
    card.getByRole("heading", { name: "See how your sock knits up" }),
  ).toBeVisible();
  await expect(scene.locator("canvas.garment-photo")).toHaveAttribute(
    "data-preview-state",
    "ready",
  );
  await card
    .getByRole("button", { name: "Start creating", exact: true })
    .click();
  await expect(scene).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 750 });
  await help.click();
  await welcome
    .getByRole("article")
    .filter({
      has: page.getByRole("heading", { name: "Strawberry Latte Hat" }),
    })
    .getByRole("button", { name: "Hat tutorial", exact: true })
    .click();
  await expect(
    card.getByRole("heading", { name: "Open Hat Studio" }),
  ).toBeVisible();
  await next.click();
  await next.click();
  await expect(scene.locator('[data-tour="hat-crown-style"]')).toBeVisible();
  await next.click();
  await expect(scene.locator('[data-tour="hat-brim"]')).toBeVisible();
  await next.click();
  await expect(
    scene.getByText("Brim, body and crown", { exact: true }),
  ).toBeVisible();
  await next.click();
  await expect(
    card.getByRole("heading", { name: "Move a crown decrease round" }),
  ).toBeVisible();
  await card.getByRole("button", { name: "Back", exact: true }).click();
  await expect(
    card.getByRole("heading", { name: "Draw from brim to crown" }),
  ).toBeVisible();
  await next.click();
  await next.click();
  await expect(
    card.getByRole("heading", { name: "Choose a brim colour" }),
  ).toBeVisible();
  await next.click();
  await expect(
    card.getByRole("heading", { name: "See the hat from all sides" }),
  ).toBeVisible();
  await expect(scene.locator("canvas.hat-photo")).toHaveAttribute(
    "data-preview-state",
    "ready",
  );
  await card.getByRole("button", { name: "Skip tour", exact: true }).click();
  await expect(scene).toHaveCount(0);
  await expect(tabs).toHaveCount(1);
  await expect(tabs.first()).toHaveText(originalTab ?? "");
});

test("Knit Mode starts a coloured crown at the shifted marker", async ({
  page,
}) => {
  test.setTimeout(65_000);
  const plan = {
    kind: "hat",
    repeats: 4,
    trimRounds: 8,
    footLength: 24,
    heel: "short-row",
    brim: "solid",
    brimYarn: "background",
    crownStyle: "paired",
    crownStartOffset: 3,
  } as const;
  const hat = createGarmentChart(plan, 6, 18, 22, 30);
  const crown = hatCrownChart(24, plan);
  const colours = crown.map((round) => round.map(() => "background"));
  colours[0][crown[0].length - 1] = "ink";
  colours[0][crown[0].length - 2] = "accent";
  hat.garment!.crownColours = colours;
  const tab = newChartTab(hat, "shifted-crown");
  tab.knitProgress.row = 26; // Last body round.
  await page.addInitScript(
    ({ key, workspace }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(workspace));
      localStorage.setItem("knitplot-tutorial-v1", "seen");
    },
    { key: STORAGE_KEY, workspace: workspaceSave([tab], tab.id) },
  );
  await page.goto("/");
  await expect(
    page.getByRole("tab", { name: "Untitled hat", selected: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Knit mode", exact: true }).click();
  const mode = page.getByRole("dialog", { name: "Knit mode" });
  const note = mode.getByText(/Before Crown Round 1, knit 3 stitches in MC/);
  await expect(note).toHaveCount(0);
  await mode.getByRole("button", { name: "Next round", exact: true }).click();
  await expect(note).toBeVisible();
  const seq = mode.locator('[aria-label="Current row colour sequence"] > span');
  await expect(seq.first()).toHaveText("CC1 1");
  await expect(seq.nth(1)).toHaveText(/ssk\s*\(CC2\)/i);
  await mode.getByRole("button", { name: "Next step", exact: true }).click();
  await expect(mode.locator(".knit-current-step")).toContainText("CC1");
  await mode.getByRole("button", { name: "Next step", exact: true }).click();
  await expect(mode.locator(".knit-current-step")).toContainText(
    /ssk\s*\(CC2\)/i,
  );
  await expect
    .poll(() =>
      page.evaluate(
        ({ key, id }) => {
          const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
          return saved.tabs?.find((tab: { id: string }) => tab.id === id)
            ?.knitProgress?.stitch;
        },
        { key: STORAGE_KEY, id: tab.id },
      ),
    )
    .toBe(2);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Knit mode", exact: true }).click();
  await expect(mode.locator(".knit-current-step")).toContainText(
    /ssk\s*\(CC2\)/i,
  );
});

for (const [studio, planName] of [
  ["hat", "Plan your hat"],
  ["sock", "Plan your socks"],
]) {
  test(`From image opens a separate motif chart in the ${studio} studio`, async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem("knitplot-tutorial-v1", "seen"),
    );
    await page.goto(`/?studio=${studio}`);
    await page
      .getByRole("dialog", { name: planName })
      .getByRole("button", { name: "Open chart" })
      .click();
    const original = page.locator(".chart-tab-select[aria-selected='true']");
    const name = (await original.textContent())!.trim();
    const image = await sharp({
      create: { width: 12, height: 12, channels: 3, background: "#95754c" },
    })
      .png()
      .toBuffer();
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "From image", exact: true }).click();
    await (
      await chooser
    ).setFiles({ name: "motif.png", mimeType: "image/png", buffer: image });
    const importer = page.getByRole("dialog", { name: "Import image" });
    await expect(importer.getByText(/opens in a new tab/)).toBeVisible();
    await importer.getByRole("button", { name: "Create chart" }).click();
    await expect(
      page.getByRole("tab", { name: "Image chart", selected: true }),
    ).toBeVisible();
    await page.getByRole("tab", { name, exact: true }).click();
    if (studio === "sock") {
      await page
        .getByRole("button", { name: "Instructions", exact: true })
        .click();
      const instructions = page.getByRole("dialog", { name: "Instructions" });
      await expect(
        instructions.getByRole("heading", { name: "Colour key" }),
      ).toBeVisible();
      await expect(
        instructions.getByRole("heading", { name: "Toe", exact: true }),
      ).toBeVisible();
      await expect(instructions.getByText(/Materials:/)).toHaveCount(0);
    }
  });
}

async function expectStableBrimBrightness(page: Page, brimStitch: string) {
  test.setTimeout(45_000);
  await page.addInitScript(() =>
    localStorage.setItem("knitplot-tutorial-v1", "seen"),
  );
  await page.goto("/?studio=hat");
  const setup = page.getByRole("dialog", { name: "Plan your hat" });
  await setup.getByLabel("Brim stitch").selectOption(brimStitch);
  await setup.getByRole("button", { name: "Open chart" }).click();
  await page.getByRole("combobox", { name: "Brim yarn" }).selectOption("ink");
  await page.getByLabel("Fold brim up").check();
  await page.getByRole("button", { name: "Refresh preview" }).click();
  const canvas = page.getByRole("img", {
    name: "Rotatable knitted hat preview",
  });
  await expect(canvas).toHaveAttribute("data-orbit-state", "ready", {
    timeout: 20_000,
  });
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const x = box.x + box.width * 0.6;
  const y = box.y + box.height * 0.4;
  const brimBrightness = () =>
    canvas.evaluate((el: HTMLCanvasElement) => {
      const { width, height } = el;
      const { data } = el.getContext("2d")!.getImageData(0, 0, width, height);
      let sum = 0;
      let samples = 0;
      // Sample only the interior of the cream band, excluding its lip and
      // silhouette so subpixel differences in the two projections don't count.
      for (let x = Math.floor(width * 0.38); x < width * 0.62; x++) {
        const pale = [];
        for (let y = Math.floor(height * 0.5); y < height; y++) {
          const i = (y * width + x) * 4;
          if (data[i + 3] === 255 && data[i] > 130) pale.push(i);
        }
        const edge = Math.floor(pale.length * 0.2);
        for (const i of pale.slice(edge, pale.length - edge)) {
          sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
          samples++;
        }
      }
      return { brightness: sum / samples, samples };
    });

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 60, y + 18, { steps: 6 });
  await expect(canvas).toHaveAttribute("data-render-quality", "orbit");
  const moving = await brimBrightness();
  await page.mouse.up();
  await expect(canvas).toHaveAttribute("data-render-quality", "full");
  const settled = await brimBrightness();
  expect(Math.min(moving.samples, settled.samples)).toBeGreaterThan(1000);
  expect(Math.abs(moving.brightness - settled.brightness)).toBeLessThan(4);
}

test("a pale folded ribbed brim keeps its brightness while the hat rotates", async ({
  page,
}) => {
  await expectStableBrimBrightness(page, "2x2");
});

test("a pale folded stockinette brim keeps its brightness while the hat rotates", async ({
  page,
}) => {
  await expectStableBrimBrightness(page, "stockinette");
});

test("the hat can switch yarn textures without moving the camera", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("knitplot-tutorial-v1", "seen"),
  );
  await page.goto("/?studio=hat");
  await page
    .getByRole("dialog", { name: "Plan your hat" })
    .getByRole("button", { name: "Open chart" })
    .click();
  const canvas = page.getByRole("img", {
    name: "Rotatable knitted hat preview",
  });
  const texture = page.getByLabel("Yarn texture");
  const rotation = page.getByLabel("Rotate hat");
  const image = () =>
    canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL());
  await expect(canvas).toHaveAttribute("data-preview-state", "ready");
  const angle = await rotation.inputValue();
  const wool = await image();
  await texture.selectOption("mohair");
  await expect(canvas).toHaveAttribute("data-preview-state", "ready");
  await expect.poll(image).not.toBe(wool);
  const mohair = await image();
  await texture.selectOption("wool");
  await expect(canvas).toHaveAttribute("data-preview-state", "ready");
  await expect.poll(image).not.toBe(mohair);
  expect(await image()).toBe(wool);
  await expect(rotation).toHaveValue(angle);
});

test("filling a hat crown colours decrease stitches in the knitted preview", async ({
  page,
}, testInfo) => {
  const hat = createGarmentChart(
    {
      kind: "hat",
      repeats: 8,
      brim: "solid",
      brimYarn: "accent",
      brimRib: "2x2",
      trimRounds: 14,
      footLength: 24,
      heel: "short-row",
      crownStyle: "centred",
    },
    14,
    36,
    22,
    30,
  );
  hat.cells.forEach((row) => row.fill("accent"));
  const swatches = ["#075446", "#c0e5d9", "#075446"];
  hat.palette.forEach((entry, i) => (entry.hex = swatches[i]));
  const tab = newChartTab(hat, "hat");
  await page.addInitScript(
    ({ key, saved }) => {
      localStorage.setItem(key, saved);
      localStorage.setItem("knitplot-tutorial-v1", "seen");
    },
    { key: STORAGE_KEY, saved: JSON.stringify(workspaceSave([tab], tab.id)) },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Whole hat", exact: true }).click();
  const chart = page.getByRole("img", {
    name: /^Hat chart: brim, body and crown/,
  });
  const preview = page.getByRole("img", {
    name: "Rotatable knitted hat preview",
  });
  await expect(preview).toHaveAttribute("data-preview-state", "ready");
  const readPixels = () =>
    preview.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const before = await readPixels();
  const grid = hatUnifiedChart(hat)!;
  const row = grid.crownRows - 1;
  const col = grid.document.stitchActions![row].indexOf("knit");
  await page.getByRole("button", { name: "Use Colour 1", exact: true }).click();
  await page.getByRole("button", { name: "Fill", exact: true }).click();
  await chart
    .locator("g")
    .first()
    .locator("rect")
    .nth(row * grid.document.width + col)
    .click();
  const savedColours = () =>
    page.evaluate((key) => {
      const state = JSON.parse(localStorage.getItem(key) ?? "{}");
      const chart = state.tabs.find(
        (item: { id: string }) => item.id === state.activeTabId,
      ).document as ChartDocument;
      return chart.garment?.crownColours;
    }, STORAGE_KEY);
  await expect
    .poll(savedColours)
    .toEqual(
      grid.plan.counts.slice(1).map((count) => Array(count).fill("ink")),
    );
  await expect.poll(readPixels, { timeout: 15_000 }).not.toEqual(before);
  await preview.screenshot({
    path: testInfo.outputPath("recoloured-crown.png"),
  });
});

test("hat plan, unified chart, decrease moves and two-axis preview work together", async ({
  page,
}, testInfo) => {
  test.setTimeout(65_000);
  await page.addInitScript(() =>
    localStorage.setItem("knitplot-tutorial-v1", "seen"),
  );
  await page.goto("/?studio=hat");
  const setup = page.getByRole("dialog", { name: "Plan your hat" });
  await setup.getByLabel("Crown decreases").selectOption("centred");
  await setup.getByRole("button", { name: "Open chart" }).click();
  const chart = page.getByRole("img", {
    name: /^Hat chart: brim, body and crown/,
  });
  const canvas = page.getByRole("img", {
    name: "Rotatable knitted hat preview",
  });
  await expect(chart).toHaveCount(1);
  await expect(canvas).toHaveAttribute("data-preview-state", "ready");
  await expect(page.getByText("Chart size", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Use Background", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit hat plan" }).click();
  const planDialog = page.getByRole("dialog", { name: "Edit hat plan" });
  await expect(planDialog.getByLabel("Crown decreases")).toHaveValue("centred");
  await planDialog.getByRole("button", { name: "Apply hat plan" }).click();
  await page
    .getByRole("combobox", { name: "Brim yarn" })
    .selectOption("background");

  const current = () =>
    page.evaluate((key) => {
      const state = JSON.parse(localStorage.getItem(key) ?? "{}");
      return state.tabs?.find(
        (item: { id: string }) => item.id === state.activeTabId,
      )?.document as ChartDocument | undefined;
    }, STORAGE_KEY);
  await expect
    .poll(async () => (await current())?.garment?.brimYarn)
    .toBe("background");
  await expect(
    page.getByRole("button", { name: "Crown", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Edit crown shaping", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("checkbox", { name: "Upside down", exact: true }),
  ).toHaveCount(0);
  const repeat = page.getByRole("combobox", {
    name: "Viewing repeat",
    exact: true,
  });
  const drawView = page.getByRole("group", { name: "Hat drawing view" });
  await drawView.getByRole("button", { name: "Whole hat" }).click();
  await expect(chart).toHaveAttribute("aria-label", /112 stitch/);
  await expect(repeat).toHaveCount(0);
  await drawView.getByRole("button", { name: "One repeat" }).click();
  await repeat.selectOption("2");
  await expect(repeat).toHaveValue("2");
  await repeat.selectOption("0");
  const grid = hatUnifiedChart((await current())!, 0)!;
  const width = grid.document.width;
  await expect(chart).toHaveAttribute(
    "aria-label",
    new RegExp(width + " stitch"),
  );
  await expect(page.locator(".chart-stack--side-preview")).toHaveCSS(
    "display",
    "grid",
  );
  await expectSideBySidePanels(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: testInfo.outputPath("hat-chart-compact-toolbar.png"),
  });
  const chartZoom = page.getByRole("group", {
    name: "Chart zoom",
    exact: true,
  });
  const chartSize = (await chart.boundingBox())!.width;
  const previewSize = (await canvas.boundingBox())!.width;
  await chartZoom.getByRole("button", { name: "Zoom in", exact: true }).click();
  await expect
    .poll(async () => (await chart.boundingBox())!.width)
    .toBeGreaterThan(chartSize);
  expect((await canvas.boundingBox())!.width).toBeCloseTo(previewSize, 0);
  await expect(
    page.getByRole("button", { name: "Reset knitted preview zoom (100%)" }),
  ).toBeDisabled();
  await chartZoom
    .getByRole("button", { name: "Reset chart zoom (150%)" })
    .click();
  await expect
    .poll(async () => (await chart.boundingBox())!.width)
    .toBeCloseTo(chartSize, 0);
  const rect = (r: number, c: number) =>
    chart
      .locator("g")
      .first()
      .locator("rect")
      .nth(r * width + c);
  const round1 = grid.crownRows - 1;
  const round2 = grid.crownRows - 2;
  const column = grid.document.stitchActions![round1].lastIndexOf("cdd");
  await page
    .getByRole("button", { name: "Move decrease", exact: true })
    .click();
  await rect(round1, column).click();
  await expect(
    page.getByRole("status").filter({ hasText: /Moving crown round 1/ }),
  ).toBeVisible();
  await rect(round2, column).click();
  await expect
    .poll(async () => (await current())?.garment?.crownDecreaseRounds?.[0])
    .toBe(2);
  const preview = () =>
    canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
  const blank = await preview();
  await page.getByRole("button", { name: "Use Colour 1", exact: true }).click();
  await rect(round2, column).click();
  const ink = async () =>
    (await current())?.garment?.crownColours?.[1]?.filter(
      (yarn) => yarn === "ink",
    ).length ?? 0;
  await expect.poll(ink).toBe(1);
  await page.getByRole("combobox", { name: "Edit crown" }).selectOption("all");
  const active = hatUnifiedChart((await current())!)!;
  const alternate = active.source[round2]
    .slice(0, width)
    .findIndex((target, c) => target && c !== column);
  const activeMatches = active.source[round2].filter(
    (target, c) => target && c % width === alternate,
  ).length;
  await rect(round2, alternate).click();
  expect(activeMatches).toBeGreaterThan(1);
  await expect.poll(ink).toBe(1 + activeMatches);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect.poll(ink).toBe(1);
  await page.getByRole("button", { name: "Refresh preview" }).click();
  await expect.poll(preview, { timeout: 10_000 }).not.toEqual(blank);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect.poll(ink).toBe(0);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect.poll(ink).toBe(1);

  await page.getByRole("button", { name: "Instructions", exact: true }).click();
  const instructions = page.getByRole("dialog", { name: "Instructions" });
  await expect(
    instructions.getByRole("heading", { name: "Colour key" }),
  ).toBeVisible();
  await expect(instructions.getByText(/Materials:/)).toHaveCount(0);
  const crownRounds = instructions.getByRole("list", {
    name: "Written crown rounds",
  });
  await expect(crownRounds.getByRole("listitem").first()).toContainText(
    "No decreases",
  );
  await expect(crownRounds.getByRole("listitem").nth(1)).toContainText("CDD");
  await expect(crownRounds.getByRole("listitem").nth(1)).toContainText("(CC1)");
  await page.getByRole("button", { name: "Close instructions" }).click();
  await page.goto("/");
  await expect.poll(ink).toBe(1);
  await expect(canvas).toHaveAttribute("data-preview-state", "ready");
  const beforeOrbit = await preview();
  await expect(canvas).toHaveAttribute("data-orbit-state", "ready", {
    timeout: 20_000,
  });
  const baseWidth = (await canvas.boundingBox())!.width;
  const zoom = page.getByRole("group", { name: "Knitted preview zoom" });
  const plus = zoom.getByRole("button", { name: "Zoom in knitted preview" });
  await plus.click();
  await plus.click();
  await expect(zoom.getByRole("button", { name: /Reset.*150%/ })).toBeEnabled();
  expect((await canvas.boundingBox())!.width).toBeCloseTo(baseWidth * 1.5, 0);
  expect(await preview()).toBe(beforeOrbit);
  const viewport = page.getByRole("region", {
    name: "Scrollable knitted preview",
  });
  const pan = page.getByRole("button", { name: "Pan", exact: true });
  await pan.click();
  await viewport.scrollIntoViewIfNeeded();
  const pane = (await viewport.boundingBox())!;
  const paneX = pane.x + pane.width / 2;
  const paneY = pane.y + pane.height / 2;
  const beforePan = await viewport.evaluate((el) => el.scrollLeft);
  await page.mouse.move(paneX, paneY);
  await page.mouse.down();
  await page.mouse.move(paneX - 25, paneY);
  await page.mouse.up();
  await expect
    .poll(() => viewport.evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(beforePan);
  await expect(page.getByRole("slider", { name: "Rotate hat" })).toHaveValue(
    "0",
  );
  await pan.click();
  await viewport.scrollIntoViewIfNeeded();
  const box = (await viewport.boundingBox())!;
  const x = box.x + box.width * 0.6;
  const y = box.y + box.height * 0.32;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(canvas).toHaveCSS("cursor", "grab");
  expect(await preview()).toBe(beforeOrbit);
  await page.mouse.move(x - 68, y + 45, { steps: 8 });
  await expect(canvas).toHaveCSS("cursor", "grabbing");
  await expect(canvas).toHaveAttribute("data-render-quality", "orbit");
  await expect(canvas).toHaveAttribute("width", "672");
  await expect.poll(preview, { timeout: 10_000 }).not.toEqual(beforeOrbit);
  await canvas.screenshot({ path: testInfo.outputPath("hat-moving.png") });
  await page.mouse.up();
  await expect(canvas).toHaveAttribute("data-render-quality", "full");
  await canvas.screenshot({ path: testInfo.outputPath("hat-settled.png") });
  await zoom.getByRole("button", { name: /Reset.*150%/ }).click();
  await expect(viewport).toHaveCount(0);
  await expect(page.getByRole("slider", { name: "Tilt view" })).not.toHaveValue(
    "13",
  );
  await expect(
    page.getByRole("slider", { name: "Rotate hat" }),
  ).not.toHaveValue("0");
  await expect.poll(preview, { timeout: 10_000 }).not.toEqual(beforeOrbit);
  const angled = await preview();
  const tilt = page.getByRole("slider", { name: "Tilt view" });
  await tilt.press("End");
  await expect(tilt).toHaveValue("90");
  await expect.poll(preview, { timeout: 10_000 }).not.toEqual(angled);
  const overhead = testInfo.outputPath("hat-overhead.png");
  await canvas.screenshot({ path: overhead });
  await testInfo.attach("hat-overhead", {
    path: overhead,
    contentType: "image/png",
  });
  const capture = testInfo.outputPath("unified-hat-studio.png");
  await page.screenshot({ path: capture });
  await testInfo.attach("unified-hat-studio", {
    path: capture,
    contentType: "image/png",
  });
});

test("tall narrow plain charts and yoke repeats fit beside the preview and stack on mobile", async ({
  page,
}, testInfo) => {
  test.setTimeout(65_000);
  const tall = newChartTab(
    {
      ...defaultDocument,
      width: 8,
      height: 80,
      guides: { ...defaultDocument.guides, repeatWidth: 8, repeatHeight: 80 },
      cells: Array.from({ length: 80 }, () =>
        Array(8).fill(defaultDocument.palette[0].id),
      ),
    },
    "tall-chart",
  );
  const yoke = newChartTab(
    yokeDocument(makeYokeFixture({ repeats: 24 }), "Narrow yoke"),
    "narrow-yoke",
  );
  await page.addInitScript(
    ({ key, workspace }) => {
      localStorage.setItem("knitplot-tutorial-v1", "seen");
      localStorage.setItem(key, JSON.stringify(workspace));
    },
    { key: STORAGE_KEY, workspace: workspaceSave([tall, yoke], tall.id) },
  );
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto("/");
  const stack = page.locator(".chart-stack--side-preview");
  await expect(stack).toHaveCSS("display", "grid");
  const fitsFrame = (selector: string) =>
    page.locator(selector).evaluate((el) => {
      const frame = el.closest(".chart-frame, .yoke-canvas-scroll")!;
      return el.getBoundingClientRect().height <= frame.clientHeight + 1;
    });
  await expect
    .poll(() => fitsFrame(".chart-frame-compact .chart-svg"))
    .toBe(true);
  const swatch = page.getByRole("img", {
    name: "Photographic knitted fabric preview",
  });
  await expectPreviewZoom(page, swatch);
  await page.getByRole("tab", { name: "Narrow yoke" }).click();
  await page.setViewportSize({ width: 1317, height: 677 });
  await expectSideBySidePanels(page);
  const chartView = page.getByRole("button", {
    name: "Standard chart",
    exact: true,
  });
  const repeatPicker = page.getByRole("combobox", {
    name: "Viewing repeat",
    exact: true,
  });
  expect(
    Math.abs(
      (await chartView.boundingBox())!.y -
        (await repeatPicker.boundingBox())!.y,
    ),
  ).toBeLessThan(5);
  await expect(swatch).toHaveAttribute("data-preview-state", "ready");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: testInfo.outputPath("yoke-compact-editor.png"),
  });
  await page.getByRole("button", { name: "One repeat", exact: true }).click();
  await expect(stack).toHaveCSS("display", "grid");
  await expect
    .poll(() => fitsFrame(".yoke-canvas-navigable canvas"))
    .toBe(true);
  await expectSideBySidePanels(page);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(stack).toHaveCSS("display", "flex");
  await page
    .getByRole("combobox", { name: "View", exact: true })
    .selectOption("sweater");
  await expectPreviewZoom(page, swatch);
});

test("sock preview zoom also works on the sock and swatch views", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("knitplot-tutorial-v1", "seen"),
  );
  await page.goto("/?studio=sock");
  await page
    .getByRole("dialog", { name: "Plan your socks" })
    .getByRole("button", { name: "Open chart" })
    .click();
  await expectPreviewZoom(
    page,
    page.getByRole("img", { name: "Knitted sock preview" }),
  );
  await page
    .getByRole("combobox", { name: "View", exact: true })
    .selectOption("repeat");
  await expectPreviewZoom(
    page,
    page.getByRole("img", { name: "Photographic knitted fabric preview" }),
  );
});

async function expectPreviewZoom(
  page: import("@playwright/test").Page,
  canvas: import("@playwright/test").Locator,
) {
  await expect(canvas).toHaveAttribute("data-preview-state", "ready");
  const zoom = page.getByRole("group", { name: "Knitted preview zoom" });
  const chartWidth = await page
    .locator(".chart-editor-drawing")
    .evaluate((el) => el.clientWidth);
  const original = (await canvas.boundingBox())!.width;
  const pixels = () =>
    canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL());
  const before = await pixels();
  await zoom.getByRole("button", { name: "Zoom in knitted preview" }).click();
  await expect
    .poll(async () => (await canvas.boundingBox())!.width)
    .toBeGreaterThan(original * 1.24);
  expect(await pixels()).toBe(before);
  expect(
    await page
      .locator(".chart-editor-drawing")
      .evaluate((el) => el.clientWidth),
  ).toBe(chartWidth);
  await zoom.getByRole("button", { name: /Reset.*125%/ }).click();
  await expect
    .poll(async () => (await canvas.boundingBox())!.width)
    .toBeCloseTo(original, 0);
}

test("the hat still rotates if hardware rendering is unavailable", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("knitplot-tutorial-v1", "seen");
    const getContext = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value(this: HTMLCanvasElement, type: string, options?: unknown) {
        return type === "webgl"
          ? null
          : Reflect.apply(getContext, this, [type, options]);
      },
    });
  });
  await page.goto("/?studio=hat");
  await page
    .getByRole("dialog", { name: "Plan your hat" })
    .getByRole("button", { name: "Open chart" })
    .click();
  const canvas = page.getByRole("img", {
    name: "Rotatable knitted hat preview",
  });
  await expect(canvas).toHaveAttribute("data-render-quality", "full");
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 3;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 35, y + 20);
  await expect(canvas).toHaveAttribute("data-render-quality", "moving");
  await page.mouse.up();
  await expect(canvas).toHaveAttribute("data-render-quality", "full");
});

async function expectSideBySidePanels(page: import("@playwright/test").Page) {
  const stack = page.locator(".chart-stack--side-preview");
  await expect(
    stack
      .locator(".chart-editor-controls")
      .getByRole("group", { name: "Chart zoom", exact: true }),
  ).toHaveCount(0);
  await expect(
    stack
      .locator(".chart-editor-drawing")
      .getByRole("group", { name: "Chart zoom", exact: true }),
  ).toBeVisible();
  await expect(
    stack
      .locator(".preview")
      .getByRole("group", { name: "Knitted preview zoom", exact: true }),
  ).toBeVisible();
  const measurement = await page
    .locator(".chart-stack--side-preview")
    .evaluate((stack) => {
      const box = (selector: string) =>
        stack.querySelector(selector)!.getBoundingClientRect();
      const controls = box(".chart-editor-controls");
      const editor = box(".editor");
      const preview = box(".preview");
      return {
        contained:
          controls.left >= editor.left && controls.right <= editor.right,
        aligned:
          Math.abs(editor.top - preview.top) < 1 &&
          preview.left >= editor.right,
      };
    });
  expect(measurement).toEqual({ contained: true, aligned: true });
  await expect
    .poll(() =>
      stack.evaluate((root) => {
        const top = (selector: string) =>
          root.querySelector(selector)!.getBoundingClientRect().top;
        return Math.abs(
          top(".chart-paint-stage") - top(".preview-zoom-viewport"),
        );
      }),
    )
    .toBeLessThan(2);
}
