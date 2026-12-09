import { sameAttributionOrigin } from "./private-attribution-origin";
import { NextRequest, NextResponse } from "next/server";
export function createPrivatePreferences(
  erase: (key: string) => Promise<boolean>,
) {
  return {
    GET(req: NextRequest) {
      return NextResponse.json(
        {
          disabled:
            req.headers.get("dnt") === "1" ||
            req.cookies.get("__Host-kp-optout")?.value === "1",
          ...(req.headers.get("dnt") === "1" ? { enforcedByDnt: true } : {}),
          erasurePending:
            req.cookies.get("__Host-kp-optout")?.value === "1" &&
            !!req.cookies.get("__Host-kp-cohort"),
        },
        { headers: { "cache-control": "no-store" } },
      );
    },
    async POST(req: NextRequest) {
      if (!sameAttributionOrigin(req))
        return new NextResponse(null, { status: 403 });
      if (Number(req.headers.get("content-length") ?? 0) > 100)
        return new NextResponse(null, { status: 413 });
      let body;
      try {
        const raw = await req.text();
        if (raw.length > 100) return new NextResponse(null, { status: 413 });
        body = JSON.parse(raw);
      } catch {
        return new NextResponse(null, { status: 400 });
      }
      if (typeof body?.disabled !== "boolean")
        return new NextResponse(null, { status: 400 });
      let disabled = body.disabled || req.headers.get("dnt") === "1";
      const wasDisabled = req.cookies.get("__Host-kp-optout")?.value === "1";
      const key = req.cookies.get("__Host-kp-cohort")?.value;
      let pending = false;
      if ((disabled || wasDisabled) && key && /^[a-f0-9]{64}$/.test(key)) {
        try {
          pending = !(await erase(key));
        } catch {
          pending = true;
        }
      }
      if (pending) disabled = true;
      const result = NextResponse.json(
        { disabled, erasurePending: pending },
        { headers: { "cache-control": "no-store" } },
      );
      result.cookies.set("__Host-kp-optout", disabled ? "1" : "", {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/",
        maxAge: disabled ? 31536000 : 0,
      });
      if (!pending && (disabled || wasDisabled))
        for (const name of ["__Host-kp-cohort", "__Host-kp-signup"])
          result.cookies.set(name, "", {
            httpOnly: true,
            secure: true,
            sameSite: "lax",
            path: "/",
            maxAge: 0,
          });
      return result;
    },
  };
}
