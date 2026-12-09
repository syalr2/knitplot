"use client";
import { privateAttributionChoiceAllows } from "@/lib/private-attribution-choice";
import { useUser } from "@clerk/nextjs";
import { useEffect } from "react";
import { privateAttributionEnvironmentAllowed } from "@/lib/private-attribution-environment";
export function PrivateSignupCompletion({
  localTest = false,
}: {
  localTest?: boolean;
}) {
  const { isLoaded, isSignedIn } = useUser();
  const enabled =
    (process.env.NODE_ENV === "development" && localTest) ||
    (privateAttributionEnvironmentAllowed() &&
      privateAttributionChoiceAllows());
  useEffect(() => {
    if (!enabled || !isLoaded || !isSignedIn) return;
    const controller = new AbortController();
    void fetch("/api/attribution", {
      method: "POST",
      signal: controller.signal,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ stage: "signup_complete" }),
    }).catch(() => {});
    return () => controller.abort();
  }, [enabled, isLoaded, isSignedIn]);
  return null;
}
