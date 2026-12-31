-- Enforce the gateway's IP country for every write, including direct RPC calls.
create or replace function visitor_private.add_visitor_pin(country_code text)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare result_count bigint;
begin
  if country_code is null or country_code is distinct from public.detect_visitor_country() then
    raise exception 'Please detect your country again' using errcode = '22023';
  end if;
  insert into public.visitor_pins as pins (country) values (country_code)
  on conflict (country) do update set pin_count = pins.pin_count + 1
  returning pin_count into strict result_count;
  return result_count;
end;
$$;
