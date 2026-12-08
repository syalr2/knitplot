const analyticsHosts = new Set(["knitplot.art", "www.knitplot.art"]);
export function analyticsAllowed() {
  return !(
    process.env.NODE_ENV !== "production" ||
    typeof window === "undefined" ||
    !analyticsHosts.has(window.location.hostname) ||
    navigator.doNotTrack === "1"
  );
}
