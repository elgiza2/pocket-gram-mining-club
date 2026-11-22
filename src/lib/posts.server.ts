import { db } from "./db.server";
import { escapeHtml, keyboard, TG_ICON, tgApi } from "./telegram.server";

const AI = "https://ai.gateway.lovable.dev/v1";

const THEMES = [
  "Spotlight one server family (Ember Box, Volt Cell, Stack Rack, Prism Core, Turbo Fan, Deep Rig, Comet, Orbit, Crown Vault) and why bigger machines mine faster",
  "Referral power: friends earn you 15% of their mining forever plus a bonus per verified friend; 50 friends unlock the free Friend Node",
  "Turbo with ads: every rewarded ad adds +10% speed for 30 minutes, stacking to +200%",
  "Daily quests ladder up to the 1,000-ad Legend reward",
  "Meet the crew characters (Pip, Volt, Mira, Rex, Zenith) and their mining bonuses",
  "Flash deal of the day: one server at 35% off until midnight UTC",
  "Storage upgrades: keep mining up to 24 hours without claiming",
  "Daily check-in streaks that grow for 7 days",
  "Withdrawing TALON: reach 1 TALON and withdraw straight to your TON wallet",
  "Turbo Pass doubles all mining for 24 hours",
];

const STYLE =
  "Warm grainy pastel gradient background (lemon, peach, sage or rose), one glossy 3D toy-like object as hero, soft studio light, subtle film grain, clean, premium, minimal, lots of breathing room, no text, no letters, no logos, no watermark";

async function aiJson(prompt: string) {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) throw new Error("LOVABLE_API_KEY missing");
  const res = await fetch(`${AI}/responses`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "openai/gpt-6.1-sol",
      reasoning: { effort: "low" },
      input: [
        {
          role: "system",
          content:
            "You write short, punchy Telegram channel posts for TALON, a mining game Mini App. Users mine TALON tokens with servers, boost with ads, invite friends, and pay upgrades in GRAM. English only. Hype but honest: never promise profits or guaranteed returns.",
        },
        { role: "user", content: prompt },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "channel_post",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["headline", "body", "image_subject"],
            properties: {
              headline: { type: "string", description: "Max 60 chars, may start with one emoji" },
              body: { type: "string", description: "2-4 short lines, max 420 chars, plain text, may use emojis" },
              image_subject: { type: "string", description: "One glossy 3D object to illustrate the post" },
            },
          },
        },
      },
    }),
  });
  if (!res.ok) throw new Error(`AI text failed [${res.status}]: ${(await res.text()).slice(0, 300)}`);
  const json = await res.json();
  const text: string | undefined =
    json.output_text ??
    json.output
      ?.find((o: { type: string }) => o.type === "message")
      ?.content?.find((c: { type: string }) => c.type === "output_text")?.text;
  if (!text) throw new Error("AI returned no text");
  return JSON.parse(text) as { headline: string; body: string; image_subject: string };
}

async function aiImage(subject: string) {
  const key = process.env["LOVABLE_API_KEY"]!;
  const res = await fetch(`${AI}/images/generations`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "openai/gpt-image-2.5-sunburst",
      prompt: `${subject}. ${STYLE}`,
      size: "1536x1024",
      quality: "medium",
    }),
  });
  if (!res.ok) throw new Error(`AI image failed [${res.status}]: ${(await res.text()).slice(0, 300)}`);
  const json = await res.json();
  const b64: string | undefined = json.data?.[0]?.b64_json;
  if (!b64) throw new Error("AI returned no image");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

export async function publishChannelPost(opts: { slot: string; appUrl: string; chat: string; botUsername: string }) {
  const theme = THEMES[Math.floor(Math.random() * THEMES.length)]!;
  let headline = "⛏ TALON never stops mining";
  let body = "Your servers mine every second. Claim, boost with Turbo and invite friends to mine even faster.";
  let photo = `${opts.appUrl}/game/welcome.jpg`;
  try {
    const post = await aiJson(`Write today's post about: ${theme}.`);
    headline = post.headline;
    body = post.body;
    try {
      const bytes = await aiImage(post.image_subject);
      const path = `posts/${opts.slot.replace(/[^a-z0-9-]/gi, "-")}.png`;
      const { error } = await db().storage.from("tln-media").upload(path, bytes, { contentType: "image/png", upsert: true });
      if (!error) photo = `${opts.appUrl}/api/public/media/${path}`;
      else console.error("upload failed", error.message);
    } catch (e) {
      console.error("post image failed", e);
    }
  } catch (e) {
    console.error("post text failed", e);
  }
  const caption = `<b>${escapeHtml(headline)}</b>\n\n${escapeHtml(body)}`;
  const msg = await tgApi<{ message_id: number }>("sendPhoto", {
    chat_id: opts.chat,
    photo,
    caption: caption.slice(0, 1020),
    parse_mode: "HTML",
    reply_markup: keyboard([
      [{ text: "Open TALON", icon_custom_emoji_id: TG_ICON.mine, url: `https://t.me/${opts.botUsername}?startapp=news`, style: "success" }],
    ]),
  });
  return { messageId: msg.message_id, headline, photo };
}
