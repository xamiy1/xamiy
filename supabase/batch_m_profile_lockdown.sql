-- Batch M (fifth-pass audit obs 50, 51, 52): profile/account lockdown.
-- Applied live via migration "batch_m_profile_lockdown"; schema.sql mirrors it.
--
-- 50: referral_reward_apply thresholds become server-side constants (100
--     signups / 75 buyers); caller-supplied p_need_* are ignored. EXECUTE is
--     revoked from client roles — only redeem_code's SECURITY DEFINER path
--     (owner context) and the service role may call it.
-- 51: profiles subscription/lock/reward fields are server-managed. A guard
--     trigger rejects client changes to them (owner/service/admin contexts
--     pass); the "own profile" FOR ALL policy is split into SELECT/INSERT/
--     UPDATE (no client DELETE policy).
-- 52: email_registered is revoked from anon/authenticated (no account
--     enumeration RPC). The forgot-password client flow already falls through
--     to the uniform sendOtp response when the RPC is unavailable.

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
  select plan, pro_until, plan_since, ref_reward_done into v_prof from public.profiles where id = p_referrer;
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
   where id = p_referrer
   returning pro_until into v_until;
  return jsonb_build_object('ok', true, 'signups', v_signups, 'buyers', v_buyers, 'until', v_until);
end;
$function$;

revoke all on function public.referral_reward_apply(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.referral_reward_apply(uuid, integer, integer) to service_role;

revoke all on function public.email_registered(text) from public, anon, authenticated;
grant execute on function public.email_registered(text) to service_role;

create or replace function public.profiles_guard_sensitive()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
declare
  v_priv boolean;
begin
  -- Privileged contexts: owner (SECURITY DEFINER paths run as postgres),
  -- service_role, or a signed-in XAMİY admin. SECURITY INVOKER on purpose:
  -- current_user must reflect the CALLING role (authenticated for REST).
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
       or coalesce(new.bp_trial_wiped, false) then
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

drop trigger if exists profiles_guard_sensitive_ins on public.profiles;
create trigger profiles_guard_sensitive_ins
  before insert on public.profiles
  for each row execute function public.profiles_guard_sensitive();
drop trigger if exists profiles_guard_sensitive_upd on public.profiles;
create trigger profiles_guard_sensitive_upd
  before update of plan, pro_until, plan_since, locked, bp_trial_start, bp_trial_wiped, ref_reward_done, webhook_secret on public.profiles
  for each row execute function public.profiles_guard_sensitive();

revoke all on function public.profiles_guard_sensitive() from public, anon, authenticated;

drop policy if exists "own profile" on public.profiles;
drop policy if exists "own profile select" on public.profiles;
drop policy if exists "own profile insert" on public.profiles;
drop policy if exists "own profile update" on public.profiles;
create policy "own profile select" on public.profiles
  for select using (id = auth.uid());
create policy "own profile insert" on public.profiles
  for insert with check (id = auth.uid());
create policy "own profile update" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());
