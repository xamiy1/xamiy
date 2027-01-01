-- XAMİY schema gate — Supabase environment stubs (plain PostgreSQL 16).
-- The setup chain (schema.sql → support_tickets.sql → profiles_autocreate.sql
-- → admin_console.sql) assumes the Supabase role/schema environment: roles
-- anon/authenticated/service_role, pgcrypto in the `extensions` schema, and
-- auth.users + auth.uid()/jwt()/role(). This file recreates just enough of
-- that environment so the chain can apply on a stock postgres:16.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end $$;

create schema if not exists auth;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists auth.users (
  id uuid primary key,
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function auth.uid() returns uuid
language sql stable as $$ select null::uuid $$;
create or replace function auth.jwt() returns jsonb
language sql stable as $$ select '{}'::jsonb $$;
create or replace function auth.role() returns text
language sql stable as $$ select null::text $$;

-- storage schema (Batch Q): minimal buckets/objects + foldername() so
-- supabase/storage_receipts.sql can be part of the gate chain.
create schema if not exists storage;
create table if not exists storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false
);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text,
  name text,
  owner uuid
);
create or replace function storage.foldername(p_name text)
returns text[] language sql immutable as $$
  select case
    when coalesce(array_length(string_to_array(coalesce(p_name, ''), '/'), 1), 0) > 1
    then (string_to_array(p_name, '/'))[1:array_length(string_to_array(p_name, '/'), 1) - 1]
    else '{}'::text[] end;
$$;
