"use client";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { usePathname } from "next/navigation";
import { ChartMaker } from "../../../../components/chart-maker";
import {
  createSocialAttribution,
  socialLinkUrl,
  SOCIAL_STORAGE_KEY,
  REFERRER_STORAGE_KEY,
  type SocialEventName,
  type SocialProperties,
} from "../../../../lib/social-attribution";
const subscribeReady = () => () => {};
const LOG = "knitplot-social-local-test-log";
type Event = { name: SocialEventName; data: SocialProperties };
function readLog(): Event[] {
  try {
    return JSON.parse(sessionStorage.getItem(LOG) ?? "[]");
  } catch {
    return [];
  }
}
export default function SocialAttributionHarness() {
  const [events, setEvents] = useState<Event[]>([]);
  const [blocked, setBlocked] = useState(false);
  const pathname = usePathname();
  const ready = useSyncExternalStore(
    subscribeReady,
    () => true,
    () => false,
  );
  const core = useMemo(
    () =>
      createSocialAttribution({
        storage: () => window.sessionStorage,
        emit: (name, data) => {
          if (blocked) throw new Error("Local test sink blocked");
          const next = [...readLog(), { name, data }].slice(-30);
          sessionStorage.setItem(LOG, JSON.stringify(next));
          setEvents(next);
        },
      }),
    [blocked],
  );
  useEffect(() => {
    core.arrival(window.location.search, document.referrer);
  }, [core, pathname]);
  const confirmed = useCallback(() => core.firstEdit(), [core]);
  const localUrl = (code: string) =>
    "/social-attribution" + new URL(socialLinkUrl(code)).search;
  return (
    <>
      <section
        aria-label="Local attribution test controls"
        style={{ padding: 12, background: "white" }}
      >
        <p>Local test sink only. No Vercel or Clerk completion is called.</p>
        <p role="status" aria-label="Local test readiness">
          {ready ? "Local test ready" : "Loading local test"}
        </p>
        <a href={localUrl("ig_organic_profile")}>
          Instagram organic profile entry
        </a>
        {" · "}
        <a href={localUrl("fb_paid_dutch_bunny_v4")}>
          Facebook paid bunny entry
        </a>
        {" · "}
        <a href="/social-attribution/continue">Continue without tags</a>
        <p>
          <button
            onClick={() => {
              sessionStorage.removeItem(SOCIAL_STORAGE_KEY);
              sessionStorage.removeItem(REFERRER_STORAGE_KEY);
              sessionStorage.removeItem(LOG);
              setEvents([]);
            }}
          >
            Reset local attribution test
          </button>{" "}
          <button onClick={() => setEvents(readLog())}>
            Read local event log
          </button>{" "}
          <label>
            <input
              type="checkbox"
              checked={blocked}
              onChange={(e) => setBlocked(e.target.checked)}
            />
            Block local event sink
          </label>
        </p>
        <output aria-label="Local social event log">
          <pre style={{ whiteSpace: "pre-wrap" }}>
            {JSON.stringify(events, null, 2)}
          </pre>
        </output>
      </section>
      <ChartMaker
        viewer={null}
        accountsEnabled={false}
        onDesignEditConfirmed={confirmed}
      />
    </>
  );
}
