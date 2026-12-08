import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { createAttributionGateway } from "./private-attribution-gateway";
test("gateway rejects disabled/cross-origin/DNT/oversized traffic and forwards only reviewed data and server auth", async () => {
  const original = globalThis.fetch;
  const seen: { headers: Headers; body: unknown }[] = [];
  globalThis.fetch = async (_url, init) => {
    seen.push({
      headers: new Headers(init?.headers),
      body: JSON.parse(String(init?.body)),
    });
    return Response.json({ accepted: true, accountId: "must-not-return" });
  };
  const request = (body: unknown, headers: Record<string, string> = {}) =>
    new NextRequest("https://knitplot.art/api/attribution", {
      method: "POST",
      headers: {
        origin: "https://knitplot.art",
        "content-type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
    });
  let enabled = false;
  const gateway = createAttributionGateway({
    enabled: () => enabled,
    backend: () => ({ url: "https://private.example/", token: "t".repeat(64) }),
    viewer: async () => ({
      userId: "verified-user",
      sessionId: "verified-session",
    }),
  });
  try {
    assert.equal((await gateway(request({ stage: "edit" }))).status, 404);
    enabled = true;
    assert.equal(
      (
        await gateway(
          request({ stage: "edit" }, { origin: "https://evil.example" }),
        )
      ).status,
      403,
    );
    assert.equal(
      (await gateway(request({ stage: "edit" }, { dnt: "1" }))).status,
      204,
    );
    assert.equal(
      (await gateway(request({ stage: "edit", raw: "x".repeat(3000) }))).status,
      413,
    );
    assert.equal(
      (
        await gateway(
          request({ stage: "edit" }, { cookie: "__Host-kp-optout=1" }),
        )
      ).status,
      204,
    );
    assert.equal(seen.length, 0);
    const r = await gateway(
      request(
        {
          stage: "arrival",
          code: "ig_paid_dutch_bunny_v9",
          email: "secret",
          fbclid: "secret",
          userId: "forged",
        },
        {
          cookie: `__Host-kp-cohort=${"a".repeat(64)}; __session=secret`,
          "x-auth-user": "forged",
          referer: "https://sensitive.example/",
        },
      ),
    );
    assert.deepEqual(await r.json(), { accepted: true });
    assert.deepEqual(seen[0].body, {
      stage: "arrival",
      code: "ig_paid_dutch_bunny_v9",
    });
    assert.equal(
      seen[0].headers.get("cookie"),
      `__Host-kp-cohort=${"a".repeat(64)}`,
    );
    assert.equal(seen[0].headers.get("x-auth-user"), "");
    assert.equal(seen[0].headers.has("referer"), false);
    await gateway(request({ stage: "signup_complete", userId: "forged" }));
    assert.equal(seen[1].headers.get("x-auth-user"), "verified-user");
    assert.deepEqual(seen[1].body, { stage: "signup_complete" });
    await gateway(request({ stage: "arrival", code: "unreviewed-secret" }));
    assert.deepEqual(seen[2].body, { stage: "arrival" });
    globalThis.fetch = async () => {
      throw Error("blocked");
    };
    assert.equal((await gateway(request({ stage: "edit" }))).status, 503);
  } finally {
    globalThis.fetch = original;
  }
});
