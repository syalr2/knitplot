import { expect, test } from "@playwright/test";
import { defaultDocument, type ChartDocument } from "../lib/chart";
import {
  createGarmentChart,
  type GarmentSettings,
} from "../lib/garment-studio";
import { newChartTab, STORAGE_KEY, workspaceSave } from "../lib/workspace";
import { yokeDocument } from "../lib/yoke-document";
import { makeYokeFixture } from "../lib/yoke-test-fixtures";

function garments(kind: GarmentSettings["kind"]) {
  const hat = kind === "hat";
  return createGarmentChart(
    {
      kind,
      repeats: 8,
      brim: hat ? "solid" : "none",
      brimYarn: "accent",
      trimRounds: 15,
      footLength: 24,
      heel: "short-row",
      heelYarn: "#367358",
      toeYarn: "ink",
      cuffYarn: "accent",
    },
    hat ? 14 : 8,
    hat ? 38 : 66,
    hat ? 22 : 32,
    hat ? 30 : 44,
  );
}

const chart: ChartDocument = {
  ...defaultDocument,
  name: "Plain chart",
  stitchPalette: ["purl", "no-stitch"],
  stitchColors: { purl: "#c86f52" },
  palette: defaultDocument.palette.map((colour, i) =>
    i === 2 ? { ...colour, name: "Deep terracotta wool" } : colour,
  ),
};
const sock = garments("sock");
sock.stitchPalette = ["purl"];
sock.cells[12][0] = "ink";
const tabs = [
  chart,
  yokeDocument(makeYokeFixture(), "Circular yoke"),
  sock,
  garments("hat"),
].map((document, i) => newChartTab(document, `sidebar-${i}`));

test("all studio sidebar sections can be expanded and reviewed together", async ({
  page,
}, testInfo) => {
  test.setTimeout(65_000);
  await page.setViewportSize({ width: 1317, height: 960 });
  await page.addInitScript(
    ({ key, workspace }) => {
      localStorage.setItem("knitplot-tutorial-v1", "seen");
      localStorage.setItem(key, JSON.stringify(workspace));
    },
    { key: STORAGE_KEY, workspace: workspaceSave(tabs, tabs[0].id) },
  );
  await page.goto("/");
  for (const tab of tabs) {
    await page
      .getByRole("tab", { name: tab.document.name, exact: true })
      .click();
    const sidebar = page.locator(".sidebar");
    await expect(sidebar).toBeVisible();
    const sections = sidebar.locator("details.settings-group");
    for (const section of await sections.all()) {
      if (!(await section.evaluate((el: HTMLDetailsElement) => el.open)))
        await section.locator("summary").click();
    }
    await expect(
      sidebar.locator("details.settings-group:not([open])"),
    ).toHaveCount(0);
    const alignment = await sidebar.evaluate((root) => {
      const inside = (elements: NodeListOf<Element>) => {
        const outer = root.getBoundingClientRect();
        return [...elements].every((el) => {
          const box = el.getBoundingClientRect();
          return box.left >= outer.left && box.right <= outer.right;
        });
      };
      const actions = root.querySelectorAll(".sidebar-action");
      const heights = [
        ...root.querySelectorAll(
          ".sidebar-action, .settings-content select, .settings-content input[type=number]",
        ),
      ].map((el) => el.getBoundingClientRect().height);
      return {
        actions: actions.length,
        aligned: inside(actions),
        heightVariety: [...new Set(heights)],
      };
    });
    expect(alignment.actions).toBeGreaterThan(1);
    expect(alignment.aligned).toBe(true);
    expect(alignment.heightVariety).toEqual([34]);
    await sidebar.screenshot({
      path: testInfo.outputPath(`${tab.id}.png`),
      animations: "disabled",
    });
    const picker = sidebar.getByLabel("Change colour 1", { exact: true });
    const original = await picker.inputValue();
    await picker.focus();
    await expect(picker).toBeFocused();
    await picker.fill("#a1b2c3");
    await expect(sidebar.getByText("#A1B2C3", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(picker).toHaveValue(original);
    if (tab.document.garment?.kind === "sock") {
      await sidebar
        .getByRole("button", { name: "Edit custom heel colour" })
        .click();
      const dialog = page.getByRole("dialog", { name: "Custom heel colour" });
      await expect(dialog.getByLabel("Hex code")).toHaveValue("#367358");
      await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    }
  }
  await page.setViewportSize({ width: 390, height: 800 });
  const colours = page.locator(".sidebar details").first();
  await colours.locator("summary").press("Enter");
  await expect(colours).not.toHaveAttribute("open", "");
  await colours.locator("summary").press("Enter");
  await expect(colours).toHaveAttribute("open", "");
  await expect(colours.getByRole("button", { name: "Add colour" })).toHaveCSS(
    "min-height",
    "38px",
  );
  await page.locator(".sidebar").screenshot({
    path: testInfo.outputPath("hat-mobile.png"),
    animations: "disabled",
  });
});
