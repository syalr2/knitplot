import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ATTRIBUTION_WINDOW_MS,
  SOCIAL_STORAGE_KEY,
  REFERRER_STORAGE_KEY,
  createSocialAttribution,
  socialLinks,
  socialLinkUrl,
  socialLinkFromSearch,
  socialReferrerPlatform,
  recordSocialArrival,
  recordSocialFirstEdit,
  type SocialEventName,
  type SocialProperties,
} from "./social-attribution";
import { sanitizeAnalyticsEvent } from "./usage-analytics";
import { chartDesignChanged } from "./chart-design-change";
import { cloneDocument, defaultDocument } from "./chart";
import { tutorialExampleDocument } from "./tutorial-examples";
function fixture() {
  let at = 10000000;
  const stored = new Map<string, string>();
  const events: { name: SocialEventName; data: SocialProperties }[] = [];
  const storage = {
    getItem: (k: string) => stored.get(k) ?? null,
    setItem: (k: string, v: string) => {
      stored.set(k, v);
    },
    removeItem: (k: string) => {
      stored.delete(k);
    },
  };
  const core = createSocialAttribution({
    storage: () => storage,
    now: () => at,
    emit: (name, data) => events.push({ name, data }),
  });
  return {
    core,
    stored,
    events,
    storage,
    advance: (ms: number) => {
      at += ms;
    },
  };
}
const search = (code: string) => new URL(socialLinkUrl(code)).search;

test("all reviewed Instagram/Facebook organic/paid links resolve to at most two literal properties", () => {
  assert.equal(socialLinks.length, 30);
  assert.equal(new Set(socialLinks.map((x) => x.code)).size, 30);
  for (const link of socialLinks) {
    const query = search(link.code);
    assert.equal(socialLinkFromSearch(query)?.code, link.code);
    const f = fixture();
    f.core.arrival(
      query + "&fbclid=secret&email=private@example.com",
      "https://l.facebook.com/l.php?u=private",
    );
    f.core.firstEdit();
    f.core.signupEntry("/sign-up");
    assert.deepEqual(
      f.events.map((e) => e.name),
      [
        "Social tagged arrival",
        "Social first chart edit",
        "Social signup entry",
      ],
    );
    assert.ok(f.events.every((e) => Object.keys(e.data).length === 2));
    assert.deepEqual(f.events[0].data, {
      channel: link.channel,
      creative: link.creative,
    });
    assert.doesNotMatch(
      JSON.stringify([...f.stored, f.events]),
      /secret|private@|fbclid|email|l\.facebook|utm_/,
    );
    if (link.content === null) assert.match(link.creative, /unspecified$/);
  }
});

test("unknown, malformed and duplicate campaign tags never become tagged attribution", () => {
  const q = search("ig_organic_profile");
  for (const value of [
    "",
    q.replace("instagram", "other"),
    q.replace("organic_social", "social"),
    q.replace("utm_campaign=profile", "utm_campaign=user@example.com"),
    q + "&utm_source=facebook",
    q + "&utm_content=other",
    q.replace("utm_content=profile", "utm_content="),
    q.replace("utm_campaign=profile&", ""),
  ]) {
    assert.equal(socialLinkFromSearch(value), null);
    const f = fixture();
    f.core.arrival(value);
    f.core.firstEdit();
    f.core.signupEntry("/sign-up");
    assert.equal(f.events.length, 0);
    assert.equal(f.stored.size, 0);
  }
});

