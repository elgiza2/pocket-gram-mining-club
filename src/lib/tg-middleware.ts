import { createMiddleware } from "@tanstack/react-start";

/** Sends the signed Telegram initData with every server call and verifies it on the server. */
export const tgAuth = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    const initData = typeof window !== "undefined" ? (window.Telegram?.WebApp?.initData ?? "") : "";
    return next({ headers: { "x-tg-init-data": initData } });
  })
  .server(async ({ next }) => {
    const { getRequestHeader } = await import("@tanstack/react-start/server");
    const raw = getRequestHeader("x-tg-init-data") ?? "";
    if (!raw) throw new Error("Open TALON inside Telegram to play");
    const { verifyInitData } = await import("./game/initdata");
    const { getBot } = await import("./telegram.server");
    const bot = await getBot();
    const verified = await verifyInitData(raw, bot.id);
    return next({ context: { tg: verified.user, startParam: verified.startParam } });
  });
