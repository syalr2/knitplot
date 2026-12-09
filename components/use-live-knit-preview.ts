import { startTransition, useEffect, useMemo, useState } from "react";
import type { ChartDocument } from "@/lib/chart";
import type { PreviewSettings } from "@/lib/chart-schema";
import { samePreviewFabric } from "@/lib/preview-freshness";

const settleMs = 100;

type Repeat = Pick<PreviewSettings, "repeatX" | "repeatY" | "repeatStyle">;

/** Keep the last requested image visible; send only a settled edit to the renderers. */
export function useLiveKnitPreview(
  tabId: string,
  document: ChartDocument,
  { repeatX, repeatY, repeatStyle }: Repeat,
  enabled: boolean,
) {
  const input = useMemo(
    () => ({ tabId, document, repeatX, repeatY, repeatStyle }),
    [tabId, document, repeatX, repeatY, repeatStyle],
  );
  const [snapshot, setSnapshot] = useState(input);
  const sameTab = snapshot.tabId === tabId;
  const displayed = sameTab ? snapshot : input;
  const pending = useMemo(
    () =>
      displayed.repeatX !== repeatX ||
      displayed.repeatY !== repeatY ||
      displayed.repeatStyle !== repeatStyle ||
      !samePreviewFabric(displayed.document, document),
    [displayed, document, repeatX, repeatY, repeatStyle],
  );

  useEffect(() => {
    if (!enabled || (sameTab && !pending)) return;
    const timer = window.setTimeout(
      () => {
        startTransition(() => setSnapshot(input));
      },
      sameTab ? settleMs : 0,
    );
    return () => window.clearTimeout(timer);
  }, [enabled, input, pending, sameTab]);

  return {
    displayed,
    pending,
    refresh: () => setSnapshot({ ...input, document: { ...document } }),
  };
}