test("first edit is once across refresh, a second chart, route changes and a return from Clerk", () => {
  const f = fixture();
  f.core.arrival(search("fb_paid_dutch_bunny_v4"));
  f.core.firstEdit();
  f.core.firstEdit();
  // Same stored marker, fresh controller: mirrors a document reload/auth return.
  const reload = createSocialAttribution({
    storage: () => f.storage,
    now: () => 10000001,
    emit: (name, data) => f.events.push({ name, data }),
  });
  reload.arrival("");
  reload.firstEdit();
  reload.firstEdit();
  reload.signupEntry("/sign-up");
  reload.signupEntry("/sign-up/");
  for (const path of [
    "/sign-up/sso-callback",
    "/sign-in",
    "/signup/complete",
    "/",
  ]) {
    reload.arrival("");
    reload.signupEntry(path);
    reload.firstEdit();
  }
  assert.deepEqual(
    f.events.map((e) => e.name),
    ["Social tagged arrival", "Social first chart edit", "Social signup entry"],
  );
  assert.equal(
    f.events.filter((e) => e.name === "Social first chart edit").length,
    1,
  );
  assert.ok(
    f.events.every(
      (e) =>
        JSON.stringify(e.data) ===
        '{"channel":"fb_paid","creative":"dutch_bunny_v4"}',
    ),
  );
});

test("fixed first touch doesn't renew or switch campaigns; direct returns after expiry are unattributed", () => {
  const f = fixture();
  f.core.arrival(search("ig_organic_profile"));
  const first = JSON.parse(f.stored.get(SOCIAL_STORAGE_KEY)!);
  f.advance(ATTRIBUTION_WINDOW_MS - 1);
  f.core.arrival(search("fb_paid_star_sweater_v1"));
  assert.equal(
    JSON.parse(f.stored.get(SOCIAL_STORAGE_KEY)!).until,
    first.until,
  );
  f.core.firstEdit();
  assert.deepEqual(f.events[1].data, {
    channel: "ig_organic",
    creative: "profile",
  });
  f.advance(2);
  f.core.arrival("");
  f.core.firstEdit();
  f.core.signupEntry("/sign-up");
  assert.equal(f.stored.has(SOCIAL_STORAGE_KEY), false);
  assert.equal(f.events.length, 2);
  f.core.arrival(search("fb_paid_star_sweater_v1"));
  assert.equal(f.events.length, 3);
});

test("referrer-only Instagram/Facebook is a separate baseline with no conversion context", () => {
  for (const [referrer, platform] of [
    ["https://l.instagram.com/?u=private", "instagram"],
    ["https://m.facebook.com/story.php?fbclid=private", "facebook"],
  ] as const) {
    const f = fixture();
    f.core.arrival("", referrer);
    f.core.arrival("", referrer);
    f.core.firstEdit();
    f.core.signupEntry("/sign-up");
    assert.deepEqual(f.events, [
      { name: "Social referrer arrival", data: { platform } },
    ]);
    assert.equal(f.stored.has(SOCIAL_STORAGE_KEY), false);
    assert.ok(f.stored.has(REFERRER_STORAGE_KEY));
    assert.doesNotMatch(
      JSON.stringify([...f.stored, f.events]),
      /private|fbclid|story\.php|instagram\.com/,
    );
    // A later explicit link can start its own, clearly tagged context.
    f.core.arrival(search("ig_paid_star_sweater_v1"), referrer);
    f.core.firstEdit();
    assert.equal(f.events.length, 3);
  }
  for (const r of [
    "",
    "https://example.com",
    "https://instagram.com.evil.test/a",
    "https://evilfacebook.com",
    "http://facebook.com",
    "not a URL",
  ])
    assert.equal(socialReferrerPlatform(r), null);
});

