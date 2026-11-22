import { createServerFn } from "@tanstack/react-start";

export const TALON_TOKEN_ADDRESS = "EQAon2lCQ9Tv00nK8oX3SS5KCJ_4HUO5NNJgBbA0g8q6YELk";
export const TALON_MARKET_URL = `https://dyor.io/token/${TALON_TOKEN_ADDRESS}`;

export const getTalonMarket = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${TALON_TOKEN_ADDRESS}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Market provider returned ${res.status}`);
    const body = (await res.json()) as {
      pairs?: Array<{
        baseToken?: { address?: string };
        priceUsd?: string;
        priceChange?: { h24?: number };
      }>;
    };
    const pair = body.pairs?.find((p) => p.baseToken?.address === TALON_TOKEN_ADDRESS && Number.isFinite(Number(p.priceUsd)));
    if (!pair) throw new Error("TALON market pair was not found");
    return {
      priceUsd: Number(pair.priceUsd),
      change24h: Number(pair.priceChange?.h24 ?? 0),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error("TALON market price failed", error);
    return null;
  }
});
