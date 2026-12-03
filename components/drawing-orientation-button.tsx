export function DrawingOrientationButton({
  upsideDown,
  onToggle,
  shortcut,
}: {
  upsideDown: boolean;
  onToggle: () => void;
  shortcut?: string;
}) {
  return (
    <button
      type="button"
      className="secondary-button drawing-orientation-button"
      aria-pressed={upsideDown}
      aria-keyshortcuts={shortcut}
      title={`Rotate the drawing view 180° without changing the chart.${shortcut ? ` (${shortcut})` : ""}`}
      onClick={onToggle}
    >
      Upside down
    </button>
  );
}
