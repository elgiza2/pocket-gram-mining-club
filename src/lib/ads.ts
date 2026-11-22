/* Monetag rewarded ads — SDK is loaded in the root head. */
const ZONE = "12319491";

declare global {
  interface Window {
    [key: `show_${string}`]: ((arg?: unknown) => Promise<void>) | undefined;
  }
}

export function adsReady(zone = ZONE) {
  return typeof window !== "undefined" && typeof window[`show_${zone}`] === "function";
}

/** Resolves when the user finished the rewarded ad; rejects if it failed or was skipped. */
export async function showRewardedAd(zone: string | undefined = ZONE) {
  zone = zone || ZONE;
  if (typeof window === "undefined") throw new Error("No window");
  for (let i = 0; i < 20 && !adsReady(zone); i++) await new Promise((r) => setTimeout(r, 250));
  const fn = window[`show_${zone}`];
  if (!fn) throw new Error("Ads are still loading — try again in a moment");
  await fn();
}

/** Silent in-app interstitial used on screen changes to lift daily views. */
export function preloadInApp(zone = ZONE) {
  const fn = typeof window !== "undefined" ? window[`show_${zone}`] : undefined;
  if (!fn) return;
  try {
    void fn({ type: "inApp", inAppSettings: { frequency: 100, capping: 1, interval: 20, timeout: 3, everyPage: false } });
  } catch {
    /* ignore */
  }
}
