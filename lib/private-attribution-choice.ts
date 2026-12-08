export const PRIVATE_CHOICE_KEY = "knitplot-private-attribution-disabled";
export function privateAttributionChoiceAllows() {
  try {
    return (
      typeof window === "undefined" ||
      window.localStorage.getItem(PRIVATE_CHOICE_KEY) !== "1"
    );
  } catch {
    return true;
  }
}
