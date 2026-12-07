"use client";

import { useId, useState } from "react";
import {
  MAX_CHART_ROWS,
  MAX_CHART_STITCHES,
  type ChartDocument,
} from "@/lib/chart";
import {
  createGarmentChart,
  plannedSockFootRows,
  sockPartRows,
  garmentChartLayout,
  garmentDefaults,
  garmentFitAlternatives,
  garmentSizing,
  hatBodyRounds,
  hatCrownPlan,
  hatPlanTrimsArtwork,
  reviseHatChart,
  newSockHeels,
  reviseSockChart,
  sockPlanTrimsArtwork,
  sockHeelLabels,
  sockInstructions,
  sockFootLengthFromRounds,
  sockFootRoundsIncludingToe,
  sockToeSchedule,
  type Brim,
  type EdgeStitch,
  type GarmentKind,
  type Heel,
} from "@/lib/garment-studio";
import {
  SockMeasurementHelp,
  type SockMeasurement,
} from "./sock-measurement-help";
import {
  HatCrownFields,
  hatCrownDraftSettings,
  initialHatCrown,
  planHatCrown,
} from "./hat-crown-fields";

function NumberField({
  label,
  value,
  set,
  min,
  max,
  step = 1,
  onFocus,
}: {
  label: string;
  value: number;
  set: (value: number) => void;
  min: number;
  max: number;
  step?: number | "any";
  onFocus?: () => void;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        required
        min={min}
        max={max}
        step={step}
        value={Number.isNaN(value) ? "" : value}
        onFocus={onFocus}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
    </label>
  );
}

