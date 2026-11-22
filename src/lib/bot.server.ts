import { db, getSettings, rpc } from "./db.server";
import { fmtTalon } from "./game/format";
import { adminRole, ensurePlayer } from "./game.server";
import { escapeHtml, getBot, keyboard, TG_ICON, tgApi, type Btn } from "./telegram.server";

interface TgMessage {
  message_id: number;
  chat: { id: number; type: string };
  from?: { id: number; first_name?: string; last_name?: string; username?: string; language_code?: string };
  text?: string;
}
interface TgUpdate {
  update_id: number;
  message?: TgMessage;
  callback_query?: { id: string; from: { id: number; first_name?: string; username?: string }; data?: string; message?: TgMessage };
  my_chat_member?: { chat: { id: number; type: string }; new_chat_member: { status: string } };
}

type CaptionEntity = {
  type: "bold" | "custom_emoji";
  offset: number;
  length: number;
  custom_emoji_id?: string;
};

const FINANCE_EMOJI = {
  welcome: ["⭐", "5267500801240092311"],
  mine: ["⛏", "5197371802136892976"],
  coin: ["🪙", "5377505475015235101"],
  boost: ["🚀", "5195033767969839232"],
  earn: ["💰", "5287231198098117669"],
  wallet: ["💳", "5445353829304387411"],
} as const;

/** Builds Telegram's UTF-16 entity offsets for the FinanceEmoji custom icons. */
export function welcomeCaption(firstName: string) {
  const heading = `${FINANCE_EMOJI.welcome[0]} Welcome to TALON, ${firstName.trim() || "miner"}`;
  let caption = heading;
  const entities: CaptionEntity[] = [
    { type: "custom_emoji", offset: 0, length: FINANCE_EMOJI.welcome[0].length, custom_emoji_id: FINANCE_EMOJI.welcome[1] },
    { type: "bold", offset: 0, length: heading.length },
  ];
  const lines = [
    [...FINANCE_EMOJI.mine, "Mine TALON every second"],
    [...FINANCE_EMOJI.coin, "Free Starter Node included"],
    [...FINANCE_EMOJI.boost, "Boost up to 3× with Turbo"],
    [...FINANCE_EMOJI.earn, "Earn 15% from every friend"],
    [...FINANCE_EMOJI.wallet, "Withdraw to your TON wallet"],
  ] as const;
  for (const [emoji, id, text] of lines) {
    caption += `\n${caption === heading ? "\n" : ""}${emoji} ${text}`;
    const offset = caption.length - emoji.length - text.length - 1;
    entities.push(
      { type: "custom_emoji", offset, length: emoji.length, custom_emoji_id: id },
      { type: "bold", offset, length: emoji.length + text.length + 1 },
    );
  }
  caption += "\n\nYour server is already mining. Tap Start mining.";
  const actionOffset = caption.lastIndexOf("Start mining");
  entities.push({ type: "bold", offset: actionOffset, length: "Start mining".length });
  return { caption, entities };
}

export async function welcome(chatId: number, firstName: string, appUrl: string) {
  const bot = await getBot();
  const invite = `https://t.me/${bot.username}?startapp=r${chatId}`;
  const settings = await getSettings();
  const buttons: Btn[][] = [
    [{ text: "Start mining", icon_custom_emoji_id: TG_ICON.mine, web_app: { url: `${appUrl}/` }, style: "success" }],
    [
      { text: "Daily quests", icon_custom_emoji_id: TG_ICON.quest, web_app: { url: `${appUrl}/tasks` }, style: "primary" },
      { text: "Invite & earn", icon_custom_emoji_id: TG_ICON.earn, web_app: { url: `${appUrl}/friends` }, style: "success" },
    ],
    [
      { text: "Community", icon_custom_emoji_id: TG_ICON.community, url: settings.community_url, style: "primary" },
      {
        text: "Share link",
        icon_custom_emoji_id: TG_ICON.share,
        url: `https://t.me/share/url?url=${encodeURIComponent(invite)}&text=${encodeURIComponent("⛏ Mine TALON with me — free server inside!")}`,
        style: "primary",
      },
    ],
  ];
  const { caption, entities } = welcomeCaption(firstName);
  try {
    await tgApi("sendPhoto", {
      chat_id: chatId,
      photo: `${appUrl}/game/welcome.jpg`,
      caption,
      caption_entities: entities,
      reply_markup: keyboard(buttons),
    });
  } catch {
    try {
      await tgApi("sendPhoto", { chat_id: chatId, photo: `${appUrl}/game/welcome.jpg`, caption, reply_markup: keyboard(buttons) });
    } catch {
      await tgApi("sendMessage", { chat_id: chatId, text: caption, reply_markup: keyboard(buttons) });
    }
  }
}

