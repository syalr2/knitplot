"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { fitYokeZoom } from "@/lib/yoke-view-transform";

/** Presentation only. SVG's screen matrix also includes this transform, so
 * painting, eyedropper and selection still address the original chart cells. */
export function YokeChartViewport({
  children,
  zoom,
  sideways,
  fitRequest,
  onZoomChange,
}: {
  children: ReactNode;
  zoom: number;
  sideways: boolean;
  fitRequest: number;
  onZoomChange: (zoom: number) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const fitted = useRef(0);
  const [size, setSize] = useState({
    width: 0,
    height: 0,
    availableWidth: 0,
    availableHeight: 0,
  });
  useLayoutEffect(() => {
    const frame = viewport.current,
      chart = content.current;
    if (!frame || !chart) return;
    const measure = () => {
      const width = Math.max(1, frame.clientWidth - 24);
      chart.style.width = `${width}px`;
      const next = {
        width,
        height: chart.offsetHeight,
        availableWidth: width,
        availableHeight: frame.clientHeight - 24,
      };
      setSize((old) =>
        Object.keys(next).every(
          (key) =>
            next[key as keyof typeof next] === old[key as keyof typeof old],
        )
          ? old
          : next,
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    observer.observe(chart);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (!fitRequest || fitted.current === fitRequest || size.height <= 0)
      return;
    fitted.current = fitRequest;
    onZoomChange(
      fitYokeZoom(
        sideways ? size.height : size.width,
        sideways ? size.width : size.height,
        1,
        size.availableWidth,
        size.availableHeight,
      ),
    );
    viewport.current?.scrollTo({ left: 0, top: 0 });
  }, [fitRequest, onZoomChange, sideways, size]);
  const scale = zoom / 100;
  const width = (sideways ? size.height : size.width) * scale;
  const height = (sideways ? size.width : size.height) * scale;
  return (
    <div
      className="yoke-chart-viewport"
      ref={viewport}
      data-orientation={sideways ? "sideways" : "upright"}
    >
      <div className="yoke-chart-presentation" style={{ width, height }}>
        <div
          ref={content}
          className="yoke-chart-presentation-content"
          style={{
            transformOrigin: "0 0",
            transform: sideways
              ? `translateY(${size.width * scale}px) rotate(-90deg) scale(${scale})`
              : `scale(${scale})`,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
