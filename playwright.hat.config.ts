import { defineConfig, devices } from "@playwright/test";

// Hat Studio is deliberately excluded from the public production build.
export default defineConfig({
  testDir: "./e2e",
  testMatch: [
    "hat-studio.spec.ts",
    "sidebar-layout.spec.ts",
    "topbar-layout.spec.ts",
  ],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://127.0.0.1:3046",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3046",
    url: "http://127.0.0.1:3046",
    reuseExistingServer: !process.env.CI,
    env: {
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "",
      CLERK_SECRET_KEY: "",
      DATABASE_URL: "",
    },
  },
});
