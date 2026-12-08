"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import {
  recordSocialArrival,
  recordSocialSignupEntry,
} from "@/lib/social-attribution";
import { Analytics } from "@vercel/analytics/next";
import { sanitizeAnalyticsEvent } from "@/lib/usage-analytics";

export function SiteAnalytics() {
  const pathname = usePathname();
  useEffect(() => {
    recordSocialArrival(window.location.search, document.referrer);
    recordSocialSignupEntry(pathname);
  }, [pathname]);
  return (
    <Analytics
      beforeSend={(event) =>
        sanitizeAnalyticsEvent(event, window.location.origin)
      }
    />
  );
}
