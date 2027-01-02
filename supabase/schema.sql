-- XAMİY — Supabase schema (Phase 1)
-- Run this once in: Supabase Dashboard → SQL Editor → New query → Run.
-- Safe to re-run (IF NOT EXISTS / OR REPLACE where applicable).

create extension if not exists pgcrypto;

-- ---------- profiles: one row per auth user, mirrors the local account record ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  name text,
  cur text default 'USD',
  secs jsonb,
  setup int default 0,
  sec text default 'personal',
  sec_tools jsonb,
  tool_order jsonb,
  sec_cfg jsonb,
  links jsonb,
  bizs jsonb,
  cur_biz text,
  updated_at timestamptz not null default now(),
  -- Columns below added live over time; synced into this mirror by the
  -- Batch L schema gate (they were missing here, breaking fresh bootstrap).
  sec9 text,
  pro_until timestamptz,
  plan text not null default 'free',
  ref_code text,
  api_token text,
  webhook_url text,
  webhook_secret text,
  plan_since timestamptz,
  locked boolean not null default false,
  bp_trial_start timestamptz,
  bp_trial_wiped boolean not null default false,
  ref_reward_done boolean not null default false,
  api_token_hash text
);

-- ---------- user_data: section buckets, mirrors S.d keys (bucket '' = personal root) ----------
create table if not exists public.user_data (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  bucket text not null default '',
  data jsonb not null,
  updated_at timestamptz not null default now(),
  unique (user_id, bucket)
);

