import { cellAspectRatio, type ChartDocument } from "./chart";

export function isTallNarrowChart(chart: ChartDocument) {
  return (
    chart.width <= 32 &&
    chart.height >= 1.6 * chart.width * cellAspectRatio(chart)
  );
}
