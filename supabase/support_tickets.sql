-- XAMİY support tickets (v108) — backing table for the /support/ contact form.
-- Applied live via the Supabase connector on 2026-12-31; kept here to mirror the DB.
-- Safe to re-run. Visitors can INSERT (anon) but never read/update/delete rows;
-- only the service role (Dashboard) can read tickets.

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  subject text not null default 'general',
  message text not null,
  lang text default 'ar',
  created_at timestamptz not null default now()
);

alter table public.support_tickets enable row level security;

drop policy if exists "anon insert support tickets" on public.support_tickets;
create policy "anon insert support tickets" on public.support_tickets
  for insert to anon, authenticated with check (true);
