import type { CrewDef, Econ, GameState, ServerDef, Settings, TaskView } from "./types";
import { flashPrice, flashServerId, nextUtcMidnight } from "./economy";

export interface DemoCatalog {
  servers: ServerDef[];
  crew: CrewDef[];
  tasks: Omit<TaskView, "progress" | "claimed">[];
  econ: Econ;
  settings: Settings;
}

/** A read-only preview of the game for browsers outside Telegram. */
export function demoState(c: DemoCatalog): GameState {
  const now = Date.now();
  const flashId = flashServerId(now);
  const flash = c.servers.find((s) => s.id === flashId);
  return {
    demo: true,
    serverNow: new Date(now).toISOString(),
    me: {
      tgId: 0,
      name: "Guest miner",
      username: null,
      photo: null,
      balance: 0.4182,
      minedTotal: 0.52,
      refEarned: 0.031,
      lastClaimAt: new Date(now - 47 * 60_000).toISOString(),
      storageHours: 2,
      adsTotal: 212,
      adsToday: 23,
      lastAdAt: null,
      turboStacks: 6,
      turboUntil: new Date(now + 18 * 60_000).toISOString(),
      passUntil: null,
      crewId: "pip",
      invites: 4,
      activeInvites: 3,
      streak: 3,
      checkedInToday: false,
      communityJoined: false,
      wallet: "UQAp1QxnLJ2z44IooUovvtVShw7hJBEdxCRV3RlbCYC3D8qj",
    },
    servers: c.servers,
    owned: [
      { id: "d1", serverId: 4, acquiredAt: new Date(now - 3 * 86400_000).toISOString(), expiresAt: new Date(now + 27 * 86400_000).toISOString(), source: "paid" },
      { id: "d2", serverId: 12, acquiredAt: new Date(now - 86400_000).toISOString(), expiresAt: new Date(now + 29 * 86400_000).toISOString(), source: "paid" },
    ],
    crew: c.crew,
    ownedCrew: ["pip"],
    tasks: c.tasks.map((t) => ({
      ...t,
      progress: t.kind === "ads_daily" ? 23 : t.kind === "ads_total" ? 212 : t.kind === "invites" ? 3 : 0,
      claimed: t.kind === "ads_daily" && t.target <= 10,
    })),
    econ: c.econ,
    settings: c.settings,
    flash: {
      serverId: flashId,
      priceGram: flashPrice(flash?.priceGram ?? 0.2, c.econ.flashDiscount),
      endsAt: new Date(nextUtcMidnight(now)).toISOString(),
      bought: false,
    },
    isAdmin: false,
  };
}
