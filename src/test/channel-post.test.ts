import { describe, expect, it } from "vitest";
import { channelKeyboard } from "@/lib/channel-post";

describe("channel delivery destination", () => {
  it("opens the exact Mini App link requested for every channel post", () => {
    expect(channelKeyboard().inline_keyboard[0]?.[0]?.url).toBe("https://t.me/Talonminibot?startapp");
  });
});