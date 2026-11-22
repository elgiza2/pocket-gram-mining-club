import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { tgAuth } from "./tg-middleware";

async function requireRole(username: string | undefined, need: "owner" | "tasks") {
  const { adminRole } = await import("./game.server");
  const role = await adminRole(username);
  if (!role || (need === "owner" && role !== "owner")) throw new Error("Not allowed");
  return role;
}

async function origin() {
  const { getRequest } = await import("@tanstack/react-start/server");
  return new URL(getRequest().url).origin;
}

export const adminMe = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .handler(async ({ context }) => {
    const { adminRole } = await import("./game.server");
    const { botConnected } = await import("./telegram.server");
    return { role: await adminRole(context.tg.username), username: context.tg.username ?? null, bot: botConnected() };
  });

export const adminOverview = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .handler(async ({ context }) => {
    await requireRole(context.tg.username, "owner");
    const { db, rpc } = await import("./db.server");
    const [stats, payments, withdrawals, jobs] = await Promise.all([
      rpc<Record<string, number>>("tln_stats"),
      db()
        .from("tln_payments")
        .select("id, tg_id, kind, item, amount_gram, status, memo, created_at, paid_at, tln_players(username, first_name)")
        .eq("status", "paid")
        .order("paid_at", { ascending: false })
        .limit(30),
      db()
        .from("tln_withdrawals")
        .select("id, tg_id, amount, address, status, created_at, tln_players(username, first_name, ads_total, invites, gram_spent)")
        .order("created_at", { ascending: false })
        .limit(60),
      db().from("tln_jobs").select("slot_key, kind, status, sent, failed, error, created_at").order("created_at", { ascending: false }).limit(12),
    ]);
    return { stats, payments: payments.data ?? [], withdrawals: withdrawals.data ?? [], jobs: jobs.data ?? [] };
  });

export const adminProcessWithdrawal = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), approve: z.boolean(), note: z.string().max(200).default("") }).parse(d),
  )
  .handler(async ({ context, data }) => {
    await requireRole(context.tg.username, "owner");
    const { rpc } = await import("./db.server");
    const { tgApi } = await import("./telegram.server");
    const r = await rpc<{ ok: boolean; error?: string; tg_id?: number; amount?: number }>("tln_process_withdraw", {
      _id: data.id,
      _approve: data.approve,
      _tx: data.note || null,
      _by: context.tg.username ?? String(context.tg.id),
    });
    if (!r.ok) throw new Error(r.error ?? "Failed");
    await tgApi("sendMessage", {
      chat_id: r.tg_id,
      text: data.approve
        ? `✅ <b>Withdrawal sent</b>\n\n<b>${r.amount} TALON</b> is on its way to your wallet.`
        : `↩️ <b>Withdrawal returned</b>\n\n<b>${r.amount} TALON</b> is back in your balance.${data.note ? `\nReason: ${data.note}` : ""}`,
      parse_mode: "HTML",
    }).catch(() => undefined);
    return r;
  });

const taskSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().min(2).max(80),
  description: z.string().max(200).default(""),
  kind: z.enum(["link", "community", "ads_daily", "ads_total", "invites"]),
  url: z.string().url().max(300).nullable().default(null),
  chat: z.string().max(80).nullable().default(null),
  target: z.number().int().min(0).max(1_000_000).default(0),
  reward: z.number().min(0).max(1000),
  image_url: z.string().max(400).nullable().default(null),
  icon: z.string().max(20).default("message"),
  active: z.boolean().default(true),
  sort: z.number().int().default(100),
});

export const adminListTasks = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .handler(async ({ context }) => {
    await requireRole(context.tg.username, "tasks");
    const { db } = await import("./db.server");
    const { data } = await db().from("tln_tasks").select("*").order("sort");
    return data ?? [];
  });

export const adminSaveTask = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .inputValidator((d: unknown) => taskSchema.parse(d))
  .handler(async ({ context, data }) => {
    await requireRole(context.tg.username, "tasks");
    const { db } = await import("./db.server");
    const { id, ...row } = data;
    const payload = { ...row, updated_at: new Date().toISOString() };
    const q = id
      ? db().from("tln_tasks").update(payload).eq("id", id)
      : db().from("tln_tasks").insert({ ...payload, created_by: context.tg.id });
    const { error } = await q;
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminDeleteTask = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await requireRole(context.tg.username, "tasks");
    const { db } = await import("./db.server");
    const { error } = await db().from("tln_tasks").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminUploadImage = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .inputValidator((d: unknown) =>
    z
      .object({ base64: z.string().max(4_000_000), contentType: z.enum(["image/png", "image/jpeg", "image/webp", "image/gif"]) })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await requireRole(context.tg.username, "tasks");
    const { db } = await import("./db.server");
    const ext = data.contentType.split("/")[1];
    const path = `tasks/${crypto.randomUUID()}.${ext}`;
    const bytes = Uint8Array.from(atob(data.base64), (c) => c.charCodeAt(0));
    const { error } = await db().storage.from("tln-media").upload(path, bytes, { contentType: data.contentType });
    if (error) throw new Error(error.message);
    return { url: `/api/public/media/${path}` };
  });

export const adminListAdmins = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .handler(async ({ context }) => {
    await requireRole(context.tg.username, "owner");
    const { db } = await import("./db.server");
    const { data } = await db().from("tln_admins").select("*").order("created_at");
    return data ?? [];
  });

export const adminSetAdmin = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        username: z
          .string()
          .min(3)
          .max(40)
          .transform((s) => s.replace(/^@/, "").toLowerCase()),
        remove: z.boolean().default(false),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await requireRole(context.tg.username, "owner");
    const { db } = await import("./db.server");
    const { SUPER_ADMINS } = await import("./game.server");
    if (SUPER_ADMINS.includes(data.username)) throw new Error("Super admins can't be changed");
    if (data.remove) await db().from("tln_admins").delete().eq("username", data.username);
    else
      await db()
        .from("tln_admins")
        .upsert({ username: data.username, role: "tasks", added_by: context.tg.username ?? null }, { onConflict: "username" });
    return { ok: true };
  });

