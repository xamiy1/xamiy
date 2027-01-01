-- Batch P (sixth-pass audit obs 1, 2, 5): Business Pro member trust boundary.
-- 1) bp_member_snapshot: server-side filtering - other employees lose
--    salary/room/perms/email; tools the caller has no level for (numeric
--    perm >= 1 or flow signer) never leave the server; caller's own record
--    also loses the legacy keyHash verifier.
-- 2) bp_sync_member_company_core: internal stock markers (_stockApplied,
--    _stockDelta, _batchAlloc, _serialAlloc) are server state - the lvl>=2
--    merge strips client copies and restores the server row's; the lvl=1
--    merge no longer imports markers at all and honors a client 'rejected'
--    only from a caller authorized for a flow step of that tool. The
--    reversal delta was already read from the server row, but poisoned
--    markers used to be banked into the stored row by the merge itself.
-- 3) bp_sync_member_company: same auth_throttle limits as bp_login_with_key
--    (per-key 20 / per-source 30 per 2h, last-XFF-hop source).
-- Rollback: supabase/batch_p_rollback.sql (restores the three pre-P bodies).
create or replace function public.bp_member_snapshot(p_company jsonb, p_employee_id text)
returns jsonb language plpgsql stable as $$
declare
  v_company jsonb := coalesce(p_company, '{}'::jsonb);
  v_employees jsonb;
  v_depts jsonb := '[]'::jsonb;
  v_self jsonb;
  v_perms jsonb := '{}'::jsonb;
  v_dept jsonb;
  v_tool jsonb;
  v_tools jsonb;
  v_lvl int;
begin
  v_company := v_company - 'codeHash';
  select value into v_self
    from jsonb_array_elements(coalesce(v_company -> 'employees', '[]'::jsonb)) value
   where value ->> 'id' = p_employee_id
   limit 1;
  if v_self is not null then
    v_perms := coalesce(v_self -> 'perms', '{}'::jsonb);
  end if;
  -- Batch P (obs 1): other employees lose salary/room/perms/email (the
  -- member UI only needs id+name+active for signer steps); the caller keeps
  -- their own record minus every verifier (keyHash included, previously
  -- leaked to self in place of the fast/global hashes).
  select coalesce(jsonb_agg(
    case
      when e ->> 'id' = p_employee_id then e - 'sealed' - 'keyHash' - 'keyHashFast' - 'keyHashGlobal'
      else e - 'sealed' - 'keyHash' - 'keyHashFast' - 'keyHashGlobal' - 'email' - 'salary' - 'room' - 'perms'
    end
    order by ord), '[]'::jsonb)
  into v_employees
  from jsonb_array_elements(coalesce(v_company -> 'employees', '[]'::jsonb)) with ordinality as t(e, ord);
  -- Batch P (obs 1): server-side tool filtering with the same level rule as
  -- the core merge and the client UI (numeric perm >= 1, or the employee is
  -- an authorized signer in the tool flow). Unauthorized tools never leave
  -- the server instead of merely being hidden by the client.
  for v_dept in select value from jsonb_array_elements(coalesce(v_company -> 'depts', '[]'::jsonb)) loop
    v_tools := '[]'::jsonb;
    for v_tool in select value from jsonb_array_elements(coalesce(v_dept -> 'tools', '[]'::jsonb)) loop
      v_lvl := 0;
      if (v_perms ->> (v_tool ->> 'id')) ~ '^\d+$' then
        v_lvl := (v_perms ->> (v_tool ->> 'id'))::int;
      end if;
      if v_lvl < 1 and exists (
           select 1 from jsonb_array_elements(coalesce(v_tool -> 'flow', '[]'::jsonb)) st
           where coalesce(st -> 'who', '[]'::jsonb) @> jsonb_build_array(p_employee_id)
         ) then
        v_lvl := 1;
      end if;
      if v_lvl >= 1 then
        v_tools := v_tools || jsonb_build_array(v_tool);
      end if;
    end loop;
    if jsonb_array_length(v_tools) > 0 then
      v_depts := v_depts || jsonb_build_array(jsonb_set(v_dept, '{tools}', v_tools, true));
    end if;
  end loop;
  v_company := jsonb_set(v_company, '{employees}', v_employees, true);
  v_company := jsonb_set(v_company, '{depts}', v_depts, true);
  return public.bp_strip_secrets(v_company);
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
  v_shash text;
  v_fails int := 0;
  v_src_hash text;
  v_src_fails int := 0;
  v_headers jsonb;
  v_src text;
  v_xff text[];
