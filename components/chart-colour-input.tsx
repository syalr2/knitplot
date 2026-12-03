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
    <input
      ref={input}
      type="color"
      aria-label={label}
      value={draft}
      onInput={(event) => setDraft(event.currentTarget.value)}
      onBlur={() => setDraft(value)}
    />
  );
}
