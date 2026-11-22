insert into public.tln_servers(id,name,family,level,tint,unlock,unlock_target,price_gram,rate_per_hour,duration_days)
values (0,'Starter Node',1,1,'#3FB874','free',null,null,0.0004,null) on conflict (id) do nothing;
update public.tln_servers set rate_per_hour = rate_per_hour * 10 where id > 0;
insert into public.tln_config(key,value) values ('economy','{}'::jsonb) on conflict do nothing;
update public.tln_config set value = value || '{"invite_instant":0.002}'::jsonb where key='economy';
insert into public.tln_owned_servers(tg_id,server_id,source)
select p.tg_id,0,'free' from public.tln_players p
where not exists (select 1 from public.tln_owned_servers o where o.tg_id=p.tg_id and o.server_id=0);

create or replace function public.tln_register(_tg bigint, _username text, _first text, _last text, _photo text, _lang text, _ref bigint)
returns jsonb language plpgsql set search_path = public as $$
declare is_new boolean := false; valid_ref bigint := null; bonus numeric := public.tln_econ('invite_instant', 0.002);
begin
  if not exists (select 1 from public.tln_players where tg_id = _tg) then
    if _ref is not null and _ref <> _tg and exists (select 1 from public.tln_players where tg_id = _ref) then valid_ref := _ref; end if;
    insert into public.tln_players(tg_id, username, first_name, last_name, photo_url, lang, referrer_id)
    values (_tg, _username, _first, _last, _photo, _lang, valid_ref) on conflict (tg_id) do nothing;
    if found then
      is_new := true;
      insert into public.tln_owned_crew(tg_id, crew_id) values (_tg, 'pip') on conflict do nothing;
      insert into public.tln_owned_servers(tg_id, server_id, source) values (_tg, 0, 'free');
      if valid_ref is not null then
        update public.tln_players set invites = invites + 1, ref_earned = ref_earned + bonus where tg_id = valid_ref;
        perform public.tln_credit(valid_ref, bonus, 'invite_instant', _tg::text);
      end if;
    end if;
  end if;
  update public.tln_players set username = _username, first_name = coalesce(_first, first_name), last_name = _last,
    photo_url = coalesce(_photo, photo_url), lang = coalesce(_lang, lang), last_seen_at = now(), bot_blocked = false
  where tg_id = _tg;
  return jsonb_build_object('is_new', is_new, 'referrer_id', valid_ref);
end $$;
revoke all on function public.tln_register(bigint,text,text,text,text,text,bigint) from public, anon, authenticated;
grant execute on function public.tln_register(bigint,text,text,text,text,text,bigint) to service_role;