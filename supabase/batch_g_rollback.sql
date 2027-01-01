-- =====================================================================
-- Batch G ROLLBACK — restores the exact pre-Batch-G live state:
--   * drops otp_issue_code / otp_consume RPCs,
--   * restores support_tickets_rate_guard verbatim (pg_get_functiondef
--     captured 2026-12-22),
--   * drops the src_hash column added by Batch G.
-- Edge rollback (separate step): redeploy the prior password-reset-otp
-- body (git history before Batch G). Note: with rolled-back SQL the old
-- edge also works unchanged (it never calls the new RPCs), so rolling
-- back SQL alone already restores the previous behavior.
-- =====================================================================

drop function if exists public.otp_consume(text, text[], int);
drop function if exists public.otp_issue_code(text, text, int, int, int);

CREATE OR REPLACE FUNCTION public.support_tickets_rate_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_count int;
begin
  select count(*) into v_count from public.support_tickets
   where lower(email) = lower(new.email)
     and created_at > now() - interval '1 hour';
  if v_count >= 10 then
    raise exception 'support rate limit exceeded for this email' using errcode = 'check_violation';
  end if;
  return new;
end;
$function$;

alter table public.support_tickets drop column if exists src_hash;
