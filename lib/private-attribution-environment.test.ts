import test from "node:test";
import assert from "node:assert/strict";
import { approvedPrivateTestHost } from "./private-attribution-environment";
test("private staging requires an exact explicitly configured host and TEST Clerk key; never broadens Vercel analytics", () => {
  assert.equal(
    approvedPrivateTestHost(
      "test.trycloudflare.com",
      "test.trycloudflare.com",
      "pk_test_fixture",
    ),
    true,
  );
  assert.equal(
    approvedPrivateTestHost(
      "test.trycloudflare.com",
      "test.trycloudflare.com",
      "pk_live_fixture",
    ),
    false,
  );
  assert.equal(
    approvedPrivateTestHost(
      "other.trycloudflare.com",
      "test.trycloudflare.com",
      "pk_test_fixture",
    ),
    false,
  );
  assert.equal(
    approvedPrivateTestHost("knitplot.art", "knitplot.art", "pk_test_fixture"),
    false,
  );
  assert.equal(
    approvedPrivateTestHost(
      "test.trycloudflare.com",
      undefined,
      "pk_test_fixture",
    ),
    false,
  );
});
