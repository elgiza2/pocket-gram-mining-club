import { db, getConfig, getSettings, num, setConfig } from "./db.server";
import { econFromConfig } from "./game/catalog";
import { flashPrice, flashServerId } from "./game/economy";
import { fmtTalon } from "./game/format";
import { verifyPending } from "./payments.server";
import { publishChannelPost } from "./posts.server";
import { botConnected, escapeHtml, getBot, keyboard, TG_ICON, TgError, tgApi, type Btn } from "./telegram.server";

/** UTC hours for user notifications and channel posts. */
export const NOTIFY_SLOTS = [
  { hour: 6, tpl: "morning" },
  { hour: 10, tpl: "turbo" },
  { hour: 14, tpl: "quests" },
  { hour: 17, tpl: "gift" },
  { hour: 20, tpl: "flash" },
] as const;
export const POST_HOURS = [8, 13, 18] as const;

export function resolveAppUrl(settingsUrl: string | undefined, origin: string) {
  return (settingsUrl || origin).replace(/\/$/, "");
}

/** Pure: which slot keys are due at `now` (fire within 3h after their hour, never backfill older). */
export function dueSlots(now: Date) {
  const day = now.toISOString().slice(0, 10);
  const h = now.getUTCHours();
  const due: { key: string; kind: "broadcast" | "channel_post"; tpl: string }[] = [];
  for (const s of NOTIFY_SLOTS) if (h >= s.hour && h - s.hour < 3) due.push({ key: `${day}:n:${s.tpl}`, kind: "broadcast", tpl: s.tpl });
  for (const ph of POST_HOURS) if (h >= ph && h - ph < 3) due.push({ key: `${day}:p:${ph}`, kind: "channel_post", tpl: "post" });
  return due;
}

