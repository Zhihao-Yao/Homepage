create function public.detect_visitor_country()
returns text language sql stable security invoker set search_path = ''
as $$
  select nullif(current_setting('request.headers', true), '')::jsonb ->> 'cf-ipcountry';
$$;
revoke all on function public.detect_visitor_country() from public;
grant execute on function public.detect_visitor_country() to anon, authenticated;
