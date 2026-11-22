import { createFileRoute } from "@tanstack/react-router";

// Idempotent scheduler tick. Safe to call by anyone: it only runs work that is already due,
// and every job claims its own batch so repeated calls never double-send.
async function tick(request: Request) {
  const { runTick } = await import("@/lib/jobs.server");
  const origin = new URL(request.url).origin;
  const result = await runTick({ origin, budgetMs: 50_000, allowPosts: true });
  return Response.json({ ok: true, ...result });
}

export const Route = createFileRoute("/api/public/cron")({
  server: {
    handlers: {
      GET: ({ request }) => tick(request),
      POST: ({ request }) => tick(request),
    },
  },
});
