import { db, getConfig, getSettings, num, rpc } from "./db.server";
import { econFromConfig, STORAGE_TIERS } from "./game/catalog";
import { flashPrice, flashServerId } from "./game/economy";
import { commentPayload, toNano } from "./game/ton-payload";
import type { PaymentIntent, PaymentKind } from "./game/types";
import { escapeHtml, tgApi } from "./telegram.server";
import { SUPER_ADMINS } from "./game.server";

export async function quote(tgId: number, kind: PaymentKind, item: string | null) {
  const econ = econFromConfig(await getConfig("economy"));
  switch (kind) {
    case "server": {
      const { data: s } = await db().from("tln_servers").select("*").eq("id", Number(item)).eq("active", true).maybeSingle();
      if (!s || s.unlock !== "paid" || s.price_gram == null) throw new Error("This server can't be bought");
      return { amount: num(s.price_gram), item: String(s.id), label: s.name as string };
    }
    case "flash": {
      const id = flashServerId(Date.now());
      if (Number(item) !== id) throw new Error("This flash deal has ended");
      const { data: s } = await db().from("tln_servers").select("*").eq("id", id).single();
      const today = new Date().toISOString().slice(0, 10);
      const { count } = await db()
        .from("tln_payments")
        .select("id", { count: "exact", head: true })
        .eq("tg_id", tgId)
        .eq("kind", "flash")
        .eq("status", "paid")
        .gte("paid_at", today);
      if ((count ?? 0) > 0) throw new Error("You already grabbed today's flash deal");
      return { amount: flashPrice(num(s.price_gram), econ.flashDiscount), item: String(id), label: `${s.name} · Flash deal` };
    }
    case "crew": {
      const { data: c } = await db().from("tln_crew").select("*").eq("id", item ?? "").maybeSingle();
      if (!c || c.unlock !== "paid" || c.price_gram == null) throw new Error("This character can't be bought");
      return { amount: num(c.price_gram), item: c.id as string, label: `${c.name} crew` };
    }
    case "pass":
      return { amount: econ.passPriceGram, item: "24h", label: "Turbo Pass · 2× for 24h" };
    case "storage": {
      const tier = STORAGE_TIERS.find((t) => t.hours === Number(item));
      if (!tier) throw new Error("Unknown storage upgrade");
      return { amount: tier.priceGram, item: String(tier.hours), label: `${tier.hours}h storage` };
    }
    case "withdraw_fee":
      return { amount: econ.withdrawFeeGram, item: null, label: "Withdrawal network fee" };
  }
}

function makeMemo() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return `TLN-${Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("")}`;
}

export async function createPayment(tgId: number, kind: PaymentKind, item: string | null): Promise<PaymentIntent> {
  const q = await quote(tgId, kind, item);
  const settings = await getSettings();
  const memo = makeMemo();
  const { data, error } = await db()
    .from("tln_payments")
    .insert({ tg_id: tgId, kind, item: q.item, amount_gram: q.amount, memo })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return {
    id: data.id,
    memo,
    amountGram: q.amount,
    nano: toNano(q.amount),
    address: settings.pay_address,
    payload: commentPayload(memo),
    label: q.label,
  };
}

interface TonTx {
  hash: string;
  success: boolean;
  in_msg?: {
    value?: number;
    source?: { address?: string };
    decoded_op_name?: string;
    decoded_body?: { text?: string };
  };
}

export async function fetchIncoming(address: string): Promise<TonTx[]> {
  const res = await fetch(`https://tonapi.io/v2/blockchain/accounts/${address}/transactions?limit=100`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`TON lookup failed [${res.status}]`);
  const json = (await res.json()) as { transactions?: TonTx[] };
  return json.transactions ?? [];
}

/** Matches pending payments against on-chain comments; returns fulfilled payments. */
export async function verifyPending(onlyIds?: string[]) {
  let q = db()
    .from("tln_payments")
    .select("*")
    .eq("status", "pending")
    .gte("created_at", new Date(Date.now() - 72 * 3600_000).toISOString());
  if (onlyIds?.length) q = q.in("id", onlyIds);
  const { data: pending } = await q;
  if (!pending?.length) return [];
  const settings = await getSettings();
  const txs = await fetchIncoming(settings.pay_address);
  const byMemo = new Map<string, TonTx>();
  for (const t of txs) {
    const text = t.in_msg?.decoded_body?.text?.trim().toUpperCase();
    if (t.success && text) byMemo.set(text, t);
  }
  const done: Array<Record<string, unknown>> = [];
  for (const p of pending) {
    const tx = byMemo.get(String(p.memo).toUpperCase());
    if (!tx) continue;
    const paidNano = Number(tx.in_msg?.value ?? 0);
    if (paidNano < num(p.amount_gram) * 1e9 * 0.995) continue;
    const { data: used } = await db().from("tln_payments").select("id").eq("tx_hash", tx.hash).maybeSingle();
    if (used) continue;
    const result = await rpc("tln_fulfill_payment", { _pid: p.id, _tx: tx.hash, _sender: tx.in_msg?.source?.address ?? null });
    if (result?.ok && !result.already) {
      done.push({ ...p, tx: tx.hash });
      await notifyPaid(p).catch((e) => console.error("notify failed", e));
    }
  }
  return done;
}

export async function ownerChatIds() {
  const { data: owners } = await db().from("tln_admins").select("username").eq("role", "owner");
  const names = Array.from(new Set([...SUPER_ADMINS, ...(owners ?? []).map((o) => String(o.username).toLowerCase())]));
  const { data } = await db()
    .from("tln_players")
    .select("tg_id")
    .or(names.map((n) => `username.ilike.${n}`).join(","));
  return Array.from(new Set((data ?? []).map((r) => Number(r.tg_id))));
}

export async function notifyAdmins(html: string) {
  const ids = await ownerChatIds();
  await Promise.allSettled(ids.map((id) => tgApi("sendMessage", { chat_id: id, text: html, parse_mode: "HTML" })));
}

async function notifyPaid(p: Record<string, unknown>) {
  const { data: pl } = await db().from("tln_players").select("first_name, username").eq("tg_id", p["tg_id"]).single();
  const who = pl?.username ? `@${pl.username}` : escapeHtml(pl?.first_name ?? String(p["tg_id"]));
  await notifyAdmins(
    `💎 <b>New payment</b>\n\n<b>${num(p["amount_gram"])} GRAM</b> from ${who}\nFor: <b>${escapeHtml(String(p["kind"]))}</b> ${escapeHtml(String(p["item"] ?? ""))}\nMemo: <code>${escapeHtml(String(p["memo"]))}</code>`,
  );
  await tgApi("sendMessage", {
    chat_id: p["tg_id"],
    text: `✅ <b>Payment confirmed</b>\n\n<b>${num(p["amount_gram"])} GRAM</b> received. Your upgrade is live — keep mining!`,
    parse_mode: "HTML",
  }).catch(() => undefined);
}
