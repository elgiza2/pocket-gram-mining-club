import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Loader2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Drawer, DrawerContent, DrawerTitle, DrawerDescription } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { checkPayment, startPayment } from "@/lib/game.functions";
import { fmtGram, shortAddr } from "@/lib/game/format";
import type { GameState, PaymentIntent, PaymentKind } from "@/lib/game/types";
import { STATE_KEY } from "@/lib/game/use-game";
import { haptic, openLink } from "@/lib/telegram.client";
import { payWithTonConnect, tonkeeperLink } from "@/lib/tonconnect.client";

interface PayRequest {
  kind: PaymentKind;
  item: string | null;
  title: string;
  image?: ReactNode;
  onPaid?: (intent: PaymentIntent) => void;
}

const Ctx = createContext<(r: PayRequest) => void>(() => undefined);
export const usePay = () => useContext(Ctx);

function CopyRow({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(value);
        haptic.tap();
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className="press flex w-full items-center justify-between gap-3 rounded-2xl bg-ink/5 px-4 py-3 text-left"
    >
      <div className="min-w-0">
        <div className="eyebrow">{label}</div>
        <div className="num mt-0.5 truncate text-[15px] font-bold">{label === "Address" ? shortAddr(value) : value}</div>
      </div>
      {done ? <Check className="size-4 shrink-0 text-success" /> : <Copy className="size-4 shrink-0" />}
    </button>
  );
}

export function PaymentProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [req, setReq] = useState<PayRequest | null>(null);
  const [intent, setIntent] = useState<PaymentIntent | null>(null);
  const [status, setStatus] = useState<"idle" | "creating" | "ready" | "sending" | "checking" | "paid">("idle");
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPoll = () => {
    if (poll.current) clearInterval(poll.current);
    poll.current = null;
  };

  const close = () => {
    stopPoll();
    setReq(null);
    setIntent(null);
    setStatus("idle");
  };

  const open = useCallback(
    (r: PayRequest) => {
      const s = qc.getQueryData<GameState>(STATE_KEY);
      if (!s || s.demo) {
        toast("Open TALON in Telegram to buy upgrades");
        return;
      }
      haptic.tap();
      setReq(r);
      setIntent(null);
      setStatus("creating");
      startPayment({ data: { kind: r.kind, item: r.item } })
        .then((i) => {
          setIntent(i);
          setStatus("ready");
        })
        .catch((e: Error) => {
          toast.error(e.message);
          setReq(null);
          setStatus("idle");
        });
    },
    [qc],
  );

  const check = useCallback(
    async (quiet = false) => {
      if (!intent) return;
      try {
        const r = await checkPayment({ data: { id: intent.id } });
        if (r.status === "paid") {
          stopPoll();
          setStatus("paid");
          haptic.success();
          toast.success("Payment confirmed — upgrade is live!");
          req?.onPaid?.(intent);
          await qc.invalidateQueries();
          setTimeout(close, 1200);
        } else if (!quiet) toast("Not seen on-chain yet. It can take up to a minute.");
      } catch (e) {
        if (!quiet) toast.error((e as Error).message);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [intent, req, qc],
  );

  const startPolling = () => {
    setStatus("checking");
    stopPoll();
    let n = 0;
    poll.current = setInterval(() => {
      n++;
      void check(true);
      if (n > 36) stopPoll();
    }, 5000);
  };

  useEffect(() => stopPoll, []);

  const payWallet = async () => {
    if (!intent) return;
    setStatus("sending");
    try {
      const s = qc.getQueryData<GameState>(STATE_KEY);
      await payWithTonConnect(intent, s?.settings.botUsername ?? null);
      toast("Sent! Confirming on-chain…");
      startPolling();
    } catch (e) {
      setStatus("ready");
      const msg = (e as Error).message;
      if (!/reject|closed|not connected/i.test(msg)) toast.error(msg);
    }
  };

  return (
    <Ctx.Provider value={open}>
      {children}
      <Drawer open={!!req} onOpenChange={(o) => !o && close()}>
        <DrawerContent className="border-none bg-cream">
          <div className="mx-auto w-full max-w-[440px] px-5 pb-8 pt-2">
            <div className="flex items-center gap-4">
              {req?.image && <div className="size-20 shrink-0">{req.image}</div>}
              <div className="min-w-0">
                <DrawerTitle className="text-[22px] font-extrabold tracking-[-0.04em]">{req?.title}</DrawerTitle>
                <DrawerDescription className="mt-0.5 text-[13px] font-semibold text-muted-foreground">
                  Pay in GRAM on TON · confirms automatically
                </DrawerDescription>
              </div>
            </div>

            <div className="panel hue-lemon mt-5 px-5 py-6 text-center">
              <div className="eyebrow">Amount</div>
              <div className="display num mt-2 text-[54px]">
                {intent ? fmtGram(intent.amountGram) : "…"}
                <span className="ml-1.5 text-[22px] tracking-tight">GRAM</span>
              </div>
            </div>

            {status === "creating" && (
              <div className="mt-6 flex justify-center">
                <Loader2 className="size-6 animate-spin" />
              </div>
            )}

            {intent && status !== "paid" && (
              <div className="mt-5 space-y-3">
                <Button size="lg" className="w-full" onClick={payWallet} disabled={status === "sending"}>
                  {status === "sending" ? <Loader2 className="animate-spin" /> : <Wallet />}
                  Pay with wallet
                </Button>
                <Button
                  size="lg"
                  variant="glass"
                  className="w-full"
                  onClick={() => {
                    openLink(tonkeeperLink(intent));
                    startPolling();
                  }}
                >
                  Open Tonkeeper
                </Button>
                <details className="rounded-3xl bg-ink/4 p-3">
                  <summary className="cursor-pointer px-1 text-[13px] font-bold">Pay manually</summary>
                  <div className="mt-3 space-y-2">
                    <CopyRow label="Address" value={intent.address} />
                    <CopyRow label="Comment (required)" value={intent.memo} />
                    <CopyRow label="Amount" value={`${intent.amountGram}`} />
                    <p className="px-1 text-[12px] font-medium text-muted-foreground">
                      Send exactly this amount with the comment — that's how we match your payment.
                    </p>
                  </div>
                </details>
                <Button variant="ghost" className="w-full" onClick={() => check(false)}>
                  {status === "checking" && <Loader2 className="animate-spin" />}
                  I've paid — check now
                </Button>
              </div>
            )}

            {status === "paid" && (
              <div className="mt-6 flex flex-col items-center gap-2 text-center">
                <div className="grid size-14 animate-pop place-items-center rounded-full bg-success text-success-foreground">
                  <Check className="size-7" />
                </div>
                <div className="text-[17px] font-extrabold">Paid. Enjoy the boost!</div>
              </div>
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </Ctx.Provider>
  );
}
