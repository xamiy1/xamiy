-- Batch J — obs 44+45+47 (DB side): login throttle fix, push endpoint CHECK + cap,
-- email send counter. Edge changes in send-push/email-report/password-reset-otp.
-- OTP_PEPPER issuance gate is edge-only (obs 48). Rollback: batch_j_rollback.sql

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

-- obs 45: endpoint allowlist CHECK + per-user cap (table is empty live)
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

-- obs 47: daily email-send counter (email-report edge, service_role only)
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
