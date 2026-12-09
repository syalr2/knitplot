import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { sameAttributionOrigin } from "./private-attribution-origin";
test("test proxy accepts only the explicit HTTPS host plus TEST key; live auth and other origins stay blocked", () => {
  const keys = [
      "PRIVATE_ATTRIBUTION_TEST_PROXY",
      "PRIVATE_STAGING_ORIGIN",
      "CLERK_SECRET_KEY",
    ],
    old = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  const req = (
    origin = "https://stage.trycloudflare.com",
    host = "stage.trycloudflare.com",
  ) =>
    new NextRequest("http://localhost:3082/api/attribution", {
      method: "POST",
      headers: { origin, "x-forwarded-host": host },
    });
  try {
    Object.assign(process.env, {
      PRIVATE_ATTRIBUTION_TEST_PROXY: "true",
      PRIVATE_STAGING_ORIGIN: "https://stage.trycloudflare.com",
      CLERK_SECRET_KEY: "sk_test_fixture",
    });
    assert.equal(sameAttributionOrigin(req()), true);
    assert.equal(sameAttributionOrigin(req("https://evil.example")), false);
    assert.equal(
      sameAttributionOrigin(req(undefined, "other.trycloudflare.com")),
      false,
    );
    process.env.CLERK_SECRET_KEY = "sk_live_fixture";
    assert.equal(sameAttributionOrigin(req()), false);
    process.env.CLERK_SECRET_KEY = "sk_test_fixture";
    delete process.env.PRIVATE_ATTRIBUTION_TEST_PROXY;
    assert.equal(sameAttributionOrigin(req()), false);
  } finally {
    for (const k of keys)
      if (old[k] === undefined) delete process.env[k];
      else process.env[k] = old[k];
  }
});
