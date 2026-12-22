-- 011: topes de uso para no pagar Google y frenar bots.
-- Va en los DOS proyectos (clientes y trabajadores). Idempotente. No borra datos de la app.

create table if not exists public.api_usage (
  bucket text not null,
  period text not null,
  hits integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (bucket, period)
);

alter table public.api_usage enable row level security;
revoke all on public.api_usage from anon, authenticated;
grant select, insert, update, delete on public.api_usage to service_role;

-- Suma un uso si queda lugar. Devuelve 'ok', 'caller' (esa persona pidió demasiado), 'day' o 'month'.
-- Un tope null significa sin tope.
create or replace function public.take_api_quota(
  p_action text, p_caller text, p_hour_per_caller integer, p_day integer, p_month integer
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  -- Google cuenta el mes en hora del Pacífico.
  t timestamp := now() at time zone 'America/Los_Angeles';
  caller_bucket text := 'caller:' || p_action || ':' || p_caller;
  h text := to_char(t, 'YYYY-MM-DD HH24');
  d text := to_char(t, 'YYYY-MM-DD');
  m text := to_char(t, 'YYYY-MM');
begin
  -- De a uno por acción: dos pedidos simultáneos no pueden pasar juntos el último lugar.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('api_usage:' || p_action));

  if coalesce((select hits from public.api_usage where bucket = caller_bucket and period = h), 0) >= p_hour_per_caller then
    return 'caller';
  end if;
  if coalesce((select hits from public.api_usage where bucket = p_action and period = d), 0) >= p_day then
    return 'day';
  end if;
  if coalesce((select hits from public.api_usage where bucket = p_action and period = m), 0) >= p_month then
    return 'month';
  end if;

  insert into public.api_usage as u (bucket, period, hits)
  values (caller_bucket, h, 1), (p_action, d, 1), (p_action, m, 1)
  on conflict (bucket, period) do update set hits = u.hits + 1, updated_at = now();

  delete from public.api_usage where bucket like 'caller:%' and updated_at < now() - interval '2 days';
  return 'ok';
end $$;

revoke all on function public.take_api_quota(text, text, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.take_api_quota(text, text, integer, integer, integer) to service_role;
