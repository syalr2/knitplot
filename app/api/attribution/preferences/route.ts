import { createPrivatePreferences } from "@/lib/private-attribution-preferences";
const handlers = createPrivatePreferences(async (key) => {
  const base = process.env.PRIVATE_BACKEND_URL,
    token = process.env.PRIVATE_BACKEND_TOKEN;
  if (!base || !token || new URL(base).protocol !== "https:") return false;
  const r = await fetch(new URL("forget", base), {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ key }),
  });
  return r.ok;
});
export const GET = handlers.GET;
export const POST = handlers.POST;
