import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowUpRight, CalendarCheck, ChevronRight, Flame, Rocket, TrendingDown, TrendingUp, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WatchAdButton } from "@/components/game/ad-button";
import { usePay } from "@/components/game/payment";
import { Coin, GlassCard, NotchStrip, Panel, Pill, Progress, SectionTitle, TintedObject } from "@/components/game/ui";
import { claimMining, dailyCheckin, recordAdView } from "@/lib/game.functions";
import { showRewardedAd } from "@/lib/ads";
import { COIN_IMAGE, familyImage } from "@/lib/game/catalog";
import {
  activeServers,
  baseRatePerHour,
  multiplier,
  passActive,
  pendingAmount,
  storageFill,
  turboStacksActive,
} from "@/lib/game/economy";
import { fmtDuration, fmtGram, fmtTalon } from "@/lib/game/format";
import { getTalonMarket, TALON_MARKET_URL } from "@/lib/market.functions";
import type { Hue } from "@/lib/game/types";
import { useAction, useGame, useNow } from "@/lib/game/use-game";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "TALON — Mine TALON every second" },
      { name: "description", content: "Your servers mine TALON nonstop. Claim, boost with Turbo and climb daily quests." },
      { property: "og:title", content: "TALON — Mine TALON every second" },
      { property: "og:description", content: "Your servers mine TALON nonstop. Claim, boost with Turbo and climb daily quests." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MinePage,
});

const WORDS: { word: string; icon: string; hue: Hue; natural?: boolean }[] = [
  { word: "TALON", icon: COIN_IMAGE, hue: "lemon", natural: true },
  { word: "faster", icon: "/game/srv-2.webp", hue: "peach" },
  { word: "together", icon: "/game/crew-mira.webp", hue: "sage" },
  { word: "nonstop", icon: "/game/srv-7.webp", hue: "rose" },
];

function useCycle(n: number, ms: number) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((x) => (x + 1) % n), ms);
    return () => clearInterval(id);
  }, [n, ms]);
  return i;
}

