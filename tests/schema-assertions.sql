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

-- 3) auth.users insert auto-creates a profile (profiles_autocreate trigger;
-- Batch U2: fresh signups start on Normal with the BP trial — see block 24).
insert into auth.users (id, email)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'gate@test.dev');
do $$
begin
  if not exists (select 1 from public.profiles
                  where id = 'aaaaaaaa-0000-0000-0000-000000000001' and plan = 'normal') then
    raise exception 'schema gate: handle_new_user trigger did not create profile (normal plan)';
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


-- 13) Batch P (obs 1): bp_member_snapshot filters server-side - other
-- employees lose salary/room/perms/email, tools without a caller level
-- never leave the server, own legacy keyHash is stripped.
do $$
declare
  v_snap jsonb := public.bp_member_snapshot(jsonb_build_object(
    'id', 'co-snap', 'salt', 'gatesalt', 'codeHash', 'x',
    'employees', jsonb_build_array(
      jsonb_build_object('id', 'E1', 'name', 'Gate One', 'email', 'e1@gate.dev', 'salary', '5000', 'room', 'A1', 'active', true, 'keyHash', 'kh1', 'keyHashFast', 'khf1', 'perms', jsonb_build_object('moves', 1)),
      jsonb_build_object('id', 'E2', 'name', 'Gate Two', 'email', 'e2@gate.dev', 'salary', '9000', 'room', 'B2', 'active', true, 'keyHashFast', 'khf2', 'perms', jsonb_build_object('moves', 2))
    ),
    'depts', jsonb_build_array(jsonb_build_object('id', 'd1', 'tools', jsonb_build_array(
      jsonb_build_object('id', 'moves', 'rows', '[]'::jsonb),
      jsonb_build_object('id', 'items', 'rows', '[]'::jsonb),
      jsonb_build_object('id', 'secrettool', 'flow', jsonb_build_array(jsonb_build_object('id', 's1', 'who', jsonb_build_array('E1'))), 'rows', '[]'::jsonb)
    )))
  ), 'E1');
  v_tools text;
  v_other jsonb := jsonb_build_object('id', 'E9', 'name', 'Gate Nine', 'salary', '1', 'perms', jsonb_build_object('moves', 3));
begin
  if (v_snap -> 'employees' -> 0 ->> 'salary') is distinct from '5000' then
    raise exception 'schema gate: snapshot stripped caller own salary';
  end if;
  if (v_snap -> 'employees' -> 0) ? 'keyHash' or (v_snap -> 'employees' -> 0) ? 'keyHashFast' then
    raise exception 'schema gate: snapshot leaked caller key verifiers';
  end if;
  if (v_snap -> 'employees' -> 1) ? 'salary' or (v_snap -> 'employees' -> 1) ? 'room'
     or (v_snap -> 'employees' -> 1) ? 'perms' or (v_snap -> 'employees' -> 1) ? 'email'
     or (v_snap -> 'employees' -> 1) ? 'keyHashFast' then
    raise exception 'schema gate: snapshot leaked other employee sensitive fields: %', v_snap -> 'employees' -> 1;
  end if;
  select string_agg(t ->> 'id', ',') into v_tools
    from jsonb_array_elements(v_snap -> 'depts' -> 0 -> 'tools') t;
  if v_tools is distinct from 'moves,secrettool' then
    raise exception 'schema gate: snapshot tool filtering wrong: %', v_tools;
  end if;
  -- unknown employee id fails closed: no tools at all
  v_snap := public.bp_member_snapshot(jsonb_build_object(
    'employees', jsonb_build_array(v_other),
    'depts', jsonb_build_array(jsonb_build_object('id', 'd1', 'tools', jsonb_build_array(jsonb_build_object('id', 'moves'))))
  ), 'NOBODY');
  if jsonb_array_length(coalesce(v_snap -> 'depts', '[]'::jsonb)) <> 0 then
    raise exception 'schema gate: snapshot for unknown employee leaked tools';
  end if;
end $$;

-- 14) Batch P (obs 2): client-sent internal stock markers can no longer be
-- banked into the stored row; a non-signer cannot force a rejection.
do $$
declare
  v_uid uuid := gen_random_uuid();
  v_base timestamptz;
  v_data jsonb;
  v_qty text;
  v_m1 jsonb;
  r jsonb;
