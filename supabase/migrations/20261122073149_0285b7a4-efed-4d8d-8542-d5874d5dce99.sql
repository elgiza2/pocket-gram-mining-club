create or replace function public.tln_today()
returns date language sql stable set search_path = public as $$ select (now() at time zone 'utc')::date $$;
revoke all on function public.tln_today() from public, anon, authenticated;
grant execute on function public.tln_today() to service_role;

create index if not exists tln_gift_claims_tg_idx on public.tln_gift_claims(tg_id);
create index if not exists tln_owned_crew_crew_idx on public.tln_owned_crew(crew_id);
create index if not exists tln_owned_servers_server_idx on public.tln_owned_servers(server_id);
create index if not exists tln_task_claims_task_idx on public.tln_task_claims(task_id);
create index if not exists tln_withdrawals_tg_idx on public.tln_withdrawals(tg_id);
