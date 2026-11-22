import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Check, Circle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePay } from "@/components/game/payment";
import { Coin, GlassCard, PageHeader, Panel, Pill, SectionTitle } from "@/components/game/ui";
import { checkCommunity, getWalletHistory, requestWithdraw } from "@/lib/game.functions";
import { withdrawChecks } from "@/lib/game/economy";
import { fmtGram, fmtTalon, shortAddr } from "@/lib/game/format";
import { STATE_KEY, useGame } from "@/lib/game/use-game";
import { haptic, openLink } from "@/lib/telegram-webapp";

export const Route = createFileRoute("/wallet")({
  head: () => ({
    meta: [
      { title: "Wallet — TALON" },
      { name: "description", content: "Your TALON balance, history and withdrawals to your TON wallet." },
      { property: "og:title", content: "Wallet — TALON" },
      { property: "og:description", content: "Your TALON balance, history and withdrawals to your TON wallet." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: WalletPage,
});

const REASONS: Record<string, string> = {
  mining: "Mining claim",
  ref_mining_l1: "Friend mining · 15%",
  ref_mining_l2: "Level-2 mining",
  ref_purchase_l1: "Friend upgrade bonus",
  ref_purchase_l2: "Level-2 upgrade bonus",
  invite_bonus: "Verified friend",
  task: "Quest reward",
  checkin: "Daily check-in",
  gift: "Gift",
  withdraw: "Withdrawal",
  withdraw_refund: "Withdrawal returned",
  admin: "Adjustment",
};

function WalletPage() {
  const { data: s } = useGame();
  const qc = useQueryClient();
  const pay = usePay();
  const hist = useQuery({ queryKey: ["wallet"], enabled: !!s && !s.demo, queryFn: () => getWalletHistory() });
  const [address, setAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  if (!s) return null;
  const { me, econ } = s;
  const amt = Number(amount || 0);
  const feeId = hist.data?.unusedFee ?? null;
  const checks = withdrawChecks({
    amount: amt || me.balance,
    balance: me.balance,
    communityJoined: me.communityJoined,
    invites: me.invites,
    adsTotal: me.adsTotal,
    feePaid: !!feeId,
    econ,
  });
  const ok = (k: string) => checks.find((c) => c.key === k)?.ok ?? false;
  const allOk = checks.every((c) => c.ok) && amt >= econ.withdrawMin && address.length > 40;

  const verifyCommunity = async () => {
    if (s.demo) {
      toast("Open TALON in Telegram");
      return;
    }
    setChecking(true);
    try {
      const r = await checkCommunity();
      if (r.member) {
        haptic.success();
        toast.success("Community joined ✓");
        await qc.invalidateQueries({ queryKey: STATE_KEY });
      } else {
        openLink(s.settings.communityUrl);
        toast("Join the channel, then tap Check again");
      }
    } finally {
      setChecking(false);
    }
  };

  const submit = async () => {
    if (!feeId) return;
    setBusy(true);
    try {
      await requestWithdraw({ data: { amount: amt, address: address.trim(), feePaymentId: feeId } });
      haptic.success();
      toast.success("Withdrawal requested — we'll notify you when it's sent");
      setAmount("");
      await qc.invalidateQueries();
    } catch (e) {
      haptic.error();
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const Row = ({ done, title, sub, action }: { done: boolean; title: string; sub: string; action?: React.ReactNode }) => (
    <div className="flex items-center gap-3 py-2.5">
      {done ? (
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-success text-success-foreground">
          <Check className="size-4" />
        </span>
      ) : (
        <Circle className="size-7 shrink-0 text-ink/20" />
      )}
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-extrabold tracking-tight">{title}</div>
        <div className="text-[12px] font-semibold text-muted-foreground">{sub}</div>
      </div>
      {!done && action}
    </div>
  );

  return (
    <div>
      <PageHeader eyebrow="Wallet" title="Your TALON" />
      <Panel hue="lemon" className="p-5">
        <div className="flex items-center gap-2">
          <Coin className="size-9" />
          <div className="eyebrow">Balance</div>
        </div>
        <div className="display num mt-2 text-[46px]">{fmtTalon(me.balance, 5)}</div>
        <div className="mt-1 text-[13px] font-bold text-ink-soft">
          Mined {fmtTalon(me.minedTotal, 4)} · From friends {fmtTalon(me.refEarned, 4)}
        </div>
      </Panel>

      <SectionTitle title="Withdraw" action={<Pill>Min {econ.withdrawMin} TALON</Pill>} />
      <GlassCard>
        <div className="divide-y divide-ink/5">
          <Row done={me.balance >= econ.withdrawMin} title={`Reach ${econ.withdrawMin} TALON`} sub={`You have ${fmtTalon(me.balance, 4)}`} />
          <Row
            done={ok("community")}
            title="Join our community"
            sub={s.settings.communityChat}
            action={
              <Button size="sm" variant="lemon" onClick={verifyCommunity} disabled={checking}>
                {checking ? <Loader2 className="animate-spin" /> : "Check"}
              </Button>
            }
          />
          <Row
            done={ok("social")}
            title={`Invite 1 friend or watch ${econ.withdrawAdsAlt} ads`}
            sub={`${me.invites} friends · ${me.adsTotal} ads`}
          />
          <Row
            done={!!feeId}
            title={`Network fee ${fmtGram(econ.withdrawFeeGram)} GRAM`}
            sub="Paid once per withdrawal"
            action={
              <Button
                size="sm"
                variant="peach"
                onClick={() =>
                  pay({
                    kind: "withdraw_fee",
                    item: null,
                    title: "Withdrawal fee",
                    onPaid: () => void qc.invalidateQueries({ queryKey: ["wallet"] }),
                  })
                }
              >
                Pay
              </Button>
            }
          />
        </div>
        <div className="mt-3 space-y-2">
          <Input
            placeholder="Your TON wallet address (UQ… / EQ…)"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="h-12 rounded-2xl border-none bg-ink/5 text-[14px] font-semibold"
          />
          <div className="flex gap-2">
            <Input
              inputMode="decimal"
              placeholder={`Amount (min ${econ.withdrawMin})`}
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
              className="h-12 rounded-2xl border-none bg-ink/5 text-[14px] font-semibold"
            />
            <Button variant="glass" className="h-12" onClick={() => setAmount(String(Math.floor(me.balance * 1e6) / 1e6))}>
              Max
            </Button>
          </div>
          <Button size="lg" className="w-full" disabled={!allOk || busy} onClick={submit}>
            {busy && <Loader2 className="animate-spin" />} Withdraw TALON
          </Button>
        </div>
      </GlassCard>

      {(hist.data?.withdrawals.length ?? 0) > 0 && (
        <>
          <SectionTitle title="Withdrawals" />
          <GlassCard className="p-2">
            {hist.data!.withdrawals.map((w) => (
              <div key={w.id} className="flex items-center justify-between px-3 py-2.5">
                <div>
                  <div className="num text-[14px] font-extrabold">{fmtTalon(w.amount, 4)} TALON</div>
                  <div className="text-[11px] font-semibold text-muted-foreground">{shortAddr(w.address)}</div>
                </div>
                <Pill
                  className={
                    w.status === "paid" ? "bg-success text-success-foreground" : w.status === "rejected" ? "bg-destructive text-destructive-foreground" : ""
                  }
                >
                  {w.status}
                </Pill>
              </div>
            ))}
          </GlassCard>
        </>
      )}

      <SectionTitle title="History" />
      <GlassCard className="p-2">
        {(hist.data?.ledger ?? []).length === 0 && (
          <p className="p-3 text-center text-[13px] font-semibold text-muted-foreground">Your claims will show up here.</p>
        )}
        {(hist.data?.ledger ?? []).map((l, i) => (
          <div key={i} className="flex items-center justify-between px-3 py-2">
            <div>
              <div className="text-[13px] font-bold">{REASONS[l.reason] ?? l.reason}</div>
              <div className="text-[11px] font-semibold text-muted-foreground">{new Date(l.at).toLocaleString()}</div>
            </div>
            <div className={l.amount < 0 ? "num text-[13px] font-extrabold text-destructive" : "num text-[13px] font-extrabold"}>
              {l.amount > 0 ? "+" : ""}
              {fmtTalon(l.amount, 6)}
            </div>
          </div>
        ))}
      </GlassCard>
    </div>
  );
}
