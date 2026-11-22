import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Check, Clock, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePay } from "@/components/game/payment";
import { GlassCard, PageHeader, Panel, Pill, Progress, SectionTitle, TintedObject } from "@/components/game/ui";
import { selectCrew } from "@/lib/game.functions";
import { FAMILY_NAMES, familyImage, STORAGE_TIERS } from "@/lib/game/catalog";
import { activeServers, monthlyOutput } from "@/lib/game/economy";
import { fmtDuration, fmtGram, fmtTalon } from "@/lib/game/format";
import type { ServerDef } from "@/lib/game/types";
import { useAction, useGame, useNow } from "@/lib/game/use-game";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/servers")({
  head: () => ({
    meta: [
      { title: "Servers — TALON" },
      { name: "description", content: "90 mining servers, crew characters and storage upgrades. Build your TALON fleet." },
      { property: "og:title", content: "Servers — TALON" },
      { property: "og:description", content: "90 mining servers, crew characters and storage upgrades." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ServersPage,
});

function ServerArt({ s, className }: { s: Pick<ServerDef, "family" | "tint">; className?: string }) {
  return <TintedObject src={familyImage(s.family)} tint={s.tint} className={className} />;
}

function ServersPage() {
  const { data: s } = useGame();
  const now = useNow(1000);
  const pay = usePay();
  const [family, setFamily] = useState(1);
  const pickCrew = useAction((crewId: string) => selectCrew({ data: { crewId } }), { success: () => "Crew member on shift" });
  const owned = useMemo(() => (s ? activeServers(s.owned, now) : []), [s, now]);
  if (!s) return null;
  const { me } = s;
  const byId = new Map(s.servers.map((x) => [x.id, x]));
  const adNode = s.servers.find((x) => x.unlock === "ads");
  const friendNode = s.servers.find((x) => x.unlock === "invites");
  const ownsId = (id: number) => owned.some((o) => o.serverId === id);
  const paid = s.servers.filter((x) => x.unlock === "paid" && x.family === family);

  const buyServer = (x: ServerDef) =>
    pay({ kind: "server", item: String(x.id), title: x.name, image: <ServerArt s={x} className="size-full" /> });

  return (
    <div>
      <PageHeader eyebrow="Your fleet" title={<>90 servers.<br />One empire.</>} sub="Bigger machines mine faster. Each paid server runs for 30 days." />

      {owned.length > 0 && (
        <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
          {owned.map((o) => {
            const d = byId.get(o.serverId);
            if (!d) return null;
            return (
              <GlassCard key={o.id} className="w-40 shrink-0 p-3">
                <ServerArt s={d} className="mx-auto block size-20" />
                <div className="mt-1 truncate text-[14px] font-extrabold tracking-tight">{d.name}</div>
                <div className="num text-[12px] font-semibold text-muted-foreground">{fmtTalon(d.ratePerHour * 24, 4)} / day</div>
                <div className="mt-1.5 flex items-center gap-1 text-[11px] font-bold">
                  <Clock className="size-3" />
                  {o.expiresAt ? fmtDuration(Date.parse(o.expiresAt) - now) : "Forever"}
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      <SectionTitle title="Free servers" />
      <div className="grid grid-cols-2 gap-3">
        {adNode && (
          <Panel hue="lemon" className="p-4">
            <ServerArt s={adNode} className="block size-20" />
            <div className="mt-1 text-[16px] font-extrabold tracking-tight">{adNode.name}</div>
            <div className="text-[12px] font-semibold text-ink-soft">Watch {adNode.unlockTarget} ads</div>
            {ownsId(adNode.id) ? (
              <Pill className="mt-3 bg-cream/70">
                <Check className="size-3" /> Mining
              </Pill>
            ) : (
              <>
                <Progress value={me.adsTotal / (adNode.unlockTarget ?? 300)} className="mt-3 bg-cream/60" />
                <div className="num mt-1 text-[11px] font-bold">
                  {Math.min(me.adsTotal, adNode.unlockTarget ?? 300)}/{adNode.unlockTarget}
                </div>
              </>
            )}
          </Panel>
        )}
        {friendNode && (
          <Panel hue="sage" className="p-4">
            <ServerArt s={friendNode} className="block size-20" />
            <div className="mt-1 text-[16px] font-extrabold tracking-tight">{friendNode.name}</div>
            <div className="text-[12px] font-semibold text-ink-soft">{friendNode.unlockTarget} verified friends</div>
            {ownsId(friendNode.id) ? (
              <Pill className="mt-3 bg-cream/70">
                <Check className="size-3" /> Mining
              </Pill>
            ) : (
              <>
                <Progress value={me.activeInvites / (friendNode.unlockTarget ?? 50)} className="mt-3 bg-cream/60" />
                <div className="num mt-1 text-[11px] font-bold">
                  {Math.min(me.activeInvites, friendNode.unlockTarget ?? 50)}/{friendNode.unlockTarget}
                </div>
              </>
            )}
          </Panel>
        )}
      </div>

      <SectionTitle title="Shop" action={<Pill>{s.servers.filter((x) => x.unlock === "paid").length} machines</Pill>} />
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
        {FAMILY_NAMES.map((n, i) => (
          <button
            key={n}
            onClick={() => setFamily(i + 1)}
            className={cn(
              "press flex shrink-0 items-center gap-1.5 rounded-full py-1.5 pl-1.5 pr-3.5 text-[13px] font-bold",
              family === i + 1 ? "bg-ink text-cream shadow-ink" : "glass",
            )}
          >
            <img src={familyImage(i + 1)} alt="" className="size-7 object-contain" />
            {n}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {paid.map((x) => (
          <GlassCard key={x.id} className="flex flex-col p-3">
            <div className="relative">
              <ServerArt s={x} className="mx-auto block size-24" />
              <span className="absolute left-0 top-0 rounded-full bg-ink px-2 py-0.5 text-[10px] font-extrabold text-cream">#{x.id}</span>
              {ownsId(x.id) && (
                <span className="absolute right-0 top-0 grid size-6 place-items-center rounded-full bg-success text-success-foreground">
                  <Check className="size-3.5" />
                </span>
              )}
            </div>
            <div className="mt-1 truncate text-[15px] font-extrabold tracking-tight">{x.name}</div>
            <div className="num text-[12px] font-semibold text-muted-foreground">{fmtTalon(x.ratePerHour * 24, 4)} TALON / day</div>
            <div className="num text-[11px] font-semibold text-muted-foreground">≈ {fmtTalon(monthlyOutput(x), 3)} in 30 days</div>
            <Button size="sm" className="mt-2.5 w-full" onClick={() => buyServer(x)}>
              {fmtGram(x.priceGram ?? 0)} GRAM
            </Button>
          </GlassCard>
        ))}
      </div>

      <SectionTitle title="Storage" />
      <GlassCard>
        <p className="text-[13px] font-semibold text-muted-foreground">
          Servers stop filling when storage is full. Now: <b className="text-ink">{me.storageHours}h</b>
        </p>
        <div className="mt-3 grid grid-cols-4 gap-2">
          {STORAGE_TIERS.map((t) => {
            const have = me.storageHours >= t.hours;
            return (
              <button
                key={t.hours}
                disabled={have}
                onClick={() => pay({ kind: "storage", item: String(t.hours), title: `${t.hours}h storage` })}
                className={cn(
                  "press rounded-2xl px-1 py-3 text-center",
                  have ? "bg-ink text-cream" : "bg-ink/6",
                )}
              >
                <div className="text-[18px] font-extrabold tracking-tight">{t.hours}h</div>
                <div className="text-[11px] font-bold opacity-75">{have ? "Owned" : `${fmtGram(t.priceGram)} GRAM`}</div>
              </button>
            );
          })}
        </div>
      </GlassCard>

      <SectionTitle title="Crew" />
      <div className="space-y-3">
        {s.crew.map((c, i) => {
          const owns = s.ownedCrew.includes(c.id);
          const active = me.crewId === c.id;
          const reachable =
            c.unlock === "free" ||
            (c.unlock === "ads" && me.adsTotal >= (c.target ?? 0)) ||
            (c.unlock === "invites" && me.activeInvites >= (c.target ?? 0));
          const hue = (["lemon", "peach", "sage", "rose", "lemon"] as const)[i % 5]!;
          return (
            <Panel key={c.id} hue={hue} className="flex items-center gap-4 p-4">
              <img src={c.image} alt={c.name} className="size-20 shrink-0 object-contain drop-shadow-[0_10px_16px_oklch(0.17_0.004_90/0.25)]" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <div className="text-[18px] font-extrabold tracking-tight">{c.name}</div>
                  <Pill className="bg-cream/70">+{Math.round(c.bonus * 100)}%</Pill>
                </div>
                <div className="text-[12px] font-semibold text-ink-soft">{c.tagline}</div>
                <div className="mt-2">
                  {active ? (
                    <Pill className="bg-ink text-cream">On shift</Pill>
                  ) : owns || reachable ? (
                    <Button size="sm" onClick={() => pickCrew.mutate(c.id)}>
                      Put on shift
                    </Button>
                  ) : c.unlock === "paid" ? (
                    <Button
                      size="sm"
                      onClick={() =>
                        pay({
                          kind: "crew",
                          item: c.id,
                          title: `${c.name} · +${Math.round(c.bonus * 100)}%`,
                          image: <img src={c.image} alt="" className="size-full object-contain" />,
                        })
                      }
                    >
                      {fmtGram(c.priceGram ?? 0)} GRAM
                    </Button>
                  ) : (
                    <Pill className="bg-cream/70">
                      <Lock className="size-3" />
                      {c.unlock === "ads" ? `${me.adsTotal}/${c.target} ads` : `${me.activeInvites}/${c.target} friends`}
                    </Pill>
                  )}
                </div>
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