export async function handleUpdate(update: TgUpdate, appUrl: string) {
  if (update.my_chat_member && update.my_chat_member.chat.type === "private") {
    const blocked = ["kicked", "left"].includes(update.my_chat_member.new_chat_member.status);
    await db().from("tln_players").update({ bot_blocked: blocked }).eq("tg_id", update.my_chat_member.chat.id);
    return;
  }

  const cq = update.callback_query;
  if (cq?.data?.startsWith("gift:")) {
    const giftId = cq.data.slice(5);
    const res = await rpc<{ ok: boolean; amount?: number; error?: string }>("tln_claim_gift", { _gift: giftId, _tg: cq.from.id });
    const text = res.ok
      ? `🎉 +${fmtTalon(Number(res.amount), 4)} TALON added to your balance!`
      : res.error === "already"
        ? "You already claimed this gift."
        : res.error === "expired"
          ? "This gift has expired."
          : res.error === "no_player"
            ? "Open TALON first, then tap again."
            : "Couldn't claim this gift.";
    await tgApi("answerCallbackQuery", { callback_query_id: cq.id, text, show_alert: true });
    if (res.ok && cq.message) {
      await tgApi("editMessageReplyMarkup", {
        chat_id: cq.message.chat.id,
        message_id: cq.message.message_id,
        reply_markup: keyboard([
          [{ text: "Gift claimed — open TALON", icon_custom_emoji_id: TG_ICON.coin, web_app: { url: `${appUrl}/` }, style: "success" }],
        ]),
      }).catch(() => undefined);
    }
    return;
  }
  if (cq) {
    await tgApi("answerCallbackQuery", { callback_query_id: cq.id }).catch(() => undefined);
    return;
  }

  const msg = update.message;
  if (!msg?.text || !msg.from || msg.chat.type !== "private") return;
  const text = msg.text.trim();
  const from = msg.from;

  if (text.startsWith("/start")) {
    const payload = text.split(/\s+/)[1] ?? null;
    const reg = await ensurePlayer(
      { id: from.id, first_name: from.first_name, last_name: from.last_name, username: from.username, language_code: from.language_code },
      payload,
    );
    await welcome(msg.chat.id, from.first_name ?? "", appUrl);
    if (reg.is_new && reg.referrer_id) {
      await tgApi("sendMessage", {
        chat_id: reg.referrer_id,
        text: `🎉 <b>${escapeHtml(from.first_name ?? "A friend")} joined with your link!</b>\n\nOnce they watch 10 ads they're verified and you get your bonus — plus 15% of their mining forever.`,
        parse_mode: "HTML",
      }).catch(() => undefined);
    }
    return;
  }

  if (text === "/101") {
    const role = await adminRole(from.username);
    if (!role) return;
    await tgApi("sendMessage", {
      chat_id: msg.chat.id,
      text: `🛠 <b>TALON control room</b>\n\nRole: <b>${role === "owner" ? "Owner" : "Tasks manager"}</b>`,
      parse_mode: "HTML",
      reply_markup: keyboard([
        [{ text: "Open admin panel", icon_custom_emoji_id: TG_ICON.admin, web_app: { url: `${appUrl}/101` }, style: "primary" }],
      ]),
    });
    return;
  }

  if (text === "/balance") {
    const { data: p } = await db().from("tln_players").select("balance").eq("tg_id", from.id).maybeSingle();
    await tgApi("sendMessage", {
      chat_id: msg.chat.id,
      text: `💰 <b>Balance:</b> ${fmtTalon(Number(p?.balance ?? 0), 6)} TALON`,
      parse_mode: "HTML",
      reply_markup: keyboard([
        [{ text: "Open TALON", icon_custom_emoji_id: TG_ICON.mine, web_app: { url: `${appUrl}/` }, style: "success" }],
      ]),
    });
    return;
  }

  await welcome(msg.chat.id, from.first_name ?? "", appUrl);
}
