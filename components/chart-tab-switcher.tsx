"use client";

import { useId, useRef, useState } from "react";
import type { ChartTab } from "@/lib/workspace";

export function ChartTabSwitcher({
  tabs,
  active,
  onSwitch,
}: {
  tabs: readonly ChartTab[];
  active: string;
  onSwitch: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  function closeAndFocus() {
    setOpen(false);
    trigger.current?.focus();
  }
  if (tabs.length < 2) return null;
  return (
    <div
      className="file-menu chart-tab-switcher"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (!open || event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        closeAndFocus();
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="new-chart-tab chart-tab-switcher-trigger"
        aria-label={`Jump to an open chart (${tabs.length})`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        title="Jump to an open chart"
        onClick={() => setOpen(!open)}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
          aria-hidden="true"
        >
          <rect x="2.5" y="4.5" width="11" height="9" rx="1.5" />
          <path d="M4.5 2.5h6.8M5.2 8h5.6m-5.6 2.5h5.6" strokeLinecap="round" />
        </svg>
        <span>{tabs.length}</span>
      </button>
      {open && (
        <div
          id={id}
          className="file-menu-popover chart-tab-list"
          role="group"
          aria-label="Jump to chart"
        >
          <p className="file-menu-section-label">Open charts</p>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-current={tab.id === active ? "true" : undefined}
              onClick={() => {
                onSwitch(tab.id);
                closeAndFocus();
              }}
            >
              <span>{tab.document.name.trim() || "Untitled chart"}</span>
              {tab.id === active && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
