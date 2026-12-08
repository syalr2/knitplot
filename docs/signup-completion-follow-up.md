# Separate follow-up: verified Clerk account creation

Status: **scoped, not wired or verified**. Current events distinguish **Social signup entry** from a completed signup. Existing login, OAuth return, a new session and redirect home never emit a completed-signup conversion.

## Dedicated route and minimum trusted signal

Proposed route: `/signup/complete`. It must not count a conversion merely because it is visited or because `currentUser()` exists. The existing `/sign-up` force redirect remains `/`; this prep changes no Clerk settings, auth routes, metadata or production users.

The minimum reliable completion path is:

1. Before signup, the first-party server issues a short-lived signed flow marker containing only a reviewed social-link code, issuance/expiry and a one-use opaque nonce. It must honor the same privacy opt-out. No raw UTMs, click IDs, email or chart data enter the marker.
2. Correlate that marker with a trusted **new user creation** signal, preferably a signature-verified Clerk `user.created` webhook. A `user.updated` event, successful sign-in, session creation or client claim is insufficient. Any client-carried metadata is untrusted unless its marker signature, expiry and one-use status verify.
3. Atomically consume the flow nonce / provider event receipt in durable first-party storage before reporting. Retries, parallel requests and a reload of `/signup/complete` must not emit twice. Auth identifiers may be processed privately for verification where necessary; none may be event properties or analytics URLs. Minimize and expire internal correlation records.
4. Only after that verification can `/signup/complete` acknowledge the result or a verified handler emit **Social signup completed**, with exactly `{channel, creative}`. A completion page or a recent `createdAt` timestamp alone does not prove that this signup flow created the account. An existing-account OAuth transfer must stay a login.

This requires a configured Clerk **test** instance, an authorized endpoint/signing-secret setup, and a reviewed durable deduplication/correlation design. No production test accounts, auth settings, webhook, table or secret were created by this prep. No paid service is needed or enabled here; any account configuration or deployment is a separate approval step after a concrete tested implementation exists.

## Acceptance tests before enabling the metric

- New email signup: exactly one verified completion after successful account creation.
- New OAuth signup: same, including callback/redirect and session tasks.
- Existing email login and existing-account OAuth: zero completed-signup events.
- Signup page view, cancelled/failed signup, callback URL alone and direct `/signup/complete` visit: zero.
- Replayed marker/webhook, refresh, parallel callbacks and an expired marker: no duplicate conversion.
- DNT, missing attribution, blocked analytics/storage and invalid signatures: signup/login still work; missing evidence does not become an attributed completion.
- Payload and URL inspection: only the reviewed two properties, no auth identifiers or personal content.

A Vercel event named “signup entry” must never be presented as “new accounts” in a distribution report.