export function GarmentSetupDialog({
  kind,
  onClose,
  onCreate,
  existing,
  onApply,
}: {
  kind: GarmentKind;
  onClose: () => void;
  onCreate: (chart: ChartDocument) => boolean;
  existing?: ChartDocument;
  onApply?: (chart: ChartDocument) => void;
}) {
  const id = useId();
  const hat = kind === "hat";
  const defaults = garmentDefaults[kind];
  const initial = existing ? garmentChartLayout(existing) : undefined;
  const [mode, setMode] = useState<"measurements" | "counts">(
    initial ? "counts" : "measurements",
  );
  const [countsStarted, setCountsStarted] = useState(Boolean(initial));
  const [activeMeasure, setActiveMeasure] =
    useState<SockMeasurement>("circumference");
  const halfCm = (n: number) => Math.round(2 * n) / 2;
  const [circumference, setCircumference] = useState(
    initial ? halfCm(initial.finished) : defaults.circumference,
  );
  const [ease, setEase] = useState(initial ? 0 : defaults.ease);
  const [gauge, setGauge] = useState(initial?.stitchGauge ?? defaults.stitches);
  const [rowGauge, setRowGauge] = useState(
    initial?.rowGauge ?? defaults.rounds,
  );
  const [repeats, setRepeats] = useState(
    initial?.settings.repeats ?? defaults.repeats,
  );
  const [height, setHeight] = useState(
    initial
      ? halfCm(
          (10 *
            (initial.bodyRows +
              (hat
                ? hatCrownPlan(initial.settings, initial.stitches).rounds
                : 0))) /
            initial.rowGauge,
        )
      : hat
        ? 21
        : 15,
  );
  const [trim, setTrim] = useState(
    initial
      ? Math.max(
          1,
          halfCm((10 * initial.settings.trimRounds) / initial.rowGauge),
        )
      : hat
        ? 5
        : 3,
  );
  const [count, setCount] = useState(initial?.stitches ?? (hat ? 112 : 64));
  const [rounds, setRounds] = useState(initial?.bodyRows ?? (hat ? 25 : 66));
  const [trimCount, setTrimCount] = useState(
    initial?.settings.trimRounds ?? (hat ? 15 : 14),
  );
  const [footMeasurement, setFootMeasurement] = useState(
    initial?.settings.footLength ?? 24,
  );
  // Keep the original measurement until the count (or its gauge) is edited.
  const [enteredFootRounds, setEnteredFootRounds] = useState<number>();
  const [toeRounds, setToeRounds] = useState(initial?.settings.toeRounds);
  const [heel, setHeel] = useState<Heel>(initial?.settings.heel ?? "short-row");
  const [footDesign, setFootDesign] = useState<"plain" | "repeat" | "separate">(
    initial?.settings.footChartRows
      ? "separate"
      : initial?.settings.footColourwork
        ? "repeat"
        : "plain",
  );
  const [brim, setBrim] = useState<Brim>(initial?.settings.brim ?? "solid");
  const [brimRib, setBrimRib] = useState<EdgeStitch>(
    initial?.settings.brimRib ?? "1x1",
  );
  const [cuffRib, setCuffRib] = useState<"1x1" | "2x2">(
    initial?.settings.cuffRib ?? "2x2",
  );
  const [crownDraft, setCrownDraft] = useState(() =>
    initialHatCrown(initial?.settings),
  );
  const crownSettings = hatCrownDraftSettings(crownDraft);
  const [brimYarn] = useState(initial?.settings.brimYarn ?? "accent");
  const [tabsFull, setTabsFull] = useState(false);
  const counts = mode === "counts";
  const validRepeats =
    Number.isInteger(repeats) && repeats >= 1 && repeats <= 24;
  const size = validRepeats
    ? garmentSizing(
        circumference,
        ease,
        gauge,
        repeats,
        counts ? count : undefined,
      )
    : undefined;
  const edge = counts ? trimCount : Math.round((trim * rowGauge) / 10);
  const visibleEdge = hat && brim === "none" ? 0 : edge;
  const crown =
    hat && size?.valid ? planHatCrown(size.stitches, crownDraft) : undefined;
  const body = counts
    ? rounds
    : hat && size?.valid
      ? hatBodyRounds(
          height,
          rowGauge,
          size.stitches,
          0,
          crownSettings.crownStyle,
          crownSettings.spiralPlainRounds,
          {
            decreaseRounds: crownSettings.crownDecreaseRounds,
            startOffset: crownSettings.crownStartOffset,
          },
        )
      : Math.round((height * rowGauge) / 10);
  const wornHeight = crown
    ? ((body + crown.rounds) * 10) / rowGauge
    : undefined;
  const separateFoot = !hat && footDesign === "separate";
  const toe =
    !hat && size?.valid ? sockToeSchedule(size.stitches, toeRounds) : undefined;
  const footStitches = size?.valid ? size.stitches : (initial?.stitches ?? 64);
  const totalFootRounds =
    (counts ? enteredFootRounds : undefined) ??
    sockFootRoundsIncludingToe(footStitches, footMeasurement, rowGauge, heel);
  const foot =
    counts && enteredFootRounds !== undefined
      ? sockFootLengthFromRounds(
          footStitches,
          enteredFootRounds,
          rowGauge,
          heel,
        )
      : footMeasurement;
  const footRows =
    separateFoot && size?.valid
      ? plannedSockFootRows(size.stitches, foot, rowGauge, heel, toeRounds)
      : 0;
  const settings = {
    ...initial?.settings,
    kind,
    repeats,
    trimRounds: hat && brim === "none" ? 1 : edge,
    footLength: foot,
    ...(!hat ? { toeRounds } : {}),
    heel,
    brim,
    brimYarn,
    footColourwork: footDesign === "repeat",
    footChartRows: separateFoot ? footRows : undefined,
    ...(hat
      ? {
          brimRib,
          ...crownSettings,
        }
      : { cuffRib }),
  };
  const extra = hat && brim === "chart" ? edge : 0;
  const misalignedCount =
    counts &&
    validRepeats &&
    Number.isInteger(count) &&
    count >= 24 &&
    count <= 256 &&
    Boolean(size && !size.valid);
  const fixes = misalignedCount ? garmentFitAlternatives(count, repeats) : {};
  const shapingReason = hat ? "the crown" : "the cuff and toe shaping";
  const repeatsReason = `The cast-on must split into ${repeats} equal ${repeats === 1 ? "repeat" : "repeats"}.`;
  const countReason = `This setup uses a multiple of 4 for ${shapingReason}.`;
  const error = !size?.valid
    ? !validRepeats
      ? "Choose a whole number from 1 to 24 for repeats."
      : misalignedCount
        ? `${count % repeats ? `${count} stitches can’t be split into ${repeats} equal repeats.` : repeatsReason} ${countReason}`
        : size && !counts
          ? `These measurements don’t give a supported cast-on. Adjust the measurements or enter a stitch count from 24 to 256 in a multiple of ${size.step}.`
          : "Enter a whole cast-on count from 24 to 256 stitches."
    : size.repeatWidth > MAX_CHART_STITCHES
      ? `A single repeat can be at most ${MAX_CHART_STITCHES} stitches wide.`
      : crown?.placementError
        ? crown.placementError
        : hat && !counts && body < 1
          ? "Increase the finished height or reduce the visible brim to leave room below the crown."
          : !hat &&
              (!Number.isFinite(foot) ||
                foot < 10 ||
                foot > 40 ||
                (counts && !Number.isInteger(totalFootRounds)))
            ? counts
              ? "Enter a whole round count for a finished foot length from 10 to 40 cm at this gauge."
              : "Enter a finished foot length from 10 to 40 cm."
            : toe?.valid && totalFootRounds <= toe.rounds
              ? counts
                ? `Enter at least ${toe.rounds + 1} foot rounds to leave room before the toe.`
                : "Increase the finished foot length or adjust the round gauge to leave room before the toe."
              : !Number.isInteger(body) ||
                  body < 1 ||
                  body + extra + footRows > MAX_CHART_ROWS
                ? `The chart must have between 1 and ${MAX_CHART_ROWS} rounds.`
                : !Number.isInteger(settings.trimRounds) ||
                    settings.trimRounds < 1 ||
                    settings.trimRounds > 100
                  ? "Enter between 1 and 100 cuff or brim rounds."
                  : !hat && rowGauge > 0
                    ? sockInstructions({
                        stitches: size.stitches,
                        repeats,
                        rowGauge,
                        cuffRounds: edge,
                        legRounds: body,
                        chartRows: body,
                        footLength: foot,
                        toeRounds,
                        heel,
                      }).error
                    : undefined;
  const hatDraft =
    hat && existing && size?.valid && !error
      ? createGarmentChart(settings, size.repeatWidth, body, gauge, rowGauge)
      : undefined;
  const trimArtwork = Boolean(
    existing &&
    size?.valid &&
    !error &&
    (hat
      ? hatDraft && hatPlanTrimsArtwork(existing, hatDraft)
      : sockPlanTrimsArtwork(existing, size.repeatWidth, body, footRows)),
  );
  const resizeChart = Boolean(
    existing &&
    size?.valid &&
    (size.repeatWidth !== existing.width ||
      body !== initial?.bodyRows ||
      footRows !== sockPartRows(existing)),
  );
  return (
    <div className="modal-backdrop" role="presentation">
      <section
        className="import-dialog garment-setup"
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
      >
        <div className="import-dialog-heading">
          <div>
            <h1 id={id}>
              {existing
                ? hat
                  ? "Edit hat plan"
                  : "Edit sock plan"
                : hat
                  ? "Plan your hat"
                  : "Plan your socks"}
            </h1>
            <p>
              {existing
                ? "Adjust gauge, size, and shaping together."
                : `Choose a size and gauge for your ${hat ? "hat" : "socks"}.`}
            </p>
          </div>
          <button
            type="button"
            className="close-dialog"
            aria-label={hat ? "Close hat setup" : "Close sock setup"}
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (error || !size?.valid) return;
            const chart = createGarmentChart(
              settings,
              size.repeatWidth,
              body,
              gauge,
              rowGauge,
            );
            if (existing && onApply) {
              const next = hat
                ? reviseHatChart(existing, chart)
                : reviseSockChart(existing, chart);
              if (!trimArtwork) {
                onApply(next);
                onClose();
              } else if (
                onCreate({ ...next, name: `${next.name} (resized)` })
              ) {
                onClose();
              } else {
                setTabsFull(true);
              }
            } else if (onCreate(chart)) onClose();
            else setTabsFull(true);
          }}
        >
          <label
            className="knit-wake-toggle garment-measurement-toggle"
            data-tour="garment-plan-input"
          >
            <span>Use measurements</span>
            <input
              type="checkbox"
              role="switch"
              aria-label="Enter stitch counts"
              checked={counts}
              onChange={(event) => {
                if (event.currentTarget.checked) {
                  if (!countsStarted) {
                    if (size?.valid) setCount(size.stitches);
                    if (Number.isFinite(body) && body >= 1) setRounds(body);
                    if (Number.isFinite(edge) && edge >= 1) setTrimCount(edge);
                    setCountsStarted(true);
                  }
                  setMode("counts");
                } else {
                  if (!hat && Number.isFinite(foot)) {
                    setFootMeasurement(Number(foot.toFixed(2)));
                  }
                  setEnteredFootRounds(undefined);
                  setMode("measurements");
                }
              }}
            />
            <span className="knit-toggle-track" aria-hidden="true" />
            <span>Enter stitch counts</span>
          </label>
          <div className="garment-fields">
            <NumberField
              label="Stitches per 10 cm"
              value={gauge}
              set={setGauge}
              min={12}
              max={48}
              step={existing ? "any" : 0.5}
            />
            <NumberField
              label="Rounds per 10 cm"
              value={rowGauge}
              set={(next) => {
                if (
                  !hat &&
                  counts &&
                  enteredFootRounds === undefined &&
                  Number.isInteger(totalFootRounds)
                )
                  setEnteredFootRounds(totalFootRounds);
                setRowGauge(next);
              }}
              min={16}
              max={60}
              step={existing ? "any" : 0.5}
            />
            {counts ? (
              <NumberField
                label="Cast-on stitches"
                value={count}
                set={setCount}
                min={24}
                max={256}
              />
            ) : (
              <NumberField
                label={
                  hat ? "Head circumference (cm)" : "Foot circumference (cm)"
                }
                value={circumference}
                set={setCircumference}
                onFocus={
                  hat ? undefined : () => setActiveMeasure("circumference")
                }
                min={12}
                max={75}
                step={0.5}
              />
            )}
            {counts ? (
              <div className="garment-sizing-readout">
                <span>Finished circumference (cm)</span>
                <output>
                  {Number.isFinite(count) && count > 0 && gauge >= 12
                    ? ((10 * count) / gauge).toFixed(1)
                    : "—"}
                </output>
              </div>
            ) : (
              <NumberField
                label="Negative ease (%)"
                value={ease}
                set={setEase}
                min={0}
                max={25}
              />
            )}
            <NumberField
              label="Repeats around"
              value={repeats}
              set={setRepeats}
              min={1}
              max={24}
            />
            {counts ? (
              <NumberField
                label={
                  hat ? "Body rounds before crown" : "Leg rounds below cuff"
                }
                value={rounds}
                set={setRounds}
                min={1}
                max={MAX_CHART_ROWS}
              />
            ) : (
              <NumberField
                label={
                  hat
                    ? "Finished height as worn (cm)"
                    : "Leg length below cuff (cm)"
                }
                value={height}
                set={setHeight}
                onFocus={hat ? undefined : () => setActiveMeasure("leg")}
                min={hat ? 8 : 0.5}
                max={35}
                step={0.5}
              />
            )}
            {(!hat || brim !== "none") &&
              (counts ? (
                <NumberField
                  label={hat ? "Brim rounds" : "Cuff rounds"}
                  value={trimCount}
                  set={setTrimCount}
                  min={1}
                  max={100}
                />
              ) : (
                <NumberField
                  label={hat ? "Brim depth (cm)" : "Cuff depth (cm)"}
                  value={trim}
                  set={setTrim}
                  onFocus={hat ? undefined : () => setActiveMeasure("cuff")}
                  min={1}
                  max={10}
                  step={0.5}
                />
              ))}
            {hat ? (
              <>
                <HatCrownFields
                  draft={crownDraft}
                  setDraft={setCrownDraft}
                  stitches={size?.valid ? size.stitches : undefined}
                />
                <label data-tour="hat-brim">
                  Brim
                  <select
                    value={brim}
                    onChange={(e) => setBrim(e.target.value as Brim)}
                  >
                    <option value="none">No brim</option>
                    <option value="solid">Foldable, solid colour</option>
                    <option value="chart">Foldable, separate colourwork</option>
                  </select>
                </label>
                {brim === "solid" && (
                  <label>
                    Brim stitch
                    <select
                      value={brimRib}
                      onChange={(e) => setBrimRib(e.target.value as EdgeStitch)}
                    >
                      <option value="1x1">1×1 rib · k1, p1</option>
                      <option value="2x2">2×2 rib · k2, p2</option>
                      <option value="stockinette">Stockinette</option>
                    </select>
                  </label>
                )}
              </>
            ) : (
              <>
                <label>
                  Cuff ribbing
                  <select
                    value={cuffRib}
                    onChange={(e) =>
                      setCuffRib(e.target.value as "1x1" | "2x2")
                    }
                  >
                    <option value="1x1">1×1 rib · k1, p1</option>
                    <option value="2x2">2×2 rib · k2, p2</option>
                  </select>
                </label>
                {counts ? (
                  <NumberField
                    label="Foot rounds (including toe)"
                    value={totalFootRounds}
                    set={setEnteredFootRounds}
                    min={1}
                    max={MAX_CHART_ROWS}
                  />
                ) : (
                  <NumberField
                    label="Finished foot length (cm, including toe)"
                    value={footMeasurement}
                    set={setFootMeasurement}
                    onFocus={() => setActiveMeasure("foot")}
                    min={10}
                    max={40}
                    step="any"
                  />
                )}
                <label className="sock-suggested-toe">
                  <input
                    type="checkbox"
                    checked={toeRounds === undefined}
                    onChange={(event) =>
                      setToeRounds(
                        event.target.checked
                          ? undefined
                          : (toe?.suggested ?? 23),
                      )
                    }
                  />
                  <span>
                    Use suggested toe rounds{toe ? ` (${toe.suggested})` : ""}
                  </span>
                </label>
                {toeRounds !== undefined && (
                  <NumberField
                    label="Toe rounds"
                    value={toeRounds}
                    set={setToeRounds}
                    min={toe?.min ?? 1}
                    max={toe?.max ?? MAX_CHART_ROWS}
                  />
                )}
                <label data-tour="sock-heel-style">
                  Heel
                  <select
                    value={heel}
                    onChange={(e) => setHeel(e.target.value as Heel)}
                  >
                    {(initial?.settings.heel === "flap"
                      ? (["flap", ...newSockHeels] as const)
                      : newSockHeels
                    ).map((style) => (
                      <option key={style} value={style}>
                        {sockHeelLabels[style]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Foot colourwork
                  <select
                    value={footDesign}
                    onChange={(e) =>
                      setFootDesign(e.target.value as typeof footDesign)
                    }
                  >
                    <option value="plain">Plain main colour</option>
                    <option value="repeat">Use the leg chart</option>
                    <option value="separate">Draw a separate foot chart</option>
                  </select>
                </label>
              </>
            )}
          </div>
          <p className="garment-plan-result">
            {size?.valid
              ? `${size.stitches} stitches around · ${size.repeatWidth} stitches per chart repeat${counts ? "" : ` · ${size.finished.toFixed(1)} cm finished circumference`}`
              : "The stitch count must fit the repeat and the shaping."}
          </p>
          {!hat && toe?.valid && !error && (
            <p className="garment-help">
              {counts && `About ${foot.toFixed(1)} cm heel to tip · `}
              {totalFootRounds - toe.rounds} rounds before the toe +{" "}
              {toe.rounds} toe rounds. Heel shaping is separate.
            </p>
          )}
          {crown && !error && wornHeight !== undefined && (
            <p className="garment-help">
              About {wornHeight.toFixed(1)} cm from{" "}
              {visibleEdge ? "folded edge" : "cast-on edge"} to top · {body}{" "}
              body + {crown.rounds} crown rounds.
              {visibleEdge
                ? ` With the brim down, the ${visibleEdge}-round brim adds about ${((visibleEdge * 10) / rowGauge).toFixed(1)} cm.`
                : ""}
            </p>
          )}
          <p className="garment-help">
            {repeats === 1
              ? "One repeat is a full-circumference chart. Draw different motifs anywhere around it."
              : "Measure gauge in your colourwork. The suggested cast-on is rounded to fit the repeat and shaping."}
          </p>
          {error && <p role="alert">{error}</p>}
          {(fixes.stitches !== undefined || fixes.repeats !== undefined) && (
            <div
              className="garment-fit-fixes"
              aria-label="Ways to make the repeat fit"
            >
              {fixes.stitches !== undefined && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setCount(fixes.stitches!)}
                >
                  Use {fixes.stitches} stitches
                </button>
              )}
              {fixes.repeats !== undefined && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setRepeats(fixes.repeats!)}
                >
                  Keep {count} stitches · use {fixes.repeats}{" "}
                  {fixes.repeats === 1 ? "repeat" : "repeats"}
                </button>
              )}
            </div>
          )}
          {tabsFull && (
            <p role="alert">Close a chart tab before opening this chart.</p>
          )}
          {!hat && (
            <SockMeasurementHelp
              active={activeMeasure}
              onSelect={setActiveMeasure}
            />
          )}
          {(resizeChart || trimArtwork) && (
            <p className="garment-help">
              {trimArtwork
                ? "This plan would change stitches you’ve already drawn. Open a copy to keep the original intact."
                : "The chart will resize around your existing stitches without scaling them."}
            </p>
          )}
          <div className="import-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="primary-button"
              disabled={Boolean(error)}
            >
              {existing
                ? trimArtwork
                  ? "Open resized copy"
                  : hat
                    ? "Apply hat plan"
                    : "Apply sock plan"
                : "Open chart"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
