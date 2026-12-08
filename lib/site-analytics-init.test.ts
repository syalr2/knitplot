import assert from "node:assert/strict";
import { test } from "node:test";
import { track } from "@vercel/analytics";
import { initializeSiteAnalytics } from "./site-analytics-init";
import { createSocialAttribution, socialLinkUrl } from "./social-attribution";

test("cold SDK queues filter before both platforms' landings; remount/reload don't duplicate milestones or pageviews", () => {
  const prior = ["window", "document"].map(
    (k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const,
  );
  const env = process.env.NODE_ENV;
  try {
    Reflect.set(process.env, "NODE_ENV", "production");
    for (const platform of ["ig", "fb"]) {
      const stored = new Map<string, string>();
      const storage = {
        getItem: (k: string) => stored.get(k) ?? null,
        setItem: (k: string, v: string) => {
          stored.set(k, v);
        },
        removeItem: (k: string) => {
          stored.delete(k);
        },
      };
      const freshBrowser = () => {
        const scripts: { src: string; dataset: Record<string, string> }[] = [];
        const win = {
          location: { origin: "https://knitplot.art" },
          va: undefined,
          vaq: [] as [string, unknown?][],
        };
        const doc = {
          head: {
            querySelector: () => scripts[0] ?? null,
            appendChild: (s: (typeof scripts)[number]) => {
              scripts.push(s);
            },
          },
          createElement: () => ({ src: "", dataset: {} }),
        };
        Object.defineProperty(globalThis, "window", {
          configurable: true,
          value: win,
        });
        Object.defineProperty(globalThis, "document", {
          configurable: true,
          value: doc,
        });
        return { win, scripts };
      };
      let b = freshBrowser();
      track("would be dropped"); // Installed SDK's actual cold-start behavior.
      assert.equal(b.win.vaq.length, 0);
      const core = () =>
        createSocialAttribution({
          storage: () => storage,
          emit: (n, p) => track(n, p),
        });
      const query = new URL(socialLinkUrl(`${platform}_paid_star_sweater_v1`))
        .search;
      assert.equal(initializeSiteAnalytics(), true);
      core().arrival(query);
      assert.equal(b.win.vaq[0][0], "beforeSend");
      const filter = b.win.vaq[0][1] as (e: { type: "event"; url: string }) => {
        url: string;
      };
      assert.equal(
        filter({
          type: "event",
          url: "https://knitplot.art/?fbclid=secret&utm_source=private#private",
        }).url,
        "https://knitplot.art/",
      );
      assert.equal(b.scripts[0].dataset.disableAutoTrack, "1");
      assert.equal(initializeSiteAnalytics(), true);
      core().arrival(query);
      core().firstEdit();
      core().firstEdit();
      const events = b.win.vaq
        .filter(([type]) => type === "event")
        .map(([, e]) => e);
      assert.deepEqual(events, [
        {
          name: "Social tagged arrival",
          data: { channel: `${platform}_paid`, creative: "star_sweater_v1" },
          options: undefined,
        },
        {
          name: "Social first chart edit",
          data: { channel: `${platform}_paid`, creative: "star_sweater_v1" },
          options: undefined,
        },
      ]);
      assert.equal(b.scripts.length, 1);
      assert.equal(b.win.vaq.filter(([type]) => type === "pageview").length, 0);
      b = freshBrowser(); // New document, retained tab storage.
      assert.equal(initializeSiteAnalytics(), true);
      core().arrival(query);
      core().firstEdit();
      assert.equal(b.win.vaq.filter(([type]) => type === "event").length, 0);
      // Collector script may remain blocked: queue still works and edits don't throw.
      assert.doesNotThrow(() => core().firstEdit());
    }
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: {
        head: {
          querySelector: () => {
            throw Error("blocked DOM");
          },
        },
      },
    });
    assert.equal(initializeSiteAnalytics(), false);
  } finally {
    for (const [k, d] of prior) {
      if (d) Object.defineProperty(globalThis, k, d);
      else Reflect.deleteProperty(globalThis, k);
    }
    if (env === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
    else Reflect.set(process.env, "NODE_ENV", env);
  }
});
