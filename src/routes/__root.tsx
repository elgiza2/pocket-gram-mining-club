import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { GameLayout, Splash } from "@/components/game/shell";
import { PaymentProvider } from "@/components/game/payment";
import { bootTelegram } from "@/lib/telegram-webapp";
import { preloadInApp } from "@/lib/ads";
import { useGame } from "@/lib/game/use-game";

function NotFoundComponent() {
  return (
    <div className="app-bg grid min-h-[100dvh] place-items-center px-6 text-center">
      <div>
        <div className="display text-[96px]">404</div>
        <p className="mt-2 font-semibold text-muted-foreground">This mine is empty.</p>
        <Button asChild className="mt-6">
          <Link to="/">Back to mining</Link>
        </Button>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="app-bg grid min-h-[100dvh] place-items-center px-6 text-center">
      <div>
        <div className="display text-[44px]">Hiccup.</div>
        <p className="mt-2 font-semibold text-muted-foreground">Something went wrong. Try again.</p>
        <Button
          className="mt-6"
          onClick={() => {
            router.invalidate();
            reset();
          }}
        >
          Try again
        </Button>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" },
      { name: "theme-color", content: "#FBF6EF" },
      { title: "TALON — Mining game on Telegram" },
      { name: "description", content: "Mine TALON with servers, boost with Turbo, invite friends and withdraw to TON." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700;800;900&display=swap" },
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
    ],
    scripts: [
      { src: "https://telegram.org/js/telegram-web-app.js?59" },
      { src: "https://libtl.com/sdk.js", "data-zone": "12319491", "data-sdk": "show_12319491", async: true },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function GameGate({ children }: { children: ReactNode }) {
  const { data, error, refetch, isLoading } = useGame();
  if (error && !data)
    return (
      <div onClick={() => refetch()}>
        <Splash error={`${(error as Error).message} · tap to retry`} />
      </div>
    );
  if (isLoading || !data) return <Splash />;
  return <GameLayout>{children}</GameLayout>;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const bare = path.startsWith("/101");

  useEffect(() => {
    bootTelegram();
    const t = setTimeout(() => preloadInApp(), 3000);
    return () => clearTimeout(t);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <PaymentProvider>
        {bare ? (
          <Outlet />
        ) : (
          <GameGate>
            <Outlet />
          </GameGate>
        )}
      </PaymentProvider>
      <Toaster position="bottom-center" offset="92px" mobileOffset="92px" richColors={false} />
    </QueryClientProvider>
  );
}
