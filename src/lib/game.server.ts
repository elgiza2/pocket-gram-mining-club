import { db, getConfig, getSettings, num, rpc } from "./db.server";
import { econFromConfig } from "./game/catalog";
import { flashPrice, flashServerId, nextUtcMidnight } from "./game/economy";
import type { CrewDef, GameState, Me, OwnedServer, ServerDef, TaskView } from "./game/types";
import { parseRef, type TgUser } from "./game/initdata";

export const SUPER_ADMINS = ["eigiza", "torker"];

export async function ensurePlayer(u: TgUser, startParam: string | null) {
  return rpc<{ is_new: boolean; referrer_id: number | null }>("tln_register", {
    _tg: u.id,
    _username: u.username ?? null,
    _first: u.first_name ?? null,
    _last: u.last_name ?? null,
    _photo: u.photo_url ?? null,
    _lang: u.language_code ?? null,
    _ref: parseRef(startParam),
  });
}

export async function adminRole(username: string | undefined | null): Promise<"owner" | "tasks" | null> {
  if (!username) return null;
  const u = username.toLowerCase().replace(/^@/, "");
  if (SUPER_ADMINS.includes(u)) return "owner";
  const { data } = await db().from("tln_admins").select("role").ilike("username", u).maybeSingle();
  if (!data) return null;
  return data.role === "owner" ? "owner" : "tasks";
}

export function mapServer(r: Record<string, unknown>): ServerDef {
  return {
    id: num(r["id"]),
    name: String(r["name"]),
    family: num(r["family"]),
    level: num(r["level"]),
    tint: String(r["tint"]),
    unlock: r["unlock"] as ServerDef["unlock"],
    unlockTarget: r["unlock_target"] == null ? null : num(r["unlock_target"]),
    priceGram: r["price_gram"] == null ? null : num(r["price_gram"]),
    ratePerHour: num(r["rate_per_hour"]),
    durationDays: r["duration_days"] == null ? null : num(r["duration_days"]),
  };
}

export function mapCrew(r: Record<string, unknown>): CrewDef {
  return {
    id: String(r["id"]),
    name: String(r["name"]),
    tagline: String(r["tagline"] ?? ""),
    bonus: num(r["bonus"]),
    unlock: r["unlock"] as CrewDef["unlock"],
    target: r["target"] == null ? null : num(r["target"]),
    priceGram: r["price_gram"] == null ? null : num(r["price_gram"]),
    image: String(r["image"]),
  };
}

export async function loadCatalog() {
  const [servers, crew, tasks, econRaw, settings, bot] = await Promise.all([
    db().from("tln_servers").select("*").eq("active", true).order("id"),
    db().from("tln_crew").select("*").order("sort"),
    db().from("tln_tasks").select("*").eq("active", true).order("sort"),
    getConfig("economy"),
    getSettings(),
    getConfig<{ username: string }>("bot"),
  ]);
  return {
    servers: (servers.data ?? []).map(mapServer),
    crew: (crew.data ?? []).map(mapCrew),
    tasks: tasks.data ?? [],
    econ: econFromConfig(econRaw),
    settings,
    botUsername: bot?.username ?? null,
  };
}

const todayUtc = () => new Date().toISOString().slice(0, 10);

export async function loadState(tgId: number): Promise<GameState> {
  const now = Date.now();
  const [{ data: p }, owned, ownedCrew, claims, cat] = await Promise.all([
    db().from("tln_players").select("*").eq("tg_id", tgId).single(),
    db().from("tln_owned_servers").select("*").eq("tg_id", tgId).order("acquired_at"),
    db().from("tln_owned_crew").select("crew_id").eq("tg_id", tgId),
    db().from("tln_task_claims").select("task_id, period").eq("tg_id", tgId),
    loadCatalog(),
  ]);
  if (!p) throw new Error("Player not found");
  const today = todayUtc();
  const adsToday = p.ads_day === today ? num(p.ads_today) : 0;

  const me: Me = {
    tgId,
    name: [p.first_name, p.last_name].filter(Boolean).join(" ") || p.username || "Miner",
    username: p.username,
    photo: p.photo_url,
    balance: num(p.balance),
    minedTotal: num(p.mined_total),
    refEarned: num(p.ref_earned),
    lastClaimAt: p.last_claim_at,
    storageHours: num(p.storage_hours),
    adsTotal: num(p.ads_total),
    adsToday,
    lastAdAt: p.last_ad_at,
    turboStacks: num(p.turbo_stacks),
    turboUntil: p.turbo_until,
    passUntil: p.pass_until,
    crewId: p.crew_id,
    invites: num(p.invites),
    activeInvites: num(p.active_invites),
    streak: num(p.streak),
    checkedInToday: p.last_checkin === today,
    communityJoined: !!p.community_joined,
    wallet: p.wallet,
  };

  const claimed = new Set((claims.data ?? []).map((c) => `${c.task_id}:${c.period}`));
  const tasks: TaskView[] = cat.tasks.map((t) => {
    const period = t.kind === "ads_daily" ? today : "once";
    const progress =
      t.kind === "ads_daily"
        ? adsToday
        : t.kind === "ads_total"
          ? me.adsTotal
          : t.kind === "invites"
            ? me.activeInvites
            : t.kind === "community"
              ? me.communityJoined
                ? 1
                : 0
              : 0;
    return {
      id: t.id,
      title: t.title,
      description: t.description,
      kind: t.kind,
      url: t.url,
      target: num(t.target),
      reward: num(t.reward),
      imageUrl: t.image_url,
      icon: t.icon,
      progress,
      claimed: claimed.has(`${t.id}:${period}`),
    };
  });

  const flashId = flashServerId(now);
  const flashSrv = cat.servers.find((s) => s.id === flashId);
  const { count: flashBought } = await db()
    .from("tln_payments")
    .select("id", { count: "exact", head: true })
    .eq("tg_id", tgId)
    .eq("kind", "flash")
    .eq("status", "paid")
    .gte("paid_at", today);

  const role = await adminRole(p.username);

  return {
    demo: false,
    serverNow: new Date(now).toISOString(),
    me,
    servers: cat.servers,
    owned: (owned.data ?? []).map(
      (o): OwnedServer => ({
        id: o.id,
        serverId: o.server_id,
        acquiredAt: o.acquired_at,
        expiresAt: o.expires_at,
        source: o.source,
      }),
    ),
    crew: cat.crew,
    ownedCrew: (ownedCrew.data ?? []).map((c) => c.crew_id),
    tasks,
    econ: cat.econ,
    settings: {
      communityUrl: cat.settings.community_url,
      communityChat: cat.settings.community_chat,
      botUsername: cat.botUsername,
      payAddress: cat.settings.pay_address,
      adZone: cat.settings.ad_zone,
    },
    flash: {
      serverId: flashId,
      priceGram: flashPrice(flashSrv?.priceGram ?? 0.2, cat.econ.flashDiscount),
      endsAt: new Date(nextUtcMidnight(now)).toISOString(),
      bought: (flashBought ?? 0) > 0,
    },
    isAdmin: role !== null,
  };
}
