import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { tgAuth } from "./tg-middleware";
import type { GameState, PaymentIntent } from "./game/types";
import { isTonAddress } from "./game/wallet";

type RpcScalar = string | number | boolean | null | undefined;
type RpcResult = { ok: boolean; error?: string | undefined; amount?: number | undefined; wait?: number | undefined; [k: string]: RpcScalar };

const ERRORS: Record<string, string> = {
  nothing_to_claim: "Nothing to claim yet — your servers are warming up",
  cooldown: "Ad on cooldown",
  already: "Already claimed",
  not_ready: "Not completed yet",
  locked: "Locked",
  banned: "Your account is restricted",
  below_min: "Below the minimum withdrawal",
  insufficient: "Not enough TALON",
  join_community: "Join the community first",
  need_ref_or_ads: "Invite 1 friend or watch 25 ads first",
  fee_unpaid: "Pay the 0.05 GRAM fee first",
  fee_used: "That fee was already used — pay a new one",
};

function unwrap(r: RpcResult) {
  if (!r.ok) {
    const msg = ERRORS[r.error ?? ""] ?? r.error ?? "Something went wrong";
    throw new Error(r.error === "cooldown" && r.wait ? `Next ad in ${r.wait}s` : msg);
  }
  return r;
}

export const getGameState = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .handler(async ({ context }): Promise<GameState> => {
    const { ensurePlayer, loadState } = await import("./game.server");
    await ensurePlayer(context.tg, context.startParam);
    return loadState(context.tg.id);
  });

export const getDemoCatalog = createServerFn({ method: "GET" }).handler(async () => {
  const { loadCatalog } = await import("./game.server");
  const c = await loadCatalog();
  return {
    servers: c.servers,
    crew: c.crew,
    tasks: c.tasks.map((t) => ({
      id: t.id as string,
      title: t.title as string,
      description: t.description as string,
      kind: t.kind,
      url: t.url as string | null,
      target: Number(t.target),
      reward: Number(t.reward),
      imageUrl: t.image_url as string | null,
      icon: t.icon as string,
    })),
    econ: c.econ,
    settings: {
      communityUrl: c.settings.community_url,
      communityChat: c.settings.community_chat,
      botUsername: c.botUsername,
      payAddress: c.settings.pay_address,
      adZone: c.settings.ad_zone,
    },
  };
});

export const claimMining = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .handler(async ({ context }) => {
    const { rpc } = await import("./db.server");
    return unwrap(await rpc<RpcResult>("tln_claim", { _tg: context.tg.id }));
  });

export const recordAdView = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .handler(async ({ context }) => {
    const { rpc } = await import("./db.server");
    const r = unwrap(await rpc<RpcResult>("tln_ad_view", { _tg: context.tg.id }));
    if (r["referrer_unlocked"] && r["referrer_id"]) {
      const { tgApi } = await import("./telegram.server");
      await tgApi("sendMessage", {
        chat_id: r["referrer_id"],
        text: "🏆 <b>50 verified friends!</b>\n\nYour free <b>Friend Node</b> server is now mining for you.",
        parse_mode: "HTML",
      }).catch(() => undefined);
    }
    return r;
  });

export const dailyCheckin = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .handler(async ({ context }) => {
    const { rpc } = await import("./db.server");
    return unwrap(await rpc<RpcResult>("tln_checkin", { _tg: context.tg.id }));
  });

export const claimTask = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .inputValidator((d: unknown) => z.object({ taskId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { rpc, db } = await import("./db.server");
    const { data: task } = await db().from("tln_tasks").select("kind, chat").eq("id", data.taskId).maybeSingle();
    if (task?.kind === "community" || (task?.kind === "link" && task.chat)) {
      const { isChatMember } = await import("./telegram.server");
      const { getSettings } = await import("./db.server");
      const chat = task.chat || (await getSettings()).community_chat;
      const member = await isChatMember(chat, context.tg.id).catch(() => false);
      if (!member) throw new Error("Join the channel first, then tap Check");
      if (task.kind === "community") await db().from("tln_players").update({ community_joined: true }).eq("tg_id", context.tg.id);
    }
    return unwrap(await rpc<RpcResult>("tln_claim_task", { _tg: context.tg.id, _task: data.taskId }));
  });

export const checkCommunity = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .handler(async ({ context }) => {
    const { db, getSettings } = await import("./db.server");
    const { isChatMember } = await import("./telegram.server");
    const s = await getSettings();
    const member = await isChatMember(s.community_chat, context.tg.id).catch(() => false);
    if (member) await db().from("tln_players").update({ community_joined: true }).eq("tg_id", context.tg.id);
    return { member };
  });

export const selectCrew = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .inputValidator((d: unknown) => z.object({ crewId: z.string().min(1).max(32) }).parse(d))
  .handler(async ({ context, data }) => {
    const { rpc } = await import("./db.server");
    return unwrap(await rpc<RpcResult>("tln_select_crew", { _tg: context.tg.id, _crew: data.crewId }));
  });

export const startPayment = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        kind: z.enum(["server", "flash", "crew", "pass", "storage", "withdraw_fee"]),
        item: z.string().max(40).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }): Promise<PaymentIntent> => {
    const { createPayment } = await import("./payments.server");
    return createPayment(context.tg.id, data.kind, data.item);
  });