begin
  insert into auth.users (id, email) values (v_uid, 'gate-stock@test.dev');
  insert into public.bp_companies (id, owner_id, owner_email, data) values ('co-stock', v_uid, 'gate-stock@test.dev', jsonb_build_object(
    'id', 'co-stock', 'salt', 'gatesalt',
    'employees', jsonb_build_array(
      jsonb_build_object('id', 'E1', 'name', 'Signer', 'active', true, 'perms', jsonb_build_object('moves', 1)),
      jsonb_build_object('id', 'E3', 'name', 'Bystander', 'active', true, 'perms', jsonb_build_object('moves', 1))
    ),
    'depts', jsonb_build_array(jsonb_build_object('id', 'd1', 'tools', jsonb_build_array(
      jsonb_build_object('id', 'items', 'stockQty', 'qty',
        'fields', jsonb_build_array(jsonb_build_object('k', 'qty', 'type', 'number')),
        'rows', jsonb_build_array(jsonb_build_object('id', 'item1', 'values', jsonb_build_object('qty', '100')))),
      jsonb_build_object('id', 'moves', 'stockMove', jsonb_build_object('dir', 'in', 'qty', 'qty', 'item', 'item'),
        'fields', jsonb_build_array(
          jsonb_build_object('k', 'item', 'type', 'link', 'target', 'items'),
          jsonb_build_object('k', 'qty', 'type', 'number')),
        'flow', jsonb_build_array(jsonb_build_object('id', 's1', 'who', jsonb_build_array('E1'))),
        'rows', jsonb_build_array(jsonb_build_object('id', 'm1', 'values', jsonb_build_object('item', 'item1', 'qty', '5'), 'signs', '[]'::jsonb)))
    )))));
  -- sync 1: signer syncs WITHOUT signing but poisons the internal markers
  select updated_at, data into v_base, v_data from public.bp_companies where id = 'co-stock';
  v_data := jsonb_set(v_data, '{depts,0,tools,1,rows,0,_stockApplied}', to_jsonb('true'::text), true);
  v_data := jsonb_set(v_data, '{depts,0,tools,1,rows,0,_stockDelta}', to_jsonb(999), true);
  r := public.bp_sync_member_company_core('co-stock', 'E1', v_data, v_base);
  if not coalesce((r ->> 'ok')::boolean, false) then
    raise exception 'schema gate: stock sync1 failed: %', r;
  end if;
  select data -> 'depts' -> 0 -> 'tools' -> 1 -> 'rows' -> 0 into v_m1 from public.bp_companies where id = 'co-stock';
  if (v_m1 ? '_stockApplied') or (v_m1 ? '_stockDelta') then
    raise exception 'schema gate: client stock markers banked into stored row: %', v_m1;
  end if;
  -- sync 2: the authorized signer signs -> forward application of the real qty
  select updated_at, data into v_base, v_data from public.bp_companies where id = 'co-stock';
  v_data := jsonb_set(v_data, '{depts,0,tools,1,rows,0,signs}',
    jsonb_build_array(jsonb_build_object('step', 's1', 'by', 'E1')), true);
  r := public.bp_sync_member_company_core('co-stock', 'E1', v_data, v_base);
  if not coalesce((r ->> 'ok')::boolean, false) then
    raise exception 'schema gate: stock sync2 failed: %', r;
  end if;
  select data -> 'depts' -> 0 -> 'tools' -> 0 -> 'rows' -> 0 -> 'values' ->> 'qty',
         data -> 'depts' -> 0 -> 'tools' -> 1 -> 'rows' -> 0
    into v_qty, v_m1 from public.bp_companies where id = 'co-stock';
  if v_qty::numeric is distinct from 105 then
    raise exception 'schema gate: signer forward-apply qty wrong: %', v_qty;
  end if;
  if (v_m1 ->> '_stockDelta') is distinct from '5' then
    raise exception 'schema gate: server _stockDelta wrong after forward: %', v_m1;
  end if;
  -- sync 3: a non-signer (lvl1 via perm only) tries to force a rejection
  select updated_at, data into v_base, v_data from public.bp_companies where id = 'co-stock';
  v_data := jsonb_set(v_data, '{depts,0,tools,1,rows,0,rejected}', to_jsonb(true), true);
  r := public.bp_sync_member_company_core('co-stock', 'E3', v_data, v_base);
  if not coalesce((r ->> 'ok')::boolean, false) then
    raise exception 'schema gate: stock sync3 failed: %', r;
  end if;
  select data -> 'depts' -> 0 -> 'tools' -> 0 -> 'rows' -> 0 -> 'values' ->> 'qty',
         data -> 'depts' -> 0 -> 'tools' -> 1 -> 'rows' -> 0
    into v_qty, v_m1 from public.bp_companies where id = 'co-stock';
  if v_qty::numeric is distinct from 105 or coalesce(v_m1 ->> 'rejected', '') = 'true' then
    raise exception 'schema gate: non-signer rejection honored: qty=% row=%', v_qty, v_m1;
  end if;
  -- sync 4: the authorized signer rejects -> reversal uses the SERVER delta
  -- (5), so quantity returns to 100 (a poisoned 999 would land at -894).
  select updated_at, data into v_base, v_data from public.bp_companies where id = 'co-stock';
  v_data := jsonb_set(v_data, '{depts,0,tools,1,rows,0,rejected}', to_jsonb(true), true);
  r := public.bp_sync_member_company_core('co-stock', 'E1', v_data, v_base);
  if not coalesce((r ->> 'ok')::boolean, false) then
    raise exception 'schema gate: stock sync4 failed: %', r;
  end if;
  select data -> 'depts' -> 0 -> 'tools' -> 0 -> 'rows' -> 0 -> 'values' ->> 'qty'
    into v_qty from public.bp_companies where id = 'co-stock';
  if v_qty::numeric is distinct from 100 then
    raise exception 'schema gate: signer rejection reversal qty wrong: %', v_qty;
  end if;
