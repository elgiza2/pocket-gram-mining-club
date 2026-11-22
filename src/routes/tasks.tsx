import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Check, ExternalLink, Globe, MessageCircle, MousePointerClick, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WatchAdButton } from "@/components/game/ad-button";
import { GlassCard, PageHeader, Panel, Pill, Progress, SectionTitle, TintedObject } from "@/components/game/ui";
import { claimTask, recordAdView } from "@/lib/game.functions";
import { showRewardedAd } from "@/lib/ads";
import { fmtDuration, fmtTalon } from "@/lib/game/format";
import { nextUtcMidnight } from "@/lib/game/economy";
import type { TaskView } from "@/lib/game/types";
import { useAction, useGame, useNow } from "@/lib/game/use-game";
import { openLink } from "@/lib/telegram-webapp";

export const Route = createFileRoute("/tasks")({
  head: () => ({
    meta: [
      { title: "Quests — TALON" },
      { name: "description", content: "Daily ad quests up to 1,000 ads, partner tasks and invite milestones that pay TALON." },
      { property: "og:title", content: "Quests — TALON" },
      { property: "og:description", content: "Daily ad quests, partner tasks and invite milestones that pay TALON." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TasksPage,
});

const ICONS = { message: MessageCircle, globe: Globe, browse: MousePointerClick, coin: Trophy } as const;

function TaskRow({ t, onClaim, busy }: { t: TaskView; onClaim: (t: TaskView) => void; busy: boolean }) {
  const [opened, setOpened] = useState(false);
  const Icon = ICONS[t.icon as keyof typeof ICONS] ?? Globe;
  const needsVisit = t.kind === "link" || t.kind === "community";
  const ready = needsVisit ? opened || t.progress >= 1 : t.progress >= t.target;
  return (
    <GlassCard className="flex items-center gap-3 p-3">
      <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-2xl bg-ink/6">
        {t.imageUrl ? <img src={t.imageUrl} alt="" className="size-full object-cover" /> : <Icon className="size-5" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-extrabold tracking-tight">{t.title}</div>
        <div className="num text-[12px] font-bold text-muted-foreground">+{fmtTalon(t.reward, 4)} TALON</div>
        {!needsVisit && !t.claimed && t.target > 1 && (
          <Progress value={t.progress / t.target} className="mt-1.5 h-1.5" />
        )}
      </div>
      {t.claimed ? (
        <span className="grid size-9 place-items-center rounded-full bg-success text-success-foreground">
          <Check className="size-4" />
        </span>
      ) : needsVisit && !ready ? (
        <Button
          size="sm"
          variant="lemon"
          onClick={() => {
            if (t.url) openLink(t.url);
            setTimeout(() => setOpened(true), 2500);
          }}
        >
          Go <ExternalLink />
        </Button>
      ) : ready ? (
        <Button size="sm" variant="success" disabled={busy} onClick={() => onClaim(t)}>
          {needsVisit ? "Check" : "Claim"}
        </Button>
      ) : (
        <span className="num text-[12px] font-extrabold text-muted-foreground">
          {Math.min(t.progress, t.target)}/{t.target}
        </span>
      )}
    </GlassCard>
  );
}

function TasksPage() {
  const { data: s } = useGame();
  const now = useNow(1000);
  const claim = useAction(async (t: TaskView) => { await showRewardedAd(s?.settings.adZone); await recordAdView().catch(() => null); return claimTask({ data: { taskId: t.id } }); }, {
    success: (r) => `+${fmtTalon(Number(r.amount), 4)} TALON`,
  });
  if (!s) return null;
  const ladder = s.tasks.filter((t) => t.kind === "ads_daily").sort((a, b) => a.target - b.target);
  const next = ladder.find((t) => t.progress < t.target) ?? ladder[ladder.length - 1];
  const prevTarget = ladder.filter((t) => next && t.target < next.target).pop()?.target ?? 0;
  const ladderTotal = ladder.reduce((a, t) => a + t.reward, 0);
  const social = s.tasks.filter((t) => t.kind === "community" || t.kind === "link");
  const invites = s.tasks.filter((t) => t.kind === "invites");
  const lifetime = s.tasks.filter((t) => t.kind === "ads_total");
  const readyCount = s.tasks.filter((t) => !t.claimed && t.kind !== "link" && t.kind !== "community" && t.progress >= t.target).length;

  return (
    <div>
      <PageHeader eyebrow="Quests" title="Quests" sub={`${fmtTalon(ladderTotal, 3)} TALON in today's ladder. Resets in ${fmtDuration(nextUtcMidnight(now) - now)}.`} />

      <Panel hue="sage" className="p-5">
        <div className="flex items-start justify-between">
          <div>
            <div className="eyebrow">Ads today</div>
            <div className="display num mt-1 text-[64px]">{s.me.adsToday}</div>
            {next && (
              <div className="text-[13px] font-bold text-ink-soft">
                Next reward at {next.target} · +{fmtTalon(next.reward, 4)}
              </div>
            )}
          </div>
          <TintedObject src="/game/srv-5.webp" tint="var(--tint-green)" className="size-24" />
        </div>
        {next && (
          <Progress
            value={(s.me.adsToday - prevTarget) / Math.max(1, next.target - prevTarget)}
            className="mt-4 h-3 bg-cream/60"
          />
        )}
        <WatchAdButton className="mt-4 w-full" size="xl" label="Watch ad" />
        <div className="no-scrollbar -mx-1 mt-4 flex gap-1.5 overflow-x-auto px-1">
          {ladder.map((t) => (
            <div
              key={t.id}
              className={
                t.claimed
                  ? "shrink-0 rounded-full bg-ink px-3 py-1.5 text-[11px] font-extrabold text-cream"
                  : t.progress >= t.target
                    ? "shrink-0 rounded-full bg-success px-3 py-1.5 text-[11px] font-extrabold text-success-foreground"
                    : "shrink-0 rounded-full bg-cream/70 px-3 py-1.5 text-[11px] font-extrabold"
              }
            >
              {t.target}
            </div>
          ))}
        </div>
      </Panel>

      {readyCount > 0 && (
        <div className="mt-3 text-center">
          <Pill className="bg-success text-success-foreground">{readyCount} rewards ready to claim</Pill>
        </div>
      )}

      <SectionTitle title="Daily ad ladder" />
      <div className="space-y-2">
        {ladder.map((t) => (
          <TaskRow key={t.id} t={t} onClaim={(x) => claim.mutate(x)} busy={claim.isPending} />
        ))}
      </div>

      {social.length > 0 && (
        <>
          <SectionTitle title="Community & partners" />
          <div className="space-y-2">
            {social.map((t) => (
              <TaskRow key={t.id} t={t} onClaim={(x) => claim.mutate(x)} busy={claim.isPending} />
            ))}
          </div>
        </>
      )}

      <SectionTitle title="Invite milestones" action={<Pill>{s.me.activeInvites} verified</Pill>} />
      <div className="space-y-2">
        {invites.map((t) => (
          <TaskRow key={t.id} t={t} onClaim={(x) => claim.mutate(x)} busy={claim.isPending} />
        ))}
      </div>

      <SectionTitle title="Lifetime" action={<Pill>{s.me.adsTotal} ads</Pill>} />
      <div className="space-y-2">
        {lifetime.map((t) => (
          <TaskRow key={t.id} t={t} onClaim={(x) => claim.mutate(x)} busy={claim.isPending} />
        ))}
      </div>
    </div>
  );
}
