import type { TonConnectUI } from "@tonconnect/ui";
import type { PaymentIntent } from "./game/types";

let instance: TonConnectUI | null = null;

async function getUI(botUsername: string | null) {
  if (instance) return instance;
  const { TonConnectUI } = await import("@tonconnect/ui");
  instance = new TonConnectUI({
    manifestUrl: `${window.location.origin}/tonconnect-manifest.json`,
    actionsConfiguration: botUsername ? { twaReturnUrl: `https://t.me/${botUsername}` as `${string}://${string}` } : {},
  });
  return instance;
}

function waitConnected(ui: TonConnectUI) {
  return new Promise<void>((resolve, reject) => {
    if (ui.connected) return resolve();
    const offStatus = ui.onStatusChange((w) => {
      if (w) {
        offStatus();
        offModal();
        resolve();
      }
    });
    const offModal = ui.onModalStateChange((s) => {
      if (s.status === "closed" && !ui.connected) {
        offStatus();
        offModal();
        reject(new Error("Wallet not connected"));
      }
    });
  });
}

export async function payWithTonConnect(intent: PaymentIntent, botUsername: string | null) {
  const ui = await getUI(botUsername);
  if (!ui.connected) {
    await ui.openModal();
    await waitConnected(ui);
  }
  await ui.sendTransaction({
    validUntil: Math.floor(Date.now() / 1000) + 600,
    messages: [{ address: intent.address, amount: intent.nano, payload: intent.payload }],
  });
}

export function tonkeeperLink(intent: PaymentIntent) {
  return `https://app.tonkeeper.com/transfer/${intent.address}?amount=${intent.nano}&text=${encodeURIComponent(intent.memo)}`;
}
