/** Telegram Mini App initData verification (Ed25519, third-party validation). */
export const TELEGRAM_PUBLIC_KEY_HEX = "e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d";

export interface TgUser {
  id: number;
  first_name?: string | undefined;
  last_name?: string | undefined;
  username?: string | undefined;
  photo_url?: string | undefined;
  language_code?: string | undefined;
}

export interface VerifiedInit {
  user: TgUser;
  startParam: string | null;
  authDate: number;
}

function hexToBytes(hex: string) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function b64urlToBytes(s: string) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function dataCheckString(initData: string, botId: number) {
  const params = new URLSearchParams(initData);
  const pairs: [string, string][] = [];
  params.forEach((v, k) => {
    if (k !== "hash" && k !== "signature") pairs.push([k, v]);
  });
  pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return `${botId}:WebAppData\n${pairs.map(([k, v]) => `${k}=${v}`).join("\n")}`;
}

export async function verifyInitData(
  initData: string,
  botId: number,
  opts: { publicKeyHex?: string; maxAgeSec?: number; now?: number } = {},
): Promise<VerifiedInit> {
  const params = new URLSearchParams(initData);
  const signature = params.get("signature");
  if (!signature) throw new Error("Missing Telegram signature");
  const key = await crypto.subtle.importKey(
    "raw",
    hexToBytes(opts.publicKeyHex ?? TELEGRAM_PUBLIC_KEY_HEX),
    { name: "Ed25519" },
    false,
    ["verify"],
  );
  const ok = await crypto.subtle.verify(
    { name: "Ed25519" },
    key,
    b64urlToBytes(signature),
    new TextEncoder().encode(dataCheckString(initData, botId)),
  );
  if (!ok) throw new Error("Invalid Telegram signature");
  const authDate = Number(params.get("auth_date") ?? 0);
  const now = opts.now ?? Math.floor(Date.now() / 1000);
  if (!authDate || now - authDate > (opts.maxAgeSec ?? 7 * 86400)) throw new Error("Telegram session expired — reopen the app");
  const rawUser = params.get("user");
  if (!rawUser) throw new Error("Missing Telegram user");
  const user = JSON.parse(rawUser) as TgUser;
  if (!user?.id) throw new Error("Missing Telegram user");
  return { user, startParam: params.get("start_param"), authDate };
}

export function parseRef(startParam: string | null | undefined) {
  if (!startParam) return null;
  const m = /^(?:r|ref_?)(\d{3,15})$/.exec(startParam.trim());
  return m ? Number(m[1]) : null;
}
