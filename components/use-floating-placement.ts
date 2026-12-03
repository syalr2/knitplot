import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

const settleDelay = 500;

/** Preview a series of nudges, then commit only its last destination. */
export function useFloatingPlacement<T>() {
  const [value, setValue] = useState<T | null>(null);
  const pending = useRef<{ value: T; commit: (value: T) => void } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heldArrows = useRef(new Set<string>());
  const settle = useCallback((commit = true) => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    const placement = pending.current;
    if (!placement) return;
    pending.current = null;
    setValue(null);
    if (commit) placement.commit(placement.value);
  }, []);
  const defer = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current =
      pending.current && heldArrows.current.size === 0
        ? setTimeout(settle, settleDelay)
        : null;
  }, [settle]);

  useEffect(() => {
    const isNudgeButton = (event: Event) =>
      event.target instanceof Element &&
      !!event.target.closest("[data-selection-nudge]");
    const pointer = (event: PointerEvent) => {
      if (pending.current && !isNudgeButton(event)) flushSync(() => settle());
    };
    const key = (event: KeyboardEvent) => {
      if (event.key.startsWith("Arrow")) {
        heldArrows.current.add(event.key);
        defer();
        return;
      }
      if (
        !pending.current ||
        ["Shift", "Control", "Meta", "Alt"].includes(event.key) ||
        (isNudgeButton(event) && ["Enter", " "].includes(event.key))
      )
        return;
      if (event.key === "Escape") {
        flushSync(() => settle(false));
        event.preventDefault();
        event.stopImmediatePropagation();
      } else flushSync(() => settle());
    };
    const keyUp = (event: KeyboardEvent) => {
      if (heldArrows.current.delete(event.key)) defer();
    };
    const blur = () => {
      heldArrows.current.clear();
      defer();
    };
    window.addEventListener("pointerdown", pointer, true);
    window.addEventListener("keydown", key, true);
    window.addEventListener("keyup", keyUp, true);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("pointerdown", pointer, true);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("keyup", keyUp, true);
      window.removeEventListener("blur", blur);
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, [defer, settle]);

  return {
    value,
    current: () => pending.current?.value ?? null,
    schedule(next: T, commit: (value: T) => void) {
      pending.current = { value: next, commit };
      setValue(next);
      defer();
    },
    cancel: () => settle(false),
  };
}