export const checkPayment = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { db } = await import("./db.server");
    const { verifyPending } = await import("./payments.server");
    const { data: p } = await db().from("tln_payments").select("status, tg_id").eq("id", data.id).maybeSingle();
    if (!p || Number(p.tg_id) !== context.tg.id) throw new Error("Payment not found");
    if (p.status === "paid") return { status: "paid" as const };
    await verifyPending([data.id]).catch((e) => console.error(e));
    const { data: after } = await db().from("tln_payments").select("status").eq("id", data.id).single();
    return { status: after?.status as "paid" | "pending" | "expired" };
  });

export const saveConnectedWallet = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .inputValidator((d: unknown) =>
    z.object({ address: z.string().trim().refine(isTonAddress, "Invalid TON wallet address") }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { db } = await import("./db.server");
    const { error } = await db().from("tln_players").update({ wallet: data.address }).eq("tg_id", context.tg.id);
    if (error) throw new Error("Couldn't save the connected wallet");
    return { address: data.address };
  });

export const requestWithdraw = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        amount: z.number().positive().max(1_000_000),
        feePaymentId: z.string().uuid(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { rpc, db } = await import("./db.server");
    const { notifyAdmins } = await import("./payments.server");
    const { data: p } = await db().from("tln_players").select("username, first_name, wallet").eq("tg_id", context.tg.id).single();
    if (!p?.wallet || !isTonAddress(p.wallet)) throw new Error("Connect your TON wallet first");
    const r = unwrap(
      await rpc<RpcResult>("tln_request_withdraw", {
        _tg: context.tg.id,
        _amount: data.amount,
        _address: p.wallet,
        _fee: data.feePaymentId,
      }),
    );
    await notifyAdmins(
      `💸 <b>Withdrawal request</b>\n\n<b>${data.amount} TALON</b> by ${p.username ? "@" + p.username : (p.first_name ?? context.tg.id)}\nTo: <code>${p.wallet}</code>\n\nReview it in /101`,
    ).catch(() => undefined);
    return r;
  });

export const getFriends = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .handler(async ({ context }) => {
    const { db } = await import("./db.server");
    const day = new Date().toISOString().slice(0, 10);
    const startsAt = `${day}T00:00:00.000Z`;
    const endsAt = new Date(Date.parse(startsAt) + 86_400_000).toISOString();
    const [friends, board, myToday] = await Promise.all([
      db()
        .from("tln_players")
        .select("first_name, username, ads_total, ref_activated, created_at, photo_url")
        .eq("referrer_id", context.tg.id)
        .order("created_at", { ascending: false })
        .limit(50),
      db().rpc("tln_contest_board", { _day: day }),
      db()
        .from("tln_players")
        .select("tg_id", { count: "exact", head: true })
        .eq("referrer_id", context.tg.id)
        .gte("created_at", startsAt)
        .lt("created_at", endsAt),
    ]);
    const rows = (board.data ?? []) as Array<{ player_id: number | string; invites: number | string; rank: number | string }>;
    const ids = rows.map((r) => Number(r.player_id));
    const people = ids.length
      ? ((await db().from("tln_players").select("tg_id, first_name, username, photo_url").in("tg_id", ids)).data ?? [])
      : [];
    const byId = new Map(people.map((p) => [Number(p.tg_id), p]));
    return {
      friends: (friends.data ?? []).map((f) => ({
        name: f.first_name || f.username || "Friend",
        photo: f.photo_url as string | null,
        ads: Number(f.ads_total),
        verified: !!f.ref_activated,
        joinedAt: f.created_at as string,
      })),
      contest: {
        endsAt,
        myInvites: myToday.count ?? 0,
        myRank: rows.find((r) => Number(r.player_id) === context.tg.id)?.rank ?? null,
        leaders: rows.map((r) => {
          const p = byId.get(Number(r.player_id));
          return {
            tgId: Number(r.player_id),
            rank: Number(r.rank),
            name: p?.first_name || p?.username || "Miner",
            photo: (p?.photo_url as string | null | undefined) ?? null,
            invites: Number(r.invites),
            me: Number(r.player_id) === context.tg.id,
          };
        }),
      },
    };
  });

export const getWalletHistory = createServerFn({ method: "POST" })
  .middleware([tgAuth])
  .handler(async ({ context }) => {
    const { db } = await import("./db.server");
    const [w, l, fee] = await Promise.all([
      db()
        .from("tln_withdrawals")
        .select("id, amount, address, status, created_at, tx_hash")
        .eq("tg_id", context.tg.id)
        .order("created_at", { ascending: false })
        .limit(20),
      db().from("tln_ledger").select("amount, reason, created_at").eq("tg_id", context.tg.id).order("created_at", { ascending: false }).limit(30),
      db()
        .from("tln_payments")
        .select("id")
        .eq("tg_id", context.tg.id)
        .eq("kind", "withdraw_fee")
        .eq("status", "paid")
        .order("paid_at", { ascending: false })
        .limit(5),
    ]);
    const feeIds = (fee.data ?? []).map((f) => f.id as string);
    let unusedFee: string | null = null;
    if (feeIds.length) {
      const { data: used } = await db().from("tln_withdrawals").select("fee_payment_id").in("fee_payment_id", feeIds);
      const usedSet = new Set((used ?? []).map((u) => u.fee_payment_id));
      unusedFee = feeIds.find((id) => !usedSet.has(id)) ?? null;
    }
    return {
      withdrawals: (w.data ?? []).map((x) => ({
        id: x.id as string,
        amount: Number(x.amount),
        address: x.address as string,
        status: x.status as string,
        createdAt: x.created_at as string,
        tx: x.tx_hash as string | null,
      })),
      ledger: (l.data ?? []).map((x) => ({ amount: Number(x.amount), reason: x.reason as string, at: x.created_at as string })),
      unusedFee,
    };
  });