-- ---------- bp_companies: whole company objects owned by one account ----------
create table if not exists public.bp_companies (
  id text primary key,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  owner_email text,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- ---------- bp_members: Phase 3 team-access registry (activated by bp_members_phase3) ----------
create table if not exists public.bp_members (
  company_id text not null references public.bp_companies(id) on delete cascade,
  email text not null,
  employee_id text,
  access jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (company_id, email)
);
alter table public.bp_members add column if not exists employee_id text;
alter table public.bp_members add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_user_data_user on public.user_data(user_id);
create index if not exists idx_bp_companies_owner on public.bp_companies(owner_id);
create index if not exists idx_bp_members_email on public.bp_members(lower(email));
create index if not exists idx_bp_members_employee on public.bp_members(employee_id);

-- ---------- updated_at maintenance ----------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_touch on public.profiles;
create trigger trg_profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_user_data_touch on public.user_data;
create trigger trg_user_data_touch before update on public.user_data
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_bp_companies_touch on public.bp_companies;
create trigger trg_bp_companies_touch before update on public.bp_companies
  for each row execute function public.touch_updated_at();

-- Batch M (obs 51): subscription/lock/reward fields are server-managed.
create or replace function public.profiles_guard_sensitive()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
declare
  v_priv boolean;
begin
  v_priv := current_user in ('postgres', 'service_role')
         or coalesce(auth.role(), '') = 'service_role';
  if not v_priv then
    begin
      v_priv := public.is_xamiy_admin();
    exception when others then
      v_priv := false;
    end;
  end if;
  if v_priv then return new; end if;
  if TG_OP = 'INSERT' then
    if new.plan is distinct from 'free'
       or coalesce(new.locked, false)
       or coalesce(new.ref_reward_done, false)
       or coalesce(new.bp_trial_wiped, false)
       or new.pro_until is not null
       or new.plan_since is not null
       or new.bp_trial_start is not null then
      raise exception 'profiles: subscription fields are server-managed' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.plan is distinct from old.plan
     or new.pro_until is distinct from old.pro_until
     or new.plan_since is distinct from old.plan_since
     or new.locked is distinct from old.locked
     or new.bp_trial_start is distinct from old.bp_trial_start
     or new.bp_trial_wiped is distinct from old.bp_trial_wiped
     or new.ref_reward_done is distinct from old.ref_reward_done
     or new.webhook_secret is distinct from old.webhook_secret then
    raise exception 'profiles: subscription fields are server-managed' using errcode = '42501';
  end if;
  return new;
end;
$function$;

drop trigger if exists profiles_guard_sensitive_ins on public.profiles;
create trigger profiles_guard_sensitive_ins
  before insert on public.profiles
  for each row execute function public.profiles_guard_sensitive();
drop trigger if exists profiles_guard_sensitive_upd on public.profiles;
create trigger profiles_guard_sensitive_upd
  before update of plan, pro_until, plan_since, locked, bp_trial_start, bp_trial_wiped, ref_reward_done, webhook_secret on public.profiles
  for each row execute function public.profiles_guard_sensitive();

revoke all on function public.profiles_guard_sensitive() from public, anon, authenticated;

-- Batch Q (obs 3): strict public-https webhook URL validation. SSRF guard
-- for user-controlled webhook destinations: https only, no credentials, no
-- non-443 ports, no localhost/single-label/special-use suffixes, no bracketed
-- IP literals, and public IPs only when given as a literal (strict dotted
-- quad, no leading-zero/octal/decimal/hex obfuscation). Residual risk: DNS
-- rebinding / public names resolving to private addresses cannot be fully
-- solved inside SQL (pg_net resolves at send time) - this blocks every
-- literal and naming trick and forces credential-less public https endpoints.
create or replace function public.bp_webhook_url_ok(p_url text)
returns boolean language plpgsql immutable as $$
declare
  v_url text := coalesce(p_url, '');
  v_rest text;
  v_auth text;
  v_host text;
  v_port text;
  v_hostport text;
  v_parts text[];
  v_octets int[];
begin
  if v_url = '' or length(v_url) > 2048 then return false; end if;
  if v_url ~ '[[:space:][:cntrl:]<>"]' or position(chr(92) in v_url) > 0 then return false; end if;
  if lower(v_url) !~ '^https://' then return false; end if;
  v_rest := substr(v_url, 9);
  v_auth := split_part(split_part(split_part(v_rest, '/', 1), '?', 1), '#', 1);
  if v_auth = '' or position('@' in v_auth) > 0 then return false; end if;
  if position(':' in v_auth) > 0 then
    v_host := split_part(v_auth, ':', 1);
    v_port := substr(v_auth, length(v_host) + 2);
    if v_port !~ '^[0-9]+$' then return false; end if;
    if v_port::int <> 443 then return false; end if;
  else
    v_host := v_auth;
  end if;
  v_host := lower(v_host);
  if left(v_host, 1) = '[' then return false; end if;
  if right(v_host, 1) = '.' then v_host := left(v_host, length(v_host) - 1); end if;
  if v_host = '' then return false; end if;
  if v_host ~ '^[0-9.]+$' or v_host ~ '^0x[0-9a-f]+$' then
    v_parts := string_to_array(v_host, '.');
    if coalesce(array_length(v_parts, 1), 0) <> 4 then return false; end if;
    if exists (select 1 from unnest(v_parts) p
                where case when p = '' then true
                             when p ~ '^0[0-9]+$' then true
                             when length(p) > 3 then true
                             else p::int > 255 end) then
      return false;
    end if;
    select array_agg(p::int order by ord) into v_octets
      from unnest(v_parts) with ordinality as u(p, ord);
    if v_octets[1] in (0, 10, 127) or v_octets[1] >= 224 then return false; end if;
    if v_octets[1] = 192 and v_octets[2] = 168 then return false; end if;
    if v_octets[1] = 172 and v_octets[2] between 16 and 31 then return false; end if;
    if v_octets[1] = 169 and v_octets[2] = 254 then return false; end if;
    if v_octets[1] = 100 and v_octets[2] between 64 and 127 then return false; end if;
    return true;
  end if;
  if position('.' in v_host) = 0 then return false; end if;
  if v_host !~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$' then return false; end if;
  if v_host like '%.localhost' or v_host like '%.local' or v_host like '%.internal'
     or v_host like '%.home' or v_host like '%.corp' or v_host like '%.lan' then
    return false;
  end if;
  if (string_to_array(v_host, '.'))[array_length(string_to_array(v_host, '.'), 1)] !~ '[a-z]' then
    return false;
  end if;
  return true;
end;
$$;

create or replace function public.profiles_guard_webhook_url()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if current_user in ('postgres', 'service_role')
     or coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if new.webhook_url is not null and new.webhook_url <> ''
     and (TG_OP = 'INSERT' or new.webhook_url is distinct from old.webhook_url)
     and not public.bp_webhook_url_ok(new.webhook_url) then
    raise exception 'profiles: webhook_url must be a public https URL' using errcode = '42501';
  end if;
  return new;
end;
$function$;

drop trigger if exists profiles_guard_webhook_url_ins on public.profiles;
create trigger profiles_guard_webhook_url_ins
  before insert on public.profiles
  for each row execute function public.profiles_guard_webhook_url();
drop trigger if exists profiles_guard_webhook_url_upd on public.profiles;
create trigger profiles_guard_webhook_url_upd
  before update of webhook_url on public.profiles
  for each row execute function public.profiles_guard_webhook_url();

revoke all on function public.profiles_guard_webhook_url() from public, anon, authenticated;
revoke all on function public.bp_webhook_url_ok(text) from public, anon, authenticated;
grant execute on function public.bp_webhook_url_ok(text) to anon, authenticated;

-- ---------- BP members Phase 3: key-based cloud member access ----------
-- Employees sign in with their access key (bp_login_with_key). The server returns a
-- sanitized snapshot (no owner codeHash, no integration secrets
-- whSecret/apiTokenHash at any nesting level, no other employees' key material/emails).
-- Member sync preserves owner-managed fields server-side and requires the base
-- updated_at returned at login (optimistic concurrency). bp_members is the registry:
-- rows are written by the owner sync and by successful key logins for employees with email.
create or replace function public.bp_norm_key(p_key text)
returns text language sql immutable as $$
  select upper(regexp_replace(coalesce(p_key, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

create or replace function public.bp_fast_key_hash(p_salt text, p_key text)
returns text language sql immutable set search_path = public, extensions as $$
  select encode(extensions.digest(coalesce(p_salt, '') || ':' || public.bp_norm_key(p_key), 'sha256'), 'hex')
$$;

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

create or replace function public.bp_register_member(p_company_id text, p_employee jsonb)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  v_email text := lower(trim(coalesce(p_employee ->> 'email', '')));
begin
  if p_employee is null
     or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
     or not coalesce((p_employee ->> 'active')::boolean, false)
     or coalesce((p_employee ->> 'noKey')::boolean, false) then
    return;
  end if;
  insert into public.bp_members(company_id, email, employee_id, access, updated_at)
  values (
    p_company_id,
    v_email,
    p_employee ->> 'id',
    jsonb_build_object(
      'employeeId', p_employee ->> 'id',
      'active', true,
      'perms', coalesce(p_employee -> 'perms', '{}'::jsonb),
      'via', 'key'
    ),
    now()
  )
  on conflict (company_id, email) do update
    set employee_id = excluded.employee_id,
        access = excluded.access,
        updated_at = now();
end;
$$;

-- Login attempt throttling (mirrors the live table used by bp_login_with_key):
create table if not exists public.auth_throttle (
  secret_hash text primary key,
  fails int not null default 0,
  window_start timestamptz not null default now()
);
alter table public.auth_throttle enable row level security;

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
  v_headers jsonb;
  v_src text;
  v_xff text[];
begin
  if v_key !~ '^X[A-Z2-9]{15}$' then
    return null;
  end if;
  v_shash := encode(extensions.digest(v_key, 'sha256'), 'hex');
  -- Batch F (obs 31): per-key + per-source throttles independent of candidate key.
  -- Batch J (obs 44): the __global__ counter is removed (anyone could drain it
  -- and lock out every employee) and pg_sleep is gone; the source is the LAST
  -- X-Forwarded-For entry (platform-appended real client IP, per geo-info).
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

create or replace function public.bp_sync_my_member_company(
  p_company_id text,
  p_data jsonb,
  p_base_updated_at timestamptz
)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_employee_id text;
  c record;
begin
  if v_email = '' then
    return jsonb_build_object('ok', false, 'event', 'invalid');
  end if;
  select * into c from public.bp_companies where id = p_company_id;
  if not found then
    return jsonb_build_object('ok', false, 'event', 'invalid');
  end if;
  select employee_id into v_employee_id
    from public.bp_members
   where company_id = p_company_id and lower(email) = v_email
   limit 1;
  if v_employee_id is not null then
    if not exists (
      select 1 from jsonb_array_elements(coalesce(c.data -> 'employees', '[]'::jsonb)) value
       where value ->> 'id' = v_employee_id
         and coalesce((value ->> 'active')::boolean, false)
         and not coalesce((value ->> 'noKey')::boolean, false)
    ) then
      return jsonb_build_object('ok', false, 'event', 'invalid');
    end if;
  else
    select value ->> 'id' into v_employee_id
      from jsonb_array_elements(coalesce(c.data -> 'employees', '[]'::jsonb)) value
     where lower(coalesce(value ->> 'email', '')) = v_email
       and coalesce((value ->> 'active')::boolean, false)
       and not coalesce((value ->> 'noKey')::boolean, false)
     limit 1;
  end if;
  if v_employee_id is null then
    return jsonb_build_object('ok', false, 'event', 'invalid');
  end if;
  return public.bp_sync_member_company_core(p_company_id, v_employee_id, p_data, p_base_updated_at);
end;
$$;

create or replace function public.bp_list_member_companies()
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_result jsonb := '[]'::jsonb;
  m record;
  c record;
  e jsonb;
begin
  if v_email = '' then
    return v_result;
  end if;
  for m in select * from public.bp_members where lower(email) = v_email loop
    select * into c from public.bp_companies where id = m.company_id;
    if not found then
      continue;
    end if;
    e := null;
    if m.employee_id is not null then
      select value into e
        from jsonb_array_elements(coalesce(c.data -> 'employees', '[]'::jsonb)) value
       where value ->> 'id' = m.employee_id
       limit 1;
    else
      select value into e
        from jsonb_array_elements(coalesce(c.data -> 'employees', '[]'::jsonb)) value
       where lower(coalesce(value ->> 'email', '')) = v_email
       limit 1;
    end if;
    if e is not null
       and coalesce((e ->> 'active')::boolean, false)
       and not coalesce((e ->> 'noKey')::boolean, false) then
      v_result := v_result || jsonb_build_array(jsonb_build_object(
        'company', public.bp_member_snapshot(c.data, e ->> 'id'),
        'employeeId', e ->> 'id',
        'serverUpdatedAt', c.updated_at
      ));
    end if;
  end loop;
  return v_result;
end;
$$;

revoke all on function public.bp_norm_key(text) from public, anon, authenticated;
revoke all on function public.bp_fast_key_hash(text, text) from public, anon, authenticated;
revoke all on function public.bp_member_snapshot(jsonb, text) from public, anon, authenticated;
revoke all on function public.bp_strip_secrets(jsonb) from public, anon, authenticated;
revoke all on function public.bp_register_member(text, jsonb) from public, anon, authenticated;
revoke all on function public.bp_sync_member_company_core(text, text, jsonb, timestamptz) from public, anon, authenticated;
revoke all on function public.bp_login_with_key(text) from public;
grant execute on function public.bp_login_with_key(text) to anon, authenticated;
revoke all on function public.bp_sync_member_company(text, text, jsonb, timestamptz) from public;
grant execute on function public.bp_sync_member_company(text, text, jsonb, timestamptz) to anon, authenticated;
revoke all on function public.bp_sync_my_member_company(text, jsonb, timestamptz) from public, anon;
grant execute on function public.bp_sync_my_member_company(text, jsonb, timestamptz) to authenticated;
revoke all on function public.bp_list_member_companies() from public, anon;
grant execute on function public.bp_list_member_companies() to authenticated;


-- ---------- BP member keys are unique, enforced in the database ----------
-- Employee access keys can never collide: the client generates-and-checks every
-- candidate against all existing keys, and this trigger rejects any duplicate
-- (within a company by keyHash/keyHashFast/keyHashGlobal, and across companies
-- by the salt-independent keyHashGlobal) even for direct writes.
create or replace function public.bp_assert_unique_member_keys()
returns trigger
language plpgsql
as $$
declare
  e jsonb;
  v_global text;
begin
  if exists (
    select 1 from jsonb_array_elements(coalesce(new.data -> 'employees', '[]'::jsonb)) x
     where x ->> 'keyHashFast' is not null
     group by x ->> 'keyHashFast' having count(*) > 1
  ) then
    raise exception 'duplicate employee key in company %', new.id using errcode = '23505';
  end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(new.data -> 'employees', '[]'::jsonb)) x
     where x ->> 'keyHashGlobal' is not null
     group by x ->> 'keyHashGlobal' having count(*) > 1
  ) then
    raise exception 'duplicate employee key in company %', new.id using errcode = '23505';
  end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(new.data -> 'employees', '[]'::jsonb)) x
     where x ->> 'keyHash' is not null
     group by x ->> 'keyHash' having count(*) > 1
  ) then
    raise exception 'duplicate employee key in company %', new.id using errcode = '23505';
  end if;
  for e in select value from jsonb_array_elements(coalesce(new.data -> 'employees', '[]'::jsonb)) loop
    v_global := e ->> 'keyHashGlobal';
    if v_global is not null and v_global <> '' and exists (
      select 1
        from public.bp_companies c,
             jsonb_array_elements(coalesce(c.data -> 'employees', '[]'::jsonb)) o
       where c.id <> new.id and o ->> 'keyHashGlobal' = v_global
    ) then
      raise exception 'duplicate employee key across companies (company %, employee %)', new.id, e ->> 'id' using errcode = '23505';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists trg_bp_unique_member_keys on public.bp_companies;
create trigger trg_bp_unique_member_keys
  before insert or update on public.bp_companies
  for each row execute function public.bp_assert_unique_member_keys();

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;
alter table public.user_data enable row level security;
alter table public.bp_companies enable row level security;
alter table public.bp_members enable row level security;

drop policy if exists "own profile" on public.profiles;
drop policy if exists "own profile select" on public.profiles;
drop policy if exists "own profile insert" on public.profiles;
drop policy if exists "own profile update" on public.profiles;
create policy "own profile select" on public.profiles
  for select using (id = auth.uid());
create policy "own profile insert" on public.profiles
  for insert with check (id = auth.uid());
create policy "own profile update" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "own data" on public.user_data;
create policy "own data" on public.user_data
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own companies" on public.bp_companies;
create policy "own companies" on public.bp_companies
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "member can read" on public.bp_members;
create policy "member can read" on public.bp_members
  for select using (email = (auth.jwt() ->> 'email'));

drop policy if exists "owner manages members" on public.bp_members;
create policy "owner manages members" on public.bp_members
  for all using (
    exists (select 1 from public.bp_companies c where c.id = company_id and c.owner_id = auth.uid())
  ) with check (
    exists (select 1 from public.bp_companies c where c.id = company_id and c.owner_id = auth.uid())
  );

-- =====================================================================
-- Batch D live mirror (2026-12-22) — generated from the live project
-- inventory (information_schema columns/constraints, pg_policies,
-- pg_indexes, pg_get_triggerdef) to close audit findings 4/26.
-- DOCUMENTATION MIRROR: verify against a fresh pg_dump before applying
-- to a new project. Live-applied migrations remain authoritative:
-- bp_security_hardening.sql (Batch A), batch_c_security.sql (Batch C).
-- =====================================================================

-- ---------- ai_usage ----------
create table if not exists public.ai_usage (
  user_id uuid not null,
  day date not null default CURRENT_DATE,
  n integer not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
drop policy if exists "ai usage own read" on public.ai_usage;
create policy "ai usage own read" on public.ai_usage for select to authenticated
  using ((auth.uid() = user_id));

-- ---------- email_reports ----------
create table if not exists public.email_reports (
  user_id uuid not null,
  recipient text not null,
  freq text not null default 'weekly',
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id)
);
alter table public.email_reports enable row level security;
drop policy if exists "own email reports" on public.email_reports;
create policy "own email reports" on public.email_reports for all to authenticated
  using ((user_id = auth.uid())) with check ((user_id = auth.uid()));

-- ---------- geo_cache ----------
create table if not exists public.geo_cache (
  ip_hash text not null,
  city text not null default '',
  region text not null default '',
  country text not null default '',
  cc text not null default '',
  created_at timestamptz not null default now(),
  primary key (ip_hash)
);
alter table public.geo_cache enable row level security;
-- No policies: service_role only (geo-info edge function).

-- ---------- inbox_messages ----------
create table if not exists public.inbox_messages (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  title text not null default 'XAMİY',
  body text not null default '',
  url text,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  primary key (id)
);
alter table public.inbox_messages enable row level security;
drop policy if exists "inbox own read" on public.inbox_messages;
create policy "inbox own read" on public.inbox_messages for select to authenticated
  using ((auth.uid() = user_id));
drop policy if exists "inbox own update" on public.inbox_messages;
create policy "inbox own update" on public.inbox_messages for update to authenticated
  using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create index if not exists inbox_user_read_idx on public.inbox_messages using btree (user_id, read_at);

-- ---------- password_reset_codes ----------
create table if not exists public.password_reset_codes (
  id bigint generated always as identity not null, -- matches live identity column
  email text not null,
  code_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  used boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (id)
);
alter table public.password_reset_codes enable row level security;
-- No policies: service_role only (password-reset-otp edge function).
create index if not exists password_reset_codes_email_idx on public.password_reset_codes using btree (email, created_at desc);

-- ---------- otp_rate: atomic per-source OTP send counter (Batch N, obs 55) ----------
create table if not exists public.otp_rate (
  src_key text not null,
  window_start timestamptz not null default now(),
  n int not null default 0,
  primary key (src_key)
);
alter table public.otp_rate enable row level security;
-- No policies: service_role only (checked by the password-reset-otp edge).

create or replace function public.otp_source_bump(p_src text, p_limit int)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_n int;
  v_ws timestamptz;
begin
  if p_src is null or p_src = '' then return true; end if;
  perform pg_advisory_xact_lock(hashtextextended('otp-src:' || p_src, 0));
  -- Batch S (obs 13): opportunistic cleanup so stale hourly rows cannot
  -- accumulate forever (one row per distinct source per hour otherwise).
  delete from public.otp_rate where window_start < now() - interval '2 hours' and src_key <> p_src;
  select window_start, n into v_ws, v_n from public.otp_rate where src_key = p_src for update;
  if not found or v_ws < now() - interval '1 hour' then
    insert into public.otp_rate (src_key, window_start, n)
    values (p_src, now(), 1)
    on conflict (src_key) do update set window_start = now(), n = 1;
    return true;
  end if;
  v_n := v_n + 1;
  update public.otp_rate set n = v_n where src_key = p_src;
  return v_n <= greatest(coalesce(p_limit, 20), 1);
end;
$function$;

revoke all on function public.otp_source_bump(text, integer) from public, anon, authenticated;
grant execute on function public.otp_source_bump(text, integer) to service_role;
create index if not exists otp_rate_window_idx on public.otp_rate (window_start);

-- ---------- push_subscriptions ----------
create table if not exists public.push_subscriptions (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  subscription jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (id)
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "own push subscriptions" on public.push_subscriptions;
create policy "own push subscriptions" on public.push_subscriptions for all to authenticated
  using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create index if not exists push_subscriptions_user_idx on public.push_subscriptions using btree (user_id);
-- Batch J (obs 45): only trusted Web Push services over HTTPS; max 10 per user.
alter table public.push_subscriptions drop constraint if exists push_endpoint_chk;
alter table public.push_subscriptions add constraint push_endpoint_chk
  check (endpoint ~ '^https://(fcm\.googleapis\.com/|updates\.push\.services\.mozilla\.com/|web\.push\.apple\.com/|wn\.push\.apple\.com/|[^/]+\.notify\.windows\.com/)');

create or replace function public.push_subscriptions_cap_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_count int;
begin
  perform pg_advisory_xact_lock(hashtextextended('push-cap:' || new.user_id::text, 0));
  select count(*) into v_count from public.push_subscriptions where user_id = new.user_id;
  if v_count >= 10 then
    raise exception 'push subscription limit exceeded for this user' using errcode = 'check_violation';
  end if;
  return new;
end;
$function$;

drop trigger if exists push_subscriptions_cap_trg on public.push_subscriptions;
create trigger push_subscriptions_cap_trg
  before insert on public.push_subscriptions
  for each row execute function public.push_subscriptions_cap_guard();

revoke all on function public.push_subscriptions_cap_guard() from public, anon, authenticated;

-- ---------- redeem_codes ----------
create table if not exists public.redeem_codes (
  code text not null,
  days integer not null default 30 check (days > 0 and days <= 3650),
  used_by uuid,
  used_at timestamptz,
  note text,
  created_at timestamptz not null default now(),
  tier text not null default 'premium',
  primary key (code)
);
alter table public.redeem_codes enable row level security;
-- xamiy_admins + is_xamiy_admin are defined here (before the first policy
-- that uses them) so a fresh top-to-bottom bootstrap applies cleanly.
create table if not exists public.xamiy_admins (
  email text not null,
  primary key (email)
);
alter table public.xamiy_admins enable row level security;
-- No policies: read only through is_xamiy_admin() / service_role.

CREATE OR REPLACE FUNCTION public.is_xamiy_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT coalesce(auth.role(),'anon')='service_role' OR EXISTS (SELECT 1 FROM public.xamiy_admins WHERE email=lower(coalesce(auth.jwt()->>'email',''))) $function$;

drop policy if exists "admins manage redeem codes" on public.redeem_codes;
create policy "admins manage redeem codes" on public.redeem_codes for all to authenticated
  using (is_xamiy_admin()) with check (is_xamiy_admin());

-- ---------- referrals ----------
create table if not exists public.referrals (
  id uuid not null default gen_random_uuid(),
  code text not null,
  referrer_id uuid,
  referred_id uuid not null unique,
  referred_email text,
  created_at timestamptz not null default now(),
  primary key (id)
);
alter table public.referrals enable row level security;
drop policy if exists "own referrals select" on public.referrals;
create policy "own referrals select" on public.referrals for select to authenticated
  using (((referrer_id = auth.uid()) or (referred_id = auth.uid())));
drop policy if exists "own referrals insert" on public.referrals;
create policy "own referrals insert" on public.referrals for insert to authenticated
  with check (((referred_id = auth.uid()) and (referrer_id <> referred_id)));

-- ---------- report_snapshots ----------
create table if not exists public.report_snapshots (
  user_id uuid not null,
  week text not null,
  summary jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, week)
);
alter table public.report_snapshots enable row level security;
drop policy if exists "own report snapshots" on public.report_snapshots;
create policy "own report snapshots" on public.report_snapshots for all to authenticated
  using ((user_id = auth.uid())) with check ((user_id = auth.uid()));

-- ---------- shared_snapshots ----------
create table if not exists public.shared_snapshots (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null,
  token text not null unique,
  title text,
  data jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  primary key (id)
);
alter table public.shared_snapshots enable row level security;
drop policy if exists "shared snapshots owner write" on public.shared_snapshots;
create policy "shared snapshots owner write" on public.shared_snapshots for all to authenticated
  using ((owner_id = auth.uid())) with check ((owner_id = auth.uid()));

-- ---------- sync_rows ----------
create table if not exists public.sync_rows (
  user_id uuid not null,
  bucket text not null default '',
  field text not null,
  row_id text not null,
  ord integer not null default 0,
  hash text not null default '',
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, bucket, field, row_id)
);
alter table public.sync_rows enable row level security;
-- ---------- workspace_members ----------
create table if not exists public.workspace_members (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null,
  owner_email text,
  member_email text not null,
  role text not null default 'viewer',
  created_at timestamptz not null default now(),
  primary key (id)
);
alter table public.workspace_members enable row level security;

