/* Thin, SSR-safe wrapper around window.Telegram.WebApp */
type HapticStyle = "light" | "medium" | "heavy" | "rigid" | "soft";

interface TgWebApp {
  initData: string;
  initDataUnsafe: { user?: { id: number; first_name?: string; username?: string; photo_url?: string }; start_param?: string };
  version: string;
  platform: string;
  ready(): void;
  expand(): void;
  requestFullscreen?: () => void;
  isFullscreen?: boolean;
  isVersionAtLeast?: (v: string) => boolean;
  disableVerticalSwipes?: () => void;
  setHeaderColor?: (c: string) => void;
  setBackgroundColor?: (c: string) => void;
  setBottomBarColor?: (c: string) => void;
  openLink(url: string, opts?: { try_instant_view?: boolean }): void;
  openTelegramLink(url: string): void;
  HapticFeedback?: {
    impactOccurred(s: HapticStyle): void;
    notificationOccurred(t: "error" | "success" | "warning"): void;
    selectionChanged(): void;
  };
  safeAreaInset?: { top: number; bottom: number };
  contentSafeAreaInset?: { top: number; bottom: number };
  onEvent?: (e: string, cb: () => void) => void;
  BackButton?: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TgWebApp };
  }
}

export function tg(): TgWebApp | null {
  if (typeof window === "undefined") return null;
  const w = window.Telegram?.WebApp;
  return w && w.initData ? w : null;
}

export function initData() {
  return tg()?.initData ?? "";
}

export function startParam() {
  return tg()?.initDataUnsafe.start_param ?? null;
}

export function bootTelegram() {
  const w = typeof window !== "undefined" ? window.Telegram?.WebApp : undefined;
  if (!w) return;
  try {
    w.ready();
    w.expand();
    if (w.isVersionAtLeast?.("8.0") && w.requestFullscreen && !w.isFullscreen) w.requestFullscreen();
    w.disableVerticalSwipes?.();
    w.setHeaderColor?.("#FBF6EF");
    w.setBackgroundColor?.("#FBF6EF");
    w.setBottomBarColor?.("#FBF6EF");
  } catch {
    /* older clients */
  }
  const applyInsets = () => {
    const top = (w.safeAreaInset?.top ?? 0) + (w.contentSafeAreaInset?.top ?? 0);
    document.documentElement.style.setProperty("--tg-top", `${top}px`);
  };
  applyInsets();
  w.onEvent?.("safeAreaChanged", applyInsets);
  w.onEvent?.("contentSafeAreaChanged", applyInsets);
  w.onEvent?.("fullscreenChanged", applyInsets);
}

export const haptic = {
  tap: () => tg()?.HapticFeedback?.impactOccurred("light"),
  heavy: () => tg()?.HapticFeedback?.impactOccurred("heavy"),
  success: () => tg()?.HapticFeedback?.notificationOccurred("success"),
  error: () => tg()?.HapticFeedback?.notificationOccurred("error"),
  select: () => tg()?.HapticFeedback?.selectionChanged(),
};

export function openLink(url: string) {
  const w = tg();
  if (url.startsWith("https://t.me/") && w) return w.openTelegramLink(url);
  if (w) return w.openLink(url);
  window.open(url, "_blank", "noopener");
}

export function shareLink(url: string, text: string) {
  const share = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  openLink(share);
}
