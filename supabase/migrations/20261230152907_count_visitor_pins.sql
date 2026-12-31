alter table public.visitor_pins
  add column pin_count bigint not null default 1 check (pin_count > 0);

-- Keep the public table read-only. Each call adds exactly one pin.
revoke insert on public.visitor_pins from anon, authenticated;
drop policy "Add a listed country once" on public.visitor_pins;

create schema if not exists visitor_private;
revoke all on schema visitor_private from public;
grant usage on schema visitor_private to anon, authenticated;

create function visitor_private.add_visitor_pin(country_code text)
returns bigint language sql security definer set search_path = ''
as $$
  insert into public.visitor_pins as pins (country) values (country_code)
  on conflict (country) do update set pin_count = pins.pin_count + 1
  returning pin_count;
$$;

create function public.add_visitor_pin(country_code text)
returns bigint language sql security invoker set search_path = ''
as $$
  select visitor_private.add_visitor_pin(country_code);
$$;

revoke all on function visitor_private.add_visitor_pin(text), public.add_visitor_pin(text) from public;
grant execute on function visitor_private.add_visitor_pin(text), public.add_visitor_pin(text) to anon, authenticated;
