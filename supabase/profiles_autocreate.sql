-- XAMİY — auto-create a public.profiles row on every new auth signup.
-- Run ONCE in Supabase Dashboard → SQL Editor (safe to re-run).
-- Why: signups only create an auth.users row; the website profile sync only
-- runs after login/save, so fresh accounts were invisible to the Admin App
-- (which reads public.profiles). This trigger + backfill fix that: every new
-- user appears in the Admin App immediately, and future signups alert via
-- the background worker like any other new customer.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  -- Batch U2: fresh accounts start on Normal with the 3-day BP trial.
  -- plan/plan_since/bp_trial_start are server-managed (guard rejects them from
  -- clients), but this SECURITY DEFINER function runs as postgres, which the
  -- guard treats as privileged — so the grant lands here and nowhere else.
  insert into public.profiles (id, email, name, plan, plan_since, bp_trial_start, updated_at)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    'normal',
    now(),
    now(),
    now()
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill: create profiles for auth users that signed up before this trigger.
insert into public.profiles (id, email, name, plan, updated_at)
select u.id, u.email,
       coalesce(u.raw_user_meta_data ->> 'name', split_part(u.email, '@', 1)),
       'free', u.created_at
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;
