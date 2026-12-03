import { useEffect, useId, useRef, useState } from "react";
import type { CellSelection } from "@/lib/chart";
import { selectionSize } from "@/lib/chart-selection";

export function SelectionResizeDialog({
  selection,
  maxWidth,
  maxHeight,
  onResize,
  onClose,
}: {
  selection: CellSelection;
  maxWidth: number;
  maxHeight: number;
  onResize: (width: number, height: number) => void;
  onClose: () => void;
}) {
  const original = selectionSize(selection);
  const [width, setWidth] = useState(String(original.width));
  const [height, setHeight] = useState(String(original.height));
  const [error, setError] = useState("");
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="share-preview-dialog palette-rename-dialog"
      onClose={onClose}
    >
      <h2 id={titleId}>Resize selection</h2>
      <p>
        Changes the selected colourwork. The chart size and stitch symbols stay
        the same.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          try {
            onResize(Number(width), Number(height));
            dialog.current?.close();
          } catch (error) {
            setError(
              error instanceof Error
                ? error.message
                : "Could not resize the selection.",
            );
          }
        }}
      >
        <div className="selection-resize-fields">
          <label>
            Width (stitches)
            <input
              type="number"
              value={width}
              min={1}
              max={maxWidth}
              required
              onChange={(event) => {
                setWidth(event.target.value);
                setError("");
              }}
            />
          </label>
          <label>
            Height (rows)
            <input
              type="number"
              value={height}
              min={1}
              max={maxHeight}
              required
              onChange={(event) => {
                setHeight(event.target.value);
                setError("");
              }}
            />
          </label>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="draft-link-actions">
          <button
            type="submit"
            className="primary-button"
            disabled={
              Number(width) === original.width &&
              Number(height) === original.height
            }
          >
            Resize
          </button>
          <button type="button" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
