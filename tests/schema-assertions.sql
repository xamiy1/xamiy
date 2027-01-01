-- XAMİY schema gate — behavioral assertions (run after the setup chain is
-- applied TWICE, so idempotency is already proven by the gate script).
-- Any failure raises and aborts psql via ON_ERROR_STOP.

-- 1) Critical RPCs / functions exist.
do $$
declare
  r text;
  missing text[] := '{}';
begin
  foreach r in array array[
    'bp_login_with_key', 'bp_sync_member_company_core', 'bp_list_member_companies',
    'bp_strip_secrets', 'bp_norm_key', 'bp_fast_key_hash', 'bp_register_member',
    'otp_issue_code', 'otp_consume', 'otp_bump_attempt', 'otp_source_bump',
    'email_bump', 'ai_bump_usage',
    'redeem_code', 'admin_stats', 'admin_list_users', 'is_xamiy_admin',
    'handle_new_user', 'support_tickets_rate_guard',
    'push_subscriptions_cap_guard', 'email_registered', 'referral_reward_apply'
  ] loop
    if not exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = r
    ) then
      missing := missing || r;
    end if;
  end loop;
  if array_length(missing, 1) is not null then
    raise exception 'schema gate: missing functions: %', array_to_string(missing, ', ');
  end if;
end $$;

-- 2) RLS is enabled on the core tables.
do $$
begin
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relrowsecurity = false
       and c.relname in ('profiles', 'user_data', 'bp_companies', 'bp_members',
                         'sync_rows', 'push_subscriptions', 'support_tickets',
                         'password_reset_codes', 'auth_throttle')
  ) then
    raise exception 'schema gate: RLS disabled on a core table';
  end if;
end $$;

-- 3) auth.users insert auto-creates a profile (profiles_autocreate trigger).
insert into auth.users (id, email)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'gate@test.dev');
do $$
begin
  if not exists (select 1 from public.profiles
                  where id = 'aaaaaaaa-0000-0000-0000-000000000001' and plan = 'free') then
    raise exception 'schema gate: handle_new_user trigger did not create profile';
  end if;
end $$;

-- 4) bp_login_with_key: malformed and unknown keys return null (no error).
do $$
begin
  if public.bp_login_with_key('not-a-valid-key') is not null then
    raise exception 'schema gate: malformed login key should return null';
  end if;
  if public.bp_login_with_key('XAAAAAAAAAAAAAAA') is not null then
    raise exception 'schema gate: unknown login key should return null';
  end if;
end $$;

-- 5) bp_strip_secrets removes whSecret/apiTokenHash recursively, keeps the rest.
do $$
declare v jsonb := public.bp_strip_secrets(
  '{"codeHash":"keep","cfg":{"whSecret":"x","url":"u"},"list":[{"apiTokenHash":"h","v":1}]}'::jsonb);
begin
  if v::text like '%whSecret%' or v::text like '%apiTokenHash%' then
    raise exception 'schema gate: bp_strip_secrets leaked a secret key: %', v;
  end if;
  if (v ->> 'codeHash') is distinct from 'keep' or (v #>> '{cfg,url}') is distinct from 'u' then
    raise exception 'schema gate: bp_strip_secrets dropped non-secret data: %', v;
  end if;
end $$;

-- 6) email_bump counts atomically per user/day.
do $$
declare a int; b int;
begin
  a := public.email_bump('aaaaaaaa-0000-0000-0000-000000000001');
  b := public.email_bump('aaaaaaaa-0000-0000-0000-000000000001');
  if a <> 1 or b <> 2 then
    raise exception 'schema gate: email_bump returned %, % (expected 1, 2)', a, b;
  end if;
end $$;

-- 7) Push subscriptions: endpoint CHECK (trusted HTTPS push services only)
--    and the <=10-per-user cap trigger.
do $$
declare
  i int;
  v_uid uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  blocked boolean;
