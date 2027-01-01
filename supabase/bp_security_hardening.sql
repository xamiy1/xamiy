-- XAMİY BP security hardening (audit batch A: findings 14, 15, 16) — 2026-12-22
-- Applied live as migration "bp_security_hardening_batch_a".
-- Rollback: supabase/bp_security_rollback.sql restores the exact pre-batch definitions.
--
-- 15) bp_member_snapshot now strips whSecret / apiTokenHash at EVERY nesting level
--     (new recursive helper bp_strip_secrets), so member snapshots never carry
--     integration secrets. Owner sessions are unaffected (they read their own row).
-- 14) bp_sync_member_company_core: employees absent from the client payload are
--     preserved from the server copy instead of being dropped; payload changes to
--     OTHER employees' records are ignored (only the caller's own non-protected
--     fields are merged); whSecret/apiTokenHash join the server-restored top-level
--     field list so members cannot overwrite them.
-- 16) bp_login_with_key / bp_sync_member_company now also require noKey=false
--     (previously a noKey employee with a stored key hash could still sign in).
--     The live auth_throttle rate limiting in bp_login_with_key is unchanged.

create or replace function public.bp_strip_secrets(p jsonb)
returns jsonb
language plpgsql
immutable
as $$
declare
  v_type text := jsonb_typeof(p);
  k text;
  v jsonb;
  el jsonb;
  v_out jsonb := '{}'::jsonb;
  v_arr jsonb := '[]'::jsonb;
begin
  if v_type = 'object' then
    for k, v in select * from jsonb_each(p) loop
      if k in ('whSecret', 'apiTokenHash') then
        continue;
      end if;
      v_out := jsonb_set(v_out, array[k], public.bp_strip_secrets(v), true);
    end loop;
    return v_out;
  elsif v_type = 'array' then
    for el in select value from jsonb_array_elements(p) loop
      v_arr := v_arr || jsonb_build_array(public.bp_strip_secrets(el));
    end loop;
    return v_arr;
  else
    return p;
  end if;
end;
$$;

revoke all on function public.bp_strip_secrets(jsonb) from public, anon, authenticated;

create or replace function public.bp_member_snapshot(p_company jsonb, p_employee_id text)
returns jsonb language plpgsql stable as $$
declare
  v_company jsonb := coalesce(p_company, '{}'::jsonb);
  v_employees jsonb;
begin
  v_company := v_company - 'codeHash';
  select coalesce(jsonb_agg(
    case
      when e ->> 'id' = p_employee_id then e - 'sealed' - 'keyHashFast' - 'keyHashGlobal'
      else e - 'sealed' - 'keyHash' - 'keyHashFast' - 'keyHashGlobal' - 'email'
    end
    order by ord), '[]'::jsonb)
  into v_employees
  from jsonb_array_elements(coalesce(v_company -> 'employees', '[]'::jsonb)) with ordinality as t(e, ord);
  return public.bp_strip_secrets(jsonb_set(v_company, '{employees}', v_employees, true));
end;
$$;