test("corrupt/future state and blocked storage/transport never interrupt an edit", () => {
  const f = fixture();
  f.stored.set(SOCIAL_STORAGE_KEY, "{bad");
  assert.doesNotThrow(() => f.core.firstEdit());
  assert.equal(f.stored.size, 0);
  f.stored.set(
    SOCIAL_STORAGE_KEY,
    JSON.stringify({
      code: "ig_organic_profile",
      started: 10000001,
      until: 10000001 + ATTRIBUTION_WINDOW_MS,
      arrival: true,
      edit: false,
      signup_entry: false,
    }),
  );
  f.core.firstEdit();
  assert.equal(f.stored.size, 0);
  const blocked = createSocialAttribution({
    storage: () => {
      throw new Error("blocked storage");
    },
    emit: () => {
      throw new Error("blocked analytics");
    },
  });
  assert.doesNotThrow(() => {
    blocked.arrival(search("fb_organic_profile"));
    blocked.arrival("", "https://facebook.com");
    blocked.firstEdit();
    blocked.signupEntry("/sign-up");
  });
  const sink = createSocialAttribution({
    storage: () => f.storage,
    now: () => 10000000,
    emit: () => {
      throw new Error("blocked sink");
    },
  });
  sink.arrival(search("fb_organic_profile"));
  sink.firstEdit();
  assert.equal(JSON.parse(f.stored.get(SOCIAL_STORAGE_KEY)!).edit, true);
  const d = cloneDocument(defaultDocument);
  d.cells[0][0] = d.palette[1].id;
  assert.equal(d.cells[0][0], d.palette[1].id);
});

test("production adapter respects Do Not Track and the real host gate", () => {
  const win = Object.getOwnPropertyDescriptor(globalThis, "window"),
    nav = Object.getOwnPropertyDescriptor(globalThis, "navigator"),
    env = process.env.NODE_ENV;
  const f = fixture();
  const events: unknown[] = [];
  const b = {
    location: { hostname: "knitplot.art" },
    vam: "production",
    va: (...args: unknown[]) => events.push(args),
    sessionStorage: f.storage,
  };
  try {
    Reflect.set(process.env, "NODE_ENV", "production");
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: b,
    });
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { doNotTrack: "1" },
    });
    recordSocialArrival(search("ig_organic_profile"), "");
    recordSocialFirstEdit();
    assert.equal(events.length, 0);
    assert.equal(f.stored.size, 0);
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { doNotTrack: "0" },
    });
    b.location.hostname = "localhost";
    recordSocialArrival(search("ig_organic_profile"), "");
    assert.equal(events.length, 0);
    b.location.hostname = "knitplot.art";
    recordSocialArrival(search("ig_organic_profile"), "");
    recordSocialFirstEdit();
    assert.equal(events.length, 2);
  } finally {
    if (env === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
    else Reflect.set(process.env, "NODE_ENV", env);
    if (win) Object.defineProperty(globalThis, "window", win);
    else Reflect.deleteProperty(globalThis, "window");
    if (nav) Object.defineProperty(globalThis, "navigator", nav);
    else Reflect.deleteProperty(globalThis, "navigator");
  }
});

test("analytics URL scrubber removes raw click IDs, auth state, private queries and fragments", () => {
  assert.equal(
    sanitizeAnalyticsEvent(
      {
        type: "pageview",
        url: "https://knitplot.art/?fbclid=secret&utm_campaign=private@email.com&__clerk_ticket=secret#private-chart",
      },
      "https://knitplot.art",
    )?.url,
    "https://knitplot.art/",
  );
});

test("opening, tool/preview changes, no-op paint, rename and gauge aren't design edits", () => {
  const a = cloneDocument(defaultDocument);
  assert.equal(chartDesignChanged(a, cloneDocument(a)), false);
  assert.equal(
    chartDesignChanged(a, { ...a, name: "Private name", gaugeStitches: 17 }),
    false,
  );
  const b = cloneDocument(a);
  b.cells[0][0] = a.palette[1].id;
  assert.equal(chartDesignChanged(a, b), true);
  const c = cloneDocument(a);
  c.palette[0].hex = "#ff0000";
  assert.equal(chartDesignChanged(a, c), true);
  const example = tutorialExampleDocument("tidal-fish-yoke");
  assert.ok(example?.document.yoke);
  const chart = example.document;
  assert.equal(
    chartDesignChanged(chart, {
      ...chart,
      yoke: {
        ...chart.yoke!,
        palette: ["#ff0000", ...chart.yoke!.palette.slice(1)],
      },
    }),
    true,
  );
});

