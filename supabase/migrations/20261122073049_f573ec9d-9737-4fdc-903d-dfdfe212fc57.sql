-- TALON mining game schema (all access goes through the server with the service role)

create table public.tln_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.tln_players (
  tg_id bigint primary key,
  username text,
  first_name text,
  last_name text,
  photo_url text,
  lang text,
  referrer_id bigint references public.tln_players(tg_id) on delete set null,
  balance numeric(24,9) not null default 0,
  mined_total numeric(24,9) not null default 0,
  ref_earned numeric(24,9) not null default 0,
  last_claim_at timestamptz not null default now(),
  storage_hours int not null default 2,
  ads_total int not null default 0,
  ads_today int not null default 0,
  ads_day date not null default (now() at time zone 'utc')::date,
  last_ad_at timestamptz,
  turbo_stacks int not null default 0,
  turbo_until timestamptz,
  pass_until timestamptz,
  crew_id text not null default 'pip',
  invites int not null default 0,
  active_invites int not null default 0,
  ref_activated boolean not null default false,
  gram_spent numeric(18,4) not null default 0,
  streak int not null default 0,
  last_checkin date,
  community_joined boolean not null default false,
  wallet text,
  bot_blocked boolean not null default false,
  banned boolean not null default false,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index tln_players_referrer_idx on public.tln_players(referrer_id);
create index tln_players_created_idx on public.tln_players(created_at);

create table public.tln_servers (
  id int primary key,
  name text not null,
  family int not null,
  level int not null,
  tint text not null,
  unlock text not null default 'paid',
  unlock_target int,
  price_gram numeric(18,4),
  rate_per_hour numeric(24,9) not null,
  duration_days int,
  active boolean not null default true
);

create table public.tln_owned_servers (
  id uuid primary key default gen_random_uuid(),
  tg_id bigint not null references public.tln_players(tg_id) on delete cascade,
  server_id int not null references public.tln_servers(id),
  acquired_at timestamptz not null default now(),
  expires_at timestamptz,
  source text not null default 'paid'
);
create index tln_owned_servers_tg_idx on public.tln_owned_servers(tg_id);

create table public.tln_crew (
  id text primary key,
  name text not null,
  tagline text not null default '',
  bonus numeric(6,3) not null default 0,
  unlock text not null default 'paid',
  target int,
  price_gram numeric(18,4),
  image text not null,
  sort int not null default 0
);

create table public.tln_owned_crew (
  tg_id bigint not null references public.tln_players(tg_id) on delete cascade,
  crew_id text not null references public.tln_crew(id),
  acquired_at timestamptz not null default now(),
  primary key (tg_id, crew_id)
);

create table public.tln_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  kind text not null default 'link',
  url text,
  chat text,
  target int not null default 0,
  reward numeric(24,9) not null default 0,
  image_url text,
  icon text not null default 'message',
  active boolean not null default true,
  sort int not null default 100,
  created_by bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.tln_task_claims (
  tg_id bigint not null references public.tln_players(tg_id) on delete cascade,
  task_id uuid not null references public.tln_tasks(id) on delete cascade,
  period text not null default 'once',
  reward numeric(24,9) not null default 0,
  claimed_at timestamptz not null default now(),
  primary key (tg_id, task_id, period)
);

create table public.tln_payments (
  id uuid primary key default gen_random_uuid(),
  tg_id bigint not null references public.tln_players(tg_id) on delete cascade,
  kind text not null,
  item text,
  amount_gram numeric(18,4) not null,
  memo text not null unique,
  status text not null default 'pending',
  tx_hash text unique,
  sender text,
  notified boolean not null default false,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index tln_payments_status_idx on public.tln_payments(status, created_at);
create index tln_payments_tg_idx on public.tln_payments(tg_id);

create table public.tln_withdrawals (
  id uuid primary key default gen_random_uuid(),
  tg_id bigint not null references public.tln_players(tg_id) on delete cascade,
  amount numeric(24,9) not null,
  address text not null,
  fee_payment_id uuid not null unique references public.tln_payments(id),
  status text not null default 'pending',
  tx_hash text,
  note text,
  processed_by text,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create index tln_withdrawals_status_idx on public.tln_withdrawals(status, created_at);

create table public.tln_ledger (
  id bigserial primary key,
  tg_id bigint not null,
  amount numeric(24,9) not null,
  reason text not null,
  ref text,
  created_at timestamptz not null default now()
);
create index tln_ledger_tg_idx on public.tln_ledger(tg_id, created_at desc);

create table public.tln_admins (
  username text primary key,
  role text not null default 'tasks',
  added_by text,
  created_at timestamptz not null default now()
);

create table public.tln_gifts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  amount numeric(24,9) not null,
  expires_at timestamptz not null,
  claims int not null default 0,
  created_at timestamptz not null default now()
);

create table public.tln_gift_claims (
  gift_id uuid not null references public.tln_gifts(id) on delete cascade,
  tg_id bigint not null references public.tln_players(tg_id) on delete cascade,
  claimed_at timestamptz not null default now(),
  primary key (gift_id, tg_id)
);

create table public.tln_jobs (
  id uuid primary key default gen_random_uuid(),
  slot_key text not null unique,
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  cursor bigint not null default 0,
  status text not null default 'pending',
  sent int not null default 0,
  failed int not null default 0,
  error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index tln_jobs_status_idx on public.tln_jobs(status, created_at);

-- Grants: server-only access
grant all on public.tln_config, public.tln_players, public.tln_servers, public.tln_owned_servers,
  public.tln_crew, public.tln_owned_crew, public.tln_tasks, public.tln_task_claims, public.tln_payments,
  public.tln_withdrawals, public.tln_ledger, public.tln_admins, public.tln_gifts, public.tln_gift_claims,
  public.tln_jobs to service_role;
grant usage, select on sequence public.tln_ledger_id_seq to service_role;

alter table public.tln_config enable row level security;
alter table public.tln_players enable row level security;
alter table public.tln_servers enable row level security;
alter table public.tln_owned_servers enable row level security;
alter table public.tln_crew enable row level security;
alter table public.tln_owned_crew enable row level security;
alter table public.tln_tasks enable row level security;
alter table public.tln_task_claims enable row level security;
alter table public.tln_payments enable row level security;
alter table public.tln_withdrawals enable row level security;
alter table public.tln_ledger enable row level security;
alter table public.tln_admins enable row level security;
alter table public.tln_gifts enable row level security;
alter table public.tln_gift_claims enable row level security;
alter table public.tln_jobs enable row level security;
-- No policies on purpose: only the service role (server code) reads and writes these tables.

-- ---------- Helpers ----------
create or replace function public.tln_econ(k text, d numeric)
returns numeric language sql stable set search_path = public as $$
  select coalesce((select (value->>k)::numeric from public.tln_config where key = 'economy'), d)
$$;

create or replace function public.tln_today()
returns date language sql stable as $$ select (now() at time zone 'utc')::date $$;

create or replace function public.tln_mult(p public.tln_players)
returns numeric language sql stable set search_path = public as $$
  select (1
      + coalesce((select c.bonus from public.tln_crew c where c.id = p.crew_id), 0)
      + case when p.turbo_until > now() then p.turbo_stacks * public.tln_econ('turbo_step', 0.10) else 0 end)
    * case when p.pass_until > now() then 2 else 1 end
$$;

create or replace function public.tln_pending_for(_tg bigint)
returns numeric language plpgsql stable set search_path = public as $$
declare p public.tln_players; w_start timestamptz; total numeric := 0;
begin
  select * into p from public.tln_players where tg_id = _tg;
  if not found then return 0; end if;
  w_start := greatest(p.last_claim_at, now() - make_interval(hours => p.storage_hours));
  select coalesce(sum(s.rate_per_hour * greatest(0, extract(epoch from (
            least(now(), coalesce(o.expires_at, now())) - greatest(w_start, o.acquired_at)))) / 3600.0), 0)
    into total
    from public.tln_owned_servers o join public.tln_servers s on s.id = o.server_id
   where o.tg_id = _tg;
  return round(total * public.tln_mult(p), 9);
end $$;

create or replace function public.tln_credit(_tg bigint, _amt numeric, _reason text, _ref text default null)
returns void language plpgsql set search_path = public as $$
begin
  if _amt is null or _amt = 0 then return; end if;
  update public.tln_players set balance = balance + _amt where tg_id = _tg;
  insert into public.tln_ledger(tg_id, amount, reason, ref) values (_tg, _amt, _reason, _ref);
end $$;

create or replace function public.tln_pay_upline(_tg bigint, _amt numeric, _l1 numeric, _l2 numeric, _reason text)
returns void language plpgsql set search_path = public as $$
declare r1 bigint; r2 bigint; c numeric;
begin
  select referrer_id into r1 from public.tln_players where tg_id = _tg;
  if r1 is null then return; end if;
  c := round(_amt * _l1, 9);
  if c > 0 then
    update public.tln_players set ref_earned = ref_earned + c where tg_id = r1;
    perform public.tln_credit(r1, c, _reason || '_l1', _tg::text);
  end if;
  select referrer_id into r2 from public.tln_players where tg_id = r1;
  if r2 is null then return; end if;
  c := round(_amt * _l2, 9);
  if c > 0 then
    update public.tln_players set ref_earned = ref_earned + c where tg_id = r2;
    perform public.tln_credit(r2, c, _reason || '_l2', _tg::text);
  end if;
end $$;

-- ---------- Player ----------
create or replace function public.tln_register(_tg bigint, _username text, _first text, _last text, _photo text, _lang text, _ref bigint)
returns jsonb language plpgsql set search_path = public as $$
declare is_new boolean := false; valid_ref bigint := null;
begin
  if not exists (select 1 from public.tln_players where tg_id = _tg) then
    if _ref is not null and _ref <> _tg and exists (select 1 from public.tln_players where tg_id = _ref) then
      valid_ref := _ref;
    end if;
    insert into public.tln_players(tg_id, username, first_name, last_name, photo_url, lang, referrer_id)
    values (_tg, _username, _first, _last, _photo, _lang, valid_ref)
    on conflict (tg_id) do nothing;
    if found then
      is_new := true;
      insert into public.tln_owned_crew(tg_id, crew_id) values (_tg, 'pip') on conflict do nothing;
      if valid_ref is not null then
        update public.tln_players set invites = invites + 1 where tg_id = valid_ref;
      end if;
    end if;
  end if;
  update public.tln_players
     set username = _username, first_name = coalesce(_first, first_name), last_name = _last,
         photo_url = coalesce(_photo, photo_url), lang = coalesce(_lang, lang),
         last_seen_at = now(), bot_blocked = false
   where tg_id = _tg;
  return jsonb_build_object('is_new', is_new, 'referrer_id', valid_ref);
end $$;

-- ---------- Mining ----------
create or replace function public.tln_claim(_tg bigint)
returns jsonb language plpgsql set search_path = public as $$
declare p public.tln_players; amt numeric;
begin
  select * into p from public.tln_players where tg_id = _tg for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_player'); end if;
  if p.banned then return jsonb_build_object('ok', false, 'error', 'banned'); end if;
  amt := public.tln_pending_for(_tg);
  if amt <= 0 then return jsonb_build_object('ok', false, 'error', 'nothing_to_claim'); end if;
  update public.tln_players set mined_total = mined_total + amt, last_claim_at = now() where tg_id = _tg;
  perform public.tln_credit(_tg, amt, 'mining');
  perform public.tln_pay_upline(_tg, amt, public.tln_econ('ref_mine_l1', 0.15), public.tln_econ('ref_mine_l2', 0.05), 'ref_mining');
  return jsonb_build_object('ok', true, 'amount', amt);
end $$;

-- ---------- Ads ----------
create or replace function public.tln_ad_view(_tg bigint)
returns jsonb language plpgsql set search_path = public as $$
declare p public.tln_players; today date := public.tln_today(); new_today int; stacks int;
  cooldown numeric := public.tln_econ('ad_cooldown_sec', 8);
  srv public.tln_servers; unlocked_ad boolean := false; unlocked_inv boolean := false; ref public.tln_players;
begin
  select * into p from public.tln_players where tg_id = _tg for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_player'); end if;
  if p.banned then return jsonb_build_object('ok', false, 'error', 'banned'); end if;
  if p.last_ad_at is not null and p.last_ad_at > now() - make_interval(secs => cooldown) then
    return jsonb_build_object('ok', false, 'error', 'cooldown',
      'wait', ceil(extract(epoch from (p.last_ad_at + make_interval(secs => cooldown) - now()))));
  end if;
  new_today := case when p.ads_day = today then p.ads_today + 1 else 1 end;
  stacks := case when p.turbo_until > now()
                 then least(p.turbo_stacks + 1, public.tln_econ('turbo_max', 20)::int) else 1 end;
  update public.tln_players
     set ads_total = ads_total + 1, ads_today = new_today, ads_day = today, last_ad_at = now(),
         turbo_stacks = stacks,
         turbo_until = now() + make_interval(mins => public.tln_econ('turbo_minutes', 30)::int)
   where tg_id = _tg;

  -- free server for ads
  select * into srv from public.tln_servers where unlock = 'ads' and active order by id limit 1;
  if found and p.ads_total + 1 >= srv.unlock_target
     and not exists (select 1 from public.tln_owned_servers where tg_id = _tg and server_id = srv.id) then
    insert into public.tln_owned_servers(tg_id, server_id, source) values (_tg, srv.id, 'ads');
    unlocked_ad := true;
  end if;

  -- referral activation
  if not p.ref_activated and p.referrer_id is not null
     and p.ads_total + 1 >= public.tln_econ('invite_activation_ads', 10) then
    update public.tln_players set ref_activated = true where tg_id = _tg;
    update public.tln_players set active_invites = active_invites + 1 where tg_id = p.referrer_id
      returning * into ref;
    perform public.tln_credit(p.referrer_id, public.tln_econ('invite_bonus', 0.004), 'invite_bonus', _tg::text);
    update public.tln_players set ref_earned = ref_earned + public.tln_econ('invite_bonus', 0.004) where tg_id = p.referrer_id;
    select * into srv from public.tln_servers where unlock = 'invites' and active order by id limit 1;
    if found and ref.active_invites >= srv.unlock_target
       and not exists (select 1 from public.tln_owned_servers where tg_id = p.referrer_id and server_id = srv.id) then
      insert into public.tln_owned_servers(tg_id, server_id, source) values (p.referrer_id, srv.id, 'invites');
      unlocked_inv := true;
    end if;
  end if;

  return jsonb_build_object('ok', true, 'ads_today', new_today, 'ads_total', p.ads_total + 1,
    'turbo_stacks', stacks, 'unlocked_server', unlocked_ad, 'referrer_unlocked', unlocked_inv,
    'referrer_id', case when unlocked_inv then p.referrer_id else null end);
end $$;

-- ---------- Check-in ----------
create or replace function public.tln_checkin(_tg bigint)
returns jsonb language plpgsql set search_path = public as $$
declare p public.tln_players; today date := public.tln_today(); s int; amt numeric;
begin
  select * into p from public.tln_players where tg_id = _tg for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_player'); end if;
  if p.last_checkin = today then return jsonb_build_object('ok', false, 'error', 'already'); end if;
  s := case when p.last_checkin = today - 1 then p.streak + 1 else 1 end;
  amt := round(public.tln_econ('checkin_base', 0.0003) * least(s, 7), 9);
  update public.tln_players set streak = s, last_checkin = today where tg_id = _tg;
  perform public.tln_credit(_tg, amt, 'checkin');
  return jsonb_build_object('ok', true, 'amount', amt, 'streak', s);
end $$;

-- ---------- Tasks ----------
create or replace function public.tln_claim_task(_tg bigint, _task uuid)
returns jsonb language plpgsql set search_path = public as $$
declare p public.tln_players; t public.tln_tasks; per text := 'once'; today date := public.tln_today(); okc boolean := false;
begin
  select * into p from public.tln_players where tg_id = _tg for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_player'); end if;
  select * into t from public.tln_tasks where id = _task and active;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_task'); end if;
  if t.kind = 'ads_daily' then
    per := today::text;
    okc := (p.ads_day = today and p.ads_today >= t.target);
  elsif t.kind = 'ads_total' then okc := p.ads_total >= t.target;
  elsif t.kind = 'invites' then okc := p.active_invites >= t.target;
  elsif t.kind = 'community' then okc := p.community_joined;
  elsif t.kind = 'link' then okc := true;
  end if;
  if not okc then return jsonb_build_object('ok', false, 'error', 'not_ready'); end if;
  insert into public.tln_task_claims(tg_id, task_id, period, reward) values (_tg, _task, per, t.reward)
  on conflict do nothing;
  if not found then return jsonb_build_object('ok', false, 'error', 'already'); end if;
  perform public.tln_credit(_tg, t.reward, 'task', _task::text);
  return jsonb_build_object('ok', true, 'amount', t.reward);
end $$;

-- ---------- Crew ----------
create or replace function public.tln_select_crew(_tg bigint, _crew text)
returns jsonb language plpgsql set search_path = public as $$
declare p public.tln_players; c public.tln_crew; owned boolean;
begin
  select * into p from public.tln_players where tg_id = _tg for update;
  select * into c from public.tln_crew where id = _crew;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_crew'); end if;
  owned := exists (select 1 from public.tln_owned_crew where tg_id = _tg and crew_id = _crew);
  if not owned then
    if (c.unlock = 'free')
       or (c.unlock = 'ads' and p.ads_total >= c.target)
       or (c.unlock = 'invites' and p.active_invites >= c.target) then
      insert into public.tln_owned_crew(tg_id, crew_id) values (_tg, _crew) on conflict do nothing;
    else
      return jsonb_build_object('ok', false, 'error', 'locked');
    end if;
  end if;
  update public.tln_players set crew_id = _crew where tg_id = _tg;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- Payments ----------
create or replace function public.tln_fulfill_payment(_pid uuid, _tx text, _sender text)
returns jsonb language plpgsql set search_path = public as $$
declare pay public.tln_payments; srv public.tln_servers; talon numeric;
begin
  select * into pay from public.tln_payments where id = _pid for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_payment'); end if;
  if pay.status = 'paid' then return jsonb_build_object('ok', true, 'already', true, 'tg_id', pay.tg_id, 'kind', pay.kind); end if;
  update public.tln_payments set status = 'paid', tx_hash = _tx, sender = _sender, paid_at = now() where id = _pid;

  if pay.kind in ('server', 'flash') then
    select * into srv from public.tln_servers where id = pay.item::int;
    insert into public.tln_owned_servers(tg_id, server_id, expires_at, source)
    values (pay.tg_id, srv.id, case when srv.duration_days is null then null else now() + make_interval(days => srv.duration_days) end, pay.kind);
  elsif pay.kind = 'crew' then
    insert into public.tln_owned_crew(tg_id, crew_id) values (pay.tg_id, pay.item) on conflict do nothing;
    update public.tln_players set crew_id = pay.item where tg_id = pay.tg_id;
  elsif pay.kind = 'pass' then
    update public.tln_players set pass_until = greatest(coalesce(pass_until, now()), now()) + interval '24 hours' where tg_id = pay.tg_id;
  elsif pay.kind = 'storage' then
    update public.tln_players set storage_hours = greatest(storage_hours, pay.item::int) where tg_id = pay.tg_id;
  end if;

  update public.tln_players set gram_spent = gram_spent + pay.amount_gram where tg_id = pay.tg_id;
  if pay.kind <> 'withdraw_fee' then
    talon := pay.amount_gram * public.tln_econ('talon_per_gram', 0.4167);
    perform public.tln_pay_upline(pay.tg_id, talon, public.tln_econ('ref_buy_l1', 0.10), public.tln_econ('ref_buy_l2', 0.03), 'ref_purchase');
  end if;
  return jsonb_build_object('ok', true, 'tg_id', pay.tg_id, 'kind', pay.kind, 'item', pay.item, 'amount_gram', pay.amount_gram);
end $$;

-- ---------- Withdrawals ----------
create or replace function public.tln_request_withdraw(_tg bigint, _amount numeric, _address text, _fee uuid)
returns jsonb language plpgsql set search_path = public as $$
declare p public.tln_players; f public.tln_payments; wid uuid;
begin
  select * into p from public.tln_players where tg_id = _tg for update;
  if not found or p.banned then return jsonb_build_object('ok', false, 'error', 'blocked'); end if;
  if _amount < public.tln_econ('withdraw_min', 1) then return jsonb_build_object('ok', false, 'error', 'below_min'); end if;
  if p.balance < _amount then return jsonb_build_object('ok', false, 'error', 'insufficient'); end if;
  if not p.community_joined then return jsonb_build_object('ok', false, 'error', 'join_community'); end if;
  if not (p.invites >= 1 or p.ads_total >= public.tln_econ('withdraw_ads_alt', 25)) then
    return jsonb_build_object('ok', false, 'error', 'need_ref_or_ads');
  end if;
  select * into f from public.tln_payments where id = _fee and tg_id = _tg and kind = 'withdraw_fee' and status = 'paid';
  if not found then return jsonb_build_object('ok', false, 'error', 'fee_unpaid'); end if;
  if exists (select 1 from public.tln_withdrawals where fee_payment_id = _fee) then
    return jsonb_build_object('ok', false, 'error', 'fee_used');
  end if;
  insert into public.tln_withdrawals(tg_id, amount, address, fee_payment_id) values (_tg, _amount, _address, _fee) returning id into wid;
  update public.tln_players set wallet = _address where tg_id = _tg;
  perform public.tln_credit(_tg, -_amount, 'withdraw', wid::text);
  return jsonb_build_object('ok', true, 'id', wid);
end $$;

create or replace function public.tln_process_withdraw(_id uuid, _approve boolean, _tx text, _by text)
returns jsonb language plpgsql set search_path = public as $$
declare w public.tln_withdrawals;
begin
  select * into w from public.tln_withdrawals where id = _id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if w.status <> 'pending' then return jsonb_build_object('ok', false, 'error', 'processed'); end if;
  if _approve then
    update public.tln_withdrawals set status = 'paid', tx_hash = _tx, processed_by = _by, processed_at = now() where id = _id;
  else
    update public.tln_withdrawals set status = 'rejected', note = _tx, processed_by = _by, processed_at = now() where id = _id;
    perform public.tln_credit(w.tg_id, w.amount, 'withdraw_refund', _id::text);
  end if;
  return jsonb_build_object('ok', true, 'tg_id', w.tg_id, 'amount', w.amount);
end $$;

-- ---------- Gifts ----------
create or replace function public.tln_claim_gift(_gift uuid, _tg bigint)
returns jsonb language plpgsql set search_path = public as $$
declare g public.tln_gifts;
begin
  select * into g from public.tln_gifts where id = _gift;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_gift'); end if;
  if g.expires_at < now() then return jsonb_build_object('ok', false, 'error', 'expired'); end if;
  if not exists (select 1 from public.tln_players where tg_id = _tg) then
    return jsonb_build_object('ok', false, 'error', 'no_player');
  end if;
  insert into public.tln_gift_claims(gift_id, tg_id) values (_gift, _tg) on conflict do nothing;
  if not found then return jsonb_build_object('ok', false, 'error', 'already'); end if;
  update public.tln_gifts set claims = claims + 1 where id = _gift;
  perform public.tln_credit(_tg, g.amount, 'gift', _gift::text);
  return jsonb_build_object('ok', true, 'amount', g.amount);
end $$;

-- ---------- Stats ----------
create or replace function public.tln_stats()
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'players', (select count(*) from public.tln_players),
    'new_today', (select count(*) from public.tln_players where created_at >= public.tln_today()),
    'active_today', (select count(*) from public.tln_players where last_seen_at >= public.tln_today()),
    'ads_today', (select coalesce(sum(ads_today), 0) from public.tln_players where ads_day = public.tln_today()),
    'ads_total', (select coalesce(sum(ads_total), 0) from public.tln_players),
    'gram_today', (select coalesce(sum(amount_gram), 0) from public.tln_payments where status = 'paid' and paid_at >= public.tln_today()),
    'payments_today', (select count(*) from public.tln_payments where status = 'paid' and paid_at >= public.tln_today()),
    'gram_total', (select coalesce(sum(amount_gram), 0) from public.tln_payments where status = 'paid'),
    'payers', (select count(distinct tg_id) from public.tln_payments where status = 'paid'),
    'withdraw_pending', (select count(*) from public.tln_withdrawals where status = 'pending'),
    'withdraw_pending_sum', (select coalesce(sum(amount), 0) from public.tln_withdrawals where status = 'pending'),
    'withdraw_paid_sum', (select coalesce(sum(amount), 0) from public.tln_withdrawals where status = 'paid'),
    'balances', (select coalesce(sum(balance), 0) from public.tln_players),
    'servers_active', (select count(*) from public.tln_owned_servers where expires_at is null or expires_at > now())
  )
$$;

-- Lock all game functions to the service role
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'tln\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;
end $$;

-- ---------- Seed: economy ----------
insert into public.tln_config(key, value) values
('economy', '{
  "talon_per_gram": 0.4167,
  "ref_mine_l1": 0.15, "ref_mine_l2": 0.05,
  "ref_buy_l1": 0.10, "ref_buy_l2": 0.03,
  "invite_bonus": 0.004, "invite_activation_ads": 10,
  "turbo_step": 0.10, "turbo_max": 20, "turbo_minutes": 30,
  "ad_cooldown_sec": 8,
  "checkin_base": 0.0003,
  "withdraw_min": 1, "withdraw_fee_gram": 0.05, "withdraw_ads_alt": 25,
  "pass_price_gram": 0.15, "flash_discount": 0.35,
  "daily_gift": 0.0008
}'::jsonb),
('settings', '{
  "community_chat": "@teslaiio",
  "community_url": "https://t.me/teslaiio",
  "news_chat": "@teslaiio",
  "pay_address": "UQAp1QxnLJ2z44IooUovvtVShw7hJBEdxCRV3RlbCYC3D8qj",
  "ad_zone": "12319491"
}'::jsonb)
on conflict (key) do nothing;

-- ---------- Seed: 90 servers ----------
with fam(f, fname) as (values
  (1,'Ember Box'),(2,'Volt Cell'),(3,'Stack Rack'),(4,'Prism Core'),(5,'Turbo Fan'),
  (6,'Deep Rig'),(7,'Comet'),(8,'Orbit'),(9,'Crown Vault')),
lvl(l, roman, tint) as (values
  (1,'I','#F2772F'),(2,'II','#E9C22E'),(3,'III','#3FB874'),(4,'IV','#C564C4'),(5,'V','#3D8BFD'),
  (6,'VI','#E5484D'),(7,'VII','#14B8A6'),(8,'VIII','#F59E0B'),(9,'IX','#EC6FA8'),(10,'X','#2B2B2A')),
g as (
  select (f-1)*10 + l as id, fname || ' ' || roman as name, f, l, tint from fam cross join lvl
)
insert into public.tln_servers(id, name, family, level, tint, unlock, unlock_target, price_gram, rate_per_hour, duration_days)
select id,
  case when id = 1 then 'Ad Node' when id = 2 then 'Friend Node' else name end,
  f, l, tint,
  case when id = 1 then 'ads' when id = 2 then 'invites' else 'paid' end,
  case when id = 1 then 300 when id = 2 then 50 else null end,
  case when id <= 2 then null else round((0.2 * power(1.075, id - 3))::numeric, 2) end,
  case when id = 1 then 0.00004
       when id = 2 then 0.0004
       else round((0.2 * power(1.075, id - 3) * (1.05 + 0.25 * (id - 3) / 87.0) * 0.4167 / 720.0)::numeric, 9) end,
  case when id <= 2 then null else 30 end
from g
on conflict (id) do nothing;

-- ---------- Seed: crew ----------
insert into public.tln_crew(id, name, tagline, bonus, unlock, target, price_gram, image, sort) values
('pip', 'Pip', 'Your first miner. Always on shift.', 0, 'free', null, null, '/game/crew-pip.webp', 1),
('volt', 'Volt', 'Charged by every ad you watch.', 0.10, 'ads', 1000, null, '/game/crew-volt.webp', 2),
('mira', 'Mira', 'Grows stronger with friends.', 0.20, 'invites', 10, null, '/game/crew-mira.webp', 3),
('rex', 'Rex', 'Jetpack-powered hashrate.', 0.40, 'paid', null, 3, '/game/crew-rex.webp', 4),
('zenith', 'Zenith', 'Doubles everything it touches.', 1.00, 'paid', null, 10, '/game/crew-zenith.webp', 5)
on conflict (id) do nothing;

-- ---------- Seed: tasks ----------
insert into public.tln_tasks(title, description, kind, target, reward, icon, sort) values
('Watch 10 ads', 'Daily ad quest', 'ads_daily', 10, 0.0004, 'browse', 10),
('Watch 25 ads', 'Daily ad quest', 'ads_daily', 25, 0.0008, 'browse', 11),
('Watch 50 ads', 'Daily ad quest', 'ads_daily', 50, 0.0015, 'browse', 12),
('Watch 100 ads', 'Daily ad quest', 'ads_daily', 100, 0.003, 'browse', 13),
('Watch 200 ads', 'Daily ad quest', 'ads_daily', 200, 0.006, 'browse', 14),
('Watch 300 ads', 'Daily ad quest', 'ads_daily', 300, 0.009, 'browse', 15),
('Watch 500 ads', 'Daily ad quest', 'ads_daily', 500, 0.015, 'browse', 16),
('Watch 750 ads', 'Daily ad quest', 'ads_daily', 750, 0.022, 'browse', 17),
('Watch 1,000 ads', 'Daily legend quest', 'ads_daily', 1000, 0.035, 'browse', 18),
('Join the TALON community', 'Join our Telegram channel', 'community', 0, 0.003, 'message', 1),
('Invite 1 friend', 'Verified when they watch 10 ads', 'invites', 1, 0.01, 'globe', 30),
('Invite 3 friends', 'Verified when they watch 10 ads', 'invites', 3, 0.03, 'globe', 31),
('Invite 5 friends', 'Verified when they watch 10 ads', 'invites', 5, 0.06, 'globe', 32),
('Invite 10 friends', 'Verified when they watch 10 ads', 'invites', 10, 0.15, 'globe', 33),
('Invite 25 friends', 'Verified when they watch 10 ads', 'invites', 25, 0.4, 'globe', 34),
('Invite 50 friends', 'Unlocks the Friend Node too', 'invites', 50, 1.0, 'globe', 35),
('Invite 100 friends', 'Verified when they watch 10 ads', 'invites', 100, 2.2, 'globe', 36),
('Invite 250 friends', 'Verified when they watch 10 ads', 'invites', 250, 6, 'globe', 37),
('Invite 500 friends', 'Verified when they watch 10 ads', 'invites', 500, 13, 'globe', 38),
('Watch 100 ads total', 'Lifetime milestone', 'ads_total', 100, 0.002, 'coin', 50),
('Watch 500 ads total', 'Lifetime milestone', 'ads_total', 500, 0.008, 'coin', 51),
('Watch 1,000 ads total', 'Lifetime milestone', 'ads_total', 1000, 0.015, 'coin', 52),
('Watch 2,500 ads total', 'Lifetime milestone', 'ads_total', 2500, 0.04, 'coin', 53),
('Watch 5,000 ads total', 'Lifetime milestone', 'ads_total', 5000, 0.08, 'coin', 54),
('Watch 10,000 ads total', 'Lifetime milestone', 'ads_total', 10000, 0.18, 'coin', 55);
update public.tln_tasks set chat = '@teslaiio', url = 'https://t.me/teslaiio' where kind = 'community';

insert into public.tln_admins(username, role, added_by) values ('eigiza', 'owner', 'system'), ('torker', 'owner', 'system')
on conflict (username) do nothing;
