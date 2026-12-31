create extension if not exists pgcrypto with schema extensions;

create table visitor_private.pin_secret (
  singleton boolean primary key default true check (singleton),
  secret bytea not null default extensions.gen_random_bytes(32)
);
create table visitor_private.pin_addresses (token bytea primary key);
alter table visitor_private.pin_secret enable row level security;
alter table visitor_private.pin_addresses enable row level security;
revoke all on visitor_private.pin_secret, visitor_private.pin_addresses from public, anon, authenticated;
insert into visitor_private.pin_secret default values;

-- Only trust the gateway's client address. Never expose the key or token via RPC.
create function visitor_private.pin_token()
returns bytea language plpgsql stable security invoker set search_path = ''
as $$
declare
  addr inet := (nullif(current_setting('request.headers', true), '')::jsonb ->> 'cf-connecting-ip')::inet;
  key_bytes bytea;
begin
  if addr is null then
    raise exception 'Address unavailable' using errcode = '22023';
  end if;
  select secret into strict key_bytes from visitor_private.pin_secret;
  return extensions.hmac(convert_to(host(addr), 'UTF8'), key_bytes, 'sha256');
end;
$$;
revoke all on function visitor_private.pin_token() from public, anon, authenticated;

create function visitor_private.visitor_pin_status()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('country', public.detect_visitor_country(),
    'pinned', exists(select 1 from visitor_private.pin_addresses where token = visitor_private.pin_token()));
$$;
create function public.visitor_pin_status()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select visitor_private.visitor_pin_status(); $$;
revoke all on function visitor_private.visitor_pin_status(), public.visitor_pin_status() from public;
grant execute on function visitor_private.visitor_pin_status(), public.visitor_pin_status() to anon, authenticated;

create or replace function visitor_private.add_visitor_pin(country_code text)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare result_count bigint;
begin
  if country_code is null or country_code is distinct from public.detect_visitor_country() then
    raise exception 'Please detect your country again' using errcode = '22023';
  end if;
  -- Claim the IP and increment the count atomically. A duplicate returns null.
  insert into visitor_private.pin_addresses(token) values (visitor_private.pin_token())
    on conflict do nothing;
  if not found then return null; end if;
  insert into public.visitor_pins as pins (country) values (country_code)
    on conflict (country) do update set pin_count = pins.pin_count + 1
    returning pin_count into strict result_count;
  return result_count;
end;
$$;
