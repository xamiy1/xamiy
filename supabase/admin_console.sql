-- XAMİY Admin App (APK) — enable subscription + redeem-code management.
-- Run ONCE in Supabase Dashboard → SQL Editor (project xpjrqwyqmgphjrgbtaro).
-- Safe to re-run. It only ADDs admin policies gated by public.is_xamiy_admin()
-- (the sole admin is support@xamiy.com). Support-ticket policies from
-- supabase/support_tickets.sql are unaffected.

-- Admins (and only admins) may read every profile: search users by email/name,
-- view plan / pro_until / locked state in the Admin App → Subscriptions tab.
drop policy if exists "admins read profiles" on public.profiles;
create policy "admins read profiles"
  on public.profiles for select
  to authenticated
  using (public.is_xamiy_admin());

-- Admins may update subscriptions: plan, pro_until, plan_since, locked.
drop policy if exists "admins update profiles" on public.profiles;
create policy "admins update profiles"
  on public.profiles for update
  to authenticated
  using (public.is_xamiy_admin())
  with check (public.is_xamiy_admin());

-- Admins may generate, list and delete redeem codes (create/list/delete all
-- operations for the admin role; normal users still redeem only through the
-- redeem_code RPC, which is SECURITY DEFINER).
drop policy if exists "admins manage redeem codes" on public.redeem_codes;
create policy "admins manage redeem codes"
  on public.redeem_codes for all
  to authenticated
  using (public.is_xamiy_admin())
  with check (public.is_xamiy_admin());
