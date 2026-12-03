import { useMemo } from "react";
import type { ChartDocument } from "@/lib/chart";
import { chartFloatRounds, maxFloatLimit } from "@/lib/float-warnings";
import { useSyncedDraft } from "./use-synced-draft";

export function FloatWarningsPanel({
  document,
  enabled,
  limit,
  onEnabledChange,
  onLimitChange,
}: {
  document: ChartDocument;
  enabled: boolean;
  limit: number;
  onEnabledChange: (enabled: boolean) => void;
  onLimitChange: (limit: number) => void;
}) {
  const [draft, setDraft] = useSyncedDraft(String(limit), String(limit));
  const rounds = useMemo(
    () => (enabled ? chartFloatRounds(document) : []),
    [document, enabled],
  );
  const warnings = rounds.flatMap(({ part, round, yarns }) => {
    const long = yarns
      .filter(({ length }) => length > limit)
      .sort((a, b) => b.length - a.length);
    return long.length ? [{ part, round, yarns: long }] : [];
  });
  return (
    <details className="settings-group">
      <summary>
        Float warnings{" "}
        {warnings.length > 0 && (
          <small
            className="float-warning-count"
            title={`${warnings.length} rounds flagged`}
          >
            {warnings.length}
          </small>
        )}{" "}
        <span aria-hidden="true">⌄</span>
      </summary>
      <div className="settings-content float-warning-settings">
        <label className="float-warning-toggle">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => onEnabledChange(event.currentTarget.checked)}
          />
          Warn about long floats
        </label>
        <label className="float-warning-limit">
          Warn above
          <input
            type="number"
            aria-label="Warn above this many stitches"
            value={draft}
            min={1}
            max={maxFloatLimit}
            disabled={!enabled}
            onChange={(event) => {
              const value = event.currentTarget.value;
              setDraft(value);
              const next = Number(value);
              if (Number.isInteger(next) && next >= 1 && next <= maxFloatLimit)
                onLimitChange(next);
            }}
            onBlur={() => setDraft(String(limit))}
          />
          stitches
        </label>
        {enabled && (
          <>
            <p>Checks across repeat joins.</p>
            {warnings.length ? (
              <ul
                aria-label="Rounds with long floats"
                className="float-warning-list"
              >
                {warnings.map(({ part, round, yarns }) => (
                  <li key={`${part}-${round}`}>
                    <strong>
                      {part} · Round {round}
                    </strong>
                    {yarns.map(({ id, name, hex, length }) => (
                      <span key={id}>
                        <i
                          aria-hidden="true"
                          style={{ backgroundColor: hex }}
                        />
                        {name}: {length} sts
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            ) : (
              <p role="status">No floats over {limit} stitches.</p>
            )}
          </>
        )}
      </div>
    </details>
  );
}
