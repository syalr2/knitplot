"use client";
import { useEffect } from "react";
import { privateAttributionChoiceAllows } from "@/lib/private-attribution-choice";
/** Sync a privacy choice only; never creates a visit or analytics event. */
export function PrivateAttributionPolicy() {
  useEffect(() => {
    if (
      process.env.NEXT_PUBLIC_PRIVATE_ATTRIBUTION_ENABLED !== "true" ||
      (navigator.doNotTrack !== "1" && privateAttributionChoiceAllows())
    )
      return;
    void fetch("/api/attribution/preferences", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ disabled: true }),
    }).catch(() => {});
  }, []);
  return null;
}
