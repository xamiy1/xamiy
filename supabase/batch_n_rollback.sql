-- Rollback for batch_n_source_limits: drops the OTP source counter and
-- restores the pre-N support rate guard (first X-Forwarded-For entry,
-- client src_hash preserved when no header is present).

drop function if exists public.otp_source_bump(text, integer);
drop table if exists public.otp_rate;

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
begin
  begin
    v_headers := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  exception when others then
    v_headers := '{}'::jsonb;
  end;
  v_src := nullif(split_part(coalesce(v_headers ->> 'x-forwarded-for', v_headers ->> 'cf-connecting-ip', ''), ',', 1), '');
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
