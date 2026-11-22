import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "crypto";

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export const Route = createFileRoute("/api/public/telegram/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { webhookSecret, botConnected } = await import("@/lib/telegram.server");
        if (!botConnected()) return new Response("Bot not connected", { status: 503 });
        const got = request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "";
        if (!safeEqual(got, webhookSecret())) return new Response("Unauthorized", { status: 401 });

        const update = await request.json().catch(() => null);
        if (!update || typeof update.update_id !== "number") return Response.json({ ok: true, ignored: true });

        const origin = new URL(request.url).origin;
        const { getSettings } = await import("@/lib/db.server");
        const { resolveAppUrl, runTick } = await import("@/lib/jobs.server");
        const { handleUpdate } = await import("@/lib/bot.server");
        const settings = await getSettings();
        try {
          await handleUpdate(update, resolveAppUrl(settings.app_url, origin));
        } catch (e) {
          console.error("telegram update failed", e);
        }
        // Opportunistic light tick: keeps reminders and payment checks moving between scheduler calls.
        await runTick({ origin, budgetMs: 6000, allowPosts: false }).catch((e) => console.error("tick failed", e));
        return Response.json({ ok: true });
      },
    },
  },
});
