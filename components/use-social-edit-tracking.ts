"use client";
import { useEffect, useRef } from "react";
import type { ChartDocument } from "@/lib/chart";
import { recordSocialFirstEdit } from "@/lib/social-attribution";
import { recordPrivateEdit } from "@/lib/private-attribution-client";
import { chartDesignChanged } from "@/lib/chart-design-change";
export function useSocialEditTracking(
  document: ChartDocument,
  tabId: string,
  confirmed = recordSocialFirstEdit,
) {
  const pending = useRef<{ document: ChartDocument; tabId: string } | null>(
    null,
  );
  useEffect(() => {
    const before = pending.current;
    pending.current = null;
    if (
      before &&
      before.tabId === tabId &&
      chartDesignChanged(before.document, document)
    ) {
      confirmed();
      recordPrivateEdit();
    }
  }, [document, tabId, confirmed]);
  return () => {
    pending.current = { document, tabId };
  };
}
