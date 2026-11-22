import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { fmtTalon } from "@/lib/game/format";
import { COIN_IMAGE } from "@/lib/game/catalog";
import { haptic } from "@/lib/telegram-webapp";
import { useGame } from "@/lib/game/use-game";
import { Coin, TintedObject } from "./ui";

const TABS = [
  { to: "/", label: "Mine", image: "/game/nav-mine.webp", tint: "var(--tint-yellow)" },
  { to: "/servers", label: "Servers", image: "/game/nav-servers.webp", tint: "var(--tint-orange)" },
  { to: "/tasks", label: "Quests", image: "/game/nav-quests.webp", tint: "var(--tint-green)" },
  { to: "/friends", label: "Friends", image: "/game/nav-friends.webp", tint: "var(--tint-rose)" },
  { to: "/wallet", label: "Wallet", image: "/game/nav-wallet.webp", tint: "var(--tint-yellow)" },
] as const;

export function BottomNav() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const activeIndex = Math.max(
    0,
    TABS.findIndex((t) => (t.to === "/" ? path === "/" : path.startsWith(t.to))),
  );
  return (
    <nav aria-label="Main navigation" className="safe-bottom pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4">
      <div className="glass-strong pointer-events-auto relative mb-2 flex w-full max-w-[420px] items-center rounded-[28px] p-1.5">
        <div
          aria-hidden
          className="absolute bottom-1.5 left-1.5 top-1.5 rounded-full bg-ink shadow-ink transition-transform duration-500 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)]"
          style={{ width: "calc((100% - 12px) / 5)", transform: `translateX(${activeIndex * 100}%)` }}
        />
        {TABS.map((t, index) => {
          const active = index === activeIndex;
          return (
            <Link
              key={t.to}
              to={t.to}
              aria-current={active ? "page" : undefined}
              onClick={() => haptic.select()}
              className={cn(
                "press relative z-10 flex h-14 flex-1 flex-col items-center justify-center gap-1 rounded-full text-[10px] font-semibold tracking-tight transition-colors duration-300",
                active ? "text-cream" : "text-ink-soft",
              )}
            >
              <TintedObject
                src={t.image}
                tint={t.tint}
                className={cn(
                  "size-7 opacity-60 transition-[transform,opacity] duration-500 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)]",
                  active && "-translate-y-0.5 scale-110 opacity-100",
                )}
              />
              <span>{t.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function TopBar() {
  const { data } = useGame();
  const me = data?.me;
  return (
    <div className="safe-top sticky top-0 z-30 -mx-4 mb-3 px-3 pb-2">
      <div className="glass-strong flex items-center justify-between gap-3 rounded-[26px] p-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-ink text-sm font-extrabold text-cream shadow-ink">
            {me?.photo ? <img src={me.photo} alt="" className="size-full object-cover" /> : (me?.name?.[0] ?? "T")}
          </div>
          <div className="min-w-0">
            <div className="truncate text-[15px] font-extrabold leading-tight tracking-tight">{me?.name ?? "TALON"}</div>
            <div className="text-[11px] font-semibold text-muted-foreground">{data?.demo ? "Preview mode" : "Miner"}</div>
          </div>
        </div>
        <Link to="/wallet" className="glass press flex items-center gap-1.5 rounded-full py-1.5 pl-1.5 pr-3.5">
          <Coin className="size-7" />
          <span className="num text-[15px] font-extrabold tracking-tight">{fmtTalon(me?.balance ?? 0, 4)}</span>
        </Link>
      </div>
    </div>
  );
}

export function GameLayout({ children }: { children: ReactNode }) {
  return (
    <div className="app-bg min-h-[100dvh]">
      <main className="mx-auto w-full max-w-[460px] px-4 pb-32">
        <TopBar />
        {children}
      </main>
      <BottomNav />
    </div>
  );
}

export function Splash({ error }: { error?: string }) {
  return (
    <div className="app-bg grid min-h-[100dvh] place-items-center px-8 text-center">
      <div className="animate-rise">
        <img src={COIN_IMAGE} alt="" className="mx-auto size-28 object-contain" />
        <div className="display mt-6 text-[52px]">TALON</div>
        <p className="mt-2 text-[15px] font-semibold text-muted-foreground">{error ?? "Warming up your servers…"}</p>
      </div>
    </div>
  );
}
