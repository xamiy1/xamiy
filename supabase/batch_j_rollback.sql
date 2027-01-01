-- Batch J rollback: restore Batch F login throttle, drop push CHECK/cap and email counter.

create or replace function public.bp_login_with_key(p_key text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_key text := public.bp_norm_key(p_key);
  c record;
  e jsonb;
  v_hash text;
  v_matches int := 0;
  v_match_company jsonb;
  v_match_emp jsonb;
  v_match_updated timestamptz;
  v_match_company_id text;
  v_shash text;
  v_fails int := 0;
  v_src_hash text;
  v_src_fails int := 0;
  v_glob_fails int := 0;
  v_headers jsonb;
  v_src text;
begin
  if v_key !~ '^X[A-Z2-9]{15}$' then
    return null;
  end if;
  v_shash := encode(extensions.digest(v_key, 'sha256'), 'hex');
  -- Batch F (obs 31): source + global throttles independent of candidate key
  begin
    v_headers := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  exception when others then
    v_headers := '{}'::jsonb;
  end;
  v_src := nullif(split_part(coalesce(v_headers ->> 'x-forwarded-for', v_headers ->> 'cf-connecting-ip', ''), ',', 1), '');
  if v_src is not null then
    v_src_hash := 'src:' || encode(extensions.digest(v_src, 'sha256'), 'hex');
  end if;
  delete from public.auth_throttle where window_start < now() - interval '2 hours';
  select fails into v_fails from public.auth_throttle where secret_hash = v_shash;
  if v_src_hash is not null then
    select fails into v_src_fails from public.auth_throttle where secret_hash = v_src_hash;
  end if;
  select fails into v_glob_fails from public.auth_throttle where secret_hash = '__global__';
  if coalesce(v_fails, 0) >= 20 or coalesce(v_src_fails, 0) >= 30 or coalesce(v_glob_fails, 0) >= 600 then
    perform pg_sleep(2);
    return null;
  end if;
  for c in select * from public.bp_companies order by updated_at desc loop
    if coalesce(c.data ->> 'salt', '') = '' then
      continue;
    end if;
    v_hash := public.bp_fast_key_hash(c.data ->> 'salt', v_key);
    for e in select value from jsonb_array_elements(coalesce(c.data -> 'employees', '[]'::jsonb)) loop
      if coalesce((e ->> 'active')::boolean, false)
         and not coalesce((e ->> 'noKey')::boolean, false)
         and e ->> 'keyHashFast' = v_hash then
        v_matches := v_matches + 1;
        if v_matches > 1 then
          return null;
        end if;
        v_match_company := c.data;
        v_match_emp := e;
        v_match_updated := c.updated_at;
        v_match_company_id := c.id;
      end if;
    end loop;
  end loop;
  if v_matches <> 1 then
    insert into public.auth_throttle(secret_hash, fails, window_start) values (v_shash, 1, now())
    on conflict (secret_hash) do update set fails = public.auth_throttle.fails + 1;
    if v_src_hash is not null then
      insert into public.auth_throttle(secret_hash, fails, window_start) values (v_src_hash, 1, now())
      on conflict (secret_hash) do update set fails = public.auth_throttle.fails + 1;
    end if;
    insert into public.auth_throttle(secret_hash, fails, window_start) values ('__global__', 1, now())
    on conflict (secret_hash) do update set fails = public.auth_throttle.fails + 1;
    return null;
  end if;
  delete from public.auth_throttle where secret_hash = v_shash;
  if v_src_hash is not null then
    delete from public.auth_throttle where secret_hash = v_src_hash;
  end if;
  perform public.bp_register_member(v_match_company_id, v_match_emp);
  return jsonb_build_object(
    'company', public.bp_member_snapshot(v_match_company, v_match_emp ->> 'id'),
    'employeeId', v_match_emp ->> 'id',
    'serverUpdatedAt', v_match_updated
  );
end;
$function$;

alter table public.push_subscriptions drop constraint if exists push_endpoint_chk;
drop trigger if exists push_subscriptions_cap_trg on public.push_subscriptions;
drop function if exists public.push_subscriptions_cap_guard();
drop function if exists public.email_bump(uuid);
drop table if exists public.email_sends;
