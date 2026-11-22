export type Hue = "lemon" | "peach" | "sage" | "rose";

export interface ServerDef {
  id: number;
  name: string;
  family: number;
  level: number;
  tint: string;
  unlock: "paid" | "ads" | "invites" | "free";
  unlockTarget: number | null;
  priceGram: number | null;
  ratePerHour: number;
  durationDays: number | null;
}

export interface OwnedServer {
  id: string;
  serverId: number;
  acquiredAt: string;
  expiresAt: string | null;
  source: string;
}

export interface CrewDef {
  id: string;
  name: string;
  tagline: string;
  bonus: number;
  unlock: "free" | "ads" | "invites" | "paid";
  target: number | null;
  priceGram: number | null;
  image: string;
}

export interface TaskView {
  id: string;
  title: string;
  description: string;
  kind: "link" | "community" | "ads_daily" | "ads_total" | "invites";
  url: string | null;
  target: number;
  reward: number;
  imageUrl: string | null;
  icon: string;
  progress: number;
  claimed: boolean;
}

export interface Econ {
  talonPerGram: number;
  refMineL1: number;
  refMineL2: number;
  refBuyL1: number;
  refBuyL2: number;
  inviteBonus: number;
  inviteActivationAds: number;
  turboStep: number;
  turboMax: number;
  turboMinutes: number;
  adCooldownSec: number;
  checkinBase: number;
  withdrawMin: number;
  withdrawFeeGram: number;
  withdrawAdsAlt: number;
  passPriceGram: number;
  flashDiscount: number;
  contestPrizes: number[];
}

export interface Me {
  tgId: number;
  name: string;
  username: string | null;
  photo: string | null;
  balance: number;
  minedTotal: number;
  refEarned: number;
  lastClaimAt: string;
  storageHours: number;
  adsTotal: number;
  adsToday: number;
  lastAdAt: string | null;
  turboStacks: number;
  turboUntil: string | null;
  passUntil: string | null;
  crewId: string;
  invites: number;
  activeInvites: number;
  streak: number;
  checkedInToday: boolean;
  communityJoined: boolean;
  wallet: string | null;
}

export interface Settings {
  communityUrl: string;
  communityChat: string;
  botUsername: string | null;
  payAddress: string;
  adZone: string;
}

export interface GameState {
  demo: boolean;
  serverNow: string;
  me: Me;
  servers: ServerDef[];
  owned: OwnedServer[];
  crew: CrewDef[];
  ownedCrew: string[];
  tasks: TaskView[];
  econ: Econ;
  settings: Settings;
  flash: { serverId: number; priceGram: number; endsAt: string; bought: boolean };
  isAdmin: boolean;
}

export type PaymentKind = "server" | "flash" | "crew" | "pass" | "storage" | "withdraw_fee";

export interface PaymentIntent {
  id: string;
  memo: string;
  amountGram: number;
  nano: string;
  address: string;
  payload: string;
  label: string;
}
