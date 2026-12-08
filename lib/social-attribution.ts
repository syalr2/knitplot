import { track } from "@vercel/analytics";
import { analyticsAllowed } from "./analytics-policy";

export const ATTRIBUTION_WINDOW_MS = 30 * 60 * 1000;
export const SOCIAL_STORAGE_KEY = "knitplot-social-attribution-v2";
export const REFERRER_STORAGE_KEY = "knitplot-social-referrers-v1";
export type SocialPlatform = "instagram" | "facebook";
export type SocialMedium = "organic_social" | "paid_social";
export type SocialChannel = "ig_organic" | "ig_paid" | "fb_organic" | "fb_paid";
type SocialLink = {
  code: string;
  source: SocialPlatform;
  medium: SocialMedium;
  campaign:
    | "profile"
    | "star_sweater"
    | "dutch_bunny"
    | "sweater_colourways"
    | "sock_studio"
    | "hat_studio";
  content:
    | "profile"
    | "reel_v1"
    | "reel_v4"
    | "reel_v6"
    | "reel_v9"
    | "reel_v3"
    | null;
  channel: SocialChannel;
  creative:
    | "profile"
    | "star_sweater_v1"
    | "dutch_bunny_v4"
    | "dutch_bunny_v9"
    | "sweater_colourways_v6"
    | "sock_studio_v6"
    | "hat_studio_v3"
    | "star_sweater_unspecified"
    | "dutch_bunny_unspecified";
};

// Finite reviewed registry. No user-supplied UTM/referrer value becomes a
// property. Missing content on the older paid links stays UNSPECIFIED.
export const socialLinks: readonly SocialLink[] = (
  ["instagram", "facebook"] as const
).flatMap((source) => {
  const short = source === "instagram" ? "ig" : "fb";
  const make = (
    medium: SocialMedium,
    campaign: SocialLink["campaign"],
    content: SocialLink["content"],
    creative: SocialLink["creative"],
  ): SocialLink => {
    const channel: SocialChannel = `${short}_${medium === "paid_social" ? "paid" : "organic"}`;
    return {
      code: `${channel}_${creative}`,
      source,
      medium,
      campaign,
      content,
      channel,
      creative,
    };
  };
  return [
    make("organic_social", "profile", "profile", "profile"),
    ...(["organic_social", "paid_social"] as const).flatMap((medium) => [
      make(medium, "star_sweater", "reel_v1", "star_sweater_v1"),
      make(medium, "dutch_bunny", "reel_v4", "dutch_bunny_v4"),
      make(medium, "dutch_bunny", "reel_v9", "dutch_bunny_v9"),
      make(medium, "sweater_colourways", "reel_v6", "sweater_colourways_v6"),
      make(medium, "sock_studio", "reel_v6", "sock_studio_v6"),
      make(medium, "hat_studio", "reel_v3", "hat_studio_v3"),
    ]),
    make("paid_social", "star_sweater", null, "star_sweater_unspecified"),
    make("paid_social", "dutch_bunny", null, "dutch_bunny_unspecified"),
  ];
});
const byCode = new Map(socialLinks.map((link) => [link.code, link]));
export function socialLinkUrl(code: string) {
  const link = byCode.get(code);
  if (!link) throw new Error("Unknown social link code");
  const url = new URL("https://knitplot.art/");
  url.searchParams.set("utm_source", link.source);
  url.searchParams.set("utm_medium", link.medium);
  url.searchParams.set("utm_campaign", link.campaign);
  if (link.content) url.searchParams.set("utm_content", link.content);
  return url.href;
}
export function socialLinkFromSearch(search: string): SocialLink | null {
  const p = new URLSearchParams(search);
  if (
    ["utm_source", "utm_medium", "utm_campaign"].some(
      (key) => p.getAll(key).length !== 1,
    ) ||
    p.getAll("utm_content").length > 1
  )
    return null;
  return (
    socialLinks.find(
      (link) =>
        link.source === p.get("utm_source") &&
        link.medium === p.get("utm_medium") &&
        link.campaign === p.get("utm_campaign") &&
        link.content === p.get("utm_content"),
    ) ?? null
  );
}
const instagramHosts = new Set([
  "instagram.com",
  "www.instagram.com",
  "m.instagram.com",
  "l.instagram.com",
  "lm.instagram.com",
]);
const facebookHosts = new Set([
  "facebook.com",
  "www.facebook.com",
  "m.facebook.com",
  "web.facebook.com",
  "l.facebook.com",
  "lm.facebook.com",
]);
export function socialReferrerPlatform(
  referrer: string,
): SocialPlatform | null {
  try {
    const url = new URL(referrer);
    if (url.protocol !== "https:") return null;
    return instagramHosts.has(url.hostname)
      ? "instagram"
      : facebookHosts.has(url.hostname)
        ? "facebook"
        : null;
  } catch {
    return null;
  }
}

