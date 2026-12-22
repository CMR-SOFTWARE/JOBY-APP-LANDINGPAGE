-- 012: cuentas de menores de edad deshabilitadas. Ejecutar en clientes y en trabajadores.
-- Idempotente. No borra datos ni marca a nadie: Joby nunca guardó fechas de nacimiento.
-- La marca la ponen las funciones `age-check` y `admin-workers`.

alter table public.client_profiles add column if not exists is_minor boolean not null default false;
alter table public.workers add column if not exists is_minor boolean not null default false;

create or replace function public.enforce_minor() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Las reglas de la base dejan editar estas filas desde la app: la marca solo la cambia el servidor.
  if current_user in ('anon', 'authenticated') then
    new.is_minor := case when tg_op = 'UPDATE' then old.is_minor else false end;
  end if;
  -- Un trabajador marcado no puede quedar aprobado ni visible, venga de donde venga el cambio.
  if tg_table_name = 'workers' then
    if new.is_minor then
      new.status := 'rejected';
      new.rejection_reason := 'Menor de edad';
      new.is_available := false;
      new.availability_status := 'offline';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists zz_enforce_minor on public.client_profiles;
create trigger zz_enforce_minor before insert or update on public.client_profiles
  for each row execute function public.enforce_minor();

drop trigger if exists zz_enforce_minor on public.workers;
create trigger zz_enforce_minor before insert or update on public.workers
  for each row execute function public.enforce_minor();
