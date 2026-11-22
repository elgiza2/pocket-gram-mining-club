/** Shared delivery policy for scheduled and manual channel posts. */
export const CHANNEL_APP_URL = "https://t.me/Talonminibot?startapp";

export function channelCaption(headline: string, body: string) {
  const plain = `${headline}\n\n${body}`
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\uFE0F\uFE0E\u200D\u20E3]/gu, "")
    .trim()
    .slice(0, 1000);
  const escaped = plain.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<b>${escaped}</b>`;
}

export function channelKeyboard() {
  return { inline_keyboard: [[{ text: "Open TALON", url: CHANNEL_APP_URL, style: "success" }]] };
}