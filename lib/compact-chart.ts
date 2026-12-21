import { cellAspectRatio, type ChartDocument } from "./chart";

export function isTallNarrowChart(chart: ChartDocument) {
  return (
    chart.width <= 32 &&
    chart.height >= 1.6 * chart.width * cellAspectRatio(chart)
  );
}

/** Compare displayed proportions, rather than limiting yokes to 32 columns. */
export function canPlaceYokeChartBesidePreview(
  chart: ChartDocument,
  sideways = false,
) {
  const ratio = (chart.width * cellAspectRatio(chart)) / chart.height;
  return (sideways ? 1 / ratio : ratio) <= 1.2;
}
