"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { useSyncedDraft } from "./use-synced-draft";

export function ChartColourInput({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: string;
  onCommit: (hex: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useSyncedDraft(value, value);
  const commit = useEffectEvent((hex: string) => {
    if (hex.toLowerCase() !== value.toLowerCase()) onCommit(hex);
  });

  useEffect(() => {
    const field = input.current!;
    // Only the native change event finalizes the pick. React's onChange can
    // fire for intermediate input events while the native picker is moving.
    const onChange = () => commit(field.value);
    field.addEventListener("change", onChange);
    return () => field.removeEventListener("change", onChange);
  }, []);

  return (
    <span className="palette-colour-edit" title={label}>
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        width="15"
        height="15"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m4 12.5-.75 4.25 4.25-.75 8.3-8.3a2.5 2.5 0 0 0-3.5-3.5zM11 5.5 14.5 9" />
      </svg>
      <input
        ref={input}
        type="color"
        aria-label={label}
        value={draft}
        onInput={(event) => setDraft(event.currentTarget.value)}
        onBlur={() => setDraft(value)}
      />
    </span>
  );
}
