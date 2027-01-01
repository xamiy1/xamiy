-- Batch Q (sixth-pass obs 3): webhook SSRF hardening.
-- Adds bp_webhook_url_ok (strict public-https validation), a profiles guard
-- trigger on webhook_url, and fire-time revalidation inside
-- xamiy_webhook_fire. Rollback: supabase/batch_q_rollback.sql.
-- Batch Q (obs 3): strict public-https webhook URL validation. SSRF guard
-- for user-controlled webhook destinations: https only, no credentials, no
-- non-443 ports, no localhost/single-label/special-use suffixes, no bracketed
-- IP literals, and public IPs only when given as a literal (strict dotted
-- quad, no leading-zero/octal/decimal/hex obfuscation). Residual risk: DNS
-- rebinding / public names resolving to private addresses cannot be fully
-- solved inside SQL (pg_net resolves at send time) - this blocks every
-- literal and naming trick and forces credential-less public https endpoints.
create or replace function public.bp_webhook_url_ok(p_url text)
returns boolean language plpgsql immutable as $$
declare
  v_url text := coalesce(p_url, '');
  v_rest text;
  v_auth text;
  v_host text;
  v_port text;
  v_hostport text;
  v_parts text[];
  v_octets int[];
begin
  if v_url = '' or length(v_url) > 2048 then return false; end if;
  if v_url ~ '[[:space:][:cntrl:]<>"]' or position(chr(92) in v_url) > 0 then return false; end if;
  if lower(v_url) !~ '^https://' then return false; end if;
  v_rest := substr(v_url, 9);
  v_auth := split_part(split_part(split_part(v_rest, '/', 1), '?', 1), '#', 1);
  if v_auth = '' or position('@' in v_auth) > 0 then return false; end if;
  if position(':' in v_auth) > 0 then
    v_host := split_part(v_auth, ':', 1);
    v_port := substr(v_auth, length(v_host) + 2);
    if v_port !~ '^[0-9]+$' then return false; end if;
    if v_port::int <> 443 then return false; end if;
  else
    v_host := v_auth;
  end if;
  v_host := lower(v_host);
  if left(v_host, 1) = '[' then return false; end if;
  if right(v_host, 1) = '.' then v_host := left(v_host, length(v_host) - 1); end if;
  if v_host = '' then return false; end if;
  if v_host ~ '^[0-9.]+$' or v_host ~ '^0x[0-9a-f]+$' then
    v_parts := string_to_array(v_host, '.');
    if coalesce(array_length(v_parts, 1), 0) <> 4 then return false; end if;
    if exists (select 1 from unnest(v_parts) p
                where case when p = '' then true
                             when p ~ '^0[0-9]+$' then true
                             when length(p) > 3 then true
                             else p::int > 255 end) then
      return false;
    end if;
    select array_agg(p::int order by ord) into v_octets
      from unnest(v_parts) with ordinality as u(p, ord);
    if v_octets[1] in (0, 10, 127) or v_octets[1] >= 224 then return false; end if;
    if v_octets[1] = 192 and v_octets[2] = 168 then return false; end if;
    if v_octets[1] = 172 and v_octets[2] between 16 and 31 then return false; end if;
    if v_octets[1] = 169 and v_octets[2] = 254 then return false; end if;
    if v_octets[1] = 100 and v_octets[2] between 64 and 127 then return false; end if;
    return true;
  end if;
  if position('.' in v_host) = 0 then return false; end if;
  if v_host !~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$' then return false; end if;
  if v_host like '%.localhost' or v_host like '%.local' or v_host like '%.internal'
     or v_host like '%.home' or v_host like '%.corp' or v_host like '%.lan' then
    return false;
  end if;
  if (string_to_array(v_host, '.'))[array_length(string_to_array(v_host, '.'), 1)] !~ '[a-z]' then
    return false;
  end if;
  return true;
end;
$$;

create or replace function public.profiles_guard_webhook_url()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if current_user in ('postgres', 'service_role')
     or coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if new.webhook_url is not null and new.webhook_url <> ''
     and (TG_OP = 'INSERT' or new.webhook_url is distinct from old.webhook_url)
     and not public.bp_webhook_url_ok(new.webhook_url) then
    raise exception 'profiles: webhook_url must be a public https URL' using errcode = '42501';
  end if;
  return new;
end;
$function$;

drop trigger if exists profiles_guard_webhook_url_ins on public.profiles;
create trigger profiles_guard_webhook_url_ins
  before insert on public.profiles
  for each row execute function public.profiles_guard_webhook_url();
drop trigger if exists profiles_guard_webhook_url_upd on public.profiles;
create trigger profiles_guard_webhook_url_upd
  before update of webhook_url on public.profiles
  for each row execute function public.profiles_guard_webhook_url();

revoke all on function public.profiles_guard_webhook_url() from public, anon, authenticated;
revoke all on function public.bp_webhook_url_ok(text) from public, anon, authenticated;
grant execute on function public.bp_webhook_url_ok(text) to anon, authenticated;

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
      -- Batch Q (obs 3): re-validate at fire time - legacy or manually
      -- written rows with a non-public / non-https URL send nothing.
      if not public.bp_webhook_url_ok(p.webhook_url) then return new; end if;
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
