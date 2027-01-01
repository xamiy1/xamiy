-- Batch N (fifth-pass audit obs 55, 57): trusted-source rate limits.
-- Applied live via migration "batch_n_source_limits"; schema.sql and
-- support_tickets.sql mirror it.
--
-- 55: OTP issuance gains an atomic per-source cap (20/hour) plus a global
--     hourly safety valve (1000/hour), enforced by the advisory-locked
--     otp_source_bump counter before the edge function does any user lookup.
--     Per-email caps (60s cooldown, 5/hour) already exist in otp_issue_code.
-- 57: the support-tickets rate guard now derives the source from the LAST
--     X-Forwarded-For entry (platform-appended real client IP, per geo-info)
--     instead of the spoofable first entry, and always resets NEW.src_hash
--     before computing it (a client-supplied src_hash can no longer survive
--     when no trusted header is present).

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