begin
  if v_key !~ '^X[A-Z2-9]{15}$' then
    return jsonb_build_object('ok', false, 'event', 'invalid');
  end if;
  -- Batch P (obs 5): the key-sync path now carries the same attempt throttle
  -- as bp_login_with_key (per-candidate-key >=20, per-source >=30 per 2h,
  -- source = last X-Forwarded-For hop). Without it this endpoint was an
  -- unthrottled key-verification oracle next to the throttled login.
  v_shash := encode(extensions.digest(v_key, 'sha256'), 'hex');
  begin
    v_headers := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  exception when others then
    v_headers := '{}'::jsonb;
  end;
  v_xff := string_to_array(coalesce(v_headers ->> 'x-forwarded-for', v_headers ->> 'cf-connecting-ip', ''), ',');
  v_src := nullif(trim(v_xff[coalesce(array_length(v_xff, 1), 0)]), '');
  if v_src is not null then
    v_src_hash := 'src:' || encode(extensions.digest(v_src, 'sha256'), 'hex');
  end if;
  delete from public.auth_throttle where window_start < now() - interval '2 hours';
  select fails into v_fails from public.auth_throttle where secret_hash = v_shash;
  if v_src_hash is not null then
    select fails into v_src_fails from public.auth_throttle where secret_hash = v_src_hash;
  end if;
  if coalesce(v_fails, 0) >= 20 or coalesce(v_src_fails, 0) >= 30 then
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
      delete from public.auth_throttle where secret_hash = v_shash;
      if v_src_hash is not null then
        delete from public.auth_throttle where secret_hash = v_src_hash;
      end if;
      return public.bp_sync_member_company_core(p_company_id, e ->> 'id', p_data, p_base_updated_at);
    end if;
  end loop;
  insert into public.auth_throttle(secret_hash, fails, window_start) values (v_shash, 1, now())
  on conflict (secret_hash) do update set fails = public.auth_throttle.fails + 1;
  if v_src_hash is not null then
    insert into public.auth_throttle(secret_hash, fails, window_start) values (v_src_hash, 1, now())
    on conflict (secret_hash) do update set fails = public.auth_throttle.fails + 1;
  end if;
  return jsonb_build_object('ok', false, 'event', 'invalid');
