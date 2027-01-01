"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { ChartDocument } from "@/lib/chart";
import type { ChartLineEdit } from "@/lib/chart-line-edit";

export function ChartLineDialog({
  chart,
  initialColumn,
  initialRow,
  onApply,
  onClose,
}: {
  chart: ChartDocument;
  initialColumn: number;
  initialRow: number;
  onApply: (edit: ChartLineEdit) => void;
  onClose: () => void;
}) {
  const [axis, setAxis] = useState<ChartLineEdit["axis"]>("column");
  const [number, setNumber] = useState(String(initialColumn));
  const [error, setError] = useState("");
  const titleId = useId();
  const positionHintId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  const isColumn = axis === "column";
  const length = isColumn ? chart.width : chart.height;
  const n = Number(number);
  const valid = Number.isInteger(n) && n >= 1 && n <= length;
  function apply(operation: ChartLineEdit["operation"]) {
    if (!valid) return;
    try {
      onApply({ axis, number: n, operation });
      dialog.current?.close();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not edit the chart.",
      );
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="share-preview-dialog chart-line-dialog"
      onClose={onClose}
    >
      <div className="share-preview-heading">
        <h2 id={titleId}>Edit rows &amp; columns</h2>
        <button
          type="button"
          className="close-dialog"
          aria-label="Close row and column editor"
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
      </div>
      <p className="chart-line-intro">
        Add or remove one row or column without stretching the design.
      </p>
      <div className="chart-line-position">
        <div className="two-fields">
          <label>
            Edit a
            <select
              value={axis}
              onChange={(event) => {
                const next = event.target.value as ChartLineEdit["axis"];
                setAxis(next);
                setNumber(
                  String(next === "column" ? initialColumn : initialRow),
                );
                setError("");
              }}
            >
              <option value="column">Column</option>
              <option value="row">Row</option>
            </select>
          </label>
          <label>
            {isColumn ? "Column number" : "Row number"}
            <input
              aria-describedby={positionHintId}
              type="number"
              min={1}
              max={length}
              value={number}
              onChange={(event) => {
                setNumber(event.target.value);
                setError("");
              }}
            />
          </label>
        </div>
        <p className="chart-line-hint" id={positionHintId}>
          {isColumn ? "Count from the left" : "Count from the bottom"} · 1–
          {length}
        </p>
      </div>
      <div className="draft-link-actions chart-line-actions">
        <button
          className="secondary-button"
          type="button"
          disabled={!valid}
          onClick={() => apply("before")}
        >
          {isColumn ? "Add to left" : "Add above"}
        </button>
        <button
          className="secondary-button"
          type="button"
          disabled={!valid}
          onClick={() => apply("after")}
        >
          {isColumn ? "Add to right" : "Add below"}
        </button>
        <button
          className="secondary-button chart-line-remove"
          type="button"
          disabled={!valid}
          onClick={() => apply("remove")}
        >
          {isColumn ? "Remove column" : "Remove row"}
        </button>
      </div>
      {error && (
        <p className="chart-line-error" role="alert">
          {error}
        </p>
      )}
      <p className="chart-line-hint chart-line-footer">
        Changes can be undone.
      </p>
    </dialog>
  );
}