type Milestone = "arrival" | "edit" | "signup_entry";
type Attribution = {
  code: string;
  started: number;
  until: number;
  arrival: boolean;
  edit: boolean;
  signup_entry: boolean;
};
export type SocialEventName =
  | "Social tagged arrival"
  | "Social first chart edit"
  | "Social signup entry"
  | "Social referrer arrival";
export type SocialProperties =
  | { channel: SocialChannel; creative: SocialLink["creative"] }
  | { platform: SocialPlatform };
type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;
type Runtime = {
  storage: () => Storage;
  emit: (name: SocialEventName, properties: SocialProperties) => void;
  now?: () => number;
};
const names: Record<Milestone, SocialEventName> = {
  arrival: "Social tagged arrival",
  edit: "Social first chart edit",
  signup_entry: "Social signup entry",
};

/** Dependency injection is for local tests; production always uses the gated
 * facade below. No debug host, URL switch, or client-editable tracking override. */
export function createSocialAttribution(runtime: Runtime) {
  const now = runtime.now ?? Date.now;
  function read(at: number): Attribution | null {
    const raw = runtime.storage().getItem(SOCIAL_STORAGE_KEY);
    if (!raw) return null;
    try {
      const s = JSON.parse(raw);
      if (
        s &&
        byCode.has(s.code) &&
        Number.isSafeInteger(s.started) &&
        Number.isSafeInteger(s.until) &&
        s.started <= at &&
        s.until > at &&
        s.until - s.started === ATTRIBUTION_WINDOW_MS &&
        [s.arrival, s.edit, s.signup_entry].every((v) => typeof v === "boolean")
      )
        return {
          code: s.code,
          started: s.started,
          until: s.until,
          arrival: s.arrival,
          edit: s.edit,
          signup_entry: s.signup_entry,
        };
    } catch {
      /* Discard malformed/obsolete state. */
    }
    runtime.storage().removeItem(SOCIAL_STORAGE_KEY);
    return null;
  }
  function record(milestone: Milestone, at = now()) {
    try {
      const s = read(at);
      if (!s || s[milestone]) return;
      const link = byCode.get(s.code)!;
      // Claim first: reload, remount, a second chart or blocked transport cannot
      // turn one window into repeated conversions. A blocked sink undercounts.
      s[milestone] = true;
      runtime.storage().setItem(SOCIAL_STORAGE_KEY, JSON.stringify(s));
      runtime.emit(names[milestone], {
        channel: link.channel,
        creative: link.creative,
      });
    } catch {
      /* Analytics and storage must never interrupt drawing or auth. */
    }
  }
  function baseline(platform: SocialPlatform, at: number) {
    try {
      let saved: unknown = null;
      try {
        saved = JSON.parse(
          runtime.storage().getItem(REFERRER_STORAGE_KEY) ?? "null",
        );
      } catch {
        /* Fresh bounded baseline. */
      }
      const data = saved as Partial<Record<SocialPlatform, number>> | null;
      const validUntil = (value: unknown) =>
        typeof value === "number" &&
        Number.isSafeInteger(value) &&
        value > at &&
        value <= at + ATTRIBUTION_WINDOW_MS
          ? value
          : 0;
      const cleaned = {
        instagram: validUntil(data?.instagram),
        facebook: validUntil(data?.facebook),
      };
      if (cleaned[platform]) return;
      cleaned[platform] = at + ATTRIBUTION_WINDOW_MS;
      runtime.storage().setItem(REFERRER_STORAGE_KEY, JSON.stringify(cleaned));
      runtime.emit("Social referrer arrival", { platform });
    } catch {
      /* Fail closed without durable state, never block work. */
    }
  }
  return {
    arrival(search: string, referrer = "") {
      try {
        const at = now();
        if (!read(at)) {
          const link = socialLinkFromSearch(search);
          if (!link) {
            const platform = socialReferrerPlatform(referrer);
            if (platform) baseline(platform, at);
            return;
          }
          const s: Attribution = {
            code: link.code,
            started: at,
            until: at + ATTRIBUTION_WINDOW_MS,
            arrival: false,
            edit: false,
            signup_entry: false,
          };
          runtime.storage().setItem(SOCIAL_STORAGE_KEY, JSON.stringify(s));
        }
        record("arrival", at);
      } catch {
        /* No persistence means no attribution, not a broken editor. */
      }
    },
    firstEdit() {
      record("edit");
    },
    signupEntry(pathname: string) {
      if (pathname.replace(/\/$/, "") === "/sign-up") record("signup_entry");
    },
  };
}
const production = createSocialAttribution({
  storage: () => window.sessionStorage,
  emit: (name, properties) => track(name, properties),
});
export function recordSocialArrival(search: string, referrer: string) {
  if (analyticsAllowed()) production.arrival(search, referrer);
}
export function recordSocialFirstEdit() {
  if (analyticsAllowed()) production.firstEdit();
}
export function recordSocialSignupEntry(pathname: string) {
  if (analyticsAllowed()) production.signupEntry(pathname);
}
