"use client";
import { privateAttributionChoiceAllows } from "@/lib/private-attribution-choice";
import { SignUp, useSignUp } from "@clerk/nextjs";
import { useEffect, useState, type ComponentProps } from "react";
import { analyticsAllowed } from "@/lib/analytics-policy";
export function AttributedSignUp({
  localTest = false,
  ...props
}: ComponentProps<typeof SignUp> & { localTest?: boolean }) {
  const { signUp } = useSignUp();
  const [prepared, setPrepared] = useState(false);
  const [claim, setClaim] = useState<string | null>(null);
  const enabled =
    (process.env.NODE_ENV === "development" && localTest) ||
    (process.env.NEXT_PUBLIC_PRIVATE_ATTRIBUTION_ENABLED === "true" &&
      analyticsAllowed() &&
      privateAttributionChoiceAllows());
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1500);
    void fetch("/api/attribution", {
      signal: controller.signal,
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ stage: "signup_intent" }),
    })
      .then((r) => r.json())
      .then((r) => setClaim(r.claim ?? null))
      .catch(() => {})
      .finally(() => {
        clearTimeout(timeout);
        if (active) setPrepared(true);
      });
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [enabled]);
  const id = signUp?.id,
    status = signUp?.status;
  useEffect(() => {
    if (!enabled || !claim || !id || status === "complete") return;
    void fetch("/api/attribution", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ stage: "bind_signup_attempt", attemptId: id }),
    }).catch(() => {});
  }, [enabled, claim, id, status]);
  if (enabled && !prepared) return <p role="status">Preparing sign up…</p>;
  return (
    <SignUp
      {...props}
      unsafeMetadata={{
        ...props.unsafeMetadata,
        ...(claim ? { knitplot_claim: claim } : {}),
      }}
    />
  );
}
