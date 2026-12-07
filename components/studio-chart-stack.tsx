"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Keep the viewing edges level even when one toolbar wraps or grows a
 * status message. The toolbars themselves stay in their own panels. */
export function StudioChartStack({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const stack = ref.current;
    const editor = stack?.querySelector(":scope > .editor");
    const preview = stack?.querySelector(":scope > .preview");
    if (!stack || !editor || !preview) return;
    const element = stack;
    let chartOffset = 0;
    let previewOffset = 0;
    let frame = 0;
    function align() {
      const chart = editor!.getBoundingClientRect();
      const image = preview!.getBoundingClientRect();
      const chartStage = element.querySelector(".chart-paint-stage");
      const previewStage = element.querySelector(".preview-zoom-viewport");
      const alongside =
        image.left >= chart.right - 1 && Math.abs(chart.top - image.top) < 2;
      let delta = 0;
      if (
        alongside &&
        chartStage?.getClientRects().length &&
        previewStage?.getClientRects().length
      ) {
        const chartTop = chartStage.getBoundingClientRect().top - chartOffset;
        const imageTop =
          previewStage.getBoundingClientRect().top - previewOffset;
        delta = Math.round(imageTop - chartTop);
      }
      const nextChart = Math.max(0, delta);
      const nextPreview = Math.max(0, -delta);
      if (nextChart !== chartOffset) {
        chartOffset = nextChart;
        element.style.setProperty("--studio-chart-offset", `${chartOffset}px`);
      }
      if (nextPreview !== previewOffset) {
        previewOffset = nextPreview;
        element.style.setProperty(
          "--studio-preview-offset",
          `${previewOffset}px`,
        );
      }
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(align);
    }
    const resize = new ResizeObserver(schedule);
    for (const surface of [
      stack,
      editor,
      preview,
      ...stack.querySelectorAll(
        ".chart-editor-controls, .chart-display-bar, .preview-toolbar, .preview-zoom-bar",
      ),
    ])
      resize.observe(surface);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
    };
  }, []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
