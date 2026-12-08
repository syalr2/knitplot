import test from "node:test";
import assert from "node:assert/strict";
import { createPrivateAttributionSender } from "./private-attribution-client";
test("arrival settles before edit/export and only a reviewed compact code leaves the browser", async () => {
  const sent: unknown[] = [];
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const sender = createPrivateAttributionSender(
    () => true,
    async (body) => {
      sent.push(body);
      if (body.stage === "arrival") await pending;
    },
  );
  sender.arrival(
    "?utm_source=instagram&utm_medium=paid_social&utm_campaign=dutch_bunny&utm_content=reel_v9&fbclid=secret&email=private@example.com",
  );
  sender.edit();
  sender.download();
  await Promise.resolve();
  assert.deepEqual(sent, [
    { stage: "arrival", code: "ig_paid_dutch_bunny_v9" },
  ]);
  release();
  await sender.settled();
  assert.deepEqual(sent, [
    { stage: "arrival", code: "ig_paid_dutch_bunny_v9" },
    { stage: "edit" },
    { stage: "download" },
  ]);
  assert.doesNotMatch(JSON.stringify(sent), /secret|private@|fbclid|utm_/);
});
test("blocked, revoked and failed collection never escapes into chart operations", async () => {
  let allowed = false,
    calls = 0;
  const sender = createPrivateAttributionSender(
    () => allowed,
    async () => {
      calls++;
      throw Error("blocked");
    },
  );
  sender.edit();
  sender.download();
  await sender.settled();
  assert.equal(calls, 0);
  allowed = true;
  sender.edit();
  allowed = false;
  await sender.settled();
  assert.equal(calls, 0);
  allowed = true;
  sender.edit();
  sender.download();
  await assert.doesNotReject(sender.settled());
  assert.equal(calls, 2);
});