drop policy if exists "sync_rows own all" on public.sync_rows;
create policy "sync_rows own all" on public.sync_rows for all to authenticated
  using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
drop policy if exists "sync_rows member read" on public.sync_rows;
create policy "sync_rows member read" on public.sync_rows for select to authenticated
  using (exists (select 1 from workspace_members m
    where ((m.owner_id = sync_rows.user_id) and (m.member_email = (auth.jwt() ->> 'email'::text)))));
create index if not exists sync_rows_pull_idx on public.sync_rows using btree (user_id, bucket, field, ord);

drop policy if exists "wm owner all" on public.workspace_members;
create policy "wm owner all" on public.workspace_members for all to authenticated
  using ((owner_id = auth.uid())) with check ((owner_id = auth.uid()));
drop policy if exists "wm member read" on public.workspace_members;
create policy "wm member read" on public.workspace_members for select to authenticated
  using ((member_email = (auth.jwt() ->> 'email'::text)));

-- NOTE (Batch E): touch/unique-key triggers are created once earlier in this
-- file (DROP-guarded). support_tickets_rate_guard_trg is created by
-- supabase/support_tickets.sql, which owns the support_tickets table.
-- referrals_reward + user_data_webhook are created at the end of this file,
-- after their functions are defined (fresh-bootstrap order).

