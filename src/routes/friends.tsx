import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, Crown, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GlassCard, NotchStrip, PageHeader, Panel, Pill, Progress, SectionTitle, TintedObject } from "@/components/game/ui";
import { getFriends } from "@/lib/game.functions";
import { fmtTalon } from "@/lib/game/format";
import { familyImage } from "@/lib/game/catalog";
import { useGame } from "@/lib/game/use-game";
import { haptic, shareLink } from "@/lib/telegram-webapp";

export const Route = createFileRoute("/friends")({
  head: () => ({
    meta: [
      { title: "Friends — TALON" },
      { name: "description", content: "Invite friends to TALON and earn a share of their mining and upgrades forever." },
      { property: "og:title", content: "Friends — TALON" },
      { property: "og:description", content: "Invite friends to TALON and earn a share of their mining forever." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FriendsPage,
});

function FriendsPage() {
  const { data: s } = useGame();
  const friends = useQuery({
    queryKey: ["friends"],
    enabled: !!s && !s.demo,
    queryFn: () => getFriends(),
    staleTime: 30_000,
  });
  if (!s) return null;
  const { me, econ } = s;
  const bot = s.settings.botUsername ?? "talon_bot";
  const link = `https://t.me/${bot}?startapp=r${me.tgId}`;
  const shareText = "⛏ I'm mining TALON on Telegram. Join with my link and get a head start!";
  const friendNode = s.servers.find((x) => x.unlock === "invites");
  const invites = s.tasks.filter((t) => t.kind === "invites").sort((a, b) => a.target - b.target);
  const nextTier = invites.find((t) => !t.claimed && t.progress < t.target);

  const perks = [
    { big: `+${fmtTalon(econ.inviteBonus, 3)}`, small: "per verified friend", hue: "lemon" as const },
    { big: `${Math.round(econ.refMineL1 * 100)}%`, small: "of their mining, forever", hue: "peach" as const },
    { big: `${Math.round(econ.refBuyL1 * 100)}%`, small: "of their upgrades", hue: "sage" as const },
    { big: `${Math.round(econ.refMineL2 * 100)}%`, small: "from friends of friends", hue: "rose" as const },
  ];

  return (
    <div>
      <PageHeader eyebrow="Friends" title="Invite & earn" sub={`A friend is verified after ${econ.inviteActivationAds} ads.`} />

      <div>
        <Panel hue="rose" className="px-5 pb-12 pt-5">
          <div className="flex items-center justify-between">
            <Pill className="bg-cream/70">Your squad</Pill>
            <TintedObject src="/game/crew-mira.webp" natural className="size-20" />
          </div>
          <div className="display num mt-1 text-[52px]">{me.activeInvites}</div>
          <div className="text-[13px] font-bold text-ink-soft">verified friends · {me.invites} joined</div>
          {nextTier && (
            <div className="mt-4">
              <div className="flex justify-between text-[12px] font-bold">
                <span>Next: {nextTier.title}</span>
                <span>+{fmtTalon(nextTier.reward, 3)}</span>
              </div>
              <Progress value={me.activeInvites / nextTier.target} className="mt-1.5 h-2.5 bg-cream/60" />
            </div>
          )}
          <div className="mt-5 grid grid-cols-[1fr_auto] gap-2">
            <Button size="xl" onClick={() => (s.demo ? toast("Open TALON in Telegram to invite") : shareLink(link, shareText))}>
              <Send /> Invite friends
            </Button>
            <Button
              size="xl"
              variant="glass"
              className="px-5"
              onClick={() => {
                void navigator.clipboard?.writeText(link);
                haptic.success();
                toast.success("Invite link copied");
              }}
            >
              <Copy />
            </Button>
          </div>
        </Panel>
        <NotchStrip
          items={[
            { label: "Joined", value: me.invites },
            { label: "Verified", value: me.activeInvites },
            { label: "Earned", value: fmtTalon(me.refEarned, 3) },
            { label: "Level 2", value: `${Math.round(econ.refMineL2 * 100)}%` },
          ]}
        />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        {perks.map((p) => (
          <Panel key={p.small} hue={p.hue} className="p-4">
            <div className="display num text-[32px]">{p.big}</div>
            <div className="mt-1 text-[12px] font-bold text-ink-soft">{p.small}</div>
          </Panel>
        ))}
      </div>

      {friendNode && (
        <GlassCard className="mt-3 flex items-center gap-3">
          <TintedObject src={familyImage(friendNode.family)} tint={friendNode.tint} className="size-16 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-extrabold tracking-tight">Free {friendNode.name}</div>
            <div className="text-[12px] font-semibold text-muted-foreground">Unlocks at {friendNode.unlockTarget} verified friends</div>
            <Progress value={me.activeInvites / (friendNode.unlockTarget ?? 50)} className="mt-2" />
          </div>
        </GlassCard>
      )}

      <SectionTitle
        title="Daily referral race"
        action={
          <Pill>
            <Crown className="size-3.5" /> Top 10 win
          </Pill>
        }
      />
      <Panel hue="lemon" className="mb-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="eyebrow">Today's #1 prize</div>
            <div className="display num mt-1 text-[34px]">{fmtTalon(econ.contestPrizes[0] ?? 1, 1)} TALON</div>
            <div className="mt-1 text-[12px] font-bold text-ink-soft">New joins today · rewards down to #10</div>
          </div>
          <div className="rounded-2xl bg-cream/65 px-3 py-2 text-right">
            <div className="num text-[22px] font-extrabold">{friends.data?.contest.myInvites ?? 0}</div>
            <div className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-ink-soft">
              {friends.data?.contest.myRank ? `Rank #${friends.data.contest.myRank}` : "Your joins"}
            </div>
          </div>
        </div>
      </Panel>
      <GlassCard className="p-2">
        {(friends.data?.contest.leaders ?? []).length === 0 && (
          <p className="p-3 text-center text-[13px] font-semibold text-muted-foreground">Bring today's first new miner.</p>
        )}
        {(friends.data?.contest.leaders ?? []).map((r) => (
          <div key={r.tgId} className={r.me ? "flex items-center gap-3 rounded-2xl bg-lemon px-3 py-2.5" : "flex items-center gap-3 px-3 py-2.5"}>
            <div className="num w-6 text-center text-[13px] font-extrabold">#{r.rank}</div>
            <div className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-ink text-[12px] font-extrabold text-cream">
              {r.photo ? <img src={r.photo} alt="" className="size-full object-cover" /> : r.name[0]}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-bold">{r.name}</div>
              <div className="num text-[11px] font-semibold text-muted-foreground">{r.invites} new {r.invites === 1 ? "join" : "joins"}</div>
            </div>
            <div className="num text-[13px] font-extrabold text-success">+{fmtTalon(econ.contestPrizes[r.rank - 1] ?? 0, 3)}</div>
          </div>
        ))}
      </GlassCard>

      <SectionTitle title="Your friends" />
      <GlassCard className="p-2">
        {(friends.data?.friends ?? []).length === 0 && (
          <p className="p-3 text-center text-[13px] font-semibold text-muted-foreground">No friends yet — share your link.</p>
        )}
        {(friends.data?.friends ?? []).map((f, i) => (
          <div key={i} className="flex items-center gap-3 px-3 py-2.5">
            <div className="grid size-8 place-items-center overflow-hidden rounded-full bg-ink/10 text-[12px] font-extrabold">
              {f.photo ? <img src={f.photo} alt="" className="size-full object-cover" /> : f.name[0]}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-bold">{f.name}</div>
              {!f.verified && (
                <Progress value={f.ads / econ.inviteActivationAds} className="mt-1 h-1.5" />
              )}
            </div>
            {f.verified ? (
              <Pill className="bg-success text-success-foreground">
                <Check className="size-3" /> Verified
              </Pill>
            ) : (
              <span className="num text-[12px] font-bold text-muted-foreground">
                {Math.min(f.ads, econ.inviteActivationAds)}/{econ.inviteActivationAds} ads
              </span>
            )}
          </div>
        ))}
      </GlassCard>
    </div>
  );
}