end $$;

-- 15) Batch P (obs 5): bp_sync_member_company carries the login throttle
-- (per-key 20, per-source 30 per 2h); a throttled source cannot sync even
-- with the correct key.
do $$
declare
  v_uid uuid := gen_random_uuid();
  v_right text := 'X' || repeat('A', 15);
  v_wrong text := 'X' || repeat('B', 15);
  v_shash text;
  v_src_hash text := 'src:' || encode(extensions.digest('203.0.113.77', 'sha256'), 'hex');
  v_fails int;
  i int;
  r jsonb;
begin
  insert into auth.users (id, email) values (v_uid, 'gate-throttle@test.dev');
  insert into public.bp_companies (id, owner_id, owner_email, data) values ('co-throttle', v_uid, 'gate-throttle@test.dev', jsonb_build_object(
    'id', 'co-throttle', 'salt', 'gatesalt',
    'employees', jsonb_build_array(jsonb_build_object(
      'id', 'ET', 'active', true,
      'keyHashFast', public.bp_fast_key_hash('gatesalt', 'X' || repeat('A', 15)))),
    'depts', '[]'::jsonb));
  v_shash := encode(extensions.digest(v_wrong, 'sha256'), 'hex');
  for i in 1..20 loop
    r := public.bp_sync_member_company(v_wrong, 'co-throttle', '{}'::jsonb, now());
    if coalesce((r ->> 'ok')::boolean, false) then
      raise exception 'schema gate: throttle probe unexpectedly succeeded';
    end if;
  end loop;
  select fails into v_fails from public.auth_throttle where secret_hash = v_shash;
  if v_fails is distinct from 20 then
    raise exception 'schema gate: per-key sync throttle counter wrong: %', v_fails;
  end if;
  r := public.bp_sync_member_company(v_wrong, 'co-throttle', '{}'::jsonb, now());
  select fails into v_fails from public.auth_throttle where secret_hash = v_shash;
  if v_fails is distinct from 20 then
    raise exception 'schema gate: throttled key still increments counter: %', v_fails;
  end if;
  -- per-source: 30 failures with varying keys from one source lock the source
  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.77"}', true);
  for i in 1..30 loop
    r := public.bp_sync_member_company('XC' || repeat('C', 12) || chr(65 + (i % 26)) || chr(65 + ((i / 26) % 26)), 'co-throttle', '{}'::jsonb, now());
  end loop;
  select fails into v_fails from public.auth_throttle where secret_hash = v_src_hash;
  if v_fails is distinct from 30 then
    raise exception 'schema gate: per-source sync throttle counter wrong: %', v_fails;
  end if;
  r := public.bp_sync_member_company(v_right, 'co-throttle', '{}'::jsonb, now());
  if coalesce(r ->> 'event', '') is distinct from 'invalid' then
    raise exception 'schema gate: throttled source synced with correct key: %', r;
  end if;
  perform set_config('request.headers', '{}', true);
