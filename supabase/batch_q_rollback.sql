-- Rollback for Batch Q (obs 3): removes the webhook guard and restores the
-- pre-Q xamiy_webhook_fire. (Storage receipts codification is in
-- supabase/storage_receipts.sql and needs no rollback - it restates the
-- already-live policies.)
drop trigger if exists profiles_guard_webhook_url_ins on public.profiles;
drop trigger if exists profiles_guard_webhook_url_upd on public.profiles;
drop function if exists public.profiles_guard_webhook_url();
drop function if exists public.bp_webhook_url_ok(text);

CREATE OR REPLACE FUNCTION public.xamiy_webhook_fire()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'net'
AS $function$
declare p record; payload text; sig text;
begin
  begin
    select webhook_url, webhook_secret into p from public.profiles where id = new.user_id;
    if p.webhook_url is not null and p.webhook_url <> '' then
      payload := json_build_object('event', 'user_data.' || TG_OP, 'user_id', new.user_id, 'bucket', new.bucket, 'at', now())::text;
      sig := case when p.webhook_secret is not null and p.webhook_secret <> '' then encode(hmac(convert_to(payload, 'UTF8'), convert_to(p.webhook_secret, 'UTF8'), 'sha256'), 'hex') else '' end;
      perform net.http_post(url := p.webhook_url, headers := jsonb_build_object('Content-Type', 'application/json', 'x-xamiy-signature', sig, 'x-xamiy-event', 'user_data.' || TG_OP), body := payload::jsonb);
    end if;
  exception when others then
    null;
  end;
  return new;
end;
$function$;
