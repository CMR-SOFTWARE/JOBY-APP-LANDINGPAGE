-- Alineación auth/workers: preferir resolución por id (devuelto por createUser) antes que por email.
-- Evita fallos intermitentes tipo "No existe auth.users para email ..." si la fila en auth.users
-- es visible por PK pero la búsqueda por email falla (normalización, latencia, etc.).

create or replace function public.enforce_worker_auth_alignment()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_email text;
  v_auth_id uuid;
  v_auth_email text;
begin
  v_email := lower(trim(coalesce(new.email, '')));
  if v_email = '' then
    raise exception 'workers.email no puede estar vacío';
  end if;
  new.email := v_email;

  -- Primero por id cuando viene del registro (`register-worker` usa el mismo uuid que Auth).
  if new.id is not null then
    select u.id, lower(trim(coalesce(u.email, '')))
      into v_auth_id, v_auth_email
      from auth.users u
      where u.id = new.id
      limit 1;

    if v_auth_id is not null then
      if v_auth_email is null or v_auth_email = '' then
        raise exception 'auth.users tiene email vacío para id %', v_auth_id;
      end if;
      if v_auth_email <> v_email then
        raise exception 'El email del perfil (%) no coincide con el email de Auth (%).', new.email, v_auth_email;
      end if;

      new.id := v_auth_id;
      new.uid := v_auth_id;
      return new;
    end if;
  end if;

  -- Fallback histórico: por email normalizado (ediciones desde admin sin id en cliente, etc.)
  select u.id
    into v_auth_id
    from auth.users u
    where lower(trim(coalesce(u.email, ''))) = v_email
    limit 1;

  if v_auth_id is null then
    raise exception 'No existe auth.users para email %.', v_email;
  end if;

  new.id := v_auth_id;
  new.uid := v_auth_id;

  return new;
end;
$$;
