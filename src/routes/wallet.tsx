import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Loader2, UserPlus, Users, WalletCards, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { usePay } from "@/components/game/payment";
import { Coin, GlassCard, PageHeader, Panel, Pill, SectionTitle, TintedObject } from "@/components/game/ui";
import { checkCommunity, getWalletHistory, requestWithdraw, saveConnectedWallet } from "@/lib/game.functions";
import { withdrawChecks } from "@/lib/game/economy";
import { fmtGram, fmtTalon, shortAddr } from "@/lib/game/format";
import { isTonAddress } from "@/lib/game/wallet";
import { STATE_KEY, useGame } from "@/lib/game/use-game";
import { connectTonWallet, restoreTonWallet } from "@/lib/tonconnect";
import { haptic, openLink } from "@/lib/telegram-webapp";

export const Route = createFileRoute("/wallet")({
  head: () => ({
    meta: [
      { title: "Wallet — TALON" },
      { name: "description", content: "Your TALON balance, history and withdrawals to your connected TON wallet." },
      { property: "og:title", content: "Wallet — TALON" },
      { property: "og:description", content: "Your TALON balance, history and withdrawals to your connected TON wallet." },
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
  daily_referral_contest: "Daily referral race",
  withdraw: "Withdrawal",
  withdraw_refund: "Withdrawal returned",
  admin: "Adjustment",
};

function Requirement({
  hue,
  icon,
  title,
  detail,
  done,
  action,
}: {
  hue: "lemon" | "peach" | "sage" | "rose";
  icon: ReactNode;
  title: string;
  detail: string;
  done: boolean;
  action?: ReactNode;
}) {
  return (
    <Panel hue={hue} className="flex min-h-[154px] flex-col p-3">
      <div className="flex items-center justify-between">
        <span className="grid size-9 place-items-center rounded-2xl bg-cream/65">{icon}</span>
        {done && (
          <span className="grid size-6 place-items-center rounded-full bg-success text-success-foreground">
            <Check className="size-3.5" />
          </span>
        )}
      </div>
      <div className="mt-3 text-[13px] font-extrabold leading-tight tracking-tight">{title}</div>
      <div className="mt-1 text-[11px] font-semibold leading-snug text-ink-soft">{detail}</div>
      {action && <div className="mt-auto pt-3">{action}</div>}
    </Panel>
  );
}

function WalletPage() {
  const { data: s } = useGame();
  const qc = useQueryClient();
  const pay = usePay();
  const hist = useQuery({ queryKey: ["wallet"], enabled: !!s && !s.demo, queryFn: () => getWalletHistory() });
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [walletBusy, setWalletBusy] = useState(false);
  const restoreTried = useRef(false);

  useEffect(() => {
    if (!s || s.demo || s.me.wallet || restoreTried.current) return;
    restoreTried.current = true;
    let live = true;
    void restoreTonWallet(s.settings.botUsername)
      .then(async (address) => {
        if (!live || !address) return;
        await saveConnectedWallet({ data: { address } });
        if (live) await qc.invalidateQueries({ queryKey: STATE_KEY });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [qc, s]);

  if (!s) return null;
  const { me, econ } = s;
  const address = me.wallet ?? "";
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
  const ok = (key: string) => checks.find((c) => c.key === key)?.ok ?? false;
  const allOk = checks.every((c) => c.ok) && amt >= econ.withdrawMin && amt <= me.balance && isTonAddress(address);

  const linkWallet = async (change = false) => {
    if (s.demo) {
      toast("Open TALON in Telegram to connect your wallet");
      return;
    }
    setWalletBusy(true);
    try {
      const nextAddress = await connectTonWallet(s.settings.botUsername, change);
      await saveConnectedWallet({ data: { address: nextAddress } });
      haptic.success();
      toast.success("Wallet connected");
      await qc.invalidateQueries({ queryKey: STATE_KEY });
    } catch (error) {
      const message = (error as Error).message;
      if (!/reject|closed|not connected/i.test(message)) toast.error(message);
    } finally {
      setWalletBusy(false);
    }
  };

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
        toast.success("Community joined");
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
    if (!feeId || !allOk) return;
    setBusy(true);
    try {
      await requestWithdraw({ data: { amount: amt, feePaymentId: feeId } });
      haptic.success();
      toast.success("Withdrawal requested — we'll notify you when it's sent");
      setAmount("");
      await qc.invalidateQueries();
    } catch (error) {
      haptic.error();
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader eyebrow="Wallet" title="Your TALON" />
      <Panel hue="lemon" className="p-5">
        <div className="flex items-center justify-between">
          <div className="eyebrow">Available balance</div>
          <Coin className="size-10" />
        </div>
        <div className="display num mt-2 text-[46px]">{fmtTalon(me.balance, 5)}</div>
        <div className="mt-2 flex gap-2">
          <Pill className="bg-cream/65">Mined {fmtTalon(me.minedTotal, 3)}</Pill>
          <Pill className="bg-cream/65">Friends {fmtTalon(me.refEarned, 3)}</Pill>
        </div>
      </Panel>

      <SectionTitle title="Withdraw" action={<Pill>Min {econ.withdrawMin} TALON</Pill>} />
      <Panel hue="peach" className="p-5">
        <div className="flex items-center justify-between">
          <div className="eyebrow">Amount</div>
          <button
            className="press rounded-full bg-cream/60 px-3 py-1 text-[11px] font-extrabold"
            onClick={() => setAmount(String(Math.floor(me.balance * 1e6) / 1e6))}
          >
            MAX
          </button>
        </div>
        <div className="mt-1 flex items-baseline gap-2">
          <input
            aria-label="Withdrawal amount"
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
            className="display num min-w-0 flex-1 bg-transparent text-[44px] outline-none placeholder:text-ink/25"
          />
          <span className="text-[15px] font-extrabold">TALON</span>
        </div>
        <div className="mt-1 text-[11px] font-bold text-ink-soft">Available {fmtTalon(me.balance, 4)} TALON</div>

        <div className="my-5 h-px bg-ink/10" />
        <div className="eyebrow">Destination · filled by TON Connect</div>
        {address ? (
          <div className="glass mt-2 flex items-center gap-2.5 rounded-2xl p-2.5">
            <TintedObject src="/game/nav-wallet.webp" tint="var(--tint-yellow)" className="size-10 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-extrabold">Wallet connected</div>
              <div className="num truncate text-[11px] font-semibold text-muted-foreground">{shortAddr(address)}</div>
            </div>
            <Button size="sm" variant="glass" disabled={walletBusy} onClick={() => linkWallet(true)}>
              {walletBusy ? <Loader2 className="animate-spin" /> : "Change"}
            </Button>
          </div>
        ) : (
          <Button className="mt-3 w-full" size="lg" disabled={walletBusy} onClick={() => linkWallet()}>
            {walletBusy ? <Loader2 className="animate-spin" /> : <WalletCards />}
            Connect TON wallet
          </Button>
        )}
        <Button size="xl" className="mt-5 w-full" disabled={!allOk || busy} onClick={submit}>
          {busy ? <Loader2 className="animate-spin" /> : <Coin className="size-6" />}
          Withdraw {amt >= econ.withdrawMin ? `${fmtTalon(amt, 2)} TALON` : "TALON"}
        </Button>
      </Panel>

      <SectionTitle title="Before withdrawing" action={<Pill>3 steps</Pill>} />
      <div className="grid grid-cols-3 gap-2">
        <Requirement
          hue="sage"
          icon={<Users className="size-4" />}
          title="Community"
          detail={me.communityJoined ? "Joined" : s.settings.communityChat}
          done={ok("community")}
          action={
            !ok("community") ? (
              <Button size="sm" variant="glass" className="h-8 w-full px-1 text-[11px]" onClick={verifyCommunity} disabled={checking}>
                {checking ? <Loader2 className="animate-spin" /> : "Join & check"}
              </Button>
            ) : undefined
          }
        />
        <Requirement
          hue="lemon"
          icon={<UserPlus className="size-4" />}
          title="1 friend or 25 ads"
          detail={`${me.invites} friends · ${me.adsTotal} ads`}
          done={ok("social")}
        />
        <Requirement
          hue="rose"
          icon={<Zap className="size-4" />}
          title="Network fee"
          detail={`${fmtGram(econ.withdrawFeeGram)} GRAM · per withdrawal`}
          done={!!feeId}
          action={
            !feeId ? (
              <Button
                size="sm"
                variant="glass"
                className="h-8 w-full px-1 text-[11px]"
                onClick={() =>
                  pay({
                    kind: "withdraw_fee",
                    item: null,
                    title: "Withdrawal fee",
                    onPaid: () => void qc.invalidateQueries({ queryKey: ["wallet"] }),
                  })
                }
              >
                Pay fee
              </Button>
            ) : undefined
          }
        />
      </div>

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