end $$;


-- 16) Batch Q (obs 3): webhook URL validator accepts public https endpoints
-- and rejects every SSRF-flavored destination class.
do $$
declare
  v_good text[] := array[
    'https://hooks.zapier.com/hooks/catch/123/abc/',
    'https://discord.com/api/webhooks/123456789/abcdef?wait=true',
    'https://8.8.8.8/hook',
    'https://172.32.0.9/hook',
    'https://sub.example.co.uk:443/x?y=1',
    'https://example.com./x'
  ];
  v_bad text[] := array[
    'http://hooks.example.com/x',
    'https://127.0.0.1/admin',
    'https://127.1/x',
    'https://10.0.0.5/x',
    'https://192.168.1.1/x',
    'https://172.16.0.9/x',
    'https://172.31.255.255/x',
    'https://169.254.169.254/latest/meta-data/',
    'https://[::1]/x',
    'https://[2606:4700:4700::1111]/x',
    'https://localhost/x',
    'https://foo.local/x',
    'https://metadata.google.internal/x',
    'https://user:pass@example.com/x',
    'https://example.com:8080/x',
    'https://example.com:8443/x',
    'https://intranet/x',
    'https://2130706433/x',
    'https://0x7f000001/x',
    'https://0177.0.0.1/x',
    'https://0.0.0.0/x',
    'https://100.64.1.1/x',
    'https://.example.com/x',
    'https://example..com/x',
    'ftp://example.com/x',
    'https://exa mple.com/x',
    'https://-bad.com/x',
    'https://bad-.com/x',
    'https://ho_st.example.com/x',
    'https://example.com/' || chr(92) || 'evil.com/x'
  ];
  v_u text;
begin
  foreach v_u in array v_good loop
    if not public.bp_webhook_url_ok(v_u) then
      raise exception 'schema gate: good webhook URL rejected: %', v_u;
    end if;
  end loop;
  foreach v_u in array v_bad loop
    if public.bp_webhook_url_ok(v_u) then
      raise exception 'schema gate: bad webhook URL accepted: %', v_u;
    end if;
  end loop;
  if public.bp_webhook_url_ok(null) or public.bp_webhook_url_ok('') then
    raise exception 'schema gate: empty webhook URL accepted';
  end if;
end $$;

-- 17) Batch Q (obs 18): receipts bucket is private with 4 owner policies
-- after the codified storage file is applied (twice, via chain passes).
do $$
begin
  if not exists (select 1 from storage.buckets where id = 'receipts' and not public) then
    raise exception 'schema gate: receipts bucket missing or public';
  end if;
  if (select count(*) from pg_policies
       where schemaname = 'storage' and tablename = 'objects'
         and policyname like 'receipts%') <> 4 then
    raise exception 'schema gate: receipts policies incomplete';
  end if;
end $$;


-- 18) Batch R (obs 6): referrals guard binds referrer to the code server-side;
-- forged referrers and bogus codes are rejected (42501) and grant nothing.
do $$
declare
  v_ref uuid := gen_random_uuid();
  v_me uuid := gen_random_uuid();
  v_other uuid := gen_random_uuid();
begin
  insert into auth.users (id, email) values
    (v_ref, 'gate-ref@test.dev'), (v_me, 'gate-me@test.dev'), (v_other, 'gate-other@test.dev');
  update public.profiles set ref_code = 'RTESTCODE1' where id = v_ref;
  grant usage on schema public, auth, storage to authenticated;
  grant select, insert on public.referrals to authenticated;
  grant select, insert, update on public.profiles to authenticated;
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_me, 'email', 'gate-me@test.dev', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    insert into public.referrals (code, referrer_id, referred_id, referred_email)
    values ('RTESTCODE1', v_other, v_me, 'gate-me@test.dev');
    raise exception 'schema gate: forged referrer accepted';
  exception when sqlstate '42501' then null;
  end;
  begin
    insert into public.referrals (code, referrer_id, referred_id, referred_email)
    values ('NOPECODE99', v_ref, v_me, 'gate-me@test.dev');
    raise exception 'schema gate: bogus referral code accepted';
  exception when sqlstate '42501' then null;
  end;
  begin
    insert into public.referrals (code, referrer_id, referred_id, referred_email)
    values ('RTESTCODE1', v_ref, v_me, 'gate-other@test.dev');
    raise exception 'schema gate: referred_email mismatch accepted';
  exception when sqlstate '42501' then null;
  end;
  insert into public.referrals (code, referrer_id, referred_id, referred_email)
  values ('RTESTCODE1', v_ref, v_me, 'gate-me@test.dev');
  execute 'reset role';
  perform set_config('request.jwt.claims', '{}', true);
  if exists (select 1 from public.profiles where id = v_other and pro_until is not null) then
    raise exception 'schema gate: forged referral granted a reward';
  end if;
  if not exists (select 1 from public.profiles where id = v_ref and pro_until > now() + interval '6 days') then
    raise exception 'schema gate: legitimate referral reward missing';
  end if;
