-- Batch R (sixth-pass obs 6, 7, 8, 9).
-- 6) referrals_guard_insert trigger: referrer_id must resolve from the code
--    against profiles.ref_code server-side (forged referrers rejected 42501
--    before the +7d reward trigger fires).
-- 7) referral_reward_apply: SELECT ... FOR UPDATE on the referrer profile
--    and a conditional grant UPDATE (ref_reward_done still false) with a
--    rowcount check - concurrent calls can no longer double-grant.
-- 8) redeem_code: throttle counter keyed per USER (digest of uid) instead
--    of per (uid, guessed code), so 20 failures lock further guesses.
-- 9) profiles_guard_sensitive INSERT branch also rejects client-supplied
--    pro_until / plan_since / bp_trial_start (must be the NULL defaults).
-- Rollback: supabase/batch_r_rollback.sql.
create or replace function public.profiles_guard_sensitive()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
declare
  v_priv boolean;
begin
  v_priv := current_user in ('postgres', 'service_role')
         or coalesce(auth.role(), '') = 'service_role';
  if not v_priv then
    begin
      v_priv := public.is_xamiy_admin();
    exception when others then
      v_priv := false;
    end;
  end if;
  if v_priv then return new; end if;
  if TG_OP = 'INSERT' then
    if new.plan is distinct from 'free'
       or coalesce(new.locked, false)
       or coalesce(new.ref_reward_done, false)
       or coalesce(new.bp_trial_wiped, false)
       or new.pro_until is not null
       or new.plan_since is not null
       or new.bp_trial_start is not null then
      raise exception 'profiles: subscription fields are server-managed' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.plan is distinct from old.plan
     or new.pro_until is distinct from old.pro_until
     or new.plan_since is distinct from old.plan_since
     or new.locked is distinct from old.locked
     or new.bp_trial_start is distinct from old.bp_trial_start
     or new.bp_trial_wiped is distinct from old.bp_trial_wiped
     or new.ref_reward_done is distinct from old.ref_reward_done
     or new.webhook_secret is distinct from old.webhook_secret then
    raise exception 'profiles: subscription fields are server-managed' using errcode = '42501';
  end if;
  return new;
end;
$function$;

create or replace function public.referral_reward_apply(p_referrer uuid, p_need_s integer, p_need_b integer)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_signups int;
  v_buyers int;
  v_prof record;
  v_until timestamptz;
  v_need_s int := 100;
  v_need_b int := 75;
begin
  if p_referrer is null then return jsonb_build_object('ok', false, 'error', 'noreferrer'); end if;
  select plan, pro_until, plan_since, ref_reward_done into v_prof from public.profiles where id = p_referrer for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'noprofile'); end if;
  if coalesce(v_prof.ref_reward_done, false) then return jsonb_build_object('ok', false, 'error', 'already'); end if;
  select count(*) into v_signups from public.referrals where referrer_id = p_referrer;
  if v_signups < v_need_s then return jsonb_build_object('ok', false, 'signups', v_signups, 'buyers', 0); end if;
  select count(distinct r.referred_id) into v_buyers
    from public.referrals r
   where r.referrer_id = p_referrer
     and exists (select 1 from public.redeem_codes rc where rc.used_by = r.referred_id);
  if v_buyers < v_need_b then return jsonb_build_object('ok', false, 'signups', v_signups, 'buyers', v_buyers); end if;
  update public.profiles
     set ref_reward_done = true,
         plan = 'premium',
         plan_since = case when coalesce(pro_until, now()) <= now() or plan is distinct from 'premium' then now() else coalesce(plan_since, now()) end,
         pro_until = greatest(now(), coalesce(pro_until, now())) + interval '365 days'
   where id = p_referrer and not coalesce(ref_reward_done, false)
   returning pro_until into v_until;
  if not found then return jsonb_build_object('ok', false, 'error', 'already'); end if;
  return jsonb_build_object('ok', true, 'signups', v_signups, 'buyers', v_buyers, 'until', v_until);
end;
$function$;

