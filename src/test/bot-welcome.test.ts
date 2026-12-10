import { describe, expect, it } from "vitest";
import { welcomeCaption } from "@/lib/bot.server";

describe("Telegram /start welcome caption", () => {
  it("contains no emoji and keeps the welcome text bold", () => {
    const { caption, entities } = welcomeCaption("Miner");

    expect(caption).toBe(
      "Welcome to TALON, Miner\n\nMine TALON every second\nFree Starter Node included\nBoost up to 3× with Turbo\nEarn 15% from every friend\nWithdraw to your TON wallet\n\nYour server is already mining. Tap Start mining.",
    );
    expect(caption).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(entities.every((entity) => entity.type === "bold")).toBe(true);
    expect(entities.some((entity) => entity.offset === 0 && entity.length === "Welcome to TALON, Miner".length)).toBe(true);
  });
});
