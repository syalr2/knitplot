import { auth } from "@clerk/nextjs/server";
import { createAttributionGateway } from "@/lib/private-attribution-gateway";
import { accountsConfigured } from "@/lib/auth-config";
export const POST = createAttributionGateway({
  enabled: () => process.env.PRIVATE_ATTRIBUTION_ENABLED === "true",
  backend: () =>
    process.env.PRIVATE_BACKEND_URL && process.env.PRIVATE_BACKEND_TOKEN
      ? {
          url: process.env.PRIVATE_BACKEND_URL,
          token: process.env.PRIVATE_BACKEND_TOKEN,
        }
      : null,
  viewer: async () =>
    accountsConfigured() ? await auth() : { userId: null, sessionId: null },
});
