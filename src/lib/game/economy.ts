import type { Econ, Me, OwnedServer, ServerDef } from "./types";

const HOUR = 3_600_000;

export function utcDayIndex(now: number) {
  return Math.floor(now / 86_400_000);
}

export function nextUtcMidnight(now: number) {
  return (utcDayIndex(now) + 1) * 86_400_000;
}

/** Today's flash-deal server: rotates through paid servers #3..#40. */
export function flashServerId(now: number) {
  return 3 + (utcDayIndex(now) % 38);
}

export function flashPrice(priceGram: number, discount: number) {
  return Math.max(0.01, Math.round(priceGram * (1 - discount) * 100) / 100);
}

export function turboStacksActive(me: Pick<Me, "turboStacks" | "turboUntil">, now: number) {
  return me.turboUntil && Date.parse(me.turboUntil) > now ? me.turboStacks : 0;
}

export function passActive(me: Pick<Me, "passUntil">, now: number) {
  return !!me.passUntil && Date.parse(me.passUntil) > now;
}

export function multiplier(
  me: Pick<Me, "turboStacks" | "turboUntil" | "passUntil">,
  crewBonus: number,
  econ: Pick<Econ, "turboStep" | "turboMax">,
  now: number,
) {
  const stacks = Math.min(turboStacksActive(me, now), econ.turboMax);
  const base = 1 + crewBonus + stacks * econ.turboStep;
  return base * (passActive(me, now) ? 2 : 1);
}

export function activeServers(owned: OwnedServer[], now: number) {
  return owned.filter((o) => !o.expiresAt || Date.parse(o.expiresAt) > now);
}

/** Base hourly rate of all running servers (before boosts). */
export function baseRatePerHour(owned: OwnedServer[], servers: ServerDef[], now: number) {
  const byId = new Map(servers.map((s) => [s.id, s]));
  return activeServers(owned, now).reduce((sum, o) => sum + (byId.get(o.serverId)?.ratePerHour ?? 0), 0);
}

/**
 * Mirrors tln_pending_for(): each server accrues rate × seconds inside the storage
 * window [max(lastClaim, now - storageHours), now], clipped to its own lifetime.
 */
export function pendingAmount(args: {
  now: number;
  lastClaimAt: number;
  storageHours: number;
  owned: { ratePerHour: number; acquiredAt: number; expiresAt: number | null }[];
  mult: number;
}) {
  const windowStart = Math.max(args.lastClaimAt, args.now - args.storageHours * HOUR);
  let total = 0;
  for (const o of args.owned) {
    const start = Math.max(windowStart, o.acquiredAt);
    const end = Math.min(args.now, o.expiresAt ?? args.now);
    if (end > start) total += (o.ratePerHour * (end - start)) / HOUR;
  }
  return Math.round(total * args.mult * 1e9) / 1e9;
}

/** 0..1 — how full the storage is since the last claim. */
export function storageFill(lastClaimAt: number, storageHours: number, now: number) {
  return Math.min(1, Math.max(0, (now - lastClaimAt) / (storageHours * HOUR)));
}

export interface WithdrawCheck {
  key: "min" | "community" | "social" | "fee";
  ok: boolean;
}

export function withdrawChecks(args: {
  amount: number;
  balance: number;
  communityJoined: boolean;
  invites: number;
  adsTotal: number;
  feePaid: boolean;
  econ: Pick<Econ, "withdrawMin" | "withdrawAdsAlt">;
}): WithdrawCheck[] {
  return [
    { key: "min", ok: args.amount >= args.econ.withdrawMin && args.balance >= args.amount },
    { key: "community", ok: args.communityJoined },
    { key: "social", ok: args.invites >= 1 || args.adsTotal >= args.econ.withdrawAdsAlt },
    { key: "fee", ok: args.feePaid },
  ];
}

/** Expected 30-day output of a paid server, in TALON, with no boosts. */
export function monthlyOutput(s: Pick<ServerDef, "ratePerHour" | "durationDays">) {
  return s.ratePerHour * 24 * (s.durationDays ?? 30);
}
