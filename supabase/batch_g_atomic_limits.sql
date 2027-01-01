-- =====================================================================
-- Batch G — third-pass audit obs 34 + 35 (atomic limits).
-- Apply ONLY after explicit approval. Rollback: batch_g_rollback.sql
-- (restores the prior support trigger verbatim, drops the new OTP RPCs
-- and the src_hash column; edge rollback = redeploy prior body).
--
-- Obs 34: password-reset issuing was read-check-PATCH-insert from the
-- edge (cooldown/hourly-cap races, interleaved invalidation); verify
-- used a stale-read PATCH fallback for attempts and an unconditional
-- PATCH used=true. Now:
--   otp_issue_code(email, hash, ttl, cooldown, max/hour)
--     advisory-xact-lock per email -> cooldown -> hourly cap ->
--     invalidate previous unused -> insert, all in ONE transaction.
--   otp_consume(email, hashes[], max_attempts)
--     advisory-xact-lock per email -> latest unused row FOR UPDATE ->
--     expiry/attempts check -> hash compare -> mark used (one-time)
--     or atomic attempts+1. The edge fails closed on RPC error;
--     the PATCH fallbacks and otp_bump_attempt call are removed.
--
-- Obs 35: support_tickets_rate_guard counted without serialization
-- (concurrent inserts could all pass) and had no source dimension.
-- The trigger now takes an advisory-xact-lock per lower(email) before
-- counting (cap 10/hour unchanged), stamps src_hash from the PostgREST
-- request headers (first proxy IP, hashed — same derivation as Batch F),
-- and enforces a per-source cap of 30/hour. New nullable column
-- src_hash; historical rows keep NULL and are not source-counted.
-- =====================================================================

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
begin
  begin
    v_headers := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  exception when others then
    v_headers := '{}'::jsonb;
  end;
  v_src := nullif(split_part(coalesce(v_headers ->> 'x-forwarded-for', v_headers ->> 'cf-connecting-ip', ''), ',', 1), '');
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
