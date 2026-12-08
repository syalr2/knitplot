"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import {
  recordSocialArrival,
  recordSocialSignupEntry,
} from "@/lib/social-attribution";
import { recordPrivateArrival } from "@/lib/private-attribution-client";
import { Analytics } from "@vercel/analytics/next";
import {
  beforeSendSiteAnalytics,
  initializeSiteAnalytics,
} from "@/lib/site-analytics-init";

export function SiteAnalytics() {
  const pathname = usePathname();
  useEffect(() => {
    if (!initializeSiteAnalytics()) return;
    recordSocialArrival(window.location.search, document.referrer);
    recordPrivateArrival(window.location.search);
    recordSocialSignupEntry(pathname);
  }, [pathname]);
  return <Analytics beforeSend={beforeSendSiteAnalytics} />;
}
