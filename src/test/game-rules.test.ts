import { describe, expect, it } from "vitest";
import { DEFAULT_ECON, STORAGE_TIERS } from "@/lib/game/catalog";
import { flashPrice, multiplier, pendingAmount, withdrawChecks } from "@/lib/game/economy";
import { commentPayload } from "@/lib/game/ton-payload";
import { dueSlots } from "@/lib/jobs.server";
import { dataCheckString, parseRef, verifyInitData } from "@/lib/game/initdata";
import { isTonAddress } from "@/lib/game/wallet";

const H = 3_600_000;

describe("withdraw rules", () => {
  const base = { amount: 1, balance: 2, communityJoined: true, invites: 1, adsTotal: 0, feePaid: true, econ: DEFAULT_ECON };
  const ok = (c: ReturnType<typeof withdrawChecks>) => c.every((x) => x.ok);

  it("minimum withdrawal is 1 TALON", () => {
    expect(DEFAULT_ECON.withdrawMin).toBe(1);
    expect(ok(withdrawChecks({ ...base, amount: 0.99 }))).toBe(false);
    expect(ok(withdrawChecks(base))).toBe(true);
  });
  it("fee is 0.05 GRAM and must be paid", () => {
    expect(DEFAULT_ECON.withdrawFeeGram).toBe(0.05);
    expect(ok(withdrawChecks({ ...base, feePaid: false }))).toBe(false);
  });
  it("must join the community", () => {
    expect(ok(withdrawChecks({ ...base, communityJoined: false }))).toBe(false);
  });
  it("needs 1 referral or 25 ads", () => {
    expect(ok(withdrawChecks({ ...base, invites: 0, adsTotal: 24 }))).toBe(false);
    expect(ok(withdrawChecks({ ...base, invites: 0, adsTotal: 25 }))).toBe(true);
  });
});

describe("daily referral contest", () => {
  it("pays 1 TALON to first place", () => {
    expect(DEFAULT_ECON.contestPrizes[0]).toBe(1);
  });
  it("rewards exactly the top 10 with descending positive prizes", () => {
    const prizes = DEFAULT_ECON.contestPrizes;
    expect(prizes).toHaveLength(10);
    expect(prizes.every((prize) => prize > 0)).toBe(true);
    expect(prizes.every((prize, i) => i === 0 || prize < prizes[i - 1]!)).toBe(true);
  });
});

describe("mining", () => {
  it("stops accruing once storage is full", () => {
    const now = 10 * H;
    const owned = [{ ratePerHour: 1, acquiredAt: 0, expiresAt: null }];
    expect(pendingAmount({ now, lastClaimAt: 0, storageHours: 2, owned, mult: 1 })).toBe(2);
    expect(pendingAmount({ now, lastClaimAt: 9 * H, storageHours: 2, owned, mult: 1 })).toBe(1);
  });
  it("turbo stacks cap at 20 (+200%)", () => {
    const me = { turboStacks: 50, turboUntil: new Date(Date.now() + H).toISOString(), passUntil: null };
    expect(multiplier(me, 0, DEFAULT_ECON, Date.now())).toBeCloseTo(3);
  });
  it("flash deal is 35% off", () => {
    expect(flashPrice(1, DEFAULT_ECON.flashDiscount)).toBe(0.65);
  });
  it("storage goes up to 24h", () => {
    expect(STORAGE_TIERS.at(-1)?.hours).toBe(24);
  });
});

describe("schedule", () => {
  it("sends 5 notifications and 3 channel posts per day", () => {
    const keys = new Set<string>();
    for (let h = 0; h < 24; h++) for (const s of dueSlots(new Date(Date.UTC(2026, 0, 1, h, 5)))) keys.add(s.key);
    const all = [...keys];
    expect(all.filter((k) => k.includes(":n:"))).toHaveLength(5);
    expect(all.filter((k) => k.includes(":p:"))).toHaveLength(3);
  });
});

describe("connected wallet addresses", () => {
  it("accepts the user-friendly TON address returned by TON Connect", () => {
    expect(isTonAddress("UQAp1QxnLJ2z44IooUovvtVShw7hJBEdxCRV3RlbCYC3D8qj")).toBe(true);
  });
  it("accepts a raw TON address and rejects a malformed address", () => {
    expect(isTonAddress(`0:${"a".repeat(64)}`)).toBe(true);
    expect(isTonAddress("UQinvalid")).toBe(false);
  });
});

describe("telegram + ton helpers", () => {
  it("reads referral start params", () => {
    expect(parseRef("r123456")).toBe(123456);
    expect(parseRef("news")).toBeNull();
  });
  it("verifies a signed initData and rejects tampering", async () => {
    const keys = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const pub = new Uint8Array(await crypto.subtle.exportKey("raw", keys.publicKey));
    const hex = Array.from(pub, (b) => b.toString(16).padStart(2, "0")).join("");
    const auth = Math.floor(Date.now() / 1000);
    const base = `auth_date=${auth}&user=${encodeURIComponent(JSON.stringify({ id: 42, first_name: "A" }))}&start_param=r7777`;
    const sig = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, keys.privateKey, new TextEncoder().encode(dataCheckString(base, 99))));
    const b64 = btoa(String.fromCharCode(...sig)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const v = await verifyInitData(`${base}&signature=${b64}&hash=x`, 99, { publicKeyHex: hex });
    expect(v.user.id).toBe(42);
    expect(v.startParam).toBe("r7777");
    await expect(verifyInitData(`${base}&signature=${b64}`, 100, { publicKeyHex: hex })).rejects.toThrow();
  });
  it("builds a TON comment payload", () => {
    const boc = commentPayload("TLN-ABCDEFGH");
    expect(atob(boc).slice(0, 4)).toBe("\xb5\xee\x9c\x72");
  });
});