-- ---------- functions: live mirror (pg_get_functiondef, 2026-12-22) ----------
CREATE OR REPLACE FUNCTION public.email_registered(p_email text)
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
  select exists(select 1 from auth.users where lower(email) = lower(trim(p_email)));
$function$;

revoke all on function public.email_registered(text) from public, anon, authenticated;
grant execute on function public.email_registered(text) to service_role;

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
          RAISE;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.wipe_bp_trial()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ DECLARE v_uid uuid:=auth.uid(); v record; v_deadline timestamptz; BEGIN IF v_uid IS NULL THEN RETURN jsonb_build_object('ok',false,'error','auth'); END IF; SELECT plan, pro_until, bp_trial_start, bp_trial_wiped INTO v FROM public.profiles WHERE id=v_uid; IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'error','noprofile'); END IF; IF v.bp_trial_start IS NULL THEN RETURN jsonb_build_object('ok',false,'error','notrial'); END IF; IF coalesce(v.bp_trial_wiped,false) THEN RETURN jsonb_build_object('ok',true,'already',true); END IF; v_deadline:=v.bp_trial_start+interval '3 days'+interval '12 hours'; IF now()<=v_deadline THEN RETURN jsonb_build_object('ok',false,'error','stilltrial'); END IF; IF coalesce(v.pro_until,now())>now() AND v.plan IN ('medium','premium') THEN RETURN jsonb_build_object('ok',false,'error','qualified'); END IF; BEGIN DELETE FROM public.bp_members WHERE company_id IN (SELECT id FROM public.bp_companies WHERE owner_id=v_uid); EXCEPTION WHEN OTHERS THEN NULL; END; DELETE FROM public.bp_companies WHERE owner_id=v_uid; UPDATE public.profiles SET bp_trial_wiped=true WHERE id=v_uid; RETURN jsonb_build_object('ok',true,'wiped',true); END $function$;