CREATE OR REPLACE FUNCTION public.redeem_code(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$ DECLARE v_uid uuid := auth.uid(); v record; v_until timestamptz; v_since timestamptz; v_code text := upper(trim(coalesce(p_code,''))); n int; v_tier text; v_locked boolean; v_ref uuid; v_rw jsonb; v_shash text; v_fails int := 0; BEGIN IF v_uid IS NULL THEN RETURN jsonb_build_object('ok',false,'error','auth'); END IF; IF v_code='' THEN RETURN jsonb_build_object('ok',false,'error','invalid'); END IF; SELECT locked INTO v_locked FROM public.profiles WHERE id=v_uid; IF coalesce(v_locked,false) THEN RETURN jsonb_build_object('ok',false,'error','locked'); END IF; v_shash := encode(extensions.digest(v_uid::text, 'sha256'), 'hex'); delete from public.auth_throttle where window_start < now() - interval '2 hours'; select fails into v_fails from public.auth_throttle where secret_hash = v_shash; IF coalesce(v_fails,0) >= 20 THEN perform pg_sleep(2); RETURN jsonb_build_object('ok',false,'error','invalid'); END IF; SELECT * INTO v FROM public.redeem_codes WHERE code=v_code FOR UPDATE; IF NOT FOUND THEN insert into public.auth_throttle(secret_hash, fails, window_start) values (v_shash, 1, now()) on conflict (secret_hash) do update set fails = public.auth_throttle.fails + 1; RETURN jsonb_build_object('ok',false,'error','invalid'); END IF; IF v.used_by IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'error','used'); END IF; UPDATE public.redeem_codes SET used_by=v_uid, used_at=now() WHERE code=v.code AND used_by IS NULL; GET DIAGNOSTICS n=ROW_COUNT; IF n=0 THEN RETURN jsonb_build_object('ok',false,'error','used'); END IF; v_tier:=coalesce(nullif(v.tier,''),'premium'); IF v_tier NOT IN ('normal','medium','premium') THEN v_tier:='premium'; END IF; INSERT INTO public.profiles(id, email, plan, pro_until, plan_since, bp_trial_start) VALUES (v_uid, coalesce(auth.jwt()->>'email','xamiy-'||v_uid::text||'@local'), v_tier, now() + make_interval(days=>v.days), now(), CASE WHEN v_tier='normal' THEN now() ELSE NULL END) ON CONFLICT (id) DO UPDATE SET plan=v_tier, plan_since = CASE WHEN coalesce(public.profiles.pro_until,now())<=now() OR public.profiles.plan IS DISTINCT FROM v_tier THEN now() ELSE coalesce(public.profiles.plan_since,now()) END, bp_trial_start = CASE WHEN public.profiles.bp_trial_start IS NOT NULL THEN public.profiles.bp_trial_start WHEN v_tier='normal' THEN now() ELSE public.profiles.bp_trial_start END, pro_until = greatest(now(), coalesce(public.profiles.pro_until,now())) + make_interval(days=>v.days) RETURNING pro_until, plan_since INTO v_until, v_since; SELECT referrer_id INTO v_ref FROM public.referrals WHERE referred_id=v_uid ORDER BY created_at DESC LIMIT 1; IF v_ref IS NOT NULL THEN SELECT public.referral_reward_apply(v_ref,100,75) INTO v_rw; END IF; delete from public.auth_throttle where secret_hash = v_shash; RETURN jsonb_build_object('ok',true,'days',v.days,'tier',v_tier,'until',v_until,'since',v_since,'refReward',coalesce(v_rw->>'ok','false')); END $function$;

-- Batch R (obs 6): bind referrals to server-verified codes. The client used
-- to resolve referrer_id itself (RPC referral_referrer) and the INSERT
-- policy only checked referred_id = caller, so any authenticated user could
-- insert a referral naming an arbitrary referrer and the reward trigger
-- granted them +7 days. This BEFORE trigger re-resolves the code against
-- profiles.ref_code server-side and rejects mismatches (42501) before the
-- AFTER reward trigger can fire.
create or replace function public.referrals_guard_insert()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_expected uuid;
  v_code text := upper(trim(coalesce(new.code, '')));
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  -- NOTE: this function is SECURITY DEFINER (it must read profiles.ref_code
  -- across RLS), so current_user is always the owner here. The only honest
  -- privileged signal is the JWT role claim: service_role bypasses.
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if new.referred_id is distinct from auth.uid() then
    raise exception 'referrals: referred_id must be the caller' using errcode = '42501';
  end if;
  if new.referrer_id is null or new.referrer_id = new.referred_id then
    raise exception 'referrals: invalid referrer' using errcode = '42501';
  end if;
  if v_code = '' then
    raise exception 'referrals: code required' using errcode = '42501';
  end if;
  select id into v_expected from public.profiles
   where upper(coalesce(ref_code, '')) = v_code
   limit 1;
  if v_expected is null or v_expected is distinct from new.referrer_id then
    raise exception 'referrals: code does not resolve to referrer' using errcode = '42501';
  end if;
  if v_email <> '' and new.referred_email is not null
     and lower(new.referred_email) is distinct from v_email then
    raise exception 'referrals: referred_email must match the caller email' using errcode = '42501';
  end if;
  return new;
end;
$function$;

drop trigger if exists referrals_guard_insert_trg on public.referrals;
create trigger referrals_guard_insert_trg
  before insert on public.referrals
  for each row execute function public.referrals_guard_insert();

revoke all on function public.referrals_guard_insert() from public, anon, authenticated;
