import { useState } from "react";
import { Loader2, Play } from "lucide-react";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";
import { recordAdView } from "@/lib/game.functions";
import { showRewardedAd } from "@/lib/ads";
import { useAction, useGame, useNow } from "@/lib/game/use-game";

export function WatchAdButton({
  label = "Watch ad",
  variant = "default",
  size = "lg",
  className,
}: {
  label?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
}) {
  const { data: s } = useGame();
  const now = useNow(1000);
  const [busy, setBusy] = useState(false);
  const record = useAction(() => recordAdView(), {
    success: (r) =>
      r["unlocked_server"] ? "🎉 Ad Node unlocked — it's mining for you now!" : `⚡ Turbo ×${r["turbo_stacks"]} · +1 quest progress`,
  });
  if (!s) return null;
  const cooldownMs = s.me.lastAdAt ? Date.parse(s.me.lastAdAt) + s.econ.adCooldownSec * 1000 - now : 0;
  const waiting = cooldownMs > 0;

  const run = async () => {
    if (s.demo) {
      toast("Open TALON in Telegram to watch ads");
      return;
    }
    setBusy(true);
    try {
      await showRewardedAd(s.settings.adZone);
    } catch (e) {
      toast.error((e as Error)?.message || "Ad was not completed");
      setBusy(false);
      return;
    }
    try {
      await record.mutateAsync(undefined);
    } catch {
      /* toast handled by useAction */
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button variant={variant} size={size} className={className} disabled={busy || waiting} onClick={run}>
      {busy ? <Loader2 className="animate-spin" /> : <Play className="fill-current" />}
      {waiting ? `Next ad in ${Math.ceil(cooldownMs / 1000)}s` : label}
    </Button>
  );
}
