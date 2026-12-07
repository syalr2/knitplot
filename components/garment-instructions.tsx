"use client";

import { useId, useState } from "react";
import { hasStructuralStitches, type ChartDocument } from "@/lib/chart";
import { hatWrittenCrown } from "@/lib/hat-crown-chart";
import {
  garmentChartLayout,
  hatCrownColours,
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
  const yarnLabel = (number = 1) => (number === 1 ? "MC" : `CC${number - 1}`);
  const sockColour = (value?: string) => {
    const { hex, number } = resolveSockYarn(chart, value);
    return number === undefined
      ? hex.toUpperCase()
      : number === 1
        ? undefined
        : yarnLabel(number);
  };
  const cuff = sockColour(settings.cuffYarn);
  const heel = sockColour(settings.heelYarn);
  const toe = sockColour(settings.toeYarn);
  const crownColours = hatCrownColours(chart);
  const isHat = settings.kind === "hat";
  const plan =
    open && layout.valid && !hasStructuralStitches(chart)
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
            spiralPlainRounds: settings.spiralPlainRounds,
            crownDecreaseRounds: settings.crownDecreaseRounds,
            crownStartOffset: settings.crownStartOffset,
            crownColourwork: Boolean(crownColours),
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
  const crownRounds =
    isHat && plan && !plan.error
      ? hatWrittenCrown(
          stitches,
          { ...settings, crownColours },
          chart.palette[0].id,
        )
      : [];
  const solidParts = isHat
    ? settings.brim === "solid"
      ? [{ part: "Brim", value: settings.brimYarn }]
      : []
    : [
        { part: "Cuff", value: settings.cuffYarn },
        { part: "Heel", value: settings.heelYarn },
        { part: "Toe", value: settings.toeYarn },
      ];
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
            <div className="import-dialog-heading no-print">
              <h1 id={id}>Instructions</h1>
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
                <header className="instruction-title-block">
                  <p className="eyebrow">
                    {isHat ? "Colourwork hat" : "Colourwork socks"}
                  </p>
                  <h1>
                    {chart.name || (isHat ? "Untitled hat" : "Untitled socks")}
                  </h1>
                  <p>
                    {stitches} stitches around · {layout.finished.toFixed(1)} cm
                    finished circumference
                    {isHat
                      ? ""
                      : ` · ${settings.footLength} cm finished foot length, including toe`}
                  </p>
                  <p>
                    Gauge: {stitchGauge} stitches and {rowGauge} rounds per 10
                    cm.
                  </p>
                </header>
                <section className="instruction-section">
                  <h2>Colour key</h2>
                  <div className="instruction-colours">
                    {Array.from(yarns.values(), (yarn) => (
                      <div key={yarn.id}>
                        <span
                          className="instruction-swatch"
                          style={{ background: yarn.hex }}
                        />
                        <strong>{yarnLabel(yarn.number)}</strong>
                        <span>{yarn.name}</span>
                        <code>{yarn.hex.toUpperCase()}</code>
                      </div>
                    ))}
                    {solidParts.map(({ part, value }) => {
                      const { number, hex } = resolveSockYarn(chart, value);
                      return (
                        <div key={part}>
                          <span
                            className="instruction-swatch"
                            style={{ background: hex }}
                          />
                          <strong>{part}</strong>
                          {number ? (
                            <span>{yarnLabel(number)}</span>
                          ) : (
                            <code>{hex.toUpperCase()}</code>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
                <section className="instruction-section">
                  <h2>How to work the {isHat ? "hat" : "socks"}</h2>
                  <p>
                    Work from the {isHat ? "brim up" : "cuff down"}. Read each
                    chart from bottom to top and right to left. MC is the main
                    colour; CC marks a contrast colour. Swatch in the round
                    using the colourwork.
                  </p>
                  <p>
                    k = knit, p = purl
                    {isHat
                      ? "."
                      : ". K2tog and p2tog mean knit or purl two together. For ssk, slip two stitches knitwise one at a time, then knit them together through the back loops."}
                  </p>
                </section>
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
                      <h2>{title === "Crown" ? "Shape the crown" : title}</h2>
                      {text
                        .replace(/^Work 0 plain rounds, then work/, "Work")
                        .split("\n")
                        .map((paragraph) => (
                          <p key={paragraph}>{paragraph}</p>
                        ))}
                      {title === "Crown" && (
                        <>
                          <p>
                            Work a sequence in brackets the stated number of
                            times. Stitch totals are for the whole round.
                          </p>
                          <ol
                            className="written-row-list"
                            aria-label="Written crown rounds"
                          >
                            {crownRounds.map(
                              ({
                                number,
                                before,
                                after,
                                usesContrast,
                                repeat,
                                runs,
                              }) => {
                                const sequence = runs
                                  .map(({ action, yarn, count }) => {
                                    const stitch =
                                      action === "knit"
                                        ? `k${count}`
                                        : `${action === "cdd" ? "CDD" : action}${count > 1 ? ` × ${count}` : ""}`;
                                    return usesContrast
                                      ? `${stitch} (${yarnLabel(yarns.get(yarn)?.number)})`
                                      : stitch;
                                  })
                                  .join(", ");
                                return (
                                  <li key={number}>
                                    <strong>
                                      Round {number} ·{" "}
                                      {before === after
                                        ? "No decreases"
                                        : "Decrease"}
                                    </strong>
                                    <div>
                                      {!usesContrast && before === after
                                        ? "Knit all stitches."
                                        : repeat > 1
                                          ? `[${sequence}] × ${repeat}`
                                          : `${sequence}.`}
                                    </div>
                                    <small className="written-row-math">
                                      {before} sts in → {after} sts out
                                    </small>
                                  </li>
                                );
                              },
                            )}
                          </ol>
                        </>
                      )}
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
                                          <span>{yarnLabel(yarn?.number)}</span>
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
