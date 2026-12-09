import { sameAttributionOrigin } from "./private-attribution-origin";
import { approvedAdSlot } from "./private-attribution-slots";
import { socialLinks } from "./social-attribution";
import { NextRequest, NextResponse } from "next/server";
const stages = new Set([
  "arrival",
  "edit",
  "download",
  "signup_intent",
  "bind_signup_attempt",
  "signup_complete",
]);
const cookieNames = new Set(["__Host-kp-cohort", "__Host-kp-signup"]);
/** Transport only. Account attribution and reporting live in the private service. */
export function createAttributionGateway(options: {
  enabled: () => boolean;
  backend: () => { url: string; token: string } | null;
  viewer: () => Promise<{ userId: string | null; sessionId: string | null }>;
  localTest?: boolean;
}) {
  return async (req: NextRequest) => {
    const empty = (status = 204) =>
      new NextResponse(null, {
        status,
        headers: { "cache-control": "no-store" },
      });
    if (!options.enabled()) return empty(404);
    const origin = req.headers.get("origin") ?? "";
    if (!sameAttributionOrigin(req)) return empty(403);
    if (
      req.headers.get("dnt") === "1" ||
      req.cookies.get("__Host-kp-optout")?.value === "1"
    )
      return empty();
    const backend = options.backend();
    if (!backend || backend.token.length < 32) return empty();
    let target: URL;
    try {
      target = new URL(backend.url);
    } catch {
      return empty();
    }
    if (
      target.username ||
      target.password ||
      target.search ||
      target.hash ||
      target.pathname !== "/"
    )
      return empty();
    if (
      target.protocol !== "https:" &&
      !(options.localTest && target.origin === "http://127.0.0.1:3071")
    )
      return empty();
    try {
      if (Number(req.headers.get("content-length") ?? 0) > 2048)
        return empty(413);
      const raw = await req.text();
      if (raw.length > 2048) return empty(413);
      const body = JSON.parse(raw);
      if (!body || typeof body !== "object" || !stages.has(body.stage))
        return empty(400);
      const payload: Record<string, string> = { stage: body.stage };
      if (body.stage === "arrival" && typeof body.code === "string") {
        // Match finite reviewed codes without forwarding a raw URL or campaign query.
        if (socialLinks.some((link) => link.code === body.code))
          payload.code = body.code;
        if (payload.code && approvedAdSlot(payload.code, body.slot))
          payload.slot = body.slot;
      }
      if (body.stage === "bind_signup_attempt") {
        if (
          typeof body.attemptId !== "string" ||
          !/^sua_[A-Za-z0-9]{1,128}$/.test(body.attemptId)
        )
          return empty(400);
        payload.attemptId = body.attemptId;
      }
      const viewer =
        body.stage === "signup_complete"
          ? await options.viewer()
          : { userId: null, sessionId: null };
      const cookie = req.cookies
        .getAll()
        .filter(
          (c) => cookieNames.has(c.name) && /^[a-f0-9]{64}$/.test(c.value),
        )
        .map((c) => `${c.name}=${c.value}`)
        .join("; ");
      const response = await fetch(new URL("collect", target), {
        method: "POST",
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
        headers: {
          authorization: `Bearer ${backend.token}`,
          origin,
          cookie,
          "content-type": "application/json",
          "x-auth-user": viewer.userId ?? "",
          "x-auth-session": viewer.sessionId ?? "",
          dnt: "0",
        },
        body: JSON.stringify(payload),
      });
      if (!response.ok) return empty(503);
      const data = await response.json();
      const result = NextResponse.json(
        {
          accepted: data.accepted === true,
          ...(body.stage === "signup_intent" &&
          typeof data.claim === "string" &&
          /^[a-f0-9]{64}$/.test(data.claim)
            ? { claim: data.claim }
            : {}),
        },
        { headers: { "cache-control": "no-store" } },
      );
      for (const value of response.headers.getSetCookie()) {
        if (
          /^__Host-kp-(cohort|signup)=[a-f0-9]{64};/.test(value) &&
          /; Secure;/i.test(value) &&
          /; HttpOnly;/i.test(value) &&
          !/Domain=/i.test(value)
        )
          result.headers.append("set-cookie", value);
      }
      return result;
    } catch {
      return empty(503);
    }
  };
}
