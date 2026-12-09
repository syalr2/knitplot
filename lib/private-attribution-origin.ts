import type { NextRequest } from "next/server";
export function sameAttributionOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin === req.nextUrl.origin) return true;
  // Local HTTPS test tunnel terminates TLS before the development Next worker.
  if (
    process.env.PRIVATE_ATTRIBUTION_TEST_PROXY !== "true" ||
    !process.env.CLERK_SECRET_KEY?.startsWith("sk_test_") ||
    !origin ||
    origin !== process.env.PRIVATE_STAGING_ORIGIN
  )
    return false;
  try {
    return (
      new URL(origin).protocol === "https:" &&
      new URL(origin).host === req.headers.get("x-forwarded-host")
    );
  } catch {
    return false;
  }
}