function MinePage() {
  const { data: s } = useGame();
  const now = useNow(200);
  const idx = useCycle(WORDS.length, 3400);
  const pay = usePay();
  const market = useQuery({ queryKey: ["talon-market"], queryFn: () => getTalonMarket(), staleTime: 60_000, refetchInterval: 300_000 });
  const claim = useAction(async () => { await showRewardedAd(s?.settings.adZone); await recordAdView().catch(() => null); return claimMining(); }, { success: (r) => `+${fmtTalon(Number(r.amount), 6)} TALON claimed` });
  const checkin = useAction(async () => { await showRewardedAd(s?.settings.adZone); return dailyCheckin(); }, {
    success: (r) => `Day ${r["streak"]} streak · +${fmtTalon(Number(r.amount), 4)} TALON`,
  });
  if (!s) return null;

  const { me, econ } = s;
  const crew = s.crew.find((c) => c.id === me.crewId) ?? s.crew[0];
  const mult = multiplier(me, crew?.bonus ?? 0, econ, now);
  const byId = new Map(s.servers.map((x) => [x.id, x]));
  const running = activeServers(s.owned, now);
  const pending = pendingAmount({
    now,
    lastClaimAt: Date.parse(me.lastClaimAt),
    storageHours: me.storageHours,
    mult,
    owned: running.map((o) => ({
      ratePerHour: byId.get(o.serverId)?.ratePerHour ?? 0,
      acquiredAt: Date.parse(o.acquiredAt),
      expiresAt: o.expiresAt ? Date.parse(o.expiresAt) : null,
    })),
  });
  const rate = baseRatePerHour(s.owned, s.servers, now) * mult;
  const fill = storageFill(Date.parse(me.lastClaimAt), me.storageHours, now);
  const fullIn = (1 - fill) * me.storageHours * 3_600_000;
  const stacks = turboStacksActive(me, now);
  const turboLeft = me.turboUntil ? Date.parse(me.turboUntil) - now : 0;
  const w = WORDS[idx]!;
  const nextQuest = s.tasks.find((t) => t.kind === "ads_daily" && !t.claimed && t.progress < t.target);
  const flash = byId.get(s.flash.serverId);

  return (
    <div className="space-y-4">
      <div className="animate-rise">
        <Panel hue={w.hue} className="px-5 pb-12 pt-5">
          <div className="flex items-center justify-between">
            <Pill className="bg-cream/70">
              <span className={running.length ? "size-1.5 animate-pulse rounded-full bg-success" : "size-1.5 rounded-full bg-ink/30"} />
              {running.length ? "Mining live" : "No server yet"}
            </Pill>
            <Pill className="bg-cream/70">
              <Zap className="size-3" /> ×{mult.toFixed(2)}
            </Pill>
          </div>

          <h1 className="display relative z-10 mt-5 text-[46px]">
            Mine
            <br />
            <span className="inline-flex items-center gap-2">
              <TintedObject
                key={`i${idx}`}
                src={w.icon}
                natural={w.natural}
                className="word-in inline-block size-[0.9em] drop-shadow-[0_8px_14px_oklch(0.17_0.004_90/0.25)]"
              />
              <span key={idx} className="word-in">
                {w.word}
              </span>
            </span>
          </h1>

          <div className="relative z-10 mt-8">
            <div className="eyebrow">Mined since last claim</div>
            <div className="num mt-1 flex items-baseline gap-2 text-[34px] font-extrabold tracking-[-0.05em]">
              +{fmtTalon(pending, 7)}
            </div>
            <div className="mt-3 flex items-center justify-between text-[12px] font-bold">
              <span>Storage {Math.round(fill * 100)}%</span>
              <span className="text-ink-soft">
                {fill >= 1 ? "Full — mining paused" : `Full in ${fmtDuration(fullIn)}`} · {me.storageHours}h
              </span>
            </div>
            <Progress value={fill} className="mt-1.5 h-2.5 bg-cream/60" tone={fill >= 1 ? "success" : "ink"} />
            <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
              <Button size="xl" onClick={() => claim.mutate(undefined)} disabled={claim.isPending || pending <= 0}>
                <Coin className="size-6" /> Claim
              </Button>
              <Button asChild size="xl" variant="glass" className="px-5">
                <Link to="/servers">
                  <Rocket /> Boost
                </Link>
              </Button>
            </div>
          </div>
        </Panel>
        <NotchStrip
          items={[
            { label: "TALON / h", value: fmtTalon(rate, rate < 0.01 ? 5 : 3) },
            { label: "Boost", value: `×${mult.toFixed(1)}` },
            { label: "Servers", value: running.length },
            { label: "Ads today", value: me.adsToday },
          ]}
        />
      </div>

      <a href={TALON_MARKET_URL} target="_blank" rel="noreferrer" className="glass press block rounded-[28px] p-4">
        <div className="flex items-center gap-3">
          <Coin className="size-12 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-extrabold tracking-tight">TALON</span>
              <span className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-ink-soft">
                <span className="size-1.5 rounded-full bg-success" /> Live
              </span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="display num text-[28px]">{market.data ? `$${market.data.priceUsd.toFixed(2)}` : "—"}</span>
              {market.data && (
                <span className={`flex items-center gap-0.5 text-[12px] font-extrabold ${market.data.change24h >= 0 ? "text-success" : "text-destructive"}`}>
                  {market.data.change24h >= 0 ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
                  {market.data.change24h >= 0 ? "+" : ""}{market.data.change24h.toFixed(1)}%
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1 text-[12px] font-extrabold text-ink-soft">
            DYOR <ArrowUpRight className="size-4" />
          </div>
        </div>
      </a>

      {running.length === 0 && (
        <GlassCard className="animate-rise">
          <div className="flex items-center gap-3">
            <TintedObject src={familyImage(1)} tint="var(--tint-orange)" className="size-16 shrink-0" />
            <div className="min-w-0">
              <div className="text-[17px] font-extrabold tracking-tight">Get your first server</div>
              <p className="text-[13px] font-medium text-muted-foreground">
                Watch 300 ads for a free Ad Node, or start from {fmtGram(s.servers.find((x) => x.unlock === "paid")?.priceGram ?? 0.2)} GRAM.
              </p>
            </div>
          </div>
          <Button asChild className="mt-3 w-full">
            <Link to="/servers">Choose a server</Link>
          </Button>
        </GlassCard>
      )}

      <Panel hue="peach" className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="eyebrow">Turbo</div>
            <div className="display mt-1 text-[34px]">+{Math.round(stacks * econ.turboStep * 100)}% speed</div>
            <p className="mt-1 text-[13px] font-semibold text-ink-soft">
              Every ad adds +{Math.round(econ.turboStep * 100)}% for {econ.turboMinutes} min. Stack up to +
              {Math.round(econ.turboMax * econ.turboStep * 100)}%.
            </p>
          </div>
          <TintedObject src="/game/srv-2.webp" tint="var(--tint-orange)" className="size-20 shrink-0" />
        </div>
        <div className="mt-4 grid grid-cols-10 gap-1">
          {Array.from({ length: econ.turboMax }).map((_, i) => (
            <div key={i} className={i < stacks ? "h-2 rounded-full bg-ink" : "h-2 rounded-full bg-cream/60"} />
          ))}
        </div>
        <div className="mt-2 flex justify-between text-[12px] font-bold text-ink-soft">
          <span>
            {stacks}/{econ.turboMax} stacks
          </span>
          <span>{turboLeft > 0 ? `ends in ${fmtDuration(turboLeft)}` : "inactive"}</span>
        </div>
        <WatchAdButton className="mt-4 w-full" label="Watch ad · +Turbo" />
        {nextQuest && (
          <Link to="/tasks" className="mt-3 flex items-center justify-between rounded-2xl bg-cream/60 px-4 py-3 text-[13px] font-bold">
            <span>
              Quest: {nextQuest.progress}/{nextQuest.target} ads → +{fmtTalon(nextQuest.reward, 4)}
            </span>
            <ChevronRight className="size-4" />
          </Link>
        )}
      </Panel>

      <GlassCard>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarCheck className="size-5" />
            <div className="text-[17px] font-extrabold tracking-tight">Daily check-in</div>
          </div>
          <Pill>Day {me.checkedInToday ? me.streak : me.streak + 1}</Pill>
        </div>
        <div className="mt-3 grid grid-cols-7 gap-1.5">
          {Array.from({ length: 7 }).map((_, i) => {
            const filled = me.checkedInToday ? ((me.streak - 1) % 7) + 1 : me.streak % 7;
            const done = i < filled;
            return (
              <div
                key={i}
                className={
                  done
                    ? "grid aspect-square place-items-center rounded-xl bg-ink text-[11px] font-extrabold text-cream"
                    : "grid aspect-square place-items-center rounded-xl bg-ink/6 text-[11px] font-extrabold"
                }
              >
                {i + 1}
              </div>
            );
          })}
        </div>
        <Button
          className="mt-3 w-full"
          variant={me.checkedInToday ? "glass" : "sage"}
          disabled={me.checkedInToday || checkin.isPending}
          onClick={() => checkin.mutate(undefined)}
        >
          {me.checkedInToday ? "Come back tomorrow" : "Check in"}
        </Button>
      </GlassCard>

      {flash && !s.flash.bought && (
        <Panel hue="rose" className="p-5">
          <div className="flex items-center gap-4">
            <TintedObject src={familyImage(flash.family)} tint={flash.tint} className="size-24 shrink-0" />
            <div className="min-w-0">
              <Pill className="bg-cream/70">
                <Flame className="size-3" /> Flash deal · {fmtDuration(Date.parse(s.flash.endsAt) - now)}
              </Pill>
              <div className="mt-2 text-[20px] font-extrabold tracking-[-0.04em]">{flash.name}</div>
              <div className="text-[13px] font-bold text-ink-soft">
                <s className="opacity-60">{fmtGram(flash.priceGram ?? 0)}</s> → {fmtGram(s.flash.priceGram)} GRAM
              </div>
            </div>
          </div>
          <Button
            variant="default"
            className="mt-4 w-full"
            onClick={() =>
              pay({
                kind: "flash",
                item: String(flash.id),
                title: `${flash.name} · −${Math.round(econ.flashDiscount * 100)}%`,
                image: <TintedObject src={familyImage(flash.family)} tint={flash.tint} className="size-full" />,
              })
            }
          >
            Grab for {fmtGram(s.flash.priceGram)} GRAM
          </Button>
        </Panel>
      )}

      <SectionTitle title="Power-ups" />
      <div className="grid grid-cols-2 gap-3">
        <GlassCard
          onClick={() =>
            pay({
              kind: "pass",
              item: "24h",
              title: "Turbo Pass · 2× for 24h",
              image: <TintedObject src="/game/srv-7.webp" tint="var(--tint-yellow)" className="size-full" />,
            })
          }
        >
          <TintedObject src="/game/srv-7.webp" tint="var(--tint-yellow)" className="size-14" />
          <div className="mt-2 text-[15px] font-extrabold tracking-tight">Turbo Pass</div>
          <div className="text-[12px] font-semibold text-muted-foreground">
            {passActive(me, now) ? `Active · ${fmtDuration(Date.parse(me.passUntil!) - now)}` : "2× mining · 24h"}
          </div>
          <div className="mt-2 text-[13px] font-extrabold">{fmtGram(econ.passPriceGram)} GRAM</div>
        </GlassCard>
        <Link to="/friends" className="glass press block rounded-3xl p-4">
          <TintedObject src="/game/crew-mira.webp" tint="var(--tint-green)" className="size-14" />
          <div className="mt-2 text-[15px] font-extrabold tracking-tight">Invite & earn</div>
          <div className="text-[12px] font-semibold text-muted-foreground">{Math.round(econ.refMineL1 * 100)}% of friends' mining</div>
          <div className="mt-2 text-[13px] font-extrabold">{me.activeInvites} verified</div>
        </Link>
      </div>
    </div>
  );
}
