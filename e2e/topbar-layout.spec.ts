import { expect, test } from "@playwright/test";
import { createCells, defaultDocument } from "../lib/chart";
import {
  MAX_CHART_TABS,
  newChartTab,
  STORAGE_KEY,
  workspaceSave,
} from "../lib/workspace";

const names = [
  "North Star",
  "Harbour × North Star",
  "Winter hat colours",
  "My long weekend project",
  "Blue Spruce",
  "October mitts",
  "Colourwork swatch",
  "Holding two strands together",
];
const tabs = names.map((name, i) =>
  newChartTab({ ...defaultDocument, name }, `topbar-${i}`),
);

test("the top bar fits with every chart tab open", async ({
  page,
}, testInfo) => {
  test.setTimeout(65_000);
  await page.addInitScript(
    ({ key, workspace }) => {
      localStorage.setItem("knitplot-tutorial-v1", "seen");
      localStorage.setItem(key, JSON.stringify(workspace));
    },
    { key: STORAGE_KEY, workspace: workspaceSave(tabs, tabs.at(-1)!.id) },
  );
  await page.setViewportSize({ width: 1317, height: 677 });
  await page.goto("/");
  const strip = page.getByRole("tablist", { name: "Open charts" });
  await expect(strip.getByRole("tab")).toHaveCount(MAX_CHART_TABS);
  const active = () => strip.getByRole("tab", { selected: true });
  await expect(strip.locator(".chart-tab.active")).toHaveCSS(
    "box-shadow",
    "none",
  );
  const fits = () =>
    active().evaluate((tab) => {
      const strip = tab.closest('[role="tablist"]')!.getBoundingClientRect();
      const bounds = tab.parentElement!.getBoundingClientRect();
      return bounds.left >= strip.left - 1 && bounds.right <= strip.right + 1;
    });
  const screen = page.locator(".topbar, .chart-tabs-bar");
  for (const width of [1317, 390, 320]) {
    await page.setViewportSize({ width, height: 677 });
    await expect.poll(fits).toBe(true);
    const heights = await page.locator(".topbar").evaluate((topbar) => {
      if (topbar.scrollWidth > topbar.clientWidth + 1) return [0];
      return [
        ...new Set(
          [
            ...topbar.querySelectorAll(
              ".workflow-actions > button, .file-actions > a, .file-actions > .file-menu > button, .help-button",
            ),
          ].map((action) => action.getBoundingClientRect().height),
        ),
      ];
    });
    expect(heights).toEqual([36]);
    await page.evaluate(() => window.scrollTo(0, 0));
    const first = (await screen.first().boundingBox())!;
    const last = (await screen.last().boundingBox())!;
    await page.screenshot({
      clip: {
        x: Math.max(0, Math.floor(first.x)),
        y: Math.max(0, Math.floor(first.y)),
        width: Math.floor(first.width),
        height: Math.ceil(last.y + last.height - first.y),
      },
      path: testInfo.outputPath(`topbar-${width}.png`),
    });
  }
  await page.getByRole("button", { name: /Jump to an open chart/ }).click();
  const menu = page.getByRole("group", { name: "Jump to chart" });
  await expect(menu.getByRole("button")).toHaveCount(MAX_CHART_TABS);
  await expect(
    menu.getByRole("button", { name: names.at(-1)! }),
  ).toHaveAttribute("aria-current", "true");
  await menu.getByRole("button", { name: names[0], exact: true }).click();
  await expect(menu).toHaveCount(0);
  await expect(active()).toHaveText(names[0]);
  await expect.poll(fits).toBe(true);
  await active().press("End");
  await expect(active()).toHaveText(names.at(-1)!);
  await expect.poll(fits).toBe(true);
});

test("chart editing and preview controls are consistent and scoped to their own panels", async ({
  page,
}, testInfo) => {
  test.setTimeout(65_000);
  const width = 8;
  const height = 62;
  const tab = newChartTab(
    {
      ...defaultDocument,
      name: "Narrow repeat",
      width,
      height,
      cells: createCells(width, height, "background"),
      guides: {
        ...defaultDocument.guides,
        repeatWidth: width,
        repeatHeight: height,
      },
    },
    "toolbar-repeat",
  );
  await page.addInitScript(
    ({ key, workspace }) => {
      localStorage.setItem("knitplot-tutorial-v1", "seen");
      localStorage.setItem(key, JSON.stringify(workspace));
    },
    { key: STORAGE_KEY, workspace: workspaceSave([tab], tab.id) },
  );
  await page.setViewportSize({ width: 1317, height: 800 });
  await page.goto("/");
  const editor = page.locator(".editor");
  const draw = editor.getByRole("button", { name: "Draw", exact: true });
  const clear = editor.getByRole("button", { name: "Clear", exact: true });
  await expect(draw).toHaveCSS("min-height", "34px");
  const toolPosition = (await clear.boundingBox())!;
  await editor.getByRole("button", { name: "Select", exact: true }).click();
  await editor.getByRole("button", { name: "Area", exact: true }).click();
  await editor.locator(".chart-svg > g:first-child > rect").first().click();
  const selection = editor.getByRole("group", { name: "Selection actions" });
  await expect(
    selection.getByRole("button", { name: "Copy", exact: true }),
  ).toHaveCSS("min-height", "34px");
  expect((await clear.boundingBox())!.x).toBeCloseTo(toolPosition.x, 1);
  const preview = page.locator(".preview");
  await expect(
    preview.getByRole("button", { name: "Refresh preview" }),
  ).toHaveCSS("min-height", "34px");
  await expect(
    preview.getByRole("button", { name: "Share preview" }),
  ).toHaveCSS("min-height", "34px");
  await expect(
    preview.getByRole("button", { name: "Zoom in knitted preview" }),
  ).toHaveCSS("min-height", "34px");
  await expect(
    editor.getByRole("button", { name: "Zoom in", exact: true }),
  ).toHaveCSS("min-height", "34px");
  await selection.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(
    selection.getByRole("button", { name: "Paste", exact: true }),
  ).toBeEnabled();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: testInfo.outputPath("chart-and-preview-controls.png"),
  });
  await draw.click();
  await editor.getByRole("button", { name: "Zoom in", exact: true }).click();
  await editor.getByRole("button", { name: "Zoom in", exact: true }).click();
  const grid = editor.locator(".chart-frame");
  await grid.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect
    .poll(() => grid.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0);
  const yarn = page
    .locator(".sidebar")
    .getByRole("button", { name: "Use colour 2", exact: true });
  const pageOffset = await page.evaluate(() => window.scrollY);
  await expect(yarn).toBeInViewport();
  await yarn.click();
  expect(await page.evaluate(() => window.scrollY)).toBe(pageOffset);
  const cell = editor.locator(".chart-svg > g:first-child > rect").last();
  await cell.click();
  await expect(cell).toHaveAttribute("fill", "#334c44");
});
