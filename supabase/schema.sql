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

-- ---------- bp_members: future team access (Phase 3), created now for forward compatibility ----------
create table if not exists public.bp_members (
  company_id text not null references public.bp_companies(id) on delete cascade,
  email text not null,
  access jsonb not null default '{}'::jsonb,
  primary key (company_id, email)
);

create index if not exists idx_user_data_user on public.user_data(user_id);
create index if not exists idx_bp_companies_owner on public.bp_companies(owner_id);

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
