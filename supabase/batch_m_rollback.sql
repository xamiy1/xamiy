-- Rollback for batch_m_profile_lockdown: restores the pre-M state
-- (caller-threshold referral_reward_apply, client-executable
-- email_registered, single FOR ALL "own profile" policy, no guard trigger).

create or replace function public.referral_reward_apply(p_referrer uuid, p_need_s integer, p_need_b integer)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$ DECLARE v_signups int; v_buyers int; v_prof record; v_until timestamptz; BEGIN IF p_referrer IS NULL THEN RETURN jsonb_build_object('ok',false,'error','noreferrer'); END IF; SELECT plan, pro_until, plan_since, ref_reward_done INTO v_prof FROM public.profiles WHERE id=p_referrer; IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'error','noprofile'); END IF; IF coalesce(v_prof.ref_reward_done,false) THEN RETURN jsonb_build_object('ok',false,'error','already'); END IF; SELECT count(*) INTO v_signups FROM public.referrals WHERE referrer_id=p_referrer; IF v_signups < p_need_s THEN RETURN jsonb_build_object('ok',false,'signups',v_signups,'buyers',0); END IF; SELECT count(DISTINCT r.referred_id) INTO v_buyers FROM public.referrals r WHERE r.referrer_id=p_referrer AND EXISTS (SELECT 1 FROM public.redeem_codes rc WHERE rc.used_by=r.referred_id); IF v_buyers < p_need_b THEN RETURN jsonb_build_object('ok',false,'signups',v_signups,'buyers',v_buyers); END IF; UPDATE public.profiles SET ref_reward_done=true, plan='premium', plan_since = CASE WHEN coalesce(pro_until,now())<=now() OR plan IS DISTINCT FROM 'premium' THEN now() ELSE coalesce(plan_since,now()) END, pro_until = greatest(now(), coalesce(pro_until,now())) + interval '365 days' WHERE id=p_referrer RETURNING pro_until INTO v_until; RETURN jsonb_build_object('ok',true,'signups',v_signups,'buyers',v_buyers,'until',v_until); END $function$;

revoke all on function public.referral_reward_apply(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.referral_reward_apply(uuid, integer, integer) to service_role;

grant execute on function public.email_registered(text) to anon, authenticated, service_role;

drop trigger if exists profiles_guard_sensitive_ins on public.profiles;
drop trigger if exists profiles_guard_sensitive_upd on public.profiles;
drop function if exists public.profiles_guard_sensitive();

drop policy if exists "own profile select" on public.profiles;
drop policy if exists "own profile insert" on public.profiles;
drop policy if exists "own profile update" on public.profiles;
create policy "own profile" on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());
