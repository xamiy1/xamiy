-- XAMİY audit batch C security migrations (findings 21, 23, 24) — 2026-12-22
-- Applied live as migration "batch_c_security". Rollback: drop the constraints /
-- trigger / functions named below (previous behaviour restored; no data migration).
--
-- 23) support_tickets: server-side content validation (length/format/lang CHECKs)
--     + per-email hourly rate guard trigger. (Existing rows verified compliant.)
-- 21) otp_bump_attempt: atomic attempt counter for password-reset-otp verify.
-- 24) ai_bump_usage: atomic daily counter for the assistant AI cap.

-- ---------- 23) support ticket validation ----------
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

create or replace function public.support_tickets_rate_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_count int;
begin
  select count(*) into v_count from public.support_tickets
   where lower(email) = lower(new.email)
     and created_at > now() - interval '1 hour';
  if v_count >= 10 then
    raise exception 'support rate limit exceeded for this email' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists support_tickets_rate_guard_trg on public.support_tickets;
create trigger support_tickets_rate_guard_trg
  before insert on public.support_tickets
  for each row execute function public.support_tickets_rate_guard();

revoke all on function public.support_tickets_rate_guard() from public, anon, authenticated;

-- ---------- 21) atomic OTP attempt counter ----------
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

-- ---------- 24) atomic AI usage counter ----------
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