end $$;

-- 19) Batch R (obs 8): redeem throttle is per-user - 20 wrong guesses with
-- DIFFERENT codes lock the user (old per-code keys never accumulated).
do $$
declare
  v_me uuid := gen_random_uuid();
  v_shash text;
  v_fails int;
  i int;
  r jsonb;
begin
  insert into auth.users (id, email) values (v_me, 'gate-redeem@test.dev');
  v_shash := encode(extensions.digest(v_me::text, 'sha256'), 'hex');
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_me, 'email', 'gate-redeem@test.dev', 'role', 'authenticated')::text, true);
  for i in 1..20 loop
    r := public.redeem_code('BADGATE' || i);
    if coalesce((r ->> 'ok')::boolean, false) then
      raise exception 'schema gate: bogus redeem code accepted';
    end if;
  end loop;
  select fails into v_fails from public.auth_throttle where secret_hash = v_shash;
  if v_fails is distinct from 20 then
    raise exception 'schema gate: per-user redeem throttle counter wrong: %', v_fails;
  end if;
  r := public.redeem_code('BADGATE99');
  select fails into v_fails from public.auth_throttle where secret_hash = v_shash;
  if v_fails is distinct from 20 then
    raise exception 'schema gate: throttled redeem still increments: %', v_fails;
  end if;
  perform set_config('request.jwt.claims', '{}', true);
end $$;

-- 20) Batch R (obs 9): profiles INSERT guard rejects client-set subscription
-- dates; the UPDATE branch already did. Plus referral_reward_apply carries
-- the FOR UPDATE lock (obs 7 structure check; idempotency proven live).
do $$
declare
  v_me uuid := gen_random_uuid();
begin
  insert into auth.users (id, email) values (v_me, 'gate-ins@test.dev');
  delete from public.profiles where id = v_me;
  grant select, insert on public.profiles to authenticated;
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_me, 'email', 'gate-ins@test.dev', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    insert into public.profiles (id, email, pro_until)
    values (v_me, 'gate-ins@test.dev', now() + interval '30 days');
    raise exception 'schema gate: client-set pro_until accepted on INSERT';
  exception when sqlstate '42501' then null;
  end;
  begin
    insert into public.profiles (id, email, bp_trial_start)
    values (v_me, 'gate-ins@test.dev', now());
    raise exception 'schema gate: client-set bp_trial_start accepted on INSERT';
  exception when sqlstate '42501' then null;
  end;
  insert into public.profiles (id, email) values (v_me, 'gate-ins@test.dev');
  execute 'reset role';
  perform set_config('request.jwt.claims', '{}', true);
  if position('for update' in pg_get_functiondef('public.referral_reward_apply(uuid,integer,integer)'::regprocedure)) = 0 then
    raise exception 'schema gate: referral_reward_apply missing FOR UPDATE';
  end if;
end $$;


-- 21) Batch S (obs 13): otp_source_bump opportunistically deletes stale
-- otp_rate rows (window older than 2h) on every call.
do $$
begin
  insert into public.otp_rate (src_key, window_start, n)
  values ('gate-stale-src', now() - interval '3 hours', 7);
  if not public.otp_source_bump('gate-cleanup-src', 5) then
    raise exception 'schema gate: otp_source_bump cleanup probe failed';
  end if;
  if exists (select 1 from public.otp_rate where src_key = 'gate-stale-src') then
    raise exception 'schema gate: stale otp_rate row not cleaned';
  end if;
end $$;


-- 22) Batch T (obs 17): anon role cannot execute service-role-only RPCs nor
-- read sensitive rows (role coverage beyond the superuser gate path).
do $$
declare
  v_n int;