// Latest main stores real hat-crown painting outside the rectangular cell grid.
test("hat crown paint is a design edit while hat planning alone is not", () => {
  const chart = cloneDocument(defaultDocument);
  const garment = {
    kind: "hat" as const,
    repeats: 4,
    trimRounds: 6,
    footLength: 0,
    heel: "short-row" as const,
    brim: "solid" as const,
    brimYarn: "background",
    crownColours: [["background", "ink"]],
  };
  const before = { ...chart, garment };
  assert.equal(
    chartDesignChanged(before, {
      ...before,
      garment: { ...garment, crownStyle: "paired", trimRounds: 8 },
    }),
    false,
  );
  assert.equal(
    chartDesignChanged(before, {
      ...before,
      garment: { ...garment, crownColours: [["ink", "ink"]] },
    }),
    true,
  );
});

test("approved creative versions preserve exact platform/medium attribution and deduplicate reloads", () => {
  const approved = [
    ["dutch_bunny", "reel_v9", "dutch_bunny_v9"],
    ["sweater_colourways", "reel_v6", "sweater_colourways_v6"],
    ["sock_studio", "reel_v6", "sock_studio_v6"],
    ["hat_studio", "reel_v3", "hat_studio_v3"],
  ] as const;
  for (const [campaign, content, creative] of approved)
    for (const [source, short] of [
      ["instagram", "ig"],
      ["facebook", "fb"],
    ] as const)
      for (const [medium, suffix] of [
        ["organic_social", "organic"],
        ["paid_social", "paid"],
      ] as const) {
        const channel = `${short}_${suffix}`;
        const code = `${channel}_${creative}`;
        const url = new URL(socialLinkUrl(code));
        assert.equal(url.searchParams.get("utm_source"), source);
        assert.equal(url.searchParams.get("utm_medium"), medium);
        assert.equal(url.searchParams.get("utm_campaign"), campaign);
        assert.equal(url.searchParams.get("utm_content"), content);
        const f = fixture();
        f.core.arrival(url.search);
        f.core.arrival(url.search);
        f.core.arrival("");
        f.core.firstEdit();
        const reload = createSocialAttribution({
          storage: () => f.storage,
          now: () => 10000001,
          emit: (name, data) => f.events.push({ name, data }),
        });
        reload.arrival(url.search);
        reload.firstEdit();
        assert.deepEqual(f.events, [
          { name: "Social tagged arrival", data: { channel, creative } },
          { name: "Social first chart edit", data: { channel, creative } },
        ]);
        for (const key of [
          "utm_source",
          "utm_medium",
          "utm_campaign",
          "utm_content",
        ])
          assert.equal(
            socialLinkFromSearch(
              url.search + `&${key}=${url.searchParams.get(key)}`,
            ),
            null,
          );
        assert.equal(
          socialLinkFromSearch(url.search.replace(content, "reel_v999")),
          null,
        );
      }
});

test("legacy links retain their original creative labels and unspecified paid forms", () => {
  const legacy = socialLinks.filter((link) =>
    [
      "profile",
      "star_sweater_v1",
      "dutch_bunny_v4",
      "star_sweater_unspecified",
      "dutch_bunny_unspecified",
    ].includes(link.creative),
  );
  assert.equal(legacy.length, 14);
  for (const link of legacy) {
    assert.equal(
      socialLinkFromSearch(search(link.code))?.creative,
      link.creative,
    );
    if (link.creative.endsWith("unspecified")) assert.equal(link.content, null);
  }
  for (const source of ["instagram", "facebook"])
    for (const campaign of ["sweater_colourways", "sock_studio", "hat_studio"])
      assert.equal(
        socialLinkFromSearch(
          `?utm_source=${source}&utm_medium=paid_social&utm_campaign=${campaign}`,
        ),
        null,
      );
});
