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

-- Batch C (audit 23): server-side content validation + per-email hourly rate guard.
-- Applied live via migration "batch_c_security"; safe to re-run. The API-level
-- honeypot stays client-side; these CHECKs are the server enforcement.
alter table public.support_tickets drop constraint if exists support_tickets_name_chk;
alter table public.support_tickets add constraint support_tickets_name_chk
  check (char_length(trim(name)) between 1 and 200);
alter table public.support_tickets drop constraint if exists support_tickets_email_chk;
alter table public.support_tickets add constraint support_tickets_email_chk
  check (char_length(email) between 3 and 320 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');
alter table public.support_tickets drop constraint if exists support_tickets_subject_chk;
alter table public.support_tickets add constraint support_tickets_subject_chk
  check (char_length(subject) <= 200);
alter table public.support_tickets drop constraint if exists support_tickets_message_chk;
alter table public.support_tickets add constraint support_tickets_message_chk
  check (char_length(trim(message)) between 1 and 10000);
alter table public.support_tickets drop constraint if exists support_tickets_lang_chk;
alter table public.support_tickets add constraint support_tickets_lang_chk
  check (lang is null or lang in ('ar', 'en', 'tr', 'fr'));

-- Batch G (obs 35): src_hash column + advisory-locked guard with a
-- per-source cap (30/hour) beside the per-email cap (10/hour).
alter table public.support_tickets add column if not exists src_hash text;

create or replace function public.support_tickets_rate_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_count int;
  v_src text;
  v_headers jsonb;
  v_xff text[];
begin
  begin
    v_headers := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  exception when others then
    v_headers := '{}'::jsonb;
  end;
  -- Batch N (obs 57): source = LAST X-Forwarded-For entry (platform-appended
  -- real client IP); earlier entries may be client-supplied. Always reset
  -- src_hash first so a client-sent value can never survive.
  v_xff := string_to_array(coalesce(v_headers ->> 'x-forwarded-for', v_headers ->> 'cf-connecting-ip', ''), ',');
  v_src := nullif(trim(v_xff[coalesce(array_length(v_xff, 1), 0)]), '');
  new.src_hash := null;
  if v_src is not null then
    new.src_hash := 'src:' || encode(extensions.digest(v_src, 'sha256'), 'hex');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('support-email:' || lower(coalesce(new.email, '')), 0));
  select count(*) into v_count
    from public.support_tickets
   where lower(email) = lower(new.email)
     and created_at > now() - interval '1 hour';
  if v_count >= 10 then
    raise exception 'support rate limit exceeded for this email' using errcode = 'check_violation';
  end if;
  if new.src_hash is not null then
    perform pg_advisory_xact_lock(hashtextextended('support-' || new.src_hash, 0));
    select count(*) into v_count
      from public.support_tickets
     where src_hash = new.src_hash
       and created_at > now() - interval '1 hour';
    if v_count >= 30 then
      raise exception 'support rate limit exceeded for this source' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists support_tickets_rate_guard_trg on public.support_tickets;
create trigger support_tickets_rate_guard_trg
  before insert on public.support_tickets
  for each row execute function public.support_tickets_rate_guard();

revoke all on function public.support_tickets_rate_guard() from public, anon, authenticated;
