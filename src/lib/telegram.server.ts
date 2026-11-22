import { createHash } from "crypto";
import { getConfig, setConfig } from "./db.server";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/telegram";

export class TgError extends Error {
  constructor(
    public code: number,
    message: string,
  ) {
    super(message);
  }
}

export type BtnStyle = "primary" | "success" | "danger";
export const TG_ICON = {
  mine: "5197371802136892976",
  coin: "5377505475015235101",
  boost: "5195033767969839232",
  quest: "5310278924616356636",
  earn: "5287231198098117669",
  community: "5303138782004924588",
  share: "5429651785352501917",
  admin: "5197288647275071607",
  cart: "5312361253610475399",
} as const;
export type Btn = { text: string; style: BtnStyle; icon_custom_emoji_id?: string } & (
  | { web_app: { url: string } }
  | { url: string }
  | { callback_data: string }
);

export const keyboard = (rows: Btn[][]) => ({ inline_keyboard: rows });

export function botConnected() {
  return !!process.env["TELEGRAM_BOT_TOKEN"] || (!!process.env["TELEGRAM_API_KEY"] && !!process.env["LOVABLE_API_KEY"]);
}

function stripButtonExtras(body: Record<string, unknown>) {
  const rm = body["reply_markup"] as { inline_keyboard?: Btn[][] } | undefined;
  if (!rm?.inline_keyboard) return body;
  return {
    ...body,
    reply_markup: {
      inline_keyboard: rm.inline_keyboard.map((row) =>
        row.map((b) => {
          const { style: _s, icon_custom_emoji_id: _i, ...rest } = b;
          return rest;
        }),
      ),
    },
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function tgApi<T = any>(method: string, body: Record<string, unknown> = {}, retried = false): Promise<T> {
  const token = process.env["TELEGRAM_BOT_TOKEN"];
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const tgKey = process.env["TELEGRAM_API_KEY"];
  if (!token && (!lovableKey || !tgKey)) throw new TgError(0, "The Telegram bot is not connected yet");
  const url = token ? `https://api.telegram.org/bot${token}/${method}` : `${GATEWAY_URL}/${method}`;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (!token) {
    headers["Authorization"] = `Bearer ${lovableKey}`;
    headers["X-Connection-Api-Key"] = tgKey!;
  }
  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json: { ok?: boolean; result?: T; description?: string; error_code?: number } | null = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  if (!res.ok || !json?.ok) {
    const desc = json?.description ?? text.slice(0, 300);
    if (!retried && res.status === 400 && /button|style|keyboard|custom.emoji/i.test(desc) && body["reply_markup"]) {
      return tgApi<T>(method, stripButtonExtras(body), true);
    }
    throw new TgError(json?.error_code ?? res.status, `Telegram ${method} failed [${res.status}]: ${desc}`);
  }
  return json.result as T;
}

let botCache: { id: number; username: string } | null = null;

export async function getBot() {
  if (botCache) return botCache;
  const cached = await getConfig<{ id: number; username: string }>("bot");
  if (cached?.id) {
    botCache = cached;
    return cached;
  }
  const me = await tgApi<{ id: number; username: string }>("getMe");
  botCache = { id: me.id, username: me.username };
  await setConfig("bot", botCache);
  return botCache;
}

export async function refreshBot() {
  botCache = null;
  const me = await tgApi<{ id: number; username: string }>("getMe");
  botCache = { id: me.id, username: me.username };
  await setConfig("bot", botCache);
  return botCache;
}

export function webhookSecret() {
  const key = process.env["TELEGRAM_BOT_TOKEN"] ?? process.env["TELEGRAM_API_KEY"] ?? "";
  return createHash("sha256").update(`telegram-webhook:${key}`).digest("base64url");
}

export function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export async function isChatMember(chat: string, userId: number) {
  const m = await tgApi<{ status: string; is_member?: boolean }>("getChatMember", { chat_id: chat, user_id: userId });
  return ["creator", "administrator", "member"].includes(m.status) || (m.status === "restricted" && !!m.is_member);
}