async function createGift(title: string, amount: number, hours = 24) {
  const { data, error } = await db()
    .from("tln_gifts")
    .insert({ title, amount, expires_at: new Date(Date.now() + hours * 3600_000).toISOString() })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

export async function enqueueBroadcast(slotKey: string, payload: Record<string, unknown>) {
  const { data } = await db()
    .from("tln_jobs")
    .upsert({ slot_key: slotKey, kind: "broadcast", payload }, { onConflict: "slot_key", ignoreDuplicates: true })
    .select("id");
  return data?.[0]?.id as string | undefined;
}

export async function giftBroadcast(slotKey: string, title: string, amount: number, hours = 24) {
  const giftId = await createGift(title, amount, hours);
  return enqueueBroadcast(slotKey, { tpl: "gift", gift_id: giftId, amount });
}

async function schedule(now: Date) {
  const econ = (await getConfig<Record<string, unknown>>("economy")) ?? {};
  for (const s of dueSlots(now)) {
    if (s.kind === "channel_post") {
      await db()
        .from("tln_jobs")
        .upsert({ slot_key: s.key, kind: "channel_post", payload: {} }, { onConflict: "slot_key", ignoreDuplicates: true });
      continue;
    }
    if (s.tpl === "gift") {
      const { data: exists } = await db().from("tln_jobs").select("id").eq("slot_key", s.key).maybeSingle();
      if (!exists) await giftBroadcast(s.key, "Daily gift", num(econ["daily_gift"]) || 0.0008);
      continue;
    }
    await enqueueBroadcast(s.key, { tpl: s.tpl });
  }
}

interface Recipient {
  tg_id: number;
  first_name: string | null;
}

function pick<T>(arr: readonly T[], seed: number) {
  return arr[seed % arr.length]!;
}

export async function composeBroadcast(payload: Record<string, unknown>, appUrl: string) {
  const day = Math.floor(Date.now() / 86_400_000);
  const open = (text: string, style: Btn["style"] = "success", icon: string = TG_ICON.mine): Btn => ({
    text,
    icon_custom_emoji_id: icon,
    web_app: { url: `${appUrl}/` },
    style,
  });
  const tpl = String(payload["tpl"]);
  let flashName = "";
  let flashGram = 0;
  if (tpl === "flash") {
    const econ = econFromConfig(await getConfig("economy"));
    const { data: s } = await db().from("tln_servers").select("name, price_gram").eq("id", flashServerId(Date.now())).single();
    flashName = s?.name ?? "Today's server";
    flashGram = flashPrice(num(s?.price_gram), econ.flashDiscount);
  }
  return (r: Recipient) => {
    const name = escapeHtml(r.first_name || "miner");
    switch (tpl) {
      case "morning":
        return {
          text: pick(
            [
              `☀️ <b>Good morning, ${name}!</b>\n\nYour servers mined all night and <b>storage is full</b>.\nClaim now so mining keeps going.`,
              `⛏ <b>${name}, your TALON is ready</b>\n\nStorage hit the limit while you slept.\n<b>Claim it before it stops filling.</b>`,
            ],
            day,
          ),
          buttons: [[open("Claim TALON")]],
        };
      case "turbo":
        return {
          text: pick(
            [
              `⚡ <b>Turbo hour is live</b>\n\nEvery ad = <b>+10% mining speed</b> for 30 min.\nStack up to <b>+200%</b> — go full throttle, ${name}.`,
              `🚀 <b>${name}, double your speed today</b>\n\nWatch ads to stack Turbo. 20 stacks = <b>3× mining</b>.`,
            ],
            day,
          ),
          buttons: [[open("Start Turbo", "primary", TG_ICON.boost)]],
        };
      case "quests":
        return {
          text: pick(
            [
              `🎯 <b>Daily quests are waiting</b>\n\n9 ad milestones today, up to the <b>1,000-ad Legend</b> reward.\nResets at midnight UTC.`,
              `🏆 <b>${name}, climb today's ladder</b>\n\n10 → 25 → 50 → 100 → 1,000 ads.\nEvery step pays TALON.`,
            ],
            day,
          ),
          buttons: [[open("Open quests", "primary", TG_ICON.quest)]],
        };
      case "flash":
        return {
          text: `🔥 <b>Flash deal — 35% off</b>\n\n<b>${escapeHtml(flashName)}</b> for only <b>${flashGram} GRAM</b>.\nEnds at midnight UTC. One per miner.`,
          buttons: [[open("Grab the deal", "danger", TG_ICON.cart)]],
        };
      case "gift":
        return {
          text: `🎁 <b>A gift for you, ${name}</b>\n\n<b>+${fmtTalon(num(payload["amount"]), 4)} TALON</b> is waiting.\nTap below — it lands in your balance instantly.`,
          buttons: [
            [
              {
                text: "Claim gift",
                icon_custom_emoji_id: TG_ICON.coin,
                callback_data: `gift:${payload["gift_id"]}`,
                style: "success",
              } as Btn,
            ],
            [open("Open TALON", "primary")],
          ],
        };
      default: {
        const buttons: Btn[][] = [];
        if (payload["button_text"] && payload["button_url"])
          buttons.push([
            {
              text: String(payload["button_text"]),
              icon_custom_emoji_id: TG_ICON.share,
              url: String(payload["button_url"]),
              style: "primary",
            },
          ]);
        buttons.push([open("Open TALON")]);
        return { text: String(payload["text"] ?? "").replace(/\{name\}/g, name), buttons };
      }
    }
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function runBroadcast(job: Record<string, unknown>, appUrl: string, deadline: number) {
  const compose = await composeBroadcast(job["payload"] as Record<string, unknown>, appUrl);
  let cursor = num(job["cursor"]);
  let sent = num(job["sent"]);
  let failed = num(job["failed"]);
  while (Date.now() < deadline - 3000) {
    const { data: batch } = await db()
      .from("tln_players")
      .select("tg_id, first_name")
      .gt("tg_id", cursor)
      .eq("bot_blocked", false)
      .eq("banned", false)
      .order("tg_id")
      .limit(100);
    if (!batch?.length) {
      await db().from("tln_jobs").update({ status: "done", finished_at: new Date().toISOString() }).eq("id", job["id"]);
      return;
    }
    const last = num(batch[batch.length - 1]!.tg_id);
    // optimistic claim of this batch so two ticks never send twice
    const { data: claimed } = await db()
      .from("tln_jobs")
      .update({ cursor: last, status: "running" })
      .eq("id", job["id"])
      .eq("cursor", cursor)
      .select("id");
    if (!claimed?.length) return;
    cursor = last;
    for (let i = 0; i < batch.length; i += 25) {
      const chunk = batch.slice(i, i + 25) as Recipient[];
      const results = await Promise.allSettled(
        chunk.map((r) => {
          const m = compose(r);
          return tgApi("sendMessage", {
            chat_id: r.tg_id,
            text: m.text,
            parse_mode: "HTML",
            reply_markup: keyboard(m.buttons),
          });
        }),
      );
      const blocked: number[] = [];
      results.forEach((res, idx) => {
        if (res.status === "fulfilled") sent++;
        else {
          failed++;
          const e = res.reason as TgError;
          if (e?.code === 403 || /blocked|deactivated|chat not found/i.test(String(e?.message))) blocked.push(chunk[idx]!.tg_id);
        }
      });
      if (blocked.length) await db().from("tln_players").update({ bot_blocked: true }).in("tg_id", blocked);
      await sleep(1100);
    }
    await db().from("tln_jobs").update({ sent, failed }).eq("id", job["id"]);
  }
}

export async function runTick(opts: { origin: string; budgetMs: number; allowPosts: boolean }) {
  const started = Date.now();
  const deadline = started + opts.budgetMs;
  const summary: Record<string, string | number> = {};
  const settings = await getSettings();
  if (!settings.app_url && opts.origin.startsWith("https://")) {
    await setConfig("settings", { ...settings, app_url: opts.origin });
  }
  const appUrl = resolveAppUrl(settings.app_url, opts.origin);

  // Payments: on-chain verification at most every 40s
  const lastVerify = await getConfig<{ at: number }>("tick_verify");
  if (!lastVerify || Date.now() - lastVerify.at > 40_000) {
    await setConfig("tick_verify", { at: Date.now() });
    try {
      summary["payments"] = (await verifyPending()).length;
    } catch (e) {
      summary["payments_error"] = String(e);
    }
    await db()
      .from("tln_payments")
      .update({ status: "expired" })
      .eq("status", "pending")
      .lt("created_at", new Date(Date.now() - 72 * 3600_000).toISOString());
  }

  // Settle yesterday's referral race independently of bot availability.
  const contestDay = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const lastContest = await getConfig<{ day: string }>("contest_last_settled");
  if (lastContest?.day !== contestDay) {
    try {
      const { data: awarded, error } = await db().rpc("tln_settle_referral_contest", { _day: contestDay });
      if (error) throw new Error(error.message);
      await setConfig("contest_last_settled", { day: contestDay });
      summary["contest_awards"] = awarded;
    } catch (e) {
      summary["contest_error"] = String(e);
    }
  }

  if (!botConnected()) return { ...summary, bot: "not_connected" } as Record<string, string | number>;

  await schedule(new Date());

  const { data: unnotified } = await db()
    .from("tln_contest_rewards")
    .select("id, tg_id, rank, invites, reward")
    .is("notified_at", null)
    .order("created_at")
    .limit(20);
  for (const prize of unnotified ?? []) {
    try {
      await tgApi("sendMessage", {
        chat_id: prize.tg_id,
        text: `🏆 <b>Daily referral race · #${prize.rank}</b>\n\nYou brought <b>${prize.invites} new ${prize.invites === 1 ? "miner" : "miners"}</b> and won <b>+${fmtTalon(Number(prize.reward), 3)} TALON</b>.\nYour prize is already in your balance.`,
        parse_mode: "HTML",
        reply_markup: keyboard([
          [{ text: "View leaderboard", icon_custom_emoji_id: TG_ICON.coin, web_app: { url: `${appUrl}/friends` }, style: "success" }],
        ]),
      });
      await db().from("tln_contest_rewards").update({ notified_at: new Date().toISOString() }).eq("id", prize.id);
    } catch {
      // Leave notified_at empty so the next scheduler tick retries.
    }
  }

  if (opts.allowPosts) {
    const { data: post } = await db()
      .from("tln_jobs")
      .select("*")
      .eq("kind", "channel_post")
      .eq("status", "pending")
      .order("created_at")
      .limit(1)
      .maybeSingle();
    if (post) {
      const { data: claimed } = await db()
        .from("tln_jobs")
        .update({ status: "running" })
        .eq("id", post.id)
        .eq("status", "pending")
        .select("id");
      if (claimed?.length) {
        try {
          const bot = await getBot();
          const r = await publishChannelPost({ slot: post.slot_key, appUrl, chat: settings.news_chat, botUsername: bot.username });
          await db()
            .from("tln_jobs")
            .update({ status: "done", payload: r, finished_at: new Date().toISOString() })
            .eq("id", post.id);
          summary["post"] = r.headline;
        } catch (e) {
          await db().from("tln_jobs").update({ status: "failed", error: String(e).slice(0, 500) }).eq("id", post.id);
          summary["post_error"] = String(e);
        }
      }
    }
  }

  const { data: jobs } = await db()
    .from("tln_jobs")
    .select("*")
    .eq("kind", "broadcast")
    .in("status", ["pending", "running"])
    .order("created_at")
    .limit(3);
  for (const job of jobs ?? []) {
    if (Date.now() > deadline - 3000) break;
    await runBroadcast(job, appUrl, deadline);
  }
  summary["ms"] = Date.now() - started;
  return summary;
}
