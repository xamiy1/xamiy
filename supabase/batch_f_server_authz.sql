-- =====================================================================
-- Batch F — third-pass audit obs 30 + 31 (server authorization).
-- Apply ONLY after explicit approval. Rollback: batch_f_rollback.sql
-- (restores the exact prior live definitions, captured 2026-12-22).
--
-- Obs 30: bp_sync_member_company_core previously accepted the member's
-- whole p_data blob (only v_top fields were restored). Now the merge
-- starts from the SERVER blob and a member may overlay only:
--   (a) their own non-protected employee fields (unchanged), and
--   (b) tool rows within their per-tool level, mirroring the client:
--       level >= 2  -> full client rows, except `voided` (owner-only)
--                      is restored from the server, `signs`/`hist` are
--                      append-only-by-caller over the server entries,
--                      and `done` is recomputed from the flow;
--       level == 1  -> only signature fields overlay (signs/hist appends
--                      by caller, recomputed `done`, stock bookkeeping);
--       level == 0  -> server rows, except the stock-quantity fields of
--                      an item tool when the same payload carries a fresh
--                      caller signature on a stock-move tool targeting it.
-- Structure (depts/tools/fields/steps), profile fields, prefs and every
-- other top-level field are always the server's.
--
-- Obs 31: bp_login_with_key throttling was keyed by sha256(candidate key),
-- so varied guesses never accumulated. Adds a source counter (first proxy
-- IP from PostgREST request headers, hashed) and a global failure budget
-- in the same auth_throttle table; the per-key counter is kept.
-- =====================================================================

-- APPLIED live 2026-12-22 (migrations: batch_f_core_allowlist,
-- batch_f_login_throttle, batch_f_core_alias_fix). Verified with synthetic
-- company batchf-test-001 (editor/signer/stock/throttle scenarios), cleaned 0/0/0.

