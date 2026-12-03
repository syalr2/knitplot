import { useId, useRef, useState } from "react";
import type { ChartDocument } from "@/lib/chart";
import { sockPaletteName } from "@/lib/palette-colours";
import {
  garmentChartLayout,
  resolveSockYarn,
  sockYarnFields,
  type SockYarnField,
} from "@/lib/garment-studio";

const partLabels: Record<SockYarnField, string> = {
  heelYarn: "Heel",
  toeYarn: "Toe",
  cuffYarn: "Cuff",
};
const customChoice = "__sock_custom_colour";
const editCustomChoice = "__sock_edit_custom_colour";

export function SockEditorSettings({
  document,
  onPlan,
  onYarn,
}: {
  document: ChartDocument;
  onPlan: () => void;
  onYarn: (field: SockYarnField, value: string) => void;
}) {
  const picker = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [customField, setCustomField] = useState<SockYarnField>("heelYarn");
  const [draftHex, setDraftHex] = useState("#000000");
  const validHex = /^#?([\da-f]{6})$/i.exec(draftHex.trim())?.[1];
  const layout = garmentChartLayout(document);
  if (layout?.settings.kind !== "sock") return null;
  const { settings } = layout;

  function openPicker(field: SockYarnField, hex: string) {
    setCustomField(field);
    setDraftHex(hex);
    picker.current?.showModal();
  }
  return (
    <>
      <details className="settings-group" open>
        <summary>
          Sock colours <span aria-hidden="true">⌄</span>
        </summary>
        <div className="settings-content sock-section-yarns">
          {sockYarnFields.map((field) => {
            const current = settings[field];
            const resolved = resolveSockYarn(document, current);
            const custom = resolved.number === undefined;
            const label = partLabels[field];
            return (
              <div className="sock-section-yarn" key={field}>
                <label>
                  <span>{label}</span>
                  <select
                    aria-label={`${label} yarn`}
                    value={
                      custom
                        ? customChoice
                        : document.palette[(resolved.number ?? 1) - 1].id
                    }
                    onChange={(e) => {
                      const value = e.currentTarget.value;
                      if (value === customChoice || value === editCustomChoice)
                        openPicker(field, resolved.hex);
                      else onYarn(field, value);
                    }}
                  >
                    {document.palette.map((colour, index) => (
                      <option key={colour.id} value={colour.id}>
                        {sockPaletteName(colour, index)}
                      </option>
                    ))}
                    <option value={customChoice}>
                      {custom ? resolved.hex.toUpperCase() : "Custom colour…"}
                    </option>
                    {custom && (
                      <option value={editCustomChoice}>
                        Edit custom colour…
                      </option>
                    )}
                  </select>
                </label>
                {custom ? (
                  <button
                    type="button"
                    className="swatch sock-edit-yarn-swatch"
                    aria-label={`Edit custom ${label.toLowerCase()} colour`}
                    title="Edit custom colour"
                    style={{ backgroundColor: resolved.hex }}
                    onClick={() => openPicker(field, resolved.hex)}
                  />
                ) : (
                  <span
                    className="swatch"
                    style={{ backgroundColor: resolved.hex }}
                    aria-hidden="true"
                  />
                )}
              </div>
            );
          })}
        </div>
      </details>
      <dialog
        ref={picker}
        aria-labelledby={titleId}
        className="share-preview-dialog palette-rename-dialog sock-colour-dialog"
      >
        <h2 id={titleId}>
          Custom {partLabels[customField].toLowerCase()} colour
        </h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!validHex) return;
            onYarn(customField, `#${validHex.toLowerCase()}`);
            picker.current?.close();
          }}
        >
          <div className="sock-colour-dialog-fields">
            <label>
              Pick a colour
              <input
                type="color"
                value={validHex ? `#${validHex}` : "#000000"}
                onInput={(e) => setDraftHex(e.currentTarget.value)}
              />
            </label>
            <label>
              Hex code
              <input
                value={draftHex}
                onChange={(e) => setDraftHex(e.currentTarget.value)}
                placeholder="#367358"
                spellCheck={false}
              />
            </label>
          </div>
          <div className="draft-link-actions">
            <button
              type="submit"
              className="primary-button"
              disabled={!validHex}
            >
              Apply colour
            </button>
            <button type="button" onClick={() => picker.current?.close()}>
              Cancel
            </button>
          </div>
        </form>
      </dialog>
      <details className="settings-group" open>
        <summary>
          Sock plan <span aria-hidden="true">⌄</span>
        </summary>
        <div className="settings-content studio-plan-summary">
          <p>
            {layout.stitches} stitches around · {settings.repeats}{" "}
            {settings.repeats === 1 ? "repeat" : "repeats"}
          </p>
          <p>
            {Number(layout.stitchGauge.toFixed(1))} stitches ×{" "}
            {Number(layout.rowGauge.toFixed(1))} rounds per 10 cm
          </p>
          <button type="button" className="secondary-button" onClick={onPlan}>
            Edit sock plan
          </button>
        </div>
      </details>
    </>
  );
}