begin
  blocked := false;
  begin
    insert into public.push_subscriptions (user_id, endpoint, subscription)
    values (v_uid, 'https://evil.example.com/hook', '{}'::jsonb);
  exception when others then blocked := true;
  end;
  if not blocked then raise exception 'schema gate: evil push endpoint accepted'; end if;

  blocked := false;
  begin
    insert into public.push_subscriptions (user_id, endpoint, subscription)
    values (v_uid, 'http://fcm.googleapis.com/fcm/send/x', '{}'::jsonb);
  exception when others then blocked := true;
  end;
  if not blocked then raise exception 'schema gate: http push endpoint accepted'; end if;

  for i in 1..10 loop
    insert into public.push_subscriptions (user_id, endpoint, subscription)
    values (v_uid, 'https://fcm.googleapis.com/fcm/send/gate' || i, '{}'::jsonb);
  end loop;

  blocked := false;
  begin
    insert into public.push_subscriptions (user_id, endpoint, subscription)
    values (v_uid, 'https://fcm.googleapis.com/fcm/send/gate11', '{}'::jsonb);
  exception when others then blocked := true;
  end;
  if not blocked then raise exception 'schema gate: 11th push subscription accepted (cap broken)'; end if;

  if (select count(*) from public.push_subscriptions where user_id = v_uid) <> 10 then
    raise exception 'schema gate: expected exactly 10 push subscriptions after cap test';
  end if;
end $$;

-- 8) OTP issue/consume roundtrip: wrong code rejected, cooldown enforced,
--    correct code consumed exactly once.
do $$
declare r jsonb;
begin
  r := public.otp_issue_code('gate-otp@test.dev', 'hash-gate', 600, 60, 5);
  if not coalesce((r ->> 'ok')::boolean, false) then
    raise exception 'schema gate: otp_issue_code failed: %', r;
  end if;
  r := public.otp_consume('gate-otp@test.dev', array['wrong-hash'], 5);
  if coalesce((r ->> 'ok')::boolean, false) then
    raise exception 'schema gate: wrong OTP consumed';
  end if;
  r := public.otp_issue_code('gate-otp@test.dev', 'hash-gate-2', 600, 60, 5);
  if coalesce((r ->> 'ok')::boolean, false) then
    raise exception 'schema gate: OTP cooldown not enforced';
  end if;
  r := public.otp_consume('gate-otp@test.dev', array['hash-gate'], 5);
  if not coalesce((r ->> 'ok')::boolean, false) then
    raise exception 'schema gate: correct OTP rejected: %', r;
  end if;
  r := public.otp_consume('gate-otp@test.dev', array['hash-gate'], 5);
  if coalesce((r ->> 'ok')::boolean, false) then
    raise exception 'schema gate: OTP reused after consume';
  end if;
end $$;

-- 9) Support tickets accept an insert through the rate guard.
insert into public.support_tickets (name, email, subject, message)
values ('Gate Probe', 'gate-support@test.dev', 'schema gate', 'probe ticket');
do $$
begin
  if not exists (select 1 from public.support_tickets where email = 'gate-support@test.dev') then
    raise exception 'schema gate: support ticket insert missing';
  end if;
end $$;

-- 10) Batch M: client roles must not execute the locked-down RPCs.
do $$
begin
  if has_function_privilege('anon', 'public.email_registered(text)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.email_registered(text)', 'EXECUTE') then
    raise exception 'schema gate: email_registered executable by a client role';
  end if;
  if has_function_privilege('anon', 'public.referral_reward_apply(uuid, integer, integer)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.referral_reward_apply(uuid, integer, integer)', 'EXECUTE') then
    raise exception 'schema gate: referral_reward_apply executable by a client role';
  end if;
  if not has_function_privilege('service_role', 'public.email_registered(text)', 'EXECUTE')
     or not has_function_privilege('service_role', 'public.referral_reward_apply(uuid, integer, integer)', 'EXECUTE') then
    raise exception 'schema gate: a locked-down RPC lost service_role EXECUTE';
  end if;
end $$;

select 'SCHEMA ASSERTIONS PASSED' as result;