create or replace function public.bp_sync_member_company_core(p_company_id text, p_employee_id text, p_data jsonb, p_base_updated_at timestamp with time zone)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  cur record;
  emp jsonb;
  srv_emp jsonb;
  caller_emp jsonb;
  merged jsonb;
  merged_emp jsonb;
  merged_employees jsonb := '[]'::jsonb;
  k text;
  v_protected text[] := array['id', 'keyHash', 'keyHashFast', 'sealed', 'noKey', 'active', 'perms', 'seat', 'email'];
  v_updated timestamptz;
  v_perms jsonb;
  v_signed_targets text[] := '{}'::text[];
  dept_srv jsonb;
  dept_cli jsonb;
  tool_srv jsonb;
  tool_cli jsonb;
  row_srv jsonb;
  row_cli jsonb;
  mrow jsonb;
  sentry jsonb;
  new_depts jsonb := '[]'::jsonb;
  new_tools jsonb;
  new_rows jsonb;
  v_signs jsonb;
  v_hist jsonb;
  lvl int;
  v_tid text;
  v_lf_target text;
  fkey text;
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
  v_perms := coalesce(caller_emp -> 'perms', '{}'::jsonb);

  -- merged starts from the SERVER blob (obs 30 allowlist baseline)
  merged := cur.data;

  -- employees: server roster preserved; caller overlays own non-protected fields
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

  -- item tools whose stock moved via a fresh caller signature on a stock-move tool
  for tool_cli in
    select tv.val from jsonb_array_elements(coalesce(p_data -> 'depts', '[]'::jsonb)) dd(val1),
           jsonb_array_elements(coalesce(dd.val1 -> 'tools', '[]'::jsonb)) tv(val)
    where coalesce(tv.val -> 'stockMove', 'null'::jsonb) <> 'null'::jsonb
  loop
    tool_srv := null;
    select sv.sval into tool_srv
    from jsonb_array_elements(coalesce(cur.data -> 'depts', '[]'::jsonb)) sd(sval1),
         jsonb_array_elements(coalesce(sd.sval1 -> 'tools', '[]'::jsonb)) sv(sval)
    where sv.sval ->> 'id' = tool_cli ->> 'id'
    limit 1;
    if tool_srv is null then
      continue;
    end if;
    v_lf_target := null;
    select f ->> 'target' into v_lf_target
    from jsonb_array_elements(coalesce(tool_srv -> 'fields', '[]'::jsonb)) f
    where f ->> 'k' = tool_srv -> 'stockMove' ->> 'item'
    limit 1;
    if v_lf_target is null then
      continue;
    end if;
    for row_cli in select value from jsonb_array_elements(coalesce(tool_cli -> 'rows', '[]'::jsonb)) loop
      row_srv := null;
      select value into row_srv
      from jsonb_array_elements(coalesce(tool_srv -> 'rows', '[]'::jsonb)) value
      where value ->> 'id' = row_cli ->> 'id'
      limit 1;
      if exists (
        select 1 from jsonb_array_elements(coalesce(row_cli -> 'signs', '[]'::jsonb)) sg
        where sg ->> 'by' = p_employee_id
          and not exists (
            select 1 from jsonb_array_elements(coalesce(row_srv -> 'signs', '[]'::jsonb)) ss
            where ss = sg
          )
      ) then
        if not (v_lf_target = any (v_signed_targets)) then
          v_signed_targets := v_signed_targets || v_lf_target;
        end if;
        exit;
      end if;
    end loop;
  end loop;

  -- depts/tools overlay gated by caller per-tool level (structure always server's)
  for dept_srv in select value from jsonb_array_elements(coalesce(cur.data -> 'depts', '[]'::jsonb)) loop
    dept_cli := null;
    select value into dept_cli
    from jsonb_array_elements(coalesce(p_data -> 'depts', '[]'::jsonb)) value
    where value ->> 'id' = dept_srv ->> 'id'
    limit 1;
    new_tools := '[]'::jsonb;
    for tool_srv in select value from jsonb_array_elements(coalesce(dept_srv -> 'tools', '[]'::jsonb)) loop
      tool_cli := null;
      if dept_cli is not null then
        select value into tool_cli
        from jsonb_array_elements(coalesce(dept_cli -> 'tools', '[]'::jsonb)) value
        where value ->> 'id' = tool_srv ->> 'id'
        limit 1;
      end if;
      if tool_cli is not null then
        v_tid := tool_srv ->> 'id';
        lvl := 0;
        if (v_perms ->> v_tid) ~ '^\d+$' then
          lvl := (v_perms ->> v_tid)::int;
        end if;
        if lvl < 1 and exists (
          select 1 from jsonb_array_elements(coalesce(tool_srv -> 'flow', '[]'::jsonb)) st
          where coalesce(st -> 'who', '[]'::jsonb) @> jsonb_build_array(p_employee_id)
        ) then
          lvl := 1;
        end if;
        new_rows := null;
        if lvl >= 2 and tool_cli ? 'rows' then
          new_rows := '[]'::jsonb;
          for row_cli in select value from jsonb_array_elements(coalesce(tool_cli -> 'rows', '[]'::jsonb)) loop
            row_srv := null;
            select value into row_srv
            from jsonb_array_elements(coalesce(tool_srv -> 'rows', '[]'::jsonb)) value
            where value ->> 'id' = row_cli ->> 'id'
            limit 1;
            mrow := row_cli - 'voided';
            if row_srv is not null and row_srv ? 'voided' then
              mrow := jsonb_set(mrow, '{voided}', row_srv -> 'voided', true);
            end if;
            v_signs := coalesce(row_srv -> 'signs', '[]'::jsonb);
            for sentry in select value from jsonb_array_elements(coalesce(row_cli -> 'signs', '[]'::jsonb)) loop
              if sentry ->> 'by' = p_employee_id
                 and not exists (select 1 from jsonb_array_elements(v_signs) value where value = sentry) then
                v_signs := v_signs || jsonb_build_array(sentry);
              end if;
            end loop;
            mrow := jsonb_set(mrow, '{signs}', v_signs, true);
            v_hist := coalesce(row_srv -> 'hist', '[]'::jsonb);
            for sentry in select value from jsonb_array_elements(coalesce(row_cli -> 'hist', '[]'::jsonb)) loop
              if sentry ->> 'by' = p_employee_id
                 and not exists (select 1 from jsonb_array_elements(v_hist) value where value = sentry) then
                v_hist := v_hist || jsonb_build_array(sentry);
              end if;
            end loop;
            if v_hist <> '[]'::jsonb or mrow ? 'hist' then
              mrow := jsonb_set(mrow, '{hist}', v_hist, true);
            end if;
            if exists (select 1 from jsonb_array_elements(coalesce(tool_srv -> 'flow', '[]'::jsonb))) then
              mrow := jsonb_set(mrow, '{done}', to_jsonb(
                not exists (
                  select 1 from jsonb_array_elements(coalesce(tool_srv -> 'flow', '[]'::jsonb)) st
                  where not exists (
                    select 1 from jsonb_array_elements(v_signs) sg
                    where sg ->> 'step' = st ->> 'id'
                  )
                )
              ), true);
            end if;
            new_rows := new_rows || jsonb_build_array(mrow);
          end loop;
        elsif lvl = 1 then
          new_rows := '[]'::jsonb;
          for row_srv in select value from jsonb_array_elements(coalesce(tool_srv -> 'rows', '[]'::jsonb)) loop
            row_cli := null;
            select value into row_cli
            from jsonb_array_elements(coalesce(tool_cli -> 'rows', '[]'::jsonb)) value
            where value ->> 'id' = row_srv ->> 'id'
            limit 1;
            mrow := row_srv;
            if row_cli is not null then
              v_signs := coalesce(row_srv -> 'signs', '[]'::jsonb);
              for sentry in select value from jsonb_array_elements(coalesce(row_cli -> 'signs', '[]'::jsonb)) loop
                if sentry ->> 'by' = p_employee_id
                   and not exists (select 1 from jsonb_array_elements(v_signs) value where value = sentry) then
                  v_signs := v_signs || jsonb_build_array(sentry);
                end if;
              end loop;
              mrow := jsonb_set(mrow, '{signs}', v_signs, true);
              v_hist := coalesce(row_srv -> 'hist', '[]'::jsonb);
              for sentry in select value from jsonb_array_elements(coalesce(row_cli -> 'hist', '[]'::jsonb)) loop
                if sentry ->> 'by' = p_employee_id
                   and not exists (select 1 from jsonb_array_elements(v_hist) value where value = sentry) then
                  v_hist := v_hist || jsonb_build_array(sentry);
                end if;
              end loop;
              if v_hist <> '[]'::jsonb or mrow ? 'hist' then
                mrow := jsonb_set(mrow, '{hist}', v_hist, true);
              end if;
              if exists (select 1 from jsonb_array_elements(coalesce(tool_srv -> 'flow', '[]'::jsonb)))
                 and not exists (
                   select 1 from jsonb_array_elements(coalesce(tool_srv -> 'flow', '[]'::jsonb)) st
                   where not exists (
                     select 1 from jsonb_array_elements(v_signs) sg
                     where sg ->> 'step' = st ->> 'id'
                   )
                 ) then
                mrow := jsonb_set(mrow, '{done}', 'true'::jsonb, true);
              end if;
              foreach fkey in array array['_stockApplied', '_stockDelta', '_batchAlloc', '_serialAlloc', 'rejected'] loop
                if row_cli ? fkey then
                  mrow := jsonb_set(mrow, array[fkey], row_cli -> fkey, true);
                else
                  mrow := mrow - fkey;
                end if;
              end loop;
            end if;
            new_rows := new_rows || jsonb_build_array(mrow);
          end loop;
        elsif tool_srv ? 'stockQty' and (tool_srv ->> 'id') = any (v_signed_targets) then
          new_rows := '[]'::jsonb;
          fkey := tool_srv ->> 'stockQty';
          for row_srv in select value from jsonb_array_elements(coalesce(tool_srv -> 'rows', '[]'::jsonb)) loop
            row_cli := null;
            select value into row_cli
            from jsonb_array_elements(coalesce(tool_cli -> 'rows', '[]'::jsonb)) value
            where value ->> 'id' = row_srv ->> 'id'
            limit 1;
            mrow := row_srv;
            if row_cli is not null then
              if row_cli -> 'values' ? fkey then
                mrow := jsonb_set(mrow, array['values', fkey], row_cli -> 'values' -> fkey, true);
              end if;
              if row_cli ? 'batches' then
                mrow := jsonb_set(mrow, '{batches}', row_cli -> 'batches', true);
              end if;
              if row_cli ? 'serials' then
                mrow := jsonb_set(mrow, '{serials}', row_cli -> 'serials', true);
              end if;
            end if;
            new_rows := new_rows || jsonb_build_array(mrow);
          end loop;
        end if;
        if new_rows is not null then
          tool_srv := jsonb_set(tool_srv, '{rows}', new_rows, true);
        end if;
      end if;
      new_tools := new_tools || jsonb_build_array(tool_srv);
    end loop;
    dept_srv := jsonb_set(dept_srv, '{tools}', new_tools, true);
    new_depts := new_depts || jsonb_build_array(dept_srv);
  end loop;
  merged := jsonb_set(merged, '{depts}', new_depts, true);

  update public.bp_companies
     set data = merged, updated_at = now()
   where id = p_company_id
  returning updated_at into v_updated;
  perform public.bp_register_member(p_company_id, caller_emp);
  return jsonb_build_object('ok', true, 'event', 'saved', 'updated_at', v_updated, 'serverUpdatedAt', v_updated);
end;
$function$;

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
