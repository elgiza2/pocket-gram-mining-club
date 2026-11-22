import { Link, useRouterState } from "@tanstack/react-router";
import { Pickaxe, Server, Target, Users, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { fmtTalon } from "@/lib/game/format";
import { haptic } from "@/lib/telegram.client";
import { useGame } from "@/lib/game/use-game";
import { Coin } from "./ui";

const TABS = [
  { to: "/", label: "Mine", icon: Pickaxe },
  { to: "/servers", label: "Servers", icon: Server },
  { to: "/tasks", label: "Quests", icon: Target },
  { to: "/friends", label: "Friends", icon: Users },
  { to: "/wallet", label: "Wallet", icon: Wallet },
] as const;

export function BottomNav() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav className="safe-bottom pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4">
      <div className="glass-strong pointer-events-auto mb-2 flex w-full max-w-[420px] items-center justify-between rounded-full p-1.5">
        {TABS.map((t) => {
          const active = t.to === "/" ? path === "/" : path.startsWith(t.to);
          const Icon = t.icon;
          return (
            <Link
              key={t.to}
              to={t.to}
              onClick={() => haptic.select()}
              className={cn(
                "press flex h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-bold tracking-tight",
                active ? "bg-ink text-cream shadow-ink" : "text-ink-soft",
              )}
            >
              <Icon className="size-[19px]" strokeWidth={2.4} />
              {t.label}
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
    <div className="safe-top sticky top-0 z-30 -mx-4 mb-2 px-4 pb-2">
      <div className="flex items-center justify-between gap-3">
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
        <img src="/game/talon-coin.webp" alt="" className="mx-auto size-28 animate-float object-contain" />
        <div className="display mt-6 text-[52px]">TALON</div>
        <p className="mt-2 text-[15px] font-semibold text-muted-foreground">{error ?? "Warming up your servers…"}</p>
      </div>
    </div>
  );
}