begin
  if has_function_privilege('anon', 'public.otp_source_bump(text,integer)', 'execute') then
    raise exception 'schema gate: anon can execute otp_source_bump';
  end if;
  if has_function_privilege('anon', 'public.email_bump(uuid)', 'execute') then
    raise exception 'schema gate: anon can execute email_bump';
  end if;
  if not has_function_privilege('service_role', 'public.otp_source_bump(text,integer)', 'execute') then
    raise exception 'schema gate: service_role missing otp_source_bump';
  end if;
  if not has_function_privilege('service_role', 'public.email_bump(uuid)', 'execute') then
    raise exception 'schema gate: service_role missing email_bump';
  end if;
  execute 'set local role anon';
  begin
    select count(*) into v_n from public.profiles;
    if v_n <> 0 then
      raise exception 'schema gate: anon read % profiles rows', v_n;
    end if;
  exception when sqlstate '42501' then null; -- permission denied is also a pass
  end;
  begin
    perform public.otp_source_bump('gate-anon-probe', 5);
    raise exception 'schema gate: anon executed otp_source_bump';
  exception when sqlstate '42501' then null;
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '{}', true);
end $$;

-- 23) Batch T (obs 17): authenticated tenant isolation on user_data (RLS
-- "own data"): user A sees/updates only their own rows, never B's.
do $$
declare
  v_a uuid := 'b7000000-0000-4000-8000-0000000000a1';
  v_b uuid := 'b7000000-0000-4000-8000-0000000000b2';
  v_n int;
  v_aff int;
begin
  grant select, insert, update, delete on public.user_data to authenticated; -- gate-only (live default ACLs cover this)
  grant select, insert on public.profiles to authenticated;
  insert into auth.users (id, email) values (v_a, 'gate-iso-a@test.dev'), (v_b, 'gate-iso-b@test.dev')
    on conflict (id) do nothing;
  insert into public.profiles (id, email) values (v_a, 'gate-iso-a@test.dev'), (v_b, 'gate-iso-b@test.dev')
    on conflict (id) do nothing;
  delete from public.user_data where user_id in (v_a, v_b);
  insert into public.user_data (user_id, bucket, data)
    values (v_a, 'main', '{"who":"a"}'::jsonb), (v_b, 'main', '{"who":"b"}'::jsonb);
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_a, 'email', 'gate-iso-a@test.dev', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from public.user_data where user_id = v_b;
  if v_n <> 0 then
    raise exception 'schema gate: A read % rows of B in user_data', v_n;
  end if;
  select count(*) into v_n from public.user_data;
  if v_n <> 1 then
    raise exception 'schema gate: A sees % user_data rows, expected own only', v_n;
  end if;
  update public.user_data set data = '{"who":"hacked"}'::jsonb where user_id = v_b;
  get diagnostics v_aff = row_count;
  if v_aff <> 0 then
    raise exception 'schema gate: A updated % rows of B in user_data', v_aff;
  end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', '{}', true);
  if (select data->>'who' from public.user_data where user_id = v_b) is distinct from 'b' then
    raise exception 'schema gate: B row changed by A';
  end if;
  delete from public.user_data where user_id in (v_a, v_b);
  delete from public.profiles where id in (v_a, v_b);
  delete from auth.users where id in (v_a, v_b);
end $$;


-- 24) Batch U2: handle_new_user grants the Normal plan + 3-day BP trial to
-- fresh signups (server-managed fields set by the definer trigger) and maps
-- metadata name -> profiles.name.
do $$
declare
  v_id uuid := 'b7000000-0000-4000-8000-0000000000c3';
begin
  delete from auth.users where id = v_id;
  insert into auth.users (id, email, raw_user_meta_data)
  values (v_id, 'gate-new@test.dev', '{"name":"Gate New"}'::jsonb);
  if (select plan from public.profiles where id = v_id) is distinct from 'normal' then
    raise exception 'schema gate: signup trigger did not grant normal plan';
  end if;
  if (select bp_trial_start from public.profiles where id = v_id) is null then
    raise exception 'schema gate: signup trigger did not start BP trial';
  end if;
  if (select plan_since from public.profiles where id = v_id) is null then
    raise exception 'schema gate: signup trigger did not set plan_since';
  end if;
  if (select name from public.profiles where id = v_id) is distinct from 'Gate New' then
    raise exception 'schema gate: signup trigger did not map metadata name';
  end if;
  delete from auth.users where id = v_id;
end $$;

select 'SCHEMA ASSERTIONS PASSED' as result;
