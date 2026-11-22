import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/tonconnect-manifest.json")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const origin = new URL(request.url).origin;
        return Response.json(
          { url: origin, name: "TALON", iconUrl: `${origin}/game/talon-icon.png` },
          { headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=3600" } },
        );
      },
    },
  },
});