end;
$$;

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
  v_protected text[] := array['id', 'keyHash', 'keyHashFast', 'keyHashGlobal', 'sealed', 'noKey', 'active', 'perms', 'seat', 'email', 'name', 'title', 'salary', 'room'];
  v_updated timestamptz;
  v_perms jsonb;
  v_step jsonb;
  v_next_id text;
  v_authz boolean;
  v_tool_lvls jsonb := '{}'::jsonb;
  v_mt jsonb;
  v_mt_srv jsonb;
  v_cfg jsonb;
  v_lf jsonb;
  v_it_id text;
  v_it jsonb;
  v_iqf text;
  v_iqf_f jsonb;
  v_mr jsonb;
  v_sr jsonb;
  v_action text;
  v_qty numeric;
  v_qty_raw text;
  v_delta numeric;
  v_item_id text;
  v_ir jsonb;
  v_new_qty numeric;
  v_batch_new jsonb;
  v_alloc jsonb;
  v_rest numeric;
  v_take numeric;
  v_b jsonb;
  v_sf jsonb;
  v_codes text[];
  v_used_serials jsonb;
  v_new_rows jsonb;
  v_new_tools2 jsonb;
  v_new_depts2 jsonb;
  v_tool2 jsonb;
  v_dept2 jsonb;
  v_row2 jsonb;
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

  -- Batch I (obs 41): new caller signs are accepted only for the exact next
  -- unsigned flow step the caller is authorized for (see merge loops below).
  -- Batch I (obs 42): the old signed-targets pre-scan + client stock copy are
  -- removed; stock is applied server-side after the merge (below).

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
        v_tool_lvls := jsonb_set(v_tool_lvls, array[v_tid], to_jsonb(lvl), true);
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
            -- Batch P (obs 2): internal stock markers are server state, never
            -- client input. Strip any client-sent copies and restore the
            -- server row's markers (deltas/allocations are recomputed below
            -- from server rows, so a tampered _stockDelta can no longer be
            -- banked into the stored row and read back as authoritative).
            mrow := mrow - '_stockApplied' - '_stockDelta' - '_batchAlloc' - '_serialAlloc';
            if row_srv is not null then
              foreach fkey in array array['_stockApplied', '_stockDelta', '_batchAlloc', '_serialAlloc'] loop
                if row_srv ? fkey then
                  mrow := jsonb_set(mrow, array[fkey], row_srv -> fkey, true);
                end if;
              end loop;
            end if;
            if row_srv is not null and row_srv ? 'voided' then
              mrow := jsonb_set(mrow, '{voided}', row_srv -> 'voided', true);
            end if;
            v_signs := coalesce(row_srv -> 'signs', '[]'::jsonb);
            for sentry in select value from jsonb_array_elements(coalesce(row_cli -> 'signs', '[]'::jsonb)) loop
              if sentry ->> 'by' = p_employee_id
                 and not exists (select 1 from jsonb_array_elements(v_signs) value where value = sentry) then
                -- Batch I (obs 41): step must exist in the SERVER flow, the caller
                -- must be authorized for that exact step, and it must be the next
                -- unsigned step (server signs + already accepted this sync).
                v_step := null;
                select st into v_step
                  from jsonb_array_elements(coalesce(tool_srv -> 'flow', '[]'::jsonb)) st
                 where st ->> 'id' = sentry ->> 'step'
                 limit 1;
                if v_step is not null then
                  if coalesce(jsonb_array_length(coalesce(v_step -> 'who', '[]'::jsonb)), 0) > 0 then
                    v_authz := coalesce(v_step -> 'who', '[]'::jsonb) @> jsonb_build_array(p_employee_id);
                  else
                    v_authz := (lvl >= 2);
                  end if;
                  v_next_id := null;
                  select e.st ->> 'id' into v_next_id
                    from jsonb_array_elements(coalesce(tool_srv -> 'flow', '[]'::jsonb)) with ordinality as e(st, ord)
                   where not exists (select 1 from jsonb_array_elements(v_signs) sg where sg ->> 'step' = e.st ->> 'id')
                   order by e.ord
                   limit 1;
                  if v_authz and v_next_id is not null and sentry ->> 'step' = v_next_id then
                    v_signs := v_signs || jsonb_build_array(sentry);
                  end if;
                end if;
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
                  -- Batch I (obs 41): same server-side step authorization as lvl>=2.
                  v_step := null;
                  select st into v_step
                    from jsonb_array_elements(coalesce(tool_srv -> 'flow', '[]'::jsonb)) st
                   where st ->> 'id' = sentry ->> 'step'
                   limit 1;
                  if v_step is not null then
                    if coalesce(jsonb_array_length(coalesce(v_step -> 'who', '[]'::jsonb)), 0) > 0 then
                      v_authz := coalesce(v_step -> 'who', '[]'::jsonb) @> jsonb_build_array(p_employee_id);
                    else
                      v_authz := (lvl >= 2);
                    end if;
                    v_next_id := null;
                    select e.st ->> 'id' into v_next_id
                      from jsonb_array_elements(coalesce(tool_srv -> 'flow', '[]'::jsonb)) with ordinality as e(st, ord)
                     where not exists (select 1 from jsonb_array_elements(v_signs) sg where sg ->> 'step' = e.st ->> 'id')
                     order by e.ord
                     limit 1;
                    if v_authz and v_next_id is not null and sentry ->> 'step' = v_next_id then
                      v_signs := v_signs || jsonb_build_array(sentry);
                    end if;
                  end if;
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
              -- Batch P (obs 2): lvl1 signers may no longer import internal
              -- stock markers at all (mrow already carries the server row's,
              -- and a client-omitted key must not delete server state).
              -- 'rejected' is honored only from a caller authorized for a
              -- flow step of this tool; otherwise the server row's rejected
              -- state stands. The reversal delta always comes from the
              -- server row (v_sr), never from the merged client row.
              if exists (
                   select 1 from jsonb_array_elements(coalesce(tool_srv -> 'flow', '[]'::jsonb)) st
                   where coalesce(st -> 'who', '[]'::jsonb) @> jsonb_build_array(p_employee_id)
                 ) then
                if row_cli ? 'rejected' then
                  mrow := jsonb_set(mrow, '{rejected}', row_cli -> 'rejected', true);
                else
                  mrow := mrow - 'rejected';
                end if;
              end if;
            end if;
            new_rows := new_rows || jsonb_build_array(mrow);
          end loop;
        end if;
        -- Batch I (obs 42): no lvl0 stock exception. Stock for signer-completed
        -- moves is applied server-side after the merge (below); lvl0 tools keep
        -- server rows untouched.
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

  -- Batch I (obs 42): server-computed stock application. A completed move is
  -- applied from SERVER row values to the single linked item row (delta, FEFO
  -- batches, serials) and reversed the same way on void/reject — only when the
  -- item tool was not accepted wholesale from the client (caller lvl >= 2
  -- there keeps the Batch F editor-trust path).
  for v_mt in
    select tv.tool from jsonb_array_elements(coalesce(merged -> 'depts', '[]'::jsonb)) dd,
           jsonb_array_elements(coalesce(dd.value -> 'tools', '[]'::jsonb)) tv(tool)
     where tv.tool ? 'stockMove'
  loop
    v_mt_srv := null;
    select t2.tf into v_mt_srv
      from jsonb_array_elements(coalesce(cur.data -> 'depts', '[]'::jsonb)) cd,
           jsonb_array_elements(coalesce(cd.value -> 'tools', '[]'::jsonb)) t2(tf)
     where t2.tf ->> 'id' = v_mt ->> 'id'
     limit 1;
    if v_mt_srv is null then continue; end if;
    v_cfg := v_mt_srv -> 'stockMove';
    v_lf := null;
    select f into v_lf from jsonb_array_elements(coalesce(v_mt_srv -> 'fields', '[]'::jsonb)) f
     where f ->> 'k' = v_cfg ->> 'item' limit 1;
    if v_lf is null or v_lf ->> 'type' <> 'link' then continue; end if;
    v_it_id := v_lf ->> 'target';
    if coalesce((v_tool_lvls ->> v_it_id)::int, 0) >= 2 then continue; end if;
    v_it := null;
    select tv2.tool into v_it
      from jsonb_array_elements(coalesce(merged -> 'depts', '[]'::jsonb)) dd2,
           jsonb_array_elements(coalesce(dd2.value -> 'tools', '[]'::jsonb)) tv2(tool)
     where tv2.tool ->> 'id' = v_it_id limit 1;
    if v_it is null or not (v_it ? 'stockQty') then continue; end if;
    v_iqf := v_it ->> 'stockQty';
    v_iqf_f := null;
    select f into v_iqf_f from jsonb_array_elements(coalesce(v_it -> 'fields', '[]'::jsonb)) f
     where f ->> 'k' = v_iqf limit 1;
    if v_iqf_f is null or v_iqf_f ->> 'type' in ('formula', 'rollup', 'lookup') then continue; end if;

    for v_mr in select value from jsonb_array_elements(coalesce(v_mt -> 'rows', '[]'::jsonb)) loop
      v_sr := null;
      select value into v_sr from jsonb_array_elements(coalesce(v_mt_srv -> 'rows', '[]'::jsonb)) value
       where value ->> 'id' = v_mr ->> 'id' limit 1;
      v_action := null;
      if coalesce(v_mr ->> 'done', '') = 'true'
         and not (v_mr ? 'voided')
         and coalesce(v_mr ->> 'rejected', '') <> 'true'
         and coalesce(v_sr ->> '_stockApplied', '') <> 'true'
         and coalesce(v_sr ->> 'done', '') <> 'true' then
        v_action := 'fwd';
      elsif v_sr is not null
         and coalesce(v_sr ->> '_stockApplied', '') = 'true'
         and ((v_mr ? 'voided')
              or coalesce(v_mr ->> 'rejected', '') = 'true'
              or (coalesce(v_sr ->> 'done', '') = 'true' and coalesce(v_mr ->> 'done', '') <> 'true')) then
        v_action := 'rev';
      end if;
      if v_action is null then continue; end if;
      v_alloc := '[]'::jsonb;
      v_used_serials := '[]'::jsonb;
      -- value sources: server row wins when it exists (signer anti-tamper)
      v_qty_raw := coalesce(v_sr -> 'values' ->> (v_cfg ->> 'qty'), v_mr -> 'values' ->> (v_cfg ->> 'qty'));
      v_item_id := coalesce(v_sr -> 'values' ->> (v_cfg ->> 'item'), v_mr -> 'values' ->> (v_cfg ->> 'item'));
      if v_action = 'fwd' then
        v_qty := case when coalesce(v_qty_raw, '') ~ '^-?[0-9]+(\.[0-9]+)?$' then v_qty_raw::numeric else 0 end;
        v_delta := case when v_cfg ->> 'dir' = 'out' then -v_qty else v_qty end;
      else
        v_delta := case when coalesce(v_sr ->> '_stockDelta', '') ~ '^-?[0-9]+(\.[0-9]+)?$' then -(v_sr ->> '_stockDelta')::numeric else 0 end;
        v_qty := abs(v_delta);
      end if;
      if v_item_id is null or v_item_id = '' then continue; end if;
      -- item row from CURRENT merged (sequential when several moves hit it)
      v_ir := null;
      select value into v_ir from jsonb_array_elements(coalesce(v_it -> 'rows', '[]'::jsonb)) value
       where value ->> 'id' = v_item_id limit 1;
      if v_ir is null then continue; end if;
      v_new_qty := round(((case when coalesce(v_ir -> 'values' ->> v_iqf, '') ~ '^-?[0-9]+(\.[0-9]+)?$' then (v_ir -> 'values' ->> v_iqf)::numeric else 0 end) + v_delta) * 1000) / 1000;
      v_ir := jsonb_set(v_ir, array['values', v_iqf], to_jsonb(v_new_qty::text), true);
      if v_action = 'fwd' and v_cfg ->> 'dir' = 'out' and v_qty > 0 and (v_ir ? 'batches') then
        -- FEFO allocation mirroring client allocateBatches/applyBatchAlloc
        v_rest := v_qty;
        for v_b in
          select e.b from jsonb_array_elements(coalesce(v_ir -> 'batches', '[]'::jsonb)) with ordinality as e(b, ord)
           where coalesce(case when e.b ->> 'qty' ~ '^-?[0-9]+(\.[0-9]+)?$' then (e.b ->> 'qty')::numeric else 0 end, 0) > 0
           order by coalesce(nullif(e.b ->> 'exp', ''), '9999-12-31'), e.ord
        loop
          if v_rest <= 0 then exit; end if;
          v_take := round(least(v_rest, (v_b ->> 'qty')::numeric) * 1000) / 1000;
          if v_take > 0 then
            v_alloc := v_alloc || jsonb_build_array(jsonb_build_object('batchId', v_b ->> 'id', 'code', coalesce(v_b ->> 'code', ''), 'qty', v_take, 'exp', coalesce(v_b ->> 'exp', '')));
            v_rest := round((v_rest - v_take) * 1000) / 1000;
          end if;
        end loop;
        if jsonb_array_length(v_alloc) > 0 then
          v_batch_new := '[]'::jsonb;
          for v_b in select value from jsonb_array_elements(coalesce(v_ir -> 'batches', '[]'::jsonb)) loop
            v_take := coalesce((select (a ->> 'qty')::numeric from jsonb_array_elements(v_alloc) a where a ->> 'batchId' = v_b ->> 'id' limit 1), 0);
            if v_take > 0 then
              v_new_qty := greatest(0, round(((case when coalesce(v_b ->> 'qty', '') ~ '^-?[0-9]+(\.[0-9]+)?$' then (v_b ->> 'qty')::numeric else 0 end) - v_take) * 1000) / 1000);
              v_b := jsonb_set(v_b, '{qty}', to_jsonb(v_new_qty), true);
            end if;
            v_batch_new := v_batch_new || jsonb_build_array(v_b);
          end loop;
          v_ir := jsonb_set(v_ir, '{batches}', v_batch_new, true);
        end if;
      elsif v_action = 'rev' and (v_ir ? 'batches') and (v_sr ? '_batchAlloc') then
        v_batch_new := '[]'::jsonb;
        for v_b in select value from jsonb_array_elements(coalesce(v_ir -> 'batches', '[]'::jsonb)) loop
          v_take := coalesce((select (a ->> 'qty')::numeric from jsonb_array_elements(coalesce(v_sr -> '_batchAlloc', '[]'::jsonb)) a where a ->> 'batchId' = v_b ->> 'id' limit 1), 0);
          if v_take > 0 then
            v_new_qty := greatest(0, round(((case when coalesce(v_b ->> 'qty', '') ~ '^-?[0-9]+(\.[0-9]+)?$' then (v_b ->> 'qty')::numeric else 0 end) + v_take) * 1000) / 1000);
            v_b := jsonb_set(v_b, '{qty}', to_jsonb(v_new_qty), true);
          end if;
          v_batch_new := v_batch_new || jsonb_build_array(v_b);
        end loop;
        v_ir := jsonb_set(v_ir, '{batches}', v_batch_new, true);
      end if;
      if v_action = 'fwd' and v_cfg ->> 'dir' = 'out' and (v_ir ? 'serials') then
        v_sf := null;
        select f into v_sf from jsonb_array_elements(coalesce(v_mt_srv -> 'fields', '[]'::jsonb)) f
         where f ->> 'type' in ('text', 'long')
           and (coalesce(f ->> 'ar', '') || ' ' || coalesce(f ->> 'en', '')) ~* 'serial|تسلسل'
         limit 1;
        if v_sf is not null then
          v_codes := ARRAY(select trim(c) from regexp_split_to_table(coalesce(v_sr -> 'values' ->> (v_sf ->> 'k'), v_mr -> 'values' ->> (v_sf ->> 'k'), ''), '[,\n;،]+') c where trim(c) <> '');
          v_batch_new := '[]'::jsonb;
          for v_b in select value from jsonb_array_elements(coalesce(v_ir -> 'serials', '[]'::jsonb)) loop
            if (v_b ->> 'code') = any (coalesce(v_codes, '{}'::text[])) and coalesce(v_b ->> 'st', '') <> 'out' then
              v_b := jsonb_set(v_b, '{st}', '"out"'::jsonb, true);
              v_used_serials := v_used_serials || jsonb_build_array(v_b ->> 'code');
            end if;
            v_batch_new := v_batch_new || jsonb_build_array(v_b);
          end loop;
          if jsonb_array_length(v_used_serials) > 0 then
            v_ir := jsonb_set(v_ir, '{serials}', v_batch_new, true);
          end if;
        end if;
      elsif v_action = 'rev' and (v_ir ? 'serials') and (v_sr ? '_serialAlloc') then
        v_batch_new := '[]'::jsonb;
        for v_b in select value from jsonb_array_elements(coalesce(v_ir -> 'serials', '[]'::jsonb)) loop
          if (v_b ->> 'code') = any (select sa #>> '{}' from jsonb_array_elements(coalesce(v_sr -> '_serialAlloc', '[]'::jsonb)) sa) then
            v_b := jsonb_set(v_b, '{st}', '"in"'::jsonb, true);
          end if;
          v_batch_new := v_batch_new || jsonb_build_array(v_b);
        end loop;
        v_ir := jsonb_set(v_ir, '{serials}', v_batch_new, true);
      end if;
      -- write item row back into merged
      v_new_depts2 := '[]'::jsonb;
      for v_dept2 in select value from jsonb_array_elements(coalesce(merged -> 'depts', '[]'::jsonb)) loop
        v_new_tools2 := '[]'::jsonb;
        for v_tool2 in select value from jsonb_array_elements(coalesce(v_dept2 -> 'tools', '[]'::jsonb)) loop
          if v_tool2 ->> 'id' = v_it_id then
            v_new_rows := '[]'::jsonb;
            for v_row2 in select value from jsonb_array_elements(coalesce(v_tool2 -> 'rows', '[]'::jsonb)) loop
              if v_row2 ->> 'id' = v_item_id then v_row2 := v_ir; end if;
              v_new_rows := v_new_rows || jsonb_build_array(v_row2);
            end loop;
            v_tool2 := jsonb_set(v_tool2, '{rows}', v_new_rows, true);
          end if;
          v_new_tools2 := v_new_tools2 || jsonb_build_array(v_tool2);
        end loop;
        v_dept2 := jsonb_set(v_dept2, '{tools}', v_new_tools2, true);
        v_new_depts2 := v_new_depts2 || jsonb_build_array(v_dept2);
      end loop;
      merged := jsonb_set(merged, '{depts}', v_new_depts2, true);
      -- markers on the move row (server-computed, client copies overwritten)
      if v_action = 'fwd' then
        v_mr := jsonb_set(v_mr, '{_stockApplied}', 'true'::jsonb, true);
        v_mr := jsonb_set(v_mr, '{_stockDelta}', to_jsonb(v_delta), true);
        if jsonb_array_length(v_alloc) > 0 then
          v_mr := jsonb_set(v_mr, '{_batchAlloc}', v_alloc, true);
        end if;
        if jsonb_array_length(v_used_serials) > 0 then
          v_mr := jsonb_set(v_mr, '{_serialAlloc}', v_used_serials, true);
        end if;
      else
        v_mr := v_mr - '_stockApplied' - '_stockDelta' - '_batchAlloc' - '_serialAlloc';
      end if;
      -- write move row back into merged
      v_new_depts2 := '[]'::jsonb;
      for v_dept2 in select value from jsonb_array_elements(coalesce(merged -> 'depts', '[]'::jsonb)) loop
        v_new_tools2 := '[]'::jsonb;
        for v_tool2 in select value from jsonb_array_elements(coalesce(v_dept2 -> 'tools', '[]'::jsonb)) loop
          if v_tool2 ->> 'id' = v_mt ->> 'id' then
            v_new_rows := '[]'::jsonb;
            for v_row2 in select value from jsonb_array_elements(coalesce(v_tool2 -> 'rows', '[]'::jsonb)) loop
              if v_row2 ->> 'id' = v_mr ->> 'id' then v_row2 := v_mr; end if;
              v_new_rows := v_new_rows || jsonb_build_array(v_row2);
            end loop;
            v_tool2 := jsonb_set(v_tool2, '{rows}', v_new_rows, true);
          end if;
          v_new_tools2 := v_new_tools2 || jsonb_build_array(v_tool2);
        end loop;
        v_dept2 := jsonb_set(v_dept2, '{tools}', v_new_tools2, true);
        v_new_depts2 := v_new_depts2 || jsonb_build_array(v_dept2);
      end loop;
      merged := jsonb_set(merged, '{depts}', v_new_depts2, true);
      -- refresh snapshots for the next move row
      v_it := null;
      select tv2.tool into v_it
        from jsonb_array_elements(coalesce(merged -> 'depts', '[]'::jsonb)) dd2,
             jsonb_array_elements(coalesce(dd2.value -> 'tools', '[]'::jsonb)) tv2(tool)
       where tv2.tool ->> 'id' = v_it_id limit 1;
      v_mt := null;
      select tv3.tool into v_mt
        from jsonb_array_elements(coalesce(merged -> 'depts', '[]'::jsonb)) dd3,
             jsonb_array_elements(coalesce(dd3.value -> 'tools', '[]'::jsonb)) tv3(tool)
       where tv3.tool ->> 'id' = v_mt_srv ->> 'id' limit 1;
    end loop;
  end loop;

  update public.bp_companies
     set data = merged, updated_at = now()
   where id = p_company_id
  returning updated_at into v_updated;
  perform public.bp_register_member(p_company_id, caller_emp);
  return jsonb_build_object('ok', true, 'event', 'saved', 'updated_at', v_updated, 'serverUpdatedAt', v_updated);
end;
$function$;
