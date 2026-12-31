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

-- v111 (admin inbox): status/reply tracking + admin-only read/update.
-- Applied live via migration "support_tickets_admin_reply"; safe to re-run.
-- Only site admins (public.is_xamiy_admin()) can read or update tickets;
-- visitors keep INSERT-only access through the /support/ form.
alter table public.support_tickets add column if not exists status text not null default 'open';
alter table public.support_tickets add column if not exists reply text;
alter table public.support_tickets add column if not exists replied_at timestamptz;
alter table public.support_tickets add column if not exists emailed_at timestamptz;
alter table public.support_tickets drop constraint if exists support_tickets_status_chk;
alter table public.support_tickets add constraint support_tickets_status_chk check (status in ('open','answered','closed'));
drop policy if exists "admins read support tickets" on public.support_tickets;
create policy "admins read support tickets" on public.support_tickets
  for select to authenticated using (public.is_xamiy_admin());
drop policy if exists "admins update support tickets" on public.support_tickets;
create policy "admins update support tickets" on public.support_tickets
  for update to authenticated using (public.is_xamiy_admin()) with check (public.is_xamiy_admin());
