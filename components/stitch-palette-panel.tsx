"use client";
import { useState, type Dispatch, type SetStateAction } from "react";
import { ChartColourInput } from "./chart-colour-input";
import {
  cableAction,
  contrastTextColor,
  isNumberedCable,
  isUnrenderedStitch,
  stitchActionOptions,
  stitchChartSpan,
  stitchDisplayColor,
  stitchOption,
  type CableHold,
  type ChartDocument,
  type StitchAction,
  type StitchPaletteAction,
} from "@/lib/chart";
import {
  threeGroupCableAction,
  twoGroupCableAction,
  type CableDirection,
  type CableUnder,
} from "@/lib/cable-cross";

type CableKind = "equal" | "split" | "three";
const yokeStitchOptions = new Set<StitchAction>(["purl", "m1l", "m1r"]);
type Props = {
  document: ChartDocument;
  structureAction: StitchAction | null;
  stitchPickerOpen: boolean;
  stitchPalette: StitchPaletteAction[];
  setStructureAction: Dispatch<SetStateAction<StitchAction | null>>;
  setStitchPickerOpen: Dispatch<SetStateAction<boolean>>;
  addStitchToPalette: (action: StitchPaletteAction) => void;
  selectStitchAction: (action: StitchAction) => void;
  changeStitchColor: (action: StitchPaletteAction, hex: string) => void;
  removeStitchFromPalette: (action: StitchPaletteAction) => void;
  resetStitchColor: (action: StitchPaletteAction) => void;
};
export function StitchPalettePanel({
  document,
  structureAction,
  stitchPickerOpen,
  stitchPalette,
  setStructureAction,
  setStitchPickerOpen,
  addStitchToPalette,
  selectStitchAction,
  changeStitchColor,
  removeStitchFromPalette,
  resetStitchColor,
}: Props) {
  const [cableWidth, setCableWidth] = useState("4");
  const [cableHold, setCableHold] = useState<CableHold>("f");
  const [cableKind, setCableKind] = useState<CableKind>("equal");
  const [cableDirection, setCableDirection] = useState<CableDirection>("l");
  const [cableOver, setCableOver] = useState("2");
  const [cableUnder, setCableUnder] = useState("1");
  const [stitchUnder, setStitchUnder] = useState<CableUnder>("p");
  const maxCableWidth = document.width - (document.width % 2);
  const showCablePicker =
    !document.yoke && !document.garment && maxCableWidth >= 2;
  const width = Number(cableWidth);
  const cable =
    cableKind === "split"
      ? twoGroupCableAction(
          Number(cableOver),
          Number(cableUnder),
          cableDirection,
          stitchUnder,
          document.width,
        )
      : cableKind === "three"
        ? document.width >= 5
          ? threeGroupCableAction(cableDirection)
          : null
        : width <= maxCableWidth
          ? cableAction(width, cableHold)
          : null;
  const cableOption = cable ? stitchOption(cable) : undefined;
  const availableStitches = stitchActionOptions.filter(
    (option): option is typeof option & { value: StitchPaletteAction } =>
      option.value !== "knit" &&
      !isNumberedCable(option.value) &&
      (!document.yoke || yokeStitchOptions.has(option.value)) &&
      (!document.garment || !isUnrenderedStitch(option.value)) &&
      !stitchPalette.includes(option.value),
  );
  return (
    <details
      className="settings-group stitch-settings"
      data-tour="stitches"
      open
    >
      <summary>
        Stitches <span aria-hidden="true">⌄</span>
      </summary>
      <div className="settings-content">
        <div className="sidebar-actions stitch-palette-actions">
          <button
            type="button"
            className="secondary-button sidebar-action"
            aria-expanded={stitchPickerOpen}
            onClick={() => {
              if (stitchPickerOpen) setStructureAction(null);
              setStitchPickerOpen((open) => !open);
            }}
          >
            + Add stitch
          </button>
          <button
            type="button"
            className="secondary-button sidebar-action"
            aria-pressed={structureAction === "knit"}
            onClick={() => selectStitchAction("knit")}
          >
            Remove stitch
          </button>
        </div>
        {stitchPickerOpen ? (
          <div className="stitch-picker" aria-label="Stitch tools">
            <p>Add a stitch type to this chart’s palette.</p>
            <div>
              {availableStitches.map((option) => (
                <button
                  key={option.value}
                  title={option.help}
                  onClick={() => addStitchToPalette(option.value)}
                >
                  {option.shortLabel}
                </button>
              ))}
              {!availableStitches.length && !showCablePicker ? (
                <span>All stitch types have been added.</span>
              ) : null}
            </div>
            {showCablePicker ? (
              <fieldset className="cable-picker">
                <legend>Custom cable</legend>
                <div className="cable-picker-fields cable-picker-wide">
                  <label>
                    Cable type
                    <select
                      value={cableKind}
                      onChange={(event) =>
                        setCableKind(event.target.value as CableKind)
                      }
                    >
                      <option value="equal">Equal knit groups</option>
                      <option value="split">
                        Two-group cross (knit or purl)
                      </option>
                      <option value="three" disabled={document.width < 5}>
                        2/1/2 purl cross
                      </option>
                    </select>
                  </label>
                </div>
                {cableKind === "equal" ? (
                  <div className="cable-picker-fields">
                    <label>
                      Cable stitches
                      <input
                        type="number"
                        min={2}
                        max={maxCableWidth}
                        step={2}
                        value={cableWidth}
                        aria-describedby="cable-picker-hint"
                        onChange={(event) => setCableWidth(event.target.value)}
                      />
                    </label>
                    <label>
                      Hold
                      <select
                        value={cableHold}
                        onChange={(event) =>
                          setCableHold(event.target.value === "b" ? "b" : "f")
                        }
                      >
                        <option value="f">Front</option>
                        <option value="b">Back</option>
                      </select>
                    </label>
                  </div>
                ) : (
                  <>
                    {cableKind === "split" ? (
                      <div className="cable-picker-fields">
                        <label>
                          Stitches over
                          <input
                            type="number"
                            min={1}
                            max={document.width - 1}
                            step={1}
                            value={cableOver}
                            onChange={(event) =>
                              setCableOver(event.target.value)
                            }
                          />
                        </label>
                        <label>
                          Stitches under
                          <input
                            type="number"
                            min={1}
                            max={document.width - 1}
                            step={1}
                            value={cableUnder}
                            onChange={(event) =>
                              setCableUnder(event.target.value)
                            }
                          />
                        </label>
                      </div>
                    ) : null}
                    <div
                      className={`cable-picker-fields${cableKind === "three" ? " cable-picker-wide" : ""}`}
                    >
                      <label>
                        Cross
                        <select
                          value={cableDirection}
                          onChange={(event) =>
                            setCableDirection(
                              event.target.value === "r" ? "r" : "l",
                            )
                          }
                        >
                          <option value="l">Left</option>
                          <option value="r">Right</option>
                        </select>
                      </label>
                      {cableKind === "split" ? (
                        <label>
                          Work under
                          <select
                            value={stitchUnder}
                            onChange={(event) =>
                              setStitchUnder(
                                event.target.value === "k" ? "k" : "p",
                              )
                            }
                          >
                            <option value="k">Knit</option>
                            <option value="p">Purl</option>
                          </select>
                        </label>
                      ) : null}
                    </div>
                  </>
                )}
                <p id="cable-picker-hint">
                  {cableKind === "equal"
                    ? `Even count, split equally. Choose 2–${maxCableWidth} stitches.`
                    : cableKind === "three"
                      ? "Two knit groups cross around one purl stitch."
                      : `Choose two groups that fit within ${document.width} stitches total.`}
                </p>
                <button
                  type="button"
                  disabled={!cable}
                  onClick={() => {
                    if (cable) addStitchToPalette(cable);
                  }}
                >
                  {cable && cableOption
                    ? `${stitchPalette.includes(cable) ? "Use" : "Add"} ${cableOption.shortLabel}`
                    : "Add cable"}
                </button>
              </fieldset>
            ) : null}
          </div>
        ) : null}
        {structureAction && stitchChartSpan(structureAction) > 1 ? (
          <p className="empty-stitch-palette">
            Click the leftmost of {stitchChartSpan(structureAction)} cells to
            place the cable.
          </p>
        ) : null}
        <div className="palette-list">
          {stitchPalette.map((action) => {
            const option = stitchOption(action);
            const displayColor = stitchDisplayColor(document, action);
            return (
              <div
                className={`palette-row ${structureAction === action ? "selected" : ""}`}
                key={action}
              >
                <button
                  className="swatch-button"
                  aria-pressed={structureAction === action}
                  aria-label={`Draw ${option?.label ?? action}`}
                  onClick={() => selectStitchAction(action)}
                >
                  <span
                    className={`stitch-swatch${action.startsWith("x") ? " stitch-swatch-cross" : ""}`}
                    style={{
                      background: displayColor,
                      color: contrastTextColor(displayColor),
                    }}
                  >
                    {action === "no-stitch" ? "—" : option?.shortLabel}
                  </span>
                  <span className="palette-name">
                    <span>{option?.label ?? action}</span>
                    <span className="palette-hex">
                      {document.stitchColors?.[action]
                        ? displayColor.toUpperCase()
                        : action === "no-stitch"
                          ? "No fabric"
                          : "Use yarn colour"}
                    </span>
                  </span>
                </button>
                <ChartColourInput
                  value={displayColor}
                  label={`Change ${option?.label ?? action} display colour`}
                  onCommit={(hex) => changeStitchColor(action, hex)}
                />
                <button
                  className="remove-button"
                  aria-label={`Remove ${option?.label ?? action} from stitch palette`}
                  title="Remove from palette; existing chart symbols will stay"
                  onClick={() => removeStitchFromPalette(action)}
                >
                  ×
                </button>
                {document.stitchColors?.[action] ? (
                  <button
                    className="text-button stitch-color-reset"
                    title="Reset display colour"
                    onClick={() => resetStitchColor(action)}
                  >
                    {action === "no-stitch" ? "Reset" : "Use yarn colour"}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
        {!stitchPalette.length ? (
          <p className="empty-stitch-palette">
            Add a stitch type to draw it on the chart.
          </p>
        ) : null}
      </div>
    </details>
  );
}
