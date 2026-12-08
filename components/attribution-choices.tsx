"use client";
import { useEffect, useState } from "react";
import { PRIVATE_CHOICE_KEY } from "@/lib/private-attribution-choice";
export function AttributionChoices() {
  const [dnt, setDnt] = useState(false);
  const [disabled, setDisabled] = useState<boolean | null>(null),
    [status, setStatus] = useState("");
  useEffect(() => {
    void fetch("/api/attribution/preferences")
      .then((r) => r.json())
      .then((r) => {
        setDisabled(r.disabled);
        setDnt(r.enforcedByDnt === true);
      })
      .catch(() => setStatus("Could not load your choice. Please try again."));
  }, []);
  async function save(next: boolean) {
    try {
      if (next) window.localStorage.setItem(PRIVATE_CHOICE_KEY, "1");
      else window.localStorage.removeItem(PRIVATE_CHOICE_KEY);
    } catch {}
    try {
      const r = await fetch("/api/attribution/preferences", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ disabled: next }),
      });
      if (!r.ok) throw Error();
      const data = await r.json();
      setDisabled(data.disabled);
      setStatus(
        data.erasurePending
          ? "Campaign measurement is off. Removing the existing visit record is pending; choose Turn off again to retry."
          : data.disabled
            ? "Campaign measurement is off and this browser’s visit record has been removed."
            : "Campaign measurement is allowed. Your previous visit record is not restored.",
      );
    } catch {
      setStatus("Could not save your choice on the server. Please try again.");
    }
  }
  return (
    <section aria-label="Campaign measurement choices">
      <p>
        {disabled === null
          ? "Loading your choice…"
          : disabled
            ? "Campaign measurement is off for this browser."
            : "Campaign measurement is allowed for this browser."}
      </p>
      <button onClick={() => void save(true)}>
        Turn off campaign measurement
      </button>{" "}
      <button disabled={dnt} onClick={() => void save(false)}>
        Allow campaign measurement
      </button>
      {dnt && (
        <p>Do Not Track is enabled, so campaign measurement stays off.</p>
      )}
      <p role="status">{status}</p>
    </section>
  );
}
