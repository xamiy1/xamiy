-- Batch I rollback — restores the Batch F bp_sync_member_company_core verbatim.
-- Apply only if Batch I must be reverted. (Stock rows already adjusted by the
-- Batch I server pass are NOT auto-reversed; check _stockApplied markers.)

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
