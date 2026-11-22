import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = SupabaseClient<any>;

export function db(): Db {
  return supabaseAdmin as unknown as Db;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function rpc<T = any>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db().rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export async function getConfig<T = Record<string, unknown>>(key: string): Promise<T | null> {
  const { data } = await db().from("tln_config").select("value").eq("key", key).maybeSingle();
  return (data?.value as T) ?? null;
}

export async function setConfig(key: string, value: unknown) {
  const { error } = await db()
    .from("tln_config")
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}

export interface AppSettings {
  community_chat: string;
  community_url: string;
  news_chat: string;
  pay_address: string;
  ad_zone: string;
  app_url?: string;
}

export async function getSettings(): Promise<AppSettings> {
  const s = (await getConfig<Partial<AppSettings>>("settings")) ?? {};
  return {
    community_chat: s.community_chat ?? "@teslaiio",
    community_url: s.community_url ?? "https://t.me/teslaiio",
    news_chat: s.news_chat ?? "@teslaiio",
    pay_address: s.pay_address ?? "UQAp1QxnLJ2z44IooUovvtVShw7hJBEdxCRV3RlbCYC3D8qj",
    ad_zone: s.ad_zone ?? "12319491",
    ...(s.app_url ? { app_url: s.app_url } : {}),
  };
}

export const num = (v: unknown) => (v == null ? 0 : Number(v));
