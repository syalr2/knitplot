# Social attribution: local review

Prepared on `codex/social-attribution-release` from upstream `64581067340d90c89cc398b6c84422403842d00f`. No deployment, push, Meta settings, spend or production auth changes.

## What the counts mean

| Event                   | Properties        | Definition                                                                          |
| ----------------------- | ----------------- | ----------------------------------------------------------------------------------- |
| Social tagged arrival   | channel, creative | First valid reviewed link in a fixed tab window                                     |
| Social first chart edit | channel, creative | First intentional action that actually changes chart design in that window          |
| Social signup entry     | channel, creative | Exact `/sign-up` page entry; not an account creation                                |
| Social referrer arrival | platform          | Untagged known Instagram/Facebook referrer baseline, with no conversion attribution |

`channel` is one of `ig_organic`, `ig_paid`, `fb_organic`, `fb_paid`; `creative` is a reviewed label. Platform and medium are separately recoverable from the channel code, within two properties. See [exact links and codebook](social-links.md). Profile visits have creative `profile`; a generic profile link cannot identify the post that prompted a visit. Four older paid links without content stay explicitly `unspecified`.

Only literal registry tuples are accepted; duplicate, missing or unknown campaign tags are rejected. Raw referrer strings and arbitrary UTM values never become properties. Click IDs, content, names, measurements, email and auth identifiers are not persisted in attribution state or sent in the new events. Analytics URL scrubbing removes every query string and fragment while preserving existing private/shared-link restrictions.

## Window and first edit

A sessionStorage marker contains a reviewed code, fixed start/expiry, and three booleans. The window is **30 minutes from the first valid tagged entry**, scoped to that browser tab. Refreshes, a second chart and untagged navigation retain the marker; return visits and later campaign tags do not extend or overwrite it. Expiry, missing/blocked storage and malformed state fail closed. These are approximate tab-session counts, not unique people, verified Meta clicks or causal lift. A browser may clone sessionStorage when opening a related tab; cross-tab/person deduplication is not promised.

The existing intentional-edit callback requests a comparison after state updates. The local comparator confirms a change to cells, dimensions, palette, stitch actions/colours or yoke design content in the same tab. Opening/duplicating a chart, choosing a tool/colour, renaming, gauge, guides, selection, preview refresh and no-op paint/fill do not themselves count. No chart content leaves the comparator. The existing general `Chart edited` event is retained; the new milestone supplies campaign context and stricter content confirmation.

Milestones are claimed before dispatch. Blocked transport can undercount but cannot replay a conversion on the next edit. Analytics exceptions never interrupt drawing/auth. Production facades retain the existing production-host and Do Not Track gate; localhost has no URL-controlled analytics override.

## Baseline and historical counts

Known HTTPS Instagram/Facebook referrer hosts can produce a separate baseline event, at most once per platform per 30-minute tab window. No campaign/conversion marker is created. Direct/unknown referrers stay unattributed. A later explicit tagged link starts a new tagged context; it never retroactively attributes earlier edits. Existing Instagram/Facebook referral counts are historical baseline only and are not backfilled as edits, signups, paid traffic or a particular creative.

## Local verification

- Twelve focused analytics tests passed: all 14 registry forms, two-property schema, invalid tags, fixed expiry, refresh/controller recreation, repeated edits, exact signup entry, baseline isolation, privacy gate, URL scrubbing, blocked storage/transport and real-content comparison.
- The separate existing E2E harness hosts `/social-attribution` and `/social-attribution/continue`. It renders the real ChartMaker and injects only a local event observer. It is not a production app route or a production analytics override. Its readiness indicator prevents reading an empty pre-hydration log.
- At 390×844: Instagram organic profile and Facebook paid bunny destinations each produced one arrival and one first edit, retained through refresh, untagged navigation and edits in another chart. Tool/open actions did not add edits. With the local sink blocked, a real cell changed to `#c86f52`, and unblocking did not replay a conversion.
- Raw evidence is retained at `../checks/mobile-evidence.json`. Early empty reads were pre-hydration; early FB link attempts stayed at the previous URL due to a wrapped inline target. Final proofs use committed exact destination URLs and readiness. These are responsive browser checks, not actual Instagram/Facebook native webview checks.
- Production-host behavior, private-link scrubbing and failures are covered in focused tests. Production delivery and dashboard ingestion cannot be verified from localhost.

## Account capability and signup limits

Official [Vercel pricing documentation](https://vercel.com/docs/analytics/limits-and-pricing) and [custom-event documentation](https://vercel.com/docs/analytics/custom-events) list custom events for Pro/Enterprise, with **two properties on plain Pro**. Native UTM reporting requires Web Analytics Plus/Enterprise; this implementation does not depend on it. Existing unrelated download/share events may exceed plain Pro's property allowance; that pre-existing issue is outside this change.

**Sya confirmed the project is Pro with custom events. Event ingestion still needs release verification.** Saved CLI access returned HTTP 403 and the dashboard required sign-in. No upgrade was enabled. Confirm existing custom-event capability and perform a tagged visit/edit after an authorized deployment before relying on dashboard counts.

**Completed new signup is deliberately not emitted.** Neither `/sign-up`, an OAuth return, existing login, session creation nor a home redirect proves a new account. A separate proposed `/signup/complete` route needs a trusted new-user signal, signed flow correlation and durable one-use deduplication. See [the scoped follow-up and acceptance tests](signup-completion-follow-up.md). No route, webhook, storage table, auth setting or production account was added for that unverified metric.
