import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { createPrivatePreferences } from "./private-attribution-preferences";
import { adSlotFromSearch, approvedAdSlot } from "./private-attribution-slots";
test("opt-out is same-origin, sticky and clears visit cookies only after private erasure succeeds", async () => {
  let available = false,
    calls = 0;
  const p = createPrivatePreferences(async () => {
    calls++;
    return available;
  });
  const req = (origin = "https://knitplot.art", disabled = true) =>
    new NextRequest("https://knitplot.art/api/attribution/preferences", {
      method: "POST",
      headers: { origin, cookie: `__Host-kp-cohort=${"a".repeat(64)}` },
      body: JSON.stringify({ disabled }),
    });
  assert.equal((await p.POST(req("https://evil.example"))).status, 403);
  assert.equal(calls, 0);
  const pending = await p.POST(req());
  assert.deepEqual(await pending.json(), {
    disabled: true,
    erasurePending: true,
  });
  assert.match(pending.headers.get("set-cookie")!, /__Host-kp-optout=1/);
  assert.doesNotMatch(pending.headers.get("set-cookie")!, /__Host-kp-cohort=/);
  available = true;
  const erased = await p.POST(req());
  assert.deepEqual(await erased.json(), {
    disabled: true,
    erasurePending: false,
  });
  assert.match(erased.headers.get("set-cookie")!, /__Host-kp-cohort=;/);
  assert.match(erased.headers.get("set-cookie")!, /HttpOnly/);
  const result = await p.GET(
    new NextRequest("https://knitplot.art/api/attribution/preferences", {
      headers: { cookie: "__Host-kp-optout=1" },
    }),
  );
  assert.deepEqual(await result.json(), {
    disabled: true,
    erasurePending: false,
  });
  assert.deepEqual(
    await (await p.POST(req("https://knitplot.art", false))).json(),
    { disabled: false, erasurePending: false },
  );
});
test("only exact reviewed platform/creative/placement tags survive; duplicates and raw ad IDs do not", () => {
  const code = "ig_paid_dutch_bunny_v9",
    slot = code + "_reels_a";
  assert.equal(adSlotFromSearch("?kp_slot=" + slot, code), slot);
  assert.equal(
    adSlotFromSearch("?kp_slot=" + slot + "&kp_slot=" + slot, code),
    undefined,
  );
  assert.equal(approvedAdSlot("fb_paid_dutch_bunny_v9", slot), false);
  assert.equal(approvedAdSlot(code, "1234567890"), false);
  assert.equal(approvedAdSlot("ig_organic_profile", slot), false);
});

test("Do Not Track cannot be overridden by an allow request", async () => {
  const p = createPrivatePreferences(async () => true);
  const req = new NextRequest(
    "https://knitplot.art/api/attribution/preferences",
    {
      method: "POST",
      headers: { origin: "https://knitplot.art", dnt: "1" },
      body: JSON.stringify({ disabled: false }),
    },
  );
  const result = await p.POST(req);
  assert.deepEqual(await result.json(), {
    disabled: true,
    erasurePending: false,
  });
  const current = await p.GET(
    new NextRequest("https://knitplot.art/api/attribution/preferences", {
      headers: { dnt: "1" },
    }),
  );
  assert.equal((await current.json()).enforcedByDnt, true);
});

test("repeated allow preserves the fixed cohort; pending erasure must finish before opt-in", async () => {
  let available = false,
    calls = 0;
  const p = createPrivatePreferences(async () => {
    calls++;
    return available;
  });
  const req = (off: boolean) =>
    new NextRequest("https://knitplot.art/api/attribution/preferences", {
      method: "POST",
      headers: {
        origin: "https://knitplot.art",
        cookie: `__Host-kp-cohort=${"a".repeat(64)}${off ? "; __Host-kp-optout=1" : ""}`,
      },
      body: JSON.stringify({ disabled: false }),
    });
  const unchanged = await p.POST(req(false));
  assert.equal(calls, 0);
  assert.doesNotMatch(
    unchanged.headers.get("set-cookie")!,
    /__Host-kp-cohort=/,
  );
  const pending = await p.POST(req(true));
  assert.deepEqual(await pending.json(), {
    disabled: true,
    erasurePending: true,
  });
  assert.doesNotMatch(pending.headers.get("set-cookie")!, /__Host-kp-cohort=/);
  available = true;
  const allowed = await p.POST(req(true));
  assert.deepEqual(await allowed.json(), {
    disabled: false,
    erasurePending: false,
  });
  assert.match(allowed.headers.get("set-cookie")!, /__Host-kp-cohort=;/);
});
