import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Drawer, DrawerContent, DrawerTitle, DrawerDescription } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { checkPayment, saveConnectedWallet, startPayment } from "@/lib/game.functions";
import { fmtGram } from "@/lib/game/format";
import type { GameState, PaymentIntent, PaymentKind } from "@/lib/game/types";
import { STATE_KEY } from "@/lib/game/use-game";
import { haptic } from "@/lib/telegram-webapp";
import { payWithTonConnect } from "@/lib/tonconnect";

interface PayRequest {
  kind: PaymentKind;
  item: string | null;
  title: string;
  image?: ReactNode;
  onPaid?: (intent: PaymentIntent) => void;
}

const Ctx = createContext<(r: PayRequest) => void>(() => undefined);
export const usePay = () => useContext(Ctx);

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
      const address = await payWithTonConnect(intent, s?.settings.botUsername ?? null);
      await saveConnectedWallet({ data: { address } }).catch(() => null);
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
                <Button
                  size="lg"
                  className="w-full"
                  onClick={payWallet}
                  disabled={status === "sending" || status === "checking"}
                >
                  {status === "sending" ? <Loader2 className="animate-spin" /> : <Wallet />}
                  {status === "sending" ? "Opening wallet…" : "Connect wallet & pay"}
                </Button>
                {status === "checking" && (
                  <div className="glass flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-[13px] font-semibold text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" /> Confirming payment automatically…
                  </div>
                )}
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
