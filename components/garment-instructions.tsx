"use client";

import { useId, useState } from "react";
import { hasStructuralStitches, type ChartDocument } from "@/lib/chart";
import {
  garmentChartLayout,
  hatInstructions,
  resolveSockYarn,
  sockInstructions,
  sockChartPart,
} from "@/lib/garment-studio";

export function GarmentInstructions({ chart }: { chart: ChartDocument }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const layout = garmentChartLayout(chart);
  if (!layout) return null;
  const { settings, stitches, bodyRows, brimRows, rowGauge, stitchGauge } =
    layout;
  const yarns = new Map(
    chart.palette.map((yarn, i) => [yarn.id, { ...yarn, number: i + 1 }]),
  );
  const yarnNumber = (id?: string) => yarns.get(id ?? "")?.number ?? 1;
  const brim = yarnNumber(settings.brimYarn);
  const sockColour = (value?: string) => {
    const { hex, number } = resolveSockYarn(chart, value);
    return number === undefined
      ? hex.toUpperCase()
      : number === 1
        ? undefined
        : `yarn ${number}`;
  };
  const cuff = sockColour(settings.cuffYarn);
  const heel = sockColour(settings.heelYarn);
  const toe = sockColour(settings.toeYarn);
  const plan =
    layout.valid && !hasStructuralStitches(chart)
      ? settings.kind === "hat"
        ? hatInstructions({
            stitches,
            repeats: settings.repeats,
            bodyRounds: bodyRows,
            brimRounds: settings.trimRounds,
            chartRows: bodyRows,
            brim: settings.brim,
            brimRib: settings.brimRib,
            crownStyle: settings.crownStyle,
          })
        : sockInstructions({
            stitches,
            repeats: settings.repeats,
            rowGauge,
            cuffRounds: settings.trimRounds,
            legRounds: bodyRows,
            footLength: settings.footLength,
            toeRounds: settings.toeRounds,
            chartRows: bodyRows,
            heel: settings.heel,
            footColourwork: settings.footColourwork,
            footChartRows: settings.footChartRows,
            cuffRib: settings.cuffRib,
            cuffColour: cuff,
            heelColour: heel,
            toeColour: toe,
          })
      : undefined;
  return (
    <>
      <button className="secondary-button" onClick={() => setOpen(true)}>
        Instructions
      </button>
      {open && (
        <div className="modal-backdrop instructions-backdrop">
          <section
            className="import-dialog instructions-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={id}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
            }}
          >
            <div className="import-dialog-heading">
              <h1 id={id}>{chart.name}</h1>
              <button
                className="close-dialog no-print"
                aria-label="Close instructions"
                onClick={() => setOpen(false)}
              >
                ×
              </button>
            </div>
            {plan && !plan.error ? (
              <article className="instruction-sheet">
                <p>
                  One size · {layout.finished.toFixed(1)} cm finished
                  circumference · {stitchGauge.toFixed(1)} stitches and{" "}
                  {rowGauge.toFixed(1)} rounds per 10 cm.
                </p>
                <p>
                  Materials: Yarn as charted, needles to match gauge, markers,
                  tapestry needle, and waste yarn if the construction requires
                  it. Swatch in the round before casting on.
                </p>
                {settings.kind === "sock" && (
                  <p>
                    Swatch the stranded pattern, not just plain stockinette.
                    Spread stitches out on the needle when carrying the other
                    yarn.
                  </p>
                )}
                <p>
                  Read each chart bottom to top, right to left. Numbers identify
                  the yarns even if printed in greyscale. k = knit, p = purl,
                  k2tog = knit two together, p2tog = purl two together, ssk =
                  slip two stitches knitwise one at a time, then knit together
                  through the back loops.
                </p>
                <p>
                  {Array.from(
                    yarns.values(),
                    (yarn) =>
                      `${yarn.number}: ${yarn.name ?? yarn.hex}${yarn.number === 1 ? " (main)" : ""}`,
                  ).join(" · ")}
                  {settings.kind === "hat" && settings.brim !== "none"
                    ? ` · Brim yarn: ${brim}`
                    : ""}
                  {settings.kind === "sock" && cuff
                    ? ` · Cuff yarn: ${cuff}`
                    : ""}
                  {settings.kind === "sock" && heel
                    ? ` · Heel yarn: ${heel}`
                    : ""}
                  {settings.kind === "sock" && toe ? ` · Toe yarn: ${toe}` : ""}
                </p>
                {plan.sections.map(({ title, text, chart: layer }) => {
                  const rows =
                    layer === "brim"
                      ? chart.cells.slice(-brimRows)
                      : settings.kind === "sock"
                        ? sockChartPart(
                            chart,
                            layer === "foot" ? "foot" : "leg",
                          ).cells
                        : chart.cells.slice(0, bodyRows);
                  const panels = layer ? Math.ceil(chart.width / 36) : 0;
                  return (
                    <section
                      className="instruction-section garment-pattern-section"
                      key={title}
                    >
                      <h2>{title}</h2>
                      <p>
                        {text.replace(
                          /^Work 0 plain rounds, then work/,
                          "Work",
                        )}
                      </p>
                      {panels > 1 && (
                        <p>
                          Follow the panels in order for each round before
                          moving to the next round.
                        </p>
                      )}
                      {Array.from({ length: panels }, (_, index) => {
                        const end = chart.width - 36 * index,
                          start = Math.max(0, end - 36);
                        return (
                          <div className="garment-print-chart" key={index}>
                            {panels > 1 && (
                              <h3>
                                Stitches {chart.width - end + 1}–
                                {chart.width - start}
                              </h3>
                            )}
                            <table
                              aria-label={`${title} chart, stitches ${chart.width - end + 1} to ${chart.width - start}`}
                            >
                              <tbody>
                                {rows.map((row, i) => (
                                  <tr key={i}>
                                    {row.slice(start, end).map((cell, col) => {
                                      const yarn = yarns.get(cell);
                                      return (
                                        <td
                                          key={col}
                                          style={{ backgroundColor: yarn?.hex }}
                                        >
                                          <span>{yarn?.number}</span>
                                        </td>
                                      );
                                    })}
                                    <th scope="row">{rows.length - i}</th>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        );
                      })}
                    </section>
                  );
                })}
              </article>
            ) : (
              <p role="alert">
                {plan?.error ??
                  "Garment instructions need a valid repeat width and straight colourwork rows. Remove any structural stitch symbols from the chart."}
              </p>
            )}
            <div className="import-actions no-print">
              <button
                className="secondary-button"
                onClick={() => setOpen(false)}
              >
                Close
              </button>
              <button
                className="primary-button"
                disabled={!plan || Boolean(plan.error)}
                onClick={() => window.print()}
              >
                Print / Save as PDF
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
