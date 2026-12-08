import { socialLinks } from "./social-attribution";
const creatives = new Set([
  "dutch_bunny_v9",
  "sweater_colourways_v6",
  "sock_studio_v6",
  "hat_studio_v3",
]);
export function approvedAdSlot(code: string, slot: unknown): slot is string {
  return (
    typeof slot === "string" &&
    socialLinks.some(
      (link) =>
        link.code === code &&
        link.medium === "paid_social" &&
        creatives.has(link.creative),
    ) &&
    ["reels", "feed", "stories"].some(
      (placement) => slot === `${code}_${placement}_a`,
    )
  );
}
export function adSlotFromSearch(search: string, code: string) {
  const p = new URLSearchParams(search),
    slot = p.get("kp_slot");
  return p.getAll("kp_slot").length === 1 && approvedAdSlot(code, slot)
    ? slot
    : undefined;
}
