"use client";

import { useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { sockChartPart, type GarmentKind } from "@/lib/garment-studio";
import { tutorialExampleDocument } from "@/lib/tutorial-examples";
import { hatUnifiedChart } from "@/lib/hat-crown-chart";
import { ChartGrid } from "./chart-grid";
import { GarmentKnitPreview } from "./garment-knit-preview";
import { GarmentSetupDialog } from "./garment-setup-dialog";
import { SockEditorSettings } from "./sock-editor-settings";

export type GarmentTourSceneName = "garment-plan" | "garment-editor";

const noChange = () => {};
const noCreate = () => false;

export function GarmentTourScene({
  kind,
  scene,
}: {
  kind: GarmentKind;
  scene: GarmentTourSceneName;
}) {
  const chart = useMemo(
    () =>
      tutorialExampleDocument(
        kind === "hat" ? "strawberry-latte-hat" : "love-me-not-socks",
      )!.document,
    [kind],
  );
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hat = kind === "hat";
  const hatGrid = useMemo(
    () => (hat ? hatUnifiedChart(chart, 0) : undefined),
    [chart, hat],
  );
  return createPortal(
    <div data-garment-tour-scene={scene} inert>
      {scene === "garment-plan" ? (
        <GarmentSetupDialog
          kind={kind}
          onClose={noChange}
          onCreate={noCreate}
        />
      ) : (
        <div className="yoke-tour-editor garment-tour-editor">
          <h2>{hat ? "Hat" : "Sock"} Studio · tutorial sample</h2>
          <div className="garment-tour-workspace">
            <div
              className="panel garment-tour-settings"
              data-tour="garment-colours"
            >
              <SockEditorSettings
                document={chart}
                onPlan={noChange}
                onYarn={noChange}
              />
            </div>
            <section className="panel garment-tour-chart">
              {hat && (
                <div
                  className="garment-tour-chart-controls"
                  data-tour="hat-move-decrease"
                >
                  <span>Repeat · 1 of {chart.garment?.repeats}</span>
                  <button type="button" className="secondary-button">
                    Move decrease
                  </button>
                </div>
              )}
              <div className="garment-tour-grids" data-tour="garment-chart">
                {hat && hatGrid ? (
                  <div>
                    <h3>Brim, body and crown</h3>
                    <ChartGrid
                      document={hatGrid.document}
                      chartLabel="Sample hat chart"
                      sectionBreakRows={[
                        hatGrid.crownRows,
                        hatGrid.crownRows + chart.height,
                      ]}
                      zoom={100}
                      fitHeight
                      hideToolHint
                      garmentChart
                    />
                  </div>
                ) : (
                  (["leg", "foot"] as const).map((part) => (
                    <div key={part}>
                      <h3>{part === "leg" ? "Leg chart" : "Foot chart"}</h3>
                      <ChartGrid
                        document={sockChartPart(chart, part)}
                        chartLabel={`Sample ${part} chart`}
                        zoom={100}
                        fitHeight
                        hideToolHint
                      />
                    </div>
                  ))
                )}
              </div>
            </section>
            <section className="panel garment-tour-preview">
              <h3>Knitted up</h3>
              <div data-tour="garment-preview">
                <GarmentKnitPreview
                  chart={chart}
                  canvasRef={canvasRef}
                  stale={false}
                  onRefresh={noChange}
                />
              </div>
            </section>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
