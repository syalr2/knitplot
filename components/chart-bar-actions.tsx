type Transform = {
  label: string;
  title?: string;
  icon: string;
  disabled?: boolean;
  onClick: () => void;
};

export function ChartBarActions({
  transforms,
  transformLabel,
  undo,
  redo,
  canUndo,
  canRedo,
}: {
  transforms: readonly Transform[];
  transformLabel: string;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}) {
  return (
    <>
      <div className="transform-controls" aria-label={transformLabel}>
        {transforms.map((action) => (
          <button
            key={action.icon}
            type="button"
            aria-label={action.label}
            title={action.title ?? action.label}
            disabled={action.disabled}
            onClick={action.onClick}
            className={
              action.icon === "90°" ? "rotate-chart-button" : undefined
            }
          >
            {action.icon}
          </button>
        ))}
      </div>
      <div className="undo-controls" aria-label="Edit history">
        <button
          type="button"
          aria-label="Undo"
          title="Undo"
          onClick={undo}
          disabled={!canUndo}
        >
          ↺
        </button>
        <button
          type="button"
          aria-label="Redo"
          title="Redo"
          onClick={redo}
          disabled={!canRedo}
        >
          ↻
        </button>
      </div>
    </>
  );
}