create or replace function public.bp_login_with_key(p_key text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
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
begin
  if v_key !~ '^X[A-Z2-9]{15}$' then
    return null;
  end if;
  v_shash := encode(extensions.digest(v_key, 'sha256'), 'hex');
  delete from public.auth_throttle where window_start < now() - interval '2 hours';
  select fails into v_fails from public.auth_throttle where secret_hash = v_shash;
  if coalesce(v_fails, 0) >= 20 then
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
    return null;
  end if;
  delete from public.auth_throttle where secret_hash = v_shash;
  perform public.bp_register_member(v_match_company_id, v_match_emp);
  return jsonb_build_object(
    'company', public.bp_member_snapshot(v_match_company, v_match_emp ->> 'id'),
    'employeeId', v_match_emp ->> 'id',
    'serverUpdatedAt', v_match_updated
  );
end;
$$;

create or replace function public.bp_sync_member_company_core(
  p_company_id text,
  p_employee_id text,
  p_data jsonb,
  p_base_updated_at timestamptz
)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  cur record;
  emp jsonb;
  srv_emp jsonb;
  caller_emp jsonb;
  merged jsonb;
  merged_emp jsonb;
  merged_employees jsonb := '[]'::jsonb;
  k text;
  v_top text[] := array['id', 'salt', 'codeHash', 'ownerEmail', 'email', 'created', 'whSecret', 'apiTokenHash'];
  v_protected text[] := array['id', 'keyHash', 'keyHashFast', 'sealed', 'noKey', 'active', 'perms', 'seat', 'email'];
  v_updated timestamptz;
begin
  select * into cur from public.bp_companies where id = p_company_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'event', 'invalid');
  end if;
  select value into caller_emp
  from jsonb_array_elements(coalesce(cur.data -> 'employees', '[]'::jsonb)) value
  where value ->> 'id' = p_employee_id
    and coalesce((value ->> 'active')::boolean, false)
    and not coalesce((value ->> 'noKey')::boolean, false)
  limit 1;
  if caller_emp is null then
    return jsonb_build_object('ok', false, 'event', 'invalid');
  end if;
  if p_base_updated_at is null or p_base_updated_at <> cur.updated_at then
    return jsonb_build_object('ok', false, 'event', 'conflict', 'serverUpdatedAt', cur.updated_at);
  end if;
  if p_data is null or p_data ->> 'id' <> p_company_id then
    return jsonb_build_object('ok', false, 'event', 'invalid');
  end if;
  merged := p_data - 'codeHash' - 'salt' - 'ownerEmail' - 'email' - 'created' - 'whSecret' - 'apiTokenHash';
  foreach k in array v_top loop
    if cur.data ? k then
      merged := jsonb_set(merged, array[k], cur.data -> k, true);
    else
      merged := merged - k;
    end if;
  end loop;
  for emp in select value from jsonb_array_elements(coalesce(p_data -> 'employees', '[]'::jsonb)) loop
    srv_emp := null;
    for srv_emp in
      select value from jsonb_array_elements(coalesce(cur.data -> 'employees', '[]'::jsonb)) value
      where value ->> 'id' = emp ->> 'id'
      limit 1
    loop
    end loop;
    if srv_emp is null then
      continue;
    end if;
    merged_emp := srv_emp;
    if emp ->> 'id' = p_employee_id then
      for k in select jsonb_object_keys(emp) loop
        if not (k = any (v_protected)) then
          merged_emp := jsonb_set(merged_emp, array[k], emp -> k, true);
        end if;
      end loop;
    end if;
    merged_employees := merged_employees || jsonb_build_array(merged_emp);
  end loop;
  for srv_emp in
    select value from jsonb_array_elements(coalesce(cur.data -> 'employees', '[]'::jsonb)) value
  loop
    if not exists (
      select 1 from jsonb_array_elements(merged_employees) value
      where value ->> 'id' = srv_emp ->> 'id'
    ) then
      merged_employees := merged_employees || jsonb_build_array(srv_emp);
    end if;
  end loop;
  if not exists (
    select 1 from jsonb_array_elements(merged_employees) value where value ->> 'id' = p_employee_id
  ) then
    return jsonb_build_object('ok', false, 'event', 'invalid');
  end if;
  merged := jsonb_set(merged, '{employees}', merged_employees, true);
  update public.bp_companies
     set data = merged, updated_at = now()
   where id = p_company_id
  returning updated_at into v_updated;
  perform public.bp_register_member(p_company_id, caller_emp);
  return jsonb_build_object('ok', true, 'event', 'saved', 'updated_at', v_updated, 'serverUpdatedAt', v_updated);
end;
$$;

create or replace function public.bp_sync_member_company(
  p_key text,
  p_company_id text,
  p_data jsonb,
  p_base_updated_at timestamptz
)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_key text := public.bp_norm_key(p_key);
  c record;
  e jsonb;
  v_hash text;
begin
  if v_key !~ '^X[A-Z2-9]{15}$' then
    return jsonb_build_object('ok', false, 'event', 'invalid');
  end if;
  select * into c from public.bp_companies where id = p_company_id;
  if not found or coalesce(c.data ->> 'salt', '') = '' then
    return jsonb_build_object('ok', false, 'event', 'invalid');
  end if;
  v_hash := public.bp_fast_key_hash(c.data ->> 'salt', v_key);
  for e in select value from jsonb_array_elements(coalesce(c.data -> 'employees', '[]'::jsonb)) loop
    if coalesce((e ->> 'active')::boolean, false)
       and not coalesce((e ->> 'noKey')::boolean, false)
       and e ->> 'keyHashFast' = v_hash then
      return public.bp_sync_member_company_core(p_company_id, e ->> 'id', p_data, p_base_updated_at);
    end if;
  end loop;
  return jsonb_build_object('ok', false, 'event', 'invalid');
end;
$$;
