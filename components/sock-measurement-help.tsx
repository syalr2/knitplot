import type { ReactNode } from "react";
import { MeasurementPoint } from "./yoke-measurement-point";

const measurements = {
  circumference: {
    label: "Foot circumference",
    text: "Wrap the tape around the ball of your foot, at its widest point. Keep the tape snug without pulling. Enter the actual measurement; negative ease is applied separately.",
  },
  foot: {
    label: "Foot length",
    text: "Measure straight from the back of your heel to the tip of your longest toe. Use that as the starting point for your finished sock length.",
  },
  leg: {
    label: "Leg length below cuff",
    text: "Measure from the bottom of the ribbing to where the heel starts. Leave the cuff out of this measurement.",
  },
  cuff: {
    label: "Cuff depth",
    text: "Measure from the cast-on edge to the end of the ribbing, with the fabric relaxed.",
  },
  heelDiagonal: {
    label: "Heel diagonal (optional)",
    text: "With your foot at a right angle, wrap a flexible tape around the back of your heel and over the front of your ankle where it bends. Keep it snug, not tight. This is how far the sock opening needs to stretch; there’s nothing to enter in the planner.",
  },
} as const;

export type SockMeasurement = keyof typeof measurements;

export function SockMeasurementHelp({
  active,
  onSelect,
}: {
  active: SockMeasurement;
  onSelect: (field: SockMeasurement) => void;
}) {
  const fields = Object.keys(measurements) as SockMeasurement[];
  const selected = measurements[active];
  const line = (field: SockMeasurement, children: ReactNode) => (
    <g className={`measurement-lines ${field === active ? "is-active" : ""}`}>
      {children}
    </g>
  );
  const point = (
    field: SockMeasurement,
    x: number,
    y: number,
    diagram: string,
  ) => (
    <MeasurementPoint<SockMeasurement>
      x={x}
      y={y}
      number={fields.indexOf(field) + 1}
      field={field}
      active={active}
      onSelect={onSelect}
      diagram={diagram}
    />
  );
  return (
    <details className="yoke-measurement-guide sock-measurement-guide">
      <summary>How to measure for socks</summary>
      <p className="garment-help">
        Choose a number to see where to measure. Dashed lines show the tape
        wrapping behind the foot.
      </p>
      <div className="yoke-measurement-diagrams">
        <figure>
          <figcaption>Foot · body measurements</figcaption>
          <svg
            viewBox="0 17 400 367"
            role="group"
            aria-label="Foot circumference, foot length, and heel diagonal"
          >
            <image
              href="/images/sock-measurement-plate.webp"
              width="800"
              height="400"
            />
            {line(
              "circumference",
              <>
                <path
                  d="M258 300C242 306 251 341 269 346"
                  strokeDasharray="5 4"
                />
                <path d="M258 300C276 293 288 338 269 346M272 301l36-30" />
              </>,
            )}
            {point("circumference", 319, 260, "Foot circumference")}
            {line("foot", <path d="M76 352v22m0-7h250m0-15v22" />)}
            {point("foot", 201, 367, "Foot length")}
            {line(
              "heelDiagonal",
              <>
                <path
                  d="M79 324C72 296 153 226 181 246"
                  strokeDasharray="5 4"
                />
                <path d="M79 324C89 345 187 272 181 246M148 285l60-42" />
              </>,
            )}
            {point("heelDiagonal", 219, 234, "Heel diagonal (optional)")}
          </svg>
        </figure>
        <figure>
          <figcaption>Sock · cuff and leg</figcaption>
          <svg
            viewBox="400 17 400 367"
            role="group"
            aria-label="Sock cuff depth and leg length"
          >
            <image
              href="/images/sock-measurement-plate.webp"
              width="800"
              height="400"
            />
            {line("cuff", <path d="M441 53h30m-30 0v45m0 0h34" />)}
            {point("cuff", 441, 74, "Cuff depth")}
            {line("leg", <path d="M441 98h34m-34 0v166m0 0h30" />)}
            {point("leg", 441, 181, "Leg length below cuff")}
          </svg>
        </figure>
      </div>
      <div className="measurement-guide-legend" aria-label="Sock measurements">
        {fields.map((field, index) => (
          <button
            key={field}
            type="button"
            className="secondary-button"
            aria-pressed={field === active}
            onClick={() => onSelect(field)}
          >
            {index + 1} {measurements[field].label}
          </button>
        ))}
      </div>
      <div className="measurement-guide-selection" aria-live="polite">
        <strong>{selected.label}</strong>
        <p>{selected.text}</p>
      </div>
    </details>
  );
}
