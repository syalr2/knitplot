import { analyticsAllowed } from "./analytics-policy";
export function approvedPrivateTestHost(
  host: string,
  configured: string | undefined,
  clerkKey: string | undefined,
) {
  return (
    !!configured &&
    host === configured &&
    /^[a-z0-9-]+\.(trycloudflare\.com|vercel\.app)$/.test(configured) &&
    !!clerkKey?.startsWith("pk_test_")
  );
}
export function privateAttributionEnvironmentAllowed() {
  if (
    process.env.NEXT_PUBLIC_PRIVATE_ATTRIBUTION_ENABLED !== "true" ||
    typeof window === "undefined" ||
    navigator.doNotTrack === "1"
  )
    return false;
  return (
    analyticsAllowed() ||
    approvedPrivateTestHost(
      window.location.hostname,
      process.env.NEXT_PUBLIC_PRIVATE_ATTRIBUTION_TEST_HOST,
      process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    )
  );
}
