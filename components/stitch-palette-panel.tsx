"use client";
import type { Dispatch, SetStateAction } from "react";
import { ChartColourInput } from "./chart-colour-input";
import {
  contrastTextColor,
  stitchActionOptions,
  stitchDisplayColor,
  type ChartDocument,
  type StitchAction,
  type StitchPaletteAction,
} from "@/lib/chart";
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
  const availableStitches = stitchActionOptions.filter(
    (option): option is typeof option & { value: StitchPaletteAction } =>
      option.value !== "knit" &&
      (!document.yoke || yokeStitchOptions.has(option.value)) &&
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
              {!availableStitches.length ? (
                <span>All stitch types have been added.</span>
              ) : null}
            </div>
          </div>
        ) : null}
        <div className="palette-list">
          {stitchPalette.map((action) => {
            const option = stitchActionOptions.find(
              (item) => item.value === action,
            );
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
                    className="stitch-swatch"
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
