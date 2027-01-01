-- =====================================================================
-- Batch F ROLLBACK — restores the exact pre-Batch-F live definitions of
-- bp_login_with_key and bp_sync_member_company_core (captured from the
-- live project via pg_get_functiondef, 2026-12-22; mirrored in
-- supabase/schema.sql). Apply ONLY if Batch F must be reverted.
-- Also remove Batch F throttle rows if desired:
--   delete from public.auth_throttle where secret_hash = '__global__'
--      or secret_hash like 'src:%';
-- =====================================================================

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
