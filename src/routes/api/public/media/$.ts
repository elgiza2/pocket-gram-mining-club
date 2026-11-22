import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/media/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const path = String(params._splat ?? "");
        if (!/^(posts|tasks)\/[A-Za-z0-9._-]+\.(png|jpe?g|webp|gif)$/.test(path)) {
          return new Response("Not found", { status: 404 });
        }
        const { db } = await import("@/lib/db.server");
        const { data, error } = await db().storage.from("tln-media").download(path);
        if (error || !data) return new Response("Not found", { status: 404 });
        return new Response(data, {
          headers: {
            "Content-Type": data.type || "image/png",
            "Cache-Control": "public, max-age=604800, immutable",
          },
        });
      },
    },
  },
});
