export function DrawingOrientationButton({
  upsideDown,
  onToggle,
  shortcut,
  compact = false,
}: {
  upsideDown: boolean;
  onToggle: () => void;
  shortcut?: string;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      className="secondary-button drawing-orientation-button"
      aria-label={compact ? "Upside down" : undefined}
      aria-pressed={upsideDown}
      aria-keyshortcuts={shortcut}
      title={`Rotate the drawing view 180° without changing the chart.${shortcut ? ` (${shortcut})` : ""}`}
      onClick={onToggle}
    >
      {compact ? "Flip view" : "Upside down"}
    </button>
  );
}