CREATE OR REPLACE FUNCTION public.admin_gen_codes(p_days integer, p_count integer, p_note text DEFAULT ''::text, p_tier text DEFAULT 'premium'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE letters text:='ABCDEFGHJKMNPQRSTUVWXYZ'; digits text:='23456789'; symbols text:='#@%*!';
  a text[]; v_code text; v_out jsonb:='[]'::jsonb; k int; s int; j int; tries int; tmp text; v_tier text:=lower(coalesce(nullif(p_tier,''),'premium'));
BEGIN
  IF NOT public.is_xamiy_admin() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
  IF p_count<1 OR p_count>100 THEN RAISE EXCEPTION 'count must be 1..100' USING ERRCODE='22023'; END IF;
  IF p_days<1 OR p_days>3650 THEN RAISE EXCEPTION 'days must be 1..3650' USING ERRCODE='22023'; END IF;
  IF v_tier NOT IN ('normal','medium','premium') THEN RAISE EXCEPTION 'bad tier' USING ERRCODE='22023'; END IF;
  FOR k IN 1..p_count LOOP
    tries:=0;
    LOOP
      tries:=tries+1; a:=ARRAY[]::text[];
      a:=array_append(a, substr(symbols,1+(get_byte(gen_random_bytes(1),0)%length(symbols)),1));
      FOR s IN 1..2 LOOP a:=array_append(a, substr(digits,1+(get_byte(gen_random_bytes(1),0)%length(digits)),1)); END LOOP;
      FOR s IN 1..21 LOOP a:=array_append(a, substr(letters,1+(get_byte(gen_random_bytes(1),0)%length(letters)),1)); END LOOP;
      FOR s IN REVERSE 24..2 LOOP j:=1+(get_byte(gen_random_bytes(1),0)%s); tmp:=a[s]; a[s]:=a[j]; a[j]:=tmp; END LOOP;
      SELECT string_agg(x,'') INTO v_code FROM unnest(a) AS x;
      BEGIN
        INSERT INTO public.redeem_codes(code,days,tier,note) VALUES(v_code,p_days,v_tier,nullif(p_note,''));
        EXIT;
      EXCEPTION WHEN unique_violation THEN
        IF tries>10 THEN RAISE EXCEPTION 'code collision' USING ERRCODE='40000'; END IF;
      END;
    END LOOP;
    v_out:=v_out||jsonb_build_array(v_code);
  END LOOP;
  RETURN v_out;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_list_codes()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE v jsonb;
BEGIN
  IF NOT public.is_xamiy_admin() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
  SELECT coalesce(jsonb_agg(row_to_json(t) ORDER BY t.created_at DESC),'[]'::jsonb) INTO v FROM (
    SELECT rc.code, rc.days, rc.tier, rc.note, rc.created_at, rc.used_at, p.email AS used_email,
      CASE WHEN rc.used_by IS NULL THEN 'free' ELSE 'used' END AS status
    FROM public.redeem_codes rc LEFT JOIN public.profiles p ON p.id=rc.used_by
    ORDER BY rc.created_at DESC LIMIT 500) t;
  RETURN v;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_revoke_code(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_code text:=upper(trim(coalesce(p_code,''))); n int;
BEGIN
  IF NOT public.is_xamiy_admin() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
  DELETE FROM public.redeem_codes WHERE code=v_code AND used_by IS NULL;
  GET DIAGNOSTICS n=ROW_COUNT;
  IF n>0 THEN RETURN jsonb_build_object('ok',true); END IF;
  IF EXISTS (SELECT 1 FROM public.redeem_codes WHERE code=v_code) THEN RETURN jsonb_build_object('ok',false,'error','used'); END IF;
  RETURN jsonb_build_object('ok',false,'error','invalid');
END $function$;

CREATE OR REPLACE FUNCTION public.admin_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_xamiy_admin() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object(
    'users',(SELECT count(*) FROM public.profiles),
    'proActive',(SELECT count(*) FROM public.profiles WHERE pro_until>now()),
    'proExpired',(SELECT count(*) FROM public.profiles WHERE pro_until IS NOT NULL AND pro_until<=now()),
    'free',(SELECT count(*) FROM public.profiles WHERE pro_until IS NULL),
    'codesFree',(SELECT count(*) FROM public.redeem_codes WHERE used_by IS NULL),
    'codesUsed',(SELECT count(*) FROM public.redeem_codes WHERE used_by IS NOT NULL),
    'new30',(SELECT count(*) FROM auth.users WHERE created_at>now()-interval '30 days'));
END $function$;
CREATE OR REPLACE FUNCTION public.admin_cancel_user(p_uid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ BEGIN IF NOT public.is_xamiy_admin() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF; IF p_uid IS NULL THEN RAISE EXCEPTION 'uid required' USING ERRCODE='22023'; END IF; INSERT INTO public.profiles(id, email, plan, pro_until, plan_since) SELECT p_uid, coalesce((SELECT email FROM auth.users WHERE id=p_uid),'xamiy-'||p_uid::text||'@local'), 'free', NULL, NULL ON CONFLICT (id) DO UPDATE SET plan='free', pro_until=NULL, plan_since=NULL; RETURN jsonb_build_object('ok',true); END $function$;

CREATE OR REPLACE FUNCTION public.admin_extend_user(p_uid uuid, p_days integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ DECLARE v_until timestamptz; v_since timestamptz; BEGIN IF NOT public.is_xamiy_admin() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF; IF p_days<1 OR p_days>3650 THEN RAISE EXCEPTION 'days must be 1..3650' USING ERRCODE='22023'; END IF; INSERT INTO public.profiles(id, email, plan, pro_until, plan_since, bp_trial_start) SELECT p_uid, coalesce((SELECT email FROM auth.users WHERE id=p_uid),'xamiy-'||p_uid::text||'@local'), 'premium', now() + make_interval(days=>p_days), now(), NULL ON CONFLICT (id) DO UPDATE SET pro_until = greatest(now(), coalesce(public.profiles.pro_until, now())) + make_interval(days=>p_days), plan = CASE WHEN public.profiles.plan IN ('normal','medium','premium') THEN public.profiles.plan ELSE 'premium' END, plan_since = CASE WHEN coalesce(public.profiles.pro_until,now())<=now() THEN now() ELSE coalesce(public.profiles.plan_since,now()) END, bp_trial_start = CASE WHEN public.profiles.bp_trial_start IS NOT NULL THEN public.profiles.bp_trial_start WHEN public.profiles.plan='normal' THEN now() ELSE public.profiles.bp_trial_start END RETURNING pro_until, plan_since INTO v_until, v_since; RETURN jsonb_build_object('ok',true,'until',v_until,'since',v_since); END $function$;

CREATE OR REPLACE FUNCTION public.admin_list_users(p_q text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE v jsonb; BEGIN IF NOT public.is_xamiy_admin() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF; SELECT coalesce(jsonb_agg(row_to_json(t) ORDER BY t.joined_at DESC),'[]'::jsonb) INTO v FROM ( SELECT p.id::text AS id, coalesce(p.email,u.email) AS email, p.name, p.plan, p.pro_until, p.plan_since, p.locked, p.bp_trial_start, u.created_at AS joined_at, CASE WHEN p.pro_until IS NULL THEN NULL ELSE floor(extract(epoch FROM (p.pro_until-now()))/86400)::int END AS days_left, (SELECT max(rc.used_at) FROM public.redeem_codes rc WHERE rc.used_by=p.id) AS pro_since, (SELECT count(*) FROM public.redeem_codes rc WHERE rc.used_by=p.id) AS codes_used, (SELECT count(*) FROM public.referrals r WHERE r.referrer_id=p.id) AS refs_signups, (SELECT count(*) FROM public.referrals r WHERE r.referrer_id=p.id AND EXISTS (SELECT 1 FROM public.redeem_codes rc WHERE rc.used_by=r.referred_id)) AS refs_buyers FROM public.profiles p LEFT JOIN auth.users u ON u.id=p.id WHERE coalesce(p_q,'')='' OR coalesce(p.email,u.email,'') ILIKE '%'||p_q||'%' LIMIT 500) t; RETURN v; END $function$;

CREATE OR REPLACE FUNCTION public.admin_lock_user(p_uid uuid, p_locked boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ DECLARE v_locked boolean; BEGIN IF NOT public.is_xamiy_admin() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF; IF p_uid IS NULL THEN RAISE EXCEPTION 'uid required' USING ERRCODE='22023'; END IF; INSERT INTO public.profiles(id, email, locked) SELECT p_uid, coalesce((SELECT email FROM auth.users WHERE id=p_uid),'xamiy-'||p_uid::text||'@local'), coalesce(p_locked,true) ON CONFLICT (id) DO UPDATE SET locked=EXCLUDED.locked RETURNING locked INTO v_locked; RETURN jsonb_build_object('ok',true,'locked',v_locked); END $function$;
CREATE OR REPLACE FUNCTION public.admin_gift_user(p_uid uuid, p_tier text, p_days integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ DECLARE v_cur record; v_newrank int; v_currank int; v_plan text; v_until timestamptz; v_since timestamptz; v_trial timestamptz; BEGIN IF NOT public.is_xamiy_admin() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF; IF p_tier NOT IN ('normal','medium','premium') THEN RAISE EXCEPTION 'invalid tier' USING ERRCODE='22023'; END IF; IF p_days<1 OR p_days>3650 THEN RAISE EXCEPTION 'days must be 1..3650' USING ERRCODE='22023'; END IF; v_newrank:=CASE p_tier WHEN 'normal' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END; SELECT * INTO v_cur FROM public.profiles WHERE id=p_uid; v_currank:=0; IF FOUND AND coalesce(v_cur.pro_until,now())>now() THEN v_currank:=CASE WHEN v_cur.plan='normal' THEN 1 WHEN v_cur.plan='medium' THEN 2 WHEN v_cur.plan IN ('premium','pro') THEN 3 ELSE 3 END; END IF; IF v_currank>=v_newrank AND v_currank>0 THEN v_plan:=CASE WHEN v_cur.plan='normal' THEN 'normal' WHEN v_cur.plan='medium' THEN 'medium' ELSE 'premium' END; v_until:=greatest(now(),v_cur.pro_until)+make_interval(days=>p_days); v_since:=coalesce(v_cur.plan_since,now()); ELSE v_plan:=p_tier; v_until:=now()+make_interval(days=>p_days); v_since:=now(); END IF; v_trial:=CASE WHEN v_plan='normal' AND (NOT FOUND OR v_cur.bp_trial_start IS NULL) THEN now() WHEN FOUND THEN v_cur.bp_trial_start ELSE NULL END; INSERT INTO public.profiles(id, email, plan, pro_until, plan_since, bp_trial_start) SELECT p_uid, coalesce((SELECT email FROM auth.users WHERE id=p_uid),'xamiy-'||p_uid::text||'@local'), v_plan, v_until, v_since, v_trial ON CONFLICT (id) DO UPDATE SET plan=v_plan, pro_until=v_until, plan_since=v_since, bp_trial_start=v_trial; RETURN jsonb_build_object('ok',true,'plan',v_plan,'until',v_until,'since',v_since); END $function$;

CREATE OR REPLACE FUNCTION public.my_referral_details()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ DECLARE v_uid uuid:=auth.uid(); v_s int; v_b int; v_done boolean; v_list jsonb; BEGIN IF v_uid IS NULL THEN RETURN jsonb_build_object('ok',false,'error','auth'); END IF; SELECT count(*) INTO v_s FROM public.referrals WHERE referrer_id=v_uid; SELECT count(DISTINCT r.referred_id) INTO v_b FROM public.referrals r WHERE r.referrer_id=v_uid AND EXISTS (SELECT 1 FROM public.redeem_codes rc WHERE rc.used_by=r.referred_id); SELECT coalesce(ref_reward_done,false) INTO v_done FROM public.profiles WHERE id=v_uid; SELECT coalesce(jsonb_agg(row_to_json(t) ORDER BY t.at DESC),'[]'::jsonb) INTO v_list FROM (SELECT r.referred_email AS email, r.created_at AS at, EXISTS (SELECT 1 FROM public.redeem_codes rc WHERE rc.used_by=r.referred_id) AS bought FROM public.referrals r WHERE r.referrer_id=v_uid ORDER BY r.created_at DESC LIMIT 200) t; RETURN jsonb_build_object('ok',true,'signups',v_s,'buyers',v_b,'rewarded',coalesce(v_done,false),'list',v_list); END $function$;

CREATE OR REPLACE FUNCTION public.redeem_code(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ DECLARE v_uid uuid := auth.uid(); v record; v_until timestamptz; v_since timestamptz; v_code text := upper(trim(coalesce(p_code,''))); n int; v_tier text; v_locked boolean; v_ref uuid; v_rw jsonb; v_shash text; v_fails int := 0; BEGIN IF v_uid IS NULL THEN RETURN jsonb_build_object('ok',false,'error','auth'); END IF; IF v_code='' THEN RETURN jsonb_build_object('ok',false,'error','invalid'); END IF; SELECT locked INTO v_locked FROM public.profiles WHERE id=v_uid; IF coalesce(v_locked,false) THEN RETURN jsonb_build_object('ok',false,'error','locked'); END IF; v_shash := encode(extensions.digest(v_uid::text, 'sha256'), 'hex'); delete from public.auth_throttle where window_start < now() - interval '2 hours'; select fails into v_fails from public.auth_throttle where secret_hash = v_shash; IF coalesce(v_fails,0) >= 20 THEN perform pg_sleep(2); RETURN jsonb_build_object('ok',false,'error','invalid'); END IF; SELECT * INTO v FROM public.redeem_codes WHERE code=v_code FOR UPDATE; IF NOT FOUND THEN insert into public.auth_throttle(secret_hash, fails, window_start) values (v_shash, 1, now()) on conflict (secret_hash) do update set fails = public.auth_throttle.fails + 1; RETURN jsonb_build_object('ok',false,'error','invalid'); END IF; IF v.used_by IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'error','used'); END IF; UPDATE public.redeem_codes SET used_by=v_uid, used_at=now() WHERE code=v.code AND used_by IS NULL; GET DIAGNOSTICS n=ROW_COUNT; IF n=0 THEN RETURN jsonb_build_object('ok',false,'error','used'); END IF; v_tier:=coalesce(nullif(v.tier,''),'premium'); IF v_tier NOT IN ('normal','medium','premium') THEN v_tier:='premium'; END IF; INSERT INTO public.profiles(id, email, plan, pro_until, plan_since, bp_trial_start) VALUES (v_uid, coalesce(auth.jwt()->>'email','xamiy-'||v_uid::text||'@local'), v_tier, now() + make_interval(days=>v.days), now(), CASE WHEN v_tier='normal' THEN now() ELSE NULL END) ON CONFLICT (id) DO UPDATE SET plan=v_tier, plan_since = CASE WHEN coalesce(public.profiles.pro_until,now())<=now() OR public.profiles.plan IS DISTINCT FROM v_tier THEN now() ELSE coalesce(public.profiles.plan_since,now()) END, bp_trial_start = CASE WHEN public.profiles.bp_trial_start IS NOT NULL THEN public.profiles.bp_trial_start WHEN v_tier='normal' THEN now() ELSE public.profiles.bp_trial_start END, pro_until = greatest(now(), coalesce(public.profiles.pro_until,now())) + make_interval(days=>v.days) RETURNING pro_until, plan_since INTO v_until, v_since; SELECT referrer_id INTO v_ref FROM public.referrals WHERE referred_id=v_uid ORDER BY created_at DESC LIMIT 1; IF v_ref IS NOT NULL THEN SELECT public.referral_reward_apply(v_ref,100,75) INTO v_rw; END IF; delete from public.auth_throttle where secret_hash = v_shash; RETURN jsonb_build_object('ok',true,'days',v.days,'tier',v_tier,'until',v_until,'since',v_since,'refReward',coalesce(v_rw->>'ok','false')); END $function$;
CREATE OR REPLACE FUNCTION public.referral_referrer(p_code text)
 RETURNS uuid
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ select id from public.profiles where ref_code = p_code limit 1 $function$;

-- Batch R (obs 6): bind referrals to server-verified codes. The client used
-- to resolve referrer_id itself (RPC referral_referrer) and the INSERT
-- policy only checked referred_id = caller, so any authenticated user could
-- insert a referral naming an arbitrary referrer and the reward trigger
-- granted them +7 days. This BEFORE trigger re-resolves the code against
-- profiles.ref_code server-side and rejects mismatches (42501) before the
-- AFTER reward trigger can fire.
create or replace function public.referrals_guard_insert()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_expected uuid;
  v_code text := upper(trim(coalesce(new.code, '')));
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  -- NOTE: this function is SECURITY DEFINER (it must read profiles.ref_code
  -- across RLS), so current_user is always the owner here. The only honest
  -- privileged signal is the JWT role claim: service_role bypasses.
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if new.referred_id is distinct from auth.uid() then
    raise exception 'referrals: referred_id must be the caller' using errcode = '42501';
  end if;
  if new.referrer_id is null or new.referrer_id = new.referred_id then
    raise exception 'referrals: invalid referrer' using errcode = '42501';
  end if;
  if v_code = '' then
    raise exception 'referrals: code required' using errcode = '42501';
  end if;
  select id into v_expected from public.profiles
   where upper(coalesce(ref_code, '')) = v_code
   limit 1;
  if v_expected is null or v_expected is distinct from new.referrer_id then
    raise exception 'referrals: code does not resolve to referrer' using errcode = '42501';
  end if;
  if v_email <> '' and new.referred_email is not null
     and lower(new.referred_email) is distinct from v_email then
    raise exception 'referrals: referred_email must match the caller email' using errcode = '42501';
  end if;
  return new;
end;
$function$;

drop trigger if exists referrals_guard_insert_trg on public.referrals;
create trigger referrals_guard_insert_trg
  before insert on public.referrals
  for each row execute function public.referrals_guard_insert();

revoke all on function public.referrals_guard_insert() from public, anon, authenticated;

create or replace function public.referral_reward_apply(p_referrer uuid, p_need_s integer, p_need_b integer)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_signups int;
  v_buyers int;
  v_prof record;
  v_until timestamptz;
  v_need_s int := 100;
  v_need_b int := 75;
begin
  if p_referrer is null then return jsonb_build_object('ok', false, 'error', 'noreferrer'); end if;
  select plan, pro_until, plan_since, ref_reward_done into v_prof from public.profiles where id = p_referrer for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'noprofile'); end if;
  if coalesce(v_prof.ref_reward_done, false) then return jsonb_build_object('ok', false, 'error', 'already'); end if;
  select count(*) into v_signups from public.referrals where referrer_id = p_referrer;
  if v_signups < v_need_s then return jsonb_build_object('ok', false, 'signups', v_signups, 'buyers', 0); end if;
  select count(distinct r.referred_id) into v_buyers
    from public.referrals r
   where r.referrer_id = p_referrer
     and exists (select 1 from public.redeem_codes rc where rc.used_by = r.referred_id);
  if v_buyers < v_need_b then return jsonb_build_object('ok', false, 'signups', v_signups, 'buyers', v_buyers); end if;
  update public.profiles
     set ref_reward_done = true,
         plan = 'premium',
         plan_since = case when coalesce(pro_until, now()) <= now() or plan is distinct from 'premium' then now() else coalesce(plan_since, now()) end,
         pro_until = greatest(now(), coalesce(pro_until, now())) + interval '365 days'
   where id = p_referrer and not coalesce(ref_reward_done, false)
   returning pro_until into v_until;
  if not found then return jsonb_build_object('ok', false, 'error', 'already'); end if;
  return jsonb_build_object('ok', true, 'signups', v_signups, 'buyers', v_buyers, 'until', v_until);
end;
$function$;

revoke all on function public.referral_reward_apply(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.referral_reward_apply(uuid, integer, integer) to service_role;

CREATE OR REPLACE FUNCTION public.reward_referrer()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ begin update public.profiles set pro_until = greatest(coalesce(pro_until, now()), now()) + interval '7 days' where id = new.referrer_id; return new; end; $function$;

CREATE OR REPLACE FUNCTION public.xamiy_webhook_fire()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'net'
AS $function$
declare p record; payload text; sig text;
begin
  begin
    select webhook_url, webhook_secret into p from public.profiles where id = new.user_id;
    if p.webhook_url is not null and p.webhook_url <> '' then
      -- Batch Q (obs 3): re-validate at fire time - legacy or manually
      -- written rows with a non-public / non-https URL send nothing.
      if not public.bp_webhook_url_ok(p.webhook_url) then return new; end if;
      payload := json_build_object('event', 'user_data.' || TG_OP, 'user_id', new.user_id, 'bucket', new.bucket, 'at', now())::text;
      sig := case when p.webhook_secret is not null and p.webhook_secret <> '' then encode(hmac(convert_to(payload, 'UTF8'), convert_to(p.webhook_secret, 'UTF8'), 'sha256'), 'hex') else '' end;
      perform net.http_post(url := p.webhook_url, headers := jsonb_build_object('Content-Type', 'application/json', 'x-xamiy-signature', sig, 'x-xamiy-event', 'user_data.' || TG_OP), body := payload::jsonb);
    end if;
  exception when others then
    null;
  end;
  return new;
end;
$function$;

-- ---------- atomic counters (Batch C live defs; included here so schema.sql
-- alone defines every RPC the edge functions call) ----------
create or replace function public.otp_bump_attempt(p_id bigint)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_attempts int;
begin
  update public.password_reset_codes
     set attempts = attempts + 1
   where id = p_id and used = false
  returning attempts into v_attempts;
  if v_attempts is null then
    select attempts into v_attempts from public.password_reset_codes where id = p_id;
  end if;
  return coalesce(v_attempts, 0);
end;
$$;

revoke all on function public.otp_bump_attempt(bigint) from public, anon, authenticated;
grant execute on function public.otp_bump_attempt(bigint) to service_role;

-- Batch G (obs 34): atomic OTP issue/consume (edge no longer calls
-- otp_bump_attempt nor PATCHes password_reset_codes; the def above is
-- retained because it still exists live).
create or replace function public.otp_issue_code(p_email text, p_code_hash text, p_ttl_seconds int default 600, p_cooldown_seconds int default 60, p_max_per_hour int default 5)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_email text := lower(trim(p_email));
  v_latest timestamptz;
  v_hour int;
  v_id bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('otp-issue:' || v_email, 0));
  select max(created_at) into v_latest
    from public.password_reset_codes
   where email = v_email;
  if v_latest is not null and v_latest > now() - make_interval(secs => p_cooldown_seconds) then
    return jsonb_build_object('ok', false, 'event', 'cooldown');
  end if;
  select count(*) into v_hour
    from public.password_reset_codes
   where email = v_email
     and created_at > now() - interval '1 hour';
  if v_hour >= p_max_per_hour then
    return jsonb_build_object('ok', false, 'event', 'capped');
  end if;
  update public.password_reset_codes
     set used = true
   where email = v_email and used = false;
  insert into public.password_reset_codes(email, code_hash, expires_at)
  values (v_email, p_code_hash, now() + make_interval(secs => p_ttl_seconds))
  returning id into v_id;
  return jsonb_build_object('ok', true, 'event', 'issued', 'id', v_id);
end;
$function$;

revoke all on function public.otp_issue_code(text, text, int, int, int) from public, anon, authenticated;
grant execute on function public.otp_issue_code(text, text, int, int, int) to service_role;

create or replace function public.otp_consume(p_email text, p_hashes text[], p_max_attempts int default 5)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_email text := lower(trim(p_email));
  r record;
  v_attempts int;
begin
  perform pg_advisory_xact_lock(hashtextextended('otp-consume:' || v_email, 0));
  select * into r
    from public.password_reset_codes
   where email = v_email and used = false
   order by created_at desc
   limit 1
   for update;
  if not found then
    return jsonb_build_object('ok', false, 'event', 'invalid');
  end if;
  if r.expires_at < now() or r.attempts >= p_max_attempts then
    return jsonb_build_object('ok', false, 'event', 'invalid');
  end if;
  if r.code_hash = any (coalesce(p_hashes, '{}'::text[])) then
    update public.password_reset_codes
       set used = true
     where id = r.id;
    return jsonb_build_object('ok', true, 'event', 'consumed');
  end if;
  update public.password_reset_codes
     set attempts = attempts + 1
   where id = r.id
  returning attempts into v_attempts;
  return jsonb_build_object('ok', false, 'event', 'wrong', 'attempts', v_attempts);
end;
$function$;

revoke all on function public.otp_consume(text, text[], int) from public, anon, authenticated;
grant execute on function public.otp_consume(text, text[], int) to service_role;

create or replace function public.ai_bump_usage(p_user uuid, p_day date)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_n int;
begin
  insert into public.ai_usage(user_id, day, n) values (p_user, p_day, 1)
  on conflict (user_id, day) do update set n = public.ai_usage.n + 1
  returning n into v_n;
  return v_n;
end;
$$;

revoke all on function public.ai_bump_usage(uuid, date) from public, anon, authenticated;
grant execute on function public.ai_bump_usage(uuid, date) to service_role;

-- Batch J (obs 47): per-user daily email-send counter for email-report.
create table if not exists public.email_sends (
  user_id uuid not null,
  day date not null default current_date,
  n int not null default 0,
  primary key (user_id, day)
);
alter table public.email_sends enable row level security;

create or replace function public.email_bump(p_user uuid)
returns int
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_n int;
begin
  insert into public.email_sends(user_id, day, n) values (p_user, current_date, 1)
  on conflict (user_id, day) do update set n = public.email_sends.n + 1
  returning n into v_n;
  return v_n;
end;
$function$;

revoke all on function public.email_bump(uuid) from public, anon, authenticated;
grant execute on function public.email_bump(uuid) to service_role;

-- ---------- triggers depending on mirror functions (created last) ----------
drop trigger if exists referrals_reward on public.referrals;
create trigger referrals_reward after insert on public.referrals
  for each row execute function reward_referrer();
drop trigger if exists user_data_webhook on public.user_data;
create trigger user_data_webhook after insert or update on public.user_data
  for each row execute function xamiy_webhook_fire();
