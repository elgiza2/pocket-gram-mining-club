import talonCoinAsset from "@/assets/talon-coin.png.asset.json";
import type { Econ, Hue } from "./types";

export const HUES: Hue[] = ["lemon", "peach", "sage", "rose"];

export const FAMILY_NAMES = [
  "Ember Box",
  "Volt Cell",
  "Stack Rack",
  "Prism Core",
  "Turbo Fan",
  "Deep Rig",
  "Comet",
  "Orbit",
  "Crown Vault",
] as const;

export const familyImage = (family: number) => `/game/srv-${family}.webp`;
export const COIN_IMAGE = talonCoinAsset.url;

/** Storage upgrades: how long servers keep mining before a claim is needed. */
export const STORAGE_TIERS = [
  { hours: 4, priceGram: 0.3 },
  { hours: 8, priceGram: 0.8 },
  { hours: 12, priceGram: 1.5 },
  { hours: 24, priceGram: 3 },
] as const;

export const DEFAULT_ECON: Econ = {
  talonPerGram: 0.4167,
  refMineL1: 0.15,
  refMineL2: 0.05,
  refBuyL1: 0.1,
  refBuyL2: 0.03,
  inviteBonus: 0.004,
  inviteActivationAds: 10,
  turboStep: 0.1,
  turboMax: 20,
  turboMinutes: 30,
  adCooldownSec: 8,
  checkinBase: 0.0003,
  withdrawMin: 1,
  withdrawFeeGram: 0.05,
  withdrawAdsAlt: 25,
  passPriceGram: 0.15,
  flashDiscount: 0.35,
  contestPrizes: [1, 0.5, 0.25, 0.1, 0.075, 0.05, 0.04, 0.03, 0.02, 0.01],
};

export function econFromConfig(raw: Record<string, unknown> | null | undefined): Econ {
  const n = (k: string, d: number) => {
    const v = raw?.[k];
    const num = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
    return Number.isFinite(num) ? num : d;
  };
  const d = DEFAULT_ECON;
  return {
    talonPerGram: n("talon_per_gram", d.talonPerGram),
    refMineL1: n("ref_mine_l1", d.refMineL1),
    refMineL2: n("ref_mine_l2", d.refMineL2),
    refBuyL1: n("ref_buy_l1", d.refBuyL1),
    refBuyL2: n("ref_buy_l2", d.refBuyL2),
    inviteBonus: n("invite_bonus", d.inviteBonus),
    inviteActivationAds: n("invite_activation_ads", d.inviteActivationAds),
    turboStep: n("turbo_step", d.turboStep),
    turboMax: n("turbo_max", d.turboMax),
    turboMinutes: n("turbo_minutes", d.turboMinutes),
    adCooldownSec: n("ad_cooldown_sec", d.adCooldownSec),
    checkinBase: n("checkin_base", d.checkinBase),
    withdrawMin: n("withdraw_min", d.withdrawMin),
    withdrawFeeGram: n("withdraw_fee_gram", d.withdrawFeeGram),
    withdrawAdsAlt: n("withdraw_ads_alt", d.withdrawAdsAlt),
    passPriceGram: n("pass_price_gram", d.passPriceGram),
    flashDiscount: n("flash_discount", d.flashDiscount),
    contestPrizes: d.contestPrizes.map((fallback, i) => n(`contest_prize_${i + 1}`, fallback)),
  };
}
