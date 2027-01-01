import {
  MAX_CHART_ROWS,
  MAX_CHART_STITCHES,
  visibleStitchSpan,
  type ChartDocument,
  type StitchAction,
} from "./chart";

export type ChartLineEdit = {
  axis: "row" | "column";
  // Match the chart labels: rows count from the bottom, columns from the left.
  number: number;
  operation: "remove" | "before" | "after";
};

export function editChartLine(chart: ChartDocument, edit: ChartLineEdit) {
  const { axis, number, operation } = edit;
  const isRow = axis === "row";
  const length = isRow ? chart.height : chart.width;
  const max = isRow ? MAX_CHART_ROWS : MAX_CHART_STITCHES;
  const remove = operation === "remove";
  if (chart.yoke || chart.garment)
    throw new Error("Change the dimensions in the garment plan.");
  if (!Number.isInteger(number) || number < 1 || number > length)
    throw new Error(`Enter a ${axis} number from 1 to ${length}.`);
  if (remove && length === 1)
    throw new Error(`The chart must have at least one ${axis}.`);
  if (!remove && length >= max)
    throw new Error(`This chart already has the maximum of ${max} ${axis}s.`);

  const index =
    (isRow ? length - number : number - 1) + (operation === "after" ? 1 : 0);
  if (
    !isRow &&
    chart.stitchActions?.some((row) =>
      row.some((_, anchor) => {
        const span = visibleStitchSpan(row, anchor);
        return (
          span > 1 &&
          index < anchor + span &&
          (remove ? index >= anchor : index > anchor)
        );
      }),
    )
  ) {
    throw new Error(
      "That would split a cable or twist. Choose a different column.",
    );
  }

  const delta = remove ? -1 : 1;
  const width = chart.width + (isRow ? 0 : delta);
  const height = chart.height + (isRow ? delta : 0);
  function splice<T>(values: T[], blank: () => T) {
    const next = values.slice();
    if (remove) next.splice(index, 1);
    else next.splice(index, 0, blank());
    return next;
  }
  function editLayer<T>(grid: T[][], blank: T) {
    return isRow
      ? splice(grid, () => Array<T>(chart.width).fill(blank))
      : grid.map((row) => splice(row, () => blank));
  }

  return {
    ...chart,
    width,
    height,
    cells: editLayer(chart.cells, chart.palette[0].id),
    stitchActions:
      chart.stitchActions &&
      editLayer<StitchAction>(chart.stitchActions, "knit"),
    stitchCellColors:
      chart.stitchCellColors && editLayer(chart.stitchCellColors, null),
    guides: {
      ...chart.guides,
      repeatWidth: Math.min(
        width,
        chart.guides.repeatWidth === chart.width
          ? width
          : chart.guides.repeatWidth,
      ),
      repeatHeight: Math.min(
        height,
        chart.guides.repeatHeight === chart.height
          ? height
          : chart.guides.repeatHeight,
      ),
    },
  };
}
