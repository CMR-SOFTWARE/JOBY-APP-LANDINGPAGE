-- 015: se borran las contraseñas legibles y no se vuelven a guardar. Ejecutar en trabajadores y en clientes.
-- Nadie pierde el acceso: el ingreso usa la contraseña cifrada de Supabase Auth, que no se toca.
-- Las borradas no se recuperan. Se puede repetir.

-- Los disparadores van primero: también frenan a las versiones viejas de la app y del registro.
create or replace function public.discard_worker_password() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.password := null;
  return new;
end;
$$;

drop trigger if exists zz_discard_worker_password on public.workers;
create trigger zz_discard_worker_password before insert or update on public.workers
  for each row execute function public.discard_worker_password();

create or replace function public.discard_row() returns trigger
language plpgsql set search_path = '' as $$
begin
  return null;
end;
$$;

drop trigger if exists zz_discard_password on public.user_passwords;
create trigger zz_discard_password before insert or update on public.user_passwords
  for each row execute function public.discard_row();

update public.workers set password = null where password is not null;
delete from public.user_passwords;

-- Resultado: los dos números tienen que ser 0.
select
  (select count(*) from public.workers where password is not null) as contrasenas_en_workers,
  (select count(*) from public.user_passwords) as contrasenas_en_user_passwords;