export const adminSendGift = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .inputValidator((d: unknown) =>
    z.object({ title: z.string().min(2).max(60), amount: z.number().positive().max(100), hours: z.number().int().min(1).max(168) }).parse(d),
  )
  .handler(async ({ context, data }) => {
    await requireRole(context.tg.username, "owner");
    const { giftBroadcast } = await import("./jobs.server");
    await giftBroadcast(`manual:gift:${Date.now()}`, data.title, data.amount, data.hours);
    return { ok: true };
  });

export const adminBroadcast = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        text: z.string().min(2).max(3500),
        buttonText: z.string().max(40).optional(),
        buttonUrl: z.string().url().optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await requireRole(context.tg.username, "owner");
    const { enqueueBroadcast } = await import("./jobs.server");
    await enqueueBroadcast(`manual:msg:${Date.now()}`, {
      tpl: "custom",
      text: data.text,
      button_text: data.buttonText,
      button_url: data.buttonUrl,
    });
    return { ok: true };
  });

export const adminPostNow = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .handler(async ({ context }) => {
    await requireRole(context.tg.username, "owner");
    const { db } = await import("./db.server");
    await db().from("tln_jobs").insert({ slot_key: `manual:post:${Date.now()}`, kind: "channel_post", payload: {} });
    const { runTick } = await import("./jobs.server");
    return runTick({ origin: await origin(), budgetMs: 25_000, allowPosts: true });
  });

export const adminRunTick = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .handler(async ({ context }) => {
    await requireRole(context.tg.username, "owner");
    const { runTick } = await import("./jobs.server");
    return runTick({ origin: await origin(), budgetMs: 20_000, allowPosts: false });
  });

export const adminGetSettings = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .handler(async ({ context }) => {
    await requireRole(context.tg.username, "owner");
    const { getConfig, getSettings } = await import("./db.server");
    return { economy: ((await getConfig("economy")) ?? {}) as Record<string, number>, settings: await getSettings() };
  });

export const adminSaveSettings = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        economy: z.record(z.number()),
        settings: z.object({
          community_chat: z.string().min(2).max(80),
          community_url: z.string().url(),
          news_chat: z.string().min(2).max(80),
          pay_address: z.string().min(40).max(70),
          ad_zone: z.string().min(1).max(20),
          app_url: z.string().url().optional(),
        }),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await requireRole(context.tg.username, "owner");
    const { setConfig, getConfig } = await import("./db.server");
    const prev = ((await getConfig("economy")) ?? {}) as Record<string, unknown>;
    await setConfig("economy", { ...prev, ...data.economy });
    await setConfig("settings", data.settings);
    return { ok: true };
  });

export const adminConnectBot = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .handler(async ({ context }) => {
    await requireRole(context.tg.username, "owner");
    const { tgApi, webhookSecret, refreshBot } = await import("./telegram.server");
    const { getSettings, setConfig } = await import("./db.server");
    const o = await origin();
    await tgApi("setWebhook", {
      url: `${o}/api/public/telegram/webhook`,
      secret_token: webhookSecret(),
      allowed_updates: ["message", "callback_query", "my_chat_member"],
    });
    await tgApi("setMyCommands", {
      commands: [
        { command: "start", description: "Start mining TALON" },
        { command: "balance", description: "Show my balance" },
      ],
    });
    await tgApi("setChatMenuButton", { menu_button: { type: "web_app", text: "Mine", web_app: { url: `${o}/` } } });
    const s = await getSettings();
    await setConfig("settings", { ...s, app_url: o });
    const bot = await refreshBot();
    return { ok: true, url: o, bot: bot.username };
  });

export const adminFindPlayer = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .inputValidator((d: unknown) => z.object({ q: z.string().min(2).max(40) }).parse(d))
  .handler(async ({ context, data }) => {
    await requireRole(context.tg.username, "owner");
    const { db } = await import("./db.server");
    const q = data.q.replace(/^@/, "");
    const isId = /^\d+$/.test(q);
    const { data: rows } = isId
      ? await db().from("tln_players").select("*").eq("tg_id", Number(q)).limit(5)
      : await db().from("tln_players").select("*").ilike("username", `%${q}%`).limit(10);
    return rows ?? [];
  });

export const adminUpdatePlayer = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .inputValidator((d: unknown) =>
    z.object({ tgId: z.number().int(), banned: z.boolean().optional(), credit: z.number().min(-1000).max(1000).optional() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    await requireRole(context.tg.username, "owner");
    const { db, rpc } = await import("./db.server");
    if (data.banned !== undefined) await db().from("tln_players").update({ banned: data.banned }).eq("tg_id", data.tgId);
    if (data.credit) await rpc("tln_credit", { _tg: data.tgId, _amt: data.credit, _reason: "admin", _ref: context.tg.username ?? null });
    return { ok: true };
  });
