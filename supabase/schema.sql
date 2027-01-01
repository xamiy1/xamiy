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
  updated_at timestamptz not null default now()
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
create policy "own profile" on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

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
