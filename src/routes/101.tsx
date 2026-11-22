import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { GlassCard, Panel, Pill, SectionTitle } from "@/components/game/ui";
import {
  adminBroadcast,
  adminConnectBot,
  adminDeleteTask,
  adminFindPlayer,
  adminGetSettings,
  adminListAdmins,
  adminListTasks,
  adminMe,
  adminOverview,
  adminPostNow,
  adminProcessWithdrawal,
  adminRunTick,
  adminSaveSettings,
  adminSaveTask,
  adminSendGift,
  adminSetAdmin,
  adminUpdatePlayer,
  adminUploadImage,
} from "@/lib/admin.functions";
import { fmtGram, fmtTalon, shortAddr } from "@/lib/game/format";
import { tg } from "@/lib/telegram-webapp";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/101")({
  head: () => ({
    meta: [
      { title: "Control room — TALON" },
      { name: "description", content: "TALON admin panel." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Control room — TALON" },
      { property: "og:description", content: "TALON admin panel." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPage,
});

type Tab = "overview" | "withdrawals" | "tasks" | "players" | "admins" | "broadcast" | "settings";

function run<T>(p: Promise<T>, ok = "Saved") {
  return p.then(
    (r) => {
      toast.success(ok);
      return r;
    },
    (e: Error) => {
      toast.error(e.message);
      throw e;
    },
  );
}

function who(p: { tln_players?: { username?: string | null; first_name?: string | null } | null; tg_id: number }) {
  const pl = p.tln_players;
  return pl?.username ? `@${pl.username}` : (pl?.first_name ?? String(p.tg_id));
}

function AdminPage() {
  const [inTg, setInTg] = useState<boolean | null>(null);
  useEffect(() => setInTg(!!tg()), []);
  const me = useQuery({ queryKey: ["admin-me"], enabled: !!inTg, queryFn: () => adminMe(), retry: false });
  const [tab, setTab] = useState<Tab>("overview");
  const role = me.data?.role;
  useEffect(() => {
    if (role === "tasks") setTab("tasks");
  }, [role]);

  if (inTg === false)
    return (
      <Shell>
        <Panel hue="lemon" className="p-6">
          <div className="display text-[40px]">Control room</div>
          <p className="mt-2 font-semibold text-ink-soft">Send /101 to the bot and open the panel from the button.</p>
        </Panel>
      </Shell>
    );
  if (me.isLoading || inTg === null)
    return (
      <Shell>
        <Loader2 className="mx-auto mt-24 size-7 animate-spin" />
      </Shell>
    );
  if (!role)
    return (
      <Shell>
        <Panel hue="rose" className="p-6">
          <div className="display text-[40px]">No access</div>
          <p className="mt-2 font-semibold text-ink-soft">{me.error ? (me.error as Error).message : "This account is not an admin."}</p>
        </Panel>
      </Shell>
    );

  const tabs: Tab[] = role === "owner" ? ["overview", "withdrawals", "tasks", "players", "admins", "broadcast", "settings"] : ["tasks"];

  return (
    <Shell>
      <div className="flex items-end justify-between">
        <div>
          <div className="eyebrow">TALON · {role === "owner" ? "Owner" : "Tasks manager"}</div>
          <h1 className="display mt-1 text-[42px]">Control room</h1>
        </div>
        <Pill>@{me.data?.username}</Pill>
      </div>
      {role === "owner" && !me.data?.bot && (
        <GlassCard className="mt-3 text-[13px] font-semibold">The Telegram bot isn't connected yet — bot messages and payments alerts are paused.</GlassCard>
      )}
      <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4">
        {tabs.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn("press shrink-0 rounded-full px-4 py-2 text-[13px] font-bold capitalize", tab === t ? "bg-ink text-cream" : "glass")}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="mt-4">
        {tab === "overview" && <Overview />}
        {tab === "withdrawals" && <Withdrawals />}
        {tab === "tasks" && <Tasks />}
        {tab === "players" && <Players />}
        {tab === "admins" && <Admins />}
        {tab === "broadcast" && <Broadcast />}
        {tab === "settings" && <Settings />}
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-bg min-h-[100dvh]">
      <main className="safe-top mx-auto w-full max-w-[560px] px-4 pb-16">{children}</main>
    </div>
  );
}

function Overview() {
  const q = useQuery({ queryKey: ["admin-overview"], queryFn: () => adminOverview(), refetchInterval: 30_000 });
  const tick = useMutation({ mutationFn: () => run(adminRunTick(), "Scheduler ran") });
  const post = useMutation({ mutationFn: () => run(adminPostNow(), "Channel post sent") });
  if (!q.data) return <Loader2 className="mx-auto mt-10 animate-spin" />;
  const st = q.data.stats;
  const cards: [string, string | number][] = [
    ["Players", st["players"] ?? 0],
    ["New today", st["new_today"] ?? 0],
    ["Active today", st["active_today"] ?? 0],
    ["Ads today", st["ads_today"] ?? 0],
    ["GRAM today", fmtGram(Number(st["gram_today"] ?? 0))],
    ["GRAM total", fmtGram(Number(st["gram_total"] ?? 0))],
    ["Payers", st["payers"] ?? 0],
    ["Servers live", st["servers_active"] ?? 0],
    ["Pending withdrawals", `${st["withdraw_pending"] ?? 0} · ${fmtTalon(Number(st["withdraw_pending_sum"] ?? 0), 2)}`],
    ["Withdrawn", fmtTalon(Number(st["withdraw_paid_sum"] ?? 0), 2)],
    ["User balances", fmtTalon(Number(st["balances"] ?? 0), 2)],
    ["Ads all time", st["ads_total"] ?? 0],
  ];
  return (
    <div>
      <div className="grid grid-cols-2 gap-2.5">
        {cards.map(([k, v], i) => (
          <Panel key={k} hue={(["lemon", "peach", "sage", "rose"] as const)[i % 4]!} className="rounded-3xl p-4">
            <div className="eyebrow text-[9px]">{k}</div>
            <div className="num mt-1 text-[22px] font-extrabold tracking-tight">{v}</div>
          </Panel>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="glass" onClick={() => tick.mutate()} disabled={tick.isPending}>
          {tick.isPending && <Loader2 className="animate-spin" />} Run scheduler
        </Button>
        <Button variant="glass" onClick={() => post.mutate()} disabled={post.isPending}>
          {post.isPending && <Loader2 className="animate-spin" />} Post to channel
        </Button>
      </div>
      <SectionTitle title="Latest payments" />
      <GlassCard className="p-2">
        {q.data.payments.length === 0 && <p className="p-3 text-center text-[13px] text-muted-foreground">No payments yet.</p>}
        {q.data.payments.map((p) => (
          <div key={p.id} className="flex items-center justify-between px-3 py-2">
            <div className="min-w-0">
              <div className="truncate text-[13px] font-bold">
                {who(p as never)} · {p.kind} {p.item ?? ""}
              </div>
              <div className="text-[11px] text-muted-foreground">{new Date(p.paid_at).toLocaleString()}</div>
            </div>
            <div className="num text-[14px] font-extrabold">{fmtGram(Number(p.amount_gram))} GRAM</div>
          </div>
        ))}
      </GlassCard>
      <SectionTitle title="Scheduled jobs" />
      <GlassCard className="p-2">
        {q.data.jobs.map((j) => (
          <div key={j.slot_key} className="flex items-center justify-between px-3 py-2 text-[12px]">
            <span className="truncate font-bold">{j.slot_key}</span>
            <span className="text-muted-foreground">
              {j.status} · {j.sent}/{j.failed}
            </span>
          </div>
        ))}
      </GlassCard>
    </div>
  );
}

function Withdrawals() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin-overview"], queryFn: () => adminOverview() });
  const act = useMutation({
    mutationFn: (v: { id: string; approve: boolean; note: string }) => run(adminProcessWithdrawal({ data: v }), v.approve ? "Marked as paid" : "Returned"),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-overview"] }),
  });
  const [notes, setNotes] = useState<Record<string, string>>({});
  if (!q.data) return <Loader2 className="mx-auto mt-10 animate-spin" />;
  return (
    <div className="space-y-2.5">
      {q.data.withdrawals.length === 0 && <GlassCard className="text-center text-[13px]">No withdrawals yet.</GlassCard>}
      {q.data.withdrawals.map((w) => {
        const pl = (w as { tln_players?: { ads_total?: number; invites?: number; gram_spent?: number } }).tln_players;
        return (
          <GlassCard key={w.id}>
            <div className="flex items-center justify-between">
              <div className="num text-[18px] font-extrabold">{fmtTalon(Number(w.amount), 4)} TALON</div>
              <Pill className={w.status === "paid" ? "bg-success text-success-foreground" : w.status === "rejected" ? "bg-destructive text-destructive-foreground" : ""}>
                {w.status}
              </Pill>
            </div>
            <div className="mt-1 text-[13px] font-bold">{who(w as never)}</div>
            <button className="num mt-0.5 text-left text-[12px] text-muted-foreground" onClick={() => navigator.clipboard?.writeText(w.address)}>
              {shortAddr(w.address)} · tap to copy
            </button>
            <div className="mt-1 text-[11px] text-muted-foreground">
              {pl?.ads_total ?? 0} ads · {pl?.invites ?? 0} invites · {fmtGram(Number(pl?.gram_spent ?? 0))} GRAM spent
            </div>
            {w.status === "pending" && (
              <div className="mt-3 space-y-2">
                <Input placeholder="Tx hash or reason (optional)" value={notes[w.id] ?? ""} onChange={(e) => setNotes({ ...notes, [w.id]: e.target.value })} />
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="success" size="sm" onClick={() => act.mutate({ id: w.id, approve: true, note: notes[w.id] ?? "" })}>
                    Mark paid
                  </Button>
                  <Button variant="destructive" size="sm" onClick={() => act.mutate({ id: w.id, approve: false, note: notes[w.id] ?? "" })}>
                    Reject & refund
                  </Button>
                </div>
              </div>
            )}
          </GlassCard>
        );
      })}
    </div>
  );
}

type TaskRow = {
  id?: string;
  title: string;
  description: string;
  kind: "link" | "community" | "ads_daily" | "ads_total" | "invites";
  url: string | null;
  chat: string | null;
  target: number;
  reward: number;
  image_url: string | null;
  icon: string;
  active: boolean;
  sort: number;
};

const EMPTY: TaskRow = { title: "", description: "", kind: "link", url: "", chat: "", target: 0, reward: 0.002, image_url: null, icon: "globe", active: true, sort: 100 };

function Tasks() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin-tasks"], queryFn: () => adminListTasks() });
  const [edit, setEdit] = useState<TaskRow | null>(null);
  const [uploading, setUploading] = useState(false);
  const save = useMutation({
    mutationFn: (t: TaskRow) =>
      run(
        adminSaveTask({
          data: { ...t, url: t.url || null, chat: t.chat || null, target: Number(t.target), reward: Number(t.reward), sort: Number(t.sort) },
        }),
      ),
    onSuccess: () => {
      setEdit(null);
      void qc.invalidateQueries({ queryKey: ["admin-tasks"] });
    },
  });
  const del = useMutation({
    mutationFn: (id: string) => run(adminDeleteTask({ data: { id } }), "Deleted"),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-tasks"] }),
  });

  const upload = async (file: File) => {
    if (!edit) return;
    if (file.size > 2_500_000) {
      toast.error("Image must be under 2.5 MB");
      return;
    }
    setUploading(true);
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      let bin = "";
      for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]!);
      const r = await adminUploadImage({ data: { base64: btoa(bin), contentType: file.type as "image/png" } });
      setEdit({ ...edit, image_url: r.url });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <Button className="w-full" onClick={() => setEdit({ ...EMPTY })}>
        <Plus /> New task
      </Button>
      {edit && (
        <GlassCard className="mt-3 space-y-2">
          <div className="text-[16px] font-extrabold">{edit.id ? "Edit task" : "New task"}</div>
          <Input placeholder="Title" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
          <Input placeholder="Short description" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
          <select
            className="h-10 w-full rounded-xl bg-ink/5 px-3 text-[14px] font-semibold"
            value={edit.kind}
            onChange={(e) => setEdit({ ...edit, kind: e.target.value as TaskRow["kind"] })}
          >
            <option value="link">Open a link</option>
            <option value="community">Join channel (verified)</option>
            <option value="ads_daily">Watch N ads today</option>
            <option value="ads_total">Watch N ads lifetime</option>
            <option value="invites">Invite N verified friends</option>
          </select>
          {(edit.kind === "link" || edit.kind === "community") && (
            <>
              <Input placeholder="https://…" value={edit.url ?? ""} onChange={(e) => setEdit({ ...edit, url: e.target.value })} />
              <Input
                placeholder="Channel to verify, e.g. @channel (bot must be admin) — optional"
                value={edit.chat ?? ""}
                onChange={(e) => setEdit({ ...edit, chat: e.target.value })}
              />
            </>
          )}
          <div className="grid grid-cols-3 gap-2">
            <label className="text-[11px] font-bold">
              Target
              <Input type="number" value={edit.target} onChange={(e) => setEdit({ ...edit, target: Number(e.target.value) })} />
            </label>
            <label className="text-[11px] font-bold">
              Reward
              <Input type="number" step="0.0001" value={edit.reward} onChange={(e) => setEdit({ ...edit, reward: Number(e.target.value) })} />
            </label>
            <label className="text-[11px] font-bold">
              Order
              <Input type="number" value={edit.sort} onChange={(e) => setEdit({ ...edit, sort: Number(e.target.value) })} />
            </label>
          </div>
          <div className="flex items-center gap-3">
            {edit.image_url && <img src={edit.image_url} alt="" className="size-12 rounded-xl object-cover" />}
            <label className="press inline-flex h-9 cursor-pointer items-center rounded-full bg-ink/6 px-4 text-[13px] font-bold">
              {uploading ? <Loader2 className="size-4 animate-spin" /> : "Upload image"}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            </label>
            <label className="ml-auto flex items-center gap-2 text-[13px] font-bold">
              <input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Active
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Button variant="glass" onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button onClick={() => save.mutate(edit)} disabled={save.isPending || edit.title.length < 2}>
              Save
            </Button>
          </div>
        </GlassCard>
      )}
      <div className="mt-3 space-y-2">
        {(q.data ?? []).map((t) => (
          <GlassCard key={t.id} className="flex items-center gap-3 p-3">
            {t.image_url ? <img src={t.image_url} alt="" className="size-10 rounded-xl object-cover" /> : <div className="size-10 rounded-xl bg-ink/6" />}
            <div className="min-w-0 flex-1">
              <div className={cn("truncate text-[14px] font-extrabold", !t.active && "opacity-40")}>{t.title}</div>
              <div className="text-[11px] font-semibold text-muted-foreground">
                {t.kind} · {t.target} · +{fmtTalon(Number(t.reward), 4)}
              </div>
            </div>
            <Button size="icon" variant="ghost" onClick={() => setEdit({ ...(t as TaskRow) , reward: Number(t.reward) })}>
              <Pencil />
            </Button>
            <Button size="icon" variant="ghost" onClick={() => confirm("Delete this task?") && del.mutate(t.id)}>
              <Trash2 />
            </Button>
          </GlassCard>
        ))}
      </div>
    </div>
  );
}

function Players() {
  const [qstr, setQ] = useState("");
  const [credit, setCredit] = useState<Record<number, string>>({});
  const find = useMutation({ mutationFn: (q: string) => adminFindPlayer({ data: { q } }) });
  const upd = useMutation({
    mutationFn: (v: { tgId: number; banned?: boolean; credit?: number }) => run(adminUpdatePlayer({ data: v })),
    onSuccess: () => find.mutate(qstr),
  });
  return (
    <div>
      <div className="flex gap-2">
        <Input placeholder="@username or Telegram ID" value={qstr} onChange={(e) => setQ(e.target.value)} />
        <Button onClick={() => find.mutate(qstr)} disabled={qstr.length < 2}>
          Find
        </Button>
      </div>
      <div className="mt-3 space-y-2">
        {(find.data ?? []).map((p) => (
          <GlassCard key={p.tg_id}>
            <div className="flex justify-between">
              <div className="text-[15px] font-extrabold">{p.username ? `@${p.username}` : p.first_name}</div>
              {p.banned && <Pill className="bg-destructive text-destructive-foreground">banned</Pill>}
            </div>
            <div className="mt-1 text-[12px] text-muted-foreground">
              ID {p.tg_id} · {fmtTalon(Number(p.balance), 4)} TALON · {p.ads_total} ads · {p.invites}/{p.active_invites} invites · {fmtGram(Number(p.gram_spent))} GRAM
            </div>
            <div className="mt-2 flex gap-2">
              <Input placeholder="± TALON" value={credit[p.tg_id] ?? ""} onChange={(e) => setCredit({ ...credit, [p.tg_id]: e.target.value })} />
              <Button size="sm" onClick={() => upd.mutate({ tgId: p.tg_id, credit: Number(credit[p.tg_id]) })} disabled={!Number(credit[p.tg_id])}>
                Apply
              </Button>
              <Button size="sm" variant={p.banned ? "success" : "destructive"} onClick={() => upd.mutate({ tgId: p.tg_id, banned: !p.banned })}>
                {p.banned ? "Unban" : "Ban"}
              </Button>
            </div>
          </GlassCard>
        ))}
      </div>
    </div>
  );
}

function Admins() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin-admins"], queryFn: () => adminListAdmins() });
  const [u, setU] = useState("");
  const set = useMutation({
    mutationFn: (v: { username: string; remove: boolean }) => run(adminSetAdmin({ data: v })),
    onSuccess: () => {
      setU("");
      void qc.invalidateQueries({ queryKey: ["admin-admins"] });
    },
  });
  return (
    <div>
      <GlassCard>
        <div className="text-[15px] font-extrabold">Add a tasks manager</div>
        <p className="text-[12px] text-muted-foreground">They can only add, edit and delete tasks — no stats, players or money.</p>
        <div className="mt-2 flex gap-2">
          <Input placeholder="@username" value={u} onChange={(e) => setU(e.target.value)} />
          <Button onClick={() => set.mutate({ username: u, remove: false })} disabled={u.length < 3}>
            Add
          </Button>
        </div>
      </GlassCard>
      <div className="mt-3 space-y-2">
        {(q.data ?? []).map((a) => (
          <GlassCard key={a.username} className="flex items-center justify-between p-3">
            <div>
              <div className="text-[14px] font-extrabold">@{a.username}</div>
              <div className="text-[11px] text-muted-foreground">{a.role === "owner" ? "Owner" : "Tasks manager"}</div>
            </div>
            {a.role !== "owner" && (
              <Button size="sm" variant="ghost" onClick={() => set.mutate({ username: a.username, remove: true })}>
                <Trash2 /> Remove
              </Button>
            )}
          </GlassCard>
        ))}
      </div>
    </div>
  );
}

function Broadcast() {
  const [gift, setGift] = useState({ title: "Surprise gift", amount: "0.001", hours: "24" });
  const [msg, setMsg] = useState({ text: "", buttonText: "", buttonUrl: "" });
  const g = useMutation({
    mutationFn: () =>
      run(adminSendGift({ data: { title: gift.title, amount: Number(gift.amount), hours: Number(gift.hours) } }), "Gift is being sent to everyone"),
  });
  const b = useMutation({
    mutationFn: () =>
      run(
        adminBroadcast({
          data: { text: msg.text, ...(msg.buttonText && msg.buttonUrl ? { buttonText: msg.buttonText, buttonUrl: msg.buttonUrl } : {}) },
        }),
        "Message queued for everyone",
      ),
  });
  return (
    <div className="space-y-3">
      <Panel hue="peach" className="space-y-2 p-5">
        <div className="text-[18px] font-extrabold tracking-tight">🎁 Send a gift to everyone</div>
        <Input placeholder="Title" value={gift.title} onChange={(e) => setGift({ ...gift, title: e.target.value })} className="bg-cream/70" />
        <div className="grid grid-cols-2 gap-2">
          <Input placeholder="TALON" value={gift.amount} onChange={(e) => setGift({ ...gift, amount: e.target.value })} className="bg-cream/70" />
          <Input placeholder="Hours valid" value={gift.hours} onChange={(e) => setGift({ ...gift, hours: e.target.value })} className="bg-cream/70" />
        </div>
        <Button className="w-full" onClick={() => g.mutate()} disabled={g.isPending}>
          Send gift
        </Button>
      </Panel>
      <GlassCard className="space-y-2">
        <div className="text-[18px] font-extrabold tracking-tight">📣 Message everyone</div>
        <Textarea rows={5} placeholder="Bold with <b>text</b>. {name} = first name." value={msg.text} onChange={(e) => setMsg({ ...msg, text: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <Input placeholder="Button text (optional)" value={msg.buttonText} onChange={(e) => setMsg({ ...msg, buttonText: e.target.value })} />
          <Input placeholder="Button link" value={msg.buttonUrl} onChange={(e) => setMsg({ ...msg, buttonUrl: e.target.value })} />
        </div>
        <Button className="w-full" onClick={() => b.mutate()} disabled={b.isPending || msg.text.length < 2}>
          Send to all
        </Button>
      </GlassCard>
    </div>
  );
}

const ECON_FIELDS: [string, string][] = [
  ["talon_per_gram", "TALON per 1 GRAM (for referral math)"],
  ["ref_mine_l1", "Friend mining share L1"],
  ["ref_mine_l2", "Friend mining share L2"],
  ["ref_buy_l1", "Friend purchase share L1"],
  ["ref_buy_l2", "Friend purchase share L2"],
  ["invite_bonus", "TALON per verified friend"],
  ["invite_activation_ads", "Ads to verify a friend"],
  ["turbo_step", "Turbo per ad"],
  ["turbo_max", "Max turbo stacks"],
  ["turbo_minutes", "Turbo minutes"],
  ["ad_cooldown_sec", "Seconds between ads"],
  ["checkin_base", "Check-in base TALON"],
  ["daily_gift", "Daily gift TALON"],
  ["withdraw_min", "Min withdrawal TALON"],
  ["withdraw_fee_gram", "Withdrawal fee GRAM"],
  ["withdraw_ads_alt", "Ads instead of 1 referral"],
  ["pass_price_gram", "Turbo Pass price GRAM"],
  ["flash_discount", "Flash deal discount (0.35 = 35%)"],
  ...Array.from({ length: 10 }, (_, i): [string, string] => [`contest_prize_${i + 1}`, `Daily contest rank #${i + 1} TALON`]),
];

function Settings() {
  const q = useQuery({ queryKey: ["admin-settings"], queryFn: () => adminGetSettings() });
  const [econ, setEcon] = useState<Record<string, string>>({});
  const [st, setSt] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!q.data) return;
    setEcon(Object.fromEntries(Object.entries(q.data.economy).map(([k, v]) => [k, String(v)])));
    setSt(q.data.settings as unknown as Record<string, string>);
  }, [q.data]);
  const save = useMutation({
    mutationFn: () =>
      run(
        adminSaveSettings({
          data: {
            economy: Object.fromEntries(Object.entries(econ).map(([k, v]) => [k, Number(v)])),
            settings: {
              community_chat: st["community_chat"] ?? "",
              community_url: st["community_url"] ?? "",
              news_chat: st["news_chat"] ?? "",
              pay_address: st["pay_address"] ?? "",
              ad_zone: st["ad_zone"] ?? "",
              ...(st["app_url"] ? { app_url: st["app_url"] } : {}),
            },
          },
        }),
      ),
  });
  const connect = useMutation({ mutationFn: () => run(adminConnectBot(), "Bot linked to this app") });
  if (!q.data) return <Loader2 className="mx-auto mt-10 animate-spin" />;
  return (
    <div className="space-y-3">
      <Panel hue="sage" className="p-5">
        <div className="text-[18px] font-extrabold tracking-tight">Bot link</div>
        <p className="mt-1 text-[13px] font-semibold text-ink-soft">
          Points the bot, its menu button and messages at the address you opened this panel from. Press it again after publishing.
        </p>
        <Button className="mt-3 w-full" onClick={() => connect.mutate()} disabled={connect.isPending}>
          {connect.isPending && <Loader2 className="animate-spin" />} Link bot to this app
        </Button>
      </Panel>
      <GlassCard className="space-y-2">
        <div className="text-[16px] font-extrabold">Channels & payments</div>
        {(["community_chat", "community_url", "news_chat", "pay_address", "ad_zone", "app_url"] as const).map((k) => (
          <label key={k} className="block text-[11px] font-bold">
            {k.replace(/_/g, " ")}
            <Input value={st[k] ?? ""} onChange={(e) => setSt({ ...st, [k]: e.target.value })} />
          </label>
        ))}
      </GlassCard>
      <GlassCard className="space-y-2">
        <div className="text-[16px] font-extrabold">Economy</div>
        {ECON_FIELDS.map(([k, label]) => (
          <label key={k} className="block text-[11px] font-bold">
            {label}
            <Input inputMode="decimal" value={econ[k] ?? ""} onChange={(e) => setEcon({ ...econ, [k]: e.target.value })} />
          </label>
        ))}
      </GlassCard>
      <Button size="lg" className="w-full" onClick={() => save.mutate()} disabled={save.isPending}>
        Save settings
      </Button>
    </div>
  );
}
