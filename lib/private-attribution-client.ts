"use client";
import { adSlotFromSearch } from "./private-attribution-slots";
import { privateAttributionChoiceAllows } from "./private-attribution-choice";
import { analyticsAllowed } from "./analytics-policy";
import { socialLinkFromSearch } from "./social-attribution";
type Stage = "arrival" | "edit" | "download";
export function createPrivateAttributionSender(
  allowed: () => boolean,
  post: (body: {
    stage: Stage;
    code?: string;
    slot?: string;
  }) => Promise<unknown>,
) {
  let queue = Promise.resolve();
  const send = (stage: Stage, code?: string, slot?: string) => {
    if (!allowed()) return;
    queue = queue
      .then(async () => {
        if (allowed())
          await post({
            stage,
            ...(code ? { code } : {}),
            ...(slot ? { slot } : {}),
          });
      })
      .catch(() => {});
  };
  return {
    settled() {
      return queue;
    },
    arrival(search: string) {
      const code = socialLinkFromSearch(search)?.code;
      send("arrival", code, code ? adSlotFromSearch(search, code) : undefined);
    },
    edit() {
      send("edit");
    },
    download() {
      send("download");
    },
  };
}
const sender = createPrivateAttributionSender(
  () =>
    process.env.NEXT_PUBLIC_PRIVATE_ATTRIBUTION_ENABLED === "true" &&
    analyticsAllowed() &&
    privateAttributionChoiceAllows(),
  (body) =>
    fetch("/api/attribution", {
      method: "POST",
      credentials: "same-origin",
      keepalive: true,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
);
export const recordPrivateArrival = sender.arrival;
export const recordPrivateEdit = sender.edit;
export const recordPrivateDownload = sender.download;
