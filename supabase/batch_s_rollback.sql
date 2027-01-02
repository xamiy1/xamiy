-- Rollback for Batch S otp cleanup (obs 13): restores pre-S otp_source_bump.
create or replace function public.otp_source_bump(p_src text, p_limit int)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_n int;
  v_ws timestamptz;
begin
  if p_src is null or p_src = '' then return true; end if;
  perform pg_advisory_xact_lock(hashtextextended('otp-src:' || p_src, 0));
  select window_start, n into v_ws, v_n from public.otp_rate where src_key = p_src for update;
  if not found or v_ws < now() - interval '1 hour' then
    insert into public.otp_rate (src_key, window_start, n)
    values (p_src, now(), 1)
    on conflict (src_key) do update set window_start = now(), n = 1;
    return true;
  end if;
  v_n := v_n + 1;
  update public.otp_rate set n = v_n where src_key = p_src;
  return v_n <= greatest(coalesce(p_limit, 20), 1);
end;
$function$;
