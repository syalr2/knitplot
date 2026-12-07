"use client";

import { useId, useState } from "react";
import type { ChartDocument } from "@/lib/chart";
import {
  garmentChartLayout,
  hatCrown,
  hatCrownTaperPressure,
  MAX_HAT_PLAIN_GAP,
  type CrownStyle,
  type GarmentSettings,
} from "@/lib/garment-studio";

export function initialHatCrown(settings?: GarmentSettings) {
  return {
    style: settings?.crownStyle ?? "spiral",
    pace: settings?.spiralPlainRounds,
    rounds: settings?.crownDecreaseRounds?.join(", ") ?? "",
    offset: settings?.crownStartOffset ?? 0,
  };
}

type CrownDraft = ReturnType<typeof initialHatCrown>;

export function hatCrownDraftSettings(draft: CrownDraft) {
  const custom = draft.rounds.trim();
  return {
    crownStyle: draft.style,
    spiralPlainRounds: draft.style === "spiral" ? draft.pace : undefined,
    crownDecreaseRounds: custom
      ? custom
          .split(/[\s,]+/)
          .map((round) => (/^\d+$/.test(round) ? Number(round) : NaN))
      : undefined,
    crownStartOffset: draft.offset || undefined,
  };
}

export function planHatCrown(stitches: number, draft: CrownDraft) {
  const settings = hatCrownDraftSettings(draft);
  return hatCrown(stitches, settings.crownStyle, settings.spiralPlainRounds, {
    decreaseRounds: settings.crownDecreaseRounds,
    startOffset: draft.offset,
  });
}

export function HatCrownFields({
  draft,
  setDraft,
  stitches,
}: {
  draft: CrownDraft;
  setDraft: (draft: CrownDraft) => void;
  stitches?: number;
}) {
  const suggested = stitches
    ? planHatCrown(stitches, { ...draft, rounds: "", offset: 0 })
    : undefined;
  return (
    <>
      <label data-tour="hat-crown-style">
        Crown decreases
        <select
          value={draft.style}
          onChange={(e) =>
            setDraft({ ...draft, style: e.target.value as CrownStyle })
          }
        >
          <option value="spiral">Spiral · evenly spaced k2tog</option>
          <option value="paired">Four lines · paired ssk and k2tog</option>
          <option value="centred">Four lines · centred double decreases</option>
        </select>
      </label>
      {draft.style === "spiral" && (
        <label>
          Spiral decrease pace
          <select
            value={draft.pace ?? "automatic"}
            disabled={Boolean(draft.rounds.trim())}
            onChange={(e) =>
              setDraft({
                ...draft,
                pace:
                  e.target.value === "automatic"
                    ? undefined
                    : Number(e.target.value),
              })
            }
          >
            <option value="automatic">Automatic · faster near the tip</option>
            <option value="0">Decrease every round</option>
            <option value="1">1 plain round between decreases</option>
            <option value="2">2 plain rounds between decreases</option>
            <option value="3">3 plain rounds between decreases</option>
          </select>
        </label>
      )}
      <details
        className="hat-custom-crown"
        open={draft.rounds !== "" || draft.offset !== 0 || undefined}
      >
        <summary>Custom decrease placement</summary>
        <label>
          Decrease on crown rounds
          <input
            type="text"
            inputMode="text"
            value={draft.rounds}
            placeholder={suggested?.decreaseRounds.join(", ")}
            onChange={(e) => setDraft({ ...draft, rounds: e.target.value })}
          />
        </label>
        <p className="garment-help">
          {suggested
            ? `Enter ${suggested.decreases} round numbers, separated by commas. `
            : ""}
          Leave blank to use the suggested rounds. Use up to {MAX_HAT_PLAIN_GAP}{" "}
          plain rounds before or between decreases.
          {draft.style === "paired" &&
            " The final closing round is added automatically."}
        </p>
        <label>
          Shift decrease lines (stitches)
          <input
            type="number"
            min={0}
            max={suggested ? suggested.width - 1 : 63}
            value={Number.isNaN(draft.offset) ? "" : draft.offset}
            onChange={(e) =>
              setDraft({
                ...draft,
                offset: e.target.value === "" ? 0 : e.target.valueAsNumber,
              })
            }
          />
        </label>
        <p className="garment-help">
          Moves the start of the crown around the hat without moving the
          colourwork. All sections stay the same width.
        </p>
      </details>
    </>
  );
}

export function HatCrownDialog({
  chart,
  onClose,
  onApply,
}: {
  chart: ChartDocument;
  onClose: () => void;
  onApply: (next: ChartDocument) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState(() => initialHatCrown(chart.garment));
  const [clearColours, setClearColours] = useState(false);
  const layout = garmentChartLayout(chart);
  if (!layout?.valid || layout.settings.kind !== "hat") return null;
  const plan = planHatCrown(layout.stitches, draft);
  const initial = initialHatCrown(layout.settings);
  const oldPlan = planHatCrown(layout.stitches, initial);
  const incompatible =
    Boolean(layout.settings.crownColours) &&
    (draft.style !== initial.style ||
      plan.startOffset !== oldPlan.startOffset ||
      plan.counts.join(",") !== oldPlan.counts.join(","));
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
            <h1 id={id}>Edit crown shaping</h1>
            <p>Adjust the crown without changing the hat chart.</p>
          </div>
          <button
            type="button"
            className="close-dialog"
            aria-label="Close crown shaping"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (plan.placementError || (incompatible && !clearColours)) return;
            onApply({
              ...chart,
              garment: {
                ...layout.settings,
                ...hatCrownDraftSettings(draft),
                crownColours: incompatible
                  ? undefined
                  : layout.settings.crownColours,
              },
            });
            onClose();
          }}
        >
          <div className="garment-fields">
            <HatCrownFields
              draft={draft}
              setDraft={setDraft}
              stitches={layout.stitches}
            />
          </div>
          {plan.placementError ? (
            <p role="alert">{plan.placementError}</p>
          ) : (
            <p className="garment-help">
              {plan.rounds} crown rounds · {plan.remaining} stitches at the
              gather
            </p>
          )}
          {!plan.placementError &&
            hatCrownTaperPressure(
              plan.counts,
              layout.stitchGauge,
              layout.rowGauge,
            ) > 1.15 && (
              <p className="garment-help">
                At this gauge, these decreases are steep enough that the fabric
                may gather. Add a plain round between decreases for a smoother
                crown.
              </p>
            )}
          {incompatible && (
            <label>
              <input
                type="checkbox"
                checked={clearColours}
                onChange={(e) => setClearColours(e.target.checked)}
              />
              Clear crown colourwork when applying this new stitch layout.
            </label>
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
              disabled={
                Boolean(plan.placementError) || (incompatible && !clearColours)
              }
            >
              Apply crown shaping
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
