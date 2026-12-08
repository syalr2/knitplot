import { inject, type BeforeSendEvent } from "@vercel/analytics";
import { sanitizeAnalyticsEvent } from "./usage-analytics";

export function beforeSendSiteAnalytics(event: BeforeSendEvent) {
  return sanitizeAnalyticsEvent(event, window.location.origin);
}

/** Next's Analytics child can suspend. Initialize its supported queue and
 * privacy filter before claiming a landing milestone, without emitting a
 * pageview here. Next's existing route-aware component remains responsible
 * for pageviews and reuses this same script. */
export function initializeSiteAnalytics(): boolean {
  try {
    inject(
      {
        framework: "next",
        disableAutoTrack: true,
        beforeSend: beforeSendSiteAnalytics,
        basePath: process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_BASEPATH,
      },
      process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_CLIENT_CONFIG,
    );
    return typeof window.va === "function";
  } catch {
    // Don't claim a landing if SDK initialization itself failed.
    return false;
  }
}
