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

async function accountAddress(ui: TonConnectUI) {
  const account = ui.account;
  if (!account) return null;
  const { CHAIN, toUserFriendlyAddress } = await import("@tonconnect/sdk");
  return toUserFriendlyAddress(account.address, account.chain === CHAIN.TESTNET);
}

/** Restores an existing TON Connect session without opening a wallet modal. */
export async function restoreTonWallet(botUsername: string | null) {
  const ui = await getUI(botUsername);
  await ui.connectionRestored;
  return accountAddress(ui);
}

export async function connectTonWallet(botUsername: string | null, change = false) {
  const ui = await getUI(botUsername);
  await ui.connectionRestored;
  if (change && ui.connected) await ui.disconnect();
  if (!ui.connected) {
    await ui.openModal();
    await waitConnected(ui);
  }
  const address = await accountAddress(ui);
  if (!address) throw new Error("Wallet address is unavailable");
  return address;
}

export async function payWithTonConnect(intent: PaymentIntent, botUsername: string | null) {
  const ui = await getUI(botUsername);
  const address = await connectTonWallet(botUsername);
  await ui.sendTransaction({
    validUntil: Math.floor(Date.now() / 1000) + 600,
    messages: [{ address: intent.address, amount: intent.nano, payload: intent.payload }],
  });
  return address;
}
